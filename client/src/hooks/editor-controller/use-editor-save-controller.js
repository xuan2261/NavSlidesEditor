import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushPendingSave } from '../use-editor-save-queue'
import { usePresentationStore } from '../../stores/presentation-store'
import { normalizePresentationNotes } from '../../utils/slide-notes'
import { normalizePresentationGames } from 'revealjs-shared'
import {
  clearEditorDraft,
  createEditorDraft,
  writeEditorDraft,
} from '../../utils/editor-draft-store'
import {
  adoptEditorSaveGeneration,
  persistEditorSave,
  rebaseEditorSaveEntry,
} from './editor-save-attempt'

const KEEPALIVE_MAX_BYTES = 60 * 1024

function isOversizeSnapshot(candidate) {
  if (!candidate?.id) return false
  try {
    const encoded = JSON.stringify(candidate)
    const byteLength =
      typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(encoded).byteLength
        : typeof Blob !== 'undefined'
          ? new Blob([encoded]).size
          : encoded.length
    return byteLength > KEEPALIVE_MAX_BYTES
  } catch {
    return true
  }
}

export function useEditorSaveController({ isTemplate, onGenerationAdopted }) {
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState('')
  const [lastSaveError, setLastSaveError] = useState('')
  const [lastSavedAt, setLastSavedAt] = useState(null)
  const timerRef = useRef(null)
  const resetTimerRef = useRef(null)
  const attemptRef = useRef(0)
  const routeEpochRef = useRef(0)
  const inFlightRef = useRef(false)
  const inFlightEntryRef = useRef(null)
  const flushTransportRef = useRef(null)
  const restoreInFlightRef = useRef(null)
  const queueRef = useRef(null)
  const failedEntryRef = useRef(null)
  const acceptedGenerationRef = useRef(null)
  const exportTokenRef = useRef(0)
  const exportInFlightRef = useRef(null)
  const idleWaitersRef = useRef([])
  const mountedRef = useRef(true)
  const processQueueRef = useRef(null)
  const draftSessionIdRef = useRef(
    globalThis.crypto?.randomUUID?.() ||
      `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`
  )

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    resetTimerRef.current = null
  }, [])

  const scheduleStatusReset = useCallback(() => {
    resetTimerRef.current = setTimeout(() => setSaveStatus(''), 2000)
  }, [])

  const persist = useCallback(
    (entry) =>
      persistEditorSave({
        acceptedGenerationRef,
        attemptRef,
        clearResetTimer,
        entry,
        isTemplate,
        mountedRef,
        onGenerationAdopted,
        queueRef,
        scheduleStatusReset,
        setLastSaveError,
        setLastSavedAt,
        setSaveStatus,
        setSaving,
      }),
    [clearResetTimer, isTemplate, onGenerationAdopted, scheduleStatusReset]
  )

  const cancelIdleWaiters = useCallback(() => {
    const waiters = idleWaitersRef.current.splice(0)
    waiters.forEach((resolve) => resolve(false))
  }, [])

  const notifyIdle = useCallback((result = true) => {
    if (failedEntryRef.current) {
      const waiters = idleWaitersRef.current.splice(0)
      waiters.forEach((resolve) => resolve(false))
      return
    }
    if (inFlightEntryRef.current || flushTransportRef.current || queueRef.current) return
    const waiters = idleWaitersRef.current.splice(0)
    waiters.forEach((resolve) => resolve(result))
  }, [])

  const waitForIdle = useCallback(() => {
    if (
      !inFlightEntryRef.current &&
      !flushTransportRef.current &&
      !queueRef.current &&
      !failedEntryRef.current
    )
      return Promise.resolve(true)
    return new Promise((resolve) => idleWaitersRef.current.push(resolve))
  }, [])

  const processQueue = useCallback(async () => {
    if (
      inFlightEntryRef.current ||
      flushTransportRef.current ||
      exportInFlightRef.current ||
      restoreInFlightRef.current
    )
      return
    if (failedEntryRef.current?.localValidationRejected && queueRef.current) {
      failedEntryRef.current = null
    }
    if (!failedEntryRef.current && !queueRef.current) {
      notifyIdle()
      return
    }
    const entry = failedEntryRef.current || queueRef.current
    if (failedEntryRef.current) failedEntryRef.current = null
    else queueRef.current = null
    inFlightEntryRef.current = entry
    inFlightRef.current = true
    let ok = false
    try {
      entry.transportPromise = persist(entry)
      ok = await entry.transportPromise
    } finally {
      if (inFlightEntryRef.current === entry) {
        inFlightEntryRef.current = null
        inFlightRef.current = false
      }
    }
    if (inFlightEntryRef.current !== null) return
    if (!ok && entry.routeEpoch === routeEpochRef.current) failedEntryRef.current = entry
    const successor = queueRef.current
    const routeChanged = entry.routeEpoch !== routeEpochRef.current
    if (
      (ok || entry.localValidationRejected || routeChanged) &&
      successor?.routeEpoch === routeEpochRef.current &&
      !usePresentationStore.getState().saveConflict
    ) {
      void processQueueRef.current?.()
    }
    notifyIdle(ok)
  }, [notifyIdle, persist])

  useLayoutEffect(() => {
    processQueueRef.current = processQueue
  }, [processQueue])

  const scheduleSave = useCallback(
    (snapshot, delayMs = 1500, { preserveIdempotencyKey = false } = {}) => {
      if (!snapshot || restoreInFlightRef.current?.installing) return
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = null
      clearResetTimer()
      const attemptId = ++attemptRef.current
      const draftId = `${draftSessionIdRef.current}:${attemptId}`
      const generation =
        preserveIdempotencyKey && snapshot.idempotencyKey
          ? snapshot.aggregateGeneration
          : (acceptedGenerationRef.current ?? snapshot.aggregateGeneration)
      const body =
        !isTemplate && Number.isSafeInteger(generation)
          ? {
              ...snapshot,
              aggregateGeneration: generation,
              idempotencyKey:
                preserveIdempotencyKey && snapshot.idempotencyKey
                  ? snapshot.idempotencyKey
                  : globalThis.crypto?.randomUUID?.() ||
                    `save-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            }
          : snapshot
      const draft = createEditorDraft({ snapshot: body, isTemplate, attemptId, draftId })
      const draftWritePromise = writeEditorDraft(draft, { acknowledgeLocalPublication: true })
      // Uncertain remote writes retry with their original key before successors;
      // deterministic local rejections are superseded by the corrected queue.
      queueRef.current = {
        snapshot: body,
        attemptId,
        preserveIdempotencyKey: preserveIdempotencyKey && Boolean(snapshot.idempotencyKey),
        draftId,
        draftUpdatedAt: draft.updatedAt,
        draftWritePromise,
        routeEpoch: routeEpochRef.current,
      }
      setSaving(true)
      setSaveStatus('saving')
      setLastSaveError('')
      if (exportInFlightRef.current || restoreInFlightRef.current) return
      if (delayMs <= 0) void processQueue()
      else timerRef.current = setTimeout(() => void processQueue(), delayMs)
    },
    [clearResetTimer, isTemplate, processQueue]
  )

  const flush = useCallback(
    ({ allowSynchronous = false } = {}) => {
      if (
        inFlightEntryRef.current ||
        flushTransportRef.current ||
        exportInFlightRef.current ||
        restoreInFlightRef.current
      ) {
        const hasPendingOversize = [
          inFlightEntryRef.current,
          flushTransportRef.current,
          failedEntryRef.current,
          queueRef.current,
        ].some((candidate) => isOversizeSnapshot(candidate?.snapshot))
        return !hasPendingOversize
      }
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = null
      if (failedEntryRef.current?.localValidationRejected && queueRef.current)
        failedEntryRef.current = null
      const entry = failedEntryRef.current || queueRef.current
      if (!entry?.snapshot) return true
      let snapshot
      try {
        snapshot = normalizePresentationGames(normalizePresentationNotes(entry.snapshot))
      } catch (error) {
        entry.localValidationRejected = true
        if (queueRef.current === entry) queueRef.current = null
        failedEntryRef.current = entry
        clearResetTimer()
        setSaving(false)
        setSaveStatus('error')
        setLastSaveError(error?.message?.trim?.() || 'Save failed')
        notifyIdle(false)
        return !isOversizeSnapshot(entry.snapshot)
      }
      const headers = {
        'Content-Type': 'application/json',
        ...(snapshot.idempotencyKey ? { 'Idempotency-Key': snapshot.idempotencyKey } : {}),
      }
      const acceptCommittedSave = (saved) =>
        adoptEditorSaveGeneration({
          saved,
          entry,
          isTemplate,
          acceptedGenerationRef,
          attemptRef,
          queueRef,
          onGenerationAdopted,
        })
      const clearCommittedDraft = () => {
        const identity = {
          idempotencyKey: entry.snapshot.idempotencyKey,
          attemptId: entry.attemptId,
        }
        if (entry.draftUpdatedAt) identity.updatedAt = entry.draftUpdatedAt
        if (entry.draftId) identity.draftId = entry.draftId
        return clearEditorDraft(entry.snapshot.id, isTemplate, identity)
      }
      const finishTransport = ({ processSuccessor = true, acknowledged = true } = {}) => {
        if (flushTransportRef.current !== entry) return
        flushTransportRef.current = null
        const routeChanged = entry.routeEpoch !== routeEpochRef.current
        if (!acknowledged && !routeChanged) failedEntryRef.current = entry
        if (
          (processSuccessor ||
            routeChanged ||
            (acknowledged && mountedRef.current && idleWaitersRef.current.length > 0)) &&
          queueRef.current?.routeEpoch === routeEpochRef.current &&
          !usePresentationStore.getState().saveConflict
        ) {
          void processQueueRef.current?.()
        }
        notifyIdle()
      }
      const dispatchFetch = (url, body, keepalive) => {
        let acknowledged = false
        entry.transportPromise = fetch(url, {
          method: 'PUT',
          ...(keepalive ? { keepalive: true } : {}),
          headers,
          body,
        })
          .then(async (response) => {
            if (!response.ok) return
            acceptCommittedSave(await response.json())
            await clearCommittedDraft()
            acknowledged = true
          })
          .catch(() => {})
          .finally(() => finishTransport({ processSuccessor: acknowledged, acknowledged }))
      }
      flushTransportRef.current = entry
      const wasFailed = failedEntryRef.current === entry
      if (wasFailed) failedEntryRef.current = null
      else queueRef.current = null
      let syncAttempted = false
      let syncSucceeded = false
      const dispatched = flushPendingSave(snapshot, {
        isTemplate,
        sendKeepalive: (url, body) => dispatchFetch(url, body, true),
        sendAsync: !allowSynchronous ? (url, body) => dispatchFetch(url, body, false) : undefined,
        sendSync: allowSynchronous
          ? (url, body) => {
              syncAttempted = true
              try {
                const xhr = new XMLHttpRequest()
                xhr.open('PUT', url, false)
                xhr.setRequestHeader('Content-Type', 'application/json')
                if (snapshot.idempotencyKey) {
                  xhr.setRequestHeader('Idempotency-Key', snapshot.idempotencyKey)
                }
                xhr.send(body)
                if (xhr.status >= 200 && xhr.status < 300) {
                  syncSucceeded = true
                  acceptCommittedSave(JSON.parse(xhr.responseText))
                  void Promise.resolve(clearCommittedDraft()).finally(() =>
                    finishTransport({ processSuccessor: false })
                  )
                } else {
                  finishTransport({ processSuccessor: false, acknowledged: false })
                }
              } catch {
                finishTransport({ processSuccessor: false, acknowledged: false })
                // Browser teardown offers no further recovery path.
              }
            }
          : undefined,
      })
      if (!dispatched) {
        flushTransportRef.current = null
        if (wasFailed) failedEntryRef.current = entry
        else queueRef.current = entry
        notifyIdle()
        return false
      }
      if (syncAttempted && !syncSucceeded) return false
      if (queueRef.current && isOversizeSnapshot(queueRef.current.snapshot)) return false
      return true
    },
    [clearResetTimer, isTemplate, notifyIdle, onGenerationAdopted]
  )

  const flushAndWait = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    if (
      !inFlightEntryRef.current &&
      !flushTransportRef.current &&
      (queueRef.current || failedEntryRef.current)
    ) {
      void processQueue()
    }
    return waitForIdle()
  }, [processQueue, waitForIdle])

  const beginRestore = useCallback(() => {
    if (restoreInFlightRef.current || exportInFlightRef.current) {
      throw new Error('Wait for the current restore or export before restoring a snapshot.')
    }
    clearTimeout(timerRef.current)
    timerRef.current = null
    // Hold queued drafts until restore succeeds; a failed restore must retain recoverable edits.
    const entries = [inFlightEntryRef.current, flushTransportRef.current].filter(Boolean)
    const token = { entries, settled: Promise.all(entries.map((entry) => entry.transportPromise)) }
    restoreInFlightRef.current = token
    return token
  }, [])

  const endRestore = useCallback(
    (token) => {
      if (restoreInFlightRef.current !== token) return
      restoreInFlightRef.current = null
      if (
        queueRef.current &&
        !failedEntryRef.current &&
        !usePresentationStore.getState().saveConflict
      ) {
        void processQueue()
      }
      notifyIdle()
    },
    [notifyIdle, processQueue]
  )

  const beginExport = useCallback(() => {
    if (exportInFlightRef.current || restoreInFlightRef.current) return null
    const token = ++exportTokenRef.current
    exportInFlightRef.current = token
    return token
  }, [])

  const endExport = useCallback(
    (token) => {
      if (exportInFlightRef.current !== token) return
      exportInFlightRef.current = null
      if (!failedEntryRef.current && queueRef.current?.routeEpoch === routeEpochRef.current) {
        rebaseEditorSaveEntry(queueRef.current, acceptedGenerationRef.current, isTemplate)
        void processQueue()
      }
      notifyIdle()
    },
    [isTemplate, notifyIdle, processQueue]
  )

  const resetForRoute = useCallback(() => {
    flush({ allowSynchronous: false })
    exportInFlightRef.current = null
    restoreInFlightRef.current = null
    queueRef.current = null
    failedEntryRef.current = null
    cancelIdleWaiters()
    attemptRef.current += 1
    routeEpochRef.current += 1
    acceptedGenerationRef.current = null
    clearResetTimer()
    setSaving(false)
    setSaveStatus('')
    setLastSaveError('')
  }, [cancelIdleWaiters, clearResetTimer, flush])

  const adoptGeneration = useCallback((generation) => {
    if (!Number.isSafeInteger(generation) || generation < 1) return
    if (acceptedGenerationRef.current === null || generation >= acceptedGenerationRef.current) {
      acceptedGenerationRef.current = generation
    }
  }, [])

  const retrySave = useCallback(() => {
    if (
      usePresentationStore.getState().saveConflict ||
      (!failedEntryRef.current?.snapshot && !queueRef.current?.snapshot)
    )
      return
    clearResetTimer()
    setSaving(true)
    setSaveStatus('saving')
    setLastSaveError('')
    void processQueue()
  }, [clearResetTimer, processQueue])

  const clearFailedSave = useCallback(() => {
    failedEntryRef.current = null
  }, [])

  const discardPendingSave = useCallback(() => {
    const pendingEntries = [
      ...new Set([
        queueRef.current,
        failedEntryRef.current,
        inFlightEntryRef.current,
        flushTransportRef.current,
        ...(restoreInFlightRef.current?.entries || []),
      ]),
    ].filter((entry) => entry?.routeEpoch === routeEpochRef.current)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    queueRef.current = null
    failedEntryRef.current = null
    cancelIdleWaiters()
    const cleanup = pendingEntries.map((entry) => {
      const identity = {
        idempotencyKey: entry.snapshot.idempotencyKey,
        attemptId: entry.attemptId,
      }
      if (entry.draftUpdatedAt) identity.updatedAt = entry.draftUpdatedAt
      if (entry.draftId) identity.draftId = entry.draftId
      return clearEditorDraft(entry.snapshot.id, isTemplate, identity)
    })
    attemptRef.current += 1
    routeEpochRef.current += 1
    clearResetTimer()
    setSaving(false)
    setSaveStatus('')
    setLastSaveError('')
    return Promise.all(cleanup)
  }, [cancelIdleWaiters, clearResetTimer, isTemplate])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cancelIdleWaiters()
    }
  }, [cancelIdleWaiters])

  return {
    adoptGeneration,
    beginExport,
    beginRestore,
    clearFailedSave,
    clearResetTimer,
    discardPendingSave,
    endExport,
    endRestore,
    flush,
    flushAndWait,
    lastSaveError,
    lastSavedAt,
    resetForRoute,
    retrySave,
    saveStatus,
    saving,
    scheduleSave,
    setLastSaveError,
    setSaveStatus,
  }
}
