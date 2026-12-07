const { cleanLang } = require('./deck-lang.js')

function buildRtlContentCss(surfaceSelector) {
  return [
    `    ${surfaceSelector} [data-ns-text-content],`,
    `    ${surfaceSelector} [data-ns-markdown],`,
    `    ${surfaceSelector} aside.notes { direction: rtl; text-align: right; }`,
    `    ${surfaceSelector} [data-ns-text-content] ul,`,
    `    ${surfaceSelector} [data-ns-text-content] ol { padding-left: 0; padding-right: 24px; }`,
  ].join('\n')
}

function presentationHasHtmlElements(presentation) {
  return (presentation?.slides || []).some((slide) =>
    [slide, ...(slide?.children || [])].some((section) =>
      (section?.elements || []).some((element) => element?.type === 'html')
    )
  )
}

function resolvePresentLang(lang) {
  if (lang !== undefined) return cleanLang(lang)
  if (
    typeof window !== 'undefined' &&
    window.location &&
    typeof window.location.search === 'string'
  ) {
    return cleanLang(new URLSearchParams(window.location.search).get('lang'))
  }
  return null
}

module.exports = {
  buildRtlContentCss,
  presentationHasHtmlElements,
  resolvePresentLang,
}
