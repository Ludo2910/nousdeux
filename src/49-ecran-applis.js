/* ------------------------------------------------------------------ */
/* Version 4.0 : l'accueil devient un écran d'applis                    */
/* ------------------------------------------------------------------ */
const WALLS = {
  aurore: "linear-gradient(160deg,#7C3AED 0%,#2563EB 55%,#06B6D4 100%)",
  coucher: "linear-gradient(160deg,#F97316 0%,#EC4899 55%,#8B5CF6 100%)",
  foret: "linear-gradient(160deg,#065F46 0%,#0D9488 50%,#84CC16 100%)",
  ocean: "linear-gradient(160deg,#0F172A 0%,#1E3A8A 50%,#0EA5E9 100%)",
  sable: "linear-gradient(160deg,#B45309 0%,#D97706 45%,#FCD34D 100%)",
  nuit: "linear-gradient(160deg,#020617 0%,#1E1B4B 55%,#312E81 100%)",
};
const WALL_KEY = "nousdeux-fond";
const wall = () => { const w = store.get(WALL_KEY, "aurore"); return w.startsWith("data:") ? `center / cover no-repeat url("${w}")` : WALLS[w] || WALLS.aurore; };
// [route ou action, nom, icône, couleur]
const APP_COLORS = { resume: "#FFB000", recap: "#5856D6", jour: "#FF9500", agenda: "#FF3B30", courses: "#34C759", taches: "#0A84FF", mots: "#30B0C7", planning: "#AF52DE", enfants: "#F59F00", sante: "#FF2D55", recettes: "#FF9500", moments: "#5856D6", maison: "#2E9E62", listes: "#34C759", coffre: "#8E8E93", recherche: "#636366", reglages: "#8E8E93", notifications: "#FF3B30", agendas: "#1E7BE6", raccourcis: "#0A84FF", sauvegarde: "#5856D6", activite: "#FF9500" };
const FOLDERS = {
  famille: ["Famille", ["enfants", "sante", "recettes", "moments"]],
  reglages_f: ["Réglages", ["reglages", "notifications", "agendas", "raccourcis", "sauvegarde", "activite"]],
};
// v4.11 : le contenu des dossiers se règle (sortir une icône sur l'accueil, en remettre une)
const FOLDERS_KEY = "nousdeux-dossiers";
function folderApps(k) {
  const saved = store.get(FOLDERS_KEY, {}) || {}, home = appLayout().order;
  return (saved[k] || FOLDERS[k][1]).filter((x) => APP_LIST[x] && !home.includes(x));
}
function saveFolder(k, list) { const saved = store.get(FOLDERS_KEY, {}) || {}; saved[k] = list; store.set(FOLDERS_KEY, saved); }
function appOutOfFolder(k, x) {
  saveFolder(k, folderApps(k).filter((y) => y !== x));
  const l = appLayout(); l.order = l.order.filter((y) => y !== x); l.hidden = l.hidden.filter((y) => y !== x);
  const fi = l.order.indexOf(k); l.order.splice(fi >= 0 ? fi + 1 : l.order.length, 0, x); // juste après le dossier
  saveLayout(l);
}
function appIntoFolder(k, x) {
  const l = appLayout(); l.order = l.order.filter((y) => y !== x); saveLayout(l);
  saveFolder(k, [...folderApps(k).filter((y) => y !== x), x]);
}
function appBadge(k) {
  if (k === "courses") return S.shopping_items.filter((i) => !i.checked).length;
  if (k === "taches") return S.tasks.filter((t) => !t.done && t.assignee_id === S.me.id).length;
  if (k === "mots") return unreadNotes();
  if (k === "sante") return (S.health_items || []).filter((x) => !x.done_date && x.due_date && daysTo(x.due_date) <= 7).length;
  if (k === "sauvegarde") return backupLate() ? "!" : 0;
  if (k === "recap") return new Date().getDay() === 0 && new Date().getHours() >= 12 ? "!" : 0;
  if (FOLDERS[k]) { const n = folderApps(k).reduce((s, x) => s + (Number(appBadge(x)) || 0), 0); return n || (folderApps(k).some((x) => appBadge(x) === "!") ? "!" : 0); }
  return 0;
}
const appIcon = (k) => ({ jour: "sun", rentre: "car", ajouter: "plus", resume: "mug" }[k] || ROUTE_ICON[k] || "dots");
function appTile(k, label, color, extra = "") {
  const b = appBadge(k);
  const inner = FOLDERS[k]
    ? `<span class="app-ic folder">${folderApps(k).slice(0, 4).map((x) => `<i style="background:${APP_COLORS[x] || "#8E8E93"}">${icon(appIcon(x), 11, 2.4)}</i>`).join("")}</span>`
    : `<span class="app-ic" style="background:${color}">${icon(appIcon(k), 28, 2)}</span>`;
  return `<button class="app" data-app="${k}" ${extra}>${inner}${b ? `<b class="app-badge">${b}</b>` : ""}<span class="app-l">${esc(label)}</span></button>`;
}
const APP_LIST = { recap: "Récap", jour: "Ma journée", resume: "Résumé", agenda: "Agenda", courses: "Courses", taches: "Tâches", mots: "Messages", planning: "Planning", famille: "Famille", rentre: "Je rentre",
  maison: "Maison", listes: "Listes", coffre: "Coffre", recherche: "Recherche", ajouter: "Ajouter", reglages_f: "Réglages",
  enfants: "Enfants", sante: "Santé", recettes: "Recettes", moments: "Moments", notifications: "Notifications", agendas: "Agendas", raccourcis: "Raccourcis", sauvegarde: "Sauvegarde", activite: "Activité", reglages: "Réglages", plus: "Plus" };
const APP_DEFAULT = ["jour", "resume", "agenda", "courses", "taches", "mots", "planning", "famille", "rentre", "maison", "listes", "coffre", "recherche", "ajouter", "reglages_f", "recap"];
const APPS_KEY = "nousdeux-icones", DOCK_KEY = "nousdeux-dock", DOCK_DEFAULT = ["accueil", "agenda", "courses", "taches", "mots"];
function appLayout() {
  const saved = store.get(APPS_KEY, null);
  let order = (saved?.order || APP_DEFAULT).filter((k) => APP_LIST[k]);
  const hidden = (saved?.hidden || []).filter((k) => APP_LIST[k]);
  for (const k of APP_DEFAULT) if (!order.includes(k) && !hidden.includes(k)) { const at = order.indexOf(APP_DEFAULT[APP_DEFAULT.indexOf(k) - 1]); order.splice(at >= 0 ? at + 1 : order.length, 0, k); }
  return { order, hidden };
}
const saveLayout = (l) => store.set(APPS_KEY, l);
// Mode « modifier » : appui long sur une icône, glisser pour déplacer, « − » pour retirer
function bindSpringEdit(root) {
  const grid = $("#apps", root); if (!grid) return;
  if (!S.springEdit) {
    let t = null, sx = 0, sy = 0;
    grid.addEventListener("pointerdown", (e) => { if (!e.target.closest(".app")) return; sx = e.clientX; sy = e.clientY; t = setTimeout(() => { bindSpringEdit.justLong = true; navigator.vibrate?.(15); S.springEdit = true; render(); }, 480); });
    const cancel = (e) => { if (t && (!e || e.type !== "pointermove" || Math.hypot(e.clientX - sx, e.clientY - sy) > 8)) { clearTimeout(t); t = null; } };
    grid.addEventListener("pointermove", cancel); grid.addEventListener("pointerup", () => cancel()); grid.addEventListener("pointercancel", () => cancel());
    grid.addEventListener("contextmenu", (e) => e.preventDefault());
    const nav = $("nav.bottom", root);
    if (nav && innerWidth < 900) {
      let t2 = null;
      nav.addEventListener("pointerdown", (e) => { if (!e.target.closest("a[data-k]")) return; t2 = setTimeout(() => { bindSpringEdit.dockLong = true; navigator.vibrate?.(15); S.springEdit = true; render(); }, 480); });
      ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => nav.addEventListener(ev, () => { clearTimeout(t2); t2 = null; }));
      nav.addEventListener("click", (e) => { if (bindSpringEdit.dockLong) { e.preventDefault(); bindSpringEdit.dockLong = false; } }, true);
      nav.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    return;
  }
  const L = appLayout();
  const persist = () => { L.order = [...$$(".app[data-key]", grid).map((b) => b.dataset.key), ...L.order.filter((k) => L.hidden.includes(k))].filter((k, i, a) => a.indexOf(k) === i && !L.hidden.includes(k)); saveLayout(L); };
  $$(".app[data-key]", grid).forEach((b) => {
    const rm = document.createElement("span"); rm.className = "app-rm"; rm.textContent = "−"; rm.setAttribute("aria-label", "Retirer"); b.appendChild(rm);
    rm.addEventListener("pointerdown", (e) => e.stopPropagation());
    rm.addEventListener("click", (e) => { e.stopPropagation(); L.hidden.push(b.dataset.key); L.order = L.order.filter((k) => k !== b.dataset.key); saveLayout(L); render(); });
  });
  let drag = null;
  const navEl = $("nav.bottom", root);
  grid.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".app[data-key]"); if (!b || e.target.closest(".app-rm")) return;
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    const r = b.getBoundingClientRect();
    drag = { b, dx: e.clientX - r.left, dy: e.clientY - r.top, ghost: b.cloneNode(true) };
    Object.assign(drag.ghost.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", zIndex: 999, pointerEvents: "none", transform: "scale(1.12)" });
    drag.ghost.classList.add("ghost"); document.body.appendChild(drag.ghost); b.classList.add("placeholder");
  });
  const onMove = (e) => {
    if (!drag) return;
    drag.ghost.style.left = e.clientX - drag.dx + "px"; drag.ghost.style.top = e.clientY - drag.dy + "px";
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest(".app[data-key]");
    if (over && over !== drag.b && grid.contains(over)) {
      const items = $$(".app[data-key]", grid);
      grid.insertBefore(drag.b, items.indexOf(over) > items.indexOf(drag.b) ? over.nextSibling : over);
    }
    navEl?.classList.toggle("drop", overDock(e.clientX, e.clientY));
  };
  const overDock = (x, y) => { const r = navEl?.getBoundingClientRect(); return r && innerWidth < 900 && x >= r.left && x <= r.right && y >= r.top - 10 && y <= r.bottom; };
  const end = (e) => {
    if (!drag) return;
    const k = drag.b.dataset.key, onDock = e && overDock(e.clientX, e.clientY);
    drag.ghost.remove(); drag.b.classList.remove("placeholder"); drag = null; navEl?.classList.remove("drop"); persist();
    if (onDock) {
      const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
      if (!ROUTES[k]) return toast("Cette icône ne peut pas aller dans le dock");
      if (dock.includes(k)) return toast("Elle est déjà dans le dock");
      if (dock.length >= 5) return toast("Le dock est plein (5 icônes) : retire d'abord une icône avec « − »");
      const items = $$("a[data-k]", navEl).filter((a) => getComputedStyle(a).display !== "none").sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      let at = items.findIndex((a) => e.clientX < a.getBoundingClientRect().left + a.offsetWidth / 2); if (at < 0) at = dock.length;
      dock.splice(at, 0, k); store.set(DOCK_KEY, dock); render();
    }
  };
  // suivi au niveau du document : la capture du doigt se perd quand l'icône change de place
  document.addEventListener("pointermove", onMove); document.addEventListener("pointerup", end); document.addEventListener("pointercancel", () => end());
  const off = () => { document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerup", end); };
  window.addEventListener("hashchange", off, { once: true }); bindSpringEdit.off?.(); bindSpringEdit.off = off;
  bindDockEdit(navEl);
  $("#ed-done", root).onclick = () => { S.springEdit = false; render(); };
  $("#ed-reset", root).onclick = () => { if (!confirm("Remettre les icônes, les dossiers et le dock comme au départ ?")) return; store.set(APPS_KEY, null); store.set(DOCK_KEY, null); store.set(FOLDERS_KEY, null); render(); };
  $("#ed-add", root).onclick = () => {
    const off = Object.keys(APP_LIST).filter((k) => !L.order.includes(k) || L.hidden.includes(k));
    openSheet(`<h3>Ajouter une icône à l'écran</h3>${off.length ? `<div class="apps in sheet-apps">${off.map((k) => `<button class="app" data-put="${k}"><span class="app-ic${FOLDERS[k] ? " folder" : ""}" style="background:${FOLDERS[k] ? "var(--muted)" : APP_COLORS[k] || ({ rentre: "#0EA5E9", ajouter: "#1C1C1E" }[k]) || "#8E8E93"}">${FOLDERS[k] ? "" : icon(appIcon(k), 28, 2)}</span><span class="app-l dark">${esc(APP_LIST[k])}</span></button>`).join("")}</div>` : `<p class="hint">Toutes les icônes sont déjà sur l'écran.</p>`}`, (r) => {
      $$("[data-put]", r).forEach((b) => (b.onclick = () => { const k = b.dataset.put; L.hidden = L.hidden.filter((x) => x !== k); if (!L.order.includes(k)) L.order.push(k); saveLayout(L); closeSheet(); render(); }));
    });
  };
  $("#ed-dock", root).onclick = dockSheet;
}
// Dock en mode modifier : glisser pour réordonner, « − » pour retirer
function bindDockEdit(nav) {
  if (!nav || innerWidth >= 900) return;
  nav.classList.add("editing");
  const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
  const save = () => { store.set(DOCK_KEY, dock); $$("a[data-k]", nav).forEach((a) => { const i = dock.indexOf(a.dataset.k); if (i >= 0) a.style.setProperty("--o", i); }); };
  const items = () => $$("a[data-k]", nav).filter((a) => dock.includes(a.dataset.k));
  items().forEach((a) => {
    a.addEventListener("click", (e) => e.preventDefault());
    if (a.dataset.k === "accueil") return;
    const rm = document.createElement("i"); rm.className = "app-rm dock-rm"; rm.textContent = "−"; a.appendChild(rm);
    rm.addEventListener("pointerdown", (e) => e.stopPropagation());
    rm.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); dock.splice(dock.indexOf(a.dataset.k), 1); store.set(DOCK_KEY, dock); render(); });
  });
  let d = null;
  nav.addEventListener("pointerdown", (e) => { const a = e.target.closest("a[data-k]"); if (!a || e.target.closest(".dock-rm") || !dock.includes(a.dataset.k)) return; e.preventDefault(); a.setPointerCapture(e.pointerId); d = a; a.classList.add("lift"); });
  nav.addEventListener("pointermove", (e) => {
    if (!d) return;
    const sorted = items().sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
    const target = sorted.find((a) => a !== d && Math.abs(e.clientX - (a.getBoundingClientRect().left + a.offsetWidth / 2)) < a.offsetWidth / 2);
    if (target) { const from = dock.indexOf(d.dataset.k), to = dock.indexOf(target.dataset.k); dock.splice(from, 1); dock.splice(to, 0, d.dataset.k); save(); }
  });
  const up = () => { if (d) { d.classList.remove("lift"); d = null; save(); } };
  nav.addEventListener("pointerup", up); nav.addEventListener("pointercancel", up);
}
function dockSheet() {
  let dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT.slice();
  const choices = ["accueil", "agenda", "courses", "taches", "mots", "planning", "enfants", "sante", "recettes", "jour", "maison", "listes", "coffre", "moments", "recherche"];
  const paint = (r) => {
    $("#dk-list", r).innerHTML = choices.map((k) => `<label class="dk-row"><input type="checkbox" data-dk="${k}" ${dock.includes(k) ? "checked" : ""} ${k === "accueil" ? "disabled" : ""}><span class="h-ic" style="background:${APP_COLORS[k] || "#5B4FE0"}">${icon(ROUTE_ICON[k] || "home", 18, 2.2)}</span><span>${esc(ROUTES[k]?.label || k)}</span>${dock.includes(k) ? `<b class="dk-n">${dock.indexOf(k) + 1}</b>` : ""}</label>`).join("");
    $$("[data-dk]", r).forEach((c) => (c.onchange = () => {
      const k = c.dataset.dk;
      if (c.checked) { if (dock.length >= 5) { c.checked = false; return toast("5 icônes maximum : retire d'abord une icône"); } dock.push(k); } else dock = dock.filter((x) => x !== k);
      store.set(DOCK_KEY, dock); paint(r); render();
    }));
  };
  openSheet(`<h3>Le dock (en bas de l'écran)</h3><p class="hint" style="margin-top:0">Choisis jusqu'à 5 icônes, dans l'ordre où tu les coches. Il reste sur cet appareil.</p><div class="card" id="dk-list"></div>`, paint);
}
function viewSpring() {
  const now = new Date();
  const nextEv = allEvents().filter((e) => new Date(e.start_at) >= (e.all_day ? startOfDay(now) : now) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
  const todayEv = allEvents().filter((e) => sameDay(e.start_at, now) && (e.all_day || new Date(e.start_at) >= now) && !isActivity(e)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const other = S.partner;
  const otherP = other && (S.schedule_blocks || []).length ? statusParts(other.id) : null;
  const k0 = kids()[0];
  const care = k0 ? ["depose", "recupere"].map((kd) => careFor(k0, now, kd)).filter(Boolean) : [];
  const unread = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const lay = appLayout();
  const apps = lay.order.filter((k) => !lay.hidden.includes(k)).map((k) => [k, APP_LIST[k]]);
  const col = (k) => ({ rentre: "#0EA5E9", ajouter: "#1C1C1E" }[k] || APP_COLORS[k] || "#8E8E93");
  const html = `<div class="spring">
    <div class="widgets">
      <a class="wdg big" href="#jour"><span class="clock" id="sp-clock">${pad(now.getHours())}:${pad(now.getMinutes())}</span><span class="wtxt"><span>${esc(fmtDay.format(now).replace(/^./, (c) => c.toUpperCase()))}</span>${other ? `<b>${esc(other.display_name)} · ${otherP ? otherP.main : "pas de planning"}</b>${otherP ? otherP.sub.map((x) => `<small>${x}</small>`).join("") : ""}` : `<b>Bonjour ${esc(S.me.display_name)}</b>`}</span></a>
      <a class="wdg" href="#agenda"><small>${nextEv ? esc(shortDay(new Date(nextEv.start_at))) : "Agenda"}</small><b>${nextEv ? esc(nextEv.title) : "Rien de prévu"}</b>${nextEv && !nextEv.all_day ? `<small>${hm(new Date(nextEv.start_at))}${todayEv.length > 1 ? ` · +${todayEv.length - 1} aujourd'hui` : ""}</small>` : ""}</a>
      ${k0 ? `<a class="wdg" href="#enfants"><small>${esc(k0.name)}</small>${care.length ? care.map((c) => `<b>${c.kind === "depose" ? "Dépose" : "Récupère"} ${minLabel(c.time_min)}</b><small>${c.who === S.me.id ? "toi" : esc(personName(c.who))}</small>`).join("") : `<b>Rien de prévu</b><small>aujourd'hui</small>`}</a>`
        : `<a class="wdg" href="#courses"><small>Courses</small><b>${appBadge("courses")} article${appBadge("courses") > 1 ? "s" : ""}</b><small>à acheter</small></a>`}
      ${unread ? `<a class="wdg wide" href="#mots"><small>Message de ${esc(personName(unread.from_id))}</small><b>${unread.hidden ? "🔒 Un mot secret" : esc(unread.body || "📷 Une photo")}</b></a>` : ""}
    </div>
    ${S.springEdit ? `<div class="edit-bar"><button id="ed-add">+ Icône</button><button id="ed-dock">Dock</button><button id="ed-reset">Par défaut</button><button id="ed-done" class="on">Terminé</button></div>` : ""}
    <div class="apps ${S.springEdit ? "editing" : ""}" id="apps">${apps.map(([k, l]) => appTile(k, l, col(k), S.springEdit ? `data-key="${k}"` : "")).join("")}</div>
    ${S.springEdit ? `<p class="edit-hint">Fais glisser une icône pour la déplacer, ou jusque dans le dock · « − » pour la retirer</p>` : `<div class="spring-foot"><button class="wall-btn" id="wall">Fond d'écran</button><button class="wall-btn" id="edit">Modifier l'écran</button></div>`}
  </div>`;
  return {
    html,
    mount(root) {
      document.body.classList.add("on-spring");
      $(".screen", root).style.background = wall();
      $$("[data-app]", root).forEach((b) => (b.onclick = (e) => { if (S.springEdit || bindSpringEdit.justLong) { e.preventDefault(); bindSpringEdit.justLong = false; return; } openApp(b.dataset.app); }));
      $("#wall", root)?.addEventListener("click", wallSheet);
      $("#edit", root)?.addEventListener("click", () => { S.springEdit = true; render(); });
      bindSpringEdit(root);
      clearInterval(render.clock);
      render.clock = setInterval(() => { const c = $("#sp-clock"); if (!c) return clearInterval(render.clock); const d = new Date(); c.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }, 15000);
    },
  };
}
function openApp(k) {
  if (FOLDERS[k]) return folderSheet(k);
  if (k === "rentre") return homeSheetEta();
  if (k === "ajouter") return addSheet();
  if (k === "resume") return dayRecapSheet();
  location.hash = k;
}
function folderSheet(k, editing = false) {
  const name = FOLDERS[k][0], list = folderApps(k);
  $(".folder-ov")?.remove();
  const ov = document.createElement("div"); ov.className = "folder-ov";
  ov.innerHTML = `<div class="folder-box" role="dialog" aria-label="${esc(name)}"><b class="folder-t">${esc(name)}</b>
    <div class="apps in ${editing ? "editing" : ""}">${list.map((x) => appTile(x, APP_LIST[x] || ROUTES[x]?.label || x, APP_COLORS[x] || "#8E8E93", editing ? "" : "")).join("")}${editing ? `<button class="app f-add" data-fadd><span class="app-ic">+</span><span class="app-l">Ajouter</span></button>` : ""}${!list.length && !editing ? `<p class="f-empty">Dossier vide</p>` : ""}</div>
    <p class="f-hint">${editing ? "Glisse une icône hors du cadre (ou touche ↗) pour la mettre sur l'accueil." : "Appui long sur une icône pour la sortir du dossier."}</p>
    ${editing ? `<button class="f-done">OK</button>` : ""}</div>`;
  ov.style.background = "rgba(0,0,0,.35)";
  document.body.appendChild(ov);
  const box = $(".folder-box", ov), grid = $(".apps", ov);
  const close = () => { ov.remove(); render(); };
  ov.onclick = (e) => { if (e.target === ov) editing ? close() : ov.remove(); };
  $(".f-done", ov)?.addEventListener("click", close);
  if (editing) {
    $$(".app[data-app]", grid).forEach((b) => b.insertAdjacentHTML("beforeend", `<i class="f-out" data-out="${b.dataset.app}" aria-label="Mettre sur l'accueil">↗</i>`));
    $$("[data-out]", grid).forEach((o) => o.addEventListener("click", (e) => { e.stopPropagation(); appOutOfFolder(k, o.dataset.out); toast(`↗ ${APP_LIST[o.dataset.out]} est sur l'accueil`); folderSheet(k, true); render(); }));
    $("[data-fadd]", grid).onclick = () => {
      const home = appLayout().order.filter((x) => !FOLDERS[x] && !["ajouter", "recherche", "rentre", "resume"].includes(x));
      openSheet(`<h3>Mettre dans « ${esc(name)} »</h3><div class="apps in sheet-apps">${home.map((x) => `<button class="app" data-in="${x}"><span class="app-ic" style="background:${APP_COLORS[x] || "#8E8E93"}">${icon(appIcon(x), 28, 2)}</span><span class="app-l dark">${esc(APP_LIST[x])}</span></button>`).join("")}</div>`, (r) => {
        $$("[data-in]", r).forEach((b) => (b.onclick = () => { appIntoFolder(k, b.dataset.in); closeSheet(); folderSheet(k, true); render(); }));
      });
    };
  }
  // appui long → mode modification ; puis glisser une icône hors du cadre → sur l'accueil
  let t = null, drag = null, sx = 0, sy = 0;
  grid.addEventListener("pointerdown", (e) => {
    const a = e.target.closest(".app[data-app]"); if (!a || e.target.closest("[data-out]")) return;
    sx = e.clientX; sy = e.clientY;
    const startDrag = () => {
      const r = a.getBoundingClientRect(), g = a.cloneNode(true); g.className = "app f-ghost";
      Object.assign(g.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px" });
      document.body.append(g); a.style.opacity = ".25";
      drag = { a, g, x: e.clientX, y: e.clientY, r, k: a.dataset.app };
    };
    t = setTimeout(() => { t = null; navigator.vibrate?.(15); if (!editing) { editing = true; folderSheet(k, true); return; } startDrag(); }, editing ? 180 : 450);
  });
  const move = (e) => {
    if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { clearTimeout(t); t = null; }
    if (!drag) return;
    e.preventDefault();
    drag.g.style.transform = `translate(${e.clientX - drag.x}px, ${e.clientY - drag.y}px) scale(1.12)`;
    const br = box.getBoundingClientRect(), out = e.clientX < br.left || e.clientX > br.right || e.clientY < br.top - 30 || e.clientY > br.bottom;
    ov.classList.toggle("f-leaving", out);
  };
  const up = (e) => {
    if (t) { clearTimeout(t); t = null; }
    if (!drag) return;
    const d = drag; drag = null; d.g.remove(); d.a.style.opacity = "";
    if (ov.classList.contains("f-leaving")) {
      appOutOfFolder(k, d.k); ov.remove();
      S.springEdit = true; render(); // l'icône arrive sur l'accueil, en mode modification pour la placer
      toast(`↗ ${APP_LIST[d.k]} est sur l'accueil : glisse-la où tu veux`);
    }
    ov.classList.remove("f-leaving");
  };
  // à l'écoute de toute la page : le doigt peut sortir du dossier, et même de l'écran
  document.addEventListener("pointermove", move, { passive: false });
  document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  new MutationObserver((_, o) => { if (!ov.isConnected) { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); o.disconnect(); } }).observe(document.body, { childList: true });
  $$("[data-app]", ov).forEach((b) => (b.onclick = (e) => { if (editing) return e.preventDefault(); ov.remove(); openApp(b.dataset.app); }));
}
