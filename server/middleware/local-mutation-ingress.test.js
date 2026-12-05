const express = require('express')
const request = require('supertest')
const {
  createLocalMutationIngressPolicy,
  isLoopbackAddress,
  LOCAL_MUTATION_INGRESS_DENIAL_CODE,
  MUTATION_ROUTE_FAMILIES,
} = require('./local-mutation-ingress')
const { createSocketAllowRequest } = require('./socket-origin-policy')

function createApp(options) {
  const app = express()
  let mutations = 0
  app.use(createLocalMutationIngressPolicy(options))
  app.use((req, res) => {
    mutations += 1
    res.status(202).json({ accepted: true })
  })
  return { app, mutationCount: () => mutations }
}

function expectSafeDenial(response) {
  expect(response.status).toBe(403)
  expect(response.body).toEqual({
    error: 'Request denied',
    code: LOCAL_MUTATION_INGRESS_DENIAL_CODE,
  })
}

function invokePolicy(
  policy,
  { method = 'POST', path = '/api/pptx/import', remoteAddress = '127.0.0.1', headers = {} }
) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  )
  let statusCode = null
  let body = null
  let nextCalled = false
  const req = {
    method,
    path,
    socket: { remoteAddress },
    get: (name) => normalizedHeaders[name.toLowerCase()],
  }
  const res = {
    status(code) {
      statusCode = code
      return this
    },
    json(payload) {
      body = payload
      return this
    },
  }
  policy(req, res, () => {
    nextCalled = true
  })
  return { statusCode, body, nextCalled }
}

function runSocketAllow(allowRequest, req) {
  let result
  allowRequest(req, (err, allowed) => {
    result = { err, allowed }
  })
  return result
}

describe('local mutation ingress policy', () => {
  it('allows valid local browser and explicit nonbrowser requests', async () => {
    const { app, mutationCount } = createApp()

    const browser = await request(app)
      .post('/api/pptx/import')
      .set('Host', 'localhost:3002')
      .set('Origin', 'http://localhost:3002')
    const nonbrowser = await request(app).post('/api/pptx/import').set('Host', '127.0.0.1:3002')
    const ipv6Browser = await request(app)
      .post('/api/pptx/import')
      .set('Host', '[::1]:3002')
      .set('Origin', 'http://[::1]:3002')

    expect(browser.status).toBe(202)
    expect(nonbrowser.status).toBe(202)
    expect(ipv6Browser.status).toBe(202)
    expect(mutationCount()).toBe(3)
  })

  it('honors forwarded host and protocol only from a configured proxy', async () => {
    const { app, mutationCount } = createApp({
      allowedHosts: ['slides.local:3002'],
      trustedProxyAddresses: ['127.0.0.1'],
    })

    const response = await request(app)
      .post('/api/pptx/import')
      .set('Host', 'proxy.internal')
      .set('X-Forwarded-Host', 'slides.local:3002')
      .set('X-Forwarded-Proto', 'https')
      .set('Origin', 'https://slides.local:3002')

    expect(response.status).toBe(202)
    expect(mutationCount()).toBe(1)
  })

  it('uses one safe denial before every named mutation family can run', async () => {
    const { app, mutationCount } = createApp()

    for (const route of MUTATION_ROUTE_FAMILIES) {
      const method = route.method.toLowerCase()
      const client = request(app)
      const response = await client[method](route.path)
        .set('Host', 'attacker.example')
        .set('Origin', 'https://attacker.example')

      expectSafeDenial(response)
    }

    expect(mutationCount()).toBe(0)
  })

  it.each([
    [
      'untrusted forwarding',
      {
        Host: 'attacker.example',
        'X-Forwarded-Host': 'localhost:3002',
      },
    ],
    [
      'cross-site origin',
      {
        Host: 'localhost:3002',
        Origin: 'https://attacker.example',
      },
    ],
    [
      'opaque origin',
      {
        Host: 'localhost:3002',
        Origin: 'null',
      },
    ],
    [
      'malformed origin',
      {
        Host: 'localhost:3002',
        Origin: 'http://localhost:3002/unexpected-path',
      },
    ],
    [
      'noncanonical origin',
      {
        Host: 'localhost:3002',
        Origin: 'http://localhost:3002/',
      },
    ],
    [
      'configured origin mismatch',
      {
        Host: 'localhost:3002',
        Origin: 'http://localhost:3002',
      },
    ],
  ])('rejects %s without a mutation effect', async (_name, headers) => {
    const options =
      _name === 'configured origin mismatch'
        ? { allowedOrigins: ['https://localhost:3002'] }
        : undefined
    const { app, mutationCount } = createApp(options)
    const response = await request(app).post('/api/pptx/import').set(headers)

    expectSafeDenial(response)
    expect(mutationCount()).toBe(0)
  })

  describe('loopback enforcement', () => {
    it.each(['127.0.0.1', '::ffff:127.0.0.1', '::1', '127.0.0.2', '127.255.255.254'])(
      'identifies %s as loopback and accepts mutations when requireLoopback is true',
      (address) => {
        expect(isLoopbackAddress(address)).toBe(true)
        const policy = createLocalMutationIngressPolicy({ requireLoopback: true })
        const result = invokePolicy(policy, {
          remoteAddress: address,
          headers: { Host: 'localhost:3002', Origin: 'http://localhost:3002' },
        })
        expect(result.nextCalled).toBe(true)
        expect(result.statusCode).toBeNull()
      }
    )

    it('denies non-loopback remoteAddress when requireLoopback is true', () => {
      expect(isLoopbackAddress('192.168.1.50')).toBe(false)
      expect(isLoopbackAddress('127.999.0.1')).toBe(false)
      expect(isLoopbackAddress('')).toBe(false)
      expect(isLoopbackAddress(undefined)).toBe(false)

      const policy = createLocalMutationIngressPolicy({ requireLoopback: true })
      const result = invokePolicy(policy, {
        remoteAddress: '192.168.1.50',
        headers: { Host: 'localhost:3002', Origin: 'http://localhost:3002' },
      })
      expect(result.nextCalled).toBe(false)
      expect(result.statusCode).toBe(403)
      expect(result.body).toEqual({
        error: 'Request denied',
        code: LOCAL_MUTATION_INGRESS_DENIAL_CODE,
      })
    })

    it('allows non-loopback remoteAddress when listed in trustedProxyAddresses', () => {
      const policy = createLocalMutationIngressPolicy({
        requireLoopback: true,
        allowedHosts: ['slides.local:3002'],
        trustedProxyAddresses: ['192.168.1.50'],
      })
      const result = invokePolicy(policy, {
        remoteAddress: '::ffff:192.168.1.50',
        headers: {
          Host: 'proxy.internal',
          'X-Forwarded-Host': 'slides.local:3002',
          'X-Forwarded-Proto': 'https',
          Origin: 'https://slides.local:3002',
        },
      })
      expect(result.nextCalled).toBe(true)
      expect(result.statusCode).toBeNull()
    })

    it('defaults requireLoopback to false so Docker bridge addresses keep working', () => {
      const policy = createLocalMutationIngressPolicy()
      const result = invokePolicy(policy, {
        remoteAddress: '172.17.0.1',
        headers: { Host: 'localhost:3002', Origin: 'http://localhost:3002' },
      })
      expect(result.nextCalled).toBe(true)
    })
  })

  describe('Sec-Fetch-Site enforcement', () => {
    it.each(['cross-site', 'same-site', 'none', ''])(
      'rejects Sec-Fetch-Site: %s even when Origin is absent or matches Host',
      async (fetchSite) => {
        const { app, mutationCount } = createApp()

        const withoutOrigin = await request(app)
          .post('/api/pptx/import')
          .set('Host', 'localhost:3002')
          .set('Sec-Fetch-Site', fetchSite)
        expectSafeDenial(withoutOrigin)

        const withOrigin = await request(app)
          .post('/api/pptx/import')
          .set('Host', 'localhost:3002')
          .set('Origin', 'http://localhost:3002')
          .set('Sec-Fetch-Site', fetchSite)
        expectSafeDenial(withOrigin)

        expect(mutationCount()).toBe(0)
      }
    )

    it('allows Sec-Fetch-Site: same-origin and explicitly allowedOrigins override', async () => {
      const { app, mutationCount } = createApp()
      const sameOrigin = await request(app)
        .post('/api/pptx/import')
        .set('Host', 'localhost:3002')
        .set('Origin', 'http://localhost:3002')
        .set('Sec-Fetch-Site', 'same-origin')
      expect(sameOrigin.status).toBe(202)
      expect(mutationCount()).toBe(1)

      const configured = createApp({ allowedOrigins: ['http://localhost:3002'] })
      const explicitAllowed = await request(configured.app)
        .post('/api/pptx/import')
        .set('Host', 'localhost:3002')
        .set('Origin', 'http://localhost:3002')
        .set('Sec-Fetch-Site', 'cross-site')
      expect(explicitAllowed.status).toBe(202)
      expect(configured.mutationCount()).toBe(1)
    })
  })
})

describe('socket origin policy', () => {
  it('allows requests without an Origin header', () => {
    const allowRequest = createSocketAllowRequest()
    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002' },
        socket: { remoteAddress: '127.0.0.1' },
      })
    ).toEqual({ err: null, allowed: true })
  })

  it('allows same-host and LAN same-host origins', () => {
    const allowRequest = createSocketAllowRequest()
    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002', origin: 'http://localhost:3002' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
      })
    ).toEqual({ err: null, allowed: true })

    expect(
      runSocketAllow(allowRequest, {
        headers: { host: '192.168.1.20:3002', origin: 'http://192.168.1.20:3002' },
        socket: { remoteAddress: '192.168.1.44' },
      })
    ).toEqual({ err: null, allowed: true })

    expect(
      runSocketAllow(allowRequest, {
        headers: { host: '192.168.1.20:3002', origin: 'http://192.168.1.20:3002' },
        socket: { remoteAddress: '192.168.1.44', localAddress: '192.168.1.20' },
      })
    ).toEqual({ err: null, allowed: true })
  })

  it.each([
    ['cross-origin', 'https://attacker.example'],
    ['null origin', 'null'],
    ['non-canonical trailing slash', 'http://localhost:3002/'],
    ['embedded credentials', 'http://user:pass@localhost:3002'],
    ['origin with path', 'http://localhost:3002/ws'],
    ['origin with query', 'http://localhost:3002?a=1'],
    ['origin with whitespace', ' http://localhost:3002'],
    ['non-http scheme', 'file://localhost:3002'],
    ['scheme mismatch against plain http', 'https://localhost:3002'],
  ])('rejects %s', (_label, origin) => {
    const allowRequest = createSocketAllowRequest()
    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002', origin },
        socket: { remoteAddress: '127.0.0.1' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })
  })

  it('enforces scheme equality for encrypted sockets and trusted proxies', () => {
    const allowRequest = createSocketAllowRequest({
      trustedProxyAddresses: ['10.0.0.2'],
    })

    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002', origin: 'https://localhost:3002' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1', encrypted: true },
      })
    ).toEqual({ err: null, allowed: true })

    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002', origin: 'http://localhost:3002' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1', encrypted: true },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })

    expect(
      runSocketAllow(allowRequest, {
        headers: {
          host: 'internal:3002',
          'x-forwarded-host': 'slides.local:3002',
          'x-forwarded-proto': 'http',
          origin: 'https://slides.local:3002',
        },
        socket: { remoteAddress: '10.0.0.2' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })
  })

  it('honors x-forwarded-host and x-forwarded-proto only from trustedProxyAddresses', () => {
    const allowRequest = createSocketAllowRequest({
      trustedProxyAddresses: ['10.0.0.2'],
    })

    expect(
      runSocketAllow(allowRequest, {
        headers: {
          host: 'internal:3002',
          'x-forwarded-host': 'slides.local:3002',
          'x-forwarded-proto': 'https',
          origin: 'https://slides.local:3002',
        },
        socket: { remoteAddress: '::ffff:10.0.0.2' },
      })
    ).toEqual({ err: null, allowed: true })

    expect(
      runSocketAllow(allowRequest, {
        headers: {
          host: 'localhost:3002',
          'x-forwarded-host': 'slides.local:3002',
          'x-forwarded-proto': 'https',
          origin: 'https://slides.local:3002',
        },
        socket: { remoteAddress: '10.0.0.99' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })
  })

  it.each([
    [
      'comma in x-forwarded-host',
      { 'x-forwarded-host': 'slides.local:3002, evil.example', 'x-forwarded-proto': 'https' },
    ],
    [
      'whitespace in x-forwarded-host',
      { 'x-forwarded-host': ' slides.local:3002', 'x-forwarded-proto': 'https' },
    ],
    [
      'comma in x-forwarded-proto',
      { 'x-forwarded-host': 'slides.local:3002', 'x-forwarded-proto': 'https, http' },
    ],
    [
      'whitespace in x-forwarded-proto',
      { 'x-forwarded-host': 'slides.local:3002', 'x-forwarded-proto': 'https ' },
    ],
  ])('rejects %s', (_label, forwardedHeaders) => {
    const allowRequest = createSocketAllowRequest({
      trustedProxyAddresses: ['10.0.0.2'],
    })
    expect(
      runSocketAllow(allowRequest, {
        headers: {
          host: 'internal:3002',
          ...forwardedHeaders,
          origin: 'https://slides.local:3002',
        },
        socket: { remoteAddress: '10.0.0.2' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })
  })

  it('blocks DNS rebinding hosts against loopback sockets while allowing trusted proxy and custom allowedHosts', () => {
    const defaultAllow = createSocketAllowRequest()

    expect(
      runSocketAllow(defaultAllow, {
        headers: { host: 'rebind.attacker:3002', origin: 'http://rebind.attacker:3002' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })

    expect(
      runSocketAllow(defaultAllow, {
        headers: { host: 'rebind.attacker:3002', origin: 'http://rebind.attacker:3002' },
        socket: { remoteAddress: '::1', localAddress: '::1' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })

    const customAllow = createSocketAllowRequest({ allowedHosts: ['dev.local'] })
    expect(
      runSocketAllow(customAllow, {
        headers: { host: 'dev.local:3002', origin: 'http://dev.local:3002' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
      })
    ).toEqual({ err: null, allowed: true })

    expect(
      runSocketAllow(customAllow, {
        headers: { host: 'rebind.attacker:3002', origin: 'http://rebind.attacker:3002' },
        socket: { remoteAddress: '127.0.0.1' },
      })
    ).toEqual({ err: 'Origin not allowed', allowed: false })

    const proxyAllow = createSocketAllowRequest({ trustedProxyAddresses: ['127.0.0.1'] })
    expect(
      runSocketAllow(proxyAllow, {
        headers: {
          host: '127.0.0.1:3002',
          'x-forwarded-host': 'slides.example',
          'x-forwarded-proto': 'https',
          origin: 'https://slides.example',
        },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
      })
    ).toEqual({ err: null, allowed: true })
  })

  it('allows explicitly configured allowedOrigins', () => {
    const allowRequest = createSocketAllowRequest({
      allowedOrigins: ['https://editor.example'],
    })

    expect(
      runSocketAllow(allowRequest, {
        headers: { host: 'localhost:3002', origin: 'https://editor.example' },
        socket: { remoteAddress: '127.0.0.1' },
      })
    ).toEqual({ err: null, allowed: true })
  })
})
