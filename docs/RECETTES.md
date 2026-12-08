# Recettes : les demandes courantes, pas à pas

Pour chaque recette : fais les étapes, `python3 scripts/build.py`, `python3 tests/smoke.py`, puis `python3 scripts/release.py …`.

## Changer un texte, une couleur, un espacement
1. Trouve le texte : `grep -rn "le texte exact" src/ style.css`.
2. Modifie dans `src/…` (jamais dans `app.js`). Pour le style, ajoute une règle **à la fin** de `style.css`.
3. Vérifie sur écran étroit (390 px) : rien de coupé, rien qui se chevauche.

## Ajouter un champ à quelque chose qui existe déjà (ex. un « lieu » sur les tâches)
1. **Base** : nouvelle migration `alter table public.tasks add column if not exists lieu text;` (voir `docs/BASE-DE-DONNEES.md` : tu dois demander à Ludovic d'appliquer et vérifier).
2. Formulaire : dans le fichier de la vue (`src/42-vue-taches.js`), ajoute le champ dans la fenêtre et lis-le à l'enregistrement (`api.insert` / `api.update`).
3. Affichage : montre-le dans la liste (avec `esc()`), à la ligne si c'est long.
4. Version démo : rien à faire, elle accepte tous les champs.

## Ajouter une nouvelle page + son icône sur l'accueil
1. `ROUTES` (`src/32-rendu.js`) : `maclef: { icon: "🧾", label: "Mon titre", view: viewMaPage }`.
2. Crée `src/xx-vue-mapage.js` avec `function viewMaPage() { return { html: …, mount(root) { … } }; }` (copie une vue simple, ex. `44-vue-plus.js`).
3. Icône d'accueil : `APP_LIST`, `ROUTE_ICON`, `APP_COLORS`, `APP_DEFAULT` (`src/49-ecran-applis.js`).
4. Si la page stocke des données : nouvelle table (recette suivante).

## Ajouter une nouvelle table
1. Migration SQL complète (policy `"foyer"` + `grant` + realtime) : modèle dans `docs/BASE-DE-DONNEES.md`.
2. Ajoute le nom dans `TABLES` (`src/00-debut.js`) et sa version démo dans `src/20-donnees.js` si elle a besoin de données de départ.
3. Utilise `S.ma_table`, `api.insert("ma_table", {...})`.
4. Applique la migration **avant** de publier l'appli (sinon « permission denied »).

## Ajouter un type de notification
Zone sensible → décris le plan à Ludovic d'abord. Il faut : un trigger SQL (`trg_…_added`), un type dans `nd_kind`, une préférence dans `notif_prefs` + `src/57-notifications.js`, une icône dans `icons/notif/`, et le cas dans `sw.js` (`byTag`).

## Corriger un bug signalé avec une capture d'écran
1. Reproduis-le en mode démo avec un test Playwright court (copie le style de `tests/smoke.py`).
2. Corrige à la source, pas avec un correctif par-dessus.
3. Ajoute au besoin une vérification à `tests/smoke.py` pour que le bug ne revienne pas.

## Demander une capture / voir le résultat
`python3 tests/smoke.py` ne fait pas de capture. Pour regarder : lance `python3 -m http.server 8000` dans un dossier copie sans clés dans `config.js` (mode démo), ouvre `http://localhost:8000/#planning` avec Playwright en 412×915.
