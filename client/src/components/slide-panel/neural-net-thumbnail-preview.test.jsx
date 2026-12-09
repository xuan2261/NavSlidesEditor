import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SlideThumbnailPreview } from './slide-thumbnail-preview'
import { sanitizeThumbnailSvg } from './thumbnail-markup-safety'
import { buildNeuralNetEmbed, fromTemplate } from '../neural-net/neural-net-runtime-bridge'

describe('NeuralNetThumbnailPreview', () => {
  it.each([
    ['blocks', 'resnet', 'svg defs marker'],
    ['tensors', 'lenet', 'svg path'],
    ['neurons', 'mlp', 'svg circle'],
    ['table', 'lenet', 'svg line'],
  ])(
    'renders static SVG without iframe or script tags for %s neural-net slides',
    (view, templateKey, expectedSelector) => {
      const embed = buildNeuralNetEmbed({
        neuralNetConfig: { ...fromTemplate(templateKey, true), view },
      })
      const element = { id: `nn-${view}`, x: 20, y: 20, ...embed }
      const { container } = render(<SlideThumbnailPreview slide={{ elements: [element] }} />)

      expect(container.querySelector('svg')).toBeTruthy()
      expect(container.querySelector(expectedSelector)).toBeTruthy()
      if (view === 'table') expect(container.textContent).toContain('LAYER')
      expect(container.querySelector('iframe,script')).toBeNull()
      expect(container.firstChild.hasAttribute('inert')).toBe(true)
    }
  )

  it('preserves marker-end arrowheads and scopes IDs uniquely across two neural-net thumbnails', () => {
    const element = {
      id: 'shared-nn',
      x: 20,
      y: 20,
      ...buildNeuralNetEmbed({ neuralNetConfig: fromTemplate('resnet', true) }),
    }
    const { container } = render(
      <div>
        <SlideThumbnailPreview slide={{ elements: [element] }} />
        <SlideThumbnailPreview slide={{ elements: [element] }} />
      </div>
    )

    const svgs = [...container.querySelectorAll('svg')]
    expect(svgs).toHaveLength(2)

    const allIds = [...container.querySelectorAll('[id]')].map((node) => node.getAttribute('id'))
    expect(allIds.length).toBeGreaterThanOrEqual(6)
    expect(new Set(allIds).size).toBe(allIds.length)

    for (const svg of svgs) {
      const markerIds = new Set(
        [...svg.querySelectorAll('defs marker[id]')].map((marker) => marker.getAttribute('id'))
      )
      expect(markerIds.size).toBeGreaterThan(0)
      for (const id of markerIds) expect(id).toMatch(/^thumb-.*-shared-nn-nn-arrow/)

      const arrowPaths = [...svg.querySelectorAll('path[marker-end]')]
      expect(arrowPaths.length).toBeGreaterThan(0)
      for (const path of arrowPaths) {
        const match = /^url\(#([^)]+)\)$/.exec(path.getAttribute('marker-end') || '')
        expect(match).toBeTruthy()
        expect(markerIds.has(match[1])).toBe(true)
      }
    }
  })

  it('allows local marker fragment refs in sanitizeThumbnailSvg while stripping external marker URLs', () => {
    const localSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">' +
      '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
      '<path d="M0 0L10 5L0 10z"/></marker></defs>' +
      '<path d="M0 20L30 20" marker-start="url(#arrow)" marker-mid="url(\'#arrow\')" marker-end="url(#arrow)"/>' +
      '</svg>'
    const cleanLocal = sanitizeThumbnailSvg(localSvg)
    expect(cleanLocal).toContain('marker-end="url(#arrow)"')
    expect(cleanLocal).toContain('marker-start="url(#arrow)"')
    expect(cleanLocal).toContain('marker-mid="url(\'#arrow\')"')

    const hostileSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">' +
      '<path d="M0 20L30 20" marker-start="url(https://evil.example/s#a)" marker-mid="url(javascript:alert(1))" marker-end="url(https://evil.example/a#b)"/>' +
      '</svg>'
    const cleanHostile = sanitizeThumbnailSvg(hostileSvg)
    expect(cleanHostile).not.toContain('evil.example')
    expect(cleanHostile).not.toContain('javascript:')
    expect(cleanHostile).not.toContain('marker-end=')
    expect(cleanHostile).not.toContain('marker-start=')
    expect(cleanHostile).not.toContain('marker-mid=')
  })

  it('falls back to HTML placeholder for malformed/empty neuralNetConfig and plain html elements', () => {
    const throwingConfig = {}
    Object.defineProperty(throwingConfig, 'spec', {
      enumerable: true,
      get() {
        throw new Error('malformed neuralNetConfig')
      },
    })
    const fallbackElements = [
      { id: 'nn-null', type: 'html', embedKind: 'neural-net', neuralNetConfig: null },
      { id: 'nn-undef', type: 'html', embedKind: 'neural-net' },
      { id: 'nn-str', type: 'html', embedKind: 'neural-net', neuralNetConfig: 'bad' },
      { id: 'nn-arr', type: 'html', embedKind: 'neural-net', neuralNetConfig: [] },
      { id: 'nn-throw', type: 'html', embedKind: 'neural-net', neuralNetConfig: throwingConfig },
      { id: 'plain-html', type: 'html', content: '<script>bad()</script><p>Plain</p>' },
    ].map((el, index) => ({ x: 0, y: index * 60, width: 200, height: 50, ...el }))

    const { container } = render(<SlideThumbnailPreview slide={{ elements: fallbackElements }} />)
    expect(container.querySelectorAll('svg')).toHaveLength(0)
    expect(container.querySelector('iframe,script')).toBeNull()
    expect(screen.getAllByText('HTML')).toHaveLength(fallbackElements.length)
  })
})
