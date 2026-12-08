import { PanelNote, SegmentedControl } from './neural-net-ui-primitives'

const SMALL_BTN =
  'cursor-pointer rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50'

export function NeuralNetSettingsTab({ d, preview, place, onEdit, onZoomToResting }) {
  const locked = Boolean(preview)

  return (
    <div
      role="tabpanel"
      aria-labelledby="nn-tab-settings"
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3"
    >
      <label className="flex flex-col gap-1.5 text-xs font-medium text-text-secondary">
        <span>Title</span>
        <input
          type="text"
          maxLength={80}
          value={d.title}
          disabled={locked}
          onChange={(ev) =>
            onEdit((m) => {
              m.title = ev.target.value
            }, 'title')
          }
          placeholder="Network title"
          className="rounded-md border border-border bg-secondary px-2.5 py-1.5 text-xs text-text-primary outline-none focus:border-brand disabled:opacity-50"
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-text-secondary">Colors</span>
        <SegmentedControl
          label="Colors"
          value={d.theme}
          disabled={locked}
          options={[
            ['dark', 'Dark'],
            ['light', 'Light'],
          ]}
          onChange={(theme) =>
            onEdit((m) => {
              m.theme = theme
            })
          }
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <span className="text-xs font-medium text-text-secondary">On the slide</span>
        <PanelNote>
          {d.zoom ? `Starts zoomed into ${d.zoom}` : 'Starts on the whole network.'}
        </PanelNote>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={locked || !place.path || d.zoom === place.path}
            onClick={() =>
              onEdit((m) => {
                m.zoom = place.path
              })
            }
            className={SMALL_BTN}
          >
            Use current view
          </button>
          {d.zoom && (
            <>
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  onEdit((m) => {
                    m.zoom = ''
                  })
                }
                className={SMALL_BTN}
              >
                Reset to whole network
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => onZoomToResting(d.zoom)}
                className={SMALL_BTN}
              >
                Show resting view
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 border-t border-border pt-3">
        <span className="text-xs font-medium text-text-secondary">While presenting</span>
        <SegmentedControl
          label="While presenting"
          value={d.explore}
          disabled={locked}
          options={[
            ['all', 'Clicks zoom in'],
            ['none', 'Cards only'],
          ]}
          onChange={(explore) =>
            onEdit((m) => {
              m.explore = explore
            })
          }
        />
      </div>
    </div>
  )
}

export function NeuralNetPytorchTab({ code, hasErrors, copied, copyError, onCopy }) {
  return (
    <div
      role="tabpanel"
      aria-labelledby="nn-tab-pytorch"
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-primary">PyTorch module</span>
        <button type="button" disabled={hasErrors} onClick={onCopy} className={SMALL_BTN}>
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      {copyError && <p className="m-0 text-[11px] text-amber-400">{copyError}</p>}
      <pre className="m-0 min-h-0 flex-1 overflow-auto rounded-md border border-border bg-secondary p-2.5 font-mono text-[11px] leading-relaxed text-text-primary select-text">
        {code}
      </pre>
    </div>
  )
}
