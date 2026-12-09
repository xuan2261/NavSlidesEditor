import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FileText,
  FolderOpen,
  Download,
  FileDown,
  History,
  CloudUpload,
  CheckSquare,
  Square,
} from 'lucide-react'
import GithubIcon from '../icons/github-icon'
import { Button } from '../ui'
import RibbonFloatingOverlay from './ribbon-floating-overlay'
import { PptxFidelityPanel } from '../PptxFidelityPanel'
import { useUiTranslation } from '../../i18n/ui-locale'

const MENU_GROUPS = [
  {
    id: 'file',
    labelKey: 'ribbon.file.groups.file',
    items: [
      {
        id: 'open',
        labelKey: 'ribbon.file.openProject',
        icon: FolderOpen,
        action: 'onOpenProject',
      },
      { id: 'save', labelKey: 'ribbon.file.save', icon: FileText, action: 'onSave' },
    ],
  },
  {
    id: 'export',
    labelKey: 'ribbon.file.groups.export',
    items: [
      { id: 'pdf', labelKey: 'ribbon.file.exportPdf', icon: Download, action: 'onExportPDF' },
      { id: 'pptx', labelKey: 'ribbon.file.exportPptx', icon: Download, action: 'onExportPPTX' },
      { id: 'html', labelKey: 'ribbon.file.exportHtml', icon: Download, action: 'onExportHTML' },
      {
        id: 'project',
        labelKey: 'ribbon.file.exportProject',
        icon: FileDown,
        action: 'onExportProject',
      },
      {
        id: 'teacher-reveal',
        labelKey: 'ribbon.file.teacherReveal',
        teacherReveal: true,
      },
    ],
  },
  {
    id: 'publish',
    labelKey: 'ribbon.file.groups.publish',
    items: [
      { id: 'github', labelKey: 'ribbon.file.saveToGithub', icon: GithubIcon, action: 'onGithub' },
      { id: 'sync', labelKey: 'ribbon.file.syncToCloud', icon: CloudUpload, action: 'onSync' },
    ],
  },
  {
    id: 'history',
    labelKey: 'ribbon.file.groups.history',
    items: [
      { id: 'history', labelKey: 'ribbon.file.versionHistory', icon: History, action: 'onHistory' },
    ],
  },
]

export default function FileDropdown({
  onSave,
  onOpenProject,
  onExportPDF,
  onExportPPTX,
  onExportHTML,
  staticExportTeacherReveal = false,
  onStaticExportTeacherRevealChange,
  onExportProject,
  onGithub,
  onSync,
  onHistory,
  pptxFidelity,
  fidelityError,
  pptxConflict,
  pptxActions,
  pptxBusy,
  onClearPptxConflict,
  onReloadPptxFidelity,
}) {
  const { t } = useUiTranslation()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const closeMenu = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus?.()
  }, [])
  const fidelityActions = Object.fromEntries(
    Object.entries(pptxActions || {}).map(([key, action]) => [
      key,
      (...args) => {
        closeMenu()
        return action(...args)
      },
    ])
  )
  const handleReloadPptxFidelity = useCallback(() => {
    onClearPptxConflict?.()
    onReloadPptxFidelity?.()
  }, [onClearPptxConflict, onReloadPptxFidelity])
  const itemRefs = useRef([])
  const menuItems = MENU_GROUPS.flatMap((group) => group.items)

  const callbacks = {
    onSave,
    onOpenProject,
    onExportPDF,
    onExportPPTX,
    onExportHTML,
    onExportProject,
    onGithub,
    onSync,
    onHistory,
  }

  const handleAction = (actionKey) => {
    callbacks[actionKey]?.()
    setOpen(false)
    triggerRef.current?.focus?.()
  }

  const handleKeyboardActivation = (event, action) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (event.repeat) return
    action()
  }

  useEffect(() => {
    if (!open) return undefined
    itemRefs.current[0]?.focus?.()
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeMenu()
    }
    document.addEventListener('keydown', closeOnEscape, true)
    return () => document.removeEventListener('keydown', closeOnEscape, true)
  }, [closeMenu, open])

  const focusMenuItem = (index) => {
    const nextIndex = (index + menuItems.length) % menuItems.length
    itemRefs.current[nextIndex]?.focus?.()
  }

  const handleMenuItemKeyDown = (event, index, action) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusMenuItem(index + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusMenuItem(index - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusMenuItem(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusMenuItem(menuItems.length - 1)
    } else {
      handleKeyboardActivation(event, action)
    }
  }

  return (
    <div className="relative">
      <Button
        ref={triggerRef}
        data-testid="ribbon-file-menu-trigger"
        variant="icon"
        className="menu-trigger h-7 px-2 flex items-center gap-1"
        title={t('ribbon.file.file')}
        aria-label={t('ribbon.file.fileMenu')}
        aria-expanded={open}
        onMouseDown={(e) => {
          e.preventDefault()
          setOpen((v) => !v)
        }}
        onKeyDown={(e) => handleKeyboardActivation(e, () => setOpen((v) => !v))}
      >
        <FileText size={14} />
        <span className="text-[11px] hidden lg:inline">{t('ribbon.file.file')}</span>
      </Button>

      {open && (
        <RibbonFloatingOverlay
          open={open}
          anchorRef={triggerRef}
          onClose={closeMenu}
          className={`bg-card border border-border rounded-lg shadow-xl py-1 ${
            pptxFidelity
              ? 'w-[min(520px,calc(100vw-16px))]'
              : fidelityError
                ? 'w-[280px]'
                : 'w-[220px]'
          }`}
          role="menu"
          ariaLabel={t('ribbon.file.fileMenu')}
          dataRibbonPopup="file-menu"
        >
          {MENU_GROUPS.map((group) => (
            <div key={group.id}>
              <div className="px-3 py-1 text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                {t(group.labelKey)}
              </div>
              {group.items.map((item) => {
                const Icon = item.teacherReveal
                  ? staticExportTeacherReveal
                    ? CheckSquare
                    : Square
                  : item.icon
                const itemIndex = menuItems.findIndex((menuItem) => menuItem.id === item.id)
                const activate = () =>
                  item.teacherReveal
                    ? onStaticExportTeacherRevealChange?.(!staticExportTeacherReveal)
                    : handleAction(item.action)
                return (
                  <button
                    key={item.id}
                    ref={(node) => {
                      itemRefs.current[itemIndex] = node
                    }}
                    data-testid={
                      item.id === 'pptx'
                        ? 'ribbon-file-export-pptx'
                        : item.id === 'html'
                          ? 'ribbon-file-export-html'
                          : undefined
                    }
                    className="ui-coarse-target dropdown-item w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-text-primary hover:bg-secondary cursor-pointer transition-colors text-left"
                    role={item.teacherReveal ? 'menuitemcheckbox' : 'menuitem'}
                    aria-checked={item.teacherReveal ? staticExportTeacherReveal : undefined}
                    tabIndex={-1}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      activate()
                    }}
                    onKeyDown={(e) => handleMenuItemKeyDown(e, itemIndex, activate)}
                  >
                    <Icon size={14} className="text-text-muted" />
                    {t(item.labelKey)}
                  </button>
                )
              })}
              {group.id === 'export' && staticExportTeacherReveal && (
                <p role="note" className="px-3 py-1 text-[11px] text-amber-300">
                  {t('ribbon.file.teacherRevealNote')}
                </p>
              )}
              <div className="mx-2 my-0.5 border-t border-border" />
            </div>
          ))}
          {pptxFidelity ? (
            <div className="p-2">
              <PptxFidelityPanel
                contract={pptxFidelity}
                actions={fidelityActions}
                conflict={pptxConflict}
                busy={pptxBusy}
                onReload={handleReloadPptxFidelity}
              />
            </div>
          ) : fidelityError ? (
            <div className="p-2">
              <aside
                data-testid="pptx-fidelity-error"
                role="alert"
                className="space-y-2 rounded-lg border border-danger/40 bg-secondary p-3 text-xs text-text-primary"
              >
                <p className="font-medium">{t('ribbon.file.fidelityError')}</p>
                <p className="text-text-secondary">{fidelityError}</p>
                <Button
                  type="button"
                  variant="secondary"
                  className="text-xs"
                  disabled={pptxBusy}
                  onClick={handleReloadPptxFidelity}
                >
                  {t('common.retry')}
                </Button>
              </aside>
            </div>
          ) : null}
        </RibbonFloatingOverlay>
      )}
    </div>
  )
}
