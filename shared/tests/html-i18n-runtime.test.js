import { afterEach, describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import { generatePrintHTML, generateRevealHTML, presentInWindow } from '../src/htmlGenerator.js'
import translations from '../src/translations.js'
import guards from '../src/reveal-runtime-guards.js'

const { setTranslation } = translations
const { ADDRESS_GUARD_SCRIPT, HTML_EMBED_DECK_SCRIPT } = guards

const documents = []
afterEach(() => {
  for (const dom of documents.splice(0)) dom.window.close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function openDocument(html, options) {
  const dom = new JSDOM(html, options)
  documents.push(dom)
  return dom.window.document
}

function buildMultilingualDeck() {
  let deck = {
    id: 'i18n-deck',
    title: 'Source Title',
    lang: 'en',
    languages: ['vi', 'ar'],
    sequenceSections: ['Intro'],
    slides: [
      {
        id: 's1',
        section: 'Overview',
        notes: 'English presenter notes',
        elements: [
          {
            id: 't1',
            type: 'text',
            x: 40,
            y: 50,
            width: 300,
            height: 80,
            content: '<p>Hello world</p>',
          },
          {
            id: 'md1',
            type: 'markdown',
            x: 40,
            y: 150,
            width: 300,
            height: 80,
            content: 'Markdown text',
          },
        ],
        children: [
          {
            id: 'c1',
            notes: 'Child English notes',
            elements: [
              {
                id: 'ct1',
                type: 'text',
                x: 20,
                y: 20,
                width: 200,
                height: 60,
                content: '<p>Child</p>',
              },
            ],
          },
        ],
      },
    ],
  }
  deck = setTranslation(deck, 'vi', { scope: 'deck', path: ['title'] }, 'Tieu de')
  deck = setTranslation(
    deck,
    'vi',
    { scope: 'slide', slideId: 's1', path: ['notes'] },
    'Ghi chu VI'
  )
  deck = setTranslation(
    deck,
    'vi',
    { scope: 'element', slideId: 's1', elementId: 't1', path: ['content'] },
    '<p>Xin chao</p>'
  )
  deck = setTranslation(
    deck,
    'vi',
    { scope: 'element', slideId: 'c1', elementId: 'ct1', path: ['content'] },
    '<p>Con</p>'
  )
  deck = setTranslation(deck, 'ar', { scope: 'deck', path: ['title'] }, 'عنوان عربي')
  deck = setTranslation(
    deck,
    'ar',
    { scope: 'element', slideId: 's1', elementId: 't1', path: ['content'] },
    '<p>مرحبا</p>'
  )
  return deck
}

describe('htmlGenerator i18n, RTL scoping, and runtime guards', () => {
  it('localizes deck content, honors keepSourceNotes, and sets canonical html lang', () => {
    const deck = buildMultilingualDeck()
    const localized = generateRevealHTML(deck, { lang: 'vi' })
    const doc = openDocument(localized)
    expect(doc.documentElement.getAttribute('lang')).toBe('vi')
    expect(doc.querySelector('title').textContent).toBe('Tieu de')
    expect(localized).toContain('Xin chao')
    expect(localized).toContain('<p>Con</p>')
    expect(localized).toContain('<aside class="notes">Ghi chu VI</aside>')

    const keptNotes = generateRevealHTML(deck, { lang: 'vi', keepSourceNotes: true })
    expect(keptNotes).toContain('Xin chao')
    expect(keptNotes).toContain('<aside class="notes">English presenter notes</aside>')

    const printLocalized = generatePrintHTML(deck, {
      lang: 'vi',
      autoPrint: false,
      includePrintBar: false,
    })
    expect(openDocument(printLocalized).documentElement.getAttribute('lang')).toBe('vi')
    expect(printLocalized).toContain('Xin chao')
  })

  it('scopes RTL CSS only to text/content containers without setting dir="rtl" on html', () => {
    const deck = buildMultilingualDeck()
    const rtlHtml = generateRevealHTML(deck, { lang: 'ar' })
    const doc = openDocument(rtlHtml)
    expect(doc.documentElement.getAttribute('lang')).toBe('ar')
    expect(doc.documentElement.hasAttribute('dir')).toBe(false)
    expect(rtlHtml).toContain('direction: rtl; text-align: right;')
    expect(rtlHtml).toContain('.reveal .slides section [data-ns-text-content]')
    expect(rtlHtml).not.toMatch(/html\s*\{[^}]*direction:\s*rtl/)
    expect(rtlHtml).not.toMatch(/\.reveal\s*\{[^}]*direction:\s*rtl/)
    const mdFrame = [...doc.querySelectorAll('iframe')].find((f) =>
      f.hasAttribute('data-ns-generated-frame')
    )
    expect(mdFrame.getAttribute('srcdoc')).toContain('direction:rtl;text-align:right;')

    const ltrHtml = generateRevealHTML(deck, { lang: 'en' })
    expect(openDocument(ltrHtml).documentElement.getAttribute('lang')).toBe('en')
    expect(ltrHtml).not.toContain('direction: rtl; text-align: right;')

    const printRtl = generatePrintHTML(deck, {
      lang: 'ar',
      autoPrint: false,
      includePrintBar: false,
    })
    const printDoc = openDocument(printRtl)
    expect(printDoc.documentElement.getAttribute('lang')).toBe('ar')
    expect(printDoc.documentElement.hasAttribute('dir')).toBe(false)
    expect(printRtl).toContain('.slide-page [data-ns-text-content]')
  })

  it('renders language switcher only when non-portable and deck has alternate languages', () => {
    const deck = buildMultilingualDeck()
    const liveDoc = openDocument(generateRevealHTML(deck, { lang: 'vi' }))
    expect(liveDoc.getElementById('ns-lang-switcher')).not.toBeNull()
    expect(
      [...liveDoc.querySelectorAll('#ns-lang-menu [data-lang]')].map((b) =>
        b.getAttribute('data-lang')
      )
    ).toEqual(['en', 'vi', 'ar'])
    expect(
      liveDoc.querySelector('#ns-lang-menu [data-lang="vi"]').getAttribute('aria-current')
    ).toBe('true')

    expect(
      openDocument(generateRevealHTML(deck, { lang: 'vi', portable: true })).getElementById(
        'ns-lang-switcher'
      )
    ).toBeNull()
    expect(
      openDocument(generateRevealHTML({ title: 'Single', slides: [] })).getElementById(
        'ns-lang-switcher'
      )
    ).toBeNull()

    const bilingualDeck = {
      id: 'bi',
      title: 'Bi',
      lang: 'en',
      languages: ['vi'],
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: 't1',
              type: 'text',
              x: 0,
              y: 0,
              width: 200,
              height: 60,
              content: '<p>Hello</p>',
              i18n: { vi: { content: { t: '<p>Xin chao</p>', s: '00000000' } } },
            },
          ],
        },
      ],
    }
    const bilingualDoc = openDocument(generateRevealHTML(bilingualDeck, { lang: 'vi' }))
    expect(
      [...bilingualDoc.querySelectorAll('#ns-lang-menu [data-lang]')].map((b) =>
        b.getAttribute('data-lang')
      )
    ).toEqual(['en', 'vi'])

    const noSwitcherHtml = generateRevealHTML(deck, { lang: 'vi', includeLanguageSwitcher: false })
    const noSwitcherDoc = openDocument(noSwitcherHtml)
    expect(noSwitcherDoc.getElementById('ns-lang-switcher')).toBeNull()
    expect(noSwitcherDoc.documentElement.getAttribute('lang')).toBe('vi')
    expect(noSwitcherHtml).toContain('Xin chao')
  })

  it('emits runtime guards, marks inline scripts data-navslides-runtime="local", and gates embed deck script', () => {
    const noHtmlOut = generateRevealHTML(
      { id: 'no-html', title: 'Plain', slides: [{ id: 's1', elements: [] }] },
      { portable: true }
    )
    const noHtmlDoc = openDocument(noHtmlOut)
    for (const script of noHtmlDoc.querySelectorAll('script:not([src])')) {
      if (script.type === 'application/json') continue
      expect(script.getAttribute('data-navslides-runtime')).toBe('local')
    }
    expect(noHtmlOut).toContain(ADDRESS_GUARD_SCRIPT)
    expect(noHtmlOut).toContain("id: 'navslides-scroll-view'")
    expect(noHtmlOut).not.toContain(HTML_EMBED_DECK_SCRIPT)
    expect(noHtmlOut).not.toMatch(/https?:\/\//i)

    // Verify emitted ADDRESS_GUARD_SCRIPT safely traps history errors before Reveal initializes
    const guardDom = new JSDOM('<!doctype html><html><body></body></html>', {
      runScripts: 'outside-only',
    })
    documents.push(guardDom)
    guardDom.window.history.replaceState = () => {
      throw new Error('SecurityError')
    }
    const guardScript = [
      ...noHtmlDoc.querySelectorAll('script[data-navslides-runtime="local"]'),
    ].find((s) => s.textContent.includes('replaceState'))
    guardDom.window.eval(guardScript.textContent)
    expect(() => guardDom.window.history.replaceState({}, '', '#/1')).not.toThrow()

    const withHtmlOut = generateRevealHTML(
      {
        id: 'with-html',
        title: 'Embed',
        slides: [
          {
            id: 's1',
            elements: [
              {
                id: 'h1',
                type: 'html',
                x: 0,
                y: 0,
                width: 300,
                height: 200,
                content: '<p>Hi</p>',
                htmlDependencies: {
                  network: false,
                  offlineCapable: true,
                  resources: [],
                  dynamicResources: [],
                },
              },
            ],
          },
        ],
      },
      { portable: true }
    )
    expect(withHtmlOut).toContain(HTML_EMBED_DECK_SCRIPT)
    expect(withHtmlOut).toContain('data-html-embed="h1"')
    expect(withHtmlOut).not.toMatch(/https?:\/\//i)
  })

  it('forwards lang and reads ?lang= in presentInWindow without breaking startAt', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open, location: { search: '?lang=fr' } })
    presentInWindow({ id: 'deck-1', slides: [{}] }, { startAt: { h: 1, v: 2 }, lang: 'vi' })
    expect(open).toHaveBeenLastCalledWith(
      '/api/presentations/deck-1/present?lang=vi#/1/2',
      '_blank'
    )
    presentInWindow({ id: 'deck-1', slides: [{}] }, { startAt: { h: 0, v: 1 } })
    expect(open).toHaveBeenLastCalledWith(
      '/api/presentations/deck-1/present?lang=fr#/0/1',
      '_blank'
    )
    presentInWindow({ id: 'deck-1', slides: [{}] }, { lang: null })
    expect(open).toHaveBeenLastCalledWith('/api/presentations/deck-1/present', '_blank')

    vi.useFakeTimers()
    const created = []
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = vi.fn((blob) => {
          created.push(blob)
          return 'blob:http://localhost/i18n'
        })
        static revokeObjectURL = vi.fn()
      }
    )
    const deck = buildMultilingualDeck()
    delete deck.id
    presentInWindow(deck, { startAt: { h: 0, v: 0 }, lang: 'vi' })
    expect(open).toHaveBeenLastCalledWith('blob:http://localhost/i18n#/0/0', '_blank')
    expect(created[0]).toBeInstanceOf(Blob)
  })

  it('clamps unconfigured lang tags to base lang on decks without deck.lang', () => {
    let deckWithoutLang = {
      id: 'no-lang',
      title: 'No Lang Title',
      languages: ['vi', 'pt_br'],
      slides: [
        {
          id: 's1',
          elements: [
            { id: 't1', type: 'text', x: 0, y: 0, width: 200, height: 60, content: '<p>Base</p>' },
          ],
        },
      ],
    }
    deckWithoutLang = setTranslation(
      deckWithoutLang,
      'vi',
      { scope: 'element', slideId: 's1', elementId: 't1', path: ['content'] },
      '<p>Tieng Viet</p>'
    )
    deckWithoutLang = setTranslation(
      deckWithoutLang,
      'pt-BR',
      { scope: 'element', slideId: 's1', elementId: 't1', path: ['content'] },
      '<p>Portugues</p>'
    )

    const badHtml = generateRevealHTML(deckWithoutLang, { lang: 'xx-abc' })
    const badDoc = openDocument(badHtml)
    expect(badDoc.documentElement.getAttribute('lang')).toBe('en')
    expect(badHtml).not.toContain('xx-abc')
    expect(
      badDoc.querySelector('#ns-lang-menu [data-lang="en"]').getAttribute('aria-current')
    ).toBe('true')

    const unconfiguredRtlHtml = generateRevealHTML(deckWithoutLang, { lang: 'ar' })
    expect(openDocument(unconfiguredRtlHtml).documentElement.getAttribute('lang')).toBe('en')
    expect(unconfiguredRtlHtml).not.toContain('direction: rtl; text-align: right;')

    const printHtml = generatePrintHTML(deckWithoutLang, {
      lang: 'xx-abc',
      autoPrint: false,
      includePrintBar: false,
    })
    expect(openDocument(printHtml).documentElement.getAttribute('lang')).toBe('en')
    expect(printHtml).not.toContain('xx-abc')

    const viHtml = generateRevealHTML(deckWithoutLang, { lang: 'VI' })
    expect(openDocument(viHtml).documentElement.getAttribute('lang')).toBe('vi')
    expect(viHtml).toContain('Tieng Viet')

    const ptHtml = generateRevealHTML(deckWithoutLang, { lang: 'pt_br' })
    expect(openDocument(ptHtml).documentElement.getAttribute('lang')).toBe('pt-BR')
    expect(ptHtml).toContain('Portugues')

    const explicitDeck = { ...deckWithoutLang, lang: 'pt_br', languages: ['vi'] }
    const explicitHtml = generateRevealHTML(explicitDeck, { lang: 'xx-abc' })
    expect(openDocument(explicitHtml).documentElement.getAttribute('lang')).toBe('pt-BR')
    expect(explicitHtml).not.toContain('xx-abc')
  })
})
