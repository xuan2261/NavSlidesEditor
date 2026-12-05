import { describe, expect, it } from 'vitest'
import sourceGraph from '../src/pptx-semantic-source-graph.js'
import records from '../src/pptx-semantic-records.js'
import familyOps from '../src/pptx-family-operations.js'
import familyCmd from '../src/pptx-family-operations-command.js'
import capabilities from '../src/pptx-projection-capabilities.js'
import projectionOp from '../src/pptx-projection-operation.js'
import semanticPres from '../src/pptx-semantic-presentation.js'
import hyperlinkRenderer from '../src/pptx-run-hyperlink-render.js'

const { compactSemanticGraph } = sourceGraph
const { semanticInstance, semanticDefinition } = records
const { familyCompatibilityElement, materializeFamilyDocument } = familyOps
const { applyFamilyPresentationOperation } = familyCmd
const { getProjectionCapabilities, getProjectionCapabilitiesForInstances } = capabilities
const { applyPresentationProjectionOperation } = projectionOp
const { normalizeSemanticPresentation } = semanticPres

const HASH = 'a'.repeat(64)
const loc = (partUri, path = [0, 0]) => ({
  partUri,
  preconditionHash: HASH,
  componentLocator: { path, preconditionHash: HASH },
})
const auth = (value, partUri) => ({ source: loc(partUri, [0, 0, 0]), value })
const styleRec = (kind, partUri, payload) => ({
  kind,
  origin: 'source',
  source: loc(partUri),
  payload,
})

function compactV3Deck() {
  const slide = 'ppt/slides/slide1.xml',
    layout = 'ppt/slideLayouts/slideLayout1.xml'
  const master = 'ppt/slideMasters/slideMaster1.xml',
    theme = 'ppt/theme/theme1.xml'
  const edges = [
    [slide, layout, 'rLayout', 'slideLayout'],
    [layout, master, 'rMaster', 'slideMaster'],
    [master, theme, 'rTheme', 'theme'],
  ].map(([fromPartUri, toPartUri, relationshipId, suffix]) => ({
    fromPartUri,
    toPartUri,
    relationshipId,
    type: `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${suffix}`,
    source: loc(fromPartUri.replace(/([^/]+)$/, '_rels/$1.rels')),
  }))
  const geometry = {
    schemaVersion: 1,
    componentId: 'geom',
    kind: 'custom',
    width: 100,
    height: 80,
    paths: [
      {
        componentId: 'p0',
        commands: [
          { kind: 'moveTo', points: [{ componentId: 'pt0', x: 0, y: 0 }] },
          { kind: 'lnTo', points: [{ componentId: 'pt1', x: 100, y: 80 }] },
          { kind: 'close' },
        ],
      },
    ],
  }
  const cid = (token, path) => `${slide}#${token}:${path.join('.')}`
  const tblRoot = cid('table', [0, 2, 0]),
    col0 = cid('table-gridCol', [0, 2, 0, 0])
  const row0 = cid('table-tr', [0, 2, 0, 1]),
    cell0 = cid('table-cell', [0, 2, 0, 1, 0])
  const cell0Text = cid('table-txBody', [0, 2, 0, 1, 0, 0]),
    pCell = cid('paragraph', [0, 2, 0, 1, 0, 0, 0])
  const rCell = cid('text-run', [0, 2, 0, 1, 0, 0, 0, 0])
  const tableDocument = {
    schemaVersion: 1,
    componentId: tblRoot,
    properties: {},
    columns: [{ componentId: col0, widthEmu: 914400 }],
    rows: [
      {
        componentId: row0,
        heightEmu: 457200,
        cells: [
          {
            componentId: cell0,
            anchorCellId: cell0,
            merge: {},
            properties: {},
            textDocument: {
              schemaVersion: 1,
              componentId: cell0Text,
              paragraphs: [
                {
                  componentId: pCell,
                  properties: {},
                  runs: [{ componentId: rCell, kind: 'text', text: 'Before' }],
                },
              ],
            },
          },
        ],
      },
    ],
  }
  const chartProjection = {
    schemaVersion: 1,
    chartType: 'bar',
    dataMode: 'literal',
    chartData: {
      labels: ['Q1', 'Q2'],
      datasets: [{ componentId: 'ser0', label: 'Rev', data: [10, 20] }],
    },
  }
  const semanticV2 = {
    schemaVersion: 2,
    fonts: {},
    styles: {
      theme: styleRec('theme', theme, {
        colors: {
          accent1: auth({ kind: 'srgb', value: '123456' }, theme),
          accent2: auth({ kind: 'srgb', value: 'FF0000' }, theme),
        },
        fillStyles: [],
        backgroundFillStyles: [],
        lineStyles: [],
        effectStyles: [],
      }),
      map1: styleRec('color-map', slide, {
        kind: 'mapping',
        values: { accent1: auth('accent2', slide) },
      }),
      shapeDecl: styleRec('geometry-declarations', layout, {
        definitionId: 'shapeDef',
        geometry: { definitionId: 'shapeDef', componentId: 'geom' },
        styleRefs: {},
        properties: {
          fill: auth({ color: auth({ kind: 'scheme', value: 'accent1' }) }, layout),
          stroke: auth(
            { color: auth({ kind: 'srgb', value: '001122' }), width: auth(12700) },
            layout
          ),
        },
        transform: auth(
          {
            off: auth({ x: auth(0), y: auth(0) }, layout),
            ext: auth({ cx: auth(952500), cy: auth(762000) }, layout),
            rot: auth(0, layout),
            flipH: auth(false, layout),
          },
          layout
        ),
      }),
      shapeCtx: styleRec('geometry-context', layout, {
        definitionId: 'shapeDef',
        hostSlidePartUri: slide,
        relationshipChain: [slide, 'rLayout'],
        edges,
        declarationIds: ['shapeDecl'],
        geometry: { definitionId: 'shapeDef', componentId: 'geom' },
        transformDeclarationIds: ['shapeDecl'],
        themeId: 'theme',
        colorMapIds: ['map1'],
      }),
      grpDecl: styleRec('geometry-declarations', slide, {
        definitionId: 'grpDef',
        paintComponentId: 'grpPaint',
        styleRefs: {},
        properties: { fill: auth({ color: auth({ kind: 'srgb', value: '334455' }) }, slide) },
        transform: auth(
          {
            off: auth({ x: auth(0), y: auth(0) }, slide),
            ext: auth({ cx: auth(952500), cy: auth(762000) }, slide),
            chOff: auth({ x: auth(0), y: auth(0) }, slide),
            chExt: auth({ cx: auth(952500), cy: auth(762000) }, slide),
          },
          slide
        ),
      }),
      grpCtx: styleRec('group-fill-context', slide, {
        definitionId: 'grpDef',
        hostSlidePartUri: slide,
        relationshipChain: [slide],
        edges,
        declarationIds: ['grpDecl'],
        themeId: 'theme',
        colorMapIds: ['map1'],
      }),
    },
    definitions: {
      shapeDef: {
        id: 'shapeDef',
        kind: 'shape',
        source: loc(layout),
        components: ['geom', 'pt0', 'pt1'].map((id, i) => ({
          id,
          kind: id === 'geom' ? 'property' : 'control-point',
          locator: { path: [0, 0, i], preconditionHash: HASH },
        })),
        content: {
          extent: { cx: 952500, cy: 762000 },
          geometry,
          geometrySource: { styleId: 'shapeDecl' },
        },
      },
      grpDef: {
        id: 'grpDef',
        kind: 'group',
        source: loc(slide, [0, 1]),
        components: [
          {
            id: 'grpPaint',
            kind: 'property',
            locator: { path: [0, 1, 0], preconditionHash: HASH },
          },
        ],
        content: { geometrySource: { styleId: 'grpDecl' } },
      },
      tblDef: {
        id: 'tblDef',
        kind: 'table',
        source: loc(slide, [0, 2]),
        components: [
          [tblRoot, 'property', [0, 2, 0]],
          [col0, 'column', [0, 2, 0, 0]],
          [row0, 'row', [0, 2, 0, 1]],
          [cell0, 'cell', [0, 2, 0, 1, 0]],
          [cell0Text, 'property', [0, 2, 0, 1, 0, 0]],
          [pCell, 'paragraph', [0, 2, 0, 1, 0, 0, 0]],
          [rCell, 'run', [0, 2, 0, 1, 0, 0, 0, 0]],
        ].map(([id, kind, path]) => ({ id, kind, locator: { path, preconditionHash: HASH } })),
        content: { extent: { cx: 914400, cy: 457200 }, tableDocument },
      },
      chartDef: {
        id: 'chartDef',
        kind: 'chart',
        source: loc(slide, [0, 3]),
        components: [
          { id: 'ser0', kind: 'series', locator: { path: [0, 3, 0], preconditionHash: HASH } },
        ],
        content: { chartProjection },
      },
    },
    instances: {
      shapeInst: {
        id: 'shapeInst',
        definitionId: 'shapeDef',
        slideId: 's1',
        parentInstanceId: null,
        localTransform: [1, 0, 0, 1, 0, 0],
        paintIndex: 0,
        overrides: {},
        relationshipChain: [slide, 'rLayout'],
        sourceBinding: { contextId: 'shapeCtx', nativeExtent: { cx: 952500, cy: 762000 } },
      },
      grpInst: {
        id: 'grpInst',
        definitionId: 'grpDef',
        slideId: 's1',
        parentInstanceId: null,
        localTransform: [1, 0, 0, 1, 0, 0],
        paintIndex: 1,
        overrides: {},
        relationshipChain: [slide],
        sourceBinding: { contextId: 'grpCtx' },
      },
      tblInst: {
        id: 'tblInst',
        definitionId: 'tblDef',
        slideId: 's1',
        parentInstanceId: null,
        localTransform: [1, 0, 0, 1, 0, 0],
        paintIndex: 2,
        overrides: {},
      },
      chartInst: {
        id: 'chartInst',
        definitionId: 'chartDef',
        slideId: 's1',
        parentInstanceId: null,
        localTransform: [1, 0, 0, 1, 0, 0],
        paintIndex: 3,
        overrides: {},
      },
    },
  }
  const v3 = compactSemanticGraph(semanticV2)
  expect(v3.schemaVersion).toBe(3)
  return {
    tblRoot,
    col0,
    deck: {
      id: 'deck-v3',
      title: 'Schema v3',
      pptxSemantic: v3,
      slides: [
        {
          id: 's1',
          elements: [
            {
              id: 'elShape',
              pptxInstanceId: 'shapeInst',
              type: 'shape',
              shape: 'rect',
              x: 0,
              y: 0,
              width: 10,
              height: 10,
              fill: '#000000',
            },
            {
              id: 'elTbl',
              pptxInstanceId: 'tblInst',
              type: 'table',
              x: 0,
              y: 0,
              width: 96,
              height: 48,
              data: [],
            },
            {
              id: 'elChart',
              pptxInstanceId: 'chartInst',
              type: 'chart',
              chartType: 'bar',
              x: 0,
              y: 0,
              width: 100,
              height: 80,
              chartData: structuredClone(chartProjection.chartData),
            },
          ],
        },
      ],
    },
  }
}

describe('schema-v3 compacted semantic deck operations', () => {
  it('projects geometry, family, capabilities, and edits across compacted schema-v3 decks', () => {
    const { deck, tblRoot, col0 } = compactV3Deck()
    const normalized = normalizeSemanticPresentation(deck)
    expect(normalized.pptxSemantic.schemaVersion).toBe(3)
    expect(normalized.slides[0].elements[0]).toMatchObject({
      fill: '#FF0000',
      width: 100,
      height: 80,
    })

    const tblEl = familyCompatibilityElement(
      normalized.pptxSemantic,
      normalized.slides[0].elements[1]
    )
    expect(tblEl.data).toEqual([['Before']])
    expect(tblEl.pptxFamilyBounds).toEqual({ x: 0, y: 0, width: 914400, height: 457200 })

    expect(getProjectionCapabilities(normalized.pptxSemantic, 'tblInst').operations).toEqual([
      'table.edit',
    ])
    expect(getProjectionCapabilities(normalized.pptxSemantic, 'grpInst').operations).toEqual([
      'group.fill.edit',
    ])
    expect(getProjectionCapabilities(normalized.pptxSemantic, 'shapeInst').operations).toEqual([
      'geometry.edit',
      'inheritance.edit',
    ])
    expect(getProjectionCapabilities(normalized.pptxSemantic, 'chartInst').operations).toEqual([
      'chart.series.set-values',
    ])
    expect(getProjectionCapabilitiesForInstances(normalized.pptxSemantic)).toHaveLength(4)

    const afterFamily = applyFamilyPresentationOperation(normalized, {
      type: 'table.edit',
      instanceId: 'tblInst',
      componentId: tblRoot,
      command: { type: 'setColumnWidth', columnId: col0, widthEmu: 1828800 },
    })
    expect(afterFamily.pptxSemantic.schemaVersion).toBe(3)
    expect(
      materializeFamilyDocument(
        semanticDefinition(afterFamily.pptxSemantic, 'tblDef'),
        semanticInstance(afterFamily.pptxSemantic, 'tblInst')
      ).columns[0].widthEmu
    ).toBe(1828800)

    const afterExtent = applyPresentationProjectionOperation(afterFamily, {
      type: 'geometry.edit',
      instanceId: 'shapeInst',
      componentId: 'geom',
      command: { type: 'extent', width: 1905000 },
    })
    expect(afterExtent.slides[0].elements[0].width).toBe(200)

    const afterEffects = applyPresentationProjectionOperation(afterExtent, {
      type: 'geometry.edit',
      instanceId: 'shapeInst',
      componentId: 'geom',
      command: { type: 'effects', effects: null },
    })
    expect(
      semanticInstance(afterEffects.pptxSemantic, 'shapeInst').overrides.components.geom
        .geometryStyle.effects
    ).toEqual({ kind: 'list', effects: [] })

    const afterGroupFill = applyPresentationProjectionOperation(afterEffects, {
      type: 'group.fill.edit',
      instanceId: 'grpInst',
      componentId: 'grpPaint',
      command: { type: 'fill-paint', color: { kind: 'srgb', value: '00AAFF' } },
    })
    expect(
      semanticInstance(afterGroupFill.pptxSemantic, 'grpInst').overrides.components.grpPaint
        .geometryStyle.fill.color
    ).toEqual({ kind: 'srgb', value: '00AAFF' })

    const afterChart = applyPresentationProjectionOperation(afterGroupFill, {
      type: 'chart.series.set-values',
      instanceId: 'chartInst',
      componentId: 'ser0',
      values: [42, 84],
    })
    expect(afterChart.slides[0].elements[2].chartData.datasets[0].data).toEqual([42, 84])
    expect(hyperlinkRenderer.presentationHasRunHyperlinks(afterChart)).toBe(false)
  })
})
