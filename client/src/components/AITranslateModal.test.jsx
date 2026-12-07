import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  aiTranslate: vi.fn(),
  presentInWindow: vi.fn(),
}))

vi.mock('../utils/ai', () => ({
  aiTranslate: h.aiTranslate,
}))

vi.mock('../utils/generateHTML', () => ({
  presentInWindow: h.presentInWindow,
}))

import AITranslateModal from './AITranslateModal'
import EditorModalsSecondary from './editor-modals-secondary'
import { useUIStore } from '../stores/ui-store'

beforeEach(() => {
  h.aiTranslate.mockReset()
  h.presentInWindow.mockReset()
  useUIStore.setState({
    showAITranslate: false,
    exportHtmlHandler: null,
  })
})

afterEach(cleanup)

describe('AITranslateModal', () => {
  it('supports legacy { slides, onApplyTranslations, onClose } usage', async () => {
    h.aiTranslate.mockResolvedValueOnce({
      translations: [{ id: '0-0-content', html: '<p>Xin chào</p>' }],
    })
    const onApplyTranslations = vi.fn()
    const onClose = vi.fn()
    const slides = [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Hello</p>' }] }]

    render(
      <AITranslateModal
        slides={slides}
        onApplyTranslations={onApplyTranslations}
        onClose={onClose}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Translate Presentation' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Translate All' }))

    await waitFor(() => expect(onApplyTranslations).toHaveBeenCalledTimes(1))
    expect(onApplyTranslations).toHaveBeenCalledWith(
      {
        '0-0-content': expect.objectContaining({
          translatedHtml: '<p>Xin chào</p>',
        }),
      },
      false
    )
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders TranslationReviewModal when presentation and onUpdatePresentation are supplied, and supports legacy fallback', () => {
    const onUpdatePresentation = vi.fn()
    const onApplyTranslations = vi.fn()
    const onExportHtmlLang = vi.fn()
    const onPresentLang = vi.fn()
    const presentation = {
      id: 'deck-1',
      title: 'Deck',
      lang: 'en',
      languages: ['vi'],
      slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Hello</p>' }] }],
    }

    render(
      <AITranslateModal
        presentation={presentation}
        onUpdatePresentation={onUpdatePresentation}
        onApplyTranslations={onApplyTranslations}
        onExportHtmlLang={onExportHtmlLang}
        onPresentLang={onPresentLang}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Multilingual Translations' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Present (vi)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export HTML (vi)' }))
    expect(onPresentLang).toHaveBeenCalledWith('vi')
    expect(onExportHtmlLang).toHaveBeenCalledWith('vi')

    fireEvent.click(screen.getByLabelText('Remove Vietnamese'))
    expect(onUpdatePresentation).toHaveBeenCalledTimes(1)

    // Switch to legacy view when no target languages remain on a fresh deck
    cleanup()
    render(
      <AITranslateModal
        presentation={{ ...presentation, languages: [] }}
        onUpdatePresentation={onUpdatePresentation}
        onApplyTranslations={onApplyTranslations}
        onClose={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Legacy In-Place Translate' }))
    expect(screen.getByRole('dialog', { name: 'Translate Presentation' })).toBeTruthy()
  })
})

describe('EditorModalsSecondary translation wiring', () => {
  it('wires presentation, setPresentation, exportHtmlHandler, and presentInWindow to AITranslateModal', () => {
    const exportSpy = vi.fn()
    const setPresentation = vi.fn()
    const presentation = {
      id: 'deck-2',
      title: 'Deck 2',
      lang: 'en',
      languages: ['vi'],
      slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Hi</p>' }] }],
    }
    useUIStore.setState({ showAITranslate: true, exportHtmlHandler: exportSpy })

    render(
      <EditorModalsSecondary
        presentationId="deck-2"
        presentation={presentation}
        currentSlide={presentation.slides[0]}
        currentSlideIndex={0}
        setPresentation={setPresentation}
        onApplyTranslations={vi.fn()}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Multilingual Translations' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Present (vi)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export HTML (vi)' }))

    expect(h.presentInWindow).toHaveBeenCalledWith(presentation, { lang: 'vi' })
    expect(exportSpy).toHaveBeenCalledWith('vi')
  })
})
