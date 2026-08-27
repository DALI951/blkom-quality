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

  // blkom's player = Video.js with the `videojs-resolution-switcher` plugin
  // (confirmed live: videojs-resolution-switcher.js, li.vjs-menu-item NNNp).
  // The reliable switch is the plugin's OWN API, not clicking menu <li>s:
  //   player.currentResolution(label)   // setter
  //   player.getGroupedSrc()            // -> [{ label, res?, sources }]
  //
  // Two obstacles:
  //  - Content scripts run in an ISOLATED world -> can't see window.videojs.
  //  - blkom's CSP blocks inline <script> injection (confirmed live, so the
  //    tag-based main-world approach failed with "violates CSP").
  // The fix: the background service worker executes main.js in the MAIN world
  // via chrome.scripting.executeScript({world:'MAIN'}) — an external file that
  // CSP does not block. main.js owns the player-API logic + its own poll loop.
  // The DOM click + <source> reorder below remain as fallbacks.

  function injectMainWorld() {
    try {
      chrome.runtime.sendMessage({ type: "force-highest" }, (resp) => {
        if (chrome.runtime.lastError) {
          log("main-world injection failed: " + chrome.runtime.lastError.message);
        } else if (resp && resp.ok === false) {
          log("main-world injection error: " + (resp.err || "unknown"));
        }
      });
    } catch (e) {
      log("injectMainWorld error: " + (e && e.message));
    }
  }

  function log(msg) {
    try {
      console.log("[blkom-quality]", msg);
    } catch (_) {}
  }

  // ---- Fallback 1: click the highest li.vjs-menu-item ----
  // Guard against infinite re-selection: only click when a HIGHER resolution
  // than the last one we forced appears, or when the media source changes.
  let lastForcedRes = 0;
  let lastSrcSeen = "";
  function isActive(li) {
    return Boolean(
      li &&
        (li.classList.contains("vjs-selected") ||
          li.getAttribute("aria-checked") === "true")
    );
  }
  function openMenuFor(li) {
    const menu = li.closest(".vjs-menu");
    const ctrl = menu ? menu.closest(".vjs-menu-button") : null;
    for (const btn of [ctrl, document.querySelector(".vjs-quality-selector")]) {
      if (btn && !btn.classList.contains("vjs-open")) {
        try {
          btn.click();
        } catch (_) {}
      }
    }
  }
  function clickBestQualityMenu() {
    const items = Array.from(document.querySelectorAll("li.vjs-menu-item"));
    let bestP = -1,
      bestLi = null;
    for (const li of items) {
      const txt = (li.textContent || "").trim().split("\n")[0].trim();
      const m = txt.match(/^(\d{3,4})\s*p$/i);
      if (!m) continue;
      const p = parseInt(m[1], 10);
      if (p > bestP) {
        bestP = p;
        bestLi = li;
      }
    }
    if (!bestLi) return;

    // If the media's actual source changed (new episode/source), allow re-force.
    const vid = document.querySelector("video");
    const src = (vid && (vid.currentSrc || vid.src)) || "";
    if (src !== lastSrcSeen) {
      lastSrcSeen = src;
      lastForcedRes = 0;
    }

    // Already on the highest quality -> done.
    if (isActive(bestLi)) return;

    // Do NOT re-click a resolution we already forced (kills the infinite loop).
    if (bestP <= lastForcedRes) return;

    openMenuFor(bestLi);
    let target =
      Array.from(document.querySelectorAll("li.vjs-menu-item")).find((li) => {
        const m = (li.textContent || "").trim().match(/^(\d{3,4})\s*p$/i);
        return m && parseInt(m[1], 10) === bestP;
      }) || bestLi;
    try {
      target.click();
      lastForcedRes = bestP;
    } catch (_) {}
  }

  // ---- Fallback 2: reorder <source> + override <video> src ----
  const fixedSrc = new WeakSet();
  function resOf(el) {
    const raw = el.getAttribute && el.getAttribute("res");
    if (raw) return parseInt(raw, 10) || 0;
    const mm =
      ((el.getAttribute && el.getAttribute("label")) || el.label || "") +
      " " +
      (el.src || "");
    const q = mm.match(/(\d{3,4})\s*p/i);
    return q ? parseInt(q[1], 10) || 0 : 0;
  }
  function fixVideoSources(v) {
    if (fixedSrc.has(v) || v.tagName !== "VIDEO") return;
    const sources = Array.from(v.querySelectorAll("source")).filter(
      (s) => resOf(s) > 0
    );
    if (sources.length < 2) return;
    if (document.querySelector("li.vjs-menu-item, .vjs-quality-selector")) {
      // A VJS menu exists; the API/click path will handle it. Don't fight.
      return;
    }
    sources.sort((a, b) => resOf(b) - resOf(a));
    const best = sources[0];
    let changed = false;
    if (v.querySelector("source") !== best) {
      const frag = document.createDocumentFragment();
      sources.forEach((s) => frag.appendChild(s));
      v.insertBefore(frag, v.firstChild);
      changed = true;
    }
    const bestUrl = best.src || best.getAttribute("src");
    if (bestUrl && v.getAttribute("src") !== bestUrl) {
      v.setAttribute("src", bestUrl);
      changed = true;
    }
    if (changed) {
      try {
        v.load();
      } catch (_) {}
    }
    fixedSrc.add(v);
  }

  function scan() {
    document.querySelectorAll("video").forEach(fixVideoSources);
    clickBestQualityMenu();
  }

  async function run() {
    if (!(await enabled())) return;
    injectMainWorld();
    scan();
  }

  const iv = setInterval(run, 700);

  let lastUrl = location.href;
  new MutationObserver(() => {
    const urlChanged = location.href !== lastUrl;
    if (urlChanged) lastUrl = location.href;
    run();
  }).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
  });

  run();
  window.addEventListener("blkom-quality:disabled", () => clearInterval(iv), {
    once: true,
  });
})();
