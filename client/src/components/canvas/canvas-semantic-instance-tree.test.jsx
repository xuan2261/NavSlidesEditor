import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import semantic from 'revealjs-shared/src/pptx-semantic-presentation.js'
import renderTree from 'revealjs-shared/src/pptx-semantic-render-tree.js'
import { geometryGroupFillFixture } from '../../../../tests/pptx-semantic/geometry-group-fill-fixture.js'
import CanvasSemanticInstanceTree from './canvas-semantic-instance-tree'
import { EMU_TO_CSS } from '../../utils/pptx-semantic-geometry-bridge'

describe('CanvasSemanticInstanceTree', () => {
  it('uses immutableSemanticRenderTree, React.memo, and passes live renderDoc into semanticElement during preview', () => {
    expect(CanvasSemanticInstanceTree.$$typeof).toBe(Symbol.for('react.memo'))
    const deck = semantic.normalizeSemanticPresentation({
      ...geometryGroupFillFixture(),
      id: 'deck',
    })
    const slide = deck.slides[0]
    const treeSpy = vi.spyOn(renderTree, 'immutableSemanticRenderTree')
    const rendered = new Map()
    const renderElement = (el) => {
      rendered.set(el.id, el)
      return <div key={el.id} data-rendered={el.id} />
    }

    try {
      // Shift leaf i1 inside group g1 by +952500 EMU (+100 CSS px) during drag preview.
      const shiftEmu = Math.round(100 / EMU_TO_CSS)
      const originalTransform = deck.pptxSemantic.instances.i1.localTransform
      const preview = {
        i1: {
          semanticLocalTransform: [
            originalTransform[0],
            originalTransform[1],
            originalTransform[2],
            originalTransform[3],
            originalTransform[4] + shiftEmu,
            originalTransform[5],
          ],
        },
      }
      const { rerender } = render(
        <CanvasSemanticInstanceTree
          document={deck.pptxSemantic}
          slide={slide}
          preview={{}}
          renderElement={renderElement}
        />
      )
      const baselineX = rendered.get('g1').x

      rerender(
        <CanvasSemanticInstanceTree
          document={deck.pptxSemantic}
          slide={slide}
          preview={preview}
          renderElement={renderElement}
        />
      )

      expect(treeSpy).toHaveBeenCalledTimes(2)
      // Group g1 bounding box must reflect the shifted preview child from renderDoc, not stale document.
      const groupEl = rendered.get('g1')
      expect(groupEl).toBeTruthy()
      expect(groupEl.x - baselineX).toBeCloseTo(100, 0)
    } finally {
      treeSpy.mockRestore()
    }
  })
})
