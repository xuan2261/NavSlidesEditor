import React from 'react'
import { Button } from './ui/Button'
import { useUiTranslation } from '../i18n/ui-locale'

export function FidelityStatus({ status }) {
  const { t } = useUiTranslation()
  const label =
    status === 'original-only'
      ? t('ribbon.file.fidelity.originalOnly')
      : t('ribbon.file.fidelity.sourceBacked')
  return (
    <p
      data-testid="pptx-fidelity-status"
      role="status"
      aria-label={label}
      aria-live="polite"
      className="text-sm text-text-secondary"
    >
      {label}
    </p>
  )
}

export function EditabilityTierBadge({ tier }) {
  const { t } = useUiTranslation()
  const tierLabel =
    tier === 'original-only'
      ? t('ribbon.file.fidelity.originalTier')
      : t('ribbon.file.fidelity.structuralTier')
  return (
    <span className="inline-flex rounded-lg border border-border bg-card px-2 py-1 text-xs text-text-secondary">
      {t('ribbon.file.fidelity.editability', { tier: tierLabel })}
    </span>
  )
}

export function PptxExportChoices({ capabilities, actions, busy = false }) {
  const { t } = useUiTranslation()
  const options = [
    ['original', t('ribbon.file.fidelity.downloadOriginal'), actions.downloadOriginal],
    ['validatedEdited', t('ribbon.file.fidelity.exportValidated'), actions.exportValidatedRevision],
    [
      'reconstructed',
      t('ribbon.file.fidelity.generateReconstructed'),
      actions.generateReconstructed,
    ],
  ]
  return (
    <fieldset className="rounded-xl border border-border bg-card p-4">
      <legend className="px-1 font-serif text-base text-text-primary">
        {t('ribbon.file.fidelity.exportChoices')}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([key, label, action]) => {
          const capability = capabilities?.[key]
          const unavailableReason = !capability?.available
            ? capability?.reason || capability?.guidance || t('ribbon.file.fidelity.unavailable')
            : undefined
          return (
            <Button
              key={key}
              data-testid={`pptx-export-${key}`}
              variant={key === 'original' ? 'primary' : 'secondary'}
              disabled={busy || !capability?.available}
              aria-description={unavailableReason}
              title={unavailableReason}
              onClick={action}
            >
              {label}
            </Button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-text-muted">{t('ribbon.file.fidelity.reconstructedNote')}</p>
    </fieldset>
  )
}

export function FidelityRecoveryPanel({ conflict, onReload }) {
  const { t } = useUiTranslation()
  if (!conflict) return null
  return (
    <section
      role="alert"
      aria-live="assertive"
      className="rounded-xl border border-danger/40 bg-card p-4 text-sm text-text-primary"
    >
      <h3 className="font-serif text-base">{t('ribbon.file.fidelity.revisionConflict')}</h3>
      <p>{t('ribbon.file.fidelity.conflictBody')}</p>
      <Button variant="secondary" className="mt-2" onClick={onReload}>
        {t('ribbon.file.fidelity.reloadAndReview')}
      </Button>
    </section>
  )
}

export function PptxFidelityPanel({ contract, actions, conflict, onReload, busy }) {
  const { t } = useUiTranslation()
  if (!contract) return null
  return (
    <aside
      data-testid="pptx-fidelity-panel"
      aria-label={t('ribbon.file.fidelity.panelLabel')}
      className="w-full min-w-0 space-y-3 rounded-2xl bg-secondary p-4"
    >
      <FidelityStatus status={contract.fidelity.status} />
      <EditabilityTierBadge tier={contract.fidelity.editabilityTier} />
      <PptxExportChoices capabilities={contract.exports} actions={actions} busy={busy} />
      {!contract.officeCli.available && <p role="note">{contract.officeCli.guidance}</p>}
      <FidelityRecoveryPanel conflict={conflict} onReload={onReload} />
    </aside>
  )
}
