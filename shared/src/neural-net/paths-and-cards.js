function createPaths(d) {
  var SEP = d.SEP
  var nodeNames = d.nodeNames
  var findNode = d.findNode
  var tensorsOf = d.tensorsOf
  var tensorNames = d.tensorNames
  var defaultUnit = d.defaultUnit
  var inShape = d.inShape
  var frameLabel = d.frameLabel
  var idxText = d.idxText
  var clean = d.clean
  var contextAll = d.contextAll

  function pathOf(ctx, frames) {
    var names = nodeNames(ctx.M)
    var parts = []
    frames.forEach(function (f, i) {
      if (f.lv === 'layer') parts.push(names[ctx.G.byKey[f.key].node.id])
      else if (f.lv === 'tensor') parts.push(tensorNames(tensorsOf(ctx, f.key))[f.tid] || f.tid)
      else if (f.lv === 'slice') parts.push('channel ' + f.c)
      else
        parts.push(
          idxText(f.idx) + (f.nid === defaultUnit(ctx, frames, i) ? '' : ' of ' + names[f.nid])
        )
    })
    return parts.join(SEP)
  }

  function resolve(ctx, path) {
    var segs = String(path || '')
      .split('›')
      .map(function (s) {
        return s.trim()
      })
      .filter(Boolean)
    var frames = []
    if (!segs.length || ctx.M.errors.length) return { frames: [], ok: !segs.length }
    var n = findNode(ctx.M, segs[0])
    var dn = n && ctx.G.map[n.id]
    if (!dn || dn.kind !== 'layer') return { frames: [], ok: false }
    frames.push({ lv: 'layer', key: dn.key })
    for (var i = 1; i < segs.length; i++) {
      var s = segs[i]
      var prev = frames[frames.length - 1]
      var chanMatch = /^channel\s+(\d+)$/i.exec(s)
      if (chanMatch) {
        if (prev.lv !== 'tensor') break
        var tList = tensorsOf(ctx, prev.key).filter(function (t) {
          return t.tid === prev.tid
        })
        var T0 = tList.length ? tList[0] : null
        if (!T0 || T0.s.t !== 'img' || +chanMatch[1] >= T0.s.d[0]) break
        frames.push({ lv: 'slice', key: prev.key, tid: prev.tid, c: +chanMatch[1] })
      } else {
        var unitMatch = /^\(?\s*(-?\d+(?:\s*,\s*-?\d+)*)\s*\)?(?:\s+of\s+(.+))?$/.exec(s)
        if (unitMatch) {
          var idx = unitMatch[1].split(',').map(function (v) {
            return +v
          })
          var nid
          if (unitMatch[2]) {
            var un = findNode(ctx.M, unitMatch[2])
            nid = un ? un.id : null
          } else {
            nid = defaultUnit(ctx, frames.concat([{ lv: 'neuron' }]), frames.length)
          }
          var node = nid != null && ctx.M.nodes[nid]
          if (!node || !node.out || !inShape(node.out, idx)) break
          frames.push({ lv: 'neuron', key: frames[0].key, nid: nid, idx: idx })
        } else {
          if (prev.lv !== 'layer') break
          var list = tensorsOf(ctx, prev.key)
          var tn = tensorNames(list)
          var hit = null
          list.forEach(function (T) {
            if (!hit && (tn[T.tid] === s || T.name === s)) hit = T
          })
          if (!hit) break
          frames.push({ lv: 'tensor', key: prev.key, tid: hit.tid })
        }
      }
    }
    return { frames: frames, ok: frames.length === segs.length }
  }

  function trailOf(m, ctx, frames) {
    if (!frames || !frames.length) return []
    var g = ctx.G.byKey[frames[0].key].groups
    var out = [{ label: m.title || 'Network', depth: 0, group: false }]
    if (g && g.length) {
      out.push({
        label: g
          .map(function (id) {
            return ctx.M.groups[id].name
          })
          .join(SEP),
        group: true,
      })
    }
    frames.forEach(function (f, i) {
      out.push({ label: frameLabel(ctx, f), depth: i + 1, group: false })
    })
    return out
  }

  function neuralNetPathOk(el, path) {
    var m = clean(el)
    return resolve(contextAll(m), path).ok
  }

  return {
    resolve: resolve,
    pathOf: pathOf,
    trailOf: trailOf,
    neuralNetPathOk: neuralNetPathOk,
  }
}

const pl = require('./paths-lookup.js')
const dc = require('./drill-canvas.js')
const mc = require('./model-clean.js')
const ms = require('./model-state.js')
const api = createPaths({ ...pl, ...dc, ...mc, ...ms })
module.exports = { ...api, createPaths }
