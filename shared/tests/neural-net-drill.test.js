import { afterEach, describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import {
  TEMPLATES,
  DRILL,
  clean,
  fromTemplate,
  contextAll,
  still,
  resolve,
  pathOf,
  neuralNetPathOk,
  expand,
  stepText,
  stepCount,
  attach,
  cardHtml,
  levelCardHtml,
  buildNeuralNetBrowserScript,
} from '../src/neural-net/index.js'

const docs = []
afterEach(() => {
  for (const dom of docs.splice(0)) dom.window.close()
})
const openDom = (opts) => {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body><div id="a"></div></body></html>',
    opts
  )
  docs.push(dom)
  return dom
}
const el = (key, over = {}) => ({
  id: 'nn-1',
  width: 800,
  height: 300,
  ...fromTemplate(key),
  ...over,
})
const fire = (dom, node, type) =>
  node.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true }))

describe('neural-net drill-down, paths, math & steps', () => {
  it('roundtrips every layer and tensor path across all 7 templates', () => {
    for (const t of TEMPLATES) {
      const all = contextAll(clean(el(t.key)))
      for (const d of all.G.nodes) {
        if (d.kind !== 'layer') continue
        for (const T of DRILL.layerTensors(all.M, all.G, all.values(), d).tensors) {
          const p = pathOf(all, [
            { lv: 'layer', key: d.key },
            { lv: 'tensor', key: d.key, tid: T.tid },
          ])
          const back = resolve(all, p)
          expect(back.ok, p).toBe(true)
          expect(back.frames[1].tid).toBe(T.tid)
        }
      }
    }
  })

  it('validates zoom paths and rejects out-of-bounds or invalid segments', () => {
    const e = el('lenet')
    expect(neuralNetPathOk(e, 'Conv 5×5, 6 › Output › channel 3 › (3, 14, 9)')).toBe(true)
    expect(neuralNetPathOk(e, 'Conv 5×5, 6 › Output › channel 9')).toBe(false)
    expect(neuralNetPathOk(e, 'Conv 5×5, 6 › Output › channel 3 › (99, 0, 0)')).toBe(false)
    expect(neuralNetPathOk(e, 'Conv 5×5, 16 › Filters')).toBe(true)
    expect(neuralNetPathOk(e, 'ReLU #2')).toBe(true)
    expect(neuralNetPathOk(e, 'Nothing like it')).toBe(false)
    expect(resolve(contextAll(clean({ spec: 'input 784\nadd @nope' })), 'Input').ok).toBe(false)
  })

  it('computes exact LeNet-5 conv, relu, and activation math deterministically', () => {
    expect([
      DRILL.ACT.relu.f(-2),
      DRILL.ACT.sigmoid.f(0),
      DRILL.ACT.tanh.f(0),
      DRILL.ACT.gelu.f(0),
      DRILL.ACT.silu.f(0),
    ]).toEqual([0, 0.5, 0, 0, 0])
    expect(DRILL.ACT.leakyrelu.f(-10)).toBeCloseTo(-0.1, 10)
    const all = contextAll(clean(el('lenet')))
    const Vs = all.values()
    const relu = all.M.nodes.find((n) => n.type === 'relu')
    const conv = all.M.nodes[relu.inputs[0]]
    expect(Vs.V(relu, [2, 5, 7])).toBe(Math.max(0, Vs.V(conv, [2, 5, 7])))
    expect(Vs.V(conv, [2, 5, 7])).toBe(DRILL.Values(all.M).V(conv, [2, 5, 7]))
    const z = Vs.convTaps(conv, [2, 5, 7]).reduce(
      (s, p) =>
        s + (p.pad ? 0 : Vs.param(conv, 'W', p.w) * Vs.V(all.M.nodes[conv.inputs[0]], p.idx)),
      Vs.param(conv, 'b', [2])
    )
    expect(Vs.V(conv, [2, 5, 7])).toBeCloseTo(z, 10)
  })

  it('draws zoomed trails/cards and renders deep unet layers quickly', () => {
    const svg = still(el('lenet', { zoom: 'Conv 5×5, 6 › Output › channel 3' }))
    expect(svg).toContain('LeNet-5 › Conv 5×5, 6 › Output 6×28×28 › Channel 3')
    expect(svg).toContain('illustrative')
    const m = clean(el('unet'))
    const all = contextAll(m)
    const t0 = performance.now()
    for (const d of all.G.nodes) {
      if (d.kind === 'layer') still({ ...m, zoom: pathOf(all, [{ lv: 'layer', key: d.key }]) })
    }
    expect(performance.now() - t0).toBeLessThan(4000)
    expect(cardHtml(m, all, null, true)).toContain('Parameters')
    expect(levelCardHtml(m, all, resolve(all, 'Image').frames)).toContain('Click a tensor')
  })

  it('expands build, pass, open, close, and zoom choreography steps', () => {
    const m = clean(
      el('lenet', {
        steps: [
          { build: true },
          { open: 'Stem' },
          { close: 'Stem' },
          { zoom: 'Conv 5×5, 6' },
          { zoom: '' },
          { pass: 'forward' },
          { pass: 'backward' },
        ],
      })
    )
    const layers = stepCount(m, contextAll(m))
    expect(expand(m)).toHaveLength(3 * layers + 5)
    expect(stepText(m, { build: true })).toBe('Build it, layer by layer')
    expect(stepText(m, { pass: 'backward' })).toBe('A backward pass')
    expect(stepText(m, { open: 'Stem' })).toBe('Open Stem')
    expect(stepText(m, { close: 'Stem' })).toBe('Close Stem')
    expect(stepText(m, { zoom: '' })).toBe('Zoom out to the network')
    const e2 = el('lenet', { view: 'blocks', steps: [{ build: true }, { zoom: 'Conv 5×5, 6' }] })
    expect((still(e2, { step: 0 }).match(/data-key=/g) || []).length).toBeLessThan(
      (still(e2, { step: layers }).match(/data-key=/g) || []).length
    )
    expect(still(e2, { step: layers + 1 })).toContain('› Conv 5×5, 6')
  })
})

describe('neural-net interactive viewer & JSDOM script execution', () => {
  it('handles hover, drill-down clicks, breadcrumbs, Escape, setStep, setModel, and [inert]', () => {
    const dom = openDom()
    const doc = dom.window.document
    const root = doc.getElementById('a')
    const api = attach(root, el('lenet', { view: 'blocks' }), { keys: true })
    expect(doc.querySelectorAll('#pxnn-css')).toHaveLength(1)

    const layer = root.querySelector('[data-key="n1"]')
    fire(dom, layer, 'mouseover')
    expect(layer.classList.contains('hot')).toBe(true)
    expect(root.querySelector('.pxnn-float').style.display).toBe('block')

    fire(dom, layer, 'click')
    expect(api.touched()).toBe(true)
    expect(root.firstChild.classList.contains('pxnn-zoomed')).toBe(true)
    expect(api.path()).toBe('Conv 5×5, 6')

    fire(dom, root.querySelector('[data-tid="n2"]'), 'click')
    fire(dom, root.querySelector('[data-c="3"]'), 'click')
    expect(api.path()).toBe('Conv 5×5, 6 › Output › channel 3')

    doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(api.path()).toBe('Conv 5×5, 6 › Output')
    fire(dom, root.querySelector('button[data-depth="0"]'), 'click')
    expect(api.path()).toBe('')

    api.setModel(el('lenet', { steps: [{ build: true }, { zoom: 'Conv 5×5, 6' }] }), false)
    api.setStep(stepCount(clean(el('lenet')), contextAll(clean(el('lenet')))) + 1, true)
    expect(api.path()).toBe('Conv 5×5, 6')

    const inertWrap = doc.body.appendChild(doc.createElement('div'))
    inertWrap.setAttribute('inert', '')
    const inertRoot = inertWrap.appendChild(doc.createElement('div'))
    const inertApi = attach(inertRoot, el('lenet', { view: 'blocks' }))
    expect(inertRoot.firstChild.classList.contains('pxnn-still')).toBe(true)
    fire(dom, inertRoot.querySelector('[data-key="n1"]'), 'click')
    inertApi.zoom('Conv 5×5, 6')
    expect(inertApi.touched()).toBe(false)
    expect(inertApi.path()).toBe('')
    api.destroy()
    inertApi.destroy()
  })

  it('executes buildNeuralNetBrowserScript inside a JSDOM script tag', () => {
    const dom = openDom({ runScripts: 'dangerously' })
    const doc = dom.window.document
    const sc = doc.head.appendChild(doc.createElement('script'))
    sc.textContent = buildNeuralNetBrowserScript()
    const R = dom.window.NeuralNetRuntime
    expect(R).toBeTruthy()
    const api = R.attach(doc.getElementById('a'), R.fromTemplate('lenet'))
    fire(dom, doc.querySelector('[data-key="n1"]'), 'click')
    expect(api.path()).toBe('Conv 5×5, 6')
    api.destroy()
  })
})
