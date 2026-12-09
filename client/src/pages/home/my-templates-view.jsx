import { Copy, Layout, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui'
import SlideThumbnail from '../../components/SlideThumbnail'
import { useUiTranslation } from '../../i18n/ui-locale'
import { DASHBOARD_CARD_CLASS, formatDate, getCardBg, isGradientOrImage } from './home-page-utils'

export function MyTemplatesView({
  templates,
  onOpen,
  onCreateTemplate,
  onUseTemplate,
  onDeleteTemplate,
}) {
  const { locale, t } = useUiTranslation()
  const untitledTemplate = t('home.views.myTemplates.untitledTemplate')
  const slideCountText = (count) => {
    const safeCount = count ?? 0
    return safeCount === 1
      ? t('home.views.myTemplates.slideSingle', { count: safeCount })
      : t('home.views.myTemplates.slidePlural', { count: safeCount })
  }

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-bold text-text-primary">
          {t('home.views.myTemplates.heading')}
        </h2>
        <Button variant="secondary" onClick={onCreateTemplate}>
          <Plus size={14} /> <span>{t('home.views.myTemplates.newTemplate')}</span>
        </Button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
        {templates.length === 0 ? (
          <div className="col-span-full text-center py-20 px-5 text-text-muted">
            <Layout size={48} />
            <p className="text-[17px] font-semibold text-text-secondary mb-2">
              {t('home.views.myTemplates.emptyTitle')}
            </p>
            <p className="text-sm text-text-muted mb-6">{t('home.views.myTemplates.emptyHint')}</p>
            <Button variant="primary" onClick={onCreateTemplate}>
              <Plus size={14} /> <span>{t('home.views.myTemplates.createTemplate')}</span>
            </Button>
          </div>
        ) : (
          templates.map((tmpl) => {
            const bg = getCardBg(tmpl.thumbnail)
            const bgProp = isGradientOrImage(tmpl.thumbnail)
              ? { background: bg }
              : { backgroundColor: bg }
            return (
              <article key={tmpl.id} className={`${DASHBOARD_CARD_CLASS} overflow-hidden`}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-col border-0 bg-transparent p-0 text-left"
                  aria-label={t('home.views.myTemplates.openTemplate', {
                    title: tmpl.title || untitledTemplate,
                  })}
                  onClick={() => onOpen(tmpl.id, true)}
                >
                  <SlideThumbnail id={tmpl.id} bgProp={bgProp} />
                  <div className="px-4 py-3">
                    <h3 className="text-[14px] font-semibold text-text-primary mb-1 truncate">
                      {tmpl.title || untitledTemplate}
                    </h3>
                    <p className="text-[12px] text-text-secondary truncate">
                      {slideCountText(tmpl.slideCount)} &middot;{' '}
                      {formatDate(tmpl.updatedAt, locale)}
                    </p>
                  </div>
                </button>
                <div className="flex justify-end gap-1 px-3 py-2 border-t border-border">
                  <Button
                    variant="icon"
                    aria-label={t('home.views.myTemplates.editTemplate')}
                    title={t('home.views.myTemplates.editTemplate')}
                    onClick={(e) => {
                      e.stopPropagation()
                      onOpen(tmpl.id, true)
                    }}
                  >
                    <Pencil size={14} />
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={t('home.views.myTemplates.useTemplate')}
                    title={t('home.views.myTemplates.useTemplate')}
                    onClick={(e) => {
                      e.stopPropagation()
                      onUseTemplate(tmpl.id)
                    }}
                  >
                    <Copy size={14} />
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={t('home.views.myTemplates.deleteTemplate')}
                    title={t('home.views.myTemplates.deleteTemplate')}
                    onClick={(e) => onDeleteTemplate(e, tmpl.id)}
                    className="text-danger"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </>
  )
}
