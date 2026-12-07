const abortErr = (signal) => signal?.reason || new Error('Raster capture aborted')

function checkAborted(signal) {
  if (signal?.aborted) throw abortErr(signal)
}

function raceAbort(promise, signal) {
  checkAborted(signal)
  if (!signal) return promise
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortErr(signal))
    signal.addEventListener('abort', onAbort, { once: true })
    Promise.resolve(promise).then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      }
    )
  })
}

function waitMs(ms, signal) {
  if (ms <= 0) return Promise.resolve(checkAborted(signal))
  let timer
  return raceAbort(new Promise((r) => (timer = setTimeout(r, ms))), signal).finally(() =>
    clearTimeout(timer)
  )
}

async function pollUntil(fn, timeoutMs, signal, message) {
  const deadline = Date.now() + Math.max(1, timeoutMs)
  for (;;) {
    checkAborted(signal)
    const value = await fn()
    if (value) return value
    const left = deadline - Date.now()
    if (left <= 0) throw new Error(message)
    await waitMs(Math.min(25, left), signal)
  }
}

const runJs = (win, signal, code) =>
  raceAbort(win.webContents.executeJavaScript(code, true), signal)

const runFn = (win, signal, fn, ...args) =>
  runJs(win, signal, `(${fn.toString()})(...${JSON.stringify(args)})`)

const sendCdp = (win, signal, method, params) =>
  raceAbort(win.webContents.debugger.sendCommand(method, params), signal)

function freezeAnimations() {
  if (!document.getElementById('__navslides-disable-animations')) {
    const style = document.createElement('style')
    style.id = '__navslides-disable-animations'
    style.textContent =
      '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;}'
    document.head?.appendChild(style)
  }
  for (const anim of document.getAnimations?.() || []) {
    try {
      if (Number.isFinite(anim.effect?.getComputedTiming?.().endTime)) anim.finish()
    } catch {}
  }
}

async function inPageTarget(slideIndex, targetId, opts) {
  const slide = document.querySelectorAll('.slide-page')[slideIndex]
  const node =
    targetId === null
      ? slide
      : [...(slide?.querySelectorAll('[data-export-element-id]') || [])].find(
          (el) => el.getAttribute('data-export-element-id') === targetId
        )
  const hasBox = (el) => {
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }
  if (!opts) {
    if (!node) return false
    const style = getComputedStyle(node)
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      (hasBox(node) || [...node.querySelectorAll('*')].some(hasBox))
    )
  }
  if (!node) throw new Error(`Raster target missing: ${targetId ?? 'slide'}`)
  if (targetId !== null) {
    node.style.transform = 'none'
    if (opts.isImage) node.style.opacity = '1'
  }
  node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  if (opts.checkGame) {
    for (const img of node.querySelectorAll('img')) {
      const ok = await img.decode().then(
        () => img.naturalWidth > 0,
        () => false
      )
      if (!ok) throw new Error(`Authored game media failed to load: ${img.alt || img.src}`)
    }
  }
  const r = node.getBoundingClientRect()
  return [r.left, r.top, r.right, r.bottom, r.width, r.height, window.scrollX, window.scrollY]
}

async function captureClip(win, box, resolution, omitBackground, signal) {
  const [left, top, right, bottom, width, height, scrollX, scrollY] = box || []
  if (!(width > 0 && height > 0)) throw new Error('Target has empty bounding box')
  const fits = left >= 0 && top >= 0 && right <= resolution.width && bottom <= resolution.height
  const clip = {
    x: fits ? left : left + scrollX,
    y: fits ? top : top + scrollY,
    width,
    height,
    scale: 1,
  }
  if (omitBackground) {
    await sendCdp(win, signal, 'Emulation.setDefaultBackgroundColorOverride', {
      color: { r: 0, g: 0, b: 0, a: 0 },
    })
  }
  try {
    const { data } = await sendCdp(win, signal, 'Page.captureScreenshot', {
      format: 'png',
      clip,
      captureBeyondViewport: !fits,
    })
    return `data:image/png;base64,${data}`
  } finally {
    if (
      omitBackground &&
      !win.isDestroyed?.() &&
      (win.webContents.debugger.isAttached?.() ?? true)
    ) {
      await win.webContents.debugger
        .sendCommand('Emulation.setDefaultBackgroundColorOverride')
        .catch(() => {})
    }
  }
}

async function captureTarget(win, target, opts, renderCurvedLineSvgToPng, timeLeft) {
  const { signal, scale, resolution } = opts
  const wait = Math.min(target.id === null ? 3000 : 4000, timeLeft())
  await pollUntil(
    () => runFn(win, signal, inPageTarget, target.slideIndex, target.id, null),
    wait,
    signal,
    `Timed out waiting for target "${target.id ?? 'slide'}"`
  )
  const box = await runFn(win, signal, inPageTarget, target.slideIndex, target.id, {
    isImage: target.type === 'image',
    checkGame: target.type === 'game',
  })
  if (target.type !== 'line') return captureClip(win, box, resolution, target.id !== null, signal)
  const { left, top, width, height } = target.geometry
  const payload = JSON.stringify({ geometry: { left, top, width, height }, scale })
  return runJs(
    win,
    signal,
    `((fn, s, id, p) => { const pg = document.querySelectorAll('.slide-page')[s]; const el = pg && [...pg.querySelectorAll('[data-export-element-id]')].find((n) => n.getAttribute('data-export-element-id') === id); return fn(el, p); })(${renderCurvedLineSvgToPng.toString()}, ${JSON.stringify(target.slideIndex)}, ${JSON.stringify(target.id)}, ${payload})`
  )
}

module.exports = {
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
}
