// @vitest-environment jsdom
import { renderToString } from 'react-dom/server'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createCanonicalQuestion,
  createDefaultGameConfig,
  validateGameConfig,
} from 'revealjs-shared'
import GameProperties from './game-properties'
import { extractDeckSingleChoiceQuestions } from '../education/duel-quiz-wizard-dialog'
import { DuelQuizRenderer } from '../canvas/element-renderers/game-renderers/duel-quiz'
import { GameElementRenderer } from '../canvas/element-renderers/game-element-renderer'
import { createGameElement } from '../../constants/game-element-types-constants'
import { usePresentationStore } from '../../stores/presentation-store'

function makeFourOptQuestion(id, prompt, explanation = 'Giải thích chuẩn.') {
  const options = ['A', 'B', 'C', 'D'].map((l, i) => ({
    id: `${id}-o${i + 1}`,
    text: `Lựa chọn ${l}`,
  }))
  return createCanonicalQuestion({
    id,
    kind: 'single-choice',
    prompt,
    points: 100,
    timeLimit: 30,
    options,
    answerKey: { optionId: options[0].id },
    feedback: { correct: 'Đúng', incorrect: 'Sai', explanation },
  })
}

function mountDeck(duelElement, extraSlides = []) {
  usePresentationStore.getState().setPresentation({
    id: 'deck-duel',
    slides: [...extraSlides, { id: 'slide-duel', elements: [duelElement] }],
  })
  const duelSlideIdx = extraSlides.length
  function Harness() {
    const current = usePresentationStore((s) => s.presentation.slides[duelSlideIdx].elements[0])
    return (
      <GameProperties
        element={current}
        onDelete={() => {}}
        onUpdate={(patch) => {
          const pres = usePresentationStore.getState().presentation
          const slides = pres.slides.map((sl, i) =>
            i === duelSlideIdx ? { ...sl, elements: [{ ...current, ...patch }] } : sl
          )
          usePresentationStore.getState().setPresentation({ ...pres, slides })
        }}
      />
    )
  }
  render(<Harness />)
  return () => usePresentationStore.getState().presentation.slides[duelSlideIdx].elements[0]
}

beforeEach(() => usePresentationStore.getState().setPresentation(null))
afterEach(() => {
  cleanup()
  usePresentationStore.getState().setPresentation(null)
})

describe('Duel Quiz editor UX & static preview', () => {
  it('extractDeckSingleChoiceQuestions collects deduplicated 4-option single-choice questions with slide index and warning', () => {
    const valid4 = makeFourOptQuestion('deck-q1', 'Câu hỏi từ Quiz', '')
    const dup4 = makeFourOptQuestion('deck-q1', 'Câu hỏi từ Quiz', '')
    const twoOpt = createCanonicalQuestion({ id: 'two-opt', prompt: 'Chỉ 2 đáp án' })
    const tf = createCanonicalQuestion({ id: 'tf-q', kind: 'true-false', prompt: 'Đúng sai' })
    const slides = [
      {
        id: 's1',
        elements: [{ type: 'game', gameType: 'quiz', quiz: { questions: [valid4, twoOpt, tf] } }],
      },
      {
        id: 's2',
        elements: [
          { type: 'game', gameType: 'four-corners', 'four-corners': { questions: [dup4] } },
        ],
      },
    ]
    const extracted = extractDeckSingleChoiceQuestions(slides)
    expect(extracted).toHaveLength(1)
    expect(extracted[0]).toMatchObject({
      slideIndex: 0,
      sourceGameType: 'quiz',
      missingExplanation: true,
    })
    expect(extracted[0].question.id).toBe('deck-q1')
  })

  it('DQ-01: 3-step Wizard imports deck questions, sets teams/theme, and applies defaults or custom rules', () => {
    const importedQ = makeFourOptQuestion('imported-1', 'Cổng NAND là gì?', 'NAND là đảo của AND.')
    const deckSlide = {
      id: 's0',
      elements: [{ type: 'game', gameType: 'quiz', quiz: { questions: [importedQ] } }],
    }
    const getEl = mountDeck(createGameElement('duel-quiz'), [deckSlide])

    fireEvent.click(screen.getByRole('button', { name: 'Open Duel Quiz wizard' }))
    const dialog = screen.getByRole('dialog', { name: 'Duel Quiz Wizard' })
    expect(within(dialog).getByText('Bước 1/3')).toBeTruthy()
    expect(within(dialog).getByText(/Slide 1/)).toBeTruthy()
    fireEvent.click(within(dialog).getByLabelText(/Cổng NAND là gì\?/))
    expect(within(dialog).getByText(/Đã chọn 5\/20 câu/)).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp theo' }))
    expect(within(dialog).getByText('Bước 2/3')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Team A name'), {
      target: { value: 'Rồng Xanh' },
    })
    fireEvent.change(within(dialog).getByLabelText('Team B name'), {
      target: { value: 'Phượng Đỏ' },
    })
    fireEvent.change(within(dialog).getByLabelText('Team A avatar'), {
      target: { value: 'svg:mech-a' },
    })
    fireEvent.change(within(dialog).getByLabelText('Giao diện (Theme)'), {
      target: { value: 'blueprint' },
    })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp theo' }))
    expect(within(dialog).getByText('Bước 3/3')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ qua & Áp dụng mặc định' }))

    expect(screen.queryByRole('dialog', { name: 'Duel Quiz Wizard' })).toBeNull()
    const cfg = getEl()['duel-quiz']
    expect(cfg.questions.map((q) => q.id)).toContain('imported-1')
    expect(cfg.teams.map((t) => t.name)).toEqual(['Rồng Xanh', 'Phượng Đỏ'])
    expect(cfg.teams[0].avatar).toBe('svg:mech-a')
    expect(cfg.theme).toBe('blueprint')
    expect(cfg).toMatchObject({ hp: 1000, baseDamage: 100, secondsPerTurn: 30 })
    expect(validateGameConfig('duel-quiz', cfg).isValid).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Open Duel Quiz wizard' }))
    const dialog2 = screen.getByRole('dialog', { name: 'Duel Quiz Wizard' })
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Tiếp theo' }))
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Tiếp theo' }))
    fireEvent.change(within(dialog2).getByLabelText('HP (100–5000)'), { target: { value: '1500' } })
    fireEvent.click(within(dialog2).getByLabelText('Xuất phụ lục PPTX/PDF'))
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Hoàn tất' }))
    expect(getEl()['duel-quiz']).toMatchObject({ hp: 1500, includeAppendix: true })
    expect(validateGameConfig('duel-quiz', getEl()['duel-quiz']).isValid).toBe(true)
  })

  it('DQ-02: missing explanation surfaces alert on questions.1.feedback.explanation and clicking jumps to question 2', () => {
    const base = createDefaultGameConfig('duel-quiz')
    base.questions[1].feedback.explanation = ''
    const el = { id: 'dq-err', type: 'game', gameType: 'duel-quiz', 'duel-quiz': base }
    const getEl = mountDeck(el)

    const alert = screen.getByRole('alert')
    const errBtn = within(alert).getByRole('button', {
      name: /questions\.1\.feedback\.explanation:/,
    })
    expect(errBtn.textContent).toContain('questions.1.feedback.explanation:')
    expect(screen.getAllByText('Thiếu giải thích').length).toBeGreaterThan(0)

    fireEvent.click(errBtn)
    const editorDialog = screen.getByRole('dialog')
    expect(within(editorDialog).getByRole('textbox', { name: 'Question text' }).value).toBe(
      base.questions[1].prompt
    )
    const highlighted = document.querySelector('[data-highlighted="true"]')
    expect(highlighted?.textContent).toContain(base.questions[1].prompt)

    fireEvent.change(within(editorDialog).getByLabelText('Explanation feedback'), {
      target: { value: 'Cổng OR trả về 1 khi có ít nhất một đầu vào bằng 1.' },
    })
    fireEvent.click(within(editorDialog).getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(validateGameConfig('duel-quiz', getEl()['duel-quiz']).isValid).toBe(true)
  })

  it('renders pure renderToString-safe static INTRO preview without legacy controls or private keys', () => {
    const el = createGameElement('duel-quiz', {
      'duel-quiz': {
        ...createDefaultGameConfig('duel-quiz'),
        title: 'Trận đấu Logic',
        theme: 'neutral',
        hp: 1200,
        teams: [
          { id: 'team-a', name: 'Đội Alpha', color: '#00b4d8', avatar: 'svg:mech-a' },
          { id: 'team-b', name: 'Đội Beta', color: '#f97316', avatar: 'svg:knight-b' },
        ],
      },
    })
    const html = renderToString(<DuelQuizRenderer element={el} />)
    expect(html).toContain('Trận đấu Logic')
    expect(html).toContain('Đội Alpha')
    expect(html).toContain('Đội Beta')
    expect(html).toContain('HP 1200/1200')
    expect(html).toContain('data-theme="neutral"')
    expect(html).toContain('data-avatar="svg:mech-a"')
    expect(html).toContain('Xem trước tĩnh — Chơi thử bằng Try game hoặc chế độ Present')

    const { container } = render(<GameElementRenderer element={el} isPresenting={true} />)
    expect(container.querySelector('button')).toBeNull()
    expect(container.textContent).not.toContain('Cổng AND thực hiện phép hội')
    expect(screen.getByText('4 câu hỏi · 30s/lượt')).toBeTruthy()
  })
})
