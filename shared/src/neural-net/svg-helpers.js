function createSvgHelpers(d) {
  var n1 = d.n1

  function boxOf(nd) {
    return { x: nd.cx - nd.w / 2, y: nd.cy - nd.h / 2, w: nd.w, h: nd.h }
  }

  function wrap(text, fs, maxW, maxLines) {
    var cw = fs * 0.56
    var words = String(text).split(' ')
    var lines = []
    var cur = ''
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w
      if (t.length * cw > maxW && cur) {
        lines.push(cur)
        cur = w
      } else {
        cur = t
      }
    })
    if (cur) lines.push(cur)
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines)
      lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, '…')
    }
    return lines
  }

  function finish(body, b, th, pad) {
    pad = pad == null ? 16 : pad
    if (!isFinite(b.x0) || !isFinite(b.y0) || !isFinite(b.x1) || !isFinite(b.y1)) {
      b = { x0: 0, y0: 0, x1: 200, y1: 60 }
    }
    var x = b.x0 - pad
    var y = b.y0 - pad
    var w = b.x1 - b.x0 + 2 * pad
    var h = b.y1 - b.y0 + 2 * pad
    var fills = [th.edge, th.accent, th.grad]
    var defs =
      '<defs>' +
      ['', '-h', '-g']
        .map(function (s, i) {
          return (
            '<marker id="nn-arrow' +
            s +
            '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' +
            fills[i] +
            '"/></marker>'
          )
        })
        .join('') +
      '</defs>'
    return {
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
        [x, y, w, h].map(n1).join(' ') +
        '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Network diagram">' +
        defs +
        body +
        '</svg>',
      w: w,
      h: h,
    }
  }

  return { boxOf: boxOf, wrap: wrap, finish: finish }
}

const sh = require('./shapes-and-helpers.js')
const api = createSvgHelpers(sh)
module.exports = { ...api, createSvgHelpers }
