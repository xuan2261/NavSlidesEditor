import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const vendorHelpers = require('../../server/utils/server-raster-vendor-route.js')
const { renderCurvedLineSvgToPng } = require('../../server/utils/server-curved-line-capture.js')
const providerRegistry = require('../../server/utils/server-raster-provider.js')
const { createRasterSession } = require('../../electron/raster-protocol.js')
const { createElectronRasterProvider } = require('../../electron/raster-provider.js')
const { startServer, stopServer } = require('../../server/index.js')
const root = resolve(__dirname, '..', '..')

function makeSessionApi() {
  const created = []
  const session = {
    defaultSession: { untouched: true },
    fromPartition: vi.fn((partition, opts) => {
      const ses = {
        partition,
        opts,
        handlers: {},
        setPermissionRequestHandler: vi.fn((fn) => (ses.permReq = fn)),
        setPermissionCheckHandler: vi.fn((fn) => (ses.permCheck = fn)),
        webRequest: { onBeforeRequest: vi.fn((filter, fn) => (ses.beforeReq = { filter, fn })) },
        protocol: { handle: vi.fn((s, fn) => (ses.handlers[s] = fn)), unhandle: vi.fn() },
        clearStorageData: vi.fn(async () => {}),
        closeAllConnections: vi.fn(),
      }
      return (created.push(ses), ses)
    }),
  }
  return { session, created }
}

function makeEnv({ boxes = {}, exportError = null, hang = false } = {}) {
  const { session, created } = makeSessionApi()
  const net = { fetch: vi.fn(async () => new Response('ok', { status: 200 })) }
  const windows = []
  class BrowserWindow {
    constructor(opts) {
      const cmds = []
      let attached = false
      const events = {}
      this.opts = opts
      this.destroyed = false
      this.destroy = vi.fn(() => (this.destroyed = true))
      this.isDestroyed = () => this.destroyed
      this.loadURL = vi.fn(async () => (hang ? new Promise(() => {}) : undefined))
      this.webContents = {
        debugger: {
          commands: cmds,
          attach: vi.fn(() => (attached = true)),
          detach: vi.fn(() => (attached = false)),
          isAttached: () => attached,
          sendCommand: vi.fn(
            async (m, p) => (
              cmds.push([m, p]),
              m === 'Page.captureScreenshot' ? { data: Buffer.from('png').toString('base64') } : {}
            )
          ),
        },
        getURL: () => '',
        setWindowOpenHandler: vi.fn((fn) => (this.openHandler = fn)),
        on: vi.fn((ev, fn) => (events[ev] = fn)),
        emit: (ev, ...args) => events[ev]?.(...args),
        executeJavaScript: vi.fn(async (code) => {
          if (code.includes('__navslidesExportError'))
            return exportError ? { error: exportError } : { ready: true }
          if (code.includes('document.fonts') || code.includes('freezeAnimations')) return true
          if (code.includes('renderCurvedLineSvgToPng')) {
            if (boxes.lineFail) throw new Error('svg failed')
            return 'data:image/png;base64,line-ok'
          }
          const m = code.match(/\)\(\.\.\.(\[.*\])\)$/)
          const [slideIdx, id, opt] = m ? JSON.parse(m[1]) : [0, null, null]
          const key = id ?? `slide:${slideIdx}`
          if (!opt) return boxes[key] !== false
          if (boxes[key] === 'throw') throw new Error('missing target')
          if (opt.checkGame && boxes.gameFail) throw new Error('Authored game media failed')
          return boxes[key] || [10, 20, 110, 120, 100, 100, 0, 0]
        }),
      }
      windows.push(this)
    }
  }
  return { BrowserWindow, session, net, created, windows }
}

describe('Electron raster protocol & provider', () => {
  afterEach(() => {
    providerRegistry.resetRasterProvider()
    vi.restoreAllMocks()
  })

  it('isolates ephemeral session, enforces entry/vendor/upload routing, and disposes idempotently', async () => {
    const { session, created } = makeSessionApi()
    const net = { fetch: vi.fn(async () => new Response('svg', { status: 200 })) }
    expect(
      createRasterSession({ session, net, vendorHelpers, baseUrl: '', html: '<p/>' }).entryUrl
    ).toBe(`${vendorHelpers.RASTER_ORIGIN}/`)
    const handle = createRasterSession({
      session,
      net,
      vendorHelpers,
      baseUrl: 'http://127.0.0.1:3002/',
      html: '<h1>ok</h1>',
    })
    const ses = created[1]
    expect(ses.partition).toMatch(/^navslides-raster-/)
    expect(ses.opts).toEqual({ cache: false })
    expect(session.defaultSession).toEqual({ untouched: true })
    const cb = vi.fn()
    ses.permReq({}, 'media', cb)
    expect(cb).toHaveBeenCalledWith(false)
    expect(ses.permCheck({}, 'fullscreen')).toBe(false)
    ses.beforeReq.fn({}, cb)
    expect(cb).toHaveBeenLastCalledWith({ cancel: true })
    expect(ses.beforeReq.filter.urls).toEqual(['ws://*/*', 'wss://*/*', 'file://*/*', 'ftp://*/*'])
    expect(handle.entryUrl).toMatch(/^http:\/\/127\.0\.0\.1:3002\/__navslides-raster-/)
    const httpFn = ses.handlers.http
    const first = await httpFn({ method: 'GET', url: handle.entryUrl })
    expect([
      first.status,
      await first.text(),
      (await httpFn({ method: 'GET', url: handle.entryUrl })).type,
    ]).toEqual([200, '<h1>ok</h1>', 'error'])
    const hit = await httpFn({
      method: 'GET',
      url: 'https://cdn.jsdelivr.net/npm/d3/dist/d3.min.js',
    })
    expect([hit.status, hit.headers.get('access-control-allow-origin')]).toEqual([200, '*'])
    expect(
      (await httpFn({ method: 'GET', url: 'http://127.0.0.1:3002/vendor/%2e%2e/package.json' }))
        .type
    ).toBe('error')
    expect(
      (await httpFn({ method: 'GET', url: 'http://127.0.0.1:3002/vendor/missing.js' })).type
    ).toBe('error')
    const up = { method: 'GET', url: 'http://127.0.0.1:3002/uploads/a.svg' }
    await httpFn(up)
    expect(net.fetch).toHaveBeenCalledWith(up, {
      bypassCustomProtocolHandlers: true,
      redirect: 'error',
    })
    expect((await httpFn({ method: 'POST', url: up.url })).type).toBe('error')
    expect((await httpFn({ method: 'GET', url: 'https://evil.example.com/x.js' })).type).toBe(
      'error'
    )
    await Promise.all([handle.dispose(), handle.dispose()])
    expect(ses.protocol.unhandle).toHaveBeenCalledTimes(2)
    expect(ses.clearStorageData).toHaveBeenCalledTimes(1)
  })

  it('captures viewport, tall-deck, line, game, background, error policies, and abort/dispose cleanup', async () => {
    const res = { width: 960, height: 540 }
    const env = makeEnv({ boxes: { tall: [0, 50, 200, 900, 200, 850, 0, 1200], skip: 'throw' } })
    const provider = createElectronRasterProvider({
      ...env,
      vendorHelpers,
      renderCurvedLineSvgToPng,
    })
    expect(env.windows).toHaveLength(0)
    const rasters = await provider.captureElements(
      '<html/>',
      [
        { id: 'fit', slideIndex: 0, type: 'html' },
        { id: 'skip', slideIndex: 0, type: 'html' },
        { id: 'tall', slideIndex: 2, type: 'image' },
        {
          id: 'curve',
          slideIndex: 0,
          type: 'line',
          geometry: { left: 0, top: 0, width: 100, height: 50 },
        },
        { id: 'game1', slideIndex: 0, type: 'game' },
      ],
      {
        resolution: res,
        scale: 2,
        baseUrl: '',
        signal: new AbortController().signal,
        remainingMs: () => 5000,
      }
    )
    expect(rasters.curve).toBe('data:image/png;base64,line-ok')
    expect(rasters.skip).toBeUndefined()
    const win = env.windows[0]
    expect(win.opts.webPreferences).toMatchObject({
      offscreen: true,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    })
    expect(win.openHandler({ url: 'https://evil.test' })).toEqual({ action: 'deny' })
    const navEv = { preventDefault: vi.fn() }
    win.webContents.emit('will-navigate', navEv, 'https://evil.test')
    expect(navEv.preventDefault).toHaveBeenCalled()
    const shots = win.webContents.debugger.commands.filter(([m]) => m === 'Page.captureScreenshot')
    expect(shots[0][1].captureBeyondViewport).toBe(false)
    expect(shots[1][1]).toMatchObject({
      captureBeyondViewport: true,
      clip: { x: 0, y: 1250, width: 200, height: 850, scale: 1 },
    })
    expect(
      await provider.captureBackground('<html/>', { resolution: res, scale: 2, baseUrl: '' })
    ).toMatch(/^data:image\/png;base64,/)
    expect(
      env.windows[1].webContents.debugger.commands.some(
        ([m]) => m === 'Emulation.setDefaultBackgroundColorOverride'
      )
    ).toBe(false)

    const errP = createElectronRasterProvider({
      ...makeEnv({ exportError: { message: 'bad semantic' } }),
      vendorHelpers,
      renderCurvedLineSvgToPng,
    })
    await expect(
      errP.captureBackground('<html/>', { resolution: res, scale: 2, baseUrl: '' })
    ).rejects.toThrow(/bad semantic/)
    const gErr = createElectronRasterProvider({
      ...makeEnv({ boxes: { gameFail: true, lineFail: true } }),
      vendorHelpers,
      renderCurvedLineSvgToPng,
    })
    await expect(
      gErr.captureElements('<html/>', [{ id: 'g', slideIndex: 0, type: 'game' }], {
        resolution: res,
        scale: 2,
        baseUrl: '',
      })
    ).rejects.toThrow(/Failed to capture game/)
    await expect(
      gErr.captureElements(
        '<html/>',
        [
          {
            id: 'l',
            slideIndex: 0,
            type: 'line',
            geometry: { left: 0, top: 0, width: 10, height: 10 },
          },
        ],
        { resolution: res, scale: 2, baseUrl: '' }
      )
    ).rejects.toThrow(/Failed to capture line/)

    const hangEnv = makeEnv({ hang: true })
    const hangP = createElectronRasterProvider({
      ...hangEnv,
      vendorHelpers,
      renderCurvedLineSvgToPng,
    })
    const ac = new AbortController()
    const pending = hangP.captureBackground('<html/>', {
      resolution: res,
      scale: 2,
      baseUrl: '',
      signal: ac.signal,
    })
    await Promise.resolve()
    ac.abort(new Error('aborted'))
    await expect(pending).rejects.toThrow('aborted')
    await hangP.dispose()
    expect(hangEnv.windows[0].destroy).toHaveBeenCalled()
  })

  it('wires rasterProvider into electron/main.js and server/index.js with socket.io-client and lifecycle safety', async () => {
    const mainSrc = readFileSync(resolve(root, 'electron', 'main.js'), 'utf8')
    expect(mainSrc).toContain('createElectronRasterProvider')
    expect(mainSrc).toContain('sandbox: true')
    for (const forbidden of ['preload:', 'ipcMain', 'no-sandbox'])
      expect(mainSrc).not.toContain(forbidden)

    const { createServer } = require('node:net')
    const occupied = createServer()
    await new Promise((r) => occupied.listen(0, '127.0.0.1', r))
    const pFail = {
      captureElements: vi.fn(),
      captureBackground: vi.fn(),
      dispose: vi.fn(async () => {}),
    }
    try {
      await expect(
        startServer(occupied.address().port, { host: '127.0.0.1', rasterProvider: pFail })
      ).rejects.toThrow()
      expect(pFail.dispose).toHaveBeenCalledTimes(1)
      expect(providerRegistry.getRasterProvider()).toBeNull()
    } finally {
      await new Promise((r) => occupied.close(r))
    }

    const p1 = {
      captureElements: vi.fn(),
      captureBackground: vi.fn(),
      dispose: vi.fn(async () => {}),
    }
    const pOther = { captureElements: vi.fn(), captureBackground: vi.fn() }
    const srv = await startServer(0, { host: '127.0.0.1', rasterProvider: p1 })
    try {
      expect(providerRegistry.getRasterProvider()).toBe(p1)
      expect(srv.navslidesRasterProvider).toBe(p1)
      expect(
        (await fetch(`http://127.0.0.1:${srv.address().port}/vendor/socket.io/socket.io.min.js`))
          .status
      ).toBe(200)
      providerRegistry.setRasterProvider(pOther)
    } finally {
      await stopServer(srv, { drainTimeoutMs: 500 })
    }
    expect(p1.dispose).toHaveBeenCalledTimes(1)
    expect(providerRegistry.getRasterProvider()).toBe(pOther)
  })
})
