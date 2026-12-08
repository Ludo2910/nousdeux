#!/usr/bin/env python3
"""Assemble les petits fichiers de src/ en un seul app.js (dans l'ordre des numéros).
Usage :  python3 scripts/build.py          (écrit app.js)
         python3 scripts/build.py --check  (échoue si app.js n'est pas à jour)"""
import glob, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = sorted(glob.glob(os.path.join(ROOT, "src", "*.js")))
out = "".join(open(f, encoding="utf8").read() for f in files)
target = os.path.join(ROOT, "app.js")
if "--check" in sys.argv:
    cur = open(target, encoding="utf8").read()
    if cur != out:
        sys.exit("app.js n'est pas à jour : lance  python3 scripts/build.py")
    print("app.js est à jour (%d fichiers)" % len(files)); sys.exit(0)
open(target, "w", encoding="utf8").write(out)
print("app.js construit à partir de %d fichiers (%d lignes)" % (len(files), out.count("\n")))
