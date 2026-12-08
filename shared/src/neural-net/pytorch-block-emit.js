function createPytorchBlockEmit() {
  function pyVar(name) {
    return name === 'x'
      ? 'skip'
      : /^(in|is|if|or|and|not|for|def|class|return|lambda|self|F|nn|torch|layer|math)$/.test(name)
        ? name + '_'
        : name
  }

  function refName(id, scope, names) {
    return scope && scope.args[id] ? scope.args[id] : (names && names[id]) || 'x'
  }

  function emitRepeatedBlock(g, n, ctx, attr, emitLayer, classes, I, F) {
    var cls =
      g.name
        .replace(/[^A-Za-z0-9]+/g, ' ')
        .trim()
        .split(' ')
        .map(function (w) {
          return w.charAt(0).toUpperCase() + w.slice(1)
        })
        .join('')
        .replace(/^(\d)/, 'B$1') || 'Block'
    var outer = Object.create(null)
    var memIds = Object.create(null)
    var firstIn = n.inputs[0]
    g.members.forEach(function (x) {
      memIds[x.id] = 1
    })
    g.members.forEach(function (x) {
      x.inputs.forEach(function (r) {
        if (!memIds[r] && r !== firstIn) outer[r] = ctx.names[r] || 'x'
      })
    })
    var outerIds = Object.keys(outer).map(Number)
    var args = Object.create(null)
    outerIds.forEach(function (r) {
      args[r] = pyVar(ctx.nameOf[r] || 't' + r)
    })
    var CI = []
    var CF = []
    var savedCounters = ctx.counters
    ctx.counters = Object.create(null)
    var savedNames = ctx.names
    ctx.names = Object.create(savedNames)
    if (ctx.inner[firstIn]) {
      ctx.names[firstIn] = pyVar(ctx.nameOf[firstIn] || 't' + firstIn)
      CF.push('        ' + ctx.names[firstIn] + ' = x')
    }
    g.members.forEach(function (x, xi) {
      if (x.branch && x.inputs.length) {
        CF.push('        x = ' + refName(x.inputs[0], { args: args }, ctx.names))
      }
      emitLayer(x, CI, CF, { args: args })
      if (ctx.inner[x.id] && xi < g.members.length - 1) {
        ctx.names[x.id] = x.pyName
        CF.push('        ' + x.pyName + ' = x')
      }
    })
    ctx.counters = savedCounters
    ctx.names = savedNames
    var fwdArgs = outerIds
      .map(function (r) {
        return ', ' + args[r]
      })
      .join('')
    classes.push(
      'class ' +
        cls +
        '(nn.Module):\n    def __init__(self):\n        super().__init__()\n' +
        CI.join('\n') +
        '\n\n    def forward(self, x' +
        fwdArgs +
        '):\n' +
        CF.join('\n') +
        '\n        return x\n'
    )
    var snake = cls
      .replace(/([a-z])([A-Z])/g, '$1_$2')
      .toLowerCase()
      .replace(/^_/, '')
    var lname = snake
    if (ctx.counters[snake]) lname = attr(snake)
    else ctx.counters[snake] = 1
    I.push(
      '        self.' + lname + ' = nn.ModuleList([' + cls + '() for _ in range(' + g.repeat + ')])'
    )
    F.push('        for layer in self.' + lname + ':')
    var callArgs = outerIds
      .map(function (r) {
        return ', ' + (ctx.names[r] || 'x')
      })
      .join('')
    F.push('            x = layer(x' + callArgs + ')')
    var last = g.members[g.members.length - 1]
    if (ctx.refd[last.id]) {
      ctx.names[last.id] = last.pyName
      F.push('        ' + last.pyName + ' = x')
    }
  }

  return { pyVar: pyVar, refName: refName, emitRepeatedBlock: emitRepeatedBlock }
}

const api = createPytorchBlockEmit()
module.exports = { ...api, createPytorchBlockEmit }
