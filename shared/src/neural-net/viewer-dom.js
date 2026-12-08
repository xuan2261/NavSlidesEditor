function createViewerDom(d) {
  var ownProp = d.ownProp
  var drillEsc = d.drillEsc
  var own = d.own
  var levelSvg = d.levelSvg
  var trailOf = d.trailOf
  var netDrawing = d.netDrawing
  var levelCardHtml = d.levelCardHtml
  var cardHtml = d.cardHtml
  var contextAll = d.contextAll

  function animateZoom(doc, canvas, fromRect) {
    var view = doc.defaultView
    if (!view || (view.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches))
      return
    var C = canvas.getBoundingClientRect()
    if (!C.width) return
    canvas.style.transition = 'none'
    if (fromRect && fromRect.width) {
      canvas.style.transformOrigin = '0 0'
      canvas.style.transform =
        'translate(' +
        (fromRect.left - C.left) +
        'px,' +
        (fromRect.top - C.top) +
        'px) scale(' +
        Math.max(0.02, fromRect.width / C.width) +
        ',' +
        Math.max(0.02, fromRect.height / C.height) +
        ')'
      canvas.style.opacity = '0.15'
    } else {
      canvas.style.transformOrigin = '50% 50%'
      canvas.style.transform = 'scale(1.7)'
      canvas.style.opacity = '0'
    }
    void canvas.offsetWidth
    canvas.style.transition = 'transform 420ms cubic-bezier(.2,.75,.2,1), opacity 300ms ease-out'
    canvas.style.transform = 'none'
    canvas.style.opacity = '1'
    clearTimeout(canvas._nnAnimTimer)
    canvas._nnAnimTimer = setTimeout(function () {
      canvas.style.transition = ''
      canvas.style.transform = ''
      canvas.style.transformOrigin = ''
      canvas.style.opacity = ''
    }, 460)
  }

  function renderCard(opts, root, canvas, floatEl, m, ctx, V) {
    var cardEl = ownProp(opts, 'card')
    if (cardEl) {
      cardEl.innerHTML =
        '<div class="pxnn-card">' +
        (V.frames.length
          ? levelCardHtml(m, contextAll(m), V.frames)
          : cardHtml(m, ctx, V.hover && ctx.G.byKey[V.hover], true)) +
        '</div>'
      return
    }
    if (!floatEl) return
    var dNode = !V.frames.length && V.hover && ctx.G.byKey[V.hover]
    if (!dNode) {
      floatEl.style.display = 'none'
      return
    }
    floatEl.innerHTML = cardHtml(m, ctx, dNode, m.explore !== 'none')
    floatEl.style.display = 'block'
    var node = canvas.querySelector('[data-key="' + V.hover + '"]')
    if (!node) return
    var R = root.getBoundingClientRect()
    var r = node.getBoundingClientRect()
    var sx = R.width / (root.offsetWidth || R.width) || 1
    var left = (r.right - R.left) / sx + 10
    var top = (r.top - R.top) / sx
    if (left + 260 > root.offsetWidth && (r.left - R.left) / sx > 260) {
      left = (r.left - R.left) / sx - 260
    }
    floatEl.style.left = Math.max(0, left) + 'px'
    floatEl.style.top = Math.max(0, Math.min(top, root.offsetHeight - floatEl.offsetHeight)) + 'px'
  }

  function drawViewer(st) {
    var m = st.m
    var V = st.V
    var dark = m.theme !== 'light'
    var c = {
      ink: dark ? '#e9edf4' : '#17202b',
      bg: dark ? '#262b3a' : '#ffffff',
      line: dark ? '#3d4558' : '#d5dae3',
    }
    var z = V.frames.length > 0
    st.wrap.classList.toggle('pxnn-zoomed', z)
    st.wrap.style.color = c.ink
    if (z) {
      var all = contextAll(m)
      st.canvas.innerHTML = own(levelSvg(m, all, V.frames))
      var html = ''
      trailOf(m, all, V.frames).forEach(function (t, i, arr) {
        if (i) html += '<span class="sep">›</span>'
        if (ownProp(t, 'group')) html += '<span class="grp">' + drillEsc(t.label) + '</span>'
        else if (i === arr.length - 1) html += '<span class="now">' + drillEsc(t.label) + '</span>'
        else
          html +=
            '<button type="button" data-depth="' + t.depth + '">' + drillEsc(t.label) + '</button>'
      })
      st.trail.innerHTML = html + '<span class="note">Illustrative values</span>'
    } else {
      st.canvas.innerHTML = own(netDrawing(m, st.ctxNow(), { mode: V.mode, k: V.k }, st.aspect).svg)
      st.trail.innerHTML = ''
    }
    if (st.floatEl) {
      st.floatEl.style.background = c.bg
      st.floatEl.style.border = '1px solid ' + c.line
      st.floatEl.style.color = c.ink
    }
    renderCard(st.opts, st.root, st.canvas, st.floatEl, m, st.ctxNow(), V)
    st.changed()
  }

  function markHot(canvas, hoverKey) {
    canvas.querySelectorAll('.nn-node').forEach(function (g) {
      g.classList.toggle('hot', g.getAttribute('data-key') === hoverKey)
    })
  }

  return {
    animateZoom: animateZoom,
    renderCard: renderCard,
    drawViewer: drawViewer,
    markHot: markHot,
  }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const ms = require('./model-state.js')
const pc = require('./paths-and-cards.js')
const cs = require('./cards-summary.js')
const cl = require('./cards-level.js')
const sr = require('./still-render.js')
const api = createViewerDom({ ...sh, ...dm, ...ms, ...pc, ...cs, ...cl, ...sr })
module.exports = { ...api, createViewerDom }
