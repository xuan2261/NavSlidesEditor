import { useMemo, useRef, useState } from 'react'
import { Check, ClipboardPaste, Copy, Download, Languages, Loader2, Play, X } from 'lucide-react'
import deckLang from 'revealjs-shared/src/deck-lang.js'
import translations from 'revealjs-shared/src/translations.js'
import { aiTranslate } from '../utils/ai'
import { copyTextToClipboard } from '../utils/copy-to-clipboard'
import { Button, ModalShell, Select } from './ui'
import * as h from './translation-review-helpers'

const { COMMON_LANGS, cleanLang } = deckLang
const {
  addLanguage,
  deckLanguages,
  removeLanguage,
  setTranslation,
  translationSegments,
  translationStatus,
} = translations
const BTN = 'min-h-7 px-2.5 py-1 text-xs'
const TH = 'border-b border-border px-3 py-2 text-xs font-medium text-text-muted'
const FIELD =
  'w-full rounded border border-border bg-secondary px-2 py-1 text-xs text-text-primary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25'

export default function TranslationReviewModal({
  presentation,
  onUpdatePresentation,
  onApplyLegacyTranslate,
  onExportHtmlLang,
  onPresentLang,
  onClose,
}) {
  const [selectedLang, setSelectedLang] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showPaste, setShowPaste] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [translating, setTranslating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [statusMsg, setStatusMsg] = useState('')
  const lastExportRef = useRef(null)

  const sourceLang = cleanLang(presentation?.lang) || 'en'
  const targetLangs = useMemo(() => deckLanguages(presentation), [presentation])
  const activeLang = targetLangs.includes(selectedLang) ? selectedLang : targetLangs[0] || ''
  const shareLang = cleanLang(presentation?.shareLang) || ''
  const counts = useMemo(
    () =>
      activeLang
        ? translationStatus(presentation, activeLang)
        : { total: 0, missing: 0, current: 0, stale: 0, draft: 0 },
    [presentation, activeLang]
  )
  const allSegs = useMemo(
    () => (activeLang ? translationSegments(presentation, activeLang) : []),
    [presentation, activeLang]
  )
  const rows = useMemo(
    () => (statusFilter === 'all' ? allSegs : allSegs.filter((s) => s.status === statusFilter)),
    [allSegs, statusFilter]
  )
  const slideLabels = useMemo(() => h.buildSlideLabelMap(presentation), [presentation])
  const addable = useMemo(
    () => COMMON_LANGS.filter((c) => c !== sourceLang && !targetLangs.includes(c)),
    [sourceLang, targetLangs]
  )
  const sourceOpts = useMemo(
    () => (COMMON_LANGS.includes(sourceLang) ? COMMON_LANGS : [sourceLang, ...COMMON_LANGS]),
    [sourceLang]
  )

  const handleAiTranslate = async () => {
    const pending = allSegs.filter((s) => s.status === 'missing' || s.status === 'stale')
    if (!activeLang || !pending.length) return
    setTranslating(true)
    setError('')
    try {
      const targetName = h.formatLangLabel(activeLang)
      for (let i = 0; i < pending.length; i += 20) {
        setStatusMsg(
          `Translating ${i + 1}-${Math.min(i + 20, pending.length)} of ${pending.length}...`
        )
        const chunk = pending.slice(i, i + 20)
        const data = await aiTranslate(
          chunk.map((s, idx) => ({ id: String(i + idx), html: s.source })),
          targetName
        )
        onUpdatePresentation((prev) =>
          h.applyAiTranslationChunk(prev, activeLang, chunk, i, data?.translations)
        )
      }
      setStatusMsg(`Translated ${pending.length} segment(s) as draft.`)
    } catch (err) {
      setError(err.message || 'AI translation failed')
    } finally {
      setTranslating(false)
    }
  }

  const handleCopyPack = async () => {
    if (!activeLang) return
    setError('')
    const pack = h.buildTranslationExportPack(presentation, activeLang)
    lastExportRef.current = { lang: activeLang, segments: pack.segments }
    if (!(await copyTextToClipboard(JSON.stringify(pack, null, 2)))) return setError('Copy failed.')
    setCopied(true)
    setStatusMsg(
      `Copied ${pack.segments.length} segment(s) for ${h.formatLangDisplay(activeLang)}.`
    )
    setTimeout(() => setCopied(false), 2000)
  }

  const handleApplyPaste = () => {
    setError('')
    const parsed = h.parseTranslationReplyPack(pasteText)
    if (!parsed.ok) return setError(parsed.error)
    const exp = lastExportRef.current?.lang === activeLang ? lastExportRef.current.segments : null
    const preview = h.applyTranslationReplyItems(presentation, activeLang, parsed.items, exp)
    if (!preview.appliedCount) return setError('No matching segments found for pasted IDs.')
    onUpdatePresentation(
      (prev) => h.applyTranslationReplyItems(prev, activeLang, parsed.items, exp).deck
    )
    setPasteText('')
    setShowPaste(false)
    setStatusMsg(`Applied ${preview.appliedCount} translation(s) as draft.`)
  }

  return (
    <ModalShell
      title="Multilingual Translations"
      titleId="translation-review-modal-title"
      size="xl"
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-3 mb-4 sm:grid-cols-3">
        <div>
          <label htmlFor="translation-source-lang" className="block text-xs text-text-muted mb-1">
            Source language
          </label>
          <Select
            id="translation-source-lang"
            value={sourceLang}
            onChange={(e) => onUpdatePresentation((p) => ({ ...p, lang: e.target.value }))}
          >
            {sourceOpts.map((c) => (
              <option key={c} value={c}>
                {h.formatLangDisplay(c)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="translation-add-lang" className="block text-xs text-text-muted mb-1">
            Add target language
          </label>
          <Select
            id="translation-add-lang"
            value=""
            onChange={(e) => {
              if (e.target.value) {
                onUpdatePresentation((p) => addLanguage(p, e.target.value))
                setSelectedLang(e.target.value)
                setStatusFilter('all')
                setError('')
              }
            }}
          >
            <option value="">+ Add language...</option>
            {addable.map((c) => (
              <option key={c} value={c}>
                {h.formatLangDisplay(c)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="translation-share-lang" className="block text-xs text-text-muted mb-1">
            Default share language
          </label>
          <Select
            id="translation-share-lang"
            value={shareLang}
            onChange={(e) =>
              onUpdatePresentation((p) => {
                const n = { ...p }
                if (e.target.value) n.shareLang = e.target.value
                else delete n.shareLang
                return n
              })
            }
          >
            <option value="">Auto (viewer browser)</option>
            <option value={sourceLang}>{h.formatLangDisplay(sourceLang)} (source)</option>
            {targetLangs.map((c) => (
              <option key={c} value={c}>
                {h.formatLangDisplay(c)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {targetLangs.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 mb-3"
          role="group"
          aria-label="Target languages"
        >
          {targetLangs.map((code) => (
            <div
              key={code}
              className={`inline-flex items-center rounded-md border text-xs ${activeLang === code ? 'border-accent bg-accent/15 text-text-primary font-medium' : 'border-border bg-secondary text-text-secondary'}`}
            >
              <button
                type="button"
                aria-pressed={activeLang === code}
                onClick={() => setSelectedLang(code)}
                className="px-2.5 py-1 cursor-pointer hover:text-text-primary rounded-l-md"
              >
                {h.formatLangDisplay(code)}
              </button>
              <button
                type="button"
                aria-label={`Remove ${h.formatLangLabel(code)}`}
                onClick={() => onUpdatePresentation((p) => removeLanguage(p, code))}
                className="px-1.5 py-1 text-text-muted hover:text-danger cursor-pointer rounded-r-md"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      )}
      {statusMsg && !error && (
        <div
          role="status"
          className="mb-3 rounded-md border border-border bg-secondary px-3 py-2 text-xs text-text-primary"
        >
          {statusMsg}
        </div>
      )}
      {!activeLang ? (
        <div className="rounded-md border border-border bg-secondary p-6 text-center text-sm text-text-muted">
          <p className="mb-3">Add a target language above to review and manage translations.</p>
          {typeof onApplyLegacyTranslate === 'function' && (
            <Button variant="ghost" onClick={onApplyLegacyTranslate}>
              Legacy In-Place Translate
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div
              className="flex flex-wrap gap-1"
              role="group"
              aria-label="Filter translation status"
            >
              {h.STATUS_FILTERS.map(([k, lbl, ck]) => (
                <Button
                  key={k}
                  variant={statusFilter === k ? 'primary' : 'secondary'}
                  aria-pressed={statusFilter === k}
                  onClick={() => setStatusFilter(k)}
                  className={BTN}
                >
                  {lbl} ({counts[ck]})
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="primary"
                disabled={translating || counts.missing + counts.stale === 0}
                onClick={handleAiTranslate}
                className={BTN}
              >
                {translating ? (
                  <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Languages size={13} aria-hidden="true" />
                )}{' '}
                AI Translate Missing/Stale
              </Button>
              <Button variant="secondary" onClick={handleCopyPack} className={BTN}>
                {copied ? (
                  <Check size={13} aria-hidden="true" />
                ) : (
                  <Copy size={13} aria-hidden="true" />
                )}{' '}
                Copy AI Prompt
              </Button>
              <Button
                variant="secondary"
                aria-expanded={showPaste}
                onClick={() => setShowPaste((v) => !v)}
                className={BTN}
              >
                <ClipboardPaste size={13} aria-hidden="true" /> Paste AI JSON
              </Button>
              {typeof onPresentLang === 'function' && (
                <Button
                  variant="secondary"
                  onClick={() => onPresentLang(activeLang)}
                  className={BTN}
                >
                  <Play size={13} aria-hidden="true" /> Present ({activeLang})
                </Button>
              )}
              {typeof onExportHtmlLang === 'function' && (
                <Button
                  variant="secondary"
                  onClick={() => onExportHtmlLang(activeLang)}
                  className={BTN}
                >
                  <Download size={13} aria-hidden="true" /> Export HTML ({activeLang})
                </Button>
              )}
              {typeof onApplyLegacyTranslate === 'function' && (
                <Button variant="ghost" onClick={onApplyLegacyTranslate} className={BTN}>
                  Legacy In-Place Translate
                </Button>
              )}
            </div>
          </div>
          {showPaste && (
            <div className="mb-3 rounded-md border border-border bg-secondary p-3">
              <label
                htmlFor="translation-paste-json"
                className="block text-xs font-medium text-text-primary mb-1"
              >
                Paste AI JSON reply
              </label>
              <textarea
                id="translation-paste-json"
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder='{"segments": [{"id": 1, "translation": "..."}]}'
                className={`${FIELD} bg-card p-2 font-mono`}
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setShowPaste(false)} className={BTN}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={handleApplyPaste} className={BTN}>
                  Apply JSON
                </Button>
              </div>
            </div>
          )}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="translation-table-caption"
            className="overflow-auto max-h-[50vh] border border-border rounded bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
              <caption id="translation-table-caption" className="sr-only">
                Translation review table
              </caption>
              <thead className="sticky top-0 z-10 bg-card">
                <tr>
                  <th scope="col" className={`${TH} w-[150px]`}>
                    Location
                  </th>
                  <th scope="col" className={TH}>
                    Source
                  </th>
                  <th scope="col" className={TH}>
                    Translation
                  </th>
                  <th scope="col" className={`${TH} w-[96px]`}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-xs text-text-muted">
                      No segments match this filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((seg) => {
                    const loc = h.formatSegmentLocation(seg, slideLabels)
                    return (
                      <tr
                        key={`${seg.scope}:${seg.slideId || ''}:${seg.elementId || ''}:${seg.pathKey}`}
                        className="align-top"
                      >
                        <th
                          scope="row"
                          className="border-b border-border px-3 py-2 text-xs font-medium text-text-muted"
                        >
                          {loc}
                        </th>
                        <td className="border-b border-border px-3 py-2 text-xs text-text-primary whitespace-pre-wrap break-words max-w-[260px]">
                          {seg.source}
                        </td>
                        <td className="border-b border-border px-3 py-2">
                          <textarea
                            rows={2}
                            aria-label={`Translation for ${loc}`}
                            value={seg.translation ?? ''}
                            onChange={(e) =>
                              onUpdatePresentation((p) =>
                                setTranslation(p, activeLang, seg, e.target.value, { draft: false })
                              )
                            }
                            className={`${FIELD} min-w-[180px]`}
                          />
                        </td>
                        <td className="border-b border-border px-3 py-2">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium capitalize ${h.STATUS_BADGES[seg.status] || h.STATUS_BADGES.missing}`}
                          >
                            {seg.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </ModalShell>
  )
}
