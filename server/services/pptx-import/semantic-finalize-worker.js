const { parentPort } = require('node:worker_threads')
const { PptxSemanticValidationError } = require('revealjs-shared/src/pptx-semantic-document')
const { PptxImportError } = require('./diagnostics')
const { finalizeSemanticProjection } = require('./semantic-finalize')

const DICT_CHUNK_SIZE = 25
const RECORD_CHUNK_SIZE = 40
const ARRAY_CHUNK_SIZE = 500
const SLIDE_CHUNK_SIZE = 2
const SEMANTIC_DICT_FIELDS = ['definitions', 'styles', 'instances']
const SEMANTIC_ARRAY_FIELDS = [
  'sourceLocations',
  'sourceIdentities',
  'declarationScopes',
  'textShapes',
  'typedPropertyValues',
]

function serializeError(error) {
  return {
    kind:
      error instanceof PptxImportError
        ? 'PptxImportError'
        : error instanceof PptxSemanticValidationError
          ? 'PptxSemanticValidationError'
          : error?.name || 'Error',
    message: error?.message || 'Semantic finalization failed',
    code: error?.code,
    status: error?.status,
    type: error?.type,
    sourceLocation: error?.sourceLocation,
  }
}

function pushStyleDictChunks(chunks, target, dict, field) {
  const small = []
  for (const [key, value] of Object.entries(dict)) {
    if (value?.kind === 'text-context-resources' && value.payload?.records) {
      const shell = { ...value, payload: { ...value.payload, records: {} } }
      chunks.push({ target, field, entries: [[key, shell]] })
      const recEntries = Object.entries(value.payload.records)
      for (let i = 0; i < recEntries.length; i += RECORD_CHUNK_SIZE) {
        chunks.push({
          target: `${target}-records`,
          field,
          styleKey: key,
          entries: recEntries.slice(i, i + RECORD_CHUNK_SIZE),
        })
      }
    } else {
      small.push([key, value])
      if (small.length >= DICT_CHUNK_SIZE) {
        chunks.push({ target, field, entries: small.splice(0) })
      }
    }
  }
  if (small.length) chunks.push({ target, field, entries: small })
}

function buildResultChunks(result) {
  const chunks = []
  const sem = result.presentation?.pptxSemantic
  let shellSem = sem
  if (sem && typeof sem === 'object') {
    shellSem = { ...sem }
    for (const field of SEMANTIC_DICT_FIELDS) {
      if (sem[field] && typeof sem[field] === 'object') {
        shellSem[field] = {}
        if (field === 'styles') {
          pushStyleDictChunks(chunks, 'sem-dict', sem[field], field)
        } else {
          const entries = Object.entries(sem[field])
          for (let i = 0; i < entries.length; i += DICT_CHUNK_SIZE) {
            chunks.push({
              target: 'sem-dict',
              field,
              entries: entries.slice(i, i + DICT_CHUNK_SIZE),
            })
          }
        }
      }
    }
    for (const field of SEMANTIC_ARRAY_FIELDS) {
      if (Array.isArray(sem[field]) && sem[field].length > ARRAY_CHUNK_SIZE) {
        shellSem[field] = []
        for (let i = 0; i < sem[field].length; i += ARRAY_CHUNK_SIZE) {
          chunks.push({
            target: 'sem-arr',
            field,
            items: sem[field].slice(i, i + ARRAY_CHUNK_SIZE),
          })
        }
      }
    }
  }
  const slides = result.presentation?.slides || []
  for (let i = 0; i < slides.length; i += SLIDE_CHUNK_SIZE) {
    chunks.push({ target: 'slides', items: slides.slice(i, i + SLIDE_CHUNK_SIZE) })
  }
  pushStyleDictChunks(chunks, 'added', result.addedStyles || {}, 'added')
  const shellPresentation = { ...result.presentation, slides: [], pptxSemantic: shellSem }
  return { shellPresentation, chunks }
}

const pending = new Map()
const outgoing = new Map()

parentPort.on('message', (msg) => {
  if (msg.cmd === 'init') {
    pending.set(msg.id, msg.payload)
  } else if (msg.cmd === 'chunk') {
    const p = pending.get(msg.id)
    if (!p) return
    if (msg.target === 'slides') {
      for (let i = 0; i < msg.items.length; i++) p.slides.push(msg.items[i])
    } else {
      const target =
        msg.target === 'textStyleContexts' ? p.textStyleContexts : p.document[msg.target]
      for (let i = 0; i < msg.entries.length; i++) target[msg.entries[i][0]] = msg.entries[i][1]
    }
  } else if (msg.cmd === 'run') {
    const payload = pending.get(msg.id)
    pending.delete(msg.id)
    try {
      const result = finalizeSemanticProjection(payload)
      const { shellPresentation, chunks } = buildResultChunks(result)
      outgoing.set(msg.id, { chunks, index: 0 })
      parentPort.postMessage({ id: msg.id, kind: 'result-init', presentation: shellPresentation })
    } catch (error) {
      parentPort.postMessage({ id: msg.id, kind: 'error', error: serializeError(error) })
    }
  } else if (msg.cmd === 'next') {
    const stream = outgoing.get(msg.id)
    if (!stream) return
    if (stream.index < stream.chunks.length) {
      parentPort.postMessage({
        id: msg.id,
        kind: 'result-chunk',
        chunk: stream.chunks[stream.index++],
      })
    } else {
      outgoing.delete(msg.id)
      parentPort.postMessage({ id: msg.id, kind: 'result-done' })
    }
  }
})
