function createDrillValuesBudget(d) {
  var ACT = d.ACT

  function fanIn(n) {
    var s = n && n.inShape
    if (!s) return 0
    if (n.type === 'linear') return s.t === 'vec' ? s.d[0] : s.d[1]
    if (n.type === 'conv') return (s.d[0] / (n.a.g || 1)) * (n.a.k || 3) * (n.a.k || 3)
    return 0
  }

  var CAP = 1e9
  var min = Math.min
  var max = Math.max
  function prodOf(s) {
    var p = 1
    for (var i = 0; i < s.d.length; i++) p *= s.d[i]
    return isFinite(p) ? min(CAP, p) : CAP
  }
  function poolK2(n) {
    var k = n.a.n.length ? n.a.n[0] || 2 : 2
    return k * k <= 256 ? k * k : 64
  }
  function ownCost(node) {
    var s = node && node.out
    if (!s) return 0
    var prod = prodOf(s)
    var fi = fanIn(node)
    if (node.type === 'linear') return fi > 0 && fi <= (s.t === 'seq' ? 64 : 512) ? prod * fi : 0
    if (node.type === 'conv') return fi > 0 && fi <= 512 && (node.a.g || 1) === 1 ? prod * fi : 0
    return node.type === 'maxpool' || node.type === 'avgpool' ? prod * poolK2(node) : 0
  }

  function isExactBudget(M, n, exactMemo, costMemo) {
    if (!n) return false
    if (exactMemo[n.id] != null) return exactMemo[n.id]
    if ((n.type !== 'linear' && n.type !== 'conv') || ownCost(n) <= 0)
      return (exactMemo[n.id] = false)
    var stack = [n]
    var vis = Object.create(null)
    while (stack.length) {
      var cur = stack[stack.length - 1]
      if (!cur || costMemo[cur.id] != null) stack.pop()
      else if (!vis[cur.id]) {
        vis[cur.id] = 1
        for (var i = 0; i < cur.inputs.length; i++) {
          var dep = M.nodes[cur.inputs[i]]
          if (dep && costMemo[dep.id] == null && !vis[dep.id]) stack.push(dep)
        }
      } else {
        stack.pop()
        var c = ownCost(cur)
        for (var j = 0; j < cur.inputs.length; j++) c += costMemo[cur.inputs[j]] || 0
        costMemo[cur.id] = c
      }
    }
    return (exactMemo[n.id] = (costMemo[n.id] || 0) <= 5e5)
  }

  function isNonneg(M, n, memo) {
    if (!n || !n.out) return false
    if (memo && memo[n.id] != null) return memo[n.id]
    var cache = memo || Object.create(null)
    var stack = [n]
    var vis = Object.create(null)
    while (stack.length) {
      var cur = stack[stack.length - 1]
      if (!cur || !cur.out || cache[cur.id] != null) stack.pop()
      else {
        var t = cur.type
        var unary = ['maxpool', 'avgpool', 'flatten', 'dropout', 'upsample', 'gap'].indexOf(t) >= 0
        var deps = unary ? [cur.inputs[0]] : t === 'concat' ? [cur.inputs[0], cur.inputs[1]] : []
        if (!vis[cur.id] && deps.length) {
          vis[cur.id] = 1
          for (var i = 0; i < deps.length; i++) {
            var dep = M.nodes[deps[i]]
            if (dep && dep.out && cache[dep.id] == null && !vis[dep.id]) stack.push(dep)
          }
        } else {
          stack.pop()
          cache[cur.id] =
            ['relu', 'sigmoid', 'softmax'].indexOf(t) >= 0 ||
            (t === 'input' && cur.out.t !== 'seq') ||
            (unary && !!cache[cur.inputs[0]]) ||
            (t === 'concat' && !!cache[cur.inputs[0]] && !!cache[cur.inputs[1]])
        }
      }
    }
    return !!cache[n.id]
  }

  function buildEvalPlan(M, exactMemo, costMemo) {
    var VB = 2e5
    var DB = 5e5
    var uCost = Object.create(null)
    var dagCost = Object.create(null)
    var fastFall = Object.create(null)
    var gapMode = Object.create(null)
    var smCap = Object.create(null)
    var hasSm = Object.create(null)
    var smTotal = 0
    var set = function (id, c, dc) {
      uCost[id] = min(CAP, c)
      dagCost[id] = min(CAP, dc)
    }
    var fall = function (id) {
      fastFall[id] = true
      set(id, 1, 0)
    }
    var setCost = function (id, vn, c, dc) {
      if (vn * c > VB && dc > DB) fall(id)
      else set(id, c, dc)
    }
    for (var i = 0; i < M.nodes.length; i++) {
      var n = M.nodes[i]
      if (!n || !n.out) continue
      var id = n.id
      var t = n.type
      var s = n.out
      var I = n.inputs.length ? M.nodes[n.inputs[0]] : null
      var ic = I ? uCost[I.id] || 1 : 1
      var dcI = I ? dagCost[I.id] || 0 : 0
      var smUp = false
      for (var j = 0; j < n.inputs.length; j++) if (hasSm[n.inputs[j]]) smUp = true
      if (smUp || t === 'softmax') hasSm[id] = true
      var prod = prodOf(s)
      var vn = min(prod, s.t === 'img' ? 6272 : s.t === 'seq' ? 960 : s.t === 'ids' ? 24 : 4096)
      if (t === 'linear' || t === 'conv') {
        var fi = max(4, fanIn(n) || 1)
        var own = min(CAP, prod * fi + (t === 'conv' && fi <= 4608 ? s.d[0] * fi : 0))
        if (I && I.out && isExactBudget(M, n, exactMemo, costMemo) && dcI + own <= DB)
          set(id, fi * ic, dcI + own)
        else fall(id)
      } else if (ACT[t] || t === 'dropout' || t === 'upsample' || t === 'flatten') {
        setCost(id, vn, min(CAP, 1 + ic), dcI + prod)
      } else if (t === 'concat' || t === 'add') {
        var B = n.inputs.length > 1 ? M.nodes[n.inputs[1]] : null
        var bc = B ? uCost[B.id] || 1 : 1
        var same = !!(B && I && B.id === I.id)
        var dcB = B && !same ? dagCost[B.id] || 0 : 0
        var c2 = t === 'concat' ? 1 + max(ic, bc) : 1 + ic + (same ? 0 : bc)
        var dc2 = dcI + dcB + prod
        if (B && hasSm[I.id] && hasSm[B.id]) fall(id)
        else if (B && !same && vn * c2 > VB && dc2 > VB) fall(id)
        else setCost(id, vn, min(CAP, c2), dc2)
      } else if (t === 'maxpool' || t === 'avgpool') {
        var k2 = max(2, poolK2(n))
        setCost(id, vn, min(CAP, k2 * ic), dcI + prod * k2)
      } else if (t === 'gap') {
        var hw = I && I.out ? I.out.d[1] * I.out.d[2] : 0
        var gv = min(CAP, prod * hw)
        var hw2 = max(2, hw)
        if (hw > 0 && hw <= 1024 && gv <= 32768 && (gv * ic <= VB || dcI + gv <= DB)) {
          gapMode[id] = 2
          set(id, hw2 * ic, dcI + prod * hw2)
        } else if (min(s.d[0], 48) * 64 * ic <= VB) {
          gapMode[id] = 1
          set(id, 256 * ic, dcI + prod * 64)
        } else fall(id)
      } else if (t === 'softmax') {
        var lastD = s.d[s.d.length - 1]
        var effN = min(lastD, 4096)
        var rows = s.t === 'seq' ? min(s.d[0], 24) : 1
        if (s.t === 'img') rows = max(min(s.d[0], 32) * min(s.d[1], 14), min(s.d[1], 32))
        var smVB = s.t === 'img' ? 48e3 : s.t === 'seq' && ic > 1 ? 32e3 : VB
        var capB = s.t === 'img' ? 12e3 : s.t === 'seq' && ic > 1 ? 8e3 : 24e3
        var rEff = rows * effN
        var rIc = min(CAP, rows * ic)
        var smWork = min(CAP, max(rEff, rIc * effN))
        var okSm = rIc * effN <= smVB || (s.t === 'vec' && effN <= 32 && dcI + rEff <= DB)
        var remVB = VB - smTotal
        var setSm = function (capV, w) {
          smCap[id] = capV
          smTotal = min(CAP, smTotal + w)
          set(id, max(2, min(effN, capV)) * ic, dcI + prod)
        }
        if (smUp && (rows > 1 || effN > 64 || rIc > 64)) fall(id)
        else if (smUp) setSm(64, 0)
        else if (rEff <= smVB && okSm && (smTotal === 0 || smWork <= remVB)) setSm(4096, smWork)
        else if (rIc * 16 <= capB && rIc * 16 <= remVB && min(lastD, 2000) * ic <= VB) {
          var cap2 = max(16, min(4096, Math.floor(min(capB, remVB) / max(1, rIc))))
          setSm(cap2, rIc * cap2)
        } else fall(id)
      } else set(id, 1, 0)
    }
    return { uCost: uCost, fastFall: fastFall, gapMode: gapMode, smCap: smCap }
  }

  return {
    fanIn: fanIn,
    isExactBudget: isExactBudget,
    isNonneg: isNonneg,
    buildEvalPlan: buildEvalPlan,
  }
}

const api = createDrillValuesBudget(require('./drill-math.js'))
module.exports = { ...api, createDrillValuesBudget }
