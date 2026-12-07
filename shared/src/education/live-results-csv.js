const HEADER = ['game_id', 'game_type', 'entry_type', 'label', 'value', 'status', 'player']

function escapeCsvField(value) {
  let str = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function resolvePollVoteCount(option, state) {
  const votes = state?.votes
  if (Array.isArray(votes)) {
    let count = 0
    for (const vote of votes) {
      const chosen = typeof vote === 'string' ? vote : vote?.optionId
      if (chosen === option?.id) count += 1
    }
    return count
  }
  if (votes instanceof Map) return Number(votes.get(option?.id) ?? 0)
  if (votes && typeof votes === 'object') return Number(votes[option?.id] ?? 0)
  if (state?.counts instanceof Map) return Number(state.counts.get(option?.id) ?? 0)
  if (state?.counts && typeof state.counts === 'object' && !Array.isArray(state.counts)) {
    return Number(state.counts[option?.id] ?? 0)
  }
  if (typeof option?.votes === 'number') return option.votes
  if (typeof option?.count === 'number') return option.count
  return 0
}

function collectPlayerRows(players) {
  if (players instanceof Map) {
    return [...players.entries()].map(([key, player]) => ({
      id: player?.id || player?.playerId || key || '',
      name: player?.name || player?.playerName || '',
      score: player?.score ?? 0,
    }))
  }
  if (Array.isArray(players)) {
    return players
      .filter((player) => player && typeof player === 'object')
      .map((player) => ({
        id: player.id || player.playerId || '',
        name: player.name || player.playerName || '',
        score: player.score ?? 0,
      }))
  }
  return []
}

function formatLiveGameResultsCsv(room) {
  const gameId = room?.gameId ?? ''
  const gameType = room?.gameType ?? ''
  const config = room?.config || {}
  const state = room?.state || room?.engagement || room?.domain || {}
  const rows = [HEADER]

  if (gameType === 'poll') {
    const options = Array.isArray(config.options) ? config.options : []
    for (const option of options) {
      const label = option?.label || option?.text || option?.id || ''
      rows.push([
        gameId,
        gameType,
        'poll-option',
        label,
        resolvePollVoteCount(option, state),
        '',
        '',
      ])
    }
  }

  if (gameType === 'word-cloud') {
    const counts = Array.isArray(state.counts) ? state.counts : []
    for (const entry of counts) {
      rows.push([
        gameId,
        gameType,
        'word',
        entry?.text ?? '',
        entry?.count ?? 0,
        entry?.status || 'approved',
        '',
      ])
    }
  }

  for (const player of collectPlayerRows(room?.players)) {
    rows.push([gameId, gameType, 'player-score', player.name, player.score, '', player.id])
  }

  return `\uFEFF${rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n')}\r\n`
}

module.exports = { escapeCsvField, formatLiveGameResultsCsv }
