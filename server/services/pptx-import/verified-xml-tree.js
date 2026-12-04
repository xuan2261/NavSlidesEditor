const { createHash } = require('node:crypto')
const { performance } = require('node:perf_hooks')
const { parseXml } = require('./ooxml-text-run-xml')

// Private WeakMap certifying deeply-frozen XML AST nodes parsed from exact
// hash-verified XML within the server import pipeline. External callers cannot
// insert mutable or forged nodes here.
const verifiedNodes = new WeakMap()

function samePath(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

function freezeXmlNode(node, path, paths, meta) {
  const frozenPath = Object.freeze([...path])
  paths.set(node, frozenPath)
  for (let i = 0; i < node.attrs.length; i += 1) Object.freeze(node.attrs[i])
  Object.freeze(node.attrs)
  if (node.namespaces && !Object.isFrozen(node.namespaces)) Object.freeze(node.namespaces)
  for (let i = 0; i < node.children.length; i += 1) {
    freezeXmlNode(node.children[i], [...frozenPath, i], paths, meta)
  }
  Object.freeze(node.children)
  Object.freeze(node)
  // Never store `paths` (or any reference back to XML nodes) inside the WeakMap
  // value: referencing WeakMap keys from values forms a V8 ephemeron cycle
  // that retains entire XML ASTs and causes quadratic GC pauses across imports.
  verifiedNodes.set(node, { xml: meta.xml, hash: meta.hash, path: frozenPath })
}

function parseVerifiedFrozenXml(xml, expectedHash = null) {
  const hash = createHash('sha256').update(xml).digest('hex')
  if (expectedHash !== null && hash !== expectedHash) return null
  const roots = parseXml(xml)
  const paths = new Map()
  const meta = { xml, hash }
  for (let i = 0; i < roots.length; i += 1) {
    freezeXmlNode(roots[i], [i], paths, meta)
  }
  Object.freeze(roots)
  return { roots, hash, paths }
}

function getVerifiedFrozenNode(node) {
  return node && typeof node === 'object' ? verifiedNodes.get(node) || null : null
}

function createCooperativeYielder(sliceMs = 12) {
  let lastYield = performance.now()
  return async function maybeYield(signal) {
    signal?.throwIfAborted?.()
    if (performance.now() - lastYield < sliceMs) return
    await new Promise((resolve) => setImmediate(resolve))
    signal?.throwIfAborted?.()
    lastYield = performance.now()
  }
}

module.exports = {
  createCooperativeYielder,
  getVerifiedFrozenNode,
  parseVerifiedFrozenXml,
  samePath,
}
