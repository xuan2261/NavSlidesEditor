const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { WriterLock } = require('./writer-lock')

const roots = []

async function createRoot() {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'navslides-writer-lock-'))
  roots.push(rootDir)
  return rootDir
}

/** A PID that is guaranteed not to be running, without guessing at a free one. */
async function deadPid() {
  const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' })
  await new Promise((resolve) => child.on('exit', resolve))
  return child.pid
}

async function writeLock(rootDir, record) {
  await fs.writeFile(path.join(rootDir, 'writer.lock'), JSON.stringify(record))
}

function heldRecord(overrides = {}) {
  return {
    schemaVersion: 1,
    nonce: 'held-nonce',
    host: os.hostname(),
    pid: process.pid,
    acquiredAt: new Date().toISOString(),
    epoch: 7,
    ...overrides,
  }
}

afterAll(async () => {
  await Promise.all(roots.map((dir) => fs.rm(dir, { recursive: true, force: true })))
})

describe('writer lock reclaim', () => {
  it('reclaims a lock whose owner died without releasing it', async () => {
    const rootDir = await createRoot()
    await writeLock(rootDir, heldRecord({ pid: await deadPid() }))

    const lock = new WriterLock(rootDir)
    const record = await lock.acquire()

    expect(record.pid).toBe(process.pid)
    expect(lock.reclaimedFrom).not.toBeNull()
    await expect(lock.assertOwned()).resolves.toBeUndefined()
  })

  it('advances the fencing epoch past the abandoned owner', async () => {
    const rootDir = await createRoot()
    await fs.writeFile(
      path.join(rootDir, 'fencing-epoch.json'),
      JSON.stringify({ schemaVersion: 1, epoch: 7 })
    )
    await writeLock(rootDir, heldRecord({ pid: await deadPid() }))

    const record = await new WriterLock(rootDir).acquire()

    expect(record.epoch).toBe(8)
    const persisted = JSON.parse(
      await fs.readFile(path.join(rootDir, 'fencing-epoch.json'), 'utf8')
    )
    expect(persisted.epoch).toBe(8)
  })

  it('reclaims a lock from an earlier process incarnation that reused this PID', async () => {
    const rootDir = await createRoot()
    const firstModulePath = require.resolve('./writer-lock')
    const first = new WriterLock(rootDir)
    const firstRecord = await first.acquire()

    delete require.cache[firstModulePath]
    const { WriterLock: RestartedWriterLock } = require('./writer-lock')
    const restarted = new RestartedWriterLock(rootDir)
    const restartedRecord = await restarted.acquire()

    expect(restartedRecord.pid).toBe(process.pid)
    expect(restartedRecord.processInstanceId).not.toBe(firstRecord.processInstanceId)
    expect(restarted.reclaimedFrom).toMatchObject({
      pid: process.pid,
      processInstanceId: firstRecord.processInstanceId,
    })
    await restarted.release()
  })

  it('refuses a lock whose owner is still running', async () => {
    const rootDir = await createRoot()
    await writeLock(rootDir, heldRecord())

    await expect(new WriterLock(rootDir).acquire()).rejects.toThrow(/writer lock is held/)
  })

  // Container restarts reset the PID namespace: a stale record can name a PID
  // that an unrelated fresh process now occupies. That process started after
  // the lock was written, so the original owner is provably gone.
  it.runIf(process.platform === 'linux')(
    'reclaims a lock when the recorded PID was reused by a newer process',
    async () => {
      const rootDir = await createRoot()
      const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 500)'], {
        stdio: 'ignore',
      })
      try {
        await new Promise((resolve) => setTimeout(resolve, 100))
        await writeLock(
          rootDir,
          heldRecord({ pid: child.pid, acquiredAt: new Date(Date.now() - 60_000).toISOString() })
        )

        const lock = new WriterLock(rootDir)
        const record = await lock.acquire()

        expect(record.pid).toBe(process.pid)
        expect(lock.reclaimedFrom).not.toBeNull()
        await lock.release()
      } finally {
        child.kill()
      }
    }
  )

  it('refuses a lock taken by another host, whose owner cannot be probed', async () => {
    const rootDir = await createRoot()
    await writeLock(
      rootDir,
      heldRecord({ host: `${os.hostname()}-elsewhere`, pid: await deadPid() })
    )

    await expect(new WriterLock(rootDir).acquire()).rejects.toThrow(/writer lock is held/)
  })

  it('refuses a lock whose record cannot be read, proving nothing', async () => {
    const rootDir = await createRoot()
    await fs.writeFile(path.join(rootDir, 'writer.lock'), 'not json')

    await expect(new WriterLock(rootDir).acquire()).rejects.toThrow(/writer lock is held/)
  })

  it('leaves an uncontested acquire unmarked as a reclaim', async () => {
    const lock = new WriterLock(await createRoot())
    await lock.acquire()

    expect(lock.reclaimedFrom).toBeNull()
    await lock.release()
  })

  it('cleans up writer.lock if persisting fencing-epoch.json fails so retry does not self-deadlock', async () => {
    const rootDir = await createRoot()
    const lock = new WriterLock(rootDir)
    const renameSpy = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('ENOSPC'))

    await expect(lock.acquire()).rejects.toThrow('ENOSPC')
    renameSpy.mockRestore()

    await expect(fs.stat(path.join(rootDir, 'writer.lock'))).rejects.toMatchObject({
      code: 'ENOENT',
    })
    expect(lock.nonce).toBeNull()

    const retryLock = new WriterLock(rootDir)
    const record = await retryLock.acquire()
    expect(record.epoch).toBe(1)
    await retryLock.release()
  })

  it('advances epoch past abandoned writer.lock epoch even when fencing-epoch.json lags behind (mid-acquire crash)', async () => {
    const rootDir = await createRoot()
    await fs.writeFile(
      path.join(rootDir, 'fencing-epoch.json'),
      JSON.stringify({ schemaVersion: 1, epoch: 7 })
    )
    // Simulates a writer that created writer.lock with epoch 9 and crashed before replacing fencing-epoch.json.
    await writeLock(rootDir, heldRecord({ pid: await deadPid(), epoch: 9 }))

    const lock = new WriterLock(rootDir)
    const record = await lock.acquire()

    expect(record.epoch).toBe(10)
    const persisted = JSON.parse(
      await fs.readFile(path.join(rootDir, 'fencing-epoch.json'), 'utf8')
    )
    expect(persisted.epoch).toBe(10)
    await lock.release()
  })

  it('aborts reclaim without unlinking if writer.lock is replaced by another owner before unlink (TOCTOU)', async () => {
    const rootDir = await createRoot()
    const lockPath = path.join(rootDir, 'writer.lock')
    const stale = heldRecord({ pid: await deadPid(), nonce: 'stale-nonce', epoch: 4 })
    await writeLock(rootDir, stale)

    const replacement = heldRecord({ pid: process.pid, nonce: 'fresh-live-nonce', epoch: 5 })
    const origStat = fs.stat
    let statCalls = 0
    const statSpy = vi.spyOn(fs, 'stat').mockImplementation(async (target, ...args) => {
      if (target === lockPath) {
        statCalls += 1
        if (statCalls === 2) {
          // Simulate another live process atomically replacing writer.lock with a new inode right before unlink.
          const tmpPath = `${lockPath}.race.tmp`
          await fs.writeFile(tmpPath, JSON.stringify(replacement))
          await fs.rename(tmpPath, lockPath)
        }
      }
      return origStat.call(fs, target, ...args)
    })

    try {
      const lock = new WriterLock(rootDir)
      const reclaimed = await lock.reclaimAbandoned()
      expect(reclaimed).toBeNull()
      const surviving = JSON.parse(await fs.readFile(lockPath, 'utf8'))
      expect(surviving.nonce).toBe('fresh-live-nonce')
    } finally {
      statSpy.mockRestore()
    }
  })
})
