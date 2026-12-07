import { Globe, Languages } from 'lucide-react'
import deckLang from 'revealjs-shared/src/deck-lang.js'
import { Button } from './ui'
import { formatLangDisplay } from './translation-review-helpers'

const { cleanLang } = deckLang

export function EditLanguageSwitch({
  deckLang: sourceCode,
  languages,
  activeLang,
  onChangeLang,
  onOpenManager,
}) {
  const source = cleanLang(sourceCode) || sourceCode || 'en'
  const targets = Array.isArray(languages)
    ? [
        ...new Set(
          languages.map((code) => cleanLang(code) || code).filter((c) => c && c !== source)
        ),
      ]
    : []
  const currentValue = activeLang && activeLang !== source ? activeLang : ''

  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-card px-1.5 py-0.5 text-xs text-text-primary">
      <Globe size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
      <select
        aria-label="Editing language"
        value={currentValue}
        onChange={(e) => onChangeLang?.(e.target.value || null)}
        className="ui-coarse-target h-7 max-w-[150px] cursor-pointer rounded bg-transparent px-1 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <option value="">{formatLangDisplay(source)} (Source)</option>
        {targets.map((code) => (
          <option key={code} value={code}>
            {formatLangDisplay(code)}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="ghost"
        onClick={onOpenManager}
        className="h-6 px-1.5 text-[11px] whitespace-nowrap"
      >
        Manage...
      </Button>
    </div>
  )
}

export function TranslationBanner({ activeLang, status, onOpenManager, onExit }) {
  if (!activeLang) return null
  const missing = status?.missing ?? 0
  const stale = status?.stale ?? 0

  return (
    <div
      role="region"
      aria-label="Translation preview banner"
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-accent/40 bg-accent/15 px-4 py-1.5 text-xs text-text-primary"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Languages size={14} className="shrink-0 text-accent" aria-hidden="true" />
        <p className="m-0">
          Viewing translation: <strong>{formatLangDisplay(activeLang)}</strong> • {missing} missing
          / {stale} stale • Edits stay on source until edited in review table
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="secondary"
          onClick={onOpenManager}
          className="min-h-7 px-2.5 py-1 text-xs"
        >
          Review table
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onExit}
          className="min-h-7 px-2.5 py-1 text-xs"
        >
          Back to source
        </Button>
      </div>
    </div>
  )
}
