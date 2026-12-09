import { Bold, Italic, Underline, Strikethrough, Type, Highlighter } from 'lucide-react'
import { Button } from '../../ui'
import { handleRibbonKeyboardActivation } from '../ribbon-keyboard-activation'
import { useUiTranslation } from '../../../i18n/ui-locale'

const FONT_FAMILIES = [
  {
    groupKey: 'ribbon.home.font.groups.sansSerif',
    fonts: [
      { label: 'Arial', value: 'Arial, sans-serif' },
      { label: 'Helvetica', value: "'Helvetica Neue', sans-serif" },
      { label: 'Verdana', value: 'Verdana, sans-serif' },
      { label: 'Tahoma', value: 'Tahoma, sans-serif' },
      { label: 'Trebuchet', value: "'Trebuchet MS', sans-serif" },
      { label: 'Inter', value: 'Inter, sans-serif' },
      { label: 'Roboto', value: 'Roboto, sans-serif' },
      { label: 'Open Sans', value: "'Open Sans', sans-serif" },
      { label: 'Source Sans Pro', value: "'Source Sans Pro', sans-serif" },
    ],
  },
  {
    groupKey: 'ribbon.home.font.groups.serif',
    fonts: [
      { label: 'Georgia', value: 'Georgia, serif' },
      { label: 'Times New Roman', value: "'Times New Roman', serif" },
      { label: 'Playfair Display', value: "'Playfair Display', serif" },
      { label: 'Merriweather', value: 'Merriweather, serif' },
      { label: 'Computer Modern', value: "'Computer Modern Serif', serif" },
    ],
  },
  {
    groupKey: 'ribbon.home.font.groups.monospace',
    fonts: [
      { label: 'Courier New', value: "'Courier New', monospace" },
      { label: 'Fira Code', value: "'Fira Code', monospace" },
      { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace" },
    ],
  },
  {
    groupKey: 'ribbon.home.font.groups.display',
    fonts: [{ label: 'Impact', value: 'Impact, sans-serif' }],
  },
]

const FONT_SIZES = [
  '10px',
  '12px',
  '14px',
  '16px',
  '18px',
  '20px',
  '24px',
  '28px',
  '32px',
  '36px',
  '40px',
  '48px',
  '56px',
  '64px',
  '72px',
  '96px',
]
const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900]

export default function FontControls({
  editor,
  element,
  rememberSelection,
  runTextCommand,
  handleTextCommandMouseDown,
}) {
  const { t } = useUiTranslation()
  if (!editor) return null

  // The ribbon reflects inline text-style marks first; when a span has no mark,
  // fall back to the element-level style so the controls match what's rendered.
  const textStyle = editor.getAttributes('textStyle')
  const currentFontFamily = textStyle.fontFamily || element?.fontFamily || ''
  const currentFontSize = textStyle.fontSize || (element?.fontSize ? `${element.fontSize}px` : '')
  const currentColor = textStyle.color || element?.textColor || '#ffffff'
  const handleKeyboardCommand = (event, command) =>
    handleRibbonKeyboardActivation(event, () => {
      rememberSelection()
      runTextCommand(command)
    })

  return (
    <div className="flex items-center gap-0.5">
      <select
        className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs max-w-[110px] cursor-pointer"
        value={currentFontFamily}
        onMouseDown={() => rememberSelection()}
        onChange={(e) =>
          e.target.value
            ? runTextCommand((chain) => chain.setFontFamily(e.target.value))
            : runTextCommand((chain) => chain.unsetFontFamily())
        }
        title={t('ribbon.home.font.fontFamily')}
        aria-label={t('ribbon.home.font.fontFamily')}
      >
        <option value="">{t('common.default')}</option>
        {FONT_FAMILIES.map((group) => (
          <optgroup key={group.groupKey} label={t(group.groupKey)}>
            {group.fonts.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      <select
        className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs w-[55px] cursor-pointer"
        value={currentFontSize}
        onMouseDown={() => rememberSelection()}
        onChange={(e) =>
          e.target.value
            ? runTextCommand((chain) => chain.setFontSize(e.target.value))
            : runTextCommand((chain) => chain.unsetFontSize())
        }
        title={t('ribbon.home.font.fontSize')}
        aria-label={t('ribbon.home.font.fontSize')}
      >
        <option value="">{t('common.auto')}</option>
        {FONT_SIZES.map((s) => (
          <option key={s} value={s}>
            {s.replace('px', '')}
          </option>
        ))}
      </select>

      <select
        data-testid="font-weight-select"
        className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs w-[65px] cursor-pointer"
        value={editor.getAttributes('textStyle').fontWeight || ''}
        onMouseDown={() => rememberSelection()}
        onChange={(e) =>
          e.target.value
            ? runTextCommand((chain) => chain.setFontWeight(e.target.value))
            : runTextCommand((chain) => chain.unsetFontWeight())
        }
        title={t('ribbon.home.font.fontWeight')}
        aria-label={t('ribbon.home.font.fontWeight')}
      >
        <option value="">{t('ribbon.home.font.weightOption')}</option>
        {FONT_WEIGHTS.map((w) => (
          <option key={w} value={String(w)}>
            {w}
          </option>
        ))}
      </select>

      <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />

      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('bold') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleBold())}
        onKeyDown={(e) => handleKeyboardCommand(e, (chain) => chain.toggleBold())}
        title={t('ribbon.home.font.boldShortcut')}
        aria-label={t('ribbon.home.font.bold')}
        aria-pressed={editor.isActive('bold')}
      >
        <Bold size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('italic') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleItalic())}
        onKeyDown={(e) => handleKeyboardCommand(e, (chain) => chain.toggleItalic())}
        title={t('ribbon.home.font.italicShortcut')}
        aria-label={t('ribbon.home.font.italic')}
        aria-pressed={editor.isActive('italic')}
      >
        <Italic size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('underline') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleUnderline())}
        onKeyDown={(e) => handleKeyboardCommand(e, (chain) => chain.toggleUnderline())}
        title={t('ribbon.home.font.underlineShortcut')}
        aria-label={t('ribbon.home.font.underline')}
        aria-pressed={editor.isActive('underline')}
      >
        <Underline size={14} />
      </Button>
      <Button
        variant="icon"
        className={`h-7 w-7 ${editor.isActive('strike') ? 'bg-primary-light text-accent' : ''}`}
        onMouseDown={handleTextCommandMouseDown((chain) => chain.toggleStrike())}
        onKeyDown={(e) => handleKeyboardCommand(e, (chain) => chain.toggleStrike())}
        title={t('ribbon.home.font.strikethrough')}
        aria-label={t('ribbon.home.font.strikethrough')}
        aria-pressed={editor.isActive('strike')}
      >
        <Strikethrough size={14} />
      </Button>

      <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />

      <div className="relative">
        <Button
          variant="icon"
          className="h-7 w-7"
          onMouseDown={(e) => {
            e.preventDefault()
            rememberSelection()
          }}
          title={t('ribbon.home.font.textColor')}
          aria-label={t('ribbon.home.font.textColor')}
        >
          <Type size={14} />
          <span
            className="inline-block w-3 h-1 rounded-sm mt-0.5"
            style={{ background: currentColor }}
          />
        </Button>
        <input
          type="color"
          value={currentColor}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          onMouseDown={(e) => {
            e.stopPropagation()
            rememberSelection()
          }}
          onChange={(e) => runTextCommand((chain) => chain.setColor(e.target.value))}
        />
      </div>

      <Button
        variant="icon"
        className="h-7 w-7"
        onMouseDown={handleTextCommandMouseDown((chain) =>
          chain.setHighlight({ color: '#fef08a' })
        )}
        onKeyDown={(e) =>
          handleKeyboardCommand(e, (chain) => chain.setHighlight({ color: '#fef08a' }))
        }
        title={t('ribbon.home.font.highlight')}
        aria-label={t('ribbon.home.font.highlight')}
      >
        <Highlighter size={14} />
      </Button>
    </div>
  )
}
