function createSpecParser(d) {
  var L = d.L
  var ALIAS = d.ALIAS
  var tokenize = d.tokenize
  var splitOut = d.splitOut
  var parseLayer = d.parseLayer
  var finalizeModel = d.finalizeModel

  function hasOwn(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k)
  }

  var MAX_BLOCK_DEPTH = 16
  var MAX_GROUPS = 128
  var M_ = Math

  function parse(text) {
    var M = {
      nodes: [],
      groups: [],
      cols: [{ name: '', dir: 1, turned: false }],
      errors: [],
      aliases: [],
    }
    var st = {
      cur: null,
      names: Object.create(null),
      stack: [],
      stackSnap: [],
      col: 0,
      branch: false,
      nameNext: [],
    }
    var ignoredBlocks = 0
    var depthErr = false
    var groupErr = false
    var err = function (line, msg) {
      M.errors.push({ line: line, msg: msg })
    }
    String(text || '')
      .split('\n')
      .forEach(function (raw, li) {
        var line = li + 1
        var s = splitOut(raw, '#')[0].trim()
        var m
        if (!s) return
        if ((m = /^block(?:\s+(?:"([^"]*)"|([^\s"]+)))?(.*)$/i.exec(s))) {
          if (
            ignoredBlocks > 0 ||
            st.stack.length >= MAX_BLOCK_DEPTH ||
            M.groups.length >= MAX_GROUPS
          ) {
            if (ignoredBlocks === 0) {
              if (st.stack.length >= MAX_BLOCK_DEPTH && !depthErr) {
                depthErr = true
                err(line, 'Blocks cannot be nested more than ' + MAX_BLOCK_DEPTH + ' levels deep')
              } else if (M.groups.length >= MAX_GROUPS && !groupErr) {
                groupErr = true
                err(line, 'Too many blocks (maximum ' + MAX_GROUPS + ')')
              }
            }
            ignoredBlocks++
            return
          }
          var g = {
            id: M.groups.length,
            name: m[1] != null ? m[1] : m[2] || 'Block',
            repeat: 1,
            collapsed: false,
            line: line,
            parent: st.stack.length ? st.stack[st.stack.length - 1] : null,
            members: [],
            params: 0,
            inShape: null,
            out: null,
          }
          tokenize(m[3]).forEach(function (t) {
            var r = typeof t === 'string' && /^[x×](\d+)$/i.exec(t)
            if (r) {
              var rv = +r[1]
              g.repeat = isFinite(rv) ? M_.max(1, M_.min(1000, rv)) : 1000
            } else if (t === 'collapsed' || t === 'closed') g.collapsed = true
            else {
              err(
                line,
                'A block takes a name, x6 to repeat it and "collapsed"; "' +
                  (typeof t === 'object' ? t.q : t) +
                  '" isn\'t one of those'
              )
            }
          })
          M.groups.push(g)
          st.stack.push(g.id)
          st.stackSnap = st.stack.slice()
          return
        }
        if (/^end$/i.test(s)) {
          if (ignoredBlocks > 0) ignoredBlocks--
          else if (!st.stack.length) err(line, 'This end has no block to close')
          else {
            st.stack.pop()
            st.stackSnap = st.stack.slice()
          }
          return
        }
        if ((m = /^column(?:\s+"([^"]*)"|\s+(.+))?$/i.exec(s))) {
          M.cols.push({ name: m[1] || m[2] || '', dir: 1, turned: false })
          st.col = M.cols.length - 1
          st.cur = null
          return
        }
        if (/^turn$/i.test(s)) {
          M.cols.push({ name: '', dir: -M.cols[st.col].dir, turned: true })
          st.col = M.cols.length - 1
          return
        }
        if ((m = /^from\s+@(\w+)$/i.exec(s))) {
          if (st.names[m[1]] == null) err(line, '@' + m[1] + " isn't named yet")
          else {
            st.cur = st.names[m[1]]
            st.branch = true
          }
          return
        }
        if ((m = /^@(\w+)$/.exec(s))) {
          if (st.cur == null) err(line, 'Nothing to name yet')
          else {
            st.names[m[1]] = st.cur
            M.aliases.push({ id: st.cur, name: m[1] })
          }
          return
        }
        var specs = []
        if (s.indexOf('->') >= 0) {
          splitOut(s, '->').forEach(function (seg, i) {
            var toks = tokenize(seg.trim())
            if (!toks.length) return
            var head = typeof toks[0] === 'string' && /^\d+([x×]\d+)*$/.test(toks[0])
            if (head) specs.push([i === 0 && st.cur == null ? 'input' : 'linear', toks[0]])
            var rest = head ? toks.slice(1) : toks
            var spec = null
            rest.forEach(function (t) {
              var key = typeof t === 'string' ? t.toLowerCase() : ''
              if (key && (hasOwn(L, key) || hasOwn(ALIAS, key))) {
                spec = [t]
                specs.push(spec)
              } else if (spec) {
                spec.push(t)
              } else {
                specs.push([t])
              }
            })
          })
        } else {
          splitOut(s, ',').forEach(function (part) {
            var t = tokenize(part.trim())
            if (t.length) specs.push(t)
          })
        }
        specs.forEach(function (toks) {
          parseLayer(toks, line, M, st, err)
        })
      })
    if (st.stack.length) {
      st.stack.forEach(function (id) {
        err(M.groups[id].line, 'Block "' + M.groups[id].name + '" has no end')
      })
    }
    return finalizeModel(M, err)
  }

  return { parse: parse }
}

const pal = require('./palette.js')
const lseq = require('./layers-seq.js')
const tok = require('./spec-parser-tokens.js')
const inf = require('./spec-parser-infer.js')
const api = createSpecParser({ ...pal, ...lseq, ...tok, ...inf })
module.exports = { ...api, createSpecParser }
