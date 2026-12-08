function createPytorchEmitCore(d) {
  var kk = d.kk
  var feat = d.feat
  var pad = d.pad

  function emitCoreLayer(n, _I, F, scope, at, refName, names) {
    var a = n.a
    var s = n.inShape
    var ind = '        '
    var m
    var ref = n.refs.length ? refName(n.refs[0], scope, names) : null
    switch (n.type) {
      case 'input':
        return true
      case 'linear':
        m = at(
          'fc',
          'nn.Linear(' + feat(s) + ', ' + a.n[0] + (a.flags.nobias ? ', bias=False' : '') + ')'
        )
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'conv': {
        var k = a.k || 3
        var p = pad(a, k)
        var dil = a.d || 1
        var opts = ['kernel_size=' + k]
        if ((a.s || 1) > 1) opts.push('stride=' + a.s)
        if (p) opts.push('padding=' + p)
        if (dil > 1) opts.push('dilation=' + dil)
        if ((a.g || 1) > 1) opts.push('groups=' + a.g)
        if (a.flags.nobias) opts.push('bias=False')
        m = at('conv', 'nn.Conv2d(' + s.d[0] + ', ' + a.n[0] + ', ' + opts.join(', ') + ')')
        F.push(ind + 'x = ' + m + '(x)')
        return true
      }
      case 'convt':
        m = at(
          'up',
          'nn.ConvTranspose2d(' +
            s.d[0] +
            ', ' +
            a.n[0] +
            ', kernel_size=' +
            (a.k || 2) +
            ', stride=' +
            (a.s || 2) +
            (a.p ? ', padding=' + a.p : '') +
            ')'
        )
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'maxpool':
      case 'avgpool': {
        var kp = kk(a, 0, 2)
        var o2 = [String(kp)]
        if (a.s && a.s !== kp) o2.push('stride=' + a.s)
        if (a.p) o2.push('padding=' + a.p)
        m = at(
          'pool',
          'nn.' + (n.type === 'maxpool' ? 'MaxPool2d' : 'AvgPool2d') + '(' + o2.join(', ') + ')'
        )
        F.push(ind + 'x = ' + m + '(x)')
        return true
      }
      case 'gap':
        F.push(ind + 'x = x.mean((2, 3))')
        return true
      case 'upsample':
        F.push(ind + 'x = F.interpolate(x, scale_factor=' + kk(a, 0, 2) + ')')
        return true
      case 'flatten':
        F.push(ind + 'x = x.flatten(1)')
        return true
      case 'bn':
        m = at('bn', 'nn.BatchNorm' + (s.t === 'img' ? '2d' : '1d') + '(' + feat(s) + ')')
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'ln':
        m = at('norm', 'nn.LayerNorm(' + feat(s) + ')')
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'gn':
        m = at('norm', 'nn.GroupNorm(' + kk(a, 0, 32) + ', ' + s.d[0] + ')')
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'dropout':
        m = at('drop', 'nn.Dropout(' + kk(a, 0, 0.5) + ')')
        F.push(ind + 'x = ' + m + '(x)')
        return true
      case 'relu':
        F.push(ind + 'x = F.relu(x)')
        return true
      case 'gelu':
        F.push(ind + 'x = F.gelu(x)')
        return true
      case 'silu':
        F.push(ind + 'x = F.silu(x)')
        return true
      case 'sigmoid':
        F.push(ind + 'x = torch.sigmoid(x)')
        return true
      case 'tanh':
        F.push(ind + 'x = torch.tanh(x)')
        return true
      case 'leakyrelu':
        F.push(ind + 'x = F.leaky_relu(x, 0.01)')
        return true
      case 'softmax':
        F.push(ind + 'x = x.softmax(-1)')
        return true
      case 'add':
        F.push(ind + 'x = x + ' + ref)
        return true
      case 'concat':
        F.push(ind + 'x = torch.cat([x, ' + ref + '], ' + (s.t === 'img' ? 1 : -1) + ')')
        return true
      case 'addnorm':
        m = at('norm', 'nn.LayerNorm(' + feat(s) + ')')
        F.push(ind + 'x = ' + m + '(x + ' + ref + ')')
        return true
      default:
        return false
    }
  }

  return { emitCoreLayer: emitCoreLayer }
}

const sh = require('./shapes-and-helpers.js')
const api = createPytorchEmitCore(sh)
module.exports = { ...api, createPytorchEmitCore }
