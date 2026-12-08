const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const SERVER_PROFILES = Object.freeze({
  desktop: Object.freeze(['revealjs-shared', 'playwright']),
  docker: Object.freeze(['revealjs-shared']),
})

const compareText = (left, right) => (left < right ? -1 : left > right ? 1 : 0)

function sortObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).sort(([left], [right]) => compareText(left, right))
  )
}

function canonicalizeValue(value) {
  if (Array.isArray(value)) return value.map(canonicalizeValue)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.keys(value)
      .sort(compareText)
      .map((key) => [key, canonicalizeValue(value[key])])
  )
}

function hashCanonicalLock(lock) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonicalizeValue(lock)))
    .digest('hex')
}

function assertKnownProfile(profile) {
  if (!Object.hasOwn(SERVER_PROFILES, profile)) {
    throw new Error(`Unknown server dependency profile: ${profile}`)
  }
}

function createIsolatedManifest(serverPackage, { rootPackage = null, profile = 'desktop' } = {}) {
  assertKnownProfile(profile)
  const excluded = new Set(SERVER_PROFILES[profile])
  const dependencies = Object.fromEntries(
    Object.entries(serverPackage.dependencies || {}).filter(([name]) => !excluded.has(name))
  )
  return {
    name: 'electron-server-deps',
    version: serverPackage.version,
    private: true,
    dependencies: sortObject(dependencies),
    overrides: sortObject(rootPackage?.overrides || serverPackage.overrides || {}),
  }
}

function validateIsolatedLock(manifest, lock) {
  if (lock.lockfileVersion !== 3 || !lock.packages || !lock.packages['']) {
    throw new Error('Electron server lock must use package-lock v3')
  }
  if (lock.name !== manifest.name || lock.packages[''].name !== manifest.name) {
    throw new Error('Electron server lock identity does not match isolated manifest')
  }
  if (lock.version !== manifest.version || lock.packages[''].version !== manifest.version) {
    throw new Error('Electron server lock version does not match server/package.json')
  }
  const lockedDependencies = sortObject(lock.packages[''].dependencies)
  if (JSON.stringify(lockedDependencies) !== JSON.stringify(sortObject(manifest.dependencies))) {
    throw new Error('Electron server lock dependencies do not match server/package.json')
  }
  return true
}

function supportsTarget(values, target) {
  if (!Array.isArray(values) || values.length === 0) return true
  if (values.includes(`!${target}`)) return false
  const allowed = values.filter((value) => !value.startsWith('!'))
  return allowed.length === 0 || allowed.includes(target)
}

function treeEntries(lock, { platform = process.platform, arch = process.arch } = {}) {
  return Object.entries(lock.packages || {})
    .filter(([packagePath]) => packagePath.startsWith('node_modules/'))
    .map(([packagePath, metadata]) => ({
      packagePath,
      metadata: metadata.link ? lock.packages?.[metadata.resolved] : metadata,
    }))
    .filter(
      ({ metadata }) =>
        metadata?.version &&
        supportsTarget(metadata.os, platform) &&
        supportsTarget(metadata.cpu, arch)
    )
    .map(({ packagePath, metadata }) => ({ path: packagePath, version: metadata.version }))
    .sort((left, right) => compareText(left.path, right.path))
}

const hashEntries = (entries) =>
  crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex')

function canonicalDependencyTree(lock, target) {
  const entries = treeEntries(lock, target)
  return { entries, sha256: hashEntries(entries) }
}

function canonicalInstalledTree(lock, nodeModulesDir, target) {
  const entries = treeEntries(lock, target).map((entry) => {
    const relative = entry.path.replace(/^node_modules[\\/]/, '')
    const packageJsonPath = path.join(nodeModulesDir, relative, 'package.json')
    if (!fs.existsSync(packageJsonPath)) {
      throw new Error(`Installed Electron dependency missing: ${entry.path}`)
    }
    const installed = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
    if (installed.version !== entry.version) {
      throw new Error(
        `Installed Electron dependency drift: ${entry.path} expected ${entry.version}, got ${installed.version}`
      )
    }
    return entry
  })
  return { entries, sha256: hashEntries(entries) }
}

function assertRootLockMatchesServer(rootLock, serverPackage) {
  const srv = rootLock?.packages?.server
  if (rootLock?.lockfileVersion !== 3 || typeof rootLock.packages !== 'object' || !srv)
    throw new Error('Root package-lock.json must use lockfileVersion 3 with packages["server"]')
  if (srv.version !== serverPackage.version)
    throw new Error('Root package-lock.json server version does not match server/package.json')
  if (
    JSON.stringify(sortObject(srv.dependencies)) !==
    JSON.stringify(sortObject(serverPackage.dependencies))
  )
    throw new Error('Root package-lock.json server dependencies do not match server/package.json')
}

function resolvePackagePath(packages, ownerPath, depName) {
  for (let cur = ownerPath; ;) {
    const candidate = cur ? `${cur}/node_modules/${depName}` : `node_modules/${depName}`
    if (Object.hasOwn(packages, candidate)) return candidate
    if (!cur) return null
    const i = cur.lastIndexOf('/node_modules/')
    cur = i !== -1 ? cur.slice(0, i) : ''
  }
}

const resolveEdge = (packages, ownerPath, depName, isPeer) =>
  (isPeer && resolvePackagePath(packages, 'server', depName)) ||
  resolvePackagePath(packages, ownerPath, depName)

function dependencyEdges(entry) {
  const edges = new Map()
  for (const d of Object.keys(entry?.optionalDependencies || {}))
    edges.set(d, { optional: true, peer: false })
  for (const d of Object.keys(entry?.dependencies || {}))
    edges.set(d, { optional: false, peer: false })
  for (const d of Object.keys(entry?.peerDependencies || {})) {
    if (entry.peerDependenciesMeta?.[d]?.optional !== true && !edges.has(d))
      edges.set(d, { optional: false, peer: true })
  }
  return edges
}

function targetIdentity(packages, pkgPath) {
  const entry = packages[pkgPath]
  if (!entry) return null
  if (entry.link)
    return { link: true, version: packages[entry.resolved]?.version || null, integrity: null }
  return { link: false, version: entry.version || null, integrity: entry.integrity || null }
}

module.exports = {
  SERVER_PROFILES,
  assertKnownProfile,
  assertRootLockMatchesServer,
  canonicalDependencyTree,
  canonicalInstalledTree,
  createIsolatedManifest,
  dependencyEdges,
  hashCanonicalLock,
  resolveEdge,
  resolvePackagePath,
  sortObject,
  targetIdentity,
  validateIsolatedLock,
}
