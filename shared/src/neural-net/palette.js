function createPalette() {
  function dict(src) {
    var out = Object.create(null)
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k]
    }
    return out
  }
  var FAM = dict({
    io: { name: 'Input and output', hue: 210, sat: 0.15 },
    conv: { name: 'Convolution', hue: 212 },
    pool: { name: 'Pooling and resizing', hue: 350 },
    linear: { name: 'Linear', hue: 268 },
    norm: { name: 'Normalization', hue: 44 },
    act: { name: 'Activation', hue: 220, sat: 0.12 },
    attn: { name: 'Attention', hue: 24 },
    embed: { name: 'Embedding and tokens', hue: 160 },
    rnn: { name: 'Recurrent', hue: 322 },
    merge: { name: 'Merge', hue: 220, sat: 0.12 },
    shape: { name: 'Reshaping', hue: 188 },
  })
  var ALIAS = dict({
    dense: 'linear',
    fc: 'linear',
    conv2d: 'conv',
    convtranspose: 'convt',
    upconv: 'convt',
    deconv: 'convt',
    batchnorm: 'bn',
    layernorm: 'ln',
    groupnorm: 'gn',
    drop: 'dropout',
    mha: 'attn',
    attention: 'attn',
    cross: 'crossattn',
    mlp: 'ffn',
    embedding: 'embed',
    positional: 'pos',
    lrelu: 'leakyrelu',
    swish: 'silu',
    pool: 'maxpool',
    globalavgpool: 'gap',
    clstoken: 'cls',
    concatenate: 'concat',
    upsampling: 'upsample',
    patchify: 'patch',
  })
  var FOLD_HOSTS = dict({ conv: 1, linear: 1, attn: 1, embed: 1, rnn: 1, shape: 0, pool: 0 })
  var MONO = "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace"
  var SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif"

  var M_ = Math
  var HOP = Object.prototype.hasOwnProperty

  function famColor(fam, dark) {
    if (fam === 'group') {
      return dark
        ? { fill: '#232a3a', stroke: '#9aa8c4', ink: '#e8ecf4', sub: '#a9b4c8' }
        : { fill: '#eef1f7', stroke: '#55627a', ink: '#17202b', sub: '#55627a' }
    }
    var f = FAM[fam] || FAM.io
    var s = HOP.call(f, 'sat') && f.sat != null ? f.sat : 1
    return dark
      ? {
          fill: 'hsl(' + f.hue + ' ' + M_.round(38 * s) + '% 22%)',
          stroke: 'hsl(' + f.hue + ' ' + M_.round(70 * s) + '% 66%)',
          ink: '#e9edf4',
          sub: 'hsl(' + f.hue + ' ' + M_.round(40 * s) + '% 78%)',
        }
      : {
          fill: 'hsl(' + f.hue + ' ' + M_.round(85 * s) + '% 94%)',
          stroke: 'hsl(' + f.hue + ' ' + M_.round(55 * s) + '% 42%)',
          ink: '#17202b',
          sub: 'hsl(' + f.hue + ' ' + M_.round(45 * s) + '% 32%)',
        }
  }

  function theme(dark) {
    return dark
      ? {
          bg: '#1e1e2e',
          ink: '#e9edf4',
          muted: '#9aa4b6',
          faint: '#6c7689',
          edge: '#aab4c6',
          accent: '#7cc4ff',
          grad: '#ff8a65',
          err: '#ff6b6b',
          frame: '#56607a',
        }
      : {
          bg: '#ffffff',
          ink: '#17202b',
          muted: '#5b6576',
          faint: '#8a93a3',
          edge: '#4a5466',
          accent: '#1f6fd1',
          grad: '#d9480f',
          err: '#d62828',
          frame: '#a9b1c0',
        }
  }

  return {
    FAM: FAM,
    ALIAS: ALIAS,
    FOLD_HOSTS: FOLD_HOSTS,
    MONO: MONO,
    SANS: SANS,
    famColor: famColor,
    theme: theme,
  }
}

const api = createPalette()
module.exports = { ...api, createPalette }
