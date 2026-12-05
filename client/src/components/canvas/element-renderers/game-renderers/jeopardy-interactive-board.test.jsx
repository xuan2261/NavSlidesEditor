import React from 'react'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { InteractiveJeopardyBoard } from './jeopardy-interactive-board.jsx'
import { JEOPARDY_STANDARD_ELEMENT } from '../../../../../../tests/e2e/education/fixtures/game-configs.js'
import { normalizeGameConfig } from 'revealjs-shared'

let currentSocketEvent = null
const mockUseGameSocket = vi.fn((_id, _name, _role) => ({
  lastEvent: currentSocketEvent,
}))

vi.mock('../../../../hooks/use-game-socket.js', () => ({
  useGameSocket: (...args) => mockUseGameSocket(...args),
}))

describe('InteractiveJeopardyBoard — Production Consumer Scoring & Sequence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentSocketEvent = null
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createJeopardyElement(overrides = {}) {
    return {
      ...normalizeGameConfig(JEOPARDY_STANDARD_ELEMENT, 'jeopardy'),
      showTimer: false,
      timerDuration: 0,
      teams: [{ id: 'team-a', name: 'Team Alpha', color: '#3b82f6' }],
      ...overrides,
    }
  }

  it('floors an incorrect answer at zero then awards a correct answer with negativePoints enabled', async () => {
    const elementWithNeg = createJeopardyElement({ negativePoints: true })
    render(<InteractiveJeopardyBoard element={elementWithNeg} />)

    // Select Team Alpha via team score button
    const teamABtn = screen.getAllByRole('button', { name: /Select Team Alpha/i })[0]
    fireEvent.click(teamABtn)

    // Click World History 100 pt cell
    const cell100 = screen.getByRole('button', { name: /World History, 100 points/i })
    fireEvent.click(cell100)

    // Reveal answer and click ✗ Wrong
    fireEvent.click(screen.getByRole('button', { name: /Reveal Answer/i }))
    const wrongBtn = await screen.findByRole('button', { name: /Wrong/i })
    fireEvent.click(wrongBtn)

    // Modal auto-closes after 800ms, returning to main board
    await waitFor(
      () => {
        expect(screen.queryByTestId('game-score')).not.toBeNull()
      },
      { timeout: 3000 }
    )

    // At 0 points, incorrect answer clamps at 0 (zero-floor)
    expect(screen.getAllByTestId('game-score')[0].textContent).toBe('0')

    // Next question: Click 200 pt cell
    const cell200 = screen.getByRole('button', { name: /World History, 200 points/i })
    fireEvent.click(cell200)

    fireEvent.click(screen.getByRole('button', { name: /Reveal Answer/i }))
    const correctBtn = await screen.findByRole('button', { name: /Correct/i })
    fireEvent.click(correctBtn)

    await waitFor(
      () => {
        expect(screen.queryByTestId('game-score')).not.toBeNull()
      },
      { timeout: 3000 }
    )

    expect(screen.getAllByTestId('game-score')[0].textContent).toBe('200')
  })

  it('applies multi-team answer-result socket event once without triggering an activeTeam render loop', async () => {
    const multiTeamElement = createJeopardyElement({
      teams: [
        { id: 'team-a', name: 'Team Alpha', color: '#3b82f6' },
        { id: 'team-b', name: 'Team Beta', color: '#10b981' },
      ],
    })
    const { rerender } = render(<InteractiveJeopardyBoard element={multiTeamElement} />)

    // Wait for lazy useGameSocket hook to mount
    await waitFor(() => {
      expect(mockUseGameSocket).toHaveBeenCalled()
    })

    // Select Team Alpha first, then emit an answer-result event
    fireEvent.click(screen.getAllByRole('button', { name: /Select Team Alpha/i })[0])
    const callsBeforeEvent = mockUseGameSocket.mock.calls.length

    currentSocketEvent = {
      type: 'answer-result',
      teamId: 'team-a',
      correct: true,
      points: 100,
    }
    rerender(<InteractiveJeopardyBoard element={multiTeamElement} />)

    await waitFor(() => {
      expect(screen.getAllByTestId('game-score')[0].textContent).toBe('100')
    })

    // Allow any stray re-renders to settle and verify render count stayed bounded
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getAllByTestId('game-score')[0].textContent).toBe('100')
    expect(screen.getAllByTestId('game-score')[1].textContent).toBe('0')
    expect(mockUseGameSocket.mock.calls.length - callsBeforeEvent).toBeLessThan(10)
  })

  it('restarts the countdown timer cleanly after a previous question timer reaches 0s', async () => {
    vi.useFakeTimers()
    const timedElement = createJeopardyElement({ showTimer: true, timerDuration: 2 })
    render(<InteractiveJeopardyBoard element={timedElement} />)

    // Open first question -> timer starts at 2s and counts down to 0s
    fireEvent.click(screen.getByRole('button', { name: /World History, 100 points/i }))
    expect(screen.getByText('2s')).toBeTruthy()

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('1s')).toBeTruthy()

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('0s')).toBeTruthy()

    // Return to board and open a second question -> timer must restart and tick down again
    fireEvent.click(screen.getByRole('button', { name: '✕' }))
    fireEvent.click(screen.getByRole('button', { name: /World History, 200 points/i }))
    expect(screen.getByText('2s')).toBeTruthy()

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('1s')).toBeTruthy()

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('0s')).toBeTruthy()
  })
})
