export async function downloadGameResultsCsv(gameId, hostCapability) {
  if (!gameId) throw new Error('Game ID is required')
  const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/results.csv`, {
    headers: hostCapability ? { 'x-host-capability': hostCapability } : {},
  })
  if (!response.ok) {
    throw new Error(`Failed to export results CSV (${response.status})`)
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  try {
    const safeId =
      String(gameId)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 120) || 'game'
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = `results-${safeId}.csv`
    anchor.rel = 'noopener'
    anchor.style.display = 'none'
    document.body?.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
  return true
}
