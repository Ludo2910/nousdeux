/* ------------------------------------------------------------------ */
/* Vue : Tâches                                                        */
/* ------------------------------------------------------------------ */
function viewTasks() {
  const f = S.taskFilter;
  const keep = (t) => f === "all" || (f === "both" ? t.assignee_id == null : t.assignee_id === f);
  const list = S.tasks.filter(keep);
  const open = list.filter((t) => !t.done);
  const now = new Date(), sod = startOfDay(now), eod = addDays(sod, 1);
  const isLate = (t) => t.due_at && new Date(t.due_at) < (hasTime(t.due_at) ? now : sod);
  const sortDue = (a, b) => a.due_at.localeCompare(b.due_at) || b.priority - a.priority;
  const groups = [
    ["En retard", open.filter(isLate).sort(sortDue), "late"],
    ["Aujourd'hui", open.filter((t) => t.due_at && !isLate(t) && new Date(t.due_at) < eod).sort(sortDue)],
    ["À venir", open.filter((t) => t.due_at && new Date(t.due_at) >= eod).sort(sortDue)],
    ["Sans date", open.filter((t) => !t.due_at).sort((a, b) => b.priority - a.priority || (a.created_at || "").localeCompare(b.created_at || ""))],
  ];
  const done = list.filter((t) => t.done).sort((a, b) => (b.done_at || "").localeCompare(a.done_at || ""));
  const chips = [["all", "Tout"], ...S.members.map((m) => [m.id, `<span class="dot" style="background:${esc(m.color)}"></span>${esc(m.display_name)}`]), ["both", `<span class="dot" style="background:${BOTH_COLOR}"></span>Nous deux`]];
  const html = `
    <div class="top"><div><h1>Tâches</h1><div class="sub">${open.length} à faire</div></div></div>
    <div class="chips">${chips.map(([v, l]) => `<button data-f="${esc(v)}" class="${f === v ? "on" : ""}">${l}</button>`).join("")}</div>
    ${groups.filter((g) => g[1].length).map(([title, items, cls]) => `<div class="group-title ${cls || ""}">${title} · ${items.length}</div><div class="card">${items.map(taskRow).join("")}</div>`).join("")}
    ${!open.length ? `<div class="card"><div class="empty">Aucune tâche ici. Appuie sur + pour en ajouter une.</div></div>` : ""}
    ${done.length ? `<button class="link" id="show-done" style="margin:14px 4px">${S.showDone ? "▾" : "▸"} Terminées (${done.length})</button>
      ${S.showDone ? `<div class="card">${done.slice(0, 30).map(taskRow).join("")}</div>${done.length ? `<button class="btn ghost" id="purge">🧹 Effacer les tâches terminées</button>` : ""}` : ""}` : ""}`;
  return {
    html, fab: () => taskSheet(null),
    mount(root) {
      bindRows(root);
      $$("[data-f]", root).forEach((b) => (b.onclick = () => { S.taskFilter = b.dataset.f; render(); }));
      $("#show-done", root)?.addEventListener("click", () => { S.showDone = !S.showDone; render(); });
      $("#purge", root)?.addEventListener("click", async () => { if (confirm(`Effacer ${done.length} tâche(s) terminée(s) ?`)) await safe(() => api.remove("tasks", done.map((t) => t.id)), "Nettoyé 🧹"); });
    },
  };
}

async function toggleTask(t) {
  if (!t) return;
  if (!t.done && t.recurrence !== "none") {
    const next = nextDue(t.due_at, t.recurrence, t.rec_interval);
    await safe(() => api.update("tasks", t.id, { done_at: new Date().toISOString(), done_by: S.me.id, due_at: next, remind_sent: false }), `🔁 Fait ! Prochaine fois : ${dueLabel(next)}`);
    return;
  }
  const done = !t.done;
  await safe(() => api.update("tasks", t.id, { done, done_at: done ? new Date().toISOString() : null, done_by: done ? S.me.id : null }), done ? "✅ Bien joué !" : null);
}

/* v4.10 : suivi des tâches (notes datées) */
const TN_QUICK = ["📞 Appelé", "✉️ Envoyé", "⏳ En attente de réponse", "📅 Rendez-vous pris", "💶 Devis reçu", "🔁 À relancer"];
const taskNotes = (id) => (S.task_notes || []).filter((n) => n.task_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
const fmtNoteDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
function noteWhen(iso) {
  const d = new Date(iso), diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 864e5);
  const day = diff === 0 ? "Aujourd'hui" : diff === 1 ? "Hier" : fmtNoteDay.format(d) + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "");
  return `${day} · ${hm(d)}`;
}
function notesHTML(id) {
  const ns = taskNotes(id);
  return ns.length ? ns.map((n) => {
    const p = S.members.find((m) => m.id === n.created_by);
    return `<div class="tn"><span class="tn-dot" style="background:${esc(p?.color || "#888")}"></span><div class="tn-b"><div class="tn-h"><b>${n.created_by === S.me.id ? "Moi" : esc(p?.display_name || "?")}</b><small>${esc(noteWhen(n.created_at))}</small>${n.created_by === S.me.id ? `<button type="button" class="tn-del" data-tndel="${n.id}" aria-label="Effacer">✕</button>` : ""}</div><div class="tn-t">${esc(n.text).replace(/\n/g, "<br>")}</div></div></div>`;
  }).join("") : `<p class="hint" style="margin:4px 0 8px">Rien pour l'instant. Note ici chaque étape : appel passé, devis reçu, réponse attendue…</p>`;
}
function bindNotes(root, t) {
  const box = $("#tn-list", root), ta = $("#tn-text", root);
  const refresh = () => { box.innerHTML = notesHTML(t.id); bindDel(); };
  const bindDel = () => $$("[data-tndel]", box).forEach((b) => (b.onclick = async () => {
    S.task_notes = (S.task_notes || []).filter((n) => n.id !== b.dataset.tndel); refresh();
    await safe(() => api.remove("task_notes", b.dataset.tndel));
  }));
  bindDel();
  $$("[data-tnq]", root).forEach((b) => (b.onclick = () => { ta.value = (ta.value ? ta.value.trim() + " · " : "") + b.dataset.tnq + " "; ta.focus(); }));
  $("#tn-add", root).onclick = async () => {
    const text = ta.value.trim(); if (!text) return ta.focus();
    ta.value = "";
    const r = await safe(() => api.insert("task_notes", { household_id: S.household.id, task_id: t.id, text }));
    const row = r && r.id ? r : { id: "tmp" + Date.now(), task_id: t.id, text, created_by: S.me.id, created_at: new Date().toISOString() };
    if (!(S.task_notes ||= []).some((n) => n.id === row.id)) S.task_notes.push({ created_by: S.me.id, created_at: new Date().toISOString(), ...row });
    refresh(); box.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
}
function taskSheet(t, preset = {}) {
  const isNew = !t;
  t = t || (Object.keys(preset).length ? { ...preset, _preset: true } : null);
  const who = t ? (t.assignee_id ?? "both") : (S.taskFilter !== "all" ? S.taskFilter : S.me.id);
  const due = t?.due_at ? new Date(t.due_at) : null;
  openSheet(`
    <h3>${isNew ? "Nouvelle tâche" : "Modifier la tâche"}</h3>
    <form id="f">
      <label class="f">Quoi ?</label><input name="title" required value="${esc(t?.title || "")}" placeholder="Ex : Appeler le plombier">
      <label class="f">Qui s'en occupe ?</label>${segHTML("who", whoOptions(), who)}
      <label class="f">Échéance</label>
      <div class="chips" id="quick-due">
        <button type="button" data-d="0">Aujourd'hui</button><button type="button" data-d="1">Demain</button>
        <button type="button" data-d="7">Dans 1 semaine</button><button type="button" data-d="x">Pas de date</button>
      </div>
      <div class="two">
        <div><input type="date" name="date" value="${due ? ymd(due) : ""}"></div>
        <div><input type="time" name="time" value="${due && hasTime(t.due_at) ? hm(due) : ""}" placeholder="Heure"></div>
      </div>
      <div class="hint">Avec une heure, vous recevez une notification à ce moment-là.</div>
      <label class="f">Priorité</label>${segHTML("prio", [[0, "Basse"], [1, "Normale"], [2, "🔴 Haute"]], t?.priority ?? 1)}
      <label class="f">Répéter</label>
      <div class="two">
        <select name="rec">${Object.entries(REC_LABEL).map(([v, l]) => `<option value="${v}" ${v === (t?.recurrence || "none") ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="every" id="every" ${!t?.recurrence || t.recurrence === "none" ? 'style="visibility:hidden"' : ""}>tous les <input type="number" name="every" min="1" max="60" value="${t?.rec_interval || 1}"></label>
      </div>
      <label class="f">Notes</label><textarea name="notes" placeholder="Facultatif">${esc(t?.notes || "")}</textarea>
      ${isNew ? "" : `<div class="tn-box">
        <label class="f">💬 Suivi <small class="hint" style="font-weight:400">· daté, visible par vous deux</small></label>
        <div id="tn-list">${notesHTML(t.id)}</div>
        <div class="chips tn-quick">${TN_QUICK.map((q) => `<button type="button" data-tnq="${esc(q)}">${esc(q)}</button>`).join("")}</div>
        <div class="tn-new"><textarea id="tn-text" rows="2" placeholder="Ex : Appelé, il passe jeudi à 14h"></textarea><button type="button" class="btn small" id="tn-add">Ajouter</button></div>
      </div>`}
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    if (!isNew) bindNotes(root, t);
    bindSegs(root);
    const f = $("#f", root);
    if (isNew && !t?._preset) setTimeout(() => f.title.focus(), 150);
    f.rec.onchange = () => ($("#every", root).style.visibility = f.rec.value === "none" ? "hidden" : "visible");
    $$("#quick-due button", root).forEach((b) => (b.onclick = () => {
      if (b.dataset.d === "x") { f.date.value = ""; f.time.value = ""; } else f.date.value = ymd(addDays(new Date(), Number(b.dataset.d)));
    }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const whoV = segVal(root, "who");
      const row = {
        title: f.title.value.trim(), assignee_id: whoV === "both" ? null : whoV,
        due_at: fromInputs(f.date.value, f.time.value), priority: Number(segVal(root, "prio")),
        recurrence: f.rec.value, rec_interval: Math.max(1, Number(f.every.value) || 1), notes: f.notes.value.trim() || null, remind_sent: false,
        category: t?.category || null,
      };
      if (row.recurrence !== "none" && !row.due_at) row.due_at = fromInputs(ymd(new Date()), null);
      closeSheet();
      if (isNew) await safe(() => api.insert("tasks", { household_id: S.household.id, done: false, ...row }), "📝 Tâche ajoutée");
      else await safe(() => api.update("tasks", t.id, row), "Enregistré");
    };
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer cette tâche ?")) { closeSheet(); await safe(() => api.remove("tasks", t.id), "Supprimée"); } });
  });
}

