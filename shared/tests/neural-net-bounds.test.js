import vm from 'node:vm'
import { describe, it, expect } from 'vitest'
import { JSDOM } from 'jsdom'
import {
  NN,
  DRILL,
  clean,
  parse,
  context,
  contextAll,
  still,
  pytorch,
  cardHtml,
  buildNeuralNetBrowserScript,
} from '../src/neural-net/index.js'

const noBad = (s, label) => expect(s, label).not.toMatch(/NaN|Infinity/)

describe('neural-net bounds, overflow, token validation, direct DRILL & VM pollution', () => {
  it('completes all huge-dim drilldowns quickly without NaN or Infinity', () => {
    const cases = [
      ['gap_1e5', 'input 3x100000x100000\ngap', 'Global avg pool › Output'],
      ['gap_layer', 'input 3x100000x100000\ngap', 'Global avg pool'],
      ['conv_1e9_ch', 'input 1000000000x4x4\nconv 4 k3', 'Conv 3×3, 4'],
      ['conv_k1e5', 'input 3x100000x100000\nconv 4 k100000', 'Conv 100000×100000, 4'],
      [
        'maxpool_k1e5',
        'input 1x100000x100000\nmaxpool 100000',
        'Max pool 100000×100000 › Output › (0, 0, 0)',
      ],
      [
        'avgpool_k1e5',
        'input 1x100000x100000\navgpool 100000',
        'Avg pool 100000×100000 › Output › (0, 0, 0)',
      ],
      [
        'conv_1e8_neuron',
        'input 100000000x4x4\nconv 4 k3',
        'Conv 3×3, 4 › Output › channel 0 › (0, 0, 0)',
      ],
      ['attn_1e8', 'input 100000000x8\nattn 4', 'Multi-head attention, 4 heads'],
      ['attn_hd_1e8', 'input 8x100000000\nattn 4', 'Multi-head attention, 4 heads'],
      [
        'crossattn_1e8',
        'input 100000000x8 @enc\ninput 8x8\ncrossattn 4 @enc',
        'Cross-attention, 4 heads › Attention weights',
      ],
      ['concat_48', 'input 1\n' + '@a\nconcat @a\n'.repeat(48), 'Concat #48 › Output'],
    ]
    for (const [name, spec, zoom] of cases) {
      const t0 = performance.now()
      const m = clean({ spec, zoom })
      expect(contextAll(m).M.errors, name).toEqual([])
      const svg = still(m)
      expect(performance.now() - t0, name).toBeLessThan(1500)
      expect(svg, name).toContain('<svg')
      noBad(svg, name)
    }
  })

  it('prevents NaN and Infinity in nested repeated blocks, synthetic totals, and doubling add chains', () => {
    const rep105 = 'block "b" x1000\n'.repeat(105) + 'input 4\nlinear 4\n' + 'end\n'.repeat(105)
    const rep100 =
      'block "b" x1000\n'.repeat(100) +
      'input 1000000000000000\nlinear 1000000000000000\n' +
      'end\n'.repeat(100)
    for (const spec of [rep105, rep100]) {
      const m = clean({ spec, view: 'table' })
      const ctx = context(m, {})
      expect(Number.isFinite(ctx.M.total)).toBe(true)
      expect(ctx.M.errors.length).toBeGreaterThan(0)
      noBad(still(m), 'table')
      noBad(cardHtml(m, ctx, null, true), 'summary')
      for (const dn of ctx.G.nodes) noBad(cardHtml(m, ctx, dn, true), dn.key)
    }
    const baseM = clean({ spec: 'input 4\nlinear 4' })
    const baseCtx = context(baseM, {})
    for (const badTotal of [Infinity, NaN]) {
      const synthM = { ...baseCtx.M, total: badTotal, mult: () => Infinity }
      const synthCtx = { ...baseCtx, M: synthM }
      noBad(cardHtml(baseM, synthCtx, null, true), 'synth-summary')
      noBad(cardHtml(baseM, synthCtx, baseCtx.G.nodes[1], true), 'synth-node')
      noBad(NN.drawTable(synthM, baseCtx.G, { dark: true }).svg, 'synth-table')
    }
    const dbl = 'input 1\n' + '@a\nadd @a\n'.repeat(1050)
    for (const [spec, zoom] of [
      [dbl, 'Add #1050 › Output › 0'],
      [dbl + '\nsoftmax', 'Softmax › Output'],
      [dbl + '\nsoftmax', 'Softmax › Output › 0'],
      [dbl + '\nrelu', 'ReLU › Output › 0'],
      [dbl + '\ngelu', 'GELU › Output › 0'],
      [dbl + '\nsilu', 'SiLU › Output › 0'],
    ]) {
      const svg = still(clean({ spec, zoom }))
      expect(svg).toContain('<svg')
      noBad(svg, zoom)
    }
  })

  it('rejects malformed option/numeric tokens while preserving valid flags and numeric forms', () => {
    const bad = [
      'input 1x4x4\nupsample 0.|input 1x4x4\nupsample +2|input 1x4x4\nupsample NaN',
      'input 1x4x4\nupsample Infinity|input 1x4x4\nupsample 1e+|input 1x4x4\nupsample 1.2.3',
      'input 3x8x8\nconv 6 k0.|input 3x8x8\nconv 6 s0.|input 3x8x8\nconv 6 d0.',
      'input 3x8x8\nconv 6 g0.|input 3x8x8\nconv 6 p-1.|input 3x8x8\nconv 6 p0.',
      'input 3x8x8\nconv 6 k+0|input 3x8x8\nconv 6 kNaN|input 3x8x8\nconv 6 kInfinity',
      'input 3x8x8\nconv 6 k1e+|input 4x8\nattn h0.|input 4x8\nlstm 8 n0.',
      'input 4x8\nlstm 8 layers=0.|input 4x8\nlstm 8 layers=NaN|input 4x8\nlstm 8 layers=1e+',
    ].join('|')
    for (const spec of bad.split('|')) {
      expect(parse(spec).errors.length, spec).toBeGreaterThan(0)
      expect(pytorch({ spec }), spec).toMatch(/^# Fix the problems/)
    }
    const ok = [
      'input 1x4x4\nupsample 0.5\ndropout 0.25|input 1x4x4\nupsample 5e-1',
      'input 1e+4\nlinear 1e+2 nobias|input 6x8x8\nconv 6 k3 d2 g3 p2 same',
      'input 4x8\nattn 4 masked|input 4x8\nffn 16 gelu|input 4x8\nlstm 8 layers=2 bi last',
      'input 4\nlinear 4 silu swish sigmoid prelu hardswish none causal valid',
    ].join('|')
    for (const spec of ok.split('|')) expect(parse(spec).errors, spec).toEqual([])
  })

  it('guards direct DRILL.drawLayer(group), drawNeuron, drawTensor, and drawSlice on invalid nodes', () => {
    const gCtx = context(clean({ spec: 'block "B" collapsed\ninput 10\nlinear 0\nend' }), {})
    noBad(
      DRILL.drawLayer(gCtx.M, gCtx.G, gCtx.values(), gCtx.G.nodes[0], { dark: true }).svg,
      'grp'
    )
    noBad(DRILL.drawTensor(gCtx.M, null, { dark: true }), 'tensor-null')
    noBad(DRILL.drawSlice(gCtx.M, null, 0, { dark: true }), 'slice-null')
    for (const [spec, nid, idx] of [
      ['input 10\nlinear 0', 1, [0]],
      ['input 3x8x8\nconv 4 k3\nlinear 4', 2, [0]],
      ['add @missing', 0, [0]],
      ['input 3x8x8\nconv 4 k0\nrelu\nlinear 4', 1, [0, 0, 0]],
      ['input 3x8x8\nconv 4 k0\nrelu\nlinear 4', 2, [0, 0, 0]],
    ]) {
      const c = context(clean({ spec }), {})
      const r = DRILL.drawNeuron(c.M, c.G, c.values(), nid, idx, { dark: true })
      expect(r.svg, spec).toContain('<svg')
      noBad(r.svg, spec)
    }
  })

  it('stays 100% immune to true VM realm and JSDOM Object.prototype pollution', () => {
    const script = buildNeuralNetBrowserScript()
    const cleanCtx = vm.createContext({ setTimeout, clearTimeout })
    const pollCtx = vm.createContext({ setTimeout, clearTimeout })
    vm.runInContext(script, cleanCtx)
    vm.runInContext(
      'Object.prototype.n0={bad:true};Object.prototype.n1={bad:true};' +
        'Object.prototype.missingTid="EVIL";Object.prototype["in0:0"]={bad:true};' +
        'Object.prototype["0:0"]=100;Object.prototype["1:0"]=999;' +
        'Object.prototype["0"]=true;Object.prototype["1"]=false;Object.prototype.linear={bad:true};',
      pollCtx
    )
    expect(vm.runInContext('({}).n0.bad', pollCtx)).toBe(true)
    vm.runInContext(script, pollCtx)
    const probe = `(function(){var R=NeuralNetRuntime,c=R.contextAll(R.clean({spec:'input 4\\nlinear 2'}));
      var mp=R.clean(JSON.parse('{"spec":"input 4","open":{"__proto__":true}}'));
      return {ok:R.neuralNetPathOk({spec:'input 4\\nlinear 2'},'Input › The input'),
        s1:R.still(R.clean({spec:'input 4\\nlinear 2',zoom:'Input › The input'})),
        s2:R.still(R.clean({spec:'input 4\\nlinear 2',zoom:'Linear, 2 › Output'})),
        s3:R.still(R.clean({spec:'input 1x4x4\\nconv 2 k3',zoom:'Input › The input'})),
        s4:R.still(R.fromTemplate('resnet')),
        p1:R.pathOf(c,[{lv:'layer',key:'n0'},{lv:'tensor',key:'n0',tid:'missingTid'}]),
        proto:Object.getPrototypeOf(mp.open)===Object.prototype&&JSON.stringify(mp.open)==='{"__proto__":true}'};})()`
    const a = vm.runInContext(probe, cleanCtx)
    const b = vm.runInContext(probe, pollCtx)
    expect(b.ok).toBe(true)
    expect(b.p1).toBe('Input › missingTid')
    expect(b.proto).toBe(true)
    expect(b).toEqual(a)

    const dom = new JSDOM(
      '<!doctype html><html><head></head><body><div id="a"></div></body></html>',
      {
        runScripts: 'dangerously',
      }
    )
    try {
      dom.window.Object.prototype.n0 = { bad: true }
      const sc = dom.window.document.head.appendChild(dom.window.document.createElement('script'))
      sc.textContent = script
      const R = dom.window.NeuralNetRuntime
      const api = R.attach(
        dom.window.document.getElementById('a'),
        R.clean({ spec: 'input 4\nlinear 2' })
      )
      dom.window.document
        .querySelector('[data-key="n0"]')
        .dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
      expect(api.path()).toBe('Input › The input')
      api.destroy()
    } finally {
      dom.window.close()
    }
  })
})
