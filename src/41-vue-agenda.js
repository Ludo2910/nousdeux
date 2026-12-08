/* ------------------------------------------------------------------ */
/* Vue : Agenda                                                        */
/* ------------------------------------------------------------------ */
/* v4.8 : vue mois façon Google Agenda (les événements écrits dans les cases, les séjours en bandeau) */
const isoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
function evSpan(e) {
  const s0 = startOfDay(new Date(e.start_at));
  let en = e.end_at ? new Date(e.end_at) : null, last = s0;
  if (en) {
    if (e.all_day || (en.getHours() === 0 && en.getMinutes() === 0)) en = new Date(en.getTime() - 1); // fin « exclusive » à minuit
    const l = startOfDay(en); if (l > s0) last = l;
  }
  return [s0, last];
}
function monthGrid(m, sel, today) {
  const first = new Date(m.getFullYear(), m.getMonth(), 1), off = (first.getDay() + 6) % 7;
  const start = addDays(first, -off);
  const weeks = Math.ceil((off + new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()) / 7);
  const end = addDays(start, weeks * 7);
  const desk = innerWidth >= 900;
  const rowH = Math.max(86, Math.min(desk ? 160 : 132, Math.floor((innerHeight - (desk ? 220 : 300)) / weeks)));
  const N = Math.max(2, Math.floor((rowH - 26) / 18)); // lignes d'événements visibles par case
  const items = [];
  allEvents().forEach((e) => { const [a, b] = evSpan(e); if (b < start || a >= end) return; items.push({ a, b, t: e.title, c: evColor(e), ad: !!e.all_day || b > a, k: e.start_at }); });
  S.tasks.filter((t) => t.due_at && !t.done).forEach((t) => { const a = startOfDay(new Date(t.due_at)); if (a < start || a >= end) return; items.push({ a, b: a, t: t.title, c: personColor(t.assignee_id), task: true, k: t.due_at }); });
  const dn = (x, y) => Math.round((startOfDay(x) - startOfDay(y)) / 864e5);
  let rows = "";
  for (let w = 0; w < weeks; w++) {
    const ws = addDays(start, w * 7), we = addDays(ws, 6);
    const segs = items.filter((it) => it.b >= ws && it.a <= we).map((it) => ({ ...it, c1: Math.max(0, dn(it.a, ws)), c2: Math.min(6, dn(it.b, ws)), cl: it.a < ws, cr: it.b > we }))
      .sort((x, y) => (y.c2 - y.c1) - (x.c2 - x.c1) || (y.ad - x.ad) || (!!x.task - !!y.task) || String(x.k).localeCompare(String(y.k)));
    const lanes = [];
    for (const sg of segs) {
      let l = 0; while (lanes[l] && lanes[l].slice(sg.c1, sg.c2 + 1).some(Boolean)) l++;
      (lanes[l] ||= Array(7).fill(false)).fill(true, sg.c1, sg.c2 + 1); sg.l = l;
    }
    const used = [...Array(7)].map((_, c) => segs.filter((sg) => sg.c1 <= c && c <= sg.c2).reduce((mx, sg) => Math.max(mx, sg.l + 1), 0));
    const vis = (sg, c) => sg.l < N - 1 || used[c] <= N;
    let chips = "";
    for (const sg of segs) {
      // une barre peut être coupée là où une case déborde (« +2 »)
      for (let c = sg.c1; c <= sg.c2; ) {
        if (!vis(sg, c)) { c++; continue; }
        let c2 = c; while (c2 + 1 <= sg.c2 && vis(sg, c2 + 1)) c2++;
        chips += `<i class="mw-ev ${sg.task ? "task" : ""} ${sg.ad ? "" : "timed"} ${c === sg.c1 && sg.cl ? "cl" : ""} ${c2 === sg.c2 && sg.cr ? "cr" : ""}" style="grid-column:${c + 2}/${c2 + 3};grid-row:${sg.l + 2};--c:${esc(sg.c)}">${sg.task ? "✓ " : ""}${esc(sg.t)}</i>`;
        c = c2 + 1;
      }
    }
    for (let c = 0; c < 7; c++) if (used[c] > N) chips += `<i class="mw-more" style="grid-column:${c + 2};grid-row:${N + 1}">+${segs.filter((sg) => sg.c1 <= c && c <= sg.c2 && sg.l >= N - 1).length}</i>`;
    rows += `<div class="mw-row" style="height:${rowH}px;grid-template-rows:24px repeat(${N}, 16px)">
      <div class="mw-wk">${isoWeek(ws)}</div>
      ${[...Array(7)].map((_, c) => { const d = addDays(ws, c); return `<button class="mw-day ${d.getMonth() !== m.getMonth() ? "out" : ""} ${sameDay(d, today) ? "today" : ""} ${sameDay(d, sel) ? "sel" : ""}" data-day="${ymd(d)}" style="grid-column:${c + 2}"><span class="mw-n">${d.getDate()}</span></button>`; }).join("")}
      ${chips}</div>`;
  }
  return `<div class="mw"><div class="mw-dow"><span></span>${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d, i) => `<span class="${i === (today.getDay() + 6) % 7 && sameDay(startOfDay(today), today) && today >= start && today < end ? "on" : ""}">${d}</span>`).join("")}</div>${rows}</div>`;
}
function viewAgenda() {
  const m = S.calMonth;
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const today = new Date();
  const days = [];
  for (let i = 0; i < 42; i++) days.push(addDays(start, i));
  const evByDay = {};
  allEvents().forEach((e) => { const k = ymd(new Date(e.start_at)); (evByDay[k] ||= []).push(e); });
  const tasksByDay = {};
  S.tasks.filter((t) => t.due_at && !t.done).forEach((t) => { const k = ymd(new Date(t.due_at)); (tasksByDay[k] ||= []).push(t); });

  const sel = S.calSel;
  const selEvents = (evByDay[ymd(sel)] || []).sort((a, b) => (b.all_day - a.all_day) || a.start_at.localeCompare(b.start_at));
  const selTasks = tasksByDay[ymd(sel)] || [];
  const html = `
    <div class="top"><h1>Agenda</h1><button class="icon-btn today-btn" id="today" title="Revenir à aujourd'hui">Auj.</button></div>
    <div class="segbar"><a class="on" href="#agenda">Calendrier</a><a href="#planning">Planning</a></div>
    <div class="agenda-split"><div class="agenda-month">
    <div class="card">
      <div class="cal-head"><button class="icon-btn" id="prev">‹</button><h2>${esc(fmtMonth.format(m))}</h2><button class="icon-btn" id="next">›</button></div>
      ${monthGrid(m, sel, today)}
    </div>
    </div><div class="agenda-day">
    <div class="group-title">${esc(fmtDay.format(sel))}</div>
    <div class="card">
      ${selEvents.length ? selEvents.map((e) => eventRow(e)).join("") : `<div class="empty">Aucun événement ce jour-là.</div>`}
      ${selTasks.length ? `<div class="group-title" style="margin-top:10px">Tâches à faire</div>${selTasks.map(taskRow).join("")}` : ""}
    </div></div></div>
    <div class="hint" style="text-align:center">
      <span class="dot" style="background:${esc(S.me.color)}"></span> ${esc(S.me.display_name)}
      ${S.partner ? `&nbsp; <span class="dot" style="background:${esc(S.partner.color)}"></span> ${esc(S.partner.display_name)}` : ""}
      &nbsp; <span class="dot" style="background:${BOTH_COLOR}"></span> Nous deux
    </div>`;
  return {
    html, fab: () => eventSheet(null, S.calSel),
    mount(root) {
      bindRows(root);
      $("#prev", root).onclick = () => { S.calMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1); render(); };
      $("#next", root).onclick = () => { S.calMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1); render(); };
      $("#today", root).onclick = () => { S.calMonth = startOfDay(new Date()); S.calSel = startOfDay(new Date()); render(); };
      $$("[data-day]", root).forEach((b) => (b.onclick = () => {
        const [y, mo, d] = b.dataset.day.split("-").map(Number);
        S.calSel = new Date(y, mo - 1, d);
        if (mo - 1 !== m.getMonth()) S.calMonth = new Date(y, mo - 1, 1);
        render();
      }));
    },
  };
}

/* v4.9 : couleur des événements par nom (« Violon » → tous les « Violon ») */
const EV_COLORS = [["#D50000", "Tomate"], ["#E67C73", "Flamant"], ["#F4511E", "Mandarine"], ["#F6BF26", "Banane"], ["#33B679", "Sauge"], ["#0B8043", "Basilic"], ["#039BE5", "Paon"], ["#3F51B5", "Myrtille"], ["#7986CB", "Lavande"], ["#8E24AA", "Raisin"], ["#795548", "Cacao"], ["#616161", "Graphite"]];
const evKey = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const colorRule = (title) => { const k = evKey(title); return k ? (S.event_colors || []).find((r) => r.key === k) : null; };
const evColor = (e) => colorRule(e.title)?.color || personColor(e.owner_id);
// Rendez-vous ou activité (et pour qui), retenu pour tous les événements du même nom
async function setKindRule(title, patch, msg) {
  const k = evKey(title); if (!k) return;
  const ex = colorRule(title);
  if (ex) await safe(() => api.update("event_colors", ex.id, patch), msg);
  else await safe(() => api.insert("event_colors", { household_id: S.household.id, key: k, label: title.trim(), color: null, ...patch }), msg);
}
function kindHTML(ev) {
  const r = colorRule(ev.title), act = isActivity(ev), auto = !r?.kind, w = r?.who || (ev.owner_id ? ev.owner_id : "both");
  return `<label class="f">C'est…</label>
    <div class="seg" id="ev-kind"><button type="button" data-kind="rdv" class="${!act ? "on" : ""}">📅 Rendez-vous</button><button type="button" data-kind="activite" class="${act ? "on" : ""}">🎨 Activité du planning</button></div>
    <p class="hint">${auto ? (act ? "Reconnu tout seul : il revient chaque semaine le même jour." : "Ponctuel : affiché comme un rendez-vous.") : "Choisi à la main pour tous les « " + esc(ev.title) + " »."} Une activité s'affiche dans le Planning et ne compte pas comme un rendez-vous dans les récaps.</p>
    <div id="ev-who" ${act ? "" : "hidden"}><label class="f">Pour qui, dans le planning ?</label>
    <div class="seg">${[[S.me.id, "Moi"], ...(S.partner ? [[S.partner.id, S.partner.display_name]] : []), ["both", "Nous deux"]].map(([v, l]) => `<button type="button" data-who="${v}" class="${w === v ? "on" : ""}">${esc(l)}</button>`).join("")}</div></div>`;
}
function bindKind(root, ev) {
  $$("[data-kind]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-kind]", root).forEach((x) => x.classList.toggle("on", x === b));
    $("#ev-who", root).hidden = b.dataset.kind !== "activite";
    await setKindRule(ev.title, { kind: b.dataset.kind }, b.dataset.kind === "activite" ? `🎨 « ${ev.title} » va dans le Planning` : `📅 « ${ev.title} » est un rendez-vous`);
  }));
  $$("[data-who]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-who]", root).forEach((x) => x.classList.toggle("on", x === b));
    await setKindRule(ev.title, { who: b.dataset.who, kind: "activite" }, `🎨 « ${ev.title} » : ${b.textContent}`);
  }));
}
const sameName = (title) => { const k = evKey(title); return allEvents().filter((e) => evKey(e.title) === k).length; };
function paletteHTML(title, cur) {
  return `<div class="ev-pal">${EV_COLORS.map(([c, n]) => `<button type="button" data-col="${c}" title="${n}" class="${cur === c ? "on" : ""}" style="--c:${c}"></button>`).join("")}<button type="button" data-col="" title="Couleur de la personne" class="none ${cur ? "" : "on"}">✕</button></div>`;
}
async function setColorRule(title, color) {
  const k = evKey(title); if (!k) return toast("✏️ Écris d'abord le titre");
  const ex = colorRule(title), n = sameName(title), lab = `« ${title.trim()} »`;
  if (!color) { if (ex) await safe(() => ex.kind || ex.who ? api.update("event_colors", ex.id, { color: null }) : api.remove("event_colors", ex.id), `Couleur retirée : ${lab} reprend la couleur de la personne`); return; }
  if (ex) await safe(() => api.update("event_colors", ex.id, { color, label: title.trim() }), `🎨 ${n > 1 ? `Les ${n} ${lab}` : lab} changent de couleur`);
  else await safe(() => api.insert("event_colors", { household_id: S.household.id, key: k, label: title.trim(), color }), `🎨 ${n > 1 ? `Les ${n} ${lab}` : `${lab} et les prochains du même nom`} en couleur`);
}
function bindPalette(root, getTitle) {
  $$("[data-col]", root).forEach((b) => (b.onclick = async () => {
    $$("[data-col]", b.parentElement).forEach((x) => x.classList.toggle("on", x === b));
    await setColorRule(getTitle(), b.dataset.col);
  }));
}
// Événement venu de Google / iCloud : on le montre, et on peut choisir sa couleur
function extSheet(ev) {
  const d = new Date(ev.start_at), n = sameName(ev.title);
  openSheet(`<h3>${esc(ev.title)}</h3>
    <p class="hint">${esc(fmtDay.format(d))}${ev.all_day ? "" : " · " + hm(d)}${ev.end_at && !ev.all_day ? " → " + hm(new Date(ev.end_at)) : ""}${ev.location ? `<br>📍 ${esc(ev.location)}` : ""}<br>${ev.shared ? "💞 Agenda commun (Google)" : `🔒 Agenda perso de ${esc(personName(ev.owner_id))}`}</p>
    <label class="f">Couleur${n > 1 ? ` · s'applique aux ${n} « ${esc(ev.title)} »` : ""}</label>${paletteHTML(ev.title, colorRule(ev.title)?.color)}
    <p class="hint">Les prochains « ${esc(ev.title)} » prendront aussi cette couleur, pour vous deux. Pour modifier l'événement lui-même, passe par ${ev.shared || ev.owner_id === S.me.id ? "Google Agenda" : "son agenda"}.</p>
    ${ev.all_day ? "" : kindHTML(ev)}
    <button class="btn ghost" type="button" id="close">Fermer</button>`, (root) => {
    bindPalette(root, () => ev.title);
    if (!ev.all_day) bindKind(root, ev);
    $("#close", root).onclick = closeSheet;
  });
}
function eventSheet(ev, defaultDay, preset = {}) {
  const isNew = !ev;
  const d = ev ? new Date(ev.start_at) : preset.start ? new Date(preset.start) : (() => { const x = new Date(defaultDay || new Date()); const n = new Date(); x.setHours(n.getHours() + 1, 0, 0, 0); return x; })();
  const end = ev?.end_at ? new Date(ev.end_at) : null;
  const who = ev ? (ev.owner_id ?? "both") : (preset.who ?? "both");
  ev = ev || (preset.title || preset.all_day ? { title: preset.title, all_day: preset.all_day, _p: true } : null);
  const rem = !isNew ? (ev.remind_minutes ?? "none") : (S.me.remind_default === undefined ? 30 : (S.me.remind_default ?? "none"));
  const rem2 = !isNew ? (ev.remind2_minutes ?? "none") : (S.me.remind2_default ?? "none");
  openSheet(`
    <h3>${isNew ? "Nouvel événement" : "Modifier l'événement"}</h3>
    <form id="f">
      <label class="f">Titre</label><input name="title" required value="${esc(ev?.title || "")}" placeholder="Ex : Rendez-vous chez le notaire">
      <label class="f">Couleur <small class="hint" style="font-weight:400">· pour tous les événements du même nom</small></label>${paletteHTML(ev?.title || "", colorRule(ev?.title)?.color)}${ev && !ev.all_day ? kindHTML(ev) : ""}
      <label class="f">Pour qui ?</label>${segHTML("who", whoOptions(), who)}
      <label class="f">Date</label><input type="date" name="date" required value="${ymd(d)}">
      <div class="switch"><span>Toute la journée</span><input type="checkbox" name="all_day" ${ev?.all_day ? "checked" : ""}></div>
      <div class="two" id="times" ${ev?.all_day ? 'style="display:none"' : ""}>
        <div><label class="f">Début</label><input type="time" name="start" value="${hm(d)}"></div>
        <div><label class="f">Fin (facultatif)</label><input type="time" name="end" value="${end ? hm(end) : ""}"></div>
      </div>
      <div class="two"><div><label class="f">1er rappel</label>
      <select name="remind">${remindOpts(rem)}</select></div><div><label class="f">2e rappel</label><select name="remind2">${remindOpts(rem2)}</select></div></div>
      <div class="switch"><span>⏳ Compte à rebours sur l'accueil<br><small class="hint">Ex. « Vacances dans 12 jours »</small></span><input type="checkbox" name="countdown" ${ev?.countdown ? "checked" : ""}></div>
      <label class="f">Lieu</label><input name="location" value="${esc(ev?.location || "")}" placeholder="Facultatif">
      <label class="f">Notes</label><textarea name="notes" placeholder="Facultatif">${esc(ev?.notes || "")}</textarea>
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    f.all_day.onchange = () => ($("#times", root).style.display = f.all_day.checked ? "none" : "");
    if (isNew) setTimeout(() => f.title.focus(), 150);
    bindPalette(root, () => f.title.value);
    if (ev && !ev.all_day && $("#ev-kind", root)) bindKind(root, ev);
    f.title.addEventListener("change", () => { const c = colorRule(f.title.value)?.color || ""; $$("[data-col]", root).forEach((x) => x.classList.toggle("on", x.dataset.col === c)); });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const allDay = f.all_day.checked;
      const whoV = segVal(root, "who");
      const startIso = fromInputs(f.date.value, allDay ? "08:00" : f.start.value || "09:00");
      let endIso = !allDay && f.end.value ? fromInputs(f.date.value, f.end.value) : null;
      if (endIso && endIso < startIso) endIso = null;
      const row = {
        title: f.title.value.trim(), start_at: startIso, end_at: endIso, all_day: allDay,
        owner_id: whoV === "both" ? null : whoV, location: f.location.value.trim() || null, notes: f.notes.value.trim() || null,
        remind_minutes: f.remind.value === "none" ? null : Number(f.remind.value), reminded: false, countdown: f.countdown.checked,
      };
      const r2 = remindVal(f.remind2.value);
      if (r2 != null || (ev && ev.remind2_minutes != null)) Object.assign(row, { remind2_minutes: r2, reminded2: false });
      closeSheet();
      if (isNew) await safe(() => api.insert("events", { household_id: S.household.id, ...row }), "📅 Événement ajouté");
      else await safe(() => api.update("events", ev.id, row), "Enregistré");
      S.calSel = startOfDay(new Date(row.start_at));
      S.calMonth = new Date(S.calSel.getFullYear(), S.calSel.getMonth(), 1);
    };
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer cet événement ?")) { closeSheet(); await safe(() => api.remove("events", ev.id), "Supprimé"); } });
  });
}

