function createCardsSummary(d) {
  var drillEsc = d.drillEsc
  var famColor = d.famColor
  var num = d.num
  var fmt = d.fmt
  var LAYERS = d.LAYERS
  var FAM = d.FAM

  function safeMul(p, m) {
    if (!p || !m) return 0
    var v = p * m
    return isFinite(v) ? v : 0
  }

  function pct(M, p) {
    var v = M.total && isFinite(M.total) && isFinite(p) ? (100 * p) / M.total : 0
    if (!isFinite(v) || v < 0) v = 0
    if (v > 100) v = 100
    return (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + '%'
  }

  function bar(M, p) {
    var raw = M.total && isFinite(M.total) && isFinite(p) ? (100 * p) / M.total : 0
    var v = isFinite(raw) && raw > 0 ? Math.min(100, Math.max(1, raw)) : 0
    return (
      '<div class="bar"><i style="width:' +
      v.toFixed(1) +
      '%"></i></div><p class="hint">' +
      pct(M, p) +
      ' of the parameters</p>'
    )
  }

  function swatch(fam, dark) {
    var c = famColor(fam, dark)
    return '<i style="background:' + c.fill + ';border-color:' + c.stroke + '"></i>'
  }

  function cardHtml(m, ctx, dNode, interactive) {
    var M = ctx.M
    var dark = m.theme !== 'light'
    var html = ''
    if (!dNode) {
      var biggest = null
      M.nodes.forEach(function (n) {
        var p = safeMul(n.params, M.mult(n))
        if (!biggest || p > biggest.p) biggest = { n: n, p: p }
      })
      var input = M.nodes.filter(function (n) {
        return n.type === 'input'
      })
      return (
        '<div class="fam">The network</div><h3>' +
        drillEsc(m.title || 'Network') +
        '</h3>' +
        '<dl><dt>Parameters</dt><dd>' +
        num(M.total) +
        '</dd><dt>In</dt><dd>' +
        drillEsc(
          input
            .map(function (n) {
              return fmt(n.out)
            })
            .join(', ') || '—'
        ) +
        '</dd><dt>Out</dt><dd>' +
        drillEsc(fmt(M.output)) +
        '</dd>' +
        '<dt>Layers</dt><dd>' +
        M.nodes.length +
        '</dd>' +
        (M.groups.length ? '<dt>Blocks</dt><dd>' + M.groups.length + '</dd>' : '') +
        '</dl>' +
        (biggest && biggest.p
          ? '<p>The most parameters: ' +
            drillEsc(biggest.n.label) +
            ', ' +
            pct(M, biggest.p) +
            ' of them.</p>'
          : '') +
        (interactive
          ? '<p class="hint">Point at a layer for its card; click it to zoom in. Click a block to open or close it.</p>'
          : '')
      )
    }
    if (dNode.kind === 'group') {
      var g = dNode.group
      var hasRep = isFinite(g.repeat) && g.repeat > 1
      html +=
        '<div class="fam">' +
        swatch(dNode.fam, dark) +
        'Block' +
        (hasRep ? ' · repeated ' + g.repeat + '×' : '') +
        '</div><h3>' +
        drillEsc(g.name) +
        '</h3>'
      html +=
        '<dl><dt>In</dt><dd>' +
        drillEsc(fmt(g.inShape)) +
        '</dd><dt>Out</dt><dd>' +
        drillEsc(fmt(g.out)) +
        '</dd><dt>Layers</dt><dd>' +
        dNode.members.length +
        '</dd>'
      var gTot = safeMul(g.params, g.repeat)
      html +=
        '<dt>Parameters</dt><dd>' +
        (hasRep ? num(g.params) + ' × ' + g.repeat + ' = ' : '') +
        num(gTot) +
        '</dd></dl>'
      html += bar(M, gTot)
      html +=
        '<p>' +
        drillEsc(
          dNode.members
            .map(function (n) {
              return n.label
            })
            .join(', ')
        ) +
        '.</p>' +
        (interactive ? '<p class="hint">Click it to open it.</p>' : '')
      return html
    }
    var n = dNode.node
    var def = LAYERS[n.type]
    var mult = M.mult(n)
    var ownCount = safeMul(n.params, mult)
    html +=
      '<div class="fam">' +
      swatch(n.fam, dark) +
      FAM[n.fam].name +
      '</div><h3>' +
      drillEsc(n.label) +
      '</h3><p>' +
      drillEsc(def.desc) +
      '</p>'
    if (n.err) html += '<p class="warn">' + drillEsc(n.err) + '</p>'
    html +=
      '<dl>' +
      (n.inShape
        ? '<dt>In</dt><dd>' +
          drillEsc(
            n.inputs
              .map(function (i) {
                return fmt(M.nodes[i].out)
              })
              .join(' and ')
          ) +
          '</dd>'
        : '') +
      '<dt>Out</dt><dd>' +
      drillEsc(fmt(n.out)) +
      '</dd>'
    var mTxt = isFinite(mult) && mult >= 1e15 ? mult.toExponential(2) : String(mult)
    html +=
      '<dt>Parameters</dt><dd>' +
      (mult > 1 && isFinite(mult) ? num(n.params) + ' × ' + mTxt + ' = ' : '') +
      num(ownCount) +
      '</dd></dl>'
    if (ownCount) html += bar(M, ownCount)
    if (n.info) html += '<div class="math">' + drillEsc(n.info) + '</div>'
    if (dNode.chips.length) {
      html +=
        '<p>Then ' +
        drillEsc(
          dNode.chips
            .map(function (x) {
              return (
                x.label + (x.params ? ' (' + num(safeMul(x.params, mult)) + ' parameters)' : '')
              )
            })
            .join(', ')
        ) +
        '.</p>'
    }
    if (interactive && !M.errors.length) html += '<p class="hint">Click to zoom in.</p>'
    return html
  }

  return { cardHtml: cardHtml }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const lseq = require('./layers-seq.js')
const dm = require('./drill-math.js')
const api = createCardsSummary({ ...sh, ...pal, ...lseq, ...dm })
module.exports = { ...api, createCardsSummary }
