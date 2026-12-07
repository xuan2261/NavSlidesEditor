import fs from 'node:fs'
import path from 'node:path'
import { chromium, expect } from '@playwright/test'
import shared from 'revealjs-shared'

const {
  buildGanttMermaidPreset,
  buildRayOpticsEmbed,
  buildImageCompareEmbed,
  buildMusicNotationEmbed,
} = shared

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

export function buildOfflineVisualsSlides() {
  return [
    {
      id: 'slide-offline-1',
      notes: '',
      background: { type: 'color', color: '#0f172a' },
      elements: [
        {
          id: 'el-latex-tabular',
          type: 'latex',
          x: 20,
          y: 20,
          width: 290,
          height: 230,
          content:
            '\\begin{tabular}{|l|r|}\\hline Metric & Value \\\\ \\hline $x^2$ & 42 \\\\ \\hline\\end{tabular}',
        },
        {
          id: 'el-chart-wf',
          type: 'chart',
          chartType: 'bar',
          waterfall: true,
          horizontal: true,
          x: 330,
          y: 20,
          width: 290,
          height: 230,
          chartData: {
            labels: ['Start', 'Gain', 'Cost', 'Total'],
            datasets: [{ label: 'Cash', data: [100, 40, -20, 120] }],
          },
        },
        {
          id: 'preset-gantt',
          x: 640,
          y: 20,
          ...buildGanttMermaidPreset({ width: 290, height: 230 }),
        },
        {
          id: 'preset-ray',
          x: 20,
          y: 270,
          ...buildRayOpticsEmbed({ width: 290, height: 230 }),
        },
        {
          id: 'preset-compare',
          x: 330,
          y: 270,
          ...buildImageCompareEmbed({ mode: 'compare', width: 290, height: 230 }),
        },
        {
          id: 'preset-music',
          x: 640,
          y: 270,
          ...buildMusicNotationEmbed({ width: 290, height: 230 }),
        },
      ],
    },
  ]
}

export async function runWordCloudCsvFormulaEscapeCheck(request) {
  const gameId = `e2e-wc-${Date.now()}`
  const created = await (
    await request.post('/api/games', {
      data: { gameId, gameType: 'word-cloud', options: { prompt: 'Safety check' } },
    })
  ).json()
  const hostActor = {
    playerId: 'host',
    socketId: 'host-sock',
    playerName: 'Host',
    role: 'host',
    hostCapability: created.hostCapability,
  }
  const hostJoin = await (
    await request.post(`/api/games/${gameId}/join`, { data: hostActor })
  ).json()
  const playerActor = {
    playerId: 'learner',
    socketId: 'learner-sock',
    playerName: 'Learner',
    role: 'player',
  }
  const playerJoin = await (
    await request.post(`/api/games/${gameId}/join`, { data: playerActor })
  ).json()
  let env = {
    gameId,
    roomInstanceId: created.roomInstanceId,
    generation: created.generation,
    roundId: created.roundId,
  }
  try {
    const startRes = await request.post(`/api/games/${gameId}/command`, {
      data: {
        ...hostActor,
        sessionToken: hostJoin.sessionToken,
        event: 'game-word-cloud-start',
        ...env,
        commandId: 'wc-start-1',
      },
    })
    expect(startRes.status()).toBe(200)
    const started = await startRes.json()
    expect(started.accepted).toBe(true)
    env = {
      gameId,
      roomInstanceId: started.roomInstanceId,
      generation: started.generation,
      roundId: started.roundId,
    }
    const submitRes = await request.post(`/api/games/${gameId}/command`, {
      data: {
        ...playerActor,
        sessionToken: playerJoin.sessionToken,
        event: 'game-word-cloud-submit',
        ...env,
        commandId: 'wc-submit-1',
        text: '=SUM(1,2)',
      },
    })
    expect(submitRes.status()).toBe(200)
    expect((await submitRes.json()).accepted).toBe(true)
    const csvRes = await request.get(`/api/games/${gameId}/results.csv`, {
      headers: { 'x-host-capability': created.hostCapability },
    })
    expect(csvRes.status()).toBe(200)
    expect(csvRes.headers()['content-type']).toContain('text/csv')
    expect(await csvRes.text()).toMatch(/"'=sum\(1,2\)"/i)
  } finally {
    await request.delete(`/api/games/${gameId}`, {
      data: {
        ...hostActor,
        sessionToken: hostJoin.sessionToken,
        ...env,
        commandId: 'wc-delete-1',
      },
    })
  }
}
