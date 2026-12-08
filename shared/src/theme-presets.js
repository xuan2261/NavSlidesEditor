/**
 * Theme presets: design-token sets that drive theme-aware recoloring.
 *
 * Palette + typography VALUES are adapted from lewislulu/html-ppt-skill (MIT) and
 * other common editorial palettes, re-expressed in NavSlides' own token shape
 * (see shared/src/design-tokens.js). No upstream CSS is copied — only the data.
 * Attribution: see the repo-root NOTICE file.
 *
 * Each preset: { id, label, category, tokens: {colors, fonts, radius, spacingScale}, revealTheme }.
 * `revealTheme` is the closest existing reveal.js theme for non-tokenized chrome.
 */

const { THEME_PRESETS } = require('./theme-preset-catalog.js')

/** Look up a preset by id; returns null if not found. */
function getThemePreset(id) {
  return THEME_PRESETS.find((p) => p.id === id) || null
}

const BASE_REVEAL_THEME_PRESET_IDS = {
  black: 'minimal-dark',
  white: 'minimal-white',
  league: 'corporate-clean',
  beige: 'manuscript',
  sky: 'ocean-breeze',
  night: 'tokyo-night',
  serif: 'editorial-serif',
  simple: 'mono-paper',
  solarized: 'solarized-dark',
  blood: 'crimson-dark',
  moon: 'forest-calm',
  dracula: 'dracula',
}

const SUPPORTED_REVEAL_THEMES = Object.freeze(Object.keys(BASE_REVEAL_THEME_PRESET_IDS))

function getDesignTokensForRevealTheme(theme) {
  const presetId = BASE_REVEAL_THEME_PRESET_IDS[theme]
  return presetId ? getThemePreset(presetId)?.tokens : undefined
}

module.exports = {
  THEME_PRESETS,
  SUPPORTED_REVEAL_THEMES,
  getThemePreset,
  BASE_REVEAL_THEME_PRESET_IDS,
  getDesignTokensForRevealTheme,
}
