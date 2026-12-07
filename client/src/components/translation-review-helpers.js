import deckLang from 'revealjs-shared/src/deck-lang.js'
import translations from 'revealjs-shared/src/translations.js'

const { cleanLang } = deckLang
const { setTranslation, translationSegments } = translations
const REPLY_FIELDS = ['translation', 'text', 'translated', 'html', 'value', 'target']

export const STATUS_BADGES = {
  missing: 'border-danger/40 bg-danger/10 text-text-primary',
  stale: 'border-warning/40 bg-warning/15 text-text-primary',
  draft: 'border-accent/40 bg-accent/15 text-text-primary',
  current: 'border-success/40 bg-success/15 text-text-primary',
}

export const STATUS_FILTERS = [
  ['all', 'All', 'total'],
  ['missing', 'Missing', 'missing'],
  ['stale', 'Stale', 'stale'],
  ['draft', 'Draft', 'draft'],
  ['current', 'Current', 'current'],
]

export function formatLangLabel(code, locale = 'en') {
  const raw = String(code || '').trim()
  if (!raw) return ''
  try {
    const label = new Intl.DisplayNames([locale], { type: 'language' }).of(raw)
    if (label && label.toLowerCase() !== raw.toLowerCase()) return label
  } catch {}
  return raw.toUpperCase()
}

export function formatLangDisplay(code, locale = 'en') {
  const raw = String(code || '').trim()
  if (!raw) return ''
  const label = formatLangLabel(raw, locale)
  return label.toUpperCase() === raw.toUpperCase() ? label : `${label} (${raw})`
}

export function buildSlideLabelMap(deck) {
  const map = new Map()
  ;(deck?.slides || []).forEach((s, si) => {
    if (s?.id) map.set(s.id, `Slide ${si + 1}`)
    ;(s?.children || []).forEach((c, ci) => c?.id && map.set(c.id, `Slide ${si + 1}.${ci + 1}`))
  })
  return map
}

export function formatSegmentLocation(seg, slideLabels) {
  if (!seg) return ''
  if (seg.scope === 'deck') return `Deck • ${seg.pathKey || 'title'}`
  return `${(seg.slideId && slideLabels?.get(seg.slideId)) || 'Slide'} • ${seg.pathKey || seg.scope}`
}

export function buildTranslationExportPack(deck, lang, { includeAll = false } = {}) {
  const code = cleanLang(lang) || String(lang || '').trim()
  const sourceLang = cleanLang(deck?.lang) || deck?.lang || 'en'
  if (!deck || !code) return { lang: code, sourceLang, segments: [] }
  const all = translationSegments(deck, code)
  const list = includeAll ? all : all.filter((seg) => seg.status !== 'current')
  return {
    lang: code,
    sourceLang,
    segments: list.map((s, i) => ({
      id: i + 1,
      scope: s.scope,
      slideId: s.slideId,
      elementId: s.elementId,
      pathKey: s.pathKey,
      kind: s.kind,
      source: s.source,
      current: s.translation || '',
    })),
  }
}

const pickText = (e) => {
  if (!e || typeof e !== 'object') return null
  const k = REPLY_FIELDS.find((f) => typeof e[f] === 'string')
  return k ? e[k] : null
}

function stripFences(rawText) {
  const s = String(rawText || '').trim()
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  if (m) return m[1].trim()
  const inner =
    !s.startsWith('{') && !s.startsWith('[') ? s.match(/```(?:json)?\s*([\s\S]*?)\s*```/i) : null
  return inner ? inner[1].trim() : s
}

export function parseTranslationReplyPack(rawText) {
  const cleaned = stripFences(rawText)
  if (!cleaned) return { ok: false, error: 'Paste JSON translation output first.' }
  let parsed
  try {
    parsed = JSON.parse(cleaned)
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err.message}` }
  }
  const arr = Array.isArray(parsed) ? parsed : parsed?.segments || parsed?.translations
  if (Array.isArray(arr)) {
    const items = arr.flatMap((e) => {
      const text = pickText(e)
      return text === null
        ? []
        : [
            {
              id: e.id ?? e.key ?? null,
              scope: e.scope,
              slideId: e.slideId,
              elementId: e.elementId,
              pathKey: e.pathKey,
              text,
              translation: text,
            },
          ]
    })
    return items.length ? { ok: true, items } : { ok: false, error: 'No valid translations found.' }
  }
  if (parsed && typeof parsed === 'object' && !('segments' in parsed)) {
    const items = Object.entries(parsed).flatMap(([k, v]) => {
      const id = /^\d+$/.test(k) ? Number(k) : k
      const text = typeof v === 'string' ? v : pickText(v)
      return text === null
        ? []
        : [
            {
              id: v?.id ?? id,
              key: k,
              scope: v?.scope,
              slideId: v?.slideId,
              elementId: v?.elementId,
              pathKey: v?.pathKey,
              text,
              translation: text,
            },
          ]
    })
    return items.length ? { ok: true, items } : { ok: false, error: 'No valid translations found.' }
  }
  return { ok: false, error: 'Expected a JSON array, { segments: [...] }, or { id: text } map.' }
}

export function applyTranslationReplyItems(deck, lang, items, exportedSegments = null) {
  const code = cleanLang(lang) || String(lang || '').trim()
  if (!deck || !code || !Array.isArray(items) || !items.length) return { deck, appliedCount: 0 }
  const all = translationSegments(deck, code)
  const pack = exportedSegments || buildTranslationExportPack(deck, code).segments
  const byId = new Map(pack.map((s) => [String(s.id), s]))
  const matchSeg = (r) =>
    all.find(
      (s) =>
        s.scope === r.scope &&
        s.slideId === r.slideId &&
        s.elementId === r.elementId &&
        s.pathKey === r.pathKey
    )
  let next = deck
  let appliedCount = 0
  for (const item of items) {
    if (!item || typeof item.text !== 'string') continue
    let target = item.pathKey
      ? all.find(
          (s) =>
            s.pathKey === item.pathKey &&
            (item.scope == null || s.scope === item.scope) &&
            (item.slideId == null || s.slideId === item.slideId) &&
            (item.elementId == null || s.elementId === item.elementId)
        )
      : null
    if (!target && item.id != null) {
      const ref = byId.get(String(item.id))
      target = ref
        ? matchSeg(ref)
        : Number.isInteger(Number(item.id))
          ? all[Number(item.id) - 1]
          : null
    }
    if (target) {
      next = setTranslation(next, code, target, item.text, { draft: true })
      appliedCount += 1
    }
  }
  return { deck: next, appliedCount }
}

export function applyAiTranslationChunk(deck, lang, chunk, startIndex, list) {
  const rows = Array.isArray(list) ? list : []
  return chunk.reduce((acc, seg, idx) => {
    const match = rows.find((r, j) => String(r?.id ?? j) === String(startIndex + idx)) || rows[idx]
    const text = match?.html ?? match?.text ?? match?.translation
    return typeof text === 'string' ? setTranslation(acc, lang, seg, text, { draft: true }) : acc
  }, deck)
}
