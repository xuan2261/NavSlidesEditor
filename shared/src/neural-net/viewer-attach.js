function createViewerAttach(d) {
  var ownProp = d.ownProp
  var clean = d.clean
  var aspectOf = d.aspectOf
  var ensureCss = d.ensureCss
  var context = d.context
  var contextAll = d.contextAll
  var stateAt = d.stateAt
  var resolve = d.resolve
  var pathOf = d.pathOf
  var animateZoom = d.animateZoom
  var renderCard = d.renderCard
  var drawViewer = d.drawViewer
  var markHot = d.markHot
  var createViewerClick = d.createViewerClick

  function attach(root, model, opts) {
    opts = opts || {}
    var oCard = ownProp(opts, 'card') || null
    var oChange = ownProp(opts, 'onChange') || null
    var oEditor = !!ownProp(opts, 'editor')
    var oKeys = !!ownProp(opts, 'keys')
    var cleanOpts = { card: oCard, onChange: oChange, editor: oEditor, keys: oKeys }
    var doc = root.ownerDocument
    var isInert = !!(root && root.closest && root.closest('[inert]'))
    var step = ownProp(opts, 'step') || 0
    ensureCss(doc)
    var V = { open: null, frames: [], mode: 'none', k: 0, hover: null, touched: false }
    root.innerHTML =
      '<div class="pxnn"><div class="pxnn-trail"></div><div class="pxnn-canvas"></div></div>'
    var wrap = root.firstChild
    var trail = wrap.firstChild
    var canvas = wrap.lastChild
    var floatEl = null
    if (!oCard) {
      floatEl = doc.createElement('div')
      floatEl.className = 'pxnn-card pxnn-float'
      floatEl.style.display = 'none'
      wrap.appendChild(floatEl)
    }
    var st = {
      opts: cleanOpts,
      root: root,
      wrap: wrap,
      trail: trail,
      canvas: canvas,
      floatEl: floatEl,
      m: clean(model),
      V: V,
      aspect: aspectOf(model, opts),
      ctxNow: function () {
        return context(st.m, V.open)
      },
      changed: function () {
        if (oChange) {
          oChange({
            path: V.frames.length ? pathOf(contextAll(st.m), V.frames) : '',
            depth: V.frames.length,
            open: V.open,
          })
        }
      },
    }
    if ((st.m.explore === 'none' && !oEditor) || isInert) wrap.classList.add('pxnn-still')

    function setState(stateObj) {
      V.open = stateObj.open
      V.mode = stateObj.mode
      V.k = stateObj.k
      V.hover = null
      V.touched = false
      V.frames = stateObj.zoom ? resolve(contextAll(st.m), stateObj.zoom).frames : []
    }
    function draw() {
      drawViewer(st)
    }
    function zoomTo(frames, fromEl) {
      var r = fromEl ? fromEl.getBoundingClientRect() : null
      var deeper = frames.length > V.frames.length
      V.frames = frames
      V.hover = null
      V.touched = true
      draw()
      animateZoom(doc, canvas, deeper ? r : null)
    }
    function zoomOut(depth) {
      var ctx = contextAll(st.m)
      var f0 = V.frames.length ? V.frames[0] : null
      if (!f0) return
      if (depth == null) {
        var isInputTensor =
          V.frames.length === 2 &&
          V.frames[1].lv === 'tensor' &&
          ctx.G.byKey[f0.key].node.type === 'input'
        depth = isInputTensor ? 0 : V.frames.length - 1
      }
      zoomTo(V.frames.slice(0, Math.max(0, depth)), null)
    }
    function live() {
      return !isInert && (oEditor || st.m.explore !== 'none')
    }
    function onOver(e) {
      if (V.frames.length) return
      var g = e.target.closest && e.target.closest('[data-key]')
      var k = g ? g.getAttribute('data-key') : null
      if (k !== V.hover) {
        V.hover = k
        markHot(canvas, V.hover)
        renderCard(cleanOpts, root, canvas, floatEl, st.m, st.ctxNow(), V)
      }
    }
    function onLeave() {
      if (V.frames.length || !V.hover) return
      V.hover = null
      markHot(canvas, V.hover)
      renderCard(cleanOpts, root, canvas, floatEl, st.m, st.ctxNow(), V)
    }
    var onClick = createViewerClick(st, V, live, zoomTo, zoomOut, draw)
    function onKey(e) {
      if (e.key !== 'Escape' || !V.frames.length) return
      if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return
      e.preventDefault()
      e.stopPropagation()
      zoomOut(null)
    }
    if (!isInert) {
      wrap.addEventListener('mouseover', onOver)
      wrap.addEventListener('mouseleave', onLeave)
      wrap.addEventListener('click', onClick)
      if (oKeys) doc.addEventListener('keydown', onKey, true)
    }

    setState(stateAt(st.m, step))
    draw()
    return {
      setStep: function (n, animateIt) {
        var prev = V.frames.length
        step = n
        setState(stateAt(st.m, n))
        draw()
        if (!isInert && animateIt && V.frames.length !== prev) animateZoom(doc, canvas, null)
      },
      setModel: function (next, keepPlace) {
        var path = keepPlace && V.frames.length ? pathOf(contextAll(st.m), V.frames) : null
        st.m = clean(next)
        st.aspect = aspectOf(next, opts) || st.aspect
        setState(stateAt(st.m, step))
        if (keepPlace) V.frames = path ? resolve(contextAll(st.m), path).frames : []
        draw()
      },
      zoom: function (path) {
        if (isInert) return
        zoomTo(path ? resolve(contextAll(st.m), path).frames : [], null)
      },
      zoomOut: function () {
        if (!isInert && V.frames.length) zoomOut(null)
      },
      path: function () {
        return V.frames.length ? pathOf(contextAll(st.m), V.frames) : ''
      },
      touched: function () {
        return V.touched
      },
      destroy: function () {
        if (!isInert) {
          wrap.removeEventListener('mouseover', onOver)
          wrap.removeEventListener('mouseleave', onLeave)
          wrap.removeEventListener('click', onClick)
          if (oKeys) doc.removeEventListener('keydown', onKey, true)
        }
        clearTimeout(canvas._nnAnimTimer)
        root.innerHTML = ''
      },
    }
  }

  return { attach: attach }
}

const sh = require('./shapes-and-helpers.js')
const mc = require('./model-clean.js')
const ms = require('./model-state.js')
const pc = require('./paths-and-cards.js')
const sr = require('./still-render.js')
const vc = require('./viewer-css.js')
const vd = require('./viewer-dom.js')
const ve = require('./viewer-events.js')
const api = createViewerAttach({ ...sh, ...mc, ...ms, ...pc, ...sr, ...vc, ...vd, ...ve })
module.exports = { ...api, createViewerAttach }
