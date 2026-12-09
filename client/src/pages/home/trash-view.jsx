import { RotateCcw, Trash, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui'
import { useUiTranslation } from '../../i18n/ui-locale'
import { DASHBOARD_CARD_CLASS, formatDate, getCardBg, isGradientOrImage } from './home-page-utils'

export function TrashView({ trashItems, onRestore, onPermanentDelete, onEmptyTrash }) {
  const { locale, t } = useUiTranslation()
  const untitledLabel = t('home.views.trash.untitled')
  const slideCountText = (count) => {
    const safeCount = count ?? 0
    return safeCount === 1
      ? t('home.views.trash.slideSingle', { count: safeCount })
      : t('home.views.trash.slidePlural', { count: safeCount })
  }

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-bold text-text-primary">{t('home.views.trash.heading')}</h2>
        {trashItems.length > 0 && (
          <Button variant="danger" onClick={onEmptyTrash} className="text-xs">
            <Trash2 size={14} /> {t('home.views.trash.emptyTrash')}
          </Button>
        )}
      </div>
      {trashItems.length === 0 ? (
        <div className="col-span-full text-center py-20 px-5 text-text-muted animate-fade-in">
          <Trash size={48} />
          <p className="text-[17px] font-semibold text-text-secondary mb-2">
            {t('home.views.trash.emptyTitle')}
          </p>
          <p className="text-sm text-text-muted mb-6">{t('home.views.trash.emptyHint')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5 animate-fade-in">
          {trashItems.map((pres) => {
            const bg = getCardBg(pres.thumbnail)
            const bgProp = isGradientOrImage(pres.thumbnail)
              ? { background: bg }
              : { backgroundColor: bg }
            return (
              <div key={pres.id} className={`${DASHBOARD_CARD_CLASS} cursor-default opacity-70`}>
                <div
                  className="aspect-video flex items-center justify-center bg-surface-2 relative overflow-hidden text-[32px] text-text-muted"
                  style={bgProp}
                >
                  <Trash size={24} className="opacity-30" />
                </div>
                <div className="px-4 py-3">
                  <h3 className="text-[14px] font-semibold text-text-primary mb-1 truncate">
                    {pres.title || untitledLabel}
                  </h3>
                  <p className="text-[12px] text-text-secondary truncate">
                    {slideCountText(pres.slideCount)} ·{' '}
                    {t('home.views.trash.deletedAt', {
                      date: formatDate(pres.deletedAt, locale),
                    })}
                  </p>
                </div>
                <div className="flex justify-end gap-1 px-3 py-2 border-t border-border">
                  <Button
                    variant="icon"
                    aria-label={t('home.views.trash.restore')}
                    title={t('home.views.trash.restore')}
                    onClick={(e) => onRestore(e, pres.id)}
                  >
                    <RotateCcw size={14} />
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={t('home.views.trash.deletePermanently')}
                    title={t('home.views.trash.deletePermanently')}
                    onClick={(e) => onPermanentDelete(e, pres.id)}
                    className="text-danger"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
