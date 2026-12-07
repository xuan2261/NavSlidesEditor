import fs from 'node:fs'
import path from 'node:path'
import { chromium, expect } from '@playwright/test'
import shared from 'revealjs-shared'
import { apiCreatePresentation, apiUpdatePresentation } from '../fixtures/test-fixtures.js'

const { textHash, createDefaultGameConfig } = shared

export function findChromiumExecutable() {
  if (fs.existsSync(chromium.executablePath())) return undefined
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/ms-playwright'
  const dirs = fs.existsSync(root) ? fs.readdirSync(root) : []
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

export async function createMultilingualLiveDeck(request) {
  const pres = await apiCreatePresentation(request, 'Live Viewer i18n E2E')
  const s1 = '<p>English Slide One</p>'
  const s2 = '<p>English Slide Two</p>'
  const note = 'Secret slide 1 notes'
  const slide = (id, elId, en, vi, fr, color, extra = {}) => ({
    id,
    notes: '',
    ...extra,
    background: { type: 'color', color },
    elements: [
      {
        id: elId,
        type: 'text',
        x: 80,
        y: 100,
        width: 760,
        height: 80,
        content: en,
        i18n: {
          vi: { content: { t: vi, s: textHash(en) } },
          fr: { content: { t: fr, s: textHash(en) } },
        },
      },
    ],
  })
  await apiUpdatePresentation(request, pres.id, {
    lang: 'en',
    languages: ['vi', 'fr'],
    slides: [
      slide('s1', 't1', s1, '<p>Xin chao Mot</p>', '<p>Bonjour Un</p>', '#0f172a', {
        notes: note,
        i18n: { vi: { notes: { t: 'Ghi chu Mat', s: textHash(note) } } },
      }),
      slide('s2', 't2', s2, '<p>Xin chao Hai</p>', '<p>Bonjour Deux</p>', '#1e1e2e'),
    ],
  })
  return pres
}

export async function createModerationWordCloudDeck(request) {
  const pres = await apiCreatePresentation(request, 'Live Word Cloud Moderation E2E')
  const config = {
    ...createDefaultGameConfig('word-cloud'),
    prompt: 'Moderation check',
    moderationRequired: true,
    maxSubmissionsPerPlayer: 5,
    maxPhraseLength: 40,
    displayLimit: 50,
  }
  await apiUpdatePresentation(request, pres.id, {
    slides: [
      {
        id: 's-wc',
        background: { type: 'color', color: '#111827' },
        elements: [
          {
            id: 'wc-mod',
            type: 'game',
            gameType: 'word-cloud',
            x: 40,
            y: 40,
            width: 900,
            height: 620,
            'word-cloud': config,
          },
        ],
      },
    ],
  })
  return pres
}

export async function openPresenterContext(browser, baseURL, presId, roomCode, token) {
  const context = await browser.newContext({ baseURL })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto('about:blank')
    await page.evaluate(
      ({ c, t }) => {
        window.name = JSON.stringify({ roomCode: c, presenterToken: t })
      },
      { c: roomCode, t: token }
    )
    await page.goto(`/api/presentations/${presId}/present?live=${roomCode}`)
    return { context, page, errors }
  } catch (err) {
    await context.close().catch(() => undefined)
    throw err
  }
}

export async function viewerFrameSlideIndex(viewerPage) {
  const handle = await viewerPage.locator('iframe[title="Live Presentation"]').elementHandle()
  const frame = await handle?.contentFrame()
  if (!frame) return null
  return frame.evaluate(() => (window.Reveal?.isReady?.() ? window.Reveal.getIndices?.().h : null))
}

export async function waitRoomJoined(request, roomCode) {
  await expect
    .poll(async () => {
      const res = await request.get(`/api/live/room/${roomCode}`)
      if (!res.ok()) return false
      const room = await res.json()
      return room.exists === true && room.hasPresenter === true && room.viewersCount === 1
    })
    .toBe(true)
}

export async function cleanupRoom(request, roomCode, presenterToken) {
  if (!roomCode) return
  try {
    await request.delete(`/api/live/room/${roomCode}`, {
      headers: { Authorization: `Bearer ${presenterToken}` },
    })
  } catch {
    /* ignore cleanup errors */
  }
}

export async function readHostGameAuth(hostPage, presId, roomCode, gameId) {
  if (!hostPage || !gameId) return null
  try {
    return await hostPage.evaluate(
      ([id, code, gid]) => {
        const capKey = `navslides-game-host-capabilities:${JSON.stringify([id, code])}`
        const caps = JSON.parse(sessionStorage.getItem(capKey) || '{}')
        const st = JSON.parse(
          sessionStorage.getItem(`navslides-game-host-state:${id}:${gid}`) || '{}'
        )
        return { hostCapability: caps[gid] || null, playerId: st.playerId || null }
      },
      [presId, roomCode, gameId]
    )
  } catch {
    return null
  }
}

export async function deleteGameRoom(request, gameId, auth) {
  if (!gameId || !auth?.hostCapability) return
  try {
    const actor = {
      playerId: auth.playerId || 'e2e-cleanup-host',
      playerName: 'Presenter',
      role: 'host',
      socketId: 'e2e-cleanup-sock',
      hostCapability: auth.hostCapability,
    }
    const idParam = encodeURIComponent(gameId)
    const joinRes = await request.post(`/api/games/${idParam}/join`, { data: actor })
    if (!joinRes.ok()) return
    const { sessionToken, roomInstanceId, generation, roundId } = await joinRes.json()
    await request.delete(`/api/games/${idParam}`, {
      data: {
        ...actor,
        sessionToken,
        gameId,
        roomInstanceId,
        generation,
        roundId,
        commandId: `e2e-del-${Date.now()}`,
      },
    })
  } catch {
    /* ignore cleanup errors */
  }
}
