const { parseFragment, serialize } = require('parse5')
const {
  SVG_NAMESPACE,
  SAFE_SVG_TAGS,
  TEXT_ONLY_SVG_TAGS,
  sanitizeSvgReference,
  sanitizeSvgStyle,
  isSvgRefAttr,
  isAllowedPrefixedSvgAttr,
  isBlockedSvgAttr,
  hasUnsafeSvgAttrValue,
} = require('./svg-safety-rules.js')

function sanitizeSvgAttrs(attrs) {
  return (attrs || []).flatMap((attribute) => {
    const prefix = attribute.prefix || ''
    const localName = String(attribute.name || '').toLowerCase()
    const fullName = prefix ? `${prefix.toLowerCase()}:${localName}` : localName

    if (fullName === 'xmlns') {
      return String(attribute.value || '').trim() === SVG_NAMESPACE ? [attribute] : []
    }
    if (prefix && !isAllowedPrefixedSvgAttr(prefix, localName, attribute.value)) {
      return []
    }
    if (isBlockedSvgAttr(fullName, localName)) {
      return []
    }
    if (isSvgRefAttr(fullName, localName)) {
      return [{ ...attribute, value: sanitizeSvgReference(attribute.value) }]
    }
    if (fullName === 'style') {
      const safeStyle = sanitizeSvgStyle(attribute.value)
      return safeStyle ? [{ ...attribute, value: safeStyle }] : []
    }
    if (hasUnsafeSvgAttrValue(attribute.value)) {
      return []
    }
    return [attribute]
  })
}

function cleanSvgChildren(parent, textOnly = false) {
  parent.childNodes = (parent.childNodes || []).filter((node) => {
    if (node.nodeName === '#text') return true
    if (textOnly) return false
    if (node.namespaceURI !== SVG_NAMESPACE) return false
    const tag = String(node.tagName || '').toLowerCase()
    if (!SAFE_SVG_TAGS.has(tag)) return false
    node.attrs = sanitizeSvgAttrs(node.attrs)
    cleanSvgChildren(node, TEXT_ONLY_SVG_TAGS.has(tag))
    return true
  })
}

function sanitizeSvgHtml(svg) {
  const fragment = parseFragment(String(svg || ''))
  const svgRoot = (fragment.childNodes || []).find(
    (node) =>
      node.namespaceURI === SVG_NAMESPACE && String(node.tagName || '').toLowerCase() === 'svg'
  )
  // Fail closed when there is no valid top-level <svg> root, and drop all non-SVG sibling nodes
  // so breakout payloads like </svg><img/onerror=...> are discarded completely.
  if (!svgRoot) return ''

  svgRoot.attrs = sanitizeSvgAttrs(svgRoot.attrs)
  cleanSvgChildren(svgRoot, false)
  fragment.childNodes = [svgRoot]
  return serialize(fragment)
}

module.exports = {
  sanitizeSvgHtml,
}
