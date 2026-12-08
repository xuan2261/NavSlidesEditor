import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../data/slide-constants'
import {
  DEFAULT_TOKENS,
  box,
  buildNeuralNetEmbed,
  clean,
  fromTemplate,
  isLightColor,
  mergeTokens,
  totalSlideSteps,
} from './neural-net-runtime-bridge'

const HEX_6 = /^#[0-9a-f]{6}$/i
const HEX_3 = /^#([0-9a-f]{3})$/i

function normalizeHex(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (HEX_6.test(trimmed)) return trimmed
  const short = HEX_3.exec(trimmed)
  if (!short) return null
  const [r, g, b] = short[1]
  return `#${r}${r}${g}${g}${b}${b}`
}

export function resolveSlideBackdrop(slide, presentation) {
  const tokens = mergeTokens(
    mergeTokens(DEFAULT_TOKENS, presentation?.designTokens),
    slide?.designTokens
  )
  const tokenBg = tokens?.colors?.bg || DEFAULT_TOKENS.colors.bg
  const bg = slide?.background

  if (bg?.type === 'fx') {
    return { background: bg.fx?.fallbackColor || '#0d0221', isDark: true }
  }
  if (bg?.type === 'gradient') {
    return { background: bg.gradient || tokenBg, isDark: true }
  }
  if (bg?.type === 'image') {
    return { background: tokenBg, isDark: true }
  }

  const candidate = bg?.type === 'color' && bg.color ? bg.color : tokenBg
  const hex = normalizeHex(candidate)
  if (hex) {
    return { background: hex, isDark: !isLightColor(hex) }
  }
  return {
    background: typeof candidate === 'string' && candidate.trim() ? candidate : tokenBg,
    isDark: true,
  }
}

export function resolvePreviewBg(slideBg, theme) {
  const isLightTheme = theme === 'light'
  const hex = normalizeHex(slideBg)
  if (hex && isLightColor(hex) === isLightTheme) return hex
  return isLightTheme ? '#f4f6f8' : '#111622'
}

export function buildNewNeuralNetEditorState(slide, presentation) {
  const { background, isDark } = resolveSlideBackdrop(slide, presentation)
  return {
    embedKind: 'neural-net',
    elementId: null,
    neuralNetConfig: fromTemplate('lenet', isDark),
    aspect: undefined,
    slideBg: background,
  }
}

export function buildEditNeuralNetEditorState(element, slide, presentation) {
  const { background, isDark } = resolveSlideBackdrop(slide, presentation)
  const width = Number(element?.width)
  const height = Number(element?.height)
  const aspect = width > 0 && height > 0 ? Math.round((width / height) * 100) / 100 : undefined
  const neuralNetConfig = element?.neuralNetConfig
    ? clean(element.neuralNetConfig)
    : fromTemplate('lenet', isDark)
  return {
    embedKind: 'neural-net',
    elementId: element.id,
    neuralNetConfig,
    aspect,
    slideBg: background,
  }
}

export function buildNeuralNetElementPatch(
  model,
  { isNew = false, existingElement = null, presentation = null } = {}
) {
  const cfg = clean(model)
  const slideW = Number(presentation?.resolution?.width) || CANVAS_WIDTH
  const slideH = Number(presentation?.resolution?.height) || CANVAS_HEIGHT
  let width
  let height
  let position = {}

  if (isNew || !existingElement?.width || !existingElement?.height) {
    const natural = box(cfg)
    const scale = Math.min(1, (slideW * 0.9) / natural.w, (slideH * 0.82) / natural.h)
    width = Math.max(120, Math.round(natural.w * scale))
    height = Math.max(60, Math.round(natural.h * scale))
    if (isNew) {
      position = {
        x: Math.round((slideW - width) / 2),
        y: Math.round((slideH - height) / 2),
      }
    }
  } else {
    width = Math.round(Number(existingElement.width))
    height = Math.round(Number(existingElement.height))
  }

  const built = buildNeuralNetEmbed({ neuralNetConfig: cfg, width, height })
  return {
    ...position,
    width: built.width,
    height: built.height,
    embedKind: 'neural-net',
    neuralNetConfig: built.neuralNetConfig,
    steps: typeof built.steps === 'number' ? built.steps : totalSlideSteps(cfg),
    stepStart: built.stepStart,
    content: built.content,
    htmlDependencies: built.htmlDependencies,
  }
}

export function commitNeuralNetEditorState(
  state,
  { getActiveSlide, presentation, addElement, updateElement }
) {
  if (!state || state.embedKind !== 'neural-net') return null
  const slide = getActiveSlide?.()
  if (slide?.locked) return null

  if (!state.elementId) {
    const patch = buildNeuralNetElementPatch(state.neuralNetConfig, {
      isNew: true,
      presentation,
    })
    return addElement('html', patch)
  }

  const existingElement = slide?.elements?.find((el) => el.id === state.elementId)
  if (!existingElement || existingElement.locked) return null
  const patch = buildNeuralNetElementPatch(state.neuralNetConfig, {
    isNew: false,
    existingElement,
    presentation,
  })
  updateElement(state.elementId, patch)
  return { ...existingElement, ...patch }
}
