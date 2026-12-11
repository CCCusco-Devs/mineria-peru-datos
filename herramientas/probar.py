"""Pruebas automáticas del portal: interfaz + cruce de cifras + Release.

Uso (desde portal/):
    python herramientas/probar.py            # completo: barrido de interfaz (unos 15 min) + cifras + Release
    python herramientas/probar.py --rapido   # barrido reducido (unos 3 min)
    python herramientas/probar.py --solo-cifras   # no abre el navegador; usa la última salida guardada

Qué comprueba:
  1. Interfaz (prueba_tablero.mjs): sin NaN/undefined, sin errores de JavaScript, sin desbordes a 390/768/1024/1280 px.
  2. Cifras: los indicadores que MUESTRA el tablero (producción, precio, exportaciones, inversión, empleo, canon,
     recaudación SUNAT) frente al cálculo directo con los CSV de descargas/. Así un error de lógica (como tomar 2026 por
     un año completo) o un datos.json desfasado respecto de los CSV salta aquí.
  3. Release: los CSV grandes del Release de GitHub tienen el mismo tamaño que los locales (verificar_release.py).
Necesita Node 22+, Edge o Chrome, pandas y gh. Sale con código 1 si algo falla.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
DESC = RAIZ / "descargas"
SALIDA = RAIZ / "herramientas" / "_ultima_prueba.json"
MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"]
fallos, ok = [], 0


def parsear(txt):
    """'US$ 28.9 mil M' -> (28.9e9, resolución). El tablero (compact) muestra 1 decimal en 'mil M', 2 en 'M' bajo 10 M,
    1 en 'M' desde 10 M y ninguno en 'K'; a veces quita el '.0' final, por eso la resolución sale de la escala, no del texto."""
    t = txt.replace(",", "").replace("US$", "").replace("S/", "").replace("¢", "").strip()
    m = re.match(r"^([\d.]+)\s*(mil M|M|K)?", t)
    if not m:
        return None, None
    n = float(m.group(1))
    esc = {"mil M": 1e9, "M": 1e6, "K": 1e3, None: 1}[m.group(2)]
    if m.group(2) == "mil M":
        dec = 1
    elif m.group(2) == "M":
        dec = 2 if n < 10 else 1
    elif m.group(2) == "K":
        dec = 0
    else:
        dec = len(m.group(1).split(".")[1]) if "." in m.group(1) else 0
    return n * esc, 0.5 * 10 ** (-dec) * esc


def comparar(nombre, mostrado, esperado):
    global ok
    v, res = parsear(mostrado)
    if v is None:
        fallos.append(f"{nombre}: no pude leer '{mostrado}'")
        return
    # margen: media unidad del último dígito mostrado (más 0.001 % por el redondeo a enteros de datos.json)
    if abs(v - esperado) <= res + abs(esperado) * 0.00001:
        ok += 1
        print(f"  OK   {nombre}: tablero {mostrado} · CSV {esperado:,.2f}")
    else:
        fallos.append(f"{nombre}: el tablero muestra {mostrado} y los CSV dan {esperado:,.2f}")
        print(f"  FALLA {fallos[-1]}")


def kpi(lista, prefijo):
    for k in lista:
        if k["l"].startswith(prefijo):
            return k
    fallos.append(f"No encontré el indicador '{prefijo}' en el tablero")
    return None


def mes_de(label):
    m = re.search(r"ene–(\w{3}) (\d{4})", label)
    return (MESES.index(m.group(1)) + 1) if m else 12


def cifras(res):
    k = res.get("kpis") or {}
    if not k:
        fallos.append("La prueba de interfaz no devolvió indicadores")
        return
    print("Cargando CSV…")
    tr = pd.read_csv(DESC / "transferencias_mineras_mef.csv", encoding="utf-8-sig", usecols=["anio", "mes", "grupo", "es_minero", "monto_acreditado"])
    tr = tr[(tr.es_minero == 1) & (tr.grupo == "RECURSOS AUTORIZADOS")]
    ex = pd.read_csv(DESC / "exportaciones_mineras_bcrp.csv", encoding="utf-8-sig", usecols=["mineral", "anio", "mes", "valor"])
    pr = pd.read_csv(DESC / "precios_exportacion_bcrp.csv", encoding="utf-8-sig", usecols=["mineral", "anio", "mes", "valor"])
    iv = pd.read_csv(DESC / "inversion_minera.csv", encoding="utf-8-sig", usecols=["anio", "mes", "monto_usd"])
    em = pd.read_csv(DESC / "empleo_minero.csv", encoding="utf-8-sig", usecols=["anio", "mes", "trabajadores"])
    su = pd.read_csv(DESC / "recaudacion_sunat_a22.csv", encoding="utf-8-sig", usecols=["anio", "ciiu_rev3", "monto_soles"], dtype={"ciiu_rev3": str})
    pd_ = pd.read_csv(DESC / "produccion_metalica_mensual.csv", encoding="utf-8-sig", usecols=["anio", "mes", "mineral", "unidad", "etapa", "valor"])
    pd_ = pd_[(pd_.mineral == "COBRE") & (pd_.etapa == "CONCENTRACIÓN")]

    for clave, anio in (("panorama|Cobre|2025", 2025), ("panorama|Cobre|2026", 2026)):
        L = k.get(clave)
        if not L:
            fallos.append(f"Faltan indicadores de {clave}")
            continue
        print(f"Panorama, cobre, {anio}:")
        p = kpi(L, "Producción de cobre")
        if p:
            h = mes_de(p["l"])
            comparar("Producción de cobre", p["v"], pd_[(pd_.anio == anio) & (pd_.mes <= h)].valor.sum())
        e = kpi(L, "Exportaciones de cobre")
        if e:
            h = mes_de(e["l"])
            comparar("Exportaciones de cobre", e["v"], ex[(ex.mineral == "COBRE") & (ex.anio == anio) & (ex.mes <= h)].valor.sum() * 1e6)
        i = kpi(L, "Inversión minera")
        if i:
            h = mes_de(i["l"])
            comparar("Inversión minera", i["v"], iv[(iv.anio == anio) & (iv.mes <= h)].monto_usd.sum())
        c = kpi(L, "Canon y regalías")
        if c:
            h = mes_de(c["l"])
            comparar("Canon y regalías", c["v"], tr[(tr.anio == anio) & (tr.mes <= h)].monto_acreditado.sum())
            if anio == 2026 and h >= 12:
                fallos.append("Canon 2026 presentado como año completo (debe decir ene–mes)")
        m = kpi(L, "Empleo minero directo")
        if m:
            mm = re.search(r"(\w{3}) (\d{4})", m["l"])
            mes = MESES.index(mm.group(1)) + 1
            comparar("Empleo minero directo", m["v"], em[(em.anio == int(mm.group(2))) & (em.mes == mes)].trabajadores.sum())
        pc = kpi(L, "Precio de cobre")
        if pc:
            mm = re.search(r"(\w{3}) (\d{4})", pc["l"])
            mes = MESES.index(mm.group(1)) + 1
            v = pr[(pr.mineral == "COBRE") & (pr.anio == int(mm.group(2))) & (pr.mes == mes)].valor
            if len(v) == 1:
                comparar("Precio de cobre", pc["v"], float(v.iloc[0]))
            else:
                fallos.append(f"Precio de cobre: no hay un único valor en el CSV para {pc['l']}")
    L = k.get("canon|2025")
    if L:
        print("Canon y recaudación, 2025:")
        r = kpi(L, "Recaudación de la minería metálica")
        if r:
            comparar("Recaudación SUNAT 2025", r["v"], su[(su.anio == 2025) & su.ciiu_rev3.isin(["1310", "1320"])].monto_soles.sum())
        cm = kpi(L, "Canon minero")
        if cm:
            t = pd.read_csv(DESC / "transferencias_mineras_mef.csv", encoding="utf-8-sig", usecols=["anio", "grupo", "es_minero", "recurso_codigo", "monto_acreditado"], dtype={"recurso_codigo": str})
            t = t[(t.es_minero == 1) & (t.grupo == "RECURSOS AUTORIZADOS") & (t.anio == 2025) & (t.recurso_codigo == "090")]
            comparar("Canon minero 2025", cm["v"], t.monto_acreditado.sum())


def main():
    global fallos
    rapido = "--rapido" in sys.argv
    if "--solo-cifras" not in sys.argv:
        print("Interfaz (abre el navegador sin pantalla)…")
        cmd = ["node", str(RAIZ / "herramientas" / "prueba_tablero.mjs"), "--salida", str(SALIDA)] + (["--rapido"] if rapido else [])
        rc = subprocess.run(cmd, cwd=RAIZ).returncode
        if rc != 0:
            fallos.append(f"La prueba de interfaz terminó con código {rc} (ver arriba)")
    if not SALIDA.exists():
        print("No hay salida de interfaz guardada.")
        sys.exit(2)
    res = json.loads(SALIDA.read_text(encoding="utf-8"))
    print("\nCifras del tablero frente a los CSV:")
    cifras(res)
    print("\nRelease de GitHub:")
    r = subprocess.run([sys.executable, str(RAIZ / "herramientas" / "verificar_release.py")], cwd=RAIZ)
    if r.returncode != 0:
        fallos.append("El Release no coincide con los CSV locales")
    print(f"\nResumen: {ok} cifras coinciden, {len(fallos)} fallos")
    for f in fallos:
        print(" -", f)
    sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    main()
