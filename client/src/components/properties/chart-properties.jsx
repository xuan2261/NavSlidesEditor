import { Button, Input, Select, ColorPicker } from '../../components/ui'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import { useId, useState } from 'react'
import { parseDelimitedChartTable } from 'revealjs-shared'
import projectionCapabilities from 'revealjs-shared/src/pptx-projection-capabilities.js'
import NativeChartProperties from '../native-chart-properties'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedChartTypeTitleLabel } from '../../i18n/catalog-labels'

function ProjectionSeriesValues({ instanceId, series, index, disabled, onUpdate }) {
  const { t } = useUiTranslation()
  const [draft, setDraft] = useState(null)
  const [invalid, setInvalid] = useState(false)
  return (
    <Input
      data-testid={`prop-chart-values-${index}`}
      aria-label={t('properties.chart.seriesValuesAria', {
        label: series.label || t('properties.chart.seriesDefault'),
      })}
      aria-invalid={invalid}
      disabled={disabled}
      value={draft ?? series.data.join(', ')}
      onBlur={() => {
        if (!invalid) setDraft(null)
      }}
      onChange={(event) => {
        const text = event.target.value
        const parts = text.split(',').map((part) => part.trim())
        const values = parts.map(Number)
        const valid =
          parts.length === series.data.length &&
          parts.every(Boolean) &&
          values.every(Number.isFinite)
        setDraft(text)
        setInvalid(!valid)
        if (valid)
          onUpdate({
            pptxProjectionOperation: {
              type: projectionCapabilities.SERIES_VALUES,
              instanceId,
              componentId: series.componentId,
              values,
            },
          })
      }}
    />
  )
}

function ProjectionChartProperties({ element, pptxSemantic, onUpdate }) {
  const { t } = useUiTranslation()
  const operations = projectionCapabilities.getProjectionCapabilities(
    pptxSemantic,
    element.pptxInstanceId
  ).operations
  let editable = !element.locked && operations.includes(projectionCapabilities.SERIES_VALUES)
  if (editable) {
    try {
      projectionCapabilities.assertProjectionChartBinding(pptxSemantic, element)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      editable = false
    }
  }
  return (
    <div className="mb-2.5">
      <div className="mb-2 text-[11px] text-text-secondary">
        {editable
          ? t('properties.chart.projectionEditable')
          : t('properties.chart.projectionReadOnly')}{' '}
        {t('properties.chart.projectionExportNote')}
      </div>
      {(element.chartData?.datasets || []).map((series, index) => (
        <label
          key={`${element.pptxInstanceId}:${series.componentId || index}`}
          className="mb-2 block text-xs text-text-secondary"
        >
          {series.label || t('properties.chart.seriesNumber', { num: index + 1 })}
          <ProjectionSeriesValues
            instanceId={element.pptxInstanceId}
            series={series}
            index={index}
            disabled={!editable}
            onUpdate={onUpdate}
          />
        </label>
      ))}
    </div>
  )
}

function ChartTableImporter({ disabled, onImport }) {
  const { t } = useUiTranslation()
  const [open, setOpen] = useState(false)
  const [rawText, setRawText] = useState('')
  const [errorKey, setErrorKey] = useState('')
  const inputId = useId()

  return (
    <div className="mb-2">
      <Button
        data-testid="prop-chart-paste-toggle"
        aria-expanded={open}
        variant="secondary"
        className="w-full text-[11px] px-1.5 py-1 justify-center"
        disabled={disabled}
        onClick={() => {
          setOpen((v) => !v)
          setErrorKey('')
        }}
      >
        {open ? t('properties.chart.hideTablePaste') : t('properties.chart.pasteTable')}
      </Button>
      {open && !disabled && (
        <div className="mt-1.5 rounded border border-border bg-card p-2">
          <label htmlFor={inputId} className="block text-[11px] text-text-muted mb-1">
            {t('properties.chart.pasteInstruction')}
          </label>
          <textarea
            id={inputId}
            data-testid="prop-chart-paste-input"
            rows={4}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value)
              if (errorKey) setErrorKey('')
            }}
            placeholder={t('properties.chart.pastePlaceholder')}
            className="w-full rounded border border-border bg-secondary px-2 py-1 font-mono text-[11px] text-text-primary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
          />
          {errorKey && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {t(errorKey)}
            </p>
          )}
          <div className="mt-1.5 flex justify-end gap-1.5">
            <Button
              data-testid="prop-chart-paste-cancel"
              variant="ghost"
              className="text-[11px] px-2 py-0.5"
              onClick={() => {
                setOpen(false)
                setErrorKey('')
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              data-testid="prop-chart-paste-apply"
              variant="primary"
              className="text-[11px] px-2 py-0.5"
              onClick={() => {
                const parsed = parseDelimitedChartTable(rawText)
                if (!parsed.labels.length || !parsed.datasets.length) {
                  setErrorKey('properties.chart.pasteError')
                  return
                }
                onImport(parsed)
                setRawText('')
                setErrorKey('')
                setOpen(false)
              }}
            >
              {t('properties.chart.importData')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
/**
 * Chart-specific properties: chart type, labels, values, series label, color.
 */

export default function ChartProperties({
  element,
  onUpdate,
  pptxSemantic,
  chartDocument,
  onSemanticOperation,
}) {
  const { t } = useUiTranslation()
  const canonicalChart = chartDocument ?? element.chartDocument
  if (canonicalChart)
    return (
      <NativeChartProperties
        chartDocument={canonicalChart}
        instanceId={element.pptxInstanceId}
        locked={element.locked}
        onSemanticOperation={onSemanticOperation}
      />
    )
  if (element.pptxInstanceId)
    return (
      <ProjectionChartProperties
        element={element}
        pptxSemantic={pptxSemantic}
        onUpdate={onUpdate}
      />
    )
  const chartData = element.chartData || {}
  const axisTitles = element.axisTitles || {}
  const chartMeta = element._pptxChartMeta
  const importedChart = Boolean(chartMeta?.source || chartMeta?.originalType || chartMeta?.rowId)
  const preserveOnly =
    importedChart &&
    !(
      chartMeta?.preservationTier === 'editable' &&
      chartMeta?.adapterQualified === true &&
      chartMeta?.transactionEligible === true &&
      chartMeta?.level4Promoted === true
    )
  const originalType = String(element._pptxChartMeta?.originalType || 'chart')
  const originalTypeLabel = `${originalType.charAt(0).toUpperCase()}${originalType.slice(1)}`
  const isBarMode = (element.chartType || 'bar') === 'bar' || element.chartType === 'waterfall'
  const datasets = chartData.datasets?.length
    ? chartData.datasets
    : [{ label: t('properties.chart.seriesNumber', { num: 1 }), data: [], color: '#6366f1' }]
  const updateDataset = (index, patch) => {
    const next = datasets.map((dataset, i) => (i === index ? { ...dataset, ...patch } : dataset))
    onUpdate({ chartData: { ...chartData, datasets: next } })
  }
  const addSeries = () => {
    const label = t('properties.chart.seriesNumber', { num: datasets.length + 1 })
    onUpdate({
      chartData: {
        ...chartData,
        datasets: [...datasets, { label, data: [], color: '#6366f1' }],
      },
    })
  }
  const removeSeries = (index) => {
    if (datasets.length <= 1) return
    onUpdate({ chartData: { ...chartData, datasets: datasets.filter((_, i) => i !== index) } })
  }

  return (
    <div className="mb-2.5">
      {preserveOnly && (
        <div
          data-testid="prop-chart-preserve-only-notice"
          className="mb-2 rounded-sm border border-border bg-hover px-2 py-1.5 text-[11px] text-text-secondary"
        >
          {t('properties.chart.preservedNotice', { type: originalTypeLabel })}
        </div>
      )}
      <div className="text-[11px] text-text-muted mb-1">{t('properties.chart.chartType')}</div>
      <Select
        data-testid="prop-chart-type"
        aria-label={t('properties.chart.chartTypeAria')}
        className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
        value={element.chartType === 'waterfall' ? 'bar' : element.chartType || 'bar'}
        disabled={preserveOnly}
        onChange={(e) => onUpdate({ chartType: e.target.value })}
      >
        {['bar', 'line', 'pie', 'doughnut', 'radar', 'polarArea'].map((chartType) => (
          <option key={chartType} value={chartType}>
            {getLocalizedChartTypeTitleLabel(
              chartType,
              chartType.charAt(0).toUpperCase() + chartType.slice(1),
              t
            )}
          </option>
        ))}
      </Select>
      <div className="flex flex-col gap-1 mb-2">
        {element.chartType === 'line' && (
          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
            <input
              data-testid="prop-chart-area-fill"
              type="checkbox"
              checked={element.areaFill === true}
              disabled={preserveOnly}
              onChange={(e) => onUpdate({ areaFill: e.target.checked })}
              className="accent-accent"
            />
            <span>{t('properties.chart.areaFill')}</span>
          </label>
        )}
        <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
          <input
            data-testid="prop-chart-stacked"
            type="checkbox"
            checked={element.stacked === true}
            disabled={preserveOnly}
            onChange={(e) => onUpdate({ stacked: e.target.checked })}
            className="accent-accent"
          />
          <span>{t('properties.chart.stacked')}</span>
        </label>
        {isBarMode && (
          <>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
              <input
                data-testid="prop-chart-horizontal"
                type="checkbox"
                checked={element.horizontal === true}
                disabled={preserveOnly}
                onChange={(e) => onUpdate({ horizontal: e.target.checked })}
                className="accent-accent"
              />
              <span>{t('properties.chart.horizontal')}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
              <input
                data-testid="prop-chart-stacked-100"
                type="checkbox"
                checked={element.stacked100 === true}
                disabled={preserveOnly}
                onChange={(e) => onUpdate({ stacked100: e.target.checked })}
                className="accent-accent"
              />
              <span>{t('properties.chart.stacked100')}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-text-secondary">
              <input
                data-testid="prop-chart-waterfall"
                type="checkbox"
                checked={element.waterfall === true || element.chartType === 'waterfall'}
                disabled={preserveOnly}
                onChange={(e) => onUpdate({ waterfall: e.target.checked })}
                className="accent-accent"
              />
              <span>{t('properties.chart.waterfall')}</span>
            </label>
          </>
        )}
        <Select
          data-testid="prop-chart-legend-position"
          value={element.legendPosition || 'right'}
          disabled={preserveOnly}
          aria-label={t('properties.chart.legendPositionAria')}
          onChange={(e) => onUpdate({ legendPosition: e.target.value })}
        >
          {['right', 'left', 'top', 'bottom', 'topRight'].map((position) => (
            <option key={position} value={position}>
              {t('properties.chart.legendOption', {
                pos: t(`catalogs.legendPositions.${position}`),
              })}
            </option>
          ))}
        </Select>
        {['category', 'value'].map((axis) => (
          <Input
            key={axis}
            data-testid={`prop-chart-${axis}-axis-title`}
            aria-label={
              axis === 'category'
                ? t('properties.chart.categoryAxisAria')
                : t('properties.chart.valueAxisAria')
            }
            type="text"
            value={axisTitles[axis] || ''}
            disabled={preserveOnly}
            placeholder={
              axis === 'category'
                ? t('properties.chart.categoryAxisPlaceholder')
                : t('properties.chart.valueAxisPlaceholder')
            }
            onChange={(e) => onUpdate({ axisTitles: { ...axisTitles, [axis]: e.target.value } })}
          />
        ))}
      </div>
      <ChartTableImporter
        disabled={preserveOnly}
        onImport={(parsed) =>
          onUpdate({
            chartData: { ...chartData, labels: parsed.labels, datasets: parsed.datasets },
          })
        }
      />
      <div className="text-[11px] text-text-muted mb-1">{t('properties.chart.labelsComma')}</div>
      <FocusedAuthoringTextInput
        key={`${element.id}-labels`}
        data-testid="prop-chart-labels"
        aria-label={t('properties.chart.labelsAria')}
        className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-[11px] transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-1.5"
        type="text"
        value={(element.chartData?.labels || []).join(', ')}
        disabled={preserveOnly}
        onChange={(e) =>
          onUpdate({
            chartData: {
              ...chartData,
              labels: e.target.value.split(',').map((s) => s.trim()),
            },
          })
        }
      />
      {datasets.map((dataset, index) => (
        <div
          key={dataset.id || `${element.id || 'chart'}-series-${index}`}
          className="mb-2 border-t border-border pt-2"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="text-[11px] text-text-muted">
              {t('properties.chart.seriesNumber', { num: index + 1 })}
            </div>
            <Button
              data-testid={`prop-chart-remove-series-${index}`}
              aria-label={t('properties.chart.removeSeriesAria', { num: index + 1 })}
              variant="secondary"
              className="text-[11px] px-1.5 py-0.5"
              disabled={preserveOnly || datasets.length <= 1}
              onClick={() => removeSeries(index)}
            >
              {t('common.remove')}
            </Button>
          </div>
          <div className="text-[11px] text-text-muted mb-1">
            {t('properties.chart.seriesLabel')}
          </div>
          <Input
            data-testid={`prop-chart-series-label-${index}`}
            aria-label={t('properties.chart.seriesLabelAria', { num: index + 1 })}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-[11px] transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-1.5"
            type="text"
            value={dataset.label || ''}
            disabled={preserveOnly}
            onChange={(e) => updateDataset(index, { label: e.target.value })}
          />
          <div className="text-[11px] text-text-muted mb-1">
            {t('properties.chart.valuesComma')}
          </div>
          <FocusedAuthoringTextInput
            key={`${element.id}-${dataset.id || index}-values`}
            data-testid={`prop-chart-values-${index}`}
            aria-label={t('properties.chart.seriesValuesNumAria', { num: index + 1 })}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-[11px] transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-1.5"
            type="text"
            value={(dataset.data || []).join(', ')}
            disabled={preserveOnly}
            onChange={(e) =>
              updateDataset(index, {
                data: e.target.value.split(',').map((s) => {
                  const value = Number(s.trim())
                  return Number.isFinite(value) ? value : 0
                }),
              })
            }
          />
          <div className="flex items-center gap-1.5">
            <div className="text-[11px] text-text-muted">{t('common.color')}</div>
            <ColorPicker
              data-testid={`prop-chart-color-${index}`}
              aria-label={t('properties.chart.seriesColorAria', { num: index + 1 })}
              className="w-7 h-7 p-0.5 bg-card border border-border rounded cursor-pointer"
              value={dataset.color || '#6366f1'}
              disabled={preserveOnly}
              onChange={(e) => updateDataset(index, { color: e.target.value })}
            />
          </div>
        </div>
      ))}
      <Button
        data-testid="prop-chart-add-series"
        variant="secondary"
        className="w-full text-[11px] px-1.5 py-1 justify-center"
        disabled={preserveOnly}
        onClick={addSeries}
      >
        {t('properties.chart.addSeries')}
      </Button>
    </div>
  )
}
