import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import shared from 'revealjs-shared'
import { tools, findTool } from './catalog.mjs'
import { execute } from './contracts.mjs'
import { createMcpServer } from './mcp-server.mjs'

const listLanguages = findTool('list_languages')
const getTranslatable = findTool('get_translatable')
const setTranslations = findTool('set_translations')
const updatePresentation = findTool('update_presentation')
const uploadMedia = findTool('upload_media')

const baseDeck = () => ({
  id: 'd1',
  title: 'Quarterly Review',
  lang: 'en',
  languages: ['vi'],
  shareLang: 'vi',
  i18n: { vi: { title: { t: 'Đánh giá quý', s: shared.textHash('Quarterly Review') } } },
  slides: [
    {
      id: 's1',
      notes: 'Opening note',
      elements: [
        {
          id: 'e1',
          type: 'text',
          x: 40,
          y: 40,
          width: 500,
          height: 100,
          content: '<p>Hello</p>',
          i18n: { vi: { content: { t: '<p>Cũ</p>', s: '00000000' } } },
        },
      ],
      children: [{ id: 'c1', notes: 'Child note', elements: [] }],
    },
  ],
})

let root
let outside
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'navslides-agent-translate-'))
  outside = await mkdtemp(path.join(os.tmpdir(), 'navslides-agent-outside-'))
  vi.stubEnv('NAVSLIDES_WORKSPACE', root)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

describe('translate-tools, catalog (34 tools), deck-tools lang patch, and upload_media', () => {
  it('registers all 34 unique tools in catalog and MCP server', async () => {
    expect(tools).toHaveLength(34)
    expect(new Set(tools.map((t) => t.name)).size).toBe(34)
    for (const name of [
      'check_deck',
      'preview_deck',
      'list_languages',
      'get_translatable',
      'set_translations',
      'upload_media',
    ]) {
      expect(findTool(name)).toBeTruthy()
    }
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    const server = createMcpServer({
      baseUrl: 'http://127.0.0.1:3002',
      readOnly: false,
      request: vi.fn(async () => baseDeck()),
    })
    const client = new Client({ name: 'test-client', version: '1.0.0' })
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
    const listed = await client.listTools()
    expect(listed.tools).toHaveLength(34)
    const call = await client.callTool({
      name: 'list_languages',
      arguments: { presentationId: 'd1' },
    })
    expect(JSON.parse(call.content[0].text).data).toMatchObject({
      lang: 'en',
      languages: ['vi'],
      shareLang: 'vi',
    })
    await client.close()
    await server.close()
  })

  it('lists languages and extracts filtered translatable segments including vertical children', async () => {
    const api = {
      baseUrl: 'http://127.0.0.1:3002',
      readOnly: false,
      request: vi.fn(async () => baseDeck()),
    }
    const langs = await execute(listLanguages, { presentationId: 'd1' }, api)
    expect(langs.data).toMatchObject({
      lang: 'en',
      languages: ['vi'],
      shareLang: 'vi',
      statuses: { vi: { total: 4, current: 1, stale: 1, missing: 2, draft: 0 } },
    })

    const stale = await execute(
      getTranslatable,
      { presentationId: 'd1', lang: 'vi', status: 'stale' },
      api
    )
    expect(stale.data.total).toBe(1)
    expect(stale.data.segments[0]).toMatchObject({
      slideId: 's1',
      elementId: 'e1',
      pathKey: 'content',
      status: 'stale',
    })
    const missing = await execute(
      getTranslatable,
      { presentationId: 'd1', lang: 'vi', status: 'missing' },
      api
    )
    expect(missing.data.segments.map((s) => s.slideId)).toEqual(['s1', 'c1'])
    expect(
      (await execute(getTranslatable, { presentationId: 'd1', lang: 'invalid tag!' }, api)).error
        .code
    ).toBe('INVALID_LANG')
  })

  it('applies translation maps/arrays, manages shareLang/languages, supports dryRun, and saves via API', async () => {
    let savedDeck = baseDeck()
    const requests = []
    const api = {
      baseUrl: 'http://127.0.0.1:3002',
      readOnly: false,
      request: vi.fn(async (route, opts = {}) => {
        requests.push({ route, method: opts.method || 'GET', body: opts.body })
        if (opts.method === 'PUT') {
          savedDeck = { ...savedDeck, ...opts.body }
          return savedDeck
        }
        return savedDeck
      }),
    }
    const dry = await execute(
      setTranslations,
      {
        presentationId: 'd1',
        lang: 'ja',
        translations: { title: '四半期レビュー', 'e1.content': '<p>こんにちは</p>' },
        dryRun: true,
      },
      api
    )
    expect(dry.ok).toBe(true)
    expect(dry.data).toMatchObject({ dryRun: true, appliedCount: 2, languages: ['vi', 'ja'] })
    expect(requests.some((r) => r.method === 'PUT')).toBe(false)

    const applied = await execute(
      setTranslations,
      {
        presentationId: 'd1',
        lang: 'ja',
        translations: {
          title: '四半期レビュー',
          'e1.content': '<p>こんにちは</p>',
          's1.notes': '開会メモ',
        },
        shareLang: 'ja',
      },
      api
    )
    expect(applied.ok).toBe(true)
    expect(applied.data).toMatchObject({
      appliedCount: 3,
      shareLang: 'ja',
      languages: ['vi', 'ja'],
    })
    expect(requests.at(-1)).toMatchObject({ route: '/api/presentations/d1', method: 'PUT' })

    const cleared = await execute(
      setTranslations,
      { presentationId: 'd1', shareLang: null, languages: ['vi'] },
      api
    )
    expect(cleared.ok).toBe(true)
    expect(requests.at(-1).body.shareLang).toBeNull()
    expect(cleared.data.languages).toEqual(['vi'])

    expect(
      (
        await execute(
          setTranslations,
          { presentationId: 'd1', lang: 'vi', translations: { 'missing.key': 'x' } },
          api
        )
      ).error.code
    ).toBe('TRANSLATION_TARGET_NOT_FOUND')
    expect(
      (await execute(setTranslations, { presentationId: 'd1', shareLang: 'fr' }, api)).error.code
    ).toBe('INVALID_SHARE_LANG')
  })

  it('allows lang, languages, and shareLang in update_presentation patchSchema and rejects bad tags', async () => {
    let deck = { id: 'd1', title: 'Deck', lang: 'en', slides: [] }
    const api = {
      baseUrl: 'http://127.0.0.1:3002',
      readOnly: false,
      request: vi.fn(async (_route, opts = {}) =>
        opts.method === 'PUT' ? (deck = { ...deck, ...opts.body }) : deck
      ),
    }
    const ok = await execute(
      updatePresentation,
      {
        presentationId: 'd1',
        patch: { lang: 'en_US', languages: ['vi_VN', 'ja'], shareLang: 'vi_VN' },
      },
      api
    )
    expect(ok.ok).toBe(true)
    expect(ok.data).toMatchObject({ lang: 'en-US', languages: ['vi-VN', 'ja'], shareLang: 'vi-VN' })
    const bad = await execute(
      updatePresentation,
      { presentationId: 'd1', patch: { lang: 'not valid!' } },
      api
    )
    expect(bad.error.code).toBe('INVALID_LANG')
  })

  it('enforces workspace path guards on upload_media and posts multipart FormData', async () => {
    const api = {
      baseUrl: 'http://127.0.0.1:3002',
      readOnly: false,
      request: vi.fn(async (route, opts) => ({
        url: '/uploads/pic.png',
        deduped: false,
        route,
        hasForm: opts.body instanceof FormData,
        presId: opts.body.get('presentationId'),
      })),
    }
    await writeFile(path.join(root, 'pic.png'), Buffer.from('PNGDATA'))
    await writeFile(path.join(outside, 'secret.png'), Buffer.from('SECRET'))

    expect((await execute(uploadMedia, { file: '../secret.png' }, api)).error.code).toBe(
      'INVALID_PATH'
    )
    expect(
      (await execute(uploadMedia, { file: path.join(outside, 'secret.png') }, api)).error.code
    ).toBe('PATH_OUTSIDE_WORKSPACE')
    const uploaded = await execute(uploadMedia, { file: 'pic.png', presentationId: 'd1' }, api)
    expect(uploaded.ok).toBe(true)
    expect(uploaded.data).toMatchObject({
      url: '/uploads/pic.png',
      route: '/api/upload',
      hasForm: true,
      presId: 'd1',
    })
    expect(
      (await execute(uploadMedia, { file: 'pic.png' }, { ...api, readOnly: true })).error.code
    ).toBe('READ_ONLY')
  })
})
