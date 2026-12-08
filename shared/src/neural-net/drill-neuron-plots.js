function createDrillNeuronPlots(d) {
  var DRILL_MONO = d.DRILL_MONO
  var drillN1 = d.drillN1
  var f2 = d.f2
  var txt = d.txt
  var ACT = d.ACT
  var LAYERS = d.LAYERS
  var svgTag = d.svgTag

  function drawActPlot(C, th, n, cur, nx, cy, x, layersMap) {
    var lMap = layersMap || LAYERS
    var W = 190
    var H = 140
    var safeCur = isFinite(cur) ? cur : cur > 0 ? 10 : cur < 0 ? -10 : 0
    var out = ACT[n.type].f(cur)
    var rx = Math.min(1e6, Math.max(4, Math.ceil(Math.abs(safeCur) * 1.25)))
    var plotCur = Math.max(-rx, Math.min(rx, safeCur))
    var plotOut = ACT[n.type].f(plotCur)
    if (!isFinite(plotOut)) plotOut = plotOut > 0 ? rx : 0
    var ylo = Math.min(-0.5, ACT[n.type].f(-rx))
    var yhi = Math.max(1, ACT[n.type].f(rx))
    if (!isFinite(ylo)) ylo = -rx
    if (!isFinite(yhi) || yhi <= ylo) yhi = Math.max(ylo + 1, rx)
    var px = function (v) {
      return nx + ((v + rx) / (2 * rx)) * W
    }
    var py = function (v) {
      var clamped = isFinite(v) ? Math.max(ylo, Math.min(yhi, v)) : ylo
      return cy + H / 2 - ((clamped - ylo) / (yhi - ylo)) * H
    }
    var path = ''
    for (var i = 0; i <= 80; i++) {
      var v = -rx + (2 * rx * i) / 80
      path += (i ? 'L' : 'M') + drillN1(px(v)) + ' ' + drillN1(py(ACT[n.type].f(v)))
    }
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
        txt((x + nx) / 2, cy - 8, 'z = ' + f2(cur), {
          anchor: 'middle',
          size: 14.5,
          font: DRILL_MONO,
          fill: th.muted,
        })
    )
    C.add(
      svgTag('rect', {
        x: nx,
        y: cy - H / 2 - 26,
        width: W,
        height: H + 50,
        rx: 8,
        fill: th.panel,
        stroke: th.line,
      })
    )
    C.add(
      svgTag('line', {
        x1: nx,
        x2: nx + W,
        y1: drillN1(py(0)),
        y2: drillN1(py(0)),
        stroke: th.faint,
        'stroke-width': 0.7,
      }) +
        svgTag('line', {
          x1: drillN1(px(0)),
          x2: drillN1(px(0)),
          y1: cy - H / 2,
          y2: cy + H / 2,
          stroke: th.faint,
          'stroke-width': 0.7,
        })
    )
    C.add(svgTag('path', { d: path, fill: 'none', stroke: th.accent, 'stroke-width': 2 }))
    C.add(
      svgTag('line', {
        x1: drillN1(px(plotCur)),
        x2: drillN1(px(plotCur)),
        y1: drillN1(py(0)),
        y2: drillN1(py(plotOut)),
        stroke: th.grad,
        'stroke-dasharray': '3 2',
      }) +
        svgTag('line', {
          x1: drillN1(px(plotCur)),
          x2: drillN1(px(0)),
          y1: drillN1(py(plotOut)),
          y2: drillN1(py(plotOut)),
          stroke: th.grad,
          'stroke-dasharray': '3 2',
        }) +
        svgTag('circle', {
          cx: drillN1(px(plotCur)),
          cy: drillN1(py(plotOut)),
          r: 4.5,
          fill: th.grad,
        })
    )
    var lbl =
      lMap && lMap[n.type] ? lMap[n.type].label({ n: [], flags: Object.create(null) }) : n.type
    C.add(
      txt(nx + 10, cy - H / 2 - 10, lbl + '(z) = ' + ACT[n.type].tex, {
        size: 12.5,
        weight: 600,
        fill: th.ink,
      })
    )
    C.add(
      txt(nx + W - 10, cy + H / 2 + 16, 'f(' + f2(cur) + ') = ' + f2(out), {
        anchor: 'end',
        size: 14.5,
        font: DRILL_MONO,
        weight: 600,
        fill: th.grad,
      })
    )
    C.grow(nx, cy - H / 2 - 26, nx + W, cy + H / 2 + 24)
    return out
  }

  return { drawActPlot: drawActPlot }
}

const lseq = require('./layers-seq.js')
const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const nb = require('./drill-neuron-bars.js')
const api = createDrillNeuronPlots({ ...lseq, ...dm, ...dc })
module.exports = { ...nb, ...api, createDrillNeuronPlots }
