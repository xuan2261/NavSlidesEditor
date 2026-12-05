import { expect } from '@playwright/test'
import { playQuiz, playClassroom } from './release-quiz-interactions.js'
import { playUtility } from './release-utility-interactions.js'
import { playRoundGame } from './release-round-interactions.js'
import { playQuestionRound } from './release-question-round-interactions.js'

async function playDuelQuiz(root, config) {
  await expect(root).toHaveAttribute('data-duel-phase', 'SETUP')
  await root.locator('[data-ns-command="start"]').click()
  await expect(root).toHaveAttribute('data-duel-phase', 'INTRO')
  await root.locator('[data-ns-command="begin-turn"]').click()

  const allQuestions = [...(config.questions || []), ...(config.reserveQuestions || [])]
  const maxTurns = allQuestions.length + 2
  const team0Id = config.teams[0].id

  for (let turn = 0; turn < maxTurns; turn++) {
    const phase = await root.getAttribute('data-duel-phase')
    if (phase === 'GAME_OVER' || phase === 'SUMMARY') break

    await expect(root).toHaveAttribute('data-duel-phase', 'TURN_START')
    await root.locator('[data-ns-command="show-question"]').click()
    await expect(root).toHaveAttribute('data-duel-phase', 'QUESTION')

    const promptText = (await root.locator('.ns-duel-prompt').textContent())?.trim() || ''
    const question = allQuestions.find((q) => q.prompt.trim() === promptText)
    const isTeam0Active =
      (await root.locator(`[data-duel-team-id="${team0Id}"]`).getAttribute('data-duel-active')) ===
      'true'

    let optionId = null
    if (question) {
      const correctId = question.answerKey?.optionId
      optionId = isTeam0Active
        ? correctId
        : question.options.find((opt) => opt.id !== correctId)?.id || correctId
    }

    if (optionId) {
      await root.locator(`[data-ns-command="answer"][data-option-id="${optionId}"]`).click()
    } else {
      await root.locator('[data-ns-command="answer"]').first().click()
    }

    await expect(root).toHaveAttribute('data-duel-phase', 'REVEAL')
    await expect(root.locator('[data-duel-explanation="true"]')).toBeVisible()
    await root.locator('[data-ns-command="continue"]').click()

    await expect(root).toHaveAttribute('data-duel-phase', 'ATTACK')
    await root.locator('[data-ns-command="finish-attack"]').click()
  }

  await expect(root).toHaveAttribute('data-duel-phase', 'GAME_OVER')
  await expect(root.locator('[data-duel-winner="true"]')).toContainText(config.teams[0].name)
  await root.locator('[data-ns-command="show-summary"]').click()
  await expect(root).toHaveAttribute('data-duel-phase', 'SUMMARY')
  expect(await root.locator('.ns-duel-summary-table tbody tr').count()).toBeGreaterThan(0)
  const completed = await root.innerText()

  await root.locator('[data-ns-command="reset"]').click()
  await expect(root).toHaveAttribute('data-duel-phase', 'SETUP')
  await expect(root.locator('[data-ns-command="start"]')).toBeVisible()
  for (const team of config.teams) {
    await expect(root.locator(`[data-duel-hp="${team.id}"]`)).toHaveText(
      `${config.hp} / ${config.hp} HP`
    )
  }
  return { completed, reset: await root.innerText() }
}

export async function completeGame(root, type, config) {
  await expect(root).toBeVisible()
  if (type === 'quiz') return playQuiz(root, config)
  if (type === 'duel-quiz') return playDuelQuiz(root, config)
  if (['poll', 'word-cloud', 'matching'].includes(type)) return playClassroom(root, type, config)
  if (['relay-race', 'trivia-champ', 'scattergories'].includes(type))
    return playRoundGame(root, type, config)
  if (['hot-potato', 'four-corners', 'jeopardy'].includes(type))
    return playQuestionRound(root, type, config)
  return playUtility(root, type, config)
}
