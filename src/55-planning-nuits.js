/* ------------------------------------------------------------------ */
/* v4.16 : les nuits — qui se lève pour les enfants                    */
/* ------------------------------------------------------------------ */
// La nuit du jeudi = du jeudi soir au vendredi matin
const otherOf = (id) => (id === S.me.id ? S.partner?.id : S.me.id) || id;
function nightRule(date) {
  const nd = S.night_duty || [], d = ymd(date), latest = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  const j = nd.filter((r) => r.mode === "jour" && r.on_date === d).sort(latest)[0];
  if (j) return { r: j, who: j.who };
  const w = nd.filter((r) => r.mode === "semaine" && (r.weekdays || []).map(Number).includes(date.getDay()) && weekOk(r.every_weeks || 1, r.anchor_date, date))
    .sort((a, b) => ((b.every_weeks || 1) > 1) - ((a.every_weeks || 1) > 1) || latest(a, b))[0];
  if (w) return { r: w, who: w.who };
  const a = nd.filter((r) => r.mode === "alterne" && r.anchor_date && dateFromYMD(r.anchor_date) <= startOfDay(date)).sort(latest)[0];
  if (!a) return null;
  const k = Math.round((startOfDay(date) - dateFromYMD(a.anchor_date)) / 864e5);
  return { r: a, who: k % 2 === 0 ? a.who : otherOf(a.who) };
}
const nightWho = (date) => nightRule(date)?.who || null;
const whoName = (id) => (id === S.me.id ? "Moi" : personName(id));
const fmtNight = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" });
function nightBar(day) {
  if (!S.partner && !(S.night_duty || []).length) return "";
  const w = nightWho(day), p = S.members.find((m) => m.id === w);
  return `<button class="night-bar ${w ? "" : "empty"}" data-night="${ymd(day)}" style="--c:${esc(p?.color || "#8E8E93")}">
    <span class="nb-moon">🌙</span><span class="nb-t">${w ? `<b>${w === S.me.id ? "C'est moi" : esc(p?.display_name || "?")}</b> qui me lève cette nuit` : "Qui se lève cette nuit ?"}</span><small>${w ? esc(nightRuleLabel(nightRule(day).r)) : "Toucher pour choisir"}</small></button>`.replace("qui me lève", w === S.me.id ? "qui me lève" : "se lève");
}
function nightRuleLabel(r) {
  if (!r) return "";
  if (r.mode === "jour") return "seulement cette nuit";
  if (r.mode === "alterne") return "une nuit sur deux";
  const days = (r.weekdays || []).map(Number);
  return (days.length === 7 ? "toutes les nuits" : "chaque " + JOURS_ORDRE.filter((d) => days.includes(d)).map((d) => QA_JOURS[d]).join(", ")) + ((r.every_weeks || 1) > 1 ? ` · ${rythme(r.every_weeks)}` : "");
}
function nightSheet(date) {
  const cur = nightRule(date), people = [S.me, ...(S.partner ? [S.partner] : [])];
  const who0 = cur?.who || S.me.id;
  const mode0 = cur?.r.mode === "jour" || !cur ? "jour" : cur.r.mode;
  const days0 = new Set(cur?.r.mode === "semaine" ? cur.r.weekdays.map(Number) : [date.getDay()]);
  const ev0 = cur?.r.mode === "semaine" ? cur.r.every_weeks || 1 : 1;
  const next = addDays(date, 1);
  openSheet(`<h3>🌙 Les nuits</h3>
    <p class="hint">Nuit du ${esc(fmtNight.format(date))} au ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" }).format(next))} matin</p>
    <form id="f">
      <label class="f">Qui se lève ?</label>
      <div class="seg" id="nw">${people.map((p) => `<button type="button" data-w="${p.id}" class="${p.id === who0 ? "on" : ""}"><span class="dot" style="background:${esc(p.color)}"></span>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</button>`).join("")}</div>
      <label class="f">Quand ?</label>
      <div class="seg" id="nm">${[["jour", "Cette nuit"], ["semaine", "Certains jours"], ["alterne", "Une nuit sur deux"]].map(([v, l]) => `<button type="button" data-m="${v}" class="${v === mode0 ? "on" : ""}">${l}</button>`).join("")}</div>
      <div id="n-sem" ${mode0 === "semaine" ? "" : "hidden"}>
        <div class="wdays" style="margin-top:10px">${JOURS_ORDRE.map((d) => `<button type="button" data-d="${d}" class="${days0.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
        <label class="f">Rythme</label><select name="every">${[[1, "Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]].map(([v, l]) => `<option value="${v}" ${v === ev0 ? "selected" : ""}>${l}</option>`).join("")}</select>
        <p class="hint">Exemple : toi les nuits du dimanche au mercredi, ${S.partner ? esc(S.partner.display_name) : "l'autre"} du jeudi au samedi.</p>
      </div>
      <p class="hint" id="n-alt" ${mode0 === "alterne" ? "" : "hidden"}>À partir de cette nuit, puis chacun son tour, une nuit sur deux.</p>
      <button class="btn" type="submit">Enregistrer</button>
      ${cur ? `<button class="btn danger" type="button" id="n-del">Retirer ${cur.r.mode === "jour" ? "cette nuit" : `la règle « ${esc(nightRuleLabel(cur.r))} »`}</button>` : ""}
    </form>`, (root) => {
    const f = $("#f", root);
    let who = who0, mode = mode0;
    $$("[data-w]", root).forEach((b) => (b.onclick = () => { who = b.dataset.w; $$("[data-w]", root).forEach((x) => x.classList.toggle("on", x === b)); }));
    $$("[data-m]", root).forEach((b) => (b.onclick = () => { mode = b.dataset.m; $$("[data-m]", root).forEach((x) => x.classList.toggle("on", x === b)); $("#n-sem", root).hidden = mode !== "semaine"; $("#n-alt", root).hidden = mode !== "alterne"; }));
    $$("[data-d]", root).forEach((b) => (b.onclick = () => b.classList.toggle("on")));
    $("#n-del", root)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.remove("night_duty", cur.r.id), "🌙 Retiré"); });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const nm = whoName(who), base = { household_id: S.household.id, who, mode };
      let row;
      if (mode === "jour") row = { ...base, on_date: ymd(date), label: `${nm === "Moi" ? personName(S.me.id) : nm} se lève la nuit du ${fmtNight.format(date)}` };
      else if (mode === "alterne") row = { ...base, anchor_date: ymd(date), label: `Une nuit sur deux à partir du ${fmtNight.format(date)} (${nm === "Moi" ? personName(S.me.id) : nm} commence)` };
      else {
        const days = $$("[data-d].on", root).map((b) => +b.dataset.d); if (!days.length) return toast("⚠️ Choisis au moins un jour");
        const every = +f.every.value;
        row = { ...base, weekdays: days, every_weeks: every, anchor_date: every > 1 ? ymd(mondayOf(date)) : null };
        row.label = `${nm === "Moi" ? personName(S.me.id) : nm} se lève ${nightRuleLabel(row)}`;
      }
      closeSheet();
      // une nuit précise déjà réglée : on la remplace au lieu d'en empiler une autre
      if (mode === "jour" && cur?.r.mode === "jour") await safe(() => api.update("night_duty", cur.r.id, { who, label: row.label }), "🌙 C'est noté");
      else await safe(() => api.insert("night_duty", row), "🌙 C'est noté");
    };
  });
}
function viewPlanning() {
  const day = S.planDay, mon = mondayOf(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const people = [S.me, ...(S.partner ? [S.partner] : [])];
  const [h0, h1] = planRange();
  PX = fitPX(h0, h1);
  const H = (h1 - h0) * 60 * PX;
  const fmtW = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
  const toggle = `<div class="segbar"><a href="#agenda">Calendrier</a><a class="on" href="#planning">Planning</a></div>`;
  const head = `<div class="top"><div><h1>Planning</h1><div class="sub">Semaine du ${esc(fmtW.format(mon))} au ${esc(fmtW.format(addDays(mon, 6)))}</div></div>
    <div class="top-actions"><button class="icon-btn" id="pw-prev" aria-label="Semaine précédente">‹</button><button class="icon-btn" id="pw-next" aria-label="Semaine suivante">›</button></div></div>
    ${toggle}
    <div class="seg" data-seg="pmode" style="margin-bottom:12px">${[["jour", "Jour"], ["semaine", "Semaine"]].map(([v, l]) => `<button type="button" data-pm="${v}" class="${S.planMode === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

  if (S.planMode === "semaine") {
    const html = head + `<div class="card pweek">
      <div class="pw-row pw-head"><span></span>${people.map((p) => `<b><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b>`).join("")}</div>
      ${week.map((d) => `<button class="pw-row ${sameDay(d, new Date()) ? "today" : ""}" data-pday="${ymd(d)}"><span class="pw-day">${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" }).format(d))}${(() => { const w = nightWho(d); return w ? `<small class="pw-moon" style="color:${esc(S.members.find((m) => m.id === w)?.color || "#888")}">🌙 ${esc(w === S.me.id ? "Moi" : personName(w))}</small>` : ""; })()}</span>
        ${people.map((p) => { const sm = daySummary(p.id, d); const extras = dayBlocks(p.id, d).filter((b) => !["travail", "trajet"].includes(b.kind)).slice(0, 3);
          return `<span class="pw-cell">${dayBlocks(p.id, d).some((b) => b.exception_of) ? '<i class="exc-ic">⚡</i>' : ""}${sm.home ? "🏠" : `${minLabel(sm.part)} → ${minLabel(sm.rentre)}`}${extras.length ? `<small>${extras.map((b) => `${(PLAN_KINDS[b.kind] || PLAN_KINDS.autre)[0]} ${minLabel(b.start_min)}`).join(" · ")}</small>` : ""}</span>`; }).join("")}
      </button>`).join("")}</div>
      <p class="hint">« 8h00 → 17h30 » : heure de départ et de retour à la maison. 🏠 = à la maison toute la journée. Touche un jour pour voir le détail.</p>`;
    return { html, fab: () => blockSheet(null, { date: day }), mount: (root) => bindPlanCommon(root) };
  }

  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const together = togetherIntervals(day);
  const col = (p) => {
    const bl = dayBlocks(p.id, day);
    const evs = S.events.filter((e) => !e.all_day && sameDay(e.start_at, day) && (e.owner_id == null || e.owner_id === p.id) && !isActivity(e));
    // créneaux qui se chevauchent : affichés côte à côte
    // les rendez-vous de l'agenda prennent aussi leur place : plus rien ne se superpose
    const evSpanM = (e) => { const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes(); return [st, e.end_at ? Math.max(st + 30, new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes()) : st + 60]; };
    const items = [...bl.map((b) => [b.id, b.start_min, b.end_min]), ...evs.map((e) => ["e:" + e.id, ...evSpanM(e)])].sort((a, b) => a[1] - b[1] || b[2] - a[2]);
    // côte à côte seulement entre créneaux qui se chevauchent vraiment (le reste garde toute la largeur)
    const pos = new Map(), nOf = new Map();
    for (let k = 0; k < items.length; ) {
      let end = items[k][2], j = k; while (j + 1 < items.length && items[j + 1][1] < end) { j++; end = Math.max(end, items[j][2]); }
      const lanes = [];
      for (const [id, st, en] of items.slice(k, j + 1)) { let i = lanes.findIndex((e2) => e2 <= st); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = en; pos.set(id, i); }
      for (const [id] of items.slice(k, j + 1)) nOf.set(id, lanes.length);
      k = j + 1;
    }
    const kidY = kids().flatMap((kd) => ["depose", "recupere"].map((kind) => careFor(kd, day, kind))).filter((c) => c && c.who === p.id).map((c) => (c.time_min - h0 * 60) * PX);
    const laneBottom = []; // un créneau très court reste lisible : le suivant se décale juste en dessous
    return `<div class="pcol ${p.id === S.me.id ? "mine" : "theirs"}" data-col="${p.id}" style="height:${H}px">
      ${evs.map((e) => { const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes(), en = e.end_at ? new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes() : st + 60;
        const top = (Math.max(st, h0 * 60) - h0 * 60) * PX, hh = Math.max(18, (Math.min(en, h1 * 60) - Math.max(st, h0 * 60)) * PX);
        const li = pos.get("e:" + e.id) || 0, n = nOf.get("e:" + e.id) || 1;
        return en <= h0 * 60 || st >= h1 * 60 ? "" : `<div class="pevent ${e.title.length > 13 ? "long" : ""}" style="top:${top}px;min-height:${Math.max(16, (Math.min(en, h1 * 60) - Math.max(st, h0 * 60)) * PX)}px;left:calc(${(li / n) * 100}% + 2px);right:auto;width:calc(${100 / n}% - 5px)"><time>${minLabel(st)}</time> ${esc(e.title)}</div>`; }).join("")}
      ${kids().flatMap((kd) => ["depose", "recupere"].map((kind) => { const c = careFor(kd, day, kind); if (!c || c.who !== p.id || c.time_min < h0 * 60 || c.time_min >= h1 * 60) return "";
        return `<div class="pkid" style="top:${(c.time_min - h0 * 60) * PX - 8}px;--c:${esc(kd.color)}" title="${kind === "depose" ? "Dépose" : "Récupère"} ${esc(kd.name)} à ${minLabel(c.time_min)}">${kind === "depose" ? "🎒" : "🚗"}${kids().length > 1 ? `<b>${esc(kd.name.charAt(0))}</b>` : ""}</div>`; })).join("")}
      ${bl.map((b) => { const [ic] = PLAN_KINDS[b.kind] || PLAN_KINDS.autre; const color = colorRule(b.label)?.color || p.color; // couleur choisie pour ce nom, sinon celle de la personne
        const st = Math.max(b.start_min, h0 * 60), en = Math.min(b.end_min, h1 * 60); if (en <= st) return "";
        const i = pos.get(b.id), n = nOf.get(b.id) || 1, top = Math.max((st - h0 * 60) * PX, laneBottom[i] || 0);
        const hh = Math.max(17, (en - h0 * 60) * PX - top); laneBottom[i] = top + hh;
        return `<div class="pblock k-${esc(b.kind)} ${b.fromAgenda ? "from-ag" : ""} ${b.away ? "" : "home"} ${hh < 30 ? "thin" : ""} ${b.label.length > 13 ? "long" : ""} ${kidY.some((y) => y > top - 10 && y < top + hh + 10) ? "haskid" : ""} ${b.exception_of ? "exc" : ""} ${b.cancelled ? "cancel" : ""}" data-blk="${b.id}" title="${b.exception_of ? "Changement exceptionnel" : ""}" style="top:${top}px;${b.label.length > 13 ? "min-" : ""}height:${hh - 2}px;left:${(i / n) * 100}%;width:calc(${100 / n}% - 3px);--c:${color}">
          <b>${b.exception_of ? '<i class="exc-ic">⚡</i>' : ""}${b.cancelled ? "Annulé · " : `<time>${minLabel(b.start_min)}</time> `}<span class="kic">${ic}</span>${esc(b.label)}${hh < 30 && !b.cancelled ? ` <small>→ ${minLabel(b.end_min)}</small>` : ""}</b>${hh >= 30 && !b.cancelled ? `<small>→ ${minLabel(b.end_min)}${b.weekdays ? " · " + rythme(b.every_weeks) : b.exception_of ? " · exceptionnel" : ""}</small>` : ""}${hh >= 44 && b.note ? `<small>${esc(b.note)}</small>` : ""}</div>`; }).join("")}
    </div>`;
  };
  const html = head + `
    <button class="btn exc-btn" id="p-exc">⚡ Changement exceptionnel</button>
    <div class="pdays">${week.map((d) => `<button data-pday="${ymd(d)}" class="${sameDay(d, day) ? "on" : ""} ${sameDay(d, new Date()) ? "today" : ""}"><small>${JOURS_COURTS[d.getDay()]}</small>${d.getDate()}${(() => { const w = nightWho(d); return w ? `<i class="pd-moon" style="background:${esc(S.members.find((m) => m.id === w)?.color || "#888")}"></i>` : ""; })()}</button>`).join("")}</div>
    ${nightBar(day)}
    <div class="pgrid-head"><button class="pzoom" id="p-zoom" aria-pressed="${S.planZoom}" title="${S.planZoom ? "Voir toute la journée" : "Agrandir"}">${S.planZoom ? "−" : "+"}</button>${people.map((p) => `<b style="color:${esc(p.color)}">${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b>`).join("")}</div>
    <div class="pgrid" style="height:${H}px">
      ${(() => {
        const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i).filter((h) => !(60 * PX < 22 && h % 2));
        return `<div class="paxis">${hours.map((h) => `<span style="top:${(h - h0) * 60 * PX}px">${h}h</span>`).join("")}</div>`;
      })()}
      ${people.map(col).join("")}
      ${sameDay(day, new Date()) && nowM >= h0 * 60 && nowM < h1 * 60 ? `<div class="pnow" style="top:${(nowM - h0 * 60) * PX}px"></div>` : ""}
    </div>
    <div class="card psum">
      <div class="group-title">${esc(fmtDay.format(day))}</div>
      ${people.map((p) => `<div class="psum-row"><span class="dot" style="background:${esc(p.color)}"></span><b>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b><span>${daySummary(p.id, day).text}</span></div>`).join("")}
      ${S.partner ? `<div class="psum-row together"><i class="psum-sep"></i><span class="tg-l">💞 <b>Ensemble à la maison</b></span><span class="tg-v">${together.length ? together.map(([a, b]) => `${minLabel(a)} → ${minLabel(b)}`).join(" · ") : "pas de créneau commun ce jour-là"}</span></div>` : ""}
    </div>
    <div class="plegend">${people.map((p) => `<span><i style="background:${esc(p.color)}"></i><b>${esc(p.id === S.me.id ? "Moi" : p.display_name)}</b></span>`).join("")}<span><i class="ev"></i>📅 Agenda</span></div>
    <div class="plegend kinds">${Object.values(PLAN_KINDS).map(([ic, l]) => `<span>${ic} ${l.split(" (")[0]}</span>`).join("")}<p class="plegend-note">Plus clair = trajet ou à la maison · fond pâle + barre = activité de l'agenda · ⚡ = changement</p></div>
    <div class="switch"><span>Afficher aussi la nuit (0h – 6h)</span><input type="checkbox" id="p-night" ${h0 === 0 ? "checked" : ""}></div>
    <p class="hint">Touche une colonne à l'heure voulue pour ajouter un créneau (par 15 min). Tu peux aussi modifier le planning de ${S.partner ? esc(S.partner.display_name) : "l'autre"} : elle ou il est prévenu(e). Les créneaux « absent » comptent pour les heures de départ et de retour.</p>`;
  return {
    html, fab: () => blockSheet(null, { date: day }),
    mount(root) {
      bindPlanCommon(root);
      $("#p-zoom", root).onclick = () => { S.planZoom = !S.planZoom; render.planScrolled = false; render(); };
      $("#p-exc", root).onclick = () => excSheet(day);
      $("#p-night", root).onchange = (e) => { store.set("nousdeux-plan-plage", e.target.checked ? "tout" : "jour"); render(); };
      $$(".pcol", root).forEach((c) => (c.onclick = (e) => {
        const blk = e.target.closest("[data-blk]");
        const who = c.dataset.col;
        if (blk && blk.dataset.blk.startsWith("ev:")) { const ab = [...dayBlocks(S.me.id, day), ...(S.partner ? dayBlocks(S.partner.id, day) : [])].find((b) => b.id === blk.dataset.blk); if (ab) return ab.ev.ext ? extSheet(ab.ev) : eventSheet(ab.ev); }
        if (blk) { const bb = S.schedule_blocks.find((b) => b.id === blk.dataset.blk); return bb?.exception_of ? excSheet(day, bb) : blockSheet(bb, { date: day, who }); }
        const y = e.clientY - c.getBoundingClientRect().top;
        const start = Math.min(1425, h0 * 60 + Math.floor(y / PX / 15) * 15);
        blockSheet(null, { date: day, start, who });
      }));
      // se placer sur l'heure actuelle (ou 7h)
      if (S.planZoom && !render.planScrolled) { render.planScrolled = true; const target = $(".pnow", root) || null; const y = target ? target.getBoundingClientRect().top + window.scrollY - 220 : 0; if (y > 0) setTimeout(() => window.scrollTo(0, y), 30); }
    },
  };
}
function bindPlanCommon(root) {
  $$("[data-pm]", root).forEach((b) => (b.onclick = () => { S.planMode = b.dataset.pm; render(); }));
  $$("[data-pday]", root).forEach((b) => (b.onclick = () => { S.planDay = dateFromYMD(b.dataset.pday); S.planMode = "jour"; render(); }));
  $$("[data-night]", root).forEach((b) => (b.onclick = () => nightSheet(dateFromYMD(b.dataset.night))));
  $("#pw-prev", root).onclick = () => { S.planDay = addDays(S.planDay, -7); render(); };
  $("#pw-next", root).onclick = () => { S.planDay = addDays(S.planDay, 7); render(); };
}

/* v4.20 : chacun peut modifier le planning de l'autre → « owner() » = la personne dont on modifie le planning */
let planOwner = null;
const owner = () => planOwner || S.me.id;
const ownerIsMe = () => owner() === S.me.id;
function blockSheet(b, ctx = {}) {
  planOwner = b?.profile_id || ctx.who || S.me.id;
  const isNew = !b;
  const date = ctx.date || S.planDay;
  const start = b ? b.start_min : ctx.start ?? 8 * 60;
  const end = b ? b.end_min : Math.min(1440, start + 60);
  const kind = b?.kind || "travail";
  const rep = b ? (b.weekdays ? "semaine" : "jour") : "jour";
  const wd = new Set(b?.weekdays || [date.getDay()]);
  const opts = (sel, from, to) => { let h = ""; for (let m = from; m <= to; m += 15) h += `<option value="${m}" ${m === sel ? "selected" : ""}>${m === 1440 ? "24:00 (minuit)" : minTime(m)}</option>`; return h; };
  openSheet(`<h3>${isNew ? "Nouveau créneau" : "Modifier le créneau"}</h3>
    <form id="f">
      <label class="f">Quoi ?</label>
      <div class="kinds">${Object.entries(PLAN_KINDS).map(([k, [ic, l, , c]]) => `<button type="button" data-k="${k}" class="${k === kind ? "on" : ""}" style="--c:${c}">${ic}<small>${l.split(" (")[0]}</small></button>`).join("")}${isNew && kids().length ? `<button type="button" data-k="__kids" class="k-kids" style="--c:#ff6b9a">👶<small>Enfants seulement</small></button>` : ""}</div>
      <p class="hint kids-only-hint" hidden>Juste déposer ou récupérer, sans créneau de travail ou autre autour.</p>
      <div class="blk-fields">
      <label class="f">Nom affiché</label><input name="label" required maxlength="40" value="${esc(b?.label || PLAN_KINDS[kind][1].split(" (")[0])}">
      <label class="f">Couleur <small class="hint">· tous les créneaux du même nom la prennent</small></label>${paletteHTML("", colorRule(b?.label || PLAN_KINDS[kind][1].split(" (")[0])?.color)}
      <div class="two"><div><label class="f">De</label><select name="start">${opts(start, 0, 1425)}</select></div><div><label class="f">À</label><select name="end">${opts(end, 15, 1440)}</select></div></div>
      <div class="switch"><span>🚪 Absent·e de la maison<br><small class="hint">Compte pour les heures de départ et de retour</small></span><input type="checkbox" name="away" ${(b ? b.away : PLAN_KINDS[kind][2]) ? "checked" : ""}></div>
      </div>
      <label class="f">Quand ?</label>
      ${segHTML("rep", [["jour", `Seulement le ${new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" }).format(b?.on_date ? dateFromYMD(b.on_date) : date)}`], ["semaine", "🔁 Chaque semaine"]], rep)}
      <div id="wdbox" ${rep === "semaine" ? "" : 'style="display:none"'}>
        <div class="wdays">${JOURS_ORDRE.map((d) => `<button type="button" data-wd="${d}" class="${wd.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
        <div class="chips" style="margin-top:8px"><button type="button" id="wd-lv">Lun → Ven</button><button type="button" id="wd-we">Week-end</button><button type="button" id="wd-all">Tous les jours</button></div>
        <div class="two" style="margin-top:6px"><div><label class="f">Rythme</label><select name="every">${[[1, "Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]].map(([v, l]) => `<option value="${v}" ${v === (b?.every_weeks || 1) ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div id="anchorbox" ${(b?.every_weeks || 1) > 1 ? "" : 'style="display:none"'}><label class="f">À partir de la semaine du</label><input type="date" name="anchor" value="${esc(b?.anchor_date || ymd(mondayOf(date)))}"></div></div>
        <p class="hint" id="every-hint" ${(b?.every_weeks || 1) > 1 ? "" : 'style="display:none"'}>Ex. : garde alternée, piscine une semaine sur deux, astreinte… Choisis une semaine où le créneau a lieu.</p>
      </div>
      ${kids().length ? `<label class="f">Les enfants</label><div class="card kidcare">${kids().map((kd) => ["depose", "recupere"].map((kind) => {
        const ex = blockCare(kd, kind, b, date);
        const t = ex?.time_min ?? (kind === "depose" ? start : end);
        const key = `${kd.id}:${kind}`;
        const r0 = ex ? (ex.on_date ? 0 : ex.every_weeks || 1) : (b?.weekdays ? b.every_weeks || 1 : 0);
        const d0 = new Set((ex?.weekdays || b?.weekdays || [date.getDay()]).map(Number));
        const a0 = ex?.anchor_date || b?.anchor_date || ymd(mondayOf(date));
        return `<div class="kc-item"><div class="kc-row"><label class="kc-l"><input type="checkbox" data-kc="${key}" ${ex ? "checked" : ""}><span>${(ownerIsMe() ? (kind === "depose" ? "🎒 Je dépose" : "🚗 Je récupère") : `${kind === "depose" ? "🎒" : "🚗"} ${esc(personName(owner()))} ${kind === "depose" ? "dépose" : "récupère"}`)} <b>${esc(kd.name)}</b></span></label><select data-kt="${key}" ${ex ? "" : "disabled"}>${opts(Math.round(t / 15) * 15, 0, 1425)}</select></div>
          <div class="kc-more" data-km="${key}" ${ex ? "" : "hidden"}>
            <select data-kr="${key}">${KC_RYTHMES.map(([v, l]) => `<option value="${v}" ${v === r0 ? "selected" : ""}>${v ? l : `Seulement le ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "short" }).format(b?.on_date ? dateFromYMD(b.on_date) : date))}`}</option>`).join("")}</select>
            <div class="wdays sm" data-kw="${key}" ${r0 ? "" : "hidden"}>${JOURS_ORDRE.map((d) => `<button type="button" data-d="${d}" class="${d0.has(d) ? "on" : ""}">${JOURS_COURTS[d]}</button>`).join("")}</div>
            <div class="kc-anchor" data-kab="${key}" ${r0 > 1 ? "" : "hidden"}><small>À partir de la semaine du</small><input type="date" data-ka="${key}" value="${esc(a0)}"></div>
          </div></div>`;
      }).join("")).join("")}</div><p class="hint" style="margin-top:4px">${S.partner ? `${esc(S.partner.display_name)} est prévenu(e) et le voit dans son planning.` : "Visible dans le planning et sur la page Enfants."}</p>` : ""}
      <button class="btn" type="submit">${isNew ? "Ajouter" : "Enregistrer"}</button>
      ${isNew ? "" : b.weekdays ? `<button class="btn ghost" type="button" id="del-one">Retirer seulement le ${esc(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" }).format(date))}</button><button class="btn danger" type="button" id="del">Supprimer pour toutes les semaines</button>` : `<button class="btn danger" type="button" id="del">Supprimer</button>`}
    </form>`, (root) => {
    bindSegs(root);
    const f = $("#f", root);
    let k = kind, labelTouched = !!b;
    const syncPal = () => { const cur = colorRule(f.label.value)?.color || ""; $$(".ev-pal [data-col]", root).forEach((x) => x.classList.toggle("on", x.dataset.col === cur)); };
    f.label.oninput = () => { labelTouched = true; syncPal(); };
    bindPalette(root, () => f.label.value);
    $$("[data-k]", root).forEach((x) => (x.onclick = () => {
      k = x.dataset.k; $$("[data-k]", root).forEach((y) => y.classList.toggle("on", y === x));
      // « Enfants seulement » : pas de créneau, juste dépose / récupère
      const ko = k === "__kids";
      $(".blk-fields", root).hidden = ko; $(".kids-only-hint", root).hidden = !ko;
      f.label.required = !ko;
      if (ko) return;
      if (!labelTouched) { f.label.value = PLAN_KINDS[k][1].split(" (")[0]; syncPal(); }
      f.away.checked = PLAN_KINDS[k][2];
    }));
    $('.seg[data-seg="rep"]', root).addEventListener("change", () => ($("#wdbox", root).style.display = segVal(root, "rep") === "semaine" ? "" : "none"));
    const setWd = (arr) => $$("[data-wd]", root).forEach((x) => x.classList.toggle("on", arr.includes(+x.dataset.wd)));
    $$("[data-wd]", root).forEach((x) => (x.onclick = () => x.classList.toggle("on")));
    f.every.onchange = () => { const on = +f.every.value > 1; $("#anchorbox", root).style.display = on ? "" : "none"; $("#every-hint", root).style.display = on ? "" : "none"; };
    $("#wd-lv", root).onclick = () => setWd([1, 2, 3, 4, 5]);
    $("#wd-we", root).onclick = () => setWd([6, 0]);
    $("#wd-all", root).onclick = () => setWd([0, 1, 2, 3, 4, 5, 6]);
    f.start.onchange = () => { if (+f.end.value <= +f.start.value) f.end.value = String(Math.min(1440, +f.start.value + 60)); };
    // rythme propre à chaque enfant : suit le créneau tant qu'on n'y a pas touché
    const kcTouched = new Set();
    const kcShow = (key) => { const r = +$(`[data-kr="${key}"]`, root).value; $(`[data-kw="${key}"]`, root).hidden = !r; $(`[data-kab="${key}"]`, root).hidden = r < 2; };
    const kcFollow = () => $$("[data-kr]", root).forEach((sel) => {
      const key = sel.dataset.kr; if (kcTouched.has(key)) return;
      const weekly = segVal(root, "rep") === "semaine";
      sel.value = String(weekly ? +f.every.value || 1 : 0);
      const days = weekly ? $$("[data-wd].on", root).map((x) => +x.dataset.wd) : [date.getDay()];
      $$(`[data-kw="${key}"] [data-d]`, root).forEach((x) => x.classList.toggle("on", days.includes(+x.dataset.d)));
      if (weekly && f.anchor.value) $(`[data-ka="${key}"]`, root).value = f.anchor.value;
      kcShow(key);
    });
    $$("[data-kr]", root).forEach((sel) => (sel.onchange = () => { kcTouched.add(sel.dataset.kr); kcShow(sel.dataset.kr); }));
    $$("[data-kw] [data-d]", root).forEach((x) => (x.onclick = () => { x.classList.toggle("on"); kcTouched.add(x.parentElement.dataset.kw); }));
    $$("[data-ka]", root).forEach((x) => x.addEventListener("change", () => kcTouched.add(x.dataset.ka)));
    $('.seg[data-seg="rep"]', root).addEventListener("change", kcFollow);
    f.every.addEventListener("change", kcFollow);
    f.anchor.addEventListener("change", kcFollow);
    $$("[data-wd]", root).forEach((x) => x.addEventListener("click", kcFollow));
    ["wd-lv", "wd-we", "wd-all"].forEach((id) => $("#" + id, root).addEventListener("click", kcFollow));
    $$("[data-kc]", root).forEach((c) => (c.onchange = () => {
      $(`[data-km="${c.dataset.kc}"]`, root).hidden = !c.checked;
      const sel = $(`[data-kt="${c.dataset.kc}"]`, root); sel.disabled = !c.checked;
      // heure proposée : début du créneau pour déposer, fin pour récupérer
      if (c.checked && !blockCare.touched?.[c.dataset.kc]) sel.value = String(c.dataset.kc.endsWith("depose") ? +f.start.value : Math.min(1425, +f.end.value));
    }));
    $$("[data-kt]", root).forEach((x) => x.addEventListener("change", () => ((blockCare.touched ||= {})[x.dataset.kt] = true)));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const st = +f.start.value, en = +f.end.value, kidsOnly = k === "__kids";
      if (!kidsOnly && en <= st) return toast("⚠️ L'heure de fin doit être après l'heure de début");
      const weekly = segVal(root, "rep") === "semaine";
      const days = $$("[data-wd].on", root).map((x) => +x.dataset.wd);
      if (weekly && !days.length) return toast("⚠️ Choisis au moins un jour");
      const row = { kind: k, label: f.label.value.trim() || PLAN_KINDS[k][1], away: f.away.checked, start_min: st, end_min: en,
        weekdays: weekly ? days : null, on_date: weekly ? null : (b?.on_date || ymd(date)) };
      const every = weekly ? +f.every.value || 1 : 1;
      if (every > 1 || (b?.every_weeks || 1) > 1) Object.assign(row, { every_weeks: every, anchor_date: every > 1 ? ymd(mondayOf(f.anchor.value ? dateFromYMD(f.anchor.value) : date)) : null });
      const care = $$("[data-kc]", root).map((c) => { const key = c.dataset.kc, [kid, kind] = key.split(":");
        const rr = +$(`[data-kr="${key}"]`, root).value, av = $(`[data-ka="${key}"]`, root).value;
        return { kid, kind, on: c.checked, time: +$(`[data-kt="${key}"]`, root).value, every: rr,
          days: rr ? $$(`[data-kw="${key}"] [data-d].on`, root).map((x) => +x.dataset.d) : null,
          anchor: rr > 1 ? ymd(mondayOf(av ? dateFromYMD(av) : date)) : null }; });
      const nod = care.find((c) => c.on && c.every && !c.days.length);
      if (nod) return toast("⚠️ Choisis au moins un jour pour les enfants");
      if (kidsOnly && !care.some((c) => c.on)) return toast("⚠️ Coche « Je dépose » ou « Je récupère »");
      closeSheet();
      blockCare.touched = {};
      if (kidsOnly) ;
      else if (isNew) await safe(() => api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), skip_dates: [], ...row }), ownerIsMe() ? "🕒 Créneau ajouté" : `🕒 Ajouté au planning de ${personName(owner())}`);
      else await safe(() => api.update("schedule_blocks", b.id, row), "Enregistré");
      // dépose / récupère les enfants : enregistré dans la garde (et l'autre est prévenu)
      for (const c of care) {
        const kd = kids().find((x) => x.id === c.kid); if (!kd) continue;
        const had = blockCare(kd, c.kind, b, date);
        if (!c.on && !had) continue;
        const same = had && c.on && had.time_min === c.time && (c.every
          ? !had.on_date && (had.every_weeks || 1) === c.every && sameSet(had.weekdays, c.days) && (c.every < 2 || had.anchor_date === c.anchor)
          : had.on_date === row.on_date);
        if (same) continue;
        if (had) await dropCareRow(had, c.on && c.every ? c.days : null);
        if (c.on) await setCare(kd, c.kind, c.time, c.every ? c.days : null, c.every ? null : row.on_date, c.every || 1, c.anchor);
      }
      if (care.some((c) => c.on)) toast("👶 Garde des enfants mise à jour");
    };
    $("#del-one", root)?.addEventListener("click", async () => { closeSheet(); await safe(() => api.update("schedule_blocks", b.id, { skip_dates: [...(b.skip_dates || []), ymd(date)] }), "Retiré pour ce jour"); });
    $("#del", root)?.addEventListener("click", async () => { if (confirm("Supprimer ce créneau ?")) { closeSheet(); await safe(() => api.remove("schedule_blocks", b.id), "Supprimé"); } });
  });
}

/* v4.3 : changement exceptionnel (« mardi je finis à 15h au lieu de 17h30 ») */
function excSheet(date, ex = null, who = null) {
  planOwner = ex?.profile_id || who || S.me.id;
  let day = ex ? dateFromYMD(ex.on_date) : date;
  const opts = (sel, from, to) => { let h = ""; for (let m = from; m <= to; m += 15) h += `<option value="${m}" ${m === sel ? "selected" : ""}>${m === 1440 ? "24:00 (minuit)" : minTime(m)}</option>`; return h; };
  const habit = (d) => (S.schedule_blocks || []).filter((b) => b.profile_id === owner() && b.weekdays && !b.exception_of && b.weekdays.map(Number).includes(d.getDay())).sort((a, b) => a.start_min - b.start_min);
  const paint = (r) => {
    const list = ex ? [S.schedule_blocks.find((b) => b.id === ex.exception_of)].filter(Boolean) : habit(day);
    // par défaut : le créneau principal du jour (le plus long, hors trajets)
    const main = [...list].sort((a, b) => (a.kind === "trajet") - (b.kind === "trajet") || (b.end_min - b.start_min) - (a.end_min - a.start_min))[0];
    const orig = list.find((b) => b.id === r.dataset.pick) || main;
    if (orig) r.dataset.pick = orig.id;
    const cur = ex || orig;
    $("#ex-body", r).innerHTML = !orig ? `<div class="card"><div class="empty">Aucun créneau habituel le ${esc(fmtDay.format(day))}.<br>Pour un événement qui n'a lieu qu'une fois, ajoute plutôt un créneau ponctuel.</div></div><button class="btn" type="button" id="ex-new">＋ Créneau ponctuel ce jour-là</button>` : `
      ${list.length > 1 && !ex ? `<label class="f">Quel créneau change ?</label><div class="chips">${list.map((b) => `<button type="button" data-pk="${b.id}" class="${b.id === orig.id ? "on" : ""}">${esc(b.label)} ${minLabel(b.start_min)}–${minLabel(b.end_min)}</button>`).join("")}</div>` : `<p class="hint" style="margin:0">D'habitude : <b>${esc(orig.label)} ${minLabel(orig.start_min)} → ${minLabel(orig.end_min)}</b></p>`}
      <div class="seg" data-seg="exk" style="margin-top:10px"><button type="button" data-v="heures" class="${ex?.cancelled ? "" : "on"}">Autres horaires</button><button type="button" data-v="annule" class="${ex?.cancelled ? "on" : ""}">Pas ce jour-là</button></div>
      <div id="ex-hours" ${ex?.cancelled ? 'style="display:none"' : ""}>
        <div class="chips" style="margin-top:10px">${[-120, -60, -30, 30, 60].filter((d) => orig.end_min + d > orig.start_min && orig.end_min + d <= 1440).map((d) => `<button type="button" data-end="${orig.end_min + d}">Fin ${minLabel(orig.end_min + d)}</button>`).join("")}</div>
        <div class="two"><div><label class="f">De</label><select id="ex-st">${opts(cur.start_min, 0, 1425)}</select></div><div><label class="f">À</label><select id="ex-en">${opts(cur.end_min, 15, 1440)}</select></div></div>
      </div>
      <label class="f">Pourquoi ? (facultatif)</label><input id="ex-note" maxlength="60" value="${esc(ex?.note || "")}" placeholder="Réunion annulée, conseil de classe, RTT…">
      <p class="hint">${S.partner ? `${esc(S.partner.display_name)} est prévenu(e) tout de suite. ` : ""}Ça ne change que ce jour-là : la semaine suivante, tout redevient comme d'habitude.</p>
      <button class="btn" type="button" id="ex-save">${ex ? "Enregistrer" : "Valider le changement"}</button>
      ${ex ? `<button class="btn ghost" type="button" id="ex-undo">Annuler ce changement (revenir à l'habituel)</button>` : ""}`;
    bindSegs(r);
    $$("[data-pk]", r).forEach((b) => (b.onclick = () => { r.dataset.pick = b.dataset.pk; paint(r); }));
    $('.seg[data-seg="exk"]', r)?.addEventListener("change", () => ($("#ex-hours", r).style.display = segVal(r, "exk") === "annule" ? "none" : ""));
    $$("[data-end]", r).forEach((b) => (b.onclick = () => { $("#ex-en", r).value = String(Math.max(15, Math.min(1440, +b.dataset.end))); $$("[data-end]", r).forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#ex-new", r)?.addEventListener("click", () => { closeSheet(); setTimeout(() => blockSheet(null, { date: day, who: owner() }), 220); });
    $("#ex-save", r)?.addEventListener("click", async () => {
      const cancelled = segVal(r, "exk") === "annule";
      const st = cancelled ? orig.start_min : +$("#ex-st", r).value, en = cancelled ? orig.end_min : +$("#ex-en", r).value;
      if (en <= st) return toast("⚠️ L'heure de fin doit être après l'heure de début");
      if (!cancelled && st === orig.start_min && en === orig.end_min) return toast("Ce sont les horaires habituels : change une heure, ou choisis « Pas ce jour-là »");
      const note = $("#ex-note", r).value.trim() || null, d = ymd(day);
      closeSheet();
      if (ex) await api.remove("schedule_blocks", ex.id);
      if (!(orig.skip_dates || []).includes(d)) await api.update("schedule_blocks", orig.id, { skip_dates: [...(orig.skip_dates || []), d] });
      // les trajets collés au créneau suivent le changement (retour plus tôt, départ plus tard…)
      if (!ex) for (const t of habit(day).filter((b) => b.id !== orig.id && b.kind === "trajet" && (b.start_min === orig.end_min || b.end_min === orig.start_min))) {
        const shift = t.start_min === orig.end_min ? en - orig.end_min : st - orig.start_min;
        if (!cancelled && !shift) continue;
        await api.update("schedule_blocks", t.id, { skip_dates: [...(t.skip_dates || []), d] });
        await api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), kind: t.kind, label: t.label, away: cancelled ? false : t.away,
          start_min: Math.max(0, t.start_min + (cancelled ? 0 : shift)), end_min: Math.min(1440, t.end_min + (cancelled ? 0 : shift)), weekdays: null, on_date: d, skip_dates: [], exception_of: t.id, cancelled, note: null });
      }
      await safe(() => api.insert("schedule_blocks", { household_id: S.household.id, profile_id: owner(), kind: orig.kind, label: orig.label, away: cancelled ? false : orig.away,
        start_min: st, end_min: en, weekdays: null, on_date: d, skip_dates: [], exception_of: orig.id, cancelled, note }), S.partner ? `⚡ Changement enregistré · ${S.partner.display_name} est prévenu(e)` : "⚡ Changement enregistré");
    });
    $("#ex-undo", r)?.addEventListener("click", async () => {
      const d = ymd(day); closeSheet();
      const linked = (S.schedule_blocks || []).filter((b) => b.on_date === d && b.exception_of && b.kind === "trajet" && b.profile_id === owner());
      for (const x of [ex, ...linked]) {
        await api.remove("schedule_blocks", x.id);
        const o = S.schedule_blocks.find((b) => b.id === x.exception_of);
        if (o) await api.update("schedule_blocks", o.id, { skip_dates: (o.skip_dates || []).filter((y) => y !== d) });
      }
      toast("Retour à l'habituel");
    });
  };
  const whoChips = () => S.partner && !ex ? `<label class="f">Pour qui ?</label><div class="chips" id="ex-who">${[S.me, S.partner].map((m) => `<button type="button" data-xw="${m.id}" class="${m.id === owner() ? "on" : ""}">${esc(m.id === S.me.id ? "Moi" : m.display_name)}</button>`).join("")}</div>` : "";
  openSheet(`<h3>⚡ Changement exceptionnel</h3>
    ${whoChips()}
    <label class="f">Quel jour ?</label><input type="date" id="ex-day" value="${ymd(day)}" ${ex ? "disabled" : ""}>
    <div id="ex-body"></div>`, (r) => {
    $("#ex-day", r).onchange = (e) => { if (!e.target.value) return; day = dateFromYMD(e.target.value); delete r.dataset.pick; paint(r); };
    paint(r);
    $$("[data-xw]", r).forEach((b) => (b.onclick = () => { planOwner = b.dataset.xw; $$("[data-xw]", r).forEach((x) => x.classList.toggle("on", x === b)); delete r.dataset.pick; paint(r); }));
  });
}

// La garde « à moi » qui correspond à un créneau (mêmes jours, ou même date)
const KC_RYTHMES = [[0, "Ce jour seulement"], [1, "🔁 Chaque semaine"], [2, "Une semaine sur deux"], [3, "Toutes les 3 semaines"], [4, "Toutes les 4 semaines"]];
const sameSet = (a, b) => { const x = (a || []).map(Number).sort().join(), y = (b || []).map(Number).sort().join(); return x === y; };
function blockCare(kd, kind, b, date) {
  const mine = (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && c.who === owner());
  const d = b?.on_date || ymd(date), dow = (b?.on_date ? dateFromYMD(b.on_date) : date).getDay();
  const days = b?.weekdays ? b.weekdays.map(Number) : [dow];
  // d'abord la garde ponctuelle de ce jour, puis une garde régulière qui tombe sur un des jours du créneau
  return (!b?.weekdays && mine.find((c) => c.on_date === d))
    || mine.find((c) => !c.on_date && (c.every_weeks || 1) === (b?.every_weeks || 1) && (c.weekdays || []).some((x) => days.includes(Number(x))))
    || mine.find((c) => !c.on_date && (c.weekdays || []).some((x) => days.includes(Number(x)))) || null;
}
// retire une ligne de garde (ou seulement certains jours si on la remplace en partie)
async function dropCareRow(c, keepOut) {
  if (c.on_date || !keepOut) return api.remove("child_care", c.id);
  const rest = c.weekdays.map(Number).filter((d) => !keepOut.includes(d));
  return rest.length ? api.update("child_care", c.id, { weekdays: rest }) : api.remove("child_care", c.id);
}
async function setCare(kd, kind, time, days, onDate, every = 1, anchor = null) {
  if (days && every > 1) {
    // une semaine sur deux : on ne touche pas à la garde habituelle de l'autre, elle reprend les autres semaines
    return api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: null, weekdays: days, place: null, every_weeks: every, anchor_date: anchor });
  }
  if (days) {
    // ces jours-là, c'est moi : on retire ces jours des autres lignes habituelles
    for (const c of (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && !c.on_date && (c.every_weeks || 1) === 1 && (c.weekdays || []).some((d) => days.includes(Number(d))))) {
      const rest = c.weekdays.map(Number).filter((d) => !days.includes(d));
      if (rest.length) await api.update("child_care", c.id, { weekdays: rest }); else await api.remove("child_care", c.id);
    }
    await api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: null, weekdays: days, place: null });
  } else {
    const one = (S.child_care || []).find((c) => c.child_id === kd.id && c.kind === kind && c.on_date === onDate);
    if (one) await api.update("child_care", one.id, { who: owner(), time_min: time });
    else await api.insert("child_care", { household_id: S.household.id, child_id: kd.id, kind, who: owner(), time_min: time, on_date: onDate, weekdays: null, place: null });
  }
}
async function dropCare(kd, kind, days, onDate) {
  const mine = (S.child_care || []).filter((c) => c.child_id === kd.id && c.kind === kind && c.who === owner());
  if (days) {
    for (const c of mine.filter((c) => !c.on_date && (c.weekdays || []).some((d) => days.includes(Number(d))))) {
      const rest = c.weekdays.map(Number).filter((d) => !days.includes(d));
      if (rest.length) await api.update("child_care", c.id, { weekdays: rest }); else await api.remove("child_care", c.id);
    }
  } else for (const c of mine.filter((c) => c.on_date === onDate)) await api.remove("child_care", c.id);
}

