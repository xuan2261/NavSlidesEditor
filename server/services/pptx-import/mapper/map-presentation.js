const uuidv4 = () => require('node:crypto').randomUUID()
const { createMediaIndex, persistZipMediaRef } = require('../media')
const { sanitizeHtml } = require('../sanitize')
const { mapChart } = require('../chart-output-to-navslides-mapper')
const { colorValue, gradientBackground } = require('./utils-color')
const {
  buildPptxTextImportMeta,
  extractTextInsets,
  extractTextMetadata,
  normalizeImportedRichTextHtml,
} = require('./utils-text')
const { baseElement, extractShadow, placeholder } = require('./utils-base')
const { mapShape } = require('./map-shape')
const { mapImage } = require('./map-image')
const { mapTable } = require('./map-table')
const { mapAudio, mapMath, mapVideo, gateBackgroundImageSrc } = require('./map-media')
const { pushMediaWarning } = require('./media-warning')
const { flattenGroupElement } = require('./map-group')
const { flattenDiagramElement } = require('./map-diagram')
const { fitBoxWithinBounds, normalizeSourceSize } = require('../geometry')
const { inspectOoxmlCoverage } = require('../ooxml-inspection')
const { attachSourceNodes } = require('../ooxml-scene-graph/attach-source-nodes')
const { resolveLayoutPlaceholders } = require('./placeholder-resolve')
const { injectChartsFromSceneGraph } = require('../ooxml-chart-parser')
const { injectDiagramsFromSceneGraph } = require('../ooxml-diagram-parser')
const { assertStrictChartSupport } = require('../chart-support-matrix')
const { parseThemeFromZip } = require('../ooxml-theme-parse')
const { resolveLayoutFromZip } = require('../ooxml-layout-resolve')
const { parseSlideAnimations, classifyUnsupportedPackageFeatures } = require('../ooxml-animation')
const { resolveSchemeColor } = require('./theme-resolve')
const { createBoundedWarnings } = require('../warning-budget')
const { mergeNativeLayoutLayers } = require('./native-layout-layers')
const { applyNativeTextStyles } = require('../ooxml-native-text-style')
const { applyTableSourceProperties } = require('./table-source-properties')
const { readSlideOrder } = require('../slide-order')
const { createZipReadCache } = require('./zip-read-cache')

async function mapElement(element, context) {
  if (element.type === 'group') return flattenGroupElement(element, context, mapElement)
  if (element.type === 'image') return mapImage(element, context)
  if (element.type === 'table') return mapTable(element, context)
  if (element.type === 'video') return mapVideo(element, context)
  if (element.type === 'audio') return mapAudio(element, context)
  if (element.type === 'shape') {
    if (element.fill?.type === 'image') return mapImage({ ...element, type: 'image' }, context)
    return mapShape(element, context)
  }
  if (element.type === 'diagram') return flattenDiagramElement(element, context)
  if (element.type === 'chart') return mapChartElement(element, context)
  if (element.type === 'math') return mapMath(element, context)
  if (element.type === 'text' || element.content) return mapText(element, context)
  return [
    placeholder(
      element,
      context.scale,
      context.zIndex,
      context.slideIndex,
      context.warnings,
      'unknown-object',
      'Unsupported PPTX object locked as placeholder'
    ),
  ]
}

function mapChartElement(element, context) {
  const sourceChartType =
    element?.isCombo || element?.combo || element?._pptxChartMeta?.comboDetected
      ? 'comboChart'
      : element?.chartType
  const row = assertStrictChartSupport(
    sourceChartType,
    context.strict || process.env.PPTX_SLA_STRICT === '1',
    { slideIndex: context.slideIndex, source: 'parser' }
  )
  const chartEl = mapChart(element)
  if (chartEl) {
    if (row.navType) chartEl.chartType = row.navType
    context.stats.chartCount = (context.stats.chartCount || 0) + 1
    return [{ ...baseElement(element, context.scale, context.zIndex), ...chartEl }]
  }
  return [
    placeholder(
      element,
      context.scale,
      context.zIndex,
      context.slideIndex,
      context.warnings,
      'chart-unsupported',
      'Chart type unsupported'
    ),
  ]
}

function mapText(element, context) {
  context.stats.textCount += 1
  const sanitizedContent = sanitizeHtml(element.content)
  const content = normalizeImportedRichTextHtml(sanitizedContent)
  const box = baseElement(element, context.scale, context.zIndex)
  const fittedBox = fitBoxWithinBounds(box, context.bounds)
  const text = {
    ...box,
    ...fittedBox,
    type: 'text',
    content,
    ...extractTextMetadata(sanitizedContent, element, context.scale),
  }
  const textInsets = extractTextInsets(element, context.scale, fittedBox)
  const textLength = String(text.content || '')
    .replace(/<[^>]+>/g, '')
    .trim().length
  text._pptxImportMeta = buildPptxTextImportMeta(fittedBox, text, {
    textLength,
    ...(textInsets ? { textInsets, textInsetsUnit: 'px' } : {}),
  })
  const textShadow = extractShadow(element, context.scale)
  if (textShadow) {
    text.shadowX = textShadow.shadowX
    text.shadowY = textShadow.shadowY
    text.shadowBlur = textShadow.shadowBlur
    text.shadowColor = textShadow.shadowColor
  }
  return [text]
}

function sortSlideElements(slide) {
  return [...(slide.elements || [])].sort((a, b) => {
    const layerDifference = (a?._pptxNativeLayer ?? 2) - (b?._pptxNativeLayer ?? 2)
    if (layerDifference) return layerDifference
    const aOrder = a?.order
    const bOrder = b?.order
    const aDefined = aOrder != null && Number.isFinite(Number(aOrder))
    const bDefined = bOrder != null && Number.isFinite(Number(bOrder))
    if (aDefined && !bDefined) return -1
    if (!aDefined && bDefined) return 1
    if (!aDefined && !bDefined) return 0
    return Number(aOrder) - Number(bOrder)
  })
}

async function mapSlideElements(slide, baseContext) {
  const allResults = []
  let pass1Index = 0

  for (const element of sortSlideElements(slide)) {
    const topLevelOrder = pass1Index + 1
    if (element.type === 'group') {
      const children = await withContextZIndex(baseContext, topLevelOrder, () =>
        flattenGroupElement(element, baseContext, mapGroupedChild)
      )
      for (const result of children)
        pushOrderedResult(
          allResults,
          result,
          baseContext,
          topLevelOrder,
          Number(result.order) || 0,
          element
        )
      pass1Index += 1
      continue
    }
    const results = await withContextZIndex(baseContext, topLevelOrder, () =>
      mapElement(element, baseContext)
    )
    for (const result of results)
      pushOrderedResult(allResults, result, baseContext, topLevelOrder, 0, element)
    pass1Index += 1
  }

  allResults.sort((a, b) =>
    a.effectiveOrder !== b.effectiveOrder
      ? a.effectiveOrder - b.effectiveOrder
      : a.childOrder - b.childOrder
  )

  return allResults.map(({ result }, index) => {
    result.zIndex = index + 1
    return result
  })
}

async function mapGroupedChild(element, context) {
  const results = await mapElement(element, context)
  if (element._pptxNativeSource) {
    // Carry the matched leaf identity through the unchanged group transforms;
    // pushOrderedResult consumes this private marker before exposing results.
    for (const result of results) result._pptxNativeSource = element._pptxNativeSource
  }
  return results
}

async function withContextZIndex(context, zIndex, callback) {
  const previousZIndex = context.zIndex
  context.zIndex = zIndex
  try {
    return await callback()
  } finally {
    context.zIndex = previousZIndex
  }
}

function pushOrderedResult(allResults, result, context, effectiveOrder, childOrder, rawElement) {
  const nativeSource = result._pptxNativeSource || rawElement._pptxNativeSource
  delete result._pptxNativeSource
  if (rawElement._pptxNativeLayer != null) {
    const layer = rawElement._pptxNativeLayer === 0 ? 'master' : 'layout'
    const mapperSource = result._pptxSource
    result._pptxSource = {
      ...mapperSource,
      // Preserve diagram-specific fields and its original mapper identity,
      // while only the native namespace participates in scene/font matching.
      ...(mapperSource ? { mapperSource } : {}),
      nodeId: `${layer}:${rawElement._pptxNativePartUri || 'unknown'}:${nativeSource.nodeId}`,
      kind: nativeSource.kind,
      slideIndex: context.slideIndex,
      authoritative: false,
    }
  }
  if (result.importPlaceholderType) context.stats.placeholderCount += 1
  allResults.push({ result, effectiveOrder, childOrder })
}

async function mapSlideBackground(slide, context) {
  if (slide.fill?.type === 'gradient') return gradientBackground(slide.fill)
  if (slide.fill?.type === 'image') {
    let rawImage = slide.fill.value?.base64 || slide.fill.value?.src || ''
    if (!rawImage && slide.fill.value?.ref && context.mediaIndex) {
      const media = await persistZipMediaRef(
        context.mediaIndex,
        slide.fill.value.ref,
        context.uploadsDir,
        {
          signal: context.signal,
          mediaBudget: context.mediaBudget,
          mediaTransaction: context.mediaTransaction,
        }
      )
      pushMediaWarning(context, media.warning)
      rawImage = media.url || ''
    }
    const image = gateBackgroundImageSrc(rawImage, context) || ''
    if (!image) return { type: 'color', color: colorValue(slide.fill, '#ffffff') }
    return { type: 'image', src: image, image }
  }
  return { type: 'color', color: colorValue(slide.fill, '#ffffff') }
}

function isMeaningfulRelatedChart(element) {
  if (element?.type !== 'chart') return false
  if (element?._pptxSource?.authoritative !== true) return false
  if (!element?._pptxChartMeta?.chartPath) return false
  const labels = element?.chartData?.labels
  const datasets = element?.chartData?.datasets
  const hasData =
    Array.isArray(datasets) &&
    datasets.some((dataset) => Array.isArray(dataset?.data) && dataset.data.length > 0)
  const hasCategories = Array.isArray(labels) && labels.length > 0
  const hasScatterCoordinates =
    Array.isArray(datasets) &&
    datasets.some(
      (dataset) =>
        Array.isArray(dataset?.xValues) && dataset.xValues.length === dataset?.data?.length
    )
  return hasData && (hasCategories || hasScatterCoordinates)
}

const TRANSITION_MAP = Object.freeze({
  none: 'none',
  fade: 'fade',
  dissolve: 'fade',
  flash: 'fade',
  cube: 'fade',
  doors: 'fade',
  flip: 'fade',
  zoom: 'zoom',
  push: 'slide',
  cover: 'slide',
  uncover: 'slide',
  split: 'slide',
  wipe: 'slide',
  cut: 'none',
  random: 'slide',
  morph: 'fade',
})

function mapSlideTransition(slide, warnings, slideIndex) {
  if (!slide.transition) return {}
  const rawType = String(slide.transition?.type || slide.transition || '').toLowerCase()
  let transition = TRANSITION_MAP[rawType]
  if (transition == null) {
    transition = 'slide'
    if (rawType && rawType !== 'slide') {
      warnings?.push({
        slideIndex,
        type: 'unsupported-transition',
        message: `Transition "${rawType}" mapped to slide (unsupported exact type)`,
      })
    }
  }
  const transitionDuration = slide.transition.duration || null
  const transitionDirection = slide.transition.direction || null
  return {
    transition,
    ...(transitionDuration != null && { transitionDuration }),
    ...(transitionDirection && { transitionDirection }),
    ...(rawType && rawType !== transition ? { _pptxTransitionSource: rawType } : {}),
  }
}

async function readZipText(zip, entry, zipCache = null) {
  if (!entry) return ''
  if (zipCache) {
    try {
      return (await zipCache.readText(entry)) ?? ''
    } catch {
      return ''
    }
  }
  const file = zip?.file?.(entry)
  if (!file) return ''
  try {
    return await file.async('string')
  } catch {
    return ''
  }
}

async function mapPptxOutput({
  output,
  zip,
  originalName,
  uploadsDir,
  onProgress,
  signal,
  mediaBudget,
  mediaTransaction,
  sceneGraph = null,
  strict = false,
}) {
  signal?.throwIfAborted?.()
  const sourceSize = normalizeSourceSize(output.size)
  const scale = sourceSize.scale
  const zipCache = zip ? createZipReadCache(zip) : null
  const mediaIndex = createMediaIndex(zip)
  const warnings = createBoundedWarnings()
  const ooxml = await inspectOoxmlCoverage(zip)
  const isStrict = strict === true || process.env.PPTX_SLA_STRICT === '1'
  const stats = {
    textCount: 0,
    imageCount: 0,
    shapeCount: 0,
    tableCount: 0,
    chartCount: 0,
    diagramCount: 0,
    placeholderCount: 0,
    videoCount: 0,
    audioCount: 0,
    mathCount: 0,
    layoutPlaceholderInjected: 0,
    layoutDecorationInjected: 0,
    animationCount: 0,
    unsupportedAnimationCount: 0,
  }
  const slides = []
  const nativeObjectSlides = []
  const slidePaths = zip ? await readSlideOrder(zip, zipCache) : []
  const totalSlides = Math.max(1, (output.slides || []).length)
  const graphByIndex = Object.fromEntries((sceneGraph?.slides || []).map((s) => [s.index, s]))
  const themeInfo = zip
    ? await parseThemeFromZip(zip)
    : { scheme: null, fonts: {}, themePath: null }
  const packageEntries = Object.keys(zip?.files || {}).map((e) => e.replace(/\\/g, '/'))
  const unsupportedFeatures = classifyUnsupportedPackageFeatures(packageEntries)
  const hasNativeMasters = packageEntries.some((entry) =>
    /^ppt\/slide(Masters|Layouts)\//.test(entry)
  )
  if (hasNativeMasters) {
    warnings.push({
      slideIndex: null,
      type: 'native-layout-flattened',
      message:
        'PowerPoint master/layout content was flattened into ordinary slide elements; NavSlides did not synthesize linked masters.',
    })
  }
  for (const feature of unsupportedFeatures) {
    warnings.push({
      slideIndex: null,
      type: feature.type,
      message: `${feature.feature}: ${feature.entry}`,
    })
  }
  for (const [slideIndex, slide] of (output.slides || []).entries()) {
    signal?.throwIfAborted?.()
    onProgress?.({
      stage: 'mapping',
      percent: 80 + Math.round((slideIndex / totalSlides) * 15),
      message: `Processing slide ${slideIndex + 1} of ${totalSlides}`,
    })
    const nativeLayers = await mergeNativeLayoutLayers({ slide, zip, slideIndex, zipCache })
    const nativeTextSlide = await applyNativeTextStyles({
      slide: nativeLayers.slide,
      zip,
      slideIndex,
      scale,
      zipCache,
    })
    const preparedSlide = await applyTableSourceProperties({
      slide: nativeTextSlide,
      zip,
      slideIndex,
      zipCache,
    })
    const mappingContext = {
      mediaIndex,
      scale,
      bounds: sourceSize.resolution,
      slideIndex,
      warnings,
      stats,
      uploadsDir,
      signal,
      mediaBudget,
      mediaTransaction,
      strict: isStrict,
    }
    let elements = await mapSlideElements(preparedSlide, mappingContext)
    const nativeBackground = elements.filter((element) =>
      /^(?:master|layout):/.test(element?._pptxSource?.nodeId || '')
    )
    const nativeBackgroundElements = new Set(nativeBackground)
    const nativeMasterElements = new Set(
      nativeBackground.filter((element) => element._pptxSource.nodeId.startsWith('master:'))
    )
    signal?.throwIfAborted?.()
    const graphSlide = graphByIndex[slideIndex]
    if (graphSlide) {
      const foreground = elements.filter((element) => !nativeBackgroundElements.has(element))
      const resolved = resolveLayoutPlaceholders({ elements: foreground }, graphSlide, {
        slideIndex,
        scale,
        fonts: themeInfo.fonts,
        scheme: themeInfo.scheme,
      })
      elements = [...nativeBackground, ...resolved.elements]
      if (resolved.injected)
        elements.forEach((element, index) => {
          element.zIndex = index + 1
        })
      stats.layoutPlaceholderInjected += resolved.injected
    }
    // 08a: layout XML fallback when slide still has no text placeholders
    if (zip) {
      const fromLayout = await resolveLayoutFromZip({ elements }, zip, {
        slideIndex,
        scale,
        fonts: themeInfo.fonts,
        layoutPath: nativeLayers.layoutPath,
        nativeDecorationNodeIds: nativeLayers.nativeDecorationNodeIds,
        zipCache,
        hasSlideText: elements.some(
          (element) =>
            !nativeBackgroundElements.has(element) &&
            (element.type === 'text' || element.type === 'shape') &&
            String(element.content || element.text || '')
              .replace(/<[^>]+>/g, '')
              .trim().length > 0
        ),
        scheme: themeInfo.scheme,
      })
      elements = fromLayout.elements
      stats.layoutPlaceholderInjected += fromLayout.injected
      stats.layoutDecorationInjected += fromLayout.decorativeInjected || 0
      const layoutDecorations = elements.filter(
        (element) => element?._pptxSource?.fromLayoutDecoration
      )
      if (layoutDecorations.length) {
        const isLayout = (element) =>
          element?._pptxSource?.fromLayoutDecoration ||
          (nativeBackgroundElements.has(element) &&
            element._pptxSource.nodeId.startsWith('layout:'))
        const combinedLayout = elements.filter(isLayout)
        const sourceOrder = (element) =>
          nativeLayers.layoutNodeOrder.get(String(element._pptxSource.nodeId).split(':').pop()) ??
          Infinity
        combinedLayout.sort((left, right) => sourceOrder(left) - sourceOrder(right))
        elements = elements.filter((element) => !isLayout(element))
        const masterCount = elements.filter((element) => nativeMasterElements.has(element)).length
        elements.splice(masterCount, 0, ...combinedLayout)
        elements.forEach((element, index) => {
          element.zIndex = index + 1
        })
      }
    }
    if (graphSlide) {
      // Scene identities belong to slide foreground, never inherited models
      // or XML decorations, even when their source IDs/chart parts collide.
      const graphForeground = elements.filter(
        (element) =>
          !nativeBackgroundElements.has(element) &&
          !/^(?:master|layout):/.test(element?._pptxSource?.nodeId || '') &&
          !element?._pptxSource?.fromLayoutDecoration
      )
      // OOXML-first charts when parser omitted type:chart but package has chart parts
      let injectedForeground = await injectChartsFromSceneGraph({
        elements: graphForeground,
        graphSlide,
        zip,
        slideIndex,
        stats,
        warnings,
        strict: isStrict,
        scale,
      })
      injectedForeground = await injectDiagramsFromSceneGraph({
        elements: injectedForeground,
        graphSlide,
        zip,
        slideIndex,
        stats,
        warnings,
        strict: isStrict,
        scale,
      })
      // Both injectors preserve input references/order and append new results.
      // Keep the full background/fallback ordering, then append only new rows.
      for (const injected of injectedForeground.slice(graphForeground.length)) {
        injected.zIndex = elements.length + 1
        elements.push(injected)
      }
      attachSourceNodes(elements, graphSlide.nodes, slideIndex, scale)
    }

    // 08b: animation inventory from slide XML
    let animationMeta = { animations: [], unsupported: [], fragmentHints: [] }
    if (zip) {
      const slideXml = await readZipText(zip, slidePaths[slideIndex], zipCache)
      animationMeta = parseSlideAnimations(slideXml)
      stats.animationCount += animationMeta.animations.length
      stats.unsupportedAnimationCount += animationMeta.unsupported.length
      for (const u of animationMeta.unsupported) {
        warnings.push({
          slideIndex,
          type: 'unsupported-animation',
          message: u.message || `Unrecognized animation ${u.tag || ''}`,
        })
      }
    }
    const evidence = ooxml.slidesByIndex[slideIndex] || { chartEntries: [], smartArtEntries: [] }
    const mappedNativeChartCount = elements.filter(isMeaningfulRelatedChart).length
    // Count unique SmartArt graphicFrame instances (shared model id), not per-shape rows
    const mappedNativeDiagramCount = new Set(
      elements
        .filter(
          (element) =>
            element?._pptxSource?.authoritative === true &&
            (element?.type === 'diagram' || element?._pptxDiagram?.nodes?.length)
        )
        .map(
          (element) =>
            element._pptxDiagram?.graphicNodeId ||
            (element._pptxSource?.graphicKind === 'diagram' && element._pptxSource?.nodeId) ||
            null
        )
        .filter(Boolean)
    ).size
    // Prefer package chart evidence; also count scene-graph chart nodes when present
    const graphChartCount = graphSlide
      ? (graphSlide.nodes || []).filter((n) => n.graphicKind === 'chart' || n.rels?.chartTarget)
          .length
      : 0
    const graphDiagramCount = graphSlide
      ? (graphSlide.nodes || []).filter((n) => n.graphicKind === 'diagram' || n.rels?.diagramTarget)
          .length
      : 0
    const chartEvidenceCount = Math.max(evidence.chartEntries.length, graphChartCount)
    const smartArtEvidenceCount = Math.max(evidence.smartArtEntries.length, graphDiagramCount)
    const chartCoverageGapCount = Math.max(0, chartEvidenceCount - mappedNativeChartCount)
    const smartArtCoverageGapCount = Math.max(0, smartArtEvidenceCount - mappedNativeDiagramCount)
    if (
      chartEvidenceCount ||
      smartArtEvidenceCount ||
      mappedNativeChartCount ||
      mappedNativeDiagramCount
    ) {
      nativeObjectSlides.push({
        slideIndex,
        chartEvidenceCount,
        smartArtEvidenceCount,
        mappedNativeChartCount,
        mappedNativeDiagramCount,
        chartCoverageGapCount,
        smartArtCoverageGapCount,
      })
    }
    if (chartCoverageGapCount > 0) {
      warnings.push({
        slideIndex,
        type: 'native-chart-degraded',
        message: `${chartEvidenceCount} native chart evidence item(s) found in OOXML slide ${slideIndex + 1}; ${mappedNativeChartCount} imported as native chart element(s).`,
      })
    }
    if (smartArtCoverageGapCount > 0) {
      warnings.push({
        slideIndex,
        type: 'native-smartart-degraded',
        message: `${smartArtEvidenceCount} native SmartArt evidence item(s) found in OOXML slide ${slideIndex + 1}; ${mappedNativeDiagramCount} imported as native diagram element(s).`,
      })
    }
    slides.push({
      id: uuidv4(),
      background: await mapSlideBackground(slide, {
        slideIndex,
        warnings,
        mediaBudget,
        mediaIndex,
        uploadsDir,
        signal,
        mediaTransaction,
      }),
      elements,
      notes: slide.note ? sanitizeHtml(slide.note) : '',
      ...mapSlideTransition(slide, warnings, slideIndex),
      // Save-safe presence only; targetless source inventory stays private.
      ...(animationMeta.animations.length || animationMeta.unsupported.length
        ? { hasSourceTiming: true }
        : {}),
      ...(animationMeta.fragmentHints.length
        ? {
            _pptxAnimations: {
              mapped: animationMeta.animations,
              unsupported: animationMeta.unsupported,
              fragmentHints: animationMeta.fragmentHints,
            },
          }
        : animationMeta.unsupported.length
          ? {
              _pptxAnimations: {
                mapped: [],
                unsupported: animationMeta.unsupported,
                fragmentHints: [],
              },
            }
          : {}),
    })
  }

  const nativeChartImportedCount = nativeObjectSlides.reduce(
    (sum, slide) => sum + slide.mappedNativeChartCount,
    0
  )
  const nativeSmartArtImportedCount = nativeObjectSlides.reduce(
    (sum, slide) => sum + slide.mappedNativeDiagramCount,
    0
  )
  const nativeObjectCoverage = {
    chartEvidenceCount: ooxml.nativeChartCount,
    smartArtEvidenceCount: ooxml.nativeSmartArtCount,
    mappedNativeChartCount: nativeChartImportedCount,
    mappedNativeDiagramCount: nativeSmartArtImportedCount,
    chartCoverageGapCount: nativeObjectSlides.reduce(
      (sum, slide) => sum + slide.chartCoverageGapCount,
      0
    ),
    smartArtCoverageGapCount: nativeObjectSlides.reduce(
      (sum, slide) => sum + slide.smartArtCoverageGapCount,
      0
    ),
    slides: nativeObjectSlides,
  }

  const themeColors = themeInfo.scheme
    ? Object.fromEntries(
        Object.entries(themeInfo.scheme).map(([k, v]) => [
          k,
          resolveSchemeColor(k, themeInfo.scheme) || v,
        ])
      )
    : output.themeColors || []

  return {
    presentation: {
      title: String(originalName || 'Imported PPTX').replace(/\.pptx$/i, ''),
      theme: 'white',
      transition: 'slide',
      slides,
      resolution: sourceSize.resolution,
      _pptxMeta: {
        originalSize: { width: sourceSize.width, height: sourceSize.height },
        geometryPolicy: 'native-aspect-v1',
        usedFonts: output.usedFonts || [],
        themeColors:
          Array.isArray(output.themeColors) && output.themeColors.length
            ? output.themeColors
            : themeColors,
        themeScheme: themeInfo.scheme || null,
        themeFonts: themeInfo.fonts || null,
        themePath: themeInfo.themePath || null,
        unsupportedFeatures,
        layoutProvenance: hasNativeMasters
          ? { source: 'pptx-native-master', treatment: 'flattened-no-linked-layout' }
          : undefined,
      },
    },
    stats: {
      ...stats,
      nativeChartCount: ooxml.nativeChartCount,
      nativeSmartArtCount: ooxml.nativeSmartArtCount,
      nativeChartImportedCount,
      nativeSmartArtImportedCount,
      nativeObjectCoverage,
      ooxml,
      slideCount: slides.length,
      unsupportedFeatureCount: unsupportedFeatures.length,
    },
    warnings,
  }
}

module.exports = {
  mapElement,
  mapPptxOutput,
  mapSlideTransition,
  isMeaningfulRelatedChart,
  TRANSITION_MAP,
}
