/* ------------------------------------------------------------------ */
/* Version 2.0 : planning de la semaine (créneaux de 15 minutes)       */
/* ------------------------------------------------------------------ */
// [icône, nom, absent de la maison par défaut, couleur]
const PLAN_KINDS = {
  travail: ["💼", "Travail", true, "#4f7cff"], teletravail: ["💻", "Télétravail", false, "#00a3c4"],
  trajet: ["🚗", "Trajet", true, "#f08c00"], sport: ["🏃", "Sport", true, "#2fb67c"],
  activite: ["🎨", "Activité", true, "#9b6bff"], sortie: ["🥂", "Sortie", true, "#e64980"],
  rdv: ["🩺", "Rendez-vous", true, "#e5484d"], courses: ["🛒", "Courses", true, "#a77d00"],
  maison: ["🏠", "À la maison (occupé)", false, "#6c7a96"], autre: ["⭐", "Autre", true, "#6b7086"],
};
const JOURS_COURTS = ["D", "L", "M", "M", "J", "V", "S"];
const JOURS_ORDRE = [1, 2, 3, 4, 5, 6, 0];
let PX = 1.2; // pixels par minute : calculé pour que la journée tienne dans l'écran (zoom : 1,2)
S.planZoom = false;
// Échelle « toute la journée d'un coup d'œil » : la grille remplit la place libre sous l'en-tête
function fitPX(h0, h1) {
  if (S.planZoom) return 1.2;
  const desk = window.innerWidth >= 900;
  const free = window.innerHeight - (desk ? 350 : 330) - (desk ? 0 : 84);
  return Math.max(0.4, Math.min(1.2, free / ((h1 - h0) * 60)));
}
S.planDay = startOfDay(new Date()); S.planMode = "jour";
const planRange = () => store.get("nousdeux-plan-plage", "jour") === "tout" ? [0, 24] : [6, 24];
const minLabel = (m) => (m >= 1440 ? "minuit" : `${Math.floor(m / 60)}h${pad(m % 60)}`);
const minTime = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const mondayOf = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

// v4.4 : « une semaine sur deux » — compte les semaines depuis la semaine de départ
function weekOk(every, anchor, date) {
  const e = Number(every) || 1; if (e <= 1 || !anchor) return true;
  const w = Math.round((mondayOf(date) - mondayOf(dateFromYMD(anchor))) / 604800000);
  return ((w % e) + e) % e === 0;
}
const rythme = (e) => (!e || e <= 1 ? "chaque semaine" : e === 2 ? "1 sem. sur 2" : `toutes les ${e} sem.`);
function occurs(b, date) {
  const k = ymd(date);
  if (b.on_date) return b.on_date === k;
  return (b.weekdays || []).map(Number).includes(date.getDay()) && weekOk(b.every_weeks, b.anchor_date, date) && !(b.skip_dates || []).includes(k);
}
/* v4.13 : les activités de l'agenda (Orchestre le mercredi…) vont dans le Planning, pas dans les rendez-vous */
let ACT = null; // calculé une fois par affichage
function actIndex() {
  if (ACT) return ACT;
  const byKey = new Map();
  for (const e of allEvents()) { if (e.all_day || e.sd) continue; const k = evKey(e.title); if (!k) continue; (byKey.get(k) || byKey.set(k, []).get(k)).push(e); }
  ACT = { byKey, cache: new Map() };
  return ACT;
}
function isActivity(e) {
  if (!e || e.all_day || e.sd) return false;
  const rule = colorRule(e.title);
  if (rule?.kind === "activite") return true;
  if (rule?.kind === "rdv") return false;
  const k = evKey(e.title), d = new Date(e.start_at), A = actIndex(), ck = k + "|" + d.getDay() + "|" + ymd(d);
  if (A.cache.has(ck)) return A.cache.get(ck);
  // même titre, même jour de la semaine, au moins 3 fois sur ± 9 semaines → c'est une activité régulière
  const n = (A.byKey.get(k) || []).filter((x) => { const xd = new Date(x.start_at); return xd.getDay() === d.getDay() && Math.abs(xd - d) <= 63 * 864e5; }).length;
  A.cache.set(ck, n >= 3); return n >= 3;
}
function actWho(e) {
  const w = colorRule(e.title)?.who;
  if (w === "both") return null; if (w) return w;
  return e.owner_id ?? null; // agenda commun : pour les deux
}
function agendaBlocks(pid, date) {
  return allEvents().filter((e) => sameDay(e.start_at, date) && isActivity(e) && (actWho(e) === null || actWho(e) === pid)).map((e) => {
    const d0 = new Date(e.start_at), st = d0.getHours() * 60 + d0.getMinutes();
    const en = e.end_at ? Math.max(st + 15, new Date(e.end_at).getHours() * 60 + new Date(e.end_at).getMinutes() || 1440) : st + 60;
    return { id: "ev:" + (e.ext ? "x" : "") + e.id, profile_id: pid, kind: "activite", label: e.title, start_min: st, end_min: Math.min(1440, en), away: true,
      weekdays: [d0.getDay()], every_weeks: 1, on_date: null, exception_of: null, cancelled: false, fromAgenda: true, ev: e };
  });
}
function dayBlocks(pid, date) {
  return [...(S.schedule_blocks || []).filter((b) => b.profile_id === pid && occurs(b, date)), ...agendaBlocks(pid, date)].sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min);
}
function mergeIntervals(list) {
  const out = [];
  for (const [s0, e0] of list.sort((a, b) => a[0] - b[0])) { const l = out[out.length - 1]; if (l && s0 <= l[1]) l[1] = Math.max(l[1], e0); else out.push([s0, e0]); }
  return out;
}
const awayIntervals = (pid, date) => mergeIntervals(dayBlocks(pid, date).filter((b) => b.away && !b.cancelled).map((b) => [b.start_min, b.end_min]));
function daySummary(pid, date) {
  const aw = awayIntervals(pid, date);
  if (!aw.length) return { home: true, text: dayBlocks(pid, date).length ? "🏠 À la maison toute la journée" : "🏠 Rien de prévu : à la maison" };
  const part = aw[0][0], rentre = aw[aw.length - 1][1];
  const pauses = aw.slice(0, -1).map((x, i) => [x[1], aw[i + 1][0]]).filter(([a, b]) => b - a >= 30); // pauses d'au moins 30 min
  const gaps = pauses.length ? ` (repasse à la maison ${pauses.map(([a, b]) => `${minLabel(a)}–${minLabel(b)}`).join(", ")})` : "";
  return { home: false, part, rentre, text: `🚪 Part à <b>${minLabel(part)}</b> · 🏠 rentre à <b>${minLabel(rentre)}</b>${gaps}` };
}
function togetherIntervals(date) {
  if (!S.partner) return [];
  const busy = mergeIntervals([...awayIntervals(S.me.id, date), ...awayIntervals(S.partner.id, date)]);
  const out = []; let cur = 7 * 60;
  for (const [a, b] of busy) { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); }
  if (cur < 1440) out.push([cur, 1440]);
  return out.filter(([a, b]) => b - a >= 30);
}
function statusParts(pid) {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const bl = dayBlocks(pid, now);
  const cur = bl.filter((b) => b.start_min <= m && m < b.end_min).sort((a, b) => Number(b.away) - Number(a.away))[0];
  const aw = awayIntervals(pid, now);
  const inAway = aw.find(([a, b]) => a <= m && m < b);
  if (cur) {
    const [ic] = PLAN_KINDS[cur.kind] || PLAN_KINDS.autre;
    return { main: `${ic} ${esc(cur.label)}`, sub: [`jusqu'à ${minLabel(cur.end_min)}`, ...(inAway ? [`rentre à ${minLabel(inAway[1])}`] : [])] };
  }
  if (inAway) return { main: "🚪 Absent·e", sub: [`rentre à ${minLabel(inAway[1])}`] };
  const next = aw.find(([a]) => a > m);
  const nb = next && bl.find((b) => b.away && b.start_min === next[0]);
  return { main: "🏠 À la maison", sub: next ? [`repart à ${minLabel(next[0])}${nb ? ` · ${esc(nb.label)}` : ""}`] : [] };
}
const statusHTML = (p) => `<b>${p.main}</b>${p.sub.map((x) => `<small>${x}</small>`).join("")}`;
const nowStatus = (pid) => { const p = statusParts(pid); return [p.main, ...p.sub].join(" · "); };
function blockWhereIs() {
  if (!S.partner && !(S.schedule_blocks || []).length) return "";
  const t = (S.schedule_blocks || []).length ? togetherIntervals(new Date()).filter(([, b]) => b > new Date().getHours() * 60 + new Date().getMinutes()) : [];
  const status = (m) => (S.schedule_blocks || []).length ? statusHTML(statusParts(m.id)) : "<b>Pas de planning</b>";
  return `<a class="card status2" href="#planning">${S.members.map((m) => `<div><div class="who">${avatar(m, 22)}<span>${esc(m.id === S.me.id ? "Toi" : m.display_name)}</span></div><div class="st">${status(m)}</div></div>`).join("")}</a>
    ${t.length ? `<div class="hint" style="margin:-6px 4px 14px">Ensemble à la maison : ${t.map(([a, b]) => `${minLabel(a)} → ${minLabel(b)}`).join(", ")}</div>` : ""}`;
}

