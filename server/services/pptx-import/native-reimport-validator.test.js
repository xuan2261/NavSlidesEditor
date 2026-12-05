import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import validatorModule from './native-reimport-validator.js'
import importerModule from './importer.js'
import journalModule from './canonical-plain-text-journal.js'
import plannerModule from './transactional-patch-planner.js'
import adapterModule from './text-ooxml-adapter.js'

const { createNativeReimportValidator } = validatorModule
const { importPptxFile } = importerModule
const { deriveCanonicalPlainTextJournal } = journalModule
const { compilePatchPlan } = plannerModule
const { createNativeTextAdapter } = adapterModule
const workspaces = []

function sourceRef(overrides = {}) {
  return {
    revisionId: 'r0',
    packageGeneration: 1,
    partUri: 'ppt/slides/slide1.xml',
    nativeId: '4',
    kind: 'text-run',
    relationshipChain: ['_rels/.rels', 'ppt/_rels/presentation.xml.rels'],
    groupAncestry: [],
    occurrencePath: [0],
    sourceHash: 'a'.repeat(64),
    matchMethod: 'native-id',
    confidence: 1,
    status: 'authoritative',
    ...overrides,
  }
}

function context(after = 'After', overrides = {}) {
  return {
    afterBytes: Buffer.from('pptx-bytes'),
    presentationId: 'deck',
    revisionId: 'r0',
    packageGeneration: 1,
    journal: {
      operations: [
        {
          slideId: 's1',
          elementId: 'e1',
          rowId: 'primitive.text.run.plain-replacement',
          objectKind: 'text-run',
          after,
          sourceRef: sourceRef(overrides),
        },
      ],
    },
  }
}

function importedProjection(content = '<p>After</p>', entry = {}) {
  return {
    presentation: {
      slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content }] }],
    },
    sourceMap: {
      presentationId: 'deck',
      revisionId: 'r0',
      packageGeneration: 1,
      entries: {
        's1:e1': {
          ...sourceRef(),
          ...entry,
        },
      },
    },
  }
}

afterEach(async () => {
  await Promise.all(
    workspaces.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true }))
  )
})

describe('production native re-import validator', () => {
  it('imports the staged package through the production importer and compares source identity', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const importer = vi.fn(async (filePath, options) => {
      expect(filePath).toMatch(/edited-export\.pptx$/)
      expect(options).toMatchObject({
        originalName: 'edited-export.pptx',
        strict: true,
        strictCountGate: true,
        strictNodeGate: true,
        semanticImport: true,
        geometryInheritance: true,
        allowMappedFallbackOnSemanticUnimplemented: true,
        mediaTransaction: { hashScope: {} },
        sourceMapIdentity: {
          presentationId: 'deck',
          revisionId: 'r0',
          packageGeneration: 1,
        },
      })
      expect(await fs.realpath(options.uploadsDir)).toContain(await fs.realpath(workspaceRoot))
      expect((await fs.readFile(filePath)).equals(Buffer.from('pptx-bytes'))).toBe(true)
      return importedProjection()
    })
    const validate = createNativeReimportValidator({ importer, workspaceRoot })

    await expect(validate(context())).resolves.toBe(true)
    expect(importer).toHaveBeenCalledOnce()
    expect(await fs.readdir(workspaceRoot)).toEqual([])
  })

  it('honors explicit semantic import option overrides when configured', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const importer = vi.fn(async (_filePath, options) => {
      expect(options).toMatchObject({
        semanticImport: false,
        geometryInheritance: false,
        allowMappedFallbackOnSemanticUnimplemented: false,
      })
      return importedProjection()
    })
    const validate = createNativeReimportValidator({
      importer,
      workspaceRoot,
      semanticImport: false,
      geometryInheritance: false,
      allowMappedFallbackOnSemanticUnimplemented: false,
    })

    await expect(validate(context())).resolves.toBe(true)
    expect(importer).toHaveBeenCalledOnce()
  })

  it('accepts a changed post-edit source hash when stable provenance matches', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const validate = createNativeReimportValidator({
      importer: async () =>
        importedProjection('<p>After</p>', {
          sourceHash: 'b'.repeat(64),
        }),
      workspaceRoot,
    })

    await expect(validate(context())).resolves.toBe(true)
  })

  it('quarantines the staged job when cleanup fails', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const remove = vi.spyOn(fs, 'rm').mockImplementationOnce(async () => {
      throw new Error('cleanup denied')
    })
    const validate = createNativeReimportValidator({
      importer: async () => importedProjection(),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_CLEANUP_QUARANTINED',
    })
    const quarantineRoot = path.join(workspaceRoot, 'quarantine')
    const [quarantined] = await fs.readdir(quarantineRoot)
    expect(await fs.readFile(path.join(quarantineRoot, quarantined, 'edited-export.pptx'))).toEqual(
      Buffer.from('pptx-bytes')
    )
    remove.mockRestore()
  })

  it('preserves a validation failure when cleanup is quarantined', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const remove = vi.spyOn(fs, 'rm').mockImplementationOnce(async () => {
      throw new Error('cleanup denied')
    })
    const validate = createNativeReimportValidator({
      importer: async () => importedProjection('<p>Wrong</p>'),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_SEMANTIC_MISMATCH',
      cleanupCode: 'NATIVE_REIMPORT_CLEANUP_QUARANTINED',
    })
    remove.mockRestore()
  })

  it('fails closed when staging cannot be removed or quarantined', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const remove = vi.spyOn(fs, 'rm').mockImplementationOnce(async () => {
      throw new Error('cleanup denied')
    })
    const rename = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('file locked'))
    const validate = createNativeReimportValidator({
      importer: async () => importedProjection(),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_CLEANUP_FAILED',
    })
    remove.mockRestore()
    rename.mockRestore()
  })

  it('closes the native media transaction before cleaning a failed validation', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    let transaction
    const validate = createNativeReimportValidator({
      importer: async (_filePath, options) => {
        transaction = options.mediaTransaction
        return importedProjection('<p>Wrong</p>')
      },
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_SEMANTIC_MISMATCH',
    })
    expect(() => transaction.record({})).toThrow('PPTX media transaction is already closed')
    expect(transaction.hashScope).toEqual({})
    expect(await fs.readdir(workspaceRoot)).toEqual([])
  })

  it('fails closed when the re-import cannot prove the source identity', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const validate = createNativeReimportValidator({
      importer: async () => ({
        presentation: { slides: [] },
        sourceMap: { presentationId: 'deck', revisionId: 'r0', packageGeneration: 1, entries: {} },
      }),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_SOURCE_UNAVAILABLE',
    })
  })

  it('rejects a matching native id when stable provenance differs', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const validate = createNativeReimportValidator({
      importer: async () =>
        importedProjection('<p>After</p>', {
          occurrencePath: [1],
        }),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_PROVENANCE_MISMATCH',
    })
  })

  it('rejects ambiguous native identity candidates', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const validate = createNativeReimportValidator({
      importer: async () => ({
        presentation: {
          slides: [{ id: 's1', elements: [{ id: 'e1', type: 'text', content: '<p>After</p>' }] }],
        },
        sourceMap: {
          presentationId: 'deck',
          revisionId: 'r0',
          packageGeneration: 1,
          entries: {
            's1:e1': sourceRef(),
            's1:e2': sourceRef(),
          },
        },
      }),
      workspaceRoot,
    })

    await expect(validate(context())).rejects.toMatchObject({
      code: 'NATIVE_REIMPORT_SOURCE_AMBIGUOUS',
    })
  })

  it('accepts fresh ephemeral slide/element UUIDs and styled single-plain-run re-import HTML when stable provenance matches', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-test-'))
    workspaces.push(workspaceRoot)
    const validate = createNativeReimportValidator({
      importer: async () => ({
        presentation: {
          slides: [
            {
              id: 'fresh-slide-uuid',
              elements: [
                {
                  id: 'fresh-element-uuid',
                  type: 'text',
                  content:
                    '<p style="text-align: left"><span style="font-family: Arial">After</span></p>',
                },
              ],
            },
          ],
        },
        sourceMap: {
          presentationId: 'deck',
          revisionId: 'r0',
          packageGeneration: 1,
          entries: {
            'fresh-slide-uuid:fresh-element-uuid': sourceRef({ sourceHash: 'b'.repeat(64) }),
          },
        },
      }),
      workspaceRoot,
    })

    await expect(validate(context())).resolves.toBe(true)
  })

  it('passes unmocked end-to-end semantic import -> plain-text edit -> journal -> patch -> real native re-import validation', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-e2e-'))
    workspaces.push(workspaceRoot)
    const P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
    const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    const rel = (type, target, id = 'rId1') =>
      `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`
    const rels = (entries) =>
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`
    const group =
      '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    const textbox =
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="952500" y="952500"/><a:ext cx="4572000" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>Before</a:t></a:r></a:p></p:txBody></p:sp>'
    const ns = `xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"`
    const map =
      'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"'
    const colors = [
      'dk1',
      'lt1',
      'dk2',
      'lt2',
      'accent1',
      'accent2',
      'accent3',
      'accent4',
      'accent5',
      'accent6',
      'hlink',
      'folHlink',
    ]
    const fonts = (kind) =>
      `<a:${kind}Font><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:${kind}Font>`
    const zip = new JSZip()
    zip.file('_rels/.rels', rels(rel('officeDocument', 'ppt/presentation.xml')))
    zip.file(
      'ppt/presentation.xml',
      `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="master"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="slide"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
    )
    zip.file(
      'ppt/_rels/presentation.xml.rels',
      rels(
        rel('slideMaster', 'slideMasters/slideMaster1.xml', 'master') +
          rel('slide', 'slides/slide1.xml', 'slide') +
          rel('theme', 'theme/theme1.xml', 'theme')
      )
    )
    zip.file(
      'ppt/slides/slide1.xml',
      `<p:sld ${ns}><p:cSld><p:spTree>${group}${textbox}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
    )
    zip.file(
      'ppt/slides/_rels/slide1.xml.rels',
      rels(rel('slideLayout', '../slideLayouts/slideLayout1.xml'))
    )
    zip.file(
      'ppt/slideLayouts/slideLayout1.xml',
      `<p:sldLayout ${ns} type="blank"><p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
    )
    zip.file(
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      rels(rel('slideMaster', '../slideMasters/slideMaster1.xml'))
    )
    zip.file(
      'ppt/slideMasters/slideMaster1.xml',
      `<p:sldMaster ${ns}><p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMap ${map}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="layout"/></p:sldLayoutIdLst></p:sldMaster>`
    )
    zip.file(
      'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      rels(
        rel('slideLayout', '../slideLayouts/slideLayout1.xml', 'layout') +
          rel('theme', '../theme/theme1.xml', 'theme')
      )
    )
    zip.file(
      'ppt/theme/theme1.xml',
      `<a:theme xmlns:a="${A}" name="Theme"><a:themeElements><a:clrScheme name="Colors">${colors.map((slot) => `<a:${slot}><a:srgbClr val="112233"/></a:${slot}>`).join('')}</a:clrScheme><a:fontScheme name="Fonts">${fonts('major')}${fonts('minor')}</a:fontScheme><a:fmtScheme name="Format"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme></a:themeElements></a:theme>`
    )
    const types = [
      ['ppt/presentation.xml', 'presentation.main'],
      ['ppt/slides/slide1.xml', 'slide'],
      ['ppt/slideLayouts/slideLayout1.xml', 'slideLayout'],
      ['ppt/slideMasters/slideMaster1.xml', 'slideMaster'],
      ['ppt/theme/theme1.xml', 'theme'],
    ]
    zip.file(
      '[Content_Types].xml',
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${types.map(([uri, kind]) => `<Override PartName="/${uri}" ContentType="application/vnd.openxmlformats-officedocument.${kind === 'theme' ? 'theme' : `presentationml.${kind}`}+xml"/>`).join('')}</Types>`
    )
    const originalBytes = await zip.generateAsync({ type: 'nodebuffer' })
    const sourcePath = path.join(workspaceRoot, 'source.pptx')
    await fs.writeFile(sourcePath, originalBytes)

    const imported = await importPptxFile(sourcePath, {
      originalName: 'source.pptx',
      uploadsDir: path.join(workspaceRoot, 'uploads'),
      semanticImport: true,
      geometryInheritance: true,
      sourceMapIdentity: { presentationId: 'deck-e2e', revisionId: 'r0', packageGeneration: 1 },
    })

    const slide = imported.presentation.slides[0]
    const element = slide.elements[0]
    expect(element.type).toBe('text')
    expect(element.content).toContain('data-pptx-text-paragraph=')
    expect(element.content).toContain('data-pptx-text-run=')
    const key = `${slide.id}:${element.id}`
    expect(imported.sourceMap.entries[key]).toMatchObject({
      status: 'authoritative',
      kind: 'text-run',
      nativeId: '2',
    })

    const after = structuredClone(imported.presentation)
    after.slides[0].elements[0].content = '<p>After</p>'
    const journal = deriveCanonicalPlainTextJournal(imported.presentation, after, {
      baseRevisionId: 'r0',
      sourceMap: imported.sourceMap,
      textTransports: {
        [key]: { format: 'tiptap-html', schemaVersion: 1, html: '<p>After</p>' },
      },
      matrixAuthorityEpoch: 1,
    })
    expect(journal.operations).toHaveLength(1)
    expect(journal.operations[0]).toMatchObject({ before: 'Before', after: 'After' })

    const plan = compilePatchPlan(journal, { matrixAuthorityEpoch: 1 })
    expect(plan.ok).toBe(true)

    const patched = await createNativeTextAdapter().applyTextPatch(
      originalBytes,
      plan.operations[0]
    )
    const validate = createNativeReimportValidator({
      workspaceRoot: path.join(workspaceRoot, 'reimport'),
    })
    await expect(
      validate({
        afterBytes: patched.bytes,
        presentationId: 'deck-e2e',
        revisionId: 'r0',
        packageGeneration: 1,
        journal,
      })
    ).resolves.toBe(true)
  }, 30000)

  it('preserves authoritative semantic text-run entries on styled runs that vanish under legacy non-semantic re-import (PPTX-C2)', async () => {
    const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'native-reimport-c2-'))
    workspaces.push(workspaceRoot)
    const P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
    const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    const rel = (type, target, id = 'rId1') =>
      `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`
    const rels = (entries) =>
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`
    const group =
      '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    // Colored single-run textbox mirrors Bai_2_2.pptx: legacy mapper drops text-run authority
    // to diagnostic shape, while semantic import preserves authoritative text-run provenance.
    const coloredTextbox =
      '<p:sp><p:nvSpPr><p:cNvPr id="5" name="TextBox 4"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="267287" y="337628"/><a:ext cx="4572000" cy="584775"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1800"><a:solidFill><a:srgbClr val="112233"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>Before Styled</a:t></a:r></a:p></p:txBody></p:sp>'
    const ns = `xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"`
    const map =
      'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"'
    const colors = [
      'dk1',
      'lt1',
      'dk2',
      'lt2',
      'accent1',
      'accent2',
      'accent3',
      'accent4',
      'accent5',
      'accent6',
      'hlink',
      'folHlink',
    ]
    const fonts = (kind) =>
      `<a:${kind}Font><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:${kind}Font>`
    const zip = new JSZip()
    zip.file('_rels/.rels', rels(rel('officeDocument', 'ppt/presentation.xml')))
    zip.file(
      'ppt/presentation.xml',
      `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="master"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="slide"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
    )
    zip.file(
      'ppt/_rels/presentation.xml.rels',
      rels(
        rel('slideMaster', 'slideMasters/slideMaster1.xml', 'master') +
          rel('slide', 'slides/slide1.xml', 'slide') +
          rel('theme', 'theme/theme1.xml', 'theme')
      )
    )
    zip.file(
      'ppt/slides/slide1.xml',
      `<p:sld ${ns}><p:cSld><p:spTree>${group}${coloredTextbox}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
    )
    zip.file(
      'ppt/slides/_rels/slide1.xml.rels',
      rels(rel('slideLayout', '../slideLayouts/slideLayout1.xml'))
    )
    zip.file(
      'ppt/slideLayouts/slideLayout1.xml',
      `<p:sldLayout ${ns} type="blank"><p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
    )
    zip.file(
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      rels(rel('slideMaster', '../slideMasters/slideMaster1.xml'))
    )
    zip.file(
      'ppt/slideMasters/slideMaster1.xml',
      `<p:sldMaster ${ns}><p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMap ${map}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="layout"/></p:sldLayoutIdLst></p:sldMaster>`
    )
    zip.file(
      'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      rels(
        rel('slideLayout', '../slideLayouts/slideLayout1.xml', 'layout') +
          rel('theme', '../theme/theme1.xml', 'theme')
      )
    )
    zip.file(
      'ppt/theme/theme1.xml',
      `<a:theme xmlns:a="${A}" name="Theme"><a:themeElements><a:clrScheme name="Colors">${colors.map((slot) => `<a:${slot}><a:srgbClr val="112233"/></a:${slot}>`).join('')}</a:clrScheme><a:fontScheme name="Fonts">${fonts('major')}${fonts('minor')}</a:fontScheme><a:fmtScheme name="Format"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme></a:themeElements></a:theme>`
    )
    const types = [
      ['ppt/presentation.xml', 'presentation.main'],
      ['ppt/slides/slide1.xml', 'slide'],
      ['ppt/slideLayouts/slideLayout1.xml', 'slideLayout'],
      ['ppt/slideMasters/slideMaster1.xml', 'slideMaster'],
      ['ppt/theme/theme1.xml', 'theme'],
    ]
    zip.file(
      '[Content_Types].xml',
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${types.map(([uri, kind]) => `<Override PartName="/${uri}" ContentType="application/vnd.openxmlformats-officedocument.${kind === 'theme' ? 'theme' : `presentationml.${kind}`}+xml"/>`).join('')}</Types>`
    )
    const originalBytes = await zip.generateAsync({ type: 'nodebuffer' })
    const sourcePath = path.join(workspaceRoot, 'bold-source.pptx')
    await fs.writeFile(sourcePath, originalBytes)

    const imported = await importPptxFile(sourcePath, {
      originalName: 'bold-source.pptx',
      uploadsDir: path.join(workspaceRoot, 'uploads'),
      semanticImport: true,
      geometryInheritance: true,
      allowMappedFallbackOnSemanticUnimplemented: true,
      sourceMapIdentity: { presentationId: 'deck-c2', revisionId: 'r0', packageGeneration: 1 },
    })
    const slide = imported.presentation.slides[0]
    const element = slide.elements[0]
    const key = `${slide.id}:${element.id}`
    expect(imported.sourceMap.entries[key]).toMatchObject({
      status: 'authoritative',
      kind: 'text-run',
      nativeId: '5',
    })

    const after = structuredClone(imported.presentation)
    after.slides[0].elements[0].content = '<p>After Bold</p>'
    const journal = deriveCanonicalPlainTextJournal(imported.presentation, after, {
      baseRevisionId: 'r0',
      sourceMap: imported.sourceMap,
      textTransports: {
        [key]: { format: 'tiptap-html', schemaVersion: 1, html: '<p>After Bold</p>' },
      },
      matrixAuthorityEpoch: 1,
    })
    const plan = compilePatchPlan(journal, { matrixAuthorityEpoch: 1 })
    expect(plan.ok).toBe(true)
    const patched = await createNativeTextAdapter().applyTextPatch(
      originalBytes,
      plan.operations[0]
    )

    // Without semantic import, the bold text-run authority vanishes (reproducing PPTX-C2).
    const legacyValidate = createNativeReimportValidator({
      workspaceRoot: path.join(workspaceRoot, 'reimport-legacy'),
      semanticImport: false,
      geometryInheritance: false,
    })
    await expect(
      legacyValidate({
        afterBytes: patched.bytes,
        presentationId: 'deck-c2',
        revisionId: 'r0',
        packageGeneration: 1,
        journal,
      })
    ).rejects.toMatchObject({ code: 'NATIVE_REIMPORT_SOURCE_UNAVAILABLE' })

    // Default semantic re-import preserves the authoritative text-run and succeeds.
    const semanticValidate = createNativeReimportValidator({
      workspaceRoot: path.join(workspaceRoot, 'reimport-semantic'),
    })
    await expect(
      semanticValidate({
        afterBytes: patched.bytes,
        presentationId: 'deck-c2',
        revisionId: 'r0',
        packageGeneration: 1,
        journal,
      })
    ).resolves.toBe(true)
  }, 30000)
})
