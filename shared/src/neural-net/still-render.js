function createStillRender(d) {
  var ownProp = d.ownProp
  var drillEsc = d.drillEsc
  var drawBlocks = d.drawBlocks
  var drawTensors = d.drawTensors
  var drawNeurons = d.drawNeurons
  var drawTable = d.drawTable
  var drawLayer = d.drawLayer
  var drawTensor = d.drawTensor
  var drawSlice = d.drawSlice
  var drawNeuron = d.drawNeuron
  var clean = d.clean
  var stateAt = d.stateAt
  var context = d.context
  var contextAll = d.contextAll
  var resolve = d.resolve
  var trailOf = d.trailOf
  var findT = d.findT
  var SEP = d.SEP
  var SANS_UI = d.SANS_UI
  var own = d.own
  var msgSvg = d.msgSvg
  var aspectOf = d.aspectOf
  var viewBoxOf = d.viewBoxOf

  function netDrawing(m, ctx, state, aspect) {
    var dark = m.theme !== 'light'
    var M = ctx.M
    var G = ctx.G
    if (!M.nodes.length) {
      return {
        svg: msgSvg('Write a layer a line, starting with an input: input 1x28x28', dark),
        w: 480,
        h: 120,
        empty: true,
      }
    }
    var o = {
      dir: m.flow,
      shapes: m.shapes,
      dark: dark,
      closed: ctx.closed,
      aspect: aspect || 0,
      state:
        state && state.mode !== 'none' ? { mode: state.mode, k: state.k } : { mode: 'none', k: 0 },
    }
    var out
    if (m.view === 'blocks') out = drawBlocks(M, G, o)
    else if (m.view === 'tensors') out = drawTensors(M, G, o)
    else if (m.view === 'neurons') out = drawNeurons(M, G, o)
    else out = drawTable(M, G, o)
    if (!out) {
      return {
        svg: msgSvg('The neuron view draws fully connected networks: try Blocks or Tensors', dark),
        w: 480,
        h: 120,
        empty: true,
      }
    }
    return out
  }

  function levelSvg(m, ctx, frames) {
    if (!frames || !frames.length) return ''
    var f = frames[frames.length - 1]
    if (!f) return ''
    var o = { dark: m.theme !== 'light' }
    var Vs = ctx.values()
    if (f.lv === 'layer') return drawLayer(ctx.M, ctx.G, Vs, ctx.G.byKey[f.key], o).svg
    if (f.lv === 'tensor') return drawTensor(ctx.M, findT(ctx, f), o)
    if (f.lv === 'slice') return drawSlice(ctx.M, findT(ctx, f), f.c, o)
    return drawNeuron(ctx.M, ctx.G, Vs, f.nid, f.idx, o).svg
  }

  function still(model, opts) {
    opts = opts || {}
    var m = clean(model)
    var aspect = aspectOf(model, opts)
    var stepOpt = ownProp(opts, 'step')
    var state =
      stepOpt == null ? { mode: 'none', k: 0, open: m.open, zoom: m.zoom } : stateAt(m, stepOpt)
    var dark = m.theme !== 'light'
    var all = state.zoom ? contextAll(m) : null
    var frames = all ? resolve(all, state.zoom).frames : []
    var svg
    if (frames.length) {
      var inner = levelSvg(m, all, frames)
      var vb = viewBoxOf(inner)
      var W = vb[2]
      var H = vb[3]
      var fs = Math.max(11, W / 60)
      var band = fs * 2.2
      var trail =
        trailOf(m, all, frames)
          .map(function (t) {
            return t.label
          })
          .join(SEP) + '  ·  illustrative values'
      svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
        W.toFixed(1) +
        ' ' +
        (H + band).toFixed(1) +
        '" preserveAspectRatio="xMidYMid meet"><text x="0" y="' +
        (fs * 1.2).toFixed(1) +
        '" font-family="' +
        SANS_UI +
        '" font-size="' +
        fs.toFixed(1) +
        '" fill="' +
        (dark ? '#9aa4b6' : '#5b6576') +
        '">' +
        drillEsc(trail) +
        '</text>' +
        inner.replace(
          '<svg ',
          '<svg x="0" y="' +
            band.toFixed(1) +
            '" width="' +
            W.toFixed(1) +
            '" height="' +
            H.toFixed(1) +
            '" '
        ) +
        '</svg>'
    } else {
      svg = netDrawing(m, context(m, state.open), state, aspect).svg
    }
    svg = own(svg).replace(
      '<svg ',
      '<svg style="width:100%;height:100%;display:block;overflow:visible" '
    )
    if (ownProp(opts, 'standalone')) {
      var v = viewBoxOf(svg)
      svg = svg.replace(
        '<svg ',
        '<svg width="' + Math.round(v[2] * 2) + '" height="' + Math.round(v[3] * 2) + '" '
      )
    }
    return svg
  }

  function box(model) {
    var v = viewBoxOf(still(model))
    var w = v[2]
    var h = v[3]
    var k = Math.min(1, 880 / w, 480 / h)
    return { w: Math.max(120, Math.round(w * k)), h: Math.max(60, Math.round(h * k)) }
  }

  return { netDrawing: netDrawing, levelSvg: levelSvg, still: still, box: box }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const db = require('./draw-blocks.js')
const dt = require('./draw-tensors.js')
const dnDraw = require('./draw-neurons.js')
const dTab = require('./draw-table.js')
const dl = require('./drill-levels.js')
const dn = require('./drill-neuron.js')
const mc = require('./model-clean.js')
const ms = require('./model-state.js')
const pl = require('./paths-lookup.js')
const pc = require('./paths-and-cards.js')
const sh2 = require('./still-helpers.js')
const api = createStillRender({
  ...sh,
  ...dm,
  ...db,
  ...dt,
  ...dnDraw,
  ...dTab,
  ...dl,
  ...dn,
  ...mc,
  ...ms,
  ...pl,
  ...pc,
  ...sh2,
})
module.exports = { ...sh2, ...api, createStillRender }
