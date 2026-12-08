function createDrillNeuronBars(d) {
  var DRILL_MONO = d.DRILL_MONO
  var drillN1 = d.drillN1
  var f2 = d.f2
  var heat = d.heat
  var txt = d.txt
  var sample = d.sample
  var scaleOf = d.scaleOf
  var svgTag = d.svgTag

  function softmaxBars(C, _M, Vs, n, idx, nx, cy, th, x, cur) {
    if (!n || !n.out || !n.out.d) return 0
    var s = n.out
    var N = s.d[s.d.length - 1]
    var row = idx.slice(0, -1)
    var me = idx[idx.length - 1]
    var all = []
    for (var q = 0; q < Math.min(N, 2000); q++) all.push({ q: q, p: Vs.V(n, row.concat([q])) })
    all.sort(function (a, b) {
      return b.p - a.p
    })
    var cap = N <= 12 ? N : 8
    var pick = all.slice(0, cap)
    if (
      !pick.some(function (e) {
        return e.q === me
      })
    ) {
      pick[cap - 1] = { q: me, p: Vs.V(n, idx) }
    }
    pick.sort(function (a, b) {
      return a.q - b.q
    })
    var W = 200
    var H = 140
    var bw = W / pick.length
    var mx = Math.max.apply(
      null,
      pick.map(function (e) {
        return isFinite(e.p) ? e.p : 0
      })
    )
    if (!isFinite(mx) || mx <= 0) mx = 1
    C.add(
      svgTag('line', {
        x1: x,
        y1: cy,
        x2: nx - 6,
        y2: cy,
        stroke: th.edge,
        'stroke-width': 1.3,
        'marker-end': 'url(#dz-arrow)',
      }) +
        txt((x + nx) / 2, cy - 8, 'z = ' + f2(cur), {
          anchor: 'middle',
          size: 14.5,
          font: DRILL_MONO,
          fill: th.muted,
        })
    )
    C.add(
      svgTag('rect', {
        x: nx,
        y: cy - H / 2 - 26,
        width: W + 20,
        height: H + 54,
        rx: 8,
        fill: th.panel,
        stroke: th.line,
      }) +
        txt(nx + 10, cy - H / 2 - 10, 'softmax: e^z / Σ e^z over ' + N.toLocaleString('en-US'), {
          size: 12.5,
          weight: 600,
          fill: th.ink,
        })
    )
    pick.forEach(function (e, k) {
      var ep = isFinite(e.p) ? Math.max(0, e.p) : 0
      var h = (ep / mx) * (H - 20)
      var bx = nx + 10 + k * bw
      C.add(
        svgTag('rect', {
          x: drillN1(bx + 2),
          y: drillN1(cy + H / 2 - h),
          width: drillN1(bw - 4),
          height: drillN1(h),
          fill: e.q === me ? th.grad : th.accent,
          'fill-opacity': e.q === me ? 1 : 0.5,
        }) +
          txt(bx + bw / 2, cy + H / 2 + 12, String(e.q), {
            anchor: 'middle',
            size: 13.5,
            font: DRILL_MONO,
            fill: e.q === me ? th.grad : th.faint,
          })
      )
    })
    C.grow(nx, cy - H / 2 - 26, nx + W + 20, cy + H / 2 + 28)
    return Vs.V(n, idx)
  }

  function thumbnail(C, Vs, t, th, x, y) {
    if (!t || !t.I || !t.I.out || !t.I.out.d) return
    var s = t.I.out
    var side = 90
    var rs = sample(s.d[1], 18)
    var cs = sample(s.d[2], 18)
    var cell = side / Math.max(rs.length, cs.length)
    var vals = []
    rs.forEach(function (r) {
      cs.forEach(function (q) {
        vals.push(Vs.V(t.I, [t.c, r, q]))
      })
    })
    var sc = scaleOf(vals, !Vs.nonneg(t.I))
    var k = 0
    var g = ''
    rs.forEach(function (_r, ri) {
      cs.forEach(function (_q, cj) {
        g += svgTag('rect', {
          x: drillN1(x + cj * cell),
          y: drillN1(y + ri * cell),
          width: drillN1(cell + 0.2),
          height: drillN1(cell + 0.2),
          fill: heat(vals[k++], sc, !Vs.nonneg(t.I), th),
        })
      })
    })
    var fx = side / s.d[2]
    var fy = side / s.d[1]
    g += svgTag('rect', {
      x: drillN1(x + Math.max(0, t.x0) * fx),
      y: drillN1(y + Math.max(0, t.y0) * fy),
      width: drillN1(Math.max(3, t.k * fx)),
      height: drillN1(Math.max(3, t.k * fy)),
      fill: 'none',
      stroke: th.grad,
      'stroke-width': 2,
    })
    C.add(
      g +
        txt(x, y - 6, 'Where it looks: channel ' + t.c + ' of ' + t.I.label.split(',')[0], {
          size: 14.5,
          fill: th.muted,
        })
    )
    C.grow(x, y - 16, x + side, y + side)
  }

  return { softmaxBars: softmaxBars, thumbnail: thumbnail }
}

const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const api = createDrillNeuronBars({ ...dm, ...dc })
module.exports = { ...api, createDrillNeuronBars }
