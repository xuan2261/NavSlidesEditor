import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import tableStyleModule from './ooxml-semantic-table-style.js'

const { readTableStyleReference } = tableStyleModule
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships'

const sha256 = (value) => createHash('sha256').update(value).digest('hex')

describe('ooxml semantic table style error labels (M4)', () => {
  it('reports Semantic table instead of Semantic SmartArt when table style definition is missing', async () => {
    const relsXml = `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/tableStyles" Target="tableStyles.xml"/></Relationships>`
    const stylesXml = `<a:tblStyleLst xmlns:a="${A}" def="{00000000-0000-0000-0000-000000000000}"/>`
    const zip = new JSZip()
    zip.file('ppt/_rels/presentation.xml.rels', relsXml)
    zip.file('ppt/tableStyles.xml', stylesXml)

    const context = {
      zip,
      source: {
        id: 'ppt/slides/slide1.xml#table:1',
        partUri: 'ppt/slides/slide1.xml',
        preconditionHash: 'a'.repeat(64),
        componentLocators: [{ path: [0, 0] }],
      },
      node: { local: 'graphicFrame', uri: '', attrs: [], children: [] },
      inventory: {
        definitions: [],
        parts: [
          { partUri: 'ppt/_rels/presentation.xml.rels', preconditionHash: sha256(relsXml) },
          { partUri: 'ppt/tableStyles.xml', preconditionHash: sha256(stylesXml) },
        ],
      },
    }

    await expect(
      readTableStyleReference(context, {
        properties: { tableStyleId: '{MISSING-STYLE-ID}' },
      })
    ).rejects.toSatisfy((error) => {
      expect(error.code).toBe('PPTX_SEMANTIC_ADMISSION_FAILED')
      expect(error.message).toContain('Semantic table')
      expect(error.message).toContain('missing/ambiguous table style definition')
      expect(error.message).not.toContain('Semantic SmartArt')
      return true
    })
  })
})
