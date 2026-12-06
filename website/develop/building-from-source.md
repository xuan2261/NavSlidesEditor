# Building from Source

How to run NavSlides Editor locally for development. Requires **Node.js >=22.22.2, >=24.15.0, or >=26** and npm. CI and the Debian Trixie Slim container image pin Node.js 22.23.3. [`runtime-versions.json`](https://github.com/xuan2261/NavSlidesEditor/blob/main/runtime-versions.json) owns these pins, not qualification or release status.

## Clone and install

```bash
git clone https://github.com/xuan2261/NavSlidesEditor.git
cd NavSlidesEditor
npm install
```

`npm install` runs a `postinstall` step (`npm run vendor`) that copies vendored reveal.js assets into place.

## Run in development

```bash
npm run dev
```

This starts the Vite dev server (client) on **5173** and the Express API on **3002** concurrently. The Vite dev server proxies `/api`, `/uploads`, `/vendor`, and `/ws` to `:3002`, so open **http://localhost:5173** while developing.

## Production build

```bash
npm run build      # compile React → client/dist/
npm start          # serve the built client + API on :3002
PORT=8080 npm start # custom port
```

## Desktop app (Electron)

NavSlides embeds **Electron `44.11.5`**. Release automation builds Windows NSIS installer and portable `.exe` artifacts (`windows` target); `linux-desktop` and `macos-desktop` are `not-selected` in `release-target-policy-v5` and can be built locally from source:

```bash
npm run electron:dev          # run in dev mode (no packaging)
npm run electron:build:win    # Windows NSIS installer + portable .exe
npm run electron:build:linux  # Linux .AppImage + .deb (local source build)
npm run electron:build:mac    # macOS .zip (local source build)
```

## Docker

```bash
docker compose up -d          # server on :3002 with persistent volumes
docker compose logs -f        # tail logs
docker compose down -v        # stop + delete volumes
```

## Tests

```bash
npm run test                              # unit tests (Vitest)
npm run test:e2e                          # end-to-end tests (Playwright)
npm run test:corpus                       # alias for test:pptx:corpus-metrics
npm run test:pptx:corpus-metrics          # PPTX import/round-trip fidelity metrics
npm run test:pptx:importer-qualification  # strict PPTX importer qualification gate
npm run test:pptx:browser-audit           # PPTX browser render audit (smoke)
npm run test:load:api                     # k6 load test — REST API
npm run test:load:ws                      # k6 load test — WebSocket / Socket.IO
```

Run a single test file with `npx vitest run <path>` or `npx playwright test <path>`.

## Docs site

```bash
npm run docs:dev      # this VitePress site, locally
npm run docs:build    # production build
npm run docs:preview  # preview the built VitePress site
npm run docs:verify   # verify documentation facts against canonical sources
```

See also: [Architecture](/develop/architecture) · [Contributing](/develop/contributing).
