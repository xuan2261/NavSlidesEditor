const { listen, button } = require('../dom.js')
const rules = require('../../games/duel-quiz-rules.js')
const { createDuelViewHelpers } = require('./duel-quiz-view.js')

const ENTER_CMD = {
  SETUP: 'start',
  INTRO: 'begin-turn',
  TURN_START: 'show-question',
  REVEAL: 'continue',
  ATTACK: 'finish-attack',
  GAME_OVER: 'show-summary',
}

function presentDuelQuiz({ root, config, session, reset, clock }) {
  const doc = root.ownerDocument,
    ui = root.querySelector('[data-ns-game-ui]')
  let dispose = [],
    cancelDeadline,
    cancelTick,
    scheduledKey = null,
    timerEl = null,
    lastRendered = null
  const scoped = {
    getState: session.getState,
    own: (fn) => {
      const rel = session.own(fn)
      dispose.push(typeof rel === 'function' ? rel : fn)
      return rel
    },
  }
  const send = (type, extra = {}) => {
    session.dispatch({ type, generation: session.getState().generation, ...extra })
    if (session.getState() !== lastRendered) render(session.getState())
  }
  const btn = (label, cmd, fn = () => send(cmd), attr) => {
    const b = button(doc, label, cmd)
    if (attr) b.setAttribute(attr, 'true')
    listen(scoped, b, 'click', fn)
    return b
  }
  const { mk, buildHud, buildQuestion, buildSummary } = createDuelViewHelpers({
    doc,
    config,
    scoped,
    send,
    btn,
    clock,
  })
  const clearTimers = () => {
    cancelDeadline?.()
    cancelTick?.()
    cancelDeadline = cancelTick = undefined
    scheduledKey = null
  }
  function buildStage(state) {
    const stage = mk('div', 'ns-duel-stage'),
      [t0, t1] = config.teams
    if (state.phase === 'QUESTION' || state.phase === 'REVEAL')
      timerEl = buildQuestion(state, stage)
    else if (state.phase === 'SUMMARY') buildSummary(state, stage, reset)
    else if (state.phase === 'SETUP') {
      const label = mk('label', 'ns-duel-check')
      const cb = mk('input', '', undefined, { type: 'checkbox', 'data-duel-shuffle': 'true' })
      cb.checked = state.shuffleQuestions
      listen(scoped, cb, 'change', () => send('toggle-shuffle'))
      label.append(cb, mk('span', '', 'Xáo trộn câu hỏi'))
      const info = `${t0.name} vs ${t1.name} • ${config.questions.length} câu hỏi • ${config.hp} HP`
      stage.append(
        mk('h3', '', config.title || 'Duel Quiz'),
        mk('p', '', info),
        label,
        btn('Bắt đầu', 'start')
      )
    } else if (state.phase === 'INTRO') {
      stage.append(
        mk('h3', '', `${t0.name} vs ${t1.name}`),
        mk('p', '', 'Sẵn sàng chiến đấu!'),
        btn('Vào lượt 1', 'begin-turn')
      )
    } else if (state.phase === 'TURN_START') {
      const who = `Lượt của ${config.teams[state.activeTeamIndex].name}`
      stage.append(
        mk('p', '', rules.duelCounterText(state)),
        mk('h3', '', who),
        btn('Hiện câu hỏi', 'show-question')
      )
    } else if (state.phase === 'ATTACK' && state.lastTurn) {
      const t = state.lastTurn
      const a = config.teams.find((x) => x.id === t.attackerId),
        d = config.teams.find((x) => x.id === t.defenderId)
      const msg = t.damage > 0 ? `${a.name} tấn công ${d.name}!` : `${a.name} không gây sát thương.`
      stage.append(
        mk('p', '', msg),
        mk('output', 'ns-duel-damage', t.damage > 0 ? `-${t.damage} HP` : '0 HP', {
          'data-duel-damage': 'true',
        })
      )
      if (t.comboLabel)
        stage.append(mk('span', 'ns-duel-combo', t.comboLabel, { 'data-duel-combo': 'true' }))
      stage.append(btn('Lượt tiếp', 'finish-attack', undefined, 'data-duel-finish-attack'))
    } else if (state.phase === 'GAME_OVER') {
      const w = config.teams.find((t) => t.id === state.winnerId),
        actions = mk('div', 'ns-game-controls')
      actions.append(btn('Xem tổng kết', 'show-summary'), btn('Chơi lại', 'replay'))
      const score = `${t0.name}: ${state.hp[t0.id]} HP • ${t1.name}: ${state.hp[t1.id]} HP`
      stage.append(
        mk('h3', '', w ? `${w.name} chiến thắng!` : 'Hòa!', { 'data-duel-winner': 'true' }),
        mk('p', '', score),
        actions
      )
    }
    return stage
  }
  root.setAttribute('tabindex', '0')
  listen(session, root, 'keydown', (event) => {
    const state = session.getState()
    if (event.key === 'Escape') {
      if (doc.activeElement && root.contains(doc.activeElement)) doc.activeElement.blur()
      return root.blur()
    }
    if (state.phase === 'QUESTION') {
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault()
        return send('toggle-pause')
      }
      if (!state.paused && ['1', '2', '3', '4'].includes(event.key)) {
        const b = root.querySelector(`[data-duel-choice-index="${Number(event.key) - 1}"]`)
        if (b?.dataset.optionId) {
          event.preventDefault()
          send('answer', { optionId: b.dataset.optionId })
        }
        return
      }
    }
    if (event.key === 'Enter') {
      const cmd = ENTER_CMD[state.phase],
        tgt = event.target
      if (!cmd || tgt?.tagName === 'INPUT') return
      if (tgt?.tagName === 'BUTTON' && tgt.dataset.nsCommand && tgt.dataset.nsCommand !== cmd)
        return
      event.preventDefault()
      send(cmd)
    }
  })
  session.own(() => {
    clearTimers()
    for (const fn of dispose.splice(0)) fn()
    ui.replaceChildren()
    delete root.dataset.duelTheme
    delete root.dataset.duelPhase
    root.removeAttribute('tabindex')
  })
  function schedule(state) {
    if (state.phase !== 'QUESTION' || state.paused || state.deadline === null) return clearTimers()
    const key = `${state.generation}:${state.questionCursor}:${state.reserveCursor}:${state.deadline}`
    if (scheduledKey === key) return
    clearTimers()
    scheduledKey = key
    const due = state.deadline
    const fire = () =>
      due - clock.now() > 0
        ? (cancelDeadline = session.schedule(fire, due - clock.now()))
        : send('timeout')
    cancelDeadline = session.schedule(fire, Math.max(0, due - clock.now()))
    const tick = () => {
      if (timerEl) timerEl.textContent = `${Math.max(0, Math.ceil((due - clock.now()) / 1000))}s`
      if (clock.now() < due) cancelTick = session.schedule(tick, Math.min(250, due - clock.now()))
    }
    tick()
  }
  function render(state) {
    lastRendered = state
    const theme = config.theme || 'blueprint'
    root.dataset.duelTheme = theme
    root.dataset.duelPhase = state.phase
    const hadFocus = root.contains(doc.activeElement)
    for (const fn of dispose.splice(0)) fn()
    timerEl = null
    const extra =
      state.phase === 'INTRO' ? ' ns-duel-intro' : state.phase === 'ATTACK' ? ' ns-duel-attack' : ''
    const arena = mk('div', `ns-duel-arena${extra}`, undefined, {
      'data-duel-theme': theme,
      'data-duel-phase': state.phase,
    })
    arena.append(buildHud(state), buildStage(state))
    ui.replaceChildren(arena)
    if (hadFocus && !root.contains(doc.activeElement)) root.focus()
    schedule(state)
  }
  return { render }
}

module.exports = { presentDuelQuiz }
