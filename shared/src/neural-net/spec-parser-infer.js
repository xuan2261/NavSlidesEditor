function createSpecParserInfer(d) {
  var L = d.L
  var same = d.same
  var fmt = d.fmt
  var ownProp = d.ownProp

  function finalizeModel(M, err) {
    var multOver = Object.create(null)
    function mult(n, below) {
      var m = 1
      for (var i = n.groups.length - 1; i >= 0 && n.groups[i] !== below; i--) {
        var g = M.groups[n.groups[i]]
        var next = m * g.repeat
        if (!isFinite(next)) {
          if (!multOver[g.id]) {
            multOver[g.id] = true
            err(g.line, 'Block "' + g.name + '" repeat count overflows')
          }
          return 0
        }
        m = next
      }
      return m
    }
    M.nodes.forEach(function (n) {
      var def = L[n.type]
      n.fam = def.fam
      n.label = n.a.label || def.label(n.a)
      n.minor = !!ownProp(def, 'minor')
      n.merge = !!ownProp(def, 'merge')
      if (n.err) {
        err(n.line, n.err)
        return
      }
      var ins = n.inputs.map(function (i) {
        return M.nodes[i].out
      })
      if (
        ins.some(function (s) {
          return !s
        })
      ) {
        n.blocked = true
        return
      }
      var r = def.infer(n.a, ins, n)
      var rErr = ownProp(r, 'err')
      if (rErr) {
        n.err = rErr
        err(n.line, rErr)
        return
      }
      var rParams = ownProp(r, 'params')
      n.out = ownProp(r, 'out') || null
      n.params = rParams && isFinite(rParams) ? rParams : 0
      n.info = ownProp(r, 'info') || ''
    })
    var memByG = Object.create(null)
    var gSums = Object.create(null)
    var gOvers = Object.create(null)
    var nodeMult = []
    M.nodes.forEach(function (n) {
      n.inShape = n.inputs.length ? M.nodes[n.inputs[0]].out : null
      var m = 1
      var mOver = false
      for (var i = n.groups.length - 1; i >= 0; i--) {
        var gid = n.groups[i]
        ;(memByG[gid] = memByG[gid] || []).push(n)
        if (!mOver && n.params) {
          var p = n.params * m
          var cur = gSums[gid] || 0
          if (!isFinite(p) || !isFinite(cur + p)) gOvers[gid] = true
          else gSums[gid] = cur + p
        }
        if (!mOver) {
          var gg = M.groups[gid]
          var nx = m * gg.repeat
          if (!isFinite(nx)) {
            if (!multOver[gid]) {
              multOver[gid] = true
              err(gg.line, 'Block "' + gg.name + '" repeat count overflows')
            }
            mOver = true
          } else {
            m = nx
          }
        }
      }
      nodeMult[n.id] = mOver ? 0 : m
    })
    M.groups.forEach(function (g) {
      var mem = memByG[g.id] || []
      g.members = mem
      var gSum = gSums[g.id] || 0
      if (gOvers[g.id] || (gSum && !isFinite(gSum * g.repeat))) {
        if (!multOver[g.id]) {
          multOver[g.id] = true
          err(g.line, 'Block "' + g.name + '" parameter count overflows')
        }
        g.params = 0
      } else {
        g.params = gSum
      }
      g.inShape = mem.length ? mem[0].inShape : null
      g.out = mem.length ? mem[mem.length - 1].out : null
      if (g.repeat > 1 && g.inShape && g.out && !same(g.inShape, g.out)) {
        err(
          g.line,
          'Block "' +
            g.name +
            '" is repeated ' +
            g.repeat +
            '×, so it must give back the shape it takes, ' +
            fmt(g.inShape) +
            ', not ' +
            fmt(g.out)
        )
      }
    })
    var tot = 0
    var totOver = false
    M.nodes.forEach(function (n) {
      var m = nodeMult[n.id]
      var p = n.params ? n.params * m : 0
      if (!isFinite(p) || !isFinite(tot + p)) {
        totOver = true
        if (!n.err) {
          n.err = 'Parameter count overflows'
          err(n.line, n.err)
        }
      } else {
        tot += p
      }
    })
    M.total = totOver ? 0 : tot
    M.mult = function (n) {
      return mult(n, null)
    }
    M.errors.sort(function (a, b) {
      return a.line - b.line
    })
    M.output = M.nodes.length ? M.nodes[M.nodes.length - 1].out : null
    return M
  }

  return { finalizeModel: finalizeModel }
}

const sh = require('./shapes-and-helpers.js')
const lseq = require('./layers-seq.js')
const api = createSpecParserInfer({ ...sh, ...lseq })
module.exports = { ...api, createSpecParserInfer }
