function createModelState(d) {
  var parse = d.parse
  var graph = d.graph
  var neuronLayers = d.neuronLayers
  var Values = d.Values
  var LIMIT = d.LIMIT
  var setOwn = d.setOwn
  var cloneOpen = d.cloneOpen
  var ownProp = d.ownProp

  var HOP = Object.prototype.hasOwnProperty
  var cache = Object.create(null)
  var cacheOrder = []
  var cacheWeight = 0
  var MAX_CACHE_WEIGHT = 12000
  var vsLive = []
  var MAX_VS_LIVE = 2
  var lastSpec = null
  var lastM = null

  function parseCached(spec) {
    if (lastM && lastSpec === spec) return lastM
    var M = parse(spec)
    lastSpec = spec
    lastM = M
    return M
  }

  function dropVs(entry) {
    if (!entry) return
    entry.Vs = null
    entry.lt = Object.create(null)
    var idx = vsLive.indexOf(entry)
    if (idx >= 0) vsLive.splice(idx, 1)
  }

  function buildClosed(M, open) {
    var closed = Object.create(null)
    var eff = Object.create(null)
    var bits = ''
    var weight = M.nodes.length
    for (var i = 0; i < M.groups.length; i++) {
      var g = M.groups[i]
      var o = open && HOP.call(open, g.name) ? open[g.name] : null
      var isClosed = o == null ? !!g.collapsed : !o
      closed[g.id] = isClosed
      eff[g.id] = isClosed || (g.parent != null && eff[g.parent])
      bits += eff[g.id] ? '1' : '0'
      weight += g.members.length
    }
    return { closed: closed, eff: eff, bits: bits, weight: weight }
  }

  function context(m, open) {
    var M = parseCached(m.spec)
    var foldFlag = m.view === 'tensors' || m.fold ? 1 : 0
    var cl = buildClosed(M, open)
    var key = m.view + '|' + foldFlag + '|' + cl.bits + '|' + m.spec
    var hit = cache[key]
    if (hit) return hit
    var G = graph(M, { fold: !!foldFlag, closed: cl.closed })
    hit = { M: M, G: G, closed: cl.closed, Vs: null, lt: Object.create(null) }
    hit.values = function () {
      if (!hit.Vs) {
        hit.Vs = Values(M)
        if (vsLive.indexOf(hit) < 0) vsLive.push(hit)
        while (vsLive.length > MAX_VS_LIVE) {
          var stale = vsLive.shift()
          if (stale && stale !== hit) {
            stale.Vs = null
            stale.lt = Object.create(null)
          }
        }
      } else {
        var vi = vsLive.indexOf(hit)
        if (vi >= 0 && vi < vsLive.length - 1) {
          vsLive.splice(vi, 1)
          vsLive.push(hit)
        }
      }
      return hit.Vs
    }
    cache[key] = hit
    cacheOrder.push({ k: key, w: cl.weight })
    cacheWeight += cl.weight
    while (cacheOrder.length > 30 || (cacheOrder.length > 2 && cacheWeight > MAX_CACHE_WEIGHT)) {
      var old = cacheOrder.shift()
      var evicted = cache[old.k]
      delete cache[old.k]
      cacheWeight -= old.w
      dropVs(evicted)
    }
    return hit
  }

  function contextAll(m) {
    var M = parseCached(m.spec)
    var open = cloneOpen({})
    M.groups.forEach(function (g) {
      setOwn(open, g.name, true)
    })
    return context(m, open)
  }

  function stepCount(m, ctx) {
    if (!ctx) ctx = context(m, m.open)
    if (m.view === 'table' || ctx.M.errors.length) return 0
    if (m.view === 'neurons') {
      var L = neuronLayers(ctx.M, ctx.G)
      return L ? L.length : 0
    }
    return ctx.G.nodes.length
  }

  var expandCache = Object.create(null)
  function expand(m) {
    var key = JSON.stringify([m.spec, m.view, m.fold, m.open, m.zoom, m.steps])
    if (expandCache[key]) return expandCache[key]
    var open = cloneOpen(m.open)
    var states = []
    var first = m.steps.length ? m.steps[0] : null
    states.push(
      first && ownProp(first, 'build')
        ? { mode: 'build', k: 0, open: open, zoom: '' }
        : { mode: 'none', k: 0, open: open, zoom: m.zoom }
    )
    var baseM = null
    var neuronMax = -1
    m.steps.forEach(function (s, i) {
      if (states.length >= LIMIT.states) return
      var sBuild = ownProp(s, 'build')
      var sPass = ownProp(s, 'pass')
      var sOpen = ownProp(s, 'open')
      var sClose = ownProp(s, 'close')
      if (sBuild || sPass) {
        if (m.view === 'table') return
        if (!baseM) baseM = parseCached(m.spec)
        if (baseM.errors.length) return
        var n
        if (m.view === 'neurons') {
          if (neuronMax < 0) {
            var allCtx = contextAll(m)
            var nL = neuronLayers(allCtx.M, allCtx.G)
            neuronMax = nL ? nL.length : 0
          }
          if (!neuronMax) return
          var clN = buildClosed(baseM, open)
          var hasClosed = false
          for (var gi = 0; gi < baseM.groups.length; gi++) {
            if (baseM.groups[gi].members.length && clN.eff[baseM.groups[gi].id]) {
              hasClosed = true
              break
            }
          }
          n = hasClosed ? 0 : neuronMax
        } else {
          n = stepCount(m, context(m, open))
        }
        for (var k = 1; k <= n && states.length < LIMIT.states; k++) {
          states.push({ mode: sBuild ? 'build' : sPass, k: k, open: open, zoom: '', entry: i })
        }
      } else if (sOpen != null || sClose != null) {
        open = cloneOpen(open)
        setOwn(open, sOpen != null ? sOpen : sClose, sOpen != null)
        states.push({ mode: 'none', k: 0, open: open, zoom: '', entry: i })
      } else {
        states.push({ mode: 'none', k: 0, open: open, zoom: ownProp(s, 'zoom') || '', entry: i })
      }
    })
    if (Object.keys(expandCache).length > 30) expandCache = Object.create(null)
    expandCache[key] = states
    return states
  }

  function stateAt(m, step) {
    var st = expand(m)
    return st[Math.max(0, Math.min(st.length - 1, step | 0))]
  }

  return {
    context: context,
    contextAll: contextAll,
    stepCount: stepCount,
    expand: expand,
    stateAt: stateAt,
  }
}

const sh = require('./shapes-and-helpers.js')
const sp = require('./spec-parser.js')
const gl = require('./graph-layout.js')
const dv = require('./drill-values.js')
const mc = require('./model-clean.js')
const api = createModelState({ ...sh, ...sp, ...gl, ...dv, ...mc })
module.exports = { ...api, createModelState }
