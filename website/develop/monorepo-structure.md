# Monorepo Structure

NavSlides Editor uses npm workspaces. Each top-level package owns one concern. For the annotated codebase tour, see [`docs/codebase-summary.md`](https://github.com/xuan2261/NavSlidesEditor/blob/main/docs/codebase-summary.md).

## Workspace map

```
NavSlidesEditor/
├── client/    # React SPA (Vite) → client/dist/ in production
├── server/    # Express REST API + Socket.IO
├── shared/    # Pure Node.js utilities (client + server)
└── website/   # VitePress documentation site
```

The workspace list is owned by [`package.json`](https://github.com/xuan2261/NavSlidesEditor/blob/main/package.json). Electron desktop packaging is separate; `electron/` is not an npm workspace.

## Where things live

**`client/src/`**

- `pages/` — route components: `EditorPage`, `HomePage`, `LiveViewPage`, `RemoteControlPage`, `SpeakerViewPage`, `SettingsPage`, `ExplorePage`, `game-player-join-page`
- `components/` — `SlideCanvas`, `PropertiesPanel`, `SlidePanel`, the `ribbon/` UI, and modals
- `stores/` — Zustand state: `editor-store`, `presentation-store`, `ui-store`
- `hooks/` — `use-keyboard`, `use-clipboard`, `use-live-presentation`, and more
- `extensions/` — TipTap extensions (FontSize, FontFamily, MathExtension, …)
- `data/` — `element-defaults.js` is the **canonical list of the 19 element types**

**`server/`**

- `index.js` — wires up Express and imports modular routes
- `routes/` — `presentations`, `templates`, `share`, `upload`, `github`, `sync`, `history`, `media`, `live`, `pptx-import`, `project-import`, `project-export`, `plugins`, `settings`, `analytics`, `explore`, `marketplace`, `ai`, `games-rest-api-handler`
- `services/` — `storage` (file-based JSON), `socket-handler`, `live-rooms`, `pptx-exporter`, the `pptx-import/` pipeline, AI provider + guard
- `data/` + `uploads/` — runtime storage (JSON files + media), created on first run

**`shared/src/`**

- `htmlGenerator.js` + `element-renderers.js` — JSON → reveal.js HTML
- `shapeUtils.js`, `presenterTools.js`, `content-safety.js`, and `shared-*` color/text/PPTX helpers
- `theme-presets.js` — the 12 `SUPPORTED_REVEAL_THEMES` and 41 design presets; `fx/` — the 8 animated backgrounds
- `education/game-registry.js` — the canonical registry of **20 game subtypes** (including `duel-quiz`)

## The `shared` symlink

Because `shared` is an npm workspace, `client` and `server` import it as a normal dependency (`revealjs-shared`). Any logic used by both sides belongs here — never copy it into one package.

See also: [Architecture](/develop/architecture) · [Contributing](/develop/contributing).
