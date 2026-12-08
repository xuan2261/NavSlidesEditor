import { expect } from '@playwright/test'
import { deckWith, gameFixture } from './release-game-fixtures.js'

const PNG_PREFIX = 'data:image/png;base64,'
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function desktopRasterDeck() {
  const box = (x, y, width, height) => ({ x, y, width, height })
  const curve = { x1: 10, y1: 160, x2: 250, y2: 160, cx: 130, cy: 20, stroke: '#ff00ff' }
  const latex = {
    id: 'el-latex',
    type: 'latex',
    ...box(40, 40, 240, 80),
    content: 'x^2 + y^2 = r^2',
    textColor: '#111827',
    fontSize: 24,
  }
  const html = {
    id: 'el-html',
    type: 'html',
    ...box(40, 140, 240, 80),
    content: '<div style="padding:8px;background:#e0e7ff;color:#1e293b">Raster HTML</div>',
  }
  const game = { ...gameFixture('quiz'), id: 'el-game', ...box(340, 40, 580, 460) }
  const line = {
    id: 'el-line',
    type: 'line',
    ...box(40, 260, 260, 180),
    ...curve,
    strokeWidth: 8,
    rotation: 10,
  }
  return deckWith([latex, html, game, line], 'desktop-raster-slide')
}

export function assertRasterPngs(body, expectedIds) {
  expect(body && typeof body.rasters === 'object' && body.rasters !== null).toBe(true)
  for (const id of expectedIds) {
    const uri = body.rasters[id]
    expect(typeof uri === 'string' && uri.startsWith(PNG_PREFIX), `missing PNG for ${id}`).toBe(
      true
    )
    const buf = Buffer.from(uri.slice(PNG_PREFIX.length), 'base64')
    expect(buf.length, `empty PNG for ${id}`).toBeGreaterThan(64)
    expect([...buf.subarray(0, 8)], `PNG header mismatch for ${id}`).toEqual(PNG_MAGIC)
  }
}
