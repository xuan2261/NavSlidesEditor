import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NeuralNetEditorModal from './neural-net-editor-modal'
import { BROKEN_STEP_TITLE, fromTemplate } from './neural-net-runtime-bridge'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const openModal = (initial, onClose = vi.fn()) => {
  render(<NeuralNetEditorModal isNew initial={initial} onSave={vi.fn()} onClose={onClose} />)
  return { dialog: screen.getByRole('dialog', { name: 'Neural network' }), onClose }
}

describe('NeuralNetEditorModal errors, steps, broken paths, and layered Escape', () => {
  it('reports invalid DSL problems, focuses clicked error lines, disables PyTorch copy, and handles empty spec', async () => {
    const { dialog } = openModal(fromTemplate('lenet', true))
    const specBox = within(dialog).getByLabelText('The network, one layer a line')
    fireEvent.change(specBox, { target: { value: 'nonsense_layer xyz\nlinear 0' } })
    await waitFor(() => expect(within(dialog).getByRole('status').textContent).toBe('2 problems'))

    fireEvent.click(within(dialog).getByRole('button', { name: /Line 1/i }))
    expect(document.activeElement).toBe(specBox)
    expect([specBox.selectionStart, specBox.selectionEnd]).toEqual([0, 'nonsense_layer xyz'.length])

    fireEvent.click(within(dialog).getByRole('tab', { name: 'PyTorch' }))
    expect(dialog.querySelector('pre')?.textContent).toContain(
      '# Fix the problems in the spec first:'
    )
    expect(within(dialog).getByRole('button', { name: 'Copy code' }).disabled).toBe(true)

    fireEvent.change(specBox, { target: { value: '' } })
    await waitFor(() =>
      expect(dialog.querySelector('.pxnn-canvas svg')?.textContent).toContain(
        'Write a layer a line'
      )
    )
  })

  it('supports zoom-to-step, broken-path warning after DSL edit, step preview, and 3-tier Escape', async () => {
    const { dialog, onClose } = openModal(fromTemplate('lenet', true))
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Steps' }))
    const zoomStepBtn = within(dialog).getByRole('button', { name: 'Zoom here as a step' })
    expect(zoomStepBtn.disabled).toBe(true)

    const layerNode = dialog.querySelector('.pxnn-canvas [data-key]')
    expect(layerNode).toBeTruthy()
    fireEvent.click(layerNode)
    expect(zoomStepBtn.disabled).toBe(false)

    // Tier 1 Escape: zoomed in -> zooms out without closing modal
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    expect(zoomStepBtn.disabled).toBe(true)

    // Zoom in again and record both Build + Zoom steps
    fireEvent.click(dialog.querySelector('.pxnn-canvas [data-key]'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Build it, layer by layer' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zoom here as a step' }))

    // Edit DSL in always-visible Spec pane so the recorded zoom target disappears
    const specBox = within(dialog).getByLabelText('The network, one layer a line')
    fireEvent.change(specBox, { target: { value: 'input 4\nlinear 2' } })
    await waitFor(() => expect(dialog.querySelector(`[title="${BROKEN_STEP_TITLE}"]`)).toBeTruthy())

    // Enter Step Preview, advance step, verify Tier 2 Escape exits preview before closing
    const previewBtn = within(dialog).getByRole('button', { name: 'Preview build' })
    expect(previewBtn.disabled).toBe(false)
    fireEvent.click(previewBtn)
    expect(within(dialog).getByText(/Step 0 of/i)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next step' }))
    expect(within(dialog).getByText(/Step 1 of/i)).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(within(dialog).getByText(/Step 2 of/i)).toBeTruthy()

    // Tier 2 Escape: exits preview without closing modal
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Preview build' })).toBeTruthy()

    // Tier 3 Escape: at root edit mode -> closes modal
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('handles ResNet block steps, Settings controls, and PyTorch clipboard copy + fallback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const { dialog } = openModal(fromTemplate('resnet', true))
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Steps' }))
    fireEvent.change(within(dialog).getByLabelText('Open or close a block…'), {
      target: { value: 'open:Stem' },
    })
    expect(within(dialog.querySelector('ol')).getByText(/Open Stem/)).toBeTruthy()

    const specBox = within(dialog).getByLabelText('The network, one layer a line')
    fireEvent.change(specBox, { target: { value: 'input 4\nlinear 2' } })
    await waitFor(() => expect(dialog.querySelector(`[title="${BROKEN_STEP_TITLE}"]`)).toBeTruthy())
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove step 1' }))
    expect(dialog.querySelector(`[title="${BROKEN_STEP_TITLE}"]`)).toBeNull()

    fireEvent.click(within(dialog).getByRole('tab', { name: 'Settings' }))
    const titleInput = within(dialog).getByLabelText('Title')
    fireEvent.change(titleInput, { target: { value: 'Tiny Net' } })
    expect(titleInput.value).toBe('Tiny Net')
    const lightBtn = within(dialog).getByRole('button', { name: 'Light' })
    fireEvent.click(lightBtn)
    expect(lightBtn.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(within(dialog).getByRole('tab', { name: 'PyTorch' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy code' }))
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Copied' })).toBeTruthy())
    expect(writeText).toHaveBeenCalledTimes(1)
    writeText.mockRejectedValueOnce(new Error('denied'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copied' }))
    await waitFor(() =>
      expect(within(dialog).getByText(/Could not copy automatically/i)).toBeTruthy()
    )
  })

  it('claims initial focus, guards backdrop & document fallback keys, and avoids Preview tab/Space conflicts', () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const leaked = vi.fn()
    document.addEventListener('keydown', leaked)
    window.addEventListener('keydown', leaked)
    try {
      const init = {
        ...fromTemplate('mlp', true),
        spec: 'input 4\nlinear 2',
        steps: [{ build: true }],
      }
      const first = openModal(init)
      expect(first.dialog.contains(document.activeElement)).toBe(true)
      fireEvent.keyDown(document.activeElement, { key: 'Delete' })
      fireEvent.keyDown(document.activeElement, { key: 'Escape' })
      expect(first.onClose).toHaveBeenCalledTimes(1)
      expect(leaked).not.toHaveBeenCalled()
      cleanup()

      opener.focus()
      const { dialog, onClose } = openModal(init)
      expect(dialog.contains(document.activeElement)).toBe(true)
      fireEvent.mouseDown(dialog.parentElement)
      expect(dialog.contains(document.activeElement)).toBe(true)

      fireEvent.click(within(dialog).getByRole('button', { name: 'Preview build' }))
      const cardTab = within(dialog).getByRole('tab', { name: 'Card' })
      cardTab.focus()
      fireEvent.keyDown(cardTab, { key: 'ArrowRight' })
      expect(within(dialog).getByRole('tab', { name: 'Steps' }).getAttribute('aria-selected')).toBe(
        'true'
      )
      expect(within(dialog).getByText('Step 0 of 2')).toBeTruthy()

      const backBtn = within(dialog).getByRole('button', { name: 'Back to editing' })
      backBtn.focus()
      expect(fireEvent.keyDown(backBtn, { key: ' ' })).toBe(true)
      expect(within(dialog).getByText('Step 0 of 2')).toBeTruthy()

      const nextBtn = within(dialog).getByRole('button', { name: 'Next step' })
      fireEvent.click(nextBtn)
      fireEvent.click(nextBtn)
      expect(nextBtn.disabled).toBe(true)
      document.activeElement?.blur?.()
      fireEvent.keyDown(document.body, { key: 'Delete' })
      fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
      expect(within(dialog).getByText('Step 1 of 2')).toBeTruthy()
      document.activeElement?.blur?.()
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(onClose).not.toHaveBeenCalled()
      expect(within(dialog).getByRole('button', { name: 'Preview build' })).toBeTruthy()
      expect(leaked).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener('keydown', leaked)
      window.removeEventListener('keydown', leaked)
      opener.remove()
    }
  })
})
