import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const {
  normalizeSemanticPresentation,
  normalizeSemanticPresentationAsync,
} = require('../src/pptx-semantic-presentation.js')
const { normalizePptxSemanticDocument } = require('../src/pptx-semantic-document.js')
const {
  isCertifiedSemanticDocument,
  isCheckedImmutableSemanticValue,
} = require('../src/pptx-semantic-records.js')
const {
  compactSemanticGraph,
  compactSemanticGraphAsync,
} = require('../src/pptx-semantic-source-graph.js')

function buildSampleSemanticPresentation(slideCount = 6) {
  const hash = 'a'.repeat(64)
  const definitions = {}
  const instances = {}
  const slides = []
  for (let s = 0; s < slideCount; s++) {
    const slideId = `slide-${s + 1}`
    const partUri = `ppt/slides/slide${s + 1}.xml`
    const elements = []
    for (let e = 0; e < 4; e++) {
      const defId = `${partUri}#sp:${e + 1}`
      const instId = `${slideId}:${defId}`
      definitions[defId] = {
        id: defId,
        kind: 'text',
        origin: 'source',
        source: { partUri, nativeId: String(e + 1), preconditionHash: hash },
        components: [],
        content: {},
      }
      instances[instId] = {
        id: instId,
        definitionId: defId,
        slideId,
        parentInstanceId: null,
        localTransform: [1, 0, 0, 1, 0, 0],
        paintIndex: e,
        hidden: false,
        overrides: {},
      }
      elements.push({
        id: instId,
        pptxInstanceId: instId,
        type: 'text',
        x: 10,
        y: 10 + e * 20,
        width: 200,
        height: 40,
        content: `<p>Slide ${s + 1} Item ${e + 1}</p>`,
      })
    }
    slides.push({ id: slideId, elements })
  }
  return {
    id: 'deck-async',
    title: 'Async Semantic Test',
    slides,
    pptxSemantic: {
      schemaVersion: 1,
      definitions,
      instances,
      styles: {},
      fonts: {},
    },
  }
}

describe('normalizeSemanticPresentationAsync & compactSemanticGraphAsync', () => {
  it('matches sync normalization output, yields cooperatively, and preserves WeakSet certification', async () => {
    const sample = buildSampleSemanticPresentation(5)
    const syncResult = normalizeSemanticPresentation(structuredClone(sample))

    let yieldChecks = 0
    const asyncResult = await normalizeSemanticPresentationAsync(structuredClone(sample), {
      maybeYield: async () => {
        yieldChecks += 1
      },
    })

    expect(yieldChecks).toBeGreaterThan(10)
    expect(asyncResult).toEqual(syncResult)
    expect(isCertifiedSemanticDocument(asyncResult.pptxSemantic)).toBe(true)
    expect(isCheckedImmutableSemanticValue(asyncResult.pptxSemantic)).toBe(true)
    expect(Object.isFrozen(asyncResult.pptxSemantic)).toBe(true)
    expect(Object.isFrozen(asyncResult.pptxSemantic.definitions)).toBe(true)
    expect(Object.isFrozen(asyncResult.pptxSemantic.instances)).toBe(true)
    // Subsequent sync normalization must hit the normalizedDocuments WeakMap in O(1)
    expect(normalizePptxSemanticDocument(asyncResult.pptxSemantic)).toBe(asyncResult.pptxSemantic)
  })

  it('honors AbortSignal during cooperative yielding', async () => {
    const sample = buildSampleSemanticPresentation(4)
    const controller = new AbortController()
    let calls = 0
    await expect(
      normalizeSemanticPresentationAsync(sample, {
        signal: controller.signal,
        maybeYield: async (signal) => {
          calls += 1
          if (calls === 2) controller.abort(new Error('cancelled-mid-normalize'))
          signal?.throwIfAborted?.()
        },
      })
    ).rejects.toThrow('cancelled-mid-normalize')
  })

  it('compactSemanticGraphAsync produces byte-for-byte identical output to compactSemanticGraph', async () => {
    const sample = buildSampleSemanticPresentation(3)
    const doc = { ...sample.pptxSemantic, schemaVersion: 2 }
    const syncCompacted = compactSemanticGraph(doc)
    let yieldChecks = 0
    const asyncCompacted = await compactSemanticGraphAsync(doc, {
      maybeYield: async () => {
        yieldChecks += 1
      },
    })

    expect(yieldChecks).toBeGreaterThan(0)
    expect(asyncCompacted).toEqual(syncCompacted)
    expect(asyncCompacted.schemaVersion).toBe(3)
  })
})
