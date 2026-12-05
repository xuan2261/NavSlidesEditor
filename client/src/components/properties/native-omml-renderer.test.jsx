import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ommlRuntime from 'revealjs-shared/src/pptx-omml-runtime.js'
import NativeOmmlRenderer from './native-omml-renderer'

describe('NativeOmmlRenderer', () => {
  it('memoizes createOmmlRuntime across rerenders when runtime and style props are unchanged', () => {
    const createSpy = vi.spyOn(ommlRuntime, 'createOmmlRuntime').mockReturnValue({
      render: () => ({ svg: '<svg data-omml="ok"></svg>', layout: { ascent: 10, descent: 2 } }),
    })
    const fontRuntime = { getFontAsset: vi.fn() }
    const theme = { colors: {} }
    const mathFrame = { width: 200 }
    const textDefaults = { fontSize: 16 }
    try {
      const { rerender, container } = render(
        <NativeOmmlRenderer
          document={{ id: 'eq-1' }}
          runtime={fontRuntime}
          mathFrame={mathFrame}
          textDefaults={textDefaults}
          theme={theme}
        />
      )
      expect(container.querySelector('[data-omml="ok"]')).toBeTruthy()
      expect(createSpy).toHaveBeenCalledTimes(1)

      rerender(
        <NativeOmmlRenderer
          document={{ id: 'eq-2' }}
          runtime={fontRuntime}
          mathFrame={mathFrame}
          textDefaults={textDefaults}
          theme={theme}
        />
      )
      expect(createSpy).toHaveBeenCalledTimes(1)
    } finally {
      createSpy.mockRestore()
    }
  })
})
