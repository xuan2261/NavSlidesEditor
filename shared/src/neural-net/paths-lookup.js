function createPathsLookup(d) {
  var layerTensors = d.layerTensors
  var idxText = d.idxText
  var shapeText = d.shapeText
  var neuronChain = d.neuronChain
  var SEP = ' › '

  function nodeNames(M) {
    var seen = Object.create(null)
    var out = []
    M.nodes.forEach(function (n) {
      var L = n.label || n.type
      seen[L] = (seen[L] || 0) + 1
      out[n.id] = seen[L] > 1 ? L + ' #' + seen[L] : L
    })
    return out
  }

  function findNode(M, name) {
    var names = nodeNames(M)
    var i
    for (i = 0; i < M.nodes.length; i++) if (names[i] === name) return M.nodes[i]
    if (name.charAt(0) === '@') {
      for (i = 0; i < M.nodes.length; i++)
        if (M.nodes[i].a.name === name.slice(1)) return M.nodes[i]
    }
    for (i = 0; i < M.nodes.length; i++) if (M.nodes[i].label === name) return M.nodes[i]
    return null
  }

  function tensorsOf(ctx, key) {
    var dn = ctx.G.byKey[key]
    if (!dn || dn.kind !== 'layer') return []
    if (!Object.prototype.hasOwnProperty.call(ctx, 'lt') || !ctx.lt) ctx.lt = Object.create(null)
    return ctx.lt[key] || (ctx.lt[key] = layerTensors(ctx.M, ctx.G, ctx.values(), dn).tensors)
  }

  function tensorNames(list) {
    var seen = Object.create(null)
    var out = Object.create(null)
    list.forEach(function (T) {
      seen[T.name] = (seen[T.name] || 0) + 1
      out[T.tid] = seen[T.name] > 1 ? T.name + ' #' + seen[T.name] : T.name
    })
    return out
  }

  function lastOf(dn) {
    return dn.chips.length ? dn.chips[dn.chips.length - 1] : dn.node
  }

  function defaultUnit(ctx, frames, i) {
    var p = frames[i - 1]
    if (!p) return null
    if (p.lv === 'layer') return lastOf(ctx.G.byKey[p.key]).id
    if (p.lv === 'tensor' || p.lv === 'slice') {
      var list = tensorsOf(ctx, p.key).filter(function (t) {
        return t.tid === p.tid
      })
      var T = list.length ? list[0] : null
      return T && T.unit != null ? T.unit : null
    }
    return null
  }

  function inShape(s, idx) {
    if (idx.length !== s.d.length) return false
    for (var i = 0; i < idx.length; i++) {
      if (idx[i] < 0 || idx[i] >= s.d[i] || idx[i] !== Math.floor(idx[i])) return false
    }
    return true
  }

  function findT(ctx, f) {
    var list = tensorsOf(ctx, f.key).filter(function (t) {
      return t.tid === f.tid
    })
    return list.length ? list[0] : null
  }

  function frameLabel(ctx, f) {
    if (f.lv === 'layer') return ctx.G.byKey[f.key].label
    if (f.lv === 'tensor') {
      var T = findT(ctx, f)
      return T ? T.name + ' ' + shapeText(T.s) : '?'
    }
    if (f.lv === 'slice') return 'Channel ' + f.c
    var n = ctx.M.nodes[f.nid]
    var dn = ctx.G.byKey[f.key]
    var mine = dn && dn.kind === 'layer' && neuronChain(ctx.G, ctx.M, f.nid)[0] === dn.node
    var nodeRef = ctx.G.map[f.nid]
    return (
      'Unit ' +
      idxText(f.idx) +
      (mine ? '' : ' of ' + (nodeRef && nodeRef.kind === 'layer' ? nodeRef.label : n.label))
    )
  }

  return {
    SEP: SEP,
    nodeNames: nodeNames,
    findNode: findNode,
    tensorsOf: tensorsOf,
    tensorNames: tensorNames,
    lastOf: lastOf,
    defaultUnit: defaultUnit,
    inShape: inShape,
    findT: findT,
    frameLabel: frameLabel,
  }
}

const dt = require('./drill-tensors.js')
const dc = require('./drill-canvas.js')
const nt = require('./drill-neuron-trace.js')
const api = createPathsLookup({ ...dt, ...dc, ...nt })
module.exports = { ...api, createPathsLookup }
