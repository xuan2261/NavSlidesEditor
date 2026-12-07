import { test, expect } from '@playwright/test'
import { apiDeletePresentation } from '../fixtures/test-fixtures.js'
import { capturePackets } from './education-release-packets.js'
import {
  cleanupRoom,
  createModerationWordCloudDeck,
  createMultilingualLiveDeck,
  findChromiumExecutable,
  openPresenterContext,
  viewerFrameSlideIndex,
  waitRoomJoined,
} from './multilingual-and-moderation-helpers.js'

const fallbackExe = findChromiumExecutable()
if (fallbackExe) test.use({ video: 'off', launchOptions: { executablePath: fallbackExe } })

test.describe('Multi-context live viewer i18n and word-cloud moderation', () => {
  test('set-viewer-lang switches viewer language live without leaking notes or altering presenter', async ({
    browser,
    request,
    baseURL,
  }) => {
    const pres = await createMultilingualLiveDeck(request)
    const { roomCode, presenterToken } = await (await request.post('/api/live/room')).json()
    let presenter, viewerCtx
    try {
      presenter = await openPresenterContext(browser, baseURL, pres.id, roomCode, presenterToken)
      viewerCtx = await browser.newContext({ baseURL })
      const viewerPage = await viewerCtx.newPage()
      const viewerErrors = []
      viewerPage.on('pageerror', (err) => viewerErrors.push(err.message))
      await viewerPage.goto(`/live/${roomCode}`)
      await waitRoomJoined(request, roomCode)
      await expect
        .poll(() => presenter.page.evaluate(() => window.Reveal?.isReady?.() === true))
        .toBe(true)

      const select = viewerPage.getByTestId('live-viewer-lang-select')
      await expect(select).toBeVisible()
      const langs = await select.locator('option').evaluateAll((els) => els.map((o) => o.value))
      expect(langs).toEqual(['', 'vi', 'fr'])

      const frame = viewerPage.frameLocator('iframe[title="Live Presentation"]')
      const viewerSlide = frame.locator('.reveal .slides > section.present')
      await expect(frame.locator('html')).toHaveAttribute('lang', 'en')
      await expect(viewerSlide).toContainText('English Slide One')
      await expect(frame.locator('aside.notes')).toHaveCount(0)

      await select.selectOption('vi')
      await expect(frame.locator('html')).toHaveAttribute('lang', 'vi')
      await expect(viewerSlide).toContainText('Xin chao Mot')
      await expect(frame.locator('.reveal')).not.toContainText('English Slide One')
      await expect(frame.locator('aside.notes')).toHaveCount(0)
      await expect(frame.locator('body')).not.toContainText('Secret slide 1 notes')
      await expect(frame.locator('body')).not.toContainText('Ghi chu Mat')
      await expect(presenter.page.locator('html')).toHaveAttribute('lang', 'en')
      await expect(presenter.page.locator('.reveal .slides > section.present')).toContainText(
        'English Slide One'
      )

      await presenter.page.bringToFront()
      await presenter.page.locator('body').focus()
      await presenter.page.keyboard.press('ArrowRight')
      await expect
        .poll(() => presenter.page.evaluate(() => window.Reveal?.getIndices?.().h))
        .toBe(1)
      await expect.poll(() => viewerFrameSlideIndex(viewerPage)).toBe(1)
      await expect(viewerSlide).toContainText('Xin chao Hai')

      await select.selectOption('fr')
      await expect(frame.locator('html')).toHaveAttribute('lang', 'fr')
      await expect(viewerSlide).toContainText('Bonjour Deux')
      await select.selectOption('')
      await expect(frame.locator('html')).toHaveAttribute('lang', 'en')
      await expect(viewerSlide).toContainText('English Slide Two')
      expect([...presenter.errors, ...viewerErrors]).toEqual([])
    } finally {
      await cleanupRoom(request, roomCode, presenterToken)
      await presenter?.context.close()
      await viewerCtx?.close()
      await apiDeletePresentation(request, pres.id)
    }
  })

  test('word-cloud moderation keeps pendingEntries host-only across approve, reject, and CSV', async ({
    browser,
    request,
    baseURL,
  }) => {
    const pres = await createModerationWordCloudDeck(request)
    const { roomCode, presenterToken } = await (await request.post('/api/live/room')).json()
    let host, playerCtx
    try {
      host = await openPresenterContext(browser, baseURL, pres.id, roomCode, presenterToken)
      const root = host.page.locator('[data-ns-element-id="wc-mod"]').first()
      const link = root.locator('[data-ns-learner-join]')
      await expect(link).toHaveAttribute('href', /game\/join\?gameId=/)
      const joinUrl = new URL(await link.getAttribute('href'), host.page.url())
      const gameId = joinUrl.searchParams.get('gameId')

      playerCtx = await browser.newContext({ baseURL })
      const playerPage = await playerCtx.newPage()
      const playerErrors = []
      const wire = capturePackets(playerPage)
      playerPage.on('pageerror', (err) => playerErrors.push(err.message))
      await playerPage.goto(joinUrl.href)
      await playerPage.getByPlaceholder('e.g. Minh or Team Red').fill('Alice')
      await playerPage.getByRole('button', { name: 'Join game' }).click()
      await expect(
        playerPage.getByRole('status').filter({ hasText: /Waiting for the host/ })
      ).toBeVisible()

      await root.locator('[data-ns-command="startWordCloud"]').click()
      const input = playerPage.getByRole('textbox', { name: /Your word or phrase/ })
      const submit = playerPage.getByRole('button', { name: 'Submit word' })
      await expect(input).toBeEnabled()
      await input.fill('Visible Idea')
      await submit.click()
      await expect(playerPage.getByText('1 / 5 submissions', { exact: true })).toBeVisible()
      await input.fill('Hidden Idea')
      await submit.click()
      await expect(playerPage.getByText('2 / 5 submissions', { exact: true })).toBeVisible()

      const queue = host.page.getByTestId('word-cloud-moderation-queue')
      const words = playerPage.getByRole('list').first().getByRole('listitem')
      await expect(queue).toContainText('visible idea')
      await expect(queue).toContainText('hidden idea')
      await expect(words).toHaveCount(0)
      await expect(playerPage.locator('body')).not.toContainText(/visible idea|hidden idea/i)
      await Promise.all([...wire.pending])
      const wcPackets = wire.incoming.filter((p) => p.data?.wordCloud)
      expect(wcPackets.length).toBeGreaterThan(0)
      for (const pkt of wcPackets) {
        expect(pkt.data.wordCloud.pendingEntries).toBeUndefined()
        expect(pkt.data.wordCloud.entries).toEqual([])
      }

      await queue.getByRole('button', { name: 'Approve visible idea' }).click()
      await expect(words).toHaveText(['visible idea (1)'])
      await expect(queue).not.toContainText('visible idea')
      await expect(queue).toContainText('hidden idea')
      await Promise.all([...wire.pending])
      expect(wire.incoming.every((p) => p.data?.wordCloud?.pendingEntries === undefined)).toBe(true)

      await queue.getByRole('button', { name: 'Reject hidden idea' }).click()
      await expect(queue).toHaveCount(0)
      await expect(words).toHaveText(['visible idea (1)'])
      await expect(playerPage.locator('body')).not.toContainText(/hidden idea/i)

      const cap = await host.page.evaluate(
        ([id, code, gid]) =>
          JSON.parse(
            sessionStorage.getItem(
              `navslides-game-host-capabilities:${JSON.stringify([id, code])}`
            ) || '{}'
          )[gid],
        [pres.id, roomCode, gameId]
      )
      expect(cap).toBeTruthy()
      expect((await request.get(`/api/games/${gameId}/results.csv`)).status()).toBe(403)
      const csvRes = await request.get(`/api/games/${gameId}/results.csv`, {
        headers: { 'x-host-capability': cap },
      })
      expect(csvRes.status()).toBe(200)
      const csv = await csvRes.text()
      expect(csv).toMatch(/,word,visible idea,1,approved,/)
      expect(csv).toMatch(/,word,hidden idea,1,rejected,/)
      expect([...host.errors, ...playerErrors, ...wire.errors]).toEqual([])
    } finally {
      await cleanupRoom(request, roomCode, presenterToken)
      await host?.context.close()
      await playerCtx?.close()
      await apiDeletePresentation(request, pres.id)
    }
  })
})
