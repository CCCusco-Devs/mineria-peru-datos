// Descarga a medida: arma un CSV con los años y departamentos elegidos, en el navegador (sin servidor).
// Lee descargas/partes/indice.json y los .csv.gz por año; el archivo resultante es igual al completo, solo con menos filas.
(async function () {
  const $ = id => document.getElementById(id);
  const caja = $('medida');
  if (!caja) return;
  const msg = $('med-msg');
  let indice;
  try { indice = await (await fetch('descargas/partes/indice.json', { cache: 'no-cache' })).json(); }
  catch (e) { caja.hidden = true; return; }
  if (typeof DecompressionStream === 'undefined') { msg.textContent = 'Tu navegador no permite armar filtros aquí; usa los archivos completos de abajo.'; $('med-ir').disabled = true; return; }
  const fmt = n => n.toLocaleString('es-PE');
  const selTema = $('med-tema'), selDe = $('med-de'), selA = $('med-a'), listaDep = $('med-deps'), resumen = $('med-res'), btn = $('med-ir'), cajaDep = $('med-dep-caja');
  indice.forEach((t, i) => selTema.append(new Option(t.titulo, i)));
  let tema, anios;
  const depsDe = t => [...new Set(Object.values(t.anios).flatMap(a => Object.keys(a.n)))].sort((a, b) => a.localeCompare(b, 'es'));
  const elegidos = () => [...listaDep.querySelectorAll('input:checked')].map(i => i.value);
  function cambiaTema() {
    tema = indice[+selTema.value];
    anios = Object.keys(tema.anios).sort();
    [selDe, selA].forEach(s => { s.replaceChildren(...anios.map(a => new Option(a, a))); });
    selDe.value = anios[Math.max(0, anios.length - 10)] && anios.length > 12 ? anios[anios.length - 10] : anios[0];
    selA.value = anios[anios.length - 1];
    const tieneDep = tema.col_dep >= 0;
    cajaDep.hidden = !tieneDep;
    listaDep.replaceChildren();
    if (tieneDep) depsDe(tema).forEach(d => {
      const l = document.createElement('label'), c = document.createElement('input');
      c.type = 'checkbox'; c.value = d; c.onchange = calcula;
      l.append(c, d || '(sin departamento)'); listaDep.append(l);
    });
    calcula();
  }
  function calcula() {
    let de = selDe.value, a = selA.value;
    if (de > a) { [de, a] = [a, de]; }
    const deps = elegidos();
    let filas = 0, kb = 0, nAn = 0;
    anios.filter(x => x >= de && x <= a).forEach(x => {
      const p = tema.anios[x]; nAn++; kb += p.kb;
      filas += deps.length ? deps.reduce((s, d) => s + (p.n[d] || 0), 0) : Object.values(p.n).reduce((s, v) => s + v, 0);
    });
    resumen.textContent = `${fmt(filas)} filas · ${nAn} ${nAn === 1 ? 'año' : 'años'}` + (deps.length ? ` · ${deps.length} ${deps.length === 1 ? 'departamento' : 'departamentos'}` : tema.col_dep >= 0 ? ' · todos los departamentos' : '');
    const grande = filas > 2500000;
    btn.disabled = filas === 0 || grande;
    msg.textContent = filas === 0 ? 'Esa combinación no tiene filas.' : grande ? 'Es una selección muy grande para armarla en el navegador: elige menos años o departamentos, o baja el archivo completo.' : '';
    $('med-dep-n').textContent = deps.length ? `(${deps.length})` : '';
  }
  // separa registros respetando comillas; devuelve [texto del registro, campo n]
  function* registros(texto, col) {
    let i = 0, ini = 0, campo = 0, enComillas = false, valor = '', ocupado = false;
    const n = texto.length;
    for (; i < n; i++) {
      const ch = texto.charCodeAt(i);
      if (enComillas) { if (ch === 34) { if (texto.charCodeAt(i + 1) === 34) { valor += '"'; i++; } else enComillas = false; } else if (campo === col) valor += texto[i]; continue; }
      if (ch === 34) { enComillas = true; ocupado = true; continue; }
      if (ch === 44) { campo++; continue; }
      if (ch === 10) { if (i > ini) yield [texto.slice(ini, i), ocupado]; ini = i + 1; campo = 0; valor = ''; ocupado = false; continue; }
      if (campo === col) valor += texto[i];
    }
  }
  async function leerAnio(t, a) {
    const r = await fetch(`descargas/partes/${t.archivo.slice(0, -4)}/${a}.csv.gz`);
    if (!r.ok) throw new Error('No se pudo bajar ' + a);
    return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function descarga() {
    let de = selDe.value, a = selA.value; if (de > a) [de, a] = [a, de];
    const deps = new Set(elegidos()), lista = anios.filter(x => x >= de && x <= a), partes = ['﻿'];
    btn.disabled = true; let cab = null, filas = 0;
    try {
      for (let k = 0; k < lista.length; k++) {
        msg.textContent = `Armando el archivo… ${k + 1} de ${lista.length}`;
        const texto = await leerAnio(tema, lista[k]);
        const salto = texto.indexOf('\n');
        if (cab === null) { cab = texto.slice(0, salto + 1); partes.push(cab); }
        const cuerpo = texto.slice(salto + 1);
        if (!deps.size || tema.col_dep < 0) { partes.push(cuerpo); filas += tema.anios[lista[k]].n ? Object.values(tema.anios[lista[k]].n).reduce((s, v) => s + v, 0) : 0; continue; }
        // el campo de departamento se compara sin comillas
        const out = [];
        for (const [reg] of registros(cuerpo, tema.col_dep)) {
          const m = campoN(reg, tema.col_dep);
          if (deps.has(m)) { out.push(reg); filas++; }
        }
        if (out.length) partes.push(out.join('\n') + '\n');
      }
      const nombre = tema.archivo.slice(0, -4) + '_' + (de === a ? de : de + '-' + a) + (deps.size ? '_' + (deps.size === 1 ? [...deps][0].toLowerCase().replace(/[^a-z0-9]+/g, '-') : deps.size + 'dep') : '') + '.csv';
      const url = URL.createObjectURL(new Blob(partes, { type: 'text/csv;charset=utf-8' }));
      const l = document.createElement('a'); l.href = url; l.download = nombre; document.body.append(l); l.click(); l.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      msg.textContent = `Listo: ${nombre} (${fmt(filas)} filas).`;
    } catch (e) { msg.textContent = 'No se pudo armar el archivo: ' + e.message; }
    btn.disabled = false;
  }
  function campoN(reg, n) {
    let campo = 0, valor = '', enC = false;
    for (let i = 0; i < reg.length; i++) {
      const c = reg[i];
      if (enC) { if (c === '"') { if (reg[i + 1] === '"') { if (campo === n) valor += '"'; i++; } else enC = false; } else if (campo === n) valor += c; continue; }
      if (c === '"') { enC = true; continue; }
      if (c === ',') { if (campo === n) return valor; campo++; continue; }
      if (campo === n) valor += c;
    }
    return campo === n ? valor : '';
  }
  [selDe, selA].forEach(s => s.onchange = calcula);
  selTema.onchange = cambiaTema;
  btn.onclick = descarga;
  $('med-todos').onclick = () => { listaDep.querySelectorAll('input').forEach(i => i.checked = false); calcula(); };
  document.querySelectorAll('[data-filtrar]').forEach(b => b.onclick = () => {
    const i = indice.findIndex(t => t.archivo === b.dataset.filtrar);
    if (i < 0) return; selTema.value = i; cambiaTema(); caja.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  cambiaTema();
})();
