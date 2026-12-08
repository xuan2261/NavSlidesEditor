import { expect } from '@playwright/test'
import shared from 'revealjs-shared'
import { apiGetPresentation, apiUpdatePresentation } from './fixtures/test-fixtures.js'
import {
  openEditor,
  openNewNeuralNetModal,
  sandboxFrame,
  trackPageGuards,
  waitAutosave,
} from './parallax-v1-3-integration-helpers.js'

const { buildNeuralNetEmbed } = shared

export async function runNeuralNetModalT11(page, request, presId) {
  const { pageErrors } = trackPageGuards(page)
  await openEditor(page, presId)
  const dialog = await openNewNeuralNetModal(page)
  const tplSelect = dialog.getByLabel('Start from a template', { exact: true })
  const status = dialog.getByRole('status')
  const specArea = dialog.getByLabel('The network, one layer a line', { exact: true })
  const canvasSvg = dialog.locator('.pxnn-canvas svg')

  await expect(status).toContainText('61,706 parameters')
  await tplSelect.selectOption('transformer')
  await expect(status).toContainText('parameters')
  await expect(status).not.toContainText('61,706')
  const transformerSvg = await canvasSvg.innerHTML()

  await tplSelect.selectOption('mlp')
  await expect(status).toContainText('109,386 parameters')
  await expect.poll(async () => canvasSvg.innerHTML()).not.toBe(transformerSvg)

  await tplSelect.selectOption('lenet')
  await expect(status).toContainText('61,706 parameters')
  await expect(status).toContainText('layers with weights')

  await specArea.fill('input 8 "Features"\nlinear 16\nrelu\nlinear 4 "Classes"')
  await expect(status).toContainText('212 parameters')
  await expect(status).toContainText('2 layers with weights')
  await expect(status).not.toContainText('problem')

  const viewGroup = dialog.getByRole('group', { name: 'View', exact: true })
  for (const [label, check] of [
    ['Blocks', () => expect(canvasSvg.locator('.nn-node rect').first()).toBeVisible()],
    ['Tensors', () => expect(canvasSvg.locator('.nn-node path').first()).toBeVisible()],
    ['Neurons', () => expect(canvasSvg.locator('.nn-node circle').first()).toBeVisible()],
    ['Table', () => expect(canvasSvg).toContainText('PARAMETERS')],
  ]) {
    const btn = viewGroup.getByRole('button', { name: label, exact: true })
    await btn.click()
    await expect(btn).toHaveAttribute('aria-pressed', 'true')
    await check()
  }

  await dialog.getByRole('tab', { name: 'PyTorch', exact: true }).click()
  const codeBlock = dialog.locator('pre')
  await expect(codeBlock).toContainText(/class \w+\(nn\.Module\):/)
  await expect(codeBlock).toContainText('def forward(')
  await expect(dialog.getByRole('button', { name: 'Copy code', exact: true })).toBeEnabled()

  const saved = waitAutosave(page, presId, (body) => body.includes('neural-net'))
  await dialog.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await saved

  const deck = await apiGetPresentation(request, presId)
  const nnEl = deck.slides[0].elements.find((el) => el.embedKind === 'neural-net')
  expect(nnEl).toBeTruthy()
  const inner = sandboxFrame(page, `.element-wrapper[data-element-id="${nnEl.id}"] iframe`)
  const renderedSvg = inner.locator('.pxnn svg')
  await expect(renderedSvg).toBeVisible()
  const box = await renderedSvg.boundingBox()
  expect(box && box.width > 20 && box.height > 20).toBe(true)
  const canvasNodes = inner.locator('.pxnn svg .nn-node')
  await expect(canvasNodes.first()).toBeVisible()
  expect(await canvasNodes.count()).toBeGreaterThanOrEqual(3)
  await expect(renderedSvg).toContainText('Features')
  await expect(renderedSvg).toContainText('Classes')
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}

export async function runMalformedDslAndFallbacksT21(page, presId) {
  const { pageErrors } = trackPageGuards(page)
  await openEditor(page, presId)
  const dialog = await openNewNeuralNetModal(page)
  const specArea = dialog.getByLabel('The network, one layer a line', { exact: true })
  const status = dialog.getByRole('status')
  const canvasSvg = dialog.locator('.pxnn-canvas svg')

  await specArea.fill('nonsense_layer xyz\nlinear 0')
  await expect(status).toContainText(/problem/)
  const lineBtn = dialog.getByRole('button', { name: /Line 1 ·/ })
  await expect(lineBtn).toBeVisible()
  await lineBtn.click()
  await expect(specArea).toBeFocused()
  const sel = await specArea.evaluate((el) => [el.selectionStart, el.selectionEnd])
  expect(sel[0]).toBe(0)
  expect(sel[1]).toBeGreaterThan(0)

  await dialog.getByRole('tab', { name: 'PyTorch', exact: true }).click()
  await expect(dialog.locator('pre')).toContainText('# Fix the problems in the spec first:')
  await expect(dialog.getByRole('button', { name: 'Copy code', exact: true })).toBeDisabled()

  await specArea.fill('')
  await expect(canvasSvg).toContainText('Write a layer a line')

  await dialog.getByLabel('Start from a template', { exact: true }).selectOption('lenet')
  const viewGroup = dialog.getByRole('group', { name: 'View', exact: true })
  await viewGroup.getByRole('button', { name: 'Neurons', exact: true }).click()
  await expect(canvasSvg).toContainText('The neuron view draws fully connected networks')

  await viewGroup.getByRole('button', { name: 'Blocks', exact: true }).click()
  await expect(canvasSvg.locator('.nn-node').first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}

export async function runBrokenStepPathT24(page, request, presId) {
  const { pageErrors } = trackPageGuards(page)
  await openEditor(page, presId)
  const dialog = await openNewNeuralNetModal(page)
  const specArea = dialog.getByLabel('The network, one layer a line', { exact: true })

  await dialog.getByLabel('Start from a template', { exact: true }).selectOption('resnet')
  await expect(dialog.locator('.pxnn-canvas svg .nn-node').first()).toBeVisible()

  await dialog.getByRole('tab', { name: 'Steps', exact: true }).click()
  await dialog
    .getByLabel('Open or close a block…', { exact: true })
    .selectOption('open:Residual block, 64')
  await dialog.locator('.pxnn-canvas svg .nn-node:not([data-group])').first().click()
  const zoomBtn = dialog.getByRole('button', { name: 'Zoom here as a step', exact: true })
  await expect(zoomBtn).toBeEnabled()
  await zoomBtn.click()

  await specArea.fill('input 16 "Fresh"\nlinear 4 "Done"')
  const brokenItems = dialog.locator('li[title="This no longer leads anywhere in the network"]')
  await expect(brokenItems).toHaveCount(2)
  await expect(brokenItems.first()).toContainText('Broken')

  const saved = waitAutosave(page, presId, (body) => body.includes('neural-net'))
  await dialog.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await saved

  await page.goto(`/api/presentations/${presId}/present`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  const inner = sandboxFrame(page, 'iframe[data-html-embed]')
  await expect(inner.locator('.pxnn svg')).toBeVisible()
  await expect(inner.locator('.pxnn svg .nn-node')).toHaveCount(2)
  await expect(inner.locator('.pxnn svg')).toContainText('Fresh')
  await expect(inner.locator('.pxnn svg')).toContainText('Done')

  for (const stepAt of ['1', '2']) {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator(`.fragment.visible[data-html-step-at="${stepAt}"]`)).toHaveCount(1)
    await expect(inner.locator('.pxnn svg')).toBeVisible()
    await expect(inner.locator('.pxnn svg .nn-node')).toHaveCount(2)
    expect(pageErrors, pageErrors.join('\n')).toEqual([])
  }

  const deck = await apiGetPresentation(request, presId)
  const nnEl = deck.slides[0].elements.find((el) => el.embedKind === 'neural-net')
  const rebuilt = buildNeuralNetEmbed({
    neuralNetConfig: { ...nnEl.neuralNetConfig, unknownFutureKey: 'ignored', stepStart: 99999 },
  })
  const badEl = {
    ...nnEl,
    ...rebuilt,
    neuralNetConfig: { ...rebuilt.neuralNetConfig, unknownFutureKey: 'ignored' },
    steps: 99,
    stepStart: 99999,
  }
  await apiUpdatePresentation(request, presId, {
    slides: [{ ...deck.slides[0], elements: [badEl] }],
  })
  await page.goto(`/api/presentations/${presId}/present`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.fragment.visible[data-html-step-at="1"]')).toHaveCount(1)
  await expect(inner.locator('.pxnn svg .nn-node')).toHaveCount(2)
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}
