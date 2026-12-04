import { describe, expect, it } from 'vitest'
import { parseOoxmlChart, detectOoxmlChartType } from './ooxml-chart-parser.js'

const BAR_CHART_XML = `<?xml version="1.0"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart>
    <c:title><c:tx><c:rich><a:p><a:r><a:t>Bar chart</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea>
      <c:barChart>
        <c:barDir val="col"/>
        <c:ser>
          <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Revenue</c:v></c:pt></c:strCache></c:strRef></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="C0504D"/></a:solidFill></c:spPr>
          <c:cat><c:strRef><c:strCache>
            <c:pt idx="0"><c:v>Q1</c:v></c:pt>
            <c:pt idx="1"><c:v>Q2</c:v></c:pt>
          </c:strCache></c:strRef></c:cat>
          <c:val><c:numRef><c:numCache>
            <c:pt idx="0"><c:v>12</c:v></c:pt>
            <c:pt idx="1"><c:v>18</c:v></c:pt>
          </c:numCache></c:numRef></c:val>
        </c:ser>
        <c:ser>
          <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Services</c:v></c:pt></c:strCache></c:strRef></c:tx>
          <c:val><c:numRef><c:numCache>
            <c:pt idx="0"><c:v>5</c:v></c:pt>
            <c:pt idx="1"><c:v>9</c:v></c:pt>
          </c:numCache></c:numRef></c:val>
        </c:ser>
      </c:barChart>
    </c:plotArea>
  </c:chart>
</c:chartSpace>`

const PIE_CHART_XML = `<?xml version="1.0"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart">
  <c:chart><c:plotArea><c:pieChart>
    <c:ser>
      <c:cat><c:strRef><c:strCache>
        <c:pt idx="0"><c:v>A</c:v></c:pt><c:pt idx="1"><c:v>B</c:v></c:pt>
      </c:strCache></c:strRef></c:cat>
      <c:val><c:numRef><c:numCache>
        <c:pt idx="0"><c:v>40</c:v></c:pt><c:pt idx="1"><c:v>60</c:v></c:pt>
      </c:numCache></c:numRef></c:val>
    </c:ser>
  </c:pieChart></c:plotArea></c:chart>
</c:chartSpace>`

describe('ooxml-chart-parser (T5.1)', () => {
  it('T5.1 parse bar chart XML → ≥1 series with numeric values', () => {
    expect(detectOoxmlChartType(BAR_CHART_XML)).toBe('barChart')
    const parsed = parseOoxmlChart(BAR_CHART_XML)
    expect(parsed).toBeTruthy()
    expect(parsed.navType).toBe('bar')
    expect(parsed.chartData.datasets.length).toBeGreaterThanOrEqual(1)
    expect(parsed.chartData.datasets[0].data).toEqual([12, 18])
    expect(parsed.chartData.labels).toEqual(['Q1', 'Q2'])
    expect(parsed.chartData.datasets[0].label).toBe('Revenue')
    expect(parsed.chartData.datasets[1].label).toBe('Services')
    expect(parsed.title).toBe('Bar chart')
  })

  it('parses pie chart categories and values', () => {
    const parsed = parseOoxmlChart(PIE_CHART_XML)
    expect(parsed.navType).toBeNull()
    expect(parsed.displayType).toBe('pie')
    expect(parsed.supportStatus).toBe('preserve-only')
    expect(parsed.chartData.labels).toEqual(['A', 'B'])
    expect(parsed.chartData.datasets[0].data).toEqual([40, 60])
  })

  it('preserves pie point colors, legend placement, and scatter x-values', () => {
    const pie = parseOoxmlChart(
      `<c:chartSpace><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>Mix</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:pieChart><c:ser><c:dPt><c:idx val="0"/><c:spPr><a:solidFill><a:srgbClr val="5DA5DA"/></a:solidFill></c:spPr></c:dPt><c:dPt><c:idx val="1"/><c:spPr><a:solidFill><a:srgbClr val="FAA43A"/></a:solidFill></c:spPr></c:dPt><c:cat><c:strCache><c:pt idx="0"><c:v>A</c:v></c:pt><c:pt idx="1"><c:v>B</c:v></c:pt></c:strCache></c:cat><c:val><c:numCache><c:pt idx="0"><c:v>40</c:v></c:pt><c:pt idx="1"><c:v>60</c:v></c:pt></c:numCache></c:val></c:ser></c:pieChart></c:plotArea><c:legend><c:legendPos val="r"/></c:legend></c:chart></c:chartSpace>`
    )
    expect(pie).toMatchObject({ title: 'Mix', legendPosition: 'right' })
    expect(pie.chartData.datasets[0].colors).toEqual(['#5DA5DA', '#FAA43A'])

    const scatter = parseOoxmlChart(
      `<c:chartSpace><c:chart><c:plotArea><c:scatterChart><c:ser><c:tx><c:v>Observed</c:v></c:tx><c:xVal><c:numCache><c:pt idx="0"><c:v>5</c:v></c:pt><c:pt idx="1"><c:v>20</c:v></c:pt></c:numCache></c:xVal><c:yVal><c:numCache><c:pt idx="0"><c:v>8</c:v></c:pt><c:pt idx="1"><c:v>23</c:v></c:pt></c:numCache></c:yVal></c:ser></c:scatterChart></c:plotArea></c:chart></c:chartSpace>`
    )
    expect(scatter.chartData.labels).toEqual([])
    expect(scatter.chartData.datasets[0]).toMatchObject({ data: [8, 23], xValues: [5, 20] })
  })

  it('returns empty structure for invalid input', () => {
    expect(parseOoxmlChart(null)).toBeNull()
    const empty = parseOoxmlChart('<c:chartSpace/>')
    expect(empty.empty).toBe(true)
  })

  it('preserves unsupported OOXML chart family instead of reclassifying it as a bar chart', () => {
    const waterfall = BAR_CHART_XML.replaceAll('barChart', 'waterfallChart')
    expect(detectOoxmlChartType(waterfall)).toBe('waterfallChart')
    expect(parseOoxmlChart(waterfall)).toMatchObject({
      ooxmlType: 'waterfallChart',
      displayType: 'bar',
      supportStatus: 'preserve-only',
    })
  })

  it('detects combo multi-plot OOXML and preserves it without coercion', () => {
    const combo = BAR_CHART_XML.replace(
      '</c:plotArea>',
      '<c:lineChart><c:ser><c:val><c:numLit><c:pt idx="0"><c:v>1</c:v></c:pt></c:numLit></c:val></c:ser></c:lineChart></c:plotArea>'
    )
    expect(detectOoxmlChartType(combo)).toBe('comboChart')
    expect(parseOoxmlChart(combo, { strict: true })).toMatchObject({
      ooxmlType: 'comboChart',
      navType: null,
      supportStatus: 'preserve-only',
    })
  })

  it('ignores out-of-range data point indices instead of allocating huge sparse arrays', () => {
    const hostile = `<c:chartSpace><c:chart><c:plotArea><c:pieChart><c:ser>
      <c:dPt><c:idx val="999999999"/><c:spPr><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></c:spPr></c:dPt>
      <c:dPt><c:idx val="10000"/><c:spPr><a:solidFill><a:srgbClr val="00FF00"/></a:solidFill></c:spPr></c:dPt>
      <c:dPt><c:idx val="0"/><c:spPr><a:solidFill><a:srgbClr val="112233"/></a:solidFill></c:spPr></c:dPt>
      <c:val><c:numCache><c:pt idx="0"><c:v>10</c:v></c:pt></c:numCache></c:val>
    </c:ser></c:pieChart></c:plotArea></c:chart></c:chartSpace>`
    const start = Date.now()
    const parsed = parseOoxmlChart(hostile)
    expect(Date.now() - start).toBeLessThan(1000)
    expect(parsed.chartData.datasets[0].colors).toEqual(['#112233'])
  })
})
