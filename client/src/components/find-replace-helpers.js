import { tableCellText, replaceTableCellText } from 'revealjs-shared'

export function stripHtml(html) {
  if (typeof DOMParser === 'undefined') return String(html || '').replace(/<[^>]*>/g, '')
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  return doc.body.textContent || ''
}

export function createSearchRegex(searchTerm, matchCase, global = true) {
  const flags = `${global ? 'g' : ''}${matchCase ? '' : 'i'}`
  const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(escaped, flags)
}

function replaceTextOutsideTags(html, regex, replaceTerm, global = true) {
  const source = String(html || '')
  const lowerSource = source.toLowerCase()
  let result = ''
  let textBuffer = ''
  let index = 0
  let didReplace = false

  const flushText = () => {
    if (!textBuffer) return
    if (global) {
      result += textBuffer.replace(regex, replaceTerm)
    } else if (didReplace) {
      result += textBuffer
    } else {
      const replaced = textBuffer.replace(regex, replaceTerm)
      didReplace = replaced !== textBuffer
      result += replaced
    }
    textBuffer = ''
  }

  while (index < source.length) {
    const nextTagIndex = source.indexOf('<', index)

    if (nextTagIndex === -1) {
      textBuffer += source.slice(index)
      break
    }

    textBuffer += source.slice(index, nextTagIndex)
    flushText()

    if (
      lowerSource.startsWith('<script', nextTagIndex) ||
      lowerSource.startsWith('<style', nextTagIndex)
    ) {
      const closingTag = lowerSource.startsWith('<script', nextTagIndex) ? '</script>' : '</style>'
      const closingIndex = lowerSource.indexOf(closingTag, nextTagIndex)

      if (closingIndex === -1) {
        result += source.slice(nextTagIndex)
        return result
      }

      const closingEnd = closingIndex + closingTag.length
      result += source.slice(nextTagIndex, closingEnd)
      index = closingEnd
      continue
    }

    const tagEnd = source.indexOf('>', nextTagIndex)
    if (tagEnd === -1) {
      result += source.slice(nextTagIndex)
      return result
    }

    result += source.slice(nextTagIndex, tagEnd + 1)
    index = tagEnd + 1
  }

  flushText()
  return result
}

function hasDocumentWrapper(html) {
  return /<!doctype|<html[\s>]|<head[\s>]/i.test(String(html || ''))
}

function serializeDocument(doc, originalHtml) {
  if (!hasDocumentWrapper(originalHtml)) {
    return doc.body.innerHTML
  }

  const doctype = doc.doctype
    ? `<!DOCTYPE ${doc.doctype.name}${doc.doctype.publicId ? ` PUBLIC "${doc.doctype.publicId}"` : ''}${doc.doctype.systemId ? ` "${doc.doctype.systemId}"` : ''}>`
    : ''

  return `${doctype}${doc.documentElement.outerHTML}`
}

export function replaceInHtml(html, searchTerm, replaceTerm, matchCase, global = true) {
  const regex = createSearchRegex(searchTerm, matchCase, global)
  if (typeof DOMParser === 'undefined') {
    return replaceTextOutsideTags(html, regex, replaceTerm, global)
  }

  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  let didReplace = false
  function walkTextNodes(node) {
    if (!global && didReplace) {
      return
    }
    if (node.nodeType === 1 && ['SCRIPT', 'STYLE'].includes(node.nodeName)) {
      return
    }
    if (node.nodeType === 3) {
      const replaced = node.textContent.replace(regex, replaceTerm)
      didReplace = didReplace || replaced !== node.textContent
      node.textContent = replaced
      return
    }
    node.childNodes.forEach(walkTextNodes)
  }
  walkTextNodes(doc.body)
  return serializeDocument(doc, html)
}

function replaceInTableData(data, regex, replaceTerm) {
  return (data || []).map((row) =>
    (row || []).map((cell) => replaceTableCellText(cell, regex, replaceTerm))
  )
}

/**
 * Replace a single occurrence inside one table cell (pos is index within that cell).
 */
export function replaceOnceInTableCell(
  element,
  searchTerm,
  replaceTerm,
  matchCase,
  tableRow,
  tableCol,
  pos = 0
) {
  if (element?.type !== 'table' || !Array.isArray(element.data)) return element
  const regex = createSearchRegex(searchTerm, matchCase, false)
  const data = element.data.map((row, ri) =>
    (row || []).map((cell, ci) => {
      if (ri !== tableRow || ci !== tableCol) return cell
      return replaceTableCellText(cell, regex, replaceTerm, { start: pos, global: false })
    })
  )
  return { ...element, data }
}

function replaceTimelineEntries(list, regex, replaceTerm) {
  let changed = false
  const next = list.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry
    const updated = { ...entry }
    let entryChanged = false
    for (const key of ['title', 'label', 'description']) {
      if (typeof entry[key] === 'string') {
        const replaced = entry[key].replace(regex, replaceTerm)
        if (replaced !== entry[key]) {
          updated[key] = replaced
          entryChanged = true
        }
      }
    }
    if (entryChanged) changed = true
    return entryChanged ? updated : entry
  })
  return { next, changed }
}

function replaceInChartElement(element, regex, replaceTerm) {
  let changed = false
  const next = { ...element }
  if (typeof element.chartTitle === 'string') {
    const updatedTitle = element.chartTitle.replace(regex, replaceTerm)
    if (updatedTitle !== element.chartTitle) {
      next.chartTitle = updatedTitle
      changed = true
    }
  }
  if (element.chartData) {
    let dataChanged = false
    const nextData = { ...element.chartData }
    if (Array.isArray(element.chartData.labels)) {
      const nextLabels = element.chartData.labels.map((label) => {
        if (typeof label !== 'string') return label
        const replaced = label.replace(regex, replaceTerm)
        if (replaced !== label) dataChanged = true
        return replaced
      })
      if (dataChanged) nextData.labels = nextLabels
    }
    if (Array.isArray(element.chartData.datasets)) {
      let datasetsChanged = false
      const nextDatasets = element.chartData.datasets.map((ds) => {
        if (!ds || typeof ds.label !== 'string') return ds
        const replaced = ds.label.replace(regex, replaceTerm)
        if (replaced === ds.label) return ds
        datasetsChanged = true
        return { ...ds, label: replaced }
      })
      if (datasetsChanged) {
        nextData.datasets = nextDatasets
        dataChanged = true
      }
    }
    if (dataChanged) {
      next.chartData = nextData
      changed = true
    }
  }
  return changed ? next : element
}

function replaceInElement(element, searchTerm, replaceTerm, matchCase, regex) {
  if (element.type === 'text') {
    return {
      ...element,
      content: replaceInHtml(element.content, searchTerm, replaceTerm, matchCase),
    }
  }
  if (element.type === 'code' || element.type === 'markdown' || element.type === 'latex') {
    return { ...element, content: (element.content || '').replace(regex, replaceTerm) }
  }
  if (element.type === 'html') {
    return {
      ...element,
      content: replaceInHtml(element.content || '', searchTerm, replaceTerm, matchCase),
    }
  }
  if (element.type === 'shape') {
    const next = { ...element }
    let changed = false
    if (typeof element.textHtml === 'string' && element.textHtml) {
      const updatedHtml = replaceInHtml(element.textHtml, searchTerm, replaceTerm, matchCase)
      if (updatedHtml !== element.textHtml) {
        next.textHtml = updatedHtml
        changed = true
      }
    }
    if (typeof element.text === 'string' && element.text) {
      const updatedText = element.text.replace(regex, replaceTerm)
      if (updatedText !== element.text) {
        next.text = updatedText
        changed = true
      }
    }
    return changed ? next : element
  }
  if (element.type === 'table' && Array.isArray(element.data)) {
    return {
      ...element,
      data: replaceInTableData(element.data, regex, replaceTerm),
      // mergedCells / styles untouched
    }
  }
  if (element.type === 'chart') return replaceInChartElement(element, regex, replaceTerm)
  if (element.type === 'timeline') {
    const next = { ...element }
    let changed = false
    if (Array.isArray(element.events)) {
      const res = replaceTimelineEntries(element.events, regex, replaceTerm)
      if (res.changed) {
        next.events = res.next
        changed = true
      }
    }
    if (Array.isArray(element.items)) {
      const res = replaceTimelineEntries(element.items, regex, replaceTerm)
      if (res.changed) {
        next.items = res.next
        changed = true
      }
    }
    return changed ? next : element
  }
  if (element.type === 'image') {
    const next = { ...element }
    let changed = false
    for (const key of ['alt', 'citationText']) {
      if (typeof element[key] === 'string') {
        const replaced = element[key].replace(regex, replaceTerm)
        if (replaced !== element[key]) {
          next[key] = replaced
          changed = true
        }
      }
    }
    return changed ? next : element
  }
  return element
}

/** Collect searchable plain segments for match counting (keeps Find UI in sync with replace). */
export function collectElementSearchMatches(el, searchTerm, matchCase) {
  if (!searchTerm || !el) return []
  const term = matchCase ? searchTerm : searchTerm.toLowerCase()
  const hits = []
  const pushFromText = (text, extra = {}) => {
    const compare = matchCase ? text : text.toLowerCase()
    let pos = 0
    while ((pos = compare.indexOf(term, pos)) !== -1) {
      hits.push({ elementId: el.id, elementType: el.type, pos, ...extra })
      pos += term.length
    }
  }
  if (el.type === 'text') pushFromText(stripHtml(el.content))
  else if (el.type === 'code' || el.type === 'markdown' || el.type === 'latex')
    pushFromText(el.content || '')
  else if (el.type === 'html') pushFromText(stripHtml(el.content || ''))
  else if (el.type === 'shape') {
    if (el.textHtml) pushFromText(stripHtml(el.textHtml), { field: 'textHtml' })
    else if (el.text) pushFromText(el.text)
  } else if (el.type === 'table' && Array.isArray(el.data)) {
    el.data.forEach((row, ri) => {
      ;(row || []).forEach((cell, ci) => {
        pushFromText(tableCellText(cell), { tableRow: ri, tableCol: ci })
      })
    })
  } else if (el.type === 'chart') {
    if (typeof el.chartTitle === 'string' && el.chartTitle)
      pushFromText(el.chartTitle, { field: 'chartTitle' })
    ;(el.chartData?.labels || []).forEach((label, ci) => {
      if (typeof label === 'string' && label) pushFromText(label, { chartLabelIndex: ci })
    })
    ;(el.chartData?.datasets || []).forEach((ds, di) => {
      if (typeof ds?.label === 'string' && ds.label)
        pushFromText(ds.label, { chartDatasetIndex: di })
    })
  } else if (el.type === 'timeline') {
    const entries = Array.isArray(el.events) && el.events.length ? el.events : el.items || []
    entries.forEach((entry, ti) => {
      const title = entry?.title ?? entry?.label
      if (typeof title === 'string' && title)
        pushFromText(title, { timelineIndex: ti, field: 'title' })
      if (typeof entry?.description === 'string' && entry.description)
        pushFromText(entry.description, { timelineIndex: ti, field: 'description' })
    })
  } else if (el.type === 'image') {
    if (typeof el.alt === 'string' && el.alt) pushFromText(el.alt, { field: 'alt' })
    if (typeof el.citationText === 'string' && el.citationText)
      pushFromText(el.citationText, { field: 'citationText' })
  }
  return hits
}

export function replaceAllInSlides(slides, searchTerm, replaceTerm, matchCase) {
  const regex = createSearchRegex(searchTerm, matchCase)
  const mapElements = (elements) =>
    (elements || []).map((element) =>
      replaceInElement(element, searchTerm, replaceTerm, matchCase, regex)
    )
  return slides.map((slide) => ({
    ...slide,
    elements: mapElements(slide.elements),
    // Vertical child slides carry their own elements — replace there too so a
    // Replace All on a deck with vertical stacks is not silently partial.
    ...(slide.children
      ? {
          children: slide.children.map((child) => ({
            ...child,
            elements: mapElements(child.elements),
          })),
        }
      : {}),
  }))
}
