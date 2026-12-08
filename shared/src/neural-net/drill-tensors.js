function createDrillTensors(d) {
  var hasOwn = d.hasOwn
  var OPS = d.OPS
  var ACT = d.ACT
  var chainOf = d.chainOf
  var addLayerParams = d.addLayerParams

  function addProps(obj, extra) {
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) obj[k] = extra[k]
    }
    return obj
  }

  function layerTensors(M, G, Vs, dNode) {
    var chain = dNode ? chainOf(G, dNode) : []
    var host = chain.length ? chain[0] : null
    if (!host) return { tensors: [], ops: [] }
    var out = []
    var ops = []
    var bindRst = function (obj) {
      if (hasOwn(Vs, 'reset') && typeof Vs.reset === 'function') {
        var desc = Object.create(null)
        desc.value = Vs.reset
        Object.defineProperty(obj, '_rst', desc)
      }
      return obj
    }
    var tOut = function (n, name, role) {
      return bindRst({
        tid: 'n' + n.id,
        name: name,
        role: role,
        s: n.out,
        node: n,
        signed: !Vs.nonneg(n),
        param: false,
        val: function (idx) {
          return Vs.V(n, idx)
        },
        unit: n.type === 'input' ? null : n.id,
        unitOf: null,
        stage: 0,
        row: 0,
      })
    }
    var tPar = function (n, name, label, s, role, unitOf) {
      return bindRst({
        tid: 'p' + n.id + name,
        name: label,
        role: role || 'Learned weights',
        s: s,
        signed: name !== 'gamma',
        param: true,
        val: function (idx) {
          return Vs.param(n, name, idx)
        },
        unit: null,
        unitOf: unitOf || null,
        stage: 0,
        row: 0,
      })
    }
    host.inputs.forEach(function (i, k) {
      var p = M.nodes[i]
      if (!p || !p.out) return
      var nm = k === 0 ? 'Input' : host.type === 'crossattn' ? 'Memory' : 'Skip'
      var rl = k === 0 ? 'What comes in, from ' + p.label : 'Joins here, from ' + p.label
      out.push(addProps(tOut(p, nm, rl), { stage: 0, row: k }))
    })
    if (host.type === 'input') {
      if (host.out) {
        out.push(
          addProps(tOut(host, 'The input', 'The data the network starts from'), { stage: 0 })
        )
      }
      return { tensors: out, ops: [] }
    }
    chain.forEach(function (n, ci) {
      var pars = []
      var extra = []
      var last = ci === chain.length - 1
      var unitRow = function (r) {
        return function (idx) {
          var oIdx =
            n.out.t === 'seq'
              ? [0, idx[r]]
              : n.out.t === 'img'
                ? [idx[r], Math.floor(n.out.d[1] / 2), Math.floor(n.out.d[2] / 2)]
                : [idx[r]]
          return { nid: chain[chain.length - 1].id, idx: oIdx }
        }
      }
      if (!n.err && n.out) addLayerParams(M, n, n.inShape, n.a, pars, extra, tPar, unitRow)
      var nm = last
        ? 'Output'
        : ACT[chain[ci + 1].type]
          ? 'Pre-activation z'
          : 'After ' + n.label.split(',')[0]
      var rl = last ? 'What this layer passes on' : 'Between steps of this layer'
      if (n.out) out.push(addProps(tOut(n, nm, rl), { stage: ci + 1 }))
      pars.concat(extra).forEach(function (p, pi) {
        p.stage = ci + 0.5
        p.row = pi
        out.push(p)
      })
      if (n.out) {
        ops.push({
          stage: ci + 0.5,
          n: n,
          label: (OPS[n.type] || [n.label])[0],
          formula: (OPS[n.type] || ['', ''])[1],
        })
      }
    })
    return { tensors: out, ops: ops }
  }

  return { layerTensors: layerTensors }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const opsMod = require('./drill-ops.js')
const tp = require('./drill-tensor-params.js')
const api = createDrillTensors({ ...sh, ...dm, ...opsMod, ...tp })
module.exports = { ...api, createDrillTensors }
