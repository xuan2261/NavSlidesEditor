import {
  test,
  expect,
  apiGetPresentation,
  apiUpdatePresentation,
} from '../fixtures/test-fixtures.js'
import catalog from '../../../shared/src/education/presets/catalog.js'
import { EditorPage } from '../pages/editor-page.js'
import { deckWith, gameFixture } from './release-game-fixtures.js'
import { completeGame } from './release-game-interactions.js'
import { launchPresentPopup } from './present-offline-helpers.js'
import { downloadArtifact, freshPortable, selectGeneratedSlide } from './release-surfaces.js'

const pressKeys = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key)
}

async function withPresent(page, fn) {
  const { popup } = await launchPresentPopup(page)
  try {
    await popup.waitForFunction(() => window.Reveal?.isReady())
    await fn(popup)
  } finally {
    await popup.close()
  }
}

async function playTurnClick(root, optionId) {
  await expect(root).toHaveAttribute('data-duel-phase', 'TURN_START')
  await root.locator('[data-ns-command="show-question"]').click()
  await root.locator(`[data-ns-command="answer"][data-option-id="${optionId}"]`).click()
  await expect(root).toHaveAttribute('data-duel-phase', 'REVEAL')
  await root.locator('[data-ns-command="continue"]').click()
  await expect(root).toHaveAttribute('data-duel-phase', 'ATTACK')
  await root.locator('[data-ns-command="finish-attack"]').click()
}

test.describe('Duel Quiz classroom and offline E2E flows', () => {
  test('[cap:game.duel-quiz.present depth:behavior] [cap:game.duel-quiz.editor depth:persistence] Present flow covers DQ-03..06, DQ-10, DQ-12', async ({
    page,
    request,
    testPresentation,
  }) => {
    test.setTimeout(60000)
    const el = gameFixture('duel-quiz')
    const cfg = el['duel-quiz']
    cfg.secondsPerTurn = 5
    cfg.hardQuestionIds = ['duel-q2']
    cfg.questions.push(cfg.reserveQuestions.pop())
    cfg.reserveQuestions = []

    await apiUpdatePresentation(request, testPresentation.id, deckWith([el]))
    await new EditorPage(page).gotoPresentation(testPresentation.id)
    await withPresent(page, async (popup) => {
      await popup.emulateMedia({ reducedMotion: 'reduce' })
      const root = popup.locator(`[data-ns-game][data-ns-element-id="${el.id}"]`)
      await root.focus()
      for (const phase of ['INTRO', 'TURN_START', 'QUESTION']) {
        await popup.keyboard.press('Enter')
        await expect(root).toHaveAttribute('data-duel-phase', phase)
      }
      // Turn 1: DQ-03 normal -100 & DQ-06 REVEAL waits for manual Enter
      await popup.keyboard.press('1')
      await expect(root).toHaveAttribute('data-duel-phase', 'REVEAL')
      await expect(root.locator('[data-duel-explanation="true"]')).toHaveText(
        cfg.questions[0].feedback.explanation
      )
      await expect(root.locator('[data-ns-command="continue"]')).toBeVisible()
      await popup.keyboard.press('Enter')
      await expect(root.locator('[data-duel-damage="true"]')).toHaveText('-100 HP')
      await expect(root.locator('[data-duel-hp="team-b"]')).toHaveText('900 / 1000 HP')
      // Turn 2: DQ-03 hard -150 & DQ-05 Space pause/resume
      await pressKeys(popup, 'Enter', 'Enter')
      await expect(root.locator('[data-duel-hard="true"]')).toBeVisible()
      await popup.keyboard.press('Space')
      await expect(root.locator('[data-duel-timer="true"]')).toContainText('(Tạm dừng)')
      await expect(root.locator('[data-duel-choice-index="0"]')).toBeDisabled()
      await popup.keyboard.press('2')
      await expect(root).toHaveAttribute('data-duel-phase', 'QUESTION')
      await popup.keyboard.press('Space')
      await expect(root.locator('[data-duel-choice-index="1"]')).toBeEnabled()
      await pressKeys(popup, '2', 'Enter')
      await expect(root.locator('[data-duel-damage="true"]')).toHaveText('-150 HP')
      await expect(root.locator('[data-duel-hp="team-a"]')).toHaveText('850 / 1000 HP')
      // Turn 3: DQ-04 streak=2 combo x1.5 Double Strike (-150 HP)
      await pressKeys(popup, 'Enter', 'Enter', '1', 'Enter')
      await expect(root.locator('[data-duel-combo="true"]')).toHaveText('Double Strike')
      await expect(root.locator('[data-duel-damage="true"]')).toHaveText('-150 HP')
      // Turn 4: DQ-04 wrong resets streak
      await pressKeys(popup, 'Enter', 'Enter', '3', 'Enter')
      await expect(root.locator('[data-duel-damage="true"]')).toHaveText('0 HP')
      await expect(root.locator('[data-duel-streak="team-b"]')).toHaveCount(0)
      // Turn 5: DQ-05 timeout at 0s -> REVEAL -> GAME_OVER -> SUMMARY -> Replay
      await pressKeys(popup, 'Enter', 'Enter')
      await expect(root).toHaveAttribute('data-duel-phase', 'REVEAL', { timeout: 9000 })
      await expect(root.locator('.ns-duel-verdict')).toContainText('Hết giờ')
      await pressKeys(popup, 'Enter', 'Enter')
      await expect(root).toHaveAttribute('data-duel-phase', 'GAME_OVER')
      await popup.keyboard.press('Enter')
      await expect(root.locator('.ns-duel-summary-table tbody tr')).toHaveCount(5)
      await root.locator('[data-ns-command="replay"]').click()
      await expect(root).toHaveAttribute('data-duel-phase', 'INTRO')
      await expect(root.locator('[data-duel-hp="team-a"]')).toHaveText('1000 / 1000 HP')
      await expect(root.locator('[data-duel-hp="team-b"]')).toHaveText('1000 / 1000 HP')
    })
  })

  test('[cap:game.duel-quiz.present depth:behavior] DQ-09: KO and Sudden Death tie-breaker', async ({
    page,
    request,
    testPresentation,
  }) => {
    const koEl = { ...gameFixture('duel-quiz'), id: 'duel-ko' }
    koEl['duel-quiz'].hp = 200
    koEl['duel-quiz'].hardQuestionIds = ['duel-q1']
    koEl['duel-quiz'].reserveQuestions = []

    const sdEl = { ...gameFixture('duel-quiz'), id: 'duel-sd' }
    sdEl['duel-quiz'].hardQuestionIds = []
    const bg = { type: 'color', color: '#0f172a' }

    await apiUpdatePresentation(request, testPresentation.id, {
      title: 'Duel KO & Sudden Death',
      theme: 'black',
      transition: 'none',
      resolution: { width: 960, height: 540 },
      slides: [
        { id: 's-ko', background: bg, elements: [koEl] },
        { id: 's-sd', background: bg, elements: [sdEl] },
      ],
    })
    await new EditorPage(page).gotoPresentation(testPresentation.id)
    await withPresent(page, async (popup) => {
      const ko = popup.locator('[data-ns-game][data-ns-element-id="duel-ko"]')
      await ko.locator('[data-ns-command="start"]').click()
      await ko.locator('[data-ns-command="begin-turn"]').click()
      for (const opt of ['duel-q1-opt-1', 'duel-q2-opt-1', 'duel-q3-opt-1']) {
        await playTurnClick(ko, opt)
      }
      await expect(ko).toHaveAttribute('data-duel-phase', 'GAME_OVER')
      await expect(ko.locator('[data-duel-hp="team-b"]')).toHaveText('0 / 200 HP')

      await selectGeneratedSlide(popup, 1)
      const sd = popup.locator('[data-ns-game][data-ns-element-id="duel-sd"]')
      await sd.locator('[data-ns-command="start"]').click()
      await sd.locator('[data-ns-command="begin-turn"]').click()
      for (const opt of ['duel-q1-opt-1', 'duel-q2-opt-2', 'duel-q3-opt-2', 'duel-q4-opt-2']) {
        await playTurnClick(sd, opt)
      }
      await expect(sd).toContainText('Sudden Death')
      await playTurnClick(sd, 'duel-r1-opt-2')
      await expect(sd).toHaveAttribute('data-duel-phase', 'GAME_OVER')
      await expect(sd.locator('[data-duel-winner="true"]')).toContainText('Đội A')
    })
  })

  test('[cap:game.duel-quiz.file depth:export] [cap:preset.education-duel-quiz.editor depth:persistence] [cap:preset.education-duel-quiz.present depth:behavior] [cap:preset.education-duel-quiz.file depth:export] DQ-07 & DQ-11: preset roundtrip and offline export with zero external requests', async ({
    page,
    request,
    browser,
    testPresentation,
  }, testInfo) => {
    test.setTimeout(90000)
    const preset = catalog.EDUCATION_PRESETS.find((item) => item.id === 'education-duel-quiz')
    const { elements } = catalog.cloneEducationPreset(preset)
    await apiUpdatePresentation(request, testPresentation.id, deckWith(elements))
    const saved = (await apiGetPresentation(request, testPresentation.id)).slides[0].elements[0]
    expect(saved['duel-quiz']).toEqual(elements[0]['duel-quiz'])

    await new EditorPage(page).gotoPresentation(testPresentation.id)
    await withPresent(page, async (popup) => {
      const pRoot = popup.locator(`[data-ns-game][data-ns-element-id="${saved.id}"]`)
      await pRoot.locator('[data-ns-command="start"]').click()
      await expect(pRoot).toHaveAttribute('data-duel-phase', 'INTRO')
    })
    const htmlFile = await downloadArtifact(page, testInfo, 'Export HTML', 'duel-quiz-offline.html')
    const portable = await freshPortable(browser, htmlFile)
    try {
      const root = portable.page.locator(`[data-ns-game][data-ns-element-id="${saved.id}"]`)
      await completeGame(root, 'duel-quiz', saved['duel-quiz'])
      expect((await portable.inspectNetwork()).httpAttempts).toEqual([])
    } finally {
      await portable.context.close()
    }
  })
})
