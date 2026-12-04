const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink'

// Strict allowlist of inert presentation SVG tags (all lowercase for case-insensitive matching).
// Explicitly excludes script, foreignobject, iframe, object, embed, animate, animatetransform,
// animatemotion, set, style, handler, listener, and all HTML tags.
const SAFE_SVG_TAGS = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'title',
  'desc',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textpath',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'pattern',
  'marker',
  'filter',
  'fegaussianblur',
  'feoffset',
  'feblend',
  'fecolormatrix',
  'fecomponenttransfer',
  'fefunca',
  'fefuncr',
  'fefuncg',
  'fefuncb',
  'fecomposite',
  'fedropshadow',
  'feflood',
  'femerge',
  'femergenode',
  'image',
  'a',
])

// HTML integration points in SVG should contain plain text only to prevent nested HTML mXSS.
const TEXT_ONLY_SVG_TAGS = new Set(['title', 'desc'])

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x1f\x7f]/
const SAFE_SVG_FRAGMENT_REF = /^#[a-zA-Z0-9_.:-]+$/
const SAFE_SVG_RASTER_DATA = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i
const LOCAL_CSS_URL = /url\(\s*(?:'#[a-zA-Z0-9_.:-]+'|"#[a-zA-Z0-9_.:-]+"|#[a-zA-Z0-9_.:-]+)\s*\)/gi

function sanitizeSvgReference(value) {
  const raw = String(value || '').trim()
  if (!raw || CONTROL_CHARS.test(raw) || /["'<>`\s]/.test(raw)) return '#'
  if (SAFE_SVG_FRAGMENT_REF.test(raw)) return raw
  if (SAFE_SVG_RASTER_DATA.test(raw)) return raw
  return '#'
}

function hasUnsafeSvgUrl(value) {
  const raw = String(value || '')
  if (!/url\s*\(/i.test(raw)) return false
  return /url\s*\(/i.test(raw.replace(LOCAL_CSS_URL, ''))
}

function sanitizeSvgStyle(value) {
  // Collapse CSS comments first so comment-split keywords (e.g. u/**/rl, ex/**/pression)
  // cannot evade validation while legitimate comment trivia before url(#id) still resolves.
  const uncommented = String(value || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\*[\s\S]*$/, '')
  return uncommented
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIndex = part.indexOf(':')
      if (colonIndex <= 0) return null
      const prop = part.slice(0, colonIndex).trim().toLowerCase()
      const cssValue = part.slice(colonIndex + 1).trim()
      if (!prop || !cssValue || !/^(?:--)?[a-z][a-z0-9-]*$/.test(prop)) return null
      if (CONTROL_CHARS.test(cssValue) || /[\\@{}<>]/.test(cssValue)) return null
      if (
        /(?:expression|javascript|vbscript|behavior|binding|image-set|cross-fade|paint)\s*\(/i.test(
          cssValue
        ) ||
        /@import/i.test(cssValue)
      ) {
        return null
      }
      if (hasUnsafeSvgUrl(cssValue)) return null
      return `${prop}: ${cssValue}`
    })
    .filter(Boolean)
    .join('; ')
}

function isSvgRefAttr(fullName, localName) {
  const full = String(fullName || '').toLowerCase()
  const local = String(localName || full).toLowerCase()
  return (
    full === 'href' ||
    full === 'xlink:href' ||
    full === 'src' ||
    local === 'href' ||
    local === 'src'
  )
}

function isAllowedPrefixedSvgAttr(prefix, localName, value) {
  const p = String(prefix || '').toLowerCase()
  const local = String(localName || '').toLowerCase()
  if (!p) return true
  if (p === 'xmlns') {
    return local === 'xlink' && String(value || '').trim() === XLINK_NAMESPACE
  }
  if (p === 'xlink') return local === 'href'
  if (p === 'xml') return local === 'space' || local === 'lang' || local === 'id'
  return false
}

function isBlockedSvgAttr(fullName, localName) {
  const full = String(fullName || '').toLowerCase()
  const local = String(localName || full).toLowerCase()
  if (full.startsWith('on') || local.startsWith('on')) return true
  if (
    full === 'srcdoc' ||
    full === 'formaction' ||
    full === 'action' ||
    full === 'dynsrc' ||
    full === 'lowsrc' ||
    full === 'ping' ||
    full.startsWith('data-ns-') ||
    full.startsWith('data-navslides-') ||
    full === 'data-html-dependencies' ||
    full.startsWith('data-plugin-') ||
    full === 'data-pdf-iframe'
  ) {
    return true
  }
  return false
}

function hasUnsafeSvgAttrValue(value) {
  const raw = String(value || '')
  return hasUnsafeSvgUrl(raw) || /(?:javascript|vbscript)\s*:|expression\s*\(/i.test(raw)
}

module.exports = {
  SVG_NAMESPACE,
  XLINK_NAMESPACE,
  SAFE_SVG_TAGS,
  TEXT_ONLY_SVG_TAGS,
  sanitizeSvgReference,
  sanitizeSvgStyle,
  hasUnsafeSvgUrl,
  isSvgRefAttr,
  isAllowedPrefixedSvgAttr,
  isBlockedSvgAttr,
  hasUnsafeSvgAttrValue,
}
