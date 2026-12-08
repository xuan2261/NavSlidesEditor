const { cleanLang } = require('./deck-lang.js')
const { textFields, slideTextFields, deckTextFields, setAtPath } = require('./text-fields.js')
const { sanitizeRichTextHtml } = require('./content-safety.js')
const { rebuildLocalizedNeuralNet } = require('./visual-presets/neural-net-preset.js')

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])
const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const pathKey = (path) => (Array.isArray(path) ? path.join('.') : String(path || ''))

function textHash(str) {
  const s = String(str ?? '')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

function deckLanguages(deck) {
  if (!Array.isArray(deck?.languages)) return []
  const src = cleanLang(deck.lang) || 'en'
  return [...new Set(deck.languages.map(cleanLang).filter((c) => c && c !== src))]
}

function resolveTranslation(store, field, hash = textHash(field?.value ?? '')) {
  if (!isObj(store)) return null
  const key = typeof field === 'string' ? field : field?.pathKey || pathKey(field?.path)
  if (!key || key === '_box' || UNSAFE.has(key)) return null
  const direct = Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
  if (isObj(direct) && typeof direct.t === 'string' && direct.s === hash)
    return { ...direct, current: true }
  for (const [k, v] of Object.entries(store))
    if (k !== '_box' && isObj(v) && typeof v.t === 'string' && v.s === hash)
      return { ...v, current: true }
  return isObj(direct) && typeof direct.t === 'string' ? { ...direct, current: false } : null
}

function validateTranslationValue(kind, value) {
  const raw = String(value ?? '')
  // eslint-disable-next-line no-control-regex
  return kind === 'html' ? sanitizeRichTextHtml(raw) : raw.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '')
}

function mapChanged(list, fn) {
  if (!Array.isArray(list)) return list
  let changed = false
  const next = list.map((x) => {
    const y = fn(x)
    return y !== x ? ((changed = true), y) : x
  })
  return changed ? next : list
}

function overlayFields(target, fields, store, skip) {
  if (!isObj(store)) return target
  let next = target
  for (const f of fields) {
    if (skip?.has(f.path[0])) continue
    const res = resolveTranslation(store, f)
    if (res && typeof res.t === 'string' && res.t.trim())
      next = setAtPath(next, f.path, validateTranslationValue(f.kind, res.t))
  }
  return next
}

function localizeSlide(slide, code, keepNotes) {
  if (!isObj(slide)) return slide
  const skip = keepNotes ? new Set(['notes', 'speakerNotes']) : null
  let next = overlayFields(slide, slideTextFields(slide), slide.i18n?.[code], skip)
  const els = mapChanged(slide.elements, (el) => {
    const st = el?.i18n?.[code]
    if (!isObj(el) || !isObj(st)) return el
    let out = overlayFields(el, textFields(el), st)
    if (isObj(st._box))
      for (const k of ['x', 'y', 'width', 'height'])
        if (Number.isFinite(st._box[k])) out = { ...out, [k]: st._box[k] }
    return out !== el ? rebuildLocalizedNeuralNet(out) : out
  })
  if (els !== slide.elements) next = { ...next, elements: els }
  const children = mapChanged(slide.children, (c) => localizeSlide(c, code, keepNotes))
  return children !== slide.children ? { ...next, children } : next
}

function localizeDeck(deck, lang, { keepSourceNotes = false } = {}) {
  const code = isObj(deck) ? cleanLang(lang) : null
  if (!code || code === (cleanLang(deck.lang) || 'en') || !deckLanguages(deck).includes(code))
    return deck
  const next = overlayFields(deck, deckTextFields(deck), deck.i18n?.[code])
  const slides = mapChanged(deck.slides, (s) => localizeSlide(s, code, keepSourceNotes))
  return { ...(slides !== deck.slides ? { ...next, slides } : next), lang: code }
}

function translationSegments(deck, lang) {
  const code = isObj(deck) ? cleanLang(lang) : null
  if (!code) return []
  const out = []
  const push = (extra, fields, store) => {
    for (const f of fields) {
      const res = resolveTranslation(store, f)
      const status = !res ? 'missing' : !res.current ? 'stale' : res.d ? 'draft' : 'current'
      const pk = pathKey(f.path)
      const seg = { ...extra, path: f.path, pathKey: pk, kind: f.kind, source: f.value, status }
      if (res) seg.translation = res.t
      out.push(seg)
    }
  }
  const walk = (slides) => {
    for (const s of slides || []) {
      if (!isObj(s)) continue
      push({ slideId: s.id, scope: 'slide' }, slideTextFields(s), s.i18n?.[code])
      for (const e of s.elements || [])
        push({ slideId: s.id, elementId: e.id, scope: 'element' }, textFields(e), e?.i18n?.[code])
      walk(s.children)
    }
  }
  push({ scope: 'deck' }, deckTextFields(deck), deck.i18n?.[code])
  walk(deck.slides)
  return out
}

function translationStatus(deck, lang) {
  const c = { total: 0, missing: 0, current: 0, stale: 0, draft: 0 }
  for (const s of translationSegments(deck, lang)) {
    c.total += 1
    c[s.status] += 1
  }
  return c
}

function writeI18n(target, code, ref, fieldsFn, text, draft) {
  const key = ref.pathKey || (Array.isArray(ref.path) ? pathKey(ref.path) : '')
  if (!key || key === '_box' || UNSAFE.has(key)) return target
  const hit = fieldsFn(target).find((f) => pathKey(f.path) === key)
  const val = validateTranslationValue(ref.kind || hit?.kind || 'plain', text)
  const src = ref.source !== undefined ? ref.source : (hit?.value ?? '')
  const prev = isObj(target.i18n) ? target.i18n : {}
  const cur = isObj(prev[code]) ? { ...prev[code] } : {}
  if (!val.trim()) delete cur[key]
  else cur[key] = { t: val, s: textHash(src), ...(draft ? { d: true } : {}) }
  return { ...target, i18n: { ...prev, [code]: cur } }
}

function setTranslation(deck, lang, ref, text, { draft = false } = {}) {
  const code = isObj(deck) && isObj(ref) ? cleanLang(lang) : null
  if (!code) return deck
  const scope =
    ref.scope || (ref.elementId != null ? 'element' : ref.slideId != null ? 'slide' : 'deck')
  if (scope === 'deck') return writeI18n(deck, code, ref, deckTextFields, text, draft)
  const isS = scope === 'slide'
  const fn = (t) => writeI18n(t, code, ref, isS ? slideTextFields : textFields, text, draft)
  const walk = (slides) =>
    mapChanged(slides, (s) => {
      if (!isObj(s)) return s
      const match = isS ? s.id === ref.slideId : ref.slideId == null || s.id === ref.slideId
      if (match && isS) return fn(s)
      let next = s
      if (match && !isS) {
        const els = mapChanged(s.elements, (el) => (el?.id === ref.elementId ? fn(el) : el))
        if (els !== s.elements) next = { ...next, elements: els }
      }
      const ch = walk(s.children)
      return ch !== s.children ? { ...next, children: ch } : next
    })
  const slides = walk(deck.slides)
  return slides === deck.slides ? deck : { ...deck, slides }
}

function addLanguage(deck, lang) {
  const code = isObj(deck) ? cleanLang(lang) : null
  if (!code || code === (cleanLang(deck.lang) || 'en')) return deck
  const cur = deckLanguages(deck)
  return cur.includes(code) ? deck : { ...deck, languages: [...cur, code] }
}

function removeLanguage(deck, lang) {
  const code = isObj(deck) ? cleanLang(lang) : null
  if (!code) return deck
  const next = { ...deck, languages: deckLanguages(deck).filter((c) => c !== code) }
  if (cleanLang(next.shareLang) === code) delete next.shareLang
  return next
}

module.exports = {
  textHash,
  pathKey,
  deckLanguages,
  resolveTranslation,
  validateTranslationValue,
  localizeDeck,
  translationSegments,
  translationStatus,
  setTranslation,
  addLanguage,
  removeLanguage,
}
