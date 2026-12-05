import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import finalizeModule from './semantic-finalize.js'

const { __private } = finalizeModule
const { hashJsonObjectAsync, measureJsonBytesAsync } = __private

describe('semantic-finalize cooperative helpers', () => {
  it('hashJsonObjectAsync matches sha256(JSON.stringify(obj)) bit-for-bit', async () => {
    const sample = {
      'occ-1': { text: 'Hello "world"\n', nested: [1, true, null, { a: 'é' }] },
      'occ-2': { empty: [], omitted: undefined, num: 42 },
      'occ-3': undefined,
    }
    let yields = 0
    const asyncHash = await hashJsonObjectAsync(sample, async () => {
      yields += 1
    })
    const syncHash = createHash('sha256').update(JSON.stringify(sample)).digest('hex')
    expect(asyncHash).toBe(syncHash)
    expect(yields).toBeGreaterThanOrEqual(2)
  })

  it('measureJsonBytesAsync matches Buffer.byteLength(JSON.stringify(value)) and short-circuits past limit', async () => {
    const sample = {
      schemaVersion: 2,
      definitions: {
        a: { text: 'Tiếng Việt UTF-8' },
        b: { list: [1, 2, 3, { k: 'v' }] },
      },
      styles: { s1: { payload: 'x'.repeat(200) }, s2: undefined },
    }
    const exact = Buffer.byteLength(JSON.stringify(sample))
    const measured = await measureJsonBytesAsync(sample, exact + 1000)
    expect(measured).toBe(exact)

    const shortCircuited = await measureJsonBytesAsync(sample, 50)
    expect(shortCircuited).toBeGreaterThan(50)
  })
})
