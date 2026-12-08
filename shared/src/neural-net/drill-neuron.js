function createDrillNeuron(d) {
  var hasOwn = d.hasOwn
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var f2 = d.f2
  var heat = d.heat
  var drillTheme = d.drillTheme
  var Canvas = d.Canvas
  var txt = d.txt
  var idxText = d.idxText
  var ACT = d.ACT
  var LAYERS = d.LAYERS
  var neuronChain = d.neuronChain
  var fanInTerms = d.fanInTerms
  var drawFanIn = d.drawFanIn
  var drawActPlot = d.drawActPlot
  var softmaxBars = d.softmaxBars
  var svgTag = d.svgTag

  function drawNeuron(M, G, Vs, nid, idx, o) {
    o = o || {}
    if (hasOwn(Vs, 'reset') && typeof Vs.reset === 'function') Vs.reset()
    var th = drillTheme(ownProp(o, 'dark'))
    var C = Canvas()
    var chain = neuronChain(G, M, nid)
    var host = chain.length ? chain[0] : null
    var idxOk =
      !!host &&
      !!host.out &&
      !!host.out.d &&
      Array.isArray(idx) &&
      idx.length === host.out.d.length &&
      idx.every(function (v, i) {
        return (
          typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0 && v < host.out.d[i]
        )
      })
    if (!host || host.err || host.blocked || !idxOk) {
      return {
        svg: C.svg(th, 24),
        F: { terms: [], b: 0, fanin: 0, kind: 'formula', formula: '', note: '', thumb: null },
        chain: chain,
        out: 0,
        z: 0,
      }
    }
    var F = fanInTerms(M, Vs, host, idx)
    var cy = 0
    var fi = drawFanIn(C, M, G, Vs, F, chain, host, idx, th, cy)
    var x = fi.x
    var z = fi.z
    chain = fi.chain
    var cur = z
    var steps = F.kind === 'pass' ? chain : chain.slice(1)
    steps.forEach(function (n) {
      if (!n || n.err || n.blocked) return
      var nx = x + 96
      if (ACT[n.type]) {
        cur = drawActPlot(C, th, n, cur, nx, cy, x, LAYERS)
        x = nx + 190
      } else if (n.type === 'softmax') {
        cur = softmaxBars(C, M, Vs, n, idx, nx, cy, th, x, cur)
        x = nx + 220
      } else {
        var bw = 170
        var nv = Vs.V(n, idx)
        var lbl = n.label
        var extra =
          n.type === 'bn' || n.type === 'ln' || n.type === 'gn'
            ? 'γ ' +
              f2(Vs.param(n, 'gamma', [idx[0]])) +
              ' · β ' +
              f2(Vs.param(n, 'beta', [idx[0]]))
            : n.type === 'dropout'
              ? 'identity when presenting'
              : ''
        C.add(
          svgTag('line', {
            x1: x,
            y1: cy,
            x2: nx - 6,
            y2: cy,
            stroke: th.edge,
            'stroke-width': 1.3,
            'marker-end': 'url(#dz-arrow)',
          }) +
            txt((x + nx) / 2, cy - 8, f2(cur), {
              anchor: 'middle',
              size: 14.5,
              font: DRILL_MONO,
              fill: th.muted,
            })
        )
        C.add(
          svgTag('rect', {
            x: nx,
            y: cy - 26,
            width: bw,
            height: 52,
            rx: 8,
            fill: th.panel,
            stroke: th.line,
          }) +
            txt(nx + bw / 2, cy - 6, lbl, {
              anchor: 'middle',
              size: 13.5,
              weight: 600,
              fill: th.ink,
            }) +
            txt(nx + bw / 2, cy + 12, extra, {
              anchor: 'middle',
              size: 11.5,
              font: DRILL_MONO,
              fill: th.muted,
            })
        )
        C.grow(nx, cy - 26, nx + bw, cy + 26)
        cur = nv
        x = nx + bw
      }
    })
    var last = chain.length ? chain[chain.length - 1] : host
    var outV = Vs.V(M.nodes[last.id], idx)
    var ox = x + 70
    C.add(
      svgTag('line', {
        x1: x,
        y1: cy,
        x2: ox - 22,
        y2: cy,
        stroke: th.edge,
        'stroke-width': 1.3,
        'marker-end': 'url(#dz-arrow)',
      })
    )
    C.add(
      svgTag('circle', {
        cx: ox,
        cy: cy,
        r: 18,
        fill: heat(
          outV,
          isFinite(outV) ? Math.max(1e-6, Math.abs(outV)) : 1,
          !Vs.nonneg(M.nodes[last.id]),
          th
        ),
        stroke: th.accent,
        'stroke-width': 2.2,
      }) +
        txt(ox, cy + 36, f2(outV), {
          anchor: 'middle',
          size: 14.5,
          weight: 700,
          font: DRILL_MONO,
          fill: th.ink,
        }) +
        txt(ox, cy - 28, 'unit ' + idxText(idx), {
          anchor: 'middle',
          size: 14.5,
          font: DRILL_MONO,
          fill: th.muted,
        })
    )
    C.grow(ox - 40, cy - 40, ox + 40, cy + 44)
    return { svg: C.svg(th, 24), F: F, chain: neuronChain(G, M, nid), out: outV, z: z }
  }

  return { drawNeuron: drawNeuron }
}

const sh = require('./shapes-and-helpers.js')
const lseq = require('./layers-seq.js')
const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const nt = require('./drill-neuron-trace.js')
const np = require('./drill-neuron-plots.js')
const nf = require('./drill-neuron-fanin.js')
const api = createDrillNeuron({ ...sh, ...lseq, ...dm, ...dc, ...nt, ...np, ...nf })
module.exports = { ...api, createDrillNeuron }
