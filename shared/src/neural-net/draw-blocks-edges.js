function createDrawBlocksEdges(d) {
  var n1 = d.n1
  var esc = d.esc
  var fmt = d.fmt
  var ownProp = d.ownProp
  var MONO = d.MONO
  var routeBlockEdge = d.routeBlockEdge

  function drawBlockEdges(M, G, o, Lo, vert, up, th, st, vis, parts, over, grow) {
    var showShapes = ownProp(o, 'shapes')
    var sideUse = Object.create(null)
    G.edges.forEach(function (e) {
      if (!vis(e.a) || !vis(e.b)) return
      var hot =
        st.mode === 'forward' && e.b.order === st.k - 1
          ? th.accent
          : st.mode === 'backward' && e.a.order === G.nodes.length - st.k
            ? th.grad
            : null
      var routed = routeBlockEdge(e, M, Lo, vert, up, sideUse)
      var pts = routed.pts
      var label = routed.label
      var dPath =
        'M' +
        pts
          .map(function (p) {
            return n1(p[0]) + ' ' + n1(p[1])
          })
          .join('L')
      var col = hot || th.edge
      var marker = hot ? (st.mode === 'backward' ? '-g' : '-h') : ''
      var dash = e.primary ? '' : ' stroke-dasharray="0"'
      parts.push(
        '<path d="' +
          dPath +
          '" fill="none" stroke="' +
          col +
          '" stroke-width="' +
          (hot ? 2.4 : 1.3) +
          '" marker-end="url(#nn-arrow' +
          marker +
          ')"' +
          dash +
          '/>'
      )
      pts.forEach(function (p) {
        grow(p[0], p[1], p[0], p[1])
      })
      if (showShapes && label && e.shape) {
        var t = fmt(e.shape)
        var anchor =
          (label.length > 2 && label[2] === 'middle') || !vert ? ' text-anchor="middle"' : ''
        over.push(
          '<text x="' +
            n1(label[0]) +
            '" y="' +
            n1(label[1]) +
            '"' +
            anchor +
            ' font-family="' +
            MONO +
            '" font-size="9.5" fill="' +
            th.muted +
            '">' +
            esc(t) +
            '</text>'
        )
        grow(
          label[0] - (vert ? 0 : t.length * 3),
          label[1] - 10,
          label[0] + t.length * 6,
          label[1] + 2
        )
      }
    })
  }

  return { drawBlockEdges: drawBlockEdges }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const route = require('./draw-blocks-route.js')
const api = createDrawBlocksEdges({ ...sh, ...pal, ...route })
module.exports = { ...api, createDrawBlocksEdges }
