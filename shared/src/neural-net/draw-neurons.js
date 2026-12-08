function createDrawNeurons(d) {
  var n1 = d.n1
  var esc = d.esc
  var num = d.num
  var ownProp = d.ownProp
  var MONO = d.MONO
  var SANS = d.SANS
  var theme = d.theme
  var famColor = d.famColor
  var finish = d.finish
  var neuronLayers = d.neuronLayers
  var M_ = Math

  function drawNeurons(M, G, o) {
    o = o || {}
    var dark = ownProp(o, 'dark')
    var aspect = ownProp(o, 'aspect')
    var rawSt = ownProp(o, 'state')
    var th = theme(dark)
    var layers = neuronLayers(M, G)
    var st = { mode: ownProp(rawSt, 'mode') || 'none', k: ownProp(rawSt, 'k') || 0 }
    if (!layers) return null
    var R = 9
    var parts = []
    var over = []
    var cols = []
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    var tallest = 0
    for (var ti = 0; ti < layers.length; ti++) {
      var tn = layers[ti].n <= 9 ? layers[ti].n : 9
      if (tn > tallest) tallest = tn
    }
    var gap = aspect > 3 ? 21 : 28
    var X =
      aspect && layers.length > 1
        ? M_.max(
            90,
            M_.min(520, (aspect * ((tallest - 1) * gap + 2 * R + 68) - 116) / (layers.length - 1))
          )
        : 150
    var grow = function (x0, y0, x1, y1) {
      b.x0 = M_.min(b.x0, x0)
      b.y0 = M_.min(b.y0, y0)
      b.x1 = M_.max(b.x1, x1)
      b.y1 = M_.max(b.y1, y1)
    }
    layers.forEach(function (ly, li) {
      var show = ly.n <= 9 ? ly.n : 8
      var ys = []
      var top = -((show - 1) * gap + (ly.n > 9 ? gap : 0)) / 2
      for (var i = 0; i < show; i++) ys.push(top + (i + (ly.n > 9 && i >= 4 ? 1 : 0)) * gap)
      cols.push({ x: li * X, ys: ys, more: ly.n > 9 ? top + 4 * gap : null })
    })
    var vis = function (li) {
      return st.mode !== 'build' || li < st.k
    }
    cols.forEach(function (c, li) {
      if (!li || !vis(li)) return
      var p = cols[li - 1]
      var hot =
        (st.mode === 'forward' && li === st.k - 1) ||
        (st.mode === 'backward' && li === layers.length - st.k + 1)
      var col = hot ? (st.mode === 'backward' ? th.grad : th.accent) : th.edge
      p.ys.forEach(function (ya) {
        c.ys.forEach(function (yb) {
          parts.push(
            '<line x1="' +
              (p.x + R) +
              '" y1="' +
              n1(ya) +
              '" x2="' +
              (c.x - R) +
              '" y2="' +
              n1(yb) +
              '" stroke="' +
              col +
              '" stroke-opacity="' +
              (hot ? 0.55 : 0.22) +
              '" stroke-width="0.8"/>'
          )
        })
      })
    })
    cols.forEach(function (c, li) {
      if (!vis(li)) return
      var ly = layers[li]
      var cc = famColor(li === 0 ? 'io' : 'linear', dark)
      var cur =
        (st.mode === 'forward' && li === st.k - 1) ||
        (st.mode === 'backward' && li === layers.length - st.k)
      var h =
        '<g class="nn-node" data-key="' +
        ly.d.key +
        '"' +
        (st.mode === 'forward' && li > st.k - 1 ? ' opacity="0.38"' : '') +
        '>'
      c.ys.forEach(function (y) {
        h +=
          '<circle cx="' +
          c.x +
          '" cy="' +
          n1(y) +
          '" r="' +
          R +
          '" fill="' +
          cc.fill +
          '" stroke="' +
          (cur ? (st.mode === 'backward' ? th.grad : th.accent) : cc.stroke) +
          '" stroke-width="' +
          (cur ? 2.2 : 1.3) +
          '"/>'
        grow(c.x - R, y - R, c.x + R, y + R)
      })
      if (c.more != null) {
        h +=
          '<text x="' +
          c.x +
          '" y="' +
          n1(c.more + 5) +
          '" text-anchor="middle" font-family="' +
          SANS +
          '" font-size="14" fill="' +
          th.muted +
          '">⋮</text>'
      }
      h += '</g>'
      parts.push(h)
      var maxY = -Infinity
      for (var yi = 0; yi < c.ys.length; yi++) if (c.ys[yi] > maxY) maxY = c.ys[yi]
      var yb = maxY + R + 18
      over.push(
        '<text x="' +
          c.x +
          '" y="' +
          n1(yb) +
          '" text-anchor="middle" font-family="' +
          MONO +
          '" font-size="11" font-weight="600" fill="' +
          th.ink +
          '">' +
          num(ly.n) +
          '</text>'
      )
      var subLabel =
        li === 0 ? ly.d.node.a.label || 'Input' : ly.acts.length ? ly.acts.join(', ') : 'Linear'
      over.push(
        '<text x="' +
          c.x +
          '" y="' +
          n1(yb + 14) +
          '" text-anchor="middle" font-family="' +
          SANS +
          '" font-size="10" fill="' +
          th.muted +
          '">' +
          esc(subLabel) +
          '</text>'
      )
      grow(c.x - 40, yb - 12, c.x + 40, yb + 18)
    })
    return finish(parts.concat(over).join(''), b, th, 18)
  }

  return { drawNeurons: drawNeurons }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const svgH = require('./svg-helpers.js')
const gl = require('./graph-layout.js')
const api = createDrawNeurons({ ...sh, ...pal, ...svgH, ...gl })
module.exports = { ...api, createDrawNeurons }
