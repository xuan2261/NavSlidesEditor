function createDrillCanvas(d) {
  var ownProp = d.ownProp
  var DRILL_MONO = d.DRILL_MONO
  var DRILL_SANS = d.DRILL_SANS
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var f2 = d.f2
  var heat = d.heat

  function svgTag(tag, attrs, body) {
    var out = '<' + tag
    if (attrs) {
      for (var k in attrs) {
        if (
          Object.prototype.hasOwnProperty.call(attrs, k) &&
          attrs[k] != null &&
          attrs[k] !== false
        ) {
          out += ' ' + k + '="' + drillEsc(attrs[k]) + '"'
        }
      }
    }
    return body == null ? out + '/>' : out + '>' + body + '</' + tag + '>'
  }

  function Canvas() {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    var parts = []
    return {
      add: function (s) {
        parts.push(s)
      },
      grow: function (x0, y0, x1, y1) {
        if (!isFinite(x0) || !isFinite(y0) || !isFinite(x1) || !isFinite(y1)) return
        b.x0 = Math.min(b.x0, x0)
        b.y0 = Math.min(b.y0, y0)
        b.x1 = Math.max(b.x1, x1)
        b.y1 = Math.max(b.y1, y1)
      },
      svg: function (th, pad) {
        pad = pad == null ? 18 : pad
        if (!isFinite(b.x0) || !isFinite(b.y0) || !isFinite(b.x1) || !isFinite(b.y1)) {
          b = { x0: 0, y0: 0, x1: 200, y1: 80 }
        }
        var x = b.x0 - pad
        var y = b.y0 - pad
        var w = b.x1 - b.x0 + 2 * pad
        var h = b.y1 - b.y0 + 2 * pad
        var minW = 560
        var minH = 315
        if (w < minW) {
          x -= (minW - w) / 2
          w = minW
        }
        if (h < minH) {
          y -= (minH - h) / 2
          h = minH
        }
        var defs =
          '<defs><marker id="dz-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' +
          th.edge +
          '"/></marker></defs>'
        return (
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
          [x, y, w, h].map(drillN1).join(' ') +
          '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Zoomed-in view">' +
          defs +
          parts.join('') +
          '</svg>'
        )
      },
    }
  }

  function txt(x, y, s, o) {
    o = o || {}
    var anchor = ownProp(o, 'anchor')
    var font = ownProp(o, 'font') || DRILL_SANS
    var size = ownProp(o, 'size') || 11
    var weight = ownProp(o, 'weight')
    var style = ownProp(o, 'style')
    var fill = ownProp(o, 'fill')
    return (
      '<text x="' +
      drillN1(x) +
      '" y="' +
      drillN1(y) +
      '"' +
      (anchor ? ' text-anchor="' + drillEsc(anchor) + '"' : '') +
      ' font-family="' +
      drillEsc(font) +
      '" font-size="' +
      drillEsc(size) +
      '"' +
      (weight ? ' font-weight="' + drillEsc(weight) + '"' : '') +
      (style ? ' font-style="' + drillEsc(style) + '"' : '') +
      ' fill="' +
      drillEsc(fill == null ? '' : fill) +
      '">' +
      drillEsc(s) +
      '</text>'
    )
  }

  function sample(n, max) {
    if (n <= 0 || max <= 0) return []
    if (n <= max) {
      var a = []
      for (var i = 0; i < n; i++) a.push(i)
      return a
    }
    if (max === 1) return [0]
    var out = []
    for (var k = 0; k < max; k++) out.push(Math.round(k * ((n - 1) / (max - 1))))
    return out
  }

  function scaleOf(vals, signed) {
    var a = vals
      .map(function (v) {
        return signed ? Math.abs(v) : v
      })
      .filter(isFinite)
      .sort(function (x, y) {
        return x - y
      })
    if (!a.length) return 1
    var sc = a[Math.min(a.length - 1, Math.floor(a.length * 0.96))] || a[a.length - 1] || 1
    return isFinite(sc) && sc > 0 ? sc : 1
  }

  function legend(C, th, sc, signed, x, y) {
    if (!isFinite(sc) || sc <= 0) sc = 1
    var w = 140
    var g = ''
    var n = 28
    for (var i = 0; i < n; i++) {
      var v = signed ? (-1 + (2 * i) / (n - 1)) * sc : (i / (n - 1)) * sc
      g += svgTag('rect', {
        x: drillN1(x + (i * w) / n),
        y: drillN1(y),
        width: drillN1(w / n + 0.3),
        height: 8,
        fill: heat(v, sc, signed, th),
      })
    }
    C.add(
      g +
        txt(x, y + 20, signed ? f2(-sc) : '0', { size: 9, font: DRILL_MONO, fill: th.muted }) +
        txt(x + w, y + 20, f2(sc), { anchor: 'end', size: 9, font: DRILL_MONO, fill: th.muted })
    )
    C.grow(x, y, x + w, y + 22)
  }

  function shapeText(s) {
    if (!s || !s.d) return '?'
    return s.t === 'ids' ? s.d[0] + ' tokens' : s.d.join('×')
  }

  function idxText(idx) {
    return idx.length === 1 ? String(idx[0]) : '(' + idx.join(', ') + ')'
  }

  return {
    svgTag: svgTag,
    Canvas: Canvas,
    txt: txt,
    sample: sample,
    scaleOf: scaleOf,
    legend: legend,
    shapeText: shapeText,
    idxText: idxText,
  }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const api = createDrillCanvas({ ...sh, ...dm })
module.exports = { ...api, createDrillCanvas }
