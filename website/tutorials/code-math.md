# Code, LaTeX & Markdown

This tutorial covers code blocks, LaTeX/TikZ elements, and Markdown blocks.

## Code blocks

1. Open the **Insert** ribbon tab and click **Code block** (under **Content**).
2. A code block element appears and the **Code Block** modal opens (double-click the element or click **Edit Code** in the right Properties Panel to reopen it later).
3. Choose from **24 supported languages** (including Python, JavaScript, TypeScript, C, C++, C#, Java, Go, Rust, R, Bash/Shell, SQL, HTML, CSS, JSON, YAML, LaTeX, and more) and **10 highlight themes** (7 dark and 3 light).
4. Write or paste your code, then click **Apply** to save (or **Cancel** to discard).
5. In the right **Properties Panel**, adjust **Language**, **Font Size** (`8–32`), **Round Corners** (`0–50px`), and configure **Walkthrough Steps** (**+ Add** steps with labels and start/end line ranges plus **Default Step**) to step through code highlights.

![A syntax-highlighted code element on a slide](/img/editor-code-element.png)

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/code-block.html" style="width:100%;height:260px;border:none"></iframe>
</div>

## LaTeX & TikZ

1. Open the **Insert** ribbon tab and click **Add LaTeX / TikZ** (`Σ`, under **Content**).
2. A LaTeX element appears on the slide and the **LaTeX / TikZ** modal dialog opens (double-click the element or click **Edit LaTeX / TikZ** in the right Properties Panel to reopen it later).
3. On the **left**, use the **Symbols** & **Templates** palette and type in the **LaTeX source** editor (display math, aligned equations, or TikZ diagrams).
4. On the **right**, a **live preview** renders as you type.
5. Click **Apply** to save (or **Cancel** to discard), and adjust **Font Size** or **Color** in the right Properties Panel.

![A rendered LaTeX/math element on a slide](/img/editor-latex-element.png)

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/latex-equation.html" style="width:100%;height:100px;border:none"></iframe>
</div>

::: tip
For TikZ diagrams, the editor uses TikZJax for client-side rendering. Wrap your code in `\begin{tikzpicture}...\end{tikzpicture}`. Note that TikZ diagrams use TikZJax and may require network access in exported HTML.
:::

## Markdown blocks

1. Open the **Insert** ribbon tab and click **Markdown** (under **Content**).
2. With the Markdown element selected, edit **Markdown Content** directly in the right **Properties Panel** (headings, lists, links, bold/italic, and fenced code blocks).
3. Adjust **Text Color** and **Font Size** (`8–120`) in the same panel — the rendered output updates live on the slide.

Markdown blocks are useful for quickly inserting formatted text without manual styling.
