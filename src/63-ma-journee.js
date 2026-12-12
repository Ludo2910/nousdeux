/* ------------------------------------------------------------------ */
/* v4.18 : « Ma journée » — récap à la première ouverture du jour      */
/* ------------------------------------------------------------------ */
const DAY_KEY = "nousdeux-jour";
function dayRecapSheet() {
  const now = new Date(), today = startOfDay(now), h = now.getHours(), nowM = h * 60 + now.getMinutes();
  const people = [S.me, ...(S.partner ? [S.partner] : [])];
  const who = (id) => (id === S.me.id ? "moi" : esc(personName(id)));
  const card = (key, title, body, href, right = "") => `<section class="dr-c"><header><span class="dr-i" style="background:${APP_COLORS[key] || "#8E8E93"}">${icon(ROUTE_ICON[key] || "dots", 16, 2.2)}</span><h4>${title}</h4>${right}${href ? `<a class="dr-go" href="#${href}" aria-label="Ouvrir">›</a>` : ""}</header>${body}</section>`;
  // ---- données
  const evs = allEvents().filter((e) => sameDay(e.start_at, today) && !isActivity(e)).sort((a, b) => Number(!!b.all_day) - Number(!!a.all_day) || a.start_at.localeCompare(b.start_at));
  const eod = new Date(today.getTime() + 864e5);
  const tk = S.tasks.filter((t) => !t.done && t.due_at && new Date(t.due_at) < eod && (!t.assignee_id || t.assignee_id === S.me.id)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const hl = (S.health_items || []).filter((x) => !x.done_date && x.due_date && dateFromYMD(x.due_date) <= today);
  const shop = (S.shopping_items || []).filter((i) => !i.checked).length;
  const msg = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).length;
  const next = evs.find((e) => !e.all_day && new Date(e.start_at) > now);
  const nw = nightWho(today);
  const out = [];
  // ---- qui est où : une barre de 6h à minuit par personne
  const hasPlan = (S.schedule_blocks || []).length || allEvents().some((e) => sameDay(e.start_at, today) && isActivity(e));
  if (hasPlan) {
    const A = 360, Z = 1440, pct = (m) => Math.max(0, Math.min(100, ((m - A) / (Z - A)) * 100));
    const rows = people.map((p) => {
      const aw = awayIntervals(p.id, today), sm = daySummary(p.id, today);
      const segs = aw.filter(([a, z]) => z > A).map(([a, z]) => `<i style="left:${pct(a)}%;width:${pct(z) - pct(a)}%;background:${esc(p.color)}"></i>`).join("");
      const pauses = aw.slice(0, -1).map((x, i) => [x[1], aw[i + 1][0]]).filter(([a, z]) => z - a >= 30);
      const line = sm.home ? "À la maison toute la journée" : `Part à <b>${minLabel(sm.part)}</b> · rentre à <b>${minLabel(sm.rentre)}</b>`;
      return `<div class="dr-p"><div class="dr-ph">${avatar(p, 24)}<b>${p.id === S.me.id ? "Moi" : esc(p.display_name)}</b><span class="dr-pt">${line}</span></div>
        <div class="dr-bar">${segs}${nowM >= A ? `<u style="left:${pct(nowM)}%"></u>` : ""}</div>${pauses.length ? `<small class="dr-pause">Repasse à la maison ${pauses.map(([a, z]) => `${minLabel(a)}–${minLabel(z)}`).join(", ")}</small>` : ""}</div>`;
    }).join("");
    out.push(card("planning", "Qui est où", `${rows}<div class="dr-ax"><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>`, "planning"));
  }
  // ---- enfants
  const kd = kids().map((k) => { const dep = careFor(k, today, "depose"), rec = careFor(k, today, "recupere");
    if (!dep && !rec) return "";
    const pill = (c, ic, lab) => c ? `<span class="dr-k"><em>${ic} ${lab}</em><b>${minLabel(c.time_min)}</b><span>${who(c.who)}</span></span>` : "";
    return `<div class="dr-kid">${kidAv(k)}<b>${esc(k.name)}</b><div class="dr-kp">${pill(dep, "🎒", "Dépose")}${pill(rec, "🚗", "Récupère")}</div></div>`; }).filter(Boolean);
  if (kd.length) out.push(card("enfants", "Enfants", kd.join(""), "enfants"));
  // ---- rendez-vous : frise avec l'heure à gauche
  if (evs.length) out.push(card("agenda", "Rendez-vous", `<ul class="dr-tl">${evs.slice(0, 5).map((e) => {
    const d = new Date(e.start_at), past = !e.all_day && (e.end_at ? new Date(e.end_at) : new Date(d.getTime() + 36e5)) < now, isNext = e === next;
    return `<li class="${past ? "past" : ""} ${isNext ? "next" : ""}"><time>${e.all_day ? "Journée" : hm(d)}</time><span style="--c:${esc(evColor(e))}"></span><div><b>${esc(e.title)}</b>${e.owner_id && e.owner_id !== S.me.id ? `<small>${esc(personName(e.owner_id))}</small>` : ""}${e.location ? `<small>📍 ${esc(e.location)}</small>` : ""}</div>${isNext ? '<em>Prochain</em>' : ""}</li>`; }).join("")}</ul>${evs.length > 5 ? `<p class="dr-more">+ ${evs.length - 5} autre${evs.length > 6 ? "s" : ""}</p>` : ""}`, "agenda"));
  // ---- tâches
  if (tk.length) out.push(card("taches", "Tâches", `<ul class="dr-tasks">${tk.slice(0, 4).map((t) => `<li><i></i><span>${esc(t.title)}</span>${new Date(t.due_at) < today ? "<em>en retard</em>" : ""}</li>`).join("")}</ul>${tk.length > 4 ? `<p class="dr-more">+ ${tk.length - 4} autre${tk.length > 5 ? "s" : ""}</p>` : ""}`, "taches", `<span class="dr-n">${tk.length}</span>`));
  // ---- compteurs : courses, messages, santé
  const tiles = [shop && ["courses", "courses", shop, "à acheter"], msg && ["mots", "mots", msg, msg > 1 ? "messages à lire" : "message à lire"], hl.length && ["sante", "sante", hl.length, "santé à faire"]].filter(Boolean);
  if (tiles.length) out.push(`<div class="dr-tiles t${tiles.length}">${tiles.map(([k, href, n, l]) => `<a href="#${href}" style="--c:${APP_COLORS[k]}"><span class="dr-i" style="background:${APP_COLORS[k]}">${icon(ROUTE_ICON[k], 16, 2.2)}</span><b>${n}</b><small>${l}</small></a>`).join("")}</div>`);
  if (nw) out.push(`<a class="dr-night" href="#planning"><span>🌙</span><div><small>Cette nuit</small><b>${nw === S.me.id ? "C'est toi qui te lèves" : esc(personName(nw)) + " se lève"}</b></div></a>`);
  // ---- en-tête
  const hello = h < 6 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const chips = [evs.length && `${evs.length} rendez-vous`, tk.length && `${tk.length} tâche${tk.length > 1 ? "s" : ""}`, shop && `${shop} course${shop > 1 ? "s" : ""}`].filter(Boolean);
  openSheet(`<div class="dr-hero"><div class="dr-hi"><small>${esc(fmtDay.format(today).replace(/^./, (c) => c.toUpperCase()))}</small><h3>${hello} ${esc(S.me.display_name || "")}</h3>
      ${next ? `<p>Prochain rendez-vous à <b>${hm(new Date(next.start_at))}</b> · ${esc(next.title)}</p>` : `<p>${chips.length ? "Voilà ta journée" : "Journée tranquille 🌿"}</p>`}</div>
      <div class="dr-av">${people.map((p) => avatar(p, 34)).join("")}</div>
      ${chips.length ? `<div class="dr-chips">${chips.map((c) => `<span>${c}</span>`).join("")}</div>` : ""}</div>
    <div class="dr">${out.join("") || `<div class="empty">Rien de prévu aujourd'hui.</div>`}</div>
    <button class="btn" type="button" id="dr-ok">C'est parti</button>`, (r) => {
    $("#dr-ok", r).onclick = closeSheet;
    $$("a[href^='#']", r).forEach((a) => (a.onclick = () => closeSheet()));
  });
}
function dayRecap(tries = 0) {
  if (DEMO) return;
  const k = ymd(new Date());
  if (store.get(DAY_KEY, null) === k) return;
  if (!S.me || !S.ready || $("#sheet-root")?.children.length || document.visibilityState !== "visible") { if (tries < 40) setTimeout(() => dayRecap(tries + 1), 1500); return; }
  store.set(DAY_KEY, k);
  dayRecapSheet();
}
setTimeout(dayRecap, 1800);
// la fenêtre se rouvre aussi au retour dans l'appli le lendemain (appli restée en mémoire)
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(dayRecap, 600); });
