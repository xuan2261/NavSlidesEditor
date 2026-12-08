function createLayoutBlocksWrap(d) {
  var ownProp = d.ownProp

  var M_ = Math
  var HOP = Object.prototype.hasOwnProperty

  function computeLines(G, M, o, cols, minRow, maxRow, vert, ROW, LANE) {
    var per = 0
    var lineH = 0
    var wrapOpt = ownProp(o, 'wrap')
    var aspOpt = ownProp(o, 'aspect')
    if (!vert && wrapOpt !== false && cols.length === 1) {
      var R = maxRow - minRow + 1
      var best = Infinity
      lineH = cols[0].lanes * LANE + 46
      for (var n = R; n >= 2; n--) {
        var ratio = (n * ROW) / (M_.ceil(R / n) * lineH) / (aspOpt || 16 / 9)
        var score = M_.abs(M_.log(ratio))
        if (score < best - 0.02) {
          best = score
          per = n
        }
      }
      if (per >= R) per = 0
    }
    var lineOf = Object.create(null)
    var lineStart = []
    if (per) {
      var ok = Object.create(null)
      var span = maxRow - minRow
      var diff = new Array(span + 1)
      var di
      for (di = 0; di <= span; di++) diff[di] = 0
      var markSpan = function (lo, hi) {
        if (lo < minRow) lo = minRow
        if (hi > maxRow) hi = maxRow
        if (lo < hi) {
          diff[lo - minRow]++
          diff[hi - minRow]--
        }
      }
      G.edges.forEach(function (e) {
        if (!e.primary) {
          var a = e.a.row
          var b = e.b.row
          markSpan(a < b ? a : b, a < b ? b : a)
        }
      })
      var groups = M.groups || []
      var closed = ownProp(o, 'closed')
      var gMin = Object.create(null)
      var gMax = Object.create(null)
      G.nodes.forEach(function (nd) {
        for (var gi = 0; gi < nd.groups.length; gi++) {
          var gid = nd.groups[gi]
          if (gMin[gid] == null || nd.row < gMin[gid]) gMin[gid] = nd.row
          if (gMax[gid] == null || nd.row > gMax[gid]) gMax[gid] = nd.row
        }
      })
      groups.forEach(function (g) {
        if (closed && HOP.call(closed, g.id) && closed[g.id]) return
        if (gMin[g.id] != null) markSpan(gMin[g.id], gMax[g.id])
      })
      var cov = 0
      for (var r0 = minRow; r0 < maxRow; r0++) {
        cov += diff[r0 - minRow]
        ok[r0] = cov === 0
      }
      var start = minRow
      var ln = 0
      while (start <= maxRow) {
        var end = Math.min(maxRow, start + per - 1)
        if (end < maxRow) {
          var cut = -1
          for (var r3 = end; r3 >= start + Math.ceil(per / 2) - 1; r3--) {
            if (ok[r3]) {
              cut = r3
              break
            }
          }
          if (cut < 0) {
            for (var r4 = end + 1; r4 < Math.min(maxRow, start + 2 * per); r4++) {
              if (ok[r4]) {
                cut = r4
                break
              }
            }
          }
          if (cut < 0) {
            for (var r6 = end; r6 >= start; r6--) {
              if (ok[r6]) {
                cut = r6
                break
              }
            }
          }
          end = cut < 0 ? end : cut
        }
        for (var r5 = start; r5 <= end; r5++) lineOf[r5] = ln
        lineStart[ln] = start
        ln++
        start = end + 1
      }
    }
    return { per: per, lineH: lineH, lineOf: lineOf, lineStart: lineStart }
  }

  return { computeLines: computeLines }
}

const sh = require('./shapes-and-helpers.js')
const api = createLayoutBlocksWrap(sh)
module.exports = { ...api, createLayoutBlocksWrap }
