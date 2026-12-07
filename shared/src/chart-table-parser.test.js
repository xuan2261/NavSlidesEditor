import { describe, expect, it } from 'vitest'
import parser from './chart-table-parser.js'

const {
  CHART_PALETTE,
  WATERFALL_COLORS,
  parseDelimitedChartTable,
  transformWaterfallDatasets,
  normalizeStacked100Datasets,
} = parser

describe('parseDelimitedChartTable', () => {
  it('parses CSV with quoted values, currency, percentages, and non-numeric fallbacks', () => {
    const csv = [
      '"Quarter, Year",Revenue,Growth,Notes',
      '"Q1, 2026","$1,250.50",18.5%,N/A',
      'Q2,($200),bad,--',
      'Q3,$900,12%,42',
    ].join('\n')

    const parsed = parseDelimitedChartTable(csv)
    expect(parsed.labels).toEqual(['Q1, 2026', 'Q2', 'Q3'])
    expect(parsed.datasets).toEqual([
      { label: 'Revenue', data: [1250.5, -200, 900], color: CHART_PALETTE[0] },
      { label: 'Growth', data: [18.5, 0, 12], color: CHART_PALETTE[1] },
      { label: 'Notes', data: [0, 0, 42], color: CHART_PALETTE[2] },
    ])
  })

  it('parses Excel/Sheets TSV with CRLF endings and cycles palette across >6 series', () => {
    const tsv = 'Cat\tS1\tS2\tS3\tS4\tS5\tS6\tS7\r\nRow A\t1\t2\t3\t4\t5\t6\t7'
    const parsed = parseDelimitedChartTable(tsv)
    expect(parsed.labels).toEqual(['Row A'])
    expect(parsed.datasets).toHaveLength(7)
    expect(parsed.datasets[6]).toEqual({ label: 'S7', data: [7], color: CHART_PALETTE[0] })
  })

  it('parses Markdown pipe tables and skips alignment separator rows', () => {
    const md = [
      '| Quarter | Sales | Cost |',
      '| :--- | ---: | :---: |',
      '| Q1 | $1,000 | $400 |',
      '| Q2 | $1,500 | $550 |',
    ].join('\n')

    const parsed = parseDelimitedChartTable(md)
    expect(parsed.labels).toEqual(['Q1', 'Q2'])
    expect(parsed.datasets[0]).toEqual({
      label: 'Sales',
      data: [1000, 1500],
      color: CHART_PALETTE[0],
    })
    expect(parsed.datasets[1]).toEqual({ label: 'Cost', data: [400, 550], color: CHART_PALETTE[1] })
  })

  it('returns empty structure for invalid or single-column input', () => {
    expect(parseDelimitedChartTable('')).toEqual({ labels: [], datasets: [] })
    expect(parseDelimitedChartTable(null)).toEqual({ labels: [], datasets: [] })
    expect(parseDelimitedChartTable('OnlyHeader\nRow1')).toEqual({ labels: [], datasets: [] })
  })
})

describe('transformWaterfallDatasets', () => {
  it('builds floating [start, end] ranges and colors with auto total detection', () => {
    const res = transformWaterfallDatasets(
      ['Start', 'Expansion', 'Churn', 'Net Total'],
      [{ label: 'ARR', data: [100, 40, -25, 115] }]
    )
    expect(res.labels).toEqual(['Start', 'Expansion', 'Churn', 'Net Total'])
    expect(res.datasets).toEqual([
      {
        label: 'ARR',
        data: [
          [0, 100],
          [100, 140],
          [140, 115],
          [0, 115],
        ],
        colors: [
          WATERFALL_COLORS.total,
          WATERFALL_COLORS.increase,
          WATERFALL_COLORS.decrease,
          WATERFALL_COLORS.total,
        ],
        color: WATERFALL_COLORS.total,
      },
    ])
  })

  it('supports explicit totalIndices, lastIsTotal flags, and running fallback', () => {
    const noTotal = transformWaterfallDatasets(['A', 'B', 'C'], [{ data: [100, 40, -25] }])
    expect(noTotal.datasets[0].data[2]).toEqual([140, 115])
    expect(noTotal.datasets[0].colors[2]).toBe(WATERFALL_COLORS.decrease)

    const forcedLast = transformWaterfallDatasets(['A', 'B', 'C'], [{ data: [100, 40, 0] }], {
      lastIsTotal: true,
    })
    expect(forcedLast.datasets[0].data[2]).toEqual([0, 140])
    expect(forcedLast.datasets[0].colors[2]).toBe(WATERFALL_COLORS.total)

    const subtotals = transformWaterfallDatasets(
      ['Start', 'Add', 'Subtotal', 'Sub', 'Final'],
      [{ data: [50, 20, 70, -10, 60] }],
      { totalIndices: [2, 4] }
    )
    expect(subtotals.datasets[0].data).toEqual([
      [0, 50],
      [50, 70],
      [0, 70],
      [70, 60],
      [0, 60],
    ])
    expect(subtotals.datasets[0].colors).toEqual([
      WATERFALL_COLORS.total,
      WATERFALL_COLORS.increase,
      WATERFALL_COLORS.total,
      WATERFALL_COLORS.decrease,
      WATERFALL_COLORS.total,
    ])
  })
})

describe('normalizeStacked100Datasets', () => {
  it('normalizes columns to 1-decimal percentages summing strictly to 100 or 0', () => {
    const input = [
      { label: 'A', data: [30, 10, 0, -2], color: '#6366f1' },
      { label: 'B', data: [70, 10, 0, 2], color: '#22c55e' },
      { label: 'C', data: [0, 10, 0, 2], color: '#f59e0b' },
    ]
    const out = normalizeStacked100Datasets(input)

    expect(out[0].label).toBe('A')
    expect(out[0].color).toBe('#6366f1')
    expect([out[0].data[0], out[1].data[0], out[2].data[0]]).toEqual([30, 70, 0])
    expect([out[0].data[2], out[1].data[2], out[2].data[2]]).toEqual([0, 0, 0])

    for (const col of [0, 1, 3]) {
      const sum = Math.round((out[0].data[col] + out[1].data[col] + out[2].data[col]) * 10) / 10
      expect(sum).toBe(100)
    }
    expect(input[0].data).toEqual([30, 10, 0, -2])
  })
})
