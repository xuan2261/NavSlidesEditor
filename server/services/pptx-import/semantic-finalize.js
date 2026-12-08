const { createHash } = require('node:crypto')
const { compactTextContextsAsync } = require('revealjs-shared/src/pptx-semantic-text-context-codec')
const { compactSemanticGraphAsync } = require('revealjs-shared/src/pptx-semantic-source-graph')
const {
  normalizeSemanticPresentationAsync,
} = require('revealjs-shared/src/pptx-semantic-presentation')
const { materializeTextDocumentAsync } = require('revealjs-shared/src/pptx-text-materialization')
const { cloneOwnedTextData } = require('revealjs-shared/src/pptx-text-document')
const { textDocumentHtml } = require('revealjs-shared/src/pptx-shape-label')
const { PptxImportError } = require('./diagnostics')

const TEXT_MATERIALIZE_STYLE_KINDS = new Set(['theme', 'theme-override', 'inheritance-override'])
const SEMANTIC_COMPACTION_BYTE_THRESHOLD = 8388608

async function hashJsonValueAsync(hash, value, maybeYield, signal, depth = 0) {
  if (!value || typeof value !== 'object' || depth >= 3) {
    hash.update(JSON.stringify(value))
    return
  }
  if (Array.isArray(value)) {
    hash.update('[')
    for (let i = 0; i < value.length; i++) {
      if (maybeYield && (i & 15) === 0) await maybeYield(signal)
      if (i > 0) hash.update(',')
      const item = value[i]
      if (item === undefined) hash.update('null')
      else await hashJsonValueAsync(hash, item, maybeYield, signal, depth + 1)
    }
    hash.update(']')
    return
  }
  hash.update('{')
  let first = true
  let count = 0
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined) continue
    if (maybeYield && (count++ & 15) === 0) await maybeYield(signal)
    if (!first) hash.update(',')
    first = false
    hash.update(JSON.stringify(key))
    hash.update(':')
    await hashJsonValueAsync(hash, entry, maybeYield, signal, depth + 1)
  }
  hash.update('}')
}

async function hashJsonObjectAsync(obj, maybeYield, signal) {
  const hash = createHash('sha256')
  await hashJsonValueAsync(hash, obj || {}, maybeYield, signal, 0)
  return hash.digest('hex')
}

async function measureJsonBytesAsync(value, limit, maybeYield, signal, depth = 0) {
  if (!value || typeof value !== 'object' || depth >= 3) {
    return Buffer.byteLength(JSON.stringify(value))
  }
  if (Array.isArray(value)) {
    let total = 2
    for (let i = 0; i < value.length; i++) {
      if (maybeYield && (i & 15) === 0) await maybeYield(signal)
      if (i > 0) total += 1
      const item = value[i]
      total +=
        item === undefined
          ? 4
          : await measureJsonBytesAsync(item, limit - total, maybeYield, signal, depth + 1)
      if (total > limit) return total
    }
    return total
  }
  let total = 2
  let first = true
  let count = 0
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined) continue
    if (maybeYield && (count++ & 15) === 0) await maybeYield(signal)
    if (!first) total += 1
    first = false
    total += Buffer.byteLength(JSON.stringify(key)) + 1
    total += await measureJsonBytesAsync(entry, limit - total, maybeYield, signal, depth + 1)
    if (total > limit) return total
  }
  return total
}

function admissionFail(source, detail) {
  const error = new PptxImportError(
    `Semantic admission ${detail}: ${source.partUri}#${source.nativeId ?? source.id}`,
    { status: 422 }
  )
  error.code = 'PPTX_SEMANTIC_ADMISSION_FAILED'
  error.sourceLocation = {
    partUri: source.partUri,
    definitionId: source.id,
    ...(source.componentLocators?.[0]?.path ? { path: [...source.componentLocators[0].path] } : {}),
  }
  throw error
}

function attachTextBindings(document, textStyleContexts) {
  const keys = Object.keys(textStyleContexts || {})
  if (!keys.length) return document
  const needsClone = Object.isFrozen(document) || Object.isFrozen(document.instances)
  const instances = needsClone ? { ...document.instances } : document.instances
  for (const occurrenceId of keys) {
    const existing = instances[occurrenceId]
    if (!existing) continue
    const binding = { contextId: `text-context:${occurrenceId}` }
    if (Object.isFrozen(existing)) {
      instances[occurrenceId] = { ...existing, textSourceBinding: binding }
    } else {
      existing.textSourceBinding = binding
    }
  }
  return needsClone ? { ...document, instances } : document
}

function tryCloneOwnedTextData(value) {
  try {
    return cloneOwnedTextData(value)
  } catch {
    // Defer invalid text contract errors to occurrence admission with exact sourceLocation.
    return value
  }
}

function buildFastTextMaterializationDocument(document, compacted, ownedRecords, internTarget) {
  const styles = {}
  for (const [styleId, style] of Object.entries(document.styles || {})) {
    if (style && TEXT_MATERIALIZE_STYLE_KINDS.has(style.kind)) {
      styles[styleId] = style
    }
  }
  const ownedLayerSets = new Map()
  function resolveLayerSet(set, declarations) {
    const { key: targetKey, value: ownedTarget } = internTarget(set.target)
    const recordIds = new Array(set.entries.length)
    const entries = new Array(set.entries.length)
    for (let i = 0; i < set.entries.length; i++) {
      const recordId = declarations[set.entries[i]]
      recordIds[i] = recordId
      entries[i] = ownedRecords.get(recordId)
    }
    const setKey = `${targetKey}|${recordIds.join(',')}`
    let layerSet = ownedLayerSets.get(setKey)
    if (!layerSet) {
      layerSet = Object.freeze({ target: ownedTarget, entries: Object.freeze(entries) })
      ownedLayerSets.set(setKey, layerSet)
    }
    return layerSet
  }
  for (const compact of compacted.contexts) {
    styles[`text-context:${compact.occurrenceId}`] = {
      kind: 'text-context',
      origin: 'source',
      payload: {
        schemaVersion: 1,
        occurrenceId: compact.occurrenceId,
        definitionId: compact.definitionId,
        hostSlidePartUri: compact.hostSlidePartUri,
        bindings: compact.bindings,
        theme: ownedRecords.get(compact.theme),
        body: resolveLayerSet(compact.body, compact.declarations),
        paragraphs: compact.paragraphs.map((paragraph) => ({
          source: paragraph.source,
          paragraph: resolveLayerSet(paragraph.paragraph, compact.declarations),
          run: resolveLayerSet(paragraph.run, compact.declarations),
          runs: paragraph.runs.map((run) => ({
            source: run.source,
            layers: resolveLayerSet(run.layers, compact.declarations),
          })),
        })),
      },
    }
  }
  return { ...document, styles }
}

async function finalizeSemanticProjectionAsync(
  {
    document: inputDocument,
    textStyleContexts,
    textContextSources,
    definitionMetaById,
    slides,
    presentation,
    resolution,
    pptxSlideSize,
  },
  { maybeYield, signal } = {}
) {
  let document = attachTextBindings(inputDocument, textStyleContexts)
  const resourcesId = `text-context-resources:${await hashJsonObjectAsync(
    textStyleContexts,
    maybeYield,
    signal
  )}`
  const compacted = await compactTextContextsAsync(Object.values(textStyleContexts), resourcesId, {
    maybeYield,
    signal,
  })
  if (maybeYield) await maybeYield(signal)

  const ownedRecords = new Map()
  for (const [recordId, rec] of Object.entries(compacted.records)) {
    if (rec.kind === 'theme' || rec.kind === 'declaration') {
      ownedRecords.set(recordId, tryCloneOwnedTextData(rec.value))
    }
  }
  const ownedTargets = new Map()
  function internTarget(target) {
    const key = JSON.stringify(target)
    let cached = ownedTargets.get(key)
    if (!cached) {
      cached = { key, value: tryCloneOwnedTextData(target) }
      ownedTargets.set(key, cached)
    }
    return cached
  }

  const textMatDoc = buildFastTextMaterializationDocument(
    document,
    compacted,
    ownedRecords,
    internTarget
  )
  const hyperlinkPresentation = { ...presentation, slides, pptxSemantic: document }
  for (const slide of slides) {
    for (const element of slide.elements) {
      if (maybeYield) await maybeYield(signal)
      const instance = document.instances[element.pptxInstanceId]
      if (!document.definitions[instance?.definitionId]?.content.textDocument) continue
      try {
        const text = await materializeTextDocumentAsync(textMatDoc, instance.id, undefined, {
          maybeYield,
          signal,
        })
        if (
          text.paragraphs.some((paragraph) => paragraph.runs.some((run) => run.kind === 'equation'))
        ) {
          // Canonical text owns equation paint and edits; static HTML has no font runtime.
          delete element.content
          delete element.textHtml
          continue
        }
        const html = textDocumentHtml(text, { hyperlinkPresentation })
        if (element.type === 'text') element.content = html
        else element.textHtml = html
      } catch (error) {
        admissionFail(definitionMetaById[instance.definitionId], error.message)
      }
    }
  }
  if (maybeYield) await maybeYield(signal)

  const addedStyles = {}
  const styles = Object.isFrozen(document.styles) ? { ...document.styles } : document.styles
  if (styles !== document.styles) document = { ...document, styles }
  for (const context of compacted.contexts) {
    if (maybeYield) await maybeYield(signal)
    const source = textContextSources[context.occurrenceId]
    const styleId = `text-context:${context.occurrenceId}`
    const record = {
      kind: 'text-context',
      origin: 'source',
      source,
      payload: context,
    }
    styles[styleId] = record
    addedStyles[styleId] = record
  }
  if (compacted.contexts.length) {
    const firstStyle = styles[`text-context:${compacted.contexts[0].occurrenceId}`]
    const resourceRecord = {
      kind: 'text-context-resources',
      origin: 'source',
      source: firstStyle.source,
      payload: {
        schemaVersion: 1,
        records: compacted.records,
        ...(compacted.fontDescriptors?.length
          ? { fontDescriptors: compacted.fontDescriptors }
          : {}),
      },
    }
    styles[resourcesId] = resourceRecord
    addedStyles[resourcesId] = resourceRecord
  }
  if (maybeYield) await maybeYield(signal)

  const rawBytes = await measureJsonBytesAsync(
    document,
    SEMANTIC_COMPACTION_BYTE_THRESHOLD,
    maybeYield,
    signal
  )
  const finalDoc =
    rawBytes > SEMANTIC_COMPACTION_BYTE_THRESHOLD
      ? await compactSemanticGraphAsync(document, { maybeYield, signal })
      : document
  if (maybeYield) await maybeYield(signal)
  const normalized = await normalizeSemanticPresentationAsync(
    {
      ...presentation,
      slides,
      ...resolution,
      resolution,
      pptxSlideSize,
      pptxSemantic: finalDoc,
      _pptxMeta: {
        ...presentation._pptxMeta,
        layoutProvenance: {
          source: 'pptx-native-master',
          treatment: 'semantic-linked-occurrences',
        },
      },
    },
    { maybeYield, signal }
  )
  return { presentation: normalized, addedStyles }
}

module.exports = {
  finalizeSemanticProjectionAsync,
  __private: { hashJsonObjectAsync, measureJsonBytesAsync },
}
