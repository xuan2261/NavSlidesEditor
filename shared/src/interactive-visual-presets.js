const { buildRayOpticsEmbed } = require('./visual-presets/ray-optics-preset.js')
const {
  buildImageCompareEmbed,
  validateImageUrl,
} = require('./visual-presets/image-compare-preset.js')
const { buildMusicNotationEmbed } = require('./visual-presets/music-notation-preset.js')
const { buildNeuralNetEmbed } = require('./visual-presets/neural-net-preset.js')

const GANTT_MERMAID_SOURCE = [
  'gantt',
  '  title Research Project Timeline',
  '  dateFormat YYYY-MM-DD',
  '  section Phase 1',
  '  Literature Review :done, a1, 2026-01-01, 14d',
  '  Prototype Build :active, a2, after a1, 21d',
  '  section Phase 2',
  '  User Study & Analysis :a3, after a2, 14d',
  '  Paper Draft :a4, after a3, 10d',
].join('\n')

function buildGanttMermaidPreset(options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const width =
    Number.isFinite(Number(opts.width)) && Number(opts.width) > 0 ? Number(opts.width) : 720
  const height =
    Number.isFinite(Number(opts.height)) && Number(opts.height) > 0 ? Number(opts.height) : 380
  return {
    type: 'html',
    embedKind: 'mermaid',
    mermaidSource:
      typeof opts.mermaidSource === 'string' && opts.mermaidSource.trim()
        ? opts.mermaidSource
        : GANTT_MERMAID_SOURCE,
    width,
    height,
  }
}

const INTERACTIVE_VISUAL_PRESET_CATALOG = Object.freeze([
  {
    id: 'ray-optics',
    label: 'Ray Optics Workbench',
    description:
      'Interactive thin-lens and concave-mirror ray-tracing diagram with focal/object sliders and step presets.',
    build: buildRayOpticsEmbed,
  },
  {
    id: 'image-compare',
    label: 'Image Deep-Zoom & Compare',
    description: 'Offline deep-zoom keyframe viewer and before/after split comparison slider.',
    build: buildImageCompareEmbed,
  },
  {
    id: 'music-notation',
    label: 'Music Notation (ABC)',
    description:
      'Interactive ABC treble-staff renderer with Web Audio playback and step-by-step measure reveal.',
    build: buildMusicNotationEmbed,
  },
  {
    id: 'gantt-mermaid',
    label: 'Research Timeline (Gantt)',
    description: 'Mermaid Gantt chart template for project phases, dependencies, and milestones.',
    build: buildGanttMermaidPreset,
  },
  {
    id: 'neural-net',
    label: 'Neural Network',
    description:
      'Interactive offline neural network architecture diagram with Blocks, Tensors, Neurons, and Table views, 4-level zoom, step-by-step playback, and PyTorch export.',
    build: buildNeuralNetEmbed,
  },
])

module.exports = {
  buildRayOpticsEmbed,
  buildImageCompareEmbed,
  buildMusicNotationEmbed,
  buildGanttMermaidPreset,
  buildNeuralNetEmbed,
  validateImageUrl,
  INTERACTIVE_VISUAL_PRESET_CATALOG,
}
