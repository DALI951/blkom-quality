# Blkom Quality

Chrome MV3 extension (loads in Brave/Edge/Chromium) that forces **blkom's** video player to start at the **highest available quality** (720p/1080p) instead of defaulting to 360p.

## How it works

The content script (`content.js`) uses three fallback strategies inside the blkom page:

1. **hls.js hook** — patches `window.Hls` so every player instance jumps to the highest level on `MANIFEST_PARSED`.
2. **Menu click** — every ~1.2s it finds the highest-quality entry in any resolved quality menu and clicks it.
3. **localStorage bump** — rewrites any stored `360p` quality preference to `720p`.

The script re-applies on SPA navigation / URL changes and respects an on/off toggle in the popup.

## Install (Brave / Chrome / Edge)

1. Download / clone this repo, or keep the folder on disk.
2. Open `brave://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the repo folder.
5. Open any blkom episode — it should auto-play at 720p/1080p.

## Test

- Open 2–3 episodes across different "servers".
- Check the player gear/quality menu shows the highest option as the active/starting one.
- If a title only has 360p, it will stay 360p (the extension only picks the best *available*).

## Toggle

Click the extension icon → uncheck "Force highest quality" to disable without uninstalling.

## Notes / known limitation

Blkom's page is behind Cloudflare, so the exact hook was confirmed against the standard **PlayerJS + hls.js** stack. If a server uses a player that doesn't expose hls.js or a mappable quality menu, strategy 2/3 may not catch it — open an issue with the specific episode/server if that happens.
