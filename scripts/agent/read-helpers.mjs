import shared from 'revealjs-shared'
import { AgentError } from './contracts.mjs'

export const RAW_SOURCE_FIELDS = [
  'content',
  'source',
  'mermaidSource',
  'latex',
  'code',
  'script',
  'textHtml',
  'neuralNetConfig',
  'embedKind',
  'language',
  'steps',
  'stepStart',
  'chartData',
  'chartOptions',
]

export const strip = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function findSlideTarget(slides, slideId, parentSlideId = null) {
  for (let index = 0; index < (slides || []).length; index += 1) {
    const slide = slides[index]
    if (slide?.id === slideId) {
      return { slide, number: index + 1, parentSlideId }
    }
    if (Array.isArray(slide?.children) && slide.children.length > 0) {
      const nested = findSlideTarget(slide.children, slideId, slide.id ?? parentSlideId)
      if (nested) return nested
    }
  }
  return null
}

function summarizeElement(e, includeSources) {
  const base = {
    id: e.id,
    type: e.type,
    x: e.x,
    y: e.y,
    width: e.width,
    height: e.height,
    text: strip(e.content || e.text).slice(0, 160),
  }
  if (!includeSources) return base
  const rawFields = {}
  for (const field of RAW_SOURCE_FIELDS) {
    if (e[field] !== undefined) rawFields[field] = e[field]
  }
  return {
    ...base,
    ...(typeof e.text === 'string' ? { text: e.text } : {}),
    ...rawFields,
  }
}

function summarizeSlide(
  slide,
  number,
  includeSources = false,
  parentSlideId = null,
  includeChildren = false
) {
  const out = {
    id: slide.id,
    number,
    title: strip(slide.elements?.find((e) => e.type === 'text')?.content).slice(0, 120),
    childCount: slide.children?.length || 0,
    ...(parentSlideId ? { parentSlideId } : {}),
    elements: (slide.elements || []).map((e) => summarizeElement(e, includeSources)),
  }
  if (includeChildren && Array.isArray(slide.children) && slide.children.length > 0) {
    out.children = slide.children.map((child, idx) =>
      summarizeSlide(child, idx + 1, includeSources, slide.id, true)
    )
  }
  return out
}

export function summarize(presentation, api, options = {}) {
  const { slideTarget = null, includeSources = false } = options
  const slides = presentation.slides || []
  const lang = shared.cleanLang(presentation.lang) || 'en'
  const languages = shared.deckLanguages(presentation)
  const shareLang = shared.cleanLang(presentation.shareLang) || null
  const translationStatus = languages.length
    ? Object.fromEntries(
        languages.map((code) => [code, shared.translationStatus(presentation, code)])
      )
    : undefined
  const summarizedSlides = slideTarget
    ? [
        summarizeSlide(
          slideTarget.slide,
          slideTarget.number,
          Boolean(includeSources),
          slideTarget.parentSlideId
        ),
      ]
    : slides.map((s, index) =>
        summarizeSlide(s, index + 1, Boolean(includeSources), null, Boolean(includeSources))
      )
  return {
    id: presentation.id,
    title: presentation.title,
    theme: presentation.theme,
    transition: presentation.transition,
    lang,
    languages,
    ...(shareLang ? { shareLang } : {}),
    ...(translationStatus ? { translationStatus } : {}),
    slideCount: slides.length,
    updatedAt: presentation.updatedAt,
    ...(presentation.aggregateGeneration
      ? { aggregateGeneration: presentation.aggregateGeneration }
      : {}),
    editorUrl: `${api.baseUrl}/editor/${presentation.id}`,
    presentUrl: `${api.baseUrl}/api/presentations/${presentation.id}/present`,
    slides: summarizedSlides,
  }
}

export function resolvePresentationRead(deck, args, api) {
  const slideId = args?.slideId
  const matched = slideId ? findSlideTarget(deck?.slides || [], slideId) : null
  if (slideId && !matched) {
    throw new AgentError(
      'SLIDE_NOT_FOUND',
      `Slide "${slideId}" was not found in presentation "${deck?.id ?? args?.presentationId ?? ''}".`,
      'Call get_presentation without slideId to list valid slide IDs.',
      404
    )
  }
  if (args?.detailed) {
    return matched ? { ...deck, slides: [matched.slide] } : deck
  }
  return summarize(deck, api, {
    slideTarget: matched,
    includeSources: Boolean(args?.includeSources),
  })
}
