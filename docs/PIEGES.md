# Erreurs déjà faites — à ne pas refaire

1. **Nouvelle table sans `grant`** → l'appli affiche « permission denied for table … ». Toujours : policy + grant + realtime (voir `docs/BASE-DE-DONNEES.md`).
2. **Deux fonctions de même nom** dans des fichiers différents : tout est dans une seule fonction, la dernière écrase l'autre sans erreur (`parseQuick` avait écrasé une fonction existante). Cherche avec `grep -rn "function monNom\|const monNom" src/` avant de créer.
3. **« Je ne vois pas la modification »** : le téléphone garde l'ancienne version en cache. Il faut changer le numéro de version (script `release.py`), puis fermer complètement l'appli et la rouvrir deux fois.
4. **Numéro de version codé en dur** (« version 3.0 » restait affiché) : toujours utiliser `APP_VERSION`.
5. **iPhone : les fenêtres ne défilaient pas / ne se fermaient pas en les tirant.** Ne contourne pas `openSheet`, `lockScroll`, `fitViewport`, `bindSheetDrag`. Teste au format 390×844.
6. **Planning : textes qui se chevauchent.** Les blocs sont placés par « voies » (colonnes côte à côte). Un nom long fait grandir le bloc (`.long`) ; un créneau court à côté d'un badge enfant cache son texte secondaire (`.haskid`). Ne remets pas de texte sur une seule ligne coupée par « … ».
7. **Rayures/hachures** sur les activités : Ludovic n'aime pas. Couleur pleine.
8. **Glisser-déposer des icônes** : les événements du doigt (`pointer`) se perdent hors du cadre → écouter au niveau du `document`.
9. **SQL** : `every_weeks` = `smallint` (pas `int`) ; la table `households` a `id`, pas `household_id` ; les migrations doivent être rejouables sans erreur.
10. **Tests qui notifient Cécile** : ne crée jamais de vraies lignes en base pour tester. Utilise le mode démo.
11. **Phrases cassées** : « Travail jusqu'à 17h30 · rentre à 17h30 » se coupait au milieu avec une ligne commençant par « · ». On écrit une information par ligne (statut en gras, détails en gris dessous).
12. **Surcharge d'interface** : Ludovic veut du simple et lisible, pas de fonctionnalité en plus. Plus de texte → d'abord se demander si on peut le raccourcir.
13. **Secrets** : jamais de mot de passe, jeton ou clé secrète dans un fichier du dépôt, un message ou une capture. La clé de `config.js` est publique (c'est normal).
14. **Dépôt GitHub public** : tout ce qui est dans le dépôt est visible. Pas de données personnelles (adresses, numéros, photos) dans le code, les docs ou les tests.
