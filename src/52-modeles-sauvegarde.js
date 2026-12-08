/* ------------------------------------------------------------------ */
/* Version 1.3 : listes modèles réutilisables                          */
/* ------------------------------------------------------------------ */
const CHECK_PRESETS = [
  ["🧳", "Valise du week-end", ["Vêtements pour 2 jours", "Pyjamas", "Trousses de toilette", "Brosses à dents", "Chargeurs de téléphone", "Médicaments", "Lunettes de soleil", "Maillots de bain", "Papiers et cartes", "Clés de la maison"]],
  ["🏝️", "Avant de partir en vacances", ["Fermer l'arrivée d'eau", "Débrancher les appareils en veille", "Vider le frigo", "Sortir les poubelles", "Fermer fenêtres et volets", "Faire arroser les plantes", "Prévenir les voisins", "Mettre le chauffage en hors-gel", "Prendre les papiers d'identité", "Activer la réponse d'absence"]],
  ["🏖️", "Sac plage / piscine", ["Maillots de bain", "Serviettes", "Crème solaire", "Casquettes / chapeaux", "Gourdes d'eau", "Goûter", "Lunettes de natation", "Sac pour les affaires mouillées"]],
  ["🧺", "Pique-nique", ["Nappe ou plaid", "Couverts", "Gobelets", "Sac poubelle", "Glacière", "Pain", "Boissons", "Ouvre-bouteille", "Serviettes en papier"]],
  ["🎄", "Repas de fête à la maison", ["Faire le plan de table", "Sortir les rallonges et les chaises", "Commander le pain / la bûche", "Mettre les boissons au frais", "Préparer l'apéritif", "Vider le lave-vaisselle avant", "Prévoir des boîtes pour les restes"]],
];
S.checklistId = null;

function viewChecklists() {
  const lists = [...(S.checklists || [])].sort((a, b) => a.position - b.position);
  const items = (S.checklist_items || []);
  const cur = lists.find((l) => l.id === S.checklistId);
  if (!cur) {
    const prog = (l) => { const it = items.filter((i) => i.checklist_id === l.id); return [it.filter((i) => i.checked).length, it.length]; };
    const have = new Set(lists.map((l) => l.name));
    return {
      html: `${back("Listes modèles", "Des check-lists qu'on réutilise à chaque fois")}
        ${lists.length ? `<div class="card">${lists.map((l) => { const [d, n] = prog(l); return `<div class="row" data-open="${l.id}"><div class="time" style="font-size:24px">${esc(l.icon)}</div><div class="main"><div class="title">${esc(l.name)}</div><div class="progress"><i style="width:${n ? Math.round((d / n) * 100) : 0}%"></i></div></div><span class="chip">${d}/${n}</span></div>`; }).join("")}</div>`
          : `<div class="card"><div class="empty">Aucune liste pour l'instant. Pars d'un modèle ci-dessous ou crée la tienne avec +.</div></div>`}
        <p class="hint">Principe : on coche au fur et à mesure, puis <b>« Tout décocher »</b> remet la liste à zéro pour la prochaine fois.</p>
        ${CHECK_PRESETS.some((p) => !have.has(p[1])) ? `<div class="group-title">Créer depuis un modèle</div><div class="presets">${CHECK_PRESETS.map((p, i) => have.has(p[1]) ? "" : `<button data-cp="${i}"><span>${p[0]}</span><b>${esc(p[1])}</b><small>${p[2].length} éléments</small></button>`).join("")}</div>` : ""}`,
      fab: () => checklistSheet(null),
      mount(root) {
        $$("[data-open]", root).forEach((b) => (b.onclick = () => { S.checklistId = b.dataset.open; render(); }));
        $$("[data-cp]", root).forEach((b) => (b.onclick = async () => {
          const [icon, name, its] = CHECK_PRESETS[b.dataset.cp];
          const l = await safe(() => api.insert("checklists", { household_id: S.household.id, name, icon, position: lists.length }));
          if (!l) return;
          for (const [i, text] of its.entries()) await api.insert("checklist_items", { household_id: S.household.id, checklist_id: l.id, text, checked: false, position: i });
          S.checklistId = l.id; toast(`${icon} Liste créée : modifie-la comme tu veux`);
        }));
      },
    };
  }
  const its = items.filter((i) => i.checklist_id === cur.id).sort((a, b) => a.position - b.position);
  const done = its.filter((i) => i.checked).length;
  return {
    html: `<div class="top"><div class="back-title"><button class="icon-btn" id="cl-back" aria-label="Retour">‹</button><div><h1>${esc(cur.icon)} ${esc(cur.name)}</h1><div class="sub">${done} / ${its.length} fait${done > 1 ? "s" : ""}</div></div></div><button class="icon-btn" id="cl-menu">⋯</button></div>
      <div class="progress big"><i style="width:${its.length ? Math.round((done / its.length) * 100) : 0}%"></i></div>
      <form class="add-bar" id="cl-add" style="margin-top:14px"><input id="cl-text" autocomplete="off" placeholder="Ajouter un élément…" enterkeyhint="done"><button aria-label="Ajouter">+</button></form>
      <div class="card">${its.length ? its.map((i) => `<div class="item ${i.checked ? "checked" : ""}">
          <button class="check ${i.checked ? "on" : ""}" data-ci="${i.id}">${i.checked ? "✓" : ""}</button>
          <div class="name" data-ci="${i.id}">${esc(i.text)}</div>
          <button class="mini-btn" data-cedit="${i.id}" aria-label="Modifier">${icon("edit", 16)}</button>
          <button class="mini-btn" data-cdel="${i.id}" aria-label="Retirer">✕</button></div>`).join("") : `<div class="empty">Liste vide : ajoute des éléments ci-dessus.</div>`}</div>
      ${done ? `<button class="btn ghost" id="cl-reset">↺ Tout décocher (réutiliser la liste)</button>` : ""}`,
    mount(root) {
      $("#cl-back", root).onclick = () => { S.checklistId = null; render(); };
      $("#cl-menu", root).onclick = () => checklistSheet(cur);
      $("#cl-add", root).onsubmit = async (e) => {
        e.preventDefault();
        const v = $("#cl-text", root).value.trim(); if (!v) return;
        $("#cl-text", root).value = "";
        await safe(() => api.insert("checklist_items", { household_id: S.household.id, checklist_id: cur.id, text: v, checked: false, position: its.length }));
        setTimeout(() => $("#cl-text")?.focus(), 60);
      };
      $$("[data-ci]", root).forEach((b) => (b.onclick = async () => {
        const it = its.find((x) => x.id === b.dataset.ci);
        await safe(() => api.update("checklist_items", it.id, { checked: !it.checked }));
        if (!it.checked && done + 1 === its.length) toast("🎉 Liste terminée !");
      }));
      $$("[data-cdel]", root).forEach((b) => (b.onclick = () => safe(() => api.remove("checklist_items", b.dataset.cdel))));
      $$("[data-cedit]", root).forEach((b) => (b.onclick = () => {
        const it = its.find((x) => x.id === b.dataset.cedit); if (!it) return;
        openSheet(`<h3>Modifier</h3><form id="ce"><textarea name="t" rows="2" required>${esc(it.text)}</textarea><button class="btn" type="submit">Enregistrer</button></form>`, (r) => {
          const ta = $("textarea", r); setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 150);
          ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#ce", r).requestSubmit(); } });
          $("#ce", r).onsubmit = async (e) => { e.preventDefault(); const v = ta.value.trim(); closeSheet(); if (v && v !== it.text) await safe(() => api.update("checklist_items", it.id, { text: v }), "✏️ Modifié"); };
        });
      }));
      $("#cl-reset", root)?.addEventListener("click", async () => {
        for (const it of its.filter((x) => x.checked)) await api.update("checklist_items", it.id, { checked: false });
        toast("↺ Liste remise à zéro");
      });
    },
  };
}
function checklistSheet(l) {
  const isNew = !l;
  const icons = ["📋", "🧳", "🏝️", "🏖️", "🧺", "🎄", "🏕️", "👶", "🐶", "🚗", "🏠", "🎒"];
  openSheet(`<h3>${isNew ? "Nouvelle liste" : "Gérer la liste"}</h3>
    <form id="f">
      <label class="f">Nom</label><input name="name" required value="${esc(l?.name || "")}" placeholder="Ex : Sac de sport, Départ au ski…">
      <label class="f">Icône</label>${segHTML("icon", icons.map((i) => [i, i]), l?.icon || "📋")}
      <button class="btn" type="submit">${isNew ? "Créer" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer la liste</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    f.onsubmit = async (e) => {
      e.preventDefault(); closeSheet();
      const row = { name: f.name.value.trim(), icon: segVal(root, "icon") };
      if (isNew) { const r = await safe(() => api.insert("checklists", { household_id: S.household.id, position: (S.checklists || []).length, ...row })); if (r) S.checklistId = r.id; }
      else await safe(() => api.update("checklists", l.id, row));
    };
    $("#del", root)?.addEventListener("click", async () => {
      if (!confirm(`Supprimer « ${l.name} » ?`)) return;
      closeSheet();
      const ids = (S.checklist_items || []).filter((i) => i.checklist_id === l.id).map((i) => i.id);
      if (ids.length) await safe(() => api.remove("checklist_items", ids));
      await safe(() => api.remove("checklists", l.id), "Liste supprimée");
      S.checklistId = null;
    });
  });
}

/* ------------------------------------------------------------------ */
/* Version 1.3 : sauvegarde, export, restauration                      */
/* ------------------------------------------------------------------ */
const LAST_BACKUP = "nousdeux-derniere-sauvegarde";
const BACKUP_TABLES = ["shopping_lists", "shopping_items", "events", "tasks", "vault_items", "wishes", "special_dates", "love_notes", "checklists", "checklist_items", "schedule_blocks", "shopping_favorites", "children", "child_care", "child_log", "child_contacts", "health_items", "health_docs", "recipes", "task_notes", "night_duty"];
const backupOld = () => { const d = store.get(LAST_BACKUP, null); return !d || Date.now() - new Date(d) > 30 * 864e5; };
const backupLate = () => !api?.demo && backupOld();
function backupLabel() { const d = store.get(LAST_BACKUP, null); return d ? `Dernière : ${ago(d)}` : "Jamais faite"; }
const today = () => ymd(new Date());

async function deliverFile(name, mime, text) {
  const blob = new Blob([text], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare?.({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: name });
      return true;
    }
  } catch (e) { if (e?.name === "AbortError") return false; }
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch { toast("Téléchargement impossible sur cet appareil"); return false; }
}
function csvOf(rows, cols) {
  const cell = (v) => { v = v == null ? "" : String(v); return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return "\ufeff" + [cols.map((c) => cell(c[0])).join(";"), ...rows.map((r) => cols.map((c) => cell(c[1](r))).join(";"))].join("\r\n");
}
const frDate = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "");
const CSV_EXPORTS = {
  courses: ["🛒 Courses", () => csvOf(S.shopping_items, [["Liste", (r) => S.shopping_lists.find((l) => l.id === r.list_id)?.name], ["Article", (r) => r.name], ["Quantité", (r) => r.qty], ["Rayon", (r) => r.category], ["Coché", (r) => (r.checked ? "oui" : "non")]])],
  taches: ["✅ Tâches", () => csvOf(S.tasks, [["Tâche", (r) => r.title], ["Pour", (r) => personName(r.assignee_id)], ["Échéance", (r) => frDate(r.due_at)], ["Répétition", (r) => recLabel(r.recurrence, r.rec_interval)], ["Faite", (r) => (r.done ? "oui" : "non")], ["Notes", (r) => r.notes]])],
  agenda: ["📅 Agenda", () => csvOf([...S.events].sort((a, b) => a.start_at.localeCompare(b.start_at)), [["Événement", (r) => r.title], ["Début", (r) => frDate(r.start_at)], ["Fin", (r) => frDate(r.end_at)], ["Journée entière", (r) => (r.all_day ? "oui" : "non")], ["Pour", (r) => personName(r.owner_id)], ["Lieu", (r) => r.location], ["Notes", (r) => r.notes]])],
  coffre: ["🗂️ Coffre", () => csvOf(S.vault_items, [["Catégorie", (r) => VAULT_CAT[r.category]?.[1]], ["Titre", (r) => r.title], ["Contenu", (r) => r.content], ["Expire le", (r) => r.expires_on]])],
  dates: ["🎂 Dates importantes", () => csvOf(S.special_dates, [["Quoi", (r) => r.title], ["Jour", (r) => r.day], ["Mois", (r) => r.month], ["Année", (r) => r.year], ["Rappel (jours avant)", (r) => r.remind_days]])],
  envies: ["💡 Envies", () => csvOf(S.wishes, [["Type", (r) => WISH_KIND[r.kind]?.[1]], ["Quoi", (r) => r.title], ["Détails", (r) => r.notes], ["Lien", (r) => r.link], ["Fait", (r) => (r.done ? "oui" : "non")]])],
};
function icsOfAgenda() {
  const e = (x) => String(x ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const u = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NousDeux//Export//FR", "X-WR-CALNAME:NousDeux (export)"];
  for (const ev of S.events) {
    const d = new Date(ev.start_at);
    L.push("BEGIN:VEVENT", `UID:${ev.id}@nousdeux`, `DTSTAMP:${u(new Date())}`);
    if (ev.all_day) { const n = addDays(d, 1); L.push(`DTSTART;VALUE=DATE:${ymd(d).replace(/-/g, "")}`, `DTEND;VALUE=DATE:${ymd(n).replace(/-/g, "")}`); }
    else L.push(`DTSTART:${u(ev.start_at)}`, `DTEND:${u(ev.end_at || d.getTime() + 3600e3)}`);
    L.push(`SUMMARY:${e(ev.title)}`);
    if (ev.location) L.push(`LOCATION:${e(ev.location)}`);
    if (ev.notes) L.push(`DESCRIPTION:${e(ev.notes)}`);
    L.push("END:VEVENT");
  }
  for (const sd of S.special_dates || []) {
    const start = `${sd.year || 2000}${pad(sd.month)}${pad(sd.day)}`;
    const n = addDays(new Date(sd.year || 2000, sd.month - 1, sd.day), 1);
    L.push("BEGIN:VEVENT", `UID:date-${sd.id}@nousdeux`, `DTSTAMP:${u(new Date())}`, `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${ymd(n).replace(/-/g, "")}`, "RRULE:FREQ=YEARLY", `SUMMARY:${e((SD_ICON[sd.kind] || "") + " " + sd.title)}`, "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}

function viewBackup() {
  const counts = BACKUP_TABLES.reduce((n, t) => n + (S[t] || []).length, 0);
  const html = `${back("Sauvegarde", "L'assurance-vie de vos données")}
    <div class="card">
      <p style="margin:0 0 8px">C'est comme <b>photocopier vos papiers importants</b> et ranger la copie dans un tiroir : si un jour il arrive quelque chose au serveur, vous avez tout chez vous.</p>
      <p class="hint" style="margin:0">L'offre gratuite de Supabase ne fait pas de sauvegarde automatique : une sauvegarde par mois est une bonne habitude. NousDeux te le rappelle avec un <b>!</b> sur l'onglet Plus.</p>
      <div class="status ${backupOld() ? "bad" : "good"}">${store.get(LAST_BACKUP, null) ? `💾 Dernière sauvegarde ${esc(ago(store.get(LAST_BACKUP)))} sur cet appareil` : "⚠️ Aucune sauvegarde faite sur cet appareil pour l'instant"}</div>
      <button class="btn big" id="bk-full">💾 Télécharger la sauvegarde complète</button>
      <p class="hint">${counts} éléments : agenda, tâches, courses, coffre, envies, dates, petits mots, listes. Range le fichier dans ton Google Drive, iCloud Drive ou sur ton PC.</p>
    </div>
    <div class="group-title">Exporter pour l'ouvrir ailleurs</div>
    <div class="card">
      <button class="btn ghost" id="bk-ics">📅 Agenda complet (.ics, pour Google / Apple / Outlook)</button>
      <label class="f">Tableau Excel / LibreOffice (.csv)</label>
      <div class="links">${Object.entries(CSV_EXPORTS).map(([k, [l]]) => `<button class="btn ghost small" data-csv="${k}">${l}</button>`).join("")}</div>
    </div>
    <div class="group-title">Restaurer une sauvegarde</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Choisis un fichier <code>nousdeux-sauvegarde-….json</code>. Les éléments sont <b>ajoutés ou remis à jour</b> : rien de ce qui existe déjà n'est effacé. Ça marche aussi pour tout recopier dans un nouveau projet Supabase.</p>
      <label class="btn ghost" style="cursor:pointer">📂 Choisir un fichier de sauvegarde<input type="file" id="bk-file" accept=".json,application/json" hidden></label>
    </div>`;
  return {
    html, mount(root) {
      $("#bk-full", root).onclick = async () => {
        await loadAll().catch(() => {});
        const data = {
          app: "NousDeux", version: "1.3", exported_at: new Date().toISOString(),
          household: { name: S.household?.name }, members: S.members.map((m) => ({ id: m.id, display_name: m.display_name, color: m.color })),
          tables: Object.fromEntries(BACKUP_TABLES.map((t) => [t, S[t] || []])),
        };
        const ok = await deliverFile(`nousdeux-sauvegarde-${today()}.json`, "application/json", JSON.stringify(data, null, 1));
        if (ok) { store.set(LAST_BACKUP, new Date().toISOString()); toast("💾 Sauvegarde prête !"); render(); }
      };
      $("#bk-ics", root).onclick = () => deliverFile(`nousdeux-agenda-${today()}.ics`, "text/calendar", icsOfAgenda());
      $$("[data-csv]", root).forEach((b) => (b.onclick = () => deliverFile(`nousdeux-${b.dataset.csv}-${today()}.csv`, "text/csv", CSV_EXPORTS[b.dataset.csv][1]())));
      $("#bk-file", root).onchange = async (e) => {
        const file = e.target.files[0]; e.target.value = "";
        if (!file) return;
        let data;
        try { data = JSON.parse(await file.text()); } catch { return toast("⚠️ Ce fichier n'est pas une sauvegarde NousDeux"); }
        if (data?.app !== "NousDeux" || !data.tables) return toast("⚠️ Ce fichier n'est pas une sauvegarde NousDeux");
        restoreSheet(data);
      };
    },
  };
}

function restoreSheet(data) {
  const labels = { shopping_lists: "Listes de courses", shopping_items: "Articles", events: "Événements", tasks: "Tâches", vault_items: "Fiches du coffre", wishes: "Envies", special_dates: "Dates importantes", love_notes: "Petits mots", checklists: "Listes modèles", checklist_items: "Éléments de listes", shopping_favorites: "Achats fréquents", children: "Enfants", child_care: "Garde des enfants", child_log: "Journal des enfants", child_contacts: "Contacts utiles", health_items: "Rappels santé", health_docs: "Documents santé", recipes: "Recettes", task_notes: "Suivi des tâches", night_duty: "Nuits" };
  openSheet(`<h3>Restaurer cette sauvegarde ?</h3>
    <p class="hint">Faite le ${esc(fmtDMY.format(new Date(data.exported_at)))} · foyer « ${esc(data.household?.name || "?")} »</p>
    <div class="card" style="box-shadow:none;background:var(--bg)">${BACKUP_TABLES.map((t) => `<div class="switch"><span>${labels[t]}</span><b>${(data.tables[t] || []).length}</b></div>`).join("")}</div>
    <p class="hint">Les personnes sont reconnues par leur prénom (${esc((data.members || []).map((m) => m.display_name).join(", "))}).</p>
    <button class="btn" id="go">Restaurer</button><button class="btn ghost" id="no">Annuler</button>`, (root) => {
    $("#no", root).onclick = closeSheet;
    $("#go", root).onclick = async (ev) => {
      ev.target.disabled = true; ev.target.textContent = "Restauration en cours…";
      const map = {};
      for (const m of data.members || []) {
        const found = S.members.find((x) => x.display_name.trim().toLowerCase() === String(m.display_name).trim().toLowerCase());
        map[m.id] = found ? found.id : null;
      }
      const P = (id, fallback = null) => (id == null ? null : id in map ? map[id] ?? fallback : S.members.some((m) => m.id === id) ? id : fallback);
      const fix = (t, r) => {
        const x = { ...r, household_id: S.household.id };
        if ("owner_id" in x) x.owner_id = P(x.owner_id);
        if ("assignee_id" in x) x.assignee_id = P(x.assignee_id);
        if ("done_by" in x) x.done_by = P(x.done_by);
        if ("created_by" in x) x.created_by = P(x.created_by, S.me.id);
        if ("from_id" in x) x.from_id = P(x.from_id, S.me.id);
        if ("private_to" in x && x.private_to) x.private_to = P(x.private_to, S.me.id);
        if (t === "events") x.reminded = true;
        if (t === "tasks") x.remind_sent = true;
        return x;
      };
      let n = 0;
      try {
        for (const t of BACKUP_TABLES) {
          const rows = (data.tables[t] || []).map((r) => fix(t, r));
          for (let i = 0; i < rows.length; i += 200) { await api.rpc("nd_restore", { p_table: t, p_rows: rows.slice(i, i + 200) }); n += Math.min(200, rows.length - i); }
        }
        closeSheet(); toast(`✅ ${n} élément(s) restauré(s)`); scheduleReload("all");
      } catch (e) {
        ev.target.disabled = false; ev.target.textContent = "Réessayer";
        toast("⚠️ Restauration interrompue : " + (isNetErr(e) ? "pas de réseau" : e.message), "", 5000);
      }
    };
  });
}

