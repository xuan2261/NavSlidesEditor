const DUEL_AVATARS = Object.freeze(['svg:knight-a', 'svg:knight-b', 'svg:mech-a', 'svg:mech-b'])
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const NAMED_RE = /^[a-z]{3,20}$/i

function safeColor(color, fallback = '#00b4d8') {
  if (typeof color !== 'string') return fallback
  const trimmed = color.trim()
  return HEX_RE.test(trimmed) || NAMED_RE.test(trimmed) ? trimmed : fallback
}

function getDuelAvatarElements(avatarId, color) {
  const c = safeColor(color)
  const id = DUEL_AVATARS.includes(avatarId) ? avatarId : DUEL_AVATARS[0]
  const bg = { fill: '#0f172a', stroke: c, 'stroke-width': '3' }
  const helm = { fill: '#1e293b', stroke: c, 'stroke-width': '2' }
  if (id === 'svg:knight-a')
    return [
      ['path', { d: 'M16 14 L40 6 L64 14 V42 C64 58 40 72 40 72 C40 72 16 58 16 42 Z', ...bg }],
      ['polygon', { points: '40,10 34,22 46,22', fill: c }],
      ['path', { d: 'M26 26 H54 V46 L40 58 L26 46 Z', ...helm }],
      ['rect', { x: '30', y: '34', width: '20', height: '5', rx: '2', fill: c }],
      ['line', { x1: '40', y1: '26', x2: '40', y2: '54', stroke: c, 'stroke-width': '2' }],
    ]
  if (id === 'svg:knight-b')
    return [
      ['polygon', { points: '24,10 56,10 70,24 70,56 56,70 24,70 10,56 10,24', ...bg }],
      ['polygon', { points: '18,22 28,28 24,38', fill: c }],
      ['polygon', { points: '62,22 52,28 56,38', fill: c }],
      ['polygon', { points: '28,22 52,22 56,48 40,62 24,48', ...helm }],
      ['polygon', { points: '29,34 40,40 51,34 49,39 40,45 31,39', fill: c }],
    ]
  if (id === 'svg:mech-a')
    return [
      ['polygon', { points: '40,6 68,22 68,58 40,74 12,58 12,22', ...bg }],
      ['line', { x1: '40', y1: '6', x2: '40', y2: '20', stroke: c, 'stroke-width': '3' }],
      ['rect', { x: '22', y: '22', width: '36', height: '30', rx: '6', ...helm }],
      ['rect', { x: '26', y: '31', width: '28', height: '9', rx: '3', fill: c }],
      ['rect', { x: '32', y: '45', width: '16', height: '4', rx: '2', fill: c }],
      ['circle', { cx: '26', cy: '60', r: '3', fill: c }],
      ['circle', { cx: '54', cy: '60', r: '3', fill: c }],
    ]
  return [
    ['rect', { x: '10', y: '12', width: '60', height: '56', rx: '12', ...bg }],
    ['rect', { x: '6', y: '28', width: '8', height: '24', rx: '3', fill: c }],
    ['rect', { x: '66', y: '28', width: '8', height: '24', rx: '3', fill: c }],
    ['polygon', { points: '24,20 56,20 60,52 20,52', ...helm }],
    ['circle', { cx: '32', cy: '36', r: '5', fill: c }],
    ['circle', { cx: '48', cy: '36', r: '5', fill: c }],
    ['rect', { x: '30', y: '56', width: '20', height: '5', rx: '2', fill: c }],
  ]
}

function renderDuelAvatarSvg(avatarId, color) {
  const body = getDuelAvatarElements(avatarId, color)
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => `${k}="${String(v)}"`)
          .join(' ')}/>`
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">${body}</svg>`
}

function calculateDuelDamage({ baseDamage, isHard = false, streak = 1 }) {
  const base = Number.isFinite(baseDamage) && baseDamage > 0 ? baseDamage : 0
  let raw = isHard ? base * 1.5 : base
  if (streak >= 2) raw *= 1.5
  return Math.floor(Math.min(raw, base * 2.25) / 10) * 10
}

function comboLabelForStreak(streak) {
  if (!Number.isFinite(streak) || streak < 2) return ''
  if (streak === 2) return 'Double Strike'
  if (streak === 3) return 'Triple Strike'
  return `${streak}x Strike`
}

function shuffleList(items, random = Math.random) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function buildDuelDeck(config, { shuffleQuestions, shuffleChoices, random }) {
  const reserve = Array.isArray(config.reserveQuestions) ? config.reserveQuestions : []
  const mainIds = config.questions.map((q) => q.id)
  const reserveIds = reserve.map((q) => q.id)
  const choiceOrders = {}
  for (const q of [...config.questions, ...reserve]) {
    const ids = (q.options || []).map((opt) => opt.id)
    choiceOrders[q.id] = shuffleChoices ? shuffleList(ids, random) : ids
  }
  return {
    questionOrder: shuffleQuestions ? shuffleList(mainIds, random) : mainIds,
    reserveOrder: shuffleQuestions ? shuffleList(reserveIds, random) : reserveIds,
    choiceOrders,
  }
}

function findDuelQuestion(config, questionId) {
  if (!questionId) return null
  const main = Array.isArray(config.questions) ? config.questions : []
  const reserve = Array.isArray(config.reserveQuestions) ? config.reserveQuestions : []
  return main.find((q) => q.id === questionId) || reserve.find((q) => q.id === questionId) || null
}

function createDuelBaseFields(config) {
  const [t0, t1] = config.teams
  return {
    questionCursor: 0,
    reserveCursor: 0,
    suddenDeath: false,
    suddenDeathRound: 0,
    activeTeamIndex: 0,
    hp: { [t0.id]: config.hp, [t1.id]: config.hp },
    streaks: { [t0.id]: 0, [t1.id]: 0 },
    currentQuestionId: null,
    questionStartedAt: null,
    deadline: null,
    paused: false,
    pausedRemainingMs: null,
    lastTurn: null,
    history: [],
    winnerId: null,
    endReason: null,
  }
}

function duelCounterText(state) {
  return state.suddenDeath
    ? `Sudden Death — Câu ${state.reserveCursor + 1}/${state.reserveOrder.length}`
    : `Câu ${state.questionCursor + 1}/${state.questionOrder.length}`
}

function orderedDuelOptions(question, state) {
  const ids = state.choiceOrders[question.id] || question.options.map((opt) => opt.id)
  return ids.map((id) => question.options.find((opt) => opt.id === id)).filter(Boolean)
}

function summarizeDuelHistory(config, history) {
  const totals = config.teams.map((t) => {
    const turns = history.filter((h) => h.teamId === t.id)
    const correct = turns.filter((h) => h.correct).length
    return `${t.name}: ${correct} Đúng / ${turns.length - correct} Sai`
  })
  const rows = history.map((turn, i) => {
    const team = config.teams.find((t) => t.id === turn.teamId)
    return [
      `${i + 1}. ${turn.prompt}`,
      team ? team.name : turn.teamId,
      turn.correct ? 'Đúng' : turn.timedOut ? 'Hết giờ' : 'Sai',
      `${(turn.elapsedMs / 1000).toFixed(1)}s`,
      turn.damage > 0 ? `-${turn.damage} HP` : '0',
    ]
  })
  return { totals, rows }
}

module.exports = {
  DUEL_AVATARS,
  safeColor,
  getDuelAvatarElements,
  renderDuelAvatarSvg,
  calculateDuelDamage,
  comboLabelForStreak,
  shuffleList,
  buildDuelDeck,
  findDuelQuestion,
  createDuelBaseFields,
  duelCounterText,
  orderedDuelOptions,
  summarizeDuelHistory,
}
