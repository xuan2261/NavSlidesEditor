import { describe, it, expect } from 'vitest'
import {
  TEMPLATES,
  FIELDS,
  VIEWS,
  FLOWS,
  DRILL,
  clean,
  fromTemplate,
  context,
  contextAll,
  still,
  box,
  pytorch,
  expand,
  neuralNetPathOk,
  buildNeuralNetBrowserScript,
} from '../src/neural-net/index.js'

const el = (k, o = {}) => ({ id: 'nn-1', width: 800, height: 300, ...fromTemplate(k), ...o })

describe('neural-net core', () => {
  it('counts parameters accurately and parses all 7 templates cleanly', () => {
    const total = (key) => context(clean(el(key)), {}).M.total
    expect(TEMPLATES).toHaveLength(7)
    expect(FIELDS).toHaveLength(12)
    expect(VIEWS).toEqual(['blocks', 'tensors', 'neurons', 'table'])
    expect(FLOWS).toEqual(['down', 'up', 'right'])
    expect([total('lenet'), total('resnet'), total('vit')]).toEqual([61706, 11689512, 86567656])
    for (const t of TEMPLATES) expect(context(clean(el(t.key)), {}).M.errors, t.key).toEqual([])
  })

  it('flags skip shape mismatches on the offending line', () => {
    const s = 'input 3x32x32\nconv 16 k3 p1 @a\nconv 32 k3 s2 p1\nadd @a'
    const { M } = context(clean({ spec: s }), {})
    expect(M.errors).toHaveLength(1)
    expect(M.errors[0].line).toBe(4)
  })

  it('generates PyTorch modules in both element and parsed-model modes', () => {
    const m = el('resnet')
    const code = pytorch(m)
    const direct = pytorch(context(clean(m), m.open).M, 'ResNet18')
    expect(code).toMatch(/class ResNet18\(nn\.Module\)/)
    expect(code).toMatch(/nn\.ModuleList/)
    expect(direct).toBe(code)
    expect(pytorch({ spec: 'input 784\nadd @nope' })).toMatch(/^# Fix the problems/)
  })

  it('sanitizes fields and clamps stepStart to 1..1000', () => {
    const m = clean({
      spec: 'input 784',
      view: 'pie',
      flow: 'sideways',
      fold: 0,
      explore: 'paths',
      theme: 'blue',
      open: { A: true, B: 'yes' },
      steps: [{ build: 1 }, { pass: 'sideways' }, { zoom: 'x' }, { open: '' }],
      stepStart: 0,
      extra: 1,
    })
    expect(m).toEqual({
      spec: 'input 784',
      title: '',
      view: 'blocks',
      flow: 'down',
      fold: true,
      shapes: true,
      open: { A: true },
      zoom: '',
      explore: 'all',
      theme: 'dark',
      steps: [{ build: true }, { zoom: 'x' }],
      stepStart: 1,
    })
    expect([1001, 42.6, 1000].map((v) => clean({ stepStart: v }).stepStart)).toEqual([1, 43, 1000])
  })

  it('renders 4 views x 2 themes x 7 templates and computes boxes', () => {
    for (const t of TEMPLATES) {
      for (const view of VIEWS) {
        for (const theme of ['dark', 'light']) {
          const svg = still(el(t.key, { view, theme }))
          expect(svg.startsWith('<svg'), `${t.key} ${view} ${theme}`).toBe(true)
          expect(svg).toMatch(/viewBox="/)
        }
      }
      const b = box(el(t.key))
      expect(b.w).toBeGreaterThan(100)
      expect(b.h).toBeGreaterThan(50)
    }
  })

  it('adapts layout to container aspect ratio and fills neuron boxes', () => {
    const vb = (svg) => /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number)
    const fill = (e, W, H) => {
      const [, , w, h] = vb(still({ ...e, width: W, height: H }))
      const k = Math.min(W / w, H / h)
      return (w * k * h * k) / (W * H)
    }
    const chain = {
      spec: 'input 784\nlinear 128\nrelu\nlinear 64\nrelu\nlinear 10',
      view: 'blocks',
      flow: 'right',
    }
    const [, , w0, h0] = vb(still({ ...chain, width: 900, height: 170 }))
    expect(w0 / h0).toBeGreaterThan(5)
    const [, , w1, h1] = vb(still({ ...chain, width: 300, height: 300 }))
    expect(w1 / h1).toBeLessThan(2)

    const mlp = { spec: 'input 4\nlinear 6\nrelu\nlinear 3', view: 'neurons' }
    expect(fill(mlp, 900, 170)).toBeGreaterThan(0.8)
    expect(fill(mlp, 400, 380)).toBeGreaterThan(0.8)
    expect(vb(still(el('lenet', { view: 'table' })))[2]).toBeLessThan(450)

    const [, , wa, ha] = vb(still({ ...chain, width: 900, height: 170 }, { aspect: 5.29 }))
    expect(wa / ha).toBeGreaterThan(4)
  })

  it('gives each drawing unique arrowhead marker IDs', () => {
    const a = still(el('lenet', { view: 'blocks' }))
    const b = still(el('lenet', { view: 'blocks', theme: 'light' }))
    const id = (s) => /id="(nn-arrow-[a-z0-9]+)"/.exec(s)[1]
    expect(id(a)).not.toBe(id(b))
    expect(a).toContain(`url(#${id(a)})`)
  })

  it('builds a pure ES5 zero-CDN browser script matching CommonJS', () => {
    const src = buildNeuralNetBrowserScript()
    expect(src).not.toContain('require(')
    expect(src).not.toContain('module.exports')
    expect(src).not.toMatch(/<\/script/i)
    expect(src.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')).not.toMatch(/https?:\/\//i)
    expect(src).not.toMatch(/\b(?:const|let)\s+/)
    expect(src).not.toContain('=>')
    expect(src).not.toContain('`')

    const R = new Function(`${src}; return NeuralNetRuntime;`)()
    expect(R.context(R.fromTemplate('lenet'), {}).M.total).toBe(61706)
    expect(R.still(R.fromTemplate('lenet'))).toBe(still(fromTemplate('lenet')))
    expect(R.pytorch(R.fromTemplate('resnet'))).toBe(pytorch(fromTemplate('resnet')))
  })

  it('rejects zero/negative/fractional/overflow dims, guards drawLayer, and caps expand()', () => {
    const bad = [
      'input 3x32x32\npatch 0 64|input 3x32x32\npatch -8 64|input 1x4x4\nmaxpool 0|input 1x4x4\navgpool 0',
      'input 1x8x2\nmaxpool 4|input 10\nlinear -5|input 3x4x4\nconvT 16 k2 s2 p99|input 0x32x32\nconv 6 k3',
      'input 8x8x8\ngn 0|input 64 tokens\nembed 32 64\nattn 0|input 1x4x4\nupsample 0|input 10 tokens\nembed 16 8\nlstm 0',
      'input 1x1x1\nupsample 0.5|input 1x4x4\nupsample 0.1|input 1x4x4\nupsample 1e308|input 1x8x8\nmaxpool 1.5',
      'input 3x4x4\npatch 0.5 4|input 8x8x8\ngn 0.5|input 4x8\nattn 0.5|input 4\nlinear 0.5',
      'input 1x4x4\nconv 6 k0.5|input 1x4x4\nconv 6 k3 s0.5|input 4x8\nlstm 8 n0.5|input 4x8\nlstm 16 n9999999999999999',
      'input 1e155x1e155\nflatten|input 1000000000x1000000000\nflatten|input 1e+100\nlinear 4',
    ].join('|')
    for (const spec of bad.split('|')) {
      const m = clean({ spec, view: spec.includes('linear -5') ? 'neurons' : 'tensors' })
      expect(context(m, {}).M.errors.length, spec).toBeGreaterThan(0)
      expect(still(m), spec).not.toMatch(/NaN|Infinity/)
      const b = box(m)
      expect(Number.isFinite(b.w) && Number.isFinite(b.h), spec).toBe(true)
    }
    expect(
      context(clean({ spec: 'input 1x4x4\nupsample 0.5\ndropout 0.25' }), {}).M.errors
    ).toEqual([])
    const e0 = context(clean({ spec: 'input 1e+100\nlinear 4' }), {})
    const eSvg = DRILL.drawLayer(e0.M, e0.G, e0.values(), e0.G.nodes[1], { dark: true }).svg
    expect(eSvg).toContain('<svg')
    const chain = ['input 8', ...Array(198).fill('linear 8')].join('\n')
    expect(expand(clean({ spec: chain, steps: Array(10).fill({ build: true }) })).length).toBe(600)
    const mix = [...Array(3).fill({ build: true }), ...Array(4).fill({ zoom: 'Input' })]
    expect(expand(clean({ spec: chain, steps: mix })).length).toBe(600)
  })

  it('guards Object.prototype property names in aliases, layers, blocks, pytorch, and paths', () => {
    const errs =
      'input 784\nadd @toString|input 784\nfrom @constructor|input 784\nconstructor|input 784 -> toString'
    for (const s of errs.split('|'))
      expect(context(clean({ spec: s }), {}).M.errors.length, s).toBeGreaterThan(0)
    const b1 = 'block "toString" collapsed\ninput 784\nend'
    expect(context(clean({ spec: b1 }), {}).closed[0]).toBe(true)
    const dup = 'input 784\nrelu "constructor"\nrelu "constructor"'
    expect(neuralNetPathOk({ spec: dup }, 'constructor #2')).toBe(true)
    const pSpec = 'block "__proto__" collapsed\ninput 784\nend'
    const pSteps = [{ open: '__proto__' }]
    const proto = clean({ spec: pSpec, open: JSON.parse('{"__proto__":true}'), steps: pSteps })
    expect(Object.getOwnPropertyNames(proto.open)).toContain('__proto__')
    expect(contextAll(proto).closed[0]).toBe(false)
    expect(expand(clean({ spec: pSpec, steps: pSteps }))[1].open['__proto__']).toBe(true)
    expect(neuralNetPathOk({ spec: pSpec }, 'Input')).toBe(true)
    const pt = pytorch(clean({ spec: 'input 16\nblock "constructor" x2\nlinear 16\nend' }))
    expect(pt).toContain('self.constructor = nn.ModuleList([Constructor()')
  })
})
