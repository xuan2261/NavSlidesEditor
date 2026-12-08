function createLayersConv(d) {
  var S = d.S
  var fmt = d.fmt
  var kk = d.kk
  var pos = d.pos
  var posInt = d.posInt
  var nonNegInt = d.nonNegInt
  var bias = d.bias
  var needs = d.needs
  var convOut = d.convOut
  var pad = d.pad
  var pool = d.pool

  var LAYER_CONV = {
    input: {
      fam: 'io',
      label: function (a) {
        return a.label || 'Input'
      },
      desc: 'The data the network starts from, without the batch dimension.',
      infer: function (a) {
        var dim = a.shape || (a.n.length ? [a.n[0]] : null)
        if (!dim) {
          return { err: 'Give the input a shape: input 3x224x224, input 784 or input 128 tokens' }
        }
        if (dim.length > 3) {
          return { err: 'Input shape can have at most 3 dimensions (channels × height × width)' }
        }
        for (var i = 0; i < dim.length; i++) {
          if (!posInt(dim[i])) return { err: 'Input dimensions must be positive whole numbers' }
        }
        if (a.flags.tokens) return { out: S('ids', [dim[0]]) }
        var kind = dim.length === 3 ? 'img' : dim.length === 2 ? 'seq' : 'vec'
        return { out: S(kind, dim) }
      },
    },
    linear: {
      fam: 'linear',
      label: function (a) {
        return 'Linear, ' + kk(a, 0, '?')
      },
      desc: 'Each output is a weighted sum of all the inputs, plus a bias.',
      infer: function (a, ins) {
        var s = ins[0]
        var N = kk(a, 0)
        if (!posInt(N)) return { err: 'Linear needs a size: linear 128' }
        if (s.t === 'vec') {
          return {
            out: S('vec', [N]),
            params: s.d[0] * N + bias(a, N),
            info: 'y = Wx + b, with W ' + N + '×' + s.d[0],
          }
        }
        if (s.t === 'seq') {
          return {
            out: S('seq', [s.d[0], N]),
            params: s.d[1] * N + bias(a, N),
            info: 'Applied to each of the ' + s.d[0] + ' tokens: W is ' + N + '×' + s.d[1],
          }
        }
        return { err: 'Linear needs a vector or a sequence, not ' + fmt(s) + ': flatten it first' }
      },
    },
    conv: {
      fam: 'conv',
      label: function (a) {
        var k = a.k != null ? a.k : 3
        return 'Conv ' + k + '×' + k + ', ' + kk(a, 0, '?') + (a.s > 1 ? ', stride ' + a.s : '')
      },
      desc: 'Slides learned filters across the image; each filter makes one output channel.',
      infer: function (a, ins) {
        var s = ins[0]
        var e = needs('img', s, 'Conv')
        if (e) return { err: e }
        var C = s.d[0]
        var N = kk(a, 0)
        var k = a.k != null ? a.k : 3
        var st = a.s != null ? a.s : 1
        var dil = a.d != null ? a.d : 1
        var g = a.g != null ? a.g : 1
        var p = pad(a, k)
        if (![N, k, st, dil, g].every(posInt) || !nonNegInt(p)) {
          return { err: 'Conv parameters must be whole numbers (>= 1, pad >= 0)' }
        }
        if (C % g || N % g) {
          return {
            err: 'Groups (' + g + ') must divide the channels in (' + C + ') and out (' + N + ')',
          }
        }
        var H = convOut(s.d[1], k, st, p, dil)
        var W = convOut(s.d[2], k, st, p, dil)
        if (!posInt(H) || !posInt(W)) {
          return { err: 'A ' + k + '×' + k + " filter doesn't fit in " + s.d[1] + '×' + s.d[2] }
        }
        var pre = 'Height: (' + s.d[1] + ' + 2·' + p + ' − ' + (dil > 1 ? dil + '·' : '')
        var hInfo = pre + '(' + k + ' − 1) − 1) / ' + st + ' + 1 = ' + H
        var fInfo = 'Each of ' + N + ' filters is ' + C / g + '×' + k + '×' + k + '.'
        return {
          out: S('img', [N, H, W]),
          params: N * (C / g) * k * k + bias(a, N),
          info: hInfo + '. ' + fInfo,
        }
      },
    },
    convt: {
      fam: 'conv',
      label: function (a) {
        var k = a.k != null ? a.k : 2
        return 'Up-conv ' + k + '×' + k + ', ' + kk(a, 0, '?')
      },
      desc: 'A learned upsampling, the reverse of a strided convolution.',
      infer: function (a, ins) {
        var s = ins[0]
        var e = needs('img', s, 'Up-conv')
        if (e) return { err: e }
        var C = s.d[0]
        var N = kk(a, 0)
        var k = a.k != null ? a.k : 2
        var st = a.s != null ? a.s : 2
        var p = a.p != null ? a.p : 0
        if (!posInt(N) || !posInt(k) || !posInt(st) || !nonNegInt(p)) {
          return { err: 'Up-conv parameters must be whole numbers (>= 1, pad >= 0)' }
        }
        var H = (s.d[1] - 1) * st - 2 * p + k
        var W = (s.d[2] - 1) * st - 2 * p + k
        if (!posInt(H) || !posInt(W)) {
          return { err: 'Up-conv ' + k + '×' + k + ' gives invalid output (' + H + '×' + W + ')' }
        }
        return {
          out: S('img', [N, H, W]),
          params: N * C * k * k + bias(a, N),
          info: 'Height: (' + s.d[1] + ' − 1)·' + st + ' − 2·' + p + ' + ' + k + ' = ' + H,
        }
      },
    },
    maxpool: {
      fam: 'pool',
      label: function (a) {
        var k = kk(a, 0, 2)
        return 'Max pool ' + k + '×' + k
      },
      desc: 'Keeps the largest value in each window, shrinking the map.',
      infer: pool,
    },
    avgpool: {
      fam: 'pool',
      label: function (a) {
        var k = kk(a, 0, 2)
        return 'Avg pool ' + k + '×' + k
      },
      desc: 'Averages each window, shrinking the map.',
      infer: pool,
    },
    gap: {
      fam: 'pool',
      label: function () {
        return 'Global avg pool'
      },
      desc: 'Averages each channel down to a single number.',
      infer: function (_a, ins) {
        var e = needs('img', ins[0], 'Global pooling')
        return e ? { err: e } : { out: S('vec', [ins[0].d[0]]) }
      },
    },
    upsample: {
      fam: 'pool',
      label: function (a) {
        return 'Upsample ×' + kk(a, 0, 2)
      },
      desc: 'Repeats each pixel to enlarge the map.',
      infer: function (a, ins) {
        var e = needs('img', ins[0], 'Upsample')
        if (e) return { err: e }
        var f = kk(a, 0, 2)
        if (!pos(f)) return { err: 'Upsample needs a positive factor: upsample 2' }
        var s = ins[0]
        var H = s.d[1] * f
        var W = s.d[2] * f
        if (!posInt(H) || !posInt(W)) return { err: 'Upsample output must be whole numbers' }
        return { out: S('img', [s.d[0], H, W]) }
      },
    },
  }

  return { LAYER_CONV: LAYER_CONV }
}

const sh = require('./shapes-and-helpers.js')
const api = createLayersConv(sh)
module.exports = { ...api, createLayersConv }
