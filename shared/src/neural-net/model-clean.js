function createModelClean(d) {
  var TEMPLATES = d.TEMPLATES
  var ownProp = d.ownProp
  var VIEWS = ['blocks', 'tensors', 'neurons', 'table']
  var FLOWS = ['down', 'up', 'right']
  var LIMIT = { spec: 20000, title: 80, path: 400, steps: 60, open: 100, states: 600 }
  var FIELDS = [
    'spec',
    'title',
    'view',
    'flow',
    'fold',
    'shapes',
    'open',
    'zoom',
    'explore',
    'theme',
    'steps',
    'stepStart',
  ]

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : ''
  }

  function setOwn(o, k, v) {
    var desc = Object.create(null)
    desc.value = v
    desc.enumerable = true
    desc.writable = true
    desc.configurable = true
    Object.defineProperty(o, k, desc)
    return o
  }

  function cloneOpen(src) {
    var out = {}
    if (src && typeof src === 'object') {
      Object.keys(src).forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(src, k)) setOwn(out, k, src[k])
      })
    }
    return out
  }

  function cleanStep(s) {
    if (!s || typeof s !== 'object') return null
    if (ownProp(s, 'build')) return { build: true }
    var pass = ownProp(s, 'pass')
    if (pass === 'forward' || pass === 'backward') return { pass: pass }
    var op = ownProp(s, 'open')
    if (typeof op === 'string' && op.trim()) return { open: op.slice(0, LIMIT.title) }
    var cl = ownProp(s, 'close')
    if (typeof cl === 'string' && cl.trim()) return { close: cl.slice(0, LIMIT.title) }
    var zm = ownProp(s, 'zoom')
    if (typeof zm === 'string') return { zoom: zm.slice(0, LIMIT.path) }
    return null
  }

  function clean(el) {
    el = el || {}
    var m = {}
    var n = 0
    var view = ownProp(el, 'view')
    var flow = ownProp(el, 'flow')
    var open = ownProp(el, 'open')
    var steps = ownProp(el, 'steps')
    m.spec = str(ownProp(el, 'spec'), LIMIT.spec)
    m.title = str(ownProp(el, 'title'), LIMIT.title)
    m.view = VIEWS.indexOf(view) >= 0 ? view : 'blocks'
    m.flow = FLOWS.indexOf(flow) >= 0 ? flow : 'down'
    m.fold = ownProp(el, 'fold') !== false
    m.shapes = ownProp(el, 'shapes') !== false
    m.open = {}
    if (open && typeof open === 'object' && !Array.isArray(open)) {
      Object.keys(open).forEach(function (k) {
        if (
          n < LIMIT.open &&
          Object.prototype.hasOwnProperty.call(open, k) &&
          typeof open[k] === 'boolean' &&
          k.length <= LIMIT.title
        ) {
          setOwn(m.open, k, open[k])
          n++
        }
      })
    }
    m.zoom = str(ownProp(el, 'zoom'), LIMIT.path)
    m.explore = ownProp(el, 'explore') === 'none' ? 'none' : 'all'
    m.theme = ownProp(el, 'theme') === 'light' ? 'light' : 'dark'
    m.steps = (Array.isArray(steps) ? steps : [])
      .slice(0, LIMIT.steps)
      .map(cleanStep)
      .filter(Boolean)
    var s = Math.round(Number(ownProp(el, 'stepStart')))
    m.stepStart = s >= 1 && s <= 1000 ? s : 1
    return m
  }

  function fromTemplate(key, dark) {
    var hits = TEMPLATES.filter(function (x) {
      return x.key === key
    })
    var t = hits.length ? hits[0] : TEMPLATES[0]
    return clean({
      spec: t.text,
      title: t.name,
      view: t.view,
      flow: t.dir,
      theme: dark === false ? 'light' : 'dark',
    })
  }

  function stepText(_m, s) {
    if (ownProp(s, 'build')) return 'Build it, layer by layer'
    var pass = ownProp(s, 'pass')
    if (pass) return pass === 'forward' ? 'A forward pass' : 'A backward pass'
    var op = ownProp(s, 'open')
    if (op != null) return 'Open ' + op
    var cl = ownProp(s, 'close')
    if (cl != null) return 'Close ' + cl
    var zm = ownProp(s, 'zoom')
    return zm ? 'Zoom to ' + zm : 'Zoom out to the network'
  }

  return {
    VIEWS: VIEWS,
    FLOWS: FLOWS,
    LIMIT: LIMIT,
    FIELDS: FIELDS,
    setOwn: setOwn,
    cloneOpen: cloneOpen,
    clean: clean,
    fromTemplate: fromTemplate,
    stepText: stepText,
  }
}

const sh = require('./shapes-and-helpers.js')
const tpl = require('./templates.js')
const api = createModelClean({ ...sh, ...tpl })
module.exports = { ...api, createModelClean }
