function csv(value) {
  if (value === undefined || value === '') return []
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function normalizeAddress(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^::ffff:/, '')
}

function parseOrigin(rawOrigin) {
  if (
    typeof rawOrigin !== 'string' ||
    !rawOrigin ||
    rawOrigin === 'null' ||
    rawOrigin.includes(',') ||
    /\s/.test(rawOrigin)
  )
    return null
  try {
    const url = new URL(rawOrigin)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.origin !== rawOrigin
    )
      return null
    return url
  } catch {
    return null
  }
}

function createSocketAllowRequest(options = {}) {
  const allowedOrigins = new Set(
    (options.allowedOrigins || csv(process.env.NAVSLIDES_LOCAL_ALLOWED_ORIGINS))
      .map((origin) => parseOrigin(origin)?.origin)
      .filter(Boolean)
  )
  const trustedProxyAddresses = new Set(
    (options.trustedProxyAddresses || csv(process.env.NAVSLIDES_TRUSTED_PROXY_ADDRESSES))
      .map(normalizeAddress)
      .filter(Boolean)
  )

  return (req, cb) => {
    const rawOrigin = req?.headers?.origin
    if (!rawOrigin) return cb(null, true)

    const parsed = parseOrigin(rawOrigin)
    if (!parsed) return cb('Origin not allowed', false)

    const remoteAddress = normalizeAddress(req.socket?.remoteAddress)
    const trustedProxy = trustedProxyAddresses.has(remoteAddress)
    const effectiveHost =
      trustedProxy && req.headers['x-forwarded-host']
        ? req.headers['x-forwarded-host']
        : req.headers.host

    if (
      parsed.host.toLowerCase() ===
        String(effectiveHost || '')
          .trim()
          .toLowerCase() ||
      allowedOrigins.has(parsed.origin)
    ) {
      return cb(null, true)
    }
    return cb('Origin not allowed', false)
  }
}

module.exports = { createSocketAllowRequest }
