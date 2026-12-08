function createSpecParserTokens(d) {
  var L = d.L
  var ALIAS = d.ALIAS
  var ownProp = d.ownProp

  function tokenize(s) {
    var out = []
    var re = /"([^"]*)"|(\S+)/g
    var m
    while ((m = re.exec(s))) out.push(m[1] != null ? { q: m[1] } : m[2])
    return out
  }

  function splitOut(s, sep) {
    var parts = []
    var cur = ''
    var q = false
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '"') q = !q
      if (!q && s.substr(i, sep.length) === sep) {
        parts.push(cur)
        cur = ''
        i += sep.length - 1
        continue
      }
      cur += s[i]
    }
    parts.push(cur)
    return parts
  }

  var NUM_RE = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
  var BAD_NUM_RE = /^(?:[+-]*(?:\d|\.)|[+-]+$|[+-]*(?:nan|inf(?:inity)?)$)/i

  function parseNum(s) {
    if (!NUM_RE.test(s)) return null
    var v = +s
    return isFinite(v) ? v : null
  }

  function parseLayer(toks, line, M, st, err) {
    var t0 = toks[0]
    if (typeof t0 !== 'string') {
      err(line, 'A line starts with a layer, such as conv or linear')
      return
    }
    var key = t0.toLowerCase()
    var type = Object.prototype.hasOwnProperty.call(ALIAS, key) ? ALIAS[key] : key
    var def = Object.prototype.hasOwnProperty.call(L, type) ? L[type] : null
    if (!def) {
      err(line, '"' + t0 + '" isn\'t a layer this knows')
      return
    }
    var defRefs = ownProp(def, 'refs') || 0
    var a = {
      n: [],
      flags: Object.create(null),
      refs: [],
      label: null,
      name: null,
      shape: null,
      k: undefined,
      s: undefined,
      p: undefined,
      d: undefined,
      g: undefined,
      h: undefined,
      layers: undefined,
    }
    var badTok = null
    toks.slice(1).forEach(function (t) {
      var m
      var v
      if (typeof t === 'object') {
        a.label = t.q
        return
      }
      if ((m = /^@(\w+)$/.exec(t))) {
        if (defRefs && a.refs.length < defRefs) a.refs.push(m[1])
        else a.name = m[1]
        return
      }
      var tl = t.toLowerCase()
      if (tl === 'p=same' || tl === 'same') {
        a.flags.same = true
        return
      }
      if (/^\d+(?:[x×]\d+)+$/i.exec(t)) {
        var dims = t.split(/[x×]/i).map(Number)
        if (dims.every(isFinite)) a.shape = dims
        else badTok = badTok || t
        return
      }
      if ((m = /^layers=(.*)$/i.exec(t))) {
        v = parseNum(m[1])
        if (v != null) a.layers = v
        else badTok = badTok || t
        return
      }
      if ((m = /^([ksdghpn])=(.*)$/i.exec(t))) {
        badTok = badTok || t
        return
      }
      if ((m = /^([ksdghp])(.+)$/i.exec(t))) {
        v = parseNum(m[2])
        if (v != null) {
          a[m[1].toLowerCase()] = v
          return
        }
        if (BAD_NUM_RE.test(m[2])) {
          badTok = badTok || t
          return
        }
      }
      if ((m = /^(?:n|layers)(.+)$/i.exec(t))) {
        v = parseNum(m[1])
        if (v != null) {
          a.layers = v
          return
        }
        if (BAD_NUM_RE.test(m[1])) {
          badTok = badTok || t
          return
        }
      }
      v = parseNum(t)
      if (v != null) {
        a.n.push(v)
        return
      }
      if (BAD_NUM_RE.test(t)) {
        badTok = badTok || t
        return
      }
      a.flags[tl] = true
    })
    var n = {
      id: M.nodes.length,
      type: type,
      a: a,
      line: line,
      col: st.col,
      groups: st.stackSnap || st.stack.slice(),
      branch: st.branch,
      inputs: [],
      refs: [],
      params: 0,
      err: null,
      out: null,
      inShape: null,
      label: null,
      pyName: null,
      blocked: false,
      info: '',
      fam: null,
      minor: false,
      merge: false,
    }
    st.branch = false
    if (badTok) n.err = 'Invalid number or option: "' + badTok + '"'
    if (type !== 'input') {
      if (st.cur == null)
        n.err = n.err || 'This has no input: start with an input line, or "from @name"'
      else n.inputs.push(st.cur)
    }
    if (defRefs && a.refs.length < defRefs) {
      n.err = n.err || def.label(a) + ' needs a tensor to take in: ' + type + ' @name'
    }
    a.refs.forEach(function (r) {
      if (st.names[r] == null) n.err = n.err || '@' + r + " isn't named yet"
      else {
        n.inputs.push(st.names[r])
        n.refs.push(st.names[r])
      }
    })
    if (a.name) st.names[a.name] = n.id
    M.nodes.push(n)
    st.cur = n.id
  }

  return { tokenize: tokenize, splitOut: splitOut, parseLayer: parseLayer }
}

const sh = require('./shapes-and-helpers.js')
const pal = require('./palette.js')
const lseq = require('./layers-seq.js')
const api = createSpecParserTokens({ ...sh, ...pal, ...lseq })
module.exports = { ...api, createSpecParserTokens }
