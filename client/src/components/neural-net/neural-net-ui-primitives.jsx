import { useRef } from 'react'

export const PANEL_CARD_CSS = [
  '.nn-panel-card .pxnn-card{font-size:12px;line-height:1.45;color:var(--text-primary)}',
  '.nn-panel-card .pxnn-card .fam{display:flex;align-items:center;gap:6px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}',
  '.nn-panel-card .pxnn-card .fam i{display:inline-block;width:10px;height:10px;border-radius:3px;border:1px solid}',
  '.nn-panel-card .pxnn-card h3{margin:4px 0 8px;font-size:14px;font-weight:600;color:var(--text-primary)}',
  '.nn-panel-card .pxnn-card p{margin:6px 0;color:var(--text-secondary)}',
  '.nn-panel-card .pxnn-card dl{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:6px 0}',
  '.nn-panel-card .pxnn-card dt{color:var(--text-muted)}',
  '.nn-panel-card .pxnn-card dd{margin:0;font-variant-numeric:tabular-nums;color:var(--text-primary)}',
  '.nn-panel-card .pxnn-card .math{margin:6px 0;padding:6px 8px;border-radius:6px;background:var(--bg-secondary);border:1px solid var(--border);font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.nn-panel-card .pxnn-card .hint{color:var(--text-muted);font-size:11px}',
  '.nn-panel-card .pxnn-card .warn{color:#f5a524}',
  '.nn-panel-card .pxnn-card .bar{height:5px;border-radius:3px;background:var(--bg-hover);overflow:hidden;margin-top:6px}',
  '.nn-panel-card .pxnn-card .bar i{display:block;height:100%;background:var(--brand)}',
].join('\n')

export function SegmentedControl({ label, value, options, disabled = false, onChange }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center rounded-md border border-border bg-secondary p-0.5"
    >
      {options.map(([optVal, optLabel]) => {
        const active = value === optVal
        return (
          <button
            key={optVal}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(optVal)}
            className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              active
                ? 'bg-brand text-white shadow-xs'
                : 'text-text-secondary hover:bg-hover hover:text-text-primary'
            }`}
          >
            {optLabel}
          </button>
        )
      })}
    </div>
  )
}

export function NeuralNetPanelTabs({ tab, tabs, onChange }) {
  const tabRefs = useRef({})

  const handleKeyDown = (ev, index) => {
    let nextIndex = null
    if (ev.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (ev.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (ev.key === 'Home') nextIndex = 0
    else if (ev.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex === null) return
    ev.preventDefault()
    const target = tabs[nextIndex]
    onChange(target.id)
    const btn = tabRefs.current[target.id]
    btn?.focus?.()
    btn?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <div
      role="tablist"
      aria-label="Neural network panels"
      className="flex shrink-0 flex-nowrap overflow-x-auto border-b border-border bg-panel px-1"
    >
      {tabs.map((item, idx) => {
        const active = tab === item.id
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el
            }}
            type="button"
            role="tab"
            id={`nn-tab-${item.id}`}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(ev) => handleKeyDown(ev, idx)}
            className={`shrink-0 cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
              active
                ? 'border-brand text-text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

export function CheckOption({ checked, disabled = false, label, onChange }) {
  return (
    <label
      className={`inline-flex items-center gap-1.5 text-xs ${
        disabled
          ? 'cursor-not-allowed text-text-muted opacity-60'
          : 'cursor-pointer text-text-secondary'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(ev) => onChange(ev.target.checked)}
        className="h-3.5 w-3.5 accent-brand"
      />
      <span>{label}</span>
    </label>
  )
}

export function PanelNote({ children }) {
  return <p className="m-0 text-[11px] leading-relaxed text-text-muted">{children}</p>
}
