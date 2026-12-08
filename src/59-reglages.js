/* ------------------------------------------------------------------ */
/* Vue : Réglages                                                      */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Réglages : tester les notifications                                 */
/* ------------------------------------------------------------------ */
S.ntest = { kind: "test", diag: null, loading: false, log: [] };
async function loadNotifDiag() {
  if (S.ntest.loading) return;
  S.ntest.loading = true;
  try { S.ntest.diag = await api.rpc("notif_diagnostic"); } catch (e) { S.ntest.diag = { error: e.message || String(e) }; }
  S.ntest.loading = false;
  if (route() === "reglages") render();
}
function testNotifCard() {
  const T = S.ntest;
  if (!T.diag && !T.loading) loadNotifDiag();
  if (!S.push.checked) checkPush().then(() => route() === "reglages" && render());
  const perm = !PUSH_OK ? "absent" : Notification.permission;
  const here = api.demo ? `<div class="status good">🧪 Mode démo : les notifications s'affichent en bannière dans l'appli.</div>`
    : perm === "absent" ? `<div class="status bad">⚠️ Ce navigateur ne gère pas les notifications${IS_IOS && !STANDALONE ? " : installe d'abord NousDeux sur l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil)" : ""}.</div>`
    : perm === "denied" ? `<div class="status bad">🔕 Notifications refusées sur cet appareil. Voir <a href="#notifications">Notifications</a> pour les réautoriser.</div>`
    : S.push.subscribed ? `<div class="status good">✅ Cet appareil est inscrit : il peut recevoir les notifications.</div>`
    : `<div class="status wait">⏳ Cet appareil n'est pas encore inscrit. <a href="#notifications">Activer les notifications</a></div>`;
  const people = Array.isArray(T.diag) ? T.diag.map((p) => `<div class="row"><span class="dot" style="background:${esc(personColor(p.id))}"></span>
      <div class="main"><div class="title">${esc(p.name)}${p.id === S.me.id ? " (moi)" : ""}</div>
      <div class="meta">${p.devices ? `📱 ${p.devices} appareil${p.devices > 1 ? "s" : ""} inscrit${p.devices > 1 ? "s" : ""}${p.labels ? ` (${esc(p.labels)})` : ""}` : "📵 Aucun appareil inscrit"}
      · ntfy ${p.ntfy ? "✅" : "—"}${p.last_ok ? ` · dernière réussie ${esc(ago(p.last_ok))}` : ""}</div></div></div>`).join("")
    : T.diag?.error ? `<div class="hint">⚠️ ${esc(T.diag.error)}</div>` : `<div class="hint">Chargement…</div>`;
  const opts = Object.keys(NOTIF_LOOK).map((k) => `<option value="${k}" ${k === T.kind ? "selected" : ""}>${NOTIF_LABEL[k]}</option>`).join("");
  return `<div class="card ntest"><h2>🧪 Tester les notifications</h2>
      <div class="group-title" style="margin-top:4px">Cet appareil</div>${here}
      <div class="group-title">Le foyer</div>${people}
      <button class="btn ghost small" id="nt-refresh">🔄 Actualiser l'état</button>
      <div class="group-title">Lancer un test</div>
      <label class="f">Type de notification</label><select id="nt-kind">${opts}</select>
      <div class="nt-buttons">
        <button class="btn" id="nt-local">📲 Afficher ici<small>Sans internet : vérifie l'affichage sur cet appareil</small></button>
        <button class="btn" id="nt-server">☁️ Envoyer à mes appareils<small>Passe par le serveur, comme une vraie notification</small></button>
        ${S.partner ? `<button class="btn" id="nt-partner">💞 Envoyer un test à ${esc(S.partner.display_name)}<small>Pour vérifier que son appareil reçoit bien</small></button>` : ""}
      </div>
      ${T.log.length ? `<div class="nt-log">${T.log.map((l) => `<div>${l}</div>`).join("")}</div>` : ""}
      <p class="hint">Rien n'arrive ? Vérifie le mode « Ne pas déranger », la <a href="#notifications">nuit silencieuse</a>, et que le type choisi est activé. Sur iPhone, NousDeux doit être ouverte depuis l'écran d'accueil.</p>
    </div>`;
}
function bindTestNotif(root) {
  const T = S.ntest;
  const log = (txt) => { T.log = [`<b>${hm(new Date())}</b> ${txt}`, ...T.log].slice(0, 5); render(); };
  $("#nt-kind", root)?.addEventListener("change", (e) => (T.kind = e.target.value));
  $("#nt-refresh", root)?.addEventListener("click", () => { T.diag = null; S.push.checked = false; render(); });
  $("#nt-local", root)?.addEventListener("click", async () => {
    const x = notifSample(T.kind);
    if (api.demo) { showBanner({ ...x, kind: T.kind }); return log("📲 Bannière affichée (mode démo)."); }
    if (!PUSH_OK || Notification.permission !== "granted") return log("⚠️ Autorise d'abord les notifications sur cet appareil (Notifications → Activer).");
    try { const reg = await swReady(2500); reg.active?.postMessage({ preview: { title: x.title, body: x.body, kind: T.kind, page: NOTIF_PAGE[T.kind] || "accueil" } }); log("📲 Notification affichée sur cet appareil : regarde en haut de l'écran."); }
    catch (e) { log("⚠️ " + esc(e.message || e)); }
  });
  $("#nt-server", root)?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api.rpc("test_notification", { p_kind: T.kind }); log(`☁️ Envoyé par le serveur (« ${esc(NOTIF_LABEL[T.kind])} ») à tes appareils inscrits${S.push.subscribed || api.demo ? "" : " — attention, celui-ci n'est pas inscrit"}.`); setTimeout(() => { T.diag = null; render(); }, 4000); }
    catch (err) { log("⚠️ " + esc(err.message || err)); }
  });
  $("#nt-partner", root)?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api.rpc("test_notification_partner"); log(`💞 Test envoyé à ${esc(S.partner.display_name)}. Demande-lui si elle l'a bien reçu !`); setTimeout(() => { T.diag = null; render(); }, 4000); }
    catch (err) { log("⚠️ " + esc(err.message || err)); }
  });
}

function viewSettings() {
  const me = S.me;
  const topic = me.ntfy_topic || "";
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const html = `
    <div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><h1>Réglages</h1></div></div>
    ${api.demo ? `<div class="card"><h2>🧪 Mode démo</h2>
      <div class="hint">Les données sont stockées uniquement sur cet appareil. Change de personne pour voir l'appli « côté » de l'autre.</div>
      <button class="btn" id="switch">Devenir ${esc(S.partner?.display_name || "l'autre")}</button>
      <button class="btn ghost" id="reset">Remettre la démo à zéro</button>
      <div class="switch" style="margin-top:12px"><span>📴 Simuler une coupure de réseau<br><small class="hint">Pour essayer le mode hors ligne</small></span><input type="checkbox" id="simoff" ${api.isSimOffline() ? "checked" : ""}></div></div>` : ""}
    <div class="card"><h2>🎨 Apparence</h2>
      <div class="theme-pick">${[["auto", "Automatique"], ["light", "Clair"], ["dark", "Sombre"]].map(([v, l]) => `<button data-theme="${v}" class="${store.get(THEME_KEY, "auto") === v ? "on" : ""}"><span class="mock ${v}"><i></i><i></i></span>${l}</button>`).join("")}</div>
      <div class="hint">« Automatique » suit le réglage de ton téléphone (clair le jour, sombre le soir si tu l'as activé). Ce choix est propre à chaque téléphone.</div></div>
    <div class="card"><h2>👤 Mon profil</h2>
      <div class="photo-row">${avatar(me, 64)}<div><button class="btn ghost small" id="photo-pick">${me.photo ? "Changer la photo" : "Ajouter une photo"}</button>${me.photo ? `<button class="link" id="photo-del">Retirer</button>` : ""}</div></div>
      <label class="f">Prénom affiché</label><input id="name" value="${esc(me.display_name)}">
      <label class="f">Ma couleur</label>
      <div class="colors">${COLORS.map((c) => `<button data-color="${c}" class="${c === me.color ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div>
      <button class="btn" id="save-profile">Enregistrer</button></div>
    <div class="card"><h2>💞 Notre foyer</h2>
      ${S.members.map((m) => `<div class="row">${avatar(m, 30)}<div class="main"><div class="title">${esc(m.display_name)}${m.id === me.id ? " (moi)" : ""}</div></div></div>`).join("")}
      ${!S.partner ? `<div class="hint" style="margin-top:8px">Code d'invitation à donner à ton/ta partenaire :</div>` : `<div class="hint" style="margin-top:8px">Code du foyer :</div>`}
      <div class="code" style="margin-top:6px">${esc(S.household?.invite_code || "")}</div>
      <button class="btn ${S.partner ? "ghost" : ""}" id="share" style="margin-top:10px">${S.partner ? "Partager le lien de l'appli" : "Envoyer le lien d'installation"}</button></div>
    <div class="card"><h2>📅 Google Agenda & Calendrier Apple</h2>
      <div class="hint">Retrouve NousDeux dans l'agenda de ton téléphone, et affiche ton agenda perso dans NousDeux. Tuto pas à pas, Android et iPhone.</div>
      <a class="btn" href="#agendas">Connecter mes agendas</a></div>
    <div class="card"><h2>🔔 Notifications</h2>
      <div class="hint">Choisis ce que tu veux recevoir (courses, petits mots, rappels…), active les notifications sur ce téléphone, nuit silencieuse.</div>
      <a class="btn" href="#notifications">Gérer mes notifications</a></div>
    ${testNotifCard()}
    <div class="card"><h2>📲 Installer l'appli</h2>
      <div class="hint">${isIOS
        ? "Dans <b>Safari</b> : bouton Partager <b>⬆︎</b> → « Sur l'écran d'accueil »."
        : "Dans <b>Chrome</b> : menu <b>⋮</b> → « Ajouter à l'écran d'accueil » / « Installer l'application »."}</div>
      ${deferredInstall ? `<button class="btn" id="install">Installer maintenant</button>` : ""}</div>
    ${api.demo ? "" : `<button class="btn danger" id="logout">Se déconnecter</button>`}
    <div class="hint" style="text-align:center;margin-top:20px"><a href="#" id="wn-open">✨ Quoi de neuf ?</a> · NousDeux · version ${APP_VERSION} · mise à jour automatique</div>`;
  return {
    html, mount(root) {
      $("#wn-open", root)?.addEventListener("click", (e) => { e.preventDefault(); whatsNewSheet(); });
      bindTestNotif(root);
      $$("[data-theme]", root).forEach((b) => (b.onclick = () => { store.set(THEME_KEY, b.dataset.theme); applyTheme(b.dataset.theme); render(); toast(b.dataset.theme === "light" ? "☀️ Mode clair" : b.dataset.theme === "dark" ? "🌙 Mode sombre" : "🌗 Automatique"); }));
      let color = me.color;
      $$("[data-color]", root).forEach((b) => (b.onclick = () => { color = b.dataset.color; $$("[data-color]", root).forEach((x) => x.classList.toggle("on", x === b)); }));
      $("#save-profile", root).onclick = async () => {
        const display_name = $("#name", root).value.trim() || me.display_name;
        await safe(() => api.updateProfile({ display_name, color }), "Profil enregistré");
        S.me = { ...S.me, display_name, color }; S.members = S.members.map((m) => (m.id === me.id ? S.me : m)); render();
      };
      $("#share", root)?.addEventListener("click", shareInvite);
      const setPhoto = async (photo) => { await safe(() => api.updateProfile({ photo }), photo ? "Photo enregistrée" : "Photo retirée"); S.me = { ...S.me, photo }; S.members = S.members.map((m) => (m.id === me.id ? S.me : m)); render(); };
      $("#photo-pick", root)?.addEventListener("click", async () => { const p = await pickPhoto(); if (p) setPhoto(p); });
      $("#photo-del", root)?.addEventListener("click", () => setPhoto(null));
      $("#install", root)?.addEventListener("click", async () => { deferredInstall.prompt(); deferredInstall = null; });
      $("#logout", root)?.addEventListener("click", async () => { if (confirm("Se déconnecter ?")) { await api.signOut(); store.del(CACHE); location.hash = ""; boot(); } });
      $("#switch", root)?.addEventListener("click", async () => { api.switchUser(); await start(); toast(`Tu es maintenant ${S.me.display_name}`); });
      $("#simoff", root)?.addEventListener("change", (e) => { api.setSimOffline(e.target.checked); toast(e.target.checked ? "📴 Réseau coupé (simulation) : continue à utiliser l'appli !" : "📶 Réseau revenu : envoi des modifications…"); });
      $("#reset", root)?.addEventListener("click", async () => { if (confirm("Remettre la démo à zéro ?")) { api.reset(); await start(); } });
    },
  };
}

