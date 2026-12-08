function createDrillValues(d) {
  var gauss = d.gauss
  var field = d.field
  var fanIn = d.fanIn
  var M_ = Math

  function Values(M) {
    var memo = new Map()
    var smSum = new Map()
    var fmean = Object.create(null)
    var exactMemo = Object.create(null)
    var costMemo = Object.create(null)
    var nonnegMemo = Object.create(null)
    var plan = d.buildEvalPlan(M, exactMemo, costMemo)
    var depth = 0
    var budget = { n: 0, m: 0, cap: 1.45e6 }
    var src = function (n, k) {
      return M.nodes[n.inputs[k || 0]]
    }
    function reset() {
      budget.n = budget.m = 0
      if (memo.size >= 500000 || smSum.size >= 50000) {
        memo.clear()
        smSum.clear()
      }
    }
    function param(n, name, idx) {
      return d.paramVal(n, name, idx, fmean, budget)
    }
    function window(n, idx) {
      return d.winTaps(src(n), n, idx)
    }
    function convTapsFn(n, idx) {
      return d.convTaps(src(n), n, idx)
    }
    function illust(n, idx, ch) {
      var s = n.out
      if (ch && budget.n <= budget.cap) budget.n += s.t === 'img' ? 4 : 2
      if (s.t !== 'img') return gauss('n' + n.id + ':' + idx.join(','))
      var fv = field('n' + n.id, idx[0], idx[1], idx[2], s.d[1], s.d[2])
      return 1.3 * fv + 0.15 * gauss(n.id + ':' + idx.join(','))
    }
    function setMemo(k, v) {
      budget.n += 2
      if (memo.size >= 500000 || ++budget.m > 160000) budget.n = budget.cap + 1
      else memo.set(k, v)
    }
    function V(n, idx) {
      if (!n || !n.out) return 0
      var topKey = n.id + ':' + idx.join(',')
      var hit = memo.get(topKey)
      if (hit !== undefined) return hit
      if (++budget.n > budget.cap || depth > 48) return illust(n, idx)
      var p = d.peelChain(M, n, idx, memo, plan, illust, budget)
      if (budget.n > budget.cap) return illust(n, idx)
      var baseVal = p.val
      if (!p.done) {
        depth++
        baseVal = compute(p.cur, p.idx)
        depth--
        if (budget.n > budget.cap) return illust(n, idx)
        if (p.cur !== n && p.cur && p.cur.out) setMemo(p.cur.id + ':' + p.idx.join(','), baseVal)
      }
      var res = baseVal
      var ck = p.ck
      for (var ci = ck.length - 1, oi = p.ops.length; oi >= 0; oi--) {
        if (oi < p.ops.length) res = p.ops[oi] ? p.ops[oi](res) : res + res
        while (ci >= 0 && ck[ci].after === oi) setMemo(ck[ci--].key, res)
      }
      if (budget.n <= budget.cap) setMemo(topKey, res)
      return res
    }
    function compute(n, idx) {
      var s = n.out
      var t = n.type
      var I = n.inputs.length ? src(n) : null
      if (!s) return 0
      if (t === 'input') {
        if (s.t === 'img') {
          budget.n += 3
          return 1 / (1 + M_.exp(-2.2 * field('in' + n.id, idx[0], idx[1], idx[2], s.d[1], s.d[2])))
        }
        if (s.t === 'vec' || s.t === 'ids') {
          budget.n += 1
          var uv = d.unif('in' + n.id + ':' + idx[0])
          return s.t === 'ids' ? M_.floor(uv * 30000) : uv
        }
        budget.n += 2
        return gauss('in' + n.id + ':' + idx.join(','))
      }
      if (t === 'softmax') {
        if (!I || !I.out) return 0
        var last = s.d.length - 1
        var row = idx.slice(0, last)
        var rk = n.id + ':' + row.join(',')
        var mx = smSum.get(rk)
        if (!mx) {
          var N = s.d[last]
          var cap = plan.smCap[n.id] || 4096
          var vals = []
          var step = N > cap ? N / cap : 1
          var posInf = 0
          var m = -Infinity
          for (var q = 0; q < N; q += step) {
            if (++budget.n > budget.cap) return illust(n, idx)
            var vq = V(I, row.concat([M_.floor(q)]))
            if (vq === Infinity) posInf++
            else if (isFinite(vq) && vq > m) m = vq
            vals.push(vq)
          }
          if (budget.n > budget.cap) return illust(n, idx)
          var sum = 0
          if (posInf > 0) mx = { m: Infinity, sum: posInf * (N / vals.length) }
          else if (!isFinite(m)) mx = { m: 0, sum: N }
          else {
            for (var vi = 0; vi < vals.length; vi++) {
              if (++budget.n > budget.cap) return illust(n, idx)
              if (isFinite(vals[vi])) sum += M_.exp(vals[vi] - m)
            }
            mx = { m: m, sum: sum * (N / vals.length) }
          }
          if (smSum.size >= 50000) budget.n = budget.cap + 1
          else smSum.set(rk, mx)
        }
        var vx = V(I, idx)
        if (budget.n > budget.cap) return illust(n, idx)
        if (!mx.sum || !isFinite(mx.sum)) return 0
        if (mx.m === Infinity || !isFinite(vx))
          return vx === Infinity ? (mx.m === Infinity ? 1 / mx.sum : 1) : 0
        var sr = M_.exp(vx - mx.m) / mx.sum
        return isFinite(sr) ? M_.min(1, sr) : 1
      }
      if (t === 'maxpool' || t === 'avgpool') {
        if (!I || !I.out) return 0
        var w = window(n, idx)
        if (!w.length) return 0
        var best = -Infinity
        var tot = 0
        for (var wi = 0; wi < w.length; wi++) {
          if (++budget.n > budget.cap) return illust(n, idx)
          var x = w[wi].pad ? 0 : V(I, w[wi].idx)
          if (x > best) best = x
          tot += x
        }
        return t === 'maxpool' ? best : tot / w.length
      }
      if (t === 'gap') {
        if (!I || !I.out) return 0
        var lim = plan.gapMode[n.id] === 2 ? 1024 : 8
        var ys = d.pickIdx(I.out.d[1], lim)
        var xs = d.pickIdx(I.out.d[2], lim)
        var tt = 0
        for (var yi = 0; yi < ys.length; yi++)
          for (var xi = 0; xi < xs.length; xi++) {
            if (++budget.n > budget.cap) return illust(n, idx)
            tt += V(I, [idx[0], ys[yi], xs[xi]])
          }
        return ys.length && xs.length ? tt / (ys.length * xs.length) : 0
      }
      if (t === 'add') return I && src(n, 1) ? V(I, idx) + V(src(n, 1), idx) : 0
      var fi = fanIn(n)
      var ok = I && I.out && d.isExactBudget(M, n, exactMemo, costMemo)
      if (t === 'linear' && ok) {
        var z = param(n, 'b', [idx[idx.length - 1]])
        for (var j = 0; j < fi; j++) {
          if (++budget.n > budget.cap) return illust(n, idx)
          z += param(n, 'W', [idx[idx.length - 1], j]) * V(I, s.t === 'seq' ? [idx[0], j] : [j])
        }
        return budget.n > budget.cap ? illust(n, idx) : z
      }
      if (t === 'conv' && ok) {
        var zz = n.a.flags.nobias ? 0 : param(n, 'b', [idx[0]])
        var taps = convTapsFn(n, idx)
        for (var ti = 0; ti < taps.length; ti++) {
          if (++budget.n > budget.cap) return illust(n, idx)
          if (!taps[ti].pad) zz += param(n, 'W', taps[ti].w) * V(I, taps[ti].idx)
        }
        return budget.n > budget.cap ? illust(n, idx) : zz
      }
      return illust(n, idx, 1)
    }
    var out = { V: V, param: param, fanIn: fanIn, window: window, convTaps: convTapsFn, src: src }
    out.nonneg = function (n) {
      return d.isNonneg(M, n, nonnegMemo)
    }
    out.reset = reset
    return out
  }
  return { Values: Values }
}

const dm = require('./drill-math.js')
const vo = require('./drill-values-ops.js')
const api = createDrillValues({ ...dm, ...vo })
module.exports = { ...api, createDrillValues }
