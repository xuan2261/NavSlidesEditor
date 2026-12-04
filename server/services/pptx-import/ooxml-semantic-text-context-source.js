const { createHash } = require('node:crypto')
const { P_URIS, A_URIS } = require('./ooxml-text-run-xml')
const { tableSource } = require('./ooxml-semantic-table-source')
const { relationshipPart } = require('./slide-order')
const { resolveTarget } = require('./package-store/raw-zip')
const { PptxImportError } = require('./diagnostics')
const { sourceNamespace } = require('./semantic-source-slides')
const { parseVerifiedFrozenXml } = require('./verified-xml-tree')
const R = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  'http://purl.oclc.org/ooxml/officeDocument/relationships',
])
const REL = new Set([
  'http://schemas.openxmlformats.org/package/2006/relationships',
  'http://purl.oclc.org/ooxml/package/relationships',
])

function contextFailure(partUri, node, path, detail) {
  const error = new PptxImportError(
    `Semantic text context ${detail}: ${partUri}#${path.join('.')}`,
    { status: 422 }
  )
  error.code = 'PPTX_SEMANTIC_ADMISSION_FAILED'
  error.sourceLocation = { partUri, path, localName: node?.local }
  throw error
}
// Parsed nodes never escape into result records. Freeze only these freshly
// parsed, invocation-owned trees; caller-owned XML nodes are never cache keys.
function freezeOwned(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  for (const child of Object.values(value)) freezeOwned(child)
  return Object.freeze(value)
}
function pushGrouped(map, key, value) {
  let list = map.get(key)
  if (!list) {
    list = []
    map.set(key, list)
  }
  list.push(value)
}
function createContextSourceFactory(zip, inputInventory) {
  const inventory = freezeOwned(structuredClone(inputInventory)),
    parsed = new Map()
  const partsByUri = new Map()
  for (const part of inventory.parts || []) pushGrouped(partsByUri, part.partUri, part)
  const definitionsByPart = new Map()
  const definitionsById = new Map()
  for (const def of inventory.definitions || []) {
    pushGrouped(definitionsByPart, def.partUri, def)
    pushGrouped(definitionsById, def.id, def)
  }
  const occurrencesById = new Map()
  for (const occ of inventory.occurrences || []) pushGrouped(occurrencesById, occ.id, occ)
  const slideParts = new Set((inventory.slides || []).map((s) => s.partUri))
  const sourceId = sourceNamespace(inventory)
  const indexes = {
    partsByUri,
    definitionsByPart,
    definitionsById,
    occurrencesById,
    slideParts,
    sourceId,
  }
  return {
    inventory,
    indexes,
    createSource: () => contextSourceGraph(zip, inventory, parsed, indexes),
  }
}
function contextSource(zip, inventory) {
  return createContextSourceFactory(zip, inventory).createSource()
}
function clonePlain(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    const out = new Array(value.length)
    for (let i = 0; i < value.length; i++) out[i] = clonePlain(value[i])
    return out
  }
  const out = {}
  const keys = Object.keys(value)
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    out[k] = clonePlain(value[k])
  }
  return out
}
function readRawZipCompressed(file) {
  const data = file?._data
  const content = data?.compressedContent
  if (
    !data ||
    !(Buffer.isBuffer(content) || content instanceof Uint8Array) ||
    !Number.isSafeInteger(data.uncompressedSize) ||
    !Number.isSafeInteger(data.crc32)
  ) {
    return null
  }
  return { data, content, uncompressedSize: data.uncompressedSize, crc32: data.crc32 }
}
function contextSourceGraph(zip, inventory, parsed, indexes) {
  const cache = new Map(),
    provenance = [],
    provenanceIds = new Set(),
    relationships = []
  async function part(partUri) {
    if (cache.has(partUri)) return cache.get(partUri)
    const records = indexes.partsByUri.get(partUri) || []
    const file = zip.file(partUri)
    if (records.length !== 1 || !file)
      contextFailure(partUri, null, [], 'missing/ambiguous inventoried part')
    const record = records[0]
    let prior = parsed.get(partUri)
    const proof = prior?.zipProof
    const proofValid =
      Boolean(proof) &&
      prior.preconditionHash === record.preconditionHash &&
      proof.file === file &&
      file._data === proof.data &&
      file._data.compressedContent === proof.content &&
      file._data.crc32 === proof.crc32 &&
      file._data.uncompressedSize === proof.uncompressedSize &&
      proof.snapshot.length === proof.content.byteLength &&
      Buffer.compare(proof.snapshot, proof.content) === 0
    if (!proofValid) {
      const bytes = await file.async('nodebuffer')
      if (
        createHash('sha256').update(bytes).digest('hex') !== record.preconditionHash ||
        bytes.length !== record.byteLength
      )
        contextFailure(partUri, null, [], 'stale part')
      const xml = bytes.toString('utf8')
      if (!prior || prior.xml !== xml) {
        let verified
        try {
          verified = parseVerifiedFrozenXml(xml, record.preconditionHash)
        } catch {
          contextFailure(partUri, null, [], 'invalid XML')
        }
        if (!verified) contextFailure(partUri, null, [], 'stale part')
        const { roots, paths } = verified
        if (roots.length !== 1) contextFailure(partUri, null, [], 'ambiguous XML root')
        const root = roots[0],
          nodes = new Map()
        for (const [n, p] of paths) nodes.set(p.join('.'), n)
        const definitions = indexes.definitionsByPart.get(partUri) || []
        const nodeToDefinitions = new Map()
        const shapeDefinitions = []
        for (const d of definitions) {
          const locator = d.componentLocators?.[0]
          let n = { children: roots }
          for (const i of locator?.path || []) n = n?.children[i]
          if (
            d.componentLocators?.length !== 1 ||
            d.preconditionHash !== record.preconditionHash ||
            locator.preconditionHash !== record.preconditionHash ||
            !n ||
            n.uri !== d.namespaceUri ||
            n.local !== d.localName ||
            nodes.has(d.id)
          )
            contextFailure(partUri, n, locator?.path || [], 'stale definition')
          nodes.set(d.id, n)
          pushGrouped(nodeToDefinitions, n, d)
          if (d.kind === 'shape') shapeDefinitions.push(d)
        }
        const definitionsByIdLocal = new Map(definitions.map((d) => [d.id, d]))
        const componentsByOwner = new Map()
        for (const d of definitions) {
          if (d.nativeId !== null) continue
          let parent = definitionsByIdLocal.get(d.parentDefinitionId)
          while (parent && parent.nativeId === null)
            parent = definitionsByIdLocal.get(parent.parentDefinitionId)
          if (parent) pushGrouped(componentsByOwner, parent.id, d)
        }
        const source = {
          id: `${partUri}#text-context:0`,
          partUri,
          preconditionHash: record.preconditionHash,
          componentLocators: [{ path: [0], preconditionHash: record.preconditionHash }],
        }
        nodes.set(source.id, root)
        const fail = (n, detail) => contextFailure(partUri, n, paths.get(n) || [], detail)
        const one = (n, local, uris = A_URIS) => {
          const matches = n?.children.filter((c) => c.local === local) || []
          if (matches.length > 1 || matches.some((c) => !uris.has(c.uri)))
            fail(matches[0], `ambiguous/unsupported ${local}`)
          return matches[0]
        }
        const location = (n) => ({ part: partUri, path: paths.get(n).join('.') })
        prior = {
          xml,
          preconditionHash: record.preconditionHash,
          roots,
          root,
          paths,
          nodes,
          definitions,
          shapeDefinitions,
          nodeToDefinitions,
          componentsByOwner,
          placeholderCache: new Map(),
          source,
          fail,
          one,
          location,
          boundary: null,
          relRoot: null,
          zipProof: null,
          derivedCache: {
            parsedRelations: null,
            slideRelations: null,
            slideRelationsRelRoot: null,
            themeCache: new Map(),
            declarationsCache: new Map(),
            inheritedShapeCache: new Map(),
          },
        }
        parsed.set(partUri, prior)
      }
      const rawZip = readRawZipCompressed(file)
      prior.zipProof =
        rawZip && rawZip.uncompressedSize === bytes.length
          ? {
              file,
              data: rawZip.data,
              content: rawZip.content,
              snapshot: Buffer.from(rawZip.content),
              crc32: rawZip.crc32,
              uncompressedSize: rawZip.uncompressedSize,
            }
          : null
    }
    const {
      xml,
      root,
      paths,
      nodes,
      definitions,
      shapeDefinitions,
      nodeToDefinitions,
      componentsByOwner,
      placeholderCache,
      source,
      fail,
      one,
      location,
      derivedCache,
    } = prior
    const relFile = zip.file(relationshipPart(partUri))
    const relPart = relFile ? await part(relationshipPart(partUri)) : null
    const relRoot = relPart?.root || null
    if (!prior.boundary || prior.relRoot !== relRoot) {
      prior.relRoot = relRoot
      prior.boundary = tableSource({
        source,
        node: root,
        xml,
        components: definitions,
        nodes,
        sourceId: indexes.sourceId,
        slideParts: indexes.slideParts,
        relationships: () => relRoot?.children || [],
      })
    }
    const boundary = prior.boundary
    const receipt = (n, id = `${partUri}#text-context:${paths.get(n).join('.')}`) => {
      if (!provenanceIds.has(id)) {
        provenanceIds.add(id)
        provenance.push({
          id,
          source: location(n),
          preconditionHash: record.preconditionHash,
        })
      }
      return id
    }
    const result = {
      ...boundary,
      bind: boundary.verify,
      fail,
      root,
      paths,
      definitions,
      shapeDefinitions,
      nodeToDefinitions,
      componentsByOwner,
      placeholderCache,
      derivedCache,
      nodes,
      one,
      location,
      receipt,
      partUri,
    }
    cache.set(partUri, result)
    return result
  }
  async function relations(owner) {
    const uri = relationshipPart(owner.partUri)
    if (!zip.file(uri)) return []
    const p = await part(uri),
      root = p.root
    let entries = p.derivedCache.parsedRelations
    if (!entries) {
      if (!REL.has(root.uri) || root.local !== 'Relationships') p.fail(root, 'relationship root')
      p.attrs(root)
      const seen = new Set()
      entries = root.children.map((n) => {
        if (!REL.has(n.uri) || n.local !== 'Relationship' || n.children.length)
          p.fail(n, 'relationship declaration')
        const a = p.attrs(n, ['Id', 'Type', 'Target', 'TargetMode'])
        if (
          !a.Id ||
          !a.Type ||
          !a.Target ||
          seen.has(a.Id) ||
          (a.TargetMode && !['Internal', 'External'].includes(a.TargetMode))
        )
          p.fail(n, 'ambiguous relationship')
        seen.add(a.Id)
        return { ...a, node: n }
      })
      p.derivedCache.parsedRelations = entries
    }
    return entries.map((entry) => ({ ...entry, part: p }))
  }
  async function related(owner, kind, id, required = true) {
    const rels = await relations(owner)
    if (rels.some((r) => [...R].some((uri) => r.Type === `${uri}/themeOverride`)))
      owner.fail(owner.root, 'unsupported theme override')
    const matches = rels.filter(
      (r) => [...R].some((uri) => r.Type === `${uri}/${kind}`) && (id === undefined || r.Id === id)
    )
    if (!matches.length && !required) return null
    if (matches.length !== 1) owner.fail(owner.root, `missing/ambiguous ${kind} relationship`)
    const r = matches[0]
    if (r.TargetMode === 'External') r.part.fail(r.node, 'external required relationship')
    let target
    try {
      target = resolveTarget(owner.partUri, r.Target)
    } catch {
      r.part.fail(r.node, 'unsafe target')
    }
    const targetPart = await part(target)
    relationships.push({
      ownerPartUri: owner.partUri,
      relationshipId: r.Id,
      type: r.Type,
      targetPartUri: target,
      source: r.part.location(r.node),
      preconditionHash: r.part.source.preconditionHash,
    })
    return targetPart
  }
  return { part, related, relations, provenance, relationships, R, P_URIS }
}
module.exports = { contextSource, contextFailure, createContextSourceFactory, clonePlain }
