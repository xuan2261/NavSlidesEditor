const LANG_TAG_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/
const RTL_LANGS = Object.freeze(['ar', 'he', 'fa', 'ur'])
const COMMON_LANGS = Object.freeze(
  'ar cs da de el en es fa fi fr he hi hu id it ja ko ms nb nl pl pt pt-BR ro ru sv th tr uk vi zh zh-Hant'.split(
    ' '
  )
)

function cleanLang(tag) {
  if (typeof tag !== 'string') return null
  const raw = tag.trim().replace(/_/g, '-')
  if (!raw || raw.length > 35 || !LANG_TAG_RE.test(raw)) return null
  let inExt = false
  return raw
    .split('-')
    .map((part, i) => {
      if (i === 0 || inExt) return part.toLowerCase()
      if (part.length === 1) {
        inExt = true
        return part.toLowerCase()
      }
      if (part.length === 4 && /^[A-Za-z]{4}$/.test(part))
        return part[0].toUpperCase() + part.slice(1).toLowerCase()
      if (part.length === 2 && /^[A-Za-z]{2}$/.test(part)) return part.toUpperCase()
      return part.toLowerCase()
    })
    .join('-')
}

function isRtl(lang) {
  const code = cleanLang(lang)
  return code ? RTL_LANGS.includes(code.split('-')[0]) : false
}

function matchAcceptLanguage(header, available) {
  if (typeof header !== 'string' || !Array.isArray(available) || !available.length) return null
  const availSet = new Set(available.map(cleanLang).filter(Boolean))
  if (!availSet.size) return null

  const candidates = []
  header.split(',').forEach((entry, index) => {
    const segments = entry.split(';').map((s) => s.trim())
    const code = cleanLang(segments[0])
    if (!code) return
    let q = 1
    for (let j = 1; j < segments.length; j++) {
      const m = /^q\s*=\s*([0-9]+(?:\.[0-9]+)?)$/i.exec(segments[j])
      if (m && Number.isFinite(Number(m[1]))) q = Math.min(1, Math.max(0, Number(m[1])))
    }
    if (q > 0) candidates.push({ code, q, index })
  })
  candidates.sort((a, b) => b.q - a.q || a.index - b.index)

  for (const { code } of candidates) {
    if (availSet.has(code)) return code
    const parts = code.split('-')
    while (parts.length > 1) {
      parts.pop()
      const base = parts.join('-')
      if (availSet.has(base)) return base
    }
  }
  return null
}

module.exports = { RTL_LANGS, COMMON_LANGS, cleanLang, isRtl, matchAcceptLanguage }
