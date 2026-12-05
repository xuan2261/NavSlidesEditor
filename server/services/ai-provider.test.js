import { afterEach, describe, expect, it, vi } from 'vitest'
import providerModule from './ai-provider.js'

const { callAI } = providerModule
const originalFetch = global.fetch

describe('AI provider custom endpoint transport', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    global.fetch = originalFetch
  })

  it('[cap:ai.endpoint-guard tier:deep] does not follow redirects after endpoint validation', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 302,
      statusText: 'Found',
      headers: new Map([['location', 'http://169.254.169.254/latest/meta-data']]),
    }))
    global.fetch = fetchMock

    await expect(
      callAI({ provider: 'custom', customEndpoint: 'https://93.184.216.34/v1' }, 'system', 'user')
    ).rejects.toThrow(/Custom API Error/)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  it('closes the pinned custom dispatcher in finally on both success and failure', async () => {
    const dispatchers = []
    const closeSpies = []
    global.fetch = vi.fn(async (_url, options) => {
      dispatchers.push(options.dispatcher)
      closeSpies.push(vi.spyOn(options.dispatcher, 'close'))
      expect(options.dispatcher.closed).toBe(false)
      if (dispatchers.length === 1) {
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'custom-ok' } }] }),
        }
      }
      throw new Error('upstream connection reset')
    })

    const result = await callAI(
      { provider: 'custom', customEndpoint: 'https://93.184.216.34/v1' },
      'system',
      'user'
    )
    expect(result).toBe('custom-ok')
    expect(closeSpies[0]).toHaveBeenCalled()
    expect(dispatchers[0].closed).toBe(true)

    await expect(
      callAI({ provider: 'custom', customEndpoint: 'https://93.184.216.34/v1' }, 'system', 'user')
    ).rejects.toThrow(/upstream connection reset/)
    expect(closeSpies[1]).toHaveBeenCalled()
    expect(dispatchers[1].closed).toBe(true)
  })

  it('passes Gemini API key in x-goog-api-key header instead of URL and passes timeout signal', async () => {
    const apiKey = 'AIzaSyTestHeaderOnlyKey1234567890'
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'gemini-ok' }] } }],
      }),
    }))
    global.fetch = fetchMock

    const result = await callAI(
      { provider: 'gemini', apiKey, model: 'gemini-2.0-flash' },
      'system',
      'user'
    )

    expect(result).toBe('gemini-ok')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent'
    )
    expect(url).not.toContain('key=')
    expect(url).not.toContain(apiKey)
    expect(options.headers['x-goog-api-key']).toBe(apiKey)
    expect(options.signal).toBeInstanceOf(AbortSignal)
  })

  it.each([
    '../other/endpoint',
    'gemini..flash',
    'gemini-2.0-flash?key=injected',
    'gemini-2.0-flash/../../secret',
    '.leading-dot',
  ])('rejects invalid or path-traversal Gemini model name %s before fetch', async (model) => {
    const fetchMock = vi.fn()
    global.fetch = fetchMock

    await expect(
      callAI({ provider: 'gemini', apiKey: 'AIzaSyTestModelKey1234567890', model }, 'sys', 'usr')
    ).rejects.toThrow('Invalid Gemini model name')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('redacts leaked secrets in Gemini error messages', async () => {
    const leakedKey = 'AIzaSyLeakedGeminiKey1234567890'
    global.fetch = vi.fn(async () => ({
      ok: false,
      statusText: 'Forbidden',
      json: async () => ({
        error: { message: `Denied for ${leakedKey} at https://x.test?key=querysecret` },
      }),
    }))

    await expect(callAI({ provider: 'gemini', apiKey: leakedKey }, 'sys', 'usr')).rejects.toThrow(
      /Gemini API Error: Denied for <REDACTED_TOKEN> at https:\/\/x\.test\?key=<REDACTED_TOKEN>/
    )
  })

  it('passes AbortSignal timeout to OpenAI fetch requests', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'openai-ok' } }] }),
    }))
    global.fetch = fetchMock

    const result = await callAI(
      { provider: 'openai', apiKey: 'sk-test-openai-key', model: 'gpt-4o-mini' },
      'sys',
      'usr'
    )

    expect(result).toBe('openai-ok')
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })
})
