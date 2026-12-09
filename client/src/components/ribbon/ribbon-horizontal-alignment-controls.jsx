import { AlignStartVertical, AlignHorizontalJustifyCenter, AlignEndVertical } from 'lucide-react'
import { Button } from '../ui'
import RibbonSection from './ribbon-section'
import { CANVAS_WIDTH } from '../../data/slide-constants'
import { getRotatedAABB } from '../canvas/use-canvas-resize-rotate'
import { handleRibbonKeyboardActivation } from './ribbon-keyboard-activation'
import { useUiTranslation } from '../../i18n/ui-locale'

const ALIGNMENTS = [
  ['left', 'ribbon.format.controls.alignLeft', AlignStartVertical],
  ['center-h', 'ribbon.format.controls.alignCenterH', AlignHorizontalJustifyCenter],
  ['right', 'ribbon.format.controls.alignRight', AlignEndVertical],
]

export default function HorizontalAlignmentControls({
  element,
  selectedElementIds,
  slideWidth,
  onUpdateElement,
  onAlignElements,
}) {
  const { t } = useUiTranslation()
  const width =
    Number.isFinite(Number(slideWidth)) && Number(slideWidth) > 0
      ? Number(slideWidth)
      : CANVAS_WIDTH
  const align = (kind) => {
    if (selectedElementIds?.length > 1) {
      onAlignElements?.(kind)
      return
    }
    if (element.locked) return
    const box = getRotatedAABB({ ...element, x: element.x || 0, y: element.y || 0 })
    const offset =
      kind === 'left'
        ? -box.left
        : kind === 'right'
          ? width - box.right
          : width / 2 - (box.left + box.right) / 2
    onUpdateElement?.({ x: Math.round((element.x || 0) + offset) })
  }
  return (
    <RibbonSection
      label={t('ribbon.format.sections.align')}
      popupId="align"
      className="border-r border-border"
    >
      <div className="flex items-center gap-0.5">
        {ALIGNMENTS.map(([kind, labelKey, Icon]) => {
          const label = t(labelKey)
          return (
            <Button
              key={kind}
              variant="icon"
              className="h-7 w-7"
              title={label}
              aria-label={label}
              data-testid={`format-align-${kind}`}
              onMouseDown={(event) => {
                event.preventDefault()
                align(kind)
              }}
              onKeyDown={(event) => handleRibbonKeyboardActivation(event, () => align(kind))}
            >
              <Icon size={14} />
            </Button>
          )
        })}
      </div>
    </RibbonSection>
  )
}
