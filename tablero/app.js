'use strict';
const NS = 'http://www.w3.org/2000/svg';
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const MINUSCULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'el']);
const RELEASES = 'https://github.com/CCCusco-Devs/mineria-peru-datos/releases/latest';
const GRIS = '--gray-bar';
// escala secuencial viridis invertida (legible en daltonismo): 0 = amarillo claro (poco), 1 = morado oscuro (mucho).
// En tema oscuro el extremo "mucho" se corta en azul para que no se pierda contra el fondo.
const VIRIDIS = ['#fde725', '#b5de2b', '#6ece58', '#35b779', '#1f9e89', '#26828e', '#31688e', '#3e4a89', '#482878', '#440154'];
function rampa(t) {
  const oscuro = document.documentElement.dataset.tema === 'oscuro', N = oscuro ? 7 : VIRIDIS.length;
  t = Math.max(0, Math.min(1, t)) * (N - 1);
  const i = Math.min(N - 2, Math.floor(t)), f = t - i, a = VIRIDIS[i], b = VIRIDIS[i + 1];
  const ch = k => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f);
  return `rgb(${ch(1)},${ch(3)},${ch(5)})`;
}

// ---------- utilidades ----------
const tc = s => s.toLowerCase().split(' ').map((w, i) => (i > 0 && MINUSCULAS.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const num = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const compact = v => {
  const a = Math.abs(v);
  let t;
  if (a >= 1e9) t = (v / 1e9).toFixed(1) + ' mil M';
  else if (a >= 1e6) t = (v / 1e6).toFixed(a < 1e7 ? 2 : 1) + ' M';
  else if (a >= 1e4) t = (v / 1e3).toFixed(0) + ' K';
  else t = num(v, a < 10 && v % 1 ? 1 : 0);
  return t.replace('.0 ', ' ');
};
const ejeFmt = max => max >= 1e4
  ? v => { const a = Math.abs(v); if (a >= 1e9) return +(v / 1e9).toFixed(1) + ' mil M'; if (a >= 1e6) return +(v / 1e6).toFixed(1) + ' M'; if (a >= 1e3) return +(v / 1e3).toFixed(1) + ' K'; return String(v); }
  : v => num(v, v % 1 ? 1 : 0);
const sc = s => { const t = s.toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
const mesLargo = l => { const [y, m] = l.split('-'); return `${MES[+m - 1]} ${y}`; };

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'hidden') e.hidden = !!v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) { if (k != null) e.append(k.nodeType ? k : document.createTextNode(k)); }
  return e;
}
function s(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
}
let _gid = 0;
function degradado(svg, color, a0 = 0.16) {
  const id = 'dg' + (++_gid);
  const g = s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('defs', {}, svg));
  s('stop', { offset: '0%', 'stop-color': `var(${color})`, 'stop-opacity': a0 }, g);
  s('stop', { offset: '100%', 'stop-color': `var(${color})`, 'stop-opacity': 0 }, g);
  return `url(#${id})`;
}
function niceTicks(lo, hi, n) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, t = [];
  for (let v = a; v <= b + step / 2; v += step) t.push(+v.toFixed(10));
  return t;
}

// ---------- tooltip ----------
const tip = h('div', { class: 'tip', role: 'status', hidden: true });
document.body.append(tip);
function showTip(x, y, head, rows) {
  tip.replaceChildren(h('div', { class: 'tip-h', text: head }),
    ...rows.map(r => h('div', { class: 'tip-r' },
      r.color ? h('span', { class: 'key', style: `background:var(${r.color})` }) : null,
      h('strong', { text: r.value }), h('span', { class: 'tip-n', text: r.name }))));
  tip.hidden = false;
  const w = tip.offsetWidth, hh = tip.offsetHeight;
  let left = x + 14, top = y - hh - 10;
  if (left + w > innerWidth - 8) left = x - w - 14;
  if (top < 8) top = y + 16;
  tip.style.left = Math.max(8, left) + 'px';
  tip.style.top = top + 'px';
}
const hideTip = () => { tip.hidden = true; };

// ---------- tarjeta de gráfico ----------
const cierraTodasAmp = () => document.querySelectorAll('.card.ampliada .amp').forEach(b => b.click());
let seccionAmp = location.hash.slice(1).split('?')[0];
addEventListener('hashchange', () => { const n = location.hash.slice(1).split('?')[0]; if (n !== seccionAmp) cierraTodasAmp(); seccionAmp = n; });
document.addEventListener('click', ev => { if (ev.target.closest('#tabs, .menu')) cierraTodasAmp(); });
// ---------- guardar un gráfico como imagen (PNG) ----------
const PROPS_SVG = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'stroke-linecap', 'stroke-linejoin', 'display', 'visibility', 'letter-spacing'];
const svgPrincipal = box => [...box.querySelectorAll('svg')].map(v => [v, v.getBoundingClientRect()]).filter(([, r]) => r.width > 80 && r.height > 60).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height)[0]?.[0];
function svgAImagen(svg) {
  const r = svg.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height), clon = svg.cloneNode(true);
  const o = [svg, ...svg.querySelectorAll('*')], d = [clon, ...clon.querySelectorAll('*')];
  o.forEach((n, i) => { const cs = getComputedStyle(n); d[i].setAttribute('style', PROPS_SVG.map(p => `${p}:${cs.getPropertyValue(p)}`).join(';')); });
  clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clon.setAttribute('width', W); clon.setAttribute('height', H);
  if (!clon.getAttribute('viewBox')) clon.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clon)], { type: 'image/svg+xml;charset=utf-8' }));
  return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok({ im, W, H, url }); im.onerror = () => no(new Error('No se pudo armar la imagen')); im.src = url; });
}
async function guardaImagen({ box, titulo, sub, legend }) {
  const svg = svgPrincipal(box); if (!svg) return;
  const { im, W, H, url } = await svgAImagen(svg), raiz = getComputedStyle(document.documentElement);
  const fondo = raiz.getPropertyValue('--surface').trim() || '#fff', tinta = raiz.getPropertyValue('--ink').trim() || '#111', tenue = raiz.getPropertyValue('--ink2').trim() || '#555';
  const pad = 24, ancho = Math.max(W, 640) + pad * 2, K = 2, fam = getComputedStyle(document.body).fontFamily;
  const medir = document.createElement('canvas').getContext('2d');
  const envuelve = (txt, px, peso, max) => { medir.font = `${peso} ${px}px ${fam}`; const lin = []; let l = ''; String(txt).split(/\s+/).forEach(w => { const t = l ? l + ' ' + w : w; if (medir.measureText(t).width > max && l) { lin.push(l); l = w; } else l = t; }); if (l) lin.push(l); return lin; };
  const lt = envuelve(titulo, 18, 700, ancho - pad * 2), ls = envuelve(sub, 13, 400, ancho - pad * 2);
  const items = legend && !legend.hidden ? [...legend.children].map(sp => ({ n: sp.textContent, c: getComputedStyle(sp.querySelector('i')).backgroundColor })) : [];
  let x = pad, fila = 0; const pos = items.map(it => { medir.font = `400 13px ${fam}`; const w = medir.measureText(it.n).width + 26; if (x + w > ancho - pad && x > pad) { x = pad; fila++; } const r = { ...it, x, fila }; x += w; return r; });
  const hLeg = items.length ? (fila + 1) * 20 + 6 : 0, y0 = pad + lt.length * 24 + ls.length * 18 + 6 + hLeg, alto = y0 + H + 40;
  const cv = document.createElement('canvas'); cv.width = ancho * K; cv.height = alto * K;
  const g = cv.getContext('2d'); g.scale(K, K); g.fillStyle = fondo; g.fillRect(0, 0, ancho, alto); g.textBaseline = 'top';
  let y = pad; g.fillStyle = tinta; g.font = `700 18px ${fam}`; lt.forEach(l => { g.fillText(l, pad, y); y += 24; });
  g.fillStyle = tenue; g.font = `400 13px ${fam}`; ls.forEach(l => { g.fillText(l, pad, y); y += 18; }); y += 6;
  pos.forEach(it => { g.fillStyle = it.c; g.fillRect(it.x, y + it.fila * 20 + 3, 10, 10); g.fillStyle = tenue; g.fillText(it.n, it.x + 16, y + it.fila * 20 + 1); });
  g.drawImage(im, (ancho - W) / 2, y0, W, H); URL.revokeObjectURL(url);
  g.fillStyle = tenue; g.font = `400 11px ${fam}`; g.fillText('Centro de Estudios Empresariales · cccusco-devs.github.io/mineria-peru-datos · fuentes públicas citadas en el tablero', pad, alto - 24);
  const nombre = sinTildes(titulo).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'grafico';
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')), a = h('a', { href: URL.createObjectURL(blob), download: nombre + '.png' });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function card(parent, { title, sub, nota, descarga, ver, span, alto, fit, scroll }) {
  if (fit === undefined) fit = !!(parent.classList && parent.classList.contains('fit-grid'));
  const box = h('div', { class: 'plot' });
  const legend = h('div', { class: 'legend', hidden: true });
  const tabla = h('div', { class: 'tabla', hidden: true });
  const subEl = h('p', { class: 'sub', text: sub || '' });
  const titleEl = h('h3', { text: title });
  const btn = h('button', { class: 'ghost', type: 'button', 'aria-expanded': 'false', text: ver ? 'Ver detalle →' : 'Ver tabla' });
  btn.onclick = ver ? ver : () => {
    const abrir = tabla.hidden;
    tabla.hidden = !abrir;
    if (fit) { box.hidden = abrir; legend.hidden = abrir || legend.dataset.n < 2; if (!abrir && c.fn) c.fn(); }
    btn.setAttribute('aria-expanded', String(abrir));
    btn.textContent = abrir ? 'Ocultar tabla' : 'Ver tabla';
  };
  const btnAmp = h('button', { class: 'ghost amp', type: 'button', title: 'Ampliar el gráfico', 'aria-label': 'Ampliar el gráfico', 'aria-expanded': 'false' });
  btnAmp.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-4.5 4.5M2.5 13.5L7 9"/></svg><span>Ampliar</span>';
  let hueco = null;
  const cierraAmp = () => { if (!sec.classList.contains('ampliada')) return; sec.classList.remove('ampliada'); sec.removeAttribute('role'); sec.removeAttribute('aria-label'); document.body.classList.remove('hay-ampliada'); if (hueco) { hueco.remove(); hueco = null; } btnAmp.lastChild.textContent = 'Ampliar'; btnAmp.setAttribute('aria-expanded', 'false'); btnAmp.focus({ preventScroll: true }); document.removeEventListener('keydown', tecla); };
  const tecla = ev => { if (ev.key === 'Escape') cierraAmp(); };
  btnAmp.onclick = () => {
    if (sec.classList.contains('ampliada')) return cierraAmp();
    hueco = h('div', { class: 'hueco-amp', style: `grid-column:${getComputedStyle(sec).gridColumn};grid-row:${getComputedStyle(sec).gridRow};height:${sec.offsetHeight}px` }); sec.before(hueco);
    { const f = document.getElementById('filtros'), c = document.getElementById('ctx'), b = (c && !c.hidden ? c : f) || document.querySelector('.barra'); document.documentElement.style.setProperty('--amp-top', Math.ceil(b.getBoundingClientRect().bottom + 6) + 'px'); }
    sec.classList.add('ampliada'); sec.setAttribute('role', 'dialog'); sec.setAttribute('aria-label', 'Gráfico ampliado: ' + titleEl.textContent); document.body.classList.add('hay-ampliada'); btnAmp.lastChild.textContent = 'Cerrar'; btnAmp.setAttribute('aria-expanded', 'true'); document.addEventListener('keydown', tecla);
  };
  const pie = h('details', { class: 'nota' }, h('summary', { text: 'Fuente y notas' }));
  const cuerpoNota = h('p', { class: 'note' });
  if (nota) cuerpoNota.append(nota + ' ');
  if (descarga) cuerpoNota.append('Datos completos: ', h('a', { href: descarga.url, text: descarga.nombre }), '.');
  const btnImg = h('button', { class: 'ghost', type: 'button', text: 'Guardar como imagen (PNG)', title: 'Descarga el gráfico con su título y leyenda' });
  btnImg.onclick = async () => { btnImg.disabled = true; try { await guardaImagen({ box, titulo: titleEl.textContent, sub: subEl.textContent, legend }); } catch (e) { console.error(e); } btnImg.disabled = false; };
  const cajaImg = h('span', { class: 'exporta' }, btnImg); cuerpoNota.append(cajaImg); pie.append(cuerpoNota);
  pie.addEventListener('toggle', () => { btnImg.hidden = !svgPrincipal(box); });
  const visPie = () => { pie.hidden = !cuerpoNota.textContent.replace(btnImg.textContent, '').trim() && !descarga && !svgPrincipal(box); };
  visPie();
  const sec = h('section', { class: 'card' + (span ? ' s' + span : '') + (alto ? ' ' + alto : '') + (fit ? ' fit' : '') + (scroll ? ' desplaza' : '') },
    h('div', { class: 'card-head' }, titleEl, h('div', { class: 'acciones' }, fit ? pie : null, btnAmp, btn)), h('div', { class: 'dentro' }, fit ? h('div', { class: 'meta' }, subEl, legend) : [subEl, legend], box, fit ? null : pie, tabla));
  if (span) sec.dataset.span = span;
  parent.append(sec);
  const c = {
    box, fn: null, el: sec, get fit() { return fit || sec.classList.contains('ampliada'); },
    setNota: t => { cuerpoNota.textContent = t; cuerpoNota.append(cajaImg); visPie(); },
    setTitle: t => { titleEl.textContent = t; },
    setSub: t => { subEl.textContent = t; },
    render(fn) { c.fn = fn; fn(); visPie(); },
    setLegend(items, tipo) {
      legend.replaceChildren(...items.map(i => h('span', {}, h('i', { class: tipo === 'line' ? 'ln' : '', style: `background:var(${i.color})` }), i.name)));
      legend.dataset.n = items.length; legend.hidden = items.length < 2;
    },
    setTable(cols, filas) {
      tabla.replaceChildren(h('table', {},
        h('thead', {}, h('tr', {}, cols.map(t => h('th', { text: t })))),
        h('tbody', {}, filas.map(r => h('tr', {}, r.map((v, i) => h('td', { class: i ? 'num' : '', text: v })))))));
    },
  };
  let ancho = 0, alt = 0;
  new ResizeObserver(() => { const w = box.clientWidth, a = c.fit ? box.clientHeight : 0; if (w !== ancho || a !== alt) { ancho = w; alt = a; if (c.fn && !box.hidden) c.fn(); } }).observe(box);
  return c;
}

// ---------- gráfico de líneas ----------
function drawLine(c, o) {
  const box = c.box;
  if (o.series.length === 1 && o.series[0].color === '--s1') o = { ...o, series: [{ ...o.series[0], color: '--ink' }] };
  box.replaceChildren();
  const W = Math.floor(box.clientWidth);
  if (W < 60) return;
  const vals = [...o.series.flatMap(x => x.values), ...(o.bandas || []).filter(b => !b.fueraEscala).flatMap(b => [...b.lo, ...b.hi])].filter(v => v != null);
  if (!vals.length) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const H = o.h || (c.fit ? Math.max(110, box.clientHeight) : 270), m = { l: 52, r: 18, t: 16, b: 28 }, pw = W - m.l - m.r, ph = H - m.t - m.b, n = o.labels.length;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (o.zero !== false) lo = Math.min(0, lo);
  if (hi === lo) hi = lo + 1;
  const ticks = niceTicks(lo, hi, 4), y0 = ticks[0], y1 = ticks[ticks.length - 1], fmtEje = ejeFmt(Math.max(Math.abs(y0), Math.abs(y1)));
  const X = i => m.l + (n === 1 ? pw / 2 : i * pw / (n - 1));
  const Y = v => m.t + ph - (v - y0) / (y1 - y0) * ph;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria, tabindex: 0, class: 'chart' }, box);

  ticks.forEach(t => {
    s('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t === y0 ? 'axis' : 'grid' }, svg);
    s('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = fmtEje(t);
  });
  const perM = pw / Math.max(n - 1, 1), marcas = [];
  if (o.anual) { const paso = [1, 2, 5, 10, 20, 25, 50].find(q => q * perM >= 56) || 50; for (let i = 0; i < n; i++) if (+o.labels[i] % paso === 0) marcas.push(i); }
  else if (n <= 36) { const k = Math.max(1, Math.ceil(66 / perM)); for (let i = 0; i < n; i += k) marcas.push(i); }
  else {
    const k = Math.max(1, Math.ceil(56 / (perM * 12)));
    for (let i = 0; i < n; i++) { const [yy, mm] = o.labels[i].split('-'); if (mm === '01' && (+yy) % k === 0) marcas.push(i); }
  }
  marcas.forEach(i => {
    const [yy, mm] = String(o.labels[i]).split('-');
    s('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = o.anual ? String(o.labels[i]) : n <= 36 ? `${MES[+mm - 1]} ${yy.slice(2)}` : yy;
  });

  (o.bandas || []).forEach(b => {
    let ini = -1, pts = [];
    const cierra = () => { if (pts.length > 1) { const cl = v => Math.max(m.t, Math.min(m.t + ph, Y(v))), a = pts.map(i => `${X(i).toFixed(1)} ${cl(b.hi[i]).toFixed(1)}`), z = pts.slice().reverse().map(i => `${X(i).toFixed(1)} ${cl(b.lo[i]).toFixed(1)}`); s('path', { d: 'M' + a.join('L') + 'L' + z.join('L') + 'Z', class: 'banda', style: `fill:var(${b.color});opacity:${b.op || .16}` }, svg); } pts = []; };
    b.lo.forEach((v, i) => { if (v == null || b.hi[i] == null) cierra(); else pts.push(i); });
    cierra();
  });
  if (o.corte != null) {
    s('line', { x1: X(o.corte), x2: X(o.corte), y1: m.t, y2: m.t + ph, class: 'corte-pron' }, svg);
    s('text', { x: X(o.corte) + 6, y: m.t + 10, class: 'tick' }, svg).textContent = 'pronóstico →';
  }
  o.series.forEach(se => {
    let d = '', pen = false, ini = -1, fin = -1;
    se.values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
      pen = true;
      if (ini < 0) ini = i;
      fin = i;
    });
    if (o.series.length === 1 && ini >= 0 && !o.bandas)
      s('path', { d: d + `L${X(fin).toFixed(1)} ${Y(y0)}L${X(ini).toFixed(1)} ${Y(y0)}Z`, style: `fill:${degradado(svg, se.color)};stroke:none` }, svg);
    s('path', { d, class: 'ln', style: `stroke:var(${se.color})` + (se.dash ? ';stroke-dasharray:6 4' : '') + (se.fino ? ';stroke-width:1.4' : '') }, svg);
    if (fin >= 0 && !se.sinPunto) {
      s('circle', { cx: X(fin), cy: Y(se.values[fin]), r: 4, class: 'dot', style: `fill:var(${se.color})` }, svg);
      if (o.series.length === 1 && !o.bandas)
        s('text', { x: X(fin) - 8, y: Y(se.values[fin]) - 10, 'text-anchor': 'end', class: 'lab' }, svg).textContent = o.fmt(se.values[fin]);
    }
  });

  const cross = s('line', { y1: m.t, y2: m.t + ph, class: 'cross' }, svg);
  const marks = o.series.map(se => s('circle', { r: 4, class: 'dot', style: `fill:var(${se.color})` }, svg));
  const ocultar = () => { cross.style.display = 'none'; marks.forEach(k => { k.style.display = 'none'; }); hideTip(); };
  ocultar();
  const en = (i, x, y) => {
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.style.display = '';
    marks.forEach((k, j) => {
      const v = o.series[j].values[i];
      if (v == null) { k.style.display = 'none'; return; }
      k.setAttribute('cx', X(i)); k.setAttribute('cy', Y(v)); k.style.display = '';
    });
    showTip(x, y, o.anual ? String(o.labels[i]) : mesLargo(o.labels[i]), [...o.series.map(se => ({ name: se.name, color: se.color, value: se.values[i] == null ? '—' : o.fmt(se.values[i]) })), ...(o.bandas || []).filter(b => b.lo[i] != null && b.hi[i] != null && b.lo[i] !== b.hi[i]).map(b => ({ name: b.name, color: b.color, value: o.fmt(b.lo[i]) + ' a ' + o.fmt(b.hi[i]) }))]);
  };
  const hit = s('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' }, svg);
  hit.addEventListener('pointermove', ev => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round((ev.clientX - r.left - m.l) / (pw / Math.max(n - 1, 1)))));
    en(i, ev.clientX, ev.clientY);
  });
  hit.addEventListener('pointerleave', ocultar);
  let ki = n - 1;
  const enTeclado = () => { const r = svg.getBoundingClientRect(); en(ki, r.left + X(ki), r.top + m.t + 30); };
  svg.addEventListener('focus', enTeclado);
  svg.addEventListener('blur', ocultar);
  svg.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowLeft') ki = Math.max(0, ki - 1);
    else if (ev.key === 'ArrowRight') ki = Math.min(n - 1, ki + 1);
    else return;
    ev.preventDefault();
    enTeclado();
  });
}

// ---------- columnas apiladas ----------
function drawStack(c, o) {
  const box = c.box;
  box.replaceChildren();
  const W = Math.floor(box.clientWidth);
  if (W < 60) return;
  const n = o.cats.length;
  const tot = o.cats.map((_, i) => o.series.reduce((a, se) => a + Math.max(0, se.values[i] || 0), 0));
  const max = Math.max(...tot);
  if (!(max > 0)) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const H = o.h || (c.fit ? Math.max(110, box.clientHeight) : 300), m = { l: 52, r: 10, t: 14, b: 30 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const ticks = niceTicks(0, max, 4), top = ticks[ticks.length - 1], fmtEje = ejeFmt(top);
  const Y = v => m.t + ph - v / top * ph;
  const band = pw / n, cw = Math.min(24, band * 0.7);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria, class: 'chart' }, box);
  ticks.forEach(t => {
    s('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid' }, svg);
    s('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = fmtEje(t);
  });
  const k = Math.max(1, Math.ceil(34 / band));
  o.cats.forEach((cat, i) => {
    const cx = m.l + band * i + band / 2;
    if (i === n - 1 || (i % k === 0 && n - 1 - i >= k)) s('text', { x: cx, y: H - 10, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = o.catLabel(cat);
  });
  const fondo = s('rect', { y: m.t, height: ph, width: band, class: 'band' }, svg);
  fondo.style.display = 'none';
  o.cats.forEach((cat, i) => {
    const x = m.l + band * i + (band - cw) / 2;
    let yBase = Y(0);
    const partes = o.series.map((se, j) => ({ j, v: Math.max(0, se.values[i] || 0) })).filter(p => p.v > 0);
    partes.forEach((p, idx) => {
      const alto = p.v / top * ph, ult = idx === partes.length - 1;
      const yTop = yBase - alto + (ult ? 0 : 1), yBot = yBase - (idx === 0 ? 0 : 1);
      const hh = Math.max(yBot - yTop, 0.5);
      const r = ult ? Math.min(4, hh) : 0;
      const d = `M${x} ${yTop + hh}L${x} ${yTop + r}Q${x} ${yTop} ${x + r} ${yTop}L${x + cw - r} ${yTop}Q${x + cw} ${yTop} ${x + cw} ${yTop + r}L${x + cw} ${yTop + hh}Z`;
      s('path', { d, style: `fill:var(${o.series[p.j].color})` }, svg);
      yBase -= alto;
    });
    const zona = s('rect', { x: m.l + band * i, y: m.t, width: band, height: ph, fill: 'transparent' }, svg);
    const mostrar = (px, py) => {
      fondo.setAttribute('x', m.l + band * i); fondo.style.display = '';
      const filas = o.series.map(se => ({ name: se.name, color: se.color, v: se.values[i] || 0 })).filter(r => r.v > 0).reverse()
        .map(r => ({ name: r.name, color: r.color, value: o.fmt(r.v) }));
      filas.push({ name: 'Total', value: o.fmt(tot[i]) });
      showTip(px, py, o.catTip ? o.catTip(cat) : o.catLabel(cat), filas);
    };
    zona.addEventListener('pointermove', ev => mostrar(ev.clientX, ev.clientY));
    zona.addEventListener('pointerleave', () => { fondo.style.display = 'none'; hideTip(); });
  });
}

// ---------- barras horizontales ----------
function drawBars(c, o) {
  const box = c.box;
  box.replaceChildren();
  if (!o.rows.length) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const max = Math.max(...o.rows.map(r => r.value));
  const lista = h('div', { class: 'rows' });
  o.rows.forEach(r => {
    const fila = h('div', { class: 'row' + (r.on ? ' click' : '') + (r.sel ? ' sel' : ''), tabindex: '0', ...(r.on ? { role: 'button', title: r.title || 'Ver la ficha de la empresa' } : {}) },
      h('span', { class: 'n', text: r.name }),
      h('span', { class: 'bw' },
        h('span', { class: 'b', style: `width:${Math.max(r.value / max * 70, 0.5)}%;background:var(${r.color || '--ink'})` }),
        h('span', { class: 'val', text: o.fmt(r.value) })));
    const ver = () => { const b = fila.getBoundingClientRect(); showTip(b.left + b.width / 2, b.top, r.name, [{ name: o.unidad || '', value: o.fmt(r.value) }]); };
    fila.addEventListener('pointermove', ev => showTip(ev.clientX, ev.clientY, r.name, [{ name: o.unidad || '', value: o.fmt(r.value) }]));
    fila.addEventListener('pointerleave', hideTip);
    fila.addEventListener('focus', ver);
    fila.addEventListener('blur', hideTip);
    if (r.on) { fila.addEventListener('click', r.on); fila.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); r.on(); } }); }
    lista.append(fila);
  });
  box.append(lista);
}

// ---------- dona ----------
function drawDonut(c, o) {
  const box = c.box;
  box.replaceChildren();
  const tot = o.rows.reduce((a, r) => a + r.value, 0);
  if (!(tot > 0)) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const S = 200, R = 92, r0 = 64, cx = S / 2, cy = S / 2, hueco = 0.012, Sp = c.fit ? Math.max(100, Math.min(200, box.clientHeight - 6)) : S;
  const svg = s('svg', { viewBox: `0 0 ${S} ${S}`, width: Sp, height: Sp, role: 'img', 'aria-label': o.aria });
  let ang = -Math.PI / 2;
  const pt = (a, rad) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  const items = h('ul');
  o.rows.forEach(r => {
    const frac = r.value / tot, a0 = ang + hueco, a1 = ang + frac * Math.PI * 2 - hueco;
    ang += frac * Math.PI * 2;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0), g = a1 - a0 > Math.PI ? 1 : 0;
    const path = s('path', { d: `M${x0} ${y0}A${R} ${R} 0 ${g} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${g} 0 ${x3} ${y3}Z`, style: `fill:var(${r.color})` }, svg);
    const li = h('li', {}, h('i', { style: `background:var(${r.color})` }), h('span', { text: r.name }),
      h('span', { class: 'v', text: o.fmt(r.value) }), h('span', { class: 'p', text: (frac * 100).toFixed(1) + '%' }));
    const ver = ev => showTip(ev.clientX, ev.clientY, r.name, [{ name: `${(frac * 100).toFixed(1)}% del total`, value: o.fmt(r.value) }]);
    [path, li].forEach(e => { e.addEventListener('pointermove', ver); e.addEventListener('pointerleave', hideTip); });
    items.append(li);
  });
  s('text', { x: cx, y: cy + 2, 'text-anchor': 'middle', class: 'cen-v' }, svg).textContent = o.centro;
  s('text', { x: cx, y: cy + 20, 'text-anchor': 'middle', class: 'cen-l' }, svg).textContent = o.centroEtq;
  box.append(h('div', { class: 'dona' }, svg, items));
}

// ---------- controles ----------
const campo = (t, ctl) => h('label', { class: 'field', title: t }, h('span', { text: t }), ctl);
function selector(opts, valor, on) {
  const sel = h('select');
  opts.forEach(([v, t]) => sel.append(h('option', { value: v, text: t })));
  sel.value = valor;
  sel.onchange = () => on(sel.value);
  return sel;
}
function segmento(opts, valor, on) {
  const wrap = h('div', { class: 'seg', role: 'group' });
  const btns = opts.map(([v, t]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(v === valor), text: t });
    b.onclick = () => { btns.forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); on(v); };
    return b;
  });
  wrap.append(...btns);
  return wrap;
}
const descargaCsv = (nombre, grande) => ({ nombre, url: grande ? RELEASES : `../descargas/${nombre}` });
const recorte = (etq, vals, ventana) => { const i = ventana && etq.length > ventana ? etq.length - ventana : 0; return [etq.slice(i), vals.slice(i)]; };

// ---------- series compartidas (Resumen y detalle usan las mismas) ----------
const ORDEN_INV = [['PLANTA DE BENEFICIO', '--s1'], ['EQUIPAMIENTO MINERO', '--s2'], ['EXPLORACIÓN', '--s3'],
  ['INFRAESTRUCTURA', '--s4'], ['DESARROLLO Y PREPARACIÓN', '--s5'], ['OTROS', '--s6']];
function invSeries(D, dep, ventana) {
  const I = D.inversion, deps = Object.keys(I.datos), ini = ventana ? Math.max(0, I.anios.length - ventana) : 0;
  return { anios: I.anios.slice(ini), series: ORDEN_INV.map(([rub, color]) => ({
    name: sc(rub), color,
    values: I.anios.map((_, i) => (dep === 'TODOS' ? deps : [dep]).reduce((a, d) => a + ((I.datos[d][rub] || [])[i] || 0), 0) / 1e6).slice(ini) })) };
}
const ORDEN_CANON = [['090', 'Canon minero', '--s1'], ['208', 'Regalía minera', '--s2'], ['733', 'Regalía contractual', '--s3'],
  ['196', 'Vigencia de minas', '--s4'], ['009', 'Participaciones: utilidades mineras', '--s5']];
function canonSeries(D, nivel, dep) {
  const T = D.transferencias, anios = [...new Set(T.filas.map(f => f[3]))].sort((a, b) => a - b);
  const filas = T.filas.filter(f => (nivel === 'TODOS' || f[0] === nivel) && (dep === 'TODOS' || f[1] === dep));
  return { anios, series: ORDEN_CANON.map(([cod, nombre, color]) => ({
    name: nombre, color, values: anios.map(a => filas.filter(f => f[2] === cod && f[3] === a).reduce((q, f) => q + f[4], 0) / 1e6) })) };
}
const ORDEN_SUNAT = [['IMPUESTO A LA RENTA', 'Impuesto a la renta', '--s1'], ['IMPUESTO A LA PRODUCCIÓN Y CONSUMO', 'Producción y consumo (IGV, ISC)', '--s2'], ['OTROS INGRESOS', 'Otros ingresos', '--s3']];
const sunatSeries = D => ORDEN_SUNAT.map(([k, nombre, color]) => ({ name: nombre, color, values: D.sunat.anios.map(a => ((D.sunat.conceptos[k] || {})[String(a)] || 0) / 1e6) }));
const empleoTotal = D => D.empleo.fechas.map((_, i) => Object.values(D.empleo.valores).reduce((a, v) => a + (v[i] || 0), 0));
const varPct = (a, b) => `${a >= b ? '▲' : '▼'} ${Math.abs((a / b - 1) * 100).toFixed(1)}%`;

// =====================================================================
// Estado global de filtros, mapa del Perú y gráficos nuevos
// =====================================================================
const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const claveDep = d => { const k = sinTildes(String(d).toUpperCase()); return k === 'PROVINCIA CONSTITUCIONAL DEL CALLAO' ? 'CALLAO' : k; };
const NOMBRE_DEP = k => tc(sinTildes(String(k).toUpperCase())).replace('Ancash', 'Áncash').replace('Apurimac', 'Apurímac').replace('Huanuco', 'Huánuco').replace('Junin', 'Junín').replace('San Martin', 'San Martín');
// filtros compartidos por todas las secciones; cada sección usa los que le corresponden
const G = { mineral: 'COBRE', producto: null, anio: null, dep: 'TODOS', ventana: '10' };
let GEO = null;   // límites departamentales (peru.json)

const kpi = (l, v, pie, a, b, serie) => h('div', { class: 'tile fijo' },
  h('span', { class: 'cima' }, h('span', {}, h('span', { class: 'l', text: l }), h('span', { class: 'v', text: v })), serie ? spark(serie) : null),
  h('span', { class: 'pie-t' }, h('span', { text: pie }), (a != null && b) ? h('b', { class: 'pill' + (a >= b ? '' : ' baja'), text: varPct(a, b) }) : null));
const nacSi = () => (G.dep === 'TODOS' ? '' : ' · dato nacional, no por departamento');
const miniKpi = (l, v, pie) => kpi(l, v, pie || '');
const tablaDep = (v, dec, unidad) => {
  const tot = Object.values(v).reduce((a, x) => a + x, 0);
  return { cols: ['Departamento', unidad, '% del total'], filas: Object.entries(v).sort((a, b) => b[1] - a[1]).map(([d, x]) => [NOMBRE_DEP(d), num(x, dec), (x / tot * 100).toFixed(1) + '%']) };
};
// cada "acto" de una sección es una vista (pestaña interna) con su cuadrícula de dos filas que cabe en pantalla
function mostrarVista(panel, g) {
  const vs = panel._vs; vs.items.forEach(i => { i.g.hidden = i.g !== g; i.b.setAttribute('aria-selected', String(i.g === g)); });
  try { sessionStorage.setItem('vista-' + panel.id, vs.items.findIndex(i => i.g === g)); } catch (e) {}
}
function acto(panel, n, titulo, lead) {
  if (!panel._vs) { panel._vs = { nav: h('div', { class: 'int-tabs', role: 'tablist', 'aria-label': 'Vistas de la sección' }), items: [] }; panel.classList.add('con-fit'); panel.append(panel._vs.nav); }
  const g = h('div', { class: 'fit-grid', role: 'tabpanel' }), b = h('button', { role: 'tab', type: 'button', 'aria-selected': 'false', title: lead || '', text: titulo, onclick: () => mostrarVista(panel, g) });
  panel._vs.nav.append(b); panel._vs.items.push({ b, g }); panel.append(g); return g;
}
// al terminar de armar la sección: los indicadores pasan a la franja fija de arriba, se quitan las vistas vacías y se reparte la altura
function finalizaPanel(panel, viva) {
  const vs = panel._vs; if (!vs) return;
  const kps = [...panel.querySelectorAll('.kpis')];
  if (kps.length && !viva.ctxKpis) { viva.ctxKpis = kps[0]; kps[0].className = 'kpis compacto'; kps[0].remove(); }
  vs.items = vs.items.filter(i => { if (i.g.children.length) return true; i.g.remove(); i.b.remove(); return false; });
  vs.items.forEach(i => {
    const hijos = [...i.g.children], f2 = hijos.some(c => c.classList.contains('fila2'));
    const filas = f2 ? 2 : Math.ceil(hijos.reduce((q, c) => q + (+c.dataset.span || 12), 0) / 12);
    if (filas === 2) i.g.classList.add('r64'); else if (filas === 1) i.g.classList.add('una-fila');
    if (hijos.length === 1) i.g.classList.add('sola-card');
  });
  if (vs.items.length < 2) vs.nav.hidden = true;
  let ini = 0; try { ini = +sessionStorage.getItem('vista-' + panel.id) || 0; } catch (e) {}
  const vt = new URLSearchParams(location.hash.split('?')[1] || '').get('vt'); if (vt != null) ini = +vt;
  mostrarVista(panel, vs.items[Math.min(Math.max(ini, 0), vs.items.length - 1)].g);
}
const mediaMovil = (v, n = 12) => v.map((_, i) => {
  if (i < n - 1) return null;
  const w = v.slice(i - n + 1, i + 1);
  return w.some(x => x == null) ? null : w.reduce((a, x) => a + x, 0) / n;
});

// ---------- mapa del Perú (coroplético, clicable) ----------
function drawMapaPeru(box, o) {
  box.replaceChildren();
  const vals = {};
  Object.entries(o.valores || {}).forEach(([d, v]) => { const k = claveDep(d); if (GEO.deps[k] && v > 0) vals[k] = (vals[k] || 0) + v; });
  const max = Math.max(0, ...Object.values(vals)), total = Object.values(vals).reduce((a, v) => a + v, 0);
  if (!(max > 0)) { box.append(h('p', { class: 'vacio', text: 'Sin datos por departamento para esta selección.' })); return; }
  const sel = o.sel && o.sel !== 'TODOS' ? claveDep(o.sel) : null;
  const svg = s('svg', { viewBox: `0 0 ${GEO.w} ${GEO.h}`, role: 'group', 'aria-label': o.aria, class: 'mapa-peru' });
  const claves = Object.keys(GEO.deps).sort((a, b) => (a === sel) - (b === sel));
  const pintaFondo = v => rampa(0.04 + Math.sqrt(v / max) * 0.96);
  claves.forEach(k => {
    const v = vals[k] || 0, nombre = NOMBRE_DEP(k);
    const g = s('g', { class: 'dep-g' + (sel === k ? ' sel' : '') + (sel && sel !== k ? ' atenuado' : ''), tabindex: '0', role: 'button', 'aria-pressed': String(sel === k),
      'aria-label': `${nombre}: ${v ? o.fmt(v) + ' ' + (o.unidad || '') : 'sin dato'}. Clic para filtrar por este departamento` }, svg);
    const p = s('path', { d: GEO.deps[k].d, class: 'dep' + (v ? '' : ' vacio'), 'fill-rule': 'evenodd' }, g);
    if (v) p.style.fill = pintaFondo(v);
    if (k === 'CALLAO') { const [cx, cy] = GEO.deps[k].c; const m = s('circle', { cx, cy, r: 7, class: 'dep' + (v ? '' : ' vacio') }, g); if (v) m.style.fill = pintaFondo(v); }
    const ver = (px, py) => showTip(px, py, nombre, [{ name: v ? `${(v / total * 100).toFixed(1)}% del total` : 'sin dato', value: v ? o.fmt(v) : '—' }]);
    g.addEventListener('pointermove', ev => ver(ev.clientX, ev.clientY));
    g.addEventListener('pointerleave', hideTip);
    g.addEventListener('focus', () => { const b = g.getBoundingClientRect(); ver(b.left + b.width / 2, b.top); });
    g.addEventListener('blur', hideTip);
    if (o.onSel) {
      const alt = () => { hideTip(); o.onSel(sel === k ? 'TODOS' : k); };
      g.addEventListener('click', alt);
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alt(); } });
    }
  });
  // nombres de los mayores departamentos, con halo para que se lean sobre cualquier color
  Object.entries(vals).filter(([k]) => k !== 'CALLAO').sort((a, b) => b[1] - a[1]).slice(0, o.etiquetas ?? 5).forEach(([k]) => {
    const [cx, cy] = GEO.deps[k].c, t = s('text', { x: cx, y: cy, 'text-anchor': 'middle', class: 'dep-et' }, svg);
    t.textContent = NOMBRE_DEP(k);
  });
  const ley = h('div', { class: 'mapa-ley' }, h('span', { text: '0' }), h('i', { class: 'rampa' }), h('span', { text: o.fmt(max) }), h('span', { class: 'sd' }, h('i', { class: 'sin' }), 'sin dato'));
  box.append(h('div', { class: 'mapa-caja' }, svg, ley));
}
function rankingDep(box, o) {
  const rows = Object.entries(o.valores || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, o.n || 8)
    .map(([name, value]) => ({ name: NOMBRE_DEP(name), value, color: o.sel && claveDep(o.sel) === claveDep(name) ? '--ink' : '--s1', sel: o.sel && claveDep(o.sel) === claveDep(name),
      ...(o.onSel ? { on: () => o.onSel(o.sel && claveDep(o.sel) === claveDep(name) ? 'TODOS' : claveDep(name)), title: 'Filtrar todo el tablero por este departamento' } : {}) }));
  drawBars({ box }, { rows, fmt: o.fmt, unidad: o.unidad });
}
// tarjeta de mapa + ranking. vertical: mapa arriba y ranking debajo (columnas angostas); si no, lado a lado
function tarjetaMapa(parent, o) {
  const c = card(parent, { title: '', sub: '', nota: o.nota, descarga: o.descarga, span: o.span, alto: o.alto, fit: o.fit });
  return {
    c,
    pintar(p) {
      c.setTitle(p.titulo); c.setSub(p.sub);
      if (p.nota) c.setNota(p.nota);
      c.render(() => {
        const mapa = h('div', { class: 'mapa-col' }), rank = h('div', { class: 'rank-col' });
        c.box.replaceChildren(h('div', { class: 'mapa-wrap' + (o.vertical ? ' vert' : '') + (o.solo ? ' solo' : '') }, mapa, o.solo ? null : rank));
        drawMapaPeru(mapa, p); if (o.solo) return; rank.append(h('p', { class: 'sub', text: p.rankTitulo || 'Mayores departamentos' })); const q = h('div'); rank.append(q); rankingDep(q, { ...p, n: c.fit ? 14 : o.vertical ? 6 : 9 });
      });
      const t = tablaDep(p.valores, p.dec ?? 0, p.unidad || ''); c.setTable(t.cols, t.filas);
    },
  };
}
// compatibilidad con la ficha de empresa (mapa sin selección)
function mapaYRanking(c, o) {
  const mapa = h('div', { class: 'mapa-col' }), rank = h('div', { class: 'rank-col' });
  c.box.replaceChildren(h('div', { class: 'mapa-wrap vert' }, mapa, rank));
  drawMapaPeru(mapa, o); rank.append(h('p', { class: 'sub', text: 'Mayores departamentos' })); const q = h('div'); rank.append(q); rankingDep(q, { ...o, n: 6 });
}

// ---------- mapa de calor mes × año (estacionalidad) ----------
function drawHeat(c, o) {
  const box = c.box; box.replaceChildren();
  const W = Math.floor(box.clientWidth); if (W < 120) return;
  const filas = o.filas.filter(f => f.valores.some(v => v != null));
  if (!filas.length) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const ml = 44, mt = 20, cw = (W - ml) / 12, chMax = c.fit ? Math.max(9, Math.floor((box.clientHeight - mt - 30) / filas.length)) : 24, ch = Math.min(chMax, Math.max(c.fit ? 9 : 15, cw * 0.62)), H = mt + filas.length * ch + 2;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria, class: 'chart' }, box);
  MES.forEach((m, j) => { s('text', { x: ml + cw * j + cw / 2, y: 12, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = cw < 34 ? m[0].toUpperCase() : m; });
  filas.forEach((f, i) => {
    s('text', { x: ml - 8, y: mt + i * ch + ch / 2 + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = f.etq;
    const vv = f.valores.filter(v => v != null), media = vv.reduce((a, v) => a + v, 0) / vv.length;
    f.valores.forEach((v, j) => {
      const r = s('rect', { x: ml + cw * j + 1, y: mt + i * ch + 1, width: cw - 2, height: ch - 2, rx: 3, class: v == null ? 'celda-vacia' : 'celda' }, svg);
      if (v == null) return;
      const t = media > 0 ? Math.max(0, Math.min(1, (v / media - 0.6) / 0.8)) : 0.5;   // año entero en cero (p. ej. un departamento sin producción de ese mineral): sin promedio
      r.style.fill = rampa(t);
      const ver = (px, py) => showTip(px, py, `${MES[j]} ${f.etq}`, [{ name: o.unidad, value: o.fmt(v) }, { name: 'del promedio mensual del año', value: media > 0 ? (v / media * 100).toFixed(0) + '%' : '—' }]);
      r.addEventListener('pointermove', ev => ver(ev.clientX, ev.clientY));
      r.addEventListener('pointerleave', hideTip);
    });
  });
  box.append(h('div', { class: 'mapa-ley calor-ley' }, h('span', { text: 'bajo el promedio del año' }), h('i', { class: 'rampa' }), h('span', { text: 'sobre el promedio' })));
}

// ---------- dispersión conectada: producción anual frente al precio ----------
function drawScatter(c, o) {
  const box = c.box; box.replaceChildren();
  const W = Math.floor(box.clientWidth); if (W < 120) return;
  const pts = o.puntos; if (pts.length < 3) { box.append(h('p', { class: 'vacio', text: 'No hay precio para este mineral.' })); return; }
  const H = o.h || (c.fit ? Math.max(120, box.clientHeight) : 300), m = { l: 56, r: 16, t: 18, b: 46 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const tx = niceTicks(Math.min(...xs), Math.max(...xs), 4), ty = niceTicks(0, Math.max(...ys), 4);
  const x0 = tx[0], x1 = tx[tx.length - 1], y1 = ty[ty.length - 1], fx = ejeFmt(x1), fy = ejeFmt(y1);
  const X = v => m.l + (v - x0) / (x1 - x0) * pw, Y = v => m.t + ph - v / y1 * ph;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.aria, class: 'chart' }, box);
  ty.forEach(t => { s('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'axis' : 'grid' }, svg); s('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = fy(t); });
  tx.forEach(t => s('text', { x: X(t), y: H - 26, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = fx(t));
  s('text', { x: m.l + pw / 2, y: H - 6, 'text-anchor': 'middle', class: 'eje-t' }, svg).textContent = o.xTitulo;
  s('text', { x: m.l, y: 10, class: 'eje-t' }, svg).textContent = o.yTitulo;
  s('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(''), class: 'ln', style: 'stroke:var(--axis);stroke-width:1.2' }, svg);
  const maxY = Math.max(...ys);
  pts.forEach((p, i) => {
    const ult = i === pts.length - 1, op = 0.3 + 0.7 * i / (pts.length - 1);
    const k = s('circle', { cx: X(p.x), cy: Y(p.y), r: ult ? 6 : 4.5, class: 'dot', style: `fill:var(--s1);fill-opacity:${op}` }, svg);
    const etiquetar = i === 0 || ult || p.y === maxY || +p.etq % 5 === 0;
    if (etiquetar) s('text', { x: X(p.x) + (X(p.x) > W - 70 ? -9 : 9), y: Y(p.y) + 4, 'text-anchor': X(p.x) > W - 70 ? 'end' : 'start', class: 'lab-p' }, svg).textContent = p.etq;
    const hit = s('circle', { cx: X(p.x), cy: Y(p.y), r: 11, fill: 'transparent' }, svg);
    const ver = (px, py) => showTip(px, py, p.etq, [{ name: o.xNombre, value: o.xFmt(p.x) }, { name: o.yNombre, value: o.yFmt(p.y) }]);
    hit.addEventListener('pointermove', ev => ver(ev.clientX, ev.clientY));
    hit.addEventListener('pointerleave', hideTip);
    void k;
  });
}

// ---------- medidor semicircular ----------
function drawGauge(c, o) {
  const box = c.box; box.replaceChildren();
  const Wd = 260, Hd = 150, cx = Wd / 2, cy = 124, R = 96, w = 16, a = f => Math.PI * (1 - f);
  const pt = (f, r) => [cx + r * Math.cos(a(f)), cy - r * Math.sin(a(f))];
  const arco = (f0, f1) => { const [x0, y0] = pt(f0, R), [x1, y1] = pt(f1, R); return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`; };
  const svg = s('svg', { viewBox: `0 0 ${Wd} ${Hd}`, width: Wd, height: Hd, role: 'img', 'aria-label': o.aria, class: 'gauge' });
  s('path', { d: arco(0, 1), class: 'g-pista', 'stroke-width': w }, svg);
  const f = Math.max(0.004, Math.min(1, o.valor));
  s('path', { d: arco(0, f), class: 'g-valor', 'stroke-width': w }, svg);
  const [mx0, my0] = pt(o.marca, R - w / 2 - 4), [mx1, my1] = pt(o.marca, R + w / 2 + 6);
  s('line', { x1: mx0, y1: my0, x2: mx1, y2: my1, class: 'g-marca' }, svg);
  s('text', { x: cx, y: cy - 14, 'text-anchor': 'middle', class: 'g-num' }, svg).textContent = o.texto;
  s('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', class: 'cen-l' }, svg).textContent = o.etq;
  box.append(h('div', { class: 'gauge-caja' }, svg, h('p', { class: 'sub', text: o.pie })));
}

// ---------- series derivadas de datos.json ----------
const ultimoPeriodo = D => ({ ultA: D.produccion.ultimo_mes.slice(0, 4), ultM: +D.produccion.ultimo_mes.slice(5) });
const prodAnio = (D, m, a) => { const P = D.produccion, v = P.minerales[m].valores; let t = 0; P.fechas.forEach((l, i) => { if (l.startsWith(a + '-') && v[i] != null) t += v[i]; }); return t; };
const prodYtd = (D, m, a, hasta) => sumaPeriodo(D.produccion.fechas, D.produccion.minerales[m].valores, +a, hasta);
function precioAnual(D, m) {
  const v = D.precios.valores[m]; if (!v) return null;
  const sum = {}, n = {};
  D.precios.fechas.forEach((l, i) => { const y = l.slice(0, 4); if (v[i] != null) { sum[y] = (sum[y] || 0) + v[i]; n[y] = (n[y] || 0) + 1; } });
  return Object.fromEntries(Object.keys(sum).map(y => [y, sum[y] / n[y]]));
}
function sumaPeriodo(fechas, vals, anio, hasta) {
  return fechas.reduce((a, l, i) => { const [y, m] = l.split('-').map(Number); return y === anio && m <= hasta && vals[i] != null ? a + vals[i] : a; }, 0);
}
function spark(vals) {
  const v = vals.filter(x => x != null).slice(-22);
  const W = 88, Hh = 34, bw = 2.4, paso = W / v.length, lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
  const svg = s('svg', { viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, 'aria-hidden': 'true', class: 'spark' });
  v.forEach((x, i) => {
    const alto = 6 + (x - lo) / r * (Hh - 8), ult = i >= v.length - 2;
    s('rect', { x: (i * paso + (paso - bw) / 2).toFixed(1), y: Hh - alto, width: bw, height: alto, rx: 1.2, style: `fill:var(${ult ? '--ink' : '--axis'})` }, svg);
  });
  return svg;
}
const ventanaMeses = () => +G.ventana * 12;
const ventanaAnios = () => +G.ventana;
const etqAnioParcial = (a, ultA, ultM) => String(a) === ultA && ultM < 12 ? `${a} (ene–${MES[ultM - 1]})` : String(a);


// ---------- modelos estadísticos (modelos.json: filtro de Kalman y auto-ARIMA calculados con statsmodels) ----------
let MOD = null;
const MODO = {};   // modo elegido por tipo de gráfico (producción, precio, exportaciones, empleo); se conserva al cambiar de mineral
const mesSig = (l, k) => { let [y, m] = l.split('-').map(Number); m += k; y += Math.floor((m - 1) / 12); m = (m - 1) % 12 + 1; return y + '-' + String(m).padStart(2, '0'); };
function selectorModelo(c, bloque, clave, redibuja) {
  const M = MOD && MOD.series[clave];
  if (!c.selModelo) {
    const seg = h('div', { class: 'seg modelo', role: 'group', 'aria-label': 'Modelo estadístico sobre la serie' },
      [['no', 'Sin modelo', 'Solo los datos'], ['kalman', 'Kalman', 'Nivel y tendencia por filtro de Kalman'], ['arima', 'Auto-ARIMA', 'Pronóstico a 12 meses con auto-ARIMA']].map(([k, tx, ti]) =>
        h('button', { type: 'button', text: tx, title: ti, 'data-k': k, onclick: () => { MODO[c.bloqueModelo] = k; c.redibuja(); } })));
    const meta = c.el.querySelector('.meta') || c.el.querySelector('.dentro');
    meta.append(seg); c.selModelo = seg;
  }
  c.bloqueModelo = bloque; c.redibuja = redibuja;
  c.selModelo.hidden = !M;
  const modo = M ? (MODO[bloque] || 'no') : 'no';
  [...c.selModelo.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === modo)));
  return M ? modo : 'no';
}
// capas para drawLine: la serie con sus fechas ya recortadas (ini = posición del primer mes mostrado dentro de `fechas`)
function capasModelo(modo, clave, fechas, ini, obs, fmt) {
  const M = MOD.series[clave], pos = fechas.indexOf(M.desde), fin = pos + M.n - 1, ultObs = fechas.indexOf(M.hasta);
  const alinea = a => fechas.map((_, i) => (i >= pos && i <= fin ? a[i - pos] : null)).slice(ini);
  const lab = fechas.slice(ini);
  if (modo === 'kalman') {
    const k = M.kalman, pc = k.pendiente_pct;
    return { labels: lab, series: [{ name: 'Nivel (filtro de Kalman)', color: '--s4', values: alinea(k.nivel), sinPunto: true }],
      bandas: [{ name: 'Banda 95%', color: '--s4', op: .18, fueraEscala: true, lo: alinea(k.lo), hi: alinea(k.hi) }],
      nota: `Filtro de Kalman: modelo de nivel y tendencia local (suavizado con todos los datos), con banda al 95% de la incertidumbre del nivel. Tendencia del último mes: ${pc == null ? num(k.pendiente, 3) : (pc >= 0 ? '+' : '') + num(pc, 2) + '% por mes'}. Es un alisado estadístico de la propia serie, no un dato oficial.` };
  }
  const a = M.arima, H = a.media.length, labels = [...lab], pad = [];
  for (let j = 1; j <= H; j++) labels.push(mesSig(fechas[ultObs], j));
  const ultV = obs[ultObs], desde = ultObs - ini;
  const arr = (v, ancla) => labels.map((_, i) => i === desde && ancla != null ? ancla : i > desde ? v[i - desde - 1] : null);
  const corteIdx = desde, p = a.prueba;
  return { labels, series: [{ name: 'Pronóstico (auto-ARIMA)', color: '--s4', dash: true, values: arr(a.media, ultV), sinPunto: true }],
    bandas: [{ name: 'Rango 95%', color: '--s4', op: .12, fueraEscala: true, lo: arr(a.lo95, ultV), hi: arr(a.hi95, ultV) }, { name: 'Rango 80%', color: '--s4', op: .2, lo: arr(a.lo80, ultV), hi: arr(a.hi80, ultV) }], corte: corteIdx,
    nota: `Auto-ARIMA: SARIMA(${a.orden.join(',')})(${a.estacional.slice(0, 3).join(',')})${a.estacional[3] ? '12' : ''} elegido entre varios por AICc${M.log ? ', ajustado sobre el logaritmo de la serie' : ''}. Pronóstico a ${H} meses con rangos al 80% y 95%.` +
      (p ? ` Prueba con los últimos ${p.meses} meses (modelo reajustado sin ellos): error medio ${num(p.mape, 1)}%, frente a ${num(p.mape_ingenuo, 1)}% de repetir el mismo mes del año anterior${p.mape > p.mape_ingenuo ? '; en esta serie el modelo no mejora esa regla simple, tómalo con cautela' : ''}.` : '') +
      ' Es una proyección estadística de la propia serie, no un pronóstico oficial: no conoce paradas, proyectos nuevos ni cambios de precio.' };
}
const LEY_MOD = { kalman: [{ name: 'Nivel (Kalman)', color: '--s4' }], arima: [{ name: 'Pronóstico auto-ARIMA', color: '--s4' }] };

// =====================================================================
// Gráficos reutilizables: cada uno lee los filtros globales (G)
// =====================================================================
const NOTA_PROD = 'Solo etapa concentración, la que suma el Boletín Estadístico Minero; no se suman etapas distintas. Cada año tiene su fecha de corte en el catálogo de descargas (los archivos de 2001 a 2022 no la traen) y las cifras recientes se revisan. Hasta 2019 MINEM publica un Excel por mineral; el hierro de 2001 a 2013 viene en toneladas largas finas (aquí convertido a TMF). El oro de 2001-2004 y 2015-2019 incluye la estimación de productores artesanales por región que MINEM suma al total nacional, y esa parte no tiene departamento.';
const depClave = (obj) => Object.entries(obj || {}).filter(([k]) => claveDep(k) === G.dep).reduce((a, [, v]) => a + v, 0);

// serie mensual de un mineral: nacional, o la del departamento elegido (suma las claves que comparten nombre, p. ej. Lima y Lima provincia)
const hayDep = () => G.dep && G.dep !== 'TODOS';
function serieMensual(D, m) {
  const P = D.produccion, mm = P.minerales[m];
  if (!hayDep() || !mm.dep) return mm.valores;
  const out = P.fechas.map(() => null);
  Object.entries(mm.dep).filter(([k]) => claveDep(k) === G.dep).forEach(([, l]) => l.forEach((v, i) => { if (v != null) out[i] = (out[i] || 0) + v; }));
  return out;
}
function pTendencia(c, D, m) {
  const P = D.produccion, mm = P.minerales[m], u = mm.unidad, vm = serieMensual(D, m), todo = P.fechas.map((_, i) => vm[i] ?? null), ma = mediaMovil(todo), dp = hayDep();
  const n = ventanaMeses(), ini = n && P.fechas.length > n ? P.fechas.length - n : 0, lab = P.fechas.slice(ini), clave = 'produccion.' + m;
  const modo = dp ? (selectorModelo(c, 'produccion', clave, () => pTendencia(c, D, m)), c.selModelo.hidden = true, 'no') : selectorModelo(c, 'produccion', clave, () => pTendencia(c, D, m)), fmt = v => num(v, v < 100 ? 1 : 0);
  const cap = modo === 'no' ? null : capasModelo(modo, clave, P.fechas, ini, todo, fmt);
  c.setTitle(`Producción mensual de ${m.toLowerCase()}${dp ? ' en ' + nomDep() : ''}`);
  c.setSub(`${u}${mm.tlf_hasta ? ` (hasta ${mm.tlf_hasta}, convertido de toneladas largas finas)` : ''} · MINEM · ${mesLargo(lab[0])} a ${mesLargo(cap ? cap.labels[cap.labels.length - 1] : P.ultimo_mes)}`);
  c.setNota(NOTA_PROD + (dp ? ' Por departamento se suma solo lo que MINEM atribuye a cada uno (no incluye el estimado artesanal sin departamento) y los modelos estadísticos no se aplican.' : '') + (cap ? ' ' + cap.nota : ''));
  c.setLegend([{ name: 'Mensual', color: GRIS }, { name: 'Media móvil de 12 meses', color: '--ink' }, ...(cap ? LEY_MOD[modo] : [])], 'line');
  c.render(() => drawLine(c, { labels: cap ? cap.labels : lab, series: [{ name: 'Mensual', color: GRIS, values: todo.slice(ini) }, { name: 'Media móvil 12 meses', color: '--ink', values: ma.slice(ini) }, ...(cap ? cap.series : [])], bandas: cap && cap.bandas, corte: cap && cap.corte, fmt, aria: `Producción mensual de ${m.toLowerCase()} con media móvil de 12 meses${cap ? ' y ' + (modo === 'kalman' ? 'filtro de Kalman' : 'pronóstico auto-ARIMA') : ''}` }));
  c.setTable(['Mes', u], lab.map((l, i) => [mesLargo(l), num(todo[ini + i] ?? 0, 1)]).reverse());
}
function pHeat(c, D, m) {
  const P = D.produccion, mm = P.minerales[m], anios = Object.keys(mm.top).sort().slice(-12), vm = serieMensual(D, m);
  const filas = anios.map(a => ({ etq: a, valores: MES.map((_, j) => { const i = P.fechas.indexOf(`${a}-${String(j + 1).padStart(2, '0')}`); return i < 0 ? null : (vm[i] ?? null); }) }));
  c.setTitle(`Estacionalidad de ${m.toLowerCase()}${hayDep() ? ' en ' + nomDep() : ''}: mes por mes`);
  c.setSub('cada fila es un año; más oscuro = mes sobre el promedio de su año · MINEM');
  c.setNota('Cada celda se compara con el promedio mensual de su propio año, por eso se ve el patrón de paradas, lluvias o mantenimiento y no el crecimiento de largo plazo. Pasa el cursor para ver el valor.');
  c.render(() => drawHeat(c, { filas, fmt: v => num(v, v < 100 ? 1 : 0), unidad: mm.unidad, aria: `Producción mensual de ${m.toLowerCase()} por año, comparada con el promedio del año` }));
  c.setTable(['Año', ...MES], filas.map(f => [f.etq, ...f.valores.map(v => v == null ? '—' : num(v, 0))]).reverse());
}
function pPrecio(c, D, m) {
  const pr = D.precios, v = pr.valores[m];
  if (!v) { c.setTitle(`Precio: ${tc(m)}`); c.setSub(''); selectorModelo(c, 'precios', 'precios.' + m, () => {}); c.render(() => c.box.replaceChildren(h('p', { class: 'vacio', text: 'BCRP no publica un precio de exportación para este mineral.' }))); return; }
  const n = ventanaMeses(), ini = n && pr.fechas.length > n ? pr.fechas.length - n : 0, lab = pr.fechas.slice(ini), u = pr.unidad[m], ma = mediaMovil(v), clave = 'precios.' + m;
  const modo = selectorModelo(c, 'precios', clave, () => pPrecio(c, D, m)), fmt = x => num(x, x < 20 ? 2 : 1);
  const cap = modo === 'no' ? null : capasModelo(modo, clave, pr.fechas, ini, v, fmt);
  c.setTitle(`Precio de exportación: ${tc(m)}`);
  c.setSub(`${u} · mensual · BCRP${nacSi()}`);
  c.setNota('Son precios de exportación, no cotizaciones LME ni LBMA.' + (cap ? ' ' + cap.nota : ''));
  c.setLegend([{ name: 'Mensual', color: GRIS }, { name: 'Media móvil de 12 meses', color: '--ink' }, ...(cap ? LEY_MOD[modo] : [])], 'line');
  c.render(() => drawLine(c, { labels: cap ? cap.labels : lab, series: [{ name: 'Mensual', color: GRIS, values: v.slice(ini) }, { name: 'Media móvil 12 meses', color: '--ink', values: ma.slice(ini) }, ...(cap ? cap.series : [])], bandas: cap && cap.bandas, corte: cap && cap.corte, fmt, aria: `Precio de exportación mensual del ${m.toLowerCase()}` }));
  c.setTable(['Mes', u], lab.map((l, i) => [mesLargo(l), num(v[ini + i], 2)]).reverse());
}
function pExport(c, D, m) {
  const ex = D.exportaciones, v = ex.valores[m], clave = 'exportaciones.' + m;
  c.setTitle(`Exportaciones: ${tc(m)}`); c.setSub('millones de US$ FOB · mensual · BCRP' + nacSi());
  c.setNota('Valor FOB de las exportaciones mineras tradicionales; la serie empieza en 2012.');
  if (!v) { selectorModelo(c, 'exportaciones', clave, () => {}); c.render(() => c.box.replaceChildren(h('p', { class: 'vacio', text: 'BCRP no publica exportaciones separadas de este mineral.' }))); return; }
  const n = ventanaMeses(), ini = n && ex.fechas.length > n ? ex.fechas.length - n : 0, lab = ex.fechas.slice(ini), fmt = x => num(x, 1);
  const modo = selectorModelo(c, 'exportaciones', clave, () => pExport(c, D, m));
  const cap = modo === 'no' ? null : capasModelo(modo, clave, ex.fechas, ini, v, fmt);
  if (cap) c.setNota('Valor FOB de las exportaciones mineras tradicionales; la serie empieza en 2012. ' + cap.nota);
  c.setLegend([{ name: 'Mensual', color: GRIS }, { name: 'Media móvil de 12 meses', color: '--ink' }, ...(cap ? LEY_MOD[modo] : [])], 'line');
  c.render(() => drawLine(c, { labels: cap ? cap.labels : lab, series: [{ name: 'Mensual', color: GRIS, values: v.slice(ini) }, { name: 'Media móvil 12 meses', color: '--ink', values: mediaMovil(v).slice(ini) }, ...(cap ? cap.series : [])], bandas: cap && cap.bandas, corte: cap && cap.corte, fmt, aria: `Exportaciones mensuales de ${m.toLowerCase()}` }));
  c.setTable(['Mes', 'US$ millones'], lab.map((l, i) => [mesLargo(l), num(v[ini + i], 1)]).reverse());
}
function pExpDonut(c, D) {
  const ex = D.exportaciones, a = +G.anio, ult = ex.fechas[ex.fechas.length - 1], hasta = String(a) === ult.slice(0, 4) ? +ult.slice(5) : 12;
  const por = Object.keys(ex.valores).filter(k => k !== 'TOTAL MINEROS' && k !== 'RESTO DE MINEROS').map(k => [k, sumaPeriodo(ex.fechas, ex.valores[k], a, hasta)]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]);
  const grandes = por.slice(0, 5), resto = por.slice(5).reduce((q, x) => q + x[1], 0) + sumaPeriodo(ex.fechas, ex.valores['RESTO DE MINEROS'], a, hasta);
  const rows = [...grandes.map(([k, v], i) => ({ name: tc(k), value: v, color: '--s' + (i + 1) })), { name: 'Resto', value: resto, color: GRIS }];
  c.setTitle(`Exportaciones por mineral, ${a}`); c.setSub(`US$ FOB · ene–${MES[hasta - 1]} · BCRP${nacSi()}`);
  c.setNota('Serie desde 2012.');
  c.render(() => a < 2012 ? c.box.replaceChildren(h('p', { class: 'vacio', text: 'Las exportaciones por mineral empiezan en 2012.' })) : drawDonut(c, { rows, fmt: v => 'US$ ' + compact(v * 1e6), centro: compact(rows.reduce((q, r) => q + r.value, 0) * 1e6), centroEtq: 'US$ exportados', aria: 'Reparto de las exportaciones mineras por mineral' }));
  c.setTable(['Mineral', 'US$ millones'], rows.map(r => [r.name, num(r.value, 1)]));
}
function pScatter(c, D, m) {
  const pa = precioAnual(D, m), mm = D.produccion.minerales[m], { ultA, ultM } = ultimoPeriodo(D), lastFull = ultM < 12 ? +ultA - 1 : +ultA;
  const puntos = pa ? Object.keys(mm.top).sort().filter(a => +a <= lastFull && pa[a] != null).map(a => ({ etq: a, x: pa[a], y: prodAnio(D, m, a) })) : [];
  c.setTitle(`${tc(m)}: ¿se produce más cuando sube el precio?`);
  c.setSub(`un punto por año, de ${puntos.length ? puntos[0].etq : '—'} a ${puntos.length ? puntos[puntos.length - 1].etq : '—'} · la línea une los años en orden`);
  c.setNota('Precio: promedio anual del precio de exportación (BCRP). Producción: suma anual de la etapa concentración (MINEM). El año en curso no se incluye porque está incompleto. Una correlación no prueba causa: la producción minera responde al precio con años de retraso (proyectos, ampliaciones).');
  const u = D.precios.unidad[m] || '';
  c.render(() => drawScatter(c, { puntos, xTitulo: `precio promedio anual (${u})`, yTitulo: `producción anual (${mm.unidad})`, xNombre: 'Precio', yNombre: 'Producción', xFmt: v => num(v, v < 20 ? 2 : 0), yFmt: v => num(v, 0), aria: `Producción anual de ${m.toLowerCase()} frente al precio promedio anual` }));
  c.setTable(['Año', `Precio (${u})`, `Producción (${mm.unidad})`], puntos.map(p => [p.etq, num(p.x, 2), num(p.y, 0)]).reverse());
}
function pInversion(c, D) {
  const I = D.inversion, ultimo = mesLargo(I.ultimo_mes), ultAnio = I.anios[I.anios.length - 1];
  const { anios, series } = invSeries(D, G.dep === 'TODOS' ? 'TODOS' : Object.keys(I.datos).find(k => claveDep(k) === G.dep) || 'TODOS', ventanaAnios());
  c.setTitle(`Inversión minera por rubro${G.dep === 'TODOS' ? '' : ': ' + NOMBRE_DEP(G.dep)}`);
  c.setSub('millones de US$ por año · MINEM');
  c.setNota(`El último año llega solo hasta ${ultimo}. Hasta marzo de 2009 son declaraciones trimestrales de inversiones mayores a US$100,000, no comparables de forma directa con el resto.`);
  c.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
  c.render(() => drawStack(c, { cats: anios, series, fmt: v => num(v, 1), catLabel: a => a === ultAnio ? a + '*' : String(a), catTip: a => a === ultAnio ? `${a} (hasta ${ultimo})` : String(a), aria: 'Inversión minera anual apilada por rubro' }));
  c.setTable(['Año', ...series.map(x => x.name), 'Total'], anios.map((a, i) => { const vs = series.map(x => x.values[i]); return [String(a), ...vs.map(v => num(v, 1)), num(vs.reduce((p, q) => p + q, 0), 1)]; }).reverse());
}
function pEmpleo(c, D) {
  const E = D.empleo, k = G.dep === 'TODOS' ? null : Object.keys(E.valores).find(x => claveDep(x) === G.dep);
  const vals = k ? E.valores[k] : empleoTotal(D), nombre = k ? NOMBRE_DEP(G.dep) : 'Todo el Perú', fmt = v => num(v);
  const modo = selectorModelo(c, 'empleo', k ? 'empleo.__' : 'empleo.NACIONAL', () => pEmpleo(c, D));
  const cap = modo === 'no' ? null : capasModelo(modo, 'empleo.NACIONAL', E.fechas, 0, vals, fmt);
  c.setTitle(`Empleo minero directo: ${nombre}`); c.setSub('trabajadores · mensual · MINEM (ESTAMIN)');
  c.setNota('La serie empieza en 2020, cuando MINEM pasó a usar la Declaración Estadística Mensual; no es comparable con la serie anual 2015-2019 del boletín.' + (cap ? ' ' + cap.nota : '') + (cap ? ' Con solo unos 6 años de datos el modelo tiene poca historia: las bandas son anchas.' : ''));
  c.setLegend(cap ? [{ name: nombre, color: '--s1' }, ...LEY_MOD[modo]] : [], 'line');
  c.render(() => drawLine(c, { labels: cap ? cap.labels : E.fechas, series: [{ name: nombre, color: '--s1', values: vals }, ...(cap ? cap.series : [])], bandas: cap && cap.bandas, corte: cap && cap.corte, fmt, aria: `Empleo minero mensual: ${nombre}` }));
  c.setTable(['Mes', 'Trabajadores'], E.fechas.map((l, i) => [mesLargo(l), num(vals[i] ?? 0)]).reverse());
}
function pCanon(c, D, nivel) {
  const T = D.transferencias, ultAnio = canonSeries(D, 'TODOS', 'TODOS').anios.slice(-1)[0];
  const depRaw = G.dep === 'TODOS' ? 'TODOS' : (T.filas.find(f => claveDep(f[1]) === G.dep) || [0, 'TODOS'])[1];
  const { anios, series } = canonSeries(D, nivel, depRaw), ini = ventanaAnios() && anios.length > ventanaAnios() ? anios.length - ventanaAnios() : 0;
  const ss = series.map(x => ({ ...x, values: x.values.slice(ini) })), an = anios.slice(ini), mUlt = MES[T.ultimo_mes - 1];
  c.setTitle(`Canon y regalías mineras${G.dep === 'TODOS' ? '' : ': ' + NOMBRE_DEP(G.dep)}`); c.setSub('millones de S/ acreditados por año · MEF');
  c.setNota(`Solo recursos autorizados. El último año llega hasta ${mUlt} de ${ultAnio}. La regalía contractual aparece desde 2016 y la vigencia de minas desde 2024. FOCAM y el canon gasífero no se incluyen porque son de gas.`);
  c.setLegend(ss.filter(x => x.values.some(v => v > 0)).map(x => ({ name: x.name, color: x.color })), 'sq');
  c.render(() => drawStack(c, { cats: an, series: ss, fmt: v => num(v, 1), catLabel: a => a === ultAnio ? a + '*' : String(a), catTip: a => a === ultAnio ? `${a} (hasta ${mUlt})` : String(a), aria: 'Canon y regalías mineras por año' }));
  c.setTable(['Año', ...ss.map(x => x.name), 'Total'], an.map((a, i) => { const vs = ss.map(x => x.values[i]); return [String(a), ...vs.map(v => num(v, 1)), num(vs.reduce((p, q) => p + q, 0), 1)]; }).reverse());
}
function pSunat(c, D) {
  const S = D.sunat, series = sunatSeries(D);
  c.setTitle('Recaudación de la minería metálica'); c.setSub('millones de S/ por año · SUNAT, tributos internos' + nacSi());
  c.setNota('Actividad declarada por los contribuyentes en su RUC (CIIU Rev. 3 códigos 1310 y 1320). Queda por debajo del Boletín Estadístico Minero; si se suma el código 1429 (otras minas y canteras) se acerca a menos de 1.5% de diferencia, pero MINEM no documenta qué códigos usa. Los montos están en soles; el Excel de SUNAT los muestra en miles. Es nacional: SUNAT no publica este cuadro por departamento.');
  c.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
  c.render(() => drawStack(c, { cats: S.anios, series, fmt: v => num(v, 0), catLabel: String, aria: 'Recaudación anual de la minería metálica por concepto' }));
  c.setTable(['Año', ...series.map(x => x.name), 'Total'], S.anios.map((a, i) => { const vs = series.map(x => x.values[i]); return [String(a), ...vs.map(v => num(v, 0)), num(vs.reduce((p, q) => p + q, 0), 0)]; }).reverse());
}
// producción por departamento a lo largo de los años: los 6 mayores y "Otros"
function pDepAnios(c, D, m) {
  const pd = D.prod_dep[m] || {}, anios = Object.keys(pd).sort(), n = ventanaAnios(), an = n && anios.length > n ? anios.slice(-n) : anios;
  const tot = {}; an.forEach(a => Object.entries(pd[a]).forEach(([d, v]) => { const k = claveDep(d); tot[k] = (tot[k] || 0) + v; }));
  const top = Object.entries(tot).sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
  const series = top.map((k, i) => ({ name: NOMBRE_DEP(k), color: '--s' + (i + 1), values: an.map(a => Object.entries(pd[a]).filter(([d]) => claveDep(d) === k).reduce((q, [, v]) => q + v, 0)) }));
  series.push({ name: 'Otros', color: GRIS, values: an.map((a, i) => Object.values(pd[a]).reduce((q, v) => q + v, 0) - series.reduce((q, se) => q + se.values[i], 0)) });
  const u = D.produccion.minerales[m].unidad, { ultA, ultM } = ultimoPeriodo(D);
  c.setTitle(`${tc(m)}: quién produjo cada año`); c.setSub(`${u} por año y departamento · los 6 mayores · MINEM`);
  c.setNota('Cada cifra se asigna al departamento que MINEM indica para la unidad minera. Sin el oro artesanal de 2001-2004 y 2015-2019, que MINEM publica por región y no por departamento. El último año es parcial.');
  c.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
  c.render(() => drawStack(c, { cats: an, series, fmt: v => num(v, 0), catLabel: a => a === ultA ? a + '*' : a, catTip: a => etqAnioParcial(a, ultA, ultM), aria: `Producción anual de ${m.toLowerCase()} por departamento` }));
  c.setTable(['Año', ...series.map(x => x.name)], an.map((a, i) => [a, ...series.map(x => num(x.values[i], 0))]).reverse());
}

// ---------- señales para vigilar: todo se calcula de los datos ----------
function alertasDe(D) {
  const m = G.mineral, a = G.anio, { ultA, ultM } = ultimoPeriodo(D), mm = D.produccion.minerales[m], u = mm.unidad, mn = tc(m).toLowerCase();
  const hasta = a === ultA ? ultM : 12, A = [];
  const tot = prodAnio(D, m, a), top = mm.top[a] || [];
  if (top.length >= 3 && tot > 0) {
    const sh = top.slice(0, 3).reduce((q, x) => q + x[1], 0) / tot * 100;
    A.push({ nivel: sh > 60 ? 'alta' : sh > 40 ? 'media' : 'ok', t: 'Concentración de titulares', x: `Los 3 mayores titulares de ${mn} (${top.slice(0, 3).map(x => tc(x[0].toLowerCase()).replace(/ S\.?A\.?A?\.?$| S\.?A\.?C\.?$/i, '')).join(', ')}) aportan ${sh.toFixed(0)}% de la producción de ${a}.` });
  }
  const y1 = prodYtd(D, m, a, hasta), y0 = prodYtd(D, m, +a - 1, hasta);
  if (y0 > 0 && y1 > 0) { const d = (y1 / y0 - 1) * 100; A.push({ nivel: d < -8 ? 'alta' : d < -3 ? 'media' : 'ok', t: 'Producción frente al año anterior', x: `${tc(m)} ene–${MES[hasta - 1]} ${a}: ${d >= 0 ? '+' : ''}${d.toFixed(1)}% frente al mismo periodo de ${+a - 1} (${compact(y1)} ${u}).` }); }
  const fa = D.produccion.fechas, iM = fa.indexOf(`${a}-${String(hasta).padStart(2, '0')}`), iP = fa.indexOf(`${+a - 1}-${String(hasta).padStart(2, '0')}`);
  if (iM >= 0 && iP >= 0 && mm.valores[iP] > 0) { const d = (mm.valores[iM] / mm.valores[iP] - 1) * 100; A.push({ nivel: d < -15 ? 'alta' : d < -5 ? 'media' : 'ok', t: 'Último mes', x: `${mesLargo(fa[iM])}: ${d >= 0 ? '+' : ''}${d.toFixed(1)}% frente a ${mesLargo(fa[iP])}.` }); }
  const pd = (D.prod_dep[m] || {})[a] || {}, tp = Object.values(pd).reduce((q, v) => q + v, 0), mayor = Object.entries(pd).sort((x, y) => y[1] - x[1])[0];
  if (mayor && tp > 0) { const sh = mayor[1] / tp * 100; A.push({ nivel: sh > 55 ? 'alta' : sh > 40 ? 'media' : 'ok', t: 'Concentración geográfica', x: `${NOMBRE_DEP(mayor[0])} concentra ${sh.toFixed(0)}% de la producción de ${mn} en ${a}.` }); }
  const T = D.transferencias, anioC = canonSeries(D, 'TODOS', 'TODOS').anios.filter(y => y < +ultA || T.ultimo_mes === 12).slice(-1)[0], porDep = {};
  T.filas.filter(f => f[3] === anioC && ['090', '208', '733', '196'].includes(f[2])).forEach(f => { const k = claveDep(f[1]); porDep[k] = (porDep[k] || 0) + f[4]; });
  const tc_ = Object.values(porDep).reduce((q, v) => q + v, 0), mc = Object.entries(porDep).sort((x, y) => y[1] - x[1])[0];
  if (mc && tc_ > 0) { const sh = mc[1] / tc_ * 100; A.push({ nivel: sh > 35 ? 'alta' : sh > 20 ? 'media' : 'ok', t: 'Dependencia fiscal', x: `${NOMBRE_DEP(mc[0])} recibe ${sh.toFixed(0)}% del canon y las regalías de ${anioC}; si su producción cae, sus presupuestos locales lo sienten primero.` }); }
  const preliminar = a === ultA;
  A.push({ nivel: preliminar ? 'media' : 'ok', t: 'Calidad del dato', x: preliminar ? `Las cifras de ${a} son preliminares (corte MINEM ${D.cortes.MINEM}) y se revisan; MINEM ha corregido años viejos, por ejemplo la plata de 2018-2019 subió cerca de 4% en el Anuario 2022.` : `Las cifras de ${a} ya pasaron por revisiones de MINEM; los Anuarios de 2022 en adelante publican una serie nacional revisada que puede diferir de los archivos por titular.` });
  return A.sort((p, q) => ({ alta: 0, media: 1, ok: 2 }[p.nivel] - { alta: 0, media: 1, ok: 2 }[q.nivel]));
}
const ICONO_ALERTA = { alta: 'M12 3 2 21h20zM12 10v5M12 18v.01', media: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16v.01', ok: 'M5 13l4 4L19 7' };
const ETQ_ALERTA = { alta: 'Atención', media: 'Vigilar', ok: 'Normal' };
function pintaAlertas(box, A) {
  box.replaceChildren(...A.map(a => {
    const v = s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s('path', { d: ICONO_ALERTA[a.nivel] }, v);
    return h('div', { class: 'alerta ' + a.nivel }, h('span', { class: 'al-i' }, v), h('div', {}, h('div', { class: 'al-t' }, h('b', { text: a.t }), h('span', { class: 'al-e', text: ETQ_ALERTA[a.nivel] })), h('p', { text: a.x })));
  }));
}

// =====================================================================
// Indicadores (tarjetas con cambio) que leen los filtros globales
// =====================================================================
const pad2 = n => String(n).padStart(2, '0');
const nomDep = () => G.dep === 'TODOS' ? 'Todo el Perú' : NOMBRE_DEP(G.dep);
function hastaDe(D, a) { const { ultA, ultM } = ultimoPeriodo(D); return String(a) === ultA ? ultM : 12; }

function tProd(D) {
  const m = G.mineral, a = G.anio, hasta = hastaDe(D, a), P = D.produccion, mm = P.minerales[m], u = mm.unidad, mn = tc(m).toLowerCase(), { ultA } = ultimoPeriodo(D);
  if (G.dep === 'TODOS') {
    const y1 = prodYtd(D, m, a, hasta), y0 = prodYtd(D, m, +a - 1, hasta), iFin = P.fechas.indexOf(`${a}-${pad2(hasta)}`);
    return kpi(`Producción de ${mn}, ${hasta === 12 ? a : `ene–${MES[hasta - 1]} ${a}`}`, `${compact(y1)} ${u}`, `frente a ${hasta === 12 ? +a - 1 : `ene–${MES[hasta - 1]} ${+a - 1}`}`, y1, y0, mm.valores.slice(Math.max(0, iFin - 23), iFin + 1));
  }
  const pd = D.prod_dep[m] || {}, v1 = depClave(pd[a]), v0 = depClave(pd[+a - 1]), t1 = Object.values(pd[a] || {}).reduce((q, v) => q + v, 0);
  return kpi(`${tc(m)} en ${nomDep()}, ${a === ultA && hasta < 12 ? `ene–${MES[hasta - 1]} ${a}` : a}`, v1 ? `${compact(v1)} ${u}` : 'Sin producción', t1 ? `${(v1 / t1 * 100).toFixed(1)}% de la producción nacional` : '', a === ultA && hasta < 12 ? null : v1, v0);
}
function tPrecio(D) {
  const m = G.mineral, a = G.anio, pr = D.precios, v = pr.valores[m], hasta = hastaDe(D, a);
  if (!v) return kpi(`Precio de ${tc(m).toLowerCase()}`, 'Sin dato', 'BCRP no publica este precio');
  let i = pr.fechas.indexOf(`${a}-${pad2(hasta)}`); if (i < 0) i = pr.fechas.reduce((q, l, j) => l <= `${a}-${pad2(hasta)}` ? j : q, -1);
  if (i < 0) return kpi(`Precio de ${tc(m).toLowerCase()}`, 'Sin dato', '');
  const u = pr.unidad[m];
  return kpi(`Precio de ${tc(m).toLowerCase()}${G.dep === 'TODOS' ? '' : ' (nacional)'}, ${mesLargo(pr.fechas[i])}`, `${u.startsWith('¢') ? '¢' : 'US$ '}${num(v[i], v[i] < 20 ? 2 : 0)}`, `${u.replace('¢US$', 'US¢')} · frente a ${i >= 12 ? mesLargo(pr.fechas[i - 12]) : '—'}${G.dep === 'TODOS' ? '' : ' · nacional'}`, i >= 12 ? v[i] : null, v[i - 12], v.slice(Math.max(0, i - 23), i + 1));
}
function tExport(D) {
  const m = G.mineral, a = +G.anio, ex = D.exportaciones, v = ex.valores[m];
  if (!v || a < 2012) return kpi(`Exportaciones de ${tc(m).toLowerCase()}`, 'Sin dato', a < 2012 ? 'La serie empieza en 2012' : 'BCRP no las separa');
  const ult = ex.fechas[ex.fechas.length - 1], hasta = String(a) === ult.slice(0, 4) ? +ult.slice(5) : 12, e1 = sumaPeriodo(ex.fechas, v, a, hasta), e0 = sumaPeriodo(ex.fechas, v, a - 1, hasta);
  return kpi(`Exportaciones de ${tc(m).toLowerCase()}${G.dep === 'TODOS' ? '' : ' (nacional)'}, ${hasta === 12 ? a : `ene–${MES[hasta - 1]} ${a}`}`, 'US$ ' + compact(e1 * 1e6), `frente a ${hasta === 12 ? a - 1 : `ene–${MES[hasta - 1]} ${a - 1}`}${G.dep === 'TODOS' ? '' : ' · nacional'}`, a - 1 >= 2012 ? e1 : null, e0);
}
const depInvKey = D => G.dep === 'TODOS' ? 'TODOS' : (Object.keys(D.inversion.datos).find(k => claveDep(k) === G.dep) || 'TODOS');
function invTotal(D, a) { const s_ = invSeries(D, depInvKey(D), 0), i = s_.anios.indexOf(+a); return i < 0 ? null : s_.series.reduce((q, x) => q + x.values[i], 0) * 1e6; }
function tInv(D) {
  const I = D.inversion, a = +G.anio, parcial = a === I.anios[I.anios.length - 1], v1 = invTotal(D, a), v0 = invTotal(D, a - 1);
  if (v1 == null) return kpi('Inversión minera', 'Sin dato', '');
  const nacional = G.dep === 'TODOS';
  if (parcial && nacional) return kpi(`Inversión minera, ene–${MES[+I.ultimo_mes.slice(5) - 1]} ${a}`, 'US$ ' + compact(I.ytd[a]), `${nomDep()} · frente a ${a - 1}`, I.ytd[a], I.ytd[a - 1]);
  return kpi(`Inversión minera, ${parcial ? `ene–${MES[+I.ultimo_mes.slice(5) - 1]} ${a}` : a}`, 'US$ ' + compact(v1), nomDep() + (parcial ? ' · año en curso' : ''), parcial ? null : v1, v0);
}
function tEmpleo(D) {
  const E = D.empleo, a = G.anio, k = G.dep === 'TODOS' ? null : Object.keys(E.valores).find(x => claveDep(x) === G.dep);
  const v = k ? E.valores[k] : empleoTotal(D); let i = -1; E.fechas.forEach((l, j) => { if (l.startsWith(a + '-')) i = j; });
  if (i < 0) return kpi('Empleo minero directo', 'Sin dato', 'La serie empieza en 2020');
  return kpi(`Empleo minero directo, ${mesLargo(E.fechas[i])}`, num(v[i]), `${nomDep()} · frente a ${i >= 12 ? mesLargo(E.fechas[i - 12]) : '—'}`, i >= 12 ? v[i] : null, v[i - 12], v.slice(Math.max(0, i - 23), i + 1));
}
function canonTotalAnio(D, a, nivel = 'TODOS') {
  const T = D.transferencias, depRaw = G.dep === 'TODOS' ? 'TODOS' : (T.filas.find(f => claveDep(f[1]) === G.dep) || [0, 'TODOS'])[1], cs = canonSeries(D, nivel, depRaw), i = cs.anios.indexOf(+a);
  return i < 0 ? null : cs.series.reduce((q, x) => q + x.values[i], 0) * 1e6;
}
function tCanon(D) {
  const T = D.transferencias, a = +G.anio, ultC = canonSeries(D, 'TODOS', 'TODOS').anios.slice(-1)[0], parcial = a === ultC && T.ultimo_mes < 12, v1 = canonTotalAnio(D, a), v0 = canonTotalAnio(D, a - 1);
  if (v1 == null) return kpi('Canon y regalías', 'Sin dato', '');
  return kpi(`Canon y regalías, ${parcial ? `ene–${MES[T.ultimo_mes - 1]} ${a}` : a}`, 'S/ ' + compact(v1), nomDep() + (parcial ? ' · año en curso' : ''), parcial ? null : v1, v0);
}

// =====================================================================
// Secciones
// =====================================================================
const aniosProd = D => Object.keys(D.produccion.minerales.COBRE.top).sort().reverse();
const MAPA_NOTA_PROD = 'Cada cifra va al departamento que MINEM indica para la unidad minera. No incluye el oro artesanal de 2001-2004 y 2015-2019, que MINEM publica por región. Límites: Natural Earth (dominio público), mapa de referencia a escala pequeña. Clic en un departamento para filtrar todo el tablero.';

// pestañas internas de una sección: cada vista es una cuadrícula de dos filas que cabe en pantalla
function vistas(panel, defs) {
  const nav = h('div', { class: 'int-tabs', role: 'tablist', 'aria-label': 'Vistas del panorama' }), grids = [];
  const mostrar = i => { grids.forEach((g, k) => { g.hidden = k !== i; nav.children[k].setAttribute('aria-selected', String(k === i)); }); try { sessionStorage.setItem('vista-' + panel.id, i); } catch (e) {} };
  defs.forEach(([etq, tit], i) => {
    nav.append(h('button', { role: 'tab', type: 'button', 'aria-selected': 'false', title: tit, onclick: () => mostrar(i), text: etq }));
    const g = h('div', { class: 'fit-grid' + (i < 2 ? ' r64' : ''), role: 'tabpanel' }); grids.push(g);
  });
  panel.classList.add('con-fit'); panel.append(nav, ...grids);
  let ini = 0; try { ini = Math.min(defs.length - 1, +sessionStorage.getItem('vista-' + panel.id) || 0); } catch (e) {}
  const vt = new URLSearchParams(location.hash.split('?')[1] || '').get('vt'); if (vt != null && +vt >= 0 && +vt < defs.length) ini = +vt;  // enlace directo a una vista: #resumen?vt=2
  mostrar(ini);
  return grids;
}

function secPanorama(panel, D, ctx) {
  const { ultA, ultM } = ultimoPeriodo(D);
  const kp = h('div', { class: 'kpis seis compacto' });
  const [v1, v2, v3, v4] = vistas(panel, [['Panorama general', 'Producción, precio, exportaciones y empleo'], ['Territorio e inversión', 'Mapa, estacionalidad, inversión y producción por departamento'], ['Canon y recaudación', 'Lo que la minería aporta al Estado'], ['Señales', 'Alertas calculadas con los datos']]);
  // vista 1: fila 1 = tendencia (65%) + ranking de departamentos (35%, con su propio desplazamiento); fila 2 = precio, exportaciones, empleo
  const cT = card(v1, { title: '', sub: '', span: 8, fit: true, descarga: descargaCsv('produccion_metalica_mensual.csv', true) });
  const cR = card(v1, { title: '', sub: '', span: 4, fit: true, scroll: true, nota: MAPA_NOTA_PROD });
  const cP = card(v1, { title: '', sub: '', span: 4, fit: true, descarga: descargaCsv('precios_exportacion_bcrp.csv') });
  const cD = card(v1, { title: '', sub: '', span: 4, fit: true, descarga: descargaCsv('exportaciones_mineras_bcrp.csv') });
  const cE = card(v1, { title: '', sub: '', span: 4, fit: true, descarga: descargaCsv('empleo_minero.csv') });
  // vista 2: mapa + estacionalidad; inversión + producción por departamento a lo largo de los años
  const mapa = tarjetaMapa(v2, { span: 5, vertical: true, fit: true, nota: MAPA_NOTA_PROD });
  const cH = card(v2, { title: '', sub: '', span: 7, fit: true });
  const cI = card(v2, { title: '', sub: '', span: 6, fit: true, descarga: descargaCsv('inversion_minera.csv') });
  const cDA = card(v2, { title: '', sub: '', span: 6, fit: true });
  // vista 3: canon y SUNAT, ocupan toda la altura
  v3.classList.add('una-fila');
  const cC = card(v3, { title: '', sub: '', span: 6, fit: true, descarga: descargaCsv('transferencias_mineras_mef.csv', true) });
  const cS = card(v3, { title: '', sub: '', span: 6, fit: true, descarga: descargaCsv('recaudacion_sunat_a22.csv', true) });
  // vista 4: señales
  v4.classList.add('una-fila', 'sola');
  const al = h('div', { class: 'alertas' }); v4.append(h('div', { class: 'desplaza-vista' }, h('p', { class: 'titular' }), al));
  const frase = v4.querySelector('.titular');
  return {
    usa: ['mineral', 'anio', 'dep', 'ventana'], anios: () => aniosProd(D), etqAnio: a => etqAnioParcial(a, ultA, ultM), ctxKpis: kp,
    update() {
      const m = G.mineral, a = G.anio, mm = D.produccion.minerales[m], u = mm.unidad, hasta = hastaDe(D, a);
      kp.replaceChildren(tProd(D), tPrecio(D), tExport(D), tInv(D), tEmpleo(D), tCanon(D));
      const y1 = prodYtd(D, m, a, hasta), y0 = prodYtd(D, m, +a - 1, hasta), pd = (D.prod_dep[m] || {})[a] || {}, tp = Object.values(pd).reduce((q, v) => q + v, 0), my = Object.entries(pd).sort((x, y) => y[1] - x[1])[0];
      frase.textContent = `${tc(m)}, ${hasta === 12 ? a : `ene–${MES[hasta - 1]} ${a}`}: ${compact(y1)} ${u}${y0 ? `, ${y1 >= y0 ? '+' : '−'}${Math.abs((y1 / y0 - 1) * 100).toFixed(1)}% frente al mismo periodo de ${+a - 1}` : ''}.${my && tp ? ` ${NOMBRE_DEP(my[0])} aporta ${(my[1] / tp * 100).toFixed(0)}% de la producción.` : ''}${G.dep === 'TODOS' ? '' : ` Los indicadores de inversión, empleo y canon corresponden a ${nomDep()}.`}`;
      const pm = { valores: pd, fmt: v => num(v, 0), unidad: u, sel: G.dep, onSel: ctx.setDep };
      cR.setTitle(`${tc(m)} por departamento, ${etqAnioParcial(a, ultA, ultM)}`); cR.setSub(`${u} · clic para filtrar todo el tablero`);
      cR.render(() => rankingDep(cR.box, { ...pm, n: 30 }));
      const t = tablaDep(pd, 0, u); cR.setTable(t.cols, t.filas);
      mapa.pintar({ titulo: `Producción de ${tc(m).toLowerCase()} por departamento, ${etqAnioParcial(a, ultA, ultM)}`, sub: `${u} acumuladas en el año · MINEM, etapa concentración`, ...pm, aria: `Producción de ${m.toLowerCase()} por departamento en ${a}` });
      pTendencia(cT, D, m); pHeat(cH, D, m); pPrecio(cP, D, m); pExpDonut(cD, D); pInversion(cI, D); pEmpleo(cE, D); pDepAnios(cDA, D, m); pCanon(cC, D, 'TODOS'); pSunat(cS, D);
      pintaAlertas(al, alertasDe(D));
    },
  };
}

function secMercado(panel, D, ctx) {
  const { ultA, ultM } = ultimoPeriodo(D);
  const g1 = acto(panel, '1', 'Mercado', 'Precio internacional y exportaciones del mineral elegido.');
  const kp = h('div', { class: 'kpis s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Evolución y relación con la producción');
  const cP = card(g2, { title: '', sub: '', span: 6, descarga: descargaCsv('precios_exportacion_bcrp.csv') }), cE = card(g2, { title: '', sub: '', span: 6, descarga: descargaCsv('exportaciones_mineras_bcrp.csv') });
  const cS = card(g2, { title: '', sub: '', span: 7 }), cD = card(g2, { title: '', sub: '', span: 5 });
  return {
    usa: ['mineral', 'anio', 'ventana'], anios: () => aniosProd(D).filter(a => +a >= 2001), etqAnio: a => etqAnioParcial(a, ultA, ultM),
    update() {
      const m = G.mineral, pr = D.precios.valores[m], a = G.anio, hasta = hastaDe(D, a);
      let mx = null, mn = null;
      if (pr) { const i1 = pr.length - 1, ventana = pr.slice(-12); mx = Math.max(...ventana); mn = Math.min(...ventana); void i1; }
      kp.replaceChildren(tPrecio(D), tExport(D), tProd(D));
      pPrecio(cP, D, m); pExport(cE, D, m); pScatter(cS, D, m); pExpDonut(cD, D);
      void mx; void mn; void hasta;
    },
  };
}

function secProduccion(panel, D, ctx) {
  const { ultA, ultM } = ultimoPeriodo(D);
  const g1 = acto(panel, '1', 'Resumen del año', 'Cuánto se produjo, a qué ritmo y qué tan concentrado está.');
  const kp = h('div', { class: 'kpis tres s8' }), cG = card(g1, { title: 'Ritmo del año', sub: '', span: 4 }); g1.prepend(kp);
  const cH = card(g1, { title: '', sub: '', span: 8 });
  const g2 = acto(panel, '2', 'Dónde y cuándo', 'Territorio, tendencia y estacionalidad.');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, nota: MAPA_NOTA_PROD });
  const cT = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('produccion_metalica_mensual.csv', true) }), cDA = card(g2, { title: '', sub: '', span: 7 });
  const g3 = acto(panel, '3', 'Quiénes y por qué', 'Titulares, evolución territorial, relación con el precio y la serie larga.');
  const cTop = card(g3, { title: '', sub: '', span: 6, nota: 'Los titulares que son personas naturales aparecen tal como los publica MINEM.' }), cSc = card(g3, { title: '', sub: '', span: 6 });
  const cHi = card(g3, { title: '', sub: '', span: 12, descarga: descargaCsv('produccion_metalica_nacional_anual.csv') });
  return {
    usa: ['mineral', 'anio', 'dep', 'ventana'], anios: () => aniosProd(D), etqAnio: a => etqAnioParcial(a, ultA, ultM),
    update() {
      const m = G.mineral, a = G.anio, mm = D.produccion.minerales[m], u = mm.unidad, hasta = hastaDe(D, a), P = D.produccion;
      const tot = prodAnio(D, m, a), top = mm.top[a] || [], nTop = Math.min(3, top.length), sh3 = tot > 0 && nTop >= 1 ? top.slice(0, nTop).reduce((q, x) => q + x[1], 0) / tot * 100 : null;
      const fa = P.fechas, iM = fa.indexOf(`${a}-${pad2(hasta)}`), iP = fa.indexOf(`${+a - 1}-${pad2(hasta)}`);
      const pd = (D.prod_dep[m] || {})[a] || {}, tp = Object.values(pd).reduce((q, v) => q + v, 0), mayor = Object.entries(pd).sort((x, y) => y[1] - x[1])[0], vd = depClave(pd);
      kp.replaceChildren(tProd(D),
        kpi(iM >= 0 ? `Último mes: ${mesLargo(fa[iM])}` : 'Último mes', iM >= 0 ? `${compact(mm.valores[iM] ?? 0)} ${u}` : 'Sin dato', iP >= 0 ? `frente a ${mesLargo(fa[iP])}` : '', iM >= 0 && iP >= 0 ? mm.valores[iM] : null, mm.valores[iP]),
        G.dep === 'TODOS'
          ? kpi(nTop >= 3 || nTop === 0 ? 'Concentración: 3 mayores titulares' : `Concentración: ${nTop === 1 ? 'único titular' : nTop + ' titulares'}`, sh3 == null ? 'Sin dato' : sh3.toFixed(0) + '%', 'de la producción del año', null, null)
          : kpi(`Peso de ${nomDep()}`, tp ? (vd / tp * 100).toFixed(1) + '%' : '—', mayor ? `mayor departamento: ${NOMBRE_DEP(mayor[0])}` : '', null, null));
      // medidor: lo producido en el año frente al año anterior completo; la marca indica lo esperado según los meses transcurridos
      const prev = prodAnio(D, m, String(+a - 1)), y1 = prodYtd(D, m, a, hasta), completo = hasta === 12;
      const ratio = prev > 0 ? y1 / prev : 0, marca = hasta / 12;
      cG.setTitle('Ritmo del año'); cG.setSub(completo ? `${a} frente a ${+a - 1}` : `lo producido ene–${MES[hasta - 1]} ${a} frente a todo ${+a - 1}`);
      cG.setNota(completo ? 'El medidor compara el año completo con el año anterior; la marca está en 100%.' : 'La marca negra señala lo que se esperaría si el ritmo fuera igual al del año anterior: la fracción del año transcurrida. Si la barra pasa la marca, el año va más rápido.');
      cG.render(() => prev > 0 ? drawGauge(cG, { valor: ratio / 1.2, marca: Math.min(marca, 1) / 1.2, texto: (ratio * 100).toFixed(0) + '%', etq: completo ? `del total de ${+a - 1}` : `de todo ${+a - 1}`, pie: completo ? 'El año completo frente al anterior.' : `Marca: ${(marca * 100).toFixed(0)}% del año transcurrido (${hasta} de 12 meses).`, aria: `Producción de ${a} equivale a ${(ratio * 100).toFixed(0)}% del total de ${+a - 1}` }) : cG.box.replaceChildren(h('p', { class: 'vacio', text: 'No hay año anterior para comparar.' })));
      mapa.pintar({ titulo: `Producción de ${tc(m).toLowerCase()} por departamento, ${etqAnioParcial(a, ultA, ultM)}`, sub: `${u} acumuladas en el año · MINEM, etapa concentración`, valores: pd, fmt: v => num(v, 0), unidad: u, sel: G.dep, onSel: ctx.setDep, aria: `Producción de ${m.toLowerCase()} por departamento en ${a}` });
      pTendencia(cT, D, m); pHeat(cH, D, m);
      cTop.setTitle(`Mayores titulares de ${tc(m).toLowerCase()}, ${etqAnioParcial(a, ultA, ultM)}`); cTop.setSub(`${u} acumuladas · top 10 · MINEM`);
      const rows = top.map(([name, value]) => ({ name, value, color: '--s1' }));
      cTop.render(() => drawBars(cTop, { rows, fmt: v => num(v, 0), unidad: u })); cTop.setTable(['Titular', u], top.map(([n, v]) => [n, num(v, 1)]));
      pDepAnios(cDA, D, m); pScatter(cSc, D, m);
      const hm = D.historica.minerales[m];
      cHi.setTitle(`Producción nacional anual de ${tc(m).toLowerCase()}, 1901 a 2022`); cHi.setSub(`${hm ? hm.unidad : ''} · MINEM, Anuarios`);
      cHi.setNota('Serie nacional de los Anuarios Estadísticos de Minería, sin detalle por titular. Los años sin dato en la fuente aparecen como hueco. El oro y la plata van en kilos aquí, y en gramos y kilos finos en la serie mensual.');
      cHi.render(() => hm ? drawLine(cHi, { labels: D.historica.anios.map(String), anual: true, series: [{ name: tc(m), color: '--s1', values: hm.valores }], fmt: v => num(v, v < 100 ? 1 : 0), aria: `Producción nacional anual de ${m.toLowerCase()}` }) : cHi.box.replaceChildren(h('p', { class: 'vacio', text: 'La serie nacional no incluye este mineral.' })));
      cHi.setTable(['Año', hm ? hm.unidad : ''], hm ? D.historica.anios.map((an, i) => [String(an), hm.valores[i] == null ? '—' : num(hm.valores[i], 1)]).reverse() : []);
    },
  };
}

function secExtraccion(panel, D, ctx) {
  const E = D.extraccion, claves = Object.keys(E.productos), anios = E.anios.map(String), ultA = E.ultimo_mes.slice(0, 4), ultM = +E.ultimo_mes.slice(5);
  const totalDe = k => E.productos[k].valores.reduce((a, x) => a + (x || 0), 0), orden = claves.slice().sort((a, b) => totalDe(b) - totalDe(a));
  if (!G.producto) G.producto = orden[0];
  const delAnio = (k, a) => E.fechas.reduce((q, l, i) => l.startsWith(a + '-') ? q + (E.productos[k].valores[i] || 0) : q, 0);
  const g1 = acto(panel, '1', 'Resumen', 'Extracción no metálica y carbonífera: cuánto, de qué y dónde.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Dónde y cuándo');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, nota: 'Cada cifra va al departamento que MINEM indica para el titular. Clic en un departamento para filtrar todo el tablero. Límites: Natural Earth (dominio público).' });
  const cT = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('extraccion_no_metalica_carbonifera.csv') }), cH = card(g2, { title: '', sub: '', span: 7 });
  const g3 = acto(panel, '3', 'Qué y quiénes');
  const c2 = card(g3, { title: '', sub: '', span: 6, nota: 'El producto elegido arriba aparece resaltado.' }), c4 = card(g3, { title: '', sub: '', span: 6, nota: 'Los titulares que son personas naturales aparecen tal como los publica MINEM.' });
  return {
    usa: ['producto', 'anio', 'dep'], anios: () => anios.slice().reverse(), etqAnio: a => etqAnioParcial(a, ultA, ultM),
    update() {
      const k = G.producto, pr = E.productos[k], a = G.anio, nom = sc(pr.nombre), tipoTxt = pr.tipo === 'CARBONIFERA' ? 'carbonífera' : 'no metálica', hasta = String(a) === ultA ? ultM : 12;
      const ytd = (kk, an) => E.fechas.reduce((q, l, i) => { const [y, mm_] = l.split('-').map(Number); return y === an && mm_ <= hasta ? q + (E.productos[kk].valores[i] || 0) : q; }, 0);
      const v1 = ytd(k, +a), v0 = ytd(k, +a - 1), totA = claves.reduce((q, kk) => q + ytd(kk, +a), 0), dd = pr.dep[a] || {};
      kp.replaceChildren(
        kpi(`${nom}, ${hasta === 12 ? a : `ene–${MES[hasta - 1]} ${a}`}`, `${compact(v1)} TM`, (+a - 1 >= 2020 ? `frente a ${hasta === 12 ? +a - 1 : `ene–${MES[hasta - 1]} ${+a - 1}`}` : 'primer año de la serie') + (hasta < 12 ? ' · año en curso, puede estar incompleto' : ''), +a - 1 >= 2020 ? v1 : null, v0),
        kpi('Peso en la extracción total', totA ? (v1 / totA * 100).toFixed(1) + '%' : '—', `del total no metálico y carbón (${compact(totA)} TM)`),
        G.dep === 'TODOS' ? kpi('Departamentos con extracción', num(Object.values(dd).filter(v => v > 0).length), 'donde se extrajo este producto') : kpi(`Peso de ${nomDep()}`, (() => { const t = Object.values(dd).reduce((q, v) => q + v, 0), v = depClave(dd); return t ? (v / t * 100).toFixed(1) + '%' : '—'; })(), 'de la extracción de este producto'));
      mapa.pintar({ titulo: `${nom} por departamento, ${etqAnioParcial(a, ultA, ultM)}`, sub: 'TM acumuladas en el año · MINEM', valores: dd, fmt: x => num(x, 0), unidad: 'TM', sel: G.dep, onSel: ctx.setDep, aria: `Extracción de ${nom.toLowerCase()} por departamento` });
      const ma = mediaMovil(pr.valores.map(x => x ?? null));
      cT.setTitle(`Extracción mensual de ${nom.toLowerCase()}`); cT.setSub(`TM · ${tipoTxt} · MINEM · ${mesLargo(E.fechas[0])} a ${mesLargo(E.ultimo_mes)}`);
      cT.setNota('Toneladas métricas (TM) según MINEM; los productos que 2020 escribe sin tilde se unieron con los demás años. En 2020 la mitad de las filas de no metálica traen una unidad minera de relleno sin relación con el titular, por eso aquí no se agrupa por unidad minera. Las cifras recientes se revisan y los últimos meses pueden estar incompletos mientras llegan las declaraciones (SIN CONFIRMAR con MINEM): no leas una caída reciente como real sin esperar la siguiente revisión.');
      cT.setLegend([{ name: 'Mensual', color: GRIS }, { name: 'Media móvil de 12 meses', color: '--ink' }], 'line');
      cT.render(() => drawLine(cT, { labels: E.fechas, series: [{ name: 'Mensual', color: GRIS, values: pr.valores }, { name: 'Media móvil 12 meses', color: '--ink', values: ma }], fmt: v => num(v, 0), aria: `Extracción mensual de ${nom.toLowerCase()}` }));
      cT.setTable(['Mes', 'TM'], E.fechas.map((l, i) => [mesLargo(l), num(pr.valores[i] ?? 0, 0)]).reverse());
      const filas = anios.map(an => ({ etq: an, valores: MES.map((_, j) => { const i = E.fechas.indexOf(`${an}-${pad2(j + 1)}`); return i < 0 ? null : (pr.valores[i] ?? null); }) }));
      cH.setTitle(`Estacionalidad de ${nom.toLowerCase()}: mes por mes`); cH.setSub('cada fila es un año; más oscuro = mes sobre el promedio de su año · MINEM');
      cH.setNota('Cada celda se compara con el promedio mensual de su propio año.');
      cH.render(() => drawHeat(cH, { filas, fmt: v => num(v, 0), unidad: 'TM', aria: `Extracción mensual de ${nom.toLowerCase()} por año` }));
      cH.setTable(['Año', ...MES], filas.map(f => [f.etq, ...f.valores.map(v => v == null ? '—' : num(v, 0))]).reverse());
      const rows = claves.map(kk => ({ kk, name: sc(E.productos[kk].nombre), value: ytd(kk, +a) })).filter(r => r.value > 0).sort((x, y) => y.value - x.value).slice(0, 12)
        .map(r => ({ name: r.name, value: r.value, color: r.kk === k ? '--s1' : GRIS, on: () => { G.producto = r.kk; ctx.cambiado(); }, title: 'Elegir este producto' }));
      c2.setTitle(`Productos más extraídos en ${etqAnioParcial(a, ultA, ultM)}`); c2.setSub('TM acumuladas · top 12 de no metálica y carbón · clic para elegir');
      c2.render(() => drawBars(c2, { rows, fmt: v => num(v, 0), unidad: 'TM' })); c2.setTable(['Producto', 'TM'], rows.map(r => [r.name, num(r.value, 0)]));
      const top = (pr.top[a] || []).map(([name, value]) => ({ name, value, color: '--s1' }));
      c4.setTitle(`Mayores titulares de ${nom.toLowerCase()} en ${etqAnioParcial(a, ultA, ultM)}`); c4.setSub('TM acumuladas · top 10');
      c4.render(() => drawBars(c4, { rows: top, fmt: v => num(v, 0), unidad: 'TM' })); c4.setTable(['Titular', 'TM'], top.map(r => [r.name, num(r.value, 0)]));
    },
  };
}

function secActividad(panel, D, ctx) {
  const I = D.inversion, ultI = I.anios[I.anios.length - 1], E = D.empleo, st = { mapa: 'inv' };
  const g1 = acto(panel, '1', 'Resumen', 'Inversión y empleo mineros en el territorio elegido.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Dónde y cuánto');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, nota: 'Clic en un departamento para filtrar todo el tablero. Límites: Natural Earth (dominio público), mapa de referencia.' });
  const cI = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('inversion_minera.csv') }), cE = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('empleo_minero.csv') });
  const g3 = acto(panel, '3', 'Composición y territorio');
  const cD = card(g3, { title: '', sub: '', span: 6 }), cDep = card(g3, { title: '', sub: '', span: 6 });
  const g4 = acto(panel, '4', 'Contratistas, género y seguridad', 'Datos nacionales del Boletín Estadístico Minero (corte de agosto de 2025): no cambian con el departamento elegido.');
  const cTipo = card(g4, { title: '', sub: '', span: 6, descarga: descargaCsv('bem_empleo_empleador_genero.csv') }), cGen = card(g4, { title: '', sub: '', span: 6, descarga: descargaCsv('bem_empleo_empleador_genero.csv') });
  const cAcc = card(g4, { title: '', sub: '', span: 12, descarga: descargaCsv('accidentes_mortales_mineria.csv') });
  const selMapa = segmento([['inv', 'Inversión'], ['emp', 'Empleo'], ['proc', 'Procedencia']], st.mapa, v => { st.mapa = v; pintaMapa(); });
  const local = h('div', { class: 'filters local' }, campo('Mapa y ranking', selMapa)); panel.prepend(local);
  function pintaMapa() {
    const a = +G.anio, vals = {};
    if (st.mapa === 'proc') {
      const EP = D.empleo_procedencia;
      mapa.pintar({ titulo: `Trabajadores de la propia región, ${EP.anio}`, sub: '% de los trabajadores que son del mismo departamento · MINEM', valores: EP.datos, fmt: v => num(v, 1) + '%', unidad: '', dec: 1, sel: G.dep, onSel: ctx.setDep, aria: 'Porcentaje de trabajadores mineros de la propia región por departamento', rankTitulo: 'Mayor % de trabajadores locales',
        nota: 'Cada departamento muestra qué parte de sus trabajadores mineros es de la región y qué parte llega de otra (el 2025 es preliminar). No depende del año elegido. El Excel del MINEM rotula a los de otra región como «foreign»: aquí significa de otro departamento (SIN CONFIRMAR con MINEM).' });
    } else if (st.mapa === 'inv') {
      Object.keys(I.datos).forEach(d => { const i = I.anios.indexOf(a); if (i >= 0) vals[d] = Object.values(I.datos[d]).reduce((q, arr) => q + (arr[i] || 0), 0) / 1e6; });
      mapa.pintar({ titulo: `Inversión minera por departamento, ${a === ultI ? `${a} (hasta ${mesLargo(I.ultimo_mes)})` : a}`, sub: 'millones de US$ · MINEM', valores: vals, fmt: v => 'US$ ' + num(v, 1) + ' M', unidad: '', sel: G.dep, onSel: ctx.setDep, aria: 'Inversión minera por departamento' });
    } else {
      let i = -1; E.fechas.forEach((l, j) => { if (l.startsWith(a + '-')) i = j; });
      if (i >= 0) Object.keys(E.valores).forEach(d => { vals[d] = E.valores[d][i] || 0; });
      mapa.pintar({ titulo: i >= 0 ? `Empleo minero directo por departamento, ${mesLargo(E.fechas[i])}` : 'Empleo minero por departamento', sub: 'trabajadores directos · MINEM (ESTAMIN)', valores: vals, fmt: v => num(v), unidad: 'trabajadores', sel: G.dep, onSel: ctx.setDep, aria: 'Empleo minero por departamento' });
    }
  }
  return {
    usa: ['anio', 'dep', 'ventana'], anios: () => I.anios.slice().reverse().map(String), etqAnio: a => +a === ultI ? `${a} (hasta ${MES[+I.ultimo_mes.slice(5) - 1]})` : String(a),
    update() {
      const a = +G.anio, k = depInvKey(D);
      kp.replaceChildren(tInv(D), tEmpleo(D), (() => {
        const sx = invSeries(D, k, 0), i = sx.anios.indexOf(a), tot = i < 0 ? 0 : sx.series.reduce((q, x) => q + x.values[i], 0), ex = i < 0 ? 0 : (sx.series.find(x => x.name === 'Exploración') || { values: [] }).values[i] || 0;
        return kpi('Exploración en la inversión', tot ? (ex / tot * 100).toFixed(1) + '%' : '—', `US$ ${compact(ex * 1e6)} de US$ ${compact(tot * 1e6)} · ${nomDep()}`);
      })());
      pintaMapa(); pInversion(cI, D); pEmpleo(cE, D);
      const sx = invSeries(D, k, 0), i = sx.anios.indexOf(a), rows = sx.series.map(x => ({ name: x.name, value: i < 0 ? 0 : x.values[i], color: x.color })).filter(r => r.value > 0);
      cD.setTitle(`En qué se invierte, ${a === ultI ? a + '*' : a}`); cD.setSub(`millones de US$ · ${nomDep()} · MINEM`);
      cD.render(() => drawDonut(cD, { rows, fmt: v => 'US$ ' + num(v, 1) + ' M', centro: compact(rows.reduce((q, r) => q + r.value, 0) * 1e6), centroEtq: 'US$ invertidos', aria: 'Inversión minera por rubro' })); cD.setTable(['Rubro', 'US$ millones'], rows.map(r => [r.name, num(r.value, 1)]));
      const n = ventanaAnios(), an = n && I.anios.length > n ? I.anios.slice(-n) : I.anios, tot = {};
      an.forEach(y => { const j = I.anios.indexOf(y); Object.keys(I.datos).forEach(d => { const kk = claveDep(d); tot[kk] = (tot[kk] || 0) + Object.values(I.datos[d]).reduce((q, arr) => q + (arr[j] || 0), 0); }); });
      const top = Object.entries(tot).sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]);
      const series = top.map((kk, q) => ({ name: NOMBRE_DEP(kk), color: '--s' + (q + 1), values: an.map(y => { const j = I.anios.indexOf(y); return Object.keys(I.datos).filter(d => claveDep(d) === kk).reduce((z, d) => z + Object.values(I.datos[d]).reduce((w, arr) => w + (arr[j] || 0), 0), 0) / 1e6; }) }));
      series.push({ name: 'Otros', color: GRIS, values: an.map((y, q) => { const j = I.anios.indexOf(y); return Object.keys(I.datos).reduce((z, d) => z + Object.values(I.datos[d]).reduce((w, arr) => w + (arr[j] || 0), 0), 0) / 1e6 - series.reduce((z, se) => z + se.values[q], 0); }) });
      cDep.setTitle('Inversión por departamento a lo largo de los años'); cDep.setSub('millones de US$ por año · los 6 mayores · MINEM');
      cDep.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
      cDep.render(() => drawStack(cDep, { cats: an.map(String), series, fmt: v => num(v, 0), catLabel: y => +y === ultI ? y + '*' : y, aria: 'Inversión minera anual por departamento' }));
      cDep.setTable(['Año', ...series.map(x => x.name)], an.map((y, q) => [String(y), ...series.map(x => num(x.values[q], 0))]).reverse());
      const EB = D.empleo_bem, ultE = EB.anios[EB.anios.length - 1], ci = EB.anios.length - 1, pc = EB.contratistas[ci] / EB.total[ci] * 100;
      cTipo.setTitle('Empleo directo: compañías y contratistas'); cTipo.setSub(`promedio anual de trabajadores · en ${ultE}* los contratistas son el ${pc.toFixed(0)}% · MINEM`);
      cTipo.setNota('Promedio anual (el 2025 es de enero a agosto). 2015 a 2019 viene de la Declaración Anual Consolidada y 2020 en adelante de la ESTAMIN: no leas el salto de 2020 como un cambio real sin verificarlo. Es un agregado nacional, no por unidad minera.');
      const serT = [{ name: 'Contratistas', color: '--s2', values: EB.contratistas }, { name: 'Compañía', color: '--s1', values: EB.compania }];
      cTipo.setLegend(serT.map(x => ({ name: x.name, color: x.color })), 'sq');
      cTipo.render(() => drawStack(cTipo, { cats: EB.anios.map(String), series: serT, fmt: v => num(v, 0), catLabel: y => +y === ultE ? y + '*' : y, aria: 'Empleo minero directo por tipo de empleador' }));
      cTipo.setTable(['Año', 'Compañía', 'Contratistas', 'Total'], EB.anios.map((y, i) => [String(y), num(EB.compania[i]), num(EB.contratistas[i]), num(EB.total[i])]).reverse());
      const pm = (m, v) => EB.fechas.map((_, i) => (EB[m][i] != null && EB[v][i] != null) ? EB[m][i] / (EB[m][i] + EB[v][i]) * 100 : null);
      const sg = [{ name: 'Compañías', color: '--s1', values: pm('compania_mujeres', 'compania_varones') }, { name: 'Contratistas', color: '--s2', values: pm('contratistas_mujeres', 'contratistas_varones') }, { name: 'Total', color: '--ink', values: pm('mujeres', 'varones') }];
      cGen.setTitle('Mujeres en el empleo minero'); cGen.setSub('% de los trabajadores · mensual desde enero de 2024 · MINEM');
      cGen.setNota('Detalle por género solo desde enero de 2024 y a nivel nacional. Por departamento (agosto de 2025) está en la tabla bem_empleo_departamento.');
      cGen.setLegend(sg.map(x => ({ name: x.name, color: x.color })), 'line');
      cGen.render(() => drawLine(cGen, { labels: EB.fechas, series: sg, fmt: v => v.toFixed(1) + '%', aria: 'Mujeres como porcentaje del empleo minero' }));
      cGen.setTable(['Mes', 'Compañías', 'Contratistas', 'Total'], EB.fechas.map((l, i) => [mesLargo(l), ...sg.map(x => x.values[i] == null ? '—' : x.values[i].toFixed(1) + '%')]).reverse());
      const AC = D.accidentes, ultAc = AC.anios[AC.anios.length - 1];
      cAcc.setTitle('Accidentes mortales en la minería, por año'); cAcc.setSub(`cifra publicada por MINEM · ${AC.anios[0]} a ${ultAc}* (hasta ${mesLargo(AC.ultimo_mes)})`);
      cAcc.setNota('Nacional, sin detalle de empresa, unidad ni causa. Los picos de 2021 (63) y 2023 (51) sugieren que la hoja cuenta víctimas mortales y no eventos (SIN CONFIRMAR con MINEM): no lo leas como número de accidentes sin confirmarlo.');
      cAcc.render(() => drawStack(cAcc, { cats: AC.anios.map(String), series: [{ name: 'Accidentes mortales', color: '--ink', values: AC.total }], fmt: v => num(v, 0), catLabel: y => +y === ultAc ? y + '*' : y, aria: 'Accidentes mortales en la minería por año' }));
      cAcc.setTable(['Año', 'Accidentes mortales'], AC.anios.map((y, i) => [String(y), num(AC.total[i])]).reverse());
    },
  };
}

function secProyectos(panel, D, ctx) {
  const P = D.proyectos, st = { prod: 'TODOS', mapa: 'inv' };
  const ETAPAS = ['EJECUCIÓN', 'INGENIERÍA DE DETALLE', 'FACTIBILIDAD', 'PRE-FACTIBILIDAD', 'CONCEPTUAL'];
  const productos = [...new Set([...P.inversion, ...P.exploracion].map(x => x.producto).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const g1 = acto(panel, '1', 'Resumen', 'Proyectos de inversión y de exploración en la cartera del MINEM.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Dónde y cuándo');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, nota: 'Cada proyecto va al departamento que indica el MINEM. Clic en un departamento para filtrar todo el tablero. Límites: Natural Earth (dominio público), mapa de referencia.' });
  const cCron = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('cartera_proyectos_inversion.csv') }), cProd = card(g2, { title: '', sub: '', span: 7 });
  const g3 = acto(panel, '3', 'Quiénes y qué proyectos');
  const cOp = card(g3, { title: '', sub: '', span: 6 }), cEx = card(g3, { title: '', sub: '', span: 6, descarga: descargaCsv('cartera_proyectos_exploracion.csv') });
  const cLista = card(g3, { title: '', sub: '', span: 12, nota: 'La cartera de inversión (CPIM 2025) recopila información pública y, donde no hay referencias oficiales, estimaciones del propio MINEM. El CAPEX es la inversión estimada del proyecto, no inversión ya ejecutada. Corte único: anexos del Boletín Estadístico Minero de agosto de 2025; la de exploración es del 25 de agosto de 2025.' });
  const g4 = acto(panel, '4', 'Permisos ambientales aprobados', 'Certificaciones ambientales de minería aprobadas por SENACE (servicio público, al día). Respetan el periodo y el departamento elegidos; no el producto.');
  const cAmb = card(g4, { title: '', sub: '', span: 12, descarga: descargaCsv('certificaciones_aprobadas_senace.csv') });
  const SN = D.senace, TIPOS_SN = ['DIA', 'ITS', 'EIA-sd', 'EIA-d', 'MEIA-sd', 'MEIA-d', 'Otros'];
  const selProd = selector([['TODOS', 'Todos los productos'], ...productos.map(p => [p, p])], st.prod, v => { st.prod = v; update(); });
  const selMapa = segmento([['inv', 'Inversión (CAPEX)'], ['exp', 'Exploración'], ['amb', 'Permisos ambientales']], st.mapa, v => { st.mapa = v; update(); });
  panel.prepend(h('div', { class: 'filters local' }, campo('Producto', selProd), campo('Mapa y ranking', selMapa)));
  const okProd = x => st.prod === 'TODOS' || x.producto === st.prod, okDep = x => G.dep === 'TODOS' || claveDep(x.dep) === G.dep;
  const suma = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0), usd = v => 'US$ ' + num(v, 0) + ' M';
  function update() {
    const inv = P.inversion.filter(okProd), invD = inv.filter(okDep), ex = P.exploracion.filter(okProd), exD = ex.filter(okDep), ejec = invD.filter(x => x.etapa === 'EJECUCIÓN');
    kp.replaceChildren(
      kpi('Proyectos de inversión en cartera', num(invD.length), `${usd(suma(invD, 'capex'))} de CAPEX · ${nomDep()}`),
      kpi('En ejecución', num(ejec.length), `${usd(suma(ejec, 'capex'))} de CAPEX · ya iniciaron o están por iniciar las inversiones principales`),
      kpi('Proyectos de exploración', num(exD.length), `${usd(suma(exD, 'inversion'))} de inversión global · ${nomDep()}`));
    const vals = {}, fuente = st.mapa === 'inv' ? inv : ex, campoV = st.mapa === 'inv' ? 'capex' : 'inversion';
    const nV = ventanaAnios(), aS = [...new Set(SN.filas.map(r => r[0]))].sort((x, y) => x - y), aMin = nV ? aS[aS.length - 1] - nV + 1 : -Infinity, enV = r => r[0] >= aMin;
    if (st.mapa === 'amb') {
      SN.filas.forEach(r => { if (enV(r) && r[2] !== 'SIN UBICAR') vals[r[2]] = (vals[r[2]] || 0) + r[3]; });
      mapa.pintar({ titulo: `Certificaciones ambientales aprobadas por departamento${nV ? `, últimos ${nV} años` : ''}`, sub: 'cantidad de aprobaciones · SENACE · ubicación según el punto del proyecto', valores: vals, fmt: v => num(v) + (v === 1 ? ' aprobación' : ' aprobaciones'), unidad: '', sel: G.dep, onSel: ctx.setDep, aria: 'Certificaciones ambientales aprobadas por departamento', rankTitulo: 'Más aprobaciones', nota: `Cuenta aprobaciones (una por expediente) de minería. El departamento se deduce ubicando la coordenada del proyecto en el mapa de referencia (escala pequeña): ${SN.sin_ubicar} de ${num(SN.total)} expedientes no cayeron en ningún departamento (sin coordenada o en el borde) y no se muestran aquí.` });
    } else
    mapa.pintar({ titulo: st.mapa === 'inv' ? 'CAPEX de proyectos de inversión por departamento' : 'Inversión de proyectos de exploración por departamento', sub: 'millones de US$ · cartera del MINEM · agosto de 2025', valores: vals, fmt: usd, unidad: '', sel: G.dep, onSel: ctx.setDep, aria: 'Proyectos mineros por departamento' });
    {
      const f = SN.filas.filter(r => enV(r) && (G.dep === 'TODOS' || r[2] === G.dep)), ys = [...new Set(f.map(r => r[0]))].sort((x, y) => x - y), cats2 = []; for (let y = ys[0]; y <= ys[ys.length - 1]; y++) cats2.push(y);
      const ser = TIPOS_SN.map((t, i) => ({ name: t, color: t === 'Otros' ? GRIS : '--s' + (i + 1), values: cats2.map(y => f.filter(r => r[0] === y && r[1] === t).reduce((q, r) => q + r[3], 0)) })).filter(x => x.values.some(v => v > 0)), ultY = aS[aS.length - 1];
      cAmb.setTitle(`Aprobaciones ambientales por año y tipo de estudio`); cAmb.setSub(`cantidad de expedientes aprobados · ${nomDep()} · SENACE · al ${SN.corte}`);
      cAmb.setNota('Tipos según SENACE: DIA = Declaración de Impacto Ambiental; EIA-sd y EIA-d = Estudio de Impacto Ambiental semidetallado y detallado; MEIA-sd y MEIA-d = modificaciones de un EIA; ITS = Informe Técnico Sustentatorio (cambio menor a un instrumento ya aprobado). El año es el de la resolución de aprobación. Solo aprobadas: no hay desaprobadas ni en trámite. Es el universo de este servicio, distinto del CSV de datos abiertos de SENACE (parado en 2023).');
      cAmb.setLegend(ser.map(x => ({ name: x.name, color: x.color })), 'sq');
      cAmb.render(() => drawStack(cAmb, { cats: cats2.map(String), series: ser, fmt: v => num(v), catLabel: y => +y === ultY ? y + '*' : y, aria: 'Certificaciones ambientales aprobadas por año' }));
      cAmb.setTable(['Año', ...ser.map(x => x.name)], cats2.map((y, i) => [String(y), ...ser.map(x => num(x.values[i]))]).reverse());
    }
    const anios = invD.map(x => x.pm).filter(v => v != null), a0 = anios.length ? Math.min(...anios) : 2025, a1 = anios.length ? Math.max(...anios) : 2025;
    const cats = []; for (let y = a0; y <= a1; y++) cats.push(String(y)); if (invD.some(x => x.pm == null)) cats.push('Por definir');
    const series = ETAPAS.map((e, i) => ({ name: sc(e), color: '--s' + (i + 1), values: cats.map(c => suma(invD.filter(x => x.etapa === e && (c === 'Por definir' ? x.pm == null : x.pm === +c)), 'capex')) })).filter(x => x.values.some(v => v > 0));
    cCron.setTitle('CAPEX según el año previsto de puesta en marcha'); cCron.setSub(`millones de US$ · por etapa de avance · ${nomDep()} · MINEM`);
    cCron.setNota('El año de puesta en marcha es el que declara el MINEM en la cartera; "Por definir" son proyectos sin fecha (P.D.). Una etapa más avanzada no garantiza que el proyecto se construya.');
    cCron.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
    cCron.render(() => drawStack(cCron, { cats, series, fmt: v => num(v, 0), catLabel: y => y === 'Por definir' ? 'P.D.' : y, aria: 'CAPEX por año de puesta en marcha' }));
    cCron.setTable(['Año', ...series.map(x => x.name)], cats.map((c, i) => [c, ...series.map(x => num(x.values[i], 0))]));
    const pp = {}; invD.forEach(x => { pp[x.producto] = (pp[x.producto] || 0) + x.capex; });
    const rowsPr = Object.entries(pp).sort((x, y) => y[1] - x[1]).map(([name, value]) => ({ name, value, color: name === st.prod ? '--ink' : '--s1', sel: name === st.prod, on: () => { st.prod = name === st.prod ? 'TODOS' : name; selProd.value = st.prod; update(); }, title: 'Filtrar la sección por este producto' }));
    cProd.setTitle('CAPEX por producto principal'); cProd.setSub(`millones de US$ · ${nomDep()} · clic para filtrar por producto · MINEM`);
    cProd.render(() => drawBars(cProd, { rows: rowsPr, fmt: usd, unidad: 'CAPEX' })); cProd.setTable(['Producto', 'CAPEX (US$ M)'], rowsPr.map(r => [r.name, num(r.value, 0)]));
    const por = {}; invD.forEach(x => { por[x.operador] = (por[x.operador] || 0) + x.capex; });
    const rowsOp = Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, value]) => ({ name, value, color: '--s1' }));
    cOp.setTitle('Operadores con más CAPEX en cartera'); cOp.setSub(`millones de US$ · top 10 · ${nomDep()}`);
    cOp.render(() => drawBars(cOp, { rows: rowsOp, fmt: usd, unidad: 'CAPEX' })); cOp.setTable(['Operador', 'CAPEX (US$ M)'], rowsOp.map(r => [r.name, num(r.value, 0)]));
    const ET = ['INSTRUMENTO DE GESTIÓN AMBIENTAL', 'CONSULTA PRELIMINAR', 'AUTORIZACIÓN DE EXPLORACIÓN'], colE = e => '--s' + (Math.max(0, ET.indexOf(e)) + 1);
    const rowsEx = exD.slice().sort((a, b) => b.inversion - a.inversion).slice(0, 10).map(x => ({ name: `${x.proyecto} · ${x.producto}`, value: x.inversion, color: colE(x.etapa) }));
    cEx.setTitle('Mayores proyectos de exploración'); cEx.setSub(`millones de US$ · por etapa del trámite · ${nomDep()} · MINEM`);
    cEx.setNota('La etapa es la del trámite ambiental (instrumento de gestión, consulta previa o autorización de exploración), no el avance de la exploración.');
    cEx.setLegend(ET.map(e => ({ name: sc(e), color: colE(e) })), 'sq');
    cEx.render(() => drawBars(cEx, { rows: rowsEx, fmt: v => 'US$ ' + num(v, 1) + ' M', unidad: 'Inversión' })); cEx.setTable(['Proyecto', 'Producto', 'Etapa', 'US$ M'], exD.map(x => [x.proyecto, x.producto, sc(x.etapa), num(x.inversion, 1)]));
    cLista.setTitle('Cartera de proyectos de inversión'); cLista.setSub(`${num(invD.length)} proyectos · ${nomDep()} · mayor CAPEX primero`);
    cLista.render(() => {
      const fila = x => h('tr', {}, h('td', { text: x.proyecto }), h('td', { text: x.operador }), h('td', { text: NOMBRE_DEP(x.dep) }), h('td', { text: x.producto }), h('td', { text: sc(x.etapa) }), h('td', { class: 'num', text: x.pm_txt || '—' }), h('td', { class: 'num', text: num(x.capex, 0) }));
      cLista.box.replaceChildren(invD.length ? h('div', { class: 'tabla' }, h('table', {}, h('thead', {}, h('tr', {}, ['Proyecto', 'Operador', 'Departamento', 'Producto', 'Etapa', 'Puesta en marcha', 'CAPEX (US$ M)'].map(t => h('th', { text: t })))), h('tbody', {}, invD.map(fila)))) : h('p', { class: 'vacio', text: 'Sin proyectos para esta selección.' }));
    });
  }
  return { usa: ['dep', 'ventana'], update };
}

function secFiscal(panel, D, ctx) {
  const T = D.transferencias, anios = canonSeries(D, 'TODOS', 'TODOS').anios, ultC = anios[anios.length - 1], st = { nivel: 'TODOS' };
  const g1 = acto(panel, '1', 'Resumen', 'Canon, regalías y recaudación que deja la minería metálica.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Dónde y cómo');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, nota: 'Transferencias del MEF a gobiernos locales, regionales y nacional por departamento. Clic en un departamento para filtrar. Límites: Natural Earth (dominio público).' });
  const cC = card(g2, { title: '', sub: '', span: 7, descarga: descargaCsv('transferencias_mineras_mef.csv', true) }), cR = card(g2, { title: '', sub: '', span: 7 });
  const g3 = acto(panel, '3', 'Recaudación SUNAT', 'Lo que recauda la SUNAT de la minería metálica.');
  const cS = card(g3, { title: '', sub: '', span: 12, descarga: descargaCsv('recaudacion_sunat_a22.csv', true) });
  const selNivel = selector([['TODOS', 'Todos'], ['GOBIERNO LOCAL', 'Gobiernos locales'], ['GOBIERNO REGIONAL', 'Gobiernos regionales'], ['GOBIERNO NACIONAL', 'Gobierno nacional']], st.nivel, v => { st.nivel = v; ctx.cambiado(); });
  panel.prepend(h('div', { class: 'filters local' }, campo('Nivel de gobierno', selNivel)));
  return {
    usa: ['anio', 'dep', 'ventana'], anios: () => anios.slice().reverse().map(String), etqAnio: a => +a === ultC && T.ultimo_mes < 12 ? `${a} (ene–${MES[T.ultimo_mes - 1]})` : String(a),
    update() {
      const a = +G.anio, S = D.sunat, iS = S.anios.indexOf(a), tot = i => S.anios.length ? Object.values(S.conceptos).reduce((q, o) => q + (o[String(S.anios[i])] || 0), 0) : 0;
      const porRec = cod => { const dr = G.dep === 'TODOS' ? null : G.dep; return T.filas.filter(f => f[2] === cod && f[3] === a && (st.nivel === 'TODOS' || f[0] === st.nivel) && (!dr || claveDep(f[1]) === dr)).reduce((q, f) => q + f[4], 0); };
      kp.replaceChildren(tCanon(D),
        kpi(`Canon minero, ${a}`, 'S/ ' + compact(porRec('090')), `${nomDep()} · ${st.nivel === 'TODOS' ? 'todos los niveles' : sc(st.nivel.replace('GOBIERNO ', 'gobierno '))}`),
        iS >= 0 ? kpi(`Recaudación de la minería metálica, ${a}`, 'S/ ' + compact(tot(iS)), 'SUNAT · nacional', iS > 0 ? tot(iS) : null, iS > 0 ? tot(iS - 1) : null) : (S.anios.length ? kpi(`Recaudación de la minería metálica, ${S.anios[S.anios.length - 1]}`, 'S/ ' + compact(tot(S.anios.length - 1)), `SUNAT · nacional · último año publicado (${a} aún no sale)`, S.anios.length > 1 ? tot(S.anios.length - 1) : null, S.anios.length > 1 ? tot(S.anios.length - 2) : null) : kpi('Recaudación de la minería metálica', 'Sin dato', 'SUNAT')));
      const vals = {}; T.filas.filter(f => f[3] === a && ['090', '208', '733', '196', '009'].includes(f[2]) && (st.nivel === 'TODOS' || f[0] === st.nivel)).forEach(f => { const k = claveDep(f[1]); vals[k] = (vals[k] || 0) + f[4] / 1e6; });
      mapa.pintar({ titulo: `Canon y regalías por departamento, ${a === ultC && T.ultimo_mes < 12 ? `${a} (hasta ${MES[T.ultimo_mes - 1]})` : a}`, sub: 'millones de S/ acreditados · MEF', valores: vals, fmt: v => 'S/ ' + num(v, 1) + ' M', unidad: '', sel: G.dep, onSel: ctx.setDep, aria: 'Canon y regalías por departamento' });
      pCanon(cC, D, st.nivel);
      const rows = ORDEN_CANON.map(([cod, nombre, color]) => ({ name: nombre, value: porRec(cod) / 1e6, color })).filter(r => r.value > 0);
      cR.setTitle(`De qué recurso viene, ${a}`); cR.setSub(`millones de S/ · ${nomDep()} · MEF`);
      cR.render(() => drawDonut(cR, { rows, fmt: v => 'S/ ' + num(v, 1) + ' M', centro: compact(rows.reduce((q, r) => q + r.value, 0) * 1e6), centroEtq: 'S/ acreditados', aria: 'Canon y regalías por recurso' })); cR.setTable(['Recurso', 'S/ millones'], rows.map(r => [r.name, num(r.value, 1)]));
      pSunat(cS, D);
    },
  };
}

// ---------- catastro minero ----------
const ESTADO_COLOR = { 'Titulado': '--s1', 'En trámite': '--s2', 'Extinguido': '--s3', 'Cantera': '--s4', 'Planta de beneficio': '--s5' };
function filasEstado(orden) {
  const palette = ['--s1', '--s2', '--s3', '--s4', '--s5'];
  const rows = orden.slice(0, 5).map(([name, value], k) => ({ name, value, color: ESTADO_COLOR[name] || palette[k] }));
  const resto = orden.slice(5).reduce((a, [, v]) => a + v, 0);
  if (resto > 0) rows.push({ name: 'Otros', value: resto, color: GRIS });
  return rows;
}
function secCatastro(panel, D, ctx) {
  const C = D.catastro, st = { sus: 'TODOS', med: 'n' };
  const filtros = h('div', { class: 'filters local' },
    campo('Sustancia', segmento([['TODOS', 'Todas'], ['M', 'Metálica'], ['N', 'No metálica']], st.sus, v => { st.sus = v; ctx.cambiado(); })),
    campo('Medida', segmento([['n', 'Derechos'], ['h', 'Hectáreas']], st.med, v => { st.med = v; ctx.cambiado(); })));
  panel.append(filtros);
  const g1 = acto(panel, '1', 'Resumen', 'Concesiones y derechos mineros del catastro de INGEMMET.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const g2 = acto(panel, '2', 'Dónde y en qué estado');
  const mapa = tarjetaMapa(g2, { span: 5, alto: 'fila2', vertical: true, descarga: descargaCsv('catastro_minero_atributos.csv'), nota: 'Catastro de INGEMMET (Geocatmin, zonas 17, 18 y 19): solo atributos de cada derecho, sin geometría. Las hectáreas salen del campo HASDATUM, que se interpreta como hectáreas (la suma de los derechos titulados da el 12% del territorio del Perú, un orden de magnitud razonable; INGEMMET no lo documenta en la descarga: SIN CONFIRMAR). Los derechos que figuran en más de un departamento ("A / B") se agrupan aparte. Clic en un departamento para filtrar. Límites del mapa: Natural Earth (dominio público).' });
  const c2 = card(g2, { title: '', sub: '', span: 7, nota: 'Los estados de INGEMMET se agruparon en pocas categorías; el detalle está en la tabla.' }), c3 = card(g2, { title: '', sub: '', span: 7, nota: 'Solo fechas de denuncio entre 1950 y 2026; el catastro trae fechas imposibles (la más antigua dice 1771) que no se grafican.' });
  const g3 = acto(panel, '3', 'Quiénes');
  const c4 = card(g3, { title: '', sub: '', span: 12, nota: 'Los titulares que son personas naturales aparecen tal como los publica INGEMMET. Clic en una empresa con RUC abre su ficha. El Ministerio de Transportes y Comunicaciones figura con más de mil derechos; por su naturaleza probablemente son canteras para obras viales, no una operación minera (SIN CONFIRMAR con INGEMMET).' });
  const pickS = o => st.sus === 'TODOS' ? Object.values(o).reduce((a, [n, hh]) => [a[0] + n, a[1] + hh], [0, 0]) : (o[st.sus] || [0, 0]);
  const unidad = () => st.med === 'n' ? 'derechos' : 'hectáreas';
  return {
    usa: ['dep'], anios: null,
    update() {
      const i = st.med === 'n' ? 0 : 1, fmt = v => st.med === 'n' ? num(v, 0) : compact(v);
      const total = Object.values(C.dep).reduce((a, o) => { const [n, hh] = pickS(o); return [a[0] + n, a[1] + hh]; }, [0, 0]);
      const kDep = Object.keys(C.dep).find(d => claveDep(d) === G.dep), propio = kDep ? pickS(C.dep[kDep]) : null;
      const tit = C.estados.filter(([c_, s_]) => c_ === 'Titulado' && (st.sus === 'TODOS' || s_ === st.sus)).reduce((a, [, , n, hh]) => [a[0] + n, a[1] + hh], [0, 0]);
      kp.replaceChildren(
        kpi(G.dep === 'TODOS' ? 'Derechos registrados' : `Derechos en ${nomDep()}`, num(propio ? propio[0] : total[0]), propio ? `${(propio[0] / total[0] * 100).toFixed(1)}% del total del país` : `corte ${Object.values(C.cortes).sort().pop()}`),
        kpi('Hectáreas (HASDATUM)', compact(propio ? propio[1] : total[1]) + ' ha', propio ? `${(propio[1] / total[1] * 100).toFixed(1)}% de las hectáreas del país` : `${(total[1] / 128.5e6 * 100).toFixed(1)}% de la superficie del Perú`),
        kpi('Titulados (todo el país)', num(tit[0]), `${(tit[0] / total[0] * 100).toFixed(0)}% de los derechos · ${compact(tit[1])} ha`));
      const vd = {}; let varios = 0;
      Object.entries(C.dep).forEach(([d, o]) => { const v = pickS(o)[i]; if (d === 'VARIOS' || d === 'SIN DATO' || d === 'MAR') varios += v; else vd[d] = v; });
      mapa.pintar({ titulo: 'Derechos mineros por departamento', sub: `${unidad()} · INGEMMET${varios ? ` · ${fmt(varios)} en varios departamentos, en el mar o sin dato no aparecen en el mapa` : ''}`, valores: vd, fmt, unidad: unidad(), sel: G.dep, onSel: ctx.setDep, aria: `Derechos mineros por departamento (${unidad()})` });
      const porEstado = {};
      C.estados.forEach(([c_, s_, n, hh]) => { if (st.sus === 'TODOS' || s_ === st.sus) porEstado[c_] = (porEstado[c_] || 0) + (i ? hh : n); });
      const orden = Object.entries(porEstado).sort((a, b) => b[1] - a[1]);
      c2.setTitle('Estado de los derechos'); c2.setSub(`${unidad()} · INGEMMET`);
      c2.render(() => drawDonut(c2, { rows: filasEstado(orden), fmt, centro: fmt(orden.reduce((a, [, v]) => a + v, 0)), centroEtq: unidad(), aria: 'Estado de los derechos mineros' }));
      c2.setTable(['Estado (INGEMMET)', 'Derechos', 'Hectáreas'], C.estados_detalle.map(([e, n, hh]) => [e, num(n), num(hh)]));
      const an = Object.keys(C.anio).filter(a => +a >= 1950).sort(), M_ = a => C.anio[a].M || 0, N_ = a => C.anio[a].N || 0;
      c3.setTitle('Derechos denunciados por año'); c3.setSub('cantidad según la fecha de denuncio · metálicos y no metálicos');
      c3.setLegend([{ name: 'Metálica', color: '--s1' }, { name: 'No metálica', color: '--s2' }], 'sq');
      c3.render(() => drawStack(c3, { cats: an, series: [{ name: 'Metálica', color: '--s1', values: an.map(M_) }, { name: 'No metálica', color: '--s2', values: an.map(N_) }], fmt: v => num(v, 0), catLabel: a => `'${a.slice(2)}`, catTip: a => a, aria: 'Derechos denunciados por año' }));
      c3.setTable(['Año', 'Metálica', 'No metálica'], an.map(a => [a, num(M_(a)), num(N_(a))]).reverse());
      const lista = C.top[st.sus][st.med === 'n' ? 'n' : 'ha'];
      const top = lista.map(([name, n, hh, ruc]) => ({ name, value: st.med === 'n' ? n : hh, color: '--s1', ...(ruc ? { on: () => ctx.ir('empresas', ruc) } : {}) }));
      c4.setTitle(`Mayores titulares de derechos mineros, por ${st.med === 'n' ? 'cantidad' : 'hectáreas'}`); c4.setSub(`${unidad()} · top ${lista.length} del país`);
      c4.render(() => drawBars(c4, { rows: top, fmt, unidad: unidad() }));
      c4.setTable(['Titular', 'Derechos', 'Hectáreas', 'RUC'], lista.map(([name, n, hh, ruc]) => [name, num(n), num(hh), ruc || '—']));
    },
  };
}


// ---------- empresas: buscador y ficha, con la misma estructura que las demás secciones ----------
function tabEmpresas(panel, D) {
  let EMP = null, indice = [], cargando = false, pendiente = null, actual = null;
  const norm = t => sinTildes(t).toLowerCase(), st = { m: null, p: null };
  const buscador = h('input', { type: 'search', class: 'busca', placeholder: 'Nombre o RUC (Antamina, Buenaventura, Southern…)', 'aria-label': 'Buscar empresa', autocomplete: 'off' });
  const selM = h('select', { 'aria-label': 'Mineral de la empresa' }), selP = h('select', { 'aria-label': 'Producto de extracción' });
  const fM = campo('Mineral', selM), fP = campo('Producto', selP); fM.hidden = true; fP.hidden = true;
  panel.append(h('div', { class: 'filters local' }, campo('Empresa', buscador), fM, fP));
  const g1 = acto(panel, '1', 'Empresas', 'Busca por nombre o RUC, o elige una de las de mayor producción.');
  const kp = h('div', { class: 'kpis tres s12' }); g1.append(kp);
  const cL = card(g1, { title: 'Empresas para empezar', sub: '', span: 12, nota: 'Solo empresas con RUC (persona jurídica) que aparecen en producción, extracción o catastro. El RUC se asignó comparando nombres con el padrón de SUNAT (aproximación, no un dato oficial).' });
  const g2 = acto(panel, '2', 'Resumen', 'Datos de la empresa y su producción metálica.');
  const cF = card(g2, { title: 'Empresa', sub: '', span: 4, nota: 'El nombre y el estado vienen del padrón reducido de SUNAT. Si en las fuentes (MINEM, INGEMMET) aparece con otro nombre, se lista como alias.' });
  const cP = card(g2, { title: '', sub: '', span: 8, nota: 'Solo etapa concentración, tal como la suma el Boletín Estadístico Minero. Los titulares se unen al RUC por nombre; si la empresa cambió de razón social, lo que figura con otro nombre puede no estar aquí.' });
  const g3 = acto(panel, '3', 'Derechos mineros', 'Concesiones de la empresa según el catastro de INGEMMET.');
  const mapa = tarjetaMapa(g3, { span: 7, nota: 'Los derechos en más de un departamento se agrupan aparte y no aparecen en el mapa.' });
  const cE = card(g3, { title: 'Estado de los derechos', sub: 'cantidad de derechos · INGEMMET', span: 5, nota: 'Titulado, en trámite, extinguido y otros, según el catastro.' });
  const g4 = acto(panel, '4', 'Extracción no metálica', 'Producción de no metálicos y carbón de la empresa.');
  const cX = card(g4, { title: '', sub: '', span: 12, nota: 'Extracción no metálica y carbonífera, en toneladas métricas.' });

  const vista = (g, visible) => { const it = panel._vs.items.find(i => i.g === g); if (it) it.b.hidden = !visible; };
  const chips = f => [f.p ? 'producción' : null, f.x ? 'extracción' : null, f.c ? `${num(f.c.n)} derechos` : null].filter(Boolean).join(' · ');
  const opcion = ruc => h('button', { type: 'button', class: 'res', role: 'option', onclick: () => abrir(ruc) },
    h('b', { text: EMP[ruc].n || '(sin razón social)' }), h('span', { text: `RUC ${ruc} · ${chips(EMP[ruc])}` }));
  const pintaLista = (titulo, sub, rucs, vacio) => {
    cL.setTitle(titulo); cL.setSub(sub);
    cL.box.replaceChildren(rucs.length ? h('div', { class: 'resultados', role: 'listbox' }, ...rucs.map(opcion)) : h('p', { class: 'vacio', text: vacio }));
  };
  const sinEmpresa = () => {
    kp.hidden = true;
    [g2, g3, g4].forEach(g => vista(g, false)); fM.hidden = true; fP.hidden = true;
  };
  sinEmpresa();
  function sugeridas() {
    const por = m => {
      const ult = Object.keys(D.produccion.minerales[m].top).sort().pop();
      return Object.entries(EMP).filter(([, f]) => f.p && f.p[m] && f.p[m][ult]).sort((a, b) => b[1].p[m][ult] - a[1].p[m][ult]).slice(0, 6).map(([r]) => r);
    };
    pintaLista('Empresas para empezar', 'Las de mayor producción reciente de cobre, oro y zinc. También puedes buscar por nombre o RUC en el filtro de arriba.', [...new Set([...por('COBRE'), ...por('ORO'), ...por('ZINC')])]);
  }
  buscador.addEventListener('input', () => {
    if (!EMP) return;
    const q = buscador.value.trim(), t = norm(q);
    mostrarVista(panel, g1);
    if (t.length < 2) return sugeridas();
    const r = indice.filter(x => x.norm.includes(t)).slice(0, 36).map(x => x.ruc);
    pintaLista(`Resultados para «${q}»`, r.length === 36 ? 'las primeras 36 coincidencias; escribe más para afinar' : `${r.length} coincidencia${r.length === 1 ? '' : 's'}`, r, 'Ninguna empresa coincide.');
  });
  function abrir(ruc) {
    actual = ruc; buscador.value = '';
    const f = EMP[ruc], P = D.produccion.minerales;
    const minerales = f.p ? Object.keys(f.p).sort((a, b) => a.localeCompare(b, 'es')) : [];
    const productos = f.x ? Object.keys(f.x).sort((a, b) => a.localeCompare(b, 'es')) : [];
    const resumenL = (l, n) => l.length ? l.slice(0, n).map(sc).join(', ') + (l.length > n ? '…' : '') : null;
    const estTop = f.c ? Object.entries(f.c.est).sort((a, b) => b[1] - a[1])[0][0] : null;
    kp.hidden = false;
    kp.replaceChildren(
      kpi('Minerales con producción', num(minerales.length), resumenL(minerales, 3) || 'sin producción metálica'),
      kpi('Productos de extracción', num(productos.length), resumenL(productos, 2) || 'sin extracción no metálica'),
      kpi('Derechos mineros', f.c ? num(f.c.n) : '0', f.c ? `${compact(f.c.ha)} ha · sobre todo ${estTop.toLowerCase()}` : 'sin derechos en el catastro'));
    cF.setTitle('Empresa'); cF.setSub(`RUC ${ruc}`);
    cF.box.replaceChildren(h('h2', { class: 'ficha-n', text: f.n || '(sin razón social en el padrón)' }),
      h('p', { class: 'sub', text: `Estado en SUNAT: ${f.s ? sc(f.s) : 'sin dato'}` }),
      f.a && f.a.length ? h('p', { class: 'note', text: 'En las fuentes también aparece como: ' + f.a.join('; ') + '.' }) : null,
      minerales.length ? h('div', { class: 'ficha-l' }, h('h4', { text: 'Producción más reciente' }), ...minerales.map(m => { const ys = Object.keys(f.p[m]).sort(), y = ys[ys.length - 1]; return h('div', { class: 'ficha-f' }, h('span', { text: tc(m) }), h('b', { text: `${num(f.p[m][y], 0)} ${P[m].unidad}` }), h('small', { text: y })); })) : null,
      f.c ? h('div', { class: 'ficha-l' }, h('h4', { text: 'Derechos mineros por estado' }), ...Object.entries(f.c.est).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => h('div', { class: 'ficha-f' }, h('span', { text: k }), h('b', { text: num(v) })))) : null,
      h('button', { class: 'ghost', type: 'button', text: 'Elegir otra empresa', onclick: () => { actual = null; sinEmpresa(); sugeridas(); mostrarVista(panel, g1); } }));
    // producción metálica
    if (minerales.length) {
      st.m = minerales.includes(st.m) ? st.m : (minerales.includes('COBRE') ? 'COBRE' : minerales[0]);
      selM.replaceChildren(...minerales.map(m => h('option', { value: m, text: tc(m) }))); selM.value = st.m; fM.hidden = minerales.length < 2;
      selM.onchange = () => { st.m = selM.value; pintaProd(); };
      pintaProd();
    } else {
      fM.hidden = true; cP.setTitle('Producción anual'); cP.setSub('');
      cP.render(() => cP.box.replaceChildren(h('p', { class: 'vacio', text: 'Esta empresa no tiene producción metálica registrada en el Boletín Estadístico Minero.' }))); cP.setTable([], []);
    }
    function pintaProd() {
      const v = f.p[st.m], u = P[st.m].unidad, a0 = Math.min(...Object.keys(v).map(Number)), anios = Object.keys(P[st.m].top).sort().filter(a => +a >= a0);
      cP.setTitle(`Producción anual de ${st.m.toLowerCase()}`); cP.setSub(`${u} · MINEM`);
      cP.render(() => drawStack(cP, { cats: anios, series: [{ name: tc(st.m), color: '--s1', values: anios.map(a => v[a] || 0) }], fmt: x => num(x, 0), catLabel: String, aria: `Producción anual de ${st.m.toLowerCase()}` }));
      cP.setTable(['Año', u], anios.map(a => [a, num(v[a] || 0, 1)]).reverse());
    }
    // derechos mineros
    vista(g3, !!f.c);
    if (f.c) {
      const vd = {}; Object.entries(f.c.dep).forEach(([d, n]) => { if (d !== 'VARIOS' && d !== 'SIN DATO') vd[d] = n; });
      mapa.pintar({ titulo: 'Derechos mineros por departamento', sub: 'cantidad de derechos · INGEMMET', valores: vd, fmt: v => num(v, 0), unidad: 'derechos', sel: null, aria: 'Derechos mineros de la empresa por departamento' });
      const orden = Object.entries(f.c.est).sort((a, b) => b[1] - a[1]);
      cE.render(() => drawDonut(cE, { rows: filasEstado(orden), fmt: v => num(v, 0), centro: num(f.c.n), centroEtq: 'derechos', aria: 'Estado de los derechos de la empresa' }));
      cE.setTable(['Estado', 'Derechos'], orden.map(([e, n]) => [e, num(n)]));
    }
    // extracción no metálica
    vista(g4, productos.length > 0);
    if (productos.length) {
      st.p = productos.includes(st.p) ? st.p : productos[0];
      selP.replaceChildren(...productos.map(m => h('option', { value: m, text: sc(m) }))); selP.value = st.p; fP.hidden = productos.length < 2;
      selP.onchange = () => { st.p = selP.value; pintaExt(); };
      pintaExt();
    } else fP.hidden = true;
    function pintaExt() {
      const v = f.x[st.p], a0 = Math.min(...Object.keys(v).map(Number)), anios = D.extraccion.anios.map(String).filter(a => +a >= a0);
      cX.setTitle(`Extracción anual de ${st.p.toLowerCase()}`); cX.setSub('TM · MINEM');
      cX.render(() => drawStack(cX, { cats: anios, series: [{ name: sc(st.p), color: '--s2', values: anios.map(a => v[a] || 0) }], fmt: x => num(x, 0), catLabel: String, aria: `Extracción anual de ${st.p.toLowerCase()}` }));
      cX.setTable(['Año', 'TM'], anios.map(a => [a, num(v[a] || 0, 0)]).reverse());
    }
    vista(g2, true); mostrarVista(panel, g2);
  }
  async function update() {
    if (EMP) { if (!actual) mostrarVista(panel, g1); return; }
    if (cargando) return;
    cargando = true; mostrarVista(panel, g1);
    cL.box.replaceChildren(h('p', { class: 'vacio', text: 'Cargando empresas…' }));
    try { EMP = await (await fetch('empresas.json', { cache: 'no-cache' })).json(); }
    catch (e) { cL.box.replaceChildren(h('p', { class: 'vacio', text: 'No se pudo cargar la lista de empresas.' })); cargando = false; return; }
    indice = Object.entries(EMP).map(([r, f]) => ({ ruc: r, norm: norm([f.n || '', r, ...(f.a || [])].join(' ')) }));
    cargando = false;
    if (pendiente) { const r = pendiente; pendiente = null; if (EMP[r]) return abrir(r); }
    sugeridas();
  }
  const abrirRuc = async ruc => { if (!EMP) { pendiente = ruc; await update(); } else if (EMP[ruc]) abrir(ruc); };
  return { update, abrirRuc };
}


// =====================================================================
// Barra de filtros globales y arranque
// =====================================================================
const ICONOS = {
  resumen: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  mercado: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  produccion: 'M12 3 3 8l9 5 9-5-9-5zM3 13l9 5 9-5',
  actividad: 'M5 20V10M12 20V4M19 20v-7',
  fiscal: 'M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10l9-6 9 6',
  extraccion: 'M3 20h18M5 20l5-9 3 5 2-3 4 7',
  catastro: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  empresas: 'M4 21V5l8-2v18M12 9h8v12M7 9h2M7 13h2M7 17h2M15 13h2M15 17h2',
  descargas: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  proyectos: 'M5 21V4M5 4h11l-2 4 2 4H5',
};
const icono = k => { const v = s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s('path', { d: ICONOS[k] }, v); return v; };
const MIN_ORDEN = ['COBRE', 'ORO', 'ZINC', 'PLATA', 'PLOMO', 'ESTAÑO', 'MOLIBDENO', 'HIERRO'];
const ALIAS_HASH = { precios: 'mercado', inversion: 'actividad', empleo: 'actividad', canon: 'fiscal', sunat: 'fiscal' };

function crearBarra(D, ctx) {
  const minerales = [...MIN_ORDEN.filter(m => D.produccion.minerales[m]), ...Object.keys(D.produccion.minerales).filter(m => !MIN_ORDEN.includes(m)).sort((a, b) => a.localeCompare(b, 'es'))];
  const E = D.extraccion, total = k => E.productos[k].valores.reduce((a, x) => a + (x || 0), 0), productos = Object.keys(E.productos).sort((a, b) => total(b) - total(a));
  const deps = Object.keys(GEO.deps).sort((a, b) => NOMBRE_DEP(a).localeCompare(NOMBRE_DEP(b), 'es'));
  const selM = selector(minerales.map(m => [m, tc(m)]), G.mineral, v => { G.mineral = v; ctx.cambiado(); });
  const selP = selector(productos.map(k => [k, sc(E.productos[k].nombre)]), G.producto || productos[0], v => { G.producto = v; ctx.cambiado(); });
  const selA = h('select', { 'aria-label': 'Año' }); selA.onchange = () => { G.anio = selA.value; ctx.cambiado(); };
  const selD = selector([['TODOS', 'Todo el Perú'], ...deps.map(k => [k, NOMBRE_DEP(k)])], G.dep, v => ctx.setDep(v));
  const opsV = [['3', '3 años'], ['10', '10 años'], ['0', 'Todo']], seg = segmento(opsV, G.ventana, v => { G.ventana = v; ctx.cambiado(); });
  const fM = campo('Mineral', selM), fP = campo('Producto', selP), fA = campo('Año', selA), fD = campo('Departamento', selD), fV = campo('Periodo de las series', seg);
  const reset = h('button', { type: 'button', class: 'ghost', text: 'Restablecer', onclick: () => { G.mineral = 'COBRE'; G.dep = 'TODOS'; G.ventana = '10'; G.producto = productos[0]; G.anio = null; ctx.cambiado(true); } });
  const el = h('div', { class: 'filtros-bar', role: 'region', 'aria-label': 'Filtros globales' }, fM, fP, fA, fD, fV, h('span', { class: 'corte', id: 'corte' }), h('div', { class: 'f-reset' }, reset));
  const uso = (f, si) => { f.hidden = !si; };
  let sec = null;
  const sync = () => { selM.value = G.mineral; selP.value = G.producto || productos[0]; selD.value = G.dep; if (G.anio) selA.value = G.anio; [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(opsV[i][0] === G.ventana))); reset.hidden = false; };
  return {
    el, productos,
    configurar(s_) {
      sec = s_; const usa = s_.usa || [], usaProd = usa.includes('producto');
      uso(fM, usa.includes('mineral')); uso(fP, usaProd); el.hidden = !usa.length && !s_.barra; el.querySelector('.f-reset').hidden = !usa.length; uso(fA, usa.includes('anio') && !!s_.anios); uso(fD, usa.includes('dep')); uso(fV, usa.includes('ventana'));
      if (s_.anios) {
        const lista = s_.anios();
        if (!lista.includes(String(G.anio))) G.anio = G.anio ? lista.reduce((p, q) => Math.abs(+q - +G.anio) < Math.abs(+p - +G.anio) ? q : p) : lista[0];
        selA.replaceChildren(...lista.map(a => h('option', { value: a, text: s_.etqAnio ? s_.etqAnio(a) : a })));
      }
      sync();
    },
    sync,
  };
}

const ordenSecciones = [
  ['resumen', 'Panorama', secPanorama], ['mercado', 'Mercado', secMercado], ['produccion', 'Producción', secProduccion], ['extraccion', 'Extracción', secExtraccion],
  ['actividad', 'Inversión y empleo', secActividad], ['proyectos', 'Proyectos', secProyectos], ['fiscal', 'Canon y recaudación', secFiscal], ['catastro', 'Catastro', secCatastro],
  ['empresas', 'Empresas', (panel, D) => ({ ...tabEmpresas(panel, D), usa: [], barra: true })],
];

(async function () {
  let D;
  const falla = txt => { const e = document.getElementById('sub'); e.textContent = txt; e.style.color = 'var(--bad)'; };
  addEventListener('error', ev => /ResizeObserver/.test(ev.message || '') ? null : falla(`Error en el panel: ${ev.message}. Prueba recargar con Ctrl+F5.`));
  addEventListener('unhandledrejection', ev => falla(`Error en el panel: ${ev.reason && ev.reason.message || ev.reason}. Prueba recargar con Ctrl+F5.`));
  if (location.protocol === 'file:') { falla('Abriste el archivo desde el disco: el navegador bloquea la carga de datos. Usa la dirección https://cccusco-devs.github.io/mineria-peru-datos/tablero/ o ejecuta "python -m http.server" en la carpeta portal.'); return; }
  try {
    D = await fetch('datos.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('datos.json ' + r.status); return r.json(); });
  } catch (e) { falla(`No se pudieron cargar los datos (${e.message}). Prueba recargar con Ctrl+F5.`); return; }
  try { MOD = await fetch('modelos.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); } catch (e) { MOD = null; }   // opcional: sin él no aparecen los selectores de modelo
  try { GEO = await fetch('peru.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('peru.json ' + r.status); return r.json(); }); }
  catch (e) { GEO = { w: 1, h: 1, deps: {} }; falla(`No se pudo cargar el mapa (${e.message}); el resto funciona.`); }
  document.getElementById('sub').textContent = `Datos al ${D.generado} · MINEM, BCRP, MEF, SUNAT e INGEMMET`;
  const corteEl = () => document.getElementById('corte'); setTimeout(() => { const c = corteEl(); if (c) { c.textContent = `Datos al ${D.generado}`; c.title = 'MINEM, BCRP, MEF, SUNAT e INGEMMET'; } }, 0);
  const bTema = document.getElementById('tema'), raiz = document.documentElement;
  const pintaTema = () => { bTema.textContent = raiz.dataset.tema === 'claro' ? 'Tema oscuro' : 'Tema claro'; document.querySelector('meta[name=theme-color]').content = raiz.dataset.tema === 'claro' ? '#e7e6e3' : '#0a0a0b'; };
  bTema.onclick = () => { raiz.dataset.tema = raiz.dataset.tema === 'claro' ? 'oscuro' : 'claro'; try { localStorage.setItem('tema2', raiz.dataset.tema); } catch (e) {} pintaTema(); vivas[actual] && vivas[actual].update(); };
  pintaTema();
  const ajustaBarra = () => raiz.style.setProperty('--alto-barra', document.querySelector('.barra').offsetHeight + 'px');
  ajustaBarra(); addEventListener('resize', ajustaBarra);
  // alto que queda para el contenido bajo el contexto fijo: las vistas en cuadrícula lo llenan sin barra de desplazamiento
  const ajustaUtil = () => { const c = document.querySelector('.cuerpo'), cs = getComputedStyle(c); raiz.style.setProperty('--alto-util', Math.max(300, c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) + 'px'); };
  addEventListener('resize', ajustaUtil); new ResizeObserver(ajustaUtil).observe(document.querySelector('.cuerpo'));
  document.getElementById('btn-datos').append(icono('descargas'), 'Descargar datos');
  document.getElementById('m-tablero').append(icono('resumen'), 'Tablero');
  document.getElementById('m-descargas').append(icono('descargas'), 'Descargas y notas');

  const tabs = document.getElementById('tabs'), paneles = document.getElementById('paneles'), vivas = {};
  // en pantallas amplias las secciones van en la misma fila que el logo, para ganar altura
  const mqFit = matchMedia('(min-width:1180px) and (min-height:560px)');
  const colocaTabs = () => { if (mqFit.matches) document.querySelector('.barra').insertBefore(tabs, document.getElementById('tema')); else document.querySelector('.principal').prepend(tabs); ajustaBarra(); ajustaUtil(); };
  mqFit.addEventListener('change', colocaTabs); colocaTabs();
  let actual = 'resumen';
  const guardarHash = () => {
    const p = new URLSearchParams();
    if (G.mineral !== 'COBRE') p.set('m', G.mineral);
    if (G.producto && G.producto !== barra.productos[0]) p.set('p', G.producto);
    if (G.anio) p.set('a', G.anio);
    if (G.dep !== 'TODOS') p.set('d', G.dep);
    if (G.ventana !== '10') p.set('v', G.ventana);
    history.replaceState(null, '', '#' + actual + (p.toString() ? '?' + p : ''));
  };
  const ctx = {
    ir: (id, arg) => { mostrar(id); if (arg && vivas[id].abrirRuc) vivas[id].abrirRuc(arg); window.scrollTo({ top: 0 }); },
    setDep: k => { G.dep = k; ctx.cambiado(); },
    cambiado: (reconfigurar) => { if (reconfigurar) barra.configurar(vivas[actual]); barra.sync(); guardarHash(); vivas[actual].update(); },
  };
  // estado inicial desde el enlace (#seccion?m=ORO&a=2024&d=CUSCO)
  const [idH, qH] = location.hash.slice(1).split('?'), pq = new URLSearchParams(qH || '');
  if (pq.get('m') && D.produccion.minerales[pq.get('m')]) G.mineral = pq.get('m');
  if (pq.get('a')) G.anio = pq.get('a');
  if (pq.get('d') && GEO.deps[pq.get('d')]) G.dep = pq.get('d');
  if (['3', '10', '0'].includes(pq.get('v'))) G.ventana = pq.get('v');
  if (pq.get('p') && D.extraccion.productos[pq.get('p')]) G.producto = pq.get('p');
  if (['kalman', 'arima'].includes(pq.get('modelo'))) ['produccion', 'precios', 'exportaciones', 'empleo'].forEach(b => { MODO[b] = pq.get('modelo'); });  // #produccion?modelo=arima
  if (!G.producto) G.producto = Object.keys(D.extraccion.productos).sort((a, b) => D.extraccion.productos[b].valores.reduce((q, x) => q + (x || 0), 0) - D.extraccion.productos[a].valores.reduce((q, x) => q + (x || 0), 0))[0];
  const barra = crearBarra(D, ctx);
  document.getElementById('filtros').prepend(barra.el);

  // en pantallas amplias las pestañas de vista y los filtros propios de la sección suben a la barra de filtros
  let movidos = [];
  const alBarra = id => {
    movidos.reverse().forEach(([el, par]) => par.prepend(el)); movidos = [];
    if (!mqFit.matches) return;
    const panel = document.getElementById('p-' + id), ref = barra.el.querySelector('#corte');
    [...panel.querySelectorAll(':scope > .filters.local')].forEach(el => { movidos.push([el, panel]); barra.el.insertBefore(el, ref); });
    const nav = panel.querySelector(':scope > .int-tabs');
    if (nav && !nav.hidden) { movidos.push([nav, panel]); barra.el.insertBefore(nav, ref); }
  };
  mqFit.addEventListener('change', () => alBarra(actual));
  const mostrar = id => {
    hideTip(); actual = id;
    ordenSecciones.forEach(([k]) => {
      const sel = k === id;
      document.getElementById('t-' + k).setAttribute('aria-selected', String(sel));
      document.getElementById('p-' + k).hidden = !sel;
    });
    const etq = ordenSecciones.find(([k]) => k === id)[1];
    document.getElementById('titulo').textContent = id === 'resumen' ? 'Panorama de la minería' : etq;
    document.title = `${etq} · Minería del Perú`;
    barra.configurar(vivas[id]); alBarra(id);
    const cx = document.getElementById('ctx'); cx.replaceChildren(...(vivas[id].ctxKpis ? [vivas[id].ctxKpis] : [])); cx.hidden = !vivas[id].ctxKpis;
    vivas[id].update();
    guardarHash();
    ajustaUtil();
  };
  ordenSecciones.forEach(([id, etq, fn]) => {
    tabs.append(h('button', { role: 'tab', id: 't-' + id, 'aria-selected': 'false', 'aria-controls': 'p-' + id, onclick: () => { mostrar(id); } }, icono(id), etq));
    const panel = h('section', { id: 'p-' + id, role: 'tabpanel', hidden: true });
    paneles.append(panel);
    vivas[id] = fn(panel, D, ctx); finalizaPanel(panel, vivas[id]);
  });
  const ini = ALIAS_HASH[idH] || idH;
  mostrar(ordenSecciones.some(([k]) => k === ini) ? ini : 'resumen');
  if (pq.get('ruc') && /^\d{11}$/.test(pq.get('ruc'))) { mostrar('empresas'); vivas.empresas.abrirRuc(pq.get('ruc')); }   // #empresas?ruc=20100...
  addEventListener('hashchange', () => location.reload());   // enlace pegado o editado a mano en la barra (el panel mismo usa replaceState y no lo dispara)
  document.getElementById('pie').append(
    'Elaboración propia a partir de fuentes públicas; no es una publicación oficial. Fuentes: MINEM, BCRP, MEF, SUNAT, INGEMMET. Límites departamentales: Natural Earth (dominio público), mapa de referencia. Cada serie con su fecha de corte está en el ', h('a', { href: '../descargas/catalogo.csv', text: 'catálogo' }),
    '. ', h('a', { href: '../', text: 'Volver a las descargas' }), '. Los nombres de personas naturales vienen tal cual de las fuentes públicas; para pedir la corrección o el retiro de un dato, abre una solicitud en ', h('a', { href: 'https://github.com/CCCusco-Devs/mineria-peru-datos/issues', text: 'el repositorio' }), '.');
})();
