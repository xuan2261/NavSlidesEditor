function createLayoutBlocks(d) {
  var computeLines = d.computeLines
  var ownProp = d.ownProp

  function layoutBlocks(G, M, o) {
    var dir = ownProp(o, 'dir')
    var vert = dir !== 'right'
    var BW = vert ? 178 : 128
    var ROW = vert ? 60 : 186
    var LANE = vert ? BW + 70 : 104
    var COLGAP = vert ? 70 : 60
    var cols = M.cols.map(function (c) {
      return { dir: c.dir, nodes: [], lanes: 0 }
    })
    G.nodes.forEach(function (nd) {
      var col = cols[nd.col]
      var sameIn = nd.ins.filter(function (e) {
        return e.a.col === nd.col
      })
      var cross = nd.ins.filter(function (e) {
        return e.a.col !== nd.col
      })
      var primList = sameIn.filter(function (e) {
        return e.primary
      })
      var prim = primList.length ? primList[0] : sameIn.length ? sameIn[0] : null
      if (col.dir > 0) {
        if (sameIn.length) {
          var maxR = sameIn[0].a.row
          for (var i1 = 1; i1 < sameIn.length; i1++) {
            if (sameIn[i1].a.row > maxR) maxR = sameIn[i1].a.row
          }
          nd.row = maxR + 1
        } else {
          nd.row = 0
        }
      } else {
        var cp = cross.filter(function (e) {
          return e.primary
        })
        var base
        if (sameIn.length) {
          var minR = sameIn[0].a.row
          for (var i2 = 1; i2 < sameIn.length; i2++) {
            if (sameIn[i2].a.row < minR) minR = sameIn[i2].a.row
          }
          base = minR - 1
        } else {
          base = cp.length ? cp[0].a.row : 0
        }
        for (var i3 = 0; i3 < cross.length; i3++) {
          if (!cross[i3].primary && cross[i3].a.row < base) base = cross[i3].a.row
        }
        nd.row = base
      }
      if (!prim) {
        nd.lane = 0
      } else if (nd.branch) {
        var maxLane = -1
        for (var ci = 0; ci < col.nodes.length; ci++) {
          var cx = col.nodes[ci]
          if ((col.dir > 0 ? cx.row >= nd.row : cx.row <= nd.row) && cx.lane > maxLane) {
            maxLane = cx.lane
          }
        }
        nd.lane = (maxLane >= 0 ? maxLane : 0) + 1
      } else if (nd.kind === 'layer' && nd.node.merge) {
        var minL = sameIn[0].a.lane
        for (var i4 = 1; i4 < sameIn.length; i4++) {
          if (sameIn[i4].a.lane < minL) minL = sameIn[i4].a.lane
        }
        nd.lane = minL
      } else {
        nd.lane = prim.a.lane
      }
      col.nodes.push(nd)
      if (nd.lane + 1 > col.lanes) col.lanes = nd.lane + 1
    })
    var minRow = 0
    var maxRow = 0
    G.nodes.forEach(function (nd) {
      if (nd.row < minRow) minRow = nd.row
      if (nd.row > maxRow) maxRow = nd.row
    })
    var off = 0
    var colOff = cols.map(function (c) {
      var o0 = off
      off += c.lanes * LANE + COLGAP
      return o0
    })
    var wrapped = computeLines(G, M, o, cols, minRow, maxRow, vert, ROW, LANE)
    var per = wrapped.per
    var lineH = wrapped.lineH
    var lineOf = wrapped.lineOf
    var lineStart = wrapped.lineStart
    G.nodes.forEach(function (nd) {
      var circle = nd.kind === 'layer' && nd.node.merge && nd.node.type !== 'addnorm'
      nd.w = circle ? 24 : BW
      nd.h = circle
        ? 24
        : (vert ? 32 : 46) + (nd.chips.length ? 13 : 0) + (nd.kind === 'group' ? 6 : 0)
      if (!vert) nd.w = circle ? 24 : BW
      var along = (dir === 'up' ? maxRow - nd.row : nd.row - minRow) * ROW
      var across = colOff[nd.col] + nd.lane * LANE
      nd.line = 0
      if (per) {
        nd.line = lineOf[nd.row]
        along = (nd.row - lineStart[nd.line]) * ROW
        across = nd.line * lineH + nd.lane * LANE
      }
      if (vert) {
        nd.cx = across + BW / 2
        nd.cy = along + 30
      } else {
        nd.cx = along + BW / 2
        nd.cy = across + 40
      }
      nd.circle = circle
    })
    return {
      vert: vert,
      BW: BW,
      ROW: ROW,
      LANE: LANE,
      cols: cols,
      colOff: colOff,
      per: per,
      lineH: lineH,
    }
  }

  return { layoutBlocks: layoutBlocks }
}

const sh = require('./shapes-and-helpers.js')
const wrapMod = require('./layout-blocks-wrap.js')
const api = createLayoutBlocks({ ...sh, ...wrapMod })
module.exports = { ...api, createLayoutBlocks }
