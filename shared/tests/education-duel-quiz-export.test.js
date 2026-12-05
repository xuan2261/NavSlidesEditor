import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createDefaultGameConfig, GAME_BASE_DEFAULTS } = require('../src/education/game-defaults.js')
const {
  normalizePresentationGames,
} = require('../src/education/presentation-game-normalization.js')
const { collectGameMediaReferences } = require('../src/education/game-media-references.js')
const sharedIndex = require('../src/index.js')
const {
  collectDuelQuizAppendixSlides,
  renderDuelQuizAppendixPrintPage,
} = require('../src/education/duel-quiz-appendix.js')
const { generatePrintHTML } = require('../src/htmlGenerator.js')

function buildDuelElement(overrides = {}) {
  const config = {
    ...createDefaultGameConfig('duel-quiz'),
    ...overrides,
  }
  return {
    ...GAME_BASE_DEFAULTS,
    id: 'duel-export-1',
    gameType: 'duel-quiz',
    x: 40,
    y: 30,
    width: 880,
    height: 480,
    'duel-quiz': config,
  }
}

function buildDeck(element) {
  return {
    title: 'Duel Quiz Export Deck',
    theme: 'black',
    resolution: { width: 960, height: 540 },
    slides: [
      {
        id: 'slide-duel-1',
        background: { type: 'color', color: '#0f172a' },
        elements: [element],
      },
    ],
  }
}

describe('Duel Quiz portable roundtrip and appendix export', () => {
  it('[cap:game.duel-quiz.file depth:persistence] [cap:game.duel-quiz.editor depth:persistence] DQ-07: preserves 100% of duel-quiz fields through JSON roundtrip and normalization with zero external media refs', () => {
    const customConfig = {
      ...createDefaultGameConfig('duel-quiz'),
      title: 'Đấu trường Điện tử số',
      theme: 'neutral',
      hp: 1500,
      baseDamage: 150,
      secondsPerTurn: 45,
      shuffleQuestions: false,
      shuffleChoices: false,
      includeAppendix: true,
      teams: [
        { id: 'team-alpha', name: 'Đội Alpha', color: '#0ea5e9', avatar: 'svg:mech-a' },
        { id: 'team-beta', name: 'Đội Beta', color: '#f43f5e', avatar: 'svg:mech-b' },
      ],
    }
    const deck = buildDeck(buildDuelElement(customConfig))
    const serialized = JSON.parse(JSON.stringify(deck))
    const normalized = normalizePresentationGames(serialized, { validate: true })
    const saved = normalized.slides[0].elements[0]['duel-quiz']

    expect(saved).toEqual(customConfig)
    expect(saved.theme).toBe('neutral')
    expect(saved.hp).toBe(1500)
    expect(saved.baseDamage).toBe(150)
    expect(saved.secondsPerTurn).toBe(45)
    expect(saved.shuffleQuestions).toBe(false)
    expect(saved.shuffleChoices).toBe(false)
    expect(saved.includeAppendix).toBe(true)
    expect(saved.teams.map((t) => t.avatar)).toEqual(['svg:mech-a', 'svg:mech-b'])
    expect(saved.questions).toHaveLength(customConfig.questions.length)
    expect(saved.hardQuestionIds).toEqual(customConfig.hardQuestionIds)
    expect(saved.reserveQuestions).toEqual(customConfig.reserveQuestions)

    const mediaRefs = collectGameMediaReferences(normalized)
    expect(mediaRefs).toEqual([])
  })

  it('[cap:game.duel-quiz.pptx depth:export] DQ-08: collectDuelQuizAppendixSlides is re-exported from shared index and returns [] when includeAppendix is false or element is hidden', () => {
    expect(sharedIndex.collectDuelQuizAppendixSlides).toBe(collectDuelQuizAppendixSlides)
    const offSlide = {
      id: 'slide-off',
      elements: [buildDuelElement({ includeAppendix: false })],
    }
    expect(collectDuelQuizAppendixSlides(offSlide)).toEqual([])

    const hiddenSlide = {
      id: 'slide-hidden',
      elements: [{ ...buildDuelElement({ includeAppendix: true }), hidden: true }],
    }
    expect(collectDuelQuizAppendixSlides(hiddenSlide)).toEqual([])

    const neutralSlide = {
      id: 'slide-neutral',
      elements: [buildDuelElement({ includeAppendix: true, theme: 'neutral' })],
    }
    expect(collectDuelQuizAppendixSlides(neutralSlide)[0].theme).toBe('neutral')
  })

  it('[cap:game.duel-quiz.pptx depth:export] DQ-08: collectDuelQuizAppendixSlides emits N entries with choices, hard badge flag, and exact answer + explanation speaker notes', () => {
    const el = buildDuelElement({ includeAppendix: true, theme: 'blueprint' })
    const cfg = el['duel-quiz']
    const entries = collectDuelQuizAppendixSlides({ id: 's1', elements: [el] })

    expect(entries).toHaveLength(cfg.questions.length)
    entries.forEach((entry, i) => {
      const q = cfg.questions[i]
      const expectedIdx = q.options.findIndex((o) => o.id === q.answerKey.optionId)
      const expectedLetter = String.fromCharCode(65 + expectedIdx)
      const expectedText = q.options[expectedIdx].text

      expect(entry.gameTitle).toBe(cfg.title)
      expect(entry.theme).toBe('blueprint')
      expect(entry.index).toBe(i + 1)
      expect(entry.total).toBe(cfg.questions.length)
      expect(entry.isHard).toBe(cfg.hardQuestionIds.includes(q.id))
      expect(entry.prompt).toBe(q.prompt)
      expect(entry.choices.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D'])
      expect(entry.correctLetter).toBe(expectedLetter)
      expect(entry.correctText).toBe(expectedText)
      expect(entry.explanation).toBe(q.feedback.explanation)
      expect(entry.notes).toBe(
        `Đáp án đúng: ${expectedLetter}. ${expectedText}\nGiải thích: ${q.feedback.explanation}`
      )
    })
  })

  it('[cap:game.duel-quiz.pdf depth:export] DQ-08: generatePrintHTML emits 0 appendix pages when includeAppendix is false and N appendix pages when true', () => {
    const deckOff = buildDeck(buildDuelElement({ includeAppendix: false }))
    const htmlOff = generatePrintHTML(deckOff)
    const offMatches = htmlOff.match(/data-duel-appendix-slide="true"/g) || []
    expect(offMatches).toHaveLength(0)

    const elOn = buildDuelElement({ includeAppendix: true, theme: 'blueprint' })
    const deckOn = buildDeck(elOn)
    const questionCount = elOn['duel-quiz'].questions.length

    const htmlStudent = generatePrintHTML(deckOn, { teacherReveal: false })
    expect(htmlStudent.match(/data-duel-appendix-slide="true"/g) || []).toHaveLength(questionCount)
    expect(htmlStudent).not.toContain('data-duel-appendix-notes="true"')
    expect(htmlStudent).toContain(`${questionCount + 1} pages`)

    const htmlTeacher = generatePrintHTML(deckOn, { teacherReveal: true })
    expect(htmlTeacher.match(/data-duel-appendix-slide="true"/g) || []).toHaveLength(questionCount)
    expect(htmlTeacher.match(/data-duel-appendix-notes="true"/g) || []).toHaveLength(questionCount)
    expect(htmlTeacher).toContain('Đáp án đúng:')
    expect(htmlTeacher).toContain(elOn['duel-quiz'].questions[0].feedback.explanation)

    const sampleEntry = collectDuelQuizAppendixSlides(deckOn.slides[0])[0]
    const pageHtml = renderDuelQuizAppendixPrintPage(sampleEntry, { teacherReveal: true })
    expect(pageHtml).toContain('data-duel-appendix-slide="true"')
    expect(pageHtml).toContain('Câu 1/')
  })
})
