import {
  SVG_NAMESPACE,
  SAFE_SVG_TAGS,
  TEXT_ONLY_SVG_TAGS,
  sanitizeSvgReference,
  sanitizeSvgStyle,
  isSvgRefAttr,
  isAllowedPrefixedSvgAttr,
  isBlockedSvgAttr,
  hasUnsafeSvgAttrValue,
} from 'revealjs-shared/src/svg-safety-rules.js'

function sanitizeElementAttributes(node) {
  for (const attribute of Array.from(node.attributes)) {
    const fullName = attribute.name.toLowerCase()
    const colonIndex = fullName.indexOf(':')
    const prefix = colonIndex >= 0 ? fullName.slice(0, colonIndex) : ''
    const localName = colonIndex >= 0 ? fullName.slice(colonIndex + 1) : fullName

    if (fullName === 'xmlns') {
      if (attribute.value.trim() !== SVG_NAMESPACE) node.removeAttributeNode(attribute)
      continue
    }
    if (prefix && !isAllowedPrefixedSvgAttr(prefix, localName, attribute.value)) {
      node.removeAttributeNode(attribute)
      continue
    }
    if (isBlockedSvgAttr(fullName, localName)) {
      node.removeAttributeNode(attribute)
      continue
    }
    if (isSvgRefAttr(fullName, localName)) {
      const safeRef = sanitizeSvgReference(attribute.value)
      if (attribute.namespaceURI) {
        node.setAttributeNS(attribute.namespaceURI, attribute.name, safeRef)
      } else {
        node.setAttribute(attribute.name, safeRef)
      }
      continue
    }
    if (fullName === 'style') {
      const safeStyle = sanitizeSvgStyle(attribute.value)
      if (safeStyle) node.setAttribute('style', safeStyle)
      else node.removeAttributeNode(attribute)
      continue
    }
    if (hasUnsafeSvgAttrValue(attribute.value)) {
      node.removeAttributeNode(attribute)
    }
  }
}

function cleanSvgSubtree(node, textOnly = false) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) continue
    if (child.nodeType !== 1 || textOnly) {
      child.remove()
      continue
    }
    const tag = String(child.localName || '').toLowerCase()
    const ns = child.namespaceURI
    if ((ns && ns !== SVG_NAMESPACE) || !SAFE_SVG_TAGS.has(tag)) {
      child.remove()
      continue
    }
    sanitizeElementAttributes(child)
    cleanSvgSubtree(child, TEXT_ONLY_SVG_TAGS.has(tag))
  }
}

export function sanitizeSvgContent(svgContent) {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return ''
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(String(svgContent || ''), 'image/svg+xml')
  const root = doc.documentElement
  // Fail closed on parsererror, missing/non-SVG root, or wrong namespace instead of falling back to regex.
  if (
    !root ||
    String(root.localName || '').toLowerCase() !== 'svg' ||
    (root.namespaceURI && root.namespaceURI !== SVG_NAMESPACE) ||
    doc.querySelector('parsererror')
  ) {
    return ''
  }

  sanitizeElementAttributes(root)
  cleanSvgSubtree(root, false)

  if (typeof XMLSerializer !== 'undefined') {
    return new XMLSerializer().serializeToString(root)
  }
  return root.outerHTML
}
