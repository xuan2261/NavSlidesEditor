const { isLoopbackAddress } = require('./local-mutation-ingress')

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

function hasCommaOrWhitespace(value) {
  return typeof value !== 'string' || value.includes(',') || /\s/.test(value)
}

function parseHost(value) {
  if (typeof value !== 'string' || !value || value.includes(',') || /[\s/?#@]/.test(value)) {
    return null
  }
  try {
    const url = new URL(`http://${value}`)
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null
    return { hostname: url.hostname.toLowerCase(), port: url.port || null }
  } catch {
    return null
  }
}

function hostMatches(host, allowedHost) {
  return (
    host &&
    allowedHost &&
    host.hostname === allowedHost.hostname &&
    (allowedHost.port === null || allowedHost.port === host.port)
  )
}

function parseProto(value) {
  if (!value || hasCommaOrWhitespace(value)) return null
  const normalized = value.toLowerCase()
  if (normalized === 'http' || normalized === 'https') return `${normalized}:`
  return null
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
  const hasExplicitAllowedHosts = options.allowedHosts !== undefined
  const envAllowedHosts = csv(process.env.NAVSLIDES_LOCAL_ALLOWED_HOSTS)
  const allowedHosts = (
    options.allowedHosts ||
    (envAllowedHosts.length ? envAllowedHosts : ['localhost', '127.0.0.1', '[::1]'])
  )
    .map(parseHost)
    .filter(Boolean)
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

    const rawForwardedHost = req.headers['x-forwarded-host']
    const rawForwardedProto = req.headers['x-forwarded-proto']
    if (
      (rawForwardedHost !== undefined && hasCommaOrWhitespace(rawForwardedHost)) ||
      (rawForwardedProto !== undefined && hasCommaOrWhitespace(rawForwardedProto))
    ) {
      return cb('Origin not allowed', false)
    }

    if (allowedOrigins.has(parsed.origin)) {
      return cb(null, true)
    }

    const remoteAddress = normalizeAddress(req.socket?.remoteAddress)
    const localAddress = normalizeAddress(req.socket?.localAddress)
    const trustedProxy = trustedProxyAddresses.has(remoteAddress)

    const rawEffectiveHost =
      trustedProxy && rawForwardedHost !== undefined ? rawForwardedHost : req.headers.host
    const effectiveHost = parseHost(rawEffectiveHost)
    if (!effectiveHost) return cb('Origin not allowed', false)

    const enforceAllowedHosts =
      !trustedProxy &&
      (isLoopbackAddress(localAddress) || (!localAddress && hasExplicitAllowedHosts))
    if (
      enforceAllowedHosts &&
      !allowedHosts.some((allowedHost) => hostMatches(effectiveHost, allowedHost))
    ) {
      return cb('Origin not allowed', false)
    }

    let effectiveProtocol
    if (trustedProxy && rawForwardedProto !== undefined) {
      effectiveProtocol = parseProto(rawForwardedProto)
      if (!effectiveProtocol) return cb('Origin not allowed', false)
    } else {
      effectiveProtocol = req.socket?.encrypted ? 'https:' : 'http:'
    }

    let effectiveOrigin
    try {
      effectiveOrigin = new URL(`${effectiveProtocol}//${rawEffectiveHost}`).origin
    } catch {
      return cb('Origin not allowed', false)
    }

    if (parsed.origin === effectiveOrigin) {
      return cb(null, true)
    }
    return cb('Origin not allowed', false)
  }
}

module.exports = { createSocketAllowRequest }
