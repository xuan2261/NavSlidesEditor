import { expect } from '@playwright/test'
import shared from 'revealjs-shared'
import { apiUpdatePresentation } from './fixtures/test-fixtures.js'
import {
  exportOfflineHtmlToFile,
  openEditor,
  sandboxFrame,
  trackPageGuards,
  verifyOfflineHtmlFile,
} from './parallax-v1-3-integration-helpers.js'

const { buildNeuralNetEmbed, getThemePreset } = shared

function decodeHtmlEntitiesOnce(str) {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'")
}

export function assertZeroExternalHtmlRefs(html, { allowVendor = false } = {}) {
  const raw = String(html || '')
  const pass1 = decodeHtmlEntitiesOnce(raw)
  const pass2 = decodeHtmlEntitiesOnce(pass1)
  const tagExtRe =
    /<(?:script|link|img|iframe|audio|video|source)\b[^>]*?\b(?:src|href)\s*=\s*(?:["']\s*(?:https?:)?\/\/|(?:https?:)?\/\/)/i
  const importExtRe = /@import\s+(?:url\(\s*)?['"]?\s*(?:https?:)?\/\//i
  const cssUrlExtRe = /url\(\s*['"]?\s*(?:https?:)?\/\/(?!www\.w3\.org\/)/i
  const cdnHostRe =
    /(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh)/i

  for (const sample of [raw, pass1, pass2]) {
    expect(sample).not.toMatch(tagExtRe)
    expect(sample).not.toMatch(importExtRe)
    expect(sample).not.toMatch(cssUrlExtRe)
    expect(sample).not.toMatch(cdnHostRe)
    if (!allowVendor) {
      expect(sample).not.toMatch(/\/vendor\//i)
    }
  }
}

async function assertRenderedNeuralNetSvg(frame) {
  const svg = frame.locator('.pxnn svg')
  await expect(svg).toBeVisible()
  const box = await svg.boundingBox()
  expect(box && box.width > 20 && box.height > 20).toBe(true)
  const nodes = frame.locator('.pxnn svg .nn-node')
  await expect(nodes.first()).toBeVisible()
  expect(await nodes.count()).toBeGreaterThan(0)
}

export async function runZeroCdnOfflineExportT32(browser, page, request, presId, testInfo) {
  const { pageErrors } = trackPageGuards(page)
  const latent = getThemePreset('latent')
  const stepped = buildNeuralNetEmbed({ template: 'lenet', steps: [{ build: true }] })
  await apiUpdatePresentation(request, presId, {
    theme: latent.revealTheme,
    designTokens: latent.tokens,
    slides: [{ id: 'offline-slide', elements: [{ id: 'nn-offline', x: 40, y: 40, ...stepped }] }],
  })
  await openEditor(page, presId)
  const { filePath, html } = await exportOfflineHtmlToFile(page, testInfo, 'v13-offline.html')
  assertZeroExternalHtmlRefs(html)

  await verifyOfflineHtmlFile(browser, filePath, async (offlinePage) => {
    const bg = await offlinePage.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ns-bg').trim().toLowerCase()
    )
    expect(bg).toBe('#0d1117')
    const inner = sandboxFrame(offlinePage, 'iframe[data-html-embed="nn-offline"]')
    const svg = inner.locator('.pxnn svg')
    await expect(svg).toBeVisible()
    const box = await svg.boundingBox()
    expect(box && box.width > 20 && box.height > 20).toBe(true)
    await expect(inner.locator('.nn-node')).toHaveCount(0)
    await offlinePage.keyboard.press('ArrowRight')
    await expect(inner.locator('.nn-node')).toHaveCount(1)
  })
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}

export async function runPdfPrintCheckT33(page, request, presId) {
  const { pageErrors } = trackPageGuards(page)
  const embed = buildNeuralNetEmbed({ template: 'lenet' })
  await apiUpdatePresentation(request, presId, {
    slides: [{ id: 'print-slide', elements: [{ id: 'nn-print', x: 60, y: 60, ...embed }] }],
  })
  await openEditor(page, presId)
  await page.getByTestId('ribbon-file-menu-trigger').click()
  const popupPromise = page.waitForEvent('popup', { timeout: 15000 })
  await page.getByRole('menuitem', { name: 'Export PDF', exact: true }).click()
  const popup = await popupPromise
  const popupErrors = []
  popup.on('pageerror', (err) => popupErrors.push(err.message))
  try {
    await popup.waitForFunction(() => window.__navslidesExportReady === true, null, {
      timeout: 15000,
    })
    const pdfIframe = popup.locator('iframe[data-pdf-iframe]').first()
    await expect(pdfIframe).toHaveAttribute('src', /^blob:/)
    const pdfFrame = pdfIframe.contentFrame().frameLocator('#ns-sandbox-child')
    await assertRenderedNeuralNetSvg(pdfFrame)
    expect(popupErrors, popupErrors.join('\n')).toEqual([])
  } finally {
    await popup.close()
  }

  await page.goto(`/api/presentations/${presId}/present?print-pdf`)
  await page.waitForFunction(() => window.Reveal?.isReady?.() === true, null, { timeout: 15000 })
  expect(await page.evaluate(() => window.Reveal?.isPrintView?.())).toBe(true)
  const printFrame = sandboxFrame(page, 'iframe[data-html-embed="nn-print"]')
  await assertRenderedNeuralNetSvg(printFrame)
  expect(pageErrors, pageErrors.join('\n')).toEqual([])
}
