import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SlideThumbnailPreview } from './slide-thumbnail-preview'
import { sanitizeThumbnailHtml, sanitizeThumbnailSvg } from './thumbnail-markup-safety'
import { SvgElementRenderer } from '../canvas/element-renderers/svg-element-renderer'
import { geometryProjectionFixture } from '../../../../tests/pptx-semantic/geometry-projection-fixture'
import { PptxSourceFontContext } from '../../contexts/pptx-source-font-context'
import { doc, run, options } from '../../../../tests/pptx-semantic/omml-rendering-fixtures'

const text = (id, content, extra = {}) => ({
  id,
  type: 'text',
  x: 80,
  y: 60,
  width: 400,
  height: 120,
  content,
  ...extra,
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('SlideThumbnailPreview', () => {
  it('renders canonical equation glyphs through the shared static font runtime without mounting legacy LaTeX', () => {
    const equation = doc(run('x+2'))
    const slide = {
      elements: [
        {
          id: 'equation',
          type: 'latex',
          x: 20,
          y: 30,
          width: 200,
          height: 80,
          content: '\\begin{tikzpicture}untrusted legacy payload\\end{tikzpicture}',
          ommlDocument: equation,
        },
      ],
    }
    const before = JSON.stringify(slide)
    const { container, rerender } = render(
      <PptxSourceFontContext.Provider value={{ status: 'ready', fontRuntime: options }}>
        <SlideThumbnailPreview slide={slide} />
      </PptxSourceFontContext.Provider>
    )
    const glyph = container.querySelector('svg text')
    expect(glyph?.textContent).toBe('x+2')
    expect(glyph?.getAttribute('font-size')).toBe('24')
    expect(glyph?.getAttribute('fill')).toBe('#123456')
    expect(container.querySelector('iframe,script,link,canvas')).toBeNull()
    expect(container.textContent).not.toContain('untrusted legacy payload')
    expect(container.firstChild.hasAttribute('inert')).toBe(true)
    expect(JSON.stringify(slide)).toBe(before)
    rerender(
      <PptxSourceFontContext.Provider value={{ status: 'loading', fontRuntime: null }}>
        <SlideThumbnailPreview slide={slide} />
      </PptxSourceFontContext.Provider>
    )
    expect(container.querySelector('svg text')).toBeNull()
    expect(container.querySelector('[role="alert"]')).toBeTruthy()
    expect(container.querySelector('iframe,script,link,canvas')).toBeNull()
    expect(JSON.stringify(slide)).toBe(before)
  })

  it('keeps canonical zero-bound geometry and displaced paths visible without changing source bounds', () => {
    const deck = geometryProjectionFixture()
    const definition = deck.pptxSemantic.definitions.definition
    definition.content.extent.cx = 0
    definition.content.geometry.width = 0
    definition.content.geometry.paths[0].width = 100
    definition.content.geometry.paths[0].commands[1].points[0].localOffset = { x: 190500, y: 0 }
    deck.slides[0].elements[0].width = 0
    const before = JSON.stringify(deck)
    const { container } = render(
      <SlideThumbnailPreview slide={deck.slides[0]} pptxSemantic={deck.pptxSemantic} />
    )
    const leaf = container.querySelector('[data-thumbnail-instance-id="i1"]').firstElementChild
    expect(leaf.style.width).toBe('0px')
    expect(leaf.style.overflow).toBe('visible')
    expect(leaf.querySelector('svg').getAttribute('width')).toBe('1')
    expect(leaf.querySelector('[data-pptx-geometry-path]')).toBeTruthy()
    expect(JSON.stringify(deck)).toBe(before)
  })
  it('scales source geometry and inline typography together when the preview resizes', () => {
    let resize
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          resize = callback
        }
        observe() {}
        disconnect = disconnect
      }
    )
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 240 })
    const { container, unmount } = render(
      <SlideThumbnailPreview
        width={1200}
        height={800}
        slide={{
          elements: [
            text(
              'title',
              '<p><span style="font-size:32px;font-weight:700">Source title</span></p>',
              { fontSize: 48, fontFamily: 'Georgia', rotation: 12, opacity: 0.4, zIndex: 7 }
            ),
          ],
        }}
      />
    )
    const host = container.firstChild
    const canvas = host.firstChild
    const title = screen.getByText('Source title')
    const content = title.closest('.slide-text-content')
    expect(host.style.aspectRatio).toBe('1200 / 800')
    expect(canvas.style.width).toBe('1200px')
    expect(canvas.style.height).toBe('800px')
    expect(canvas.style.transform).toBe('scale(0.2)')
    expect(title.style.fontSize).toBe('32px')
    expect(title.style.fontWeight).toBe('700')
    expect(content.style.fontFamily).toBe('Georgia')
    expect(content.style.fontSize).toBe('48px')
    expect(content.parentElement.style.left).toBe('80px')
    expect(content.parentElement.style.width).toBe('400px')
    expect(content.parentElement.style.transform).toBe('rotate(12deg)')
    expect(content.parentElement.style.opacity).toBe('0.4')
    expect(content.parentElement.style.zIndex).toBe('7')
    act(() => resize([{ contentRect: { width: 120 } }]))
    expect(canvas.style.transform).toBe('scale(0.1)')
    expect(title.style.fontSize).toBe('32px')
    unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('resolves master geometry, visibility, and token precedence without mutating the slide', () => {
    const slide = {
      layoutId: 'master',
      background: { type: 'none' },
      designTokens: { colors: { text: '#abcdef' } },
      layoutOverrides: {
        hiddenElementIds: ['hidden-master'],
        placeholderBindings: { title: 'bound' },
      },
      elements: [
        text('bound', 'Bound title', { textColor: 'auto' }),
        text('hidden', 'Hidden slide text', { hidden: true }),
      ],
    }
    const layoutMasters = [
      {
        id: 'master',
        name: 'Master',
        tokens: { colors: { bg: '#101020', text: '#123456' } },
        fixedElements: [text('brand', 'Master brand'), text('hidden-master', 'Hidden master text')],
        placeholders: [
          { id: 'title', role: 'title', type: 'text', x: 160, y: 90, width: 600, height: 150 },
        ],
      },
    ]
    const { container } = render(
      <SlideThumbnailPreview
        slide={slide}
        layoutMasters={layoutMasters}
        designTokens={{ colors: { bg: '#ffffff', accent: '#998877' } }}
      />
    )
    expect(container.firstChild.style.backgroundColor).toBe('rgb(16, 16, 32)')
    expect(container.firstChild.style.getPropertyValue('--ns-accent')).toBe('#998877')
    expect(screen.getByText('Master brand')).toBeTruthy()
    const bound = screen.getByText('Bound title')
    expect(bound.style.color).toBe('rgb(171, 205, 239)')
    expect(bound.parentElement.style.left).toBe('160px')
    expect(bound.parentElement.style.width).toBe('600px')
    expect(screen.queryByText('Hidden master text')).toBeNull()
    expect(screen.queryByText('Hidden slide text')).toBeNull()
    expect(slide.elements[0].x).toBe(80)
  })

  it('renders real static table and shape content but never mounts active element runtimes', () => {
    const elements = ['html', 'game', 'video', 'audio', 'chart', 'latex'].map((type) => ({
      ...text(type, '<script>throw new Error("active")</script>'),
      type,
    }))
    elements.push({
      id: 'shape',
      type: 'shape',
      x: 20,
      y: 20,
      width: 120,
      height: 80,
      fill: '#ff0000',
      shape: 'rect',
    })
    elements.push({
      id: 'table',
      type: 'table',
      x: 200,
      y: 20,
      width: 200,
      height: 80,
      data: [['Revenue', '42']],
    })
    const { container } = render(<SlideThumbnailPreview slide={{ elements }} />)
    expect(container.querySelector('iframe,script,video,audio,canvas,textarea')).toBeNull()
    expect(container.firstChild.hasAttribute('inert')).toBe(true)
    expect(container.firstChild.style.pointerEvents).toBe('none')
    for (const label of ['HTML', 'Game', 'Video', 'Audio', 'Chart', 'LaTeX'])
      expect(screen.getByText(label)).toBeTruthy()
    expect(container.querySelector('svg rect')?.getAttribute('width')).toBe('120')
    expect(screen.getByText('Revenue').closest('td')).toBeTruthy()
    expect(screen.getByText('42')).toBeTruthy()
  })

  it.each(['text', 'markdown', 'shape'])(
    'keeps safe %s formatting while dropping stylesheet and media markup',
    (type) => {
      const markup =
        '<style>body { background: red }</style><link rel="stylesheet" href="https://example.test/evil.css"><audio controls src="https://example.test/a.mp3"></audio><video autoplay src="https://example.test/v.mp4"></video><source src="https://example.test/v.webm"><script>bad()</script><p><strong>Visible</strong> <span style="color:#112233;font-size:18px" onclick="bad()">caption</span> <img src="/assets/preview.png" alt="Preview"></p>'
      const element =
        type === 'shape'
          ? {
              id: 'shape',
              type,
              x: 0,
              y: 0,
              width: 300,
              height: 100,
              shape: 'rect',
              textHtml: markup,
            }
          : { ...text(type, markup), type }
      const { container } = render(<SlideThumbnailPreview slide={{ elements: [element] }} />)
      expect(
        container.querySelector('style,link,audio,video,source,script,iframe,object,embed')
      ).toBeNull()
      expect(container.querySelector('[onclick],[onload],[srcset]')).toBeNull()
      expect(screen.getByText('Visible').tagName.toLowerCase()).toBe('strong')
      expect(screen.getByText('caption').style.color).toBe('rgb(17, 34, 51)')
      expect(container.querySelector('img[alt="Preview"]')?.getAttribute('src')).toBe(
        '/assets/preview.png'
      )
    }
  )

  it('keeps static SVG vectors and local gradients but drops stylesheets, media and executable SVG nodes', () => {
    const inlineImage =
      'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
    const content = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><defs><style>body { display:none }</style><linearGradient id="ink"><stop offset="0%" stop-color="#ff0000"/></linearGradient></defs><rect width="60" height="40" fill="url(#ink)" onload="bad()"/><text x="4" y="12">Vector</text><image href="${inlineImage}" width="10" height="10"/><a href="https://example.test"><circle r="5"/></a><foreignObject><video autoplay="autoplay" src="https://example.test/a.mp4"/></foreignObject><script>bad()</script></svg>`
    const { container } = render(
      <SlideThumbnailPreview
        slide={{
          elements: [{ id: 'svg', type: 'svg', x: 0, y: 0, width: 100, height: 100, content }],
        }}
      />
    )
    expect(
      container.querySelector('style,link,audio,video,source,script,foreignObject,a')
    ).toBeNull()
    expect(container.querySelector('svg [onload]')).toBeNull()
    expect(container.querySelector('svg linearGradient stop')?.getAttribute('stop-color')).toBe(
      '#ff0000'
    )
    const gradientId = container.querySelector('svg linearGradient')?.getAttribute('id')
    expect(gradientId).toMatch(/^thumb-.*-svg-ink$/)
    expect(gradientId).not.toBe('ink')
    expect(container.querySelector('svg rect')?.getAttribute('fill')).toBe(`url(#${gradientId})`)
    expect(container.querySelector('svg image')?.getAttribute('href')).toBe(inlineImage)
    expect(screen.getByText('Vector')).toBeTruthy()
  })

  it('isolates SVG IDs between canvas renderer and multiple slide thumbnail previews sharing an element ID', () => {
    const svgContent =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="ink"><stop offset="0%" stop-color="#0ea5e9"/></linearGradient></defs><rect width="40" height="40" fill="url(#ink)"/></svg>'
    const svgElement = {
      id: 'shared-svg',
      type: 'svg',
      x: 0,
      y: 0,
      width: 40,
      height: 40,
      content: svgContent,
    }
    const { container } = render(
      <div>
        <SvgElementRenderer element={svgElement} />
        <SlideThumbnailPreview slide={{ elements: [svgElement] }} />
        <SlideThumbnailPreview slide={{ elements: [svgElement] }} />
      </div>
    )
    const gradients = [...container.querySelectorAll('svg linearGradient')]
    const rects = [...container.querySelectorAll('svg rect')]
    expect(gradients).toHaveLength(3)
    expect(rects).toHaveLength(3)

    const ids = gradients.map((node) => node.getAttribute('id'))
    expect(new Set(ids).size).toBe(3)
    expect(ids[0]).toBe('canvas-shared-svg-ink')
    expect(ids[1]).toMatch(/^thumb-.*-shared-svg-ink$/)
    expect(ids[2]).toMatch(/^thumb-.*-shared-svg-ink$/)
    for (const [index, rect] of rects.entries()) {
      expect(rect.getAttribute('fill')).toBe(`url(#${ids[index]})`)
    }
  })

  it('preserves quoted local SVG url() references across thumbnails while stripping external, mismatched, and HTML style urls', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
      <defs>
        <mask id="mask1"><rect width="80" height="80" fill="#fff"/></mask>
        <clipPath id="clip1"><rect width="40" height="40"/></clipPath>
        <linearGradient id="g1"><stop offset="0%" stop-color="#f00"/></linearGradient>
        <linearGradient id="g2"><stop offset="0%" stop-color="#0f0"/></linearGradient>
      </defs>
      <rect class="quoted" mask='url("#mask1")' clip-path="url('#clip1')" style='fill: url("#g1"); stroke: url(&apos;#g2&apos;)' />
      <rect class="upper" mask='URL( "#mask1" )' />
    </svg>`

    const sanitized = sanitizeThumbnailSvg(svg)
    expect(sanitized).toContain('mask=')
    expect(sanitized).toContain('clip-path=')
    expect(sanitized).toContain('fill: url')
    expect(sanitized).toContain('stroke: url')

    const el = { id: 'qsvg', type: 'svg', x: 0, y: 0, width: 80, height: 80, content: svg }
    const { container } = render(
      <div>
        <SlideThumbnailPreview slide={{ elements: [el] }} />
        <SlideThumbnailPreview slide={{ elements: [el] }} />
      </div>
    )
    const masks = [...container.querySelectorAll('svg mask')]
    const clips = [...container.querySelectorAll('svg clipPath')]
    const g1s = [...container.querySelectorAll('svg linearGradient[id$="-g1"]')]
    const g2s = [...container.querySelectorAll('svg linearGradient[id$="-g2"]')]
    const rects = [...container.querySelectorAll('svg rect[mask]')]
    expect(masks).toHaveLength(2)
    expect(new Set(masks.map((m) => m.getAttribute('id'))).size).toBe(2)
    expect(rects).toHaveLength(4)
    expect(rects[0].getAttribute('mask')).toBe(`url("#${masks[0].getAttribute('id')}")`)
    expect(rects[0].getAttribute('clip-path')).toBe(`url('#${clips[0].getAttribute('id')}')`)
    expect(rects[0].getAttribute('style')).toContain(`url("#${g1s[0].getAttribute('id')}")`)
    expect(rects[0].getAttribute('style')).toContain(`url('#${g2s[0].getAttribute('id')}')`)
    expect(rects[1].getAttribute('mask')).toBe(`url("#${masks[0].getAttribute('id')}")`)
    expect(rects[2].getAttribute('mask')).toBe(`url("#${masks[1].getAttribute('id')}")`)
    expect(rects[2].getAttribute('clip-path')).toBe(`url('#${clips[1].getAttribute('id')}')`)

    const hostileSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
      <defs><linearGradient id="g1"/></defs>
      <rect mask='url("https://evil.test/x.svg#a")' clip-path="url('#m1&quot;)" style='fill: url("javascript:alert(1)"); stroke: url("#g1") url("https://evil.test/x")' />
    </svg>`
    const cleanHostile = sanitizeThumbnailSvg(hostileSvg)
    expect(cleanHostile).not.toBe('')
    expect(cleanHostile).not.toContain('evil.test')
    expect(cleanHostile).not.toContain('javascript:')
    expect(cleanHostile).not.toContain('mask=')
    expect(cleanHostile).not.toContain('clip-path=')
    expect(cleanHostile).not.toContain('style=')

    expect(sanitizeThumbnailHtml(`<p style="background: url('#g1')">Safe</p>`)).toBe('<p>Safe</p>')
  })

  it('fails closed on CSS comments and CSS4 image/src/-moz-element functions in thumbnails while preserving valid local SVG paint', () => {
    for (const style of [
      'background: u/**/rl("https://evil.test/x")',
      'background: url/**/("https://evil.test/x")',
      'background: ex/**/pression(alert(1))',
      'color: red /*;*/; background: url("https://evil.test/x")',
      'color: /*; background: red',
      'background: image("https://evil.test/x")',
      'background: src("https://evil.test/x")',
      'background: -moz-element(#x)',
      'background: -webkit-image-set(url("https://evil.test/x") 1x)',
    ]) {
      expect(sanitizeThumbnailHtml(`<p style='${style}'>Safe</p>`)).toBe('<p>Safe</p>')
    }
    expect(
      sanitizeThumbnailHtml(
        '<p style="color: #112233; background: linear-gradient(#111, #222)">Safe</p>'
      )
    ).toBe('<p style="color: #112233; background: linear-gradient(#111, #222)">Safe</p>')

    for (const attrs of [
      'style=\'fill: u/**/rl("#a")\'',
      'style=\'fill: u/**/rl("https://evil.test/x")\'',
      'style=\'fill: image("https://evil.test/x")\'',
      'style=\'fill: src("https://evil.test/x")\'',
      "style='fill: -moz-element(#x)'",
      'style=\'fill: url("#g1") /*;*/; stroke: url("#g2")\'',
      'fill=\'u/**/rl("https://evil.test/x")\'',
      'fill=\'image("https://evil.test/x")\'',
      'fill=\'src("https://evil.test/x")\'',
      "fill='-moz-element(#x)'",
    ]) {
      expect(
        sanitizeThumbnailSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect ${attrs}/></svg>`)
      ).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')
    }

    const valid = sanitizeThumbnailSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><mask id="mask1"/><clipPath id="clip1"/></defs><rect mask=\'url("#mask1")\' clip-path="url(\'#clip1\')"/></svg>'
    )
    expect(valid).toContain('mask="url(&quot;#mask1&quot;)"')
    expect(valid).toContain('clip-path="url(\'#clip1\')"')
  })
})
