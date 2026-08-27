# Blkom Quality

Chrome MV3 extension (loads in Brave/Edge/Chromium) that forces **blkom's** video player to start at the **highest available quality** (720p/1080p) instead of defaulting to 360p/480p.

## How it works

Blkom's player is **Video.js** (`vjs-tech`) which renders a `<video>` tag with one `<source>` per quality:

```html
<video id="video_html5_api" src="...480p.mp4" ...>
  <source src="...360p.mp4" label="360p" res="360">
  <source src="...480p.mp4" label="480p" res="480">
  <source src="...720p.mp4" label="720p" res="720">
  <source src="...1080p.mp4" label="1080p" res="1080">
</video>
```

The page hardcodes `src="...480p.mp4"` on the `<video>`, and a `src` attribute **overrides** the `<source>` list — so the browser always starts at 480p.

`content.js` fixes this by, for every `<video>` with quality sources:

1. **Reorders** the `<source>` elements so the highest resolution comes first.
2. **Overrides** the `<video>`'s own `src` attribute with the highest-res URL (each `<source>` already carries its own signed token/query, reused verbatim).
3. Calls `load()` to pick up the new source.

It runs at `document_start` (before Video.js sets up) and re-applies on SPA navigation / DOM changes via a MutationObserver. Each video is fixed only once (WeakSet). The extension respects an on/off toggle in the popup.

## Install (Brave / Chrome / Edge)

1. Download / clone this repo, or keep the folder on disk.
2. Open `brave://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the repo folder.
5. Open any blkom episode — it should auto-play at 720p/1080p.

## Toggle

Click the extension icon → uncheck "Force highest quality" to disable without uninstalling.

## Notes / known limitation

- If a title only goes up to 480p, it will play 480p (the extension only picks the best *available*).
- If blkom ever switches a server to an **iframe embed** (cross-origin video host), the extension can't reach inside it — you'd need a different approach for those servers.
