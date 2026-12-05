// @vitest-environment node
import { createRequire } from 'node:module'
import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)

function loadAppWithMockedRaster(rasterImpl) {
  const exporterPath = require.resolve('../services/pptx-exporter')
  const routePath = require.resolve('./presentations-pptx')
  const originalExporter = require.cache[exporterPath]
  const originalRoute = require.cache[routePath]

  delete require.cache[routePath]
  require.cache[exporterPath] = {
    id: exporterPath,
    filename: exporterPath,
    loaded: true,
    exports: { rasterizeComplexElements: rasterImpl },
  }

  const router = require('./presentations-pptx')
  const app = express()
  app.use(express.json())
  app.use('/api/presentations', router)

  const restore = () => {
    if (originalExporter) require.cache[exporterPath] = originalExporter
    else delete require.cache[exporterPath]
    if (originalRoute) require.cache[routePath] = originalRoute
    else delete require.cache[routePath]
  }
  return { app, restore }
}

describe('presentations-pptx /raster-elements error and bounds handling', () => {
  const cleanups = []

  afterEach(() => {
    while (cleanups.length) cleanups.pop()()
  })

  it.each([
    ['width exceeds 8192', { width: 8193, height: 540 }],
    ['height exceeds 8192', { width: 960, height: 8193 }],
    ['pixel area exceeds 32M', { width: 8000, height: 5000 }],
    ['non-positive dimension', { width: 0, height: 540 }],
    ['non-object resolution', '1920x1080'],
  ])('returns 400 when %s without invoking rasterizer', async (_label, resolution) => {
    const rasterSpy = vi.fn(async () => ({}))
    const { app, restore } = loadAppWithMockedRaster(rasterSpy)
    cleanups.push(restore)

    const res = await request(app)
      .post('/api/presentations/raster-elements')
      .send({ presentation: { resolution, slides: [] } })

    expect(res.status).toBe(400)
    expect(rasterSpy).not.toHaveBeenCalled()
  })

  it.each([
    [503, 'RASTER_BUSY', 'Rasterization service is busy'],
    [504, 'RASTER_TIMEOUT', 'Raster timed out after 1000ms'],
  ])('propagates %i (%s) from rasterizer instead of 500', async (status, code, message) => {
    const { app, restore } = loadAppWithMockedRaster(async () => {
      throw Object.assign(new Error(message), { status, code })
    })
    cleanups.push(restore)

    const res = await request(app)
      .post('/api/presentations/raster-elements')
      .send({ presentation: { resolution: { width: 1920, height: 1080 }, slides: [] } })

    expect(res.status).toBe(status)
    expect(res.body).toEqual({ error: message, code })
  })

  it('falls back to 500 for unexpected rasterizer errors without 503/504 status', async () => {
    const { app, restore } = loadAppWithMockedRaster(async () => {
      throw new Error('boom')
    })
    cleanups.push(restore)

    const res = await request(app)
      .post('/api/presentations/raster-elements')
      .send({ presentation: { slides: [] } })

    expect(res.status).toBe(500)
    expect(res.body.error).toBe('PPTX element rasterization failed')
  })
})
