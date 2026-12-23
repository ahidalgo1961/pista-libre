{
// Ruta exprés: con el modo «Ruta» activo, cada clic en un aeródromo lo añade como punto de paso.
// Muestra distancia (NM), rumbo verdadero y tiempo por tramo; si hay capas de buitres activas,
// también lo peor que cruza cada tramo. Se puede copiar como texto o descargar en GPX.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const R_NM = 3440.065;                    // radio de la Tierra en millas náuticas
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
// la línea va en una capa propia que no recibe clics: si no, tapa los aeródromos y no se pueden seguir añadiendo
const pane = CV().map.createPane('ruta'); pane.style.zIndex = 395; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'ruta', padding: 0.3});
const lpane = CV().map.createPane('rutalbl'); lpane.style.zIndex = 640; lpane.style.pointerEvents = 'none';   // rótulos de los tramos, encima de los puntos
let pts = [], alts = [], line = null, dots = null, ctl = null, panel = null, btn = null;
const speedKey = 'pistalibre-ruta-kt', altKey = 'pistalibre-ruta-alt';
const cruise = () => Math.max(500, Math.min(19500, +(panel?.querySelector('.ralt').value) || +localStorage.getItem(altKey) || 4500));

function distNm(a, b) {
  const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
}
function course(a, b) {                   // rumbo verdadero inicial
  const φ1 = rad(a.lat), φ2 = rad(b.lat), dλ = rad(b.lon - a.lon);
  const y = Math.sin(dλ) * Math.cos(φ2), x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
const name = a => a.icao || a.n;
// los puntos que son un aeródromo llevan su nombre junto al número, en el mapa y en los perfiles
const esCampo = p => !!p && !p.usr && !p.vfr;
const corto = p => CV().nombreCorto ? CV().nombreCorto(p, 11) : p.n;
const etiqueta = p => !esCampo(p) ? null : p.icao && corto(p) !== p.icao ? `${p.icao} · ${corto(p)}` : corto(p);
const hhmm = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
const speed = () => Math.max(30, Math.min(300, CV().uv.de(panel?.querySelector('.rkt').value) || +localStorage.getItem(speedKey) || 80));
// las casillas de velocidad, en la unidad elegida (se guardan en nudos)
function ponVels(q) { const V = k => { const x = +localStorage.getItem(k); return x ? CV().uv.v(x) : ''; }; q('.rkt').value = V(speedKey) || CV().uv.v(80); q('.rck').value = V(ckKey); q('.rdk').value = V(dkKey); q('.rck').placeholder = CV().uv.v(climbAuto()); q('.rdk').placeholder = CV().uv.v(speed()); }
document.addEventListener('unidadvel', () => { if (!panel) return; ponVels(x => panel.querySelector(x)); for (const e of panel.querySelectorAll('.uvel')) e.textContent = CV().uv.u; render(); drawMap(); });
// subida: velocidad (si no se pone, el 80 % de la de crucero) y régimen de ascenso
const ckKey = 'pistalibre-ruta-ckt', fpmKey = 'pistalibre-ruta-fpm';
const climbAuto = () => Math.max(30, Math.round(speed() * 0.8 / 5) * 5);
const climbKt = () => Math.max(30, Math.min(300, +localStorage.getItem(ckKey) || climbAuto()));
const dkKey = 'pistalibre-ruta-dkt', dfpmKey = 'pistalibre-ruta-dfpm';
const descKt = () => Math.max(30, Math.min(300, +localStorage.getItem(dkKey) || speed()));      // bajada: si no se pone, la de crucero
const descFpm = () => Math.max(100, Math.min(3000, +localStorage.getItem(dfpmKey) || 500));
const perfTxt = () => `crucero ${CV().uv.txt(speed())} · subida ${CV().uv.txt(climbKt())}, ${climbFpm()} ft/min · bajada ${CV().uv.txt(descKt())}, ${descFpm()} ft/min${CV().vientos?.leg(0) ? ' · con el viento previsto' : ''}`;
const climbFpm = () => Math.max(100, Math.min(3000, +localStorage.getItem(fpmKey) || 500));
// hora de salida (ms); sin fijar (o si ya pasó hace más de 12 h) es «ahora»
const depKey = 'pistalibre-ruta-dep';
let depMs = +localStorage.getItem(depKey) || null;
if (depMs && depMs < Date.now() - 12 * 3600e3) {   // la hora de salida elegida se conserva: la misma hora, la próxima vez que llegue
  const a = new Date(), d = new Date(depMs), h = new Date(a.getFullYear(), a.getMonth(), a.getDate(), d.getHours(), d.getMinutes()); if (h < a - 3600e3) h.setDate(h.getDate() + 1); depMs = h.getTime(); localStorage.setItem(depKey, depMs); }
const dep = () => depMs ?? Date.now();
// franja [inicio, fin] (ms) en la que pasas por cada tramo, a la velocidad de la ruta
// hora de entrada y salida de cada tramo: con la velocidad sobre el suelo que da el viento previsto en ese tramo
// a esa hora (vientos.js), o con la velocidad de la ruta si aún no hay previsión
// y con la subida y la bajada: desde la elevación del campo de salida (o desde la altitud del tramo anterior) se sube a la
// del tramo a la velocidad y el régimen de subida; si la subida no acaba en el tramo, sigue en el siguiente. Las bajadas
// (a un tramo más bajo o al campo de llegada) terminan en el punto, a la velocidad y el régimen de bajada.
// Si la ruta empieza o acaba en un punto que no es un aeródromo, se supone que ahí ya vas o sigues volando.
function legTimes() {
  const kt = speed(), ck = climbKt(), fpm = climbFpm(), dk = descKt(), dfpm = descFpm(), V = CV().vientos; let t = dep();
  const ft = p => p?.elev != null ? p.elev * 3.28084 : null;
  let a = ft(pts[0]);
  return pts.slice(1).map((b, i) => {
    const L = distNm(pts[i], b), T = legAlt(i);
    if (a == null) a = T;
    const w = V?.leg?.(i, [t, t + L / kt * 3600e3]);
    const viento = w ? w.gs - kt : 0;                                 // lo que el viento quita o da en este tramo
    const gs = Math.max(10, kt + viento), gsc = Math.max(10, ck + viento), gsd = Math.max(10, dk + viento);
    // subida al principio del tramo
    const sube = Math.max(0, T - a) / fpm / 60, dSube = Math.min(L, gsc * sube);
    let h = dSube / gsc, top = dSube >= gsc * sube ? T : a + fpm * 60 * h;
    // bajada al final: al tramo siguiente si es más bajo, o al campo de llegada
    const fin = i < pts.length - 2 ? Math.min(top, legAlt(i + 1)) : ft(b) ?? top;
    const dBaja = Math.min(L - dSube, gsd * Math.max(0, top - fin) / dfpm / 60);
    h += dBaja / gsd + (L - dSube - dBaja) / gs;
    a = dBaja > 0 ? fin : top;
    const r = [t, t + h * 3600e3]; t = r[1]; return r;
  });
}
const two = n => String(n).padStart(2, '0');
const loc = ms => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const utc = ms => { const d = new Date(ms); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
const pass = w => `${loc(w[0])}–${loc(w[1])} (${utc(w[0])}–${utc(w[1])} UTC)`;
const localInput = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; };
function setDep(ms) {
  depMs = ms; ms ? localStorage.setItem(depKey, ms) : localStorage.removeItem(depKey);
  render(); CV().notam?.refresh();
}

// lo peor que cruza un tramo en las capas de buitres (muestras cada ~3 km)
function legBirds(a, b) {
  const cap = CV().capas;
  if (!cap?.cellData || !(cap.on.pres || cap.on.conv)) return null;
  const n = Math.max(2, Math.ceil(distNm(a, b) / 1.6));
  let rank = 0, label = null, ft = null, anyThermals = false;
  for (let i = 0; i <= n; i++) {
    const d = cap.cellData(L.latLng(a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n));
    if (!d) continue;
    if (d.rank > rank) { rank = d.rank; label = d.label; }
    if (d.ft != null) { anyThermals = true; ft = Math.max(ft ?? 0, d.ft); }
  }
  const parts = [];
  if (cap.on.pres) parts.push(rank ? `cruza zonas con <b>${label}</b>` : 'apenas cruza zonas con buitres');
  if (cap.on.conv) parts.push(anyThermals ? `por encima de <b>${ft.toLocaleString('es')} ft</b> no hay buitres` : 'sin térmicas a esa hora');
  return {rank, html: parts.join(' · ')};
}

// espacios aéreos que cruza un tramo (si hay alguno activado en Filtros)
function espHtml(a, b) {
  const x = CV().espacios?.crossed(a, b);
  if (!x) return '';
  if (!x.length) return '<div class="resp">No cruza espacios aéreos de los activados en Filtros.</div>';
  return `<div class="resp">Cruza: ${x.map(it => `<span style="border-color:${CV().espacios.gc(it.g).color}">${esc(it.n)}${it.c ? ` (${it.c})` : ''} ${esc(it.lo)}–${esc(it.hi)}${it.f.length ? ` · <b>${esc(it.f.join(', '))}</b>` : ''}</span>`).join(' ')}</div>`;
}
// espacios en los que entras a la altitud de crucero (con la subida y la bajada)
// altitud de cada tramo: la suya si se ha cambiado en el perfil, si no la de crucero
const legAlt = i => alts[i] ?? cruise();
function altHtml(l, i) {
  if (!l) return '';
  const a = legAlt(i).toLocaleString('es');
  if (!l.length) return `<div class="ralt-w ok">A ${a} ft no entras en ningún espacio aéreo.</div>`;
  return `<div class="ralt-w">A ${a} ft entras en: ${l.map(it => `<span style="border-color:${CV().espacios.gc(it.g).color}">${esc(it.n)}${it.c ? ` (${it.c})` : ''} ${esc(it.lo)}–${esc(it.hi)}${it.f.length ? ` · <b>${esc(it.f.join(', '))}</b>` : ''}</span>`).join(' ')}</div>`;
}
// el panel no debe salirse del mapa: así la cabecera (con «Minimizar») siempre se ve
function fit() {
  if (!panel) return;
  const m = CV().map.getContainer().getBoundingClientRect();
  let top = m.top;
  for (const el of CV().map.getContainer().querySelectorAll('.leaflet-top .leaflet-control')) {
    const r = el.getBoundingClientRect();
    if (r.height && r.right > m.right - 360) top = Math.max(top, r.bottom);
  }
  // en el móvil, si el panel de buitres está abajo a la izquierda y se solaparían, se reparte la altura
  const tp = CV().map.getContainer().querySelector('.leaflet-bottom.leaflet-left .tpanel');
  let bottom = m.bottom;
  // y si se pisan (móvil), el de la ruta se coloca justo encima del de los buitres
  if (tp && tp.getBoundingClientRect().right > m.right - panel.offsetWidth - 10) bottom = tp.getBoundingClientRect().top;
  panel.style.marginBottom = bottom < m.bottom ? (m.bottom - bottom + 6) + 'px' : '';
  // (si le has puesto tamaño a mano desde una esquina, manda ese)
  panel.style.maxHeight = panel.classList.contains('redim') ? 'none' : Math.max(90, bottom - top - 20) + 'px';
  watchTp(tp);
}
// recolocar cuando el panel de los buitres aparece, desaparece o cambia de tamaño
let tpObs = null, tpSeen = null;
function watchTp(tp) {
  if (tp === tpSeen || typeof ResizeObserver === 'undefined') return;
  tpObs?.disconnect(); tpSeen = tp;
  if (tp) (tpObs = new ResizeObserver(() => requestAnimationFrame(fit))).observe(tp);
}
setTimeout(() => {
  const bl = CV().map.getContainer().querySelector('.leaflet-bottom.leaflet-left');
  if (bl) new MutationObserver(() => setTimeout(fit, 0)).observe(bl, {childList: true});
  // y cuando cambia la columna de carteles de arriba (avisos, GPS, tráfico)
  if (CV().dockEl && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => requestAnimationFrame(fit)).observe(CV().dockEl);
}, 0);
// ---------- puntos de notificación VFR (openAIP) ----------
// Se ven en modo ruta como triángulos; un clic los añade a la ruta igual que un aeródromo.
let vfr = null, vfrLayer = null;
const KINDS = {o: 'obligatorio', p: 'a petición', r: 'de ruta VFR', l: 'de referencia'};
const vfrById = {};
// Francia (data/puntos_fr.json) solo si se ha cargado ese país
const vfrPaises = new Set();
const vfrJson = f => fetch(`data/${f}.json`).then(r => r.ok ? r.json() : null).catch(() => null).then(vfrParse);
function loadVfr() {
  return vfr = vfr || Promise.all([vfrJson('puntos'), vfrJson('puntos_com'), Promise.resolve(vfrParse({items: misPuntos()})), ...[...vfrPaises].map(k => vfrJson('puntos_' + k.toLowerCase()))]).then(() => vfrById);
}
CV().vfrAdd = k => {
  if (vfrPaises.has(k)) return; vfrPaises.add(k);
  if (!vfr) return;                                      // aún no se han cargado los puntos: irán con los demás
  vfr = vfr.then(() => vfrJson('puntos_' + k.toLowerCase())).then(() => {
    vfrLayer?.remove(); vfrLayer = null; showVfr(CV().edMapa()); return vfrById;
  });
};
// puntos de notificación propios (puntos.js): se guardan en el dispositivo y se usan igual que los demás. Su id empieza por
// «vfr:MIO:» y acaba en sus coordenadas: si se borra uno que está en una ruta guardada, en ella queda como punto normal
const MIOS_KEY = 'pistalibre-mispuntos';
function misPuntos() { try { const l = JSON.parse(localStorage.getItem(MIOS_KEY) || '[]'); return Array.isArray(l) ? l.filter(p => p?.id && p.n && isFinite(p.lat) && isFinite(p.lon) && Array.isArray(p.ad)) : []; } catch { return []; } }
function guardaPuntos(l) {
  localStorage.setItem(MIOS_KEY, JSON.stringify(l));
  const ids = new Set(l.map(p => p.id));
  for (const id in vfrById) if (id.startsWith('vfr:MIO:') && !ids.has(id)) delete vfrById[id];
  vfrParse({items: l});
  vfrLayer?.remove(); vfrLayer = null; showVfr(CV().edMapa());
  if (pts.some(p => String(p.id).startsWith('vfr:MIO:'))) { drawMap(); if (CV().routeMode) render(); }
}
CV().puntosVfr = {carga: () => loadVfr(), mios: misPuntos, guarda: guardaPuntos, tipos: KINDS, poner: p => add(p),
  de: a => Object.values(vfrById).filter(p => p.ad?.some(x => x === a.icao || x === a.id))};
function vfrParse(d) {
    for (const p of d?.items || []) {
      const ad = p.ad.join('/'), lbl = p.n.length <= 3 && ad ? `${p.ad[0]}-${p.n}` : p.n;
      vfrById[p.id] = Object.assign(vfrById[p.id] || {}, {id: p.id, vfr: true, mio: String(p.id).startsWith('vfr:MIO:'), cod: p.n, nom: p.nom || '', src: p.src || '', ad: p.ad, k: p.k, icao: lbl, lat: p.lat, lon: p.lon, elev: p.el, obs: p.obs,
        n: `Punto VFR ${p.n}${p.nom ? ` ${p.nom}` : ''}${ad ? ` de ${ad}` : ''} (${KINDS[p.k]})`});
    }
    return vfrById;
}
// se pueden ocultar (botón en Filtros y en el panel de ruta); por defecto se ven
let vfrOn = localStorage.getItem('pistalibre-vfrpts') !== '0';
function vfrBtns() { for (const b of document.querySelectorAll('#vfrpts, .rpanel .rvfrp')) b.setAttribute('aria-pressed', vfrOn); }
function toggleVfr() { vfrOn = !vfrOn; localStorage.setItem('pistalibre-vfrpts', vfrOn ? '1' : '0'); showVfr(CV().edMapa()); vfrBtns(); }
document.getElementById('vfrpts')?.addEventListener('click', toggleVfr);
async function showVfr(on) {
  const map = CV().map;
  vfrBtns();
  if (!on || !vfrOn) { vfrLayer?.remove(); return; }
  await loadVfr();
  if (!CV().edMapa()) return;
  vfrLayer = vfrLayer || L.layerGroup(Object.values(vfrById).map(p => L.marker([p.lat, p.lon], {keyboard: false, title: p.n,
      icon: L.divIcon({className: 'vfrpt k' + p.k + (p.mio ? ' mio' : ''), html: `<i></i><span>${esc(p.icao)}</span>`, iconSize: [16, 16], iconAnchor: [8, 10]})})
    .on('click', () => add(p))));
  vfrLayer.addTo(map);
  zoomCls();
}
function zoomCls() { const z = CV().map.getZoom(), c = CV().map.getContainer().classList; c.toggle('vfrz8', z >= 8); c.toggle('vfrlbl', z >= 9); c.toggle('vfrlbl2', z >= 11); }
CV().map.on('zoomend', zoomCls);
function save() {
  alts = Array.from({length: Math.max(0, pts.length - 1)}, (_, i) => alts[i] ?? null);
  localStorage.setItem('pistalibre-ruta', JSON.stringify(pts.map(p => p.id)));
  localStorage.setItem('pistalibre-ruta-alts', JSON.stringify(alts));
  CV().perfil?.refresh();
  CV().notam?.refresh();
}
// viento previsto a la altitud y la hora de cada tramo (vientos.js)
const legMin = (tw, i) => tw[i] ? (tw[i][1] - tw[i][0]) / 60000 : null;
const totMin = tw => tw.length ? (tw[tw.length - 1][1] - tw[0][0]) / 60000 : 0;
function windHtml(i, nm) {
  const V = CV().vientos;
  if (!V) return '';
  const w = V.leg(i);
  if (!w) return `<div class="rwind off">Viento a ${legAlt(i).toLocaleString('es-ES')} ft: ${V.busy ? 'cargando la previsión…' : V.failed ? 'no se pudo descargar la previsión.' : 'sin previsión para esa hora.'}</div>`;
  const comp = `${w.head >= 0 ? 'de cara' : 'de cola'} ${Math.abs(w.head)} kt, cruzado ${Math.abs(w.cross)} kt ${w.cross >= 0 ? 'de la derecha' : 'de la izquierda'}`;
  return `<div class="rwind${w.kt >= 25 ? ' strong' : ''}">Viento a ${legAlt(i).toLocaleString('es-ES')} ft: <b>${V.p3(w.dir)}°/${w.kt} kt</b> (${comp}) · rumbo a seguir <b>${V.p3(w.hdg)}°</b> (${w.wca >= 0 ? '+' : ''}${w.wca}°) · velocidad suelo <b>${w.gs} kt</b></div>${mejorHtml(i, nm)}`;
}
// altitud recomendada del tramo i: prueba de 500 en 500 ft las altitudes practicables (a 1000 ft o más sobre el relieve del
// tramo, desde 1500 hasta 9500 ft, y sin entrar en espacios aéreos, NOTAM o zonas en las que no entrarías a la altitud
// del tramo) y se queda con la que da menos tiempo con el viento previsto. Subir más cuesta algo (unos 20 s por 1000 ft).
// Solo se propone si se gana al menos 2 min (y un 5 %) y el tramo tiene 10 NM o más.
const mejorCache = new Map();
function mejorAlt(i, nm) {
  const V = CV().vientos, info = CV().perfil?.tramoInfo?.(i), cur = legAlt(i), w0 = V?.leg(i);
  if (!w0 || !info || w0.gs <= 0 || nm < 10) return null;
  const k = [pts[i]?.id, pts[i + 1]?.id, cur, w0.gs, w0.t, info.terr, info.sp.size].join('|'), c = mejorCache.get(i);
  if (c && c.k === k) return c.r;
  const dentro = H => { const out = []; for (const [it, x] of info.sp) if (x.lo <= H + 1 && H < x.hi) out.push(it); return out; };
  const ya = new Set(dentro(cur)), minA = Math.max(1500, Math.ceil(((info.terr ?? 0) + 1000) / 500) * 500);
  const t0 = nm / w0.gs * 60; let best = null;
  for (let H = minA; H <= 9500; H += 500) {
    if (H === cur || dentro(H).some(it => !ya.has(it))) continue;
    const w = V.leg(i, null, H); if (!w || w.gs <= 0) continue;
    const t = nm / w.gs * 60 + Math.max(0, H - cur) / 1000 * 0.33;
    if (!best || t < best.t) best = {H, t, w};
  }
  const r = best && t0 - best.t >= Math.max(2, t0 * 0.05) ? {...best, gana: t0 - best.t, cur, w0, real: info.real} : null;
  mejorCache.set(i, {k, r});
  return r;
}
function mejorHtml(i, nm) {
  const m = mejorAlt(i, nm), V = CV().vientos; if (!m) return '';
  const c = m.w.head >= 0 ? `de cara ${m.w.head} kt` : `de cola ${-m.w.head} kt`;
  return `<div class="rmejor">💡 A <b>${m.H.toLocaleString('es-ES')} ft</b> el viento va mejor: ${V.p3(m.w.dir)}°/${m.w.kt} kt (${c}), velocidad suelo <b>${CV().uv.txt(m.w.gs)}</b> (a ${m.cur.toLocaleString('es-ES')} ft, ${m.w0.gs} kt)
    → <b>${Math.round(m.gana)} min menos</b> en este tramo. <button type="button" class="btn small" data-ralt="${i}" data-v="${m.H}">Usar ${m.H.toLocaleString('es-ES')} ft</button>
    <small>A 1000 ft o más sobre el relieve${m.real ? '' : ' (aproximado)'} y sin entrar en más espacios aéreos que a ${m.cur.toLocaleString('es-ES')} ft.</small></div>`;
}
const windTxt = (i, nm) => { const V = CV().vientos, w = V?.leg(i); return w ? `\n   Viento a ${legAlt(i)} ft: ${V.p3(w.dir)}°/${w.kt} kt (${w.head >= 0 ? 'de cara' : 'de cola'} ${Math.abs(w.head)} kt) → rumbo a seguir ${V.p3(w.hdg)}°, velocidad suelo ${w.gs} kt` : ''; };
// METAR (explicado) de la salida, la llegada y los aeródromos de la ruta
function metarRouteHtml() {
  const M = CV().metar;
  if (!M || pts.length < 2) return '';
  if (!M.loaded) return '<div class="rmetar"><b>Tiempo (METAR)</b> <span class="rhint">cargando…</span></div>';
  const st = M.routeStations(pts);
  if (!st.length) return '<div class="rmetar"><b>Tiempo (METAR)</b> <span class="rhint">ninguna estación METAR reciente cerca de los puntos de la ruta.</span></div>';
  return `<div class="rmetar"><b>Tiempo (METAR explicado)</b>${st.map(x => `<details class="rwx"><summary><b>${esc(x.role)}: ${esc(x.m.id)}</b>${x.d ? ` <small>(a ${Math.round(x.d)} km de ${esc(name(x.p))})</small>` : ''}
    ${x.m.cat ? `<span class="cat ${esc(x.m.cat)}">${esc(x.m.cat)}</span>` : ''} <small>${esc(M.ago(x.m.t))}</small>
    <span class="rwxs">${esc(M.CATX[x.m.cat] || '')}</span></summary>${M.metarHtml(x.m)}${x.m.taf ? M.tafHtml(x.m.taf) : ''}</details>`).join('')}</div>`;
}
// TAF de la llegada a la hora prevista de aterrizaje
const WARN = /cumulonimbos|Tormenta|No apto|Techo bajo|muy reducida|fuerte|reducida|Cielo invisible/;
function etaTaf() {
  const M = CV().metar, W = window.WXDEC;
  if (!M?.loaded || !W || pts.length < 2) return null;
  const x = M.routeStations(pts).find(s => s.role === 'Llegada');
  if (!x) return null;
  const tw = legTimes(), eta = tw[tw.length - 1][1];
  if (!x.m.taf) return {x, eta, none: true};
  const r = W.tafAt(x.m.taf, eta);
  if (!r) return {x, eta, none: true};
  const bad = !r.out && r.lines.some(l => WARN.test(l)), worse = !r.out && r.extra.some(e => e.lines.some(l => WARN.test(l)));
  const verdict = r.out ? '' : bad ? 'Se prevé mal tiempo para VFR a tu llegada.' : worse ? 'En general bien para VFR, pero a ratos puede empeorar (ver «A ratos»).' : 'Buen tiempo previsto para VFR a tu llegada.';
  return {x, eta, r, bad, worse, verdict};
}
function etaTafHtml() {
  const t = etaTaf();
  if (!t) return '';
  const head = `<b>Previsión (TAF) a tu llegada</b> a ${esc(t.x.m.id)}${t.x.d ? ` <small>(a ${Math.round(t.x.d)} km de ${esc(name(t.x.p))})</small>` : ''}: <b>${loc(t.eta)}</b> hora local (${utc(t.eta)} UTC)`;
  if (t.none) return `<div class="rtaf">${head}<p class="rhint">Esta estación no emite TAF.</p></div>`;
  if (t.r.out) return `<div class="rtaf">${head}<p class="rhint">El TAF no cubre tu hora de llegada. ${esc(t.r.valid)}</p></div>`;
  const li = l => `<li${WARN.test(l) ? ' class="wxwarn"' : ''}>${esc(l)}</li>`;
  return `<div class="rtaf ${t.bad ? 'bad' : t.worse ? 'meh' : 'ok'}">${head}<p class="rtafv">${esc(t.verdict)}</p>
    <ul>${t.r.lines.map(li).join('')}</ul>${t.r.changing ? `<p class="rhint">${esc(t.r.changing)}</p>` : ''}
    ${t.r.extra.map(e => `<p class="wxper tmp"><b>${esc(e.title)}:</b></p><ul>${e.lines.map(li).join('')}</ul>`).join('')}
    <p class="rhint">${esc(t.r.valid)} ${esc(t.r.issued)} Cambia la hora en «Salida» y la previsión se ajusta.</p></div>`;
}
CV().onMetar = () => { if (CV().routeMode) render(); };
// NOTAM con zona que tocan el tramo (pasillo de 2 NM)
function notamHtml(a, b, w) {
  const N = CV().notam;
  if (!N?.on) return '';
  if (!N.loaded) return N.failed ? '<div class="rntm off">No se pudieron descargar los NOTAM de ENAIRE.</div>' : '<div class="rntm off">Cargando NOTAM…</div>';
  const l = N.forLeg(a, b, true, w), on = l.filter(it => N.state(it, w) !== 'off'), off = l.filter(it => N.state(it, w) === 'off');
  // ENAIRE solo da los NOTAM de España: si el tramo pasa por Portugal o Francia, se avisa
  const paises = CV().paisAt ? new Set(Array.from({length: 11}, (_, k) => CV().paisAt(a.lat + (b.lat - a.lat) * k / 10, a.lon + (b.lon - a.lon) * k / 10))) : new Set();
  const pt = (paises.has('PT') ? '<div class="rntm pt">Este tramo pasa por <b>Portugal</b>: sus NOTAM no salen aquí (solo los de ENAIRE). Consúltalos en NAV Portugal (ais.nav.pt).</div>' : '')
    + (paises.has('FR') ? '<div class="rntm pt">Este tramo pasa por <b>Francia</b>: sus NOTAM no salen aquí (solo los de ENAIRE). Consúltalos en SOFIA Briefing (sofia-briefing.aviation-civile.gouv.fr) y revisa los SUP AIP del SIA.</div>' : '');
  if (!l.length) return pt || '<div class="rntm ok">Sin NOTAM de zona en este tramo.</div>';
  const row = it => `<span class="${N.state(it, w)}" title="${esc(N.when(it))}"><b>${esc(it.id)}</b> ${esc(it.n.replace(/^NOTAM \S+ ?/, ''))} ${esc(it.lo)}–${esc(it.hi)} · <i>${esc(N.now(it, w))}</i></span>`;
  return `<div class="rntm">${on.length ? `NOTAM: ${on.map(row).join('')}` : 'Ningún NOTAM activo a tu paso por este tramo.'}${off.length
    ? `<details><summary>${off.length} fuera de horario a tu paso</summary>${off.map(row).join('')}</details>` : ''}</div>${pt}`;
}

// ---------- puntos de usuario: vértices movidos a mano o tramos partidos en el perfil ----------
function userPt(lat, lon) {
  lat = +(+lat).toFixed(5); lon = +(+lon).toFixed(5);
  const p = {id: `usr:${lat},${lon}`, usr: true, lat, lon, elev: null, n: 'Punto de usuario'};
  // se llama P y su número en la ruta (P2, P5…)
  Object.defineProperty(p, 'icao', {enumerable: true, get() { const k = pts.indexOf(p); return `P${k >= 0 ? k + 1 : ''}`; }});
  return p;
}
const ptFromId = id => CV().byId[id] || vfrById[id] || (String(id).startsWith('usr:') ? userPt(...String(id).slice(4).split(',')) : String(id).startsWith('vfr:MIO:') && vfr ? userPt(...String(id).split(':').at(-1).split(',')) : null);
// al soltar un vértice cerca (14 px) de un aeródromo o punto VFR, se engancha a él
// (los aeródromos ganan a los puntos VFR que estén casi igual de cerca: a un punto VFR hay que acercarse más)
function snapCand(ll) {
  const map = CV().map, p = map.latLngToContainerPoint(ll), R = 20;
  let best = null, bd = R;
  for (const a of [...CV().all, ...(CV().routeMode ? Object.values(vfrById) : [])]) {
    if (Math.abs(a.lat - ll.lat) > 0.5 || Math.abs(a.lon - ll.lng) > 0.7) continue;
    const d = p.distanceTo(map.latLngToContainerPoint([a.lat, a.lon])) + (a.vfr ? 8 : 0);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}
function snap(ll) { return snapCand(ll) || userPt(ll.lat, ll.lng); }
// mientras arrastras un punto: dónde lo vas a soltar (la posición del ratón, no la del marcador, que va un poco
// por detrás) y un aro naranja con el nombre del aeródromo o punto VFR al que se va a enganchar
let iman = null, agarre = null;
function dondeSuelta(m) {
  const map = CV().map, u = CV().puntero;
  if (!u || !agarre || Date.now() - u.t > 3000) return m.getLatLng();
  const r = map.getContainer().getBoundingClientRect();
  return map.containerPointToLatLng(L.point(u.x - r.left + agarre.x, u.y - r.top + agarre.y));
}
function empiezaArrastre(m) {
  const map = CV().map, u = CV().pulsado, r = map.getContainer().getBoundingClientRect(), mp = map.latLngToContainerPoint(m.getLatLng());   // donde se pulsó (aún sin mover)
  agarre = u ? {x: mp.x - (u.x - r.left), y: mp.y - (u.y - r.top)} : null;
}
function marcaIman(ll) {
  const map = CV().map, a = snapCand(ll);
  if (!a) { iman?.remove(); iman = null; return; }
  if (!iman) iman = L.circleMarker([a.lat, a.lon], {radius: 13, color: '#f97316', weight: 3, fill: false, interactive: false, pane: 'rutalbl'})
    .bindTooltip('', {permanent: true, direction: 'right', offset: [12, 0], className: 'imantip'}).addTo(map);
  iman.setLatLng([a.lat, a.lon]).setTooltipContent(`→ ${esc(name(a))}`);
}
function finArrastre() { iman?.remove(); iman = null; agarre = null; }

// línea y vértices de la ruta en el mapa: los vértices se arrastran; el círculo pequeño de en medio de
// cada tramo, al arrastrarlo, mete un punto nuevo
// ---------- manga de viento en el aeródromo de destino ----------
// El viento en el destino: el del METAR si llegas en menos de una hora; si no, el previsto a la hora de llegada
// (viento a 10 m de Open-Meteo); en el simulador con viento manual, ese. La manga apunta hacia donde sopla el viento
// y se llena por franjas (cada una, unos 3 kt: llena del todo con 15 kt o más).
let mangaSig = '', mangaDe = '';
// la manga va dentro del cartel con el nombre del aeródromo de destino (dibujo y viento: alternos.js), con la pista
// que usarías y el viento cruzado (verde, ámbar o rojo según tu límite)
let destM = null, destBase = '';
async function manga() {
  const b = pts.at(-1), A = CV().alternos;
  if (pts.length < 2 || !esCampo(b) || !destM || !A) { if (!destM) mangaSig = ''; return; }
  // hora de llegada: en vuelo, desde tu posición; sin volar, la de la ruta
  const ahora = CV().ahora?.() ?? Date.now(), g = CV().gpsPos;
  const eta = g && g.gs > 20 && document.body.classList.contains('vuelo') ? ahora + distNm(g, b) / g.gs * 3600e3 : legTimes().at(-1)?.[1] ?? ahora;
  const w = await A.viento(b, eta);
  if (pts.at(-1) !== b || !destM) return;                        // la ruta cambió mientras tanto
  const ev = A.evalua(b, w);
  const html = `<span class="manga m-${w ? ev.nivel : 'nd'}${w ? '' : ' sin'}" title="${w ? '' : esc(CV().vientos?.estado?.() || 'cargando la previsión…')}">${w ? A.mangaSvg(w, 44, ev.nivel) : ''}
    <span><b>${esc(A.vTxt(w))}</b><small>${w ? esc(w.src) : 'sin METAR ni previsión aún'}</small>${w && ev.txt ? `<small class="mrw n-${ev.nivel}">${esc(ev.txt[0].toUpperCase() + ev.txt.slice(1))}</small>` : ''}</span></span>`;
  if (html === mangaSig) return;
  mangaSig = html;
  destM.setTooltipContent(destBase + html);
}
setInterval(() => { if (pts.length >= 2) manga(); }, 10e3);
// la ruta se ve siempre que exista (editándola o no), salvo que la ocultes con «👁 Ocultar» en el cartel de la ruta;
// editándola o con la ruta activada en vuelo, se ve siempre
const VERKEY = 'pistalibre-ruta-ver';
const rutaVisible = () => CV().routeMode || CV().rutaActiva?.() != null || localStorage.getItem(VERKEY) !== '0';
// lo grandes que son los carteles de la ruta, según lo que miden sus tramos en la pantalla: la ruta manda, y los carteles se adaptan a ella
// (0: solo el código en los extremos; 1: el código y, en el destino, el viento; 2: también el nombre; 3: todo)
function nivelRotulos(map) {
  let t = 0; for (let i = 1; i < pts.length; i++) t += map.latLngToContainerPoint([pts[i - 1].lat, pts[i - 1].lon]).distanceTo(map.latLngToContainerPoint([pts[i].lat, pts[i].lon]));
  const m = pts.length > 1 ? t / (pts.length - 1) : 999, n = m < 90 ? 0 : m < 240 ? 1 : m < 420 ? 2 : 3;
  for (let i = 0; i < 4; i++) map.getContainer().classList.toggle('rt' + i, i === n);
}
function drawMap() {
  const map = CV().map; nivelRotulos(map);
  if (sel != null && (sel >= pts.length || !CV().edMapa())) sel = null;
  if (meter != null && (meter >= pts.length || !CV().edMapa())) meter = null;
  const mouse = raton();
  line?.remove(); dots?.remove(); line = dots = null;
  estado(); CV().pintaNombres?.(); manga(); CV().alternos?.pinta();
  if (!pts.length || !rutaVisible()) { flechasL?.remove(); flechasL = null; return; }
  const ll = pts.map(p => [p.lat, p.lon]);
  // ruta activada (modo vuelo): línea continua y más gruesa; sin activar, discontinua
  const act = CV().rutaActiva?.() != null;
  line = L.polyline(ll, {color: '#d6007e', weight: act ? 5 : 4, opacity: 0.85, dashArray: act ? null : '10 6', interactive: false, renderer: rend, pane: 'ruta'}).addTo(map);
  const edit = CV().edMapa();   // (en modo vuelo, los puntos no se tocan desde el mapa)
  const live = (i, latlng, insert) => { const t = ll.slice(); insert ? t.splice(i, 0, latlng) : (t[i] = latlng); line.setLatLngs(t); };
  destM = null;
  const dk = pts.length >= 2 ? `${pts.at(-1).lat},${pts.at(-1).lon}` : ''; if (dk !== mangaDe) { mangaDe = dk; mangaSig = ''; }
  const ms = pts.map((p, i) => {
    const m = L.marker([p.lat, p.lon], {interactive: edit && mouse, draggable: edit && mouse, keyboard: false, autoPan: true,
      title: edit ? `${name(p)}: mantén pulsado para mover o eliminar (o arrástralo)` : '', icon: L.divIcon({className: 'rnum' + (p.usr ? ' usr' : '') + (cerrada() && (!i || i === pts.length - 1) ? ' cerr' : '') + (edit && i === sel ? ' sel' : ''), html: cerrada() && (!i || i === pts.length - 1) ? `1·${pts.length}` : `${i + 1}`, iconSize: cerrada() && (!i || i === pts.length - 1) ? [34, 22] : [22, 22]})});
    const et = etiqueta(p);
    const base = et ? (p.icao && corto(p) !== p.icao ? `<b>${esc(p.icao)}</b><small>${esc(corto(p))}</small>` : `<b>${esc(et)}</b>`) : '';
    const dest = i === pts.length - 1 && pts.length >= 2 && esCampo(p);
    if (dest) { destM = m; destBase = base; }
    // el cartel, al lado contrario de por donde llega y sale la ruta (que nunca tape la línea)
    let dx = 0; for (const q of [pts[i - 1], pts[i + 1]]) if (q) { const ex = (q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180); dx += ex / (Math.hypot(ex, q.lat - p.lat) || 1); }
    const izq = dx > 0.2;
    if (et) m.bindTooltip(base + (dest ? mangaSig : ''), {permanent: true, direction: izq ? 'left' : 'right', offset: [izq ? -11 : 11, 0], className: 'rnomtip' + (dest ? ' dest' : i ? ' medio' : ''), opacity: 1, interactive: false});
    m.on('dragstart', () => { sel = null; CV().map.closePopup(); m.closeTooltip(); empiezaArrastre(m); });
    m.on('drag', e => { live(i, e.target.getLatLng()); marcaIman(dondeSuelta(m)); });
    m.on('dragend', () => { const ll = dondeSuelta(m); finArrastre(); const cc = cerrada() && (i === 0 || i === pts.length - 1); pts[i] = snap(ll); if (cc) pts[0] = pts[pts.length - 1] = pts[i]; save(); render(); if (!pts[i].usr) CV().toast(`Punto ${i + 1}: ${name(pts[i])}`); });
    return m;
  });
  if (edit) for (let i = 1; i < pts.length; i++) {
    const a = map.latLngToContainerPoint(ll[i - 1]), b = map.latLngToContainerPoint(ll[i]);
    if (a.distanceTo(b) < 70) continue;
    const m = L.marker([(pts[i - 1].lat + pts[i].lat) / 2, (pts[i - 1].lon + pts[i].lon) / 2], {interactive: mouse, draggable: mouse, keyboard: false, autoPan: true,
      title: 'Mantén pulsado (o arrástralo) para meter un punto en este tramo', icon: L.divIcon({className: 'rmid' + (meter === i ? ' sel' : ''), iconSize: [14, 14]})});
    m.on('dragstart', () => empiezaArrastre(m));
    m.on('drag', e => { live(i, e.target.getLatLng(), true); marcaIman(dondeSuelta(m)); });
    m.on('dragend', () => { const ll = dondeSuelta(m); finArrastre(); pts.splice(i, 0, snap(ll)); alts.splice(i, 0, alts[i - 1] ?? null); save(); render(); });
    ms.push(m);
  }
  ms.push(...rotulos(map));
  dots = L.layerGroup(ms).addTo(map);
  flechas();
}
// flechas de viento sobre la ruta: el viento previsto a la altitud de cada tramo y a la hora a la que pasas, cada ~100 px
// (sin tapar el rótulo del centro del tramo). Apuntan hacia donde sopla; verde si te empuja, rojo si te frena, gris cruzado.
const vMapaOn = () => localStorage.getItem('pistalibre-mapa-viento') !== '0';
let flechasL = null;
// rótulos de los tramos y flechas de viento: dependen del zoom (se ponen según los píxeles de cada tramo), así que se
// calculan para cada mapa (el principal y la planta del simulador, que tiene su propio zoom). Llevan «porZoom» para que
// la planta no los copie del principal.
function rotulos(map) {
  const ms = [], ll = pts.map(p => [p.lat, p.lon]);
  // en cada tramo, sobre la línea: rumbo verdadero y altitud, girados en el sentido del tramo
  for (let i = 1; i < pts.length; i++) {
    const a = map.latLngToContainerPoint(ll[i - 1]), b = map.latLngToContainerPoint(ll[i]);
    const px = a.distanceTo(b); if (px < 125) continue;      // si no cabe entre los dos puntos, no se pone; el viento, solo si cabe su línea
    let ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const flip = ang > 90 || ang < -90;
    if (flip) ang += 180;
    const crs = String(Math.round(course(pts[i - 1], pts[i])) % 360).padStart(3, '0'), alt = legAlt(i - 1).toLocaleString('es-ES');
    const w = CV().vientos?.leg(i - 1), V = CV().vientos;
    const txt = `${flip ? '◀ ' : ''}${crs}° · ${alt} ft${flip ? '' : ' ▶'}${w && px > 270 ? `<br><small>viento ${V.p3(w.dir)}°/${w.kt} kt · GS ${CV().uv.txt(w.gs)}</small>` : ''}`;
    ms.push(L.marker([(pts[i - 1].lat + pts[i].lat) / 2, (pts[i - 1].lon + pts[i].lon) / 2], {interactive: false, keyboard: false, pane: 'rutalbl', porZoom: true,
      icon: L.divIcon({className: 'rlegl', iconSize: [0, 0], html: `<span style="transform:translate(-50%,-50%) rotate(${ang.toFixed(1)}deg) translateY(calc(-50% - 9px))">${txt}</span>`})}));
  }
  return ms;
}
function flechasDe(map) {
  const V = CV().vientos, ms = [];
  if (!vMapaOn() || pts.length < 2 || !V?.en) return ms;
  const tw = legTimes();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = map.latLngToContainerPoint([pts[i].lat, pts[i].lon]), b = map.latLngToContainerPoint([pts[i + 1].lat, pts[i + 1].lon]);
    const px = a.distanceTo(b), n = Math.min(40, Math.floor(px / 100)); if (n < 1 || !tw[i]) continue;
    const trk = course(pts[i], pts[i + 1]), ft = legAlt(i);
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, d = f * px;
      if (Math.abs(d - px / 2) < (px >= 110 ? 95 : 0) || d < 30 || px - d < 30) continue;    // el rótulo del tramo y los puntos
      const w = V.en(i, f, tw[i][0] + (tw[i][1] - tw[i][0]) * f, ft); if (!w) continue;
      const cara = Math.round(w.kt * Math.cos((w.dir - trk) * Math.PI / 180)), cls = w.kt < 3 ? 'vc' : cara >= 5 ? 'vh' : cara <= -5 ? 'vt' : 'vx';
      const L2 = 8 + Math.min(w.kt, 40) / 40 * 6;
      const svg = w.kt < 3 ? '<circle r="3"/>' : `<g transform="rotate(${(w.dir + 180 - 90) % 360})"><line x1="${-L2}" x2="${L2 - 4}"/><path d="M${L2} 0L${L2 - 7} -4.5L${L2 - 7} 4.5Z"/></g>`;
      ms.push(L.marker([pts[i].lat + (pts[i + 1].lat - pts[i].lat) * f, pts[i].lon + (pts[i + 1].lon - pts[i].lon) * f], {interactive: false, keyboard: false, pane: 'rutalbl', porZoom: true,
        icon: L.divIcon({className: 'rvflecha ' + cls, iconSize: [0, 0], html: `<svg viewBox="-20 -20 40 40" width="40" height="40"><circle class="rvf" r="15"/>${svg}</svg><b>${w.kt}</b>`})}));
    }
  }
  return ms;
}
function flechas() {
  flechasL?.remove(); flechasL = null;
  const ms = flechasDe(CV().map);
  if (ms.length) flechasL = L.layerGroup(ms).addTo(CV().map);
}
// para otro mapa (la planta): los rótulos y las flechas de la ruta a su zoom
const porZoom = map => (nivelRotulos(map), pts.length > 1 && rutaVisible() ? [...rotulos(map), ...flechasDe(map)] : []);
CV().map.on('zoomend', () => { if (CV().routeMode || pts.length > 1) drawMap(); });

function render() {
  CV().vientos?.ensure();
  // la ruta entra en Francia: se descargan sus espacios aéreos, puntos VFR y campos (aunque no esté activada en Filtros)
  if (CV().loadPais && !CV().paisCargado('FR') && pts.some((p, i) => i && CV().paisAt?.((p.lat + pts[i - 1].lat) / 2, (p.lon + pts[i - 1].lon) / 2) === 'FR'
    || CV().paisAt?.(p.lat, p.lon) === 'FR')) CV().loadPais('FR');
  drawMap();
  if (!panel) return;
  fit();
  const kt = speed(), alt = cruise();
  const E = CV().espacios;
  if (pts.length > 1 && E?.ensure && !E.ready) { E.ready = true; Promise.resolve(E.ensure()).then(() => render()); }
  const ins = pts.length > 1 && CV().perfil ? CV().perfil.inside(pts, legAlt, kt) : null;
  let tot = 0, rows = '';
  const tw = legTimes();
  const di = panel.querySelector('.rdep');
  if (document.activeElement !== di) di.value = localInput(dep());
  panel.querySelector('.rnow').hidden = depMs == null;
  panel.querySelector('.rdepnote').textContent = depMs == null ? '(ahora)' : '';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = distNm(a, b), t = legMin(tw, i - 1) ?? d / kt * 60, bird = legBirds(a, b);
    tot += d;
    rows += `<li><div class="rleg"><b>${esc(name(a))} → ${esc(name(b))}</b>
      <span>${d.toFixed(0)} NM · ${String(Math.round(course(a, b)) % 360).padStart(3, '0')}° · ${hhmm(t)}${alts[i - 1] != null ? ` · <b>${alts[i - 1].toLocaleString('es')} ft</b>` : ''}</span></div>
      <div class="rpass">Pasas ${pass(tw[i - 1])}</div>${windHtml(i - 1, d)}
      ${bird ? `<div class="rbird r${bird.rank}">${bird.html}</div>` : ''}${espHtml(a, b)}${altHtml(ins?.legs[i - 1], i - 1)}${notamHtml(a, b, tw[i - 1])}</li>`;
  }
  const when = CV().capas?.on.conv ? CV().capas.whenText() : '';
  panel.querySelector('.redbtn').setAttribute('aria-pressed', editing);
  // la lista de edición no se rehace si no ha cambiado: si se cambiara el botón justo bajo el dedo (al llegar el viento,
  // el METAR o los NOTAM), el toque se perdería
  const rb = panel.querySelector('.rbody'), viejos = [...rb.querySelectorAll('.redit, .rinsbar')];
  rb.innerHTML = editing && pts.length ? `<p class="rhint">Cambia el orden (↑ ↓), quita puntos (✕) o mete puntos nuevos en medio (＋ y luego mantén pulsado en el mapa).</p>${editHtml()}`
    : pts.length < 2
    ? `<p class="rhint">${pts.length ? `Salida: <b>${esc(pts[0].n)}</b>. ` : ''}Haz clic en los aeródromos del mapa, en orden, para añadirlos a la ruta. Los triángulos <span class="vfrkey"></span> son puntos de notificación VFR de ENAIRE (lleno: obligatorio; hueco: a petición; verde: de ruta VFR; círculo: de referencia): también se pueden añadir. El botón «Puntos VFR» los oculta o los muestra.</p>`
    : `<ol class="rlegs">${rows}</ol>
      <p class="rtot">Total: <b>${tot.toFixed(0)} NM</b> · <b>${hhmm(totMin(tw))}</b> (${perfTxt()}) · ${alts.some(v => v != null) ? `altitudes <b>${pts.slice(1).map((_, i) => legAlt(i).toLocaleString('es')).join(' / ')} ft</b>` : `crucero <b>${alt.toLocaleString('es')} ft</b>`}${pts.length > 2 ? ` · ${pts.length - 1} tramos` : ''}</p>
      ${ins?.clr && ins.clr.c < 500 ? `<p class="rwarn">¡Ojo! Pasas a ${Math.round(ins.clr.c).toLocaleString('es')} ft del relieve${ins.real ? '' : ' (relieve aproximado)'} a ${ins.clr.d.toFixed(0)} NM: sube ese tramo.</p>` : ''}
      ${etaTafHtml()}
      ${metarRouteHtml()}
      <p class="rnote">«Entras en»: a la altitud de cada tramo (cámbiala en «Perfil vertical»), con subida y bajada a 500 ft/min${ins && !ins.real ? ' y el relieve aproximado (abre «Perfil vertical» para cargar el real)' : ''}.</p>
      ${when ? `<p class="rnote">Buitres según la hora elegida en el panel de buitres: ${esc(when)}.</p>` : ''}
      <p class="rnote">Rumbo verdadero y distancia ortodrómica, sin viento. Activa «Buitres» o «Altura de los buitres» para ver el riesgo por tramo, y los espacios aéreos en Filtros para ver cuáles cruza.</p>`;
  for (const v of viejos) { const n = rb.querySelector('.' + v.classList[0]); if (n && n.outerHTML === v.outerHTML) n.replaceWith(v); }
  panel.querySelector('.rsum').innerHTML = pts.length > 1 ? `${tot.toFixed(0)} NM · <span class="rlar">llegada</span><span class="rcor">lleg.</span> ${loc(tw[tw.length - 1][1])}` : pts.length ? 'Añade otro punto' : 'Mantén pulsado un campo';
  panel.querySelector('.rund2').disabled = !pts.length;
  for (const b of panel.querySelectorAll('.racts button:not(.rclose):not(.rvfrp):not(.rntmb):not(.rradio)')) b.disabled = !pts.length;
  { const b = panel.querySelector('.rcierra'); b.disabled = !cerrada() && !cerrable(); b.textContent = cerrada() ? '↪ Abrir ruta' : '↩ Cerrar ruta'; b.title = cerrada() ? 'Quitar la vuelta al punto de salida' : 'Volver al punto de salida: la ruta acaba donde empieza'; }
  panel.querySelector('.rgpx').disabled =  panel.querySelector('.rsd').disabled = panel.querySelector('.rfpl').disabled = panel.querySelector('.rcopy').disabled = pts.length < 2;
}

// Editando la ruta (todo con pulsación larga): un punto de la ruta abre su tarjeta (mover, meter después, eliminar);
// «Mover» deja el punto seleccionado y la siguiente pulsación larga lo lleva allí. El circulito de en medio de un
// tramo deja preparado meter un punto en ese tramo. Con ratón, además, se pueden arrastrar.
let sel = null, meter = null;
const raton = () => matchMedia('(pointer: fine)').matches;
function tarjeta(i) {
  const p = pts[i]; if (!p) return;
  const b = (a, t, c = '') => `<button type="button" data-acc="${a}"${c ? ` class="${c}"` : ''}>${t}</button>`;
  const html = `<div class="wpacc"><b>${i + 1}. ${esc(name(p))}</b><small>${esc(p.n)}</small>
    <div class="wpbtn">${sel === i ? b('nomover', 'Dejar de mover') : b('mover', '✥ Mover')}${b('ins', '＋ Meter después')}${!i && cerrable() ? b('cierra', '↩ Cerrar ruta (volver aquí)') : ''}${(!i || i === pts.length - 1) && cerrada() ? b('abre', '↪ Abrir ruta (no volver)') : ''}${b('del', '🗑 Eliminar', 'wpdel')}</div></div>`;
  const pop = L.popup({closeButton: true, autoPan: true, offset: [0, -6], maxWidth: 260}).setLatLng([p.lat, p.lon]).setContent(html).openOn(CV().map);
  pop.getElement()?.addEventListener('click', e => {
    const a = e.target.closest('[data-acc]')?.dataset.acc; if (!a) return;
    CV().map.closePopup(pop);
    if (a === 'mover') { sel = i; meter = null; drawMap(); CV().toast(`Mantén pulsado en el mapa donde quieras llevar ${name(p)}.`); }
    else if (a === 'nomover') { sel = null; drawMap(); }
    else if (a === 'del') { CV().tiembla?.(); edAct('del', i); }
    else if (a === 'ins') edAct('ins', i);
    else if (a === 'cierra') cierra(true);
    else if (a === 'abre') cierra(false);
  });
}
function selecciona(i) { tarjeta(i); }
// ruta cerrada: acaba en el mismo punto del que sale (vuelta al campo de salida)
const cerrada = () => pts.length >= 3 && pts[0].id === pts[pts.length - 1].id;
const cerrable = () => pts.length >= 2 && pts[0].id !== pts[pts.length - 1].id;
function cierra(v) {
  if (v ? !cerrable() : !cerrada()) return;
  sel = meter = insAt = null;
  if (v) pts.push(pts[0]); else pts.pop();
  save(); render();
  CV().toast(v ? `Ruta cerrada: vuelve a ${name(pts[0])}. Los puntos que añadas irán antes de la vuelta.` : `Ruta abierta: ahora acaba en ${name(pts[pts.length - 1])}.`, 3500);
}
function mueve(i, a) {
  sel = null;
  if (pts[i - 1]?.id === a.id || pts[i + 1]?.id === a.id) { drawMap(); return CV().toast(`${a.n} ya está junto a ese punto de la ruta.`); }
  const cc = cerrada() && (i === 0 || i === pts.length - 1);
  pts[i] = a; if (cc) pts[0] = pts[pts.length - 1] = a;   // la salida de una ruta cerrada también es la llegada
  save(); render();
  CV().toast(`Punto ${i + 1} movido a ${name(a)}`);
}
CV().rutaAccion = () => sel != null && pts[sel] ? `Mantén pulsado donde quieras llevar ${name(pts[sel])} (o mantén pulsado sobre él para dejar de moverlo).`
  : meter != null && pts[meter] ? `Mantén pulsado donde quieras el nuevo punto entre ${name(pts[meter - 1])} y ${name(pts[meter])}.` : null;
function add(a) {
  if (sel != null && pts[sel]) return mueve(sel, a);
  if (meter != null && pts[meter]) {             // punto nuevo en el tramo elegido con su circulito
    const k = meter; meter = null;
    if (pts[k - 1]?.id === a.id || pts[k]?.id === a.id) { drawMap(); return CV().toast(`${a.n} ya está en ese tramo.`); }
    pts.splice(k, 0, a); alts.splice(k, 0, alts[k - 1] ?? null); save(); render();
    return CV().toast(`${name(a)} metido entre ${name(pts[k - 1])} y ${name(pts[k + 1])}`);
  }
  if (insAt != null) {               // insertando en medio de la ruta
    if (pts[insAt - 1]?.id === a.id || pts[insAt]?.id === a.id) return CV().toast(`${a.n} ya está junto a ese hueco de la ruta.`);
    pts.splice(insAt, 0, a); alts.splice(insAt, 0, alts[insAt - 1] ?? null);   // el tramo partido conserva su altitud
    insAt++; save(); render(); return;
  }
  if (cerrada()) {                     // ruta cerrada: los puntos nuevos, antes de la vuelta a la salida
    const k = pts.length - 1; if (pts[k - 1].id === a.id || pts[k].id === a.id) return CV().toast(`${a.n} ya está al final de la ruta.`);
    pts.splice(k, 0, a); alts.splice(k, 0, alts[k - 1] ?? null); save(); render();
    return CV().toast(`${name(a)} añadido antes de volver a ${name(pts[0])}`);
  }
  if (pts.length && pts[pts.length - 1].id === a.id) return CV().toast(`${a.n} ya es el último punto de la ruta.`);
  pts.push(a); save(); render();
  if (!a.usr) CV().toast(`Añadido a la ruta: ${name(a)}${a.n && a.n !== name(a) ? ` · ${a.n}` : ''}`);
}

// ---------- editar una ruta ya creada: quitar, mover e insertar puntos ----------
let insAt = null, editing = false;
function edAct(act, k) {
  sel = null; meter = null;
  if (act === 'del') {
    CV().toast(`${name(pts[k])} quitado de la ruta`);
    pts.splice(k, 1);
    if (k === 0) alts.shift(); else alts.splice(k, 1);          // se juntan dos tramos: queda la altitud del primero
    if (insAt != null && insAt > k) insAt--;
  } else if (act === 'up' || act === 'down') {
    const j = act === 'up' ? k - 1 : k + 1;
    if (j < 0 || j >= pts.length) return;
    [pts[k], pts[j]] = [pts[j], pts[k]];
  } else if (act === 'ins') {
    insAt = k + 1; editing = true;
    CV().toast(`Mantén pulsado en el mapa sobre los aeródromos o puntos VFR que quieras meter después de ${name(pts[k])}.`);
  } else if (act === 'fin') insAt = null;
  if (!CV().edMapa()) insAt = null;   // en vuelo no se meten puntos tocando el mapa
  if (insAt != null && (insAt < 1 || insAt > pts.length)) insAt = null;
  save(); render();
}
// lista editable de puntos (la usan el panel y el perfil vertical)
function editHtml() {
  const btn = (a, k, t, lbl, dis) => `<button type="button" data-ed="${a}" data-k="${k}" title="${t}"${dis ? ' disabled' : ''}>${lbl}</button>`;
  return `<ol class="redit">${pts.map((p, k) => `<li${insAt === k + 1 ? ' class="rins"' : ''}><span class="rpn">${esc(name(p))}<small>${esc(p.n)}</small></span>
      ${btn('up', k, 'Subir', '↑', !k)}${btn('down', k, 'Bajar', '↓', k === pts.length - 1)}${CV().edMapa() ? btn('ins', k, 'Insertar puntos después de este', '＋') : ''}${btn('del', k, 'Quitar este punto', '✕')}</li>`).join('')}</ol>
    ${insAt != null ? `<p class="rinsbar">Insertando después de <b>${esc(name(pts[insAt - 1]))}</b>: mantén pulsado en el mapa sobre aeródromos o puntos VFR (o un sitio vacío). ${btn('fin', 0, 'Terminar de insertar', 'Terminar')}</p>` : ''}`;
}

// frecuencias de un aeródromo: «TWR 118.7, GND 121.8»
const fqs = p => (p.fq || []).map(f => `${f.t || f.d || ''} ${f.f}`.trim()).join(', ');
// un punto VFR: frecuencias de su aeródromo
const pfq = p => p.vfr ? (p.obs ? `${p.obs} · ` : '') + (p.ad || []).map(c => CV().byId[c] && fqs(CV().byId[c]) ? `${c} ${fqs(CV().byId[c])}` : '').filter(Boolean).join(' · ') : fqs(p);
const wxText = () => {
  const M = CV().metar, st = M?.loaded ? M.routeStations(pts) : [];
  const t = etaTaf();
  const taf = !t ? '' : t.none ? `\nPrevisión (TAF) a tu llegada a ${t.x.m.id}: la estación no emite TAF.\n`
    : t.r.out ? `\nPrevisión (TAF) a tu llegada a ${t.x.m.id}: el TAF no cubre las ${loc(t.eta)} (${t.r.valid})\n`
    : `\nPrevisión (TAF) a tu llegada a ${t.x.m.id}, ${loc(t.eta)} local (${utc(t.eta)} UTC): ${t.verdict}\n   ${t.r.lines.join(' ')}${t.r.extra.map(e => `\n   ${e.title}: ${e.lines.join(' ')}`).join('')}\n`;
  return taf + (st.length ? `\nTiempo (METAR explicado):\n${st.map(x => `${x.role}: ${x.m.id}${x.d ? ` (a ${Math.round(x.d)} km de ${name(x.p)})` : ''}${x.m.cat ? ` · ${x.m.cat}` : ''}\n   ${M.text(x.m)}`).join('\n')}\n` : '');
};
async function text() {
  const kt = speed(), alt = cruise(), cross = await CV().espacios?.forCopy?.();
  await CV().espacios?.ensure?.();
  const ins = CV().perfil?.inside(pts, legAlt, kt);
  let tot = 0;
  const tw = legTimes();
  const legs = pts.slice(1).map((b, i) => {
    const a = pts[i], d = distNm(a, b); tot += d;
    let s = `${i + 1}. ${name(a)} → ${name(b)}: ${d.toFixed(0)} NM, rumbo ${String(Math.round(course(a, b)) % 360).padStart(3, '0')}°, ${hhmm(legMin(tw, i))}, a ${legAlt(i)} ft, pasas ${pass(tw[i])}${windTxt(i, d)}`;
    const x = cross?.(a, b);
    if (x?.length) s += '\n' + x.map(it => `   · ${it.n}${it.c ? ` (clase ${it.c})` : ''} ${it.lo}–${it.hi}: ${it.f.length ? it.f.join(', ') : 'sin frecuencia publicada'}`).join('\n');
    else if (x) s += '\n   · No cruza espacios aéreos';
    const N = CV().notam, nt = N?.on && N.loaded ? N.forLeg(a, b, true, tw[i]) : null;
    if (nt?.length) s += '\n' + nt.map(it => `   · ${it.n} ${it.lo}–${it.hi}: ${N.now(it, tw[i])} (${N.when(it)})`).join('\n');
    else if (nt) s += '\n   · Sin NOTAM de zona';
    const l = ins?.legs[i];
    if (l) s += `\n   A ${legAlt(i)} ft entras en: ${l.length ? l.map(it => `${it.n}${it.f.length ? ` (${it.f.join(', ')})` : ''}`).join('; ') : 'ninguno'}`;
    return s;
  });
  return `Ruta: ${pts.map(name).join(' – ')}\nSalida: ${loc(dep())} local (${utc(dep())} UTC)${depMs == null ? ', al copiar' : `, ${new Date(dep()).toLocaleDateString('es-ES')}`}\nAltitud de crucero: ${alts.some(v => v != null) ? pts.slice(1).map((_, i) => legAlt(i)).join(' / ') : alt} ft · ${kt} kt\n\nTramos y espacios aéreos que cruzan (frecuencia):\n${legs.join('\n')}\nTotal: ${tot.toFixed(0)} NM, ${hhmm(totMin(tw))} (${perfTxt()})\n${CV().radio?.texto?.() || ''}${wxText()}\nPuntos:\n` +
    pts.map((p, i) => `${i + 1}. ${p.n}${p.icao ? ` (${p.icao})` : ''}: ${CV().dms(p.lat, 'N', 'S')} ${CV().dms(p.lon, 'E', 'W')}${pfq(p) ? ` · ${pfq(p)}` : ''}`).join('\n') +
    '\nEspacios aéreos: openAIP, compruébalos en el AIP de ENAIRE y los NOTAM.' +
    '\n(Pista Libre: prototipo, no apto para navegación)';
}

function gpx() {
  const x = s => String(s).replace(/[<>&"']/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'}[c]));
  const title = pts.map(name).join('-');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pista Libre" xmlns="http://www.topografix.com/GPX/1/1">
<rte><name>${x(title)}</name>
${pts.map(p => `<rtept lat="${p.lat}" lon="${p.lon}"><name>${x(p.icao || p.n.slice(0, 20))}</name>${p.vfr ? '<type>VFR</type>' : ''}<desc>${x(p.n)}</desc></rtept>`).join('\n')}
</rte>
</gpx>`;
  download(body, 'application/gpx+xml', `ruta-${title.replace(/[^\w-]+/g, '_').slice(0, 60)}.gpx`);
}
// Garmin Pilot y ForeFlight (.fpl, formato «FlightPlan v1» de Garmin). Los aeródromos con OACI van como AIRPORT
// (la app usa sus propios datos); el resto (campos sin OACI, puntos VFR y de usuario), como USER WAYPOINT con sus
// coordenadas. El formato no guarda altitudes.
function fpl() {
  const x = s => String(s).replace(/[<>&"']/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'}[c]));
  const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const words = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const used = new Map(), ids = new Map();
  for (const p of pts) {
    if (ids.has(p.id)) continue;
    const apt = !p.vfr && !p.usr && /^[A-Z]{4}$/.test(p.icao || '');
    let id = apt ? p.icao : clean(p.vfr || p.usr ? p.icao : p.n).slice(0, 12) || 'WPT';
    if (!apt) { const base = id.slice(0, 10); let k = 1; while (used.has(id)) id = base + (++k); }
    used.set(id, 1);
    ids.set(p.id, {id, type: apt ? 'AIRPORT' : 'USER WAYPOINT', cc: apt ? p.icao.slice(0, 2) : '', p});
  }
  const wps = [...ids.values()];
  const rname = words(`${name(pts[0])} ${name(pts[pts.length - 1])}`).slice(0, 25) || 'RUTA';
  const body = `<?xml version="1.0" encoding="utf-8"?>
<flight-plan xmlns="http://www8.garmin.com/xmlschemas/FlightPlan/v1">
  <created>${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</created>
  <waypoint-table>
${wps.map(w => `    <waypoint>
      <identifier>${w.id}</identifier>
      <type>${w.type}</type>
      <country-code>${w.cc}</country-code>
      <lat>${w.p.lat.toFixed(6)}</lat>
      <lon>${w.p.lon.toFixed(6)}</lon>
      <comment>${x(words(w.p.n).slice(0, 25).trim())}</comment>
    </waypoint>`).join('\n')}
  </waypoint-table>
  <route>
    <route-name>${rname}</route-name>
    <flight-plan-index>1</flight-plan-index>
${pts.map(p => { const w = ids.get(p.id); return `    <route-point>
      <waypoint-identifier>${w.id}</waypoint-identifier>
      <waypoint-type>${w.type}</waypoint-type>
      <waypoint-country-code>${w.cc}</waypoint-country-code>
    </route-point>`; }).join('\n')}
  </route>
</flight-plan>
`;
  download(body, 'application/xml', `ruta-${pts.map(name).join('-').replace(/[^\w-]+/g, '_').slice(0, 60)}.fpl`);
}
async function download(body, type, file) {
  // en la app de Android no hay descargas: el plugin propio «Exportar» (MainActivity) guarda el archivo y abre «Compartir»
  const C = window.Capacitor, X = C?.isNativePlatform?.() && (C.registerPlugin?.('Exportar') || C.Plugins?.Exportar);
  if (X) {
    try { await X.compartir({nombre: file, texto: body, tipo: type}); }
    catch (e) { CV().toast('No se pudo compartir el archivo: ' + (e?.message || e)); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], {type}));
  a.download = file;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// SkyDemon (.flightplan): coordenadas «N402215.00 W0034707.00» (grados, minutos, segundos) y la altitud de cada tramo
function sdCoord(lat, lon) {
  const f = (v, w) => {
    const t = Math.round(Math.abs(v) * 360000), d = Math.floor(t / 360000), m = Math.floor(t % 360000 / 6000), s = t % 6000 / 100;
    return String(d).padStart(w, '0') + String(m).padStart(2, '0') + s.toFixed(2).padStart(5, '0');
  };
  return `${lat >= 0 ? 'N' : 'S'}${f(lat, 2)} ${lon >= 0 ? 'E' : 'W'}${f(lon, 3)}`;
}
function skydemon() {
  const title = pts.map(name).join('-');
  const body = `<?xml version="1.0" encoding="utf-8"?>
<DivelementsFlightPlanner>
  <PrimaryRoute CourseType="GreatCircle" Start="${sdCoord(pts[0].lat, pts[0].lon)}" Level="${cruise()}" Rules="Vfr">
${pts.slice(1).map((p, i) => `    <RhumbLineRoute To="${sdCoord(p.lat, p.lon)}" Level="${legAlt(i)}" LevelChange="B" />`).join('\n')}
  </PrimaryRoute>
</DivelementsFlightPlanner>
`;
  download(body, 'application/xml', `ruta-${title.replace(/[^\w-]+/g, '_').slice(0, 60)}.flightplan`);
}

let ktT = null;
const telefono = () => !document.body.classList.contains('ancho');
const Panel = L.Control.extend({options: {position: 'bottomright'}, onAdd() {
  const el = L.DomUtil.create('div', 'tpanel rpanel');
  el.innerHTML = `<div class="thead"><b class="ttl">Ruta</b><span class="tsum rsum"></span>
      <button type="button" class="rund2" title="Quitar el último punto" aria-label="Deshacer: quitar el último punto">↶</button><button type="button" class="tmin" aria-expanded="true">▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en ☰ Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
      <div class="racts">
        <label class="rspd">Velocidad <input class="rkt" type="number" min="30" max="560" step="5" inputmode="numeric"> <span class="uvel">${CV().uv.u}</span></label>
        <label class="rspd">Crucero <input class="ralt" type="number" min="500" max="19500" step="500" inputmode="numeric"> ft</label>
        <label class="rspd" title="Velocidad y régimen de subida: cuentan en los tiempos y en el perfil vertical. Vacía, la velocidad de subida es el 80 % de la de crucero">Subida <input class="rck" type="number" min="30" max="560" step="5" inputmode="numeric"> <span class="uvel">${CV().uv.u}</span> a <input class="rfpm" type="number" min="100" max="3000" step="50" inputmode="numeric"> ft/min</label>
        <label class="rspd" title="Velocidad y régimen de bajada: cuentan en los tiempos y en el perfil vertical. Vacía, la velocidad de bajada es la de crucero">Bajada <input class="rdk" type="number" min="30" max="560" step="5" inputmode="numeric"> <span class="uvel">${CV().uv.u}</span> a <input class="rdfpm" type="number" min="100" max="3000" step="50" inputmode="numeric"> ft/min</label>
        <label class="rspd rdepl" title="Hora de salida (hora local del dispositivo): sirve para saber qué NOTAM estarán activos durante el vuelo">Salida <input class="rdep" type="datetime-local"> <small class="rdepnote"></small></label>
        <button type="button" class="rnow" hidden title="Volver a salir ahora">Ahora</button>
        <button type="button" class="rprof" title="Ver la ruta de perfil: terreno, espacios aéreos y altitud">Perfil vertical</button>
        <button type="button" class="rradio" title="Radio: plan de frecuencias de la ruta, llamadas ya rellenadas, bloc y chuleta">📻 Radio</button>
        <button type="button" class="minitgl" aria-pressed="${localStorage.getItem('pistalibre-miniperfil') !== '0'}" title="Activar o desactivar el perfil pequeño al pie del mapa">Mini perfil</button>
        <button type="button" class="rntmb" aria-pressed="${CV().notam?.on !== false}" title="Ver u ocultar los NOTAM de zona de la ruta (ENAIRE)">NOTAM</button>
        <button type="button" class="rvfrp" aria-pressed="true" title="Ver u ocultar los puntos de notificación VFR">Puntos VFR</button>
        <button type="button" class="redbtn" aria-pressed="false" title="Quitar, mover o insertar puntos en la ruta">Editar puntos</button>
        <button type="button" class="rundo" title="Quitar el último punto">Deshacer</button>
        <button type="button" class="rrev" title="Invertir el sentido de la ruta">Invertir</button>
        <button type="button" class="rcierra" title="Volver al punto de salida: la ruta acaba donde empieza">↩ Cerrar ruta</button>
        <button type="button" class="rclr" title="Borrar la ruta">Borrar</button>
        <button type="button" class="rsave" title="Guardar esta ruta en el dispositivo para usarla otro día">💾 Guardar</button>
        <button type="button" class="rmis" title="Ver y cargar las rutas guardadas">📂 Mis rutas</button>
        <button type="button" class="rcopy" title="Copiar la ruta como texto">Copiar</button>
        <button type="button" class="rgpx" title="Descargar la ruta en GPX (Garmin, SkyDemon, OzRunways…)">GPX</button>
        <button type="button" class="rsd" title="Descargar la ruta para SkyDemon (.flightplan), con la altitud de cada tramo">SkyDemon</button>
        <button type="button" class="rfpl" title="Descargar la ruta para Garmin Pilot y ForeFlight (.fpl)">Garmin / ForeFlight</button>
      </div>
      <div class="rbody"></div>
    </div>`;
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const q = s => el.querySelector(s);
  ponVels(q);
  q('.rfpm').value = localStorage.getItem(fpmKey) || 500;
  q('.rck').oninput = () => { q('.rck').value ? localStorage.setItem(ckKey, CV().uv.de(q('.rck').value)) : localStorage.removeItem(ckKey); render(); CV().perfil?.refresh(); };
  q('.rdfpm').value = localStorage.getItem(dfpmKey) || 500;
  q('.rdk').oninput = () => { q('.rdk').value ? localStorage.setItem(dkKey, CV().uv.de(q('.rdk').value)) : localStorage.removeItem(dkKey); render(); CV().perfil?.refresh(); };
  q('.rdfpm').oninput = () => { +q('.rdfpm').value ? localStorage.setItem(dfpmKey, q('.rdfpm').value) : localStorage.removeItem(dfpmKey); render(); CV().perfil?.refresh(); };
  q('.rfpm').oninput = () => { +q('.rfpm').value ? localStorage.setItem(fpmKey, q('.rfpm').value) : localStorage.removeItem(fpmKey); render(); CV().perfil?.refresh(); };
  q('.rkt').oninput = () => { localStorage.setItem(speedKey, CV().uv.de(q('.rkt').value)); q('.rck').placeholder = CV().uv.v(climbAuto()); q('.rdk').placeholder = CV().uv.v(speed()); render(); clearTimeout(ktT); ktT = setTimeout(() => CV().notam?.refresh(), 400); };
  q('.ralt').value = localStorage.getItem(altKey) || 4500;
  q('.ralt').oninput = () => { localStorage.setItem(altKey, q('.ralt').value); render(); CV().perfil?.refresh(); };
  q('.rprof').onclick = () => CV().perfil?.open();
  q('.rsave').onclick = guardarRuta;
  q('.rmis').onclick = abrirMisRutas;
  q('.rdep').onchange = () => { const v = new Date(q('.rdep').value).getTime(); setDep(Number.isFinite(v) ? v : null); };
  q('.rnow').onclick = () => setDep(null);
  q('.rundo').onclick = () => { pts.pop(); save(); render(); };
  q('.rvfrp').onclick = toggleVfr;
  q('.rntmb').onclick = () => CV().notam?.toggle();
  q('.redbtn').onclick = () => { editing = !editing; if (!editing) insAt = null; render(); };
  q('.rbody').addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) edAct(b.dataset.ed, +b.dataset.k);
    const m = e.target.closest('[data-ralt]'); if (m) { CV().ruta.setLegAlt(+m.dataset.ralt, +m.dataset.v); CV().toast(`Tramo ${+m.dataset.ralt + 1} a ${(+m.dataset.v).toLocaleString('es-ES')} ft`); } });
  q('.rrev').onclick = () => invierte();
  q('.rcierra').onclick = () => cierra(!cerrada());
  q('.rradio').onclick = () => CV().radio?.abrir('plan');
  q('.rclr').onclick = () => { if (pts.length < 3 || confirm('¿Borrar la ruta?')) { pts = []; alts = []; insAt = null; save(); render(); } };
  q('.rcopy').onclick = async () => {
    const t = await text();
    try { await navigator.clipboard.writeText(t); CV().toast('Ruta copiada con los espacios aéreos y sus frecuencias.'); }
    catch { prompt('Copia la ruta:', t); }
  };
  q('.rgpx').onclick = gpx;
  q('.rsd').onclick = skydemon;
  q('.rfpl').onclick = fpl;
  const min = q('.tmin');
  // plegada queda en una barra fina con el resumen, para tener el mapa libre al poner puntos: se sigue editando la ruta.
  // En el teléfono sale plegada; cómo la dejas se recuerda
  const pliega = (m, guarda = true) => {
    if (guarda) localStorage.setItem('pistalibre-ruta-plegada', m ? '1' : '0');
    el.classList.toggle('min', m); min.textContent = m ? '▴' : '▾'; min.setAttribute('aria-expanded', !m);
    min.title = m ? 'Ver los datos de la ruta' : 'Recoger en una barra y dejar libre el mapa (se sigue editando)'; min.setAttribute('aria-label', min.title);
    CV().perfil?.mini?.(); setTimeout(fit, 0);
  };
  min.onclick = () => pliega(!el.classList.contains('min'));
  pliega((localStorage.getItem('pistalibre-ruta-plegada') ?? (telefono() || matchMedia('(pointer:coarse)').matches ? '1' : '0')) === '1', false);
  q('.rund2').onclick = () => q('.rundo').click();
  // en el teléfono la cabecera funciona como la de una hoja: un toque o deslizarla hacia arriba o hacia abajo la despliega o la recoge
  q('.thead').addEventListener('pointerdown', e => {
    if (!telefono() || e.target.closest('button')) return;
    e.stopPropagation(); const y0 = e.clientY, x0 = e.clientX; let hecho = false;
    const quita = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', fin, true); removeEventListener('pointercancel', quita, true); };
    const mv = ev => { if (ev.pointerId !== e.pointerId || hecho) return; const d = ev.clientY - y0; if (Math.abs(d) < 24) return; hecho = true; quita(); if (d > 0 !== el.classList.contains('min')) min.click(); };
    const fin = ev => { if (ev.pointerId !== e.pointerId) return; quita(); if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 10) min.click(); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', fin, true); addEventListener('pointercancel', quita, true);
  });
  CV().movible(el, ".thead");      // se puede arrastrar por la cabecera
  return el;
}});

function setMode(onMode) {
  const map = CV().map;
  CV().routeMode = onMode;
  btn.setAttribute('aria-pressed', onMode);
  map.getContainer().classList.toggle('routing', onMode);
  localStorage.setItem('pistalibre-ruta-on', onMode ? '1' : '');
  if (onMode) {
    ctl = ctl || new Panel();
    if (!ctl._map) ctl.addTo(map);
    panel = ctl.getContainer();
    render();
    showVfr(CV().edMapa());
    CV().notam?.refresh();
    if (!panel.classList.contains('min')) soloPanel(panel);
    if (!CV().edMapa()) CV().toast('En vuelo, la ruta se cambia desde esta ventana; el mapa no añade ni mueve puntos.');
    else if (!pts.length) CV().toast('Modo ruta: haz clic en los aeródromos, en orden, para añadirlos.');
  } else {
    // al dejar de editar, la ruta se sigue viendo (sin los puntos para editar)
    ctl?.remove(); panel = null; showVfr(false); CV().notam?.refresh();
    drawMap();
  }
}

const Btn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  btn = L.DomUtil.create('button', 'mapbtn rbtn');
  btn.type = 'button'; btn.textContent = 'Ruta'; btn.setAttribute('aria-pressed', 'false');
  btn.title = 'Crear una ruta haciendo clic en los aeródromos';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = () => setMode(!CV().routeMode);
  return btn;
}});
new Btn().addTo(CV().map);

// ---------- estado de la ruta (cartel fijo en el mapa): sin ruta / creada sin activar / activada ----------
let estEl = null;
function estado() {
  if (!CV().dock) return;
  setTimeout(() => CV().cuando?.revisa(), 0);          // la meteo y los buitres «cuando llegues» dependen de la ruta
  setTimeout(() => CV().perfil?.mini?.(), 0);
  estEl = estEl || Object.assign(document.createElement('div'), {className: 'rutaest'});
  if (!estEl.isConnected) CV().dock(estEl, 0);
  const act = CV().rutaActiva?.(), vuelo = document.body.classList.contains('vuelo'), hay = pts.length >= 2;
  const guardadas = misRutas().length;
  estEl.className = 'rutaest ' + (!hay ? 'sin' : act != null ? 'act' : 'noact') + (estEl.classList.contains('movible') ? ' movible' : '') + (estEl.classList.contains('movido') ? ' movido' : '');
  const nmTot = pts.slice(1).reduce((s, b, i) => s + distNm(pts[i], b), 0);
  const nombre = hay ? `${esc(name(pts[0]))} → ${esc(name(pts[pts.length - 1]))}` : '';
  const T = CV().simTomas?.();   // tomas y despegues: no es una ruta, pero es lo que se está haciendo
  if (T) { estEl.classList.remove('sin', 'noact'); estEl.classList.add('act'); estEl.innerHTML = `<span>🔁 <b>TOMAS Y DESPEGUES</b> · ${esc(name(T.campo))}${T.ultima ? ' · <b>la última</b>' : ''}</span>`; return; }
  estEl.innerHTML = !hay ? `<span>✕ <b>Sin ruta</b>${vuelo ? '' : ' creada'}</span>${guardadas ? '<button type="button" data-re="mis">📂 Mis rutas</button>' : ''}${CV().vuelos?.hay ? '<button type="button" data-re="vuelos">✈ Mis vuelos</button>' : ''}`
    : act != null ? esDirecta() ? `<span>● <b>DIRECTO A ${esc(name(pts[1]))}</b> · ruta temporal</span>` : `<span>● <b>RUTA ACTIVADA</b> · ${nombre} · ${act < 0 ? 'hacia el punto 1' : `tramo ${act + 1}/${pts.length - 1}`}</span>`
    : `<span>○ Ruta <b>${nombre}</b> · ${nmTot.toFixed(0)} NM · <b>NO ACTIVADA</b>${vuelo ? '' : ' <small>(se activa en modo vuelo)</small>'}</span>` +
      (CV().routeMode ? '' : `<button type="button" data-re="ver" aria-pressed="${rutaVisible()}" title="${rutaVisible() ? 'Quitar la ruta del mapa (no se borra)' : 'Volver a ver la ruta en el mapa'}">${rutaVisible() ? '👁 Ocultar' : '👁 Ver ruta'}</button>`);
}
function onEstClick(e) {
  const b = e.target.closest('[data-re]'); if (!b) return;
  if (b.dataset.re === 'mis') abrirMisRutas();
  if (b.dataset.re === 'vuelos') CV().vuelos?.abrir();
  if (b.dataset.re === 'ver') { localStorage.setItem(VERKEY, rutaVisible() ? '0' : '1'); drawMap(); }
}
document.addEventListener('click', e => { if (e.target.closest('.rutaest')) onEstClick(e); });

// ---------- rutas guardadas (en el dispositivo) ----------
const RUTAS_KEY = 'pistalibre-rutas';
const PARAMS = [speedKey, altKey, ckKey, fpmKey, dkKey, dfpmKey];
function misRutas() { try { return JSON.parse(localStorage.getItem(RUTAS_KEY) || '[]'); } catch { return []; } }
function guardarRuta() {
  if (pts.length < 2) return CV().toast('Crea primero una ruta de al menos dos puntos.');
  const l = misRutas(), def = `${name(pts[0])} → ${name(pts[pts.length - 1])}`;
  const n = (prompt('Nombre de la ruta:', def) || '').trim(); if (!n) return;
  const i = l.findIndex(r => r.n.toLowerCase() === n.toLowerCase());
  if (i >= 0 && !confirm(`Ya hay una ruta «${n}». ¿Sustituirla?`)) return;
  const r = {n, ids: pts.map(p => p.id), alts, nm: Math.round(pts.slice(1).reduce((s, b, k) => s + distNm(pts[k], b), 0)), t: Date.now(),
    p: Object.fromEntries(PARAMS.map(k => [k, localStorage.getItem(k)]))};
  if (i >= 0) l[i] = r; else l.unshift(r);
  localStorage.setItem(RUTAS_KEY, JSON.stringify(l));
  CV().toast(`Ruta «${n}» guardada.`); estado();
}
async function cargarRuta(r, enVuelo) {
  if (r.ids.some(id => String(id).startsWith('vfr:')) && !Object.keys(vfrById).length) await loadVfr();
  if (!CV().paisCargado?.('FR') && r.ids.some(id => !ptFromId(id))) { await CV().loadPais('FR'); await loadVfr(); }
  const np = r.ids.map(ptFromId).filter(Boolean);
  if (np.length < 2) return CV().toast('No se pudo cargar esa ruta: faltan sus puntos.');
  pts = np; alts = np.length === r.ids.length ? [...(r.alts || [])] : [];
  for (const [k, v] of Object.entries(r.p || {})) v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  if (panel) {
    const q = s => panel.querySelector(s);
    q('.ralt').value = localStorage.getItem(altKey) || 4500;
    q('.rfpm').value = localStorage.getItem(fpmKey) || 500;
    q('.rdfpm').value = localStorage.getItem(dfpmKey) || 500;
    ponVels(q);
  }
  previa = previaPts = null; localStorage.removeItem(PREVIA); sel = meter = insAt = null;
  save(); render();
  if (!enVuelo) CV().map.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])), {padding: [40, 40]});
  CV().toast(`Ruta «${r.n}» cargada.`); return true;
}
let rdlg = null;
function abrirMisRutas() {
  if (!rdlg) {
    rdlg = Object.assign(document.createElement('dialog'), {className: 'expdlg rutasdlg'});
    document.body.append(rdlg);
    rdlg.addEventListener('click', e => {
      if (e.target === rdlg || e.target.closest('.rdx')) return rdlg.close();
      if (e.target.closest('.rvuelos')) { e.preventDefault(); rdlg.close(); return CV().vuelos?.abrir(); }
      const b = e.target.closest('[data-i]'); if (!b) return;
      const l = misRutas(), r = l[+b.dataset.i]; if (!r) return;
      if (b.dataset.k === 'cargar') {
        if (pts.length >= 2 && !confirm(`¿Cambiar la ruta actual por «${r.n}»?`)) return;
        rdlg.close(); cargarRuta(r);
      } else if (b.dataset.k === 'borrar' && confirm(`¿Borrar la ruta guardada «${r.n}»?`)) {
        l.splice(+b.dataset.i, 1); localStorage.setItem(RUTAS_KEY, JSON.stringify(l)); pintar(); estado();
      }
    });
  }
  const pintar = () => {
    const l = misRutas();
    rdlg.innerHTML = `<h3>📂 Mis rutas</h3>${l.length ? `<ul class="rlist">${l.map((r, i) => `<li><div><b>${esc(r.n)}</b><br><small>${r.ids.length} puntos · ${r.nm ?? '?'} NM · guardada el ${new Date(r.t).toLocaleDateString('es-ES')}</small></div>
      <button type="button" class="btn small" data-i="${i}" data-k="cargar">Cargar</button><button type="button" class="rdel" data-i="${i}" data-k="borrar" aria-label="Borrar">🗑</button></li>`).join('')}</ul>`
      : '<p>Todavía no has guardado ninguna ruta. Crea una y pulsa <b>Guardar</b> en el panel de la ruta.</p>'}
      <p class="rnote2">Se guardan en este dispositivo, con sus altitudes y velocidades. Los vuelos hechos (el track grabado) están en <a href="#" class="rvuelos">✈ Mis vuelos</a>.</p><form method="dialog"><button type="button" class="btn small rdx">Cerrar</button></form>`;
  };
  pintar(); rdlg.showModal();
}

CV().addWaypoint = add;
// punto de giro libre: tocando en el mapa donde no hay campo ni punto VFR
CV().addPuntoLibre = ll => {
  const movido = sel != null || meter != null;
  const u = userPt(ll.lat, ll.lng); add(u);
  if (!movido && pts.includes(u)) CV().toast(`Punto de giro ${u.icao} añadido (mantenlo pulsado para moverlo o quitarlo)`);
};
// invertir el sentido de la ruta (desde su ventana o desde la barra de navegación en vuelo)
function invierte() { pts.reverse(); alts.reverse(); save(); render(); }
CV().vueloCambia = () => { if (!CV().routeMode) return; showVfr(CV().edMapa()); sel = meter = null; drawMap(); };
// «Directo a» un campo, en vuelo (gps.js): la ruta se cambia por una temporal de un solo tramo, de donde estás al campo, y
// así todo (perfil, senda, radio, circuito, ángel…) sigue a esa. La de antes se guarda aparte, con el tramo que llevabas, y
// vuelve con «Volver a la ruta» o al salir del modo vuelo
const PREVIA = 'pistalibre-ruta-previa';
let previa = (() => { try { return JSON.parse(localStorage.getItem(PREVIA) || 'null'); } catch { return null; } })(), previaPts = null, alRestaurar = null;
const esDirecta = () => !!previa && pts.length === 2 && !!pts[0].usr && pts[1].id === previa.a;
function directo(a, pos, act, alt) {
  if (!esDirecta()) { previa = {ids: pts.map(p => p.id), alts: [...alts], act}; previaPts = [...pts]; }   // (de un directo a otro: la ruta guardada sigue siendo la primera)
  previa.a = a.id; localStorage.setItem(PREVIA, JSON.stringify(previa));
  sel = meter = insAt = null;
  pts = [userPt(pos.lat, pos.lon), a]; alts = [alt];
  save(); render();
}
// devuelve la ruta de antes; «luego» recibe el tramo que estaba activo
function finDirecto(luego) {
  if (!previa) return;
  const {ids, alts: al, act} = previa, l = previaPts;
  previa = previaPts = null; localStorage.removeItem(PREVIA); sel = meter = insAt = null;
  if (l) { pts = l; alts = [...al]; save(); render(); return luego?.(act); }
  localStorage.setItem('pistalibre-ruta', JSON.stringify(ids)); localStorage.setItem('pistalibre-ruta-alts', JSON.stringify(al));   // (la app se cerró por medio)
  alRestaurar = () => { render(); luego?.(act); }; restaurar();
}
// la ruta de ahora (o, en un «directo a», la que se dejó), con lo mismo que se guarda en «Mis rutas»
function foto() {
  const d = esDirecta(), P = d && previaPts || pts, ids = d ? previa.ids : pts.map(p => p.id), al = d ? previa.alts : alts;
  return {n: P.length > 1 && !(d && !previaPts) ? `${name(P[0])} → ${name(P[P.length - 1])}` : 'la ruta anterior', ids: [...ids], alts: [...al], p: Object.fromEntries(PARAMS.map(k => [k, localStorage.getItem(k)]))};
}
CV().ruta = {guarda: () => guardarRuta(), misRutas: () => abrirMisRutas(), foto, guardadas: misRutas, carga: r => cargarRuta(r, true), directo,
  // la ruta que decide el AI-Pilot (aipilot.js): campos o coordenadas, con la altitud de cada tramo
  pon(l, a) { sel = meter = insAt = null; previa = previaPts = null; localStorage.removeItem(PREVIA); pts = l.map(p => p.id != null ? p : userPt(p.lat, p.lon)); alts = l.slice(1).map((_, i) => a[i] ?? null); save(); render(); },
  finDirecto, get esDirecta() { return esDirecta(); }, get hayPrevia() { return !!previa; }, olvidaPrevia() { previa = previaPts = null; localStorage.removeItem(PREVIA); }, get pts() { return pts; }, invierte, vfr: () => loadVfr(), alt: cruise, kt: speed, climbKt, climbFpm, descKt, descFpm, render, estado, misRutas: abrirMisRutas, download,
  legAlt, editHtml, times: legTimes, esCampo, flechas: () => drawMap(), porZoom, nombre: () => pts.length > 1 ? `${name(pts[0])} → ${name(pts[pts.length - 1])}` : '', mejorAlt: i => mejorAlt(i, distNm(pts[i], pts[i + 1])), manga: () => manga(),
  // texto corto de un punto para los perfiles: «1 LEBA», «2 Casarrubios…», «3» (punto de usuario), «4 CASTELLÓN» (VFR)
  rotulo(i, max = 16, largo) { const p = pts[i]; if (!p) return ''; const t = p.usr ? '' : esCampo(p) ? (largo ? etiqueta(p) : p.icao || corto(p)) : name(p);
    return `${i + 1}${t ? ' ' + (t.length > max ? t.slice(0, max - 1) + '…' : t) : ''}`; }, course: i => course(pts[i], pts[i + 1]), get dep() { return dep(); },
  // parte el tramo «leg» en la fracción f (0–1): mete un punto de usuario; los dos trozos quedan a la misma altitud
  split(leg, f) {
    const a = pts[leg], b = pts[leg + 1]; if (!a || !b) return;
    pts.splice(leg + 1, 0, userPt(a.lat + (b.lat - a.lat) * f, a.lon + (b.lon - a.lon) * f));
    alts.splice(leg + 1, 0, alts[leg] ?? null); save(); render();
  },
  edit(act, k) { edAct(act, k); if (act === 'ins' && !CV().routeMode) setMode(true); },
  // all: el crucero general también pone todos los tramos a esa altitud
  setAlt(v, all) { localStorage.setItem(altKey, v); if (panel) panel.querySelector('.ralt').value = v; if (all) alts = alts.map(() => null); save(); render(); },
  setLegAlt(i, v) { v = Math.round(+v / 100) * 100; alts[i] = v >= 500 && v <= 19500 ? (v === cruise() ? null : v) : null; save(); render(); }};
CV().map.on('resize', fit);
// en el móvil no caben dos paneles abiertos: al abrir uno se minimiza el otro
const narrow = () => CV().map.getContainer().clientWidth < 700;
// (y en pantallas grandes, si los paneles abiertos no caben uno encima de otro)
const sueltos = () => [...CV().map.getContainer().querySelectorAll('.tpanel:not(.min)')].filter(p => !p.parentElement?.closest('.tpanel'));
function soloPanel(keep) {
  while (keep?.parentElement?.closest('.tpanel')) keep = keep.parentElement.closest('.tpanel');   // una ventana dentro de otra: cuenta la de fuera
  // el ángel, el simulador y sus mandos son independientes: abrir uno no minimiza a los otros. Los paneles de consulta
  // (ruta, meteo, buitres…) tampoco minimizan al simulador ni al ángel, salvo en el teléfono, donde no caben a la vez
  const es = (el, ...c) => c.some(k => el?.classList.contains(k));
  if (es(keep, 'angelpanel', 'mandowin', 'radiowin')) return setTimeout(fit, 0);
  const libre = el => es(el, 'mandowin', 'radiowin') || (es(el, 'angelpanel', 'simwin') && (!narrow() || es(keep, 'simwin')));
  const otros = sueltos().filter(el => el === keep || !libre(el));
  const alto = otros.reduce((t, el) => t + el.scrollHeight + 10, 0);
  if (!narrow() && alto < CV().map.getContainer().clientHeight - 80) return;
  for (const el of otros)
    if (el !== keep) el.querySelector(':scope > .thead .tmin')?.click();
  setTimeout(fit, 0);
}
CV().soloPanel = soloPanel;
CV().map.getContainer().addEventListener('click', e => {
  const b = e.target.closest('.tpanel .tmin');
  if (b && b.closest('.tpanel').parentElement?.closest('.tpanel')) return;
  if (b && !b.closest('.tpanel').classList.contains('min')) soloPanel(b.closest('.tpanel'));
  else if (b) setTimeout(fit, 0);
});
window.addEventListener('resize', fit);
CV().onCapas = () => { if (CV().routeMode) render(); };
CV().onNotam = () => { if (CV().routeMode) render(); CV().perfil?.refresh(); };
// restaurar la ruta guardada cuando estén cargados los aeródromos
function restaurar(n = 0) {
  if (!CV().all.length) return n < 100 && setTimeout(() => restaurar(n + 1), 150);
  const ids = (() => { try { return JSON.parse(localStorage.getItem('pistalibre-ruta') || '[]'); } catch { return []; } })();
  if (ids.some(id => String(id).startsWith('vfr:')) && !Object.keys(vfrById).length && n < 1000) return loadVfr().then(() => restaurar(1000));
  // puntos de Francia (campos o puntos VFR): se descarga ese país antes de reconstruir la ruta
  if (n < 2000 && !CV().paisCargado?.('FR') && ids.some(id => !ptFromId(id))) return CV().loadPais('FR').then(() => loadVfr()).then(() => restaurar(2000));
  pts = ids.map(ptFromId).filter(Boolean);
  try { alts = JSON.parse(localStorage.getItem('pistalibre-ruta-alts') || '[]'); } catch { alts = []; }
  if (pts.length !== ids.length || alts.length !== Math.max(0, pts.length - 1)) alts = [];
  if (localStorage.getItem('pistalibre-ruta-on') && !CV().routeMode) setMode(true);
  if (pts.length) drawMap(); else estado();
  const f = alRestaurar; alRestaurar = null; f?.();
}
if (previa && !localStorage.getItem('pistalibre-gps')) finDirecto(); else restaurar();   // sin estar en vuelo, un «directo a» no se queda puesto
// toques cerca de un punto de la ruta (en modo edición): lo seleccionan, y tienen preferencia sobre campos y puntos VFR
CV().tocables?.push(() => {
  if (!CV().edMapa()) return [];
  const map = CV().map, out = pts.map((p, i) => ({ll: [p.lat, p.lon], extra: -6, act: () => selecciona(i)}));
  // circulito de en medio de cada tramo (solo los que se dibujan): prepara meter un punto en ese tramo
  for (let i = 1; i < pts.length; i++) {
    if (map.latLngToContainerPoint([pts[i - 1].lat, pts[i - 1].lon]).distanceTo(map.latLngToContainerPoint([pts[i].lat, pts[i].lon])) < 70) continue;
    out.push({ll: [(pts[i - 1].lat + pts[i].lat) / 2, (pts[i - 1].lon + pts[i].lon) / 2], extra: -3, act: () => {
      meter = meter === i ? null : i; sel = null; drawMap();
      CV().toast(meter == null ? 'Ya no se mete ningún punto en ese tramo.' : `Mantén pulsado donde quieras el nuevo punto entre ${name(pts[i - 1])} y ${name(pts[i])}.`);
    }});
  }
  return out;
});
// toques cerca de un punto VFR (en modo ruta): los atiende el gestor único de toques de app.js
CV().tocables?.push(() => {
  const map = CV().map;
  if (!CV().edMapa() || !vfrLayer || !map.hasLayer(vfrLayer)) return [];
  const b = map.getBounds();
  const z8 = map.getZoom() >= 8;
  return Object.values(vfrById).filter(p => (z8 || (p.k !== 'l' && p.k !== 'r')) && b.contains([p.lat, p.lon])).map(p => ({ll: [p.lat, p.lon], extra: 8, act: () => add(p)}));   // un aeródromo casi igual de cerca gana
});
}
