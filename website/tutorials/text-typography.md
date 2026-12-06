# Text & Typography

This tutorial covers the text tools: inserting text boxes, formatting, and inline math.

## Inserting a text box

1. Open the **Insert** ribbon tab and click **Text Box** (under **Basic**), or open the Command Palette (`Ctrl+K`) and run **Insert Text**.
2. A text element appears on the slide. Double-click it to start typing.
3. Press `Escape` when you're done editing.

## Formatting text

With text selected inside a text box, use the **Font** and **Paragraph** sections of the **Home** ribbon tab to configure:

- **Bold** (`Ctrl+B`) / **Italic** (`Ctrl+I`) / **Underline** (`Ctrl+U`) / **Strikethrough**
- **Font family** — choose from **18 built-in font families**:
  - **Sans-serif:** `Arial`, `Helvetica`, `Verdana`, `Tahoma`, `Trebuchet`, `Inter`, `Roboto`, `Open Sans`, `Source Sans Pro`
  - **Serif:** `Georgia`, `Times New Roman`, `Playfair Display`, `Merriweather`, `Computer Modern`
  - **Monospace:** `Courier New`, `Fira Code`, `JetBrains Mono`
  - **Display:** `Impact`
- **Font size** — pick from the dropdown (`10–96` px) or set **Text font size** in the right Properties Panel
- **Font weight** — choose `100–900`
- **Text color** & **Highlight** — pick text and highlight colors
- **Paragraph** — alignment (left, center, right), bullet or ordered lists, **Line Height**, and **Clear Formatting**

::: tip
You can mix fonts, sizes, weights, and colors within the same text box by selecting individual words and applying different styles.
:::

## Inline math

Text boxes support inline LaTeX math nodes rendered via KaTeX.

1. Double-click a text box to enter edit mode.
2. Inline math nodes render via KaTeX inside the text box and stay crisp in exports.
3. Click a rendered math expression to open its inline editor (press `Enter` to apply or `Escape` to cancel). For imported PowerPoint native equations, use the equation structure editor in the right Properties Panel.

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/inline-math.html" style="width:100%;height:140px;border:none"></iframe>
</div>
