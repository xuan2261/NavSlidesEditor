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
})
