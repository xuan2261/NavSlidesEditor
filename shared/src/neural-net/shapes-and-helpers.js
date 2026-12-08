function createShapesAndHelpers() {
  var M_ = Math
  function S(t, dim) {
    return { t: t, d: dim }
  }
  function fmt(s) {
    if (!s) return '?'
    return s.t === 'ids' ? s.d[0] + ' tokens' : s.d.join('×')
  }
  function same(a, b) {
    return !!a && !!b && a.t === b.t && a.d.join() === b.d.join()
  }
  function num(n) {
    if (!isFinite(n)) return '—'
    if (M_.abs(n) >= 1e21) return n.toExponential(2)
    return M_.round(n).toLocaleString('en-US')
  }
  function compact(n) {
    if (!isFinite(n)) return '—'
    if (M_.abs(n) >= 1e15) return n.toExponential(2)
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 1 : 2) + 'B'
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M'
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K'
    return num(n)
  }
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }
  function n1(v) {
    return isFinite(v) ? String(M_.round(v * 10) / 10) : '0'
  }
  function pos(v) {
    return typeof v === 'number' && isFinite(v) && v > 0
  }
  function posInt(v) {
    return typeof v === 'number' && isFinite(v) && v >= 1 && v <= 1e15 && M_.floor(v) === v
  }
  function nonNegInt(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1e15 && M_.floor(v) === v
  }
  function hasOwn(o, k) {
    return !!o && Object.prototype.hasOwnProperty.call(o, k)
  }
  function ownProp(o, k) {
    return o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined
  }
  var kk = function (a, i, def) {
    return i < a.n.length && a.n[i] != null ? a.n[i] : def
  }
  var bias = function (a, n) {
    return a.flags.nobias ? 0 : n
  }
  var NEEDS_MSG = {
    img: 'an image (channels × height × width)',
    seq: 'a sequence of vectors (tokens × features)',
    vec: 'a vector',
    ids: 'token ids (input … tokens)',
  }
  function needs(t, s, what) {
    return s.t === t ? null : what + ' needs ' + NEEDS_MSG[t] + ', not ' + fmt(s)
  }
  function feat(s) {
    return s.t === 'img' ? s.d[0] : s.d[s.d.length - 1]
  }
  function convOut(n, k, s, p, dil) {
    return Math.floor((n + 2 * p - dil * (k - 1) - 1) / s) + 1
  }
  function pad(a, k) {
    return a.flags.same ? Math.floor(((k - 1) * (a.d || 1)) / 2) : a.p != null ? a.p : 0
  }
  var shapeKeep = function (_a, ins) {
    return { out: ins[0] }
  }
  function normParams(s) {
    return 2 * feat(s)
  }
  function act(label, desc) {
    return {
      fam: 'act',
      minor: true,
      label: function () {
        return label
      },
      desc: desc,
      infer: shapeKeep,
    }
  }
  function pool(a, ins) {
    var s = ins[0]
    var e = needs('img', s, 'Pooling')
    if (e) return { err: e }
    var k = kk(a, 0, 2)
    var st = a.s != null ? a.s : k
    var p = a.p != null ? a.p : 0
    if (!posInt(k) || !posInt(st) || !nonNegInt(p)) {
      return { err: 'Pooling window, stride, and padding must be whole numbers' }
    }
    var H = convOut(s.d[1], k, st, p, 1)
    var W = convOut(s.d[2], k, st, p, 1)
    if (!posInt(H) || !posInt(W)) {
      return { err: 'A ' + k + '×' + k + " window doesn't fit in " + s.d[1] + '×' + s.d[2] }
    }
    return {
      out: S('img', [s.d[0], H, W]),
      info: 'Height: (' + s.d[1] + (p ? ' + 2·' + p : '') + ' − ' + k + ') / ' + st + ' + 1 = ' + H,
    }
  }
  function rnnLabel(name) {
    return function (a) {
      return name + ', ' + kk(a, 0, '?') + (a.flags.bi ? ', both ways' : '')
    }
  }
  function rnn(gates) {
    return function (a, ins) {
      var e = needs('seq', ins[0], 'A recurrent layer')
      if (e) return { err: e }
      var H = kk(a, 0)
      var dirs = a.flags.bi ? 2 : 1
      var layers = a.layers != null ? a.layers : 1
      var din = ins[0].d[1]
      if (!posInt(H)) return { err: 'Give it a hidden size: lstm 256' }
      if (!posInt(layers)) return { err: 'Recurrent layers must be a positive whole number' }
      var p1 = dirs * gates * (H * din + H * H + 2 * H)
      var pRest = dirs * gates * (H * H * dirs + H * H + 2 * H)
      var p = p1 + (layers - 1) * pRest
      var dirNote = dirs > 1 ? ' of each direction' : ''
      return {
        out: a.flags.last ? S('vec', [H * dirs]) : S('seq', [ins[0].d[0], H * dirs]),
        params: p,
        info:
          gates +
          ' gates' +
          (layers > 1 ? ', ' + layers + ' layers' : '') +
          (a.flags.last ? '; keeps the last step' + dirNote : ''),
      }
    }
  }
  return {
    S: S,
    fmt: fmt,
    same: same,
    num: num,
    compact: compact,
    esc: esc,
    n1: n1,
    hasOwn: hasOwn,
    ownProp: ownProp,
    kk: kk,
    pos: pos,
    posInt: posInt,
    nonNegInt: nonNegInt,
    bias: bias,
    needs: needs,
    feat: feat,
    convOut: convOut,
    pad: pad,
    shapeKeep: shapeKeep,
    normParams: normParams,
    act: act,
    pool: pool,
    rnnLabel: rnnLabel,
    rnn: rnn,
  }
}

const api = createShapesAndHelpers()
module.exports = { ...api, createShapesAndHelpers }
