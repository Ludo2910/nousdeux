/* ------------------------------------------------------------------ */
/* v4.7 : balayer du doigt pour changer d'onglet, puis de page du dock */
/* ------------------------------------------------------------------ */
S.swipeDir = 0;
const dockOrder = () => (store.get(DOCK_KEY, null) || DOCK_DEFAULT).filter((k) => ROUTES[k]);
// Onglets de la page : « Calendrier | Planning », « Aujourd'hui | Demain »… (pas ceux d'un formulaire)
const pageTabs = () => [...$$("main.screen .segbar, main.screen .seg")].find((t) => !t.closest("form, .sheet") && t.offsetParent);
// Où mène un balayage : une page (on peut la dessiner à côté) ou un onglet sur place
function swipeTarget(dir) {
  const tabs = pageTabs();
  if (tabs) {
    const items = $$("a, button", tabs), i = items.findIndex((x) => x.classList.contains("on"));
    const n = i >= 0 ? items[i + dir] : null;
    if (n) { const h = n.getAttribute("href"); return h && h.startsWith("#") && ROUTES[h.slice(1)] ? { route: h.slice(1) } : { click: n }; }
  }
  const d = dockOrder(), r = route();
  let i = d.indexOf(r);
  if (i < 0) { // page hors du dock (Planning, Santé…) : on se repère sur sa page « parent »
    const pi = d.indexOf(ROUTES[r]?.parent);
    if (pi < 0) return null;
    if (dir < 0) return { route: d[pi] };
    i = pi;
  }
  return d[i + dir] ? { route: d[i + dir] } : null;
}
// Le contenu d'une page, sans l'afficher (pour la faire glisser à côté de l'actuelle)
function pageHTML(r) {
  let { html } = ROUTES[r].view();
  html = sober(html);
  if (r !== "accueil" && APP_COLORS[r] && ROUTE_ICON[r]) html = html.replace("<h1>", `<h1 class="with-ic"><span class="h-ic" style="background:${APP_COLORS[r]}">${icon(ROUTE_ICON[r], 20, 2.2)}</span>`);
  return html;
}
function swipeDots() {
  const d = dockOrder(), r = route(), cur = d.includes(r) ? r : ROUTES[r]?.parent;
  let el = $("#swipe-dots");
  if (!el) { el = document.createElement("div"); el.id = "swipe-dots"; document.body.append(el); }
  el.innerHTML = d.map((k) => `<i class="${k === cur ? "on" : ""}" style="--app:${APP_COLORS[k] || (k === "accueil" ? "#5B4FE0" : "#8E8E93")}"></i>`).join("");
  el.classList.add("show"); clearTimeout(swipeDots.t); swipeDots.t = setTimeout(() => el.classList.remove("show"), 1100);
}
(function bindSwipe() {
  // Comme un carrousel : la page actuelle suit le doigt et la suivante arrive collée à elle, d'un seul tenant
  let x0, y0, t0, mode, main, ghost, rect, tgt = {}, lastX, lastT, vx = 0;
  const W = () => innerWidth;
  const scrollsX = (el) => { for (; el && el !== document.body; el = el.parentElement) { const o = getComputedStyle(el).overflowX; if ((o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth + 2) return true; } return false; };
  const ghostFor = (dir) => {
    if (dir in tgt) return tgt[dir];
    const t = swipeTarget(dir); let g = null;
    if (t?.route) {
      try {
        g = document.createElement("div"); g.className = "sw-ghost" + (t.route === "accueil" ? " on-spring" : "");
        g.innerHTML = `<main class="screen">${pageHTML(t.route)}</main>`;
        Object.assign(g.style, { top: Math.max(0, rect.top) + "px", left: rect.left + "px", width: rect.width + "px", transform: `translateX(${dir * W()}px)` });
        document.body.append(g);
      } catch { g?.remove(); g = null; }
    }
    return (tgt[dir] = t ? { ...t, g } : null);
  };
  const clean = () => { for (const k in tgt) tgt[k]?.g?.remove(); tgt = {}; ghost = null; };
  const place = (dx, anim) => {
    const tr = anim ? `transform ${anim}ms cubic-bezier(.25,.8,.25,1)` : "none";
    main.style.transition = tr; main.style.transform = dx ? `translateX(${dx}px)` : "";
    for (const k in tgt) { const g = tgt[k]?.g; if (g) { g.style.transition = tr; g.style.transform = `translateX(${dx + k * W()}px)`; } }
  };
  document.addEventListener("touchstart", (e) => {
    mode = null; main = null;
    if (e.touches.length !== 1 || S.springEdit || $("#sheet-root")?.children.length || $(".sw-ghost")) return;
    const t = e.target, tc = e.touches[0];
    if (!t.closest("main.screen") || t.closest("input, select, textarea, [contenteditable], .no-swipe, .apps.editing") || scrollsX(t)) return;
    if (tc.clientX < 24 || tc.clientX > innerWidth - 24) return; // le bord de l'écran : geste « retour » du téléphone
    x0 = lastX = tc.clientX; y0 = tc.clientY; t0 = lastT = Date.now(); vx = 0; mode = "?"; main = $("main.screen"); tgt = {};
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!mode || mode === "v") return;
    const x = e.touches[0].clientX, dx = x - x0, dy = e.touches[0].clientY - y0, now = Date.now();
    if (mode === "?") { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; mode = Math.abs(dx) > Math.abs(dy) * 1.3 ? "h" : "v"; if (mode === "v") return; rect = main.getBoundingClientRect(); }
    vx = (x - lastX) / Math.max(1, now - lastT); lastX = x; lastT = now;
    const dir = dx < 0 ? 1 : -1, t = ghostFor(dir);
    place(t ? dx : dx * 0.25); // rien de ce côté : petit effet élastique
  }, { passive: true });
  document.addEventListener("touchend", () => {
    if (mode !== "h") { mode = null; return; }
    mode = null;
    const dx = lastX - x0, dir = dx < 0 ? 1 : -1, t = tgt[dir];
    const go = t && (Math.abs(dx) > W() * 0.3 || (Math.abs(vx) > 0.35 && Math.sign(-vx) === dir));
    if (!go) { place(0, 220); setTimeout(() => { main.style.transition = ""; clean(); }, 230); return; }
    const left = W() - Math.abs(dx), ms = Math.max(120, Math.min(260, left / Math.max(Math.abs(vx), 1.4)));
    if (t.g) {
      place(-dir * W(), ms);
      setTimeout(() => {
        const keep = t.g; delete tgt[dir]; clean();
        S.swipeDir = 0; S.swipeQuiet = true; location.hash = t.route; navigator.vibrate?.(6);
        // la vraie page remplace l'image glissée, sans aucun saut
        requestAnimationFrame(() => requestAnimationFrame(() => keep.remove()));
        swipeDots();
      }, ms);
    } else { // onglet sur place (ex. Aujourd'hui / Demain) : glisse et revient de l'autre côté
      place(-dir * W(), ms);
      setTimeout(() => { clean(); t.click.click(); const m = $("main.screen"); m.style.transition = "none"; m.style.transform = `translateX(${dir * W() * 0.5}px)`; requestAnimationFrame(() => { m.style.transition = "transform 180ms cubic-bezier(.25,.8,.25,1)"; m.style.transform = ""; }); }, ms);
    }
  }, { passive: true });
})();

/* ---------- Lignes réutilisables ---------- */
// Événements NousDeux + événements importés de Google / iCloud
const allEvents = () => {
  const years = new Set([new Date().getFullYear(), S.calMonth.getFullYear()]);
  const sd = [];
  for (const d of S.special_dates || []) for (const y of years) {
    const dt = new Date(y, d.month - 1, Math.min(d.day, new Date(y, d.month, 0).getDate()), 8, 0);
    sd.push({ id: "sd-" + d.id + y, sd: true, title: `${SD_ICON[d.kind] || "⭐"} ${d.title}${d.year && d.kind !== "fete" ? ` (${y - d.year} ans)` : ""}`, start_at: dt.toISOString(), all_day: true, owner_id: null });
  }
  // Agenda commun (ex. un Google Agenda partagé) : affiché en « Nous deux », une seule fois même si vous l'avez branché tous les deux
  const seen = new Set();
  const ext = (S.external_events || []).filter((x) => !x.shared || (!seen.has(x.uid + x.start_at) && seen.add(x.uid + x.start_at)))
    .map((x) => ({ ...x, ext: true, owner_id: x.shared ? null : x.profile_id }));
  return S.events.concat(ext, sd);
};
function eventRow(ev, showDate = false) {
  const d = new Date(ev.start_at);
  const time = ev.all_day ? "Journée" : hm(d);
  const right = showDate ? `<div class="when"><b>${esc(shortDay(d))}</b><small>${esc(time)}</small></div>` : `<div class="when"><b>${esc(time)}</b></div>`;
  if (ev.sd) {
    return `<a class="row ev" href="#moments" style="color:inherit;text-decoration:none">
    <div class="bar" style="background:#E08A00"></div><div class="main"><div class="title">${esc(ev.title)}</div><div class="meta">Date importante</div></div>${right}</a>`;
  }
  if (ev.ext) {
    const from = ev.shared ? "Agenda commun" : `Agenda perso de ${esc(personName(ev.owner_id))}`;
    return `<div class="row ev ext" data-extid="${esc(ev.id)}">
    <div class="bar" style="background:${esc(evColor(ev))}"></div>
    <div class="main"><div class="title">${esc(ev.title)}</div><div class="meta">${from}${ev.location ? " · " + esc(ev.location) : ""}</div></div>${right}
  </div>`;
  }
  return `<div class="row ev" data-ev="${ev.id}">
    <div class="bar" style="background:${esc(evColor(ev))}"></div>
    <div class="main"><div class="title">${esc(ev.title)}</div>
      <div class="meta">${esc(personName(ev.owner_id))}${ev.location ? " · " + esc(ev.location) : ""}${ev.remind_minutes != null ? " · rappel" : ""}</div></div>${right}
  </div>`;
}
// « Demain », « Lun. 30 », « Mar. 1 déc. »
function shortDay(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  const w = fmtWeekday.format(d).replace(/^./, (c) => c.toUpperCase());
  return `${w} ${d.getDate()}${d.getMonth() !== new Date().getMonth() ? " " + new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(d) : ""}`;
}
// v4.15 : notes et suivi visibles directement sur la tâche (sans ouvrir la fiche)
S.taskOpen = new Set();
function taskBody(t) {
  const ns = taskNotes(t.id), open = S.taskOpen.has(t.id);
  if (!open && !ns.length && !t.notes) return "";
  const l = ns[ns.length - 1], wait = l && !t.done && /^(⏳|🔁)/.test(l.text) && Date.now() - new Date(l.created_at) > 3 * 864e5;
  const who = (n) => (n.created_by === S.me.id ? "Moi" : esc(personName(n.created_by)));
  const shown = open ? ns : ns.slice(-2);
  return `<div class="t-body ${open ? "open" : ""}" data-tbody="${t.id}">
    ${wait ? `<div class="tn-relance">🔁 À relancer : pas de nouvelles depuis ${Math.floor((Date.now() - new Date(l.created_at)) / 864e5)} jours</div>` : ""}
    ${t.notes ? `<div class="t-notes">📝 ${esc(t.notes).replace(/\n/g, "<br>")}</div>` : ""}
    ${shown.length ? `<div class="t-suivi">${!open && ns.length > 2 ? `<div class="t-more">… ${ns.length - 2} plus ancienne${ns.length - 2 > 1 ? "s" : ""}</div>` : ""}${shown.map((n) => `<div class="t-sv"><span class="t-sv-d" style="background:${esc(S.members.find((m) => m.id === n.created_by)?.color || "#888")}"></span><div><small>${esc(noteWhen(n.created_at))} · ${who(n)}</small><div>${esc(n.text)}</div></div></div>`).join("")}</div>` : ""}
    ${open ? `<div class="t-quick">${TN_QUICK.slice(0, 4).map((q) => `<button type="button" data-tq="${t.id}" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      <div class="t-add"><input data-tnin="${t.id}" placeholder="Ajouter au suivi…" enterkeyhint="send"><button type="button" data-tnadd="${t.id}" aria-label="Ajouter">➤</button></div>` : ""}
  </div>`;
}
async function addTaskNote(t, text) {
  text = text.trim(); if (!text) return;
  const r = await safe(() => api.insert("task_notes", { household_id: S.household.id, task_id: t.id, text }));
  const row = r && r.id ? r : { id: "tmp" + Date.now(), task_id: t.id, text };
  if (!(S.task_notes ||= []).some((n) => n.id === row.id)) S.task_notes.push({ created_by: S.me.id, created_at: new Date().toISOString(), ...row });
  render();
}
function taskRow(t) {
  const late = t.due_at && !t.done && new Date(t.due_at) < (hasTime(t.due_at) ? new Date() : startOfDay(new Date()));
  const canNudge = !t.done && t.assignee_id !== S.me.id && S.partner;
  return `<div class="row ${t.done ? "done" : ""}" data-task="${t.id}">
    <button class="check ${t.done ? "on" : ""}" data-toggle="${t.id}" aria-label="Terminer">${t.done ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' : ""}</button>
    <div class="main" data-edit="${t.id}"><div class="title">${t.priority === 2 ? '<span class="prio" aria-label="Important"></span>' : ""}${esc(t.title)}</div>
      <div class="meta">${t.due_at ? `<span class="${late ? "late" : ""}">${esc(dueLabel(t.due_at))}</span> · ` : ""}${esc(personName(t.assignee_id))}${t.recurrence !== "none" ? ` · ${esc(recLabel(t.recurrence, t.rec_interval))}` : ""}${t.category === "maison" ? " · Maison" : ""}</div></div>
    <button class="mini-btn tx-btn ${S.taskOpen?.has(t.id) ? "on" : ""}" data-tx="${t.id}" title="Notes et suivi" aria-label="Notes et suivi">${icon("note", 18)}${taskNotes(t.id).length ? `<i>${taskNotes(t.id).length}</i>` : ""}</button>
    ${canNudge ? `<button class="mini-btn" data-nudge="${t.id}" title="Lui rappeler gentiment" aria-label="Lui rappeler">${icon("bell", 18)}</button>` : ""}
    ${taskBody(t)}
  </div>`;
}
function bindRows(root) {
  $$("[data-ev]", root).forEach((el) => (el.onclick = () => eventSheet(S.events.find((e) => e.id === el.dataset.ev))));
  $$("[data-extid]", root).forEach((el) => (el.onclick = () => { const ev = allEvents().find((e) => e.ext && String(e.id) === el.dataset.extid); if (ev) extSheet(ev); }));
  $$("[data-edit]", root).forEach((el) => (el.onclick = () => taskSheet(S.tasks.find((t) => t.id === el.dataset.edit))));
  $$("[data-toggle]", root).forEach((el) => (el.onclick = () => toggleTask(S.tasks.find((t) => t.id === el.dataset.toggle))));
  $$("[data-nudge]", root).forEach((el) => (el.onclick = () => safe(() => api.rpc("nudge_task", { p_task: el.dataset.nudge }), api.demo ? null : "👋 Rappel envoyé !")));
  // notes et suivi sur la tâche elle-même
  const tk = (id) => S.tasks.find((t) => t.id === id);
  $$("[data-tx]", root).forEach((el) => (el.onclick = (e) => { e.stopPropagation(); const id = el.dataset.tx; S.taskOpen.has(id) ? S.taskOpen.delete(id) : S.taskOpen.add(id); render(); if (S.taskOpen.has(id)) setTimeout(() => $(`[data-tnin="${id}"]`)?.focus(), 50); }));
  $$("[data-tbody]", root).forEach((el) => (el.onclick = (e) => { if (e.target.closest("input, button")) return; const id = el.dataset.tbody; if (!S.taskOpen.has(id)) { S.taskOpen.add(id); render(); } }));
  $$("[data-tq]", root).forEach((b) => (b.onclick = () => { const i = $(`[data-tnin="${b.dataset.tq}"]`, root); i.value = (i.value ? i.value.trim() + " · " : "") + b.dataset.q + " "; i.focus(); }));
  $$("[data-tnadd]", root).forEach((b) => (b.onclick = () => { const i = $(`[data-tnin="${b.dataset.tnadd}"]`, root); addTaskNote(tk(b.dataset.tnadd), i.value); }));
  $$("[data-tnin]", root).forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addTaskNote(tk(i.dataset.tnin), i.value); } }));
}

