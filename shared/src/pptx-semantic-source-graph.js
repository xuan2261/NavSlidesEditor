const { sourcePath } = require('./pptx-semantic-text-context-data')

const PROPERTY_FIELDS = new Set([
  'properties',
  'fontLatin',
  'fontEastAsian',
  'fontComplexScript',
  'borders',
  'paragraphProperties',
  'runProperties',
  'styleRefs',
  'target',
  'extent',
  'frameProperties',
  'color',
  'fill',
  'stroke',
])

const ID_FIELDS = new Set([
  'id',
  'componentId',
  'definitionId',
  'contextId',
  'declarationIds',
  'transformDeclarationIds',
  'occurrenceId',
  'styleId',
  'resourcesId',
  'anchorCellId',
  'parentInstanceId',
  'declarationId',
  'masterDefinitionId',
  'layoutDefinitionId',
  'paintComponentId',
  'parentDefinitionId',
  'ownerDefinitionId',
  'targetDefinitionId',
  'targetInstanceId',
  'themeId',
  'colorMapIds',
  'bindingId',
])

const PART_FIELDS = new Set([
  'partUri',
  'part',
  'ownerPartUri',
  'targetPartUri',
  'fromPartUri',
  'toPartUri',
  'hostSlidePartUri',
  'relationshipChain',
])

const DICTIONARY_FIELDS = new Set(['definitions', 'instances', 'styles', 'components'])
const RECORD_ID_RE = /^record-(0|[1-9]\d*)$/
const SOURCE_IDENTITY_RE = /^(ppt\/[^#]+)#([^:]+):(.+)$/
const TEXT_CONTEXT_IDENTITY_RE = /^text-context:(ppt\/[^#]+)#([^:]+):(.+)$/

function cloneJsonPlainSync(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? (value === 0 ? 0 : value) : null
  if (typeof value === 'bigint') throw new TypeError('Do not know how to serialize a BigInt')
  if (typeof value !== 'object') return undefined
  const isArr = Array.isArray(value)
  const proto = Object.getPrototypeOf(value)
  if (
    (!isArr && proto !== Object.prototype && proto !== null) ||
    Object.hasOwn(value, 'toJSON') ||
    typeof Object.prototype.toJSON === 'function' ||
    typeof Array.prototype.toJSON === 'function'
  ) {
    const json = JSON.stringify(value)
    return json === undefined ? undefined : JSON.parse(json)
  }
  if (isArr) {
    const len = value.length
    const out = new Array(len)
    for (let i = 0; i < len; i++) {
      const item = value[i]
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
        out[i] = null
      } else {
        const cloned = cloneJsonPlainSync(item)
        out[i] = cloned === undefined ? null : cloned
      }
    }
    return out
  }
  const keys = Object.keys(value)
  const out = {}
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = value[k]
    if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue
    const cloned = cloneJsonPlainSync(v)
    if (cloned === undefined) continue
    if (k === '__proto__') {
      Object.defineProperty(out, k, {
        value: cloned,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    } else {
      out[k] = cloned
    }
  }
  return out
}

async function cloneJsonPlainAsync(value, maybeYield, signal, depth = 0) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? (value === 0 ? 0 : value) : null
  if (typeof value === 'bigint') throw new TypeError('Do not know how to serialize a BigInt')
  if (typeof value !== 'object') return undefined
  const isArr = Array.isArray(value)
  const proto = Object.getPrototypeOf(value)
  if (
    (!isArr && proto !== Object.prototype && proto !== null) ||
    Object.hasOwn(value, 'toJSON') ||
    typeof Object.prototype.toJSON === 'function' ||
    typeof Array.prototype.toJSON === 'function'
  ) {
    const json = JSON.stringify(value)
    return json === undefined ? undefined : JSON.parse(json)
  }
  if (depth >= 4) return cloneJsonPlainSync(value)
  if (isArr) {
    const len = value.length
    const out = new Array(len)
    for (let i = 0; i < len; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const item = value[i]
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
        out[i] = null
      } else {
        const cloned = await cloneJsonPlainAsync(item, maybeYield, signal, depth + 1)
        out[i] = cloned === undefined ? null : cloned
      }
    }
    return out
  }
  const keys = Object.keys(value)
  const out = {}
  for (let i = 0; i < keys.length; i++) {
    if (maybeYield && (i & 31) === 0) await maybeYield(signal)
    const k = keys[i]
    const v = value[k]
    if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue
    const cloned = await cloneJsonPlainAsync(v, maybeYield, signal, depth + 1)
    if (cloned === undefined) continue
    if (k === '__proto__') {
      Object.defineProperty(out, k, {
        value: cloned,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    } else {
      out[k] = cloned
    }
  }
  return out
}

function internScopeEntries(entries, scopes, scopeIds) {
  let parent = null
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]
    const key =
      typeof entry === 'string' ? `${parent}:s:${entry}` : `${parent}:o:${JSON.stringify(entry)}`
    let id = scopeIds.get(key)
    if (id === undefined) {
      id = scopes.length
      scopeIds.set(key, id)
      scopes.push({ declaration: entry, parent })
    }
    parent = id
  }
  return parent
}

function compactContextScopes(p, scopes, scopeIds) {
  const declarations = p.declarations
  const usedDecls = new Set()
  const processSet = (s) => {
    if (!s) return
    let entries = s.entries
    if (entries && declarations) {
      const resolved = new Array(entries.length)
      for (let i = 0; i < entries.length; i++) {
        const x = entries[i]
        const decl = Object.hasOwn(declarations, x) ? declarations[x] : x
        if (decl && typeof decl === 'object') {
          if (usedDecls.has(x)) {
            resolved[i] = cloneJsonPlainSync(decl)
          } else {
            usedDecls.add(x)
            resolved[i] = decl
          }
        } else {
          resolved[i] = decl
        }
      }
      entries = resolved
    }
    s.scope = internScopeEntries(entries, scopes, scopeIds)
    delete s.entries
  }
  processSet(p.body)
  const paragraphs = p.paragraphs || []
  for (let i = 0; i < paragraphs.length; i++) {
    const para = paragraphs[i]
    processSet(para.paragraph)
    processSet(para.run)
    const runs = para.runs || []
    for (let j = 0; j < runs.length; j++) processSet(runs[j].layers)
  }
  delete p.declarations
}

function createLocatorState(candidate) {
  const parts = []
  const partIds = new Map()
  function part(uri, h) {
    const key = `${uri}|${h}`
    let id = partIds.get(key)
    if (id === undefined) {
      id = parts.length
      partIds.set(key, id)
      parts.push({ partUri: uri, preconditionHash: h })
    }
    return id
  }

  const sources = []
  const sourceIds = new Map()
  function loc(uri, h, path, extras = null) {
    let pathKey
    if (path === undefined) {
      pathKey = 'u'
    } else if (Array.isArray(path) && path.every((n) => typeof n === 'number')) {
      pathKey = `a:${path.join(',')}`
    } else {
      pathKey = `j:${JSON.stringify(path)}`
    }
    const extrasKey =
      extras === null ? 'n' : Object.keys(extras).length === 0 ? 'e' : `j:${JSON.stringify(extras)}`
    const key = `${uri.length}:${uri}|${h.length}:${h}|${pathKey}|${extrasKey}`
    let id = sourceIds.get(key)
    if (id === undefined) {
      id = sources.length
      sourceIds.set(key, id)
      sources.push({ part: part(uri, h), path, ...(extras || {}) })
    }
    return { sourceId: id }
  }

  const hashes = new Map()
  for (const v of Object.values(candidate.definitions || {})) {
    if (v.source?.partUri && v.source?.preconditionHash) {
      hashes.set(v.source.partUri, v.source.preconditionHash)
    }
  }
  return { parts, sources, hashes, loc }
}

function transformLocatorsSync(x, owner, hashes, loc) {
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) {
      const item = x[i]
      const next = transformLocatorsSync(item, owner, hashes, loc)
      if (next !== item) x[i] = next
    }
    return x
  }
  const keys = Object.keys(x)
  if (
    keys.length === 3 &&
    Object.hasOwn(x, 'partUri') &&
    Object.hasOwn(x, 'preconditionHash') &&
    Object.hasOwn(x, 'componentLocator')
  ) {
    const { path, preconditionHash: _preconditionHash, ...extras } = x.componentLocator
    return loc(x.partUri, x.preconditionHash, path, extras)
  }
  if (
    keys.length === 2 &&
    Object.hasOwn(x, 'part') &&
    Object.hasOwn(x, 'path') &&
    hashes.has(x.part)
  ) {
    return { textSourceId: loc(x.part, hashes.get(x.part), sourcePath(x)).sourceId }
  }
  if (
    keys.length === 2 &&
    Object.hasOwn(x, 'path') &&
    Object.hasOwn(x, 'preconditionHash') &&
    owner
  ) {
    return { locatorId: loc(owner, x.preconditionHash, x.path).sourceId }
  }
  const own = (x.source && typeof x.source === 'object' && x.source.partUri) || owner
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = x[k]
    const next = transformLocatorsSync(v, own, hashes, loc)
    if (next !== v) x[k] = next
  }
  return x
}

function lexicalSync(x, lex, lexids) {
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) {
      const item = x[i]
      const next = lexicalSync(item, lex, lexids)
      if (next !== item) x[i] = next
    }
    return x
  }
  const keys = Object.keys(x)
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = x[k]
    if (PROPERTY_FIELDS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) {
      const json = JSON.stringify(v)
      if (json.length > 15) {
        const key = `${k}|${json}`
        let id = lexids.get(key)
        if (id === undefined) {
          id = lex.length
          lexids.set(key, id)
          lex.push({ kind: k, value: v })
        }
        x[k] = { valueId: id }
        continue
      }
    }
    const next = lexicalSync(v, lex, lexids)
    if (next !== v) x[k] = next
  }
  return x
}

function relationsSync(x, relationrecords, relationids) {
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) {
      const item = x[i]
      const next = relationsSync(item, relationrecords, relationids)
      if (next !== item) x[i] = next
    }
    return x
  }
  const keys = Object.keys(x)
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = x[k]
    if ((k === 'edges' || k === 'relationships') && Array.isArray(v)) {
      for (let j = 0; j < v.length; j++) {
        const edge = v[j]
        const key = `${k}|${JSON.stringify(edge)}`
        let id = relationids.get(key)
        if (id === undefined) {
          id = relationrecords.length
          relationids.set(key, id)
          relationrecords.push({ kind: k, value: edge })
        }
        v[j] = id
      }
    } else {
      const next = relationsSync(v, relationrecords, relationids)
      if (next !== v) x[k] = next
    }
  }
  return x
}

function partstringsSync(x, field, partref) {
  if (typeof x === 'string' && PART_FIELDS.has(field) && x.startsWith('ppt/') && !x.includes('#')) {
    return partref(x)
  }
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) {
      const item = x[i]
      const next = partstringsSync(item, field, partref)
      if (next !== item) x[i] = next
    }
    return x
  }
  const keys = Object.keys(x)
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    if (k === 'sourceSlides') continue
    const v = x[k]
    const next = partstringsSync(v, k, partref)
    if (next !== v) x[k] = next
  }
  return x
}

function idsTransformSync(x, field, identity) {
  if (ID_FIELDS.has(field) && typeof x === 'string') return identity(x)
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) {
    const itemField = ID_FIELDS.has(field) ? field : ''
    for (let i = 0; i < x.length; i++) {
      const item = x[i]
      const next = idsTransformSync(item, itemField, identity)
      if (next !== item) x[i] = next
    }
    return x
  }
  const keys = Object.keys(x)
  if (DICTIONARY_FIELDS.has(field)) {
    const out = {}
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      const key = String(identity(k))
      out[key] = idsTransformSync(x[k], k, identity)
    }
    return out
  }
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = x[k]
    const next = idsTransformSync(v, k, identity)
    if (next !== v) x[k] = next
  }
  return x
}

function compactIdentityEntry(s, partids2) {
  if (typeof s === 'string') {
    const m = s.match(SOURCE_IDENTITY_RE)
    if (m && partids2.has(m[1])) return [partids2.get(m[1]), m[2], m[3]]
    const tc = s.match(TEXT_CONTEXT_IDENTITY_RE)
    if (tc && partids2.has(tc[1])) return [partids2.get(tc[1]), tc[2], tc[3], 'text-context']
  }
  return s
}

function resourceIndex(id) {
  if (typeof id !== 'string' || !RECORD_ID_RE.test(id))
    throw new TypeError('Invalid semantic graph resource identity')
  const index = Number(id.slice(7))
  if (!Number.isSafeInteger(index) || index < 0)
    throw new TypeError('Invalid semantic graph resource identity')
  return index
}

function compactPoolRecord(rid, rec, idCandidate, font_descriptors, font_desc_map) {
  if (rec.kind === 'font') {
    const { source, id, ...desc } = rec.value
    const sortedDesc = Object.fromEntries(
      Object.keys(desc)
        .sort()
        .map((k) => [k, desc[k]])
    )
    const key = JSON.stringify(sortedDesc)
    let descId = font_desc_map.get(key)
    if (descId === undefined) {
      descId = font_descriptors.length
      font_desc_map.set(key, descId)
      font_descriptors.push(sortedDesc)
    }
    return {
      kind: 'font',
      value: {
        ...(id === undefined ? {} : { id }),
        source,
        descriptorId: descId,
      },
    }
  }
  if (rec.kind === 'provenance') {
    return {
      kind: 'provenance',
      value: Object.fromEntries(
        Object.entries(rec.value).filter(([key, value]) => {
          if (key !== 'preconditionHash') return true
          const location = idCandidate.sourceLocations[rec.value.source?.textSourceId]
          return idCandidate.sourceParts[location?.part]?.preconditionHash !== value
        })
      ),
    }
  }
  return rec
}

function compactSemanticGraph(document) {
  if (!document || document.schemaVersion === 3) return document
  const candidate = cloneJsonPlainSync(document)

  // 1. Scopes
  const scopes = []
  const scopeIds = new Map()
  for (const style of Object.values(candidate.styles || {})) {
    if (style.kind === 'text-context') compactContextScopes(style.payload, scopes, scopeIds)
  }
  candidate.declarationScopes = scopes

  // 2. Parts & Locations
  const { parts, sources, hashes, loc } = createLocatorState(candidate)
  const transformed = transformLocatorsSync(candidate, null, hashes, loc)
  transformed.sourceParts = parts
  transformed.sourceLocations = sources

  // 3. Shape graphs & inventories
  const shapegraphs = []
  const shapeids = new Map()
  for (const style of Object.values(transformed.styles || {})) {
    if (style.kind !== 'text-context') continue
    const p = style.payload
    const graph = {}
    for (const [k, v] of Object.entries(p)) {
      if (!['schemaVersion', 'occurrenceId', 'hostSlidePartUri', 'relationships'].includes(k)) {
        graph[k] = v
      }
    }
    const key = JSON.stringify(graph)
    if (!shapeids.has(key)) {
      shapeids.set(key, shapegraphs.length)
      shapegraphs.push(graph)
    }
    style.payload = {
      schemaVersion: p.schemaVersion,
      occurrenceId: p.occurrenceId,
      hostSlidePartUri: p.hostSlidePartUri,
      relationships: p.relationships,
      shape: shapeids.get(key),
    }
  }

  function ownpart(rid, resourcesId) {
    const pool = transformed.styles[resourcesId]?.payload?.records
    const locId = pool?.[rid]?.value?.source?.textSourceId
    return locId !== undefined ? sources[locId]?.part : undefined
  }

  const inventories = []
  const inventoryids = new Map()
  for (const graph of shapegraphs) {
    for (const kind of ['fontRequests', 'provenance']) {
      const groups = []
      for (const rid of graph[kind] || []) {
        const owner = ownpart(rid, graph.resourcesId)
        if (groups.length && groups[groups.length - 1][0] === owner) {
          groups[groups.length - 1][1].push(rid)
        } else {
          groups.push([owner, [rid]])
        }
      }
      const refs = []
      for (const [owner, ids] of groups) {
        const key = `${kind}|${owner}|${ids.join(',')}`
        if (!inventoryids.has(key)) {
          inventoryids.set(key, inventories.length)
          inventories.push({
            kind,
            ...(owner !== undefined ? { ownerPart: owner } : {}),
            records: ids,
          })
        }
        refs.push(inventoryids.get(key))
      }
      graph[kind] = refs
    }
  }
  transformed.textInventories = inventories

  const newshapes = []
  const newshapeids = new Map()
  for (const style of Object.values(transformed.styles || {})) {
    if (style.kind !== 'text-context') continue
    const p = style.payload
    const shape = shapegraphs[p.shape]
    p.provenance = Array.isArray(shape.provenance) ? [...shape.provenance] : shape.provenance
    const value = { ...shape }
    delete value.provenance
    const key = JSON.stringify(value)
    if (!newshapeids.has(key)) {
      newshapeids.set(key, newshapes.length)
      newshapes.push(value)
    }
    p.shape = newshapeids.get(key)
  }
  transformed.textShapes = newshapes

  // 4. Lexical property values
  const lex = []
  const lexids = new Map()
  const lexcandidate = lexicalSync(transformed, lex, lexids)
  lexcandidate.typedPropertyValues = lex

  // 5. Source relationships
  const relationrecords = []
  const relationids = new Map()
  const relcandidate = relationsSync(lexcandidate, relationrecords, relationids)
  relcandidate.sourceRelationships = relationrecords

  // 6. Part URIs
  const parts2 = []
  const partids2 = new Map()
  function partref(s) {
    let id = partids2.get(s)
    if (id === undefined) {
      id = parts2.length
      partids2.set(s, id)
      parts2.push(s)
    }
    return { partId: id }
  }
  const pc = partstringsSync(relcandidate, '', partref)
  pc.partUris = parts2

  // 7. Identity catalog
  const identities = []
  const identityids = new Map()
  function identity(s) {
    let id = identityids.get(s)
    if (id === undefined) {
      id = identities.length
      identityids.set(s, id)
      identities.push(s)
    }
    return id
  }
  const idCandidate = idsTransformSync(pc, '', identity)

  const compact_ids = new Array(identities.length)
  for (let i = 0; i < identities.length; i++) {
    compact_ids[i] = compactIdentityEntry(identities[i], partids2)
  }

  // 8. Font descriptors and provenance in pool
  const font_descriptors = []
  const font_desc_map = new Map()
  for (const poolEntry of Object.values(idCandidate.styles || {})) {
    if (poolEntry.kind !== 'text-context-resources') continue
    const existingDescriptors = poolEntry.payload.fontDescriptors
    delete poolEntry.payload.fontDescriptors
    for (const rec of Object.values(poolEntry.payload.records)) {
      if (rec.kind === 'font' && rec.value.descriptorId !== undefined && existingDescriptors) {
        const desc = existingDescriptors[rec.value.descriptorId]
        delete rec.value.descriptorId
        Object.assign(rec.value, desc)
      }
    }
    const fpool_v2 = {}
    for (const [rid, rec] of Object.entries(poolEntry.payload.records)) {
      fpool_v2[rid] = compactPoolRecord(rid, rec, idCandidate, font_descriptors, font_desc_map)
    }
    poolEntry.payload.records = fpool_v2
  }

  idCandidate.schemaVersion = 3
  idCandidate.sourceIdentities = compact_ids
  idCandidate.fontDescriptors = font_descriptors
  idCandidate.partUris = parts2

  for (const scope of idCandidate.declarationScopes)
    scope.declaration = resourceIndex(scope.declaration)
  for (const inventory of idCandidate.textInventories)
    inventory.records = inventory.records.map(resourceIndex)
  for (const shape of idCandidate.textShapes) shape.theme = resourceIndex(shape.theme)

  return idCandidate
}

async function compactSemanticGraphAsync(document, { maybeYield, signal } = {}) {
  if (!document || document.schemaVersion === 3) return document
  const candidate = await cloneJsonPlainAsync(document, maybeYield, signal)

  // 1. Scopes
  const scopes = []
  const scopeIds = new Map()
  for (const style of Object.values(candidate.styles || {})) {
    if (style.kind !== 'text-context') continue
    if (maybeYield) await maybeYield(signal)
    compactContextScopes(style.payload, scopes, scopeIds)
  }
  candidate.declarationScopes = scopes

  // 2. Parts & Locations
  const { parts, sources, hashes, loc } = createLocatorState(candidate)

  async function transformLocatorsAsync(x, owner = null, depth = 0) {
    if (!x || typeof x !== 'object') return x
    if (depth >= 4) return transformLocatorsSync(x, owner, hashes, loc)
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const item = x[i]
        const next = await transformLocatorsAsync(item, owner, depth + 1)
        if (next !== item) x[i] = next
      }
      return x
    }
    const keys = Object.keys(x)
    if (
      keys.length === 3 &&
      Object.hasOwn(x, 'partUri') &&
      Object.hasOwn(x, 'preconditionHash') &&
      Object.hasOwn(x, 'componentLocator')
    ) {
      const { path, preconditionHash: _preconditionHash, ...extras } = x.componentLocator
      return loc(x.partUri, x.preconditionHash, path, extras)
    }
    if (
      keys.length === 2 &&
      Object.hasOwn(x, 'part') &&
      Object.hasOwn(x, 'path') &&
      hashes.has(x.part)
    ) {
      return { textSourceId: loc(x.part, hashes.get(x.part), sourcePath(x)).sourceId }
    }
    if (
      keys.length === 2 &&
      Object.hasOwn(x, 'path') &&
      Object.hasOwn(x, 'preconditionHash') &&
      owner
    ) {
      return { locatorId: loc(owner, x.preconditionHash, x.path).sourceId }
    }
    const own = (x.source && typeof x.source === 'object' && x.source.partUri) || owner
    for (let i = 0; i < keys.length; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const k = keys[i]
      const v = x[k]
      const next = await transformLocatorsAsync(v, own, depth + 1)
      if (next !== v) x[k] = next
    }
    return x
  }

  const transformed = await transformLocatorsAsync(candidate)
  transformed.sourceParts = parts
  transformed.sourceLocations = sources

  // 3. Shape graphs & inventories
  const shapegraphs = []
  const shapeids = new Map()
  for (const style of Object.values(transformed.styles || {})) {
    if (style.kind !== 'text-context') continue
    if (maybeYield) await maybeYield(signal)
    const p = style.payload
    const graph = {}
    for (const [k, v] of Object.entries(p)) {
      if (!['schemaVersion', 'occurrenceId', 'hostSlidePartUri', 'relationships'].includes(k)) {
        graph[k] = v
      }
    }
    const key = JSON.stringify(graph)
    if (!shapeids.has(key)) {
      shapeids.set(key, shapegraphs.length)
      shapegraphs.push(graph)
    }
    style.payload = {
      schemaVersion: p.schemaVersion,
      occurrenceId: p.occurrenceId,
      hostSlidePartUri: p.hostSlidePartUri,
      relationships: p.relationships,
      shape: shapeids.get(key),
    }
  }

  function ownpart(rid, resourcesId) {
    const pool = transformed.styles[resourcesId]?.payload?.records
    const locId = pool?.[rid]?.value?.source?.textSourceId
    return locId !== undefined ? sources[locId]?.part : undefined
  }

  const inventories = []
  const inventoryids = new Map()
  for (const graph of shapegraphs) {
    if (maybeYield) await maybeYield(signal)
    for (const kind of ['fontRequests', 'provenance']) {
      const groups = []
      for (const rid of graph[kind] || []) {
        const owner = ownpart(rid, graph.resourcesId)
        if (groups.length && groups[groups.length - 1][0] === owner) {
          groups[groups.length - 1][1].push(rid)
        } else {
          groups.push([owner, [rid]])
        }
      }
      const refs = []
      for (const [owner, ids] of groups) {
        const key = `${kind}|${owner}|${ids.join(',')}`
        if (!inventoryids.has(key)) {
          inventoryids.set(key, inventories.length)
          inventories.push({
            kind,
            ...(owner !== undefined ? { ownerPart: owner } : {}),
            records: ids,
          })
        }
        refs.push(inventoryids.get(key))
      }
      graph[kind] = refs
    }
  }
  transformed.textInventories = inventories

  const newshapes = []
  const newshapeids = new Map()
  for (const style of Object.values(transformed.styles || {})) {
    if (style.kind !== 'text-context') continue
    if (maybeYield) await maybeYield(signal)
    const p = style.payload
    const shape = shapegraphs[p.shape]
    p.provenance = Array.isArray(shape.provenance) ? [...shape.provenance] : shape.provenance
    const value = { ...shape }
    delete value.provenance
    const key = JSON.stringify(value)
    if (!newshapeids.has(key)) {
      newshapeids.set(key, newshapes.length)
      newshapes.push(value)
    }
    p.shape = newshapeids.get(key)
  }
  transformed.textShapes = newshapes

  // 4. Lexical property values
  const lex = []
  const lexids = new Map()
  async function lexicalAsync(x, depth = 0) {
    if (!x || typeof x !== 'object') return x
    if (depth >= 4) return lexicalSync(x, lex, lexids)
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const item = x[i]
        const next = await lexicalAsync(item, depth + 1)
        if (next !== item) x[i] = next
      }
      return x
    }
    const keys = Object.keys(x)
    for (let i = 0; i < keys.length; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const k = keys[i]
      const v = x[k]
      if (PROPERTY_FIELDS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) {
        const json = JSON.stringify(v)
        if (json.length > 15) {
          const key = `${k}|${json}`
          let id = lexids.get(key)
          if (id === undefined) {
            id = lex.length
            lexids.set(key, id)
            lex.push({ kind: k, value: v })
          }
          x[k] = { valueId: id }
          continue
        }
      }
      const next = await lexicalAsync(v, depth + 1)
      if (next !== v) x[k] = next
    }
    return x
  }

  const lexcandidate = await lexicalAsync(transformed)
  lexcandidate.typedPropertyValues = lex

  // 5. Source relationships
  const relationrecords = []
  const relationids = new Map()
  async function relationsAsync(x, depth = 0) {
    if (!x || typeof x !== 'object') return x
    if (depth >= 4) return relationsSync(x, relationrecords, relationids)
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const item = x[i]
        const next = await relationsAsync(item, depth + 1)
        if (next !== item) x[i] = next
      }
      return x
    }
    const keys = Object.keys(x)
    for (let i = 0; i < keys.length; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const k = keys[i]
      const v = x[k]
      if ((k === 'edges' || k === 'relationships') && Array.isArray(v)) {
        for (let j = 0; j < v.length; j++) {
          const edge = v[j]
          const key = `${k}|${JSON.stringify(edge)}`
          let id = relationids.get(key)
          if (id === undefined) {
            id = relationrecords.length
            relationids.set(key, id)
            relationrecords.push({ kind: k, value: edge })
          }
          v[j] = id
        }
      } else {
        const next = await relationsAsync(v, depth + 1)
        if (next !== v) x[k] = next
      }
    }
    return x
  }

  const relcandidate = await relationsAsync(lexcandidate)
  relcandidate.sourceRelationships = relationrecords

  // 6. Part URIs
  const parts2 = []
  const partids2 = new Map()
  function partref(s) {
    let id = partids2.get(s)
    if (id === undefined) {
      id = parts2.length
      partids2.set(s, id)
      parts2.push(s)
    }
    return { partId: id }
  }

  async function partstringsAsync(x, field = '', depth = 0) {
    if (
      typeof x === 'string' &&
      PART_FIELDS.has(field) &&
      x.startsWith('ppt/') &&
      !x.includes('#')
    ) {
      return partref(x)
    }
    if (!x || typeof x !== 'object') return x
    if (depth >= 4) return partstringsSync(x, field, partref)
    if (Array.isArray(x)) {
      for (let i = 0; i < x.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const item = x[i]
        const next = await partstringsAsync(item, field, depth + 1)
        if (next !== item) x[i] = next
      }
      return x
    }
    const keys = Object.keys(x)
    for (let i = 0; i < keys.length; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const k = keys[i]
      if (k === 'sourceSlides') continue
      const v = x[k]
      const next = await partstringsAsync(v, k, depth + 1)
      if (next !== v) x[k] = next
    }
    return x
  }

  const pc = await partstringsAsync(relcandidate)
  pc.partUris = parts2

  // 7. Identity catalog
  const identities = []
  const identityids = new Map()
  function identity(s) {
    let id = identityids.get(s)
    if (id === undefined) {
      id = identities.length
      identityids.set(s, id)
      identities.push(s)
    }
    return id
  }

  async function idsTransformAsync(x, field = '', depth = 0) {
    if (ID_FIELDS.has(field) && typeof x === 'string') return identity(x)
    if (!x || typeof x !== 'object') return x
    if (depth >= 4) return idsTransformSync(x, field, identity)
    if (Array.isArray(x)) {
      const itemField = ID_FIELDS.has(field) ? field : ''
      for (let i = 0; i < x.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const item = x[i]
        const next = await idsTransformAsync(item, itemField, depth + 1)
        if (next !== item) x[i] = next
      }
      return x
    }
    const keys = Object.keys(x)
    if (DICTIONARY_FIELDS.has(field)) {
      const out = {}
      for (let i = 0; i < keys.length; i++) {
        if (maybeYield && (i & 31) === 0) await maybeYield(signal)
        const k = keys[i]
        const key = String(identity(k))
        out[key] = await idsTransformAsync(x[k], k, depth + 1)
      }
      return out
    }
    for (let i = 0; i < keys.length; i++) {
      if (maybeYield && (i & 31) === 0) await maybeYield(signal)
      const k = keys[i]
      const v = x[k]
      const next = await idsTransformAsync(v, k, depth + 1)
      if (next !== v) x[k] = next
    }
    return x
  }

  const idCandidate = await idsTransformAsync(pc)

  const compact_ids = new Array(identities.length)
  for (let i = 0; i < identities.length; i++) {
    if (maybeYield && (i & 127) === 0) await maybeYield(signal)
    compact_ids[i] = compactIdentityEntry(identities[i], partids2)
  }

  // 8. Font descriptors and provenance in pool
  const font_descriptors = []
  const font_desc_map = new Map()
  for (const poolEntry of Object.values(idCandidate.styles || {})) {
    if (poolEntry.kind !== 'text-context-resources') continue
    const existingDescriptors = poolEntry.payload.fontDescriptors
    delete poolEntry.payload.fontDescriptors
    let count = 0
    for (const rec of Object.values(poolEntry.payload.records)) {
      if (maybeYield && (count++ & 63) === 0) await maybeYield(signal)
      if (rec.kind === 'font' && rec.value.descriptorId !== undefined && existingDescriptors) {
        const desc = existingDescriptors[rec.value.descriptorId]
        delete rec.value.descriptorId
        Object.assign(rec.value, desc)
      }
    }
    const fpool_v2 = {}
    count = 0
    for (const [rid, rec] of Object.entries(poolEntry.payload.records)) {
      if (maybeYield && (count++ & 63) === 0) await maybeYield(signal)
      fpool_v2[rid] = compactPoolRecord(rid, rec, idCandidate, font_descriptors, font_desc_map)
    }
    poolEntry.payload.records = fpool_v2
  }

  idCandidate.schemaVersion = 3
  idCandidate.sourceIdentities = compact_ids
  idCandidate.fontDescriptors = font_descriptors
  idCandidate.partUris = parts2

  for (let i = 0; i < idCandidate.declarationScopes.length; i++) {
    if (maybeYield && (i & 255) === 0) await maybeYield(signal)
    idCandidate.declarationScopes[i].declaration = resourceIndex(
      idCandidate.declarationScopes[i].declaration
    )
  }
  for (let i = 0; i < idCandidate.textInventories.length; i++) {
    if (maybeYield && (i & 127) === 0) await maybeYield(signal)
    idCandidate.textInventories[i].records =
      idCandidate.textInventories[i].records.map(resourceIndex)
  }
  for (let i = 0; i < idCandidate.textShapes.length; i++) {
    if (maybeYield && (i & 127) === 0) await maybeYield(signal)
    idCandidate.textShapes[i].theme = resourceIndex(idCandidate.textShapes[i].theme)
  }

  return idCandidate
}

module.exports = { compactSemanticGraph, compactSemanticGraphAsync }
