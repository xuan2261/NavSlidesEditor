const { createRasterSession } = require('./raster-protocol')
const {
  abortErr,
  captureTarget,
  checkAborted,
  freezeAnimations,
  pollUntil,
  raceAbort,
  runFn,
  runJs,
  sendCdp,
  waitMs,
} = require('./raster-capture')

async function withRasterWindow(
  { BrowserWindow, session, net, vendorHelpers },
  activeCleanups,
  html,
  opts,
  settleMs,
  fn
) {
  const { resolution, scale, baseUrl, signal, registerCleanup } = opts
  const timeLeft = typeof opts.remainingMs === 'function' ? opts.remainingMs : () => 15000
  let ses = null
  let win = null
  let attached = false
  let cleanupPromise = null
  const cleanup = () => {
    if (cleanupPromise) return cleanupPromise
    activeCleanups.delete(cleanup)
    cleanupPromise = Promise.allSettled([
      Promise.resolve().then(() => {
        if (
          attached &&
          win &&
          !win.isDestroyed?.() &&
          (win.webContents?.debugger?.isAttached?.() ?? true)
        ) {
          win.webContents.debugger.detach()
        }
      }),
      Promise.resolve().then(() => {
        if (win && !win.isDestroyed?.()) win.destroy()
      }),
      Promise.resolve().then(() => ses?.dispose?.()),
    ])
    return cleanupPromise
  }
  activeCleanups.add(cleanup)
  registerCleanup?.(cleanup)
  try {
    checkAborted(signal)
    ses = createRasterSession({ session, net, vendorHelpers, baseUrl, html })
    win = new BrowserWindow({
      show: false,
      width: resolution.width,
      height: resolution.height,
      useContentSize: true,
      frame: false,
      enableLargerThanScreen: true,
      paintWhenInitiallyHidden: true,
      webPreferences: {
        session: ses.session,
        offscreen: true,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
      },
    })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.debugger.attach('1.3')
    attached = true
    if (win.webContents.getURL?.() === '') await raceAbort(win.loadURL('about:blank'), signal)
    await sendCdp(win, signal, 'Emulation.setDeviceMetricsOverride', {
      width: resolution.width,
      height: resolution.height,
      deviceScaleFactor: scale,
      mobile: false,
    })
    win.webContents.on('will-navigate', (event, url) => {
      if (url !== ses.entryUrl) event.preventDefault()
    })
    await raceAbort(win.loadURL(ses.entryUrl), signal)
    const ready = await pollUntil(
      () =>
        runJs(
          win,
          signal,
          'window.__navslidesExportError ? { error: window.__navslidesExportError } : window.__navslidesExportReady === true ? { ready: true } : null'
        ),
      Math.min(15000, timeLeft()),
      signal,
      'Timed out waiting for raster page export readiness'
    )
    if (ready.error) {
      throw new Error(
        `Raster page semantic export failed: ${ready.error.message || ready.error.code || 'unknown error'}`
      )
    }
    await runJs(win, signal, 'document.fonts?.ready?.catch(() => true) ?? true')
    await runFn(win, signal, freezeAnimations)
    await waitMs(settleMs, signal)
    return await fn(win, timeLeft)
  } finally {
    await cleanup()
  }
}

function createElectronRasterProvider(deps) {
  const activeCleanups = new Set()
  return {
    captureElements: (html, targets, opts) =>
      withRasterWindow(deps, activeCleanups, html, opts, 150, async (win, timeLeft) => {
        const rasters = {}
        for (const target of targets) {
          checkAborted(opts.signal)
          try {
            rasters[target.id] = await captureTarget(
              win,
              target,
              opts,
              deps.renderCurvedLineSvgToPng,
              timeLeft
            )
          } catch (error) {
            if (opts.signal?.aborted) throw abortErr(opts.signal)
            if (target.type === 'game' || target.type === 'line') {
              throw new Error(`Failed to capture ${target.type} "${target.id}": ${error.message}`, {
                cause: error,
              })
            }
          }
        }
        return rasters
      }),
    captureBackground: (html, opts) =>
      withRasterWindow(deps, activeCleanups, html, opts, 120, (win, timeLeft) =>
        captureTarget(
          win,
          { slideIndex: 0, id: null, type: 'background' },
          opts,
          deps.renderCurvedLineSvgToPng,
          timeLeft
        )
      ),
    async dispose() {
      await Promise.allSettled([...activeCleanups].map((fn) => fn()))
    },
  }
}

module.exports = { createElectronRasterProvider }
