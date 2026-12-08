function createViewerEvents(d) {
  var contextAll = d.contextAll
  var lastOf = d.lastOf
  var setOwn = d.setOwn
  var cloneOpen = d.cloneOpen

  function createViewerClick(st, V, live, zoomTo, zoomOut, draw) {
    return function (e) {
      if (!e.target.closest || !live()) return
      var b = e.target.closest('button[data-depth]')
      if (b && st.trail.contains(b)) {
        zoomOut(+b.getAttribute('data-depth'))
        return
      }
      if (!st.canvas.contains(e.target)) return
      var all = contextAll(st.m)
      if (V.frames.length) {
        var z = e.target.closest('[data-tid],[data-c],[data-nid]')
        var f = V.frames[V.frames.length - 1]
        if (!z) return
        var fr = z.hasAttribute('data-tid')
          ? { lv: 'tensor', key: f.key, tid: z.getAttribute('data-tid') }
          : z.hasAttribute('data-c')
            ? { lv: 'slice', key: f.key, tid: f.tid, c: +z.getAttribute('data-c') }
            : {
                lv: 'neuron',
                key: f.key,
                nid: +z.getAttribute('data-nid'),
                idx: z.getAttribute('data-idx').split(',').map(Number),
              }
        zoomTo(V.frames.concat([fr]), z)
        return
      }
      var ctx = st.ctxNow()
      if (ctx.M.errors.length) return
      var u = e.target.closest('[data-unit]')
      if (u) {
        var dn = all.G.byKey[u.closest('[data-key]').getAttribute('data-key')]
        if (!dn) return
        var uFrames =
          dn.node.type === 'input'
            ? [
                { lv: 'layer', key: dn.key },
                { lv: 'tensor', key: dn.key, tid: 'n' + dn.node.id },
              ]
            : [
                { lv: 'layer', key: dn.key },
                {
                  lv: 'neuron',
                  key: dn.key,
                  nid: lastOf(dn).id,
                  idx: [+u.getAttribute('data-unit')],
                },
              ]
        zoomTo(uFrames, u)
        return
      }
      var t = e.target.closest('[data-group]')
      if (t) {
        var g = ctx.M.groups[+t.getAttribute('data-group')]
        V.open = cloneOpen(V.open)
        setOwn(V.open, g.name, !!ctx.closed[g.id])
        V.hover = null
        V.touched = true
        if (V.mode !== 'none') {
          V.mode = 'none'
          V.k = 0
        }
        draw()
        return
      }
      var n = e.target.closest('[data-key]')
      var dl = n && all.G.byKey[n.getAttribute('data-key')]
      if (!dl || dl.kind !== 'layer') return
      var lFrames =
        dl.node.type === 'input'
          ? [
              { lv: 'layer', key: dl.key },
              { lv: 'tensor', key: dl.key, tid: 'n' + dl.node.id },
            ]
          : [{ lv: 'layer', key: dl.key }]
      zoomTo(lFrames, n)
    }
  }

  return { createViewerClick: createViewerClick }
}

const mc = require('./model-clean.js')
const ms = require('./model-state.js')
const pl = require('./paths-lookup.js')
const api = createViewerEvents({ ...mc, ...ms, ...pl })
module.exports = { ...api, createViewerEvents }
