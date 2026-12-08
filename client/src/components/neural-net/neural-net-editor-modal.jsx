import { useEffect, useLayoutEffect, useRef } from 'react'
import { Button } from '../ui/Button'
import { useModalFocusTrap } from '../ui/ModalShell'
import { swapSteps, wrapDialogShiftTab } from './neural-net-runtime-bridge'
import { resolvePreviewBg } from './neural-net-element-helper'
import { useNeuralNetEditor } from './use-neural-net-editor'
import { NeuralNetPanelTabs, PANEL_CARD_CSS } from './neural-net-ui-primitives'
import { NeuralNetSpecPane } from './neural-net-spec-pane'
import { NeuralNetStepsTab } from './neural-net-steps-tab'
import { NeuralNetPytorchTab, NeuralNetSettingsTab } from './neural-net-settings-and-code-tabs'
import { NeuralNetCanvasBar, NeuralNetModalHeader } from './neural-net-canvas-bar'

const PANEL_TABS = [
  { id: 'card', label: 'Card' },
  { id: 'steps', label: 'Steps' },
  { id: 'settings', label: 'Settings' },
  { id: 'pytorch', label: 'PyTorch' },
]

export default function NeuralNetEditorModal({
  initial,
  slideBg,
  aspect,
  isNew = false,
  onSave,
  onClose,
}) {
  const { dialogRef, handleFocusTrapKeyDown } = useModalFocusTrap({ autoFocus: false })
  const canvasRef = useRef(null)
  const cardRef = useRef(null)
  const specRef = useRef(null)
  const s = useNeuralNetEditor({ initial, aspect, canvasRef, cardRef, specRef, onSave, onClose })
  const previewBg = resolvePreviewBg(slideBg, s.d.theme)

  const handleDialogKeyDown = (ev) => {
    wrapDialogShiftTab(ev, dialogRef.current)
    handleFocusTrapKeyDown(ev)
    s.handleKeyDown(ev)
  }

  const keyHandlerRef = useRef(handleDialogKeyDown)
  useLayoutEffect(() => {
    keyHandlerRef.current = handleDialogKeyDown
  })

  useEffect(() => {
    dialogRef.current?.focus?.()
  }, [dialogRef])

  useEffect(() => {
    const onDocKeyDown = (ev) => {
      const dialog = dialogRef.current
      if (!dialog || (ev.target instanceof Node && dialog.contains(ev.target))) return
      if (!dialog.contains(document.activeElement)) dialog.focus?.()
      if (!ev.defaultPrevented) keyHandlerRef.current(ev)
      ev.stopPropagation()
    }
    document.addEventListener('keydown', onDocKeyDown, true)
    return () => document.removeEventListener('keydown', onDocKeyDown, true)
  }, [aspect, dialogRef])

  const handleStepStartChange = (raw) => {
    const n = Math.round(Number(raw))
    if (!Number.isFinite(n)) return
    s.edit((m) => {
      m.stepStart = Math.max(1, Math.min(1000, n))
    }, 'stepStart')
  }

  return (
    <div
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) {
          ev.preventDefault()
          dialogRef.current?.focus?.()
        }
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-hidden overscroll-contain bg-black/65 p-3 backdrop-blur-[2px]"
    >
      <style>{PANEL_CARD_CSS}</style>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Neural network"
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        className="flex h-[min(900px,94vh)] w-[min(1400px,96vw)] flex-col overflow-hidden overscroll-contain rounded-xl border border-border bg-panel text-text-primary shadow-2xl outline-none"
      >
        <NeuralNetModalHeader
          preview={s.preview}
          canUndo={s.canUndo}
          canRedo={s.canRedo}
          canPreview={s.total > 0 && s.M.errors.length === 0}
          onLoadTemplate={s.loadTemplate}
          onUndo={s.undo}
          onRedo={s.redo}
          onTogglePreview={s.togglePreview}
          onClose={onClose}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <NeuralNetSpecPane
            spec={s.spec}
            specRef={specRef}
            preview={s.preview}
            M={s.M}
            onSpecChange={s.onSpecChange}
            onSelectLine={s.selectLine}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div
              className="relative min-h-0 flex-1 overflow-hidden p-4"
              style={{ background: previewBg }}
            >
              <div ref={canvasRef} className="relative h-full w-full" />
            </div>
            <NeuralNetCanvasBar
              d={s.d}
              preview={s.preview}
              total={s.total}
              nowWords={s.nowWords}
              onGoStep={s.goStep}
              onChangeView={s.changeView}
              onEdit={s.edit}
            />
          </div>
          <aside className="flex w-[280px] shrink-0 flex-col border-l border-border bg-panel lg:w-[310px]">
            <NeuralNetPanelTabs tab={s.tab} tabs={PANEL_TABS} onChange={s.setTab} />
            <div
              role="tabpanel"
              aria-labelledby="nn-tab-card"
              hidden={s.tab !== 'card'}
              className="min-h-0 flex-1 overflow-y-auto p-3"
            >
              <div ref={cardRef} className="nn-panel-card text-xs text-text-primary" />
            </div>
            {s.tab === 'steps' && (
              <NeuralNetStepsTab
                d={s.d}
                total={s.total}
                preview={s.preview}
                place={s.place}
                groups={s.groups}
                onAddStep={(step) => s.edit((m) => ({ ...m, steps: [...m.steps, step] }))}
                onMoveStep={(i, delta) =>
                  s.edit((m) => ({ ...m, steps: swapSteps(m.steps, i, delta) }))
                }
                onRemoveStep={(i) =>
                  s.edit((m) => ({ ...m, steps: m.steps.filter((_, idx) => idx !== i) }))
                }
                onStepStartChange={handleStepStartChange}
              />
            )}
            {s.tab === 'settings' && (
              <NeuralNetSettingsTab
                d={s.d}
                preview={s.preview}
                place={s.place}
                onEdit={s.edit}
                onZoomToResting={s.zoomToPath}
              />
            )}
            {s.tab === 'pytorch' && (
              <NeuralNetPytorchTab
                code={s.pytorchCode}
                hasErrors={s.currentHasErrors}
                copied={s.copied}
                copyError={s.copyError}
                onCopy={s.copyPytorch}
              />
            )}
          </aside>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-panel px-4 py-2.5">
          <span className="truncate text-xs text-text-muted">
            {s.d.title || 'Neural network'}
            {s.total > 0 ? ` · ${s.total} slide ${s.total === 1 ? 'step' : 'steps'}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={s.handleSave}>
              {isNew ? 'Insert' : 'Save'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  )
}
