# Your First Presentation

This tutorial walks you through creating a complete presentation from scratch — from blank deck to exported HTML file.

![The NavSlides Editor with a deck open](/img/editor-empty.png)

## 1. Creating a new presentation

1. Open NavSlides Editor in your browser (default server: `http://127.0.0.1:3002`, or `http://localhost:5173` during Vite development).
2. On the home screen, click **New Presentation**.
3. In the **New Presentation** dialog, enter a **Title** (e.g., "My First Deck") and click **Create**.

## 2. Choosing a template or slide layout

NavSlides gives you deck-level starters on the Home screen and slide-level layouts inside the editor:

- On the Home screen, the **Template Gallery** (**Built-in**) offers **89 built-in templates** across technical, academic, corporate, and creative categories (plus starter themes in the **New Presentation** dialog and any templates you save under **My Templates**).
- Inside the editor, clicking **Insert Template** in the left Slide Panel (or **Design → Layouts**) gives you **35 slide layouts** — including **Blank**, **Title Slide**, **Two Columns**, **Comparison**, and more.

For this tutorial, start with a **Blank** presentation in the **New Presentation** dialog, then click **Insert Template** in the left Slide Panel and pick **Title Slide**.

## 3. Editing the title slide

You'll see a slide with two text placeholders: a large title and a smaller subtitle.

1. **Double-click the title** ("Click to add title") to enter edit mode. This activates the **Font** and **Paragraph** controls in the **Home** ribbon tab.
2. Type your presentation title — for example, _Introduction to Reveal.js_.
3. Press `Escape` to finish editing the title.
4. **Double-click the subtitle** and type your name or a short description.
5. Press `Escape` again.

To change the font size:

1. Double-click the title to re-enter edit mode.
2. Select all the text (`Ctrl+A`).
3. Use the **Font size** dropdown in the **Home** ribbon tab (or **Text font size** in the right Properties Panel) and pick your preferred size.
4. Press `Escape`.

## 4. Adding a new slide

1. In the **Slide Panel** on the left, click **+ Add Slide** at the bottom (or press `Ctrl+M` / click **Insert Template** to choose from the 35 slide layouts).
2. A new slide appears.
3. Click the new slide thumbnail to navigate to it.

## 5. Adding a text box and an image

**Add a text box:**

1. Open the **Insert** ribbon tab and click **Text Box** (under **Basic**), or open the Command Palette (`Ctrl+K`) and run **Insert Text**.
2. A text box appears. Double-click it and type some content.
3. Use the **Home** ribbon tab to format your text (bold, color, font, size, alignment, etc.).

**Add an image:**

1. Open the **Insert** ribbon tab and click **Picture** (under **Basic**) to upload an image file from your computer, or click **Add image from URL** (the link icon next to **Picture**) to paste an image URL.
2. The image appears on the slide. Drag it to position it, and drag the corners to resize.

## 6. Applying a theme

1. Open the **Design** tab in the ribbon.
2. Click **Themes** to open the theme gallery, which shows **39 token-based design presets** across 7 categories plus **12 built-in reveal.js base themes** (**Black**, **White**, **League**, **Beige**, **Sky**, **Night**, **Serif**, **Simple**, **Solarized**, **Blood**, **Moon**, and **Dracula**).
3. Click any preset or base theme to apply it.
4. The background and typography update across all slides immediately. Use **Apply to all** to clear per-slide overrides.

## 7. Adding a slide transition

1. Click a slide in the left **Slide Panel** to select it.
2. Open the **Transitions** tab in the ribbon.
3. Click the **Transition** picker and choose **Fade** (or `None`, `Slide`, `Convex`, `Concave`, `Zoom`).
4. Under **Speed**, choose **Default**, **Fast**, or **Slow**, and optionally set a per-slide **direction** (`default`, `left`, `right`, `up`, `down`) and **duration** (`0–10000` ms) in the **Slide** section.

## 8. Presenting

1. Click **Present → From beginning (F5)** in the top-right ribbon bar, or press `F5`.
2. The presentation opens in presentation mode via reveal.js.
3. Use the **arrow keys** (or `Space`) to advance slides.
4. Press `S` to open the **speaker notes** window in a separate browser tab.
5. Press `Escape` to exit presentation mode.

## 9. Exporting as HTML

1. Click **File → Export HTML** in the top-left File menu.
2. NavSlides builds a portable offline `.html` file (embedding required local runtime assets) and downloads it to your computer.
3. Open the saved `.html` file in a browser to present.

::: tip
**File → Export HTML** builds a portable offline bundle and fails closed if required local assets are missing. Arbitrary external embeds or media may still require network access; see [Export & Sharing](/features/export#offline-html) and test on the presentation machine. If you need standard server-hosted HTML that references `/vendor/` assets, use `GET /api/presentations/:id/export`.
:::

Congratulations — you've built and exported your first presentation!

**Next steps:**

- [Academic Slides tutorial](/tutorials/academic-slides) — footers, LaTeX, two-column layouts
- [Using LaTeX & Math](/tutorials/using-latex) — deep dive on equations and TikZ diagrams
