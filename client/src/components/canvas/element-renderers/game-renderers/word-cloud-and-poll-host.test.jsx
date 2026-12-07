import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const socketMock = vi.hoisted(() => ({
  calls: [],
  value: {
    emit: vi.fn(),
    isConnected: true,
    joinError: null,
    downloadResultsCsv: vi.fn(),
    gameState: null,
  },
}))

vi.mock('../../../../hooks/use-game-socket.js', () => ({
  useGameSocket: (...args) => {
    socketMock.calls.push(args)
    return socketMock.value
  },
}))

import { WordCloudRenderer } from './word-cloud.jsx'
import { PollRenderer } from './poll.jsx'
import { downloadGameResultsCsv } from '../../../../utils/download-game-results-csv.js'
import { createGameConnection } from '../../../../../../shared/src/education/browser/game-connection.js'
import { validLiveSnapshot } from '../../../../../../shared/src/education/live-player-validation.js'

describe('host word cloud moderation, poll controls, and CSV download', () => {
  beforeEach(() => {
    socketMock.calls.length = 0
    socketMock.value = {
      emit: vi.fn(),
      isConnected: true,
      joinError: null,
      downloadResultsCsv: vi.fn(),
      gameState: null,
    }
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('downloads results CSV using x-host-capability header without leaking capability in URL or DOM', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: vi.fn().mockResolvedValue(new Blob(['game_id\r\n'], { type: 'text/csv' })),
    })
    vi.stubGlobal('fetch', fetchMock)
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv-1')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const anchors = []
    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const node = originalCreateElement(tag)
      if (tag === 'a') {
        node.click = vi.fn()
        anchors.push(node)
      }
      return node
    })

    const secret = 'host-secret-capability-999'
    await expect(downloadGameResultsCsv('game/one?x=1', secret)).resolves.toBe(true)

    expect(fetchMock).toHaveBeenCalledWith('/api/games/game%2Fone%3Fx%3D1/results.csv', {
      headers: { 'x-host-capability': secret },
    })
    expect(fetchMock.mock.calls[0][0]).not.toContain(secret)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(anchors).toHaveLength(1)
    expect(anchors[0].href).toBe('blob:csv-1')
    expect(anchors[0].download).toBe('results-game_one_x_1.csv')
    expect(anchors[0].outerHTML).not.toContain(secret)
    expect(anchors[0].click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv-1')
    expect(document.body.innerHTML).not.toContain(secret)

    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 })
    await expect(downloadGameResultsCsv('game/one?x=1', null)).rejects.toThrow(/403/)
    expect(fetchMock).toHaveBeenLastCalledWith('/api/games/game%2Fone%3Fx%3D1/results.csv', {
      headers: {},
    })
    expect(createObjectURL).toHaveBeenCalledTimes(1)
  })

  it('exposes getHostCapability only for host role on createGameConnection', async () => {
    const handlers = new Map()
    const socket = {
      connected: true,
      on: (event, fn) => handlers.set(event, fn),
      off: vi.fn(),
      emit: vi.fn(),
      disconnect: vi.fn(),
    }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ hostCapability: 'cap-from-server' }),
    })

    const hostConn = createGameConnection({
      socket,
      owned: true,
      gameId: 'cloud-1',
      playerName: 'Presenter',
      role: 'host',
      options: { gameType: 'word-cloud', options: { prompt: 'Ideas' } },
      fetch: fetchMock,
    })
    await vi.waitFor(() => {
      expect(hostConn.getHostCapability()).toBe('cap-from-server')
    })
    hostConn.release()

    const playerConn = createGameConnection({
      socket,
      owned: false,
      gameId: 'cloud-1',
      playerName: 'Alice',
      role: 'player',
      options: { hostCapability: 'ignored' },
    })
    expect(playerConn.getHostCapability()).toBeNull()
    playerConn.release()
  })

  it('validates optional wordCloud.pendingEntries in live snapshot validator', () => {
    expect(
      validLiveSnapshot({
        phase: 'active',
        wordCloud: {
          prompt: 'Ideas',
          words: [],
          pendingEntries: [{ text: 'hello', count: 2 }],
        },
      })
    ).toBe(true)
    expect(
      validLiveSnapshot({
        phase: 'active',
        wordCloud: {
          prompt: 'Ideas',
          words: [],
          pendingEntries: [{ text: 'bad', count: -1 }],
        },
      })
    ).toBe(false)
  })

  it('forwards moderationRequired, triggers WordCloud CSV export, and dispatches approve/reject', () => {
    socketMock.value.gameState = {
      entries: [{ text: 'approved term', count: 2 }],
      pendingEntries: [
        { text: 'first pending', count: 1 },
        { text: 'second pending', count: 3 },
      ],
      totalSubmissions: 2,
    }

    const element = {
      id: 'wc-1',
      prompt: 'One word',
      moderationRequired: true,
      maxPhraseLength: 30,
      maxSubmissionsPerPlayer: 3,
      displayLimit: 25,
    }

    const preview = render(<WordCloudRenderer element={element} isPresenting={false} />)
    expect(screen.queryByTestId('word-cloud-export-csv')).toBeNull()
    expect(screen.queryByTestId('word-cloud-moderation-queue')).toBeNull()
    preview.unmount()

    render(<WordCloudRenderer element={element} isPresenting={true} />)
    expect(socketMock.calls.at(-1)[3]).toMatchObject({
      gameType: 'word-cloud',
      options: expect.objectContaining({ moderationRequired: true }),
    })

    fireEvent.click(screen.getByTestId('word-cloud-export-csv'))
    expect(socketMock.value.downloadResultsCsv).toHaveBeenCalledTimes(1)

    const queue = screen.getByTestId('word-cloud-moderation-queue')
    expect(queue.textContent).toContain('first pending')
    expect(queue.textContent).toContain('second pending')

    fireEvent.click(screen.getByRole('button', { name: 'Approve first pending' }))
    expect(socketMock.value.emit).toHaveBeenCalledWith('game-word-cloud-approve', {
      gameId: 'wc-1',
      text: 'first pending',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Reject second pending' }))
    expect(socketMock.value.emit).toHaveBeenCalledWith('game-word-cloud-reject', {
      gameId: 'wc-1',
      text: 'second pending',
    })
  })

  it('renders Poll CSV export button only when presenting and invokes downloadResultsCsv', () => {
    const element = {
      id: 'poll-1',
      prompt: 'Favorite color?',
      options: [
        { id: 'a', text: 'Blue' },
        { id: 'b', text: 'Red' },
      ],
    }

    const preview = render(<PollRenderer element={element} isPresenting={false} />)
    expect(screen.queryByTestId('poll-export-csv')).toBeNull()
    preview.unmount()

    render(<PollRenderer element={element} isPresenting={true} />)
    const exportBtn = screen.getByTestId('poll-export-csv')
    expect(exportBtn.getAttribute('aria-label')).toBe('Export poll results CSV')
    fireEvent.click(exportBtn)
    expect(socketMock.value.downloadResultsCsv).toHaveBeenCalledTimes(1)
  })
})
