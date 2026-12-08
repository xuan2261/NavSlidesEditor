import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import deckLangMod from './deck-lang.js'
import translationsMod from './translations.js'

const { RTL_LANGS, COMMON_LANGS, cleanLang, isRtl, matchAcceptLanguage } = deckLangMod
const {
  textHash,
  pathKey,
  deckLanguages,
  resolveTranslation,
  validateTranslationValue,
  localizeDeck,
  translationSegments,
  translationStatus,
  setTranslation,
  addLanguage,
  removeLanguage,
} = translationsMod

describe('deck-lang', () => {
  it('validates and normalizes BCP 47 language tags and avoids external CDN URLs', () => {
    const src = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), 'deck-lang.js'),
      'utf8'
    )
    expect(src).not.toMatch(/https?:\/\/fonts\.|cdn\./i)

    expect(cleanLang(' EN ')).toBe('en')
    expect(cleanLang('pt_br')).toBe('pt-BR')
    expect(cleanLang('zh_hant')).toBe('zh-Hant')
    expect(cleanLang('zh-hant-tw')).toBe('zh-Hant-TW')
    expect(cleanLang('vi')).toBe('vi')
    expect(cleanLang('es-419')).toBe('es-419')
    expect(cleanLang('')).toBeNull()
    expect(cleanLang('a')).toBeNull()
    expect(cleanLang('abcd')).toBeNull()
    expect(cleanLang('en--us')).toBeNull()
    expect(cleanLang('en-123456789')).toBeNull()
    expect(cleanLang('en-' + 'a'.repeat(35))).toBeNull()
    expect(cleanLang(null)).toBeNull()
  })

  it('identifies RTL languages and exposes sorted COMMON_LANGS', () => {
    expect(RTL_LANGS).toEqual(['ar', 'he', 'fa', 'ur'])
    expect(isRtl('ar')).toBe(true)
    expect(isRtl('ar-EG')).toBe(true)
    expect(isRtl('HE')).toBe(true)
    expect(isRtl('fa')).toBe(true)
    expect(isRtl('ur')).toBe(true)
    expect(isRtl('vi')).toBe(false)
    expect(isRtl(null)).toBe(false)

    expect([...COMMON_LANGS].sort()).toEqual(COMMON_LANGS)
    expect(COMMON_LANGS).toEqual(
      expect.arrayContaining(['en', 'vi', 'zh', 'zh-Hant', 'pt', 'pt-BR', 'ja', 'ko', 'ar', 'he'])
    )
  })

  it('matches Accept-Language header with q-values and base-language fallback', () => {
    expect(matchAcceptLanguage('vi-VN,en-US;q=0.9', ['en', 'vi'])).toBe('vi')
    expect(matchAcceptLanguage('en;q=0.5, es-419;q=0.9', ['en', 'es'])).toBe('es')
    expect(matchAcceptLanguage('vi;q=0, en-GB;q=0.8', ['vi', 'en'])).toBe('en')
    expect(matchAcceptLanguage('zh-Hant-TW', ['zh', 'zh-Hant'])).toBe('zh-Hant')
    expect(matchAcceptLanguage('fr-CA', ['EN', 'PT_br'])).toBeNull()
    expect(matchAcceptLanguage('', ['en'])).toBeNull()
  })
})

describe('translations', () => {
  const makeDeck = () => ({
    id: 'deck-1',
    title: 'Welcome Deck',
    lang: 'en',
    languages: ['vi', 'fr'],
    shareLang: 'vi',
    sequenceSections: ['Intro', { label: 'Summary' }],
    slides: [
      {
        id: 's1',
        notes: 'Original presenter note',
        speakerNotes: 'Legacy presenter note',
        section: 'Overview',
        elements: [
          {
            id: 'e1',
            type: 'text',
            x: 40,
            y: 50,
            width: 300,
            height: 100,
            content: '<p>Hello world</p>',
          },
          {
            id: 't1',
            type: 'table',
            data: [['Item', { html: '<b style="color:cyan">Total</b>' }]],
          },
        ],
        children: [
          {
            id: 's1-child',
            notes: 'Vertical child note',
            elements: [
              {
                id: 'e-child',
                type: 'text',
                x: 20,
                y: 30,
                width: 240,
                height: 90,
                content: '<p>Nested slide</p>',
              },
            ],
          },
        ],
      },
    ],
  })

  it('computes FNV-1a 8-char hex hashes, pathKeys, and filtered deckLanguages', () => {
    expect(textHash('Hello')).toMatch(/^[0-9a-f]{8}$/)
    expect(textHash('Hello')).toBe(textHash('Hello'))
    expect(textHash('Hello')).not.toBe(textHash('hello'))
    expect(pathKey(['chartData', 'labels', 0])).toBe('chartData.labels.0')
    expect(deckLanguages({ lang: 'en', languages: ['EN', 'vi', 'vi', 'pt_br', 'bad!'] })).toEqual([
      'vi',
      'pt-BR',
    ])
  })

  it('resolves direct matches, moved-item hash fallbacks (ignoring _box), and stale entries', () => {
    const hash = textHash('Launch')
    const store = {
      _box: { x: 0, s: hash, t: 'DO NOT MATCH' },
      'items.0.label': { t: 'Stale Old', s: textHash('Previous') },
      'items.1.label': { t: 'Ra mắt', s: hash },
    }
    expect(resolveTranslation(store, { path: ['items', 0, 'label'], value: 'Launch' })).toEqual({
      t: 'Ra mắt',
      s: hash,
      current: true,
    })
    expect(
      resolveTranslation(
        { 'items.0.label': { t: 'Stale Old', s: textHash('Previous') } },
        { path: ['items', 0, 'label'], value: 'Launch' }
      )
    ).toEqual({ t: 'Stale Old', s: textHash('Previous'), current: false })
    expect(
      resolveTranslation(
        { _box: { s: textHash('Other'), t: 'Ignored' } },
        { path: ['x'], value: 'Other' }
      )
    ).toBeNull()
  })

  it('validates html vs plain translation values safely', () => {
    const cleanHtml = validateTranslationValue(
      'html',
      '<p onclick="evil()">Hi</p><script>x()</script>'
    )
    expect(cleanHtml).toBe('<p>Hi</p>')
    expect(validateTranslationValue('plain', 'A\x00B\nC\tD\x7F')).toBe('AB\nC\tD')
  })

  it('sets translations immutably across deck, slides, vertical children, and elements', () => {
    const deck = makeDeck()
    const segs = translationSegments(deck, 'vi')
    expect(segs.some((s) => s.scope === 'deck' && s.pathKey === 'title')).toBe(true)
    expect(segs.some((s) => s.scope === 'deck' && s.pathKey === 'sequenceSections.1.label')).toBe(
      true
    )
    expect(segs.some((s) => s.scope === 'slide' && s.slideId === 's1-child')).toBe(true)
    expect(
      segs.some(
        (s) => s.scope === 'element' && s.slideId === 's1-child' && s.elementId === 'e-child'
      )
    ).toBe(true)

    const e1Seg = segs.find((s) => s.elementId === 'e1')
    const childSeg = segs.find((s) => s.elementId === 'e-child')
    const tableRichSeg = segs.find((s) => s.elementId === 't1' && s.pathKey === 'data.0.1')
    const noteSeg = segs.find((s) => s.slideId === 's1' && s.pathKey === 'notes')

    let d1 = setTranslation(deck, 'vi', e1Seg, '<p>Xin chào</p>', { draft: true })
    d1 = setTranslation(d1, 'vi', childSeg, '<p>Trang con</p>')
    d1 = setTranslation(d1, 'vi', tableRichSeg, 'Tổng cộng')
    d1 = setTranslation(d1, 'vi', noteSeg, 'Ghi chú tiếng Việt')

    expect(deck.slides[0].elements[0].i18n).toBeUndefined()
    expect(d1.slides[0].elements[0].i18n.vi.content.d).toBe(true)
    expect(d1.slides[0].children[0].elements[0].i18n.vi.content.d).toBeUndefined()

    const status = translationStatus(d1, 'vi')
    expect(status.draft).toBe(1)
    expect(status.current).toBe(3)
    expect(status.missing).toBe(status.total - 4)

    // Clearing translation reverts to missing
    const cleared = setTranslation(d1, 'vi', e1Seg, '')
    expect(cleared.slides[0].elements[0].i18n.vi.content).toBeUndefined()
  })

  it('localizes deck immutably including vertical children, _box overrides, keepSourceNotes, and rich cells', () => {
    let deck = makeDeck()
    for (const seg of translationSegments(deck, 'vi')) {
      if (seg.pathKey === 'title') deck = setTranslation(deck, 'vi', seg, 'Bộ slide chào mừng')
      if (seg.pathKey === 'notes' && seg.slideId === 's1')
        deck = setTranslation(deck, 'vi', seg, 'Ghi chú đã dịch')
      if (seg.pathKey === 'speakerNotes' && seg.slideId === 's1')
        deck = setTranslation(deck, 'vi', seg, 'Ghi chú cũ đã dịch')
      if (seg.pathKey === 'section') deck = setTranslation(deck, 'vi', seg, 'Tổng quan')
      if (seg.elementId === 'e1') deck = setTranslation(deck, 'vi', seg, '<p>Xin chào thế giới</p>')
      if (seg.elementId === 'e-child') deck = setTranslation(deck, 'vi', seg, '<p>Trang dọc</p>')
      if (seg.elementId === 't1' && seg.pathKey === 'data.0.1')
        deck = setTranslation(deck, 'vi', seg, 'Tổng')
    }
    deck.slides[0].elements[0].i18n.vi._box = { x: 10, y: 0, width: 420, height: Number.NaN }

    expect(localizeDeck(deck, '')).toBe(deck)
    expect(localizeDeck(deck, 'en')).toBe(deck)
    expect(localizeDeck(deck, 'ja')).toBe(deck)

    const localized = localizeDeck(deck, 'vi')
    expect(localized.lang).toBe('vi')
    expect(localized.title).toBe('Bộ slide chào mừng')
    expect(localized.slides[0].notes).toBe('Ghi chú đã dịch')
    expect(localized.slides[0].speakerNotes).toBe('Ghi chú cũ đã dịch')
    expect(localized.slides[0].section).toBe('Tổng quan')
    expect(localized.slides[0].elements[0].content).toBe('<p>Xin chào thế giới</p>')
    expect(localized.slides[0].elements[0]).toMatchObject({ x: 10, y: 0, width: 420, height: 100 })
    expect(localized.slides[0].elements[1].data[0][1]).toEqual({
      html: '<b style="color: cyan">Tổng</b>',
    })
    expect(localized.slides[0].children[0].elements[0].content).toBe('<p>Trang dọc</p>')

    const presenterDeck = localizeDeck(deck, 'vi', { keepSourceNotes: true })
    expect(presenterDeck.slides[0].notes).toBe('Original presenter note')
    expect(presenterDeck.slides[0].speakerNotes).toBe('Legacy presenter note')
    expect(presenterDeck.slides[0].section).toBe('Tổng quan')
    expect(presenterDeck.slides[0].elements[0].content).toBe('<p>Xin chào thế giới</p>')
    expect(deck.lang).toBe('en')
  })

  it('adds and removes languages immutably and unpins matching shareLang', () => {
    const deck = makeDeck()
    const withJa = addLanguage(deck, 'ja')
    expect(withJa.languages).toEqual(['vi', 'fr', 'ja'])
    expect(addLanguage(deck, 'en')).toBe(deck)
    expect(addLanguage(deck, 'VI')).toBe(deck)

    const unpinned = removeLanguage(withJa, 'VI')
    expect(unpinned.languages).toEqual(['fr', 'ja'])
    expect(unpinned.shareLang).toBeUndefined()

    const keptPin = removeLanguage(withJa, 'fr')
    expect(keptPin.languages).toEqual(['vi', 'ja'])
    expect(keptPin.shareLang).toBe('vi')
  })

  it('normalizes omitted or invalid deck.lang to en across deckLanguages, addLanguage, and localizeDeck', () => {
    expect(deckLanguages({ languages: ['EN', 'vi'] })).toEqual(['vi'])
    expect(deckLanguages({ lang: 'bad!', languages: ['en', 'vi'] })).toEqual(['vi'])

    const bareDeck = { languages: [] }
    expect(addLanguage(bareDeck, 'en')).toBe(bareDeck)
    expect(addLanguage({ lang: 'bad!', languages: [] }, 'EN').languages).toEqual([])

    const baseEnDeck = {
      title: 'Base Title',
      languages: ['en', 'vi'],
      i18n: { en: { title: { t: 'Override', s: textHash('Base Title') } } },
    }
    expect(localizeDeck(baseEnDeck, 'en')).toBe(baseEnDeck)
    expect(localizeDeck({ ...baseEnDeck, lang: 'bad!' }, 'EN').title).toBe('Base Title')
  })
})
