import { useEffect, useMemo, useRef } from 'react'
import { normalizeElementAction, resolveEffectiveElements } from 'revealjs-shared'
import { RUN_ACTION_KINDS } from 'revealjs-shared/src/pptx-text-hyperlinks.js'
import { Button, Input, Select } from '../../components/ui'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedActionKindLabel } from '../../i18n/catalog-labels'

const KINDS = [
  ['none', 'No action'],
  ['url', 'Open URL'],
  ['slide', 'Go to slide'],
  ['next', 'Next slide'],
  ['previous', 'Previous slide'],
  ['first', 'First slide'],
  ['last', 'Last slide'],
  ['email', 'Send email'],
  ['download', 'Download file'],
  ['show', 'Show element'],
  ['hide', 'Hide element'],
  ['toggle', 'Toggle element'],
  ['score-add', 'Add score'],
  ['score-subtract', 'Subtract score'],
  ['reset-slide', 'Reset slide'],
]
const URL_KINDS = new Set(['url', 'email', 'download'])
const NAV_KINDS = new Set(['next', 'previous', 'first', 'last'])
const VISIBILITY_KINDS = new Set(['show', 'hide', 'toggle'])
const SCORE_KINDS = new Set(['score-add', 'score-subtract'])

function slideChoices(presentation, t) {
  return (presentation?.slides || [])
    .flatMap((slide, horizontal) => [
      { id: slide.id, label: t('properties.actions.slideLabel', { num: horizontal + 1 }) },
      ...(slide.children || []).map((child, vertical) => ({
        id: child.id,
        label: t('properties.actions.slideLabel', { num: `${horizontal + 1}.${vertical + 1}` }),
      })),
    ])
    .filter((slide) => typeof slide.id === 'string' && slide.id)
}

/** Shared controls for every existing element; action execution belongs to the presentation runtime. */
export default function ActionControls({
  element,
  onUpdate,
  presentation,
  slide,
  compact = false,
  runScoped = false,
}) {
  const { t } = useUiTranslation()
  const draft = element.action || null
  const validation = normalizeElementAction(draft)
  const editorRef = useRef(null)
  useEffect(() => {
    const focus = (event) => {
      if (event.detail?.elementId !== element.id) return
      editorRef.current?.querySelector('select, input')?.focus()
    }
    window.addEventListener('navslides:focus-action', focus)
    return () => window.removeEventListener('navslides:focus-action', focus)
  }, [element.id])
  const kind = draft?.kind || 'none'
  const update = (patch) => {
    const next = { ...(draft || { kind: 'url' }), ...patch }
    if ('targetElementId' in patch) delete next.referenceError
    onUpdate?.({ action: next })
  }
  const clear = () => onUpdate?.({ action: null })
  const begin = (nextKind) => {
    if (nextKind === 'none') return clear()
    const next = VISIBILITY_KINDS.has(nextKind)
      ? { kind: nextKind, targetElementId: '' }
      : SCORE_KINDS.has(nextKind)
        ? { kind: nextKind, variableId: '', amount: 1 }
        : nextKind === 'reset-slide'
          ? { kind: nextKind, resetVariables: false }
          : NAV_KINDS.has(nextKind)
            ? { kind: nextKind }
            : { kind: nextKind, ...(nextKind === 'slide' ? { slideId: '' } : { url: '' }) }
    onUpdate?.({ action: next })
  }
  const classes = compact
    ? 'w-28 h-7 rounded border border-border bg-secondary px-1 text-[11px]'
    : 'w-full bg-card border border-border text-text-primary px-2 py-1.5 rounded-sm text-xs'
  const slides = slideChoices(presentation, t)
  const targets = useMemo(() => {
    const elements = slide?.layoutId
      ? resolveEffectiveElements(slide, presentation?.layoutMasters).elements
      : slide?.elements || []
    return elements.filter((target) => !target.hidden)
  }, [slide, presentation?.layoutMasters])
  const variables = presentation?.interactionVariables || []
  const missingTarget =
    slide &&
    VISIBILITY_KINDS.has(kind) &&
    draft?.targetElementId &&
    !targets.some((target) => target.id === draft.targetElementId)
  const missingVariable =
    SCORE_KINDS.has(kind) &&
    draft?.variableId &&
    !variables.some((variable) => variable.id === draft.variableId)
  const missingSlide =
    kind === 'slide' &&
    draft?.slideId &&
    presentation &&
    slides.filter((candidate) => candidate.id === draft.slideId).length !== 1
  const error =
    draft?.referenceError ||
    validation.error ||
    (missingSlide
      ? t('properties.actions.missingSlideError')
      : missingTarget
        ? t('properties.actions.missingTargetError')
        : missingVariable
          ? t('properties.actions.missingVariableError')
          : '')
  return (
    <div
      ref={editorRef}
      className={compact ? 'flex items-center gap-1' : 'flex flex-col gap-2'}
      data-action-editor
    >
      <label className={compact ? 'sr-only' : 'text-[11px] text-text-muted'}>
        <Select
          aria-label={
            runScoped ? t('properties.actions.runAction') : t('properties.actions.elementAction')
          }
          className={classes}
          value={kind}
          onChange={(event) => begin(event.target.value)}
        >
          {KINDS.filter(
            ([value]) => !runScoped || value === 'none' || RUN_ACTION_KINDS.has(value)
          ).map(([value, label]) => (
            <option key={value} value={value}>
              {getLocalizedActionKindLabel(value, label, t)}
            </option>
          ))}
        </Select>
      </label>
      {kind === 'slide' && (
        <Select
          aria-label={t('properties.actions.destinationSlide')}
          className={classes}
          value={draft?.slideId || ''}
          onChange={(event) => update({ slideId: event.target.value })}
        >
          <option value="">{t('properties.actions.chooseSlide')}</option>
          {missingSlide && (
            <option value={draft.slideId}>{t('properties.actions.unavailableDestination')}</option>
          )}
          {slides.map((slideItem) => (
            <option key={slideItem.id} value={slideItem.id}>
              {slideItem.label}
            </option>
          ))}
        </Select>
      )}
      {VISIBILITY_KINDS.has(kind) && (
        <Select
          aria-label={t('properties.actions.targetElement')}
          className={classes}
          value={draft?.targetElementId || ''}
          onChange={(event) => update({ targetElementId: event.target.value })}
        >
          <option value="">{t('properties.actions.chooseElement')}</option>
          {missingTarget && (
            <option value={draft.targetElementId}>
              {t('properties.actions.unavailableTarget')}
            </option>
          )}
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.name || `${target.type}: ${target.id}`}
            </option>
          ))}
        </Select>
      )}
      {SCORE_KINDS.has(kind) && (
        <>
          <Select
            aria-label={t('properties.actions.scoreVariable')}
            className={classes}
            value={draft?.variableId || ''}
            onChange={(event) => update({ variableId: event.target.value })}
          >
            <option value="">{t('properties.actions.chooseVariable')}</option>
            {missingVariable && (
              <option value={draft.variableId}>
                {t('properties.actions.unavailableVariable')}
              </option>
            )}
            {variables.map((variable) => (
              <option key={variable.id} value={variable.id}>
                {variable.name}
              </option>
            ))}
          </Select>
          <Input
            aria-label={t('properties.actions.scoreAmount')}
            type="number"
            min="0.000001"
            max="1000000"
            step="any"
            className={classes}
            value={draft?.amount ?? ''}
            onChange={(event) =>
              update({ amount: event.target.value === '' ? NaN : Number(event.target.value) })
            }
          />
        </>
      )}
      {kind === 'reset-slide' && (
        <label className="text-xs">
          <input
            aria-label={t('properties.actions.resetDeckVariables')}
            type="checkbox"
            checked={draft?.resetVariables === true}
            onChange={(event) => update({ resetVariables: event.target.checked })}
          />
          {t('properties.actions.resetDeckVariablesHint')}
        </label>
      )}
      {!compact && !runScoped && (
        <Select
          aria-label={t('properties.actions.initialVisibility')}
          className={classes}
          value={element.initialVisibility || 'visible'}
          onChange={(event) => onUpdate?.({ initialVisibility: event.target.value })}
        >
          <option value="visible">{t('properties.actions.initiallyVisible')}</option>
          <option value="hidden">{t('properties.actions.initiallyHidden')}</option>
        </Select>
      )}
      {URL_KINDS.has(kind) && (
        <Input
          aria-label={t('properties.actions.actionUrl')}
          className={classes}
          value={draft?.url || ''}
          placeholder={kind === 'email' ? 'mailto:name@example.com' : 'https://example.com'}
          onChange={(event) => update({ url: event.target.value })}
        />
      )}
      {URL_KINDS.has(kind) && (
        <label className="flex items-center gap-1 text-[11px] text-text-muted">
          <input
            aria-label={t('properties.actions.openInNewWindow')}
            type="checkbox"
            checked={draft?.target === 'new'}
            onChange={(event) => update({ target: event.target.checked ? 'new' : 'same' })}
          />
          {t('properties.actions.newWindow')}
        </label>
      )}
      {kind !== 'none' && (
        <>
          <Input
            aria-label={t('properties.actions.actionLabel')}
            className={classes}
            value={draft?.label || ''}
            placeholder={t('properties.actions.accessibleLabelPlaceholder')}
            onChange={(event) => update({ label: event.target.value })}
          />
          {!runScoped && (
            <label className="flex items-center gap-1 text-[11px] text-text-muted">
              <input
                aria-label={t('properties.actions.transparentHotspot')}
                type="checkbox"
                checked={draft?.hotspot === true}
                onChange={(event) => update({ hotspot: event.target.checked })}
              />
              {t('properties.actions.transparentHotspot')}
            </label>
          )}
        </>
      )}
      {error && (
        <span role="alert" className="text-[11px] text-danger">
          {error}
        </span>
      )}
      {!compact && kind !== 'none' && (
        <Button variant="ghost" className="self-start text-[11px]" onClick={clear}>
          {t('properties.actions.clearAction')}
        </Button>
      )}
    </div>
  )
}
