// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import fs from 'fs-extra'
import path from 'node:path'
import os from 'node:os'

let app
let storage
let tmpDir
let originalDataDir
let originalUploadsDir
let server
let stopServer

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'share-security-'))
  originalDataDir = process.env.SLIDES_DATA_DIR
  originalUploadsDir = process.env.SLIDES_UPLOADS_DIR
  process.env.SLIDES_DATA_DIR = tmpDir
  process.env.SLIDES_UPLOADS_DIR = path.join(tmpDir, 'uploads')

  storage = await import('../services/storage.js')
  storage.initDataFiles()

  const mod = await import('../index.js')
  app = mod.app
  stopServer = mod.stopServer
  server = await mod.startServer(0, { host: '127.0.0.1' })
}, 30000)

afterAll(async () => {
  if (server) await stopServer(server)
  if (originalDataDir === undefined) delete process.env.SLIDES_DATA_DIR
  else process.env.SLIDES_DATA_DIR = originalDataDir
  if (originalUploadsDir === undefined) delete process.env.SLIDES_UPLOADS_DIR
  else process.env.SLIDES_UPLOADS_DIR = originalUploadsDir
  await fs.remove(tmpDir).catch(() => {})
})

describe('Share, explore, analytics, and media security hardening', () => {
  it('blocks prototype pollution via /share/__proto__ and inherited keys without mutating Object.prototype', async () => {
    for (const token of ['__proto__', 'constructor', 'prototype', 'toString']) {
      const getRes = await request(app).get(`/share/${token}`)
      expect(getRes.status).toBe(404)

      const postRes = await request(app).post(`/share/${token}`).send({ pwd: 'x' })
      expect(postRes.status).toBe(404)

      const verifyRes = await request(app).post(`/share/${token}/verify`).send({})
      expect(verifyRes.status).toBe(404)

      const deleteRes = await request(app).delete(`/api/shares/${token}`)
      expect(deleteRes.status).toBe(404)
    }

    expect(Object.hasOwn(Object.prototype, 'views')).toBe(false)
    expect({}.views).toBeUndefined()
  })

  it('strips @import rules from customCSS in shared presentation HTML', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({
        title: 'CSS Sanitization Deck',
        customCSS:
          '@import url("https://evil.example/a.css");\n@IMPORT url("data:text/css;base64,abc");\n.safe { color: red; }',
        slides: [{ id: 's1', elements: [] }],
      })
    expect(createRes.status).toBe(201)

    const shareRes = await request(app)
      .post(`/api/presentations/${createRes.body.id}/share`)
      .send({ name: 'CSS Check' })
    expect(shareRes.status).toBe(200)

    const htmlRes = await request(app).get(`/share/${shareRes.body.token}`)
    expect(htmlRes.status).toBe(200)
    expect(htmlRes.text).not.toMatch(/@import/i)
    expect(htmlRes.text).not.toContain('evil.example')
    expect(htmlRes.text).toContain('.safe { color: red; }')
  })

  it('rejects prototype and inherited keys in /api/explore/:token/fork', async () => {
    for (const token of ['__proto__', 'constructor', 'prototype', 'toString']) {
      const res = await request(app).post(`/api/explore/${token}/fork`).send({})
      expect(res.status).toBe(404)
    }
  })

  it('rejects invalid or prototype IDs on /api/analytics/:id and ignores Object.prototype on inherited keys', async () => {
    for (const badId of ['__proto__', 'constructor', 'prototype', '..%2Fsecret', 'bad!id']) {
      const res = await request(app).get(`/api/analytics/${badId}`)
      expect(res.status).toBe(400)
    }

    const toStringRes = await request(app).get('/api/analytics/toString')
    expect(toStringRes.status).toBe(200)
    expect(toStringRes.body).toEqual({
      totalViews: 0,
      dailyViews: [],
      byLinkLabels: {},
      recentEvents: [],
    })
  })

  it('rejects unsafe or prototype IDs on PUT /api/media/:id while accepting valid UUIDs', async () => {
    for (const badId of [
      '__proto__',
      'constructor',
      'prototype',
      '..%2Fevil.png',
      'bad%20name.png',
    ]) {
      const res = await request(app)
        .put(`/api/media/${badId}`)
        .send({ originalName: 'x', tags: [] })
      expect(res.status).toBe(400)
    }

    const validRes = await request(app)
      .put('/api/media/550e8400-e29b-41d4-a716-446655440000')
      .send({ originalName: 'Valid Asset', tags: ['ok'] })
    expect(validRes.status).toBe(200)
  })
})
