/* ------------------------------------------------------------------ */
/* Version 1.9 : ajout en langage courant                              */
/* ------------------------------------------------------------------ */
// « dentiste mardi 14h pour elle » → 📅 Dentiste · mardi à 14:00 · Elle
const normTxt = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const EVENT_WORDS = /\b(rdv|rendez-vous|rendez vous|dentiste|medecin|docteur|kine|osteo|ophtalmo|gyneco|pediatre|veterinaire|reunion|anniversaire|repas|diner|dejeuner|apero|soiree|cinema|cine|resto|restaurant|entretien|vaccin|coiffeur|match|concert|spectacle|vacances|week-end|weekend|mariage|bapteme|conseil de classe|visite|cours|seance|notaire|banque|garage|controle technique)\b/;

// Une phrase qui commence par un verbe d'action est une tâche (« appeler le notaire demain »)
const TASK_VERBS = /^(appeler|rappeler|telephoner|faire|payer|envoyer|prendre rdv|prendre rendez-vous|reserver|nettoyer|ranger|changer|verifier|remplir|deposer|recuperer|aller chercher|commander|reparer|laver|sortir|ramener|rendre|ecrire|imprimer|signer|trier|vider|passer|preparer|planifier|organiser|inscrire|renouveler|resilier|declarer|contacter|demander|chercher|arroser|tondre|tailler|poster|scanner|trouver|acheter|offrir|emmener|amener|repasser|plier|monter|demonter|installer|brancher|degivrer|detartrer)\b/;
function parseQuick(raw) {
  let t = " " + raw.replace(/\s+/g, " ").trim() + " ";
  let n = normTxt(t);
  const R = { type: null, title: "", date: null, time: null, who: null, rec: "none", prio: 1, items: [] };
  const cut = (re) => {
    const m = n.match(re); if (!m) return null;
    t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
    n = n.slice(0, m.index) + " " + n.slice(m.index + m[0].length);
    return m;
  };
  const today = startOfDay(new Date());
  // Type explicite
  if (cut(/^\s*(acheter|achete|courses?|il faut acheter|il manque|prendre|ajoute aux courses)\s*:?\s/)) R.type = "course";
  else if (cut(/^\s*(rdv|rendez-vous)\s*:?\s/)) { R.type = "event"; t = " Rendez-vous " + t; n = " rendez-vous " + n; }
  else if (cut(/^\s*(tache|a faire|todo|penser a)\s*:?\s/)) R.type = "task";
  // Pour qui ?
  const pn = S.partner ? normTxt(S.partner.display_name) : "§";
  const mn = normTxt(S.me.display_name);
  if (cut(/\s(pour |avec )?(nous deux|nous 2|nous)\s/)) R.who = "both";
  else if (cut(new RegExp(`\\s(pour |@)(elle|lui|toi|${pn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\s`))) R.who = "partner";
  else if (cut(new RegExp(`\\s(pour |@)(moi|${mn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\s`))) R.who = "me";
  // Répétition
  let m;
  if ((m = cut(/\s(chaque|tous les|toutes les)\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?\s/))) {
    R.rec = "weekly"; const wd = JOURS.indexOf(m[2]); let d = new Date(today); while (d.getDay() !== wd) d = addDays(d, 1); R.date = d;
  } else if (cut(/\s(chaque|tous les)\s(jours?)\s/)) R.rec = "daily";
  else if (cut(/\s(chaque|toutes les)\s(semaines?)\s/)) R.rec = "weekly";
  else if (cut(/\s(chaque|tous les)\s(mois)\s/)) R.rec = "monthly";
  else if (cut(/\s(chaque|tous les)\s(ans?|annees?)\s/)) R.rec = "yearly";
  // Priorité
  if (cut(/\s(urgent|important|tres important|!+)\s/)) R.prio = 2;
  // Heure
  let partOfDay = null;
  if ((m = cut(/\s(a |vers |des |pour )?(\d{1,2})\s?(?:h|:)\s?(\d{2})?\s/))) R.time = [Math.min(23, +m[2]), +(m[3] || 0)];
  else if (cut(/\s(a |vers )?midi\s/)) R.time = [12, 0];
  else if (cut(/\s(a |vers )?minuit\s/)) R.time = [0, 0];
  // Date
  if (!R.date) {
    if ((m = cut(/\s(aujourd'?hui|ce matin|cet apres-midi|cet aprem|ce soir)\s/))) { R.date = today; partOfDay = m[1]; }
    else if ((m = cut(/\sapres-?demain( matin| soir| apres-midi)?\s/))) { R.date = addDays(today, 2); partOfDay = m[1]; }
    else if ((m = cut(/\sdemain( matin| soir| apres-midi| midi)?\s/))) { R.date = addDays(today, 1); partOfDay = m[1]; }
    else if ((m = cut(/\sdans (\d+|un|une|deux|trois) (jours?|semaines?|mois)\s/))) {
      const k = { un: 1, une: 1, deux: 2, trois: 3 }[m[1]] || +m[1];
      R.date = m[2].startsWith("jour") ? addDays(today, k) : m[2].startsWith("sem") ? addDays(today, 7 * k) : new Date(today.getFullYear(), today.getMonth() + k, today.getDate());
    }
    else if (cut(/\s(la )?semaine prochaine\s/)) R.date = addDays(today, 7);
    else if ((m = cut(/\s(ce |le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)( prochain)?( matin| soir| apres-midi)?\s/))) {
      const wd = JOURS.indexOf(m[2]); let d = new Date(today);
      if (m[3]) d = addDays(d, 1);
      while (d.getDay() !== wd) d = addDays(d, 1);
      R.date = d; partOfDay = m[4];
    }
    else if ((m = cut(/\s(le )?(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\s/))) {
      let y = m[4] ? +m[4] : today.getFullYear(); if (y < 100) y += 2000;
      R.date = new Date(y, +m[3] - 1, +m[2]); if (!m[4] && R.date < today) R.date.setFullYear(y + 1);
    }
    else if ((m = cut(new RegExp(`\\s(le )?(1er|\\d{1,2}) (${MOIS.join("|")})( \\d{4})?\\s`)))) {
      let y = m[4] ? +m[4] : today.getFullYear();
      R.date = new Date(y, MOIS.indexOf(m[3]), parseInt(m[2])); if (!m[4] && R.date < today) R.date.setFullYear(y + 1);
    }
    else if ((m = cut(/\sle (\d{1,2}|1er)\s/))) {
      const dd = parseInt(m[1]); let d = new Date(today.getFullYear(), today.getMonth(), dd); if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, dd); R.date = d;
    }
  }
  if (!R.time && partOfDay) { const p = partOfDay.trim(); R.time = p === "ce matin" || p === "matin" ? [9, 0] : p.includes("apres") || p.includes("aprem") ? [14, 0] : p === "midi" ? [12, 0] : p.includes("soir") ? [20, 0] : null; }
  if (R.time && !R.date) { R.date = new Date(today); const x = new Date(); if (R.time[0] * 60 + R.time[1] < x.getHours() * 60 + x.getMinutes()) R.date = addDays(R.date, 1); }
  // Titre nettoyé
  let title = t.replace(/\s+/g, " ").replace(/\s([,.;:!?])/g, "$1").trim().replace(/^(de |d'|le |la |les |un |une |a |à )/i, "").replace(/[\s,;:.-]+$/, "").trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);
  R.title = title;
  // Type deviné
  if (!R.type) {
    if (TASK_VERBS.test(normTxt(title))) R.type = "task";
    else if (R.time || EVENT_WORDS.test(normTxt(title))) R.type = "event";
    else if (!R.date && !R.who && R.rec === "none" && title.split(/\s+/).length <= 4 && (guessRayon(title) !== "📦 Autre" || /,/.test(title))) R.type = "course";
    else R.type = "task";
  }
  if (R.type === "course") R.items = title.split(/\s*(?:,|;| et )\s*/i).filter(Boolean).map(parseItem);
  return R;
}
function quickWhoId(who) { return who === "both" ? null : who === "partner" ? S.partner?.id ?? null : who === "me" ? S.me.id : undefined; }
function describeQuick(R) {
  const chips = [];
  const typeL = { event: "📅 Événement", task: "📝 Tâche", course: "🛒 Course" }[R.type];
  if (R.type === "course") chips.push(...R.items.map((i) => `${esc(i.name)}${i.qty ? ` · ${esc(i.qty)}` : ""}`));
  else {
    chips.push(`<b>${esc(R.title || "(sans titre)")}</b>`);
    if (R.date) chips.push("🗓 " + esc(relDay(R.date)) + (R.time ? ` à ${pad(R.time[0])}:${pad(R.time[1])}` : ""));
    const w = quickWhoId(R.who);
    chips.push(w === undefined ? (R.type === "event" ? "💞 Nous deux" : `👤 ${esc(S.me.display_name)}`) : `👤 ${esc(personName(w))}`);
    if (R.rec !== "none") chips.push("🔁 " + esc(REC_LABEL[R.rec]));
    if (R.prio === 2) chips.push("🔴 Urgent");
  }
  return { typeL, chips };
}
async function commitQuick(R) {
  const hid = S.household.id;
  if (R.type === "course") {
    const list = S.listId || [...S.shopping_lists].sort((a, b) => a.position - b.position)[0]?.id;
    if (!list) return toast("Crée d'abord une liste de courses");
    for (const it of R.items) { bumpFrequent(it.name); await api.insert("shopping_items", { household_id: hid, list_id: list, name: it.name, qty: it.qty, category: guessRayon(it.name), checked: false }); }
    toast(`🛒 ${R.items.length} article${R.items.length > 1 ? "s" : ""} ajouté${R.items.length > 1 ? "s" : ""}`);
  } else if (R.type === "event") {
    const d = R.date || startOfDay(new Date());
    const w = quickWhoId(R.who);
    const start = R.time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), R.time[0], R.time[1]) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0);
    await safe(() => api.insert("events", { household_id: hid, title: R.title, start_at: start.toISOString(), end_at: null, all_day: !R.time, owner_id: w === undefined ? null : w, location: null, notes: null, remind_minutes: R.time ? (S.me.remind_default === undefined ? 30 : S.me.remind_default) : null, reminded: false, countdown: false }), "📅 Événement ajouté");
  } else {
    const w = quickWhoId(R.who);
    const due = R.date ? fromInputs(ymd(R.date), R.time ? `${pad(R.time[0])}:${pad(R.time[1])}` : null) : R.rec !== "none" ? fromInputs(ymd(new Date()), null) : null;
    await safe(() => api.insert("tasks", { household_id: hid, title: R.title, assignee_id: w === undefined ? S.me.id : w, due_at: due, priority: R.prio, recurrence: R.rec, rec_interval: 1, notes: null, done: false, remind_sent: false, category: null }), "📝 Tâche ajoutée");
  }
}
function openQuickDetails(R) {
  const w = quickWhoId(R.who);
  if (R.type === "event") {
    const d = R.date || startOfDay(new Date());
    const start = R.time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), R.time[0], R.time[1]) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0);
    eventSheet(null, null, { title: R.title, start, all_day: !R.time, who: w === undefined ? "both" : w ?? "both" });
  } else if (R.type === "task") {
    taskSheet(null, { title: R.title, assignee_id: w === undefined ? S.me.id : w, due_at: R.date ? fromInputs(ymd(R.date), R.time ? `${pad(R.time[0])}:${pad(R.time[1])}` : null) : null, recurrence: R.rec, rec_interval: 1, priority: R.prio });
  } else { location.hash = "courses"; }
}
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
function quickAddHTML() {
  return `<div class="card quickadd">
    <form id="qa-form" class="qa-bar"><input id="qa" autocomplete="off" enterkeyhint="go" placeholder="Ex : dentiste mardi 14h pour elle">${SpeechRec ? `<button type="button" id="qa-mic" class="mini-btn" aria-label="Dicter">🎤</button>` : ""}</form>
    <div id="qa-preview"></div></div>`;
}
function bindQuickAdd(root) {
  const input = $("#qa", root); if (!input) return;
  const prev = $("#qa-preview", root);
  let R = null, forced = null;
  const paint = () => {
    const v = input.value.trim();
    if (!v) { prev.innerHTML = `<div class="hint qa-help">Écris comme tu parles : « acheter lait, pain », « appeler le notaire demain », « resto samedi 20h pour nous deux », « sortir les poubelles chaque mardi »…</div>`; R = null; return; }
    R = parseQuick(v); if (forced) { R.type = forced; if (forced === "course") R.items = R.title.split(/\s*(?:,|;| et )\s*/i).filter(Boolean).map(parseItem); }
    const { chips } = describeQuick(R);
    prev.innerHTML = `<div class="qa-types">${[["event", "📅 Événement"], ["task", "📝 Tâche"], ["course", "🛒 Course"]].map(([k, l]) => `<button type="button" data-qt="${k}" class="${R.type === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="qa-chips">${chips.map((c) => `<span class="chip">${c}</span>`).join("")}</div>
      <div class="two"><button type="button" class="btn ghost small" id="qa-more">Plus de détails…</button><button type="button" class="btn small" id="qa-go">Ajouter</button></div>`;
    $$("[data-qt]", prev).forEach((b) => (b.onclick = () => { forced = b.dataset.qt; paint(); }));
    $("#qa-go", prev).onclick = go;
    $("#qa-more", prev).onclick = () => { const r = R; input.value = ""; forced = null; paint(); openQuickDetails(r); };
  };
  const go = async () => { if (!R || !R.title) return; const r = R; input.value = ""; forced = null; paint(); await commitQuick(r); };
  input.oninput = () => { if (!input.value.trim()) forced = null; paint(); };
  $("#qa-form", root).onsubmit = (e) => { e.preventDefault(); go(); };
  $("#qa-mic", root)?.addEventListener("click", () => {
    try {
      const rec = new SpeechRec(); rec.lang = "fr-FR"; rec.interimResults = false; rec.maxAlternatives = 1;
      toast("🎤 Je t'écoute…", "", 2500);
      rec.onresult = (e) => { input.value = e.results[0][0].transcript; paint(); };
      rec.onerror = (e) => toast(e.error === "not-allowed" ? "🎤 Micro refusé : autorise-le dans les réglages du téléphone" : "🎤 Je n'ai pas compris, réessaie");
      rec.start();
    } catch { toast("🎤 Dictée indisponible : utilise le micro du clavier"); }
  });
  paint();
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : messages rapides (« Je rentre »)                     */
/* ------------------------------------------------------------------ */
const QUICK_KEY = "nousdeux-messages-rapides";
const QUICK_DEFAULT = ["🛒 Je suis au supermarché, il te faut quelque chose ?", "⏰ J'ai du retard, je te tiens au courant", "📞 Tu peux m'appeler quand tu peux ?", "🍽️ Le repas est prêt !", "❤️ Je pense à toi"];
const quickMsgs = () => store.get(QUICK_KEY, QUICK_DEFAULT);
async function sendQuick(text, icon) {
  if (!S.partner) return toast("Ton/ta partenaire n'a pas encore rejoint le foyer");
  const m = text.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  const ic = icon || (m ? m[1] : "⚡"), body = m && !icon ? m[2] : text;
  await safe(() => api.rpc("send_quick", { p_text: body, p_icon: ic }), `Envoyé à ${S.partner.display_name} ✅`);
}
function blockQuickMsgs() {
  return `<div class="card"><h2>🚗 Messages rapides <button class="link" id="qm-edit">Modifier</button></h2>
    <button class="btn big" id="qm-home" style="margin-top:0">🚗 Je rentre</button>
    <div class="suggest qm">${quickMsgs().map((t, i) => `<button data-qm="${i}">${esc(t)}</button>`).join("")}</div></div>`;
}
function bindQuickMsgs(root) {
  $("#qm-home", root)?.addEventListener("click", homeSheetEta);
  $$("[data-qm]", root).forEach((b) => (b.onclick = () => sendQuick(quickMsgs()[b.dataset.qm])));
  $("#qm-edit", root)?.addEventListener("click", () => openSheet(`<h3>Mes messages rapides</h3>
    <p class="hint">Un message par ligne. Commence par un emoji si tu veux (🛒, ⏰, ❤️…).</p>
    <textarea id="qm-text" rows="8">${esc(quickMsgs().join("\n"))}</textarea>
    <button class="btn" id="qm-save">Enregistrer</button><button class="btn ghost" id="qm-reset">Messages d'origine</button>`, (r) => {
    $("#qm-save", r).onclick = () => { store.set(QUICK_KEY, $("#qm-text", r).value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12)); closeSheet(); render(); };
    $("#qm-reset", r).onclick = () => { store.del(QUICK_KEY); closeSheet(); render(); };
  }));
}
function homeSheetEta() {
  const at = (min) => { const d = new Date(Date.now() + min * 60000); return `${d.getHours()}h${pad(d.getMinutes())}`; };
  const opts = [0, 5, 10, 15, 20, 25, 30];
  openSheet(`<h3>Je rentre</h3><p class="hint" style="margin-top:0">${esc(S.partner?.display_name || "L'autre")} reçoit tout de suite une notification.</p>
    <div class="eta">${opts.map((m) => `<button data-eta="${m}" class="${m ? "" : "now"}"><b>${m ? "Dans " + m + " min" : "Maintenant"}</b><small>${m ? "vers " + at(m) : "je pars"}</small></button>`).join("")}</div>`, (r) => {
    $$("[data-eta]", r).forEach((b) => (b.onclick = () => {
      const m = +b.dataset.eta; closeSheet();
      sendQuick(m ? `Je rentre dans ${m} min, vers ${at(m)}` : "Je rentre maintenant", "🚗");
    }));
  });
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : comptes à rebours                                     */
/* ------------------------------------------------------------------ */
function blockCountdowns() {
  const today = startOfDay(new Date());
  const list = S.events.filter((e) => e.countdown && startOfDay(new Date(e.start_at)) >= today).sort((a, b) => a.start_at.localeCompare(b.start_at));
  if (!list.length) return "";
  return `<div class="countdowns">${list.map((e) => {
    const n = daysUntil(new Date(e.start_at));
    const m = e.title.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
    const ic = m ? m[1] : "⏳", title = m ? m[2] : e.title;
    return `<button class="cd" data-cd="${e.id}"><span class="ic">${ic}</span><b>${n === 0 ? "Aujourd'hui !" : n === 1 ? "Demain !" : `J-${n}`}</b><span class="t">${esc(title)}</span><small>${esc(fmtShort.format(new Date(e.start_at)))}</small></button>`;
  }).join("")}</div>`;
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : fil d'activité                                        */
/* ------------------------------------------------------------------ */
S.actFilter = "all";
function actRow(a) {
  const d = new Date(a.created_at);
  return `<div class="row act"><span class="dot" style="background:${esc(personColor(a.actor_id))}"></span><div class="time" style="width:auto;font-size:20px">${esc(a.icon)}</div>
    <div class="main"><div class="title"><b>${esc(a.actor_id === S.me.id ? "Tu" : personName(a.actor_id))}</b> ${esc(a.actor_id === S.me.id ? a.text.replace(/^a /, "as ") : a.text)}</div><div class="meta">${hm(d)}</div></div></div>`;
}
function blockActivity() {
  if (!S.partner) return "";
  const since = Date.now() - 48 * 3600e3;
  const list = (S.activity || []).filter((a) => a.actor_id === S.partner.id && new Date(a.created_at) > since).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4);
  return `<div class="card"><h2>📰 Ce qu'a fait ${esc(S.partner.display_name)} <a href="#activite">Tout voir ›</a></h2>${list.length ? list.map(actRow).join("") : `<div class="empty">Rien de nouveau depuis hier.</div>`}</div>`;
}
function viewActivity() {
  const f = S.actFilter;
  const list = (S.activity || []).filter((a) => f === "all" || a.actor_id === f).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200);
  const groups = [];
  for (const a of list) { const k = ymd(new Date(a.created_at)); const g = groups.find((x) => x.k === k); g ? g.items.push(a) : groups.push({ k, d: new Date(a.created_at), items: [a] }); }
  const chips = [["all", "Tout"], ...S.members.map((m) => [m.id, `<span class="dot" style="background:${esc(m.color)}"></span>${esc(m.id === S.me.id ? "Moi" : m.display_name)}`])];
  return {
    html: `${back("Fil d'activité", "Qui a fait quoi, ces 60 derniers jours")}
      <div class="chips">${chips.map(([v, l]) => `<button data-af="${v}" class="${f === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${groups.length ? groups.map((g) => `<div class="group-title">${esc(relDay(g.d) === "Aujourd'hui" || relDay(g.d) === "Hier" ? relDay(g.d) : fmtDay.format(g.d))}</div><div class="card">${g.items.map(actRow).join("")}</div>`).join("") : `<div class="card"><div class="empty">Rien pour l'instant : le fil se remplit au fur et à mesure.</div></div>`}`,
    mount(root) { $$("[data-af]", root).forEach((b) => (b.onclick = () => { S.actFilter = b.dataset.af; render(); })); },
  };
}

/* ------------------------------------------------------------------ */
/* Version 1.9 : recherche globale                                     */
/* ------------------------------------------------------------------ */
S.searchQ = "";
function searchAll(q) {
  const nq = normTxt(q.trim()); if (nq.length < 2) return [];
  const hit = (...f) => f.some((x) => x && normTxt(String(x)).includes(nq));
  const out = [];
  const add = (type, icon, label, items, sub, open) => { const r = items.slice(0, 8); if (r.length) out.push({ type, icon, label, rows: r.map((x) => ({ x, sub: sub(x), open })) }); };
  add("ev", "📅", "Agenda", S.events.filter((e) => hit(e.title, e.location, e.notes)).sort((a, b) => b.start_at.localeCompare(a.start_at)), (e) => fmtShort.format(new Date(e.start_at)) + (e.all_day ? "" : " · " + hm(new Date(e.start_at))), (e) => eventSheet(e));
  add("t", "✅", "Tâches", S.tasks.filter((t) => hit(t.title, t.notes)), (t) => (t.done ? "Terminée" : personName(t.assignee_id)) + (t.due_at ? " · " + dueLabel(t.due_at) : ""), (t) => taskSheet(t));
  add("c", "🛒", "Courses", S.shopping_items.filter((i) => hit(i.name)), (i) => (S.shopping_lists.find((l) => l.id === i.list_id)?.name || "") + (i.checked ? " · dans le caddie" : ""), (i) => { S.listId = i.list_id; location.hash = "courses"; });
  add("v", "🗂️", "Coffre", (S.vault_items || []).filter((v) => hit(v.title, v.content)), (v) => VAULT_CAT[v.category]?.[1] || "", (v) => vaultSheet(v));
  add("w", "💡", "Envies", (S.wishes || []).filter((w) => hit(w.title, w.notes)), (w) => WISH_KIND[w.kind]?.[1] || "", (w) => wishSheet(w));
  add("d", "🎂", "Dates importantes", visibleDates().filter((d) => hit(d.title)), (d) => fmtDM.format(nextOcc(d)), (d) => dateSheet(d));
  add("l", "📋", "Listes", (S.checklist_items || []).filter((i) => hit(i.text)).concat((S.checklists || []).filter((l) => hit(l.name))), (i) => i.checklist_id ? (S.checklists.find((l) => l.id === i.checklist_id)?.name || "") : "Liste", (i) => { S.checklistId = i.checklist_id || i.id; location.hash = "listes"; });
  add("s", "🩺", "Santé", (S.health_items || []).filter((x) => hit(x.title, x.notes)).concat((S.health_docs || []).filter((d) => hit(d.title, d.notes))), (x) => (x.path ? "Document" : x.done_date ? "Fait" : x.due_date ? whenTxt(x.due_date) : "") + " · " + (x.child_id ? kids().find((k) => k.id === x.child_id)?.name || "" : personName(x.profile_id)), (x) => { S.healthWho = x.child_id ? "c:" + x.child_id : "p:" + x.profile_id; location.hash = "sante"; });
  add("r", "📖", "Recettes", (S.recipes || []).filter((r) => hit(r.title, r.ingredients, r.notes)), (r) => (REC_CAT[r.category] || REC_CAT.plat)[1], (r) => { S.recipeOpen = r.id; location.hash = "recettes"; render(); });
  add("m", "💌", "Petits mots", (S.love_notes || []).filter((n) => !(n.hidden && n.from_id !== S.me.id) && hit(n.body)), (n) => "De " + personName(n.from_id), () => { location.hash = "mots"; });
  return out;
}
function viewSearch() {
  const draw = (root) => {
    const q = S.searchQ, res = searchAll(q), box = $("#s-res", root);
    const mark = (txt) => { const s0 = String(txt || ""); const i = normTxt(s0).indexOf(normTxt(q.trim())); return i < 0 ? esc(s0) : esc(s0.slice(0, i)) + "<mark>" + esc(s0.slice(i, i + q.trim().length)) + "</mark>" + esc(s0.slice(i + q.trim().length)); };
    const label = (x) => x.title || x.name || x.body || x.text || "";
    box.innerHTML = q.trim().length < 2 ? `<p class="hint" style="text-align:center;margin-top:30px">Cherche dans l'agenda, les tâches, les courses, le coffre, les envies, les dates, les listes et les petits mots.</p>`
      : res.length ? res.map((g, gi) => `<div class="group-title">${g.icon} ${g.label} · ${g.rows.length}</div><div class="card">${g.rows.map((r, ri) => `<div class="row" data-res="${gi}-${ri}" style="cursor:pointer"><div class="main"><div class="title">${mark(label(r.x))}</div><div class="meta">${esc(r.sub)}</div></div><span style="color:var(--muted)">›</span></div>`).join("")}</div>`).join("")
      : `<p class="hint" style="text-align:center;margin-top:30px">Aucun résultat pour « ${esc(q)} ».</p>`;
    $$("[data-res]", box).forEach((el) => (el.onclick = () => { const [gi, ri] = el.dataset.res.split("-").map(Number); const r = res[gi].rows[ri]; r.open(r.x); }));
  };
  return {
    html: `<div class="top"><div class="back-title" style="flex:1"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><input id="s-q" type="search" placeholder="Rechercher partout…" value="${esc(S.searchQ)}" style="flex:1"></div></div><div id="s-res"></div>`,
    mount(root) { const i = $("#s-q", root); i.oninput = () => { S.searchQ = i.value; draw(root); }; draw(root); setTimeout(() => i.focus(), 80); },
  };
}

