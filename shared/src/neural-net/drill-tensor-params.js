function createDrillTensorParams(d) {
  var ACT = d.ACT
  var gauss = d.gauss
  var attnVal = d.attnVal

  function addLayerParams(M, n, s, a, pars, extra, tPar, unitRow) {
    if (!s) return
    if (n.type === 'linear') {
      var N = a.n[0]
      var cols = s.t === 'vec' ? s.d[0] : s.d[1]
      pars.push(
        tPar(
          n,
          'W',
          'Weights W',
          { t: 'mat', d: [N, cols] },
          'Learned weights: row i feeds output unit i',
          unitRow(0)
        )
      )
      if (!a.flags.nobias) {
        pars.push(
          tPar(
            n,
            'b',
            'Bias b',
            { t: 'vec', d: [N] },
            'Learned biases, one per output unit',
            unitRow(0)
          )
        )
      }
      return
    }
    if (n.type === 'conv' || n.type === 'convt' || n.type === 'patch') {
      var k =
        n.type === 'patch' ? (a.n.length ? a.n[0] || 16 : 16) : a.k || (n.type === 'conv' ? 3 : 2)
      var F = n.type === 'patch' ? a.n[1] : a.n[0]
      var inC = n.type === 'conv' ? s.d[0] / (a.g || 1) : s.d[0]
      var uOf = n.type === 'conv' ? unitRow(0) : null
      pars.push(
        tPar(
          n,
          'W',
          'Filters',
          { t: 'filt', d: [F, inC, k, k] },
          'Learned filters: filter n makes output channel n',
          uOf
        )
      )
      if (!a.flags.nobias) {
        pars.push(tPar(n, 'b', 'Bias', { t: 'vec', d: [F] }, 'One bias per filter', uOf))
      }
      return
    }
    if (n.type === 'bn' || n.type === 'ln' || n.type === 'gn' || n.type === 'addnorm') {
      var C = s.t === 'img' ? s.d[0] : s.d[s.d.length - 1]
      pars.push(tPar(n, 'gamma', 'Scale γ', { t: 'vec', d: [C] }, 'Learned scale, per channel'))
      pars.push(tPar(n, 'beta', 'Shift β', { t: 'vec', d: [C] }, 'Learned shift, per channel'))
      return
    }
    if (n.type === 'attn' || n.type === 'crossattn') {
      var D = s.d[1]
      var Lq = s.d[0]
      var Lk =
        n.type === 'crossattn' && n.refs.length && M.nodes[n.refs[0]] && M.nodes[n.refs[0]].out
          ? M.nodes[n.refs[0]].out.d[0]
          : Lq
      ;['Q', 'K', 'V', 'O'].forEach(function (q) {
        pars.push(tPar(n, 'W' + q, 'W_' + q, { t: 'mat', d: [D, D] }))
      })
      extra.push({
        tid: 'a' + n.id,
        name: 'Attention weights',
        role: 'Row t: how much token t takes from each token; each row adds up to 1',
        s: { t: 'mat', d: [Lq, Lk] },
        signed: false,
        param: false,
        unit: null,
        unitOf: null,
        val: attnVal(n, Lq, Lk, a.flags.masked),
      })
      return
    }
    if (n.type === 'ffn') {
      var d0 = s.d[1]
      var Dh = a.n[0]
      pars.push(tPar(n, 'W1', 'W₁', { t: 'mat', d: [Dh, d0] }))
      pars.push(tPar(n, 'W2', 'W₂', { t: 'mat', d: [d0, Dh] }))
      extra.push({
        tid: 'h' + n.id,
        name: 'Hidden',
        role:
          'The ' + Dh + ' hidden units of each token, after ' + (a.flags.gelu ? 'GELU' : 'ReLU'),
        s: { t: 'seq', d: [s.d[0], Dh] },
        signed: !!a.flags.gelu,
        param: false,
        unit: null,
        unitOf: null,
        val: function (idx) {
          var z = gauss('h' + n.id + ':' + idx.join(','))
          return (a.flags.gelu ? ACT.gelu : ACT.relu).f(z)
        },
      })
      return
    }
    if (n.type === 'embed') {
      pars.push(
        tPar(
          n,
          'E',
          'Embedding table E',
          { t: 'mat', d: [a.n[0], a.n[1]] },
          'Row v is the vector for token v'
        )
      )
    } else if (n.type === 'pos' && a.flags.learned) {
      pars.push(tPar(n, 'P', 'Positions P', { t: 'mat', d: [s.d[0], s.d[1]] }))
    } else if (n.type === 'cls') {
      pars.push(tPar(n, 'c', 'Class token', { t: 'vec', d: [s.d[1]] }))
    } else if (n.type === 'lstm' || n.type === 'gru') {
      var g = n.type === 'lstm' ? 4 : 3
      var H = a.n[0]
      pars.push(tPar(n, 'Wih', 'W_ih', { t: 'mat', d: [g * H, s.d[1]] }))
      pars.push(tPar(n, 'Whh', 'W_hh', { t: 'mat', d: [g * H, H] }))
    }
  }

  return { addLayerParams: addLayerParams }
}

const dm = require('./drill-math.js')
const opsMod = require('./drill-ops.js')
const api = createDrillTensorParams({ ...dm, ...opsMod })
module.exports = { ...api, createDrillTensorParams }
