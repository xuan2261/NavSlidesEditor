import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLivePlayerState } from 'revealjs-shared'
const sockets = vi.hoisted(() => [])
const gameSocketOverride = vi.hoisted(() => ({ current: null }))
vi.mock('socket.io-client', () => ({
  io: () => {
    const handlers = new Map()
    const socket = {
      connected: true,
      on: (name, fn) => handlers.set(name, fn),
      off: vi.fn(),
      emit: vi.fn(),
      disconnect: vi.fn(),
      receive: (name, payload) => handlers.get(name)?.(payload),
    }
    sockets.push(socket)
    return socket
  },
}))
vi.mock('./use-game-socket.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useGameSocket: (...args) =>
      gameSocketOverride.current
        ? gameSocketOverride.current(...args)
        : actual.useGameSocket(...args),
  }
})
import { useGamePlayer } from './use-game-player.js'
const E = { gameId: 'g', roomInstanceId: 'room', generation: 1, roundId: 1 }
function hydrate(socket, extra = {}) {
  const playerId = socket.emit.mock.calls.find(([event]) => event === 'game-join')[1].playerId
  socket.receive('game-session', { ...E, playerId, sessionToken: 'token', gameType: 'quiz' })
  socket.receive('game-round-state', {
    ...E,
    stateVersion: 1,
    gameType: 'quiz',
    phase: 'active',
    question: { id: 'q', kind: 'fill-blank', prompt: 'Planet', points: 10, timeLimit: null },
    ...extra,
  })
}
describe('player hook authoritative lifecycle', () => {
  beforeEach(() => {
    sockets.length = 0
    gameSocketOverride.current = null
    localStorage.clear()
    sessionStorage.clear()
  })
  afterEach(() => {
    gameSocketOverride.current = null
    vi.useRealTimers()
  })
  it('supports typed questions and retains pending state through disconnect, then authoritative retry', async () => {
    const { result, unmount } = renderHook(() => useGamePlayer({ gameId: 'g', playerName: 'Ada' }))
    await act(async () => {})
    const socket = sockets[0]
    act(() => hydrate(socket))
    act(() => result.current.submitAnswer({ text: 'Mars' }))
    expect(result.current.snapshot.pending).not.toBe(null)
    expect(result.current.myScore).toBe(0)
    act(() => socket.receive('disconnect'))
    expect(result.current.isConnected).toBe(false)
    expect(result.current.snapshot.pending).not.toBe(null)
    const command = socket.emit.mock.calls.find(([event]) => event === 'game-answer')[1]
    act(() =>
      socket.receive('game-command-result', {
        ...E,
        stateVersion: 1,
        commandId: command.commandId,
        accepted: false,
        error: 'invalid-answer',
      })
    )
    expect(result.current.snapshot.pending).toBe(null)
    unmount()
    expect(socket.disconnect).toHaveBeenCalledTimes(1)
  })
  it('accepts reconnect submission and absolute score but refuses old generation results', async () => {
    const { result, unmount } = renderHook(() => useGamePlayer({ gameId: 'g', playerName: 'Ada' }))
    await act(async () => {})
    act(() =>
      hydrate(sockets[0], {
        ownSubmission: { answer: { text: 'Earth' }, result: { correct: true, terminal: true } },
        leaderboard: [],
      })
    )
    expect(result.current.answerResult.correct).toBe(true)
    act(() =>
      sockets[0].receive('game-round-state', {
        ...E,
        generation: 2,
        roundId: 0,
        stateVersion: 0,
        phase: 'waiting',
        gameType: 'quiz',
        ownSubmission: null,
      })
    )
    act(() =>
      sockets[0].receive('game-answer-result', {
        ...E,
        stateVersion: 3,
        commandId: 'old',
        accepted: true,
        result: { points: 999 },
      })
    )
    expect(result.current.answerResult).toBe(null)
    expect(result.current.myScore).toBe(0)
    unmount()
  })
  it('re-hydrates the countdown when stateVersion advances with null deadlineRevision', () => {
    vi.useFakeTimers()
    const baseSnapshot = {
      ...createLivePlayerState('g'),
      roomInstanceId: 'room',
      generation: 1,
      roundId: 1,
      deadlineRevision: null,
      connected: true,
      hydrated: true,
      phase: 'active',
    }
    let snapshot = { ...baseSnapshot, stateVersion: 1, timeRemainingMs: 10000 }
    const emit = vi.fn(() => true)
    gameSocketOverride.current = () => ({
      socket: null,
      connection: null,
      snapshot,
      isConnected: true,
      joinError: null,
      gameState: null,
      leaderboard: [],
      players: [],
      lastEvent: null,
      emit,
    })

    const { result, rerender, unmount } = renderHook(() =>
      useGamePlayer({ gameId: 'g', playerName: 'Ada' })
    )
    expect(result.current.timeLeft).toBe(10)

    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.timeLeft).toBe(9)

    snapshot = { ...baseSnapshot, stateVersion: 2, timeRemainingMs: 4000 }
    rerender()
    expect(result.current.timeLeft).toBe(4)

    snapshot = { ...baseSnapshot, stateVersion: 3, timeRemainingMs: null }
    rerender()
    expect(result.current.timeLeft).toBe(null)
    unmount()
  })
})
