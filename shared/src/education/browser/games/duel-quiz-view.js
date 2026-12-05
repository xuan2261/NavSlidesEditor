const { node, listen } = require('../dom.js')
const rules = require('../../games/duel-quiz-rules.js')

const SVG_NS = 'http://www.w3.org/2000/svg'

function avatarSvg(doc, avatarId, color) {
  const svg = doc.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 80 80')
  svg.setAttribute('width', '56')
  svg.setAttribute('height', '56')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'ns-duel-avatar')
  for (const [tag, attrs] of rules.getDuelAvatarElements(avatarId, color)) {
    const child = doc.createElementNS(SVG_NS, tag)
    for (const [k, v] of Object.entries(attrs)) child.setAttribute(k, String(v))
    svg.append(child)
  }
  return svg
}

function createDuelViewHelpers({ doc, config, scoped, send, btn, clock }) {
  const mk = (tag, cls, text, attrs) => node(doc, tag, text, cls ? { class: cls, ...attrs } : attrs)

  function buildHud(state) {
    const hud = mk('div', 'ns-duel-hud')
    const inPlay = ['TURN_START', 'QUESTION', 'REVEAL', 'ATTACK'].includes(state.phase)
    config.teams.forEach((team, idx) => {
      const hit = state.phase === 'ATTACK' && state.lastTurn?.damage > 0
      const role = state.lastTurn?.attackerId === team.id ? ' ns-duel-lunge' : ' ns-duel-hit'
      const active = inPlay && state.activeTeamIndex === idx ? 'true' : 'false'
      const card = mk('div', `ns-duel-team${hit ? role : ''}`, undefined, {
        'data-duel-team-id': team.id,
        'data-duel-active': active,
      })
      const hp = state.hp[team.id] ?? config.hp,
        streak = state.streaks[team.id] ?? 0
      const info = mk('div', 'ns-duel-team-info')
      info.append(
        mk('strong', 'ns-duel-team-name', team.name),
        mk('progress', 'ns-duel-hp-bar', undefined, {
          max: String(config.hp),
          value: String(hp),
          'aria-label': `${team.name} HP`,
        }),
        mk('span', 'ns-duel-hp-text', `${hp} / ${config.hp} HP`, { 'data-duel-hp': team.id })
      )
      const badge = rules.comboLabelForStreak(streak) || (streak > 0 ? `Chuỗi ${streak}` : '')
      if (badge) info.append(mk('span', 'ns-duel-streak', badge, { 'data-duel-streak': team.id }))
      card.append(avatarSvg(doc, team.avatar || rules.DUEL_AVATARS[idx], team.color), info)
      hud.append(card)
    })
    return hud
  }

  function buildQuestion(state, stage) {
    let timerEl = null
    const reveal = state.phase === 'REVEAL'
    const qid = reveal ? state.lastTurn?.questionId : state.currentQuestionId
    const q = rules.findDuelQuestion(config, qid)
    if (!q) return null
    const meta = mk('div', 'ns-duel-meta')
    const teamName = config.teams[state.activeTeamIndex].name
    meta.append(mk('span', '', `${rules.duelCounterText(state)} — ${teamName}`))
    if (config.hardQuestionIds?.includes(q.id))
      meta.append(mk('span', 'ns-duel-hard-badge', 'Câu khó ×1.5', { 'data-duel-hard': 'true' }))
    if (!reveal) {
      const rem = state.paused
        ? (state.pausedRemainingMs ?? 0)
        : Math.max(0, (state.deadline ?? clock.now()) - clock.now())
      const secs = Math.max(0, Math.ceil(rem / 1000))
      const tLabel = state.paused ? `${secs}s (Tạm dừng)` : `${secs}s`
      timerEl = mk('span', 'ns-duel-timer', tLabel, { 'data-duel-timer': 'true', role: 'timer' })
      const pLabel = state.paused ? 'Tiếp tục (Space)' : 'Tạm dừng (Space)'
      meta.append(timerEl, btn(pLabel, 'toggle-pause', undefined, 'data-duel-pause'))
    }
    const choices = mk('div', 'ns-duel-choices')
    rules.orderedDuelOptions(q, state).forEach((opt, i) => {
      const b = mk('button', 'ns-duel-choice', undefined, {
        type: 'button',
        'data-ns-command': 'answer',
        'data-duel-choice-index': String(i),
        'data-option-id': opt.id,
      })
      b.append(mk('span', 'ns-duel-key', String(i + 1)), mk('span', '', opt.text))
      if (reveal) {
        b.disabled = true
        if (opt.id === state.lastTurn.correctOptionId) b.setAttribute('data-duel-correct', 'true')
        if (opt.id === state.lastTurn.optionId) b.setAttribute('data-duel-selected', 'true')
      } else {
        b.disabled = state.paused
        listen(scoped, b, 'click', () => send('answer', { optionId: opt.id }))
      }
      choices.append(b)
    })
    stage.append(meta, mk('h4', 'ns-duel-prompt', q.prompt), choices)
    if (reveal && state.lastTurn) {
      const t = state.lastTurn
      const verdict = t.timedOut
        ? 'Hết giờ! Mất lượt.'
        : t.correct
          ? 'Chính xác!'
          : 'Chưa chính xác!'
      const exp = t.explanation || 'Không có giải thích bổ sung.'
      stage.append(
        mk('p', 'ns-duel-verdict', verdict, { role: 'status' }),
        mk('div', 'ns-duel-explanation', exp, { 'data-duel-explanation': 'true' }),
        btn('Tiếp (Enter)', 'continue', undefined, 'data-duel-continue')
      )
    }
    return timerEl
  }

  function buildSummary(state, stage, reset) {
    const { totals, rows } = rules.summarizeDuelHistory(config, state.history)
    const tot = mk('div', 'ns-duel-totals'),
      table = mk('table', 'ns-duel-summary-table'),
      thead = mk('thead'),
      hr = mk('tr'),
      tbody = mk('tbody')
    for (const line of totals) tot.append(mk('span', '', line))
    for (const h of ['Câu', 'Đội', 'Kết quả', 'Thời gian', 'Sát thương']) hr.append(mk('th', '', h))
    thead.append(hr)
    for (const r of rows) {
      const tr = mk('tr')
      for (const c of r) tr.append(mk('td', '', c))
      tbody.append(tr)
    }
    table.append(thead, tbody)
    const actions = mk('div', 'ns-game-controls')
    actions.append(btn('Chơi lại', 'replay'), btn('Thoát về đầu trận', 'reset', reset))
    stage.append(mk('h3', '', 'Tổng kết trận đấu'), tot, table, actions)
  }

  return { mk, buildHud, buildQuestion, buildSummary }
}

module.exports = { createDuelViewHelpers }
