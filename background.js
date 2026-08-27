// Service worker: injects main.js into the page's MAIN world on request.
// main.js runs in the main world so it can reach window.videojs (content
// scripts are isolated from page JS). executeScript is not inline, so the
// page's CSP (which blocks inline scripts) does not block it.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "force-highest") {
    const frameIds = typeof sender.frameId === "number" ? [sender.frameId] : [0];
    chrome.scripting
      .executeScript({
        target: { tabId: sender.tab.id, frameIds },
        files: ["main.js"],
        world: "MAIN",
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, err: String(err) }));
    return true;
  }
});
