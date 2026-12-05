const {
  normalizePptxSemanticDocument,
  normalizePptxSemanticDocumentAsync,
  PptxSemanticValidationError,
} = require('./pptx-semantic-document.js')
const { assertProjectionChartBinding } = require('./pptx-projection-capabilities.js')
const {
  geometryCompatibilityElement,
  materializeGeometry,
} = require('./pptx-geometry-style-resolution.js')
const { familyCompatibilityElement } = require('./pptx-family-operations.js')
const { pictureCompatibilityElement } = require('./pptx-picture-operations.js')
const { mediaCompatibilityElement } = require('./pptx-media-document.js')
const {
  normalizeSourceTiming,
  validateTimingDefinition,
  timingDefinitions,
} = require('./pptx-timing-document.js')
const { pictureAsset, occurrencePictureReplacement } = require('./pptx-picture-replacement.js')
const {
  geometryEffectOverlayCompatibilityElement,
} = require('./pptx-geometry-effect-overlay-assets.js')
const {
  semanticDefinition,
  semanticDefinitions,
  semanticInstance,
  semanticInstances,
} = require('./pptx-semantic-records.js')

function failSemantic(message) {
  throw new PptxSemanticValidationError(message)
}

function createDefaultCooperativeYielder(sliceMs = 10) {
  let lastYield = Date.now()
  return async function defaultMaybeYield(signal) {
    signal?.throwIfAborted?.()
    if (Date.now() - lastYield < sliceMs) return
    await new Promise((resolve) =>
      typeof setImmediate === 'function' ? setImmediate(resolve) : setTimeout(resolve, 0)
    )
    signal?.throwIfAborted?.()
    lastYield = Date.now()
  }
}

function validateSlideElementBinding(document, presentation, slide, element, linked) {
  if (element.pptxInstanceId === undefined) return
  const instance = semanticInstance(document, element.pptxInstanceId)
  if (
    !instance ||
    instance.slideId !== slide.id ||
    linked.has(instance.id) ||
    instance.lineage?.tombstone === true ||
    semanticDefinition(document, instance.definitionId)?.kind === 'group'
  )
    failSemantic('Invalid semantic element occurrence')
  const definition = semanticDefinition(document, instance.definitionId)
  if (definition?.kind === 'chart' && definition.content.chartProjection !== undefined) {
    try {
      assertProjectionChartBinding(document, element)
    } catch (error) {
      failSemantic(error.message)
    }
  }
  const replacement = definition.content.pictureDocument
    ? occurrencePictureReplacement(definition, instance)
    : null
  // Partial PUT bodies may omit id; the publication boundary supplies the
  // authoritative route identity before uploaded-byte authorization.
  if (
    replacement &&
    presentation.id !== undefined &&
    replacement.presentationId !== presentation.id
  )
    failSemantic('Picture replacement belongs to another presentation')
  const media = definition.content.pictureDocument
    ? pictureAsset(definition, instance)
    : (instance.overrides.media ?? definition.content.media)
  if (
    definition.kind === 'image' &&
    media &&
    (typeof media.src !== 'string' || !media.src.length || element.src !== media.src)
  )
    failSemantic('Semantic image media binding differs from its projection')
  linked.add(instance.id)
}

function validateInstancePresence(document, instance, slides, linked) {
  if (instance.lineage?.tombstone === true) return
  if (!slides.has(instance.slideId)) failSemantic('Semantic occurrence references an unknown slide')
  if (instance.parentInstanceId !== null) {
    const parent = semanticInstance(document, instance.parentInstanceId)
    if (
      !parent ||
      parent.lineage?.tombstone === true ||
      semanticDefinition(document, parent.definitionId)?.kind !== 'group'
    )
      failSemantic('Invalid semantic container parent')
  }
  const definition = semanticDefinition(document, instance.definitionId)
  const preserved =
    definition?.kind === 'opaque' &&
    Array.isArray(definition.content.excludedObjects) &&
    definition.content.excludedObjects.length > 0
  if (definition?.kind !== 'group' && !preserved && !linked.has(instance.id))
    failSemantic('Missing semantic element occurrence')
}

function normalizePresentationBindings(presentation, context) {
  if (presentation.pptxSemantic === undefined) return undefined
  const document = normalizePptxSemanticDocument(presentation.pptxSemantic, {}, context)
  for (const [, definition] of semanticDefinitions(document)) validateTimingDefinition(definition)
  // checks every slide/occurrence before publication.
  if (presentation.slides === undefined) return document
  const slides = new Set()
  const linked = new Set()
  function visit(items) {
    for (const slide of items) {
      if (!slide.id || slides.has(slide.id)) failSemantic('Invalid semantic slide identity')
      slides.add(slide.id)
      for (const element of slide.elements || []) {
        validateSlideElementBinding(document, presentation, slide, element, linked)
      }
      visit(slide.children || [])
    }
  }
  visit(presentation.slides)
  for (const [, instance] of semanticInstances(document)) {
    validateInstancePresence(document, instance, slides, linked)
  }
  return document
}

async function normalizePresentationBindingsAsync(
  presentation,
  context,
  { maybeYield, signal } = {}
) {
  if (presentation.pptxSemantic === undefined) return undefined
  const document = await normalizePptxSemanticDocumentAsync(
    presentation.pptxSemantic,
    {},
    context,
    { maybeYield, signal }
  )
  for (const [, definition] of semanticDefinitions(document)) {
    validateTimingDefinition(definition)
    if (maybeYield) await maybeYield(signal)
  }
  if (presentation.slides === undefined) return document
  const slides = new Set()
  const linked = new Set()
  async function visit(items) {
    for (const slide of items) {
      if (!slide.id || slides.has(slide.id)) failSemantic('Invalid semantic slide identity')
      slides.add(slide.id)
      for (const element of slide.elements || []) {
        validateSlideElementBinding(document, presentation, slide, element, linked)
        if (maybeYield) await maybeYield(signal)
      }
      await visit(slide.children || [])
    }
  }
  await visit(presentation.slides)
  for (const [, instance] of semanticInstances(document)) {
    validateInstancePresence(document, instance, slides, linked)
    if (maybeYield) await maybeYield(signal)
  }
  return document
}

// Pre-extraction check inventory (none assumed redundant with graph validation):
// - timing: ownership, node/target scope, overlay schema, order/trigger/durations.
// - schema 2 geometry: context/transform, colors/phClr, matrix bindings and
//   unsupported entries, group fill, gradient/image/pattern patches, geometry
//   normalization and fill/stroke paint conversion/local extent.
// - schema 2 effects: resolved overlay blip binding kind and source origin.
// - families: normalization, journal replay/table identities, SVG markup,
//   text context expansion and OMML frame materialization (all may throw).
// - pictures: image type/src, positive geometry, supported effects/fill/path
//   modes, picture materialization and world transform.
// - media: component ownership and effective playback fields/trim interval.
// Keep the exact chain, schema gates and depth-first error order until dedicated
// validators have equivalence proofs; admission must not silently omit checks.
// Admission deliberately executes the existing projection routines one element
// at a time: they contain additional validation (inventoried above), so
// normalizing the semantic graph alone is not sufficient publication admission.
function validateSemanticPresentationBindings(presentation, context) {
  const document = normalizePresentationBindings(presentation, context)
  if (document === undefined || presentation.slides === undefined) return document
  function visit(items) {
    for (const slide of items) {
      if (slide.sourceTimingDefinitionIds !== undefined) timingDefinitions(document, slide)
      if (slide.sourceTiming !== undefined) normalizeSourceTiming(document, slide)
      for (const element of slide.elements || []) projectElement(document, element)
      if (slide.children) visit(slide.children)
    }
  }
  visit(presentation.slides)
  return document
}

function projectElement(document, element) {
  const linkedSchema = document.schemaVersion === 2 || document.schemaVersion === 3
  const geometry =
    linkedSchema && element.pptxInstanceId
      ? materializeGeometry(document, element.pptxInstanceId)
      : undefined
  return mediaCompatibilityElement(
    document,
    pictureCompatibilityElement(
      document,
      familyCompatibilityElement(
        document,
        linkedSchema
          ? geometryEffectOverlayCompatibilityElement(
              document,
              geometryCompatibilityElement(document, element, geometry),
              geometry
            )
          : element
      )
    )
  )
}

function normalizeSemanticPresentation(presentation) {
  const document = normalizePresentationBindings(presentation)
  if (document === undefined) return presentation
  if (presentation.slides === undefined) return { ...presentation, pptxSemantic: document }
  function project(items) {
    return items.map((slide) => ({
      ...slide,
      ...(slide.sourceTimingDefinitionIds !== undefined
        ? {
            sourceTimingDefinitionIds: timingDefinitions(document, slide).map(
              (definition) => definition.id
            ),
          }
        : {}),
      ...(slide.sourceTiming !== undefined
        ? { sourceTiming: normalizeSourceTiming(document, slide) }
        : {}),
      elements: (slide.elements || []).map((element) => {
        return projectElement(document, element)
      }),
      ...(slide.children ? { children: project(slide.children) } : {}),
    }))
  }
  return { ...presentation, slides: project(presentation.slides), pptxSemantic: document }
}

async function normalizeSemanticPresentationAsync(presentation, { maybeYield, signal } = {}) {
  const yielder = typeof maybeYield === 'function' ? maybeYield : createDefaultCooperativeYielder()
  const document = await normalizePresentationBindingsAsync(presentation, undefined, {
    maybeYield: yielder,
    signal,
  })
  if (document === undefined) return presentation
  if (presentation.slides === undefined) return { ...presentation, pptxSemantic: document }
  async function project(items) {
    const projectedSlides = []
    for (const slide of items) {
      await yielder(signal)
      const sourceTimingDefinitionIds =
        slide.sourceTimingDefinitionIds !== undefined
          ? timingDefinitions(document, slide).map((definition) => definition.id)
          : undefined
      const sourceTiming =
        slide.sourceTiming !== undefined ? normalizeSourceTiming(document, slide) : undefined
      const projectedElements = []
      for (const element of slide.elements || []) {
        await yielder(signal)
        projectedElements.push(projectElement(document, element))
      }
      const children = slide.children ? await project(slide.children) : undefined
      projectedSlides.push({
        ...slide,
        ...(sourceTimingDefinitionIds !== undefined ? { sourceTimingDefinitionIds } : {}),
        ...(sourceTiming !== undefined ? { sourceTiming } : {}),
        elements: projectedElements,
        ...(children !== undefined ? { children } : {}),
      })
    }
    return projectedSlides
  }
  return { ...presentation, slides: await project(presentation.slides), pptxSemantic: document }
}

module.exports = {
  normalizeSemanticPresentation,
  normalizeSemanticPresentationAsync,
  validateSemanticPresentationBindings,
}
