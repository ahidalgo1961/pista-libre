// ---------- Tráfico en vivo: otras aeronaves en vuelo ----------
// Fuentes abiertas y gratuitas (uso personal, no comercial):
//  - ADS-B: adsb.fi (opendata.adsb.fi, 1 petición/s) y, si falla, adsb.lol (ODbL). No admiten peticiones desde una web
//    (CORS), así que solo se consultan desde la app de Android, que las pide como un navegador normal (CapacitorHttp).
//    En la web se intenta OpenSky (anónimo, 400 créditos al día), que puede o no responder.
//  - OGN (Open Glider Network, live.glidernet.org): planeadores, ULM, parapentes, ala delta, remolcadores… con FLARM u OGN.
//    Respeta la privacidad de cada equipo (los que no quieren ser identificados salen sin matrícula).
//  - SafeSky Network: con nuestra clave, por nuestro servidor, en la web y en la app. Todo lo suyo, en safesky.js.
// Se actualiza cada 10 s mientras el botón «Tráfico» está activo y la app a la vista. No es un sistema anticolisión.
{
const CV = () => window.CV;
const map = CV().map, esc = CV().esc;
// El puente (servidor/trafico.js, en Cloudflare) pediría adsb.lol por la web. Montado el 26/12/2026 (window.PL_PUENTE, en conexion.js), pero
// adsb.lol le contesta 429 a todo lo que sale de Cloudflare (medido), así que el tráfico no lo usa: vacío = la web sigue solo con OpenSky
const PUENTE = '';
const NATIVE_HTTP = (() => { const C = window.Capacitor; return C?.isNativePlatform?.() ? (C.registerPlugin?.('CapacitorHttp') || C.Plugins?.CapacitorHttp) : null; })();

const CATS = {
  lin: {label: 'Comerciales', color: '#1d4ed8'},
  ga: {label: 'Aviación general', color: '#0f766e'},
  lig: {label: 'Planeadores, ULM y parapentes', color: '#c026d3'},
  heli: {label: 'Helicópteros', color: '#b45309'},
  mil: {label: 'Militares', color: '#4b5563'},
  otr: {label: 'Globos, drones y otros', color: '#7c3aed'},
};
const SRCS = {adsb: 'ADS-B (adsb.fi, adsb.lol, OpenSky)', ogn: 'OGN: FLARM, FANET, ADS-L, PilotAware (ULM, planeadores, parapentes)',
  sky: 'SkyLines (seguimiento en vivo de planeadores)', safesky: 'SafeSky Network (ULM, parapentes, aviación general)'};
// prioridad cuando una misma aeronave llega por varias fuentes
const PRIO = {'adsb.fi': 4, 'adsb.lol': 4, OpenSky: 4, SafeSky: 3, OGN: 2, SkyLines: 1};
const ALTS = [[0, 'cualquier altura'], [3000, '3.000 ft'], [5000, '5.000 ft'], [10000, 'FL100'], [19500, 'FL195']];
const st = Object.assign({on: false, cats: Object.keys(CATS), srcs: Object.keys(SRCS), alt: 0, tierra: false, avisos: true, sonido: true, voz: true, yo: ''},
  (() => { try { return JSON.parse(localStorage.getItem('pistalibre-trafico') || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })());
if (!st.v2) { st.srcs = [...new Set([...st.srcs, 'sky'])]; st.v2 = 1; }       // fuentes nuevas, activadas
if (!st.v3) { st.voz = true; st.v3 = 1; }                                                // aviso por voz, activado
if (!st.v4) { st.srcs = st.srcs.filter(x => x !== 'safesky'); localStorage.removeItem('pistalibre-safesky'); st.v4 = 1; }      // SafeSky ya no lleva clave de cada uno (la de antes se borra): se activa al aceptar sus condiciones
const save = () => localStorage.setItem('pistalibre-trafico', JSON.stringify(st));
const SS = () => CV().safesky, haySS = () => st.srcs.includes('safesky') && SS().visible() && SS().acepto();

// ---------- descarga ----------
// Una fuente que dice «demasiadas peticiones» (429) se deja en paz lo que pida, o un minuto; una que no contesta, medio minuto. Antes se le volvía a pedir
// a cada vuelta (cada 1-3 s en vuelo, siguiendo al avión) y cada espera colgada paraba todo el tráfico 10 s (#60)
const pausa = {}, host = u => { try { return new URL(u).host; } catch { return u; } };
function frena(url, st, ra) { const h = host(url), s = st === 429 ? Math.min(300, +ra || 60) : 30; if ((pausa[h] || 0) > Date.now()) return; pausa[h] = Date.now() + s * 1000; CV().log?.('tráfico', `${h}: ${st === 429 ? 'pide que no se le pregunte tanto' : 'no contesta'}; se le deja ${s} s`, 1); }
async function getJson(url, xml, extra = {}) {
  if ((pausa[host(url)] || 0) > Date.now()) throw new Error('en pausa');
  try { return await bajaJson(url, xml, extra); }
  catch (e) { const m = /HTTP (\d+)/.exec(e?.message || ''), st = m ? +m[1] : 0; if (st === 429 || !st && /time.?out|tiempo/i.test(`${e?.message} ${e?.code} ${e?.name}`)) frena(url, st, e?.ra); throw e; }
}
async function bajaJson(url, xml, extra = {}) {
  if (NATIVE_HTTP) {
    const t0 = performance.now(), r = await NATIVE_HTTP.request({url, method: 'GET', headers: {Accept: xml ? 'text/xml' : 'application/json', ...extra}, responseType: xml ? 'text' : 'json', connectTimeout: 10000, readTimeout: 10000}).catch(e => { CV().registro.red(url, performance.now() - t0, null, e?.message || 'falló'); throw e; }); CV().registro.red(url, performance.now() - t0, r.status);
    if (r.status !== 200) throw Object.assign(new Error('HTTP ' + r.status), {ra: r.headers?.['Retry-After'] || r.headers?.['retry-after']});
    return typeof r.data === 'string' && !xml ? JSON.parse(r.data) : r.data;
  }
  const r = await fetch(url, {cache: 'no-store', headers: extra, signal: AbortSignal.timeout(12000)});      // (sin tope, una fuente colgada dejaba parado todo el tráfico)
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {ra: r.headers.get('retry-after')});
  return xml ? r.text() : r.json();
}
const nmBetween = (a, b) => map.distance(a, b) / 1852;
// ADS-B en formato ADS-B Exchange v2 (adsb.fi, adsb.lol)
const fromV2 = (list, src) => (list || []).filter(a => a.lat != null && a.lon != null && (a.seen_pos ?? a.seen ?? 0) < 60).map(a => ({
  id: String(a.hex).toLowerCase(), lat: a.lat, lon: a.lon, cs: (a.flight || '').trim(), reg: a.r || '', tipo: a.t || '', desc: a.desc || '',
  ft: a.alt_baro === 'ground' ? 0 : (a.alt_baro ?? a.alt_geom ?? null), tierra: a.alt_baro === 'ground', fg: a.alt_geom ?? null,
  kt: a.gs ?? null, trk: a.track ?? a.true_heading ?? null, vs: a.baro_rate ?? a.geom_rate ?? null, sq: a.squawk || '',
  cat: catAdsb(a), emerg: a.emergency && a.emergency !== 'none' || ['7500', '7600', '7700'].includes(a.squawk), src, t: Date.now() - 1000 * (a.seen_pos ?? a.seen ?? 0)}));
function catAdsb(a) {
  if (a.dbFlags & 1) return 'mil';
  const c = a.category || '';
  if (c === 'A7') return 'heli';
  if (['A3', 'A4', 'A5', 'A6'].includes(c)) return 'lin';
  if (['A1', 'A2'].includes(c)) return 'ga';
  if (['B1', 'B3', 'B4'].includes(c)) return 'lig';
  if (/^[BC]/.test(c)) return 'otr';
  return /^[A-Z]{3}\d/.test((a.flight || '').trim()) ? 'lin' : 'ga';
}
// OpenSky (vectores de estado): [icao24, callsign, país, t_pos, t_last, lon, lat, alt_baro m, en tierra, vel m/s, rumbo, v/s m/s, …, alt_geo, squawk, spi, origen, categoría]
const OS_CAT = {2: 'ga', 3: 'ga', 4: 'lin', 5: 'lin', 6: 'lin', 7: 'lin', 8: 'heli', 9: 'lig', 10: 'otr', 11: 'lig', 12: 'lig', 14: 'otr'};
const fromOpenSky = d => (d?.states || []).filter(s => s[5] != null && s[6] != null).map(s => ({
  id: String(s[0]).toLowerCase(), lat: s[6], lon: s[5], cs: (s[1] || '').trim(), reg: '', tipo: '', desc: '',
  ft: s[8] ? 0 : s[7] != null ? Math.round(s[7] / 0.3048) : null, tierra: !!s[8], kt: s[9] != null ? s[9] * 1.94384 : null, trk: s[10], vs: s[11] != null ? s[11] * 196.85 : null,
  sq: s[14] || '', cat: OS_CAT[s[17]] || (/^[A-Z]{3}\d/.test((s[1] || '').trim()) ? 'lin' : 'ga'), emerg: ['7500', '7600', '7700'].includes(s[14]), src: 'OpenSky', t: (s[3] || Date.now() / 1000) * 1000}));
// OGN: <m a="lat,lon,cn,matrícula,alt m,hora,seg. desde la posición,rumbo,km/h,vario m/s,tipo,receptor,id,hash"/>
const OGN_CAT = {1: 'lig', 2: 'ga', 3: 'heli', 4: 'lig', 5: 'ga', 6: 'lig', 7: 'lig', 8: 'ga', 9: 'lin', 11: 'otr', 12: 'otr', 13: 'otr'};
const OGN_TIPO = {1: 'Planeador', 2: 'Remolcador', 3: 'Helicóptero', 4: 'Paracaidista', 5: 'Avión de paracaidismo', 6: 'Ala delta', 7: 'Parapente',
  8: 'Avión a motor', 9: 'Reactor', 11: 'Globo', 12: 'Dirigible', 13: 'Dron'};
function fromOgn(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<m a="([^"]*)"/g)) {
    const f = m[1].split(',');
    if (f.length < 13 || +f[6] > 120 || OGN_TIPO[+f[10]] === undefined && +f[10] !== 0) continue;
    if (+f[10] === 14 || +f[10] === 15) continue;       // vehículos de tierra y obstáculos fijos
    const anon = f[3].startsWith('_') || f[2].startsWith('_');
    out.push({id: String(f[12] || f[13]).toLowerCase(), lat: +f[0], lon: +f[1], cs: anon ? '' : f[2], reg: anon ? '' : f[3],
      tipo: OGN_TIPO[+f[10]] || '', desc: '', ft: Math.round(+f[4] / 0.3048), tierra: false, kt: +f[8] / 1.852, trk: +f[7], vs: +f[9] * 196.85,
      sq: '', cat: OGN_CAT[+f[10]] || (+f[8] >= 400 ? 'lin' : 'ga'), emerg: false, src: 'OGN', icao: /^[0-9a-f]{6}$/i.test(f[12]), t: Date.now() - 1000 * +f[6]});
  }
  return out;
}

// SkyLines (código abierto): todos los vuelos en vivo del mundo, sin rumbo ni velocidad
const fromSky = d => (d?.tracks || []).filter(t => Date.now() - Date.parse(t.time) < 180000).map(t => ({
  id: 'sky' + t.pilot?.id, lat: t.location[1], lon: t.location[0], cs: t.pilot?.name || '', reg: '', tipo: 'Planeador (SkyLines)', desc: '',
  ft: Math.round(t.altitude / 0.3048), fg: Math.round(t.altitude / 0.3048), tierra: false, kt: null, trk: null, vs: null, sq: '', cat: 'lig', emerg: false,
  src: 'SkyLines', t: Date.parse(t.time)}));
async function loadSky() {
  const b = map.getBounds().pad(0.2), yo = CV().gpsPos;
  if (yo) b.extend([[yo.lat - 0.4, yo.lon - 0.5], [yo.lat + 0.4, yo.lon + 0.5]]);
  return fromSky(await getJson('https://skylines.aero/api/live')).filter(a => b.contains([a.lat, a.lon]));
}

let fuentes = {}, aviso = '';
async function loadAdsb(c, nm) {
  const lat = c.lat.toFixed(3), lon = c.lng.toFixed(3), d = Math.max(5, Math.round(nm));
  if (NATIVE_HTTP) {
    try { return fromV2((await getJson(`https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${d}`)).aircraft, 'adsb.fi'); } catch (e) { /* siguiente */ }
    try { return fromV2((await getJson(`https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${d}`)).ac, 'adsb.lol'); } catch (e) { /* siguiente */ }
  }
  if (PUENTE && !NATIVE_HTTP) try { return fromV2((await getJson(`${PUENTE}/v1/trafico?lat=${lat}&lon=${lon}&dist=${d}`)).ac, 'adsb.lol'); } catch (e) { console.warn('Puente de tráfico:', e.message); /* siguiente */ }
  const b = map.getBounds();
  return fromOpenSky(await getJson(`https://opensky-network.org/api/states/all?lamin=${b.getSouth().toFixed(2)}&lomin=${b.getWest().toFixed(2)}&lamax=${b.getNorth().toFixed(2)}&lomax=${b.getEast().toFixed(2)}&extended=1`));
}
async function loadOgn() {
  const b = map.getBounds().pad(0.1);
  const yo = CV().gpsPos;
  if (yo) b.extend([[yo.lat - 0.3, yo.lon - 0.4], [yo.lat + 0.3, yo.lon + 0.4]]);
  return fromOgn(await getJson(`https://live.glidernet.org/lxml.php?a=0&b=${b.getNorth().toFixed(3)}&c=${b.getSouth().toFixed(3)}&d=${b.getEast().toFixed(3)}&e=${b.getWest().toFixed(3)}`, true));
}

// ---------- mapa ----------
map.createPane('trafico').style.zIndex = 640;
const layer = L.layerGroup();
const marks = {};       // id -> {m, a}
let datos = [], timer = null, busy = false;
// aviones inventados del simulador (trafsim.js): mientras los hay, sustituyen a los reales, aunque el tráfico en vivo esté apagado
let simL = null;
const activo = () => st.on || !!simL;
const PLANE = 'M12 2c.8 0 1.3.8 1.3 1.8V9l8.2 4.6v2.1l-8.2-2.4v4.6l2.4 1.8v1.7L12 20.4l-3.7 1v-1.7l2.4-1.8v-4.6l-8.2 2.4v-2.1L10.7 9V3.8C10.7 2.8 11.2 2 12 2Z';
const HELI = 'M11 4h2v3h7v2h-7v1.2a4 4 0 0 1 1 7.6V21h-4v-3.2a4 4 0 0 1 1-7.6V9H4V7h7Z';
const DRON = 'M5 2a3 3 0 0 1 2.8 4.1L10 8.3h4l2.2-2.2A3 3 0 1 1 17.9 7.8L15.7 10v4l2.2 2.2a3 3 0 1 1-1.7 1.7L14 15.7h-4l-2.2 2.2a3 3 0 1 1-1.7-1.7L8.3 14v-4L6.1 7.8A3 3 0 1 1 5 2Z';
const GLOBO = 'M12 2a7.5 7.5 0 0 1 7.5 7.5c0 3.6-2.6 5.9-4.6 8.3H9.1c-2-2.4-4.6-4.7-4.6-8.3A7.5 7.5 0 0 1 12 2ZM9.6 19h4.800v3H9.6Z';
const PUNTO = 'M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Z';      // no se sabe hacia dónde va: no se le inventa un rumbo
const GLIDER = 'M11.2 3h1.6l.4 7.2 9.8.8v1.6l-9.8.6-.3 6.4 2.6.8V22h-7v-1.6l2.6-.8-.3-6.4-9.8-.6V11l9.8-.8Z';
const fmtAlt = a => a.tierra ? 'en tierra' : a.ft == null ? '—' : a.ft >= 18000 ? `FL${String(Math.round(a.ft / 100)).padStart(3, '0')}` : `${(Math.round(a.ft / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'})} ft`;
const nombre = a => a.cs || a.reg || (a.src === 'SafeSky' ? a.tipo : a.id.toUpperCase());      // (el código de SafeSky es suyo, no un indicativo)
// De lejos el tráfico se amontona y no dice nada: en la vista general (app.js) solo se ve el que importa, y a zoom 7, uno por hueco. Los demás siguen
// en la lista, en los avisos y en el perfil: solo se dejan de dibujar (.sobra, style.css). La planta de la cabina hace lo mismo con su propio zoom (planta(), #110)
const HUECO = 44, CERCA_NM = 10;
let sobran = new Set();
const importa = a => a.mio || a.emerg || a.sim || a.junto || alertas.has(a.id) || (CV().gpsPos && Math.hypot(...enu(a, CV().gpsPos)) < CERCA_NM);
const cribaTrafico = vis => { sobran = criba(vis, map.getZoom()); };
function criba(vis, z) {
  const fuera = new Set(); if (z > 7) return fuera;
  const puestos = [], orden = [...vis].sort((u, v) => !!importa(v) - !!importa(u) || (u.cat === 'lin') - (v.cat === 'lin') || (u.id < v.id ? -1 : 1));
  for (const a of orden) {
    const p = map.project([a.lat, a.lon], z);
    if (!importa(a) && (z <= 6 || puestos.some(q => Math.hypot(q.x - p.x, q.y - p.y) < HUECO))) fuera.add(a.id); else puestos.push(p);
  }
  return fuera;
}
const conLetra = z => z >= (innerWidth < 860 ? 10 : 9);      // desde este zoom, todos con su etiqueta
/**
 * Para la planta de la cabina, a su zoom z (#110): qué hacer con cada avión dibujado. marca → {sobra, fija, letra, orden}. fija: lleva etiqueta siempre (emergencia, aviso o el tuyo);
 * letra: la lleva si cabe; orden: a quién se le pone antes, del que tienes más cerca, en distancia y en altura, al que menos. Uno a más de 10.000 ft de ti no la lleva: no es tráfico para ti.
 */
function planta(z) {
  const M = new Map(), L_ = Object.values(marks).filter(o => o.a), fuera = criba(L_.map(o => o.a), z), yo = CV().gpsPos;
  for (const {m, a} of L_) {
    const d = yo ? Math.hypot(...enu(a, yo)) : 0, dh = yo?.alt != null && a.ft != null && !a.tierra ? Math.abs(a.ft - yo.alt) : 0, fija = !!(a.emerg || a.mio || alertas.get(a.id)?.nivel);
    M.set(m, {sobra: fuera.has(a.id) && !fija, fija, letra: dh < 10000 && (conLetra(z) || d < CERCA_NM && dh < 3000), orden: fija ? -1 : d + dh / 500});
  }
  return M;
}
function icon(a) {
  const c = a.mio ? '#111827' : a.emerg ? '#dc2626' : CATS[a.cat].color, path = a.cat === 'heli' ? HELI : /^(Dron|UAV)/.test(a.tipo) ? DRON : /^(Globo|Dirigible)/.test(a.tipo) ? GLOBO : a.trk == null && !a.mio ? PUNTO : a.cat === 'lig' ? (!a.sim && !/ULM|3 ejes/i.test(a.tipo + a.desc) ? GLIDER : /giro/i.test(a.tipo) ? HELI : null) : a.cat === 'ga' || a.mio ? null : PLANE;   // (null: un avión ligero, iconos.js)
  const nivel = alertas.get(a.id)?.nivel;
  const vs = a.vs == null || Math.abs(a.vs) < 300 ? '' : a.vs > 0 ? '↑' : '↓';
  const lbl = a.mio ? '<span>Mi avión</span>' : `<span${nivel || conLetra(map.getZoom()) ? '' : ' class="nl"'}>${esc(nombre(a))}<br>${fmtAlt(a)}${vs}</span>`;      // (.nl: en este mapa, a este zoom, no se enseña; la planta decide con el suyo)
  return L.divIcon({className: 'trf' + (a.emerg ? ' emerg' : '') + (a.mio ? ' mio' : '') + (nivel ? ' al-' + nivel : '') + (SS().viejo(a) ? ' vieja' : '') + (a.tierra ? ' entierra' : '') + (sobran.has(a.id) && !nivel ? ' sobra' : ''), iconSize: [26, 26], iconAnchor: [13, 13],
    html: (path ? `<svg viewBox="0 0 24 24" width="26" height="26" style="transform:rotate(${a.trk || 0}deg)"><path d="${path}" fill="${c}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>` : CV().iconos.ligero(CV().iconos.de(a.tipo), c, 34, a.trk || 0)) + lbl});
}
function popup(a) {
  const age = Math.max(0, Math.round((Date.now() - a.t) / 1000));
  return `<div class="trfpop"${a.src === 'SafeSky' ? ' data-directo' : ''}><b>${esc(nombre(a))}</b>${a.reg && a.reg !== a.cs ? ` · ${esc(a.reg)}` : ''}<br>
    ${esc([a.desc || a.tipo, CATS[a.cat].label].filter(Boolean).join(' · '))}<br>
    Altitud: <b>${fmtAlt(a)}</b>${a.vs != null && Math.abs(a.vs) >= 100 ? ` · ${a.vs > 0 ? 'sube' : 'baja'} ${Math.abs(Math.round(a.vs / 50) * 50)} ft/min` : ''}<br>
    Velocidad: ${a.kt != null ? CV().uv.txt(a.kt) : 'desconocida'} · ${a.trk != null ? `rumbo ${String(Math.round(a.trk) % 360).padStart(3, '0')}°` : 'rumbo desconocido'}
    ${a.sq ? `<br>Transpondedor: ${esc(a.sq)}${a.emerg ? ' <b class="trfem">EMERGENCIA</b>' : ''}` : ''}
    <br><small>${a.src === 'SafeSky' ? `Información de tráfico: SafeSky Network${a.tec ? ` (${esc(a.tec)})` : ''}` : `Fuente: ${esc(a.src)}`} · ${a.tierra || !a.kt || a.trk == null ? `posición de hace ${age} s` : `última posición, hace ${age} s; desde entonces, calculada`}${a.src !== 'SafeSky' || a.icao ? ` · ICAO/ID ${esc(a.id.toUpperCase())}` : ''}</small></div>`;
}
const visible = a => a.sim ? true : a.mio ? !CV().gpsPos : a.yoAuto ? false : st.cats.includes(a.cat) && (st.tierra || !a.tierra) && (!st.alt || a.tierra || a.ft == null || a.ft <= st.alt);
// los aviones se seleccionan con pulsación larga (gestor de toques de app.js), no con un toque rápido
CV().tocables?.push(() => Object.values(marks).filter(o => layer && CV().map.hasLayer(layer) && layer.hasLayer(o.m) && (!sobran.has(o.a.id) || alertas.has(o.a.id))).map(o => ({ll: o.m.getLatLng(), extra: -2, act: () => o.m.openPopup()})));
function draw() {
  const vis = datos.filter(visible), seen = new Set(); cribaTrafico(vis);
  for (const a of vis) {
    seen.add(a.id);
    let o = marks[a.id];
    if (!o) {
      o = marks[a.id] = {m: L.marker([a.lat, a.lon], {pane: 'trafico', keyboard: false, interactive: false, icon: icon(a)}).bindPopup('', {maxWidth: 260}).addTo(layer)};
      o.m.on('popupopen', () => o.m.setPopupContent(popup(o.a)));
    } else { o.m.setLatLng([a.lat, a.lon]); o.m.setIcon(icon(a)); }
    o.a = a; o.base = {lat: a.lat, lon: a.lon, t: Date.now()};
    if (o.m.isPopupOpen()) o.m.setPopupContent(popup(a));
  }
  for (const [id, o] of Object.entries(marks)) if (!seen.has(id)) { layer.removeLayer(o.m); delete marks[id]; }
  bar();
}

// ---------- mi avión y avisos de tráfico cercano ----------
// «Mi avión» (Filtros): matrícula, indicativo o código ICAO de 6 cifras. Así tu propio transpondedor o FLARM no sale como tráfico
// (con el GPS encendido) o se ve destacado en negro (sin GPS). Además, con GPS, la aeronave que va pegada a ti con tu mismo
// rumbo y velocidad se toma por la tuya.
const norm = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const esMio = a => { const Y = [norm(st.yo), norm(CV().aeronaves?.matricula?.())].filter(Boolean); return Y.length > 0 && !a.sim && [a.id, a.reg, a.cs].some(v => Y.includes(norm(v))); };
const R = Math.PI / 180;
const enu = (p, o) => [(p.lon - o.lon) * 60 * Math.cos(o.lat * R), (p.lat - o.lat) * 60];          // NM al este y al norte
const vel = (kt, trk) => kt && trk != null ? [kt / 3600 * Math.sin(trk * R), kt / 3600 * Math.cos(trk * R)] : [0, 0];   // NM/s
const posAhora = a => { const o = marks[a.id]; const ll = o?.m.getLatLng(); return ll ? {lat: ll.lat, lon: ll.lng} : a; };
let alertas = new Map();       // id -> {nivel: 'roja'|'ambar', d, dv, reloj, tcpa, dcpa, a}
let ultimoPitido = {}, silencio = 0, anillos = null;
// En qué momento estás, para saber qué es tráfico para ti: 'pista' (en tierra), 'final' (a punto de tomar), 'circuito' (cerca del campo y
// bajo) o 'ruta'
function momento(yo) {
  const s = CV().simEstado?.(), v = s || CV().vueloEstado?.(), f = CV().faseCampo?.(yo, yo.alt); if (s?.suelo || (f && f.agl < 40 && yo.gs < 40)) return 'pista';
  if (s?.fase === 'final' || (f && f.agl < 500 && (v?.vs ?? 0) < -100)) return 'final'; return f ? 'circuito' : 'ruta';
}
// el que está en la pista en la que vas a tomar (en el simulador, que sabe cuál es)
function enMiPista(a, p) {
  const P = CV().pistaCerca?.(); if (!P || !(a.tierra || (a.ft ?? 9e4) < P.elev + 40)) return false;
  const A = enu(P.a, P.b), q = enu(p, P.b), L = Math.hypot(A[0], A[1]) || 1, al = (q[0] * A[0] + q[1] * A[1]) / L, lat = Math.abs(q[0] * A[1] - q[1] * A[0]) / L; return al > -0.03 && al < L + 0.03 && lat < 0.02;
}
function evaluar() {
  const yo = CV().gpsPos && Date.now() - CV().gpsPos.t < 30000 ? CV().gpsPos : null, antes = alertas;   // sin posición reciente, sin avisos
  alertas = new Map();
  if (yo && activo() && st.avisos) {
    const vo = vel(yo.gs, yo.trk), mom = momento(yo), miVs = (CV().simEstado?.() || CV().vueloEstado?.())?.vs || 0;
    for (const a of datos) {
      if (a.mio) continue;
      if (mom === 'final' && enMiPista(a, posAhora(a))) { const q = enu(posAhora(a), yo), d = Math.hypot(...q); if (d < 1.2) alertas.set(a.id, {nivel: 'roja', d, dv: null, reloj: 12, tcpa: 0, dcpa: 0, a, acerca: true, pista: true}); continue; }
      if (a.tierra) continue;
      const p = posAhora(a), r = enu(p, yo), d = Math.hypot(r[0], r[1]);
      if (d > 6) continue;
      const alt = a.msl ?? a.fg ?? a.ft;                                     // altitud geométrica si la hay (comparable con la del GPS)
      const mia = a.msl != null ? yo.alt : a.fg != null ? yo.elip ?? yo.alt : yo.pa ?? yo.alt, dv = mia != null && alt != null ? alt - mia : null;      // (cada una con la suya: la geométrica, sobre el elipsoide; la barométrica, con 1013; la de SafeSky, sobre el mar)
      const vt = vel(a.kt, a.trk), w = [vt[0] - vo[0], vt[1] - vo[1]], w2 = w[0] ** 2 + w[1] ** 2;
      const tcpa = w2 > 1e-9 ? Math.max(0, Math.min(120, -(r[0] * w[0] + r[1] * w[1]) / w2)) : 0;
      const dcpa = Math.hypot(r[0] + w[0] * tcpa, r[1] + w[1] * tcpa);
      // ¿es mi propio transpondedor? pegado a mí, a mi altura, con mi rumbo y velocidad
      a.yoAuto = d < 0.25 && (dv == null || Math.abs(dv) < 500) && yo.gs > 30 && a.kt && Math.abs(a.kt - yo.gs) < 25
        && Math.abs(((a.trk - yo.trk) + 540) % 360 - 180) < 25;
      if (a.yoAuto) continue;
      const vert = dv == null ? 0 : Math.abs(dv);
      // el que se aleja (o va a tu paso) deja de ser tráfico para ti, salvo que lo tengas pegado; y cuanto más cerca de tomar, menos cuentan los
      // demás: en la final y en la pista, solo el que de verdad te vas a encontrar en segundos
      const cierre = d > 0.01 ? -(r[0] * w[0] + r[1] * w[1]) / d * 3600 : 99, viene = cierre > 5, luego = dv == null ? 0 : Math.abs(dv + ((a.vs || 0) - miVs) * tcpa / 60);
      const choque = (viene && tcpa < 25 && dcpa < 0.12 && luego < 250) || (d < 0.12 && vert < 200);
      const nivel = mom === 'pista' ? (yo.gs > 25 && choque ? 'roja' : null) : mom === 'final' ? (choque ? 'roja' : null)
        : mom === 'circuito' ? (vert < 400 && ((d < 0.3) || (viene && dcpa < 0.25 && tcpa < 40)) ? 'roja' : vert < 600 && viene && (d < 1.2 || (dcpa < 0.5 && tcpa < 60)) ? 'ambar' : null)
        : vert < 600 && (d < 0.4 || (viene && (d < 1 || (dcpa < 0.5 && tcpa < 60)))) ? 'roja'
        : vert < 1000 && viene && (d < 3 || (dcpa < 1 && tcpa < 120)) ? 'ambar' : null;
      if (!nivel) continue;
      const rel = ((Math.atan2(r[0], r[1]) / R - (yo.trk ?? 0)) + 720) % 360;
      alertas.set(a.id, {nivel, d, dv, reloj: Math.round(rel / 30) % 12 || 12, tcpa, dcpa, a, acerca: viene});
    }
  }
  // pitido: al aparecer o empeorar un aviso; los rojos se repiten cada 20 s
  const ahora = Date.now(); let decir = null;
  for (const [id, al] of alertas) {
    const prev = antes.get(id)?.nivel, nuevo = !prev || (prev === 'ambar' && al.nivel === 'roja');
    if ((nuevo || (al.nivel === 'roja' && ahora - (ultimoPitido[id] || 0) > 20000))) {
      ultimoPitido[id] = ahora; pitido(al.nivel);
      if (!decir || (al.nivel === 'roja' && decir.nivel !== 'roja') || (al.nivel === decir.nivel && al.d < decir.d)) decir = al;
    }
  }
  if (decir) hablar(frase(decir), decir.nivel === 'roja' ? 750 : 250, false, false, decir.nivel === 'roja' ? 'alerta' : 'aviso');    // solo el más urgente, tras el pitido
  for (const id of new Set([...antes.keys(), ...alertas.keys()])) if (antes.get(id)?.nivel !== alertas.get(id)?.nivel && marks[id]) marks[id].m.setIcon(icon(marks[id].a));
  panelAlertas();
  // anillos de 1 y 3 NM alrededor de mi avión
  if (yo && activo() && st.avisos) {
    anillos = anillos || L.layerGroup([1, 3].map(n => L.circle([yo.lat, yo.lon], {radius: n * 1852, pane: 'trafico', interactive: false, color: n === 1 ? '#dc2626' : '#f59e0b', weight: 1.5, dashArray: '4 6', fill: false})).concat([1, 3].map(n => Object.assign(L.marker([yo.lat, yo.lon], {pane: 'trafico', interactive: false, keyboard: false, icon: L.divIcon({className: 'anirot a' + n, iconSize: [0, 0], html: `<span>${n} NM</span>`})}), {_nm: n})))).addTo(map);
    anillos.eachLayer(c => c.setLatLng([yo.lat - (c._nm || 0) / 60, yo.lon]));   // (el letrero, en el borde de abajo)
  } else { anillos?.remove(); anillos = null; }
}
let ctxAudio = null;
function pitido(nivel) {
  if (!st.sonido || Date.now() < silencio) return;
  try {
    ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
    const n = nivel === 'roja' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const o = ctxAudio.createOscillator(), g = ctxAudio.createGain(), t = ctxAudio.currentTime + i * 0.22;
      o.frequency.value = nivel === 'roja' ? 1250 : 880; o.type = 'square';
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(ctxAudio.destination); o.start(t); o.stop(t + 0.18);
    }
  } catch (e) { /* sin sonido */ }
  navigator.vibrate?.(nivel === 'roja' ? [200, 100, 200, 100, 200] : [200]);
}
// ---------- aviso por voz ----------
// En la APK, el motor de voz de Android (complemento nativo «Voz»); en la web, la voz del navegador.
const vozNativa = () => vozNativa.p = vozNativa.p || CV().nativo('Voz');
CV().vozNativa = vozNativa;
const num = x => x.toFixed(1).replace(/\.0$/, '').replace('.', ' coma ');
function frase(x) {
  if (x.pista) return 'Pista ocupada. Pista ocupada.';
  const hora = x.reloj === 1 ? 'a la una' : `a las ${x.reloj}`;
  const dist = x.d < 0.15 ? 'encima' : `${num(x.d)} ${num(x.d) === '1' ? 'milla' : 'millas'}`;
  const alt = x.dv == null ? 'altura desconocida' : Math.abs(x.dv) < 150 ? 'a tu altura'
    : `${Math.round(Math.abs(x.dv) / 50) * 50} pies ${x.dv > 0 ? 'por encima' : 'por debajo'}`;
  const tend = x.a.vs != null && Math.abs(x.a.vs) >= 300 ? (x.a.vs > 0 ? ', subiendo' : ', bajando') : '';
  return `${x.nivel === 'roja' ? 'Tráfico, tráfico' : 'Tráfico'}, ${hora}, ${dist}, ${alt}${tend}${x.acerca ? ', se acerca' : ''}.`;
}
function hablar(texto, retraso = 0, prueba = false, siempre = false, tipo = 'copiloto', sinSub = false) {   // (la cola, las voces y el volver a lo cortado: voz.js)
  if ((!st.voz && !siempre) || (!prueba && Date.now() < silencio)) return;
  const op = {tipo, sinSub: !!sinSub}; if (retraso) setTimeout(() => CV().voz?.di(texto, op), retraso); else CV().voz?.di(texto, op);
}
let alertEl = null, alertH = '';
// tocarlo es «visto»: se quita. Vuelve a salir si hay otro avión, si el aviso pasa de ámbar a rojo o, mientras siga en rojo, a los 20 segundos
const vistos = new Map(), visto = x => { const v = vistos.get(x.a.id); return !!v && (v.nivel === x.nivel ? x.nivel !== 'roja' || Date.now() - v.t < 20e3 : v.nivel === 'roja'); };
function panelAlertas() {
  for (const id of vistos.keys()) if (!alertas.has(id)) vistos.delete(id);
  if (window.Carteles.ocupada) return;      // (lo tienes debajo del dedo)
  const ver = [...alertas.values()].filter(x => !visto(x)); if (!ver.length) { window.Carteles.quita(alertEl); alertEl = null; alertH = ''; return; }
  alertEl = alertEl || Object.assign(document.createElement('div'), {className: 'trfalert'});
  const l = ver.sort((x, y) => (x.nivel === 'roja' ? 0 : 1) - (y.nivel === 'roja' ? 0 : 1) || x.d - y.d);
  alertEl.classList.toggle('roja', l[0].nivel === 'roja'); alertEl.classList.toggle('ambar', l[0].nivel !== 'roja');
  const fila = x => {
    if (x.pista) return `<div class="tal"><b>⚠ PISTA OCUPADA</b><br><small>${esc(nombre(x.a))}${x.a.desc ? ` · ${esc(x.a.desc)}` : ''}</small></div>`;
    const v = x.dv == null ? 'altura desconocida' : Math.abs(x.dv) < 150 ? 'a tu altura' : `${Math.round(Math.abs(x.dv) / 50) * 50} ft ${x.dv > 0 ? 'por encima' : 'por debajo'}`;
    const tend = x.a.vs != null && Math.abs(x.a.vs) >= 300 ? (x.a.vs > 0 ? ' ↑' : ' ↓') : '';
    const cpa = x.acerca && x.tcpa > 5 ? ` · se acerca: ${x.dcpa.toFixed(1).replace('.', ',')} NM en ${Math.round(x.tcpa)} s` : x.acerca ? ' · se acerca' : ' · se aleja';
    return `<div class="tal"><b>⚠ Tráfico a las ${x.reloj}</b> · ${x.d.toFixed(1).replace('.', ',')} NM · ${v}${tend}${cpa}<br><small>${esc(nombre(x.a))}${x.a.tipo || x.a.desc ? ` · ${esc(x.a.desc || x.a.tipo)}` : ''} · ${esc(CATS[x.a.cat].label)}</small></div>`;
  };
  const h = l.slice(0, 3).map(fila).join('') + (l.length > 3 ? `<small>y ${l.length - 3} más</small>` : '')
    + `<button type="button" class="tsil">${Date.now() < silencio ? 'Silenciado' : 'Silenciar 5 min'}</button>`;
  if (!alertEl.isConnected) window.Carteles.pieza(alertEl, {leido: () => { for (const x of alertas.values()) vistos.set(x.a.id, {nivel: x.nivel, t: Date.now()}); alertEl = null; alertH = ''; }});
  if (h === alertH) return; alertH = h; alertEl.innerHTML = h;
  alertEl.querySelector('.tsil').title = 'Sin voz ni pitidos de tráfico durante 5 minutos'; alertEl.querySelector('.tsil').onclick = e => { e.stopPropagation(); silencio = Date.now() + 300000; CV().voz?.calla('alerta', 'aviso'); panelAlertas(); };
}
CV().onGps = () => {
  const yo = CV().gpsPos;
  if (st.on) { clearInterval(timer); timer = setInterval(refresh, yo ? 5000 : 10000); }       // con GPS, cada 5 s
  if (!yo) for (const a of datos) a.yoAuto = false;
  evaluar();
  if (st.on && !!yo !== !!statusEl?.classList.contains('congps')) { draw(); }
};
setInterval(() => { if (activo() && CV().gpsPos) evaluar(); }, 1000);
// lo de SafeSky caduca solo, llegue o no la descarga siguiente: apagado a los 30 s y fuera a los 45 s de su última posición
setInterval(() => {
  if (!st.on || simL) return; const n = datos.length; datos = datos.filter(a => !SS().caducado(a)); if (datos.length !== n) { evaluar(); draw(); }
  for (const o of Object.values(marks)) if (o.a.src === 'SafeSky') { const v = SS().viejo(o.a); if (v !== o.v) { o.v = v; o.m.setIcon(icon(o.a)); } }
}, 1000);
// entre una descarga y otra, cada aeronave avanza según su velocidad y rumbo (como mucho 15 s)
setInterval(() => {
  if (!st.on || simL || document.hidden) return;
  for (const o of Object.values(marks)) {
    const a = o.a; if (a.tierra || !a.kt || a.trk == null) continue;
    const dt = Math.min(15, (Date.now() - o.base.t) / 1000), d = a.kt * dt / 3600 / 60, r = a.trk * Math.PI / 180;
    o.m.setLatLng([o.base.lat + d * Math.cos(r), o.base.lon + d * Math.sin(r) / Math.cos(o.base.lat * Math.PI / 180)]);
  }
}, 1000);

let ult = null;      // la última petición: cuándo, y el centro, el radio y la escala del mapa entonces (ver «cerca», más abajo)
let otra = false;      // han pedido otra mientras se descargaba (se ha movido el mapa, se ha puesto una fuente): se hace al acabar
async function refresh() {
  if (!st.on || simL || document.hidden) return; if (busy) { otra = true; return; }
  busy = true;
  const b = map.getBounds(), yo = CV().gpsPos;
  let c = b.getCenter(), nm = nmBetween(c, b.getNorthEast());
  ult = {t: Date.now(), c, nm, z: map.getZoom()};
  if (yo) { const p = L.latLng(yo.lat, yo.lon); nm = Math.max(25, nm + nmBetween(c, p)); c = p; }   // con GPS: centrado en mi avión, al menos 25 NM
  const tareas = [];
  if (st.srcs.includes('adsb')) tareas.push(loadAdsb(c, Math.min(250, nm)).then(l => (fuentes.adsb = l.length ? l[0].src : 'sin aeronaves', l), e => (fuentes.adsb = null, [])));
  if (st.srcs.includes('ogn')) tareas.push(map.getZoom() >= 6 || yo ? loadOgn().then(l => (fuentes.ogn = 'OGN', l), () => (fuentes.ogn = null, [])) : Promise.resolve((fuentes.ogn = 'lejos', [])));
  if (st.srcs.includes('sky')) tareas.push(NATIVE_HTTP ? loadSky().then(l => (fuentes.sky = 'SkyLines', l), () => (fuentes.sky = null, [])) : Promise.resolve((fuentes.sky = 'web', [])));
  if (haySS()) tareas.push(SS().carga(b.pad(0.1), yo, st.alt).then(l => (fuentes.safesky = 'SafeSky', l), () => (fuentes.safesky = null, SS().vivos())));      // (si falla, lo que aún no ha caducado; lo dice su rótulo)
  const listas = await Promise.all(tareas);
  if (simL || !st.on) { busy = otra = false; return; }                    // ha arrancado el tráfico inventado mientras se descargaba
  // una misma aeronave por ADS-B y por OGN: se queda la de ADS-B (más completa), salvo si es más antigua
  const porId = new Map();
  for (const a of listas.flat()) { const p = porId.get(a.id); if (!p || PRIO[a.src] > PRIO[p.src] || (PRIO[a.src] === PRIO[p.src] && a.t > p.t)) porId.set(a.id, a); }
  // OGN también reenvía ADS-B sin identificar: si coincide en posición y altura con una de ADS-B, es la misma
  // sin código ICAO, una misma aeronave por dos fuentes: si coincide en posición y altura con otra de más prioridad, sobra
  const todas = [...porId.values()];
  datos = todas.filter(a => a.icao || PRIO[a.src] >= 4 || !todas.some(b => PRIO[b.src] > PRIO[a.src] && Math.abs(b.lat - a.lat) < 0.015 && Math.abs(b.lon - a.lon) < 0.02
    && (b.ft == null || a.ft == null || Math.abs(b.ft - a.ft) < 1200)));
  for (const a of datos) a.mio = esMio(a);
  datos.push(...deJuntos());
  aviso = nm > 250 && st.srcs.includes('adsb') ? 'Acerca el mapa: el ADS-B llega solo a 250 NM del centro.' : '';
  busy = false;
  evaluar();
  draw();
  CV().perfil?.refreshTraf?.();       // si el perfil vertical está abierto, se redibuja con el tráfico nuevo
  if (otra) { otra = false; setTimeout(refresh, 300); }
}

// barra de estado: cuántas, de dónde y qué falla
let statusEl = null;
function bar() {
  if (!st.on || simL) { statusEl?.remove(); statusEl = null; return; }
  if (!statusEl) {
    statusEl = Object.assign(document.createElement('div'), {className: 'trfbar'});
    // el ✕ lo oculta sin apagar el tráfico; vuelve al encender otra vez la capa. (No se rehace con cada dato: se perdería el toque)
    statusEl.innerHTML = '<span></span><button type="button" class="tcerrar" title="Quitar este aviso (el tráfico sigue encendido)" aria-label="Quitar este aviso">✕</button>';
  }
  statusEl.onclick = e => { if (e.target.closest('.ssact')) SS().abre(conSS); };
  if (!statusEl.isConnected) CV().dock(statusEl, 3);
  statusEl.classList.toggle('congps', !!CV().gpsPos);
  const n = Object.keys(marks).length, F = fuentes, hay = k => st.srcs.includes(k), lista = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0];
  const cargando = hay('adsb') && F.adsb === undefined || hay('ogn') && F.ogn === undefined;
  const van = [hay('adsb') && F.adsb && (F.adsb === 'sin aeronaves' ? 'ADS-B' : F.adsb), hay('ogn') && F.ogn && F.ogn !== 'lejos' && 'OGN', hay('sky') && F.sky && F.sky !== 'web' && 'SkyLines', haySS() && F.safesky && 'SafeSky'].filter(Boolean);
  const mal = [hay('adsb') && F.adsb === null && NATIVE_HTTP && 'ADS-B', hay('ogn') && F.ogn === null && 'OGN', hay('sky') && F.sky === null && 'SkyLines'].filter(Boolean);
  const soloApp = [hay('adsb') && F.adsb === null && !NATIVE_HTTP && 'ADS-B'].filter(Boolean);
  const lineas = [sobran.size > 0 ? (map.getZoom() <= 6 ? 'Desde tan lejos solo se dibuja el tráfico que te afecta: acerca el mapa para ver el resto.' : 'Se dibujan solo algunas: acerca el mapa para verlas todas.') : F.ogn === 'lejos' && hay('ogn') || /^Acerca/.test(aviso) ? 'Acerca el mapa para ver todos.' : aviso, mal.length && `No responde: ${lista(mal)}.`, haySS() && SS().linea(),
    soloApp.length && `${lista(soloApp)}: solo en la app de Android.`, st.avisos && !CV().gpsPos && 'Para avisarte del tráfico cercano hace falta el GPS.', van.length && `Fuentes: ${lista(van)}.`].filter(Boolean);
  const h = `<b>${cargando ? 'Buscando tráfico…' : `${n} aeronave${n === 1 ? '' : 's'}`}</b>${st.avisos && CV().gpsPos ? ' · avisos activos' : ''}<br>${lineas.map(l => `<span class="tl">${esc(l)}</span>`).join(' ')}${SS().visible() && !SS().acepto() && !CV().gpsPos ? ' <button type="button" class="ssact" title="Ver también el tráfico de SafeSky Network: antes hay que aceptar sus condiciones">Añadir SafeSky</button>' : ''}<small>Orientativo, con retraso: no sustituye la vigilancia ni un sistema anticolisión.</small>`;
  const e = statusEl.firstChild; if (e._h !== h) e.innerHTML = e._h = h;
}

// al aceptar las condiciones de SafeSky: su fuente queda puesta
function conSS() { if (!st.srcs.includes('safesky')) st.srcs.push('safesky'); save(); chips(); refresh(); bar(); }
// #80: el interruptor de la lengüeta enseña u oculta los aviones en el mapa mientras se usa la app (no se guarda). Los avisos de tráfico cercano siguen igual
let vis = true; const ponCapa = () => { if (vis) layer.addTo(map); };
const enMapa = v => { vis = !!v; if (!vis) layer.remove(); else if (st.on || datos.length) { ponCapa(); draw(); } CV().log?.('trafico', `aviones ${vis ? 'a la vista' : 'ocultos'} en el mapa desde su lengüeta (los avisos siguen)`); };
function setOn(on) {
  if (on) vis = true;
  if (on) SS().mira();
  st.on = on; save();
  btn?.setAttribute('aria-pressed', on);
  document.getElementById('trfOn')?.setAttribute('aria-pressed', on);
  clearInterval(timer); timer = null;
  if (on) { ponCapa(); fuentes = {}; refresh(); timer = setInterval(refresh, CV().gpsPos ? 5000 : 10000); }
  else if (!simL) { layer.remove(); layer.clearLayers(); for (const k in marks) delete marks[k]; datos = []; evaluar(); CV().perfil?.refreshTraf?.(); }
  bar(); SS().pinta();
}
let mt = null;
// con el GPS, el mapa que sigue al avión se mueve cada segundo: eso no pide otra vez (ya se pide cada 5 s, centrado en el avión). Sí, si el mapa se ha ido lejos
// o ha cambiado de escala. Antes se pedía a cada fuente con cada movimiento, una vez por segundo (#63, una tableta en vuelo real con 429 de adsb.fi)
const cerca = () => CV().gpsPos && ult && Date.now() - ult.t < 4500 && Math.abs(map.getZoom() - ult.z) < 1 && nmBetween(map.getCenter(), ult.c) < ult.nm / 3;
map.on('moveend', () => { if (!st.on) return; clearTimeout(mt); mt = setTimeout(() => { if (!cerca()) refresh(); }, 600); });
map.on('zoomend', () => { if (st.on) draw(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.on) refresh(); });

let btn = null;
const Btn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  btn = L.DomUtil.create('button', 'mapbtn trfbtn');
  btn.type = 'button'; btn.textContent = 'Tráfico'; btn.setAttribute('aria-pressed', st.on);
  btn.title = 'Ver otras aeronaves en vuelo (ADS-B, OGN/FLARM y SafeSky)';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = () => setOn(!st.on);
  return btn;
}});
new Btn().addTo(map);

// ---------- filtros ----------
function chips() {
  const el = document.getElementById('trf'); if (!el) return;
  el.innerHTML = `<div class="chips">${Object.entries(CATS).map(([k, c]) =>
    `<button class="chip" data-traf="cat" data-k="${k}" aria-pressed="${st.cats.includes(k)}"><span class="sq" style="background:${c.color}"></span>${c.label}</button>`).join('')}
    <button class="chip" data-traf="tierra" aria-pressed="${st.tierra}">En tierra</button></div>
    <div class="chips"><button class="chip" data-traf="avisos" aria-pressed="${st.avisos}">⚠ Avisos de tráfico cercano (con GPS)</button>
    <button class="chip" data-traf="sonido" aria-pressed="${st.sonido}">🔊 Pitido y vibración</button>
    <button class="chip" data-traf="voz" aria-pressed="${st.voz}">🗣 Aviso por voz</button></div>
    <label class="trfyo">Mi avión (matrícula, indicativo o código ICAO) <input id="trfYo" maxlength="10" autocapitalize="characters" placeholder="EC-ABC" value="${esc(st.yo)}"></label>
    <div class="chips">${Object.entries(SRCS).filter(([k]) => k !== 'safesky' || SS().visible()).map(([k, l]) => `<button class="chip" data-traf="src" data-k="${k}" aria-pressed="${k === 'safesky' ? haySS() : st.srcs.includes(k)}">${l}</button>`).join('')}</div>
    ${SS().visible() ? `<p class="ssfil">${haySS() ? 'Conectado a SafeSky Network.' : 'SafeSky Network: sin activar.'} <button type="button" class="ssver" title="Qué es, sus condiciones, su política de privacidad y sus límites">Condiciones y límites</button></p>` : ''}
    <div class="esprow"><button type="button" id="trfOn" class="btn ghost small rvfrbtn" aria-pressed="${st.on}">Mostrar el tráfico en el mapa</button>
      <label>Solo por debajo de <select id="trfAlt">${ALTS.map(([v, l]) => `<option value="${v}"${v === st.alt ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>`;
}
document.getElementById('trf')?.addEventListener('click', e => {
  if (e.target.closest('#trfOn')) return setOn(!st.on);
  if (e.target.closest('.ssver')) return SS().abre(conSS);
  const b = e.target.closest('[data-traf]'); if (!b) return;
  if (b.dataset.k === 'safesky' && !SS().acepto()) return SS().abre(conSS);
  const t = b.dataset.traf, k = b.dataset.k;
  if (t === 'tierra' || t === 'avisos' || t === 'sonido' || t === 'voz') { st[t] = !st[t]; b.setAttribute('aria-pressed', st[t]); save();
    if (t === 'sonido' && st.sonido) pitido('ambar');
    if (t === 'voz' && st.voz) hablar('Aviso de tráfico por voz activado.', 0, true, false, 'aviso');
    evaluar(); draw(); return; }
  else { const key = t === 'cat' ? 'cats' : 'srcs'; st[key] = st[key].includes(k) ? st[key].filter(x => x !== k) : [...st[key], k]; }
  b.setAttribute('aria-pressed', t === 'tierra' ? st.tierra : (t === 'cat' ? st.cats : st.srcs).includes(k));
  save();
  if (k === 'safesky') { chips(); if (!haySS()) datos = datos.filter(a => a.src !== 'SafeSky'); }
  SS().ajusta(); SS().pinta(); if (t === 'src') { fuentes = {}; draw(); refresh(); } else draw();
});
document.getElementById('trf')?.addEventListener('change', e => {
  if (e.target.id === 'trfAlt') { st.alt = +e.target.value; save(); draw(); refresh(); }
  if (e.target.id === 'trfYo') { st.yo = e.target.value.trim(); save(); if (/^[A-Z]{1,2}-?[A-Z0-9]{3,4}$/i.test(st.yo) && !/^[0-9A-F]{6}$/i.test(st.yo) && !CV().aeronaves?.matricula()) CV().aeronaves?.ponMatricula(st.yo); for (const a of datos) a.mio = esMio(a); evaluar(); draw(); }
});
chips();
if (st.on) setOn(true);
// para el perfil vertical (perfil.js): las aeronaves visibles con su posición de ahora
const lista = () => Object.values(marks).map(o => { const ll = o.m.getLatLng(); return {...o.a, lat: ll.lat, lon: ll.lng,
  nombre: nombre(o.a), color: o.a.mio ? '#111827' : o.a.emerg ? '#dc2626' : CATS[o.a.cat].color, nivel: alertas.get(o.a.id)?.nivel || null, cat: o.a.cat}; });
// los inventados (inv) y los que vuelan contigo (juntos.js) salen juntos; con cualquiera de ellos, en el simulador, el tráfico real se aparta.
// Volando de verdad, los compañeros se suman al real
let inv = null, conJ = false;
const deJuntos = () => CV().juntos?.lista?.() || [];
function simulados(x) { inv = x; mezcla(); }
function mezcla() {
  const J = deJuntos(), sim = !!CV().simEstado?.();
  if (sim || inv) { if (J.length || inv || simL) pone(J.length || inv ? [...(inv || []), ...J] : null); }
  else { if (simL) pone(null); if (J.length || conJ) { datos = [...datos.filter(a => !a.junto), ...J]; if (J.length && !map.hasLayer(layer)) ponCapa(); evaluar(); draw(); if (!J.length && !st.on) { layer.remove(); layer.clearLayers(); for (const k in marks) delete marks[k]; datos = []; } } }
  conJ = J.length > 0;
}
function pone(x) {
  if (!x && !simL) return;
  simL = x; datos = x || []; SS().pinta();
  if (x || st.on) { if (!map.hasLayer(layer)) ponCapa(); draw(); } else { layer.remove(); layer.clearLayers(); for (const k in marks) delete marks[k]; }
  if (!x) { evaluar(); if (st.on) { fuentes = {}; refresh(); } }
}
CV().trafico = {planta, ficha: m => { const o = Object.values(marks).find(x => x.m === m); return o ? popup(o.a) : ''; }, enMapa, get vis() { return vis; }, get miAvion() { return st.yo || ''; }, ve: c => st.cats.includes(c), cambia() { chips(); bar(); }, get safesky() { return st.on && !simL && haySS(); }, simulados, juntos: mezcla, get on() { return activo(); }, setOn, refresh, lista, cats: CATS, hablar: (t, tipo, escrito) => hablar(t, 0, false, false, tipo, escrito)};
// voz para otros avisos (el ángel): siempre, aunque la voz del tráfico esté apagada
CV().decir = (t, escrito) => hablar(t, 0, true, true, 'angel', escrito);   // el ángel: habla aunque los avisos de tráfico por voz estén apagados (tiene su casilla)
}
