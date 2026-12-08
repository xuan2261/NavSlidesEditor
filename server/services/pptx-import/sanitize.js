const createDOMPurify = require('dompurify')
const { JSDOM } = require('jsdom')
const { sanitizeRichTextStyle } = require('revealjs-shared')

const DOMPurify = createDOMPurify(new JSDOM('').window)

const SAFE_PROTOCOLS = ['https:', 'http:', 'mailto:', 'tel:']
const MAX_CACHE = 1024
const MAX_LEN = 16384
const sanitizeCache = new Map()

function sanitizeStyle(value) {
  return sanitizeRichTextStyle(value)
}

// Phase 0: Validate href protocol — only allow safe protocols
function validateHref(href) {
  if (!href) return null
  const trimmed = href.trim().toLowerCase()
  if (!SAFE_PROTOCOLS.some((p) => trimmed.startsWith(p))) return null
  return href.trim()
}

function sanitizeHtml(html) {
  if (!html) return ''
  const input = typeof html === 'string' ? html : String(html)
  if (!input) return ''
  const cacheable = input.length <= MAX_LEN
  if (cacheable && sanitizeCache.has(input)) {
    return sanitizeCache.get(input)
  }

  // Phase 0: Extended tags — a, s, strike, del, sub, sup added
  const clean = DOMPurify.sanitize(input, {
    ALLOWED_TAGS: [
      'p',
      'span',
      'strong',
      'em',
      'b',
      'i',
      'u',
      'br',
      'ul',
      'ol',
      'li',
      'h1',
      'h2',
      'h3',
      'a', // NEW: hyperlinks
      's',
      'strike',
      'del', // NEW: strikethrough
      'sub',
      'sup', // NEW: subscript/superscript
    ],
    ALLOWED_ATTR: ['style', 'href'], // NEW: href
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
    FORBID_ATTR: ['onclick', 'onmouseover', 'onerror', 'onload', 'onfocus', 'onblur'],
  })

  // Post-process: validate href protocols
  const result = clean
    .replace(/<a\s+([^>]*href=[^>]*)>/gi, (_match, attrs) => {
      const hrefMatch = attrs.match(/href=["']([^"']+)["']/i)
      if (!hrefMatch) return `<a ${attrs}>`
      const validated = validateHref(hrefMatch[1])
      if (!validated) {
        // Strip href entirely if invalid protocol
        const safeAttrs = attrs.replace(/href=["'][^"']+["']/gi, '')
        return `<a ${safeAttrs}>`
      }
      return `<a ${attrs}>`
    })
    .replace(/\sstyle="([^"]*)"/gi, (_match, style) => {
      const safeStyle = sanitizeStyle(style)
      return safeStyle ? ` style="${safeStyle}"` : ''
    })

  if (cacheable) {
    if (sanitizeCache.size >= MAX_CACHE) {
      sanitizeCache.delete(sanitizeCache.keys().next().value)
    }
    sanitizeCache.set(input, result)
  }
  return result
}

module.exports = {
  sanitizeHtml,
  sanitizeStyle,
}
