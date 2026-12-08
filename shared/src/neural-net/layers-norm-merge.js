function createLayersNormMerge(d) {
  var S = d.S
  var fmt = d.fmt
  var same = d.same
  var kk = d.kk
  var posInt = d.posInt
  var needs = d.needs
  var num = d.num
  var shapeKeep = d.shapeKeep
  var normParams = d.normParams
  var act = d.act
  var feat = d.feat

  var LAYER_NORM_MERGE = {
    flatten: {
      fam: 'shape',
      minor: false,
      label: function () {
        return 'Flatten'
      },
      desc: 'Lays every value out in one long vector.',
      infer: function (_a, ins) {
        var s = ins[0]
        if (s.t === 'vec') return { out: s }
        if (s.t === 'ids') return { err: 'Embed token ids before flattening them' }
        var n = s.d.reduce(function (x, y) {
          return x * y
        }, 1)
        if (!posInt(n)) return { err: 'Flattened size is too large' }
        return { out: S('vec', [n]), info: s.d.join(' × ') + ' = ' + num(n) }
      },
    },
    bn: {
      fam: 'norm',
      minor: true,
      label: function () {
        return 'BatchNorm'
      },
      desc: 'Normalizes each channel over the batch, then scales and shifts it.',
      infer: function (_a, ins) {
        return ins[0].t === 'ids'
          ? { err: 'Embed token ids first' }
          : {
              out: ins[0],
              params: normParams(ins[0]),
              info: 'A scale and a shift for each of ' + feat(ins[0]) + ' channels',
            }
      },
    },
    ln: {
      fam: 'norm',
      minor: true,
      label: function () {
        return 'LayerNorm'
      },
      desc: "Normalizes each token's features, then scales and shifts them.",
      infer: function (_a, ins) {
        return ins[0].t === 'ids'
          ? { err: 'Embed token ids first' }
          : { out: ins[0], params: normParams(ins[0]) }
      },
    },
    gn: {
      fam: 'norm',
      minor: true,
      label: function (a) {
        return 'GroupNorm ' + kk(a, 0, 32)
      },
      desc: 'Normalizes groups of channels within each example.',
      infer: function (a, ins) {
        var e = needs('img', ins[0], 'GroupNorm')
        if (e) return { err: e }
        var G = kk(a, 0, 32)
        if (!posInt(G)) return { err: 'GroupNorm needs a positive whole group count: gn 32' }
        return ins[0].d[0] % G
          ? { err: G + " groups don't divide " + ins[0].d[0] + ' channels' }
          : { out: ins[0], params: 2 * ins[0].d[0] }
      },
    },
    dropout: {
      fam: 'act',
      minor: true,
      label: function (a) {
        return 'Dropout ' + kk(a, 0, 0.5)
      },
      desc: 'While training, zeroes a random share of the values.',
      infer: function (a, ins) {
        var p = kk(a, 0, 0.5)
        if (typeof p !== 'number' || !isFinite(p) || p < 0 || p > 1) {
          return { err: 'Dropout rate must be between 0 and 1: dropout 0.5' }
        }
        return { out: ins[0] }
      },
    },
    relu: act('ReLU', 'Keeps positive values and zeroes the rest.'),
    gelu: act('GELU', 'A smooth ReLU, the usual choice in transformers.'),
    silu: act('SiLU', 'x times its sigmoid; smooth, and a little negative below zero.'),
    sigmoid: act('Sigmoid', 'Squashes each value into 0 to 1.'),
    tanh: act('Tanh', 'Squashes each value into −1 to 1.'),
    leakyrelu: act('Leaky ReLU', 'Like ReLU, but lets a little of the negative values through.'),
    softmax: {
      fam: 'act',
      minor: true,
      label: function (a) {
        return a.label || 'Softmax'
      },
      desc: 'Turns scores into probabilities that add up to 1.',
      infer: shapeKeep,
    },
    add: {
      fam: 'merge',
      merge: true,
      refs: 1,
      label: function () {
        return 'Add'
      },
      desc: 'Adds the skipped-over input back: a residual connection.',
      infer: function (_a, ins) {
        if (same(ins[0], ins[1])) return { out: ins[0] }
        var hint = ''
        if (ins[0] && ins[1] && ins[0].t === 'img' && ins[1].t === 'img') {
          var stride =
            ins[0].d[1] !== ins[1].d[1]
              ? ' with stride ' + Math.round(ins[1].d[1] / ins[0].d[1])
              : ''
          hint = '. Give the skip a 1×1 conv' + stride + ' to ' + ins[0].d[0] + ' channels'
        }
        return { err: "Can't add " + fmt(ins[0]) + ' and ' + fmt(ins[1]) + hint }
      },
    },
    concat: {
      fam: 'merge',
      merge: true,
      refs: 1,
      label: function () {
        return 'Concat'
      },
      desc: "Stacks the two inputs' channels together.",
      infer: function (_a, ins) {
        var x = ins[0]
        var y = ins[1]
        if (x.t !== y.t) return { err: "Can't concatenate " + fmt(x) + ' and ' + fmt(y) }
        if (x.t === 'img') {
          if (x.d[1] !== y.d[1] || x.d[2] !== y.d[2]) {
            return {
              err:
                "Can't concatenate " +
                fmt(x) +
                ' and ' +
                fmt(y) +
                ': their heights and widths differ',
            }
          }
          var ch = x.d[0] + y.d[0]
          if (!posInt(ch)) return { err: 'Concatenated size is too large' }
          return {
            out: S('img', [ch, x.d[1], x.d[2]]),
            info: x.d[0] + ' + ' + y.d[0] + ' channels',
          }
        }
        if (x.t === 'seq') {
          if (x.d[0] !== y.d[0]) return { err: "Can't concatenate " + fmt(x) + ' and ' + fmt(y) }
          var sf = x.d[1] + y.d[1]
          return posInt(sf)
            ? { out: S('seq', [x.d[0], sf]) }
            : { err: 'Concatenated size is too large' }
        }
        var vd = x.d[0] + y.d[0]
        return posInt(vd) ? { out: S('vec', [vd]) } : { err: 'Concatenated size is too large' }
      },
    },
    addnorm: {
      fam: 'norm',
      merge: true,
      refs: 1,
      label: function () {
        return 'Add & Norm'
      },
      desc: "Adds the sublayer's input back, then normalizes (LayerNorm).",
      infer: function (_a, ins) {
        return same(ins[0], ins[1])
          ? { out: ins[0], params: normParams(ins[0]) }
          : { err: "Can't add " + fmt(ins[0]) + ' and ' + fmt(ins[1]) }
      },
    },
  }

  return { LAYER_NORM_MERGE: LAYER_NORM_MERGE }
}

const sh = require('./shapes-and-helpers.js')
const api = createLayersNormMerge(sh)
module.exports = { ...api, createLayersNormMerge }
