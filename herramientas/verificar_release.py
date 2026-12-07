"""Compara los CSV grandes de descargas/ con los del Release (tamaño). Uso: python herramientas/verificar_release.py"""
import json, subprocess, sys
from pathlib import Path
import sitio
raiz = Path(__file__).resolve().parent.parent
out = subprocess.run(["gh", "release", "view", sitio.ETIQUETA, "--repo", sitio.REPO, "--json", "assets"], capture_output=True, text=True, check=True).stdout
malos = 0
for a in json.loads(out)["assets"]:
    p = raiz / "descargas" / a["name"]
    ok = p.is_file() and p.stat().st_size == a["size"]
    malos += not ok
    print(("OK   " if ok else "DIFIERE ") + a["name"], a["size"], p.stat().st_size if p.is_file() else "no existe local")
sys.exit(1 if malos else 0)
