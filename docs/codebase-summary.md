# Codebase Summary - NavSlides Editor

## Snapshot

NavSlides Editor is a self-hostable presentation editor built as a monorepo with
four npm workspaces (`server/`, `client/`, `shared/`, `website/`) plus the
`electron/` desktop wrapper. The current release is `v1.21.0` (tag `v1.21.0` on
`main`); `v1.16.0`–`v1.20.0` remain immutable prior published history. The repo also
carries `docs/`, `plans/`, `scripts/`, `tests/`, and checked-in corpus / report
artifacts used for verification. The editor shell uses the tab-based ribbon as
the default controls surface.

## Repository Layout

```text
navslides-editor/
├── client/        # React + Vite SPA
├── server/        # Express API + Socket.IO + file persistence
├── shared/        # Shared HTML/export/render helpers
├── website/       # VitePress documentation workspace
├── electron/      # Desktop wrapper
├── docs/          # Project docs
├── plans/         # Plans, reports, archived notes
├── scripts/       # Build / maintenance scripts
└── tests/         # Playwright, Vitest, k6, corpus checks
```

## Client Runtime

| Area              | Key Files                                                                 | Notes                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App shell         | `client/src/App.jsx`                                                      | `BrowserRouter` + `Routes`; `MainLayout` wraps app chrome; live/game routes stay outside the editor shell                                                                                              |
| Pages             | `client/src/pages/`                                                       | Route-level pages for home, editor, settings, explore, live, remote, speaker, and game player join                                                                                                     |
| Editor canvas     | `client/src/components/SlideCanvas.jsx`, `client/src/components/canvas/*` | Drag / resize / rotate / snap surface split into focused chrome, renderer, and interaction modules                                                                                                     |
| Ribbon shell      | `client/src/components/ribbon/*`, `client/src/stores/ui-store.js`         | `RibbonHeaderBar` and `RibbonPanel` are the default editor controls; active tab persists to localStorage and syncs through `ui-store.activeTab`; Home/View canvas controls share grid-size persistence |
| Element renderers | `client/src/components/canvas/element-renderers/`                         | Registry-based renderers for callout, icon, qrcode, drawing, svg, markdown, chart, latex, diagram, table, shape, line, game, and timeline                                                              |
| Properties panels | `client/src/components/properties/`                                       | Type-specific property editors, including game Content/Display/Scoring tabs                                                                                                                            |
| Hooks             | `client/src/hooks/`                                                       | Autosave, clipboard, keyboard, annotation sync, live timer, swipe/pinch/touch, game socket, and slide operations; `use-keyboard-contract.test.js` guards registry→hook forwarding                      |
| Stores            | `client/src/stores/`                                                      | Zustand stores for editor, presentation, and UI state                                                                                                                                                  |
| Utilities         | `client/src/utils/`                                                       | API wrapper, content safety, export helpers, project archive helpers, PPTX import/export helpers                                                                                                       |

### Editor Model

- `EditorPage.jsx` composes the editor shell, overlays, menus, toolbars, and
  modal surfaces. Shared dialogs now flow through `ModalShell`; dense panel
  sections use disclosure semantics in `CollapsibleSection`. After the
  `260529-2256` hardening refactor it is a thinner orchestrator: boolean modal-visibility flags live in `ui-store` (not local
  `useState`), the modal-mount JSX is lifted into `EditorModals.jsx` +
  `editor-modals-secondary.jsx`, and element-creation / export / AI handlers are
  extracted into `use-element-creation`, `use-export-actions`, and
  `use-ai-actions` hooks. The editor body (SlidePanel / RibbonPanel / SlideCanvas
  / PropertiesPanel) stays inline.
- **Ribbon polish** (plan 260530-1647): contextual Format tab driven by
  `ui-store.formatContext` (`{ hasSelection, elementType }`) — hidden when nothing
  is selected, relabelled by type via `formatTabLabel`. `RibbonBigButton`
  (~52px icon-over-label) promotes Home→Paste and Insert→Text Box + Picture.
  `StatusBar` zoom slider two-way bound to `ui-store.zoom`; view switcher toggles
  `editor-store.viewMode` (Normal / Slide Sorter / Present) via registered
  `ui-store.presentHandler`.
- Vertical (child) slides are first-class: `client/src/utils/active-slide-mapper.js`
  resolves the active edit target (parent or selected child, tracked by parent
  `id`) and `mapActiveSlide` routes EVERY element write path — element callbacks,
  clipboard paste/cut/duplicate, inline duplicate, media insert, and slide-ops
  group/align — to that target so writes never land on the wrong slide. The
  `{parentId, child}` editor model bridges to the flat socket/export
  `verticalIndex` convention via `toFlatVerticalIndex`.
- AI slide generation builds locally from the outline via
  `client/src/utils/build-slides-from-outline.js` (no network round-trip; every
  field escaped). `shared/src/types/ai-slide-contract.js` (`validateAiSlides`)
  is the runtime-validated seam for a future server-supplied element payload —
  schema check + safe-`type` allowlist (excludes html/code/svg) + content
  sanitization.
- `EditorPage.jsx` composes `RibbonHeaderBar` and `RibbonPanel` directly. The
  old `EditorMenuBar`, `Toolbar`, and `InsertMenu` surfaces have been removed.
  Tab selection is stored in `ui-store.activeTab`, validated on load, and
  persisted in localStorage.
- `QuickAccessToolbar` surfaces save progress, visible save failures, and an
  explicit retry action so autosave errors remain recoverable after the menu
  bar removal. Pending saves also retain a route-scoped browser draft before
  transport; reload presents remote-first recovery with explicit local/remote
  reconciliation, while storage-disabled/private-browsing limits remain
  documented in `docs/system-architecture.md`.
- Editor chrome a11y is tightened: toolbar state toggles and active rich-text
  commands expose `aria-pressed`, slide background swatches are keyboard
  reachable and labelled, the highlight palette uses `listbox` / `option`
  semantics, and `PropertiesPanel` is exposed as `role="complementary"` with
  the accessible name `Properties panel`.
- Action/Hotspot is normalized base-element metadata: it is selectable and inert in edit mode, while the browser runtime handles only validated URL, slide, navigation, email, and download actions. Unsafe or missing targets become inert with author/export feedback; `target: 'new'` uses opener isolation. Browser-only actions are omitted from PPTX with warnings rather than represented as native behavior.
- Smart Connector is `line.connections` metadata, not an element type. A shared resolver resolves same-slide target anchors to finite endpoint coordinates; missing/deleted targets retain last-resolved coordinates. PPTX emits a resolved native line with a warning that attachment semantics are flattened.
- Layout masters are presentation/slide metadata. The shared effective-slide resolver merges master fixed elements, placeholder bindings, overrides, and slide-owned elements for canvas, Reveal/offline, and export. While master edit is active, selection, clipboard, duplicate, select-all, media insertion, and batch operations target the master authoring surface rather than the active slide. PPTX flattens resolved layouts and warns; import does not synthesize native masters.
- Image `alt`, decorative, and long-description metadata plus media tracks, transcript, and audio-description metadata are validated browser semantics. Legacy decks remain loadable with warnings; local track assets participate in archive/offline rewriting. PPTX preserves image alt where supported and reports unsupported decorative, long-description, caption/track, transcript, and browser-playback semantics.
- Common property lock/layer actions now use Lucide icons instead of structural
  emoji or arrow glyphs.
- `SlideCanvas.jsx` owns core canvas interaction; clipboard and keyboard logic
  are pushed into hooks.
- `game-player-join-page.jsx` is the standalone player route for interactive
  game elements.
- `use-annotation-sync.js`, `use-live-timer-sync.js`, and `use-live-presentation.js`
  keep presenter-side live state in sync with Socket.IO.

## Server Runtime

| Area           | Key Files                                                                                                                   | Notes                                                                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry          | `server/index.js`                                                                                                           | Mounts REST routes, static `/uploads` and `/vendor`, and Socket.IO at `/ws`                                                                                                                                         |
| Storage        | `server/services/storage.js`                                                                                                | File-backed JSON persistence with per-file locks                                                                                                                                                                    |
| Live rooms     | `server/services/live-rooms.js`                                                                                             | In-memory room state, presenter tokens, annotations, and timer state                                                                                                                                                |
| Game engine    | `server/services/game-room-manager-singleton-service.js`, `server/services/game-socket-handler.js`                          | Game room lifecycle, scoring, timers, leaderboard, player join flow                                                                                                                                                 |
| PPTX import    | `server/routes/pptx-import.js`, `server/services/pptx-import/*`                                                             | `.pptx` upload route, parser isolation, geometry normalization, fidelity harness                                                                                                                                    |
| Project import | `server/routes/project-import.js`, `server/services/project-import-*.js`, `shared/src/project-import-content-validation.js` | Atomic `.navslides`/JSON import: preflight, media staging, publish or rollback                                                                                                                                      |
| REST routes    | `server/routes/*.js`                                                                                                        | Presentations, templates, share, history, upload, GitHub, sync, settings, media, live, games, plugins, project-import, project-export, pptx-semantic-fonts, pptx-edited-export, explore, analytics, marketplace, AI |

### Live Model

- Presenter join requires a server-issued `presenterToken`.
- Remote and speaker routes connect as controller surfaces, not as presenters.
- Viewer count excludes controllers.
- Live annotations and timers are in memory; restart clears live room state.
- There is no real-time collaborative slide editing.

## Shared Runtime

| Module                                     | Purpose                                                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/src/htmlGenerator.js`              | Reveal.js HTML, print HTML, offline HTML, and present-mode generation                                                                                                            |
| `shared/src/reveal-runtime-assets.js`      | Reveal.js 6.0.2 version receipt and the canonical manifest for `/vendor/reveal.js/dist` core, plugin, theme, vendor, and offline assets                                          |
| `shared/src/element-renderers.js`          | Shared element rendering helpers for export and preview                                                                                                                          |
| `shared/src/design-tokens.js`              | Design-token resolver: `DEFAULT_TOKENS`, `AUTO_FIELD_MAP`, `resolveAutoColor`, `isTokenVar` — single source for the `'auto'` → `var(--ns-*)` mapping shared by both render paths |
| `shared/src/theme-presets.js`              | 41 token presets (`THEME_PRESETS` via `shared/src/theme-preset-catalog.js`) across 7 categories; `{id,label,category,tokens,revealTheme}`                                        |
| `shared/src/neural-net/`                   | Offline CommonJS neural network architecture parser, layout, 4-level drill-down, PyTorch codegen, and browser runtime bundle                                                     |
| `shared/src/interactive-visual-presets.js` | Offline interactive HTML embed preset catalog (`ray-optics`, `image-compare`, `music-notation`, `gantt-mermaid`, `neural-net`)                                                   |
| `shared/src/html-embed-steps.js`           | Reveal `.fragment[data-html-step][data-html-step-at]` step marker emitter for stepped sandboxed HTML embeds                                                                      |
| `shared/src/fx/`                           | 8 animated canvas FX modules + `index.js` registry (`getFxModule`, `listFx`, `buildFxRuntimeScript`) for the `'fx'` slide background type                                        |
| `shared/src/slideNotes.js`                 | Canonical notes normalization                                                                                                                                                    |
| `shared/src/shapeUtils.js`                 | SVG shape/path helpers                                                                                                                                                           |
| `shared/src/presenterTools.js`             | Presenter overlay tools                                                                                                                                                          |
| `shared/src/types/presentation.js`         | JSDoc data model used by client and server                                                                                                                                       |

### Design Tokens and Theming

- `design-tokens.js` is the single resolver for the `'auto'` color sentinel.
  Element color fields set to `'auto'` resolve to `var(--ns-<token>)`; both render
  paths (shared string renderers and the React editor renderers) import the same
  resolver so the mapping never diverges. `DEFAULT_TOKENS` mirrors the historical
  hardcoded hex, so a token-free deck renders byte-identical at paint time.
- `htmlGenerator` injects `:root{--ns-*}` plus per-slide `[data-slide-idx]` token
  blocks ONLY when a deck actually uses tokens; frozen-hex user decks are left
  untouched (backward-compat contract). Saved user decks are never auto-migrated;
  only built-in element defaults and built-in templates use `'auto'`.
- Token presets live in `theme-presets.js` and surface in the Design ribbon
  ThemeGallery (live-switch, "Apply to all" as one undoable step) and HomePage
  `PRESET_THEMES` (new decks seed tokens).
- The layout library (`client/src/data/slide-templates/`) is a barrel
  (`slide-templates.js`) over 6 category modules (basic/content/layout/data/
  structure/ending) — 35 layouts on the 960×540 grid using `'auto'` colors.

### Background FX and Design Ideas

- Slide backgrounds support `type: 'fx'` (`{name, params, fallbackColor}`). The
  `shared/src/fx/` registry powers both the editor canvas
  (`client/src/components/canvas/slide-background-fx-canvas.jsx`) and the
  `htmlGenerator`-inlined browser runtime, so live viewers get FX through the
  iframe without a LiveViewPage change. The runtime honors
  `prefers-reduced-motion` (static frame) and falls back to `fallbackColor` for
  print/PDF.
- The Design Ideas engine (`client/src/lib/design-ideas/`: `analyze-slide.js` +
  `suggest.js`, pure functions) produces 3-5 ranked, deterministic suggestions —
  layout re-fits from the slide templates plus theme pairings from the presets.
  `design-ideas-panel.jsx` mounts in `EditorPage`, toggled from the View ribbon
  via `ui-store.showDesignIdeas`; Apply is one undoable step. No AI.

### Export and Import

- Standard HTML, present mode, preview, share, and offline output consume the Reveal.js 6.0.2 asset manifest. Vendor publication owns `/vendor/reveal.js/dist`, including built-in plugins under `dist/plugin/`; offline HTML inlines those same required assets and fails closed if one is unavailable.
- PPTX export is hybrid: stable primitives stay editable, while complex DOM-backed content and unsupported cases fall back to raster assets. Vertical child slides flatten recursively in parent-first order, including child notes and server-raster elements. Actions are browser-only and omitted with warnings; smart connectors become resolved native lines with an attachment warning; layout masters flatten to resolved objects without native-master preservation.
- Validated image alternatives map to native PPTX image metadata when the library supports them. Decorative/long-description and media caption, transcript, audio-description, track, and browser playback semantics are explicitly warned/fallback-limited rather than claimed as preserved.
- PPTX import uses `pptxtojson` as its only runtime parser; `pptx2json` is benchmark-sandbox-only, never a runtime fallback. A checked-in 11-deck corpus supports parser-relative metrics and separately hash-bound, two-pass importer qualification.

## Electron Wrapper

- `electron/main.js` starts the embedded server on port `3002`, sets
  `SLIDES_DATA_DIR` and `SLIDES_UPLOADS_DIR` under Electron `userData`, and
  launches the desktop window.
- The renderer uses Chromium sandboxing with `nodeIntegration: false` and
  `contextIsolation: true`.
- Window creation and navigation require the exact parsed app origin; external
  HTTP(S) targets open in the system browser. No preload/IPC bridge is exposed.

## Data and Persistence

| Path                             | Purpose                       |
| -------------------------------- | ----------------------------- |
| `server/data/presentations.json` | Presentation data             |
| `server/data/templates.json`     | Custom templates              |
| `server/data/share-tokens.json`  | Share links and passwords     |
| `server/data/github-config.json` | GitHub integration config     |
| `server/data/settings.json`      | App settings and AI API key   |
| `server/data/analytics.json`     | Share-view analytics          |
| `server/data/media.json`         | Uploaded media metadata       |
| `server/data/history/`           | Version snapshots             |
| `server/data/rclone.conf`        | rclone config                 |
| `server/data/sync-export/`       | Sync staging                  |
| `server/data/tmp-pptx-imports/`  | Temporary PPTX import uploads |
| `server/uploads/`                | Uploaded media files          |

- `storage.js` initializes the data folders on first run.
- File writes are serialized with per-file locks.
- All JSON state files in `server/data/` are written through `writeJsonAtomic`
  (temp file + rename) to guarantee crash safety under concurrent reads,
  `node --watch` restarts, or process termination mid-write. Direct calls to
  `fs.writeJson` for persistent state are forbidden — extend the helper if a
  new file is added.
- File-backed settings may contain sensitive values and must not be committed
  or deployed publicly.

## Testing Surface

- Vitest covers client utilities, stores, hooks, server routes, and PPTX helpers.
- Playwright covers editor flows, live flows, game flows, import/export, and
  visual regression.
- `k6` load tests target REST and WebSocket paths.
- The PPTX corpus metrics harness validates parser-relative semantic fidelity and
  round-trip stability. The separate importer qualification gate fails closed
  against the exact checked-in 11-deck manifest and source hashes, then evaluates
  finite native scene/chart/SmartArt/placeholder evidence across both importer passes.
- **Feature-coverage traceability matrix** (`scripts/feature-inventory/`): a pipeline of scripts (`build-inventory.mjs` → `extract-tags.mjs` → `join-run-status.mjs` → `build-matrix.mjs` → `check-coverage-gate.mjs`) scans `[cap:<id>]` annotations in test files and joins them against `feature-manifest.json` (129 capabilities across action/canvas/command/connector/control/element/export/flow/layout/media/runtime/shortcut/teaching domains). Produces `docs/feature-coverage-matrix.md` (auto-generated — do not hand-edit) and machine JSON at `scripts/feature-inventory/reports/feature-coverage-matrix.json` (not under archived plan paths). Run via `npm run matrix` / `npm run matrix:gate`. Editor-core matrix is currently **129/129 PASS** (0 allowlist entries in `coverage-gate-allowlist.json`); CI job `feature-coverage-gate` runs the gate as a non-required warn-first check.
- **Element-control audit matrix** (`scripts/feature-inventory/element-control-*`): a separate detailed harness layered on top of the feature-coverage matrix. `element-control-expected-controls.json` defines the expected control inventory for all 19 canonical element types; `element-control-audit-matrix.json` stores one row per `element/control/surface`; `validate-element-control-audit-matrix.mjs` enforces allowed statuses, evidence/testCoverage, and security fields for content-bearing controls. Run via `npm run matrix:element-control`; `npm run matrix:gate` includes it. The generated report is `plans/260617-0739-element-control-audit-matrix-tdd/reports/element-control-audit-matrix-current.md`.

## Behavior Notes

- `slide.notes` is canonical; `speakerNotes` is a legacy alias.
- `client/src/index.css` is the global stylesheet (Tailwind v4 `@theme` declarations + tokens), accompanied by `client/src/components/properties/native-family-editor.css` (`@reference "../../index.css";`) for native family/equation editor controls.
- New code should stay under the 200 LOC guideline where practical; legacy
  oversize files are refactor targets, not automatic violations.
- Game elements are first-class slide elements with dedicated presenter/player
  flows and 20 game types.

## Repo Notes

- Root package version is `1.21.0`, matching release tag `v1.21.0` on `main`.
- `v1.16.0`–`v1.20.0` remain immutable prior published release history.
- Product manifests and lock metadata own the product version;
  `runtime-versions.json` owns runtime/toolchain pins.
- Release boundaries and qualification gates are in
  [`deployment-guide.md#release`](deployment-guide.md#release) and owned by
  [`release-target-policy.json`](../config/release-target-policy.json)
  (`release-target-policy-v5`). Public deliverables for `v1.21.0` are the exact
  prebuilt Docker image (with `user-risk-accepted` container vulnerability
  advisory for private single-user self-hosting, not a security pass) and
  GitHub-hosted Windows NSIS/portable EXEs (qualified by `electron-runtime-closure`,
  optional Authenticode signing or disclosed `authenticode-unsigned` + SHA-256,
  and GitHub Actions SLSA `attestation`). Physical Windows OfficeCLI
  (`officecli-physical`) and Microsoft PowerPoint visual-oracle G5
  (`fidelity-powerpoint`) are **not selected** for `v1.21.0`: PPTX import/export
  is qualified by the automated Linux importer corpus and browser suite only,
  with no pixel-perfect PowerPoint compatibility claim. Linux and macOS desktop
  packages remain local source builds (`not-selected`). Workflows and exact-SHA
  receipts must still prove execution.
- Runtime baseline is Node.js >=22.22.2, >=24.15.0, or >=26; CI and the container use 22.23.3.
- There is no database layer; persistence is file-based by design.
- There is no full TypeScript migration; JSDoc is the type system.
- The repo includes large generated artifacts such as template assets, icon
  path data, plans, and report archives.
