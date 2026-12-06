# Charts & Tables

## Charts

Insert data visualizations directly on your slides and edit them live in the **Properties Panel**.

1. Open the **Insert** ribbon tab and click **Chart** (under **Content**).
2. A chart element appears on the slide. Select it to configure everything in the right **Properties Panel**:
   - **Chart Type** (also available in the contextual **Chart Design** ribbon tab): choose from **6 chart types** — **Bar**, **Line**, **Pie**, **Doughnut**, **Radar**, or **Polar Area**.
   - **Styling & layout**: toggle **Fill area under line** (for Line charts) or **Stacked**, choose **Legend** position (`right`, `left`, `top`, `bottom`, `topRight`), and set **Category axis title** / **Value axis title**.
   - **Labels (comma-separated)**: edit the category labels.
   - **Series**: for each dataset, edit **Series Label**, **Values (comma-separated)**, and **Color**, or click **Add Series** / **Remove** to manage multiple series.

Charts are rendered with Chart.js and update live on the slide as you type.

![A bar chart element on a slide with the Design ribbon open](/img/editor-chart-element.png)

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/chart-bar.html" style="width:100%;height:260px;border:none"></iframe>
</div>

## Tables

1. Open the **Insert** ribbon tab and click **Table** (under **Content**), then select dimensions (up to `6×8`) in the size picker.
2. Double-click the table on the canvas to edit cells directly, or edit cell text under **Edit Cells** in the right **Properties Panel**.
3. In the right **Properties Panel** (and **R** / **C** inputs in the contextual **Table Design** ribbon tab), configure:
   - **+Row / -Row / +Col / -Col** — add or remove rows and columns
   - **Header row** — toggle header row styling
   - **Colors & borders** — **Header BG**, **Header Text**, **Text Color**, **Border** color, and **Border Style** (`solid`, `dashed`, `dotted`, `double`)
   - **Font Size** (`8–32`) and per-cell **Cell BG**, **Cell Text**, **Cell Bold**, **Cell Align**, **Cell VAlign**, merge controls, and cell padding/insets

### Example output

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/table.html" style="width:100%;height:180px;border:none"></iframe>
</div>
