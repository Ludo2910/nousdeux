# Architecture du front (ce qu'il faut savoir pour modifier l'appli)

## Principe
Une page web unique (`index.html`) qui charge `config.js`, puis `app.js` (généré depuis `src/`), puis `style.css`. Tout `app.js` est **une seule fonction auto-appelée** : les fonctions et constantes de tous les fichiers de `src/` se voient entre elles, mais **leurs noms doivent être uniques**. L'ordre des fichiers (numéros) compte pour les `const` : une `const` doit être définie avant d'être *exécutée* (les `function` peuvent venir après).

## Données : un seul passage obligé, `api`
`api` (défini dans `src/20-donnees.js`) existe en **deux versions** qui ont les mêmes méthodes :
- **démo** (pas de clés dans `config.js`) : données locales dans le navigateur, avec des notifications simulées ;
- **réelle** : Supabase.

Méthodes à connaître : `api.list(table)`, `api.insert(table, ligne)` (renvoie la ligne créée), `api.update(table, id, changements)`, `api.remove(table, [ids])`, `api.upsert`, `api.rpc(fonction, args)`, `api.uploadPhoto`, `api.profile()`, `api.members()`.
**Toute nouvelle fonctionnalité qui stocke quelque chose passe par là**, et la version démo doit aussi marcher (c'est ce que les tests utilisent).

## État : `S`
`S` (src/30-etat.js) contient tout ce que l'appli affiche : `S.me`, `S.partner`, `S.members`, et **une liste par table** : `S.events`, `S.tasks`, `S.shopping_items`, `S.schedule_blocks`, `S.night_duty`… (la liste des tables est `TABLES` dans `00-debut.js`). `loadAll()` les charge ; quand l'autre personne modifie une donnée, `scheduleReload(table)` les recharge en direct et `render()` redessine.
Pour déboguer dans la console du navigateur : `NousDeux.S`, `NousDeux.api`.

## Pages et rendu
- Chaque page est dans `ROUTES` (`src/32-rendu.js`) : `{ icon, label, view, hidden?, parent? }`. L'adresse `#agenda` ouvre la page `agenda`.
- Une `view` est une fonction qui renvoie `{ html, mount(root) }` : `html` = le texte HTML de la page, `mount` = branche les boutons après affichage.
- `render()` redessine la page courante. Après avoir modifié `S` ou appelé `api`, on appelle `render()`.
- Toujours passer le texte venant des données dans `esc(...)` (protection contre l'injection HTML). Helpers : `uid()`, `pad(n)`, `ymd(date)`, `startOfDay(d)`, `sameDay(a,b)`, `hm(date)`, `minLabel(minutes)`.
- **Les heures du planning sont des minutes depuis minuit** (`start_min`, `end_min`, `time_min`) : 8h30 = 510.

## Fenêtres (« sheets »)
`openSheet(html, onMount)` ouvre une fenêtre qui monte du bas ; `closeSheet()` la ferme. Elles défilent, se ferment en les tirant vers le bas (`bindSheetDrag`) et bloquent le défilement du fond (`lockScroll`, `fitViewport`) — ne contourne pas ça, c'est ce qui les fait marcher sur iPhone. Les messages courts : `toast("texte")`.

## L'écran d'accueil (façon téléphone)
`src/49-ecran-applis.js` : widgets en haut, grille d'icônes, dock en bas (5 icônes), dossiers. La liste des icônes : `APP_LIST` (nom), `ROUTE_ICON` (dessin), `APP_COLORS` (couleur), `APP_DEFAULT` (ordre par défaut). Un clic passe par `openApp(clé)` : une clé peut ouvrir une page (`location.hash`) ou une action (« Ajouter », « Je rentre », « Résumé »).
La disposition (fond, icônes, dock, dossiers) est **propre à chaque téléphone** : stockée dans `localStorage` (clés `nousdeux-dock`, `-dossiers`, `-icones`, `-fond`). Pas dans la base.

## Planning, activités, nuits (le cœur de la logique)
- `schedule_blocks` = créneaux de chacun (travail, trajet, à la maison…) avec jours de semaine, rythme (`every_weeks` + `anchor_date`), exceptions (`exception_of`, `cancelled`), `away` (= absent de la maison).
- `dayBlocks(personneId, date)` = créneaux du jour + **activités venues de Google Agenda** (`agendaBlocks`, reconnues par `isActivity(événement)` : même titre, même jour de semaine, au moins 3 fois sur ±63 jours, ou règle manuelle dans `event_colors.kind = 'activite'`). Ces activités ne comptent **pas** comme rendez-vous.
- `awayIntervals`, `daySummary`, `statusParts` : « part à… / rentre à… » (utilisés par l'accueil, « Ma journée », le récap).
- `night_duty` + `nightRule(date)` / `nightWho(date)` : qui se lève la nuit (priorité : un jour précis > chaque semaine > une nuit sur deux).
- Couleurs par nom : `event_colors` (clé = `evKey(titre)` : minuscules sans accents) ; `colorRule(titre)?.color`, `paletteHTML`, `bindPalette`.

## Notifications
- Côté appli : `src/57-notifications.js` (Web Push), `sw.js` (service worker : affiche la notification et ouvre la bonne page via le tag `pg_<page>`).
- Côté serveur : tout part de la base (voir `docs/BASE-DE-DONNEES.md`).
- Le choix de ce que chacun reçoit : `profiles.notif_prefs` (réglages → Notifications).

## Mise à jour de l'appli sur les téléphones
`sw.js` met l'appli en cache sous le nom `nousdeux-vX.Y.Z`. Changer de numéro = les téléphones récupèrent la nouvelle version (c'est pour ça que `release.py` change le numéro aux 3 endroits). Après une publication, il faut fermer complètement l'appli et la rouvrir une ou deux fois. La fenêtre « Quoi de neuf ? » se base sur `CHANGELOG` (`src/62-quoi-de-neuf.js`).

## Style
Un seul `style.css`, écrit par **couches** : chaque version ajoute ses règles à la fin ; en cas de conflit, la règle la plus basse gagne. Variables de thème : `--bg --card --text --muted --line --accent --danger --shadow` (thème clair/sombre automatique). Pour modifier un style existant, ajoute une règle plus bas plutôt que de réécrire l'ancienne.
