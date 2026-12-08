import { expect } from '@playwright/test'
import { apiGetPresentation, apiUpdatePresentation } from './fixtures/test-fixtures.js'
import {
  applyThemePreset,
  exportOfflineHtmlToFile,
  openEditor,
  openNewNeuralNetModal,
  sandboxFrame,
  trackPageGuards,
  verifyOfflineHtmlFile,
  waitAutosave,
} from './parallax-v1-3-integration-helpers.js'
import { assertZeroExternalHtmlRefs } from './parallax-v1-3-integration-helpers-export.js'
import { parseMcpResult, withMcpClient } from './parallax-v1-3-integration-helpers-mcp.js'

const NOTES = [
  'Welcome students to Lecture 4: CNNs and Transformers.',
  'LeNet-5 has 61,706 trainable parameters.',
  'Compare multi-head attention parameter scaling.',
]

async function setSlideSpeakerNotes(page, presId, text) {
  await page.getByRole('tab', { name: 'View' }).click()
  await page
    .getByTestId('ribbon-tab-view-content')
    .getByRole('button', { name: 'Speaker Notes', exact: true })
    .click()
  const box = page.getByRole('textbox', { name: 'Speaker notes', exact: true })
  await expect(box).toBeVisible()
  const saved = waitAutosave(page, presId, (body) => body.includes(text))
  await box.fill(text)
  await saved
}

export async function runDeepLearningLectureT41(browser, page, request, presId, testInfo) {
  const { pageErrors, externalRequests } = trackPageGuards(page)
  await apiUpdatePresentation(request, presId, {
    slides: [
      {
        id: 'lec-s1',
        notes: '',
        elements: [
          {
            id: 'lec-title',
            type: 'text',
            x: 80,
            y: 180,
            width: 800,
            height: 120,
            content: '<h1>Convolutional &amp; Attention Architectures</h1>',
          },
        ],
      },
      { id: 'lec-s2', notes: '', elements: [] },
      { id: 'lec-s3', notes: '', elements: [] },
    ],
  })

  const editor = await openEditor(page, presId)
  await applyThemePreset(page, presId, 'Latent Dark', { applyToAll: true, expectedBg: '#0d1117' })
  await setSlideSpeakerNotes(page, presId, NOTES[0])

  await editor.selectSlide(1)
  const s2Dialog = await openNewNeuralNetModal(page)
  await expect(s2Dialog.getByRole('status')).toContainText('61,706 parameters')
  await expect(
    s2Dialog
      .getByRole('group', { name: 'View', exact: true })
      .getByRole('button', { name: 'Tensors', exact: true })
  ).toHaveAttribute('aria-pressed', 'true')
  await s2Dialog.getByRole('tab', { name: 'Steps', exact: true }).click()
  await s2Dialog.getByRole('button', { name: 'Build it, layer by layer', exact: true }).click()
  const s2Saved = waitAutosave(page, presId, (body) => body.includes('neural-net'))
  await s2Dialog.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(s2Dialog).toHaveCount(0)
  await s2Saved
  await setSlideSpeakerNotes(page, presId, NOTES[1])

  await editor.selectSlide(2)
  const s3Dialog = await openNewNeuralNetModal(page)
  await s3Dialog.getByLabel('Start from a template', { exact: true }).selectOption('transformer')
  await s3Dialog.getByRole('tab', { name: 'PyTorch', exact: true }).click()
  await expect(s3Dialog.locator('pre')).toContainText('class Transformer(nn.Module):')
  const s3Saved = waitAutosave(page, presId, (body) => {
    const data = JSON.parse(body)
    return Boolean(
      data.slides?.[2]?.elements?.some(
        (el) =>
          el.embedKind === 'neural-net' &&
          (el.neuralNetConfig?.spec?.includes('crossattn') ||
            el.neuralNetConfig?.spec?.includes('Output probabilities'))
      )
    )
  })
  await s3Dialog.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(s3Dialog).toHaveCount(0)
  await s3Saved
  await setSlideSpeakerNotes(page, presId, NOTES[2])

  const deck = await apiGetPresentation(request, presId)
  expect(deck.slides).toHaveLength(3)
  expect(deck.designTokens?.colors?.bg?.toLowerCase()).toBe('#0d1117')
  expect(deck.slides.map((s) => s.notes)).toEqual(NOTES)
  const lenetId = deck.slides[1].elements.find((e) => e.embedKind === 'neural-net').id
  const transformerId = deck.slides[2].elements.find((e) => e.embedKind === 'neural-net').id

  await withMcpClient(async (client) => {
    const res = await client.callTool({
      name: 'get_presentation',
      arguments: { presentationId: presId, slideId: 'lec-s2', includeSources: true },
    })
    const parsed = parseMcpResult(res)
    expect(parsed.ok).toBe(true)
    expect(parsed.data.slides[0].elements[0].neuralNetConfig.spec).toContain('input 1x32x32')
  })

  const { filePath, html } = await exportOfflineHtmlToFile(page, testInfo, 'lecture-offline.html')
  assertZeroExternalHtmlRefs(html)

  externalRequests.length = 0
  await page.goto(`/api/presentations/${presId}/present`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  await expect(page.locator('.slides > section').nth(0)).toContainText(
    'Convolutional & Attention Architectures'
  )
  for (let i = 0; i < 3; i += 1) {
    expect(
      await page.locator('.slides > section').nth(i).locator('aside.notes').textContent()
    ).toBe(NOTES[i])
  }

  await page.keyboard.press('ArrowRight')
  const s2Inner = sandboxFrame(page, `iframe[data-html-embed="${lenetId}"]`)
  await expect(s2Inner.locator('.pxnn svg')).toBeVisible()
  await expect(s2Inner.locator('.nn-node')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(s2Inner.locator('.nn-node')).toHaveCount(1)

  await page.evaluate(() => window.Reveal.slide(2))
  const s3Inner = sandboxFrame(page, `iframe[data-html-embed="${transformerId}"]`)
  await expect(s3Inner.locator('.pxnn svg')).toBeVisible()
  await expect(s3Inner.locator('.pxnn svg .nn-node').first()).toBeVisible()
  expect(await s3Inner.locator('.pxnn svg .nn-node').count()).toBeGreaterThan(0)

  await verifyOfflineHtmlFile(browser, filePath, async (offlinePage) => {
    const bg = await offlinePage.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ns-bg').trim().toLowerCase()
    )
    expect(bg).toBe('#0d1117')
    await expect(offlinePage.locator('.slides > section')).toHaveCount(3)
    for (let i = 0; i < 3; i += 1) {
      expect(
        await offlinePage.locator('.slides > section').nth(i).locator('aside.notes').textContent()
      ).toBe(NOTES[i])
    }
    await offlinePage.keyboard.press('ArrowRight')
    const offS2 = sandboxFrame(offlinePage, `iframe[data-html-embed="${lenetId}"]`)
    await expect(offS2.locator('.pxnn svg')).toBeVisible()
    await expect(offS2.locator('.nn-node')).toHaveCount(0)
    await offlinePage.keyboard.press('ArrowRight')
    await expect(offS2.locator('.nn-node')).toHaveCount(1)
    await offlinePage.evaluate(() => window.Reveal.slide(2))
    const offS3 = sandboxFrame(offlinePage, `iframe[data-html-embed="${transformerId}"]`)
    await expect(offS3.locator('.pxnn svg')).toBeVisible()
    await expect(offS3.locator('.pxnn svg .nn-node').first()).toBeVisible()
    expect(await offS3.locator('.pxnn svg .nn-node').count()).toBeGreaterThan(0)
  })

  expect(externalRequests, externalRequests.join('\n')).toEqual([])
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}
