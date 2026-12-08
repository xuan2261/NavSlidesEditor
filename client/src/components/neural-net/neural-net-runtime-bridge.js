import * as sharedPkg from 'revealjs-shared'

const shared = sharedPkg.neuralNet ? sharedPkg : sharedPkg.default || sharedPkg
const nn = shared.neuralNet || {}

export const BROKEN_STEP_TITLE = 'This no longer leads anywhere in the network'

export const {
  clean,
  fromTemplate,
  TEMPLATES = [],
  context,
  contextAll,
  resolve,
  neuralNetPathOk,
  expand,
  stateAt,
  stepText,
  pytorch,
  box,
  still,
  attach,
} = nn

export const buildNeuralNetEmbed = shared.buildNeuralNetEmbed
export const DEFAULT_TOKENS = shared.DEFAULT_TOKENS
export const mergeTokens = shared.mergeTokens
export const isLightColor = shared.isLightColor
export const TEMPLATE_OPTIONS = TEMPLATES.map((tpl) => ({ key: tpl.key, name: tpl.name }))

export function totalSlideSteps(model) {
  return Math.max(0, expand(clean(model)).length - 1)
}

export function stepLabel(step) {
  return step && typeof step === 'object' ? stepText(null, step) : ''
}

export function isBrokenStep(model, step, groups = []) {
  if (!step || typeof step !== 'object') return false
  if (typeof step.zoom === 'string' && step.zoom.trim()) return !neuralNetPathOk(model, step.zoom)
  const groupName = typeof step.open === 'string' ? step.open : step.close
  if (typeof groupName === 'string' && groupName.trim()) {
    const names = Array.isArray(groups)
      ? groups.map((g) => (typeof g === 'string' ? g : g?.name))
      : []
    return !names.includes(groupName)
  }
  return false
}

export function describePreviewState(model, step) {
  const st = stateAt(model, step)
  if (!st) return ''
  if (st.mode === 'build') return st.k === 0 ? 'Before the first layer' : `Layer ${st.k}`
  if (st.mode === 'forward') return `Forward pass · layer ${st.k}`
  if (st.mode === 'backward') return `Backward pass · layer ${st.k}`
  if (st.entry != null && model.steps[st.entry]) return stepLabel(model.steps[st.entry])
  return st.zoom ? `Zoomed to ${st.zoom}` : 'Resting view'
}

export function deriveEditorMetrics(d, spec, preview) {
  const currentModel = clean({ ...d, spec })
  const M = context(d, d.open).M
  const currentHasErrors = context(currentModel, currentModel.open).M.errors.length > 0
  return {
    M,
    currentHasErrors,
    groups: M.groups.map((g) => g.name),
    total: totalSlideSteps(d),
    pytorchCode: pytorch(currentModel),
    nowWords: preview ? describePreviewState(d, preview.step) : '',
  }
}

export function selectSpecLine(textarea, specText, lineNum) {
  if (!textarea) return
  const lines = String(specText || '').split('\n')
  const idx = Math.max(0, Math.min(lines.length - 1, lineNum - 1))
  let start = 0
  for (let i = 0; i < idx; i++) start += lines[i].length + 1
  textarea.focus()
  textarea.setSelectionRange(start, start + lines[idx].length)
  textarea.scrollIntoView?.({ block: 'nearest' })
}

export function swapSteps(steps, index, delta) {
  const target = index + delta
  if (target < 0 || target >= steps.length) return steps
  const next = [...steps]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export function pushHistoryEntry(h, prev, key) {
  const past = key && h.lastKey === key && h.past.length ? h.past : [...h.past.slice(-49), prev]
  return { past, future: [], lastKey: key }
}

export function stepHistoryStack(h, current, dir) {
  const list = dir < 0 ? h.past : h.future
  if (!list.length) return null
  const target = dir < 0 ? list[list.length - 1] : list[0]
  const next =
    dir < 0
      ? { past: h.past.slice(0, -1), future: [current, ...h.future.slice(0, 49)], lastKey: '' }
      : { past: [...h.past.slice(-49), current], future: h.future.slice(1), lastKey: '' }
  return { target, next }
}

export function samePlace(a, b) {
  return (
    a.path === b.path && a.depth === b.depth && JSON.stringify(a.open) === JSON.stringify(b.open)
  )
}

export function dispatchModalKeyDown(ev, ctx) {
  ev.stopPropagation()
  if (ev.key === 'Escape') {
    if (ev.defaultPrevented) return
    ev.preventDefault()
    if (ctx.depth > 0) ctx.zoomOut()
    else if (ctx.preview) ctx.exitPreview()
    else ctx.onClose()
    return
  }
  if (ev.defaultPrevented) return
  if (ev.target?.closest?.('input, textarea, select')) return
  if ((ev.ctrlKey || ev.metaKey) && !ctx.preview) {
    const k = ev.key.toLowerCase()
    if (k === 'z' || k === 'y') {
      ev.preventDefault()
      if (k === 'y' || ev.shiftKey) ctx.redo()
      else ctx.undo()
      return
    }
  }
  if (ctx.preview) {
    const isInteractiveBtn = Boolean(
      ev.target?.closest?.('button, [role="tab"], [role="button"], a[href]')
    )
    if (ev.key === 'ArrowRight' || ev.key === 'PageDown' || (ev.key === ' ' && !isInteractiveBtn)) {
      ev.preventDefault()
      ctx.goStep(ctx.preview.step + 1)
    } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
      ev.preventDefault()
      ctx.goStep(ctx.preview.step - 1)
    }
  }
}

export function wrapDialogShiftTab(ev, dialog) {
  if (ev.defaultPrevented || ev.key !== 'Tab' || !ev.shiftKey || !dialog) return
  if (document.activeElement !== dialog) return
  const sel =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  const nodes = Array.from(dialog.querySelectorAll(sel)).filter(
    (el) => el.getAttribute('aria-hidden') !== 'true' && !el.closest('[hidden]')
  )
  if (!nodes.length) return
  ev.preventDefault()
  nodes[nodes.length - 1].focus()
}

export async function writePytorchClipboard(model) {
  if (!navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable')
  await navigator.clipboard.writeText(pytorch(clean(model)))
}
