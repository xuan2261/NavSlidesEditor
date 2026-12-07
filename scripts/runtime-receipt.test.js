import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import receiptModule from './runtime-receipt.js'
import deriveModule from './derive-server-lock.js'

const { collectArtifacts, createRuntimeReceipt, parseArguments } = receiptModule
const { deriveIsolatedLock, hashCanonicalLock } = deriveModule

const roots = []

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { force: true, recursive: true })
})

function setupReceiptRoot({ includePlaywright = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'navslides-receipt-'))
  roots.push(root)
  fs.mkdirSync(path.join(root, 'server', 'node_modules', 'express'), { recursive: true })
  fs.mkdirSync(path.join(root, 'server', 'vendor'), { recursive: true })
  const serverDeps = includePlaywright
    ? { express: '4.22.2', playwright: '1.63.0' }
    : { express: '4.22.2' }
  const rootPackage = { name: 'navslides-editor', version: '1.17.0', overrides: {} }
  const serverPackage = {
    name: 'revealjs-editor-server',
    version: '1.17.0',
    dependencies: serverDeps,
  }
  const rootLock = {
    name: 'navslides-editor',
    version: '1.17.0',
    lockfileVersion: 3,
    packages: {
      '': { name: 'navslides-editor', version: '1.17.0' },
      server: { version: '1.17.0', dependencies: serverDeps },
      'node_modules/express': {
        version: '4.22.2',
        resolved: 'https://registry.npmjs.org/express/-/express-4.22.2.tgz',
        integrity: 'sha512-express',
      },
      ...(includePlaywright
        ? {
            'node_modules/playwright': {
              version: '1.63.0',
              resolved: 'https://registry.npmjs.org/playwright/-/playwright-1.63.0.tgz',
              integrity: 'sha512-pw',
              dev: true,
            },
          }
        : {}),
    },
  }
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(rootPackage))
  fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify(rootLock))
  fs.writeFileSync(path.join(root, 'server', 'package.json'), JSON.stringify(serverPackage))
  fs.writeFileSync(
    path.join(root, 'server', 'node_modules', 'express', 'package.json'),
    '{"name":"express","version":"4.22.2"}'
  )
  fs.writeFileSync(
    path.join(root, 'server', 'vendor', 'vendor-manifest.json'),
    '{"runtimes":{"revealJs":"6.0.1"},"files":[]}'
  )
  fs.writeFileSync(path.join(root, 'artifact.bin'), 'artifact')
  return { root, rootPackage, rootLock, serverPackage }
}

describe('runtime receipt', () => {
  it('records derived server lock, tree, vendor and artifact hashes without electron/server-package-lock.json', () => {
    const { root, rootPackage, rootLock, serverPackage } = setupReceiptRoot({
      includePlaywright: true,
    })
    const expectedDerived = deriveIsolatedLock({
      rootPackage,
      rootLock,
      serverPackage,
      profile: 'desktop',
    }).lock

    const receipt = createRuntimeReceipt({
      rootDir: root,
      versions: { node: '22.22.0' },
      baseImage: 'node@sha256:test',
      artifacts: ['artifact.bin'],
      environment: { node: 'v22.22.0', npm: '10.2.4', os: 'win32', arch: 'x64' },
    })

    expect(receipt.schemaVersion).toBe(1)
    expect(receipt.environment).toEqual({
      node: 'v22.22.0',
      npm: '10.2.4',
      os: 'win32',
      arch: 'x64',
    })
    expect(receipt.baseImage).toBe('node@sha256:test')
    expect(receipt.runtimes).toEqual({ revealJs: '6.0.1' })
    expect(receipt.hashes.rootLock).toMatch(/^[a-f0-9]{64}$/)
    expect(receipt.hashes.derivedServerLock).toBe(hashCanonicalLock(expectedDerived))
    expect(receipt.hashes.electronServerLock).toBeUndefined()
    expect(receipt.hashes.productionTree).toMatch(/^[a-f0-9]{64}$/)
    expect(receipt.hashes.vendorManifest).toMatch(/^[a-f0-9]{64}$/)
    expect(receipt.artifacts).toEqual([
      { path: 'artifact.bin', bytes: 8, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) },
    ])
  })

  it('parses optional --profile flag and checks docker playwright when requested', () => {
    expect(parseArguments(['--profile', 'docker'])).toEqual({
      artifactsDir: 'dist-electron',
      output: 'dist-electron/runtime-receipt.json',
      profile: 'docker',
    })
    expect(() => parseArguments(['--profile', 'bogus'])).toThrow(
      /Unknown server dependency profile/
    )

    const { root } = setupReceiptRoot({ includePlaywright: true })
    expect(() =>
      createRuntimeReceipt({
        rootDir: root,
        versions: { node: '22.22.0' },
        baseImage: 'node@sha256:test',
        artifacts: [],
        environment: { node: 'v22.22.0', npm: '10.2.4', os: 'linux', arch: 'x64' },
        profile: 'docker',
      })
    ).toThrow('Installed Electron dependency missing: node_modules/playwright')
  })

  it('excludes stale and builder-debug artifacts from release receipts', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'navslides-artifacts-'))
    roots.push(root)
    const output = path.join(root, 'dist-electron')
    fs.mkdirSync(output)
    for (const name of [
      'NavSlides Editor 1.15.7.exe',
      'NavSlides Editor 1.14.2.exe',
      'latest.yml',
      'builder-debug.yml',
    ]) {
      fs.writeFileSync(path.join(output, name), name)
    }

    expect(collectArtifacts(root, 'dist-electron', '1.15.7')).toEqual([
      'dist-electron/NavSlides Editor 1.15.7.exe',
      'dist-electron/latest.yml',
    ])
  })
})
