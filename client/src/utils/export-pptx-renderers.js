import { getCurvedLineRasterGeometry } from 'revealjs-shared/src/curved-line-raster.js'
import { staticRasterTargetId } from 'revealjs-shared/src/education/static-raster-targets.js'
import {
  addCalloutElement,
  addChartElement,
  addCodeElement,
  addImageElement,
  addLineElement,
  addShapeElement,
  addTableElement,
  addTextElement,
} from './export-pptx-basic-renderers'
import { isNativeChartType, recordPptxExportWarning, scaleElementBounds } from './export-pptx-core'
import { addFallbackElement } from './export-pptx-fallback-renderer'
import { resolveClientPptxMedia } from './export-pptx-media'
import { materializeSemanticExportElement } from './export-pptx-semantic-text'
import { resolveSemanticChartExport } from './export-pptx-semantic-visuals'
import {
  buildPptxRasterImageOptions,
  getPptxMediaSemanticWarning,
  getPptxImageSemanticWarning,
  getPptxElementExportStrategy,
  hasPptxImageVisualEffects,
  recordPptxTableRotationWarning,
  normalizeElementAction,
} from 'revealjs-shared'

const NATIVE_RENDERERS = {
  text: (slide, element, bounds, { designTokens, pptxSemantic }) =>
    addTextElement(slide, element, bounds, designTokens, pptxSemantic),
  image: (slide, element, bounds, { resolution, layout, warnings, slideNumber }) => {
    const warning = getPptxImageSemanticWarning(element, slideNumber)
    if (warning)
      recordPptxExportWarning(warnings, {
        element,
        slideNumber,
        message: warning,
        fallback: 'native-image-accessibility-limit',
      })
    addImageElement(slide, element, bounds, resolution, layout)
  },
  shape: (slide, element, bounds, { resolution, layout, designTokens, pptxSemantic }) =>
    addShapeElement(slide, element, bounds, designTokens, resolution, layout, pptxSemantic),
  line: (slide, element, bounds, { resolution, layout, designTokens }) =>
    addLineElement(slide, element, bounds, resolution, layout, designTokens),
  callout: (slide, element, bounds, { designTokens }) =>
    addCalloutElement(slide, element, bounds, designTokens),
  table: (slide, element, bounds, { designTokens, warnings, slideNumber }) => {
    recordPptxTableRotationWarning(warnings, { element, slideNumber })
    addTableElement(slide, element, bounds, designTokens)
  },
  code: (slide, element, bounds, { warnings, slideNumber }) => {
    if (Array.isArray(element.walkthroughSteps) && element.walkthroughSteps.length > 0) {
      recordPptxExportWarning(warnings, {
        element,
        slideNumber,
        message: `Slide ${slideNumber}: code walkthrough steps exported as static readable code`,
        fallback: 'static-code',
      })
    }
    addCodeElement(slide, element, bounds)
  },
  chart: (slide, element, bounds, { pptx }) => addChartElement(slide, element, bounds, pptx),
}

async function addLocalMedia(slide, element, bounds, warnings, slideNumber) {
  const media = await resolveClientPptxMedia(element)
  const semanticWarning = getPptxMediaSemanticWarning(element, slideNumber)
  if (semanticWarning) {
    recordPptxExportWarning(warnings, {
      element,
      slideNumber,
      message: semanticWarning,
      fallback: 'browser-only-media-semantics',
    })
  }
  if (!media.embedded) {
    if (media.embeddable) {
      recordPptxExportWarning(warnings, {
        element,
        slideNumber,
        message: `Slide ${slideNumber}: validated local ${element.type} could not be embedded; used a static fallback`,
        fallback: 'static-media',
      })
    }
    return false
  }

  slide.addMedia({
    type: media.mediaType,
    data: media.data,
    extn: media.extension,
    ...(media.cover ? { cover: media.cover } : {}),
    ...bounds,
  })

  if (element.type === 'video' && element.poster && !media.cover) {
    recordPptxExportWarning(warnings, {
      element,
      slideNumber,
      message: `Slide ${slideNumber}: video poster was not a validated local PNG; used the default PowerPoint media cover`,
      fallback: 'default-media-cover',
    })
  }
  return true
}

export async function addElementToPptxSlide({
  slide,
  element,
  resolution,
  layout,
  pptx,
  warnings,
  slideNumber,
  effectiveSlideId,
  rasterOverrides = {},
  designTokens,
  options = {},
  pptxSemantic,
}) {
  const effectiveElement = materializeSemanticExportElement(element, pptxSemantic)
  const bounds = scaleElementBounds(
    getCurvedLineRasterGeometry(effectiveElement)?.element || effectiveElement,
    resolution,
    layout
  )
  const { action } = normalizeElementAction(effectiveElement.action)
  if (action) {
    recordPptxExportWarning(warnings, {
      element: effectiveElement,
      slideNumber,
      message: `Slide ${slideNumber}: ${effectiveElement.type} action (${action.kind}) is not supported in PPTX and was omitted`,
      fallback: 'browser-only-element-action',
    })
  }
  if (effectiveElement.type === 'game') {
    recordPptxExportWarning(warnings, {
      element: effectiveElement,
      slideNumber,
      message: `Slide ${slideNumber}: ${effectiveElement.gameType} exported as an authored static snapshot; game interaction and scoring are browser-only.`,
      fallback: 'browser-only-game-interactivity',
    })
  }
  const rasterData = effectiveElement?.id
    ? rasterOverrides[staticRasterTargetId(effectiveElement, effectiveSlideId)]
    : null

  if (rasterData) {
    const imageOptions =
      effectiveElement.type === 'image'
        ? buildPptxRasterImageOptions(rasterData, effectiveElement, bounds)
        : { data: rasterData, ...bounds, rotate: effectiveElement.rotation || 0 }
    slide.addImage(imageOptions)
    recordPptxExportWarning(warnings, {
      element: effectiveElement,
      slideNumber,
      message: hasPptxImageVisualEffects(effectiveElement)
        ? `Slide ${slideNumber}: rasterized image to preserve CSS filters or rounded corners`
        : `Slide ${slideNumber}: rasterized ${effectiveElement.type} with server renderer`,
      fallback: 'server-raster',
    })
    return
  }
  const policy = getPptxElementExportStrategy(effectiveElement)
  if (effectiveElement.type === 'line' && policy.failure === 'error') {
    throw new Error(
      `Slide ${slideNumber}: curved line "${effectiveElement.id}" requires a successful server raster capture`
    )
  }

  try {
    if (effectiveElement.type === 'image' && hasPptxImageVisualEffects(effectiveElement)) {
      addImageElement(slide, effectiveElement, bounds, resolution, layout)
      recordPptxExportWarning(warnings, {
        element: effectiveElement,
        slideNumber,
        message: `Slide ${slideNumber}: image CSS filters or rounded corners could not be rasterized; exported as a native image`,
        fallback: 'native-image-effect-limit',
      })
      return
    }

    if (effectiveElement.type === 'audio' || effectiveElement.type === 'video') {
      if (await addLocalMedia(slide, effectiveElement, bounds, warnings, slideNumber)) return
      await addFallbackElement(
        slide,
        effectiveElement,
        bounds,
        warnings,
        slideNumber,
        designTokens,
        options
      )
      return
    }

    if (
      effectiveElement.type === 'chart' &&
      effectiveElement.chartDocument &&
      !effectiveElement.chartType &&
      !effectiveElement.chartData
    ) {
      const semanticChart = resolveSemanticChartExport(
        effectiveElement,
        effectiveElement.width,
        effectiveElement.height,
        options
      )
      if (
        semanticChart?.kind !== 'svg' &&
        semanticChart?.compat &&
        isNativeChartType(semanticChart.compat.chartType)
      ) {
        addChartElement(slide, semanticChart.compat, bounds, pptx)
        return
      }
      await addFallbackElement(
        slide,
        effectiveElement,
        bounds,
        warnings,
        slideNumber,
        designTokens,
        options
      )
      return
    }

    const nativeRenderer = policy.mode === 'native' ? NATIVE_RENDERERS[effectiveElement.type] : null
    if (nativeRenderer) {
      nativeRenderer(slide, effectiveElement, bounds, {
        resolution,
        layout,
        pptx,
        warnings,
        slideNumber,
        designTokens,
        pptxSemantic,
      })
    } else {
      await addFallbackElement(
        slide,
        effectiveElement,
        bounds,
        warnings,
        slideNumber,
        designTokens,
        options
      )
    }
  } catch (error) {
    if (effectiveElement.type === 'game')
      throw new Error(
        `Slide ${slideNumber}: authored ${effectiveElement.gameType} snapshot failed (${error.message})`,
        { cause: error }
      )
    recordPptxExportWarning(warnings, {
      element: effectiveElement,
      slideNumber,
      message: `Slide ${slideNumber}: ${effectiveElement.type} export failed (${error.message})`,
      fallback: 'export-error',
      severity: 'error',
    })
    await addFallbackElement(
      slide,
      effectiveElement,
      bounds,
      warnings,
      slideNumber,
      designTokens,
      options
    )
  }
}
