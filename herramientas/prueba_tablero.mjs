// Prueba automática de la interfaz del tablero (Edge o Chrome sin pantalla, protocolo de depuración).
// Uso:  node herramientas/prueba_tablero.mjs [--rapido] [--salida archivo.json]
// Hace tres cosas y escribe un JSON con el resultado:
//   1. barrido: recorre secciones, vistas, minerales, departamentos y años; falla si aparece NaN/undefined/Infinity,
//      un error de JavaScript, un gráfico vacío o un desborde horizontal.
//   2. responsivo: abre cada sección a 390, 768, 1024 y 1280 px y busca desbordes y errores.
//   3. kpis: guarda los indicadores que muestra el tablero (para compararlos con los CSV en probar.py).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const RAPIDO = args.includes('--rapido');
const SIN_BARRIDO = args.includes('--sin-barrido');
const SALIDA = args.includes('--salida') ? args[args.indexOf('--salida') + 1] : null;
const esperar = ms => new Promise(r => setTimeout(r, ms));

const candidatos = [process.env.NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
const NAV = candidatos.find(p => fs.existsSync(p));
if (!NAV) { console.error('No encontré Edge ni Chrome. Define NAVEGADOR con la ruta del ejecutable.'); process.exit(2); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.csv': 'text/csv', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const PUERTO = 9400 + Math.floor(Math.random() * 500);
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'prueba-tablero-'));
const SIN_SANDBOX = process.env.CI ? ['--no-sandbox'] : []; // en los runners de GitHub el sandbox de Chrome suele estar bloqueado
const proc = spawn(NAV, ['--headless=new', '--disable-gpu', '--no-first-run', ...SIN_SANDBOX, `--remote-debugging-port=${PUERTO}`, `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
let tabs;
for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json(); if (tabs.length) break; } catch { /* aún no abre */ } await esperar(250); }
if (!tabs) { console.error('El navegador no abrió el puerto de depuración.'); proc.kill(); process.exit(2); }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); const erroresPagina = [];
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result ?? d.error); pend.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') erroresPagina.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') erroresPagina.push(d.params.args.map(a => a.value).join(' '));
};
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await cmd('Runtime.enable'); await cmd('Page.enable');
const evaluar = async expression => {
  const r = await cmd('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const abrir = async (ancho, alto, url) => {
  await cmd('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700 });
  await cmd('Page.navigate', { url }); await esperar(1500);
  for (let i = 0; i < 80; i++) { if (await evaluar("document.querySelectorAll('#tabs button').length>0 && document.querySelectorAll('#paneles .card').length>0").catch(() => false)) break; await esperar(250); }
  await esperar(600);
};

// ---- código que corre dentro de la página ----
const NOMBRES = "{panorama:'panorama',mercado:'mercado',produccion:'producción',extraccion:'extracción',inversion:'inversión',proyectos:'proyectos',canon:'canon',catastro:'catastro',empresas:'empresas'}";
const COMUN = `
const esp=ms=>new Promise(r=>setTimeout(r,ms));
const NOMS=${NOMBRES};
const selects=()=>[...document.querySelectorAll('#filtros select')];
const byLabel=re=>selects().find(s=>re.test(s.closest('label')?.textContent||''));
async function poner(re,val){const s=byLabel(re);if(!s)return false;const o=[...s.options].find(o=>o.value===val||o.textContent.trim().startsWith(val));if(!o)return false;s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));await esp(120);return true}
async function irA(s){const btn=[...document.querySelectorAll('#tabs button')].find(b=>b.textContent.trim().toLowerCase().startsWith(NOMS[s]));if(!btn)return false;btn.click();await esp(500);return true}
const vistas=()=>[...document.querySelectorAll('#filtros .int-tabs button, .principal .int-tabs button')].filter(b=>b.offsetParent!==null);
`;

const BARRIDO = (rapido) => `(async()=>{${COMUN}
const secs=Object.keys(NOMS), bad=/NaN|undefined|Infinity|\\[object|\\bnull\\b/;
let vacios=0;const res=[],errs=[];addEventListener('error',e=>{if(!/ResizeObserver/.test(e.message))errs.push(String(e.message))});addEventListener('unhandledrejection',e=>errs.push('rej '+(e.reason&&e.reason.message||e.reason)));
async function mira(tag){await esp(200);
  const vis=[...document.querySelectorAll('#paneles .card, #ctx .tile, #filtros')].filter(e=>e.offsetParent!==null);
  const txt=vis.map(e=>e.textContent).join(' | ');const m=txt.match(bad);
  const vac=[...document.querySelectorAll('#paneles .vacio')].filter(e=>e.offsetParent!==null&&e.textContent.trim()).map(e=>e.textContent.trim().slice(0,60));
  const ov=document.documentElement.scrollWidth>document.documentElement.clientWidth+1;
  vacios+=vac.length?1:0;
  if(m||ov||errs.length)res.push({tag,mala:m&&txt.slice(Math.max(0,m.index-50),m.index+30),ov,errs:errs.splice(0)});}
const deps=${rapido ? "['Todo el Perú','Pasco','Madre de Dios','Cusco','Lima']" : "['Todo el Perú','Amazonas','Áncash','Apurímac','Arequipa','Ayacucho','Cajamarca','Callao','Cusco','Huancavelica','Huánuco','Ica','Junín','La Libertad','Lambayeque','Lima','Loreto','Madre de Dios','Moquegua','Pasco','Piura','Puno','San Martín','Tacna','Tumbes','Ucayali']"};
const minerales=${rapido ? "['Oro','Zinc']" : "['Oro','Hierro','Estaño','Molibdeno','Plata','Zinc']"}, anios=${rapido ? "['2020']" : "['2025','2020','2015','2010']"};
let n=0;
for(const s of secs){
  if(!await irA(s)){res.push({tag:'sin pestaña '+s});continue}
  const tabs=vistas();
  for(let i=0;i<Math.max(1,tabs.length);i++){
    if(tabs.length)vistas()[i].click();
    await poner(/Departamento/,'Todo el Perú');await poner(/Mineral/,'Cobre');await poner(/Año/,'2026');await mira(s+' v'+i+' base');n++;
    for(const m of minerales){if(await poner(/Mineral/,m)){await mira(s+' v'+i+' mineral='+m);n++}}
    await poner(/Mineral/,'Cobre');
    for(const d of deps){if(await poner(/Departamento/,d)){await mira(s+' v'+i+' dep='+d);n++}}
    await poner(/Departamento/,'Todo el Perú');
    for(const a of anios){if(await poner(/Año/,a)){await mira(s+' v'+i+' año='+a);n++}}
    await poner(/Año/,'2026');
  }
}
return {combinaciones:n,con_mensaje_de_sin_datos:vacios,problemas:res};})()`;

const RESPONSIVO = `(async()=>{${COMUN}
const out=[];const vw=document.documentElement.clientWidth;
for(const s of Object.keys(NOMS)){
  if(!await irA(s)){out.push({s,err:'sin pestaña'});continue}
  const tabs=vistas();
  for(let i=0;i<Math.max(1,tabs.length);i++){
    if(tabs.length){vistas()[i].click();await esp(450)}
    const ov=document.documentElement.scrollWidth>vw+1;
    const fuera=[...document.querySelectorAll('#paneles *, #filtros *, .barra *')].filter(e=>e.offsetParent!==null&&e.getBoundingClientRect().right>vw+1&&!e.closest('.sub-menu,.int-tabs,.tabla,.plot,.legend,.seg,#ctx')&&!(e.closest('details:not([open])')&&e.tagName!=='SUMMARY'&&!e.closest('summary'))&&getComputedStyle(e).position!=='fixed').slice(0,3).map(e=>e.tagName+'.'+String(e.className).slice(0,25)+' "'+(e.textContent||'').trim().slice(0,40)+'" derecha='+Math.round(e.getBoundingClientRect().right)+'/'+vw);
    if(ov||fuera.length)out.push({s,vista:i,ov,fuera});
  }
}
return {vw,problemas:out};})()`;

const KPIS = `(async()=>{${COMUN}
const out={};
const leer=()=>[...document.querySelectorAll('#ctx .tile')].filter(e=>e.offsetParent!==null).map(e=>({l:(e.querySelector('.l')||{}).textContent||'',v:(e.querySelector('.v')||{}).textContent||''}));
await irA('panorama');
for(const a of ['2025','2026']){
  await poner(/Departamento/,'Todo el Perú');await poner(/Mineral/,'Cobre');
  if(await poner(/Año/,a)){await esp(400);out['panorama|Cobre|'+a]=leer()}
}
await irA('canon');await esp(500);
if(await poner(/Año/,'2025')){await esp(400);out['canon|2025']=leer()}
return out;})()`;

const resultado = { navegador: path.basename(NAV), fecha: new Date().toISOString(), rapido: RAPIDO };
const t0 = Date.now();
try {
  await abrir(1400, 900, `${BASE}/tablero/`);
  await cmd('Runtime.evaluate', { expression: 'null' });
  resultado.barrido = SIN_BARRIDO ? { combinaciones: 0, problemas: [] } : await evaluar(BARRIDO(RAPIDO));
  resultado.errores_js = erroresPagina.splice(0);
  await abrir(1400, 900, `${BASE}/tablero/`);
  resultado.kpis = await evaluar(KPIS);
  resultado.responsivo = {};
  for (const [w, h] of [[390, 800], [768, 900], [1024, 768], [1280, 800]]) {
    await abrir(w, h, `${BASE}/tablero/`);
    resultado.responsivo[w] = await evaluar(RESPONSIVO);
  }
  resultado.errores_js.push(...erroresPagina.splice(0));
} catch (e) { resultado.fallo = String(e.message || e); }
resultado.segundos = Math.round((Date.now() - t0) / 1000);

const probs = (resultado.barrido?.problemas?.length || 0) + Object.values(resultado.responsivo || {}).reduce((q, r) => q + r.problemas.length, 0) + (resultado.errores_js?.length || 0) + (resultado.fallo ? 1 : 0);
resultado.total_problemas = probs;
if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify(resultado, null, 1));
console.log(`barrido: ${resultado.barrido?.combinaciones ?? '?'} combinaciones (${resultado.barrido?.con_mensaje_de_sin_datos ?? '?'} muestran un aviso de 'sin datos', normal), ${resultado.barrido?.problemas?.length ?? '?'} con problemas`);
for (const [w, r] of Object.entries(resultado.responsivo || {})) console.log(`responsivo ${w}px: ${r.problemas.length} problemas`);
console.log(`errores de JavaScript: ${resultado.errores_js?.length ?? '?'}${resultado.fallo ? ' · FALLO: ' + resultado.fallo : ''} · ${resultado.segundos}s`);
if (probs) console.log(JSON.stringify([resultado.barrido?.problemas?.slice(0, 8), resultado.errores_js?.slice(0, 5), Object.fromEntries(Object.entries(resultado.responsivo || {}).filter(([, r]) => r.problemas.length).map(([w, r]) => [w, r.problemas.slice(0, 14)]))], null, 1));
ws.close(); proc.kill(); srv.close();
try { fs.rmSync(perfil, { recursive: true, force: true }); } catch { /* en Windows el perfil puede seguir abierto un momento */ }
process.exit(probs ? 1 : 0);
