# Video & Audio

This tutorial covers adding video and audio elements, configuring playback and trim controls, and attaching accessibility tracks.

## Inserting video and audio

Open the **Insert** ribbon tab and locate the **Media** section:

- **Video from URL:** Click **Add video from URL** (video icon) and paste an HTTP(S), project-relative, upload, or video data URL.
- **Upload Video or Audio:** Click **Audio / Upload** (music icon) and select an audio or video file (`audio/*` or `video/*`) from your computer. It uploads to the server and inserts a Video or Audio element on the slide.
- **Reuse existing media:** Click **Open media library** or **Open file browser** to insert previously uploaded files.

You can also update the **Source URL** anytime in the right **Properties Panel** or the contextual **Media** ribbon tab.

## Video properties

Select a video element to configure video-specific options in the right **Properties Panel**:

- **Source URL** — media path or URL
- **Poster Image URL** — thumbnail image shown before playback starts
- **Object Fit** — `contain`, `cover`, `fill`, or `none`

## Playback & trim controls

Both video and audio elements support the following controls in the right **Properties Panel**:

- **Start Time** / **End Time** — trim playback range in seconds (set **End Time** to `0` for no end limit)
- **Playback Speed** — adjust rate from `0.25x` to `4x` (in `0.25` steps)
- **Volume** — set default volume from `0` to `1` (in `0.05` steps)
- **Show controls** — show or hide native playback controls
- **Autoplay** — start playback automatically when the slide becomes active
- **Loop** — repeat playback when finished
- **Muted** — start with audio muted

::: tip
For autoplay to work in most browsers, you also need to enable **Muted**. Browsers block unmuted autoplay to prevent unwanted audio.
:::

## Accessibility

Under **Accessibility** in the right **Properties Panel**, both video and audio elements support:

- **Transcript** — text transcript associated with the media element
- **Audio description** — descriptive text for visual content
- **Caption tracks** — click **Add track** to attach WebVTT caption/subtitle files with **Track URL**, **Language**, **Label**, **kind** (`captions`, `subtitles`, `descriptions`, `chapters`, `metadata`), and **Default track** toggles, plus **Up** / **Down** / **Remove** controls.
