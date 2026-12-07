import { test, expect } from '@playwright/test'
import { EditorPage } from './pages/editor-page.js'
import {
  apiCreatePresentation,
  apiCreateShareLink,
  apiDeletePresentation,
  apiGetPresentation,
  apiUpdatePresentation,
  getBaseUrl,
} from './fixtures/test-fixtures.js'
import {
  buildOfflineVisualsSlides,
  findChromiumExecutable,
  runWordCloudCsvFormulaEscapeCheck,
} from './parallax-v1-2-integration-helpers.js'

const fallbackExe = findChromiumExecutable()
if (fallbackExe) test.use({ video: 'off', launchOptions: { executablePath: fallbackExe } })

test.describe('Parallax v1.1-v1.2 integration', () => {
  test('multilingual review modal persists vi translation and switches languages on present and share views', async ({
    browser,
    page,
    request,
  }) => {
    const pres = await apiCreatePresentation(request, 'Parallax Multilingual Deck')
    const presId = pres.id
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    try {
      const editor = new EditorPage(page)
      await editor.gotoPresentation(presId)
      const skipTour = page.getByRole('button', { name: 'Skip Tour' })
      if (await skipTour.isVisible().catch(() => false)) await skipTour.click()

      await page.locator('[aria-label="AI"]').click()
      await page.getByRole('menuitem', { name: 'Translate' }).click()
      const dialog = page.getByRole('dialog', { name: 'Multilingual Translations' })
      await expect(dialog).toBeVisible()
      await dialog.getByLabel('Add target language').selectOption('vi')

      const translatedHtml = '<p>Xin chao Parallax</p>'
      const putSaved = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/presentations/${presId}`) &&
          res.request().method() === 'PUT' &&
          res.ok() &&
          Boolean(res.request().postData()?.includes('Xin chao Parallax'))
      )
      await dialog
        .getByLabel('Translation for Slide 1 • content', { exact: true })
        .fill(translatedHtml)
      await dialog.getByTestId('modal-shell-close-btn').click()
      await expect(dialog).toHaveCount(0)
      await putSaved
      await expect
        .poll(
          async () =>
            (await apiGetPresentation(request, presId)).slides?.[0]?.elements?.[0]?.i18n?.vi
              ?.content?.t
        )
        .toBe(translatedHtml)

      await page.goto(`/api/presentations/${presId}/present?lang=vi`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
      await expect(page.locator('.reveal')).toContainText('Xin chao Parallax')

      const share = await apiCreateShareLink(request, presId)
      const shareContext = await browser.newContext()
      const sharePage = await shareContext.newPage()
      const shareErrors = []
      sharePage.on('pageerror', (err) => shareErrors.push(err.message))
      try {
        await sharePage.goto(new URL(`/share/${share.token}?lang=vi`, getBaseUrl()).toString())
        await expect(sharePage.locator('html')).toHaveAttribute('lang', 'vi')
        await expect(sharePage.locator('.reveal')).toContainText('Xin chao Parallax')
        const trigger = sharePage.locator('#ns-lang-trigger')
        const menu = sharePage.locator('#ns-lang-menu')
        await expect(trigger).toBeVisible()
        await expect(menu).toBeHidden()
        await trigger.click()
        await expect(menu).toBeVisible()
        await menu.locator('[data-lang="en"]').click()
        await expect(sharePage.locator('html')).toHaveAttribute('lang', 'en')
        await expect(sharePage.locator('.reveal')).toContainText('Welcome to your presentation')
        expect(shareErrors, shareErrors.join('\n')).toEqual([])
      } finally {
        await shareContext.close()
      }
      expect(pageErrors, pageErrors.join('\n')).toEqual([])
    } finally {
      await apiDeletePresentation(request, presId)
    }
  })

  test('renders tabular LaTeX, waterfall horizontal chart, and 4 offline presets with zero CDN or HTTP errors', async ({
    page,
    request,
  }) => {
    const pres = await apiCreatePresentation(request, 'Parallax Offline Visuals')
    const presId = pres.id
    const externalRequests = []
    const failedResponses = []
    const pageErrors = []
    try {
      await apiUpdatePresentation(request, presId, { slides: buildOfflineVisualsSlides() })
      page.on('request', (req) => {
        const url = req.url()
        if (
          /^https?:\/\//i.test(url) &&
          !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
        ) {
          externalRequests.push(url)
        }
      })
      page.on('response', (res) => {
        if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`)
      })
      page.on('pageerror', (err) => pageErrors.push(err.message))

      await page.goto(`/api/presentations/${presId}/present`)
      await expect(page.locator('.reveal')).toBeVisible()
      const latexTable = page.locator('.ns-latex-table table')
      await expect(latexTable).toBeVisible()
      await expect(latexTable).toContainText('Metric')
      await expect(latexTable).toContainText('42')
      await expect(latexTable.locator('.katex')).toBeVisible()

      const chartIframe = page.locator('iframe[data-ns-generated-frame="true"]')
      await expect(chartIframe).toBeVisible()
      const chartCanvas = chartIframe.contentFrame().locator('canvas#c')
      await expect(chartCanvas).toBeVisible()
      await expect(chartCanvas).toHaveAttribute('width', /[1-9]\d*/)

      const ganttIframe = page.locator('iframe[data-html-dependencies*="mermaid.min.js"]')
      await expect(ganttIframe).toHaveAttribute('sandbox', 'allow-scripts')
      await expect(ganttIframe).toBeVisible()
      await expect(ganttIframe.contentFrame().locator('.mermaid svg')).toBeVisible({
        timeout: 15000,
      })

      for (const [embedId, innerSelector] of [
        ['preset-ray', '#scene polyline'],
        ['preset-compare', '#splitSlider'],
        ['preset-music', '#staff g.note'],
      ]) {
        const outer = page.locator(`iframe[data-html-embed="${embedId}"]`)
        await expect(outer).toHaveAttribute('sandbox', 'allow-scripts')
        await expect(outer).toBeVisible()
        await expect(outer.contentFrame().locator('#ns-sandbox-child')).toHaveAttribute(
          'sandbox',
          'allow-scripts'
        )
        await expect(
          outer.contentFrame().frameLocator('#ns-sandbox-child').locator(innerSelector).first()
        ).toBeVisible()
      }
      expect(externalRequests, externalRequests.join('\n')).toEqual([])
      expect(failedResponses, failedResponses.join('\n')).toEqual([])
      expect(pageErrors, pageErrors.join('\n')).toEqual([])
    } finally {
      await apiDeletePresentation(request, presId)
    }
  })

  test('serves /api/health, returns JSON 404 for missing /vendor assets, and escapes formulas in word-cloud CSV export', async ({
    request,
  }) => {
    const healthRes = await request.get('/api/health')
    expect(healthRes.status()).toBe(200)
    expect(await healthRes.json()).toMatchObject({ ok: true })
    const vendorRes = await request.get('/vendor/__nonexistent__.js')
    expect(vendorRes.status()).toBe(404)
    expect(vendorRes.headers()['content-type']).toContain('application/json')
    expect(await vendorRes.json()).toEqual({ error: expect.any(String) })
    await runWordCloudCsvFormulaEscapeCheck(request)
  })
})
