import { webcrypto, createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { loadPptxSourceFontResources } from './use-pptx-source-font-loader'

const hash = (value) => createHash('sha256').update(value).digest('hex')
const document = { defaultView: { crypto: webcrypto } }
const bytes = new Uint8Array([0, 1, 127, 255])
const requestIdentity = '{"source":"explicit"}'
function responses({ corrupt = false, duplicate = false } = {}) {
  const face = { id: 'source-0', assetHash: hash(bytes) }
  return vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        sourceIdentity: hash(requestIdentity),
        status: 'ready',
        fontProfile: { schemaVersion: 1, faces: duplicate ? [face, face] : [face] },
      }),
    })
    .mockImplementation(async () => new Response(corrupt ? new Uint8Array([1]) : bytes))
}

describe('transferable authoritative source-font resources', () => {
  it('returns bounded hash-verified bytes without registering aliases or mutating the profile', async () => {
    const fetch = responses()
    const result = await loadPptxSourceFontResources({
      presentationId: 'deck',
      requestIdentity,
      document,
      fetch,
    })
    expect(result).toEqual({
      schemaVersion: 1,
      sourceIdentity: hash(requestIdentity),
      fontProfile: { schemaVersion: 1, faces: [{ id: 'source-0', assetHash: hash(bytes) }] },
      assets: [{ faceId: 'source-0', bytesBase64: 'AAF//w==' }],
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][1]).toMatchObject({
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
    })
  })
  it('rejects corruption and duplicate faces before a bundle can escape', async () => {
    await expect(
      loadPptxSourceFontResources({
        presentationId: 'deck',
        requestIdentity,
        document,
        fetch: responses({ corrupt: true }),
      })
    ).rejects.toMatchObject({ code: 'source-font-delivery-hash-mismatch' })
    const fetch = responses({ duplicate: true })
    await expect(
      loadPptxSourceFontResources({
        presentationId: 'deck',
        requestIdentity,
        document,
        fetch,
      })
    ).rejects.toMatchObject({ code: 'source-font-profile-invalid' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('checks cancellation after an awaited asset read/hash', async () => {
    const controller = new AbortController(),
      fetch = responses()
    const read = fetch.getMockImplementation()
    fetch.mockImplementation(async (...args) => {
      const response = await read(...args)
      controller.abort()
      return response
    })
    await expect(
      loadPptxSourceFontResources({
        presentationId: 'deck',
        requestIdentity,
        document,
        fetch,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('fetches multiple font faces concurrently while preserving profile order', async () => {
    const bytesA = new Uint8Array([1, 2, 3, 4])
    const bytesB = new Uint8Array([5, 6, 7, 8])
    const faceA = { id: 'face-a', assetHash: hash(bytesA) }
    const faceB = { id: 'face-b', assetHash: hash(bytesB) }
    let releaseA
    let releaseB
    const started = []
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sourceIdentity: hash(requestIdentity),
          status: 'ready',
          fontProfile: { schemaVersion: 1, faces: [faceA, faceB] },
        }),
      })
      .mockImplementation((url) => {
        started.push(url)
        if (url.includes(faceA.assetHash)) {
          return new Promise((resolve) => {
            releaseA = () => resolve(new Response(bytesA))
          })
        }
        return new Promise((resolve) => {
          releaseB = () => resolve(new Response(bytesB))
        })
      })

    const loading = loadPptxSourceFontResources({
      presentationId: 'deck',
      requestIdentity,
      document,
      fetch,
    })
    await vi.waitFor(() => expect(started).toHaveLength(2))
    // Resolve B before A to verify output still preserves [face-a, face-b] order.
    releaseB()
    releaseA()
    const result = await loading
    expect(result.assets.map((entry) => entry.faceId)).toEqual(['face-a', 'face-b'])
    expect(result.assets[0].bytesBase64).toBe(globalThis.btoa(String.fromCharCode(...bytesA)))
    expect(result.assets[1].bytesBase64).toBe(globalThis.btoa(String.fromCharCode(...bytesB)))
  })

  it('verifies source font hashes on non-HTTPS origins when crypto.subtle is unavailable', async () => {
    const insecureDocument = { defaultView: { crypto: {} } }
    const fetch = responses()
    const result = await loadPptxSourceFontResources({
      presentationId: 'deck',
      requestIdentity,
      document: insecureDocument,
      fetch,
    })
    expect(result.sourceIdentity).toBe(hash(requestIdentity))
    expect(result.assets).toEqual([{ faceId: 'source-0', bytesBase64: 'AAF//w==' }])
  })
})
