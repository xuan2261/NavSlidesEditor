// QuickAccessToolbar.jsx — fixed 32px quick actions before the ribbon header
// Props: { onSave, onUndo, onRedo, saving, hasChanges, saveStatus, saveError }
import { useCallback } from 'react'
import { AlertCircle, CheckCircle2, Loader2, Redo2, Save, Undo2 } from 'lucide-react'
import { useUiTranslation } from '../i18n/ui-locale'

export default function QuickAccessToolbar({
  onSave,
  onRetry,
  retryAvailable = true,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  saving,
  hasChanges,
  saveStatus,
  saveError,
}) {
  const { t } = useUiTranslation()

  const handleUndo = useCallback(() => {
    onUndo?.()
  }, [onUndo])

  const handleRedo = useCallback(() => {
    onRedo?.()
  }, [onRedo])

  const statusTitle =
    saveStatus === 'error'
      ? t('quickAccess.saveFailedDetail', { error: saveError || t('quickAccess.unknownError') })
      : saveStatus === 'saved'
        ? t('quickAccess.saved')
        : saveStatus === 'saving'
          ? t('quickAccess.saving')
          : ''

  return (
    <div
      className="tour-step-quick-access flex items-center gap-1 shrink-0"
      role="toolbar"
      aria-label={t('quickAccess.toolbarLabel')}
    >
      {/* Save */}
      <button
        className="ui-coarse-target ui-coarse-target-square flex h-7 w-7 items-center justify-center rounded text-text-muted transition-colors hover:bg-hover hover:text-text-primary"
        onClick={onSave}
        disabled={saving}
        title={
          statusTitle || (hasChanges ? t('quickAccess.saveShortcut') : t('quickAccess.noChanges'))
        }
        aria-label={statusTitle || t('quickAccess.save')}
      >
        {saving ? (
          <Loader2 size={18} className="animate-spin" />
        ) : (
          <Save size={18} className={hasChanges ? 'text-accent' : 'opacity-50'} />
        )}
      </button>

      {saveStatus === 'saved' && (
        <CheckCircle2 size={14} className="text-success" aria-label={t('quickAccess.saved')} />
      )}
      {saveStatus === 'error' && (
        <div className="flex items-center gap-1 text-[11px] text-danger" role="alert">
          <AlertCircle size={14} />
          <span>{t('quickAccess.saveFailed')}</span>
          {retryAvailable && (
            <button
              className="ui-coarse-target rounded px-1.5 py-0.5 text-danger underline-offset-2 hover:bg-danger/10 hover:underline"
              onClick={onRetry}
              title={statusTitle}
              aria-label={t('quickAccess.retry')}
            >
              {t('quickAccess.retry')}
            </button>
          )}
        </div>
      )}

      <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />

      {/* Undo */}
      <button
        className="ui-coarse-target ui-coarse-target-square flex h-7 w-7 items-center justify-center rounded text-text-muted transition-colors hover:bg-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-40"
        onClick={handleUndo}
        disabled={!canUndo}
        title={t('quickAccess.undoShortcut')}
        aria-label={t('quickAccess.undo')}
      >
        <Undo2 size={18} />
      </button>

      {/* Redo */}
      <button
        className="ui-coarse-target ui-coarse-target-square flex h-7 w-7 items-center justify-center rounded text-text-muted transition-colors hover:bg-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-40"
        onClick={handleRedo}
        disabled={!canRedo}
        title={t('quickAccess.redoShortcut')}
        aria-label={t('quickAccess.redo')}
      >
        <Redo2 size={18} />
      </button>
    </div>
  )
}
