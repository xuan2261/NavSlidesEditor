import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import TranslationReviewModal from './translation-review-modal'
import { EditLanguageSwitch, TranslationBanner } from './editor-language-switcher'
import {
  buildTranslationExportPack,
  formatLangLabel,
  parseTranslationReplyPack,
} from './translation-review-helpers'
import { aiTranslate } from '../utils/ai'

vi.mock('../utils/ai', () => ({ aiTranslate: vi.fn() }))

function makeDeck(overrides = {}) {
  return {
    id: 'deck-1',
    title: 'Quarterly Review',
    lang: 'en',
    languages: ['vi'],
    slides: [
      {
        id: 's1',
        notes: 'Welcome note',
        elements: [{ id: 'e1', type: 'text', content: '<p>Hello World</p>' }],
      },
    ],
    ...overrides,
  }
}

function StatefulModal({ initialDeck, ...props }) {
  const [deck, setDeck] = useState(initialDeck)
  return (
    <>
      <TranslationReviewModal
        presentation={deck}
        onUpdatePresentation={(updater) =>
          setDeck((prev) =>
            typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }
          )
        }
        onClose={vi.fn()}
        {...props}
      />
      <output data-testid="deck-json">{JSON.stringify(deck)}</output>
    </>
  )
}

const readDeck = () => JSON.parse(screen.getByTestId('deck-json').textContent)

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } })
})

afterEach(cleanup)

describe('translation-review-helpers', () => {
  it('formats BCP 47 labels and falls back to uppercase on invalid codes', () => {
    expect(formatLangLabel('vi')).toBe('Vietnamese')
    expect(formatLangLabel('invalid!')).toBe('INVALID!')
  })

  it('builds export pack filtering current segments unless includeAll is set', () => {
    const deck = makeDeck({ i18n: { vi: { title: { t: 'Đánh giá quý', s: '00000000' } } } })
    const pack = buildTranslationExportPack(deck, 'vi')
    expect(pack.lang).toBe('vi')
    expect(pack.sourceLang).toBe('en')
    expect(pack.segments).toHaveLength(3)
    expect(pack.segments[0].id).toBe(1)
  })

  it('parses fenced, array, and id-map JSON replies and rejects invalid JSON', () => {
    expect(
      parseTranslationReplyPack('```json\n{"segments":[{"id":1,"translation":"Xin chào"}]}\n```')
    ).toEqual({
      ok: true,
      items: [
        {
          id: 1,
          scope: undefined,
          slideId: undefined,
          elementId: undefined,
          pathKey: undefined,
          text: 'Xin chào',
          translation: 'Xin chào',
        },
      ],
    })
    expect(parseTranslationReplyPack('[{"id":1,"text":"Salut"}]').ok).toBe(true)
    expect(parseTranslationReplyPack('{"1":"Hola"}')).toEqual({
      ok: true,
      items: [
        {
          id: 1,
          key: '1',
          scope: undefined,
          slideId: undefined,
          elementId: undefined,
          pathKey: undefined,
          text: 'Hola',
          translation: 'Hola',
        },
      ],
    })
    expect(parseTranslationReplyPack('{bad').ok).toBe(false)
  })
})

describe('TranslationReviewModal', () => {
  it('renders accessible dialog, focusable scroll region, caption, and scoped table headers', () => {
    render(<StatefulModal initialDeck={makeDeck()} />)
    expect(screen.getByRole('dialog', { name: 'Multilingual Translations' })).toBeTruthy()
    const region = screen.getByRole('region', { name: 'Translation review table' })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.getAttribute('aria-labelledby')).toBe('translation-table-caption')
    const table = within(region).getByRole('table')
    expect(table.querySelector('thead')).toBeTruthy()
    for (const heading of ['Location', 'Source', 'Translation', 'Status']) {
      expect(within(table).getByRole('columnheader', { name: heading }).getAttribute('scope')).toBe(
        'col'
      )
    }
  })

  it('adds and removes target languages and updates share language', () => {
    render(<StatefulModal initialDeck={makeDeck({ shareLang: 'vi' })} />)
    fireEvent.change(screen.getByLabelText('Add target language'), { target: { value: 'fr' } })
    expect(readDeck().languages).toEqual(['vi', 'fr'])

    fireEvent.click(screen.getByRole('button', { name: 'Remove Vietnamese' }))
    const updated = readDeck()
    expect(updated.languages).toEqual(['fr'])
    expect(updated.shareLang).toBeUndefined()

    fireEvent.change(screen.getByLabelText('Default share language'), { target: { value: 'fr' } })
    expect(readDeck().shareLang).toBe('fr')
  })

  it('updates i18n on inline cell edit and filters rows by status', () => {
    render(<StatefulModal initialDeck={makeDeck()} />)
    fireEvent.change(screen.getByLabelText('Translation for Deck • title'), {
      target: { value: 'Báo cáo quý' },
    })
    const updated = readDeck()
    expect(updated.i18n.vi.title.t).toBe('Báo cáo quý')
    expect(updated.i18n.vi.title.d).toBeUndefined()

    fireEvent.click(screen.getByRole('button', { name: /Current \(1\)/i }))
    expect(screen.getByLabelText('Translation for Deck • title')).toBeTruthy()
    expect(screen.queryByLabelText('Translation for Slide 1 • notes')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Missing \(2\)/i }))
    expect(screen.getByLabelText('Translation for Slide 1 • notes')).toBeTruthy()
    expect(screen.queryByLabelText('Translation for Deck • title')).toBeNull()
  })

  it('supports Copy AI Prompt, Paste AI JSON reply, and action callbacks', async () => {
    const onPresentLang = vi.fn()
    const onExportHtmlLang = vi.fn()
    const onApplyLegacyTranslate = vi.fn()
    render(
      <StatefulModal
        initialDeck={makeDeck()}
        onPresentLang={onPresentLang}
        onExportHtmlLang={onExportHtmlLang}
        onApplyLegacyTranslate={onApplyLegacyTranslate}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Copy AI Prompt' }))
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1))
    const exported = JSON.parse(navigator.clipboard.writeText.mock.calls[0][0])
    expect(exported.lang).toBe('vi')
    expect(exported.segments.map((s) => s.pathKey)).toEqual(['title', 'notes', 'content'])

    fireEvent.click(screen.getByRole('button', { name: 'Paste AI JSON' }))
    fireEvent.change(screen.getByLabelText('Paste AI JSON reply'), {
      target: { value: '```json\n{"1":"Tổng quan","2":"Ghi chú","3":"Xin chào"}\n```' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply JSON' }))

    const updated = readDeck()
    expect(updated.i18n.vi.title.t).toBe('Tổng quan')
    expect(updated.i18n.vi.title.d).toBe(true)
    expect(updated.slides[0].i18n.vi.notes.t).toBe('Ghi chú')
    expect(updated.slides[0].elements[0].i18n.vi.content.t).toBe('Xin chào')

    fireEvent.click(screen.getByRole('button', { name: 'Present (vi)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export HTML (vi)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Legacy In-Place Translate' }))
    expect(onPresentLang).toHaveBeenCalledWith('vi')
    expect(onExportHtmlLang).toHaveBeenCalledWith('vi')
    expect(onApplyLegacyTranslate).toHaveBeenCalledTimes(1)
  })

  it('batch translates missing/stale segments with aiTranslate', async () => {
    aiTranslate.mockResolvedValueOnce({
      translations: [
        { id: '0', html: 'Báo cáo' },
        { id: '1', html: 'Ghi chú' },
        { id: '2', html: '<p>Xin chào</p>' },
      ],
    })
    render(<StatefulModal initialDeck={makeDeck()} />)
    fireEvent.click(screen.getByRole('button', { name: 'AI Translate Missing/Stale' }))
    await waitFor(() => expect(aiTranslate).toHaveBeenCalledTimes(1))
    expect(aiTranslate.mock.calls[0][1]).toBe('Vietnamese')
    await waitFor(() => expect(readDeck().i18n.vi.title.t).toBe('Báo cáo'))
    expect(readDeck().i18n.vi.title.d).toBe(true)
  })
})

describe('EditLanguageSwitch and TranslationBanner', () => {
  it('switches languages and manages banner visibility', () => {
    const onChangeLang = vi.fn()
    const onOpenManager = vi.fn()
    const onExit = vi.fn()

    const { rerender } = render(
      <>
        <EditLanguageSwitch
          deckLang="en"
          languages={['vi', 'fr']}
          activeLang={null}
          onChangeLang={onChangeLang}
          onOpenManager={onOpenManager}
        />
        <TranslationBanner
          activeLang={null}
          status={{ missing: 2, stale: 1 }}
          onOpenManager={onOpenManager}
          onExit={onExit}
        />
      </>
    )

    expect(screen.queryByRole('region', { name: 'Translation preview banner' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Editing language'), { target: { value: 'vi' } })
    expect(onChangeLang).toHaveBeenCalledWith('vi')
    fireEvent.click(screen.getByRole('button', { name: 'Manage...' }))
    expect(onOpenManager).toHaveBeenCalledTimes(1)

    rerender(
      <>
        <EditLanguageSwitch
          deckLang="en"
          languages={['vi', 'fr']}
          activeLang="vi"
          onChangeLang={onChangeLang}
          onOpenManager={onOpenManager}
        />
        <TranslationBanner
          activeLang="vi"
          status={{ missing: 2, stale: 1 }}
          onOpenManager={onOpenManager}
          onExit={onExit}
        />
      </>
    )
    const banner = screen.getByRole('region', { name: 'Translation preview banner' })
    expect(banner.textContent).toContain('2 missing / 1 stale')
    expect(banner.textContent).toContain('Edits stay on source until edited in review table')
    fireEvent.click(screen.getByRole('button', { name: 'Review table' }))
    expect(onOpenManager).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Back to source' }))
    expect(onExit).toHaveBeenCalledTimes(1)
  })
})
