import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import * as shared from 'revealjs-shared'
import { SlideThumbnailPreview } from './slide-thumbnail-preview'
import { isInteractiveEmbedThumbnail } from './interactive-embed-thumbnail-preview'
import { buildStemSimulationEmbed } from '../../utils/stem-embed-presets'

const {
  buildRayOpticsEmbed,
  buildImageCompareEmbed,
  buildMusicNotationEmbed,
  buildGanttMermaidPreset,
} = shared

const box = (id, el) => ({ id, x: 20, y: 20, width: 640, height: 360, ...el })

describe('InteractiveEmbedThumbnailPreview', () => {
  it('recognizes only the 5 interactive embedKinds on html elements', () => {
    for (const k of ['ray-optics', 'image-viewer', 'music-notation', 'mermaid', 'stem-simulation'])
      expect(isInteractiveEmbedThumbnail({ type: 'html', embedKind: k })).toBe(true)
    for (const bad of [
      null,
      { type: 'text' },
      { type: 'html' },
      { type: 'html', embedKind: 'neural-net' },
      { type: 'html', embedKind: 'g' },
    ])
      expect(isInteractiveEmbedThumbnail(bad)).toBe(false)
  })

  it('renders static SVG previews without iframe or script for all 5 embedKinds', () => {
    const cases = [
      [box('r1', buildRayOpticsEmbed()), 'Ray Optics'],
      [box('i1', buildImageCompareEmbed()), 'Image Compare'],
      [
        box('m1', buildMusicNotationEmbed({ abc: 'X:1\nT:Moonlight\nM:3/4\nK:G\nG A B |' })),
        'Moonlight',
      ],
      [box('g1', buildGanttMermaidPreset()), 'Research Project Timeline'],
      [box('s1', buildStemSimulationEmbed('phet', 'projectile-motion')), 'projectile-motion'],
    ]
    for (const [el, expectedText] of cases) {
      const { container } = render(<SlideThumbnailPreview slide={{ elements: [el] }} />)
      expect(container.querySelector('svg[role="img"]')).toBeTruthy()
      expect(container.querySelector('iframe,script')).toBeNull()
      expect(container.firstChild.hasAttribute('inert')).toBe(true)
      expect(container.textContent).toContain(expectedText)
    }
  })

  it('renders Mermaid Gantt, flowchart, sequence, and fallback diagram labels safely', () => {
    const gantt = box('mg', buildGanttMermaidPreset())
    const flow = box('mf', {
      type: 'html',
      embedKind: 'mermaid',
      mermaidSource: 'flowchart TD\n  A[Plan] --> B[Teach]\n  B --> C[Verify]',
    })
    const seq = box('ms', {
      type: 'html',
      embedKind: 'mermaid',
      mermaidSource: 'sequenceDiagram\n  Alice->>Bob: Ping',
    })
    const pie = box('mp', {
      type: 'html',
      embedKind: 'mermaid',
      mermaidSource: 'pie\n  title Split\n  "Alpha" : 60',
    })
    const gView = render(<SlideThumbnailPreview slide={{ elements: [gantt] }} />)
    expect(gView.container.textContent).toContain('Literature Review')
    expect(gView.container.textContent).toContain('GANTT')
    expect(
      render(<SlideThumbnailPreview slide={{ elements: [flow] }} />).container.textContent
    ).toContain('Verify')
    expect(
      render(<SlideThumbnailPreview slide={{ elements: [seq] }} />).container.textContent
    ).toContain('Alice')
    expect(
      render(<SlideThumbnailPreview slide={{ elements: [pie] }} />).container.textContent
    ).toContain('Alpha')
  })

  it('maps STEM providers and parses safe URL slugs with graceful fallback', () => {
    const cases = [
      [
        'phet',
        'https://phet.colorado.edu/sims/html/ohms-law/latest/ohms-law_en.html',
        'PhET',
        'ohms-law',
      ],
      ['geogebra', 'https://www.geogebra.org/material/iframe/id/abc123', 'GeoGebra', 'abc123'],
      ['desmos', 'https://www.desmos.com/calculator/graph99', 'Desmos', 'graph99'],
      [
        'circuitjs',
        'https://www.falstad.com/circuit/circuitjs.html?ctz=1',
        'CircuitJS / Falstad',
        'circuitjs.html',
      ],
      ['phet', 'not-a-valid-url', 'PhET', 'Interactive Lab'],
    ]
    for (const [provider, sourceUrl, badge, slug] of cases) {
      const el = box(provider, { type: 'html', embedKind: 'stem-simulation', provider, sourceUrl })
      const { container } = render(<SlideThumbnailPreview slide={{ elements: [el] }} />)
      expect(container.textContent).toContain(badge)
      expect(container.textContent).toContain(slug)
    }
  })

  it('renders hostile XSS payloads strictly as escaped JSX text with zero script or iframe elements', () => {
    const xss = '<script>window.__xss=1</script><img src=x onerror="alert(1)">'
    const hostile = [
      box('xm', {
        type: 'html',
        embedKind: 'mermaid',
        mermaidSource: `gantt\n  title ${xss}\n  ${xss} :a1, 2026-01-01, 5d`,
      }),
      box('xf', {
        type: 'html',
        embedKind: 'mermaid',
        mermaidSource: `flowchart TD\n  A[${xss}] --> B[Done]`,
      }),
      box('xs', {
        type: 'html',
        embedKind: 'stem-simulation',
        provider: 'phet',
        sourceUrl: `https://evil.example/${xss}`,
      }),
      box('xu', {
        type: 'html',
        embedKind: 'stem-simulation',
        provider: 'phet',
        sourceUrl: 'javascript:alert(1)<script>',
      }),
      box('xc', {
        type: 'html',
        embedKind: 'music-notation',
        content: `X:1\nT:${xss}\nM:4/4\nK:C\nC D |`,
      }),
    ]
    const { container } = render(<SlideThumbnailPreview slide={{ elements: hostile }} />)
    expect(container.querySelector('script,iframe,img')).toBeNull()
    expect(container.innerHTML).not.toContain('<script>')
    expect(container.innerHTML).not.toContain('javascript:alert')
    expect(container.textContent).toContain('<script>')
  })

  it('keeps plain type html elements rendering the HTML placeholder', () => {
    const els = [
      box('p1', { type: 'html', content: '<p>Custom</p>' }),
      box('p2', { type: 'html', embedKind: 'unknown', content: '<iframe></iframe>' }),
    ]
    const { container } = render(<SlideThumbnailPreview slide={{ elements: els }} />)
    expect(container.querySelectorAll('svg')).toHaveLength(0)
    expect(container.querySelector('iframe,script')).toBeNull()
    expect(screen.getAllByText('HTML')).toHaveLength(2)
  })
})
