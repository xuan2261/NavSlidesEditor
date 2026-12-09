import * as Tabs from '@radix-ui/react-tabs'
import { BarChart3, Bot, FileText, Languages, Play, Radio, Share2, Sparkles } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useUiTranslation } from '../../i18n/ui-locale'
import { resolveRibbonActiveTab, useUIStore } from '../../stores/ui-store'
import { Button } from '../ui'
import FileDropdown from './ribbon-file-dropdown-menu'
import RibbonFloatingOverlay from './ribbon-floating-overlay'
import TabBar from './tab-bar-with-scroll-and-icons'
import { EditLanguageSwitch } from '../editor-language-switcher'

function RibbonActionDropdown({ label, popupId, menuAriaLabel, icon: Icon, items }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const entryFocusRef = useRef(null)
  const itemRefs = useRef([])
  const toggleOpen = () => setOpen((v) => !v)
  const runItem = (item) => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
    item.onClick?.()
  }
  const closeMenu = useCallback(() => setOpen(false), [])

  useLayoutEffect(() => {
    if (!open || entryFocusRef.current === null) return
    itemRefs.current[entryFocusRef.current]?.focus({ preventScroll: true })
    entryFocusRef.current = null
  }, [open])

  return (
    <div className="relative">
      <Button
        ref={triggerRef}
        variant="ribbon"
        className="menu-trigger h-8"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          entryFocusRef.current = 0
          toggleOpen()
        }}
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
          e.preventDefault()
          entryFocusRef.current = e.key === 'ArrowUp' ? items.length - 1 : 0
          if (open) {
            itemRefs.current[entryFocusRef.current]?.focus()
            entryFocusRef.current = null
          } else setOpen(true)
        }}
      >
        <Icon size={14} />
        <span className="text-[11px] hidden lg:inline">{label}</span>
      </Button>
      {open && (
        <RibbonFloatingOverlay
          open={open}
          anchorRef={triggerRef}
          onClose={closeMenu}
          align="right"
          className="w-[190px] rounded-lg border border-border bg-card py-1 shadow-xl"
          role="menu"
          ariaLabel={menuAriaLabel}
          dataRibbonPopup={popupId}
        >
          {items.map((item, index) => {
            const ItemIcon = item.icon
            return (
              <button
                key={item.key || item.label}
                ref={(node) => {
                  itemRefs.current[index] = node
                }}
                className="ui-coarse-target dropdown-item flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[11px] text-text-primary transition-colors hover:bg-secondary"
                role="menuitem"
                onClick={() => runItem(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    setOpen(false)
                    triggerRef.current?.focus()
                    return
                  }
                  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
                  e.preventDefault()
                  const next =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? items.length - 1
                        : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                  itemRefs.current[next]?.focus({ preventScroll: true })
                }}
              >
                <ItemIcon size={14} className="text-text-muted" />
                {item.label}
              </button>
            )
          })}
        </RibbonFloatingOverlay>
      )}
    </div>
  )
}

export default function RibbonHeaderBar({
  onSave,
  onOpenProject,
  onExportPDF,
  onExportPPTX,
  onExportHTML,
  staticExportTeacherReveal,
  onStaticExportTeacherRevealChange,
  onExportProject,
  onGithub,
  onSync,
  onHistory,
  onAICopywriter,
  onAIGenerator,
  onAITranslate,
  onShare,
  onLive,
  onAnalytics,
  onPresent,
  onPresentCurrent,
  pptxFidelity,
  fidelityError,
  pptxConflict,
  pptxActions,
  pptxBusy,
  onClearPptxConflict,
  onReloadPptxFidelity,
  deckLang,
  languages,
  activeEditLanguage,
  onChangeEditLanguage,
  onOpenTranslations,
}) {
  const { t } = useUiTranslation()
  const activeTab = useUIStore((s) => s.activeTab)
  const setActiveTab = useUIStore((s) => s.setActiveTab)
  const formatContext = useUIStore((s) => s.formatContext)
  const lastNonContextualTab = useUIStore((s) => s.lastNonContextualTab)
  const storeEditLang = useUIStore((s) => s.activeEditLanguage)
  const storeSetEditLang = useUIStore((s) => s.setActiveEditLanguage)
  const currentEditLang = activeEditLanguage !== undefined ? activeEditLanguage : storeEditLang
  const handleChangeEditLang = onChangeEditLanguage || storeSetEditLang

  const effectiveTab = resolveRibbonActiveTab(activeTab, formatContext, lastNonContextualTab)
  const aiLabel = t('ribbon.actions.ai')
  const shareLabel = t('ribbon.actions.share')
  const presentLabel = t('ribbon.actions.present')

  return (
    <Tabs.Root
      value={effectiveTab}
      onValueChange={setActiveTab}
      className="flex min-w-0 flex-1 overflow-hidden"
    >
      <div className="flex w-full min-w-0 flex-1 items-center overflow-hidden border-b border-border bg-secondary">
        <FileDropdown
          onSave={onSave}
          onOpenProject={onOpenProject}
          onExportPDF={onExportPDF}
          onExportPPTX={onExportPPTX}
          onExportHTML={onExportHTML}
          staticExportTeacherReveal={staticExportTeacherReveal}
          onStaticExportTeacherRevealChange={onStaticExportTeacherRevealChange}
          onExportProject={onExportProject}
          onGithub={onGithub}
          onSync={onSync}
          onHistory={onHistory}
          pptxFidelity={pptxFidelity}
          fidelityError={fidelityError}
          pptxConflict={pptxConflict}
          pptxActions={pptxActions}
          pptxBusy={pptxBusy}
          onClearPptxConflict={onClearPptxConflict}
          onReloadPptxFidelity={onReloadPptxFidelity}
        />
        <TabBar activeTab={effectiveTab} />
        <div className="ml-auto flex shrink-0 items-center gap-1 px-1">
          {Array.isArray(languages) && languages.length > 0 && (
            <EditLanguageSwitch
              deckLang={deckLang}
              languages={languages}
              activeLang={currentEditLang}
              onChangeLang={handleChangeEditLang}
              onOpenManager={onOpenTranslations || onAITranslate}
            />
          )}
          <RibbonActionDropdown
            label={aiLabel}
            popupId="ai-menu"
            menuAriaLabel={t('ribbon.actions.menuSuffix', { label: aiLabel })}
            icon={Bot}
            items={[
              {
                key: 'aiCopywriter',
                label: t('ribbon.actions.aiCopywriter'),
                icon: Sparkles,
                onClick: onAICopywriter,
              },
              {
                key: 'aiSlideGenerator',
                label: t('ribbon.actions.aiSlideGenerator'),
                icon: FileText,
                onClick: onAIGenerator,
              },
              {
                key: 'translate',
                label: t('ribbon.actions.translate'),
                icon: Languages,
                onClick: onAITranslate,
              },
            ]}
          />
          <RibbonActionDropdown
            label={shareLabel}
            popupId="share-menu"
            menuAriaLabel={t('ribbon.actions.menuSuffix', { label: shareLabel })}
            icon={Share2}
            items={[
              {
                key: 'shareLink',
                label: t('ribbon.actions.shareLink'),
                icon: Share2,
                onClick: onShare,
              },
              {
                key: 'presentLive',
                label: t('ribbon.actions.presentLive'),
                icon: Radio,
                onClick: onLive,
              },
              {
                key: 'viewAnalytics',
                label: t('ribbon.actions.viewAnalytics'),
                icon: BarChart3,
                onClick: onAnalytics,
              },
            ]}
          />
          <RibbonActionDropdown
            label={presentLabel}
            popupId="present-menu"
            menuAriaLabel={t('ribbon.actions.menuSuffix', { label: presentLabel })}
            icon={Play}
            items={[
              {
                key: 'fromBeginning',
                label: t('ribbon.actions.fromBeginning'),
                icon: Play,
                onClick: onPresent,
              },
              {
                key: 'fromCurrentSlide',
                label: t('ribbon.actions.fromCurrentSlide'),
                icon: Play,
                onClick: onPresentCurrent,
              },
            ]}
          />
        </div>
      </div>
    </Tabs.Root>
  )
}
