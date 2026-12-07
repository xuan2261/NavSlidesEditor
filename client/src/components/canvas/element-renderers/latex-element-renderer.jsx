import { hasLatexTabular, normalizeLatexForRender, renderLatexTabularHtml } from 'revealjs-shared'
import NativeOmmlRenderer from '../../properties/native-omml-renderer'

const KATEX_IFRAME_CSP =
  "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src data: blob:; connect-src 'none';"

const TIKZ_IFRAME_CSP =
  "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self' 'unsafe-inline' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data: blob:; img-src data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:;"

function safeCssColor(value, fallback) {
  const color = typeof value === 'string' ? value.trim() : ''
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color
  if (/^rgba?\(\s*[\d.\s,%]+\)$/i.test(color)) return color
  if (/^hsla?\(\s*[\d.\s,%deg]+\)$/i.test(color)) return color
  if (/^var\(--ns-[a-z0-9-]+\)$/.test(color)) return color
  if (['transparent', 'currentColor'].includes(color)) return color
  return fallback
}

function safeCssFontSize(value) {
  const size = Number(value)
  return Number.isFinite(size) && size > 0 ? Math.round(size * 10) / 10 : null
}

function escapeScriptElementContent(value) {
  return String(value || '').replace(/<\//gi, '\\u003c/')
}

function generateLatexIframeHtml(content, options = {}) {
  const hasTikz = /\\begin\{tikzpicture\}/.test(content)
  const tabularHtml = !hasTikz && hasLatexTabular(content) ? renderLatexTabularHtml(content) : ''
  const isTabular = Boolean(tabularHtml)
  const renderContent = hasTikz ? content : normalizeLatexForRender(content)
  const fontSize = safeCssFontSize(options.fontSize) || 16
  const katexScale = safeCssFontSize(options.katexScale) || 1.4
  const textColor = safeCssColor(options.textColor || options.fontColor, '#ffffff')
  const csp = hasTikz ? TIKZ_IFRAME_CSP : KATEX_IFRAME_CSP
  const tikzScript = hasTikz
    ? `<link rel="stylesheet" type="text/css" href="/vendor/tikzjax/fonts.css">
       <script src="/vendor/tikzjax/tikzjax.js"></script>`
    : ''

  let bodyContent
  if (hasTikz) {
    bodyContent = `<script type="text/tikz" data-disable-cache="true">${escapeScriptElementContent(content)}</script>`
  } else if (isTabular) {
    bodyContent = `${tabularHtml}
    <script>
      document.querySelectorAll('span[data-math-latex]').forEach(function(el) {
        try {
          katex.render(el.getAttribute('data-math-latex'), el, {
            displayMode: el.getAttribute('data-math-display') === 'true',
            throwOnError: false
          });
        } catch(e) {}
      });
    </script>`
  } else {
    bodyContent = `<div id="math"></div>
    <script>
      try {
        katex.render(${JSON.stringify(renderContent).replace(/</g, '\\u003c')}, document.getElementById('math'), { displayMode: true, throwOnError: false });
      } catch(e) {
        document.getElementById('math').textContent = e.message;
      }
    </script>`
  }

  return `<!doctype html><html><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="/vendor/katex/dist/katex.min.css">
<script src="/vendor/katex/dist/katex.min.js"></script>
${tikzScript}
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: transparent; overflow: hidden; color: ${textColor}; font-size: ${fontSize}px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  .katex { font-size: ${katexScale}em; color: inherit; }
  .ns-latex-table { max-width: 100%; max-height: 100%; overflow: auto; }
  .ns-latex-table table { border-collapse: collapse; color: inherit; font-size: inherit; }
  .ns-latex-table .katex { font-size: 1em; }
  svg { max-width: 100%; max-height: 100%; }
</style>
</head><body>${bodyContent}</body></html>`
}

export function LatexRenderer({ element, isSelected, isDragging }) {
  if (element.ommlDocument)
    return (
      <NativeOmmlRenderer
        document={element.ommlDocument}
        mathFrame={element.mathFrame}
        theme={element.pptxTextContext?.theme}
      />
    )
  const html = generateLatexIframeHtml(element.content || '', {
    fontSize: element.fontSize,
    textColor: element.textColor,
    fontColor: element.fontColor,
  })
  const latexFrameStyle = {
    width: '100%',
    height: '100%',
    border: 'none',
    display: 'block',
    pointerEvents: isSelected && !isDragging ? 'auto' : 'none',
    background: 'transparent',
  }
  return (
    <iframe srcDoc={html} style={latexFrameStyle} sandbox="allow-scripts" title="LaTeX / TikZ" />
  )
}

export { generateLatexIframeHtml }
