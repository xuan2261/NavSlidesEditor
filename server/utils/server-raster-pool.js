function makePoolError(message, code, status) {
  return Object.assign(new Error(message), { code, status })
}

function parseLimit(value, fallback, min = 1) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= min ? Math.floor(parsed) : fallback
}

function createRasterPool({ maxConcurrent, maxQueued, timeoutMs } = {}) {
  const concurrency = parseLimit(maxConcurrent ?? process.env.NAVSLIDES_RASTER_CONCURRENCY, 2, 1)
  const queueLimit = parseLimit(maxQueued ?? process.env.NAVSLIDES_RASTER_MAX_QUEUE, 8, 0)
  const defaultTimeout = parseLimit(timeoutMs ?? process.env.NAVSLIDES_RASTER_TIMEOUT_MS, 180000, 1)
  let active = 0
  const queue = []

  const acquire = () => {
    if (active < concurrency) return Promise.resolve((active += 1))
    if (queue.length >= queueLimit) {
      return Promise.reject(makePoolError('Rasterization service is busy', 'RASTER_BUSY', 503))
    }
    return new Promise((resolve) => queue.push(resolve))
  }

  const release = () => {
    if (queue.length > 0) queue.shift()()
    else active = Math.max(0, active - 1)
  }

  async function withRasterSlot(fn, { timeoutMs: overrideMs } = {}) {
    await acquire()
    const limitMs = parseLimit(overrideMs, defaultTimeout, 1)
    const controller = new AbortController()
    const cleanups = []
    const deadline = Date.now() + limitMs
    const remainingMs = () => Math.max(0, deadline - Date.now())
    const runCleanups = () =>
      Promise.allSettled(cleanups.splice(0).map((cb) => Promise.resolve().then(() => cb())))
    const registerCleanup = (cb) => {
      if (typeof cb !== 'function') return
      if (controller.signal.aborted)
        Promise.resolve()
          .then(cb)
          .catch(() => {})
      else cleanups.push(cb)
    }

    try {
      return await new Promise((resolve, reject) => {
        let settled = false
        const finish = (cb, value) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          cleanups.length = 0
          cb(value)
        }
        const timer = setTimeout(async () => {
          if (settled) return
          const err = makePoolError(`Raster timed out after ${limitMs}ms`, 'RASTER_TIMEOUT', 504)
          controller.abort(err)
          await runCleanups()
          finish(reject, err)
        }, limitMs)

        Promise.resolve()
          .then(() => fn({ signal: controller.signal, remainingMs, registerCleanup }))
          .then(
            (val) => !controller.signal.aborted && finish(resolve, val),
            (err) => !controller.signal.aborted && finish(reject, err)
          )
      })
    } finally {
      release()
    }
  }

  return { withRasterSlot, run: withRasterSlot }
}

const defaultPool = createRasterPool()
const withRasterSlot = (fn, options) => defaultPool.withRasterSlot(fn, options)

module.exports = { createRasterPool, withRasterSlot }
