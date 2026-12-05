const { assertSafeAiEndpoint } = require('./ai-endpoint-guard')

const AI_TIMEOUT_MS = Number(process.env.NAVSLIDES_AI_TIMEOUT_MS) || 30000
const GEMINI_MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

function redactSecrets(text) {
  return String(text || '')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,})\b/g, '<REDACTED_TOKEN>')
    .replace(/\b(gh[pousr]_[A-Za-z0-9_]{8,})\b/g, '<REDACTED_TOKEN>')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '<REDACTED_TOKEN>')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, '$1<REDACTED_TOKEN>')
    .replace(/([?&]key=)[^&\s]+/gi, '$1<REDACTED_TOKEN>')
}

async function callAI(config, systemPrompt, userPrompt) {
  if (!config) throw new Error('AI not configured')

  switch (config.provider) {
    case 'openai':
      return callOpenAI(config, systemPrompt, userPrompt)
    case 'gemini':
      return callGemini(config, systemPrompt, userPrompt)
    case 'custom':
      return callCustom(config, systemPrompt, userPrompt)
    default:
      throw new Error(`Unsupported AI provider: ${config.provider}`)
  }
}

async function callOpenAI(config, system, user) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.7,
    }),
  })

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}))
    throw new Error(
      redactSecrets(`OpenAI API Error: ${errData.error?.message || response.statusText}`)
    )
  }

  const data = await response.json()
  return data.choices[0].message.content
}

async function callGemini(config, system, user) {
  const model = config.model || 'gemini-2.0-flash'
  if (typeof model !== 'string' || !GEMINI_MODEL_RE.test(model) || model.includes('..')) {
    throw new Error('Invalid Gemini model name')
  }

  let response
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: user }] }],
        }),
      }
    )
  } catch (err) {
    throw new Error(redactSecrets(err?.message || 'Gemini request failed'))
  }

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}))
    throw new Error(
      redactSecrets(`Gemini API Error: ${errData.error?.message || response.statusText}`)
    )
  }

  const data = await response.json()
  return data.candidates[0].content.parts[0].text
}

async function callCustom(config, system, user) {
  if (!config.customEndpoint) throw new Error('Custom endpoint not configured')

  // Guard returns a pinned dispatcher; the connection is locked to a validated
  // IP so fetch cannot re-resolve DNS to an internal address (rebinding TOCTOU).
  const { url: safeEndpoint, dispatcher } = await assertSafeAiEndpoint(config.customEndpoint)
  try {
    const endpointUrl = new URL(safeEndpoint)
    if (!endpointUrl.pathname.endsWith('/chat/completions')) {
      endpointUrl.pathname = `${endpointUrl.pathname.replace(/\/+$/, '')}/chat/completions`
    }
    const url = endpointUrl.toString()

    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      dispatcher,
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.customModel || 'local',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })

    if (!response.ok) {
      throw new Error(redactSecrets(`Custom API Error: ${response.statusText}`))
    }

    const data = await response.json()
    return data.choices[0].message.content
  } finally {
    await dispatcher?.close?.().catch?.(() => {})
  }
}

module.exports = { callAI, redactSecrets }
