import { useState } from 'react'
import { resolveMergedCells, tableCellText, updateTableCellText } from 'revealjs-shared'
import { Button, ColorPicker, Select } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import { clampTableCell, normalizeTableShape } from './table-properties-utils'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import TableLayoutControls from './table-layout-controls'
import TableMergeControls from './table-merge-controls'
import TableCellInsetsControls from './table-cell-insets-controls'
import NativeTableProperties from '../native-table-properties'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function TableProperties(props) {
  return props.element.tableDocument ? (
    <NativeTableProperties key={props.element.pptxInstanceId || props.element.id} {...props} />
  ) : (
    <LegacyTableProperties {...props} />
  )
}

function LegacyTableProperties({ element, onUpdate, elements, selectedElementIds }) {
  const { t } = useUiTranslation()
  const data = element.data || [['']]
  const [selectedCell, setSelectedCell] = useState({ row: 0, col: 0 })
  const { spans, covered } = resolveMergedCells(element.mergedCells, {
    rowCount: data.length,
    colCount: Math.max(1, ...data.map((row) => (row || []).length)),
  })
  const boundedCell = clampTableCell(selectedCell, data)
  const selectedMerge = covered.has(`${boundedCell.row}:${boundedCell.col}`)
    ? [...spans]
        .map(([key, span]) => {
          const [row, col] = key.split(':').map(Number)
          return { row, col, ...span }
        })
        .find(
          (merge) =>
            boundedCell.row >= merge.row &&
            boundedCell.row < merge.row + merge.rowSpan &&
            boundedCell.col >= merge.col &&
            boundedCell.col < merge.col + merge.colSpan
        )
    : null
  const clampedCell = selectedMerge
    ? { row: selectedMerge.row, col: selectedMerge.col }
    : boundedCell
  const cellStyles = element.cellStyles || {}
  const getCellStyle = (key, fallback) =>
    cellStyles[key]?.[clampedCell.row]?.[clampedCell.col] ?? fallback
  const updateCellStyle = (key, value) => {
    const next = { ...cellStyles, [key]: (cellStyles[key] || []).map((row) => [...(row || [])]) }
    while (next[key].length < data.length) next[key].push([])
    while (next[key][clampedCell.row].length < (data[clampedCell.row] || []).length) {
      next[key][clampedCell.row].push(null)
    }
    next[key][clampedCell.row][clampedCell.col] = value
    onUpdate({ cellStyles: next })
  }

  return (
    <div className="mb-2.5">
      <div className="flex gap-1.5 mb-2">
        {[
          [
            t('properties.table.addRowShort'),
            t('properties.table.addRowAria'),
            'prop-table-add-row',
            () => {
              const d = [...data]
              d.push(Array((d[0] || []).length).fill(''))
              onUpdate(normalizeTableShape({ data: d }, element))
            },
          ],
          [
            t('properties.table.removeRowShort'),
            t('properties.table.removeRowAria'),
            'prop-table-remove-row',
            () => {
              if (data.length > 1)
                onUpdate(normalizeTableShape({ data: data.slice(0, -1) }, element))
            },
          ],
          [
            t('properties.table.addColShort'),
            t('properties.table.addColAria'),
            'prop-table-add-col',
            () => onUpdate(normalizeTableShape({ data: data.map((r) => [...r, '']) }, element)),
          ],
          [
            t('properties.table.removeColShort'),
            t('properties.table.removeColAria'),
            'prop-table-remove-col',
            () => {
              if ((data[0] || []).length > 1) {
                onUpdate(normalizeTableShape({ data: data.map((r) => r.slice(0, -1)) }, element))
              }
            },
          ],
        ].map(([label, ariaLabel, testId, fn]) => (
          <Button
            data-testid={testId}
            variant="secondary"
            key={testId}
            className="flex-1 text-[11px] px-1.5 py-1 justify-center"
            aria-label={ariaLabel}
            onClick={fn}
          >
            {label}
          </Button>
        ))}
      </div>
      <label className="flex items-center gap-1.5 cursor-pointer mb-2 text-xs text-text-secondary">
        <input
          data-testid="prop-table-header-row"
          type="checkbox"
          checked={element.headerRow || false}
          onChange={(e) => onUpdate({ headerRow: e.target.checked })}
          className="accent-accent"
        />
        <span className="text-xs text-text-secondary">{t('properties.table.headerRow')}</span>
      </label>
      <div className="grid grid-cols-2 gap-2 mb-2">
        {[
          [t('properties.table.headerBg'), 'headerBgColor', '#6366f1', 'prop-table-header-bg'],
          [
            t('properties.table.headerText'),
            'headerTextColor',
            '#ffffff',
            'prop-table-header-text-color',
          ],
          [t('properties.table.textColor'), 'textColor', '#ffffff', 'prop-table-text-color'],
          [t('properties.table.border'), 'borderColor', '#555555', 'prop-table-border-color'],
        ].map(([l, k, d, testId]) => (
          <div key={k}>
            <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
            <ColorPicker
              data-testid={testId}
              aria-label={t('properties.table.tableFieldAria', { label: l })}
              className="w-full h-7 border border-border rounded cursor-pointer bg-card"
              value={element[k] || d}
              onChange={(e) => onUpdate({ [k]: e.target.value })}
            />
          </div>
        ))}
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">
            {t('properties.table.borderStyle')}
          </div>
          <Select
            data-testid="prop-table-border-style"
            aria-label={t('properties.table.borderStyleAria')}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs"
            value={element.borderStyle || 'solid'}
            onChange={(e) => onUpdate({ borderStyle: e.target.value })}
          >
            {['solid', 'dashed', 'dotted', 'double'].map((s) => (
              <option key={s} value={s}>
                {t(`catalogs.borderStyles.${s}`)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">{t('properties.table.fontSize')}</div>
          <FocusedAuthoringTextInput
            key={`${element.id}-table-font`}
            data-testid="prop-table-font-size"
            aria-label={t('properties.table.fontSizeAria')}
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
            type="number"
            min="8"
            max="32"
            value={element.fontSize || 14}
            onChange={(e) => {
              const value = clampNumber(e.target.value, 8, 32, null)
              if (value === null) return
              onUpdate({ fontSize: value })
            }}
          />
        </div>
      </div>
      <TableLayoutControls
        element={element}
        onUpdate={onUpdate}
        elements={elements}
        selectedElementIds={selectedElementIds}
      />
      <div className="text-[11px] text-text-muted mb-1">{t('properties.table.editCells')}</div>
      <div className="max-h-[200px] overflow-auto border border-border rounded">
        {data.map((row, ri) => (
          <div key={ri} className="flex">
            {(row || []).map((cell, ci) => (
              <textarea
                data-testid={`prop-table-cell-${ri}-${ci}`}
                aria-label={t('properties.table.cellAria', { row: ri + 1, col: ci + 1 })}
                key={ci}
                value={covered.has(`${ri}:${ci}`) ? '' : tableCellText(cell)}
                disabled={covered.has(`${ri}:${ci}`)}
                title={
                  covered.has(`${ri}:${ci}`) ? t('properties.table.mergedCoveredTitle') : undefined
                }
                onFocus={() => setSelectedCell({ row: ri, col: ci })}
                onChange={(e) => {
                  if (covered.has(`${ri}:${ci}`)) return
                  const d = data.map((r) => [...r])
                  d[ri][ci] = updateTableCellText(cell, e.target.value)
                  onUpdate({ data: d })
                }}
                className="flex-1 min-w-0 px-1.5 py-1 border border-border bg-card text-text-primary text-[11px] outline-none rounded-none"
                placeholder={ri === 0 ? `H${ci + 1}` : `R${ri}C${ci + 1}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="text-[11px] text-text-muted mt-2 mb-1">
        {t('properties.table.selectedCell', {
          row: clampedCell.row + 1,
          col: clampedCell.col + 1,
        })}
      </div>
      <TableMergeControls
        element={element}
        selectedCell={clampedCell}
        onUpdate={onUpdate}
        selectedElementIds={selectedElementIds}
      />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">{t('properties.table.cellBg')}</div>
          <ColorPicker
            data-testid="prop-table-cell-bg"
            aria-label={t('properties.table.cellBgAria', {
              row: clampedCell.row + 1,
              col: clampedCell.col + 1,
            })}
            className="w-full h-7 border border-border rounded cursor-pointer bg-card"
            value={getCellStyle('bgColors', element.cellBgColor || '#1e1e2e')}
            onChange={(e) => updateCellStyle('bgColors', e.target.value)}
          />
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">{t('properties.table.cellText')}</div>
          <ColorPicker
            data-testid="prop-table-cell-text"
            aria-label={t('properties.table.cellTextAria', {
              row: clampedCell.row + 1,
              col: clampedCell.col + 1,
            })}
            className="w-full h-7 border border-border rounded cursor-pointer bg-card"
            value={getCellStyle('textColors', element.textColor || '#ffffff')}
            onChange={(e) => updateCellStyle('textColors', e.target.value)}
          />
        </div>
        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
          <input
            data-testid="prop-table-cell-bold"
            type="checkbox"
            aria-label={t('properties.table.cellBoldAria', {
              row: clampedCell.row + 1,
              col: clampedCell.col + 1,
            })}
            checked={Boolean(getCellStyle('isBold', false))}
            onChange={(e) => updateCellStyle('isBold', e.target.checked)}
            className="accent-accent"
          />
          <span>{t('properties.table.cellBold')}</span>
        </label>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">
            {t('properties.table.cellAlign')}
          </div>
          <Select
            data-testid="prop-table-cell-align"
            aria-label={t('properties.table.cellAlignAria', {
              row: clampedCell.row + 1,
              col: clampedCell.col + 1,
            })}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs"
            value={getCellStyle('aligns', 'left')}
            onChange={(e) => updateCellStyle('aligns', e.target.value)}
          >
            {['left', 'center', 'right', 'justify'].map((align) => (
              <option key={align} value={align}>
                {t(`common.${align}`)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">
            {t('properties.table.cellVAlign')}
          </div>
          <Select
            data-testid="prop-table-cell-valign"
            aria-label={t('properties.table.cellVAlignAria', {
              row: clampedCell.row + 1,
              col: clampedCell.col + 1,
            })}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs"
            value={getCellStyle('vAligns', 'middle')}
            onChange={(e) => updateCellStyle('vAligns', e.target.value)}
          >
            {['top', 'middle', 'bottom'].map((align) => (
              <option key={align} value={align}>
                {t(`common.${align}`)}
              </option>
            ))}
          </Select>
        </div>
        <TableCellInsetsControls
          key={`${element.id}-${clampedCell.row}-${clampedCell.col}-insets`}
          value={getCellStyle('insets', null)}
          fallback={element.cellPadding ?? 8}
          cell={clampedCell}
          onChange={(value) => updateCellStyle('insets', value)}
        />
      </div>
    </div>
  )
}
