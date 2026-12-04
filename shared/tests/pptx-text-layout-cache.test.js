import { describe, expect, it } from 'vitest'
import textLayout from '../src/pptx-text-layout.js'

const { layoutTextDocument } = textLayout

const FACE = {
  id: 'main',
  typeface: 'Fixture Main',
  assetHash: 'd0332f52868370fd83ae7fa46470f90c8f2eab2fcf12bc4f88080b340c95a830',
}

function makeInput(text) {
  return {
    document: {
      schemaVersion: 1,
      componentId: 'body',
      body: {
        insetLeftEmu: 0,
        insetRightEmu: 0,
        insetTopEmu: 0,
        insetBottomEmu: 0,
        wrap: false,
        verticalText: 'horz',
        verticalAlign: 't',
        autofit: { mode: 'none' },
      },
      paragraphs: [
        {
          componentId: 'p0',
          defaultRunProperties: { fontSizePt: 12, fontLatin: { typeface: FACE.typeface } },
          runs: [{ componentId: 'r0', kind: 'text', text }],
        },
      ],
    },
    shape: {
      widthEmu: 1905000,
      heightEmu: 952500,
      textRectEmu: { l: 0, t: 0, r: 1905000, b: 952500 },
    },
    fontProfile: { schemaVersion: 1, faces: [FACE] },
    rendererProfile: {
      id: 'pptx-explicit-lines-v1',
      sessionId: 'cache-test',
      userAgent: 'fixture',
      platform: 'fixture',
      language: 'en-US',
      devicePixelRatio: 1,
    },
  }
}

function createCountingMeasurement() {
  let calls = 0
  return {
    get calls() {
      return calls
    },
    validate() {
      return null
    },
    measureLine({ items }) {
      calls++
      const width = items.reduce((sum, item) => sum + item.text.length * 8, 0)
      return {
        issues: [],
        width,
        contentWidth: width,
        height: 16,
        baseline: 12,
        startX: 0,
        runs: items.map((item, idx) => ({
          componentId: item.componentId,
          text: item.text,
          baseline: 12,
          rects: [{ x: idx * 8, y: 0, width: item.text.length * 8, height: 16 }],
        })),
        struts: [],
      }
    },
  }
}

describe('layoutTextDocument bounded LRU cache', () => {
  it('avoids duplicate measureLine calls when alternating between distinct documents', () => {
    const measurement = createCountingMeasurement()
    const docA = makeInput('Alpha')
    const docB = makeInput('Beta')
    const docC = makeInput('Gamma')

    const resA = layoutTextDocument(docA, measurement)
    const resB = layoutTextDocument(docB, measurement)
    const resC = layoutTextDocument(docC, measurement)
    expect(resA.status).toBe('measured')
    expect(resB.status).toBe('measured')
    expect(resC.status).toBe('measured')
    expect(measurement.calls).toBe(3)

    // Mutate returned result to confirm cache isolation
    resA.lines[0].width = -999

    const hitA = layoutTextDocument(docA, measurement)
    const hitB = layoutTextDocument(docB, measurement)
    const hitC = layoutTextDocument(docC, measurement)
    const hitB2 = layoutTextDocument(docB, measurement)
    expect(measurement.calls).toBe(3)
    expect(hitA.lines[0].width).toBe(40)
    expect(hitB.lines[0].width).toBe(32)
    expect(hitC.lines[0].width).toBe(40)
    expect(hitB2.lines[0].width).toBe(32)
  })

  it('evicts the least-recently-used entry cleanly past the 512-entry cap', () => {
    const measurement = createCountingMeasurement()
    const docs = Array.from({ length: 513 }, (_, i) => makeInput(`doc-${i}`))

    for (let i = 0; i < 512; i++) {
      expect(layoutTextDocument(docs[i], measurement).status).toBe('measured')
    }
    expect(measurement.calls).toBe(512)

    // Promote doc[0] to most-recently-used so doc[1] becomes the LRU victim
    layoutTextDocument(docs[0], measurement)
    expect(measurement.calls).toBe(512)

    // Insert 513th entry -> evicts doc[1]
    layoutTextDocument(docs[512], measurement)
    expect(measurement.calls).toBe(513)

    // doc[0] and doc[512] remain cached
    layoutTextDocument(docs[0], measurement)
    layoutTextDocument(docs[512], measurement)
    expect(measurement.calls).toBe(513)

    // doc[1] was evicted and must be re-measured
    layoutTextDocument(docs[1], measurement)
    expect(measurement.calls).toBe(514)
  })
})
