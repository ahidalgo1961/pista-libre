{
// Alternativos: los campos que hay cerca de la ruta (por si hay que improvisar un aterrizaje), cada uno con una manga
// con el viento en el suelo a la hora a la que pasarías por allí, la pista que usarías con ese viento y cuánto viento
// cruzado tendrías. Color: verde (cómoda), ámbar (cerca de tu límite de cruzado o rachas fuertes), rojo (por encima de
// tu límite o viento de cola). El límite de cruzado se pone en Filtros (por defecto, 12 kt).
// En vuelo y en el simulador, «Directo a» (directo.js) lista los campos más cercanos con su rumbo, distancia, pista y viento.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => CV().km(a, b) / 1.852;
const two = n => String(n).padStart(2, '0');
const hh = ms => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const p3 = n => String(Math.round((n + 360) % 360) || 360).padStart(3, '0');
const LIM = 'pistalibre-cruzado', ON = 'pistalibre-alternos', CORR = 15;     // NM a cada lado de la ruta
const limite = () => +localStorage.getItem(LIM) || 12;
const activo = () => localStorage.getItem(ON) !== '0';

// ---------- pistas ----------
// Rumbo VERDADERO de cada cabecera: el de la pista de verdad (data/pistas_geo.json: sus dos extremos) o, si no se sabe dónde está, el de su número (magnético y redondeado a 10°)
// pasado a verdadero, y entonces lleva `aprox`. `mag` es el magnético, el que se enseña; c, el centro de la pista; L, su largo dibujado; f, la fuente del sitio.
const GEO = {}, geoDe = a => GEO[a?.pais === 'FR' ? 'fr' : ''], n360f = v => (v % 360 + 360) % 360;
let MAG = null; import('./motor/src/magnetico.js').then(m => { MAG = m; }).catch(e => CV().log?.('pistas', `sin declinación magnética para los campos que no la traen: ${e.message}`, 1));
const decDe = a => geoDe(a)?.dec?.[a.id] ?? (a?.lat != null && MAG ? MAG.declinacion(a.lat, a.lon, 0, Date.now()) : 0);
function extremos(a, id) {
  const P = geoDe(a)?.pistas?.[a.id]; if (!P) return null; let q = P[id], g = q?.g;
  if (!g) { const v = String(id).split('/').reverse().join('/'); q = P[v]; g = q?.g && [...q.g.slice(2), ...q.g.slice(0, 2)]; } if (!g) return null;
  const y = (g[2] - g[0]) * 111195, x = (g[3] - g[1]) * 111195 * Math.cos((g[0] + g[2]) / 2 * Math.PI / 180);
  return {c: {lat: (g[0] + g[2]) / 2, lon: (g[1] + g[3]) / 2}, L: Math.hypot(x, y), hdg: n360f(Math.atan2(x, y) * 180 / Math.PI), f: q.f};
}
const LETRAS = {N: 360, NE: 45, E: 90, SE: 135, S: 180, SW: 225, SO: 225, W: 270, O: 270, NW: 315, NO: 315};
function cabeceras(a) {
  const out = [];
  if (!a?.rw?.length) return out; const dec = decDe(a);
  for (const r of a.rw) { const X = extremos(a, r.id); for (const [i, e] of String(r.id || '').toUpperCase().split('/').entries()) {
    const m = e.trim().match(/^(\d{1,2})[LCR]?$/), h = m ? (+m[1] % 36 || 36) * 10 : LETRAS[e.trim()];
    if (!h) continue; const v = X ? n360f(X.hdg + (i ? 180 : 0)) : m ? n360f(h + dec) : h;
    out.push({id: e.trim(), hdg: v, mag: n360f(v - dec), len: r.len || (X ? Math.round(X.L) : 0), L: X?.L || r.len || 0, ...(X ? {c: X.c, f: X.f} : {aprox: true})});
  } }
  return out;
}
// viento sobre una cabecera: de cara (+) o de cola (−), y cruzado (+ desde la derecha), también con las rachas
function comp(c, w) {
  const r = rad(w.dir - c.hdg), g = Math.max(w.kt, w.g || 0);
  return {...c, cara: Math.round(w.kt * Math.cos(r)), cruz: Math.round(w.kt * Math.sin(r)), cruzG: Math.round(Math.abs(g * Math.sin(r)))};
}
// la pista que usarías (la de más viento de cara; sin viento, la más larga) y si es cómoda con tu límite de cruzado
function evalua(a, w) {
  const L = limite(), cs = cabeceras(a);
  if (!w) return {nivel: 'nd', cs, txt: 'sin datos de viento'};
  const vrb = w.vrb || w.dir == null, g = Math.max(w.kt, w.g || 0);
  if (!cs.length) return {nivel: 'nd', cs, w, txt: `sin datos de las pistas${g > L ? `; ojo: ${w.g ? 'rachas' : 'viento'} de ${g} kt` : ''}`};
  if (vrb || w.kt < 3) {
    const rw = cs.reduce((b, c) => c.len > b.len ? c : b);
    // variable: en el peor caso, todo cruzado
    const cr = vrb ? g : 0;
    return {nivel: cr > L ? 'no' : cr > L * 0.75 ? 'ojo' : 'ok', rw: {...rw, cara: 0, cruz: 0, cruzG: cr}, cs, w,
      txt: vrb ? `viento variable de ${w.kt} kt${w.g ? ` (rachas ${w.g})` : ''}: puede ser todo cruzado` : 'casi en calma'};
  }
  const all = cs.map(c => comp(c, w));
  const rw = all.reduce((b, c) => c.cara > b.cara || (c.cara === b.cara && c.len > b.len) ? c : b);
  const nivel = rw.cruzG > L || rw.cara < -5 ? 'no' : rw.cruzG > L * 0.75 || (w.g || 0) >= 25 || w.kt >= 20 ? 'ojo' : 'ok';
  return {nivel, rw, all, cs, w, txt: rwTxt(rw, w)};
}
const rwTxt = (rw, w) => `pista ${rw.id}: ${rw.cara >= 0 ? `${rw.cara} kt de cara` : `${-rw.cara} kt de cola`}, ${Math.abs(rw.cruz)} kt de cruzado${rw.cruz ? ` de la ${rw.cruz > 0 ? 'derecha' : 'izquierda'}` : ''}${w.g ? ` (con rachas, ${rw.cruzG} kt)` : ''}`;
const NIVEL = {ok: 'cómoda', ojo: 'cerca de tu límite', no: 'por encima de tu límite', nd: 'sin datos'};

// ---------- viento en un campo a una hora ----------
// METAR (del campo o de uno a menos de 5 NM, de menos de 3 h) si la hora es dentro de menos de una hora;
// si no, el previsto a 10 m (Open-Meteo); en el simulador con viento manual, ese.
let metarC = {t: 0, d: null};
async function metar() {
  if (Date.now() - metarC.t > 300e3) metarC = {t: Date.now(), d: await CV().metar?.data?.().catch(() => null) /* (metar.data no rechaza: si no llegan, sigue con los últimos y meteo.js lo apunta) */};
  return metarC.d;
}
function vientoSync(b, eta, md) {
  const sw = CV().simViento?.(); if (sw) return sw;
  let met = null;
  if (md?.estaciones) {
    const e = (b.icao && md.estaciones.find(s => s.id === b.icao)) || md.estaciones.find(s => s.lat != null && nm(s, b) < 5);
    if (e && e.wspd != null && Date.now() / 1000 - e.t < 3 * 3600)
      met = {dir: typeof e.wdir === 'number' ? e.wdir : null, kt: e.wspd, g: e.wgst, src: `METAR ${e.id} de las ${hh(e.t * 1000)}`, vrb: typeof e.wdir !== 'number'};
  }
  if (met && eta - Date.now() < 3600e3) return met;
  const f = CV().vientos?.punto?.(b.lat, b.lon, eta, null);
  if (f) return {...f, src: `previsto para las ${hh(eta)}`};
  return met;
}
async function viento(b, eta) { return vientoSync(b, eta, await metar()); }

// ---------- dibujo de la manga ----------
// apunta hacia donde sopla el viento y se llena por franjas (cada una, unos 3 kt: llena con 15 kt o más)
const COL = {ok: '#16a34a', ojo: '#f59e0b', no: '#dc2626', nd: '#9ca3af'};
function mangaSvg(w, px = 44, nivel) {
  const calma = !w || w.kt < 3, vrb = w?.vrb, n = calma ? 0 : Math.min(5, Math.ceil(w.kt / 3));
  const rot = calma || vrb ? 90 : (w.dir + 180 - 90 + 360) % 360;
  const fr = Array.from({length: 5}, (_, i) => {
    const x0 = 2 + i * 7, h0 = 7 - i * 0.9, h1 = 7 - (i + 1) * 0.9;
    return `<path d="M${x0} ${-h0}L${x0 + 7} ${-h1}L${x0 + 7} ${h1}L${x0} ${h0}Z" fill="${i < n ? (i % 2 ? '#fff' : '#f97316') : '#e5e7eb'}" stroke="#7c2d12" stroke-width=".8"/>`;
  }).join('');
  const sock = calma || vrb ? `<g transform="rotate(${calma ? 80 : 0})">${fr}</g>` : fr;
  const ring = nivel ? COL[nivel] : '#fdba74';
  return `<svg viewBox="-40 -40 80 80" width="${px}" height="${px}" aria-hidden="true"><circle r="37" fill="#fff7ed" stroke="${ring}" stroke-width="${nivel ? 6 : 1.5}"/>
    <line x1="0" y1="0" x2="0" y2="35" stroke="#374151" stroke-width="3" stroke-linecap="round"/><g transform="rotate(${rot})">${sock}</g><circle r="3" fill="#374151"/></svg>`;
}
const vTxt = w => !w ? 'sin datos de viento' : w.kt < 3 ? `calma (${w.kt} kt)` : `${w.vrb ? 'VRB' : p3(w.dir) + '°'}/${w.kt} kt${w.g ? ` G${w.g}` : ''}`;

// ---------- campos cerca de la ruta ----------
function cercanos() {
  const pts = CV().guia.ruta?.pts || []; if (pts.length < 2) return [];
  const ids = new Set(pts.map(p => p.id)), out = [];
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length, kx = Math.cos(rad(lat0)) * 60;
  const xy = p => [p.lon * kx, p.lat * 60];
  const segs = pts.slice(1).map((b, i) => [xy(pts[i]), xy(b)]);
  const la = pts.map(p => p.lat), lo = pts.map(p => p.lon), m = CORR / 60 + 0.05, ml = m / Math.cos(rad(lat0));
  const [la0, la1, lo0, lo1] = [Math.min(...la) - m, Math.max(...la) + m, Math.min(...lo) - ml, Math.max(...lo) + ml];
  for (const a of CV().all || []) {
    if (a.lat < la0 || a.lat > la1 || a.lon < lo0 || a.lon > lo1 || ids.has(a.id) || CV().catOf(a) === 'heli') continue;
    const [x, y] = xy(a); let best = null;
    segs.forEach(([p, q], i) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy || 1e-9;
      const f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L2)), d = Math.hypot(x - p[0] - f * dx, y - p[1] - f * dy);
      if (!best || d < best.d) best = {d, leg: i, f};
    });
    if (best.d <= CORR) out.push({a, ...best});
  }
  return out.sort((p, q) => p.d - q.d).slice(0, 80);
}

// ---------- capa en el mapa ----------
const pane = CV().map.createPane('alternos'); pane.style.zIndex = 590;
const capa = L.layerGroup().addTo(CV().map), vivos = new Map();
let tmr = null, lista = [];
const pinta = () => { clearTimeout(tmr); tmr = setTimeout(pintaYa, 400); };
async function pintaYa() {
  const map = CV().map;
  if (!activo() || map.getZoom() < 8 || (CV().guia.ruta?.pts || []).length < 2) { capa.clearLayers(); vivos.clear(); lista = []; return; }
  lista = cercanos();
  if (CV().vientos?.varios) CV().vientos.varios(lista.map(x => x.a)).then(nuevos => { if (nuevos) pinta(); });
  const md = await metar(), ahora = CV().ahora?.() ?? Date.now(), nuevo = new Set();
  for (const x of lista) {
    const eta = Math.max(ahora, CV().cuando?.en?.(x.a.lat, x.a.lon) ?? ahora);
    const w = vientoSync(x.a, eta, md), ev = evalua(x.a, w);
    Object.assign(x, {eta, w, ev});
    const html = `<div class="altm n-${ev.nivel}" title="${esc(x.a.icao || x.a.n)}: ${esc(vTxt(w))} · ${esc(ev.txt)}">${mangaSvg(w, 26, ev.nivel)}</div>`;
    nuevo.add(x.a.id);
    const v = vivos.get(x.a.id);
    if (v && v.html === html) { v.x = x; continue; }
    const icon = L.divIcon({className: 'altic', html, iconSize: [26, 26], iconAnchor: [30, 28]});
    if (v) { v.m.setIcon(icon); v.html = html; v.x = x; continue; }
    const o = {html, x, m: L.marker([x.a.lat, x.a.lon], {icon, pane: 'alternos', keyboard: false, riseOnHover: true})};
    o.m.bindPopup(() => popup(o.x), {maxWidth: 300, className: 'altpop'});
    o.m.addTo(capa); vivos.set(x.a.id, o);
  }
  for (const [id, v] of vivos) if (!nuevo.has(id)) { capa.removeLayer(v.m); vivos.delete(id); }
}
function popup(x) {
  const a = x.a, ev = x.ev, w = x.w;
  const rws = ev.all?.length ? `<ul class="altrw">${ev.all.map(c => `<li${c === ev.rw ? ' class="sel"' : ''}>${esc(c.id)}: ${c.cara >= 0 ? `${c.cara} cara` : `${-c.cara} cola`}, ${Math.abs(c.cruz)} cruzado${w?.g ? ` (${c.cruzG} con rachas)` : ''}</li>`).join('')}</ul>` : '';
  return `<div class="altp"><b>${esc(a.icao ? `${a.icao} · ${a.n}` : a.n)}</b>
    <small>${x.d.toFixed(0)} NM de la ruta (tramo ${x.leg + 1})${CV().elevTxt(a) ? ` · ${CV().elevTxt(a)}` : ''}</small>
    <div class="altw">${mangaSvg(w, 40, ev.nivel)}<div><b>${esc(vTxt(w))}</b><small>${w ? esc(w.src) : (CV().vientos?.estado?.() ? 'sin METAR; ' + CV().vientos.estado() : 'sin METAR ni previsión (cargando…)')} · pasas hacia las ${hh(x.eta)}</small></div></div>
    <p class="altv n-${ev.nivel}"><b>${esc(NIVEL[ev.nivel])}</b>${ev.txt ? ` · ${esc(ev.txt)}` : ''}</p>${rws}
    <small>Límite de cruzado: ${limite()} kt (en Filtros). Comprueba siempre la ficha del campo (y si está abierto).</small>
    <p><button type="button" class="btn small" onclick="CV.show(${JSON.stringify(String(a.id)).replace(/"/g, '&quot;')})">Ver la ficha</button></p></div>`;
}
CV().map.on('zoomend', pinta);
setInterval(pinta, 60e3);

// ---------- en vuelo: los más cercanos ----------
// los campos más cercanos (hasta 50 NM) con rumbo, distancia, tiempo, viento y si valen con ese viento
async function cercanosDe(yo, gs) {
  const ahora = CV().ahora?.() ?? Date.now();
  const cerca = (CV().all || []).filter(a => CV().catOf(a) !== 'heli' && Math.abs(a.lat - yo.lat) < 1 && Math.abs(a.lon - yo.lon) < 1.4)
    .map(a => ({a, d: nm(yo, a)})).filter(x => x.d < 50).sort((p, q) => p.d - q.d).slice(0, 8);
  CV().vientos?.varios?.(cerca.map(x => x.a));
  const md = await metar();
  for (const x of cerca) {
    x.brg = (deg(Math.atan2(Math.sin(rad(x.a.lon - yo.lon)) * Math.cos(rad(x.a.lat)),
      Math.cos(rad(yo.lat)) * Math.sin(rad(x.a.lat)) - Math.sin(rad(yo.lat)) * Math.cos(rad(x.a.lat)) * Math.cos(rad(x.a.lon - yo.lon)))) + 360) % 360;
    x.ete = x.d / gs * 60; x.w = vientoSync(x.a, ahora + x.ete * 60e3, md); x.ev = evalua(x.a, x.w);
  }
  return cerca;
}
const abrir = () => CV().directo.abre('alt');       // (la lista va dentro de «Directo a», directo.js)

// ---------- Filtros ----------
(() => {
  const f = document.getElementById('misVuelos')?.closest('fieldset') || document.querySelector('#filters fieldset:last-of-type'); if (!f) return;
  const fs = document.createElement('fieldset');
  fs.innerHTML = `<legend>Viento</legend>
    <label class="altchk"><input type="checkbox" id="vMapa"> Flechas de viento sobre la ruta (a la altitud de cada tramo y a tu hora de paso)</label>
    <label class="altchk"><input type="checkbox" id="altOn"> Mangas de viento en los campos a menos de ${CORR} NM de la ruta</label>
    <label class="altchk">Viento cruzado máximo <input type="number" id="altLim" min="3" max="40" step="1" inputmode="numeric"> kt</label>`;
  f.before(fs);
  const on = fs.querySelector('#altOn'), lim = fs.querySelector('#altLim');
  on.checked = activo(); lim.value = limite();
  const vm = fs.querySelector('#vMapa'); vm.checked = localStorage.getItem('pistalibre-mapa-viento') !== '0';
  vm.onchange = () => { localStorage.setItem('pistalibre-mapa-viento', vm.checked ? '1' : '0'); CV().guia.ruta?.flechas?.(); };
  on.onchange = () => { localStorage.setItem(ON, on.checked ? '1' : '0'); pinta(); };
  lim.onchange = () => { const v = Math.round(+lim.value); if (v >= 3 && v <= 40) { localStorage.setItem(LIM, v); pinta(); CV().guia.ruta?.manga?.(); } else lim.value = limite(); };
})();

CV().pistas = {cabeceras, evalua, comp, extremos, geo: (f, d) => { GEO[f] = d; }};
CV().alternos = {pinta, abrir, cercanosDe, NIVEL, viento, mangaSvg, evalua, vTxt, limite, get lista() { return lista; }};
pinta(); CV().guia.ruta?.manga?.();
}
