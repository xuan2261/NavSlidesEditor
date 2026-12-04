import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import guardModule from './nested-package-guard.js'
import rawZipModule from './package-store/raw-zip.js'

const { assertRelationshipsSafe, guardNestedPackage } = guardModule
const { resolveTarget } = rawZipModule

function relationships(target) {
  return Buffer.from(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      `<Relationship Id="rId1" Type="chart" Target="${target}"/>` +
      '</Relationships>'
  )
}

describe('nested OPC relationship guards', () => {
  it('resolves a single package-root target and permits it in nested relationships', () => {
    expect(resolveTarget('ppt/slides/slide1.xml', '/ppt/charts/chart1.xml')).toBe(
      'ppt/charts/chart1.xml'
    )

    expect(
      assertRelationshipsSafe(
        relationships('/ppt/charts/chart1.xml'),
        'ppt/slides/_rels/slide1.xml.rels',
        { relationships: 0 },
        { maxRelationships: 1 }
      )
    ).toBeUndefined()
  })

  it.each([
    '//ppt/charts/chart1.xml',
    'https://example.test/chart1.xml',
    'ppt\\charts\\chart1.xml',
    'ppt%2fcharts%2fchart1.xml',
    '../../../charts/chart1.xml',
    '/../../ppt/charts/chart1.xml',
  ])('rejects hostile raw target %s', (target) => {
    expect(() => resolveTarget('ppt/slides/slide1.xml', target)).toThrow(
      /unsafe OPC relationship target/i
    )
  })

  it('rejects package-root traversal from root relationships', () => {
    expect(() => resolveTarget('/', '../ppt/charts/chart1.xml')).toThrow(
      /unsafe OPC relationship target/i
    )

    expect(() =>
      assertRelationshipsSafe(
        relationships('../ppt/charts/chart1.xml'),
        '_rels/.rels',
        { relationships: 0 },
        { maxRelationships: 1 }
      )
    ).toThrow(/relationship target/i)
  })

  it.each([
    '//ppt/charts/chart1.xml',
    'https://example.test/chart1.xml',
    'ppt\\charts\\chart1.xml',
    'ppt%2fcharts%2fchart1.xml',
    '../../../charts/chart1.xml',
    '/../../ppt/charts/chart1.xml',
  ])('rejects hostile internal target %s', (target) => {
    expect(() =>
      assertRelationshipsSafe(
        relationships(target),
        'ppt/slides/_rels/slide1.xml.rels',
        { relationships: 0 },
        { maxRelationships: 1 }
      )
    ).toThrow(/relationship target/i)
  })

  it('rejects nested packages with NFD filenames, UTF-16 XML, or JSZip entry mismatch', async () => {
    const nfdZip = new JSZip()
    nfdZip.file('xl/worksheets/cafe\u0301.xml', '<sheet/>')
    await expect(
      guardNestedPackage(await nfdZip.generateAsync({ type: 'nodebuffer' }))
    ).rejects.toMatchObject({ code: 'nested-zip-invalid', status: 400 })

    const utf16Zip = new JSZip()
    utf16Zip.file(
      'xl/workbook.xml',
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<!DOCTYPE x><x/>', 'utf16le')])
    )
    await expect(
      guardNestedPackage(await utf16Zip.generateAsync({ type: 'nodebuffer' }))
    ).rejects.toMatchObject({ code: 'xml-encoding-unsupported', status: 400 })

    const dirBitZip = new JSZip()
    dirBitZip.file('xl/workbook.xml', '<wb/>')
    const buf = Buffer.from(
      await dirBitZip.generateAsync({ type: 'nodebuffer', compression: 'STORE' })
    )
    const needle = Buffer.from('xl/workbook.xml')
    let cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    while (cdPos !== -1) {
      const nameLen = buf.readUInt16LE(cdPos + 28)
      if (buf.subarray(cdPos + 46, cdPos + 46 + nameLen).equals(needle)) {
        buf.writeUInt32LE(buf.readUInt32LE(cdPos + 38) | 0x10, cdPos + 38)
        break
      }
      cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), cdPos + 4)
    }
    await expect(guardNestedPackage(buf)).rejects.toMatchObject({
      code: 'zip-entry-name-mismatch',
      status: 400,
    })
  })
})
