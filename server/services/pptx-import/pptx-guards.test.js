import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import guards from './pptx-guards.js'

const { IMPORT_CRC_POLICY, validatePptxPackage } = guards

async function writeZip(filePath, entries, options = {}) {
  const zip = new JSZip()
  for (const [name, content] of Object.entries(entries)) zip.file(name, content)
  await fs.writeFile(filePath, await zip.generateAsync({ type: 'nodebuffer', ...options }))
}

/** Flip declared CRC fields so payload and CRC disagree (fail-closed regression fixture). */
function corruptZipCrc(bytes) {
  const corrupted = Buffer.from(bytes)
  for (let offset = 0; offset < corrupted.length - 4; offset += 1) {
    if (corrupted.readUInt32LE(offset) === 0x02014b50) {
      corrupted.writeUInt32LE((corrupted.readUInt32LE(offset + 16) + 1) >>> 0, offset + 16)
    }
    if (corrupted.readUInt32LE(offset) === 0x04034b50) {
      corrupted.writeUInt32LE((corrupted.readUInt32LE(offset + 14) + 1) >>> 0, offset + 14)
    }
  }
  return corrupted
}

describe('pptx package guards', () => {
  it('accepts a minimal PPTX package shape', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-'))
    const file = path.join(dir, 'valid.pptx')
    try {
      await writeZip(file, {
        '[Content_Types].xml': '<Types />',
        'ppt/presentation.xml': '<p:presentation />',
      })
      const result = await validatePptxPackage(file, 'valid.pptx')
      expect(result.entryCount).toBeGreaterThanOrEqual(2)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('[cap:import.upload-safety tier:deep] rejects non-PPTX names, renamed non-ZIPs, and missing required entries', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-'))
    try {
      const renamed = path.join(dir, 'renamed.pptx')
      await fs.writeFile(renamed, 'not a zip')
      await expect(validatePptxPackage(renamed, 'file.pdf')).rejects.toThrow(/Only .pptx/)
      await expect(validatePptxPackage(renamed, 'renamed.pptx')).rejects.toThrow(/not a ZIP/)

      const incomplete = path.join(dir, 'incomplete.pptx')
      await writeZip(incomplete, { '[Content_Types].xml': '<Types />' })
      await expect(validatePptxPackage(incomplete, 'incomplete.pptx')).rejects.toThrow(
        /required PPTX/
      )
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('[cap:import.upload-safety tier:deep] rejects packages over the decompression budget', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-'))
    const file = path.join(dir, 'large.pptx')
    try {
      await writeZip(file, {
        '[Content_Types].xml': '<Types />',
        'ppt/presentation.xml': '<p:presentation />',
        'ppt/media/image1.bin': '1234567890',
      })
      await expect(
        validatePptxPackage(file, 'large.pptx', { maxDecompressedBytes: 5 })
      ).rejects.toThrow(/decompression budget/)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('charges a large non-XML part in full without applying the XML byte cap', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-media-'))
    const file = path.join(dir, 'media.pptx')
    const contentTypes = '<Types />'
    const presentation = '<p:presentation />'
    const media = 'm'.repeat(64 * 1024)
    try {
      await writeZip(file, {
        '[Content_Types].xml': contentTypes,
        'ppt/presentation.xml': presentation,
        'ppt/media/image1.bin': media,
      })
      // Only XML parts are held and inspected, so the XML cap must not reach a
      // media part far larger than it, and that part's bytes must still be
      // charged in full against the decompression budget.
      const result = await validatePptxPackage(file, 'media.pptx', { maxXmlBytes: 1024 })
      expect(result.decompressedBytes).toBe(
        contentTypes.length + presentation.length + media.length
      )
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('CRC policy is fail-closed with a stable error code (C1)', () => {
    expect(IMPORT_CRC_POLICY).toMatchObject({
      mode: 'fail-closed',
      checkCRC32: true,
      errorCode: 'zip-crc-mismatch',
    })
  })

  it('[cap:import.upload-safety tier:deep] rejects intentional CRC mismatch with zip-crc-mismatch (C1)', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-crc-'))
    const file = path.join(dir, 'bad-crc.pptx')
    try {
      const zip = new JSZip()
      zip.file('[Content_Types].xml', '<Types />')
      zip.file('ppt/presentation.xml', '<p:presentation />')
      const good = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' })
      await fs.writeFile(file, corruptZipCrc(good))

      await expect(validatePptxPackage(file, 'bad-crc.pptx')).rejects.toMatchObject({
        code: 'zip-crc-mismatch',
        reason: 'zip-crc-mismatch',
        status: 400,
      })
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('[cap:import.upload-safety tier:deep] accepts good-CRC packages after CRC gate (C2)', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-good-crc-'))
    const file = path.join(dir, 'good-crc.pptx')
    try {
      await writeZip(file, {
        '[Content_Types].xml': '<Types />',
        'ppt/presentation.xml': '<p:presentation />',
      })
      const result = await validatePptxPackage(file, 'good-crc.pptx')
      expect(result.entryCount).toBeGreaterThanOrEqual(2)
      expect(result.decompressedBytes).toBeGreaterThan(0)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('[cap:import.upload-safety tier:deep] rejects NFD UTF-8 and non-ASCII non-UTF-8 ZIP entry names while accepting NFC UTF-8', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-encoding-'))
    try {
      // NFD UTF-8 entry name (JSZip keeps NFD key; raw-zip must reject instead of normalizing to NFC)
      const nfdFile = path.join(dir, 'nfd.pptx')
      await writeZip(nfdFile, {
        '[Content_Types].xml': '<Types />',
        'ppt/presentation.xml': '<p:presentation />',
        'ppt/slides/cafe\u0301.xml': '<!DOCTYPE x><x/>',
      })
      await expect(validatePptxPackage(nfdFile, 'nfd.pptx')).rejects.toThrow(
        /unsafe ZIP structure/i
      )

      // Non-ASCII bytes with UTF-8 flag (0x800) cleared (CP437 vs latin1 mismatch)
      const cp437Zip = new JSZip()
      cp437Zip.file('[Content_Types].xml', '<Types />')
      cp437Zip.file('ppt/presentation.xml', '<p:presentation />')
      cp437Zip.file('ppt/slides/x.xml', '<x/>')
      const cp437Buf = Buffer.from(
        await cp437Zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' })
      )
      const target = Buffer.from('ppt/slides/x.xml')
      for (
        let pos = cp437Buf.indexOf(target);
        pos !== -1;
        pos = cp437Buf.indexOf(target, pos + 1)
      ) {
        cp437Buf[pos + 11] = 0x82 // CP437 é, non-ASCII byte with bit 11 = 0
      }
      const cp437File = path.join(dir, 'cp437.pptx')
      await fs.writeFile(cp437File, cp437Buf)
      await expect(validatePptxPackage(cp437File, 'cp437.pptx')).rejects.toThrow(
        /unsafe ZIP structure/i
      )

      // Valid NFC UTF-8 entry name is accepted
      const nfcFile = path.join(dir, 'nfc.pptx')
      await writeZip(nfcFile, {
        '[Content_Types].xml': '<Types />',
        'ppt/presentation.xml': '<p:presentation />',
        'ppt/slides/caf\u00e9.xml': '<x/>',
      })
      const ok = await validatePptxPackage(nfcFile, 'nfc.pptx')
      expect(ok.entryCount).toBeGreaterThanOrEqual(3)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('[cap:import.upload-safety tier:deep] fails closed with zip-entry-name-mismatch when JSZip treats a non-slash raw entry as missing/dir', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pptx-guards-dirbit-'))
    const file = path.join(dir, 'dirbit.pptx')
    try {
      const zip = new JSZip()
      zip.file('[Content_Types].xml', '<Types />')
      zip.file('ppt/presentation.xml', '<p:presentation />')
      zip.file('ppt/slides/slide1.xml', '<x/>')
      const buf = Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }))
      // Mark slide1.xml with DOS directory attribute 0x10 so JSZip rekeys it with trailing slash.
      const nameNeedle = Buffer.from('ppt/slides/slide1.xml')
      let cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
      while (cdPos !== -1) {
        const nameLen = buf.readUInt16LE(cdPos + 28)
        if (buf.subarray(cdPos + 46, cdPos + 46 + nameLen).equals(nameNeedle)) {
          buf.writeUInt32LE(buf.readUInt32LE(cdPos + 38) | 0x10, cdPos + 38)
          break
        }
        cdPos = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), cdPos + 4)
      }
      await fs.writeFile(file, buf)
      await expect(validatePptxPackage(file, 'dirbit.pptx')).rejects.toMatchObject({
        code: 'zip-entry-name-mismatch',
        status: 400,
      })
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
