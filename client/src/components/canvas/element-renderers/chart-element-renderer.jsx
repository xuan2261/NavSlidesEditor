import {
  normalizeStacked100Datasets,
  resolveChartAuthoringOptions,
  resolveChartPalette,
  transformWaterfallDatasets,
} from 'revealjs-shared'
import NativeChartRenderer from '../../native-chart-renderer'

function safeChartColor(value, fallback) {
  const color = typeof value === 'string' ? value.trim() : ''
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color
  if (/^rgba?\(\s*[\d.\s,%]+\)$/i.test(color)) return color
  if (/^hsla?\(\s*[\d.\s,%deg]+\)$/i.test(color)) return color
  return fallback
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

const ALLOWED_CHART_TYPES = new Set([
  'bar',
  'line',
  'pie',
  'doughnut',
  'radar',
  'polarArea',
  'scatter',
  'bubble',
])

const CHART_IFRAME_CSP =
  "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none';"

export function ChartRenderer({ element, chartDocument, isSelected, isDragging, slideBackground }) {
  const canonicalChart = chartDocument ?? element.chartDocument
  if (canonicalChart)
    return (
      <NativeChartRenderer
        chartDocument={canonicalChart}
        theme={element.pptxTextContext?.theme}
        width={element.width}
        height={element.height}
        {...{ isSelected, isDragging }}
      />
    )
  const rawChartType = element.chartType || 'bar'
  const chartData = element.chartData || {}
  const isScatter = element._pptxChartMeta?.originalType === 'scatterChart'
  const isWaterfall = !isScatter && (element.waterfall === true || rawChartType === 'waterfall')
  const chartType = isWaterfall
    ? 'bar'
    : ALLOWED_CHART_TYPES.has(rawChartType)
      ? rawChartType
      : 'bar'
  const runtimeChartType = isScatter ? 'scatter' : chartType
  const lineLike = chartType === 'line' || isScatter
  const isHorizontal = !isScatter && chartType === 'bar' && element.horizontal === true
  const isStacked100 =
    !isScatter && !isWaterfall && chartType === 'bar' && element.stacked100 === true
  const authoredOptions = resolveChartAuthoringOptions(element)
  const chartTitle = authoredOptions.title.text
  const rawLabels = chartData.labels || []
  const rawDatasets = chartData.datasets || []
  const waterfallData = isWaterfall ? transformWaterfallDatasets(rawLabels, rawDatasets) : null
  const labels = waterfallData ? waterfallData.labels : rawLabels
  const datasets = waterfallData
    ? waterfallData.datasets
    : isStacked100
      ? normalizeStacked100Datasets(rawDatasets)
      : rawDatasets
  const areaFill = chartType === 'line' && element.areaFill === true
  const stacked = !isWaterfall && (element.stacked === true || isStacked100)
  const chartPalette = resolveChartPalette(slideBackground)
  const axisTextColor = safeChartColor(element.axisTextColor, chartPalette.text)
  const gridColor = safeChartColor(element.gridColor, chartPalette.grid)
  const legendTextColor = safeChartColor(element.legendTextColor, axisTextColor)
  const categoryScale = {
    ...authoredOptions.categoryAxis,
    ...(isScatter ? { type: 'linear', beginAtZero: true } : {}),
    ...(stacked ? { stacked: true } : {}),
    ticks: { color: axisTextColor },
    grid: { color: gridColor },
  }
  const valueScale = {
    ...authoredOptions.valueAxis,
    ...(isScatter ? { beginAtZero: true } : {}),
    ...(stacked ? { stacked: true } : {}),
    ...(isStacked100 ? { min: 0, max: 100 } : {}),
    ticks: { color: axisTextColor },
    grid: { color: gridColor },
  }
  const scales =
    chartType === 'pie' || chartType === 'doughnut' || chartType === 'polarArea'
      ? {}
      : chartType === 'radar'
        ? {
            r: {
              ...authoredOptions.valueAxis,
              angleLines: { color: gridColor },
              ticks: { color: axisTextColor, backdropColor: 'transparent' },
              grid: { color: gridColor },
              pointLabels: { color: axisTextColor },
            },
          }
        : isHorizontal
          ? { x: valueScale, y: categoryScale }
          : { x: categoryScale, y: valueScale }
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    ...(isHorizontal ? { indexAxis: 'y' } : {}),
    plugins: {
      title: { ...authoredOptions.title, color: axisTextColor },
      legend: {
        ...authoredOptions.legend,
        labels: { color: legendTextColor, font: { size: chartTitle ? 9 : 12 } },
      },
    },
    scales,
  }

  const chartHtml = `<!doctype html><html><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CHART_IFRAME_CSP}">
<script src="/vendor/chart.js/dist/chart.umd.js"></script>
<style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:100%;height:100%;background:transparent;overflow:hidden}</style>
</head><body>
<canvas id="c" style="width:100%;height:100%"></canvas>
<script>
new Chart(document.getElementById('c'),{
  type:${safeJson(runtimeChartType)},
  data:{
    labels:${safeJson(labels)},
    datasets:${safeJson(
      datasets.map((ds) => ({
        label: ds.label || '',
        data: isScatter
          ? (ds.data || []).map((y, index) => ({ x: ds.xValues?.[index] ?? index + 1, y }))
          : ds.data || [],
        backgroundColor: ds.colors || ds.color || '#6366f1',
        borderColor: ds.color || '#6366f1',
        borderWidth: lineLike ? 2 : 0,
        fill: lineLike ? areaFill : undefined,
        ...(isScatter ? { showLine: true } : {}),
      }))
    )}
  },
  options:${safeJson(chartOptions)}
});
</script></body></html>`

  const chartFrameStyle = {
    width: '100%',
    height: '100%',
    border: 'none',
    display: 'block',
    pointerEvents: isSelected && !isDragging ? 'auto' : 'none',
    background: 'transparent',
  }
  return <iframe srcDoc={chartHtml} style={chartFrameStyle} sandbox="allow-scripts" title="Chart" />
}
