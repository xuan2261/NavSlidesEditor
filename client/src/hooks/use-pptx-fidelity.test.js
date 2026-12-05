import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ getPptxFidelity: vi.fn() }))

vi.mock('../utils/api', () => ({ api: { getPptxFidelity: h.getPptxFidelity } }))

import { usePptxFidelity } from './use-pptx-fidelity'

describe('usePptxFidelity', () => {
  beforeEach(() => {
    h.getPptxFidelity.mockReset()
    h.getPptxFidelity.mockResolvedValue({ presentationId: 'deck', exports: {} })
  })

  it('loads fidelity for a package-backed presentation without legacy original metadata', async () => {
    const { result } = renderHook(() =>
      usePptxFidelity({
        id: 'deck',
        pptxSourceAvailable: true,
      })
    )

    await waitFor(() =>
      expect(result.current.contract).toEqual({
        presentationId: 'deck',
        exports: {},
      })
    )
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
    expect(h.getPptxFidelity).toHaveBeenCalledWith('deck')
  })

  it('clears loading and exposes error when fidelity fetch rejects instead of staying stuck loading', async () => {
    h.getPptxFidelity.mockRejectedValueOnce(new Error('Fidelity service unreachable'))
    const { result } = renderHook(() =>
      usePptxFidelity({
        id: 'deck',
        pptxSourceAvailable: true,
        aggregateGeneration: 1,
      })
    )

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.contract).toBeNull()
    expect(result.current.error).toBe('Fidelity service unreachable')
  })

  it('refetches fidelity when presentation.aggregateGeneration advances', async () => {
    h.getPptxFidelity
      .mockResolvedValueOnce({ presentationId: 'deck', aggregateGeneration: 1, exports: {} })
      .mockResolvedValueOnce({
        presentationId: 'deck',
        aggregateGeneration: 2,
        exports: { validatedEdited: { available: true } },
      })

    const { result, rerender } = renderHook(
      ({ generation }) =>
        usePptxFidelity({
          id: 'deck',
          pptxSourceAvailable: true,
          aggregateGeneration: generation,
        }),
      { initialProps: { generation: 1 } }
    )

    await waitFor(() => expect(result.current.contract?.aggregateGeneration).toBe(1))
    rerender({ generation: 2 })
    await waitFor(() => expect(result.current.contract?.aggregateGeneration).toBe(2))
    expect(h.getPptxFidelity).toHaveBeenCalledTimes(2)
  })
})
