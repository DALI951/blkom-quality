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

  // blkom's player = Video.js (vjs-tech). It builds the <video> + quality menu
  // DYNAMICALLY after page load, so a document_start source reorder is undone.
  // The reliable switch is the Video.js quality-selector menu: its items render
  // as `li.vjs-menu-item` whose text is the resolution (e.g. "1080p"). We click
  // the highest one whenever the menu re-renders, and stop once it's active
  // (`.vjs-selected`). A source-reorder backup covers servers with no menu.

  let lastClickedAt = 0;
  const dbg = (window.__blkomQuality = {
    scans: 0,
    lastBestRes: -1,
    lastAction: "none",
    log: [],
    clickCount: 0,
  });
  function log(msg) {
    dbg.log.push(msg);
    try {
      console.log("[blkom-quality]", msg);
    } catch (_) {}
  }

  function isActive(li) {
    return Boolean(
      li &&
        (li.classList.contains("vjs-selected") ||
          li.getAttribute("aria-checked") === "true")
    );
  }

  // Open the dropdown that owns the given menu item, if it isn't already.
  function openMenuFor(li) {
    const menu = li.closest(".vjs-menu");
    // The control button wraps the menu: <button class="vjs-menu-button ...">.
    const ctrl = menu
      ? menu.closest(".vjs-menu-button")
      : null;
    for (const btn of [ctrl, document.querySelector(".vjs-quality-selector")]) {
      if (btn && !btn.classList.contains("vjs-open")) {
        try {
          btn.click();
        } catch (_) {}
      }
    }
  }

  function clickBestQualityMenu() {
    // videojs-quality-selector items. Prefer the <li> markers themselves.
    const items = Array.from(
      document.querySelectorAll("li.vjs-menu-item")
    );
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
    if (!bestLi) {
      dbg.lastAction = "no-menu-items";
      return false;
    }
    dbg.lastBestRes = bestP;

    // Already on the highest quality -> stop (don't re-click / loop).
    if (isActive(bestLi)) {
      dbg.lastAction = "already-max";
      log("highest already active (" + bestP + "p), stopping");
      return false;
    }
    dbg.lastAction = "clicking-" + bestP + "p";
    log("menu open, clicking highest item " + bestP + "p");

    // Throttle so a VJS source reload (which re-renders the menu) doesn't
    // cause an endless rapid-fire of clicks.
    const now = Date.now();
    if (now - lastClickedAt < 800) return false;
    lastClickedAt = now;

    openMenuFor(bestLi);

    // The menu re-renders on open in some builds; re-find the target by res.
    let target =
      Array.from(document.querySelectorAll("li.vjs-menu-item")).find((li) => {
        const m = (li.textContent || "").trim().match(/^(\d{3,4})\s*p$/i);
        return m && parseInt(m[1], 10) === bestP;
      }) || bestLi;

    try {
      target.click();
      dbg.clickCount++;
      log("clicked " + bestP + "p item (aria-checked was false)");
    } catch (e) {
      if (e instanceof Error) {
        dbg.lastAction = "click-error: " + e.message;
      }
    }
    return true;
  }

  // Backup: reorder <source> + override the <video> src to the highest res,
  // only for videos whose res comes from <source> elements (no selector menu).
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
    const sources = Array.from(v.querySelectorAll("source")).filter((s) => resOf(s) > 0);
    if (sources.length < 2) return;
    // If there's a VJS quality menu, prefer the menu click; leave sources alone.
    const hasMenu = document.querySelector(
      "li.vjs-menu-item, .vjs-quality-selector"
    );
    if (hasMenu) return;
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
