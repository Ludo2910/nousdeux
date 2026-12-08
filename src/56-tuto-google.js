/* ------------------------------------------------------------------ */
/* Vue : Connecter Google Agenda / Calendrier Apple (tuto)             */
/* ------------------------------------------------------------------ */
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IS_MAC = /Macintosh/.test(navigator.userAgent) && !IS_IOS;
S.cal = { loaded: false, loading: false, link: null, connector: null, platform: IS_IOS || IS_MAC ? "ios" : "android" };

function ago(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.round(min / 60)} h`;
  return "le " + fmtShort.format(new Date(iso));
}
function loadCal(force) {
  const C = S.cal;
  if (C.loading || (C.loaded && !force)) return;
  C.loading = true;
  Promise.all([api.calendarLink(), api.pingConnector()])
    .then(([link, ok]) => { C.link = link; C.connector = ok; })
    .catch((e) => { C.error = e.message; C.connector = false; })
    .finally(() => { C.loaded = true; C.loading = false; if (route() === "agendas") render(); });
}
const copyBtn = (text, label = "📋 Copier") => `<button class="btn ghost small" data-copy="${esc(text)}">${label}</button>`;

function viewCalendars() {
  const C = S.cal;
  loadCal(false);
  const ios = C.platform === "ios";
  const other = S.partner?.display_name || "l'autre";
  const link = C.link;
  const feed = link ? `${api.functionUrl}?feed=${link.feed_token}` : "";
  const webcal = feed.replace(/^https:/, "webcal:");
  const gcal = "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(webcal);
  const ready = C.loaded && link && C.connector;

  let status = "";
  if (link?.ics_url) {
    status = !link.synced_at ? `<div class="status wait">⏳ Lien enregistré, import en cours…</div>`
      : link.sync_error ? `<div class="status bad">⚠️ ${esc(link.sync_error)}<br><small>Dernier essai ${esc(ago(link.synced_at))}</small></div>`
      : `<div class="status good">✅ ${link.event_count ?? 0} événement(s) importé(s) · ${esc(ago(link.synced_at))}<br><small>Relu automatiquement chaque minute : tu reçois une notification quand un nouvel événement arrive.</small></div>`;
  }

  const install = `
    <div class="card warn">
      <h2>⚙️ Une dernière installation (une seule fois)</h2>
      <p class="hint">Le « connecteur d'agendas » n'est pas encore installé dans Supabase. C'est lui qui fait le lien entre NousDeux et Google / Apple. À faire <b>une seule fois</b>, depuis un ordinateur, par la personne qui a créé le projet Supabase.</p>
      <ol class="steps">
        <li>Dans Supabase, ouvre <b>SQL Editor</b>, colle à nouveau le fichier <code>supabase/schema.sql</code> (version 1.1) et clique sur <b>Run</b>.</li>
        <li>Dans le menu de gauche, ouvre <b>Edge Functions</b> → <b>Deploy a new function</b> → <b>Via Editor</b>.</li>
        <li>Nomme la fonction exactement : <span class="mono inline">${FN_NAME}</span> ${copyBtn(FN_NAME, "📋")}</li>
        <li>Efface le code d'exemple, colle tout le fichier <code>supabase/functions/nousdeux-agenda/index.ts</code>, puis clique sur <b>Deploy</b>.</li>
        <li>Dans la fonction, onglet <b>Details</b> : <b>désactive « Verify JWT »</b> puis <b>Save</b>. Sans ça, Google et Apple seront refusés. (Si tu redéploies la fonction plus tard, vérifie que l'interrupteur est resté désactivé.)</li>
        <li>Reviens ici et appuie sur « Vérifier ».</li>
      </ol>
      <button class="btn" id="recheck">🔄 Vérifier l'installation</button>
    </div>`;

  const partA = ios ? `
      <ol class="steps">
        <li><b>Touche le bouton ci-dessous.</b> L'iPhone propose de s'abonner : touche <b>« S'abonner »</b>, puis <b>« Ajouter »</b> (choisis le compte <b>iCloud</b> si on te le demande).
          <a class="btn big" ${ready ? `href="${esc(webcal)}"` : ""} data-need>➕ S'abonner dans Calendrier</a></li>
        <li>C'est tout ! Ouvre l'app <b>Calendrier</b> : un calendrier <b>« NousDeux »</b> apparaît.</li>
      </ol>
      <details><summary>Le bouton ne fait rien ? Méthode manuelle</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(webcal)}</li>
          <li>Ouvre l'app <b>Calendrier</b> → <b>Calendriers</b> (en bas de l'écran) → <b>Ajouter un calendrier</b> → <b>Ajouter un calendrier avec abonnement</b>.</li>
          <li>Colle le lien → <b>Rechercher</b> → <b>Ajouter</b>.</li>
        </ol></details>
      <details><summary>💻 Sur un Mac</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(webcal)}</li>
          <li>Ouvre l'app <b>Calendrier</b> du Mac → menu <b>Fichier</b> → <b>Nouvel abonnement à un calendrier…</b></li>
          <li>Colle le lien → <b>S'abonner</b>. Choisis <b>iCloud</b> comme emplacement : il apparaîtra aussi sur l'iPhone.</li>
        </ol></details>
      <p class="hint">🔄 L'iPhone actualise lui-même ce calendrier régulièrement. Pour forcer : dans Calendrier → <b>Calendriers</b>, tire la liste vers le bas.</p>`
    : `
      <ol class="steps">
        <li><b>Touche le bouton ci-dessous.</b> Google Agenda s'ouvre (version web) et demande « Ajouter l'agenda ? » : touche <b>Ajouter</b>. Vérifie en haut que c'est bien ton compte Google.
          <a class="btn big" ${ready ? `href="${esc(gcal)}" target="_blank" rel="noopener"` : ""} data-need>➕ Ajouter à Google Agenda</a></li>
        <li>📱 Astuce : si tu es sur téléphone et que rien ne se passe, fais l'étape 1 <b>depuis un ordinateur</b> (même compte Google), c'est plus fiable. Puis, sur ton téléphone, ouvre l'appli <b>Google Agenda</b> → menu <b>☰</b> → <b>⚙️ Paramètres</b> → touche <b>« NousDeux »</b> → active <b>« Synchroniser »</b>.</li>
        <li>Un agenda <b>« NousDeux »</b> apparaît dans ton Google Agenda. 🎉</li>
      </ol>
      <details><summary>Le bouton ne marche pas ? Méthode manuelle (sur ordinateur)</summary>
        <ol class="steps">
          <li>Copie ton lien personnel : ${copyBtn(feed)}</li>
          <li>Sur un ordinateur, ouvre <b>calendar.google.com</b>.</li>
          <li>À gauche, à côté de <b>« Autres agendas »</b>, clique sur <b>+</b> → <b>« À partir de l'URL »</b>.</li>
          <li>Colle le lien → <b>« Ajouter l'agenda »</b>. Puis fais l'étape 2 ci-dessus sur ton téléphone.</li>
        </ol></details>
      <p class="hint">⏱️ Google relit ce type d'agenda <b>à son rythme</b> : un changement peut mettre plusieurs heures (parfois jusqu'à 24 h) à apparaître. Pour le temps réel, ce sont NousDeux et ses notifications qui prennent le relais.</p>`;

  const partB = ios ? `
      <ol class="steps">
        <li>Ouvre l'app <b>Calendrier</b> → <b>Calendriers</b> (en bas).</li>
        <li>Touche le <b>ⓘ</b> à côté du calendrier <b>iCloud</b> que tu veux afficher.</li>
        <li>Active <b>« Calendrier public »</b>, puis touche <b>« Partager le lien »</b> → <b>« Copier »</b>.</li>
        <li>Colle le lien dans la case ci-dessous et appuie sur <b>Enregistrer</b>.</li>
      </ol>
      <p class="hint">🔐 « Public » veut dire : toute personne qui possède ce lien peut lire ce calendrier. Le lien est long et introuvable tant que tu ne le diffuses pas. Astuce : crée un calendrier iCloud à part (ex. « Perso ») et ne rends public que celui-là.</p>`
    : `
      <ol class="steps">
        <li>Sur un <b>ordinateur</b>, ouvre <b>calendar.google.com</b>. (Sur le téléphone : Chrome → menu ⋮ → coche <b>« Version pour ordinateur »</b>.)</li>
        <li>Clique sur la roue <b>⚙️</b> en haut à droite → <b>Paramètres</b>.</li>
        <li>À gauche, sous <b>« Paramètres de mes agendas »</b>, clique sur <b>ton nom</b>.</li>
        <li>Descends jusqu'à <b>« Intégrer l'agenda »</b>, puis <b>« Adresse secrète au format iCal »</b> → icône <b>copier</b>.</li>
        <li>Colle le lien dans la case ci-dessous et appuie sur <b>Enregistrer</b>.</li>
      </ol>
      <p class="hint">🔐 Prends bien l'adresse <b>secrète</b> (pas l'« adresse publique »). Ne la donne à personne d'autre : elle permet de lire ton agenda.</p>`;

  const html = `
    <div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><h1>Connecter mes agendas</h1></div></div>
    <div class="card intro">
      <p>Imagine <b>deux tuyaux</b> entre NousDeux et l'agenda de ton téléphone :</p>
      <div class="pipes"><div><b>①</b> NousDeux <span>→</span> ton agenda</div><div><b>②</b> Ton agenda <span>→</span> NousDeux</div></div>
      <p class="hint">Tu peux brancher l'un, l'autre ou les deux. Chacun le fait sur son propre téléphone.</p>
    </div>
    <div class="chips">
      <button data-pf="android" class="${!ios ? "on" : ""}">🤖 Android</button>
      <button data-pf="ios" class="${ios ? "on" : ""}">🍏 iPhone</button>
    </div>
    ${!C.loaded ? `<div class="card"><div class="empty">Vérification du connecteur…</div></div>`
      : !C.connector && !api.demo ? install
      : `<div class="ok-line">✅ Connecteur d'agendas installé</div>`}

    <div class="group-title">① Voir NousDeux dans ${ios ? "le Calendrier de l'iPhone" : "Google Agenda"}</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Ce que tu verras : <b>💞</b> les événements « nous deux », <b>[${esc(other)}]</b> ceux de ${esc(other)}, tes événements à toi, et <b>✅</b> tes tâches qui ont une échéance. C'est en <b>lecture seule</b> : pour modifier, passe par NousDeux.</p>
      ${partA}
    </div>

    <div class="group-title">② Voir ${ios ? "ton calendrier iPhone (iCloud)" : "ton Google Agenda"} dans NousDeux</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Tes rendez-vous perso apparaîtront en <b>pointillés 🔒</b> dans l'agenda de NousDeux, pour que ${esc(other)} voie quand tu es pris.</p>
      ${partB}
      <label class="f">Lien de mon agenda</label>
      <input id="ics" type="url" inputmode="url" autocomplete="off" placeholder="${ios ? "webcal://p00-caldav.icloud.com/…" : "https://calendar.google.com/calendar/ical/…/basic.ics"}" value="${esc(link?.ics_url || "")}">
      <div class="switch"><span>💞 C'est un agenda commun à nous deux<br><small class="hint">Par exemple un Google Agenda que vous remplissez tous les deux : ses événements apparaissent en « Nous deux », visibles en entier par vous deux, et pas comme les tiens. Si vous le branchez chacun, il ne s'affiche qu'une fois.</small></span><input type="checkbox" id="shared" ${link?.ics_shared ? "checked" : ""}></div>
      <div class="switch" id="busy-row" ${link?.ics_shared ? 'style="opacity:.45"' : ""}><span>Ne montrer que « Occupé » à ${esc(other)}<br><small class="hint">Les titres de tes rendez-vous restent privés.</small></span><input type="checkbox" id="busy" ${link?.busy_only ? "checked" : ""} ${link?.ics_shared ? "disabled" : ""}></div>
      ${status}
      <button class="btn" id="save-ics" ${!ready ? "disabled" : ""}>Enregistrer et importer</button>
      ${link?.ics_url ? `<button class="btn ghost" id="resync">🔄 Réimporter maintenant</button><button class="btn danger" id="unlink">Déconnecter mon agenda</button>` : ""}
    </div>

    <div class="group-title">Questions fréquentes</div>
    <div class="card faq">
      <details><summary>Est-ce que ${esc(other)} voit mon agenda perso en entier ?</summary><p>Seulement les événements des 2 dernières semaines et des 6 prochains mois. Et si tu actives « Ne montrer que Occupé », juste des créneaux « Occupé » sans titre ni lieu.</p></details>
      <details><summary>Je modifie un rendez-vous dans Google / iPhone, quand le voit-on dans NousDeux ?</summary><p>En général dans la minute : NousDeux relit ton agenda chaque minute et t'envoie une notification pour chaque nouvel événement. Google peut parfois mettre quelques minutes de plus à publier le changement.</p></details>
      <details><summary>Je modifie un événement dans NousDeux, quand le voit-on dans mon agenda ?</summary><p>${ios ? "L'iPhone actualise régulièrement de lui-même ; tu peux forcer en tirant la liste des calendriers vers le bas." : "Google décide seul du moment : en général quelques heures, parfois jusqu'à 24 h."} Les notifications NousDeux, elles, sont instantanées.</p></details>
      <details><summary>Comment arrêter ?</summary><p>① ${ios ? "Calendrier → Calendriers → ⓘ à côté de « NousDeux » → Supprimer le calendrier." : "Google Agenda (web) → ⚙️ Paramètres → « NousDeux » → Se désabonner."} ② Bouton « Déconnecter mon agenda » ci-dessus.</p></details>
      <details><summary>Mon lien a fuité, que faire ?</summary><p>${ios ? "Désactive puis réactive « Calendrier public » : l'iPhone crée un nouveau lien." : "Dans Google Agenda → Paramètres → ton agenda → « Réinitialiser » l'adresse secrète."} Colle ensuite le nouveau lien ici.</p></details>
    </div>`;

  return {
    html, mount(root) {
      $$("[data-pf]", root).forEach((b) => (b.onclick = () => { C.platform = b.dataset.pf; render(); }));
      $$("[data-copy]", root).forEach((b) => (b.onclick = () => {
        if (!ready && !b.dataset.copy.startsWith(FN_NAME)) return toast("Installe d'abord le connecteur (encadré ci-dessus).");
        navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Copié ✅"), () => toast("Copie impossible : appuie longuement pour sélectionner."));
      }));
      $$("[data-need]", root).forEach((a) => a.addEventListener("click", (e) => {
        if (!ready) { e.preventDefault(); toast("Installe d'abord le connecteur (encadré ci-dessus)."); }
        else if (api.demo) { e.preventDefault(); toast("🧪 En mode démo, ce bouton ouvrirait " + (ios ? "le Calendrier de l'iPhone" : "Google Agenda") + " pour s'abonner."); }
      }));
      $("#recheck", root)?.addEventListener("click", () => { C.loaded = false; render(); loadCal(true); });
      const doSync = async (msg) => {
        const l = await safe(() => api.syncNow(C.link.feed_token));
        if (l) { C.link = l; scheduleReload("external_events"); render(); toast(l.sync_error ? "⚠️ Import impossible : voir le message" : msg || `✅ ${l.event_count ?? 0} événement(s) importé(s)`); }
      };
      $("#save-ics", root)?.addEventListener("click", async (e) => {
        const v = $("#ics", root).value.trim();
        if (!/^(https?|webcal):\/\//i.test(v)) return toast("⚠️ Colle un lien qui commence par https:// ou webcal://");
        e.target.disabled = true; e.target.textContent = "Import en cours…";
        const sh = $("#shared", root).checked, busy = !sh && $("#busy", root).checked;
        await safe(() => api.saveCalendarLink({ ics_url: v, busy_only: busy, ics_shared: sh, synced_at: null, sync_error: null }));
        C.link = { ...C.link, ics_url: v, busy_only: busy, ics_shared: sh, synced_at: null };
        await doSync();
      });
      $("#shared", root).onchange = async (e) => {
        const sh = e.target.checked;
        $("#busy", root).disabled = sh; $("#busy-row", root).style.opacity = sh ? ".45" : "";
        if (C.link?.ics_url) { await safe(() => api.saveCalendarLink({ ics_shared: sh, busy_only: sh ? false : C.link.busy_only })); C.link.ics_shared = sh; if (sh) C.link.busy_only = false; await doSync(sh ? "💞 Agenda commun : affiché en « Nous deux »" : "Réglage enregistré ✅"); }
      };
      $("#busy", root).onchange = async (e) => { if (C.link?.ics_url) { await safe(() => api.saveCalendarLink({ busy_only: e.target.checked })); C.link.busy_only = e.target.checked; await doSync("Réglage enregistré ✅"); } };
      $("#resync", root)?.addEventListener("click", () => doSync());
      $("#unlink", root)?.addEventListener("click", async () => {
        if (!confirm("Ne plus afficher ton agenda perso dans NousDeux ?")) return;
        await safe(() => api.saveCalendarLink({ ics_url: null, synced_at: null, sync_error: null, event_count: null }));
        const mine = (S.external_events || []).filter((x) => x.profile_id === S.me.id).map((x) => x.id);
        if (mine.length) await safe(() => api.remove("external_events", mine));
        C.link = { ...C.link, ics_url: null, synced_at: null, sync_error: null };
        render(); toast("Agenda déconnecté");
      });
    },
  };
}

