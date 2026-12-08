function createDrawBlocksNodes(d) {
  var n1 = d.n1
  var esc = d.esc
  var SANS = d.SANS
  var MONO = d.MONO
  var famColor = d.famColor
  var boxOf = d.boxOf
  var wrap = d.wrap
  var M_ = Math

  function drawBlockNodes(G, dark, th, st, vert, vis, parts, grow) {
    G.nodes.forEach(function (nd) {
      if (!vis(nd)) return
      var r = boxOf(nd)
      var c = famColor(nd.fam, dark)
      var cur =
        (st.mode === 'forward' && nd.order === st.k - 1) ||
        (st.mode === 'backward' && nd.order === G.nodes.length - st.k)
      var later = st.mode === 'forward' && nd.order > st.k - 1
      var done = st.mode === 'backward' && nd.order > G.nodes.length - st.k
      var ring = cur ? (st.mode === 'backward' ? th.grad : th.accent) : nd.err ? th.err : null
      var opAttr = later ? ' opacity="0.38"' : ''
      var grpAttr = nd.kind === 'group' ? ' data-group="' + nd.group.id + '"' : ''
      var h = '<g class="nn-node" data-key="' + nd.key + '"' + opAttr + grpAttr + '>'
      if (nd.circle) {
        h +=
          '<circle cx="' +
          n1(nd.cx) +
          '" cy="' +
          n1(nd.cy) +
          '" r="12" fill="' +
          c.fill +
          '" stroke="' +
          (ring || c.stroke) +
          '" stroke-width="' +
          (ring ? 2.4 : 1.4) +
          '"/>'
        h +=
          '<text x="' +
          n1(nd.cx) +
          '" y="' +
          n1(nd.cy + 5.5) +
          '" text-anchor="middle" font-family="' +
          SANS +
          '" font-size="16" font-weight="700" fill="' +
          c.ink +
          '">' +
          (nd.node.type === 'add' ? '+' : '‖') +
          '</text>'
      } else {
        if (nd.kind === 'group') {
          h +=
            '<rect x="' +
            n1(r.x + 4) +
            '" y="' +
            n1(r.y + 4) +
            '" width="' +
            r.w +
            '" height="' +
            r.h +
            '" rx="8" fill="' +
            c.fill +
            '" stroke="' +
            c.stroke +
            '" stroke-opacity="0.6"/>'
        }
        h +=
          '<rect x="' +
          n1(r.x) +
          '" y="' +
          n1(r.y) +
          '" width="' +
          r.w +
          '" height="' +
          r.h +
          '" rx="' +
          (nd.kind === 'group' ? 8 : 6) +
          '" fill="' +
          c.fill +
          '" stroke="' +
          (ring || c.stroke) +
          '" stroke-width="' +
          (ring ? 2.4 : 1.3) +
          '"/>'
        var lbl = nd.label
        var maxW = nd.w - 14
        var fs = vert ? M_.max(9, M_.min(12, maxW / (lbl.length * 0.56))) : 11
        var lines = wrap(lbl, fs, maxW, vert ? 1 : 2)
        var ty =
          nd.cy -
          ((lines.length - 1) * (fs + 1)) / 2 +
          fs * 0.36 -
          (nd.chips.length ? 6 : 0) -
          (nd.kind === 'group' ? 3 : 0)
        lines.forEach(function (ln, i) {
          h +=
            '<text x="' +
            n1(nd.cx) +
            '" y="' +
            n1(ty + i * (fs + 1)) +
            '" text-anchor="middle" font-family="' +
            SANS +
            '" font-size="' +
            fs +
            '" font-weight="600" fill="' +
            c.ink +
            '">' +
            esc(ln) +
            '</text>'
        })
        if (nd.chips.length) {
          var chipStr = nd.chips
            .map(function (x) {
              return x.label
            })
            .join(' · ')
          h +=
            '<text x="' +
            n1(nd.cx) +
            '" y="' +
            n1(ty + (lines.length - 1) * (fs + 1) + 13) +
            '" text-anchor="middle" font-family="' +
            SANS +
            '" font-size="9.5" fill="' +
            c.sub +
            '">' +
            esc(chipStr) +
            '</text>'
        }
        if (nd.kind === 'group') {
          var repStr =
            isFinite(nd.group.repeat) && nd.group.repeat > 1 ? ' · ' + nd.group.repeat + '×' : ''
          h +=
            '<text x="' +
            n1(nd.cx) +
            '" y="' +
            n1(r.y + r.h - 6) +
            '" text-anchor="middle" font-family="' +
            MONO +
            '" font-size="8.5" fill="' +
            c.sub +
            '">' +
            esc(nd.members.length + ' layers' + repStr + ' · open ▸') +
            '</text>'
        }
      }
      if (done) {
        h +=
          '<text x="' +
          n1(r.x + r.w - 3) +
          '" y="' +
          n1(r.y + 10) +
          '" text-anchor="end" font-family="' +
          SANS +
          '" font-size="11" font-weight="700" fill="' +
          th.grad +
          '">∇</text>'
      }
      h += '</g>'
      parts.push(h)
      var extra = nd.kind === 'group' ? 4 : 0
      grow(r.x, r.y, r.x + r.w + extra, r.y + r.h + extra)
    })
  }

  return { drawBlockNodes: drawBlockNodes }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const svgH = require('./svg-helpers.js')
const api = createDrawBlocksNodes({ ...sh, ...pal, ...svgH })
module.exports = { ...api, createDrawBlocksNodes }
