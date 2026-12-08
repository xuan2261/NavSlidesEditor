import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import presets from './interactive-visual-presets.js'
import imageComparePreset from './visual-presets/image-compare-preset.js'
import htmlSandboxPolicy from './education/html-sandbox-policy.js'
import elementRenderers from './element-renderers.js'

const {
  buildRayOpticsEmbed,
  buildImageCompareEmbed,
  buildMusicNotationEmbed,
  buildGanttMermaidPreset,
  buildNeuralNetEmbed,
  INTERACTIVE_VISUAL_PRESET_CATALOG,
} = presets
const { validateImageUrl } = imageComparePreset
const { validateHtmlDependencies } = htmlSandboxPolicy
const { renderElement } = elementRenderers

function runEmbed(html) {
  let stepCb = null
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    beforeParse(win) {
      win.navslides = {
        onStep: vi.fn((cb) => {
          stepCb = cb
        }),
      }
    },
  })
  return { dom, doc: dom.window.document, triggerStep: (step) => stepCb && stepCb(step) }
}

describe('interactive visual presets metadata & offline safety', () => {
  it('produces valid offline HTML elements with zero CDN URLs and passes sandbox policy', () => {
    const builders = [
      buildRayOpticsEmbed,
      buildImageCompareEmbed,
      () => buildImageCompareEmbed({ mode: 'compare' }),
      buildMusicNotationEmbed,
      buildNeuralNetEmbed,
    ]
    for (const make of builders) {
      const el = make()
      expect(el.type).toBe('html')
      expect(el.content).toMatch(/<!doctype html>/i)
      expect(el.content).toContain('<html')
      expect(el.content).toContain('</html>')
      expect(el.content).not.toMatch(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i)
      expect(validateHtmlDependencies(el.htmlDependencies)).toEqual({
        network: false,
        offlineCapable: true,
        resources: [],
        dynamicResources: [],
      })
      expect(renderElement({ id: 'el-1', x: 0, y: 0, zIndex: 1, ...el }, {})).toContain(
        'sandbox="allow-scripts"'
      )
    }
  })

  it('escapes </script and untrusted strings safely against XSS', () => {
    const xss = '</script><script>window.__xss=1</script><img src=x onerror="window.__xss=2">'
    const els = [
      buildRayOpticsEmbed({ title: xss }),
      buildImageCompareEmbed({
        title: xss,
        beforeLabel: xss,
        views: [{ x: 0, y: 0, zoom: 1, label: xss }],
      }),
      buildMusicNotationEmbed({ abc: `X:1\nT:${xss}\nM:4/4\nK:C\nC D |` }),
    ]
    for (const el of els) {
      const { dom } = runEmbed(el.content)
      expect(dom.window.__xss).toBeUndefined()
      expect(dom.window.document.querySelector('img[onerror]')).toBeNull()
    }
  })

  it('exposes Gantt Mermaid preset and catalog entries', () => {
    expect(buildGanttMermaidPreset()).toEqual({
      type: 'html',
      embedKind: 'mermaid',
      mermaidSource:
        'gantt\n  title Research Project Timeline\n  dateFormat YYYY-MM-DD\n  section Phase 1\n  Literature Review :done, a1, 2026-01-01, 14d\n  Prototype Build :active, a2, after a1, 21d\n  section Phase 2\n  User Study & Analysis :a3, after a2, 14d\n  Paper Draft :a4, after a3, 10d',
      width: 720,
      height: 380,
    })
    expect(INTERACTIVE_VISUAL_PRESET_CATALOG.map((p) => p.id)).toEqual([
      'ray-optics',
      'image-compare',
      'music-notation',
      'gantt-mermaid',
      'neural-net',
    ])
    for (const entry of INTERACTIVE_VISUAL_PRESET_CATALOG) {
      expect(typeof entry.label).toBe('string')
      expect(typeof entry.description).toBe('string')
      expect(entry.build().type).toBe('html')
    }
  })
})

describe('ray-optics preset interactivity', () => {
  it('updates rays, lens/mirror modes, virtual/real readout, and onStep presets', () => {
    const el = buildRayOpticsEmbed()
    expect(el.embedKind).toBe('ray-optics')
    const { doc, triggerStep } = runEmbed(el.content)
    const readout = doc.getElementById('readout')
    expect(readout.textContent).toContain('Real, Inverted')
    expect(doc.querySelectorAll('#scene polyline').length).toBeGreaterThanOrEqual(3)

    doc.querySelector('[data-mode="diverging"]').click()
    expect(readout.textContent).toContain('Virtual, Upright')

    doc.querySelector('[data-mode="mirror"]').click()
    expect(readout.textContent).toContain('Real, Inverted')

    triggerStep(2)
    expect(readout.textContent).toContain('Virtual, Upright')
  })
})

describe('image-compare preset & URL validation', () => {
  it('validates only safe http:, https:, data:image/, and / relative paths', () => {
    expect(validateImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png')
    expect(validateImageUrl('http://localhost:3002/a.png')).toBe('http://localhost:3002/a.png')
    expect(validateImageUrl('/uploads/pic.webp')).toBe('/uploads/pic.webp')
    expect(validateImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA')

    expect(validateImageUrl('javascript:alert(1)')).toBeNull()
    expect(validateImageUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(validateImageUrl('//evil.example/a.png')).toBeNull()
    expect(validateImageUrl('https://user:pass@example.com/a.png')).toBeNull()
  })

  it('rejects unsafe URLs and supports keyframe zoom + before/after slider + onStep', () => {
    const zoomEl = buildImageCompareEmbed({
      src: 'javascript:alert(1)',
      compareSrc: 'javascript:alert(2)',
      views: [
        { x: 0, y: 0, zoom: 1, label: 'All' },
        { x: 80, y: 20, zoom: 2.5, label: 'Detail' },
      ],
    })
    expect(zoomEl.embedKind).toBe('image-viewer')
    expect(zoomEl.content).not.toContain('javascript:')
    const zoomRun = runEmbed(zoomEl.content)
    zoomRun.triggerStep(1)
    expect(zoomRun.doc.getElementById('imgA').style.transform).toContain('scale(2.5')
    expect(zoomRun.doc.getElementById('zoomReadout').textContent).toContain('2.50x')

    const cmpEl = buildImageCompareEmbed({ compareSrc: 'data:image/svg+xml;base64,PHN2Zy8+' })
    const cmpRun = runEmbed(cmpEl.content)
    const slider = cmpRun.doc.getElementById('splitSlider')
    slider.value = '75'
    slider.dispatchEvent(new cmpRun.dom.window.Event('input'))
    expect(cmpRun.doc.getElementById('splitVal').textContent).toBe('75%')
    cmpRun.triggerStep(0)
    expect(cmpRun.doc.getElementById('splitVal').textContent).toBe('0%')

    const extCmp = buildImageCompareEmbed({
      src: 'https://example.com/a.png',
      compareSrc: 'https://example.com/b.png',
    })
    expect(extCmp.htmlDependencies).toEqual({
      network: true,
      offlineCapable: false,
      resources: [
        { url: 'https://example.com/a.png', kind: 'image' },
        { url: 'https://example.com/b.png', kind: 'image' },
      ],
      dynamicResources: [],
    })
  })
})

describe('music-notation preset interactivity', () => {
  it('renders ABC treble staff, parses live edits, handles AudioContext playback and measure reveal', () => {
    const oscStarts = []
    const el = buildMusicNotationEmbed({ waveform: 'sine', tempo: 120 })
    expect(el.embedKind).toBe('music-notation')
    const dom = new JSDOM(el.content, {
      runScripts: 'dangerously',
      beforeParse(win) {
        const noop = () => {}
        win.AudioContext = function MockAudioContext() {
          this.currentTime = 0
          this.destination = {}
          this.createOscillator = () => ({
            type: 'sine',
            frequency: { setValueAtTime: (freq) => oscStarts.push(Math.round(freq)) },
            connect: noop,
            start: noop,
            stop: noop,
          })
          this.createGain = () => ({
            gain: {
              setValueAtTime: noop,
              linearRampToValueAtTime: noop,
              exponentialRampToValueAtTime: noop,
            },
            connect: noop,
          })
        }
      },
    })
    const doc = dom.window.document
    expect(doc.querySelectorAll('#staff g.note')).toHaveLength(11)

    const input = doc.getElementById('abcInput')
    input.value = "X:1\nT:Test\nM:3/4\nK:G\n^F _B c' | d/2 e2 |"
    input.dispatchEvent(new dom.window.Event('input'))
    expect(doc.querySelectorAll('#staff g.note')).toHaveLength(5)
    expect(doc.getElementById('staff').textContent).toContain('♯')
    expect(doc.getElementById('staff').textContent).toContain('♭')

    doc.getElementById('playBtn').click()
    expect(doc.getElementById('playBtn').textContent).toBe('Stop')
    expect(oscStarts).toHaveLength(5)
    doc.getElementById('playBtn').click()
    expect(doc.getElementById('playBtn').textContent).toBe('Play')

    const stepped = runEmbed(el.content)
    stepped.triggerStep(0)
    expect(
      stepped.doc.querySelector('#staff g[data-measure="0"]').getAttribute('data-revealed')
    ).toBe('true')
    expect(
      stepped.doc.querySelector('#staff g[data-measure="1"]').getAttribute('data-revealed')
    ).toBe('false')
  })
})
