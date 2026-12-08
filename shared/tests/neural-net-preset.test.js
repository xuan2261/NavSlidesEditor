import { afterEach, describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import * as preset from '../src/visual-presets/neural-net-preset.js'
import { validateHtmlDependencies } from '../src/education/html-sandbox-policy.js'
import { generatePrintHTML, generateRevealHTML } from '../src/htmlGenerator.js'
import { localizeDeck } from '../src/translations.js'
import { generateOfflineHTML } from '../../client/src/utils/offlineExport.js'

const { buildNeuralNetEmbed: buildNN, rebuildLocalizedNeuralNet } = preset
const openDoms = []
const mount = (html, opts) => {
  const dom = new JSDOM(html, opts)
  openDoms.push(dom)
  return dom
}
const origDP = globalThis.DOMParser
afterEach(() => {
  for (const dom of openDoms.splice(0)) dom.window.close()
  if (origDP === undefined) delete globalThis.DOMParser
  else globalThis.DOMParser = origDP
})
const q = (doc, sel) => doc.querySelector(sel)
const qAll = (doc, sel) => doc.querySelectorAll(sel)

function runEmbed(html, { withDeck = false, initStep = 0, rect = null, captureRo = false } = {}) {
  let stepCb = null
  let roCb = null
  const problems = []
  const dom = mount(html, {
    runScripts: 'dangerously',
    beforeParse(win) {
      if (withDeck) {
        win.navslides = {
          step: initStep,
          onStep: vi.fn((cb) => ((stepCb = cb), () => {})),
          reportProblem: (m) => problems.push(m),
        }
      }
      if (captureRo) {
        win.requestAnimationFrame = (fn) => (fn(), 1)
        win.ResizeObserver = function (cb) {
          roCb = cb
          this.observe = this.disconnect = () => {}
        }
      }
      if (rect) win.Element.prototype.getBoundingClientRect = () => rect.current
    },
  })
  return {
    dom,
    doc: dom.window.document,
    problems,
    step: (n) => stepCb?.(n),
    fireResize: () => roCb?.(),
  }
}

const vbRatio = (doc) => {
  const [, , w, h] = q(doc, '.pxnn-canvas svg').getAttribute('viewBox').split(/\s+/).map(Number)
  return w / h
}
const mockFetch = async (url) => {
  const u = String(url)
  const t = u.endsWith('.css') ? 'text/css' : u.endsWith('.js') ? 'text/javascript' : ''
  if (!t) return new Response('', { status: 404 })
  const body = t === 'text/css' ? '.reveal{}' : 'window.Reveal={initialize(){}};'
  return new Response(body, { headers: { 'content-type': t } })
}

describe('neural-net-preset builder, rendering & safety', () => {
  it('returns frozen contract shape, zero CDN URLs, valid offline deps, and preserves array steps', () => {
    const def = buildNN()
    expect([def.type, def.embedKind, def.steps, def.stepStart]).toEqual([
      'html',
      'neural-net',
      0,
      1,
    ])
    expect(def.content).toMatch(/^<!doctype html>/i)
    expect(def.content).not.toMatch(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i)
    const expDeps = { network: false, offlineCapable: true, resources: [], dynamicResources: [] }
    expect(validateHtmlDependencies(def.htmlDependencies)).toEqual(expDeps)
    const lenet = buildNN({ template: 'lenet', steps: [{ build: true }], stepStart: 3 })
    expect(lenet.steps).toBeGreaterThan(0)
    expect(lenet.stepStart).toBe(3)
    const rebuilt = buildNN({
      neuralNetConfig: lenet.neuralNetConfig,
      steps: 99,
      width: 800,
      height: 400,
    })
    expect(rebuilt.neuralNetConfig.steps).toEqual([{ build: true }])
    expect([rebuilt.steps, rebuilt.width, rebuilt.height]).toEqual([lenet.steps, 800, 400])
  })

  it('renders all 4 views cleanly and blocks XSS payloads in title, spec, zoom, open, and steps', () => {
    for (const view of ['blocks', 'tensors', 'neurons', 'table']) {
      const el = buildNN({ spec: 'input 4\nlinear 6\nrelu\nlinear 2', view })
      expect(q(runEmbed(el.content).doc, '.pxnn-canvas svg')).not.toBeNull()
    }
    const xss = '</script><script>window.__xss=1</script><img src=x onerror="window.__xss=2">'
    const opts = {
      title: xss,
      spec: `input 4\nlinear 2 "${xss}"`,
      zoom: xss,
      open: { [xss]: true },
      steps: [{ open: xss }],
    }
    const { dom, doc } = runEmbed(buildNN(opts).content, { withDeck: true })
    expect(dom.window.__xss).toBeUndefined()
    expect(q(doc, 'img[onerror]')).toBeNull()
  })

  it('T2.1: handles empty spec, malformed DSL, non-MLP neurons view, and missing runtime safely', () => {
    expect(q(runEmbed(buildNN({ spec: '' }).content).doc, 'svg').textContent).toMatch(
      /Write a layer a line/i
    )
    const bad = buildNN({ spec: 'nonsense_layer xyz\nlinear 0' })
    expect(q(runEmbed(bad.content).doc, '.pxnn-canvas svg')).not.toBeNull()
    const nonMlp = buildNN({ spec: 'input 1x28x28\nconv 3x3 16', view: 'neurons' })
    expect(q(runEmbed(nonMlp.content).doc, 'svg').textContent).toMatch(/fully connected/i)
    const noRt = buildNN().content.replace(/<script>[\s\S]*?<\/script>/, '')
    const fb = runEmbed(noRt, { withDeck: true })
    expect(q(fb.doc, '#nn-root svg').textContent).toMatch(/unavailable/i)
    expect(fb.problems[0]).toMatch(/unavailable/i)
  })

  it('T2.2: wraps layout by box aspect ratio (900x170 vs 300x300) and obeys ResizeObserver deadband', () => {
    const base = { template: 'lenet', view: 'blocks', flow: 'right' }
    const wide = buildNN({ ...base, width: 900, height: 170 })
    const sq = buildNN({ ...base, width: 300, height: 300 })
    expect(vbRatio(runEmbed(wide.content).doc)).toBeGreaterThan(4)
    expect(vbRatio(runEmbed(sq.content).doc)).toBeLessThan(2)
    const rect = { current: { width: 900, height: 170 } }
    const live = runEmbed(wide.content, { rect, captureRo: true })
    const initialVb = q(live.doc, '.pxnn-canvas svg').getAttribute('viewBox')
    rect.current = { width: 902, height: 170 }
    live.fireResize()
    expect(q(live.doc, '.pxnn-canvas svg').getAttribute('viewBox')).toBe(initialVb)
    rect.current = { width: 300, height: 300 }
    live.fireResize()
    expect(vbRatio(live.doc)).toBeLessThan(2)
  })

  it('T3.1/T3.2/T3.3 & i18n: supports Editor/Deck dual mode, bounded onStep, offline/print export, and localizeDeck', async () => {
    const stepped = buildNN({ template: 'lenet', steps: [{ build: true }] })
    const fullNodes = qAll(runEmbed(stepped.content).doc, '.nn-node').length
    expect(fullNodes).toBeGreaterThan(2)
    expect(
      qAll(runEmbed(stepped.content, { withDeck: true, initStep: 1e30 }).doc, '.nn-node')
    ).toHaveLength(fullNodes)
    const deckRun = runEmbed(stepped.content, { withDeck: true })
    expect(qAll(deckRun.doc, '.nn-node')).toHaveLength(0)
    const cases = [
      [1, 1],
      ['2', 2],
      [3, 3],
      [1e30, fullNodes],
      [2147483648, fullNodes],
    ]
    for (const [arg, expected] of cases) {
      deckRun.step(arg)
      expect(qAll(deckRun.doc, '.nn-node')).toHaveLength(expected)
    }
    const boom = () => {
      throw new Error('onStep-getter-boom')
    }
    expect(() => deckRun.step(Object.defineProperty({}, 'step', { get: boom }))).not.toThrow()
    expect(deckRun.problems).toContain('onStep-getter-boom')

    const i18n = { vi: { 'neuralNetConfig.title': { t: 'Mang LeNet-5 <script>', s: '' } } }
    const slides = [{ id: 's1', elements: [{ id: 'nn1', x: 40, y: 40, ...stepped, i18n }] }]
    const deck = { title: 'DL', lang: 'en', languages: ['vi'], theme: 'black', slides }
    const loc = localizeDeck(deck, 'vi')
    expect(loc.slides[0].elements[0].neuralNetConfig.title).toBe('Mang LeNet-5 <script>')
    expect(loc.slides[0].elements[0].content).toContain('&lt;script&gt;')
    expect(deck.slides[0].elements[0].neuralNetConfig.title).toBe('LeNet-5')
    const txtEl = { type: 'text', content: 'hi' }
    expect(rebuildLocalizedNeuralNet(txtEl)).toEqual(txtEl)

    const pDoc = mount(generatePrintHTML(deck)).window.document
    expect(qAll(pDoc, '[data-html-step]')).toHaveLength(0)
    const pdfAttr = q(pDoc, 'iframe[data-pdf-iframe]').getAttribute('data-pdf-iframe')
    const pdfChild = q(mount(decodeURIComponent(pdfAttr)).window.document, '#ns-sandbox-child')
    expect(qAll(runEmbed(pdfChild.getAttribute('srcdoc')).doc, '.nn-node')).toHaveLength(fullNodes)

    globalThis.DOMParser = mount('<!doctype html>').window.DOMParser
    const opts = { baseUrl: 'http://localhost:3002/', generatedDocument: true, fetch: mockFetch }
    const offline = await generateOfflineHTML(generateRevealHTML(deck, { portable: true }), opts)
    expect(offline).not.toMatch(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i)
  })
})
