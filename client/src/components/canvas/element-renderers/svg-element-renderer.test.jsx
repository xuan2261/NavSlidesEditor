import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SvgElementRenderer } from './svg-element-renderer'

describe('Phase 4: SVG override hardening (red-team m6)', () => {
  it('applies a valid hex color override', () => {
    const { container } = render(
      <SvgElementRenderer
        element={{
          type: 'svg',
          content: '<svg><rect fill="#000"/></svg>',
          fillOverride: '#ff0000',
        }}
      />
    )
    expect(container.innerHTML).toContain('fill="#ff0000"')
  })

  it('rejects an injection attempt and does NOT interpolate it', () => {
    const { container } = render(
      <SvgElementRenderer
        element={{
          type: 'svg',
          content: '<svg><rect fill="#000"/></svg>',
          fillOverride: 'red" onload="alert(1)',
        }}
      />
    )
    // The hostile value must not appear and no onload attribute survives
    expect(container.innerHTML).not.toContain('onload')
    expect(container.innerHTML).not.toContain('alert(1)')
    // Original fill stays since override was rejected
    expect(container.innerHTML).toContain('fill="#000"')
  })

  it('re-renders updated SVG content', () => {
    const { container } = render(
      <SvgElementRenderer element={{ type: 'svg', content: '<svg><circle r="5"/></svg>' }} />
    )
    expect(container.innerHTML).toContain('<circle')
  })
})

describe('SVG override quote parity', () => {
  it.each(["'", '"'])('overrides fill and stroke using %s quotes', (quote) => {
    const { container } = render(
      <SvgElementRenderer
        element={{
          content: `<svg><rect fill=${quote}#000000${quote} stroke = ${quote}#ffffff${quote}/></svg>`,
          fillOverride: '#ff0000',
          strokeOverride: '#0000ff',
        }}
      />
    )
    expect(container.querySelector('rect').getAttribute('fill')).toBe('#ff0000')
    expect(container.querySelector('rect').getAttribute('stroke')).toBe('#0000ff')
  })
})

describe('SVG unique ID scoping', () => {
  it('scopes internal gradient and clipPath IDs per element to avoid collisions', () => {
    const svg =
      '<svg><defs><linearGradient id="g1"><stop offset="0%" stop-color="#fff"/></linearGradient><clipPath id="c1"><rect width="10" height="10"/></clipPath></defs><rect fill="url(#g1)" clip-path="url(#c1)"/></svg>'
    const first = render(<SvgElementRenderer element={{ id: 'el-a', type: 'svg', content: svg }} />)
    const second = render(
      <SvgElementRenderer element={{ id: 'el-b', type: 'svg', content: svg }} />
    )

    expect(first.container.innerHTML).toContain('id="canvas-el-a-g1"')
    expect(first.container.innerHTML).toContain('url(#canvas-el-a-g1)')
    expect(first.container.innerHTML).toContain('id="canvas-el-a-c1"')
    expect(second.container.innerHTML).toContain('id="canvas-el-b-g1"')
    expect(second.container.innerHTML).toContain('url(#canvas-el-b-g1)')
    expect(second.container.innerHTML).not.toContain('canvas-el-a')
  })

  it('uses custom idPrefix when provided instead of the default canvas- prefix', () => {
    const svg =
      '<svg><defs><linearGradient id="g1"><stop offset="0%" stop-color="#fff"/></linearGradient><clipPath id="c1"><rect width="10" height="10"/></clipPath></defs><rect fill="url(#g1)" clip-path="url(#c1)"/></svg>'
    const { container } = render(
      <SvgElementRenderer
        element={{ id: 'el-a', type: 'svg', content: svg }}
        idPrefix="thumb-r0-el-a"
      />
    )

    expect(container.innerHTML).toContain('id="thumb-r0-el-a-g1"')
    expect(container.innerHTML).toContain('url(#thumb-r0-el-a-g1)')
    expect(container.innerHTML).toContain('id="thumb-r0-el-a-c1"')
    expect(container.innerHTML).not.toContain('canvas-')
  })

  it('preserves scoped mask and style fill url("#...") across sanitizeSvgContent XMLSerializer', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><mask id="mask1"><rect width="10" height="10"/></mask><linearGradient id="g1"><stop offset="0%" stop-color="#f00"/></linearGradient></defs><rect width="10" height="10" mask=\'url("#mask1")\' style=\'fill: url("#g1")\'/></svg>'
    const { container } = render(
      <SvgElementRenderer element={{ id: 'el-dq', type: 'svg', content: svg }} />
    )
    expect(container.querySelector('mask').getAttribute('id')).toBe('canvas-el-dq-mask1')
    expect(container.querySelector('linearGradient').getAttribute('id')).toBe('canvas-el-dq-g1')
    const rect = container.querySelector('rect[mask]')
    expect(rect.getAttribute('mask')).toBe('url("#canvas-el-dq-mask1")')
    expect(rect.getAttribute('style')).toContain('canvas-el-dq-g1')
  })
})
