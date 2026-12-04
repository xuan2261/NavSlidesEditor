import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import copyVendor from './copy-vendor.js'
import publication from './vendor-publication.js'

const { downloadRemote, publishVendorAssets } = publication
const { remoteItems } = copyVendor

const roots = []

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'navslides-vendor-'))
  roots.push(root)
  fs.mkdirSync(path.join(root, 'server', 'vendor'), { recursive: true })
  return root
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex')
}

function okResponse(content) {
  const buf = Buffer.from(content)
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { force: true, recursive: true })
})

describe('vendor publication', () => {
  it('preserves the live tree when a required source is missing', async () => {
    const root = makeRoot()
    const vendorDir = path.join(root, 'server', 'vendor')
    const sourceDir = path.join(root, 'source')
    fs.mkdirSync(sourceDir)
    fs.writeFileSync(path.join(sourceDir, 'asset.js'), 'new asset')
    fs.writeFileSync(path.join(vendorDir, 'old.txt'), 'old asset')

    await expect(
      publishVendorAssets({
        rootDir: root,
        localItems: [
          { source: sourceDir, destination: 'present' },
          { source: null, sourceLabel: 'missing/dist', destination: 'missing' },
        ],
        remoteItems: [],
        logger: { log() {}, warn() {}, error() {} },
      })
    ).rejects.toThrow('Required vendor source not found: missing/dist')

    expect(fs.readFileSync(path.join(vendorDir, 'old.txt'), 'utf8')).toBe('old asset')
    expect(fs.existsSync(path.join(vendorDir, 'present'))).toBe(false)
    expect(
      fs.readdirSync(path.dirname(vendorDir)).filter((name) => name.includes('vendor-'))
    ).toEqual([])
  })

  it('preserves the live tree when a required staged asset is absent', async () => {
    const root = makeRoot()
    const vendorDir = path.join(root, 'server', 'vendor')
    const sourceDir = path.join(root, 'source')
    fs.mkdirSync(sourceDir)
    fs.writeFileSync(path.join(sourceDir, 'asset.js'), 'new asset')
    fs.writeFileSync(path.join(vendorDir, 'old.txt'), 'old asset')

    await expect(
      publishVendorAssets({
        rootDir: root,
        localItems: [{ source: sourceDir, destination: 'present' }],
        remoteItems: [],
        requiredPaths: ['present/missing.js'],
        logger: { log() {}, warn() {}, error() {} },
      })
    ).rejects.toThrow('Required staged vendor asset missing: present/missing.js')

    expect(fs.readFileSync(path.join(vendorDir, 'old.txt'), 'utf8')).toBe('old asset')
  })

  it('publishes a complete hashed manifest atomically', async () => {
    const root = makeRoot()
    const vendorDir = path.join(root, 'server', 'vendor')
    const sourceDir = path.join(root, 'source')
    fs.mkdirSync(sourceDir)
    fs.writeFileSync(path.join(sourceDir, 'asset.js'), 'new asset')
    fs.writeFileSync(path.join(vendorDir, 'old.txt'), 'old asset')

    const manifest = await publishVendorAssets({
      rootDir: root,
      localItems: [{ source: sourceDir, destination: 'present' }],
      remoteItems: [],
      metadata: { runtimes: { revealJs: '6.0.1' } },
      logger: { log() {}, warn() {}, error() {} },
    })

    expect(fs.existsSync(path.join(vendorDir, 'old.txt'))).toBe(false)
    expect(fs.readFileSync(path.join(vendorDir, 'present', 'asset.js'), 'utf8')).toBe('new asset')
    expect(manifest.files).toEqual([
      expect.objectContaining({ path: 'present/asset.js', bytes: 9, sha256: expect.any(String) }),
    ])
    expect(manifest.runtimes).toEqual({ revealJs: '6.0.1' })
    expect(
      JSON.parse(fs.readFileSync(path.join(vendorDir, 'vendor-manifest.json'), 'utf8'))
    ).toEqual(manifest)
    expect(
      fs.readdirSync(path.dirname(vendorDir)).filter((name) => name.includes('vendor-'))
    ).toEqual([])
  })

  it('recovers from transient download failures via bounded retries and passes a timeout signal', async () => {
    const root = makeRoot()
    const destination = path.join(root, 'staged', 'plugin.js')
    const payload = 'verified plugin payload'
    let attempts = 0
    const signals = []

    const fetchImpl = async (_url, init) => {
      attempts += 1
      signals.push(init?.signal)
      if (attempts === 1) return { ok: false, status: 503 }
      if (attempts === 2) throw new Error('ECONNRESET')
      return okResponse(payload)
    }

    const result = await downloadRemote(
      fetchImpl,
      { url: 'https://cdn.example.test/plugin.js', sha256: sha256(payload) },
      destination,
      { retryDelayMs: 0, timeoutMs: 5000 }
    )

    expect(attempts).toBe(3)
    expect(result).toMatchObject({ url: 'https://cdn.example.test/plugin.js', attempts: 3 })
    expect(signals.every((signal) => signal instanceof AbortSignal)).toBe(true)
    expect(fs.readFileSync(destination, 'utf8')).toBe(payload)
  })

  it('recovers via fallback URL when the primary URL fails or returns tampered bytes', async () => {
    const root = makeRoot()
    const destination = path.join(root, 'staged', 'mermaid.min.js')
    const validPayload = 'valid mermaid bundle'
    const calls = []

    const fetchImpl = async (url) => {
      calls.push(url)
      if (url.includes('cdn.jsdelivr.net')) return okResponse('tampered bytes')
      return okResponse(validPayload)
    }

    const result = await downloadRemote(
      fetchImpl,
      {
        url: 'https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.min.js',
        fallbackUrls: ['https://unpkg.com/mermaid@11.12.2/dist/mermaid.min.js'],
        sha256: sha256(validPayload),
      },
      destination,
      { retryDelayMs: 0 }
    )

    expect(calls).toEqual([
      'https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.min.js',
      'https://unpkg.com/mermaid@11.12.2/dist/mermaid.min.js',
    ])
    expect(result.url).toBe('https://unpkg.com/mermaid@11.12.2/dist/mermaid.min.js')
    expect(fs.readFileSync(destination, 'utf8')).toBe(validPayload)
  })

  it('fails closed on SHA-256 mismatch without writing destination or replacing live vendor tree', async () => {
    const root = makeRoot()
    const vendorDir = path.join(root, 'server', 'vendor')
    fs.writeFileSync(path.join(vendorDir, 'old.txt'), 'live asset')
    const expected = sha256('expected content')
    const tampered = 'corrupted content'
    const actual = sha256(tampered)

    await expect(
      publishVendorAssets({
        rootDir: root,
        localItems: [],
        remoteItems: [
          {
            url: 'https://cdn.jsdelivr.net/npm/pkg/file.js',
            fallbackUrls: ['https://unpkg.com/pkg/file.js'],
            destination: 'pkg/file.js',
            sha256: expected,
          },
        ],
        fetchImpl: async () => okResponse(tampered),
        downloadOptions: { retryDelayMs: 0 },
        logger: { log() {}, warn() {}, error() {} },
      })
    ).rejects.toThrow(
      `Integrity mismatch for https://cdn.jsdelivr.net/npm/pkg/file.js: expected ${expected}, got ${actual}`
    )

    expect(fs.readFileSync(path.join(vendorDir, 'old.txt'), 'utf8')).toBe('live asset')
    expect(fs.existsSync(path.join(vendorDir, 'pkg', 'file.js'))).toBe(false)
  })

  it('pins SHA-256 digests and unpkg fallbacks for all 23 remote vendor assets', () => {
    expect(remoteItems).toHaveLength(23)
    for (const item of remoteItems) {
      expect(item.url).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\//)
      expect(item.fallbackUrls).toEqual([
        item.url.replace('https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/'),
      ])
      expect(item.sha256).toMatch(/^[a-f0-9]{64}$/)
    }
  })
})
