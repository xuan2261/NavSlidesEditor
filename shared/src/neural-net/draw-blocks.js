function createDrawBlocks(d) {
  var ownProp = d.ownProp
  var theme = d.theme
  var layoutBlocks = d.layoutBlocks
  var finish = d.finish
  var drawGroupFrames = d.drawGroupFrames
  var drawBlockEdges = d.drawBlockEdges
  var drawBlockNodes = d.drawBlockNodes
  var drawColTitles = d.drawColTitles

  function drawBlocks(M, G, o) {
    o = o || {}
    var dark = ownProp(o, 'dark')
    var th = theme(dark)
    var Lo = layoutBlocks(G, M, o)
    var vert = Lo.vert
    var up = ownProp(o, 'dir') === 'up'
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
    drawGroupFrames(M, G, o, th, vert, vis, parts, grow)
    drawBlockEdges(M, G, o, Lo, vert, up, th, st, vis, parts, over, grow)
    drawBlockNodes(G, dark, th, st, vert, vis, parts, grow)
    drawColTitles(M, G, th, b, over, grow)
    return finish(parts.concat(over).join(''), b, th)
  }

  return { drawBlocks: drawBlocks }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const lb = require('./layout-blocks.js')
const svgH = require('./svg-helpers.js')
const bf = require('./draw-blocks-frames.js')
const be = require('./draw-blocks-edges.js')
const bn = require('./draw-blocks-nodes.js')
const api = createDrawBlocks({ ...sh, ...pal, ...lb, ...svgH, ...bf, ...be, ...bn })
module.exports = { ...api, createDrawBlocks }
