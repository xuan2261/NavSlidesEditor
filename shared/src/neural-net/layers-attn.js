function createLayersAttn(d) {
  var S = d.S
  var kk = d.kk
  var posInt = d.posInt
  var needs = d.needs
  var num = d.num

  var LAYER_ATTN = {
    embed: {
      fam: 'embed',
      label: function (a) {
        return 'Embedding, ' + kk(a, 1, '?')
      },
      desc: 'Looks up a learned vector for each token.',
      infer: function (a, ins) {
        var e = needs('ids', ins[0], 'Embedding')
        if (e) return { err: e }
        var V = kk(a, 0)
        var D = kk(a, 1)
        if (!posInt(V) || !posInt(D)) {
          return { err: 'Embedding needs a vocabulary and a size: embed 32000 512' }
        }
        return {
          out: S('seq', [ins[0].d[0], D]),
          params: V * D,
          info: 'A table of ' + num(V) + ' vectors of ' + D,
        }
      },
    },
    pos: {
      fam: 'embed',
      label: function (a) {
        return a.flags.learned ? 'Position (learned)' : 'Positional encoding'
      },
      desc: "Adds each token's position, which attention can't see on its own.",
      infer: function (a, ins) {
        var e = needs('seq', ins[0], 'Positional encoding')
        if (e) return { err: e }
        return {
          out: ins[0],
          params: a.flags.learned ? ins[0].d[0] * ins[0].d[1] : 0,
          info: a.flags.learned
            ? 'A learned vector for each of ' + ins[0].d[0] + ' positions'
            : 'Sines and cosines; nothing learned',
        }
      },
    },
    attn: {
      fam: 'attn',
      label: function (a) {
        var prefix = a.flags.masked ? 'Masked attention, ' : 'Multi-head attention, '
        return prefix + (a.h != null ? a.h : kk(a, 0, 8)) + ' heads'
      },
      desc: 'Each token looks at every token and takes a weighted mix of their values.',
      infer: function (a, ins) {
        var e = needs('seq', ins[0], 'Attention')
        if (e) return { err: e }
        var dim = ins[0].d[1]
        var h = a.h != null ? a.h : kk(a, 0, 8)
        if (!posInt(h)) return { err: 'Attention needs a positive whole head count: attn 8' }
        if (dim % h) return { err: h + " heads don't divide " + dim + ' features' }
        var maskNote = a.flags.masked ? '. Each token sees only those before it.' : ''
        return {
          out: ins[0],
          params: 4 * dim * dim + 4 * dim,
          info:
            h +
            ' heads of ' +
            dim / h +
            ' features; Q, K, V and the output are ' +
            dim +
            '×' +
            dim +
            maskNote,
        }
      },
    },
    crossattn: {
      fam: 'attn',
      refs: 1,
      label: function (a) {
        return 'Cross-attention, ' + (a.h != null ? a.h : kk(a, 0, 8)) + ' heads'
      },
      desc: "Each token looks at the encoder's output.",
      infer: function (a, ins) {
        var x = ins[0]
        var m = ins[1]
        var e = needs('seq', x, 'Cross-attention') || needs('seq', m, "Cross-attention's memory")
        if (e) return { err: e }
        var h = a.h != null ? a.h : kk(a, 0, 8)
        if (!posInt(h)) {
          return { err: 'Cross-attention needs a positive whole head count: crossattn 8 @enc' }
        }
        if (x.d[1] !== m.d[1]) {
          return { err: 'The memory has ' + m.d[1] + ' features, the tokens ' + x.d[1] }
        }
        var dim = x.d[1]
        if (dim % h) return { err: h + " heads don't divide " + dim + ' features' }
        return {
          out: x,
          params: 4 * dim * dim + 4 * dim,
          info: 'Queries from these ' + x.d[0] + ' tokens, keys and values from ' + m.d[0],
        }
      },
    },
    ffn: {
      fam: 'linear',
      label: function (a) {
        return 'Feed-forward, ' + kk(a, 0, '?')
      },
      desc: 'The same two-layer network, applied to each token on its own.',
      infer: function (a, ins) {
        var e = needs('seq', ins[0], 'Feed-forward')
        if (e) return { err: e }
        var dim = ins[0].d[1]
        var D = kk(a, 0)
        if (!posInt(D)) return { err: 'Feed-forward needs a positive whole hidden size: ffn 2048' }
        return {
          out: ins[0],
          params: 2 * dim * D + D + dim,
          info:
            dim + ' → ' + D + ' → ' + dim + ', ' + (a.flags.gelu ? 'GELU' : 'ReLU') + ' between',
        }
      },
    },
  }

  return { LAYER_ATTN: LAYER_ATTN }
}

const sh = require('./shapes-and-helpers.js')
const api = createLayersAttn(sh)
module.exports = { ...api, createLayersAttn }
