import path from 'node:path'
import { z } from 'zod'
import shared from 'revealjs-shared'
import { tool, id, object, AgentError } from './contracts.mjs'
import { assertWritable, checkCancelled, resolveLocalPath, writeLocalFile } from './files.mjs'
import { localFile } from './file-import-tools.mjs'
import { renderDeckPreviews } from './file-preview.mjs'
import { inspectDeck } from './deck-checks.mjs'

function buildPreviewTargets(presentation, slideFilter, includeChildren, langCode) {
  const slides = presentation?.slides || []
  if (!slides.length) {
    throw new AgentError(
      'SLIDE_NOT_FOUND',
      'The presentation has no slides to preview.',
      'Add at least one slide before calling preview_deck.'
    )
  }
  const indices = slideFilter?.length ? [...new Set(slideFilter)] : slides.map((_, idx) => idx + 1)
  const langSuffix = langCode ? `.${langCode}` : ''
  const targets = []
  for (const h of indices) {
    if (h < 1 || h > slides.length) {
      throw new AgentError(
        'SLIDE_NOT_FOUND',
        `Slide ${h} does not exist (deck has ${slides.length} top-level slides).`,
        'Choose 1-based slide indices within the deck.'
      )
    }
    const parent = slides[h - 1]
    const padH = String(h).padStart(2, '0')
    targets.push({ slide: h, slideId: parent.id, filename: `slide-${padH}${langSuffix}.png` })
    if (includeChildren && Array.isArray(parent.children)) {
      parent.children.forEach((child, idx) => {
        const c = idx + 1
        targets.push({
          slide: h,
          child: c,
          slideId: child.id,
          filename: `slide-${padH}-${String(c).padStart(2, '0')}${langSuffix}.png`,
        })
      })
    }
  }
  return targets
}

export const reviewTools = [
  tool(
    'check_deck',
    'Inspect a presentation (by presentationId or inline deck object) across its base language and target translations for bounds overflow, overlapping elements, excessive word counts, small fontSize, missing alt text, missing speaker notes, translation gaps, and CJK-aware line-wrap text height overflow.',
    {
      presentationId: id.optional(),
      deck: object
        .optional()
        .describe('Inline presentation JSON object when inspecting without fetching by ID.'),
      lang: z
        .string()
        .min(1)
        .max(35)
        .optional()
        .describe('Optional BCP-47 language code to check a single language instead of all.'),
    },
    async (args, api, signal) => {
      if ((args.presentationId && args.deck) || (!args.presentationId && !args.deck)) {
        throw new AgentError(
          'INVALID_INPUT',
          'Supply either presentationId or deck, not both or neither.',
          'Provide presentationId of an existing deck or an inline deck object.'
        )
      }
      const deck =
        args.deck ?? (await api.request(`/api/presentations/${args.presentationId}`, { signal }))
      return inspectDeck(deck, { lang: args.lang })
    },
    { readOnly: true }
  ),
  tool(
    'preview_deck',
    'Render PNG previews for slides in a presentation (optionally localized with lang) into an existing workspace directory using local Chromium and Reveal. Never overwrites without overwrite:true.',
    {
      presentationId: id,
      dir: localFile.describe(
        'Existing directory inside NAVSLIDES_WORKSPACE where slide PNG files will be written.'
      ),
      lang: z
        .string()
        .min(1)
        .max(35)
        .optional()
        .describe('Optional BCP-47 language tag for localized preview.'),
      slides: z
        .array(z.number().int().positive())
        .max(100)
        .optional()
        .describe('Optional 1-based top-level slide indices; omit to render all slides.'),
      includeChildren: z.boolean().default(true).describe('Also render vertical child slides.'),
      overwrite: z.boolean().default(false),
    },
    async (args, api, signal) => {
      assertWritable(api)
      let cleanCode
      if (args.lang !== undefined) {
        cleanCode = shared.cleanLang(args.lang)
        if (!cleanCode)
          throw new AgentError(
            'INVALID_LANG',
            `Invalid language tag "${args.lang}".`,
            'Use a valid BCP-47 tag such as en, vi, ja, or pt-BR.'
          )
      }
      const presentation = await api.request(`/api/presentations/${args.presentationId}`, {
        signal,
      })
      if (cleanCode) {
        const baseLang = shared.cleanLang(presentation.lang) || 'en'
        const available = shared.deckLanguages(presentation)
        if (cleanCode !== baseLang && !available.includes(cleanCode)) {
          throw new AgentError(
            'LANGUAGE_NOT_FOUND',
            `Language "${cleanCode}" is not configured on this deck.`,
            'Use list_languages or set_translations to add this language first.'
          )
        }
      }
      const targets = buildPreviewTargets(
        presentation,
        args.slides,
        args.includeChildren,
        cleanCode
      )
      const timeoutMs = Math.min(180000, Math.max(45000, targets.length * 10000))
      const bounded = signal
        ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs)
      checkCancelled(bounded)
      const resolvedPaths = []
      for (const target of targets) {
        resolvedPaths.push(
          await resolveLocalPath(path.join(args.dir, target.filename), {
            write: true,
            overwrite: args.overwrite,
            readOnly: api.readOnly,
          })
        )
      }
      const buffers = await renderDeckPreviews(presentation, targets, api, {
        lang: cleanCode,
        signal: bounded,
        timeoutMs,
      })
      const slides = []
      for (let i = 0; i < targets.length; i += 1) {
        const saved = await writeLocalFile(resolvedPaths[i], buffers[i], {
          overwrite: args.overwrite,
          readOnly: api.readOnly,
          signal: bounded,
        })
        slides.push({
          slide: targets[i].slide,
          ...(targets[i].child ? { child: targets[i].child } : {}),
          slideId: targets[i].slideId,
          ...saved,
          mimeType: 'image/png',
        })
      }
      return {
        presentationId: args.presentationId,
        lang: cleanCode || shared.cleanLang(presentation.lang) || 'en',
        count: slides.length,
        slides,
      }
    },
    { destructive: true }
  ),
]
