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

  // Track hls.js instances so we can force max level.
  const hlsInstances = new Set();

  function forceMax(hls) {
    hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      lockHighest(hls, data);
    });
  }

  function lockHighest(hls, data) {
    const n =
      (data && data.levels && data.levels.length) ||
      (hls.levels && hls.levels.length) ||
      0;
    if (!n) return;
    const max = n - 1;
    // If the user already chose a lower level, don't fight them.
    if (hls.currentLevel !== -1 && hls.currentLevel < max) return;
    hls.startLevel = max; // start at the highest
    hls.currentLevel = max; // and lock to it
    try {
      hls.autoLevelCapping = max;
    } catch (_) {}
  }

  // Re-apply to instances that already parsed their manifest (post-SPA nav).
  function forceMaxLock(hls) {
    try {
      lockHighest(hls, null);
    } catch (_) {}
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

  async function run(opts) {
    if (!(await enabled())) return;
    const { urlChanged } = opts || {};
    bumpStoredQuality();
    // Force max only on initial load / SPA navigation so we don't fight the
    // user's manual quality choice every second; the menu clicker still runs
    // on DOM changes so a late-rendered quality menu still gets maxed.
    if (urlChanged) {
      hlsInstances.forEach(forceMaxLock);
      clickBestQuality();
    } else {
      clickBestQuality();
    }
  }

  const iv = setInterval(() => run(), 1200);

  // Re-run on SPA navigations AND whenever the DOM changes, so each strategy
  // keeps chasing newly-injected players / quality menus. The per-strategy
  // throttles prevent busy-looping.
  let lastUrl = location.href;
  new MutationObserver(() => {
    const urlChanged = location.href !== lastUrl;
    if (urlChanged) lastUrl = location.href;
    run({ urlChanged });
  }).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
  });

  run({ urlChanged: true });
  window.addEventListener("blkom-quality:disabled", () => clearInterval(iv), { once: true });
})();
