# Presenting & Export

## Present mode

Click **Present → From beginning (F5)** in the top-right ribbon bar (or press `F5`) to launch your presentation, or click **Present → From current slide (Shift+F5)** (`Shift+F5`) to start from the active slide.

### Controls in present mode

| Key               | Action                                              |
| ----------------- | --------------------------------------------------- |
| `Right` / `Space` | Next slide / fragment                               |
| `Left`            | Previous slide / fragment                           |
| `Up` / `Down`     | Navigate vertical slides                            |
| `S`               | Open speaker notes                                  |
| `F`               | Toggle fullscreen                                   |
| `O`               | Overview / slide grid                               |
| `B` / `W`         | Black screen / White screen overlay                 |
| `Escape`          | Exit fullscreen, close overlay, or end presentation |

## Previewing the current slide, transitions, or animations

Instead of navigating from slide 1 every time you tweak a slide:

- **Present from current slide:** Press `Shift+F5` (or choose **Present → From current slide (Shift+F5)**) to jump directly to the active slide in present mode.
- **Transition Preview:** Open the **Transitions** ribbon tab and click **Preview** to test the slide transition.
- **Animation Preview:** Open the **Animations** ribbon tab (or **View → Timeline**) and click **Preview** to step through fragment animations on the current slide.

## Speaker notes & presenter timer

1. In the right **Properties Panel**, expand **Speaker Notes** and type your notes for the current slide (or click **View → Notes**).
2. In local present mode, press `S` to open the reveal.js speaker notes window.
3. For live sessions (**Share → Present Live**), the **Speaker View** (`/speaker/:roomCode`) and **Remote Control** (`/remote/:roomCode`) pages include an elapsed presenter timer, next-slide preview, and presenter controls. If you need a visible timer on a slide itself, insert a **Countdown** element from **Insert → Advanced → Games... → Countdown**.

## Themes

Open the **Design** ribbon tab and click **Themes** to choose from:

- **41 token-based design presets** across 7 categories (`minimal`, `editorial`, `developer`, `corporate`, `creative`, `earthy`, `bold`)
- **12 built-in reveal.js base themes**: `Black`, `White`, `League`, `Beige`, `Sky`, `Night`, `Serif`, `Simple`, `Solarized`, `Blood`, `Moon`, and `Dracula`

Themes update background, text, and accent styles across your deck (use **Apply to all** in the gallery to clear per-slide overrides). Element-level formatting takes precedence over theme defaults.

## Footer & page numbers

1. In **Design → Footer**, toggle **Footer On/Off**, **Numbers On/Off**, and pick the page number format (`1 / 10` or `1`).
2. In the right **Properties Panel** under **Slide Footer**, configure:
   - **Basic** or **Sequence** mode — display a per-slide section label or a multi-section sequence progress bar with an **Active Section** per slide
   - **Style** — customize **Font**, **Size** (`8–32`), **Active** color, and **Inactive color** (in Sequence mode)
   - **Page numbers** — toggle per-slide visibility (**Show page number on this slide**)

Footers display Basic/Sequence section labels and page numbers (elapsed timers live in Speaker View and Remote Control).

## Export options

Open the **File** menu in the top-left corner to export:

### PDF

Click **File → Export PDF** to open a print-ready PDF view with one page per slide (fragment states are expanded into separate pages).

### PowerPoint

Click **File → Export PPTX**, or use the **PPTX fidelity** controls inside the **File** menu when working with imported `.pptx` decks. See [PPTX Import & Export](/features/pptx-import-export) for Original recovery, Validated Edited export, and Reconstructed generation.

### HTML

Click **File → Export HTML** to build and download a portable offline `.html` file with required local runtime assets embedded (failing closed if required local assets are missing). Standard server-hosted HTML referencing `/vendor/` assets is served by `GET /api/presentations/:id/export`; see [Export & Sharing](/features/export) for details and offline limits.

### Project archive

Click **File → Export Project** to download a `.navslides` project archive containing your presentation and media for re-import via **File → Open Project**.

## Sharing

1. Click **Share → Share Link** in the top-right ribbon bar (or **Share → Present Live** for real-time rooms, **Share → View Analytics** for viewer stats).
2. Create a view-only link, optionally with a name, password, or expiration (`1`, `7`, `30`, or `90` days), or copy the iframe snippet from the **Embed** tab.
3. Viewers need network access to your instance and must satisfy any link password and expiration restrictions. This does not enable collaborative editing.
4. Delete/revoke the link to remove that access. See [Export & Sharing](/features/export#shareable-links).

### Example: exported slide

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/slide-export.html" style="width:100%;height:220px;border:none"></iframe>
</div>
