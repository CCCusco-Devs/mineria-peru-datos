"""Parte cada CSV de descargas/ por año (gzip) para que la página de descargas arme filtros a medida.

Uso: python herramientas/partes.py   (lo llama también sitio.main(); solo procesa los CSV que existan)

Salida: descargas/partes/<archivo>/<año>.csv.gz y descargas/partes/indice.json
(columnas, año -> filas por departamento y tamaño). No lee ni escribe en la base: solo parte los CSV ya publicados.
"""
import csv
import gzip
import io
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DESC = RAIZ / "descargas"
PARTES = DESC / "partes"

# archivo -> título para personas
TEMAS = {
    "produccion_metalica_mensual.csv": "Producción metálica por titular (mensual)",
    "produccion_oro_artesanal_region.csv": "Oro artesanal por región",
    "produccion_metalica_nacional_anual.csv": "Producción metálica nacional (anual)",
    "extraccion_no_metalica_carbonifera.csv": "Extracción no metálica y carbonífera",
    "inversion_minera.csv": "Inversión minera",
    "empleo_minero.csv": "Empleo minero",
    "exportaciones_mineras_bcrp.csv": "Exportaciones mineras (BCRP)",
    "precios_exportacion_bcrp.csv": "Precios de exportación (BCRP)",
    "transferencias_mineras_mef.csv": "Canon y regalías (MEF)",
    "recaudacion_sunat_a22.csv": "Recaudación minera (SUNAT A22)",
}


def partir(archivo):
    ruta = DESC / archivo
    destino = PARTES / archivo[:-4]
    destino.mkdir(parents=True, exist_ok=True)
    for viejo in destino.glob("*.csv.gz"):
        viejo.unlink()
    salidas, conteo = {}, {}
    with open(ruta, encoding="utf-8-sig", newline="") as f:
        lector = csv.reader(f)
        cab = next(lector)
        ia = cab.index("anio")
        idep = cab.index("departamento") if "departamento" in cab else -1
        imes = cab.index("mes") if "mes" in cab else -1
        meses = {}
        for fila in lector:
            a = fila[ia] or "sd"
            if a not in salidas:
                crudo = open(destino / f"{a}.csv.gz", "wb")
                gz = gzip.GzipFile(filename="", mode="wb", fileobj=crudo, compresslevel=9, mtime=0)
                txt = io.TextIOWrapper(gz, encoding="utf-8", newline="")
                w = csv.writer(txt, lineterminator="\n")
                w.writerow(cab)
                salidas[a] = (txt, gz, w, crudo)
            salidas[a][2].writerow(fila)
            d = fila[idep] if idep >= 0 else ""
            if imes >= 0 and fila[imes]:
                meses.setdefault(a, set()).add(fila[imes])
            c = conteo.setdefault(a, {})
            c[d] = c.get(d, 0) + 1
    anios = {}
    for a, (txt, gz, _, crudo) in salidas.items():
        txt.flush()
        txt.detach()
        gz.close()
        crudo.close()
        anios[a] = {"n": conteo[a], "kb": round((destino / f"{a}.csv.gz").stat().st_size / 1024)}
        if a in meses:
            anios[a]["m"] = len(meses[a])
    meta = {"archivo": archivo, "titulo": TEMAS[archivo], "columnas": cab, "col_dep": idep, "anios": anios}
    (destino / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    return meta


def generar():
    PARTES.mkdir(exist_ok=True)
    for archivo in TEMAS:
        if (DESC / archivo).is_file():
            m = partir(archivo)
            print(f"  partes: {archivo}: {len(m['anios'])} años")
    indice = []
    for archivo in TEMAS:  # el índice junta todos los temas que ya tengan partes (aunque hoy no se haya regenerado)
        meta = PARTES / archivo[:-4] / "meta.json"
        if meta.is_file():
            indice.append(json.loads(meta.read_text(encoding="utf-8")))
    (PARTES / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    return indice


if __name__ == "__main__":
    generar()
