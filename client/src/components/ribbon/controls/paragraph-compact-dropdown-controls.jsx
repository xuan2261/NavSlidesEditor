import { useRef, useState } from 'react'
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  RemoveFormatting,
  ChevronDown,
  Pilcrow,
} from 'lucide-react'
import { Button } from '../../ui'
import RibbonFloatingOverlay from '../ribbon-floating-overlay'
import { useUiTranslation } from '../../../i18n/ui-locale'

export default function ParagraphCompactControls({ editor, rememberSelection, runTextCommand }) {
  const { t } = useUiTranslation()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)

  if (!editor) return null

  const handleKeyboardActivation = (event, action) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    action(event)
  }

  const handleMenuCommand = (commandFn) => (e) => {
    e.preventDefault()
    rememberSelection()
    runTextCommand(commandFn)
    setOpen(false)
  }

  return (
    <div>
      <Button
        ref={triggerRef}
        variant="ribbon"
        aria-expanded={open}
        aria-haspopup="menu"
        onMouseDown={(e) => {
          e.preventDefault()
          rememberSelection()
          setOpen((v) => !v)
        }}
        onKeyDown={(e) =>
          handleKeyboardActivation(e, () => {
            rememberSelection()
            setOpen((v) => !v)
          })
        }
        title={t('ribbon.home.paragraph.paragraphFormatting')}
        aria-label={t('ribbon.home.paragraph.paragraph')}
      >
        <Pilcrow size={14} />
        <span className="hidden lg:inline">{t('ribbon.home.paragraph.paragraph')}</span>
        <ChevronDown size={10} className="ml-0.5 opacity-60" />
      </Button>

      {open && (
        <RibbonFloatingOverlay
          open={open}
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          role="menu"
          dataRibbonPopup="paragraph-compact"
          className="bg-card border border-border rounded-lg p-2 shadow-xl min-w-[160px]"
        >
          <div className="text-[10px] text-text-muted mb-1.5">
            {t('ribbon.home.paragraph.alignment')}
          </div>
          <div className="flex items-center gap-0.5 mb-2">
            <Button
              variant="icon"
              className={`h-7 w-7 ${editor.isActive({ textAlign: 'left' }) ? 'bg-primary-light text-accent' : ''}`}
              onMouseDown={handleMenuCommand((chain) => chain.setTextAlign('left'))}
              onKeyDown={(e) =>
                handleKeyboardActivation(
                  e,
                  handleMenuCommand((chain) => chain.setTextAlign('left'))
                )
              }
              title={t('ribbon.home.paragraph.alignLeft')}
              aria-label={t('ribbon.home.paragraph.alignLeft')}
            >
              <AlignLeft size={14} />
            </Button>
            <Button
              variant="icon"
              className={`h-7 w-7 ${editor.isActive({ textAlign: 'center' }) ? 'bg-primary-light text-accent' : ''}`}
              onMouseDown={handleMenuCommand((chain) => chain.setTextAlign('center'))}
              onKeyDown={(e) =>
                handleKeyboardActivation(
                  e,
                  handleMenuCommand((chain) => chain.setTextAlign('center'))
                )
              }
              title={t('ribbon.home.paragraph.alignCenter')}
              aria-label={t('ribbon.home.paragraph.alignCenter')}
            >
              <AlignCenter size={14} />
            </Button>
            <Button
              variant="icon"
              className={`h-7 w-7 ${editor.isActive({ textAlign: 'right' }) ? 'bg-primary-light text-accent' : ''}`}
              onMouseDown={handleMenuCommand((chain) => chain.setTextAlign('right'))}
              onKeyDown={(e) =>
                handleKeyboardActivation(
                  e,
                  handleMenuCommand((chain) => chain.setTextAlign('right'))
                )
              }
              title={t('ribbon.home.paragraph.alignRight')}
              aria-label={t('ribbon.home.paragraph.alignRight')}
            >
              <AlignRight size={14} />
            </Button>
          </div>

          <div className="text-[10px] text-text-muted mb-1.5">
            {t('ribbon.home.paragraph.lists')}
          </div>
          <div className="flex items-center gap-0.5 mb-2">
            <Button
              variant="icon"
              className={`h-7 w-7 ${editor.isActive('bulletList') ? 'bg-primary-light text-accent' : ''}`}
              onMouseDown={handleMenuCommand((chain) => chain.toggleBulletList())}
              onKeyDown={(e) =>
                handleKeyboardActivation(
                  e,
                  handleMenuCommand((chain) => chain.toggleBulletList())
                )
              }
              title={t('ribbon.home.paragraph.bulletList')}
              aria-label={t('ribbon.home.paragraph.bulletList')}
            >
              <List size={14} />
            </Button>
            <Button
              variant="icon"
              className={`h-7 w-7 ${editor.isActive('orderedList') ? 'bg-primary-light text-accent' : ''}`}
              onMouseDown={handleMenuCommand((chain) => chain.toggleOrderedList())}
              onKeyDown={(e) =>
                handleKeyboardActivation(
                  e,
                  handleMenuCommand((chain) => chain.toggleOrderedList())
                )
              }
              title={t('ribbon.home.paragraph.orderedList')}
              aria-label={t('ribbon.home.paragraph.orderedList')}
            >
              <ListOrdered size={14} />
            </Button>
          </div>

          <div className="text-[10px] text-text-muted mb-1.5">
            {t('ribbon.home.paragraph.lineHeightHeading')}
          </div>
          <select
            className="h-7 w-full bg-card border border-border text-text-primary px-1.5 rounded text-xs cursor-pointer mb-2"
            value={
              editor.getAttributes('paragraph').lineHeight ||
              editor.getAttributes('heading').lineHeight ||
              ''
            }
            onMouseDown={(e) => {
              e.stopPropagation()
              rememberSelection()
            }}
            onChange={(e) => {
              e.target.value
                ? runTextCommand((chain) => chain.setLineHeight(e.target.value))
                : runTextCommand((chain) => chain.unsetLineHeight())
              setOpen(false)
            }}
          >
            <option value="">{t('common.default')}</option>
            {['1', '1.15', '1.5', '2', '2.5', '3'].map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>

          <button
            role="menuitem"
            className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-[11px] text-left cursor-pointer transition-colors hover:bg-secondary text-text-primary"
            onMouseDown={(e) => {
              e.preventDefault()
              rememberSelection()
              runTextCommand((chain) => chain.clearNodes().unsetAllMarks())
              setOpen(false)
            }}
            onKeyDown={(e) =>
              handleKeyboardActivation(e, () => {
                rememberSelection()
                runTextCommand((chain) => chain.clearNodes().unsetAllMarks())
                setOpen(false)
              })
            }
          >
            <RemoveFormatting size={14} />
            {t('ribbon.home.paragraph.clearFormattingTitle')}
          </button>
        </RibbonFloatingOverlay>
      )}
    </div>
  )
}
