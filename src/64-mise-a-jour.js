/* ------------------------------------------------------------------ */
/* Mise à jour automatique sur les deux téléphones                     */
/* ------------------------------------------------------------------ */
// Quand une nouvelle version est envoyée sur GitHub, chaque téléphone la
// détecte (à l'ouverture, au retour dans l'appli, et toutes les 30 min)
// et se recharge tout seul, au bon moment.
const APP_VERSION = "4.19.1";
let updateReady = false;
async function checkUpdate() {
  if (DEMO || !location.protocol.startsWith("http")) return;
  try {
    const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return;
    const { version } = await r.json();
    if (version && version !== APP_VERSION) { updateReady = version; applyUpdate(); }
  } catch { /* pas de réseau : on réessaiera */ }
}
function applyUpdate() {
  if (!updateReady) return;
  // jamais pendant qu'on écrit ou qu'une fenêtre est ouverte
  const busy = $("#sheet-root")?.children.length || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
  if (busy || document.visibilityState !== "visible") return;
  const tried = sessionStorage.getItem("nd-update-tried");
  if (tried === updateReady) return; // une seule tentative par version
  sessionStorage.setItem("nd-update-tried", updateReady);
  toast("✨ NousDeux se met à jour…", "", 1500);
  setTimeout(async () => {
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch { /* rien */ }
    location.reload();
  }, 1200);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { applyUpdate(); checkUpdate(); } });
document.addEventListener("focusout", () => setTimeout(applyUpdate, 300));
setInterval(checkUpdate, 30 * 60 * 1000);
setTimeout(checkUpdate, 3000);

boot();
})();
