"""Genera index.html y README.md del sitio a partir de descargas/catalogo.csv.

Uso (desde la raíz del repositorio del portal, es decir la carpeta portal/ del proyecto):
    python herramientas/sitio.py

Los archivos de más de 25 MB no van en el sitio: se enlazan desde un Release de GitHub.
"""
import html
from datetime import date, datetime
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
    ("Producción: filas repetidas", "En 2004, 2009, 2011, 2013, 2017 y 2018 hay 360 combinaciones de mes, mineral, etapa, proceso, titular y unidad que aparecen más de una vez. En todas, las filas repetidas valen 0 (o la misma cifra 0): no duplican producción. Sumar es seguro; no hace falta borrar nada. En unidades con varias cooperativas (por ejemplo Ananea) cada titular es una fila distinta y válida."),
    ("Producción: años y series", "La producción mensual por titular cubre 2001 a {PROD_HASTA}. Cada año viene de un archivo distinto de MINEM, con encabezados y unidades escritas de formas distintas (se unificaron); de 2001 a 2019 MINEM publica un Excel por mineral y de 2001 a 2022 los archivos no traen fecha de corte. El hierro de 2001 a 2013 está en TLF (toneladas largas finas, 1 TLF = 1.016047 TMF): conviértelo antes de compararlo con años posteriores. La serie nacional anual 1901-2022 viene de los Anuarios Estadísticos de Minería, sin detalle por titular; ahí el oro y la plata van en kilos. El oro de 2001-2004 y 2015-2019 trae aparte la estimación de productores artesanales por región (archivo de oro artesanal); de 2012 en adelante el oro y la plata por titular no coinciden del todo con la serie nacional revisada (ver el diccionario)."),
    ("Unidades", "Se guardan como vienen: TMF, gramos finos (oro) y kilos finos (plata). La recaudación de SUNAT (A22) está en soles; el Excel original la muestra en miles porque su formato divide el valor entre mil."),
    ("Inversión", "La serie cambia de fuente en abril de 2009: hasta marzo de 2009 son declaraciones trimestrales de inversiones mayores a US$100,000. El archivo llega hasta {INV_HASTA}. Hay 115 filas con monto negativo (por ejemplo, planta de beneficio en Ica, mayo de 2019: −US$ 84.5 millones), sobre todo en 2012, 2017 y 2019. MINEM no explica su origen (parecen correcciones de meses anteriores), pero sus Anuarios Mineros las incluyen: el total anual del archivo, con los negativos dentro, coincide con la serie 2015-2024 del Anuario Minero 2024 (2015: 6,870; 2016: 3,334; 2017: 3,975; 2018: 4,955; 2019: 5,903; 2020: 4,309; 2021: 5,155; 2022: 5,244; 2023: 4,936 millones de US$) y con la de los anuarios anteriores para 2011-2014. Si las quitas, el total sube (2012: 7,690 en lugar de 7,498). 2024 aparece como 5,002 en el anuario (preliminar) y 5,011 aquí, por una revisión posterior. Déjalas dentro al sumar."),
    ("Exportaciones y precios (BCRP)", "Son precios de exportación, no cotizaciones LME ni LBMA. Frente al boletín de agosto de 2025, el valor total de exportaciones mineras de enero a julio de 2025 es 4.4% mayor (plomo 30%); lo probable es que sean revisiones posteriores, pero no está confirmado."),
    ("Transferencias (MEF)", "Filtra grupo = RECURSOS AUTORIZADOS para los montos oficiales; hay además intereses y rebajas. FOCAM y el canon gasífero están marcados con es_minero = 0 porque son de gas. La vigencia de minas aparece solo desde 2024."),
    ("RUC de los titulares", "Los RUC se asignaron comparando nombres con el padrón reducido de SUNAT, solo cuando hubo un único candidato activo (niveles 1 y 2). Es una aproximación, no un dato oficial: revisa cruce_nombre_ruc.csv. Los titulares sin coincidencia quedan sin RUC."),
    ("Catastro", "Solo atributos de las zonas 17, 18 y 19 (sin geometría). Hay unos 13,700 derechos con fechas imposibles, derechos sin titular y ubicaciones múltiples separadas por \" / \"; se dejaron tal cual. La hectárea de cada derecho (HASDATUM) viene en notación científica (2.00000000000e+002 = 200 ha) y las fechas de denuncio como 20251230 (aaaammdd); Excel las muestra raras. Sumar las hectáreas de todos los derechos no da la superficie ocupada, porque los derechos se superponen."),
    ("Nombres de personas", "Los titulares que son personas naturales aparecen tal como los publica cada fuente; no se agregó ningún otro dato sobre ellas."),
    ("Actualización automática", "Cada semana un proceso automático revisa BCRP y MEF y actualiza sus archivos y el tablero si hubo cambios. Los datos de MINEM, SUNAT e INGEMMET se cargan a mano. Cada fila de los archivos de BCRP y MEF trae su fecha de descarga y, en MEF, la fecha de publicación del archivo de origen."),
    ("Licencia y reutilización", "Puedes copiar y usar los archivos, también con fines comerciales, citando la fuente original de cada dato y a este centro, e indicando si los modificaste (equivale a CC BY 4.0 sobre lo que aporta esta recopilación). Los datos originales conservan las condiciones de sus entidades: INGEMMET exige citarlo; de MINEM, MEF, SUNAT, SENACE y OEFA no se encontró licencia explícita. El código es MIT. Detalle en LICENCIA-DATOS.md del repositorio."),
    ("Qué es esto", "Es una recopilación de elaboración propia a partir de fuentes públicas. No es una publicación oficial de ninguna de las entidades citadas. Los errores de transformación son nuestros."),
]

CSS = """
/* misma lógica que el tablero: una fila fija con pestañas en lugar de un scroll largo */
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.tabs.chicas{margin:2px 0 4px}
.panel{display:flex;flex-direction:column;gap:12px}
.panel[hidden],.grupo[hidden]{display:none}
.arch .nombre{color:var(--s1)}[data-tema=oscuro] .arch .nombre{color:var(--ink)}
.grupo-t{margin:4px 2px 8px;font-size:.95rem}
.cuerpo{padding-top:12px}
@media (max-width:760px){.pagbar{padding:8px 12px}}
.cob{width:100%;height:auto;display:block}.cob-g{stroke:var(--grid);stroke-width:1}.cob-t,.cob-r{font:11px var(--mono);fill:var(--ink2)}.cob-n{font:12px system-ui,sans-serif;fill:var(--ink)}.cob-c{fill:var(--s1)}.cob-c:hover{fill:var(--s2)}
.lead{margin:0 0 10px;color:var(--ink2)}
.aviso{margin:0;padding:11px 14px;background:var(--raised);border:1px solid var(--line);border-radius:12px;font-size:.84rem;color:var(--ink2)}
.medida-grid{display:grid;grid-template-columns:minmax(200px,1.4fr) repeat(2,minmax(110px,.6fr)) minmax(190px,1fr);gap:14px;align-items:end}
.medida-grid .field select{width:100%}
select{border-color:color-mix(in srgb,var(--sub) 45%,var(--line))}
.dep{position:relative}
.dep>summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:.86rem;color:var(--ink);font-family:inherit;text-transform:none;letter-spacing:0;font-weight:400}
.dep>summary::-webkit-details-marker{display:none}
.dep[open]>summary{border-color:var(--axis)}
.dep-lista{position:absolute;z-index:9;left:0;right:0;top:calc(100% + 4px);max-height:260px;overflow:auto;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.14);padding:6px;font-family:inherit;text-transform:none;letter-spacing:0}
.dep-lista label{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:6px;font-size:.84rem;color:var(--ink);cursor:pointer}
.dep-lista label:hover{background:var(--hover)}
.dep-lista .limpiar{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:6px 8px 8px;margin-bottom:4px;color:var(--link);font:inherit;font-size:.8rem;cursor:pointer}
.medida-pie{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.medida-pie b{font-family:var(--mono);font-size:.9rem;font-weight:600}
.medida-pie .btn-negro{border:0;cursor:pointer}
.medida-pie .btn-negro:disabled{opacity:.4;cursor:not-allowed}
#med-msg{margin:10px 0 0;color:var(--ink2);font-size:.8rem;min-height:1.2em}
.arch{display:flex;flex-direction:column;gap:10px;justify-content:space-between;height:100%;padding:14px 16px}
.arch .nombre{font-family:var(--mono);font-size:.8rem;font-weight:600;word-break:break-all}
.arch p{margin:4px 0 0;font-size:.84rem}
.fuente{color:var(--ink2);font-size:.76rem;margin-top:4px}
.chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.chip-i{font-family:var(--mono);font-size:.7rem;color:var(--ink2);border:1px solid var(--line);background:var(--raised);border-radius:999px;padding:2px 9px}
.acciones{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.btn{display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:9px;text-decoration:none;white-space:nowrap;font:inherit;font-size:.8rem;cursor:pointer}
.btn:hover{background:var(--hover)}
.btn.neg{background:var(--negro);color:var(--sobre-negro);border-color:var(--negro)}
.btn svg{width:14px;height:14px}
.grupo-t{margin:14px 2px 2px}
.listado{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.listado .dentro{padding:0}
@media (max-width:1100px){.listado{grid-template-columns:minmax(0,1fr)}.medida-grid{grid-template-columns:1fr 1fr}}
@media (max-width:560px){.medida-grid{grid-template-columns:1fr}}
details.nota{border:1px solid var(--line);border-radius:10px;padding:9px 14px;margin:6px 0;background:var(--surface)}
details.nota summary{cursor:pointer;font-weight:600;font-size:.88rem}
details.nota p{margin:8px 0 2px;color:var(--ink2);font-size:.84rem}
.notas-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px;align-items:start}
@media (max-width:900px){.notas-grid{grid-template-columns:minmax(0,1fr)}}
/* marco idéntico al del tablero en pantallas anchas: la página llena la ventana y cada pestaña reparte el alto entre sus bloques */
@media (min-width:1180px) and (min-height:560px){
  body{padding:8px}
  .app{height:calc(100vh - 16px);min-height:0;border-radius:14px}
  .principal{min-height:0;overflow:hidden}
  .pagbar{flex:none;padding:4px 14px;gap:4px 14px;align-items:center}
  .tabs button{padding:3px 12px}
  .cuerpo{flex:1;min-height:0;overflow:hidden;padding:8px 10px;display:flex;flex-direction:column}
  .panel{flex:1;min-height:0;gap:8px;overflow:hidden}
  .panel>.sub,.panel>.tabs{flex:none}
  .card{padding:3px;border-radius:13px;min-height:0}
  .card-head{padding:2px 6px 3px 10px;flex:none}
  .card>.dentro{padding:6px 10px 8px;border-radius:10px;min-height:0;flex:1;overflow:auto}
  .aviso{flex:none;padding:5px 12px;font-size:.78rem;border-radius:10px}
  /* descarga a medida: formulario compacto arriba, cobertura llenando el resto */
  #medida{flex:none}
  #medida .sub{margin:0 0 6px}
  .medida-pie{margin-top:8px;padding-top:8px}
  #med-msg{margin:4px 0 0}
  .panel[data-p=descarga]>.card:last-child{flex:1}
  .panel[data-p=descarga]>.card:last-child>.dentro{display:flex;flex-direction:column;overflow:hidden}
  .panel[data-p=descarga]>.card:last-child .sub{flex:none;margin:0 0 4px;font-size:.74rem}
  .cob{flex:1;min-height:0;height:100%}
  /* series listas y archivos por tema: tarjetas en tres columnas que se reparten el alto */
  .listado{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;grid-auto-rows:minmax(0,1fr)}
  .panel[data-p=series]{display:flex}.panel[data-p=series]>.listado{flex:1;min-height:0}
  .panel[data-p=temas]{display:flex}
  .grupo{flex:1;min-height:0;display:flex;flex-direction:column}
  .grupo .listado{flex:1;min-height:0;overflow-y:auto;grid-auto-rows:minmax(min-content,auto);align-content:start}
  .grupo-t{margin:0 2px 6px;font-size:.84rem;flex:none}
  .listado .card{overflow:hidden}
  .arch{padding:10px 12px;gap:8px}
  .arch p{font-size:.8rem}
  .notas-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .panel[data-p=notas]{overflow-y:auto}
  footer{display:none}
}
.btn.neg,.btn-negro{background:var(--negro);color:var(--sobre-negro);border-color:var(--negro)}
.btn.neg:hover,.btn-negro:hover{opacity:.9}
"""

GRUPOS = [
    ("Producción minera", "Producción", ["produccion_metalica_mensual.csv", "produccion_oro_artesanal_region.csv", "produccion_metalica_nacional_anual.csv", "extraccion_no_metalica_carbonifera.csv"]),
    ("Actividad: inversión y empleo", "Inversión y empleo", ["inversion_minera.csv", "empleo_minero.csv", "empleo_minero_procedencia_2025.csv"]),
    ("Mercado (BCRP)", "Mercado", ["exportaciones_mineras_bcrp.csv", "precios_exportacion_bcrp.csv"]),
    ("Ingresos del Estado", "Ingresos del Estado", ["transferencias_mineras_mef.csv", "recaudacion_sunat_a22.csv"]),
    ("Catastro y empresas", "Catastro y empresas", ["catastro_minero_atributos.csv", "empresas_mineras.csv", "cruce_nombre_ruc.csv"]),
    ("Proyectos, empleo y contexto del sector (Boletín Estadístico Minero)", "Boletín Estadístico Minero", ["cartera_proyectos_inversion.csv", "cartera_proyectos_exploracion.csv", "bem_empleo_empleador_genero.csv", "bem_empleo_departamento_genero.csv", "accidentes_mortales_mineria.csv", "bem_macroeconomicas.csv", "bem_cotizaciones_metales.csv", "bem_inversion_empresa.csv", "exportaciones_peru_estructura.csv", "petitorios_y_titulos_ingemmet.csv", "actividad_minera_situacion.csv", "areas_restringidas_mineria.csv"]),
    ("Anuarios Mineros y USGS: destino de exportaciones, reservas mundiales y desarrollo sostenible", "Anuarios y USGS", ["destino_exportaciones_anuarios.csv", "usgs_produccion_y_reservas_mundiales.csv", "desarrollo_sostenible_mineria.csv", "desarrollo_sostenible_region.csv", "reservas_metalicas_dac_nacional.csv", "reservas_metalicas_dac_departamento_2024.csv"]),
    ("Ambiental (SENACE y OEFA)", "Ambiental", ["certificaciones_aprobadas_senace.csv", "certificaciones_ambientales_mineria_senace.csv", "sanciones_ambientales_mineria_oefa.csv"]),
    ("Referencia", "Referencia", ["fuentes_y_cortes.csv"]),
]

ICONO_TABLERO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>'
ICONO_DESCARGA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>'
LOGO = '<img src="logo-cee.png" alt="" width="131" height="36">'
SCRIPT_TEMA = """<script>(function(){var r=document.documentElement,b=document.getElementById('tema');
function p(){b.textContent=r.dataset.tema==='claro'?'Tema oscuro':'Tema claro'}
b.onclick=function(){r.dataset.tema=r.dataset.tema==='claro'?'oscuro':'claro';try{localStorage.setItem('tema2',r.dataset.tema)}catch(e){}p()};p()})()</script>"""


SCRIPT_PESTANAS = """<script>(function(){
var $=function(s,r){return [].slice.call((r||document).querySelectorAll(s))},raiz=document.documentElement;
function altoBarra(){var b=document.querySelector('.barra');if(b)raiz.style.setProperty('--alto-barra',b.offsetHeight+'px')}
altoBarra();addEventListener('resize',altoBarra);
var tabs=$('#pestanas button'),paneles=$('.panel');
function ir(id,sinHash){var ok=tabs.some(function(b){return b.dataset.p===id});if(!ok)id='descarga';
tabs.forEach(function(b){b.setAttribute('aria-selected',String(b.dataset.p===id))});
paneles.forEach(function(p){p.hidden=p.dataset.p!==id});
if(!sinHash)history.replaceState(null,'','#'+id);}
tabs.forEach(function(b){b.onclick=function(){ir(b.dataset.p);scrollTo({top:0})}});
var g=$('#grupos button');
g.forEach(function(b){b.onclick=function(){g.forEach(function(x){x.setAttribute('aria-selected',String(x===b))});$('.grupo').forEach(function(d){d.hidden=d.dataset.g!==b.dataset.g})}});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-filtrar]'))ir('descarga',true)},true);
ir(location.hash.slice(1),true);
})()</script>"""


MESES_TEXTO = "enero febrero marzo abril mayo junio julio agosto setiembre octubre noviembre diciembre".split()


def hasta_texto(bloque):
    """'setiembre de 2026' desde tablero/datos.json (produccion.ultimo_mes / inversion.ultimo_mes)."""
    import json
    d = json.loads((PORTAL / "tablero" / "datos.json").read_text(encoding="utf-8"))
    anio, mes = d[bloque]["ultimo_mes"].split("-")
    return f"{MESES_TEXTO[int(mes) - 1]} de {anio}"


def tarjeta(r, filtrable):
    mb = float(r.megabytes)
    enlace = (f"https://github.com/{REPO}/releases/download/{ETIQUETA}/{r.archivo}" if mb > LIMITE_MB
              else f"descargas/{r.archivo}")
    corte = (f"{r.corte_mas_reciente}" if r.corte_mas_antiguo == r.corte_mas_reciente
             else f"{r.corte_mas_antiguo} a {r.corte_mas_reciente}") if isinstance(r.corte_mas_reciente, str)         else "sin fecha de corte en la fuente"
    tam = f"{mb:.1f} MB" if mb >= 1 else f"{max(1, round(mb * 1024))} KB"
    filtrar = (f"<button class='btn' type='button' data-filtrar='{html.escape(r.archivo)}'>Filtrar por año y departamento</button>"
               if filtrable else "")
    return (f"<div class='card'><div class='dentro'><div class='arch'><div><div class='nombre'>{html.escape(r.archivo)}</div>"
            f"<p>{html.escape(r.descripcion)}</p>"
            f"<div class='fuente'>Fuente: {html.escape(r.fuente)}. Corte: {html.escape(corte)}</div></div>"
            f"<div><div class='chips'><span class='chip-i'>{int(r.filas):,} filas</span><span class='chip-i'>{tam}</span></div>"
            f"<div class='acciones' style='margin-top:10px'><a class='btn neg' href='{html.escape(enlace)}' download>{ICONO_DESCARGA}Descargar completo</a>{filtrar}</div></div>"
            f"</div></div></div>")


def tarjetas_series():
    """Series armonizadas (descargas/series/catalogo_series.csv, lo genera scripts/generar_series_armonizadas.py)."""
    ruta = PORTAL / "descargas" / "series" / "catalogo_series.csv"
    if not ruta.is_file():
        return ""
    cat = pd.read_csv(ruta, encoding="utf-8-sig")
    t = []
    for r in cat.itertuples():
        t.append(f"<div class='card'><div class='dentro'><div class='arch'><div><div class='nombre'>{html.escape(r.archivo)}</div>"
                 f"<p><b>{html.escape(r.titulo)}</b>. {html.escape(r.descripcion)}</p>"
                 f"<div class='fuente'>Periodo: {html.escape(r.periodo)}. Origen: {html.escape(r.origen)}</div></div>"
                 f"<div><div class='chips'><span class='chip-i'>{int(r.filas):,} filas</span></div>"
                 f"<div class='acciones' style='margin-top:10px'><a class='btn neg' href='descargas/series/{html.escape(r.archivo)}' download>{ICONO_DESCARGA}Descargar</a></div></div>"
                 f"</div></div></div>")
    return ("<p class='sub' style='margin:0 2px 2px'>Calculadas desde los CSV crudos de la pestaña «Archivos por tema», que se conservan sin cambios. Una unidad por serie y una columna <code>quiebre</code> que avisa dónde cambia el método o la unidad.</p>"
            f"<div class='listado'>{''.join(t)}</div>")


def grafico_cobertura(indice):
    """SVG estático: una fila por tema, una celda por año; el tono indica cuántos meses del año traen datos."""
    import json as _j
    filas = [(t["titulo"], t["anios"]) for t in indice]
    todos = [int(a) for _, an in filas for a in an if a.isdigit()]
    a0, a1 = min(todos), max(todos)
    W, izq, alto, sep = 1000, 330, 16, 9
    ancho = (W - izq - 10) / (a1 - a0 + 1)
    H = 28 + len(filas) * (alto + sep) + 8
    o = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Cobertura de cada tema por año, de {a0} a {a1}" class="cob">']
    for y in range(a0 - a0 % 25 + 25 if a0 % 25 else a0, a1 + 1, 25):
        x = izq + (y - a0) * ancho
        o.append(f'<line x1="{x:.1f}" x2="{x:.1f}" y1="18" y2="{H-6}" class="cob-g"/><text x="{x:.1f}" y="12" text-anchor="middle" class="cob-t">{y}</text>')
    for i, (titulo, an) in enumerate(filas):
        y = 24 + i * (alto + sep)
        ys = sorted(int(a) for a in an if a.isdigit())
        o.append(f'<text x="{izq-10}" y="{y+alto/2+4}" text-anchor="end" class="cob-n">{html.escape(titulo)} <tspan class="cob-r" dx="6">{ys[0]}–{ys[-1]}</tspan></text>')
        for a in ys:
            d = an[str(a)]
            m = d.get("m")
            parcial = m is not None and m < 12
            op = 1 if not parcial else 0.35 + 0.65 * m / 12
            tip = f"{titulo}, {a}: {d['n'] and sum(d['n'].values()):,} filas" + (f", {m} de 12 meses" if m is not None else "")
            o.append(f'<rect x="{izq+(a-a0)*ancho:.1f}" y="{y}" width="{ancho+0.4:.1f}" height="{alto}" class="cob-c" fill-opacity="{op:.2f}"><title>{html.escape(tip)}</title></rect>')
    o.append('</svg>')
    return "".join(o)


def main():
    cat = pd.read_csv(PORTAL / "descargas" / "catalogo.csv", encoding="utf-8-sig")
    import partes
    indice_partes = partes.generar()
    filtrables = {t["archivo"] for t in indice_partes}
    cobertura = grafico_cobertura(indice_partes)
    por = {r.archivo: r for r in cat.itertuples()}
    bloques = []
    pills = []
    for k, (titulo, corto, archivos) in enumerate(GRUPOS):
        tarj = "\n".join(tarjeta(por[a], a in filtrables) for a in archivos if a in por)
        n = sum(a in por for a in archivos)
        bloques.append(f"<div class='grupo' data-g='{k}'{' hidden' if k else ''}><h3 class='grupo-t'>{html.escape(titulo)}</h3><div class='listado'>{tarj}</div></div>")
        pills.append(f"<button type='button' role='tab' data-g='{k}' aria-selected='{'true' if k == 0 else 'false'}'>{html.escape(corto)} <span class='n'>{n}</span></button>")
    filas_series = tarjetas_series()
    filas_temas = f"<div class='tabs chicas' role='tablist' aria-label='Tema de los archivos' id='grupos'>{''.join(pills)}</div>" + chr(10).join(bloques)
    notas_txt = [(t, x.replace("{PROD_HASTA}", hasta_texto("produccion")).replace("{INV_HASTA}", hasta_texto("inversion"))) for t, x in NOTAS]
    notas = "\n".join(f"<details class='nota'><summary>{html.escape(t)}</summary><p>{html.escape(x)}</p></details>" for t, x in notas_txt)
    pagina = f"""<!doctype html>
<html lang="es" data-tema="claro"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Descargas y notas · Minería del Perú</title>
<meta name="description" content="Series de producción, inversión, empleo, exportaciones, recaudación, transferencias y catastro minero del Perú en CSV completos.">
<script>try{{document.documentElement.dataset.tema=localStorage.getItem('tema2')||'claro'}}catch(e){{}}</script>
<link rel="icon" href="favicon.ico" sizes="any"><link rel="icon" type="image/png" href="logo.png"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="stylesheet" href="estilo.css?v={datetime.now():%Y%m%d%H%M}">
<style>{CSS}</style></head><body>
<div class="app">
<header class="barra">
<a class="equipo" href="./"><span class="logo" aria-hidden="true">{LOGO}</span><div><small>Estadísticas públicas</small><strong>Minería del Perú</strong></div></a>
<nav class="menu" aria-label="Páginas"><a href="tablero/">{ICONO_TABLERO}Tablero</a><a href="./" aria-current="page">{ICONO_DESCARGA}Descargas y notas</a></nav>
<nav class="sub-menu" role="tablist" aria-label="Secciones de la página" id="pestanas">
<button type="button" role="tab" data-p="descarga" aria-selected="true">Descarga a medida</button>
<button type="button" role="tab" data-p="series" aria-selected="false">Series listas</button>
<button type="button" role="tab" data-p="temas" aria-selected="false">Archivos por tema</button>
<button type="button" role="tab" data-p="notas" aria-selected="false">Notas y citas</button>
</nav>
<button class="chip" id="tema" type="button" aria-label="Cambiar entre tema claro y oscuro">Tema</button>
</header>
<section class="principal">
<h2 class="sr">Descargas y notas</h2>
<div class="filtros-bar pagbar"><span class="corte">CSV completos · actualizado el {date.today().isoformat()}</span></div>
<div class="cuerpo">
<section class="panel" data-p="descarga" role="tabpanel">
<p class="aviso">Recopilación de elaboración propia a partir de fuentes públicas (MINEM, BCRP, MEF, SUNAT, INGEMMET). No es una publicación oficial. Cita siempre la fuente indicada en cada archivo.</p>
<div class="card" id="medida"><div class="card-head"><h3>Descarga a medida</h3></div><div class="dentro">
<p class="sub">Elige el tema, los años y, si el tema los tiene, los departamentos. El archivo se arma en tu navegador y trae las mismas columnas que el completo.</p>
<div class="medida-grid">
<label class="field">Tema<select id="med-tema"></select></label>
<label class="field">Desde<select id="med-de"></select></label>
<label class="field">Hasta<select id="med-a"></select></label>
<div class="field" id="med-dep-caja">Departamentos
<details class="dep"><summary><span>Elegir <span id="med-dep-n"></span></span><span aria-hidden="true">▾</span></summary>
<div class="dep-lista"><button type="button" class="limpiar" id="med-todos">Quitar selección (todos)</button><div id="med-deps"></div></div></details></div>
</div>
<div class="medida-pie"><b id="med-res">…</b><button class="btn-negro" id="med-ir" type="button">{ICONO_DESCARGA}Descargar CSV filtrado</button></div>
<p id="med-msg" role="status"></p>
</div></div>
<div class="card"><div class="card-head"><h3>Cobertura en el tiempo</h3></div><div class="dentro">
<p class="sub">Qué años trae cada tema. Tono pleno: el año tiene los 12 meses; tono claro: año incompleto (el último o uno con huecos). Pasa el cursor sobre un año para ver sus filas y meses. El catastro, las empresas y el cruce de RUC son fotografías actuales, sin serie.</p>
{cobertura}
</div></div>
</section>
<section class="panel" data-p="series" role="tabpanel" hidden>
{filas_series}
</section>
<section class="panel" data-p="temas" role="tabpanel" hidden>
<p class="sub" style="margin:0 2px">Qué significa cada columna, su unidad y sus advertencias: <a href="descargas/diccionario_columnas.csv" download>diccionario_columnas.csv</a> (para personas) y <a href="descargas/diccionario.json" download>diccionario.json</a> (para programas y chatbots). Los CSV usan UTF-8 con marca de orden de bytes para que Excel abra bien las tildes; los de más de {LIMITE_MB} MB se bajan desde <a href="https://github.com/{REPO}/releases">Releases</a>.</p>
{filas_temas}
</section>
<section class="panel" data-p="notas" role="tabpanel" hidden>
<div class="card"><div class="card-head"><h3>Antes de usar los datos</h3></div><div class="dentro">
<div class="notas-grid">{notas}</div>
</div></div>
<div class="card"><div class="card-head"><h3>Citar y reportar errores</h3></div><div class="dentro">
<p class="sub" style="margin:0">Cita a cada fuente (INGEMMET exige citarlo como titular de los derechos de propiedad intelectual del catastro). Si encuentras un error, abre un <a href="https://github.com/{REPO}/issues">issue</a>.</p>
</div></div>
</section>
</div>
<footer>Elaboración propia a partir de fuentes públicas; no es una publicación oficial.</footer>
</section></div>
{SCRIPT_TEMA}
{SCRIPT_PESTANAS}
<script src="descargar.js?v={datetime.now():%Y%m%d%H%M}"></script>
</body></html>
"""
    (PORTAL / "index.html").write_text(pagina, encoding="utf-8", newline="\n")
    (PORTAL / ".nojekyll").write_text("", encoding="utf-8")
    (PORTAL / ".gitignore").write_text("descargas/transferencias_mineras_mef.csv\ndescargas/recaudacion_sunat_a22.csv\ndescargas/produccion_metalica_mensual.csv\n__pycache__/\npt.json\npt_full.log\nherramientas/_ultima_prueba.json\n",
                                       encoding="utf-8", newline="\n")
    (PORTAL / "README.md").write_text(
        f"# Estadísticas mineras del Perú: datos\n\nSeries completas en CSV a partir de fuentes públicas "
        f"(MINEM, BCRP, MEF, SUNAT, INGEMMET).\n\n- Sitio con las descargas y las notas de uso: https://{REPO.split('/')[0].lower()}.github.io/{REPO.split('/')[1]}/\n"
        f"- Tablero interactivo: https://{REPO.split('/')[0].lower()}.github.io/{REPO.split('/')[1]}/tablero/\n"
        f"- Los archivos de más de {LIMITE_MB} MB están en [Releases](https://github.com/{REPO}/releases).\n"
        f"- `descargas/catalogo.csv` describe cada archivo, su fuente y su fecha de corte.\n\n"
        "Recopilación de elaboración propia; no es una publicación oficial. Cada fuente tiene sus propias condiciones de uso: cítala. El código es MIT ([LICENSE](LICENSE)); la recopilación de datos se reutiliza citando la fuente y a este centro ([LICENCIA-DATOS.md](LICENCIA-DATOS.md)).\n",
        encoding="utf-8", newline="\n")
    print("portal generado:", (PORTAL / "index.html").stat().st_size, "bytes; etiqueta del release:", ETIQUETA)


if __name__ == "__main__":
    main()
