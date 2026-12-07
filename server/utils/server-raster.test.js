import { afterEach, describe, expect, it, vi } from 'vitest'
import Module, { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { generatePrintHTML } from 'revealjs-shared'

const require = createRequire(import.meta.url)
const rasterModule = require('./server-raster.js')
const vendorModule = require('./server-raster-vendor-route.js')
const poolModule = require('./server-raster-pool.js')
const providerModule = require('./server-raster-provider.js')
const curvedLineModule = require('./server-curved-line-capture.js')

const { __private } = rasterModule
const { createRasterPool } = poolModule
const { getRasterProvider, loadPlaywrightChromium, resetRasterProvider, setRasterProvider } =
  providerModule

function makeRoute(url, method) {
  return {
    request: () => ({
      url: () => url,
      ...(method ? { method: () => method } : {}),
    }),
    abort: vi.fn(async () => {}),
    continue: vi.fn(async () => {}),
    fulfill: vi.fn(async () => {}),
  }
}

describe('server-raster route isolation', () => {
  it('does not collect hidden elements as raster targets', () => {
    const targets = __private.collectRasterTargets(
      {
        slides: [
          {
            elements: [
              { id: 'html-visible', type: 'html' },
              { id: 'html-hidden', type: 'html', hidden: true },
              { id: 'latex-hidden', type: 'latex', hidden: true },
            ],
          },
        ],
      },
      new Set(['html', 'latex'])
    )

    expect(targets).toEqual([{ id: 'html-visible', slideIndex: 0, type: 'html' }])
  })

  it('assigns fresh ids to visible raster elements missing one', () => {
    const element = { type: 'html', content: '<p>Missing id</p>' }
    const targets = __private.collectRasterTargets(
      { slides: [{ elements: [element] }] },
      new Set(['html'])
    )

    expect(element.id).toEqual(expect.any(String))
    expect(targets).toEqual([{ id: element.id, slideIndex: 0, type: 'html' }])
  })

  it('rejects duplicate visible raster target ids', () => {
    expect(() =>
      __private.collectRasterTargets(
        {
          slides: [
            { elements: [{ id: 'duplicate', type: 'html' }] },
            { elements: [{ id: 'duplicate', type: 'latex' }] },
          ],
        },
        new Set(['html', 'latex'])
      )
    ).toThrow(/Duplicate raster target id/)
  })

  it('collects only safe images with CSS filters or rounded corners', () => {
    const targets = __private.collectRasterTargets(
      {
        slides: [
          {
            elements: [
              { id: 'plain', type: 'image', src: 'data:image/png;base64,AAA' },
              {
                id: 'filtered',
                type: 'image',
                src: 'data:image/png;base64,AAA',
                filterBrightness: 120,
              },
              {
                id: 'rounded-upload',
                type: 'image',
                src: '/uploads/rounded.png',
                borderRadius: 12,
              },
              {
                id: 'remote',
                type: 'image',
                src: 'https://example.com/remote.png',
                filterGrayscale: 100,
              },
              {
                id: 'unsafe-upload-path',
                type: 'image',
                src: '/uploads/%2e%2e/secret.png',
                borderRadius: 12,
              },
            ],
          },
        ],
      },
      new Set(['image'])
    )

    expect(targets).toEqual([
      { id: 'filtered', slideIndex: 0, type: 'image' },
      { id: 'rounded-upload', slideIndex: 0, type: 'image' },
    ])
  })

  it('blocks outbound network requests when baseUrl is empty', async () => {
    let handler
    const page = {
      route: vi.fn(async (_pattern, callback) => {
        handler = callback
      }),
    }

    await __private.installVendorRoute(page, '')

    const route = makeRoute('https://evil.example.com/tracker.js')
    await handler(route)

    expect(route.abort).toHaveBeenCalledWith('blockedbyclient')
    expect(route.continue).not.toHaveBeenCalled()
  })

  it('allows data URLs without baseUrl', async () => {
    let handler
    const page = {
      route: vi.fn(async (_pattern, callback) => {
        handler = callback
      }),
    }

    await __private.installVendorRoute(page, '')

    const route = makeRoute('data:image/png;base64,AAA')
    await handler(route)

    expect(route.continue).toHaveBeenCalled()
    expect(route.abort).not.toHaveBeenCalled()
  })

  it('allows same-origin requests when baseUrl is configured', async () => {
    let handler
    const page = {
      route: vi.fn(async (_pattern, callback) => {
        handler = callback
      }),
    }

    await __private.installVendorRoute(page, 'http://127.0.0.1:3002')

    const route = makeRoute('http://127.0.0.1:3002/uploads/example.png')
    await handler(route)

    expect(route.continue).toHaveBeenCalled()
    expect(route.abort).not.toHaveBeenCalled()
  })

  it('allows same-origin requests when baseUrl has trailing slash', async () => {
    let handler
    const page = {
      route: vi.fn(async (_pattern, callback) => {
        handler = callback
      }),
    }

    await __private.installVendorRoute(page, 'http://127.0.0.1:3002/')

    const route = makeRoute('http://127.0.0.1:3002/uploads/example.png')
    await handler(route)

    expect(route.continue).toHaveBeenCalled()
    expect(route.abort).not.toHaveBeenCalled()
  })

  it('restricts same-origin passthrough to GET/HEAD /uploads/ without encoded traversal', async () => {
    let handler
    const page = {
      route: vi.fn(async (_pattern, callback) => {
        handler = callback
      }),
    }

    await __private.installVendorRoute(page, 'http://127.0.0.1:3002')

    for (const [url, method] of [
      ['http://127.0.0.1:3002/api/presentations', 'GET'],
      ['http://127.0.0.1:3002/uploads/%2e%2e/secret.png', 'GET'],
      ['http://127.0.0.1:3002/uploads/example.png', 'POST'],
    ]) {
      const blocked = makeRoute(url, method)
      await handler(blocked)
      expect(blocked.abort).toHaveBeenCalledWith('blockedbyclient')
      expect(blocked.continue).not.toHaveBeenCalled()
    }

    const allowedGet = makeRoute('http://127.0.0.1:3002/uploads/example.png', 'GET')
    await handler(allowedGet)
    expect(allowedGet.continue).toHaveBeenCalled()
    expect(allowedGet.abort).not.toHaveBeenCalled()

    const allowedHead = makeRoute('http://127.0.0.1:3002/uploads/example.png', 'HEAD')
    await handler(allowedHead)
    expect(allowedHead.continue).toHaveBeenCalled()
    expect(allowedHead.abort).not.toHaveBeenCalled()
  })

  it('renders offline syntax highlighting and denies outbound and traversal requests', async () => {
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.NAVSLIDES_CHROMIUM_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    })
    try {
      const page = await browser.newPage()
      const html = generatePrintHTML(
        {
          slides: [
            {
              id: 'offline',
              elements: [
                {
                  id: 'code',
                  type: 'code',
                  content: 'const answer = 42;',
                  language: 'javascript',
                  x: 0,
                  y: 0,
                  width: 300,
                  height: 100,
                },
              ],
            },
          ],
        },
        { autoPrint: false, includePrintBar: false }
      )
      await vendorModule.loadRasterHTML(page, html, '')
      await page.waitForFunction('window.__navslidesExportReady === true', null, { timeout: 15000 })
      const colors = await page.evaluate(() => {
        const code = document.querySelector('.slide-page code')
        return [
          getComputedStyle(code).color,
          getComputedStyle(code.querySelector('.hljs-keyword')).color,
        ]
      })
      expect(colors[1]).not.toBe(colors[0])
      for (const url of [
        'https://evil.example.com/tracker.js',
        '/vendor/%2e%2e%2fpackage.json',
        '/uploads/private.png',
      ]) {
        const failed = page.waitForEvent('requestfailed', (request) =>
          request.url().endsWith(new URL(url, page.url()).pathname)
        )
        await page.evaluate((url) => fetch(url).catch(() => null), url)
        expect((await failed).failure().errorText).toContain('ERR_BLOCKED_BY_CLIENT')
      }
    } finally {
      await browser.close()
    }
  }, 60000)

  it('blocks WebSocket connections inside installVendorRoute when routeWebSocket is available', async () => {
    let wsHandler
    const page = {
      route: vi.fn(async () => {}),
      routeWebSocket: vi.fn(async (_pattern, callback) => {
        wsHandler = callback
      }),
    }

    await __private.installVendorRoute(page, '')

    expect(page.routeWebSocket).toHaveBeenCalledWith('**/*', expect.any(Function))
    const ws = { close: vi.fn() }
    wsHandler(ws)
    expect(ws.close).toHaveBeenCalledWith({ code: 1008, reason: 'Blocked' })
  })

  it('bounds viewport resolution to <= 8192px per side and <= 32,000,000 total area', () => {
    expect(__private.getResolution({ resolution: { width: 12000, height: 1000 } })).toEqual({
      width: 8192,
      height: 1000,
    })

    const square = __private.getResolution({ resolution: { width: 8192, height: 8192 } })
    expect(square.width).toBeLessThanOrEqual(8192)
    expect(square.height).toBeLessThanOrEqual(8192)
    expect(square.width * square.height).toBeLessThanOrEqual(32_000_000)

    const extreme = __private.getResolution({ resolution: { width: 50000, height: 50000 } })
    expect(extreme.width).toBeLessThanOrEqual(8192)
    expect(extreme.height).toBeLessThanOrEqual(8192)
    expect(extreme.width * extreme.height).toBeLessThanOrEqual(32_000_000)

    expect(__private.getResolution({ resolution: { width: -10, height: Number.NaN } })).toEqual({
      width: 960,
      height: 540,
    })
  })

  it('rasterizes a presentation with pptxSemantic cleanly without hanging on missing font resources', async () => {
    const hash = 'a'.repeat(64)
    const defId = 'ppt/slides/slide1.xml#sp:1'
    const instId = 's1:sp1'
    const semanticPresentation = {
      id: 'semantic-raster-deck',
      title: 'Semantic Raster Test',
      resolution: { width: 960, height: 540 },
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: instId,
              pptxInstanceId: instId,
              type: 'text',
              x: 40,
              y: 40,
              width: 300,
              height: 80,
              content: '<p>Semantic headline</p>',
            },
            {
              id: 'html-box',
              type: 'html',
              x: 40,
              y: 160,
              width: 240,
              height: 100,
              content: '<div style="background:#2563eb;color:#fff;padding:12px">Raster Me</div>',
            },
          ],
        },
      ],
      pptxSemantic: {
        schemaVersion: 1,
        definitions: {
          [defId]: {
            id: defId,
            kind: 'text',
            origin: 'source',
            source: { partUri: 'ppt/slides/slide1.xml', nativeId: '1', preconditionHash: hash },
            components: [],
            content: {},
          },
        },
        instances: {
          [instId]: {
            id: instId,
            definitionId: defId,
            slideId: 's1',
            parentInstanceId: null,
            localTransform: [1, 0, 0, 1, 0, 0],
            paintIndex: 0,
            hidden: false,
            overrides: {},
          },
        },
        styles: {},
        fonts: {},
      },
    }

    const startedAt = Date.now()
    const rasters = await rasterModule.getServerRasters(semanticPresentation)
    const elapsedMs = Date.now() - startedAt

    expect(rasters['html-box']).toMatch(/^data:image\/png;base64,/)
    expect(elapsedMs).toBeLessThan(12000)
  }, 60000)

  it('falls back cleanly for non-semantic raster targets when semantic font roots are unconfigured', async () => {
    const prevRoots = process.env.NAVSLIDES_PPTX_FONT_ROOTS
    delete process.env.NAVSLIDES_PPTX_FONT_ROOTS
    try {
      const hash = 'b'.repeat(64)
      const defId = 'ppt/slides/slide1.xml#sp:2'
      const instId = 's1:sp2'
      const deckWithUnconfiguredFonts = {
        id: 'semantic-missing-fonts',
        resolution: { width: 960, height: 540 },
        slides: [
          {
            id: 's1',
            elements: [
              {
                id: 'html-target',
                type: 'html',
                x: 20,
                y: 20,
                width: 200,
                height: 80,
                content: '<p>Non-semantic target</p>',
              },
            ],
          },
        ],
        // Invalid/incomplete semantic structure triggers prepareSemanticOutputResources failure;
        // non-semantic raster targets must still capture without hanging or returning 500.
        pptxSemantic: {
          schemaVersion: 2,
          definitions: {
            [defId]: {
              id: defId,
              kind: 'text',
              origin: 'source',
              source: { partUri: 'ppt/slides/slide1.xml', nativeId: '2', preconditionHash: hash },
              components: [],
              content: {},
            },
          },
          instances: {
            [instId]: {
              id: instId,
              definitionId: defId,
              slideId: 's1',
              parentInstanceId: null,
              localTransform: [1, 0, 0, 1, 0, 0],
              paintIndex: 0,
              hidden: false,
              overrides: {},
            },
          },
          styles: {},
          fonts: {},
        },
      }

      let capturedHtml = ''
      const rasters = await rasterModule.getServerRasters(deckWithUnconfiguredFonts, {
        capture: async (html, targets) => {
          capturedHtml = html
          return Object.fromEntries(targets.map((t) => [t.id, 'data:image/png;base64,ok']))
        },
      })
      expect(rasters['html-target']).toBe('data:image/png;base64,ok')
      expect(capturedHtml).not.toContain('data-navslides-semantic-payload')
      expect(capturedHtml).toContain('data-export-element-id="html-target"')
    } finally {
      if (prevRoots !== undefined) process.env.NAVSLIDES_PPTX_FONT_ROOTS = prevRoots
    }
  })
})

describe('server-raster-pool', () => {
  it('enforces maxConcurrent active slots and drains queued work', async () => {
    const pool = createRasterPool({ maxConcurrent: 2, maxQueued: 4, timeoutMs: 5000 })
    let active = 0
    let maxObserved = 0
    const releases = []

    const tasks = [1, 2, 3, 4].map((id) =>
      pool.withRasterSlot(async () => {
        active += 1
        maxObserved = Math.max(maxObserved, active)
        await new Promise((resolve) => releases.push(resolve))
        active -= 1
        return id
      })
    )

    await new Promise((resolve) => setTimeout(resolve, 15))
    expect(active).toBe(2)
    expect(maxObserved).toBe(2)

    while (releases.length > 0) {
      releases.shift()()
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    await expect(Promise.all(tasks)).resolves.toEqual([1, 2, 3, 4])
    expect(maxObserved).toBe(2)
    expect(active).toBe(0)
  })

  it('rejects immediately with RASTER_BUSY (503) when the wait queue overflows', async () => {
    const pool = createRasterPool({ maxConcurrent: 1, maxQueued: 1, timeoutMs: 5000 })
    let releaseFirst
    const firstStarted = new Promise((resolve) => {
      releaseFirst = resolve
    })
    let finishFirst

    const first = pool.withRasterSlot(async () => {
      releaseFirst()
      await new Promise((resolve) => {
        finishFirst = resolve
      })
      return 'first'
    })
    await firstStarted

    const queued = pool.withRasterSlot(async () => 'queued')
    await expect(pool.withRasterSlot(async () => 'overflow')).rejects.toMatchObject({
      code: 'RASTER_BUSY',
      status: 503,
    })

    finishFirst()
    await expect(first).resolves.toBe('first')
    await expect(queued).resolves.toBe('queued')
    await expect(pool.withRasterSlot(async () => 'after-drain')).resolves.toBe('after-drain')
  })

  it('aborts signal, invokes cleanup callbacks, releases slot, and rejects with RASTER_TIMEOUT (504)', async () => {
    const pool = createRasterPool({ maxConcurrent: 1, maxQueued: 1, timeoutMs: 5000 })
    const cleanup = vi.fn(async () => {})
    let capturedSignal
    let initialRemaining

    await expect(
      pool.withRasterSlot(
        async ({ signal, remainingMs, registerCleanup }) => {
          capturedSignal = signal
          initialRemaining = remainingMs()
          registerCleanup(cleanup)
          await new Promise(() => {})
        },
        { timeoutMs: 30 }
      )
    ).rejects.toMatchObject({
      code: 'RASTER_TIMEOUT',
      status: 504,
    })

    expect(initialRemaining).toBeGreaterThan(0)
    expect(capturedSignal.aborted).toBe(true)
    expect(cleanup).toHaveBeenCalledTimes(1)
    await expect(pool.withRasterSlot(async () => 'recovered')).resolves.toBe('recovered')
  })
})

describe('server-raster-provider delegation', () => {
  afterEach(() => {
    resetRasterProvider()
    vi.restoreAllMocks()
  })

  it('validates provider contracts and resets cleanly', () => {
    expect(getRasterProvider()).toBeNull()
    expect(() => setRasterProvider({})).toThrow(TypeError)
    expect(() => setRasterProvider({ captureElements: () => {} })).toThrow(TypeError)
    const provider = { captureElements: vi.fn(), captureBackground: vi.fn() }
    expect(setRasterProvider(provider)).toBe(provider)
    expect(getRasterProvider()).toBe(provider)
    expect(setRasterProvider(null)).toBeNull()
    expect(getRasterProvider()).toBeNull()
    expect(typeof curvedLineModule.renderCurvedLineSvgToPng).toBe('function')
  })

  it('delegates getServerRasters to active provider and preserves capture override precedence', async () => {
    const provider = {
      captureElements: vi.fn(async (_html, targets, opts) => {
        expect(opts.signal).toBeInstanceOf(AbortSignal)
        expect(typeof opts.remainingMs).toBe('function')
        expect(typeof opts.registerCleanup).toBe('function')
        return Object.fromEntries(targets.map((t) => [t.id, 'data:image/png;base64,provider']))
      }),
      captureBackground: vi.fn(),
    }
    setRasterProvider(provider)
    const deck = {
      resolution: { width: 960, height: 540 },
      slides: [
        { id: 's1', elements: [{ id: 'h1', type: 'html', x: 0, y: 0, width: 100, height: 50 }] },
      ],
    }

    const fromProvider = await rasterModule.getServerRasters(deck, {
      baseUrl: 'http://127.0.0.1:3002/',
    })
    expect(fromProvider).toEqual({ h1: 'data:image/png;base64,provider' })
    expect(provider.captureElements).toHaveBeenCalledTimes(1)
    expect(provider.captureElements.mock.calls[0][2]).toMatchObject({
      resolution: { width: 960, height: 540 },
      baseUrl: 'http://127.0.0.1:3002',
    })

    const customCapture = vi.fn(async () => ({ h1: 'data:image/png;base64,override' }))
    const fromOverride = await rasterModule.getServerRasters(deck, { capture: customCapture })
    expect(fromOverride).toEqual({ h1: 'data:image/png;base64,override' })
    expect(customCapture).toHaveBeenCalledTimes(1)
    expect(provider.captureElements).toHaveBeenCalledTimes(1)
  })

  it('throws clear error with cause when playwright is unavailable and no provider is active', async () => {
    const origLoad = Module._load
    const causeErr = Object.assign(new Error("Cannot find module 'playwright'"), {
      code: 'MODULE_NOT_FOUND',
    })
    vi.spyOn(Module, '_load').mockImplementation((request, parent, isMain) => {
      if (request === 'playwright') throw causeErr
      return origLoad.call(Module, request, parent, isMain)
    })

    let thrown
    try {
      loadPlaywrightChromium()
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(Error)
    expect(thrown.message).toMatch(/npx playwright install chromium/i)
    expect(thrown.cause).toBe(causeErr)

    const deck = {
      resolution: { width: 960, height: 540 },
      slides: [
        { id: 's1', elements: [{ id: 'h1', type: 'html', x: 0, y: 0, width: 100, height: 50 }] },
      ],
    }
    await expect(rasterModule.getServerRasters(deck)).rejects.toMatchObject({
      message: expect.stringMatching(/npx playwright install chromium/i),
      cause: causeErr,
    })
  })
})
