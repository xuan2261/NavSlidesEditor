function createDrillOps(d) {
  var ACT = d.ACT
  var gauss = d.gauss

  var OPS_DEF = {
    linear: ['W·x + b', 'y_i = Σ_j W_ij x_j + b_i'],
    conv: ['∗ (convolve)', 'y[n,i,j] = b_n + Σ_c Σ_u,v W[n,c,u,v] · x[c, s·i+u−p, s·j+v−p]'],
    convt: [
      'transposed conv',
      'Each input pixel stamps a weighted copy of each filter into the output',
    ],
    maxpool: ['max over windows', 'y[c,i,j] = max over the k×k window of x[c]'],
    avgpool: ['mean over windows', 'y[c,i,j] = mean of the k×k window of x[c]'],
    gap: ['mean over H×W', 'y_c = mean over i,j of x[c,i,j]'],
    upsample: ['repeat pixels', 'y[c,i,j] = x[c, ⌊i/f⌋, ⌊j/f⌋]'],
    flatten: ['lay out', 'y = x read row by row, channel by channel'],
    bn: ['normalize', 'y = γ · (x − μ) / √(σ² + ε) + β, per channel, with running μ and σ²'],
    ln: ['normalize', 'y = γ · (x − mean) / std + β, over each token’s features'],
    gn: ['normalize', 'y = γ · (x − mean) / std + β, over groups of channels'],
    dropout: [
      'identity (at test)',
      'While training, zero each value with probability p and scale the rest by 1/(1−p)',
    ],
    softmax: ['softmax', 'y_i = e^{x_i} / Σ_j e^{x_j}'],
    add: ['+', 'y = x + skip'],
    concat: ['stack', 'y = [x ; skip] along the channels'],
    addnorm: ['add, then normalize', 'y = LayerNorm(x + skip)'],
    embed: ['look up', 'y_t = E[token_t]'],
    pos: ['+ position', 'y_t = x_t + P_t'],
    attn: [
      'attention',
      'A = softmax(Q Kᵀ / √d_k), y = A V W_O, with Q, K, V = x W_Q, x W_K, x W_V',
    ],
    crossattn: ['cross-attention', 'Q from these tokens; K and V from the memory'],
    ffn: ['two linears', 'y = W₂ · act(W₁ x + b₁) + b₂, token by token'],
    patch: ['cut into patches', 'Each P×P patch, flattened, times a learned matrix'],
    cls: ['prepend', 'y = [cls ; x]'],
    takecls: ['take row 0', 'y = x_0'],
    meanpool: ['mean over tokens', 'y = mean over t of x_t'],
    lstm: [
      'recur',
      'Gates i, f, g, o from x_t and h_{t−1}; c_t = f·c_{t−1} + i·g, h_t = o·tanh(c_t)',
    ],
    gru: ['recur', 'Gates r, z from x_t and h_{t−1}; h_t = (1−z)·h_{t−1} + z·h̃_t'],
  }
  var OPS = Object.create(null)
  Object.keys(OPS_DEF).forEach(function (k) {
    OPS[k] = OPS_DEF[k]
  })
  Object.keys(ACT).forEach(function (k) {
    OPS[k] = ['f(z) = ' + ACT[k].tex, 'y = ' + ACT[k].tex + ', value by value']
  })

  function attnVal(n, _Lq, Lk, masked) {
    var rows = Object.create(null)
    var exp = Math.exp
    function logit(t, q) {
      return 2.2 * gauss('att' + n.id + ':' + t + ',' + q) - 0.04 * Math.abs(q - t)
    }
    return function (idx) {
      var t = idx[0]
      var r = rows[t]
      if (!r) {
        if (Lk <= 2048) {
          r = []
          var m = -Infinity
          for (var q = 0; q < Lk; q++) {
            var z = masked && q > t ? -Infinity : logit(t, q)
            r.push(z)
            if (z > m) m = z
          }
          var sum = 0
          r = r.map(function (zVal) {
            var e = isFinite(m) ? exp(zVal - m) : 0
            sum += e
            return e
          })
          r = r.map(function (e) {
            return sum > 0 && isFinite(sum) ? e / sum : 0
          })
          rows[t] = r
        } else {
          var lim = masked ? Math.min(Lk, t + 1) : Lk
          if (lim <= 0) {
            r = rows[t] = { m: 0, sum: 0 }
          } else {
            var step = lim > 2048 ? lim / 2048 : 1
            var zs = []
            var mx = -Infinity
            for (var qs = 0; qs < lim; qs += step) {
              var zv = logit(t, Math.floor(qs))
              zs.push(zv)
              if (zv > mx) mx = zv
            }
            var peak = logit(t, Math.min(t, lim - 1))
            if (peak > mx) mx = peak
            var s2 = 0
            for (var si = 0; si < zs.length; si++) s2 += exp(zs[si] - mx)
            r = rows[t] = { m: mx, sum: s2 * (lim / zs.length) }
          }
        }
      }
      if (Array.isArray(r)) return r[idx[1]]
      var j = idx[1]
      if (masked && j > t) return 0
      if (!r.sum || !isFinite(r.sum)) return 0
      var zj = logit(t, j)
      var wj = zj <= r.m ? exp(zj - r.m) / r.sum : 1 / (1 + r.sum * exp(r.m - zj))
      return isFinite(wj) ? Math.min(1, wj) : 0
    }
  }

  function chainOf(_G, d2) {
    return d2 && d2.kind === 'layer' ? [d2.node].concat(d2.chips) : []
  }

  return { OPS: OPS, attnVal: attnVal, chainOf: chainOf }
}

const dm = require('./drill-math.js')
const api = createDrillOps(dm)
module.exports = { ...api, createDrillOps }
