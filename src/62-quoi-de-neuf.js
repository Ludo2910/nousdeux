/* ------------------------------------------------------------------ */
/* v4.14 : « Quoi de neuf ? » après chaque mise à jour                  */
/* ------------------------------------------------------------------ */
// À chaque nouvelle version : ajouter une entrée EN HAUT de cette liste.
const CHANGELOG = [
  ["4.20.1", "12 déc.", ["☀️ Ma journée : la fenêtre attend maintenant que tes rendez-vous, tâches et courses soient chargés avant de s'ouvrir (avant, elle pouvait afficher « rien de prévu » à tort)."]],
  ["4.20.0", "9 déc.", ["🕒 Planning : tu peux maintenant modifier le planning de l'autre (ajouter, changer, supprimer un créneau, ou un changement exceptionnel). La personne concernée est prévenue."]],
  ["4.19.1", "8 déc.", ["Petite vérification technique, rien ne change pour vous."]],
  ["4.19.0", "7 déc.", ["Plus aucune phrase coupée : accueil, cartes Toi / Cécile, planning, récap, listes — les textes passent à la ligne au lieu de finir par « … »"]],
  ["4.18.2", "7 déc.", ["☀️ Fenêtre « Ma journée » refaite : en-tête, barre « qui est où » pour chacun, rendez-vous en frise, tâches et compteurs"]],
  ["4.18.1", "7 déc.", ["☀️ Nouvelle icône « Résumé du jour » sur l'accueil : rouvre la fenêtre de la journée quand tu veux"]],
  ["4.18.0", "7 déc.", ["☀️ Ma journée : à la première ouverture du jour, une petite fenêtre résume l'essentiel (planning, enfants, rendez-vous, tâches, courses, nuit)"]],
  ["4.17.0", "7 déc.", ["Planning : heures, résumé du jour et légende réalignés et espacés, plus rien ne se chevauche", "Planning : tu choisis la couleur d'un créneau (tous les créneaux du même nom la prennent)"]],
  ["4.16.2", "5 déc.", ["🛒 Courses : le bouton « ＋ » en haut crée une nouvelle liste (Supermarché, Pharmacie, Bricolage…) et toutes les listes restent visibles"]],
  ["4.16.1", "4 déc.", ["✏️ Listes : chaque élément se modifie avec le petit crayon", "🕒 Planning : les rendez-vous de l'agenda se placent à côté des créneaux, plus rien ne se superpose", "🎨 Les activités venues de l'agenda ont leur propre couleur (plus de rayures)"]],
  ["4.16.0", "3 déc.", ["🌙 Les nuits : qui se lève pour les enfants, dans le Planning (une nuit, certains jours, ou une nuit sur deux)", "Le récap du soir dit qui se lève cette nuit"]],
  ["4.15.2", "2 déc.", ["📱 iPhone : les fenêtres (nouvelle tâche, événement…) défilent correctement, même clavier ouvert", "👇 Glisse une fenêtre vers le bas pour la fermer"]],
  ["4.15.0", "2 déc.", ["📝 Les notes et le suivi s'affichent directement sous chaque tâche", "💬 Le bouton bulle sur une tâche ouvre tout le suivi et permet d'en ajouter sans ouvrir la fiche"]],
  ["4.14.0", "2 déc.", ["🆕 Cette fenêtre « Quoi de neuf ? » s'affiche après chaque mise à jour", "Elle reste disponible dans Réglages, tout en bas"]],
  ["4.13.0", "2 déc.", ["🎨 Les activités de Google Agenda (Orchestre le mercredi…) vont dans le Planning, plus dans les rendez-vous", "Touche l'événement pour choisir : Rendez-vous ou Activité, et pour qui"]],
  ["4.12.0", "1 déc.", ["✨ Ajout en une phrase : « dentiste jeudi 14h », « pain lait œufs », « appeler le garage demain »", "🔁 Relances automatiques des tâches « En attente » depuis 3 jours"]],
  ["4.11.0", "1 déc.", ["📂 Sortir une icône d'un dossier pour la mettre sur l'accueil (appui long, puis glisser)"]],
  ["4.10.0", "1 déc.", ["💬 Suivi des tâches : notes datées par l'un ou l'autre"]],
  ["4.9.0", "30 nov.", ["🎨 Couleur par nom d'événement : un « Violon » en orange = tous les « Violon » en orange"]],
  ["4.8.0", "30 nov.", ["📅 Calendrier façon Google Agenda : les événements écrits dans les cases"]],
  ["4.7.0", "30 nov.", ["👆 Balayer l'écran pour passer d'un onglet ou d'une page à l'autre"]],
  ["4.6.1", "30 nov.", ["👶 Planning : « Enfants seulement » pour déposer ou récupérer sans créer de créneau"]],
  ["4.6.0", "29 nov.", ["🔔 Être prévenu de tout ce que l'autre ajoute (réglable dans Notifications)"]],
  ["4.5.0", "29 nov.", ["📊 Récap de la semaine le dimanche soir"]],
];
const SEEN_KEY = "nousdeux-vu";
const verNum = (v) => String(v || "0").split(".").map(Number).reduce((a, x) => a * 1000 + (x || 0), 0);
function whatsNewSheet(since = null) {
  const list = since ? CHANGELOG.filter(([v]) => verNum(v) > verNum(since)).slice(0, 6) : CHANGELOG.slice(0, 10);
  if (!list.length) return;
  openSheet(`<h3>${since ? "✨ Quoi de neuf ?" : "📜 Les dernières nouveautés"}</h3>
    <p class="hint">${since ? `NousDeux vient de passer en version ${esc(APP_VERSION)}.` : `Version actuelle : ${esc(APP_VERSION)}`}</p>
    <div class="wn">${list.map(([v, d, items]) => `<div class="wn-v"><div class="wn-h"><b>Version ${esc(v)}</b><small>${esc(d)}</small></div><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>
    <button class="btn" type="button" id="wn-ok">${since ? "Super !" : "Fermer"}</button>`, (r) => { $("#wn-ok", r).onclick = closeSheet; });
}
function whatsNew(tries = 0) {
  if (DEMO) return;
  const seen = store.get(SEEN_KEY, null);
  if (seen === APP_VERSION) return;
  // pas pendant le chargement, ni par-dessus une fenêtre déjà ouverte
  if (!S.me || $("#sheet-root")?.children.length || document.visibilityState !== "visible") { if (tries < 40) setTimeout(() => whatsNew(tries + 1), 1500); return; }
  store.set(SEEN_KEY, APP_VERSION);
  whatsNewSheet(seen || "4.12.0");
}
setTimeout(whatsNew, 2500);

