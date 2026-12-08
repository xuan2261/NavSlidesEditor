function createDrawTensors(d) {
  var n1 = d.n1
  var esc = d.esc
  var ownProp = d.ownProp
  var SANS = d.SANS
  var theme = d.theme
  var finish = d.finish
  var tdims = d.tdims
  var drawTensorBox = d.drawTensorBox

  function drawTensors(M, G, o) {
    o = o || {}
    var dark = ownProp(o, 'dark')
    var th = theme(dark)
    var parts = []
    var over = []
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    var grow = function (x0, y0, x1, y1) {
      if (x0 < b.x0) b.x0 = x0
      if (y0 < b.y0) b.y0 = y0
      if (x1 > b.x1) b.x1 = x1
      if (y1 > b.y1) b.y1 = y1
    }
    var rawSt = ownProp(o, 'state')
    var st = { mode: ownProp(rawSt, 'mode') || 'none', k: ownProp(rawSt, 'k') || 0 }
    var vis = function (nd) {
      return st.mode !== 'build' || nd.order < st.k
    }
    var nodesByCol = Object.create(null)
    G.nodes.forEach(function (nd) {
      ;(nodesByCol[nd.col] = nodesByCol[nd.col] || []).push(nd)
    })
    var edgesByCol = Object.create(null)
    G.edges.forEach(function (e) {
      if (e.primary && e.a.col === e.b.col) return
      ;(edgesByCol[e.b.col] = edgesByCol[e.b.col] || []).push(e)
    })
    var bandY = 0
    var pos = Object.create(null)
    M.cols.forEach(function (c, ci) {
      var mine = nodesByCol[ci]
      if (!mine || !mine.length) return
      var maxH = -Infinity
      for (var mi = 0; mi < mine.length; mi++) {
        var qm = tdims(mine[mi].out)
        var qh = qm.h + qm.w * 0.42
        if (qh > maxH) maxH = qh
      }
      var y0 = bandY + 60 + maxH / 2
      var x = 0
      if (c.name) {
        over.push(
          '<text x="0" y="' +
            n1(bandY + 14) +
            '" font-family="' +
            SANS +
            '" font-size="12" font-weight="700" fill="' +
            th.muted +
            '">' +
            esc(c.name) +
            '</text>'
        )
      }
      mine.forEach(function (nd) {
        var q = tdims(nd.out)
        var dx = q.w * 0.55
        var dy = -q.w * 0.42
        pos[nd.key] = { x: x, y: y0, q: q, dx: dx, dy: dy }
        var step = nd.kind === 'layer' && (nd.node.type === 'flatten' || nd.node.minor) ? 26 : 34
        x += q.t + dx + step
      })
      mine.forEach(function (nd) {
        if (!vis(nd)) return
        var p = pos[nd.key]
        drawTensorBox(nd, p, G, dark, th, st, parts, over, grow)
        var srcList = nd.ins.filter(function (e) {
          return e.primary
        })
        var src = srcList.length ? srcList[0] : null
        var isFilt =
          nd.kind === 'layer' &&
          (nd.node.type === 'conv' || nd.node.type === 'convt' || nd.node.type === 'patch')
        if (isFilt && src && pos[src.a.key] && vis(src.a)) {
          var ps = pos[src.a.key]
          var k = Math.min(ps.q.h * 0.3, 14)
          var sx = ps.x + ps.q.t + ps.dx * 0.5
          var sy = ps.y + ps.dy * 0.5 - k / 2
          var tx = p.x + 1
          var ty = p.y
          parts.push(
            '<path d="M' +
              n1(sx) +
              ' ' +
              n1(sy) +
              'h' +
              n1(k * 0.7) +
              'v' +
              n1(k) +
              'h' +
              n1(-k * 0.7) +
              'Z" fill="' +
              th.accent +
              '" fill-opacity="0.25" stroke="' +
              th.accent +
              '" stroke-width="0.8"/>' +
              '<path d="M' +
              n1(sx + k * 0.7) +
              ' ' +
              n1(sy) +
              'L' +
              n1(tx) +
              ' ' +
              n1(ty) +
              'M' +
              n1(sx + k * 0.7) +
              ' ' +
              n1(sy + k) +
              'L' +
              n1(tx) +
              ' ' +
              n1(ty) +
              '" stroke="' +
              th.accent +
              '" stroke-width="0.8" stroke-opacity="0.7"/>'
          )
        }
      })
      ;(edgesByCol[ci] || []).forEach(function (e) {
        if (!pos[e.a.key] || !pos[e.b.key] || !vis(e.a) || !vis(e.b)) return
        var pa = pos[e.a.key]
        var pb = pos[e.b.key]
        var xa = pa.x + pa.q.t / 2
        var xb = pb.x + pb.q.t / 2
        var ya = pa.y - pa.q.h / 2 + pa.dy
        var yb = pb.y - pb.q.h / 2 + pb.dy
        var lift = Math.min(70, 26 + Math.abs(xb - xa) * 0.08)
        var yTop = Math.min(ya, yb) - lift
        if (e.a.col !== e.b.col) {
          ya = pa.y + pa.q.h / 2 + 4
          yTop = (ya + yb) / 2
        }
        parts.push(
          '<path d="M' +
            n1(xa) +
            ' ' +
            n1(ya) +
            'C' +
            n1(xa) +
            ' ' +
            n1(yTop) +
            ' ' +
            n1(xb) +
            ' ' +
            n1(yTop) +
            ' ' +
            n1(xb) +
            ' ' +
            n1(yb - 2) +
            '" fill="none" stroke="' +
            th.edge +
            '" stroke-dasharray="4 3" stroke-width="1.1" marker-end="url(#nn-arrow)"/>'
        )
        grow(Math.min(xa, xb), yTop, Math.max(xa, xb), yTop)
      })
      bandY = y0 + maxH / 2 + 40
    })
    return finish(parts.concat(over).join(''), b, th, 18)
  }

  return { drawTensors: drawTensors }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const svgH = require('./svg-helpers.js')
const tb = require('./draw-tensors-box.js')
const api = createDrawTensors({ ...sh, ...pal, ...svgH, ...tb })
module.exports = { ...api, createDrawTensors }
