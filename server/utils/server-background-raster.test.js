import { afterEach, describe, expect, it, vi } from 'vitest'
import Module, { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const rasterModule = require('./server-background-raster.js')
const providerModule = require('./server-raster-provider.js')

const { rasterizeBackground } = rasterModule
const { resetRasterProvider, setRasterProvider } = providerModule

describe('server-background-raster', () => {
  afterEach(() => {
    resetRasterProvider()
    vi.restoreAllMocks()
  })

  it('rasterizes gradient backgrounds to PNG data URI', async () => {
    const dataUri = await rasterizeBackground(
      { type: 'gradient', gradient: 'linear-gradient(90deg, #0f172a, #e2e8f0)' },
      { width: 960, height: 540 }
    )

    expect(typeof dataUri).toBe('string')
    expect(dataUri.startsWith('data:image/png;base64,')).toBe(true)
  }, 60000)

  it('delegates rasterizeBackground to the active raster provider when configured', async () => {
    const captureBackground = vi.fn(async (_html, opts) => {
      expect(opts.resolution).toEqual({ width: 1280, height: 720 })
      expect(opts.baseUrl).toBe('http://127.0.0.1:3002')
      expect(opts.signal).toBeInstanceOf(AbortSignal)
      expect(typeof opts.remainingMs).toBe('function')
      expect(typeof opts.registerCleanup).toBe('function')
      return 'data:image/png;base64,bg-provider'
    })
    setRasterProvider({ captureElements: vi.fn(), captureBackground })

    const out = await rasterizeBackground(
      { type: 'gradient', gradient: 'linear-gradient(90deg, #111, #222)' },
      { width: 1280, height: 720 },
      { baseUrl: 'http://127.0.0.1:3002' }
    )

    expect(out).toBe('data:image/png;base64,bg-provider')
    expect(captureBackground).toHaveBeenCalledTimes(1)
  })

  it('throws clear error with cause when playwright is missing and no provider is active', async () => {
    const origLoad = Module._load
    const causeErr = Object.assign(new Error("Cannot find module 'playwright'"), {
      code: 'MODULE_NOT_FOUND',
    })
    vi.spyOn(Module, '_load').mockImplementation((request, parent, isMain) => {
      if (request === 'playwright') throw causeErr
      return origLoad.call(Module, request, parent, isMain)
    })

    await expect(
      rasterizeBackground(
        { type: 'gradient', gradient: 'linear-gradient(90deg, #111, #222)' },
        { width: 960, height: 540 }
      )
    ).rejects.toMatchObject({
      message: expect.stringMatching(/npx playwright install chromium/i),
      cause: causeErr,
    })
  })
})
