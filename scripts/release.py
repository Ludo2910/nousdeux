#!/usr/bin/env python3
"""Publie une nouvelle version de NousDeux en une seule commande.

  python3 scripts/release.py 4.20.0 --note "Ce qui change, en une phrase" [--note "autre phrase"]

Ce que fait le script, dans l'ordre (et il s'arrête au premier problème) :
  1. écrit le nouveau numéro aux 3 endroits (src/64-mise-a-jour.js, sw.js, version.json)
  2. ajoute la ligne « Quoi de neuf ? » en haut de CHANGELOG (src/62-quoi-de-neuf.js)
  3. reconstruit app.js à partir de src/ et vérifie la syntaxe (node --check)
  4. lance tests/smoke.py (19 pages x 2 téléphones, ajouts, textes coupés)
  5. git commit + git push  (GitHub Pages met l'appli en ligne en ~1 minute)

Options :  --no-push   commit seulement      --db-ok   j'ai déjà appliqué la migration SQL (voir docs/BASE-DE-DONNEES.md)
           --no-test   saute les tests (déconseillé)"""
import argparse, datetime, json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
def rd(p): return open(os.path.join(ROOT, p), encoding="utf8").read()
def wr(p, s): open(os.path.join(ROOT, p), "w", encoding="utf8").write(s)
def run(*cmd, check=True):
    r = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=True)
    if check and r.returncode: sys.exit("ÉCHEC : " + " ".join(cmd) + "\n" + (r.stdout + r.stderr).strip())
    return r
def vt(v): return tuple(int(x) for x in v.split("."))

ap = argparse.ArgumentParser(); ap.add_argument("version"); ap.add_argument("--note", action="append", required=True)
ap.add_argument("--no-push", action="store_true"); ap.add_argument("--no-test", action="store_true"); ap.add_argument("--db-ok", action="store_true")
a = ap.parse_args()
if not re.fullmatch(r"\d+\.\d+\.\d+", a.version): sys.exit("Le numéro doit ressembler à 4.20.0")
cur = re.search(r'const APP_VERSION = "([\d.]+)"', rd("src/64-mise-a-jour.js")).group(1)
if vt(a.version) <= vt(cur): sys.exit(f"Le numéro {a.version} doit être plus grand que le numéro actuel {cur}")

# garde-fou base de données : une nouvelle migration SQL ne doit pas partir sans que ce soit réglé
new_sql = [l for l in run("git", "status", "--porcelain", "supabase/migrations").stdout.splitlines() if l.strip()]
if new_sql and not a.db_ok:
    sys.exit("Une migration SQL est nouvelle ou modifiée :\n  " + "\n  ".join(new_sql) +
             "\nElle ne s'applique PAS toute seule. Applique-la (docs/BASE-DE-DONNEES.md), vérifie, puis relance avec --db-ok.")

# 1) numéro de version aux 3 endroits
wr("src/64-mise-a-jour.js", re.sub(r'const APP_VERSION = "[\d.]+"', f'const APP_VERSION = "{a.version}"', rd("src/64-mise-a-jour.js"), count=1))
wr("sw.js", re.sub(r'const VERSION = "nousdeux-v[\d.]+"', f'const VERSION = "nousdeux-v{a.version}"', rd("sw.js"), count=1))
wr("version.json", json.dumps({"version": a.version}).replace('{"', '{ "').replace('"}', '" }').replace('": "', '": "') + "\n")
# 2) « Quoi de neuf ? »
d = datetime.date.today(); notes = ", ".join(json.dumps(n, ensure_ascii=False) for n in a.note)
entry = f'  ["{a.version}", "{d.day} {MOIS[d.month-1]}", [{notes}]],\n'
s = rd("src/62-quoi-de-neuf.js"); assert "const CHANGELOG = [\n" in s
wr("src/62-quoi-de-neuf.js", s.replace("const CHANGELOG = [\n", "const CHANGELOG = [\n" + entry, 1))
# 3) construction + syntaxe
print(run(sys.executable, "scripts/build.py").stdout.strip())
run("node", "--check", "app.js"); print("syntaxe JavaScript : OK")
# 4) tests
if not a.no_test:
    r = run(sys.executable, "tests/smoke.py", check=False); print(r.stdout.strip())
    if r.returncode: sys.exit("Les tests ont échoué : rien n'est publié. Corrige, puis relance la même commande.\n" + r.stderr.strip()[-600:])
# 5) commit + push
run("git", "add", "-A"); run("git", "commit", "-qm", f"v{a.version} — " + " ; ".join(a.note)); print("commit : OK")
if a.no_push: print("Pas de push (--no-push). Lance : git push"); sys.exit(0)
run("git", "push", "-q", "origin", "HEAD"); print(f"v{a.version} envoyée. Mise en ligne dans environ 1 minute : https://ludo2910.github.io/nousdeux/")
