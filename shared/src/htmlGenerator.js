const {
  getPresenterToolsHead,
  getPresenterToolsScripts,
  getPresenterToolsPlugins,
  getPresenterToolsConfig,
  getPresenterToolsBody,
  getPresenterToolsInlineJS,
} = require('./presenterTools.js')
const {
  renderSlideElements,
  escapeHtml,
  absoluteSrc,
  safeCssColor,
  safeCssFontFamily,
} = require('./element-renderers.js')
const { getSlideNotes } = require('./slideNotes.js')
const {
  DEFAULT_TOKENS,
  tokensToCssVars,
  mergeTokens,
  presentationUsesTokens,
} = require('./design-tokens.js')
const { getFxModule, buildFxRuntimeScript } = require('./fx/index.js')
const { resolveChartBackground } = require('./chart-colors.js')
const { buildLivePresenterRuntime } = require('./live-presenter-runtime.js')
const { attachMediaPlayback } = require('./media-playback.js')
const { attachMediaPlaybackRoot } = require('./media-playback-root.js')
const { attachSourceTimingPlayback } = require('./pptx-timing-playback.js')
const {
  normalizeTransition,
  normalizeTransitionDirection,
  normalizeTransitionDuration,
  normalizeTransitionSpeed,
} = require('./transition-settings.js')
const {
  REVEAL_ASSET_PATHS,
  EDUCATION_ASSET_PATHS,
  REVEAL_RUNTIME_VERSION,
  revealThemePath,
} = require('./reveal-runtime-assets.js')
const { resolveEffectiveSlide } = require('./slide-layouts.js')
const { normalizeElementAction } = require('./element-actions.js')
const { collectEffectiveGameDescriptors } = require('./education/effective-game-descriptors.js')
const {
  collectDuelQuizAppendixSlides,
  renderDuelQuizAppendixPrintPage,
} = require('./education/duel-quiz-appendix.js')
const { effectiveSlideIdentity } = require('./education/effective-slide-identity.js')
const { generatedRuntimeMetadata } = require('./education/generated-runtime-metadata.js')
const { INTERACTION_ACTION_KINDS } = require('./education/interaction-actions.js')
const { safeStyleText } = require('./rich-text-style-sanitizer.js')
const { sanitizeMediaSrc } = require('./content-safety.js')
const { attachNativeTabLayout } = require('./native-tab-layout.js')
const {
  semanticOutputBootstrap,
  boundSemanticOutputHTML,
} = require('./pptx-semantic-output-serialization.js')
const { installSemanticPrintReadiness } = require('./pptx-semantic-output-readiness.js')
const { presentationSlideEntries, slideFieldContext } = require('./presentation-slide-order.js')
const { presentationHasRunHyperlinks } = require('./pptx-run-hyperlink-render')
const { cleanLang, isRtl } = require('./deck-lang.js')
const { deckLanguages, localizeDeck } = require('./translations.js')
const {
  ADDRESS_GUARD_SCRIPT,
  SCROLL_VIEW_FIX_PLUGIN,
  HTML_EMBED_DECK_SCRIPT,
  buildLanguageSwitcherHtml,
} = require('./reveal-runtime-guards.js')
const {
  buildRtlContentCss,
  presentationHasHtmlElements,
  resolvePresentLang,
} = require('./html-localize-helpers.js')
const { htmlEmbedStepMarkers } = require('./html-embed-steps.js')

function prepareDeckForOutput(sourcePresentation, options = {}) {
  const availableLanguages = deckLanguages(sourcePresentation)
  const cleanRequested = cleanLang(options.lang)
  const requestedLang =
    cleanRequested && availableLanguages.includes(cleanRequested) ? cleanRequested : null
  const localized = requestedLang
    ? localizeDeck(sourcePresentation, requestedLang, {
        keepSourceNotes: options.keepSourceNotes === true,
      })
    : sourcePresentation
  const activeLang = cleanLang(localized?.lang) || cleanLang(sourcePresentation?.lang) || 'en'
  return {
    deck: localized,
    activeLang,
    rtl: isRtl(activeLang),
    hasTargetLanguages: availableLanguages.length > 0,
  }
}

function safeCodeTheme(value, fallback = 'monokai') {
  const theme = typeof value === 'string' ? value.trim() : ''
  return /^[a-z0-9-]+$/i.test(theme) ? theme : fallback
}

function resolveSlideForRender(slide, presentation) {
  return resolveEffectiveSlide(slide, presentation?.layoutMasters).slide
}
function resolvePresentationForRender(presentation) {
  return {
    ...presentation,
    slides: (presentation?.slides || []).map((slide) => {
      const resolved = resolveSlideForRender(slide, presentation)
      return {
        ...resolved,
        ...(slide.children
          ? { children: slide.children.map((child) => resolveSlideForRender(child, presentation)) }
          : {}),
      }
    }),
  }
}

function formatGradientCss(bg) {
  if (!bg || bg.type !== 'gradient') return ''
  if (bg.gradient) return bg.gradient
  const stops = Array.isArray(bg.stops) ? bg.stops : []
  if (!stops.length) return ''
  const angle = Number(bg.angle) || 0
  const cssStops = stops
    .map((stop) => {
      // Stop offsets follow the 0-1 convention used everywhere else (shapeUtils,
      // export-pptx-raster, the canvas gradient renderer). Convert to a CSS percent.
      const offset = Number(stop.offset)
      const percent = Number.isFinite(offset) ? Math.round(offset * 100) : 0
      return `${stop.color || '#000000'} ${percent}%`
    })
    .join(', ')
  return `linear-gradient(${angle}deg, ${cssStops})`
}

function getSlideTransitionAttrs(slide) {
  if (!slide) return ''
  const attrs = []
  const transition = normalizeTransition(slide.transition, null)
  const direction = normalizeTransitionDirection(slide.transitionDirection)
  const duration = normalizeTransitionDuration(slide.transitionDuration)
  if (transition) attrs.push(`data-transition="${escapeHtml(transition)}"`)
  if (slide.transitionDirection && direction !== 'default') {
    attrs.push(`data-transition-direction="${escapeHtml(direction)}"`)
  }
  if (duration !== null) attrs.push(`data-transition-duration="${duration}"`)
  return attrs.length ? ` ${attrs.join(' ')}` : ''
}

function getSlideTransitionStyle(slide) {
  const duration = normalizeTransitionDuration(slide?.transitionDuration)
  return duration === null ? '' : `transition-duration:${duration}ms;`
}

const TRANSITION_METADATA_CSS = `    /* Reveal does not consume NavSlides direction/duration metadata. These
       selectors make the application-level settings operative for slide moves. */
    .reveal .slides section[data-transition-direction="left"].future { transform: translate3d(100%, 0, 0) !important; }
    .reveal .slides section[data-transition-direction="left"].past { transform: translate3d(-100%, 0, 0) !important; }
    .reveal .slides section[data-transition-direction="right"].future { transform: translate3d(-100%, 0, 0) !important; }
    .reveal .slides section[data-transition-direction="right"].past { transform: translate3d(100%, 0, 0) !important; }
    .reveal .slides section[data-transition-direction="up"].future { transform: translate3d(0, 100%, 0) !important; }
    .reveal .slides section[data-transition-direction="up"].past { transform: translate3d(0, -100%, 0) !important; }
    .reveal .slides section[data-transition-direction="down"].future { transform: translate3d(0, -100%, 0) !important; }
    .reveal .slides section[data-transition-direction="down"].past { transform: translate3d(0, 100%, 0) !important; }
    /* Duration is emitted inline on each section so Reveal's transition
       shorthand cannot replace the configured millisecond value. */
    .reveal .slides section[data-transition-duration] { transition-property: transform, opacity !important; }
`

function presentationUsesTransitionMetadata(presentation) {
  return (presentation?.slides || []).some((slide) =>
    [slide, ...(slide?.children || [])].some(
      (section) =>
        normalizeTransitionDirection(section?.transitionDirection) !== 'default' ||
        normalizeTransitionDuration(section?.transitionDuration) !== null
    )
  )
}
function presentationUsesActions(presentation) {
  return (presentation?.slides || []).some((slide) =>
    [slide, ...(slide?.children || [])].some((section) =>
      (section?.elements || []).some(
        (element) => normalizeElementAction(element?.action).action != null
      )
    )
  )
}

function getSectionBackgroundStyle(background, usesTokens) {
  return usesTokens && (!background || background.type === 'none') ? 'background:var(--ns-bg);' : ''
}

function getPresentChartBackground(slide, deckTokens, usesTokens) {
  const slideTokens = mergeTokens(deckTokens, slide?.designTokens)
  const fallbackColor =
    slide?.background?.type === 'fx' ? '#0d0221' : usesTokens ? slideTokens.colors?.bg : '#000000'
  return resolveChartBackground(slide?.background, fallbackColor)
}

function getPrintChartBackground(slide, deckTokens) {
  const slideTokens = mergeTokens(deckTokens, slide?.designTokens)
  return resolveChartBackground(slide?.background, slideTokens.colors?.bg || '#1e1e2e', {
    preferFallback: true,
  })
}

/**
 * Build the deck-level :root token block (full merged DEFAULT + deck tokens so
 * every --ns-* resolves) plus per-slide override blocks keyed by data-slide-idx.
 * Returns { styleBlock, slideOverrideIdx } where slideOverrideIdx is a Set of
 * slide indices that carry an override (used to stamp data-slide-idx).
 */
function buildTokenStyleBlock(presentation) {
  const deckTokens = mergeTokens(DEFAULT_TOKENS, presentation.designTokens)
  let css = `    :root{ ${tokensToCssVars(deckTokens)} }\n`
  const slideOverrideIdx = new Set()
  ;(presentation.slides || []).forEach((slide, slideIndex) => {
    if (slide && slide.designTokens) {
      slideOverrideIdx.add(String(slideIndex))
      const merged = mergeTokens(deckTokens, slide.designTokens)
      css += `    [data-slide-idx="${slideIndex}"]{ ${tokensToCssVars(merged)} }\n`
    }
    ;(slide?.children || []).forEach((child, childIndex) => {
      if (child && child.designTokens) {
        const childKey = `${slideIndex}.${childIndex}`
        slideOverrideIdx.add(childKey)
        const merged = mergeTokens(deckTokens, child.designTokens)
        css += `    [data-slide-idx="${childKey}"]{ ${tokensToCssVars(merged)} }\n`
      }
    })
  })
  return { styleBlock: `  <style>\n${safeStyleText(css)}  </style>`, slideOverrideIdx }
}

function buildActionRuntimeScript(presentation) {
  const slideMap = {}
  ;(presentation.slides || []).forEach((slide, horizontal) => {
    if (slide?.id) slideMap[slide.id] = [horizontal, 0]
    ;(slide.children || []).forEach((child, vertical) => {
      if (child?.id) slideMap[child.id] = [horizontal, vertical + 1]
    })
  })
  const serializedMap = JSON.stringify(slideMap).replace(/</g, '\\u003c')
  return `
    (function(){
      var slideMap = ${serializedMap}; var warned = {}; var interactionKinds = ${JSON.stringify([...INTERACTION_ACTION_KINDS])};
      function feedback(message) { var node = document.getElementById('ns-action-feedback'); if (node) node.textContent = message; }
      function invalid(message) { if (!warned[message]) { warned[message] = true; console.warn(message); } feedback(message); }
      function activate(node, attribute) {
        var action; try { action = JSON.parse(node.getAttribute(attribute || 'data-ns-action') || ''); } catch (_) { invalid('Invalid presentation action.'); return; }
        if (!action || typeof action.kind !== 'string') return invalid('Invalid presentation action.');
        if (action.kind === 'next') return Reveal.next(); if (action.kind === 'previous') return Reveal.prev();
        if (action.kind === 'first') return Reveal.slide(0, 0); if (action.kind === 'last') { var slides = Reveal.getSlides(); var last = slides[slides.length - 1]; if (!last) return; var indices = Reveal.getIndices(last); return Reveal.slide(indices.h, indices.v || 0); }
        if (action.kind === 'slide') { var target = slideMap[action.slideId]; if (!target) return invalid('Action destination is unavailable.'); return Reveal.slide(target[0], target[1]); }
        if (!['url','email','download'].includes(action.kind) || typeof action.url !== 'string') return invalid('Invalid presentation action.');
        if (action.kind === 'download') { var link = document.createElement('a'); link.href = action.url; link.download = ''; link.rel = 'noopener noreferrer'; link.target = action.target === 'new' ? '_blank' : '_self'; document.body.appendChild(link); link.click(); link.remove(); return; }
        if (action.target === 'new') { var opened = window.open(action.url, '_blank', 'noopener,noreferrer'); if (opened) opened.opener = null; return; }
        window.location.assign(action.url);
      }
      function actionTarget(event, attribute) {
        if (event.defaultPrevented) return null;
        var target = event.target && event.target.closest ? event.target : null;
        if (!target) return null;
        var control = target.closest('button,input,select,textarea,[contenteditable="true"]');
        var action = target.closest('[' + (attribute || 'data-ns-action') + ']');
        if (!action) return null;
        try { if (interactionKinds.includes(JSON.parse(action.getAttribute(attribute || 'data-ns-action')).kind)) return null; } catch (_) {}
        return control && control.closest('[data-ns-game]') && control !== action ? null : action;
      }
      document.addEventListener('click', function(event) { var node = actionTarget(event); if (!node) return; event.preventDefault(); event.stopPropagation(); activate(node); });
      document.addEventListener('keydown', function(event) { if (event.key !== 'Enter' && event.key !== ' ') return; var node = actionTarget(event); if (!node || (node.getAttribute('role') === 'link' && event.key !== 'Enter')) return; event.preventDefault(); event.stopPropagation(); activate(node); }, true);
      document.addEventListener('mouseover', function(event) {
        var node = actionTarget(event, 'data-ns-hover-action'); if (!node || node.contains(event.relatedTarget)) return;
        var previous = event.relatedTarget && event.relatedTarget.closest && event.relatedTarget.closest('[data-ns-hover-action]');
        if (previous && previous.getAttribute('data-ns-hover-link') === node.getAttribute('data-ns-hover-link') && previous.closest('[data-ns-element-id]') === node.closest('[data-ns-element-id]') && previous.getAttribute('data-ns-hover-action') === node.getAttribute('data-ns-hover-action')) return;
        activate(node, 'data-ns-hover-action');
      });
    })();`
}

function generateRevealHTML(sourcePresentation, options = {}) {
  const {
    deck: presentation,
    activeLang,
    rtl,
    hasTargetLanguages,
  } = prepareDeckForOutput(sourcePresentation, options)
  const semanticOutputMounts = []
  const fieldContext = { date: new Date(), ...options.pptxFieldContext }
  const fieldSlideNumbers = new Map(
    presentationSlideEntries(presentation).map(
      ({ horizontalIndex, verticalIndex, slideNumber }) => [
        `${horizontalIndex}:${verticalIndex}`,
        slideNumber,
      ]
    )
  )
  const includeSpeakerNotes = options.includeSpeakerNotes !== false
  const educationView = options.educationView || 'local'
  if (!['local', 'host', 'audience'].includes(educationView))
    throw new Error('Invalid education view')
  const presentationTransition = normalizeTransition(presentation.transition, 'slide')
  const transitionSpeed = normalizeTransitionSpeed(presentation.transitionSpeed)
  const transitionSpeedConfig =
    presentation.transitionSpeed == null ? '' : `\n      transitionSpeed: '${transitionSpeed}',`
  const showFooter = presentation.showFooter || false
  const showPageNumbers = presentation.showPageNumbers || false
  const pageNumberFormat = presentation.pageNumberFormat || 'c/t'
  const codeTheme = safeCodeTheme(presentation.codeTheme)
  const footerFontSize = Number(presentation.footerFontSize) || 14
  const footerFontFamily =
    safeCssFontFamily(presentation.footerFontFamily) || '-apple-system,sans-serif'
  const footerColor = safeCssColor(presentation.footerColor, 'rgba(255,255,255,0.65)')
  const showPresentGrid = presentation.showPresentGrid || false
  const presentGridSize = Number(presentation.gridSize) || 40
  const footerMode = presentation.footerMode || 'basic'
  const sequenceSections = presentation.sequenceSections || []
  const footerInactiveColor = safeCssColor(
    presentation.footerInactiveColor,
    'rgba(255,255,255,0.25)'
  )
  const resW = Number(presentation.resolution?.width) || 960
  const resH = Number(presentation.resolution?.height) || 540
  const nativeAspectBackgroundCss =
    presentation._pptxMeta?.geometryPolicy === 'native-aspect-v1'
      ? `.reveal-viewport { background: #000; }
       .reveal:not(.reveal-scroll) > .backgrounds {
         width: min(100vw, ${(100 * resW) / resH}vh);
         height: min(100vh, ${(100 * resH) / resW}vw);
         left: 50%; top: 50%; transform: translate(-50%, -50%);
       }`
      : ''
  const presenterTools = {
    ...presentation.presenterTools,
    _baseWidth: resW,
    _baseHeight: resH,
  }
  // Compute page numbers: only count slides where showPageNumber !== false
  const resolvedPresentation = resolvePresentationForRender(presentation)
  const totalNumberedSlides = (presentation.slides || []).filter(
    (s) => s.showPageNumber !== false
  ).length
  let pageCounter = 0

  const usesTokens = presentationUsesTokens(resolvedPresentation)
  const deckTokens = mergeTokens(DEFAULT_TOKENS, presentation.designTokens)
  const tokenInfo = usesTokens ? buildTokenStyleBlock(resolvedPresentation) : null
  const slideOverrideIdx = tokenInfo?.slideOverrideIdx
  const fxRuntimeScript = presentationUsesFx(presentation) ? buildFxRuntimeScript() : ''
  const educationDescriptors = collectEffectiveGameDescriptors(presentation)
  const hasGameElements = educationDescriptors.length > 0
  const gameConfigsBySlide = new Map()
  for (const descriptor of educationDescriptors) {
    if (!gameConfigsBySlide.has(descriptor.effectiveSlideId))
      gameConfigsBySlide.set(descriptor.effectiveSlideId, new Map())
    gameConfigsBySlide.get(descriptor.effectiveSlideId).set(descriptor.elementId, descriptor.config)
  }
  const transitionMetadataCss = presentationUsesTransitionMetadata(presentation)
    ? TRANSITION_METADATA_CSS
    : ''
  const hasActions =
    presentationUsesActions(resolvedPresentation) || presentationHasRunHyperlinks(presentation)
  const runtimeMetadata = generatedRuntimeMetadata(resolvedPresentation)
  const hasEducationRuntime =
    hasGameElements ||
    hasActions ||
    runtimeMetadata.hasPlugins ||
    runtimeMetadata.hasInitialVisibility
  const hasMediaElements = resolvedPresentation.slides.some((slide) =>
    [slide, ...(slide.children || [])].some((section) =>
      section.elements?.some((element) => element.type === 'video' || element.type === 'audio')
    )
  )
  const hasHtmlElements = presentationHasHtmlElements(resolvedPresentation)
  const languageSwitcherHtml =
    !options.portable && options.includeLanguageSwitcher !== false && hasTargetLanguages
      ? buildLanguageSwitcherHtml(sourcePresentation, activeLang, {
          portable: Boolean(options.portable),
        })
      : ''
  const hasSourceTiming =
    Boolean(presentation.pptxSemantic) &&
    presentation.slides.some((slide) =>
      [slide, ...(slide.children || [])].some(
        (section) => section.hasSourceTiming || section.sourceTiming
      )
    )

  const slidesHtml = (presentation.slides || [])
    .map((sourceSlide, slideIndex) => {
      const slide = resolveSlideForRender(sourceSlide, presentation)
      const effectiveSlideId = effectiveSlideIdentity(slide, slideIndex)
      const bgAttrs = getBackgroundAttrs(slide.background)
      const slideIdxAttr =
        slideOverrideIdx && slideOverrideIdx.has(String(slideIndex))
          ? ` data-slide-idx="${slideIndex}"`
          : ''
      const autoAnimateAttr = slide.autoAnimate ? ' data-auto-animate' : ''
      const transitionAttrs = getSlideTransitionAttrs(slide)
      const slideNotes = includeSpeakerNotes ? getSlideNotes(slide) : ''
      const notes = slideNotes ? `<aside class="notes">${escapeHtml(slideNotes)}</aside>` : ''

      const elementsHtml = renderSlideElements(slide, {
        forPrint: false,
        semanticOutputMounts,
        pptxSemantic: presentation.pptxSemantic,
        hyperlinkPresentation: presentation,
        pptxFieldContext: slideFieldContext(
          slide,
          fieldSlideNumbers.get(`${slideIndex}:0`),
          fieldContext
        ),
        baseUrl: options.baseUrl,
        educationView,
        gameConfigs: gameConfigsBySlide.get(effectiveSlideId),
        slideBackground: getPresentChartBackground(slide, deckTokens, usesTokens),
        lang: activeLang,
        rtl,
      })

      // Page numbering: increment counter only for slides with showPageNumber !== false
      const slideHasPageNum = slide.showPageNumber !== false
      if (slideHasPageNum) pageCounter++
      const pageLabel =
        showPageNumbers && slideHasPageNum
          ? pageNumberFormat === 'c/t'
            ? `${pageCounter} / ${totalNumberedSlides}`
            : `${pageCounter}`
          : ''

      let footerHtml = ''
      if (footerMode === 'sequence' && sequenceSections.length > 0 && showFooter) {
        const activeIdx = slide.activeSection
        const seqSpans = sequenceSections
          .map((sec, i) => {
            const isActive = activeIdx === i
            const color = isActive ? footerColor || 'rgba(255,255,255,0.9)' : footerInactiveColor
            const weight = isActive ? 'font-weight:700;' : 'font-weight:400;'
            return `<span style="${escapeHtml(`color:${color};${weight}`)}">${escapeHtml(sec || `Section ${i + 1}`)}</span>`
          })
          .join('')
        const pageSpan = pageLabel
          ? `<span style="margin-left:12px;flex-shrink:0;">${pageLabel}</span>`
          : ''
        footerHtml = `      <div class="reveal-footer" style="position:absolute;bottom:6px;left:16px;right:16px;z-index:900;display:flex;justify-content:center;align-items:center;pointer-events:none;box-sizing:border-box;"><div style="display:flex;flex:1;justify-content:space-evenly;align-items:center;">${seqSpans}</div>${pageSpan}</div>`
      } else {
        const sectionLabel = showFooter && slide.section ? escapeHtml(slide.section) : ''
        footerHtml =
          sectionLabel || pageLabel
            ? `      <div class="reveal-footer" style="position:absolute;bottom:8px;left:16px;right:16px;z-index:900;display:flex;justify-content:space-between;align-items:center;pointer-events:none;box-sizing:border-box;"><span>${sectionLabel}</span><span>${pageLabel}</span></div>`
            : ''
      }
      const gridHtml = showPresentGrid
        ? `      <div style="position:absolute;inset:0;z-index:950;pointer-events:none;background-image:linear-gradient(to right,rgba(255,255,255,0.12) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,0.12) 1px,transparent 1px);background-size:${presentGridSize}px ${presentGridSize}px;"></div>`
        : ''

      const fxCanvas = getFxCanvasHtml(slide.background)
      const bgStyle = getSectionBackgroundStyle(slide.background, usesTokens)
      const sectionHtml = `    <section data-ns-effective-slide-id="${escapeHtml(effectiveSlideId)}"${autoAnimateAttr}${transitionAttrs}${bgAttrs}${slideIdxAttr} style="${escapeHtml(`padding:0;width:${resW}px;height:${resH}px;overflow:hidden;font-size:calc(16px * var(--font-zoom, 1));${getSlideTransitionStyle(slide)}${bgStyle}`)}">\n${fxCanvas}${elementsHtml}${htmlEmbedStepMarkers(slide)}\n${footerHtml}\n${gridHtml}\n      ${notes}\n    </section>`

      // Vertical slides support: if slide has children, wrap in a vertical section stack
      if (slide.children && slide.children.length > 0) {
        const childSections = slide.children
          .map((sourceChild, childIndex) => {
            const child = resolveSlideForRender(sourceChild, presentation)
            const childSlideId = effectiveSlideIdentity(child, slideIndex, childIndex + 1)
            const childBg = getBackgroundAttrs(child.background)
            const childKey = `${slideIndex}.${childIndex}`
            const childIdxAttr =
              slideOverrideIdx && slideOverrideIdx.has(childKey)
                ? ` data-slide-idx="${childKey}"`
                : ''
            const childFxCanvas = getFxCanvasHtml(child.background)
            const childAutoAnimate = child.autoAnimate ? ' data-auto-animate' : ''
            const childTransitionAttrs = getSlideTransitionAttrs(child)
            const childNotesText = includeSpeakerNotes ? getSlideNotes(child) : ''
            const childNotes = childNotesText
              ? `<aside class="notes">${escapeHtml(childNotesText)}</aside>`
              : ''
            const childElements = renderSlideElements(child, {
              forPrint: false,
              semanticOutputMounts,
              pptxSemantic: presentation.pptxSemantic,
              hyperlinkPresentation: presentation,
              pptxFieldContext: slideFieldContext(
                child,
                fieldSlideNumbers.get(`${slideIndex}:${childIndex + 1}`),
                fieldContext
              ),
              baseUrl: options.baseUrl,
              educationView,
              gameConfigs: gameConfigsBySlide.get(childSlideId),
              slideBackground: getPresentChartBackground(child, deckTokens, usesTokens),
              lang: activeLang,
              rtl,
            })
            const childBgStyle = getSectionBackgroundStyle(child.background, usesTokens)
            return `    <section data-ns-effective-slide-id="${escapeHtml(childSlideId)}"${childAutoAnimate}${childTransitionAttrs}${childBg}${childIdxAttr} style="${escapeHtml(`padding:0;width:${resW}px;height:${resH}px;overflow:hidden;font-size:calc(16px * var(--font-zoom, 1));${getSlideTransitionStyle(child)}${childBgStyle}`)}">\n${childFxCanvas}${childElements}${htmlEmbedStepMarkers(child)}\n      ${childNotes}\n    </section>`
          })
          .join('\n')
        return `  <section>\n${sectionHtml}\n${childSections}\n  </section>`
      }

      return sectionHtml
    })
    .join('\n')

  return boundSemanticOutputHTML(
    `<!doctype html>
<html lang="${escapeHtml(activeLang)}" data-ns-education-view="${educationView}" data-ns-presentation-id="${escapeHtml(presentation.id || '')}" data-ns-content-revision="${escapeHtml(presentation.updatedAt || '')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <meta name="navslides-reveal-version" content="${REVEAL_RUNTIME_VERSION}">
  <title>${escapeHtml(presentation.title || 'Presentation')}</title>
  <link rel="stylesheet" href="${REVEAL_ASSET_PATHS.resetCss}">
  <link rel="stylesheet" href="${REVEAL_ASSET_PATHS.revealCss}">
  <link rel="stylesheet" href="${revealThemePath(presentation.theme || 'black')}">
  <link rel="stylesheet" href="/vendor/highlight.js/styles/${escapeHtml(codeTheme)}.min.css">
  <link rel="stylesheet" href="/vendor/katex/dist/katex.min.css">
  <link rel="stylesheet" href="/reveal-overrides.css">
${hasEducationRuntime ? `  <link rel="stylesheet" href="${EDUCATION_ASSET_PATHS.runtimeCss}">` : ''}

  <style>${safeStyleText(`
    html, body { margin: 0; padding: 0; overflow: hidden; width: 100%; height: 100%; background: #000; }
${nativeAspectBackgroundCss}
    /* Reset reveal.js section padding/alignment so absolute positions match the 960x540 editor canvas exactly */
    .reveal .slides section { padding: 0 !important; text-align: left !important; line-height: normal !important; overflow: hidden; }
${transitionMetadataCss}    /* Neutralise theme typography overrides so presentation matches editor exactly */
    /* font-family only on section (inherited) so KaTeX's explicit rules take precedence */
    .reveal .slides section { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .reveal .slides section *${presentation.pptxSemantic ? ':not([data-pptx-semantic-mount], [data-pptx-semantic-mount] *)' : ''} { text-transform: none !important; letter-spacing: normal !important; }
    /* Explicit heading sizes ΓÇö override theme so present mode matches editor exactly */
    .reveal .slides section h1 { font-size: 2.5em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .reveal .slides section h2 { font-size: 1.6em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .reveal .slides section h3 { font-size: 1.3em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .reveal .slides section h4 { font-size: 1em;   font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .reveal .slides section p  { margin: 0 0 6px; line-height: 1.5; }
    .reveal .slides section ul,
    .reveal .slides section ol { padding-left: 24px; margin: 0 0 6px; }
    .reveal .slides section li { margin-bottom: 3px; line-height: 1.5; }
    .reveal .slides section a  { text-decoration: underline; }
    /* Neutralize Reveal image decoration; native games own their media bounds. */
    .reveal .slides section img { margin: 0 !important; border: none !important; background: none !important; box-shadow: none !important; }
    .reveal .slides section img:not([data-ns-game] img) { max-width: none !important; max-height: none !important; }
${rtl ? `${buildRtlContentCss('.reveal .slides section')}\n` : ''}    /* Footer ΓÇö explicit CSS rule with high specificity so reveal.js theme cannot override */
    .reveal .slides section .reveal-footer,
    .reveal .slides section .reveal-footer * { font-family: ${footerFontFamily} !important; font-size: ${footerFontSize}px !important; color: ${footerColor} !important; }
${
  hasActions
    ? `    .reveal .slides .ns-element-action { outline: none; }
    .reveal .slides .ns-element-action:focus-visible { outline: 3px solid #60a5fa; outline-offset: -3px; }
    #ns-action-feedback { position:fixed;left:50%;bottom:20px;z-index:2000;transform:translateX(-50%);padding:8px 12px;border-radius:4px;background:rgba(0,0,0,.82);color:#fff;font:14px/1.2 sans-serif; }
    #ns-action-feedback:empty { display:none; }
`
    : ''
}`)}  </style>
${tokenInfo ? `${tokenInfo.styleBlock}\n` : ''}  ${getPresenterToolsHead(presenterTools)}${presentation.customCSS ? `\n  <style>\n${safeStyleText(presentation.customCSS)}\n  </style>` : ''}
</head>
<body>
  <div class="reveal">
    <div class="slides">
${slidesHtml}
    </div>
  </div>
  <script type="application/json" data-ns-interaction-variables>${runtimeMetadata.variablesJson}</script>
  ${getPresenterToolsBody(presenterTools)}${languageSwitcherHtml ? `\n  ${languageSwitcherHtml}` : ''}
${hasActions ? '  <div id="ns-action-feedback" role="status" aria-live="polite"></div>\n' : ''}  <script data-navslides-runtime="local">${ADDRESS_GUARD_SCRIPT}</script>
  <script src="${REVEAL_ASSET_PATHS.revealJs}"></script>
  <script src="${REVEAL_ASSET_PATHS.notesJs}"></script>
  <script src="${REVEAL_ASSET_PATHS.highlightJs}"></script>
  <script src="/vendor/katex/dist/katex.min.js"></script>
  ${getPresenterToolsScripts(presenterTools)}
${hasEducationRuntime ? `  <script src="${EDUCATION_ASSET_PATHS.runtimeJs}"></script>` : ''}
${semanticOutputBootstrap(presentation.pptxSemantic, options.semanticOutputResources, semanticOutputMounts, presentation.slides)}
  <script data-navslides-runtime="local">
    var setupNativeTabs = ${attachNativeTabLayout.toString()};
    var disposeNativeTabs = setupNativeTabs(document);
    Reveal.on('ready', function() { disposeNativeTabs(); disposeNativeTabs = setupNativeTabs(document); });
    Reveal.on('slidechanged', function() { disposeNativeTabs(); disposeNativeTabs = setupNativeTabs(document); });
    window.addEventListener('pagehide', function() { disposeNativeTabs(); }, { once: true });
${
  hasMediaElements
    ? `    var disposeMedia = (${attachMediaPlaybackRoot.toString()})(document.querySelector('.reveal .slides'), ${attachMediaPlayback.toString()});
    window.addEventListener('pagehide', disposeMedia, { once: true });
`
    : ''
}
${
  hasSourceTiming
    ? `    var disposeSourceTiming = (${attachSourceTimingPlayback.toString()})(document.querySelector('.reveal .slides'), Reveal);
    window.addEventListener('pagehide', disposeSourceTiming, { once: true });
`
    : ''
}
    var params = new URLSearchParams(window.location.search);
    var revealConfig = {
      hash: window.location.protocol !== 'about:',
      width: ${resW},
      height: ${resH},
      margin: 0,
      minScale: 0,
      maxScale: 10,
      center: false,
      transition: '${presentationTransition}',${transitionSpeedConfig}
      keyboardCondition: function(event) {
        var interactive = 'summary,video,audio';
        return !(event.target && event.target.closest && event.target.closest(interactive)) &&
          !(document.activeElement && document.activeElement.closest(interactive));
      },
      plugins: [ RevealNotes, RevealHighlight${getPresenterToolsPlugins(presenterTools)} ]${getPresenterToolsConfig(presenterTools) ? ',\n' + getPresenterToolsConfig(presenterTools) : ''}
    };
    revealConfig.plugins.push(${SCROLL_VIEW_FIX_PLUGIN});
    ${Number.isFinite(Number(presentation.autoSlide)) && Number(presentation.autoSlide) > 0 ? `revealConfig.autoSlide = ${Number(presentation.autoSlide)};` : ''}
    ${Number(presentation.autoSlide) > 0 && presentation.autoSlideLoop ? `revealConfig.loop = true;` : ''}
    ${Number(presentation.autoSlide) > 0 && presentation.kioskMode ? `revealConfig.autoSlideStoppable = false;` : ''}
    ${['default', 'linear', 'grid'].includes(presentation.navigationMode) ? `revealConfig.navigationMode = '${presentation.navigationMode}';` : ''}
    if (params.get('scroll') === 'true') { revealConfig.view = 'scroll'; revealConfig.scrollProgress = true; }
    Reveal.on('ready', function() {
      document.querySelectorAll('span[data-math-latex]').forEach(function(el) {
        try {
          katex.render(el.getAttribute('data-math-latex'), el, {
            displayMode: el.getAttribute('data-math-display') === 'true',
            throwOnError: false
          });
        } catch(e) {}
      });
${options.portable ? '' : buildLivePresenterRuntime({ presentationId: presentation.id, hasGames: hasGameElements })}${hasActions ? buildActionRuntimeScript(resolvedPresentation) : ''}
    });
${hasHtmlElements ? `    ${HTML_EMBED_DECK_SCRIPT}\n` : ''}    ${
      presentation.pptxSemantic
        ? `window.__navslidesSemanticOutput.ready.then(function() {
      return Reveal.initialize(revealConfig);
    }).catch(function(error) { console.error('Canonical output unavailable', error); });`
        : 'Reveal.initialize(revealConfig);'
    }
  </script>${getPresenterToolsInlineJS(presenterTools)}${fxRuntimeScript ? `\n${fxRuntimeScript}` : ''}
</body>
</html>`,
    presentation.pptxSemantic
  )
}

const CSS_URL_UNSAFE = /['"()\\\s]/

function getBackgroundAttrs(bg) {
  if (!bg) return ''
  // 'fx' backgrounds render via a per-slide <canvas> (injected separately), so
  // emit no reveal bg attr — the section stays transparent over the canvas.
  if (bg.type === 'fx') return ''
  if (bg.type === 'color' && bg.color) return ` data-background-color="${escapeHtml(bg.color)}"`
  const rawImageSrc = bg.type === 'image' ? bg.image || bg.src : ''
  const imageSrc = rawImageSrc ? sanitizeMediaSrc(rawImageSrc) : ''
  if (imageSrc)
    return ` data-background-image="${escapeHtml(absoluteSrc(imageSrc))}" data-background-size="${escapeHtml(bg.size || 'cover')}" data-background-position="${escapeHtml(bg.position || 'center')}"`
  const gradient = formatGradientCss(bg)
  if (gradient) return ` data-background-gradient="${escapeHtml(gradient)}"`
  return ''
}

/** True if any slide (or vertical child) uses an `'fx'` background with a known module. */
function presentationUsesFx(presentation) {
  const slides = presentation.slides || []
  for (const slide of slides) {
    const groups = [slide, ...(slide.children || [])]
    for (const s of groups) {
      const fx = s && s.background && s.background.type === 'fx' && s.background.fx
      if (fx && getFxModule(fx.name)) return true
    }
  }
  return false
}

/**
 * Build the absolutely-positioned <canvas> for an `'fx'` background. Sits at
 * z-index 0 behind slide elements; the runtime starts/stops its rAF loop.
 */
function getFxCanvasHtml(bg) {
  if (!bg || bg.type !== 'fx' || !bg.fx || !getFxModule(bg.fx.name)) return ''
  const params = escapeHtml(JSON.stringify(bg.fx.params || {}))
  return `<canvas data-fx-name="${escapeHtml(bg.fx.name)}" data-fx-params='${params}' style="position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;"></canvas>`
}

function downloadHTML(presentation) {
  const html = generateRevealHTML(presentation)
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${(presentation.title || 'presentation').replace(/[^a-z0-9]/gi, '_')}.html`
  a.click()
  URL.revokeObjectURL(url)
}

// ΓöÇΓöÇΓöÇ PDF export (print-ready HTML, one page per fragment state) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

function getBgPrintStyle(bg, deckTokens) {
  const tokenBg = deckTokens?.colors?.bg || '#1e1e2e'
  if (!bg || bg.type === 'none') return `background-color:${tokenBg};`
  if (bg.type === 'color') return `background-color:${bg.color || tokenBg};`
  if (bg.type === 'gradient') return `background:${formatGradientCss(bg) || tokenBg};`
  if (bg.type === 'fx') {
    // Canvas can't print — fall back to a solid color (author override, then the
    // theme bg token, then default).
    const fallback =
      (bg.fx && bg.fx.fallbackColor) ||
      (deckTokens && deckTokens.colors && deckTokens.colors.bg) ||
      '#1e1e2e'
    return `background-color:${fallback};`
  }
  const rawImageSrc = bg.type === 'image' ? bg.image || bg.src : ''
  const safeImageSrc = rawImageSrc ? sanitizeMediaSrc(rawImageSrc) : ''
  if (safeImageSrc && !CSS_URL_UNSAFE.test(safeImageSrc)) {
    const src = absoluteSrc(safeImageSrc)
    if (src && !CSS_URL_UNSAFE.test(src)) {
      return `background-image:url('${src}');background-size:${bg.size || 'cover'};background-position:${bg.position || 'center'};`
    }
  }
  return 'background-color:#1e1e2e;'
}

function generatePrintHTML(sourcePresentation, options = {}) {
  const { deck: presentation, activeLang, rtl } = prepareDeckForOutput(sourcePresentation, options)
  const semanticOutputMounts = []
  const fieldContext = { date: new Date(), ...options.pptxFieldContext }
  const autoPrint = options.autoPrint !== false
  const includePrintBar = options.includePrintBar !== false
  const fragmentMode = options.fragmentMode || 'expanded'
  const exportReadyDelayMs = Number(options.exportReadyDelayMs ?? (autoPrint ? 3000 : 300))
  const showFooter = presentation.showFooter || false
  const showPageNumbers = presentation.showPageNumbers || false
  const pageNumberFormat = presentation.pageNumberFormat || 'c/t'
  const codeTheme = safeCodeTheme(presentation.codeTheme)
  const footerFontSize = Number(presentation.footerFontSize) || 14
  const footerFontFamily =
    safeCssFontFamily(presentation.footerFontFamily) || '-apple-system,sans-serif'
  const footerColor = safeCssColor(presentation.footerColor, 'rgba(255,255,255,0.65)')
  const footerMode = presentation.footerMode || 'basic'
  const sequenceSections = presentation.sequenceSections || []
  const footerInactiveColor = safeCssColor(
    presentation.footerInactiveColor,
    'rgba(255,255,255,0.25)'
  )
  const resW = Number(presentation.resolution?.width) || 960
  const resH = Number(presentation.resolution?.height) || 540
  const printDeckTokens = mergeTokens(DEFAULT_TOKENS, presentation.designTokens)
  const printSlides = presentationSlideEntries(presentation)
  const totalNumberedPrintSlides = printSlides.filter(
    ({ slide }) => slide.showPageNumber !== false
  ).length
  const pages = []
  let printPageCounter = 0
  printSlides.forEach(({ slide: sourceSlide, slideNumber }) => {
    const slide = resolveSlideForRender(sourceSlide, presentation)
    if (fragmentMode === 'final') {
      pages.push({ slide, slideNumber, maxIdx: Infinity, countPageNumber: true })
    } else {
      // Expand each slide into one page per fragment step (initial + one per unique index)
      const fragIndices = [
        ...new Set(
          (slide.elements || [])
            .filter((el) => !(el.hidden || false))
            .filter((el) => el.fragment)
            .map((el) => el.fragmentIndex || 1)
        ),
      ].sort((a, b) => a - b)
      pages.push({ slide, slideNumber, maxIdx: -Infinity, countPageNumber: true }) // initial: no fragments
      fragIndices.forEach((idx) =>
        pages.push({ slide, slideNumber, maxIdx: idx, countPageNumber: false })
      )
    }
    collectDuelQuizAppendixSlides(slide).forEach((appendixEntry) =>
      pages.push({ slide, slideNumber, appendixEntry, countPageNumber: false })
    )
  })
  const totalPages = pages.length

  const pagesHtml = pages
    // eslint-disable-next-line unused-imports/no-unused-vars
    .map(({ slide, slideNumber, maxIdx, countPageNumber, appendixEntry }, pageIndex) => {
      const slidePrintTokens = mergeTokens(printDeckTokens, slide?.designTokens)
      const bgStyle = getBgPrintStyle(slide.background, slidePrintTokens)

      if (appendixEntry) {
        return renderDuelQuizAppendixPrintPage(appendixEntry, {
          bgStyle,
          teacherReveal: options.teacherReveal === true,
          escapeHtml,
        })
      }

      const elementsHtml = renderSlideElements(slide, {
        forPrint: true,
        semanticOutputMounts,
        pptxSemantic: presentation.pptxSemantic,
        pptxFieldContext: slideFieldContext(slide, slideNumber, fieldContext),
        baseUrl: options.baseUrl,
        maxFragIdx: maxIdx,
        exportElementIds: options.exportElementIds,
        teacherReveal: options.teacherReveal === true,
        designTokens: slidePrintTokens,
        slideBackground: getPrintChartBackground(slide, printDeckTokens),
        lang: activeLang,
        rtl,
      })

      // Per-slide page numbering
      const slideHasPageNum = slide.showPageNumber !== false
      if (slideHasPageNum && countPageNumber) printPageCounter++
      const pageLabel =
        showPageNumbers && slideHasPageNum
          ? pageNumberFormat === 'c/t'
            ? `${printPageCounter} / ${totalNumberedPrintSlides}`
            : `${printPageCounter}`
          : ''

      let footerHtml = ''
      if (footerMode === 'sequence' && sequenceSections.length > 0 && showFooter) {
        const activeIdx = slide.activeSection
        const seqSpans = sequenceSections
          .map((sec, i) => {
            const isActive = activeIdx === i
            const color = isActive ? footerColor : footerInactiveColor
            const weight = isActive ? 'font-weight:700;' : 'font-weight:400;'
            return `<span style="${escapeHtml(`color:${color};${weight}`)}">${escapeHtml(sec || `Section ${i + 1}`)}</span>`
          })
          .join('')
        const pageSpan = pageLabel
          ? `<span style="margin-left:12px;flex-shrink:0;">${pageLabel}</span>`
          : ''
        footerHtml = `<div style="${escapeHtml(`position:absolute;bottom:6px;left:16px;right:16px;z-index:900;display:flex;justify-content:center;align-items:center;font-size:calc(${footerFontSize}px * var(--font-zoom, 1));font-family:${footerFontFamily};pointer-events:none;box-sizing:border-box;`)}"><div style="display:flex;flex:1;justify-content:space-evenly;align-items:center;">${seqSpans}</div>${pageSpan}</div>`
      } else {
        const sectionLabel = showFooter && slide.section ? escapeHtml(slide.section) : ''
        footerHtml =
          sectionLabel || pageLabel
            ? `<div style="${escapeHtml(`position:absolute;bottom:8px;left:16px;right:16px;z-index:900;display:flex;justify-content:space-between;align-items:center;font-size:calc(${footerFontSize}px * var(--font-zoom, 1));color:${footerColor};font-family:${footerFontFamily};pointer-events:none;box-sizing:border-box;`)}"><span>${sectionLabel}</span><span>${pageLabel}</span></div>`
            : ''
      }

      return `<div class="slide-page" style="${escapeHtml(`${bgStyle}font-size:calc(16px * var(--font-zoom, 1));`)}">\n${elementsHtml}\n${footerHtml}\n</div>`
    })
    .join('\n')

  const title = escapeHtml(presentation.title || 'Presentation')
  // Determine base URL for resolving relative asset paths (images, vendor, etc.)
  // When PDF HTML is opened via blob: URL, relative paths like /uploads/... won't resolve
  const baseUrl =
    options.baseUrl ||
    (typeof window !== 'undefined' && window.location && window.location.origin !== 'null'
      ? window.location.origin
      : '')
  const printBarHtml = includePrintBar
    ? `  <div id="print-bar">
    <div>
      <strong>${title}</strong>
      <span class="hint"> &nbsp;┬╖&nbsp; ${totalPages} page${totalPages !== 1 ? 's' : ''} (${fragmentMode === 'final' ? 'final fragment state' : 'fragments expanded'})
        &nbsp;┬╖&nbsp; enable <em>Background graphics</em> in print settings</span>
    </div>
    <button${presentation.pptxSemantic ? ' disabled' : ''} onclick="window.print()">Print / Save as PDF</button>
  </div>`
    : ''

  return boundSemanticOutputHTML(
    `<!doctype html>
<html lang="${escapeHtml(activeLang)}">
<head>
  <meta charset="utf-8">
  <meta name="navslides-reveal-version" content="${REVEAL_RUNTIME_VERSION}">
  <title>${title} — PDF</title>${baseUrl ? `\n  <base href="${escapeHtml(baseUrl)}/">` : ''}
  <link rel="stylesheet" href="/vendor/katex/dist/katex.min.css">
  <link rel="stylesheet" href="/vendor/highlight.js/styles/${escapeHtml(codeTheme)}.min.css">
  <style>${safeStyleText(`
    @page { size: ${resW}px ${resH}px; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    html { width: 100%; height: auto; overflow: visible !important; background: #000; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    body { width: 100%; height: auto; overflow: visible !important; background: #000; margin: 0; padding-top: ${includePrintBar ? 48 : 0}px; print-color-adjust: exact; -webkit-print-color-adjust: exact; display: block; }
    .slide-page {
      width: ${resW}px; height: ${resH}px; position: relative; overflow: hidden;
      margin: 0 auto;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      break-after: page; page-break-after: always;
      print-color-adjust: exact; -webkit-print-color-adjust: exact;
    }
    .slide-page:last-child { break-after: avoid; page-break-after: avoid; }
    .slide-page h1 { font-size: 2.5em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .slide-page h2 { font-size: 1.6em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .slide-page h3 { font-size: 1.3em; font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .slide-page h4 { font-size: 1em;   font-weight: bold; line-height: 1.2; margin: 0 0 6px; }
    .slide-page p  { margin: 0 0 6px; line-height: 1.5; }
    .slide-page ul, .slide-page ol { padding-left: 24px; margin: 0 0 6px; }
    .slide-page li { margin-bottom: 3px; line-height: 1.5; }
    .slide-page a  { text-decoration: underline; }
    .slide-page [data-ns-markdown] pre { white-space: pre; overflow: auto; background: rgba(0,0,0,0.3); padding: 10px 14px; border-radius: 6px; font-size: 13px; }
    .slide-page [data-ns-markdown] code { font-family: 'Fira Code', monospace; }
    .slide-page img { margin: 0 !important; border: none !important; background: none !important; box-shadow: none !important; max-width: none !important; max-height: none !important; }
${rtl ? `${buildRtlContentCss('.slide-page')}\n` : ''}    #print-bar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 9999;
      background: rgba(15,15,23,0.96); color: white; padding: 10px 20px;
      display: flex; align-items: center; justify-content: space-between;
      font-family: -apple-system, sans-serif; font-size: 13px;
      backdrop-filter: blur(8px); border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    #print-bar button { padding: 7px 18px; background: #6366f1; color: white; border: none; border-radius: 6px; font-size: 13px; cursor: pointer; font-weight: 500; }
    #print-bar button:hover { background: #5254cc; }
    #print-bar .hint { color: rgba(255,255,255,0.5); font-size: 12px; }
    @media print { #print-bar { display: none; } body { margin-top: 0; padding-top: 0; } }
`)}  </style>${presentation.customCSS ? `\n  <style>\n${safeStyleText(presentation.customCSS)}\n  </style>` : ''}
</head>
<body>
${printBarHtml}
${pagesHtml}
  <script src="/vendor/katex/dist/katex.min.js"></script>
  <script src="${REVEAL_ASSET_PATHS.highlightJs}"></script>
  <script data-navslides-runtime="local">
    var disposeNativeTabs = (${attachNativeTabLayout.toString()})(document);
    window.addEventListener('pagehide', disposeNativeTabs, { once: true });
  </script>
  <script src="/vendor/chart.js/dist/chart.umd.js"></script>
  <script src="/vendor/qrcode/qrcode.min.js"></script>
${semanticOutputBootstrap(presentation.pptxSemantic, options.semanticOutputResources, semanticOutputMounts)}
  <script data-navslides-runtime="local">
    window.__navslidesExportReady = false;
    ${presentation.pptxSemantic ? `var completeSemanticPrint = (${installSemanticPrintReadiness.toString()})(window, ${JSON.stringify(autoPrint)});` : ''}
    window.addEventListener('load', function() {
      var iframePromises = [];
      // Highlight code blocks
      var printHighlighter = RevealHighlight().hljs;
      document.querySelectorAll('pre:not([data-code-walkthrough]) code').forEach(function(el) {
        printHighlighter.highlightElement(el);
      });
      // Render KaTeX math
      document.querySelectorAll('span[data-math-latex]').forEach(function(el) {
        try { katex.render(el.getAttribute('data-math-latex'), el, { throwOnError: false, displayMode: el.getAttribute('data-math-display') === 'true' }); } catch(e) {}
      });
      // Render Chart.js charts
      document.querySelectorAll('canvas[data-chart-config]').forEach(function(el) {
        try {
          var config = JSON.parse(el.getAttribute('data-chart-config'));
          config.options = config.options || {};
          config.options.animation = false;
          new Chart(el, config);
        } catch(e) { console.error('Chart render error:', e); }
      });
      // Render QR codes
      document.querySelectorAll('canvas[data-qr-config]').forEach(function(el) {
        try {
          var cfg = JSON.parse(el.getAttribute('data-qr-config'));
          QRCode.toCanvas(el, cfg.data, {
            color: { dark: cfg.fg, light: cfg.bg },
            errorCorrectionLevel: cfg.err || 'M',
            margin: 1,
            width: Math.min(el.parentElement.offsetWidth, el.parentElement.offsetHeight, 500)
          });
        } catch(e) { console.error('QR render error:', e); }
      });
      // Initialize data-pdf-iframes via Blob URLs to prevent print layout merging
      document.querySelectorAll('iframe[data-pdf-iframe]').forEach(function(el) {
        try {
          var html = decodeURIComponent(el.getAttribute('data-pdf-iframe'));
          var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
          iframePromises.push(new Promise(function(resolve) {
            var done = false;
            var finish = function() { if (!done) { done = true; resolve(); } };
            el.addEventListener('load', function() { setTimeout(finish, 120); }, { once: true });
            setTimeout(finish, 3500);
          }));
          el.src = URL.createObjectURL(blob);
        } catch(e) { console.error('Iframe PDF init error:', e); }
      });
      ${
        presentation.pptxSemantic
          ? `completeSemanticPrint(Promise.all(iframePromises.concat([
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()
      ])));`
          : `Promise.all(iframePromises.concat([
        document.fonts && document.fonts.ready ? document.fonts.ready.catch(function(){}) : Promise.resolve()
      ])).then(function() {
        setTimeout(function() {
          window.__navslidesExportReady = true;
          if (${JSON.stringify(autoPrint)}) window.print();
        }, ${Math.max(0, exportReadyDelayMs)});
      });`
      }
    });
  </script>
</body>
</html>`,
    presentation.pptxSemantic
  )
}

function exportPDF(presentation, options = {}) {
  const html = generatePrintHTML(presentation, {
    teacherReveal: options.teacherReveal === true,
    ...(options.lang ? { lang: options.lang } : {}),
    ...(options.keepSourceNotes ? { keepSourceNotes: true } : {}),
  })
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 120000)
}

function presentInWindow(presentation, { startAt, lang } = {}) {
  const hash = startAt ? `#/${startAt.h}/${startAt.v}` : ''
  const targetLang = resolvePresentLang(lang)
  if (presentation && presentation.id) {
    // Use server endpoint so vendor assets (reveal.js, katex, etc.) resolve correctly
    const query = targetLang ? `?lang=${encodeURIComponent(targetLang)}` : ''
    window.open(`/api/presentations/${presentation.id}/present${query}${hash}`, '_blank')
  } else {
    // Fallback for cases without an ID (e.g. template preview)
    const html = targetLang
      ? generateRevealHTML(presentation, { lang: targetLang })
      : generateRevealHTML(presentation)
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    window.open(`${url}${hash}`, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 120000)
  }
}

module.exports = {
  generateRevealHTML,
  generatePrintHTML,
  downloadHTML,
  exportPDF,
  presentInWindow,
  getBackgroundAttrs,
  escapeHtml,
  htmlEmbedStepMarkers,
}
