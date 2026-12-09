import { useCallback, useEffect } from 'react'
import en from '../locales/en.json'
import vi from '../locales/vi.json'
import { useUIStore } from '../stores/ui-store'

// Hoisted metadata keeps early calls from ui-store safe across circular imports.
function getLocaleMeta() {
  return { storageKey: 'navslides-ui-locale', defaultLocale: 'en', supported: ['en', 'vi'] }
}

export const UI_LOCALE_STORAGE_KEY = getLocaleMeta().storageKey
export const DEFAULT_UI_LOCALE = getLocaleMeta().defaultLocale
export const SUPPORTED_UI_LOCALES = Object.freeze(getLocaleMeta().supported)

const DICTIONARIES = { en, vi }

export function normalizeUiLocale(locale) {
  const { defaultLocale, supported } = getLocaleMeta()
  if (typeof locale !== 'string') return defaultLocale
  const code = locale.trim().toLowerCase().split(/[-_]/)[0]
  return supported.includes(code) ? code : defaultLocale
}

export function readStoredUiLocale() {
  const { defaultLocale, storageKey } = getLocaleMeta()
  try {
    return typeof localStorage === 'undefined'
      ? defaultLocale
      : normalizeUiLocale(localStorage.getItem(storageKey))
  } catch {
    return defaultLocale
  }
}

export function writeStoredUiLocale(locale) {
  const next = normalizeUiLocale(locale)
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(getLocaleMeta().storageKey, next)
  } catch {
    /* ignore */
  }
  return next
}

export function syncDocumentUiLocale(locale) {
  const next = normalizeUiLocale(locale)
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = next
    }
  } catch {
    /* ignore */
  }
  return next
}

function lookupMessage(dictionary, key) {
  if (!dictionary || typeof key !== 'string' || !key) return undefined
  let current = dictionary
  for (const part of key.split('.')) {
    if (!current || typeof current !== 'object' || !Object.hasOwn(current, part)) return undefined
    current = current[part]
  }
  return typeof current === 'string' ? current : undefined
}

export function translateUi(locale, key, vars) {
  const target = normalizeUiLocale(locale)
  const template = lookupMessage(DICTIONARIES[target], key) ?? lookupMessage(en, key)
  if (template === undefined) return typeof key === 'string' ? key : ''
  if (!vars || typeof vars !== 'object') return template
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, name) =>
    Object.hasOwn(vars, name) && vars[name] != null ? String(vars[name]) : match
  )
}

export function useUiTranslation() {
  const locale = useUIStore((s) => s.uiLocale)
  const setLocale = useUIStore((s) => s.setUiLocale)
  const toggleLocale = useUIStore((s) => s.toggleUiLocale)

  useEffect(() => {
    syncDocumentUiLocale(locale)
  }, [locale])

  const t = useCallback((key, vars) => translateUi(locale, key, vars), [locale])
  return { locale, setLocale, toggleLocale, t }
}
