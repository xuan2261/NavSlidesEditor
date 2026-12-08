function createLayersSeq(d) {
  var S = d.S
  var kk = d.kk
  var posInt = d.posInt
  var needs = d.needs
  var rnnLabel = d.rnnLabel
  var rnn = d.rnn

  var LAYER_SEQ = {
    patch: {
      fam: 'embed',
      label: function (a) {
        var p = kk(a, 0, 16)
        return 'Patches ' + p + '×' + p + ', ' + kk(a, 1, '?')
      },
      desc: 'Cuts the image into squares and turns each into a token.',
      infer: function (a, ins) {
        var e = needs('img', ins[0], 'Patch embedding')
        if (e) return { err: e }
        var s = ins[0]
        var P = kk(a, 0, 16)
        var D = kk(a, 1)
        if (!posInt(P) || !posInt(D)) return { err: 'Patch embedding needs a size: patch 16 768' }
        if (s.d[1] % P !== 0 || s.d[2] % P !== 0) {
          return { err: P + "-pixel patches don't tile " + s.d[1] + '×' + s.d[2] }
        }
        var n = (s.d[1] / P) * (s.d[2] / P)
        if (!posInt(n)) return { err: 'Too many patches' }
        return {
          out: S('seq', [n, D]),
          params: s.d[0] * P * P * D + D,
          info:
            s.d[1] / P +
            ' × ' +
            s.d[2] / P +
            ' = ' +
            n +
            ' patches of ' +
            s.d[0] +
            '×' +
            P +
            '×' +
            P +
            ' values',
        }
      },
    },
    cls: {
      fam: 'embed',
      label: function () {
        return 'Class token'
      },
      desc: 'Adds a learned token whose final value stands for the whole input.',
      infer: function (_a, ins) {
        var e = needs('seq', ins[0], 'A class token')
        return e
          ? { err: e }
          : { out: S('seq', [ins[0].d[0] + 1, ins[0].d[1]]), params: ins[0].d[1] }
      },
    },
    takecls: {
      fam: 'shape',
      label: function () {
        return 'Take class token'
      },
      desc: 'Keeps only the class token.',
      infer: function (_a, ins) {
        var e = needs('seq', ins[0], 'Taking the class token')
        return e ? { err: e } : { out: S('vec', [ins[0].d[1]]) }
      },
    },
    meanpool: {
      fam: 'pool',
      label: function () {
        return 'Mean over tokens'
      },
      desc: 'Averages the tokens into one vector.',
      infer: function (_a, ins) {
        var e = needs('seq', ins[0], 'Mean pooling')
        return e ? { err: e } : { out: S('vec', [ins[0].d[1]]) }
      },
    },
    lstm: {
      fam: 'rnn',
      label: rnnLabel('LSTM'),
      desc: 'Reads the sequence in order, carrying a memory from step to step.',
      infer: rnn(4),
    },
    gru: {
      fam: 'rnn',
      label: rnnLabel('GRU'),
      desc: 'Reads the sequence in order with a gated memory, simpler than an LSTM.',
      infer: rnn(3),
    },
  }

  var L = Object.create(null)
  function copyInto(src) {
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) L[k] = src[k]
    }
  }
  copyInto(d.LAYER_CONV)
  copyInto(d.LAYER_NORM_MERGE)
  copyInto(d.LAYER_ATTN)
  copyInto(LAYER_SEQ)

  return { L: L, LAYERS: L }
}

const sh = require('./shapes-and-helpers.js')
const { LAYER_CONV } = require('./layers-conv.js')
const { LAYER_NORM_MERGE } = require('./layers-norm-merge.js')
const { LAYER_ATTN } = require('./layers-attn.js')
const api = createLayersSeq({ ...sh, LAYER_CONV, LAYER_NORM_MERGE, LAYER_ATTN })
module.exports = { ...api, createLayersSeq }
