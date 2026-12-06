# AI-Assisted Authoring

NavSlides Editor exposes a pluggable **AI provider** backed by `/api/ai` endpoints for generating outlines, rewriting text, and translating slides directly from the editor.

## What it does

- **AI Slide Generator** (`POST /api/ai/generate-outline`) — generate a structured slide outline from a topic, then build slides locally on the client
- **AI Copywriter** (`POST /api/ai/rewrite`) — rewrite selected text (`improve`, `shorten`, `expand`, `professional`, `casual`, `grammar`, or a custom prompt)
- **Translate** (`POST /api/ai/translate`) — translate slide HTML/text blocks into a target language while preserving tags
- **Connection Test** (`POST /api/ai/test-connection`) — verify credentials without persisting them

::: info Design Ideas is non-AI
The **Design Ideas** panel (under **View → Design Ideas**) generates layout and theme suggestions purely from local slide heuristics (`client/src/lib/design-ideas/`). It does not call `/api/ai` or any external LLM.
:::

## Configuration & endpoint guard

AI provider settings — **Provider** (`openai`, `gemini`, or `custom`), **API Key**, **Model**, and **Endpoint URL** / **Model Name** for OpenAI-compatible endpoints — are configured in **Settings → AI Configuration** and stored in `settings.json`, not via provider environment variables. Only the request timeout `NAVSLIDES_AI_TIMEOUT_MS` (default `30000` ms) is read from the environment (`server/services/ai-provider.js`).

Custom endpoints pass through `server/services/ai-endpoint-guard.js`, which enforces SSRF and DNS-rebinding protection using an `undici` dispatcher pinned to vetted public IP addresses:

- `localhost`, `*.localhost`, loopback (`127.0.0.0/8`, `::1`), link-local, multicast, and private/RFC1918 IP ranges are blocked.
- Custom endpoints must resolve to public IP addresses (local loopback models running on `localhost` are rejected by the guard).
- There is no per-user AI quota or budget setting — `/api/ai/*` only shares the global `/api/` Express rate limiter (`server/index.js`).

## Privacy posture

AI calls are opt-in per action — no slide content leaves the server unless the user clicks an AI action button. This matters for self-hosted instances handling sensitive material.
