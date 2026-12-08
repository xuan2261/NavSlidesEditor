function createDrillNeuronTerms(d) {
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var f2 = d.f2
  var mix = d.mix
  var heat = d.heat
  var txt = d.txt
  var scaleOf = d.scaleOf
  var thumbnail = d.thumbnail
  var svgTag = d.svgTag

  function drawSumTerms(C, Vs, F, host, idx, th, cy) {
    var x = 0
    var SX = 330
    var ROW = 44
    var rows = F.terms.length + (F.fanin > F.terms.length ? 1 : 0)
    var y0 = -((rows - 1) * ROW) / 2
    var xs = []
    F.terms.forEach(function (t) {
      xs.push(t.x)
    })
    var scx = scaleOf(xs.map(Math.abs), false) || 1
    var shown = 0
    var best = -Infinity
    F.terms.forEach(function (t) {
      if (t.x > best) best = t.x
    })
    F.terms.forEach(function (t, k) {
      var y = y0 + k * ROW
      var wcol = t.w == null ? th.edge : t.w < 0 ? mix(th.base, th.neg, 1) : mix(th.base, th.pos, 1)
      var ww = t.w == null || !isFinite(t.w) ? 1.2 : 0.6 + Math.min(4, Math.abs(t.w) * 5)
      if (F.kind === 'max' && t.x === best) {
        wcol = th.accent
        ww = 2.6
      }
      C.add(
        svgTag('path', {
          d: 'M' + (x + 14) + ' ' + drillN1(y) + 'L' + (SX - 24) + ' ' + drillN1(cy),
          stroke: wcol,
          'stroke-width': drillN1(ww),
          'stroke-opacity': F.kind === 'max' && t.x !== best ? 0.35 : 0.85,
        })
      )
      var hasClick = t.src && t.src.type !== 'input' && !t.pad
      var gAttrs = { class: 'nn-node dz' }
      if (hasClick) {
        gAttrs['data-nid'] = t.src.id
        gAttrs['data-idx'] = t.idx.join(',')
      }
      var tipText = t.pad
        ? 'Padding: 0'
        : t.name +
          ' = ' +
          f2(t.x) +
          (hasClick ? ' · click to follow it back to ' + t.src.label : '')
      var circle = svgTag('circle', {
        cx: x,
        cy: drillN1(y),
        r: 12,
        fill: heat(t.x, scx, true, th),
        stroke: th.edge,
      })
      C.add(svgTag('g', gAttrs, svgTag('title', null, drillEsc(tipText)) + circle))
      C.add(
        txt(x - 18, y - 3, t.pad ? 'padding' : t.name, {
          anchor: 'end',
          size: 14.5,
          font: DRILL_MONO,
          fill: th.muted,
        }) +
          txt(x - 18, y + 12, f2(t.x), {
            anchor: 'end',
            size: 12.5,
            font: DRILL_MONO,
            weight: 600,
            fill: th.ink,
          })
      )
      if (t.w != null && F.kind === 'sum') {
        var mx = x + 14 + (SX - 38 - x) * 0.42
        var my = y + (cy - y) * 0.42
        C.add(
          txt(mx, my - 5, 'w ' + f2(t.w), {
            anchor: 'middle',
            size: 11.5,
            font: DRILL_MONO,
            fill: wcol,
          })
        )
      }
      if (t.w != null && isFinite(t.w) && isFinite(t.x)) shown += t.w * t.x
      C.grow(x - 150, y - 16, x + 14, y + 16)
    })
    if (F.fanin > F.terms.length) {
      var yr = y0 + F.terms.length * ROW
      C.add(
        txt(x - 18, yr + 4, '+ ' + (F.fanin - F.terms.length).toLocaleString('en-US') + ' more', {
          anchor: 'end',
          size: 12.5,
          fill: th.faint,
        }) +
          svgTag('path', {
            d: 'M' + (x + 14) + ' ' + drillN1(yr) + 'L' + (SX - 24) + ' ' + drillN1(cy),
            stroke: th.faint,
            'stroke-dasharray': '3 3',
          })
      )
    }
    var z = Vs.V(host, idx)
    C.add(
      svgTag('circle', {
        cx: SX,
        cy: cy,
        r: 22,
        fill: th.panel,
        stroke: th.edge,
        'stroke-width': 1.4,
      }) +
        txt(SX, cy + (F.kind === 'sum' ? 7 : 4), F.kind === 'sum' ? 'Σ' : F.kind, {
          anchor: 'middle',
          size: F.kind === 'sum' ? 20 : 12,
          weight: 700,
          fill: th.ink,
        })
    )
    var under =
      F.kind === 'sum' && F.fanin > F.terms.length
        ? 'shown ' + f2(shown) + ' + the rest ' + f2(z - F.b - shown)
        : ''
    C.add(
      txt(SX, cy + 42, F.kind === 'sum' ? (F.b ? '+ b ' + f2(F.b) : 'no bias') : F.note, {
        anchor: 'middle',
        size: 14.5,
        font: DRILL_MONO,
        fill: th.muted,
      })
    )
    if (under)
      C.add(
        txt(SX, cy + 56, under, { anchor: 'middle', size: 11.5, font: DRILL_MONO, fill: th.faint })
      )
    if (F.note && F.kind === 'sum')
      C.add(txt(x - 60, y0 - 30, F.note, { size: 13, fill: th.muted }))
    C.grow(SX - 30, cy - 30, SX + 60, cy + 60)
    if (F.thumb) thumbnail(C, Vs, F.thumb, th, x - 140, y0 - 30 - 12 - 90)
    return { x: SX + 22, z: z }
  }

  return { drawSumTerms: drawSumTerms }
}

const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const nb = require('./drill-neuron-bars.js')
const api = createDrillNeuronTerms({ ...dm, ...dc, ...nb })
module.exports = { ...api, createDrillNeuronTerms }
