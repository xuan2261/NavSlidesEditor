const zlib = require('node:zlib')

const HAS_NATIVE_CRC32 = typeof zlib.crc32 === 'function'

let table = null
function getTable() {
  if (table) return table
  table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
    table[index] = value >>> 0
  }
  return table
}

function toBytes(chunk) {
  return Buffer.isBuffer(chunk) || chunk instanceof Uint8Array ? chunk : Buffer.from(chunk)
}

function createCrc32() {
  if (HAS_NATIVE_CRC32) {
    let state = 0
    return {
      update(chunk) {
        state = zlib.crc32(toBytes(chunk), state) >>> 0
        return this
      },
      digest() {
        return state >>> 0
      },
    }
  }
  const crcTable = getTable()
  let state = 0xffffffff
  return {
    update(chunk) {
      const bytes = Buffer.from(chunk)
      for (const byte of bytes) state = crcTable[(state ^ byte) & 0xff] ^ (state >>> 8)
      return this
    },
    digest() {
      return (state ^ 0xffffffff) >>> 0
    },
  }
}

function crc32(buffer) {
  if (HAS_NATIVE_CRC32) return zlib.crc32(toBytes(buffer)) >>> 0
  return createCrc32().update(buffer).digest()
}

module.exports = { createCrc32, crc32 }
