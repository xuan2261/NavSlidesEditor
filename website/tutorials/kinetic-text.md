# Kinetic Text

The Kinetic Text tool lets you insert animated text effects from a built-in template gallery or write custom HTML/CSS animations.

## Opening the gallery

Open the **Insert** ribbon tab and click **Kinetic Text** under **Advanced**. A modal opens with **10 named animation templates** plus a **Custom Code** option.

## Workflow

1. **Pick a template** from the left list (or choose **Custom Code**).
2. **Type your text** in the **Text** field.
3. **Adjust parameters**: **Font Size** (`12–120`), **Duration (s)** (`0.5–10`), **Text Color**, and **Background** (or paste custom HTML/CSS when using **Custom Code**).
4. Click **Insert** to place it on the current slide as an HTML embed element.

After inserting, you can resize and reposition the element like any other. To edit the generated markup later, double-click the element (or click **Edit HTML / D3 Code** in the Properties Panel) to open `HtmlEditorModal`.

::: tip Font & offline note
Generated templates import Google Fonts (`Barlow` and `Inter`) via `@import`, falling back to system sans-serif fonts when offline. If you need strictly offline-certified HTML without external font imports, customize the markup via **Custom Code** or remove the external `@import` in the HTML editor.
:::

## Templates

### Typewriter

Characters appear one at a time with a blinking cursor, like text being typed.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-typewriter.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Word Reveal

Words fade and slide up one at a time with staggered timing.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-word-reveal.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Revolve

Text flips via a continuous 3D Y-axis rotation.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-revolve.html" style="width:100%;height:120px;border:none"></iframe>
</div>

### Wave

Letters bob up and down in a staggered sine wave pattern.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-wave.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Split-Flap

Letters flip down like an airport departure board — each character rotates from the top.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-splitflap.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Fade Cascade

Letters fade in one by one, creating a progressive reveal.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-fade.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Circular

Text arranged along a circle, continuously rotating.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-circular.html" style="width:100%;height:220px;border:none"></iframe>
</div>

### Glitch

Digital glitch with cyan and magenta color channel separation.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-glitch.html" style="width:100%;height:110px;border:none"></iframe>
</div>

### Bounce

Letters drop from above with spring-like overshoot.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-bounce.html" style="width:100%;height:110px;border:none"></iframe>
</div>

### Stagger Center

Letters scale outward from the center with staggered delays.

<div style="border: 1px solid #333; border-radius: 8px; overflow: hidden; margin: 16px 0;">
  <iframe src="/NavSlidesEditor/demos/kinetic-stagger.html" style="width:100%;height:100px;border:none"></iframe>
</div>

### Custom Code

The 11th option in the template list lets you write or paste arbitrary `<!DOCTYPE html>...` kinetic text markup directly inside the modal and insert it as an HTML embed.

## Tips

- After inserting, resize the element to fit your slide layout.
- To edit the animation after inserting, double-click the element to open the HTML editor.
- Animations replay each time the slide becomes active in present mode.
