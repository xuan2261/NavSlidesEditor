const { jsonStringByteLength } = require('./pptx-semantic-clone-metrics.js')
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
  'baseStyleId',
])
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
const CATALOGS = [
  'partUris',
  'sourceParts',
  'sourceLocations',
  'sourceIdentities',
  'typedPropertyValues',
  'sourceRelationships',
  'fontDescriptors',
  'declarationScopes',
  'textShapes',
  'textInventories',
]
const dictionaryKinds = new Set(['definitions', 'instances', 'styles', 'components'])
const indices = new WeakMap()
// Representation-only wire membership, never a validation/admission receipt.
// Dictionary ownership includes its records; freezing/certification alone is not proof.
const wireMembershipIndices = new WeakMap()
function wireMembershipIndex(dictionary) {
  if (!isCheckedImmutableSemanticValue(dictionary)) return null
  let index = wireMembershipIndices.get(dictionary)
  if (!index) {
    index = { keys: Object.freeze(Object.keys(dictionary)), kinds: null }
    wireMembershipIndices.set(dictionary, index)
  }
  return index
}
function wireKindKeys(dictionary, index, kind) {
  if (!index.kinds) {
    const kinds = new Map()
    for (const key of index.keys) {
      const wire = dictionary[key]
      if (!wire) continue
      const bucket = kinds.get(wire.kind)
      if (bucket) bucket.push(key)
      else kinds.set(wire.kind, [key])
    }
    for (const bucket of kinds.values()) Object.freeze(bucket)
    index.kinds = kinds
  }
  return index.kinds.get(kind) || EMPTY_WIRE_KEYS
}
const EMPTY_WIRE_KEYS = Object.freeze([])
const decodedRecords = new WeakMap()
const decodedResources = new WeakMap()
const certifiedImmutableDocuments = new WeakSet()
// Decode receipts are representation-only, never semantic admission. Require
// an immutable root and the complete checked catalog tuple: certification alone
// cannot prove catalog ownership. Root identity fixes all dependencies (including
// styles/resource pools); a replacement catalog therefore gets a fresh cache.
const decodeCacheRoots = new WeakSet()
function canCacheDecode(document) {
  if (decodeCacheRoots.has(document)) return true
  if (
    !(isCheckedImmutableSemanticValue(document) || certifiedImmutableDocuments.has(document)) ||
    !CATALOGS.every((field) => isCheckedImmutableSemanticValue(document[field]))
  )
    return false
  decodeCacheRoots.add(document)
  return true
}
// Producer provenance, not validation authority. No public setter exists.
const semanticPredecessors = new WeakMap()
function semanticRecordPredecessor(document) {
  if (!isCertifiedSemanticDocument(document)) return undefined
  const provenance = semanticPredecessors.get(document)
  const previous = provenance?.previous.deref()
  // A missing/collected predecessor disables incremental indexing. Only this
  // detached, frozen read result owns the resolved root, never stored lineage.
  return previous ? Object.freeze({ previous, instanceIds: provenance.instanceIds }) : undefined
}
function rememberPredecessor(next, previous, changedInstanceIds) {
  // Never replace weak lineage with a strong history chain on older runtimes.
  if (typeof WeakRef !== 'function') return
  const instanceIds = changedInstanceIds.map((id) => {
    const key = previous.schemaVersion === 3 ? String(recordKey(previous, id)) : id
    return previous.schemaVersion === 3 && /^(0|[1-9]\d*)$/.test(key)
      ? semanticIdentity(previous, Number(key))
      : key
  })
  semanticPredecessors.set(
    next,
    Object.freeze({ previous: new WeakRef(previous), instanceIds: Object.freeze(instanceIds) })
  )
}
// Only roots allocated and recursively frozen by the checked clone qualify.
// This proof grants no successful-normalization status or decode success receipt.
const immutableCloneRoots = new WeakSet()
// Read-only handoff: only a fully successful checked allocation publishes metrics.
const cloneMetrics = new WeakMap()
function checkedCloneBudgetMetrics(value) {
  return value !== null && typeof value === 'object' ? cloneMetrics.get(value) : undefined
}
function safeSemanticJsonDispatch(fail) {
  if (
    Object.getPrototypeOf(Object.prototype) !== null ||
    Object.getPrototypeOf(Array.prototype) !== Object.prototype
  ) {
    fail('Unsafe semantic JSON dispatch')
  }
  for (const proto of [Object.prototype, Array.prototype]) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'toJSON')
    if (desc && (!('value' in desc) || typeof desc.value === 'function')) {
      fail('Unsafe semantic JSON dispatch')
    }
  }
}
const AUTHORITY_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'sourceAuthority',
  'sourceRef',
  'sourceMap',
  'packagePath',
  'originalPath',
  'packageRevisionId',
  'aggregateGeneration',
  'fencingEpoch',
  'adapterQualified',
  'transactionEligible',
  'level4Promoted',
  'controlCapabilityHash',
  'capabilityHash',
])

// Transfer representation caches only: no certification or admission receipts.
function transferPredecessorDecodeCaches(document, previous) {
  if (
    document === previous ||
    !isCheckedImmutableSemanticValue(previous) ||
    document.schemaVersion !== previous.schemaVersion ||
    document.styles !== previous.styles ||
    !CATALOGS.every((field) => document[field] === previous[field])
  )
    return
  const records = decodedRecords.get(previous)
  if (records) {
    const retained = new Map()
    for (const [cacheKey, value] of records) {
      const separator = cacheKey.indexOf(':')
      const kind = cacheKey.slice(0, separator)
      const key = cacheKey.slice(separator + 1)
      if (
        Object.prototype.hasOwnProperty.call(document[kind] || {}, key) &&
        document[kind][key] === previous[kind]?.[key]
      )
        retained.set(cacheKey, value)
    }
    decodedRecords.set(document, retained)
  }
  if (decodedResources.has(previous)) decodedResources.set(document, decodedResources.get(previous))
  if (indices.has(previous)) indices.set(document, indices.get(previous))
}

function cloneImmutableSemanticDocument(input, limits, ErrorType = TypeError, predecessor) {
  function fail(message) {
    throw new ErrorType(message)
  }
  safeSemanticJsonDispatch(fail)
  let nodes = 0
  const maxNodes = limits.maxInstances + limits.maxComponents * 10
  const ancestors = new Set()
  const allocatedNodes = []
  const allocatedMetrics = []
  let outNodeCount = 0
  let outMaxDepth = 0
  let outMaxArrayLength = 0
  let outJsonBytes = 0
  let outMeasured = true

  function clone(value, depth = 0, candidate) {
    let isOwned = false
    if (value !== null && typeof value === 'object') {
      if (ancestors.has(value)) fail('Semantic content cycle')
      const r = cloneMetrics.get(value)
      if (r !== undefined) {
        isOwned = true
        if (
          depth + r.maxRelativeDepth <= limits.maxDepth &&
          nodes + r.nodeCount <= maxNodes &&
          r.maxArrayLength <= limits.maxComponents
        ) {
          nodes += r.nodeCount
          outNodeCount = r.nodeCount
          outMaxDepth = r.maxRelativeDepth
          outMaxArrayLength = r.maxArrayLength
          outJsonBytes = r.jsonBytes
          outMeasured = true
          return value
        }
      } else {
        isOwned = immutableCloneRoots.has(value)
      }
    }
    if (depth > limits.maxDepth || ++nodes > maxNodes) {
      fail('Semantic data budget exceeded')
    }
    if (value === null) {
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = 4
      outMeasured = true
      return null
    }
    if (typeof value === 'boolean') {
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = value ? 4 : 5
      outMeasured = true
      return value
    }
    if (typeof value === 'string') {
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = jsonStringByteLength(value)
      outMeasured = true
      return value
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail('Invalid numeric value in semantic data/transform')
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = String(value).length
      outMeasured = true
      return value
    }
    if (!value || typeof value !== 'object') fail('Semantic content must be JSON data')
    const array = Array.isArray(value)
    const rawKeys = Reflect.ownKeys(value)
    if (array) {
      if (value.length > limits.maxComponents) fail('Semantic array budget exceeded')
      if (rawKeys.length !== value.length + 1) fail('Invalid sparse semantic array')
    } else {
      const prototype = Object.getPrototypeOf(value)
      if (prototype !== Object.prototype && prototype !== null) {
        fail('Semantic content must be a plain data record')
      }
    }
    ancestors.add(value)
    let candidateKeys = null
    let equal = false
    if (!isOwned) {
      // Candidates are exclusively checked-owned allocations. Still inspect every
      // raw descriptor and recurse before deciding equivalence (including key order).
      if (!isCheckedImmutableSemanticValue(candidate) || Array.isArray(candidate) !== array) {
        candidate = undefined
      } else {
        candidateKeys = Object.keys(candidate)
        if (array) {
          equal = value.length === candidateKeys.length
        } else if (rawKeys.length === candidateKeys.length) {
          equal = true
          for (let i = 0; i < rawKeys.length; i++) {
            if (rawKeys[i] !== candidateKeys[i]) {
              equal = false
              break
            }
          }
        }
      }
    }
    let result = isOwned || equal ? undefined : array ? [] : {}
    let nodeCount = 1
    let maxRelativeDepth = 0
    let maxArrayLength = array ? value.length : 0
    let jsonBytes = 2
    let measured = !isOwned
    let entries = 0
    for (let i = 0; i < rawKeys.length; i++) {
      const key = rawKeys[i]
      if (array && key === 'length') continue
      if (typeof key !== 'string' || AUTHORITY_KEYS.has(key))
        fail('Forbidden semantic authority key')
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      if (!descriptor || !('value' in descriptor) || !descriptor.enumerable) {
        fail('Semantic content must use enumerable data property')
      }
      if (array) {
        const index = Number(key)
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= value.length ||
          String(index) !== key
        ) {
          fail('Invalid semantic array key')
        }
      }
      const child = clone(descriptor.value, depth + 1, candidate ? candidate[key] : undefined)
      if (!isOwned) {
        if (equal && !Object.is(child, candidate[key])) {
          equal = false
          result = array ? [] : {}
          for (let index = 0; index < entries; index++) {
            const k = array ? index : candidateKeys[index]
            result[k] = candidate[k]
          }
        }
        if (result) result[key] = child
      }
      // An owned survivor of an earlier failed allocation has no receipt yet.
      // Keep ownership, but let the budget helper measure it via its fallback.
      if (!outMeasured) measured = false
      else if (measured) {
        nodeCount += outNodeCount
        const childDepth = 1 + outMaxDepth
        if (childDepth > maxRelativeDepth) maxRelativeDepth = childDepth
        if (outMaxArrayLength > maxArrayLength) maxArrayLength = outMaxArrayLength
        jsonBytes += outJsonBytes + (array ? 0 : jsonStringByteLength(key) + 1)
      }
      if (entries++) jsonBytes++
    }
    ancestors.delete(value)
    if (isOwned) {
      outMeasured = false
      return value
    }
    if (equal) {
      const m = cloneMetrics.get(candidate)
      if (m) {
        outNodeCount = m.nodeCount
        outMaxDepth = m.maxRelativeDepth
        outMaxArrayLength = m.maxArrayLength
        outJsonBytes = m.jsonBytes
        outMeasured = true
      } else {
        outMeasured = false
      }
      return candidate
    }
    const frozen = Object.freeze(result)
    allocatedNodes.push(frozen)
    if (measured) {
      allocatedMetrics.push(
        Object.freeze({
          nodeCount,
          maxRelativeDepth,
          maxArrayLength,
          jsonBytes,
        })
      )
      outNodeCount = nodeCount
      outMaxDepth = maxRelativeDepth
      outMaxArrayLength = maxArrayLength
      outJsonBytes = jsonBytes
      outMeasured = true
    } else {
      allocatedMetrics.push(undefined)
      outMeasured = false
    }
    return frozen
  }

  let document
  try {
    document = clone(
      input,
      0,
      isCheckedImmutableSemanticValue(predecessor) ? predecessor : undefined
    )
    for (let i = 0; i < allocatedNodes.length; i++) {
      const node = allocatedNodes[i]
      const m = allocatedMetrics[i]
      if (m) cloneMetrics.set(node, m)
      else immutableCloneRoots.add(node)
    }
  } catch (error) {
    for (let i = 0; i < allocatedNodes.length; i++) immutableCloneRoots.add(allocatedNodes[i])
    throw error
  }
  if (document && typeof document === 'object') {
    if (decodedRecords.has(input)) decodedRecords.set(document, decodedRecords.get(input))
    if (decodedResources.has(input)) decodedResources.set(document, decodedResources.get(input))
    if (indices.has(input)) indices.set(document, indices.get(input))
    // The checked clone preserves all enumerable JSON values exactly. Transfer
    // IDs only, never caller patch record references or validation authority.
    if (semanticPredecessors.has(input))
      semanticPredecessors.set(document, semanticPredecessors.get(input))
    transferPredecessorDecodeCaches(document, predecessor)
  }
  return document
}

async function cloneImmutableSemanticDocumentAsync(
  input,
  limits,
  ErrorType = TypeError,
  predecessor,
  { maybeYield, signal } = {}
) {
  function fail(message) {
    throw new ErrorType(message)
  }
  safeSemanticJsonDispatch(fail)
  let nodes = 0
  const maxNodes = limits.maxInstances + limits.maxComponents * 10
  const ancestors = new Set()
  const allocatedNodes = []
  const allocatedMetrics = []
  const stack = []
  let outValue
  let outNodeCount = 0
  let outMaxDepth = 0
  let outMaxArrayLength = 0
  let outJsonBytes = 0
  let outMeasured = true

  function enter(value, depth, candidate) {
    let isOwned = false
    if (value !== null && typeof value === 'object') {
      if (ancestors.has(value)) fail('Semantic content cycle')
      const r = cloneMetrics.get(value)
      if (r !== undefined) {
        isOwned = true
        if (
          depth + r.maxRelativeDepth <= limits.maxDepth &&
          nodes + r.nodeCount <= maxNodes &&
          r.maxArrayLength <= limits.maxComponents
        ) {
          nodes += r.nodeCount
          outValue = value
          outNodeCount = r.nodeCount
          outMaxDepth = r.maxRelativeDepth
          outMaxArrayLength = r.maxArrayLength
          outJsonBytes = r.jsonBytes
          outMeasured = true
          return true
        }
      } else {
        isOwned = immutableCloneRoots.has(value)
      }
    }
    if (depth > limits.maxDepth || ++nodes > maxNodes) {
      fail('Semantic data budget exceeded')
    }
    if (value === null) {
      outValue = null
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = 4
      outMeasured = true
      return true
    }
    if (typeof value === 'boolean') {
      outValue = value
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = value ? 4 : 5
      outMeasured = true
      return true
    }
    if (typeof value === 'string') {
      outValue = value
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = jsonStringByteLength(value)
      outMeasured = true
      return true
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail('Invalid numeric value in semantic data/transform')
      outValue = value
      outNodeCount = 1
      outMaxDepth = 0
      outMaxArrayLength = 0
      outJsonBytes = String(value).length
      outMeasured = true
      return true
    }
    if (!value || typeof value !== 'object') fail('Semantic content must be JSON data')
    const array = Array.isArray(value)
    const rawKeys = Reflect.ownKeys(value)
    if (array) {
      if (value.length > limits.maxComponents) fail('Semantic array budget exceeded')
      if (rawKeys.length !== value.length + 1) fail('Invalid sparse semantic array')
    } else {
      const prototype = Object.getPrototypeOf(value)
      if (prototype !== Object.prototype && prototype !== null) {
        fail('Semantic content must be a plain data record')
      }
    }
    ancestors.add(value)
    let candidateKeys = null
    let equal = false
    if (!isOwned) {
      if (!isCheckedImmutableSemanticValue(candidate) || Array.isArray(candidate) !== array) {
        candidate = undefined
      } else {
        candidateKeys = Object.keys(candidate)
        if (array) {
          equal = value.length === candidateKeys.length
        } else if (rawKeys.length === candidateKeys.length) {
          equal = true
          for (let i = 0; i < rawKeys.length; i++) {
            if (rawKeys[i] !== candidateKeys[i]) {
              equal = false
              break
            }
          }
        }
      }
    }
    stack.push({
      value,
      depth,
      array,
      owned: isOwned,
      candidate,
      candidateKeys,
      rawKeys,
      keyIndex: 0,
      equal,
      result: isOwned || equal ? undefined : array ? [] : {},
      nodeCount: 1,
      maxRelativeDepth: 0,
      maxArrayLength: array ? value.length : 0,
      jsonBytes: 2,
      measured: !isOwned,
      entries: 0,
      pendingKey: null,
    })
    return false
  }

  function applyChild(parent) {
    const key = parent.pendingKey
    parent.pendingKey = null
    const child = outValue
    if (!parent.owned) {
      if (parent.equal && !Object.is(child, parent.candidate[key])) {
        parent.equal = false
        parent.result = parent.array ? [] : {}
        for (let index = 0; index < parent.entries; index++) {
          const k = parent.array ? index : parent.candidateKeys[index]
          parent.result[k] = parent.candidate[k]
        }
      }
      if (parent.result) parent.result[key] = child
    }
    if (!outMeasured) parent.measured = false
    else if (parent.measured) {
      parent.nodeCount += outNodeCount
      const childDepth = 1 + outMaxDepth
      if (childDepth > parent.maxRelativeDepth) parent.maxRelativeDepth = childDepth
      if (outMaxArrayLength > parent.maxArrayLength) parent.maxArrayLength = outMaxArrayLength
      parent.jsonBytes += outJsonBytes + (parent.array ? 0 : jsonStringByteLength(key) + 1)
    }
    if (parent.entries++) parent.jsonBytes++
  }

  let document
  try {
    if (enter(input, 0, isCheckedImmutableSemanticValue(predecessor) ? predecessor : undefined)) {
      document = outValue
    } else {
      while (stack.length) {
        const frame = stack[stack.length - 1]
        if (frame.keyIndex >= frame.rawKeys.length) {
          ancestors.delete(frame.value)
          stack.pop()
          if (frame.owned) {
            outValue = frame.value
            outMeasured = false
          } else if (frame.equal) {
            outValue = frame.candidate
            const m = cloneMetrics.get(outValue)
            if (m) {
              outNodeCount = m.nodeCount
              outMaxDepth = m.maxRelativeDepth
              outMaxArrayLength = m.maxArrayLength
              outJsonBytes = m.jsonBytes
              outMeasured = true
            } else {
              outMeasured = false
            }
          } else {
            const frozen = Object.freeze(frame.result)
            allocatedNodes.push(frozen)
            if (frame.measured) {
              allocatedMetrics.push(
                Object.freeze({
                  nodeCount: frame.nodeCount,
                  maxRelativeDepth: frame.maxRelativeDepth,
                  maxArrayLength: frame.maxArrayLength,
                  jsonBytes: frame.jsonBytes,
                })
              )
              outNodeCount = frame.nodeCount
              outMaxDepth = frame.maxRelativeDepth
              outMaxArrayLength = frame.maxArrayLength
              outJsonBytes = frame.jsonBytes
              outMeasured = true
            } else {
              allocatedMetrics.push(undefined)
              outMeasured = false
            }
            outValue = frozen
          }
          if (stack.length) {
            applyChild(stack[stack.length - 1])
          } else {
            document = outValue
          }
          if (maybeYield && (nodes & 1023) === 0) await maybeYield(signal)
          continue
        }
        const key = frame.rawKeys[frame.keyIndex++]
        if (frame.array && key === 'length') continue
        if (typeof key !== 'string' || AUTHORITY_KEYS.has(key)) {
          fail('Forbidden semantic authority key')
        }
        const descriptor = Object.getOwnPropertyDescriptor(frame.value, key)
        if (!descriptor || !('value' in descriptor) || !descriptor.enumerable) {
          fail('Semantic content must use enumerable data property')
        }
        if (frame.array) {
          const index = Number(key)
          if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= frame.value.length ||
            String(index) !== key
          ) {
            fail('Invalid semantic array key')
          }
        }
        frame.pendingKey = key
        const prevNodes = nodes
        if (
          enter(
            descriptor.value,
            frame.depth + 1,
            frame.candidate ? frame.candidate[key] : undefined
          )
        ) {
          applyChild(frame)
        }
        if (maybeYield && prevNodes >> 10 !== nodes >> 10) await maybeYield(signal)
      }
    }
    for (let i = 0; i < allocatedNodes.length; i++) {
      const node = allocatedNodes[i]
      const m = allocatedMetrics[i]
      if (m) cloneMetrics.set(node, m)
      else immutableCloneRoots.add(node)
      if (maybeYield && (i & 4095) === 4095) await maybeYield(signal)
    }
  } catch (error) {
    for (let i = 0; i < allocatedNodes.length; i++) {
      if (!cloneMetrics.has(allocatedNodes[i])) immutableCloneRoots.add(allocatedNodes[i])
    }
    throw error
  }
  if (document && typeof document === 'object') {
    if (decodedRecords.has(input)) decodedRecords.set(document, decodedRecords.get(input))
    if (decodedResources.has(input)) decodedResources.set(document, decodedResources.get(input))
    if (indices.has(input)) indices.set(document, indices.get(input))
    if (semanticPredecessors.has(input)) {
      semanticPredecessors.set(document, semanticPredecessors.get(input))
    }
    transferPredecessorDecodeCaches(document, predecessor)
  }
  return document
}

function isDeeplyFrozen(value, seen = new Set()) {
  if (!value || typeof value !== 'object') return true
  if (!Object.isFrozen(value)) return false
  if (seen.has(value)) return true
  seen.add(value)
  const proto = Object.getPrototypeOf(value)
  if (proto !== null && proto !== Object.prototype && proto !== Array.prototype) {
    return false
  }
  const descriptors = Object.getOwnPropertyDescriptors(value)
  for (const key of Reflect.ownKeys(descriptors)) {
    const desc = descriptors[key]
    if (desc) {
      if (desc.get || desc.set) return false
      if (desc.value && typeof desc.value === 'object') {
        if (!isDeeplyFrozen(desc.value, seen)) return false
      }
    }
  }
  return true
}

function certifyImmutableSemanticDocument(document) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    throw new TypeError('Invalid semantic document: expected plain document object')
  }
  if (certifiedImmutableDocuments.has(document)) {
    return document
  }
  if (!isCheckedImmutableSemanticValue(document) && !isDeeplyFrozen(document)) {
    throw new TypeError('Cannot certify mutable or shallow-frozen semantic document as immutable')
  }
  certifiedImmutableDocuments.add(document)
  return document
}

function isCheckedImmutableSemanticValue(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    (cloneMetrics.has(value) || immutableCloneRoots.has(value))
  )
}

function isCertifiedSemanticDocument(document) {
  return (
    document !== null && typeof document === 'object' && certifiedImmutableDocuments.has(document)
  )
}
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const textEncoder = new TextEncoder()
const bytes = (value) => {
  if (typeof value === 'string') return jsonStringByteLength(value)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).length
  if (value === true) return 4
  if (value === false) return 5
  if (value === null) return 4
  // Keep actual JSON dispatch for containers and unsupported primitives.
  const json = JSON.stringify(value)
  return typeof Buffer !== 'undefined'
    ? Buffer.byteLength(json, 'utf8')
    : textEncoder.encode(json).byteLength
}
function invalid(message) {
  throw new TypeError(`Invalid semantic graph: ${message}`)
}
function at(values, index, name) {
  if (!Array.isArray(values) || !Number.isSafeInteger(index) || index < 0 || index >= values.length)
    invalid(`${name} reference`)
  return values[index]
}
// Structural success is separate from whole-document semantic admission. The
// validator reads schemaVersion and these catalogs only (including the three
// source/scope catalogs). Its scope-depth cap is a fixed 256, not a caller limit.
// A weak identity trie retains no raw document or replaceable catalog roots.
const graphStructureReceipts = new WeakMap()
function graphReceiptSlot(document) {
  const roots = CATALOGS.map((field) => document[field])
  if (!roots.every(isCheckedImmutableSemanticValue)) return null
  let slots = graphStructureReceipts
  for (const root of roots) {
    let next = slots.get(root)
    if (!next) slots.set(root, (next = new WeakMap()))
    slots = next
  }
  // schemaVersion is exactly 3 here; use the final checked root as the leaf key.
  return { slots, key: roots[roots.length - 1] }
}
function validateGraphStructure(document) {
  if (!document || document.schemaVersion !== 3) return
  const receipt = graphReceiptSlot(document)
  if (receipt?.slots.has(receipt.key)) return
  for (const catalog of CATALOGS) {
    if (!Array.isArray(document[catalog])) invalid(`Invalid semantic ${catalog} catalog`)
  }
  for (const part of document.sourceParts) {
    if (!part || typeof part !== 'object' || Array.isArray(part)) invalid('sourceParts entry')
    if (
      !part.partUri ||
      typeof part.partUri !== 'object' ||
      !Number.isSafeInteger(part.partUri.partId)
    )
      invalid('sourceParts partUri')
    at(document.partUris, part.partUri.partId, 'part URI')
    if (typeof part.preconditionHash !== 'string' || !/^[a-f0-9]{64}$/.test(part.preconditionHash))
      invalid('sourceParts preconditionHash')
  }
  for (const loc of document.sourceLocations) {
    if (!loc || typeof loc !== 'object' || Array.isArray(loc)) invalid('sourceLocations entry')
    at(document.sourceParts, loc.part, 'source part')
    if (
      !Array.isArray(loc.path) ||
      !loc.path.length ||
      loc.path.some((n) => !Number.isSafeInteger(n) || n < 0)
    )
      invalid('sourceLocations path')
  }
  for (const scope of document.declarationScopes) {
    if (!scope || typeof scope !== 'object' || Array.isArray(scope))
      invalid('declarationScopes entry')
    if (scope.parent !== null && scope.parent !== undefined) {
      if (
        !Number.isSafeInteger(scope.parent) ||
        scope.parent < 0 ||
        scope.parent >= document.declarationScopes.length ||
        !document.declarationScopes[scope.parent]
      ) {
        invalid('Dangling declaration scope parent')
      }
    }
  }

  for (let i = 0; i < document.declarationScopes.length; i++) {
    let p = document.declarationScopes[i].parent
    let d = 0
    const path = new Set([i])
    while (p !== null && p !== undefined) {
      if (path.has(p) || ++d > 256) invalid('Semantic scope cycle/depth exceeded')
      path.add(p)
      p = document.declarationScopes[p].parent
    }
  }
  // Neither clone ownership nor certification alone grants this receipt.
  if (receipt) receipt.slots.set(receipt.key, true)
}
// A raw Object.freeze is only shallow. Keep this transitive proof private and
// separate from checked-clone ownership (and successful validation receipts).
const deeplyFrozenValues = new WeakSet()
const ownedDecodedValues = new WeakSet()
function freezeDecoded(value) {
  if (!value || typeof value !== 'object') return value
  if (
    ownedDecodedValues.has(value) ||
    isCheckedImmutableSemanticValue(value) ||
    deeplyFrozenValues.has(value)
  ) {
    return value
  }
  let owned = true
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (!(i in value)) continue
      const child = freezeDecoded(value[i])
      if (child !== null && typeof child === 'object' && !ownedDecodedValues.has(child)) {
        owned = false
      }
    }
  } else {
    const keys = Object.keys(value)
    for (let i = 0; i < keys.length; i++) {
      const child = freezeDecoded(value[keys[i]])
      if (child !== null && typeof child === 'object' && !ownedDecodedValues.has(child)) {
        owned = false
      }
    }
  }
  Object.freeze(value)
  if (owned) ownedDecodedValues.add(value)
  else deeplyFrozenValues.add(value)
  return value
}
function isOwnedDecodedSemanticValue(value) {
  return value !== null && typeof value === 'object' && ownedDecodedValues.has(value)
}
function freeze(value, ancestors = new Set(), decoded = false) {
  if (!value || typeof value !== 'object') return value
  // Frozen/checked membership never upgrades a raw value to decoder ownership;
  // previously proved decoder descendants already retain their private receipt.
  if (
    isCheckedImmutableSemanticValue(value) ||
    ownedDecodedValues.has(value) ||
    deeplyFrozenValues.has(value)
  ) {
    return value
  }
  if (ancestors.has(value)) invalid('Semantic content cycle')
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== null && prototype !== Object.prototype && prototype !== Array.prototype) {
    invalid('Semantic content must be a plain data record')
  }
  ancestors.add(value)
  // Freeze first so proxy descriptor invariants apply, and inspect descriptors
  // rather than reading properties: getter results are not owned data.
  Object.freeze(value)
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) {
      invalid('Semantic content must use data properties')
    }
    freeze(descriptor.value, ancestors, decoded)
  }
  ancestors.delete(value)
  deeplyFrozenValues.add(value)
  return value
}
function semanticIdentity(document, reference) {
  if (typeof reference === 'string') return reference
  if (document?.schemaVersion !== 3 || !Number.isSafeInteger(reference) || reference < 0)
    return undefined
  const value = document.sourceIdentities?.[reference]
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return undefined
  if (value.length === 3) {
    const part = document.partUris?.[value[0]]
    return typeof part === 'string' ? `${part}#${value[1]}:${value[2]}` : undefined
  }
  if (value.length === 4 && value[3] === 'text-context') {
    const part = document.partUris?.[value[0]]
    return typeof part === 'string' ? `text-context:${part}#${value[1]}:${value[2]}` : undefined
  }
  return undefined
}
function indexFor(document) {
  let index = indices.get(document)
  if (!index) {
    index = new Map()
    const identities = document.sourceIdentities
    if (Array.isArray(identities)) {
      for (let i = 0; i < identities.length; i++) {
        const id = semanticIdentity(document, i)
        if (typeof id !== 'string' || !id.length || index.has(id)) invalid('identity inventory')
        index.set(id, i)
      }
    }
    indices.set(document, index)
  }
  return index
}
function recordKey(document, id) {
  return typeof id === 'number' ? id : (indexFor(document).get(id) ?? id)
}
function evaluationBudget() {
  let visited = 0,
    size = 0,
    sparse = 0
  return {
    snapshot() {
      return { visited, size, sparse }
    },
    replay(cost) {
      visited += cost.visited
      size += cost.size
      if (cost.sparse) sparse += cost.sparse
      if (visited > 1100000) invalid('evaluation visited-value budget')
      if (size > 8388608) invalid('evaluation byte budget')
    },
    visit(depth) {
      if (depth > 256) invalid('evaluation depth')
      if (++visited > 1100000) invalid('evaluation visited-value budget')
    },
    charge(value) {
      size += value
      if (size > 8388608) invalid('evaluation byte budget')
    },
    addSparse(value) {
      sparse += value
    },
  }
}
function decodeValue(
  document,
  value,
  field = '',
  depth = 0,
  budget = evaluationBudget(),
  inGuide = false,
  materialize = true,
  decodeChild = null,
  freezeRoot = true
) {
  budget.visit(depth)
  if (Array.isArray(value)) {
    const len = value.length
    budget.charge(2 + Math.max(0, len - 1))
    const out = materialize ? new Array(len) : undefined
    let owned = true
    const isRel = field === 'edges' || field === 'relationships'
    for (let i = 0; i < len; i++) {
      if (!(i in value)) {
        budget.addSparse(4)
        continue
      }
      const item = value[i]
      let decoded
      if (isRel) {
        if (typeof item === 'object' && item !== null) {
          decoded = decodeValue(document, item, field, depth + 1, budget, inGuide, materialize)
        } else {
          const relation = at(document.sourceRelationships, item, 'relationship')
          if (relation.kind !== field) invalid('relationship kind')
          decoded = decodeValue(
            document,
            relation.value,
            field,
            depth + 1,
            budget,
            inGuide,
            materialize
          )
        }
      } else if (decodeChild) {
        decoded = decodeChild(item, field, depth + 1, budget, inGuide)
      } else {
        decoded = decodeValue(document, item, field, depth + 1, budget, inGuide, materialize)
      }
      if (materialize) {
        out[i] = decoded
        if (decoded !== null && typeof decoded === 'object' && !ownedDecodedValues.has(decoded)) {
          owned = false
        }
      }
    }
    if (materialize && freezeRoot) {
      Object.freeze(out)
      if (owned) ownedDecodedValues.add(out)
      else deeplyFrozenValues.add(out)
    }
    return out
  }
  if (plain(value)) {
    const keys = Object.keys(value)
    if (keys.length === 1) {
      const onlyKey = keys[0]
      if (onlyKey === 'partId') {
        const result = at(document.partUris, value.partId, 'part URI')
        budget.charge(bytes(result))
        if (materialize && result && typeof result === 'object') freeze(result, new Set(), true)
        return result
      }
      if (onlyKey === 'valueId') {
        const property = at(document.typedPropertyValues, value.valueId, 'property')
        if (property.kind !== field || !PROPERTY_FIELDS.has(field)) invalid('property kind')
        return decodeValue(
          document,
          property.value,
          field,
          depth + 1,
          budget,
          inGuide,
          materialize,
          null,
          freezeRoot
        )
      }
      if (onlyKey === 'sourceId' || onlyKey === 'textSourceId' || onlyKey === 'locatorId') {
        const location = at(document.sourceLocations, value[onlyKey], 'source location')
        const part = at(document.sourceParts, location.part, 'source part')
        const { part: _omitted, ...locator } = location
        const partUri = decodeValue(document, part.partUri, '', depth + 1, budget, inGuide)
        const result =
          onlyKey === 'textSourceId'
            ? {
                part: partUri,
                path: Array.isArray(locator.path) ? locator.path.join('.') : locator.path,
              }
            : onlyKey === 'locatorId'
              ? { ...locator, preconditionHash: part.preconditionHash }
              : {
                  ...part,
                  partUri,
                  componentLocator: { ...locator, preconditionHash: part.preconditionHash },
                }
        return decodeValue(
          document,
          result,
          '',
          depth + 1,
          budget,
          inGuide,
          materialize,
          null,
          freezeRoot
        )
      }
    }
    const result = materialize ? {} : undefined
    let owned = true
    const isDict = dictionaryKinds.has(field)
    budget.charge(2 + Math.max(0, keys.length - 1))
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]
      const child = value[key]
      const decodedKey =
        isDict && /^(0|[1-9]\d*)$/.test(key) ? semanticIdentity(document, Number(key)) : key
      if (decodedKey === undefined) invalid('dictionary identity')
      budget.charge(bytes(decodedKey) + 1)
      const guide = inGuide || key === 'sourceGuideList' || key === 'guides'
      const decoded = decodeChild
        ? decodeChild(child, key, depth + 1, budget, guide)
        : decodeValue(document, child, key, depth + 1, budget, guide, materialize)
      if (materialize) {
        if (decodedKey === '__proto__') {
          Object.defineProperty(result, decodedKey, {
            value: decoded,
            enumerable: true,
            writable: true,
            configurable: true,
          })
        } else {
          result[decodedKey] = decoded
        }
        if (decoded !== null && typeof decoded === 'object' && !ownedDecodedValues.has(decoded)) {
          owned = false
        }
      }
    }
    if (materialize && freezeRoot) {
      Object.freeze(result)
      if (owned) ownedDecodedValues.add(result)
      else deeplyFrozenValues.add(result)
    }
    return result
  }
  if (Number.isSafeInteger(value) && ID_FIELDS.has(field) && (!inGuide || field !== 'id')) {
    const id = semanticIdentity(document, value)
    if (id === undefined) invalid('identity reference')
    budget.charge(bytes(id))
    return id
  }
  budget.charge(bytes(value))
  return value
}
function scopeRecords(document, scope) {
  const result = [],
    seen = new Set()
  while (scope !== null) {
    if (seen.has(scope) || seen.size >= 256) invalid('declaration scope cycle/depth exceeded')
    seen.add(scope)
    const node = at(document.declarationScopes, scope, 'declaration scope')
    result.push(node.declaration)
    scope = node.parent
  }
  return result
}
function contextLayerSets(context) {
  const sets = [context.body]
  for (const paragraph of context.paragraphs) {
    sets.push(paragraph.paragraph, paragraph.run)
    for (const run of paragraph.runs) sets.push(run.layers)
  }
  return sets
}
function resourceValue(document, pool, id, kind, budget = evaluationBudget()) {
  if (Number.isSafeInteger(id) && id >= 0) id = `record-${id}`
  if (typeof id !== 'string' || !/^record-(0|[1-9]\d*)$/.test(id)) invalid('resource identity')
  const resource = pool.payload.records[id]
  if (!resource || resource.kind !== kind) invalid('resource kind/reference')
  const cacheable = canCacheDecode(document)
  let pools = cacheable ? decodedResources.get(document) : undefined
  let resources = pools?.get(pool)
  const cached = resources?.get(id)
  if (cached) {
    budget.replay(cached.cost)
    return cached.value
  }
  const before = cacheable ? budget.snapshot() : null
  let wire = resource.value
  if (kind === 'font' && wire.descriptorId !== undefined) {
    const descriptor = at(document.fontDescriptors, wire.descriptorId, 'font descriptor')
    const { descriptorId: _descriptorId, ...source } = wire
    wire = { ...descriptor, ...source }
  }
  let value = decodeValue(document, wire, '', 0, budget, false, true, null, false)
  if (kind === 'font' && value.descriptorId !== undefined) {
    invalid('font descriptor reference')
  } else if (kind === 'provenance' && value.preconditionHash === undefined) {
    const location = at(
      document.sourceLocations,
      resource.value.source.textSourceId,
      'provenance source'
    )
    value.preconditionHash = at(
      document.sourceParts,
      location.part,
      'provenance part'
    ).preconditionHash
  }
  value = freezeDecoded(value)
  if (cacheable) {
    const after = budget.snapshot()
    pools = decodedResources.get(document)
    if (!pools) {
      pools = new WeakMap()
      decodedResources.set(document, pools)
    }
    resources = pools.get(pool)
    if (!resources) {
      resources = new Map()
      pools.set(pool, resources)
    }
    resources.set(id, {
      value,
      cost: {
        visited: after.visited - before.visited,
        size: after.size - before.size,
        sparse: after.sparse - before.sparse,
      },
    })
  }
  return value
}
function decodeContext(document, wire, budget = evaluationBudget()) {
  const startSnap = budget.snapshot()
  const decodeRunField = (child, key, depth, budget, guide) =>
    decodeValue(document, child, key, depth, budget, guide, true, null, key !== 'layers')
  const decodeRunItem = (child, key, depth, budget, guide) =>
    decodeValue(document, child, key, depth, budget, guide, true, decodeRunField, false)
  const decodeParagraphField = (child, key, depth, budget, guide) => {
    if (key === 'paragraph' || key === 'run') {
      return decodeValue(document, child, key, depth, budget, guide, true, null, false)
    }
    if (key === 'runs') {
      return decodeValue(document, child, key, depth, budget, guide, true, decodeRunItem, false)
    }
    return decodeValue(document, child, key, depth, budget, guide)
  }
  const decodeParagraphItem = (child, key, depth, budget, guide) =>
    decodeValue(document, child, key, depth, budget, guide, true, decodeParagraphField, false)
  const decodeContextChild = (child, key, depth, budget, guide) => {
    if (key === 'body') {
      return decodeValue(document, child, key, depth, budget, guide, true, null, false)
    }
    if (key === 'paragraphs') {
      return decodeValue(
        document,
        child,
        key,
        depth,
        budget,
        guide,
        true,
        decodeParagraphItem,
        false
      )
    }
    return decodeValue(document, child, key, depth, budget, guide)
  }
  const shape = at(document.textShapes, wire.shape, 'text shape')
  const context = decodeValue(
    document,
    { ...shape, ...wire },
    '',
    0,
    budget,
    false,
    true,
    decodeContextChild,
    false
  )
  delete context.shape
  const resourceKey = recordKey(document, context.resourcesId)
  const pool = document.styles[resourceKey]
  if (pool?.kind !== 'text-context-resources' || pool.origin !== 'source') invalid('text pool')
  const inventory = (refs, kind) =>
    refs.flatMap((ref) => {
      const value = at(document.textInventories, ref, 'text inventory')
      if (value.kind !== kind) invalid('text inventory kind')
      return value.records.map((id) =>
        resourceValue(document, pool, id, kind === 'fontRequests' ? 'font' : 'provenance', budget)
      )
    })
  context.theme = resourceValue(document, pool, shape.theme, 'theme', budget)
  context.fontRequests = inventory(shape.fontRequests, 'fontRequests')
  context.provenance = inventory(wire.provenance, 'provenance')
  const docCacheable = canCacheDecode(document)
  let pools = docCacheable ? decodedResources.get(document) : undefined
  let resources = pools?.get(pool)
  let layerEntriesOverhead = 0
  for (const layers of contextLayerSets(context)) {
    const scope = layers.scope
    const scopeCacheable =
      docCacheable && (scope === null || (Number.isSafeInteger(scope) && scope >= 0))
    const scopeKey = scopeCacheable ? (scope === null ? 'scope:null' : `scope:${scope}`) : null
    const cachedScope = scopeKey ? resources?.get(scopeKey) : undefined
    if (cachedScope) {
      budget.replay(cachedScope.cost)
      layers.entries = cachedScope.entries
    } else {
      const before = scopeCacheable ? budget.snapshot() : null
      const ids = scopeRecords(document, scope)
      const entries = new Array(ids.length)
      for (let i = 0; i < ids.length; i++) {
        entries[i] = resourceValue(document, pool, ids[i], 'declaration', budget)
      }
      freezeDecoded(entries)
      layers.entries = entries
      if (scopeCacheable) {
        const after = budget.snapshot()
        pools = decodedResources.get(document)
        if (!pools) {
          pools = new WeakMap()
          decodedResources.set(document, pools)
        }
        resources = pools.get(pool)
        if (!resources) {
          resources = new Map()
          pools.set(pool, resources)
        }
        resources.set(scopeKey, {
          entries,
          cost: {
            visited: after.visited - before.visited,
            size: after.size - before.size,
            sparse: after.sparse - before.sparse,
          },
        })
      }
    }
    layerEntriesOverhead += 12 + Math.max(0, layers.entries.length - 1)
    delete layers.scope
  }
  context.schemaVersion = 1
  delete context.resourcesId
  const endSnap = budget.snapshot()
  let upperBound =
    endSnap.size -
    startSnap.size +
    (endSnap.sparse - startSnap.sparse) +
    60 +
    Math.max(0, context.fontRequests.length - 1) +
    Math.max(0, context.provenance.length - 1) +
    layerEntriesOverhead
  for (let i = 0; i < context.provenance.length; i++) {
    const hash = context.provenance[i]?.preconditionHash
    if (hash !== undefined) upperBound += 20 + bytes(hash)
  }
  if (upperBound > 8388608 && bytes(context) > 8388608) {
    invalid('context evaluation byte budget')
  }
  return context
}
// The typed pool has two distinct obligations: generic wire admission (including
// unused fields), then resource expansion. Keep the former's exact depth/byte/
// visit charges, but do not allocate its discarded records tree. Other payload
// fields still use the generic decoder; this is not a schema-admission shortcut.
function decodeResourcePool(document, wire, budget) {
  const decodeRecords = (child, key, depth, budget, guide) =>
    decodeValue(document, child, key, depth, budget, guide, key !== 'records')
  const decodePayload = (child, key, depth, budget, guide) =>
    decodeValue(
      document,
      child,
      key,
      depth,
      budget,
      guide,
      true,
      key === 'payload' ? decodeRecords : null,
      key !== 'payload'
    )
  return decodeValue(document, wire, '', 0, budget, false, true, decodePayload, false)
}
function semanticRecord(document, kind, id) {
  if (!document || id === undefined || id === null) return undefined
  if (document.schemaVersion !== 3) return document[kind]?.[id]
  const key = recordKey(document, id)
  if (key === undefined) return undefined
  const cacheKey = kind + ':' + key
  const cacheable = canCacheDecode(document)
  let docMap = cacheable ? decodedRecords.get(document) : undefined
  if (docMap && docMap.has(cacheKey)) return docMap.get(cacheKey)
  const wire = document[kind]?.[key]
  if (!wire) return undefined
  const budget = evaluationBudget()
  const value =
    kind === 'styles' && wire.kind === 'text-context-resources'
      ? decodeResourcePool(document, wire, budget)
      : decodeValue(
          document,
          kind === 'styles' && wire.kind === 'text-context' ? { ...wire, payload: null } : wire,
          '',
          0,
          budget,
          false,
          true,
          null,
          !(kind === 'styles' && wire.kind === 'text-context')
        )
  if (kind === 'styles' && wire.kind === 'text-context')
    value.payload = decodeContext(document, wire.payload, budget)
  if (kind === 'styles' && wire.kind === 'text-context-resources') {
    const rawRecords = wire.payload.records
    const recordKeys = Object.keys(rawRecords)
    const records = {}
    for (let i = 0; i < recordKeys.length; i++) {
      const k = recordKeys[i]
      const record = rawRecords[k]
      const entry = freezeDecoded({
        kind: record.kind,
        value: resourceValue(document, wire, k, record.kind, budget),
      })
      if (k === '__proto__') {
        Object.defineProperty(records, k, {
          value: entry,
          enumerable: true,
          writable: true,
          configurable: true,
        })
      } else {
        records[k] = entry
      }
    }
    value.payload.records = freezeDecoded(records)
  }
  const result = freezeDecoded(value)
  if (cacheable) {
    if (!docMap) {
      docMap = new Map()
      decodedRecords.set(document, docMap)
    }
    docMap.set(cacheKey, result)
  }
  return result
}
const semanticDefinition = (document, id) => semanticRecord(document, 'definitions', id)
const semanticInstance = (document, id) => semanticRecord(document, 'instances', id)
const semanticStyle = (document, id) => semanticRecord(document, 'styles', id)
function* semanticRecords(document, kind, filter = null) {
  if (!document || !document[kind]) return
  const predicate =
    typeof filter === 'function'
      ? filter
      : filter && typeof filter === 'object' && filter.kind
        ? (wire) => wire && wire.kind === filter.kind
        : null
  const dictionary = document[kind]
  const index = wireMembershipIndex(dictionary)
  // Function predicates retain the full scan, invocation count and order. Only
  // a data-valued object kind selector can use wire membership. Accessors keep
  // the original predicate path and are never treated as identity proof.
  const selector =
    index && filter && typeof filter === 'object'
      ? Object.getOwnPropertyDescriptor(filter, 'kind')
      : null
  const selectedKind = selector && typeof selector.value === 'string' && selector.value
  const keys = index
    ? selectedKind
      ? wireKindKeys(dictionary, index, selectedKind)
      : index.keys
    : Object.keys(dictionary)
  for (const key of keys) {
    const wire = document[kind][key]
    if (predicate && !predicate(wire)) continue
    const id =
      document.schemaVersion === 3 && /^(0|[1-9]\d*)$/.test(key)
        ? semanticIdentity(document, Number(key))
        : key
    yield [id, semanticRecord(document, kind, id)]
  }
}
const semanticDefinitions = (document, filter) => semanticRecords(document, 'definitions', filter)
const semanticInstances = (document, filter) => semanticRecords(document, 'instances', filter)
const semanticStyles = (document, filter) => semanticRecords(document, 'styles', filter)

function canonicalSemanticRevision(document) {
  if (!document) return ''
  let hashStr = String(document.schemaVersion)
  for (const kind of [
    'definitions',
    'instances',
    'styles',
    'declarationScopes',
    'sourceParts',
    'sourceLocations',
    'textShapes',
    'textInventories',
    'sourceIdentities',
    'typedPropertyValues',
    'sourceRelationships',
    'fontDescriptors',
    'partUris',
  ]) {
    if (document[kind]) hashStr += JSON.stringify(document[kind])
  }
  let h = 0x811c9dc5
  for (let i = 0; i < hashStr.length; i++) {
    h ^= hashStr.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}

function encodeId(document, value) {
  if (value === null || value === undefined) return value
  if (Number.isSafeInteger(value)) return value
  const index = indexFor(document).get(value)
  return index !== undefined ? index : value
}

function encodeWireRecord(document, kind, record) {
  if (record === null || record === undefined) return record
  if (kind === 'instances') {
    const wire = { ...record }
    if (typeof wire.id === 'string') wire.id = encodeId(document, wire.id)
    if (typeof wire.definitionId === 'string')
      wire.definitionId = encodeId(document, wire.definitionId)
    if (typeof wire.parentInstanceId === 'string')
      wire.parentInstanceId = encodeId(document, wire.parentInstanceId)
    if (wire.sourceBinding && typeof wire.sourceBinding.contextId === 'string') {
      wire.sourceBinding = {
        ...wire.sourceBinding,
        contextId: encodeId(document, wire.sourceBinding.contextId),
      }
    }
    if (wire.textSourceBinding && typeof wire.textSourceBinding.contextId === 'string') {
      wire.textSourceBinding = {
        ...wire.textSourceBinding,
        contextId: encodeId(document, wire.textSourceBinding.contextId),
      }
    }
    return wire
  }
  return record
}

function replaceSemanticRecords(document, patch = {}) {
  if (!document) return document
  const changedInstanceIds = []
  const stylesChanged = patch.styles && Object.keys(patch.styles).length > 0
  const isCertified = certifiedImmutableDocuments.has(document)
  if (document.schemaVersion !== 3) {
    let changed = false
    const next = { ...document }
    for (const kind of ['definitions', 'instances', 'styles']) {
      if (!patch[kind]) continue
      const dict = { ...(next[kind] || {}) }
      for (const [id, rec] of Object.entries(patch[kind])) {
        if (kind === 'instances') changedInstanceIds.push(id)
        if (rec === null) {
          delete dict[id]
        } else {
          dict[id] = rec
        }
        changed = true
      }
      next[kind] = dict
    }
    if (!changed) return document
    if (isCertified) {
      freeze(next)
      certifiedImmutableDocuments.add(next)
      rememberPredecessor(next, document, changedInstanceIds)
      const prevDocMap = decodedRecords.get(document)
      if (prevDocMap && !stylesChanged) {
        const nextDocMap = new Map(prevDocMap)
        for (const kind of ['definitions', 'instances', 'styles']) {
          if (!patch[kind]) continue
          for (const id of Object.keys(patch[kind])) {
            nextDocMap.delete(`${kind}:${id}`)
          }
        }
        decodedRecords.set(next, nextDocMap)
      }
      if (!stylesChanged && decodedResources.has(document))
        decodedResources.set(next, decodedResources.get(document))
      if (indices.has(document)) indices.set(next, indices.get(document))
    }
    return next
  }

  let changed = false
  const next = { ...document }
  for (const kind of ['definitions', 'instances', 'styles']) {
    if (!patch[kind]) continue
    const dict = { ...(next[kind] || {}) }
    for (const [id, rec] of Object.entries(patch[kind])) {
      if (kind === 'instances') changedInstanceIds.push(id)
      const key = String(recordKey(document, id))
      if (rec === null) {
        delete dict[key]
      } else {
        // Check/freeze caller-retained data before encoding can read it.
        dict[key] = encodeWireRecord(document, kind, isCertified ? freeze(rec) : rec)
      }
      changed = true
    }
    next[kind] = dict
  }
  if (!changed) return document
  if (isCertified) {
    freeze(next)
    certifiedImmutableDocuments.add(next)
    rememberPredecessor(next, document, changedInstanceIds)
    // Styles can supply resources to any decoded context. Drop the whole decode
    // cache on style edits; catalog indexes remain valid and instance-only edits
    // still reuse unaffected records and resource expansions.
    const prevDocMap = decodedRecords.get(document)
    if (prevDocMap && !stylesChanged) {
      const nextDocMap = new Map(prevDocMap)
      for (const kind of ['definitions', 'instances', 'styles']) {
        if (!patch[kind]) continue
        for (const id of Object.keys(patch[kind])) {
          const key = recordKey(document, id)
          nextDocMap.delete(`${kind}:${key}`)
        }
      }
      decodedRecords.set(next, nextDocMap)
    }
    if (!stylesChanged && decodedResources.has(document))
      decodedResources.set(next, decodedResources.get(document))
    if (indices.has(document)) indices.set(next, indices.get(document))
  }
  return next
}

module.exports = {
  CATALOGS,
  semanticRecord,
  decodeValue,
  semanticRecords,
  semanticIdentity,
  semanticDefinition,
  semanticInstance,
  semanticStyle,
  semanticDefinitions,
  semanticInstances,
  semanticStyles,
  replaceSemanticRecords,
  semanticRecordPredecessor,
  validateGraphStructure,
  canonicalSemanticRevision,
  cloneImmutableSemanticDocument,
  cloneImmutableSemanticDocumentAsync,
  checkedCloneBudgetMetrics,
  certifyImmutableSemanticDocument,
  isCertifiedSemanticDocument,
  isCheckedImmutableSemanticValue,
  isOwnedDecodedSemanticValue,
}
