# HTML Embeds

Embed custom interactive content directly on your slides — D3 visualizations, Mermaid diagrams, STEM simulations, Anime.js animations, Three.js 3D scenes, Parametric Math Grids, or arbitrary HTML/JS sketches.

## HTML / D3 embed

1. Open the **Insert** ribbon tab and click **Add HTML embed** (globe icon, under **Embed**).
2. The **HTML / D3 Embed** modal (`HtmlEditorModal`) opens with a starter D3 scatter plot using `window.innerWidth` and `window.innerHeight`.
3. Write any valid HTML/CSS/JavaScript and declare any external resources under **Resource and portable capabilities** (see below).
4. Click **Apply** to save. The element renders inside an isolated sandboxed iframe on the slide.

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/d3-scatter.html" style="width:100%;height:220px;border:none"></iframe>
</div>

## Sandbox & `htmlDependencies` network policy

In `HtmlEditorModal`, embedded scripts run inside a sandboxed iframe where parent DOM, parent storage, and desktop APIs are unavailable. Network access is governed by explicit `htmlDependencies` metadata:

- **Allow declared hosted network origins** (`network`) — network APIs are blocked unless their resource origins and capabilities are declared.
- **I declare this embed can run offline with only the listed resources** (`offlineCapable`) — declare whether the embed works offline with only its listed assets.
- **Static resources (JSON)** & **Dynamic resources (JSON)** — list every static and finite dynamic resource with a `url` and `kind` (`script`, `style`, `image`, `media`, `font`, `frame`, `connect`). Undeclared fetches, workers, and sockets cannot be certified portable.

::: warning Export & offline behavior
**File → Export HTML** validates portable resources and fails closed without downloading if an embed cannot pass portable validation. Upload missing assets or use hosted **Share** links for online-only embeds; see [Export & Sharing](/features/export#offline-html).
:::

**Using external libraries (such as p5.js):** There is no dedicated p5.js toolbar button, but you can load p5.js or any other browser library inside a standard HTML embed by including its `<script>` tag and declaring its URL in **Static resources (JSON)** with **Allow declared hosted network origins** checked.

## Mermaid diagrams & STEM simulations

Under **Insert → Embed**, you also have dedicated authoring tools that run through the isolated HTML embed pipeline:

- **Add Mermaid diagram** — opens the **Mermaid Diagram** source editor (`HtmlEditorModal` in Mermaid mode, up to `12,000` characters) rendered with the local `/vendor/mermaid/mermaid.min.js` runtime.
- **Add STEM simulation** — opens the **STEM Simulation** modal to embed online-only interactive simulations from **PhET**, **GeoGebra**, **Desmos**, or **CircuitJS/Falstad** by URL or ID.

## Advanced interactive & 3D tools

Under **Insert → Advanced**, choose from ready-to-customize generators that insert HTML embeds (each also includes a **Custom Code** mode):

- **Kinetic Text** — 10 animated text templates + Custom Code
- **Math Grid** — parametric `X(u,v)` / `Y(u,v)` surface and curve plotter exported as SVG HTML
- **Anime.js** — preset Anime.js geometric/particle animations + Custom Code
- **Three.js** — WebGL 3D scene templates with a live preview pane + Custom Code

## Tips

- Size canvases responsively using `window.innerWidth` and `window.innerHeight` (or `100%` CSS / SVG `viewBox`).
- Double-click an HTML embed (or click **Edit HTML / D3 Code** in the right **Properties Panel**) to reopen `HtmlEditorModal`.
- Press `Shift+F5` (**Present → From current slide**) to test your embed directly on the active slide in present mode.
- Embeds support mouse interaction in present mode — hover effects, click handlers, and scroll all work inside the iframe.
