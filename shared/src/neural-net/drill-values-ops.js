function createDrillValuesOps(d) {
  var gauss = d.gauss
  var ACT = d.ACT
  var fanIn = d.fanIn
  var M_ = Math

  function pickIdx(n, max) {
    var out = []
    if (n <= 0 || max <= 0) return out
    if (n <= max) {
      for (var i = 0; i < n; i++) out.push(i)
      return out
    }
    if (max === 1) return [0]
    for (var k = 0; k < max; k++) out.push(Math.round(k * ((n - 1) / (max - 1))))
    return out
  }

  function paramVal(n, name, idx, fmean, budget) {
    if (budget && (budget.n += 2) > budget.cap) return 0
    var g = gauss('p' + n.id + name + idx.join(','))
    if (name === 'W' && n.type === 'conv' && idx.length === 4 && n.inShape) {
      var mk = n.id + ':' + idx[0]
      var mu = fmean[mk]
      if (mu === undefined) {
        var k = n.a.k || 3
        var Cg = n.inShape.d[0] / (n.a.g || 1)
        var total = Cg * k * k
        if (total > 0 && total <= 4608) {
          var sum = 0
          var pfx = 'p' + n.id + name + idx[0] + ','
          for (var c = 0; c < Cg; c++)
            for (var u = 0; u < k; u++)
              for (var v = 0; v < k; v++) {
                if (budget && (budget.n += 2) > budget.cap) return 0
                sum += gauss(pfx + c + ',' + u + ',' + v)
              }
          mu = fmean[mk] = sum / total
        } else mu = fmean[mk] = 0
      }
      g -= mu
    }
    if (name === 'b' || name === 'beta') return 0.1 * g
    if (name === 'gamma') return 1 + 0.15 * g
    var fi =
      fanIn(n) ||
      (n.inShape
        ? n.inShape.t === 'img'
          ? n.inShape.d[0]
          : n.inShape.d[n.inShape.d.length - 1]
        : 16)
    return (g * 1.7) / M_.sqrt(M_.max(1, fi))
  }

  function winTaps(srcNode, n, idx) {
    if (!srcNode || !srcNode.out) return []
    var a = n.a
    var k = a.n.length ? a.n[0] || 2 : 2
    var st = a.s || k
    var p = a.p || 0
    var I = srcNode.out
    var out = []
    var ks = k * k <= 256 ? pickIdx(k, k) : pickIdx(k, 8)
    for (var ui = 0; ui < ks.length; ui++) {
      var u = ks[ui]
      for (var vi = 0; vi < ks.length; vi++) {
        var v = ks[vi]
        var y = idx[1] * st + u - p
        var x = idx[2] * st + v - p
        out.push({ idx: [idx[0], y, x], pad: y < 0 || x < 0 || y >= I.d[1] || x >= I.d[2] })
      }
    }
    return out
  }

  function convTaps(srcNode, n, idx) {
    if (!srcNode || !srcNode.out) return []
    var a = n.a
    var I = srcNode.out
    var k = a.k || 3
    var st = a.s || 1
    var d2 = a.d || 1
    var g = a.g || 1
    var p = a.flags.same ? Math.floor(((k - 1) * d2) / 2) : a.p || 0
    var Cg = I.d[0] / g
    var c0 = Math.floor(idx[0] / (n.a.n[0] / g)) * Cg
    var out = []
    var exact = Cg * k * k <= 512
    var cs = exact ? pickIdx(Cg, Cg) : pickIdx(Cg, 8)
    var ks = exact ? pickIdx(k, k) : pickIdx(k, 8)
    for (var ci = 0; ci < cs.length; ci++) {
      var c = cs[ci]
      for (var ui = 0; ui < ks.length; ui++) {
        var u = ks[ui]
        for (var vi = 0; vi < ks.length; vi++) {
          var v = ks[vi]
          var y = idx[1] * st + u * d2 - p
          var x = idx[2] * st + v * d2 - p
          out.push({
            idx: [c0 + c, y, x],
            w: [idx[0], c, u, v],
            pad: y < 0 || x < 0 || y >= I.d[1] || x >= I.d[2],
          })
        }
      }
    }
    return out
  }

  function peelChain(M, n, idx, memo, plan, illust, budget) {
    var cur = n
    var cIdx = idx
    var ops = []
    var ck = []
    var steps = 0
    var mapped = false
    var done = function (v) {
      return { done: true, val: v, ops: ops, ck: ck, cur: cur, idx: cIdx }
    }
    while (cur && cur.out) {
      if (cur !== n && ++budget.n > budget.cap) {
        return { done: true, val: illust(n, idx), ops: [], ck: [], cur: n, idx: idx }
      }
      if (cur !== n) {
        var cKey = cur.id + ':' + cIdx.join(',')
        var mh = memo.get(cKey)
        if (mh !== undefined) return done(mh)
        if (mapped || steps % 16 === 0) {
          ck.push({ after: ops.length, key: cKey })
          mapped = false
        }
      }
      if (plan.fastFall[cur.id]) return done(illust(cur, cIdx, 1))
      steps++
      var ct = cur.type
      var cI = cur.inputs.length ? M.nodes[cur.inputs[0]] : null
      if (ACT[ct]) {
        if (!cI) return done(0)
        ops.push(ACT[ct].f)
        cur = cI
      } else if (ct === 'dropout') {
        if (!cI) return done(0)
        cur = cI
      } else if (ct === 'upsample') {
        if (!cI || !cI.out) return done(0)
        var fct = cur.a.n.length ? cur.a.n[0] || 2 : 2
        cIdx = [cIdx[0], Math.floor(cIdx[1] / fct), Math.floor(cIdx[2] / fct)]
        mapped = true
        cur = cI
      } else if (ct === 'flatten') {
        if (!cI || !cI.out) return done(0)
        var fis = cI.out
        if (fis.t === 'img') {
          var hw = fis.d[1] * fis.d[2]
          var fr = cIdx[0] % hw
          cIdx = [Math.floor(cIdx[0] / hw), Math.floor(fr / fis.d[2]), fr % fis.d[2]]
        } else if (fis.t === 'seq') {
          cIdx = [Math.floor(cIdx[0] / fis.d[1]), cIdx[0] % fis.d[1]]
        }
        mapped = true
        cur = cI
      } else if (ct === 'concat') {
        var cB = cur.inputs.length > 1 ? M.nodes[cur.inputs[1]] : null
        if (!cI || !cI.out || !cB || !cB.out) return done(0)
        var ax = cur.out.t === 'seq' ? 1 : 0
        if (cIdx[ax] < cI.out.d[ax]) cur = cI
        else {
          cIdx = cIdx.slice()
          cIdx[ax] -= cI.out.d[ax]
          cur = cB
        }
        mapped = true
      } else if (ct === 'add') {
        var cB2 = cur.inputs.length > 1 ? M.nodes[cur.inputs[1]] : null
        if (!cI || !cB2) return done(0)
        if (cI.id !== cB2.id) break
        ops.push(null)
        cur = cI
      } else break
    }
    return { done: false, val: 0, ops: ops, ck: ck, cur: cur, idx: cIdx }
  }

  return {
    pickIdx: pickIdx,
    paramVal: paramVal,
    winTaps: winTaps,
    convTaps: convTaps,
    peelChain: peelChain,
  }
}

const dm = require('./drill-math.js')
const vb = require('./drill-values-budget.js')
const api = createDrillValuesOps({ ...dm, ...vb })
module.exports = { ...vb, ...api, createDrillValuesOps }
