const {
  assertRootLockMatchesServer,
  createIsolatedManifest,
  dependencyEdges,
  hashCanonicalLock,
  resolveEdge,
  resolvePackagePath,
  sortObject,
  targetIdentity,
  validateIsolatedLock,
} = require('./electron-server-dependencies')

const LOCAL_IMG_SRC = 'vendor-overrides/image-size-disabled'
const LOCAL_IMG_DST = '../vendor-overrides/image-size-disabled'
const TOP_LEVEL_PKG_RE = /^node_modules\/(@[^/]+\/[^/]+|[^/]+)$/
const remapPath = (p) => (p.startsWith('server/node_modules/') ? `node_modules/${p.slice(20)}` : p)
const cloneEntry = ({ dev: _d, devOptional: _o, ...cloned }) => cloned

function collectReachable(rootPackages, manifest) {
  const visited = new Set()
  const queue = Object.keys(manifest.dependencies).map((dep) => {
    const target = resolvePackagePath(rootPackages, 'server', dep)
    if (!target) throw new Error(`Missing server dependency in root package-lock.json: ${dep}`)
    return target
  })
  while (queue.length > 0) {
    const cur = queue.shift()
    if (visited.has(cur)) continue
    visited.add(cur)
    for (const [dep, info] of dependencyEdges(rootPackages[cur])) {
      const target = resolveEdge(rootPackages, cur, dep, info.peer)
      if (!target) {
        if (!info.optional) throw new Error(`Missing dependency "${dep}" required by "${cur}"`)
        continue
      }
      if (!visited.has(target)) queue.push(target)
    }
  }
  for (const [p, entry] of Object.entries(rootPackages)) {
    if (
      entry?.inBundle === true &&
      [...visited].some((own) => p.startsWith(`${own}/node_modules/`))
    )
      visited.add(p)
  }
  return visited
}

function resolveNestOnly(reachable, rootPackages, manifest) {
  const byTarget = new Map()
  for (const p of reachable) {
    const t = remapPath(p)
    if (!byTarget.has(t)) byTarget.set(t, [])
    byTarget.get(t).push(p)
  }
  const nestOnly = new Set()
  for (const [target, origins] of byTarget.entries()) {
    if (origins.length < 2) continue
    const [first, ...rest] = origins
    if (
      rest.every(
        (p) =>
          rootPackages[p].version === rootPackages[first].version &&
          rootPackages[p].integrity === rootPackages[first].integrity
      )
    )
      continue
    const m = TOP_LEVEL_PKG_RE.exec(target)
    const srvOrig = origins.find((p) => p.startsWith('server/node_modules/'))
    const hoistedOrig = origins.find((p) => p.startsWith('node_modules/'))
    if (!m || origins.length !== 2 || !srvOrig || !hoistedOrig)
      throw new Error(
        `Cannot remap "${origins[1]}" to "${target}": conflicting reachable "${origins[0]}"`
      )
    nestOnly.add(Object.hasOwn(manifest.dependencies, m[1]) ? hoistedOrig : srvOrig)
  }
  return nestOnly
}

function placeEntry(derived, sourceByTarget, targetPath, origPath, rootPackages) {
  const raw = rootPackages[origPath]
  if (Object.hasOwn(derived, targetPath)) {
    if (
      JSON.stringify(targetIdentity(derived, targetPath)) !==
      JSON.stringify(targetIdentity(rootPackages, origPath))
    )
      throw new Error(
        `Cannot remap "${origPath}" to "${targetPath}": conflicting reachable "${sourceByTarget.get(targetPath)}"`
      )
    return
  }
  sourceByTarget.set(targetPath, origPath)
  if (raw.link) {
    if (targetPath !== 'node_modules/image-size' || raw.resolved !== LOCAL_IMG_SRC)
      throw new Error(`Unexpected linked package in isolated server lock: ${origPath}`)
    const meta = rootPackages[LOCAL_IMG_SRC]
    if (!meta?.version)
      throw new Error(`Missing "${LOCAL_IMG_SRC}" entry in root package-lock.json`)
    derived[targetPath] = { ...cloneEntry(raw), resolved: LOCAL_IMG_DST }
    derived[LOCAL_IMG_DST] = cloneEntry(meta)
    return
  }
  const entry = cloneEntry(raw)
  if (
    targetPath.startsWith('node_modules/') &&
    !entry.inBundle &&
    (!entry.version || !entry.resolved || !entry.integrity)
  )
    throw new Error(`Isolated lock entry "${targetPath}" lacks version, resolved, or integrity`)
  derived[targetPath] = entry
}

function assertEdgesMatchRoot(derived, rootPackages, sourceByTarget, manifest) {
  const check = (derivedOwner, origOwner, dep, info) => {
    const actual = resolvePackagePath(derived, derivedOwner, dep)
    const expected = resolveEdge(rootPackages, origOwner, dep, info.peer)
    if (!expected) {
      if (!info.optional || actual)
        throw new Error(`Derived dependency edge mismatch for "${derivedOwner}" -> "${dep}"`)
      return
    }
    if (
      !actual ||
      JSON.stringify(targetIdentity(derived, actual)) !==
        JSON.stringify(targetIdentity(rootPackages, expected))
    )
      throw new Error(`Derived dependency edge mismatch for "${derivedOwner}" -> "${dep}"`)
  }
  for (const dep of Object.keys(manifest.dependencies))
    check('', 'server', dep, { optional: false, peer: false })
  for (const [derivedPath, origPath] of sourceByTarget.entries()) {
    const entry = derived[derivedPath]
    if (!entry.link && !entry.inBundle)
      for (const [dep, info] of dependencyEdges(entry)) check(derivedPath, origPath, dep, info)
  }
}

function deriveIsolatedLock({ rootPackage = null, rootLock, serverPackage, profile = 'desktop' }) {
  assertRootLockMatchesServer(rootLock, serverPackage)
  const manifest = createIsolatedManifest(serverPackage, { rootPackage, profile })
  const rootPackages = rootLock.packages
  const reachable = collectReachable(rootPackages, manifest)
  const nestOnly = resolveNestOnly(reachable, rootPackages, manifest)
  const underNest = (p) =>
    nestOnly.has(p) || [...nestOnly].some((n) => p.startsWith(`${n}/node_modules/`))
  const derived = {
    '': { name: manifest.name, version: manifest.version, dependencies: manifest.dependencies },
  }
  const sourceByTarget = new Map()
  for (const p of reachable) {
    if (!underNest(p)) placeEntry(derived, sourceByTarget, remapPath(p), p, rootPackages)
  }
  const expanded = new Set()
  for (let grew = true; grew;) {
    grew = false
    for (const [derivedOwner, origOwner] of [...sourceByTarget.entries()]) {
      if (expanded.has(derivedOwner)) continue
      expanded.add(derivedOwner)
      const entry = derived[derivedOwner]
      if (entry.link || entry.inBundle) continue
      for (const [dep, info] of dependencyEdges(entry)) {
        const origTarget = resolveEdge(rootPackages, origOwner, dep, info.peer)
        if (!origTarget || !nestOnly.has(origTarget)) continue
        const nestedRoot = `${derivedOwner}/node_modules/${dep}`
        placeEntry(derived, sourceByTarget, nestedRoot, origTarget, rootPackages)
        for (const desc of reachable) {
          if (desc.startsWith(`${origTarget}/node_modules/`))
            placeEntry(
              derived,
              sourceByTarget,
              `${nestedRoot}${desc.slice(origTarget.length)}`,
              desc,
              rootPackages
            )
        }
        grew = true
      }
    }
  }
  assertEdgesMatchRoot(derived, rootPackages, sourceByTarget, manifest)
  const lock = {
    name: manifest.name,
    version: manifest.version,
    lockfileVersion: 3,
    requires: true,
    packages: sortObject(derived),
  }
  validateIsolatedLock(manifest, lock)
  return { manifest, lock }
}

module.exports = { deriveIsolatedLock, hashCanonicalLock }
