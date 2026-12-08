function createDrawBlocksFrames(d) {
  var n1 = d.n1
  var esc = d.esc
  var ownProp = d.ownProp
  var SANS = d.SANS
  var boxOf = d.boxOf

  var HOP = Object.prototype.hasOwnProperty

  function drawGroupFrames(M, G, o, th, vert, vis, parts, grow) {
    var groups = M.groups
    var depthOf = Object.create(null)
    var maxD = Object.create(null)
    var i
    for (i = 0; i < groups.length; i++) {
      var cur = groups[i]
      var steps = 0
      var p = cur
      while (p && p.parent != null && depthOf[p.id] == null && steps <= groups.length) {
        p = groups[p.parent]
        steps++
      }
      var base = p && depthOf[p.id] != null ? depthOf[p.id] : 0
      var dep = base + steps
      depthOf[cur.id] = dep
      maxD[cur.id] = dep
    }
    var ordered = groups.slice().sort(function (x, y) {
      return depthOf[x.id] - depthOf[y.id]
    })
    for (i = ordered.length - 1; i >= 0; i--) {
      var og = ordered[i]
      if (og.parent != null && maxD[og.id] > maxD[og.parent]) {
        maxD[og.parent] = maxD[og.id]
      }
    }
    var boxByG = Object.create(null)
    G.nodes.forEach(function (nd) {
      if (!vis(nd) || !nd.groups.length) return
      var r = boxOf(nd)
      var rx0 = r.x
      var ry0 = r.y
      var rx1 = r.x + r.w
      var ry1 = r.y + r.h
      for (var gi = 0; gi < nd.groups.length; gi++) {
        var gid = nd.groups[gi]
        var bb = boxByG[gid]
        if (!bb) boxByG[gid] = { x0: rx0, y0: ry0, x1: rx1, y1: ry1, col: nd.col }
        else {
          if (rx0 < bb.x0) bb.x0 = rx0
          if (ry0 < bb.y0) bb.y0 = ry0
          if (rx1 > bb.x1) bb.x1 = rx1
          if (ry1 > bb.y1) bb.y1 = ry1
        }
      }
    })
    var closed = ownProp(o, 'closed')
    ordered.forEach(function (g) {
      var bb = boxByG[g.id]
      if (!bb || (closed && HOP.call(closed, g.id) && closed[g.id])) return
      var pad = 12 + 7 * (maxD[g.id] - depthOf[g.id])
      var x0 = bb.x0
      var y0 = bb.y0
      var x1 = bb.x1
      var y1 = bb.y1
      x0 -= pad
      x1 += pad
      y0 -= pad + 15
      y1 += pad
      if (vert) x1 += 28
      var outside = vert && M.cols.length > 1 && bb.col === M.cols.length - 1
      var hasRep = isFinite(g.repeat) && g.repeat > 1
      grow(x0 - (hasRep && vert && !outside ? 44 : 0), y0, x1 + (hasRep && outside ? 44 : 0), y1)
      var rep = ''
      if (hasRep) {
        if (vert) {
          rep =
            '<text x="' +
            n1(outside ? x1 + 8 : x0 - 8) +
            '" y="' +
            n1((y0 + y1) / 2 + 7) +
            '" text-anchor="' +
            (outside ? 'start' : 'end') +
            '" font-family="' +
            SANS +
            '" font-size="20" font-weight="700" fill="' +
            th.ink +
            '">' +
            g.repeat +
            '×</text>'
        } else {
          rep =
            '<text x="' +
            n1(x1 - 10) +
            '" y="' +
            n1(y0 + 17) +
            '" text-anchor="end" font-family="' +
            SANS +
            '" font-size="16" font-weight="700" fill="' +
            th.ink +
            '">' +
            g.repeat +
            '×</text>'
        }
      }
      parts.push(
        '<g class="nn-frame" data-group="' +
          g.id +
          '"><rect x="' +
          n1(x0) +
          '" y="' +
          n1(y0) +
          '" width="' +
          n1(x1 - x0) +
          '" height="' +
          n1(y1 - y0) +
          '" rx="10" fill="' +
          th.ink +
          '" fill-opacity="0.035" stroke="' +
          th.frame +
          '" stroke-dasharray="5 4"/>' +
          '<text class="nn-toggle" data-group="' +
          g.id +
          '" x="' +
          n1(x0 + 10) +
          '" y="' +
          n1(y0 + 15) +
          '" font-family="' +
          SANS +
          '" font-size="11" font-weight="600" fill="' +
          th.muted +
          '">▾ ' +
          esc(g.name) +
          '</text>' +
          rep +
          '</g>'
      )
    })
  }

  function drawColTitles(M, G, th, b, over, grow) {
    var colBox = Object.create(null)
    G.nodes.forEach(function (nd) {
      var x = nd.cx - nd.w / 2
      var y = nd.cy - nd.h / 2
      var cb = colBox[nd.col]
      if (!cb) colBox[nd.col] = { x0: x, y0: y }
      else {
        if (x < cb.x0) cb.x0 = x
        if (y < cb.y0) cb.y0 = y
      }
    })
    M.cols.forEach(function (c, i) {
      var cb = c.name ? colBox[i] : null
      if (!cb) return
      over.push(
        '<text x="' +
          n1(cb.x0) +
          '" y="' +
          n1(b.y0 - 8) +
          '" font-family="' +
          SANS +
          '" font-size="12" font-weight="700" fill="' +
          th.muted +
          '">' +
          esc(c.name) +
          '</text>'
      )
      grow(cb.x0, b.y0 - 22, cb.x0 + 10, cb.y0)
    })
  }

  return { drawGroupFrames: drawGroupFrames, drawColTitles: drawColTitles }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const svgH = require('./svg-helpers.js')
const api = createDrawBlocksFrames({ ...sh, ...pal, ...svgH })
module.exports = { ...api, createDrawBlocksFrames }
