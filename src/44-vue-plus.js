/* ------------------------------------------------------------------ */
/* Version 1.2 : Plus · Petits mots · Moments · Maison · Coffre        */
/* ------------------------------------------------------------------ */
const SD_ICON = { anniv: "🎂", mariage: "💍", fete: "🎉", autre: "⭐" };
const SD_LABEL = { anniv: "Anniversaire", mariage: "Mariage", fete: "Fête", autre: "Autre" };
const WISH_KIND = { resto: ["🍽️", "Restos"], sortie: ["🎟️", "Sorties"], weekend: ["🧳", "Week-ends"], film: ["🎬", "Films & séries"], cadeau: ["🎁", "Idées cadeaux"], autre: ["✨", "Autres"] };
const VAULT_CAT = { wifi: ["📶", "Wifi"], contact: ["📞", "Contacts"], contrat: ["📄", "Contrats"], document: ["🪪", "Papiers"], garantie: ["🧾", "Garanties"], autre: ["📌", "Autre"] };
const NOTE_COLORS = ["#ffe58f", "#ffc9de", "#b7eb8f", "#bae0ff", "#d3adf7"];
const fmtDM = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const fmtDMY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const back = (title, sub = "") => `<div class="top"><div class="back-title"><a class="icon-btn" href="#accueil" aria-label="Retour">‹</a><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div></div></div>`;
S.momentsTab = "envies"; S.wishKind = "all"; S.vaultCat = "all";

const unreadNotes = () => (S.love_notes || []).filter((n) => n.from_id !== S.me?.id && !n.read_at).length;
function nextOcc(d) {
  const t = startOfDay(new Date());
  for (const y of [t.getFullYear(), t.getFullYear() + 1]) {
    const x = new Date(y, d.month - 1, Math.min(d.day, new Date(y, d.month, 0).getDate()));
    if (x >= t) return x;
  }
}
const daysUntil = (date) => Math.round((startOfDay(date) - startOfDay(new Date())) / 86400000);
const inLabel = (n) => (n === 0 ? "Aujourd'hui !" : n === 1 ? "Demain" : `Dans ${n} j`);
const visibleDates = () => (S.special_dates || []).filter((d) => !d.only_me || d.created_by === S.me.id);
const dateFromYMD = (v) => { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d); };

/* Blocs de la page d'accueil (v1.8 : personnalisable) */
function blockPushInvite() {
  if (api.demo || !PUSH_OK || !S.push.checked || S.push.subscribed || Notification.permission !== "default" || store.get("nousdeux-push-later", false)) return "";
  return `<div class="card push-invite"><h2>🔔 Active les notifications</h2><p class="hint" style="margin:0 0 10px">Sois prévenu quand ${esc(S.partner?.display_name || "l'autre")} ajoute une course, t'écrit un petit mot ou te confie une tâche.</p>
      <div class="two"><button class="btn ghost" id="push-later" style="margin:0">Plus tard</button><button class="btn" id="push-on" style="margin:0">Activer</button></div></div>`;
}
function blockNote() {
  const note = (S.love_notes || []).filter((n) => n.from_id !== S.me.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!note) return "";
  const who = S.members.find((m) => m.id === note.from_id);
  const t = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(note.created_at));
  return `<a class="card noterow" href="#mots">${avatar(who, 36)}<div class="tx"><small>${note.hidden ? "Mot secret" : "Mot"} de ${esc(personName(note.from_id))} · ${t}</small><b>${note.hidden ? "Touche pour le découvrir" : esc(note.body)}</b></div><span class="unread"></span></a>`;
}
function blockReminders() {
  const soon = visibleDates().map((d) => ({ d, n: daysUntil(nextOcc(d)) })).filter((x) => x.n <= 14).sort((a, b) => a.n - b.n);
  const exp = (S.vault_items || []).filter((v) => v.expires_on).map((v) => ({ v, n: daysUntil(dateFromYMD(v.expires_on)) })).filter((x) => x.n <= 30).sort((a, b) => a.n - b.n);
  if (!soon.length && !exp.length) return "";
  return `<div class="card"><h2>🔔 À ne pas oublier</h2>
      ${soon.map(({ d, n }) => `<a class="row" href="#moments" style="color:inherit;text-decoration:none"><div class="time">${SD_ICON[d.kind] || "⭐"}</div><div class="main"><div class="title">${esc(d.title)}</div><div class="meta">${esc(fmtDM.format(nextOcc(d)))}${d.only_me ? " · 🤫 surprise" : ""}</div></div><span class="chip ${n <= 2 ? "late" : ""}">${inLabel(n)}</span></a>`).join("")}
      ${exp.map(({ v, n }) => `<a class="row" href="#coffre" style="color:inherit;text-decoration:none"><div class="time">${VAULT_CAT[v.category]?.[0] || "📌"}</div><div class="main"><div class="title">${esc(v.title)}</div><div class="meta">Expire le ${esc(fmtDMY.format(dateFromYMD(v.expires_on)))}</div></div><span class="chip ${n <= 7 ? "late" : ""}">${n < 0 ? "Expiré" : inLabel(n)}</span></a>`).join("")}
    </div>`;
}

