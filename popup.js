const KEY = "blkom_quality:enabled";
const toggle = document.getElementById("toggle");

chrome.storage.local.get([KEY], (r) => {
  toggle.checked = r[KEY] !== false;
});

toggle.addEventListener("change", () => {
  chrome.storage.local.set({ [KEY]: toggle.checked });
});
