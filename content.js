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
  // Content scripts run in an isolated world and can't see the page's
  // `window.videojs`, so we inject a MAIN-WORLD script that reaches the
  // real player object and calls the API. It lives in the page and re-asserts
  // as the player (re)initializes. A DOM click + <source> reorder remain as
  // fallbacks for players that don't expose the plugin API.

  function injectMainWorld() {
    if (document.getElementById("blkom-quality-main")) return;
    const s = document.createElement("script");
    s.id = "blkom-quality-main";
    s.textContent = `
(function () {
  var dbg = (window.__blkomQualityMain = { runs: 0, lastAction: 'none', log: [] });
  function log(m) { dbg.log.push(m); try { console.log('[blkom-quality]', m); } catch (e) {} }
  function resOfGroup(g) {
    if (g && g.res) return g.res;
    var m = (g && g.label || '').match(/(\\d{3,4})\\s*p/i);
    return m ? parseInt(m[1], 10) : 0;
  }
  function bestLabel(p) {
    if (!p || !p.getGroupedSrc) return null;
    var groups = [];
    try { groups = p.getGroupedSrc() || []; } catch (e) { return null; }
    var best = null, bestRes = -1;
    for (var i = 0; i < groups.length; i++) {
      var r = resOfGroup(groups[i]);
      if (r > bestRes) { bestRes = r; best = groups[i]; }
    }
    return best ? best.label : null;
  }
  function setBest(p, label) {
    if (!p || !label) return false;
    var cur = null;
    try { cur = p.currentResolution ? p.currentResolution() : null; } catch (e) {}
    if (cur && cur.label === label) return false; // already max
    try {
      p.currentResolution(label);
      dbg.lastAction = 'set ' + label;
      log('set highest resolution ' + label);
      return true;
    } catch (e) {
      dbg.lastAction = 'set-error: ' + (e && e.message);
      return false;
    }
  }
  function scan() {
    dbg.runs++;
    var vjs = window.videojs || (window.Shadow && window.Shadow.videojs) || null;
    var players = [];
    if (vjs) { try { players = Object.keys(vjs.players || {}).map(function (k) { return vjs.players[k]; }); } catch (e) {} }
    if (!players.length) { dbg.lastAction = 'no-players'; return; }
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      var label = bestLabel(p);
      if (label) setBest(p, label);
    }
  }
  scan();
  setInterval(scan, 600);
})();
`;
    (document.head || document.documentElement).appendChild(s);
  }

  // ---- Fallback 1: click the highest li.vjs-menu-item (only if API path can't) ----
  let lastClickedAt = 0;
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
    if (isActive(bestLi)) return;
    const now = Date.now();
    if (now - lastClickedAt < 800) return;
    lastClickedAt = now;
    openMenuFor(bestLi);
    let target =
      Array.from(document.querySelectorAll("li.vjs-menu-item")).find((li) => {
        const m = (li.textContent || "").trim().match(/^(\d{3,4})\s*p$/i);
        return m && parseInt(m[1], 10) === bestP;
      }) || bestLi;
    try {
      target.click();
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
