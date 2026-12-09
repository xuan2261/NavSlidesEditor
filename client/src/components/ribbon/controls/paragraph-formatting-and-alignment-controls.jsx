import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  RemoveFormatting,
} from 'lucide-react'
import { Button } from '../../ui'
import { handleRibbonKeyboardActivation } from '../ribbon-keyboard-activation'
import { useUiTranslation } from '../../../i18n/ui-locale'

export default function ParagraphControls({
  editor,
  rememberSelection,
  runTextCommand,
  handleTextCommandMouseDown,
}) {
  const { t } = useUiTranslation()
  if (!editor) return null

  const handleKeyboardCommand = (event, command) =>
    handleRibbonKeyboardActivation(event, () => {
      rememberSelection()
      runTextCommand(command)
    })

  return (
    <div className="flex items-center gap-0.5">
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive({ textAlign: 'left' }) ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.setTextAlign('left'))}
        onKeyDown={(event) => handleKeyboardCommand(event, (chain) => chain.setTextAlign('left'))}
        title={t('ribbon.home.paragraph.alignLeft')}
        aria-label={t('ribbon.home.paragraph.alignLeft')}
        aria-pressed={editor.isActive({ textAlign: 'left' })}
      >
        <AlignLeft size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive({ textAlign: 'center' }) ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.setTextAlign('center'))}
        onKeyDown={(event) => handleKeyboardCommand(event, (chain) => chain.setTextAlign('center'))}
        title={t('ribbon.home.paragraph.alignCenter')}
        aria-label={t('ribbon.home.paragraph.alignCenter')}
        aria-pressed={editor.isActive({ textAlign: 'center' })}
      >
        <AlignCenter size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive({ textAlign: 'right' }) ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.setTextAlign('right'))}
        onKeyDown={(event) => handleKeyboardCommand(event, (chain) => chain.setTextAlign('right'))}
        title={t('ribbon.home.paragraph.alignRight')}
        aria-label={t('ribbon.home.paragraph.alignRight')}
        aria-pressed={editor.isActive({ textAlign: 'right' })}
      >
        <AlignRight size={14} />
      </Button>

      <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />

      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('bulletList') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleBulletList())}
        onKeyDown={(event) => handleKeyboardCommand(event, (chain) => chain.toggleBulletList())}
        title={t('ribbon.home.paragraph.bulletList')}
        aria-label={t('ribbon.home.paragraph.bulletList')}
        aria-pressed={editor.isActive('bulletList')}
      >
        <List size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('orderedList') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleOrderedList())}
        onKeyDown={(event) => handleKeyboardCommand(event, (chain) => chain.toggleOrderedList())}
        title={t('ribbon.home.paragraph.orderedList')}
        aria-label={t('ribbon.home.paragraph.orderedList')}
        aria-pressed={editor.isActive('orderedList')}
      >
        <ListOrdered size={14} />
      </Button>

      <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />

      <select
        data-testid="line-height-select"
        className="bg-card border border-border text-text-primary px-1.5 py-0.5 rounded text-xs w-[60px] cursor-pointer"
        value={
          editor.getAttributes('paragraph').lineHeight ||
          editor.getAttributes('heading').lineHeight ||
          ''
        }
        onMouseDown={() => rememberSelection()}
        onChange={(e) =>
          e.target.value
            ? runTextCommand((chain) => chain.setLineHeight(e.target.value))
            : runTextCommand((chain) => chain.unsetLineHeight())
        }
        title={t('ribbon.home.paragraph.lineHeightTitle')}
      >
        <option value="">{t('ribbon.home.paragraph.lineOption')}</option>
        {['1', '1.15', '1.5', '2', '2.5', '3'].map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>

      <Button
        variant="icon"
        className="h-7 w-7"
        onMouseDown={(e) => {
          e.preventDefault()
          rememberSelection()
          runTextCommand((chain) => chain.clearNodes().unsetAllMarks())
        }}
        onKeyDown={(event) =>
          handleRibbonKeyboardActivation(event, () => {
            rememberSelection()
            runTextCommand((chain) => chain.clearNodes().unsetAllMarks())
          })
        }
        title={t('ribbon.home.paragraph.clearFormatting')}
        aria-label={t('ribbon.home.paragraph.clearFormatting')}
      >
        <RemoveFormatting size={14} />
      </Button>
    </div>
  )
}
