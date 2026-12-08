function createDrillLayerOps(d) {
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var famColor = d.famColor
  var txt = d.txt
  var icon = d.icon
  var shapeText = d.shapeText
  var svgTag = d.svgTag

  function drawLayerOps(C, LT, pos, byStage, th, o) {
    LT.ops.forEach(function (op) {
      var a = pos[Math.floor(op.stage) + ':0']
      var b = pos[Math.ceil(op.stage) + ':0']
      if (!a || !b) return
      var x0 = a.x + a.w / 2 + 12
      var x1 = b.x - b.w / 2 - 12
      var xm = (x0 + x1) / 2
      var mainD =
        'M' +
        drillN1(x0) +
        ' ' +
        drillN1(a.y) +
        'C' +
        drillN1(xm) +
        ' ' +
        drillN1(a.y) +
        ' ' +
        drillN1(xm) +
        ' ' +
        drillN1(b.y) +
        ' ' +
        drillN1(x1) +
        ' ' +
        drillN1(b.y)
      C.add(
        svgTag('path', {
          d: mainD,
          fill: 'none',
          stroke: th.edge,
          'stroke-width': 1.3,
          'marker-end': 'url(#dz-arrow)',
        })
      )
      for (var k = 1; pos[Math.floor(op.stage) + ':' + k]; k++) {
        var s2 = pos[Math.floor(op.stage) + ':' + k]
        var sx = s2.x + s2.w / 2 + 12
        var skipD =
          'M' +
          drillN1(sx) +
          ' ' +
          drillN1(s2.y) +
          'C' +
          drillN1(xm) +
          ' ' +
          drillN1(s2.y) +
          ' ' +
          drillN1(xm) +
          ' ' +
          drillN1(b.y) +
          ' ' +
          drillN1(x1) +
          ' ' +
          drillN1(b.y)
        C.add(
          svgTag('path', {
            d: skipD,
            fill: 'none',
            stroke: th.edge,
            'stroke-width': 1.3,
            'stroke-dasharray': '4 3',
          })
        )
      }
      var ym = (a.y + b.y) / 2
      var fam = famColor(op.n.fam, ownProp(o, 'dark'))
      var lw = Math.max(64, op.label.length * 7.2 + 20)
      C.add(
        svgTag('rect', {
          x: drillN1(xm - lw / 2),
          y: drillN1(ym - 30),
          width: drillN1(lw),
          height: 20,
          rx: 10,
          fill: fam.fill,
          stroke: fam.stroke,
        }) +
          txt(xm, ym - 16.5, op.label, { anchor: 'middle', size: 10.5, weight: 600, fill: fam.ink })
      )
      var pars = byStage[op.stage] || []
      var py = ym + 26
      var per = pars.length > 2 ? 2 : 1
      var colW = 118
      for (var r0 = 0; r0 < pars.length; r0 += per) {
        var row = pars.slice(r0, r0 + per)
        var rh = 0
        row.forEach(function (T) {
          rh = Math.max(rh, icon(T, 0, 0, th, false).h)
        })
        row.forEach(function (T, ci) {
          var I = icon(T, 0, 0, th, false)
          var cx = xm + (ci - (row.length - 1) / 2) * colW
          var cy = py + rh / 2
          var tip = svgTag(
            'title',
            null,
            drillEsc(T.name + ' · ' + shapeText(T.s) + ' · click to look inside')
          )
          var hit = svgTag('rect', {
            x: drillN1(cx - I.w / 2 - 5),
            y: drillN1(cy - I.h / 2 - 5),
            width: drillN1(I.w + 10),
            height: drillN1(I.h + 10),
            rx: 5,
            fill: 'transparent',
            class: 'dz-hit',
          })
          C.add(
            svgTag(
              'g',
              { class: 'nn-node dz', 'data-tid': T.tid },
              tip + icon(T, cx, cy, th, false).svg + hit
            )
          )
          C.add(
            txt(cx, py + rh + 13, T.name, {
              anchor: 'middle',
              size: 10,
              weight: 600,
              fill: th.ink,
            }) +
              txt(cx, py + rh + 26, shapeText(T.s), {
                anchor: 'middle',
                size: 9,
                font: DRILL_MONO,
                fill: th.muted,
              })
          )
          C.grow(cx - 58, cy - I.h / 2, cx + 58, py + rh + 30)
        })
        py += rh + 42
      }
      C.grow(x0, ym - 34, x1, ym)
    })
  }

  return { drawLayerOps: drawLayerOps }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const dm = require('./drill-math.js')
const dh = require('./drill-helpers.js')
const api = createDrillLayerOps({ ...sh, ...pal, ...dm, ...dh })
module.exports = { ...api, createDrillLayerOps }
