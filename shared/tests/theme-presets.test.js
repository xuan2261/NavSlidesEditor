import { describe, it, expect } from 'vitest'
import {
  BASE_REVEAL_THEME_PRESET_IDS,
  THEME_PRESETS,
  getDesignTokensForRevealTheme,
  getThemePreset,
} from '../src/theme-presets.js'
import { COLOR_KEYS } from '../src/design-tokens.js'

// The 11 reveal themes the editor's ThemeGallery exposes.
const KNOWN_REVEAL_THEMES = new Set([
  'black',
  'white',
  'league',
  'beige',
  'night',
  'serif',
  'simple',
  'solarized',
  'blood',
  'moon',
  'dracula',
])

describe('theme-presets', () => {
  it('exposes exactly 41 presets (>= 35)', () => {
    expect(THEME_PRESETS.length).toBeGreaterThanOrEqual(35)
    expect(THEME_PRESETS).toHaveLength(41)
  })

  it('every preset id is unique', () => {
    const ids = THEME_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('every preset has id, label, category, tokens, revealTheme', () => {
    for (const p of THEME_PRESETS) {
      expect(p.id, `${p.id} id`).toBeTypeOf('string')
      expect(p.label, `${p.id} label`).toBeTruthy()
      expect(p.category, `${p.id} category`).toBeTruthy()
      expect(p.tokens, `${p.id} tokens`).toBeTypeOf('object')
      expect(p.revealTheme, `${p.id} revealTheme`).toBeTruthy()
    }
  })

  it('every preset tokens validate against the Phase-1 token contract', () => {
    for (const p of THEME_PRESETS) {
      // 6 colors
      for (const key of COLOR_KEYS) {
        expect(p.tokens.colors[key], `${p.id}.colors.${key}`).toBeTruthy()
      }
      // 2 fonts
      expect(p.tokens.fonts.heading, `${p.id}.fonts.heading`).toBeTruthy()
      expect(p.tokens.fonts.body, `${p.id}.fonts.body`).toBeTruthy()
      // radius + spacingScale numbers
      expect(p.tokens.radius, `${p.id}.radius`).toBeTypeOf('number')
      expect(p.tokens.spacingScale, `${p.id}.spacingScale`).toBeTypeOf('number')
    }
  })

  it('every color value is a plausible CSS color (hex / rgb / hsl)', () => {
    const colorRe = /^(#[0-9a-fA-F]{3,8}|rgba?\(.+\)|hsla?\(.+\))$/
    for (const p of THEME_PRESETS) {
      for (const key of COLOR_KEYS) {
        expect(colorRe.test(p.tokens.colors[key]), `${p.id}.${key}=${p.tokens.colors[key]}`).toBe(
          true
        )
      }
    }
  })

  it('every revealTheme is a known reveal theme', () => {
    for (const p of THEME_PRESETS) {
      expect(KNOWN_REVEAL_THEMES.has(p.revealTheme), `${p.id} -> ${p.revealTheme}`).toBe(true)
    }
  })

  it('includes zero-CDN datum and latent presets with exact design tokens', () => {
    const datum = getThemePreset('datum')
    expect(datum).toEqual({
      id: 'datum',
      label: 'Datum CAD',
      category: 'corporate',
      revealTheme: 'white',
      tokens: {
        colors: {
          bg: '#f2f4f3',
          surface: '#e7ebed',
          accent: '#c63a2c',
          accent2: '#1f5aa6',
          text: '#18212b',
          muted: '#5d6974',
        },
        fonts: {
          heading: '"Segoe UI", "Open Sans", system-ui, sans-serif',
          body: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        },
        radius: 2,
        spacingScale: 1,
      },
    })

    const latent = getThemePreset('latent')
    expect(latent).toEqual({
      id: 'latent',
      label: 'Latent Dark',
      category: 'developer',
      revealTheme: 'black',
      tokens: {
        colors: {
          bg: '#0d1117',
          surface: '#151c26',
          accent: '#f28e2b',
          accent2: '#3fb6a8',
          text: '#eef3f8',
          muted: '#8d99a6',
        },
        fonts: {
          heading: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
          body: '"Segoe UI", "Open Sans", system-ui, sans-serif',
        },
        radius: 6,
        spacingScale: 1,
      },
    })
  })

  it('contains zero external CDN URLs across all 41 preset fonts and colors', () => {
    const externalUrlRe = /https?:\/\/|fonts\.googleapis\.com|fonts\.gstatic\.com|@import/i
    for (const p of THEME_PRESETS) {
      expect(p.tokens.fonts.heading, `${p.id}.fonts.heading`).not.toMatch(externalUrlRe)
      expect(p.tokens.fonts.body, `${p.id}.fonts.body`).not.toMatch(externalUrlRe)
      for (const key of COLOR_KEYS) {
        expect(p.tokens.colors[key], `${p.id}.colors.${key}`).not.toMatch(externalUrlRe)
      }
    }
  })

  it('getThemePreset returns the preset by id, or null', () => {
    const first = THEME_PRESETS[0]
    expect(getThemePreset(first.id)).toBe(first)
    expect(getThemePreset('does-not-exist')).toBe(null)
  })

  it('maps base reveal themes to matching design tokens', () => {
    for (const theme of KNOWN_REVEAL_THEMES) {
      expect(BASE_REVEAL_THEME_PRESET_IDS[theme], `${theme} mapping`).toBeTruthy()
      expect(getDesignTokensForRevealTheme(theme)?.colors?.bg, `${theme} bg token`).toBeTruthy()
    }
    expect(getDesignTokensForRevealTheme('missing-theme')).toBeUndefined()
  })
})
