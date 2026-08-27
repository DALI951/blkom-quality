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

  // blkom's player = Video.js (vjs-tech) with a per-quality <source> list
  // (360p/480p/720p/1080p.mp4) AND a hardcoded <video src="...480p.mp4">
  // attribute. The src attribute makes the browser play 480p and ignore the
  // <source> list. Fix = put the highest-res <source> first AND point the
  // video element's own src at that highest URL (each <source> already carries
  // its own signed token/query, so we reuse it verbatim).
  const fixed = new WeakSet();

  function resOf(el) {
    const raw = el.getAttribute("res");
    if (raw) return parseInt(raw, 10) || 0;
    const m = ((el.getAttribute("label") || "") + " " + (el.src || "")).match(
      /(\d{3,4})\s*p/i
    );
    return m ? parseInt(m[1], 10) || 0 : 0;
  }

  function fixVideo(v) {
    if (fixed.has(v) || v.tagName !== "VIDEO") return;
    const sources = Array.from(v.querySelectorAll("source")).filter(
      (s) => resOf(s) > 0
    );
    if (sources.length === 0) return;

    sources.sort((a, b) => resOf(b) - resOf(a));
    const best = sources[0];
    let changed = false;

    // 1) Reorder so the highest-res source is first.
    if (sources[0] !== v.querySelector("source")) {
      const frag = document.createDocumentFragment();
      sources.forEach((s) => frag.appendChild(s));
      v.insertBefore(frag, v.firstChild);
      changed = true;
    }

    // 2) Override the video's own src (the thing that forces 480p).
    const bestUrl = best.src || best.getAttribute("src");
    if (bestUrl && v.getAttribute("src") !== bestUrl) {
      v.setAttribute("src", bestUrl);
      changed = true;
    }

    if (changed) {
      // Let the (possibly already-initialized) player pick up the new source.
      try {
        v.load();
      } catch (_) {}
    }
    fixed.add(v);
  }

  function scan() {
    document.querySelectorAll("video").forEach(fixVideo);
  }

  async function run() {
    if (!(await enabled())) return;
    scan();
  }

  const iv = setInterval(run, 1000);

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
