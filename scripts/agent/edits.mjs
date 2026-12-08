import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import shared from 'revealjs-shared'
import { ELEMENT_DEFAULTS, DEFAULT_POSITIONS } from '../../client/src/data/element-defaults.js'
import schemas from '../../server/middleware/schemas.js'
import { AgentError, id, object } from './contracts.mjs'

const properties = { properties: object }
const slideTarget = { slideId: id }
const posInt = z.number().int().positive()
const opObj = (op, s) => z.object({ op: z.literal(op), ...s }).strict()
export const editOperation = z.discriminatedUnion('op', [
  opObj('add_slide', { slide: object, at: posInt.optional(), parentSlideId: id.optional() }),
  opObj('update_slide', { ...slideTarget, ...properties }),
  opObj('remove_slide', slideTarget),
  opObj('move_slide', { ...slideTarget, to: posInt }),
  opObj('add_element', { ...slideTarget, element: object }),
  opObj('update_element', { ...slideTarget, elementId: id, ...properties }),
  opObj('remove_element', { ...slideTarget, elementId: id }),
])

const HINT =
  'Read the deck using get_presentation; use current IDs and inspect edit_presentation --help.'
const fail = (code, msg, status) => {
  throw new AgentError(code, msg, HINT, status)
}
const has = (o, k) => Object.hasOwn(o, k)
const isPlain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const NN_KEYS = ['neuralNetConfig', 'template', 'width', 'height']

function checkNNConfig(o) {
  if (has(o, 'neuralNetConfig') && o.neuralNetConfig !== undefined && !isPlain(o.neuralNetConfig))
    fail('INVALID_NEURAL_NET_CONFIG', 'neuralNetConfig must be a plain object.')
}

function buildNN(src, prev = null) {
  checkNNConfig(src)
  const tpl = typeof src.template === 'string' ? src.template.trim() : ''
  const opts = {}
  if (tpl) {
    const dark = (src.neuralNetConfig?.theme ?? prev?.theme) !== 'light'
    opts.neuralNetConfig = { ...shared.neuralNet.fromTemplate(tpl, dark), ...src.neuralNetConfig }
  } else if (prev || src.neuralNetConfig) {
    opts.neuralNetConfig = { ...prev, ...src.neuralNetConfig }
  }
  if (src.width !== undefined) opts.width = src.width
  if (src.height !== undefined) opts.height = src.height
  return shared.buildNeuralNetEmbed(opts)
}

export function makeElement(source) {
  const defaults = ELEMENT_DEFAULTS[source.type]
  const pos = DEFAULT_POSITIONS[source.type] || { x: 0, y: 0 }
  const isNN =
    source.type === 'html' &&
    (source.embedKind === 'neural-net' ||
      (!source.embedKind && source.neuralNetConfig !== undefined))
  if (isNN) {
    const { template: _tpl, ...rest } = source
    const built = buildNN(source)
    const width = rest.width ?? built.width
    const height = rest.height ?? built.height
    const x = pos.x === 'center' ? (960 - width) / 2 : pos.x
    const y = pos.y === 'center' ? (540 - height) / 2 : pos.y
    const content =
      typeof rest.content === 'string' && rest.content.trim() ? rest.content : built.content
    return {
      ...defaults,
      ...built,
      x,
      y,
      ...rest,
      embedKind: 'neural-net',
      neuralNetConfig: built.neuralNetConfig,
      content,
      width,
      height,
      htmlDependencies: rest.htmlDependencies ?? built.htmlDependencies,
      steps: rest.steps ?? built.steps,
      stepStart: rest.stepStart ?? built.stepStart,
      id: rest.id || randomUUID(),
    }
  }
  const size = { ...defaults, ...source }
  const x = pos.x === 'center' ? (960 - size.width) / 2 : pos.x
  const y = pos.y === 'center' ? (540 - size.height) / 2 : pos.y
  const result = { ...defaults, x, y, ...source, id: source.id || randomUUID() }
  return source.type === 'line' ? shared.normalizeLineElement(result) : result
}

export function makeSlide(s) {
  const kids = s.children ? { children: s.children.map(makeSlide) } : {}
  return { ...s, id: s.id || randomUUID(), elements: (s.elements || []).map(makeElement), ...kids }
}

function locate(slides, slideId) {
  for (let i = 0; i < slides.length; i++) {
    if (slides[i].id === slideId) return { slide: slides[i], siblings: slides, index: i }
    const found = locate(slides[i].children || [], slideId)
    if (found) return found
  }
  return null
}

function forbidIdentity(props) {
  if (has(props, 'id') || has(props, 'type'))
    fail('IMMUTABLE_IDENTITY', 'An edit cannot replace an existing ID or element type.')
}

export function validateSlideIdentities(slides) {
  const sIds = new Set()
  const eIds = new Set()
  const visit = (items) => {
    for (const s of items) {
      if (!s.id || sIds.has(s.id))
        fail('DUPLICATE_ID', 'Every slide must have a unique nonempty ID.')
      sIds.add(s.id)
      for (const e of s.elements || []) {
        if (!e.id || eIds.has(e.id))
          fail('DUPLICATE_ID', 'Every element must have a unique nonempty ID across the deck.')
        eIds.add(e.id)
      }
      visit(s.children || [])
    }
  }
  visit(slides)
}

function patchElement(slide, ei, props) {
  forbidIdentity(props)
  const cur = slide.elements[ei]
  if (cur.type === 'html') checkNNConfig(props)
  const prevCfg = isPlain(cur.neuralNetConfig) ? cur.neuralNetConfig : null
  Object.assign(cur, props)
  if (cur.type === 'line') return void (slide.elements[ei] = shared.normalizeLineElement(cur))
  if (cur.type === 'html' && !cur.embedKind && isPlain(props.neuralNetConfig))
    cur.embedKind = 'neural-net'
  const hit = NN_KEYS.some((k) => has(props, k)) || props.embedKind === 'neural-net'
  if (cur.type !== 'html' || cur.embedKind !== 'neural-net' || has(props, 'content') || !hit) return
  const built = buildNN({ ...props, width: cur.width, height: cur.height }, prevCfg)
  Object.assign(cur, {
    neuralNetConfig: built.neuralNetConfig,
    content: built.content,
    htmlDependencies: built.htmlDependencies,
    steps: has(props, 'steps') ? props.steps : built.steps,
    stepStart: has(props, 'stepStart') ? props.stepStart : built.stepStart,
  })
  delete cur.template
}

export function applyEdits(presentation, operations) {
  const slides = structuredClone(presentation.slides || [])
  for (const op of operations) {
    if (op.op === 'add_slide') {
      const parent = op.parentSlideId ? locate(slides, op.parentSlideId)?.slide : null
      if (op.parentSlideId && !parent) fail('SLIDE_NOT_FOUND', 'Parent slide ID was not found.')
      const target = parent ? (parent.children ||= []) : slides
      const at = op.at === undefined ? target.length : op.at - 1
      if (at > target.length)
        fail('INVALID_POSITION', 'Insert position must be between 1 and slide count + 1.')
      target.splice(at, 0, makeSlide(op.slide))
      continue
    }
    const found = locate(slides, op.slideId)
    if (!found) fail('SLIDE_NOT_FOUND', `Slide ${op.slideId} was not found.`)
    const { slide, siblings, index } = found
    if (op.op === 'update_slide')
      (forbidIdentity(op.properties), Object.assign(slide, op.properties))
    else if (op.op === 'remove_slide') siblings.splice(index, 1)
    else if (op.op === 'move_slide') {
      if (op.to > siblings.length)
        fail('INVALID_POSITION', 'Move destination must be within the sibling slide count.')
      siblings.splice(op.to - 1, 0, siblings.splice(index, 1)[0])
    } else if (op.op === 'add_element') (slide.elements ||= []).push(makeElement(op.element))
    else {
      const ei = (slide.elements || []).findIndex((e) => e.id === op.elementId)
      if (ei < 0)
        fail('ELEMENT_NOT_FOUND', `Element ${op.elementId} was not found on slide ${op.slideId}.`)
      if (op.op === 'remove_element') slide.elements.splice(ei, 1)
      else patchElement(slide, ei, op.properties)
    }
  }
  validateSlideIdentities(slides)
  const extra = presentation.layoutMasters ? { layoutMasters: presentation.layoutMasters } : {}
  return schemas.updatePresentationSchema.parse({ slides, ...extra }).slides
}

export function requireGeneration(deck, expected) {
  if (expected !== undefined && expected !== deck.aggregateGeneration)
    throw new AgentError(
      'STALE_GENERATION',
      'The deck generation changed or is not generation-backed.',
      'Read current state and review the changes before editing.',
      409
    )
}
