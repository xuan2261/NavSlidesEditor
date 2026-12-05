import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../utils/api'
import { usePresentationStore } from '../../stores/presentation-store'
import { useEditorPersistenceController } from './use-editor-persistence-controller'
import { geometryProjectionFixture } from '../../../../tests/pptx-semantic/geometry-projection-fixture'
import {
  clearEditorDraft,
  createEditorDraft,
  readEditorDraft,
  prepareEditorDraftBaseline,
  writeEditorDraft,
} from '../../utils/editor-draft-store'

vi.mock('../../utils/api', () => ({
  api: {
    getPresentation: vi.fn(),
    getTemplate: vi.fn(),
    restoreSnapshot: vi.fn(),
    updatePresentation: vi.fn(),
    updateTemplate: vi.fn(),
  },
}))

vi.mock('../../utils/editor-draft-store', () => ({
  clearEditorDraft: vi.fn().mockResolvedValue(true),
  createEditorDraft: vi.fn(({ snapshot, isTemplate, attemptId }) => ({
    key: `${isTemplate ? 'template' : 'presentation'}:${snapshot.id}`,
    id: snapshot.id,
    isTemplate,
    snapshot,
    idempotencyKey: snapshot.idempotencyKey || null,
    attemptId,
  })),
  prepareEditorDraftBaseline: vi.fn().mockResolvedValue(false),
  readEditorDraft: vi.fn().mockResolvedValue(null),
  writeEditorDraft: vi.fn().mockResolvedValue(true),
}))

const snapshot = (title, aggregateGeneration = 1, id = 'deck-1') => ({
  id,
  title,
  aggregateGeneration,
  slides: [{ id: 'slide-1', elements: [] }],
})

const flushMicrotasks = async () => {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function useHarness(
  presentationId = 'deck-1',
  onSeedHistory = null,
  onReset = null,
  onSetGridSize = null
) {
  const [presentation, setPresentation] = useState(null)
  const setGridSize = useCallback((value) => onSetGridSize?.(value), [onSetGridSize])
  const seedHistory = useCallback(
    (snapshotValue) => onSeedHistory?.(snapshotValue),
    [onSeedHistory]
  )
  const resetEditorInteraction = useCallback(() => onReset?.(), [onReset])
  const controller = useEditorPersistenceController({
    presentation,
    setPresentation,
    presentationId,
    isTemplate: false,
    setGridSize,
    seedHistory,
    resetEditorInteraction,
  })
  return { controller, presentation, setPresentation }
}

describe('useEditorPersistenceController conflict recovery', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    api.updatePresentation.mockReset()
    api.updateTemplate.mockReset()
    readEditorDraft.mockReset().mockResolvedValue(null)
    prepareEditorDraftBaseline.mockReset().mockResolvedValue(false)
    clearEditorDraft.mockReset().mockResolvedValue(true)
    usePresentationStore.setState({ saveConflict: null, presentation: null, loading: true })
    api.getPresentation.mockResolvedValue(snapshot('Remote', 1))
    api.restoreSnapshot.mockReset().mockResolvedValue(snapshot('Restored', 3))
  })

  it('keeps native import geometry through save, reopen, and snapshot restoration', async () => {
    const imported = {
      ...snapshot('Native import'),
      resolution: { width: 720, height: 540 },
      _pptxMeta: {
        originalSize: { width: 9144000, height: 6858000 },
        geometryPolicy: 'native-aspect-v1',
      },
      slides: [
        {
          id: 'slide-1',
          elements: [
            {
              id: 'edge',
              type: 'shape',
              shape: 'rect',
              x: 640,
              y: 490,
              width: 80,
              height: 50,
            },
          ],
        },
      ],
    }
    const seedHistory = vi.fn()
    api.getPresentation.mockResolvedValue(imported)
    api.updatePresentation.mockImplementation(async (_id, body) => ({
      ...body,
      aggregateGeneration: 2,
    }))
    const first = renderHook(() => useHarness('deck-1', seedHistory))
    await flushMicrotasks()
    expect(first.result.current.presentation.resolution).toEqual(imported.resolution)
    expect(first.result.current.presentation.slides[0].elements).toEqual(
      imported.slides[0].elements
    )
    act(() =>
      first.result.current.setPresentation({
        ...first.result.current.presentation,
        title: 'Saved native import',
      })
    )
    act(() => first.result.current.controller.handleManualSave())
    await flushMicrotasks()
    const saved = api.updatePresentation.mock.calls[0][1]
    expect(saved.resolution).toEqual(imported.resolution)
    expect(saved._pptxMeta).toEqual(imported._pptxMeta)
    expect(saved.slides[0].elements).toEqual(imported.slides[0].elements)
    first.unmount()

    api.getPresentation.mockResolvedValue({ ...saved, aggregateGeneration: 2 })
    const reopened = renderHook(() => useHarness('deck-1', seedHistory))
    await flushMicrotasks()
    expect(reopened.result.current.presentation.resolution).toEqual(imported.resolution)
    expect(reopened.result.current.presentation._pptxMeta).toEqual(imported._pptxMeta)
    api.restoreSnapshot.mockResolvedValue({ ...imported, aggregateGeneration: 3 })
    await act(async () => reopened.result.current.controller.restorePresentation('native-snapshot'))
    expect(reopened.result.current.presentation.resolution).toEqual(imported.resolution)
    expect(reopened.result.current.presentation._pptxMeta).toEqual(imported._pptxMeta)
    expect(reopened.result.current.presentation.slides[0].elements).toEqual(
      imported.slides[0].elements
    )
    expect(seedHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({
        resolution: imported.resolution,
        _pptxMeta: imported._pptxMeta,
      })
    )
    reopened.unmount()
  })

  it('decides recovery and exposes the editor before invoking slow optional preparation', async () => {
    let finishRead
    let finishPreparation
    const draft = { snapshot: snapshot('Interrupted local edit') }
    api.getPresentation.mockResolvedValue({
      ...geometryProjectionFixture(),
      id: 'deck-1',
      title: 'Source-backed remote',
      aggregateGeneration: 1,
    })
    readEditorDraft.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve
        })
    )
    const { result, unmount } = renderHook(() => useHarness())
    prepareEditorDraftBaseline.mockImplementation(() => {
      // Assert at invocation, not only after its async tail: capture/normalize
      // in the real function happens synchronously before the first await.
      expect(result.current.controller.loading).toBe(false)
      expect(result.current.controller.saveRecovery).toBe(draft)
      return new Promise((resolve) => {
        finishPreparation = resolve
      })
    })
    await flushMicrotasks()
    expect(readEditorDraft).toHaveBeenCalledWith('deck-1', false)
    expect(result.current.controller.loading).toBe(true)
    expect(prepareEditorDraftBaseline).not.toHaveBeenCalled()
    await act(async () => finishRead(draft))
    expect(result.current.controller.loading).toBe(false)
    expect(result.current.controller.saveRecovery).toBe(draft)
    expect(prepareEditorDraftBaseline).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTimeAsync(0))
    expect(prepareEditorDraftBaseline).toHaveBeenCalledOnce()
    expect(result.current.controller.loading).toBe(false)
    expect(result.current.presentation.title).toBe('Source-backed remote')
    const isCurrent = prepareEditorDraftBaseline.mock.calls[0][2]
    expect(isCurrent()).toBe(true)
    act(() =>
      result.current.setPresentation({ ...result.current.presentation, aggregateGeneration: 2 })
    )
    expect(isCurrent()).toBe(false)
    await act(async () => finishPreparation(false))
    unmount()
  })

  it.each(['source', 'generation', 'route', 'unmount'])(
    'fences deferred preparation after %s changes',
    async (change) => {
      api.getPresentation.mockResolvedValue({
        ...geometryProjectionFixture(),
        id: 'deck-1',
        title: 'Source-backed remote',
        aggregateGeneration: 1,
      })
      const { result, rerender, unmount } = renderHook(({ id }) => useHarness(id), {
        initialProps: { id: 'deck-1' },
      })
      await flushMicrotasks()
      expect(result.current.controller.loading).toBe(false)
      if (change === 'unmount') unmount()
      else if (change === 'route') {
        api.getPresentation.mockReturnValueOnce(new Promise(() => {}))
        rerender({ id: 'deck-2' })
      } else
        act(() =>
          result.current.setPresentation({
            ...result.current.presentation,
            ...(change === 'source' ? { pptxSemantic: {} } : { aggregateGeneration: 2 }),
          })
        )
      await act(async () => vi.advanceTimersByTimeAsync(0))
      expect(prepareEditorDraftBaseline).not.toHaveBeenCalled()
      if (change !== 'unmount') unmount()
    }
  )

  it('exposes an interrupted draft without replacing the loaded remote state', async () => {
    const draft = {
      key: 'presentation:deck-1',
      id: 'deck-1',
      isTemplate: false,
      attemptId: 7,
      idempotencyKey: 'recovery-key',
      snapshot: snapshot('Local recovery', 1),
    }
    draft.snapshot.idempotencyKey = draft.idempotencyKey
    readEditorDraft.mockResolvedValueOnce(draft)

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()

    expect(result.current.presentation.title).toBe('Remote')
    expect(result.current.controller.saveRecovery).toBe(draft)
    expect(api.updatePresentation).not.toHaveBeenCalled()
  })

  it.each(['conflict', 'network'])(
    'settles a pre-restore %s failure before restoration and fences it from the next edit',
    async (failure) => {
      let rejectOldSave
      const stale = Object.assign(new Error('stale generation'), {
        status: 409,
        reason: 'STALE_GENERATION',
        currentGeneration: 3,
      })
      api.updatePresentation
        .mockImplementationOnce(
          () =>
            new Promise((resolve, reject) => {
              rejectOldSave = reject
            })
        )
        .mockImplementation(async (id, body) => {
          if (body.aggregateGeneration !== 3) throw stale
          return { aggregateGeneration: 4 }
        })
      const { result } = renderHook(() => useHarness())
      await flushMicrotasks()
      act(() => result.current.setPresentation(snapshot('Pre-restore in flight', 1)))
      await act(async () => vi.advanceTimersByTimeAsync(1500))
      let pendingRestore
      await act(async () => {
        pendingRestore = result.current.controller.restorePresentation('snapshot-1')
      })
      expect(api.restoreSnapshot).not.toHaveBeenCalled()
      await act(async () => {
        rejectOldSave(failure === 'conflict' ? stale : new Error('old save failed'))
        await pendingRestore
      })
      expect(api.restoreSnapshot).toHaveBeenCalledWith('deck-1', 'snapshot-1')
      act(() =>
        result.current.setPresentation({ ...result.current.presentation, title: 'After restore' })
      )
      await act(async () => vi.advanceTimersByTimeAsync(1500))
      await flushMicrotasks()
      expect(usePresentationStore.getState().saveConflict).toBeNull()
      expect(api.updatePresentation).toHaveBeenLastCalledWith(
        'deck-1',
        expect.objectContaining({ title: 'After restore', aggregateGeneration: 3 })
      )
      expect(result.current.controller.saveStatus).toBe('saved')
    }
  )

  it('does not let an unmounted editor restore dismiss the active editor conflict', async () => {
    const { result, unmount } = renderHook(() => useHarness())
    await flushMicrotasks()
    const oldRestore = result.current.controller.restorePresentation
    unmount()
    usePresentationStore.getState().setSaveConflict(snapshot('Active editor B', 2, 'deck-2'), 3)
    const activeConflict = usePresentationStore.getState().saveConflict
    await act(async () => oldRestore('snapshot-1'))
    expect(usePresentationStore.getState().saveConflict).toBe(activeConflict)
    expect(api.restoreSnapshot).not.toHaveBeenCalled()
  })

  it('discards pre-restore queued edits and saves the next edit against the restored generation', async () => {
    api.updatePresentation.mockResolvedValue({ aggregateGeneration: 4 })
    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Obsolete queued edit', 1)))

    await act(async () => result.current.controller.restorePresentation('snapshot-1'))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(result.current.presentation.title).toBe('Restored')
    expect(api.updatePresentation).not.toHaveBeenCalled()

    act(() =>
      result.current.setPresentation({ ...result.current.presentation, title: 'After restore' })
    )
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-1',
      expect.objectContaining({ title: 'After restore', aggregateGeneration: 3 })
    )
  })

  it('ignores a late restore from the prior editor route', async () => {
    api.getPresentation
      .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
      .mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))
    api.updatePresentation.mockResolvedValue({ aggregateGeneration: 3 })
    const { result, rerender } = renderHook(({ id }) => useHarness(id), {
      initialProps: { id: 'deck-1' },
    })
    await flushMicrotasks()
    const staleRestore = result.current.controller.restorePresentation
    rerender({ id: 'deck-2' })
    await flushMicrotasks()
    await act(async () => staleRestore('snapshot-1'))
    expect(result.current.presentation.title).toBe('Remote B')
    expect(api.restoreSnapshot).not.toHaveBeenCalled()
    act(() => result.current.setPresentation(snapshot('Edited B', 2, 'deck-2')))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-2',
      expect.objectContaining({ title: 'Edited B', aggregateGeneration: 2 })
    )
  })

  it.each(['save settlement', 'restore response', 'restore failure'])(
    'fences an active restore across a route change during %s',
    async (phase) => {
      let releasePending, rejectPending
      const pending = new Promise((resolve, reject) => {
        releasePending = resolve
        rejectPending = reject
      })
      api.getPresentation
        .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
        .mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))
      if (phase === 'save settlement') api.updatePresentation.mockReturnValueOnce(pending)
      else api.restoreSnapshot.mockReturnValueOnce(pending)
      const { result, rerender } = renderHook(({ id }) => useHarness(id), {
        initialProps: { id: 'deck-1' },
      })
      await flushMicrotasks()
      if (phase === 'save settlement') {
        act(() => result.current.setPresentation(snapshot('Outstanding A', 1)))
        await act(async () => vi.advanceTimersByTimeAsync(1500))
      }
      let restoring
      await act(async () => {
        restoring = result.current.controller.restorePresentation('snapshot-1')
      })
      rerender({ id: 'deck-2' })
      await flushMicrotasks()
      act(() =>
        usePresentationStore.getState().setSaveConflict(snapshot('Active B', 2, 'deck-2'), 3)
      )
      const activeConflict = usePresentationStore.getState().saveConflict
      await act(async () => {
        if (phase === 'restore failure') rejectPending(new Error('old restore failed'))
        else
          releasePending(
            phase === 'save settlement' ? { aggregateGeneration: 2 } : snapshot('Restored A', 3)
          )
        expect(await restoring).toBe(false)
      })
      expect(result.current.presentation.title).toBe('Remote B')
      expect(result.current.controller.lastSaveError).toBe('')
      expect(usePresentationStore.getState().saveConflict).toBe(activeConflict)
      if (phase === 'save settlement') expect(api.restoreSnapshot).not.toHaveBeenCalled()
    }
  )

  it('retains the actual recovery draft and local state when restoration fails', async () => {
    const drafts = await vi.importActual('../../utils/editor-draft-store')
    createEditorDraft.mockImplementationOnce(drafts.createEditorDraft)
    writeEditorDraft.mockImplementationOnce(drafts.writeEditorDraft)
    const restoreError = new Error('restore rejected')
    const saveError = Object.assign(new Error('save conflict'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 2,
    })
    api.restoreSnapshot.mockRejectedValueOnce(restoreError)
    api.updatePresentation.mockRejectedValueOnce(saveError)
    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Recoverable local draft', 1)))
    await act(async () => {
      await expect(result.current.controller.restorePresentation('snapshot-1')).rejects.toBe(
        restoreError
      )
    })
    await flushMicrotasks()
    expect(result.current.presentation.title).toBe('Recoverable local draft')
    expect((await drafts.readEditorDraft('deck-1')).snapshot.title).toBe('Recoverable local draft')
    expect(usePresentationStore.getState().saveConflict.local.title).toBe('Recoverable local draft')
    expect(clearEditorDraft).not.toHaveBeenCalled()
    await drafts.clearEditorDraft('deck-1')
  })

  it('adopts a validated-export successor generation for the next save', async () => {
    api.updatePresentation.mockResolvedValueOnce({ aggregateGeneration: 4 })
    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    expect(result.current.controller.endExport).toBeTypeOf('function')

    act(() => result.current.controller.adoptGeneration(3))
    act(() => result.current.setPresentation(snapshot('Post-export edit', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))

    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-1',
      expect.objectContaining({
        title: 'Post-export edit',
        aggregateGeneration: 3,
      })
    )
  })

  it('flushes a queued save before validated export', async () => {
    api.updatePresentation.mockResolvedValueOnce({ aggregateGeneration: 2 })
    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()

    act(() => result.current.setPresentation(snapshot('Local edit', 1)))
    const saved = await act(async () => result.current.controller.flushPendingSave())

    expect(saved).toBe(true)
    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-1',
      expect.objectContaining({ title: 'Local edit' })
    )
  })

  it('fences export generation adoption across route changes', async () => {
    api.getPresentation
      .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
      .mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))
    api.updatePresentation.mockResolvedValueOnce({ aggregateGeneration: 3 })
    const { result, rerender } = renderHook(({ id }) => useHarness(id), {
      initialProps: { id: 'deck-1' },
    })
    await flushMicrotasks()
    const staleAdopt = result.current.controller.adoptGeneration

    rerender({ id: 'deck-2' })
    await flushMicrotasks()
    act(() => staleAdopt(9, 'deck-1'))
    act(() => result.current.setPresentation(snapshot('Local B', 2, 'deck-2')))
    await act(async () => vi.advanceTimersByTimeAsync(1500))

    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-2',
      expect.objectContaining({ aggregateGeneration: 2 })
    )
  })

  it('fails the export flush barrier when a failed retry blocks a queued successor', async () => {
    const failedSave = new Error('save failed')
    api.updatePresentation.mockRejectedValueOnce(failedSave).mockRejectedValueOnce(failedSave)
    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()

    act(() => result.current.setPresentation(snapshot('First edit', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    act(() => result.current.setPresentation(snapshot('Queued edit', 1)))

    await expect(result.current.controller.flushPendingSave()).resolves.toBe(false)
    expect(api.updatePresentation).toHaveBeenCalledTimes(2)
  })

  it('requires an explicit recovery choice before applying the local draft', async () => {
    const draft = {
      key: 'presentation:deck-1',
      id: 'deck-1',
      isTemplate: false,
      attemptId: 8,
      idempotencyKey: 'recovery-key',
      snapshot: { ...snapshot('Local recovery', 1), idempotencyKey: 'recovery-key' },
    }
    readEditorDraft.mockResolvedValueOnce(draft)
    api.updatePresentation.mockResolvedValueOnce({ aggregateGeneration: 2 })

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    expect(result.current.presentation.title).toBe('Remote')

    await act(async () => {
      result.current.controller.recoverLocalDraft()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(result.current.presentation.title).toBe('Local recovery')
    expect(api.updatePresentation).toHaveBeenCalledWith(
      'deck-1',
      expect.objectContaining({ title: 'Local recovery', idempotencyKey: 'recovery-key' })
    )
    expect(result.current.controller.saveRecovery).toBeNull()
  })

  it('discards an interrupted draft only after the user chooses remote', async () => {
    const draft = {
      key: 'presentation:deck-1',
      id: 'deck-1',
      isTemplate: false,
      attemptId: 9,
      idempotencyKey: 'recovery-key',
      snapshot: snapshot('Local recovery', 1),
    }
    readEditorDraft.mockResolvedValueOnce(draft)

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()

    await act(async () => result.current.controller.dismissSaveRecovery())

    expect(clearEditorDraft).toHaveBeenCalledWith('deck-1', false, {
      idempotencyKey: 'recovery-key',
      attemptId: 9,
    })
    expect(result.current.controller.saveRecovery).toBeNull()
  })

  it('keeps the first-load marker available for the parent rich-text clear effect', async () => {
    const clearRichTextContent = vi.fn()
    const { result } = renderHook(() => {
      const harness = useHarness()
      const editorRef = useRef({})
      useEffect(() => {
        if (!harness.presentation || !harness.controller.firstLoadRef.current) return
        clearRichTextContent()
        harness.controller.firstLoadRef.current = false
      }, [harness.controller.firstLoadRef, harness.presentation])
      return { ...harness, editor: editorRef.current }
    })

    await flushMicrotasks()

    expect(result.current.presentation.title).toBe('Remote')
    expect(clearRichTextContent).toHaveBeenCalledTimes(1)
  })

  it('Keep Local replaces a stale failed entry before dispatching the fresh body', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation
      .mockRejectedValueOnce(stale)
      .mockResolvedValueOnce({ aggregateGeneration: 6 })

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    expect(result.current.presentation.title).toBe('Remote')

    act(() => result.current.setPresentation(snapshot('Local edit', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    api.getPresentation.mockResolvedValueOnce(snapshot('Remote', 5))
    await act(async () => {
      await result.current.controller.keepLocalSaveConflict()
      await vi.runAllTimersAsync()
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(2)
    expect(api.updatePresentation.mock.calls[1][1]).toMatchObject({
      title: 'Local edit',
      aggregateGeneration: 5,
    })
  })

  it('Keep Local preserves a newer edit queued behind the conflict', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation
      .mockRejectedValueOnce(stale)
      .mockResolvedValueOnce({ aggregateGeneration: 6 })

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Local edit 1', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    act(() => result.current.setPresentation(snapshot('Local edit 2', 1)))
    await flushMicrotasks()
    api.getPresentation.mockResolvedValueOnce(snapshot('Remote', 5))

    await act(async () => {
      await result.current.controller.keepLocalSaveConflict()
      await vi.runAllTimersAsync()
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(2)
    expect(api.updatePresentation.mock.calls[1][1]).toMatchObject({
      title: 'Local edit 2',
      aggregateGeneration: 5,
    })
  })

  it('Keep Local reads the latest edit when the remote check is pending', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation
      .mockRejectedValueOnce(stale)
      .mockResolvedValueOnce({ aggregateGeneration: 6 })

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Local edit 1', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    let resolveRemote
    api.getPresentation.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRemote = resolve
        })
    )
    let pendingKeepLocal
    await act(async () => {
      pendingKeepLocal = result.current.controller.keepLocalSaveConflict()
      await Promise.resolve()
    })
    act(() => result.current.setPresentation(snapshot('Local edit 2', 1)))
    await flushMicrotasks()
    resolveRemote(snapshot('Remote', 5))
    await act(async () => {
      await pendingKeepLocal
      await vi.runAllTimersAsync()
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(2)
    expect(api.updatePresentation.mock.calls[1][1]).toMatchObject({
      title: 'Local edit 2',
      aggregateGeneration: 5,
    })
  })

  it('Use Remote clears a stale failed entry before replacing local state', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation
      .mockRejectedValueOnce(stale)
      .mockResolvedValueOnce({ aggregateGeneration: 6 })

    const seedHistory = vi.fn()
    const resetEditorInteraction = vi.fn()
    const setGridSize = vi.fn()
    const { result } = renderHook(() =>
      useHarness('deck-1', seedHistory, resetEditorInteraction, setGridSize)
    )
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Local edit', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    api.getPresentation.mockResolvedValueOnce({
      ...snapshot('Remote wins', 5),
      gridSize: 32,
    })
    await act(async () => {
      await result.current.controller.useRemoteSaveConflict()
    })
    expect(setGridSize).toHaveBeenLastCalledWith(32)
    expect(seedHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Remote wins', aggregateGeneration: 5 })
    )
    expect(resetEditorInteraction).toHaveBeenCalledTimes(2)
    await act(async () => {
      result.current.controller.retryPendingSave()
      await vi.runAllTimersAsync()
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
  })

  it('Use Remote discards a queued successor before replacing local state', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation.mockRejectedValueOnce(stale)

    const { result } = renderHook(() => useHarness())
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Local edit 1', 1)))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    act(() => result.current.setPresentation(snapshot('Local edit 2', 1)))
    await flushMicrotasks()
    expect(api.updatePresentation).toHaveBeenCalledTimes(1)

    api.getPresentation.mockResolvedValueOnce(snapshot('Remote wins', 5))
    await act(async () => {
      await result.current.controller.useRemoteSaveConflict()
      await vi.advanceTimersByTimeAsync(1500)
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
  })

  it('fences Use Remote after asynchronous draft cleanup', async () => {
    let resolveCleanup
    clearEditorDraft.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCleanup = resolve
        })
    )
    const { result, rerender } = renderHook(({ id }) => useHarness(id), {
      initialProps: { id: 'deck-1' },
    })
    await flushMicrotasks()
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    api.updatePresentation.mockRejectedValueOnce(stale)
    act(() => result.current.setPresentation(snapshot('Local A', 1, 'deck-1')))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()
    api.getPresentation.mockResolvedValueOnce(snapshot('Remote A', 5, 'deck-1'))

    let pendingRemote
    await act(async () => {
      pendingRemote = result.current.controller.useRemoteSaveConflict()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(resolveCleanup).toBeTypeOf('function')

    api.getPresentation.mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))
    await act(async () => {
      rerender({ id: 'deck-2' })
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => {
      resolveCleanup(true)
      await pendingRemote
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(result.current.presentation.title).toBe('Remote B')
  })

  it.each([
    ['Use Remote', 'useRemoteSaveConflict'],
    ['Keep Local', 'keepLocalSaveConflict'],
  ])(
    'ignores duplicate %s conflict actions while resolution is pending',
    async (_label, method) => {
      let resolveConflictLoad
      const conflictLoad = new Promise((resolve) => {
        resolveConflictLoad = resolve
      })
      const { result } = renderHook(() => useHarness())
      await flushMicrotasks()
      api.getPresentation.mockImplementationOnce(() => conflictLoad)
      act(() => {
        usePresentationStore.getState().setSaveConflict(snapshot('Local edit', 1), 2)
      })

      let firstResolution
      let duplicateResolution
      await act(async () => {
        firstResolution = result.current.controller[method]()
        duplicateResolution = result.current.controller[method]()
        await Promise.resolve()
      })

      expect(api.getPresentation).toHaveBeenCalledTimes(2)

      await act(async () => {
        resolveConflictLoad(snapshot('Remote latest', 2))
        await firstResolution
        await duplicateResolution
      })
    }
  )

  it.each([
    ['Use Remote', 'useRemoteSaveConflict'],
    ['Keep Local', 'keepLocalSaveConflict'],
  ])(
    'does not apply a canceled %s resolution to a replacement conflict',
    async (_label, method) => {
      let resolveConflictLoad
      const conflictLoad = new Promise((resolve) => {
        resolveConflictLoad = resolve
      })
      const { result } = renderHook(() => useHarness())
      await flushMicrotasks()
      api.getPresentation.mockImplementationOnce(() => conflictLoad)
      act(() => {
        usePresentationStore.getState().setSaveConflict(snapshot('Local C1', 1), 2)
      })

      let pendingConflict
      await act(async () => {
        pendingConflict = result.current.controller[method]()
        await Promise.resolve()
      })
      act(() => {
        result.current.controller.clearSaveConflict()
        usePresentationStore.getState().setSaveConflict(snapshot('Local C2', 1), 3)
      })

      await act(async () => {
        resolveConflictLoad(snapshot('Remote C1', 2))
        await pendingConflict
      })

      expect(usePresentationStore.getState().saveConflict.local.title).toBe('Local C2')
      expect(result.current.presentation.title).toBe('Remote')
      expect(api.updatePresentation).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['Use Remote', 'useRemoteSaveConflict'],
    ['Keep Local', 'keepLocalSaveConflict'],
  ])('does not let a stale %s failure annotate a newer route', async (_label, method) => {
    let rejectConflictLoad
    const conflictLoad = new Promise((_resolve, reject) => {
      rejectConflictLoad = reject
    })
    api.getPresentation
      .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
      .mockImplementationOnce(() => conflictLoad)
      .mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))

    const { result, rerender } = renderHook(({ id }) => useHarness(id), {
      initialProps: { id: 'deck-1' },
    })
    await flushMicrotasks()
    act(() => {
      usePresentationStore.getState().setSaveConflict({ id: 'deck-1' }, 1)
    })

    let pendingConflict
    await act(async () => {
      pendingConflict = result.current.controller[method]()
      rerender({ id: 'deck-2' })
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(result.current.controller.lastSaveError).toBe('')

    await act(async () => {
      rejectConflictLoad(new Error('old route failed'))
      await pendingConflict
    })

    expect(result.current.controller.lastSaveError).toBe('')
  })

  it('does not let an old conflict continuation clear a newer route failure', async () => {
    const stale = Object.assign(new Error('stale generation'), {
      status: 409,
      reason: 'STALE_GENERATION',
      currentGeneration: 5,
    })
    let resolveConflictLoad
    const conflictLoad = new Promise((resolve) => {
      resolveConflictLoad = resolve
    })
    api.updatePresentation
      .mockRejectedValueOnce(stale)
      .mockRejectedValueOnce(new Error('deck B failed'))
      .mockResolvedValueOnce({ aggregateGeneration: 7 })
    api.getPresentation
      .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
      .mockImplementationOnce(() => conflictLoad)
      .mockResolvedValueOnce(snapshot('Remote B', 2, 'deck-2'))

    const { result, rerender } = renderHook(({ id }) => useHarness(id), {
      initialProps: { id: 'deck-1' },
    })
    await flushMicrotasks()
    act(() => result.current.setPresentation(snapshot('Local A', 1, 'deck-1')))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(usePresentationStore.getState().saveConflict).toBeTruthy()

    let pendingConflict
    await act(async () => {
      pendingConflict = result.current.controller.useRemoteSaveConflict()
      rerender({ id: 'deck-2' })
      await Promise.resolve()
      await Promise.resolve()
    })

    act(() => result.current.setPresentation(snapshot('Local B', 2, 'deck-2')))
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(api.updatePresentation).toHaveBeenCalledTimes(2)

    await act(async () => {
      resolveConflictLoad(snapshot('Remote A', 5, 'deck-1'))
      await pendingConflict
      result.current.controller.retryPendingSave()
      await vi.runAllTimersAsync()
    })

    expect(api.updatePresentation).toHaveBeenCalledTimes(3)
    expect(api.updatePresentation.mock.calls[2][0]).toBe('deck-2')
    expect(api.updatePresentation.mock.calls[2][1]).toMatchObject({
      title: 'Local B',
    })
  })

  it('does not autosave retained state during an A-to-B-to-A load bounce', async () => {
    let resolveB
    let resolveReloadedA
    api.getPresentation
      .mockResolvedValueOnce(snapshot('Remote A', 1, 'deck-1'))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveB = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveReloadedA = resolve
          })
      )

    const { rerender } = renderHook(({ id }) => useHarness(id), { initialProps: { id: 'deck-1' } })
    await flushMicrotasks()

    await act(async () => {
      rerender({ id: 'deck-2' })
      await Promise.resolve()
    })
    await act(async () => {
      rerender({ id: 'deck-1' })
      await Promise.resolve()
    })
    await act(async () => vi.advanceTimersByTimeAsync(1500))

    expect(api.updatePresentation).not.toHaveBeenCalled()

    await act(async () => {
      resolveB(snapshot('Remote B', 2, 'deck-2'))
      resolveReloadedA(snapshot('Remote A refreshed', 3, 'deck-1'))
      await Promise.resolve()
      await Promise.resolve()
    })
  })

  it('warns on beforeunload when an oversized (>60 KB) pending save cannot be safely flushed', async () => {
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        open() {}
        setRequestHeader() {}
        send() {
          throw new Error('Synchronous XHR disallowed during dismissal')
        }
      }
    )
    const { result, unmount } = renderHook(() => useHarness())
    await flushMicrotasks()

    act(() => {
      result.current.setPresentation({
        ...snapshot('Large PPTX edit', 1),
        blob: 'x'.repeat(70 * 1024),
      })
    })
    const event = new Event('beforeunload', { cancelable: true })
    act(() => {
      window.dispatchEvent(event)
    })

    expect(event.defaultPrevented).toBe(true)
    unmount()
    vi.unstubAllGlobals()
  })

  it('syncs live presentation.aggregateGeneration after save and adoptGeneration without re-triggering autosave', async () => {
    api.updatePresentation.mockResolvedValueOnce({ aggregateGeneration: 2 })
    const { result, unmount } = renderHook(() => useHarness())
    await flushMicrotasks()
    expect(result.current.presentation.aggregateGeneration).toBe(1)

    act(() => {
      result.current.setPresentation({ ...result.current.presentation, title: 'Saved V2' })
    })
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    await flushMicrotasks()

    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
    expect(result.current.presentation.aggregateGeneration).toBe(2)

    // Adopting a validated export generation updates live presentation without scheduling another save.
    act(() => result.current.controller.adoptGeneration(3, 'deck-1'))
    expect(result.current.presentation.aggregateGeneration).toBe(3)
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(api.updatePresentation).toHaveBeenCalledTimes(1)
    unmount()
  })
})
