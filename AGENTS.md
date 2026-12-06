# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project overview

**mdbare** — "Barely a markdown editor. Opens and saves Word files, though."

A free, private markdown editor that runs entirely in the browser, deployed as a static site at <https://danxiu.icu>. Its distinguishing feature is a Markdown ↔ Word round-trip: a `.docx` can be opened and edited as markdown, then exported back to `.docx`. Files are opened and saved locally via the File System Access API — nothing is uploaded and no account is needed. It is an installable PWA that works offline via a service worker.

## Architecture and tech stack

Single-page app with **no build step** — the repository root *is* the deployed site. There is no `package.json`, no bundler, no test runner, no linter.

- `index.html` — the entire application (~1112 lines): markup, an inline `<style>` block, and one inline `<script type="module">` containing all app logic.
- `sw.js` — service worker. Caches the app shell under `CACHE_NAME = 'markdown-editor-v6'`. Strategy: network-first for the app shell (`/`, `index.html`, `sw.js`), cache-first for everything else, same-origin GET requests only.
- `manifest.json` — PWA manifest (`display: standalone`, dark theme colors).
- `vendor/pretext/` — vendored copy of `@chenglou/pretext` v0.0.7 (MIT), a text measurement/layout library shipped as plain ES modules. `index.html` imports `prepare` and `layout` from `./vendor/pretext/layout.js` to auto-size the `<textarea>` (`autoGrowEditor()`).
- The UI's palette (coral `#cc785c` on cream/dark surfaces, Newsreader serif headings) follows the Claude design system.
- Root-level images (`favicon.ico`, `icon-*.png`, `icon.svg`, `image.png`, `image-192.png`, `og-image.png/.svg`) — icons and social cards, referenced with a `?v=4` cache-busting query.

External libraries are loaded as classic scripts from jsDelivr CDN at runtime and exposed as globals: `marked` (markdown → HTML), `mammoth` 1.8.0 (`.docx` → HTML), `docx` 8.5.0 (markdown/HTML → `.docx`). Fonts (Newsreader, Inter, JetBrains Mono) come from Google Fonts.

## Code organization within `index.html`

The single module script is organized into clearly commented sections:

- Theme handling — `data-theme` attribute on `<html>`, CSS custom properties under `:root` / `[data-theme="light"]`, persisted in `localStorage` (`editor-theme`).
- Pretext-backed auto-grow editor — `prepare()` once per text, `layout()` on resize.
- `render()` — `marked.lexer`/`marked.parser` into `#preview.innerHTML`.
- Unsaved-changes warning — a `dirty` flag + `beforeunload`.
- Synchronized scrolling — proportional (`scrollTop` fraction), with a `syncingTarget` guard released after a 100ms quiet window to prevent echo loops (a shorter release loses to frame-delayed echo events during touchpad momentum and causes scroll bounce).
- Split-pane divider — pointer-drag sets editor pane width (15%–85%).
- File open/save — File System Access API (`showOpenFilePicker`/`showSaveFilePicker`) with `<input type="file">` / `<a download>` fallbacks. `AbortError` from user-cancelled pickers is swallowed silently.
- OS file association — `file_handlers` in `manifest.json` lets the installed PWA appear in the OS "Open with" menu for `.md`/`.markdown`/`.txt`/`.docx`; the launched file arrives via `launchQueue.setConsumer()` (Chromium-only, guarded).
- Format conversion — `htmlToMarkdown()` (mammoth HTML → markdown), `convertMarkdownToDocx()` (markdown source), `convertHtmlToDocx()` (docx source; currently unused — saving a `.docx`-sourced file returns the original blob `originalDocxBlob`).
- Drag & drop — full-window drop zone overlay for `.md`/`.docx`.

State is held in module-level variables: `currentFileHandle`, `currentFilename`, `sourceMode` (`'md'`/`'docx'`), `originalDocxBlob`, `originalHtml`, `dirty`.

## Build, run, and test

There is **no build, no package install, and no test suite**.

- Run locally: serve the directory over HTTP (service workers and ES modules need it), e.g. `python3 -m http.server 8000`, then open `http://localhost:8000`.
- Verify changes manually in a browser: open/save `.md`, `.txt`, and `.docx` (round-trip), drag-and-drop, theme toggle, scroll sync, divider drag, and offline reload (DevTools → Application → Service Workers).

## Deployment

Pushing to `master` triggers `.github/workflows/deploy.yml`, which rsyncs the repo to `deploy@43.133.219.222:/var/www/danxiu.icu/` over SSH (key in the `DEPLOY_SSH_KEY` GitHub secret), excluding `.git` and `.github`. Every merged change goes straight to production — there is no staging or CI test gate.

## Conventions and gotchas

- **Everything lives in `index.html`.** Keep styles in the `<style>` block using the existing CSS custom properties, and logic in the single module script with its existing section-comment style (`// ---- Section name ----` followed by a short explanation of *why*, not what).
- **Bump the service worker cache when shipping changes.** `CACHE_NAME` in `sw.js` is versioned by hand (`markdown-editor-v6`); the app-shell files (`/`, `index.html`, `sw.js`) are network-first, but any change to cached static assets (icons, `vendor/pretext/*`, `manifest.json`) needs either a `CACHE_NAME` bump or a matching `?v=N` query bump so clients pick it up. If you add a new file that must work offline, add it to `APP_SHELL` in `sw.js`.
- **Do not edit `vendor/pretext/`** — it is an upstream third-party library (with `.d.ts` files for reference); update it only by replacing the whole vendored copy.
- **The File System Access API is Chromium-only.** Every usage is guarded (`if (showSaveFilePicker)` etc.) with a download/`input` fallback — preserve that pattern for new file features.
- **No framework, no TypeScript, no formatting config.** Match the existing plain-JS, 2-space-indent, single-quote style.
- Security: the app is deliberately privacy-preserving — never add analytics, network calls carrying file content, or any server-side processing of user documents.
