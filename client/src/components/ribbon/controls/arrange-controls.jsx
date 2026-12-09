import {
  Group,
  Ungroup,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronsUp,
  ChevronsDown,
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  AlignStartVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignEndHorizontal,
} from 'lucide-react'
import { Button } from '../../ui'
import { useUiTranslation } from '../../../i18n/ui-locale'
import { getLocalizedAvailabilityReason } from '../../../i18n/catalog-labels'

const ALIGN_ACTIONS = [
  ['left', AlignStartVertical, 'ribbon.home.arrange.alignLeft'],
  ['center-h', AlignHorizontalJustifyCenter, 'ribbon.home.arrange.centerH'],
  ['right', AlignEndVertical, 'ribbon.home.arrange.alignRight'],
  ['top', AlignStartHorizontal, 'ribbon.home.arrange.alignTop'],
  ['center-v', AlignVerticalJustifyCenter, 'ribbon.home.arrange.centerV'],
  ['bottom', AlignEndHorizontal, 'ribbon.home.arrange.alignBottom'],
  ['distribute-h', AlignHorizontalDistributeCenter, 'ribbon.home.arrange.distributeH'],
  ['distribute-v', AlignVerticalDistributeCenter, 'ribbon.home.arrange.distributeV'],
]

export default function ArrangeControls({
  selectedCount,
  onGroup,
  onUngroup,
  onAlignElements,
  onBringForward,
  onSendBackward,
  onBringToFront,
  onSendToBack,
  availability,
}) {
  const { t } = useUiTranslation()
  const arrangeReason = getLocalizedAvailabilityReason(availability?.arrange, t)
  const groupReason = getLocalizedAvailabilityReason(availability?.group, t)
  const ungroupReason = getLocalizedAvailabilityReason(availability?.ungroup, t)

  return (
    <div className="flex items-center gap-0.5">
      {(selectedCount >= 2 || availability) && (
        <>
          {selectedCount >= 2 &&
            ALIGN_ACTIONS.map(([type, Icon, labelKey]) => {
              const label = t(labelKey)
              return (
                <Button
                  key={type}
                  variant="icon"
                  className="h-7 w-7"
                  onClick={() => {
                    if (!availability?.arrange) onAlignElements?.(type)
                  }}
                  disabled={Boolean(availability?.arrange)}
                  title={arrangeReason || label}
                  aria-label={label}
                >
                  <Icon size={14} />
                </Button>
              )
            })}
          <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />
          <Button
            variant="icon"
            className="h-7 w-7"
            onClick={(event) => {
              if (!availability?.group) onGroup?.(event)
            }}
            disabled={Boolean(availability?.group)}
            title={groupReason || t('ribbon.home.arrange.groupElements')}
            aria-label={t('ribbon.home.arrange.groupElements')}
          >
            <Group size={14} />
          </Button>
          <Button
            variant="icon"
            className="h-7 w-7"
            onClick={(event) => {
              if (!availability?.ungroup) onUngroup?.(event)
            }}
            disabled={Boolean(availability?.ungroup)}
            title={ungroupReason || t('ribbon.home.arrange.ungroupElements')}
            aria-label={t('ribbon.home.arrange.ungroupElements')}
          >
            <Ungroup size={14} />
          </Button>
          <span className="mx-1 h-5 w-[1px] shrink-0 bg-border" />
        </>
      )}
      <Button
        variant="icon"
        className="h-7 w-7"
        onClick={(event) => {
          if (!availability?.arrange) onBringForward?.(event)
        }}
        disabled={Boolean(availability?.arrange)}
        title={arrangeReason || t('ribbon.home.arrange.bringForward')}
        aria-label={t('ribbon.home.arrange.bringForward')}
      >
        <ArrowUpToLine size={14} />
      </Button>
      <Button
        variant="icon"
        className="h-7 w-7"
        onClick={(event) => {
          if (!availability?.arrange) onSendBackward?.(event)
        }}
        disabled={Boolean(availability?.arrange)}
        title={arrangeReason || t('ribbon.home.arrange.sendBackward')}
        aria-label={t('ribbon.home.arrange.sendBackward')}
      >
        <ArrowDownToLine size={14} />
      </Button>
      <Button
        variant="icon"
        className="h-7 w-7"
        onClick={(event) => {
          if (!availability?.arrange) onBringToFront?.(event)
        }}
        disabled={Boolean(availability?.arrange)}
        title={arrangeReason || t('ribbon.home.arrange.bringToFront')}
        aria-label={t('ribbon.home.arrange.bringToFront')}
      >
        <ChevronsUp size={14} />
      </Button>
      <Button
        variant="icon"
        className="h-7 w-7"
        onClick={(event) => {
          if (!availability?.arrange) onSendToBack?.(event)
        }}
        disabled={Boolean(availability?.arrange)}
        title={arrangeReason || t('ribbon.home.arrange.sendToBack')}
        aria-label={t('ribbon.home.arrange.sendToBack')}
      >
        <ChevronsDown size={14} />
      </Button>
    </div>
  )
}
