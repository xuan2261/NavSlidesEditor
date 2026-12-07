const { parseXml } = require('../ooxml-text-run-xml')
const { parseSpTree } = require('../ooxml-scene-graph/parse-sptree')

function memoizeAsync(map, key, compute) {
  if (!key) return Promise.resolve(null)
  if (map.has(key)) return map.get(key)
  const promise = Promise.resolve().then(compute)
  map.set(key, promise)
  return promise
}

function createZipReadCache(zip) {
  const texts = new Map()
  const xmlParts = new Map()
  const spTrees = new Map()
  let slideOrderPromise = null
  let nativeSourcePromise = null

  const readText = (uri) =>
    memoizeAsync(texts, uri, () => {
      const file = zip?.file?.(uri)
      return file ? file.async('string') : null
    })

  const readXml = (uri) =>
    memoizeAsync(xmlParts, uri, async () => {
      const xml = await readText(uri)
      if (xml == null) return null
      return { uri, xml, children: parseXml(xml) }
    })

  const getSpTree = (uri) =>
    memoizeAsync(spTrees, uri, async () => {
      const xml = await readText(uri)
      return xml ? parseSpTree(xml) : []
    })

  const getSlideOrder = (loader) => {
    if (!slideOrderPromise) slideOrderPromise = Promise.resolve().then(loader)
    return slideOrderPromise
  }

  const getNativeSource = (loader) => {
    if (!nativeSourcePromise) nativeSourcePromise = Promise.resolve().then(loader)
    return nativeSourcePromise
  }

  return {
    zip,
    readText,
    parseXml: readXml,
    parseSpTree: getSpTree,
    getSlideOrder,
    getNativeSource,
  }
}

module.exports = { createZipReadCache }
