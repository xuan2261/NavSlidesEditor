import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as nn from './neural-net-runtime-bridge'

export function useNeuralNetEditor(opts) {
  const { initial, aspect, canvasRef, cardRef, specRef, onSave, onClose } = opts
  const [d, setD] = useState(() => nn.clean(initial))
  const [spec, setSpec] = useState(() => nn.clean(initial).spec)
  const [tab, setTab] = useState('card')
  const [preview, setPreview] = useState(null)
  const [place, setPlace] = useState({ path: '', depth: 0, open: {} })
  const [copyState, setCopyState] = useState({ copied: false, error: '' })
  const [history, setHistory] = useState({ past: [], future: [], lastKey: '' })
  const live = useRef({
    d,
    spec,
    preview,
    place,
    api: null,
    mounted: false,
    debounce: null,
    copyTimer: null,
    onChange: null,
  })

  const withAspect = useCallback((m) => (aspect > 0 ? { ...m, aspect } : m), [aspect])

  const commitModel = useCallback((nextRaw, key = '') => {
    const prev = live.current.d
    const next = nn.clean(nextRaw)
    if (JSON.stringify(next) === JSON.stringify(prev)) return
    live.current.d = next
    setD(next)
    setHistory((h) => nn.pushHistoryEntry(h, prev, key))
  }, [])

  useLayoutEffect(() => {
    const ref = live.current
    Object.assign(ref, { d, spec, preview, place })
    ref.onChange = (info) => {
      const next = { path: info.path || '', depth: info.depth || 0, open: info.open || {} }
      setPlace((p) => (nn.samePlace(p, next) ? p : next))
      if (
        !ref.preview &&
        info.open &&
        JSON.stringify(ref.d.open || {}) !== JSON.stringify(info.open)
      ) {
        commitModel({ ...ref.d, open: info.open }, 'open')
      }
    }
  }, [d, spec, preview, place, commitModel])

  useLayoutEffect(() => {
    if (!canvasRef.current) return undefined
    const ref = live.current
    const rest = { ...ref.d, steps: [] }
    const api = nn.attach(canvasRef.current, aspect > 0 ? { ...rest, aspect } : rest, {
      editor: true,
      keys: true,
      card: cardRef.current,
      onChange: (info) => ref.onChange?.(info),
    })
    ref.api = api
    ref.mounted = true
    return () => {
      clearTimeout(ref.debounce)
      clearTimeout(ref.copyTimer)
      api?.destroy()
      ref.api = null
      ref.mounted = false
    }
  }, [aspect, canvasRef, cardRef])

  useEffect(() => {
    const ref = live.current
    if (!ref.mounted || !ref.api) return
    const wasPreview = Boolean(ref.wasPreview)
    ref.wasPreview = Boolean(preview)
    if (preview) {
      ref.api.setModel(withAspect(d), false)
      ref.api.setStep(preview.step, false)
    } else {
      if (wasPreview) ref.api.setStep(0, false)
      ref.api.setModel(withAspect({ ...d, steps: [] }), !wasPreview)
    }
  }, [d, preview, withAspect])

  const metrics = useMemo(() => nn.deriveEditorMetrics(d, spec, preview), [d, spec, preview])
  const edit = (mutator, key = '') => {
    const draft = nn.clean(live.current.d)
    commitModel(mutator(draft) || draft, key)
  }

  const onSpecChange = (nextSpec) => {
    live.current.spec = nextSpec
    setSpec(nextSpec)
    clearTimeout(live.current.debounce)
    live.current.debounce = setTimeout(
      () => commitModel({ ...live.current.d, spec: nextSpec }, 'spec'),
      150
    )
  }

  const stepHistory = (dir) => {
    clearTimeout(live.current.debounce)
    const stepped = nn.stepHistoryStack(history, live.current.d, dir)
    if (!stepped) return
    Object.assign(live.current, { d: stepped.target, spec: stepped.target.spec })
    setD(stepped.target)
    setSpec(stepped.target.spec)
    setHistory(stepped.next)
  }

  const loadTemplate = (key) => {
    clearTimeout(live.current.debounce)
    const tpl = nn.fromTemplate(key, live.current.d.theme !== 'light')
    live.current.api?.zoom('')
    setPreview(null)
    live.current.spec = tpl.spec
    setSpec(tpl.spec)
    commitModel(tpl, '')
  }

  const goStep = (next) =>
    setPreview((p) => (p ? { step: Math.max(0, Math.min(metrics.total, next)) } : p))

  const togglePreview = () => {
    clearTimeout(live.current.debounce)
    if (live.current.preview) return setPreview(null)
    const latest = nn.clean({ ...live.current.d, spec: live.current.spec })
    if (latest.spec !== live.current.d.spec) commitModel(latest, 'spec')
    if (nn.totalSlideSteps(latest) > 0) setPreview({ step: 0 })
  }

  const copyPytorch = async () => {
    try {
      await nn.writePytorchClipboard({ ...live.current.d, spec: live.current.spec })
      setCopyState({ copied: true, error: '' })
      clearTimeout(live.current.copyTimer)
      live.current.copyTimer = setTimeout(
        () => setCopyState((s) => ({ ...s, copied: false })),
        1500
      )
    } catch {
      setCopyState({
        copied: false,
        error: 'Could not copy automatically. Select and copy manually.',
      })
    }
  }

  const handleKeyDown = (ev) =>
    nn.dispatchModalKeyDown(ev, {
      depth: live.current.place.depth,
      preview: live.current.preview,
      zoomOut: () => live.current.api?.zoomOut(),
      exitPreview: () => setPreview(null),
      onClose,
      undo: () => stepHistory(-1),
      redo: () => stepHistory(1),
      goStep,
    })

  return {
    d,
    spec,
    tab,
    setTab,
    preview,
    place,
    ...metrics,
    copied: copyState.copied,
    copyError: copyState.error,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    edit,
    onSpecChange,
    undo: () => stepHistory(-1),
    redo: () => stepHistory(1),
    loadTemplate,
    goStep,
    togglePreview,
    copyPytorch,
    handleKeyDown,
    changeView: (v) => {
      live.current.api?.zoom('')
      edit((m) => ({ ...m, view: v }))
    },
    selectLine: (n) => nn.selectSpecLine(specRef.current, live.current.spec, n),
    zoomToPath: (p) => live.current.api?.zoom(p || ''),
    handleSave: () => {
      clearTimeout(live.current.debounce)
      onSave(nn.clean({ ...live.current.d, spec: live.current.spec }))
    },
  }
}
