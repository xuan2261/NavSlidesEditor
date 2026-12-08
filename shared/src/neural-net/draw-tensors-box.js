function createDrawTensorsBox(d) {
  var n1 = d.n1
  var esc = d.esc
  var fmt = d.fmt
  var famColor = d.famColor
  var SANS = d.SANS
  var MONO = d.MONO

  function tdims(s) {
    var lg = function (v) {
      return Math.log2(Math.max(1, v))
    }
    if (!s) return { t: 6, h: 30, w: 6 }
    if (s.t === 'img') {
      return { t: 3 + 2.8 * lg(s.d[0]), h: 12 + 9.5 * lg(s.d[1]), w: 12 + 9.5 * lg(s.d[2]) }
    }
    if (s.t === 'vec') return { t: 8, h: 12 + 8.5 * lg(s.d[0]), w: 8 }
    if (s.t === 'seq') return { t: 3 + 2.8 * lg(s.d[1]), h: 12 + 7 * lg(s.d[0]), w: 12 }
    return { t: 6, h: 12 + 7 * lg(s.d[0]), w: 6 }
  }

  function drawTensorBox(nd, p, G, dark, th, st, parts, over, grow) {
    var q = p.q
    var c2 = famColor(nd.fam, dark)
    var top = p.y - q.h / 2
    var cur =
      (st.mode === 'forward' && nd.order === st.k - 1) ||
      (st.mode === 'backward' && nd.order === G.nodes.length - st.k)
    var later = st.mode === 'forward' && nd.order > st.k - 1
    var ring = cur ? (st.mode === 'backward' ? th.grad : th.accent) : nd.err ? th.err : c2.stroke
    var sw = cur ? 2.2 : 1
    var face = function (pts, fill) {
      return (
        '<path d="M' +
        pts
          .map(function (pt) {
            return n1(pt[0]) + ' ' + n1(pt[1])
          })
          .join('L') +
        'Z" fill="' +
        fill +
        '" stroke="' +
        ring +
        '" stroke-width="' +
        sw +
        '" stroke-linejoin="round"/>'
      )
    }
    var h = '<g class="nn-node" data-key="' + nd.key + '"' + (later ? ' opacity="0.38"' : '') + '>'
    h += face(
      [
        [p.x, top],
        [p.x + p.dx, top + p.dy],
        [p.x + q.t + p.dx, top + p.dy],
        [p.x + q.t, top],
      ],
      c2.fill
    )
    h += face(
      [
        [p.x + q.t, top],
        [p.x + q.t + p.dx, top + p.dy],
        [p.x + q.t + p.dx, top + q.h + p.dy],
        [p.x + q.t, top + q.h],
      ],
      c2.fill
    )
    h +=
      '<path d="M' +
      n1(p.x + q.t) +
      ' ' +
      n1(top) +
      'l' +
      n1(p.dx) +
      ' ' +
      n1(p.dy) +
      'v' +
      n1(q.h) +
      'l' +
      n1(-p.dx) +
      ' ' +
      n1(-p.dy) +
      'Z" fill="#000" fill-opacity="' +
      (dark ? 0.25 : 0.12) +
      '"/>'
    h += face(
      [
        [p.x, top],
        [p.x + q.t, top],
        [p.x + q.t, top + q.h],
        [p.x, top + q.h],
      ],
      c2.fill
    )
    h +=
      '<path d="M' +
      n1(p.x) +
      ' ' +
      n1(top) +
      'l' +
      n1(p.dx) +
      ' ' +
      n1(p.dy) +
      'h' +
      n1(q.t) +
      'l' +
      n1(-p.dx) +
      ' ' +
      n1(-p.dy) +
      'Z" fill="#fff" fill-opacity="' +
      (dark ? 0.08 : 0.35) +
      '"/>'
    h += '</g>'
    parts.push(h)
    var name =
      nd.kind === 'group'
        ? nd.label +
          (isFinite(nd.group.repeat) && nd.group.repeat > 1 ? ' ×' + nd.group.repeat : '')
        : nd.label
    var lx = p.x + q.t / 2 + p.dx / 2
    var ly = top + p.dy - 7
    var trunc = name.length > 26 ? name.slice(0, 25) + '…' : name
    over.push(
      '<text transform="translate(' +
        n1(lx) +
        ' ' +
        n1(ly) +
        ') rotate(-38)" font-family="' +
        SANS +
        '" font-size="10" font-weight="600" fill="' +
        th.ink +
        '"' +
        (later ? ' opacity="0.38"' : '') +
        '>' +
        esc(trunc) +
        '</text>'
    )
    var sl = fmt(nd.out)
    over.push(
      '<text x="' +
        n1(p.x + q.t / 2) +
        '" y="' +
        n1(top + q.h + 13) +
        '" text-anchor="middle" font-family="' +
        MONO +
        '" font-size="8.5" fill="' +
        th.muted +
        '"' +
        (later ? ' opacity="0.38"' : '') +
        '>' +
        esc(sl).replace(/×/g, '×<tspan font-size="0"> </tspan>') +
        '</text>'
    )
    grow(
      p.x - 4,
      top + p.dy - 7 - name.length * 3.6,
      p.x + q.t + p.dx + name.length * 4.6,
      top + q.h + 18
    )
  }

  return { tdims: tdims, drawTensorBox: drawTensorBox }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const api = createDrawTensorsBox({ ...sh, ...pal })
module.exports = { ...api, createDrawTensorsBox }
