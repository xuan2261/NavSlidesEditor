import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StatusBar from '../components/layout/StatusBar'
import en from '../locales/en.json'
import viDict from '../locales/vi.json'
import SettingsPage from '../pages/SettingsPage'
import { useUIStore } from '../stores/ui-store'
import { getLocalizedAvailabilityReason, getLocalizedShapeLabel } from './catalog-labels'
import {
  DEFAULT_UI_LOCALE,
  SUPPORTED_UI_LOCALES,
  UI_LOCALE_STORAGE_KEY,
  normalizeUiLocale,
  readStoredUiLocale,
  translateUi,
  writeStoredUiLocale,
} from './ui-locale'

function flattenEntries(obj, prefix = '', out = {}) {
  for (const [key, val] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (val && typeof val === 'object' && !Array.isArray(val)) flattenEntries(val, path, out)
    else out[path] = val
  }
  return out
}

const placeholders = (str) => [...str.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((m) => m[1]).sort()

beforeEach(() => {
  localStorage.clear()
  document.documentElement.lang = 'en'
  useUIStore.setState({ uiLocale: DEFAULT_UI_LOCALE, slidePosition: { current: 0, total: 0 } })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.lang = 'en'
  useUIStore.setState({ uiLocale: DEFAULT_UI_LOCALE, slidePosition: { current: 0, total: 0 } })
  vi.unstubAllGlobals()
})

describe('ui-locale dictionary and utilities', () => {
  it('keeps 100% key, non-empty string, and placeholder parity between en and vi', () => {
    const enMap = flattenEntries(en)
    const viMap = flattenEntries(viDict)
    expect(Object.keys(viMap).sort()).toEqual(Object.keys(enMap).sort())
    for (const [key, enVal] of Object.entries(enMap)) {
      const viVal = viMap[key]
      expect(typeof enVal).toBe('string')
      expect(typeof viVal).toBe('string')
      expect(enVal.trim().length).toBeGreaterThan(0)
      expect(viVal.trim().length).toBeGreaterThan(0)
      expect(placeholders(viVal)).toEqual(placeholders(enVal))
    }
  })

  it('has no leading or trailing whitespace and uses valid {{var}} placeholders across all keys', () => {
    const enMap = flattenEntries(en)
    const viMap = flattenEntries(viDict)
    expect(Object.keys(enMap).length).toBeGreaterThanOrEqual(1273)
    for (const [key, enVal] of Object.entries(enMap)) {
      const viVal = viMap[key]
      expect(enVal, `${key} (en) has leading/trailing whitespace`).toBe(enVal.trim())
      expect(viVal, `${key} (vi) has leading/trailing whitespace`).toBe(viVal.trim())
      for (const [lang, text] of [
        ['en', enVal],
        ['vi', viVal],
      ]) {
        const stripped = text.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '')
        expect(stripped, `${key} (${lang}) has malformed {{var}}`).not.toMatch(/\{\{|\}\}/)
      }
    }
  })

  it('normalizes locales, interpolates vars, and falls back safely', () => {
    expect(SUPPORTED_UI_LOCALES).toEqual(['en', 'vi'])
    expect(normalizeUiLocale('vi-VN')).toBe('vi')
    expect(normalizeUiLocale('fr')).toBe('en')
    expect(translateUi('vi', 'ribbon.tabs.insert')).toBe('Chèn')
    expect(translateUi('vi', 'statusBar.slideOf', { current: 0, total: 4 })).toBe('Slide 0 / 4')
    expect(translateUi('fr', 'editorHeader.back')).toBe('Back')
    expect(translateUi('vi', 'missing.translation.key')).toBe('missing.translation.key')
  })

  it('persists locale in localStorage and syncs document lang via useUIStore', () => {
    expect(readStoredUiLocale()).toBe('en')
    localStorage.setItem(UI_LOCALE_STORAGE_KEY, 'invalid')
    expect(readStoredUiLocale()).toBe('en')
    expect(writeStoredUiLocale('vi')).toBe('vi')
    expect(localStorage.getItem(UI_LOCALE_STORAGE_KEY)).toBe('vi')

    useUIStore.getState().setUiLocale('en')
    expect(useUIStore.getState().uiLocale).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    useUIStore.getState().toggleUiLocale()
    expect(useUIStore.getState().uiLocale).toBe('vi')
    expect(localStorage.getItem(UI_LOCALE_STORAGE_KEY)).toBe('vi')
    expect(document.documentElement.lang).toBe('vi')
  })

  it('guards prototype and non-string keys in catalog-labels helpers', () => {
    const tVi = (k, v) => translateUi('vi', k, v)
    const expectedEmpty = viDict.ribbon.availability.clipboardEmpty
    expect(getLocalizedAvailabilityReason('Clipboard is empty', tVi)).toBe(expectedEmpty)
    expect(getLocalizedAvailabilityReason('Clipboard is empty')).toBe('Clipboard is empty')
    expect(getLocalizedAvailabilityReason('Custom reason', tVi)).toBe('Custom reason')
    expect(getLocalizedAvailabilityReason('', tVi)).toBe('')
    expect(getLocalizedAvailabilityReason(null, tVi)).toBe('')
    expect(getLocalizedAvailabilityReason(Symbol('x'), tVi)).toBe('')
    for (const key of ['toString', 'constructor', '__proto__', 'valueOf', 'hasOwnProperty']) {
      expect(getLocalizedAvailabilityReason(key, tVi)).toBe(key)
      expect(getLocalizedShapeLabel(key, tVi)).toBe(key)
      expect(getLocalizedShapeLabel(key, 'Fallback', tVi)).toBe('Fallback')
    }
    expect(getLocalizedShapeLabel('rect', tVi)).toBe(viDict.catalogs.shapes.rect)
    expect(getLocalizedShapeLabel(Symbol('x'), 'Fallback', tVi)).toBe('Fallback')
    expect(getLocalizedShapeLabel(Symbol('x'), tVi)).toBe('')
  })
})

describe('StatusBar and SettingsPage UI locale integration', () => {
  it('toggles StatusBar between EN and VI while preserving testids', () => {
    useUIStore.setState({ slidePosition: { current: 0, total: 3, masterName: 'Title' } })
    render(<StatusBar />)
    const toggle = screen.getByTestId('statusbar-ui-locale-toggle')
    expect(toggle.textContent).toBe('EN')
    fireEvent.click(toggle)
    expect(toggle.textContent).toBe('VI')
    expect(document.documentElement.lang).toBe('vi')
    expect(screen.getByTestId('statusbar-zoom-out').getAttribute('aria-label')).toBe('Thu nhỏ')
    expect(screen.getByTestId('statusbar-view-sorter').getAttribute('aria-label')).toBe(
      'Sắp xếp slide'
    )
    expect(screen.getByTestId('statusbar-slide-position').textContent).toBe(
      'Đang sửa master: Title'
    )
  })

  it('switches language in SettingsPage without dirtying server settings draft', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        settingsRevision: 1,
        defaultTheme: 'black',
        defaultTransition: 'slide',
        ai: { provider: 'openai', apiKey: '', model: 'gpt-4o-mini' },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    )
    await screen.findByTestId('settings-interface-language')
    fireEvent.click(screen.getByTestId('settings-locale-vi'))

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Cài đặt')
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeTruthy()
    expect(localStorage.getItem(UI_LOCALE_STORAGE_KEY)).toBe('vi')
    expect(screen.queryByRole('status', { name: 'Settings save status' })).toBeNull()
    expect(fetchMock.mock.calls.filter(([, opts]) => opts?.method === 'PUT')).toHaveLength(0)
  })

  it('keeps Save disabled on loadError when changing language in SettingsPage', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')))
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    )
    await screen.findByRole('alert')
    fireEvent.click(screen.getByTestId('settings-locale-vi'))
    expect(screen.getByRole('button', { name: 'Lưu' }).disabled).toBe(true)
  })
})
