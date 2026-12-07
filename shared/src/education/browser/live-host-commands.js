const commands = Object.freeze({
  'name-picker': { pick: 'game-random', spin: 'game-random', random: 'game-random' },
  'hot-potato': {
    start: 'game-next',
    next: 'game-next',
    nextQuestion: 'game-next',
    reveal: 'game-quiz-reveal',
  },
  quiz: {
    start: 'game-next',
    next: 'game-next',
    nextQuestion: 'game-next',
    reveal: 'game-quiz-reveal',
  },
  poll: {
    start: 'game-poll-start',
    startPoll: 'game-poll-start',
    reveal: 'game-poll-reveal',
    refreshResults: 'game-poll-reveal',
  },
  'word-cloud': {
    start: 'game-word-cloud-start',
    startWordCloud: 'game-word-cloud-start',
    reveal: 'game-word-cloud-reveal',
    refreshWordCloud: 'game-word-cloud-reveal',
    clear: 'game-word-cloud-clear',
    approve: 'game-word-cloud-approve',
    reject: 'game-word-cloud-reject',
  },
  matching: {
    start: 'game-matching-start',
    startMatching: 'game-matching-start',
    reveal: 'game-matching-reveal',
    revealMatching: 'game-matching-reveal',
  },
  'four-corners': {
    start: 'game-fourcorners-start',
    next: 'game-fourcorners-start',
    reveal: 'game-fourcorners-reveal',
  },
  'relay-race': { start: 'game-relay-start', next: 'game-relay-next', pass: 'game-relay-next' },
  'trivia-champ': {
    start: 'game-trivia-start',
    next: 'game-trivia-next',
    reveal: 'game-trivia-reveal',
    bonus: 'game-trivia-bonus',
  },
  scattergories: {
    start: 'game-scatter-start',
    reveal: 'game-scatter-reveal',
    adjudicate: 'game-scatter-adjudicate',
  },
  jeopardy: {
    select: 'game-jeopardy-select',
    wager: 'game-jeopardy-wager',
    reveal: 'game-jeopardy-reveal',
    adjudicate: 'game-jeopardy-adjudicate',
  },
})
const timerEvents = Object.freeze({
  startTimer: 'game-timer-start',
  pauseGame: 'game-timer-pause',
  resumeTimer: 'game-timer-resume',
  stopTimer: 'game-timer-stop',
  addTime: 'game-timer-adjust',
  subTime: 'game-timer-adjust',
})
function eventFor(gameType, action) {
  if (action === 'end') return 'game-end'
  if (action === 'reset' || action === 'replay') return 'game-reset'
  if (action === 'assignTeam') return 'game-team-assign'
  return commands[gameType]?.[action] || null
}
function isHostCommandSupported(gameType, command) {
  return Boolean(eventFor(gameType, command?.action) || timerEvents[command?.action])
}
function dispatchHostCommand(binding, session, command, presenterSocket) {
  if (
    !binding ||
    !session ||
    !isHostCommandSupported(binding.gameType, command) ||
    (command?.gameType && command.gameType !== binding.gameType)
  )
    return false
  const timerEvent = timerEvents[command.action]
  if (timerEvent) {
    if (!presenterSocket?.connected || session.getState().connection !== 'connected') return false
    const payload = { elementId: binding.elementId, effectiveSlideId: binding.effectiveSlideId }
    if (timerEvent === 'game-timer-start') payload.duration = command.duration
    if (timerEvent === 'game-timer-adjust') payload.delta = command.delta
    presenterSocket.emit(timerEvent, payload)
    return true
  }
  const { action, gameType, elementId, effectiveSlideId, ...fields } = command
  return session.dispatch(eventFor(binding.gameType, action), fields)
}
const hostControls = Object.freeze({
  'name-picker': [['pick', 'Pick name']],
  poll: [
    ['startPoll', 'Start poll'],
    ['reveal', 'Reveal results'],
  ],
  'word-cloud': [
    ['startWordCloud', 'Start word cloud'],
    ['reveal', 'Reveal words'],
    ['clear', 'Clear words'],
  ],
  matching: [
    ['startMatching', 'Start matching'],
    ['reveal', 'Reveal matches'],
  ],
  'hot-potato': [
    ['nextQuestion', 'Next question'],
    ['reveal', 'Reveal answer'],
  ],
  quiz: [
    ['nextQuestion', 'Start / next question'],
    ['reveal', 'Reveal answer'],
  ],
  'four-corners': [
    ['start', 'Start / next corners'],
    ['reveal', 'Reveal corners'],
  ],
  'relay-race': [
    ['start', 'Start relay'],
    ['pass', 'Pass baton'],
  ],
  'trivia-champ': [
    ['start', 'Start trivia'],
    ['reveal', 'Reveal answer'],
    ['next', 'Next question'],
  ],
  scattergories: [
    ['start', 'Start letter round'],
    ['reveal', 'Close and review'],
  ],
  jeopardy: [['reveal', 'Reveal answer']],
})
module.exports = { dispatchHostCommand, isHostCommandSupported, eventFor, hostControls }
