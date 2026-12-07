const CHART_PALETTE = ['#6366f1', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6']
const WATERFALL_COLORS = { increase: '#22c55e', decrease: '#ef4444', total: '#6366f1' }

function parseCsvLine(line) {
  const cells = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i += 1
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      cells.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  cells.push(cur.trim())
  return cells
}

function parsePipeLine(line) {
  const raw = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return raw.split('|').map((cell) => cell.trim())
}

function isMarkdownSeparator(line) {
  if (!line.includes('|')) return false
  const cells = parsePipeLine(line)
  return (
    cells.length >= 2 &&
    cells.every((c) => /^:?-{1,}:?$/.test(c)) &&
    cells.some((c) => /-{2,}|:/.test(c))
  )
}

function parseNumericCell(cell) {
  let text = String(cell ?? '').trim()
  if (!text) return 0
  const negative = /^\(.+\)$/.test(text)
  if (negative) text = text.slice(1, -1).trim()
  text = text.replace(/[$,%\s]/g, '')
  const num = text ? Number(text) : NaN
  if (!Number.isFinite(num)) return 0
  return negative ? -Math.abs(num) : num
}

function parseDelimitedChartTable(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return { labels: [], datasets: [] }
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0)
  if (!lines.length) return { labels: [], datasets: [] }

  const hasTabs = lines.some((line) => line.includes('\t'))
  const isPipe =
    !hasTabs &&
    (lines.some(isMarkdownSeparator) || lines.every((line) => line.trim().startsWith('|')))
  const rows = lines
    .filter((line) => !(isPipe && isMarkdownSeparator(line)))
    .map((line) => {
      if (hasTabs) {
        return line.split('\t').map((cell) => {
          const t = cell.trim()
          return t.length >= 2 && t.startsWith('"') && t.endsWith('"')
            ? t.slice(1, -1).replace(/""/g, '"').trim()
            : t
        })
      }
      return isPipe ? parsePipeLine(line) : parseCsvLine(line)
    })

  if (!rows.length || rows[0].length < 2) return { labels: [], datasets: [] }
  const seriesNames = rows[0].slice(1).map((name, idx) => name || `Series ${idx + 1}`)
  const dataRows = rows.slice(1)
  return {
    labels: dataRows.map((row) => String(row[0] ?? '').trim()),
    datasets: seriesNames.map((label, idx) => ({
      label,
      data: dataRows.map((row) => parseNumericCell(row[idx + 1])),
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    })),
  }
}

function resolveTotalIndices(labels, length, options) {
  if (options.totalIndices != null) {
    return new Set(Array.from(options.totalIndices, Number).filter(Number.isInteger))
  }
  const set = new Set()
  if (length > 0 && options.lastIsTotal !== false) {
    const lastLabel = String(labels[length - 1] ?? '')
    if (options.lastIsTotal === true || /total|net|sum/i.test(lastLabel)) set.add(length - 1)
  }
  return set
}

function transformWaterfallDatasets(labels, datasets, options = {}) {
  const safeLabels = Array.isArray(labels) ? labels.map((l) => String(l ?? '')) : []
  const first = Array.isArray(datasets) && datasets[0] ? datasets[0] : {}
  const rawData = Array.isArray(first.data) ? first.data : []
  const totalSet = resolveTotalIndices(safeLabels, rawData.length, options)
  let running = 0
  const data = []
  const colors = []
  for (let i = 0; i < rawData.length; i += 1) {
    const raw = rawData[i]
    const val = Number.isFinite(Number(raw)) ? Number(raw) : 0
    if (i === 0) {
      running = val
      data.push([0, val])
      colors.push(WATERFALL_COLORS.total)
    } else if (totalSet.has(i)) {
      const end =
        raw !== null && raw !== undefined && raw !== '' && (val !== 0 || running === 0)
          ? val
          : running
      running = end
      data.push([0, end])
      colors.push(WATERFALL_COLORS.total)
    } else {
      const start = running
      running = start + val
      data.push([start, running])
      colors.push(val >= 0 ? WATERFALL_COLORS.increase : WATERFALL_COLORS.decrease)
    }
  }
  return {
    labels: safeLabels,
    datasets: [
      {
        label: first.label || 'Waterfall',
        data,
        colors,
        color: first.color || WATERFALL_COLORS.total,
      },
    ],
  }
}

function normalizeStacked100Datasets(datasets) {
  if (!Array.isArray(datasets) || !datasets.length) return []
  const maxLen = datasets.reduce(
    (max, ds) => Math.max(max, Array.isArray(ds?.data) ? ds.data.length : 0),
    0
  )
  const columns = Array.from({ length: datasets.length }, () => new Array(maxLen).fill(0))
  for (let i = 0; i < maxLen; i += 1) {
    const mags = datasets.map((ds) => Math.abs(Number(ds?.data?.[i]) || 0))
    const total = mags.reduce((sum, v) => sum + v, 0)
    if (total === 0) continue
    const exactTenths = mags.map((v) => (v * 1000) / total)
    const tenths = exactTenths.map((v) => Math.floor(v))
    let rem = 1000 - tenths.reduce((sum, v) => sum + v, 0)
    const order = mags
      .map((v, idx) => ({ idx, active: v > 0, frac: exactTenths[idx] - tenths[idx] }))
      .filter((x) => x.active)
      .sort((a, b) => b.frac - a.frac)
    for (let k = 0; k < order.length && rem > 0; k += 1) {
      tenths[order[k].idx] += 1
      rem -= 1
    }
    for (let d = 0; d < datasets.length; d += 1) columns[d][i] = tenths[d] / 10
  }
  return datasets.map((ds, d) => ({ ...ds, data: columns[d] }))
}

module.exports = {
  CHART_PALETTE,
  WATERFALL_COLORS,
  parseDelimitedChartTable,
  transformWaterfallDatasets,
  normalizeStacked100Datasets,
}
