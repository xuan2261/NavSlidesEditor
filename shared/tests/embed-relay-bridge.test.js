import { afterEach, describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import * as relay from '../src/education/embed-relay-bridge.js'
import { buildSandboxFrameDocument } from '../src/education/html-sandbox-policy.js'
import { generateRevealHTML } from '../src/htmlGenerator.js'
import { HTML_EMBED_DECK_SCRIPT } from '../src/reveal-runtime-guards.js'
import { buildNeuralNetEmbed } from '../src/visual-presets/neural-net-preset.js'
import { generateOfflineHTML } from '../../client/src/utils/offlineExport.js'
import * as parser from '../../client/src/utils/portable-script-parser.js'

const DEPS = { network: false, offlineCapable: true, resources: [], dynamicResources: [] }
const STEP_HTML =
  '<div id="out">0</div><script>window.__seen=[];if(window.navslides){' +
  'window.navslides.onStep(function(s){window.__seen.push(s);' +
  'document.getElementById("out").textContent=String(s);});}</script>'
const BASE = { type: 'html', x: 0, y: 0, width: 400, height: 240, content: STEP_HTML }
const mkEl = (id, steps) => ({ ...BASE, id, steps, htmlDependencies: DEPS })
const deckOf = (el) => ({ title: 'R', theme: 'black', slides: [{ id: 's1', elements: [el] }] })
const openDoms = []
const mount = (html, opts) => {
  const dom = new JSDOM(html, opts)
  openDoms.push(dom)
  return dom
}
const origDP = globalThis.DOMParser
afterEach(() => {
  for (const dom of openDoms.splice(0)) dom.window.close()
  if (origDP === undefined) delete globalThis.DOMParser
  else globalThis.DOMParser = origDP
})
const send = (win, data, source) =>
  win.dispatchEvent(new win.MessageEvent('message', { data, source }))
const setProp = (obj, k, value) => Object.defineProperty(obj, k, { configurable: true, value })

function buildTwoLevelRig(embedEl, { mountChildFirst = false } = {}) {
  const hostWin = mount(generateRevealHTML(deckOf(embedEl)), { runScripts: 'outside-only' }).window
  const sec = hostWin.document.querySelector('section[data-ns-effective-slide-id="s1"]')
  const outerFrame = sec.querySelector(`iframe[data-html-embed="${embedEl.id}"]`)
  const hostInbox = []
  hostWin.addEventListener('message', (e) => hostInbox.push(e.data))
  let [outerWin, innerWin] = [null, null]
  const outerCw = { postMessage: (d) => outerWin && send(outerWin, d, hostProxy) }
  const hostProxy = { postMessage: (d) => send(hostWin, d, outerCw) }
  setProp(outerFrame, 'contentWindow', outerCw)
  const outerDom = mount(outerFrame.getAttribute('srcdoc'), {
    runScripts: 'dangerously',
    beforeParse: (w) => ((outerWin = w), setProp(w, 'parent', hostProxy)),
  })
  const childFrame = outerDom.window.document.getElementById('ns-sandbox-child')
  const childCw = { postMessage: (d) => innerWin && send(innerWin, d, outerProxy) }
  const outerProxy = { postMessage: (d) => send(outerWin, d, childCw) }
  setProp(childFrame, 'contentWindow', childCw)
  const mountChild = () =>
    mount(childFrame.getAttribute('srcdoc'), {
      runScripts: 'dangerously',
      beforeParse: (w) => ((innerWin = w), setProp(w, 'parent', outerProxy)),
    })
  const on = {}
  hostWin.Reveal = {
    on: (e, fn) => (on[e] = [...(on[e] || []), fn]),
    getCurrentSlide: () => sec,
    isScrollView: () => false,
  }
  const emit = (e) => (on[e] || []).forEach((fn) => fn())
  if (mountChildFirst) mountChild()
  hostWin.eval(HTML_EMBED_DECK_SCRIPT)
  return { hostInbox, sec, outerWin, childFrame, mountChild, emit, getInner: () => innerWin }
}

const mockFetch = async (url) => {
  const u = String(url)
  const t = u.endsWith('.css') ? 'text/css' : u.endsWith('.js') ? 'text/javascript' : ''
  if (!t) return new Response('', { status: 404 })
  const body = t === 'text/css' ? '.reveal{}' : 'window.Reveal={initialize(){}};'
  return new Response(body, { headers: { 'content-type': t } })
}

describe('embed-relay-bridge 2-level sandbox relay', () => {
  it('replays cached parent state on child hello/load, steps forward/backward, and relays problems', () => {
    const rig = buildTwoLevelRig(mkEl('e1', 3))
    const frags = [...rig.sec.querySelectorAll('.fragment[data-html-step="e1"]')]
    const vis = (idxs, on) => idxs.forEach((i) => frags[i].classList.toggle('visible', on))
    vis([0, 1], true)
    rig.emit('ready')
    const inner = rig.mountChild().window
    expect([inner.navslides.shown, inner.navslides.step]).toEqual([true, 2])
    vis([2], true)
    rig.emit('fragmentshown')
    vis([2], false)
    rig.emit('fragmenthidden')
    vis([1, 0], false)
    rig.emit('fragmenthidden')
    expect(inner.__seen).toEqual([2, 3, 2, 0])
    rig.childFrame.dispatchEvent(new rig.outerWin.Event('load'))
    expect(inner.navslides.step).toBe(0)
    inner.navslides.reportProblem('x'.repeat(1200))
    const prob = rig.hostInbox.find((m) => m?.type === 'embed-problem')
    const exp = { source: 'navslides-embed', type: 'embed-problem', message: 'x'.repeat(1000) }
    expect(prob).toEqual(exp)
  })

  it('syncs when child posts hello before parent script runs and replays on child load without lastState', () => {
    const rig = buildTwoLevelRig(mkEl('e2', 2), { mountChildFirst: true })
    rig.sec.querySelector('.fragment[data-html-step-at="1"]').classList.add('visible')
    rig.childFrame.dispatchEvent(new rig.outerWin.Event('load'))
    expect([rig.getInner().navslides.shown, rig.getInner().navslides.step]).toEqual([true, 1])
  })

  it('enforces strict event.source, schema allowlist, own-data reads, bounded step, destroy cleanup, and plugin isolation', () => {
    const [toP, toC] = [[], []]
    const pWin = { postMessage: (d) => toP.push(d) }
    const cWin = { postMessage: (d) => toC.push(d) }
    const dom = mount('<!doctype html><iframe id="ns-sandbox-child"></iframe>')
    const doc = dom.window.document
    setProp(dom.window, 'parent', pWin)
    setProp(doc.getElementById('ns-sandbox-child'), 'contentWindow', cWin)
    const b = relay.createEmbedRelayBridge({ relayWindow: dom.window, relayDocument: doc })
    const deckMsg = { source: 'navslides-deck', type: 'embed-state', shown: true, step: 2 }
    const rejected = [
      [deckMsg, cWin],
      [deckMsg, {}],
      [{ source: 'navslides-embed', type: 'hello' }, pWin],
      [{ source: 'navslides-host', type: 'init' }, pWin],
      [{ source: 'navslides-plugin', type: 'ready' }, cWin],
      [Object.create(deckMsg), pWin],
    ]
    for (const [m, s] of rejected) send(dom.window, m, s)
    expect([toC, toP]).toEqual([[], []])

    const stepOf = (step) => {
      toC.length = 0
      send(dom.window, { source: 'parallax-deck', type: 'embed-state', shown: 1, step, x: 1 }, pWin)
      return toC[0]
    }
    const zeroState = { source: 'parallax-deck', type: 'embed-state', shown: true, step: 0 }
    expect(stepOf(-5)).toEqual(zeroState)
    expect([stepOf(1e30).step, stepOf(2147483648).step]).toEqual([1000000, 1000000])
    expect(Object.is(stepOf(-0).step, 0)).toBe(true)
    expect([true, new Date(1000), '2', ' '].map((v) => stepOf(v).step)).toEqual([0, 0, 2, 0])
    const boom = () => JSON.parse('{')
    for (const bad of [Symbol('x'), Object.create(null), { valueOf: boom }]) {
      expect(() => stepOf(bad)).not.toThrow()
      expect(toC[0].step).toBe(0)
    }
    let gettersRun = 0
    const trap = (base, key) =>
      Object.defineProperty({ ...base }, key, { get: () => (++gettersRun, boom()) })
    const traps = [
      [trap({ source: 'navslides-deck', type: 'embed-state', shown: true }, 'step'), pWin],
      [trap({ source: 'navslides-deck', type: 'embed-state', step: 1 }, 'shown'), pWin],
      [trap({ type: 'embed-state', shown: true, step: 1 }, 'source'), pWin],
      [trap({ source: 'navslides-embed', type: 'embed-problem' }, 'message'), cWin],
    ]
    for (const [m, s] of traps) expect(() => send(dom.window, m, s)).not.toThrow()
    expect(gettersRun).toBe(0)
    toC.length = 0
    b.destroy()
    send(dom.window, deckMsg, pWin)
    expect(toC).toHaveLength(0)

    const pHtml = buildSandboxFrameDocument('<p>ok</p>', DEPS, { plugin: true, embedRelay: true })
    const pDoc = mount(pHtml).window.document
    expect(pDoc.querySelector('script[data-ns-embed-relay]')).toBeNull()
    expect(pDoc.querySelector('#ns-sandbox-child').hasAttribute('data-ns-srcdoc')).toBe(true)
  })

  it('passes portable-script-parser with 0 AST references and closes generateOfflineHTML cleanly', async () => {
    const graph = { error: (_c, _b, _x, m) => new Error(m) }
    const ast = parser.parseJavaScript(relay.buildEmbedRelayScript(), false, graph, 'r', 's')
    expect(parser.finiteJavaScriptReferences(ast)).toEqual([])
    globalThis.DOMParser = mount('<!doctype html>').window.DOMParser
    const nn = buildNeuralNetEmbed({ template: 'lenet', steps: [{ build: true }] })
    const deck = deckOf({ id: 'nn1', x: 40, y: 40, ...nn })
    const opts = { baseUrl: 'http://localhost:3002/', generatedDocument: true, fetch: mockFetch }
    const offline = await generateOfflineHTML(generateRevealHTML(deck, { portable: true }), opts)
    const outer = mount(offline).window.document.querySelector('iframe[data-html-embed="nn1"]')
    const wDoc = mount(outer.getAttribute('srcdoc')).window.document
    expect(wDoc.querySelectorAll('script[data-ns-embed-relay="true"]')).toHaveLength(1)
    const childSrcdoc = wDoc.querySelector('#ns-sandbox-child').getAttribute('srcdoc')
    expect(childSrcdoc).toContain('NeuralNetRuntime')
  })
})
