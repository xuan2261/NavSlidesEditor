# Charts

NavSlides Editor includes a built-in chart editor powered by [Chart.js](https://www.chartjs.org/), letting you create data visualizations directly on your slides without any external tools.

## Inserting a chart

1. Use the **Insert** ribbon tab and choose **Chart** (or right-click the canvas and choose **Insert → Chart**).
2. A bar chart with sample data is placed on the slide.
3. With the chart selected, pick one of the **6 chart types** from the contextual **Chart Design** (`Format`) ribbon tab or the **Properties Panel**:
   - **Bar** — vertical bar chart (supports **Stacked** mode)
   - **Line** — line chart with optional **Fill area under line**
   - **Pie** — proportional pie chart
   - **Doughnut** — pie chart with a hollow center
   - **Radar** — multi-axis radar chart
   - **PolarArea** — radial polar area chart

## Editing chart data

Select the chart and use the **Properties Panel** on the right:

- **Labels (comma-separated)**: enter category labels separated by commas (for example, `Q1, Q2, Q3, Q4`).
- Each series section exposes:
  - **Series Label** — display name for the series
  - **Values (comma-separated)** — numeric values separated by commas (non-numeric tokens fall back to `0`)
  - **Color** — series color picker
  - **Remove** — remove the series (when more than one series exists)
- Click **Add Series** at the bottom of the chart section to append another dataset.

::: info Imported PowerPoint charts
Imported PPTX charts depend on package qualification: preserved source charts display a read-only notice, while projection-bound charts allow editing numeric series values in place or via native chart controls.
:::

## Chart styling

With a chart selected, the **Properties Panel** exposes styling controls:

| Option               | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| Chart Type           | Switch between `Bar`, `Line`, `Pie`, `Doughnut`, `Radar`, and `PolarArea` |
| Fill area under line | Checkbox shown when Chart Type is `Line`                                  |
| Stacked              | Stack multi-series values                                                 |
| Legend position      | `right`, `left`, `top`, `bottom`, or `topRight`                           |
| Category axis title  | Custom label for the category axis                                        |
| Value axis title     | Custom label for the value axis                                           |
| Color                | Per-series color picker                                                   |

## Resizing and positioning

Resize and move the chart element like any other element — drag to reposition, drag corners to scale.

::: tip
For publication-quality charts, consider exporting your data visualization from a dedicated tool (matplotlib, R ggplot2) and inserting it as an image. The built-in chart editor is best for quick, editable in-slide charts.
:::

## Example Properties Panel values

To plot two quarterly series across four quarters in the Properties Panel:

- **Labels (comma-separated)**: `Q1, Q2, Q3, Q4`
- **Series 1 — Values (comma-separated)**: `42, 58, 63, 71`
- **Series 2 — Values (comma-separated)**: `35, 47, 52, 60`
