# Academic Slides

This tutorial shows how to build a polished academic talk: section footers, LaTeX equations, TikZ diagrams, two-column layouts, syntax-highlighted code, and portable HTML export.

## 1. Choosing the Academic preset

1. Create a new presentation from the Home screen (for example, pick the **Serif** starter or browse academic decks in the **Built-in** Template Gallery).
2. Once in the editor, open the **Design** tab in the ribbon.
3. Click **Themes** and pick the **Academic Paper** preset (under `editorial`). This applies:
   - A clean serif font pairing (`Georgia` / `Times New Roman`)
   - An academic navy accent palette
   - Theme tokens that automatically style new elements

## 2. Setting up the footer sequence

The footer system displays section labels and page numbers at the bottom of every slide.

1. In the **Design** ribbon tab under **Footer**, click **Footer Off** to toggle it to **Footer On** (and click **Numbers Off** → **Numbers On** to show `1 / 10` or `1` page numbers).
2. In the right **Properties Panel**, expand the **Slide Footer** section.
3. Under **Footer Style**, switch from **Basic** (one section text per slide) to **Sequence**.
4. Under **Section Titles**, click **+ Add Section** to define your talk sections:
   - `Introduction`
   - `Methods`
   - `Results`
   - `Discussion`
5. Customize **Font** (e.g., `Inter`, `Computer Modern`, `Playfair Display`), **Size** (`8–32`), **Active** color, and **Inactive color**.
6. Select each slide in the left Slide Panel and pick its section under **Active Section** (or **None**) in **Slide Footer**.

::: tip
In **Sequence** mode, the footer highlights the active section for each slide while dimming inactive ones, giving your audience a constant progress indicator through the talk.
:::

## 3. Adding LaTeX equations

1. Navigate to a slide where you want to show a result (e.g., the Results section).
2. Open the **Insert** ribbon tab and click **Add LaTeX / TikZ** (`Σ`, under **Content**).
3. A LaTeX element is placed on the slide and the centered split-pane **LaTeX / TikZ** modal opens. On the **left**, type a display equation (or insert symbols/snippets from the palette):

```latex
\[
  \chi^2 = \sum_{i=1}^{N} \left(\frac{y_i - f(x_i;\boldsymbol{\theta})}{\sigma_i}\right)^2
\]
```

4. The **live preview** renders the equation on the **right** pane.
5. Click **Apply** to save it onto the slide (or **Cancel** to discard).
6. Resize and reposition the LaTeX block as needed, or adjust **Font Size** and **Color** in the right **Properties Panel**.

## 4. Adding a TikZ diagram

For a methods diagram or schematic:

1. Click **Insert → Content → Add LaTeX / TikZ** (`Σ`).
2. In the left pane of the modal, enter a TikZ diagram:

```latex
\begin{tikzpicture}[node distance=1.8cm]
  \node[draw, rectangle, rounded corners] (obs) {Observations};
  \node[draw, rectangle, rounded corners, right of=obs, xshift=1cm] (model) {Model};
  \node[draw, diamond, below of=model] (fit) {Fit?};
  \node[draw, rectangle, rounded corners, below of=fit] (out) {Best-fit params};

  \draw[->] (obs) -- (model) node[midway, above] {input};
  \draw[->] (model) -- (fit);
  \draw[->] (fit) -- node[right] {yes} (out);
  \draw[->] (fit.west) -- ++(-0.8,0) |- node[left, near start] {no} (model.west);
\end{tikzpicture}
```

3. Verify the TikZJax preview on the right and click **Apply**.

## 5. Creating a two-column layout

You can arrange two-column content manually or start from a built-in slide layout:

1. Open **Insert → Text Box** to add a left text box and resize it to occupy the left half of the slide.
2. Add a second **Text Box** (or image / chart / LaTeX block) on the right half.
3. Select multiple elements and use **Home → Arrange** (or **Format → Align**) to snap edges cleanly.

Alternatively, click **Insert Template** at the bottom of the left **Slide Panel** to pick from the **35 slide layouts** (such as **Two Columns** or **Comparison**), or manage linked masters via **Design → Layouts**.

## 6. Using code blocks with syntax highlighting

1. Open the **Insert** ribbon tab and click **Code block** (under **Content**).
2. In the **Code Block** modal, choose a language from the **24 supported languages** (e.g., **Python**, **R**, **C++**, **JavaScript**) and pick one of the **10 highlight themes**.
3. Type or paste your code and click **Apply**:

```python
import numpy as np
from scipy.optimize import minimize

def neg_log_likelihood(theta, x, y, sigma):
    model = theta[0] * x + theta[1]
    return 0.5 * np.sum(((y - model) / sigma) ** 2)

result = minimize(neg_log_likelihood, x0=[1, 0], args=(x_data, y_data, sigma_data))
```

4. The code renders with highlight.js syntax highlighting. In the right **Properties Panel**, you can also add **Walkthrough Steps** to highlight specific line ranges as you speak.

## 7. Exporting portable offline HTML for conference use

Before your talk, export the presentation as a portable offline HTML bundle:

1. Click **File → Export HTML**.
2. NavSlides embeds required local runtime assets and validates that all required resources are available (failing closed if any required local asset is missing).
3. Save the `.html` file to a USB drive or your laptop.
4. Open the file on the presentation machine and check it without a network connection. External embeds, TikZJax, or external media may still require network access; see [offline limits](/features/export#offline-html).

::: tip
Test the exported HTML before the conference on the actual machine you'll use to present, not just your development machine.
:::
