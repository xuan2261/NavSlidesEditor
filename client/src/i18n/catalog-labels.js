import { translateUi } from './ui-locale'

const AVAILABILITY_KEYS = Object.freeze(
  Object.assign(Object.create(null), {
    'Select a slide first': 'selectSlideFirst',
    'Select an element first': 'selectElementFirst',
    'Slide is locked': 'slideLocked',
    'Selection is locked': 'selectionLocked',
    'Group contains locked or hidden elements': 'groupLockedOrHidden',
    'Source objects can only be pasted into their owning presentation': 'sourceOwningPresentation',
    'Clipboard is empty': 'clipboardEmpty',
    'Select at least two elements': 'selectTwoElements',
    'Select a grouped element': 'selectGroupedElement',
    'Nothing to undo': 'nothingToUndo',
    'Nothing to redo': 'nothingToRedo',
    'Edit text to insert a link': 'editTextToInsertLink',
    'Speaker notes are unavailable while editing a master': 'speakerNotesMaster',
  })
)

const isPrototypeKey = (key) => Object.hasOwn(Object.prototype, key) || key === '__proto__'

function lookupCatalog(namespace, id, tOrFallback, maybeT) {
  const hasFnSecond = typeof tOrFallback === 'function'
  const t = hasFnSecond ? tOrFallback : typeof maybeT === 'function' ? maybeT : null
  const fallback = hasFnSecond ? undefined : tOrFallback
  if (typeof id !== 'string' || !id) return fallback || ''
  if (isPrototypeKey(id) || id.includes('.')) return fallback ?? id
  const key = `${namespace}.${id}`
  const translated = t ? t(key) : translateUi('en', key)
  return typeof translated === 'string' && translated !== key ? translated : (fallback ?? id)
}

export const getLocalizedShapeLabel = (id, tOrFallback, t) =>
  lookupCatalog('catalogs.shapes', id, tOrFallback, t)

export const getLocalizedShapeGroupLabel = (group, tOrFallback, t) =>
  lookupCatalog('catalogs.shapeGroups', group, tOrFallback, t)

export const getLocalizedAnimationLabel = (value, tOrFallback, t) =>
  lookupCatalog('ribbon.animations.types', value, tOrFallback, t)

export const getLocalizedTransitionLabel = (value, tOrFallback, t) =>
  lookupCatalog('ribbon.transitions.types', value, tOrFallback, t)

export const getLocalizedGameLabel = (type, tOrFallback, t) =>
  lookupCatalog('catalogs.games', type, tOrFallback, t)

export const getLocalizedVisualPresetLabel = (id, tOrFallback, t) =>
  lookupCatalog('catalogs.visualPresets', id, tOrFallback, t)

export const getLocalizedFxLabel = (name, tOrFallback, t) =>
  lookupCatalog('catalogs.fx', name, tOrFallback, t)

export const getLocalizedTechPackLabel = (id, tOrFallback, t) =>
  lookupCatalog('catalogs.technicalPacks', id, tOrFallback, t)

export const getLocalizedTechSymbolLabel = (id, tOrFallback, t) =>
  lookupCatalog('catalogs.technicalSymbols', id, tOrFallback, t)

export const getLocalizedThemeCategoryLabel = (category, tOrFallback, t) =>
  lookupCatalog('catalogs.themeCategories', category, tOrFallback, t)

export const getLocalizedActionKindLabel = (kind, tOrFallback, t) =>
  lookupCatalog('catalogs.actionKinds', kind, tOrFallback, t)

export const getLocalizedConnectionAnchorLabel = (anchor, tOrFallback, t) =>
  lookupCatalog('catalogs.connectionAnchors', anchor, tOrFallback, t)

export const getLocalizedObjectFitLabel = (fit, tOrFallback, t) =>
  lookupCatalog('catalogs.objectFit', fit, tOrFallback, t)

export const getLocalizedChartTypeLabel = (type, tOrFallback, t) =>
  lookupCatalog('catalogs.chartTypes', type, tOrFallback, t)

export const getLocalizedChartTypeTitleLabel = (type, tOrFallback, t) =>
  lookupCatalog('catalogs.chartTypesTitle', type, tOrFallback, t)

export const getLocalizedTemplateCategoryLabel = (category, tOrFallback, t) =>
  lookupCatalog('catalogs.templateCategories', category, tOrFallback, t)

export function getLocalizedAvailabilityReason(reason, t) {
  if (typeof reason !== 'string' || !reason) return ''
  const suffix = Object.hasOwn(AVAILABILITY_KEYS, reason) ? AVAILABILITY_KEYS[reason] : undefined
  if (!suffix) return reason
  const key = `ribbon.availability.${suffix}`
  const translated = typeof t === 'function' ? t(key) : translateUi('en', key)
  return typeof translated === 'string' ? translated : reason
}
