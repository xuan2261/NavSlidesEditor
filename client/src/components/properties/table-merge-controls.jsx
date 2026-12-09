import { Button } from '../ui'
import { mergeTableCellRight, unmergeTableCell } from './table-cell-merges'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function TableMergeControls({
  element,
  selectedCell,
  onUpdate,
  selectedElementIds = [element.id],
}) {
  const { t } = useUiTranslation()
  const merge = mergeTableCellRight(element, selectedCell)
  const unmerge = unmergeTableCell(element, selectedCell)
  const disabled = element.locked || selectedElementIds.length > 1
  return (
    <div className="flex flex-wrap gap-1.5 my-2">
      <Button
        variant="secondary"
        data-testid="prop-table-merge-right"
        aria-label={t('properties.table.mergeRight')}
        disabled={!merge || disabled}
        onClick={() => {
          if (merge && !disabled) onUpdate(merge)
        }}
      >
        {t('properties.table.mergeRight')}
      </Button>
      <Button
        variant="secondary"
        data-testid="prop-table-unmerge"
        aria-label={t('properties.table.unmerge')}
        disabled={!unmerge || disabled}
        onClick={() => {
          if (unmerge && !disabled) onUpdate(unmerge)
        }}
      >
        {t('properties.table.unmerge')}
      </Button>
    </div>
  )
}
