import vm from 'node:vm'
import { describe, it, expect } from 'vitest'
import { JSDOM } from 'jsdom'
import * as M from '../src/neural-net/index.js'

const { NN, DRILL, clean, parse, context, contextAll, still, pytorch, cardHtml, levelCardHtml } = M
const noBad = (s, lbl) => expect(s, lbl).not.toMatch(/NaN|Infinity/)

describe('neural-net iter5 performance, stack safety, parser & pollution hardening', () => {
  const rep = (s, n) => s.repeat(n)
  const [r47, r3900, ck1] = [rep('relu\n', 47), rep('relu\n', 3900), 'conv 1 k1 same\n']
  const [c1, c64] = ['input 1x1x1\n' + ck1, 'input 1x64x64\n' + ck1]
  const [c4, cat5] = ['input 4x12x4096\nconv 4 k1 same\n', rep('@c\nconcat @c\n', 5)]
  const [nf, ch0] = [{ fold: false }, ' › Output › Channel 0']
  const [gOut, sOut] = ['Global avg pool › Output', 'Softmax › Output']
  const checkStill = (name, spec, zoom, extra, maxSvg = 1e6, opts) => {
    const t0 = performance.now()
    const svg = still(clean({ spec, zoom, ...(extra || {}) }), opts)
    expect(performance.now() - t0, name).toBeLessThan(1000)
    expect(svg, name).toContain('<svg')
    expect(svg.length, name).toBeLessThan(maxSvg)
    noBad(svg, name)
  }

  it('completes core adversarial timing & deep-chain stack specs quickly without RangeError', () => {
    const blk1400 = rep('block "b"\n', 1400) + 'input 4\nlinear 4\n' + rep('end\n', 1400)
    const sm1000 = 'input 4096\n' + rep('@a\nadd @a\n', 1000) + 'softmax'
    const [mp16, ap16] = [rep('maxpool 16 s1 p8\n', 2), rep('avgpool 16 s1 p8\n', 2)]
    const cases = [
      ['mp16_x2', 'input 32x128x128\n' + mp16, 'Max pool 16×16 #2 › Output'],
      ['ap16_x2', 'input 32x128x128\n' + ap16, 'Avg pool 16×16 #2 › Output'],
      ['cnn_x6', 'input 16x16x16\n' + rep('conv 16 k3 same\n', 6), 'Conv 3×3, 16 #6 › Output'],
      ['mlp_x15', 'input 512\n' + rep('linear 512\n', 15), 'Linear, 512 #15 › Output'],
      ['k22_x7', 'input 1x32x32\n' + rep('conv 1 k22 same\n', 7), 'Conv 22×22, 1 #7 › Output'],
      ['gap_r100', 'input 48x64x64\n' + rep('relu\n', 100) + 'gap', gOut],
      ['sm1000_o', sm1000, sOut],
      ['sm1000_0', sm1000, 'Softmax › Output › 0'],
      ['blk1400', blk1400, '', { view: 'blocks' }],
      ['blk1400t', blk1400, '', { view: 'table' }],
      ['relu2000', 'input 4\n' + rep('relu\n', 2000), 'ReLU #2000 › Output › 0', nf],
      ['add1800', 'input 4\n' + rep('@a\nadd @a\n', 1800), 'Add #1800 › Output › 0'],
      ['drop2400', 'input 4\n' + rep('dropout\n', 2400) + 'linear 4', 'Linear, 4'],
      ['mp1_1900', 'input 1x1x1\n' + rep('maxpool 1\n', 1900), 'Max pool 1×1 #1900 › Output'],
      ['d1_up1e9', c1 + 'upsample 1000000000\ngap', gOut],
      ['d1_p50k', c1 + 'maxpool 1 s1 p50000\ngap', gOut],
      ['d1_mp16', 'input 1x128x128\n' + ck1 + mp16, 'Max pool 16×16 #2 › Output'],
      ['d1_cat_ap', c64 + 'upsample 2\n' + cat5 + ap16, 'Avg pool 16×16 #2 › Output'],
      ['d1_cat_g', c64 + cat5 + rep('relu\n', 400) + 'gap', gOut],
      ['d2_sm32', 'input 32x14x4096\nsoftmax', sOut],
      ['d2_sm32r', 'input 32x14x4096\n' + r47 + 'softmax', sOut, nf],
      ['d2_sm24r', 'input 24x4096\n' + r47 + 'softmax', sOut, nf],
      ['d2_sm10', 'input 32x14x64\n' + rep('softmax\n', 10), 'Softmax #10 › Output'],
    ]
    for (const c of cases) checkStill(...c)
  }, 30000)

  it('completes wave2/3/4/5 bypass, nested/neuron caps, expand & vsLive eviction', () => {
    const parSm = (dim, k) =>
      `input ${dim} @x\n${Array.from({ length: k }, (_, i) => `from @x\nbn\nsoftmax @s${i + 1}\n`).join('')}from @s1\n${Array.from({ length: k - 1 }, (_, i) => `add @s${i + 2}`).join('\n')}`
    const nest998 = 'input 4\n' + rep('block\n', 998) + rep('bn,', 3330) + '\n' + rep('end\n', 998)
    const nest1660 = 'input 4\n' + rep('block\n', 1660) + rep('bn,', 3330)
    const flat1400 = 'input 4\n' + rep('block\nbn\nend\n', 1400)
    const [s30, b6] = [
      Array.from({ length: 30 }, (_, i) => [{ open: 'x' + i }, { build: true }]).flat(),
      rep('bn\n', 6590),
    ]
    const cBlk = 'input 4\nblock "B" collapsed\n' + b6 + 'end'
    const cases = [
      ['d3_conv', 'input 16x16x16\nconv 16 k3 same\n' + r3900, 'Conv 3×3, 16'],
      ['d3_lin', 'input 1024\nlinear 1024\n' + r3900, 'Linear, 1024'],
      ['d3_lin0', 'input 1024\nlinear 1024\n' + r3900, 'Linear, 1024 › Output › 0'],
      ['w2_c1x5', 'input 1x24x4096\n' + rep(ck1, 5) + 'softmax', 'Conv 1×1, 1 #5' + ch0],
      ['w2_c1x40', 'input 1x3x4096\n' + rep(ck1, 40) + 'softmax', 'Conv 1×1, 1 #40 › Output'],
      ['w2_mp1', 'input 1x32x4096\n' + rep('maxpool 1 s1\n', 47) + 'softmax', 'Softmax' + ch0],
      ['w2_ap1', 'input 16x64x64\n' + rep('avgpool 1 s1\n', 47) + 'gap', gOut],
      ['w2_sm8', c4 + rep('softmax\n', 8), 'Conv 1×1, 4'],
      ['w2_smr4', c4 + rep('softmax\nrelu\n', 4), 'Conv 1×1, 4'],
      ['w2_smbn', c4 + rep('softmax\nbn\n', 4), 'Conv 1×1, 4'],
      ['w3_c980', 'input 56x3x3\nconv 980 k3\nflatten\nsoftmax', sOut],
      ['w3_seq4k', 'input 12x4\nlinear 4096\nsoftmax', 'Linear, 4096 › Output'],
      ['w3_l480', 'input 480\nlinear 480\nlinear 480\nsoftmax', 'Linear, 480 #2 › Output'],
      ['w3_l450', 'input 512\nlinear 512\nlinear 450\nsoftmax', 'Linear, 450 › Output'],
      ['w3_l450u', 'input 512\nlinear 512\nlinear 450\nsoftmax', 'Linear, 450 › Output › 0'],
      ['w3_g730', 'input 730x26x26\nbn\ngap\nsoftmax', sOut],
      ['w3_g790', 'input 790x25x25\ngap\nsoftmax', sOut],
      ['w3_g512', 'input 512x26x26\ngap\nlinear 100\nsoftmax', 'Linear, 100 › Output'],
      ['w3_p3sm', parSm('24x4096', 3), 'Add #2 › Output'],
      ['w3_p4sm', parSm('16x4096', 4), 'Add #3 › Output'],
      ['nest998_b', nest998, '', { view: 'blocks' }, 2.5e6],
      ['nest998_t', nest998, '', { view: 'table' }, 2.5e6],
      ['nest1660', nest1660, '', { view: 'blocks' }, 2.5e6],
      ['flat1400', flat1400, '', { view: 'blocks' }, 1.5e6],
      ['w5_neu', rep('9->', 6660) + '9', '', { view: 'neurons' }, 1e5],
      ['w5_etab', 'input 4\n' + b6, '', { view: 'table', steps: s30 }, 4.5e6, { step: 0 }],
      ['w5_eblk', cBlk, '', { view: 'blocks', steps: s30 }, 1e5, { step: 0 }],
      ['w5_eneu', cBlk, '', { view: 'neurons', steps: s30 }, 1e5, { step: 0 }],
    ]
    for (const c of cases) checkStill(...c)
    const [pN, pF] = [parse(nest998), parse(flat1400)]
    expect(pN.groups.length <= 16 && pN.errors.length > 0).toBe(true)
    expect(pF.groups.length <= 128 && pF.errors.length > 0).toBe(true)
    const smCtx = contextAll(clean({ spec: 'input 1700x32x1\nsoftmax' }))
    const [vs, smN] = [smCtx.values(), smCtx.M.nodes[1]]
    for (let i = 0; i < 50080; i++) (i & 31 || vs.reset(), vs.V(smN, [i >> 5, i & 31, 0]))
    expect((vs.reset(), vs.V(smN, [1650, 0, 0]))).toBe(1)
    const vc = [4, 5, 6].map((n) => context(clean({ spec: `input ${n}\nlinear 2` }), {}))
    ;(M.resolve(vc[0], 'Linear, 2 › Output'), vc.forEach((x) => x.values()))
    expect(!vc[0].Vs && !Object.keys(vc[0].lt).length && !!vc[1].Vs && !!vc[2].Vs).toBe(true)
    expect(!!vc[0].values() && !vc[1].Vs && !Object.keys(vc[1].lt).length).toBe(true)
  }, 30000)

  it('rejects 1e400, bad dropout/options, 4D inputs, empty block quote & invalid drill frames', () => {
    const bad = ['input 1x2x3x4', 'input 4x4x4\ngn 1e400', 'input 4 tokens\nembed 4 1e400']
    const groups = `input 4::dropout 1e400|dropout -0.5|dropout 1.5|linear 1e400
input 3x8x8::conv 6 k1e400|conv 1e400 k3|conv 6 k3 s1e400|convT 4 k1e400|patch 1e400 1e400|conv 6 K0.|conv 6 S0.|conv 6 P0.|conv 6 D0.|conv 6 G0.|conv 6 K1e400|conv 6 k++3|conv 6 kInf
input 1x4x4::upsample 1e400|maxpool 1e400|avgpool 1e400|upsample ++2|upsample --2|upsample Inf
input 4x8::attn 1e400|attn h1e400|ffn 1e400|lstm 1e400|gru 1e400|attn H0.|lstm 8 N0.|lstm 8 LAYERS=0.|lstm 8 n=2`
    for (const [p, xs] of groups.split('\n').map((r) => r.split('::')))
      for (const x of xs.split('|')) bad.push(p + '\n' + x)
    for (const spec of bad) {
      const p = parse(spec)
      expect(p.errors.length, spec).toBeGreaterThan(0)
      expect(pytorch({ spec }), spec).toMatch(/^# Fix the problems/)
      for (const n of p.nodes) noBad(n.label, spec)
      for (const view of ['blocks', 'table']) noBad(still(clean({ spec, view })), spec)
    }
    const e0 = parse('block "b" ""\ninput 4\nend').errors[0]
    expect(!!e0 && !e0.msg.includes('[object Object]')).toBe(true)
    for (const ok of ['dropout', 'dropout 0', 'dropout 0.25', 'dropout 0.5', 'dropout 1'])
      expect(parse('input 4\n' + ok).errors, ok).toEqual([])
    const m = clean({ spec: 'input 3x8x8\nconv 4 k3\nrelu' })
    const c = contextAll(m)
    for (const idx of [[0], [NaN, NaN, NaN]])
      noBad(DRILL.drawNeuron(c.M, c.G, c.values(), 1, idx, { dark: true }).svg, 'bad-neuron')
    const lt = DRILL.layerTensors(c.M, c.G, c.values(), c.G.nodes[1]).tensors
    const imgT = lt.find((t) => t.s.t === 'img')
    for (const ch of [NaN, 0.5]) noBad(DRILL.drawSlice(c.M, imgT, ch, { dark: true }), 'bad-slice')
    const L1 = { lv: 'layer', key: 'n1' }
    const nfF = (idx) => [L1, { lv: 'neuron', key: 'n1', nid: 1, idx }]
    const sfF = (ch) => [L1, { lv: 'slice', key: 'n1', tid: 'n0', c: ch }]
    const badF = [[], nfF(null), nfF([NaN, NaN, NaN]), nfF([Infinity, 0, 0]), nfF([0.5, 0, 0])]
    for (const f of [...badF, sfF(NaN), sfF(Infinity), sfF(0.5)])
      expect(levelCardHtml(m, c, f)).toBe('')
    const gM = clean({ spec: 'block "B" collapsed\ninput 4\nlinear 4\nend' })
    const gC = context(gM, {})
    gC.M.groups[0].repeat = Infinity
    noBad(cardHtml(gM, gC, gC.G.nodes[0], true), 'repeat-inf-card')
    for (const f of ['drawBlocks', 'drawTensors']) noBad(NN[f](gC.M, gC.G, { dark: true }).svg, f)
  }, 30000)

  it('blocks VM-realm & in-realm JSDOM Object.prototype pollution and PP-to-XSS completely', () => {
    const script = M.buildNeuralNetBrowserScript()
    const [cleanCtx, pollCtx] = [0, 1].map(() => vm.createContext({ setTimeout, clearTimeout }))
    vm.runInContext(script, cleanCtx)
    const pp = `var P=Object.prototype;P.open={"Stage 1":true};P.zoom="Input › The input";P.view="table";P.flow="right";
      P.steps=[{build:true}];P.standalone=true;P.fold=false;P.shapes=false;P.aspect=3.5;P.title="EVIL";P.theme="light";
      P.explore="none";P.step=1;P.stepStart=77;P.build=true;P.pass="forward";P.close="X";P.card={};P.err="EVIL";P.k=9;
      P.s=9;P.p=9;P.d=9;P.g=9;P.h=9;P.layers=9;P.refs=9;P.minor=true;P.merge=true;P.lt={n0:[]};P.group=true;P.unitOf=true;
      P.param=true;P.font="EVIL";P["0"]=4;P["1"]=4;P["2"]="middle";P.sat="EVIL";P.fanin=999;P.get=function(){return 1};
      P._rst=function(){throw 1};P.reset=function(){throw 1};P.anchor='"><script>window.__pp_xss=1<\\/script><text x="0';`
    vm.runInContext(pp + '\n' + script, pollCtx)
    const probe = `(function(){var R=NeuralNetRuntime,m=R.clean({spec:"input 4\\nlinear 2"}),c=R.contextAll(m),
      mp=R.clean(JSON.parse('{"spec":"input 4","open":{"__proto__":true}}')),gC=R.context(R.clean({spec:'block "B" collapsed\\ninput 4\\nlinear 4\\nend'}),{}),
      eC=R.contextAll(R.clean({spec:"input 4\\nlinear"})),eN=R.DRILL.drawNeuron(eC.M,eC.G,eC.values(),1,[0],{dark:true}),
      ln=R.fromTemplate("lenet"),st=R.clean({spec:"input 4\\nlinear 2",steps:[{zoom:"Input"}]});
      return {m:m,s0:R.still({spec:"input 4\\nlinear 2"}),sZ:R.still(R.clean({spec:"input 4\\nlinear 2",zoom:"Input › The input"})),
        sL:R.still(ln),card:R.levelCardHtml(m,c,R.resolve(c,"Input › The input").frames),py:R.pytorch({spec:"input 1x8x8\\nconv 4 k3"}),
        miss:R.parse("input 4\\nlinear").errors.length>0,exp:R.expand(st),grp:R.DRILL.drawLayer(gC.M,gC.G,gC.values(),gC.G.nodes[0],{dark:true}).svg,
        fanin:Object.prototype.hasOwnProperty.call(eN.F,"fanin")&&eN.F.fanin===0,
        proto:Object.getPrototypeOf(mp.open)===Object.prototype&&JSON.stringify(mp.open)==='{"__proto__":true}'};})()`
    const [a, b] = [vm.runInContext(probe, cleanCtx), vm.runInContext(probe, pollCtx)]
    expect(b.proto && b.miss && b.fanin && !JSON.stringify(b).includes('<script')).toBe(true)
    noBad(b.sL, 'sat-lenet')
    expect(b).toEqual(a)
    const domPoll = `{"view":"table","open":{"Stage 1":true},"zoom":"Input › The input","explore":"none","card":{},"unitOf":true,"param":true,"err":"EVIL","sat":"EVIL","0":true,"anchor":"\\"><script>window.__pp_xss=1</script><text x=\\"0"}`
    const runDom = (pollute) => {
      const w = new JSDOM('<!doctype html><div id="a"></div>', { runScripts: 'dangerously' }).window
      try {
        if (pollute) Object.assign(w.Object.prototype, JSON.parse(domPoll))
        w.document.head.appendChild(w.document.createElement('script')).textContent = script
        const [R, root] = [w.NeuralNetRuntime, w.document.getElementById('a')]
        const api = R.attach(root, R.clean({ spec: 'input 4\nlinear 2' }))
        const init = root.innerHTML
        const ev = new w.MouseEvent('click', { bubbles: true })
        root.querySelector('[data-key="n0"]').dispatchEvent(ev)
        const res = { init, path: api.path(), zoomed: root.innerHTML, xss: !!w.__pp_xss }
        return (api.destroy(), res)
      } finally {
        w.close()
      }
    }
    const [dClean, dPoll] = [runDom(false), runDom(true)]
    expect(!dPoll.xss && !dPoll.zoomed.includes('<script')).toBe(true)
    expect(dPoll).toEqual(dClean)
  }, 30000)
})
