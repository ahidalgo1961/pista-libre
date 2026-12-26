{
// Lluvia y tormentas, lo que hay ahora (no la previsión), sobre el mapa:
// · Lluvia: el radar europeo OPERA (EUMETNET, CC BY 4.0), 1 km y cada 5 minutos. Es un GeoTIFF por hora en un almacén público; se leen solo los trozos que hacen falta y se
//   pasan aquí a la proyección del mapa. En la web, el navegador puede no dejar leerlo (CORS): la app de Android lo pide por su cuenta (CapacitorHttp).
//   Sin radar (o en Canarias, que no cubre), la lluvia que estima el satélite.
// · Rayos: Meteosat de tercera generación (EUMETSAT, CC BY 4.0), cada 5 minutos. Se ven los 15 últimos: los más viejos, más tenues.
// · Nubes: la foto del mismo satélite, cada 10 minutos.
// Siempre con la hora del dato a la vista. En vuelo, avisa de la lluvia fuerte que tienes por delante.
const CV = () => window.CV, map = CV().map, B = document.body, KEY = 'pistalibre-lluvia', MIN = 60e3, NM = 1.852;
const st = Object.assign({on: false, lluvia: true, rayos: true, nubes: false, avisa: true}, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })());
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st)), hm = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'}), hace = t => Math.max(0, Math.round((Date.now() - t) / MIN));
const NAT = (() => { const C = window.Capacitor; return C?.isNativePlatform?.() ? C.registerPlugin?.('CapacitorHttp') || C.Plugins?.CapacitorHttp : null; })();

// ---------- el radar: leer el GeoTIFF por trozos ----------
const SITIOS = ['https://s3.r1.cloud.eumetsat.int/openradar-24h', 'https://object-store.os-api.cci1.ecmwf.int/openradar-24h-backup'], p2 = n => String(n).padStart(2, '0');
const dir = (s, t) => { const d = new Date(t), a = d.getUTCFullYear(), m = p2(d.getUTCMonth() + 1), k = p2(d.getUTCDate()); return `${s}/${a}/${m}/${k}/OPERA/COMP/OPERA@${a}${m}${k}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}@0@DBZH.tiff`; };
class NoEsta extends Error {}
async function trozo(url, a, n) {      // n bytes desde a
  const headers = {Range: `bytes=${a}-${a + n - 1}`}; let b, cod;
  if (NAT) { const r = await NAT.request({url, method: 'GET', headers, responseType: 'arraybuffer', connectTimeout: 10000, readTimeout: 15000}); cod = r.status; if (cod < 300) { const s = atob(r.data); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); } }
  else { const r = await fetch(url, {headers, signal: AbortSignal.timeout(15000)}); cod = r.status; if (r.ok) b = new Uint8Array(await r.arrayBuffer()); }
  if (cod === 404 || cod === 403) throw new NoEsta(cod); if (!b) throw new Error(`HTTP ${cod}`);
  return cod === 200 && b.length > n ? b.slice(a, a + n) : b;      // (si el servidor no hace caso del rango y lo manda entero)
}
function cabecera(b) {      // los niveles de la imagen (1 km, 2 km, 4 km…), dónde está cada tesela y la proyección
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), le = v.getUint16(0) === 0x4949; if (!le && v.getUint16(0) !== 0x4d4d || v.getUint16(2, le) !== 42) throw new Error('el radar ha cambiado de formato');
  const T = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8}, N = [];
  for (let o = v.getUint32(4, le); o && N.length < 16;) {
    const g = {}, n = v.getUint16(o, le);
    for (let i = 0; i < n; i++) { const e = o + 2 + i * 12, id = v.getUint16(e, le), ti = v.getUint16(e + 2, le), c = v.getUint32(e + 4, le), q = T[ti] * c <= 4 ? e + 8 : v.getUint32(e + 8, le);
      if ([256, 257, 259, 277, 284, 317, 322, 323, 324, 325, 33550, 33922, 34735, 34736].includes(id)) g[id] = Array.from({length: c}, (_, j) => ti === 3 ? v.getUint16(q + j * 2, le) : ti === 12 ? v.getFloat64(q + j * 8, le) : v.getUint32(q + j * 4, le)); }
    if (![8, 32946].includes(g[259]?.[0]) || (g[317]?.[0] ?? 1) !== 1 || (g[284]?.[0] ?? 1) !== 1 || !g[324]) throw new Error('el radar ha cambiado de formato');
    N.push({w: g[256][0], h: g[257][0], s: g[277]?.[0] || 1, tw: g[322][0], th: g[323][0], off: g[324], len: g[325], g}); o = v.getUint32(o + 2 + n * 12, le);
  }
  const g = N[0].g, K = {}, D = g[34736] || [], k = g[34735] || []; for (let i = 4; i + 3 < k.length; i += 4) K[k[i]] = k[i + 1] === 34736 ? D[k[i + 3]] : k[i + 3];
  if (!g[33550] || !g[33922]) throw new Error('el radar no dice dónde está'); const esc = g[33550][0], x0 = g[33922][3] - g[33922][0] * esc, y0 = g[33922][4] + g[33922][1] * esc; for (const n of N) { n.m = esc * N[0].w / n.w; n.my = esc * N[0].h / n.h; delete n.g; }
  const a = K[2057] || 6378137, fi = K[2059] || (K[2058] ? K[2058] === a ? 0 : a / (a - K[2058]) : K[2057] ? 0 : 298.257223563);
  return {N, le, x0, y0, P: laea(a, fi ? 1 / fi : 0, K[3081] ?? K[3089] ?? 55, K[3080] ?? K[3088] ?? 10, K[3082] ?? 1950000, K[3083] ?? -2100000)};
}
// proyección azimutal de áreas iguales de Lambert (Snyder), sobre el elipsoide o la esfera que diga el fichero
function laea(a, f, la0, lo0, fe, fn) {
  const R = Math.PI / 180, e2 = f * (2 - f), e = Math.sqrt(e2), q = s => e ? (1 - e2) * (s / (1 - e2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e)) : 2 * s, qp = q(1), s0 = Math.sin(la0 * R), sb0 = q(s0) / qp, cb0 = Math.sqrt(1 - sb0 * sb0), Rq = a * Math.sqrt(qp / 2), D = a * Math.cos(la0 * R) / Math.sqrt(1 - e2 * s0 * s0) / (Rq * cb0);
  const fila = la => { const sb = q(Math.sin(la * R)) / qp; return [sb, Math.sqrt(1 - sb * sb)]; }, col = lo => [Math.sin((lo - lo0) * R), Math.cos((lo - lo0) * R)];
  const xy = ([sb, cb], [sl, cl]) => { const k = Rq * Math.sqrt(2 / (1 + sb0 * sb + cb0 * cb * cl)); return [fe + k * D * cb * sl, fn + k / D * (cb0 * sb - sb0 * cb * cl)]; };
  return {fila, col, xy, de: (la, lo) => xy(fila(la), col(lo))};
}
async function infla(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
const cuadros = new Map();      // t -> promesa de {t, url, N, …, teselas}
function cuadro(t) {
  if (!cuadros.has(t)) {
    const p = (async () => { let mal; for (const s of SITIOS) try { const url = dir(s, t); return {t, url, ...cabecera(await trozo(url, 0, 65536)), teselas: new Map()}; } catch (e) { if (!mal || mal instanceof NoEsta) mal = e; } throw mal; })();
    cuadros.set(t, p); p.catch(() => cuadros.delete(t)); if (cuadros.size > 10) cuadros.delete([...cuadros.keys()].sort((a, b) => a - b)[0]);
  }
  return cuadros.get(t);
}
let cola = 0; const espera = [], turno = async f => { if (cola >= 5) await new Promise(r => espera.push(r)); cola++; try { return await f(); } finally { cola--; espera.shift()?.(); } };
function tesela(C, k, i, j) {      // los dBZ de una tesela: NaN, ha mirado y no hay nada; muy negativo, ahí no llega ningún radar
  const n = C.N[k], c = Math.ceil(n.w / n.tw), id = `${k}/${i}/${j}`; if (i < 0 || j < 0 || i >= c || j >= Math.ceil(n.h / n.th)) return null;
  if (!C.teselas.has(id)) { const q = j * c + i, p = n.len[q] ? turno(() => trozo(C.url, n.off[q], n.len[q])).then(infla).then(b => { const v = new DataView(b.buffer), o = new Float32Array(n.tw * n.th); for (let x = 0; x < o.length; x++) o[x] = v.getFloat32(x * n.s * 4, C.le); return o; }) : Promise.resolve(null); C.teselas.set(id, p); p.catch(() => C.teselas.delete(id)); }
  return C.teselas.get(id);
}
// el último cuadro que haya: sale unos 4-5 minutos después de su hora
let ult = null, mal = '', sinCors = false;
async function ultimo() {
  const t0 = Math.floor((Date.now() - 4 * MIN) / (5 * MIN)) * 5 * MIN; if (ult && ult.t >= t0) return ult;
  for (let k = 0; k < 5; k++) { const t = t0 - k * 5 * MIN; if (ult && t <= ult.t) return ult; try { ult = await cuadro(t); mal = ''; return ult; } catch (e) { if (e instanceof NoEsta) { mal = 'el radar lleva un rato sin publicar'; continue; } if (e instanceof TypeError && !NAT && navigator.onLine !== false) sinCors = true; mal = sinCors ? 'el navegador no deja leer el radar: solo en la app de Android' : `no llega el radar (${e.message})`; CV().log?.('lluvia', mal, 1); if (ult) return ult; throw e; } }
  if (ult) return ult; throw new Error(mal);
}

// ---------- la capa del radar ----------
// de qué intensidad es cada dBZ: los cortes habituales (20 débil, 30 moderada, 40 fuerte, 50 muy fuerte)
const NIV = [[14, 'Muy débil', [125, 211, 252, 130]], [20, 'Débil', [22, 135, 72, 180]], [30, 'Moderada', [250, 204, 21, 200]], [40, 'Fuerte', [220, 38, 38, 215]], [50, 'Muy fuerte', [192, 38, 211, 230]]];
const tono = v => { let c = null; for (const n of NIV) if (v >= n[0]) c = n[2]; return c; };
let radarT = null; const radares = new Set();
const Radar = L.GridLayer.extend({
  createTile(co, listo) { const c = document.createElement('canvas'), s = this.getTileSize(); c.width = s.x; c.height = s.y; pintaTes(c, co, s.x).then(() => listo(null, c), e => listo(e, c)); return c; },
  onAdd(m) { radares.add(this); return L.GridLayer.prototype.onAdd.call(this, m); }, onRemove(m) { radares.delete(this); return L.GridLayer.prototype.onRemove.call(this, m); }});
async function pintaTes(c, co, S) {
  const C = await (radarT ? cuadro(radarT) : ultimo()), n = 2 ** co.z, lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) / Math.PI * 180, la = lat(co.y + .5), mpp = 40075017 * Math.cos(la * Math.PI / 180) / n / S;
  let k = 0; while (k + 1 < C.N.length && C.N[k + 1].m <= mpp * 1.6) k++; const N = C.N[k], cols = Array.from({length: S}, (_, x) => C.P.col((co.x + (x + .5) / S) / n * 360 - 180)), X = new Int32Array(S * S), Y = new Int32Array(S * S), pide = new Map();
  for (let y = 0; y < S; y++) { const f = C.P.fila(lat(co.y + (y + .5) / S)); for (let x = 0; x < S; x++) { const [e, no] = C.P.xy(f, cols[x]), i = y * S + x, px = X[i] = Math.floor((e - C.x0) / N.m), py = Y[i] = Math.floor((C.y0 - no) / N.my); if (px >= 0 && py >= 0 && px < N.w && py < N.h) { const id = Math.floor(py / N.th) * 1000 + Math.floor(px / N.tw); if (!pide.has(id)) pide.set(id, null); } else X[i] = -1; } }
  await Promise.all([...pide.keys()].map(async id => pide.set(id, await tesela(C, k, id % 1000, Math.floor(id / 1000)))));
  const g = c.getContext('2d'), I = g.createImageData(S, S), d = I.data;
  for (let i = 0; i < S * S; i++) {
    let v = -9e9; if (X[i] >= 0) { const T = pide.get(Math.floor(Y[i] / N.th) * 1000 + Math.floor(X[i] / N.tw)); v = T ? T[Y[i] % N.th * N.tw + X[i] % N.tw] : NaN; }
    if (v < -1000) { const x = i % S + co.x * S, y = Math.floor(i / S) + co.y * S; if ((x + y) % 10 === 0) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 90; d[i * 4 + 3] = 95; } continue; }      // rayado: ahí no llega ningún radar
    const q = tono(v); if (q) { d[i * 4] = q[0]; d[i * 4 + 1] = q[1]; d[i * 4 + 2] = q[2]; d[i * 4 + 3] = q[3]; }
  }
  g.putImageData(I, 0, 0);
}

// ---------- el satélite ----------
const EU = 'https://view.eumetsat.int/geoserver', SAT = {rayos: 'li_afa', nubes: 'rgb_geocolour', lluvia: 'h40b'}, horaSat = {}, malSat = {};
// la hora de la última imagen la dice su catálogo
async function pideHora(k) {
  if (horaSat[k] && Date.now() - horaSat[k]._p < 4 * MIN) return horaSat[k].t;
  try { const r = await fetch(`${EU}/mtg_fd/${SAT[k]}/ows?service=WMS&version=1.3.0&request=GetCapabilities`, {cache: 'no-store', signal: AbortSignal.timeout(15000)}); if (!r.ok) throw new Error(`HTTP ${r.status}`); const m = /<Dimension[^>]*name="time"[^>]*default="([^"]+)"/.exec(await r.text()), t = m ? Date.parse(m[1]) : NaN; if (!t) throw new Error('sin hora'); horaSat[k] = {t, _p: Date.now()}; malSat[k] = ''; return t; }
  catch (e) { malSat[k] = e.message || 'falló'; CV().log?.('lluvia', `satélite (${k}): ${malSat[k]}`, 1); if (horaSat[k]) return horaSat[k].t; throw e; }
}
const wms = (k, op, z) => L.tileLayer.wms(`${EU}/wms`, {layers: `mtg_fd:${SAT[k]}`, format: k === 'nubes' ? 'image/jpeg' : 'image/png', transparent: k !== 'nubes', version: '1.3.0', tileSize: 512, maxNativeZoom: 7, opacity: op, zIndex: z, pane: 'cielo', updateWhenIdle: true, attribution: '© EUMETSAT'});
{ const p = map.createPane('cielo'); p.style.zIndex = 352; p.style.pointerEvents = 'none'; }
const grupo = L.layerGroup(), C = {}; let atras = 0, tocando = false, vez = 0;      // atras: minutos hacia atrás que se están viendo
const pon = (id, hace, si) => { if (si && !C[id]) (C[id] = hace()).addTo(grupo); else if (!si && C[id]) { grupo.removeLayer(C[id]); delete C[id]; } };
const canarias = () => map.getCenter().lat < 32.5, iso = t => new Date(t).toISOString().replace(/\.\d+Z/, 'Z');
let datos = {};      // lo que se está viendo: {lluvia: {t, de}, rayos: {t}, nubes: {t}}
async function refresca() {
  if (!st.on) return; const mia = ++vez, D = {}; let R = null, satL = false;
  if (st.lluvia) {
    if (!canarias()) try { R = await ultimo(); if (mia !== vez) return; const t = R.t - atras * MIN; const antes = radarT ?? 0; radarT = t; pon('radar', () => new Radar({pane: 'cielo', zIndex: 3, maxNativeZoom: 9, updateWhenIdle: true, attribution: '© EUMETNET OPERA (CC BY 4.0)', copia: () => new Radar({pane: 'cielo', zIndex: 3, maxNativeZoom: 9})}), true); if (antes !== t) for (const r of radares) r.redraw(); D.lluvia = {t, de: 'radar'}; } catch { satL = true; }
    else satL = true;
  }
  if (mia !== vez) return; if (!D.lluvia) pon('radar', null, false);
  const sat = async (k, ids, paso) => { try { const t = await pideHora(k) - atras * MIN; if (mia !== vez) return; ids.forEach((id, n) => { pon(id[0], () => wms(k, id[1], id[2]), true); const h = iso(t - n * paso * MIN); if (C[id[0]].wmsParams.time !== h) C[id[0]].setParams({time: h}); }); D[k] = {t, de: 'sat'}; } catch { for (const id of ids) pon(id[0], null, false); D[k] = {mal: malSat[k]}; } };
  await Promise.all([st.rayos ? sat('rayos', [['r0', 1, 6], ['r1', .55, 5], ['r2', .3, 4]], 5) : ['r0', 'r1', 'r2'].forEach(i => pon(i, null, false)), st.nubes ? sat('nubes', [['nub', .75, 1]], 10) : pon('nub', null, false), satL ? sat('lluvia', [['ls', .75, 2]], 10) : pon('ls', null, false)]);
  if (mia !== vez) return; datos = D; pintaLey();
}

// ---------- la leyenda: qué se ve, de qué hora y los mandos ----------
const ley = document.createElement('div'); ley.className = 'v2ley lluley'; ley.hidden = true; map.getContainer().append(ley); L.DomEvent.disableClickPropagation(ley); L.DomEvent.disableScrollPropagation(ley);
const viejo = (x, n) => x?.t && !atras && hace(x.t) > n;
function pintaLey() {
  ley.hidden = !st.on; if (!st.on) return sitio();
  const L1 = datos.lluvia, satL = st.lluvia && L1?.de === 'sat', lim = {lluvia: satL ? 45 : 20, rayos: 30, nubes: 45};
  const bt = (k, t, d) => { const x = datos[k], v = st[k] && viejo(x, lim[k]), tx = !st[k] ? 'quitado' : x?.mal != null ? 'no llega' : x?.t ? atras ? hm(x.t) : `<em>${hm(x.t)} · </em>${hace(x.t)} min` : 'cargando…'; return `<button type="button" data-l="${k}" aria-pressed="${!!st[k]}" class="${v ? 'viejo' : st[k] && x?.mal != null ? 'mal' : ''}" title="${d}${st[k] && x?.t ? `. Dato de las ${hm(x.t)}, hace ${hace(x.t)} minutos` : ''}">${t}<small>${tx}</small></button>`; };
  const h = `<div class="llb">${bt('lluvia', satL ? 'Lluvia (sat.)' : 'Lluvia', satL ? 'La lluvia que estima el satélite' : 'La lluvia que ve el radar')}${bt('rayos', 'Rayos', 'Los rayos de los últimos 15 minutos')}${bt('nubes', 'Nubes', 'La foto del satélite')}<button type="button" class="v2x" title="Quitar la lluvia del mapa" aria-label="Quitar la lluvia del mapa">✕</button></div>
    ${st.lluvia && !satL ? `<div class="llc" title="Intensidad de la lluvia. Rayado gris: ahí no llega ningún radar">${NIV.map(([, n, c], i) => `<span style="background:rgb(${c.slice(0, 3)});color:${i === 0 || i === 2 ? '#111' : '#fff'}">${n}</span>`).join('')}</div>` : ''}
    ${satL ? `<p class="lln">${canarias() ? 'Aquí no llega el radar europeo' : esc(mal ? mal[0].toUpperCase() + mal.slice(1) : 'No llega el radar')}. Lluvia <b>estimada</b> por satélite: menos fiable.</p>` : ''}
    <div class="llh"><button type="button" data-l="toca" aria-pressed="${tocando}" title="${tocando ? 'Parar' : 'Ver cómo se ha movido en la última hora'}" aria-label="${tocando ? 'Parar' : 'Ver la última hora'}">${tocando ? '❚❚' : '▶'}</button><input type="range" min="-60" max="0" step="10" value="${-atras}" title="Ver cómo estaba hace un rato" aria-label="Minutos hacia atrás"><output>${atras ? `hace ${atras} min` : 'ahora'}</output></div>`;
  setTimeout(sitio); if (ley._h !== h) { const f = document.activeElement?.type === 'range' && ley.contains(document.activeElement); ley.innerHTML = ley._h = h; if (f) ley.querySelector('input').focus(); }
}
// encima de la otra leyenda (previsión, buitres), si está
// en vuelo, abajo: justo encima del panel de datos y sin pisar los botones de la derecha (arriba salen los avisos)
function sitio() {
  if (B.dataset.modo === 'vuelo' && !ley.hidden) {
    const M = map.getContainer().getBoundingClientRect(), caja = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r?.width && r.height ? r : null; };
    let ab = M.bottom, de = M.right - 8, iz = M.left + 8; const pa = caja('.v2vuelo .nums'), la = caja('.v2vuelo .lado'), at = caja('.leaflet-bottom.leaflet-right'), pe = caja('.miniperfil');
    if (pa && pa.width < M.width * .6) iz = Math.max(iz, pa.right + 20); if (la) de = Math.min(de, la.left - 8); if (at) ab = Math.min(ab, at.top);
    const an = Math.min(400, Math.round(de - iz)); if (pe && pe.left < iz + an && pe.right > iz && pe.top > M.top + 120) ab = Math.min(ab, pe.top);
    for (const [k, v] of [['margin', '0'], ['top', 'auto'], ['left', `${Math.round(iz - M.left)}px`], ['bottom', `${Math.round(M.bottom - ab) + 8}px`], ['right', 'auto'], ['width', `${an}px`], ['max-width', 'none']]) ley.style.setProperty(k, v, 'important');
    B.style.setProperty('--llu', '0px'); return;
  }
  ley.style.cssText = ''; const o = map.getContainer().querySelector('.v2ley:not(.lluley):not([hidden])'), a = o?.offsetHeight ? o.offsetHeight + 8 : 0; ley.style.marginBottom = `${a}px`; B.style.setProperty('--llu', ley.hidden || !ley.offsetHeight ? '0px' : `${ley.offsetHeight + 8}px`); }
const esc = s => CV().esc(String(s ?? ''));
async function toca() {      // la última hora, de 10 en 10 minutos
  if (tocando) { tocando = false; atras = 0; return refresca(); } tocando = true; const espC = () => new Promise(r => { const t0 = Date.now(), v = setInterval(() => { const q = Object.values(C).some(l => l.isLoading?.()); if (!q && Date.now() - t0 > 650 || Date.now() - t0 > 6000 || !tocando) { clearInterval(v); r(); } }, 80); });
  while (tocando && st.on) { for (let a = 60; a >= 0 && tocando; a -= 10) { atras = a; await refresca(); pintaLey(); await espC(); } if (tocando) await new Promise(r => setTimeout(r, 1200)); }
}
ley.addEventListener('click', e => { if (e.target.closest('.v2x')) return setOn(false); const k = e.target.closest('[data-l]')?.dataset.l; if (!k) return; if (k === 'toca') return toca(); st[k] = !st[k]; guarda(); pintaLey(); refresca(); });
ley.addEventListener('input', e => { if (e.target.type !== 'range') return; tocando = false; atras = -e.target.value; ley.querySelector('output').textContent = atras ? `hace ${atras} min` : 'ahora'; clearTimeout(ley._t); ley._t = setTimeout(refresca, 200); });
function setOn(v) {
  st.on = !!v; tocando = false; atras = 0; if (st.on && !st.lluvia && !st.rayos && !st.nubes) st.lluvia = st.rayos = true; guarda(); CV().log?.('lluvia', v ? 'encendida' : 'apagada');
  if (st.on) { grupo.addTo(map); datos = {}; pintaLey(); refresca(); } else { vez++; grupo.remove(); for (const k of Object.keys(C)) pon(k, null, false); pintaLey(); }
}
let zona = null; map.on('moveend', () => { if (st.on && st.lluvia && canarias() !== zona) { zona = canarias(); refresca(); } });
setInterval(() => { if (st.on) sitio(); }, 1500);
setInterval(() => { if (document.hidden) return; if (st.on && !tocando && !atras) refresca(); vigila(); }, MIN);

// ---------- en vuelo: la lluvia fuerte que tienes por delante ----------
const FUERTE = 41; let dicho = null, ojo = false, ciego = false;      // ciego: ya se ha dicho que no hay radar
const rumbo = (a, b) => { const R = Math.PI / 180, y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R), x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R); return (Math.atan2(y, x) / R + 360) % 360; };
const nm = (a, b) => CV().km(a, b) / NM;
// lo más fuerte del radar cerca de un sitio: puntos {lat, lon, d (NM), v (dBZ)} a menos de r millas
async function cerca(p, r, min = FUERTE) {
  const R = await ultimo(); let k = 0; while (k + 1 < R.N.length && R.N[k + 1].m <= 2100) k++; const N = R.N[k], out = [], paso = N.m / 1000 / NM, vis = new Map(), g = Math.cos(p.lat * Math.PI / 180);
  const pts = []; for (let y = -r; y <= r; y += paso) for (let x = -r; x <= r; x += paso) { const d = Math.hypot(x, y); if (d > r) continue; const q = {lat: p.lat + y / 60, lon: p.lon + x / 60 / g, d}, [e, n] = R.P.de(q.lat, q.lon); q.x = Math.floor((e - R.x0) / N.m); q.y = Math.floor((R.y0 - n) / N.my); if (q.x < 0 || q.y < 0 || q.x >= N.w || q.y >= N.h) continue; q.t = `${Math.floor(q.x / N.tw)}/${Math.floor(q.y / N.th)}`; vis.set(q.t, null); pts.push(q); }
  await Promise.all([...vis.keys()].map(async t => { const [i, j] = t.split('/').map(Number); vis.set(t, await tesela(R, k, i, j)); }));
  for (const q of pts) { const T = vis.get(q.t), v = T ? T[q.y % N.th * N.tw + q.x % N.tw] : NaN; if (v >= min) out.push({lat: q.lat, lon: q.lon, d: q.d, v}); } return {t: R.t, l: out.sort((a, b) => a.d - b.d)};
}
async function vigila() {
  if (!st.avisa || ojo) return; const s = CV().vueloEstado?.(); if (!s?.lat || (s.gs ?? 0) < 35 || CV().simEstado?.() && (CV().simHora?.ficticia || CV().simPausado?.())) return;
  ojo = true;
  try {
    const {t, l} = await cerca(s, 30), trk = s.trk ?? s.hdg ?? 0; if (hace(t) > 25) throw new Error(`el radar es de hace ${hace(t)} min`); ciego = false;
    const R = CV().guia.ruta?.pts || [], i = CV().rutaActiva?.(), sig = i != null && R.length > 1 ? R.slice(Math.max(0, i + 1)) : [];
    const rel = q => (rumbo(s, q) - trk + 540) % 360 - 180; let q = l.find(x => Math.abs(rel(x)) < 50), enRuta = false;
    if (sig.length) { let a = s, len = 0; for (const b of sig) { const D = nm(a, b); for (let d = 0; d < D && len + d < 30; d += 2) { const f = d / (D || 1), p = {lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f}, z = l.find(x => nm(x, p) < 4); if (z) { q = z; enRuta = true; break; } } if (enRuta || (len += D) > 30) break; a = b; } }
    if (!q) { dicho = null; return; } if (dicho && Date.now() - dicho.a < 12 * MIN && q.d > dicho.d * .55 && !(enRuta && !dicho.r)) return;
    dicho = {a: Date.now(), d: q.d, r: enRuta}; const h = Math.round(((rel(q) + 360) % 360) / 30) % 12 || 12;
    const tx = `${q.v >= 50 ? 'Lluvia muy fuerte, posible tormenta,' : 'Lluvia fuerte'} a ${Math.max(1, Math.round(q.d))} millas, a ${h === 1 ? 'la una' : `las ${h}`}${enRuta ? ', en tu ruta' : ''}. Radar de hace ${hace(t)} minutos.`;
    CV().log?.('lluvia', tx, 1); const vz = CV().voz, solo = vz && (vz.oye('copiloto') || vz.ve('copiloto'));      // (la voz ya lo escribe: el cartel aparte, solo si es grave o si ella está callada del todo)
    if (q.v >= 50 || !solo) CV().toast(tx, 12000, q.v >= 50 ? {grave: 'lluvia', vale: () => !!dicho} : null); vz?.di(tx, {tipo: 'copiloto', quien: 'Meteo'});
  } catch (e) { CV().log?.('lluvia', `aviso: ${e.message}`, 1); if (!ciego) { ciego = true; CV().toast(`Sin radar ahora mismo: no puedo avisarte de lluvia fuerte (${e.message}).`, 8000); } } finally { ojo = false; }
}
CV().lluvia = {get on() { return st.on; }, setOn, get avisa() { return st.avisa; }, ponAvisa(v) { st.avisa = !!v; guarda(); }, get datos() { return datos; }, cerca, vigila, refresca, _: {laea, cabecera, ultimo}};
if (st.on) setOn(true);
}
