{
// Los instrumentos de motor. Minimizados, son la tira de motor del PFD (relojes.js), siempre a la vista e integrada; al tocarla, todo el motor sale
// en una ventana encima de todo, y al cerrarla vuelve a su sitio (v2.87: antes era una ventana flotante que se arrastraba). En vuelo real, lo que dan los sensores del avión (sensores.js); en el simulador, el motor simulado (gps.js). Solo salen los que tienen dato.
// Los colores son los límites de la ficha del avión elegido (aeronaves.js). No avisa de viva voz: las alarmas del motor son las del avión.
// Si dejan de llegar datos, las cifras se borran y se dice desde cuándo: un número parado es peor que ninguno.
const CV = () => window.CV;
const fmt = (v, d = 0) => v.toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'}), esc = s => CV().esc(String(s ?? ''));
const vuelo = () => { const s = CV().vueloEstado?.(); return s ? s.real ? 'real' : s.mot ? 'sim' : null : null; };
let dlg = null, ult = 0, K = '', de = '';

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

// ---------- la ventana: encima de todo, al tocar la tira de motor ----------
function crea() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja motdlg'}); dlg.setAttribute('aria-label', 'Instrumentos de motor');
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Motor</h2><button type="button" class="v2x" title="Cerrar: el motor vuelve a su tira, abajo en el PFD" aria-label="Cerrar los instrumentos de motor">✕</button></div><p class="mwn" role="status" hidden></p><div class="mwl"></div><small class="mwp"></small>`;
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); }); document.body.append(dlg);
}
const abierta = () => !!dlg?.open;
function muestra() {
  const q = vuelo(); if (!q) return CV().toast('El motor se ve en vuelo o en el simulador.', 4000); if (q === 'real' && !datos() && !ult) return CV().toast('Hacen falta los sensores del avión: Menú → Dynon y sensores.', 5000);
  if (!dlg) crea(); K = ''; de = ''; CV().log?.('motor', 'ventana abierta'); pinta(); if (!dlg.open) dlg.showModal();
}
// lo peor que marca: '' (todo bien o sin límites), 'a' (ámbar) o 'r' (rojo)
const peor = F => F.reduce((z, f) => { const c = f.Z ? zona(f.Z, f.v) : ''; return c === 'r' || z === 'r' ? 'r' : c === 'a' || z === 'a' ? 'a' : z; }, '');
// para la tira del PFD: {rpm, lh, comb, ta, pa, tw, z, sin} o null (sin vuelo, o en vuelo real sin sensores)
function tira() {
  const q = vuelo(), m = q ? datos() : null; if (q === 'real') { if (m) ult = Date.now(); else if (!ult) return null; } else if (!m) return null;
  if (!m) return {sin: true, z: 'a'};
  const A = CV().aeronaves.actual, comb = q === 'real' ? CV().sensores.queda(m) : m.comb;
  return {rpm: m.rpm, lh: m.consumo, comb, ta: m.aceT, pa: m.aceP, tw: m.agua, z: peor(filas(m)), real: q === 'real', tope: A.combustible};
}
function pinta() {
  const q = vuelo(); if (!q) { ult = 0; if (abierta()) dlg.close(); return; } if (!abierta()) return;
  const m = datos(), n = dlg.querySelector('.mwn'), l = dlg.querySelector('.mwl'); dlg.classList.toggle('sin', !m);
  if (!m) { const s = Math.round((Date.now() - ult) / 1000), t = `Sin datos desde hace ${s < 90 ? `${s} s` : `${Math.round(s / 60)} min`}`; if (n.textContent !== t) n.textContent = t; n.hidden = false; for (const e of l.querySelectorAll('.mwv')) if (e.textContent !== '–') e.textContent = '–'; for (const e of l.children) e.dataset.z = ''; return; }
  n.hidden = true; if (q === 'real') ult = Date.now(); const F = filas(m), A = CV().aeronaves.actual, k = A.id + F.map(f => f.k + f.n + (f.Z || '')).join();
  if (k !== K) { K = k; l.innerHTML = F.map(f => `<div data-k="${f.k}"${f.Z || f.x ? '' : ' class="mwd"'}><span class="mwt">${esc(f.n)}</span><span class="mwc"><b class="mwv"></b> <small>${esc(f.u)}</small></span>${barra(f)}<small class="mwx" hidden></small></div>`).join(''); }
  F.forEach((f, i) => { const e = l.children[i], v = e.querySelector('.mwv'), b = e.querySelector('.mwb b'), x = e.querySelector('.mwx'), z = f.Z ? zona(f.Z, f.v) : ''; if (v.textContent !== f.t) v.textContent = f.t; if (e.dataset.z !== z) e.dataset.z = z; if (b) b.style.left = `${pc(f.e, f.v).toFixed(1)}%`; const t = f.x || ''; if (x.textContent !== t) { x.textContent = t; x.hidden = !t; } });
  if (de !== m.de + A.id) { de = m.de + A.id; dlg.querySelector('.mwp').textContent = `${m.de} · límites de ${A.corto}`; }
}
setInterval(pinta, 250);
CV().motorwin = {muestra, abre: muestra, tira, zona, filas, get vista() { return abierta(); }, porque: () => { const q = vuelo(); return !q ? 'en vuelo o en el simulador' : q === 'real' && !datos() && !ult ? 'hacen falta los sensores del avión' : null; },
  get nota() { return vuelo() === 'sim' ? 'Vueltas, temperaturas, presiones y combustible del motor simulado' : CV().sensores.motor ? `Con los datos de ${CV().sensores.motor.de}` : 'Con los sensores del avión conectados'; }};
}
