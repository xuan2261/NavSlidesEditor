import fs from 'fs'
import path from 'path'
import { test, expect, apiDeletePresentation } from './fixtures/test-fixtures.js'
import { EditorPage } from './pages/editor-page.js'
import { expectNoRowVerticalOverflow } from './pages/ribbon-layout-helper.js'

const readLocale = (lang) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), `client/src/locales/${lang}.json`), 'utf8'))

const en = readLocale('en')
const vi = readLocale('vi')

test.describe('Vietnamese UI locale authoring journey', () => {
  test('switches EN to VI in settings, creates a deck, verifies editor layout, and restores EN', async ({
    page,
    request,
  }) => {
    let createdId = null
    await page.setViewportSize({ width: 1280, height: 800 })

    try {
      await page.goto('/', { timeout: 30000 })
      const localeToggle = page.getByTestId('statusbar-ui-locale-toggle')
      await expect(localeToggle).toHaveText('EN')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await expect(page.locator(`button[aria-label="${en.home.newPresentation}"]`)).toBeVisible()

      await page.getByRole('button', { name: en.home.settings }).click()
      await page.waitForURL('/settings', { timeout: 10000 })
      await expect(page.getByTestId('settings-interface-language')).toBeVisible()
      await page.getByTestId('settings-locale-vi').click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
      await expect(page.getByRole('heading', { level: 1 })).toContainText(vi.settings.title)
      await expect(localeToggle).toHaveText('VI')

      await page.goto('/', { timeout: 30000 })
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
      await expect(page.locator(`button[aria-label="${vi.home.newPresentation}"]`)).toBeVisible()
      await page.getByTestId('home-new-presentation-btn').click()

      const modal = page.getByRole('dialog')
      await expect(modal.getByRole('heading', { name: vi.home.createModal.title })).toBeVisible()
      await expect(modal.getByLabel(vi.home.createModal.titleLabel)).toBeVisible()
      await expect(modal.getByPlaceholder(vi.home.createModal.titlePlaceholder)).toBeVisible()
      await expect(modal.getByText(vi.home.createModal.startFrom)).toBeVisible()
      await expect(
        modal.getByRole('button', { name: vi.home.createModal.blank, exact: true })
      ).toBeVisible()
      await expect(modal.getByLabel(vi.home.createModal.theme)).toBeVisible()
      await expect(modal.getByLabel(vi.home.createModal.transition)).toBeVisible()
      await expect(modal.getByRole('button', { name: vi.home.createModal.cancel })).toBeVisible()

      await modal.getByLabel(vi.home.createModal.titleLabel).fill('VI E2E Authoring')
      await modal.getByRole('button', { name: vi.home.createModal.create, exact: true }).click()
      await page.waitForURL(/\/editor\/([^/?#]+)/, { timeout: 30000 })
      createdId = new URL(page.url()).pathname.split('/editor/')[1]

      const editor = new EditorPage(page)
      await editor.waitForReady()
      await expect(localeToggle).toHaveText('VI')
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi')

      const viTabEntries = [
        ['home', vi.ribbon.tabs.home],
        ['insert', vi.ribbon.tabs.insert],
        ['design', vi.ribbon.tabs.design],
        ['transitions', vi.ribbon.tabs.transitions],
        ['animations', vi.ribbon.tabs.animations],
        ['view', vi.ribbon.tabs.view],
      ]
      for (const [id, label] of viTabEntries) {
        await expect(page.getByTestId(`ribbon-tab-${id}`)).toHaveAccessibleName(label)
      }

      await expect(page.getByRole('navigation', { name: vi.slidePanel.slides })).toBeVisible()
      await expect(page.locator('.add-slide-btn')).toContainText(vi.slidePanel.addSlide)

      const propsPanel = page.getByRole('complementary', { name: vi.properties.panelLabel })
      await expect(propsPanel).toBeVisible()
      await expect(propsPanel).toContainText(vi.properties.selectionPane)
      await expect(propsPanel).toContainText(vi.properties.speakerNotes)

      await page.getByTestId('ribbon-file-menu-trigger').click()
      const filePopup = page.locator('[data-ribbon-popup="file-menu"]')
      await expect(filePopup).toBeVisible()
      await expect(
        filePopup.getByRole('menuitem', { name: vi.ribbon.file.openProject })
      ).toBeVisible()
      await expect(
        filePopup.getByRole('menuitem', { name: vi.ribbon.file.exportPdf })
      ).toBeVisible()
      await expect(
        filePopup.getByRole('menuitem', { name: vi.ribbon.file.versionHistory })
      ).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(filePopup).toHaveCount(0)

      for (const [, label] of viTabEntries) {
        const metrics = await editor.getRibbonLayoutMetrics(label)
        expect(metrics, `${label} layout metrics`).not.toBeNull()
        expect(metrics.panel.hasHorizontalOverflow, `${label} horizontal overflow`).toBe(false)
        expect(metrics.clippedControls, `${label} clipped controls`).toHaveLength(0)
        expect(metrics.overlaps, `${label} overlapping controls`).toHaveLength(0)
        expectNoRowVerticalOverflow(metrics, label)
      }

      const pageFits = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
      expect(pageFits).toBe(true)

      await localeToggle.click()
      await expect(localeToggle).toHaveText('EN')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await expect(page.getByRole('tab', { name: en.ribbon.tabs.home })).toBeVisible()
      await expect(
        page.getByRole('complementary', { name: en.properties.panelLabel })
      ).toBeVisible()
    } finally {
      if (createdId) {
        await apiDeletePresentation(request, createdId)
      }
    }
  })
})
