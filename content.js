(() => {
  const KEY = "blkom_quality:enabled";

  function enabled() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY], (r) => resolve(r[KEY] !== false));
      } catch (e) {
        resolve(true);
      }
    });
  }

  // Track players and their hls.js instances so we can force max level.
  const players = new Set();
  const hlsInstances = new Set();

  function forceMax(hls) {
    hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      const n = (data && data.levels && data.levels.length) || hls.levels.length;
      if (!n) return;
      hls.startLevel = n - 1; // start at the highest
      hls.currentLevel = n - 1; // and lock to it
      try {
        hls.autoLevelCapping = n - 1;
      } catch (_) {}
    });
  }

  // Strategy 1: catch the hls.js constructor when a new player instance is made.
  const origHls = window.Hls;
  if (origHls && typeof origHls === "function") {
    try {
      const Patched = function (...args) {
        const inst = new origHls(...args);
        hlsInstances.add(inst);
        forceMax(inst);
        return inst;
      };
      Patched.prototype = origHls.prototype;
      Patched.Events = origHls.Events;
      Object.keys(origHls).forEach((k) => {
        if (!(k in Patched)) Patched[k] = origHls[k];
      });
      Patched.isSupported = origHls.isSupported;
      window.Hls = Patched;
    } catch (_) {}
  }

  // Also monitor any player instances exposed globally (PlayerJS exposes window.player or via element).
  function scanPlayers() {
    document.querySelectorAll("video").forEach((v) => {
      if (players.has(v)) return;
      players.add(v);
      // If a video is already getting a source, add a one-shot manifest listener.
      const anyHls = (window.Hls && window.Hls.isSupported()) ? window : null;
      if (anyHls) {
        // A late/global hls instance reference.
      }
    });
  }

  // Strategy 2: periodically click the highest-quality item in any quality menu.
  let lastClicked = 0;
  function clickBestQuality() {
    const now = Date.now();
    if (now - lastClicked < 1500) return;
    const menus = [
      ...document.querySelectorAll(
        "[class*='quality'] li, [class*='quality'] button, .quality-menu-item"
      ),
    ];
    // Pick the candidate whose text has the highest resolution number.
    let best = null;
    let bestP = -1;
    for (const el of menus) {
      const m = (el.textContent || "").match(/(\d{3,4})\s*p/i);
      if (!m) continue;
      const p = parseInt(m[1], 10);
      if (p > bestP) {
        bestP = p;
        best = el;
      }
    }
    if (best) {
      try {
        best.click();
        lastClicked = now;
      } catch (_) {}
    }
  }

  // Strategy 3: some players persist quality via localStorage; bump 360p to 720p if present.
  function bumpStoredQuality() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const v = localStorage.getItem(k);
        if (v && /360/i.test(v + "") && /(qual|res)/i.test(k)) {
          localStorage.setItem(k, v.replace(/360/gi, "720"));
        }
      }
    } catch (_) {}
  }

  async function run() {
    if (!(await enabled())) return;
    scanPlayers();
    bumpStoredQuality();
    clickBestQuality();
  }

  const iv = setInterval(async () => {
    if (!(await enabled())) return;
    run();
  }, 1200);

  // Re-run quickly on SPA navigations / URL changes.
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      run();
    }
  }).observe(document.documentElement, { subtree: true, childList: true });

  window.addEventListener("blkom-quality:disabled", () => clearInterval(iv), { once: true });
})();
