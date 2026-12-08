function createDrillMath() {
  var DRILL_MONO = "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace"
  var DRILL_SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif"
  var DRILL_SERIF = "'Latin Modern Roman', 'Times New Roman', Georgia, serif"

  function drillEsc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function drillN1(v) {
    return isFinite(v) ? String(Math.round(v * 10) / 10) : '0'
  }

  function f2(v) {
    if (!isFinite(v)) return '—'
    var a = Math.abs(v)
    if (a >= 1e9) return (v < 0 ? '−' : '') + a.toExponential(1)
    return (v < 0 ? '−' : '') + (a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2))
  }

  function drillTheme(dark) {
    var c = dark
      ? ['#e9edf4', '#9aa4b6', '#6c7689', '#aab4c6', '#7cc4ff', '#ff8a65', '#262b3a', '#3d4558']
      : ['#17202b', '#5b6576', '#8a93a3', '#4a5466', '#1f6fd1', '#d9480f', '#f3f5f9', '#d5dae3']
    var base = dark ? [44, 49, 64] : [244, 246, 250]
    return {
      ink: c[0],
      muted: c[1],
      faint: c[2],
      edge: c[3],
      accent: c[4],
      grad: c[5],
      base: base,
      neg: dark ? [92, 160, 255] : [33, 102, 204],
      pos: dark ? [255, 146, 84] : [214, 84, 20],
      lo: base,
      mid: dark ? [44, 150, 190] : [80, 160, 200],
      hi: dark ? [246, 226, 120] : [36, 52, 120],
      panel: c[6],
      line: c[7],
    }
  }

  var M_ = Math
  var PI2 = 2 * M_.PI

  function mix(a, b, t) {
    var k = isFinite(t) ? M_.max(0, M_.min(1, t)) : 0
    var r0 = M_.round(a[0] + (b[0] - a[0]) * k)
    var r1 = M_.round(a[1] + (b[1] - a[1]) * k)
    var r2 = M_.round(a[2] + (b[2] - a[2]) * k)
    return 'rgb(' + r0 + ',' + r1 + ',' + r2 + ')'
  }

  function heat(v, sc, signed, th) {
    var s = isFinite(sc) ? sc : 1
    var x = isFinite(v) ? v : v > 0 ? M_.max(1, s) : v < 0 ? -M_.max(1, s) : 0
    var t = s > 0 ? x / s : 0
    if (!isFinite(t)) t = x > 0 ? 1 : x < 0 ? -1 : 0
    if (signed) {
      t = M_.max(-1, M_.min(1, t))
      return t < 0 ? mix(th.base, th.neg, -t) : mix(th.base, th.pos, t)
    }
    t = M_.max(0, M_.min(1, t))
    return t < 0.5 ? mix(th.lo, th.mid, t * 2) : mix(th.mid, th.hi, (t - 0.5) * 2)
  }

  function hash(s) {
    var h = 2166136261
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = M_.imul(h, 16777619)
    }
    return h >>> 0
  }

  function mix32(a) {
    var t = M_.imul(a ^ (a >>> 15), 1 | a)
    t = (t + M_.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  function rng(seed) {
    var a = seed >>> 0
    return function () {
      a = (a + 0x6d2b79f5) | 0
      return mix32(a)
    }
  }

  function unif(key) {
    return mix32((hash(key) + 0x6d2b79f5) | 0)
  }

  function gauss(key) {
    var a = (hash(key) + 0x6d2b79f5) | 0
    var u = mix32(a)
    if (u < 1e-9) u = 1e-9
    return M_.sqrt(-2 * M_.log(u)) * M_.cos(PI2 * mix32((a + 0x6d2b79f5) | 0))
  }

  var fieldCache = Object.create(null)
  var fieldCount = 0
  function field(seed, c, i, j, H, W) {
    var k = seed + ':' + c
    var F = fieldCache[k]
    if (!F) {
      var r = rng(hash(k))
      F = { b: [], f: 0, ang: 0, ph: 0, sa: 0 }
      for (var q = 0; q < 3; q++)
        F.b.push({ x: r(), y: r(), s: 0.1 + 0.22 * r(), a: (r() * 2 - 1) * 1.5 })
      F.f = 1 + 3 * r()
      F.ang = r() * M_.PI
      F.ph = r() * 6.28
      F.sa = (r() * 2 - 1) * 0.8
      if (fieldCount >= 8192) {
        fieldCache = Object.create(null)
        fieldCount = 0
      }
      fieldCache[k] = F
      fieldCount++
    }
    var x = (j + 0.5) / W
    var y = (i + 0.5) / H
    var v = 0
    for (var bi = 0; bi < F.b.length; bi++) {
      var b = F.b[bi]
      var dx = x - b.x
      var dy = y - b.y
      v += b.a * M_.exp(-(dx * dx + dy * dy) / (2 * b.s * b.s))
    }
    return v + F.sa * M_.sin(PI2 * F.f * (x * M_.cos(F.ang) + y * M_.sin(F.ang)) + F.ph)
  }

  var ACT = Object.create(null)
  ACT.relu = {
    f: function (x) {
      return isNaN(x) ? 0 : Math.max(0, x)
    },
    tex: 'max(0, z)',
  }
  ACT.leakyrelu = {
    f: function (x) {
      return isNaN(x) ? 0 : x > 0 ? x : 0.01 * x
    },
    tex: 'z if z > 0, else 0.01·z',
  }
  ACT.sigmoid = {
    f: function (x) {
      return isNaN(x) ? 0.5 : 1 / (1 + Math.exp(-x))
    },
    tex: '1 / (1 + e^−z)',
  }
  ACT.tanh = { f: Math.tanh, tex: 'tanh z' }
  ACT.gelu = {
    f: function (x) {
      if (!isFinite(x)) return x > 0 ? x : 0
      return 0.5 * x * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)))
    },
    tex: 'z · Φ(z)',
  }
  ACT.silu = {
    f: function (x) {
      if (!isFinite(x)) return x > 0 ? x : 0
      return x / (1 + Math.exp(-x))
    },
    tex: 'z · σ(z)',
  }

  return {
    DRILL_MONO: DRILL_MONO,
    DRILL_SANS: DRILL_SANS,
    DRILL_SERIF: DRILL_SERIF,
    drillEsc: drillEsc,
    drillN1: drillN1,
    f2: f2,
    drillTheme: drillTheme,
    mix: mix,
    heat: heat,
    hash: hash,
    rng: rng,
    unif: unif,
    gauss: gauss,
    field: field,
    ACT: ACT,
  }
}

const api = createDrillMath()
module.exports = { ...api, createDrillMath }
