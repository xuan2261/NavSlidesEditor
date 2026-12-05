// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import {
  buildChartSrcdoc,
  clearPptxRasterAssetCaches,
  inlineCaptureAssets,
  renderElementFallbackDataUri,
  resolveKnownVendorPath,
} from './export-pptx-raster'

describe('export-pptx-raster', () => {
  afterEach(() => {
    clearPptxRasterAssetCaches()
    vi.restoreAllMocks()
  })

  it('allowlists chartType, escapes <, and injects CSP in buildChartSrcdoc JSON payloads', () => {
    const srcdoc = buildChartSrcdoc({
      chartType: 'bar</script><script>alert(1)</script>',
      chartData: {
        labels: ['</script><script>alert(2)</script>'],
        datasets: [{ label: '</script><img onerror=alert(3)>', data: [10] }],
      },
    })

    expect(srcdoc).toContain('type:"bar"')
    expect(srcdoc).not.toContain('</script><script>')
    expect(srcdoc).not.toContain('</script><img')
    expect(srcdoc).toContain('\\u003c/script>')
    expect(srcdoc).toContain('http-equiv="Content-Security-Policy"')
    expect(srcdoc).toContain("connect-src 'none'")
  })

  it('tightens resolveKnownVendorPath against traversal, encoding, query/hash, unknown prefixes, and bad extensions', () => {
    expect(resolveKnownVendorPath('/vendor/katex/dist/katex.min.css', '.css')).toBe(
      '/vendor/katex/dist/katex.min.css'
    )
    expect(resolveKnownVendorPath('/vendor/chart.js/dist/chart.umd.js', '.js')).toBe(
      '/vendor/chart.js/dist/chart.umd.js'
    )
    expect(resolveKnownVendorPath('https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js', '.js')).toBe(
      '/vendor/d3/dist/d3.min.js'
    )

    for (const bad of [
      '/vendor/katex/../../api/settings.js',
      '/vendor/katex//dist/katex.min.js',
      '/vendor/katex/%2e%2e/secret.js',
      '/vendor/katex/%2fsecret.js',
      '/vendor/katex\\..\\secret.js',
      '/vendor/katex/dist/katex.min.js?foo=1',
      '/vendor/katex/dist/katex.min.js#bar',
      '/vendor/unknown-pkg/evil.js',
      '/vendor/katex/dist/katex.min.json',
      'https://evil.example/vendor/katex/dist/katex.min.css',
      'https://evil.example/steal.css',
    ]) {
      expect(resolveKnownVendorPath(bad), bad).toBe('')
    }
    expect(resolveKnownVendorPath('/vendor/katex/dist/katex.min.css', '.js')).toBe('')
  })

  it('restricts CSS inlining in inlineCaptureAssets to allowlisted vendor paths and escapes style breakout', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => 'body{color:red}</style><script>alert(1)</script>',
    })
    vi.stubGlobal('fetch', fetchMock)

    const html =
      '<link rel="stylesheet" href="https://evil.example/steal.css">' +
      '<link rel="stylesheet" href="/vendor/katex/../../api/secret.css">' +
      '<link rel="stylesheet" href="/vendor/katex/dist/katex.min.css">'

    const inlined = await inlineCaptureAssets(html)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/vendor/katex/dist/katex.min.css')
    expect(inlined).toContain('https://evil.example/steal.css')
    expect(inlined).not.toContain('</style><script>alert(1)</script>')
    expect(inlined).toContain('\\3c /style>')
  })

  it('renders semantic chartDocument in buildChartSrcdoc instead of an empty bar chart', () => {
    const chartDocument = {
      schemaVersion: 1,
      source: { partUri: 'ppt/charts/chart1.xml', ownerDefinitionId: 'chart-1' },
      options: {},
      plots: [
        {
          id: 'plot-1',
          family: 'lineChart',
          axisIds: ['1', '2'],
          options: {},
          series: [
            {
              id: 's1',
              index: 0,
              order: 0,
              options: {},
              data: {
                tx: { kind: 'text', value: 'Revenue' },
                cat: {
                  kind: 'strRef',
                  cache: {
                    count: 2,
                    points: [
                      { index: 0, value: 'Q1' },
                      { index: 1, value: 'Q2' },
                    ],
                  },
                },
                val: {
                  kind: 'numRef',
                  cache: {
                    count: 2,
                    points: [
                      { index: 0, value: 42 },
                      { index: 1, value: 84 },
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
    }

    const srcdoc = buildChartSrcdoc({ type: 'chart', chartDocument, width: 400, height: 240 })
    expect(srcdoc).toMatch(/["']?type["']?:\s*"line"/)
    expect(srcdoc).toContain('"Revenue"')
    expect(srcdoc).toContain('"Q1"')
    expect(srcdoc).toContain('84')
  })

  it('rasterizes type="diagram" SmartArt to a real SVG/PNG data URI instead of null placeholder', async () => {
    const smartArtDocument = {
      schemaVersion: 1,
      componentId: 'diagram-1',
      points: [
        { componentId: 'p0', modelId: '0', type: 'doc', properties: [] },
        {
          componentId: 'p1',
          modelId: '1',
          type: 'node',
          properties: [],
          textDocument: {
            schemaVersion: 1,
            componentId: 't1',
            paragraphs: [
              { componentId: 'para1', runs: [{ componentId: 'r1', kind: 'text', text: 'Plan' }] },
            ],
          },
        },
        {
          componentId: 'p2',
          modelId: '2',
          type: 'node',
          properties: [],
          textDocument: {
            schemaVersion: 1,
            componentId: 't2',
            paragraphs: [
              { componentId: 'para2', runs: [{ componentId: 'r2', kind: 'text', text: 'Ship' }] },
            ],
          },
        },
      ],
      connections: [],
      relationships: [],
    }

    const dataUri = await renderElementFallbackDataUri({
      type: 'diagram',
      width: 480,
      height: 180,
      smartArtDocument,
    })

    expect(typeof dataUri).toBe('string')
    expect(dataUri).toMatch(/^data:image\/(?:png|svg\+xml);base64,/)
    const decoded = Buffer.from(dataUri.split(',')[1], 'base64').toString('utf8')
    expect(decoded).toContain('Plan')
    expect(decoded).toContain('Ship')
  })

  it('returns no QR raster when QR generation rejects so the caller can insert a placeholder', async () => {
    vi.spyOn(QRCode, 'toDataURL').mockRejectedValueOnce(new Error('QR payload is too large'))

    await expect(
      renderElementFallbackDataUri({
        type: 'qrcode',
        qrData: 'too-large',
        width: 180,
        height: 180,
      })
    ).resolves.toBeNull()
  })

  it('[cap:element.svg depth:export] preserves authored SVG paint and data-SVG video posters in real PNG captures', async () => {
    const bundle = await build({
      stdin: {
        contents:
          'export { renderElementFallbackDataUri } from "./export-pptx-raster.js"; export { resolveClientPptxPoster } from "./export-pptx-media.js";',
        resolveDir: __dirname,
      },
      bundle: true,
      platform: 'browser',
      format: 'iife',
      globalName: 'PptxCapture',
      write: false,
    })
    const browser = await chromium.launch({ headless: true })
    try {
      const page = await browser.newPage()
      await page.setContent('<html><body></body></html>')
      await page.addScriptTag({ content: bundle.outputFiles[0].text })
      const observed = await page.evaluate(async () => {
        const svg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect width="120" height="80"/><script>window.compromised=true</script></svg>'
        const painted = await window.PptxCapture.renderElementFallbackDataUri({
          type: 'svg',
          content: svg,
          width: 240,
          height: 160,
          fillOverride: '#2563eb',
        })
        const poster = await window.PptxCapture.resolveClientPptxPoster(
          'data:image/svg+xml;base64,' + btoa(svg.replace('<rect ', '<rect fill="#2563eb" '))
        )
        const capturedSources = []
        const origSrcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
        Object.defineProperty(HTMLImageElement.prototype, 'src', {
          configurable: true,
          get() {
            return origSrcDesc.get.call(this)
          },
          set(val) {
            capturedSources.push(String(val))
            origSrcDesc.set.call(this, val)
          },
        })
        let markdown
        try {
          markdown = await window.PptxCapture.renderElementFallbackDataUri({
            type: 'markdown',
            width: 200,
            height: 80,
            content:
              '# Safe\n\n[Link](javascript:alert(1))\n\n<script>window.compromised=true</script><img src="x" onerror="window.compromised=true"/>',
          })
        } finally {
          Object.defineProperty(HTMLImageElement.prototype, 'src', origSrcDesc)
        }
        const markdownSvgUri = capturedSources.find((src) =>
          src.startsWith('data:image/svg+xml;base64,')
        )
        const markdownSvg = markdownSvgUri ? atob(markdownSvgUri.split(',')[1]) : ''
        window.parentProbe = 'protected'
        const html = await window.PptxCapture.renderElementFallbackDataUri({
          type: 'html',
          width: 120,
          height: 80,
          content:
            '<!doctype html><html><body><svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#ff0000"/></svg><script>try{parent.parentProbe="compromised"}catch{document.querySelector("rect").setAttribute("fill","#2563eb")}</script></body></html>',
        })
        const pixels = async (source) => {
          const image = new Image()
          image.src = source
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const context = canvas.getContext('2d')
          context.drawImage(image, 0, 0)
          const bytes = context.getImageData(0, 0, canvas.width, canvas.height).data
          let blue = 0
          for (let index = 0; index < bytes.length; index += 4)
            if (
              bytes[index] === 37 &&
              bytes[index + 1] === 99 &&
              bytes[index + 2] === 235 &&
              bytes[index + 3] > 0
            )
              blue++
          return { width: canvas.width, height: canvas.height, blue }
        }
        return {
          painted: await pixels(painted),
          poster: await pixels(poster),
          markdownOk: typeof markdown === 'string' && markdown.startsWith('data:image/png;base64,'),
          markdownSvg,
          html: await pixels(html),
          parentProbe: window.parentProbe,
          compromised: window.compromised === true,
        }
      })
      expect(observed.painted).toMatchObject({ width: 480, height: 320 })
      expect(observed.painted.blue).toBeGreaterThan(10000)
      expect(observed.poster.blue).toBeGreaterThan(10000)
      expect(observed.markdownOk).toBe(true)
      expect(observed.markdownSvg).toContain('<h1>Safe</h1>')
      expect(observed.markdownSvg).not.toContain('<script')
      expect(observed.markdownSvg).not.toContain('onerror=')
      expect(observed.markdownSvg).not.toContain('javascript:')
      expect(observed.html.blue).toBeGreaterThan(10000)
      expect(observed.parentProbe).toBe('protected')
      expect(observed.compromised).toBe(false)
    } finally {
      await browser.close()
    }
  }, 30000)
})
