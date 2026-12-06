# LaTeX & Math

NavSlides Editor provides first-class support for mathematical notation and diagrams through two complementary systems: **KaTeX** for inline and display math, and **TikZJax** for vector diagrams.

## Inserting a LaTeX block

1. On the **Insert** ribbon tab click **Add LaTeX / TikZ** (`Σ`), right-click the slide canvas and choose **Insert → LaTeX**, or double-click an existing LaTeX element on a slide.
2. A centered split-pane **LaTeX / TikZ** modal dialog opens with a symbol palette and source editor (plus live syntax validation feedback) on the left and a **live preview** pane on the right.
3. Type your LaTeX or TikZ source (or click shortcuts in the symbol palette) to preview the rendered output as you edit.
4. Click **Apply** to save your changes to the slide element, or click **Cancel** (or press `Escape`) to discard them.

::: tip
You can resize and reposition the LaTeX block just like any other element — drag to move, drag corners to scale.
:::

## Display math with KaTeX

KaTeX is used to render standard LaTeX math notation. Use `\[...\]` or the `equation` environment for display math:

```latex
\[
  \hat{H}\psi = E\psi
\]
```

```latex
\begin{equation}
  \nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}
\end{equation}
```

### Aligned equations

```latex
\begin{align}
  f(x) &= x^2 + 3x + 2 \\
       &= (x+1)(x+2)
\end{align}
```

### Fractions, sums, and integrals

```latex
\[
  \int_0^\infty e^{-x^2}\, dx = \frac{\sqrt{\pi}}{2}
\]
```

```latex
\[
  \sum_{n=0}^{\infty} \frac{x^n}{n!} = e^x
\]
```

## TikZ diagrams

For vector graphics and complex diagrams, NavSlides Editor supports **TikZJax** — a WebAssembly port of PGF/TikZ that runs entirely in the browser.

### Simple example

```latex
\begin{tikzpicture}
  \draw[thick, ->] (0,0) -- (3,0) node[right] {$x$};
  \draw[thick, ->] (0,0) -- (0,3) node[above] {$y$};
  \draw[blue, thick] (0,0) parabola (2,2);
  \node at (1.5,0.8) [right] {$y = x^2$};
\end{tikzpicture}
```

### Block diagram

```latex
\begin{tikzpicture}[node distance=2cm, auto]
  \node[draw, rectangle] (A) {Input};
  \node[draw, rectangle, right of=A] (B) {Process};
  \node[draw, rectangle, right of=B] (C) {Output};
  \draw[->] (A) -- (B);
  \draw[->] (B) -- (C);
\end{tikzpicture}
```

::: warning
TikZ rendering uses WebAssembly and may take a moment on first load. Complex diagrams with many nodes may be slower to render in the live preview.
:::

## Inline math in text elements

Text elements support KaTeX inline math nodes (`MathNode` in TipTap, stored as `<span data-math-latex="...">`):

- Click a rendered inline math node while editing a text element to edit its LaTeX expression inline (press `Enter` to apply or `Escape` to cancel).
- Typing plain `$...$` delimiters in TipTap does not automatically convert text into math; for authoring new equations or centered display math, use **Insert → Content → Add LaTeX / TikZ** (`Σ`) or the equation structure editor for imported PowerPoint equations.

## Common KaTeX packages and commands

KaTeX supports a large subset of LaTeX. Frequently used commands:

| Command                           | Output                |
| --------------------------------- | --------------------- |
| `\frac{a}{b}`                     | Fraction              |
| `\sqrt{x}`                        | Square root           |
| `\vec{v}`, `\mathbf{v}`           | Vector notation       |
| `\hat{x}`, `\tilde{x}`            | Accents               |
| `\text{word}`                     | Text inside math      |
| `\begin{pmatrix}...\end{pmatrix}` | Matrix                |
| `\left( ... \right)`              | Auto-sized delimiters |

See the full [KaTeX support table](https://katex.org/docs/support_table.html) for a complete reference.

## Troubleshooting rendering issues

**Preview shows an error message**
Check the LaTeX source for syntax errors — missing `\end{}`, mismatched braces, or unsupported commands.

**TikZ output is blank**
Make sure you have a `\begin{tikzpicture}...\end{tikzpicture}` block. Some PGF libraries (e.g., `tikz-cd`) may not be available in TikZJax.

**Inline math expression did not update**
Click the inline math node, edit the expression in the inline input overlay, and press `Enter` (pressing `Escape` discards changes). If you need a new equation block, insert a **LaTeX / TikZ** element via **Insert → Content → Add LaTeX / TikZ**.
