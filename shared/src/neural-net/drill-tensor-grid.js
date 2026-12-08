function createDrillTensorGrid(d) {
  var hasOwn = d.hasOwn
  var DRILL_MONO = d.DRILL_MONO
  var drillEsc = d.drillEsc
  var drillN1 = d.drillN1
  var f2 = d.f2
  var heat = d.heat
  var txt = d.txt
  var sample = d.sample
  var scaleOf = d.scaleOf
  var legend = d.legend
  var idxText = d.idxText
  var svgTag = d.svgTag

  function unitAttrs(T, idx) {
    var attrs = { class: 'nn-node dz' }
    if (hasOwn(T, 'unit') && T.unit != null) {
      attrs['data-nid'] = T.unit
      attrs['data-idx'] = idx.join(',')
    } else if (hasOwn(T, 'unitOf') && typeof T.unitOf === 'function') {
      var u = T.unitOf(idx)
      attrs['data-nid'] = u.nid
      attrs['data-idx'] = u.idx.join(',')
    }
    return attrs
  }

  function tipStr(T, idx, v) {
    var hasU =
      (hasOwn(T, 'unit') && T.unit != null) ||
      (hasOwn(T, 'unitOf') && typeof T.unitOf === 'function')
    var suffix = hasU ? ' · click for how it’s computed' : ''
    return svgTag('title', null, drillEsc(T.name + ' ' + idxText(idx) + ' = ' + f2(v) + suffix))
  }

  function drawImgTensor(C, T, th) {
    var s = T.s
    var Cn = s.d[0]
    var chans = sample(Cn, Math.min(Cn, 32))
    var per = Math.min(8, Math.ceil(Math.sqrt(chans.length * 1.8)))
    var side = 72
    var rs = sample(s.d[1], 14)
    var cs = sample(s.d[2], 14)
    var all = []
    chans.forEach(function (c) {
      rs.forEach(function (r) {
        cs.forEach(function (q) {
          all.push(T.val([c, r, q]))
        })
      })
    })
    var sc = scaleOf(all, T.signed)
    var qq = 0
    chans.forEach(function (c, k) {
      var x = (k % per) * (side + 16)
      var y = Math.floor(k / per) * (side + 26)
      var cell = side / Math.max(rs.length, cs.length)
      var g = ''
      rs.forEach(function (_r, ri) {
        cs.forEach(function (_q, cj) {
          g += svgTag('rect', {
            x: drillN1(x + cj * cell),
            y: drillN1(y + ri * cell),
            width: drillN1(cell + 0.2),
            height: drillN1(cell + 0.2),
            fill: heat(all[qq++], sc, T.signed, th),
          })
        })
      })
      var tip = svgTag(
        'title',
        null,
        drillEsc('Channel ' + c + ' · ' + s.d[1] + '×' + s.d[2] + ' · click to open it')
      )
      var hit = svgTag('rect', {
        x: x,
        y: y,
        width: drillN1(cs.length * cell),
        height: drillN1(rs.length * cell),
        fill: 'none',
        stroke: th.edge,
        'stroke-width': 0.8,
        class: 'dz-hit',
      })
      C.add(svgTag('g', { class: 'nn-node dz', 'data-c': c }, tip + g + hit))
      C.add(txt(x, y + side + 12, 'channel ' + c, { size: 9, font: DRILL_MONO, fill: th.muted }))
      C.grow(x, y, x + side, y + side + 14)
    })
    if (chans.length < Cn) {
      var msg = 'Every ' + (Cn / chans.length).toFixed(0) + 'th of ' + Cn + ' channels shown'
      C.add(
        txt(0, Math.ceil(chans.length / per) * (side + 26) + 6, msg, { size: 10, fill: th.faint })
      )
    }
    legend(C, th, sc, T.signed, 0, Math.ceil(chans.length / per) * (side + 26) + 18)
  }

  function drawMatTensor(C, T, th) {
    var s = T.s
    var isFilt = s.t === 'filt'
    var R2 = s.d[0]
    var C2 = isFilt ? s.d[1] * s.d[2] * s.d[3] : s.d[1]
    var rowName = isFilt ? 'filter' : s.t === 'seq' ? 'token' : 'row'
    var colName = isFilt ? 'c·u·v' : s.t === 'seq' ? 'feature' : 'column'
    var kk2 = isFilt ? s.d[2] * s.d[3] : 1
    var val = function (r, c) {
      return isFilt
        ? T.val([r, Math.floor(c / kk2), Math.floor((c % kk2) / s.d[3]), c % s.d[3]])
        : T.val([r, c])
    }
    var rows = sample(R2, 24)
    var cols = sample(C2, 40)
    var cell = Math.min(18, 560 / cols.length, 380 / rows.length)
    var vv = []
    rows.forEach(function (r) {
      cols.forEach(function (c) {
        vv.push(val(r, c))
      })
    })
    var sc = scaleOf(vv, T.signed)
    var q = 0
    rows.forEach(function (r, ri) {
      cols.forEach(function (c, cj) {
        var v = vv[q++]
        var idx = isFilt
          ? [r, Math.floor(c / kk2), Math.floor((c % kk2) / s.d[3]), c % s.d[3]]
          : [r, c]
        var rect = svgTag('rect', {
          x: drillN1(cj * cell),
          y: drillN1(ri * cell),
          width: drillN1(cell - 0.6),
          height: drillN1(cell - 0.6),
          fill: heat(v, sc, T.signed, th),
        })
        C.add(svgTag('g', unitAttrs(T, idx), tipStr(T, idx, v) + rect))
      })
      if (ri % Math.max(1, Math.ceil(rows.length / 12)) === 0) {
        C.add(
          txt(-6, ri * cell + cell * 0.7, String(r), {
            anchor: 'end',
            size: 8.5,
            font: DRILL_MONO,
            fill: th.faint,
          })
        )
      }
    })
    var cap =
      R2 > rows.length || C2 > cols.length
        ? 'A sample of ' +
          rows.length +
          ' of ' +
          R2.toLocaleString('en-US') +
          ' ' +
          rowName +
          's and ' +
          cols.length +
          ' of ' +
          C2.toLocaleString('en-US') +
          ' ' +
          colName +
          's'
        : R2 + ' ' + rowName + 's × ' + C2 + ' ' + colName + 's'
    C.add(txt(0, -8, cap, { size: 10, fill: th.muted }))
    C.grow(-30, -20, cols.length * cell, rows.length * cell)
    legend(C, th, sc, T.signed, 0, rows.length * cell + 14)
  }

  return {
    unitAttrs: unitAttrs,
    tipStr: tipStr,
    drawImgTensor: drawImgTensor,
    drawMatTensor: drawMatTensor,
  }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const dc = require('./drill-canvas.js')
const api = createDrillTensorGrid({ ...sh, ...dm, ...dc })
module.exports = { ...api, createDrillTensorGrid }
