# Animations & Fragments

NavSlides Editor uses **Reveal.js Fragments** to reveal or emphasize elements step-by-step within a slide.

## Fragment animations

Configure fragment animations from either the **Animations** ribbon tab or the right **Properties Panel**:

**From the Animations ribbon tab:**

1. Select an element on the slide.
2. Open the **Animations** tab in the ribbon and toggle **Animation** to **On**.
3. Pick an animation preset from the dropdown and set **Order → Step** (`1–20`). If two elements on the same slide share a step, a **Duplicate order** badge warns you.
4. Click **Preview** to test the slide's animation sequence.

**From the Properties Panel:**

1. Select an element.
2. In the right **Properties Panel**, check **Fragment (animate in)**.
3. Set **Order** (`1–20`) and choose an **Animation** preset.

### Supported fragment animation types (13)

| Animation         | Description                    |
| ----------------- | ------------------------------ |
| `Fade In`         | Simple opacity fade in         |
| `Fade Out`        | Fade out when stepped          |
| `Fade Up`         | Fade in while sliding up       |
| `Fade Down`       | Fade in while sliding down     |
| `Fade Left`       | Fade in while sliding left     |
| `Fade Right`      | Fade in while sliding right    |
| `Strike`          | Strike-through emphasis        |
| `Grow`            | Scale up                       |
| `Shrink`          | Scale down                     |
| `Zoom In`         | Scale in from smaller          |
| `Highlight Red`   | Highlight text/border in red   |
| `Highlight Green` | Highlight text/border in green |
| `Highlight Blue`  | Highlight text/border in blue  |

## Animation Timeline

For visual step-by-step ordering across all elements on a slide:

1. Open the **View** ribbon tab and click **Timeline** (under **Tools**), or open the Command Palette (`Ctrl+K`) and run **Animation Timeline**.
2. The **Animation Timeline** drawer opens at the bottom of the editor, showing an **Initial** column (elements without fragments) followed by **Step 1**, **Step 2**, etc., plus a **Drop here for new step** zone.
3. Drag elements from **Initial** onto a step column (or the new-step drop zone) to animate them, or drag animated cards between step columns to reorder their sequence.
4. Change any element's fragment preset directly via its inline dropdown on the timeline card, and click **Preview** to play the sequence.

## Presenting fragments

In present mode, each click or `Right` / `Space` press advances to the next fragment **Step** before moving to the next slide.

::: tip
Give multiple elements the same **Step** number (`Order`) when you want them to appear or highlight together on a single click.
:::
