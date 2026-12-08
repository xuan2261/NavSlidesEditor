import { describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import guards from './reveal-runtime-guards.js'

const {
  ADDRESS_GUARD_SCRIPT,
  SCROLL_VIEW_FIX_PLUGIN,
  HTML_EMBED_DECK_SCRIPT,
  injectEmbedRuntime,
  buildLanguageSwitcherHtml,
} = guards

describe('reveal-runtime-guards: offline & address guard', () => {
  it('contains zero external CDN URLs', () => {
    const injected = injectEmbedRuntime('<html><head></head><body></body></html>', { lang: 'en' })
    const switcher = buildLanguageSwitcherHtml({ lang: 'en', languages: ['vi', 'ja'] }, 'en')
    for (const chunk of [
      ADDRESS_GUARD_SCRIPT,
      SCROLL_VIEW_FIX_PLUGIN,
      HTML_EMBED_DECK_SCRIPT,
      injected,
      switcher,
    ]) {
      expect(chunk).not.toMatch(/https?:\/\//i)
    }
  })

  it('wraps history.replaceState and pushState safely when denied', () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
      runScripts: 'dangerously',
    })
    const { window } = dom
    window.history.replaceState = () => {
      throw new Error('SecurityError')
    }
    window.history.pushState = () => {
      throw new Error('SecurityError')
    }
    window.eval(ADDRESS_GUARD_SCRIPT)
    expect(() => window.history.replaceState({}, '', '#/0')).not.toThrow()
    expect(() => window.history.pushState({}, '', '#/1')).not.toThrow()
    // Idempotent re-application
    window.eval(ADDRESS_GUARD_SCRIPT)
    expect(() => window.history.replaceState({}, '', '#/2')).not.toThrow()
  })
})

describe('reveal-runtime-guards: SCROLL_VIEW_FIX_PLUGIN', () => {
  it('stubs sessionStorage methods when denied, fixes scrollToSlide, preserves hash, and clamps ranges', () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
      url: 'https://example.local/present#/2',
      runScripts: 'dangerously',
    })
    const { window } = dom
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError')
      },
    })

    const plugin = window.eval(SCROLL_VIEW_FIX_PLUGIN)
    expect(plugin.id).toBe('navslides-scroll-view')

    const slideA = { id: 'a' }
    const slideB = { id: 'b' }
    const viewportElement = { scrollTop: 0, scrollHeight: 2000, offsetHeight: 500 }
    const readUrlHashes = []
    const view = {
      active: true,
      viewportElement,
      activatedCallbacks: [],
      slideTriggers: [
        { range: [0, 0.5], page: { scrollTriggers: [{ range: [0, 0.5] }] } },
        { range: [0.5, 0.99999], page: { scrollTriggers: [{ range: [0.5, 0.99998] }] } },
      ],
      getScrollTriggerBySlide: (slide) =>
        slide === slideB ? { range: [0.5, 1] } : { range: [0, 0.5] },
      storeScrollPosition: vi.fn(() => {
        throw new Error('should be stubbed')
      }),
      restoreScrollPosition: vi.fn(() => {
        throw new Error('should be stubbed')
      }),
      setTriggerRanges() {
        this.slideTriggers[1].range[1] = 0.99999
        this.slideTriggers[1].page.scrollTriggers[0].range[1] = 0.99997
      },
    }
    const location = {
      readURL: vi.fn(() => {
        readUrlHashes.push(window.location.hash)
      }),
    }

    plugin.init({ scroll: view, location })

    // Session storage stubbed
    expect(() => view.storeScrollPosition()).not.toThrow()
    expect(() => view.restoreScrollPosition()).not.toThrow()

    // scrollToSlide uses full scrollHeight
    view.scrollToSlide(slideB)
    expect(viewportElement.scrollTop).toBe(1000)

    // Queues when inactive
    view.active = false
    view.scrollToSlide(slideA)
    expect(view.activatedCallbacks).toHaveLength(1)

    // Preserves initial hash on first readURL when view.active, not on later calls
    view.active = true
    window.location.hash = ''
    location.readURL()
    expect(readUrlHashes[0]).toBe('#/2')
    window.location.hash = '#/4'
    location.readURL()
    expect(readUrlHashes[1]).toBe('#/4')

    // Clamps final trigger range[1] = 1 and inner scrollTriggers last range[1] = 1
    view.setTriggerRanges()
    expect(view.slideTriggers[1].range[1]).toBe(1)
    expect(view.slideTriggers[1].page.scrollTriggers[0].range[1]).toBe(1)
  })
})

describe('reveal-runtime-guards: injectEmbedRuntime', () => {
  it('injects at head/html/doctype/start, sets valid lang if unset, and escapes </script', () => {
    const withHead = injectEmbedRuntime(
      '<!doctype html><html><head><title>X</title></head><body></body></html>',
      {
        lang: 'vi',
      }
    )
    expect(withHead).toMatch(/<head><script[^>]*>[\s\S]*<\/script><title>X<\/title>/)
    expect(withHead).not.toMatch(/<\/script><title>X<\/title>[\s\S]*<\/script>/)

    const withHtmlOnly = injectEmbedRuntime('<html><body>Hi</body></html>', { lang: 'pt_br' })
    expect(withHtmlOnly).toMatch(/^<html><script/)

    const withFragment = injectEmbedRuntime('<div>Hi</div>', { lang: 'bad lang!' })
    expect(withFragment).toMatch(/^<script/)

    const domExisting = new JSDOM(
      injectEmbedRuntime('<html lang="ja"><head></head><body></body></html>', { lang: 'vi' }),
      { runScripts: 'dangerously' }
    )
    expect(domExisting.window.document.documentElement.getAttribute('lang')).toBe('ja')

    const domSet = new JSDOM(withHtmlOnly, { runScripts: 'dangerously' })
    expect(domSet.window.document.documentElement.getAttribute('lang')).toBe('pt-BR')
  })

  it('installs frozen navslides/parallax APIs, emits hello, handles state & 0x0 reload once', () => {
    const html = injectEmbedRuntime('<!doctype html><html><head></head><body></body></html>', {
      steps: 3,
      inDeck: true,
      lang: 'en',
    })
    const parentPosts = []
    const dom = new JSDOM(html, {
      runScripts: 'dangerously',
      beforeParse(win) {
        Object.defineProperty(win, 'parent', {
          configurable: true,
          value: { postMessage: (msg) => parentPosts.push(msg) },
        })
      },
    })
    const { window } = dom
    expect(Object.isFrozen(window.navslides)).toBe(true)
    expect(window.parallax).toBe(window.navslides)
    expect(window.navslides.steps).toBe(3)
    expect(window.navslides.shown).toBe(false)
    expect(window.navslides.step).toBe(0)
    expect(parentPosts).toContainEqual({ source: 'navslides-embed', type: 'hello' })

    const seenShow = []
    const seenStep = []
    window.navslides.onShow((v) => seenShow.push(v))
    window.navslides.onStep((s, total) => seenStep.push([s, total]))
    window.navslides.reportProblem('WebGL missing')
    expect(parentPosts).toContainEqual({
      source: 'navslides-embed',
      type: 'embed-problem',
      message: 'WebGL missing',
    })

    window.dispatchEvent(
      new window.MessageEvent('message', {
        data: { source: 'parallax-deck', type: 'embed-state', shown: true, step: 2 },
      })
    )
    expect(window.navslides.shown).toBe(true)
    expect(window.navslides.step).toBe(2)
    expect(seenShow).toEqual([true])
    expect(seenStep).toEqual([[2, 3]])

    // Verify 0x0 -> positive dimension reload-once using the emitted runtime script
    const scriptText = dom.window.document.querySelector(
      'script[data-navslides-embed-runtime]'
    ).textContent
    const listeners = {}
    let reloads = 0
    const mockWin = {
      innerWidth: 0,
      innerHeight: 0,
      location: {
        reload: () => {
          reloads += 1
        },
      },
      parent: { postMessage: () => {} },
      addEventListener: (type, fn) => {
        listeners[type] = listeners[type] || []
        listeners[type].push(fn)
      },
      removeEventListener: (type, fn) => {
        listeners[type] = (listeners[type] || []).filter((f) => f !== fn)
      },
    }
    new Function('window', 'document', scriptText)(mockWin, dom.window.document)
    listeners.resize.slice().forEach((fn) => fn())
    expect(reloads).toBe(0)
    mockWin.innerWidth = 640
    mockWin.innerHeight = 360
    listeners.resize.slice().forEach((fn) => fn())
    listeners.resize.slice().forEach((fn) => fn())
    expect(reloads).toBe(1)
  })
})

describe('reveal-runtime-guards: HTML_EMBED_DECK_SCRIPT & language switcher', () => {
  it('syncs embed-state from visible fragments, Reveal events, iframe load, and hello', () => {
    const dom = new JSDOM(
      `<!doctype html><html><body><div class="reveal"><div class="slides">
        <section id="s1" class="present">
          <iframe id="f1" data-html-embed="el-1"></iframe>
          <span class="fragment visible" data-html-step="el-1" data-html-step-at="1"></span>
          <span class="fragment visible" data-html-step="el-1" data-html-step-at="3"></span>
          <span class="fragment" data-html-step="el-1" data-html-step-at="5"></span>
        </section>
        <section id="s2">
          <iframe id="f2" data-html-embed="el-2"></iframe>
        </section>
      </div></div></body></html>`,
      { runScripts: 'dangerously' }
    )
    const { window } = dom
    const listeners = {}
    const s1 = window.document.getElementById('s1')
    window.Reveal = {
      on: (evt, fn) => {
        listeners[evt] = listeners[evt] || []
        listeners[evt].push(fn)
      },
      getCurrentSlide: () => s1,
      isScrollView: () => false,
    }
    const f1 = window.document.getElementById('f1')
    const f2 = window.document.getElementById('f2')
    const sent1 = []
    const sent2 = []
    const cw1 = { postMessage: (d) => sent1.push(d) }
    const cw2 = { postMessage: (d) => sent2.push(d) }
    Object.defineProperty(f1, 'contentWindow', { value: cw1 })
    Object.defineProperty(f2, 'contentWindow', { value: cw2 })

    window.eval(HTML_EMBED_DECK_SCRIPT)
    listeners.ready.forEach((fn) => fn())
    expect(sent1.at(-1)).toEqual({
      source: 'navslides-deck',
      type: 'embed-state',
      shown: true,
      step: 3,
    })
    expect(sent2.at(-1)).toEqual({
      source: 'navslides-deck',
      type: 'embed-state',
      shown: false,
      step: 0,
    })

    // hello message triggers targeted sync
    window.dispatchEvent(
      new window.MessageEvent('message', {
        source: cw1,
        data: { source: 'navslides-embed', type: 'hello' },
      })
    )
    expect(sent1).toHaveLength(2)

    // iframe load event triggers sync
    f2.dispatchEvent(new window.Event('load'))
    expect(sent2).toHaveLength(2)
  })

  it('renders accessible language switcher and handles portable/empty/Escape/navigation', () => {
    expect(buildLanguageSwitcherHtml({ lang: 'en', languages: [] }, 'en')).toBe('')
    expect(buildLanguageSwitcherHtml({ lang: 'en', languages: ['en'] }, 'en')).toBe('')
    expect(
      buildLanguageSwitcherHtml({ lang: 'en', languages: ['vi'] }, 'en', { portable: true })
    ).toBe('')

    const html = buildLanguageSwitcherHtml(
      { lang: 'en', languages: ['vi', 'fr', '<script>alert(1)</script>'] },
      'vi'
    )
    expect(html).toContain('prefers-reduced-motion')
    expect(html).not.toContain('<script>alert(1)</script>')

    const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
      url: 'https://example.local/share/1?scroll=true#/3/1',
      runScripts: 'dangerously',
    })
    const { document } = dom.window
    const trigger = document.getElementById('ns-lang-trigger')
    const menu = document.getElementById('ns-lang-menu')
    const items = menu.querySelectorAll('[role="menuitem"]')
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(menu.getAttribute('role')).toBe('menu')
    expect(items).toHaveLength(3)

    // Keyboard navigation: ArrowDown, ArrowUp, Home, End, Tab, Escape
    trigger.click()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(menu.hasAttribute('hidden')).toBe(false)
    items[0].focus()
    menu.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(items[1])
    menu.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    expect(document.activeElement).toBe(items[2])
    menu.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(document.activeElement).toBe(items[0])
    menu.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(menu.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(trigger)

    // Verify clicking a language item navigates to ?lang=<code> preserving hash and params
    const navDom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
      url: 'https://example.local/share/1?scroll=true#/3/1',
    })
    const navDoc = navDom.window.document
    const navUrls = []
    const scriptText = navDoc.querySelector('#ns-lang-switcher script').textContent
    const winProxy = new Proxy(navDom.window, {
      get(target, prop) {
        if (prop === 'location') {
          return {
            href: 'https://example.local/share/1?scroll=true#/3/1',
            assign: (u) => navUrls.push(u),
          }
        }
        const val = Reflect.get(target, prop)
        return typeof val === 'function' ? val.bind(target) : val
      },
    })
    new Function('window', 'document', 'URL', scriptText)(winProxy, navDoc, globalThis.URL)
    navDoc.getElementById('ns-lang-trigger').click()
    navDoc.querySelectorAll('#ns-lang-menu [role="menuitem"]')[2].click()
    expect(navUrls).toEqual(['https://example.local/share/1?scroll=true&lang=fr#/3/1'])
  })

  it('deduplicates default en in switcher when deck.lang is omitted or invalid', () => {
    expect(buildLanguageSwitcherHtml({ languages: ['en'] }, 'en')).toBe('')
    expect(buildLanguageSwitcherHtml({ lang: 'bad!', languages: ['EN'] }, 'en')).toBe('')

    const html = buildLanguageSwitcherHtml({ languages: ['en', 'vi'] }, 'en')
    const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`)
    const { document } = dom.window
    expect(document.querySelectorAll('#ns-lang-menu [data-lang="en"]')).toHaveLength(1)
    expect(document.querySelectorAll('#ns-lang-menu [data-lang="vi"]')).toHaveLength(1)
    expect(
      document.querySelector('#ns-lang-menu [data-lang="en"]')?.getAttribute('aria-current')
    ).toBe('true')
  })
})
