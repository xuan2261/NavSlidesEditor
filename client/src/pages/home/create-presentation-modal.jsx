import { Button, Input, ModalShell, Select } from '../../components/ui'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedTransitionLabel } from '../../i18n/catalog-labels'
import { THEMES, TRANSITIONS } from './home-page-presets'
import {
  getCardBg,
  getTemplateStartButtonStateClassName,
  isGradientOrImage,
} from './home-page-utils'

export function CreatePresentationModal({
  creating,
  form,
  onFormChange,
  onSubmit,
  onClose,
  allTemplates,
}) {
  const { locale, t } = useUiTranslation()
  return (
    <ModalShell
      titleId="create-presentation-title"
      title={t('home.createModal.title')}
      size="lg"
      onClose={() => onClose()}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={() => onClose()}>
            {t('home.createModal.cancel')}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="create-presentation-form"
            disabled={creating}
          >
            {creating ? t('home.createModal.creating') : t('home.createModal.create')}
          </Button>
        </div>
      }
    >
      <form id="create-presentation-form" onSubmit={onSubmit}>
        <div className="mb-3">
          <label
            className="mb-1 block text-xs font-medium text-text-secondary"
            htmlFor="create-presentation-title-input"
          >
            {t('home.createModal.titleLabel')}
          </label>
          <Input
            id="create-presentation-title-input"
            type="text"
            placeholder={t('home.createModal.titlePlaceholder')}
            value={form.title}
            onChange={(e) => onFormChange((f) => ({ ...f, title: e.target.value }))}
            autoFocus
          />
        </div>

        {/* Template selector */}
        <div className="mb-3">
          <div
            id="create-presentation-template-label"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            {t('home.createModal.startFrom')}
          </div>
          <div
            className="grid grid-cols-3 gap-2 mb-1"
            role="group"
            aria-labelledby="create-presentation-template-label"
          >
            <Button
              variant="ghost"
              type="button"
              onClick={() => onFormChange((f) => ({ ...f, templateId: null }))}
              className={`h-auto min-h-[42px] px-2 py-2.5 rounded-sm border-2 text-center text-xs font-medium ${getTemplateStartButtonStateClassName(!form.templateId)}`}
            >
              {t('home.createModal.blank')}
            </Button>
            {allTemplates
              .filter(
                (tmpl) =>
                  tmpl.title && tmpl.title !== 'New Template' && tmpl.title !== 'Untitled Template'
              )
              .map((tmpl) => (
                <Button
                  variant="ghost"
                  key={tmpl.id}
                  type="button"
                  onClick={() =>
                    onFormChange((f) => ({
                      ...f,
                      templateId: tmpl.id,
                      theme: tmpl.theme || f.theme,
                      transition: tmpl.transition || f.transition,
                    }))
                  }
                  className={`h-auto min-h-[54px] px-2 py-1.5 rounded-sm border-2 text-center text-[11px] font-medium overflow-hidden flex flex-col ${getTemplateStartButtonStateClassName(form.templateId === tmpl.id)}`}
                >
                  <div
                    className="h-7 rounded-[3px] mb-1 w-full"
                    style={
                      isGradientOrImage(tmpl.thumbnail)
                        ? { background: getCardBg(tmpl.thumbnail) }
                        : { backgroundColor: getCardBg(tmpl.thumbnail) }
                    }
                  />
                  {tmpl.title}
                </Button>
              ))}
          </div>
        </div>

        {!form.templateId && (
          <>
            <div className="mb-3">
              <label
                className="mb-1 block text-xs font-medium text-text-secondary"
                htmlFor="create-presentation-theme"
              >
                {t('home.createModal.theme')}
              </label>
              <Select
                id="create-presentation-theme"
                value={form.theme}
                onChange={(e) => onFormChange((f) => ({ ...f, theme: e.target.value }))}
              >
                {THEMES.map((themeName) => (
                  <option key={themeName} value={themeName}>
                    {themeName.charAt(0).toUpperCase() + themeName.slice(1)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="mb-3">
              <label
                className="mb-1 block text-xs font-medium text-text-secondary"
                htmlFor="create-presentation-transition"
              >
                {t('home.createModal.transition')}
              </label>
              <Select
                id="create-presentation-transition"
                value={form.transition}
                onChange={(e) => onFormChange((f) => ({ ...f, transition: e.target.value }))}
              >
                {TRANSITIONS.map((transitionName) => (
                  <option key={transitionName} value={transitionName}>
                    {locale === 'en'
                      ? transitionName.charAt(0).toUpperCase() + transitionName.slice(1)
                      : getLocalizedTransitionLabel(transitionName, transitionName, t)}
                  </option>
                ))}
              </Select>
            </div>
          </>
        )}
      </form>
    </ModalShell>
  )
}
