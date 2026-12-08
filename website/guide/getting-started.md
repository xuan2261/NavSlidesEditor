# Getting Started

## What is NavSlides Editor?

NavSlides Editor is a self-hostable, browser-based WYSIWYG presentation editor built on top of [reveal.js](https://revealjs.com/). It gives you the visual polish of modern slide tools without requiring a cloud account — run it on your laptop, a home server, or a Docker container.

Unlike editing raw Markdown or HTML reveal.js files, NavSlides Editor lets you:

- **Click and type** directly on slide elements with rich formatting
- **Drag, resize, and rotate** text boxes, images, shapes, and code blocks visually
- **Preview instantly** — no build step, no reload
- **Export anywhere** — HTML, offline HTML, PDF, or PPTX

## Key capabilities

- **Rich text formatting** via TipTap: headings, bold/italic/underline, font size & color, highlight, lists, tables, and code blocks
- **Ribbon UI** — a familiar PowerPoint-style ribbon with 6 permanent tabs (`Home`, `Insert`, `Design`, `Transitions`, `Animations`, `View`) plus a contextual `Format` tab that appears when an element is selected; an explicit **More** menu keeps lower-frequency groups reachable at constrained widths
- **PowerPoint-style status bar** — zoom slider with Fit controls, current slide position, and a Normal / Slide Sorter / Present view switcher; status bar, ribbon, canvas controls, shortcuts, and command palette share the same zoom state
- **Adaptive workspace** — the slide navigator and shared Properties / Design Ideas inspector dock when space permits and open as overlays at narrower editor widths so the canvas stays usable
- **Mouse, pen, and touch editing** — select, drag, resize, rotate, and crop through one pointer interaction model, with 2-finger pinch zoom on touch devices
- **LaTeX & TikZ** — write display math or full TikZ diagrams in a split-pane editor with live preview
- **Charts** — insert bar, line, pie, doughnut, radar, and polar area charts powered by Chart.js
- **Slide navigation** — first-class vertical (child) slides, reorderable slides, speaker notes
- **Themes & presets** — 12 built-in reveal.js themes (`black`, `white`, `league`, `beige`, `sky`, `night`, `serif`, `simple`, `solarized`, `blood`, `moon`, `dracula`) plus 41 token-based design presets across 7 categories
- **Footer sequences** — automatic section progress footers for academic talks
- **Export options** — [standard HTML and scoped offline HTML](/features/export), PDF, [three PPTX modes](/features/pptx-import-export), view-only share links, GitHub push
- **Cloud sync** — Proton Drive, S3, Google Drive, or any rclone remote

## Choose your installation method

NavSlides Editor can be run in three ways:

| Method                   | Best for                                       |
| ------------------------ | ---------------------------------------------- |
| **Docker** (recommended) | Private, always-on deployment for one operator |
| **Desktop App**          | Single-user, offline, local files              |
| **Node.js from source**  | Development, customization                     |

See the [Installation guide](/guide/installation) for step-by-step instructions.

## Opening the editor

Once running, navigate to `http://127.0.0.1:3002` in your browser (or `http://localhost:5173` when running the Vite dev server). You'll land on the **home screen**, which shows:

![The NavSlides Editor home dashboard](/img/home-dashboard.png)

- **New Presentation** — create a blank deck or pick a template
- **Recent files** — re-open presentations you've worked on before
- **Import** — open or import `.pptx`, `.pdf`, `.md` / `.markdown` / `.txt`, `.navslides`, and `.json` files from the Home sidebar (**Import PPTX**, **Import PDF**, **Import Markdown**, **Import Project**)

## Your first slide

1. Click **New Presentation** on the home screen.
2. Choose a template (or start blank).
3. Click the title text on the first slide and start typing.
4. Use the ribbon's **Home** tab (or the contextual **Format** tab) to change font, size, or color.
5. Press **Escape** to deselect and return to slide-selection mode.
6. Click the **+** button in the slide panel to add a new slide.

Changes auto-save after a short delay. Press **Ctrl+S** (or **Cmd+S** on macOS)
to save immediately; the quick-access Save button, File menu, and command palette
use the same save command.

## Next steps

- [Installation](/guide/installation) — detailed setup for Docker, desktop, and source
- [Your First Presentation](/tutorials/first-presentation) — a full walkthrough from blank deck to exported file
