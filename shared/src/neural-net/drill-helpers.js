function createDrillHelpers(d) {
  var DRILL_MONO = d.DRILL_MONO
  var svgTag = d.svgTag
  var txt = d.txt
  var sample = d.sample
  var scaleOf = d.scaleOf
  var heat = d.heat
  var drillN1 = d.drillN1

  function icon(T, cx, cy, th, big) {
    var s = T.s
    if (!s || !s.d) return { svg: '', w: 40, h: 24 }
    var h = ''
    var sz = big ? 1 : 0.72
    var w
    var ht
    var cells = function (rows, cols, cell, x0, y0, val) {
      var vals = []
      var o = ''
      rows.forEach(function (r) {
        cols.forEach(function (c) {
          vals.push(val(r, c))
        })
      })
      var sc = scaleOf(vals, T.signed)
      var q = 0
      rows.forEach(function (r, ri) {
        cols.forEach(function (c, cj) {
          o += svgTag('rect', {
            x: drillN1(x0 + cj * cell),
            y: drillN1(y0 + ri * cell),
            width: drillN1(cell),
            height: drillN1(cell),
            fill: heat(vals[q++], sc, T.signed, th),
          })
        })
      })
      return (
        o +
        svgTag('rect', {
          x: drillN1(x0),
          y: drillN1(y0),
          width: drillN1(cols.length * cell),
          height: drillN1(rows.length * cell),
          fill: 'none',
          stroke: th.edge,
          'stroke-width': 0.8,
        })
      )
    }

    if (s.t === 'vec') {
      var idxVec = s.d[0] <= 12 ? sample(s.d[0], 12) : sample(s.d[0], 10)
      var cell = 12 * sz
      w = cell
      ht = idxVec.length * cell + (s.d[0] > 12 ? cell : 0)
      var y0Vec = cy - ht / 2
      var vals = idxVec.map(function (i) {
        return T.val([i])
      })
      var scVec = scaleOf(vals, T.signed)
      idxVec.forEach(function (i, k) {
        var yVec = y0Vec + k * cell + (s.d[0] > 12 && k >= 6 ? cell : 0)
        h += svgTag('rect', {
          x: drillN1(cx - cell / 2),
          y: drillN1(yVec),
          width: drillN1(cell),
          height: drillN1(cell - 1.5),
          rx: 2,
          fill: heat(vals[k], scVec, T.signed, th),
          stroke: th.edge,
          'stroke-width': 0.6,
        })
      })
      if (s.d[0] > 12) {
        h += txt(cx, y0Vec + 6 * cell + cell * 0.8, '⋮', {
          anchor: 'middle',
          size: 11,
          fill: th.muted,
        })
      }
    } else if (s.t === 'img') {
      var C = Math.min(s.d[0], 5)
      var side = 62 * sz
      var off = 9 * sz
      var rs = sample(s.d[1], 10)
      var cs = sample(s.d[2], 10)
      w = side + off * (C - 1)
      ht = side + off * (C - 1)
      for (var c = C - 1; c >= 0; c--) {
        var x0 = cx - w / 2 + c * off
        var yy0 = cy - ht / 2 + (C - 1 - c) * off
        h += cells(rs, cs, side / Math.max(rs.length, cs.length), x0, yy0, function (r, q) {
          return T.val([c, r, q])
        })
      }
    } else if (s.t === 'seq' || s.t === 'mat') {
      var rr = sample(s.d[0], s.t === 'seq' ? 10 : 12)
      var cc = sample(s.d[1], 14)
      var cl = Math.min(7 * sz, (70 * sz) / Math.max(rr.length, cc.length))
      w = cc.length * cl
      ht = rr.length * cl
      h += cells(rr, cc, cl, cx - w / 2, cy - ht / 2, function (r, q) {
        return T.val([r, q])
      })
    } else if (s.t === 'filt') {
      var F = Math.min(s.d[0], 6)
      var kFilt = s.d[2]
      var fs = Math.min(26, 6 * kFilt) * sz
      var kk = sample(kFilt, 7)
      var gap = 6
      var per = Math.min(F, 3)
      var rowsN = Math.ceil(F / per)
      w = per * fs + (per - 1) * gap
      ht = rowsN * fs + (rowsN - 1) * gap
      for (var f = 0; f < F; f++) {
        var fx = cx - w / 2 + (f % per) * (fs + gap)
        var fy = cy - ht / 2 + Math.floor(f / per) * (fs + gap)
        h += cells(
          kk,
          kk,
          fs / kk.length,
          fx,
          fy,
          (function (ff) {
            return function (r, q) {
              return T.val([ff, 0, r, q])
            }
          })(f)
        )
      }
    } else {
      var ids = sample(s.d[0], 6)
      var bh = 14 * sz
      w = 46 * sz
      ht = ids.length * bh
      ids.forEach(function (i, kId) {
        var yId = cy - ht / 2 + kId * bh
        h +=
          svgTag('rect', {
            x: drillN1(cx - w / 2),
            y: drillN1(yId),
            width: drillN1(w),
            height: drillN1(bh - 2),
            rx: 2,
            fill: th.panel,
            stroke: th.edge,
            'stroke-width': 0.6,
          }) +
          txt(cx, yId + bh * 0.66, String(T.val([i])), {
            anchor: 'middle',
            size: 8.5,
            font: DRILL_MONO,
            fill: th.ink,
          })
      })
    }
    return { svg: h, w: w, h: ht }
  }

  return { icon: icon }
}

const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const dt = require('./drill-tensors.js')
const api = createDrillHelpers({ ...dm, ...dc })
module.exports = { ...dc, ...dt, ...api, createDrillHelpers }
