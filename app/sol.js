{
// El sol: su altura, el orto y el ocaso, y la luz que hay. Con ello, la hora y el ocaso salen siempre a la vista en vuelo (simulado o real), y la vista
// 3D amanece, atardece y oscurece con la hora a la que vuelas.
const CV = () => window.CV, R = Math.PI / 180, DIA = 864e5;
// posición del sol (unas centésimas de grado de error): altura y azimut, en grados
function pos(lat, lon, ms) {
  const n = ms / DIA - 10957.5, g = (357.529 + 0.98560028 * n) * R, q = 280.459 + 0.98564736 * n, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = (23.439 - 3.6e-7 * n) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), de = Math.asin(Math.sin(e) * Math.sin(l)), H = (280.46062 + 360.98564737 * n + lon) * R - ra, p = lat * R;
  const h = Math.asin(Math.sin(p) * Math.sin(de) + Math.cos(p) * Math.cos(de) * Math.cos(H));
  return {h: h / R, az: (Math.atan2(-Math.sin(H), Math.tan(de) * Math.cos(p) - Math.sin(p) * Math.cos(H)) / R + 360) % 360};
}
// orto, ocaso y fin del crepúsculo civil (sol a 6° bajo el horizonte) del día en ese sitio; null si ese día no sale o no se pone
function dia(lat, lon, ms) {
  const m0 = Math.floor((ms + lon * 240e3) / DIA) * DIA - lon * 240e3, medio = m0 + DIA / 2;       // de medianoche a medianoche solar
  const cruza = (a, b, h) => { const f = t => pos(lat, lon, t).h - h; let x = a, y = b; if (f(x) * f(y) > 0) return null; for (let i = 0; i < 26; i++) { const m = (x + y) / 2; if (f(x) * f(m) <= 0) y = m; else x = m; } return (x + y) / 2; };
  return {alba: cruza(m0, medio, -6), orto: cruza(m0, medio, -0.833), ocaso: cruza(medio, m0 + DIA, -0.833), crep: cruza(medio, m0 + DIA, -6)};
}
// la luz y los colores del cielo según la altura del sol: [altura, luz (0-1), cielo, horizonte, bruma]
const TABLA = [[-14, 0.13, [6, 10, 26], [14, 20, 40], [9, 13, 26]], [-9, 0.17, [12, 20, 44], [34, 38, 66], [20, 24, 42]], [-5, 0.28, [30, 46, 86], [128, 84, 104], [58, 54, 78]], [-1, 0.5, [56, 84, 134], [232, 140, 84], [150, 116, 108]],
  [3, 0.76, [78, 124, 178], [246, 196, 138], [208, 184, 160]], [8, 0.94, [88, 148, 205], [228, 226, 220], [226, 228, 228]], [14, 1, [91, 155, 213], [219, 233, 246], [232, 238, 243]]];
function luz(h) {
  let i = TABLA.findIndex(f => h <= f[0]); if (i < 0) i = TABLA.length - 1; const b = TABLA[i], a = TABLA[Math.max(0, i - 1)], f = b === a ? 1 : Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))), m = (x, y) => x + (y - x) * f, c = k => a[k].map((v, j) => m(v, b[k][j]));
  return {l: m(a[1], b[1]), cielo: c(2), horiz: c(3), bruma: c(4)};
}
// la de ahora donde vuelas (se recalcula cada 5 s, o al cambiar la hora del simulador)
let ult = null, uT = 0, uMs = 0;
function ahora(s) { const ms = CV().ahora?.() ?? Date.now(); if (!ult || Date.now() - uT > 5000 || Math.abs(ms - uMs) > 120e3) { const p = pos(s.lat, s.lon, ms); ult = {...p, ...luz(p.h)}; uT = Date.now(); uMs = ms; } return ult; }

// ---------- la hora y el ocaso, a la vista ----------
// las horas, siempre en hora de España (peninsular), aunque el aparato tenga otra zona puesta; el orto y el ocaso son los del sitio que se mira
const hm = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'}), falta = m => m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}` : `${Math.round(m)} min`;
let D = null, dK = '', avisos = {}, chip = null, sitio = '';
// el campo más cercano al centro del mapa, para decir de dónde es el orto o el ocaso
const cercano = s => { let b = null, m = 1e9; const k = Math.cos(s.lat * R); for (const a of CV().all || []) { const d = (a.lat - s.lat) ** 2 + ((a.lon - s.lon) * k) ** 2; if (d < m) { m = d; b = a; } } return b && Math.sqrt(m) * 60 < 40 ? CV().nombreCorto?.(b, 12) || b.icao || b.n : ''; };
function texto(s, vuela) {
  const ms = vuela ? CV().ahora?.() ?? Date.now() : Date.now(), k = `${Math.floor(ms / 6e5)}|${s.lat.toFixed(1)}|${s.lon.toFixed(1)}`; if (k !== dK) { dK = k; D = dia(s.lat, s.lon, ms); sitio = vuela ? '' : cercano(s); }
  const m = D.ocaso ? (D.ocaso - ms) / 6e4 : null, noche = D.crep && ms > D.crep || D.alba && ms < D.alba, antes = D.orto && ms < D.orto;
  const en = sitio ? ` <small class="solsit">en ${CV().esc ? CV().esc(sitio) : sitio}</small>` : '';
  const que = antes ? ['🌅', `<i>orto</i> ${hm(D.orto)}${en}`, 'a'] : !D.ocaso ? ['☀', '', ''] : m > 0 ? ['🌇', `<i>ocaso</i> ${hm(D.ocaso)}${en}`, m <= 30 ? 'b' : ''] : ['🌙', `<i>ocaso</i> ${hm(D.ocaso)}${en}`, 'c'];
  const t = [D.orto && `Orto ${hm(D.orto)}`, D.ocaso && `ocaso ${hm(D.ocaso)}`, D.crep && `fin del crepúsculo civil ${hm(D.crep)}`].filter(Boolean).join(' · ') + `. ${new Date(ms).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid'})}. Horas de España (${new Date(ms).toISOString().slice(11, 16)} UTC). El orto y el ocaso son ${vuela ? 'de donde vuela el avión' : `del centro del mapa${sitio ? `, junto a ${sitio}` : ''}`}.`;
  return {html: `<b>${hm(ms)}</b> <span class="so${que[2]}">${que[0]} ${que[1]}${m > 0 && m <= 90 && !antes ? ` <small>(${falta(m)})</small>` : noche ? ' <small>(noche)</small>' : ''}</span>`, t, m, ms};
}
setInterval(() => {
  // en vuelo, donde va el avión y a su hora; sin volar, la hora de verdad y el ocaso del centro del mapa
  const v = CV().enFondo ? null : CV().vueloEstado?.(), vuela = !!(v && v.lat != null), c = vuela ? null : CV().map?.getCenter(); if (!vuela && !c) return;
  if (!chip) { chip = Object.assign(document.createElement('div'), {className: 'solhora solchip'}); CV().map.getContainer().append(chip); }
  const s = vuela ? v : {lat: c.lat, lon: ((c.lng + 540) % 360) - 180}, L = document.querySelectorAll('.solhora'); if (!vuela) avisos = {};
  const x = texto(s, vuela), H = CV().simHora, sim = vuela && H?.ms != null && !CV().simwin?.real;   // (en el simulador, la hora dice si es la real o una ficticia, y se toca para cambiarla: horasim.js)
  const marca = sim ? ` <em class="${H.ficticia ? 'hfic' : 'hrea'}">${H.ficticia ? 'ficticia' : 'real'}</em>` : '', html = x.html.replace('</b>', `</b>${marca}`);
  for (const e of L) { e.hidden = false; const h = e === chip ? `${html} <span class="ver">v${CV().verTxt || ''}</span>` : html; if (e._h !== h) { e.innerHTML = e._h = h; e.title = sim ? `Toca para cambiar la hora del simulador. ${x.t}` : x.t; } e.classList.toggle('hstoca', sim); if (sim) e.setAttribute('role', 'button'); else e.removeAttribute('role'); }
  // un aviso media hora antes y otro al ponerse
  if (!vuela) return; const d = new Date(x.ms).toDateString(); if (x.m != null && !s.suelo && !CV().simPausado?.()) { if (x.m <= 30 && x.m > 24 && avisos.a !== d) { avisos.a = d; CV().trafico?.hablar?.('Queda media hora para el ocaso.', 'copiloto'); } if (x.m <= 0 && x.m > -6 && avisos.b !== d) { avisos.b = d; CV().trafico?.hablar?.('Ocaso.', 'copiloto'); } }
}, 1000);

// ---------- la vista 3D: el suelo, el relieve y lo que se dibuja encima, con la luz que hay ----------
let mapa = null, kL = '';
function cuadro(m, s) {
  const a = ahora(s), l = Math.round(a.l * 50) / 50; if (m !== mapa) { mapa = m; kL = ''; } if (String(l) === kL) return; kL = String(l);
  const p = (id, k, v) => { try { if (m.getLayer(id)) m.setPaintProperty(id, k, v); } catch { /* sin esa capa */ } }, c = (x, y) => `rgb(${x.map((v, i) => Math.round(v * l + y[i] * (1 - l) * 0.5)).join()})`;
  for (const id of ['osm', 'pnoa']) p(id, 'raster-brightness-max', l); p('osm', 'raster-saturation', -0.15 - 0.45 * (1 - l)); p('pnoa', 'raster-saturation', 0.1 - 0.6 * (1 - l));
  p('fondo', 'background-color', c([223, 231, 208], [10, 14, 26])); p('sombra', 'hillshade-highlight-color', c([255, 255, 255], [10, 14, 26]));
  // la pista y sus balizas, igual (las balizas no son luces: de noche apenas se ven)
  const pi = ['match', ['get', 'c'], ...(CV().pista3d?.COLORES || ['#4b5563']).flatMap(k => [k, c([1, 3, 5].map(i => parseInt(k.slice(i, i + 2), 16)), [10, 14, 26])]), c([75, 85, 99], [10, 14, 26])]; p('pistas', 'fill-color', pi); p('pista', 'fill-extrusion-color', pi);
  // buitres, manga y aviones: su lienzo se oscurece (los aviones, menos: llevan el letrero); las puertas y los avisos no, que son de la pantalla
  const caja = m.getContainer().closest('.svbox') || m.getContainer(); caja.style.setProperty('--luz', Math.max(0.25, l).toFixed(2)); caja.style.setProperty('--luzt', Math.max(0.65, l).toFixed(2)); caja.classList.toggle('anochece', l < 0.97);
}
CV().sol = {pos, dia, luz, ahora, cuadro, texto, get l() { return ult?.l ?? 1; }};
}
