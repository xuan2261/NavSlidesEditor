const rules = require('./duel-quiz-rules.js')

const isHardQ = (cfg, id) => Array.isArray(cfg.hardQuestionIds) && cfg.hardQuestionIds.includes(id)

function createDuelQuizState(config) {
  if (!config || typeof config !== 'object')
    throw new Error('duel-quiz configuration: expected an object')
  if (!Array.isArray(config.teams) || config.teams.length !== 2)
    throw new Error('duel-quiz configuration: requires exactly 2 teams')
  if (!Array.isArray(config.questions) || config.questions.length < 1)
    throw new Error('duel-quiz configuration: requires at least 1 question')
  return {
    generation: 0,
    phase: 'SETUP',
    shuffleQuestions: Boolean(config.shuffleQuestions),
    questionOrder: [],
    reserveOrder: [],
    choiceOrders: {},
    ...rules.createDuelBaseFields(config),
  }
}

function enterIntro(config, state, opts) {
  return {
    ...state,
    ...rules.createDuelBaseFields(config),
    ...rules.buildDuelDeck(config, opts),
    generation: opts.incrementGen ? (state.generation ?? 0) + 1 : (state.generation ?? 0),
    phase: 'INTRO',
  }
}

function resolveTurn(config, state, optionId, time, timedOut) {
  const q = rules.findDuelQuestion(config, state.currentQuestionId)
  if (!q || (!timedOut && !q.options?.some((opt) => opt.id === optionId))) return state
  const attacker = config.teams[state.activeTeamIndex]
  const defender = config.teams[1 - state.activeTeamIndex]
  const correctOptionId = q.answerKey?.optionId ?? null
  const isHard = isHardQ(config, q.id)
  const correct = !timedOut && optionId === correctOptionId
  const streak = correct ? state.streaks[attacker.id] + 1 : 0
  const damage = correct
    ? rules.calculateDuelDamage({ baseDamage: config.baseDamage, isHard, streak })
    : 0
  const elapsedMs = timedOut
    ? config.secondsPerTurn * 1000
    : Math.max(0, time - (state.questionStartedAt ?? time))
  return {
    ...state,
    phase: 'REVEAL',
    deadline: null,
    paused: false,
    pausedRemainingMs: null,
    lastTurn: {
      questionId: q.id,
      prompt: q.prompt,
      teamId: attacker.id,
      optionId: timedOut ? null : optionId,
      correctOptionId,
      correct,
      timedOut,
      elapsedMs,
      damage,
      isHard,
      streak,
      comboLabel: correct ? rules.comboLabelForStreak(streak) : '',
      explanation: q.feedback?.explanation ?? '',
      attackerId: attacker.id,
      defenderId: defender.id,
    },
  }
}

function finishAttack(config, state) {
  const [t0, t1] = config.teams
  const hp0 = state.hp[t0.id],
    hp1 = state.hp[t1.id]
  const leader = hp0 > hp1 ? t0.id : hp1 > hp0 ? t1.id : null
  const over = (winnerId, endReason) => ({
    ...state,
    phase: 'GAME_OVER',
    currentQuestionId: null,
    winnerId,
    endReason,
  })
  const turn = (extra) => ({
    ...state,
    phase: 'TURN_START',
    activeTeamIndex: 1 - state.activeTeamIndex,
    ...extra,
  })
  if (hp0 <= 0 || hp1 <= 0) return over(leader, state.suddenDeath ? 'sudden-death' : 'ko')
  if (!state.suddenDeath) {
    if (state.questionCursor + 1 < state.questionOrder.length) {
      const next = state.questionCursor + 1
      return turn({ questionCursor: next, currentQuestionId: state.questionOrder[next] })
    }
    if (leader) return over(leader, 'points')
    if (state.reserveCursor < state.reserveOrder.length) {
      const id = state.reserveOrder[state.reserveCursor]
      return turn({ suddenDeath: true, suddenDeathRound: 1, currentQuestionId: id })
    }
    return over(null, 'tie')
  }
  if (leader) return over(leader, 'sudden-death')
  if (state.reserveCursor + 1 < state.reserveOrder.length) {
    const next = state.reserveCursor + 1
    return turn({
      reserveCursor: next,
      suddenDeathRound: Math.floor(next / 2) + 1,
      currentQuestionId: state.reserveOrder[next],
    })
  }
  return over(null, 'tie')
}

function togglePause(config, state, time) {
  if (!state.paused) {
    if (state.deadline !== null && time >= state.deadline)
      return resolveTurn(config, state, null, time, true)
    const rem = state.deadline !== null ? Math.max(0, state.deadline - time) : null
    return { ...state, paused: true, pausedRemainingMs: rem, deadline: null }
  }
  const rem = state.pausedRemainingMs ?? 0
  const questionStartedAt = time - Math.max(0, config.secondsPerTurn * 1000 - rem)
  return {
    ...state,
    paused: false,
    questionStartedAt,
    deadline: time + rem,
    pausedRemainingMs: null,
  }
}

function reduceDuelQuiz(config, state, command, { now = () => 0, random = Math.random } = {}) {
  if (!command || (command.generation !== undefined && command.generation !== state.generation))
    return state
  const time = now(),
    { type } = command
  if (type === 'toggle-shuffle' && state.phase === 'SETUP')
    return { ...state, shuffleQuestions: !state.shuffleQuestions }
  if (type === 'start' && state.phase === 'SETUP')
    return enterIntro(config, state, {
      shuffleQuestions: state.shuffleQuestions,
      shuffleChoices: Boolean(config.shuffleChoices),
      random,
      incrementGen: false,
    })
  if (type === 'begin-turn' && state.phase === 'INTRO') {
    const id = state.questionOrder[0] ?? null
    return { ...state, phase: 'TURN_START', activeTeamIndex: 0, currentQuestionId: id }
  }
  if (type === 'show-question' && state.phase === 'TURN_START') {
    const deadline = time + config.secondsPerTurn * 1000
    return {
      ...state,
      phase: 'QUESTION',
      questionStartedAt: time,
      deadline,
      paused: false,
      pausedRemainingMs: null,
      lastTurn: null,
    }
  }
  if (type === 'toggle-pause' && state.phase === 'QUESTION') return togglePause(config, state, time)
  if (state.phase === 'QUESTION' && !state.paused) {
    const expired = state.deadline !== null && time >= state.deadline
    if (type === 'answer') return resolveTurn(config, state, command.optionId, time, expired)
    if (type === 'timeout' && expired) return resolveTurn(config, state, null, time, true)
  }
  if (type === 'continue' && state.phase === 'REVEAL' && state.lastTurn) {
    const { attackerId, defenderId, streak, damage } = state.lastTurn
    return {
      ...state,
      phase: 'ATTACK',
      streaks: { ...state.streaks, [attackerId]: streak },
      hp: { ...state.hp, [defenderId]: Math.max(0, state.hp[defenderId] - damage) },
      history: [...state.history, state.lastTurn],
    }
  }
  if (type === 'finish-attack' && state.phase === 'ATTACK') return finishAttack(config, state)
  if (type === 'show-summary' && state.phase === 'GAME_OVER') return { ...state, phase: 'SUMMARY' }
  if (type === 'replay' && (state.phase === 'GAME_OVER' || state.phase === 'SUMMARY'))
    return enterIntro(config, state, {
      shuffleQuestions: true,
      shuffleChoices: true,
      random,
      incrementGen: true,
    })
  return state
}

module.exports = {
  createDuelQuizState,
  reduceDuelQuiz,
  calculateDuelDamage: rules.calculateDuelDamage,
  comboLabelForStreak: rules.comboLabelForStreak,
  DUEL_AVATARS: rules.DUEL_AVATARS,
}
