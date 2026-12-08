import { describe, expect, it, vi } from 'vitest'
import {
  buildEditNeuralNetEditorState,
  buildNeuralNetElementPatch,
  buildNewNeuralNetEditorState,
  commitNeuralNetEditorState,
  resolveSlideBackdrop,
} from './neural-net-element-helper'
import { fromTemplate, totalSlideSteps } from './neural-net-runtime-bridge'

describe('neural-net-element-helper', () => {
  it('resolves slide backdrop for default dark, Datum light, Latent dark, and gradient/fx', () => {
    expect(resolveSlideBackdrop({}, {})).toEqual({ background: '#1e1e2e', isDark: true })
    expect(resolveSlideBackdrop({}, { designTokens: { colors: { bg: '#f2f4f3' } } })).toEqual({
      background: '#f2f4f3',
      isDark: false,
    })
    expect(resolveSlideBackdrop({}, { designTokens: { colors: { bg: '#0d1117' } } })).toEqual({
      background: '#0d1117',
      isDark: true,
    })
    expect(
      resolveSlideBackdrop(
        { background: { type: 'gradient', gradient: 'linear-gradient(#fff, #eee)' } },
        {}
      ).isDark
    ).toBe(true)
    expect(
      resolveSlideBackdrop({ background: { type: 'fx', fx: { fallbackColor: '#111111' } } }, {})
        .isDark
    ).toBe(true)
  })

  it('builds new vs edit modal state with slide backdrop and existing box aspect', () => {
    const newState = buildNewNeuralNetEditorState(
      {},
      { designTokens: { colors: { bg: '#f2f4f3' } } }
    )
    expect(newState.embedKind).toBe('neural-net')
    expect(newState.elementId).toBeNull()
    expect(newState.aspect).toBeUndefined()
    expect(newState.neuralNetConfig.theme).toBe('light')

    const editState = buildEditNeuralNetEditorState(
      { id: 'nn-1', width: 900, height: 170, neuralNetConfig: fromTemplate('mlp', true) },
      {},
      {}
    )
    expect(editState.elementId).toBe('nn-1')
    expect(editState.aspect).toBe(5.29)
    expect(editState.neuralNetConfig.view).toBe('neurons')
  })

  it('fits new patch centered on 960x540 and preserves existing width/height on edit', () => {
    const model = { ...fromTemplate('lenet', true), steps: [{ build: true }], stepStart: 2 }
    const created = buildNeuralNetElementPatch(model, { isNew: true })
    expect(created.embedKind).toBe('neural-net')
    expect(created.width).toBeGreaterThanOrEqual(120)
    expect(created.width).toBeLessThanOrEqual(Math.round(960 * 0.9))
    expect(created.height).toBeLessThanOrEqual(Math.round(540 * 0.82))
    expect(created.x).toBe(Math.round((960 - created.width) / 2))
    expect(created.y).toBe(Math.round((540 - created.height) / 2))
    expect(created.steps).toBe(totalSlideSteps(model))
    expect(created.stepStart).toBe(2)
    expect(created.htmlDependencies).toEqual({
      network: false,
      offlineCapable: true,
      resources: [],
      dynamicResources: [],
    })
    expect(created.content).toContain('pxnn')

    const edited = buildNeuralNetElementPatch(model, {
      isNew: false,
      existingElement: { id: 'nn-1', x: 30, y: 40, width: 900, height: 170 },
    })
    expect(edited.width).toBe(900)
    expect(edited.height).toBe(170)
    expect(edited.x).toBeUndefined()
    expect(edited.y).toBeUndefined()
  })

  it('commits create vs update cleanly and respects locked slides', () => {
    const addElement = vi.fn((type, patch) => ({ id: 'new-nn', type, ...patch }))
    const updateElement = vi.fn()
    const cfg = fromTemplate('mlp', true)

    const added = commitNeuralNetEditorState(
      { embedKind: 'neural-net', elementId: null, neuralNetConfig: cfg },
      { getActiveSlide: () => ({ id: 's1', elements: [] }), addElement, updateElement }
    )
    expect(addElement).toHaveBeenCalledTimes(1)
    expect(added.embedKind).toBe('neural-net')

    const existing = { id: 'nn-2', type: 'html', width: 900, height: 170 }
    commitNeuralNetEditorState(
      { embedKind: 'neural-net', elementId: 'nn-2', neuralNetConfig: cfg },
      { getActiveSlide: () => ({ id: 's1', elements: [existing] }), addElement, updateElement }
    )
    expect(updateElement).toHaveBeenCalledWith(
      'nn-2',
      expect.objectContaining({ embedKind: 'neural-net', width: 900, height: 170 })
    )
  })
})
