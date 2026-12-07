import { afterEach, describe, expect, it, vi } from 'vitest'
import renderers from './element-renderers.js'
import chartOptions from './chart-authoring-options.js'
import htmlGenerator from './htmlGenerator.js'
import { generateOfflineHTML } from '../../client/src/utils/offlineExport.js'
import { JSDOM } from 'jsdom'

const { renderElement } = renderers
const { resolveChartAuthoringOptions } = chartOptions
const { generateRevealHTML } = htmlGenerator
const { DOMParser } = new JSDOM('').window

function textElement(overrides = {}) {
  return {
    id: 'text-1',
    type: 'text',
    x: 0,
    y: 0,
    width: 200,
    height: 80,
    zIndex: 1,
    content: '<p>Hello</p>',
    fontSize: 24,
    ...overrides,
  }
}

describe('shared text element rendering', () => {
  it('renders imported PowerPoint text insets in canvas pixels', () => {
    const html = renderElement(
      textElement({
        _pptxImportMeta: {
          fitFontSizePx: 24,
          textInsetsUnit: 'px',
          textInsets: { left: 7.2, right: 7.2, top: 3.6, bottom: 3.6 },
        },
      }),
      {}
    )

    expect(html).toContain('padding:3.6px 7.2px 3.6px 7.2px;')
  })

  it('keeps editor-created text padding unchanged', () => {
    const html = renderElement(textElement(), {})

    expect(html).toContain('padding:8px 12px;')
  })
  it('allows no-autofit imported text to overflow its PowerPoint box', () => {
    const html = renderElement(
      textElement({
        _pptxImportMeta: { textFit: 'wrap', version: 1 },
      }),
      {}
    )

    expect(html).toContain('overflow:visible;')
    expect(html).not.toContain('overflow:hidden;')
  })
})

describe('shared media accessibility rendering', () => {
  it('renders decorative images silently and associates non-decorative long descriptions', () => {
    const decorative = renderElement(
      {
        id: 'image-1',
        type: 'image',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        decorative: true,
        alt: 'ignored',
        src: '/uploads/a.png',
      },
      {}
    )
    const descriptive = renderElement(
      {
        id: 'image-2',
        type: 'image',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        alt: 'Chart',
        longDescription: 'Detailed chart',
        src: '/uploads/a.png',
      },
      {}
    )
    expect(decorative).toContain('alt=""')
    expect(descriptive).toContain('aria-describedby="image-description-')
    expect(descriptive).toContain('Detailed chart')
  })

  it('renders safe normalized media tracks and transcript metadata', () => {
    const html = renderElement(
      {
        id: 'video-1',
        type: 'video',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        src: '/uploads/a.mp4',
        tracks: [
          { src: '/uploads/a.vtt', srcLang: 'en', label: 'English', default: true },
          { src: 'javascript:bad' },
        ],
        transcript: 'Transcript',
      },
      {}
    )
    const document = new DOMParser().parseFromString(html, 'text/html')
    const track = document.querySelector('track')
    expect(track.getAttribute('src')).toBe('http://localhost:3000/uploads/a.vtt')
    expect(track.getAttribute('kind')).toBe('captions')
    expect(track.getAttribute('srclang')).toBe('en')
    expect(track.hasAttribute('default')).toBe(true)
    expect(document.querySelectorAll('track')).toHaveLength(1)
    expect(document.querySelector('video').querySelector('script')).toBeNull()
  })
})

describe('Reveal Mermaid rendering', () => {
  it('keeps local Mermaid assets resolvable in an embedded presentation', () => {
    const html = renderElement(
      {
        id: 'diagram-1',
        type: 'html',
        embedKind: 'mermaid',
        mermaidSource: 'graph TD; A-->B',
        x: 0,
        y: 0,
        width: 400,
        height: 200,
      },
      {}
    )

    expect(html).toContain('srcdoc="')
    expect(html).toContain('/vendor/mermaid/mermaid.min.js')
    expect(html).not.toContain('src="data:text/html')
    expect(html).not.toContain('data-html-embed')
  })
})

describe('Wave 2 shared element renderers', () => {
  const base = { id: 'el-w2', x: 0, y: 0, width: 400, height: 240, zIndex: 1 }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders non-TikZ LaTeX tabular environments as HTML tables with inline KaTeX spans', () => {
    const tex =
      '\\begin{tabular}{lr}\\toprule Item & Formula \\\\ \\midrule Force & $F=ma$ \\\\ \\bottomrule\\end{tabular}'
    const presentHtml = renderElement({ ...base, type: 'latex', content: tex }, {}, {})
    const printHtml = renderElement(
      { ...base, type: 'latex', content: tex },
      {},
      { forPrint: true }
    )
    for (const html of [presentHtml, printHtml]) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      expect(doc.querySelector('.ns-latex-table table')).not.toBeNull()
      expect(doc.querySelector('span[data-math-latex="F=ma"]')).not.toBeNull()
      expect(doc.querySelector('span[data-math-display="true"]')).toBeNull()
    }
  })

  it('deterministically scopes SVG IDs per element id to prevent cross-element collisions', () => {
    const svg =
      '<svg viewBox="0 0 10 10"><defs><linearGradient id="grad"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect fill="url(#grad)" width="10" height="10"/></svg>'
    const a1 = renderElement({ ...base, id: 'svg-alpha', type: 'svg', content: svg }, {}, {})
    const a2 = renderElement({ ...base, id: 'svg-alpha', type: 'svg', content: svg }, {}, {})
    const b = renderElement({ ...base, id: 'svg-beta', type: 'svg', content: svg }, {}, {})
    expect(a1).toBe(a2)
    const idA = a1.match(/<linearGradient id="([^"]+)"/)?.[1]
    const idB = b.match(/<linearGradient id="([^"]+)"/)?.[1]
    expect(idA).toBeTruthy()
    expect(idB).toBeTruthy()
    expect(idA).not.toBe(idB)
    expect(a1).toContain(`fill="url(#${idA})"`)
    expect(b).toContain(`fill="url(#${idB})"`)
  })

  it('gates injectEmbedRuntime strictly on non-print non-mermaid html with htmlDependencies', () => {
    const localDeps = { network: false, offlineCapable: true, resources: [], dynamicResources: [] }
    const withDeps = renderElement(
      {
        ...base,
        id: 'embed-1',
        type: 'html',
        content: '<p>Interactive</p>',
        htmlDependencies: localDeps,
      },
      {},
      { lang: 'vi' }
    )
    const docWith = new DOMParser().parseFromString(withDeps, 'text/html')
    const outerFrame = docWith.querySelector('iframe')
    expect(outerFrame.getAttribute('data-html-embed')).toBe('embed-1')
    const wrapperDoc = new DOMParser().parseFromString(
      outerFrame.getAttribute('srcdoc'),
      'text/html'
    )
    const childSrcdoc = wrapperDoc.querySelector('iframe').getAttribute('srcdoc')
    expect(childSrcdoc).toContain('data-navslides-embed-runtime="true"')
    expect(childSrcdoc).toContain('"lang":"vi"')

    const plain = renderElement(
      { ...base, id: 'plain-1', type: 'html', content: '<p>Plain</p>' },
      {},
      {}
    )
    expect(plain).not.toContain('data-html-embed')
    const plainWrapper = new DOMParser().parseFromString(
      new DOMParser()
        .parseFromString(plain, 'text/html')
        .querySelector('iframe')
        .getAttribute('srcdoc'),
      'text/html'
    )
    expect(plainWrapper.querySelector('iframe').getAttribute('srcdoc')).not.toContain(
      'data-navslides-embed-runtime'
    )

    const printHtml = renderElement(
      {
        ...base,
        id: 'embed-1',
        type: 'html',
        content: '<p>Interactive</p>',
        htmlDependencies: localDeps,
      },
      {},
      { forPrint: true }
    )
    expect(printHtml).not.toContain('data-html-embed')
    expect(
      decodeURIComponent(
        new DOMParser()
          .parseFromString(printHtml, 'text/html')
          .querySelector('iframe')
          .getAttribute('data-pdf-iframe')
      )
    ).not.toContain('data-navslides-embed-runtime')
  })

  it('supports waterfall, horizontal, and stacked100 charts in options and renderChart', () => {
    const wfEl = {
      ...base,
      type: 'chart',
      chartType: 'waterfall',
      chartData: {
        labels: ['Start', 'Up', 'Down', 'Net Total'],
        datasets: [{ label: 'ARR', data: [100, 40, -25, 115] }],
      },
    }
    expect(resolveChartAuthoringOptions(wfEl)).toMatchObject({ waterfall: true, stacked100: false })
    const wfPrint = renderElement(wfEl, {}, { forPrint: true })
    const wfCfg = JSON.parse(
      new DOMParser()
        .parseFromString(wfPrint, 'text/html')
        .querySelector('canvas')
        .getAttribute('data-chart-config')
    )
    expect(wfCfg.type).toBe('bar')
    expect(wfCfg.data.datasets[0].data).toEqual([
      [0, 100],
      [100, 140],
      [140, 115],
      [0, 115],
    ])
    expect(wfCfg.data.datasets[0].backgroundColor).toEqual([
      '#6366f1',
      '#22c55e',
      '#ef4444',
      '#6366f1',
    ])

    const wfIframeDoc = new DOMParser().parseFromString(
      renderElement({ ...wfEl, chartType: 'bar', waterfall: true }, {}, {}),
      'text/html'
    )
    expect(wfIframeDoc.querySelector('iframe').getAttribute('srcdoc')).toContain('type:"bar"')

    const hStackEl = {
      ...base,
      type: 'chart',
      chartType: 'bar',
      horizontal: true,
      stacked100: true,
      axisTitles: { category: 'Team', value: 'Share %' },
      chartData: {
        labels: ['A'],
        datasets: [
          { label: 'X', data: [1] },
          { label: 'Y', data: [3] },
        ],
      },
    }
    const hOpts = resolveChartAuthoringOptions(hStackEl)
    expect(hOpts).toMatchObject({
      horizontal: true,
      stacked100: true,
      stacked: true,
      indexAxis: 'y',
    })
    expect(hOpts.valueAxis.max).toBe(100)

    const hPrintCfg = JSON.parse(
      new DOMParser()
        .parseFromString(renderElement(hStackEl, {}, { forPrint: true }), 'text/html')
        .querySelector('canvas')
        .getAttribute('data-chart-config')
    )
    expect(hPrintCfg.options.indexAxis).toBe('y')
    expect(hPrintCfg.options.scales.x.stacked).toBe(true)
    expect(hPrintCfg.options.scales.x.max).toBe(100)
    expect(hPrintCfg.options.scales.x.title.text).toBe('Share %')
    expect(hPrintCfg.options.scales.y.stacked).toBe(true)
    expect(hPrintCfg.options.scales.y.title.text).toBe('Team')
    expect(hPrintCfg.data.datasets.map((d) => d.data[0])).toEqual([25, 75])

    const hIframeSrcdoc = new DOMParser()
      .parseFromString(renderElement(hStackEl, {}, {}), 'text/html')
      .querySelector('iframe')
      .getAttribute('srcdoc')
    expect(hIframeSrcdoc).toContain('indexAxis:"y"')
  })

  it('closes portable exported HTML cleanly through generateOfflineHTML', async () => {
    const deck = {
      id: 'portable-check',
      title: 'Deck',
      lang: 'en',
      languages: ['ar'],
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: 't1',
              type: 'text',
              x: 10,
              y: 10,
              width: 200,
              height: 60,
              content: '<p>Hello</p>',
              i18n: { ar: { content: { t: '<p>مرحبا</p>', s: '7e1e62a0' } } },
            },
            {
              id: 'h-plain',
              type: 'html',
              x: 10,
              y: 80,
              width: 200,
              height: 60,
              content: '<p>Static HTML</p>',
            },
            {
              id: 'h-dep',
              type: 'html',
              x: 10,
              y: 150,
              width: 200,
              height: 60,
              content: '<button>Go</button><script>window.ok=Boolean(window.navslides);</script>',
              htmlDependencies: {
                network: false,
                offlineCapable: true,
                resources: [],
                dynamicResources: [],
              },
            },
          ],
        },
      ],
    }
    const html = generateRevealHTML(deck, { portable: true, lang: 'ar' })
    const offline = await generateOfflineHTML(html, {
      generatedDocument: true,
      baseUrl: 'https://slides.example.test/',
      fetch: async (url) =>
        String(url).endsWith('.css')
          ? new globalThis.Response('body{}', { headers: { 'content-type': 'text/css' } })
          : new globalThis.Response('window.Reveal=window.Reveal||{initialize(){},on(){}};', {
              headers: { 'content-type': 'text/javascript' },
            }),
    })
    expect(offline).toContain('<html lang="ar"')
    expect(offline).not.toContain('ns-lang-switcher')
    expect(offline).not.toMatch(/https?:\/\/cdn\./i)
  })
})
