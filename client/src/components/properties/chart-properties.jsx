import { Button, Input, Select, ColorPicker } from '../../components/ui'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import { useId, useState } from 'react'
import { parseDelimitedChartTable } from 'revealjs-shared'
import projectionCapabilities from 'revealjs-shared/src/pptx-projection-capabilities.js'
import NativeChartProperties from '../native-chart-properties'

function ProjectionSeriesValues({ instanceId, series, index, disabled, onUpdate }) {
  const [draft, setDraft] = useState(null)
  const [invalid, setInvalid] = useState(false)
  return (
    <Input
      data-testid={`prop-chart-values-${index}`}
      aria-label={`${series.label || 'Series'} values`}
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
          ? 'Numeric series values can be edited in NavSlides.'
          : 'Source-bound chart data is read-only.'}{' '}
        Native PPTX export requires separate qualification.
      </div>
      {(element.chartData?.datasets || []).map((series, index) => (
        <label
          key={`${element.pptxInstanceId}:${series.componentId || index}`}
          className="mb-2 block text-xs text-text-secondary"
        >
          {series.label || `Series ${index + 1}`}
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
  const [open, setOpen] = useState(false)
  const [rawText, setRawText] = useState('')
  const [error, setError] = useState('')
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
          setError('')
        }}
      >
        {open ? 'Hide Table Paste' : 'Paste CSV / TSV / Markdown'}
      </Button>
      {open && !disabled && (
        <div className="mt-1.5 rounded border border-border bg-card p-2">
          <label htmlFor={inputId} className="block text-[11px] text-text-muted mb-1">
            Paste CSV, TSV, or Markdown table
          </label>
          <textarea
            id={inputId}
            data-testid="prop-chart-paste-input"
            rows={4}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value)
              if (error) setError('')
            }}
            placeholder={'Category, Series 1\nQ1, 120\nQ2, 180'}
            className="w-full rounded border border-border bg-secondary px-2 py-1 font-mono text-[11px] text-text-primary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
          />
          {error && (
            <p role="alert" className="mt-1 text-[11px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-1.5 flex justify-end gap-1.5">
            <Button
              data-testid="prop-chart-paste-cancel"
              variant="ghost"
              className="text-[11px] px-2 py-0.5"
              onClick={() => {
                setOpen(false)
                setError('')
              }}
            >
              Cancel
            </Button>
            <Button
              data-testid="prop-chart-paste-apply"
              variant="primary"
              className="text-[11px] px-2 py-0.5"
              onClick={() => {
                const parsed = parseDelimitedChartTable(rawText)
                if (!parsed.labels.length || !parsed.datasets.length) {
                  setError('Paste at least a header row and one data row.')
                  return
                }
                onImport(parsed)
                setRawText('')
                setError('')
                setOpen(false)
              }}
            >
              Import Data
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
    : [{ label: 'Series 1', data: [], color: '#6366f1' }]
  const updateDataset = (index, patch) => {
    const next = datasets.map((dataset, i) => (i === index ? { ...dataset, ...patch } : dataset))
    onUpdate({ chartData: { ...chartData, datasets: next } })
  }
  const addSeries = () => {
    const label = `Series ${datasets.length + 1}`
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
          {originalTypeLabel} is preserved from the original PPTX and cannot be edited.
        </div>
      )}
      <div className="text-[11px] text-text-muted mb-1">Chart Type</div>
      <Select
        data-testid="prop-chart-type"
        aria-label="Chart type"
        className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
        value={element.chartType === 'waterfall' ? 'bar' : element.chartType || 'bar'}
        disabled={preserveOnly}
        onChange={(e) => onUpdate({ chartType: e.target.value })}
      >
        {['bar', 'line', 'pie', 'doughnut', 'radar', 'polarArea'].map((t) => (
          <option key={t} value={t}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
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
            <span>Fill area under line</span>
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
          <span>Stacked</span>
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
              <span>Horizontal bars</span>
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
              <span>100% stacked</span>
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
              <span>Waterfall</span>
            </label>
          </>
        )}
        <Select
          data-testid="prop-chart-legend-position"
          value={element.legendPosition || 'right'}
          disabled={preserveOnly}
          aria-label="Legend position"
          onChange={(e) => onUpdate({ legendPosition: e.target.value })}
        >
          {['right', 'left', 'top', 'bottom', 'topRight'].map((position) => (
            <option key={position} value={position}>
              Legend: {position}
            </option>
          ))}
        </Select>
        {['category', 'value'].map((axis) => (
          <Input
            key={axis}
            data-testid={`prop-chart-${axis}-axis-title`}
            aria-label={`${axis} axis title`}
            type="text"
            value={axisTitles[axis] || ''}
            disabled={preserveOnly}
            placeholder={`${axis[0].toUpperCase()}${axis.slice(1)} axis title`}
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
      <div className="text-[11px] text-text-muted mb-1">Labels (comma-separated)</div>
      <FocusedAuthoringTextInput
        key={`${element.id}-labels`}
        data-testid="prop-chart-labels"
        aria-label="Chart category labels"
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
            <div className="text-[11px] text-text-muted">Series {index + 1}</div>
            <Button
              data-testid={`prop-chart-remove-series-${index}`}
              aria-label={`Remove chart series ${index + 1}`}
              variant="secondary"
              className="text-[11px] px-1.5 py-0.5"
              disabled={preserveOnly || datasets.length <= 1}
              onClick={() => removeSeries(index)}
            >
              Remove
            </Button>
          </div>
          <div className="text-[11px] text-text-muted mb-1">Series Label</div>
          <Input
            data-testid={`prop-chart-series-label-${index}`}
            aria-label={`Chart series ${index + 1} label`}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-[11px] transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-1.5"
            type="text"
            value={dataset.label || ''}
            disabled={preserveOnly}
            onChange={(e) => updateDataset(index, { label: e.target.value })}
          />
          <div className="text-[11px] text-text-muted mb-1">Values (comma-separated)</div>
          <FocusedAuthoringTextInput
            key={`${element.id}-${dataset.id || index}-values`}
            data-testid={`prop-chart-values-${index}`}
            aria-label={`Chart series ${index + 1} values`}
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
            <div className="text-[11px] text-text-muted">Color</div>
            <ColorPicker
              data-testid={`prop-chart-color-${index}`}
              aria-label={`Chart series ${index + 1} color`}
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
        Add Series
      </Button>
    </div>
  )
}
