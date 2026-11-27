# 💞 NousDeux : guide d'installation

Ce guide prend environ **20 minutes**, une seule fois. Tout est **gratuit**.

Le principe en image :
- **Supabase**, c'est le frigo commun : vous y rangez tous les deux vos données.
- **GitHub Pages**, c'est la porte d'entrée : l'adresse web de l'appli.
- **ntfy**, c'est la sonnette qui prévient l'autre quand quelque chose change.

---

## ⚡ Mises à jour automatiques (GitHub Actions)

Le dépôt contient un « robot » (`.github/workflows/deploy-supabase.yml`). À chaque envoi sur GitHub qui touche le dossier `supabase/`, il :
1. applique à la base les nouveaux fichiers de `supabase/migrations/` (une seule fois chacun) ;
2. redéploie la fonction `nousdeux-agenda`, avec « Verify JWT » désactivé ;
3. règle la connexion : adresse de l'appli et pas d'e-mail de confirmation.

Il a besoin de **2 secrets**, à mettre une seule fois dans GitHub → **Settings → Secrets and variables → Actions → New repository secret** :
- `SUPABASE_ACCESS_TOKEN` : à créer sur supabase.com → ton avatar → **Account preferences → Access Tokens → Generate new token** ;
- `SUPABASE_DB_PASSWORD` : le mot de passe de la base choisi à la création du projet (perdu ? Supabase → **Project Settings → Database → Reset database password**).

Pour voir le robot travailler : onglet **Actions** du dépôt (✅ vert = c'est fait).

---

> 🆕 **Première installation ?** Suis seulement les étapes 1 à 8. Les sections « Mise à jour vers la version… » plus bas ne servent qu'à ceux qui avaient déjà une ancienne version : `schema.sql` contient déjà tout.

---

## Étape 1 : créer la base de données (Supabase)

1. Va sur **supabase.com** et crée un compte gratuit (tu peux te connecter avec GitHub).
2. Clique sur **New project** :
   - Nom : `nousdeux`
   - Mot de passe de la base : clique sur « Generate » et garde-le de côté.
   - Région : **Europe (Paris ou Frankfurt)**.
3. Attends 1 à 2 minutes que le projet soit prêt.
4. Dans le menu de gauche, ouvre **SQL Editor**, puis **New query**.
5. Ouvre le fichier `supabase/schema.sql` du dossier, **copie tout**, colle-le et clique sur **Run**.
   ✅ Tu dois voir « Success ». Le script crée les tables, la sécurité, les notifications et les rappels automatiques.

## Étape 2 : récupérer les 2 clés de connexion

1. En haut de la page du projet, clique sur le bouton **Connect**.
2. Note l'**URL du projet** (de la forme `https://xxxxx.supabase.co`).
3. Va dans **Settings → API Keys** et copie la **Publishable key** (elle commence par `sb_publishable_`).
   Cette clé peut être publique : la sécurité est assurée par les règles de la base, qui empêchent quiconque d'autre que vous deux de lire vos données.
4. Ouvre le fichier `config.js` et colle les deux valeurs entre les guillemets :

```js
supabaseUrl: "https://xxxxx.supabase.co",
supabaseKey: "sb_publishable_xxxxxxxx",
```

## Étape 3 : simplifier la connexion (recommandé)

Par défaut, Supabase envoie un e-mail de confirmation à chaque inscription. Pour un usage à deux, c'est plus simple de le désactiver :

**Authentication → Sign In / Providers → Email → décoche « Confirm email » → Save**

(Si tu préfères le garder, ça marche aussi : il suffira de cliquer sur le lien reçu par e-mail.)

## Étape 4 : mettre l'appli en ligne (GitHub Pages)

1. Crée un compte gratuit sur **github.com**.
2. Clique sur **+ → New repository** :
   - Nom : `nousdeux`
   - Visibilité : **Public** (obligatoire pour que GitHub Pages soit gratuit)
   - Clique sur **Create repository**.
3. Sur la page du dépôt, clique sur **uploading an existing file**.
   Glisse-dépose **tout le contenu** du dossier `nousdeux` (les fichiers et les dossiers `icons` et `supabase`), puis clique sur **Commit changes**.
4. Va dans **Settings → Pages** :
   - Source : **Deploy from a branch**
   - Branch : **main**, dossier **/ (root)** → **Save**
5. Attends 1 à 2 minutes. Ton appli est en ligne à l'adresse :
   👉 `https://TON-PSEUDO.github.io/nousdeux/`
6. Retourne dans Supabase : **Authentication → URL Configuration → Site URL**, colle cette adresse et clique sur **Save**.

## Étape 5 : installer l'appli sur vos téléphones

**📱 Toi (Android, Chrome)**
Ouvre l'adresse, puis menu **⋮ → « Installer l'application »** (ou « Ajouter à l'écran d'accueil »).

**🍏 Ta femme (iPhone, Safari obligatoire)**
Ouvre l'adresse dans **Safari**, puis bouton **Partager ⬆︎ → « Sur l'écran d'accueil »**.

## Étape 6 : créer votre foyer

1. **Toi** : ouvre l'appli → **Créer un compte** → « Je crée le foyer ». Un **code à 6 caractères** s'affiche dans les Réglages.
2. **Ta femme** : **Créer un compte** (avec son propre e-mail) → « J'ai un code » → elle tape le code.
3. C'est fait : vous voyez maintenant la même chose, en temps réel. 🎉

## Étape 7 : activer les notifications (ntfy)

Chacun de son côté :
1. Installe l'appli **ntfy** (Play Store pour toi, App Store pour elle).
2. Dans NousDeux : **Réglages → Notifications** → **Copier** ton canal personnel.
3. Dans ntfy : bouton **+** → colle le nom du canal → laisse le serveur **ntfy.sh** → **Subscribe**.
4. Dans NousDeux, appuie sur **Tester**. Tu dois recevoir « 🎉 Les notifications fonctionnent ! »

🔐 Garde ton nom de canal secret : sur ntfy.sh, **le nom du canal sert de mot de passe**. Celui de l'appli est long et aléatoire, donc impossible à deviner.

### Quand recevez-vous une notification ?

| Situation | Qui est prévenu |
|---|---|
| L'un ajoute une course | l'autre |
| L'un ajoute un événement | l'autre |
| L'un crée une tâche pour l'autre ou pour vous deux | l'autre |
| L'un termine une tâche | l'autre |
| Bouton 👋 « petit rappel » sur une tâche | la personne concernée |
| Rappel d'un événement (15 min avant, 1 h avant, la veille…) | la personne concernée, ou vous deux |
| Tâche avec une heure précise qui arrive à échéance | la personne concernée |
| Résumé du matin (7h30) : agenda du jour, tâches, nombre de courses | chacun (désactivable) |

## Étape 8 : connecter Google Agenda et le Calendrier Apple

Cette étape est à faire **une seule fois**, depuis un ordinateur. Elle installe le « connecteur d'agendas » : un petit programme qui tourne chez Supabase et qui fait le lien entre NousDeux et Google ou Apple.

1. **SQL Editor** → colle à nouveau tout le fichier `supabase/schema.sql` (version 1.1) → **Run**. Rien n'est effacé, le script ajoute juste les nouvelles tables.
2. Menu de gauche : **Edge Functions** → **Deploy a new function** → **Via Editor**.
3. Nom de la fonction, **exactement** : `nousdeux-agenda`
4. Efface le code d'exemple et colle **tout** le fichier `supabase/functions/nousdeux-agenda/index.ts` → **Deploy**.
5. Dans la fonction, onglet **Details** : **désactive « Verify JWT »** → **Save**.
   Sans ça, Google et Apple sont refusés à la porte. Si tu redéploies la fonction un jour, vérifie que l'interrupteur est resté désactivé.
6. Renvoie aussi sur GitHub les fichiers modifiés de l'appli : `app.js`, `style.css` et `sw.js`.

Ensuite, **chacun sur son téléphone** : NousDeux → **Réglages** → **Connecter mes agendas**. Le tuto dans l'appli explique tout, avec un écran pour Android et un pour iPhone :
- **① NousDeux vers ton agenda** : un bouton « S'abonner » en 1 clic.
- **② Ton agenda vers NousDeux** : tu colles le lien de ton agenda Google ou iCloud. Les rendez-vous perso apparaissent en pointillés 🔒 dans NousDeux. Une option permet de n'afficher que « Occupé » à l'autre.

## Mise à jour vers la version 1.2

1. **SQL Editor** → colle à nouveau tout le fichier `supabase/schema.sql` → **Run**. Tes données sont conservées.
2. Sur GitHub, renvoie les fichiers `app.js`, `style.css`, `sw.js` et `manifest.webmanifest`.
3. Sur les téléphones, ferme complètement l'appli puis rouvre-la (deux fois si besoin).
   Sur Android, pour profiter des raccourcis par appui long, désinstalle puis réinstalle l'appli depuis Chrome.

Les nouveautés se trouvent dans l'onglet **☰ Plus** :
- **💌 Petits mots** : le tableau du frigo. L'autre reçoit une notification à chaque mot.
- **💞 Moments à deux** : vos envies (restos, sorties, week-ends) avec un bouton « au hasard », les idées cadeaux **secrètes**, et les dates importantes avec un rappel quelques jours avant. L'option 🤫 « pour moi seul » garde la surprise.
- **🏠 Rappels maison** : 12 rappels d'entretien prêts à l'emploi (VMC, chaudière, détecteurs de fumée…), qui reviennent tout seuls tous les N mois.
- **🗂️ Coffre à infos** : wifi, contacts, contrats, papiers, garanties, avec une alerte avant chaque date d'expiration.
- **📲 Raccourcis** : le tuto pour mettre Courses, Petit mot ou Tâches directement sur l'écran d'accueil.

Les alertes du coffre et des dates importantes partent chaque matin vers 8h (9h en été).

## Mise à jour vers la version 1.3

1. **SQL Editor** → colle à nouveau tout le fichier `supabase/schema.sql` → **Run**.
2. Sur GitHub, renvoie `app.js`, `style.css` et `sw.js`.
3. Ferme complètement l'appli sur les téléphones, puis rouvre-la.

Les nouveautés :
- **📋 Listes modèles** (onglet Plus) : valise, « avant de partir en vacances », plage, pique-nique, repas de fête… On coche, puis « Tout décocher » remet la liste à zéro pour la fois suivante.
- **📴 Vrai mode hors ligne** : sans réseau, tu peux tout faire (cocher, ajouter, modifier). Les changements attendent dans le téléphone et partent tout seuls au retour du réseau. Une bulle en bas de l'écran indique combien de modifications sont en attente.
  ⚠️ Il faut avoir ouvert l'appli **une fois avec du réseau** pour qu'elle garde une copie des données.
- **💾 Sauvegarde** (onglet Plus) : une sauvegarde complète en un fichier, des exports de l'agenda (.ics) et en tableur (.csv), et la restauration d'une sauvegarde. Un **!** sur l'onglet Plus rappelle de sauvegarder tous les 30 jours.

## Mise à jour vers la version 1.4

Renvoie sur GitHub `index.html`, `app.js`, `style.css` et `sw.js`, puis ferme et rouvre l'appli. Il n'y a rien à faire dans Supabase.

Nouveauté : **Plus → Réglages → 🎨 Apparence**, avec trois choix :
- **Automatique** : suit le réglage du téléphone ;
- **Clair** ;
- **Sombre**.

Le choix est propre à chaque téléphone.

## Mise à jour vers la version 1.5 : notifications de l'appli

NousDeux peut maintenant envoyer **ses propres notifications**, sans passer par ntfy. Elles s'affichent avec son icône et ouvrent directement la bonne page quand on les touche.

**Une seule fois, sur ordinateur :**
1. **SQL Editor** → colle à nouveau `supabase/schema.sql` → **Run**.
2. **Edge Functions** → `nousdeux-agenda` → onglet **Code** → remplace tout par le nouveau fichier `supabase/functions/nousdeux-agenda/index.ts` → **Deploy**.
   Si tu n'avais pas encore créé cette fonction, suis l'étape 8 du guide.
3. Vérifie que **« Verify JWT »** est toujours **désactivé** dans l'onglet **Details**.
4. Sur GitHub, renvoie `app.js`, `sw.js` et le nouveau fichier `icons/badge-96.png`.

**Ensuite, chacun sur son téléphone :**
- Ouvre NousDeux depuis l'icône de l'écran d'accueil. Sur iPhone, c'est obligatoire : les notifications ne marchent pas depuis Safari.
- Sur l'accueil, touche **« Activer »**, ou va dans **Plus → Réglages → 📱 Notifications de NousDeux**.
- Réponds **« Autoriser »**. Une notification de test arrive.
- Facultatif : coupe ntfy dans les réglages pour ne pas tout recevoir en double.

Les clés de sécurité des notifications (clés « VAPID ») sont créées automatiquement : tu n'as rien à configurer.

## Mise à jour vers la version 1.6 : je choisis mes notifications

1. **SQL Editor** → colle à nouveau `supabase/schema.sql` → **Run**.
2. **Edge Functions** → `nousdeux-agenda` → **Code** → colle le nouveau `index.ts` → **Deploy**. Vérifie que « Verify JWT » est toujours désactivé.
3. Sur GitHub, renvoie `app.js`, `style.css` et `sw.js`.

La nouvelle section se trouve dans **Plus → 🔔 Notifications**. Chacun y choisit ce qu'il veut recevoir :
- **Quand l'autre…** ajoute une course, ajoute un événement, me confie une tâche, termine une tâche, m'écrit un petit mot, ajoute une envie, m'envoie un petit rappel.
- **Mes rappels** : rappels à l'heure, dates importantes, échéances du coffre, résumé du matin.
- **🌙 Nuit silencieuse (22h – 7h)** : les notifications arrivent sans son.

On n'est jamais prévenu de ce qu'on fait soi-même. Les choix sont enregistrés sur le compte : ils valent pour les notifications de l'appli comme pour ntfy.

## Mise à jour vers la version 1.7 : le logo

Sur GitHub, renvoie **tout le dossier `icons/`** (les icônes ont toutes changé), ainsi que `index.html`, `manifest.webmanifest`, `app.js`, `style.css` et `sw.js`.

Pour que la nouvelle icône apparaisse sur l'écran d'accueil :
- **Android** : Chrome met à jour l'icône tout seul, en général sous 24 h. Pour l'avoir tout de suite, désinstalle puis réinstalle l'appli depuis Chrome.
- **iPhone** : supprime l'icône de l'écran d'accueil, puis rajoute-la depuis Safari (Partager → Sur l'écran d'accueil). Il faudra se reconnecter une fois et réactiver les notifications.

Les fichiers sources du logo sont dans le dossier `logo/` : versions SVG, logo avec le texte (clair et sombre), aperçu sur téléphone.

## Mise à jour vers la version 1.8 : un accueil à ta façon

Sur GitHub, renvoie `app.js`, `style.css` et `sw.js`. Il n'y a rien à faire dans Supabase.

Sur l'accueil, touche **✏️** (en haut à droite) pour :
- **afficher ou masquer** chaque bloc : petit mot, à ne pas oublier, boutons d'ajout, agenda du jour, mes tâches, compteurs, cette semaine ;
- **ajouter de nouveaux blocs** : aperçu des courses (à cocher directement), prochains rappels maison, idée du moment, listes en cours ;
- **changer l'ordre** avec les flèches ↑ ↓ ;
- **revenir à l'accueil d'origine** en un clic.

Comme le thème, ce réglage est propre à chaque téléphone.

## Mise à jour vers la version 1.9

1. **SQL Editor** → colle à nouveau `supabase/schema.sql` → **Run**.
2. Sur GitHub, renvoie `app.js`, `style.css` et `sw.js`.

Les nouveautés :
- **✨ Ajout en langage courant** (sur l'accueil) : écris ou dicte au micro 🎤 *« dentiste mardi 14h pour elle »*, *« acheter lait, pain et 6 œufs »*, *« sortir les poubelles chaque mardi »*. L'appli devine s'il s'agit d'un événement, d'une tâche ou d'une course, avec la date, l'heure et la personne. Tu vérifies l'aperçu, puis tu touches « Ajouter ».
- **🚗 Messages rapides** : « Je rentre » (« j'arrive vers 18h20 », l'heure est calculée toute seule), plus tes propres messages tout faits, modifiables.
- **🔎 Recherche globale** (loupe en haut de l'accueil) : agenda, tâches, courses, coffre, envies, dates, listes, petits mots.
- **📰 Fil d'activité** : qui a fait quoi, sur 60 jours. Les dernières actions de l'autre apparaissent aussi sur l'accueil.
- **⏳ Comptes à rebours** : coche « Compte à rebours sur l'accueil » dans un événement, et tu verras par exemple « 🏖️ J-12 Vacances ».

Tous ces blocs se règlent avec le bouton ✏️ de l'accueil. Les messages rapides ont aussi leur interrupteur dans **Plus → Notifications**.

## Mise à jour vers la version 2.0 : le planning de la semaine

1. **SQL Editor** → colle à nouveau `supabase/schema.sql` → **Run**.
2. Sur GitHub, renvoie `app.js`, `style.css` et `sw.js`.
3. Facultatif : redéploie la fonction `nousdeux-agenda` (nouveau code). Toucher une notification « Planning » ouvrira alors directement le planning.

On le trouve dans **Agenda → 🕒 Planning** :
- **Vue Jour** : une colonne pour toi, une pour l'autre, découpées en créneaux de 15 minutes. Touche ta colonne à l'heure voulue pour ajouter un créneau : travail, télétravail, trajet, sport, activité, sortie, rendez-vous, courses, « à la maison (occupé) »…
- Chaque créneau peut être **un jour précis** ou **répété chaque semaine** (lun → ven, week-end, jours au choix). Pour une exception (« ce mardi pas de foot »), ouvre le créneau et choisis **« Retirer seulement ce jour »**.
- **En haut, le résumé du jour** : « part à 7h30 · rentre à 17h30 » pour chacun, et **💞 Ensemble à la maison** (les créneaux où vous êtes tous les deux là).
- **Vue Semaine** : les heures de départ et de retour de chacun, jour par jour.
- Sur l'accueil, le bloc **📍 Qui est où ?** montre où est chacun en ce moment et à quelle heure il rentre.

Chacun modifie **son** planning, et voit celui de l'autre. Une notification prévient quand l'autre ajoute un créneau : elle se coupe dans **Plus → Notifications**.

## Mise à jour vers la version 2.1 : des notifications claires

1. **SQL Editor** → colle à nouveau `supabase/schema.sql` → **Run**.
2. **Edge Functions** → `nousdeux-agenda` → colle le nouveau code de `index.ts` → **Deploy**.
3. Sur GitHub, renvoie `app.js`, `style.css`, `sw.js`, `version.json` **et le dossier `icons/notif/`**.
4. C'est tout : les deux téléphones se mettent à jour tout seuls.

Ce qui change, sans rien en trop :
- **Des textes courts, toujours sur le même modèle** : en titre la chose (« 📅 Dîner chez les parents »), en dessous qui et quand (« Dim. 6 déc. à 19h30 · ajouté par Marie »).
- **Une petite icône colorée par type** sur Android (sur iPhone, Apple affiche toujours l'icône de l'appli).
- **Les courses sont regroupées** : « 🛒 3 articles ajoutés — Lait, Pain, Œufs » au lieu de trois notifications.
- **Appli ouverte** : une simple bannière en haut de l'écran plutôt qu'une notification.
- **En ouvrant l'appli**, les notifications déjà vues disparaissent et la pastille s'efface.
- **ntfy** affiche la même icône et ouvre directement la bonne page.
- **Plus → Notifications → Aperçu** : vois chaque notification avant de la recevoir.

---

## 🔄 Comment se passent les mises à jour

Vous utilisez tous les deux **la même appli** (la même adresse GitHub) et **la même base** (le même projet Supabase). Une mise à jour faite une fois vaut donc pour vous deux :

1. **Toi seul**, depuis ton ordinateur : tu renvoies les fichiers sur GitHub et, si on te le demande, tu recolles `schema.sql` (et le code de la fonction) dans Supabase.
2. **Les deux téléphones** voient qu'une nouvelle version existe (grâce au fichier `version.json`) : à l'ouverture de l'appli, au retour dedans, et toutes les 30 minutes.
3. L'appli se recharge **toute seule**, avec le message « ✨ NousDeux se met à jour… », jamais pendant qu'on écrit.

👉 Ta conjointe n'a **rien à faire**. Il faut juste que son téléphone ait du réseau quand elle ouvre l'appli.

Seules exceptions, à faire une seule fois par téléphone : installer l'appli, activer les notifications, connecter son agenda.

---

## ❓ Questions fréquentes

**L'appli a affiché « Mode démo » ?**
Les clés de `config.js` sont vides ou incorrectes. Vérifie l'étape 2, puis renvoie le fichier sur GitHub (ouvre `config.js` sur GitHub → icône ✏️ → colle → Commit).

**Le projet Supabase s'est mis « en pause » ?**
Les projets gratuits se mettent en pause après 7 jours sans utilisation. Avec un usage quotidien, ça n'arrive pas. Si ça arrive (en vacances par exemple), Supabase t'envoie un e-mail : il suffit de cliquer sur **Restore** dans le tableau de bord, et rien n'est perdu.

**Le résumé du matin arrive à 8h30 au lieu de 7h30 ?**
C'est normal en heure d'été : le planificateur fonctionne en heure UTC. Pour changer l'heure : SQL Editor →
`select cron.schedule('nousdeux-matin', '30 5 * * *', $$select public.nd_morning_digest()$$);`
(5h30 UTC = 7h30 en été.)

**Je modifie l'appli et rien ne change sur le téléphone ?**
Vérifie que tu as bien renvoyé `version.json` sur GitHub : c'est lui qui prévient les téléphones. GitHub peut mettre 1 à 2 minutes à publier. En dernier recours, ferme complètement l'appli et rouvre-la.

**Pas de réseau au supermarché ?**
Depuis la version 1.3, aucun problème : coche et ajoute normalement, tout sera envoyé dès que le réseau revient.

---

## 🗺️ La suite prévue

- ✅ **Version 1.1** : connexion avec Google Agenda et le Calendrier Apple.
- ✅ **Version 1.2** : petits mots, moments à deux, rappels maison, coffre à infos, raccourcis.
- ✅ **Version 1.3** : listes modèles, mode hors ligne, sauvegarde et export.
- ✅ **Version 1.4** : thème clair, sombre ou automatique.
- ✅ **Version 1.5** : notifications de l'appli elle-même (ntfy devient facultatif).
- ✅ **Version 1.6** : section Notifications, chacun choisit ce qu'il reçoit.
- ✅ **Version 1.7** : logo et icônes.
- ✅ **Version 1.8** : accueil personnalisable.
- ✅ **Version 1.9** : ajout en langage courant, messages rapides, recherche, fil d'activité, comptes à rebours.
- ✅ **Version 2.0** : planning de la semaine (présence, départs et retours, créneaux de 15 min).
- ✅ **Version 2.1** : notifications claires (textes courts, icône par type, courses regroupées, aperçu).
- **Prochaines idées** : module Projets (maison, voyages…), menus de la semaine, budget commun.
- **Version 3** : menus de la semaine, budget commun, coffre à infos, widgets.
