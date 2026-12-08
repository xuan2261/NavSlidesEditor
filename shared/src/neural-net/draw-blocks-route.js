function createDrawBlocksRoute(d) {
  var boxOf = d.boxOf
  var M_ = Math

  function routeBlockEdge(e, M, Lo, vert, up, sideUse) {
    var A = boxOf(e.a)
    var B = boxOf(e.b)
    var pts
    var label = null
    if (e.a.col !== e.b.col) {
      if (vert) {
        var right = e.b.cx > e.a.cx
        var xa = right ? A.x + A.w : A.x
        var xb = right ? B.x : B.x + B.w
        var xm = right ? M_.max(xa, xb - 34) : M_.min(xa, xb + 34)
        pts = [
          [xa, e.a.cy],
          [xm, e.a.cy],
          [xm, e.b.cy],
          [xb, e.b.cy],
        ]
        label =
          M_.abs(e.a.cy - e.b.cy) < 1
            ? [(xa + xb) / 2, e.a.cy - 6, 'middle']
            : [xm + 6, (e.a.cy + e.b.cy) / 2]
      } else {
        var below = e.b.cy > e.a.cy
        var ya = below ? A.y + A.h : A.y
        var yb = below ? B.y : B.y + B.h
        var ym = below ? M_.max(ya, yb - 30) : M_.min(ya, yb + 30)
        pts = [
          [e.a.cx, ya],
          [e.a.cx, ym],
          [e.b.cx, ym],
          [e.b.cx, yb],
        ]
        label = [(e.a.cx + e.b.cx) / 2, ym - 5]
      }
    } else if (Lo.per && e.a.line !== e.b.line && e.primary) {
      var lanesN = Lo.cols[0].lanes
      var yg =
        e.a.line * Lo.lineH +
        ((lanesN - 1) * Lo.LANE + 40 + 30 + lanesN * Lo.LANE + 46 + 40 - 30) / 2
      pts = [
        [A.x + A.w, e.a.cy],
        [A.x + A.w + 14, e.a.cy],
        [A.x + A.w + 14, yg],
        [B.x - 14, yg],
        [B.x - 14, e.b.cy],
        [B.x, e.b.cy],
      ]
      label = [(A.x + A.w + B.x) / 2, yg - 5, 'middle']
    } else if (!e.primary && e.b.circle && e.a.lane !== e.b.lane) {
      var fromRight = e.a.cx > e.b.cx || e.a.cy > e.b.cy
      if (vert) {
        var sy0 = up ? A.y : A.y + A.h
        pts = [
          [e.a.cx, sy0],
          [e.a.cx, e.b.cy],
          [fromRight ? B.x + B.w : B.x, e.b.cy],
        ]
      } else {
        pts = [
          [A.x + A.w, e.a.cy],
          [e.b.cx, e.a.cy],
          [e.b.cx, e.a.cy > e.b.cy ? B.y + B.h : B.y],
        ]
      }
    } else if (!e.primary && e.a.lane === e.b.lane && M_.abs(e.a.row - e.b.row) > 1) {
      var key = e.a.col + ':' + e.a.lane
      var k = (sideUse[key] = (sideUse[key] || 0) + 1)
      var gap = 18 + 10 * (k - 1)
      if (vert) {
        var xs = A.x + A.w + gap
        pts = [
          [A.x + A.w, e.a.cy],
          [xs, e.a.cy],
          [xs, e.b.cy],
          [B.x + B.w, e.b.cy],
        ]
      } else {
        var ys = A.y + A.h + gap
        pts = [
          [e.a.cx, A.y + A.h],
          [e.a.cx, ys],
          [e.b.cx, ys],
          [e.b.cx, B.y + B.h],
        ]
      }
    } else {
      var fwd = vert ? (up ? -1 : 1) : 1
      var start = vert ? [e.a.cx, fwd > 0 ? A.y + A.h : A.y] : [A.x + A.w, e.a.cy]
      var end = vert ? [e.b.cx, fwd > 0 ? B.y : B.y + B.h] : [B.x, e.b.cy]
      if (M.cols[e.a.col].dir < 0) {
        start = vert ? [e.a.cx, fwd > 0 ? A.y : A.y + A.h] : [A.x, e.a.cy]
        end = vert ? [e.b.cx, fwd > 0 ? B.y + B.h : B.y] : [B.x + B.w, e.b.cy]
      }
      var bend = function (s0, e0) {
        var dd = e0 - s0
        var k2 = M_.min(M_.abs(dd) / 2, 20) * (dd > 0 ? 1 : dd < 0 ? -1 : 0)
        return e.a.lane < e.b.lane ? s0 + k2 : e0 - k2
      }
      if (vert ? start[0] === end[0] : start[1] === end[1]) {
        pts = [start, end]
      } else if (vert) {
        var my = bend(start[1], end[1])
        pts = [start, [start[0], my], [end[0], my], end]
      } else {
        var mx = bend(start[0], end[0])
        pts = [start, [mx, start[1]], [mx, end[1]], end]
      }
      label = vert
        ? [M_.max(start[0], end[0]) + 7, (start[1] + end[1]) / 2 + 3.5]
        : [(start[0] + end[0]) / 2, M_.min(start[1], end[1]) - 6]
    }
    return { pts: pts, label: label }
  }

  return { routeBlockEdge: routeBlockEdge }
}

const svgH = require('./svg-helpers.js')
const api = createDrawBlocksRoute(svgH)
module.exports = { ...api, createDrawBlocksRoute }
