import { createRequire } from 'node:module'
import { describe, expect, test } from 'vitest'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const {
  sanitizeRichTextHtml,
  sanitizeMarkdownHtml,
  sanitizeRichTextStyle,
  sanitizeMediaSrc,
  sanitizeHref,
  sanitizeSvgHtml,
  convertCssLengthToPx,
} = require('../src/content-safety.js')
const { renderElement } = require('../src/element-renderers.js')
const { generateRevealHTML, generatePrintHTML } = require('../src/htmlGenerator.js')

describe('shared rich text content safety', () => {
  test('converts supported absolute CSS lengths to px', () => {
    expect(convertCssLengthToPx('40pt', 'font-size')).toBe('53.3px')
    expect(convertCssLengthToPx('2pt', 'letter-spacing')).toBe('2.7px')
    expect(convertCssLengthToPx('30.87pt', 'line-height')).toBe('41.2px')
    expect(convertCssLengthToPx('1in', 'font-size')).toBe('96px')
    expect(convertCssLengthToPx('2.54cm', 'font-size')).toBe('96px')
    expect(convertCssLengthToPx('25.4mm', 'font-size')).toBe('96px')
  })

  test('leaves unsupported or already-normalized CSS values unchanged', () => {
    expect(convertCssLengthToPx('16px', 'font-size')).toBe('16px')
    expect(convertCssLengthToPx('1.2em', 'font-size')).toBe('1.2em')
    expect(convertCssLengthToPx('inherit', 'font-size')).toBe('inherit')
    expect(convertCssLengthToPx('40pt', 'margin')).toBe('40pt')
  })

  test('sanitizes style declarations with unit conversion', () => {
    expect(sanitizeRichTextStyle('color: red; font-size: 40pt; letter-spacing: 2pt')).toBe(
      'color: red; font-size: 53.3px; letter-spacing: 2.7px'
    )
  })

  test('preserves bounded browser-serialized text stroke and rejects unsupported width/color syntax', () => {
    expect(
      sanitizeRichTextHtml('<span style="-webkit-text-stroke: 2px rgb(255, 0, 0)">M</span>')
    ).toContain('-webkit-text-stroke:')
    for (const value of [
      '-1px rgb(1,2,3)',
      '2113px rgb(1,2,3)',
      '2px rgba(999,0,0,1)',
      '2px rgba(1,2,3,4)',
      '2px rgba(1,2,3)',
      '2px rgb(1,2,3,0.5)',
      '2px url(x)',
    ])
      expect(
        sanitizeRichTextHtml(`<span style="-webkit-text-stroke:${value}">M</span>`)
      ).not.toContain('-webkit-text-stroke:')
  })

  test('preserves editor-supported line-height and highlight styles', () => {
    expect(
      sanitizeRichTextStyle('line-height: 1.5; line-height: 30.87pt; background-color: #fef08a')
    ).toBe('line-height: 1.5; line-height: 41.2px; background-color: #fef08a')
  })

  test('removes unsafe style declarations from rich text html', () => {
    const safe = sanitizeRichTextHtml(
      '<p style="font-size: 18pt; position:absolute; background:url(https://example.test/x.png); color: expression(alert(1))">Hi</p>'
    )

    expect(safe).toContain('font-size: 24px')
    expect(safe).not.toContain('position')
    expect(safe).not.toContain('url(')
    expect(safe).not.toContain('expression')
  })

  test('preserves tel links for server client shared parity', () => {
    expect(sanitizeHref('tel:+1234567890')).toBe('tel:+1234567890')
    expect(sanitizeRichTextHtml('<a href="tel:+1234567890">Call</a>')).toContain(
      'href="tel:+1234567890"'
    )
  })
  test('preserves a single inert code language without admitting active classes or document authority', () => {
    const literal = '  const tag = "<strong>literal</strong>";\n\n'
    const source =
      '<pre class="language-python"><code class="fragment hljs nohighlight language-javascript language-python arbitrary" ' +
      'onclick="alert(1)" data-highlighted="yes" data-navslides-runtime="local" data-ns-generated-frame="true" ' +
      'srcdoc="attack" style="position:absolute;background:url(https://example.test/x);color:expression(alert(1))">' +
      '  const tag = "&lt;strong&gt;literal&lt;/strong&gt;";\n\n</code></pre>' +
      '<code class="language- language-javascript/evil language-&quot;bad">plain</code>' +
      '<p class="language-javascript">Prose</p><script>window.compromised=true</script>' +
      '<iframe data-ns-generated-frame="true" srcdoc="attack"></iframe>' +
      '<a href="javascript:alert(1)">Unsafe reference</a><img src="data:text/html,attack">'
    const dom = new JSDOM(sanitizeMarkdownHtml(source), { url: 'https://navslides.test/' })
    try {
      const document = dom.window.document,
        code = document.querySelector('pre code')
      expect(code.className).toBe('language-javascript')
      expect(code.textContent).toBe(literal)
      expect(code.querySelector('strong')).toBeNull()
      expect(document.querySelector('pre').hasAttribute('class')).toBe(false)
      expect(document.querySelector('p').hasAttribute('class')).toBe(false)
      expect(document.querySelector('body > code').hasAttribute('class')).toBe(false)
      expect(document.querySelector('script, iframe')).toBeNull()
      expect(
        [...document.body.querySelectorAll('*')]
          .flatMap((node) => [...node.attributes])
          .filter((attribute) => /^(?:on|data-|srcdoc$|style$)/.test(attribute.name))
      ).toEqual([])
      expect(document.querySelector('a').getAttribute('href')).toBe('#')
      expect(document.querySelector('img').hasAttribute('src')).toBe(false)
    } finally {
      dom.window.close()
    }
  })

  test.each([
    '<iframe data-ns-generated-frame="true" srcdoc="&lt;script data-navslides-runtime=local&gt;window.rootEscape=true&lt;/script&gt;"></iframe>',
    '<SVG><foreignObject><iframe data-ns-generated-frame=true></iframe></foreignObject></SVG><object data="data:text/html,attack"></object><embed src="data:text/html,attack">',
    '<template><iframe data-ns-generated-frame=true></iframe></template><math><mtext><style></style><iframe data-ns-generated-frame=true></iframe></mtext></math>',
  ])('rich prose cannot grant root runtime or frame authority: %s', (attack) => {
    const source =
      '<p style="line-height:2"><strong>Lesson</strong> <a href="https://example.test/lesson">Read</a></p>' +
      attack +
      '<span data-ns-generated-frame=true data-navslides-runtime=local data-html-dependencies="{}" data-ns-srcdoc="attack" srcdoc="attack">Safe prose</span>'
    const dom = new JSDOM(sanitizeRichTextHtml(source), { url: 'https://navslides.test/' })
    try {
      const document = dom.window.document
      expect(document.querySelector('iframe,object,embed,script,svg,math,template') === null).toBe(
        true
      )
      expect(
        [...document.body.querySelectorAll('*')]
          .flatMap((node) => [...node.attributes])
          .filter((attribute) =>
            /^(?:data-ns-|data-navslides-|data-html-dependencies$|srcdoc$)/.test(attribute.name)
          )
      ).toEqual([])
      expect(document.querySelector('strong').textContent).toBe('Lesson')
      expect(document.querySelector('p').style.lineHeight).toBe('2')
      expect(document.querySelector('a').href).toBe('https://example.test/lesson')
      expect(document.body.textContent).toContain('Safe prose')
    } finally {
      dom.window.close()
    }
  })

  test('href policy rejects control characters and attribute breakout payloads', () => {
    expect(sanitizeHref('/safe/path')).toBe('/safe/path')
    expect(sanitizeHref('/x" onclick="evil()')).toBe('#')
    expect(sanitizeHref("#x' onmouseover='evil()")).toBe('#')
    expect(sanitizeHref('https://example.com/a\nb')).toBe('#')
  })

  test('media src policy rejects executable, local file, and unsafe data schemes', () => {
    expect(sanitizeMediaSrc('/uploads/a.mp4')).toBe('/uploads/a.mp4')
    expect(sanitizeMediaSrc('https://cdn.example.com/a.mp4')).toBe('https://cdn.example.com/a.mp4')
    expect(sanitizeMediaSrc('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')
    expect(sanitizeMediaSrc('javascript:alert(1)')).toBe('')
    expect(sanitizeMediaSrc('file:///tmp/a.mp4')).toBe('')
    expect(sanitizeMediaSrc('data:text/html,<script>alert(1)</script>')).toBe('')
    expect(sanitizeMediaSrc('mailto:person@example.com')).toBe('')
  })

  test('svg policy removes active content and neutralizes external references', () => {
    const safe = sanitizeSvgHtml(
      '<svg><script>alert(1)</script><foreignObject><p>x</p></foreignObject><rect onclick="x()" /><use href="https://evil.example/s.svg#x"/><image xlink:href="javascript:alert(1)"/><image src="http://evil.example/p.png"/><use href="#safe"/></svg>'
    )

    expect(safe).not.toContain('<script')
    expect(safe).not.toContain('<foreignObject')
    expect(safe).not.toContain('onclick=')
    expect(safe).not.toContain('https://evil.example')
    expect(safe).not.toContain('javascript:')
    expect(safe).not.toContain('http://evil.example')
    expect(safe).toContain('href="#safe"')
  })

  test('svg sanitizer fails closed without an svg root and drops non-svg breakout siblings', () => {
    expect(sanitizeSvgHtml('')).toBe('')
    expect(sanitizeSvgHtml('</svg><img/onerror=alert(1)>')).toBe('')
    expect(sanitizeSvgHtml('<div><p>not svg</p></div>')).toBe('')

    const breakout = sanitizeSvgHtml(
      '<svg/onload=alert(1)><rect width="10" height="10"/></svg><img/onerror=alert(2)><script>alert(3)</script>'
    )
    expect(breakout).toContain('<rect')
    expect(breakout).not.toContain('onload')
    expect(breakout).not.toContain('<img')
    expect(breakout).not.toContain('onerror')
    expect(breakout).not.toContain('<script')
  })

  test('svg sanitizer strips disallowed tags, svg data uris, and dangerous styles while keeping safe paint', () => {
    const safe = sanitizeSvgHtml(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
        '<defs><linearGradient id="g"><stop stop-color="#f00"/></linearGradient></defs>' +
        '<animate attributeName="x" from="0" to="10"/>' +
        '<animateTransform attributeName="transform" type="rotate"/>' +
        '<animateMotion path="M0,0 L10,10"/>' +
        '<set attributeName="fill" to="red"/>' +
        '<style>@import url(https://evil.example/a.css);</style>' +
        '<FOREIGNOBJECT><iframe src="https://evil.example"></iframe></FOREIGNOBJECT>' +
        '<handler/><listener/><object/>' +
        '<title><img src="x" onerror="alert(1)"/>Safe Title</title>' +
        '<image xlink:href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="/>' +
        '<image href="data:image/png;base64,iVBORw0KGgo="/>' +
        '<rect fill="url(https://evil.example/p.svg#x)" style="fill: url(#g) !important; background: u/**/rl(https://evil.example/leak.png); width: expression(alert(1))"/>' +
        '</svg>'
    )

    expect(safe).not.toMatch(
      /<(?:animate|set|style|foreignobject|iframe|object|embed|handler|listener|img)\b/i
    )
    expect(safe).not.toContain('data:image/svg+xml')
    expect(safe).not.toContain('https://evil.example')
    expect(safe).not.toContain('expression(')
    expect(safe).not.toContain('@import')
    expect(safe).toContain('data:image/png;base64,iVBORw0KGgo=')
    expect(safe).toContain('url(#g) !important')
    expect(safe).toContain('Safe Title')

    // HTML5 foreign-content breakout tags like <embed> close <svg> early; verify embed & trailing HTML are stripped.
    const embedBreakout = sanitizeSvgHtml(
      '<svg><rect width="10" height="10"/><embed src="https://evil.example/x.swf"/><img onerror="alert(1)"/></svg>'
    )
    expect(embedBreakout).toContain('<rect')
    expect(embedBreakout).not.toMatch(/<(?:embed|img)\b/i)
  })
})

describe('shared generated iframe sandboxing and CSP (SEC-C1)', () => {
  const base = { id: 'sec-el', x: 0, y: 0, width: 320, height: 200, zIndex: 1 }
  const assetBaseUrl = 'https://slides.example.test/decks/lesson'

  test.each([
    ['present', false],
    ['print', true],
  ])(
    'sandboxes renderLatex TikZ %s iframe, enforces restrictive CSP, and strips \\special directives',
    (_mode, forPrint) => {
      const tikzSource =
        '\\begin{tikzpicture}\n' +
        '\\special{dvisvgm:raw <svg onload="alert(1)">}\n' +
        '\\special { dvisvgm:raw <script>function f(){alert(2)}</script> }\n' +
        '\\sp\\special{}ecial{dvisvgm:raw <img src=x onerror=alert(3)>}\n' +
        '\\pgfsys@literal{dvisvgm:raw <script>alert(4)</script>}\n' +
        '\\draw[very thick,blue] (0,0) -- (3,0) -- (0,2) -- cycle;\n' +
        '\\end{tikzpicture}'

      const html = renderElement(
        { ...base, type: 'latex', content: tikzSource },
        {},
        { forPrint, baseUrl: assetBaseUrl }
      )
      const dom = new JSDOM(html)
      try {
        const iframe = dom.window.document.querySelector('iframe')
        expect(iframe).not.toBeNull()
        expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
        expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer')

        const frameHtml = forPrint
          ? decodeURIComponent(iframe.getAttribute('data-pdf-iframe'))
          : iframe.getAttribute('srcdoc')
        const frameDom = new JSDOM(frameHtml)
        try {
          const cspMeta = frameDom.window.document.querySelector(
            'meta[http-equiv="Content-Security-Policy"]'
          )
          expect(cspMeta).not.toBeNull()
          const csp = cspMeta.getAttribute('content')
          expect(csp).toContain("default-src 'none'")
          expect(csp).toContain(
            "script-src 'unsafe-inline' 'wasm-unsafe-eval' https://slides.example.test/vendor/tikzjax/ blob:"
          )
          expect(csp).toContain('worker-src blob:')
          expect(csp).toContain(
            "style-src 'unsafe-inline' https://slides.example.test/vendor/tikzjax/"
          )
          expect(csp).toContain('font-src https://slides.example.test/vendor/tikzjax/ data: blob:')
          expect(csp).toContain(
            'connect-src https://slides.example.test/vendor/tikzjax/ blob: data:'
          )
          expect(csp).not.toContain("'unsafe-eval'")

          const tikzScript = frameDom.window.document.querySelector('script[type="text/tikz"]')
          expect(tikzScript).not.toBeNull()
          expect(tikzScript.textContent).toContain('\\draw[very thick,blue] (0,0) -- (3,0)')
          expect(tikzScript.textContent).not.toContain('\\special')
          expect(tikzScript.textContent).not.toContain('\\pgfsys@literal')
          expect(tikzScript.textContent).not.toContain('dvisvgm:raw')
          expect(tikzScript.textContent).not.toContain('onload')
          expect(tikzScript.textContent).not.toContain('onerror')
          expect(tikzScript.textContent).not.toContain('alert(')
        } finally {
          frameDom.window.close()
        }
      } finally {
        dom.window.close()
      }
    }
  )

  test('sandboxes renderMarkdown and renderQrcode iframes with no-referrer policy', () => {
    const mdHtml = renderElement(
      { ...base, type: 'markdown', content: '# Safe Heading\n\n<script>alert(1)</script>' },
      {},
      {}
    )
    const mdDom = new JSDOM(mdHtml)
    try {
      const iframe = mdDom.window.document.querySelector('iframe')
      expect(iframe).not.toBeNull()
      expect(iframe.getAttribute('sandbox')).toBe('')
      expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer')
      expect(iframe.getAttribute('srcdoc')).toContain('<h1>Safe Heading</h1>')
      expect(iframe.getAttribute('srcdoc')).not.toContain('<script>')
    } finally {
      mdDom.window.close()
    }

    const qrHtml = renderElement(
      { ...base, type: 'qrcode', qrData: 'https://example.com/lesson' },
      {},
      {}
    )
    const qrDom = new JSDOM(qrHtml)
    try {
      const iframe = qrDom.window.document.querySelector('iframe')
      expect(iframe).not.toBeNull()
      expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
      expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer')
      expect(iframe.getAttribute('srcdoc')).toContain('QRCode.toCanvas')
    } finally {
      qrDom.window.close()
    }
  })
})

describe('htmlGenerator footer CSS and codeTheme sanitization (SEC-M6)', () => {
  test.each([
    ['reveal', generateRevealHTML],
    ['print', generatePrintHTML],
  ])(
    'neutralizes CSS injection in footer fields and path traversal in codeTheme (%s)',
    (_mode, generate) => {
      const injected = generate(
        {
          title: 'Sanitized Footer & Theme',
          showFooter: true,
          showPageNumbers: true,
          footerMode: 'sequence',
          sequenceSections: ['Intro', 'Demo'],
          footerFontFamily: 'Arial; } body { background: url(https://evil.example/font) } /*',
          footerColor: '#fff; background: url(https://evil.example/color)',
          footerInactiveColor: 'red; } html { background: url(https://evil.example/inactive) } /*',
          codeTheme: '../../evil',
          slides: [{ id: 's1', section: 'Intro', activeSection: 0, elements: [] }],
        },
        { autoPrint: false, includePrintBar: false }
      )

      expect(injected).not.toContain('evil.example')
      expect(injected).not.toContain('../../evil')
      expect(injected).toContain('/vendor/highlight.js/styles/monokai.min.css')
      expect(injected).toContain('-apple-system,sans-serif')
      expect(injected).toContain('rgba(255,255,255,0.65)')
      expect(injected).toContain('rgba(255,255,255,0.25)')

      const safe = generate(
        {
          title: 'Valid Footer & Theme',
          showFooter: true,
          footerMode: 'sequence',
          sequenceSections: ['Intro', 'Demo'],
          footerFontFamily: "'Fira Code',monospace",
          footerColor: '#f8fafc',
          footerInactiveColor: 'rgba(255,255,255,0.4)',
          codeTheme: 'github-dark',
          slides: [{ id: 's1', section: 'Intro', activeSection: 0, elements: [] }],
        },
        { autoPrint: false, includePrintBar: false }
      )

      expect(safe).toContain('/vendor/highlight.js/styles/github-dark.min.css')
      expect(safe).toContain('#f8fafc')
      expect(safe).toContain('rgba(255,255,255,0.4)')
      expect(safe).toMatch(/font-family:\s*(?:'Fira Code'|&#39;Fira Code&#39;),monospace/)
    }
  )
})
