import { useId, useState } from 'react'
import { parseDrawingPathsDraft } from './drawing-path-data'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function DrawingPathProperties({ element, onUpdate }) {
  const { t } = useUiTranslation()
  const id = useId()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState(null)
  const locked = element.locked === true
  return (
    <div className="mb-2.5">
      <label htmlFor={id} className="block text-[11px] text-text-muted mb-1">
        {t('properties.misc.drawingPathData')}
      </label>
      <textarea
        id={id}
        aria-label={t('properties.misc.drawingPathData')}
        data-testid="prop-drawing-path-data"
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        aria-invalid={error ? 'true' : undefined}
        disabled={locked}
        spellCheck={false}
        className="w-full min-h-[120px] bg-card border border-border text-text-primary px-2 py-1.5 rounded text-[11px] font-mono resize-y"
        value={draft ?? JSON.stringify(element.paths || [], null, 2)}
        onBlur={() => {
          if (!error) setDraft(null)
        }}
        onChange={(event) => {
          if (locked) return
          const value = event.target.value
          setDraft(value)
          let paths
          try {
            paths = parseDrawingPathsDraft(value)
          } catch (invalid) {
            setError(invalid.message)
            return
          }
          setError(null)
          onUpdate({ paths })
        }}
      />
      <p id={`${id}-help`} className="text-[10px] text-text-muted">
        {t('properties.misc.drawingPathHelp')}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[11px] text-red-400">
          {t('properties.misc.drawingPathError', { error })}
        </p>
      )}
    </div>
  )
}
