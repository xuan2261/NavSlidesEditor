import { describe, expect, it } from 'vitest'
import { performance } from 'node:perf_hooks'
import { JSDOM } from 'jsdom'
import svgUniqueIds from './svg-unique-ids.js'
import svgSanitizer from './svg-sanitizer.js'

const { scopeSvgIds } = svgUniqueIds
const { sanitizeSvgHtml } = svgSanitizer

describe('svg-unique-ids', () => {
  it('scopes ids and url/href/xlink:href references deterministically', () => {
    const svg = `<svg viewBox="0 0 100 100" data-id="keep-me">
      <defs>
        <linearGradient id="grad1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff"/></linearGradient>
        <linearGradient id="grad2" xlink:href="#grad1"/>
        <clipPath id="clip1"><rect width="50" height="50"/></clipPath>
        <mask id="mask1"><rect width="100" height="100" fill="#fff"/></mask>
        <marker id="arrow"><path d="M0,0 L4,2 L0,4 Z"/></marker>
        <symbol id="sym1"><circle cx="5" cy="5" r="4"/></symbol>
      </defs>
      <style>.s{fill:url(#grad1);}</style>
      <rect width="100" height="100" fill="url(#grad2)" clip-path="url('#clip1')" mask='url("#mask1")' marker-end="url(#arrow)" />
      <use href="#sym1" xlink:href="#external" />
    </svg>`

    const slide1 = scopeSvgIds(svg, 'slide1-el1')
    const slide1Again = scopeSvgIds(svg, 'slide1-el1')
    const slide2 = scopeSvgIds(svg, 'slide2-el1')

    expect(slide1).toBe(slide1Again)
    expect(slide1).not.toBe(slide2)

    expect(slide1).toContain('id="slide1-el1-grad1"')
    expect(slide1).toContain('id="slide1-el1-grad2"')
    expect(slide1).toContain('xlink:href="#slide1-el1-grad1"')
    expect(slide1).toContain('.s{fill:url(#slide1-el1-grad1);}')
    expect(slide1).toContain('fill="url(#slide1-el1-grad2)"')
    expect(slide1).toContain('clip-path="url(\'#slide1-el1-clip1\')"')
    expect(slide1).toContain('mask=\'url("#slide1-el1-mask1")\'')
    expect(slide1).toContain('marker-end="url(#slide1-el1-arrow)"')
    expect(slide1).toContain('href="#slide1-el1-sym1"')
    expect(slide1).toContain('data-id="keep-me"')
    expect(slide1).toContain('xlink:href="#external"')
  })

  it('scopes &quot;-encoded url() attributes after sanitizeSvgHtml with case and prefix precision', () => {
    const raw = `<svg viewBox="0 0 100 100">
      <defs>
        <mask id="mask1"><rect width="10" height="10"/></mask>
        <mask id="Mask1"><rect width="10" height="10"/></mask>
        <clipPath id="clip1"><rect width="10" height="10"/></clipPath>
        <linearGradient id="g1"><stop offset="0%" stop-color="#f00"/></linearGradient>
        <linearGradient id="g10"><stop offset="0%" stop-color="#0f0"/></linearGradient>
      </defs>
      <rect width="10" height="10" mask='url("#mask1")' clip-path='url("#clip1")' style='fill: url("#g1"); mask: URL("#Mask1"); stroke: url(#g10)'/>
    </svg>`
    const sanitized = sanitizeSvgHtml(raw)
    expect(sanitized).toContain('mask="url(&quot;#mask1&quot;)"')
    const scoped = scopeSvgIds(sanitized, 'p1')
    expect(scoped).toContain('id="p1-mask1"')
    expect(scoped).toContain('id="p1-Mask1"')
    expect(scoped).toContain('id="p1-g1"')
    expect(scoped).toContain('id="p1-g10"')
    expect(scoped).toContain('mask="url(&quot;#p1-mask1&quot;)"')
    expect(scoped).toContain('clip-path="url(&quot;#p1-clip1&quot;)"')
    expect(scoped).toContain('fill: url(&quot;#p1-g1&quot;)')
    expect(scoped).toContain('mask: url(&quot;#p1-Mask1&quot;)')
    expect(scoped).toContain('stroke: url(#p1-g10)')

    const dom = new JSDOM(scoped)
    const rect = dom.window.document.querySelector('rect[mask]')
    expect(rect.getAttribute('mask')).toBe('url("#p1-mask1")')
    expect(rect.getAttribute('clip-path')).toBe('url("#p1-clip1")')
    dom.window.close()
  })

  it('supports numeric/named entity quotes and preserves non-url or mismatched fragments', () => {
    const svg = `<svg data-id="mask1"><defs><mask id="mask1"/><linearGradient id="g1"/></defs>
      <rect fill="url(&#34;#g1&#34;) #fff" stroke="url(&#x0022;#g1&#x0022;)" />
      <rect fill="url(&apos;#g1&apos;)" stroke="url(&#039;#g1&#039;)" filter="url(&#x27;#mask1&#x27;)" />
      <rect fill="#mask1" data-bad="url(&quot;#mask1')" data-miss="url(&quot;#missing&quot;)" />
      <a href="https://example.com/#mask1" />
    </svg>`
    const scoped = scopeSvgIds(svg, 'p2')
    expect(scoped).toContain('fill="url(&#34;#p2-g1&#34;) #fff"')
    expect(scoped).toContain('stroke="url(&#x0022;#p2-g1&#x0022;)"')
    expect(scoped).toContain('fill="url(&apos;#p2-g1&apos;)"')
    expect(scoped).toContain('stroke="url(&#039;#p2-g1&#039;)"')
    expect(scoped).toContain('filter="url(&#x27;#p2-mask1&#x27;)"')
    expect(scoped).toContain('data-id="mask1"')
    expect(scoped).toContain('fill="#mask1"')
    expect(scoped).toContain('data-bad="url(&quot;#mask1\')"')
    expect(scoped).toContain('data-miss="url(&quot;#missing&quot;)"')
    expect(scoped).toContain('href="https://example.com/#mask1"')
  })

  it('sanitizes unsafe prefix characters and handles SVGs without ids', () => {
    const plain = '<svg><circle cx="10" cy="10" r="5"/></svg>'
    expect(scopeSvgIds(plain, 's1')).toBe(plain)
    expect(scopeSvgIds('', 's1')).toBe('')

    const withId = '<svg><defs><filter id="blur"/></defs><rect filter="url(#blur)"/></svg>'
    const scoped = scopeSvgIds(withId, '12 bad/"prefix!')
    expect(scoped).toContain('id="s-12-bad--prefix-blur"')
    expect(scoped).toContain('filter="url(#s-12-bad--prefix-blur)"')
  })

  it('preserves parity on whitespace, uppercase URL, parens, nested url(), and empty fragments', () => {
    const svg = `<svg>
      <defs>
        <mask id="mask1"/><linearGradient id="g1"/><clipPath id="a(b"/>
      </defs>
      <rect mask='url(  "#mask1"  )' fill="URL( '#g1' )" clip-path='url("#a(b")' />
      <rect data-paren='url("#a(b)")' stroke="url(#a url(#g1))" />
      <rect filter="url(&quot;#mask1&quot;url(&quot;#g1&quot;))" data-upper="url(&QUOT;#mask1&quot;)" />
      <rect data-empty="url(&quot;#&quot;) url(#)" />
    </svg>`
    const scoped = scopeSvgIds(svg, 'p3')
    expect(scoped).toContain('mask=\'url("#p3-mask1")\'')
    expect(scoped).toContain('fill="url(\'#p3-g1\')"')
    expect(scoped).toContain('clip-path=\'url("#p3-a(b")\'')
    expect(scoped).toContain('data-paren=\'url("#a(b)")\'')
    expect(scoped).toContain('stroke="url(#a url(#p3-g1))"')
    expect(scoped).toContain('filter="url(&quot;#mask1&quot;url(&quot;#p3-g1&quot;))"')
    expect(scoped).toContain('data-upper="url(&QUOT;#p3-mask1&QUOT;)"')
    expect(scoped).toContain('data-empty="url(&quot;#&quot;) url(#)"')
  })

  it('processes 15k repeated unclosed url(#a and 200k unclosed input in linear time', () => {
    const repeated = `<svg><defs><mask id="m1"/></defs><rect fill="${'url(#a'.repeat(15000)}"/></svg>`
    const huge = `<svg><defs><mask id="m1"/></defs><rect fill="url(#${'a'.repeat(200000)}"/></svg>`

    const t1 = performance.now()
    const out1 = scopeSvgIds(repeated, 'p')
    const d1 = performance.now() - t1
    expect(out1).toBe(repeated.replace('id="m1"', 'id="p-m1"'))
    expect(d1).toBeLessThan(100)

    const t2 = performance.now()
    const out2 = scopeSvgIds(huge, 'p')
    const d2 = performance.now() - t2
    expect(out2).toBe(huge.replace('id="m1"', 'id="p-m1"'))
    expect(d2).toBeLessThan(100)
  })

  it('handles padded numeric entity quotes with &-dense bodies in linear time while preserving valid scoping', () => {
    const cases = [
      `&#${'0'.repeat(40000)}34;`,
      `&#x${'0'.repeat(20000)}22;`,
      `&#${'0'.repeat(20000)}39;`,
    ]
    const ampersands = ['&'.repeat(100000), '&'.repeat(40000), '&'.repeat(40000)]
    for (const [index, q] of cases.entries()) {
      const dosSvg = `<svg><defs><mask id="m1"/></defs><rect fill="url(${q}#${ampersands[index]}${q})"/></svg>`
      const t0 = performance.now()
      const dosOut = scopeSvgIds(dosSvg, 'p')
      expect(performance.now() - t0).toBeLessThan(100)
      expect(dosOut).toBe(dosSvg.replace('id="m1"', 'id="p-m1"'))

      const validSvg = `<svg><defs><mask id="mask1"/></defs><rect fill="url(${q}#mask1${q})"/></svg>`
      const validOut = scopeSvgIds(validSvg, 'p')
      expect(validOut).toContain(`url(${q}#p-mask1${q})`)
    }
    const fourZero = scopeSvgIds(
      '<svg><defs><mask id="mask1"/></defs><rect fill="url(&#000034;#mask1&#000034;)"/></svg>',
      'p'
    )
    expect(fourZero).toContain('fill="url(&#000034;#p-mask1&#000034;)"')
  })
})
