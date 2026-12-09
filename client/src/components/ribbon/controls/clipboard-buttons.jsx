import { Clipboard, Scissors, Copy, ClipboardCopy } from 'lucide-react'
import { Button } from '../../ui'
import RibbonBigButton from '../ribbon-big-button'
import { useUiTranslation } from '../../../i18n/ui-locale'
import { getLocalizedAvailabilityReason } from '../../../i18n/catalog-labels'

function keyboardActivate(handler, disabledReason) {
  return (event) => {
    if (disabledReason || event.repeat) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    handler?.()
  }
}

export default function ClipboardButtons({ onPaste, onCut, onCopy, onDuplicate, availability }) {
  const { t } = useUiTranslation()
  const pasteReason = getLocalizedAvailabilityReason(availability?.paste, t)
  const cutReason = getLocalizedAvailabilityReason(availability?.cut, t)
  const copyReason = getLocalizedAvailabilityReason(availability?.copy, t)
  const duplicateReason = getLocalizedAvailabilityReason(availability?.duplicate, t)

  return (
    <div className="flex items-center gap-0.5">
      <RibbonBigButton
        icon={Clipboard}
        label={t('ribbon.home.clipboard.paste')}
        title={pasteReason || t('ribbon.home.clipboard.pasteShortcut')}
        disabled={Boolean(availability?.paste)}
        aria-label={t('ribbon.home.clipboard.paste')}
        onMouseDown={(e) => {
          e.preventDefault()
          if (!availability?.paste) onPaste?.()
        }}
        onKeyDown={keyboardActivate(onPaste, availability?.paste)}
      />
      <Button
        variant="icon"
        className="h-7 w-7"
        onMouseDown={(e) => {
          e.preventDefault()
          if (!availability?.cut) onCut?.()
        }}
        onKeyDown={keyboardActivate(onCut, availability?.cut)}
        title={cutReason || t('ribbon.home.clipboard.cutShortcut')}
        disabled={Boolean(availability?.cut)}
        aria-label={t('ribbon.home.clipboard.cut')}
      >
        <Scissors size={14} />
      </Button>
      <Button
        variant="icon"
        className="h-7 w-7"
        onMouseDown={(e) => {
          e.preventDefault()
          if (!availability?.copy) onCopy?.()
        }}
        onKeyDown={keyboardActivate(onCopy, availability?.copy)}
        title={copyReason || t('ribbon.home.clipboard.copyShortcut')}
        disabled={Boolean(availability?.copy)}
        aria-label={t('ribbon.home.clipboard.copy')}
      >
        <Copy size={14} />
      </Button>
      <Button
        variant="icon"
        className="h-7 w-7"
        onMouseDown={(e) => {
          e.preventDefault()
          if (!availability?.duplicate) onDuplicate?.()
        }}
        onKeyDown={keyboardActivate(onDuplicate, availability?.duplicate)}
        title={duplicateReason || t('ribbon.home.clipboard.duplicateShortcut')}
        disabled={Boolean(availability?.duplicate)}
        aria-label={t('ribbon.home.clipboard.duplicate')}
      >
        <ClipboardCopy size={14} />
      </Button>
    </div>
  )
}
