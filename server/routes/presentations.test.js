import { beforeAll, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import request from 'supertest'
import express from 'express'
import fs from 'fs-extra'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { openPackageStore } from '../services/pptx-import/package-store/index.js'
import * as storage from '../services/storage.js'
import templatesRouter from './templates.js'

const require = createRequire(import.meta.url)
const presentationsRouter = require('./presentations.js')
const packageRuntime = require('../services/pptx-import/package-store-runtime.js')
const JSZip = require('jszip')
const { JSDOM } = require('jsdom')
const os = require('node:os')
const { buildImportSourceMap } = require('../services/pptx-import/source-map.js')
const { queueCompatibilityUpsert } = require('../services/pptx-import/compatibility-outbox.js')

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function createApp() {
  const app = express()
  app.use(express.json({ limit: '5mb' }))
  app.use('/api/presentations', presentationsRouter)
  app.use('/api/templates', templatesRouter)
  return app
}

async function createNativeRouteFixture(app, { sourceMap = true } = {}) {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'route-g2-'))
  await packageRuntime.shutdownPackageStore()
  const created = await request(app)
    .post('/api/presentations')
    .send({
      title: 'G2',
      slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Before</p>' }] }],
    })
  const id = created.body.id
  const store = await packageRuntime.initializePackageStore({ rootDir })
  const shape =
    '<p:sp><p:nvSpPr><p:cNvPr id="4" name="Title"/></p:nvSpPr><p:spPr/><p:txBody><a:p><a:r><a:t>Before</a:t></a:r></a:p></p:txBody></p:sp>'
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<Types/>')
  zip.file('ppt/presentation.xml', '<p:presentation/>')
  zip.file(
    '_rels/.rels',
    '<Relationships><Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'
  )
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    '<Relationships><Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>'
  )
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree>${shape}</p:spTree></p:cSld></p:sld>`
  )
  const bytes = await zip.generateAsync({ type: 'nodebuffer' })
  const map =
    sourceMap &&
    (await buildImportSourceMap(
      {
        id,
        slides: [
          {
            id: 's1',
            elements: [
              {
                id: 'e1',
                type: 'text',
                content: '<p>Before</p>',
                _pptxSource: { nodeId: '4', matchedBy: 'sourceId' },
              },
            ],
          },
        ],
      },
      {
        slides: [
          {
            index: 0,
            path: 'ppt/slides/slide1.xml',
            nodes: [
              {
                id: '4',
                kind: 'shape',
                sourceXml: shape,
              },
            ],
          },
        ],
      },
      zip,
      { packageGeneration: 1, revisionId: 'pending' }
    ))
  if (map)
    await packageRuntime.withPackageStore((current) =>
      current.commitImport(bytes, {
        jobId: `import-${id}`,
        presentationId: id,
        projection: {
          id,
          title: created.body.title,
          theme: created.body.theme,
          transition: created.body.transition,
          ...(created.body.designTokens ? { designTokens: created.body.designTokens } : {}),
          ...(created.body.resolution ? { resolution: created.body.resolution } : {}),
          slides: created.body.slides,
        },
        sourceMap: map,
        compatibilityPresentation: created.body,
      })
    )
  else
    await packageRuntime.withPackageStore(async (current) => {
      await current.commitOriginal(bytes, { ownerType: 'presentation', ownerId: id })
      await current.mutate((state) => {
        const head = state.heads.find((item) => item.presentationId === id)
        queueCompatibilityUpsert(state, {
          presentationId: id,
          generation: head.generation,
          presentation: { ...created.body, pptxAggregateHead: head },
        })
      })
    })
  await packageRuntime.drainPackageCompatibilityOutbox()
  return {
    id,
    rootDir,
    store,
    async cleanup() {
      try {
        await request(app).delete(`/api/presentations/${id}/permanent`)
      } finally {
        try {
          await packageRuntime.shutdownPackageStore()
        } finally {
          await fs.remove(rootDir)
        }
      }
    },
  }
}

function nativeSave(app, id, body, key = 'g2-route') {
  return request(app).put(`/api/presentations/${id}`).set('Idempotency-Key', key).send(body)
}
function unkeyedSave(app, id, body) {
  return request(app).put(`/api/presentations/${id}`).send(body)
}

describe('Presentations API', () => {
  const app = createApp()

  beforeAll(() => {
    storage.initDataFiles()
  })

  it('covers CRUD, trash/restore, duplicate, export, present, and save-as-template', async () => {
    const title = `Route Test ${Date.now()}`
    const createRes = await request(app)
      .post('/api/presentations')
      .send({
        title,
        theme: 'dracula',
        transition: 'fade',
        slides: [
          {
            id: 'slide-a',
            notes: 'Legacy note',
            elements: [
              {
                id: 'el-a',
                type: 'text',
                x: 80,
                y: 80,
                width: 300,
                height: 120,
                content: '<p>Hello</p>',
              },
            ],
          },
        ],
      })

    expect(createRes.status).toBe(201)
    expect(createRes.body.title).toBe(title)
    expect(createRes.body.slides[0].notes).toBe('Legacy note')
    expect(createRes.body.slides[0].speakerNotes).toBeUndefined()
    const id = createRes.body.id

    const listRes = await request(app).get('/api/presentations')
    expect(listRes.status).toBe(200)
    expect(listRes.body.some((item) => item.id === id && item.slideCount === 1)).toBe(true)

    const getRes = await request(app).get(`/api/presentations/${id}`)
    expect(getRes.status).toBe(200)
    expect(getRes.body.title).toBe(title)

    const updateRes = await request(app)
      .put(`/api/presentations/${id}`)
      .send({ title: `${title} Updated`, slides: getRes.body.slides })
    expect(updateRes.status).toBe(200)
    expect(updateRes.body.title).toBe(`${title} Updated`)

    const duplicateRes = await request(app).post(`/api/presentations/${id}/duplicate`)
    expect(duplicateRes.status).toBe(201)
    expect(duplicateRes.body.id).not.toBe(id)
    expect(duplicateRes.body.title).toContain('(copy)')

    const exportRes = await request(app).get(`/api/presentations/${id}/export`)
    expect(exportRes.status).toBe(200)
    expect(exportRes.headers['content-type']).toContain('text/html')
    expect(exportRes.text).toContain('Hello')

    const presentRes = await request(app).get(`/api/presentations/${id}/present?preview=true`)
    expect(presentRes.status).toBe(200)
    expect(presentRes.text).toContain('controls: false')

    const templateRes = await request(app)
      .post(`/api/presentations/${id}/save-as-template`)
      .send({ title: 'Reusable' })
    expect(templateRes.status).toBe(201)
    expect(templateRes.body.isTemplate).toBe(true)

    const deleteRes = await request(app).delete(`/api/presentations/${id}`)
    expect(deleteRes.status).toBe(200)

    const trashRes = await request(app).get('/api/presentations/trash/list')
    expect(trashRes.status).toBe(200)
    expect(trashRes.body.some((item) => item.id === id)).toBe(true)

    const restoreRes = await request(app).post(`/api/presentations/${id}/restore`)
    expect(restoreRes.status).toBe(200)

    const permanentDelete = await request(app).delete(`/api/presentations/${id}/permanent`)
    expect(permanentDelete.status).toBe(200)

    await request(app).delete(`/api/presentations/${duplicateRes.body.id}/permanent`)
    await request(app).delete(`/api/templates/${templateRes.body.id}`)
  })

  it('does not deadlock duplicate against an original-only package save', async () => {
    const fixture = await createNativeRouteFixture(app, { sourceMap: false })
    let duplicate
    let saveRequestResult
    try {
      const duplicateRequest = request(app).post(`/api/presentations/${fixture.id}/duplicate`)
      const saveRequest = nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        },
        'duplicate-lock-order'
      )
      let timeoutId
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('duplicate/save lock-order timeout')), 2000)
      })
      ;[duplicate, saveRequestResult] = await Promise.race([
        Promise.all([duplicateRequest, saveRequest]),
        timeout,
      ])
      clearTimeout(timeoutId)

      expect(duplicate.status, JSON.stringify(duplicate.body)).toBe(201)
      expect(saveRequestResult.status).toBe(422)
      expect(saveRequestResult.body.code).toBe('CURRENT_SOURCE_AUTHORITY_UNAVAILABLE')
    } finally {
      if (duplicate?.body?.id) {
        await request(app).delete(`/api/presentations/${duplicate.body.id}/permanent`)
      }
      await fixture.cleanup()
    }
  })

  it('returns 404 for missing presentation mutations and lookup', async () => {
    expect((await request(app).get('/api/presentations/missing')).status).toBe(404)
    expect(
      (await request(app).put('/api/presentations/missing').send({ title: 'Nope' })).status
    ).toBe(404)
    expect((await request(app).delete('/api/presentations/missing')).status).toBe(404)
    expect((await request(app).post('/api/presentations/missing/duplicate')).status).toBe(404)
    expect((await request(app).get('/api/presentations/missing/export')).status).toBe(404)
  })

  it('rejects encoded path separators during permanent delete', async () => {
    const [slash, backslash] = await Promise.all([
      request(app).delete('/api/presentations/%2F/permanent'),
      request(app).delete('/api/presentations/%5C/permanent'),
    ])

    expect(slash).toMatchObject({ status: 400, body: { error: 'Invalid presentation identifier' } })
    expect(backslash).toMatchObject({
      status: 400,
      body: { error: 'Invalid presentation identifier' },
    })
  })

  it('validates save-as-template title payloads', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({ title: 'Template validation source', slides: [{ id: 's1', elements: [] }] })
    expect(createRes.status).toBe(201)

    const objectTitleRes = await request(app)
      .post(`/api/presentations/${createRes.body.id}/save-as-template`)
      .send({ title: { bad: true } })
    expect(objectTitleRes.status).toBe(400)

    const longTitleRes = await request(app)
      .post(`/api/presentations/${createRes.body.id}/save-as-template`)
      .send({ title: 'x'.repeat(501) })
    expect(longTitleRes.status).toBe(400)

    await request(app).delete(`/api/presentations/${createRes.body.id}/permanent`)
  })

  it('accepts persisted plugin elements in presentation payloads', async () => {
    const pluginElement = {
      id: 'plugin-counter-1',
      type: 'plugin:counter',
      x: 120,
      y: 140,
      width: 320,
      height: 180,
      pluginId: 'animated-counter',
      pluginSlug: 'animated-counter',
      pluginData: { value: 100 },
      pluginRuntime: { label: 'Animated Counter', sandbox: 'sandbox.html' },
    }
    const createRes = await request(app)
      .post('/api/presentations')
      .send({
        title: 'Plugin persistence route test',
        slides: [{ id: 'slide-plugin', elements: [pluginElement] }],
      })

    expect(createRes.status).toBe(201)
    expect(createRes.body.slides[0].elements[0]).toMatchObject(pluginElement)

    const updateRes = await request(app)
      .put(`/api/presentations/${createRes.body.id}`)
      .send({ slides: createRes.body.slides })

    expect(updateRes.status).toBe(200)
    expect(updateRes.body.slides[0].elements[0].type).toBe('plugin:counter')
    expect(updateRes.body.slides[0].elements[0].pluginRuntime.sandbox).toBe('sandbox.html')

    await request(app).delete(`/api/presentations/${createRes.body.id}/permanent`)
  })

  it('recursively strips forged package authority while preserving editable data', async () => {
    const created = await request(app)
      .post('/api/presentations')
      .send({
        title: 'Authority sanitizer',
        packageRevisionId: 'forged-create-revision',
        slides: [
          {
            id: 's1',
            elements: [
              {
                id: 'e1',
                type: 'text',
                x: 0,
                y: 0,
                width: 100,
                height: 100,
                content: '<p>before</p>',
                nested: { fencingEpoch: 99, blobSha256: 'forged-blob' },
              },
            ],
          },
        ],
      })
    expect(created.body).not.toHaveProperty('packageRevisionId')
    const forged = {
      pptxAggregateHead: { packageRevisionId: 'forged' },
      capability: 'stolen',
      validatedRevision: 'forged',
      journal: { operation: 'forged' },
      sourceAuthority: 'forged',
      packagePath: 'C:\\secret',
      fencingEpoch: 7,
      blobSha256: 'forged-blob',
      originalRevisionId: 'forged-original',
    }
    const updated = await request(app)
      .put(`/api/presentations/${created.body.id}`)
      .send({
        title: 'Legitimate edit',
        slides: [
          {
            ...created.body.slides[0],
            elements: [
              {
                ...created.body.slides[0].elements[0],
                content: '<p>after</p>',
                nested: forged,
              },
            ],
          },
        ],
        ...forged,
      })

    expect(updated.status).toBe(200)
    expect(updated.body.title).toBe('Legitimate edit')
    expect(updated.body.slides[0].elements[0].content).toBe('<p>after</p>')
    for (const key of Object.keys(forged)) {
      expect(updated.body).not.toHaveProperty(key)
      expect(updated.body.slides[0].elements[0].nested).not.toHaveProperty(key)
    }
    const persisted = (await storage.readPresentations()).find(
      (item) => item.id === created.body.id
    )
    expect(persisted.slides[0].elements[0].nested).toEqual({})
    expect(persisted.slides[0].elements[0].nested).not.toHaveProperty('fencingEpoch')
    await request(app).delete(`/api/presentations/${created.body.id}/permanent`)
  })

  it('creates from built-in non-UUID template ids selected in the start-from modal', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({ title: 'Built-in start from test', templateId: 'deck-blank-light' })

    expect(createRes.status).toBe(201)
    expect(createRes.body.id).toBeTruthy()
    expect(createRes.body.title).toBe('Built-in start from test')
    expect(createRes.body.slides.length).toBeGreaterThan(0)

    await request(app).delete(`/api/presentations/${createRes.body.id}/permanent`)
  })

  it('seeds blank presentations with theme tokens instead of a fixed dark slide', async () => {
    const blackRes = await request(app)
      .post('/api/presentations')
      .send({ title: 'Blank black theme', theme: 'black' })
    const whiteRes = await request(app)
      .post('/api/presentations')
      .send({ title: 'Blank white theme', theme: 'white' })

    expect(blackRes.status).toBe(201)
    expect(whiteRes.status).toBe(201)
    expect(blackRes.body.slides[0].background).toEqual({ type: 'none' })
    expect(whiteRes.body.slides[0].background).toEqual({ type: 'none' })
    expect(blackRes.body.designTokens.colors.bg).not.toBe(whiteRes.body.designTokens.colors.bg)
    expect(blackRes.body.slides[0].elements[0].textColor).toBe('auto')

    await request(app).delete(`/api/presentations/${blackRes.body.id}/permanent`)
    await request(app).delete(`/api/presentations/${whiteRes.body.id}/permanent`)
  })

  it('seeds imported slide payloads with theme tokens when none are provided', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({
        title: 'Imported white deck',
        theme: 'white',
        slides: [{ id: 'imported-slide', elements: [] }],
      })

    expect(createRes.status).toBe(201)
    expect(createRes.body.designTokens.colors.bg).toBe('#ffffff')
    expect(createRes.body.designTokens.colors.text).toBe('#1d1d1f')

    await request(app).delete(`/api/presentations/${createRes.body.id}/permanent`)
  })

  it('removes both legacy and object-format share tokens on permanent delete', async () => {
    const created = await request(app).post('/api/presentations').send({ title: 'Cascade test' })
    expect(created.status).toBe(201)
    const id = created.body.id

    await storage.writeShareTokens({
      legacyToken: id,
      objectToken: { presentationId: id, views: 2 },
      otherToken: { presentationId: 'different-id' },
    })

    const deleteRes = await request(app).delete(`/api/presentations/${id}/permanent`)
    expect(deleteRes.status).toBe(200)

    const tokens = await storage.readShareTokens()
    expect(tokens.legacyToken).toBeUndefined()
    expect(tokens.objectToken).toBeUndefined()
    expect(tokens.otherToken).toBeDefined()
  })

  it('leaves presentation, shares, history, and recovery metadata intact when package quarantine is unavailable', async () => {
    const id = `package-quarantine-failure-${Date.now()}`
    const historyFile = path.join(storage.HISTORY_DIR, id, 'snapshot-1.json')
    const original = {
      id,
      title: 'Quarantine failure recovery deck',
      slides: [{ id: 'slide-1', elements: [] }],
      pptxOriginal: {
        id: `legacy-original-${id}`,
        sha256: 'a'.repeat(64),
        byteLength: 42,
        uploadedAt: '2026-07-13T00:00:00.000Z',
      },
      createdAt: '2026-07-13T00:00:00.000Z',
      updatedAt: '2026-07-13T00:00:00.000Z',
    }
    const legacyToken = `legacy-${id}`
    const objectToken = `object-${id}`

    await storage.withPresentations((presentations) => {
      presentations.push(original)
    })
    await storage.writeShareTokens({
      ...(await storage.readShareTokens()),
      [legacyToken]: id,
      [objectToken]: { presentationId: id },
    })
    await fs.outputJson(historyFile, { id: 'snapshot-1' })
    const heldStore = await openPackageStore({ rootDir: storage.DATA_DIR })
    await heldStore.acquireWriter()
    let deleteRes
    try {
      deleteRes = await request(app).delete(`/api/presentations/${id}/permanent`)
    } finally {
      await heldStore.releaseWriter()
    }

    expect(deleteRes.status).toBe(503)
    expect(deleteRes.body).toEqual({
      error: 'Package lifecycle is temporarily unavailable; retry deletion',
      code: 'PACKAGE_LIFECYCLE_UNAVAILABLE',
      retryable: true,
    })
    expect(
      (await storage.readPresentations()).find((presentation) => presentation.id === id)
    ).toEqual(original)
    const tokens = await storage.readShareTokens()
    expect(tokens[legacyToken]).toBe(id)
    expect(tokens[objectToken]).toEqual({ presentationId: id })
    expect(await fs.pathExists(historyFile)).toBe(true)

    await request(app).delete(`/api/presentations/${id}/permanent`)
  })

  it('normalizes legacy pptx-imported presentation resolution on read without rewriting storage', async () => {
    const id = `legacy-pptx-${Date.now()}`
    const legacy = {
      id,
      title: 'Legacy PPTX 4x3',
      resolution: { width: 720, height: 540 },
      _pptxMeta: { originalSize: { width: 720, height: 540 } },
      slides: [
        {
          id: 'slide-1',
          elements: [{ id: 'marker', type: 'shape', x: 480, y: 270, width: 133, height: 50 }],
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    await storage.withPresentations((presentations) => {
      presentations.push(legacy)
    })

    const fetched = await request(app).get(`/api/presentations/${id}`)
    expect(fetched.status).toBe(200)
    expect(fetched.body.resolution).toEqual({ width: 960, height: 540 })
    expect(fetched.body._pptxMeta).toEqual({ originalSize: { width: 720, height: 540 } })
    expect(fetched.body.slides[0].elements).toEqual(legacy.slides[0].elements)

    const persisted = (await storage.readPresentations()).find(
      (presentation) => presentation.id === id
    )
    expect(persisted.resolution).toEqual({ width: 720, height: 540 })
    expect(persisted.slides[0].elements).toEqual(legacy.slides[0].elements)

    await request(app).delete(`/api/presentations/${id}/permanent`)
  })

  it('preserves native geometry through API serialization without rewriting stored coordinates', async () => {
    const id = `native-pptx-${Date.now()}`
    const presentation = {
      id,
      title: 'Native PPTX 4x3',
      resolution: { width: 720, height: 540 },
      _pptxMeta: { originalSize: { width: 960, height: 720 }, geometryPolicy: 'native-aspect-v1' },
      slides: [
        {
          id: 's1',
          elements: [{ id: 'e1', type: 'shape', x: 360, y: 270, width: 72, height: 72 }],
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await storage.withPresentations((presentations) => {
      presentations.push(presentation)
    })
    try {
      const fetched = await request(app).get(`/api/presentations/${id}`)
      expect(fetched.status).toBe(200)
      expect(fetched.body.resolution).toEqual(presentation.resolution)
      expect(fetched.body._pptxMeta).toEqual(presentation._pptxMeta)
      expect(fetched.body.slides[0].elements).toEqual(presentation.slides[0].elements)
      expect((await storage.readPresentations()).find((item) => item.id === id)).toEqual(
        presentation
      )
    } finally {
      await request(app).delete(`/api/presentations/${id}/permanent`)
    }
  })

  it('serves package-authoritative pending projection with its matching generation', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const originalRevisionId = fixture.store
        .getState()
        .heads.find((head) => head.presentationId === fixture.id).originalRevisionId
      const originalBytes = await fixture.store.readOriginal(originalRevisionId)
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [
            {
              id: 's1',
              notes: '',
              elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }],
            },
          ],
        },
        'get-authority'
      )
      expect(saved).toMatchObject({ status: 200, body: { aggregateGeneration: 2 } })

      await storage.withPresentations((presentations) => {
        const presentation = presentations.find((item) => item.id === fixture.id)
        presentation.slides[0].elements[0].content = '<p>Before</p>'
      })

      const fetched = await request(app).get(`/api/presentations/${fixture.id}`)
      expect(fetched).toMatchObject({ status: 200, body: { aggregateGeneration: 2 } })
      expect(fetched.body.slides[0].elements[0].content).toBe('<p>After</p>')

      await storage.withPresentations((presentations) => {
        presentations.find((item) => item.id === fixture.id).pptxAggregateHead.generation = 1
      })
      const mismatched = await request(app).get(`/api/presentations/${fixture.id}`)
      expect(mismatched).toMatchObject({
        status: 422,
        body: { code: 'CURRENT_SOURCE_AUTHORITY_UNAVAILABLE' },
      })
      expect(
        (await storage.readPresentations()).find((item) => item.id === fixture.id).pptxAggregateHead
          .generation
      ).toBe(1)
      expect(await fixture.store.readOriginal(originalRevisionId)).toEqual(originalBytes)
    } finally {
      await fixture.cleanup()
    }
  })

  it('uses package authority for export, present, and templates when compatibility JSON is stale', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    try {
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [
            {
              id: 's1',
              notes: '',
              elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }],
            },
          ],
        },
        'authority-sinks'
      )
      expect(saved.status).toBe(200)

      await storage.withPresentations((presentations) => {
        const presentation = presentations.find((item) => item.id === fixture.id)
        presentation.title = 'Stale compatibility title'
        presentation.slides[0].elements[0].content = '<p>Before</p>'
      })

      const listed = await request(app).get('/api/presentations')
      expect(listed.status).toBe(200)
      expect(listed.body.find((item) => item.id === fixture.id).title).toBe('G2')

      const exported = await request(app).get(`/api/presentations/${fixture.id}/export`)
      expect(exported.status).toBe(200)
      const exportedSlides = new JSDOM(exported.text).window.document.querySelectorAll(
        '.reveal .slides p'
      )
      expect([...exportedSlides].map((paragraph) => paragraph.textContent)).toEqual(['After'])

      const presented = await request(app).get(`/api/presentations/${fixture.id}/present`)
      expect(presented.status).toBe(200)
      const presentedSlides = new JSDOM(presented.text).window.document.querySelectorAll(
        '.reveal .slides p'
      )
      expect([...presentedSlides].map((paragraph) => paragraph.textContent)).toEqual(['After'])

      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Authoritative template' })
      expect(template).toMatchObject({
        status: 409,
        body: { code: 'PACKAGE_PENDING_PROJECTION' },
      })
    } finally {
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('retains a package-backed template when response serialization fails after publication', async () => {
    const serializationApp = express()
    serializationApp.use(express.json())
    serializationApp.use('/api/presentations', (req, res, next) => {
      if (req.method === 'POST' && req.path.endsWith('/save-as-template')) {
        const originalJson = res.json.bind(res)
        let failFirstResponse = true
        res.json = (payload) => {
          if (failFirstResponse && res.statusCode === 201) {
            failFirstResponse = false
            throw new Error('injected response serialization failure')
          }
          return originalJson(payload)
        }
      }
      next()
    })
    serializationApp.use('/api/presentations', presentationsRouter)
    serializationApp.use('/api/templates', templatesRouter)
    const fixture = await createNativeRouteFixture(serializationApp)
    let templateId
    try {
      const response = await request(serializationApp)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Serialization boundary' })
      expect(response.status).toBe(500)

      const template = (await storage.readTemplates()).find(
        (item) => item.title === 'Serialization boundary (template)'
      )
      expect(template).toBeDefined()
      templateId = template.id
      expect(fixture.store.getState().owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'template', ownerId: templateId }),
        ])
      )
    } finally {
      if (templateId) await request(serializationApp).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('instantiates package-backed templates with rebound source identity', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    let createdId
    try {
      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Package template' })
      expect(template.status, JSON.stringify(template.body)).toBe(201)
      templateId = template.body.id

      const created = await request(app)
        .post('/api/presentations')
        .send({ templateId, title: 'Instantiated package deck' })
      expect(created.status).toBe(201)
      createdId = created.body.id
      expect(created.body.slides[0].id).toBe('s1')
      expect(created.body.slides[0].elements[0].id).toBe('e1')

      const state = fixture.store.getState()
      expect(state.heads).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ presentationId: createdId, generation: 1 }),
        ])
      )
      expect(state.owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'presentation', ownerId: createdId }),
        ])
      )
    } finally {
      if (createdId) await request(app).delete(`/api/presentations/${createdId}/permanent`)
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('rejects package-backed template content edits instead of rebinding stale source maps', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    try {
      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Immutable package template' })
      expect(template.status, JSON.stringify(template.body)).toBe(201)
      templateId = template.body.id
      const updated = await request(app)
        .put(`/api/templates/${templateId}`)
        .send({ slides: [{ id: 'new-slide', elements: [] }] })
      expect(updated).toMatchObject({
        status: 422,
        body: { code: 'PACKAGE_TEMPLATE_PROJECTION_IMMUTABLE' },
      })
    } finally {
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('retries retained template-owner cleanup after template JSON deletion succeeds', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    const originalReleaseOwner = fixture.store.releaseOwner.bind(fixture.store)
    try {
      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Template cleanup retry' })
      expect(template.status, JSON.stringify(template.body)).toBe(201)
      templateId = template.body.id
      fixture.store.releaseOwner = async () => {
        throw new Error('injected template owner release failure')
      }

      const firstDelete = await request(app).delete(`/api/templates/${templateId}`)
      expect(firstDelete).toMatchObject({
        status: 503,
        body: { code: 'PACKAGE_LIFECYCLE_UNAVAILABLE', retryable: true },
      })
      expect((await storage.readTemplates()).some((item) => item.id === templateId)).toBe(false)
      expect(fixture.store.getState().owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'template', ownerId: templateId }),
        ])
      )

      fixture.store.releaseOwner = originalReleaseOwner
      const retry = await request(app).delete(`/api/templates/${templateId}`)
      expect(retry).toMatchObject({ status: 200, body: { success: true } })
      expect(
        fixture.store
          .getState()
          .owners.some((owner) => owner.ownerType === 'template' && owner.ownerId === templateId)
      ).toBe(false)
    } finally {
      fixture.store.releaseOwner = originalReleaseOwner
      vi.restoreAllMocks()
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('keeps retained package ownership when template JSON deletion fails', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    try {
      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Template delete boundary' })
      expect(template.status, JSON.stringify(template.body)).toBe(201)
      templateId = template.body.id

      const writeJson = fs.writeJson.bind(fs)
      vi.spyOn(fs, 'writeJson').mockImplementation(async (file, ...args) => {
        if (String(file).includes('templates.json')) {
          throw new Error('injected template deletion failure')
        }
        return writeJson(file, ...args)
      })
      const deleted = await request(app).delete(`/api/templates/${templateId}`)
      expect(deleted).toMatchObject({ status: 500 })
      vi.restoreAllMocks()

      expect((await storage.readTemplates()).some((item) => item.id === templateId)).toBe(true)
      expect(fixture.store.getState().owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'template', ownerId: templateId }),
        ])
      )
    } finally {
      vi.restoreAllMocks()
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('quarantines an instantiated package head when presentation publication fails', async () => {
    const fixture = await createNativeRouteFixture(app)
    let templateId
    const beforePresentationIds = new Set(
      (await storage.readPresentations()).map((item) => item.id)
    )
    const beforeHeadIds = new Set(fixture.store.getState().heads.map((head) => head.presentationId))
    const beforePresentationOwnerKeys = new Set(
      fixture.store
        .getState()
        .owners.filter((owner) => owner.ownerType === 'presentation')
        .map((owner) => `${owner.ownerId}:${owner.revisionId}`)
    )
    try {
      const template = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Publication rollback template' })
      expect(template.status, JSON.stringify(template.body)).toBe(201)
      templateId = template.body.id

      const writeJson = fs.writeJson.bind(fs)
      vi.spyOn(fs, 'writeJson').mockImplementation(async (file, ...args) => {
        if (String(file).includes('presentations.json')) {
          throw new Error('injected presentation publication failure')
        }
        return writeJson(file, ...args)
      })
      const created = await request(app)
        .post('/api/presentations')
        .send({ templateId, title: 'Should not publish' })
      expect(created).toMatchObject({ status: 500 })
      vi.restoreAllMocks()

      const persisted = await storage.readPresentations()
      expect(persisted.every((presentation) => beforePresentationIds.has(presentation.id))).toBe(
        true
      )
      const state = fixture.store.getState()
      expect(state.heads.every((head) => beforeHeadIds.has(head.presentationId))).toBe(true)
      expect(
        state.owners
          .filter((owner) => owner.ownerType === 'presentation')
          .every((owner) => beforePresentationOwnerKeys.has(`${owner.ownerId}:${owner.revisionId}`))
      ).toBe(true)
      expect(state.compatibilityOutbox).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ operation: 'upsert', presentationId: expect.any(String) }),
        ])
      )
      await packageRuntime.drainPackageCompatibilityOutbox()
      expect(
        (await storage.readPresentations()).every((presentation) =>
          beforePresentationIds.has(presentation.id)
        )
      ).toBe(true)
    } finally {
      vi.restoreAllMocks()
      if (templateId) await request(app).delete(`/api/templates/${templateId}`)
      await fixture.cleanup()
    }
  })

  it('does not release a presentation whose id collides with a delete owner marker', async () => {
    const previousPresentations = await storage.readPresentations()
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'route-delete-owner-collision-'))
    const collidingId = 'missing:permanent-delete'
    try {
      await packageRuntime.shutdownPackageStore()
      await storage.writePresentations([
        {
          id: collidingId,
          title: 'Survivor',
          slides: [],
        },
      ])
      const store = await packageRuntime.initializePackageStore({ rootDir })
      await store.commitOriginal(Buffer.from('survivor'), {
        ownerType: 'presentation',
        ownerId: collidingId,
      })

      const deleted = await request(app).delete('/api/presentations/missing/permanent')

      expect(deleted).toMatchObject({ status: 404, body: { error: 'Not found' } })
      expect(store.getState().owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'presentation', ownerId: collidingId }),
        ])
      )
    } finally {
      await packageRuntime.shutdownPackageStore()
      await fs.remove(rootDir)
      await storage.writePresentations(previousPresentations)
    }
  })

  it('reconciles a trashed stale compatibility head against the live package head', async () => {
    const fixture = await createNativeRouteFixture(app)
    const staleHead = structuredClone(
      fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
    )
    try {
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        },
        'trashed-stale-head'
      )
      expect(saved).toMatchObject({ status: 200, body: { aggregateGeneration: 2 } })
      await storage.withPresentations((presentations) => {
        const presentation = presentations.find((item) => item.id === fixture.id)
        presentation.deletedAt = new Date().toISOString()
        presentation.pptxAggregateHead = staleHead
      })

      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)

      expect(deleted).toMatchObject({ status: 200, body: { success: true } })
      expect(
        fixture.store.getState().heads.some((item) => item.presentationId === fixture.id)
      ).toBe(false)
    } finally {
      await fixture.cleanup()
    }
  })

  it('reconciles permanent deletion after package quarantine before JSON cleanup', async () => {
    const fixture = await createNativeRouteFixture(app)
    const retainedOwner = {
      ownerType: 'permanent-delete',
      ownerId: fixture.id,
    }
    try {
      const head = fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
      await fixture.store.retainHead(retainedOwner, fixture.id, { expectedHead: head })
      await fixture.store.quarantinePresentation(fixture.id, {
        compatibilityRemove: true,
        expectedHead: head,
      })

      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(true)
      expect(
        fixture.store.getState().heads.some((item) => item.presentationId === fixture.id)
      ).toBe(false)
      expect(fixture.store.getState().owners).toEqual(
        expect.arrayContaining([expect.objectContaining(retainedOwner)])
      )

      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(deleted).toMatchObject({ status: 200, body: { success: true } })
      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(false)
      expect(
        fixture.store
          .getState()
          .owners.some(
            (owner) =>
              owner.ownerType === retainedOwner.ownerType && owner.ownerId === retainedOwner.ownerId
          )
      ).toBe(false)
      expect(fixture.store.getState().compatibilityOutbox).toEqual([])
    } finally {
      await fixture.cleanup()
    }
  })

  it('finishes permanent deletion when the quarantine root persisted before retry', async () => {
    const fixture = await createNativeRouteFixture(app)
    const originalMutate = fixture.store.mutate.bind(fixture.store)
    let mutationCount = 0
    try {
      fixture.store.mutate = (mutator, options) => {
        mutationCount += 1
        return originalMutate(
          mutator,
          mutationCount === 2 ? { ...(options || {}), faultAfterRoot: true } : options
        )
      }

      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)

      expect(deleted).toMatchObject({ status: 200, body: { success: true } })
      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(false)
      const state = fixture.store.getState()
      expect(state.heads.some((head) => head.presentationId === fixture.id)).toBe(false)
      expect(
        state.owners.some(
          (owner) => owner.ownerType === 'permanent-delete' && owner.ownerId === fixture.id
        )
      ).toBe(false)
      expect(state.compatibilityOutbox).toEqual([])
    } finally {
      fixture.store.mutate = originalMutate
      await fixture.cleanup()
    }
  })

  it('restores a persisted quarantine root when JSON cleanup fails', async () => {
    const fixture = await createNativeRouteFixture(app)
    const originalMutate = fixture.store.mutate.bind(fixture.store)
    const writeJson = fs.writeJson.bind(fs)
    let mutationCount = 0
    let presentationWriteAttempts = 0
    try {
      fixture.store.mutate = (mutator, options) => {
        mutationCount += 1
        return originalMutate(
          mutator,
          mutationCount === 2 ? { ...(options || {}), faultAfterRoot: true } : options
        )
      }
      vi.spyOn(fs, 'writeJson').mockImplementation(async (file, ...args) => {
        if (String(file).includes('presentations.json') && presentationWriteAttempts++ === 0) {
          throw new Error('injected presentation deletion failure')
        }
        return writeJson(file, ...args)
      })

      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)

      expect(deleted.status).toBe(500)
      vi.restoreAllMocks()
      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(true)
      const state = fixture.store.getState()
      expect(state.heads).toEqual(
        expect.arrayContaining([expect.objectContaining({ presentationId: fixture.id })])
      )
      expect(state.owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'presentation', ownerId: fixture.id }),
        ])
      )
      expect(
        state.owners.some(
          (owner) => owner.ownerType === 'permanent-delete' && owner.ownerId === fixture.id
        )
      ).toBe(false)
      expect(state.compatibilityOutbox).toEqual([])
    } finally {
      vi.restoreAllMocks()
      fixture.store.mutate = originalMutate
      await fixture.cleanup()
    }
  })

  it('keeps a concurrent package successor when permanent delete becomes stale', async () => {
    const packageLifecycle = require('../services/package-lifecycle-integration')
    const originalQuarantine = packageLifecycle.quarantinePackageOwnerWithRetry
    let enteredResolve
    let releaseQuarantine
    const quarantineEntered = new Promise((resolve) => {
      enteredResolve = resolve
    })
    const quarantineGate = new Promise((resolve) => {
      releaseQuarantine = resolve
    })
    let fixture
    let deletion
    try {
      packageLifecycle.quarantinePackageOwnerWithRetry = async (...args) => {
        enteredResolve()
        await quarantineGate
        return originalQuarantine(...args)
      }
      delete require.cache[require.resolve('./presentations')]
      const raceRouter = require('./presentations')
      const raceApp = express()
      raceApp.use(express.json({ limit: '5mb' }))
      raceApp.use('/api/presentations', raceRouter)
      fixture = await createNativeRouteFixture(raceApp)

      deletion = request(raceApp)
        .delete(`/api/presentations/${fixture.id}/permanent`)
        .then((response) => response)
      await quarantineEntered
      const saved = await nativeSave(
        raceApp,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [
            {
              id: 's1',
              elements: [
                {
                  id: 'e1',
                  type: 'text',
                  content: '<p>After</p>',
                },
              ],
            },
          ],
        },
        'permanent-delete-successor'
      )
      releaseQuarantine()
      const deleted = await deletion

      expect(saved).toMatchObject({ status: 200, body: { aggregateGeneration: 2 } })
      expect(deleted).toMatchObject({
        status: 409,
        body: { code: 'STALE_GENERATION', retryable: true },
      })
      const persisted = (await storage.readPresentations()).find((item) => item.id === fixture.id)
      expect(persisted.slides[0].elements[0].content).toBe('<p>After</p>')
      const state = fixture.store.getState()
      expect(state.heads).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ presentationId: fixture.id, generation: 2 }),
        ])
      )
      expect(state.owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'presentation', ownerId: fixture.id }),
        ])
      )
      expect(
        state.owners.some(
          (owner) => owner.ownerType === 'permanent-delete' && owner.ownerId === fixture.id
        )
      ).toBe(false)
    } finally {
      releaseQuarantine()
      if (deletion) await deletion.catch(() => {})
      packageLifecycle.quarantinePackageOwnerWithRetry = originalQuarantine
      delete require.cache[require.resolve('./presentations')]
      if (fixture) await fixture.cleanup()
    }
  })

  it('reconciles permanent-delete package cleanup after JSON deletion succeeds', async () => {
    const fixture = await createNativeRouteFixture(app)
    const originalReleaseOwner = fixture.store.releaseOwner.bind(fixture.store)
    try {
      fixture.store.releaseOwner = async () => {
        throw new Error('injected permanent-delete owner release failure')
      }
      const firstDelete = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(firstDelete).toMatchObject({
        status: 503,
        body: { code: 'PACKAGE_LIFECYCLE_UNAVAILABLE' },
      })
      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(false)
      expect(fixture.store.getState().owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ownerType: 'permanent-delete',
            ownerId: fixture.id,
          }),
        ])
      )

      fixture.store.releaseOwner = originalReleaseOwner
      const retry = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(retry).toMatchObject({ status: 200, body: { success: true } })
      expect(
        fixture.store
          .getState()
          .owners.some(
            (owner) => owner.ownerType === 'permanent-delete' && owner.ownerId === fixture.id
          )
      ).toBe(false)
      expect(fixture.store.getState().compatibilityOutbox).toEqual([])
    } finally {
      fixture.store.releaseOwner = originalReleaseOwner
      await fixture.cleanup()
    }
  })

  it('reconciles history-owner cleanup after permanent JSON deletion succeeds', async () => {
    const fixture = await createNativeRouteFixture(app)
    const head = fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
    const snapshotId = `retained-${Date.now()}`
    const snapshotFile = path.join(storage.HISTORY_DIR, fixture.id, `${snapshotId}.json`)
    const historyOwner = { ownerType: 'history', ownerId: `${fixture.id}:${snapshotId}` }
    const originalReleaseOwner = fixture.store.releaseOwner.bind(fixture.store)
    try {
      await fs.ensureDir(path.dirname(snapshotFile))
      await fs.writeJson(snapshotFile, {
        id: snapshotId,
        name: 'Retained history',
        createdAt: new Date().toISOString(),
        data: { id: fixture.id, title: 'Retained history', slides: [] },
        packageBacked: true,
      })
      await fixture.store.addOwner(head.packageRevisionId, historyOwner)
      fixture.store.releaseOwner = async (owner) => {
        if (owner.ownerType === 'history') {
          throw new Error('injected history owner release failure')
        }
        return originalReleaseOwner(owner)
      }

      const firstDelete = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(firstDelete).toMatchObject({
        status: 503,
        body: { code: 'PACKAGE_LIFECYCLE_UNAVAILABLE' },
      })
      expect((await storage.readPresentations()).some((item) => item.id === fixture.id)).toBe(false)
      expect(await fs.pathExists(snapshotFile)).toBe(true)

      fixture.store.releaseOwner = originalReleaseOwner
      const retry = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(retry).toMatchObject({ status: 200, body: { success: true } })
      expect(await fs.pathExists(snapshotFile)).toBe(false)
      expect(
        fixture.store
          .getState()
          .owners.some(
            (owner) => owner.ownerType === 'history' && owner.ownerId === historyOwner.ownerId
          )
      ).toBe(false)
      expect(fixture.store.getState().compatibilityOutbox).toEqual([])
    } finally {
      fixture.store.releaseOwner = originalReleaseOwner
      await fixture.cleanup()
    }
  })

  it('releases orphaned history owners when snapshot files are missing', async () => {
    const fixture = await createNativeRouteFixture(app)
    const head = fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
    const historyOwner = { ownerType: 'history', ownerId: `${fixture.id}:missing-snapshot` }
    try {
      await fixture.store.addOwner(head.packageRevisionId, historyOwner)
      await fs.remove(path.join(storage.HISTORY_DIR, fixture.id))

      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)

      expect(deleted).toMatchObject({ status: 200, body: { success: true } })
      expect(fixture.store.getState().owners).not.toEqual(
        expect.arrayContaining([expect.objectContaining(historyOwner)])
      )
    } finally {
      await fixture.cleanup()
    }
  })

  it('restores package authority when permanent deletion cannot publish JSON removal', async () => {
    const fixture = await createNativeRouteFixture(app)
    const writeJson = fs.writeJson.bind(fs)
    let presentationWriteAttempts = 0
    try {
      vi.spyOn(fs, 'writeJson').mockImplementation(async (file, ...args) => {
        if (String(file).includes('presentations.json') && presentationWriteAttempts++ === 0) {
          throw new Error('injected presentation deletion failure')
        }
        return writeJson(file, ...args)
      })
      const deleted = await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      expect(deleted).toMatchObject({ status: 500 })
      vi.restoreAllMocks()

      expect(
        (await storage.readPresentations()).some((presentation) => presentation.id === fixture.id)
      ).toBe(true)
      const state = fixture.store.getState()
      expect(state.heads).toEqual(
        expect.arrayContaining([expect.objectContaining({ presentationId: fixture.id })])
      )
      expect(state.owners).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ownerType: 'presentation', ownerId: fixture.id }),
        ])
      )
      expect(
        state.owners.some(
          (owner) => owner.ownerType === 'permanent-delete' && owner.ownerId === fixture.id
        )
      ).toBe(false)
      expect(state.compatibilityOutbox).toEqual([])
    } finally {
      vi.restoreAllMocks()
      await request(app).delete(`/api/presentations/${fixture.id}/permanent`)
      await fixture.cleanup()
    }
  })

  it('rejects duplicate while package projection is pending', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [
            {
              id: 's1',
              notes: '',
              elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }],
            },
          ],
        },
        'duplicate-pending'
      )
      expect(saved.status).toBe(200)
      const duplicate = await request(app).post(`/api/presentations/${fixture.id}/duplicate`)
      expect(duplicate).toMatchObject({
        status: 409,
        body: { code: 'PACKAGE_PENDING_PROJECTION' },
      })
      expect(
        (await storage.readPresentations()).filter((item) => item.title?.includes('(copy)'))
      ).toHaveLength(0)
    } finally {
      await fixture.cleanup()
    }
  })

  it('rejects save-as-template while package projection is pending', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [
            {
              id: 's1',
              notes: '',
              elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }],
            },
          ],
        },
        'template-pending'
      )
      expect(saved.status).toBe(200)
      const response = await request(app)
        .post(`/api/presentations/${fixture.id}/save-as-template`)
        .send({ title: 'Pending template' })
      expect(response).toMatchObject({
        status: 409,
        body: { code: 'PACKAGE_PENDING_PROJECTION' },
      })
      expect(
        (await storage.readTemplates()).some(
          (template) => template.title === 'Pending template (template)'
        )
      ).toBe(false)
    } finally {
      await fixture.cleanup()
    }
  })

  it('rejects a package head without current source authority without changing JSON', async () => {
    const fixture = await createNativeRouteFixture(app, { sourceMap: false })
    try {
      const saved = await nativeSave(app, fixture.id, {
        aggregateGeneration: 1,
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
      })
      expect(saved).toMatchObject({
        status: 422,
        body: { code: 'CURRENT_SOURCE_AUTHORITY_UNAVAILABLE' },
      })
      expect(
        (await storage.readPresentations()).find((item) => item.id === fixture.id).slides[0]
          .elements[0].content
      ).toBe('<p>Before</p>')
      expect(
        fixture.store.getState().heads.find((head) => head.presentationId === fixture.id).generation
      ).toBe(1)
    } finally {
      await fixture.cleanup()
    }
  })

  it('keeps package projection and journal unchanged when a partial update invalidates saved variable references', async () => {
    const fixture = await createNativeRouteFixture(app)
    const interactionVariables = [{ id: 'score', name: 'Score', min: 0, initialValue: 0, max: 10 }]
    try {
      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          interactionVariables,
          slides: [
            {
              id: 's1',
              elements: [
                {
                  id: 'e1',
                  type: 'text',
                  content: '<p>Before</p>',
                  action: { kind: 'score-add', variableId: 'score', amount: 1 },
                },
              ],
            },
          ],
        },
        'interaction-valid'
      )
      expect(saved.status).toBe(200)
      const firstRead = await request(app).get(`/api/presentations/${fixture.id}`)
      expect(firstRead.status).toBe(200)
      expect(firstRead.body.interactionVariables).toEqual(interactionVariables)
      const before = structuredClone(fixture.store.getState())
      const rejected = await nativeSave(
        app,
        fixture.id,
        { aggregateGeneration: 2, interactionVariables: [] },
        'interaction-invalid'
      )
      expect(rejected.status).toBe(400)
      expect(rejected.body.details).toContainEqual(
        expect.objectContaining({ path: 'slides.0.elements.0.action.variableId' })
      )
      expect(fixture.store.getState()).toEqual(before)
      const updated = await nativeSave(
        app,
        fixture.id,
        { aggregateGeneration: 2, title: 'Interaction title' },
        'interaction-title'
      )
      expect(updated.status).toBe(200)
      const loaded = await request(app).get(`/api/presentations/${fixture.id}`)
      expect(loaded.status).toBe(200)
      expect(loaded.body.aggregateGeneration).toBe(3)
      expect(loaded.body.pptxSourceAvailable).toBe(true)
      expect(loaded.body.title).toBe('Interaction title')
      const { executeValidatedEditedExport } = require('../services/validated-edited-export')
      const refused = await executeValidatedEditedExport(
        {
          presentationId: fixture.id,
          expectedGeneration: 3,
          idempotencyKey: 'interaction-native-export',
        },
        { store: fixture.store }
      )
      expect(refused).toMatchObject({
        ok: false,
        status: 422,
        blockReason: 'CANONICAL_TEXT_JOURNAL_INVALID',
      })
      expect(loaded.body.interactionVariables).toEqual(interactionVariables)
      expect(loaded.body.slides[0].elements[0].action.variableId).toBe('score')
    } finally {
      await fixture.cleanup()
    }
  })

  it('blocks every unkeyed package-backed PUT before JSON or head publication', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const content = await unkeyedSave(app, fixture.id, {
        slides: [
          {
            id: 's1',
            elements: [{ id: 'e1', type: 'text', content: '<p><strong>Rich</strong></p>' }],
          },
        ],
      })
      const metadata = await unkeyedSave(app, fixture.id, { title: 'Must not persist' })
      for (const response of [content, metadata]) {
        expect(response).toMatchObject({
          status: 428,
          body: { code: 'PACKAGE_SAVE_ENVELOPE_REQUIRED' },
        })
      }
      const persisted = (await storage.readPresentations()).find((item) => item.id === fixture.id)
      expect(persisted).toMatchObject({ title: 'G2' })
      expect(persisted.slides[0].elements[0].content).toBe('<p>Before</p>')
      expect(
        fixture.store.getState().heads.find((head) => head.presentationId === fixture.id)
      ).toMatchObject({ generation: 1 })
    } finally {
      await fixture.cleanup()
    }
  })

  it('keeps unkeyed PUT compatible for a non-package-backed presentation', async () => {
    const created = await request(app)
      .post('/api/presentations')
      .send({
        title: 'Legacy save',
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Before</p>' }] }],
      })
    const saved = await unkeyedSave(app, created.body.id, { title: 'Legacy saved' })
    expect(saved).toMatchObject({ status: 200, body: { title: 'Legacy saved' } })
    await request(app).delete(`/api/presentations/${created.body.id}/permanent`)
  })

  it('keeps structural package edits readable while denying validated edited PPTX export', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const initial = (await request(app).get(`/api/presentations/${fixture.id}`)).body
      const added = { id: 's2', notes: '', elements: [] }
      const variants = [[...initial.slides, added], [added, ...initial.slides], [added]]
      for (const [index, slides] of variants.entries()) {
        const saved = await nativeSave(
          app,
          fixture.id,
          { aggregateGeneration: index + 1, slides },
          `structural-save-${index}`
        )
        expect(saved.status).toBe(200)
        const opened = await request(app).get(`/api/presentations/${fixture.id}`)
        expect(opened.status, JSON.stringify(opened.body)).toBe(200)
        expect(opened.body.slides).toEqual(slides)
        expect(opened.body.aggregateGeneration).toBe(index + 2)
        const fidelity = await request(app).get(`/api/presentations/${fixture.id}/pptx-fidelity`)
        expect(fidelity).toMatchObject({
          status: 200,
          body: {
            exports: {
              validatedEdited: {
                available: false,
                reasonCode: 'CANONICAL_TEXT_JOURNAL_INVALID',
              },
            },
          },
        })
        const exported = await request(app)
          .post(`/api/presentations/${fixture.id}/pptx-edited`)
          .set('Idempotency-Key', `structural-export-${index}`)
          .set('If-Pptx-Generation', String(index + 2))
        expect(exported).toMatchObject({
          status: 422,
          body: { reasonCode: 'CANONICAL_TEXT_JOURNAL_INVALID' },
        })
      }
    } finally {
      await fixture.cleanup()
    }
  })

  it.each(['existing-slide', 'new-slide'])(
    'persists add/edit/delete of editor-created elements on a package deck: %s',
    async (placement) => {
      const fixture = await createNativeRouteFixture(app)
      try {
        const initial = (await request(app).get(`/api/presentations/${fixture.id}`)).body
        const head = fixture.store
          .getState()
          .heads.find((item) => item.presentationId === fixture.id)
        const original = await fixture.store.readOriginal(head.originalRevisionId)
        const slides = structuredClone(initial.slides)
        const slide =
          placement === 'existing-slide' ? slides[0] : { id: 'editor-slide', elements: [] }
        if (placement === 'new-slide') slides.push(slide)
        const added = {
          id: 'editor-text',
          type: 'text',
          x: 10,
          content: '<p>Created in editor</p>',
        }
        slide.elements.push(added)
        for (const [index, action] of ['add', 'edit', 'delete'].entries()) {
          if (action === 'edit') {
            added.content = '<p>Edited after first save</p>'
            added.x = 40
          }
          if (action === 'delete')
            slide.elements = slide.elements.filter((item) => item.id !== added.id)
          const saved = await nativeSave(
            app,
            fixture.id,
            {
              aggregateGeneration: index + 1,
              slides,
            },
            `editor-lineage-${placement}-${action}`
          )
          expect(saved.status, `${action}: ${JSON.stringify(saved.body)}`).toBe(200)
          const opened = await request(app).get(`/api/presentations/${fixture.id}`)
          expect(opened.status, JSON.stringify(opened.body)).toBe(200)
          expect(opened.body.slides).toMatchObject(slides)
          expect(opened.body.aggregateGeneration).toBe(index + 2)
          expect(await fixture.store.readOriginal(head.originalRevisionId)).toEqual(original)
          if (action !== 'delete' || placement === 'new-slide') {
            const fidelity = await request(app).get(
              `/api/presentations/${fixture.id}/pptx-fidelity`
            )
            expect(fidelity).toMatchObject({
              status: 200,
              body: {
                exports: {
                  validatedEdited: {
                    available: false,
                    reasonCode: 'CANONICAL_TEXT_JOURNAL_INVALID',
                  },
                },
              },
            })
            const exported = await request(app)
              .post(`/api/presentations/${fixture.id}/pptx-edited`)
              .set('Idempotency-Key', `editor-lineage-export-${placement}-${action}`)
              .set('If-Pptx-Generation', String(index + 2))
            expect(exported).toMatchObject({
              status: 422,
              body: { reasonCode: 'CANONICAL_TEXT_JOURNAL_INVALID' },
            })
          }
        }
      } finally {
        await fixture.cleanup()
      }
    }
  )

  it('serves authoritative GET across multiple sequential projection saves on a package deck', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const initialHead = fixture.store
        .getState()
        .heads.find((head) => head.presentationId === fixture.id)
      const original = await fixture.store.readOriginal(initialHead.originalRevisionId)
      for (const [index, content] of ['First', 'Second', 'Third'].entries()) {
        const saved = await nativeSave(
          app,
          fixture.id,
          {
            aggregateGeneration: index + 1,
            slides: [
              {
                id: 's1',
                notes: '',
                elements: [{ id: 'e1', type: 'text', content: `<p>${content}</p>` }],
              },
            ],
          },
          `sequential-projection-${index}`
        )
        expect(saved).toMatchObject({ status: 200, body: { aggregateGeneration: index + 2 } })
        const opened = await request(app).get(`/api/presentations/${fixture.id}`)
        expect(
          opened.status,
          `GET after save generation ${index + 2}: ${JSON.stringify(opened.body)}`
        ).toBe(200)
        expect(opened).toMatchObject({
          status: 200,
          body: {
            aggregateGeneration: index + 2,
            slides: [{ id: 's1', elements: [{ id: 'e1', content: `<p>${content}</p>` }] }],
          },
        })
        expect(
          fixture.store.getState().heads.find((head) => head.presentationId === fixture.id)
        ).toMatchObject({
          packageRevisionId: initialHead.packageRevisionId,
          originalRevisionId: initialHead.originalRevisionId,
        })
        expect(await fixture.store.readOriginal(initialHead.originalRevisionId)).toEqual(original)
      }
    } finally {
      await fixture.cleanup()
    }
  })

  it('records a pending journal without publishing R1 when a normal package-backed save lacks qualified validators', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const initialPresentation = (await storage.readPresentations()).find(
        (item) => item.id === fixture.id
      )
      const initialUpdatedAt = initialPresentation.updatedAt
      const initialHead = fixture.store
        .getState()
        .heads.find((head) => head.presentationId === fixture.id)
      const initialRevision = fixture.store
        .getState()
        .revisions.find((item) => item.id === initialHead.packageRevisionId)
      const initialBytes = await fixture.store.readBlob(initialRevision.blobSha256)
      const initialRevisionCount = fixture.store.getState().revisions.length
      const body = {
        ...initialPresentation,
        aggregateGeneration: 1,
        baseRevisionId: initialHead.packageRevisionId,
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
      }
      const saved = await nativeSave(app, fixture.id, body)
      expect(saved).toMatchObject({
        status: 200,
        body: { aggregateGeneration: 2, saveOutcome: 'committed' },
      })

      const currentHead = fixture.store
        .getState()
        .heads.find((head) => head.presentationId === fixture.id)
      expect(currentHead).toMatchObject({
        generation: 2,
        originalRevisionId: initialHead.originalRevisionId,
        packageRevisionId: initialHead.packageRevisionId,
        journalRevisionId: expect.any(String),
      })
      expect(fixture.store.getState().revisions).toHaveLength(initialRevisionCount)
      expect(await fixture.store.readBlob(initialRevision.blobSha256)).toEqual(initialBytes)
      expect(fixture.store.getState().mutationResults.at(-1)).toMatchObject({
        packageRevisionId: initialHead.packageRevisionId,
        state: 'pending-edited-export',
        journal: {
          matrixAuthoritySubject: expect.objectContaining({ hash: expect.any(String) }),
          reasonCodeSubject: expect.objectContaining({ hash: expect.any(String) }),
        },
      })

      const original = await request(app)
        .get(`/api/presentations/${fixture.id}/pptx-original`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () => cb(null, Buffer.concat(chunks)))
        })
      expect(original.status).toBe(200)
      expect(original.headers['x-pptx-export-mode']).toBe('immutable-package-original')
      expect(original.headers['x-pptx-original-sha256']).toBe(initialRevision.blobSha256)
      expect(Buffer.isBuffer(original.body) && original.body.equals(initialBytes)).toBe(true)

      const stale = await nativeSave(
        app,
        fixture.id,
        { ...body, aggregateGeneration: 1 },
        'stale-generation'
      )
      expect(stale).toMatchObject({
        status: 409,
        body: { code: 'STALE_GENERATION', currentGeneration: 2 },
      })
      const base = await nativeSave(
        app,
        fixture.id,
        {
          ...body,
          aggregateGeneration: 2,
          baseRevisionId: 'r0-stale',
        },
        'stale-base'
      )
      expect(base).toMatchObject({
        status: 409,
        body: {
          code: 'BASE_REVISION_MISMATCH',
          reasonCode: 'BASE_REVISION_MISMATCH',
          reasonCodes: ['BASE_REVISION_MISMATCH'],
          reasonCodeSubject: expect.objectContaining({ schemaVersion: 1, version: '1.0.0' }),
          currentGeneration: 2,
        },
      })
      const persisted = (await storage.readPresentations()).find((item) => item.id === fixture.id)
      expect(persisted.slides[0].elements[0].content).toBe('<p>After</p>')
      expect(Date.parse(persisted.updatedAt)).toBeGreaterThanOrEqual(Date.parse(initialUpdatedAt))
      expect(persisted.updatedAt).not.toBe(initialUpdatedAt)
      expect(persisted.pptxAggregateHead).toMatchObject({
        packageRevisionId: initialHead.packageRevisionId,
        generation: 2,
        pendingJournalHash: expect.any(String),
      })
    } finally {
      await fixture.cleanup()
    }
  })

  it('rejects a save whose loaded head matrix authority is stale without advancing it', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const head = fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
      const rawState = fixture.store.getState()
      const staleHead = rawState.heads.find((item) => item.presentationId === fixture.id)
      staleHead.matrixAuthoritySubjects = {
        ...staleHead.matrixAuthoritySubjects,
        journal: { ...staleHead.matrixAuthoritySubjects.journal, hash: '0'.repeat(64) },
      }
      fixture.store.metadata.state = rawState

      const saved = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: head.generation,
          baseRevisionId: head.packageRevisionId,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        },
        'stale-matrix-authority'
      )

      expect(saved).toMatchObject({ status: 422, body: { code: 'STALE_MATRIX_AUTHORITY' } })
      expect(
        fixture.store.getState().heads.find((item) => item.presentationId === fixture.id)
      ).toMatchObject({ generation: head.generation })
    } finally {
      await fixture.cleanup()
    }
  })

  it('P08-07: recovers a lost native save response without purging receipt authority or adding another outcome', async () => {
    const fixture = await createNativeRouteFixture(app)
    const lostResponseApp = express()
    let dropResponse = true
    lostResponseApp.use(express.json())
    lostResponseApp.use((req, res, next) => {
      if (
        dropResponse &&
        req.method === 'PUT' &&
        req.get('Idempotency-Key') === 'native-lost-response'
      ) {
        res.json = () => {
          dropResponse = false
          res.destroy() // Real transport loss after the route's durable commit/drain.
          return res
        }
      }
      next()
    })
    lostResponseApp.use('/api/presentations', presentationsRouter)
    try {
      const before = fixture.store.getState()
      const head = before.heads.find((item) => item.presentationId === fixture.id)
      const original = await fixture.store.readOriginal(head.originalRevisionId)
      const body = {
        aggregateGeneration: head.generation,
        baseRevisionId: head.packageRevisionId,
        slides: [
          { id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Lost response</p>' }] },
        ],
      }
      await expect(
        nativeSave(lostResponseApp, fixture.id, body, 'native-lost-response').timeout({
          response: 2000,
          deadline: 4000,
        })
      ).rejects.toMatchObject({ code: 'ECONNRESET' })
      expect(dropResponse).toBe(false)
      const committed = fixture.store.getState()
      const outcome = committed.mutationResults.find(
        (item) =>
          item.presentationId === fixture.id && item.idempotencyKey === 'native-lost-response'
      )
      expect(outcome).toMatchObject({
        operation: 'projection-save',
        generation: 2,
        packageRevisionId: head.packageRevisionId,
        requestHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
      })
      expect(committed.owners).toEqual(before.owners)
      expect(committed.jobs).toEqual(before.jobs)
      expect(committed.mutationResults).toHaveLength(before.mutationResults.length + 1)
      const rows = await storage.readPresentations()
      const rootBytes = await fs.readFile(path.join(fixture.rootDir, 'state-root.json'))
      const replay = await nativeSave(app, fixture.id, body, 'native-lost-response')
      expect(replay).toMatchObject({
        status: 200,
        body: { aggregateGeneration: 2, saveOutcome: 'idempotent-replay' },
      })
      expect(fixture.store.getState()).toEqual(committed)
      expect(await storage.readPresentations()).toEqual(rows)
      expect(await fs.readFile(path.join(fixture.rootDir, 'state-root.json'))).toEqual(rootBytes)
      expect(await fixture.store.readOriginal(head.originalRevisionId)).toEqual(original)
      const changed = await nativeSave(
        app,
        fixture.id,
        { ...body, slides: [] },
        'native-lost-response'
      )
      expect(changed).toMatchObject({ status: 409, body: { code: 'IDEMPOTENCY_KEY_CONFLICT' } })
      expect(fixture.store.getState()).toEqual(committed)
      const advanced = await nativeSave(
        app,
        fixture.id,
        {
          ...body,
          aggregateGeneration: 2,
          slides: [
            { id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Successor</p>' }] },
          ],
        },
        'native-successor'
      )
      expect(advanced).toMatchObject({ status: 200, body: { aggregateGeneration: 3 } })
      const successor = fixture.store.getState()
      const stale = await nativeSave(app, fixture.id, body, 'native-lost-response')
      expect(stale).toMatchObject({
        status: 409,
        body: { code: 'STALE_GENERATION', currentGeneration: 3 },
      })
      expect(fixture.store.getState()).toEqual(successor)
    } finally {
      await fixture.cleanup()
    }
  })

  it('replays only the identical idempotency request and never returns stale success', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const body = {
        aggregateGeneration: 1,
        baseRevisionId: fixture.store
          .getState()
          .heads.find((head) => head.presentationId === fixture.id).packageRevisionId,
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
      }
      const first = await nativeSave(app, fixture.id, body, 'replay-key')
      await fixture.store.mutate((next) => {
        const result = next.mutationResults.find(
          (item) => item.idempotencyKey === 'replay-key' && item.state === 'pending-edited-export'
        )
        delete result.operation
        delete result.requestIdentity
      })
      const replay = await nativeSave(app, fixture.id, body, 'replay-key')
      const conflict = await nativeSave(
        app,
        fixture.id,
        {
          ...body,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: 'Changed' }] }],
        },
        'replay-key'
      )
      expect(first.body.aggregateGeneration).toBe(2)
      expect(replay.body).toMatchObject({
        aggregateGeneration: 2,
        saveOutcome: 'idempotent-replay',
      })
      expect(conflict).toMatchObject({ status: 409, body: { code: 'IDEMPOTENCY_KEY_CONFLICT' } })
      expect(
        (await storage.readPresentations()).find((item) => item.id === fixture.id).slides[0]
          .elements[0].content
      ).toBe('<p>After</p>')
      expect(
        fixture.store.getState().heads.find((head) => head.presentationId === fixture.id).generation
      ).toBe(2)
    } finally {
      await fixture.cleanup()
    }
  })

  it('does not replay a normal save after a newer package head exists', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const firstBody = {
        aggregateGeneration: 1,
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>First</p>' }] }],
      }
      const first = await nativeSave(app, fixture.id, firstBody, 'stale-replay-key')
      const second = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 2,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>Second</p>' }] }],
        },
        'newer-save-key'
      )
      const retry = await nativeSave(app, fixture.id, firstBody, 'stale-replay-key')

      expect(first.body.aggregateGeneration).toBe(2)
      expect(second.body.aggregateGeneration).toBe(3)
      expect(retry).toMatchObject({
        status: 409,
        body: { code: 'STALE_GENERATION', currentGeneration: 3 },
      })
    } finally {
      await fixture.cleanup()
    }
  })

  it('maps an inner package head race to a current-generation conflict', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const originalCommit = fixture.store.commitProjectionSave.bind(fixture.store)
      let injected = false
      fixture.store.commitProjectionSave = async (params, options) => {
        if (!injected) {
          injected = true
          await fixture.store.mutate((next) => {
            next.heads.find((head) => head.presentationId === fixture.id).generation += 1
          })
        }
        return originalCommit(params, options)
      }

      const response = await nativeSave(
        app,
        fixture.id,
        {
          aggregateGeneration: 1,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        },
        'inner-race'
      )
      expect(response).toMatchObject({
        status: 409,
        body: { code: 'STALE_GENERATION', currentGeneration: 2 },
      })
    } finally {
      await fixture.cleanup()
    }
  })

  it('dead-letters a package-backed compatibility failure without hiding package authority', async () => {
    const fixture = await createNativeRouteFixture(app)
    try {
      const writeJson = fs.writeJson.bind(fs)
      vi.spyOn(fs, 'writeJson').mockImplementation(async (file, ...args) => {
        if (String(file).includes('presentations.json')) {
          throw new Error('injected compatibility persistence failure')
        }
        return writeJson(file, ...args)
      })
      const body = {
        aggregateGeneration: 1,
        slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
      }
      const committed = await nativeSave(app, fixture.id, body, 'compatibility-recovery')
      expect(committed.status).toBe(200)
      expect(committed.body).toMatchObject({
        id: fixture.id,
        saveOutcome: 'committed',
      })
      expect(
        fixture.store.getState().heads.find((head) => head.presentationId === fixture.id)
      ).toMatchObject({ generation: 2 })
      expect(fixture.store.getState().compatibilityOutbox).toEqual([])
      expect(fixture.store.getState().compatibilityDeadLetter).toEqual([
        expect.objectContaining({
          presentationId: fixture.id,
          write: expect.objectContaining({ generation: 2, operation: 'upsert' }),
        }),
      ])

      await packageRuntime.shutdownPackageStore()
      await packageRuntime.initializePackageStore({ rootDir: fixture.rootDir })

      const recovered = await request(app).get(`/api/presentations/${fixture.id}`)
      expect(recovered.status).toBe(200)
      expect(recovered.body.aggregateGeneration).toBe(2)
      expect(recovered.body.slides[0].elements[0].content).toBe('<p>After</p>')
      expect(packageRuntime.getPackageStore().getState().compatibilityOutbox).toEqual([])
      expect(packageRuntime.getPackageStore().getState().compatibilityDeadLetter).toEqual([
        expect.objectContaining({
          presentationId: fixture.id,
          write: expect.objectContaining({ generation: 2, operation: 'upsert' }),
        }),
      ])
    } finally {
      vi.restoreAllMocks()
      await fixture.cleanup()
    }
  })

  it('preserves durable-root semantics across normal PUT publication faults', async () => {
    for (const [fault, generation] of [
      ['faultAfterPrepare', 1],
      ['faultAfterRoot', 2],
    ]) {
      const fixture = await createNativeRouteFixture(app)
      try {
        const initialPackageRevisionId = fixture.store
          .getState()
          .heads.find((head) => head.presentationId === fixture.id).packageRevisionId
        const originalCommit = fixture.store.commitProjectionSave.bind(fixture.store)
        fixture.store.commitProjectionSave = (params, options) =>
          originalCommit(params, { ...options, [fault]: true })
        const body = {
          aggregateGeneration: 1,
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        }
        const failed = await nativeSave(app, fixture.id, body, `fault-${fault}`)
        fixture.store.commitProjectionSave = originalCommit
        expect(failed.status).toBe(500)
        expect(
          (await storage.readPresentations()).find((item) => item.id === fixture.id).slides[0]
            .elements[0].content
        ).toBe('<p>Before</p>')
        expect(
          fixture.store.getState().heads.find((head) => head.presentationId === fixture.id)
            .generation
        ).toBe(generation)
        expect((await fixture.store.auditPhysicalCollection()).candidates).toHaveLength(0)
        await packageRuntime.shutdownPackageStore()
        const recovered = await packageRuntime.initializePackageStore({ rootDir: fixture.rootDir })
        expect(
          recovered.getState().heads.find((head) => head.presentationId === fixture.id).generation
        ).toBe(generation)
        const retry = await nativeSave(app, fixture.id, body, `fault-${fault}`)
        const state = packageRuntime.getPackageStore().getState()
        const head = state.heads.find((item) => item.presentationId === fixture.id)
        expect(retry.body.aggregateGeneration).toBe(2)
        expect(head).toMatchObject({ generation: 2 })
        expect(head.packageRevisionId).toBe(initialPackageRevisionId)
        expect(head.packageRevisionId).toBe(head.originalRevisionId)
        expect(
          (await storage.readPresentations()).find((item) => item.id === fixture.id).slides[0]
            .elements[0].content
        ).toBe('<p>After</p>')
      } finally {
        await fixture.cleanup()
      }
    }
  })

  it('normalizes built-in templates when creating a presentation from a template id', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({ templateId: 'digi-lecture-overview' })

    expect(createRes.status).toBe(201)
    expect(createRes.body.slides[0].background).toMatchObject({
      type: 'color',
      color: '#0a1628',
    })

    for (const slide of createRes.body.slides) {
      for (const element of slide.elements || []) {
        expect(typeof element.id).toBe('string')
        expect(typeof element.zIndex).toBe('number')
      }
    }

    await request(app).delete(`/api/presentations/${createRes.body.id}/permanent`)
  })
})

describe('Legacy fixture compatibility (I-002)', () => {
  const app = createApp()

  beforeAll(() => {
    storage.initDataFiles()
  })

  it('accepts elements that omit x/y/w/h and persists defaults', async () => {
    const createRes = await request(app)
      .post('/api/presentations')
      .send({
        title: `Legacy fixture test ${Date.now()}`,
        slides: [
          {
            id: 'slide-legacy',
            elements: [
              // Element shape from a pre-geometry-required era.
              { id: 'el-legacy', type: 'text', content: '<p>Legacy</p>' },
            ],
          },
        ],
      })
    expect(createRes.status).toBe(201)

    // GREEN must persist defaults — not just accept the request.
    const id = createRes.body.id
    const fetched = await request(app).get(`/api/presentations/${id}`)
    expect(fetched.status).toBe(200)
    const el = fetched.body.slides[0].elements[0]
    expect(el).toMatchObject({
      type: 'text',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    })

    // PUT path: also surfaced the original bug. Mutate one element + add a fresh
    // legacy element and ensure round-trip still applies defaults.
    const updateRes = await request(app)
      .put(`/api/presentations/${id}`)
      .send({
        title: fetched.body.title,
        slides: [
          {
            id: 'slide-legacy',
            elements: [
              el, // already-defaulted
              { id: 'el-legacy-2', type: 'text', content: '<p>Legacy 2</p>' },
            ],
          },
        ],
      })
    expect(updateRes.status).toBe(200)
    const reFetched = await request(app).get(`/api/presentations/${id}`)
    expect(reFetched.body.slides[0].elements[1]).toMatchObject({
      type: 'text',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    })

    await request(app).delete(`/api/presentations/${id}/permanent`)
  })

  it('accepts the canonical legacy fixture from disk', async () => {
    const fixturePath = path.join(__dirname, '__fixtures__', 'legacy-deck-no-geometry.json')
    const fixture = await fs.readJson(fixturePath)
    const res = await request(app).post('/api/presentations').send(fixture)
    expect(res.status).toBe(201)

    // Persisted record should have geometry on every element.
    const id = res.body.id
    const fetched = await request(app).get(`/api/presentations/${id}`)
    for (const slide of fetched.body.slides) {
      for (const element of slide.elements) {
        expect(element).toMatchObject({
          x: expect.any(Number),
          y: expect.any(Number),
          width: expect.any(Number),
          height: expect.any(Number),
        })
      }
    }

    await request(app).delete(`/api/presentations/${id}/permanent`)
  })

  it('rejects traversal and non-file targets on DELETE /:id/uploads/:filename while deleting regular files', async () => {
    const created = await request(app)
      .post('/api/presentations')
      .send({ title: 'Upload delete guard', slides: [{ id: 's1', elements: [] }] })
    expect(created.status).toBe(201)
    const id = created.body.id
    await fs.ensureDir(storage.UPLOADS_DIR)
    const regularName = `pres-upload-${Date.now()}.txt`
    const regularPath = path.join(storage.UPLOADS_DIR, regularName)
    const subDirName = `pres-dir-${Date.now()}`
    const subDirPath = path.join(storage.UPLOADS_DIR, subDirName)
    const symlinkName = `pres-link-${Date.now()}.txt`
    const symlinkPath = path.join(storage.UPLOADS_DIR, symlinkName)
    await fs.writeFile(regularPath, 'payload')
    await fs.ensureDir(subDirPath)
    await fs.symlink(regularPath, symlinkPath)

    const server = app.listen(0)
    try {
      const { port } = server.address()
      const rawDelete = (encoded) =>
        new Promise((resolve, reject) => {
          const req = http.request(
            {
              host: '127.0.0.1',
              port,
              method: 'DELETE',
              path: `/api/presentations/${id}/uploads/${encoded}`,
            },
            (res) => {
              res.resume()
              res.on('end', () => resolve(res.statusCode))
            }
          )
          req.on('error', reject)
          req.end()
        })
      for (const bad of ['%2e%2e', '%2e', '..%2fsecret', 'bad%20name.png']) {
        expect(await rawDelete(bad)).toBe(400)
      }
      expect(await fs.pathExists(regularPath)).toBe(true)

      const dirRes = await request(app).delete(`/api/presentations/${id}/uploads/${subDirName}`)
      expect(dirRes.status).toBe(400)
      expect(await fs.pathExists(subDirPath)).toBe(true)

      const linkRes = await request(app).delete(`/api/presentations/${id}/uploads/${symlinkName}`)
      expect(linkRes.status).toBe(400)
      expect(await fs.pathExists(symlinkPath)).toBe(true)

      const okRes = await request(app).delete(`/api/presentations/${id}/uploads/${regularName}`)
      expect(okRes.status).toBe(200)
      expect(okRes.body).toEqual({ deleted: true })
      expect(await fs.pathExists(regularPath)).toBe(false)

      const missingRes = await request(app).delete(
        `/api/presentations/${id}/uploads/${regularName}`
      )
      expect(missingRes.status).toBe(200)
      expect(missingRes.body).toEqual({ deleted: true })
    } finally {
      await new Promise((resolve) => server.close(resolve))
      await fs.remove(symlinkPath)
      await fs.remove(subDirPath)
      await fs.remove(regularPath)
      await request(app).delete(`/api/presentations/${id}/permanent`)
    }
  })

  it('localizes GET /:id/present via ?lang= and respects ?keepSourceNotes=true', async () => {
    const { setTranslation } = require('revealjs-shared')
    let payload = {
      title: 'Present Multilingual Deck',
      lang: 'en',
      languages: ['vi'],
      slides: [
        {
          id: 's1',
          notes: 'Source English presenter note',
          elements: [
            {
              id: 'e1',
              type: 'text',
              x: 20,
              y: 20,
              width: 300,
              height: 80,
              content: '<p>English Slide Body</p>',
            },
          ],
        },
      ],
    }
    payload = setTranslation(
      payload,
      'vi',
      { scope: 'slide', slideId: 's1', path: ['notes'] },
      'Ghi chu tieng Viet'
    )
    payload = setTranslation(
      payload,
      'vi',
      { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
      '<p>Noi dung tieng Viet</p>'
    )
    const createRes = await request(app).post('/api/presentations').send(payload)
    expect(createRes.status).toBe(201)
    const id = createRes.body.id

    try {
      const translatedRes = await request(app).get(`/api/presentations/${id}/present?lang=vi`)
      expect(translatedRes.status).toBe(200)
      expect(translatedRes.text).toContain('lang="vi"')
      expect(translatedRes.text).toContain('Noi dung tieng Viet')
      expect(translatedRes.text).toContain('<aside class="notes">Ghi chu tieng Viet</aside>')

      const keepNotesRes = await request(app).get(
        `/api/presentations/${id}/present?lang=vi&keepSourceNotes=true`
      )
      expect(keepNotesRes.status).toBe(200)
      expect(keepNotesRes.text).toContain('lang="vi"')
      expect(keepNotesRes.text).toContain('Noi dung tieng Viet')
      expect(keepNotesRes.text).toContain(
        '<aside class="notes">Source English presenter note</aside>'
      )
      expect(keepNotesRes.text).not.toContain('Ghi chu tieng Viet')

      const defaultRes = await request(app).get(`/api/presentations/${id}/present`)
      expect(defaultRes.status).toBe(200)
      expect(defaultRes.text).toContain('lang="en"')
      expect(defaultRes.text).toContain('English Slide Body')
    } finally {
      await request(app).delete(`/api/presentations/${id}/permanent`)
    }
  })

  it('clamps unconfigured ?lang= on GET /:id/present when deck.lang is omitted', async () => {
    const { setTranslation } = require('revealjs-shared')
    let payload = {
      title: 'Present No Base Lang',
      languages: ['vi'],
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: 'e1',
              type: 'text',
              x: 20,
              y: 20,
              width: 300,
              height: 80,
              content: '<p>Default English Text</p>',
            },
          ],
        },
      ],
    }
    payload = setTranslation(
      payload,
      'vi',
      { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
      '<p>Van ban tieng Viet</p>'
    )
    const createRes = await request(app).post('/api/presentations').send(payload)
    expect(createRes.status).toBe(201)
    const id = createRes.body.id

    try {
      const badRes = await request(app).get(`/api/presentations/${id}/present?lang=xx-abc`)
      expect(badRes.status).toBe(200)
      expect(badRes.text).toContain('lang="en"')
      expect(badRes.text).not.toContain('xx-abc')
      expect(badRes.text).toContain('Default English Text')

      const rtlRes = await request(app).get(`/api/presentations/${id}/present?lang=ar`)
      expect(rtlRes.status).toBe(200)
      expect(rtlRes.text).toContain('lang="en"')
      expect(rtlRes.text).not.toContain('direction: rtl; text-align: right;')

      const viRes = await request(app).get(`/api/presentations/${id}/present?lang=VI`)
      expect(viRes.status).toBe(200)
      expect(viRes.text).toContain('lang="vi"')
      expect(viRes.text).toContain('Van ban tieng Viet')
    } finally {
      await request(app).delete(`/api/presentations/${id}/permanent`)
    }
  })
})
