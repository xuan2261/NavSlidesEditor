import familyOperations from 'revealjs-shared/src/pptx-family-operations.js'
import textMaterialization from 'revealjs-shared/src/pptx-text-materialization.js'
import semanticRecords from 'revealjs-shared/src/pptx-semantic-records.js'
import { DEFAULT_TEXT_COLOR, normalizeCssColor } from './export-pptx-color-utils'

const { familyCompatibilityElement } = familyOperations
const { materializeTextDocument } = textMaterialization
const { semanticDefinition, semanticInstance } = semanticRecords

const ALIGN_MAP = { l: 'left', ctr: 'center', r: 'right', just: 'justify' }

function getAttr(node, name) {
  return (node?.attributes || []).find((a) => a.name === name)?.value
}

function childByType(node, type) {
  return (node?.children || []).find((child) => child?.type === type)
}

function childrenByType(node, type) {
  return (node?.children || []).filter((child) => child?.type === type)
}

function ommlNodeText(node) {
  if (!node || typeof node !== 'object') return ''
  const type = node.type || ''
  if (type === 't') return typeof node.text === 'string' ? node.text : ''
  if (
    type.endsWith('Pr') ||
    type === 'ctrlPr' ||
    type === 'argPr' ||
    type === 'mcs' ||
    type === 'mc'
  )
    return ''
  if (type === 'f') {
    const num = ommlNodeText(childByType(node, 'num')).trim()
    const den = ommlNodeText(childByType(node, 'den')).trim()
    return num || den ? `(${num})/(${den})` : ''
  }
  if (type === 'sSup') {
    const base = ommlNodeText(childByType(node, 'e'))
    const sup = ommlNodeText(childByType(node, 'sup'))
    return sup ? `${base}^${sup}` : base
  }
  if (type === 'sSub') {
    const base = ommlNodeText(childByType(node, 'e'))
    const sub = ommlNodeText(childByType(node, 'sub'))
    return sub ? `${base}_${sub}` : base
  }
  if (type === 'sSubSup') {
    const base = ommlNodeText(childByType(node, 'e'))
    const sub = ommlNodeText(childByType(node, 'sub'))
    const sup = ommlNodeText(childByType(node, 'sup'))
    return `${base}${sub ? `_${sub}` : ''}${sup ? `^${sup}` : ''}`
  }
  if (type === 'rad') {
    const deg = ommlNodeText(childByType(node, 'deg')).trim()
    const body = ommlNodeText(childByType(node, 'e')).trim()
    return `${deg ? `${deg}√` : '√'}(${body})`
  }
  if (type === 'd') {
    const dPr = childByType(node, 'dPr')
    const beg = getAttr(childByType(dPr, 'begChr'), 'val') ?? '('
    const end = getAttr(childByType(dPr, 'endChr'), 'val') ?? ')'
    const sep = getAttr(childByType(dPr, 'sepChr'), 'val') ?? ','
    const items = childrenByType(node, 'e').map((e) => ommlNodeText(e))
    return `${beg}${items.join(sep)}${end}`
  }
  if (type === 'nary') {
    const naryPr = childByType(node, 'naryPr')
    const chr = getAttr(childByType(naryPr, 'chr'), 'val') ?? '∫'
    const sub = ommlNodeText(childByType(node, 'sub')).trim()
    const sup = ommlNodeText(childByType(node, 'sup')).trim()
    const body = ommlNodeText(childByType(node, 'e')).trim()
    return `${chr}${sub ? `_${sub}` : ''}${sup ? `^${sup}` : ''}(${body})`
  }
  if (type === 'func') {
    const fn = ommlNodeText(childByType(node, 'fName')).trim()
    const body = ommlNodeText(childByType(node, 'e')).trim()
    return `${fn}(${body})`
  }
  if (type === 'm') {
    const rows = childrenByType(node, 'mr').map((row) =>
      childrenByType(row, 'e')
        .map((cell) => ommlNodeText(cell).trim())
        .join(', ')
    )
    return `[${rows.join('; ')}]`
  }
  return (node.children || []).map(ommlNodeText).join('')
}

export function extractOmmlPlainText(ommlDocument) {
  if (!ommlDocument?.root) return ''
  return ommlNodeText(ommlDocument.root).trim()
}

export function extractTextDocumentPlainText(textDocument) {
  if (!Array.isArray(textDocument?.paragraphs)) return ''
  return textDocument.paragraphs
    .map((paragraph) =>
      (paragraph.runs || [])
        .map((run) => {
          if (run.kind === 'break') return '\n'
          if (run.kind === 'equation') return extractOmmlPlainText(run.ommlDocument)
          return run.text || ''
        })
        .join('')
    )
    .join('\n')
    .trim()
}

export function materializeSemanticExportElement(element, pptxSemantic) {
  if (!pptxSemantic || !element?.pptxInstanceId) return element
  try {
    return familyCompatibilityElement(pptxSemantic, element)
  } catch {
    return element
  }
}

function resolveSemanticTextDocument(element, pptxSemantic) {
  if (element?.pptxTextDocument) return element.pptxTextDocument
  if (!pptxSemantic || !element?.pptxInstanceId) return null
  try {
    const materialized = materializeTextDocument(pptxSemantic, element.pptxInstanceId)
    if (materialized) return materialized
  } catch {
    // Fall back to raw semantic definition/override textDocument when full text context is absent.
  }
  try {
    const instance = semanticInstance(pptxSemantic, element.pptxInstanceId)
    const source = semanticDefinition(pptxSemantic, instance?.definitionId)?.content?.textDocument
    if (!source) return null
    return instance?.overrides?.components?.[source.componentId]?.textDocument ?? source
  } catch {
    return null
  }
}

function resolveRunColor(color, fallbackColor) {
  if (color?.kind === 'srgb' && color.value) {
    return normalizeCssColor(`#${color.value}`, DEFAULT_TEXT_COLOR).color
  }
  if (fallbackColor) return normalizeCssColor(fallbackColor, DEFAULT_TEXT_COLOR).color
  return undefined
}

export function extractSemanticTextRuns(element, pptxSemantic, baseStyle = {}) {
  const textDocument = resolveSemanticTextDocument(element, pptxSemantic)
  if (!Array.isArray(textDocument?.paragraphs) || !textDocument.paragraphs.length) return []

  const paragraphRuns = []
  for (const paragraph of textDocument.paragraphs) {
    const align = ALIGN_MAP[paragraph.properties?.alignment] || baseStyle.align
    const defaultProps = paragraph.defaultRunProperties || {}
    const runs = []

    for (const run of paragraph.runs || []) {
      if (run.kind === 'break') {
        runs.push({ text: '', options: { breakLine: true } })
        continue
      }
      const props = { ...defaultProps, ...(run.properties || {}) }
      const text =
        run.kind === 'equation' ? extractOmmlPlainText(run.ommlDocument) : String(run.text ?? '')
      if (!text) continue

      const options = {}
      if (props.bold) options.bold = true
      if (props.italic || run.kind === 'equation') options.italic = true
      if (props.underline && props.underline !== 'none') options.underline = true
      if (props.strike && props.strike !== 'noStrike') options.strike = true
      const fontFace = props.fontLatin?.typeface || baseStyle.fontFace
      if (fontFace) options.fontFace = fontFace
      if (Number.isFinite(Number(props.fontSizePt)) && Number(props.fontSizePt) > 0) {
        options.fontSize = Math.round(Number(props.fontSizePt) * 10) / 10
      } else if (baseStyle.fontSizePt) {
        options.fontSize = baseStyle.fontSizePt
      }
      const color = resolveRunColor(props.color, baseStyle.color)
      if (color) options.color = color
      runs.push({ text, options })
    }

    if (runs.length) paragraphRuns.push({ align, runs })
  }

  const output = []
  paragraphRuns.forEach((paragraph, paragraphIndex) => {
    paragraph.runs.forEach((run, runIndex) => {
      const options = { ...run.options }
      if (runIndex === 0 && paragraph.align) options.align = paragraph.align
      const isLastRun = runIndex === paragraph.runs.length - 1
      if (isLastRun && paragraphIndex < paragraphRuns.length - 1) options.breakLine = true
      output.push({ text: run.text, options })
    })
  })
  return output
}
