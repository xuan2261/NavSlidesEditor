import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import chartRender from 'revealjs-shared/src/pptx-chart-render.js'
import { ChartRenderer } from './chart-element-renderer'

describe('chart element renderer', () => {
  it('uses local vendor runtime and escapes script-breakout data', () => {
    const { container } = render(
      <ChartRenderer
        element={{
          chartType: 'bar',
          chartData: {
            labels: ['</script><script>evil()</script>'],
            datasets: [{ label: '</script><img onerror="evil()">', data: [1], color: '#6366f1' }],
          },
        }}
      />
    )

    const srcDoc = container.querySelector('iframe').getAttribute('srcdoc')
    expect(srcDoc).not.toContain('</script><script>evil()')
    expect(srcDoc).not.toContain('</script><img')
  })

  it('passes explicit element width and height through to NativeChartRenderer', () => {
    const spy = vi
      .spyOn(chartRender, 'projectChartRender')
      .mockReturnValue({ supported: true, svg: '<svg data-testid="chart-svg"></svg>' })
    try {
      render(
        <ChartRenderer
          element={{
            width: 520,
            height: 310,
            chartDocument: { schemaVersion: 1, componentId: 'chart-1' },
          }}
        />
      )
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ componentId: 'chart-1' }),
        expect.objectContaining({ width: 520, height: 310 })
      )
    } finally {
      spy.mockRestore()
    }
  })

  it('allowlists chartType, serializes via JSON, and sets a restrictive CSP meta tag', () => {
    const { container } = render(
      <ChartRenderer
        element={{
          chartType: "bar',data:{}});alert(1);//</script><script>evil()</script>",
          chartData: { labels: ['A'], datasets: [{ label: 'S1', data: [1] }] },
        }}
      />
    )

    const srcDoc = container.querySelector('iframe').getAttribute('srcdoc')
    expect(srcDoc).toContain('type:"bar"')
    expect(srcDoc).not.toContain('alert(1)')
    expect(srcDoc).not.toContain('evil()')
    expect(srcDoc).toContain('http-equiv="Content-Security-Policy"')
    expect(srcDoc).toContain("default-src 'none'")
    expect(srcDoc).toContain("connect-src 'none'")
  })

  it('renders waterfall, horizontal, and 100% stacked bar chart configurations', () => {
    const wf = render(
      <ChartRenderer
        element={{
          chartType: 'bar',
          waterfall: true,
          chartData: {
            labels: ['Start', 'Add', 'Net Total'],
            datasets: [{ label: 'Cash', data: [100, 40, 140] }],
          },
        }}
      />
    )
    const wfSrc = wf.container.querySelector('iframe').getAttribute('srcdoc')
    expect(wfSrc).toContain('type:"bar"')
    expect(wfSrc).toContain('[[0,100],[100,140],[0,140]]')

    const horiz = render(
      <ChartRenderer
        element={{
          chartType: 'bar',
          horizontal: true,
          stacked100: true,
          axisTitles: { category: 'Team', value: 'Share' },
          chartData: {
            labels: ['A'],
            datasets: [
              { label: 'Yes', data: [25] },
              { label: 'No', data: [75] },
            ],
          },
        }}
      />
    )
    const horizSrc = horiz.container.querySelector('iframe').getAttribute('srcdoc')
    expect(horizSrc).toContain('"indexAxis":"y"')
    expect(horizSrc).toContain('"max":100')
    expect(horizSrc).toContain('"stacked":true')
    expect(horizSrc).toContain('"data":[25]')
    expect(horizSrc).toContain('"data":[75]')
  })
})
