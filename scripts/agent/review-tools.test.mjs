import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { execute } from './contracts.mjs'
import { createMcpServer } from './mcp-server.mjs'
import { findTool } from './catalog.mjs'
import { authoringReference, summarize } from './read-tools.mjs'
import { estimateElementTextHeight } from './text-wrap-estimator.mjs'

const gotoCalls = []
const slideCalls = []
vi.mock('playwright', () => ({
  chromium: {
    launch: vi.fn(async () => ({
      newContext: vi.fn(async () => ({
        route: vi.fn(async () => {}),
        routeWebSocket: vi.fn(async () => {}),
        newPage: vi.fn(async () => ({
          setDefaultTimeout: vi.fn(),
          setDefaultNavigationTimeout: vi.fn(),
          goto: vi.fn(async (url) => {
            gotoCalls.push(url)
            return { ok: () => true, status: () => 200 }
          }),
          waitForFunction: vi.fn(async () => {}),
          evaluate: vi.fn(async (_fn, arg) => {
            if (arg && typeof arg.horizontal === 'number') slideCalls.push(arg)
            return false
          }),
          screenshot: vi.fn(async () => Buffer.from('PNG_BYTES')),
        })),
      })),
      close: vi.fn(async () => {}),
    })),
  },
}))

const checkDeck = findTool('check_deck')
const previewDeck = findTool('preview_deck')

let root
let outside
beforeEach(async () => {
  gotoCalls.length = 0
  slideCalls.length = 0
  root = await mkdtemp(path.join(os.tmpdir(), 'navslides-agent-review-'))
  outside = await mkdtemp(path.join(os.tmpdir(), 'navslides-agent-outside-'))
  vi.stubEnv('NAVSLIDES_WORKSPACE', root)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

const makeApi = (deck) => ({
  baseUrl: 'http://127.0.0.1:3002',
  readOnly: false,
  request: vi.fn(async () => deck),
})

describe('review-tools: check_deck, preview_deck, and read-tools metadata', () => {
  it('detects bounds overflow, overlap (ignoring backdrop), small font, missing alt/notes, and excessive words', async () => {
    const manyWords = Array.from({ length: 85 }, (_, i) => `word${i}`).join(' ')
    const deck = {
      id: 'd1',
      title: 'Review Deck',
      lang: 'en',
      slides: [
        {
          id: 's1',
          notes: '',
          elements: [
            { id: 'bg', type: 'shape', x: 10, y: 10, width: 500, height: 460, zIndex: 0, text: '' },
            {
              id: 't1',
              type: 'text',
              x: 20,
              y: 20,
              width: 360,
              height: 220,
              zIndex: 1,
              fontSize: 10,
              content: `<p>${manyWords}</p>`,
            },
            {
              id: 't1b',
              type: 'text',
              x: 180,
              y: 100,
              width: 220,
              height: 120,
              zIndex: 2,
              fontSize: 16,
              content: '<p>Overlap</p>',
            },
            {
              id: 't2',
              type: 'text',
              x: 600,
              y: 50,
              width: 420,
              height: 100,
              zIndex: 2,
              fontSize: 16,
              content: '<p style="font-size: 9px">Tiny inline</p>',
            },
            {
              id: 'img1',
              type: 'image',
              x: 40,
              y: 300,
              width: 120,
              height: 120,
              src: '/uploads/a.png',
              alt: '',
              decorative: false,
            },
          ],
        },
      ],
    }
    const res = await execute(checkDeck, { deck }, makeApi(deck))
    expect(res.ok).toBe(true)
    const types = res.data.issues.map((i) => i.type)
    expect(types).toEqual(
      expect.arrayContaining([
        'bounds_overflow',
        'element_overlap',
        'small_font',
        'excessive_words',
        'missing_alt',
        'missing_notes',
      ])
    )
    expect(
      res.data.issues.some(
        (i) => i.type === 'element_overlap' && (i.elementId === 'bg' || i.otherElementId === 'bg')
      )
    ).toBe(false)
    expect(
      res.data.issues.some(
        (i) => i.type === 'element_overlap' && i.elementId === 't1' && i.otherElementId === 't1b'
      )
    ).toBe(true)
    expect(res.data.clean).toBe(false)
  })

  it('estimates CJK line-wrap height overflow accurately across localized translations', async () => {
    const cjk36 = '这是一个用于测试中文文本自动换行高度估算是否准确的长句子例子内容'
    expect(
      estimateElementTextHeight({
        type: 'text',
        width: 200,
        height: 100,
        fontSize: 20,
        content: `<p>${cjk36}</p>`,
      })
    ).toBeGreaterThan(120)
    const deck = {
      id: 'd2',
      title: 'Title',
      lang: 'en',
      languages: ['ja'],
      i18n: { ja: { title: { t: 'タイトル', s: 'deadbeef' } } },
      slides: [
        {
          id: 's1',
          notes: 'Presenter note',
          elements: [
            {
              id: 'e1',
              type: 'text',
              x: 40,
              y: 40,
              width: 220,
              height: 95,
              fontSize: 20,
              content: '<p>Short label</p>',
              i18n: { ja: { content: { t: `<p>${cjk36}</p>`, s: 'b896370f' } } },
            },
          ],
        },
      ],
    }
    const res = await execute(checkDeck, { presentationId: 'd2' }, makeApi(deck))
    expect(res.ok).toBe(true)
    const jaOverflow = res.data.issues.find((i) => i.lang === 'ja' && i.type === 'text_overflow')
    expect(jaOverflow).toMatchObject({ elementId: 'e1', slideId: 's1' })
    expect(res.data.issues.some((i) => i.lang === 'ja' && i.type === 'stale_translation')).toBe(
      true
    )
    expect(
      res.data.issues.some(
        (i) => i.lang === 'ja' && i.type === 'missing_translation' && i.pathKey === 'notes'
      )
    ).toBe(true)
    const jaOnly = await execute(checkDeck, { deck, lang: 'ja' }, makeApi(deck))
    expect(jaOnly.data.checkedLanguages).toEqual(['ja'])
  })

  it('validates check_deck input and lang arguments strictly', async () => {
    const api = makeApi({ id: 'd1', slides: [] })
    expect((await execute(checkDeck, {}, api)).error.code).toBe('INVALID_INPUT')
    expect(
      (await execute(checkDeck, { presentationId: 'd1', deck: { slides: [] } }, api)).error.code
    ).toBe('INVALID_INPUT')
    expect(
      (await execute(checkDeck, { deck: { lang: 'en', slides: [] }, lang: 'bad lang!' }, api)).error
        .code
    ).toBe('INVALID_LANG')
    expect(
      (
        await execute(
          checkDeck,
          { deck: { lang: 'en', languages: ['vi'], slides: [] }, lang: 'fr' },
          api
        )
      ).error.code
    ).toBe('LANGUAGE_NOT_FOUND')
  })

  it('renders localized deck and child slide previews cleanly into workspace and blocks escapes/overwrites', async () => {
    const deck = {
      id: 'p1',
      title: 'Preview',
      lang: 'en',
      languages: ['vi'],
      resolution: { width: 960, height: 540 },
      slides: [
        { id: 's1', elements: [], children: [{ id: 'c1', elements: [] }] },
        { id: 's2', elements: [] },
      ],
    }
    const api = makeApi(deck)
    const outDir = path.join(root, 'shots')
    await mkdir(outDir)
    expect(
      (await execute(previewDeck, { presentationId: 'p1', dir: 'missing-dir' }, api)).error.code
    ).toBe('FILE_NOT_FOUND')
    expect(
      (await execute(previewDeck, { presentationId: 'p1', dir: '../escape' }, api)).error.code
    ).toBe('INVALID_PATH')
    expect(
      (await execute(previewDeck, { presentationId: 'p1', dir: outside }, api)).error.code
    ).toBe('PATH_OUTSIDE_WORKSPACE')
    expect(
      (await execute(previewDeck, { presentationId: 'p1', dir: 'shots', lang: 'fr' }, api)).error
        .code
    ).toBe('LANGUAGE_NOT_FOUND')

    const res = await execute(previewDeck, { presentationId: 'p1', dir: 'shots', lang: 'vi' }, api)
    expect(res.ok).toBe(true)
    expect(res.data.lang).toBe('vi')
    expect(res.data.count).toBe(3)
    expect(gotoCalls[0]).toBe(
      'http://127.0.0.1:3002/api/presentations/p1/present?preview=true&lang=vi'
    )
    expect(slideCalls).toEqual([
      { horizontal: 0, vertical: 0 },
      { horizontal: 0, vertical: 1 },
      { horizontal: 1, vertical: 0 },
    ])
    expect(await readFile(path.join(outDir, 'slide-01-01.vi.png'), 'utf8')).toBe('PNG_BYTES')
    expect(
      (await execute(previewDeck, { presentationId: 'p1', dir: 'shots', lang: 'vi' }, api)).error
        .code
    ).toBe('FILE_EXISTS')
    await writeFile(path.join(outDir, 'slide-01.vi.png'), 'old')
    const ow = await execute(
      previewDeck,
      {
        presentationId: 'p1',
        dir: 'shots',
        lang: 'vi',
        slides: [1],
        includeChildren: false,
        overwrite: true,
      },
      api
    )
    expect(ow.ok).toBe(true)
    expect(await readFile(path.join(outDir, 'slide-01.vi.png'), 'utf8')).toBe('PNG_BYTES')

    const [ct, st] = InMemoryTransport.createLinkedPair()
    const srv = createMcpServer(api),
      cli = new Client({ name: 'preview-test', version: '1.0.0' })
    await Promise.all([srv.connect(st), cli.connect(ct)])
    const mcpRes = await cli.callTool({
      name: 'preview_deck',
      arguments: {
        presentationId: 'p1',
        dir: 'shots',
        lang: 'vi',
        slides: [1],
        includeChildren: false,
        overwrite: true,
      },
    })
    expect(mcpRes.content.filter((c) => c.type === 'image')).toHaveLength(1)
    expect(mcpRes.content[1]).toMatchObject({
      type: 'image',
      mimeType: 'image/png',
      data: Buffer.from('PNG_BYTES').toString('base64'),
    })
    await cli.close()
    await srv.close()
  })

  it('surfaces interactiveVisualPresets, chartOptions, and deck language summary in read-tools', () => {
    const ref = authoringReference()
    expect(ref.interactiveVisualPresets.map((p) => p.id)).toEqual([
      'ray-optics',
      'image-compare',
      'music-notation',
      'gantt-mermaid',
      'neural-net',
    ])
    expect(ref.chartOptions.extendedFlags).toEqual(
      expect.arrayContaining(['horizontal', 'stacked100', 'waterfall', 'areaFill'])
    )
    const summary = summarize(
      {
        id: 'p2',
        title: 'Hello',
        lang: 'en',
        languages: ['vi'],
        shareLang: 'vi',
        slides: [
          {
            id: 's1',
            elements: [
              { id: 'e1', type: 'text', x: 0, y: 0, width: 100, height: 50, content: '<p>Hi</p>' },
            ],
          },
        ],
      },
      { baseUrl: 'http://127.0.0.1:3002' }
    )
    expect(summary).toMatchObject({
      lang: 'en',
      languages: ['vi'],
      shareLang: 'vi',
      translationStatus: { vi: { total: 2, missing: 2 } },
    })
  })
})
