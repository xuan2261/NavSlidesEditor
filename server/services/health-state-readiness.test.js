// @vitest-environment node
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const serverCachePrefix = fileURLToPath(new URL('../', import.meta.url))

let root
let savedEnv
let storage
let ownership
let packageRuntime
let readiness

function resetServerModules() {
  vi.resetModules()
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(serverCachePrefix)) delete require.cache[key]
  }
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'nav-health-readiness-'))
  savedEnv = Object.fromEntries(
    ['SLIDES_DATA_DIR', 'SLIDES_UPLOADS_DIR', 'NODE_ENV'].map((key) => [key, process.env[key]])
  )
  process.env.SLIDES_DATA_DIR = path.join(root, 'data')
  process.env.SLIDES_UPLOADS_DIR = path.join(root, 'uploads')
  process.env.NODE_ENV = 'test'
  resetServerModules()
  storage = require('./storage')
  storage.initDataFiles()
  ownership = require('./media-placement-ownership')
  packageRuntime = require('./pptx-import/package-store-runtime')
  readiness = require('./health-state-readiness')
})

afterEach(async () => {
  try {
    await packageRuntime?.shutdownPackageStore().catch(() => {})
  } finally {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    resetServerModules()
    await fs.remove(root)
  }
})

describe('startup readiness recovery for PPTX media and outbox abort safety', () => {
  it('rolls back orphaned pre-publish pptx-import pending media and returns ready', async () => {
    const store = await packageRuntime.initializePackageStore({ rootDir: storage.DATA_DIR })
    const committed = await ownership.placeMedia({
      ownerId: 'winner-1',
      bytes: Buffer.from('winner-bytes'),
      originalName: 'winner.png',
      mimeType: 'image/png',
      sourceKey: 'winner',
    })
    await ownership.commitOwner('winner-1', 'winner-1')
    const orphaned = await ownership.placeMedia({
      ownerId: 'crashed-job-1',
      scope: 'pptx-import',
      bytes: Buffer.from('orphaned-pptx-media'),
      originalName: 'orphan.png',
      mimeType: 'image/png',
      sourceKey: 'ppt/media/image1.png',
    })

    const reason = await readiness.recoverStartupState(store)
    expect(reason).toBeNull()
    expect(await fs.pathExists(path.join(storage.UPLOADS_DIR, orphaned.filename))).toBe(false)
    expect(await fs.pathExists(path.join(storage.UPLOADS_DIR, committed.filename))).toBe(true)
    const hashes = await fs.readJson(storage.UPLOAD_HASHES_FILE)
    expect(Object.values(hashes.global || {}).some((r) => r.state === 'pending')).toBe(false)
  })

  it('keeps DURABLE_RECOVERY_REQUIRED when a pending pptx-import job record exists in PackageStore', async () => {
    const store = await packageRuntime.initializePackageStore({ rootDir: storage.DATA_DIR })
    const jobId = 'reconcile-job-1'
    await store.mutate((next) => {
      next.jobs.push({
        schemaVersion: 1,
        id: jobId,
        kind: 'import',
        status: 'completed',
        reconcileRequired: true,
        transactionState: 'reconcile-required',
        capabilityHash: crypto.createHash('sha256').update('cap').digest('hex'),
      })
    })
    const staged = await ownership.placeMedia({
      ownerId: jobId,
      scope: 'pptx-import',
      bytes: Buffer.from('protected-pending-media'),
      originalName: 'protected.png',
      mimeType: 'image/png',
      sourceKey: 'ppt/media/image1.png',
    })

    const reason = await readiness.recoverStartupState(store)
    expect(reason).toBe('DURABLE_RECOVERY_REQUIRED')
    expect(await fs.pathExists(path.join(storage.UPLOADS_DIR, staged.filename))).toBe(true)
  })

  it('does not dead-letter valid outbox writes when aborted during multi-write fallback', async () => {
    const store = await packageRuntime.initializePackageStore({ rootDir: storage.DATA_DIR })
    const makeHead = (presentationId) => ({
      schemaVersion: 2,
      presentationId,
      packageRevisionId: `r0-${presentationId}`,
      originalRevisionId: `r0-${presentationId}`,
      generation: 1,
      projectionRevisionId: 'a'.repeat(64),
      sourceMapRevisionId: 'b'.repeat(64),
      journalRevisionId: 'c'.repeat(64),
      fencingEpoch: 1,
      matrixAuthorityEpoch: 1,
      matrixAuthoritySubjects:
        require('./pptx-import/canonical-feature-matrix').createMatrixAuthoritySubjects(),
    })
    const h1 = makeHead('deck-1')
    const h2 = makeHead('deck-2')
    await store.mutate((next) => {
      next.heads.push(h1, h2)
      next.compatibilityOutbox.push(
        {
          schemaVersion: 1,
          id: 'outbox-1',
          presentationId: 'deck-1',
          generation: 1,
          operation: 'upsert',
          presentation: { id: 'deck-1', title: 'One', slides: [], pptxAggregateHead: h1 },
        },
        {
          schemaVersion: 1,
          id: 'outbox-2',
          presentationId: 'deck-2',
          generation: 1,
          operation: 'upsert',
          presentation: { id: 'deck-2', title: 'Two', slides: [], pptxAggregateHead: h2 },
        }
      )
    })

    const controller = new AbortController()
    const compatView = require('./pptx-import/compatibility-view')
    const runtimePath = require.resolve('./pptx-import/package-store-runtime')
    let calls = 0
    const spy = vi.spyOn(compatView, 'applyCompatibilityWrites').mockImplementation(() => {
      calls += 1
      if (calls === 1) throw new Error('batch apply boom')
      controller.abort(new Error('shutdown during fallback'))
      throw new Error('aborted during fallback')
    })
    await packageRuntime.shutdownPackageStore()
    delete require.cache[runtimePath]
    const freshRuntime = require('./pptx-import/package-store-runtime')
    const freshStore = await freshRuntime.initializePackageStore({ rootDir: storage.DATA_DIR })
    try {
      await expect(
        freshRuntime.drainPackageCompatibilityOutbox({ signal: controller.signal })
      ).rejects.toThrow(/aborted during fallback/i)
    } finally {
      spy.mockRestore()
      const state = freshStore.getState()
      expect(state.compatibilityDeadLetter).toEqual([])
      expect(state.compatibilityOutbox.map((w) => w.id)).toEqual(['outbox-1', 'outbox-2'])
      await freshRuntime.shutdownPackageStore()
    }
  })
})
