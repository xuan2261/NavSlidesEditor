const OPEN_URL_RE = /url\(\s*/gi
const QUOTE_HASH_RE = /(&quot;|&#0*34;|&#x0*22;|&apos;|&#0*39;|&#x0*27;|['"])#/iy
const NON_DELIM_RE = /[^)'"\s]+/y
const WS_RE = /\s*/y

const fold = (c) => (c >= 65 && c <= 90 ? c + 32 : c)

function equalsIgnoreCaseAt(s, start, needle) {
  for (let i = 0; i < needle.length; i++)
    if (fold(s.charCodeAt(start + i)) !== fold(needle.charCodeAt(i))) return false
  return true
}

function containsIgnoreCase(s, needle, from, to) {
  // Entity quotes start with '&' (38) and contain no '&' in 1..len-1, so i += j is strictly O(n).
  for (let i = from, len = needle.length, limit = to - len; i <= limit;) {
    if (s.charCodeAt(i) !== 38) {
      i++
      continue
    }
    let j = 1
    while (j < len && fold(s.charCodeAt(i + j)) === fold(needle.charCodeAt(j))) j++
    if (j === len) return true
    i += j
  }
  return false
}

function replaceUrlFragments(source, idMap) {
  OPEN_URL_RE.lastIndex = 0
  let out = ''
  let copyFrom = 0
  let cachedStopIdx = -1
  let cachedEndWs = -1
  const skipWs = (pos) => {
    WS_RE.lastIndex = pos
    WS_RE.exec(source)
    return WS_RE.lastIndex
  }
  const ensureSpan = (from) => {
    if (from < cachedStopIdx) return
    NON_DELIM_RE.lastIndex = from
    cachedStopIdx = NON_DELIM_RE.exec(source) ? NON_DELIM_RE.lastIndex : from
    cachedEndWs = skipWs(cachedStopIdx)
  }
  const matchQuoted = (pos, ch) => {
    if (ch !== 34 && ch !== 39 && ch !== 38) return null
    QUOTE_HASH_RE.lastIndex = pos
    const qm = QUOTE_HASH_RE.exec(source)
    if (!qm) return null
    const q = qm[1]
    const idStart = QUOTE_HASH_RE.lastIndex
    ensureSpan(idStart)
    if (q.length === 1) {
      if (idStart >= cachedStopIdx || source.charCodeAt(cachedStopIdx) !== ch) return null
      const closeIdx = skipWs(cachedStopIdx + 1)
      if (source.charCodeAt(closeIdx) !== 41) return null
      return { q, idStart, idEnd: cachedStopIdx, afterIdx: closeIdx + 1 }
    }
    if (source.charCodeAt(cachedEndWs) !== 41 || cachedStopIdx - idStart <= q.length) return null
    const quotePos = cachedStopIdx - q.length
    if (!equalsIgnoreCaseAt(source, quotePos, q)) return null
    if (containsIgnoreCase(source, q, idStart, quotePos)) return null
    return { q, idStart, idEnd: quotePos, afterIdx: cachedEndWs + 1 }
  }

  const emit = (matchIdx, q, idStart, idEnd, afterIdx) => {
    const next = idMap.get(source.slice(idStart, idEnd))
    if (next) {
      out += source.slice(copyFrom, matchIdx) + `url(${q}#${next}${q})`
      copyFrom = afterIdx
    }
    OPEN_URL_RE.lastIndex = afterIdx
  }

  let match
  while ((match = OPEN_URL_RE.exec(source)) !== null) {
    const pos = OPEN_URL_RE.lastIndex
    if (pos >= source.length) break
    const ch = source.charCodeAt(pos)
    if (ch === 35) {
      const idStart = pos + 1
      if (idStart >= cachedStopIdx) ensureSpan(idStart)
      if (idStart < cachedStopIdx && source.charCodeAt(cachedEndWs) === 41)
        emit(match.index, '', idStart, cachedStopIdx, cachedEndWs + 1)
    } else {
      const hit = matchQuoted(pos, ch)
      if (hit) emit(match.index, hit.q, hit.idStart, hit.idEnd, hit.afterIdx)
    }
  }
  return copyFrom === 0 ? source : out + source.slice(copyFrom)
}

function sanitizePrefix(prefix) {
  const cleaned = String(prefix || 'svg')
    .replace(/[^A-Za-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!cleaned) return 'svg'
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `s-${cleaned}`
}

function scopeSvgIds(svgHtml, prefix) {
  const source = String(svgHtml ?? '')
  if (!source) return ''
  const safePrefix = sanitizePrefix(prefix)
  const idMap = new Map()
  const scoped = source.replace(/([\s])(id|xml:id)\s*=\s*(['"])([^'"]+)\3/gi, (m, ws, a, q, id) => {
    if (!id) return m
    if (!idMap.has(id)) idMap.set(id, `${safePrefix}-${id}`)
    return `${ws}${a}=${q}${idMap.get(id)}${q}`
  })
  if (!idMap.size) return scoped
  return replaceUrlFragments(scoped, idMap).replace(
    /([\s])(xlink:href|href)\s*=\s*(['"])#([^'"]+)\3/gi,
    (m, ws, attr, q, id) => (idMap.has(id) ? `${ws}${attr}=${q}#${idMap.get(id)}${q}` : m)
  )
}

module.exports = { scopeSvgIds }
