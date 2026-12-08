function createPytorchEmitSeq(d) {
  var kk = d.kk

  function emitSeqLayer(n, I, F, scope, at, attr, refName, used, names) {
    var a = n.a
    var s = n.inShape
    var ind = '        '
    var m
    var ref = n.refs.length ? refName(n.refs[0], scope, names) : null
    switch (n.type) {
      case 'embed':
        m = at('embed', 'nn.Embedding(' + a.n[0] + ', ' + a.n[1] + ')')
        F.push(ind + 'x = ' + m + '(x)')
        break
      case 'pos':
        if (a.flags.learned) {
          m = attr('pos')
          I.push(
            ind + 'self.' + m + ' = nn.Parameter(torch.zeros(1, ' + s.d[0] + ', ' + s.d[1] + '))'
          )
          F.push(ind + 'x = x + self.' + m)
        } else {
          m = attr('pe')
          I.push(
            ind + "self.register_buffer('" + m + "', sinusoidal(" + s.d[0] + ', ' + s.d[1] + '))'
          )
          F.push(ind + 'x = x + self.' + m + '[:x.size(1)]')
          used.sin = true
        }
        break
      case 'attn':
        m = at(
          'attn',
          'nn.MultiheadAttention(' + s.d[1] + ', ' + (a.h || kk(a, 0, 8)) + ', batch_first=True)'
        )
        F.push(
          ind +
            'x, _ = ' +
            m +
            '(x, x, x' +
            (a.flags.masked ? ', attn_mask=causal(x.size(1)), is_causal=True' : '') +
            ')'
        )
        if (a.flags.masked) used.causal = true
        break
      case 'crossattn':
        m = at(
          'attn',
          'nn.MultiheadAttention(' + s.d[1] + ', ' + (a.h || kk(a, 0, 8)) + ', batch_first=True)'
        )
        F.push(ind + 'x, _ = ' + m + '(x, ' + ref + ', ' + ref + ')')
        break
      case 'ffn':
        m = at(
          'ffn',
          'nn.Sequential(nn.Linear(' +
            s.d[1] +
            ', ' +
            a.n[0] +
            '), nn.' +
            (a.flags.gelu ? 'GELU' : 'ReLU') +
            '(), nn.Linear(' +
            a.n[0] +
            ', ' +
            s.d[1] +
            '))'
        )
        F.push(ind + 'x = ' + m + '(x)')
        break
      case 'patch': {
        var P = kk(a, 0, 16)
        m = at(
          'patch',
          'nn.Conv2d(' + s.d[0] + ', ' + a.n[1] + ', kernel_size=' + P + ', stride=' + P + ')'
        )
        F.push(ind + 'x = ' + m + '(x).flatten(2).transpose(1, 2)')
        break
      }
      case 'cls':
        m = attr('cls')
        I.push(ind + 'self.' + m + ' = nn.Parameter(torch.zeros(1, 1, ' + s.d[1] + '))')
        F.push(ind + 'x = torch.cat([self.' + m + '.expand(len(x), -1, -1), x], 1)')
        break
      case 'takecls':
        F.push(ind + 'x = x[:, 0]')
        break
      case 'meanpool':
        F.push(ind + 'x = x.mean(1)')
        break
      case 'lstm':
      case 'gru': {
        var o3 = [s.d[1], a.n[0]]
        var bi = a.flags.bi
        if ((a.layers || 1) > 1) o3.push('num_layers=' + a.layers)
        if (bi) o3.push('bidirectional=True')
        o3.push('batch_first=True')
        m = at(n.type, 'nn.' + n.type.toUpperCase() + '(' + o3.join(', ') + ')')
        if (a.flags.last) {
          F.push(ind + 'x, ' + (n.type === 'lstm' ? '(h, _)' : 'h') + ' = ' + m + '(x)')
          F.push(ind + 'x = ' + (bi ? 'torch.cat([h[-2], h[-1]], 1)' : 'h[-1]'))
        } else {
          F.push(ind + 'x, _ = ' + m + '(x)')
        }
        break
      }
    }
  }

  return { emitSeqLayer: emitSeqLayer }
}

const sh = require('./shapes-and-helpers.js')
const api = createPytorchEmitSeq(sh)
module.exports = { ...api, createPytorchEmitSeq }
