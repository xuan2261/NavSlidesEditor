import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..')
// HomePage.jsx was split into pages/home/* — scan the page plus its modules.
const HOME_SOURCE = [
  'HomePage.jsx',
  ...fs
    .readdirSync(path.join(REPO_ROOT, 'client', 'src', 'pages', 'home'))
    .filter((f) => /\.(js|jsx)$/.test(f))
    .map((f) => path.join('home', f)),
]
  .map((f) => fs.readFileSync(path.join(REPO_ROOT, 'client', 'src', 'pages', f), 'utf8'))
  .join('\n')

const en = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'client', 'src', 'locales', 'en.json'), 'utf8')
)

describe('home dashboard card semantics', () => {
  it('uses a dedicated open button for presentation grid cards instead of nested interactive role buttons', () => {
    const hasLiteralOpen = HOME_SOURCE.includes('aria-label={`Open ${pres.title ||')
    const hasLocalizedOpen =
      HOME_SOURCE.includes("aria-label={t('home.views.presentations.openPresentation'") &&
      en.home.views.presentations.openPresentation === 'Open {{title}}'
    expect(hasLiteralOpen || hasLocalizedOpen).toBe(true)
    expect(HOME_SOURCE).toContain('<article')
    expect(HOME_SOURCE).not.toContain(
      'className={`${DASHBOARD_CARD_CLASS} flex h-full cursor-pointer flex-col`}\n                            role="button"'
    )
  })
})
