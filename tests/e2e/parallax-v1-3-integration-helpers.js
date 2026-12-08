import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { EditorPage } from './pages/editor-page.js'
import { apiCreatePresentation, apiDeletePresentation } from './fixtures/test-fixtures.js'

export function findChromiumExecutable() {
  if (fs.existsSync(chromium.executablePath())) return undefined
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/ms-playwright'
  const dirs = fs.existsSync(root) && fs.statSync(root).isDirectory() ? fs.readdirSync(root) : []
  return [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ...dirs
      .filter((d) => d.startsWith('chromium_headless_shell-'))
      .map((d) => path.join(root, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell')),
    ...dirs
      .filter((d) => d.startsWith('chromium-'))
      .map((d) => path.join(root, d, 'chrome-linux64', 'chrome')),
    '/usr/bin/google-chrome',
  ].find((p) => p && fs.existsSync(p))
}

export async function withTestPresentation(request, title, fn) {
  const pres = await apiCreatePresentation(request, title)
  let hasPrimaryErr = false
  let primaryErr
  let cleanupErr
  let result
  try {
    result = await fn(pres)
  } catch (err) {
    hasPrimaryErr = true
    primaryErr = err
  } finally {
    try {
      await apiDeletePresentation(request, pres.id)
    } catch (err) {
      cleanupErr = err
    }
  }
  if (hasPrimaryErr) throw primaryErr
  if (cleanupErr) throw cleanupErr
  return result
}

export function trackPageGuards(page) {
  const pageErrors = []
  const externalRequests = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('request', (req) => {
    const url = req.url()
    if (/^https?:\/\//i.test(url) && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
      externalRequests.push(url)
    }
  })
  return { pageErrors, externalRequests }
}

export async function openEditor(page, presId) {
  const editor = new EditorPage(page)
  await page.goto(`/editor/${presId}`, { timeout: 90000 })
  await editor.waitForReady(90000)
  const skipTour = page.getByRole('button', { name: 'Skip Tour' })
  if (await skipTour.isVisible().catch(() => false)) await skipTour.click()
  return editor
}

export async function openNewNeuralNetModal(page) {
  await page.getByRole('tab', { name: 'Insert' }).click()
  await page.getByTestId('ribbon-insert-game').click()
  const menu = page.locator('[data-ribbon-popup="More advanced insert options"]')
  await expect(menu).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Neural Network', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Neural network' })
  await expect(dialog).toBeVisible()
  return dialog
}

export function sandboxFrame(page, outerSelector) {
  return page.locator(outerSelector).contentFrame().frameLocator('#ns-sandbox-child')
}

export function waitAutosave(page, presId, matcher) {
  return page.waitForResponse(
    (res) =>
      res.url().includes(`/api/presentations/${presId}`) &&
      res.request().method() === 'PUT' &&
      res.ok() &&
      (!matcher || Boolean(matcher(res.request().postData() || '')))
  )
}

function parseJsonSafe(raw) {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function applyThemePreset(
  page,
  presId,
  presetLabel,
  { applyToAll = false, expectedBg } = {}
) {
  await page.getByRole('tab', { name: 'Design' }).click()
  const gallery = page.locator('[data-ribbon-popup="theme-gallery"]')
  if (!(await gallery.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Change theme', exact: true }).click()
    await expect(gallery).toBeVisible()
  }
  const targetBg = expectedBg?.toLowerCase()
  const swatchSaved = waitAutosave(page, presId, (body) => {
    if (!targetBg) return true
    const data = parseJsonSafe(body)
    return data?.designTokens?.colors?.bg?.toLowerCase() === targetBg
  })
  await gallery.getByRole('button', { name: `Apply theme ${presetLabel}`, exact: true }).click()
  await swatchSaved
  if (applyToAll) {
    const allSaved = waitAutosave(page, presId, (body) => {
      const data = parseJsonSafe(body)
      return (
        (!targetBg || data?.designTokens?.colors?.bg?.toLowerCase() === targetBg) &&
        Array.isArray(data?.slides) &&
        data.slides.every((s) => !s.designTokens)
      )
    })
    await gallery.getByRole('button', { name: 'Apply theme to all slides', exact: true }).click()
    await expect(gallery).toHaveCount(0)
    await allSaved
  }
}

export async function exportOfflineHtmlToFile(page, testInfo, filename) {
  await page.getByTestId('ribbon-file-menu-trigger').click()
  const exportBtn = page.getByTestId('ribbon-file-export-html')
  await expect(exportBtn).toBeVisible()
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 })
  await exportBtn.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.html$/i)
  const srcPath = await download.path()
  expect(srcPath).toBeTruthy()
  const filePath = testInfo.outputPath(filename)
  await fsp.copyFile(srcPath, filePath)
  const html = await fsp.readFile(filePath, 'utf8')
  return { filePath, html }
}

export async function verifyOfflineHtmlFile(browser, filePath, callback) {
  const context = await browser.newContext()
  const externalRequests = []
  const pageErrors = []
  try {
    await context.route(/^https?:\/\//i, async (route) => {
      externalRequests.push(route.request().url())
      await route.abort()
    })
    await context.routeWebSocket(/.*/, async (ws) => {
      externalRequests.push(ws.url())
      await ws.close()
    })
    const offlinePage = await context.newPage()
    offlinePage.on('pageerror', (err) => pageErrors.push(err.message))
    await offlinePage.goto(pathToFileURL(filePath).href)
    await offlinePage.waitForFunction(() => window.Reveal?.isReady?.() === true, null, {
      timeout: 15000,
    })
    await callback(offlinePage)
    expect(externalRequests, externalRequests.join('\n')).toEqual([])
    expect(pageErrors, pageErrors.join('\n')).toEqual([])
  } finally {
    await context.close()
  }
}
