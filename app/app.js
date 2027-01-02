// Datos guardados por versiones anteriores con el prefijo antiguo: se pasan al nuevo una sola vez (rutas, ajustes, clave…)
try {
  const viejo = ['iv', 'ac-'].join('');
  for (const k of Object.keys(localStorage)) if (k.startsWith(viejo)) {
    const nk = 'pistalibre-' + k.slice(viejo.length);
    if (localStorage.getItem(nk) == null) localStorage.setItem(nk, localStorage.getItem(k));
    localStorage.removeItem(k);
  }
} catch {} /* (sin localStorage: no hay nada viejo que pasar) */
{
const CATS = {
  campo:      {label: 'Campo de vuelo / ULM', color: '#b0206e', r: 5, on: true},
  aerodromo:  {label: 'Aeródromo con OACI',  color: '#1d5fd1', r: 6, on: true},
  aeropuerto: {label: 'Aeropuerto',          color: '#123a73', r: 7, on: true},
  heli:       {label: 'Helipuerto',          color: '#6b7a90', r: 3.5, on: false},
};
// De lejos (zoom 7 o menos) los campos se amontonan: sin rayas de pista, un punto, y uno por hueco de pantalla (raleo(), más abajo)
const LEJOS = 7; let raleados = new Set();
// Con media España o más en pantalla (zoom 6 o menos) es una vista general: se esconde casi todo (ESTILO.md, 1.7). Solo se deja de ENSEÑAR en este mapa: las
// capas siguen puestas, los avisos siguen saliendo y la planta de la cabina, que copia las capas con su propio zoom, lo dibuja todo
const GENERAL = 6; let lejanos = new Set();
// países: España siempre cargado; los demás se pueden activar en Filtros (por defecto, solo España)
// Francia está en ficheros aparte (data/*_fr.json) que solo se descargan al activarla (o si la ruta pasa por allí)
const PAISES = {ES: {label: 'España', flag: '🇪🇸', div: 'provincias'}, PT: {label: 'Portugal', flag: '🇵🇹', div: 'distritos'},
  FR: {label: 'Francia', flag: '🇫🇷', div: 'departamentos', aparte: true}};
const BOX = {ES: [[36.6, -9.4], [43.8, 3.4]], PT: [[36.9, -9.6], [42.2, -6.2]], FR: [[41.3, -4.9], [51.1, 9.6]]};
let baseFx = null;
const cargado = {}, cargando = {}, aliasDe = {};
const listaY = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
const paisOf = a => a.pais || 'ES';
const SFCS = ['Hierba', 'Tierra', 'Grava/zahorra', 'Asfalto', 'Hormigón'];
const ACTS = {
  paracaidismo: {label: 'Paracaidismo', color: '#d7263d'},
  vela:         {label: 'Vuelo sin motor', color: '#0b8a8a'},
  paramotor:    {label: 'Paramotor / parapente', color: '#7b3fbf'},
  globos:       {label: 'Globos', color: '#b88700'},
  modelos:      {label: 'Aeromodelismo', color: '#e8710a'},
  rpas:         {label: 'Drones profesionales', color: '#5b6b80'},
};
const actLayers = {}, actZonas = [], actDots = [];
// Mapa de densidad de observaciones de GBIF desde 2015: las cuatro especies de buitre juntas
// (leonado, negro, alimoche y quebrantahuesos), en una sola capa.
const BIRDS = {
  buitres: {label: 'Observaciones detalladas (GBIF)', keys: [2480389, 5229165, 2480696, 2480649], color: '#c2410c'},
};
const birdLayers = Object.fromEntries(Object.entries(BIRDS).map(([k, b]) => [k, L.tileLayer(
  `https://api.gbif.org/v2/map/occurrence/adhoc/{z}/{x}/{y}@1x.png?${b.keys.map(t => 'taxonKey=' + t).join('&')}&year=2015,${new Date().getFullYear()}&bin=hex&hexPerTile=45&style=classic.poly&srs=EPSG:3857`,
  {opacity: 0.55, maxZoom: 17, maxNativeZoom: 14, attribution: 'Observaciones: <a href="https://www.gbif.org" target="_blank" rel="noopener">GBIF</a>'})]));
// si GBIF no devuelve los mapas, avisar una vez en lugar de no mostrar nada
for (const l of Object.values(birdLayers)) {
  let warned = false;
  l.on('tileerror', () => { if (!warned) { warned = true; toast('No se pudieron cargar las observaciones de GBIF (sin conexión o servicio no disponible).'); } });
}
const PAGE = 150;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { window.CV?.log?.('app', `no se ha podido guardar el ajuste ${k} (${e?.name || e}): se pierde al cerrar`, 1); } },
};

let all = [], shown = [], byId = {}, markers = {}, here = null;
const favs = new Set(store.get('pistalibre-favs', []));
const st = Object.assign({birds: [], acts: Object.keys(ACTS), q: '', cats: Object.keys(CATS).filter(k => CATS[k].on), sfcs: [], minLen: 0, prov: '', comb: [], onlyFq: false, onlyFav: false, sort: 'n', paises: ['ES']},
  store.get('pistalibre-filters', {}));
st.paises = (st.paises || []).filter(k => k in PAISES);
// Antes había una capa por especie: si estaba alguna activa, se activa la capa conjunta.
st.birds = st.birds.some(k => k in BIRDS || k === 'leonado' || k === 'negro') ? ['buitres'] : [];

// ---------- mapa ----------
const map = L.map('map', {zoomControl: false, preferCanvas: true}).setView([40.2, -3.6], 6);
map.zoomControl = L.control.zoom({zoomInTitle: 'Acercar el mapa', zoomOutTitle: 'Alejar el mapa'}).addTo(map);
// vista inicial: la península entera si Portugal está activo
// Un país desactivado en Filtros no enseña nada suyo: cada capa con datos de varios países pregunta con CV.paisOn o CV.celdaOn y se repinta con «paises»
let paisesSig = '';
function avisaPaises(ya) { const s = st.paises.join(); if (ya || s !== paisesSig) { paisesSig = s; document.dispatchEvent(new Event('paises')); } }
const paisIcao = i => ({LF: 'FR', LP: 'PT'})[String(i || '').slice(0, 2)] || 'ES';
// un cuadro [lat, lon, lado] se enseña si toca algún país encendido
const celdaOn = ([la, lo, l]) => { const f = window.CV.paisAt, s = l * .45; return !f || [[0, 0], [s, s], [s, -s], [-s, s], [-s, -s]].some(([a, b]) => st.paises.includes(f(la + a, lo + b))); };
const homeView = () => !st.paises.length || st.paises.join() === 'ES' ? map.setView([40.2, -3.6], 6)
  : map.fitBounds(st.paises.map(k => BOX[k]).reduce((b, x) => b.extend(x), L.latLngBounds(BOX[st.paises[0]])));
// el mapa se abre donde lo dejaste (en vuelo y en el simulador lo mueve el avión: eso no cuenta)
const MAPAK = 'pistalibre-mapa', mapaGuardado = (() => { try { const m = JSON.parse(localStorage.getItem(MAPAK)); return m?.length === 3 && m.every(Number.isFinite) ? m : null; } catch { return null; } /* (sin vista guardada, o estropeada: se abre la de siempre) */ })();
if (mapaGuardado) map.setView([mapaGuardado[0], mapaGuardado[1]], mapaGuardado[2]); else homeView();
map.on('moveend', () => { if (document.body.classList.contains('vuelo') || document.body.dataset.modo !== 'mapa') return; const c = map.getCenter(); localStorage.setItem(MAPAK, JSON.stringify([+c.lat.toFixed(5), +c.lng.toFixed(5), map.getZoom()])); });
window.CV = window.CV || {}; window.CV.mapaGuardado = !!mapaGuardado;
const canvas = L.canvas({padding: 0.3});
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 17, attribution: '© OpenStreetMap'}).addTo(map);
let tileFails = 0, tileOk = false;
tiles.on('tileload', () => { tileOk = true; $('map').classList.remove('notiles'); });
tiles.on('tileerror', () => { if (!tileOk && ++tileFails > 2) $('map').classList.add('notiles'); });
setTimeout(() => { if (!tileOk) $('map').classList.add('notiles'); }, 4000);
// el fondo del mapa: el de OpenStreetMap o la foto. La foto es la misma de las vistas 3D (CV().vista.orto): cada trozo, de quien tiene la mejor de ese
// sitio (PNOA en España, IGN francés en Francia, Sentinel-2 de EOX en el resto)
const FONDOK = 'pistalibre-fondo';
const Orto = L.TileLayer.extend({getTileUrl(c) { return window.CV.vista?.orto ? window.CV.vista.orto(this._getZoomForUrl(), c.x, c.y) : L.Util.emptyImageUrl; }});
const orto = () => new Orto('', {maxZoom: 17, maxNativeZoom: 17, attribution: 'Foto: PNOA © IGN · IGN-F Géoplateforme · Sentinel-2 cloudless 2024 de <a href="https://s2maps.eu" target="_blank" rel="noopener">EOX</a> (datos Copernicus Sentinel modificados)', copia: orto});
const foto = orto();
let fondo = localStorage.getItem(FONDOK) === 'foto' ? 'foto' : 'mapa';
function ponFondo(k) {
  fondo = k === 'foto' ? 'foto' : 'mapa'; localStorage.setItem(FONDOK, fondo); document.body.classList.toggle('fondofoto', fondo === 'foto');
  if (fondo === 'foto') { map.removeLayer(tiles); foto.addTo(map); } else { map.removeLayer(foto); tiles.addTo(map); }
  window.CV.log?.('mapa', `fondo: ${fondo}`); document.dispatchEvent(new Event('fondomapa'));
}
const fondoApi = {get cual() { return fondo; }, pon: ponFondo};      // (CV.fondo, más abajo)
if (fondo === 'foto') addEventListener('load', () => ponFondo('foto'), {once: true});      // (cuando ya está vista.js, que sabe de dónde sale cada trozo)
function cssColor(v) { // resuelve light-dark() a un color real para el canvas
  const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e);
  const c = getComputedStyle(e).color; e.remove(); return c;
}

// ---------- utilidades ----------
const longest = a => Math.max(0, ...(a.rw || []).map(r => r.len || 0));
const sfcOf = a => [...new Set((a.rw || []).map(r => r.sfc).filter(Boolean))];
const catOf = a => a.c === 'ulm' ? 'campo' : a.c;
function dms(v, pos, neg) {
  const h = v >= 0 ? pos : neg; v = Math.abs(v);
  const t = Math.round(v * 3600), d = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;   // sin «60"»
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"${h}`;
}
// frecuencia como se escribe en España: 123,500 (los datos la traen con punto y con 1 a 3 decimales)
const fmtFq = f => /^\d+(\.\d+)?$/.test(String(f)) ? (+f).toFixed(3).replace('.', ',') : String(f ?? '');
function km(a, b) {
  const R = 6371, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lon - a.lon) * t;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// ms: lo que dura como poco (si es largo, dura lo que se tarda en leerlo). o: {grave: 'terreno'…}: se queda hasta que se toca (carteles.js)
function toast(msg, ms = 2200, o) {
  window.Registro.log(o?.grave ? 'aviso grave' : o?.ojo ? 'aviso' : 'mensaje', (o?.ia || /^(👼|Maverick: |Has dicho)/.test(msg)) ? `(conversación con la IA o dictado, ${String(msg).length} letras)` : msg, o?.grave ? 1 : 0);
  window.Carteles.avisa(msg, ms, o);
}
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

// ---------- filtros ----------
function renderChips() {
  $('paises').innerHTML = Object.entries(PAISES).map(([k, c]) =>
    `<button class="chip" data-pais="${k}" aria-pressed="${st.paises.includes(k)}"><span class="flag" aria-hidden="true">${c.flag}</span>${c.label}</button>`).join('');
  $('cats').innerHTML = Object.entries(CATS).map(([k, c]) =>
    `<button class="chip" data-cat="${k}" aria-pressed="${st.cats.includes(k)}"><span class="dot" style="background:${c.color}"></span>${c.label}</button>`).join('');
  $('acts').innerHTML = Object.entries(ACTS).map(([k, c]) =>
    `<button class="chip" data-act="${k}" aria-pressed="${st.acts.includes(k)}"><span class="sq" style="background:${c.color}"></span>${c.label}</button>`).join('');
  // las dos capas de los botones del mapa (techos.js) y los hexágonos de GBIF: todo lo de buitres en un sitio
  const capas = window.CV?.capas;
  $('birds').innerHTML = [['pres', 'Dónde se han visto buitres', '#8b5e3c'], ['conv', 'Altura de los buitres (capa convectiva)', '#f97316']].map(([k, l, c]) =>
    `<button class="chip" data-capa="${k}" aria-pressed="${!!capas?.on[k]}"><span class="sq" style="background:${c}"></span>${l}</button>`).join('') +
    Object.entries(BIRDS).map(([k, c]) =>
    `<button class="chip" data-bird="${k}" aria-pressed="${st.birds.includes(k)}"><span class="sq" style="background:${c.color}"></span>${c.label}</button>`).join('');
  $('sfcs').innerHTML = SFCS.map(s =>
    `<button class="chip" data-sfc="${s}" aria-pressed="${st.sfcs.includes(s)}">${s}</button>`).join('');
  $('minLen').value = st.minLen; $('lenOut').textContent = st.minLen ? `≥ ${st.minLen} m` : 'cualquiera';
  $('prov').value = st.prov; $('onlyFq').checked = st.onlyFq; $('onlyFav').checked = st.onlyFav;
  $('q').value = st.q; $('sort').value = st.sort;
}
const conComb = a => !st.comb?.length || (l => l.length ? l.some(x => st.comb.includes(x)) : st.comb.includes('nada'))(combDe(a).l);
function estiloCampos() {
  const w = grosorCampo(), hay = !!st.comb?.length;
  for (const a of all) { const m = markers[a.id]; if (!m) continue; const si = conComb(a), r = radioCampo(CATS[catOf(a)]), o = !hay ? {radius: r, weight: w, color: '#fff', opacity: 1, fillOpacity: 1, marca: false} : si ? {radius: r, weight: 1, color: '#ffc400', opacity: 1, fillOpacity: 1, marca: true} : {radius: Math.max(2, r - 1), weight: w, color: '#fff', opacity: .5, fillOpacity: .38, marca: false};
    const k = JSON.stringify(o); if (m._k !== k) { m._k = k; m.setStyle(o); } }
}
function apply() {
  store.set('pistalibre-filters', st);
  const q = norm(st.q.trim());
  shown = all.filter(a => {
    if (!st.paises.includes(paisOf(a))) return false;
    if (!st.cats.includes(catOf(a))) return false;
    if (st.prov && a.prov !== st.prov) return false;
    if (st.minLen && longest(a) < st.minLen) return false;
    if (st.sfcs.length && !sfcOf(a).some(s => st.sfcs.includes(s))) return false;
    if (st.onlyFq && !a.fq) return false;
    if (st.onlyFav && !favs.has(a.id)) return false;
    if (q && !a._s.includes(q)) return false;
    return true;
  });
  if (st.sort === 'len') shown.sort((a, b) => longest(b) - longest(a));
  else if (st.sort === 'near' && here) shown.sort((a, b) => km(here, a) - km(here, b));
  else shown.sort((a, b) => a.n.localeCompare(b.n, 'es'));
  // el combustible no esconde a nadie: resalta los campos que lo tienen (y los pone los primeros de la lista); los demás se atenúan
  if (st.comb?.length) shown = [...shown.filter(conComb), ...shown.filter(a => !conComb(a))];
  estiloCampos();
  ponVisibles();
  pintaComb(); showActs();
  const total = all.filter(a => st.paises.includes(paisOf(a))).length;
  $('count').textContent = `${shown.length} de ${total} lugares · ${listaY(st.paises.map(k => PAISES[k].label)) || 'ningún país'}${st.paises.some(k => PAISES[k].aparte && !cargado[k]) ? ' (cargando…)' : ''}`;
  avisaFiltros(total); avisaPaises();
  renderList();
  window.CV?.pintaNombres?.();
}
// Los filtros se recuerdan de un día para otro: si esconden campos, se dice siempre, con cuáles son y un botón para quitarlos
function filtrosPuestos() {
  const l = [], base = Object.keys(CATS).filter(k => CATS[k].on), faltan = base.filter(k => !st.cats.includes(k));
  if (faltan.length) l.push('sin ' + faltan.map(k => ({campo: 'campos ULM', aerodromo: 'aeródromos', aeropuerto: 'aeropuertos'})[k] || CATS[k].label.toLowerCase()).join(' ni '));
  if (st.prov) l.push(st.prov); if (st.minLen) l.push(`pista de ${st.minLen} m o más`); if (st.sfcs.length) l.push('por superficie'); if (st.onlyFq) l.push('con frecuencia'); if (st.onlyFav) l.push('favoritos');
  return l;
}
function quitaFiltros() { Object.assign(st, {cats: [...new Set([...st.cats, ...Object.keys(CATS).filter(k => CATS[k].on)])], prov: '', minLen: 0, sfcs: [], onlyFq: false, onlyFav: false}); renderChips(); apply(); }
let avF = null, avC = null;
function avisaFiltros(total) {
  const l = filtrosPuestos();
  if (!avF) { avF = Object.assign(document.createElement('div'), {className: 'avfilt'}); avF.innerHTML = '<span></span><button type="button">Quitar</button>'; avF.querySelector('button').onclick = quitaFiltros; avF.querySelector('span').onclick = () => $('filtersBtn').click(); $('list').before(avF); }
  if (!avC) { avC = Object.assign(document.createElement('div'), {className: 'avfilt avcomb'}); avC.innerHTML = '<span></span><button type="button">Quitar</button>'; avC.querySelector('button').onclick = () => { st.comb = []; apply(); }; avC.querySelector('span').onclick = () => $('filtersBtn').click(); avF.before(avC); }
  avC.hidden = !st.comb?.length; if (st.comb?.length) avC.firstChild.innerHTML = `<b>⛽ Resaltados ${shown.filter(conComb).length}:</b> ${esc(st.comb.map(k => k === 'nada' ? 'sin combustible publicado' : COMB[k].c).join(' o '))}`;
  avF.hidden = !l.length; if (l.length) avF.firstChild.innerHTML = `<b>Filtro puesto:</b> solo ${esc(l.join(', '))}`.replace('solo sin', 'sin');
}
// lo que se busca y existe, pero lo esconden los filtros
function fueraFiltro() {
  const q = norm(st.q.trim()); if (q.length < 3) return '';
  const ids = new Set(shown.map(a => a.id)), hit = all.filter(a => !ids.has(a.id) && a._s.includes(q));
  const li = a => `<li><button data-id="${esc(a.id)}" title="Ver la ficha de ${esc(a.n)}"${st.paises.includes(paisOf(a)) ? '' : ` data-pais="${paisOf(a)}"`}><span class="dot" style="background:${CATS[catOf(a)].color}"></span><span class="nm">${esc(a.n)}</span><span class="rt"></span><span class="sub">${esc([a.icao, a.mun, a.prov].filter(Boolean).join(' · '))}</span></button></li>`;
  const mios = hit.filter(a => st.paises.includes(paisOf(a))).slice(0, 8), otros = hit.filter(a => !st.paises.includes(paisOf(a)));
  let h = mios.length ? `<li class="more fuera">Escondidos por los filtros:</li>` + mios.map(li).join('') : '';
  // lo que está en un país apagado: se enseña con su país, y al tocarlo se enciende ese país
  for (const k of Object.keys(PAISES)) {
    const l = otros.filter(a => paisOf(a) === k);
    if (l.length) h += `<li class="more fuera">En ${PAISES[k].flag} ${PAISES[k].label} (apagado en Filtros; al tocar uno, se enciende):</li>` + l.slice(0, 8).map(li).join('');
  }
  // Francia se descarga aparte: si no está, se ofrece buscar allí
  const sinBajar = Object.keys(PAISES).filter(k => PAISES[k].aparte && !cargado[k] && !st.paises.includes(k));
  if (shown.length < 5) for (const k of sinBajar) h += `<li class="more fuera"><button type="button" class="btn ghost small" data-buscapais="${k}" title="Descarga los campos de ${PAISES[k].label} y busca también allí, sin encender el país">Buscar también en ${PAISES[k].flag} ${PAISES[k].label}</button></li>`;
  return h;
}
function renderList() {
  const corte = st.comb?.length ? shown.findIndex(a => !conComb(a)) : -1;
  const items = shown.slice(0, PAGE).map((a, i) => {
    const len = longest(a), c = CATS[catOf(a)];
    const right = st.sort === 'near' && here ? distTxt(km(here, a)) : (len ? `${len} m` : '');
    return `${i === corte ? '<li class="more fuera">Los demás campos:</li>' : ''}<li${corte >= 0 && i >= corte ? ' class="noc"' : ''}><button data-id="${esc(a.id)}" title="Ver la ficha de ${esc(a.n)}"><span class="dot" style="background:${c.color}"></span>
      <span class="nm">${esc(a.n)}</span><span class="rt">${esc(right)}</span>
      <span class="sub">${esc([a.icao, a.mun, a.prov].filter(Boolean).join(' · '))}${favs.has(a.id) ? ' · ★' : ''}${combDe(a).l.length ? ` · <span class="lcomb">⛽ ${combDe(a).l.map(x => COMB[x].c).join(', ')}</span>` : ''}</span></button></li>`;
  }).join('');
  $('list').innerHTML = items + (shown.length > PAGE ? `<li class="more">Mostrando ${PAGE} de ${shown.length}. Afina la búsqueda o acerca el mapa.</li>` : '')
    + (shown.length ? '' : '<li class="more">Ningún lugar cumple los filtros.</li>') + fueraFiltro();
  $('listTitle').textContent = st.onlyFav ? 'Favoritos' : 'Campos';
}

// teléfonos, correos y webs de la ficha como enlaces: en el móvil, tocar un teléfono abre la llamada
// (una sola pasada, para que los números de una dirección web no se tomen por teléfonos)
const RE_ENL = /(https?:\/\/[^\s<>"]+[^\s<>".,;:)]|www\.[\w-]+(?:\.[\w-]+)+(?:\/[^\s<>"]*[^\s<>".,;:)])?)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|(^|[^\w@.\/-])(\+?\(?\d[\d ().-]{7,}\d)/g;
function enlaces(h) {
  return h.replace(RE_ENL, (m, url, mail, pre, n) => {
    if (url) { const u = url.replace(/&amp;/g, '&'); return `<a href="${esc(/^http/.test(u) ? u : 'https://' + u)}" target="_blank" rel="noopener">${url}</a>`; }
    if (mail) return `<a href="mailto:${mail}">${mail}</a>`;
    const dig = n.replace(/[^\d+]/g, ''), k = dig.replace('+', '').length;
    return k < 9 || k > 15 ? m : `${pre}<a class="telf" href="tel:${dig}">📞 ${n}</a>`;
  });
}
// web del campo: la de los datos o, si no hay, la que da el gestor en el AIP
const webDe = a => a.web || (a.gestor || '').match(/https?:\/\/[^\s<>"]+[^\s<>".,;:)]|www\.[\w-]+(?:\.[\w-]+)+[^\s<>".,;:)]*/)?.[0]?.replace(/^www/, 'https://www') || '';
const dominio = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// ---------- ficha ----------
// circuito de tráfico de cada campo: lado por cabecera («I» izquierda, «D» derecha), altura del circuito y altura a la que se
// cruza el campo para entrar por el otro lado (ft sobre el campo). Sale de los datos del campo (a.cir, en
// data/correcciones.json: {lados: {"19": "D"}, alt, cruce, src}) y encima va lo que ponga el piloto en la ficha, que se
// guarda en el dispositivo. Sin dato: por la izquierda, a 1000 ft y cruzando 500 ft más alto. Lo usan el circuito de
// aterrizaje del simulador y las llamadas de radio.
const CKEY = 'pistalibre-circuitos', C_ALT = 1000, C_MARGEN = 500;
const circuitos = () => { try { return JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
function circuitoDe(a) {
  const mio = circuitos()[a?.id] || {}, d = a?.cir || {}, num = v => v >= 200 && v <= 3000 ? +v : null;
  const alt = num(mio._alt) ?? num(d.alt), cr = num(mio._cruce) ?? num(d.cruce), h = alt ?? C_ALT;
  return {alt: h, cruce: cr > h ? cr : h + C_MARGEN, altDato: alt != null, cruceDato: cr > h, src: d.src || '', mio: Object.keys(mio).length > 0,
    lado: cab => { const l = mio[cab] || d.lados?.[cab]; return l === 'D' || l === 'I' ? l : null; }, tuyo: cab => !!mio[cab]};
}
// ---------- elevación (scripts/elevaciones.py) ----------
// a.elev es la elevación (m) y solo está si es de fiar. Si la publicada no casa con el relieve, está en a.elevd ({v, s: fuente}) y no se calcula con ella. a.elevr es el relieve
// en el sitio del campo, en los que no tienen a.elev. Para calcular, siempre elevDe(a); para enseñarla, elevTxt(a), que dice cuál es
const elevDe = a => a?.elev ?? a?.elevr ?? null, pies = m => Math.round(m * 3.28084).toLocaleString('es-ES', {useGrouping: 'always'}), decena = m => (Math.round(m * 0.328084) * 10).toLocaleString('es-ES', {useGrouping: 'always'});
const elevTxt = a => a?.elev != null ? `elevación ${pies(a.elev)} ft` : a?.elevr == null ? '' : `${a.elevd ? 'elevación dudosa' : 'sin elevación publicada'}; suelo a unos ${decena(a.elevr)} ft según el relieve`;
function elevHtml(a) {
  const m = v => `${v.toLocaleString('es-ES', {useGrouping: 'always'})} m · ${pies(v)} ft`;
  if (a.elev != null) return `${m(a.elev)}${a.elevs ? `<small class="elevf">Según ${esc(a.elevs)}</small>` : ''}`;
  if (a.elevd) return `<b class="elevdud">Dudosa</b><small class="elevf">${esc(a.elevd.s)} dice ${m(a.elevd.v)}, pero el terreno de ese punto está a unos ${m(a.elevr)}. Puede fallar la elevación o el sitio del campo. La app no calcula con ella: usa el terreno. Compruébala.</small>`;
  return a.elevr != null ? `Sin dato<small class="elevf">El terreno de ese punto está a unos ${m(a.elevr)}: la app calcula con eso.</small>` : 's/d';
}
// guardar el lado de una cabecera desde fuera de la ficha (la tarjeta de llegada, llegada.js)
function ponLado(a, cab, lado) { const m = circuitos(); m[a.id] = {...m[a.id], [cab]: lado}; localStorage.setItem(CKEY, JSON.stringify(m)); window.CV.circuito?.cambia(); const cw = $('detail')?.querySelector('.rwcircw'); if (cw && decodeURIComponent(location.hash.slice(1)) === String(a.id)) cw.innerHTML = circuitoHtml(a); }
const circuitoLado = (a, cab) => circuitoDe(a).lado(cab) || 'I';
function circuitoHtml(a) {
  const cs = window.CV.pistas?.cabeceras(a) || []; if (!cs.length) return '';
  const C = circuitoDe(a), falta = cs.some(c => !C.lado(c.id));
  const prop = C.mio ? {id: a.id, cambios: {cir: {lados: Object.fromEntries(cs.filter(c => C.lado(c.id)).map(c => [c.id, C.lado(c.id)])), ...(C.altDato ? {alt: C.alt} : {}), ...(C.cruceDato ? {cruce: C.cruce} : {})}}} : null;
  const url = prop && `https://github.com/ahidalgo1961/pista-libre/issues/new?title=${encodeURIComponent(`[Circuito] ${a.n} (${a.id})`)}&body=${encodeURIComponent('Circuito de tráfico del campo. ¿De dónde sale el dato? \n\n```json\n' + JSON.stringify(prop, null, 1) + '\n```')}`;
  return `<div class="rwcirc"><b>Circuito de tráfico</b>
    <small>${C.mio ? 'Con datos puestos por ti.' : C.src ? `Fuente: ${esc(C.src)}.` : 'Sin datos.'}${falta ? ' Donde no se sabe el lado, el simulador lo hace por la izquierda.' : ''} Compruébalo con el campo.</small>
    ${cs.map(c => { const d = C.lado(c.id); return `<span class="rwc" role="group" aria-label="Circuito de la pista ${esc(c.id)}"><b>${esc(c.id)}</b>
      <button type="button" data-circ="${esc(c.id)}:I" aria-pressed="${d === 'I'}">↺ izquierda</button><button type="button" data-circ="${esc(c.id)}:D" aria-pressed="${d === 'D'}">↻ derecha</button>${d ? '' : '<small>sin dato</small>'}</span>`; }).join('')}
    <span class="rwch"><label>Altura del circuito <input type="number" inputmode="numeric" min="200" max="3000" step="100" data-calt="_alt" value="${C.altDato ? C.alt : ''}" placeholder="${C_ALT}"> ft</label>
      <label title="Altura a la que se cruza el campo, por encima del circuito, cuando llegas por el lado contrario">Cruce sobre el campo <input type="number" inputmode="numeric" min="300" max="3000" step="100" data-calt="_cruce" value="${C.cruceDato ? C.cruce : ''}" placeholder="${C.cruce}"> ft</label></span>
    <small>Alturas sobre el campo${elevDe(a) != null ? `: ${decena(elevDe(a) + C.alt / 3.28084)} ft de altitud en el circuito y ${decena(elevDe(a) + C.cruce / 3.28084)} ft al cruzar${a.elev == null ? `, contando desde el relieve, porque ${a.elevd ? 'la elevación publicada es dudosa' : 'no hay elevación publicada'}` : ''}` : ''}.</small>
    ${C.mio ? `<span class="rwch"><button type="button" class="btn ghost small" data-circ-quita>Quitar lo mío</button><a class="btn ghost small" href="${esc(url)}" target="_blank" rel="noopener">Proponerlo para todos</a></span>` : ''}</div>`;
}
// ---------- combustible: el de los datos (openAIP, ENAIRE, correcciones) y, encima, lo que apunta el piloto en su aparato ----------
const COMB = {mogas: {c: 'MOGAS', n: 'MOGAS (gasolina 95 o 98)'}, avgas: {c: 'AVGAS', n: 'AVGAS 100LL'}, ul91: {c: 'UL91', n: 'UL91 (sin plomo)'}, jet: {c: 'Jet A-1', n: 'Jet A-1'}};
const COKEY = 'pistalibre-combustible';
let combMio = store.get(COKEY, {});
function combDe(a) { const m = combMio[a.id]; return m ? {l: m, mio: true} : {l: a.comb || [], src: a.combs, txt: a.combt}; }
function combHtml(a) {
  const c = combDe(a), hay = c.mio || c.l.length || c.txt, url = `https://github.com/ahidalgo1961/pista-libre/issues/new?title=${encodeURIComponent(`Combustible en ${a.n}`)}&body=${encodeURIComponent(`Campo: ${a.n} (${a.icao || a.id})\nCombustible: ${c.l.map(x => COMB[x].n).join(', ') || 'no hay'}\n\n¿Cómo lo sabes?: `)}`;
  return `<h3>Combustible</h3><p class="chips" role="group" aria-label="Combustible">${Object.entries(COMB).map(([k, v]) => `<button type="button" class="chip" data-comb="${k}" aria-pressed="${c.l.includes(k)}">${v.n}</button>`).join('')}</p>
    ${c.txt && !c.mio ? `<p class="notes">${esc(c.txt)}</p>` : ''}
    <p class="rev">${c.mio ? 'Puesto por ti, solo en este aparato.' : hay ? `Fuente: ${esc(c.src || 'openAIP')}.` : 'No sabemos si tiene. Si lo conoces, márcalo.'} ${c.mio ? '' : 'Tócalo para corregirlo en tu aparato. '}Llama antes de contar con él: los surtidores fallan y cambian.</p>
    ${c.mio ? `<div class="actions"><a class="btn ghost small" href="${esc(url)}" target="_blank" rel="noopener">Proponerlo para todos</a><button type="button" class="btn ghost small" data-comb-quita>Quitar lo mío</button></div>` : ''}`;
}
function show(id, fly = true) {
  const a = byId[id]; if (!a) return;
  // la ficha va en el panel de la lista. En la cabina o con otra ventana delante (la ruta en 3D…) ese panel no se ve: sale en una ventana encima
  const encima = document.body.classList.contains('vuelo') || !!document.querySelector('dialog[open]:not(.fichadlg)') || !!fichaDlg?.open; if (!encima) setList(true);
  const c = CATS[catOf(a)];
  const rws = (a.rw || []).map(r => `<div class="rw"><b>${esc(r.id || '—')}${r.dud ? ' <small class="rwdud" title="Los dos extremos de una pista se diferencian en 18 (09/27). Este no: compruébalo en la carta del campo.">designador dudoso</small>' : ''}</b>
      <span><strong>${r.len ? `${r.len.toLocaleString('es-ES', {useGrouping: 'always'})} m` : 'Largo sin dato'}</strong>${r.wid ? ` × ${r.wid} m` : ''}<small>${esc(r.sfc || 'Superficie sin dato')}${r.luz ? ' · iluminada' : ''}${r.of ? ' · medidas de ENAIRE' : ''}</small></span></div>`).join('');
  const fqs = (a.fq || []).map(f => `<tr><td>${esc(f.t)}</td><td>${esc(f.d)}</td><td class="freq">${esc(fmtFq(f.f))}</td></tr>`).join('');
  const fav = favs.has(a.id);
  const ll = `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)}`;
  const aip = /^(LE|GC)[A-Z]{2}$/.test(a.icao || '') ? `<a href="https://aip.enaire.es/AIP/" target="_blank" rel="noopener">AIP España (ENAIRE): busca ${esc(a.icao)}</a>`
    : paisOf(a) === 'PT' ? `<a href="https://ais.nav.pt/" target="_blank" rel="noopener">AIP Portugal (NAV Portugal)${a.icao ? `: busca ${esc(a.icao)}` : ''}</a>`
    : paisOf(a) === 'FR' ? `<a href="https://www.sia.aviation-civile.gouv.fr/" target="_blank" rel="noopener">SIA Francia: AIP y cartas VAC${a.icao ? ` (busca ${esc(a.icao)})` : ''}</a>${a.c === 'ulm' || !a.icao
      ? ' · <a href="https://basulm.ffplum.fr/" target="_blank" rel="noopener">BASULM (FFPLUM): fichas de campos ULM</a>' : ''}` : '';
  $('detail').innerHTML = `
    <button class="btn ghost small back" id="back" title="Cerrar la ficha" aria-label="Cerrar la ficha">✕</button>
    <h2>${esc(a.n)}</h2>
    <div class="kind"><span class="dot" style="background:${c.color}"></span>${a.c === 'ulm' ? 'Campo de ultraligeros (ULM)' : esc(c.label)}</div>
    <p class="place">${esc([a.mun, a.prov, a.reg].filter((x, i, l) => x && !l.slice(0, i).some(y => y && (y === x || y.endsWith(', ' + x)))).join(', '))}</p>
    <div class="fcampo" hidden></div>
    <section class="rwsec" aria-label="Pistas"><button type="button" class="btn ghost small v3dbtn" title="El campo en 3D, con sus pistas, el relieve y los espacios aéreos de alrededor">Ver en 3D</button><div class="rwplano" hidden></div>${rws || '<p class="empty">Sin datos de pista. ¿Lo conoces? Pulsa «Proponer una corrección».</p>'}</section>
    <dl class="facts">
      <div><dt>Código</dt><dd>${esc(a.icao || (/^ES-\d/.test(a.id) ? a.id : 'Sin código'))}</dd></div>
      <div${a.elevd && a.elev == null ? ' class="ancho"' : ''}><dt>Elevación</dt><dd>${elevHtml(a)}</dd></div>
      <div><dt>Latitud</dt><dd>${dms(a.lat, 'N', 'S')}</dd></div>
      <div><dt>Longitud</dt><dd>${dms(a.lon, 'E', 'W')}</dd></div>
      ${here ? `<div><dt>Distancia</dt><dd>${distTxt(km(here, a))}</dd></div>` : ''}
      ${a.perm ? `<div><dt>Permiso previo</dt><dd>${esc(a.perm)}</dd></div>` : ''}
      ${a.ulm === true && a.c !== 'ulm' ? `<div><dt>Ultraligeros</dt><dd>Admite ULM</dd></div>` : ''}
      ${a.tel ? `<div><dt>Contacto</dt><dd>${enlaces(esc(a.tel))}</dd></div>` : ''}
      ${webDe(a) ? `<div class="ancho"><dt>Web</dt><dd><a class="webf" href="${esc(webDe(a))}" target="_blank" rel="noopener">🌐 ${esc(dominio(webDe(a)))}</a></dd></div>` : ''}
    </dl>
    ${a.gestor ? `<p class="notes"><b>Gestor y contacto (AIP, AD 1.3):</b>\n${enlaces(esc(a.gestor))}</p>` : ''}
    ${a.act ? `<p class="badges">${a.act.map(x => `<span class="badge">${esc(x)}</span>`).join('')}</p>` : ''}
    ${a.notas ? `<p class="notes">${esc(a.notas)}</p>` : ''}
    ${a.ulmop ? `<p class="notes"><b>Titular (C) y escuela (E) registrados en el AIP (ENR 5.5):</b>\n${a.ulmop.map(esc).join('\n')}</p>` : ''}
    ${a.rev ? `<p class="rev">Datos revisados por la comunidad el ${esc(a.rev)}.</p>` : ''}
    <div class="actions">
      <button class="btn small" id="favBtn" aria-pressed="${fav}">${fav ? '★ En favoritos' : '☆ Añadir a favoritos'}</button>
      <button class="btn ghost small" id="copyBtn">Copiar coordenadas</button>
      <button class="btn ghost small" id="fixBtn">Proponer una corrección</button>
      <button class="btn ghost small" id="buiBtn">Buitres: dónde y a qué altura ↓</button>
    </div>
    <div class="rwcircw">${circuitoHtml(a)}</div>
    <h3>Frecuencias</h3>${fqs ? `<table><thead><tr><th>Tipo</th><th>Servicio</th><th>MHz</th></tr></thead><tbody>${fqs}</tbody></table>` : '<p class="empty">Sin frecuencia publicada.</p>'}
    <div class="fcomb">${combHtml(a)}</div>
    <div id="pnot"></div>
    ${docsHtml(a)}
    <div id="cams"></div>
    <div id="wx"></div>
    <h3>Enlaces</h3>
    <div class="links">
      ${a.docs ? '' : aip}
      ${a.mapa ? `<a href="${esc(a.mapa)}" target="_blank" rel="noopener">Ver en Insignia VFR (mapa oficial de ENAIRE)</a>` : ''}
      ${webDe(a) ? `<a href="${esc(webDe(a))}" target="_blank" rel="noopener">Web del campo</a>` : ''}
      <a href="https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lon}" target="_blank" rel="noopener">Ver en Google Maps (vista satélite)</a>
      ${(a.src || []).includes('OurAirports') ? `<a href="https://ourairports.com/airports/${encodeURIComponent(a.id)}/" target="_blank" rel="noopener">Ficha en OurAirports</a>` : ''}
      ${a.oaip ? `<a href="https://www.openaip.net/data/airports/${encodeURIComponent(a.oaip)}" target="_blank" rel="noopener">Ficha en openAIP</a>` : ''}
      ${a.osm ? `<a href="https://www.openstreetmap.org/${esc(a.osm)}" target="_blank" rel="noopener">Ver en OpenStreetMap</a>` : ''}
    </div>
    <p class="rev">Fuentes: ${esc([...(a.src || []), ...(a.rev ? ['correcciones de pilotos'] : [])].join(', ') || 'comunidad')}.</p>
    <p class="warn">Datos orientativos de una base comunitaria. Antes de volar, confirma con el campo (permiso previo, estado de pista) y revisa el AIP y los NOTAM.</p>`;
  $('detail').querySelector('.v3dbtn').onclick = () => { fichaDlg?.close?.(); window.CV.ruta3d.abreCampo(a.id); };
  window.CV.planta?.pon($('detail').querySelector('.rwplano'), a);
  window.CV.fotocampo?.pon($('detail').querySelector('.fcampo'), a);
  const cw = $('detail').querySelector('.rwcircw');
  const ponCirc = f => { const m = circuitos(), x = {...m[a.id]}; f(x); if (Object.keys(x).length) m[a.id] = x; else delete m[a.id]; localStorage.setItem(CKEY, JSON.stringify(m)); cw.innerHTML = circuitoHtml(a); window.CV.planta?.pon($('detail').querySelector('.rwplano'), a); window.CV.circuito?.cambia(); };      // (lo dibujado sigue al lado que pone el piloto: circuito.js)
  cw.onclick = e => {
    if (e.target.closest('[data-circ-quita]')) return ponCirc(x => { for (const k in x) delete x[k]; });
    const b = e.target.closest('[data-circ]'); if (!b) return;
    const [cab, lado] = b.dataset.circ.split(':');
    ponCirc(x => { if (x[cab] === lado || (!x[cab] && a.cir?.lados?.[cab] === lado)) delete x[cab]; else x[cab] = lado; });   // otro toque en el tuyo lo quita
  };
  cw.onchange = e => { const i = e.target.closest('[data-calt]'); if (!i) return; const v = Math.round(+i.value); ponCirc(x => { if (v >= 200 && v <= 3000) x[i.dataset.calt] = v; else delete x[i.dataset.calt]; }); };
  const fc = $('detail').querySelector('.fcomb');
  fc.onclick = e => {
    const b = e.target.closest('[data-comb]'), q = e.target.closest('[data-comb-quita]'); if (!b && !q) return;
    if (q) delete combMio[a.id]; else { const s = new Set(combDe(a).l); s.has(b.dataset.comb) ? s.delete(b.dataset.comb) : s.add(b.dataset.comb); combMio[a.id] = Object.keys(COMB).filter(k => s.has(k)); }
    store.set(COKEY, combMio); fc.innerHTML = combHtml(a); apply();
  };
  $('listView').hidden = !encima; $('detail').hidden = false; if (encima) fichaEncima(a); else $('panel').scrollTop = 0;
  $('back').onclick = closeDetail;
  window.CV.camaras?.ficha(a, $('cams'));
  $('fixBtn').onclick = () => window.CV.openForm?.(a.id);
  $('favBtn').onclick = () => { favs.has(a.id) ? favs.delete(a.id) : favs.add(a.id); store.set('pistalibre-favs', [...favs]); show(a.id, false); };
  $('buiBtn').onclick = () => document.getElementById('buitres')?.scrollIntoView({behavior: 'smooth', block: 'start'});
  $('copyBtn').onclick = async () => {
    try { await navigator.clipboard.writeText(`${a.n} (${a.icao || a.id}) ${dms(a.lat, 'N', 'S')} ${dms(a.lon, 'E', 'W')} · ${ll}`); toast('Coordenadas copiadas'); }
    catch { toast(ll); }
  };
  window.CV.onShow?.(a); window.CV.puntosFicha?.(a);
  if (fly && !encima) map.flyTo([a.lat, a.lon], Math.max(map.getZoom(), 11), {duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.8});
  if (location.hash !== '#' + a.id) history.replaceState(null, '', '#' + a.id);
}
const DOC_BASE = {'a:': 'https://aip.enaire.es/AIP/contenido_AIP/AD/', 'v:': 'https://guiavfr.enaire.es/contenido_GuiaVFR/AD/'};
const docUrl = u => DOC_BASE[u.slice(0, 2)] ? DOC_BASE[u.slice(0, 2)] + u.slice(2) : u;
function docsHtml(a) {
  if (!a.docs?.length) return '';
  const link = d => `<a class="doc" href="${esc(docUrl(d.u))}" target="_blank" rel="noopener"><span class="pdf">PDF</span>${esc(d.t)}</a>`;
  const main = a.docs.filter(d => d.g !== 'ifr'), ifr = a.docs.filter(d => d.g === 'ifr');
  return `<h3>Fichas y cartas oficiales</h3>
    <div class="docs">${main.map(link).join('')}</div>
    ${ifr.length ? `<details class="ifr"><summary>Cartas de vuelo instrumental (${ifr.length})</summary><div class="docs">${ifr.map(link).join('')}</div></details>` : ''}
    <p class="rev">Documentos de ENAIRE (AIP España y Guía VFR), siempre en su última versión publicada. Se abren con conexión a internet.</p>`;
}
let fichaDlg = null, fichaT = 0;
function fichaEncima(a) {
  if (!fichaDlg) {
    fichaDlg = document.createElement('dialog'); fichaDlg.className = 'fichadlg'; document.body.append(fichaDlg);
    fichaDlg.addEventListener('close', () => { $('panel').append($('detail')); closeDetail(); });       // (la ficha vuelve a su panel)
    fichaDlg.addEventListener('click', e => { if (e.target === fichaDlg && Date.now() - fichaT > 700) fichaDlg.close(); });       // un toque fuera la cierra
  }
  fichaDlg.setAttribute('aria-label', `Ficha de ${a.n}`); if (!fichaDlg.contains($('detail'))) fichaDlg.append($('detail'));
  if (!fichaDlg.open) { fichaT = Date.now(); fichaDlg.showModal(); } fichaDlg.scrollTop = 0; window.CV.log?.('mapa', `ficha de ${a.id} encima`);
}
function closeDetail() {
  if (fichaDlg?.open) return fichaDlg.close();
  $('detail').hidden = true; $('listView').hidden = false;
  history.replaceState(null, '', location.pathname + location.search); renderList();
}

// ---------- eventos ----------
// los filtros son una ventana más sobre el mapa (cabecera, minimizar, ✕, se mueve y sale en 🗔 Ventanas), y se abren
// desde la cabecera o, en modo vuelo (sin cabecera), desde su botón del mapa
{
  const F = $('filters'), cuerpo = document.createElement('div');
  cuerpo.className = 'tbody'; cuerpo.append(...F.childNodes);
  F.classList.add('tpanel', 'filtwin');
  F.innerHTML = `<div class="thead"><b class="ttl">Filtros</b><button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Cerrar los filtros" aria-label="Cerrar los filtros">✕</button></div>`;
  F.append(cuerpo);
  map.getContainer().append(F);
  const min = F.querySelector('.tmin');
  min.onclick = () => { const m = !F.classList.contains('min'); F.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', String(!m)); };
}
const filtrosVer = v => { const f = $('filters'); f.hidden = !v; f.classList.remove('oculto', 'min'); f.querySelector('.tmin').textContent = 'Minimizar ▾';
  $('filtersBtn').setAttribute('aria-expanded', String(v)); for (const b of document.querySelectorAll('.filtbtn')) b.setAttribute('aria-pressed', String(v)); };
$('filtersBtn').onclick = () => filtrosVer($('filters').hidden || $('filters').classList.contains('oculto'));
const FBtn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  const b = L.DomUtil.create('button', 'mapbtn filtbtn'); b.type = 'button'; b.textContent = '☰ Filtros'; b.title = 'Filtros: tipos de campo, espacios aéreos, zonas, capas…';
  L.DomEvent.disableClickPropagation(b); b.onclick = () => $('filtersBtn').click(); return b;
}});
new FBtn().addTo(map);
$('filtersClose').onclick = () => { $('filtersBtn').click(); $('filtersBtn').focus(); };
$('filters').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  if (b.dataset.capa) { window.CV.capas?.toggle(b.dataset.capa); return; }
  if (b.dataset.esp || b.dataset.traf) return;   // los espacios aéreos los gestiona espacios.js
  if (b.dataset.pais) {
    const k = b.dataset.pais, on = !st.paises.includes(k);
    st.paises = on ? [...st.paises, k] : st.paises.filter(x => x !== k);
    b.setAttribute('aria-pressed', on); fillProv(); apply();
    if (on && k !== 'ES') Promise.resolve(PAISES[k].aparte && loadPais(k)).then(() => {
      const pts = all.filter(a => paisOf(a) === k && a.lon > -10);
      if (pts.length && st.paises.includes(k)) map.fitBounds(L.latLngBounds(pts.map(a => [a.lat, a.lon])).pad(0.1));
    });
    return;
  }
  const [key, val] = b.dataset.cat ? ['cats', b.dataset.cat] : b.dataset.act ? ['acts', b.dataset.act] : b.dataset.bird ? ['birds', b.dataset.bird] : ['sfcs', b.dataset.sfc];
  st[key] = st[key].includes(val) ? st[key].filter(x => x !== val) : [...st[key], val];
  b.setAttribute('aria-pressed', st[key].includes(val)); apply();
});
function showActs() {
  for (const [k, l] of Object.entries(actLayers)) st.acts.includes(k) ? l.addTo(map) : l.remove();
  for (const [k, l] of Object.entries(birdLayers)) st.birds.includes(k) ? l.addTo(map) : l.remove();
}
let qt; $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value; apply(); if (!$('detail').hidden) closeDetail(); }, 150); });
$('q').addEventListener('keydown', e => { if (e.key !== 'Enter') return; clearTimeout(qt); st.q = e.target.value; apply(); if (shown[0]) show(shown[0].id); });
$('minLen').oninput = e => { st.minLen = +e.target.value; $('lenOut').textContent = st.minLen ? `≥ ${st.minLen} m` : 'cualquiera'; apply(); };
$('prov').onchange = e => { st.prov = e.target.value; apply(); fitShown(); };
// los filtros de combustible, con cuántos campos hay de cada uno en los países elegidos
function pintaComb() {
  const el = $('combs'), l = all.filter(a => st.paises.includes(paisOf(a))), n = k => l.filter(a => combDe(a).l.includes(k)).length; if (!el) return;
  el.innerHTML = Object.entries(COMB).map(([k, v]) => `<button type="button" class="chip" data-fcomb="${k}" aria-pressed="${!!st.comb?.includes(k)}" title="${v.n}">⛽ ${v.c} <small>${n(k)}</small></button>`).join('')
    + `<button type="button" class="chip" data-fcomb="nada" aria-pressed="${!!st.comb?.includes('nada')}" title="Campos de los que no se ha publicado ningún combustible (puede que tengan)">Sin combustible publicado</button>`;
}
$('combs').addEventListener('click', e => { const b = e.target.closest('[data-fcomb]'); if (!b) return; e.stopPropagation(); const k = b.dataset.fcomb; st.comb = st.comb?.includes(k) ? st.comb.filter(x => x !== k) : [...(st.comb || []), k]; apply(); });
$('onlyFq').onchange = e => { st.onlyFq = e.target.checked; apply(); };
$('onlyFav').onchange = e => { st.onlyFav = e.target.checked; apply(); };
$('sort').onchange = e => { st.sort = e.target.value; if (st.sort === 'near') locate(false); else apply(); };
$('reset').onclick = () => { for (const k of ['pres', 'conv']) if (window.CV.capas?.on[k]) window.CV.capas.toggle(k); Object.assign(st, {birds: [], acts: Object.keys(ACTS), q: '', cats: Object.keys(CATS).filter(k => CATS[k].on), sfcs: [], comb: [], minLen: 0, prov: '', onlyFq: false, onlyFav: false}); renderChips(); apply(); homeView(); };
$('list').addEventListener('click', e => {
  const bp = e.target.closest('button[data-buscapais]');
  if (bp) { bp.disabled = true; bp.textContent = 'Descargando…'; loadPais(bp.dataset.buscapais).then(apply); return; }
  const b = e.target.closest('button[data-id]'); if (!b) return;
  const k = b.dataset.pais;
  if (k && !st.paises.includes(k)) { st.paises = [...st.paises, k]; renderChips(); fillProv(); apply(); toast(`Encendido ${PAISES[k].label} en Filtros.`); }
  show(b.dataset.id);
});
addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (byId[id]) show(id); });
addEventListener('claude:export', e => e.detail.setRows('#list', shown.map(a => ({
  Nombre: a.n, Tipo: CATS[catOf(a)].label, País: PAISES[paisOf(a)].label, OACI: a.icao || '', Municipio: a.mun || '', 'Provincia, distrito o departamento': a.prov || '',
  'Pista más larga (m)': longest(a) || '', Superficie: sfcOf(a).join(', '), Frecuencias: (a.fq || []).map(f => `${f.d} ${f.f}`).join('; '), Combustible: combDe(a).l.map(x => COMB[x].c).join(', '),
  Latitud: a.lat, Longitud: a.lon, OurAirports: `https://ourairports.com/airports/${a.id}/`}))));
function fitShown() {
  if (!shown.length) return;
  map.fitBounds(L.latLngBounds(shown.map(a => [a.lat, a.lon])).pad(0.15), {maxZoom: 10});
}

// ---------- «Más cercanos» y «Cerca de mí» ----------
// Ordena por distancia a tu posición (GPS del teléfono o ubicación del navegador). Si no se puede obtener,
// usa el centro del mapa. Con el GPS en vuelo activo, la lista se reordena según te mueves.
const distTxt = k => `${k < 10 ? k.toFixed(1).replace('.', ',') : Math.round(k)} km · ${Math.round(k / 1.852)} NM`;
let hereMk = null, hereSrc = null;
function setHere(p, src, center) {
  const moved = !here || km(here, p) > 0.3;
  here = {lat: p.lat, lon: p.lon}; hereSrc = src;
  if (src === 'gps' && window.CV.gpsOn) { hereMk?.remove(); hereMk = null; }      // el avión del GPS ya marca la posición
  else if (hereMk) hereMk.setLatLng([here.lat, here.lon]).setTooltipContent(src === 'map' ? 'Centro del mapa (referencia de distancias)' : 'Tu posición');
  else hereMk = L.circleMarker([here.lat, here.lon], {renderer: canvas, radius: 8, color: '#fff', weight: 3, fillColor: src === 'map' ? '#94a3b8' : '#ffc400', fillOpacity: 1})
    .addTo(map).bindTooltip(src === 'map' ? 'Centro del mapa (referencia de distancias)' : 'Tu posición');
  hereMk?.setStyle({fillColor: src === 'map' ? '#94a3b8' : '#ffc400'});
  if (moved && st.sort === 'near') apply();
  if (center) map.setView([here.lat, here.lon], Math.max(map.getZoom(), 9));
}
function locate(center) {
  const fallback = msg => {
    if (here && hereSrc !== 'map') { apply(); return; }
    const c = map.getCenter(); setHere({lat: c.lat, lon: c.lng}, 'map'); apply();
    toast(msg + ' Ordeno por distancia al centro del mapa.');
  };
  // en la app de Android, la ubicación nativa del teléfono (como Google Maps); en la web, la del navegador
  const C = window.Capacitor, G = C?.isNativePlatform?.() ? (C.registerPlugin?.('Posicion') || C.Plugins?.Posicion) : null;
  if (!G && !navigator.geolocation) return fallback('Este navegador no da la ubicación.');
  if (here && hereSrc !== 'map' && !center) { apply(); }
  const ok = p => setHere({lat: p.coords.latitude, lon: p.coords.longitude}, 'geo', center);
  if (G) {
    (async () => {
      let st = await G.checkPermissions();
      if (st.location !== 'granted' && st.coarseLocation !== 'granted') st = await G.requestPermissions();
      if (st.location !== 'granted' && st.coarseLocation !== 'granted') throw new Error('permiso');
      ok(await G.getCurrentPosition({enableHighAccuracy: false}));
    })().catch(e => {
      const m = String(e?.message || e);
      if (/permiso|permission|denied/i.test(m)) return fallback('Sin permiso de ubicación para la app.');
      if (/disabled/i.test(m)) return fallback('La ubicación del teléfono está desactivada.');
      // sin servicios de Google (o APK antigua): la del navegador
      navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, () => fallback('No se pudo obtener tu ubicación.'), {enableHighAccuracy: false, timeout: 15000, maximumAge: 60000})
        : fallback('No se pudo obtener tu ubicación.');
    });
    return;
  }
  navigator.geolocation.getCurrentPosition(ok, () => fallback('No se pudo obtener tu ubicación.'), {enableHighAccuracy: false, timeout: 15000, maximumAge: 60000});
}
// si la referencia es el centro del mapa, sigue al mapa
map.on('moveend', () => { if (st.sort === 'near' && hereSrc === 'map') { const c = map.getCenter(); setHere({lat: c.lat, lon: c.lng}, 'map'); } });
if ((navigator.geolocation || window.Capacitor?.isNativePlatform?.()) && window.top === window) {
  const btn = document.createElement('button');
  btn.className = 'btn ghost'; btn.textContent = 'Cerca de mí'; btn.id = 'nearBtn';
  $('top').append(btn);
  btn.onclick = () => { st.sort = 'near'; $('sort').value = 'near'; locate(true); };
}
if (st.sort === 'near') setTimeout(() => locate(false), 0);

// ---------- cabecera plegable (móvil): plegada solo queda una fila con 🔍, Filtros y ☰; así el mapa gana sitio ----------
function cabecera(min, foco) {
  document.body.classList.toggle('hdrmin', min);
  localStorage.setItem('pistalibre-hdr', min ? 'min' : 'max');
  $('hdrMas').textContent = min ? '☰' : '▴';
  $('hdrMas').setAttribute('aria-expanded', !min);
  $('hdrQ').classList.toggle('on', !!st.q);
  setTimeout(() => map.invalidateSize(), 50);
  if (foco) setTimeout(() => $('q').focus(), 60);
}
$('hdrMas').onclick = () => cabecera(!document.body.classList.contains('hdrmin'));
$('hdrQ').onclick = () => document.body.classList.contains('hdrmin') ? cabecera(false, true) : $('q').focus();
$('q').addEventListener('input', () => $('hdrQ').classList.toggle('on', !!$('q').value));
cabecera(localStorage.getItem('pistalibre-hdr') !== 'max');      // plegada por defecto (solo cambia algo en pantallas estrechas)

const APK = 'https://ahidalgo1961.github.io/pista-libre/pista-libre.apk';      // (la copia de la web, que se publica con el aviso de versión nueva: la de GitHub da 404 un minuto al publicar, #45)

// ---------- dentro de la app de Android: ¿hay una APK más nueva? ----------
// Cada APK lleva su apk-version.json (lo escribe GitHub al construirla) y la web publica el de la última.
// Se comprueba al abrir la app y al volver a ella (como mucho cada 6 h); «Más tarde» lo calla 3 días.
const fechaV = v => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;
// La app se actualiza ella misma (plugin nativo Actualizar): baja la APK con su progreso y abre la pantalla de instalar, donde Android
// pide confirmar. Las APK anteriores a la 140 no lo llevan: ahí «Descargar» sigue pasando el enlace al navegador.
const ACT = window.Capacitor?.isPluginAvailable?.('Actualizar') ? window.CV?.nativo?.('Actualizar') || window.Capacitor.registerPlugin?.('Actualizar') || window.Capacitor.Plugins?.Actualizar : null;
// La busca al abrirla, al volver a ella y cada 10 min mientras está abierta. La baja sola (unos 8 MB; no con «ahorro de datos») y avisa cuando ya
// está lista para instalar. Volando de verdad no busca ni avisa: espera a que acabes. A mano mira ya, sin el «Más tarde», y siempre contesta algo.
const volandoYa = () => document.body.classList.contains('vuelo') && !window.CV.simEstado?.() && window.CV.vueloEstado?.()?.suelo === false,      // (en Vuelo pero parado en el suelo, sí avisa)
  nomV = w => w.n ? `la v${window.CV.verTxt && w.n >= 2000 ? `${Math.floor(w.n / 1000)}.${w.n % 1000}` : w.n}` : `la del ${fechaV(w.v)}, ${horaV(w.v)}`;
const horaV = v => new Date(Date.UTC(+v.slice(0, 4), v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(8, 10), +v.slice(10, 12))).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});
let updMira = 0, updBusca = false;
async function checkApk(aMano) {
  if (!window.Capacitor?.isNativePlatform?.()) return;
  const ahora = Date.now(), di = t => { if (aMano) window.CV.toast(t, 5000); };
  if (updBusca) return di('Ya se está buscando o descargando.');
  if (!aMano && (volandoYa() || ahora - updMira < 10 * 60e3)) return;
  updBusca = true;
  try {
    const local = await fetch('apk-version.json').then(r => r.ok ? r.json() : null).catch(() => null) /* (lo dice el «No se sabe qué versión tienes instalada» de abajo) */;
    if (!local?.v) return di('No se sabe qué versión tienes instalada.');
    di('Buscando una versión nueva…');
    const web = await fetch(`https://ahidalgo1961.github.io/pista-libre/apk-version.json?t=${ahora}`, {cache: 'no-store'}).then(r => r.ok ? r.json() : null);
    if (!web?.v) return di('No se ha podido comprobar. Prueba dentro de un rato.');
    updMira = ahora;
    if (web.v <= local.v) return di(`Tienes la última versión, la v${window.CV.verTxt}.`);
    const [nv, cuando] = (localStorage.getItem('pistalibre-upd-no') || '').split('|');
    if (!aMano && nv === web.v && ahora - (+cuando || 0) < 3 * 86400e3) return;
    const ya = document.querySelector('.updbar'); if (ya && (ya._v === web.v || ya._baja)) return;       // ya está avisado
    // descargada de antemano: solo queda instalar. Si falla, el aviso sale igual, con «Actualizar»
    // (como mucho 90 s: si la descarga se atasca, el aviso sale igual, con «Actualizar»; antes se quedaba esperando para siempre y no avisaba nunca)
    if (ACT && !aMano && !navigator.connection?.saveData) try { if (!(await ACT.estado({v: web.v})).lista) await Promise.race([ACT.descargar({v: web.v}), new Promise((_, no) => setTimeout(() => no(new Error('tarda más de 90 s')), 90e3))]); } catch (e) { window.CV.log?.('red', `versión nueva sin descargar: ${e?.message || e}`, 1); }
    ya?.remove();
    const bar = document.createElement('div');
    bar.className = 'apkbar updbar'; bar._v = web.v; bar.hidden = volandoYa();
    bar.innerHTML = `<span class="updt" role="status"><b>Hay una versión nueva</b>: ${nomV(web)}. Tienes la v${window.CV.verTxt}.</span><progress class="updp" max="100" value="0" hidden aria-label="Descarga"></progress>
      ${ACT ? '<button type="button" class="btn small upda" title="Instalar la versión nueva; se conservan tus rutas y favoritos">Actualizar</button>' : `<a class="btn small" href="${APK}" title="Descargar la versión nueva">Descargar</a>`} <a class="apkhow" href="manual.html#actualizar" title="Cómo se actualiza">¿Cómo?</a>
      <button type="button" class="apkx" title="Quitar el aviso de esta versión durante 3 días">Más tarde</button>`;
    document.body.prepend(bar); window.CV.log?.('app', `aviso de versión nueva: ${web.v}`);
    const quitar = () => { bar.remove(); setTimeout(() => map.invalidateSize(), 50); };
    bar.querySelector('.apkx').onclick = () => { localStorage.setItem('pistalibre-upd-no', `${web.v}|${Date.now()}`); if (bar._baja) ACT.cancelar().catch(() => {}) /* (cancelar una descarga que ya no está: da igual) */; quitar(); };
    if (ACT) actualiza(bar, web); else bar.querySelector('a.btn').addEventListener('click', () => setTimeout(quitar, 500));
    setTimeout(() => map.invalidateSize(), 50);
  } catch (e) { window.CV.log?.('red', `buscar versión nueva: ${e?.message || e}`, 1); di('Sin conexión: no se ha podido comprobar.'); }
  finally { updBusca = false; }
}
async function actualiza(bar, {v, n}) {
  const txt = t => { bar.querySelector('.updt').textContent = t; }, b = bar.querySelector('.upda'), p = bar.querySelector('.updp'), x = bar.querySelector('.apkx');
  const mb = n => (n / 1048576).toFixed(1).replace('.', ',');
  let lista = !!(await ACT.estado({v}).catch(() => null) /* (si no se sabe, se ofrece descargarla otra vez) */)?.lista;
  if (lista) { txt(`${n ? nomV({v, n}).replace('la', 'La') : 'La versión nueva'} ya está descargada. Tienes la v${window.CV.verTxt}.`); b.textContent = 'Instalar'; }
  b.onclick = async () => {
    b.disabled = true; let oye = null;
    try {
      if (!lista) {
        bar._baja = true; b.hidden = true; p.hidden = false; p.removeAttribute('value'); x.textContent = 'Cancelar'; txt('Descargando la versión nueva…');
        oye = await ACT.addListener('progreso', e => { if (e.total > 0) p.value = 100 * e.van / e.total; txt(`Descargando la versión nueva… ${mb(e.van)}${e.total > 0 ? ` de ${mb(e.total)}` : ''} MB`); });
        await ACT.descargar({v}); lista = true;
      }
      bar._baja = false; txt('Descargada. Confirma la instalación en la pantalla de Android. La primera vez te pedirá permitir que Pista Libre instale aplicaciones.');
      // (Android cierra la app para instalar la nueva: que al volver no lo tome por un cierre de golpe, registro.js; #88)
      try { localStorage.setItem('pistalibre-instala', JSON.stringify({t: Date.now(), de: document.querySelector('script[src*="registro.js?v="]')?.src.match(/v=(\d+)/)?.[1] || ''})); } catch (e) { window.CV.log?.('app', `no se ha podido apuntar la instalación: ${e?.message || e}`, 1); }
      await ACT.instalar({v}); b.textContent = 'Instalar';
    } catch (e) {
      if (e?.code === 'FALTA') lista = false;
      txt(e?.code === 'PERMISO' ? 'Falta el permiso: activa «Permitir de esta fuente» para Pista Libre y pulsa Instalar.' : `No se ha podido actualizar: ${e?.message || 'error desconocido'}`);
      b.textContent = lista ? 'Instalar' : 'Reintentar';
    }
    oye?.remove?.(); bar._baja = false; b.hidden = false; b.disabled = false; p.hidden = true; x.textContent = 'Más tarde';
  };
}
setTimeout(() => checkApk(), 3000); setInterval(() => { if (!document.hidden) checkApk(); }, 5 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkApk(); });
setInterval(() => { const b = document.querySelector('.updbar'), v = b && volandoYa(); if (b && b.hidden !== v) b.hidden = v; }, 1500);

// ---------- ocultar / mostrar el panel de la lista (mapa a pantalla completa) ----------
let listBtn = null;
function setList(on) {
  if (window.CV.cajon?.lista?.(on)) return;      // (en el Mapa, la lista es la lengüeta «Campos»: modos.js)
  const was = !document.body.classList.contains('nolist');
  document.body.classList.toggle('nolist', !on);
  localStorage.setItem('pistalibre-nolist', on ? '0' : '1');
  if (listBtn) { listBtn.setAttribute('aria-pressed', on); listBtn.textContent = on ? 'Mapa completo' : 'Ver lista'; listBtn.title = on ? 'Ocultar la lista de campos y ver el mapa a pantalla completa' : 'Volver a mostrar la lista de campos'; }
  if (was !== on) setTimeout(() => map.invalidateSize(), 50);
}
const ListBtn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  listBtn = L.DomUtil.create('button', 'mapbtn listbtn');
  listBtn.type = 'button';
  L.DomEvent.disableClickPropagation(listBtn);
  listBtn.onclick = () => setList(document.body.classList.contains('nolist'));
  return listBtn;
}});
new ListBtn().addTo(map);
// ---------- pantalla completa: en el navegador, la suya; en la app de Android, sin la barra de estado ni la de navegación (PantallaPlugin) ----------
// Sus botones (uno en cada modo) los pone modos.js. Se sale con el mismo botón; en el ordenador, también con Esc.
const fsNat = !!window.Capacitor?.isNativePlatform?.(), FSK = 'pistalibre-pantalla';
const fsHay = fsNat || !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
let fsN = false;
const fsOn = () => fsNat ? fsN : !!document.fullscreenElement;
const fsPinta = () => { document.body.classList.toggle('pantalla', fsOn()); document.dispatchEvent(new Event('pantallacompleta')); setTimeout(() => map.invalidateSize(), 120); };
async function pantalla(v) {
  if (!fsHay || v === fsOn()) return;
  try {
    if (fsNat) { await window.CV.nativo('Pantalla').completa({on: v}); fsN = v; localStorage.setItem(FSK, v ? '1' : ''); fsPinta(); }
    else { if (v) await document.documentElement.requestFullscreen({navigationUI: 'hide'}); else await document.exitFullscreen(); localStorage.setItem(FSK, v ? '1' : ''); }
  } catch { toast('Este aparato no deja usar la pantalla completa.'); }
}
document.addEventListener('fullscreenchange', fsPinta);
if (fsNat && localStorage.getItem(FSK)) setTimeout(() => pantalla(true), 600);      // en la app se recuerda
// instalada con su icono, también: el navegador exige que toques la pantalla, así que vuelve con el primer toque (en una pestaña normal, no)
else if (fsHay && localStorage.getItem(FSK) && matchMedia('(display-mode: standalone)').matches) addEventListener('click', () => setTimeout(() => pantalla(true), 0), {once: true, capture: true});
$('listHide').onclick = () => setList(false);
setList(localStorage.getItem('pistalibre-nolist') !== '1');

// provincias (España) y distritos (Portugal) de los países activos, agrupados por país
function fillProv() {
  const groups = st.paises.map(k => [k, [...new Set(all.filter(a => paisOf(a) === k).map(a => a.prov).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))]);
  const opt = x => `<option${x === st.prov ? ' selected' : ''}>${esc(x)}</option>`;
  $('prov').innerHTML = '<option value="">Todas</option>' + (groups.length > 1
    ? groups.map(([k, l]) => `<optgroup label="${PAISES[k].label} (${PAISES[k].div})">${l.map(opt).join('')}</optgroup>`).join('')
    : (groups[0]?.[1] || []).map(opt).join(''));
  if (st.prov && !groups.some(([, l]) => l.includes(st.prov))) { st.prov = ''; $('prov').value = ''; }
}

// ---------- correcciones de la comunidad (data/correcciones.json) ----------
// { "campos": { "<id>": { cambios }, ... }, "nuevos": [ { id, n, lat, lon, ... } ] }
function applyFixes(list, fx) {
  const ch = fx?.campos || {};
  const out = [];
  for (const a of list) {
    const f = ch[a.id];
    if (f?.cerrado) continue;
    out.push(f ? Object.assign(a, f, f.ulm === true && a.c === 'campo' ? {c: 'ulm'} : {}) : a);
  }
  for (const n of fx?.nuevos || []) out.push(Object.assign({c: n.ulm ? 'ulm' : 'campo', nuevo: true}, n));
  return out;
}

// ---------- zonas de actividades (AIP ENR 5.5) ----------
async function loadActs() {
  try {
    const d = await fetch('data/actividades.json').then(r => r.json());
    const actPane = map.createPane('acts'); actPane.style.zIndex = 390;
    const rend = L.canvas({pane: 'acts'});
    for (const k of Object.keys(ACTS)) actLayers[k] = L.layerGroup();
    for (const z of d.zonas) {
      const c = ACTS[z.t]; if (!c) continue;
      const style = {interactive: false, renderer: rend, color: c.color, weight: 1.5, dashArray: '4 3', fillColor: c.color, fillOpacity: 0.12};
      const html = `<b>${esc(c.label)}: ${esc(z.n)}</b>${z.alt ? `<br>Altura: ${esc(z.alt)}` : ''}${z.obs ? `<br>${esc(z.obs)}` : ''}${z.op ? `<br>${esc(z.op)}` : ''}<br><small>AIP España ENR 5.5 · ${esc(z.id || '')}</small>`;
      const shape = z.poly ? L.polygon(z.poly, style) : z.r ? L.circle([z.lat, z.lon], {...style, radius: z.r}) : null;
      const dot = L.circleMarker([z.lat, z.lon], {interactive: false, renderer: rend, radius: radioAct(), color: '#fff', weight: 1, fillColor: c.color, fillOpacity: 1});
      for (const l of [shape, dot]) if (l) l.addTo(actLayers[z.t]);
      actDots.push(dot);
      actZonas.push({t: z.t, html, poly: z.poly, lat: z.lat, lon: z.lon, r: z.r || (z.poly ? 0 : 1500), n: `${c.label}: ${z.n}`, alt: z.alt || ''});
    }
    showActs();
  } catch (err) { console.error(err); }
}

// ---------- carga ----------
async function load() {
  try {
    const [d, p, fx] = await Promise.all([fetch('data/aerodromos.json').then(r => r.json()), fetch('data/provincias.json').then(r => r.json()),
      fetch('data/correcciones.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
    loadActs();
    const osm = await fetch('data/osm.json').then(r => r.ok ? r.json() : {aerodromos: []}).catch(() => ({aerodromos: []}));
    // Mapa base propio (provincias) bajo las teselas: se ve solo si OpenStreetMap no carga
    map.createPane('base').style.zIndex = 150;
    L.geoJSON(p, {interactive: false, renderer: L.canvas({pane: 'base'}),
      style: () => ({color: cssColor('--prov'), weight: 1,
        fillColor: cssColor('--land'), fillOpacity: 1})}).addTo(map);
    baseFx = fx;
    // país de un punto (para avisos de la ruta): polígonos de los distritos de Portugal
    const ptPolys = p.features.filter(f => f.properties.pais === 'PT').flatMap(f => f.geometry.coordinates)
      .map(poly => ({poly, bb: poly[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90])}));
    const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const esPolys = p.features.filter(f => !f.properties.pais).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
      .map(poly => ({poly, bb: poly[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90])}));
    const en = (polys, lat, lon) => polys.some(({poly, bb}) => lon >= bb[0] && lon <= bb[2] && lat >= bb[1] && lat <= bb[3] && inRing(lon, lat, poly[0]));
    // Francia sin descargar sus polígonos: lo que no es España ni Portugal al norte de los Pirineos (o en Córcega)
    window.CV.paisAt = (lat, lon) => en(ptPolys, lat, lon) || (lon < -15 && lat > 32 && lat < 40.5) ? 'PT' : en(esPolys, lat, lon) ? 'ES'
      : lat < 51.2 && lon > -5 && lon < 9.7 && (lat > 42.3 || (lon > 8.4 && lat > 41.3)) ? 'FR' : 'ES';
    avisaPaises(true);      // (ya se sabe de qué país es cada sitio)
    all = applyFixes(d.aerodromos.concat(osm.aerodromos || []), fx);
    addMarkers(all);
    fillProv();
    $('gen').textContent = `Datos generados el ${d.generado}.`;
    window.CV.buiCuts = d.buiCuts;
    renderChips(); apply(); traeGeo('');
    let id = decodeURIComponent(location.hash.slice(1)); if (!byId[id] && aliasDe[id]) id = aliasDe[id];
    for (const k of st.paises) if (PAISES[k].aparte) loadPais(k);
    if (byId[id]) show(id);
    else if (/^(FR|LF)/.test(id) || (id && !st.paises.includes('FR'))) loadPais('FR').then(() => {   // enlace a un campo de Francia
      if (!byId[id]) return toast(`No existe ningún campo «${id}». Búscalo por su nombre o su código OACI.`, 5000);
      if (!st.paises.includes('FR')) { st.paises.push('FR'); renderChips(); fillProv(); apply(); }
      show(id);
    });
  } catch (err) {
    $('count').textContent = 'No se pudieron cargar los datos';
    console.error(err);
  }
}
// ---------- cada campo, con sus pistas: una raya por pista, con su orientación (planta.js), en vez del círculo ----------
// De lejos, de un tamaño que se vea; de cerca, a escala y en su sitio. Los que no tienen pistas con número (helipuertos y algún campo) siguen con el círculo. Se elige en Capas
const KPIS = 'pistalibre-campos'; let conPistas = localStorage.getItem(KPIS) !== 'punto';
const geoPis = {};      // la posición de las pistas, por fichero ('' o 'fr'); mientras no llega, vale el número de la pista
function rayas(a) {      // [rumbo en radianes, medio largo (m), centro al este y al norte (m), puesto entre las paralelas]
  const f = a.pais === 'FR' ? 'fr' : ''; if (!window.CV.planta) return []; if (a._ray && a._rayG === geoPis[f]) return a._ray; a._rayG = geoPis[f];
  let P = []; try { P = window.CV.planta.pistas(a); } catch (e) { window.CV.log?.('mapa', `pistas de ${a.id}: ${e.message}`, 1); } const R = P.filter(p => isFinite(p.h)).map(p => { const h = (p.h % 180 + 180) % 180 * Math.PI / 180; return {h, m: p.l / 2, c: p.c, n: 0}; });
  for (const r of R) { const F = R.filter(q => Math.abs(Math.sin(q.h - r.h)) < .14); if (F.length > 1) { const lado = q => q.c[0] * Math.cos(r.h) - q.c[1] * Math.sin(r.h); r.n = [...F].sort((x, y) => lado(x) - lado(y)).indexOf(r) - (F.length - 1) / 2; } } return a._ray = R;
}
const Campo = L.CircleMarker.extend({
  // en píxeles, alrededor del campo: [x0, y0, x1, y1]; y el grueso
  _trazos() {
    const a = this.options.campo, R = conPistas && this._map && this._map.getZoom() > LEJOS ? rayas(a) : []; if (!R.length) return null; const mpp = 40075017 * Math.cos(a.lat * Math.PI / 180) / 256 / 2 ** this._map.getZoom(), r = this._radius, g = Math.max(2, r * .62), z = this._map.getZoom(), min = z <= 6 ? 4.5 : z <= 7 ? 5.5 : Math.max(6, r * 1.75);
    return {g, T: R.map(q => { const l = Math.max(min, q.m / mpp), s = Math.sin(q.h), c = Math.cos(q.h), se = Math.hypot(...q.c) / mpp, d = q.n * Math.max(0, g + 2.5 - (R.length > 1 ? se : 0)), x = q.c[0] / mpp + c * d, y = -q.c[1] / mpp + s * d; return [x - s * l, y + c * l, x + s * l, y - c * l]; })};
  },
  // a cuántos píxeles queda un toque (dx, dy desde el campo): vale tocar cualquier punto de una pista
  lejos(dx, dy) { let d = Math.hypot(dx, dy); for (const [a, b, c, e] of this._trazos()?.T || []) { const u = c - a, v = e - b, f = Math.max(0, Math.min(1, ((dx - a) * u + (dy - b) * v) / (u * u + v * v || 1))); d = Math.min(d, Math.hypot(dx - a - f * u, dy - b - f * v)); } return d; },
  // lo que ocupa a los lados, para que el nombre no lo pise
  ocupa() { const t = this._trazos(); return t ? Math.max(this._radius, Math.min(15, Math.max(...t.T.flat().map(Math.abs)))) : this._radius; },
  _updateBounds() { L.CircleMarker.prototype._updateBounds.call(this); const t = this._trazos(); if (!t || !this._pxBounds) return; const m = t.g + 4, X = t.T.flatMap(q => [q[0], q[2]]), Y = t.T.flatMap(q => [q[1], q[3]]); this._pxBounds.extend(this._point.add([Math.min(...X) - m, Math.min(...Y) - m])).extend(this._point.add([Math.max(...X) + m, Math.max(...Y) + m])); },
  _updatePath() {
    if (this._map === map && lejanos.has(this.options.campo?.id)) return;
    const t = this._trazos(), R = this._renderer; if (!t) return L.CircleMarker.prototype._updatePath.call(this); if (!R._drawing || !this._renderer._bounds.intersects(this._pxBounds)) return;
    const c = R._ctx, o = this.options, p = this._point; c.save(); c.lineCap = 'round'; for (const [col, w, al] of [[o.color, t.g + (o.marca ? .7 : o.weight) * 2, o.opacity], [o.fillColor, t.g, o.fillOpacity]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const q of t.T) { c.moveTo(p.x + q[0], p.y + q[1]); c.lineTo(p.x + q[2], p.y + q[3]); } c.stroke(); } c.restore();
  }});
function repintaCampos() { for (const k in markers) { const m = markers[k]; if (m._map) { m._updateBounds(); m.redraw(); } } window.CV.pintaNombres?.(); document.dispatchEvent(new Event('campos')); }
const traeGeo = async f => { const d = await window.CV.planta?.carga(f === 'fr'); if (d && d !== geoPis[f]) { geoPis[f] = d; repintaCampos(); } };
document.addEventListener('pistas', () => traeGeo(''));      // (los campos pueden estar pintados antes de que cargue planta.js)
function addMarkers(list) {
  for (const a of list) {
    a._s = norm([a.n, a.no, a.icao, a.id, a.mun, a.prov, a.reg].join(' '));   // 'no': el nombre original, si se tradujo
    byId[a.id] = a;
    for (const x of a.alias || []) { aliasDe[x] = a.id; if (favs.delete(x)) { favs.add(a.id); store.set('pistalibre-favs', [...favs]); } }   // ids que cambiaron o se juntaron: los enlaces, las rutas guardadas y los favoritos de antes siguen valiendo
    const c = CATS[catOf(a)];
    markers[a.id] = new Campo([a.lat, a.lon], {campo: a, renderer: canvas, radius: radioCampo(c), color: '#fff', weight: grosorCampo(), fillColor: c.color, fillOpacity: 1})
      .bindTooltip(a.n, {direction: 'top', offset: [0, -6]});   // el toque lo resuelve el gestor único de toques (más abajo)
  }
}
// países en ficheros aparte (Francia): campos, campos de OSM y departamentos; también sus espacios aéreos y puntos VFR
function loadPais(k) {
  if (!PAISES[k]?.aparte) return Promise.resolve();
  return cargando[k] = cargando[k] || (async () => {
    const f = k.toLowerCase(), j = n => fetch(`data/${n}_${f}.json`).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { window.CV.log?.('red', `data/${n}_${f}.json sin cargar: ${e?.message || e}`, 1); return null; });
    window.CV.espacios?.addPais?.(k); window.CV.vfrAdd?.(k);
    for (let i = 0; !baseFx && !all.length && i < 600; i++) await new Promise(r => setTimeout(r, 100));   // espera a la carga de España y Portugal
    const [d, osm, p] = await Promise.all([j('aerodromos'), j('osm'), j('provincias')]);
    if (!d) { cargando[k] = null; toast(`No se pudieron descargar los campos de ${PAISES[k].label}.`); apply(); return; }
    if (p) L.geoJSON(p, {interactive: false, renderer: L.canvas({pane: 'base'}),
      style: () => ({color: cssColor('--prov'), weight: 1, fillColor: cssColor('--land'), fillOpacity: 1})}).addTo(map);
    const nuevos = applyFixes(d.aerodromos.concat(osm?.aerodromos || []).filter(a => !byId[a.id]), {campos: baseFx?.campos});
    addMarkers(nuevos); if (k === 'FR') traeGeo('fr');
    all = all.concat(nuevos);
    cargado[k] = true;
    fillProv(); apply();
    window.CV.onPaisCargado?.(k);
  })();
}
load();
// Open-Meteo: su cupo gratuito (por conexión: el PC y el teléfono de casa comparten el mismo) cuenta cada punto, y cada
// 10 variables, como una consulta. Lo ya pedido se guarda una hora en la caché del navegador (al recargar no se vuelve a
// pedir) y, si responde que se ha pasado del límite (429), no se le pide nada más en 2 minutos (se usa lo guardado)
let omPausa = 0, omLimpia = false;
async function fetchOM(url, ttl = 3600e3) {
  const c = typeof caches !== 'undefined' ? await caches.open('om').catch(() => null) /* (sin caché: se pide a la red cada vez) */ : null;
  if (c && !omLimpia) { omLimpia = true; c.keys().then(ks => ks.forEach(k => c.match(k).then(r => { if (r && Date.now() - +(r.headers.get('x-t') || 0) > 6 * 3600e3) c.delete(k); }))).catch(() => {}) /* (limpieza de la caché: si falla, se hace en la próxima sesión) */; }
  const hit = await c?.match(url).catch(() => null) /* (sin caché: se pide a la red) */;
  if (hit && Date.now() - +(hit.headers.get('x-t') || 0) < ttl) return hit;
  if (Date.now() < omPausa) return hit || new Response('{"error":true}', {status: 429});
  let r;
  try { r = await fetch(url); } catch (e) { if (hit) return hit; throw e; }
  if (r.status === 429) { omPausa = Date.now() + 120e3; return hit || r; }
  if (r.ok && c) { const b = await r.clone().blob(); c.put(url, new Response(b, {headers: {'content-type': 'application/json', 'x-t': String(Date.now())}})).catch(() => {}) /* (guardar en la caché es solo un ahorro: los datos ya han llegado) */; }
  return r;
}
// el interruptor «En el mapa» de un bloque de la lengüeta Meteo (#107): cada bloque pinta el suyo; el toque lo atiende modos.js
const visPon = (b, t, v) => { b.setAttribute('aria-checked', String(!!v)); b.setAttribute('aria-label', `${t} en el mapa`); b.title = `${t}: ${v ? 'se ve' : 'no se ve'} en el mapa. Tócalo para ${v ? 'ocultar' : 'enseñar'} solo esta capa; para quitarla del todo, en Capas`; return b; };
const visBoton = (k, t, v) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cajvis'; b.setAttribute('role', 'switch'); b.dataset.capa = k; b.innerHTML = '<span>En el mapa</span><i></i>'; return visPon(b, t, v).outerHTML; };
window.CV = {visPon, visBoton, registro: window.Registro, log: window.Registro.log, circuitoLado, circuitoDe, ponLado, elevDe, elevTxt, fetchOM, get omPausado() { return Date.now() < omPausa; }, loadPais, paisCargado: k => !!cargado[k], get all() { return all; }, byId, campoDe: id => byId[id] || byId[aliasDe[id]] || null, PAISES, paisOf, paisOn: k => st.paises.includes(k || 'ES'), paisIcao, celdaOn, map, show, toast, setHere, esc, dms, CATS, catOf, ACTS, actZonas, fmtFq, km, longest, birdLayers, st, showActs, renderChips};
window.CV.fondo = fondoApi;
window.CV.campos = {get como() { return conPistas ? 'pista' : 'punto'; }, pon(k) { conPistas = k !== 'punto'; localStorage.setItem(KPIS, conPistas ? 'pista' : 'punto'); repintaCampos(); }};

if ('serviceWorker' in navigator && window.top === window && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(err => {
    console.error('Modo sin conexión no disponible:', err);
    toast('Aviso: no se ha podido preparar el modo sin conexión. La app funciona, pero sin cobertura no abrirá.', 8000);
  });
}

// ---------- carteles sobre el mapa ----------
// Los avisos (tráfico, GPS, estado del tráfico) van en una sola columna arriba a la derecha, debajo de los botones
// de los buitres: así no se pisan entre sí ni con los botones de la izquierda. Además se pueden arrastrar a otro
// sitio del mapa (doble toque para devolverlos a su sitio).
const Dock = L.Control.extend({options: {position: 'topright'}, onAdd() {
  const d = L.DomUtil.create('div', 'mapdock');
  L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
  return d;
}});
const dockEl = new Dock().addTo(map).getContainer();
function dockAncho() {     // lo que queda libre a la derecha de la columna de botones de la izquierda
  const m = map.getContainer().getBoundingClientRect();
  let izq = m.left;
  for (const c of map.getContainer().querySelectorAll('.leaflet-top.leaflet-left .leaflet-control')) izq = Math.max(izq, c.getBoundingClientRect().right);
  const libre = m.right - izq - 18;
  dockEl.style.maxWidth = Math.max(180, Math.min(dockUser || 440, libre)) + 'px';
  dockEl.style.width = dockUser ? dockEl.style.maxWidth : '';
}
map.on('resize', dockAncho); setTimeout(dockAncho, 0);
// bordes para arrastrar con el dedo (abajo, izquierda y derecha; arriba ya está la cabecera): unas franjas finas por
// encima del contenido, solo en pantallas táctiles (CSS). Si una ventana rehace su contenido, se vuelven a poner
const bordes = el => { if (el.querySelector(':scope > .vborde')) return; for (const k of ['b', 'l', 'r']) el.append(Object.assign(document.createElement('div'), {className: 'vborde vb-' + k, title: 'Arrastra para mover la ventana'})); };
const conBordes = new Set();
setInterval(() => { for (const el of conBordes) if (el.isConnected) bordes(el); encajaV(); }, 1500);
// ---------- tamaño de las ventanas, desde cualquiera de sus cuatro esquinas ----------
// Pulsar cerca de una esquina (con el ratón, 12 px; con el dedo, 24 px) y arrastrar cambia el tamaño; la esquina de
// enfrente se queda quieta. Los botones de la esquina (✕) siguen siendo botones. Doble clic o doble toque en una esquina:
// tamaño original. El tamaño se recuerda en este dispositivo
const TAMK = 'pistalibre-tam-', RMIN = {w: 170, h: 70};
const claveTam = el => { if (el.classList.contains('trfbar')) return null;       // el aviso del tráfico se ajusta a su texto: ni se estira ni guarda tamaño
  for (const c of el.classList) if (!/^(tpanel|movible|movido|moviendo|min|redim|oculto|full|sobre|real|compacto|plegado)$/.test(c)) return TAMK + c; return null; };
const sinRedim = el => el.classList.contains('trfbar') || el.classList.contains('rpanel') && !document.body.classList.contains('ancho') || el.classList.contains('full') || el.classList.contains('min') || el.classList.contains('plegado') || !!el.parentElement?.closest('.movible') || !!el.closest('.v2caj');
function esquina(el, e, z = e.pointerType === 'mouse' ? 12 : 24) {
  const r = el.getBoundingClientRect();
  const iz = e.clientX - r.left < z, de = r.right - e.clientX < z, ar = e.clientY - r.top < z, ab = r.bottom - e.clientY < z;
  return (ar || ab) && (iz || de) ? (ar ? 'n' : 's') + (iz ? 'w' : 'e') : null;
}
// las ventanas de la columna de la derecha (GPS, ángel…) tienen el ancho de la columna: cambiar el de una cambia el de
// la columna (y el de todas las de ella)
const DOCKK = TAMK + 'columna';
let dockUser = +localStorage.getItem(DOCKK) || 0;
// (nunca más que la pantalla: el tamaño pudo guardarse con el teléfono tumbado. El guardado no se toca, y vuelve donde cabe. #104)
function ponTam(el, w, h) {
  const sim = el.matches('.simwin');
  el.classList.add('redim');
  if (el.parentElement === dockEl) { dockUser = Math.round(w); localStorage.setItem(DOCKK, dockUser); dockAncho(); Object.assign(el.style, {height: `${Math.round(h)}px`, maxHeight: 'none', minHeight: '0'}); return; }
  Object.assign(el.style, {width: `${Math.round(w)}px`, height: `${Math.round(h)}px`, maxWidth: sim ? 'none' : 'calc(100vw - 12px)', maxHeight: sim ? 'none' : 'calc(100dvh - 12px)', minWidth: '0', minHeight: '0'});
}
function quitaTam(el) {
  el.classList.remove('redim');
  for (const k of ['width', 'height', 'maxWidth', 'maxHeight', 'minWidth', 'minHeight']) el.style[k] = '';
  if (el.parentElement === dockEl) { dockUser = 0; localStorage.removeItem(DOCKK); dockAncho(); }
  const k = claveTam(el); if (k) localStorage.removeItem(k);
  recoloca();
}
let tapEsq = 0;
// por dónde se puede mover una ventana: el mapa o, si va fija sobre la pantalla completa (los mandos del simulador), toda la pantalla
const limitesV = el => getComputedStyle(el).position === 'fixed' ? {left: 0, top: 0, right: innerWidth, bottom: innerHeight} : map.getContainer().getBoundingClientRect();
function redimensiona(el, e, esq) {
  const now = Date.now();
  if (now - tapEsq < 350) { tapEsq = 0; return quitaTam(el); }   // doble toque en la esquina: tamaño original
  tapEsq = now;
  const r0 = el.getBoundingClientRect(), m = limitesV(el), sx = e.clientX, sy = e.clientY;
  let [tx, ty] = (el.dataset.mov || '0,0').split(',').map(Number), empezado = false;
  const mv = ev => {
    if (ev.pointerId !== e.pointerId) return;
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (!empezado && Math.hypot(dx, dy) < 4) return;
    if (!empezado) { empezado = true; el.classList.add('moviendo'); try { el.setPointerCapture?.(e.pointerId); } catch { /* ya soltado */ } }
    ev.preventDefault();
    // sin salirse del mapa
    const w = Math.max(RMIN.w, Math.min(esq[1] === 'e' ? m.right - r0.left : r0.right - m.left, r0.width + (esq[1] === 'e' ? dx : -dx)));
    const h = Math.max(RMIN.h, Math.min(esq[0] === 's' ? m.bottom - r0.top : r0.bottom - m.top, r0.height + (esq[0] === 's' ? dy : -dy)));
    ponTam(el, w, h);
    // la esquina de enfrente, quieta (sea cual sea el anclaje de la ventana en la página)
    const r = el.getBoundingClientRect();
    tx += (esq[1] === 'w' ? r0.right - w : r0.left) - r.left;
    ty += (esq[0] === 'n' ? r0.bottom - h : r0.top) - r.top;
    el.style.translate = `${tx}px ${ty}px`; el.dataset.mov = `${tx},${ty}`;
  };
  const fin = () => {
    removeEventListener('pointermove', mv, true); removeEventListener('pointerup', fin, true); removeEventListener('pointercancel', fin, true);
    el.classList.remove('moviendo');
    if (!empezado) return;
    el.classList.add('movido'); el.addEventListener('click', ev => ev.stopPropagation(), {capture: true, once: true});
    const k = claveTam(el), r = el.getBoundingClientRect(); if (k) localStorage.setItem(k, JSON.stringify({w: Math.round(r.width), h: Math.round(r.height)}));
    recoloca();
  };
  addEventListener('pointermove', mv, true); addEventListener('pointerup', fin, true); addEventListener('pointercancel', fin, true);
}
// el cursor del ratón cambia en las esquinas
const cursorEsq = {nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize'};
function movible(el, asa) {
  if (el._movible) return; el._movible = true;
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons) return;
    const q = sinRedim(el) ? null : e.target.closest('button,a,input,select,textarea') ? esquina(el, e, 6) : esquina(el, e), c = q ? cursorEsq[q] : '';
    if (el.style.cursor !== c) el.style.cursor = c; });
  el.addEventListener('pointerleave', () => { el.style.cursor = ''; });
  // en una esquina: cambiar el tamaño. En la fase de captura, antes que el contenido (mapas, perfil, vista 3D), que si no
  // se desplazarían a la vez
  el.addEventListener('pointerdown', e => {
    // (sobre un botón de la esquina, como el ✕, solo en su borde exterior: 6 px)
    const esq = e.button > 0 || sinRedim(el) ? null : e.target.closest('button,a,input,select,textarea,[contenteditable]') ? esquina(el, e, 6) : esquina(el, e);
    if (esq) { e.stopPropagation(); e.preventDefault(); redimensiona(el, e, esq); }
  }, true);
  { const k = claveTam(el); try { const t = k && JSON.parse(localStorage.getItem(k) || 'null'); if (t?.w && t?.h) ponTam(el, t.w, t.h); } catch { /* tamaño guardado roto */ } }
  el.classList.add('movible'); if (asa) el.dataset.asa = asa;
  if (asa) { bordes(el); conBordes.add(el); }
  if (!el.classList.contains('ventmenu')) registraV(el);   // el menú de las ventanas se mueve, pero no se lista a sí mismo
  { const c = asa ? el.querySelector(asa) : el; if (c) c.title = c.title || 'Arrástrala para mover la ventana; doble toque para devolverla a su sitio'; }
  // ni el clic ni la rueda ni el arrastre pasan al mapa de debajo (en el PC, el mapa se arrastra con «mousedown»)
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  let tap = 0;
  el.addEventListener('pointerdown', e => {
    if (el.parentElement?.closest('.movible') || el.closest('.v2caj')) return;   // dentro de otra ventana: se mueve la de fuera (en una lengüeta del Mapa, no se mueve)
    const borde = !!e.target.closest?.('.vborde');
    if (e.button > 0 || e.target.closest('button,a,input,select,textarea,[contenteditable]') || (!borde && e.target.closest('summary,label,.nodrag'))) return;
    // con el ratón, todas las ventanas se arrastran desde cualquier sitio que no sea un control; con el dedo, las que
    // tienen cabecera solo desde ella (para poder desplazar su contenido)
    // (o desde cualquiera de sus bordes: si la cabecera se ha quedado fuera de la pantalla, se puede seguir moviendo)
    if (asa && e.pointerType !== 'mouse' && !e.target.closest(asa) && !borde) return;
    e.stopPropagation();
    const now = Date.now();
    if (now - tap < 350) { el.style.translate = ''; el.dataset.mov = ''; el.classList.remove('movido'); tap = 0; return; }   // doble toque: a su sitio
    tap = now;
    const sx = e.clientX, sy = e.clientY, [dx0, dy0] = (el.dataset.mov || '0,0').split(',').map(Number);
    const r0 = el.getBoundingClientRect(), m = limitesV(el);
    let mov = false;
    // la captura del puntero (que el movimiento le llegue aunque el dedo o el ratón se salgan), solo al empezar a
    // arrastrar: si se captura al pulsar, el clic va a la ventana y no a lo que tocaste (el perfil, un instrumento…)
    const mv = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!mov && Math.hypot(dx, dy) < 8) return;
      if (!mov) { mov = true; el.classList.add('moviendo'); try { el.setPointerCapture?.(e.pointerId); } catch { /* el puntero ya se soltó */ } }
      ev.preventDefault();
      // sin salirse del mapa
      const nx = Math.max(m.left - (r0.left - dx0), Math.min(m.right - (r0.right - dx0), dx0 + dx));
      const ny = Math.max(m.top - (r0.top - dy0), Math.min(m.bottom - (r0.bottom - dy0), dy0 + dy));
      el.style.translate = `${nx}px ${ny}px`; el.dataset.mov = `${nx},${ny}`;
    };
    const fin = () => {
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', fin, true); removeEventListener('pointercancel', fin, true);
      el.classList.remove('moviendo');
      if (mov) { el.classList.add('movido'); el.addEventListener('click', ev => ev.stopPropagation(), {capture: true, once: true}); }
    };
    // el movimiento, en toda la página: un arrastre rápido sale de la ventana antes de empezar a moverla
    addEventListener('pointermove', mv, true); addEventListener('pointerup', fin, true); addEventListener('pointercancel', fin, true);
  });
}
// orden en la columna: 1 avisos de tráfico, 2 GPS, 3 estado del tráfico
function dock(el, orden) {
  el.style.order = orden;
  if (el.parentNode !== dockEl) dockEl.append(el);
  movible(el);
}
// ---------- ventanas: abiertas, minimizadas u ocultas ----------
// Cada ventana tiene ✕ para ocultarla, y «Menú → Ventanas» las lista todas para abrirlas,
// minimizarlas u ocultarlas, una a una o todas a la vez, y para devolverlas a su sitio. Ocultar no apaga nada (el GPS,
// el simulador o la ruta siguen): solo la quita de la vista. Relojes y vista 3D sí se cierran (se abren con su botón).
// Una ventana oculta vuelve sola cuando su propio botón la vuelve a abrir.
// La lista es siempre la misma (CATV, más abajo): las que ahora no se pueden abrir salen en gris, con el motivo.
const NOMBRES = {filtwin: 'Filtros', simwin: 'Simulador', gpsbar: 'Barra del GPS', rutaest: 'Estado de la ruta', simbar: 'Simulador', miniperfil: 'Perfil vertical', relpanel: 'Relojes', svpanel: 'Vista 3D', mandowin: 'Mandos del simulador', apwin: 'Panel del Auto-Pilot', motdlg: 'Instrumentos de motor', radiowin: 'Radio: conversación', rodwin: 'Rodaje', listawin: 'Listas de chequeo', trfbar: 'Estado del tráfico', trfalert: 'Aviso de tráfico', radaviso: 'Aviso de radio', fvcard: 'Ficha rápida de un campo'};
const ventanas = new Set();
const nombreV = el => { for (const c of el.classList) if (NOMBRES[c]) return NOMBRES[c];
  return (el.querySelector('.thead .ttl, .thead .stit, .thead b')?.textContent || 'Ventana').replace(/^[^\p{L}]+/u, '').trim(); };
const estaV = el => el.isConnected && !el.parentElement?.closest('.movible') && (!el.hidden || el.classList.contains('oculto'));
const minV = el => el.classList.contains('min') || el.classList.contains('plegado');
const botonMin = el => el.querySelector('.thead .tmin, [data-ra="min"]');
function ocultaV(el, v = true) {
  if (v && el.id === 'filters') return el.hidden = true, $('filtersBtn').setAttribute('aria-expanded', 'false'), botonV();   // los filtros se cierran
  if (v && el.classList.contains('svpanel') && window.CV.vista?.on) return window.CV.vista.alterna();
  if (v && el.classList.contains('relpanel') && window.CV.relojes?.on) return window.CV.relojes.alterna();
  if (v && el.classList.contains('rpanel') && window.CV.routeMode) { document.querySelector('.rbtn')?.click(); botonV(); return pintaMenuV(); }   // cerrar la ventana de la ruta es dejar de editarla
  el.classList.toggle('oculto', v); botonV(); pintaMenuV();
}
// Ninguna ventana puede quedar fuera de la vista (y su ✕ con ella): si no cabe, se acorta y se desplaza por dentro; si se sale, se arrima
function encajaV() {
  const M = map.getContainer().getBoundingClientRect(), P = (document.querySelector('.v2caj:not([hidden])') || $('panel')).getBoundingClientRect(), B = document.body;
  const fondo = !B.classList.contains('ancho') && B.dataset.modo === 'mapa' && P.top - M.top > 260 ? P.top : M.bottom, mapa = {l: M.left + 8, t: M.top + 8, r: M.right - 8, b: fondo - 8};
  for (const el of [...ventanas, vMenu]) {
    if (el?.isConnected && el.classList.contains('encaja') && el.parentElement?.closest('.movible')) { el.classList.remove('encaja'); if (!el.classList.contains('movido')) { el.style.translate = ''; el.dataset.mov = ''; } continue; }   // metida en otra ventana: sin desplazar
    if (el?.matches('.simwin')) { el.classList.remove('encaja'); continue; }
    if (!el?.isConnected || el.hidden || el.classList.contains('oculto') || el.classList.contains('moviendo') || el.classList.contains('full') || el.parentElement?.closest('.movible') || !el.offsetWidth) continue;
    const fija = getComputedStyle(el).position === 'fixed'; if (fija && !el.matches('.redim,.movido')) continue;      // (la fija que no se ha tocado la coloca su estilo; la estirada o movida, dentro de la pantalla)
    const m = fija ? {l: 6, t: 6, r: innerWidth - 6, b: innerHeight - 6} : mapa;
    if (!fija && !el.classList.contains('redim')) { const h = Math.floor(m.b - m.t); if (el._mh !== h) { el._mh = h; el.style.setProperty('--mh', h + 'px'); } el.classList.add('encaja'); }
    const suya = el.classList.contains('movido'), [x0, y0] = (el.dataset.mov || '0,0').split(',').map(Number), r = el.getBoundingClientRect();
    const bx = suya ? 0 : -x0, by = suya ? 0 : -y0;           // la que no has movido tú vuelve a su sitio en cuanto cabe
    let dx = bx, dy = by;
    if (r.right + dx > m.r) dx = m.r - r.right; if (r.left + dx < m.l) dx = m.l - r.left;
    if (r.bottom + dy > m.b) dy = m.b - r.bottom; if (r.top + dy < m.t) dy = m.t - r.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { const x = Math.round(x0 + dx), y = Math.round(y0 + dy); el.dataset.mov = x || y ? `${x},${y}` : ''; el.style.translate = x || y ? `${x}px ${y}px` : ''; }
  }
}
// Esc cierra la última ventana abierta, igual que su ✕ (los avisos y el perfil pequeño se quedan)
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (vMenu && !vMenu.hidden) { vMenu.hidden = true; return; }
  const l = [...ventanas].filter(v => estaV(v) && !v.classList.contains('oculto') && v.offsetWidth && v.querySelector('.tcerrar') && !v.matches('.gpsbar,.simwin,.rutaest,.miniperfil'));
  if (l.length) l.at(-1).querySelector('.tcerrar').click(); else if (!$('detail').hidden && !document.body.classList.contains('vuelo')) closeDetail();
});
function minimizaV(el, v) { el.classList.remove('oculto'); if (minV(el) !== v) botonMin(el)?.click(); botonV(); pintaMenuV(); }
function registraV(el) {
  if (ventanas.has(el)) return; ventanas.add(el);
  // si la app la vuelve a enseñar (su botón), deja de estar oculta
  new MutationObserver(() => { if (!el.hidden && el._estabaHidden) el.classList.remove('oculto'); el._estabaHidden = el.hidden; botonV(); })
    .observe(el, {attributes: true, attributeFilter: ['hidden']});
  el._estabaHidden = el.hidden;
}
// al minimizar, abrir u ocultar una ventana, las de abajo se recolocan (escuchan el «resize» del mapa)
const recoloca = () => setTimeout(() => { map.fire('resize'); encajaV(); }, 30);
document.addEventListener('click', e => { if (e.target.closest('.tmin, .tcerrar, .ventmenu button')) recoloca(); }, true);
// ✕ de cada ventana: en la fase de captura, para que funcione aunque la ventana frene sus clics (el perfil vertical lo
// hace) y con el menú «🗔 Ventanas» abierto o no. Una ventana que no se mueve (el ángel en el móvil) también se oculta
document.addEventListener('click', e => {
  const b = e.target.closest('.tcerrar'); if (!b || b.closest('.ventmenu')) return;
  let el = b.closest('.movible') || b.closest('.tpanel');
  while (el?.parentElement?.closest('.tpanel, .movible')) el = el.parentElement.closest('.tpanel, .movible');
  if (!el) return;
  e.stopPropagation(); e.preventDefault();
  registraV(el); ocultaV(el); recoloca();
}, true);
let vBtn = null, vMenu = null;
const VBtn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  vBtn = L.DomUtil.create('button', 'mapbtn ventbtn'); vBtn.type = 'button'; vBtn.textContent = '🗔 Ventanas';
  vBtn.title = 'Todas las ventanas: ábrelas, minimízalas u ocúltalas';
  L.DomEvent.disableClickPropagation(vBtn);
  vBtn.onclick = () => { if (vMenu && !vMenu.hidden) { vMenu.hidden = true; return; } menuV(); };
  return vBtn;
}});
new VBtn().addTo(map);
movible($('filters'), '.thead');   // la ventana de los filtros (ver arriba)
function botonV() {
  if (!vBtn) return;
  const L0 = [...ventanas].filter(estaV), n = L0.filter(v => v.classList.contains('oculto')).length;
  vBtn.textContent = `🗔 Ventanas${n ? ` (${n} oculta${n > 1 ? 's' : ''})` : ''}`;
  pintaMenuV();
}
// ---------- la lista completa de ventanas ----------
// s: cómo se encuentra; abre: cómo se abre si no está; no: por qué no se puede abrir ahora (null si se puede)
const qs = s => document.querySelector(s), pulsa = s => () => qs(s)?.click();
const conRuta = () => (window.CV.ruta?.pts?.length || 0) >= 2, simOn = () => !!window.CV.simEstado?.(), enVueloV = () => document.body.classList.contains('vuelo');
const CATV = [
  {n: 'Filtros', s: '.filtwin', abre: pulsa('#filtersBtn')},
  {n: 'Ruta', s: '.rpanel', abre: pulsa('.rbtn')},
  {n: 'Estado de la ruta', s: '.rutaest', no: () => 'sale sola en el mapa'},
  {n: 'Perfil vertical', s: '.miniperfil', abre: pulsa('.minitgl'), no: () => conRuta() ? null : 'necesita una ruta de dos puntos o más'},
  {n: 'Buitres', s: '.buipanel', abre: () => window.CV.capas?.toggle('pres')},
  {n: 'Meteo', s: '.mmpanel', abre: pulsa('.mmbtn')},
  {n: 'Estado del tráfico', s: '.trfbar', abre: pulsa('.trfbtn')},
  {n: 'Ángel de la guarda', s: '.angelpanel', abre: () => window.CV.angel?.abre()},
  {n: 'Radio: conversación', s: '.radiowin', abre: () => window.CV.radio?.ventana()},
  {n: 'Listas de chequeo', s: '.listawin', abre: () => window.CV.listas?.abre()},
  {n: 'Barra del GPS', s: '.gpsbar', no: () => 'solo en modo vuelo'},
  {n: 'Simulador / visión sintética', s: '.simwin', abre: () => window.CV.simwin?.abre(null, true), no: () => !enVueloV() ? 'solo en modo vuelo' : null},
  {n: 'Mandos del simulador', s: '.mandowin', abre: pulsa('.simwin [data-w="mando"]'), no: () => simOn() ? null : 'solo con el simulador en marcha'},
  {n: 'Panel del Auto-Pilot', s: '.apwin', abre: () => window.CV.panelAP?.muestra(), no: () => simOn() ? null : 'solo con el simulador en marcha'},
  {n: 'Instrumentos de motor', s: '.motdlg', abre: () => window.CV.motorwin?.muestra(), no: () => window.CV.motorwin?.porque() || null},
  {n: 'Vista 3D', s: '.svpanel', no: () => 'va dentro del simulador o de la visión sintética'},
  {n: 'Relojes', s: '.relpanel', no: () => 'van dentro del simulador o de la visión sintética'},
  {n: 'Ficha rápida de un campo', s: '.fvcard', no: () => 'sale al tocar un campo en modo vuelo'}];
// las filas del menú: las del catálogo, siempre en el mismo orden, y cualquier otra ventana que haya en pantalla
function filasV() {
  const vistas = new Set();
  const l = CATV.map(c => {
    const el = [...ventanas].find(v => v.matches(c.s) && v.isConnected) || null;
    if (el && estaV(el)) { vistas.add(el); return {n: c.n, el, no: null}; }
    const p = el && !el.hidden && el.parentElement?.closest('.movible');
    if (p) { vistas.add(el); return {n: c.n, no: `ahora va dentro de la ventana «${nombreV(p)}»`}; }
    return {n: c.n, abre: c.abre, no: c.no?.() || null};
  });
  for (const v of ventanas) if (!vistas.has(v) && estaV(v)) l.push({n: nombreV(v), el: v, no: null});
  return l;
}
function menuV() {
  if (!vMenu) {
    vMenu = Object.assign(document.createElement('div'), {className: 'ventmenu'});
    L.DomEvent.disableClickPropagation(vMenu); L.DomEvent.disableScrollPropagation(vMenu);
    map.getContainer().append(vMenu);
    movible(vMenu, '.vmhead');   // se arrastra por su cabecera (o por los bordes, con el dedo)
    vMenu.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const L0 = [...ventanas].filter(estaV), f = b.dataset.n != null ? filasV().find(x => x.n === b.dataset.n) : null, el = f?.el;
      const k = b.dataset.k;
      if (k === 'cerrar') { vMenu.hidden = true; return; }
      if (k === 'actualiza') return checkApk(true);
      if (k === 'juntos') { vMenu.hidden = true; return window.CV.juntos?.abre(); }
      if (k === 'todas-ver') L0.forEach(v => minimizaV(v, false));
      else if (k === 'todas-min') L0.forEach(v => minimizaV(v, true));
      else if (k === 'todas-oc') L0.forEach(v => ocultaV(v));
      else if (k === 'sitio') window.Carteles.deSerie(), L0.forEach(v => { v.style.translate = ''; v.dataset.mov = ''; v.classList.remove('movido'); if (v.classList.contains('redim')) quitaTam(v); });
      else if (f && !el && !f.no && k === 'ver') { f.abre?.(); setTimeout(pintaMenuV, 300); }   // no estaba: se abre con su botón
      else if (el && k === 'ver') minimizaV(el, false);
      else if (el && k === 'min') minimizaV(el, true);
      else if (el && k === 'oc') ocultaV(el);
      pintaMenuV();
    });
  }
  vMenu.hidden = false; vMenu._h = ''; pintaMenuV();
  clearInterval(vTic); vTic = setInterval(() => { if (vMenu.hidden) clearInterval(vTic); else pintaMenuV(); }, 1000); encajaV();   // al día mientras está abierto
}
let vTic = null;
function pintaMenuV() {
  if (!vMenu || vMenu.hidden) return;
  const r = vBtn.getBoundingClientRect(), m = map.getContainer().getBoundingClientRect();
  vMenu.style.left = `${r.width ? r.right - m.left + 8 : 8}px`; vMenu.style.top = `${Math.max(8, r.top - m.top)}px`;
  { const t = Math.min(Math.max(8, r.top - m.top), Math.max(8, m.height - 420)); vMenu.style.top = `${t}px`; vMenu.style.maxHeight = `${m.height - t - 8}px`; }   // que quepa en el mapa (lo demás, desplazándola)
  const est = v => !v ? 'oc' : v.classList.contains('oculto') ? 'oc' : minV(v) ? 'min' : 'ver';
  const h = `<div class="vmhead"><b>🗔 Ventanas</b><button type="button" data-k="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="vmver"><span>Pista Libre <b>v${window.CV.verTxt}</b></span>${window.Capacitor?.isNativePlatform?.() ? '<button type="button" class="updbusca" data-k="actualiza">🔄 Actualizar la app</button>' : '<small>En la web se actualiza sola al recargar</small>'}</div>
    ${filasV().map(({n, el: v, no}) => `<div class="vmrow${no ? ' vmno' : ''}"><span>${esc(n)}${no ? `<small>${esc(no)}</small>` : ''}</span><span class="vmseg" role="group" aria-label="${esc(n)}">
      ${[['ver', 'Abierta'], ['min', 'Mínima'], ['oc', 'Oculta']].map(([k, t]) => `<button type="button" data-k="${k}" data-n="${esc(n)}" aria-pressed="${!no && est(v) === k}"${no || (k === 'min' && (!v || !botonMin(v))) ? ' disabled' : ''}>${t}</button>`).join('')}</span></div>`).join('')}
    <div class="vmall"><button type="button" data-k="todas-ver" title="Vuelve a enseñar las que estén ocultas o minimizadas">Mostrar ocultas</button><button type="button" data-k="todas-min">Minimizar todas</button><button type="button" data-k="todas-oc">Ocultar todas</button><button type="button" data-k="sitio" title="Las ventanas y los carteles que has movido vuelven a donde salen de serie">A su sitio</button></div>
    <div class="vmall"><button type="button" data-k="juntos">🤝 Volar juntos: ver a otros usuarios</button></div>`;
  if (vMenu._h !== h) { const sc = vMenu.scrollTop; vMenu._h = h; vMenu.innerHTML = h; vMenu.scrollTop = sc; }   // (si nada ha cambiado, no se rehace bajo el dedo)
  bordes(vMenu);
  // que no se salga por la derecha (en el teléfono en vertical)
  const x0 = r.right - m.left + 8, w = vMenu.offsetWidth;
  if (x0 + w > m.width - 6) vMenu.style.left = `${Math.max(6, m.width - w - 6)}px`;
}
Object.assign(window.CV, {dock, movible, dockEl, dockAncho, registraV});
// plugin nativo de la APK por su nombre (o null en el navegador). Según la versión del puente, está en registerPlugin o
// en Capacitor.Plugins: se prueban los dos, sin que un fallo rompa nada
window.CV.nativo = n => { const C = window.Capacitor; if (!C?.isNativePlatform?.()) return null;
  try { return C.registerPlugin?.(n) || C.Plugins?.[n] || null; } catch { return C.Plugins?.[n] || null; } };
// Las ventanas que salen al tocar el mapa (espacios aéreos, buitres, tráfico…) no pueden quedar debajo de los botones:
// Leaflet no deja ponerlas por encima, así que se encogen para caber en el hueco libre y el mapa se desplaza
// hasta que quedan fuera de los botones de la izquierda, la columna de carteles y los paneles de abajo.
function huecoPopup() {
  const m = map.getContainer().getBoundingClientRect();
  let izq = 0, arr = 0, abj = 0;
  for (const c of map.getContainer().querySelectorAll('.leaflet-top.leaflet-left .leaflet-control')) izq = Math.max(izq, c.getBoundingClientRect().right - m.left);
  for (const c of map.getContainer().querySelectorAll('.leaflet-top.leaflet-right .leaflet-control')) { const r = c.getBoundingClientRect(); if (r.height) arr = Math.max(arr, r.bottom - m.top); }
  for (const c of map.getContainer().querySelectorAll('.leaflet-bottom .leaflet-control, .miniperfil:not([hidden])')) { const r = c.getBoundingClientRect(); if (r.height && r.width > 60) abj = Math.max(abj, m.bottom - r.top); }
  // si los carteles de arriba o los paneles de abajo dejan muy poco sitio, se cede (mejor que no quepa la ventana)
  if (m.height - arr - abj < 220) { arr = Math.min(arr, 60); abj = Math.min(abj, 40); }
  return {izq: izq + 8, arr: arr + 8, abj: abj + 8, ancho: m.width - izq - 24};
}
map.on('popupopen', e => {
  const h = huecoPopup(), o = e.popup.options;
  o.maxWidth = Math.max(180, Math.min(o.maxWidth || 300, h.ancho - 30));
  o.autoPanPaddingTopLeft = L.point(h.izq, h.arr); o.autoPanPaddingBottomRight = L.point(10, h.abj);
  o.autoPan = true;
  e.popup.update();
});

// ---------- gestor único de toques en el mapa ----------
// Regla fija: 1) si tocas cerca de un campo (o de un punto VFR al crear una ruta), se abre ese campo / se añade a la ruta;
// 2) si no, en modo ruta se avisa; 3) fuera del modo ruta, sale «En este punto» con lo que hay ahí (meteo.js).
const tocables = [];   // otros módulos añaden aquí funciones que devuelven [{ll, d?, act}] candidatos
function radioToque(e) {
  const pt = e.originalEvent?.pointerType;
  return pt === 'mouse' ? 18 : pt === 'touch' || pt === 'pen' || matchMedia('(pointer: coarse)').matches ? 26 : 18;
}
function inPoly(lat, lon, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ya, xa] = r[i], [yb, xb] = r[j];
    if ((ya > lat) !== (yb > lat) && lon < (xb - xa) * (lat - ya) / (yb - ya) + xa) ins = !ins;
  }
  return ins;
}
// límites de una zona de actividad («SFC - 400 ft AGL», «SFC - FL150», «2000 ft AGL - FL145»…) en el formato de los espacios aéreos:
// [valor en ft, referencia] con referencia 0 = sobre el terreno, 1 = sobre el nivel del mar, 2 = nivel de vuelo
function limAct(t) {
  t = (t || '').trim().toUpperCase();
  if (!t || t.startsWith('SFC') || t.startsWith('GND')) return [0, 0];
  let m = t.match(/^FL\s*(\d+)/); if (m) return [+m[1] * 100, 2];
  m = t.match(/^([\d.]+)\s*(FT|M)\s*(AGL|AMSL|MSL)?/); if (!m) return null;
  return [Math.round(+m[1] * (m[2] === 'M' ? 3.28084 : 1)), m[3] === 'AGL' || !m[3] ? 0 : 1];
}
function dentroAct(z, lat, lng) {
  return z.poly ? (Array.isArray(z.poly[0][0]) ? z.poly.some(r => inPoly(lat, lng, r)) : inPoly(lat, lng, z.poly)) : map.distance([lat, lng], [z.lat, z.lon]) <= z.r;
}
// zonas de actividad visibles en un punto, como espacios aéreos (para el perfil vertical y los avisos de la ruta)
function actsHits(lat, lng) {
  const out = [];
  for (const z of actZonas) {
    if (!st.acts.includes(z.t) || !z.alt) continue;
    if (z._lim === undefined) { const [a, b] = z.alt.split(/\s+-\s+/); const l = limAct(a), u = limAct((b || '').split(';')[0]); z._lim = l && u ? [l, u] : null; }
    if (!z._lim || Math.abs(z.lat - lat) > 0.6 || Math.abs(z.lon - lng) > 0.8 || !dentroAct(z, lat, lng)) continue;
    const [lo, hi] = z.alt.split(/\s+-\s+/);
    out.push(z._it || (z._it = {n: z.n, g: 'act', c: '', f: [], l: z._lim[0], u: z._lim[1], lo: lo || 'SFC', hi: (hi || '').split(';')[0].trim(), lof: z._lim[0][0]}));
  }
  return out;
}
function actsAt(ll) {
  const h = actZonas.filter(z => st.acts.includes(z.t) && (z.poly
    ? (Array.isArray(z.poly[0][0]) ? z.poly.some(r => inPoly(ll.lat, ll.lng, r)) : inPoly(ll.lat, ll.lng, z.poly))
    : map.distance(ll, [z.lat, z.lon]) <= z.r));
  return h.length ? `<div class="espat">${h.map(z => `<p>${z.html}</p>`).join('')}</div>` : null;
}
// ---------- toques en el mapa: solo la PULSACIÓN LARGA selecciona ----------
// Un toque rápido (muchas veces sin querer) no selecciona nada: como mucho cierra la ventana abierta y, si tocaste
// cerca de algo, recuerda que hay que mantener pulsado. Mantener el dedo (o el botón del ratón) medio segundo sin
// moverlo —o el botón derecho del ratón— es lo que selecciona: un campo, un punto de la ruta, un punto VFR, un avión
// del tráfico, o «lo que hay aquí» en un sitio vacío. Al cumplirse, el teléfono da un leve temblor.
const LARGA_MS = 500, LARGA_TOL = 12;
let largaT = 0, toqueT = 0, pulso = null, largaId = null;      // (largaId: el puntero que hizo la pulsación larga, hasta que lo suelta)
const mapEl = map.getContainer();
mapEl.style.webkitTouchCallout = 'none';
// (la planta de la cabina es otro mapa puesto encima: lo suyo no es de este)
function fueraDelMapa(t) { return !t?.closest || t.closest('.leaflet-map-pane') !== map.getPane('mapPane') || !!t.closest('.leaflet-popup-pane, .leaflet-control'); }
function cancelaPulso() { if (!pulso) return; clearTimeout(pulso.tm); pulso.ring?.remove(); pulso = null; }
function disparaLarga(cx, cy, pointerType, pointerId) {
  const r = mapEl.getBoundingClientRect(), cp = L.point(cx - r.left, cy - r.top);
  largaT = Date.now(); largaId = pointerId ?? null;
  tiembla();
  map.fire('pulsalarga', {latlng: map.containerPointToLatLng(cp), containerPoint: cp, originalEvent: {pointerType, pointerId}});
}
mapEl.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse') toqueT = Date.now();
  if (pulso) { cancelaPulso(); return; }                     // segundo dedo (pellizco): nada
  if ((e.pointerType === 'mouse' && e.button !== 0) || fueraDelMapa(e.target) || e.target.closest?.('.gpsplane.sim') || !$('pickBar').hidden) return;
  const ms = window.CV.rutaCerca?.(e.clientX, e.clientY) ? 300 : LARGA_MS;       // (un punto de la ruta que se edita se coge antes: es para arrastrarlo)
  const ring = document.createElement('div');                // aro que se llena mientras mantienes pulsado
  ring.className = 'pulsando'; const r = mapEl.getBoundingClientRect();
  ring.style.left = `${e.clientX - r.left}px`; ring.style.top = `${e.clientY - r.top}px`;
  ring.style.animationDuration = `${ms}ms`;
  mapEl.append(ring);
  pulso = {id: e.pointerId, x: e.clientX, y: e.clientY, pt: e.pointerType, ring,
    tm: setTimeout(() => { const p = pulso; cancelaPulso(); if (p) disparaLarga(p.x, p.y, p.pt, p.id); }, ms)};
}, {capture: true, passive: true});
// última posición del puntero sobre el mapa (para soltar un punto arrastrado justo donde está el ratón o el dedo)
mapEl.addEventListener('pointermove', e => { window.CV.puntero = {x: e.clientX, y: e.clientY, t: Date.now()}; }, {capture: true, passive: true});
mapEl.addEventListener('pointerdown', e => { window.CV.pulsado = window.CV.puntero = {x: e.clientX, y: e.clientY, t: Date.now()}; }, {capture: true, passive: true});
mapEl.addEventListener('pointermove', e => { if (pulso && e.pointerId === pulso.id && Math.hypot(e.clientX - pulso.x, e.clientY - pulso.y) > LARGA_TOL) cancelaPulso(); }, {capture: true, passive: true});
for (const ev of ['pointerup', 'pointercancel']) mapEl.addEventListener(ev, e => { if (pulso && e.pointerId === pulso.id) cancelaPulso(); }, {capture: true, passive: true});
map.on('movestart zoomstart', cancelaPulso);
// sin menú del navegador al mantener pulsado; el botón derecho del ratón hace lo mismo que la pulsación larga
mapEl.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (Date.now() - largaT < 1500 || Date.now() - toqueT < 1500 || fueraDelMapa(e.target)) return;
  cancelaPulso(); disparaLarga(e.clientX, e.clientY, 'mouse');
});
// después de una pulsación larga el navegador aún manda un «clic»: no cuenta
// (con el ratón se suele mantener más de medio segundo: el clic llega tarde y cerraba la tarjeta del punto que acababa de abrirse; por eso cuenta el puntero, no solo el tiempo)
mapEl.addEventListener('click', e => { if (Date.now() - largaT < 700 || (largaId != null && Date.now() - largaT < 15000)) { largaId = null; e.stopPropagation(); e.preventDefault(); } }, true);
mapEl.addEventListener('pointerdown', () => { largaId = null; }, {capture: true, passive: true});

// lo más cercano al dedo que se puede seleccionar: campo visible o algo de los proveedores (puntos de la ruta, VFR, tráfico…)
function loMasCerca(e) {
  const R = radioToque(e), p0 = e.containerPoint;
  let best = null, bd = R + 1;
  for (const a of shown) {
    const m = markers[a.id]; if (!m || !map.hasLayer(m) || lejanos.has(a.id)) continue;
    const c = map.latLngToContainerPoint([a.lat, a.lon]), d = m.lejos(p0.x - c.x, p0.y - c.y);
    if (d < bd) { bd = d; best = () => window.CV.edMapa() ? window.CV.addWaypoint(a) : vuelo() ? fichaVuelo(a) : show(a.id, false); }
  }
  for (const f of tocables) for (const c of f() || []) {
    const d = map.latLngToContainerPoint(c.ll).distanceTo(p0) + (c.extra || 0);
    if (d < bd) { bd = d; best = c.act; best.coge = c.coge; }
  }
  return best;
}
map.on('pulsalarga', e => {
  e.cvPopupAbierto = false;
  const best = loMasCerca(e);
  if (best) { e.cvTomado = true; return best.coge && e.originalEvent.pointerId != null ? best.coge(e.originalEvent.pointerId) : best(); }      // (lo que se puede arrastrar: si sigues moviendo el dedo, va con él)
  // editando la ruta y sin nada cerca: punto de giro libre (punto de usuario) donde has pulsado
  if (window.CV.edMapa()) { e.cvTomado = true; window.CV.addPuntoLibre?.(e.latlng); }
});
// toque rápido: no selecciona; si había una ventana abierta, solo la cierra (lo hace Leaflet); si no, un recordatorio
let popupAlTocar = false, avisoT = 0;
map.on('preclick', () => { popupAlTocar = !!(map._popup && map.hasLayer(map._popup)); });
map.on('click', e => {
  if (!$('pickBar').hidden || popupAlTocar || fueraDelMapa(e.originalEvent?.target)) return;
  const cerca = !!loMasCerca(e), ruta = window.CV.edMapa();
  if (!cerca && !ruta) return;
  if (Date.now() - avisoT < 6000) return;
  avisoT = Date.now();
  toast(window.CV.rutaAccion?.() || (ruta ? 'Mantén el dedo pulsado medio segundo para añadir un punto o seleccionar uno de la ruta.'
    : 'Mantén el dedo pulsado medio segundo para abrirlo (un toque rápido no selecciona nada).'));
});
// leve temblor del teléfono para confirmar que has seleccionado algo (en la APK, con su vibrador; en el navegador, si lo deja)
let tacto = null;
function tiembla(ms = 25) {
  try {
    if (window.Capacitor?.isNativePlatform?.()) { tacto = tacto || window.CV.nativo('Tacto'); tacto.tiembla({ms}).catch(() => navigator.vibrate?.(ms)); }
    else navigator.vibrate?.(ms);
  } catch (e) { /* sin vibración */ }
}
// la misma pulsación larga en los otros mapas (la planta y la vista 3D de la cabina): busca(x, y, radio) da el campo que haya ahí, o {abre} para hacer otra cosa; no(e), lo que no es del mapa
window.CV.mantener = (el, {busca, no}) => {
  let p = null, abre = 0; const quita = () => { if (!p) return; clearTimeout(p.tm); p.ring.remove(); p = null; }, radio = t => t === 'mouse' ? 18 : 26, ver = a => { abre = Date.now(); tiembla(); if (a.abre) a.abre(); else show(a.id, false); };
  el.addEventListener('pointerdown', e => {
    if (p) return quita(); if (e.pointerType !== 'mouse') toqueT = Date.now(); if (e.button > 0 || e.target.closest('button,a,input,select') || no?.(e)) return;
    const a = busca(e.clientX, e.clientY, radio(e.pointerType)); if (!a) return; const r = el.getBoundingClientRect(), ring = document.createElement('div'); ring.className = 'pulsando'; ring.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;animation-duration:${LARGA_MS}ms`; el.append(ring);
    p = {id: e.pointerId, x: e.clientX, y: e.clientY, a, ring, t: e.timeStamp, tm: setTimeout(() => { const {a} = p; quita(); ver(a); }, LARGA_MS)};
  }, {capture: true, passive: true});
  el.addEventListener('pointermove', e => { if (p?.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LARGA_TOL) quita(); }, {capture: true, passive: true});
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (p?.id !== e.pointerId) return; const a = p.a, larga = t === 'pointerup' && e.timeStamp - p.t >= LARGA_MS; quita(); if (larga) return ver(a);      // (con el teléfono cargado, el temporizador puede llegar después de levantar el dedo: manda lo que de verdad se ha tenido pulsado)
    if (!a.abre && t === 'pointerup' && Date.now() - avisoT > 6000) { avisoT = Date.now(); toast('Mantén el dedo pulsado medio segundo para ver ese campo.'); } }, {capture: true, passive: true});
  el.addEventListener('contextmenu', e => { e.preventDefault(); if (Date.now() - abre < 1500 || Date.now() - toqueT < 1500 || no?.(e)) return; const a = busca(e.clientX, e.clientY, 18); if (a) { quita(); ver(a); } });
};
Object.assign(window.CV, {tocables, actsAt, actsHits, tiembla, pulsaLarga: disparaLarga});

let fvCard = null, fvSel = null;   // ficha rápida de vuelo (más abajo)
// ---------- indicador de modo (esquina del mapa): tierra, edición de ruta o vuelo ----------
// va en la columna de la izquierda, justo debajo del zoom, para no taparse con nada
const modoEl = L.DomUtil.create('div', 'modoind leaflet-control');
(map.zoomControl?.getContainer() || map.getContainer().querySelector('.leaflet-top.leaflet-left > *'))?.after(modoEl);
modoEl.setAttribute('aria-live', 'polite');
let modoTxt = '';
function pintaModo() {
  const vuelo = document.body.classList.contains('vuelo'), ruta = !!window.CV.routeMode, act = window.CV.rutaActiva?.() != null;
  const [cls, txt] = vuelo ? ['vuelo', act ? '✈ Vuelo · ruta activa' : '✈ Modo vuelo']
    : ruta ? ['ruta', '✎ Editando ruta'] : ['tierra', '● Modo tierra'];
  if (!vuelo) fvCard?.remove();
  const rn = vuelo && act ? window.CV.guia.ruta?.nombre?.() || '' : '';   // en vuelo con la ruta activada, su nombre en pequeño
  if (txt + rn === modoTxt) return;
  modoTxt = txt + rn; modoEl.className = 'modoind leaflet-control ' + cls; modoEl.textContent = txt;
  if (rn) { const sm = document.createElement('small'); sm.className = 'modorut'; sm.textContent = rn; modoEl.append(sm); }
  modoEl.title = vuelo ? 'Sigues tu posición GPS. Tocar un campo enseña su ficha rápida. Pulsa «Fin del vuelo» para salir.' : ruta ? 'Los toques en el mapa añaden puntos a la ruta. Pulsa «Ruta» para salir.' : 'Consulta y planificación: tocar un campo abre su ficha.';
}
pintaModo(); setInterval(pintaModo, 400);

// ---------- en modo vuelo, tocar un campo abre una ficha rápida sobre el mapa (la ficha completa no se ve en vuelo) ----------
const vuelo = () => document.body.classList.contains('vuelo');
// editar la ruta sobre el mapa (tocar para añadir puntos, arrastrarlos, puntos VFR): solo planificando, nunca en modo
// vuelo. En vuelo la ventana de la ruta se puede abrir y cambiar desde dentro, pero el mapa no toca los puntos
window.CV.edMapa = () => !!window.CV.routeMode && !vuelo();
function fichaVuelo(a) {
  const g = window.CV.gpsPos, c = CATS[catOf(a)];
  let desde = '';
  if (g) {
    const nm = km(g, a) / 1.852, r = Math.PI / 180, y = Math.sin((a.lon - g.lon) * r) * Math.cos(a.lat * r),
      x = Math.cos(g.lat * r) * Math.sin(a.lat * r) - Math.sin(g.lat * r) * Math.cos(a.lat * r) * Math.cos((a.lon - g.lon) * r);
    const rb = String(Math.round((Math.atan2(y, x) / r + 360) % 360) % 360 || 360).padStart(3, '0');
    const min = g.gs > 20 ? Math.round(nm / g.gs * 60) : null;
    desde = `<p class="fvdesde">Desde ti: <b>${nm.toLocaleString('es-ES', {maximumFractionDigits: 1, useGrouping: 'always'})} NM</b> al <b>${rb}°</b>${min != null ? ` · ~${min} min` : ''}</p>`;
  }
  const rw = (a.rw || []).map(r => `${esc(r.id || '—')}${r.len ? ` ${r.len} m` : ''}${r.sfc ? ` ${esc(r.sfc.toLowerCase())}` : ''}`).join(' · ');
  const fq = (a.fq || []).map(f => `<li>${esc(f.d || f.t)} <b>${esc(fmtFq(f.f))}</b></li>`).join('');
  const tels = [...new Set(((a.tel || '') + '\n' + (a.gestor || '')).match(/\+?\(?\d[\d ().-]{7,}\d/g) || [])].slice(0, 2);
  const html = `<div class="fvuelo"><b>${esc(a.n)}</b>${a.icao ? ` · ${esc(a.icao)}` : ''}<br><small><span class="dot" style="background:${c.color}"></span>${a.c === 'ulm' ? 'Campo ULM' : esc(c.label)}${elevTxt(a) ? ` · ${elevTxt(a)}` : ''}</small>
    ${desde}${rw ? `<p>Pistas: ${rw}</p>` : ''}${fq ? `<ul class="fvfq">${fq}</ul>` : '<p>Sin frecuencia publicada.</p>'}
    ${tels.length ? `<p>${enlaces(esc(tels.join('  ')))}</p>` : ''}<button type="button" class="btn small fvmas" title="Ver todos los datos de este campo">Ficha completa</button></div>`;
  // cartel en la columna de la derecha (debajo de la barra del GPS): el mapa sigue al avión y una ventana sobre el campo se taparía
  fvCard?.remove();
  fvCard = document.createElement('div'); fvCard.className = 'fvcard';
  fvCard.innerHTML = `<button type="button" class="fvx" title="Cerrar">✕</button>${html}`;
  fvCard.querySelector('.fvx').onclick = () => fvCard.remove(); fvCard.querySelector('.fvmas').onclick = () => show(a.id, false);
  dock(fvCard, 4);
  fvSel?.remove(); fvSel = L.circleMarker([a.lat, a.lon], {radius: 13, color: '#c2410c', weight: 3, fill: false, interactive: false}).addTo(map);
  new MutationObserver((m, o) => { if (!fvCard?.isConnected) { fvSel?.remove(); o.disconnect(); } }).observe(dockEl, {childList: true});
}

// ---------- versión y novedades ----------
// el número de versión es el ?v= con el que se carga app.js; al cambiar, un aviso enlaza a las novedades
const VER = +(new URL(document.querySelector('script[src*="app.js"]')?.src || location.href).searchParams.get('v') || 0);
window.CV.version = VER;
// por dentro es un número seguido (151); a la vista, serie y número: 151 → 1.151. La serie 2 empieza en 2000: 2000 → 2.0, 2001 → 2.1
const verTxt = n => !n ? '' : n < 2000 ? `1.${n}` : `${Math.floor(n / 1000)}.${n % 1000}`;
window.CV.verTxt = verTxt(VER);
for (const e of document.querySelectorAll('a.ver')) e.textContent = VER ? `v${verTxt(VER)}` : '';
Object.assign(window.CV, {pantalla, enPantalla: fsOn, hayPantalla: fsHay, setList, actualiza: () => checkApk(true), muestraCampo: (id, vuela) => show(id, vuela)});
document.querySelector('footer summary')?.insertAdjacentHTML('beforeend', ` · <a href="novedades.html#v${VER}" onclick="event.stopPropagation()">v${verTxt(VER)} · Novedades</a>`);
if (window.Capacitor?.isNativePlatform?.()) {
  document.querySelector('footer details a[href="manual.html"]')?.insertAdjacentHTML('afterend', ' · <button type="button" class="updbusca">🔄 Buscar actualización</button>');
  document.querySelector('footer .updbusca')?.addEventListener('click', () => checkApk(true));
}
{
  const vista = +localStorage.getItem('pistalibre-ver') || 0;
  if (VER && vista && vista < VER) {
    const b = document.createElement('div'); b.className = 'novbar';
    b.innerHTML = `<span>App actualizada a la <b>versión ${verTxt(VER)}</b>.</span> <a href="novedades.html#v${VER}">Ver novedades</a>`;
    window.Carteles.pieza(b, {ms: 15000});
  }
  if (VER) localStorage.setItem('pistalibre-ver', VER);
}

// ---------- tamaño de los círculos de los campos según el zoom (alejado se amontonan: más pequeños) ----------
// el margen para tocarlos no cambia (gestor de toques): aunque el círculo sea pequeño, se toca igual de fácil
function escalaCampos() { const z = map.getZoom(); return z <= 6 ? 0.65 : z <= 7 ? 0.72 : z <= 8 ? 0.8 : z <= 10 ? 0.9 : 1; }
// ---------- de lejos, menos campos: en cada hueco de pantalla queda el más importante; de cerca salen todos ----------
// No es un filtro: la lista y la cuenta siguen con todos, y al acercarse vuelven. Siempre quedan los de la ruta y los favoritos.
// Se mide en píxeles del mundo a ese zoom, así que al mover el mapa no cambia cuál queda: solo al acercar o alejar.
const ORDEN_CAT = {aeropuerto: 0, aerodromo: 1, campo: 2, heli: 3};
function raleo() {
  const z = map.getZoom();
  raleados = z <= LEJOS ? criba(z, z <= 5 ? 22 : z <= 6 ? 16 : 12) : new Set();      // (estos se quitan también de la planta)
  lejanos = z <= LEJOS ? criba(z, z <= GENERAL ? 46 : 26) : new Set();                // (y estos solo se dejan de ver en este mapa)
}
function criba(z, d) {
  const fuera = new Set();
  const malla = new Map(), fijos = new Set([...(window.CV.ruta?.pts || []).map(p => p.id), ...favs]);
  const orden = [...shown].sort((u, v) => fijos.has(v.id) - fijos.has(u.id) || conComb(v) - conComb(u) || (ORDEN_CAT[catOf(u)] ?? 4) - (ORDEN_CAT[catOf(v)] ?? 4) || longest(v) - longest(u));
  for (const a of orden) {
    const p = map.project([a.lat, a.lon], z), cx = Math.floor(p.x / d), cy = Math.floor(p.y / d);
    let cerca = false;
    if (!fijos.has(a.id)) for (let i = -1; i <= 1 && !cerca; i++) for (let j = -1; j <= 1 && !cerca; j++) for (const q of malla.get((cx + i) + ',' + (cy + j)) || []) if (Math.hypot(q.x - p.x, q.y - p.y) < d) { cerca = true; break; }
    if (cerca) { fuera.add(a.id); continue; }
    const k = cx + ',' + cy; (malla.get(k) || malla.set(k, []).get(k)).push(p);
  }
  return fuera;
}
function ponVisibles() {
  const antes = lejanos; raleo();
  for (const k of new Set([...antes, ...lejanos])) if (antes.has(k) !== lejanos.has(k) && markers[k]?._map) markers[k].redraw();      // (el lienzo no se entera solo de quién ha dejado de verse)
  const ids = new Set(shown.map(a => a.id));
  for (const a of all) {
    const m = markers[a.id]; if (!m) continue; const vis = ids.has(a.id) && !raleados.has(a.id);
    if (vis && !map.hasLayer(m)) m.addTo(map); else if (!vis && map.hasLayer(m)) m.remove();
  }
}
function radioCampo(c) { return Math.max(2.5, c.r * escalaCampos()); }
function radioAct() { return map.getZoom() <= 7 ? 2 : map.getZoom() <= 9 ? 2.5 : 3.5; }
function grosorCampo() { return map.getZoom() <= 7 ? 1 : 1.5; }
// ---------- nombres de los campos: con cualquier zoom, sin pisarse, y con la letra más grande cuanto más cerca ----------
// Primero los aeropuertos, luego aeródromos, campos y helipuertos. Cada uno busca hueco a la derecha, a la izquierda, debajo o encima de su
// punto; si el nombre no cabe, se acorta o se pone su código OACI. De cerca (zoom 10 o más) salen todos, aunque alguno roce a otro.
const NOMBRES_MAX = 420, NOMK = 'pistalibre-nombres';
map.createPane('nombres'); map.getPane('nombres').style.zIndex = 405; map.getPane('nombres').style.pointerEvents = 'none';
const nombresCapa = L.layerGroup().addTo(map);
const PRIO = {aeropuerto: 0, aerodromo: 1, campo: 2, heli: 3};
const letraNombre = z => z <= 6 ? 10 : z <= 7 ? 10.5 : z <= 8 ? 11.5 : z <= 9 ? 12.5 : z <= 10 ? 13 : z <= 11 ? 14 : 15;
const medidor = document.createElement('canvas').getContext('2d');
const recorta = (t, max) => t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
function nombreCorto(a, z) {
  const t = a.n.replace(/\s+(Airport|Airfield|Aerodrome|Aeródromo|Aerodromo|Heliport|Helipuerto)$/i, '')
    .replace(/^(Aeródromo privado|Aeródromo|Aerodromo|Aérodrome|Aerodrome|Aeropuerto|Helipuerto|Pista|Base Aérea|Campo de ultraligeros)\s+(de\s+(la\s+|los\s+|las\s+)?|del\s+|d'|du\s+)?/i, '').trim() || a.n;
  return recorta(t, z >= 11 ? 32 : z >= 9 ? 22 : 18);
}
let nombresT = null;
const nombresVivos = new Map();
const nombresOn = () => localStorage.getItem(NOMK) !== '0';
function pintaNombres() {
  clearTimeout(nombresT);
  nombresT = setTimeout(() => {
    // no se borra todo y se vuelve a pintar (parpadearía cada vez que el mapa se mueve, p. ej. siguiendo al avión):
    // se quitan los que sobran y se añaden los nuevos
    if (!nombresOn()) { nombresCapa.clearLayers(); nombresVivos.clear(); return; }
    const z = map.getZoom(), px = letraNombre(z), al = px * 1.3, quedan = new Set(), b = map.getBounds().pad(0.02);
    // los campos de la ruta ya llevan su nombre junto al número del punto (ruta.js)
    const enRuta = new Set((window.CV.ruta?.pts || []).map(p => p.id));
    const cand = shown.filter(a => !enRuta.has(a.id) && b.contains([a.lat, a.lon]) && !lejanos.has(a.id) && markers[a.id] && map.hasLayer(markers[a.id]))
      .sort((u, v) => conComb(v) - conComb(u) || (PRIO[catOf(u)] ?? 4) - (PRIO[catOf(v)] ?? 4));
    medidor.font = `700 ${px}px Figtree, system-ui, sans-serif`;
    // lo ocupado, por casillas de 64 px (con Francia puede haber miles de puntos)
    const malla = new Map(), casillas = c => { const l = []; for (let x = Math.floor(c.x0 / 64); x <= Math.floor(c.x1 / 64); x++) for (let y = Math.floor(c.y0 / 64); y <= Math.floor(c.y1 / 64); y++) l.push(x + ',' + y); return l; };
    const pon = c => { for (const k of casillas(c)) { const l = malla.get(k); if (l) l.push(c); else malla.set(k, [c]); } };
    const choca = (c, id) => { let s = 0; for (const k of casillas(c)) for (const o of malla.get(k) || []) if (o.id !== id) { const w = Math.min(c.x1, o.x1) - Math.max(c.x0, o.x0), h = Math.min(c.y1, o.y1) - Math.max(c.y0, o.y0); if (w > 0 && h > 0) s += w * h; } return s; };
    const pts = cand.map(a => { const p = map.latLngToContainerPoint([a.lat, a.lon]), r = markers[a.id].ocupa(); pon({id: a.id, x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r}); return {p, r}; });
    for (const c of window.CV.ruta?.ocupa?.() || []) pon({id: 'ruta', ...c});      // (ni la ruta ni sus carteles se tapan con nombres)
    let n = 0;
    for (let i = 0; i < cand.length && n < NOMBRES_MAX; i++) {
      const a = cand[i], {p, r} = pts[i], largo = nombreCorto(a, z), textos = [...new Set([largo, recorta(largo, 12), a.icao].filter(Boolean))];
      let el = null, peor = null;
      for (const t of textos) { const w = medidor.measureText(t).width + 2;
        for (const [d, x, y] of [['r', p.x + r + 3, p.y - al / 2], ['l', p.x - r - 3 - w, p.y - al / 2], ['b', p.x - w / 2, p.y + r + 1], ['t', p.x - w / 2, p.y - r - 1 - al]]) {
          const c = {id: a.id, x0: x, y0: y, x1: x + w, y1: y + al, t, d, r}, s = choca(c, a.id);
          if (!s) { el = c; break; } if (!peor || s < peor.s) { peor = c; c.s = s; }
        } if (el) break; }
      if (!el && z >= 10) el = peor;                       // de cerca, ninguno se queda sin nombre
      if (!el) continue;
      pon(el); n++;
      const k = `${a.id}|${el.t}|${el.d}|${px}|${Math.round(r)}|${conComb(a)}`; quedan.add(k);
      if (!nombresVivos.has(k)) nombresVivos.set(k, L.marker([a.lat, a.lon], {pane: 'nombres', interactive: false, keyboard: false,
        icon: L.divIcon({className: 'cnom', iconSize: [0, 0], html: `<span class="cn-${catOf(a)} cn-${el.d}${conComb(a) ? '' : ' cn-no'}" style="font-size:${px}px;--r:${Math.round(r)}px">${esc(el.t)}</span>`})}).addTo(nombresCapa));
    }
    for (const [k, m] of nombresVivos) if (!quedan.has(k)) { m.remove(); nombresVivos.delete(k); }
  }, 120);
}
window.CV.nombres = {get on() { return nombresOn(); }, pon(v) { localStorage.setItem(NOMK, v ? '1' : '0'); pintaNombres(); }};
map.on('moveend zoomend', pintaNombres);
// ---------- vista general: la clase que esconde las capas de detalle (v2.css) y, la primera vez que se nota, por qué ----------
const vistaGeneral = () => map.getZoom() <= GENERAL;
let dichoGeneral = false;
function ponGeneral() { const v = vistaGeneral(), antes = mapEl.classList.contains('general'); mapEl.classList.toggle('general', v); mapEl.classList.toggle('delejos', map.getZoom() <= LEJOS); if (v !== antes) window.CV.log?.('mapa', v ? 'vista general: capas de detalle escondidas' : 'vista de detalle'); return v && !antes; }
map.on('zoomend', () => { if (ponGeneral() && !dichoGeneral) { dichoGeneral = true; toast('Vista general: acerca el mapa para ver los espacios aéreos, las cámaras, el tráfico y todos los campos.', 5000); } });
ponGeneral();
window.CV.vistaGeneral = vistaGeneral;
window.CV.pintaNombres = pintaNombres; window.CV.nombreCorto = nombreCorto;
map.on('zoomend', () => {
  const w = grosorCampo();
  estiloCampos(); ponVisibles();
  const ra = radioAct(); for (const d of actDots) d.setRadius(ra);
});
}
// si algo se queda seleccionado (azul), Escape o tocar el mapa lo quita
document.addEventListener('keydown', e => { if (e.key === 'Escape') getSelection?.().removeAllRanges(); });
document.getElementById('map')?.addEventListener('pointerdown', e => { if (!e.target.closest('input,textarea,select,.alog,.leaflet-popup-content')) getSelection?.().removeAllRanges(); });
