# Blkom Quality

Chrome MV3 extension (loads in Brave/Edge/Chromium) that forces **blkom's** video player to start at the **highest available quality** (720p/1080p) instead of defaulting to 360p/480p.

## How it works

Blkom's player is **Video.js** (`vjs-tech`). It builds the `<video>` and its quality selector **dynamically after page load**, using the `videojs-quality-selector` plugin — a menu listing `360p / 480p / 720p / 1080p`.

`content.js` runs on a tight MutationObserver + interval and:

1. **Clicks the highest-quality item in the Video.js quality menu** (`li.vjs-menu-item` whose text is e.g. `1080p`). It **opens the dropdown first** (clicking a hidden item does nothing in Video.js), then clicks the highest item. It only acts when the highest item isn't already active (`aria-checked="true"` / `.vjs-selected`), so it switches up to max and then stops.
2. **Backup** for servers with no quality menu: reorders `<source>` elements highest-first and points the `<video src>` at the highest-res URL.

Each video is switched only until the max quality becomes active, so it doesn't fight your manual choice or loop.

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
