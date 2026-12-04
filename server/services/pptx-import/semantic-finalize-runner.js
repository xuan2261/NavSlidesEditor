const path = require('node:path')
const { Worker } = require('node:worker_threads')
const { PptxSemanticValidationError } = require('revealjs-shared/src/pptx-semantic-document')
const { PptxImportError } = require('./diagnostics')
const { finalizeSemanticProjection, cooperativeDeepFreeze } = require('./semantic-finalize')

const WORKER_SCRIPT = path.join(__dirname, 'semantic-finalize-worker.js')
const IDLE_SHUTDOWN_MS = 5000
const WORKER_DEFINITION_THRESHOLD = 40
const WORKER_TEXT_CONTEXT_THRESHOLD = 25
const SEND_CHUNK_SIZE = 25
const SEND_SLIDE_CHUNK_SIZE = 2
const ELEMENT_FREEZE_FIELDS = [
  'geometry',
  'tableDocument',
  'chartDocument',
  'smartArtDocument',
  'ommlDocument',
  'svgDocument',
]

let workerInstance = null
let idleTimer = null
let requestQueue = Promise.resolve()
let nextRequestId = 1

function reconstructError(info) {
  if (info?.kind === 'PptxImportError') {
    const err = new PptxImportError(info.message, { status: info.status || 422, type: info.type })
    if (info.code) err.code = info.code
    if (info.sourceLocation) err.sourceLocation = info.sourceLocation
    return err
  }
  if (info?.kind === 'PptxSemanticValidationError')
    return new PptxSemanticValidationError(info.message)
  const Ctor =
    info?.kind === 'TypeError' ? TypeError : info?.kind === 'RangeError' ? RangeError : Error
  const err = new Ctor(info?.message || 'Semantic finalization failed')
  if (info?.code) err.code = info.code
  return err
}

function scheduleIdleShutdown() {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (!workerInstance) return
    const current = workerInstance
    workerInstance = null
    current.terminate().catch(() => {})
  }, IDLE_SHUTDOWN_MS)
  idleTimer.unref?.()
}

function getWorker() {
  if (!workerInstance) {
    const worker = new Worker(WORKER_SCRIPT)
    worker.unref()
    worker.on('exit', () => {
      if (workerInstance === worker) workerInstance = null
    })
    workerInstance = worker
  }
  return workerInstance
}

function createAbortError(signal) {
  if (signal?.reason instanceof Error) return signal.reason
  const err = new Error(typeof signal?.reason === 'string' ? signal.reason : 'Aborted')
  err.name = 'AbortError'
  err.code = 'ABORT_ERR'
  return err
}

function applyResultChunk(presentation, addedStyles, chunk) {
  if (chunk.target === 'sem-dict') {
    const dest = presentation.pptxSemantic[chunk.field]
    for (let i = 0; i < chunk.entries.length; i++) dest[chunk.entries[i][0]] = chunk.entries[i][1]
  } else if (chunk.target === 'sem-dict-records') {
    const dest = presentation.pptxSemantic[chunk.field][chunk.styleKey].payload.records
    for (let i = 0; i < chunk.entries.length; i++) dest[chunk.entries[i][0]] = chunk.entries[i][1]
  } else if (chunk.target === 'sem-arr') {
    const dest = presentation.pptxSemantic[chunk.field]
    for (let i = 0; i < chunk.items.length; i++) dest.push(chunk.items[i])
  } else if (chunk.target === 'slides') {
    for (let i = 0; i < chunk.items.length; i++) presentation.slides.push(chunk.items[i])
  } else if (chunk.target === 'added') {
    for (let i = 0; i < chunk.entries.length; i++)
      addedStyles[chunk.entries[i][0]] = chunk.entries[i][1]
  } else if (chunk.target === 'added-records') {
    const dest = addedStyles[chunk.styleKey].payload.records
    for (let i = 0; i < chunk.entries.length; i++) dest[chunk.entries[i][0]] = chunk.entries[i][1]
  }
}

async function sendChunkedPayload(worker, id, payload, maybeYield, signal, isSettled) {
  const slides = payload.slides || []
  worker.postMessage({
    cmd: 'init',
    id,
    payload: {
      ...payload,
      slides: [],
      presentation: { ...payload.presentation, slides: [] },
      document: { ...payload.document, definitions: {}, styles: {}, instances: {} },
      textStyleContexts: {},
    },
  })
  for (let i = 0; i < slides.length; i += SEND_SLIDE_CHUNK_SIZE) {
    if (isSettled()) return
    if (maybeYield) await maybeYield(signal)
    worker.postMessage({
      cmd: 'chunk',
      id,
      target: 'slides',
      items: slides.slice(i, i + SEND_SLIDE_CHUNK_SIZE),
    })
  }
  const dicts = [
    ['definitions', Object.entries(payload.document.definitions || {})],
    ['styles', Object.entries(payload.document.styles || {})],
    ['instances', Object.entries(payload.document.instances || {})],
    ['textStyleContexts', Object.entries(payload.textStyleContexts || {})],
  ]
  for (const [target, entries] of dicts) {
    for (let i = 0; i < entries.length; i += SEND_CHUNK_SIZE) {
      if (isSettled()) return
      if (maybeYield) await maybeYield(signal)
      worker.postMessage({
        cmd: 'chunk',
        id,
        target,
        entries: entries.slice(i, i + SEND_CHUNK_SIZE),
      })
    }
  }
  if (!isSettled()) worker.postMessage({ cmd: 'run', id })
}

function runWorkerTask(payload, maybeYield, signal) {
  if (signal?.aborted) return Promise.reject(createAbortError(signal))
  const id = nextRequestId++
  return new Promise((resolve, reject) => {
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    const worker = getWorker()
    let settled = false
    let presentation = null
    const addedStyles = {}
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      worker.off('message', onMessage)
      worker.off('error', onError)
      worker.off('exit', onExit)
      signal?.removeEventListener?.('abort', onAbort)
      worker.unref()
      fn(value)
    }
    const requestNext = () =>
      setImmediate(() => {
        if (!settled) worker.postMessage({ cmd: 'next', id })
      })
    const onMessage = (msg) => {
      if (msg?.id !== id) return
      if (msg.kind === 'result-init') {
        presentation = msg.presentation
        requestNext()
        return
      }
      if (msg.kind === 'result-chunk') {
        applyResultChunk(presentation, addedStyles, msg.chunk)
        requestNext()
        return
      }
      scheduleIdleShutdown()
      if (msg.kind === 'result-done') finish(resolve, { presentation, addedStyles })
      else finish(reject, reconstructError(msg.error))
    }
    const onError = (err) => {
      if (workerInstance === worker) workerInstance = null
      finish(reject, err)
    }
    const onExit = (code) => {
      if (workerInstance === worker) workerInstance = null
      finish(reject, new Error(`Semantic finalize worker exited with code ${code}`))
    }
    const onAbort = () => {
      if (workerInstance === worker) workerInstance = null
      worker.terminate().catch(() => {})
      finish(reject, createAbortError(signal))
    }
    worker.on('message', onMessage)
    worker.on('error', onError)
    worker.on('exit', onExit)
    signal?.addEventListener?.('abort', onAbort, { once: true })
    worker.ref()
    sendChunkedPayload(worker, id, payload, maybeYield, signal, () => settled).catch((err) =>
      finish(reject, err)
    )
  })
}

function shouldOffloadFinalize(document, textStyleContexts) {
  if (process.env.PPTX_SEMANTIC_INLINE_FINALIZE === '1') return false
  return (
    Object.keys(document?.definitions || {}).length > WORKER_DEFINITION_THRESHOLD ||
    Object.keys(textStyleContexts || {}).length > WORKER_TEXT_CONTEXT_THRESHOLD
  )
}

async function runFinalizeSemanticProjection(payload, { maybeYield, signal } = {}) {
  if (!shouldOffloadFinalize(payload.document, payload.textStyleContexts)) {
    const inlineResult = finalizeSemanticProjection(payload)
    return {
      presentation: inlineResult.presentation,
      mergedStyles: Object.isFrozen(payload.document.styles)
        ? { ...payload.document.styles, ...inlineResult.addedStyles }
        : payload.document.styles,
    }
  }
  const result = await (requestQueue = requestQueue
    .catch(() => {})
    .then(() => runWorkerTask(payload, maybeYield, signal)))
  const mergedStyles = result.addedStyles
    ? { ...payload.document.styles, ...result.addedStyles }
    : payload.document.styles
  if (result.presentation?.pptxSemantic)
    await cooperativeDeepFreeze(result.presentation.pptxSemantic, maybeYield, signal)
  for (const slide of result.presentation?.slides || []) {
    for (const element of slide.elements || []) {
      for (const field of ELEMENT_FREEZE_FIELDS) {
        if (element[field] && typeof element[field] === 'object') {
          await cooperativeDeepFreeze(element[field], maybeYield, signal)
        }
      }
    }
  }
  return { presentation: result.presentation, mergedStyles }
}

module.exports = { runFinalizeSemanticProjection }
