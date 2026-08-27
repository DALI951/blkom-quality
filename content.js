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

  function clickBestQualityMenu() {
    // videojs-quality-selector items (and their inner text spans).
    const items = Array.from(
      document.querySelectorAll(
        "li.vjs-menu-item, li.vjs-menu-item .vjs-menu-item-text"
      )
    );
    let bestP = -1,
      bestEl = null;
    for (const el of items) {
      const txt = (el.textContent || "").trim();
      const m = txt.match(/^(\d{3,4})\s*p$/i);
      if (!m) continue;
      const p = parseInt(m[1], 10);
      if (p > bestP) {
        bestP = p;
        bestEl = el;
      }
    }
    if (!bestEl) return false;

    // Click target = the <li class="vjs-menu-item"> (the inner span bubbles ok).
    const li =
      bestEl.closest && bestEl.closest("li.vjs-menu-item")
        ? bestEl.closest("li.vjs-menu-item")
        : bestEl.parentElement;

    // Already on the highest quality -> don't keep clicking.
    if (li && li.classList.contains("vjs-selected")) return false;

    // Throttle so a VJS source reload (which re-renders the menu) doesn't
    // cause an endless rapid-fire of clicks.
    const now = Date.now();
    if (now - lastClickedAt < 800) return false;
    lastClickedAt = now;

    // Some quality-selector builds only honour the click when the menu is open.
    const btn =
      (li && li.closest(".vjs-quality-selector")) ||
      document.querySelector(".vjs-quality-selector, .vjs-icon-cog");
    if (btn && !btn.classList.contains("vjs-open")) {
      try {
        btn.click();
      } catch (_) {}
    }
    try {
      li.click();
    } catch (_) {}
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
