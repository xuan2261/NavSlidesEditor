function createDrillTensorView(d) {
  var hasOwn = d.hasOwn
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var drillTheme = d.drillTheme
  var heat = d.heat
  var Canvas = d.Canvas
  var txt = d.txt
  var sample = d.sample
  var scaleOf = d.scaleOf
  var legend = d.legend
  var svgTag = d.svgTag
  var unitAttrs = d.unitAttrs
  var tipStr = d.tipStr
  var drawImgTensor = d.drawImgTensor
  var drawMatTensor = d.drawMatTensor

  function drawVec(C, T, th) {
    var n = T.s.d[0]
    var idx =
      n <= 48
        ? sample(n, 48)
        : sample(40, 40).concat(
            sample(8, 8).map(function (i) {
              return n - 8 + i
            })
          )
    var vals = idx.map(function (i) {
      return T.val([i])
    })
    var sc = scaleOf(vals, T.signed)
    var R = 11
    var per = 16
    var GAP = 30
    idx.forEach(function (i, k) {
      var col = Math.floor(k / per)
      var row = k % per
      var x = col * 64 + (n > 48 && k >= 40 ? 64 : 0)
      var y = row * GAP
      var circle = svgTag('circle', {
        cx: x,
        cy: y,
        r: R,
        fill: heat(vals[k], sc, T.signed, th),
        stroke: th.edge,
        'stroke-width': 1,
      })
      C.add(svgTag('g', unitAttrs(T, [i]), tipStr(T, [i], vals[k]) + circle))
      C.add(
        txt(x - R - 4, y + 3.5, String(i), {
          anchor: 'end',
          size: 8.5,
          font: DRILL_MONO,
          fill: th.faint,
        })
      )
      C.grow(x - R - 26, y - R, x + R, y + R)
    })
    if (n > 48) {
      C.add(
        txt(
          Math.floor(40 / per) * 64 + 32,
          7 * GAP,
          '⋯ ' + (n - 48).toLocaleString('en-US') + ' more',
          {
            anchor: 'middle',
            size: 11,
            fill: th.muted,
          }
        )
      )
    }
    legend(C, th, sc, T.signed, -20, per * GAP + 10)
  }

  function drawIds(C, T, th) {
    sample(T.s.d[0], 24).forEach(function (i, k) {
      var x = (k % 12) * 52
      var y = Math.floor(k / 12) * 40
      C.add(
        svgTag('rect', {
          x: x,
          y: y,
          width: 46,
          height: 26,
          rx: 4,
          fill: th.panel,
          stroke: th.edge,
        }) +
          txt(x + 23, y + 17, String(T.val([i])), {
            anchor: 'middle',
            size: 10,
            font: DRILL_MONO,
            fill: th.ink,
          }) +
          txt(x + 23, y + 38, 't' + i, {
            anchor: 'middle',
            size: 8.5,
            font: DRILL_MONO,
            fill: th.faint,
          })
      )
      C.grow(x, y, x + 46, y + 40)
    })
  }

  function drawTensor(_M, T, o) {
    o = o || {}
    var th = drillTheme(ownProp(o, 'dark'))
    var C = Canvas()
    if (!T || !T.s || !T.s.d) return C.svg(th)
    if (hasOwn(T, '_rst') && typeof T._rst === 'function') T._rst()
    var t = T.s.t
    if (t === 'vec') drawVec(C, T, th)
    else if (t === 'img') drawImgTensor(C, T, th)
    else if (t === 'seq' || t === 'mat' || t === 'filt') drawMatTensor(C, T, th)
    else drawIds(C, T, th)
    return C.svg(th)
  }

  return { drawTensor: drawTensor }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const tg = require('./drill-tensor-grid.js')
const api = createDrillTensorView({ ...sh, ...dm, ...dc, ...tg })
module.exports = { ...api, createDrillTensorView }
