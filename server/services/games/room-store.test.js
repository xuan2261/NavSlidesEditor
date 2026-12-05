// @vitest-environment node
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const crypto = require('crypto')
const { hash, token, validToken } = require('./room-store')

describe('games/room-store validToken', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('compares equal-length SHA-256 hex buffers via crypto.timingSafeEqual', () => {
    const spy = vi.spyOn(crypto, 'timingSafeEqual')
    const raw = token()
    const digest = hash(raw)

    expect(validToken(digest, raw)).toBe(true)
    expect(spy).toHaveBeenCalledTimes(1)
    const [left, right] = spy.mock.calls[0]
    expect(Buffer.isBuffer(left)).toBe(true)
    expect(Buffer.isBuffer(right)).toBe(true)
    expect(left.length).toBe(64)
    expect(right.length).toBe(64)
  })

  it('rejects mismatched tokens, wrong-length digests, non-strings, and oversized values without throwing', () => {
    const raw = token()
    const digest = hash(raw)

    expect(validToken(digest, `${raw.slice(0, -1)}${raw.endsWith('a') ? 'b' : 'a'}`)).toBe(false)
    expect(validToken('short-digest', raw)).toBe(false)
    expect(validToken('', raw)).toBe(false)
    expect(validToken(null, raw)).toBe(false)
    expect(validToken(digest, null)).toBe(false)
    expect(validToken(digest, 12345)).toBe(false)
    expect(validToken(digest, 'a'.repeat(129))).toBe(false)
  })
})
