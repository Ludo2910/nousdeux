#!/usr/bin/env python3
"""Test de fumée NousDeux : ouvre l'appli en MODE DÉMO sur deux formats de téléphone
(Android 412x915, iPhone 390x844), parcourt toutes les pages, crée un événement,
une course et une tâche « en une phrase », et cherche : erreurs JavaScript,
textes coupés (« … »), débordements horizontaux.
Usage :  python3 tests/smoke.py        → code de sortie 0 = tout va bien, 1 = problème
Prérequis (une fois) :  pip install playwright && playwright install chromium"""
import asyncio, os, shutil, socket, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["accueil", "jour", "agenda", "planning", "courses", "taches", "mots", "enfants", "sante",
         "recap", "maison", "listes", "coffre", "recettes", "moments", "notifications", "reglages", "activite", "plus"]
PHONES = {"android": {"width": 412, "height": 915}, "iphone": {"width": 390, "height": 844}}

# éléments dont le texte est coupé exprès (petites pastilles du calendrier du mois)
OK_CUT = ".mw-ev, .mw-more"
AUDIT = """(okcut) => {
  const out = [], seen = new Set();
  for (const el of document.querySelectorAll('#app *')) {
    if (el.matches(okcut) || el.children.length > 2) continue;
    const t = (el.innerText || '').trim().replace(/\\s+/g, ' ');
    if (t.length < 4) continue;
    const cs = getComputedStyle(el);
    const cut = cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2;
    const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2;
    if ((cut || clamp) && !seen.has(t)) { seen.add(t); out.push('texte coupé : ' + t.slice(0, 50)); }
  }
  if (document.documentElement.scrollWidth > window.innerWidth + 2) out.push('la page déborde sur le côté');
  return out;
}"""

def free_port():
    s = socket.socket(); s.bind(("", 0)); p = s.getsockname()[1]; s.close(); return p

async def main():
    tmp = tempfile.mkdtemp(prefix="nousdeux-smoke-")
    for f in os.listdir(ROOT):
        if f in (".git", "tests", "scripts", "src", "supabase", ".github") or f.endswith(".md"): continue
        src = os.path.join(ROOT, f)
        (shutil.copytree if os.path.isdir(src) else shutil.copy)(src, os.path.join(tmp, f))
    open(os.path.join(tmp, "config.js"), "w").write('window.NOUSDEUX_CONFIG = { supabaseUrl: "", supabaseKey: "" };')  # mode démo
    port = free_port()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port)], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    problems = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for name, vp in PHONES.items():
                pg = await b.new_page(viewport=vp, locale="fr-FR")
                errs = []
                pg.on("pageerror", lambda e: errs.append("erreur JavaScript : " + str(e)))
                await pg.goto(f"http://localhost:{port}/#accueil"); await pg.wait_for_timeout(1500)
                await pg.evaluate("document.querySelector('.demo-banner')?.remove()")
                for r in PAGES:
                    await pg.goto(f"http://localhost:{port}/#{r}"); await pg.wait_for_timeout(500)
                    for m in await pg.evaluate(AUDIT, OK_CUT): problems.append(f"[{name}] page « {r} » : {m}")
                # ajout en une phrase : un événement, une course, une tâche (page neuve à chaque fois)
                await pg.close()
                for phrase, table in [("dentiste Côme jeudi 14h", "events"), ("pain lait oeufs", "shopping_items"), ("appeler le garage demain", "tasks")]:
                    pg = await b.new_page(viewport=vp, locale="fr-FR")
                    pg.on("pageerror", lambda e: errs.append("erreur JavaScript : " + str(e)))
                    await pg.goto(f"http://localhost:{port}/?a=ajout#accueil"); await pg.wait_for_timeout(1500)
                    if not await pg.query_selector("#qa-text"): problems.append(f"[{name}] la fenêtre « Ajouter » ne s'ouvre pas"); await pg.close(); continue
                    n0 = await pg.evaluate(f"NousDeux.S.{table}.length")
                    await pg.fill("#qa-text", phrase); await pg.dispatch_event("#qa-text", "input"); await pg.wait_for_timeout(150)
                    await pg.click("#qa-go"); await pg.wait_for_timeout(700)
                    n1 = await pg.evaluate(f"NousDeux.S.{table}.length")
                    if n1 <= n0: problems.append(f"[{name}] « {phrase} » n'a rien ajouté dans {table}")
                    await pg.close()
                for e in errs: problems.append(f"[{name}] {e}")
            await b.close()
    finally:
        srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
    if problems:
        print("PROBLÈMES TROUVÉS :"); [print("  -", x) for x in sorted(set(problems))]; sys.exit(1)
    print("Tout est bon : %d pages × %d formats de téléphone, 0 erreur, 0 texte coupé." % (len(PAGES), len(PHONES)))
asyncio.run(main())
