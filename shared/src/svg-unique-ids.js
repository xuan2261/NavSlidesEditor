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

  const scoped = source.replace(
    /([\s])(id|xml:id)\s*=\s*(['"])([^'"]+)\3/gi,
    (m, ws, attr, q, id) => {
      if (!id) return m
      if (!idMap.has(id)) idMap.set(id, `${safePrefix}-${id}`)
      return `${ws}${attr}=${q}${idMap.get(id)}${q}`
    }
  )

  if (!idMap.size) return scoped

  return scoped
    .replace(/url\(\s*(['"]?)#([^)'"\s]+)\1\s*\)/gi, (m, q, id) => {
      const next = idMap.get(id)
      return next ? `url(${q}#${next}${q})` : m
    })
    .replace(/([\s])(xlink:href|href)\s*=\s*(['"])#([^'"]+)\3/gi, (m, ws, attr, q, id) => {
      const next = idMap.get(id)
      return next ? `${ws}${attr}=${q}#${next}${q}` : m
    })
}

module.exports = {
  scopeSvgIds,
}
