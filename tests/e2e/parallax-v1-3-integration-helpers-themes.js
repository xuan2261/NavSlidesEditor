import { expect } from '@playwright/test'
import { apiGetPresentation, apiUpdatePresentation } from './fixtures/test-fixtures.js'
import {
  applyThemePreset,
  openEditor,
  trackPageGuards,
} from './parallax-v1-3-integration-helpers.js'
import { assertZeroExternalHtmlRefs } from './parallax-v1-3-integration-helpers-export.js'

export async function runThemePresetsT12(page, request, presId) {
  const { pageErrors, externalRequests } = trackPageGuards(page)
  await apiUpdatePresentation(request, presId, {
    slides: [
      { id: 'theme-s1', elements: [] },
      {
        id: 'theme-s2',
        designTokens: { colors: { bg: '#ffe4e6', surface: '#ffffff', text: '#111111' } },
        elements: [],
      },
    ],
  })
  await openEditor(page, presId)

  await applyThemePreset(page, presId, 'Datum CAD', { expectedBg: '#f2f4f3' })
  await expect
    .poll(() =>
      page
        .getByTestId('canvas-area')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--ns-bg').trim().toLowerCase())
    )
    .toBe('#f2f4f3')
  const afterDatum = await apiGetPresentation(request, presId)
  expect(afterDatum.theme).toBe('white')
  expect(afterDatum.designTokens?.colors?.bg?.toLowerCase()).toBe('#f2f4f3')
  expect(afterDatum.slides[1].designTokens?.colors?.bg?.toLowerCase()).toBe('#ffe4e6')

  await applyThemePreset(page, presId, 'Latent Dark', {
    applyToAll: true,
    expectedBg: '#0d1117',
  })
  await expect
    .poll(() =>
      page
        .getByTestId('canvas-area')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--ns-bg').trim().toLowerCase())
    )
    .toBe('#0d1117')
  const afterLatent = await apiGetPresentation(request, presId)
  expect(afterLatent.theme).toBe('black')
  expect(afterLatent.designTokens?.colors?.bg?.toLowerCase()).toBe('#0d1117')
  expect(afterLatent.slides).toHaveLength(2)
  expect(afterLatent.slides.every((s) => s.designTokens === undefined)).toBe(true)

  await page.reload({ timeout: 90000 })
  await page.getByTestId('canvas-area').waitFor({ state: 'visible', timeout: 90000 })
  await expect
    .poll(() =>
      page
        .getByTestId('canvas-area')
        .evaluate((el) => getComputedStyle(el).getPropertyValue('--ns-bg').trim().toLowerCase())
    )
    .toBe('#0d1117')

  externalRequests.length = 0
  const presentRes = await page.goto(`/api/presentations/${presId}/present`)
  expect(presentRes?.ok()).toBe(true)
  assertZeroExternalHtmlRefs(await presentRes.text(), { allowVendor: true })
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  assertZeroExternalHtmlRefs(await page.content(), { allowVendor: true })
  const rootBg = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ns-bg').trim().toLowerCase()
  )
  expect(rootBg).toBe('#0d1117')
  expect(externalRequests, externalRequests.join('\n')).toEqual([])
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}
