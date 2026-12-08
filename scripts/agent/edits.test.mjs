import { describe, expect, it } from 'vitest'
import { applyEdits, requireGeneration } from './edits.mjs'

const el1 = {
  id: 'e1',
  type: 'text',
  x: 40,
  y: 40,
  width: 500,
  height: 100,
  content: '<p>Original</p>',
}
const deck = () => ({
  slides: [
    {
      id: 's1',
      notes: 'Keep my notes',
      elements: [{ ...el1 }],
      children: [{ id: 'c1', elements: [] }],
    },
    { id: 's2', background: { type: 'color', color: '#123456' }, elements: [] },
  ],
})
const addEl = (slideId, element) => ({ op: 'add_element', slideId, element })
const updEl = (slideId, elementId, properties) => ({
  op: 'update_element',
  slideId,
  elementId,
  properties,
})
const nnEl = (id, extra = {}) => ({ id, type: 'html', embedKind: 'neural-net', ...extra })

describe('agent atomic deck edits', () => {
  it('moves within sibling positions while preserving slide content and unrelated metadata', () => {
    const original = deck()
    const result = applyEdits(original, [{ op: 'move_slide', slideId: 's1', to: 2 }])
    expect(result.map((s) => s.id)).toEqual(['s2', 's1'])
    expect(result[1].elements[0].content).toBe('<p>Original</p>')
    expect(result[1].notes).toBe('Keep my notes')
    expect(result[0].background).toEqual({ type: 'color', color: '#123456' })
    expect(original.slides.map((s) => s.id)).toEqual(['s1', 's2'])
  })

  it('targets a nested child by ID without changing its parent or adjacent slide', () => {
    const result = applyEdits(deck(), [
      addEl('c1', { id: 'e2', type: 'text', content: '<p>Child</p>' }),
      updEl('c1', 'e2', { x: 180 }),
    ])
    expect(result[0].children[0].elements[0]).toMatchObject({
      id: 'e2',
      type: 'text',
      x: 180,
      content: '<p>Child</p>',
    })
    expect(result[0].elements[0].id).toBe('e1')
    expect(result[1].background.color).toBe('#123456')
  })

  it('does not mutate input on failure, enforces IDs/moves/generation, and inserts vertical children', () => {
    const orig = deck()
    const failOps = [
      updEl('s1', 'e1', { content: 'No' }),
      { op: 'remove_slide', slideId: 'missing' },
    ]
    expect(() => applyEdits(orig, failOps)).toThrow('was not found')
    expect(orig.slides[0].elements[0].content).toBe('<p>Original</p>')

    expect(() =>
      applyEdits(deck(), [addEl('c1', { id: 'e1', type: 'image', src: '/x.png' })])
    ).toThrow('unique nonempty ID')
    expect(() => applyEdits(deck(), [updEl('s1', 'e1', { id: 'e2' })])).toThrow('cannot replace')
    expect(() => applyEdits(deck(), [{ op: 'move_slide', slideId: 's1', to: 3 }])).toThrow(
      'within the sibling'
    )
    expect(() => requireGeneration({ aggregateGeneration: 4 }, 3)).toThrow('generation changed')
    expect(() => requireGeneration({}, 1)).toThrow('not generation-backed')

    const childOp = {
      op: 'add_slide',
      parentSlideId: 's1',
      at: 1,
      slide: { id: 'c2', notes: 'V', elements: [] },
    }
    const ins = applyEdits(deck(), [childOp])
    expect(ins[0].children.map((s) => s.id)).toEqual(['c2', 'c1'])
    expect(ins[0].children[0].notes).toBe('V')
  })

  it('compiles offline neural-net embeds on add_element without leaking D3 CDN defaults', () => {
    const bare = applyEdits(deck(), [addEl('s2', nnEl('nn1'))])[1].elements[0]
    expect(bare).toMatchObject({
      id: 'nn1',
      type: 'html',
      embedKind: 'neural-net',
      steps: 0,
      stepStart: 1,
    })
    expect(bare.htmlDependencies.network).toBe(false)
    expect(bare.content).not.toContain('cdn.jsdelivr.net')
    expect(bare.content).toContain('NeuralNetRuntime')

    const cfg = {
      spec: 'input 4\nlinear 2',
      view: 'neurons',
      steps: [{ build: true }],
      stepStart: 2,
    }
    const custom = applyEdits(deck(), [
      addEl('s2', nnEl('nn2', { neuralNetConfig: cfg, width: 640, height: 320 })),
    ])[1].elements[0]
    expect(custom).toMatchObject({ id: 'nn2', width: 640, height: 320, stepStart: 2 })
    expect(custom.steps).toBeGreaterThan(0)
    expect(custom.neuralNetConfig.steps).toEqual([{ build: true }])
    expect(custom.content).toContain('pxnn-css')
  })

  it('regenerates neural-net content on partial config/resize updates and validates config', () => {
    const base = applyEdits(deck(), [
      addEl('s2', nnEl('nn1', { template: 'lenet', width: 640, height: 320 })),
    ])
    expect(base[1].elements[0].template).toBeUndefined()
    const origContent = base[1].elements[0].content

    const stepPatch = { neuralNetConfig: { view: 'blocks', steps: [{ build: true }] } }
    const stepped = applyEdits({ slides: base }, [updEl('s2', 'nn1', stepPatch)])
    const elS = stepped[1].elements[0]
    expect(elS.neuralNetConfig).toMatchObject({ view: 'blocks', steps: [{ build: true }] })
    expect(elS.neuralNetConfig.spec).toContain('conv')
    expect(elS.steps).toBeGreaterThan(0)
    expect(elS.content).not.toBe(origContent)

    const tbl = applyEdits({ slides: stepped }, [
      updEl('s2', 'nn1', { neuralNetConfig: { view: 'table' } }),
    ])
    expect([tbl[1].elements[0].neuralNetConfig.view, tbl[1].elements[0].steps]).toEqual([
      'table',
      0,
    ])

    const resized = applyEdits({ slides: tbl }, [updEl('s2', 'nn1', { width: 900, height: 180 })])
    expect(resized[1].elements[0].id).toBe('nn1')
    expect(resized[1].elements[0].content).toContain('initW=900;var initH=180;')

    expect(() => applyEdits(deck(), [addEl('s2', nnEl('b1', { neuralNetConfig: 'bad' }))])).toThrow(
      /plain object/i
    )
    expect(() => applyEdits(deck(), [addEl('s2', nnEl('b2', { neuralNetConfig: [] }))])).toThrow(
      /plain object/i
    )
  })
})
