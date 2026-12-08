import path from 'node:path'
import { expect } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import shared from 'revealjs-shared'
import { apiUpdatePresentation, getBaseUrl } from './fixtures/test-fixtures.js'

const { buildNeuralNetEmbed } = shared
const WORKTREE_ROOT = path.resolve(__dirname, '../..')

export function parseMcpResult(result) {
  if (result?.structuredContent && typeof result.structuredContent === 'object') {
    return result.structuredContent
  }
  const text = result?.content?.find((item) => item.type === 'text')?.text || '{}'
  return JSON.parse(text)
}

export async function withMcpClient(fn) {
  const serverOrigin = new URL(getBaseUrl()).origin
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(WORKTREE_ROOT, 'scripts/agent/mcp.mjs'), '--url', serverOrigin],
    cwd: WORKTREE_ROOT,
    stderr: 'pipe',
  })
  const client = new Client({ name: 'parallax-v1-3-e2e', version: '1.0.0' })
  try {
    await client.connect(transport)
    return await fn(client)
  } finally {
    await client.close().catch(() => undefined)
    await transport.close().catch(() => undefined)
  }
}

export async function runMcpReadRoundtripT13(request, presId) {
  const embed = buildNeuralNetEmbed({ template: 'lenet' })
  await apiUpdatePresentation(request, presId, {
    slides: [
      {
        id: 'mcp-slide-1',
        notes: 'Intro notes',
        elements: [
          {
            id: 'el-title',
            type: 'text',
            x: 40,
            y: 40,
            width: 600,
            height: 60,
            content: '<h1>MCP Test</h1>',
          },
        ],
      },
      {
        id: 'mcp-slide-2',
        notes: 'Neural net notes',
        elements: [{ id: 'el-nn', x: 60, y: 60, ...embed }],
      },
    ],
  })

  await withMcpClient(async (client) => {
    const listed = await client.listTools()
    expect(listed.tools).toHaveLength(34)

    const summaryRes = await client.callTool({
      name: 'get_presentation',
      arguments: { presentationId: presId },
    })
    expect(summaryRes.isError).toBeFalsy()
    const summary = parseMcpResult(summaryRes)
    expect(summary.ok).toBe(true)
    expect(summary.data.slides).toHaveLength(2)
    expect(summary.data.slides[1].elements[0].neuralNetConfig).toBeUndefined()

    const fullRes = await client.callTool({
      name: 'get_presentation',
      arguments: { presentationId: presId, slideId: 'mcp-slide-2', includeSources: true },
    })
    expect(fullRes.isError).toBeFalsy()
    const full = parseMcpResult(fullRes)
    expect(full.ok).toBe(true)
    expect(full.data.slides).toHaveLength(1)
    expect(full.data.slides[0].id).toBe('mcp-slide-2')
    const el = full.data.slides[0].elements.find((item) => item.id === 'el-nn')
    expect(el.embedKind).toBe('neural-net')
    expect(el.content.length).toBeGreaterThan(160)
    expect(el.neuralNetConfig.spec.length).toBeGreaterThan(160)
    expect(el.neuralNetConfig.spec).toContain('\n')
    expect(el.neuralNetConfig.spec).toContain('input 1x32x32 "Digit"')
    expect(el.neuralNetConfig.spec).toContain('linear 10 "Classes"')
  })
}

export async function runMcpInvalidSlideT23(presId) {
  await withMcpClient(async (client) => {
    const errRes = await client.callTool({
      name: 'get_presentation',
      arguments: {
        presentationId: presId,
        slideId: 'non-existent-slide-999',
        includeSources: true,
      },
    })
    expect(errRes.isError).toBe(true)
    const errPayload = parseMcpResult(errRes)
    expect(errPayload.ok).toBe(false)
    expect(errPayload.error?.code).toBe('SLIDE_NOT_FOUND')

    const healthyRes = await client.callTool({
      name: 'get_presentation',
      arguments: { presentationId: presId },
    })
    expect(healthyRes.isError).toBeFalsy()
    expect(parseMcpResult(healthyRes).ok).toBe(true)
  })
}
