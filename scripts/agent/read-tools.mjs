import { z } from 'zod'
import shared from 'revealjs-shared'
import { ELEMENT_DEFAULTS, DEFAULT_POSITIONS } from '../../client/src/data/element-defaults.js'
import { tool, id, page, paginate } from './contracts.mjs'
import { summarize, resolvePresentationRead } from './read-helpers.mjs'

export { summarize }

export function authoringReference() {
  return {
    canvas: { width: 960, height: 540, unit: 'pixels', origin: 'top-left' },
    revealThemes: shared.SUPPORTED_REVEAL_THEMES,
    transitions: shared.TRANSITION_TYPES,
    designPresets: shared.THEME_PRESETS.map((p) => ({
      id: p.id,
      name: p.label,
      label: p.label,
      category: p.category,
      revealTheme: p.revealTheme,
      tokens: p.tokens,
    })),
    elementTypes: Object.keys(ELEMENT_DEFAULTS),
    elementDefaults: ELEMENT_DEFAULTS,
    defaultPositions: DEFAULT_POSITIONS,
    interactiveVisualPresets: shared.INTERACTIVE_VISUAL_PRESET_CATALOG.map((preset) => {
      const sample = preset.build()
      return {
        id: preset.id,
        label: preset.label,
        description: preset.description,
        type: sample.type,
        embedKind: sample.embedKind,
        width: sample.width,
        height: sample.height,
      }
    }),
    chartOptions: {
      chartTypes: ['bar', 'line', 'pie', 'doughnut', 'radar', 'polarArea'],
      extendedFlags: ['horizontal', 'stacked', 'stacked100', 'waterfall', 'areaFill'],
      legendPositions: ['right', 'left', 'top', 'bottom', 'topRight'],
      axisTitles: ['category', 'value'],
      palette: shared.CHART_PALETTE,
    },
    neuralNetOptions: {
      views: shared.neuralNet.VIEWS,
      flows: shared.neuralNet.FLOWS,
      templates: shared.neuralNet.TEMPLATES.map((t) => ({
        key: t.key,
        name: t.name,
        view: t.view,
        dir: t.dir,
      })),
    },
    notes:
      'presentation.theme takes a Reveal theme; design presets are tokens, not theme IDs. edit_presentation uses slide IDs, not indices; indices in preview_slide/preview_deck are 1-based. get_presentation accepts slideId and includeSources for unclipped source reads; add_element/update_element with embedKind="neural-net" compiles offline zero-CDN diagrams automatically. Use check_deck for layout/CJK-wrap/translation verification and list_languages/get_translatable/set_translations for multilingual decks. Package-backed decks use generation fences; other decks are last-writer-wins. Do not concurrently edit in the UI.',
  }
}

export const readTools = [
  tool(
    'server_status',
    'Check the local NavSlides app readiness. No autostart, file access or credential output.',
    {},
    async (_, api, signal) => ({
      url: api.baseUrl,
      readOnly: api.readOnly,
      health: await api.request('/health/ready', { signal }),
    }),
    { readOnly: true }
  ),
  tool(
    'authoring_reference',
    'Read canonical element types/defaults, canvas size, themes, transitions and design tokens. Works without the app running.',
    {},
    async () => authoringReference(),
    { readOnly: true }
  ),
  tool(
    'list_presentations',
    'List deck summaries with local search and pagination. Set trash=true to inspect soft-deleted decks.',
    { ...page, search: z.string().max(500).default(''), trash: z.boolean().default(false) },
    async (args, api, signal) => {
      const rows = await api.request(
        args.trash ? '/api/presentations/trash/list' : '/api/presentations',
        { signal }
      )
      return paginate(
        rows.map(({ thumbnail: _thumbnail, ...row }) => row),
        args
      )
    },
    { readOnly: true }
  ),
  tool(
    'get_presentation',
    'Read slide/element IDs and short text outlines (or unclipped source fields via includeSources=true, optionally filtered by slideId). detailed=true returns the editor JSON; use before editing. URLs use the backend port (dev editor also available on port 5173).',
    {
      presentationId: id,
      slideId: id.optional(),
      detailed: z.boolean().default(false),
      includeSources: z.boolean().default(false),
    },
    async (args, api, signal) => {
      const deck = await api.request(`/api/presentations/${args.presentationId}`, { signal })
      return resolvePresentationRead(deck, args, api)
    },
    { readOnly: true }
  ),
  tool(
    'list_templates',
    'List user templates or built-in marketplace templates (builtIn=true), without large slide payloads.',
    { ...page, search: z.string().max(500).default(''), builtIn: z.boolean().default(false) },
    async (args, api, signal) => {
      const value = await api.request(
        args.builtIn ? '/api/marketplace/templates' : '/api/templates',
        { signal }
      )
      const rows = args.builtIn ? value.templates : value
      return paginate(
        rows.map(({ slides: _slides, thumbnail: _thumbnail, ...row }) => row),
        args
      )
    },
    { readOnly: true }
  ),
  tool(
    'get_template',
    'Read a user or built-in template with its slide content.',
    { templateId: id, builtIn: z.boolean().default(false) },
    (args, api, signal) =>
      api.request(
        `${args.builtIn ? '/api/marketplace/templates' : '/api/templates'}/${args.templateId}`,
        { signal }
      ),
    { readOnly: true }
  ),
  tool(
    'list_media',
    'Search uploaded media; returns URLs suitable for image/video/audio src. Paginated.',
    {
      ...page,
      search: z.string().max(500).default(''),
      type: z.enum(['image', 'video', 'audio', 'document']).optional(),
    },
    async (args, api, signal) => {
      const query = new URLSearchParams({
        search: args.search,
        ...(args.type ? { type: args.type } : {}),
      })
      return paginate(await api.request(`/api/media?${query}`, { signal }), args)
    },
    { readOnly: true }
  ),
]
