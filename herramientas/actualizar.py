"""Actualiza los datos de BCRP y MEF, y regenera el tablero y el sitio si algo cambió.

Uso (desde la raíz del repositorio; lo ejecuta .github/workflows/actualizar.yml cada semana):
    python herramientas/actualizar.py

Variables de entorno: FORZAR=1 vuelve a bajar todo aunque no haya cambios; GH_TOKEN permite subir
el CSV grande al release `datos-actuales` con la herramienta `gh`.

Qué hace
- BCRP: baja las 18 series, y si algún valor cambió reescribe sus dos CSV.
- MEF: compara la fecha de publicación (Last-Modified) de cada archivo anual con la fecha_corte que
  ya trae el CSV publicado; solo vuelve a bajar los años que cambiaron.
- Si hubo cambios: actualiza los bloques correspondientes de tablero/datos.json y descargas/catalogo.csv,
  regenera el sitio y deja los archivos listos para el commit.
No actualiza MINEM, SUNAT ni INGEMMET: esos se cargan a mano.
Mantener igual que scripts/cargar_mef.py y scripts/cargar_bcrp.py del proyecto local (filtros y columnas).
"""
import csv
import io
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import date
from email.utils import parsedate_to_datetime
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sitio  # noqa: E402

RAIZ = sitio.RAIZ
DESC = RAIZ / "descargas"
HOY = date.today().isoformat()
FORZAR = os.environ.get("FORZAR") == "1"
UA = {"User-Agent": "mineria-peru-datos/actualizador (+https://github.com/" + sitio.REPO + ")"}

# ---------------------------------------------------------------- BCRP
API = "https://estadisticas.bcrp.gob.pe/estadisticas/series/api/{serie}/json/{desde}/{hasta}"
MESES = {"Ene": 1, "Feb": 2, "Mar": 3, "Abr": 4, "May": 5, "Jun": 6, "Jul": 7, "Ago": 8,
         "Set": 9, "Sep": 9, "Oct": 10, "Nov": 11, "Dic": 12}
EXPORTACION = [(s, m, "millones de US$ FOB") for s, m in [
    ("PN38782BM", "COBRE"), ("PN38785BM", "ESTAÑO"), ("PN38788BM", "HIERRO"), ("PN38791BM", "ORO"),
    ("PN38794BM", "PLATA REFINADA"), ("PN38797BM", "PLOMO"), ("PN38800BM", "ZINC"),
    ("PN38803BM", "MOLIBDENO"), ("PN38806BM", "RESTO DE MINEROS"), ("PN38781BM", "TOTAL MINEROS")]]
PRECIO = [("PN38784BM", "COBRE", "¢US$ por libra"), ("PN38787BM", "ESTAÑO", "¢US$ por libra"),
          ("PN38790BM", "HIERRO", "US$ por tonelada"), ("PN38793BM", "ORO", "US$ por onza troy"),
          ("PN38796BM", "PLATA", "US$ por onza troy"), ("PN38799BM", "PLOMO", "¢US$ por libra"),
          ("PN38802BM", "ZINC", "¢US$ por libra"), ("PN38805BM", "MOLIBDENO", "¢US$ por libra")]
COLS_BCRP = ["serie", "mineral", "unidad", "nombre_serie", "anio", "mes", "valor", "periodo_fuente",
             "fecha_corte", "fecha_descarga"]


def abrir(url, metodo="GET"):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA, method=metodo), timeout=120)


def tabla_bcrp(series, desde):
    filas = []
    for serie, mineral, unidad in series:
        with abrir(API.format(serie=serie, desde=desde, hasta=f"{date.today().year}-{date.today().month}")) as r:
            datos = json.loads(r.read().decode("utf-8-sig"))
        if len(datos["config"]["series"]) != 1:
            raise SystemExit(f"{serie}: respuesta inesperada")
        nombre = datos["config"]["series"][0]["name"]
        for p in datos["periods"]:
            mes, anio = p["name"].split(".")
            if p["values"][0] == "n.d.":
                continue
            filas.append([serie, mineral, unidad, nombre, int(anio), MESES[mes], float(p["values"][0]), p["name"], None, HOY])
    return pd.DataFrame(filas, columns=COLS_BCRP)


def igual(viejo, nuevo):
    """True si no cambió ningún dato (se ignora la fecha de descarga)."""
    if len(viejo) != len(nuevo):
        return False
    for c in COLS_BCRP:
        if c in ("fecha_descarga", "valor", "fecha_corte"):
            continue
        if not (viejo[c].astype(str).values == nuevo[c].astype(str).values).all():
            return False
    return bool(((viejo["valor"] - nuevo["valor"]).abs() < 1e-9).all())


def actualizar_bcrp():
    cambios = {}
    for archivo, series, desde in (("exportaciones_mineras_bcrp.csv", EXPORTACION, "2012-1"),
                                   ("precios_exportacion_bcrp.csv", PRECIO, "1994-1")):
        ruta = DESC / archivo
        nuevo = tabla_bcrp(series, desde)
        viejo = pd.read_csv(ruta, encoding="utf-8-sig") if ruta.is_file() else None
        if viejo is not None and not FORZAR and igual(viejo, nuevo):
            print(f"BCRP {archivo}: sin cambios ({len(nuevo)} filas)")
            continue
        nuevo.to_csv(ruta, index=False, encoding="utf-8-sig")
        cambios[archivo] = nuevo
        print(f"BCRP {archivo}: ACTUALIZADO ({len(nuevo)} filas; antes {0 if viejo is None else len(viejo)})")
    return cambios


# ---------------------------------------------------------------- MEF
URL_MEF = "https://fs.datosabiertos.mef.gob.pe/datastorefiles/{anio}-Transferencias.csv"
PRIMER_ANIO = 2004
COLS_MEF = ["anio", "mes", "grupo", "nivel_gobierno", "ejecutora", "departamento", "provincia", "distrito",
            "rubro", "recurso_codigo", "recurso", "origen_operacion", "monto_autorizado", "monto_acreditado",
            "es_minero", "linea_fuente", "fecha_corte", "fecha_descarga"]


def interesa(codigo, nombre):
    nombre = nombre.upper()
    return codigo == "209" or any(p in nombre for p in ("MINER", "MINERI", "REGAL", "VIGENCIA", "FOCAM"))


def es_minero(nombre):
    nombre = nombre.upper()
    if any(p in nombre for p in ("FOCAM", "CAMISEA", "PETROL", "GASIF", "PESQ", "FOREST", "HIDRO")):
        return 0
    return int("MINER" in nombre or "VIGENCIA" in nombre or "REGALIA CONTRACTUAL" in nombre.replace("Í", "I"))


def numero(texto):
    return float(texto) if texto.strip() else None


def publicado(anio):
    try:
        with abrir(URL_MEF.format(anio=anio), "HEAD") as r:
            return parsedate_to_datetime(r.headers["Last-Modified"]).date().isoformat()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def leer_anio(anio, corte):
    with abrir(URL_MEF.format(anio=anio)) as r:
        crudo = r.read()
    try:
        texto = crudo.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = crudo.decode("latin-1")
    lector = csv.DictReader(io.StringIO(texto, newline=""))
    filas = []
    for f in lector:
        codigo, nombre = f["RECURSO"].strip(), f["RECURSO_NOMBRE"].strip()
        if not interesa(codigo, nombre):
            continue
        filas.append([int(f["ANO_PRC"]), int(f["MES_PRC"]), f["GRUPO_TRANSFERENCIA_NOMBRE"].strip(),
                      f["TIPO_ENTIDAD_NOMBRE"].strip(), f["EJECUTORA_NOMBRE"].strip(),
                      f["DEPARTAMENTO_EJECUTORA_NOMBRE"].strip(), f["PROVINCIA_EJECUTORA_NOMBRE"].strip(),
                      f["DISTRITO_EJECUTORA_NOMBRE"].strip(), f["RUBRO"].strip(), codigo, nombre,
                      f["ORIGEN_OPERACION_NOMBRE"].strip(), numero(f["MONTO_AUTORIZADO"]),
                      numero(f["MONTO_ACREDITADO"]), es_minero(nombre), lector.line_num, corte, HOY])
    return pd.DataFrame(filas, columns=COLS_MEF)


def leer_mef(ruta):
    """Lee el CSV publicado sin alterar nada: todo texto salvo los números (así '09' no pasa a 9)."""
    df = pd.read_csv(ruta, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    for c in ("anio", "mes", "es_minero", "linea_fuente"):
        df[c] = df[c].astype(int)
    for c in ("monto_autorizado", "monto_acreditado"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
    return df


def actualizar_mef():
    archivo = "transferencias_mineras_mef.csv"
    ruta = DESC / archivo
    if not ruta.is_file():  # el CSV grande no está en el repositorio: se baja del release
        try:
            with abrir(f"https://github.com/{sitio.REPO}/releases/download/{sitio.ETIQUETA}/{archivo}") as r:
                ruta.write_bytes(r.read())
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
    existente = leer_mef(ruta) if ruta.is_file() else pd.DataFrame(columns=COLS_MEF)
    if len(existente) and list(existente.columns) != COLS_MEF:
        raise SystemExit(f"{archivo}: las columnas publicadas no coinciden con las esperadas: {list(existente.columns)}")
    nuevos, cambiados = [], []
    for anio in range(PRIMER_ANIO, date.today().year + 1):
        lm = publicado(anio)
        if lm is None:
            continue
        previo = existente.loc[existente.anio == anio, "fecha_corte"].max() if len(existente) else None
        if FORZAR or pd.isna(previo) or lm > str(previo):
            nuevos.append(leer_anio(anio, lm))
            cambiados.append(anio)
            print(f"MEF {anio}: publicado {lm} (publicado antes: {previo if not pd.isna(previo) else 'nunca'}): se vuelve a bajar")
    if not cambiados:
        print("MEF: sin cambios")
        return None
    resto = existente[~existente.anio.isin(cambiados)]
    total = pd.concat([resto, *nuevos], ignore_index=True).sort_values("anio", kind="stable", ignore_index=True)
    total.to_csv(ruta, index=False, encoding="utf-8-sig")
    print(f"MEF: ACTUALIZADO años {cambiados}; {len(total):,} filas")
    if os.environ.get("GH_TOKEN"):
        subprocess.run(["gh", "release", "upload", sitio.ETIQUETA, str(ruta), "--repo", sitio.REPO, "--clobber"], check=True)
        print(f"MEF: subido al release {sitio.ETIQUETA}")
    return total


# ---------------------------------------------------------------- tablero
def serie_mensual(df, clave):
    """df con anio, mes, valor y la columna `clave` -> (fechas 'AAAA-MM', {clave: [valores]})"""
    df = df.dropna(subset=["valor"])
    ini, fin = (df.anio * 12 + df.mes - 1).min(), (df.anio * 12 + df.mes - 1).max()
    fechas = [f"{i // 12}-{i % 12 + 1:02d}" for i in range(ini, fin + 1)]
    pos = {f: k for k, f in enumerate(fechas)}
    por = {}
    for k, a, m, v in zip(df[clave], df.anio, df.mes, df.valor):
        por.setdefault(k, [None] * len(fechas))[pos[f"{a}-{m:02d}"]] = round(float(v), 4)
    return fechas, por


def bloque_precios(df):
    df = df.assign(mineral=df.mineral.replace({"PLATA REFINADA": "PLATA"}))
    fechas, por = serie_mensual(df, "mineral")
    return {"fechas": fechas, "unidad": dict(df[["mineral", "unidad"]].drop_duplicates().values), "valores": por}


def bloque_exportaciones(df):
    df = df.assign(mineral=df.mineral.replace({"PLATA REFINADA": "PLATA"}))
    fechas, por = serie_mensual(df, "mineral")
    return {"fechas": fechas, "valores": por}


def _ultimo_mes_completo(df, ultimo):
    """El MEF trae filas de todos los meses del año en curso (diciembre con un monto casi nulo en una carga de principios de mes):
    el último mes COMPLETO es el anterior al de la fecha de corte, salvo que el corte sea de fin de mes."""
    sub = df[df.anio == ultimo]
    mes = int(sub["mes"].max())
    corte = pd.to_datetime(str(sub["fecha_corte"].max()), errors="coerce")
    if pd.isna(corte) or corte.year != ultimo:
        return mes
    limite = corte.month if corte.day >= 28 else corte.month - 1
    return max(1, min(mes, limite))


def bloque_transferencias(df):
    ultimo = int(df.anio.max())
    um = _ultimo_mes_completo(df, ultimo)
    f = df[(df.es_minero == 1) & (df.grupo == "RECURSOS AUTORIZADOS")].copy()
    f = f[~((f.anio == ultimo) & (f.mes > um))]  # meses sin cerrar del año en curso: no se suman (el tablero dice «ene–mes»)
    f["departamento"] = f.departamento.fillna("").astype(str)
    g = f.groupby(["nivel_gobierno", "departamento", "recurso_codigo", "recurso", "anio"], sort=True)["monto_acreditado"].sum()
    filas = [[n, d.strip() or "SIN DEPARTAMENTO", c, int(a), round(float(v))] for (n, d, c, _, a), v in g.items()]
    return {"recursos": dict(sorted({(c, n) for c, n in zip(f.recurso_codigo, f.recurso)})),
            "ultimo_mes": um, "filas": filas}


def actualizar_tablero(bcrp, mef):
    ruta = RAIZ / "tablero" / "datos.json"
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    if "precios_exportacion_bcrp.csv" in bcrp:
        datos["precios"] = bloque_precios(pd.read_csv(DESC / "precios_exportacion_bcrp.csv", encoding="utf-8-sig"))
    if "exportaciones_mineras_bcrp.csv" in bcrp:
        datos["exportaciones"] = bloque_exportaciones(pd.read_csv(DESC / "exportaciones_mineras_bcrp.csv", encoding="utf-8-sig"))
    if mef is not None:
        datos["transferencias"] = bloque_transferencias(mef)
        datos["cortes"]["MEF"] = str(mef.fecha_corte.max())
    datos["generado"] = HOY
    ruta.write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def actualizar_catalogo(bcrp, mef):
    ruta = DESC / "catalogo.csv"
    cat = pd.read_csv(ruta, encoding="utf-8-sig")
    tablas = {**bcrp}
    if mef is not None:
        tablas["transferencias_mineras_mef.csv"] = mef
    for archivo, df in tablas.items():
        i = cat.index[cat.archivo == archivo][0]
        cat.loc[i, "filas"] = len(df)
        cat.loc[i, "megabytes"] = round((DESC / archivo).stat().st_size / 2**20, 1)
        cat.loc[i, "corte_mas_antiguo"] = df.fecha_corte.min() if df.fecha_corte.notna().any() else None
        cat.loc[i, "corte_mas_reciente"] = df.fecha_corte.max() if df.fecha_corte.notna().any() else None
    cat.to_csv(ruta, index=False, encoding="utf-8-sig")


def main():
    bcrp = actualizar_bcrp()
    mef = actualizar_mef()
    if not bcrp and mef is None:
        print("Nada que actualizar.")
        return
    actualizar_tablero(bcrp, mef)
    actualizar_catalogo(bcrp, mef)
    sitio.main()
    print("Tablero, catálogo y sitio regenerados.")


if __name__ == "__main__":
    main()
