# NousDeux — consignes pour l'IA qui développe l'appli

> Lis ce fichier en entier avant de toucher au code. Il est court exprès.
> Les détails sont dans `docs/` : ouvre un fichier **seulement** quand la tâche en a besoin.

## 1. Le projet en 5 lignes
- NousDeux = appli (PWA) pour organiser la vie de **Ludovic** et de sa femme **Cécile** : agenda, tâches, courses, planning (qui travaille / qui garde Côme), enfants, santé, messages, notifications.
- Ludovic est sur **Pixel 8 Pro (Android, Chrome)**, Cécile sur **iPhone (Safari)**. Ça doit marcher sur les deux, **écran de téléphone d'abord**.
- Front : JavaScript simple, **sans framework**, hébergé sur GitHub Pages (`https://ludo2910.github.io/nousdeux/`, dépôt `Ludo2910/nousdeux`).
- Données : **Supabase** (projet `kgqjgspxuhsoxrfzylqu`). Mode **démo** (données locales) quand `config.js` n'a pas de clés.
- **Réponds toujours en français.** Tous les textes de l'appli sont en français.

## 2. Règle d'or
**Une seule petite tâche à la fois.** Modifie le minimum de fichiers. Après chaque changement : `python3 scripts/build.py` puis `python3 tests/smoke.py`. Ne publie jamais si le test échoue.

## 3. Où est le code
`app.js` est **généré** : **ne le modifie jamais à la main**. Le vrai code est dans `src/` (32 petits fichiers numérotés, assemblés dans l'ordre par `scripts/build.py`).
Tout vit dans une seule fonction : **un nom de fonction ou de constante doit être unique dans tous les fichiers** (cherche avec `grep -rn "nomChoisi" src/` avant d'en créer un).

| Fichier | Contenu |
|---|---|
| `00-debut` | constantes, tables |
| `10-utilitaires` | `esc`, `uid`, `pad`, `ymd`, dates, `store` (localStorage) |
| `20-donnees` | accès aux données : `api` Supabase **et** version démo |
| `30-etat` · `31-feuilles` · `32-rendu` | état `S`, toasts + fenêtres (`openSheet`), `ROUTES` + `render()` |
| `33-balayage` | balayage du doigt entre pages |
| `40`→`43` | vues Accueil (Ma journée), Agenda, Tâches, Courses |
| `44`→`48` | Plus/Messages/Moments/Maison/Coffre, Enfants, Santé, Récap de la semaine, Recettes |
| `49-ecran-applis` | l'accueil façon téléphone (icônes, dossiers, widgets) |
| `50-ajout-une-phrase` | fenêtre « Ajouter » en une phrase |
| `51`→`53` | hors-ligne, modèles/sauvegarde, outils (recherche, comptes à rebours…) |
| `54-planning` · `55-planning-nuits` | planning de la semaine, créneaux, nuits |
| `56`→`60` | tuto Google Agenda, notifications, thème, réglages, connexion |
| `61-demarrage` · `62-quoi-de-neuf` · `63-ma-journee` · `64-mise-a-jour` | démarrage, journal des nouveautés, fenêtre « Ma journée », mise à jour auto |
| `style.css` | tout le style (couches ajoutées par version, **les dernières règles gagnent**) |
| `sw.js` | service worker (cache + notifications) |
| `supabase/` | `schema.sql`, `migrations/`, fonction `functions/nousdeux-agenda` |

## 4. Publier une version (toujours comme ça)
```
python3 scripts/release.py 4.20.0 --note "Ce qui change, en une phrase simple"
```
Le script change le numéro aux 3 endroits, ajoute la ligne « Quoi de neuf ? », reconstruit `app.js`, lance les tests, fait le commit et le push. **Ne fais jamais ces étapes à la main.** Numéro = plus grand que l'actuel (voir `version.json`) : correction → `4.19.1`, nouveauté → `4.20.0`.

## 5. Base de données : zone à risque (lis `docs/BASE-DE-DONNEES.md`)
- Ce sont de **vraies données** (agenda, santé de Côme…). Une migration SQL mal faite est difficile à défaire.
- Pour chaque nouvelle table : policy `"foyer"` + **`grant … to authenticated`** + realtime. Oublier le `grant` casse l'appli (« permission denied »).
- Ne supprime jamais de table, colonne ou donnée. Ne touche pas aux fonctions `nd_*` ni aux triggers sans demander à Ludovic.
- **Ne demande, n'écris et n'affiche jamais** un mot de passe, un jeton ou une clé secrète. La clé dans `config.js` est la clé publique : elle est faite pour être visible.

## 6. Qualité attendue (Ludovic y tient)
- **Aucun texte coupé** (« … »), aucune phrase cassée au milieu : on passe à la ligne. Le test `smoke.py` le vérifie.
- Rien qui se **chevauche**, tout **aligné** et **espacé**. Vérifie sur écran 390–412 px de large.
- Les fenêtres (`openSheet`) doivent défiler et se fermer en les tirant vers le bas, **aussi sur iPhone**.
- Pas de rayures/hachures dans l'interface : des couleurs pleines.
- Ne rajoute pas de fonctionnalité « en plus » : fais ce qui est demandé, simplement.

## 7. Quand tu ne sais pas
Dis-le et pose **une** question à Ludovic plutôt que d'inventer. Pour tout changement de base de données, de notifications ou de droits : explique d'abord ce que tu veux faire et attends son accord.

## 8. Pour aller plus loin
`docs/ARCHITECTURE.md` · `docs/RECETTES.md` (comment faire les demandes courantes pas à pas) · `docs/BASE-DE-DONNEES.md` · `docs/PIEGES.md` (erreurs déjà faites, à ne pas refaire).

## Travailler sans dossier local (GitHub seul)

Un robot GitHub (`.github/workflows/construire-app.yml`) fabrique `app.js` et lance `tests/smoke.py` à chaque envoi qui touche `src/`. Si tu n'as pas de dossier sur le PC : modifie seulement `src/` (et `style.css`), puis change la version aux 3 endroits et ajoute l'entrée du CHANGELOG. Ne touche pas à `app.js`. Regarde ensuite l'onglet Actions du dépôt : s'il est vert, `app.js` est mis à jour tout seul ; s'il est rouge, rien n'est publié, corrige `src/`.

**Pièges vus en pratique (IA locale) :** ne réécris jamais un fichier de `src/` en entier à la main : change seulement les lignes voulues. N'ajoute aucune fonction « pour réparer » (comme `whatsNew`) sans avoir lu le fichier : les fonctions existent déjà. Si le robot échoue, ne tente pas plusieurs corrections à la suite : relis le dernier fichier modifié et compare avec la version d'avant (`git diff` ou l'historique GitHub).
