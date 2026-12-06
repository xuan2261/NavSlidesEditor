# Shapes & Drawing

This tutorial covers the 15 built-in vector shapes, line/connector controls, Technical Symbol Packs, vector drawings, and the Parametric Math Grid.

## Inserting shapes

Open the **Insert** ribbon tab and use the **Shapes** section:

1. Click the **Shapes** gallery button to choose from **15 shapes** across four groups:
   - **Geometric:** **Rectangle**, **Rounded Rectangle**, **Circle**, **Triangle**, **Diamond**, **Hexagon**, **Pentagon**
   - **Directional:** **Arrow Right**, **Line**
   - **Organic:** **Cloud**, **Star**, **Bracket**
   - **3D:** **Cylinder**, **Parallelogram**, **Trapezoid**
2. Or click the dedicated **Line**, **Arrow**, **Callout**, and **Icon** buttons right next to **Shapes**.
3. The element appears on the slide. Drag to reposition, drag corner handles to resize, or drag the top handle to rotate.

![A shape element selected on a slide](/img/editor-shape-element.png)

## Shape & line properties

Select a shape or line to configure it in the right **Properties Panel** (or use quick Fill/Stroke controls in the contextual **Shape Format** ribbon tab):

- **Shape kind** — switch between shape types anytime
- **Fill** — fill color picker (defaults to theme accent)
- **Stroke Color** & **Stroke Width** — border color and width (`0–20` px for shapes; `1–20` px for lines)
- **Line options** (for Line / Arrow elements) — **Line Style** (`Solid`, `Dashed`, `Long Dashed`, `Dotted`), **Start Marker** & **End Marker** (`None`, `Arrow`, `Circle`, `Square`, `Diamond`), and **Connector attachments** to anchor endpoints to other elements
- **Opacity** — `0%` (transparent) to `100%` (opaque)
- **Corner Radius** — `0–100` px for **Rectangle** and **Rounded Rectangle**
- **Label Text** — add text inside a shape with **Text Size** and **Text Color**

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/shapes.html" style="width:100%;height:140px;border:none"></iframe>
</div>

## Technical Symbol Packs

Click **Technical symbols** (package icon) in **Insert → Shapes** to insert editable SVG, shape, or icon elements from four built-in packs:

- **UML:** Class, Decision
- **Network:** Router, Wi-Fi
- **Circuit:** Resistor, Battery
- **Cloud:** Cloud, Database

## Vector drawings & SVG imports

- **Drawings:** Open **Insert → Embed** and click **Add drawing** (pencil icon) to insert a vector drawing element. In the right **Properties Panel**, enter or edit **Drawing path data** (a JSON array of SVG path strings such as `[{"d":"M0 0 L100 100"}]`) along with **Stroke Color** and **Width** (`1–20`).
- **SVG files:** Click **Insert → Embed → Add SVG** to upload an `.svg` file from your computer, then adjust **Fill Override**, **Stroke Override**, or raw **SVG Markup** in the Properties Panel.

## Parametric Math Grid

Open **Insert → Advanced** and click **Math Grid** to launch the parametric surface and curve plotter:

1. Pick a built-in preset or enter custom `X(u,v)` and `Y(u,v)` expressions.
2. Configure `u min` / `u max`, `v min` / `v max`, **u divisions**, **v divisions**, **Line width**, **Opacity**, **Color**, **Background**, and **u-lines** / **v-lines** visibility.
3. Inspect the live SVG preview on the right and click **Insert** to place the grid onto your slide.
