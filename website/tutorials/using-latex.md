# Using LaTeX & Math

This tutorial is a deep dive into writing mathematical notation and diagrams in NavSlides Editor — from simple inline expressions to complex TikZ figures.

## 1. Inserting a LaTeX block

A **LaTeX block** is a dedicated slide element for display math and diagrams.

1. Open the **Insert** ribbon tab and click **Add LaTeX / TikZ** (`Σ`, under **Content**).
2. A LaTeX element is placed on the slide and the centered split-pane **LaTeX / TikZ** modal dialog opens.
3. On the **left**, use the **Symbols** & **Templates** palette and type in the **LaTeX source** editor (with live syntax feedback below); the **right** pane displays a live preview.
4. Click **Apply** to save your changes, or **Cancel** to close without saving.

To edit the block later, double-click the LaTeX element on the canvas or click **Edit LaTeX / TikZ** in the right **Properties Panel** (where you can also adjust **Font Size** and **Color**). You can move and resize the LaTeX block like any other element.

## 2. Writing display math

Use standard LaTeX delimiters for display math. All of the following work:

```latex
\[ E = mc^2 \]
```

```latex
\begin{equation}
  \oint_{\partial \Sigma} \mathbf{B} \cdot d\boldsymbol{\ell} = \mu_0 I_{\text{enc}}
\end{equation}
```

```latex
\begin{equation*}
  \hat{H} \left| \psi \right\rangle = E \left| \psi \right\rangle
\end{equation*}
```

### Aligned multi-line equations

```latex
\begin{align}
  \nabla \times \mathbf{E} &= -\frac{\partial \mathbf{B}}{\partial t} \\
  \nabla \times \mathbf{B} &= \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t}
\end{align}
```

### Matrices

```latex
\[
  \mathbf{A} = \begin{pmatrix} a_{11} & a_{12} \\ a_{21} & a_{22} \end{pmatrix},
  \quad
  \det(\mathbf{A}) = a_{11}a_{22} - a_{12}a_{21}
\]
```

### Cases (piecewise functions)

```latex
\[
  f(x) = \begin{cases}
    x^2 & \text{if } x \geq 0 \\
    -x  & \text{if } x < 0
  \end{cases}
\]
```

## 3. Using TikZ for diagrams

TikZJax runs in the browser using WebAssembly. Use a `tikzpicture` environment:

### Simple node diagram

```latex
\begin{tikzpicture}[>=stealth, node distance=2.5cm]
  \node[circle, draw] (x) {$x$};
  \node[circle, draw, right of=x] (f) {$f$};
  \node[circle, draw, right of=f] (y) {$y$};
  \draw[->] (x) -- (f) node[midway, above] {\small input};
  \draw[->] (f) -- (y) node[midway, above] {\small output};
\end{tikzpicture}
```

### Commutative diagram

```latex
\begin{tikzpicture}
  \node (A) at (0,2) {$A$};
  \node (B) at (2,2) {$B$};
  \node (C) at (0,0) {$C$};
  \node (D) at (2,0) {$D$};
  \draw[->] (A) -- node[above] {$f$} (B);
  \draw[->] (A) -- node[left]  {$g$} (C);
  \draw[->] (B) -- node[right] {$h$} (D);
  \draw[->] (C) -- node[below] {$k$} (D);
\end{tikzpicture}
```

### Plot / function curve

```latex
\begin{tikzpicture}[scale=1.2]
  \draw[->] (-0.2,0) -- (3.5,0) node[right] {$x$};
  \draw[->] (0,-0.2) -- (0,2.5) node[above] {$y$};
  \draw[domain=0:3, smooth, thick, blue] plot (\x, {exp(-\x)*2});
  \node at (2.5,1.2) [blue] {$y=2e^{-x}$};
\end{tikzpicture}
```

## 4. Inline math in text elements

Text boxes support KaTeX inline math nodes (`MathNode` in TipTap, stored as `<span data-math-latex="...">`):

- Click a rendered math node inside a text box to edit its LaTeX source inline (`Enter` commits, `Escape` cancels).
- Typing plain `$...$` delimiters does not auto-convert plain text into math; to create a new equation or TikZ block, use **Insert → Content → Add LaTeX / TikZ** (`Σ`) (or use the Properties Panel equation structure editor for imported PowerPoint equations).

## 5. Common KaTeX packages and commands

KaTeX ships with built-in support for the most common LaTeX packages. A selection:

| Package / feature   | Example                                     |
| ------------------- | ------------------------------------------- |
| `amsmath`           | `\begin{align}`, `\begin{cases}`, `\text{}` |
| `amssymb`           | `\mathbb{R}`, `\mathcal{L}`, `\varnothing`  |
| `boldsymbol`        | `\boldsymbol{\theta}`, `\boldsymbol{\mu}`   |
| `physics` (partial) | `\bra{}`, `\ket{}`, `\braket{}`             |
| `cancel`            | `\cancel{x}`, `\bcancel{x}`                 |
| `color`             | `\color{red}{x}`                            |

See the [KaTeX support table](https://katex.org/docs/support_table.html) for a full list of supported functions.

## 6. Troubleshooting rendering issues

**"Unknown command" error in preview**
The command is not supported by KaTeX. Check the KaTeX support table and find an equivalent. For example, use `\mathbf` instead of `\bm`.

**Equation renders but is cut off**
The LaTeX block element is too small. Resize it by dragging the corner handles.

**TikZ diagram is blank (no output, no error)**

- Make sure you have `\begin{tikzpicture}` and `\end{tikzpicture}`.
- Some TikZ libraries (`tikz-cd`, `pgfplots`) may not be available in TikZJax. Try removing `\usetikzlibrary{...}` calls if you added any — basic TikZ works without them.

**Inline math edit did not apply**
Press `Enter` after editing an inline math node's expression (pressing `Escape` cancels the edit). For brand-new equations on a slide, use **Insert → Content → Add LaTeX / TikZ** (`Σ`).
