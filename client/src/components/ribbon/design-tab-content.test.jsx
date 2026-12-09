// Issues #4 + #5: Design tab Footer toggle uses PanelBottom; the 4 SIZE_PRESETS
// preset buttons each render a distinct Lucide icon; Kiosk-mode keeps
// MonitorSmartphone (orphan ok).

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import en from '../../locales/en.json'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FILE = path.resolve(HERE, 'design-tab-content.jsx')

function getSection(content, literalLabel, key) {
  const literalIdx = content.indexOf(`label="${literalLabel}"`)
  const i18nIdx = content.indexOf(`label={t('${key}')}`)
  const start = literalIdx >= 0 ? literalIdx : i18nIdx
  expect(start, `section ${literalLabel} (${key}) should exist`).toBeGreaterThan(0)
  const end = content.indexOf('</RibbonSection>', start)
  expect(end).toBeGreaterThan(start)
  return content.slice(start, end)
}

describe('Design tab icon consistency', () => {
  it('Footer toggle uses PanelBottom', () => {
    const content = readFileSync(FILE, 'utf8')
    const section = getSection(content, 'Footer', 'ribbon.design.sections.footer')
    expect(en.ribbon.design.footer.toggleFooter).toBe('Toggle footer')
    const m = section.match(
      /aria-label=(?:"Toggle footer"|\{t\('ribbon\.design\.footer\.toggleFooter'\)\})[\s\S]*?<([A-Z][A-Za-z0-9]+)\s+size=\{14\}/
    )
    expect(m).toBeTruthy()
    expect(m[1]).toBe('PanelBottom')
  })

  it('SIZE_PRESETS map renders 4 distinct Lucide icons', () => {
    const content = readFileSync(FILE, 'utf8')
    const presetsBlock = content.match(/const SIZE_PRESETS = \[([\s\S]+?)\]/)
    expect(presetsBlock).toBeTruthy()
    const lines = presetsBlock[1]
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('{'))
    expect(lines.length).toBe(4)
    const icons = []
    for (const l of lines) {
      const m = l.match(/icon:\s*([A-Z][A-Za-z0-9]+)/)
      expect(m, `preset entry should have icon: ${l}`).toBeTruthy()
      icons.push(m[1])
    }
    expect(new Set(icons).size).toBe(4)
    expect(icons).toEqual(
      expect.arrayContaining(['Monitor', 'Square', 'MonitorPlay', 'MonitorSpeaker'])
    )
  })

  it('Kiosk-mode button keeps MonitorSmartphone (orphan ok)', () => {
    const content = readFileSync(FILE, 'utf8')
    expect(en.ribbon.design.navigation.toggleKiosk).toBe('Toggle kiosk mode')
    const m = content.match(
      /aria-label=(?:"Toggle kiosk mode"|\{t\('ribbon\.design\.navigation\.toggleKiosk'\)\})[\s\S]*?<([A-Z][A-Za-z0-9]+)\s+size=\{14\}/
    )
    expect(m).toBeTruthy()
    expect(m[1]).toBe('MonitorSmartphone')
  })

  it('Slide Size buttons render the per-preset icon, not a hard-coded MonitorSmartphone', () => {
    const content = readFileSync(FILE, 'utf8')
    const section = getSection(content, 'Slide Size', 'ribbon.design.sections.slideSize')
    expect(section).not.toMatch(/<MonitorSmartphone\s+size=\{12\}/)
    expect(section).toMatch(/<\w+\.icon\s+size=\{12\}/)
  })
})

describe('Design tab Navigation icon consistency', () => {
  function getNavigationSection(content) {
    return getSection(content, 'Navigation', 'ribbon.design.sections.navigation')
  }

  function extractNavButtons(section) {
    const re =
      /aria-label=(?:"(Toggle [^"]+)"|\{t\('ribbon\.design\.navigation\.([^']+)'\)\})[\s\S]*?<([A-Z][A-Za-z0-9]+)\s+size=\{14\}/g
    const out = []
    let m
    while ((m = re.exec(section)) !== null) {
      const label = m[1] || en.ribbon.design.navigation[m[2]]
      out.push({ label, icon: m[3] })
    }
    return out
  }

  function navIconByLabel(content) {
    return Object.fromEntries(
      extractNavButtons(getNavigationSection(content)).map((b) => [b.label, b.icon])
    )
  }

  it('Auto-advance uses Timer, not Navigation', () => {
    const byLabel = navIconByLabel(readFileSync(FILE, 'utf8'))
    expect(byLabel['Toggle auto-advance']).toBe('Timer')
  })

  it('Loop uses Repeat, not Layout', () => {
    const byLabel = navIconByLabel(readFileSync(FILE, 'utf8'))
    expect(byLabel['Toggle loop']).toBe('Repeat')
  })

  it('Presenter slide menu uses Menu, not Layout', () => {
    const byLabel = navIconByLabel(readFileSync(FILE, 'utf8'))
    expect(byLabel['Toggle presenter slide menu']).toBe('Menu')
  })

  it('no two Navigation buttons share an icon', () => {
    const icons = extractNavButtons(getNavigationSection(readFileSync(FILE, 'utf8'))).map(
      (b) => b.icon
    )
    expect(icons.length).toBeGreaterThanOrEqual(5)
    expect(new Set(icons).size).toBe(icons.length)
  })

  it('Layout glyph is no longer rendered anywhere in the Design tab', () => {
    const content = readFileSync(FILE, 'utf8')
    expect(content).not.toMatch(/<Layout\s+size=\{14\}/)
  })

  it('Presenter grid uses the Grid3x3 spelling shared by the rest of the codebase', () => {
    const section = getNavigationSection(readFileSync(FILE, 'utf8'))
    expect(section).toMatch(/<Grid3x3\s+size=\{14\}/)
    expect(section).not.toMatch(/<Grid3X3\s+size=\{14\}/)
  })
})
