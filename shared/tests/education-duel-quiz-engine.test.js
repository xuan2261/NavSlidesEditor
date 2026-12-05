import { afterEach, describe, expect, it, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import {
  DUEL_AVATARS,
  calculateDuelDamage,
  comboLabelForStreak,
  renderDuelAvatarSvg,
  shuffleList,
} from '../src/education/games/duel-quiz-rules.js'
import { createDuelQuizState, reduceDuelQuiz } from '../src/education/games/duel-quiz.js'
import { createLocalActivity } from '../src/education/browser/local-activity.js'
import { createRuntimeSession } from '../src/education/runtime-session.js'

const documents = []
afterEach(() => {
  for (const dom of documents.splice(0)) dom.window.close()
})

function makeQuestion(id, prompt, correctIdx = 0, explanation = `Giải thích cho ${id}`) {
  const options = ['Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D'].map((text, i) => ({
    id: `${id}-opt-${i + 1}`,
    text: `${text} (${id})`,
  }))
  return {
    id,
    kind: 'single-choice',
    prompt,
    points: 10,
    timeLimit: 15,
    options,
    answerKey: { optionId: options[correctIdx].id },
    feedback: { correct: 'Đúng!', incorrect: 'Sai!', explanation },
  }
}

function makeConfig(overrides = {}) {
  return {
    title: 'Đấu Trí Lịch Sử',
    theme: 'blueprint',
    hp: 500,
    baseDamage: 100,
    secondsPerTurn: 15,
    shuffleQuestions: false,
    shuffleChoices: false,
    teams: [
      { id: 'team-a', name: 'Đội Xanh', color: '#00b4d8', avatar: 'svg:knight-a' },
      { id: 'team-b', name: 'Đội Đỏ', color: '#ef4444', avatar: 'svg:mech-b' },
    ],
    questions: [
      makeQuestion('q1', 'Câu 1?'),
      makeQuestion('q2', 'Câu 2?'),
      makeQuestion('q3', 'Câu 3?'),
      makeQuestion('q4', 'Câu 4?'),
    ],
    hardQuestionIds: ['q3'],
    reserveQuestions: [makeQuestion('r1', 'Dự phòng 1?'), makeQuestion('r2', 'Dự phòng 2?')],
    ...overrides,
  }
}

function manualClock() {
  let now = 0,
    nextId = 0
  const jobs = new Map()
  return {
    now: () => now,
    setTimeout: (fn, delay) => {
      const id = ++nextId
      jobs.set(id, { fn, due: now + delay })
      return id
    },
    clearTimeout: (id) => jobs.delete(id),
    jump: (ms) => {
      now += ms
    },
    flush: () => {
      for (;;) {
        const due = [...jobs].find(([, job]) => job.due <= now)
        if (!due) return
        jobs.delete(due[0])
        due[1].fn()
      }
    },
  }
}

function stepTurn(
  config,
  state,
  { correct = true, timeout = false, elapsedMs = 2000, now = 1000 }
) {
  let t = now
  const clock = { now: () => t }
  let s = reduceDuelQuiz(config, state, { type: 'show-question' }, clock)
  const q = [...config.questions, ...(config.reserveQuestions || [])].find(
    (item) => item.id === s.currentQuestionId
  )
  if (timeout) {
    t += config.secondsPerTurn * 1000
    s = reduceDuelQuiz(config, s, { type: 'timeout' }, clock)
  } else {
    t += elapsedMs
    const opt = correct
      ? q.answerKey.optionId
      : q.options.find((o) => o.id !== q.answerKey.optionId).id
    s = reduceDuelQuiz(config, s, { type: 'answer', optionId: opt }, clock)
  }
  const revealed = s
  const attacked = reduceDuelQuiz(config, revealed, { type: 'continue' }, clock)
  const next = reduceDuelQuiz(config, attacked, { type: 'finish-attack' }, clock)
  return { revealed, attacked, next }
}

function mountPresenter(config, { random = () => 0.4, clock = manualClock() } = {}) {
  const dom = new JSDOM(
    '<div data-ns-game="true" data-ns-game-type="duel-quiz"><div data-ns-game-ui></div></div>'
  )
  documents.push(dom)
  const root = dom.window.document.querySelector('[data-ns-game]')
  const activity = createLocalActivity('duel-quiz', config, { random })
  let presenter
  const reset = vi.fn(() => {
    session.reset()
    presenter.render(session.getState())
  })
  const session = createRuntimeSession(
    (activeClock) => activity.initial(activeClock),
    activity.reduce,
    { clock, onState: (state) => presenter?.render(state) }
  )
  presenter = activity.present({
    root,
    config,
    session,
    reset,
    clock: session.clock,
    random,
  })
  presenter.render(session.getState())
  return { dom, root, session, clock, reset }
}

describe('duel-quiz rules and avatar helpers', () => {
  it('computes exact spec damage values and combo labels (DQ-03, DQ-04)', () => {
    expect(calculateDuelDamage({ baseDamage: 100, isHard: false, streak: 1 })).toBe(100)
    expect(calculateDuelDamage({ baseDamage: 100, isHard: true, streak: 1 })).toBe(150)
    expect(calculateDuelDamage({ baseDamage: 100, isHard: false, streak: 2 })).toBe(150)
    expect(calculateDuelDamage({ baseDamage: 100, isHard: true, streak: 2 })).toBe(220)
    expect(calculateDuelDamage({ baseDamage: 100, isHard: true, streak: 5 })).toBe(220)
    expect(comboLabelForStreak(0)).toBe('')
    expect(comboLabelForStreak(1)).toBe('')
    expect(comboLabelForStreak(2)).toBe('Double Strike')
    expect(comboLabelForStreak(3)).toBe('Triple Strike')
    expect(comboLabelForStreak(4)).toBe('4x Strike')
  })

  it('renders self-contained inline SVGs for all 4 avatars and sanitizes malicious colors', () => {
    expect(DUEL_AVATARS).toEqual(['svg:knight-a', 'svg:knight-b', 'svg:mech-a', 'svg:mech-b'])
    for (const avatar of DUEL_AVATARS) {
      const svg = renderDuelAvatarSvg(avatar, '#00b4d8')
      expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 80 80"/)
      const withoutXmlns = svg.replace('xmlns="http://www.w3.org/2000/svg"', '')
      expect(withoutXmlns).not.toMatch(/https?:|href=|src=|url\(|javascript:|<script/i)
    }
    const sanitized = renderDuelAvatarSvg('svg:knight-a', '" onload="alert(1)')
    expect(sanitized).not.toContain('onload')
    expect(sanitized).toContain('#00b4d8')
  })

  it('shuffles without mutating input array using injected RNG', () => {
    const input = ['a', 'b', 'c', 'd']
    const out = shuffleList(input, () => 0)
    expect(input).toEqual(['a', 'b', 'c', 'd'])
    expect(out).toEqual(['b', 'c', 'd', 'a'])
  })
})

describe('duel-quiz state machine', () => {
  it('applies normal (-100 HP) and hard (-150 HP) hits accurately (DQ-03)', () => {
    const config = makeConfig({ hardQuestionIds: ['q2'] })
    let s = createDuelQuizState(config)
    s = reduceDuelQuiz(config, s, { type: 'start' })
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' })
    const t1 = stepTurn(config, s, { correct: true })
    expect(t1.revealed.lastTurn.damage).toBe(100)
    expect(t1.attacked.hp['team-b']).toBe(400)
    const t2 = stepTurn(config, t1.next, { correct: true })
    expect(t2.revealed.lastTurn.damage).toBe(150)
    expect(t2.attacked.hp['team-a']).toBe(350)
  })

  it('applies streak x1.5 combo (normal=150, hard=220), shows Double Strike, and resets streak on miss (DQ-04)', () => {
    const config = makeConfig({
      hp: 1000,
      questions: [
        makeQuestion('q1', 'Q1'),
        makeQuestion('q2', 'Q2'),
        makeQuestion('q3', 'Q3'),
        makeQuestion('q4', 'Q4'),
        makeQuestion('q5', 'Q5'),
        makeQuestion('q6', 'Q6'),
        makeQuestion('q7', 'Q7'),
      ],
      hardQuestionIds: ['q5'],
    })
    let s = reduceDuelQuiz(config, createDuelQuizState(config), { type: 'start' })
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' })
    // Turn 1: team-a correct (streak 1 -> 100)
    const r1 = stepTurn(config, s, { correct: true })
    expect(r1.attacked.streaks['team-a']).toBe(1)
    // Turn 2: team-b wrong (streak 0 -> 0)
    const r2 = stepTurn(config, r1.next, { correct: false })
    expect(r2.attacked.streaks['team-b']).toBe(0)
    // Turn 3: team-a normal correct (streak 2 -> 150, Double Strike)
    const r3 = stepTurn(config, r2.next, { correct: true })
    expect(r3.revealed.lastTurn).toMatchObject({
      damage: 150,
      streak: 2,
      comboLabel: 'Double Strike',
    })
    expect(r3.attacked.hp['team-b']).toBe(750)
    // Turn 4: team-b correct (streak 1 -> 100)
    const r4 = stepTurn(config, r3.next, { correct: true })
    // Turn 5: team-a hard correct (streak 3 -> 220, Triple Strike)
    const r5 = stepTurn(config, r4.next, { correct: true })
    expect(r5.revealed.lastTurn).toMatchObject({
      damage: 220,
      streak: 3,
      comboLabel: 'Triple Strike',
      isHard: true,
    })
    expect(r5.attacked.hp['team-b']).toBe(530)
    // Turn 6: team-b wrong -> streak resets from 1 to 0
    const r6 = stepTurn(config, r5.next, { correct: false })
    expect(r6.attacked.streaks['team-b']).toBe(0)
    expect(r6.revealed.lastTurn.damage).toBe(0)
  })

  it('handles timeout (0 damage, turn loss, streak reset) and pause/resume preserving remaining ms (DQ-05)', () => {
    const config = makeConfig()
    let now = 1000
    const opts = { now: () => now }
    let s = reduceDuelQuiz(config, createDuelQuizState(config), { type: 'start' }, opts)
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' }, opts)
    // Give team-a streak 1 first, then team-b turn, then team-a times out
    s = stepTurn(config, s, { correct: true, now: 1000 }).next
    s = stepTurn(config, s, { correct: false, now: 2000 }).next
    expect(s.streaks['team-a']).toBe(1)
    now = 5000
    s = reduceDuelQuiz(config, s, { type: 'show-question' }, opts)
    expect(s.deadline).toBe(20000)
    now = 9000 // 4s elapsed -> 11s remaining
    s = reduceDuelQuiz(config, s, { type: 'toggle-pause' }, opts)
    expect(s).toMatchObject({ paused: true, deadline: null, pausedRemainingMs: 11000 })
    // Answers and timeouts ignored while paused
    now = 50000
    expect(reduceDuelQuiz(config, s, { type: 'answer', optionId: 'q3-opt-1' }, opts)).toBe(s)
    expect(reduceDuelQuiz(config, s, { type: 'timeout' }, opts)).toBe(s)
    // Resume preserves exact 11000ms remaining
    s = reduceDuelQuiz(config, s, { type: 'toggle-pause' }, opts)
    expect(s).toMatchObject({ paused: false, deadline: 61000, pausedRemainingMs: null })
    // Before deadline timeout is ignored
    now = 60999
    expect(reduceDuelQuiz(config, s, { type: 'timeout' }, opts)).toBe(s)
    // At deadline timeout resolves with 0 damage & streak reset
    now = 61000
    s = reduceDuelQuiz(config, s, { type: 'timeout' }, opts)
    expect(s.phase).toBe('REVEAL')
    expect(s.lastTurn).toMatchObject({
      optionId: null,
      correct: false,
      timedOut: true,
      damage: 0,
      streak: 0,
      elapsedMs: 15000,
      explanation: 'Giải thích cho q3',
    })
    s = reduceDuelQuiz(config, s, { type: 'continue' }, opts)
    expect(s.streaks['team-a']).toBe(0)
    expect(s.hp['team-b']).toBe(400)
  })

  it('keeps REVEAL locked until manual continue and preserves full explanation (DQ-06)', () => {
    const config = makeConfig()
    let s = reduceDuelQuiz(config, createDuelQuizState(config), { type: 'start' })
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' })
    s = reduceDuelQuiz(config, s, { type: 'show-question' }, { now: () => 0 })
    s = reduceDuelQuiz(config, s, { type: 'answer', optionId: 'q1-opt-1' }, { now: () => 3000 })
    expect(s.phase).toBe('REVEAL')
    expect(s.lastTurn.explanation).toBe('Giải thích cho q1')
    for (const cmd of [
      { type: 'timeout' },
      { type: 'finish-attack' },
      { type: 'show-question' },
      { type: 'answer', optionId: 'q1-opt-2' },
    ]) {
      expect(reduceDuelQuiz(config, s, cmd, { now: () => 99999 })).toBe(s)
    }
    const attacked = reduceDuelQuiz(config, s, { type: 'continue' })
    expect(attacked.phase).toBe('ATTACK')
  })

  it('resolves all GAME_OVER branches: KO, points, sudden-death winner, and tie (DQ-09)', () => {
    // Branch 1: KO
    const koCfg = makeConfig({
      hp: 100,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2')],
    })
    let s = reduceDuelQuiz(koCfg, createDuelQuizState(koCfg), { type: 'start' })
    s = reduceDuelQuiz(koCfg, s, { type: 'begin-turn' })
    const ko = stepTurn(koCfg, s, { correct: true }).next
    expect(ko).toMatchObject({ phase: 'GAME_OVER', winnerId: 'team-a', endReason: 'ko' })

    // Branch 2: Main questions exhausted -> winner by HP ('points')
    const ptsCfg = makeConfig({
      hp: 500,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2')],
    })
    s = reduceDuelQuiz(ptsCfg, createDuelQuizState(ptsCfg), { type: 'start' })
    s = reduceDuelQuiz(ptsCfg, s, { type: 'begin-turn' })
    s = stepTurn(ptsCfg, s, { correct: true }).next
    s = stepTurn(ptsCfg, s, { correct: false }).next
    expect(s).toMatchObject({ phase: 'GAME_OVER', winnerId: 'team-a', endReason: 'points' })

    // Branch 3a: Tie -> sudden death reserve question -> winner
    const sdCfg = makeConfig({
      hp: 500,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2')],
      reserveQuestions: [makeQuestion('r1', 'Reserve 1')],
    })
    s = reduceDuelQuiz(sdCfg, createDuelQuizState(sdCfg), { type: 'start' })
    s = reduceDuelQuiz(sdCfg, s, { type: 'begin-turn' })
    s = stepTurn(sdCfg, s, { correct: true }).next
    s = stepTurn(sdCfg, s, { correct: true }).next
    expect(s).toMatchObject({ phase: 'TURN_START', suddenDeath: true, currentQuestionId: 'r1' })
    const sdEnd = stepTurn(sdCfg, s, { correct: true }).next
    expect(sdEnd).toMatchObject({
      phase: 'GAME_OVER',
      winnerId: 'team-a',
      endReason: 'sudden-death',
    })

    // Branch 3b: Tie when reserve questions also stay tied (or absent)
    const tieCfg = makeConfig({
      hp: 500,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2')],
      reserveQuestions: [makeQuestion('r1', 'Reserve 1')],
    })
    s = reduceDuelQuiz(tieCfg, createDuelQuizState(tieCfg), { type: 'start' })
    s = reduceDuelQuiz(tieCfg, s, { type: 'begin-turn' })
    s = stepTurn(tieCfg, s, { correct: false }).next
    s = stepTurn(tieCfg, s, { correct: false }).next
    expect(s.suddenDeath).toBe(true)
    const tieEnd = stepTurn(tieCfg, s, { correct: false }).next
    expect(tieEnd).toMatchObject({ phase: 'GAME_OVER', winnerId: null, endReason: 'tie' })
  })

  it('records full SUMMARY history and reshuffles + resets on replay (DQ-10)', () => {
    const config = makeConfig({
      hp: 100,
      shuffleQuestions: false,
      shuffleChoices: false,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2'), makeQuestion('q3', 'Q3')],
    })
    let s = reduceDuelQuiz(config, createDuelQuizState(config), { type: 'start' })
    expect(s.questionOrder).toEqual(['q1', 'q2', 'q3'])
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' })
    s = stepTurn(config, s, { correct: true, elapsedMs: 3200 }).next
    s = reduceDuelQuiz(config, s, { type: 'show-summary' })
    expect(s.phase).toBe('SUMMARY')
    expect(s.history).toHaveLength(1)
    expect(s.history[0]).toMatchObject({ questionId: 'q1', elapsedMs: 3200, damage: 100 })
    const replayed = reduceDuelQuiz(config, s, { type: 'replay' }, { random: () => 0 })
    expect(replayed).toMatchObject({
      phase: 'INTRO',
      generation: 1,
      hp: { 'team-a': 100, 'team-b': 100 },
      streaks: { 'team-a': 0, 'team-b': 0 },
      history: [],
      winnerId: null,
      endReason: null,
    })
    expect(replayed.questionOrder).not.toEqual(['q1', 'q2', 'q3'])
    expect(replayed.choiceOrders.q1).not.toEqual(['q1-opt-1', 'q1-opt-2', 'q1-opt-3', 'q1-opt-4'])
  })

  it('handles toggle-shuffle, stale generation rejection, late answer/pause timeout, and empty-reserve tie', () => {
    const config = makeConfig({
      hp: 500,
      shuffleQuestions: false,
      questions: [makeQuestion('q1', 'Q1'), makeQuestion('q2', 'Q2')],
      reserveQuestions: [],
    })
    let s = createDuelQuizState(config)
    s = reduceDuelQuiz(config, s, { type: 'toggle-shuffle' })
    expect(s.shuffleQuestions).toBe(true)
    expect(reduceDuelQuiz(config, s, { type: 'start', generation: 99 })).toBe(s)
    s = reduceDuelQuiz(config, s, { type: 'start' }, { random: () => 0 })
    expect(s.questionOrder).toEqual(['q2', 'q1'])
    s = reduceDuelQuiz(config, s, { type: 'begin-turn' })
    s = reduceDuelQuiz(config, s, { type: 'show-question' }, { now: () => 1000 })
    const lateAns = reduceDuelQuiz(
      config,
      s,
      { type: 'answer', optionId: 'q2-opt-1' },
      { now: () => 16000 }
    )
    expect(lateAns.phase).toBe('REVEAL')
    expect(lateAns.lastTurn).toMatchObject({ timedOut: true, damage: 0, optionId: null })
    const latePause = reduceDuelQuiz(config, s, { type: 'toggle-pause' }, { now: () => 16000 })
    expect(latePause.phase).toBe('REVEAL')
    expect(latePause.lastTurn.timedOut).toBe(true)
    s = reduceDuelQuiz(config, lateAns, { type: 'continue' })
    s = reduceDuelQuiz(config, s, { type: 'finish-attack' })
    const end = stepTurn(config, s, { correct: false }).next
    expect(end).toMatchObject({ phase: 'GAME_OVER', winnerId: null, endReason: 'tie' })
  })
})

describe('duel-quiz browser presenter & keyboard shortcuts (DQ-06, DQ-10, DQ-12)', () => {
  it('supports keyboard 1-4, Space pause/resume, Enter progression, Escape blur, and no auto-advance in REVEAL', () => {
    const config = makeConfig({
      hp: 100,
      theme: 'neutral',
      questions: [makeQuestion('q1', 'Thủ đô Việt Nam?'), makeQuestion('q2', 'Câu 2?')],
    })
    const { dom, root, session, clock, reset } = mountPresenter(config)
    const key = (k) =>
      root.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true }))

    expect(root.getAttribute('data-duel-theme')).toBe('neutral')
    expect(root.querySelectorAll('svg.ns-duel-avatar')).toHaveLength(2)
    root.focus()
    expect(dom.window.document.activeElement).toBe(root)

    // SETUP -> INTRO -> TURN_START -> QUESTION via Enter
    key('Enter')
    expect(session.getState().phase).toBe('INTRO')
    expect(root.querySelector('.ns-duel-intro')).not.toBeNull()
    key('Enter')
    expect(session.getState().phase).toBe('TURN_START')
    key('Enter')
    expect(session.getState().phase).toBe('QUESTION')

    // Space pauses and disables choices; timer stops expiring
    clock.jump(4000)
    key(' ')
    expect(session.getState().paused).toBe(true)
    expect(root.querySelector('[data-duel-choice-index="0"]').disabled).toBe(true)
    clock.jump(30000)
    clock.flush()
    expect(session.getState().phase).toBe('QUESTION')

    // Space resumes, then key '1' answers option 1 -> REVEAL
    key(' ')
    expect(session.getState().paused).toBe(false)
    key('1')
    expect(session.getState().phase).toBe('REVEAL')
    expect(root.querySelector('[data-duel-explanation]').textContent).toBe('Giải thích cho q1')
    expect(root.querySelector('[data-duel-correct="true"]')).not.toBeNull()
    expect(root.querySelector('[data-duel-selected="true"]')).not.toBeNull()

    // REVEAL never auto-advances even after long clock jump
    clock.jump(60000)
    clock.flush()
    expect(session.getState().phase).toBe('REVEAL')

    // Enter -> ATTACK -> Enter -> GAME_OVER -> Enter -> SUMMARY
    key('Enter')
    expect(session.getState().phase).toBe('ATTACK')
    expect(root.querySelector('[data-duel-damage]').textContent).toBe('-100 HP')
    key('Enter')
    expect(session.getState().phase).toBe('GAME_OVER')
    expect(root.querySelector('[data-duel-winner]').textContent).toContain('Đội Xanh')
    key('Enter')
    expect(session.getState().phase).toBe('SUMMARY')
    expect(root.querySelectorAll('.ns-duel-summary-table tbody tr')).toHaveLength(1)

    // Escape blurs focus so Reveal Esc works cleanly
    root.focus()
    expect(dom.window.document.activeElement).toBe(root)
    key('Escape')
    expect(root.contains(dom.window.document.activeElement)).toBe(false)

    // Reset button invokes reset()
    root.querySelector('[data-ns-command="reset"]').click()
    expect(reset).toHaveBeenCalledTimes(1)
    expect(session.getState().phase).toBe('SETUP')
    session.destroy()
  })

  it('renders hard badge, Double Strike combo badge, replay flow, and escapes untrusted text without XSS', () => {
    const xss = '<img src=x onerror="window.pwn=1"><script>window.pwn=2</script>'
    const config = makeConfig({
      hp: 600,
      teams: [
        { id: 'team-a', name: xss, color: '" onload="x', avatar: 'svg:knight-b' },
        { id: 'team-b', name: 'Đội Đỏ', color: '#ef4444', avatar: 'svg:mech-a' },
      ],
      questions: [
        makeQuestion('q1', 'Q1', 0, xss),
        makeQuestion('q2', 'Q2', 0, 'E2'),
        makeQuestion('q3', 'Q3', 0, 'E3'),
      ],
      hardQuestionIds: ['q3'],
    })
    const { dom, root, session } = mountPresenter(config)
    const click = (cmd) => root.querySelector(`[data-ns-command="${cmd}"]`).click()
    click('start')
    click('begin-turn')
    click('show-question')
    root.querySelector('[data-duel-choice-index="0"]').click()
    expect(root.querySelector('[data-duel-explanation]').textContent).toBe(xss)
    expect(root.querySelectorAll('script, img')).toHaveLength(0)
    expect(dom.window.pwn).toBeUndefined()
    click('continue')
    click('finish-attack')
    click('show-question')
    root.querySelector('[data-duel-choice-index="1"]').click()
    click('continue')
    click('finish-attack')
    click('show-question')
    expect(root.querySelector('[data-duel-hard]').textContent).toContain('Câu khó')
    root.querySelector('[data-duel-choice-index="0"]').click()
    click('continue')
    expect(root.querySelector('[data-duel-damage]').textContent).toBe('-220 HP')
    expect(root.querySelector('[data-duel-combo]').textContent).toBe('Double Strike')
    expect(root.querySelector('[data-duel-hp="team-b"]').textContent).toBe('280 / 600 HP')
    click('finish-attack')
    expect(session.getState().phase).toBe('GAME_OVER')
    click('replay')
    expect(session.getState().phase).toBe('INTRO')
    expect(session.getState().hp).toEqual({ 'team-a': 600, 'team-b': 600 })
    expect(session.getState().history).toEqual([])
    session.destroy()
  })

  it('triggers scheduled timeout in browser presenter when countdown reaches zero', () => {
    const config = makeConfig({ secondsPerTurn: 10 })
    const { root, session, clock } = mountPresenter(config)
    root.querySelector('[data-ns-command="start"]').click()
    root.querySelector('[data-ns-command="begin-turn"]').click()
    root.querySelector('[data-ns-command="show-question"]').click()
    expect(session.getState().phase).toBe('QUESTION')
    clock.jump(10000)
    clock.flush()
    expect(session.getState().phase).toBe('REVEAL')
    expect(session.getState().lastTurn.timedOut).toBe(true)
    expect(root.querySelector('[data-duel-explanation]').textContent).toBe('Giải thích cho q1')
    session.destroy()
  })
})
