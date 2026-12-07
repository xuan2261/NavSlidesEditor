import shared from 'revealjs-shared'
import { AgentError } from './contracts.mjs'
import { isCjkCode, stripHtml, estimateElementTextHeight } from './text-wrap-estimator.mjs'

const TEXT_TYPES = new Set([
  'text',
  'markdown',
  'shape',
  'table',
  'code',
  'callout',
  'latex',
  'timeline',
])

function countWords(text) {
  let cjkChars = 0
  let nonCjk = ''
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)
    const ch = String.fromCodePoint(cp)
    i += cp > 0xffff ? 2 : 1
    if (isCjkCode(cp)) {
      cjkChars += 1
      nonCjk += ' '
    } else nonCjk += ch
  }
  const latinWords = nonCjk.trim() ? nonCjk.trim().split(/\s+/).filter(Boolean).length : 0
  return { words: latinWords + Math.round(cjkChars * 0.7), latinWords, cjkChars }
}

const elementPlainText = (el) => {
  if (el.type === 'text') return stripHtml(el.content)
  if (el.type === 'markdown') return String(el.content || '')
  if (el.type === 'shape') return el.textHtml ? stripHtml(el.textHtml) : String(el.text || '')
  if (el.type === 'table' && Array.isArray(el.data)) {
    return el.data
      .flatMap((r) => (Array.isArray(r) ? r : []))
      .map((c) => (typeof c === 'string' ? c : shared.tableCellText(c)))
      .join(' ')
  }
  return ''
}

const isBackdropFor = (a, b) =>
  a.type === 'shape' &&
  !elementPlainText(a).trim() &&
  (a.zIndex ?? 1) <= (b.zIndex ?? 1) &&
  Number(a.x) <= Number(b.x) &&
  Number(a.y) <= Number(b.y) &&
  Number(a.x) + Number(a.width) >= Number(b.x) + Number(b.width) &&
  Number(a.y) + Number(a.height) >= Number(b.y) + Number(b.height)

function checkSlide(slide, slideNumber, resW, resH, lang, includeBaseChecks, issues) {
  const slideId = slide.id || `slide-${slideNumber}`
  const visible = (slide.elements || []).filter((el) => el && !el.hidden)
  let slideText = ''
  for (const el of visible) {
    const x = Number(el.x),
      y = Number(el.y),
      w = Number(el.width),
      h = Number(el.height)
    const fullCanvasDrawing =
      el.type === 'drawing' && x === 0 && y === 0 && w === resW && h === resH
    if (
      !fullCanvasDrawing &&
      [x, y, w, h].every(Number.isFinite) &&
      (x < -1 || y < -1 || x + w > resW + 1 || y + h > resH + 1)
    ) {
      issues.push({
        type: 'bounds_overflow',
        severity: 'error',
        lang,
        slideId,
        slideNumber,
        elementId: el.id,
        message: `Element overflows ${resW}x${resH} slide bounds (x=${x}, y=${y}, w=${w}, h=${h}).`,
      })
    }
    if (TEXT_TYPES.has(el.type) && (el.type !== 'shape' || elementPlainText(el).trim())) {
      const minPx = el.type === 'timeline' ? 10 : 12
      const sizes = [
        Number(el.fontSize),
        ...[
          ...String(el.content || el.textHtml || '').matchAll(
            /font-size:\s*(\d+(?:\.\d+)?)\s*px/gi
          ),
        ].map((m) => Number(m[1])),
      ].filter((n) => Number.isFinite(n) && n > 0)
      const smallest = sizes.length ? Math.min(...sizes) : null
      if (smallest !== null && smallest < minPx) {
        issues.push({
          type: 'small_font',
          severity: 'warning',
          lang,
          slideId,
          slideNumber,
          elementId: el.id,
          fontSize: smallest,
          message: `Font size ${smallest}px is below recommended ${minPx}px minimum.`,
        })
      }
    }
    if (['text', 'markdown', 'shape'].includes(el.type) && Number.isFinite(h) && h > 0) {
      const estimatedHeight = estimateElementTextHeight(el)
      if (estimatedHeight > h + 2) {
        issues.push({
          type: 'text_overflow',
          severity: 'error',
          lang,
          slideId,
          slideNumber,
          elementId: el.id,
          estimatedHeight,
          boxHeight: h,
          overflowPx: estimatedHeight - h,
          message: `Estimated wrapped text height (${estimatedHeight}px) exceeds box height (${h}px).`,
        })
      }
    }
    if (
      includeBaseChecks &&
      el.type === 'image' &&
      shared.getMediaAccessibilityFindings(el).length
    ) {
      issues.push({
        type: 'missing_alt',
        severity: 'warning',
        lang,
        slideId,
        slideNumber,
        elementId: el.id,
        message: 'Image is missing alt text and is not marked decorative.',
      })
    }
    slideText += ' ' + elementPlainText(el)
  }
  const isFullBackdrop = (el) =>
    el.type === 'shape' &&
    !elementPlainText(el).trim() &&
    Number(el.width) >= resW * 0.9 &&
    Number(el.height) >= resH * 0.9 &&
    (el.zIndex ?? 1) <= 1
  const boxes = visible.filter(
    (el) =>
      !['drawing', 'line'].includes(el.type) &&
      !isFullBackdrop(el) &&
      [el.x, el.y, el.width, el.height].every((v) => Number.isFinite(Number(v)))
  )
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i],
        b = boxes[j]
      if (isBackdropFor(a, b) || isBackdropFor(b, a)) continue
      const ox =
        Math.min(Number(a.x) + Number(a.width), Number(b.x) + Number(b.width)) -
        Math.max(Number(a.x), Number(b.x))
      const oy =
        Math.min(Number(a.y) + Number(a.height), Number(b.y) + Number(b.height)) -
        Math.max(Number(a.y), Number(b.y))
      if (ox > 4 && oy > 4) {
        issues.push({
          type: 'element_overlap',
          severity: 'warning',
          lang,
          slideId,
          slideNumber,
          elementId: a.id,
          otherElementId: b.id,
          overlapArea: Math.round(ox * oy),
          message: `Elements ${a.id || '?'} and ${b.id || '?'} overlap (${Math.round(ox)}x${Math.round(oy)}px).`,
        })
      }
    }
  }
  const wc = countWords(slideText)
  if (wc.words > 80) {
    issues.push({
      type: 'excessive_words',
      severity: 'warning',
      lang,
      slideId,
      slideNumber,
      wordCount: wc.words,
      latinWords: wc.latinWords,
      cjkChars: wc.cjkChars,
      message: `Slide has ${wc.words} effective words (recommended <= 80).`,
    })
  }
  if (includeBaseChecks && !shared.getSlideNotes(slide).trim()) {
    issues.push({
      type: 'missing_notes',
      severity: 'warning',
      lang,
      slideId,
      slideNumber,
      message: 'Slide is missing speaker notes.',
    })
  }
}

function walkSlides(slides, fn, prefix = '') {
  let count = 0
  ;(slides || []).forEach((slide, i) => {
    if (!slide || typeof slide !== 'object') return
    const num = prefix ? `${prefix}.${i + 1}` : String(i + 1)
    count += 1
    fn(slide, num)
    count += walkSlides(slide.children, fn, num)
  })
  return count
}

export function inspectDeck(deck, { lang } = {}) {
  if (!deck || typeof deck !== 'object' || !Array.isArray(deck.slides)) {
    throw new AgentError(
      'INVALID_INPUT',
      'Deck must be an object with a slides array.',
      'Pass presentationId or a valid deck JSON object.'
    )
  }
  const baseLang = shared.cleanLang(deck.lang) || 'en'
  const targetLangs = shared.deckLanguages(deck)
  let checkedLanguages = [baseLang, ...targetLangs]
  if (lang !== undefined) {
    const code = shared.cleanLang(lang)
    if (!code)
      throw new AgentError(
        'INVALID_LANG',
        `Invalid language tag "${lang}".`,
        'Use a valid BCP-47 tag such as en, vi, ja, or pt-BR.'
      )
    if (code !== baseLang && !targetLangs.includes(code)) {
      throw new AgentError(
        'LANGUAGE_NOT_FOUND',
        `Language "${code}" is not configured on this deck.`,
        'Use list_languages to inspect available deck languages.'
      )
    }
    checkedLanguages = [code]
  }
  const resW = Number(deck.resolution?.width) || 960
  const resH = Number(deck.resolution?.height) || 540
  const issues = []
  const translationStatus = {}
  let slideCount = 0
  for (const code of checkedLanguages) {
    const isBase = code === baseLang
    const view = isBase ? deck : shared.localizeDeck(deck, code)
    const count = walkSlides(view.slides, (s, num) =>
      checkSlide(s, num, resW, resH, code, isBase || checkedLanguages.length === 1, issues)
    )
    if (isBase || slideCount === 0) slideCount = count
    if (!isBase) {
      translationStatus[code] = shared.translationStatus(deck, code)
      for (const seg of shared.translationSegments(deck, code)) {
        if (seg.status === 'missing' || seg.status === 'stale') {
          issues.push({
            type: `${seg.status}_translation`,
            severity: 'warning',
            lang: code,
            slideId: seg.slideId,
            elementId: seg.elementId,
            scope: seg.scope,
            pathKey: seg.pathKey,
            message: `Translation (${code}) is ${seg.status} for ${seg.scope} field "${seg.pathKey}".`,
          })
        }
      }
    }
  }
  const byType = {},
    byLanguage = {}
  let errorCount = 0,
    warningCount = 0
  for (const issue of issues) {
    byType[issue.type] = (byType[issue.type] || 0) + 1
    byLanguage[issue.lang] = (byLanguage[issue.lang] || 0) + 1
    if (issue.severity === 'error') errorCount += 1
    else warningCount += 1
  }
  return {
    presentationId: deck.id ?? null,
    title: deck.title || '',
    baseLang,
    languages: targetLangs,
    checkedLanguages,
    slideCount,
    clean: issues.length === 0,
    summary: {
      issueCount: issues.length,
      errorCount,
      warningCount,
      byType,
      byLanguage,
      translationStatus,
    },
    issues,
  }
}
