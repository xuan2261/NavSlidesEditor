const { isRichTableCell, tableCellText, updateTableCellText } = require('./table-cell-utils.js')

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const ARRAY_INDEX_RE = /^(0|[1-9]\d*)$/
const isUnsafeKey = (key) => typeof key === 'symbol' || UNSAFE_KEYS.has(String(key))

function pushField(out, path, kind, value) {
  if (typeof value === 'string' && value.trim().length > 0) out.push({ path, kind, value })
}

function collectChartFields(el, out) {
  pushField(out, ['chartTitle'], 'plain', el.chartTitle)
  pushField(out, ['axisTitles', 'category'], 'plain', el.axisTitles?.category)
  pushField(out, ['axisTitles', 'value'], 'plain', el.axisTitles?.value)
  el.chartData?.labels?.forEach((l, i) => pushField(out, ['chartData', 'labels', i], 'plain', l))
  el.chartData?.datasets?.forEach((ds, i) =>
    pushField(out, ['chartData', 'datasets', i, 'label'], 'plain', ds?.label)
  )
}

function collectTimelineFields(el, out) {
  el.events?.forEach((ev, i) => {
    pushField(out, ['events', i, 'title'], 'plain', ev?.title)
    pushField(out, ['events', i, 'description'], 'plain', ev?.description)
  })
  el.items?.forEach((item, i) => {
    pushField(out, ['items', i, 'label'], 'plain', item?.label)
    pushField(out, ['items', i, 'description'], 'plain', item?.description)
  })
}

function collectGameFields(el, out) {
  if (el.config && typeof el.config === 'object') {
    const c = el.config
    pushField(out, ['config', 'title'], 'plain', c.title)
    pushField(out, ['config', 'prompt'], 'plain', c.prompt)
    pushField(out, ['config', 'question'], 'plain', c.question)
    c.options?.forEach((o, i) =>
      pushField(out, ['config', 'options', i, 'label'], 'plain', o?.label)
    )
    c.questions?.forEach((q, i) =>
      pushField(out, ['config', 'questions', i, 'question'], 'plain', q?.question)
    )
    return
  }
  const gt = typeof el.gameType === 'string' ? el.gameType : ''
  if (gt && el[gt] && typeof el[gt] === 'object' && !Array.isArray(el[gt])) {
    const c = el[gt]
    pushField(out, [gt, 'title'], 'plain', c.title)
    pushField(out, [gt, 'prompt'], 'plain', c.prompt)
    c.options?.forEach((o, i) => pushField(out, [gt, 'options', i, 'text'], 'plain', o?.text))
    c.questions?.forEach((q, i) =>
      pushField(out, [gt, 'questions', i, 'prompt'], 'plain', q?.prompt)
    )
  }
}

function textFields(el) {
  if (!el || typeof el !== 'object') return []
  const out = []
  switch (el.type) {
    case 'text':
      pushField(out, ['content'], 'html', el.content)
      break
    case 'shape':
      pushField(out, ['text'], 'plain', el.text)
      pushField(out, ['textHtml'], 'html', el.textHtml)
      break
    case 'markdown':
      pushField(out, ['content'], 'plain', el.content)
      break
    case 'table':
      if (Array.isArray(el.data)) {
        el.data.forEach((row, r) => {
          if (!Array.isArray(row)) return
          row.forEach((cell, c) => {
            if (typeof cell === 'string') pushField(out, ['data', r, c], 'plain', cell)
            else if (isRichTableCell(cell))
              pushField(out, ['data', r, c], 'plain', tableCellText(cell))
          })
        })
      }
      break
    case 'chart':
      collectChartFields(el, out)
      break
    case 'image':
      pushField(out, ['alt'], 'plain', el.alt)
      pushField(out, ['longDescription'], 'plain', el.longDescription)
      pushField(out, ['citationText'], 'plain', el.citationText)
      break
    case 'timeline':
      collectTimelineFields(el, out)
      break
    case 'video':
    case 'audio':
      pushField(out, ['transcript'], 'plain', el.transcript)
      pushField(out, ['audioDescription'], 'plain', el.audioDescription)
      break
    case 'game':
      collectGameFields(el, out)
      break
    case 'html':
      if (
        el.embedKind === 'neural-net' &&
        el.neuralNetConfig &&
        typeof el.neuralNetConfig === 'object'
      ) {
        pushField(out, ['neuralNetConfig', 'title'], 'plain', el.neuralNetConfig.title)
      }
      break
  }
  return out
}

function slideTextFields(slide) {
  if (!slide || typeof slide !== 'object') return []
  const out = []
  pushField(out, ['notes'], 'plain', slide.notes)
  pushField(out, ['speakerNotes'], 'plain', slide.speakerNotes)
  pushField(out, ['section'], 'plain', slide.section)
  return out
}

function deckTextFields(deck) {
  if (!deck || typeof deck !== 'object') return []
  const out = []
  pushField(out, ['title'], 'plain', deck.title)
  deck.sequenceSections?.forEach((sec, i) => {
    if (typeof sec === 'string') pushField(out, ['sequenceSections', i], 'plain', sec)
    else if (sec && typeof sec === 'object') {
      pushField(out, ['sequenceSections', i, 'label'], 'plain', sec.label)
    }
  })
  return out
}

function writeAt(node, path, index, value) {
  const key = path[index]
  const isLast = index === path.length - 1
  if (Array.isArray(node)) {
    if (typeof key !== 'number' && !ARRAY_INDEX_RE.test(String(key))) return node
    const i = Number(key)
    const copy = node.slice()
    if (isLast) {
      copy[i] =
        isRichTableCell(copy[i]) && typeof value === 'string'
          ? updateTableCellText(copy[i], value)
          : value
      return copy
    }
    const cur = copy[i]
    const child =
      cur && typeof cur === 'object' ? cur : typeof path[index + 1] === 'number' ? [] : {}
    copy[i] = writeAt(child, path, index + 1, value)
    return copy
  }
  const copy = { ...node }
  const cur = Object.prototype.hasOwnProperty.call(node, key) ? node[key] : undefined
  if (isLast) {
    copy[key] =
      isRichTableCell(cur) && typeof value === 'string' ? updateTableCellText(cur, value) : value
    return copy
  }
  const child = cur && typeof cur === 'object' ? cur : typeof path[index + 1] === 'number' ? [] : {}
  copy[key] = writeAt(child, path, index + 1, value)
  return copy
}

function setAtPath(obj, path, value) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(path) || !path.length) return obj
  if (path.some(isUnsafeKey)) return obj
  return writeAt(obj, path, 0, value)
}

function setTextField(el, path, value) {
  return setAtPath(el, path, value)
}

module.exports = { textFields, slideTextFields, deckTextFields, setAtPath, setTextField }
