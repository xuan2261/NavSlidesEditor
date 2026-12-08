function createDrawTable(d) {
  var fmt = d.fmt
  var num = d.num
  var esc = d.esc
  var ownProp = d.ownProp
  var theme = d.theme
  var MONO = d.MONO
  var SANS = d.SANS
  var finish = d.finish
  var collectTableRows = d.collectTableRows

  function drawTable(M, G, o) {
    o = o || {}
    var th = theme(ownProp(o, 'dark'))
    var rows = collectTableRows(M, G, o)
    var longest = 5
    for (var ri = 0; ri < rows.length; ri++) {
      var rw = rows[ri].depth * 14 + rows[ri].name.length * 6.6
      if (rw > longest) longest = rw
    }
    var RH = 19
    var W1 = Math.max(110, Math.min(300, Math.ceil(longest + 24)))
    var W2 = 130
    var W3 = 110
    var y = 0
    var h = ''
    h +=
      '<text x="0" y="14" font-family="' +
      SANS +
      '" font-size="11" font-weight="700" fill="' +
      th.muted +
      '" letter-spacing="0.5">LAYER</text>' +
      '<text x="' +
      W1 +
      '" y="14" font-family="' +
      SANS +
      '" font-size="11" font-weight="700" fill="' +
      th.muted +
      '">OUTPUT</text>' +
      '<text x="' +
      (W1 + W2 + W3) +
      '" y="14" text-anchor="end" font-family="' +
      SANS +
      '" font-size="11" font-weight="700" fill="' +
      th.muted +
      '">PARAMETERS</text>'
    y = 22
    h +=
      '<line x1="0" x2="' +
      (W1 + W2 + W3) +
      '" y1="' +
      y +
      '" y2="' +
      y +
      '" stroke="' +
      th.faint +
      '"/>'
    rows.forEach(function (r, i) {
      var yy = y + 15 + i * RH
      var ink = r.err ? th.err : r.head != null ? th.muted : th.ink
      var grpAttr =
        r.g != null || r.head != null ? ' data-group="' + (r.g != null ? r.g : r.head) + '"' : ''
      h +=
        '<g class="nn-node" data-key="' +
        r.key +
        '"' +
        grpAttr +
        '><rect x="-4" y="' +
        (yy - 14) +
        '" width="' +
        (W1 + W2 + W3 + 8) +
        '" height="' +
        RH +
        '" fill="' +
        th.ink +
        '" fill-opacity="' +
        (i % 2 ? 0.035 : 0) +
        '"/>'
      h +=
        '<text x="' +
        r.depth * 14 +
        '" y="' +
        yy +
        '" font-family="' +
        SANS +
        '" font-size="11.5"' +
        (r.head != null || r.g != null ? ' font-weight="600"' : '') +
        ' fill="' +
        ink +
        '">' +
        esc(r.name) +
        '</text>'
      if (r.shape) {
        h +=
          '<text x="' +
          W1 +
          '" y="' +
          yy +
          '" font-family="' +
          MONO +
          '" font-size="10.5" fill="' +
          th.muted +
          '">' +
          esc(fmt(r.shape)) +
          '</text>'
      }
      h +=
        '<text x="' +
        (W1 + W2 + W3) +
        '" y="' +
        yy +
        '" text-anchor="end" font-family="' +
        MONO +
        '" font-size="10.5" fill="' +
        (r.params && isFinite(r.params) ? th.ink : th.faint) +
        '">' +
        (r.params && isFinite(r.params) ? num(r.params) : '—') +
        '</text></g>'
    })
    var yEnd = y + rows.length * RH + 6
    h +=
      '<line x1="0" x2="' +
      (W1 + W2 + W3) +
      '" y1="' +
      yEnd +
      '" y2="' +
      yEnd +
      '" stroke="' +
      th.faint +
      '"/>'
    h +=
      '<text x="0" y="' +
      (yEnd + 17) +
      '" font-family="' +
      SANS +
      '" font-size="12" font-weight="700" fill="' +
      th.ink +
      '">Total</text>' +
      '<text x="' +
      (W1 + W2 + W3) +
      '" y="' +
      (yEnd + 17) +
      '" text-anchor="end" font-family="' +
      MONO +
      '" font-size="11" font-weight="700" fill="' +
      th.ink +
      '">' +
      num(M.total) +
      '</text>'
    return finish(h, { x0: -4, y0: 0, x1: W1 + W2 + W3 + 4, y1: yEnd + 24 }, th, 14)
  }

  return { drawTable: drawTable }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const svgH = require('./svg-helpers.js')
const tr = require('./draw-table-rows.js')
const api = createDrawTable({ ...sh, ...pal, ...svgH, ...tr })
module.exports = { ...api, createDrawTable }
