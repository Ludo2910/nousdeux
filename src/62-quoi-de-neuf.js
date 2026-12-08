/* ------------------------------------------ ------------------------ */
/* v4.14 : « Quo i de neuf ? » après chaque mise à jour               */
/* ------------------------- ----------------------------------------- */ // À chaque nouvelle version : ajouter une e ntrée EN HAUT de cette liste.
const CHANGELO G = [
  ["4.19.1", "8 déc.", ["Petite vérif ication technique, rien ne change pour vous." ]],
  ["4.19.0", "7 déc.", ["Plus aucune phr ase coupée : accueil, cartes Toi / Cécile, planning, récap, listes — les textes passe nt à la ligne au lieu de finir par « … » "]],
  ["4.18.2", "7 déc.", ["☀️ Fenêtr e « Ma journée » refaite : en-tête, barre  « qui est où » pour chacun, rendez-vous e n frise, tâches et compteurs"]],
  ["4.18.1" , "7 déc.", ["☀️ Nouvelle icône « Rés umé du jour » sur l'accueil : rouvre la fen être de la journée quand tu veux"]],
  ["4. 18.0", "7 déc.", ["☀️ Ma journée : à l a première ouverture du jour, une petite fen être résume l'essentiel (planning, enfants,  rendez-vous, tâches, courses, nuit)"]],
  [ "4.17.0", "7 déc.", ["Planning : heures, ré sumé du jour et légende réalignés et espa cés, plus rien ne se chevauche", "Planning :  tu choisis la couleur d'un créneau (tous le s créneaux du même nom la prennent)"]],
  [ "4.16.2", "5 déc.", ["🛒 Courses : le bout on « ＋ » en haut crée une nouvelle liste  (Supermarché, Pharmacie, Bricolage…) et t outes les listes restent visibles"]],
  ["4.1 6.1", "4 déc.", ["✏️ Listes : chaque él ément se modifie avec le petit crayon", "� � Planning : les rendez-vous de l'agenda se p lacent à côté des créneaux, plus rien ne se superpose", "🎨 Les activités venues de  l'agenda ont leur propre couleur (plus de ra yures)"]],
  ["4.16.0", "3 déc.", ["🌙 Les  nuits : qui se lève pour les enfants, dans le Planning (une nuit, certains jours, ou une  nuit sur deux)", "Le récap du soir dit qui se lève cette nuit"]],
  ["4.15.2", "2 déc. ", ["📱 iPhone : les fenêtres (nouvelle t� �che, événement…) défilent correctement,  même clavier ouvert", "👇 Glisse une fen� �tre vers le bas pour la fermer"]],
  ["4.15. 0", "2 déc.", ["📝 Les notes et le suivi s 'affichent directement sous chaque tâche", " 💬 Le bouton bulle sur une tâche ouvre tou t le suivi et permet d'en ajouter sans ouvrir  la fiche"]],
  ["4.14.0", "2 déc.", ["🆕 Cette fenêtre « Quoi de neuf ? » s'affiche  après chaque mise à jour", "Elle reste dis ponible dans Réglages, tout en bas"]],
  ["4 .13.0", "2 déc.", ["🎨 Les activités de G oogle Agenda (Orchestre le mercredi…) vont dans le Planning, plus dans les rendez-vous",  "Touche l'événement pour choisir : Rendez- vous ou Activité, et pour qui"]],
  ["4.12.0 ", "1 déc.", ["✨ Ajout en une phrase : « dentiste jeudi 14h », « pain lait œufs »,  « appeler le garage demain »", "🔁 Relan ces automatiques des tâches « En attente »  depuis 3 jours"]],
  ["4.11.0", "1 déc.", [ "📂 Sortir une icône d'un dossier pour la mettre sur l'accueil (appui long, puis glisse r)"]],
  ["4.10.0", "1 déc.", ["💬 Suivi d es tâches : notes datées par l'un ou l'autr e"]],
  ["4.9.0", "30 nov.", ["🎨 Couleur p ar nom d'événement : un « Violon » en ora nge = tous les « Violon » en orange"]],
  [ "4.8.0", "30 nov.", ["📅 Calendrier façon Google Agenda : les événements écrits dans  les cases"]],
  ["4.7.0", "30 nov.", ["👆 Balayer l'écran pour passer d'un onglet ou d 'une page à l'autre"]],
  ["4.6.1", "30 nov. ", ["👶 Planning : « Enfants seulement » pour déposer ou récupérer sans créer de c réneau"]],
  ["4.6.0", "29 nov.", ["🔔 Êt re prévenu de tout ce que l'autre ajoute (r� �glable dans Notifications)"]],
  ["4.5.0", " 29 nov.", ["📊 Récap de la semaine le dima nche soir"]],
];
const SEEN_KEY = "nousdeux-v u";
const verNum = (v) => String(v || "0").sp lit(".").map(Number).reduce((a, x) => a * 100 0 + (x || 0), 0);
function whatsNewSheet(sinc e = null) {
  const list = since ? CHANGELOG. filter(([v]) => verNum(v) > verNum(since)).sl ice(0, 6) : CHANGELOG.slice(0, 10);
  if (!li st.length) return;
  openSheet(`<h3>${since ?  "✨ Quoi de neuf ?" : "📜 Les dernières nouveautés"}</h3>
    <p class="hint">${sinc e ? `NousDeux vient de passer en version ${es c(APP_VERSION)}.` : `Version actuelle : ${esc (APP_VERSION)}`}</p>
    <div class="wn">${li st.map(([v, d, items]) => `<div class="wn-v"> <div class="wn-h"><b>Version ${esc(v)}</b><sm all>${esc(d)}</small></div><ul>${items.map((x ) => `<li>${esc(x)}</li>`).join("")}</ul></di v>`).join("")}</div>
    <button class="btn" type="button" id="wn-ok">${since ? "Super !" : "Fermer"}</button>`, (r) => { $("#wn-ok", r ).onclick = closeSheet; });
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