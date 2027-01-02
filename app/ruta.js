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
let line = null, dots = null, ctl = null, panel = null, btn = null;
const speedKey = 'pistalibre-ruta-kt', altKey = 'pistalibre-ruta-alt';
const ckKey = 'pistalibre-ruta-ckt', fpmKey = 'pistalibre-ruta-fpm', dkKey = 'pistalibre-ruta-dkt', dfpmKey = 'pistalibre-ruta-dfpm', PARAMS = [speedKey, altKey, ckKey, fpmKey, dkKey, dfpmKey];
// ---------- los dos huecos, como en las radios del avión (Agustín, 25/12/2026) ----------
// «act»: la activa, la que se sigue. «rec»: la preparada, la que se prepara. Todo este módulo trabaja con UNA cada vez, la que hay en estas variables; con(hueco, f) pone
// un momento la otra, hace f y la devuelve (siempre de una vez, sin esperas dentro). Fuera de ahí está puesta la del foco: la activa, si la hay y no se está preparando otra.
//  · El guiado y todo lo que va con el avión usan CV().guia (la activa; si no hay, la preparada). Las ventanas de preparar, CV().ruta (la del foco).
//  · Lo que se edita va siempre a preparada: al tocar la activa se hace allí una copia (toca). La activa solo la cambian ⇄, «Directo a», invertirla y Maverick cuando pilota.
//  · Se guardan: la preparada en las claves de siempre; la activa, entera, en ACTK.
let pts = [], alts = [], paso = {}, idsAntes = null, previa = null, previaPts = null, de = '', par = {}, sigue = null, ia = false;      // sigue: el tramo en que iba al salir de activa
let cual = 'rec', hondo = 0, prep = false, otro = {pts: [], alts: [], paso: {}, idsAntes: null, previa: null, previaPts: null, de: '', par: {}, sigue: null, ia: false};
const ACTK = 'pistalibre-ruta-activa', PASO = 'pistalibre-ruta-paso', DE = 'pistalibre-ruta-de', PREVIA = 'pistalibre-ruta-previa', lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
for (const k of PARAMS) par[k] = localStorage.getItem(k); de = localStorage.getItem(DE) || ''; paso = lee(PASO, {});
const saca = () => ({pts, alts, paso, idsAntes, previa, previaPts, de, par, sigue, ia}), mete = h => { ({pts, alts, paso, idsAntes, previa, previaPts, de, par, sigue, ia} = h); };
const trae = k => { if (k !== cual) { const h = saca(); mete(otro); otro = h; cual = k; } };
const hayAct = () => (cual === 'act' ? pts : otro.pts).length > 0, foco = () => prep || !hayAct() ? 'rec' : 'act';
function con(k, f) { const antes = cual; if (k === 'guia') k = hayAct() ? 'act' : 'rec'; trae(k); hondo++; try { return f(); } finally { hondo--; trae(hondo ? antes : foco()); } }
// ---------- deshacer (#116): cada cambio de la preparada, venga del dedo, de una orden o de Maverick, deja guardado cómo estaba antes ----------
let hist = [], ahoraH = null, junta = 0, tPar = 0, vezH = 0;
const copiaH = () => ({pts: [...pts], alts: [...alts], paso: {...paso}, par: {...par}, de}), claveH = h => JSON.stringify([h.pts.map(p => p.id), h.pts.slice(1).map((_, i) => h.alts[i] ?? null), h.paso]), todoH = h => claveH(h) + JSON.stringify(Object.entries(h.par).filter(([, v]) => v != null).sort());
function apuntaH() {
  if (junta) return; const n = copiaH(); if (!ahoraH || todoH(n) === todoH(ahoraH)) { ahoraH = n; return; }
  const soloPar = claveH(n) === claveH(ahoraH), t = Date.now(); if (!(soloPar && t - tPar < 1500 && hist.length)) { hist.push(ahoraH); vezH++; if (hist.length > 40) hist.shift(); } tPar = soloPar ? t : 0; ahoraH = n;      // (escribir «4500» en la casilla es un cambio, no cuatro)
}
// varios pasos que son un solo cambio
const deUna = f => { junta++; try { return f(); } finally { if (!--junta) con('rec', apuntaH); } };
const ponH = h => { con('rec', () => { vacia(); pts = [...h.pts]; alts = [...h.alts]; paso = {...h.paso}; par = {...h.par}; de = h.de; save(); }); acomoda(); };
const olvidaH = () => { hist = []; ahoraH = con('rec', copiaH); tPar = 0; };
function deshaz() { const h = hist.pop(); if (!h) return false; junta++; try { ponH(h); } finally { junta--; } ahoraH = con('rec', copiaH); tPar = 0; return true; }
// lo del hueco que está puesto, al aparato
function guardaHueco() {
  if (cual === 'rec') apuntaH();
  if (cual === 'act') return pts.length ? localStorage.setItem(ACTK, JSON.stringify({ids: pts.map(p => p.id), alts, w: paso, p: par, de, ia})) : localStorage.removeItem(ACTK);
  localStorage.setItem('pistalibre-ruta', JSON.stringify(pts.map(p => p.id))); localStorage.setItem('pistalibre-ruta-alts', JSON.stringify(alts)); localStorage.setItem(PASO, JSON.stringify(paso));
  de ? localStorage.setItem(DE, de) : localStorage.removeItem(DE); for (const k of PARAMS) par[k] == null ? localStorage.removeItem(k) : localStorage.setItem(k, par[k]);
}
const pr = k => par[k], ponPr = (k, v) => { if (v == null || v === '') delete par[k]; else par[k] = String(v); guardaHueco(); };
const vacia = () => { pts = []; alts = []; paso = {}; idsAntes = previa = previaPts = sigue = null; de = ''; ia = false; par = {...par}; };
// tras mover rutas de un hueco a otro: se guardan los dos, se pone la del foco y se pinta todo
function acomoda() { sel = meter = insAt = null; for (const k of ['rec', 'act']) con(k, () => { if (!pts.length && !Object.keys(par).length) par = {...otro.par}; guardaHueco(); }); if (!hondo) trae(foco()); ponCampos(); render(); CV().perfil?.refresh(); CV().notam?.refresh(); }
const casilla = q => cual === 'rec' ? panel?.querySelector(q).value : '';      // (el panel es el preparada)
const cruise = () => Math.max(500, Math.min(19500, +casilla('.ralt') || +pr(altKey) || 4500));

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
const speed = () => Math.max(30, Math.min(300, CV().uv.de(casilla('.rkt')) || +pr(speedKey) || 80));
// las casillas de velocidad, en la unidad elegida (se guardan en nudos)
function ponVels(q) { const V = k => { const x = +pr(k); return x ? CV().uv.v(x) : ''; }; q('.rkt').value = V(speedKey) || CV().uv.v(80); q('.rck').value = V(ckKey); q('.rdk').value = V(dkKey); q('.rck').placeholder = CV().uv.v(climbAuto()); q('.rdk').placeholder = CV().uv.v(speed()); }
// las casillas del panel, con lo de la ruta preparada
function ponCampos() { if (!panel) return; const q = s => panel.querySelector(s); con('rec', () => { q('.ralt').value = pr(altKey) || 4500; q('.rfpm').value = pr(fpmKey) || 500; q('.rdfpm').value = pr(dfpmKey) || 500; q('.rkt').value = ''; ponVels(q); }); }
document.addEventListener('unidadvel', () => { if (!panel) return; ponVels(x => panel.querySelector(x)); for (const e of panel.querySelectorAll('.uvel')) e.textContent = CV().uv.u; render(); drawMap(); });
// subida: velocidad (si no se pone, el 80 % de la de crucero) y régimen de ascenso
const climbAuto = () => Math.max(30, Math.round(speed() * 0.8 / 5) * 5);
const climbKt = () => Math.max(30, Math.min(300, +pr(ckKey) || climbAuto()));
const descKt = () => Math.max(30, Math.min(300, +pr(dkKey) || speed()));      // bajada: si no se pone, la de crucero
const descFpm = () => Math.max(100, Math.min(3000, +pr(dfpmKey) || 500));
const perfTxt = () => `crucero ${CV().uv.txt(speed())} · subida ${CV().uv.txt(climbKt())}, ${climbFpm()} ft/min · bajada ${CV().uv.txt(descKt())}, ${descFpm()} ft/min${CV().vientos?.leg(0) ? ' · con el viento previsto' : ''}`;
const climbFpm = () => Math.max(100, Math.min(3000, +pr(fpmKey) || 500));
// hora de salida (ms); sin fijar (o si ya pasó hace más de 12 h) es «ahora»
const depKey = 'pistalibre-ruta-dep';
let depMs = +localStorage.getItem(depKey) || null;
if (depMs && depMs < Date.now() - 12 * 3600e3) {   // la hora de salida elegida se conserva: la misma hora, la próxima vez que llegue
  const a = new Date(), d = new Date(depMs), h = new Date(a.getFullYear(), a.getMonth(), a.getDate(), d.getHours(), d.getMinutes()); if (h < a - 3600e3) h.setDate(h.getDate() + 1); depMs = h.getTime(); localStorage.setItem(depKey, depMs); }
// en el simulador manda su reloj: si le has puesto otra hora, la ruta se calcula como si salieras a esa (el perfil, el viento, los buitres, los NOTAM y la llegada)
const horaSim = () => CV().simHora?.puesta ? CV().simHora.ms : null, dep = () => horaSim() ?? depMs ?? Date.now();
let hSim = null; setInterval(() => { const h = horaSim(), salta = (h == null) !== (hSim == null) || h != null && Math.abs(h - hSim) > 12e4; hSim = h; if (salta) { render(); CV().perfil?.refresh(); CV().notam?.refresh(); } }, 700);      // (al ponerla, quitarla, o al abrir y cerrar el simulador)
// franja [inicio, fin] (ms) en la que pasas por cada tramo, a la velocidad de la ruta
// hora de entrada y salida de cada tramo: con la velocidad sobre el suelo que da el viento previsto en ese tramo
// a esa hora (vientos.js), o con la velocidad de la ruta si aún no hay previsión
// y con la subida y la bajada: desde la elevación del campo de salida (o desde la altitud del tramo anterior) se sube a la
// del tramo a la velocidad y el régimen de subida; si la subida no acaba en el tramo, sigue en el siguiente. Las bajadas
// (a un tramo más bajo o al campo de llegada) terminan en el punto, a la velocidad y el régimen de bajada.
// Si la ruta empieza o acaba en un punto que no es un aeródromo, se supone que ahí ya vas o sigues volando.
function legTimes() {
  const kt = speed(), ck = climbKt(), fpm = climbFpm(), dk = descKt(), dfpm = descFpm(), V = CV().vientos; let t = dep();
  const ft = p => { const m = CV().elevDe(p); return m != null ? m * 3.28084 : null; };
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
const mil = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), V3 = v => String(Math.round(v)).padStart(3, '0'), abiertos = new Set();      // (los tramos que has desplegado)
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
  if (cap.on.conv) parts.push(anyThermals ? `por encima de <b>${ft.toLocaleString('es-ES', {useGrouping: 'always'})} ft</b> no hay buitres` : 'sin térmicas a esa hora');
  return {rank, html: parts.join(' · ')};
}

// espacios aéreos que cruza un tramo (si hay alguno activado en Filtros)
function espHtml(a, b) {
  const x = CV().espacios?.crossed(a, b);
  if (!x) return '';
  if (!x.length) return '<div class="resp">No cruza espacios aéreos de los activados en Filtros.</div>';
  return `<div class="resp">Cruza: ${x.map(it => `<span style="border-color:${CV().espacios.gc(it.g).color}">${esc(it.n)}${it.c ? ` (${it.c})` : ''} ${esc(it.lo)}–${esc(it.hi)}${it.f.length ? ` · <b>${esc(it.f.join(', ').replace(/(\d{3})\.(\d{3})/g, '$1,$2'))}</b>` : ''}</span>`).join(' ')}</div>`;
}
// espacios en los que entras a la altitud de crucero (con la subida y la bajada)
// altitud de cada tramo: la suya si se ha cambiado en el perfil, si no la de crucero
const legAlt = i => alts[i] ?? cruise();
function altHtml(l, i) {
  if (!l) return '';
  const a = mil(legAlt(i));
  if (!l.length) return `<div class="ralt-w ok">A ${a} ft no entras en ningún espacio aéreo.</div>`;
  return `<div class="ralt-w">A ${a} ft entras en: ${l.map(it => `<span style="border-color:${CV().espacios.gc(it.g).color}">${esc(it.n)}${it.c ? ` (${it.c})` : ''} ${esc(it.lo)}–${esc(it.hi)}${it.f.length ? ` · <b>${esc(it.f.join(', ').replace(/(\d{3})\.(\d{3})/g, '$1,$2'))}</b>` : ''}</span>`).join(' ')}</div>`;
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
const vfrJson = f => fetch(`data/${f}.json`).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { CV().log?.('red', `puntos VFR de data/${f}.json sin cargar: ${e?.message || e}`, 1); return null; }).then(vfrParse);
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
function misPuntos() { try { const l = JSON.parse(localStorage.getItem(MIOS_KEY) || '[]'); return Array.isArray(l) ? l.filter(p => p?.id && p.n && isFinite(p.lat) && isFinite(p.lon) && Array.isArray(p.ad)) : []; } catch { return []; } /* (nada guardado, o estropeado: se empieza de cero) */ }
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
  vfrLayer = vfrLayer || L.layerGroup(Object.values(vfrById).filter(p => p.mio || CV().paisOn(p.ad?.length ? CV().paisIcao(p.ad[0]) : CV().paisAt?.(p.lat, p.lon))).map(p => L.marker([p.lat, p.lon], {keyboard: false, title: p.n,
      icon: L.divIcon({className: 'vfrpt k' + p.k + (p.mio ? ' mio' : ''), html: `<i></i><span>${esc(p.icao)}</span>`, iconSize: [16, 16], iconAnchor: [8, 10]})})
    .on('click', () => add(p))));
  vfrLayer.addTo(map);
  zoomCls();
}
document.addEventListener('paises', () => { if (!vfrLayer) return; vfrLayer.remove(); vfrLayer = null; if (CV().edMapa()) showVfr(true); });
function zoomCls() { const z = CV().map.getZoom(), c = CV().map.getContainer().classList; c.toggle('vfrz8', z >= 8); c.toggle('vfrlbl', z >= 9); c.toggle('vfrlbl2', z >= 11); }
CV().map.on('zoomend', zoomCls);
// La altitud de paso de un punto: a cuánto se cruza, si se ha puesto (con la manilla de la ventana 3D). Va por el identificador del punto, para que no se
// descoloque al meter o quitar otros. Sin ella, manda la de los tramos. En los campos de los extremos no hay: allí se despega y se aterriza
const conPaso = i => !!pts[i] && !((i === 0 || i === pts.length - 1) && CV().byId?.[pts[i].id]), pasoDe = i => conPaso(i) ? paso[pts[i].id] ?? null : null;
function ajustaPaso() {
  const ids = pts.map(p => p.id); if (idsAntes?.length === ids.length) { const d = ids.map((x, i) => x !== idsAntes[i] ? i : -1).filter(i => i >= 0); if (d.length === 1 && paso[idsAntes[d[0]]] != null) paso[ids[d[0]]] = paso[idsAntes[d[0]]]; }       // (se ha movido un punto: se lleva su altitud)
  idsAntes = ids; paso = Object.fromEntries(Object.entries(paso).filter(([k]) => ids.includes(k)));
}
function save() {
  ajustaPaso();
  alts = Array.from({length: Math.max(0, pts.length - 1)}, (_, i) => alts[i] ?? null);
  sigue = null; guardaHueco(); if (cual !== foco()) return;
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
  if (!w) return `<div class="rwind off">Viento a ${mil(legAlt(i))} ft: ${V.busy ? 'cargando la previsión…' : V.failed ? 'no se pudo descargar la previsión.' : 'sin previsión para esa hora.'}</div>`;
  const comp = `${w.head >= 0 ? 'de cara' : 'de cola'} ${Math.abs(w.head)} kt, cruzado ${Math.abs(w.cross)} kt ${w.cross >= 0 ? 'de la derecha' : 'de la izquierda'}`;
  return `<div class="rwind${w.kt >= 25 ? ' strong' : ''}">Viento a ${mil(legAlt(i))} ft: <b>${V.p3(w.dir)}°/${w.kt} kt</b> (${comp}) · rumbo a seguir <b>${V.p3(w.hdg)}°</b> (${w.wca >= 0 ? '+' : ''}${w.wca}°) · velocidad suelo <b>${w.gs} kt</b></div>${mejorHtml(i, nm)}`;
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
  return `<div class="rmejor">💡 A <b>${m.H.toLocaleString('es-ES', {useGrouping: 'always'})} ft</b> el viento va mejor: ${V.p3(m.w.dir)}°/${m.w.kt} kt (${c}), velocidad suelo <b>${CV().uv.txt(m.w.gs)}</b> (a ${m.cur.toLocaleString('es-ES', {useGrouping: 'always'})} ft, ${m.w0.gs} kt)
    → <b>${Math.round(m.gana)} min menos</b> en este tramo. <button type="button" class="btn small" data-ralt="${i}" data-v="${m.H}">Usar ${m.H.toLocaleString('es-ES', {useGrouping: 'always'})} ft</button>
    <small>A 1000 ft o más sobre el relieve${m.real ? '' : ' (aproximado)'} y sin entrar en más espacios aéreos que a ${m.cur.toLocaleString('es-ES', {useGrouping: 'always'})} ft.</small></div>`;
}
const windTxt = (i, nm) => { const V = CV().vientos, w = V?.leg(i); return w ? `\n   Viento a ${mil(legAlt(i))} ft: ${V.p3(w.dir)}°/${w.kt} kt (${w.head >= 0 ? 'de cara' : 'de cola'} ${Math.abs(w.head)} kt) → rumbo a seguir ${V.p3(w.hdg)}°, velocidad suelo ${w.gs} kt` : ''; };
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
  Object.defineProperty(p, 'icao', {enumerable: true, get() { const i = pts.indexOf(p), k = i < 0 ? otro.pts.indexOf(p) : i; return `P${k >= 0 ? k + 1 : ''}`; }});
  return p;
}
const ptFromId = id => CV().campoDe(id) || vfrById[id] || (String(id).startsWith('usr:') ? userPt(...String(id).slice(4).split(',')) : String(id).startsWith('vfr:MIO:') && vfr ? userPt(...String(id).split(':').at(-1).split(',')) : String(id).startsWith('nav:') ? CV().directo?.deId(id) : null);       // (nav: las radioayudas, directo.js)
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
  if (cual !== foco()) return;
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
  destM.setTooltipContent(destBase + html); pintaCarteles();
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
  for (let i = 0; i < 4; i++) map.getContainer().classList.toggle('rt' + i, i === n); return n;
}
// los puntos del perfil que no son de la ruta (fin de subida, inicio de bajada, lo más alto), con su altitud, sobre la línea
// (con el perfil a punto se vuelven a repartir los carteles, por si han cambiado de sitio)
let cartL = null;
function pintaHitos() { if (cual !== foco()) return void setTimeout(pintaHitos); pintaCarteles(); }
// Colores de las rutas (la regla está en ESTILO.md, 2.1): la activa, naranja fosforito SIEMPRE; la que no está activa (la preparada,
// o la única si no hay activa), azul SIEMPRE. La otra ruta va sin puntos y más fina. Cada una lleva su nombre
const ACTIVA = '#ff5a00', SINACT = '#0a4dff';
let otraL = null;
function pintaOtra() {
  otraL?.remove(); otraL = null; const act = cual === 'rec', p = otro.pts; if (p.length < 2 || !act && localStorage.getItem(VERKEY) === '0') return;
  const o = {interactive: false, renderer: rend, pane: 'ruta'}, ll = p.map(q => [q.lat, q.lon]);
  otraL = L.layerGroup([...(act ? [] : [L.polyline(ll, {...o, color: '#fff', weight: 5, opacity: 0.6})]), L.polyline(ll, {...o, color: act ? ACTIVA : SINACT, weight: act ? 4 : 3, opacity: act ? 0.6 : 0.85})]).addTo(CV().map);
}
function drawMap() {
  if (arr) return;      // (con un punto cogido no se rehace nada: al soltarlo se pinta entero)
  if (cual !== foco()) return void setTimeout(drawMap); const map = CV().map; pintaOtra(); nivelRotulos(map);
  if (sel != null && (sel >= pts.length || !CV().edMapa())) sel = null;
  if (meter != null && (meter >= pts.length || !CV().edMapa())) meter = null;
  const mouse = raton();
  line?.remove(); dots?.remove(); line = dots = null;
  estado(); CV().pintaNombres?.(); manga(); CV().alternos?.pinta();
  if (!pts.length || !rutaVisible()) { flechasL?.remove(); flechasL = null; pintaCarteles(); return; }
  const ll = pts.map(p => [p.lat, p.lon]);
  // la activa: naranja, continua y más gruesa; sin activar: azul (la clase rprep pone en azul los puntos y los carteles), discontinua si es la única
  const act = cual === 'act', sola = !act && !hayAct(); map.getContainer().classList.toggle('rprep', !act); map.getContainer().classList.toggle('rcon', hayAct());
  line = L.polyline(ll, {color: act ? ACTIVA : SINACT, weight: act ? 5 : 4, opacity: 0.85, dashArray: sola ? '10 6' : null, interactive: false, renderer: rend, pane: 'ruta'}).addTo(map);
  const edit = CV().edMapa();   // (en modo vuelo, los puntos no se tocan desde el mapa)
  const live = (i, latlng, insert) => { const t = ll.slice(); insert ? t.splice(i, 0, latlng) : (t[i] = latlng); line.setLatLngs(t); };
  destM = null;
  const dk = pts.length >= 2 ? `${pts.at(-1).lat},${pts.at(-1).lon}` : ''; if (dk !== mangaDe) { mangaDe = dk; mangaSig = ''; }
  const ms = pts.map((p, i) => {
    const m = L.marker([p.lat, p.lon], {punto: i, interactive: edit && mouse, draggable: edit && mouse, keyboard: false, autoPan: true,
      title: edit ? `${name(p)}: mantén pulsado para mover o eliminar (o arrástralo)` : '', icon: L.divIcon({className: 'rnum' + (p.usr ? ' usr' : '') + (cerrada() && (!i || i === pts.length - 1) ? ' cerr' : '') + (edit && i === sel ? ' sel' : ''), html: cerrada() && (!i || i === pts.length - 1) ? `1·${pts.length}` : `${i + 1}`, iconSize: cerrada() && (!i || i === pts.length - 1) ? [34, 22] : [22, 22]})});
    const et = etiqueta(p);
    const base = et ? (p.icao && corto(p) !== p.icao ? `<b>${esc(p.icao)}</b><small>${esc(corto(p))}</small>` : `<b>${esc(et)}</b>`) : '';
    const dest = i === pts.length - 1 && pts.length >= 2 && esCampo(p);
    if (dest) { destM = m; destBase = base; }
    // el cartel, al lado contrario de por donde llega y sale la ruta (que nunca tape la línea)
    let dx = 0; for (const q of [pts[i - 1], pts[i + 1]]) if (q) { const ex = (q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180); dx += ex / (Math.hypot(ex, q.lat - p.lat) || 1); }
    const izq = dx > 0.2;
    m._izq = izq; if (et) m.bindTooltip(base + (dest ? mangaSig : ''), {permanent: true, direction: izq ? 'left' : 'right', offset: [izq ? -11 : 11, 0], className: 'rnomtip' + (dest ? ' dest' : i ? ' medio' : ''), opacity: 1, interactive: false});
    m.on('dragstart', () => { sel = null; CV().map.closePopup(); m.closeTooltip(); empiezaArrastre(m); });
    m.on('drag', e => { live(i, e.target.getLatLng()); marcaIman(dondeSuelta(m)); });
    m.on('dragend', () => { const ll = dondeSuelta(m); finArrastre(); mueve(i, snap(ll)); });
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
  if (!act && hayAct()) for (const m of ms) m.options.nocabina = true;      // (la planta de la cabina enseña los puntos de la activa, no estos: numerosAct)
  dots = L.layerGroup(ms).addTo(map); pintaCarteles(); flechas();
}
// flechas de viento sobre la ruta: el viento previsto a la altitud de cada tramo y a la hora a la que pasas, cada ~100 px
// (sin tapar el rótulo del centro del tramo). Apuntan hacia donde sopla; verde si te empuja, rojo si te frena, gris cruzado.
const vMapaOn = () => localStorage.getItem('pistalibre-mapa-viento') !== '0';
let flechasL = null;
// Los carteles y las flechas de viento dependen del zoom (se ponen según los píxeles de cada tramo), así que se calculan para cada mapa (el principal y la planta del
// simulador, que tiene su propio zoom). Llevan «porZoom» para que la planta no los copie del principal.
// Ninguno tapa una ruta ni a otro cartel (rotulos.js): los nombres de los extremos, los puntos del perfil, el rumbo y la altitud de cada tramo, y cuál es la otra ruta
const pxDe = (map, p) => { const q = map.latLngToContainerPoint([p.lat, p.lon]); return [q.x, q.y]; };
let cajas = [];      // el tamaño y el lado del cartel de cada punto, medidos en el mapa principal
function lineasPx(map) { const L = [pts.map(p => pxDe(map, p))], act = cual === 'rec', p = otro.pts; if (p.length > 1 && (act || localStorage.getItem(VERKEY) !== '0')) L.push(p.map(q => pxDe(map, q))); return L; }
function nombresLibres(map) {
  cajas = []; if (!dots || !pts.length) return; const L_ = lineasPx(map), U = CV().rotulos.hueco(L_, L_[0].map(([x, y]) => ({x, y, w: 20, h: 20, a: 0})));
  dots.eachLayer(m => { const i = m.options.punto, t = i != null && m.getTooltip?.(), e = t && m.getElement() && t.getElement(); if (!e || !e.offsetWidth) return; const w = e.offsetWidth, h = e.offsetHeight, [x, y] = L_[0][i], s = m._izq ? -1 : 1;
    const C = [[s, 0], [s, -1], [s, 1], [0, -1], [0, 1], [-s, 0], [-s, -1], [-s, 1]].map(([a, b]) => ({x: x + a * (11 + w / 2), y: y + b * (a ? h / 2 + 3 : 12 + h / 2), w, h, a: 0, l: [a, b]})), c = U.sitio(C) || C[0], [a, b] = c.l;
    cajas.push({i, w, h, dx: c.x - x, dy: c.y - y}); t.options.direction = a < 0 ? 'left' : a > 0 ? 'right' : b < 0 ? 'top' : 'bottom'; t.options.offset = L.point(a * 11, a ? b * (h / 2 + 3) : b * 12); t.update();
  });
}
function pintaCarteles() {
  if (cual !== foco()) return void setTimeout(pintaCarteles); const map = CV().map; cartL?.remove(); cartL = null; if (!pts.length || !rutaVisible()) { map.getContainer().classList.remove('rlejos'); if (!otraL) return; }
  if (rutaVisible()) nombresLibres(map); const ms = [...rotulos(map), ...marco(map)]; if (ms.length) cartL = L.layerGroup(ms).addTo(map); CV().pintaNombres?.();
}
// lo que ocupan las rutas y sus carteles en el mapa principal, para que los nombres de los campos no se pongan encima (app.js)
function ocupa() {
  if (!cartL && !line) return []; const C = []; for (const l of lineasPx(CV().map)) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.min(400, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)) || 1; for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; C.push({x0: x - 4, x1: x + 4, y0: y - 4, y1: y + 4}); } }
  const z = CV().map.getContainer().getBoundingClientRect(); for (const m of cartL?.getLayers() || []) { const r = (m.getElement()?.querySelector('b,span') || (m.options.icon.options.className === 'rmarco' ? m.getElement() : null))?.getBoundingClientRect(); if (r?.width) C.push({x0: r.x - z.x, x1: r.right - z.x, y0: r.y - z.y, y1: r.bottom - z.y}); }
  return C;
}

// con el mapa muy alejado la ruta es una rayita: un recuadro fino la señala. Solo mientras mide poco en la pantalla
function marco(map) {
  const C = map.getContainer(), R = [...(pts.length > 1 && rutaVisible() ? [pts] : []), ...(otraL ? [otro.pts] : [])].map(P => { const q = P.map(p => pxDe(map, p)), x = q.map(p => p[0]), y = q.map(p => p[1]); return {a: Math.min(...x), b: Math.min(...y), c: Math.max(...x), d: Math.max(...y)}; }).filter(r => Math.max(r.c - r.a, r.d - r.b) < 170);
  const ve = map.getZoom() <= 8 && !CV().routeMode && R.length > 0; C.classList.toggle('rlejos', ve); if (!ve) return [];
  const m = 13; for (const r of R) { r.a -= m; r.b -= m; r.c += m; r.d += m; }
  if (R.length > 1 && R[0].a < R[1].c && R[1].a < R[0].c && R[0].b < R[1].d && R[1].b < R[0].d) { const [p, q] = R.splice(0); R.push({a: Math.min(p.a, q.a), b: Math.min(p.b, q.b), c: Math.max(p.c, q.c), d: Math.max(p.d, q.d)}); }
  return R.map(r => { const w = Math.round(Math.max(38, r.c - r.a)), h = Math.round(Math.max(38, r.d - r.b)); return L.marker(map.containerPointToLatLng([(r.a + r.c) / 2, (r.b + r.d) / 2]), {interactive: false, keyboard: false, pane: 'rutalbl', porZoom: true, icon: L.divIcon({className: 'rmarco', iconSize: [w, h], html: ''})}); });
}
function rotulos(map) {
  const ms = [], V = CV().vientos, T = CV().rotulos, L_ = lineasPx(map), P = L_[0], niv = nivelRotulos(map), ve = rutaVisible() && pts.length > 1, U = T.hueco(L_, [...P.map(([x, y]) => ({x, y, w: 24, h: 24, a: 0})), ...cajas.filter(c => P[c.i]).map(c => ({x: P[c.i][0] + c.dx, y: P[c.i][1] + c.dy, w: c.w, h: c.h, a: 0}))]);
  const pon = (la, lo, cls, html, pane = 'rutalbl') => ms.push(L.marker([la, lo], {interactive: false, keyboard: false, pane, porZoom: true, icon: L.divIcon({className: cls, iconSize: [0, 0], html})}));
  // los puntos del perfil que no son de la ruta (fin de subida, inicio de bajada, lo más alto): el rombo, siempre; su altitud, donde quepa
  if (ve) { const H = CV().perfil?.ruta?.()?.hitos || [], Q = H.map(h => pxDe(map, h)); for (const [x, y] of Q) U.ocupado.push({x, y, w: 14, h: 14, a: 0});
    H.forEach((h, i) => { const a = pts[h.leg], b = pts[h.leg + 1], f = `${(Math.round(h.alt / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} ft`, izq = !(b && b.lat > a.lat === b.lon > a.lon); let c = null, t = ''; for (t of niv > 2 ? [`${h.n} ${f}`, f] : niv ? [f] : []) if ((c = U.sitio(T.alrededor(Q[i], T.ancho(t) + 14, 20, izq)))) break;
      pon(h.lat, h.lon, 'rhito', `<i></i>${c ? `<b style="left:${(c.x - Q[i][0] - c.w / 2).toFixed(0)}px;top:${(c.y - Q[i][1] - 10).toFixed(0)}px">${t}</b>` : ''}`, 'markerPane'); }); }
  // en cada tramo, al lado de la línea: rumbo verdadero y altitud, girados en el sentido del tramo
  if (ve) for (let i = 1; i < pts.length; i++) {
    const a = P[i - 1], b = P[i], px = Math.hypot(b[0] - a[0], b[1] - a[1]); if (px < 125) continue;      // si no cabe entre los dos puntos, no se pone; el viento, solo si cabe su línea
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); const flip = Math.abs(ang) > Math.PI / 2; if (flip) ang += Math.PI; const crs = String(Math.round(course(pts[i - 1], pts[i])) % 360).padStart(3, '0'), alt = legAlt(i - 1).toLocaleString('es-ES', {useGrouping: 'always'}), w = V?.leg(i - 1);
    const uno = `${flip ? '◀ ' : ''}${crs}° · ${alt} ft${flip ? '' : ' ▶'}`, dos = w && px > 270 ? `viento ${V.p3(w.dir)}°/${w.kt} kt · GS ${CV().uv.txt(w.gs)}` : '', n = [-Math.sin(ang), Math.cos(ang)];
    for (const [t, W, h] of [...(dos ? [[`${uno}<br><small>${dos}</small>`, Math.max(T.ancho(uno, 11), T.ancho(dos, 10, 600)) + 16, 28]] : []), [uno, T.ancho(uno, 11) + 16, 16]]) {
      const c = U.sitio([0.5, 0.38, 0.62, 0.27, 0.73].flatMap(f => [-1, 1].map(s => ({x: a[0] + (b[0] - a[0]) * f + n[0] * s * (h / 2 + 7), y: a[1] + (b[1] - a[1]) * f + n[1] * s * (h / 2 + 7), w: W, h, a: ang, f, s})))); if (!c) continue;
      const p = pts[i - 1], q = pts[i]; pon(p.lat + (q.lat - p.lat) * c.f, p.lon + (q.lon - p.lon) * c.f, 'rlegl', `<span style="transform:translate(-50%,-50%) rotate(${(ang * 180 / Math.PI).toFixed(1)}deg) translateY(${c.s * (h / 2 + 7)}px)">${t}</span>`); break;
    }
  }
  // cuál es la otra ruta: su nombre, al lado de su línea
  if (L_[1] && otraL) { const Q = L_[1], act = cual === 'rec', t = act ? 'Activa' : 'Preparada', W = T.ancho(t) + 19, k = Math.floor((Q.length - 1) / 2), Z = Array.from({length: Q.length - 1}, (_, i) => i).sort((x, y) => Math.abs(x - k) - Math.abs(y - k));
    const c = niv && U.sitio(Z.flatMap(i => { const a = Q[i], b = Q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 40) return []; const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], d = Math.abs(n[0]) * W / 2 + Math.abs(n[1]) * 9 + 7; return [0.5, 0.3, 0.7].flatMap(f => [1, -1].map(s => ({x: a[0] + (b[0] - a[0]) * f + n[0] * d * s, y: a[1] + (b[1] - a[1]) * f + n[1] * d * s, w: W, h: 18, a: 0}))); }));
    if (c) { const ll = map.containerPointToLatLng([c.x, c.y]); pon(ll.lat, ll.lng, `rotra${act ? ' act' : ''}`, `<span>${t}</span>`); } }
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
// los puntos de la activa para la planta de la cabina cuando el mapa tiene delante la preparada, y por eso no se pueden copiar de él (#115)
const numerosAct = () => cual !== 'act' || foco() === 'act' || !rutaVisible() ? [] : pts.map((p, i) => {
  const m = L.marker([p.lat, p.lon], {interactive: false, keyboard: false, porZoom: true, icon: L.divIcon({className: 'rnum' + (p.usr ? ' usr' : ''), html: `${i + 1}`, iconSize: [22, 22]})}), et = etiqueta(p);
  if (et) m.bindTooltip(`<b>${esc(et)}</b>`, {permanent: true, direction: 'right', offset: [11, 0], className: 'rnomtip' + (i ? i === pts.length - 1 ? ' dest' : ' medio' : ''), opacity: 1, interactive: false}); return m;
});
const porZoom = map => [...numerosAct(), ...rotulos(map), ...(pts.length > 1 && rutaVisible() ? flechasDe(map) : [])];
CV().map.on('zoomend', () => { if (CV().routeMode || pts.length > 1) drawMap(); });

// en el panel: que se está preparando la preparada, cuál se sigue y ⇄
// sin ninguna activa, la que se edita también lleva su «▶ Activar» (deseo de Agustín, 28/12/2026: editarla y seguirla de un toque, sin ir a la barra de rutas)
function pintaHueco() {
  const q = panel.querySelector('.rhueco'), A = hayAct() ? otro : null, sola = !A && pts.length > 1; q.hidden = !A && !sola; { const m = panel.querySelector('.ract'); m.hidden = q.hidden || pts.length < 2; m.title = A ? 'Dejar de editarla y seguir esta ruta. La que sigues ahora pasa a preparada' : 'Dejar de editarla y seguir esta ruta desde ya: pasa a ser la activa, en naranja'; } if (q.hidden) return;
  const h = A ? `<p><b>Preparada.</b> La activa, ${esc(con('act', nombreR))}, no se toca.</p><button type="button" data-cambia title="Dejar de editarla y seguir esta ruta. La que sigues ahora pasa a preparada"${pts.length < 2 ? ' disabled' : ''}>▶ Activar esta</button>`
    : `<p><b>Sin activar.</b> La ves en el mapa, pero no la sigues.</p><button type="button" data-cambia title="Dejar de editarla y seguir esta ruta desde ya: pasa a ser la activa, en naranja">▶ Activar</button>`; if (q._h !== h) q.innerHTML = q._h = h;
}
// «▶ Activar» del panel: como «Activar» en «Mis rutas», se deja de editar y se sigue (si no se puede, cambia() lo dice y se sigue editando)
const activaDesdePanel = () => { if (CV().routeMode && con('rec', () => pts.length > 1) && !CV().simTomas?.()) setMode(false); CV().log?.('ruta', '▶ Activar desde el panel de la ruta'); ord('ruta.activar'); };
function render() {
  CV().vientos?.ensure(); if (cual !== foco()) return void setTimeout(drawMap);      // (la que no se está viendo: basta con su línea)
  // la ruta entra en Francia: se descargan sus espacios aéreos, puntos VFR y campos (aunque no esté activada en Filtros)
  if (CV().loadPais && !CV().paisCargado('FR') && pts.some((p, i) => i && CV().paisAt?.((p.lat + pts[i - 1].lat) / 2, (p.lon + pts[i - 1].lon) / 2) === 'FR'
    || CV().paisAt?.(p.lat, p.lon) === 'FR')) CV().loadPais('FR');
  drawMap();
  if (!panel) return;
  fit(); pintaHueco();
  const kt = speed(), alt = cruise();
  const E = CV().espacios;
  if (pts.length > 1 && E?.ensure && !E.ready) { E.ready = true; Promise.resolve(E.ensure()).then(() => render()); }
  const ins = pts.length > 1 && CV().perfil ? CV().perfil.inside(pts, legAlt, kt) : null;
  let tot = 0, rows = '';
  const tw = legTimes();
  const di = panel.querySelector('.rdep');
  if (document.activeElement !== di) di.value = localInput(dep());
  const hs = horaSim() != null; di.disabled = hs; panel.querySelector('.rnow').hidden = hs || depMs == null;
  panel.querySelector('.rdepnote').textContent = hs ? '(la hora del simulador)' : depMs == null ? '(ahora)' : '';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = distNm(a, b), t = legMin(tw, i - 1) ?? d / kt * 60, bird = legBirds(a, b);
    tot += d;
    const L = ins?.legs[i - 1], H = altHtml(L, i - 1), NT = notamHtml(a, b, tw[i - 1]), wn = CV().vientos?.leg(i - 1), k = `${a.id}|${b.id}`, nNt = (NT.split('<details>')[0].match(/<span class="(?!off)/g) || []).length;
    const ch = [L?.length ? `<i>${L.length} ${L.length === 1 ? 'espacio' : 'espacios'}</i>` : '', nNt ? `<i class="mal">${nNt} NOTAM</i>` : '', wn ? `<i${wn.kt >= 25 ? ' class="mal"' : ''}>${V3(wn.dir)}°/${wn.kt} kt</i>` : '', bird?.rank >= 2 ? '<i class="mal">Buitres</i>' : ''].join('');
    rows += `<li><details data-tr="${esc(k)}"${abiertos.has(k) ? ' open' : ''}><summary title="Ver u ocultar los detalles del tramo"><b>${esc(name(a))} → ${esc(name(b))}</b><span>${d.toFixed(0)} NM · ${V3(Math.round(course(a, b)) % 360)}° · ${hhmm(t)} · ${mil(legAlt(i - 1))} ft</span>${ch ? `<em>${ch}</em>` : ''}</summary>
      <div class="rpass">Pasas ${pass(tw[i - 1])}</div>${windHtml(i - 1, d)}
      ${bird ? `<div class="rbird r${bird.rank}">${bird.html}</div>` : ''}${espHtml(a, b)}${H}${NT}</details></li>`;
  }
  const when = CV().capas?.on.conv ? CV().capas.whenText() : '';
  panel.querySelector('.redbtn').setAttribute('aria-pressed', editing);
  // la lista de edición no se rehace si no ha cambiado: si se cambiara el botón justo bajo el dedo (al llegar el viento,
  // el METAR o los NOTAM), el toque se perdería
  const rb = panel.querySelector('.rbody'), viejos = [...rb.querySelectorAll('.redit, .rinsbar')];
  rb.innerHTML = editing && pts.length ? `<p class="rhint">Cambia el orden (↑ ↓), quita puntos (✕) o mete puntos nuevos en medio (＋ y luego mantén pulsado en el mapa).</p>${editHtml()}`
    : pts.length < 2
    ? `<p class="rhint">${pts.length ? `Salida: <b>${esc(pts[0].n)}</b>. ` : ''}Haz clic en los aeródromos del mapa, en orden, para añadirlos a la ruta. Los triángulos <span class="vfrkey"></span> son puntos de notificación VFR de ENAIRE (lleno: obligatorio; hueco: a petición; verde: de ruta VFR; círculo: de referencia): también se pueden añadir. El botón «Puntos VFR» los oculta o los muestra.</p>`
    : `<p class="rtot"><b>${esc(name(pts[0]))} → ${esc(name(pts[pts.length - 1]))}</b><span>${tot.toFixed(0)} NM · ${hhmm(totMin(tw))} · llegas a las ${loc(tw[tw.length - 1][1])}</span></p>
      ${ins?.clr && ins.clr.c < 500 ? `<p class="rwarn">¡Ojo! Pasas a ${mil(ins.clr.c)} ft del relieve${ins.real ? '' : ' (relieve aproximado)'} a ${ins.clr.d.toFixed(0)} NM: sube ese tramo.</p>` : ''}
      <ol class="rlegs">${rows}</ol>
      ${etaTafHtml()}
      ${metarRouteHtml()}
      <details class="rexp"><summary title="De dónde salen los datos de los tramos">Cómo se calcula</summary><p>${perfTxt()}. Rumbo verdadero y distancia ortodrómica. «Entras en» va a la altitud de cada tramo, contando la subida y la bajada${ins && !ins.real ? ', con el relieve aproximado: abre el perfil para cargar el real' : ''}.</p><p>Activa «Buitres» o «Altura de las térmicas» en las capas para ver el riesgo de cada tramo, y los espacios aéreos en Filtros para ver cuáles cruza.${when ? ` Buitres a la hora elegida en su panel: ${esc(when)}.` : ''}</p></details>`;
  for (const v of viejos) { const n = rb.querySelector('.' + v.classList[0]); if (n && n.outerHTML === v.outerHTML) n.replaceWith(v); }
  panel.querySelector('.rsum').innerHTML = pts.length > 1 ? `<span>${tot.toFixed(0)} NM<span class="rlar rtmp"> · ${hhmm(totMin(tw))}</span></span><i> · </i><span><span class="rlar">llegada</span><span class="rcor">lleg.</span> ${loc(tw[tw.length - 1][1])}</span>` : pts.length ? 'Añade otro punto' : 'Mantén pulsado un campo';
  panel.querySelector('.rund2').disabled = !pts.length;
  for (const b of panel.querySelectorAll('.redbtn, .rrev, .rclr, .rsave')) b.disabled = !pts.length;
  for (const b of panel.querySelectorAll('.rprof, .r3db, .rdens')) b.disabled = pts.length < 2;
  CV().revisaRuta?.chapa(panel.querySelector('.rrevi'));
  { const b = panel.querySelector('.roptb'), hay = pts.length > 1; b.lastChild.textContent = hay ? 'Recalcular' : 'Óptima'; b.title = hay ? 'Volver a calcularla con el viento, el relieve y los espacios: de esta ruta solo se usan la salida y la llegada' : 'Buscar la mejor ruta entre dos campos, con el viento, el relieve y los espacios aéreos'; }
  { const b = panel.querySelector('.rcierra'); b.disabled = !cerrada() && !cerrable(); b.setAttribute('aria-pressed', String(!!cerrada())); b.title = cerrada() ? 'Quitar la vuelta al punto de salida' : 'Volver al punto de salida: la ruta acaba donde empieza'; }
  panel.querySelector('.rgpx').disabled =  panel.querySelector('.rsd').disabled = panel.querySelector('.rfpl').disabled = panel.querySelector('.rplan').disabled = panel.querySelector('.rcopy').disabled = pts.length < 2;
}

// Editando la ruta (todo con pulsación larga): un punto de la ruta, o el circulito de en medio de un tramo, se coge y va con el dedo hasta que lo sueltas (agarra). Si lo sueltas
// sin moverlo, el punto abre su tarjeta (mover, meter después, eliminar);
// «Mover» deja el punto seleccionado y la siguiente pulsación larga lo lleva allí. El circulito de en medio de un
// tramo deja preparado meter un punto en ese tramo. Con ratón, además, se pueden arrastrar.
let sel = null, meter = null;
const raton = () => matchMedia('(pointer: fine)').matches;
function tarjeta(i) {
  const p = pts[i]; if (!p) return;
  const b = (a, t, c = '') => `<button type="button" data-acc="${a}"${c ? ` class="${c}"` : ''}>${t}</button>`;
  const html = `<div class="wpacc"><b>${i + 1}. ${esc(name(p))}</b><small>${esc(p.n)}${pasoDe(i) != null ? ` · se cruza a ${pasoDe(i).toLocaleString('es-ES', {useGrouping: 'always'})} ft` : ''}</small>
    <div class="wpbtn">${sel === i ? b('nomover', 'Dejar de mover') : b('mover', '✥ Mover')}${b('ins', '＋ Meter después')}${pasoDe(i) != null ? b('nopaso', 'Quitar su altitud') : ''}${!i && cerrable() ? b('cierra', '↩ Volver aquí al final') : ''}${(!i || i === pts.length - 1) && cerrada() ? b('abre', '↪ No volver a la salida') : ''}${CV().byId?.[p.id] ? b('ficha', 'Ver ficha') : ''}${b('del', '🗑 Eliminar', 'wpdel')}</div></div>`;
  const pop = L.popup({closeButton: true, autoPan: true, offset: [0, -6], maxWidth: 260}).setLatLng([p.lat, p.lon]).setContent(html).openOn(CV().map);
  pop.getElement()?.addEventListener('click', e => {
    const a = e.target.closest('[data-acc]')?.dataset.acc; if (!a) return;
    CV().map.closePopup(pop);
    if (a === 'mover') { sel = i; meter = null; drawMap(); CV().toast(`Mantén pulsado en el mapa donde quieras llevar ${name(p)}.`); }
    else if (a === 'nomover') { sel = null; drawMap(); }
    else if (a === 'ficha') CV().muestraCampo(p.id, false);
    else if (a === 'nopaso') ord('ruta.punto.altitud', {punto: i + 1});
    else if (a === 'del') { CV().tiembla?.(); edAct('del', i); }
    else if (a === 'ins') edAct('ins', i);
    else if (a === 'cierra') cierra(true);
    else if (a === 'abre') cierra(false);
  });
}
function selecciona(i) { tarjeta(i); }
// un punto cogido con el dedo: i, el que se mueve; mete, si es uno nuevo en el tramo que acaba en i. act: lo que se hace si se suelta sin haberlo movido
let arr = null;
function agarra(i, mete, act, id) {
  if (arr) return; const map = CV().map, C = map.getContainer(), q = mete ? {lat: (pts[i - 1].lat + pts[i].lat) / 2, lon: (pts[i - 1].lon + pts[i].lon) / 2} : pts[i], u0 = {...(CV().puntero || CV().pulsado)}, ll0 = pts.map(p => [p.lat, p.lon]), cc = !mete && cerrada() && (!i || i === pts.length - 1);
  const mira = L.marker([q.lat, q.lon], {interactive: false, keyboard: false, pane: 'rutalbl', icon: L.divIcon({className: 'rcogido', iconSize: [0, 0], html: '<i></i><b></b>'})}).addTo(map); let ll = null, u = u0, vez = 0;
  map.dragging.disable(); arr = true;
  const pinta = () => { const r = C.getBoundingClientRect(); ll = map.containerPointToLatLng([u.x - r.left, u.y - r.top]); const a = snapCand(ll), v = a ? [a.lat, a.lon] : [ll.lat, ll.lng], t = ll0.slice(); if (mete) t.splice(i, 0, v); else { t[i] = v; if (cc) t[0] = t[t.length - 1] = v; } line?.setLatLngs(t); mira.setLatLng([ll.lat, ll.lng]);
    const k = i, n = [t[k - 1], t[k + 1]].filter(Boolean).map(z => `${(CV().km({lat: v[0], lon: v[1]}, {lat: z[0], lon: z[1]}) / 1.852).toFixed(1).replace('.', ',')} NM`); const b = mira.getElement()?.querySelector('b'); if (b) { b.innerHTML = `${a ? `→ ${esc(name(a))}` : 'Punto libre'}<small>${n.join(' · ')}</small>`; const e = b.offsetWidth / 2 + 6, x = u.x - r.left; b.style.setProperty('--dx', `${Math.max(e - x, Math.min(0, r.width - e - x))}px`); b.classList.toggle('abajo', u.y - r.top < 190); } };
  // al llegar al borde, el mapa corre
  const borde = () => { if (!arr) return; vez = requestAnimationFrame(borde); if (!ll) return; const r = C.getBoundingClientRect(), x = u.x - r.left, y = u.y - r.top, v = (p, m) => p < 34 ? -5 : p > m - 34 ? 5 : 0, d = [v(x, r.width), v(y, r.height)]; if (d[0] || d[1]) { map.panBy(d, {animate: false}); pinta(); } };
  const mv = e => { if (e.pointerId !== id) return; u = {x: e.clientX, y: e.clientY}; if (!ll) { if (Math.hypot(u.x - u0.x, u.y - u0.y) < 7) return; sel = meter = null; map.closePopup(); C.classList.add('rarrastra'); borde(); } pinta(); };
  const fin = suelta => { for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', ca], ['pointerdown', otro2]]) removeEventListener(t, f, true); cancelAnimationFrame(vez); mira.remove(); map.dragging.enable(); C.classList.remove('rarrastra'); arr = null;
    if (!ll) { drawMap(); return suelta && act(); } const z = document.elementFromPoint(u.x, u.y); if (!suelta || !z || !C.contains(z)) { drawMap(); if (suelta) CV().toast('Lo has soltado fuera del mapa: el punto se queda donde estaba.', 4000); return; }
    const a = snap(ll); if (!mete) return mueve(i, a); mete1(i, a); };
  const up = e => { if (e.pointerId === id) fin(true); }, ca = e => { if (e.pointerId === id) fin(false); }, otro2 = e => { if (e.pointerId !== id) fin(false); };      // (otro dedo: se deja como estaba)
  for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', ca], ['pointerdown', otro2]]) addEventListener(t, f, true);
}
// ¿hay debajo del dedo un punto de la ruta que se está editando? (app.js: se coge antes)
CV().rutaCerca = (x, y) => { if (!CV().edMapa() || raton()) return false; const map = CV().map, r = map.getContainer().getBoundingClientRect(), P = pts.map(p => map.latLngToContainerPoint([p.lat, p.lon])), ve = q => Math.hypot(q.x - x + r.left, q.y - y + r.top) < 24; return P.some((p, i) => ve(p) || i && P[i - 1].distanceTo(p) >= 70 && ve(P[i - 1].add(p).divideBy(2))); };
// ruta cerrada: acaba en el mismo punto del que sale (vuelta al campo de salida)
const cerrada = () => pts.length >= 3 && pts[0].id === pts[pts.length - 1].id;
const cerrable = () => pts.length >= 2 && pts[0].id !== pts[pts.length - 1].id;
function cierra(v) {
  if (v ? !cerrable() : !cerrada()) return;
  if (!ord(v ? 'ruta.cerrar' : 'ruta.abrir').ok) return;
  CV().toast(v ? `La ruta acaba volviendo a ${name(pts[0])}. Los puntos que añadas irán antes de la vuelta.` : `Sin vuelta: la ruta acaba ahora en ${name(pts[pts.length - 1])}.`, 3500);
}
function mueve(i, a) {
  sel = null; if (!ord('ruta.mover', {punto: i + 1, sitio: a}).ok) return drawMap();
  CV().toast(`Punto ${i + 1} movido a ${name(a)}`);
}
// uno nuevo en el tramo que acaba en i
function mete1(i, a) { if (!ord('ruta.insertar', {punto: i + 1, sitio: a}).ok) return drawMap(); CV().toast(`${name(a)} metido entre ${name(pts[i - 1])} y ${name(pts[i + 1])}`); }
CV().rutaAccion = () => sel != null && pts[sel] ? `Mantén pulsado donde quieras llevar ${name(pts[sel])} (o mantén pulsado sobre él para dejar de moverlo).`
  : meter != null && pts[meter] ? `Mantén pulsado donde quieras el nuevo punto entre ${name(pts[meter - 1])} y ${name(pts[meter])}.` : null;
function add(a) {
  if (sel != null && pts[sel]) return mueve(sel, a);
  if (meter != null && pts[meter]) {             // punto nuevo en el tramo elegido con su circulito
    const k = meter; meter = null; return mete1(k, a);
  }
  if (insAt != null) {               // insertando en medio de la ruta
    const k = insAt; if (ord('ruta.insertar', {punto: k + 1, sitio: a}).ok) { insAt = k + 1; render(); } return;      // (y el siguiente, detrás de este)
  }
  const ce = cerrada(); if (!ord('ruta.anadir', {sitio: a}).ok) return;
  if (ce) return CV().toast(`${name(a)} añadido antes de volver a ${name(pts[0])}`);      // (ruta cerrada: los puntos nuevos, antes de la vuelta a la salida)
  if (!a.usr) CV().toast(`Añadido a la ruta: ${name(a)}${a.n && a.n !== name(a) ? ` · ${a.n}` : ''}`);
}

// ---------- editar una ruta ya creada: quitar, mover e insertar puntos ----------
let insAt = null, editing = false;
function edAct(act, k) {
  sel = null; meter = null; const ins = insAt;      // (una orden que cambia la ruta deja de insertar: aquí se sigue)
  if (act === 'del') {
    const n = name(pts[k]); if (!ord('ruta.quitar', {punto: k + 1}).ok) return; CV().toast(`${n} quitado de la ruta`);
    insAt = ins != null && ins > k ? ins - 1 : ins;
  } else if (act === 'up' || act === 'down') {
    const j = act === 'up' ? k - 1 : k + 1;
    if (j < 0 || j >= pts.length || !ord('ruta.pasar', {punto: k + 1, posicion: j + 1}).ok) return; insAt = ins;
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

// lo mismo que text(), por piezas, para el briefing en PDF (briefing.js)
// lo planeado de la ruta en primer plano, al momento (sin espacios ni NOTAM): para la lengüeta «Navegación» (navegacion.js, #76)
function nav() {
  if (pts.length < 2) return null; const tw = legTimes(), V = CV().vientos;
  const legs = pts.slice(1).map((b, i) => { const a = pts[i], w = V?.leg?.(i); return {de: name(a), a: name(b), nm: distNm(a, b), rumbo: course(a, b), min: legMin(tw, i), pasa: tw[i] || null, alt: legAlt(i), viento: w ? {dir: w.dir, kt: w.kt, gs: w.gs} : null}; });
  return {kt: speed(), salida: dep(), salidaPuesta: horaSim() != null || depMs != null, legs, min: totMin(tw), nm: legs.reduce((s, l) => s + l.nm, 0), puntos: pts.map(p => ({n: name(p), lat: p.lat, lon: p.lon}))};
}
async function datos() {
  const kt = speed(), cross = await CV().espacios?.forCopy?.(); await CV().espacios?.ensure?.();
  const tw = legTimes(), V = CV().vientos, N = CV().notam;
  const legs = pts.slice(1).map((b, i) => { const a = pts[i], w = V?.leg(i), nt = N?.on && N.loaded ? N.forLeg(a, b, true, tw[i]) : null;
    return {de: name(a), a: name(b), nm: distNm(a, b), rumbo: Math.round(course(a, b)) % 360, min: legMin(tw, i), alt: legAlt(i), pasa: tw[i] ? [tw[i][0], tw[i][1]] : null,
      viento: w ? {dir: w.dir, kt: w.kt, cara: w.head, hdg: w.hdg, gs: w.gs} : null,
      espacios: cross ? (cross(a, b) || []).map(it => ({n: it.n, c: it.c, lo: it.lo, hi: it.hi, f: it.f})) : null,
      notam: nt ? nt.map(it => ({n: it.n, lo: it.lo, hi: it.hi, ahora: N.now(it, tw[i]), cuando: N.when(it)})) : null}; });
  return {nombre: pts.map(name).join(' – '), salida: dep(), salidaPuesta: horaSim() != null || depMs != null, kt, perf: perfTxt(), legs, min: totMin(tw), nm: legs.reduce((s, l) => s + l.nm, 0),
    radio: CV().radio?.texto?.() || '', wx: wxText(), puntos: pts.map(p => ({n: p.n, icao: p.icao || '', id: p.id, lat: p.lat, lon: p.lon, fq: pfq(p)}))};
}

function gpx() {
  const x = s => String(s).replace(/[<>&"']/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'}[c]));
  const title = pts.map(name).join('-');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pista Libre" xmlns="http://www.topografix.com/GPX/1/1">
<rte><name>${x(title)}</name>
${pts.map(p => `<rtept lat="${p.lat}" lon="${p.lon}"><name>${x(p.icao || p.n.slice(0, 20))}</name>${p.vfr ? `<type>${p.nav ? 'NAV' : 'VFR'}</type>` : ''}<desc>${x(p.n)}</desc></rtept>`).join('\n')}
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
const ico = k => CV().ic?.(k, 22) || `<i data-ic="${k}"></i>`;      // (si modos.js aún no ha cargado, los pone él)
const copiaTexto = async () => {
    const t = await text();
    try { await navigator.clipboard.writeText(t); CV().toast('Ruta copiada con los espacios aéreos y sus frecuencias.'); }
    catch { CV().pide({t: 'Copia la ruta', v: t, d: 'No se ha podido copiar sola: selecciona el texto y cópialo.', largo: true, ver: true}); }
};
const ord = (id, a = {}, c) => CV().ordenes.dedo(id, a, c);      // (cada botón lanza su orden: ordenesruta.js)
const telefono = () => !document.body.classList.contains('ancho');
const Panel = L.Control.extend({options: {position: 'bottomright'}, onAdd() {
  const el = L.DomUtil.create('div', 'tpanel rpanel');
  el.innerHTML = `<div class="thead"><b class="ttl">Ruta</b><span class="tsum rsum"></span>
      <button type="button" class="ract" hidden aria-label="Activar esta ruta">▶ Activar</button><button type="button" class="rund2" title="Quitar el último punto" aria-label="Deshacer: quitar el último punto">↶</button><button type="button" class="tmin" aria-expanded="true">▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
      <div class="rhueco" hidden></div>
      <div class="rmos">
        <button type="button" class="rprof" data-ord="ver perfil" title="Ver el perfil de la ruta en grande, en su ventana: terreno, espacios aéreos, altitud, nubes y viento">${ico('perfil')}Perfil en grande</button>
        <button type="button" class="r3db" data-ord="ver ruta 3d" title="La ruta entera en una maqueta del terreno, con los espacios aéreos en bloques: se gira en cualquier dirección">${ico('esp')}En 3D</button>
        <button type="button" class="roptb" title="Buscar la mejor ruta entre dos campos, con el viento, el relieve y los espacios aéreos">${ico('dir')}<span>Óptima</span></button>
        <button type="button" class="rsave" title="Guardar esta ruta en el dispositivo para usarla otro día">${ico('guarda')}Guardar</button>
      </div>
      <div class="rtabs" role="tablist" aria-label="Partes de la ruta"><button type="button" role="tab" data-rt="tramos" aria-selected="true" title="Los puntos y los tramos, con lo que cruza cada uno">Tramos</button><button type="button" role="tab" data-rt="avion" aria-selected="false" title="Hora de salida, velocidades y altitud">Hora y avión</button><button type="button" role="tab" data-rt="mas" aria-selected="false" title="Consultar, llevártela a otra app o quitarla">Más</button></div>
      <section class="rtab" data-rs="tramos">
        <div class="rfil"><button type="button" class="redbtn" aria-pressed="false" title="Quitar, mover o insertar puntos en la ruta">Editar puntos</button><button type="button" class="rrev" data-ord="ruta invertir" title="Invertir el sentido de la ruta">Invertir</button><button type="button" class="rcierra" title="Volver al punto de salida: la ruta acaba donde empieza">Con vuelta</button><button type="button" class="rrevi" data-ord="ruta revisar">Que la revise Maverick</button></div>
        <div class="rbody"></div>
      </section>
      <section class="rtab rcam" data-rs="avion" hidden>
        <label class="rdepl" title="Hora de salida (hora local del dispositivo): cuenta para el viento, los NOTAM y la hora de llegada"><b>Salida</b> <small class="rdepnote"></small><span><input class="rdep" type="datetime-local"><button type="button" class="rnow" data-ord="ruta salida ahora" hidden title="Volver a salir ahora">Ahora</button></span></label>
        <fieldset><legend>Crucero</legend><label title="Velocidad de crucero"><span><input class="rkt" type="number" min="30" max="560" step="5" inputmode="numeric"><i class="uvel">${CV().uv.u}</i></span></label><label title="Altitud de crucero. La de cada tramo se cambia en el perfil"><span><input class="ralt" type="number" min="500" max="19500" step="500" inputmode="numeric"><i>ft</i></span></label></fieldset>
        <fieldset title="Cuentan en los tiempos y en el perfil vertical. Vacía, la velocidad de subida es el 80 % de la de crucero"><legend>Subida</legend><label title="Velocidad de subida"><span><input class="rck" type="number" min="30" max="560" step="5" inputmode="numeric"><i class="uvel">${CV().uv.u}</i></span></label><label title="Régimen de subida"><span><input class="rfpm" type="number" min="100" max="3000" step="50" inputmode="numeric"><i>ft/min</i></span></label></fieldset>
        <fieldset title="Cuentan en los tiempos y en el perfil vertical. Vacía, la velocidad de bajada es la de crucero"><legend>Bajada</legend><label title="Velocidad de bajada"><span><input class="rdk" type="number" min="30" max="560" step="5" inputmode="numeric"><i class="uvel">${CV().uv.u}</i></span></label><label title="Régimen de bajada"><span><input class="rdfpm" type="number" min="100" max="3000" step="50" inputmode="numeric"><i>ft/min</i></span></label></fieldset>
      </section>
      <section class="rtab rmas" data-rs="mas" hidden>
        <h4>Consultar</h4><div class="rfil"><button type="button" class="rdens" data-ord="ver densidad" title="La densidad del aire en cada punto a la hora a la que pasas: pista necesaria para despegar y aterrizar, potencia y subida máxima">Densidad y pista</button><button type="button" class="rradio" data-ord="ver radio de la ruta" title="Radio: plan de frecuencias de la ruta, llamadas ya rellenadas, bloc y chuleta">Radio</button><button type="button" class="rplan" data-ord="ver plan de vuelo" title="Plan de vuelo OACI con esta ruta: practicarlo en el simulador o prepararlo para la oficina">Plan de vuelo</button></div>
        <h4>Ver en el mapa</h4><div class="rfil"><button type="button" class="minitgl" aria-pressed="${localStorage.getItem('pistalibre-miniperfil') !== '0'}" title="Activar o desactivar el perfil pequeño al pie del mapa">Mini perfil</button><button type="button" class="rntmb" aria-pressed="${CV().notam?.on !== false}" title="Ver u ocultar los NOTAM de zona de la ruta (ENAIRE)">NOTAM</button><button type="button" class="rvfrp" aria-pressed="true" title="Ver u ocultar los puntos de notificación VFR">Puntos VFR</button></div>
        <h4>Llevártela</h4><div class="rfil"><button type="button" class="rcopy" data-ord="ruta texto" title="Copiar la ruta como texto">Copiar</button><button type="button" class="rpdf" data-ord="ruta informe" title="Briefing en PDF: tramos, perfil, peso y centrado, campos, espacios, NOTAM y tiempo, para imprimir o llevar">Briefing PDF</button><button type="button" class="rgpx" data-ord="ruta exportar gpx" title="Descargar la ruta en GPX (Garmin, SkyDemon, OzRunways…)">GPX</button><button type="button" class="rsd" data-ord="ruta exportar flightplan" title="Descargar la ruta para SkyDemon (.flightplan), con la altitud de cada tramo">SkyDemon</button><button type="button" class="rfpl" data-ord="ruta exportar fpl" title="Descargar la ruta para Garmin Pilot y ForeFlight (.fpl)">Garmin / ForeFlight</button></div>
        <h4>Rutas</h4><div class="rfil"><button type="button" class="rmis" data-ord="ver mis rutas" title="Ver y cargar las rutas guardadas">Mis rutas</button><button type="button" class="rclr" title="Quitar la ruta del mapa. Las guardadas en «Mis rutas» no se tocan">Quitar ruta</button></div>
      </section>
    </div>`;
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const q = s => el.querySelector(s);
  // las casillas: mientras se escribe («4», «45»…) solo cuenta lo que ya vale; al salir, la casilla enseña lo que ha quedado
  const cas = (s, id, a, x, lo, hi) => { const i = q(s), de = x ? v => CV().uv.de(v) : v => +v; i.addEventListener('input', () => { const v = i.value.trim() === '' ? null : de(i.value); if (v == null ? a.auto : v >= lo && v <= hi) ord(id, {...a.d, ...(v == null ? {} : {[x ? 'nudos' : 'pies']: v})}); }); i.addEventListener('change', () => ponCampos()); };
  cas('.rck', 'ruta.velocidad', {d: {fase: 'subida'}, auto: true}, true, 30, 300); cas('.rdk', 'ruta.velocidad', {d: {fase: 'bajada'}, auto: true}, true, 30, 300); cas('.rkt', 'ruta.velocidad', {d: {fase: 'crucero'}}, true, 30, 300);
  cas('.rfpm', 'ruta.regimen', {d: {fase: 'subida'}, auto: true}, false, 100, 3000); cas('.rdfpm', 'ruta.regimen', {d: {fase: 'bajada'}, auto: true}, false, 100, 3000); cas('.ralt', 'ruta.altitud', {d: {tramos: 'respetar'}}, false, 500, 19500);
  q('.rkt').addEventListener('input', () => { q('.rck').placeholder = CV().uv.v(climbAuto()); q('.rdk').placeholder = CV().uv.v(speed()); clearTimeout(ktT); ktT = setTimeout(() => CV().notam?.refresh(), 400); });
  setTimeout(ponCampos);
  q('.rhueco').onclick = e => { if (e.target.closest('[data-cambia]')) activaDesdePanel(); }; q('.ract').onclick = activaDesdePanel;      // (el mismo, en la cabecera del panel plegado: en el teléfono, mientras se edita, el panel va plegado)
  el.addEventListener('click', e => CV().ordenes.clic(e));      // (los botones con data-ord: lo que pone ahí es la orden)
  q('.rsave').onclick = () => guardarRuta();
  q('.rdep').onchange = () => { const v = new Date(q('.rdep').value).getTime(); ord('ruta.salida', {}, {ms: Number.isFinite(v) ? v : null}); };
  // las tres partes de la ventana; siempre se abre por los tramos
  q('.rtabs').onclick = e => { const k = e.target.closest('[data-rt]')?.dataset.rt; if (!k) return; for (const b of el.querySelectorAll('[data-rt]')) b.setAttribute('aria-selected', String(b.dataset.rt === k)); for (const x of el.querySelectorAll('[data-rs]')) x.hidden = x.dataset.rs !== k; { const t = q('.tbody'); t.scrollTop += q('.rmos').getBoundingClientRect().bottom - t.getBoundingClientRect().top; } };
  q('.rbody').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.tr == null) return; d.open ? abiertos.add(d.dataset.tr) : abiertos.delete(d.dataset.tr); }, true);
  q('.rvfrp').onclick = () => ord('ver.capa', {capa: 'puntos-vfr', estado: vfrOn ? 'no' : 'si'});
  q('.rntmb').onclick = () => ord('ver.capa', {capa: 'notam', estado: CV().notam.on ? 'no' : 'si'});
  q('.redbtn').onclick = () => { editing = !editing; if (!editing) insAt = null; render(); };
  q('.rbody').addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) edAct(b.dataset.ed, +b.dataset.k);
    const m = e.target.closest('[data-ralt]'); if (m && ord('ruta.tramo.altitud', {tramo: +m.dataset.ralt + 1, pies: +m.dataset.v}).ok) CV().toast(`Tramo ${+m.dataset.ralt + 1} a ${(+m.dataset.v).toLocaleString('es-ES', {useGrouping: 'always'})} ft`); });
  q('.rcierra').onclick = () => cierra(!cerrada());
  q('.roptb').onclick = () => ord(pts.length > 1 ? 'ruta.recalcular' : 'ver.optima'); q('.rclr').onclick = quitarRuta;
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
  q('.rund2').onclick = () => { if (pts.length) ord('ruta.quitar', {punto: 'ultimo'}); };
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
  CV().routeMode = onMode; prep = onMode || prep && !!document.querySelector('dialog[open]');
  if (!hondo) trae(foco()); if (onMode && hayAct() && !pts.length && !CV().ruta?.sinCopia) { copiaAct(); CV().ruta.copiada = Date.now(); CV().toast('Editas una copia, en azul: la activa sigue igual. Mantén pulsado un campo para añadirlo. Cuando esté lista, «▶ Activar esta».', 7000); }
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
    else if (!pts.length) CV().toast('Modo ruta: mantén pulsados los campos, en orden, para añadirlos.');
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
  estEl.innerHTML = !hay ? `<span>✕ <b>Sin ruta</b>${vuelo ? '' : ' creada'}</span>${guardadas ? '<button type="button" data-re="mis">📂 Mis rutas</button>' : ''}${CV().caja?.hay ? '<button type="button" data-re="vuelos">Vuelos grabados</button>' : ''}`
    : act != null ? esDirecta() ? `<span>● <b>DIRECTO A ${esc(name(pts[1]))}</b> · ruta temporal</span>` : `<span>● <b>RUTA ACTIVADA</b> · ${nombre} · ${act < 0 ? 'hacia el punto 1' : `tramo ${act + 1}/${pts.length - 1}`}</span>`
    : `<span>○ Ruta <b>${nombre}</b> · ${nmTot.toFixed(0)} NM · <b>NO ACTIVADA</b>${vuelo ? '' : ' <small>(se activa en modo vuelo)</small>'}</span>` +
      (CV().routeMode ? '' : `<button type="button" data-re="ver" aria-pressed="${rutaVisible()}" title="${rutaVisible() ? 'Quitar la ruta del mapa (no se borra)' : 'Volver a ver la ruta en el mapa'}">${rutaVisible() ? '👁 Ocultar' : '👁 Ver ruta'}</button>`);
}
function onEstClick(e) {
  const b = e.target.closest('[data-re]'); if (!b) return;
  if (b.dataset.re === 'mis') abrirMisRutas();
  if (b.dataset.re === 'vuelos') CV().caja?.abre();
  if (b.dataset.re === 'ver') { localStorage.setItem(VERKEY, rutaVisible() ? '0' : '1'); drawMap(); }
}
document.addEventListener('click', e => { if (e.target.closest('.rutaest')) onEstClick(e); });

// ---------- rutas guardadas (en el dispositivo) ----------
const RUTAS_KEY = 'pistalibre-rutas';
function misRutas() { try { return JSON.parse(localStorage.getItem(RUTAS_KEY) || '[]'); } catch { return []; } /* (nada guardado, o estropeado: se empieza de cero) */ }
// de qué ruta guardada sale la que hay puesta: al guardarla después de cambiarla se propone su nombre y se pone al día, sin preguntar si se sustituye
const deRuta = v => { if (v === undefined) return de; de = v || ''; guardaHueco(); };
const ponRutas = l => { try { localStorage.setItem(RUTAS_KEY, JSON.stringify(l)); return true; } catch { CV().toast('No queda sitio en el aparato para guardar las rutas.', 6000); return false; } };
// cuál de las guardadas es la que hay puesta: como mucho UNA, aunque haya varias con los mismos puntos. Manda de cuál salió; si no se sabe, la que lleva las mismas altitudes
const mismasAlts = r => alts.every((a, i) => (a ?? null) === (r.alts?.[i] ?? null));
function cualEs(l = misRutas()) {
  if (pts.length < 2) return -1; const k = pts.map(p => p.id).join('|'), de = deRuta(), M = l.map((r, i) => r.ids.join('|') === k ? i : -1).filter(i => i >= 0);
  return M.find(i => l[i].n === de) ?? M.find(i => mismasAlts(l[i])) ?? M[0] ?? -1;
}
const puestaG = () => { const l = misRutas(); return l[cualEs(l)] || null; };
// la ruta que hay puesta tiene algo que se perdería al cambiarla por otra (no está guardada, o le has cambiado las altitudes)
const sinGuardar = () => { if (pts.length < 2 || esDirecta()) return false; const g = puestaG(); return !g || !mismasAlts(g) || JSON.stringify(g.w || {}) !== JSON.stringify(paso); };
// → el nombre con el que ha quedado, o null si no se guarda. La ventana no para el vuelo: se guarda la ruta tal como estaba al tocar «Guardar», en su hueco
async function guardarRuta() {
  if (pts.length < 2) { CV().toast('Crea primero una ruta de al menos dos puntos.'); return null; }
  const h = cual, de = deRuta(), nom = l => `${name(l[0])} → ${name(l[l.length - 1])}`, g = misRutas().find(r => r.n === de), ig = g?.ids.map(ptFromId),
    // (el nombre de la guardada de la que salió, si sigue siendo ella: con otra salida y otro destino, o si se llamaba «A → B» y ya no va de A a B, es otra ruta y no la pisa)
    e0 = g && g.ids[0] === pts[0].id, e1 = g && g.ids[g.ids.length - 1] === pts[pts.length - 1].id, auto = g && ig[0] && ig[ig.length - 1] && de === nom(ig), mia = !!g && (e0 && e1 || (e0 || e1) && !auto), def = mia ? de : nom(pts), igual = (r, n) => r.n.toLowerCase() === n.toLowerCase();
  const r = {ids: pts.map(p => p.id), alts: [...alts], w: {...paso}, nm: Math.round(pts.slice(1).reduce((s, b, k) => s + distNm(pts[k], b), 0)), p: Object.fromEntries(PARAMS.map(k => [k, pr(k) ?? null]))};
  const n = await CV().pide({t: 'Guardar la ruta', e: 'Nombre de la ruta', v: def, d: mia ? 'Con este nombre se pone al día la que ya tienes. Con otro, se guarda aparte.' : 'Puedes dejar este nombre o cambiarlo.',
    mira: n => misRutas().some(x => igual(x, n) && !(mia && x.n === de)) ? {aviso: `Ya tienes otra ruta «${n}». Si sigues, la sustituyes.`, ok: 'Sustituirla'} : null});
  return n && CV().ordenes.dedo('ruta.guardar', {nombre: n}, {h, r}).ok ? n : null;
}
// la guarda con ese nombre, sin preguntar: si ya hay una que se llama así, la pone al día. r: la ruta, como se guarda (sin ella, la que hay en el hueco h)
function guardarComo(n, {h = 'rec', r = null} = {}) {
  r ||= con(h, () => { const {n: _, ...x} = foto(); return {...x, nm: Math.round(pts.slice(1).reduce((s, b, k) => s + distNm(pts[k], b), 0))}; });
  const l = misRutas(), i = l.findIndex(x => x.n.toLowerCase() === n.toLowerCase()), nueva = {n, ...r, t: Date.now()}; if (i >= 0) l[i] = nueva; else l.unshift(nueva);
  if (!ponRutas(l)) return null; con(h, () => { if (pts.map(p => p.id).join('|') === r.ids.join('|')) deRuta(n); });
  CV().toast(i >= 0 ? `Ruta «${n}» puesta al día.` : `Ruta «${n}» guardada.`); estado(); return i >= 0 ? 'puesta al día' : 'guardada';
}
// pregunta, sin parar el vuelo, si se guarda la ruta que ha hecho la app (aipilot.js): un cartel con el nombre, que se va solo a los 30 s
const guardada = () => puestaG()?.n || null;
// quitar la ruta del mapa: se dice qué pasa con ella (si está guardada, si se pierde) y se ofrece lo que se suele querer hacer en su lugar
let qdlg = null;
function quitarRuta() {
  const ya = () => ord('ruta.vaciar', {}, {ya() { sel = meter = insAt = null; pts = []; alts = []; deRuta(''); save(); render(); }}); if (pts.length < 2) return ya();
  const g = puestaG(), igual = g && mismasAlts(g);
  const f = (x, t, d, c = '') => `<button type="button" class="hfila ${c}" data-q="${x}" title="${d}"><span><b>${t}</b><small>${d}</small></span></button>`;
  if (!qdlg) { qdlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja qruta'}); document.body.append(qdlg);
    qdlg.addEventListener('click', e => { const q = e.target === qdlg || e.target.closest('.v2x') ? 'no' : e.target.closest('[data-q]')?.dataset.q; if (!q) return; if (q !== 'guarda') qdlg.close();
      if (q === 'quita') ya(); if (q === 'guarda') guardarRuta().then(n => { if (n) { qdlg.close(); ya(); } }); }); }
  qdlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>¿Quitar la ruta?</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <p>${g ? `Desaparece del mapa, pero sigue guardada en «Mis rutas» como <b>${esc(g.n)}</b>${igual ? '.' : ', con las altitudes que tenía al guardarla.'}` : '<b>No está guardada.</b> Si la quitas, se pierde.'}</p>
    ${g ? '' : f('guarda', 'Guardarla y quitarla', 'Queda en «Mis rutas» para otro día')}${f('quita', g ? 'Quitarla del mapa' : 'Quitarla sin guardar', g ? 'La guardada no se toca' : 'No se puede recuperar', g ? '' : 'mal')}${f('no', 'Dejarla como está', 'No cambia nada')}`;
  qdlg.showModal();
}
let preg = null;
function pregunta(quien) {
  if (pts.length < 2 || guardada()) return;
  preg?.remove(); const r = {ids: pts.map(p => p.id), alts: [...alts], w: {...paso}, nm: Math.round(pts.slice(1).reduce((s, b, k) => s + distNm(pts[k], b), 0)), t: Date.now(), de: quien, p: Object.fromEntries(PARAMS.map(k => [k, pr(k) ?? null]))};
  const el = preg = Object.assign(document.createElement('form'), {className: 'guardaq'}), def = `${pts[0].usr ? 'Desde el aire' : name(pts[0])} → ${name(pts[pts.length - 1])}`;
  el.innerHTML = `<b>¿Guardas esta ruta?</b><input maxlength="60" aria-label="Nombre de la ruta" title="Con qué nombre se guarda" autocomplete="off"><div><button type="submit" title="Guardarla en «Mis rutas»">Guardar</button><button type="button" title="No guardarla">Ahora no</button></div>`;
  const i = el.querySelector('input'); i.value = def; const quita = () => { clearTimeout(tm); el.remove(); if (preg === el) preg = null; }; let tm = setTimeout(quita, 30000);
  i.onfocus = () => clearTimeout(tm); el.querySelector('[type=button]').onclick = quita;
  el.onsubmit = e => { e.preventDefault(); const l = misRutas(); let n = i.value.trim() || def, k = 2; const b = n; while (l.some(x => x.n.toLowerCase() === n.toLowerCase())) n = `${b} (${k++})`;   // (no pisa otra con el mismo nombre)
    l.unshift({n, ...r}); try { localStorage.setItem(RUTAS_KEY, JSON.stringify(l)); } catch { return CV().toast('No queda sitio en el aparato para guardarla.', 6000); } quita(); CV().toast(`Ruta «${n}» guardada en «Mis rutas».`); estado(); };
  document.body.append(el);
}
// poner una guardada como preparada (o, si es Maverick quien pilota, directamente de activa)
async function cargarRuta(r, enVuelo, hueco = 'rec') {
  if (r.ids.some(id => String(id).startsWith('vfr:')) && !Object.keys(vfrById).length) await loadVfr();
  if (!CV().paisCargado?.('FR') && r.ids.some(id => !ptFromId(id))) { await CV().loadPais('FR'); await loadVfr(); }
  const np = r.ids.map(ptFromId).filter(Boolean);
  if (np.length < 2) return CV().toast('No se pudo cargar esa ruta: faltan sus puntos.');
  con(hueco, () => {
    vacia(); pts = np; alts = np.length === r.ids.length ? [...(r.alts || [])] : []; paso = {...(r.w || {})}; for (const [k, v] of Object.entries(r.p || {})) v == null ? delete par[k] : par[k] = v;
    if (hueco === 'act') localStorage.removeItem(PREVIA); de = misRutas().some(x => x.n === r.n && x.ids.join() === r.ids.join()) ? r.n : '';      // (con el mismo nombre pero otros puntos no es la misma: al guardar, pisaría aquella)
    save();
  });
  acomoda();
  if (!enVuelo) CV().map.fitBounds(L.latLngBounds(np.map(p => [p.lat, p.lon])), {padding: [40, 40]});
  if (np.length < r.ids.length) { const f = r.ids.length - np.length; CV().log?.('ruta', `faltan ${f} puntos al cargar`, 1); CV().toast(`Ojo: ${f === 1 ? 'falta 1 punto que ya no está en los datos' : `faltan ${f} puntos que ya no están en los datos`}. La ruta «${r.n}» se ha cargado sin ${f === 1 ? 'él' : 'ellos'} y sin sus altitudes: revísala.`, 9000); }
  else if (hueco === 'rec') CV().toast(hayAct() ? `Preparada: «${r.n}».` : `Ruta «${r.n}» cargada.`); return true;
}
// cada ruta guardada, con lo que se puede hacer con ella: verla, activarla, editarla o borrarla. La usan «Mis rutas» y la lista del simulador (rutasim.js)
let pideBorrar = -1, borrada = null, ultB = null;
const listaRutas = {
  html() {
    const l = misRutas(), iA = hayAct() ? con('act', () => cualEs(l)) : -1, iR = con('rec', () => cualEs(l)), b = (k, i, t, d, c = '') => `<button type="button" class="${c}" data-ri="${i}" data-rk="${k}" title="${d}" aria-label="${d}">${t}</button>`;
    return `${borrada ? `<p class="rborr">Has borrado «${esc(borrada.r.n)}». <button type="button" data-ri="0" data-rk="vuelve" title="Volver a guardarla donde estaba">Deshacer</button></p>` : ''}<ul class="rlist">${l.map((r, i) => {
      const act = i === iA, es = act || i === iR, N = esc(r.n); return `<li class="rfila${act ? ' puesta' : es ? ' rec' : ''}"><button type="button" class="rver" data-ri="${i}" data-rk="ver" title="Ponerla como preparada, sin activarla"><b>${N}</b><small>${r.ids.length} puntos · ${r.nm ?? '?'} NM · ${new Date(r.t).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric'})}${es ? ` · <em>${act ? 'activa' : iA >= 0 || hayAct() ? 'preparada' : 'es la de ahora'}${act && i === iR ? ' y preparada' : ''}</em>` : ''}</small></button>
        <div class="rbts">${pideBorrar === i ? `<span>¿La borro?</span>${b('si', i, 'Borrar', `Borrar la ruta ${N}`, 'mal')}${b('no', i, 'No', 'Dejarla como está')}` : `${act ? b('para', i, '■ Desactivar', 'Dejar de seguirla') : b('activa', i, '▶ Activar', `Activar la ruta ${N}${hayAct() ? '. La que sigues pasa a preparada' : ''}`, 'si')}${b('edita', i, '✎ Editar', `Cambiar los puntos de la ruta ${N} en el mapa`)}${b('recalcula', i, '↻ Recalcular', `Calcular otra vez la ruta ${N}, usando solo su salida y su llegada`)}${b('borra', i, '🗑', `Borrar la ruta ${N}`, 'rdel')}`}</div></li>`; }).join('')}</ul>`;
  },
  // devuelve true si el toque era de la lista. H: {activa(r), edita(r), ver(r), para()}
  clic(e, rehaz, H) {
    const b = e.target.closest('[data-rk]'); if (!b) return false; const k = b.dataset.rk, i = +b.dataset.ri, l = misRutas(), r = l[i];
    if (k === 'vuelve') ord('ruta.recuperar'); else if (!r) return true;
    else if (k === 'borra') { pideBorrar = i; borrada = null; } else if (k === 'no') pideBorrar = -1;
    else if (k === 'si') { ord('ruta.borrar', {nombre: r.n}, {r}); pideBorrar = -1; }
    else { pideBorrar = -1; borrada = null; H[k]?.(r); return true; }
    rehaz(); estado(); return true;
  },
  limpia() { pideBorrar = -1; borrada = null; }
};
let rdlg = null, rpend = null;
const editaGuardada = () => { if (CV().modos?.crearRuta) CV().modos.crearRuta(); else if (!CV().routeMode) setMode(true); CV().toast(`Editando «${con('rec', () => deRuta())}». Al acabar, pulsa «Guardar» y se queda al día.`, 6000); };
function abrirMisRutas() {
  if (!rdlg) {
    rdlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja rutasg'});
    document.body.append(rdlg);
    // al poner otra, si la de ahora se perdería, antes se dice
    const cambia = (r, luego) => { const h = async () => { if (con('rec', () => guardada() === r.n && !sinGuardar())) return luego(); if ((await ord('ruta.cargar', {nombre: r.n}, {r})).ok) luego(); };
      if (!con('rec', sinGuardar)) { rdlg.close(); return h(); } rpend = {r, h}; pintar(); };
    const H = {ver: r => cambia(r, () => {}), activa: r => cambia(r, () => { if (CV().routeMode) setMode(false); ord('ruta.activar'); if (CV().rutaCtl.espera) CV().toast(`«${r.n}», activada: la seguirás al entrar en el simulador o en Vuelo.`, 5000); }), edita: r => cambia(r, editaGuardada), recalcula: r => { rdlg.close(); ord('ruta.recalcular', {}, {r}); }, para: () => { ord('ruta.desactivar'); pintar(); }};
    rdlg.addEventListener('click', e => {
      if (e.target === rdlg || e.target.closest('.v2x')) return rdlg.close();
      if (e.target.closest('.rvuelos')) { e.preventDefault(); rdlg.close(); return CV().caja?.abre(); }
      const q = e.target.closest('[data-rp]')?.dataset.rp;
      if (q) { const p = rpend; if (q === 'no') { rpend = null; return pintar(); } if (q === 'guarda') return con('rec', guardarRuta).then(n => { if (!n || con('rec', sinGuardar)) return; rpend = null; rdlg.close(); p.h(); }); rpend = null; rdlg.close(); return p.h(); }
      listaRutas.clic(e, pintar, H);
    });
    rdlg.addEventListener('close', () => { rpend = null; listaRutas.limpia(); });
  }
  const pintar = () => {
    const f = (x, t, d, c = '') => `<button type="button" class="hfila ${c}" data-rp="${x}" title="${d}"><span><b>${t}</b><small>${d}</small></span></button>`, cab = t => `<div class="hcab"><h2 tabindex="-1" autofocus>${t}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>`;
    rdlg.innerHTML = rpend ? `${cab(hayAct() ? 'La preparada' : 'La ruta de ahora')}<p><b>${esc(con('rec', () => guardada() || deRuta() || nombreR()))}</b> tiene cambios sin guardar. Si pones «${esc(rpend.r.n)}», se pierden.</p>${f('guarda', 'Guardarla y seguir', 'Queda en «Mis rutas»')}${f('pierde', 'Seguir sin guardarla', 'No se puede recuperar', 'mal')}${f('no', 'Volver a la lista', 'No cambia nada')}`
      : `${cab('Mis rutas')}${misRutas().length || borrada ? listaRutas.html() : '<p>Todavía no has guardado ninguna ruta. Crea una y pulsa <b>Guardar</b> en el panel de la ruta.</p>'}
      <p class="rnote2">Toca el nombre para ponerla como preparada, sin activarla. Se guardan en este aparato, con sus altitudes y velocidades. Los vuelos hechos están en <a href="#" class="rvuelos" title="Abrir los vuelos grabados">la caja negra del avión</a>.</p>`;
  };
  listaRutas.limpia(); pintar(); rdlg.showModal();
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
const esDirecta = () => cual === 'act' && !!previa && pts.length === 2 && !!pts[0].usr && pts[1].id === previa.a;
function directo(a, pos, act, alt) {
  if (!esDirecta()) { previa = {ids: pts.map(p => p.id), alts: [...alts], w: {...paso}, act}; previaPts = [...pts]; }   // (de un directo a otro: la ruta guardada sigue siendo la primera)
  previa.a = a.id; localStorage.setItem(PREVIA, JSON.stringify(previa));
  sel = meter = insAt = null;
  pts = [userPt(pos.lat, pos.lon), a]; alts = [alt];
  save(); render();
}
// devuelve la ruta de antes; «luego» recibe el tramo que estaba activo
function finDirecto(luego) {
  if (!previa) return; const {alts: al, act, w} = previa, l = previaPts || previa.ids.map(ptFromId).filter(Boolean);
  paso = {...(w || {})}; idsAntes = previa = previaPts = null; localStorage.removeItem(PREVIA); sel = meter = insAt = null; pts = l; alts = [...al]; save(); render(); luego?.(l.length > 1 ? act : null);
}
// la ruta de ahora (o, en un «directo a», la que se dejó), con lo mismo que se guarda en «Mis rutas»
function foto() {
  const d = esDirecta(), P = d && previaPts || pts, ids = d ? previa.ids : pts.map(p => p.id), al = d ? previa.alts : alts;
  return {n: P.length > 1 && !(d && !previaPts) ? `${name(P[0])} → ${name(P[P.length - 1])}` : 'la ruta anterior', ids: [...ids], alts: [...al], w: {...(d ? previa.w : paso)}, p: Object.fromEntries(PARAMS.map(k => [k, pr(k) ?? null]))};
}
CV().descarga = download;
const nombreR = () => pts.length > 1 ? `${name(pts[0])} → ${name(pts[pts.length - 1])}` : pts.length ? name(pts[0]) : '';
// ---------- pasar rutas de un hueco a otro ----------
// una copia de la activa, como preparada (para cambiarla sin tocar la que se sigue)
function copiaAct() { const h = con('act', () => ({pts: [...(previa && previaPts || pts)], alts: [...(previa ? previa.alts : alts)], w: {...(previa ? previa.w : paso)}, par: {...par}, de})); con('rec', () => { vacia(); pts = h.pts; alts = h.alts; paso = h.w; par = h.par; de = h.de; save(); }); acomoda(); }
// ¿se puede poner otra cosa como preparada? Si lo que hay se perdería, se pregunta
const libreRec = que => !con('rec', sinGuardar) || confirm(`Tu ruta preparada, «${con('rec', () => deRuta() || nombreR())}», tiene cambios sin guardar. ¿Los pierdes y pones ${que}?`);
// antes de cambiar algo de la ruta que se está viendo: si es la activa, lo que se cambia es una copia, como preparada
function toca() {
  if (cual !== 'act' || hondo || esDirecta()) return true; if (!libreRec('una copia de la activa')) return false;
  prep = true; copiaAct(); CV().toast('Editas una copia, en azul: la activa sigue igual. Cuando esté lista, «▶ Activar esta».', 6000); return true;
}
const huecos = {
  get sigue() { return con('rec', () => sigue && Date.now() - sigue.t < 15 * 60e3 ? sigue.leg : null); }, get hayAct() { return hayAct(); }, get hayRec() { return con('rec', () => pts.length > 1); }, get cual() { return cual; }, get prepa() { return cual === 'rec'; },   // (no activa: azul en el perfil y el 3D)
  // qué se mira en las ventanas de preparar (perfil, 3D, revisión…) hasta que se cierren
  mira(k) { prep = k === 'rec' || !!CV().routeMode; if (!hondo) trae(foco()); render(); CV().perfil?.mini?.(); },
  // ⇄. leg: el tramo en que va la activa. Devuelve el tramo en que se dejó la que entra, si fue hace menos de 15 minutos y no se ha tocado
  cambia(leg = null) {
    con('act', () => { if (!pts.length) return; if (previa) finDirecto(l => { leg = l; }); sigue = leg == null ? null : {leg, t: Date.now()}; ia = false; });
    const q = saca(); mete(otro); otro = q;
    const r = con('act', () => { const x = sigue; sigue = null; return x && Date.now() - x.t < 15 * 60e3 && x.leg < pts.length - 1 ? x.leg : null; });
    olvidaH(); acomoda(); CV().log?.('ruta', `⇄ activa: ${con('act', nombreR) || 'ninguna'} · preparada: ${con('rec', nombreR) || 'vacía'}`); return r;
  },
  // dejar de seguirla: queda preparada si está libre; si no, se queda lo que hay allí, y la activa se guarda en «Mis rutas» si hacía falta
  bajada: '',      // con qué nombre se ha guardado la que se acaba de desactivar, si se ha guardado
  baja(calla) {
    this.bajada = '';
    if (!hayAct()) return; const libre = con('rec', () => pts.length < 2);
    if (libre) { con('act', () => { if (previa) finDirecto(); ia = false; sigue = null; }); const q = saca(); mete(otro); otro = q; }
    else con('act', () => { if (previa) finDirecto(); if (!ia && sinGuardar()) { const n = CV().ruta.anade({...foto(), n: deRuta() || nombreR()}); this.bajada = n || ''; if (n && !calla) CV().toast(`La que seguías queda guardada como «${n}». La preparada sigue igual.`, 6000); } vacia(); });
    if (libre) olvidaH(); acomoda();
  },
  copia() { if (!hayAct() || !libreRec('una copia de la activa')) return false; copiaAct(); return true; }, vaciaRec() { con('rec', () => { vacia(); save(); }); acomoda(); }, libreRec, get recSinGuardar() { return con('rec', sinGuardar); }
};
// al cerrarse la última ventana, se vuelve a mirar la activa
document.addEventListener('close', () => setTimeout(() => { if (prep && !CV().routeMode && !document.querySelector('dialog[open]')) huecos.mira('act'); }, 60), true);
// lo mismo que CV().ruta, CV().perfil y CV().vientos, pero siempre con la ruta por la que se va
const vista = f => new Proxy({}, {get: (_, k) => con('guia', () => { const o = f(), v = o?.[k]; return typeof v === 'function' ? (...a) => con('guia', () => v.apply(o, a)) : v; })});
CV().guia = {ruta: vista(() => CV().ruta), perfil: vista(() => CV().perfil), vientos: vista(() => CV().vientos)};
CV().ruta = {sinCopia: false, datos, nav, texto: () => text(), ocupa, h: huecos, con, ponSalida: ms => setDep(ms), get salidaPuesta() { return depMs; }, punto: ptFromId, lista: listaRutas, editaGuardada, sinGuardar, pintaHitos, paso: pasoDe, conPaso, get pasos() { return paso; }, ponPaso(i, v) { if (!conPaso(i) || !toca()) return; if (v == null) delete paso[pts[i].id]; else paso[pts[i].id] = Math.max(0, Math.min(19500, Math.round(v / 100) * 100)); save(); render(); },
  edita(l, a, w) { if (!toca()) return; sel = meter = insAt = null; if (w) { paso = {...w}; idsAntes = null; } pts = l.map(p => p.id != null ? p : userPt(p.lat, p.lon)); alts = pts.slice(1).map((_, i) => a[i] ?? null); save(); render(); }, nombreDe: p => name(p), guarda: () => guardarRuta(), pregunta, guardada, misRutas: () => abrirMisRutas(), foto, guardadas: misRutas,
  // guarda una ruta sin pisar ninguna; devuelve el nombre con el que queda
  anade(r) { const l = misRutas(), b = r.n, ya = l.find(x => ['ids', 'alts', 'p'].every(k => JSON.stringify(x[k]) === JSON.stringify(r[k]))); if (ya) return ya.n;      // (idéntica a una que ya está: no se repite)
    let n = b, k = 2; while (l.some(x => x.n.toLowerCase() === n.toLowerCase())) n = `${b} (${k++})`; const P = r.ids.map(ptFromId); l.unshift({w: {}, ...r, n, nm: Math.round(P.slice(1).reduce((s, p, i) => s + (p && P[i] ? distNm(P[i], p) : 0), 0)), t: Date.now()}); if (!ponRutas(l)) return null; estado(); return n; }, carga: r => cargarRuta(r, true), cargaAct: r => cargarRuta(r, true, 'act'), directo(...a) { con('act', () => { if (!pts.length) par = {...otro.par}; directo(...a); }); acomoda(); },
  // la ruta que decide el AI-Pilot (aipilot.js): campos o coordenadas, con la altitud de cada tramo
  pon(l, a) { con('act', () => { const p = cual === 'act' && pts.length ? par : {...otro.par}; vacia(); par = p; ia = true; localStorage.removeItem(PREVIA); pts = l.map(p => p.id != null ? p : userPt(p.lat, p.lon)); alts = l.slice(1).map((_, i) => a[i] ?? null); save(); }); acomoda(); },
  // la que prepara Maverick hablando (asistente.js): a preparada. La activa no se toca. Si había otra sin guardar y dices que no, devuelve false
  prepara(l, a) { if (!libreRec('la que ha preparado Maverick')) return false; con('rec', () => { const p = pts.length ? par : {...otro.par}; vacia(); par = p; pts = l.map(p => p.id != null ? p : userPt(p.lat, p.lon)); alts = l.slice(1).map((_, i) => a[i] ?? null); save(); }); acomoda(); return true; },
  finDirecto(f) { let x = null; con('act', () => finDirecto(v => { x = v; })); acomoda(); f?.(x); }, get esDirecta() { return esDirecta(); }, get hayPrevia() { return con('act', () => !!previa?.ids.length); }, get temporal() { return con('act', () => !!previa); }, olvidaPrevia() { con('act', () => { previa = previaPts = null; localStorage.removeItem(PREVIA); }); }, get pts() { return pts; }, get alts() { return alts; }, invierte, vfr: () => loadVfr(), alt: cruise, kt: speed, climbKt, climbFpm, descKt, descFpm, render, estado, misRutas: abrirMisRutas, download,
  legAlt, editHtml, times: legTimes, esCampo, flechas: () => drawMap(), porZoom, nombre: () => pts.length > 1 ? nombreR() : '', mejorAlt: i => mejorAlt(i, distNm(pts[i], pts[i + 1])), manga: () => manga(),
  // texto corto de un punto para los perfiles: «1 LEBA», «2 Casarrubios…», «3» (punto de usuario), «4 CASTELLÓN» (VFR)
  rotulo(i, max = 16, largo) { const p = pts[i]; if (!p) return ''; const t = p.usr ? '' : esCampo(p) ? (largo ? etiqueta(p) : p.icao || corto(p)) : name(p);
    return `${i + 1}${t ? ' ' + (t.length > max ? t.slice(0, max - 1) + '…' : t) : ''}`; }, course: i => course(pts[i], pts[i + 1]), get dep() { return dep(); },
  // parte el tramo «leg» en la fracción f (0–1): mete un punto de usuario; los dos trozos quedan a la misma altitud
  split(leg, f) {
    const a = pts[leg], b = pts[leg + 1]; if (!a || !b || !toca()) return;
    pts.splice(leg + 1, 0, userPt(a.lat + (b.lat - a.lat) * f, a.lon + (b.lon - a.lon) * f));
    alts.splice(leg + 1, 0, alts[leg] ?? null); save(); render();
  },
  edit(act, k) { if (!toca()) return; edAct(act, k); if (act === 'ins' && !CV().routeMode) setMode(true); },
  // all: el crucero general también pone todos los tramos a esa altitud
  setAlt(v, all) { if (!toca()) return; ponPr(altKey, v); { const i = panel?.querySelector('.ralt'); if (i && cual === 'rec' && document.activeElement !== i) i.value = v; } if (all) alts = alts.map(() => null); save(); render(); },
  setLegAlt(i, v) { if (!toca()) return; v = Math.round(+v / 100) * 100; alts[i] = v >= 500 && v <= 19500 ? (v === cruise() ? null : v) : null; save(); render(); }};
// lo que necesitan las órdenes de las rutas (ordenesruta.js): siempre con la preparada, menos lo que dice otra cosa
CV().ruta.ord = {
  deUna, acomoda, deshaz, copia: copiaAct, toca, editar: v => { if (!!CV().routeMode !== !!v) setMode(!!v); }, foto: () => con('rec', copiaH), pon(h) { if (todoH(h) === todoH(con('rec', copiaH))) return false; ponH(h); return true; },
  par: (k, v) => ponPr({velocidad: speedKey, subida: ckKey, bajada: dkKey, sube: fpmKey, baja: dfpmKey, altitud: altKey}[k], v), campos: ponCampos, cerrada: () => cerrada(), cerrable: () => cerrable(),
  baja: {gpx, fpl, flightplan: skydemon}, guardarComo, nm: distNm, horaSim, borra(r) { const l = misRutas(), i = l.findIndex(x => x.n === r.n && x.t === r.t); if (i < 0) return false; l.splice(i, 1); if (!ponRutas(l)) return false; borrada = ultB = {r, i}; CV().log?.('ruta', `borrada la guardada «${r.n}»`); estado(); return true; },
  recupera() { if (!ultB) return ''; const l = misRutas(), {r, i} = ultB; l.splice(Math.min(i, l.length), 0, r); if (!ponRutas(l)) return ''; borrada = ultB = null; estado(); return r.n; }, texto: () => copiaTexto(), get vfrOn() { return vfrOn; }, vfr: toggleVfr, get vez() { return vezH; }, funde() { if (hist.length > 1) hist.pop(); }
};
CV().map.on('resize', fit);
// en el móvil no caben dos paneles abiertos: al abrir uno se minimiza el otro
const narrow = () => CV().map.getContainer().clientWidth < 700;
// (y en pantallas grandes, si los paneles abiertos no caben uno encima de otro)
const sueltos = () => [...CV().map.getContainer().querySelectorAll('.tpanel:not(.min)')].filter(p => !p.parentElement?.closest('.tpanel') && !p.closest('.v2caj, .cajpark'));      // (las de las lengüetas del Mapa no flotan)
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
  const rec = lee('pistalibre-ruta', []), vuela = !!localStorage.getItem('pistalibre-gps'); let act = lee(ACTK, null), pv = lee(PREVIA, null);
  if (pv && !vuela) { act = pv.ids.length ? {...act, ids: pv.ids, alts: pv.alts, w: pv.w} : null; pv = null; }                       // sin estar en vuelo, un «directo a» no se queda puesto
  const todos = [...rec, ...(act?.ids || []), ...(pv?.ids || [])];
  if (todos.some(id => String(id).startsWith('vfr:')) && !Object.keys(vfrById).length && n < 1000) return loadVfr().then(() => restaurar(1000));
  // puntos de Francia (campos o puntos VFR): se descarga ese país antes de reconstruir la ruta
  if (n < 2000 && !CV().paisCargado?.('FR') && todos.some(id => !ptFromId(id))) return CV().loadPais('FR').then(() => loadVfr()).then(() => restaurar(2000));
  const lee1 = (ids, al) => { pts = ids.map(ptFromId).filter(Boolean); alts = pts.length === ids.length && al?.length === Math.max(0, pts.length - 1) ? al : []; };
  // hasta la v2.41 había una sola ruta: si estaba activada, es la activa
  const vieja = !act && lee('pistalibre-ruta-act', null);
  con('rec', () => { lee1(rec, lee('pistalibre-ruta-alts', [])); if (vieja && pts.length > 1 && vieja.f === pts.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(';')) { const q = saca(); vacia(); par = {...q.par}; con('act', () => mete(q)); } });
  if (act) con('act', () => { lee1(act.ids, act.alts); paso = act.w || {}; par = act.p || {}; de = act.de || ''; ia = !!act.ia; if (pv) { previa = pv; previaPts = pv.ids.map(ptFromId).filter(Boolean); } }); if (!pv) localStorage.removeItem(PREVIA);
  if (localStorage.getItem('pistalibre-ruta-on') && !CV().routeMode) setMode(true);
  olvidaH(); acomoda(); estado();
}
restaurar();
// ---------- una ruta que llega en un enlace (#ruta=…), como los que da el MCP (mcp/) ----------
// #ruta=LERM|usr:41.1,-3.2|LETP&alts=4500|5500&kt=90&n=Nombre. Va a preparada, sin activarla ni guardarla; si lo que hay allí se perdería, antes se pregunta
function porEnlace() {
  if (!/^#ruta=/i.test(location.hash)) return; const q = new Map(location.hash.slice(1).split('&').map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; })), des = t => { try { return decodeURIComponent(t); } catch { return ''; } /* (texto del enlace mal escrito: queda vacío) */ };
  history.replaceState(null, '', location.pathname + location.search);
  const ids = (q.get('ruta') || '').split('|').map(des).filter(Boolean), num = (t, a, b) => { const v = Math.round(+t); return t && v >= a && v <= b ? v : null; }, alts = (q.get('alts') || '').split('|').map(t => num(t, 500, 19500)), kt = num(q.get('kt'), 30, 300);
  if (ids.length < 2 || ids.length > 80) return CV().toast('El enlace no trae una ruta que se pueda abrir.', 5000);
  const al = ids.slice(1).map((_, i) => alts[i] ?? null), r = {n: des(q.get('n') || '').slice(0, 60) || `${ids[0]} → ${ids.at(-1)}`, ids, alts: al, w: {}, p: {...(kt ? {[speedKey]: String(kt)} : {}), ...(al[0] ? {[altKey]: String(al[0])} : {})}};
  let v = 0; const va = () => { if (!CV().all?.length || !CV().rutaSim) return v++ < 100 ? setTimeout(va, 150) : CV().toast('No se ha podido abrir la ruta del enlace: no han cargado los campos.', 6000);
    CV().log?.('ruta', `por enlace: ${ids.length} puntos`); CV().rutaSim.ponla(r, () => { CV().map.fitBounds(L.latLngBounds(con('rec', () => pts.map(p => [p.lat, p.lon]))), {padding: [40, 40]}); CV().toast(`Ruta «${r.n}» del enlace, ${hayAct() ? 'como preparada' : 'puesta sin activar'}. Revísala antes de volarla.`, 6000); }); };
  setTimeout(va, 400);
}
porEnlace(); addEventListener('hashchange', porEnlace);
// toques cerca de un punto de la ruta (en modo edición): lo seleccionan, y tienen preferencia sobre campos y puntos VFR
CV().tocables?.push(() => {
  if (!CV().edMapa()) return []; const dedo = !raton(), conCoge = (o, i, mete) => dedo ? {...o, coge: id => agarra(i, mete, o.act, id)} : o;
  const map = CV().map, out = pts.map((p, i) => conCoge({ll: [p.lat, p.lon], extra: -6, act: () => selecciona(i)}, i, false));
  // circulito de en medio de cada tramo (solo los que se dibujan): prepara meter un punto en ese tramo
  for (let i = 1; i < pts.length; i++) {
    if (map.latLngToContainerPoint([pts[i - 1].lat, pts[i - 1].lon]).distanceTo(map.latLngToContainerPoint([pts[i].lat, pts[i].lon])) < 70) continue;
    out.push(conCoge({ll: [(pts[i - 1].lat + pts[i].lat) / 2, (pts[i - 1].lon + pts[i].lon) / 2], extra: -3, act: () => {
      meter = meter === i ? null : i; sel = null; drawMap();
      CV().toast(meter == null ? 'Ya no se mete ningún punto en ese tramo.' : `Mantén pulsado donde quieras el nuevo punto entre ${name(pts[i - 1])} y ${name(pts[i])}.`);
    }}, i, true));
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
