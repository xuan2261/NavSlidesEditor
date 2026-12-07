const { getCurvedLineRasterGeometry } = require('revealjs-shared/src/curved-line-raster.js')
const { captureCurvedLine } = require('./server-curved-line-capture.js')
const {
  prepareStaticRasterPresentation,
  resolveStaticRasterSlides,
} = require('revealjs-shared/src/education/static-raster-targets.js')
const { familyDescriptor } = require('revealjs-shared/src/pptx-family-operations.js')
const {
  semanticDefinition,
  semanticInstance,
} = require('revealjs-shared/src/pptx-semantic-records.js')
const {
  prepareSemanticOutputResources,
} = require('../services/pptx-import/semantic-output-resources')
const crypto = require('crypto')
const { getRasterProvider, loadPlaywrightChromium } = require('./server-raster-provider.js')
const {
  canPassThroughRequest,
  installVendorRoute,
  loadRasterHTML,
  normalizeBaseUrl,
  resolveVendorPath,
} = require('./server-raster-vendor-route.js')
const { withRasterSlot } = require('./server-raster-pool.js')
const {
  generatePrintHTML,
  getPptxElementExportStrategy,
  hasPptxImageVisualEffects,
  isNativeChartType,
  isPptxRasterSafeImageSource,
  normalizePresentationNotes,
} = require('revealjs-shared')

const DEFAULT_WIDTH = 960
const DEFAULT_HEIGHT = 540
const MAX_RESOLUTION_DIMENSION = 8192
const MAX_RESOLUTION_AREA = 32_000_000
const SCREENSHOT_SCALE = Number(process.env.NAVSLIDES_PPTX_SCALE || 2)
const SEMANTIC_MOUNT_FAMILIES = new Set(['table', 'chart', 'smartart', 'omml'])
const DEFAULT_RASTER_TYPES = new Set([
  'html',
  'latex',
  'icon',
  'drawing',
  'markdown',
  'qrcode',
  'svg',
  'timeline',
  'game',
  'image',
  'line',
])

function getResolution(presentation) {
  const rawWidth = Number(presentation?.resolution?.width)
  const rawHeight = Number(presentation?.resolution?.height)
  let width =
    Number.isFinite(rawWidth) && rawWidth > 0
      ? Math.max(1, Math.min(MAX_RESOLUTION_DIMENSION, Math.round(rawWidth)))
      : DEFAULT_WIDTH
  let height =
    Number.isFinite(rawHeight) && rawHeight > 0
      ? Math.max(1, Math.min(MAX_RESOLUTION_DIMENSION, Math.round(rawHeight)))
      : DEFAULT_HEIGHT
  if (width * height > MAX_RESOLUTION_AREA) {
    const ratio = Math.sqrt(MAX_RESOLUTION_AREA / (width * height))
    width = Math.max(1, Math.floor(width * ratio))
    height = Math.max(1, Math.floor(height * ratio))
  }
  return { width, height }
}

function getLaunchOptions() {
  const executablePath = process.env.NAVSLIDES_CHROMIUM_PATH || ''
  return {
    headless: true,
    executablePath: executablePath || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  }
}

function shouldRasterElement(element, rasterTypes) {
  if (!element) return false
  if (element.type === 'line') {
    return rasterTypes.has('line') && getPptxElementExportStrategy(element).requiresServer === true
  }
  if (element.type === 'image') {
    return (
      rasterTypes.has('image') &&
      hasPptxImageVisualEffects(element) &&
      isPptxRasterSafeImageSource(element.src)
    )
  }
  if (rasterTypes.has(element.type)) return true
  if (element.type === 'chart' && !isNativeChartType((element.chartType || '').toLowerCase()))
    return true
  return false
}

function validateRasterTargetIds(presentation, rasterTypes) {
  const seen = new Map()
  for (const [slideIndex, slide] of (presentation.slides || []).entries()) {
    for (const element of slide.elements || []) {
      if (element.hidden || !shouldRasterElement(element, rasterTypes)) continue
      if (typeof element.id !== 'string' || !element.id.trim()) {
        // Legacy decks can carry id-less raster elements; assign one so the
        // render/match pipeline can target them.
        element.id = crypto.randomUUID()
      }
      const id = element.id.trim()
      const previous = seen.get(id)
      if (previous) {
        const error = new Error(
          `Duplicate raster target id "${id}" on slides ${previous.slideIndex + 1} and ${slideIndex + 1}`
        )
        error.code = 'INVALID_RASTER_TARGETS'
        throw error
      }
      seen.set(id, { slideIndex, type: element.type })
    }
  }
}

function collectRasterTargets(presentation, rasterTypes) {
  validateRasterTargetIds(presentation, rasterTypes)
  return (presentation.slides || []).flatMap((slide, slideIndex) =>
    (slide.elements || [])
      .filter((element) => !(element.hidden || false))
      .filter((element) => shouldRasterElement(element, rasterTypes))
      .map((element) => ({
        id: element.id.trim(),
        slideIndex,
        type: element.type,
        ...(element.type === 'line' ? { geometry: getCurvedLineRasterGeometry(element) } : {}),
      }))
  )
}

function getCacheKey(presentation, baseUrl, rasterTypes, teacherReveal) {
  const contentHash = crypto
    .createHash('sha1')
    .update(
      JSON.stringify({
        resolution: presentation?.resolution || null,
        designTokens: presentation?.designTokens || null,
        teacherReveal: teacherReveal === true,
        slides: presentation?.slides || [],
      })
    )
    .digest('hex')

  const summary = {
    id: presentation && presentation.id,
    contentHash,
    baseUrl,
    rasterTypes: [...rasterTypes].sort(),
  }
  return JSON.stringify(summary)
}

async function captureRasters(html, targets, { resolution, scale, baseUrl }) {
  return withRasterSlot(async ({ signal, remainingMs, registerCleanup }) => {
    let browser
    const rasters = {}
    try {
      if (signal.aborted) throw signal.reason || new Error('Raster capture aborted')
      const provider = getRasterProvider()
      if (provider) {
        return await provider.captureElements(html, targets, {
          resolution,
          scale,
          baseUrl,
          signal,
          remainingMs,
          registerCleanup,
        })
      }
      const chromium = loadPlaywrightChromium()
      try {
        browser = await chromium.launch(getLaunchOptions())
      } catch (error) {
        throw new Error(
          `Failed to launch Chromium for PPTX rasterization. Run "npx playwright install chromium" ` +
            `(or set NAVSLIDES_CHROMIUM_PATH to a Chromium binary). Original error: ${error.message}`
        )
      }
      registerCleanup(() => browser?.close?.().catch?.(() => {}))
      if (signal.aborted) throw signal.reason || new Error('Raster capture aborted')
      const context = await browser.newContext({
        viewport: { width: resolution.width, height: resolution.height },
        deviceScaleFactor: scale,
      })
      const page = await context.newPage()
      await loadRasterHTML(page, html, baseUrl)
      if (signal.aborted) throw signal.reason || new Error('Raster capture aborted')
      await page.waitForFunction(
        'window.__navslidesExportReady === true || Boolean(window.__navslidesExportError)',
        null,
        {
          timeout: Math.max(1, Math.min(15000, remainingMs())),
        }
      )
      const exportError = await page.evaluate('window.__navslidesExportError || null')
      if (exportError) {
        throw new Error(
          `Raster page semantic export failed: ${exportError.message || exportError.code || 'unknown error'}`
        )
      }
      await page.evaluate('document.fonts && document.fonts.ready ? document.fonts.ready : true')
      await page.waitForTimeout(150)

      for (const target of targets) {
        if (signal.aborted) throw signal.reason || new Error('Raster capture aborted')
        try {
          const slidePage = page.locator('.slide-page').nth(target.slideIndex)
          const element = slidePage.locator(`[data-export-element-id="${target.id}"]`).first()
          await element.waitFor({
            state: 'visible',
            timeout: Math.max(1, Math.min(4000, remainingMs())),
          })
          // Rotation is reapplied by the PPTX image object, not baked twice.
          await element.evaluate((node, image) => {
            node.style.transform = 'none'
            if (image) node.style.opacity = '1'
          }, target.type === 'image')
          if (target.type === 'line') {
            rasters[target.id] = await captureCurvedLine(element, target.geometry, scale)
            continue
          }
          if (target.type === 'game') {
            await element.evaluate(async (node) => {
              await Promise.all(
                [...node.querySelectorAll('img')].map(async (image) => {
                  try {
                    await image.decode()
                  } catch {
                    throw new Error(`Authored game media failed to load: ${image.alt || image.src}`)
                  }
                  if (!image.naturalWidth)
                    throw new Error('Authored game image has no decoded pixels')
                })
              )
            })
          }
          const buffer = await element.screenshot({
            type: 'png',
            animations: 'disabled',
            omitBackground: true,
          })
          rasters[target.id] = `data:image/png;base64,${buffer.toString('base64')}`
        } catch (error) {
          if (signal.aborted) throw signal.reason || error
          if (target.type === 'game' || target.type === 'line')
            throw new Error(`Failed to capture ${target.type} "${target.id}": ${error.message}`, {
              cause: error,
            })
          // Other targets remain unresolved for their existing export policy.
        }
      }

      await context.close()
    } finally {
      if (browser) await browser.close().catch(() => {})
    }
    return rasters
  })
}

function targetRequiresSemanticOutput(presentation, targets) {
  const semantic = presentation?.pptxSemantic
  if (!semantic) return false
  const slides = presentation.slides || []
  for (const target of targets) {
    const element = (slides[target.slideIndex]?.elements || []).find(
      (item) => item && item.id === target.id
    )
    if (!element?.pptxInstanceId) continue
    const instance = semanticInstance(semantic, element.pptxInstanceId)
    const definition = instance && semanticDefinition(semantic, instance.definitionId)
    const descriptor = definition && familyDescriptor(definition)
    if (descriptor && SEMANTIC_MOUNT_FAMILIES.has(descriptor[0])) {
      if (descriptor[0] === 'chart' && element.chartData) continue
      return true
    }
    if (element.pptxTextDocument && ['text', 'shape'].includes(element.type)) return true
  }
  return false
}

function hasSemanticSvgTarget(presentation, targets) {
  const semantic = presentation?.pptxSemantic
  if (!semantic) return false
  const slides = presentation.slides || []
  return targets.some((target) => {
    if (target.type !== 'svg') return false
    const element = (slides[target.slideIndex]?.elements || []).find(
      (item) => item && item.id === target.id
    )
    if (!element?.pptxInstanceId) return false
    const instance = semanticInstance(semantic, element.pptxInstanceId)
    const definition = instance && semanticDefinition(semantic, instance.definitionId)
    const descriptor = definition && familyDescriptor(definition)
    return descriptor?.[0] === 'svg'
  })
}

function restoreHiddenSemanticElements(presentation, normalizedSource) {
  const sourceSlides = resolveStaticRasterSlides(normalizedSource)
  if (sourceSlides.length !== (presentation.slides || []).length) return presentation
  let changed = false
  const slides = presentation.slides.map((slide, index) => {
    const hiddenSemantic = (sourceSlides[index]?.slide?.elements || []).filter(
      (element) => element?.hidden && element.pptxInstanceId
    )
    if (!hiddenSemantic.length) return slide
    changed = true
    return { ...slide, elements: [...(slide.elements || []), ...hiddenSemantic] }
  })
  return changed ? { ...presentation, slides } : presentation
}

async function resolveSemanticPrintOptions(
  presentation,
  normalizedSource,
  targets,
  providedResources
) {
  if (!presentation.pptxSemantic) {
    return { printPresentation: presentation, semanticOutputResources: undefined }
  }
  const stripSemantic = () => {
    const { pptxSemantic: _omitted, ...withoutSemantic } = presentation
    return { printPresentation: withoutSemantic, semanticOutputResources: undefined }
  }
  if (hasSemanticSvgTarget(presentation, targets)) {
    return stripSemantic()
  }
  if (providedResources !== undefined && providedResources !== null) {
    return {
      printPresentation: restoreHiddenSemanticElements(presentation, normalizedSource),
      semanticOutputResources: providedResources,
    }
  }
  try {
    const semanticOutputResources = await prepareSemanticOutputResources(presentation)
    return {
      printPresentation: restoreHiddenSemanticElements(presentation, normalizedSource),
      semanticOutputResources,
    }
  } catch (error) {
    if (targetRequiresSemanticOutput(presentation, targets)) throw error
    return stripSemantic()
  }
}

// `cache` is an optional per-export Map for memoization. It defaults to a fresh
// Map per call so concurrent exports never share or wipe each other's entries
// (the previous global cache + end-of-export clear caused a cross-export race).
// `capture` is injectable so unit tests can exercise routing without launching
// a real browser.
async function getServerRasters(
  sourcePresentation,
  {
    baseUrl = '',
    teacherReveal = false,
    rasterTypes: customRasterTypes,
    cache = new Map(),
    capture = captureRasters,
    semanticOutputResources: providedSemanticOutputResources,
  } = {}
) {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl)
  const normalizedSource = normalizePresentationNotes(sourcePresentation || {})
  const presentation = prepareStaticRasterPresentation(normalizedSource)
  const rasterTypes = customRasterTypes ? new Set(customRasterTypes) : DEFAULT_RASTER_TYPES
  const targets = collectRasterTargets(presentation, rasterTypes)
  if (!targets.length) return {}

  const cacheKey = getCacheKey(presentation, normalizedBaseUrl, rasterTypes, teacherReveal)
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  const resolution = getResolution(presentation)
  const scale = Math.min(4, Math.max(1, SCREENSHOT_SCALE || 2))
  const { printPresentation, semanticOutputResources } = await resolveSemanticPrintOptions(
    presentation,
    normalizedSource,
    targets,
    providedSemanticOutputResources
  )
  const html = generatePrintHTML(printPresentation, {
    autoPrint: false,
    includePrintBar: false,
    fragmentMode: 'final',
    baseUrl: normalizedBaseUrl,
    exportElementIds: true,
    exportReadyDelayMs: 300,
    teacherReveal: teacherReveal === true,
    ...(semanticOutputResources !== undefined ? { semanticOutputResources } : {}),
  })

  const rasters = await capture(html, targets, { resolution, scale, baseUrl: normalizedBaseUrl })
  const missingRequired = targets.filter(
    (target) => (target.type === 'game' || target.type === 'line') && !rasters[target.id]
  )
  if (missingRequired.length)
    throw new Error(
      `Missing authored raster capture: ${missingRequired.map((target) => `${target.type} "${target.id}"`).join(', ')}`
    )

  cache.set(cacheKey, rasters)
  return rasters
}

module.exports = {
  __private: {
    canPassThroughRequest,
    collectRasterTargets,
    getResolution,
    installVendorRoute,
    resolveSemanticPrintOptions,
    resolveVendorPath,
    validateRasterTargetIds,
  },
  getServerRasters,
}
