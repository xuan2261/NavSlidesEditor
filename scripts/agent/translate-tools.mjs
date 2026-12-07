import { z } from 'zod'
import shared from 'revealjs-shared'
import { tool, id, AgentError } from './contracts.mjs'
import { requireGeneration } from './edits.mjs'
import { summarize } from './read-tools.mjs'
import { generation, saveDeckPatch } from './deck-tools.mjs'

const itemSchema = z
  .object({
    scope: z.enum(['deck', 'slide', 'element']).optional(),
    slideId: id.optional(),
    elementId: id.optional(),
    pathKey: z.string().min(1).max(200).optional(),
    path: z
      .array(z.union([z.string().max(100), z.number().int().nonnegative()]))
      .max(20)
      .optional(),
    text: z.string().max(100000).optional(),
    translation: z.string().max(100000).optional(),
    draft: z.boolean().optional(),
    source: z.string().max(100000).optional(),
  })
  .strict()

const entryValueSchema = z.union([z.string().max(100000), itemSchema])
const langEntriesSchema = z.union([z.record(z.string(), entryValueSchema), z.array(itemSchema)])

function cleanTag(raw, field = 'lang') {
  const code = shared.cleanLang(raw)
  if (!code)
    throw new AgentError(
      'INVALID_LANG',
      `Invalid ${field} BCP-47 tag "${raw}".`,
      'Use a valid language code such as en, vi, ja, or pt-BR.'
    )
  return code
}

function segmentKeys(seg) {
  const pk = seg.pathKey
  if (seg.scope === 'deck') return [`deck:${pk}`, pk]
  if (seg.scope === 'slide')
    return [`slide:${seg.slideId}:${pk}`, `${seg.slideId}:${pk}`, `${seg.slideId}.${pk}`]
  return [
    `element:${seg.slideId}:${seg.elementId}:${pk}`,
    `${seg.slideId}:${seg.elementId}:${pk}`,
    `${seg.elementId}:${pk}`,
    `${seg.elementId}.${pk}`,
  ]
}

function matchSegmentByItem(segments, item) {
  const pk = item.pathKey || (Array.isArray(item.path) ? item.path.join('.') : '')
  const scope =
    item.scope || (item.elementId != null ? 'element' : item.slideId != null ? 'slide' : 'deck')
  return (
    segments.find(
      (s) =>
        s.scope === scope &&
        s.pathKey === pk &&
        (scope === 'deck' || item.slideId == null || s.slideId === item.slideId) &&
        (scope !== 'element' || s.elementId === item.elementId)
    ) || null
  )
}

function applyLanguageEntries(deck, code, entries, defaultDraft) {
  const baseLang = shared.cleanLang(deck.lang) || 'en'
  if (code === baseLang)
    throw new AgentError(
      'INVALID_LANG',
      `Target language "${code}" matches the base deck language.`,
      'Choose a target language different from deck.lang.'
    )
  let next = shared.addLanguage(deck, code)
  const segments = shared.translationSegments(next, code)
  const keyMap = new Map()
  for (const seg of segments) {
    for (const key of segmentKeys(seg)) {
      keyMap.set(key, keyMap.has(key) ? null : seg)
    }
  }
  const list = Array.isArray(entries)
    ? entries.map((item, idx) => [`#${idx}`, item])
    : Object.entries(entries)
  let count = 0
  for (const [key, val] of list) {
    const seg = Array.isArray(entries)
      ? matchSegmentByItem(segments, val)
      : typeof val === 'object' && (val.pathKey || val.path)
        ? matchSegmentByItem(segments, val)
        : keyMap.get(key)
    if (!seg)
      throw new AgentError(
        'TRANSLATION_TARGET_NOT_FOUND',
        `No unique translatable segment matched "${key}".`,
        'Call get_translatable and use a returned segment reference or elementId.pathKey.'
      )
    const text = typeof val === 'string' ? val : (val.text ?? val.translation)
    if (typeof text !== 'string')
      throw new AgentError(
        'INVALID_INPUT',
        `Translation entry "${key}" must provide a string text or translation field.`,
        'Supply a string value or { text: "..." }.'
      )
    const draft = typeof val === 'object' && val.draft !== undefined ? val.draft : defaultDraft
    const ref =
      typeof val === 'object' && val.source !== undefined ? { ...seg, source: val.source } : seg
    next = shared.setTranslation(next, code, ref, text, { draft })
    count += 1
  }
  return { deck: next, count }
}

export const translateTools = [
  tool(
    'list_languages',
    'Inspect deck base language, target languages, share language, and per-language translation status counts.',
    { presentationId: id },
    async (args, api, signal) => {
      const deck = await api.request(`/api/presentations/${args.presentationId}`, { signal })
      const languages = shared.deckLanguages(deck)
      const statuses = Object.fromEntries(
        languages.map((code) => [code, shared.translationStatus(deck, code)])
      )
      return {
        presentationId: deck.id,
        lang: shared.cleanLang(deck.lang) || 'en',
        languages,
        shareLang: shared.cleanLang(deck.shareLang) || null,
        statuses,
      }
    },
    { readOnly: true }
  ),
  tool(
    'get_translatable',
    'Extract translatable segments for a target language, optionally filtered by status (missing, stale, current, draft).',
    {
      presentationId: id,
      lang: z.string().min(1).max(35),
      status: z.enum(['missing', 'stale', 'current', 'draft']).optional(),
    },
    async (args, api, signal) => {
      const code = cleanTag(args.lang)
      const deck = await api.request(`/api/presentations/${args.presentationId}`, { signal })
      const all = shared.translationSegments(deck, code)
      const segments = args.status ? all.filter((seg) => seg.status === args.status) : all
      return {
        presentationId: deck.id,
        lang: code,
        baseLang: shared.cleanLang(deck.lang) || 'en',
        counts: shared.translationStatus(deck, code),
        total: segments.length,
        segments,
      }
    },
    { readOnly: true }
  ),
  tool(
    'set_translations',
    'Validate and apply translations (and optional languages/shareLang) onto a presentation via shared translation helpers and save via API.',
    {
      presentationId: id,
      lang: z
        .string()
        .min(1)
        .max(35)
        .optional()
        .describe(
          'Target BCP-47 language tag; omit only when translations is keyed by language tags.'
        ),
      translations: z
        .union([langEntriesSchema, z.record(z.string(), langEntriesSchema)])
        .optional()
        .describe(
          'Map of segment keys to translated text/objects, array of segment items, or { [lang]: entries }.'
        ),
      languages: z
        .array(z.string().min(1).max(35))
        .max(50)
        .optional()
        .describe('Optional complete target languages list.'),
      shareLang: z
        .string()
        .max(35)
        .nullable()
        .optional()
        .describe('Optional default share link language (null or "" clears it).'),
      draft: z.boolean().default(false),
      expectedGeneration: generation,
      dryRun: z.boolean().default(false),
    },
    async (args, api, signal) => {
      if (
        args.translations === undefined &&
        args.languages === undefined &&
        args.shareLang === undefined
      ) {
        throw new AgentError(
          'EMPTY_PATCH',
          'No translation or language changes were provided.',
          'Supply translations, languages, or shareLang.'
        )
      }
      const deck = await api.request(`/api/presentations/${args.presentationId}`, { signal })
      requireGeneration(deck, args.expectedGeneration)
      const baseLang = shared.cleanLang(deck.lang) || 'en'
      let nextDeck = deck
      let shareLangCleared = false
      if (args.languages !== undefined) {
        const targetList = [...new Set(args.languages.map((l) => cleanTag(l, 'languages')))].filter(
          (c) => c !== baseLang
        )
        for (const existing of shared.deckLanguages(nextDeck)) {
          if (!targetList.includes(existing)) nextDeck = shared.removeLanguage(nextDeck, existing)
        }
        for (const code of targetList) nextDeck = shared.addLanguage(nextDeck, code)
        if (nextDeck.shareLang === undefined && deck.shareLang !== undefined)
          shareLangCleared = true
      }
      let appliedCount = 0
      if (args.translations !== undefined) {
        if (args.lang !== undefined) {
          const res = applyLanguageEntries(
            nextDeck,
            cleanTag(args.lang),
            args.translations,
            args.draft
          )
          nextDeck = res.deck
          appliedCount = res.count
        } else {
          if (Array.isArray(args.translations))
            throw new AgentError(
              'INVALID_INPUT',
              'lang is required when translations is an array.',
              'Provide lang alongside the translations array.'
            )
          for (const [rawLang, entries] of Object.entries(args.translations)) {
            const res = applyLanguageEntries(nextDeck, cleanTag(rawLang), entries, args.draft)
            nextDeck = res.deck
            appliedCount += res.count
          }
        }
      }
      if (args.shareLang !== undefined) {
        if (args.shareLang === null || args.shareLang.trim() === '') {
          nextDeck = { ...nextDeck }
          delete nextDeck.shareLang
          shareLangCleared = true
        } else {
          const shareCode = cleanTag(args.shareLang, 'shareLang')
          if (shareCode !== baseLang && !shared.deckLanguages(nextDeck).includes(shareCode)) {
            throw new AgentError(
              'INVALID_SHARE_LANG',
              `Share language "${shareCode}" is not configured on this deck.`,
              'Add the language first or choose the base deck language.'
            )
          }
          nextDeck = { ...nextDeck, shareLang: shareCode }
          shareLangCleared = false
        }
      }
      const languages = shared.deckLanguages(nextDeck)
      const statuses = Object.fromEntries(
        languages.map((code) => [code, shared.translationStatus(nextDeck, code)])
      )
      const patch = {}
      if (nextDeck.slides !== deck.slides) patch.slides = nextDeck.slides
      if (nextDeck.i18n !== deck.i18n) patch.i18n = nextDeck.i18n
      if (JSON.stringify(languages) !== JSON.stringify(shared.deckLanguages(deck)))
        patch.languages = languages
      if (shareLangCleared || nextDeck.shareLang !== deck.shareLang)
        patch.shareLang = nextDeck.shareLang ?? null
      if (args.dryRun) {
        return {
          dryRun: true,
          presentationId: deck.id,
          languages,
          shareLang: shared.cleanLang(nextDeck.shareLang) || null,
          appliedCount,
          statuses,
        }
      }
      const saved = Object.keys(patch).length
        ? await saveDeckPatch(api, args.presentationId, patch, deck, signal)
        : deck
      return { ...summarize(saved, api), appliedCount, statuses }
    }
  ),
]
