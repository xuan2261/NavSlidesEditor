# Architecture

A high-level map of how NavSlides Editor is put together. For the full internal reference, see [`docs/system-architecture.md`](https://github.com/xuan2261/NavSlidesEditor/blob/main/docs/system-architecture.md) in the repository.

## Monorepo at a glance

NavSlides Editor has four npm workspaces, declared in [`package.json`](https://github.com/xuan2261/NavSlidesEditor/blob/main/package.json):

| Workspace | Role                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------------------- |
| `client`  | React + Vite single-page app; the editor UI. Builds to `client/dist/` for production.                    |
| `server`  | Express REST API + Socket.IO; serves the built client and persists data as JSON files.                   |
| `shared`  | Pure Node.js utilities used by **both** client and server (HTML generation, shapes, color/text helpers). |
| `website` | VitePress documentation site.                                                                            |

Electron desktop packaging is separate from the npm workspaces; `electron/` contains the desktop shell.

`shared` is consumed by `client` (at Vite build time) and `server` (at runtime) through npm-workspace symlinks, so the same logic never gets duplicated.

## Core data flow

The HTML export pipeline is shared across presentation playback surfaces:

```
presentation JSON  →  shared/src/htmlGenerator.js  →  reveal.js HTML
```

`htmlGenerator.js` walks the presentation's slides and elements and delegates per-element markup to `shared/src/element-renderers.js`. It powers standard HTML export (`GET /api/presentations/:id/export`), portable/offline HTML export (via `client/src/utils/offlineExport.js`), shareable-link serving, live presentation payloads, and GitHub push. Reconstructed PPTX export uses `client/src/utils/exportPptx.js` (`pptxgenjs`) paired with `server/services/pptx-exporter.js` / `server/utils/server-raster.js`, alongside **Original** and **Validated Edited** package exports.

## Live presentation

Real-time presenting runs over Socket.IO at path `/ws`. `server/services/socket-handler.js` plus `server/services/live-rooms.js` manage in-memory rooms on the default `/` namespace: presenter/viewer join, slide-change broadcast, remote control, annotation sync, and a shared timer. Game Mode uses the separate `/games` namespace via `server/services/game-socket-handler.js` and its own room manager.

## Where to go next

- [Monorepo Structure](/develop/monorepo-structure) — where each kind of code lives
- [Building from Source](/develop/building-from-source) — run it locally
- [`docs/system-architecture.md`](https://github.com/xuan2261/NavSlidesEditor/blob/main/docs/system-architecture.md) — the deep reference
