import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NeuralNetEditorModal from './neural-net-editor-modal'
import { fromTemplate } from './neural-net-runtime-bridge'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('NeuralNetEditorModal core authoring workflow', () => {
  it('renders dialog, live SVG, status, templates without confirm, 4 views, PyTorch tab, and Insert', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const onSave = vi.fn()
    const onClose = vi.fn()

    render(
      <NeuralNetEditorModal
        isNew
        initial={fromTemplate('lenet', true)}
        slideBg="#0d1117"
        onSave={onSave}
        onClose={onClose}
      />
    )

    const dialog = screen.getByRole('dialog', { name: 'Neural network' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.querySelector('.pxnn-canvas svg')).toBeTruthy()
    expect(within(dialog).getByRole('status').textContent).toBe(
      '61,706 parameters · 5 layers with weights'
    )
    expect(within(dialog).getByRole('button', { name: 'Insert' })).toBeTruthy()

    const tplSelect = within(dialog).getByLabelText('Start from a template')
    fireEvent.change(tplSelect, { target: { value: 'transformer' } })
    expect(within(dialog).getByRole('status').textContent).toBe(
      '93,322,496 parameters · 13 layers with weights'
    )
    fireEvent.change(tplSelect, { target: { value: 'mlp' } })
    expect(within(dialog).getByRole('status').textContent).toBe(
      '109,386 parameters · 3 layers with weights'
    )
    expect(confirmSpy).not.toHaveBeenCalled()

    const viewGroup = within(dialog).getByRole('group', { name: 'View' })
    for (const label of ['Blocks', 'Tensors', 'Neurons', 'Table']) {
      const btn = within(viewGroup).getByRole('button', { name: label })
      fireEvent.click(btn)
      expect(btn.getAttribute('aria-pressed')).toBe('true')
    }

    fireEvent.change(tplSelect, { target: { value: 'lenet' } })
    fireEvent.click(within(viewGroup).getByRole('button', { name: 'Neurons' }))
    expect(dialog.querySelector('.pxnn-canvas svg')?.textContent).toContain(
      'The neuron view draws fully connected networks'
    )

    const specBox = within(dialog).getByLabelText('The network, one layer a line')
    fireEvent.change(specBox, { target: { value: 'input 8\nlinear 4\nrelu\nlinear 2' } })
    await waitFor(() => {
      expect(within(dialog).getByRole('status').textContent).toBe(
        '46 parameters · 2 layers with weights'
      )
    })

    const cardTab = within(dialog).getByRole('tab', { name: 'Card' })
    cardTab.focus()
    fireEvent.keyDown(cardTab, { key: 'End' })
    const pytorchTab = within(dialog).getByRole('tab', { name: 'PyTorch' })
    expect(pytorchTab.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(pytorchTab)

    const pre = dialog.querySelector('pre')
    expect(pre?.textContent).toContain('nn.Module')
    expect(pre?.textContent).toContain('def forward(')
    expect(within(dialog).getByRole('button', { name: 'Copy code' }).disabled).toBe(false)

    fireEvent.keyDown(pytorchTab, { key: 'Home' })
    expect(cardTab.getAttribute('aria-selected')).toBe('true')

    fireEvent.change(specBox, { target: { value: 'input 6\nlinear 3' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Insert' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0].spec).toBe('input 6\nlinear 3')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('uses Save primary action when editing an existing diagram and supports Undo/Redo', () => {
    const onSave = vi.fn()
    render(
      <NeuralNetEditorModal
        isNew={false}
        initial={fromTemplate('mlp', false)}
        aspect={2.5}
        slideBg="#f2f4f3"
        onSave={onSave}
        onClose={vi.fn()}
      />
    )
    const dialog = screen.getByRole('dialog', { name: 'Neural network' })
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeTruthy()

    const tplSelect = within(dialog).getByLabelText('Start from a template')
    fireEvent.change(tplSelect, { target: { value: 'lenet' } })
    expect(within(dialog).getByRole('status').textContent).toContain('61,706')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }))
    expect(within(dialog).getByRole('status').textContent).toContain('109,386')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Redo' }))
    expect(within(dialog).getByRole('status').textContent).toContain('61,706')
  })
})
