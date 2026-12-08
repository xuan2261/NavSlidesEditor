import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { execute } from './contracts.mjs'
import { createMcpServer } from './mcp-server.mjs'
import { findTool, tools } from './catalog.mjs'
import { authoringReference, summarize } from './read-tools.mjs'

const getPres = findTool('get_presentation')
const longHtml = `<div id="b"></div>\n<script>\n${'draw();\n'.repeat(120)}</script>`
const longCode = `def train():\n${'  step()\n'.repeat(100)}  return True`
const longLatex = `\\begin{aligned}\n${'x &= y + z \\\\\n'.repeat(60)}\\end{aligned}`
const longMermaid = `graph TD\n${'A --> B\n'.repeat(90)}B --> C`
const longShapeText = `Header line\n${'word '.repeat(60)}\nEnd line`
const nnConfig = { dsl: 'in(784) -> fc(128) -> out(10)', steps: 64, view: 'arch' }

const mkEl = (id, type, extra) => ({ id, type, x: 10, y: 20, width: 300, height: 120, ...extra })

function sampleDeck() {
  const htmlEl = mkEl('h-1', 'html', {
    embedKind: 'neural-net',
    content: longHtml,
    neuralNetConfig: nnConfig,
    steps: 64,
    stepStart: 2,
  })
  const codeEl = mkEl('c-1', 'code', { code: longCode, language: 'python' })
  const shapeEl = mkEl('sh-1', 'shape', { text: longShapeText })
  const childEls = [
    mkEl('t-c', 'text', { content: '<p>Child</p>' }),
    mkEl('m-c', 'html', { embedKind: 'mermaid', mermaidSource: longMermaid }),
    mkEl('l-c', 'latex', { latex: longLatex }),
  ]
  return {
    id: 'deck-1',
    title: 'Test Deck',
    theme: 'black',
    transition: 'slide',
    lang: 'en',
    languages: ['vi'],
    shareLang: 'vi',
    updatedAt: '2026-12-08T00:00:00Z',
    aggregateGeneration: 3,
    slides: [
      {
        id: 's-1',
        elements: [
          mkEl('t-1', 'text', { content: '<p>Intro\nLine 2</p>' }),
          htmlEl,
          codeEl,
          shapeEl,
        ],
        children: [{ id: 's-1-child', elements: childEls }],
      },
      { id: 's-2', elements: [mkEl('s-2-txt', 'text', { content: '<p>Second</p>' })] },
    ],
  }
}

const makeApi = (deck) => ({
  baseUrl: 'http://127.0.0.1:3002',
  readOnly: true,
  request: async (urlPath) => {
    if (urlPath === `/api/presentations/${deck.id}`) return deck
    throw new Error(`Unexpected request: ${urlPath}`)
  },
})

describe('read-tools get_presentation whole-source support', () => {
  it('keeps 34-tool catalog and backward-compatible default summarize() schema', async () => {
    expect(tools).toHaveLength(34)
    const ref = authoringReference()
    expect(ref.designPresets).toHaveLength(41)
    expect(ref.designPresets.find((p) => p.id === 'datum')).toMatchObject({
      name: 'Datum CAD',
      label: 'Datum CAD',
      revealTheme: 'white',
    })
    expect(ref.designPresets.find((p) => p.id === 'latent')).toMatchObject({
      name: 'Latent Dark',
      label: 'Latent Dark',
      revealTheme: 'black',
    })
    expect(ref.interactiveVisualPresets.find((p) => p.id === 'neural-net')).toMatchObject({
      type: 'html',
      embedKind: 'neural-net',
    })
    expect(ref.neuralNetOptions.views).toEqual(['blocks', 'tensors', 'neurons', 'table'])
    expect(ref.neuralNetOptions.templates.length).toBeGreaterThanOrEqual(7)

    const deck = sampleDeck()
    const api = makeApi(deck)
    const direct = summarize(deck, api)
    const viaTool = await execute(getPres, { presentationId: 'deck-1' }, api)

    expect(viaTool).toEqual({ ok: true, data: direct })
    expect(direct.slideCount).toBe(2)
    expect(direct.slides).toHaveLength(2)
    expect(direct.slides[0]).toEqual({
      id: 's-1',
      number: 1,
      title: 'Intro Line 2',
      childCount: 1,
      elements: [
        mkEl('t-1', 'text', { text: 'Intro Line 2' }),
        mkEl('h-1', 'html', {
          text: longHtml
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 160),
        }),
        mkEl('c-1', 'code', { text: '' }),
        mkEl('sh-1', 'shape', { text: longShapeText.replace(/\s+/g, ' ').trim().slice(0, 160) }),
      ],
    })
    expect(direct.slides[0].children).toBeUndefined()
  })

  it('filters by parent or nested child slideId and returns SLIDE_NOT_FOUND AgentError', async () => {
    const deck = sampleDeck()
    const api = makeApi(deck)

    const parentOnly = await execute(getPres, { presentationId: 'deck-1', slideId: 's-1' }, api)
    expect(parentOnly.ok).toBe(true)
    expect(parentOnly.data.slides.map((s) => s.id)).toEqual(['s-1'])
    expect(parentOnly.data.slides[0].parentSlideId).toBeUndefined()

    const childOnly = await execute(
      getPres,
      { presentationId: 'deck-1', slideId: 's-1-child' },
      api
    )
    expect(childOnly.ok).toBe(true)
    expect(childOnly.data.slideCount).toBe(2)
    expect(childOnly.data.slides[0]).toMatchObject({
      id: 's-1-child',
      number: 1,
      title: 'Child',
      childCount: 0,
      parentSlideId: 's-1',
    })

    const missing = await execute(getPres, { presentationId: 'deck-1', slideId: 'missing' }, api)
    expect(missing).toMatchObject({ ok: false, error: { code: 'SLIDE_NOT_FOUND', status: 404 } })

    const detAll = await execute(getPres, { presentationId: 'deck-1', detailed: true }, api)
    expect(detAll).toEqual({ ok: true, data: deck })

    const detChild = await execute(
      getPres,
      { presentationId: 'deck-1', slideId: 's-1-child', detailed: true },
      api
    )
    expect(detChild.ok).toBe(true)
    expect(detChild.data.slides).toEqual([deck.slides[0].children[0]])
  })

  it('returns unclipped multi-line source fields via includeSources and MCP transport', async () => {
    const deck = sampleDeck()
    const api = makeApi(deck)

    const all = await execute(getPres, { presentationId: 'deck-1', includeSources: true }, api)
    expect(all.ok).toBe(true)
    expect(all.data.slides[0].elements[1]).toMatchObject({
      id: 'h-1',
      embedKind: 'neural-net',
      content: longHtml,
      neuralNetConfig: nnConfig,
      steps: 64,
      stepStart: 2,
    })
    expect(all.data.slides[0].elements[1].content.length).toBeGreaterThan(500)
    expect(all.data.slides[0].elements[1].content).toContain('\n')
    expect(all.data.slides[0].elements[2]).toMatchObject({ code: longCode, language: 'python' })
    expect(all.data.slides[0].elements[3].text).toBe(longShapeText)
    expect(all.data.slides[0].children[0].elements[1].mermaidSource).toBe(longMermaid)
    expect(all.data.slides[0].children[0].elements[2].latex).toBe(longLatex)

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    const server = createMcpServer(api)
    const client = new Client({ name: 'read-tools-test', version: '1.0.0' })
    await server.connect(serverTransport)
    await client.connect(clientTransport)
    const res = await client.callTool({
      name: 'get_presentation',
      arguments: { presentationId: 'deck-1', slideId: 's-1-child', includeSources: true },
    })
    expect(res.structuredContent.ok).toBe(true)
    expect(res.structuredContent.data.slides[0].elements[1].mermaidSource).toBe(longMermaid)
    expect(res.structuredContent.data.slides[0].elements[2].latex).toBe(longLatex)
    await client.close()
    await server.close()
  })
})
