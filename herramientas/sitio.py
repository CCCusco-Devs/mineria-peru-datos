"""Genera index.html y README.md del sitio a partir de descargas/catalogo.csv.

Uso (desde la raíz del repositorio del portal, es decir la carpeta portal/ del proyecto):
    python herramientas/sitio.py

Los archivos de más de 25 MB no van en el sitio: se enlazan desde un Release de GitHub.
"""
import html
from datetime import date
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent  # raíz del repositorio del portal

PORTAL = RAIZ
REPO = "CCCusco-Devs/mineria-peru-datos"
ETIQUETA = "datos-actuales"  # release fijo: sus archivos se reemplazan en cada actualización
LIMITE_MB = 25

NOTAS = [
    ("Cifras que se revisan", "Las fuentes ajustan sus cifras con el tiempo. Cada archivo indica su fecha de corte cuando la fuente la trae; compara siempre con la fecha."),
    ("Producción: etapas", "La producción metálica trae ETAPA (concentración, fundición, refinación) y PROCESO como columnas. El Boletín Estadístico Minero solo suma concentración: no sumes etapas distintas."),
    ("Producción: años y series", "La producción mensual por titular cubre 2001 a setiembre de 2026. Cada año viene de un archivo distinto de MINEM, con encabezados y unidades escritas de formas distintas (se unificaron); de 2001 a 2019 MINEM publica un Excel por mineral y de 2001 a 2022 los archivos no traen fecha de corte. El hierro de 2001 a 2013 está en TLF (toneladas largas finas, 1 TLF = 1.016047 TMF): conviértelo antes de compararlo con años posteriores. La serie nacional anual 1901-2022 viene de los Anuarios Estadísticos de Minería, sin detalle por titular; ahí el oro y la plata van en kilos. El oro de 2001-2004 y 2015-2019 trae aparte la estimación de productores artesanales por región (archivo de oro artesanal); de 2012 en adelante el oro y la plata por titular no coinciden del todo con la serie nacional revisada (ver el diccionario)."),
    ("Unidades", "Se guardan como vienen: TMF, gramos finos (oro) y kilos finos (plata). La recaudación de SUNAT (A22) está en soles; el Excel original la muestra en miles porque su formato divide el valor entre mil."),
    ("Inversión", "La serie cambia de fuente en abril de 2009: hasta marzo de 2009 son declaraciones trimestrales de inversiones mayores a US$100,000. El archivo llega hasta agosto de 2026."),
    ("Exportaciones y precios (BCRP)", "Son precios de exportación, no cotizaciones LME ni LBMA. Frente al boletín de agosto de 2025, el valor total de exportaciones mineras de enero a julio de 2025 es 4.4% mayor (plomo 30%); lo probable es que sean revisiones posteriores, pero no está confirmado."),
    ("Transferencias (MEF)", "Filtra grupo = RECURSOS AUTORIZADOS para los montos oficiales; hay además intereses y rebajas. FOCAM y el canon gasífero están marcados con es_minero = 0 porque son de gas. La vigencia de minas aparece solo desde 2024."),
    ("RUC de los titulares", "Los RUC se asignaron comparando nombres con el padrón reducido de SUNAT, solo cuando hubo un único candidato activo (niveles 1 y 2). Es una aproximación, no un dato oficial: revisa cruce_nombre_ruc.csv. Los titulares sin coincidencia quedan sin RUC."),
    ("Catastro", "Solo atributos de las zonas 17, 18 y 19 (sin geometría). Hay fechas imposibles, derechos sin titular y ubicaciones múltiples separadas por \" / \"; se dejaron tal cual."),
    ("Nombres de personas", "Los titulares que son personas naturales aparecen tal como los publica cada fuente; no se agregó ningún otro dato sobre ellas."),
    ("Actualización automática", "Cada semana un proceso automático revisa BCRP y MEF y actualiza sus archivos y el tablero si hubo cambios. Los datos de MINEM, SUNAT e INGEMMET se cargan a mano. Cada fila de los archivos de BCRP y MEF trae su fecha de descarga y, en MEF, la fecha de publicación del archivo de origen."),
    ("Qué es esto", "Es una recopilación de elaboración propia a partir de fuentes públicas. No es una publicación oficial de ninguna de las entidades citadas. Los errores de transformación son nuestros."),
]

CSS = """
:root{--bg:#fff;--fg:#1b1f24;--mut:#5b6572;--line:#d9dee5;--acc:#0b5cab;--card:#f6f8fa}
@media (prefers-color-scheme:dark){:root{--bg:#10151b;--fg:#e8edf2;--mut:#9aa6b2;--line:#2a333d;--acc:#6db3f2;--card:#171e26}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,Segoe UI,Roboto,sans-serif}
main{max-width:980px;margin:0 auto;padding:32px 16px 64px}h1{font-size:1.7rem;margin:0 0 6px}h2{font-size:1.2rem;margin:36px 0 12px}
p.lead{color:var(--mut);margin:0 0 8px}a{color:var(--acc)}table{width:100%;border-collapse:collapse}
th,td{text-align:left;vertical-align:top;padding:10px 8px;border-bottom:1px solid var(--line)}th{font-size:.85rem;color:var(--mut)}
td.num{white-space:nowrap;text-align:right}.btn{display:inline-block;padding:6px 12px;border:1px solid var(--acc);border-radius:6px;text-decoration:none;white-space:nowrap}
.fuente{color:var(--mut);font-size:.88rem}.nombre{font-weight:600;word-break:break-all}details{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin:8px 0}
summary{cursor:pointer;font-weight:600}.aviso{background:var(--card);border-left:4px solid var(--acc);padding:10px 14px;border-radius:4px}
@media (max-width:720px){thead{display:none}tr{display:block;border-bottom:1px solid var(--line);padding:8px 0}td{display:block;border:0;padding:4px 0;text-align:left!important}}
"""


def fila(r):
    mb = float(r.megabytes)
    enlace = (f"https://github.com/{REPO}/releases/download/{ETIQUETA}/{r.archivo}" if mb > LIMITE_MB
              else f"descargas/{r.archivo}")
    corte = (f"{r.corte_mas_reciente}" if r.corte_mas_antiguo == r.corte_mas_reciente
             else f"{r.corte_mas_antiguo} a {r.corte_mas_reciente}") if isinstance(r.corte_mas_reciente, str) \
        else "sin fecha de corte en la fuente"
    return (f"<tr><td><div class='nombre'>{html.escape(r.archivo)}</div><div>{html.escape(r.descripcion)}</div>"
            f"<div class='fuente'>Fuente: {html.escape(r.fuente)}. Corte: {html.escape(corte)}</div></td>"
            f"<td class='num'>{int(r.filas):,} filas</td><td class='num'>{mb:.1f} MB</td>"
            f"<td><a class='btn' href='{html.escape(enlace)}' download>Descargar CSV</a></td></tr>")


def main():
    cat = pd.read_csv(PORTAL / "descargas" / "catalogo.csv", encoding="utf-8-sig")
    filas = "\n".join(fila(r) for r in cat.itertuples())
    notas = "\n".join(f"<details><summary>{html.escape(t)}</summary><p>{html.escape(x)}</p></details>" for t, x in NOTAS)
    pagina = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Estadísticas mineras del Perú: datos</title>
<meta name="description" content="Series de producción, inversión, empleo, exportaciones, recaudación, transferencias y catastro minero del Perú en CSV completos.">
<style>{CSS}</style></head><body><main>
<h1>Estadísticas mineras del Perú</h1>
<p class="lead">Series completas en CSV, listas para análisis. Actualizado el {date.today().isoformat()}.</p>
<p class="aviso">Recopilación de elaboración propia a partir de fuentes públicas (MINEM, BCRP, MEF, SUNAT, INGEMMET). No es una publicación oficial. Cita siempre la fuente indicada en cada archivo.</p>
<p><a class="btn" href="tablero/">Abrir el tablero interactivo</a> &nbsp;Precios, exportaciones, producción, inversión, empleo, canon y recaudación, con filtros.</p>
<h2>Descargas</h2>
<p>Qué significa cada columna, su unidad y sus advertencias: <a href="descargas/diccionario_columnas.csv" download>diccionario_columnas.csv</a> (para personas) y <a href="descargas/diccionario.json" download>diccionario.json</a> (para programas y chatbots).</p>
<table><thead><tr><th>Archivo</th><th>Filas</th><th>Tamaño</th><th></th></tr></thead><tbody>
{filas}
</tbody></table>
<p class="fuente">Los CSV usan UTF-8 con marca de orden de bytes para que Excel abra bien las tildes. Los archivos de más de {LIMITE_MB} MB se descargan desde la página de <a href="https://github.com/{REPO}/releases">Releases</a> del repositorio.</p>
<h2>Antes de usar los datos</h2>
{notas}
<h2>Citar y reportar errores</h2>
<p>Cita a cada fuente (INGEMMET exige citarlo como titular de los derechos de propiedad intelectual del catastro). Si encuentras un error, abre un <a href="https://github.com/{REPO}/issues">issue</a>.</p>
</main></body></html>
"""
    (PORTAL / "index.html").write_text(pagina, encoding="utf-8", newline="\n")
    (PORTAL / ".nojekyll").write_text("", encoding="utf-8")
    (PORTAL / ".gitignore").write_text("descargas/transferencias_mineras_mef.csv\ndescargas/recaudacion_sunat_a22.csv\ndescargas/produccion_metalica_mensual.csv\n__pycache__/\n",
                                       encoding="utf-8", newline="\n")
    (PORTAL / "README.md").write_text(
        f"# Estadísticas mineras del Perú: datos\n\nSeries completas en CSV a partir de fuentes públicas "
        f"(MINEM, BCRP, MEF, SUNAT, INGEMMET).\n\n- Sitio con las descargas y las notas de uso: https://{REPO.split('/')[0].lower()}.github.io/{REPO.split('/')[1]}/\n"
        f"- Tablero interactivo: https://{REPO.split('/')[0].lower()}.github.io/{REPO.split('/')[1]}/tablero/\n"
        f"- Los archivos de más de {LIMITE_MB} MB están en [Releases](https://github.com/{REPO}/releases).\n"
        f"- `descargas/catalogo.csv` describe cada archivo, su fuente y su fecha de corte.\n\n"
        "Recopilación de elaboración propia; no es una publicación oficial. Cada fuente tiene sus propias condiciones de uso: cítala.\n",
        encoding="utf-8", newline="\n")
    print("portal generado:", (PORTAL / "index.html").stat().st_size, "bytes; etiqueta del release:", ETIQUETA)


if __name__ == "__main__":
    main()
