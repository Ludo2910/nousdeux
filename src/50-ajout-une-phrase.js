/* ------------------------------------------------------------------ */
/* v4.12 : ajout « en une phrase » — l'appli devine événement, tâche ou courses */
/* ------------------------------------------------------------------ */
const QA_JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const QA_MOIS = ["janv", "fevr", "mars", "avr", "mai", "juin", "juil", "aout", "sept", "oct", "nov", "dec"];
const QA_VERBES = /^(appeler|rappeler|acheter|payer|envoyer|prendre|reserver|faire|nettoyer|ranger|reparer|remplir|chercher|aller chercher|deposer|recuperer|penser a|ne pas oublier|contacter|ecrire|commander|preparer|laver|changer|verifier|inscrire|resilier|renouveler|imprimer|sortir|trier|vider|passer|regler|demander|repondre|signer|scanner|poster|rendre|ramener|emmener|planter|tondre|arroser|organiser|telephoner|relancer|finir|terminer|installer|monter|demonter|jeter|donner|vendre|rembourser|declarer|mettre)\b/;
function qaProducts(text) {
  // « pain lait œufs » → 3 produits connus ; « pain, jambon de pays » → liste séparée par des virgules
  const t = text.replace(/^(courses?|a acheter|acheter)\s*:?\s*/i, "");
  if (/[,;\n+]| et /.test(t)) return t.split(/\s*(?:[,;\n+]| et )\s*/).map((x) => x.trim()).filter(Boolean).map(fixName);
  const w = normProd(t).split(" ").filter((x) => x && !["du", "de", "des", "le", "la", "les", "un", "une", "d"].includes(x));
  const out = [];
  for (let i = 0; i < w.length; ) {
    let hit = null;
    for (let n = Math.min(4, w.length - i); n >= 1 && !hit; n--) {
      const k = w.slice(i, i + n).join(" ");
      const p = PROD_MAP.get(k) || PROD.find((q) => singKey(q.k) === singKey(k)) || (PROD_ALIAS[k] && { n: PROD_ALIAS[k] });
      if (p) hit = { n: p.n, len: n };
    }
    if (!hit) return null;
    out.push(hit.n); i += hit.len;
  }
  return out.length ? out : null;
}
function qaParse(raw) {
  const text = raw.trim(); if (!text) return null;
  // « 15/12 » ou « 15.12.2026 » : on protège la date avant de simplifier le texte
  const t2 = text.replace(/[’']/g, " ").replace(/(^|\s)(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?(?=\s|$|,)/g, (_, sp, a, b, c) => `${sp}dt${a}x${b}${c ? "x" + c : ""}`);
  let n = " " + normProd(t2) + " ", date = null, time = null;
  const today = startOfDay(new Date());
  const cut = (re) => { n = n.replace(re, " "); };
  // l'heure : 14h, 14h30, 14:30, midi
  let m = n.match(/ (?:a |vers )?(\d{1,2})\s*(?:h|:)\s*(\d{2})? /);
  if (m && +m[1] < 24) { time = `${String(+m[1]).padStart(2, "0")}:${m[2] || "00"}`; cut(m[0]); }
  else if (/ (a )?midi /.test(n)) { time = "12:00"; cut(/ (a )?midi /); }
  if (/ ce soir /.test(n)) { date = today; if (!time) time = "19:00"; cut(/ ce soir /); }
  if (/ ce matin /.test(n)) { date = today; if (!time) time = "09:00"; cut(/ ce matin /); }
  // le jour
  if (/ apres demain /.test(n)) { date = addDays(today, 2); cut(/ apres demain /); }
  else if (/ demain /.test(n)) { date = addDays(today, 1); cut(/ demain /); }
  else if (/ aujourd ?hui /.test(n)) { date = today; cut(/ aujourd ?hui /); }
  if (!date && (m = n.match(/ dans (\d+) (jours?|semaines?) /))) { date = addDays(today, +m[1] * (m[2].startsWith("semaine") ? 7 : 1)); cut(m[0]); }
  if (!date && / (la )?semaine prochaine /.test(n)) { date = addDays(mondayOf(today), 7); cut(/ (la )?semaine prochaine /); }
  if (!date && (m = n.match(/ (?:le )?dt(\d{1,2})x(\d{1,2})(?:x(\d{2,4}))? /))) {
    let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
    let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < today) d = new Date(y + 1, +m[2] - 1, +m[1]);
    date = d; cut(m[0]);
  }
  if (!date && (m = n.match(/ (?:le )?(\d{1,2}) (janv\w*|fevr\w*|mars|avr\w*|mai|juin|juil\w*|aout|sept\w*|oct\w*|nov\w*|dec\w*)(?: (\d{4}))? /))) {
    const mo = QA_MOIS.findIndex((x) => m[2].startsWith(x)); let y = m[3] ? +m[3] : today.getFullYear();
    let d = new Date(y, mo, +m[1]); if (!m[3] && d < today) d = new Date(y + 1, mo, +m[1]);
    date = d; cut(m[0]);
  }
  if (!date && (m = n.match(/ (?:ce |le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)( prochain)? /))) {
    const dow = QA_JOURS.indexOf(m[1]); let k = (dow - today.getDay() + 7) % 7; if (k === 0) k = 7;
    date = addDays(today, k); cut(m[0]);
  }
  if (!date && (m = n.match(/ le (\d{1,2}) /)) && +m[1] >= 1 && +m[1] <= 31) {
    let d = new Date(today.getFullYear(), today.getMonth(), +m[1]); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, +m[1]);
    date = d; cut(m[0]);
  }
  // « samedi soir », « jeudi matin », « mardi aprem » (sans heure précise)
  if (/ soir /.test(n)) { if (!time) time = "19:00"; cut(/ soir /); }
  if (/ matin /.test(n)) { if (!time) time = "09:00"; cut(/ matin /); }
  if (/ (aprem|apres midi) /.test(n)) { if (!time) time = "14:00"; cut(/ (aprem|apres midi) /); }
  if (time && !date) date = today; // « 18h piscine » = aujourd'hui
  // pour qui
  let owner = "auto";
  const pn = S.partner ? normProd(S.partner.display_name) : null;
  if (pn && new RegExp(` pour ${pn} `).test(n)) { owner = S.partner.id; cut(new RegExp(` pour ${pn} `)); }
  else if (/ pour moi /.test(n)) { owner = S.me.id; cut(/ pour moi /); }
  else if (/ (pour )?(nous( deux)?|ensemble) /.test(n)) { owner = null; cut(/ (pour )?(nous( deux)?|ensemble) /); }
  // le titre : on retire du texte d'origine les mots consommés, en gardant majuscules et accents
  const keep = new Set(n.trim().split(" ").filter(Boolean));
  let title = text.split(/\s+/).filter((w) => keep.has(normProd(w.replace(/[’']/g, " ")).split(" ")[0]) || /[^\p{L}\p{N}]/u.test(w) && keep.has(normProd(w))).join(" ").replace(/\s+(a|à|le|pour)$/i, "").trim();
  if (!title) title = text;
  title = title.charAt(0).toUpperCase() + title.slice(1);
  const nt = normProd(text);
  let type;
  if (/^(courses?|a acheter|acheter)\b/.test(nt) && !date) type = "shop";
  else if (/^(tache|todo|a faire)\b/.test(nt)) { type = "task"; title = title.replace(/^(tâche|tache|todo|à faire|a faire)\s*:?\s*/i, ""); }
  else if (QA_VERBES.test(nt)) type = "task";
  else if (date) type = "event";
  else type = qaProducts(text) ? "shop" : "task";
  const items = qaProducts(text) || text.replace(/^(courses?|à acheter|a acheter|acheter)\s*:?\s*/i, "").split(/\s*[,;\n]\s*/).filter(Boolean).map(fixName);
  return { type, title: title.charAt(0).toUpperCase() + title.slice(1), date, time, owner, items };
}
const fmtQA = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const qaH = (t) => { const [h, m] = t.split(":"); return `${+h}h${m === "00" ? "" : m}`; };
function qaPreview(q) {
  if (!q) return "";
  const who = (o, def) => { const v = o === "auto" ? def : o; return v === null ? "Nous deux" : v === S.me.id ? "Moi" : personName(v); };
  if (q.type === "shop") return `<b>🛒 ${q.items.length} course${q.items.length > 1 ? "s" : ""}</b><span>${esc(q.items.join(" · "))}</span>`;
  const when = q.date ? `${fmtQA.format(q.date)}${q.time ? " · " + qaH(q.time) : q.type === "event" ? " · toute la journée" : ""}` : q.type === "event" ? "aujourd'hui · toute la journée" : "sans date";
  return q.type === "event" ? `<b>📅 Événement</b><span>${esc(q.title)} · ${esc(when)} · ${esc(who(q.owner, null))}</span>`
    : `<b>📝 Tâche</b><span>${esc(q.title)} · ${esc(when)} · ${esc(who(q.owner, S.me.id))}</span>`;
}
async function qaSave(q) {
  if (q.type === "shop") {
    const lid = S.listId || [...S.shopping_lists].sort((a, c) => a.position - c.position)[0]?.id;
    if (!lid) return toast("Crée d'abord une liste de courses");
    for (const name of q.items) { bumpFrequent(name); await safe(() => api.insert("shopping_items", { household_id: S.household.id, list_id: lid, name, qty: null, category: guessRayon(name), checked: false })); }
    return toast(`🛒 ${q.items.length > 1 ? q.items.length + " courses ajoutées" : q.items[0] + " ajouté aux courses"}`);
  }
  const d = q.date || startOfDay(new Date());
  if (q.type === "event") {
    const allDay = !q.time;
    const row = { household_id: S.household.id, title: q.title, start_at: fromInputs(ymd(d), q.time || "08:00"), end_at: null, all_day: allDay, owner_id: q.owner === "auto" ? null : q.owner, location: null, notes: null, reminded: false, countdown: false,
      remind_minutes: allDay ? null : (S.me.remind_default ?? null) };
    return safe(() => api.insert("events", row), `📅 ${q.title} · ${fmtQA.format(d)}${q.time ? " " + qaH(q.time) : ""}`);
  }
  const row = { household_id: S.household.id, title: q.title, assignee_id: q.owner === "auto" ? S.me.id : q.owner, due_at: q.date ? fromInputs(ymd(q.date), q.time) : null, priority: 1, recurrence: "none", rec_interval: 1, notes: null, remind_sent: false, category: null, done: false };
  return safe(() => api.insert("tasks", row), `📝 Tâche ajoutée${q.date ? " · " + fmtQA.format(q.date) : ""}`);
}
function quickHTML() {
  return `<div class="qa"><div class="qa-in"><span>✨</span><input id="qa-text" autocomplete="off" enterkeyhint="done" placeholder="Ex : dentiste Côme jeudi 14h · pain lait œufs · appeler le garage demain"></div>
    <div class="qa-prev" id="qa-prev" hidden></div>
    <div class="qa-types" id="qa-types" hidden><button type="button" data-qt="event">📅 Événement</button><button type="button" data-qt="task">📝 Tâche</button><button type="button" data-qt="shop">🛒 Courses</button><button type="button" class="qa-go" id="qa-go">Ajouter</button></div></div>`;
}
function bindQuick(root, done) {
  const inp = $("#qa-text", root), prev = $("#qa-prev", root), types = $("#qa-types", root);
  let q = null, forced = null;
  const upd = () => {
    q = qaParse(inp.value); if (q && forced) q.type = forced;
    prev.hidden = types.hidden = !q; prev.innerHTML = qaPreview(q);
    $$("[data-qt]", root).forEach((b) => b.classList.toggle("on", q && b.dataset.qt === q.type));
  };
  inp.addEventListener("input", () => { forced = null; upd(); });
  $$("[data-qt]", root).forEach((b) => (b.onclick = () => { forced = b.dataset.qt; upd(); inp.focus(); }));
  const go = async () => { if (!q) return; const x = q; inp.value = ""; forced = null; upd(); done?.(); await qaSave(x); };
  $("#qa-go", root).onclick = go;
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
}
function addSheet() {
  const opts = [["ev", "cal", "Événement", "#FF3B30"], ["task", "check", "Tâche", "#0A84FF"], ["shop", "cart", "Course", "#34C759"], ["mot", "note", "Message", "#30B0C7"], ["sante", "health", "Rappel santé", "#FF2D55"], ["recette", "book", "Recette", "#FF9500"]];
  openSheet(`<h3>Ajouter</h3>${quickHTML()}<p class="hint qa-or">ou choisis :</p><div class="apps in sheet-apps">${opts.map(([k, i, l, c]) => `<button class="app" data-add="${k}"><span class="app-ic" style="background:${c}">${icon(i, 28, 2)}</span><span class="app-l dark">${l}</span></button>`).join("")}</div>`, (r) => {
    bindQuick(r, closeSheet); setTimeout(() => $("#qa-text", r)?.focus(), 200);
    $$("[data-add]", r).forEach((b) => (b.onclick = () => {
      const k = b.dataset.add; closeSheet();
      setTimeout(() => {
        if (k === "ev") eventSheet(null);
        else if (k === "task") taskSheet(null);
        else if (k === "shop") { location.hash = "courses"; setTimeout(() => $("#add-item")?.focus(), 80); }
        else if (k === "mot") { location.hash = "mots"; setTimeout(() => $("#note")?.focus(), 100); }
        else if (k === "sante") { location.hash = "sante"; setTimeout(() => $("#h-add")?.click(), 150); }
        else if (k === "recette") { location.hash = "recettes"; setTimeout(() => $("#rc-new")?.click(), 150); }
      }, 220);
    }));
  });
}
function wallSheet() {
  const cur = store.get(WALL_KEY, "aurore");
  openSheet(`<h3>Fond d'écran</h3>
    <div class="walls">${Object.entries(WALLS).map(([k, g]) => `<button data-w="${k}" class="${cur === k ? "on" : ""}" style="background:${g}" aria-label="${k}"></button>`).join("")}
    <button data-w="photo" class="photo ${cur.startsWith("data:") ? "on" : ""}">${icon("image", 26, 2)}<small>Ma photo</small></button></div>
    <p class="hint">Le fond d'écran reste sur cet appareil : chacun choisit le sien.</p>`, (r) => {
    $$("[data-w]", r).forEach((b) => (b.onclick = async () => {
      if (b.dataset.w === "photo") {
        const p = await pickImage(1400); if (!p) return;
        try { store.set(WALL_KEY, p.preview.replace("image/jpeg;base64", "image/jpeg;base64")); } catch { return toast("Photo trop lourde pour être gardée"); }
      } else store.set(WALL_KEY, b.dataset.w);
      closeSheet(); render();
    }));
  });
}

/* ---------- Plus ---------- */
function viewPlus() {
  const unread = unreadNotes();
  const wishes = (S.wishes || []).filter((w) => !w.done).length;
  const house = S.tasks.filter((t) => t.category === "maison" && !t.done).length;
  const vault = (S.vault_items || []).length;
  const soon = visibleDates().filter((d) => daysUntil(nextOcc(d)) <= 14).length;
  const TILE_COLOR = { mots: "#D9542F", moments: "#5B4FE0", maison: "#2E9E62", coffre: "#8E8E93", agendas: "#1E7BE6", raccourcis: "#0A84FF", recherche: "#636366", activite: "#FF9500", listes: "#34C759", sauvegarde: "#5856D6", notifications: "#FF3B30", reglages: "#8E8E93", planning: "#1E7BE6", enfants: "#F59F00", sante: "#FF2D55", recettes: "#FF9500" };
  const tile = (href, _e, title, sub, badge) => `<a class="tile" href="#${href}"><span class="ic" style="background:${TILE_COLOR[href] || "#8E8E93"}">${icon(ROUTE_ICON[href] || "dots", 18, 2.1)}</span><span class="tx"><b>${title}</b><small>${sub}</small></span>${badge ? `<i class="badge">${badge}</i>` : ""}<span class="chev">${icon("chev", 16, 2.2)}</span></a>`;
  return {
    html: `<div class="top"><h1>Plus</h1></div>
      <div class="tiles">
        ${tile("planning", "", "Planning", "Qui est où, départs et retours")}
        ${tile("enfants", "👶", "Enfants", kids().length ? kids().map((k) => k.name).join(", ") : "Garde, journal, santé, souvenirs")}
        ${tile("sante", "🩺", "Santé", (() => { const n = (S.health_items || []).filter((x) => !x.done_date && x.due_date && daysTo(x.due_date) <= 30).length; return n ? `${n} rappel${n > 1 ? "s" : ""} dans les 30 jours` : "Vaccins, rappels, documents"; })())}
        ${tile("recettes", "📖", "Recettes", (S.recipes || []).length ? `${S.recipes.length} recette${S.recipes.length > 1 ? "s" : ""}` : "Nos plats, avec photos")}
        ${tile("mots", "💌", "Petits mots", unread ? `${unread} non lu${unread > 1 ? "s" : ""}` : "Le tableau du frigo", unread)}
        ${tile("moments", "💞", "Moments à deux", `${wishes} envie${wishes > 1 ? "s" : ""}${soon ? ` · ${soon} date${soon > 1 ? "s" : ""} proche${soon > 1 ? "s" : ""}` : ""}`)}
        ${tile("maison", "🏠", "Rappels maison", `${house} rappel${house > 1 ? "s" : ""}`)}
        ${tile("coffre", "🗂️", "Coffre à infos", `${vault} fiche${vault > 1 ? "s" : ""}`)}
        ${tile("agendas", "📅", "Google & Apple", "Connecter vos agendas")}
        ${tile("raccourcis", "📲", "Raccourcis", "Écran d'accueil")}
        ${tile("recherche", "🔎", "Rechercher", "Dans toute l'appli")}
        ${tile("activite", "📰", "Fil d'activité", "Qui a fait quoi")}
        ${tile("listes", "📋", "Listes modèles", "Valise, vacances…")}
        ${tile("sauvegarde", "💾", "Sauvegarde", backupLabel(), backupLate() ? "!" : 0)}
        ${tile("notifications", "🔔", "Notifications", notifSummary())}
        ${tile("reglages", "⚙️", "Réglages", "Profil, apparence")}
      </div>`,
  };
}

/* ---------- Petits mots ---------- */
S.revealedNotes = new Set();
function viewNotes() {
  const notes = [...(S.love_notes || [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-60);
  const quick = ["Je t'aime", "Bonne journée", "Pense au pain", "Je rentre tard", "Merci", "Tu me manques"];
  const other = S.partner?.display_name || "l'autre";
  const photos = [...(S.love_notes || [])].filter((n) => n.photo && !(n.hidden && n.from_id !== S.me.id && !S.revealedNotes.has(n.id))).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let lastDay = "";
  const fmtT = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const bubbles = notes.map((n) => {
    const mine = n.from_id === S.me.id;
    const d = new Date(n.created_at);
    const dayLbl = sameDay(n.created_at, new Date()) ? "Aujourd'hui" : sameDay(n.created_at, addDays(new Date(), -1)) ? "Hier" : fmtDay.format(d);
    const stamp = dayLbl !== lastDay ? `<div class="stamp-day">${esc(dayLbl)}</div>` : "";
    lastDay = dayLbl;
    const locked = n.hidden && !mine && !S.revealedNotes.has(n.id);
    const body = locked
      ? `<div class="bubble them secret"><div class="sl">${icon("lock", 17, 2)} Mot secret</div><div class="blur"></div><button class="reveal" data-reveal="${n.id}">Découvrir</button></div>`
      : `${n.photo ? `<button class="chat-ph ${mine ? "me" : "them"}" data-view="${esc(n.photo)}"><img data-photo="${esc(n.photo)}" alt="Photo" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button>` : ""}${n.body ? `<div class="bubble ${mine ? "me" : "them"} ${!mine && !n.read_at ? "new" : ""}">${esc(n.body)}</div>` : ""}`;
    return `${stamp}<div class="msg ${mine ? "me" : "them"}" data-note="${n.id}">${body}
      <div class="msg-meta">${esc(fmtT.format(d))}${n.hidden ? ` · ${icon("lock", 12, 2.2)} secret` : ""}${mine && n.read_at ? " · Lu" : ""}${n.hidden && !mine && !locked ? ` · <button class="rehide" data-hide="${n.id}">recacher</button>` : ""}
      <button class="x" data-del="${n.id}" aria-label="Effacer ce mot">Effacer</button></div></div>`;
  }).join("");
  return {
    html: `<div class="chat-head"><a class="back-btn" href="#accueil" aria-label="Retour">${icon("chev", 22, 2.2)}</a>${S.partner ? avatar(S.partner, 36) : ""}<div><b>${esc(other)}</b><small>Petits mots · une notification part à chaque mot</small></div>${photos.length ? `<button class="icon-btn ph-tab ${S.notesPhotos ? "on" : ""}" id="ph-tab" aria-label="Nos photos" title="Nos photos">${icon("image", 20, 2)}</button>` : ""}</div>
      ${S.notesPhotos ? `<div class="ph-grid-head"><b>Nos photos</b> · ${photos.length}<button class="link" id="ph-back">Retour au fil</button></div><div class="ph-grid">${photos.map((n) => `<button data-view="${esc(n.photo)}"><img data-photo="${esc(n.photo)}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></button>`).join("")}</div>` : `<div class="chat">${bubbles || `<div class="empty">Aucun petit mot pour l'instant. Lance-toi !</div>`}</div>`}
      <div class="chat-compose" ${S.notesPhotos ? "hidden" : ""}>
        <div class="suggest">${quick.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
        ${S.notePhoto ? `<div class="ph-pending"><img src="${S.notePhoto.preview}" alt=""><span>Photo prête à partir</span><button id="ph-x" aria-label="Retirer la photo">✕</button></div>` : ""}
        <div class="bar2">
          <button class="round" id="ph-add" aria-label="Ajouter une photo" title="Ajouter une photo">${icon("image", 18, 2)}</button>
          <button class="round ${S.noteSecret ? "on" : ""}" id="secret" aria-pressed="${!!S.noteSecret}" aria-label="Mot secret" title="Mot secret : la notification ne montrera pas le texte">${icon("lock", 18, 2)}</button>
          <textarea id="note" rows="1" maxlength="500" placeholder="${S.noteSecret ? "Mot secret pour " : "Petit mot pour "}${esc(other)}…"></textarea>
          <button class="round send" id="send" aria-label="Envoyer">${icon("send", 18, 2.6)}</button>
        </div>
        <div class="secret-hint" ${S.noteSecret ? "" : "hidden"}>Mot secret : la notification ne montrera pas le texte.</div>
      </div>`,
    mount(root) {
      const ta = $("#note", root);
      if (S.noteDraft) ta.value = S.noteDraft;
      const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; };
      ta.addEventListener("input", () => { S.noteDraft = ta.value; grow(); }); grow();
      const chat = $(".chat", root); if (chat) { chat.scrollTop = chat.scrollHeight; requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight)); }
      $$("[data-q]", root).forEach((b) => (b.onclick = () => { ta.value = (ta.value ? ta.value + " " : "") + b.dataset.q; S.noteDraft = ta.value; grow(); ta.focus(); }));
      $("#send", root).onclick = async () => {
        const body = ta.value.trim(), ph = S.notePhoto;
        if (!body && !ph) return toast("Écris d'abord ton petit mot");
        const hidden = !!S.noteSecret;
        const color = NOTE_COLORS[0];
        let photo = null;
        if (ph) {
          if (!navigator.onLine && !api.demo) return toast("Il faut du réseau pour envoyer une photo");
          const btn = $("#send", root); btn.disabled = true; toast("📷 Envoi de la photo…", "", 4000);
          try { photo = await api.uploadPhoto(ph.blob); } catch (e) { btn.disabled = false; return toast("La photo n'est pas partie : " + (e.message || "erreur"), "err", 4000); }
          PHOTO_URL.set(photo, ph.preview); S.notePhoto = null;
        }
        ta.value = ""; S.noteDraft = "";
        await safe(() => api.insert("love_notes", { household_id: S.household.id, from_id: S.me.id, body, color, hidden, ...(photo ? { photo } : {}) }), api.demo ? null : photo ? "📷 Photo envoyée" : hidden ? "Mot secret envoyé" : "Envoyé");
        if (photo) render();
      };
      $("#ph-add", root).onclick = async () => { const p = await pickImage(); if (p) { S.notePhoto = p; render(); } };
      $("#ph-x", root)?.addEventListener("click", () => { S.notePhoto = null; render(); });
      $("#ph-tab", root)?.addEventListener("click", () => { S.notesPhotos = !S.notesPhotos; render(); });
      $("#ph-back", root)?.addEventListener("click", () => { S.notesPhotos = false; render(); });
      $$("[data-view]", root).forEach((b) => (b.onclick = () => photoViewer(b.dataset.view)));
      loadPhotos(root).then(() => { if (!S.notesPhotos) { const c = $(".chat", root); if (c) c.scrollTop = c.scrollHeight; window.scrollTo(0, document.body.scrollHeight); } });
      $("#secret", root).onclick = (e) => {
        S.noteSecret = !S.noteSecret;
        const b = e.currentTarget; b.classList.toggle("on", S.noteSecret); b.setAttribute("aria-pressed", S.noteSecret);
        $(".secret-hint", root).hidden = !S.noteSecret;
        ta.placeholder = (S.noteSecret ? "Mot secret pour " : "Petit mot pour ") + other + "…";
      };
      $$("[data-reveal]", root).forEach((b) => (b.onclick = () => {
        const n = S.love_notes.find((x) => x.id === b.dataset.reveal);
        S.revealedNotes.add(n.id);
        if (!n.read_at) api.update("love_notes", n.id, { read_at: new Date().toISOString() }).catch(() => {});
        render();
        setTimeout(() => { if (S.revealedNotes.delete(n.id) && route() === "mots") render(); }, 120000);
      }));
      $$("[data-hide]", root).forEach((b) => (b.onclick = () => { S.revealedNotes.delete(b.dataset.hide); render(); }));
      $$("[data-del]", root).forEach((b) => (b.onclick = async () => {
        const n = S.love_notes.find((x) => x.id === b.dataset.del);
        if (!confirm(n?.photo ? "Effacer ce message et sa photo ?" : "Effacer ce petit mot ?")) return;
        await safe(() => api.remove("love_notes", b.dataset.del));
        if (n?.photo && n.from_id === S.me.id) api.removePhoto(n.photo).catch(() => {});
      }));
      const unread = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at && !n.hidden);
      if (unread.length) setTimeout(() => unread.forEach((n) => api.update("love_notes", n.id, { read_at: new Date().toISOString() }).catch(() => {})), 1500);
    },
  };
}

/* ---------- Moments à deux ---------- */
function viewMoments() {
  const tab = S.momentsTab;
  let html = back("Moments à deux") + `<div class="chips"><button data-tab="envies" class="${tab === "envies" ? "on" : ""}">💡 Nos envies</button><button data-tab="dates" class="${tab === "dates" ? "on" : ""}">🎂 Dates importantes</button></div>`;
  if (tab === "envies") {
    const k = S.wishKind;
    const all = (S.wishes || []).filter((w) => k === "all" || w.kind === k);
    const todo = all.filter((w) => !w.done), done = all.filter((w) => w.done);
    const row = (w) => `<div class="row ${w.done ? "done" : ""}">
        <button class="check ${w.done ? "on" : ""}" data-wdone="${w.id}">${w.done ? "✓" : ""}</button>
        <div class="main" data-wedit="${w.id}"><div class="title">${WISH_KIND[w.kind]?.[0] || "✨"} ${esc(w.title)}</div>
          <div class="meta">${w.private_to ? "🔒 Secret · " : ""}${esc(w.notes || "")}${w.created_by !== S.me.id ? ` · idée de ${esc(personName(w.created_by))}` : ""}</div></div>
        ${w.link && /^https?:\/\//i.test(w.link) ? `<a class="mini-btn" href="${esc(w.link)}" target="_blank" rel="noopener">↗</a>` : ""}</div>`;
    html += `<div class="chips">${[["all", "Tout"], ...Object.entries(WISH_KIND).map(([v, [i, l]]) => [v, `${i} ${l}`])].map(([v, l]) => `<button data-wk="${v}" class="${k === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <button class="btn ghost" id="random">🎲 On fait quoi ? (au hasard)</button>
      <div class="card" style="margin-top:14px">${todo.length ? todo.map(row).join("") : `<div class="empty">Aucune envie ici. Ajoute un resto, une sortie, un week-end…</div>`}</div>
      ${done.length ? `<div class="group-title">Déjà fait · ${done.length}</div><div class="card">${done.map(row).join("")}</div>` : ""}
      <p class="hint">🎁 Les <b>idées cadeaux</b> sont secrètes : seule la personne qui les écrit peut les voir.</p>`;
  } else {
    const list = visibleDates().map((d) => ({ d, next: nextOcc(d) })).sort((a, b) => a.next - b.next);
    html += `<div class="card">${list.length ? list.map(({ d, next }) => {
      const n = daysUntil(next);
      return `<div class="row" data-dedit="${d.id}"><div class="time" style="font-size:22px">${SD_ICON[d.kind] || "⭐"}</div>
        <div class="main"><div class="title">${esc(d.title)}</div>
          <div class="meta">${esc(fmtDM.format(next))}${d.year ? ` · ${next.getFullYear() - d.year} ans` : ""} · rappel ${d.remind_days} j avant${d.only_me ? " · 🤫 pour moi seul" : ""}</div></div>
        <span class="chip ${n <= 7 ? "late" : ""}">${inLabel(n)}</span></div>`;
    }).join("") : `<div class="empty">Ajoute vos anniversaires, votre anniversaire de mariage, les fêtes…</div>`}</div>
      <p class="hint">🔔 Vous recevez une notification <b>quelques jours avant</b> (pour prévoir un cadeau), la veille, puis le jour J. Avec « 🤫 pour moi seul », seule la personne qui a créé la date est prévenue : pratique pour l'anniversaire de l'autre !</p>`;
  }
  return {
    html, fab: () => (S.momentsTab === "envies" ? wishSheet(null) : dateSheet(null)),
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { S.momentsTab = b.dataset.tab; render(); }));
      $$("[data-wk]", root).forEach((b) => (b.onclick = () => { S.wishKind = b.dataset.wk; render(); }));
      $$("[data-wdone]", root).forEach((b) => (b.onclick = () => { const w = S.wishes.find((x) => x.id === b.dataset.wdone); safe(() => api.update("wishes", w.id, { done: !w.done }), !w.done ? "✅ Super, c'est fait !" : null); }));
      $$("[data-wedit]", root).forEach((b) => (b.onclick = () => wishSheet(S.wishes.find((x) => x.id === b.dataset.wedit))));
      $$("[data-dedit]", root).forEach((b) => (b.onclick = () => dateSheet(S.special_dates.find((x) => x.id === b.dataset.dedit))));
      $("#random", root)?.addEventListener("click", function pick() {
        const pool = (S.wishes || []).filter((w) => !w.done && w.kind !== "cadeau" && (S.wishKind === "all" || w.kind === S.wishKind));
        if (!pool.length) return toast("Ajoute d'abord quelques envies 😉");
        const w = pool[Math.floor(Math.random() * pool.length)];
        openSheet(`<div class="random"><div class="big">${WISH_KIND[w.kind]?.[0] || "✨"}</div><h3>${esc(w.title)}</h3><p class="hint">${esc(w.notes || "")}</p>
          <button class="btn" id="again">🎲 Une autre idée</button><button class="btn ghost" id="ok">C'est parti !</button></div>`, (r) => {
          $("#again", r).onclick = pick; $("#ok", r).onclick = closeSheet;
        });
      });
    },
  };
}

function wishSheet(w) {
  const isNew = !w;
  openSheet(`<h3>${isNew ? "Nouvelle envie" : "Modifier"}</h3>
    <form id="f">
      <label class="f">Type</label>${segHTML("kind", Object.entries(WISH_KIND).map(([v, [i, l]]) => [v, `${i} ${l.split(" ")[0]}`]), w?.kind || (S.wishKind !== "all" ? S.wishKind : "resto"))}
      <label class="f">Quoi ?</label><input name="title" required value="${esc(w?.title || "")}" placeholder="Ex : Le restaurant italien du centre">
      <label class="f">Détails</label><input name="notes" value="${esc(w?.notes || "")}" placeholder="Facultatif">
      <label class="f">Lien (site, réservation…)</label><input name="link" type="url" value="${esc(w?.link || "")}" placeholder="https://…">
      <div class="switch"><span>🔒 Secret (visible seulement par moi)<br><small class="hint">Idéal pour les idées cadeaux</small></span><input type="checkbox" name="secret" ${w?.private_to ? "checked" : ""}></div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    $('.seg[data-seg="kind"]', root).addEventListener("change", () => { if (isNew) f.secret.checked = segVal(root, "kind") === "cadeau"; });
    if (isNew) { f.secret.checked = segVal(root, "kind") === "cadeau"; setTimeout(() => f.title.focus(), 150); }
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { kind: segVal(root, "kind"), title: f.title.value.trim(), notes: f.notes.value.trim() || null, link: f.link.value.trim() || null, private_to: f.secret.checked ? S.me.id : null };
      if (isNew) await safe(() => api.insert("wishes", { household_id: S.household.id, done: false, ...row }), row.private_to ? "🔒 Ajouté (secret)" : "💡 Ajouté");
      else await safe(() => api.update("wishes", w.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer ?")) { closeSheet(); safe(() => api.remove("wishes", w.id)); } });
  });
}

function dateSheet(d) {
  const isNew = !d;
  const y0 = d?.year || new Date().getFullYear();
  const val = d ? `${y0}-${pad(d.month)}-${pad(d.day)}` : "";
  const presets = [["anniv", "🎂 Anniversaire", ""], ["mariage", "💍 Anniv. de mariage", ""], ["fete", "💘 Saint-Valentin", "02-14"], ["fete", "🎄 Noël", "12-25"]];
  openSheet(`<h3>${isNew ? "Nouvelle date importante" : "Modifier la date"}</h3>
    ${isNew ? `<div class="chips">${presets.map(([k, l, md], i) => `<button type="button" data-p="${i}">${l}</button>`).join("")}</div>` : ""}
    <form id="f">
      <label class="f">Quoi ?</label><input name="title" required value="${esc(d?.title || "")}" placeholder="Ex : Anniversaire de maman">
      <label class="f">Type</label>${segHTML("kind", Object.entries(SD_LABEL).map(([v, l]) => [v, `${SD_ICON[v]} ${l}`]), d?.kind || "anniv")}
      <label class="f">Date</label><input type="date" name="date" required value="${val}">
      <div class="switch"><span>Afficher l'âge / le nombre d'années<br><small class="hint">Utilise l'année de la date ci-dessus</small></span><input type="checkbox" name="withyear" ${d ? (d.year ? "checked" : "") : "checked"}></div>
      <label class="f">Me prévenir</label>
      <select name="remind">${[[1, "1 jour avant"], [3, "3 jours avant"], [7, "1 semaine avant"], [14, "2 semaines avant"], [30, "1 mois avant"]].map(([v, l]) => `<option value="${v}" ${v === (d?.remind_days ?? 7) ? "selected" : ""}>${l}</option>`).join("")}</select>
      <div class="switch"><span>🤫 Rappel seulement pour moi<br><small class="hint">Surprise : l'autre ne reçoit pas la notification</small></span><input type="checkbox" name="onlyme" ${d?.only_me ? "checked" : ""}></div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    $$("[data-p]", root).forEach((b) => (b.onclick = () => {
      const [k, l, md] = presets[b.dataset.p];
      f.title.value = l.replace(/^\S+\s/, "") + (k === "anniv" ? " de " : "");
      $$(`.seg[data-seg="kind"] button`, root).forEach((x) => x.classList.toggle("on", x.dataset.v === k));
      if (md) { f.date.value = `${new Date().getFullYear()}-${md}`; f.withyear.checked = false; }
      f.title.focus();
    }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const [yy, mm, dd] = f.date.value.split("-").map(Number);
      const row = { title: f.title.value.trim(), kind: segVal(root, "kind"), month: mm, day: dd, year: f.withyear.checked ? yy : null, remind_days: Number(f.remind.value), only_me: f.onlyme.checked };
      closeSheet();
      if (isNew) await safe(() => api.insert("special_dates", { household_id: S.household.id, ...row }), "🎂 Date ajoutée");
      else await safe(() => api.update("special_dates", d.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer cette date ?")) { closeSheet(); safe(() => api.remove("special_dates", d.id)); } });
  });
}

/* ---------- Rappels maison ---------- */
const HOUSE_PRESETS = [
  ["🌬️", "Nettoyer les filtres de la VMC", "monthly", 6], ["🔥", "Entretien de la chaudière / pompe à chaleur", "yearly", 1],
  ["☕", "Détartrer la cafetière et la bouilloire", "monthly", 1], ["🍽️", "Nettoyer le filtre du lave-vaisselle", "monthly", 1],
  ["🧺", "Nettoyer le filtre du lave-linge", "monthly", 3], ["🚨", "Tester les détecteurs de fumée", "monthly", 6],
  ["❄️", "Nettoyer le frigo et le congélateur", "monthly", 6], ["♨️", "Purger les radiateurs", "yearly", 1],
  ["🍂", "Nettoyer les gouttières", "yearly", 1], ["🌿", "Tailler la haie", "monthly", 6],
  ["🚗", "Révision de la voiture", "yearly", 1], ["🛏️", "Retourner le matelas", "monthly", 6],
];
function viewHouse() {
  const list = S.tasks.filter((t) => t.category === "maison" && !t.done).sort((a, b) => (a.due_at || "9").localeCompare(b.due_at || "9"));
  const have = new Set(list.map((t) => t.title.toLowerCase()));
  const presets = HOUSE_PRESETS.filter((p) => !have.has(p[1].toLowerCase()));
  return {
    html: `${back("Rappels maison", "L'entretien qui revient, sans y penser")}
      <div class="card">${list.length ? list.map(taskRow).join("") : `<div class="empty">Aucun rappel. Choisis-en dans la liste ci-dessous 👇</div>`}</div>
      <p class="hint">Quand tu coches un rappel, il repart automatiquement pour la fois suivante (ex. dans 6 mois). Une notification arrive le jour venu.</p>
      ${presets.length ? `<div class="group-title">Ajouter en 1 clic</div><div class="presets">${presets.map((p, i) => `<button data-hp="${HOUSE_PRESETS.indexOf(p)}"><span>${p[0]}</span><b>${esc(p[1])}</b><small>${esc(recLabel(p[2], p[3]))}</small></button>`).join("")}</div>` : ""}`,
    fab: () => taskSheet(null, { category: "maison", recurrence: "monthly", rec_interval: 1 }),
    mount(root) {
      bindRows(root);
      $$("[data-hp]", root).forEach((b) => (b.onclick = () => {
        const [, title, rec, n] = HOUSE_PRESETS[b.dataset.hp];
        taskSheet(null, { title, recurrence: rec, rec_interval: n, category: "maison", due_at: fromInputs(ymd(addDays(new Date(), 7)), null) });
      }));
    },
  };
}

/* ---------- Coffre à infos ---------- */
function viewVault() {
  const c = S.vaultCat;
  const items = (S.vault_items || []).filter((v) => c === "all" || v.category === c).sort((a, b) => a.title.localeCompare(b.title, "fr"));
  const card = (v) => {
    const n = v.expires_on ? daysUntil(dateFromYMD(v.expires_on)) : null;
    return `<div class="card vault" data-search="${esc((v.title + " " + (v.content || "")).toLowerCase())}">
      <div class="vault-head" data-vedit="${v.id}"><span class="ic">${VAULT_CAT[v.category]?.[0] || "📌"}</span><b>${esc(v.title)}</b><span class="mini-btn">✏️</span></div>
      ${v.content ? `<div class="vault-body">${esc(v.content)}</div>` : ""}
      <div class="vault-foot">${v.expires_on ? `<span class="chip ${n <= 30 ? "late" : ""}">⏳ ${n < 0 ? "Expiré le" : "Expire le"} ${esc(fmtDMY.format(dateFromYMD(v.expires_on)))}</span>` : "<span></span>"}
        ${v.content ? `<button class="mini-btn" data-vcopy="${v.id}">📋 Copier</button>` : ""}</div></div>`;
  };
  return {
    html: `${back("Coffre à infos", "Tout ce qu'on cherche toujours au mauvais moment")}
      <input id="vq" type="search" placeholder="🔎 Rechercher (wifi, plombier, assurance…)" style="margin-bottom:10px">
      <div class="chips">${[["all", "Tout"], ...Object.entries(VAULT_CAT).map(([v, [i, l]]) => [v, `${i} ${l}`])].map(([v, l]) => `<button data-vc="${v}" class="${c === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${items.length ? items.map(card).join("") : `<div class="card"><div class="empty">Rien ici pour l'instant. Appuie sur + pour ajouter une fiche.</div></div>`}
      <p class="hint">⚠️ N'enregistre pas ici de <b>codes de carte bancaire</b>, de numéros de compte ni de mots de passe importants : un vrai gestionnaire de mots de passe est fait pour ça.</p>`,
    fab: () => vaultSheet(null),
    mount(root) {
      $$("[data-vc]", root).forEach((b) => (b.onclick = () => { S.vaultCat = b.dataset.vc; render(); }));
      $("#vq", root).oninput = (e) => { const q = e.target.value.trim().toLowerCase(); $$(".vault", root).forEach((el) => (el.style.display = !q || el.dataset.search.includes(q) ? "" : "none")); };
      $$("[data-vedit]", root).forEach((b) => (b.onclick = () => vaultSheet(S.vault_items.find((v) => v.id === b.dataset.vedit))));
      $$("[data-vcopy]", root).forEach((b) => (b.onclick = () => { const v = S.vault_items.find((x) => x.id === b.dataset.vcopy); navigator.clipboard?.writeText(v.content).then(() => toast("Copié ✅"), () => toast("Copie impossible")); }));
    },
  };
}
function vaultSheet(v) {
  const isNew = !v;
  openSheet(`<h3>${isNew ? "Nouvelle fiche" : "Modifier la fiche"}</h3>
    <form id="f">
      <label class="f">Catégorie</label>${segHTML("cat", Object.entries(VAULT_CAT).map(([k, [i, l]]) => [k, `${i} ${l}`]), v?.category || (S.vaultCat !== "all" ? S.vaultCat : "autre"))}
      <label class="f">Titre</label><input name="title" required value="${esc(v?.title || "")}" placeholder="Ex : Wifi maison, Électricien, Passeport d'Elle…">
      <label class="f">Contenu</label><textarea name="content" rows="4" placeholder="Numéro, code, adresse, référence de contrat…">${esc(v?.content || "")}</textarea>
      <label class="f">Date d'expiration / d'échéance (facultatif)</label><input type="date" name="exp" value="${esc(v?.expires_on || "")}">
      <label class="f">Prévenir</label>
      <select name="remind">${[[7, "1 semaine avant"], [15, "15 jours avant"], [30, "1 mois avant"], [60, "2 mois avant"], [90, "3 mois avant"]].map(([d, l]) => `<option value="${d}" ${d === (v?.remind_days ?? 30) ? "selected" : ""}>${l}</option>`).join("")}</select>
      <div class="hint">Pour une carte d'identité ou un passeport, mets 3 mois : les délais de rendez-vous en mairie sont souvent longs.</div>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    if (isNew) setTimeout(() => f.title.focus(), 150);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { category: segVal(root, "cat"), title: f.title.value.trim(), content: f.content.value.trim() || null, expires_on: f.exp.value || null, remind_days: Number(f.remind.value) };
      if (isNew) await safe(() => api.insert("vault_items", { household_id: S.household.id, ...row }), "🗂️ Fiche ajoutée");
      else await safe(() => api.update("vault_items", v.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", () => { if (confirm("Supprimer cette fiche ?")) { closeSheet(); safe(() => api.remove("vault_items", v.id)); } });
  });
}

/* ---------- Raccourcis écran d'accueil ---------- */
function viewShortcuts() {
  const ios = S.cal.platform === "ios";
  const base = location.origin + location.pathname;
  const ETA = [0, 5, 10, 15, 20, 25, 30];
  const copyBtn = (url, label) => `<button class="btn ghost small" data-copy="${esc(url)}">${label}</button>`;
  const html = `${back("Raccourcis", "Aller encore plus vite")}
    <div class="chips"><button data-pf="android" class="${!ios ? "on" : ""}">🤖 Android</button><button data-pf="ios" class="${ios ? "on" : ""}">🍏 iPhone</button></div>
    ${ios ? `
      <div class="card"><h2>« Je rentre » avec le menu des minutes</h2>
        <p class="hint" style="margin-top:0">Sur iPhone, l'appui long sur l'icône d'une appli web n'affiche pas de menu (Apple le réserve aux applis de l'App Store). Mais l'appli <b>Raccourcis</b>, déjà installée sur l'iPhone, fait encore mieux : un bouton sur l'écran d'accueil qui demande <b>dans combien de minutes</b>, puis envoie la notification.</p>
        <ol class="steps">
          <li>Une seule fois : ouvre <b>NousDeux dans Safari</b> (${copyBtn(base, "copier le lien")}) et connecte-toi. Les raccourcis passent par Safari.</li>
          <li>Ouvre l'appli <b>Raccourcis</b> → <b>＋</b> → <b>Ajouter une action</b> → cherche <b>« Choisir dans le menu »</b>.</li>
          <li>Mets comme titre « Je rentre » et crée ces choix : <b>Maintenant, 5 min, 10 min, 15 min, 20 min, 25 min, 30 min</b>.</li>
          <li>Sous chaque choix, ajoute l'action <b>« Ouvrir les URL »</b> avec le lien correspondant :
            <div class="links">${ETA.map((n) => copyBtn(`${base}?a=rentre&m=${n}#accueil`, n ? n + " min" : "Maintenant")).join("")}</div></li>
          <li>Renomme le raccourci « Je rentre », puis touche <b>Partager ⬆︎ → « Sur l'écran d'accueil »</b>. Tu peux aussi le mettre dans un <b>widget Raccourcis</b> avec les autres.</li>
        </ol></div>
      <div class="card"><h2>Les autres raccourcis</h2>
        <p class="hint" style="margin-top:0">Même principe, avec une seule action <b>« Ouvrir les URL »</b> :</p>
        <div class="links">${copyBtn(`${base}?a=course#courses`, "🛒 Ajouter une course")}${copyBtn(`${base}?a=event#agenda`, "📅 Nouvel événement")}${copyBtn(`${base}?a=mot#mots`, "💌 Petit mot")}${copyBtn(`${base}?a=recupere#enfants`, "🚗 Je récupère l'enfant")}${copyBtn(`${base}?a=depose#enfants`, "🎒 Je dépose l'enfant")}${copyBtn(`${base}?a=rentre#accueil`, "🚗 Je rentre (choix dans l'appli)")}</div>
        <p class="hint">Astuce : un <b>widget Raccourcis</b> sur l'écran d'accueil regroupe tous ces boutons au même endroit.</p></div>`
    : `
      <div class="card"><h2>Appui long sur l'icône</h2>
        <ol class="steps">
          <li>Sur l'écran d'accueil, <b>reste appuyé</b> sur l'icône <b>NousDeux</b>.</li>
          <li>Un menu s'ouvre : <b>🚗 Je rentre</b>, <b>🛒 Ajouter une course</b>, <b>📅 Nouvel événement</b>, <b>💌 Écrire un petit mot</b>.</li>
          <li><b>Je rentre</b> ouvre directement le choix « Maintenant, 5, 10… 30 min ». <b>Ajouter une course</b> ouvre le clavier, prêt à taper.</li>
          <li>Astuce : <b>reste appuyé sur un raccourci du menu et fais-le glisser</b> sur l'écran d'accueil : il devient une icône à part entière.</li>
        </ol>
        <p class="hint">Android met à jour ce menu tout seul, en général dans la journée. S'il montre encore les anciens raccourcis, désinstalle puis réinstalle NousDeux depuis Chrome.</p></div>`}
    <div class="card"><h2>Et les widgets ?</h2>
      <p class="hint" style="margin:0">Les vrais widgets qui affichent la liste de courses en direct sont réservés aux applis des stores. Ce qui les remplace très bien : les <b>notifications</b>, le <b>résumé du matin</b> et ces <b>raccourcis</b>.</p></div>`;
  return {
    html, mount(root) {
      $$("[data-pf]", root).forEach((b) => (b.onclick = () => { S.cal.platform = b.dataset.pf; render(); }));
      $$("[data-copy]", root).forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast("Lien copié ✅"), () => toast(b.dataset.copy, "", 5000))));
    },
  };
}

