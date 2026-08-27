# Blkom Quality

Chrome MV3 extension (loads in Brave/Edge/Chromium) that forces **blkom's** video player to start at the **highest available quality** (720p/1080p) instead of defaulting to 360p/480p.

## How it works

Blkom's player is **Video.js** using the **`videojs-resolution-switcher`** plugin (confirmed live). It builds the `<video>` and its resolution menu dynamically after page load inside a **`bkvideo.online` iframe embed**, so the extension targets both `blkom.com` and `bkvideo.online` frames.

`content.js` switches to the highest quality the **officially supported way** — by calling the plugin's **player API**:

1. The content script asks the **background service worker** to run `main.js` in the page's **MAIN world** via `chrome.scripting.executeScript({ world: 'MAIN' })`. This is required because (a) content scripts run in an isolated world and can't see the page's `window.videojs`, and (b) blkom's Content Security Policy blocks inline `<script>` injection (so a plain tag wouldn't work). An external script file via `executeScript` is **not** blocked by CSP.
2. `main.js` finds the Video.js player and calls `player.currentResolution("<highest label>")`, reading available resolutions via `player.getGroupedSrc()`. It re-asserts on a short interval so it catches the player whenever it (re)initializes.
3. **Fallbacks** for players that don't expose the plugin API: click the highest `li.vjs-menu-item`, and reorder `<source>` + point `<video src>` at the highest-res URL.

It stops as soon as the highest resolution is already active, so it never fights your manual choice or loops.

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
