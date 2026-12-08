function createDrillLevels(d) {
  var hasOwn = d.hasOwn
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var f2 = d.f2
  var drillTheme = d.drillTheme
  var heat = d.heat
  var Canvas = d.Canvas
  var txt = d.txt
  var sample = d.sample
  var scaleOf = d.scaleOf
  var legend = d.legend
  var idxText = d.idxText
  var svgTag = d.svgTag

  function drawSlice(_M, T, c, o) {
    o = o || {}
    var dark = ownProp(o, 'dark')
    var th = drillTheme(dark)
    var C = Canvas()
    if (
      !T ||
      !T.s ||
      !T.s.d ||
      T.s.d.length < 3 ||
      typeof c !== 'number' ||
      !isFinite(c) ||
      Math.floor(c) !== c ||
      c < 0 ||
      c >= T.s.d[0]
    ) {
      return C.svg(th)
    }
    if (hasOwn(T, '_rst') && typeof T._rst === 'function') T._rst()
    var s = T.s
    var rs = sample(s.d[1], 32)
    var cs = sample(s.d[2], 32)
    var cell = Math.min(24, 420 / Math.max(rs.length, cs.length))
    var vals = []
    rs.forEach(function (r) {
      cs.forEach(function (q) {
        vals.push(T.val([c, r, q]))
      })
    })
    var sc = scaleOf(vals, T.signed)
    var k = 0
    var show = cell >= 20
    rs.forEach(function (r, ri) {
      cs.forEach(function (q, cj) {
        var v = vals[k++]
        var idx = [c, r, q]
        var x = cj * cell
        var y = ri * cell
        var attrs = { class: 'nn-node dz' }
        if (T.unit != null) {
          attrs['data-nid'] = T.unit
          attrs['data-idx'] = idx.join(',')
        }
        var rect = svgTag('rect', {
          x: drillN1(x),
          y: drillN1(y),
          width: drillN1(cell - 0.8),
          height: drillN1(cell - 0.8),
          rx: show ? 2 : 0,
          fill: heat(v, sc, T.signed, th),
        })
        var label = show
          ? txt(x + cell / 2, y + cell * 0.62, f2(v).replace(/^(−?)0\./, '$1.'), {
              anchor: 'middle',
              size: 7,
              font: DRILL_MONO,
              fill: Math.abs(v) > sc * 0.55 ? (dark ? '#111' : '#fff') : th.muted,
            })
          : ''
        var tip = svgTag('title', null, drillEsc('Unit ' + idxText(idx) + ' = ' + f2(v)))
        C.add(svgTag('g', attrs, tip + rect + label))
      })
    })
    C.grow(-24, -20, cs.length * cell, rs.length * cell)
    var sub =
      'Channel ' +
      c +
      ' of ' +
      T.name.toLowerCase() +
      ', ' +
      s.d[1] +
      '×' +
      s.d[2] +
      (rs.length < s.d[1]
        ? ', every ' + Math.round(s.d[1] / rs.length) + ' rows and columns'
        : '') +
      (T.unit != null ? ' · click a unit' : '')
    C.add(txt(0, -8, sub, { size: 10, fill: th.muted }))
    for (var ri = 0; ri < rs.length; ri += Math.max(1, Math.ceil(rs.length / 8))) {
      C.add(
        txt(-5, ri * cell + cell * 0.7, String(rs[ri]), {
          anchor: 'end',
          size: 8.5,
          font: DRILL_MONO,
          fill: th.faint,
        })
      )
    }
    legend(C, th, sc, T.signed, 0, rs.length * cell + 12)
    return C.svg(th)
  }

  return { drawSlice: drawSlice }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const lv = require('./drill-layer-view.js')
const tv = require('./drill-tensor-view.js')
const api = createDrillLevels({ ...sh, ...dm, ...dc })
module.exports = { drawLayer: lv.drawLayer, drawTensor: tv.drawTensor, ...api, createDrillLevels }
