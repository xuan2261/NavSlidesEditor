import { ChevronLeft } from 'lucide-react'
import { useUiTranslation } from '../../i18n/ui-locale'
import { Button, Input } from '../ui'

export default function EditorHeader({
  isTemplate,
  title,
  onTitleChange,
  onGoHome,
  quickAccessToolbar,
  ribbonHeader,
}) {
  const { t } = useUiTranslation()

  return (
    <div className="relative z-[200] flex min-w-0 flex-wrap items-center gap-x-2 overflow-hidden px-2 py-1.5 min-h-[44px] bg-secondary border-b border-border shrink-0 md:flex-nowrap lg:gap-x-3 lg:px-4">
      <div className="flex w-full min-w-0 items-center gap-2 md:contents">
        <Button
          variant="ghost"
          className="flex items-center gap-1.5 text-text-secondary text-[13px] px-2.5 py-1.5 rounded-sm transition-colors hover:bg-hover hover:text-text-primary"
          onClick={onGoHome}
        >
          <ChevronLeft size={16} />
          {t('editorHeader.back')}
        </Button>
        {isTemplate && (
          <span className="mr-1 shrink-0 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-black">
            {t('editorHeader.templateBadge')}
          </span>
        )}
        <Input
          aria-label={t('editorHeader.presentationTitle')}
          className="min-w-0 flex-1 md:w-[120px] md:flex-none md:shrink-0 lg:w-[200px]"
          value={title}
          onChange={onTitleChange}
          placeholder={
            isTemplate ? t('editorHeader.untitledTemplate') : t('editorHeader.untitledPresentation')
          }
        />
        {quickAccessToolbar}
      </div>
      <div className="flex w-full min-w-0 md:w-auto md:flex-1">{ribbonHeader}</div>
    </div>
  )
}
