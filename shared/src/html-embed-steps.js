const { escapeHtml } = require('./element-renderers.js')

const MAX_STEP_INDEX = 1000

function clampStepStart(raw) {
  if (raw == null || raw === '' || typeof raw === 'boolean') return 1
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return 1
  const floored = Math.floor(n)
  if (floored <= 0) return 1
  return floored > MAX_STEP_INDEX ? MAX_STEP_INDEX : floored
}

function resolveEmbedId(el) {
  if (!el || el.hidden === true || el.type !== 'html' || el.embedKind === 'mermaid') return ''
  const rawId = el.id
  if ((typeof rawId !== 'string' && typeof rawId !== 'number') || !rawId) return ''
  if (typeof rawId === 'number' && !Number.isFinite(rawId)) return ''
  const id = String(rawId)
  return id.trim().length > 0 ? id : ''
}

function htmlEmbedSteps(el) {
  if (!resolveEmbedId(el)) return []
  const rawSteps = el.steps ?? el.htmlSteps ?? el.htmlConfig?.steps
  if (rawSteps == null || rawSteps === '' || typeof rawSteps === 'boolean') return []
  const numSteps = Number(rawSteps)
  const count = Math.floor(numSteps)
  if (!Number.isFinite(numSteps) || count <= 0) return []
  const stepStart = clampStepStart(el.stepStart ?? 1)
  const pairs = []
  for (let k = 1; k <= count; k++) {
    const fragIdx = stepStart - 1 + k
    if (fragIdx > MAX_STEP_INDEX) break
    pairs.push([fragIdx, k])
  }
  return pairs
}

function htmlEmbedStepMarkers(slide) {
  const elements = slide?.elements
  if (!Array.isArray(elements) || elements.length === 0) return ''
  const out = []
  for (const el of elements) {
    const id = resolveEmbedId(el)
    if (!id) continue
    const pairs = htmlEmbedSteps(el)
    if (pairs.length === 0) continue
    const safeId = escapeHtml(id)
    for (const [fragIdx, stepAt] of pairs) {
      out.push(
        `<span class="fragment" data-fragment-index="${fragIdx}" data-html-step="${safeId}" data-html-step-at="${stepAt}" aria-hidden="true" style="position:absolute;"></span>`
      )
    }
  }
  return out.join('')
}

module.exports = {
  clampStepStart,
  htmlEmbedSteps,
  htmlEmbedStepMarkers,
}
