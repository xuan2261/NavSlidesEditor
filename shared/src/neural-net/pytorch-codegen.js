function createPytorchCodegen(d) {
  var emitCoreLayer = d.emitCoreLayer
  var emitSeqLayer = d.emitSeqLayer
  var pyVar = d.pyVar
  var refName = d.refName
  var emitRepeatedBlock = d.emitRepeatedBlock

  function nnPytorch(M, className) {
    var classes = []
    var refd = Object.create(null)
    var inner = Object.create(null)
    var repeated = Object.create(null)
    M.groups.forEach(function (g) {
      if (g.repeat > 1 && g.parent == null && g.members.length) {
        g.members.forEach(function (x) {
          repeated[x.id] = g
        })
      }
    })
    M.nodes.forEach(function (n) {
      var usedIds = n.refs.slice()
      if (n.branch && n.inputs.length) usedIds.push(n.inputs[0])
      var g = repeated[n.id]
      usedIds.forEach(function (r) {
        if (!g) refd[r] = true
        else if (repeated[r] === g || r === g.members[0].inputs[0]) inner[r] = true
        else refd[r] = true
      })
    })
    var nameOf = Object.create(null)
    M.nodes.forEach(function (n) {
      if (n.a.name) nameOf[n.id] = n.a.name
    })
    var aliases = M.aliases || []
    aliases.forEach(function (al) {
      if (!nameOf[al.id]) nameOf[al.id] = al.name
    })
    M.nodes.forEach(function (n) {
      if (refd[n.id] || inner[n.id]) n.pyName = pyVar(nameOf[n.id] || 't' + n.id)
    })
    var ctx = {
      counters: Object.create(null),
      names: Object.create(null),
      used: Object.create(null),
      nameOf: nameOf,
      refd: refd,
      inner: inner,
    }
    function attr(base) {
      ctx.counters[base] = (ctx.counters[base] || 0) + 1
      return base + ctx.counters[base]
    }
    function emitLayer(n, I2, F2, scope) {
      var at = function (base, ctor) {
        var nm = attr(base)
        I2.push('        self.' + nm + ' = ' + ctor)
        return 'self.' + nm
      }
      if (emitCoreLayer(n, I2, F2, scope, at, refName, ctx.names)) return
      emitSeqLayer(n, I2, F2, scope, at, attr, refName, ctx.used, ctx.names)
    }

    var inputs = M.nodes.filter(function (n) {
      return n.type === 'input'
    })
    var inputIdx = Object.create(null)
    var argNames = inputs.map(function (n, idx) {
      inputIdx[n.id] = idx
      var ml = idx && n.a.label ? n.a.label.toLowerCase().match(/[a-z][a-z0-9]*/) : null
      var w = ml ? ml[0] : null
      return idx === 0 ? 'x' : pyVar(w || 'x' + (idx + 1))
    })
    var I = []
    var F = []
    var i = 0
    while (i < M.nodes.length) {
      var n = M.nodes[i]
      if (n.type === 'input') {
        var ai = inputIdx[n.id]
        if (ai > 0) F.push('        x = ' + argNames[ai])
        if (refd[n.id]) {
          ctx.names[n.id] = n.pyName
          F.push('        ' + n.pyName + ' = x')
        }
        i++
        continue
      }
      var g = n.groups.length ? M.groups[n.groups[0]] : null
      if (g && g.repeat > 1 && g.members[0] === n) {
        emitRepeatedBlock(g, n, ctx, attr, emitLayer, classes, I, F)
        i += g.members.length
        continue
      }
      if (g && g.members[0] === n) F.push('        # ' + g.name)
      if (n.branch && n.inputs.length) F.push('        x = ' + (ctx.names[n.inputs[0]] || 'x'))
      emitLayer(n, I, F, null)
      if (refd[n.id]) {
        ctx.names[n.id] = n.pyName
        F.push('        ' + n.pyName + ' = x')
      }
      i++
    }
    var helpers = []
    if (ctx.used.sin) {
      helpers.push(
        'def sinusoidal(length, dim):\n    pos = torch.arange(length).unsqueeze(1)\n    freq = torch.exp(torch.arange(0, dim, 2) * (-math.log(10000.0) / dim))\n    pe = torch.zeros(length, dim)\n    pe[:, 0::2], pe[:, 1::2] = torch.sin(pos * freq), torch.cos(pos * freq)\n    return pe\n'
      )
    }
    if (ctx.used.causal) {
      helpers.push('def causal(n):\n    return torch.triu(torch.ones(n, n, dtype=torch.bool), 1)\n')
    }
    var head =
      'import ' +
      (ctx.used.sin ? 'math\n\nimport ' : '') +
      'torch\nfrom torch import nn\nimport torch.nn.functional as F\n\n'
    var main =
      'class ' +
      (className || 'Net') +
      '(nn.Module):\n    def __init__(self):\n        super().__init__()\n' +
      (I.length ? I.join('\n') : '        pass') +
      '\n\n    def forward(self, ' +
      argNames.join(', ') +
      '):\n' +
      F.join('\n') +
      '\n        return x\n'
    return (
      head +
      helpers
        .concat(classes)
        .map(function (s) {
          return s + '\n'
        })
        .join('') +
      main
    )
  }

  return { nnPytorch: nnPytorch }
}

const core = require('./pytorch-emit-core.js')
const seq = require('./pytorch-emit-seq.js')
const blk = require('./pytorch-block-emit.js')
const api = createPytorchCodegen({ ...core, ...seq, ...blk })
module.exports = { ...api, pytorch: api.nnPytorch, createPytorchCodegen }
