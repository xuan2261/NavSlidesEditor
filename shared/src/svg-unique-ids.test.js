import { describe, expect, it } from 'vitest'
import svgUniqueIds from './svg-unique-ids.js'

const { scopeSvgIds } = svgUniqueIds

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
    // Preserve non-id attributes and unknown external refs
    expect(slide1).toContain('data-id="keep-me"')
    expect(slide1).toContain('xlink:href="#external"')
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
})
