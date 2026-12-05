import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'

const writeFileMock = vi.fn()
const slides = []

vi.mock('pptxgenjs', () => ({
  default: class MockPptx {
    constructor() {
      this.ShapeType = { rect: 'rect', ellipse: 'ellipse', line: 'line' }
      this.ChartType = {
        area: 'area',
        bar: 'bar',
        line: 'line',
        pie: 'pie',
        doughnut: 'doughnut',
        radar: 'radar',
      }
    }

    defineLayout() {}

    addSlide() {
      const slide = {
        addChart: vi.fn(),
        addImage: vi.fn(),
        addNotes: vi.fn(),
        addShape: vi.fn(),
        addTable: vi.fn(),
        addText: vi.fn(),
      }
      slides.push(slide)
      return slide
    }

    async writeFile() {
      return await writeFileMock()
    }
  },
}))

import { exportToPptx } from './exportPptx'

describe('exportPptx', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    slides.length = 0
    writeFileMock.mockReset()
    // JSDOM has no image decoding or canvas rendering; mock only those boundaries.
    vi.stubGlobal(
      'Image',
      class MockImage {
        constructor() {
          this.onload = null
          this.onerror = null
        }
        set src(value) {
          Promise.resolve().then(() => this.onload && this.onload())
        }
        get src() {
          return ''
        }
      }
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('heals server-raster elements missing ids so legacy decks still export', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const posted = JSON.parse(init.body).presentation.slides[0].elements[0]
      return {
        ok: true,
        json: async () => ({ rasters: { [posted.id]: 'data:image/png;base64,html' } }),
      }
    })

    const deck = {
      title: 'Missing raster id',
      slides: [{ elements: [{ type: 'html', content: '<p>Missing id</p>' }] }],
    }
    const warnings = await exportToPptx(deck)

    expect(deck.slides[0].elements[0].id).toEqual(expect.any(String))
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(writeFileMock).toHaveBeenCalledTimes(1)
    expect(warnings).toEqual(expect.arrayContaining([expect.stringContaining('rasterized html')]))
  })

  it('rejects duplicate ids before server-raster mapping can cross-wire elements', async () => {
    await expect(
      exportToPptx({
        title: 'Duplicate raster ids',
        slides: [
          { elements: [{ id: 'duplicate', type: 'html', content: '<p>A</p>' }] },
          { elements: [{ id: 'duplicate', type: 'latex', content: 'x' }] },
        ],
      })
    ).rejects.toThrow(/duplicate element id/)
    expect(writeFileMock).not.toHaveBeenCalled()
  })

  it('rejects native ids that collide with a server-raster target', async () => {
    await expect(
      exportToPptx({
        title: 'Native raster collision',
        slides: [
          { elements: [{ id: 'shared-id', type: 'text', content: '<p>Native</p>' }] },
          { elements: [{ id: 'shared-id', type: 'html', content: '<p>Raster</p>' }] },
        ],
      })
    ).rejects.toThrow(/duplicate element id/)
    expect(writeFileMock).not.toHaveBeenCalled()
  })

  it('allows duplicate native ids when server-raster targets remain unique', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rasters: { 'html-target': 'data:image/png;base64,html' } }),
    })

    const warnings = await exportToPptx({
      title: 'Legacy native duplicate ids',
      slides: [
        {
          elements: [
            {
              id: 'legacy-duplicate',
              type: 'text',
              content: '<p>Legacy text</p>',
              x: 0,
              y: 0,
              width: 200,
              height: 80,
            },
            {
              id: 'html-target',
              type: 'html',
              content: '<div>Raster target</div>',
              x: 220,
              y: 0,
              width: 200,
              height: 80,
            },
          ],
        },
        {
          elements: [
            {
              id: 'legacy-duplicate',
              type: 'image',
              src: 'data:image/png;base64,legacy',
              x: 0,
              y: 100,
              width: 200,
              height: 80,
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual(['Slide 1: rasterized html with server renderer'])
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(writeFileMock).toHaveBeenCalledTimes(1)
  })

  it('exports native shapes without relying on static ShapeType enums', async () => {
    const warnings = await exportToPptx({
      title: 'Runtime enum regression',
      slides: [
        {
          elements: [
            {
              id: 'shape-1',
              type: 'shape',
              shape: 'rounded-rect',
              x: 10,
              y: 20,
              width: 200,
              height: 80,
              fill: '#334155',
              stroke: '#94a3b8',
              borderRadius: 18,
            },
            {
              id: 'line-1',
              type: 'line',
              x: 40,
              y: 160,
              width: 240,
              height: 10,
              stroke: '#ffffff',
            },
            {
              id: 'callout-1',
              type: 'callout',
              x: 320,
              y: 40,
              width: 64,
              height: 64,
              calloutNumber: 3,
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual([])
    expect(writeFileMock).toHaveBeenCalledTimes(1)
    expect(slides).toHaveLength(1)
    expect(slides[0].addShape).toHaveBeenNthCalledWith(1, 'roundRect', expect.any(Object))
    expect(slides[0].addShape).toHaveBeenNthCalledWith(2, 'line', expect.any(Object))
    expect(slides[0].addShape).toHaveBeenNthCalledWith(3, 'ellipse', expect.any(Object))
  })

  it('preserves idless non-line elements when resolving idless connector geometry', async () => {
    await exportToPptx({
      title: 'Idless connector lookup',
      slides: [
        {
          elements: [
            { type: 'text', content: '<p>Keep this text</p>', x: 0, y: 0, width: 200, height: 80 },
            { type: 'line', x: 0, y: 100, width: 200, height: 0, x1: 0, y1: 0, x2: 200, y2: 0 },
          ],
        },
      ],
    })

    expect(slides[0].addText).toHaveBeenCalledTimes(1)
    expect(slides[0].addShape).toHaveBeenCalledWith('line', expect.any(Object))
  })

  it('[cap:export.connector-pptx] flattens resolved connector endpoints to an editable native line with a warning', async () => {
    const warnings = await exportToPptx({
      title: 'Connector export',
      slides: [
        {
          elements: [
            { id: 'target', type: 'shape', shape: 'rect', x: 100, y: 50, width: 80, height: 40 },
            {
              id: 'connector',
              type: 'line',
              x: 10,
              y: 20,
              width: 300,
              height: 100,
              x1: 0,
              y1: 50,
              x2: 300,
              y2: 50,
              connections: { start: { targetId: 'target', anchor: 'e' } },
            },
          ],
        },
      ],
    })

    const nativeLine = slides[0].addShape.mock.calls.find(([type]) => type === 'line')?.[1]
    expect(nativeLine).toBeTruthy()
    expect(nativeLine.x).toBeCloseTo(1.875)
    expect(nativeLine.y).toBeCloseTo(0.7292, 3)
    expect(nativeLine.w).toBeCloseTo(1.3542, 3)
    expect(nativeLine.h).toBe(0)
    expect(slides[0].addImage).not.toHaveBeenCalled()
    expect(warnings.exportReport.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          elementId: 'connector',
          elementType: 'line',
          fallback: 'native-line',
        }),
      ])
    )
  })

  it('[cap:export.layout-pptx] flattens linked layouts into editable native elements without PowerPoint masters', async () => {
    const warnings = await exportToPptx({
      title: 'Layout export',
      layoutMasters: [
        {
          id: 'master',
          name: 'Master',
          fixedElements: [
            { id: 'band', type: 'shape', shape: 'rect', x: 0, y: 0, width: 960, height: 40 },
          ],
          placeholders: [],
        },
      ],
      slides: [
        {
          layoutId: 'master',
          elements: [
            {
              id: 'body',
              type: 'text',
              content: '<p>Editable body</p>',
              x: 80,
              y: 100,
              width: 400,
              height: 80,
            },
          ],
        },
      ],
    })

    expect(slides[0].addShape).toHaveBeenCalledWith('rect', expect.any(Object))
    expect(slides[0].addText).toHaveBeenCalledWith(expect.any(Array), expect.any(Object))
    expect(slides[0].addImage).not.toHaveBeenCalled()
    expect(warnings.exportReport.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          elementId: 'master',
          elementType: 'layout',
          fallback: 'flattened-elements',
        }),
      ])
    )
  })

  it('exports images and native charts without fallback warnings', async () => {
    const warnings = await exportToPptx({
      title: 'Image chart export',
      slides: [
        {
          elements: [
            {
              id: 'image-1',
              type: 'image',
              src: 'data:image/png;base64,abc',
              x: 0,
              y: 0,
              width: 240,
              height: 120,
              objectFit: 'contain',
            },
            {
              id: 'chart-1',
              type: 'chart',
              chartType: 'bar',
              x: 260,
              y: 0,
              width: 260,
              height: 180,
              chartData: {
                labels: ['A', 'B'],
                datasets: [{ label: 'Series', data: [2, 5], color: '#ef4444' }],
              },
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual([])
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({
        data: 'data:image/png;base64,abc',
        sizing: expect.objectContaining({ type: 'contain' }),
      })
    )
    expect(slides[0].addChart).toHaveBeenCalledWith(
      'bar',
      [expect.objectContaining({ name: 'Series', labels: ['A', 'B'], values: [2, 5] })],
      expect.objectContaining({ chartColors: ['EF4444'] })
    )
  })

  it('resolves auto theme colors for native PPTX export', async () => {
    const warnings = await exportToPptx({
      title: 'Auto color export',
      designTokens: {
        colors: {
          bg: '#f8fafc',
          surface: '#e2e8f0',
          accent: '#2563eb',
          accent2: '#7c3aed',
          text: '#111827',
          muted: '#64748b',
        },
      },
      slides: [
        {
          background: { type: 'none' },
          elements: [
            {
              id: 'text-1',
              type: 'text',
              content: '<p>Hello</p>',
              textColor: 'auto',
              x: 0,
              y: 0,
              width: 100,
              height: 40,
            },
            {
              id: 'shape-1',
              type: 'shape',
              shape: 'rect',
              fill: 'auto',
              stroke: 'auto',
              textColor: 'auto',
              text: 'Shape',
              x: 0,
              y: 60,
              width: 100,
              height: 40,
            },
            {
              id: 'line-1',
              type: 'line',
              stroke: 'auto',
              x: 0,
              y: 120,
              width: 100,
              height: 10,
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual([])
    expect(slides[0].background).toEqual({ color: 'F8FAFC' })
    expect(slides[0].addText).toHaveBeenNthCalledWith(
      1,
      expect.any(Array),
      expect.objectContaining({ color: '111827' })
    )
    expect(slides[0].addShape).toHaveBeenNthCalledWith(
      1,
      'rect',
      expect.objectContaining({
        fill: expect.objectContaining({ color: '2563EB' }),
        line: expect.objectContaining({ color: '7C3AED' }),
      })
    )
    expect(slides[0].addText).toHaveBeenNthCalledWith(
      2,
      'Shape',
      expect.objectContaining({ color: '111827' })
    )
    expect(slides[0].addShape).toHaveBeenNthCalledWith(
      2,
      'line',
      expect.objectContaining({ line: expect.objectContaining({ color: '111827' }) })
    )
  })

  it('resolves auto theme colors for rasterized PPTX fallbacks', async () => {
    const warnings = await exportToPptx({
      title: 'Auto raster color export',
      designTokens: {
        colors: {
          bg: '#f8fafc',
          surface: '#e2e8f0',
          accent: '#2563eb',
          accent2: '#7c3aed',
          text: '#111827',
          muted: '#64748b',
        },
      },
      slides: [
        {
          elements: [
            {
              id: 'icon-1',
              type: 'icon',
              iconName: 'Star',
              iconColor: 'auto',
              x: 0,
              y: 0,
              width: 24,
              height: 24,
            },
          ],
        },
      ],
    })

    expect(warnings).toContain('Slide 1: rasterized icon for PPTX export')
    const imageArg = slides[0].addImage.mock.calls[0][0]
    const svg = globalThis.atob(imageArg.data.split(',')[1])
    expect(svg).toContain('stroke="#111827"')
    expect(svg).not.toContain('stroke="auto"')
  })

  it('inserts one visible placeholder warning when QR rasterization rejects', async () => {
    vi.spyOn(QRCode, 'toDataURL').mockRejectedValueOnce(new Error('QR payload is too large'))

    const warnings = await exportToPptx({
      title: 'QR fallback export',
      slides: [
        {
          elements: [
            {
              id: 'qr-1',
              type: 'qrcode',
              qrData: 'too-large',
              x: 10,
              y: 20,
              width: 160,
              height: 160,
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual(['Slide 1: inserted placeholder for qrcode'])
    expect(warnings.exportReport.warningCount).toBe(1)
    expect(warnings.exportReport.warnings[0]).toEqual(
      expect.objectContaining({
        elementId: 'qr-1',
        elementType: 'qrcode',
        fallback: 'placeholder',
        severity: 'warning',
      })
    )
    expect(slides[0].addShape).toHaveBeenCalledWith('rect', expect.any(Object))
  })

  it('inserts a placeholder when an unsupported element cannot be rasterized', async () => {
    const warnings = await exportToPptx({
      title: 'Fallback export',
      slides: [
        {
          elements: [
            {
              id: 'audio-1',
              type: 'audio',
              x: 10,
              y: 20,
              width: 200,
              height: 80,
            },
          ],
        },
      ],
    })

    expect(warnings).toContain('Slide 1: inserted placeholder for audio')
    expect(warnings.exportReport).toEqual({
      surface: 'pptx-export',
      warningCount: 1,
      warnings: [
        expect.objectContaining({
          elementId: 'audio-1',
          elementType: 'audio',
          control: 'audio-source-playback',
          surface: 'pptx-export',
          matrixRowId: 'audio.audio-source-playback.pptx-export',
          severity: 'warning',
          fallback: 'placeholder',
          slideNumber: 1,
        }),
      ],
    })
    expect(slides[0].addShape).toHaveBeenCalledWith('rect', expect.any(Object))
    expect(slides[0].addText).toHaveBeenCalledWith(
      'Audio preview unavailable',
      expect.objectContaining({ fit: 'shrink' })
    )
  })

  it('[cap:element.code depth:export] keeps code readable and warns when walkthrough semantics are static', async () => {
    const warnings = await exportToPptx({
      title: 'Code walkthrough export',
      slides: [
        {
          elements: [
            {
              id: 'code-1',
              type: 'code',
              x: 10,
              y: 20,
              width: 320,
              height: 180,
              content: 'const a = 1\nreturn a',
              language: 'javascript',
              walkthroughSteps: [{ label: 'Return', startLine: 2, endLine: 2 }],
              defaultStepIndex: 0,
            },
          ],
        },
      ],
    })

    expect(slides[0].addText).toHaveBeenCalledWith(
      'const a = 1\nreturn a',
      expect.objectContaining({ fontFace: 'Courier New' })
    )
    expect(warnings).toContain('Slide 1: code walkthrough steps exported as static readable code')
    expect(warnings.exportReport.warnings[0]).toEqual(
      expect.objectContaining({
        elementId: 'code-1',
        elementType: 'code',
        control: 'code-walkthrough-controls',
        matrixRowId: 'code.code-walkthrough-controls.pptx-export',
        fallback: 'static-code',
      })
    )
  })

  it('[cap:element.html depth:export] reports Mermaid PPTX fallback with the Mermaid matrix row', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rasters: { 'mermaid-1': 'data:image/png;base64,mermaid' } }),
    })
    const warnings = await exportToPptx({
      title: 'Mermaid fallback export',
      slides: [
        {
          elements: [
            {
              id: 'mermaid-1',
              type: 'html',
              embedKind: 'mermaid',
              mermaidSource: 'flowchart TD\nA-->B',
              x: 10,
              y: 20,
              width: 320,
              height: 180,
            },
          ],
        },
      ],
    })

    expect(warnings.exportReport.warnings[0]).toEqual(
      expect.objectContaining({
        elementId: 'mermaid-1',
        elementType: 'html',
        control: 'mermaid-authoring',
        matrixRowId: 'html.mermaid-authoring.pptx-export',
        fallback: 'server-raster',
      })
    )
  })

  it('[cap:element.html depth:export] reports STEM simulation PPTX fallback matrix row', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rasters: { 'stem-1': 'data:image/png;base64,stem' } }),
    })
    const warnings = await exportToPptx({
      title: 'STEM fallback export',
      slides: [
        {
          elements: [
            {
              id: 'stem-1',
              type: 'html',
              embedKind: 'stem-simulation',
              provider: 'desmos',
              sourceUrl: 'https://www.desmos.com/calculator/calc123',
              content: '<iframe src="https://www.desmos.com/calculator/calc123"></iframe>',
              x: 10,
              y: 20,
              width: 320,
              height: 180,
            },
          ],
        },
      ],
    })

    expect(warnings.exportReport.warnings[0]).toEqual(
      expect.objectContaining({
        elementId: 'stem-1',
        elementType: 'html',
        control: 'stem-simulation-embed-presets',
        matrixRowId: 'html.stem-simulation-embed-presets.pptx-export',
        fallback: 'server-raster',
      })
    )
  })

  it('warns when gradient backgrounds cannot be rasterized', { timeout: 60000 }, async () => {
    vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
    vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id))
    const warnings = await exportToPptx({
      title: 'Gradient fallback',
      slides: [
        {
          background: { type: 'gradient', gradient: 'linear-gradient(90deg, #111827, #f8fafc)' },
          elements: [],
        },
      ],
    })

    expect(warnings).toContain('Slide 1: background fallback used during PPTX export')
    expect(warnings.exportReport.warnings[0]).toEqual(
      expect.objectContaining({
        elementId: 'slide-1-background',
        elementType: 'slide-background',
        control: 'slide-background-export',
        matrixRowId: 'slide-background.slide-background-export.pptx-export',
        fallback: 'background-color',
      })
    )
    expect(slides[0].background).toEqual({ color: '1E1E2E' })
  })

  it('intentionally rasterizes polar area charts with the matrix chart row id', async () => {
    const warnings = await exportToPptx({
      title: 'Unsupported chart fallback',
      slides: [
        {
          elements: [
            {
              id: 'chart-polar',
              type: 'chart',
              chartType: 'polarArea',
              x: 20,
              y: 20,
              width: 300,
              height: 180,
              chartData: {
                labels: ['A', 'B'],
                datasets: [{ label: 'Series', data: [1, 2] }],
              },
            },
          ],
        },
      ],
    })

    expect(warnings.exportReport.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          elementId: 'chart-polar',
          elementType: 'chart',
          control: 'chart-data-options',
          matrixRowId: 'chart.chart-data-options.pptx-export',
          fallback: expect.stringMatching(/^(client-raster|placeholder)$/),
          severity: 'warning',
        }),
      ])
    )
    expect(warnings).not.toEqual(
      expect.arrayContaining([expect.stringContaining('chart export failed')])
    )
  })

  it('keeps rotated tables native and reports the accepted rotation limit', async () => {
    const warnings = await exportToPptx({
      title: 'Rotated table',
      slides: [
        {
          elements: [
            {
              id: 'table-rotation',
              type: 'table',
              rotation: 15,
              x: 20,
              y: 20,
              width: 300,
              height: 120,
              data: [['Native table']],
            },
          ],
        },
      ],
    })

    expect(slides[0].addTable).toHaveBeenCalledTimes(1)
    expect(slides[0].addImage).not.toHaveBeenCalled()
    expect(warnings.exportReport.warnings).toEqual([
      expect.objectContaining({
        elementId: 'table-rotation',
        elementType: 'table',
        control: 'table-layout-rotation',
        matrixRowId: 'table.table-layout-rotation.pptx-export',
        fallback: 'native-table-unrotated',
        severity: 'warning',
      }),
    ])
  })

  it('keeps native elements editable while using server rasters for HTML and LaTeX', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rasters: {
          'html-1': 'data:image/png;base64,html',
          'latex-1': 'data:image/png;base64,latex',
        },
      }),
    })

    const warnings = await exportToPptx({
      title: 'Hybrid export',
      slides: [
        {
          elements: [
            {
              id: 'text-1',
              type: 'text',
              content: '<p>Editable</p>',
              x: 0,
              y: 0,
              width: 200,
              height: 80,
            },
            {
              id: 'html-1',
              type: 'html',
              content: '<div>HTML</div>',
              x: 220,
              y: 0,
              width: 200,
              height: 80,
            },
            {
              id: 'latex-1',
              type: 'latex',
              content: String.raw`x^2`,
              x: 440,
              y: 0,
              width: 200,
              height: 80,
            },
          ],
        },
      ],
    })

    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/presentations/raster-elements',
      expect.objectContaining({ method: 'POST' })
    )
    expect(slides[0].addText).toHaveBeenCalledWith(expect.any(Array), expect.any(Object))
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({ data: 'data:image/png;base64,html' })
    )
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({ data: 'data:image/png;base64,latex' })
    )
    expect(warnings).toEqual([
      'Slide 1: rasterized html with server renderer',
      'Slide 1: rasterized latex with server renderer',
    ])
  })

  it('keeps ordinary images editable and rasterizes safe filtered images with their frame metadata', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rasters: { 'filtered-image': 'data:image/png;base64,filtered' },
      }),
    })

    const warnings = await exportToPptx({
      title: 'Image visual fallback',
      slides: [
        {
          elements: [
            {
              id: 'native-image',
              type: 'image',
              src: 'data:image/png;base64,native',
              x: 0,
              y: 0,
              width: 200,
              height: 100,
              alt: 'Editable image',
            },
            {
              id: 'filtered-image',
              type: 'image',
              src: 'data:image/png;base64,source',
              x: 240,
              y: 20,
              width: 300,
              height: 180,
              rotation: 27,
              opacity: 0.65,
              alt: 'Filtered image',
              filterBrightness: 120,
            },
          ],
        },
      ],
    })

    const requestBody = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
    expect(requestBody.presentation.slides[0].elements.map((element) => element.id)).toEqual([
      'native-image',
      'filtered-image',
    ])
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({ data: 'data:image/png;base64,native', altText: 'Editable image' })
    )
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({
        data: 'data:image/png;base64,filtered',
        rotate: 27,
        transparency: 35,
        altText: 'Filtered image',
      })
    )
    expect(warnings).toEqual([
      'Slide 1: rasterized image to preserve CSS filters or rounded corners',
    ])
    expect(warnings.exportReport.warnings).toEqual([
      expect.objectContaining({
        elementId: 'filtered-image',
        elementType: 'image',
        control: 'media-source-and-fit',
        fallback: 'server-raster',
      }),
    ])
  })

  it('does not request a server raster for external image URLs', async () => {
    globalThis.fetch = vi.fn()

    const warnings = await exportToPptx({
      title: 'External image policy',
      slides: [
        {
          elements: [
            {
              id: 'remote-image',
              type: 'image',
              src: 'https://example.com/image.png',
              x: 0,
              y: 0,
              width: 200,
              height: 100,
              borderRadius: 16,
            },
          ],
        },
      ],
    })

    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(slides[0].addImage).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'https://example.com/image.png' })
    )
    expect(warnings).toEqual([
      'Slide 1: image CSS filters or rounded corners could not be rasterized; exported as a native image',
    ])
    expect(warnings.exportReport.warnings[0]).toMatchObject({
      elementId: 'remote-image',
      fallback: 'native-image-effect-limit',
    })
  })

  it('omits hidden elements from client PPTX export output', async () => {
    const warnings = await exportToPptx({
      title: 'Hidden client export',
      slides: [
        {
          elements: [
            {
              id: 'visible-text',
              type: 'text',
              content: '<p>Visible PPTX marker</p>',
              x: 0,
              y: 0,
              width: 200,
              height: 80,
            },
            {
              id: 'hidden-text',
              type: 'text',
              hidden: true,
              content: '<p>Hidden PPTX marker</p>',
              x: 0,
              y: 100,
              width: 200,
              height: 80,
            },
          ],
        },
      ],
    })

    expect(warnings).toEqual([])
    expect(slides).toHaveLength(1)
    expect(slides[0].addText).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(slides[0].addText.mock.calls)).toContain('Visible PPTX marker')
    expect(JSON.stringify(slides[0].addText.mock.calls)).not.toContain('Hidden PPTX marker')
  })

  it('ignores hidden HTML and LaTeX elements during server raster pre-pass', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rasters: {
          'html-visible': 'data:image/png;base64,html',
        },
      }),
    })

    const warnings = await exportToPptx({
      title: 'Hidden raster pre-pass',
      slides: [
        {
          elements: [
            {
              id: 'html-visible',
              type: 'html',
              content: '<div>Visible HTML</div>',
              x: 0,
              y: 0,
              width: 200,
              height: 80,
            },
            {
              id: 'html-hidden',
              type: 'html',
              hidden: true,
              content: '<div>Hidden HTML</div>',
              x: 0,
              y: 100,
              width: 200,
              height: 80,
            },
            {
              id: 'latex-hidden',
              type: 'latex',
              hidden: true,
              content: String.raw`x^2`,
              x: 0,
              y: 200,
              width: 200,
              height: 80,
            },
          ],
        },
      ],
    })

    const requestBody = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
    const requestedIds = requestBody.presentation.slides[0].elements.map((element) => element.id)

    expect(requestedIds).toEqual(['html-visible'])
    expect(warnings).toEqual(['Slide 1: rasterized html with server renderer'])
    expect(slides[0].addImage).toHaveBeenCalledTimes(1)
  })

  it('flattens vertical child slides in order and includes child raster elements in the pre-pass', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rasters: { 'child-html': 'data:image/png;base64,child' } }),
    })

    await exportToPptx({
      title: 'Vertical export',
      slides: [
        {
          id: 'parent',
          elements: [
            {
              id: 'parent-text',
              type: 'text',
              content: '<p>Parent</p>',
              x: 10,
              y: 10,
              width: 200,
              height: 60,
            },
          ],
          children: [
            {
              id: 'child',
              elements: [
                {
                  id: 'child-html',
                  type: 'html',
                  content: '<p>Child</p>',
                  x: 20,
                  y: 20,
                  width: 240,
                  height: 120,
                },
              ],
              notes: 'Child notes',
            },
          ],
        },
      ],
    })

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    const requestBody = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
    expect(requestBody.presentation.slides[1].elements).toHaveLength(1)
    expect(slides).toHaveLength(2)
    expect(slides[0].addText).toHaveBeenCalled()
    expect(slides[1].addImage).toHaveBeenCalledWith(
      expect.objectContaining({ data: 'data:image/png;base64,child' })
    )
    expect(slides[1].addNotes).toHaveBeenCalledWith('Child notes')
  })

  it('converts rounded-rect borderRadius from CSS px to inches before computing rectRadius', async () => {
    await exportToPptx({
      title: 'Rounded rect radius units',
      resolution: { width: 960, height: 540 },
      slides: [
        {
          elements: [
            {
              id: 'subtle',
              type: 'shape',
              shape: 'rounded-rect',
              x: 10,
              y: 20,
              width: 200,
              height: 80,
              borderRadius: 18,
            },
            {
              id: 'small',
              type: 'shape',
              shape: 'rounded-rect',
              x: 10,
              y: 120,
              width: 200,
              height: 80,
              borderRadius: 4,
            },
            {
              id: 'pill',
              type: 'shape',
              shape: 'rounded-rect',
              x: 10,
              y: 220,
              width: 200,
              height: 80,
              borderRadius: 80,
            },
          ],
        },
      ],
    })

    const calls = slides[0].addShape.mock.calls
    expect(calls[0][0]).toBe('roundRect')
    expect(calls[0][1].rectRadius).toBeCloseTo(0.45, 2)
    expect(calls[1][1].rectRadius).toBeCloseTo(0.1, 2)
    expect(calls[2][1].rectRadius).toBe(1)

    const { addShapeElement } = await import('./export-pptx-basic-renderers')
    const directSlide = { addShape: vi.fn(), addText: vi.fn() }
    addShapeElement(
      directSlide,
      { shape: 'rounded-rect', width: 200, height: 80, borderRadius: 18 },
      { x: 0, y: 0, w: 2.0833, h: 0.8333 }
    )
    expect(directSlide.addShape.mock.calls[0][1].rectRadius).toBeCloseTo(0.45, 2)
  })

  it('exports SmartArt diagram, semantic chartDocument, and OMML textbox without grey placeholders or silent drops', async () => {
    const ommlEquation = {
      schemaVersion: 1,
      root: {
        componentId: 'eq-root',
        namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
        type: 'oMath',
        attributes: [],
        children: [
          {
            componentId: 'eq-r1',
            namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
            type: 'r',
            attributes: [],
            children: [
              {
                componentId: 'eq-t1',
                namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
                type: 't',
                attributes: [],
                children: [],
                text: 'E=mc',
              },
            ],
          },
          {
            componentId: 'eq-sup',
            namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
            type: 'sSup',
            attributes: [],
            children: [
              {
                componentId: 'eq-base',
                namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
                type: 'e',
                attributes: [],
                children: [],
              },
              {
                componentId: 'eq-exp',
                namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
                type: 'sup',
                attributes: [],
                children: [
                  {
                    componentId: 'eq-exp-t',
                    namespaceUri: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
                    type: 't',
                    attributes: [],
                    children: [],
                    text: '2',
                  },
                ],
              },
            ],
          },
        ],
      },
    }

    const warnings = await exportToPptx({
      title: 'Semantic PPTX-C1 fidelity',
      pptxSemantic: {
        schemaVersion: 1,
        definitions: {
          'def-omml-text': {
            id: 'def-omml-text',
            kind: 'shape',
            content: {
              textDocument: {
                schemaVersion: 1,
                componentId: 'tb-1',
                paragraphs: [
                  {
                    componentId: 'p-1',
                    runs: [
                      { componentId: 'r-1', kind: 'text', text: 'Energy: ' },
                      { componentId: 'r-2', kind: 'equation', ommlDocument: ommlEquation },
                    ],
                  },
                ],
              },
            },
          },
        },
        instances: {
          'inst-omml-text': {
            id: 'inst-omml-text',
            slideId: 's1',
            definitionId: 'def-omml-text',
            overrides: {},
          },
        },
      },
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: 'diag-1',
              type: 'diagram',
              x: 20,
              y: 20,
              width: 320,
              height: 120,
              smartArtDocument: {
                schemaVersion: 1,
                componentId: 'sa-1',
                points: [
                  { componentId: 'sa-doc', modelId: '0', type: 'doc', properties: [] },
                  {
                    componentId: 'sa-n1',
                    modelId: '1',
                    type: 'node',
                    properties: [],
                    textDocument: {
                      schemaVersion: 1,
                      componentId: 'sa-t1',
                      paragraphs: [
                        {
                          componentId: 'sa-p1',
                          runs: [{ componentId: 'sa-r1', kind: 'text', text: 'Step 1' }],
                        },
                      ],
                    },
                  },
                ],
                connections: [],
                relationships: [],
              },
            },
            {
              id: 'chart-sem-1',
              type: 'chart',
              x: 360,
              y: 20,
              width: 360,
              height: 220,
              chartDocument: {
                schemaVersion: 1,
                source: { partUri: 'ppt/charts/chart1.xml', ownerDefinitionId: 'chart-sem-1' },
                options: {},
                plots: [
                  {
                    id: 'plot-1',
                    family: 'barChart',
                    axisIds: ['1', '2'],
                    options: {},
                    series: [
                      {
                        id: 's1',
                        index: 0,
                        order: 0,
                        options: {},
                        data: {
                          tx: { kind: 'text', value: 'Sales' },
                          cat: {
                            kind: 'strRef',
                            cache: {
                              count: 2,
                              points: [
                                { index: 0, value: '2025' },
                                { index: 1, value: '2026' },
                              ],
                            },
                          },
                          val: {
                            kind: 'numRef',
                            cache: {
                              count: 2,
                              points: [
                                { index: 0, value: 12 },
                                { index: 1, value: 24 },
                              ],
                            },
                          },
                        },
                      },
                    ],
                  },
                ],
                axes: [
                  { id: '1', kind: 'catAx', options: { axPos: 'b' }, scaling: {} },
                  { id: '2', kind: 'valAx', options: { axPos: 'l' }, scaling: {} },
                ],
              },
            },
            {
              id: 'text-omml-1',
              type: 'text',
              pptxInstanceId: 'inst-omml-text',
              x: 20,
              y: 180,
              width: 320,
              height: 60,
            },
          ],
        },
      ],
    })

    expect(slides[0].addImage).toHaveBeenCalledTimes(1)
    expect(slides[0].addImage.mock.calls[0][0].data).toMatch(
      /^data:image\/(?:png|svg\+xml);base64,/
    )
    expect(slides[0].addChart).toHaveBeenCalledTimes(1)
    expect(slides[0].addChart.mock.calls[0][0]).toBe('bar')
    expect(slides[0].addChart.mock.calls[0][1]).toEqual([
      { name: 'Sales', labels: ['2025', '2026'], values: [12, 24] },
    ])
    expect(slides[0].addText).toHaveBeenCalledTimes(1)
    const exportedText = JSON.stringify(slides[0].addText.mock.calls[0][0])
    expect(exportedText).toContain('Energy: ')
    expect(exportedText).toContain('E=mc^2')
    expect(warnings.join('\n')).not.toContain('placeholder for diagram')
    expect(warnings.join('\n')).not.toContain('export failed')
  })
})
