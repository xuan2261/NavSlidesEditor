import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../utils/api'
import { usePresentationStore } from '../../stores/presentation-store'
import * as drafts from '../../utils/editor-draft-store'
import { useEditorSaveController } from './use-editor-save-controller'
import {
  oversizedDeck,
  receiptAuthority,
  stubSynchronousReceipt,
} from './editor-save-replay-fixtures'

vi.mock('../../utils/api', () => ({
  api: { updatePresentation: vi.fn(), updateTemplate: vi.fn() },
}))

beforeEach(() => {
  vi.clearAllMocks()
  api.updatePresentation.mockReset()
  localStorage.clear()
  usePresentationStore.setState({ presentation: null, saveConflict: null })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function uncertainPredecessor() {
  const authority = receiptAuthority()
  api.updatePresentation.mockImplementation(async (_id, body) => {
    const saved = authority.save(body)
    if (body.title === 'Uncertain edit') throw new Error('Acknowledgement lost')
    return saved
  })
  stubSynchronousReceipt(authority)
  const owner = renderHook(() => useEditorSaveController({ isTemplate: false }))
  await act(async () => {
    owner.result.current.scheduleSave(oversizedDeck('Uncertain edit'), 0)
    await owner.result.current.flushAndWait()
  })
  expect(owner.result.current.saveStatus).toBe('error')
  await act(async () => {
    owner.result.current.scheduleSave(oversizedDeck('Final edit'), 1500)
  })
  return { ...owner, authority }
}

describe('synchronous save teardown lifetime', () => {
  it('keeps an unsent rebased successor recoverable without automatically sending it during teardown', async () => {
    const { result, unmount, authority } = await uncertainPredecessor()
    await act(async () => {
      result.current.flush({ allowSynchronous: true })
    })
    expect(authority.generation).toBe(2)
    expect(authority.presentation.title).toBe('Uncertain edit')
    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
    const retained = await drafts.readEditorDraft('replay-ordering-deck')
    unmount()

    const recovered = renderHook(() => useEditorSaveController({ isTemplate: false }))
    await act(async () => {
      recovered.result.current.adoptGeneration(authority.generation)
      recovered.result.current.scheduleSave(retained.snapshot, 0, { preserveIdempotencyKey: true })
      await recovered.result.current.flushAndWait()
    })
    expect(recovered.result.current.saveStatus).toBe('saved')
    expect(authority.generation).toBe(3)
    expect(authority.presentation.title).toBe('Final edit')
    expect(await drafts.readEditorDraft('replay-ordering-deck')).toBeNull()
    recovered.unmount()
  })

  it.each(['unmount', 'route reset'])(
    'cancels an explicit drain on %s while transport cleanup is pending',
    async (cancellation) => {
      const { result, unmount, authority } = await uncertainPredecessor()
      let releaseCleanup
      const cleanupPending = new Promise((resolve) => {
        releaseCleanup = resolve
      })
      const clear = drafts.clearEditorDraft
      vi.spyOn(drafts, 'clearEditorDraft').mockImplementationOnce(async (...args) => {
        await cleanupPending
        return clear(...args)
      })
      let drain
      act(() => {
        result.current.flush({ allowSynchronous: true })
        drain = result.current.flushAndWait()
      })
      let drained
      await act(async () => {
        if (cancellation === 'unmount') unmount()
        else result.current.resetForRoute()
        drained = await drain
      })
      expect(drained).toBe(false)
      await act(async () => {
        releaseCleanup()
        await cleanupPending
      })
      expect(authority.generation).toBe(2)
      expect(authority.presentation.title).toBe('Uncertain edit')
      expect(api.updatePresentation).toHaveBeenCalledTimes(1)
      expect((await drafts.readEditorDraft('replay-ordering-deck')).snapshot.title).toBe(
        'Final edit'
      )
      if (cancellation !== 'unmount') unmount()
    }
  )

  it('flushes an oversized (>60 KB) pending save via non-keepalive fetch with Idempotency-Key on route switch', async () => {
    const authority = receiptAuthority()
    const fetchMock = vi.fn(async (_url, { body }) => {
      const saved = authority.save(JSON.parse(body))
      return { ok: true, json: async () => saved }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { result, unmount } = renderHook(() => useEditorSaveController({ isTemplate: false }))
    act(() => {
      result.current.scheduleSave(oversizedDeck('Oversized SPA switch'), 1500)
    })
    await act(async () => {
      result.current.resetForRoute()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/presentations/replay-ordering-deck')
    expect(init.method).toBe('PUT')
    expect(init.keepalive).toBeUndefined()
    const parsed = JSON.parse(init.body)
    expect(parsed.title).toBe('Oversized SPA switch')
    expect(parsed.idempotencyKey).toEqual(expect.any(String))
    expect(init.headers['Idempotency-Key']).toBe(parsed.idempotencyKey)
    expect(authority.presentation.title).toBe('Oversized SPA switch')
    expect(await drafts.readEditorDraft('replay-ordering-deck')).toBeNull()
    unmount()
  })

  it('includes Idempotency-Key header in synchronous XHR and reports false when sync flush fails', () => {
    const sentHeaders = {}
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        open() {}
        setRequestHeader(name, value) {
          sentHeaders[name] = value
        }
        send() {
          throw new Error('Sync XHR blocked during dismissal')
        }
      }
    )

    const { result, unmount } = renderHook(() => useEditorSaveController({ isTemplate: false }))
    act(() => {
      result.current.scheduleSave(oversizedDeck('Blocked sync unload'), 1500)
    })
    let flushed
    act(() => {
      flushed = result.current.flush({ allowSynchronous: true })
    })

    expect(flushed).toBe(false)
    expect(sentHeaders['Content-Type']).toBe('application/json')
    expect(sentHeaders['Idempotency-Key']).toEqual(expect.any(String))
    unmount()
  })
})
