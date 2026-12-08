function createDrillNeuronTrace(d) {
  var ACT = d.ACT
  var OPS = d.OPS
  var chainOf = d.chainOf
  var sample = d.sample

  function neuronChain(G, M, nid) {
    var n = M && M.nodes ? M.nodes[nid] : null
    if (!n) return []
    var dn = G && G.map ? G.map[nid] : null
    if (dn && dn.kind === 'layer') {
      var ch = chainOf(G, dn)
      var at = ch.indexOf(n)
      if (at >= 0) return ch.slice(0, at + 1)
    }
    return [n]
  }

  function passFrom(_M, Vs, n, idx) {
    var I = n && n.inputs && n.inputs.length ? Vs.src(n) : null
    if (!I || !I.out) return null
    if (n.type === 'upsample') {
      var f = n.a.n.length ? n.a.n[0] || 2 : 2
      idx = [idx[0], Math.floor(idx[1] / f), Math.floor(idx[2] / f)]
    } else if (n.type === 'flatten' && I.out.t === 'img') {
      var hw = I.out.d[1] * I.out.d[2]
      var r = idx[0] % hw
      idx = [Math.floor(idx[0] / hw), Math.floor(r / I.out.d[2]), r % I.out.d[2]]
    } else if (n.type === 'flatten' && I.out.t === 'seq') {
      idx = [Math.floor(idx[0] / I.out.d[1]), idx[0] % I.out.d[1]]
    } else if (n.type === 'concat') {
      var A = I.out
      if (n.out && n.out.t === 'seq') {
        if (idx[1] >= A.d[1]) {
          I = Vs.src(n, 1)
          if (!I || !I.out) return null
          idx = [idx[0], idx[1] - A.d[1]]
        }
      } else if (idx[0] >= A.d[0]) {
        I = Vs.src(n, 1)
        if (!I || !I.out) return null
        idx = [idx[0] - A.d[0]].concat(idx.slice(1))
      }
    }
    return { src: I, idx: idx, x: Vs.V(I, idx) }
  }

  function fanInTerms(M, Vs, host, idx) {
    var terms = []
    var note = ''
    var thumb = null
    var out = { terms: terms, b: 0, kind: 'sum', fanin: 0, formula: '', passX: null }
    if (!host || host.err || host.blocked || !host.out) {
      out.kind = 'formula'
      out.formula = ''
      out.note = note
      out.thumb = thumb
      return out
    }
    var a = host.a
    var I = host.inputs.length ? Vs.src(host) : null
    var s = host.out
    if (host.type === 'linear' && I && I.out) {
      var i = idx[idx.length - 1]
      var fi = Vs.fanIn(host)
      var js = fi <= 7 ? sample(fi, fi) : [0, 1, 2, 3, fi - 2, fi - 1]
      js.forEach(function (j) {
        var xi = s.t === 'seq' ? [idx[0], j] : [j]
        terms.push({
          name: 'x' + (s.t === 'seq' ? '[' + idx[0] + ',' + j + ']' : '[' + j + ']'),
          x: Vs.V(I, xi),
          w: Vs.param(host, 'W', [i, j]),
          pad: false,
          src: I,
          idx: xi,
        })
      })
      out.b = a.flags.nobias ? 0 : Vs.param(host, 'b', [i])
      out.fanin = fi
      note = fi + ' inputs'
    } else if (host.type === 'conv' && I && I.out) {
      var k = a.k || 3
      var st = a.s || 1
      var d2 = a.d || 1
      var g = a.g || 1
      var p0 = a.flags.same ? Math.floor(((k - 1) * d2) / 2) : a.p || 0
      var Cg = I.out.d[0] / g
      var totalTaps = Cg * k * k
      if (!isFinite(totalTaps) || totalTaps > 1e15) {
        out.kind = 'formula'
        out.formula = (OPS[host.type] || ['', ''])[1]
      } else {
        var c0 = Math.floor(idx[0] / (a.n[0] / g)) * Cg
        var kk = k * k
        var qs = totalTaps <= 7 ? sample(totalTaps, totalTaps) : sample(totalTaps, 6)
        qs.forEach(function (q) {
          var c = Math.floor(q / kk)
          var rem = q - c * kk
          var u = Math.floor(rem / k)
          var v = rem % k
          var y = idx[1] * st + u * d2 - p0
          var x = idx[2] * st + v * d2 - p0
          var pad = y < 0 || x < 0 || y >= I.out.d[1] || x >= I.out.d[2]
          var pIdx = [c0 + c, y, x]
          terms.push({
            name: 'x[' + pIdx.join(',') + ']',
            x: pad ? 0 : Vs.V(I, pIdx),
            w: Vs.param(host, 'W', [idx[0], c, u, v]),
            pad: pad,
            src: I,
            idx: pIdx,
          })
        })
        out.b = a.flags.nobias ? 0 : Vs.param(host, 'b', [idx[0]])
        out.fanin = totalTaps
        note = 'A ' + k + '×' + k + ' window × ' + Cg + ' channels = ' + totalTaps + ' inputs'
        thumb = {
          I: I,
          c: c0,
          y0: idx[1] * st - p0,
          x0: idx[2] * st - p0,
          k: (k - 1) * d2 + 1,
        }
      }
    } else if ((host.type === 'maxpool' || host.type === 'avgpool') && I && I.out) {
      var kp = a.n.length ? a.n[0] || 2 : 2
      var totalW = kp * kp
      var w = Vs.window(host, idx)
      if (!w.length || !isFinite(totalW)) {
        out.kind = 'formula'
        out.formula = (OPS[host.type] || ['', ''])[1]
      } else {
        w.slice(0, 9).forEach(function (p) {
          terms.push({
            name: 'x[' + p.idx.join(',') + ']',
            x: p.pad ? 0 : Vs.V(I, p.idx),
            w: null,
            pad: p.pad,
            src: I,
            idx: p.idx,
          })
        })
        out.kind = host.type === 'maxpool' ? 'max' : 'mean'
        out.fanin = totalW
        note = (out.kind === 'max' ? 'The largest of ' : 'The mean of ') + totalW + ' values'
        thumb = { I: I, c: idx[0], y0: w[0].idx[1], x0: w[0].idx[2], k: kp }
      }
    } else if (host.type === 'add' && I && I.out && Vs.src(host, 1) && Vs.src(host, 1).out) {
      var I2 = Vs.src(host, 1)
      terms.push({ name: 'x', x: Vs.V(I, idx), w: 1, pad: false, src: I, idx: idx })
      terms.push({ name: 'skip', x: Vs.V(I2, idx), w: 1, pad: false, src: I2, idx: idx })
      out.fanin = 2
      note = 'The two paths, added'
    } else if (
      ACT[host.type] ||
      host.type === 'dropout' ||
      host.type === 'upsample' ||
      host.type === 'flatten' ||
      host.type === 'concat'
    ) {
      out.kind = 'pass'
      out.fanin = 1
      out.passX = I ? passFrom(M, Vs, host, idx) : null
    } else {
      out.kind = 'formula'
      out.formula = (OPS[host.type] || ['', ''])[1]
    }
    out.note = note
    out.thumb = thumb
    return out
  }

  return { neuronChain: neuronChain, passFrom: passFrom, fanInTerms: fanInTerms }
}

const dm = require('./drill-math.js')
const opsMod = require('./drill-ops.js')
const dc = require('./drill-canvas.js')
const api = createDrillNeuronTrace({ ...dm, ...opsMod, ...dc })
module.exports = { ...api, createDrillNeuronTrace }
