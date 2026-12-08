# Design Guidelines — NavSlides Editor

## Layout

The workspace is responsive rather than a fixed three-column shell. The authored canvas remains a fixed logical `960×540` surface; editor chrome adapts around it:

```
compact (<1024)       standard (1024–1279)       wide (≥1280)
canvas + overlays      navigator docked            navigator + inspector docked
inspector overlay      inspector overlay            shared inspector host
```

- **RibbonHeaderBar** and **RibbonPanel** span the workspace and adapt their density to the available container width.
- **SlidePanel** docks in standard and wide tiers; compact tier opens it as an overlay.
- **PropertiesPanel** and Design Ideas share one inspector host. It docks only in wide tier and otherwise opens as an overlay, so it does not shrink the canvas.
- **FindReplaceBar** overlays the top of the canvas (activated by Ctrl+F); **AnimationTimeline** overlays its bottom.
- **Modal composition** is extracted from `EditorPage`: `EditorModals.jsx` and `editor-modals-secondary.jsx` mount feature dialogs, while `ModalShell` owns the shared dialog/focus/backdrop contract. Escaping ribbon popups use `RibbonFloatingOverlay`.

---

## Color System

All colors are defined as CSS custom properties. Theme is applied via `data-theme` attribute on `<html>`.

### Dark Theme (default)

```css
:root {
  --bg-primary: #14110f; /* main app background */
  --bg-secondary: #1b1714; /* panels, sidebars */
  --bg-card: #241f1a; /* inputs, cards, raised surfaces */
  --text-primary: #f4eee7;
  --text-secondary: #c1b3a6;
  --brand: #b95736; /* primary action color */
  --accent: #c96442; /* warm accent highlight */
  --focus: #4f8ef7; /* keyboard focus */
  --selection: #4f8ef7; /* editor selection */
  --border: rgba(244, 238, 231, 0.08);
  --danger: #dc2626;
}
```

### Light Theme

Overrides via `[data-theme="light"]` selector. The app chrome uses parchment and ivory surfaces, while the authored slide canvas stays pure white through `--bg-canvas-default: #ffffff`.

```css
[data-theme='light'] {
  --bg-primary: #f8f3ea;
  --bg-secondary: #fffaf2;
  --bg-card: #fffdf8;
  --text-primary: #241915;
  --text-secondary: #5f5147;
  --brand: #b95736;
  --focus: #2563eb;
  --selection: #2563eb;
}
```

`--accent` remains an alias for `--brand` for backward compatibility. New UI chrome should use `brand` for CTAs, `focus` for keyboard rings, and `selection` for editor selection or technical active states.

The implementation also defines these supporting tokens in `client/src/index.css`: `--surface-0` through `--surface-4`, `--bg-panel`, `--bg-hover`, `--bg-active`, `--bg-workspace`, `--border-light`, `--border-strong`, `--accent-hover`, `--accent-light`, `--brand-hover`, `--brand-muted`, `--selection-muted`, `--success`, `--danger-hover`, `--warning`, plus shared radius and z-index tokens.

### Theme Toggle

`App.jsx` toggles `data-theme` attribute and persists preference to `localStorage('editor-theme')`. Default is `dark` if no value is stored.

---

## Typography

### Editor UI

- **Primary UI sans (`--font-ui-sans`)**: `'Anthropic Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Primary UI serif (`--font-ui-serif`)**: `'Anthropic Serif', Georgia, 'Times New Roman', serif` (used on root `h1`/`h2` headings outside slide canvas/rich-text)
- Font sizes follow a scale: 11px (labels), 13px (body), 15px (headings)

### Slide Canvas

Elements can use any of the fonts available in the ribbon font picker. Web fonts (Google Fonts, Computer Modern, Latin Modern Roman) are loaded on demand via stylesheets in `client/src/index.css` and are not bundled into the editor CSS.

18 font families offered in the font picker (`client/src/components/ribbon/controls/ribbon-text-formatting-controls.jsx`):

- **Sans-serif (9)**: Arial, Helvetica (`'Helvetica Neue'`), Verdana, Tahoma, Trebuchet (`'Trebuchet MS'`), Inter, Roboto, Open Sans, Source Sans Pro
- **Serif (5)**: Georgia, Times New Roman, Playfair Display, Merriweather, Computer Modern (`'Computer Modern Serif'`)
- **Monospace (3)**: Courier New, Fira Code, JetBrains Mono
- **Display (1)**: Impact

---

## Canvas

- **Fixed logical size**: 960 × 540 px (16:9 aspect ratio). This is a hard constraint — export fidelity depends on it.
- **Auto-scaling**: `SlideCanvas` uses a `ResizeObserver` on the container element. When the container size changes, it computes `scale = containerWidth / 960` and applies `transform: scale(scale)` with `transform-origin: top left`.
- **Coordinate system**: all element `x`, `y`, `width`, `height` values are in logical px at the 960×540 scale.

---

## Element Interaction

### Selection

- Single click on element → select (highlight border + handles)
- Shift+click → add to multi-selection
- Click canvas background → deselect all
- Double-click text element → enter TipTap text-edit mode

### Drag

- Click-drag selected element to reposition
- Smart guides appear when element edge or center aligns within 6px of another element or canvas edge/center
- Snaps to guide position on release

### Native geometry point editing

- Selected, unlocked imported custom shapes expose source-bound point handles.
- Handle chrome uses `selection` and `focus` tokens. Markers are 8 CSS pixels and
  hit targets are 44 CSS pixels, compensated for reflection, skew and canvas zoom.
- Drag previews only the local path; release commits one geometry operation.
  Escape or pointer cancellation restores the path without persisting a change.
- Arrow keys move one local logical pixel; Shift moves ten. The inspector exposes
  authored path-grid coordinates and native adjustment values separately.
- Canonical geometry uses its native preset and adjustment controls rather than
  the legacy shape-kind and corner-radius controls.

### Resize

- 8 resize handles on selection box
- Shift+drag → maintain aspect ratio
- Images have additional crop mode

### Rotate

- Rotation handle above selection box
- Shift+rotate → snap to 15-degree increments

### Multi-select

- Shift+click elements to build selection
- Move/delete all selected elements together
- Group selected elements → moves/resizes as a unit

### Context Menu

- Right-click element → context menu: copy, cut, paste, delete, lock, z-order, group/ungroup

---

## Component Patterns

### Buttons (5 variants)

| Variant                 | Use                              |
| ----------------------- | -------------------------------- |
| Primary (filled accent) | Main actions: Save, Export, Push |
| Secondary (outlined)    | Secondary actions: Cancel, Back  |
| Ghost (text only)       | Toolbar icon buttons             |
| Danger (red fill)       | Delete, Remove                   |
| Icon button             | Toolbar small icon-only actions  |

- Button variants must declare their border policy explicitly. Secondary buttons use `border border-border`; filled/ghost/icon variants use transparent borders unless a visible border is intentional.
- Icon-only buttons require an accessible name. Prefer explicit `aria-label` at the call site for destructive or context-sensitive actions. The shared Button supports `title` as a fallback for simple icon controls.
- Shared buttons use visible `focus-visible` rings with the blue focus token, not the brand color.
- Avoid broad `transition-all` on shared controls. Use property-specific transitions for color, border, shadow, opacity, or transform changes.

### Panels

- Background: `--bg-secondary`
- Border: 1px `--border` on the edge facing the canvas
- Padding: 12px internal
- Section headers: 11px uppercase label, `--text-secondary`
- Collapsible section headers should be real disclosure buttons with `aria-expanded` and visible keyboard focus. Slide thumbnail actions and selection controls should keep explicit labels and stable focus states.

### Modals

- Centered overlay with backdrop `rgba(0,0,0,0.6)`
- Background: `--bg-secondary`
- Max-width varies by content (400–800px)
- Close via Escape or explicit close button
- Use `role="dialog"`, `aria-modal="true"`, and a labelled title for interactive overlays.
- Move focus into the modal on open and return focus to the invoking control when the modal closes.
- Modal headers and action rows must wrap safely at narrow browser widths. Controls should not create horizontal page overflow.
- Shared `ModalShell` now covers the common dialog contract for migrated modals (`SyncModal`, `HistoryModal`, Home create/confirm, AI generator/copywriter/translate, share, media library, template picker): Escape/backdrop close, focus entry/trap/restore, latest-callback Escape handling after rerenders, and viewport-safe sizing.

### Product Tour

- `ProductTour.jsx` provides an interactive onboarding sequence via React-Joyride.
- Steps use explicit placements (`top`, `bottom`, `left`, `right`) with continuous navigation.
- The tour uses a `Joyride` callback to track completion and avoid manual `close => next` wiring.

### Toolbars and Ribbon

**Ribbon Architecture (default):**

- `RibbonHeaderBar` displays tabs: Home, Insert, Design, Format, Transitions, Animations, View
- `RibbonPanel` shows controls for the active tab
- Active tab persists to `localStorage` and syncs via `ui-store.activeTab`
- Tab-based organization groups related commands (insert elements, apply design, configure animations)

**Responsive ribbon contract:**

- `RibbonDensityProvider` selects compact, condensed, or wide density from the ribbon container; lower-frequency groups move into a named **More** menu rather than relying on an invisible horizontal scrollbar.
- The active panel owns its overflow behavior and inactive panels are hidden and cannot intercept pointer events.
- Group surfaces retain `data-ribbon-content-row`, `data-ribbon-section`, and `data-ribbon-section-label` hooks for keyboard and layout contracts.
- At coarse-pointer/tablet breakpoints, primary interactive targets use a 44 CSS-pixel hit area without inflating fine-pointer desktop density.
- At 320, 768, and 1024 CSS-pixel viewports, page-level horizontal overflow is not an acceptable fallback; owned ribbon overflow must not cover the canvas, status, or inspector controls.

**Contextual Format tab (dynamic):**

- The Format tab is hidden from the tab bar when nothing is selected and appears only when an element is selected. Selection context flows through `ui-store.formatContext` (`{ hasSelection, elementType }`) instead of prop-drilling `selectedElement` through `RibbonHeaderBar`.
- The tab label is type-specific via `formatTabLabel(type)`: Shape Format (`shape`/`line`), Picture Format (`image`), Table Design (`table`), Chart Design (`chart`), Code (`code`), Media (`video`/`audio`), and Format for text/unknown.
- Format auto-activates on the first render of a new selection (none → some). Once the user navigates to another tab while the selection persists, later type changes must not yank them back to Format.
- Losing the selection while Format is active falls back to Home. The brand terracotta active border already serves as the contextual accent — no extra accent class.
- Both `Tabs.Root` value props (`RibbonPanel` and `RibbonHeaderBar`) coerce a persisted `activeTab='format'` to `home` when `!hasSelection` (`effectiveTab` guard) so a reload never flashes an empty Format panel before an async effect can correct it.

**Big-button hierarchy:**

- A tab's primary action is promoted to `RibbonBigButton` (icon ~22px over an 11px label, ~52px tall) for PowerPoint-style visual hierarchy; secondary actions stay compact where the active density permits.
- Applied to: Home → Paste; Insert → Text Box (`onAddText`) and Picture (`onAddImageUpload`, file upload — not the URL-prompt `onAddImage`, which remains a small button).
- Big buttons accept an explicit `aria-label` so the visible label can differ from the stable accessible name used by tests/automation (e.g. visible "Text Box" / accessible "Add text", `data-testid="ribbon-insert-text"`).

**Status bar (PowerPoint-style):**

- `StatusBar` (rendered globally in `MainLayout`, outside the editor tree) shows attribution + version always, and gates the editor cluster (zoom + slide position + view switcher) on `ui-store.slidePosition.total > 0`, which doubles as the "editor active" signal (only `EditorPage` calls `setSlidePosition`).
- Zoom uses a range slider (`min=10 max=400 step=5` percent) two-way bound to `ui-store.zoom`, keeping the −/+/Fit buttons and the percent display.
- Slide position renders `Slide {current+1} / {total}` for top-level parent slides only.
- The view switcher toggles `editor-store.viewMode` (Normal / Slide Sorter) and triggers the registered `ui-store.presentHandler` for Present. `setPresentHandler` uses a plain `set` (never the function-updater idiom) so registering the handler never opens the present window.

**Toolbar styling:**

- Background: `--bg-secondary`
- Icon buttons: 32×32px, `--text-secondary` idle, `--text-primary` hover, `--accent` active/selected
- Separator: 1px vertical `--border` between groups
- Dropdowns open below the trigger button
- Toggle buttons must expose `aria-pressed` when they represent stateful editor chrome or active rich-text commands.
- Slide background swatches must be keyboard reachable and carry explicit labels.
- Highlight color controls use `listbox`/`option` semantics instead of plain button groups.
- Keep accessible names stable on icon-only toolbar controls.
- Ribbon popups that can escape their command group use `RibbonFloatingOverlay` instead of inline `absolute top-full` panels. The overlay portals to `document.body`, anchors to the invoking control, clamps to the viewport on both axes, recomputes on scroll/resize, closes on Escape/outside click, and restores focus to the trigger.
- Migrated popup surfaces: File, header AI, header Share, Design theme/background, Transitions, Animations effect controls, Paragraph compact controls, Insert Advanced launcher, Shape, Table, and Games.
- Insert Advanced exposes fixed commands as direct icon buttons: Add kinetic text, Add math grid, Add Anime.js, Add Three.js, and Add timeline. Dynamic or multi-choice commands stay behind the icon-only `More advanced insert options` launcher, including Games and plugin insert items.

### Property Inputs

- Text inputs: full width, `--bg-card` background, `--border` border, 6px radius, blue focus ring
- Text inputs and selects use `focus:border-focus` plus a blue `focus:ring-focus/25` contract.
- Number inputs: typically 60–80px wide with unit label
- Color pickers: small swatch + hex input, with a visible blue focus ring and neutral surface ring offset
- Sliders: custom range input styled with accent color
- Toggles: checkbox-style or pill-switch
- `PropertiesPanel` uses `role="complementary"` with the accessible name `Properties panel`.
- Common property lock/layer actions should use Lucide icons rather than structural emoji or arrow glyphs.

---

## Templates and Layouts

The built-in `SLIDE_TEMPLATES` catalog remains the materialized-slide insertion source. Reusable layout masters are a separate, bounded model: normal slides resolve fixed master elements, bound placeholders, and slide-owned elements into one effective slide. Fixed master elements are edited only in master-edit context; placeholders remain slide-owned.

The Layout Manager creates, duplicates, renames, replaces, or deletes bounded custom layouts. System layouts are read-only until duplicated. Apply, Change, and Detach are distinct from inserting a materialized template; Detach materializes the effective slide without visual loss. Missing layout references render slide-owned content and warn rather than hiding content.

PPTX export flattens effective layouts into ordinary objects and warns; it does not synthesize or claim native PowerPoint masters. PPTX import remains flattened and does not synthesize layout masters.

---

## Slide Thumbnails (SlidePanel)

- Fixed width left panel
- Each thumbnail is a scaled-down canvas preview (CSS transform)
- Active slide highlighted with accent border
- Drag-to-reorder via drag events
- Add/duplicate/delete controls per thumbnail
- Hidden slides shown with reduced opacity

---

## Animation & Transition

### Fragment Animations

Managed via `AnimationTimeline` (bottom overlay). Each element on a slide can have a fragment index — elements with higher indices appear later in presentation sequence. The timeline shows elements as horizontal blocks ordered by fragment index. Drag to reorder.

The timeline `Preview` action opens an in-editor `AnimationPreviewModal` instead of launching full present mode. The modal renders only the active slide through a Reveal iframe and steps through the slide's real fragment indices, including sparse fragment orders.

### Slide Transitions

Configured at the presentation level with per-slide transition, direction, and duration overrides resolved via `resolveEffectiveTransition` in `shared/src/transition-settings.js`. Available types: none, fade, slide, convex, concave, zoom. `TransitionPreview.jsx` builds a two-slide deck and renders it via `generateOfflineHTML` (inlining local `/vendor/reveal.js` assets, not a CDN) inside a sandboxed iframe to preview the transition before committing.

---

## Design Tokens

NavSlides Editor uses a token-based design system defined in `shared/src/design-tokens.js`. Tokens apply at two scopes: deck (`presentation.designTokens`) and per-slide (`slide.designTokens`).

### Token Taxonomy

| Token key        | Field                  | Default                                                     |
| ---------------- | ---------------------- | ----------------------------------------------------------- |
| `colors.bg`      | Slide background       | `#1e1e2e`                                                   |
| `colors.surface` | Card / panel surface   | `#2a2a3e`                                                   |
| `colors.accent`  | Primary accent         | `#6366f1`                                                   |
| `colors.accent2` | Secondary accent       | `#8b5cf6`                                                   |
| `colors.text`    | Body text              | `#ffffff`                                                   |
| `colors.muted`   | Muted / secondary text | `rgba(255,255,255,0.6)`                                     |
| `fonts.heading`  | Heading font family    | `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` |
| `fonts.body`     | Body font family       | `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` |
| `radius`         | Border radius          | `8` (`8px` in CSS vars)                                     |
| `spacingScale`   | Spacing multiplier     | `1`                                                         |

### 'auto' Sentinel

Element color fields may be set to `'auto'`. At render time `resolveAutoColor(elementType, field)` (via `resolveColorField(value, elementType, field)`) maps `'auto'` → `var(--ns-<token>)`. Both the shared string renderers and the React canvas import the same resolver from `revealjs-shared` so the mapping never diverges. SVG paints must use the `style` attribute (not SVG presentation attributes) for token vars.

### Theme Presets (41)

`shared/src/theme-presets.js` exports `THEME_PRESETS` (41 presets) and `getThemePreset(id)`. Each preset: `{ id, label, category, revealTheme, tokens }`.

| Category  | Count | Examples                               |
| --------- | ----- | -------------------------------------- |
| minimal   | 5     | minimal-dark, minimal-light            |
| editorial | 5     | editorial-serif, editorial-mono        |
| developer | 8     | dev-dark, dev-terminal, latent         |
| corporate | 7     | corporate-blue, corporate-slate, datum |
| creative  | 8     | creative-gradient, creative-neon       |
| earthy    | 4     | earthy-warm, earthy-forest             |
| bold      | 4     | bold-contrast, bold-vivid              |

Surfaced in the Design ribbon ThemeGallery with live-switch and "Apply to all" as one undoable step. New decks seed tokens from the selected preset.

### Background FX (8)

Slide backgrounds support `type: 'fx'` with shape `{ name, params, fallbackColor }`. The `shared/src/fx/` registry powers both the editor canvas (`slide-background-fx-canvas.jsx`) and the `htmlGenerator`-inlined browser runtime.

| FX name           | Effect                 |
| ----------------- | ---------------------- |
| `gradient-blob`   | Animated color blobs   |
| `starfield`       | Moving star particles  |
| `matrix-rain`     | Falling character rain |
| `constellation`   | Connected star network |
| `particle-burst`  | Radiating particles    |
| `knowledge-graph` | Animated node graph    |
| `orbit-ring`      | Orbiting ring elements |
| `sparkle-trail`   | Sparkle trail effect   |

`fallbackColor` is used for print/PDF paths. The runtime honors `prefers-reduced-motion` (static first frame).

---

## Preset Themes (41)

Applied from the Design ribbon ThemeGallery or `HomePage` new-deck flow. Each preset sets `presentation.designTokens` (colors, fonts, radius, spacingScale) and a `revealTheme`. The 41 presets span 7 categories — see the Design Tokens section above for the full category breakdown.

Applying a preset overwrites the presentation's `designTokens` and `revealTheme`. Element color fields set to `'auto'` automatically reflect the new token values at render time without requiring per-element edits.
