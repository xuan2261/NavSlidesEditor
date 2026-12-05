import { describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import {
  CANONICAL_GAME_TYPES,
  GAME_CATALOG,
  getGameCapabilities,
} from '../src/education/game-registry.js'
import { createDefaultGameConfig, cloneGameConfig } from '../src/education/game-defaults.js'
import { validateGameConfig } from '../src/education/game-schema.js'
import {
  normalizeGameConfig,
  normalizeGameElement,
} from '../src/education/normalize-game-config.js'
import { migrateCollections } from '../src/education/game-legacy-migration.js'
import {
  projectPublicGameConfig,
  validatePublicGameConfig,
} from '../src/education/game-public-projection.js'
import {
  collectNativeGameConfigMediaReferences,
  rewriteNativeGameConfigMediaUrls,
} from '../src/education/game-media-references.js'
import {
  buildStaticGameSnapshot,
  renderStaticGameSnapshot,
} from '../src/education/static-snapshot.js'
import { getEducationPreset } from '../src/education/presets/catalog.js'
import { clonePresetElements } from '../src/education/presets/clone.js'

const invalidAt = (config, path) => {
  const result = validateGameConfig('duel-quiz', config)
  expect(result.isValid).toBe(false)
  expect(result.errors.some((e) => JSON.stringify(e.path) === JSON.stringify(path))).toBe(true)
}

const makeQuestion = (id) => ({
  id,
  kind: 'single-choice',
  prompt: `Câu hỏi ${id}?`,
  points: 100,
  timeLimit: 30,
  options: [1, 2, 3, 4].map((n) => ({ id: `${id}-o${n}`, text: `Đáp án ${n}` })),
  answerKey: { optionId: `${id}-o1` },
  feedback: { correct: 'Đúng!', incorrect: 'Sai.', explanation: `Giải thích ${id}.` },
})

const duelElement = (config = createDefaultGameConfig('duel-quiz')) => ({
  id: 'duel-el',
  type: 'game',
  gameType: 'duel-quiz',
  'duel-quiz': config,
  width: 800,
  height: 480,
})

describe('duel-quiz shared schema, registry, projection, preset and static snapshot', () => {
  it('registers duel-quiz as the 20th canonical local-only subtype with valid defaults', () => {
    expect(CANONICAL_GAME_TYPES).toHaveLength(20)
    expect(CANONICAL_GAME_TYPES).toContain('duel-quiz')
    expect(GAME_CATALOG['duel-quiz'].plannedModes).toEqual({ local: true, live: false })
    expect(getGameCapabilities('duel-quiz')).toEqual({ local: true, live: false })
    const config = createDefaultGameConfig('duel-quiz')
    expect(config.questions).toHaveLength(4)
    expect(config.reserveQuestions).toHaveLength(1)
    expect(config.hardQuestionIds).toEqual(['duel-q4'])
    expect(validateGameConfig('duel-quiz', config)).toEqual({ isValid: true, errors: [] })
  })

  it('clones the duel-quiz preset with fresh IDs, valid config and remapped hardQuestionIds', () => {
    const preset = getEducationPreset('education-duel-quiz')
    expect(preset?.gameType).toBe('duel-quiz')
    let n = 0
    const { elements } = clonePresetElements(preset, { createId: () => `clone-${++n}` })
    const cfg = elements[0]['duel-quiz']
    expect(validateGameConfig('duel-quiz', cfg)).toEqual({ isValid: true, errors: [] })
    expect(cfg.hardQuestionIds).toEqual([cfg.questions[3].id])
    expect(cfg.hardQuestionIds[0]).not.toBe('duel-q4')
    expect(cfg.teams.map((t) => t.avatar)).toEqual(['svg:knight-a', 'svg:knight-b'])
  })

  it('rejects invalid question counts, option counts, non-single-choice kind and missing explanations (DQ-02)', () => {
    const tooFew = createDefaultGameConfig('duel-quiz')
    tooFew.questions = tooFew.questions.slice(0, 3)
    tooFew.hardQuestionIds = []
    invalidAt(tooFew, ['questions'])

    const tooMany = createDefaultGameConfig('duel-quiz')
    tooMany.questions = Array.from({ length: 21 }, (_, i) => makeQuestion(`q-${i + 1}`))
    tooMany.hardQuestionIds = []
    invalidAt(tooMany, ['questions'])

    const wrongOptions = createDefaultGameConfig('duel-quiz')
    wrongOptions.questions[0].options.pop()
    invalidAt(wrongOptions, ['questions', 0, 'options'])

    const wrongKind = createDefaultGameConfig('duel-quiz')
    wrongKind.questions[1].kind = 'multi-choice'
    wrongKind.questions[1].answerKey = { optionIds: [wrongKind.questions[1].options[0].id] }
    invalidAt(wrongKind, ['questions', 1, 'kind'])

    const blankExp = createDefaultGameConfig('duel-quiz')
    blankExp.questions[0].feedback.explanation = '   '
    invalidAt(blankExp, ['questions', 0, 'feedback', 'explanation'])

    const reserveBlankExp = createDefaultGameConfig('duel-quiz')
    reserveBlankExp.reserveQuestions[0].feedback.explanation = ''
    invalidAt(reserveBlankExp, ['reserveQuestions', 0, 'feedback', 'explanation'])
  })

  it('rejects invalid teams, avatars, hardQuestionIds, reserveQuestions and numeric bounds', () => {
    const oneTeam = createDefaultGameConfig('duel-quiz')
    oneTeam.teams.pop()
    invalidAt(oneTeam, ['teams'])

    const longName = createDefaultGameConfig('duel-quiz')
    longName.teams[0].name = 'Tên đội dài vượt quá hai mươi ký tự'
    invalidAt(longName, ['teams', 0, 'name'])

    const badAvatar = createDefaultGameConfig('duel-quiz')
    badAvatar.teams[1].avatar = 'svg:dragon-x'
    invalidAt(badAvatar, ['teams', 1, 'avatar'])

    const unknownHard = createDefaultGameConfig('duel-quiz')
    unknownHard.hardQuestionIds = ['missing-id']
    invalidAt(unknownHard, ['hardQuestionIds', 0])

    const dupHard = createDefaultGameConfig('duel-quiz')
    dupHard.hardQuestionIds = ['duel-q1', 'duel-q1']
    invalidAt(dupHard, ['hardQuestionIds', 1])

    const collidingReserve = createDefaultGameConfig('duel-quiz')
    collidingReserve.reserveQuestions[0].id = 'duel-q1'
    invalidAt(collidingReserve, ['reserveQuestions', 0, 'id'])

    const tooManyReserve = createDefaultGameConfig('duel-quiz')
    tooManyReserve.reserveQuestions = Array.from({ length: 6 }, (_, i) => makeQuestion(`r-${i}`))
    invalidAt(tooManyReserve, ['reserveQuestions'])

    for (const [field, value] of [
      ['hp', 99],
      ['hp', 5001],
      ['hp', 500.5],
      ['baseDamage', 49],
      ['baseDamage', 301],
      ['secondsPerTurn', 4],
      ['secondsPerTurn', 121],
      ['theme', 'neon'],
    ]) {
      invalidAt({ ...createDefaultGameConfig('duel-quiz'), [field]: value }, [field])
    }
  })

  it('strips transients, migrates legacy questions/avatars and collects reserve media references', () => {
    const raw = createDefaultGameConfig('duel-quiz')
    const element = {
      ...duelElement({
        ...raw,
        phase: 'question',
        hpByTeam: { 'team-a': 800 },
        winnerId: 'team-a',
        suddenDeath: true,
        reserveQuestions: [{ ...raw.reserveQuestions[0], progress: 2 }],
      }),
    }
    const clean = normalizeGameElement(element)['duel-quiz']
    expect(clean.phase).toBeUndefined()
    expect(clean.hpByTeam).toBeUndefined()
    expect(clean.suddenDeath).toBeUndefined()
    expect(clean.reserveQuestions[0].progress).toBeUndefined()

    const legacy = normalizeGameConfig({
      gameType: 'duel-quiz',
      'duel-quiz': {
        teams: [{ name: 'Alpha' }, { name: 'Beta' }],
        questions: [1, 2, 3, 4].map((i) => ({
          id: `lq-${i}`,
          question: `Q${i}`,
          options: ['A', 'B', 'C', 'D'],
          correctIndex: 0,
          explanation: `Exp ${i}`,
        })),
        hardQuestionIds: ['lq-4'],
        reserveQuestions: [
          {
            id: 'lr-1',
            question: 'R1',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 1,
            explanation: 'Exp R1',
          },
        ],
      },
    })
    expect(legacy.teams.map((t) => t.avatar)).toEqual(['svg:knight-a', 'svg:knight-b'])
    expect(validateGameConfig('duel-quiz', legacy)).toEqual({ isValid: true, errors: [] })

    const migrated = migrateCollections(
      { teams: [{ name: 'A' }, { name: 'B' }], questions: cloneGameConfig(raw.questions) },
      'duel-quiz'
    )
    expect(migrated.hardQuestionIds).toEqual([])
    expect(migrated.reserveQuestions).toEqual([])
    expect(migrated.teams.map((t) => t.avatar)).toEqual(['svg:knight-a', 'svg:knight-b'])

    const withMedia = cloneGameConfig(raw)
    withMedia.questions[0].media = { src: '/uploads/q1.png', alt: 'Q1 gate' }
    withMedia.reserveQuestions[0].media = { src: '/uploads/r1.png', alt: 'R1 gate' }
    const refs = collectNativeGameConfigMediaReferences('duel-quiz', withMedia)
    expect(refs.map((r) => r.url)).toEqual(['/uploads/q1.png', '/uploads/r1.png'])
    const rewritten = rewriteNativeGameConfigMediaUrls('duel-quiz', withMedia, {
      '/uploads/r1.png': '/uploads/r1-new.png',
    })
    expect(rewritten.reserveQuestions[0].media.src).toBe('/uploads/r1-new.png')
  })

  it('projects public config without answerKey/feedback and renders redacted vs teacherReveal snapshots', () => {
    const config = createDefaultGameConfig('duel-quiz')
    const publicCfg = projectPublicGameConfig('duel-quiz', config)
    expect(validatePublicGameConfig('duel-quiz', publicCfg)).toEqual({ isValid: true, errors: [] })
    expect(publicCfg.hardQuestionIds).toEqual(['duel-q4'])
    expect(publicCfg.teams.map((t) => t.avatar)).toEqual(['svg:knight-a', 'svg:knight-b'])
    for (const q of [...publicCfg.questions, ...publicCfg.reserveQuestions]) {
      expect(q).not.toHaveProperty('answerKey')
      expect(q).not.toHaveProperty('feedback')
    }
    const tampered = structuredClone(publicCfg)
    tampered.reserveQuestions[0].answerKey = { optionId: 'duel-r1-opt-2' }
    expect(validatePublicGameConfig('duel-quiz', tampered).isValid).toBe(false)
    const badPublic = structuredClone(publicCfg)
    badPublic.reserveQuestions[0].id = 'duel-q1'
    expect(validatePublicGameConfig('duel-quiz', badPublic).isValid).toBe(false)
    const badPublicTeam = structuredClone(publicCfg)
    badPublicTeam.teams[0].avatar = 'svg:invalid'
    expect(validatePublicGameConfig('duel-quiz', badPublicTeam).isValid).toBe(false)

    const el = duelElement(config)
    const publicSnap = buildStaticGameSnapshot(el)
    expect(publicSnap.sections[0].label).toBe('Duel Setup')
    expect(publicSnap.sections[0].items.map((item) => item.text)).toEqual([
      'Đội A vs Đội B',
      'HP: 1000 · Base Damage: 100 · 30s/turn',
      'Theme: blueprint · 4 questions (+1 reserve)',
    ])
    const publicDoc = new JSDOM(renderStaticGameSnapshot(el)).window.document
    expect(publicDoc.body.textContent).toContain('Đội A vs Đội B')
    expect(publicDoc.body.textContent).toContain('HP: 1000')
    expect(publicDoc.body.textContent).toContain('Theme: blueprint')
    expect(publicDoc.querySelector('[data-static-solution]')).toBeNull()
    expect(publicDoc.body.textContent).not.toContain(config.questions[0].feedback.explanation)

    const teacherDoc = new JSDOM(renderStaticGameSnapshot(el, { teacherReveal: true })).window
      .document
    const solutions = [...teacherDoc.querySelectorAll('[data-static-solution]')]
      .map((n) => n.textContent)
      .join(' ')
    expect(solutions).toContain(config.questions[0].options[0].text)
    expect(solutions).toContain(config.questions[0].feedback.explanation)
    expect(solutions).toContain(config.questions[3].feedback.explanation)
  })
})
