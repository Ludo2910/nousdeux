/* ------------------------------------------------------------------ */
/* v4.5 : récap de la semaine (le dimanche soir)                       */
/* ------------------------------------------------------------------ */
S.recapShift = 0;
// Du vendredi au dimanche : la semaine passée = celle qui se termine. Du lundi au jeudi : la précédente.
const recapMonday = () => addDays(mondayOf(addDays(startOfDay(new Date()), 3)), 7 * S.recapShift);
const fmtRDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" });
const fmtRShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const habituel = (b) => b.weekdays && (b.every_weeks || 1) <= 1 && !b.exception_of;
const hh = (b) => `${minLabel(b.start_min)}–${minLabel(b.end_min)}`;
// Ce qui change dans le planning d'une personne, ce jour-là, par rapport au même jour de la semaine passée
function planDiff(pid, d) {
  const all = dayBlocks(pid, d);
  const list = (x) => dayBlocks(pid, x).filter((b) => b.kind !== "trajet" && !b.cancelled);
  const sig = (b) => `${b.label}|${b.start_min}|${b.end_min}`;
  const A = list(d), B = list(addDays(d, -7));
  const add = A.filter((a) => !B.some((b) => sig(b) === sig(a)));
  const rem = B.filter((b) => !A.some((a) => sig(a) === sig(b)) && !(b.on_date && !b.exception_of)); // un ponctuel passé n'est pas un manque
  const out = [];
  for (const a of add) {
    const note = a.note ? ` · ${esc(a.note)}` : "";
    const i = rem.findIndex((b) => b.label === a.label);
    if (i >= 0) { const b = rem.splice(i, 1)[0]; out.push(habituel(a) ? ["↩️", `${esc(a.label)} : ${hh(a)} au lieu de ${hh(b)}`, "retour à l'habituel"] : ["⚡", `${esc(a.label)} : <b>${hh(a)}</b> au lieu de ${hh(b)}${note}`]); }
    else out.push(["➕", `${esc(a.label)} <b>${hh(a)}</b>${note}`, a.on_date ? "seulement ce jour-là" : (a.every_weeks || 1) > 1 ? rythme(a.every_weeks) : habituel(a) ? "retour à l'habituel" : ""]);
  }
  for (const b of rem) { const c = all.find((x) => x.cancelled && x.label === b.label); out.push(["🚫", `Pas de ${esc(b.label.toLowerCase())} (${hh(b)})${c?.note ? ` · ${esc(c.note)}` : ""}`, (b.every_weeks || 1) > 1 ? rythme(b.every_weeks) : ""]); }
  return out;
}
const whoTxt = (c) => (c.who === S.me.id ? "toi" : esc(personName(c.who)));
function kidsDiff(d) {
  const out = [];
  const na = nightWho(d), nb = nightWho(addDays(d, -7));
  if (na !== nb && (na || nb)) out.push(["🌙", na ? `${na === S.me.id ? "Tu te lèves" : esc(personName(na)) + " se lève"} cette nuit-là` : "Personne de prévu pour la nuit", nb ? `la semaine passée : ${nb === S.me.id ? "toi" : esc(personName(nb))}` : "rien de prévu la semaine passée"]);
  for (const k of kids()) for (const kind of ["depose", "recupere"]) {
    const a = careFor(k, d, kind), b = careFor(k, addDays(d, -7), kind);
    if ((!a && !b) || (a && b && a.who === b.who && a.time_min === b.time_min)) continue;
    const v = kind === "depose" ? "dépose" : "récupère";
    out.push(a ? [kind === "depose" ? "🎒" : "🚗", `${a.who === S.me.id ? "Tu" : esc(personName(a.who))} ${a.who === S.me.id ? (kind === "depose" ? "déposes" : "récupères") : v} <b>${esc(k.name)}</b> à <b>${minLabel(a.time_min)}</b>`, b ? `la semaine passée : ${whoTxt(b)} à ${minLabel(b.time_min)}` : "pas prévu la semaine passée"]
      : ["❓", `Personne de prévu pour ${kind === "depose" ? "déposer" : "récupérer"} <b>${esc(k.name)}</b>`, `la semaine passée : ${whoTxt(b)} à ${minLabel(b.time_min)}`]);
  }
  return out;
}
const healthWho = (x) => (x.child_id ? kids().find((k) => k.id === x.child_id)?.name || "" : x.profile_id ? (x.profile_id === S.me.id ? "toi" : personName(x.profile_id)) : "");
const rcRow = ([ic, t, meta], right = "") => `<div class="row rc"><div class="rc-ic">${ic}</div><div class="main"><div class="title">${t}</div>${meta ? `<div class="meta">${meta}</div>` : ""}</div>${right}</div>`;
const rcSect = (title, href, rows, extra = "") => rows.length ? `<div class="sect"><h2>${title}</h2>${href ? `<a href="#${href}">Ouvrir</a>` : ""}</div><div class="card list">${rows.join("")}</div>${extra}` : "";

function recapData() {
  const N = recapMonday(), P = addDays(N, -7), E = addDays(N, 7);
  const inR = (d, a, b) => d >= a && d < b;
  // ---- semaine passée : pas fait
  const tasksLate = S.tasks.filter((t) => !t.done && t.due_at && new Date(t.due_at) < N).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const shop = S.shopping_items.filter((i) => !i.checked && new Date(i.created_at || Date.now()) < N);
  const shopOld = shop.filter((i) => new Date(i.created_at || Date.now()) < P);
  const healthLate = (S.health_items || []).filter((x) => !x.done_date && x.due_date && dateFromYMD(x.due_date) < N).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const notes = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at);
  const lists = (S.checklists || []).map((l) => { const it = (S.checklist_items || []).filter((i) => i.checklist_id === l.id); return { l, d: it.filter((i) => i.checked).length, n: it.length }; }).filter((x) => x.d > 0 && x.d < x.n);
  // ---- semaine qui vient
  const evs = (from, to) => allEvents().filter((e) => inR(new Date(e.start_at), from, to) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const evNext = evs(N, E), evPrev = evs(P, N);
  const days = [...Array(7)].map((_, i) => addDays(N, i));
  const people = [S.me, S.partner].filter(Boolean);
  const plan = days.map((d) => ({ d, rows: people.flatMap((m) => planDiff(m.id, d).map((r) => [r[0], `${people.length > 1 ? `<span class="rc-who" style="background:${esc(m.color || "#888")}">${m.id === S.me.id ? "Moi" : esc(m.display_name)}</span> ` : ""}${r[1]}`, r[2]])) })).filter((x) => x.rows.length);
  const kid = days.map((d) => ({ d, rows: kidsDiff(d) })).filter((x) => x.rows.length);
  const healthNext = (S.health_items || []).filter((x) => !x.done_date && x.due_date && inR(dateFromYMD(x.due_date), N, E)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const tasksNext = S.tasks.filter((t) => !t.done && t.due_at && inR(new Date(t.due_at), N, E)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  return { N, P, E, tasksLate, shop, shopOld, healthLate, notes, lists, evNext, evPrev, plan, kid, healthNext, tasksNext };
}

function viewRecap() {
  const r = recapData();
  const late = r.tasksLate.length + (r.shop.length ? 1 : 0) + r.healthLate.length + (r.notes.length ? 1 : 0) + r.lists.length;
  const news = r.plan.reduce((s, x) => s + x.rows.length, 0) + r.kid.reduce((s, x) => s + x.rows.length, 0) + r.evNext.length + r.healthNext.length;
  const dayBlock = (arr) => arr.map(({ d, rows }) => `<div class="rc-day">${esc(fmtRDay.format(d))}</div>${rows.map((x) => rcRow(x)).join("")}`);
  const past = [
    rcSect(`Tâches pas faites (${r.tasksLate.length})`, "taches", r.tasksLate.map(taskRow)),
    rcSect("Courses", "courses", r.shop.length ? [rcRow(["🛒", `<b>${r.shop.length}</b> article${r.shop.length > 1 ? "s" : ""} encore sur la liste`, esc(r.shop.slice(0, 8).map((i) => i.name).join(", ")) + (r.shop.length > 8 ? "…" : "") + (r.shopOld.length ? ` · dont ${r.shopOld.length} depuis plus d'une semaine` : "")])] : []),
    rcSect("Santé en retard", "sante", r.healthLate.map((x) => rcRow(["🩺", esc(x.title) + (healthWho(x) ? ` · ${esc(healthWho(x))}` : ""), `prévu le ${esc(fmtDM.format(dateFromYMD(x.due_date)))}`]))),
    rcSect("Messages", "mots", r.notes.length ? [rcRow(["💌", `<b>${r.notes.length}</b> message${r.notes.length > 1 ? "s" : ""} pas lu${r.notes.length > 1 ? "s" : ""}`])] : []),
    rcSect("Listes pas finies", "listes", r.lists.map(({ l, d, n }) => rcRow([esc(l.icon), esc(l.name), `${d}/${n} cochés`]))),
  ].join("");
  const next = [
    rcSect(`Agenda : ${r.evNext.length} rendez-vous`, "agenda", r.evNext.map((e) => eventRow(e, true)), `<p class="hint rc-cmp">La semaine passée : ${r.evPrev.length} rendez-vous.</p>`),
    rcSect("Planning : ce qui change", "planning", dayBlock(r.plan)),
    rcSect("Enfants : qui dépose, qui récupère", "enfants", dayBlock(r.kid)),
    rcSect("Santé", "sante", r.healthNext.map((x) => rcRow(["🩺", esc(x.title) + (healthWho(x) ? ` · ${esc(healthWho(x))}` : ""), esc(fmtRDay.format(dateFromYMD(x.due_date)))]))),
    rcSect(`Tâches prévues (${r.tasksNext.length})`, "taches", r.tasksNext.map(taskRow)),
  ].join("");
  const range = (a) => `${fmtRShort.format(a)} → ${fmtRShort.format(addDays(a, 6))}`;
  const html = `${back("Récap de la semaine", "Ce qui n'est pas fait, et ce qui change")}
    <div class="rc-nav"><button class="icon-btn" id="rc-prev" aria-label="Semaine d'avant">‹</button><span>${S.recapShift ? "Autre semaine" : "Cette fois-ci"}</span><button class="icon-btn" id="rc-next" aria-label="Semaine d'après">›</button></div>
    <div class="rc-sum"><div><b>${late}</b><small>pas fait</small></div><div><b>${news}</b><small>inhabituel${news > 1 ? "s" : ""}</small></div></div>
    <div class="rc-h"><span>La semaine passée</span><small>${range(r.P)}</small></div>
    ${past || `<div class="card"><div class="empty">Tout est fait 👏</div></div>`}
    <div class="rc-h"><span>La semaine qui vient</span><small>${range(r.N)}</small></div>
    ${next || `<div class="card"><div class="empty">Rien d'inhabituel : une semaine comme la précédente.</div></div>`}`;
  return { html, mount(root) {
    bindRows(root);
    $("#rc-prev", root).onclick = () => { S.recapShift--; render(); };
    $("#rc-next", root).onclick = () => { S.recapShift++; render(); };
  } };
}

/* Réglages des rappels de l'agenda */
const REMIND_OPTS = [["none", "Aucun"], [0, "À l'heure"], [10, "10 min avant"], [15, "15 min avant"], [30, "30 min avant"], [60, "1 h avant"], [120, "2 h avant"], [180, "3 h avant"], [1440, "La veille (même heure)"], [2880, "2 jours avant"]];
const remindOpts = (val) => REMIND_OPTS.map(([v, l]) => `<option value="${v}" ${String(v) === String(val ?? "none") ? "selected" : ""}>${l}</option>`).join("");
const remindVal = (v) => (v === "none" || v === "" ? null : Number(v));
function remindCard() {
  const me = S.me;
  const t = (x) => (x ? String(x).slice(0, 5) : "");
  return `<div class="group-title">Rappels de l'agenda</div>
    <div class="card remind-card">
      <label class="switch nrow"><span>☀️ Récap du matin<br><small class="hint">Ta journée, tes tâches, les enfants et les courses</small></span><input type="checkbox" id="r-morning" ${me.morning_digest !== false ? "checked" : ""}></label>
      <div class="rline" ${me.morning_digest !== false ? "" : "hidden"}><span>À quelle heure ?</span><input type="time" id="r-mtime" value="${t(me.digest_time) || "07:30"}" step="300"></div>
      <label class="switch nrow"><span>🌙 Récap du soir<br><small class="hint">Ce qui t'attend demain</small></span><input type="checkbox" id="r-evening" ${me.evening_time ? "checked" : ""}></label>
      <div class="rline" ${me.evening_time ? "" : "hidden"}><span>À quelle heure ?</span><input type="time" id="r-etime" value="${t(me.evening_time) || "20:30"}" step="300"></div>
      <label class="switch nrow"><span>📊 Récap de la semaine<br><small class="hint">Le dimanche soir : ce qui n'est pas fait, ce qui change la semaine qui vient</small></span><input type="checkbox" id="r-week" ${me.weekly_recap !== false ? "checked" : ""}></label>
      <div class="rline" ${me.weekly_recap !== false ? "" : "hidden"}><span>Le dimanche à</span><input type="time" id="r-wtime" value="${t(me.weekly_time) || "19:00"}" step="300"></div>
      <div class="rline" ${me.weekly_recap !== false ? "" : "hidden"}><a href="#recap">Voir le récap</a><button type="button" class="chip" id="r-wnow">M'envoyer le récap maintenant</button></div>
      <div class="rline"><span>⏰ 1er rappel des nouveaux événements</span><select id="r-r1">${remindOpts(me.remind_default === undefined ? 30 : me.remind_default)}</select></div>
      <div class="rline"><span>⏰ 2e rappel</span><select id="r-r2">${remindOpts(me.remind2_default)}</select></div>
      <p class="hint">Ces réglages s'appliquent aux nouveaux événements. Chaque événement peut ensuite avoir ses propres rappels (deux maximum), dans sa fiche.</p>
    </div>`;
}
function bindRemindCard(root) {
  const save = async (patch, msg = "Enregistré") => { await safe(() => api.updateProfile(patch), msg); S.me = { ...S.me, ...patch }; S.members = S.members.map((m) => (m.id === S.me.id ? S.me : m)); };
  $("#r-morning", root)?.addEventListener("change", async (e) => { await save({ morning_digest: e.target.checked }); render(); });
  $("#r-mtime", root)?.addEventListener("change", (e) => e.target.value && save({ digest_time: e.target.value }, `☀️ Récap à ${e.target.value.replace(":", "h")}`));
  $("#r-evening", root)?.addEventListener("change", async (e) => { await save({ evening_time: e.target.checked ? "20:30" : null }, e.target.checked ? "🌙 Récap du soir à 20h30" : "Récap du soir coupé"); render(); });
  $("#r-etime", root)?.addEventListener("change", (e) => e.target.value && save({ evening_time: e.target.value }, `🌙 Récap à ${e.target.value.replace(":", "h")}`));
  $("#r-week", root)?.addEventListener("change", async (e) => { await save({ weekly_recap: e.target.checked }, e.target.checked ? "📊 Récap le dimanche soir" : "Récap de la semaine coupé"); render(); });
  $("#r-wtime", root)?.addEventListener("change", (e) => e.target.value && save({ weekly_time: e.target.value }, `📊 Récap le dimanche à ${e.target.value.replace(":", "h")}`));
  $("#r-wnow", root)?.addEventListener("click", () => api.demo ? (location.hash = "recap") : safe(() => api.rpc("recap_now", {}), "📊 Récap envoyé : regarde tes notifications"));
  $("#r-r1", root)?.addEventListener("change", (e) => save({ remind_default: remindVal(e.target.value) }));
  $("#r-r2", root)?.addEventListener("change", (e) => save({ remind2_default: remindVal(e.target.value) }));
}

