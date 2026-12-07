import React from 'react'
import { useGameSocket } from '../../../../hooks/use-game-socket.js'
import { ConnectionError } from './shared.jsx'
export function WordCloudRenderer({ element, isPresenting }) {
  const cloudConfig = element['word-cloud'] || element
  const gameId = element.id || 'word-cloud'
  const socketOptions = React.useMemo(
    () => ({
      gameType: 'word-cloud',
      options: {
        prompt: cloudConfig.prompt || 'Word Cloud',
        maxPhraseLength: cloudConfig.maxPhraseLength || 40,
        maxSubmissionsPerPlayer: cloudConfig.maxSubmissionsPerPlayer || 5,
        displayLimit: cloudConfig.displayLimit || 50,
        moderationRequired: cloudConfig.moderationRequired === true,
      },
    }),
    [
      cloudConfig.displayLimit,
      cloudConfig.maxPhraseLength,
      cloudConfig.maxSubmissionsPerPlayer,
      cloudConfig.moderationRequired,
      cloudConfig.prompt,
    ]
  )
  const socketResult = useGameSocket(
    isPresenting ? gameId : null,
    isPresenting ? 'presenter' : null,
    'host',
    socketOptions
  )
  const { emit, gameState, isConnected, joinError, downloadResultsCsv } = socketResult
  const entries = gameState?.entries || []
  const pendingEntries = Array.isArray(gameState?.pendingEntries) ? gameState.pendingEntries : []
  const maxCount = Math.max(1, ...entries.map((entry) => entry.count || 0))

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: '100%',
        maxWidth: 420,
        alignItems: 'center',
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 'bold', color: 'white', textAlign: 'center' }}>
        {cloudConfig.prompt || 'Word Cloud'}
      </div>
      <ConnectionError message={joinError} />
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: 120,
        }}
      >
        {entries.length === 0 && (
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>
            Waiting for submissions…
          </span>
        )}
        {entries.slice(0, cloudConfig.displayLimit || 50).map((entry) => {
          const size = 12 + Math.round(((entry.count || 1) / maxCount) * 18)
          return (
            <span
              key={entry.text}
              style={{
                color: element.accentColor || '#6366f1',
                fontSize: size,
                fontWeight: 800,
                lineHeight: 1,
                padding: '3px 6px',
              }}
            >
              {entry.text}
            </span>
          )
        })}
      </div>
      {isPresenting && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginTop: 4,
          }}
        >
          <button
            type="button"
            onClick={() => emit?.('game-word-cloud-start', { gameId })}
            disabled={!isConnected}
            style={{
              background: element.accentColor || '#6366f1',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              padding: '6px 12px',
              minHeight: 24,
              fontSize: 11,
              fontWeight: 'bold',
            }}
          >
            {isConnected ? 'Start cloud' : 'Connecting…'}
          </button>
          <button
            type="button"
            onClick={() => emit?.('game-word-cloud-reveal', { gameId })}
            disabled={!isConnected}
            style={{
              background: 'rgba(255,255,255,0.16)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.24)',
              borderRadius: 8,
              padding: '6px 12px',
              minHeight: 24,
              fontSize: 11,
              fontWeight: 'bold',
            }}
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => emit?.('game-word-cloud-clear', { gameId })}
            disabled={!isConnected}
            style={{
              background: 'rgba(239,68,68,0.2)',
              color: 'white',
              border: '1px solid rgba(239,68,68,0.35)',
              borderRadius: 8,
              padding: '6px 12px',
              minHeight: 24,
              fontSize: 11,
              fontWeight: 'bold',
            }}
          >
            Clear
          </button>
          <button
            type="button"
            data-testid="word-cloud-export-csv"
            aria-label="Export word cloud results CSV"
            onClick={() => Promise.resolve(downloadResultsCsv?.()).catch(() => {})}
            style={{
              background: 'rgba(255,255,255,0.16)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.24)',
              borderRadius: 8,
              padding: '6px 12px',
              minHeight: 24,
              fontSize: 11,
              fontWeight: 'bold',
            }}
          >
            Export
          </button>
        </div>
      )}
      {isPresenting && pendingEntries.length > 0 && (
        <div
          data-testid="word-cloud-moderation-queue"
          style={{
            width: '100%',
            maxHeight: 110,
            overflowY: 'auto',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.18)',
            background: 'rgba(0,0,0,0.28)',
            padding: '6px 8px',
          }}
        >
          <div
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: 'rgba(255,255,255,0.75)',
              marginBottom: 4,
            }}
          >
            Pending moderation ({pendingEntries.length})
          </div>
          <ul
            role="list"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {pendingEntries.map((entry) => (
              <li
                key={entry.text}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: 11,
                  color: 'white',
                }}
              >
                <span
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {entry.text}
                </span>
                <span style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    aria-label={`Approve ${entry.text}`}
                    disabled={!isConnected}
                    onClick={() => emit?.('game-word-cloud-approve', { gameId, text: entry.text })}
                    style={{
                      background: 'rgba(34,197,94,0.25)',
                      color: 'white',
                      border: '1px solid rgba(34,197,94,0.5)',
                      borderRadius: 6,
                      padding: '3px 8px',
                      minHeight: 24,
                      fontSize: 10,
                      fontWeight: 600,
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    aria-label={`Reject ${entry.text}`}
                    disabled={!isConnected}
                    onClick={() => emit?.('game-word-cloud-reject', { gameId, text: entry.text })}
                    style={{
                      background: 'rgba(239,68,68,0.25)',
                      color: 'white',
                      border: '1px solid rgba(239,68,68,0.5)',
                      borderRadius: 6,
                      padding: '3px 8px',
                      minHeight: 24,
                      fontSize: 10,
                      fontWeight: 600,
                    }}
                  >
                    Reject
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', textAlign: 'center' }}>
        {gameState?.totalSubmissions || 0} submission{gameState?.totalSubmissions === 1 ? '' : 's'}{' '}
        · aggregate only
      </div>
    </div>
  )
}
