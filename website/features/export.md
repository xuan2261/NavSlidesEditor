# Export & Sharing

NavSlides Editor supports multiple export formats so you can share your presentation in any context — live on the web, offline at a conference, or embedded in a document.

## HTML export (standard `/vendor/` runtime)

Standard HTML export creates a `.html` file that references the manifest-owned local `/vendor/` runtime, not a CDN. It is served by `GET /api/presentations/:id/export` and is not a fully self-contained offline file.

- Fetch `GET /api/presentations/:id/export` directly from the running server to download standard `/vendor/` HTML.
- Open the file with the local `/vendor/` runtime and `/uploads/` media reachable.

::: tip
Keep the referenced local runtime and media reachable when opening standard HTML. See [Export Fidelity and Known Limitations](https://github.com/xuan2261/NavSlidesEditor/blob/main/docs/export-fidelity-and-limits.md#revealjs-runtime-contract) for the runtime owner and asset requirements.
:::

## Offline HTML (**File → Export → Export HTML**) {#offline-html}

In the editor, **File → Export → Export HTML** generates portable offline HTML by inlining the required published local `/vendor/` runtime assets and failing closed if a required asset is missing. This does not make arbitrary external iframes, scripts, media, or services available offline.

- Open your presentation in the editor.
- Click **File → Export → Export HTML**.
- The export process embeds the required local runtime assets into a standalone `.html` file.
- Save the resulting file for offline delivery; check any external content separately.

::: tip
Use **Export HTML** for unreliable Wi-Fi, but test the exported deck on the presentation machine. External embeds, AI providers, and cloud sync still require their respective resources or network services.
:::

## PDF (**File → Export → Export PDF**)

Export a **print-ready PDF** using the browser's print dialog with reveal.js print styles applied.

- Click **File → Export → Export PDF**.
- The editor opens a print-optimized view in a new tab with all fragments expanded.
- Optionally check **File → Export → Include answers in PDF / reconstructed PPTX** beforehand to reveal answer keys and Duel Quiz explanations in teacher exports (never distribute teacher-reveal exports to learners).
- Use **Ctrl+P** (or Cmd+P) and choose "Save as PDF" in the print dialog.
- Set margins to "None" for best results.

::: warning
PDF export relies on the browser's print engine. Complex layouts, custom fonts, or TikZ diagrams may render slightly differently than on-screen. Check the print preview before finalizing.
:::

## PPTX (**File → Export → Export PPTX**)

Click **File → Export → Export PPTX** (or use the imported-deck fidelity choices in the File menu) and see [PPTX Import & Export](/features/pptx-import-export) to choose between **Download Original**, **Export Validated Edited Revision**, and **Generate Reconstructed PPTX**. When **Include answers in PDF / reconstructed PPTX** is checked, reconstructed PPTX exports also include teacher answer slides. These modes have different recovery, validation, and editability limits; a generated file is not evidence of qualified Microsoft Office or Google Slides editing fidelity.

## Project archive (**File → Export → Export Project**)

Click **File → Export → Export Project** to download a portable `.navslides` archive containing your presentation, local media, and (for package-backed PPTX imports) validated package state. Re-import `.navslides` or `.json` decks via **File → File → Open Project** or the Home sidebar's **Import Project** action.

## Shareable links

Generate a **view-only URL** that others can open in their browser. Share links do not grant collaborative editing access.

- Click **Share → Share Link**.
- Optionally name the link and set a password or expiration.
- Copy and share the URL.

::: tip
Shareable links require your NavSlides Editor instance to be accessible from the internet (or your local network). If running locally behind a firewall, share the exported HTML file instead.
:::

## GitHub publish (**File → Publish → Save to GitHub**)

Commit your presentations directly to a **GitHub repository** from the editor.

### Setting up GitHub

1. Open any presentation and click **File → Publish → Save to GitHub**.
2. Enter your **Repository Owner** (your username or org) and **Repository Name**.
3. Create a fine-grained [Personal Access Token](https://github.com/settings/tokens?type=beta) with **Contents: Read and write** permission on the target repository and paste it into **Personal Access Token**.
4. Click **Save Settings**.

This configuration (`owner`, `repo`, and `token`) is saved once in `server/data/` and reused across all your presentations.

### Pushing a presentation

1. Open **File → Publish → Save to GitHub**, enter an optional commit message, and click **Push to GitHub**.
2. NavSlides Editor commits `${folderName}/presentation.html`, `${folderName}/presentation.json`, and an updated root `README.md` with `htmlpreview.github.io` preview links for each pushed presentation folder.
3. No separate `assets/` folder is uploaded during GitHub push.

### Hosting on GitHub Pages

You can still enable GitHub Pages on your repository (**Settings → Pages**, selecting your default branch and `/ (root)`) to serve each committed `${folderName}/presentation.html` directly at `https://<owner>.github.io/<repo>/<folder>/presentation.html`, or open the `htmlpreview.github.io` links generated in `README.md`.

## Version History (**File → History → Version History**)

NavSlides Editor maintains a local snapshot history for each presentation (`server/data/history/<id>/`, up to 50 snapshots per presentation):

- Click **File → History → Version History** to open the Version History modal.
- Enter an optional snapshot name and click **Save** to capture a manual snapshot.
- Browse saved snapshots (with timestamps and slide counts), click **Restore** to roll back (which automatically saves a `"Before restore ..."` safety snapshot of the current deck first), or click the delete icon to remove a snapshot.
