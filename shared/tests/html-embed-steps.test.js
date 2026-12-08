import { afterEach, describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import { clampStepStart, htmlEmbedSteps, htmlEmbedStepMarkers } from '../src/html-embed-steps.js'
import { generatePrintHTML, generateRevealHTML } from '../src/htmlGenerator.js'
import { HTML_EMBED_DECK_SCRIPT } from '../src/reveal-runtime-guards.js'

const openDoms = []
const mount = (html, opts) => {
  const dom = new JSDOM(html, opts)
  openDoms.push(dom)
  return dom
}
afterEach(() => {
  for (const dom of openDoms.splice(0)) dom.window.close()
})

const DEPS = { network: false, offlineCapable: true, resources: [], dynamicResources: [] }
const STEP_HTML =
  '<div id="out">0</div><script>window.__seen=[];if(window.navslides){' +
  'window.navslides.onStep(function(s){window.__seen.push(s);' +
  'document.getElementById("out").textContent=String(s);});}</script>'
const BAD_IDS = [0, false, true, {}, [], NaN, Infinity, '   ', ' \t\n ']
const BOX = { type: 'html', x: 40, y: 40, width: 480, height: 280, content: STEP_HTML }
const mkEmbed = (id, steps, extra = {}) => ({ ...BOX, id, steps, htmlDependencies: DEPS, ...extra })
const qSec = (doc, id) => doc.querySelector(`section[data-ns-effective-slide-id="${id}"]`)
const markerPairs = (sec, id) =>
  [...sec.querySelectorAll(`.fragment[data-html-step="${id}"]`)].map(
    (n) => `${n.getAttribute('data-fragment-index')}:${n.getAttribute('data-html-step-at')}`
  )
const stepTags = (el) => htmlEmbedSteps(el).map((p) => p.join(':'))
const postMsg = (win, data, source) =>
  win.dispatchEvent(new win.MessageEvent('message', { data, source }))
const mockReveal = (win, getSlide) => {
  const on = {}
  win.Reveal = {
    on: (e, fn) => (on[e] = [...(on[e] || []), fn]),
    getCurrentSlide: getSlide,
    isScrollView: () => false,
  }
  return (e) => (on[e] || []).forEach((fn) => fn())
}

describe('html-embed-steps helpers', () => {
  it('clamps stepStart to integers 1..1000 and handles invalid inputs', () => {
    for (const bad of [undefined, null, '', false, 0, -4, NaN, Infinity])
      expect(clampStepStart(bad)).toBe(1)
    expect([clampStepStart(3.9), clampStepStart('7'), clampStepStart(1500)]).toEqual([3, 7, 1000])
  })

  it('computes step pairs supporting >50 steps, fallback fields, and <=1000 cap', () => {
    const s = (extra) => stepTags({ id: 'a', type: 'html', ...extra })
    expect(htmlEmbedSteps({ id: 'a', type: 'html', steps: 1 })).toEqual([[1, 1]])
    expect(s({ steps: 3 })).toEqual(['1:1', '2:2', '3:3'])
    expect(s({ htmlSteps: 2, stepStart: 4 })).toEqual(['4:1', '5:2'])
    expect(s({ htmlConfig: { steps: 65 } })).toHaveLength(65)
    expect(s({ steps: 5, stepStart: 999 })).toEqual(['999:1', '1000:2'])
  })

  it('skips hidden/mermaid/non-html/empty elements and escapes XSS across multiple embeds', () => {
    const ignored = [
      null,
      mkEmbed('h', 3, { hidden: true }),
      mkEmbed('m', 3, { embedKind: 'mermaid' }),
      { id: 't', type: 'text', steps: 3 },
      mkEmbed('', 3),
      { type: 'html', steps: 3 },
      mkEmbed('z', 0),
    ]
    expect(htmlEmbedStepMarkers({ elements: ignored })).toBe('')
    const markers = htmlEmbedStepMarkers({
      elements: [mkEmbed('e-"1"<x>', 1, { stepStart: 2 }), mkEmbed('e-2', 2)],
    })
    expect(markers).toContain(
      'data-fragment-index="2" data-html-step="e-&quot;1&quot;&lt;x&gt;" data-html-step-at="1"'
    )
    expect(markers).toContain('data-fragment-index="1" data-html-step="e-2" data-html-step-at="1"')
    expect(markers).toContain('data-fragment-index="2" data-html-step="e-2" data-html-step-at="2"')
  })

  it('rejects falsy/malformed/whitespace IDs and accepts string "0" and numeric 42', () => {
    for (const id of BAD_IDS) {
      expect(htmlEmbedSteps({ id, type: 'html', steps: 2 })).toEqual([])
      expect(htmlEmbedStepMarkers({ elements: [mkEmbed(id, 2)] })).toBe('')
    }
    for (const id of ['0', 42]) {
      expect(stepTags({ id, type: 'html', steps: 2 })).toEqual(['1:1', '2:2'])
      const markers = htmlEmbedStepMarkers({ elements: [mkEmbed(id, 2)] })
      expect(markers).toContain(`data-html-step="${id}" data-html-step-at="1"`)
      expect(markers).toContain(`data-html-step="${id}" data-html-step-at="2"`)
    }
  })
})

describe('htmlGenerator stepped html embed integration', () => {
  it('wires parent/child markers, drives window.navslides.onStep in JSDOM, and prints cleanly', () => {
    const deck = {
      title: 'Stepped Embeds',
      theme: 'black',
      slides: [
        {
          id: 'parent-slide',
          elements: [mkEmbed('embed-parent', 3, { stepStart: 2 })],
          children: [{ id: 'child-slide', elements: [mkEmbed('embed-child', 2)] }],
        },
        { id: 'plain-slide', elements: [{ id: 'txt', type: 'text', content: 'Hi' }] },
      ],
    }

    const html = generateRevealHTML(deck)
    expect(html).toContain(HTML_EMBED_DECK_SCRIPT)
    const { window: hostWin } = mount(html, { runScripts: 'outside-only' })
    const hDoc = hostWin.document
    const parentSec = qSec(hDoc, 'parent-slide')
    expect(markerPairs(parentSec, 'embed-parent')).toEqual(['2:1', '3:2', '4:3'])
    expect(markerPairs(qSec(hDoc, 'child-slide'), 'embed-child')).toEqual(['1:1', '2:2'])
    expect(qSec(hDoc, 'plain-slide').querySelectorAll('[data-html-step]')).toHaveLength(0)

    const iframeEl = parentSec.querySelector('iframe[data-html-embed="embed-parent"]')
    const cDoc = mount(iframeEl.getAttribute('srcdoc')).window.document
    const childSrcdoc = cDoc.querySelector('#ns-sandbox-child').getAttribute('srcdoc')
    let iframeDom
    const childCw = { postMessage: (d) => postMsg(iframeDom.window, d) }
    const parentProxy = { postMessage: (d) => postMsg(hostWin, d, childCw) }
    Object.defineProperty(iframeEl, 'contentWindow', { value: childCw })
    iframeDom = mount(childSrcdoc, {
      runScripts: 'dangerously',
      beforeParse: (win) =>
        Object.defineProperty(win, 'parent', { configurable: true, value: parentProxy }),
    })

    const emit = mockReveal(hostWin, () => parentSec)
    hostWin.eval(HTML_EMBED_DECK_SCRIPT)
    emit('ready')
    expect([iframeDom.window.navslides.shown, iframeDom.window.navslides.step]).toEqual([true, 0])

    const nodes = [...parentSec.querySelectorAll('.fragment[data-html-step="embed-parent"]')]
    const step = (n, on) => {
      n.classList.toggle('visible', on)
      emit(on ? 'fragmentshown' : 'fragmenthidden')
    }
    nodes.forEach((n) => step(n, true))
    step(nodes[2], false)
    nodes[1].classList.remove('visible')
    step(nodes[0], false)

    expect(iframeDom.window.__seen).toEqual([1, 2, 3, 2, 0])
    expect(iframeDom.window.document.getElementById('out').textContent).toBe('0')

    const pDoc = mount(generatePrintHTML(deck)).window.document
    expect(pDoc.querySelectorAll('.slide-page')).toHaveLength(3)
    expect(pDoc.querySelectorAll('[data-html-step]')).toHaveLength(0)
    expect(pDoc.querySelectorAll('iframe[data-pdf-iframe]')).toHaveLength(2)
    expect(pDoc.querySelectorAll('iframe[data-html-embed]')).toHaveLength(0)
  })

  it('emits zero markers in generateRevealHTML for bad IDs while syncing "0" and 42 with data-html-embed', () => {
    const deck = {
      title: 'ID Sync Regression',
      slides: [
        { id: 'bad-slide', elements: BAD_IDS.map((id) => mkEmbed(id, 2)) },
        { id: 'ok-slide', elements: [mkEmbed('0', 2), mkEmbed(42, 2, { stepStart: 3 })] },
      ],
    }
    const dom = mount(generateRevealHTML(deck), { runScripts: 'outside-only' })
    const [badSec, okSec] = ['bad-slide', 'ok-slide'].map((id) => qSec(dom.window.document, id))
    expect(badSec.querySelectorAll('[data-html-step]')).toHaveLength(0)
    expect(badSec.querySelectorAll('iframe[data-html-embed=""]')).toHaveLength(5)
    expect(markerPairs(okSec, '0')).toEqual(['1:1', '2:2'])
    expect(markerPairs(okSec, '42')).toEqual(['3:1', '4:2'])

    const sent = { 0: [], 42: [], bad: [] }
    const cw = (list) => ({ postMessage: (d) => list.push(d.step) })
    const wire = (f, list) => Object.defineProperty(f, 'contentWindow', { value: cw(list) })
    for (const key of ['0', '42']) {
      const f = okSec.querySelector(`iframe[data-html-embed="${key}"]`)
      expect(f).not.toBeNull()
      wire(f, sent[key])
    }
    badSec.querySelectorAll('iframe[data-html-embed]').forEach((f) => wire(f, sent.bad))
    let current = okSec
    const emit = mockReveal(dom.window, () => current)
    dom.window.eval(HTML_EMBED_DECK_SCRIPT)
    for (const n of okSec.querySelectorAll('.fragment[data-html-step]')) {
      n.classList.add('visible')
      emit('fragmentshown')
    }
    current = badSec
    emit('slidechanged')
    expect(sent['0']).toEqual([1, 2, 2, 2, 2])
    expect(sent['42']).toEqual([0, 0, 1, 2, 2])
    expect(sent.bad.every((s) => s === 0)).toBe(true)
  })
})
