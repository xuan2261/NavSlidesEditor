import {
  prepareStaticRasterPresentation,
  resolveStaticRasterSlides,
} from 'revealjs-shared/src/education/static-raster-targets.js'
import pptxgen from 'pptxgenjs'
import { applySlideBackground } from './export-pptx-background'
import {
  attachPptxExportReport,
  getPptxExportLayout,
  getPptxLayout,
  getPresentationResolution,
  recordPptxExportWarning,
} from './export-pptx-core'
import { addElementToPptxSlide } from './export-pptx-renderers'
import { clearPptxRasterAssetCaches } from './export-pptx-raster'
import { getSlideNotes } from './slide-notes'
import {
  DEFAULT_TOKENS,
  collectDuelQuizAppendixSlides,
  getPptxElementExportStrategy,
  mergeTokens,
  resolveConnectorGeometry,
  resolveEffectiveSlide,
} from 'revealjs-shared'

function resolvePptxSlide(sourceSlide, layoutMasters, warnings, slideNumber) {
  const { slide, warnings: layoutWarnings } = resolveEffectiveSlide(sourceSlide, layoutMasters)
  if (sourceSlide?.layoutId) {
    recordPptxExportWarning(warnings, {
      element: { id: sourceSlide.layoutId, type: 'layout' },
      slideNumber,
      message: `Slide ${slideNumber}: linked layout was flattened for PowerPoint export; native PowerPoint masters are not preserved.`,
      fallback: 'flattened-elements',
    })
  }
  layoutWarnings.forEach((warning) => warnings.push(`Slide ${slideNumber}: ${warning}`))
  return slide
}

function getSafeFilename(title) {
  return `${String(title || 'presentation').replace(/[^a-z0-9]/gi, '_')}.pptx`
}

function requiresServerRaster(element) {
  return getPptxElementExportStrategy(element).mode === 'server-prefetch-raster'
}

function flattenPptxSlides(slides) {
  const flattened = []
  const visit = (slide) => {
    if (!slide) return
    flattened.push(slide)
    ;(slide.children || []).forEach(visit)
  }
  ;(slides || []).forEach(visit)
  return flattened
}

function hasServerRasterElements(slides) {
  return (slides || []).some((slide) => {
    const elements = (slide.elements || []).filter((element) => !(element.hidden || false))
    return elements.some(requiresServerRaster)
  })
}

function validateServerRasterElementIds(slides) {
  const seen = new Map()

  for (const [slideIndex, slide] of (slides || []).entries()) {
    for (const element of slide.elements || []) {
      if (element.hidden || false) continue
      let id = typeof element.id === 'string' ? element.id.trim() : ''
      if (requiresServerRaster(element) && !id) {
        // Legacy decks can carry id-less raster elements; assign one so the
        // server render/match pipeline can target them.
        element.id = crypto.randomUUID()
        id = element.id
      }
      if (!id) continue
      const previous = seen.get(id)
      if (previous && (requiresServerRaster(previous.element) || requiresServerRaster(element))) {
        throw new Error(
          `PPTX export found duplicate element id "${id}" on slides ${previous.slideIndex + 1} and ${slideIndex + 1}`
        )
      }
      seen.set(id, { slideIndex, type: element.type, element })
    }
  }
}

function getServerOnlyElementIds(slides) {
  return (slides || []).flatMap((slide) =>
    (slide.elements || [])
      .filter((element) => !(element.hidden || false) && requiresServerRaster(element))
      .map((element) => element.id.trim())
  )
}

function canUseServerRaster() {
  return (
    typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function'
  )
}

async function fetchComplexElementRasters(presentation, options) {
  validateServerRasterElementIds(flattenPptxSlides(presentation?.slides))
  const rasterPresentation = prepareStaticRasterPresentation(presentation)
  const flattenedSlides = rasterPresentation.slides
  if (!hasServerRasterElements(flattenedSlides)) return {}
  validateServerRasterElementIds(flattenedSlides)
  if (!canUseServerRaster()) {
    throw new Error(
      'PPTX export requires the NavSlides server renderer to capture authored raster elements'
    )
  }

  const response = await fetch('/api/presentations/raster-elements', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      presentation: rasterPresentation,
      options: { teacherReveal: options.teacherReveal === true },
    }),
  })

  if (!response.ok) {
    let message = `Server PPTX rasterization failed (${response.status})`
    try {
      const payload = await response.json()
      message = payload.details || payload.error || message
    } catch {}
    throw new Error(message)
  }

  const payload = await response.json()
  const rasters = payload?.rasters || {}
  const missing = getServerOnlyElementIds(flattenedSlides).filter((id) => !rasters[id])
  if (missing.length) {
    throw new Error(`Server PPTX rasterization missed ${missing.length} required element(s)`)
  }
  return rasters
}

async function exportToPptxClient(presentation, rasterOverrides = {}, options = {}) {
  const pptx = new pptxgen()
  const resolution = getPresentationResolution(presentation)
  const layout = getPptxLayout(getPptxExportLayout(presentation))
  const warnings = []
  attachPptxExportReport(warnings)

  pptx.defineLayout({ name: 'NAVSLIDES_CUSTOM', width: layout.width, height: layout.height })
  pptx.layout = 'NAVSLIDES_CUSTOM'
  pptx.title = presentation?.title || 'Presentation'

  for (const [slideIndex, { source: sourceSlide, effectiveSlideId }] of resolveStaticRasterSlides(
    presentation
  ).entries()) {
    const slideNumber = slideIndex + 1
    const source = resolvePptxSlide(sourceSlide, presentation?.layoutMasters, warnings, slideNumber)
    const slide = pptx.addSlide()
    const slideTokens = mergeTokens(
      mergeTokens(DEFAULT_TOKENS, presentation?.designTokens),
      source?.designTokens
    )
    await applySlideBackground(
      slide,
      source.background,
      resolution,
      layout,
      warnings,
      slideNumber,
      slideTokens
    )

    const { effectiveLines } = resolveConnectorGeometry(source.elements || [])
    const elements = [...(source.elements || [])]
      .filter((element) => !(element.hidden || false))
      .map((element) => (element.id ? effectiveLines.get(element.id) || element : element))
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
    for (const element of elements) {
      if (element.type === 'line' && element.connections) {
        recordPptxExportWarning(warnings, {
          element,
          slideNumber,
          message: `Slide ${slideNumber}: connector attachment semantics were flattened to resolved line endpoints`,
          fallback: 'native-line',
        })
      }
      await addElementToPptxSlide({
        slide,
        element,
        resolution,
        layout,
        pptx,
        warnings,
        slideNumber,
        rasterOverrides,
        designTokens: slideTokens,
        options,
        effectiveSlideId,
        pptxSemantic: presentation?.pptxSemantic,
      })
    }

    const speakerNotes = getSlideNotes(source)
    if (speakerNotes) slide.addNotes(speakerNotes)

    for (const entry of collectDuelQuizAppendixSlides(source)) {
      addDuelQuizAppendixSlide(pptx, entry, layout)
    }
  }

  await pptx.writeFile({ fileName: getSafeFilename(presentation?.title) })
  return warnings
}

function addDuelQuizAppendixSlide(pptx, entry, layout) {
  const appendixSlide = pptx.addSlide()
  const isBlueprint = entry.theme === 'blueprint'
  const bgColor = isBlueprint ? '0A2540' : '1E293B'
  const accentColor = isBlueprint ? '38BDF8' : 'F59E0B'
  const cardColor = isBlueprint ? '133457' : '293548'
  const padX = Number((layout.width * 0.06).toFixed(4))
  const contentW = Number((layout.width - padX * 2).toFixed(4))
  const h = layout.height

  appendixSlide.background = { color: bgColor }
  appendixSlide.addText(
    `${entry.gameTitle} — Câu ${entry.index}/${entry.total}${entry.isHard ? ' [HARD]' : ''}`,
    {
      x: padX,
      y: Number((h * 0.07).toFixed(4)),
      w: contentW,
      h: Number((h * 0.1).toFixed(4)),
      fontFace: 'Arial',
      fontSize: 16,
      bold: true,
      color: accentColor,
      valign: 'mid',
      fit: 'shrink',
    }
  )
  appendixSlide.addText(entry.prompt || '', {
    x: padX,
    y: Number((h * 0.19).toFixed(4)),
    w: contentW,
    h: Number((h * 0.24).toFixed(4)),
    fontFace: 'Arial',
    fontSize: 22,
    bold: true,
    color: 'F8FAFC',
    valign: 'top',
    fit: 'shrink',
  })
  const choiceStartY = h * 0.47
  const choiceGap = h * 0.025
  const choiceCount = Math.max(1, (entry.choices || []).length)
  const choiceH = Number(
    Math.min(h * 0.11, (h * 0.46 - choiceGap * (choiceCount - 1)) / choiceCount).toFixed(4)
  )
  ;(entry.choices || []).forEach((choice, idx) => {
    appendixSlide.addText(`${choice.label}. ${choice.text}`, {
      x: padX,
      y: Number((choiceStartY + idx * (choiceH + choiceGap)).toFixed(4)),
      w: contentW,
      h: choiceH,
      fontFace: 'Arial',
      fontSize: 15,
      color: 'E2E8F0',
      fill: { color: cardColor },
      margin: [0.06, 0.14, 0.06, 0.14],
      valign: 'mid',
      fit: 'shrink',
    })
  })
  if (entry.notes) appendixSlide.addNotes(entry.notes)
}

export async function exportToPptx(presentation, options = { teacherReveal: false }) {
  try {
    const rasterOverrides = await fetchComplexElementRasters(presentation, options)
    return await exportToPptxClient(presentation, rasterOverrides, options)
  } finally {
    clearPptxRasterAssetCaches()
  }
}
