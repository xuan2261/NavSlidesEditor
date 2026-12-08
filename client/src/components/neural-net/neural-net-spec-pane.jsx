export function NeuralNetSpecPane({ spec, specRef, preview, M, onSpecChange, onSelectLine }) {
  const errors = M?.errors || []
  const weighted = (M?.nodes || []).filter((n) => n.params > 0).length
  const totalParams = Number.isFinite(M?.total) ? M.total.toLocaleString('en-US') : '0'
  const statusText = errors.length
    ? `${errors.length} ${errors.length === 1 ? 'problem' : 'problems'}`
    : `${totalParams} parameters · ${weighted} layers with weights`

  const handleKeyDown = (ev) => {
    if (ev.key !== 'Tab' || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey) return
    ev.preventDefault()
    const el = ev.currentTarget
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = `${spec.slice(0, start)}  ${spec.slice(end)}`
    onSpecChange(next)
    requestAnimationFrame(() => {
      if (specRef.current) specRef.current.setSelectionRange(start + 2, start + 2)
    })
  }

  return (
    <section
      aria-label="Network specification"
      className="flex w-[260px] shrink-0 flex-col border-r border-border bg-panel lg:w-[300px]"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-xs font-semibold text-text-primary">Spec</span>
        <span className="text-[11px] text-text-muted">One layer per line</span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-2.5">
        <textarea
          ref={specRef}
          value={spec}
          spellCheck={false}
          disabled={Boolean(preview)}
          aria-label="The network, one layer a line"
          onChange={(ev) => onSpecChange(ev.target.value)}
          onKeyDown={handleKeyDown}
          className="min-h-0 w-full flex-1 resize-none rounded-md border border-border bg-secondary p-2.5 font-mono text-xs leading-relaxed text-text-primary outline-none focus:border-brand disabled:opacity-60"
        />

        <div
          role="status"
          aria-live="polite"
          className={`mt-2 text-xs font-medium ${
            errors.length ? 'text-amber-400' : 'text-text-secondary'
          }`}
        >
          {statusText}
        </div>

        {errors.length > 0 && (
          <div className="mt-2 flex max-h-36 flex-col gap-1 overflow-y-auto pr-0.5">
            {errors.map((err, idx) => (
              <button
                key={`${err.line}-${idx}`}
                type="button"
                onClick={() => onSelectLine(err.line)}
                className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-left text-[11px] leading-snug text-amber-200 transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <b className="font-semibold">Line {err.line}</b> · {err.msg}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
