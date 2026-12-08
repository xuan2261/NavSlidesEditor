function createCardsLevel(d) {
  var hasOwn = d.hasOwn
  var drillEsc = d.drillEsc
  var num = d.num
  var layerTensors = d.layerTensors
  var drawNeuron = d.drawNeuron
  var idxText = d.idxText
  var shapeText = d.shapeText
  var f2 = d.f2
  var ACT = d.ACT
  var findT = d.findT
  var cardHtml = d.cardHtml

  var NOTE =
    '<p class="hint">Values are illustrative: seeded random weights, worked out exactly from the layer below wherever that’s quick, so the levels agree.</p>'

  function levelCardHtml(m, ctx, frames) {
    if (!frames || !frames.length || !frames[0]) return ''
    var f = frames[frames.length - 1]
    var dn = ctx.G.byKey[frames[0].key]
    if (!f || !dn) return ''
    var dark = m.theme !== 'light'
    var html = ''
    if (f.lv === 'layer') {
      var LT = layerTensors(ctx.M, ctx.G, ctx.values(), dn)
      return (
        cardHtml(m, ctx, dn, false) +
        LT.ops
          .map(function (op) {
            return (
              '<div class="math"><b>' +
              drillEsc(op.n.label) +
              '</b><br>' +
              drillEsc(op.formula) +
              '</div>'
            )
          })
          .join('') +
        '<p class="hint">Click a tensor, in, out or learned, to look inside it.</p>'
      )
    }
    if (f.lv === 'tensor' || f.lv === 'slice') {
      var T = findT(ctx, f)
      if (!T || !T.s || !T.s.d) return ''
      if (
        f.lv === 'slice' &&
        (T.s.d.length < 3 ||
          !hasOwn(f, 'c') ||
          typeof f.c !== 'number' ||
          !isFinite(f.c) ||
          Math.floor(f.c) !== f.c ||
          f.c < 0 ||
          f.c >= T.s.d[0])
      ) {
        return ''
      }
      var count = T.s.d.reduce(function (a, b) {
        return a * b
      }, 1)
      var isParam = hasOwn(T, 'param') && !!T.param
      html +=
        '<div class="fam">' +
        (f.lv === 'slice' ? 'One channel' : isParam ? 'Learned tensor' : 'Tensor') +
        '</div><h3>' +
        drillEsc(f.lv === 'slice' ? 'Channel ' + f.c + ' of ' + T.name.toLowerCase() : T.name) +
        '</h3><p>' +
        drillEsc(T.role) +
        '.</p>'
      html +=
        '<dl><dt>Shape</dt><dd>' +
        drillEsc(f.lv === 'slice' ? T.s.d[1] + '×' + T.s.d[2] : shapeText(T.s)) +
        '</dd><dt>Values</dt><dd>' +
        num(f.lv === 'slice' ? T.s.d[1] * T.s.d[2] : count) +
        '</dd><dt>Layer</dt><dd>' +
        drillEsc(dn.label) +
        '</dd></dl>'
      var hasU =
        (hasOwn(T, 'unit') && T.unit != null) ||
        (hasOwn(T, 'unitOf') && typeof T.unitOf === 'function')
      var hint =
        T.s.t === 'img' && f.lv === 'tensor'
          ? 'Click a channel to open it.'
          : hasU
            ? 'Click a unit to see how it’s computed.'
            : 'Point at a value to read it.'
      html += '<p class="hint">' + hint + '</p>' + NOTE
      return html
    }
    if (f.lv !== 'neuron') return ''
    var Vs = ctx.values()
    var R = drawNeuron(ctx.M, ctx.G, Vs, f.nid, f.idx, { dark: dark })
    var host = R.chain && R.chain.length ? R.chain[0] : null
    if (
      !host ||
      host.err ||
      host.blocked ||
      !host.out ||
      !host.out.d ||
      !hasOwn(f, 'idx') ||
      !Array.isArray(f.idx) ||
      f.idx.length !== host.out.d.length ||
      !f.idx.every(function (v, i) {
        return (
          typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0 && v < host.out.d[i]
        )
      })
    ) {
      return ''
    }
    var F = R.F
    html +=
      '<div class="fam">One unit</div><h3>Unit ' +
      drillEsc(idxText(f.idx)) +
      '</h3><p>' +
      drillEsc(
        R.chain
          .map(function (n) {
            return n.label
          })
          .join(', then ')
      ) +
      '.</p>'
    html +=
      '<dl>' +
      (F.fanin ? '<dt>Inputs</dt><dd>' + num(F.fanin) + '</dd>' : '') +
      (F.kind === 'sum' ? '<dt>z</dt><dd>' + f2(R.z) + '</dd>' : '') +
      '<dt>Output</dt><dd>' +
      f2(R.out) +
      '</dd></dl>'
    var lines = []
    var cur = R.z
    if (F.kind === 'sum') lines.push('z = Σ w·x' + (F.b ? ' + b' : '') + ' = ' + f2(R.z))
    if (F.kind === 'max' || F.kind === 'mean') lines.push(F.note + ' = ' + f2(R.z))
    R.chain.slice(F.kind === 'pass' && ACT[host.type] ? 0 : 1).forEach(function (n) {
      var v = Vs.V(n, f.idx)
      lines.push((ACT[n.type] ? n.label + '(' + f2(cur) + ')' : n.label) + ' = ' + f2(v))
      cur = v
    })
    if (lines.length) html += '<div class="math">' + lines.map(drillEsc).join('<br>') + '</div>'
    html +=
      ((F.terms && F.terms.length) || F.kind === 'pass'
        ? '<p class="hint">Click an input to follow it back a layer.</p>'
        : '') + NOTE
    return html
  }

  return { levelCardHtml: levelCardHtml }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const dt = require('./drill-tensors.js')
const dc = require('./drill-canvas.js')
const dn = require('./drill-neuron.js')
const pl = require('./paths-lookup.js')
const cs = require('./cards-summary.js')
const api = createCardsLevel({ ...sh, ...dm, ...dt, ...dc, ...dn, ...pl, ...cs })
module.exports = { ...api, createCardsLevel }
