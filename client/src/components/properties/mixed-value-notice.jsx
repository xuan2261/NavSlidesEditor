import { useUiTranslation } from '../../i18n/ui-locale'

export default function MixedValueNotice({ id, isMixed, onApply, label }) {
  const { t } = useUiTranslation()
  if (!isMixed) return null
  return (
    <div className="text-[11px] text-text-muted">
      <span id={id}>{t('common.multipleValues')}</span>
      <button
        type="button"
        aria-label={t('common.applyPrimaryAttrToAll', { label })}
        className="ml-2 text-accent underline"
        onClick={onApply}
      >
        {t('common.applyPrimaryToAll')}
      </button>
    </div>
  )
}
