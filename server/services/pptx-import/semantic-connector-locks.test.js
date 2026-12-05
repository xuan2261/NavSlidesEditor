import { createRequire } from 'node:module'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import projector from './semantic-projector.js'

const require = createRequire(import.meta.url)
const { normalizeSemanticPresentation } = require('revealjs-shared/src/pptx-semantic-presentation')

const P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships'

const shape = (id) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Box ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="123456"/></a:solidFill></p:spPr></p:sp>`

const connector = (locks = '') =>
  `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="4" name="Connector"/><p:cNvCxnSpPr>${locks}<a:stCxn id="2" idx="0"/><a:endCxn id="3" idx="0"/></p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="762000"/></a:xfrm><a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="38100"><a:solidFill><a:srgbClr val="2468AC"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`

async function projectConnector(locks, geometryInheritance = false) {
  const zip = new JSZip()
  const rels = (entries) => `<Relationships xmlns="${REL}">${entries}</Relationships>`
  const rel = (id, type, target) =>
    `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`
  zip.file(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>'
  )
  zip.file(
    'ppt/presentation.xml',
    `<p:presentation xmlns:p="${P}" xmlns:r="${R}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`
  )
  zip.file('ppt/_rels/presentation.xml.rels', rels(rel('rId1', 'slide', 'slides/slide1.xml')))
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld xmlns:p="${P}" xmlns:a="${A}"><p:cSld><p:spTree>${connector(locks)}${shape(2)}${shape(3)}</p:spTree></p:cSld></p:sld>`
  )
  if (geometryInheritance) {
    zip.file(
      'ppt/slides/_rels/slide1.xml.rels',
      rels(rel('rId1', 'slideLayout', '../slideLayouts/layout1.xml'))
    )
    zip.file(
      'ppt/slideLayouts/layout1.xml',
      `<p:sldLayout xmlns:p="${P}" xmlns:a="${A}"><p:cSld><p:spTree/></p:cSld></p:sldLayout>`
    )
    zip.file(
      'ppt/slideLayouts/_rels/layout1.xml.rels',
      rels(rel('rId1', 'slideMaster', '../slideMasters/master1.xml'))
    )
    zip.file(
      'ppt/slideMasters/master1.xml',
      `<p:sldMaster xmlns:p="${P}" xmlns:a="${A}"><p:cSld><p:spTree/></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:sldMaster>`
    )
    zip.file(
      'ppt/slideMasters/_rels/master1.xml.rels',
      rels(rel('rId1', 'theme', '../theme/theme1.xml'))
    )
    zip.file(
      'ppt/theme/theme1.xml',
      `<a:theme xmlns:a="${A}"><a:themeElements><a:clrScheme name="C"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="111111"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="2468AC"/></a:accent1><a:accent2><a:srgbClr val="2468AC"/></a:accent2><a:accent3><a:srgbClr val="2468AC"/></a:accent3><a:accent4><a:srgbClr val="2468AC"/></a:accent4><a:accent5><a:srgbClr val="2468AC"/></a:accent5><a:accent6><a:srgbClr val="2468AC"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="F"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="S"><a:fillStyleLst/><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme></a:themeElements></a:theme>`
    )
  }
  return projector.projectSemanticImport({
    zip,
    geometryInheritance,
    presentation: { title: 'Connector Locks', slides: [{ id: 's1', elements: [] }] },
  })
}

describe('semantic connector locks (a:cxnSpLocks)', () => {
  it.each([
    '<a:cxnSpLocks/>',
    '<a:cxnSpLocks>   </a:cxnSpLocks>',
    '<a:cxnSpLocks noChangeShapeType="1"/>',
    '<a:cxnSpLocks noChangeArrowheads="1" noMove="true" noResize="0"/>',
    '<a:cxnSpLocks noGrp="0" noSelect="1" noRot="false" noChangeAspect="true" noMove="1" noResize="0" noEditPoints="true" noAdjustHandles="false" noChangeArrowheads="1" noChangeShapeType="1"/>',
    `<a:cxnSpLocks xmlns:a="${A}" noChangeShapeType="1"/>`,
  ])('admits valid OOXML CT_ConnectorLocking attributes cleanly: %s', async (locks) => {
    for (const geometryInheritance of [false, true]) {
      const { presentation } = await projectConnector(locks, geometryInheritance)
      const defs = Object.values(presentation.pptxSemantic.definitions)
      const line = defs.find((entry) => entry.source?.nativeId === '4')
      expect(line).toBeDefined()
      expect(line.content.geometry.connector).toMatchObject({
        start: { shapeId: '2', index: 0 },
        end: { shapeId: '3', index: 0 },
      })
      expect(() => normalizeSemanticPresentation(presentation)).not.toThrow()
    }
  })

  it.each([
    '<a:cxnSpLocks foo="1"/>',
    '<a:cxnSpLocks noTextEdit="1"/>',
    '<a:cxnSpLocks noDrilldown="1"/>',
    '<a:cxnSpLocks p:noMove="1"/>',
    '<a:cxnSpLocks noMove="maybe"/>',
    '<a:cxnSpLocks noMove=""/>',
    '<a:cxnSpLocks noMove="2"/>',
    '<a:cxnSpLocks noMove="TRUE"/>',
    '<a:cxnSpLocks noMove=" 1 "/>',
    '<a:cxnSpLocks noMove="1" noMove="0"/>',
    '<a:cxnSpLocks><a:extLst/></a:cxnSpLocks>',
    '<a:cxnSpLocks noChangeShapeType="1"><a:extLst/></a:cxnSpLocks>',
    '<a:cxnSpLocks>unrepresented</a:cxnSpLocks>',
    '<a:cxnSpLocks noMove="1">text</a:cxnSpLocks>',
    '<a:cxnSpLocks/><a:cxnSpLocks/>',
    '<a:cxnSpLocks noMove="1"/><a:cxnSpLocks noResize="1"/>',
    '<p:cxnSpLocks noMove="1"/>',
    '<a:cxnSpLocks xmlns:a="urn:wrong" noMove="1"/>',
  ])(
    'fails closed on invalid, unknown, malformed, child-bearing or duplicate locks: %s',
    async (locks) => {
      await expect(projectConnector(locks)).rejects.toMatchObject({
        code: 'PPTX_SEMANTIC_ADMISSION_FAILED',
      })
    }
  )
})
