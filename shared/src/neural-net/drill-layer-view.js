function createDrillLayerView(d) {
  var hasOwn = d.hasOwn
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var drillTheme = d.drillTheme
  var layerTensors = d.layerTensors
  var Canvas = d.Canvas
  var txt = d.txt
  var icon = d.icon
  var shapeText = d.shapeText
  var svgTag = d.svgTag
  var drawLayerOps = d.drawLayerOps

  function drawLayer(M, G, Vs, dNode, o) {
    o = o || {}
    if (hasOwn(Vs, 'reset') && typeof Vs.reset === 'function') Vs.reset()
    var th = drillTheme(ownProp(o, 'dark'))
    var C = Canvas()
    var LT = layerTensors(M, G, Vs, dNode)
    var halfCount = LT.tensors.filter(function (T) {
      return T.stage !== Math.floor(T.stage)
    }).length
    var STAGE = halfCount > 2 ? 350 : 190
    var byStage = Object.create(null)
    LT.tensors.forEach(function (T) {
      ;(byStage[T.stage] = byStage[T.stage] || []).push(T)
    })
    var mains = Object.keys(byStage)
      .map(Number)
      .filter(function (k) {
        return k === Math.floor(k)
      })
      .sort(function (a, b) {
        return a - b
      })
    var pos = Object.create(null)
    mains.forEach(function (st) {
      var ts = byStage[st]
      var x = st * STAGE
      var tot = 0
      var icons = ts.map(function (T) {
        var I = icon(T, 0, 0, th, true)
        tot += I.h + 46
        return I
      })
      var y = -tot / 2
      ts.forEach(function (T, k) {
        var I = icons[k]
        var cy = y + I.h / 2
        pos[st + ':' + k] = { x: x, y: cy, w: I.w, h: I.h }
        var hit = svgTag('rect', {
          x: drillN1(x - I.w / 2 - 6),
          y: drillN1(cy - I.h / 2 - 6),
          width: drillN1(I.w + 12),
          height: drillN1(I.h + 12),
          rx: 6,
          fill: 'transparent',
          stroke: 'transparent',
          class: 'dz-hit',
        })
        var tip = svgTag(
          'title',
          null,
          drillEsc(T.name + ' · ' + shapeText(T.s) + ' · click to look inside')
        )
        C.add(
          svgTag(
            'g',
            { class: 'nn-node dz', 'data-tid': T.tid },
            tip + icon(T, x, cy, th, true).svg + hit
          )
        )
        C.add(
          txt(x, cy + I.h / 2 + 16, T.name, {
            anchor: 'middle',
            size: 11.5,
            weight: 600,
            fill: th.ink,
          }) +
            txt(x, cy + I.h / 2 + 30, shapeText(T.s), {
              anchor: 'middle',
              size: 9.5,
              font: DRILL_MONO,
              fill: th.muted,
            })
        )
        C.grow(
          x - Math.max(I.w / 2, 50),
          cy - I.h / 2 - 8,
          x + Math.max(I.w / 2, 50),
          cy + I.h / 2 + 34
        )
        y += I.h + 46
      })
    })
    drawLayerOps(C, LT, pos, byStage, th, o)
    return { svg: C.svg(th), LT: LT }
  }

  return { drawLayer: drawLayer }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const dh = require('./drill-helpers.js')
const lo = require('./drill-layer-ops.js')
const api = createDrillLayerView({ ...sh, ...dm, ...dh, ...lo })
module.exports = { ...api, createDrillLayerView }
