import { describe, expect, it } from 'vitest'
import { sanitizeSvgContent } from './content-safety'
import { sanitizeRichTextHtml } from 'revealjs-shared/src/content-safety.js'

describe('content safety helpers', () => {
  it('removes script tags and event attributes from rich text html', () => {
    const safe = sanitizeRichTextHtml(
      '<p onclick="alert(1)">Hi</p><script>alert(2)</script><a href="javascript:alert(1)">x</a>'
    )
    expect(safe).not.toContain('<script')
    expect(safe).not.toContain('onclick=')
    expect(safe).toContain('href="#"')
  })

  it('normalizes legacy pptx pt styles and removes unsafe css', () => {
    const safe = sanitizeRichTextHtml(
      '<p style="font-size: 40pt; letter-spacing: 2pt; position:absolute; background:url(https://example.test/x.png); color: expression(alert(1))">Hi</p>'
    )

    expect(safe).toContain('font-size: 53.3px')
    expect(safe).toContain('letter-spacing: 2.7px')
    expect(safe).not.toContain('position')
    expect(safe).not.toContain('url(')
    expect(safe).not.toContain('expression')
  })

  it('preserves editor line-height highlight and tel links', () => {
    const safe = sanitizeRichTextHtml(
      '<p style="line-height: 1.5"><span style="line-height: 30.87pt; background-color: #fef08a"><a href="tel:+1234567890">Call</a></span></p>'
    )

    expect(safe).toContain('line-height: 1.5')
    expect(safe).toContain('line-height: 41.2px')
    expect(safe).toContain('background-color: #fef08a')
    expect(safe).toContain('href="tel:+1234567890"')
  })

  it('removes dangerous svg nodes and event handlers', () => {
    const safe = sanitizeSvgContent(
      '<svg><script>alert(1)</script><foreignObject></foreignObject><rect onload="x()" width="10" height="10"/></svg>'
    )
    expect(safe).not.toContain('<script')
    expect(safe).not.toContain('<foreignObject')
    expect(safe).not.toContain('onload=')
  })

  it('neutralizes unsafe svg links and external references', () => {
    const safe = sanitizeSvgContent(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use href="https://evil.example/sprite.svg#icon"/><image xlink:href="javascript:alert(1)"/><image src="http://evil.example/pixel.png"/><use href="#safe"/></svg>'
    )

    expect(safe).not.toContain('parsererror')
    expect(safe).not.toContain('https://evil.example')
    expect(safe).not.toContain('javascript:')
    expect(safe).not.toContain('http://evil.example')
    expect(safe).toContain('href="#safe"')
  })

  it('sanitizes root svg attributes in the browser parser path', () => {
    const safe = sanitizeSvgContent(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)" href="https://evil.example/root.svg" xlink:href="javascript:alert(1)" src="http://evil.example/root.png"><rect width="10" height="10"/></svg>'
    )

    expect(safe).not.toContain('onload=')
    expect(safe).not.toContain('https://evil.example')
    expect(safe).not.toContain('javascript:')
    expect(safe).not.toContain('http://evil.example')
    expect(safe).toContain('href="#"')
    expect(safe).toContain('src="#"')
  })

  it('fails closed on parsererror, non-svg roots, and wrong namespaces', () => {
    expect(sanitizeSvgContent('<svg><unclosed></svg>')).toBe('')
    expect(sanitizeSvgContent('<svg><image xlink:href="javascript:alert(1)"/></svg>')).toBe('')
    expect(sanitizeSvgContent('</svg><img onerror="alert(1)"/>')).toBe('')
    expect(sanitizeSvgContent('<html><body><svg/></body></html>')).toBe('')
    expect(
      sanitizeSvgContent(
        '<svg xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></svg>'
      )
    ).toBe('')
  })

  it('enforces case-insensitive SVG tag allowlist, forbids data:image/svg+xml, and sanitizes styles', () => {
    const safe = sanitizeSvgContent(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
        '<FOREIGNOBJECT><div xmlns="http://www.w3.org/1999/xhtml">xss</div></FOREIGNOBJECT>' +
        '<SCRIPT>alert(1)</SCRIPT>' +
        '<ANIMATE attributeName="x" from="0" to="10"/>' +
        '<SET attributeName="fill" to="red"/>' +
        '<STYLE>@import url(https://evil.example/x.css);</STYLE>' +
        '<IFRAME/><OBJECT/><EMBED/>' +
        '<image xlink:href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="/>' +
        '<image href="data:image/png;base64,iVBORw0KGgo="/>' +
        '<rect width="10" height="10" style="fill: url(#g); background: url(https://evil.example/a.png); color: expression(alert(1))"/>' +
        '</svg>'
    )

    expect(safe).not.toMatch(/<(?:foreignobject|script|animate|set|style|iframe|object|embed)\b/i)
    expect(safe).not.toContain('data:image/svg+xml')
    expect(safe).not.toContain('https://evil.example')
    expect(safe).not.toContain('expression(')
    expect(safe).toContain('data:image/png;base64,iVBORw0KGgo=')
    expect(safe).toContain('url(#g)')
  })
})
