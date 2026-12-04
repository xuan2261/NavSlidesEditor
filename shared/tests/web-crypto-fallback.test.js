import { createHash, webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import webCryptoFallback from '../src/web-crypto-fallback.js'
import outputResources from '../src/pptx-semantic-output-resources.js'
import fontRequests from '../src/pptx-source-font-request.js'
import textLayoutBrowser from '../src/pptx-text-layout-browser.js'

const { sha256Hex, randomUuid } = webCryptoFallback
const { decodeSemanticOutputResources } = outputResources
const { collectSemanticFontRequests } = fontRequests
const { createBrowserTextMeasurer } = textLayoutBrowser

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const FONT_PATH = path.resolve('server/vendor/katex/dist/fonts/KaTeX_Main-Regular.ttf')

function nodeSha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

describe('web-crypto-fallback pure-JS SHA-256 and UUIDv4', () => {
  it('matches node:crypto SHA-256 bit-for-bit across block boundaries without crypto.subtle', async () => {
    const cases = [
      new Uint8Array(0),
      new TextEncoder().encode('abc'),
      new TextEncoder().encode('The quick brown fox jumps over the lazy dog'),
      ...[55, 56, 63, 64, 65, 119, 120, 128, 10240].map((size) =>
        Uint8Array.from({ length: size }, (_, i) => (i * 31 + 17) & 0xff)
      ),
    ]
    const httpLanCrypto = { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) }
    for (const data of cases) {
      const expected = nodeSha256(data)
      expect(await sha256Hex(data, httpLanCrypto)).toBe(expected)
      expect(await sha256Hex(data.buffer, undefined)).toBe(expected)
      expect(await sha256Hex(data, webcrypto)).toBe(expected)
    }
    const backing = Uint8Array.from({ length: 120 }, (_, i) => i)
    const slice = backing.subarray(13, 13 + 64)
    expect(await sha256Hex(slice, httpLanCrypto)).toBe(nodeSha256(slice))
  })

  it('generates valid RFC 4122 v4 UUIDs with randomUUID, getRandomValues-only, and Math.random fallback', () => {
    const nativeId = randomUuid(webcrypto)
    const getRandomValuesOnly = randomUuid({
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
    })
    const mathFallback = randomUuid(undefined)
    for (const value of [nativeId, getRandomValuesOnly, mathFallback]) {
      expect(value).toMatch(UUID_V4)
    }
    expect(new Set([nativeId, getRandomValuesOnly, mathFallback]).size).toBe(3)
  })

  it('decodes and verifies semantic output resources without crypto.subtle and fails closed on tampering', async () => {
    const fontBuf = await readFile(FONT_PATH)
    const fontHash = nodeSha256(fontBuf)
    const hash = 'a'.repeat(64)
    const semantic = {
      schemaVersion: 1,
      styles: {},
      fonts: {},
      definitions: {
        d1: {
          id: 'd1',
          kind: 'text',
          source: { partUri: 'ppt/slides/slide1.xml', nativeId: '2', preconditionHash: hash },
          components: [
            { id: 'body', kind: 'property', locator: { path: [0, 0], preconditionHash: hash } },
          ],
          content: {
            textDocument: {
              schemaVersion: 1,
              componentId: 'body',
              paragraphs: [
                {
                  componentId: 'p1',
                  properties: {},
                  defaultRunProperties: { fontLatin: { typeface: 'KaTeX_Main' }, fontSizePt: 12 },
                  runs: [{ componentId: 'r1', kind: 'text', text: 'Hello' }],
                },
              ],
            },
          },
        },
      },
      instances: {
        i1: {
          id: 'i1',
          definitionId: 'd1',
          slideId: 's1',
          parentInstanceId: null,
          localTransform: [1, 0, 0, 1, 0, 0],
          paintIndex: 0,
          overrides: {},
        },
      },
    }
    const requests = collectSemanticFontRequests(semantic)
    expect(requests.issues).toEqual([])
    const input = {
      schemaVersion: 1,
      sourceIdentity: nodeSha256(new TextEncoder().encode(requests.identity)),
      fontProfile: {
        schemaVersion: 1,
        faces: requests.faces.map(({ faceId, ...face }) => ({
          id: faceId,
          ...face,
          assetHash: fontHash,
        })),
      },
      assets: requests.faces.map(({ faceId }) => ({
        faceId,
        bytesBase64: fontBuf.toString('base64'),
      })),
    }
    const httpRealm = {
      crypto: { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) },
      TextEncoder,
      Uint8Array,
      atob,
    }
    const decoded = await decodeSemanticOutputResources(semantic, input, httpRealm)
    expect(decoded.assets).toHaveLength(1)
    expect(decoded.assets[0].bytes.byteLength).toBe(fontBuf.byteLength)

    const tamperedBytes = Buffer.from(fontBuf)
    tamperedBytes[0] ^= 1
    await expect(
      decodeSemanticOutputResources(
        semantic,
        {
          ...input,
          assets: [
            { faceId: input.assets[0].faceId, bytesBase64: tamperedBytes.toString('base64') },
          ],
        },
        httpRealm
      )
    ).rejects.toMatchObject({ code: 'semantic-output-hash' })

    await expect(
      decodeSemanticOutputResources(
        semantic,
        {
          ...input,
          sourceIdentity: '0'.repeat(64),
        },
        httpRealm
      )
    ).rejects.toMatchObject({ code: 'semantic-output-identity' })
  })

  it('creates a browser text measurer without crypto.subtle or crypto.randomUUID and rejects tampered hashes', async () => {
    const fontBuf = await readFile(FONT_PATH)
    const fontBytes = fontBuf.buffer.slice(
      fontBuf.byteOffset,
      fontBuf.byteOffset + fontBuf.byteLength
    )
    const fontHash = nodeSha256(fontBuf)
    class FakeFontFace {
      constructor(family, _bytes, desc) {
        this.family = family
        this.style = desc?.style ?? 'normal'
        this.weight = desc?.weight ?? '400'
        this.status = 'unloaded'
      }
      async load() {
        this.status = 'loaded'
        return this
      }
    }
    const makeFakeDocument = () => {
      const innerFonts = new Set()
      const win = {
        FontFace: FakeFontFace,
        ArrayBuffer,
        crypto: { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) },
        navigator: { userAgent: 'FakeUA', platform: 'Linux', language: 'en-US' },
        devicePixelRatio: 1,
        setTimeout,
        clearTimeout,
      }
      const frame = {
        isConnected: true,
        style: {},
        listeners: new Map(),
        setAttribute() {},
        addEventListener(type, fn) {
          this.listeners.set(type, fn)
        },
        remove() {
          this.isConnected = false
        },
        contentWindow: win,
        contentDocument: { defaultView: win, fonts: innerFonts },
      }
      return {
        defaultView: win,
        createElement: () => frame,
        body: {
          append(el) {
            queueMicrotask(() => el.listeners.get('load')?.())
          },
        },
      }
    }
    const valid = await createBrowserTextMeasurer({
      document: makeFakeDocument(),
      fontProfile: {
        schemaVersion: 1,
        faces: [{ id: 'main', typeface: 'KaTeX_Main', assetHash: fontHash }],
      },
      assets: [{ faceId: 'main', bytes: fontBytes }],
    })
    expect(valid.profile.sessionId).toMatch(UUID_V4)
    expect(valid.profile.fontIdentities).toEqual([{ faceId: 'main', assetHash: fontHash }])
    valid.dispose()

    const badHash = await createBrowserTextMeasurer({
      document: makeFakeDocument(),
      fontProfile: {
        schemaVersion: 1,
        faces: [{ id: 'main', typeface: 'KaTeX_Main', assetHash: '0'.repeat(64) }],
      },
      assets: [{ faceId: 'main', bytes: fontBytes }],
    })
    expect(badHash.profile.fontIdentities).toEqual([])
    badHash.dispose()
  })
})
