'use strict';
const NS = 'http://www.w3.org/2000/svg';
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const MINUSCULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'el']);
const RELEASES = 'https://github.com/CCCusco-Devs/mineria-peru-datos/releases/latest';
const GRIS = '--gray-bar';

// ---------- utilidades ----------
const tc = s => s.toLowerCase().split(' ').map((w, i) => (i > 0 && MINUSCULAS.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const num = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const compact = v => {
  const a = Math.abs(v);
  let t;
  if (a >= 1e9) t = (v / 1e9).toFixed(1) + ' mil M';
  else if (a >= 1e6) t = (v / 1e6).toFixed(1) + ' M';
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
function card(parent, { title, sub, nota, descarga, ver }) {
  const box = h('div', { class: 'plot' });
  const legend = h('div', { class: 'legend', hidden: true });
  const tabla = h('div', { class: 'tabla', hidden: true });
  const subEl = h('p', { class: 'sub', text: sub || '' });
  const titleEl = h('h3', { text: title });
  const btn = h('button', { class: 'ghost', type: 'button', 'aria-expanded': 'false', text: ver ? 'Ver detalle →' : 'Ver tabla' });
  btn.onclick = ver ? ver : () => {
    const abrir = tabla.hidden;
    tabla.hidden = !abrir;
    btn.setAttribute('aria-expanded', String(abrir));
    btn.textContent = abrir ? 'Ocultar tabla' : 'Ver tabla';
  };
  const pie = h('p', { class: 'note' });
  if (nota) pie.append(nota + ' ');
  if (descarga) pie.append('Datos completos: ', h('a', { href: descarga.url, text: descarga.nombre }), '.');
  const sec = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, titleEl, btn), h('div', { class: 'dentro' }, subEl, legend, box, pie, tabla));
  parent.append(sec);
  const c = {
    box, fn: null,
    setTitle: t => { titleEl.textContent = t; },
    setSub: t => { subEl.textContent = t; },
    render(fn) { c.fn = fn; fn(); },
    setLegend(items, tipo) {
      legend.replaceChildren(...items.map(i => h('span', {}, h('i', { class: tipo === 'line' ? 'ln' : '', style: `background:var(${i.color})` }), i.name)));
      legend.hidden = items.length < 2;
    },
    setTable(cols, filas) {
      tabla.replaceChildren(h('table', {},
        h('thead', {}, h('tr', {}, cols.map(t => h('th', { text: t })))),
        h('tbody', {}, filas.map(r => h('tr', {}, r.map((v, i) => h('td', { class: i ? 'num' : '', text: v })))))));
    },
  };
  let ancho = 0;
  new ResizeObserver(() => { const w = box.clientWidth; if (w !== ancho) { ancho = w; if (c.fn) c.fn(); } }).observe(box);
  return c;
}

// ---------- gráfico de líneas ----------
function drawLine(c, o) {
  const box = c.box;
  if (o.series.length === 1 && o.series[0].color === '--s1') o = { ...o, series: [{ ...o.series[0], color: '--ink' }] };
  box.replaceChildren();
  const W = Math.floor(box.clientWidth);
  if (W < 60) return;
  const vals = o.series.flatMap(x => x.values).filter(v => v != null);
  if (!vals.length) { box.append(h('p', { class: 'vacio', text: 'Sin datos para esta selección.' })); return; }
  const H = o.h || 270, m = { l: 52, r: 18, t: 16, b: 28 }, pw = W - m.l - m.r, ph = H - m.t - m.b, n = o.labels.length;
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

  o.series.forEach(se => {
    let d = '', pen = false, ini = -1, fin = -1;
    se.values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
      pen = true;
      if (ini < 0) ini = i;
      fin = i;
    });
    if (o.series.length === 1 && ini >= 0)
      s('path', { d: d + `L${X(fin).toFixed(1)} ${Y(y0)}L${X(ini).toFixed(1)} ${Y(y0)}Z`, style: `fill:${degradado(svg, se.color)};stroke:none` }, svg);
    s('path', { d, class: 'ln', style: `stroke:var(${se.color})` }, svg);
    if (fin >= 0) {
      s('circle', { cx: X(fin), cy: Y(se.values[fin]), r: 4, class: 'dot', style: `fill:var(${se.color})` }, svg);
      if (o.series.length === 1)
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
    showTip(x, y, o.anual ? String(o.labels[i]) : mesLargo(o.labels[i]), o.series.map(se => ({ name: se.name, color: se.color, value: se.values[i] == null ? '—' : o.fmt(se.values[i]) })));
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
  const H = o.h || 300, m = { l: 52, r: 10, t: 14, b: 30 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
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
    const fila = h('div', { class: 'row', tabindex: '0' },
      h('span', { class: 'n', text: r.name }),
      h('span', { class: 'bw' },
        h('span', { class: 'b', style: `width:${Math.max(r.value / max * 70, 0.5)}%;background:var(${r.color || '--ink'})` }),
        h('span', { class: 'val', text: o.fmt(r.value) })));
    const ver = () => { const b = fila.getBoundingClientRect(); showTip(b.left + b.width / 2, b.top, r.name, [{ name: o.unidad || '', value: o.fmt(r.value) }]); };
    fila.addEventListener('pointermove', ev => showTip(ev.clientX, ev.clientY, r.name, [{ name: o.unidad || '', value: o.fmt(r.value) }]));
    fila.addEventListener('pointerleave', hideTip);
    fila.addEventListener('focus', ver);
    fila.addEventListener('blur', hideTip);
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
  const S = 200, R = 92, r0 = 64, cx = S / 2, cy = S / 2, hueco = 0.012;
  const svg = s('svg', { viewBox: `0 0 ${S} ${S}`, width: S, height: S, role: 'img', 'aria-label': o.aria });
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
const campo = (t, ctl) => h('label', { class: 'field' }, h('span', { text: t }), ctl);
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

// ---------- secciones ----------
function tabPrecios(panel, D) {
  const st = { mineral: 'COBRE', ventana: '120' };
  const orden = ['COBRE', 'ORO', 'PLATA', 'ZINC', 'PLOMO', 'ESTAÑO', 'MOLIBDENO', 'HIERRO'].filter(m => D.precios.valores[m]);
  const filtros = h('div', { class: 'filters' },
    campo('Mineral', selector(orden.map(m => [m, tc(m)]), st.mineral, v => { st.mineral = v; update(); })),
    campo('Periodo', segmento([['36', '3 años'], ['120', '10 años'], ['0', 'Todo']], st.ventana, v => { st.ventana = v; update(); })));
  const c1 = card(panel, { title: '', sub: '', nota: 'Son precios de exportación, no cotizaciones LME ni LBMA.', descarga: descargaCsv('precios_exportacion_bcrp.csv') });
  const c2 = card(panel, { title: '', sub: '', nota: 'Valor FOB de las exportaciones mineras tradicionales; la serie empieza en 2012.', descarga: descargaCsv('exportaciones_mineras_bcrp.csv') });
  panel.prepend(filtros);
  function update() {
    const mn = st.mineral, w = +st.ventana, u = D.precios.unidad[mn];
    const [pl, pv] = recorte(D.precios.fechas, D.precios.valores[mn], w);
    c1.setTitle(`Precio de exportación: ${tc(mn)}`);
    c1.setSub(`${u} · mensual · BCRP`);
    c1.render(() => drawLine(c1, { labels: pl, series: [{ name: tc(mn), color: '--s1', values: pv }], fmt: v => num(v, v < 20 ? 2 : 1), aria: `Precio de exportación mensual del ${mn.toLowerCase()}` }));
    c1.setTable(['Mes', u], pl.map((l, i) => [mesLargo(l), num(pv[i], 2)]).reverse());
    const [el, ev] = recorte(D.exportaciones.fechas, D.exportaciones.valores[mn], w);
    c2.setTitle(`Exportaciones: ${tc(mn)}`);
    c2.setSub('millones de US$ FOB · mensual · BCRP');
    c2.render(() => drawLine(c2, { labels: el, series: [{ name: tc(mn), color: '--s1', values: ev }], fmt: v => num(v, 1), aria: `Exportaciones mensuales de ${mn.toLowerCase()}` }));
    c2.setTable(['Mes', 'US$ millones'], el.map((l, i) => [mesLargo(l), num(ev[i], 1)]).reverse());
  }
  return { update };
}

function tabProduccion(panel, D) {
  const P = D.produccion, H = D.historica, minerales = Object.keys(P.minerales).sort((a, b) => a.localeCompare(b, 'es'));
  const anios = Object.keys(P.minerales.COBRE.top).sort(), ultA = P.ultimo_mes.slice(0, 4), ultM = +P.ultimo_mes.slice(5);
  const st = { mineral: 'COBRE', anio: anios.includes('2025') ? '2025' : anios[anios.length - 1] };
  const parcial = a => a === ultA && ultM < 12 ? `${a} (ene–${MES[ultM - 1]})` : a;
  const filtros = h('div', { class: 'filters' },
    campo('Mineral', selector(minerales.map(m => [m, tc(m)]), st.mineral, v => { st.mineral = v; update(); })),
    campo('Titulares: año', selector(anios.slice().reverse().map(a => [a, parcial(a)]), st.anio, v => { st.anio = v; update(); })));
  const nota = 'Solo etapa concentración, la que suma el Boletín Estadístico Minero; no sumes etapas distintas. Cifras ajustadas al 27-ene-2025 (2023), 28-oct-2025 (2024) y 28-oct-2026 (2025 y 2026); los archivos de 2001 a 2022 no traen fecha de corte. Hasta 2019 MINEM publica un Excel por mineral, y el hierro de 2001 a 2013 viene en toneladas largas finas (aquí convertido a TMF). El oro de 2001-2004 y 2015-2019 incluye la estimación de productores artesanales por región, que MINEM suma al total nacional.';
  const c1 = card(panel, { title: '', sub: '', nota, descarga: descargaCsv('produccion_metalica_mensual.csv', true) });
  const c3 = card(panel, { title: '', sub: '', nota: 'Serie nacional de los Anuarios Estadísticos de Minería, sin detalle por titular. Los años sin dato en la fuente aparecen como hueco. El oro y la plata van en kilos aquí, y en gramos y kilos finos en la serie mensual.', descarga: descargaCsv('produccion_metalica_nacional_anual.csv') });
  const c2 = card(panel, { title: '', sub: '', nota: 'Los titulares que son personas naturales aparecen tal como los publica MINEM.' });
  panel.prepend(filtros);
  function update() {
    const m = P.minerales[st.mineral], u = m.unidad;
    c1.setTitle(`Producción mensual de ${st.mineral.toLowerCase()}`);
    c1.setSub(`${u}${m.tlf_hasta ? ` (hasta ${m.tlf_hasta}, convertido de toneladas largas finas)` : ''} · MINEM · ${mesLargo(P.fechas[0])} a ${mesLargo(P.ultimo_mes)}`);
    c1.render(() => drawLine(c1, { labels: P.fechas, series: [{ name: tc(st.mineral), color: '--s1', values: P.fechas.map((_, i) => m.valores[i]) }], fmt: v => num(v, v < 100 ? 1 : 0), aria: `Producción mensual de ${st.mineral.toLowerCase()}` }));
    c1.setTable(['Mes', u], P.fechas.map((l, i) => [mesLargo(l), num(m.valores[i] ?? 0, 1)]).reverse());
    const hm = H.minerales[st.mineral];
    c3.setTitle(`Producción nacional anual de ${st.mineral.toLowerCase()}, 1901 a 2022`);
    c3.setSub(`${hm ? hm.unidad : ''} · MINEM, Anuarios`);
    c3.render(() => hm ? drawLine(c3, { labels: H.anios.map(String), anual: true, series: [{ name: tc(st.mineral), color: '--s1', values: hm.valores }], fmt: v => num(v, v < 100 ? 1 : 0), aria: `Producción nacional anual de ${st.mineral.toLowerCase()}` })
      : c3.box.replaceChildren(h('p', { class: 'vacio', text: 'La serie nacional no incluye este mineral.' })));
    c3.setTable(['Año', hm ? hm.unidad : ''], hm ? H.anios.map((a, i) => [String(a), hm.valores[i] == null ? '—' : num(hm.valores[i], 1)]).reverse() : []);
    const top = (m.top[st.anio] || []).map(([name, value]) => ({ name, value }));
    c2.setTitle(`Mayores titulares de ${st.mineral.toLowerCase()} en ${parcial(st.anio)}`);
    c2.setSub(`${u} acumuladas · top 10`);
    c2.render(() => drawBars(c2, { rows: top, fmt: v => num(v, 0), unidad: u }));
    c2.setTable(['Titular', u], top.map(r => [r.name, num(r.value, 1)]));
  }
  return { update };
}

function tabInversion(panel, D) {
  const I = D.inversion, st = { dep: 'TODOS', ventana: '0' };
  const deps = Object.keys(I.datos).sort((a, b) => a.localeCompare(b, 'es'));
  const filtros = h('div', { class: 'filters' },
    campo('Departamento', selector([['TODOS', 'Todo el Perú'], ...deps.map(d => [d, tc(d)])], st.dep, v => { st.dep = v; update(); })),
    campo('Periodo', segmento([['10', 'Últimos 10 años'], ['0', 'Todo (desde 2000)']], st.ventana, v => { st.ventana = v; update(); })));
  const ultimo = mesLargo(I.ultimo_mes);
  const c = card(panel, { title: 'Inversión minera por rubro', sub: 'millones de US$ por año · MINEM',
    nota: `El último año llega solo hasta ${ultimo}. Hasta marzo de 2009 son declaraciones trimestrales de inversiones mayores a US$100,000, no comparables de forma directa con el resto.`,
    descarga: descargaCsv('inversion_minera.csv') });
  panel.prepend(filtros);
  const ultAnio = I.anios[I.anios.length - 1];
  function update() {
    const { anios, series } = invSeries(D, st.dep, +st.ventana);
    c.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
    c.render(() => drawStack(c, { cats: anios, series, fmt: v => num(v, 1), catLabel: a => a === ultAnio ? a + '*' : String(a),
      catTip: a => a === ultAnio ? `${a} (hasta ${ultimo})` : String(a), aria: 'Inversión minera anual apilada por rubro' }));
    c.setTable(['Año', ...series.map(x => x.name), 'Total'], anios.map((a, i) => {
      const vs = series.map(x => x.values[i]);
      return [String(a), ...vs.map(v => num(v, 1)), num(vs.reduce((p, q) => p + q, 0), 1)];
    }).reverse());
  }
  return { update };
}

function tabEmpleo(panel, D) {
  const E = D.empleo, st = { dep: 'TODOS' };
  const deps = Object.keys(E.valores).sort((a, b) => a.localeCompare(b, 'es'));
  const filtros = h('div', { class: 'filters' },
    campo('Departamento', selector([['TODOS', 'Todo el Perú'], ...deps.map(d => [d, tc(d)])], st.dep, v => { st.dep = v; update(); })));
  const c1 = card(panel, { title: '', sub: 'trabajadores directos · mensual · MINEM (ESTAMIN)', nota: 'La serie empieza en 2020, cuando MINEM pasó a usar la Declaración Estadística Mensual; no es comparable con la serie anual 2015-2019 del boletín.', descarga: descargaCsv('empleo_minero.csv') });
  const c2 = card(panel, { title: '', sub: '', nota: 'El departamento elegido arriba aparece resaltado.' });
  panel.prepend(filtros);
  const ult = E.fechas.length - 1;
  function update() {
    const vals = st.dep === 'TODOS' ? empleoTotal(D) : E.valores[st.dep];
    const nombre = st.dep === 'TODOS' ? 'Todo el Perú' : tc(st.dep);
    c1.setTitle(`Empleo minero directo: ${nombre}`);
    c1.render(() => drawLine(c1, { labels: E.fechas, series: [{ name: nombre, color: '--s1', values: vals }], fmt: v => num(v), aria: `Empleo minero mensual: ${nombre}` }));
    c1.setTable(['Mes', 'Trabajadores'], E.fechas.map((l, i) => [mesLargo(l), num(vals[i] ?? 0)]).reverse());
    const rows = deps.map(d => ({ name: tc(d), value: E.valores[d][ult] || 0, color: st.dep === 'TODOS' || st.dep === d ? '--s1' : GRIS }))
      .filter(r => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 12);
    c2.setTitle(`Empleo por departamento, ${mesLargo(E.fechas[ult])}`);
    c2.setSub('trabajadores directos · los 12 mayores');
    c2.render(() => drawBars(c2, { rows, fmt: v => num(v), unidad: 'trabajadores' }));
    c2.setTable(['Departamento', 'Trabajadores'], rows.map(r => [r.name, num(r.value)]));
  }
  return { update };
}

function tabCanon(panel, D) {
  const T = D.transferencias, st = { nivel: 'TODOS', dep: 'TODOS' };
  const anios = [...new Set(T.filas.map(f => f[3]))].sort((a, b) => a - b);
  const deps = [...new Set(T.filas.map(f => f[1]))].sort((a, b) => a.localeCompare(b, 'es'));
  const filtros = h('div', { class: 'filters' },
    campo('Nivel de gobierno', selector([['TODOS', 'Todos'], ['GOBIERNO LOCAL', 'Gobiernos locales'], ['GOBIERNO REGIONAL', 'Gobiernos regionales'], ['GOBIERNO NACIONAL', 'Gobierno nacional']], st.nivel, v => { st.nivel = v; update(); })),
    campo('Departamento', selector([['TODOS', 'Todos'], ...deps.map(d => [d, tc(d)])], st.dep, v => { st.dep = v; update(); })));
  const ultAnio = anios[anios.length - 1];
  const c = card(panel, { title: 'Canon y regalías mineras transferidos', sub: 'millones de S/ acreditados por año · MEF',
    nota: `Solo recursos autorizados. El último año llega hasta ${MES[T.ultimo_mes - 1]} de ${ultAnio}. La regalía contractual aparece desde 2016 y la vigencia de minas desde 2024. FOCAM y el canon gasífero no se incluyen porque son de gas.`,
    descarga: descargaCsv('transferencias_mineras_mef.csv', true) });
  panel.prepend(filtros);
  function update() {
    const { series } = canonSeries(D, st.nivel, st.dep);
    c.setLegend(series.filter(x => x.values.some(v => v > 0)).map(x => ({ name: x.name, color: x.color })), 'sq');
    c.render(() => drawStack(c, { cats: anios, series, fmt: v => num(v, 1), catLabel: a => a === ultAnio ? a + '*' : String(a),
      catTip: a => a === ultAnio ? `${a} (hasta ${MES[T.ultimo_mes - 1]})` : String(a), aria: 'Canon y regalías mineras por año' }));
    c.setTable(['Año', ...series.map(x => x.name), 'Total'], anios.map((a, i) => {
      const vs = series.map(x => x.values[i]);
      return [String(a), ...vs.map(v => num(v, 1)), num(vs.reduce((p, q) => p + q, 0), 1)];
    }).reverse());
  }
  return { update };
}

function tabSunat(panel, D) {
  const S = D.sunat;
  const c = card(panel, { title: 'Recaudación de la minería metálica', sub: 'millones de S/ por año · SUNAT, tributos internos',
    nota: 'Actividad declarada por los contribuyentes en su RUC (CIIU Rev. 3 códigos 1310 y 1320). Queda por debajo del Boletín Estadístico Minero; si se suma el código 1429 (otras minas y canteras) se acerca a menos de 1.5% de diferencia, pero MINEM no documenta qué códigos usa. Los montos están en soles; el Excel de SUNAT los muestra en miles.',
    descarga: descargaCsv('recaudacion_sunat_a22.csv', true) });
  function update() {
    const series = sunatSeries(D);
    c.setLegend(series.map(x => ({ name: x.name, color: x.color })), 'sq');
    c.render(() => drawStack(c, { cats: S.anios, series, fmt: v => num(v, 0), catLabel: String, aria: 'Recaudación anual de la minería metálica por concepto' }));
    c.setTable(['Año', ...series.map(x => x.name), 'Total'], S.anios.map((a, i) => {
      const vs = series.map(x => x.values[i]);
      return [String(a), ...vs.map(v => num(v, 0)), num(vs.reduce((p, q) => p + q, 0), 0)];
    }).reverse());
  }
  return { update };
}

// ---------- cifras principales ----------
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
function kpis(D, el, ir) {
  const exp = D.exportaciones, ult = exp.fechas[exp.fechas.length - 1], aU = +ult.split('-')[0], mU = +ult.split('-')[1];
  const et = exp.valores['TOTAL MINEROS'];
  const e1 = sumaPeriodo(exp.fechas, et, aU, mU), e0 = sumaPeriodo(exp.fechas, et, aU - 1, mU);
  const I = D.inversion, iA = I.ultimo_mes.split('-')[0], i1 = I.ytd_agosto[iA], i0 = I.ytd_agosto[String(+iA - 1)];
  const Em = D.empleo, eu = Em.fechas.length - 1, et2 = empleoTotal(D), w1 = et2[eu], w0 = et2[eu - 12];
  const pc = D.precios.valores.COBRE, pu = pc.length - 1;
  const P = D.produccion, cu = P.minerales.COBRE, pa = +P.ultimo_mes.slice(0, 4), pm = +P.ultimo_mes.slice(5);
  const c1 = sumaPeriodo(P.fechas, cu.valores, pa, pm), c0 = sumaPeriodo(P.fechas, cu.valores, pa - 1, pm);
  const T = D.transferencias, cs = canonSeries(D, 'TODOS', 'TODOS'), tot = i => cs.series.reduce((a, x) => a + x.values[i], 0);
  const ca = cs.anios.length - 1 - (T.ultimo_mes < 12 ? 1 : 0), canon1 = tot(ca), canon0 = tot(ca - 1);
  const t = (id, l, v, a, b, ref, serie) => h('button', { class: 'tile', type: 'button', onclick: () => ir(id), 'aria-label': `${l}: ${v}. Ver detalle` },
    h('span', { class: 'cima' }, h('span', {}, h('span', { class: 'l', text: l }), h('span', { class: 'v', text: v })), serie ? spark(serie) : null),
    h('span', { class: 'pie-t' }, h('span', { text: ref }), h('b', { class: 'pill' + (a >= b ? '' : ' baja'), text: varPct(a, b) })));
  const ult24 = a => a.slice(-25);
  const inv = invSeries(D, 'TODOS', 0), invTot = inv.anios.map((_, i) => inv.series.reduce((q, x) => q + x.values[i], 0));  // el último año es parcial: no entra al minigráfico
  el.replaceChildren(
    t('precios', `Precio del cobre, ${mesLargo(D.precios.fechas[pu])}`, `¢US$ ${num(pc[pu], 1)}/lb`, pc[pu], pc[pu - 12], `frente a ${mesLargo(D.precios.fechas[pu - 12])}`, ult24(pc)),
    t('produccion', `Producción de cobre ene–${MES[pm - 1]} ${pa}`, num(c1 / 1e3, 0) + ' mil TMF', c1, c0, `frente al mismo periodo de ${pa - 1}`, ult24(cu.valores.map(v => v))),
    t('precios', `Exportaciones mineras ene–${MES[mU - 1]} ${aU}`, 'US$ ' + compact(e1 * 1e6), e1, e0, `frente al mismo periodo de ${aU - 1}`, ult24(et)),
    t('inversion', `Inversión minera ene–${MES[+I.ultimo_mes.split('-')[1] - 1]} ${iA}`, 'US$ ' + compact(i1), i1, i0, `frente a ${+iA - 1}`, invTot.slice(-12, -1)),
    t('empleo', `Empleo minero directo, ${mesLargo(Em.fechas[eu])}`, num(w1), w1, w0, `frente a ${mesLargo(Em.fechas[eu - 12])}`, ult24(et2)),
    t('canon', `Canon y regalías ${cs.anios[ca]}`, 'S/ ' + compact(canon1 * 1e6), canon1, canon0, `frente a ${cs.anios[ca - 1]}`, cs.anios.slice(0, ca + 1).map((_, i) => tot(i)).slice(-12)));
}

// ---------- resumen: todo lo principal en una pantalla ----------
function tabResumen(panel, D, ir) {
  const grupo = nombre => { const g = h('div', { class: 'grid2' }); panel.append(h('h2', { class: 'grupo', text: nombre }), g); return g; };
  const gMer = grupo('Mercado'), gPro = grupo('Producción'), gAct = grupo('Actividad'), gFis = grupo('Ingresos para el Estado');
  const mk = (g, id) => card(g, { title: '', sub: '', ver: () => ir(id) });
  const cPre = mk(gMer, 'precios'), cExp = mk(gMer, 'precios'), cPro = mk(gPro, 'produccion'), cTop = mk(gPro, 'produccion'),
    cInv = mk(gAct, 'inversion'), cEmp = mk(gAct, 'empleo'), cCan = mk(gFis, 'canon'), cSun = mk(gFis, 'sunat');
  const alt = 220;
  function update() {
    const [pl, pv] = recorte(D.precios.fechas, D.precios.valores.COBRE, 36);
    cPre.setTitle('Precio del cobre'); cPre.setSub(`¢US$ por libra · últimos 3 años · BCRP (precio de exportación)`);
    cPre.render(() => drawLine(cPre, { labels: pl, series: [{ name: 'Cobre', color: '--s1', values: pv }], fmt: v => num(v, 1), h: alt, aria: 'Precio mensual de exportación del cobre, últimos 3 años' }));
    const P = D.produccion, cu = P.minerales.COBRE;
    cPro.setTitle('Producción de cobre'); cPro.setSub(`${cu.unidad} por mes · MINEM · ${mesLargo(P.fechas[0])} a ${mesLargo(P.ultimo_mes)}`);
    cPro.render(() => drawLine(cPro, { labels: P.fechas, series: [{ name: 'Cobre', color: '--s1', values: cu.valores }], fmt: v => num(v), h: alt, aria: 'Producción mensual de cobre' }));
    const ex = D.exportaciones, eu = ex.fechas[ex.fechas.length - 1], ea = +eu.split('-')[0], em = +eu.split('-')[1];
    const porM = Object.keys(ex.valores).filter(k => k !== 'TOTAL MINEROS' && k !== 'RESTO DE MINEROS').map(k => [k, sumaPeriodo(ex.fechas, ex.valores[k], ea, em)]).sort((a, b) => b[1] - a[1]);
    const grandes = porM.slice(0, 5), resto = porM.slice(5).reduce((a, x) => a + x[1], 0) + sumaPeriodo(ex.fechas, ex.valores['RESTO DE MINEROS'], ea, em);
    const filasExp = [...grandes.map(([k, v], i) => ({ name: tc(k), value: v, color: '--s' + (i + 1) })), { name: 'Resto', value: resto, color: GRIS }];
    cExp.setTitle('Exportaciones por mineral'); cExp.setSub(`US$ FOB · ene–${MES[em - 1]} ${ea} · BCRP`);
    cExp.render(() => drawDonut(cExp, { rows: filasExp, fmt: v => 'US$ ' + compact(v * 1e6), centro: compact(filasExp.reduce((a, r) => a + r.value, 0) * 1e6), centroEtq: 'US$ exportados', aria: 'Reparto de las exportaciones mineras por mineral' }));
    const Pq = D.produccion, anioT = Pq.ultimo_mes.slice(0, 4), topC = (Pq.minerales.COBRE.top[anioT] || []).slice(0, 7).map(([name, value]) => ({ name, value }));
    cTop.setTitle(`Mayores titulares de cobre, ${anioT}`); cTop.setSub(`${Pq.minerales.COBRE.unidad} · ene–${MES[+Pq.ultimo_mes.slice(5) - 1]} · MINEM · top 7`);
    cTop.render(() => drawBars(cTop, { rows: topC, fmt: v => num(v, 0), unidad: Pq.minerales.COBRE.unidad }));
    const inv = invSeries(D, 'TODOS', 10);
    cInv.setTitle('Inversión minera por rubro'); cInv.setSub('millones de US$ por año · últimos 10 años · MINEM');
    cInv.setLegend(inv.series.map(x => ({ name: x.name, color: x.color })), 'sq');
    const ultI = D.inversion.anios[D.inversion.anios.length - 1];
    cInv.render(() => drawStack(cInv, { cats: inv.anios, series: inv.series, fmt: v => num(v, 1), catLabel: a => a === ultI ? a + '*' : String(a), catTip: a => a === ultI ? `${a} (hasta ${mesLargo(D.inversion.ultimo_mes)})` : String(a), h: alt + 20, aria: 'Inversión minera anual por rubro' }));
    const ev = empleoTotal(D);
    cEmp.setTitle('Empleo minero directo'); cEmp.setSub('trabajadores · mensual · MINEM (ESTAMIN)');
    cEmp.render(() => drawLine(cEmp, { labels: D.empleo.fechas, series: [{ name: 'Todo el Perú', color: '--s1', values: ev }], fmt: v => num(v), h: alt, aria: 'Empleo minero directo mensual' }));
    const cs = canonSeries(D, 'TODOS', 'TODOS'), ultC = cs.anios[cs.anios.length - 1], mC = MES[D.transferencias.ultimo_mes - 1];
    cCan.setTitle('Canon y regalías transferidos'); cCan.setSub('millones de S/ por año · MEF');
    cCan.setLegend(cs.series.filter(x => x.values.some(v => v > 0)).map(x => ({ name: x.name, color: x.color })), 'sq');
    cCan.render(() => drawStack(cCan, { cats: cs.anios, series: cs.series, fmt: v => num(v, 1), catLabel: a => a === ultC ? a + '*' : String(a), catTip: a => a === ultC ? `${a} (hasta ${mC})` : String(a), h: alt + 20, aria: 'Canon y regalías mineras por año' }));
    const ss = sunatSeries(D);
    cSun.setTitle('Recaudación de la minería metálica'); cSun.setSub('millones de S/ por año · SUNAT');
    cSun.setLegend(ss.map(x => ({ name: x.name, color: x.color })), 'sq');
    cSun.render(() => drawStack(cSun, { cats: D.sunat.anios, series: ss, fmt: v => num(v, 0), catLabel: String, h: alt + 20, aria: 'Recaudación anual de la minería metálica' }));
  }
  return { update };
}

// ---------- arranque ----------
const ICONOS = {
  resumen: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  precios: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  produccion: 'M12 3 3 8l9 5 9-5-9-5zM3 13l9 5 9-5',
  inversion: 'M5 20V10M12 20V4M19 20v-7',
  empleo: 'M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 20v-2a3 3 0 0 0-2-2.8M16 4.2a3 3 0 0 1 0 5.6',
  canon: 'M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10l9-6 9 6',
  sunat: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  descargas: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  catalogo: 'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM4 16a4 4 0 0 1 4-4h12',
};
const icono = k => { const v = s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s('path', { d: ICONOS[k] }, v); return v; };

(async function () {
  let D;
  try { D = await (await fetch('datos.json')).json(); }
  catch (e) { document.getElementById('sub').textContent = 'No se pudieron cargar los datos.'; return; }
  document.getElementById('sub').textContent = `Datos al ${D.generado} · MINEM, BCRP, MEF y SUNAT`;
  document.getElementById('fecha').querySelector('span').textContent = `Datos al ${D.generado}`;
  const bTema = document.getElementById('tema'), raiz = document.documentElement;
  const pintaTema = () => { bTema.textContent = raiz.dataset.tema === 'claro' ? 'Tema oscuro' : 'Tema claro'; document.querySelector('meta[name=theme-color]').content = raiz.dataset.tema === 'claro' ? '#e7e6e3' : '#0a0a0b'; };
  bTema.onclick = () => { raiz.dataset.tema = raiz.dataset.tema === 'claro' ? 'oscuro' : 'claro'; try { localStorage.setItem('tema2', raiz.dataset.tema); } catch (e) {} pintaTema(); };
  pintaTema();
  const btnDatos = document.getElementById('btn-datos');
  btnDatos.append(icono('descargas'), 'Descargar datos');
  const enl = document.getElementById('enlaces');
  [['descargas', 'Descargas (CSV)', '../'], ['catalogo', 'Catálogo y cortes', '../descargas/catalogo.csv']].forEach(([k, t, u]) => enl.append(h('a', { href: u }, icono(k), t)));
  const secciones = [
    ['resumen', 'Resumen', tabResumen], ['precios', 'Precios y exportaciones', tabPrecios], ['produccion', 'Producción', tabProduccion],
    ['inversion', 'Inversión', tabInversion], ['empleo', 'Empleo', tabEmpleo],
    ['canon', 'Canon y regalías', tabCanon], ['sunat', 'Recaudación', tabSunat],
  ];
  const tabs = document.getElementById('tabs'), paneles = document.getElementById('paneles'), vivas = {};
  const mostrar = id => {
    hideTip();
    secciones.forEach(([k]) => {
      const sel = k === id;
      document.getElementById('t-' + k).setAttribute('aria-selected', String(sel));
      document.getElementById('p-' + k).hidden = !sel;
    });
    const etq = secciones.find(([k]) => k === id)[1];
    document.getElementById('titulo').textContent = id === 'resumen' ? 'Panorama de la minería' : etq;
    document.getElementById('mig').textContent = etq;
    document.title = `${etq} · Minería del Perú`;
    vivas[id].update();
    history.replaceState(null, '', '#' + id);
    document.getElementById('kpis').hidden = id !== 'resumen';
  };
  const ir = id => { mostrar(id); window.scrollTo({ top: 0 }); };
  kpis(D, document.getElementById('kpis'), ir);
  secciones.forEach(([id, etq, fn]) => {
    tabs.append(h('button', { role: 'tab', id: 't-' + id, 'aria-selected': 'false', 'aria-controls': 'p-' + id, onclick: () => mostrar(id) }, icono(id), etq));
    const panel = h('section', { id: 'p-' + id, role: 'tabpanel', hidden: true });
    paneles.append(panel);
    vivas[id] = fn(panel, D, ir);
  });
  const inicio = location.hash.slice(1);
  mostrar(secciones.some(([k]) => k === inicio) ? inicio : 'resumen');
  document.getElementById('pie').append(
    'Elaboración propia a partir de fuentes públicas; no es una publicación oficial. Fuentes: MINEM, BCRP, MEF, SUNAT. Cada serie con su fecha de corte está en el ', h('a', { href: '../descargas/catalogo.csv', text: 'catálogo' }),
    '. ', h('a', { href: '../', text: 'Volver a las descargas' }), '.');
})();
