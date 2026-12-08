function createEmbedRelayBridge(options) {
  var opts = options && typeof options === 'object' ? options : {}
  var rw = opts.relayWindow
  var rd = opts.relayDocument
  var id = typeof opts.childId === 'string' && opts.childId ? opts.childId : 'ns-sandbox-child'
  var lastState = null
  var destroyed = false

  function childWin() {
    var f = rd && typeof rd.getElementById === 'function' ? rd.getElementById(id) : null
    return f && f.contentWindow ? f.contentWindow : null
  }
  function parentWin() {
    return rw && rw.parent && rw.parent !== rw ? rw.parent : null
  }
  function post(target, payload) {
    if (!target || typeof target.postMessage !== 'function') return
    try {
      target.postMessage(payload, '*')
    } catch (_e) {}
  }
  function text(v) {
    try {
      return String(v == null ? '' : v).slice(0, 1000)
    } catch (_e) {
      return ''
    }
  }
  function ownVal(obj, key) {
    var desc = Object.getOwnPropertyDescriptor(obj, key)
    return desc && 'value' in desc ? desc.value : undefined
  }
  function normStep(v) {
    if (typeof v !== 'number' && typeof v !== 'string') return 0
    if (typeof v === 'string' && !v.trim()) return 0
    var n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.min(1000000, Math.floor(n)) : 0
  }
  function onMessage(e) {
    try {
      if (destroyed || !e || !e.data || typeof e.data !== 'object' || Array.isArray(e.data)) return
      var d = e.data
      var src = ownVal(d, 'source')
      var type = ownVal(d, 'type')
      var p = parentWin()
      if (p && e.source === p) {
        var isDeck = src === 'navslides-deck' || src === 'parallax-deck'
        if (isDeck && type === 'embed-state') {
          lastState = {
            source: src,
            type: 'embed-state',
            shown: Boolean(ownVal(d, 'shown')),
            step: normStep(ownVal(d, 'step')),
          }
          post(childWin(), lastState)
        }
        return
      }
      var c = childWin()
      if (!c || e.source !== c) return
      if (src !== 'navslides-embed' && src !== 'parallax-embed') return
      if (type === 'hello') {
        if (lastState) post(c, lastState)
        post(p, { source: src, type: 'hello' })
      } else if (type === 'embed-problem') {
        post(p, { source: src, type: 'embed-problem', message: text(ownVal(d, 'message')) })
      }
    } catch (_e) {}
  }
  function onLoad(e) {
    if (destroyed || !e || !e.target || e.target.id !== id) return
    if (lastState) post(childWin(), lastState)
    else post(parentWin(), { source: 'navslides-embed', type: 'hello' })
  }
  if (rw && typeof rw.addEventListener === 'function') rw.addEventListener('message', onMessage)
  if (rd && typeof rd.addEventListener === 'function') rd.addEventListener('load', onLoad, true)
  return {
    destroy: function () {
      if (destroyed) return
      destroyed = true
      lastState = null
      if (rw && rw.removeEventListener) rw.removeEventListener('message', onMessage)
      if (rd && rd.removeEventListener) rd.removeEventListener('load', onLoad, true)
    },
  }
}

function buildEmbedRelayScript() {
  return (
    '(function(){var r=(' +
    createEmbedRelayBridge.toString() +
    ')({relayWindow:window,relayDocument:document,childId:"ns-sandbox-child"});' +
    'window.addEventListener("pagehide",function(){r.destroy();},{once:true});})();'
  )
}

module.exports = { createEmbedRelayBridge, buildEmbedRelayScript }
