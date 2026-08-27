// Runs in the MAIN world (via chrome.scripting.executeScript world:'MAIN'),
// so it can see the page's `window.videojs` and reach the real player.
// blkom uses Video.js + the `videojs-resolution-switcher` plugin, whose own
// API (currentResolution / getGroupedSrc) is the supported way to switch.
(function () {
  if (window.__blkomQualityMainInstalled) return;
  window.__blkomQualityMainInstalled = true;

  var dbg = (window.__blkomQualityMain = {
    runs: 0,
    lastAction: "none",
    log: [],
  });
  function log(m) {
    dbg.log.push(m);
    try {
      console.log("[blkom-quality]", m);
    } catch (e) {}
  }

  function resOfGroup(g) {
    if (g && g.res) return g.res;
    var m = (g && g.label || "").match(/(\d{3,4})\s*p/i);
    return m ? parseInt(m[1], 10) : 0;
  }

  function bestLabel(p) {
    if (!p || !p.getGroupedSrc) return null;
    var groups = [];
    try {
      groups = p.getGroupedSrc() || [];
    } catch (e) {
      return null;
    }
    var best = null,
      bestRes = -1;
    for (var i = 0; i < groups.length; i++) {
      var r = resOfGroup(groups[i]);
      if (r > bestRes) {
        bestRes = r;
        best = groups[i];
      }
    }
    return best ? best.label : null;
  }

  function setBest(p, label) {
    if (!p || !label) return false;
    var cur = null;
    try {
      cur = p.currentResolution ? p.currentResolution() : null;
    } catch (e) {}
    if (cur && cur.label === label) return false;
    try {
      p.currentResolution(label);
      dbg.lastAction = "set " + label;
      log("set highest resolution " + label);
      return true;
    } catch (e) {
      dbg.lastAction = "set-error: " + (e && e.message);
      return false;
    }
  }

  function scan() {
    dbg.runs++;
    var vjs = window.videojs || null;
    var players = [];
    if (vjs) {
      try {
        players = Object.keys(vjs.players || {}).map(function (k) {
          return vjs.players[k];
        });
      } catch (e) {}
    }
    if (!players.length) {
      dbg.lastAction = "no-players";
      return;
    }
    for (var i = 0; i < players.length; i++) {
      var label = bestLabel(players[i]);
      if (label) setBest(players[i], label);
    }
  }

  scan();
  setInterval(scan, 500);
})();
