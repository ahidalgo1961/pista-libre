{
// La ventana pequeña con los instrumentos de motor. En vuelo real, lo que dan los sensores del avión (sensores.js); en el simulador, el motor simulado (gps.js). Solo salen los que tienen dato.
// Los colores son los límites de la ficha del avión elegido (aeronaves.js). No avisa de viva voz: las alarmas del motor son las del avión.
// Si dejan de llegar datos, las cifras se borran y se dice desde cuándo: un número parado es peor que ninguno.
const CV = () => window.CV, KEY = 'pistalibre-motorwin', KMIN = 'pistalibre-motorwin-min';
const st = (() => { try { return {real: true, sim: false, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch { return {real: true, sim: false}; } })();      // en vuelo real sale sola cuando hay datos; en el simulador, si la pides
const fmt = (v, d = 0) => v.toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'}), esc = s => CV().esc(String(s ?? ''));
const vuelo = () => { const s = CV().vueloEstado?.(); return s ? s.real ? 'real' : s.mot ? 'sim' : null : null; };
let win = null, ult = 0, K = '', de = '';

// ---------- lo que marca ----------
function datos() {
  const q = vuelo(); if (q === 'sim') { const m = CV().vueloEstado().mot, hay = !!CV().aeronaves.actual.rpm.aceiteT; return {de: 'Simulador', rpm: m.rpm, aceT: hay ? m.ta : null, aceP: hay ? m.pa : null, agua: m.tw, consumo: m.lh, comb: m.comb, otros: []}; }
  return q === 'real' ? CV().sensores.motor : null;
}
const mayor = (m, q) => { let k = null; for (let i = 1; i <= 6; i++) if (m[q + i] != null && (k == null || m[q + i] > m[q + k])) k = i; return k == null ? null : [m[q + k], k]; };
// la zona en la que cae un valor. Z: [[hasta, clase], …], de menos a más; la última, hasta el final. Clases: '' (sin color), 'v' verde, 'a' ámbar, 'r' rojo
const zona = (Z, v) => (Z.find(([h]) => v < h) || Z.at(-1))[1];
// cada fila: {k, n: nombre, v, t: cifra, u: unidad, e: [desde, hasta] de la barra, Z, x: detalle}
function filas(m) {
  const A = CV().aeronaves.actual, R = A.rpm, L = [], anda = m.rpm == null || m.rpm > 500, F = (k, n, v, d, u, e, Z, x) => { if (v != null) L.push({k, n, v, t: fmt(v, d), u, e, Z, x}); };
  if (m.rpm != null) L.push({k: 'rpm', n: 'Vueltas', v: m.rpm, t: fmt(Math.round(m.rpm / 10) * 10), u: 'rpm', e: [0, R.max * 1.1], Z: [[R.ralenti - 100, ''], [R.continuo + 20, 'v'], [R.max + 1, 'a'], [1 / 0, 'r']]});
    { const T = R.aceiteT; F('aceT', 'Aceite, temp.', m.aceT, 0, '°C', T && [20, T[3] + 15], T && [[T[0], 'a'], [T[1], ''], [T[2] + 1, 'v'], [T[3] + 0.5, 'a'], [1 / 0, 'r']]); }
  // (con el motor parado no hay presión, y no es un fallo; la mínima normal es para más de 3500 vueltas)
  { const P = R.aceiteP; F('aceP', 'Aceite, pres.', m.aceP, 1, 'bar', P && [0, P[3] + 1], P && [[P[0], anda ? 'r' : ''], [P[1], m.rpm > 3500 ? 'a' : ''], [P[2] + 0.05, 'v'], [P[3] + 0.05, 'a'], [1 / 0, 'r']]); }
  F('agua', 'Agua', m.agua, 0, '°C', [20, R.agua + 15], R.aguaMin ? [[R.aguaMin, 'a'], [R.agua + 0.5, 'v'], [1 / 0, 'r']] : [[R.agua - 8, ''], [R.agua + 0.5, 'a'], [1 / 0, 'r']]);
  { const c = mayor(m, 'cht'); if (c) F('cht', 'Culata', c[0], 0, '°C', R.cht && [20, R.cht + 15], R.cht && [[R.cht - 10, ''], [R.cht + 0.5, 'a'], [1 / 0, 'r']], `la ${c[1]}, la más caliente`); }
  { const c = mayor(m, 'egt'); if (c) F('egt', 'Escape', c[0], 0, '°C', null, null, `el ${c[1]}, el más caliente`); }
  { const P = R.combP; F('combP', 'Gasolina, pres.', m.combP, 2, 'bar', P && [0, P[1] * 1.5], P && [[P[0], anda ? 'r' : ''], [P[1] + 0.005, 'v'], [1 / 0, 'r']]); }
  { const l = CV().sensores.queda(m), h = CV().sensores.autonomia(m); F('comb', 'Combustible', l, 0, 'L', [0, A.combustible], [[5, 'r'], [12, 'a'], [1 / 0, '']], [m.combI != null || m.combD != null ? `izq. ${m.combI == null ? '–' : fmt(m.combI)} · der. ${m.combD == null ? '–' : fmt(m.combD)}` : '', m.consumo == null ? '' : `${fmt(m.consumo, 1)} L/h`, h == null ? '' : `para ${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')} h`].filter(Boolean).join(' · ')); }
  // lo que no tiene límites en la ficha, en pequeño y de dos en dos
  if (!L.some(f => f.k === 'comb')) F('consumo', 'Consumo', m.consumo, 1, 'L/h'); F('map', 'Admisión', m.map, 1, 'inHg'); F('potencia', 'Potencia', m.potencia, 0, '%'); F('volt', 'Tensión', m.volt, 1, 'V'); F('amp', 'Corriente', m.amp, 1, 'A');
  (m.otros || []).slice(0, 8).forEach((x, i) => L.push({k: `o${i}`,  n: x.n, v: x.v, t: fmt(x.v, Math.abs(x.v) < 10 ? 2 : 1), u: x.u})); return L;
}
const pc = (e, v) => Math.max(0, Math.min(100, (v - e[0]) / (e[1] - e[0]) * 100));
const barra = f => { if (!f.e || !f.Z) return ''; let a = 0, s = ''; for (const [h, c] of f.Z) { const b = pc(f.e, h); if (c && b > a) s += `<i class="z${c}" style="left:${a.toFixed(1)}%;width:${(b - a).toFixed(1)}%"></i>`; a = b; } return `<span class="mwb">${s}<b></b></span>`; };

// ---------- la ventana ----------
function crea() {
  win = document.createElement('div'); win.className = 'tpanel motwin'; win.hidden = true;
  win.innerHTML = `<div class="thead"><b class="ttl">Motor</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar: quedan las vueltas y lo que esté fuera de su sitio">▾</button><button type="button" class="tcerrar" title="Cerrar (vuelve en Más → Instrumentos de motor)" aria-label="Cerrar los instrumentos de motor">✕</button></div><div class="tbody nodrag"><p class="mwn" role="status" hidden></p><div class="mwl"></div><small class="mwp"></small></div>`;
  document.body.append(win); CV().movible(win, '.thead');
  const mn = win.querySelector('.tmin'), pon = m => { win.classList.toggle('min', m); const t = m ? 'Mostrar todos' : 'Minimizar: quedan las vueltas y lo que esté fuera de su sitio'; mn.textContent = m ? '▴' : '▾'; mn.title = t; mn.setAttribute('aria-label', t); mn.setAttribute('aria-expanded', String(!m)); };
  pon(localStorage.getItem(KMIN) === '1'); mn.onclick = () => { const m = !win.classList.contains('min'); pon(m); localStorage.setItem(KMIN, m ? '1' : '0'); pinta(); };
  win.querySelector('.tcerrar').onclick = () => { win.classList.remove('oculto'); pon2(false); };
}
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st));
function pon2(v) { const q = vuelo() || (document.body.dataset.modo === 'sim' ? 'sim' : 'real'); st[q] = v ?? !st[q]; guarda(); CV().log?.('motor', `ventana ${q}: ${st[q] ? 'sí' : 'no'}`); if (st[q]) win?.classList.remove('oculto'); pinta(); if (st[q] && q === 'real' && !datos()) CV().toast('Saldrá cuando lleguen datos de los sensores del avión.', 4500); }
function sitio() {      // sin moverla, no llega a los valores de abajo (se desplaza por dentro); movida, sin salirse de la pantalla
  if (!win.dataset.mov) { const a = document.querySelector(document.body.dataset.modo === 'sim' ? '.simwin .v2vals' : '.v2vuelo section')?.getBoundingClientRect(), y = win.getBoundingClientRect().top; win.style.maxHeight = a?.height && a.top - y > 160 ? `${Math.round(a.top - y - 8)}px` : ''; return; } win.style.maxHeight = ''; const r = win.getBoundingClientRect(), dx = Math.max(0, -r.left) - Math.max(0, r.right - innerWidth), dy = Math.max(0, -r.top) - Math.max(0, r.bottom - innerHeight);
  if (Math.abs(dx) + Math.abs(dy) > 1) { const [x, y] = win.dataset.mov.split(',').map(Number); win.style.translate = `${x + dx}px ${y + dy}px`; win.dataset.mov = `${x + dx},${y + dy}`; }
}
function pinta() {
  const q = vuelo(), m = q && st[q] ? datos() : null, modo = document.body.dataset.modo, ve = !!q && st[q] && (modo === 'sim' || modo === 'vuelo') && (!!m || q === 'real' && ult > 0);
  if (!ve) { if (win && !win.hidden) win.hidden = true; if (!q) { ult = 0; K = ''; } return; }
  if (!win) crea(); if (win.hidden) { win.hidden = false; requestAnimationFrame(sitio); }
  const n = win.querySelector('.mwn'), l = win.querySelector('.mwl'); win.classList.toggle('sin', !m);
  if (!m) { const s = Math.round((Date.now() - ult) / 1000), t = `Sin datos desde hace ${s < 90 ? `${s} s` : `${Math.round(s / 60)} min`}`; if (n.textContent !== t) n.textContent = t; n.hidden = false; for (const e of l.querySelectorAll('.mwv')) if (e.textContent !== '–') e.textContent = '–'; for (const e of l.children) e.dataset.z = ''; return; }
  n.hidden = true; ult = Date.now(); const F = filas(m), A = CV().aeronaves.actual, k = A.id + F.map(f => f.k + f.n + (f.Z || '')).join();
  if (k !== K) { K = k; l.innerHTML = F.map(f => `<div data-k="${f.k}"${f.Z || f.x ? '' : ' class="mwd"'}><span class="mwt">${esc(f.n)}</span><span class="mwc"><b class="mwv"></b> <small>${esc(f.u)}</small></span>${barra(f)}<small class="mwx" hidden></small></div>`).join(''); requestAnimationFrame(sitio); }
  F.forEach((f, i) => { const e = l.children[i], v = e.querySelector('.mwv'), b = e.querySelector('.mwb b'), x = e.querySelector('.mwx'), z = f.Z ? zona(f.Z, f.v) : ''; if (v.textContent !== f.t) v.textContent = f.t; if (e.dataset.z !== z) e.dataset.z = z; if (b) b.style.left = `${pc(f.e, f.v).toFixed(1)}%`; const t = f.x || ''; if (x.textContent !== t) { x.textContent = t; x.hidden = !t; } });
  if (de !== m.de + A.id) { de = m.de + A.id; win.querySelector('.mwp').textContent = `${m.de} · límites de ${A.corto}`; }
}
setInterval(pinta, 250); addEventListener('resize', () => setTimeout(() => { if (win && !win.hidden) sitio(); }, 80));
CV().motorwin = {pon: v => pon2(v), muestra() { pon2(true); }, zona, filas, get quiere() { const q = vuelo() || 'real'; return st[q]; }, porque: () => { const q = vuelo(); return !q ? 'en vuelo o en el simulador' : q === 'real' && !datos() ? 'hacen falta los sensores del avión' : null; },
  get nota() { return vuelo() === 'sim' ? 'Vueltas, temperaturas, presiones y combustible del motor simulado' : CV().sensores.motor ? `Con los datos de ${CV().sensores.motor.de}` : 'Sale sola cuando llegan los sensores del avión'; }};
}
