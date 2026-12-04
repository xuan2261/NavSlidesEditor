const { createHash } = require('node:crypto')
const { compactTextContexts } = require('revealjs-shared/src/pptx-semantic-text-context-codec')
const { compactSemanticGraph } = require('revealjs-shared/src/pptx-semantic-source-graph')
const { normalizeSemanticPresentation } = require('revealjs-shared/src/pptx-semantic-presentation')
const { materializeTextDocument } = require('revealjs-shared/src/pptx-text-materialization')
const { textDocumentHtml } = require('revealjs-shared/src/pptx-shape-label')
const { PptxImportError } = require('./diagnostics')

const TEXT_MATERIALIZE_STYLE_KINDS = new Set(['theme', 'theme-override', 'inheritance-override'])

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

function buildFastTextMaterializationDocument(document, textStyleContexts) {
  const styles = {}
  for (const [styleId, style] of Object.entries(document.styles || {})) {
    if (style && TEXT_MATERIALIZE_STYLE_KINDS.has(style.kind)) {
      styles[styleId] = style
    }
  }
  for (const [occurrenceId, context] of Object.entries(textStyleContexts || {})) {
    styles[`text-context:${occurrenceId}`] = {
      kind: 'text-context',
      origin: 'source',
      payload: context,
    }
  }
  return { ...document, styles }
}

function finalizeSemanticProjection({
  document: inputDocument,
  textStyleContexts,
  textContextSources,
  definitionMetaById,
  slides,
  presentation,
  resolution,
  pptxSlideSize,
}) {
  let document = attachTextBindings(inputDocument, textStyleContexts)
  const textMatDoc = buildFastTextMaterializationDocument(document, textStyleContexts)
  const hyperlinkPresentation = { ...presentation, slides, pptxSemantic: document }
  for (const slide of slides) {
    for (const element of slide.elements) {
      const instance = document.instances[element.pptxInstanceId]
      if (!document.definitions[instance?.definitionId]?.content.textDocument) continue
      try {
        const text = materializeTextDocument(textMatDoc, instance.id)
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

  const resourcesId = `text-context-resources:${createHash('sha256')
    .update(JSON.stringify(textStyleContexts))
    .digest('hex')}`
  const compacted = compactTextContexts(Object.values(textStyleContexts), resourcesId)
  const addedStyles = {}
  const styles = Object.isFrozen(document.styles) ? { ...document.styles } : document.styles
  if (styles !== document.styles) document = { ...document, styles }
  for (const context of compacted.contexts) {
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

  const rawBytes = Buffer.byteLength(JSON.stringify(document))
  const finalDoc = rawBytes > 8388608 ? compactSemanticGraph(document) : document
  const normalized = normalizeSemanticPresentation({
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
  })
  return { presentation: normalized, addedStyles }
}

async function cooperativeDeepFreeze(root, maybeYield, signal) {
  if (!root || typeof root !== 'object') return root
  const stack = [root]
  let visited = 0
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current || typeof current !== 'object' || Object.isFrozen(current)) continue
    Object.freeze(current)
    if ((++visited & 511) === 0) await maybeYield(signal)
    if (Array.isArray(current)) {
      for (let i = 0; i < current.length; i++) {
        const child = current[i]
        if (child && typeof child === 'object' && !Object.isFrozen(child)) stack.push(child)
      }
    } else {
      const keys = Object.keys(current)
      for (let i = 0; i < keys.length; i++) {
        const child = current[keys[i]]
        if (child && typeof child === 'object' && !Object.isFrozen(child)) stack.push(child)
      }
    }
  }
  return root
}

module.exports = { finalizeSemanticProjection, cooperativeDeepFreeze }
