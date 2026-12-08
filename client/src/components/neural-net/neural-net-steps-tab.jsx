import { BROKEN_STEP_TITLE, isBrokenStep, stepLabel } from './neural-net-runtime-bridge'
import { PanelNote } from './neural-net-ui-primitives'

const ACTION_BTN =
  'w-full cursor-pointer rounded-md border border-border bg-card px-2.5 py-1.5 text-left text-xs font-medium text-text-primary transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50'
const MINI_BTN =
  'inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-border bg-secondary text-[11px] text-text-secondary hover:bg-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40'

export function NeuralNetStepsTab({
  d,
  total,
  preview,
  place,
  groups,
  onAddStep,
  onMoveStep,
  onRemoveStep,
  onStepStartChange,
}) {
  const locked = Boolean(preview)
  const isTable = d.view === 'table'

  const handleGroupStep = (ev) => {
    const val = ev.target.value
    const idx = val.indexOf(':')
    if (idx < 0) return
    const action = val.slice(0, idx)
    const name = val.slice(idx + 1)
    if (action === 'open' || action === 'close') onAddStep({ [action]: name })
  }

  return (
    <div
      role="tabpanel"
      aria-labelledby="nn-tab-steps"
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-primary">Slide steps</span>
        <span className="rounded bg-secondary px-2 py-0.5 text-[11px] text-text-secondary">
          {total === 0 ? 'None' : `${total} ${total === 1 ? 'step' : 'steps'}`}
        </span>
      </div>

      {d.steps.length === 0 ? (
        <PanelNote>
          Add steps to reveal layers, animate a pass, or zoom into details as you advance the slide.
        </PanelNote>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {d.steps.map((step, index) => {
            const broken = isBrokenStep(d, step, groups)
            return (
              <li
                key={index}
                title={broken ? BROKEN_STEP_TITLE : undefined}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs ${
                  broken
                    ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
                    : 'border-border bg-card text-text-primary'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">
                  <span className="mr-1 text-text-muted">{index + 1}.</span>
                  {stepLabel(step)}
                </span>
                {broken && (
                  <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    Broken
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Earlier"
                  title="Earlier"
                  disabled={locked || index === 0}
                  onClick={() => onMoveStep(index, -1)}
                  className={MINI_BTN}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Later"
                  title="Later"
                  disabled={locked || index === d.steps.length - 1}
                  onClick={() => onMoveStep(index, 1)}
                  className={MINI_BTN}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remove step ${index + 1}`}
                  title={`Remove step ${index + 1}`}
                  disabled={locked}
                  onClick={() => onRemoveStep(index)}
                  className={MINI_BTN}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ol>
      )}

      <div className="flex flex-col gap-1.5 border-t border-border pt-3">
        <span className="text-[11px] font-medium text-text-secondary">Add a step</span>
        {[
          ['Build it, layer by layer', { build: true }, locked || isTable],
          ['Forward pass', { pass: 'forward' }, locked || isTable],
          ['Backward pass', { pass: 'backward' }, locked || isTable],
          ['Zoom here as a step', { zoom: place.path }, locked || !place.depth],
          ['Zoom out to the network', { zoom: '' }, locked],
        ].map(([label, step, disabled]) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={() => onAddStep(step)}
            className={ACTION_BTN}
          >
            {label}
          </button>
        ))}

        {groups.length > 0 && (
          <select
            aria-label="Open or close a block…"
            value=""
            disabled={locked}
            onChange={handleGroupStep}
            className="w-full rounded-md border border-border bg-secondary px-2 py-1.5 text-xs text-text-primary outline-none focus:border-brand disabled:opacity-50"
          >
            <option value="" disabled>
              Open or close a block…
            </option>
            {groups.map((name) => (
              <optgroup key={name} label={name}>
                <option value={`open:${name}`}>Open {name}</option>
                <option value={`close:${name}`}>Close {name}</option>
              </optgroup>
            ))}
          </select>
        )}
      </div>

      <label className="flex flex-col gap-1 border-t border-border pt-3 text-xs text-text-secondary">
        <span>First step at slide step</span>
        <input
          type="number"
          min={1}
          max={1000}
          value={d.stepStart}
          disabled={locked}
          onChange={(ev) => onStepStartChange(ev.target.value)}
          className="w-24 rounded-md border border-border bg-secondary px-2 py-1 text-xs text-text-primary outline-none focus:border-brand disabled:opacity-50"
        />
      </label>
    </div>
  )
}
