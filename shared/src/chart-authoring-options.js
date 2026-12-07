function axisOptions(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text ? { title: { display: true, text } } : {}
}

function resolveChartAuthoringOptions(element = {}) {
  const text = typeof element.chartTitle === 'string' ? element.chartTitle.trim() : ''
  const position = ['top', 'right', 'bottom', 'left'].includes(element.legendPosition)
    ? element.legendPosition
    : 'right'
  const waterfall = Boolean(element.waterfall || element.chartType === 'waterfall')
  const horizontal = element.horizontal === true
  const stacked100 = !waterfall && element.stacked100 === true
  const stacked = !waterfall && (element.stacked === true || stacked100)
  const valueAxis = axisOptions(element.axisTitles?.value)
  if (stacked100) valueAxis.max = 100
  return {
    title: { display: Boolean(text), text, font: { size: 16, weight: 'normal' } },
    legend:
      element.legendPosition === 'topRight' ? { position: 'top', align: 'end' } : { position },
    categoryAxis: axisOptions(element.axisTitles?.category),
    valueAxis,
    waterfall,
    horizontal,
    stacked100,
    stacked,
    ...(horizontal ? { indexAxis: 'y' } : {}),
  }
}

module.exports = { resolveChartAuthoringOptions }
