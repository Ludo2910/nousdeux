# Installer le passage de relais sur ton PC (une seule fois)

But : ton IA locale (LM Studio + Bionic) travaille sur NousDeux comme un développeur, avec un garde-fou (les tests) avant chaque publication.

## 1. Les outils à avoir sur le PC
- **Git** (git-scm.com) et **Node.js** (nodejs.org, version LTS)
- **Python 3** (python.org), puis dans un terminal : `pip install playwright` puis `playwright install chromium`

Vérifie : `git --version`, `node --version`, `python --version` répondent tous un numéro.

## 2. Récupérer le projet
```
git clone https://github.com/Ludo2910/nousdeux.git
cd nousdeux
python scripts/build.py
python tests/smoke.py
```
Le dernier doit afficher « Tout est bon : 19 pages × 2 formats de téléphone… ». Si oui, tout fonctionne.

## 3. Autoriser la publication (toi seul, une fois)
Pour que `git push` marche sans te demander à chaque fois : connecte-toi à GitHub depuis Git (Windows : une fenêtre de connexion s'ouvre au premier `git push`, ou installe GitHub CLI et tape `gh auth login`).
**Ne donne jamais ton mot de passe ou un jeton à l'IA** : la connexion est enregistrée dans Git, l'IA n'a pas besoin de la voir.

## 4. Base de données (important)
L'IA ne touche **pas** à Supabase directement. Choisis l'une de ces deux façons :
- **Recommandée — le robot GitHub** : dans GitHub → dépôt `nousdeux` → Settings → Secrets and variables → Actions, crée 2 secrets : `SUPABASE_ACCESS_TOKEN` (supabase.com → ton avatar → Account preferences → Access Tokens → Generate) et `SUPABASE_DB_PASSWORD` (le mot de passe de la base). Ensuite, chaque nouvelle migration SQL poussée s'applique toute seule. Ces valeurs, **tu les saisis toi-même sur le site**, tu ne les envoies à personne.
- **À la main** : quand l'IA te dit qu'il y a une migration, tu ouvres Supabase → SQL Editor, tu colles le fichier et tu cliques Run.

Dans les deux cas, le script `release.py` refuse de publier tant que tu n'as pas confirmé avec `--db-ok`.

## 5. Réglage de Bionic / LM Studio
1. Ouvre le dossier `nousdeux` comme **dossier de travail** de l'agent.
2. Donne-lui ce **prompt système court** (il lit le reste dans `AGENTS.md`) :

> Tu développes l'application NousDeux dans ce dossier. Lis d'abord AGENTS.md et suis-le à la lettre. Réponds en français. Une seule petite tâche à la fois. Ne modifie jamais app.js (généré) : modifie src/ puis lance `python scripts/build.py` et `python tests/smoke.py`. Pour publier, utilise uniquement `python scripts/release.py X.Y.Z --note "…"`. N'écris et ne demande jamais de mot de passe ou de jeton. Pour tout ce qui touche à la base de données ou aux notifications, explique ton plan à Ludovic et attends son accord.

3. Dans les outils de l'agent, autorise : lire/écrire des fichiers du dossier, lancer des commandes (`python`, `node`, `git`, `grep`). Rien d'autre n'est nécessaire.
4. Contexte : si LM Studio le permet, mets la **longueur de contexte** au maximum que ta carte graphique supporte (au moins 32 000). Chaque fichier de `src/` fait moins de 550 lignes exprès.

## 6. Premiers essais conseillés (du plus facile au plus dur)
1. « Change la couleur du bouton + en vert » (style seulement).
2. « Ajoute le mot ‹ bonjour › dans le titre de la page Courses » (un texte).
3. « Dans les tâches, ajoute un champ ‹ lieu › » (touche la base → il doit te demander ton accord).

À chaque fois : regarde ce que l'IA propose, laisse-la lancer les tests, publie, puis **vérifie sur ton téléphone** (ferme et rouvre l'appli deux fois).

## 7. Quand revenir me voir
Base de données, notifications, droits d'accès, ou une erreur que l'IA n'arrive pas à corriger après deux essais : copie le message d'erreur et envoie-le moi.
