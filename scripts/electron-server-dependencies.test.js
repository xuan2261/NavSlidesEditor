import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import dependencyModule from './electron-server-dependencies.js'
import deriveModule from './derive-server-lock.js'

const { SERVER_PROFILES, canonicalDependencyTree, createIsolatedManifest, validateIsolatedLock } =
  dependencyModule
const { deriveIsolatedLock, hashCanonicalLock } = deriveModule

function pkgMeta(version, extra = {}) {
  return {
    version,
    resolved: `https://registry.npmjs.org/pkg/-/${version}.tgz`,
    integrity: `sha512-${version}`,
    ...extra,
  }
}

function semverAtLeast(version, minMajor, minMinor, minPatch) {
  const [major, minor, patch] = String(version)
    .split('.')
    .map((part) => Number.parseInt(part, 10))
  if (major !== minMajor) return major > minMajor
  if (minor !== minMinor) return minor > minMinor
  return patch >= minPatch
}

describe('Electron server dependency preparation', () => {
  const serverPackage = {
    name: 'server',
    version: '1.2.3',
    dependencies: { express: '4.22.2', playwright: '1.63.0', 'revealjs-shared': '*' },
    overrides: { 'image-size': '$image-size' },
  }

  it('derives profile-scoped isolated manifests and inherits root overrides', () => {
    expect(Object.keys(SERVER_PROFILES).sort()).toEqual(['desktop', 'docker'])
    expect(
      createIsolatedManifest({
        ...serverPackage,
        dependencies: { express: '4.22.2', 'revealjs-shared': '*' },
      })
    ).toEqual({
      name: 'electron-server-deps',
      version: '1.2.3',
      private: true,
      dependencies: { express: '4.22.2' },
      overrides: { 'image-size': '$image-size' },
    })
    const rootPackage = { overrides: { qs: '^6.17.1', 'image-size': '$image-size' } }
    expect(
      createIsolatedManifest(serverPackage, { rootPackage, profile: 'desktop' }).dependencies
    ).toEqual({
      express: '4.22.2',
    })
    expect(
      createIsolatedManifest(serverPackage, { rootPackage, profile: 'docker' }).dependencies
    ).toEqual({
      express: '4.22.2',
      playwright: '1.63.0',
    })
    expect(createIsolatedManifest(serverPackage, { rootPackage }).overrides).toEqual({
      'image-size': '$image-size',
      qs: '^6.17.1',
    })
    expect(() => createIsolatedManifest(serverPackage, { profile: 'unknown' })).toThrow(
      /Unknown server dependency profile/
    )
  })

  it('rejects an isolated lock that drifts from the derived manifest', () => {
    const manifest = createIsolatedManifest(serverPackage)
    expect(() =>
      validateIsolatedLock(manifest, {
        name: manifest.name,
        version: manifest.version,
        lockfileVersion: 3,
        packages: {
          '': {
            name: manifest.name,
            version: manifest.version,
            dependencies: { express: '4.21.0' },
          },
        },
      })
    ).toThrow('Electron server lock dependencies do not match server/package.json')
  })

  it('hashes dependency trees and locks independently of key order', () => {
    const left = {
      packages: {
        'node_modules/b': { version: '2.0.0', integrity: 'sha-b' },
        'node_modules/a': { version: '1.0.0', integrity: 'sha-a' },
      },
    }
    const right = {
      packages: {
        'node_modules/a': { integrity: 'sha-a', version: '1.0.0' },
        'node_modules/b': { integrity: 'sha-b', version: '2.0.0' },
      },
    }
    expect(canonicalDependencyTree(left)).toEqual(canonicalDependencyTree(right))
    expect(canonicalDependencyTree(left).sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(hashCanonicalLock(left)).toBe(hashCanonicalLock(right))
    expect(hashCanonicalLock(left)).toMatch(/^[a-f0-9]{64}$/)
  })

  it('hashes linked local packages and filters platform-incompatible entries', () => {
    const linked = {
      packages: {
        '../vendor-overrides/image-size-disabled': { version: '3.0.0-security.1' },
        'node_modules/image-size': {
          resolved: '../vendor-overrides/image-size-disabled',
          link: true,
        },
      },
    }
    expect(canonicalDependencyTree(linked).entries).toEqual([
      { path: 'node_modules/image-size', version: '3.0.0-security.1' },
    ])
    const platform = {
      packages: {
        'node_modules/express': { version: '4.22.2' },
        'node_modules/fsevents': { version: '2.3.2', optional: true, os: ['darwin'] },
      },
    }
    expect(canonicalDependencyTree(platform, { platform: 'win32', arch: 'x64' }).entries).toEqual([
      { path: 'node_modules/express', version: '4.22.2' },
    ])
  })

  it('derives closure honoring optional peers, bundles, local image-size, dev stripping, and fail-closed guards', () => {
    const srv = {
      name: 'server',
      version: '1.2.3',
      dependencies: {
        a: '1.0.0',
        p: '1.0.0',
        'image-size': 'file:../vendor-overrides/image-size-disabled',
        playwright: '1.63.0',
      },
    }
    const basePackages = {
      server: { version: '1.2.3', dependencies: { ...srv.dependencies } },
      'vendor-overrides/image-size-disabled': { name: 'image-size', version: '3.0.0-security.1' },
      'node_modules/image-size': { resolved: 'vendor-overrides/image-size-disabled', link: true },
      'node_modules/a': pkgMeta('1.0.0', {
        optionalDependencies: { opt: '1.0.0' },
        peerDependencies: { reqpeer: '1.0.0', '@napi-rs/canvas': '^1.0.0' },
        peerDependenciesMeta: { '@napi-rs/canvas': { optional: true } },
      }),
      'node_modules/a/node_modules/bundled': { version: '0.1.0', inBundle: true },
      'node_modules/reqpeer': pkgMeta('1.0.0'),
      'node_modules/@napi-rs/canvas': pkgMeta('1.2.1', { dev: true }),
      'server/node_modules/p': pkgMeta('1.0.0'),
      'node_modules/playwright': pkgMeta('1.63.0', {
        dev: true,
        dependencies: { 'playwright-core': '1.63.0' },
      }),
      'node_modules/playwright-core': pkgMeta('1.63.0', { dev: true, devOptional: true }),
    }
    const { lock } = deriveIsolatedLock({
      rootPackage: { overrides: { 'image-size': '$image-size' } },
      rootLock: { lockfileVersion: 3, packages: basePackages },
      serverPackage: srv,
      profile: 'docker',
    })
    expect(lock.packages['node_modules/@napi-rs/canvas']).toBeUndefined()
    expect(lock.packages['node_modules/reqpeer']?.version).toBe('1.0.0')
    expect(lock.packages['node_modules/a/node_modules/bundled']?.inBundle).toBe(true)
    expect(lock.packages['node_modules/p']?.version).toBe('1.0.0')
    expect(lock.packages['node_modules/playwright-core']?.dev).toBeUndefined()
    expect(lock.packages['node_modules/playwright-core']?.devOptional).toBeUndefined()
    expect(lock.packages['node_modules/image-size']?.resolved).toBe(
      '../vendor-overrides/image-size-disabled'
    )
    expect(lock.packages['../vendor-overrides/image-size-disabled']?.version).toBe(
      '3.0.0-security.1'
    )

    const diamondPackages = structuredClone(basePackages)
    diamondPackages.server.dependencies = { express: '4.22.3', rl: '1.0.0', q: '1.0.0' }
    diamondPackages['server/node_modules/express'] = pkgMeta('4.22.3', {
      dependencies: { p: '1.0.0' },
    })
    diamondPackages['node_modules/express'] = pkgMeta('5.0.0', { dev: true })
    diamondPackages['node_modules/rl'] = pkgMeta('1.0.0', { peerDependencies: { express: '>=4' } })
    diamondPackages['node_modules/q'] = pkgMeta('1.0.0', { dependencies: { p: '^2.0.0' } })
    diamondPackages['node_modules/p'] = pkgMeta('2.0.0')
    diamondPackages['server/node_modules/p'] = pkgMeta('1.0.0', { dependencies: { sub: '0.1.0' } })
    diamondPackages['server/node_modules/p/node_modules/sub'] = pkgMeta('0.1.0')
    const diamond = deriveIsolatedLock({
      rootLock: { lockfileVersion: 3, packages: diamondPackages },
      serverPackage: {
        name: 'server',
        version: '1.2.3',
        dependencies: { ...diamondPackages.server.dependencies },
      },
      profile: 'desktop',
    })
    expect(diamond.lock.packages['node_modules/express']?.version).toBe('4.22.3')
    expect(diamond.lock.packages['node_modules/p']?.version).toBe('2.0.0')
    expect(diamond.lock.packages['node_modules/express/node_modules/p']?.version).toBe('1.0.0')
    expect(
      diamond.lock.packages['node_modules/express/node_modules/p/node_modules/sub']?.version
    ).toBe('0.1.0')

    const nestedCollision = structuredClone(basePackages)
    nestedCollision.server.dependencies = { b: '1.0.0', c: '1.0.0' }
    nestedCollision['server/node_modules/b'] = pkgMeta('1.0.0', { dependencies: { x: '1.0.0' } })
    nestedCollision['server/node_modules/b/node_modules/x'] = pkgMeta('1.0.0')
    nestedCollision['node_modules/c'] = pkgMeta('1.0.0', { dependencies: { x: '2.0.0' } })
    nestedCollision['node_modules/c/node_modules/b'] = pkgMeta('1.0.0', {
      dependencies: { x: '2.0.0' },
    })
    nestedCollision['node_modules/b'] = pkgMeta('1.0.0', { dependencies: { x: '2.0.0' } })
    nestedCollision['node_modules/b/node_modules/x'] = pkgMeta('2.0.0')
    nestedCollision['node_modules/c'].dependencies = { b: '1.0.0' }
    delete nestedCollision['node_modules/c/node_modules/b']
    expect(() =>
      deriveIsolatedLock({
        rootLock: { lockfileVersion: 3, packages: nestedCollision },
        serverPackage: {
          name: 'server',
          version: '1.2.3',
          dependencies: { ...nestedCollision.server.dependencies },
        },
      })
    ).toThrow(/conflicting reachable/)

    const missingIntegrity = structuredClone(basePackages)
    delete missingIntegrity['node_modules/reqpeer'].integrity
    expect(() =>
      deriveIsolatedLock({
        rootLock: { lockfileVersion: 3, packages: missingIntegrity },
        serverPackage: srv,
      })
    ).toThrow(/lacks version, resolved, or integrity/)
  })

  it.each(['desktop', 'docker'])(
    'derives clean live-repo isolated lock for %s profile',
    (profile) => {
      const repoRoot = path.resolve(__dirname, '..')
      const rootPackage = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'))
      const rootLock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package-lock.json'), 'utf8'))
      const serverPackage = JSON.parse(
        fs.readFileSync(path.join(repoRoot, 'server', 'package.json'), 'utf8')
      )
      const { manifest, lock } = deriveIsolatedLock({
        rootPackage,
        rootLock,
        serverPackage,
        profile,
      })

      expect(Object.keys(lock.packages).some((key) => key.includes('@drgrice1/tikzjax'))).toBe(
        false
      )
      expect(Object.keys(lock.packages).some((key) => key.includes('@napi-rs/canvas'))).toBe(false)
      expect(lock.packages['node_modules/image-size']).toEqual({
        link: true,
        resolved: '../vendor-overrides/image-size-disabled',
      })
      expect(lock.packages['../vendor-overrides/image-size-disabled']?.version).toBeTruthy()
      expect(semverAtLeast(lock.packages['node_modules/qs']?.version, 6, 17, 1)).toBe(true)
      for (const [pkgPath, entry] of Object.entries(lock.packages)) {
        if (!pkgPath.startsWith('node_modules/') || entry.link || entry.inBundle) continue
        expect(entry.version && entry.resolved && entry.integrity, pkgPath).toBeTruthy()
      }
      if (profile === 'desktop') {
        expect(manifest.dependencies.playwright).toBeUndefined()
        expect(
          Object.keys(lock.packages).some((key) => /(?:^|\/)playwright(?:-core)?$/.test(key))
        ).toBe(false)
      } else {
        expect(lock.packages['node_modules/playwright']?.version).toBe('1.63.0')
        expect(lock.packages['node_modules/playwright-core']?.version).toBe('1.63.0')
      }
    }
  )
})
