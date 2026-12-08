function createGraphLayout(d) {
  var FOLD_HOSTS = d.FOLD_HOSTS
  var ownProp = d.ownProp

  var HOP = Object.prototype.hasOwnProperty

  function sameArr(a, b) {
    if (a === b) return true
    if (a.length !== b.length) return false
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }

  function graph(M, opt) {
    opt = opt || {}
    var closed = ownProp(opt, 'closed')
    var foldOpt = ownProp(opt, 'fold')
    var map = Object.create(null)
    var nodes = []
    var byKey = Object.create(null)
    var consumers = Object.create(null)
    M.nodes.forEach(function (n) {
      n.inputs.forEach(function (i) {
        consumers[i] = (consumers[i] || 0) + 1
      })
    })
    M.nodes.forEach(function (n) {
      var g = null
      var gi = -1
      for (var i = 0; i < n.groups.length; i++) {
        var gid = n.groups[i]
        if (closed && HOP.call(closed, gid) && closed[gid]) {
          g = gid
          gi = i
          break
        }
      }
      if (g != null) {
        var key = 'g' + g
        var dn = byKey[key]
        if (!dn) {
          dn = byKey[key] = {
            key: key,
            kind: 'group',
            group: M.groups[g],
            members: [],
            chips: [],
            col: n.col,
            branch: n.branch,
            fam: 'group',
            groups: n.groups.slice(0, gi),
          }
          nodes.push(dn)
        }
        dn.members.push(n)
        map[n.id] = dn
        return
      }
      if (foldOpt && n.minor && n.inputs.length === 1 && !n.err) {
        var host = map[n.inputs[0]]
        if (
          host &&
          host.kind === 'layer' &&
          FOLD_HOSTS[host.fam] &&
          host.chips.length < 8 &&
          consumers[n.inputs[0]] === 1 &&
          sameArr(host.node.groups, n.groups) &&
          host.node.col === n.col
        ) {
          host.chips.push(n)
          map[n.id] = host
          return
        }
      }
      var nd = {
        key: 'n' + n.id,
        kind: 'layer',
        node: n,
        fam: n.fam,
        chips: [],
        col: n.col,
        branch: n.branch,
        groups: n.groups,
      }
      byKey[nd.key] = nd
      nodes.push(nd)
      map[n.id] = nd
    })
    nodes.forEach(function (nd, i) {
      nd.order = i
      nd.ins = []
      nd.outs = []
      if (nd.kind === 'group') {
        nd.label = nd.group.name
        nd.out = nd.group.out
        nd.inShape = nd.group.inShape
        var gp = nd.group.params ? nd.group.params * nd.group.repeat : 0
        nd.params = isFinite(gp) ? gp : 0
        nd.line = nd.group.line
        nd.err = nd.members.some(function (n) {
          return n.err
        })
      } else {
        var last = nd.chips.length ? nd.chips[nd.chips.length - 1] : nd.node
        nd.label = nd.node.label
        nd.out = last.out
        nd.inShape = nd.node.inShape
        var baseP = nd.chips.reduce(function (s, c) {
          return s + c.params
        }, nd.node.params)
        var lp = baseP ? baseP * M.mult(nd.node) : 0
        nd.params = isFinite(lp) ? lp : 0
        nd.line = nd.node.line
        nd.err =
          !!nd.node.err ||
          nd.chips.some(function (c) {
            return c.err
          })
      }
    })
    var edges = []
    var seen = Object.create(null)
    M.nodes.forEach(function (n) {
      n.inputs.forEach(function (i, idx) {
        var a = map[i]
        var b = map[n.id]
        if (!a || !b || a === b) return
        var k = a.key + '>' + b.key
        if (seen[k]) return
        seen[k] = 1
        var e = { a: a, b: b, primary: idx === 0, shape: M.nodes[i].out }
        edges.push(e)
        a.outs.push(e)
        b.ins.push(e)
      })
    })
    return { nodes: nodes, edges: edges, map: map, byKey: byKey }
  }

  var MAX_NEURON_LAYERS = 64

  function neuronLayers(_M, G) {
    if (G.nodes.length < 2 || G.nodes.length > MAX_NEURON_LAYERS) return null
    var layers = []
    for (var i = 0; i < G.nodes.length; i++) {
      var nd = G.nodes[i]
      if (nd.kind !== 'layer' || nd.col !== 0 || !nd.out || nd.out.t !== 'vec') return null
      if (i === 0 ? nd.node.type !== 'input' : nd.node.type !== 'linear') return null
      layers.push({
        d: nd,
        n: nd.out.d[0],
        acts: nd.chips.map(function (c) {
          return c.label
        }),
      })
    }
    return layers.length >= 2 ? layers : null
  }

  return { graph: graph, neuronLayers: neuronLayers }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const api = createGraphLayout({ ...sh, ...pal })
module.exports = { ...api, createGraphLayout }
