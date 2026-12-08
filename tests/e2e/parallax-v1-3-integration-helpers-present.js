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

async function readViewBox(frame) {
  const vb = await frame.locator('.pxnn-canvas svg').getAttribute('viewBox')
  const parts = String(vb || '')
    .trim()
    .split(/\s+/)
    .map(Number)
  expect(parts).toHaveLength(4)
  expect(parts[2]).toBeGreaterThan(0)
  expect(parts[3]).toBeGreaterThan(0)
  return { width: parts[2], height: parts[3], ratio: parts[2] / parts[3] }
}

export async function runAspectWrapCheckT22(page, request, presId) {
  const { pageErrors } = trackPageGuards(page)
  const wide = buildNeuralNetEmbed({
    template: 'lenet',
    view: 'blocks',
    flow: 'right',
    width: 900,
    height: 170,
  })
  const compact = buildNeuralNetEmbed({
    template: 'lenet',
    view: 'blocks',
    flow: 'right',
    width: 300,
    height: 300,
  })
  const table = buildNeuralNetEmbed({ template: 'lenet', view: 'table', width: 300, height: 260 })
  await apiUpdatePresentation(request, presId, {
    slides: [
      {
        id: 'aspect-slide',
        elements: [
          { id: 'nn-wide', x: 30, y: 10, ...wide },
          { id: 'nn-square', x: 30, y: 210, ...compact },
          { id: 'nn-table', x: 380, y: 210, ...table },
        ],
      },
    ],
  })

  await page.goto(`/api/presentations/${presId}/present`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })

  const wideFrame = sandboxFrame(page, 'iframe[data-html-embed="nn-wide"]')
  const squareFrame = sandboxFrame(page, 'iframe[data-html-embed="nn-square"]')
  const tableFrame = sandboxFrame(page, 'iframe[data-html-embed="nn-table"]')
  await expect(wideFrame.locator('.pxnn-canvas svg .nn-node').first()).toBeVisible()
  await expect(squareFrame.locator('.pxnn-canvas svg .nn-node').first()).toBeVisible()
  const tableSvg = tableFrame.locator('.pxnn-canvas svg')
  await expect(tableSvg).toBeVisible()
  await expect(tableSvg).toContainText('PARAMETERS')

  const wideVb = await readViewBox(wideFrame)
  const squareVb = await readViewBox(squareFrame)
  expect(wideVb.ratio).toBeGreaterThan(squareVb.ratio * 1.8)

  const tableHostBox = await page.locator('iframe[data-html-embed="nn-table"]').boundingBox()
  const tableBox = await tableSvg.boundingBox()
  expect(
    tableHostBox &&
      tableBox &&
      tableBox.width > 20 &&
      tableBox.width <= tableHostBox.width + 2 &&
      tableBox.height > 20 &&
      tableBox.height <= tableHostBox.height + 2
  ).toBe(true)
  const tableInnerRect = await tableSvg.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { width: r.width, height: r.height }
  })
  expect(tableInnerRect.width).toBeGreaterThan(20)
  expect(tableInnerRect.width).toBeLessThanOrEqual(302)
  expect(tableInnerRect.height).toBeGreaterThan(20)
  const tableMetrics = await tableFrame
    .locator('#nn-root')
    .evaluate((el) => ({ clientWidth: el.clientWidth, scrollWidth: el.scrollWidth }))
  expect(tableMetrics.clientWidth).toBeGreaterThan(0)
  expect(tableMetrics.clientWidth).toBeLessThanOrEqual(302)
  expect(tableMetrics.scrollWidth - tableMetrics.clientWidth).toBeLessThanOrEqual(1)
  const tableVb = await readViewBox(tableFrame)
  expect(tableVb.width).toBeGreaterThan(0)
  expect(tableVb.width).toBeLessThanOrEqual(600)
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}

export async function runSteppedPresentT31(page, request, presId) {
  const { pageErrors } = trackPageGuards(page)
  await openEditor(page, presId)
  const dialog = await openNewNeuralNetModal(page)
  await dialog.getByRole('tab', { name: 'Steps', exact: true }).click()
  await dialog.getByRole('button', { name: 'Build it, layer by layer', exact: true }).click()

  const saved = waitAutosave(page, presId, (body) => body.includes('neural-net'))
  await dialog.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await saved

  const deck = await apiGetPresentation(request, presId)
  const nnEl = deck.slides[0].elements.find((el) => el.embedKind === 'neural-net')
  expect(nnEl?.steps).toBeGreaterThan(1)

  await page.goto(`/api/presentations/${presId}/present`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  await expect(
    page.locator(`.slides section .fragment[data-html-step="${nnEl.id}"][data-html-step-at="1"]`)
  ).toHaveCount(1)

  const inner = sandboxFrame(page, `iframe[data-html-embed="${nnEl.id}"]`)
  await expect(inner.locator('.pxnn-canvas svg')).toBeVisible()
  await expect(inner.locator('.nn-node')).toHaveCount(0)

  await page.keyboard.press('ArrowRight')
  await expect(
    page.locator(
      `.slides section .fragment.visible[data-html-step="${nnEl.id}"][data-html-step-at="1"]`
    )
  ).toHaveCount(1)
  await expect(inner.locator('.nn-node')).toHaveCount(1)

  await page.keyboard.press('ArrowRight')
  await expect(
    page.locator(
      `.slides section .fragment.visible[data-html-step="${nnEl.id}"][data-html-step-at="2"]`
    )
  ).toHaveCount(1)
  await expect(inner.locator('.nn-node')).toHaveCount(2)
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}
