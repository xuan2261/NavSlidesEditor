import smartArtRender from 'revealjs-shared/src/pptx-smartart-render.js'
import chartRender from 'revealjs-shared/src/pptx-chart-render.js'
import { extractTextDocumentPlainText } from './export-pptx-semantic-text'

const { renderSmartArtSvg, createSmartArtPhysicalModel, createSmartArtRenderModel } = smartArtRender
const { projectChartRender } = chartRender

const CHART_PALETTE = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6']
const FAMILY_TO_CHART_TYPE = {
  barChart: 'bar',
  bar3DChart: 'bar',
  lineChart: 'line',
  line3DChart: 'line',
  areaChart: 'line',
  area3DChart: 'line',
  pieChart: 'pie',
  pie3DChart: 'pie',
  doughnutChart: 'doughnut',
  scatterChart: 'scatter',
  radarChart: 'radar',
  bubbleChart: 'bubble',
}
const LEGEND_POS_TO_NAME = { b: 'bottom', t: 'top', l: 'left', r: 'right', tr: 'topRight' }

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function setSvgExplicitSize(svg, width, height) {
  const safeW = Math.max(1, Math.round(Number(width) || 1))
  const safeH = Math.max(1, Math.round(Number(height) || 1))
  return String(svg || '').replace(/<svg\b([^>]*)>/i, (_match, attrs) => {
    const cleaned = attrs.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    return `<svg${cleaned} width="${safeW}" height="${safeH}">`
  })
}

function paintHex(paint, fallback) {
  if (!paint) return fallback
  if (paint.kind === 'none') return 'none'
  if (
    paint.kind === 'solid' &&
    typeof paint.color === 'string' &&
    /^[0-9a-f]{6}$/i.test(paint.color)
  )
    return `#${paint.color}`
  if (
    paint.kind === 'srgb' &&
    typeof paint.value === 'string' &&
    /^[0-9a-f]{6}$/i.test(paint.value)
  )
    return `#${paint.value}`
  return fallback
}

function renderCenteredLabel(label, width, height, fill = '#ffffff') {
  if (!label) return ''
  const lines = label.split('\n').filter(Boolean)
  if (!lines.length) return ''
  const fontSize = Math.max(
    10,
    Math.min(16, Math.floor(Math.min(width / 6, height / (lines.length + 1))))
  )
  const lineHeight = fontSize * 1.25
  const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2
  const tspans = lines
    .map(
      (line, index) =>
        `<tspan x="${width / 2}" y="${startY + index * lineHeight}">${escapeXml(line)}</tspan>`
    )
    .join('')
  return `<text text-anchor="middle" dominant-baseline="central" fill="${fill}" font-family="system-ui,sans-serif" font-size="${fontSize}">${tspans}</text>`
}

function renderSmartArtModelSvg(model, bounds, width, height, usePhysicalStyle) {
  const viewW = bounds.width / 9525
  const viewH = bounds.height / 9525
  const nodes = (model.nodes || [])
    .map((node, index) => {
      const w = node.width / 9525
      const h = node.height / 9525
      const fill = usePhysicalStyle
        ? paintHex(node.style?.fill, CHART_PALETTE[index % CHART_PALETTE.length])
        : CHART_PALETTE[index % CHART_PALETTE.length]
      const stroke = usePhysicalStyle ? paintHex(node.style?.line, '#ffffff') : '#e2e8f0'
      const strokeWidth =
        usePhysicalStyle && node.style?.lineWidthEmu ? node.style.lineWidthEmu / 9525 : 1.5
      const shape =
        node.shapeType === 'none'
          ? ''
          : node.shapeType === 'ellipse'
            ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
            : `<rect width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
      const label = extractTextDocumentPlainText(node.textDocument)
      const text = renderCenteredLabel(label, w, h, fill === 'none' ? '#1e293b' : '#ffffff')
      return `<g transform="translate(${(node.x - bounds.x) / 9525} ${(node.y - bounds.y) / 9525})">${shape}${text}</g>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} ${viewH}" width="${width}" height="${height}">${nodes}</svg>`
}

export function renderSmartArtExportSvg(element, width, height, options = {}) {
  const doc = element?.smartArtDocument
  if (!doc) return null
  const safeW = Math.max(1, Math.round(Number(width) || 1))
  const safeH = Math.max(1, Math.round(Number(height) || 1))
  const bounds =
    element.pptxFamilyBounds?.width > 0 && element.pptxFamilyBounds?.height > 0
      ? element.pptxFamilyBounds
      : { x: 0, y: 0, width: Math.round(safeW * 9525), height: Math.round(safeH * 9525) }

  try {
    const svg = renderSmartArtSvg(doc, bounds, options.fontRuntime || {})
    if (svg) return setSvgExplicitSize(svg, safeW, safeH)
  } catch {
    // Fall back when physical font runtime or strict source style calibration is unavailable.
  }

  try {
    const physical = createSmartArtPhysicalModel(doc, bounds)
    if (physical?.nodes?.length) return renderSmartArtModelSvg(physical, bounds, safeW, safeH, true)
  } catch {
    // Fall through to layout-only render model.
  }

  try {
    const model = createSmartArtRenderModel(doc, bounds)
    if (model?.nodes?.length) return renderSmartArtModelSvg(model, bounds, safeW, safeH, false)
  } catch {
    // Fall through to node-point card fallback for unsupported layout algorithms.
  }

  const points = (doc.points || []).filter((p) => p.type === 'node' || p.type === 'asst')
  if (!points.length) return null
  const gap = 12
  const pad = 12
  const cardW = Math.max(40, (safeW - pad * 2 - gap * (points.length - 1)) / points.length)
  const cardH = Math.max(32, safeH - pad * 2)
  const nodes = points
    .map((point, index) => {
      const x = pad + index * (cardW + gap)
      const fill = CHART_PALETTE[index % CHART_PALETTE.length]
      const label = extractTextDocumentPlainText(point.textDocument) || point.modelId || ''
      return `<g transform="translate(${x} ${pad})"><rect width="${cardW}" height="${cardH}" rx="8" fill="${fill}" stroke="#e2e8f0" stroke-width="1.5"/>${renderCenteredLabel(label, cardW, cardH)}</g>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${safeW} ${safeH}" width="${safeW}" height="${safeH}">${nodes}</svg>`
}

function channelValues(channel) {
  if (!channel?.cache) return null
  const values = Array(channel.cache.count).fill(null)
  for (const p of channel.cache.points || []) values[p.index] = p.value
  return values
}

function channelLabel(channel) {
  if (!channel) return ''
  return channel.kind === 'text'
    ? String(channel.value ?? '')
    : String(channel.cache?.points?.[0]?.value ?? '')
}

function extractChartCompat(element, doc) {
  const plots = Array.isArray(doc?.plots) ? doc.plots : []
  if (!plots.length) return null
  const primaryPlot = plots[0]
  const chartType = FAMILY_TO_CHART_TYPE[primaryPlot.family]
  if (!chartType) return null

  let labels = []
  const datasets = []
  let seriesIndex = 0
  for (const plot of plots) {
    const isScatter = plot.family === 'scatterChart'
    for (const series of plot.series || []) {
      const vals = channelValues(series.data?.[isScatter ? 'yVal' : 'val'])
      if (!vals?.length) continue
      const cats = channelValues(series.data?.cat)
      if (cats?.length && !labels.length) labels = cats.map((v) => String(v ?? ''))
      const xVals = isScatter ? channelValues(series.data?.xVal) : null
      const color = paintHex(series.paint?.fill, CHART_PALETTE[seriesIndex % CHART_PALETTE.length])
      datasets.push({
        label: channelLabel(series.data?.tx) || `Series ${seriesIndex + 1}`,
        data: vals.map((v) => (v == null ? 0 : Number(v) || 0)),
        ...(xVals ? { xValues: xVals.map((v) => Number(v) || 0) } : {}),
        color: color === 'none' ? CHART_PALETTE[seriesIndex % CHART_PALETTE.length] : color,
      })
      seriesIndex++
    }
  }
  if (!datasets.length) return null
  if (!labels.length) labels = datasets[0].data.map((_, i) => String(i + 1))

  return {
    ...element,
    chartType,
    chartData: { labels, datasets },
    areaFill: primaryPlot.family === 'areaChart' || primaryPlot.family === 'area3DChart',
    stacked: primaryPlot.options?.grouping === 'stacked',
    showLegend: Boolean(doc.legend),
    legendPosition: LEGEND_POS_TO_NAME[doc.legend?.legendPos] || 'top',
    chartTitle: channelLabel(doc.title) || undefined,
  }
}

export function resolveSemanticChartExport(element, width, height, options = {}) {
  const doc = element?.chartDocument
  if (!doc || element?.type !== 'chart' || element.chartType || element.chartData) return null
  const safeW = Math.max(1, Math.round(Number(width) || 1))
  const safeH = Math.max(1, Math.round(Number(height) || 1))

  let projected = null
  try {
    projected = projectChartRender(doc, {
      width: safeW,
      height: safeH,
      fontRuntime: options.fontRuntime,
      theme: element.pptxTextContext?.theme,
    })
  } catch {
    projected = null
  }

  if (projected?.supported && projected.svg) {
    return { kind: 'svg', svg: setSvgExplicitSize(projected.svg, safeW, safeH) }
  }
  const compat = extractChartCompat(element, doc)
  if (projected?.supported && projected.config) {
    return { kind: 'config', config: projected.config, compat }
  }
  return compat ? { kind: 'compat', compat } : null
}
