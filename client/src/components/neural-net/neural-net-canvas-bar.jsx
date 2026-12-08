import { X } from 'lucide-react'
import { Button } from '../ui/Button'
import { TEMPLATE_OPTIONS } from './neural-net-runtime-bridge'
import { CheckOption, SegmentedControl } from './neural-net-ui-primitives'

const VIEW_OPTIONS = [
  ['blocks', 'Blocks'],
  ['tensors', 'Tensors'],
  ['neurons', 'Neurons'],
  ['table', 'Table'],
]
const FLOW_OPTIONS = [
  ['down', 'Down'],
  ['up', 'Up'],
  ['right', 'Right'],
]
const STEP_BTN =
  'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-card text-xs text-text-primary transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40'

export function NeuralNetModalHeader({
  preview,
  canUndo,
  canRedo,
  canPreview,
  onLoadTemplate,
  onUndo,
  onRedo,
  onTogglePreview,
  onClose,
}) {
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="m-0 text-sm font-semibold text-text-primary">Neural network</h1>
        <span className="hidden truncate text-xs text-text-muted md:inline">
          Click a layer to zoom in · Hover for details
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Start from a template"
          value=""
          disabled={Boolean(preview)}
          onChange={(ev) => ev.target.value && onLoadTemplate(ev.target.value)}
          className="h-8 rounded-md border border-border bg-secondary px-2 text-xs text-text-primary outline-none focus:border-brand disabled:opacity-50"
        >
          <option value="" disabled>
            Start from…
          </option>
          {TEMPLATE_OPTIONS.map((tpl) => (
            <option key={tpl.key} value={tpl.key}>
              {tpl.name}
            </option>
          ))}
        </select>
        <Button
          variant="secondary"
          disabled={!canUndo || Boolean(preview)}
          onClick={onUndo}
          className="h-8 px-2.5 text-xs"
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          disabled={!canRedo || Boolean(preview)}
          onClick={onRedo}
          className="h-8 px-2.5 text-xs"
        >
          Redo
        </Button>
        <Button
          variant="secondary"
          disabled={!preview && !canPreview}
          onClick={onTogglePreview}
          className="h-8 px-2.5 text-xs"
        >
          {preview ? 'Back to editing' : 'Preview build'}
        </Button>
        <Button variant="icon" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </Button>
      </div>
    </header>
  )
}

export function NeuralNetCanvasBar({
  d,
  preview,
  total,
  nowWords,
  onGoStep,
  onChangeView,
  onEdit,
}) {
  if (preview) {
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-panel px-3 py-2">
        <button
          type="button"
          aria-label="Previous step"
          disabled={preview.step <= 0}
          onClick={() => onGoStep(preview.step - 1)}
          className={STEP_BTN}
        >
          ◀
        </button>
        <span className="text-xs font-medium tabular-nums text-text-primary">
          Step {preview.step} of {total}
        </span>
        <button
          type="button"
          aria-label="Next step"
          disabled={preview.step >= total}
          onClick={() => onGoStep(preview.step + 1)}
          className={STEP_BTN}
        >
          ▶
        </button>
        {nowWords && (
          <span className="min-w-0 truncate text-xs text-text-secondary">{nowWords}</span>
        )}
      </div>
    )
  }

  const isBlocks = d.view === 'blocks'
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border bg-panel px-3 py-2">
      <SegmentedControl
        label="View"
        value={d.view}
        options={VIEW_OPTIONS}
        onChange={onChangeView}
      />
      <label className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
        <span>Flow</span>
        <select
          aria-label="Flow"
          value={d.flow}
          disabled={!isBlocks}
          onChange={(ev) =>
            onEdit((m) => {
              m.flow = ev.target.value
            })
          }
          className="rounded-md border border-border bg-secondary px-2 py-1 text-xs text-text-primary outline-none focus:border-brand disabled:opacity-50"
        >
          {FLOW_OPTIONS.map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <CheckOption
        label="Fold norms and activations"
        checked={d.fold}
        disabled={!isBlocks}
        onChange={(checked) =>
          onEdit((m) => {
            m.fold = checked
          })
        }
      />
      <CheckOption
        label="Shapes on arrows"
        checked={d.shapes}
        disabled={!isBlocks}
        onChange={(checked) =>
          onEdit((m) => {
            m.shapes = checked
          })
        }
      />
    </div>
  )
}
