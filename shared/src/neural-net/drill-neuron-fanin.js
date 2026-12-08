function createDrillNeuronFanin(d) {
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var f2 = d.f2
  var heat = d.heat
  var txt = d.txt
  var idxText = d.idxText
  var ACT = d.ACT
  var svgTag = d.svgTag
  var drawSumTerms = d.drawSumTerms

  function drawFanIn(C, _M, _G, Vs, F, chain, host, idx, th, cy) {
    if (F.kind === 'sum' || F.kind === 'max' || F.kind === 'mean') {
      var res = drawSumTerms(C, Vs, F, host, idx, th, cy)
      return { x: res.x, z: res.z, chain: chain }
    }
    if (F.kind === 'pass') {
      var p = F.passX
      var canClick = p && p.src && p.src.type !== 'input'
      var pAttrs = { class: 'nn-node dz' }
      if (canClick) {
        pAttrs['data-nid'] = p.src.id
        pAttrs['data-idx'] = p.idx.join(',')
      }
      var pTip =
        (p && p.src ? p.src.label + ' ' + idxText(p.idx) : 'x') +
        (canClick ? ' · click to follow it back' : '')
      var pv = p ? p.x : 0
      C.add(
        svgTag(
          'g',
          pAttrs,
          svgTag('title', null, drillEsc(pTip)) +
            svgTag('circle', {
              cx: 0,
              cy: 0,
              r: 14,
              fill: heat(pv, isFinite(pv) ? Math.max(1, Math.abs(pv)) : 1, true, th),
              stroke: th.edge,
            })
        )
      )
      C.add(
        txt(0, -22, p && p.src ? 'from ' + p.src.label.split(',')[0] + ' ' + idxText(p.idx) : 'x', {
          anchor: 'middle',
          size: 14.5,
          font: DRILL_MONO,
          fill: th.muted,
        }) +
          txt(0, 30, f2(pv), {
            anchor: 'middle',
            size: 13,
            weight: 600,
            font: DRILL_MONO,
            fill: th.ink,
          })
      )
      C.grow(-80, -30, 80, 36)
      var nextChain = ACT[host.type]
        ? [
            {
              type: host.type,
              _self: true,
              label: host.label,
              id: host.id,
              err: null,
              blocked: false,
            },
          ].concat(chain.slice(1))
        : chain.slice(1)
      return { x: 14, z: pv, chain: nextChain }
    }
    var fw = Math.max(260, F.formula.length * 5.6)
    C.add(
      svgTag('rect', {
        x: 0,
        y: -34,
        width: drillN1(fw),
        height: 68,
        rx: 8,
        fill: th.panel,
        stroke: th.line,
      }) +
        txt(14, -12, host.label, { size: 13.5, weight: 700, fill: th.ink }) +
        txt(14, 8, F.formula, { size: 12.5, font: DRILL_MONO, fill: th.muted }) +
        txt(14, 24, 'Too many inputs to draw one by one', { size: 14.5, fill: th.faint })
    )
    C.grow(0, -34, fw, 34)
    return { x: fw, z: Vs.V(host, idx), chain: chain }
  }

  return { drawFanIn: drawFanIn }
}

const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const nterms = require('./drill-neuron-terms.js')
const api = createDrillNeuronFanin({ ...dm, ...dc, ...nterms })
module.exports = { ...api, createDrillNeuronFanin }
