/* ------------------------------------------------------------------ */
/* Notifications de l'appli elle-même (Web Push)                       */
/* ------------------------------------------------------------------ */
const PUSH_OK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const STANDALONE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
S.push = { checked: false, subscribed: false, endpoint: null, busy: false };
const b64ToBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function swReady(ms = 6000) {
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error("Service worker indisponible")), ms))]);
}
async function checkPush() {
  if (!PUSH_OK || api.demo) { S.push.checked = true; return; }
  try { const reg = await swReady(); const sub = await reg.pushManager.getSubscription(); S.push.subscribed = !!sub; S.push.endpoint = sub?.endpoint || null; }
  catch { /* pas encore prêt */ }
  S.push.checked = true;
}
async function enablePush() {
  // 1) l'autorisation doit être demandée tout de suite après l'appui (obligatoire sur iPhone)
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { toast(perm === "denied" ? "🔕 Notifications refusées : voir l'explication ci-dessous" : "Autorisation non donnée"); render(); return; }
  S.push.busy = true; render();
  try {
    const key = await api.vapidKey();
    const reg = await swReady();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    const j = sub.toJSON();
    const label = IS_IOS ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Ordinateur";
    await api.savePushSub(j.endpoint, j.keys.p256dh, j.keys.auth, label);
    S.push.subscribed = true; S.push.endpoint = j.endpoint;
    toast("🔔 Notifications activées sur ce téléphone !");
    api.rpc("test_notification", { p_kind: "test" }).catch(() => {});
  } catch (e) { console.error(e); toast("⚠️ " + (e.message || e), "", 5000); }
  S.push.busy = false; render();
}
async function disablePush() {
  try {
    const reg = await swReady(); const sub = await reg.pushManager.getSubscription();
    if (sub) { await api.deletePushSub(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
    S.push.subscribed = false; S.push.endpoint = null; toast("🔕 Notifications désactivées sur ce téléphone");
  } catch (e) { toast("⚠️ " + e.message); }
  render();
}
function pushCard() {
  if (!S.push.checked) { checkPush().then(() => route() === "notifications" && render()); }
  const head = `<div class="card push-card"><h2>📱 Notifications de NousDeux</h2>`;
  if (api.demo) return head + `<p class="hint" style="margin-top:0">Dans la vraie appli, un bouton active les notifications <b>directement par NousDeux</b> sur ce téléphone, sans passer par ntfy : elles portent l'icône de l'appli et ouvrent la bonne page quand on les touche.</p><button class="btn" disabled>🔔 Activer sur ce téléphone</button></div>`;
  if (!PUSH_OK && IS_IOS && !STANDALONE) return head + `<p class="hint" style="margin-top:0">Sur iPhone, les notifications ne fonctionnent que si NousDeux est <b>installée sur l'écran d'accueil</b> :</p>
      <ol class="steps"><li>Ouvre NousDeux dans <b>Safari</b>.</li><li>Touche <b>Partager ⬆︎</b> → <b>« Sur l'écran d'accueil »</b> → <b>Ajouter</b>.</li><li>Ouvre NousDeux <b>depuis cette icône</b>, puis reviens ici : le bouton d'activation apparaîtra.</li></ol></div>`;
  if (!PUSH_OK) return head + `<p class="hint" style="margin-top:0">Ce navigateur ne permet pas les notifications. Utilise <b>Chrome</b> sur Android ou <b>Safari</b> sur iPhone, avec l'appli installée sur l'écran d'accueil. En attendant, ntfy (ci-dessous) fait le travail.</p></div>`;
  if (Notification.permission === "denied") return head + `<div class="status bad">🔕 Les notifications ont été refusées pour NousDeux sur ce téléphone.</div>
      <p class="hint">Pour les réautoriser : ${IS_IOS ? "<b>Réglages</b> de l'iPhone → <b>Notifications</b> → <b>NousDeux</b> → active <b>« Autoriser les notifications »</b>." : "reste appuyé sur l'icône <b>NousDeux</b> → <b>Infos sur l'appli</b> (ⓘ) → <b>Notifications</b> → active-les."} Puis reviens ici.</p>
      <button class="btn ghost" id="push-recheck">🔄 Vérifier à nouveau</button></div>`;
  if (S.push.subscribed) return head + `<div class="status good">✅ Activées sur ce téléphone. Touche une notification pour ouvrir directement la bonne page.</div>
      <div class="two"><button class="btn ghost" id="push-off">Désactiver</button><button class="btn" id="push-test">Tester</button></div>
      <p class="hint">Chaque téléphone s'active séparément : ${esc(S.partner?.display_name || "l'autre")} doit aussi le faire sur le sien.</p></div>`;
  return head + `<p class="hint" style="margin-top:0">Reçois les notifications <b>directement par NousDeux</b> (courses ajoutées, petits mots, rappels…), avec l'icône de l'appli. Plus besoin de ntfy !</p>
      <button class="btn big" id="push-on" ${S.push.busy ? "disabled" : ""}>${S.push.busy ? "Activation…" : "🔔 Activer sur ce téléphone"}</button>
      <p class="hint">Le téléphone va demander l'autorisation : réponds <b>« Autoriser »</b>.</p></div>`;
}
function bindPushCard(root) {
  $("#push-on", root)?.addEventListener("click", enablePush);
  $("#push-off", root)?.addEventListener("click", disablePush);
  $("#push-test", root)?.addEventListener("click", () => safe(() => api.rpc("test_notification", { p_kind: "test" }), "Notification envoyée 📱"));
  $("#push-recheck", root)?.addEventListener("click", () => { S.push.checked = false; render(); });
}
// Une notification touchée → aller à la bonne page ; appli ouverte → bannière dans l'appli
navigator.serviceWorker?.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.banner) return showBanner(d.banner);
  if (d.page && ROUTES[d.page]) location.hash = d.page;
});
// À l'ouverture de l'appli : on range les notifications déjà vues et on efface la pastille
const clearBadge = () => {
  try { navigator.clearAppBadge?.(); } catch { /* rien */ }
  try { navigator.serviceWorker?.controller?.postMessage({ clearAll: true }); } catch { /* rien */ }
};
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && clearBadge());
clearBadge();

/* ---------- v2.1 : bannière de notification dans l'appli ---------- */
// (la démo en un seul fichier fournit ses images dans window.ND_ASSETS)
const asset = (p) => (window.ND_ASSETS || {})[p] || p;
const NOTIF_LOOK = {
  courses: ["#ffb547", "#ff7a45"], mots: ["#ff8fb1", "#e64980"], taches_confiees: ["#6e9bff", "#3b5bdb"],
  taches_faites: ["#69db7c", "#2b8a3e"], relances: ["#ffd43b", "#f08c00"], agenda: ["#6e9bff", "#8f5cf6"],
  rappels: ["#ff8787", "#c92a2a"], envies: ["#ffe066", "#f59f00"], dates: ["#f783ac", "#ae3ec9"],
  coffre: ["#a9b4c2", "#5c6b7a"], matin: ["#ffd43b", "#ff922b"], rapides: ["#4dabf7", "#1971c2"],
  planning: ["#63e6be", "#0ca678"], enfants: ["#ffd43b", "#f59f00"], sante: ["#ff8fa3", "#e03131"], test: ["#ff6b9d", "#7c5cff"],
};
const NOTIF_PAGE = { courses: "courses", mots: "mots", taches_confiees: "taches", taches_faites: "taches", relances: "taches",
  agenda: "agenda", rappels: "agenda", envies: "moments", dates: "moments", coffre: "coffre", planning: "planning", enfants: "enfants", sante: "sante" };
function showBanner({ title, body, kind = "test", page, to }) {
  if (!NOTIF_LOOK[kind]) kind = "test";
  const root = $("#banner-root") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "banner-root" }));
  const [c1, c2] = NOTIF_LOOK[kind];
  const el = document.createElement("div");
  el.className = "nbanner";
  el.style.setProperty("--c1", c1); el.style.setProperty("--c2", c2);
  el.innerHTML = `<img src="${asset(`icons/notif/${kind}.png`)}" alt="">
    <div class="nb-txt"><div class="nb-app">NousDeux · maintenant${to ? ` · pour ${esc(to)}` : ""}</div>
    <b>${esc(title)}</b><span>${esc(body).replace(/\n/g, "<br>")}</span></div>`;
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 260); };
  el.onclick = () => { close(); const pg = page || NOTIF_PAGE[kind]; if (pg && ROUTES[pg]) location.hash = pg; };
  let y0 = null;
  el.addEventListener("touchstart", (e) => (y0 = e.touches[0].clientY), { passive: true });
  el.addEventListener("touchmove", (e) => { if (y0 !== null && e.touches[0].clientY - y0 < -25) { y0 = null; close(); } }, { passive: true });
  root.prepend(el);
  while (root.children.length > 3) root.lastElementChild.remove();
  setTimeout(close, 5200);
}

/* ---------- v2.1 : exemples de chaque notification (aperçu) ---------- */
function notifSample(kind, qui = S.partner?.display_name || "Camille") {
  const X = {
    courses: ["🛒 Lait (2 L)", `Ajouté par ${qui} · Supermarché`],
    mots: [`💌 Un mot de ${qui}`, "Pizza devant un film ce soir ?"],
    taches_confiees: ["📝 Appeler le plombier", `${qui} te la confie · pour demain`],
    taches_faites: ["✅ Sortir les poubelles", `Fait par ${qui}`],
    relances: ["👋 Réserver le restaurant", `${qui} te le rappelle gentiment`],
    agenda: ["📅 Dîner chez les parents", `Dim. 6 déc. à 19h30 · ajouté par ${qui}`],
    rappels: ["⏰ Dentiste", "À 14h00 · Cabinet du centre"],
    envies: ["💡 Resto japonais", `Une envie de ${qui}`],
    dates: ["🎁 Anniversaire de mariage", "Dans 7 jours · lun. 14 juin · 5 ans"],
    coffre: ["📂 Contrôle technique", "Expire dans 30 jours · le 15/01/2027"],
    matin: [`☀️ Bonjour ${S.me?.display_name || qui}`, "17h30 Rendez-vous banque\n1 tâche · 8 articles à acheter"],
    rapides: [`🚗 ${qui} est en route`, "J'arrive vers 18h20"],
    planning: ["🕒 Yoga", `Chaque vendredi, 19h00–20h00 · planning de ${qui}`],
    sante: ["💉 ROR (2e dose) · " + (kids()[0]?.name || "Léo"), "Dans 7 jours · le 5 décembre"],
    enfants: [`🚗 ${qui} récupère ${kids()[0]?.name || "Léo"}`, "Aujourd'hui à 17h00 · Crèche"],
    test: ["🔔 Notifications activées", "Tout fonctionne sur ce téléphone"],
  }[kind] || ["🔔 Notifications activées", "Tout fonctionne sur ce téléphone"];
  return { title: X[0], body: X[1] };
}
const NOTIF_LABEL = { courses: "Courses", mots: "Petit mot", taches_confiees: "Tâche confiée", taches_faites: "Tâche faite", relances: "Relance",
  agenda: "Agenda", rappels: "Rappel", envies: "Envie", dates: "Date", coffre: "Coffre", matin: "Matin", rapides: "En route", planning: "Planning", enfants: "Enfants", sante: "Santé", test: "Essai" };
function previewHTML(kind, os) {
  const x = notifSample(kind);
  const body = esc(x.body).replace(/\n/g, "<br>");
  if (os === "ios") return `<div class="mock ios"><img class="mi" src="${asset("icons/icon-192.png")}" alt=""><div class="mt">
      <div class="mh"><b>NousDeux</b><small>maintenant</small></div><b>${esc(x.title)}</b><span>${body}</span></div></div>`;
  return `<div class="mock android">
      <div class="mh"><small>NousDeux · maintenant</small></div>
      <div class="mrow"><div class="mt"><b>${esc(x.title)}</b><span>${body}</span></div><img class="mi" src="${asset(`icons/notif/${kind}.png`)}" alt=""></div></div>`;
}
S.notifPreview ||= { kind: "mots", os: IS_IOS ? "ios" : "android" };
function previewCard() {
  const P = S.notifPreview;
  return `<div class="group-title">Aperçu des notifications</div>
    <div class="card npreview">
      <div class="seg small" id="np-os"><button data-os="android" class="${P.os === "android" ? "on" : ""}">🤖 Android</button><button data-os="ios" class="${P.os === "ios" ? "on" : ""}">📱 iPhone</button></div>
      <div class="np-kinds">${Object.keys(NOTIF_LOOK).map((k) => `<button data-k="${k}" class="${k === P.kind ? "on" : ""}" style="--c1:${NOTIF_LOOK[k][0]};--c2:${NOTIF_LOOK[k][1]}"><img src="${asset(`icons/notif/${k}.png`)}" alt="">${NOTIF_LABEL[k]}</button>`).join("")}</div>
      <div id="np-view">${previewHTML(P.kind, P.os)}</div>
      <button class="btn" id="np-try">📲 Essayer sur ce téléphone</button>
    </div>`;
}
function bindPreview(root) {
  const P = S.notifPreview;
  const repaint = () => { $("#np-view", root).innerHTML = previewHTML(P.kind, P.os);
    $$("#np-os [data-os]", root).forEach((b) => b.classList.toggle("on", b.dataset.os === P.os));
    $$(".np-kinds [data-k]", root).forEach((b) => b.classList.toggle("on", b.dataset.k === P.kind)); };
  $$("#np-os [data-os]", root).forEach((b) => (b.onclick = () => { P.os = b.dataset.os; repaint(); }));
  $$(".np-kinds [data-k]", root).forEach((b) => (b.onclick = () => { P.kind = b.dataset.k; repaint(); }));
  $("#np-try", root).onclick = async () => {
    const x = notifSample(P.kind);
    if (api.demo) return showBanner({ ...x, kind: P.kind, page: "notifications" });
    // Notifications autorisées ici : on affiche l'exemple tout de suite, sans passer par internet
    if (PUSH_OK && Notification.permission === "granted") {
      try { const reg = await swReady(2500); reg.active?.postMessage({ preview: { title: x.title, body: x.body, kind: P.kind, page: NOTIF_PAGE[P.kind] || "accueil" } }); return toast("📲 Regarde en haut de l'écran"); } catch { /* on passe par le serveur */ }
    }
    safe(() => api.rpc("test_notification", { p_kind: P.kind }), "Notification envoyée 📱");
  };
}

/* ------------------------------------------------------------------ */
/* Section Notifications : je choisis ce que je reçois                 */
/* ------------------------------------------------------------------ */
const NOTIF_OTHER = [
  ["enfants", "👶", "dépose ou récupère un enfant, donne un médicament, note un souvenir"],
  ["courses", "🛒", "ajoute une course"],
  ["agenda", "📅", "ajoute un événement à l'agenda"],
  ["taches_confiees", "📝", "me confie une tâche (ou une tâche pour nous deux)"],
  ["taches_faites", "✅", "termine une tâche"],
  ["mots", "💌", "m'écrit un petit mot"],
  ["envies", "💡", "ajoute une envie (resto, sortie…)"],
  ["relances", "👋", "m'envoie un petit rappel sur une tâche"],
  ["rapides", "🚗", "m'envoie un message rapide (« Je rentre »…)"],
  ["planning", "🕒", "ajoute un créneau à son planning"],
  ["ajouts", "✨", "ajoute autre chose : recette, santé, document, liste, date importante, papier du coffre, contact, tâche perso…"],
];
const NOTIF_MINE = [
  ["sante", "💉", "Rappels santé (vaccins, rendez-vous, traitements)"],
  ["rappels", "⏰", "Rappels de mes événements et tâches à l'heure prévue"],
  ["dates", "🎂", "Dates importantes (anniversaires, fêtes…)"],
  ["coffre", "📂", "Échéances du coffre (papiers, contrats, garanties)"],
];
const prefOn = (k) => (S.me?.notif_prefs || {})[k] !== false;
function notifSummary() {
  const all = [...NOTIF_OTHER, ...NOTIF_MINE].map((x) => x[0]);
  const off = all.filter((k) => !prefOn(k)).length + (S.me?.morning_digest === false ? 1 : 0);
  return off ? `${all.length + 1 - off} sur ${all.length + 1} activées` : "Toutes activées";
}
async function savePrefs(patch, msg) {
  const prefs = { ...(S.me.notif_prefs || {}), ...patch };
  await safe(() => api.updateProfile({ notif_prefs: prefs }), msg);
  S.me = { ...S.me, notif_prefs: prefs }; S.members = S.members.map((m) => (m.id === S.me.id ? S.me : m));
  render();
}
function viewNotifications() {
  const me = S.me, other = S.partner?.display_name || "l'autre";
  const isIOS = IS_IOS;
  const sw = (id, on, label, sub = "") => `<label class="switch nrow"><span>${label}${sub ? `<br><small class="hint">${sub}</small>` : ""}</span><input type="checkbox" data-pref="${id}" ${on ? "checked" : ""}></label>`;
  const html = `${back("Notifications", "Ce que tu reçois, sur tous tes appareils")}
    ${pushCard()}
    ${previewCard()}
    <div class="group-title">Quand ${esc(other)}…</div>
    <div class="card">
      <label class="switch nrow all-adds"><span><b>🔔 Tout ce que ${esc(other)} ajoute</b><br><small class="hint">Une notification à chaque ajout, quelle que soit la rubrique. ${S.partner ? `${esc(other)} a le même réglage de son côté.` : ""}</small></span><input type="checkbox" id="all-adds" ${NOTIF_OTHER.every(([k]) => prefOn(k)) ? "checked" : ""}></label>
      ${NOTIF_OTHER.map(([k, i, l]) => sw(k, prefOn(k), `${i} …${esc(l)}`)).join("")}
      <p class="hint">Tu n'es jamais prévenu de ce que <b>tu</b> fais toi-même : seulement de ce que fait ${esc(other)}.</p>
    </div>
    <div class="group-title">Mes rappels</div>
    <div class="card">
      ${NOTIF_MINE.map(([k, i, l]) => sw(k, prefOn(k), `${i} ${esc(l)}`)).join("")}
    </div>
    ${remindCard()}
    <div class="group-title">Confort</div>
    <div class="card">
      ${sw("quiet", !!me.quiet_night, "🌙 Nuit silencieuse (22h – 7h)", "Les notifications arrivent quand même, mais sans son ni vibration")}
      <div class="two" style="margin-top:6px"><button class="btn ghost small" id="all-on">Tout activer</button><button class="btn ghost small" id="all-off">Tout couper</button></div>
    </div>
    <div class="group-title">ntfy (facultatif)</div>
    <div class="card">
      ${sw("ntfy", me.ntfy_enabled !== false, "Recevoir aussi via l'appli ntfy")}
      ${S.push.subscribed && me.ntfy_enabled !== false ? `<div class="hint">💡 Les notifications de NousDeux sont actives sur ce téléphone : tu peux couper ntfy pour éviter les doublons.</div>` : ""}
      <details ${S.push.subscribed ? "" : "open"}><summary>Configurer ntfy</summary>
        <div class="hint">1. Installe l'appli <b>ntfy</b> (${isIOS ? "App Store" : "Play Store"}).<br>2. Appuie sur <b>+</b>, colle ce nom de canal, laisse le serveur <b>ntfy.sh</b>.<br>3. Appuie sur « Tester ».</div>
        <label class="f">Mon canal personnel (garde-le secret)</label>
        <div class="mono">${esc(me.ntfy_topic || "")}</div>
        <div class="two"><button class="btn ghost" id="copy">📋 Copier</button><button class="btn" id="test">Tester</button></div>
      </details>
    </div>
    <p class="hint">Ces choix sont enregistrés sur ton compte : ils s'appliquent à ton téléphone comme à ntfy. ${esc(other)} règle les siens de son côté.</p>`;
  return {
    html, mount(root) {
      bindPushCard(root);
      bindPreview(root);
      bindRemindCard(root);
      $$("[data-pref]", root).forEach((el) => (el.onchange = async () => {
        const k = el.dataset.pref, on = el.checked;
        if (k === "matin") { await safe(() => api.updateProfile({ morning_digest: on })); S.me = { ...S.me, morning_digest: on }; render(); }
        else if (k === "quiet") { await safe(() => api.updateProfile({ quiet_night: on }), on ? "🌙 Nuit silencieuse activée" : "Nuit silencieuse coupée"); S.me = { ...S.me, quiet_night: on }; render(); }
        else if (k === "ntfy") { await safe(() => api.updateProfile({ ntfy_enabled: on }), on ? "ntfy activé" : "ntfy coupé"); S.me = { ...S.me, ntfy_enabled: on }; render(); }
        else await savePrefs({ [k]: on });
      }));
      const setAll = async (on) => {
        const patch = Object.fromEntries([...NOTIF_OTHER, ...NOTIF_MINE].map(([k]) => [k, on]));
        await safe(() => api.updateProfile({ morning_digest: on })); S.me = { ...S.me, morning_digest: on };
        await savePrefs(patch, on ? "🔔 Toutes les notifications sont activées" : "🔕 Toutes les notifications sont coupées");
      };
      $("#all-adds", root).onchange = (e) => savePrefs(Object.fromEntries(NOTIF_OTHER.map(([k]) => [k, e.target.checked])), e.target.checked ? `🔔 Tu seras prévenu de tout ce que ${other} ajoute` : `Plus de notification pour ce que ${other} ajoute`);
      $("#all-on", root).onclick = () => setAll(true);
      $("#all-off", root).onclick = () => { if (confirm("Couper toutes les notifications ?")) setAll(false); };
      $("#copy", root)?.addEventListener("click", () => navigator.clipboard?.writeText(me.ntfy_topic || "").then(() => toast("Copié ✅"), () => toast("Sélectionne le texte pour le copier")));
      $("#test", root)?.addEventListener("click", () => safe(() => api.rpc("test_notification", { p_kind: "test" }), api.demo ? null : "Notification envoyée — regarde ton téléphone 📱"));
    },
  };
}

