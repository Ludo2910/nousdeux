/* ------------------------------------------------------------------ */
/* Vue : Accueil                                                       */
/* ------------------------------------------------------------------ */
// Chaque bloc : [identifiant, icône, nom, visible par défaut, description]
const HOME_BLOCKS = [
  ["ouest", "📍", "Qui est où ?", true, "Présence à la maison selon le planning, heure de retour"],
  ["boutons", "➕", "Boutons d'ajout rapide", true, "Événement, tâche, course"],
  ["enfants", "👶", "Enfants", true, "Qui dépose, qui récupère, sieste en cours"],
  ["aujourdhui", "📅", "Agenda d'aujourd'hui", true, ""],
  ["semaine", "🗓️", "Cette semaine", true, "Les prochains jours de l'agenda"],
  ["compteurs", "🔢", "Compteurs", true, "Courses à acheter, tâches de l'autre"],
  ["mot", "💌", "Petit mot non lu", true, "S'affiche seulement s'il y a un mot à lire"],
  ["taches", "✅", "Mes tâches du jour", true, ""],
  ["compte", "⏳", "Comptes à rebours", true, "Les événements marqués « compte à rebours »"],
  ["rappels", "🔔", "À ne pas oublier", true, "Anniversaires et échéances du coffre à venir"],
  ["messages", "🚗", "Messages rapides", false, "« Je rentre », « Je suis au supermarché »…"],
  ["ajout", "✨", "Ajout rapide en texte", false, "« dentiste mardi 14h pour elle », dictée au micro"],
  ["activite", "📰", "Ce qu'a fait l'autre", false, "Ses dernières actions (48 h)"],
  ["courses", "🛒", "Aperçu des courses", false, "Les articles à acheter, à cocher directement"],
  ["maison", "🏠", "Prochains rappels maison", false, "VMC, chaudière, entretien…"],
  ["envie", "💡", "Idée du moment", false, "Une envie tirée au hasard"],
  ["listes", "📋", "Listes en cours", false, "Les listes modèles commencées"],
];
const HOME_KEY = "nousdeux-accueil-v3";
function homeLayout() {
  const saved = store.get(HOME_KEY, null);
  const known = new Set(HOME_BLOCKS.map((b) => b[0]));
  let order = (saved?.order || []).filter((k) => known.has(k));
  if (saved && !order.includes("enfants")) order.splice(Math.max(0, order.indexOf("boutons") + 1), 0, "enfants"); // v3.2 : juste sous les boutons
  for (const b of HOME_BLOCKS) if (!order.includes(b[0])) order.push(b[0]); // nouveaux blocs ajoutés à la fin
  const hidden = new Set(saved?.hidden || HOME_BLOCKS.filter((b) => !b[3]).map((b) => b[0]));
  if (saved && !saved.hidden) for (const b of HOME_BLOCKS) if (!b[3]) hidden.add(b[0]);
  return { order, hidden };
}

function viewHome() {
  const now = new Date();
  const h = now.getHours();
  const hello = h < 6 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const endToday = addDays(startOfDay(now), 1);
  const open = S.tasks.filter((t) => !t.done);
  const L = homeLayout();

  const blocks = {
    enfants: blockKids,
    mot: blockNote,
    compte: blockCountdowns,
    ouest: blockWhereIs,
    ajout: quickAddHTML,
    messages: blockQuickMsgs,
    activite: blockActivity,
    rappels: blockReminders,
    boutons: () => `<div class="quick5">${[["ev", "cal", "Événement", "#5B4FE0"], ["task", "check", "Tâche", "#2E9E62"], ["shop", "cart", "Course", "#E08A00"], ["mot", "note", "Mot", "#D9542F"], ["rentre", "car", "Je rentre", "#1E7BE6"]]
      .map(([k, i, l, c]) => `<button data-q="${k}"><span style="color:${c}">${icon(i, 24, 2)}</span>${l}</button>`).join("")}</div>`,
    aujourdhui: () => {
      const today = allEvents().filter((e) => sameDay(e.start_at, now)).sort((a, b) => a.start_at.localeCompare(b.start_at));
      return `<div class="sect"><h2>Aujourd'hui</h2><a href="#agenda">Agenda</a></div><div class="card list">${today.length ? today.map((e) => eventRow(e)).join("") : `<div class="empty">Rien de prévu aujourd'hui.</div>`}</div>`;
    },
    taches: () => {
      const mine = open.filter((t) => isMine(t.assignee_id) && (!t.due_at || new Date(t.due_at) < endToday))
        .sort((a, b) => (a.due_at || "9").localeCompare(b.due_at || "9") || b.priority - a.priority).slice(0, 6);
      return mine.length ? `<div class="sect"><h2>À faire aujourd'hui</h2><a href="#taches">Tout voir</a></div><div class="card list">${mine.map(taskRow).join("")}</div>` : "";
    },
    compteurs: () => {
      const toBuy = S.shopping_items.filter((i) => !i.checked).length;
      const partnerCount = S.partner ? open.filter((t) => t.assignee_id === S.partner.id).length : 0;
      const names = S.shopping_items.filter((i) => !i.checked).slice(0, 3).map((i) => i.name).join(", ");
      const mineOpen = open.filter((t) => t.assignee_id === S.me.id);
      return `<div class="tiles2"><a class="tile2" href="#courses"><span class="tt"><span style="color:#E08A00">${icon("cart", 22, 2)}</span><b>${toBuy}</b></span><span class="tl">Courses</span><small>${esc(names || "Rien à acheter")}</small></a>
        <a class="tile2" href="#taches"><span class="tt"><span style="color:#2E9E62">${icon("check", 22, 2)}</span><b>${mineOpen.length}</b></span><span class="tl">Pour toi</span><small>${esc(mineOpen[0]?.title || (partnerCount ? partnerCount + " pour " + (S.partner?.display_name || "l'autre") : "Rien en attente"))}</small></a></div>`;
    },
    semaine: () => {
      const up = allEvents().filter((e) => new Date(e.start_at) > endToday && new Date(e.start_at) < addDays(startOfDay(now), 8) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 5);
      return up.length ? `<div class="sect"><h2>À venir</h2><a href="#agenda">Agenda</a></div><div class="card list">${up.map((e) => eventRow(e, true)).join("")}</div>` : "";
    },
    courses: () => {
      const items = S.shopping_items.filter((i) => !i.checked).slice(0, 8);
      const n = S.shopping_items.filter((i) => !i.checked).length;
      return `<div class="card"><h2>🛒 Courses <a href="#courses">${n > items.length ? `+${n - items.length} › ` : "Ouvrir ›"}</a></h2>${items.length ? items.map((i) => `<div class="item"><button class="check" data-hcheck="${i.id}"></button><div class="name" data-hcheck="${i.id}">${esc(i.name)} ${i.qty ? `<span class="qty">· ${esc(i.qty)}</span>` : ""}</div></div>`).join("") : `<div class="empty">La liste est vide 🎉</div>`}</div>`;
    },
    maison: () => {
      const list = S.tasks.filter((t) => t.category === "maison" && !t.done && t.due_at).sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, 3);
      return list.length ? `<div class="card"><h2>🏠 Rappels maison <a href="#maison">Tout voir ›</a></h2>${list.map(taskRow).join("")}</div>` : "";
    },
    envie: () => {
      const pool = (S.wishes || []).filter((w) => !w.done && w.kind !== "cadeau");
      if (!pool.length) return "";
      const w = pool[(new Date().getDate() + pool.length) % pool.length]; // change chaque jour
      return `<a class="card idea" href="#moments"><span>${WISH_KIND[w.kind]?.[0] || "✨"}</span><div><small>Idée du moment</small><b>${esc(w.title)}</b>${w.notes ? `<div class="hint">${esc(w.notes)}</div>` : ""}</div></a>`;
    },
    listes: () => {
      const cl = (S.checklists || []).map((l) => { const it = (S.checklist_items || []).filter((i) => i.checklist_id === l.id); return { l, d: it.filter((i) => i.checked).length, n: it.length }; }).filter((x) => x.d > 0 && x.d < x.n);
      return cl.length ? `<div class="card"><h2>📋 Listes en cours <a href="#listes">Ouvrir ›</a></h2>${cl.map(({ l, d, n }) => `<a class="row" href="#listes" data-openlist="${l.id}" style="color:inherit;text-decoration:none"><div class="time" style="font-size:22px">${esc(l.icon)}</div><div class="main"><div class="title">${esc(l.name)}</div><div class="progress"><i style="width:${Math.round((d / n) * 100)}%"></i></div></div><span class="chip">${d}/${n}</span></a>`).join("")}</div>` : "";
    },
  };

  const body = L.order.filter((k) => !L.hidden.has(k)).map((k) => { const h = blocks[k](); return h ? `<div class="blk blk-${k}">${h}</div>` : ""; }).join("");
  const html = `
    <div class="top home-top"><div><div class="over">${esc(fmtDay.format(now))}</div><h1>${hello} ${esc(S.me.display_name)}</h1></div>
      <div class="top-actions"><a class="icon-btn" href="#recherche" title="Rechercher" aria-label="Rechercher">${icon("search", 20)}</a><button class="icon-btn" id="customize" title="Personnaliser l'accueil" aria-label="Personnaliser l'accueil">${icon("edit", 20)}</button></div></div>
    ${blockPushInvite()}
    ${(now.getDay() === 0 && h >= 12) || (now.getDay() === 1 && h < 12) ? `<a class="card rc-banner" href="#recap"><span class="app-ic" style="background:#5856D6">${icon("chart", 22, 2)}</span><span><b>Récap de la semaine</b><small>Ce qui n'est pas fait, et ce qui change la semaine qui vient</small></span><i>›</i></a>` : ""}
    <div class="home-grid">${body || `<div class="card"><div class="empty">Ton accueil est vide. Touche le crayon pour choisir ce que tu veux voir.</div></div>`}</div>
    ${!S.partner ? `<div class="card"><h2>💌 Invite ton/ta partenaire</h2><div class="hint">Envoie-lui le lien : il contient tout pour installer l'appli et rejoindre votre foyer.</div><div class="code" style="margin-top:8px">${esc(S.household?.invite_code || "")}</div><button class="btn" id="home-share" style="margin-top:10px">Envoyer le lien d'installation</button></div>` : ""}`;
  return {
    html, mount(root) {
      bindRows(root);
      bindPushCard(root);
      $("#customize", root).onclick = homeSheet;
      $("#home-share", root)?.addEventListener("click", shareInvite);
      bindQuickAdd(root);
      bindQuickMsgs(root);
      bindKidsHome(root);
      $$("[data-cd]", root).forEach((b) => (b.onclick = () => eventSheet(S.events.find((e) => e.id === b.dataset.cd))));
      $("#push-later", root)?.addEventListener("click", () => { store.set("nousdeux-push-later", true); render(); toast("D'accord ! Tu pourras les activer dans Plus → Notifications"); });
      $('[data-q="ev"]', root)?.addEventListener("click", () => eventSheet(null));
      $('[data-q="task"]', root)?.addEventListener("click", () => taskSheet(null));
      $('[data-q="shop"]', root)?.addEventListener("click", () => { location.hash = "courses"; setTimeout(() => $("#add-item")?.focus(), 60); });
      $('[data-q="mot"]', root)?.addEventListener("click", () => { location.hash = "mots"; setTimeout(() => $("#note")?.focus(), 80); });
      $('[data-q="rentre"]', root)?.addEventListener("click", homeSheetEta);
      $$("[data-hcheck]", root).forEach((b) => (b.onclick = () => safe(() => api.update("shopping_items", b.dataset.hcheck, { checked: true }), "🛒 Dans le caddie")));
      $$("[data-openlist]", root).forEach((a) => a.addEventListener("click", () => { S.checklistId = a.dataset.openlist; }));
    },
  };
}

// Feuille « Personnaliser l'accueil » : afficher / masquer et réordonner les blocs
function homeSheet() {
  const info = Object.fromEntries(HOME_BLOCKS.map((b) => [b[0], b]));
  const rows = () => {
    const L = homeLayout();
    return L.order.map((k, i) => { const [, ic, name, , desc] = info[k]; const on = !L.hidden.has(k); return `
      <div class="he-row ${on ? "" : "off"}">
        <label><input type="checkbox" data-hv="${k}" ${on ? "checked" : ""}><span>${ic} ${esc(name)}${desc ? `<small>${esc(desc)}</small>` : ""}</span></label>
        <button class="mini-btn" data-up="${k}" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
        <button class="mini-btn" data-down="${k}" ${i === L.order.length - 1 ? "disabled" : ""} aria-label="Descendre">↓</button>
      </div>`; }).join("");
  };
  openSheet(`<h3>Personnaliser l'accueil</h3>
    <p class="hint" style="margin-top:0">Coche ce que tu veux voir et range les blocs avec les flèches. C'est propre à ce téléphone.</p>
    <div class="home-edit"></div>
    <button class="btn" id="he-ok">Terminé</button>
    <button class="btn ghost" id="he-reset">Revenir à l'accueil d'origine</button>`, (root) => {
    const box = $(".home-edit", root);
    // On redessine seulement la liste (la fenêtre reste ouverte, sans clignoter)
    const paint = () => {
      box.innerHTML = rows();
      $$("[data-hv]", box).forEach((c) => (c.onchange = () => { const L = homeLayout(); c.checked ? L.hidden.delete(c.dataset.hv) : L.hidden.add(c.dataset.hv); save(L); }));
      $$("[data-up]", box).forEach((b) => (b.onclick = () => move(b.dataset.up, -1)));
      $$("[data-down]", box).forEach((b) => (b.onclick = () => move(b.dataset.down, 1)));
    };
    const save = (L) => { store.set(HOME_KEY, { order: L.order, hidden: [...L.hidden] }); render(); paint(); };
    const move = (k, d) => { const L = homeLayout(); const i = L.order.indexOf(k), j = i + d; if (j < 0 || j >= L.order.length) return; [L.order[i], L.order[j]] = [L.order[j], L.order[i]]; save(L); };
    paint();
    $("#he-ok", root).onclick = closeSheet;
    $("#he-reset", root).onclick = () => { store.del(HOME_KEY); render(); paint(); toast("Accueil d'origine rétabli"); };
  });
}

