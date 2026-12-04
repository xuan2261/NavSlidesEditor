import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import inventoryModule from './opc-inventory.js'
import guards from '../pptx-guards.js'

const { buildOpcInventory } = inventoryModule
const { validatePptxPackage } = guards

async function pptx(slideXml = '<s/>') {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<T/>')
  zip.file('ppt/presentation.xml', '<p/>')
  zip.file('ppt/slides/slide1.xml', slideXml)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

async function expectReason(operation, reason) {
  await expect(operation).rejects.toMatchObject({ reason })
}

describe('OPC XML pre-parser safety budgets', () => {
  it.each([
    ['depth', '<a><b><c/></b></a>', { maxXmlDepth: 2 }, 'xml-depth-exceeded'],
    [
      'attributes',
      '<a first="1" second="2"/>',
      { maxXmlAttributes: 1 },
      'xml-attribute-limit-exceeded',
    ],
    ['text', '<a>more than four bytes</a>', { maxXmlTextBytes: 4 }, 'xml-text-budget-exceeded'],
    ['part bytes', '<a>more than four bytes</a>', { maxXmlBytes: 8 }, 'xml-byte-budget-exceeded'],
    [
      'aggregate bytes',
      '<a>aggregate budget</a>',
      { maxAggregateXmlBytes: 12 },
      'xml-aggregate-budget-exceeded',
    ],
  ])('rejects XML %s before inventory parsing', async (_, xml, limits, reason) => {
    await expectReason(buildOpcInventory(await pptx(xml), limits), reason)
  })

  it.each([
    ['DTD', '<!DOCTYPE a [<!ELEMENT a ANY>]><a/>', 'xml-dtd-prohibited'],
    ['entity declaration', '<!ENTITY payload "unsafe"><a>&payload;</a>', 'xml-entity-prohibited'],
    ['XInclude', '<a><xi:include href="file:///private"/></a>', 'xml-xinclude-prohibited'],
  ])('rejects XML %s before content or relationship parsing', async (_, xml, reason) => {
    await expectReason(buildOpcInventory(await pptx(xml)), reason)
  })

  it('rejects invalid explicit XML limits instead of falling back to an unbounded default', async () => {
    await expectReason(buildOpcInventory(await pptx(), { maxXmlBytes: 0 }), 'invalid-safety-limit')
  })

  it('applies the same XML gate at the upload parser boundary', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-xml-safety-'))
    const filePath = path.join(directory, 'unsafe.pptx')
    try {
      await fs.writeFile(filePath, await pptx('<!DOCTYPE a [<!ELEMENT a ANY>]><a/>'))
      await expectReason(validatePptxPackage(filePath, 'unsafe.pptx'), 'xml-dtd-prohibited')
    } finally {
      await fs.rm(directory, { recursive: true, force: true })
    }
  })

  it.each([
    [
      'UTF-16LE with BOM',
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<!DOCTYPE x><x/>', 'utf16le')]),
    ],
    [
      'UTF-16BE with BOM',
      Buffer.from([0xfe, 0xff, 0x00, 0x3c, 0x00, 0x78, 0x00, 0x2f, 0x00, 0x3e]),
    ],
    ['embedded NUL byte', Buffer.from('<a>\0</a>')],
  ])('rejects %s XML payloads with xml-encoding-unsupported', async (_, payload) => {
    const bytes = await pptx(payload)
    await expectReason(buildOpcInventory(bytes), 'xml-encoding-unsupported')
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-xml-utf16-'))
    const filePath = path.join(directory, 'utf16.pptx')
    try {
      await fs.writeFile(filePath, bytes)
      await expectReason(validatePptxPackage(filePath, 'utf16.pptx'), 'xml-encoding-unsupported')
    } finally {
      await fs.rm(directory, { recursive: true, force: true })
    }
  })

  it.each(['ppt/drawings/vmlDrawing1.vml', 'ppt/media/diagram.svg'])(
    'inspects %s parts through XML safety gate',
    async (partName) => {
      const zip = new JSZip()
      zip.file('[Content_Types].xml', '<T/>')
      zip.file('ppt/presentation.xml', '<p/>')
      zip.file(partName, '<!DOCTYPE x><x/>')
      const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
      await expectReason(buildOpcInventory(bytes), 'xml-dtd-prohibited')
    }
  )

  it('fails closed in buildOpcInventory when a raw ZIP entry mismatches JSZip indexing', async () => {
    const zip = new JSZip()
    zip.file('[Content_Types].xml', '<T/>')
    zip.file('ppt/presentation.xml', '<p/>')
    zip.file('ppt/slides/slide1.xml', '<s/>')
    const buf = Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }))
    const needle = Buffer.from('ppt/slides/slide1.xml')
    let cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    while (cdPos !== -1) {
      const nameLen = buf.readUInt16LE(cdPos + 28)
      if (buf.subarray(cdPos + 46, cdPos + 46 + nameLen).equals(needle)) {
        buf.writeUInt32LE(buf.readUInt32LE(cdPos + 38) | 0x10, cdPos + 38)
        break
      }
      cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), cdPos + 4)
    }
    await expectReason(buildOpcInventory(buf), 'zip-entry-name-mismatch')
  })
})
