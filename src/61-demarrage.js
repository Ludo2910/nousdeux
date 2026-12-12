/* ------------------------------------------------------------------ */
/* Démarrage                                                           */
/* ------------------------------------------------------------------ */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; });

async function start() {
  S.cal.loaded = false; S.cal.link = null;
  S.me = await api.profile();
  S.household = await api.household();
  await loadAll();
  S.ready = true; // les données sont chargées : la fenêtre « Ma journée » peut s'ouvrir
  api.subscribe();
  api.registerProject?.();
  render();
  checkPush().then(() => route() === "accueil" && render());
  runAction();
}

/* v3.3 : actions directes (appui long sur l'icône, raccourcis iPhone) — ?a=rentre&m=10 */
function runAction() {
  const q = new URLSearchParams(location.search), a = q.get("a"); if (!a) return;
  const m = q.get("m");
  q.delete("a"); q.delete("m");
  history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
  const focus = (sel) => setTimeout(() => $(sel)?.focus(), 350);
  const today = startOfDay(new Date());
  if (a === "rentre") {
    if (m == null) return homeSheetEta();
    const n = Math.max(0, Math.min(180, parseInt(m, 10) || 0));
    const d = new Date(Date.now() + n * 60000);
    return sendQuick(n ? `Je rentre dans ${n} min, vers ${d.getHours()}h${pad(d.getMinutes())}` : "Je rentre maintenant", "🚗");
  }
  if (a === "course") { if (location.hash !== "#courses") location.hash = "courses"; return focus("#add-item"); }
  if (a === "event") return eventSheet(null);
  if (a === "ajout") return addSheet();
  if (a === "recap") { location.hash = "recap"; return; }
  if (a === "mot") { if (location.hash !== "#mots") location.hash = "mots"; return focus("#note"); }
  if ((a === "recupere" || a === "depose") && curKid()) return careSheet(curKid(), a, today, true);
  if (a === "recupere" || a === "depose") location.hash = "enfants";
}

async function boot() {
  try {
    if (!api) {
      api = withOffline(DEMO ? makeDemoBackend() : await makeSupabaseBackend());
      listeners.add(scheduleReload);
      window.addEventListener("hashchange", () => { closeSheet(); if (route() !== "recettes") S.recipeOpen = null; if (S.me && S.household) render(); });
      if (!api.demo) api.sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") authScreen(); });
    }
    const session = await api.session();
    if (!session) return authScreen(INVITE ? "signup" : "login");
    const prof = await api.profile();
    if (!prof || !prof.household_id) return onboardingScreen();
    await start();
  } catch (e) {
    console.error(e);
    const cache = store.get(CACHE, null);
    if (cache && api && !api.demo && cache.me) {
      Object.assign(S, cache); render(); toast("📴 Hors ligne : affichage des dernières données");
    } else {
      $("#app").innerHTML = `<div class="auth"><div class="logo">😕</div><h1>Oups</h1><div class="card"><p>${esc(navigator.onLine ? e.message : "Pas de connexion internet.")}</p><button class="btn" onclick="location.reload()">Réessayer</button></div></div>`;
    }
  }
}

// Rafraîchir quand on revient sur l'appli (au cas où le temps réel a décroché)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.household) scheduleReload("all"); });
// Re-dessiner à minuit et chaque minute (tâches "en retard", heure du jour)
setInterval(() => { if (S.household && !$("#sheet-root").children.length && document.activeElement?.tagName !== "INPUT") render(); }, 60000);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
window.NousDeux = { S, get api() { return api; }, dayRecapSheet }; // pratique pour déboguer
