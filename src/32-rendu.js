/* ------------------------------------------------------------------ */
/* Rendu principal                                                     */
/* ------------------------------------------------------------------ */
/* ---------- v3 : icônes au trait (plus d'emoji dans l'interface) ---------- */
const SVG = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.5l3 3 5-6"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mug: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 3.5v2.5M12.5 3.5v2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12H5M19 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
  book: '<path d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9"/><path d="M9 8h5"/>',
  health: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M8.5 11.5h2l1-2 1.5 4 1-2h1.5"/>',
  kid: '<circle cx="12" cy="8" r="3.2"/><path d="M6.5 20c.6-3.6 2.8-5.6 5.5-5.6s4.9 2 5.5 5.6"/><path d="M10.4 6.2c.6-.9 1.6-1.4 2.6-1.1"/>',
  note: '<path d="M4 5h16v11H9l-5 4z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  house: '<path d="M4 10.5L12 4l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  car: '<path d="M5 16v-5l2-5h10l2 5v5M5 16h14M6 16v2.5M18 16v2.5"/><circle cx="8.5" cy="13.2" r=".9"/><circle cx="15.5" cy="13.2" r=".9"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
};
const icon = (n, size = 22, w = 1.9) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n] || ""}</svg>`;
const ROUTE_ICON = { recap: "chart", jour: "sun", recettes: "book", sante: "health", enfants: "kid", accueil: "home", agenda: "cal", taches: "check", courses: "cart", plus: "dots", mots: "note", moments: "heart", maison: "house", coffre: "folder", raccourcis: "phone", listes: "list", notifications: "bell", activite: "pulse", recherche: "search", sauvegarde: "save", reglages: "gear", agendas: "cal", planning: "clock" };
// v3.4 : photo choisie → petite image carrée (160 px, JPEG ≈ 10 Ko), recadrée au centre
function pickPhoto() {
  return new Promise((resolve) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return resolve(null);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const N = 160, c = document.createElement("canvas"); c.width = c.height = N;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
        URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("Cette image n'a pas pu être lue"); resolve(null); };
      img.src = url;
    };
    inp.click();
  });
}
// v3.5 : image pour le chat (1600 px max, JPEG) → Blob
function pickImage(max = 1600) {
  return new Promise((resolve) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.style.display = "none"; document.body.appendChild(inp);
    inp.onchange = () => {
      const f = inp.files?.[0]; inp.remove(); if (!f) return resolve(null);
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => resolve(b ? { blob: b, preview: c.toDataURL("image/jpeg", 0.5) } : null), "image/jpeg", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("Cette image n'a pas pu être lue"); resolve(null); };
      img.src = url;
    };
    inp.click();
  });
}
// adresses temporaires des photos (valables 6 h)
const PHOTO_URL = new Map();
async function loadPhotos(root) {
  const imgs = $$("img[data-photo]", root);
  const need = [...new Set(imgs.map((i) => i.dataset.photo).filter((p) => !PHOTO_URL.has(p)))];
  if (need.length) { try { Object.entries(await api.photoUrls(need)).forEach(([p, u]) => PHOTO_URL.set(p, u)); } catch (e) { console.warn(e); } }
  imgs.forEach((i) => { const u = PHOTO_URL.get(i.dataset.photo); if (u && i.src !== u) i.src = u; });
}
function photoViewer(path) {
  const url = PHOTO_URL.get(path); if (!url) return;
  const v = document.createElement("div"); v.className = "pviewer";
  v.innerHTML = `<img src="${esc(url)}" alt=""><div class="pv-bar"><button class="pv-btn" id="pv-save">${icon("down", 18, 2.2)} Enregistrer sur le téléphone</button><button class="pv-btn" id="pv-close">Fermer</button></div>`;
  document.body.appendChild(v);
  const close = () => v.remove();
  v.onclick = (e) => { if (e.target === v) close(); };
  $("#pv-close", v).onclick = close;
  $("#pv-save", v).onclick = async () => {
    try {
      const blob = await (await fetch(url)).blob();
      const name = `NousDeux-${new Date().toISOString().slice(0, 10)}-${path.split("/").pop().slice(0, 8)}.jpg`;
      const file = new File([blob], name, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [file] }); return; }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      toast("Photo enregistrée dans tes téléchargements");
    } catch (e) { if (e?.name !== "AbortError") toast("Impossible d'enregistrer la photo"); }
  };
}
const kidAv = (k, big = false) => k.photo ? `<img class="kav${big ? " big" : ""}" src="${esc(k.photo)}" alt="${esc(k.name)}">` : `<span class="kav${big ? " big" : ""}" style="background:${esc(k.color)}">${esc(k.emoji)}</span>`;
const initial = (p) => esc((p?.display_name || "?").trim().charAt(0).toUpperCase());
const avatar = (p, size = 32) => p?.photo ? `<img class="avatar photo" src="${esc(p.photo)}" alt="${esc(p.display_name || "")}" style="width:${size}px;height:${size}px">` : `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;background:${esc(p?.color || "#8e8e93")}">${initial(p)}</span>`;

const ROUTES = {
  accueil: { icon: "🏠", label: "Accueil", view: viewSpring },
  jour: { icon: "☀️", label: "Ma journée", view: viewHome, hidden: true, parent: "accueil" },
  agenda: { icon: "📅", label: "Agenda", view: viewAgenda },
  courses: { icon: "🛒", label: "Courses", view: viewShopping },
  taches: { icon: "✅", label: "Tâches", view: viewTasks },
  mots: { icon: "💌", label: "Messages", view: viewNotes },
  plus: { icon: "☰", label: "Plus", view: viewPlus },
  moments: { icon: "💞", label: "Moments", view: viewMoments, hidden: true, parent: "accueil" },
  maison: { icon: "🏠", label: "Maison", view: viewHouse, hidden: true, parent: "accueil" },
  coffre: { icon: "🗂️", label: "Coffre", view: viewVault, hidden: true, parent: "accueil" },
  raccourcis: { icon: "📲", label: "Raccourcis", view: viewShortcuts, hidden: true, parent: "accueil" },
  listes: { icon: "📋", label: "Listes", view: viewChecklists, hidden: true, parent: "accueil" },
  notifications: { icon: "🔔", label: "Notifications", view: viewNotifications, hidden: true, parent: "accueil" },
  activite: { icon: "📰", label: "Activité", view: viewActivity, hidden: true, parent: "accueil" },
  recherche: { icon: "🔎", label: "Recherche", view: viewSearch, hidden: true, parent: "accueil" },
  sauvegarde: { icon: "💾", label: "Sauvegarde", view: viewBackup, hidden: true, parent: "accueil" },
  reglages: { icon: "⚙️", label: "Réglages", view: viewSettings, hidden: true, parent: "accueil" },
  agendas: { icon: "📅", label: "Agendas", view: viewCalendars, hidden: true, parent: "accueil" },
  planning: { icon: "🕒", label: "Planning", view: viewPlanning, hidden: true, parent: "agenda" },
  enfants: { icon: "👶", label: "Enfants", view: viewKids, hidden: true, parent: "accueil" },
  sante: { icon: "🩺", label: "Santé", view: viewHealth, hidden: true, parent: "accueil" },
  recettes: { icon: "📖", label: "Recettes", view: viewRecipes, hidden: true, parent: "accueil" },
  recap: { icon: "📊", label: "Récap de la semaine", view: viewRecap, hidden: true, parent: "accueil" },
};
const route = () => (ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : "accueil");
// Pages affichées en plus dans la barre latérale sur ordinateur
const SIDE_EXTRA = ["jour", "recap", "planning", "enfants", "sante", "recettes", "moments", "maison", "listes", "coffre", "notifications", "reglages"];

// v3 : retire l'emoji placé au début des titres (h1, h2, h3, intertitres)
const EMOJI_LEAD = /^(?:\s|\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[\u{1F1E6}-\u{1F1FF}])+/u;
function sober(html) {
  return html.replace(/(<(h1|h2|h3)\b[^>]*>|<div class="group-title[^"]*"[^>]*>)([^<]*)/g, (m, open, _t, txt) => open + txt.replace(EMOJI_LEAD, ""));
}
function render() {
  ACT = null;
  const r = route();
  const y = window.scrollY;
  const keepScroll = render.last === r;
  if (r !== "mots" && S.revealedNotes?.size) S.revealedNotes.clear();
  render.last = r;
  document.body.classList.toggle("on-spring", r === "accueil");
  let { html, fab, mount } = ROUTES[r].view();
  html = sober(html);
  // v4.0 : chaque page porte l'icône colorée de son « appli »
  if (r !== "accueil" && APP_COLORS[r] && ROUTE_ICON[r]) html = html.replace("<h1>", `<h1 class="with-ic"><span class="h-ic" style="background:${APP_COLORS[r]}">${icon(ROUTE_ICON[r], 20, 2.2)}</span>`);
  $("#app").innerHTML = `
    ${api.demo ? `<div class="demo-banner">Mode démo — vous êtes <b>${esc(S.me.display_name)}</b> · <a href="#reglages" style="color:inherit">changer</a></div>` : ""}
    <main class="screen">${html}</main>
    ${fab ? `<button class="fab" id="fab" aria-label="Ajouter">+</button>` : ""}
    <nav class="bottom"><div class="side-brand"><span class="avatars">${avatar(S.me, 26)}${S.partner ? avatar(S.partner, 26) : ""}</span><b>NousDeux</b></div>${Object.entries(ROUTES).filter(([, v]) => !v.hidden).map(([k, v]) => `<a href="#${k}" data-k="${k}" class="${k === r || (ROUTES[r].parent === k && !SIDE_EXTRA.includes(r)) ? "on" : ""} ${(store.get(DOCK_KEY, null) || DOCK_DEFAULT).includes(k) ? "" : "dock-off"}" style="${(() => { const d = store.get(DOCK_KEY, null) || DOCK_DEFAULT; return d.includes(k) ? `--o:${d.indexOf(k)}` : ""; })()}"><span style="--app:${APP_COLORS[k] || (k === "accueil" ? "#5B4FE0" : "#8E8E93")}">${icon(ROUTE_ICON[k], 24)}</span>${v.label}${k === "mots" && unreadNotes() ? `<i class="badge">${unreadNotes()}</i>` : k === "plus" && backupLate() ? `<i class="badge">!</i>` : ""}</a>`).join("")}
      ${(() => { const dock = store.get(DOCK_KEY, null) || DOCK_DEFAULT; return dock.filter((k) => ROUTES[k] && ROUTES[k].hidden).map((k) => `<a href="#${k}" data-k="${k}" class="dock-only ${k === r ? "on" : ""}" style="--o:${dock.indexOf(k)}"><span style="--app:${APP_COLORS[k] || "#8E8E93"}">${icon(ROUTE_ICON[k], 24)}</span>${ROUTES[k].label}</a>`).join(""); })()}
      <div class="side-sep">Raccourcis</div>${SIDE_EXTRA.map((k) => `<a href="#${k}" class="side-only ${k === r ? "on" : ""}"><span>${icon(ROUTE_ICON[k], 20)}</span>${ROUTES[k].label}${k === "mots" && unreadNotes() ? `<i class="badge">${unreadNotes()}</i>` : ""}</a>`).join("")}
      <div class="side-me">${esc(S.me.display_name)}${S.partner ? ` &amp; ${esc(S.partner.display_name)}` : ""}</div></nav>`;
  if (fab) $("#fab").onclick = fab;
  mount?.($("#app"));
  window.scrollTo(0, keepScroll ? y : 0);
}

