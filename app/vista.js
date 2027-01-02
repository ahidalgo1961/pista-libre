{
// Visión sintética (solo en el simulador, herramienta de escuela): la vista desde la cabina del avión simulado, en 3D,
// con el relieve real, el mapa encima, la línea de la ruta y los aeródromos con su nombre, y un visor (HUD) con la
// velocidad, la altitud, el rumbo, el régimen y el punto al que vas. Sirve para reconocer el terreno y los puntos de la
// ruta antes de volarla. La librería 3D (MapLibre GL, licencia BSD) solo se descarga al abrir la vista.
// Relieve: Terrain Tiles de AWS (Mapzen, licencias en su página); suelo: la ortofoto PNOA del IGN (satélite, CC BY 4.0)
// o el mapa de OpenStreetMap, a elegir. Hace falta internet.
const CV = () => window.CV;
const KEY = 'pistalibre-vista', MKEY = 'pistalibre-vista-min', CKEY = 'pistalibre-vista-capa', BKEY = 'pistalibre-vista-cabina';
const cabina = () => localStorage.getItem(BKEY) !== '0';
const sat = () => localStorage.getItem(CKEY) !== 'mapa';
const PNOA = 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&Format=image/jpeg&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&TileMatrix={z}&TileRow={y}&TileCol={x}';
// El PNOA solo trae foto buena de España: fuera, manchas de color. Cada trozo del suelo se pide a quien tiene la mejor foto
// de ese sitio: en España el PNOA; en Francia, la ortofoto del IGN francés (Géoplateforme, Licence Ouverte Etalab 2.0); en el
// resto (Portugal incluido) y con el mapa muy alejado, Sentinel-2 cloudless de EOX (10 m, CC BY-NC-SA 4.0). Los contornos
// son a grandes rasgos: en la raya, un trozo puede salir del vecino, y los dos tienen foto buena a ese lado.
const IGNF = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg';
const EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg';
const ES = [[[-9.4, 43.2], [-8, 43.8], [-4.5, 43.6], [-1.79, 43.39], [-1.4, 43.05], [-0.7, 42.8], [0.7, 42.85], [1.45, 42.6], [1.75, 42.5], [2.6, 42.45], [3.35, 42.35], [3.4, 41.8], [0.8, 40.7], [0.2, 39.8], [-0.2, 38.8], [0.3, 38.6], [-0.7, 37.6], [-2, 36.6], [-4.5, 36.4], [-5.6, 35.9], [-6.4, 36.8], [-7.42, 37.17], [-7.5, 37.6], [-7.25, 38.2], [-7.1, 38.85], [-7.35, 39.4], [-7, 39.7], [-6.9, 40.25], [-6.85, 41], [-6.2, 41.6], [-6.6, 41.95], [-8.15, 41.85], [-8.75, 42], [-9.3, 42.3]],
  [[1.1, 38.6], [4.5, 38.6], [4.5, 40.2], [1.1, 40.2]], [[-18.3, 27.5], [-13.3, 27.5], [-13.3, 29.5], [-18.3, 29.5]], [[-5.4, 35.85], [-5.25, 35.85], [-5.25, 35.93], [-5.4, 35.93]], [[-3, 35.26], [-2.9, 35.26], [-2.9, 35.32], [-3, 35.32]]];
const FR = [[[-1.79, 43.39], [-1.4, 43.05], [-0.7, 42.8], [0.7, 42.85], [1.45, 42.6], [1.75, 42.5], [2.6, 42.45], [3.2, 42.45], [3.5, 43.3], [4.8, 43.3], [6.5, 43], [7.5, 43.75], [7.6, 44.15], [6.9, 44.4], [7, 45.2], [6.8, 45.8], [6.1, 46.2], [6.15, 46.6], [7, 47.4], [7.6, 47.6], [8.2, 48.9], [6.6, 49.15], [5.8, 49.55], [4.8, 50], [4.2, 49.95], [2.6, 51.1], [1.6, 51], [1.4, 50.1], [0.1, 49.7], [-1.3, 49.7], [-1.9, 48.7], [-4.8, 48.6], [-4.5, 47.8], [-2.6, 47.2], [-1.3, 46], [-1.25, 44.5], [-1.55, 43.5]],
  [[8.5, 41.3], [9.6, 41.3], [9.6, 43.05], [8.5, 43.05]]];
const dentro = (P, x, y) => P.some(r => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; });
const ortoDe = (z, x, y) => { const n = 2 ** z, lon = (x + 0.5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n))) * 180 / Math.PI;
  return z < 8 ? 'eox' : dentro(ES, lon, lat) ? 'pnoa' : dentro(FR, lon, lat) ? 'ignf' : 'eox'; };
const orto = (z, x, y) => ({pnoa: PNOA, ignf: IGNF, eox: EOX})[ortoDe(z, x, y)].replace('{z}', z).replace('{x}', x).replace('{y}', y);
const ORTO = 'https://orto.pistalibre.invalid/';   // dirección de mentira de los trozos del suelo: transformRequest la cambia por la buena
const NOTA = {sat: 'Relieve: Terrain Tiles (AWS · Mapzen); ortofoto: PNOA © Instituto Geográfico Nacional (CC BY 4.0), en Francia © IGN-F Géoplateforme (Licence Ouverte 2.0), en el resto Sentinel-2 cloudless 2024 by EOX (CC BY-NC-SA 4.0, con datos Copernicus Sentinel modificados).', mapa: 'Relieve: Terrain Tiles (AWS · Mapzen); mapa © OpenStreetMap.'};
// en vuelo real (GPS) se abre a mano en cada vuelo (botón «🏔 3D» de la barra del GPS); en el simulador se recuerda
let realOn = false;
const esReal = () => CV().vueloCtl?.hay === 'real' || !!CV().vueloEstado?.()?.real;      // (con el vuelo real ya en marcha, aunque el GPS aún no haya dado la primera posición: si no, la vista se abría como la del simulador y se cerraba sola con la primera posición)
const on = () => esReal() ? realOn : localStorage.getItem(KEY) === '1';
const nm = (a, b) => CV().km(a, b) / 1.852;
const esc = s => CV().esc(s);
const p3 = n => String(Math.round((n % 360 + 360) % 360) || 360).padStart(3, '0');
let ml = null, el = null, mapa = null, listo = false, err = null, rutaSig = '', camposEn = null, marcas = [], campos = [], cerca = [];

async function libreria() {
  if (ml) return ml;
  if (!document.querySelector('link[data-ml]')) { const l = Object.assign(document.createElement('link'), {rel: 'stylesheet', href: 'lib/maplibre/maplibre-gl.css'}); l.dataset.ml = '1'; document.head.append(l); }
  ml = await import('./lib/maplibre/maplibre-gl.js' + (fallos ? `?r=${fallos}` : ''));   // (si la descarga falló, el navegador recuerda el fallo de esa dirección)
  return ml;
}
function crea() {
  el = document.createElement('div');
  el.className = 'tpanel svpanel';
  el.innerHTML = `<div class="thead"><b class="ttl">Vista 3D</b><span class="rsim">SIMULADOR · entrenamiento</span><span class="tsum"></span>
      <button type="button" class="svcabb" aria-pressed="false" title="Junto a la vista, el mapa en planta y el perfil vertical">🗺<span class="bt"> Planta</span></button><button type="button" class="svcapa" aria-pressed="false" title="Ver la ortofoto (satélite) o el mapa"></button><button type="button" class="svfull" title="Pantalla completa">⛶</button><button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody"><div class="svbox"><div class="svmap"></div>
      <div class="svhud" aria-hidden="true">
        <div class="hhdg"><b class="h-hdg">000</b></div>
        <div class="hias"><small class="h-iasl">IAS</small><b class="h-ias">–</b><small class="h-uv">kt</small></div>
        <div class="halt"><small>ALT</small><b class="h-alt">–</b><small class="h-vs"></small></div>
        <svg class="hav" viewBox="-40 -10 80 20"><path d="M-36 0H-12L-6 6L0 0L6 6L12 0H36"/></svg>
        <div class="hwp h-wp"></div>
      </div>
      <div class="svover"></div><div class="svnav"></div>
      <div class="svzm nodrag"><button type="button" data-z="mas" title="Acercar la vista (también con la rueda o pellizcando)" aria-label="Acercar la vista">+</button><b class="svzv" title="Cuánto está acercada la vista"></b><button type="button" data-z="menos" title="Alejar la vista" aria-label="Alejar la vista">−</button></div>
      <p class="svatr"></p><p class="svmsg">Cargando la vista 3D…</p></div>
      <div class="svmapas"><div class="svpslot"></div><div class="svapslot" hidden></div></div>
      <p class="tnote"><span class="svqueda">Solo en el simulador.</span> <span class="svfuente"></span> Hace falta internet. Orientativo, no para navegar.</p></div>`;
  (CV().simwin?.el && !CV().simwin.el.hidden ? CV().simwin.el.querySelector('.swcab') : CV().map.getContainer()).append(el);   // con el simulador, dentro de su ventana
  CV().movible(el, '.thead');
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const min = el.querySelector('.tmin');
  const setMin = m => { el.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !m); localStorage.setItem(MKEY, m ? '1' : ''); ponCabina(); coloca(); if (!m) { encSig = ''; setTimeout(encaja, 50); } };
  min.onclick = () => setMin(!el.classList.contains('min'));
  if (localStorage.getItem(MKEY)) setMin(true);
  el.querySelector('.svcapa').onclick = () => { localStorage.setItem(CKEY, sat() ? 'mapa' : 'sat'); capa(); };
  el.querySelector('.svcabb').onclick = () => { localStorage.setItem(BKEY, cabina() ? '0' : '1'); ponCabina(); };
  new ResizeObserver(() => CV().divisor.calma('vista', encaja)).observe(el.querySelector('.svbox'));
  capa();
  zoomUI();
  el.querySelector('.svfull').onclick = () => { el.classList.toggle('full'); el.style.translate = ''; el.dataset.mov = ''; coloca(); setTimeout(encaja, 60); };
}
// si no se puede abrir (falló la descarga, o el navegador se ha quedado sin la parte gráfica), se dice por qué y se reintenta solo; y si la gráfica
// se cae en pleno vuelo, la vista se monta de nuevo
let fallos = 0, abriendo = false, tRe = null;
function desmonta() {
  clearTimeout(tRe); const m = mapa; mapa = null; listo = false; err = null; rutaSig = sendaSig = pistaSig = ''; camposEn = null; caidos.clear(); clearTimeout(tTrozo); tTrozo = null; nMal = ultBien = 0; espera = 2000; delete el.querySelector('.svmsg').dataset.red; marcas = []; campos = []; opac = -1; try { m?.remove(); } catch { /* ya no estaba */ }
  const c = el.querySelector('.svmap'); c.replaceChildren(); c.className = 'svmap'; el.querySelectorAll('.svnube').forEach(e => e.remove());
}
// escondida más de 20 segundos, se desmonta y suelta su memoria (#60: seguía viva detrás del Mapa, unos 70 MB de gráfica, y al volver el Mapa la tableta se quedó sin memoria).
// Al volver a enseñarla se monta otra vez, en unos segundos
let tEsc = 0;
const seVe = () => !!el && !el.hidden && !document.hidden && (el.querySelector('.svmap')?.offsetWidth || 0) > 0;      // (la ventana puede estar abierta con la 3D detrás de su mapa: entonces no se ve)
setInterval(() => { if (!mapa || abriendo || seVe()) { tEsc = 0; return; } const y = Date.now(); tEsc ||= y; if (y - tEsc < 20e3) return; tEsc = 0; desmonta(); CV().log?.('vista 3D', 'escondida: suelta su memoria'); }, 5000);
function reintenta() { if (!el || abriendo || listo) return; desmonta(); const m = el.querySelector('.svmsg'); m.hidden = false; m.textContent = 'Abriendo otra vez la vista 3D…'; arranca(); }
function falla(e, lib) {
  err = e || true; fallos++; console.warn('vista 3D', e); const msg = el.querySelector('.svmsg'), s = [3, 8, 20, 40][fallos - 1]; msg.hidden = false;
  msg.innerHTML = `${lib ? 'No se ha podido descargar la vista 3D: ¿hay internet?' : 'El navegador no deja usar la gráfica (WebGL) ahora mismo.'} ${s ? `Lo intento otra vez en ${s} s.` : lib ? '' : 'Cierra el navegador del todo y vuelve a abrirlo.'} <button type="button">Reintentar ahora</button>`;
  msg.querySelector('button').onclick = reintenta; clearTimeout(tRe); if (s) tRe = setTimeout(reintenta, s * 1000);
}
async function arranca() {
  if (mapa || err || abriendo) return;
  abriendo = true;
  const msg = el.querySelector('.svmsg');
  try {
    const M = await libreria();
    const s = CV().vueloEstado?.(); if (!s) { abriendo = false; return; }
    mapa = new M.Map({
      // centerClampedToGround: false → la cámara va exactamente donde se le dice. Con el valor por defecto, MapLibre
      // «pega» el centro de la vista al relieve; mirando casi al horizonte ese centro está lejos, sobre montañas que
      // cambian (y que se van cargando), y la cámara subía y bajaba sola: el terreno aparecía y desaparecía
      container: el.querySelector('.svmap'), transformRequest: u => u.startsWith(ORTO) ? {url: orto(...u.slice(ORTO.length).split('/').map(Number))} : undefined, interactive: false, attributionControl: false, maxPitch: 130, fadeDuration: 0, maxTileCacheSize: 40, centerClampedToGround: false,
      center: [s.lon, s.lat], zoom: 12, pitch: 80, bearing: s.hdg,
      style: {version: 8,
        sources: {
          osm: {type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 17},
          pnoa: {type: 'raster', tiles: [ORTO + '{z}/{x}/{y}'], tileSize: 256, maxzoom: 18},
          dem: {type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 12},
          dem2: {type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 12},
          ruta: {type: 'geojson', maxzoom: 24, data: {type: 'FeatureCollection', features: []}},
          senda: {type: 'geojson', maxzoom: 24, data: {type: 'FeatureCollection', features: []}},
          senda2: {type: 'geojson', maxzoom: 24, data: {type: 'FeatureCollection', features: []}},
          pista: {type: 'geojson', maxzoom: 24, data: {type: 'FeatureCollection', features: []}},
          circ: {type: 'geojson', maxzoom: 24, data: {type: 'FeatureCollection', features: []}}},
        layers: [
          {id: 'fondo', type: 'background', paint: {'background-color': '#dfe7d0'}},
          {id: 'osm', type: 'raster', source: 'osm', layout: {visibility: sat() ? 'none' : 'visible'}, paint: {'raster-saturation': -0.15}},
          {id: 'pnoa', type: 'raster', source: 'pnoa', layout: {visibility: sat() ? 'visible' : 'none'}, paint: {'raster-contrast': 0.08, 'raster-saturation': 0.1}},
          {id: 'sombra', type: 'hillshade', source: 'dem2', paint: {'hillshade-exaggeration': sat() ? 0.12 : 0.35, 'hillshade-shadow-color': '#3b3020'}},
          // en el suelo, solo la sombra de la ruta (fina); la ruta de verdad va en el aire: la «senda» de puertas
          {id: 'ruta', type: 'line', source: 'ruta', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#ff5a00', 'line-width': 2, 'line-opacity': 0.45, 'line-dasharray': [3, 2]}},
          // el sentido del circuito de los campos que lo tienen (circuito.js, #75), pintado en el suelo
          {id: 'circ', type: 'line', source: 'circ', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#0f766e', 'line-width': ['match', ['get', 'k'], 'flecha', 4, 2.5], 'line-opacity': 0.9}},
          // la pista, pegada al terreno (como un bloque recto, con el campo en cuesta, un extremo flotaba y el otro se hundía); las balizas, en relieve
          {id: 'pistas', type: 'fill', source: 'pista', filter: ['!', ['has', 'h']], paint: {'fill-color': ['get', 'c'], 'fill-antialias': true}},
          {id: 'pista', type: 'fill-extrusion', source: 'pista', filter: ['has', 'h'], paint: {'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-opacity': 1,
            'fill-extrusion-base': 0, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': false}},
          {id: 'senda', type: 'fill-extrusion', source: 'senda', paint: {'fill-extrusion-color': '#ff5a00', 'fill-extrusion-opacity': 0.85,
            'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': false}},
          // la maniobra (maniobra.js), en magenta: la ruta es siempre naranja
          {id: 'senda2', type: 'fill-extrusion', source: 'senda2', paint: {'fill-extrusion-color': MAG, 'fill-extrusion-opacity': 0.85,
            'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': false}}],
        terrain: {source: 'dem', exaggeration: 1},
        sky: {'sky-color': '#5b9bd5', 'horizon-color': '#dbe9f6', 'fog-color': '#e8eef3', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75, 'atmosphere-blend': 0.6}}
    });
    // mantener pulsado el cartel de un campo (o de un punto de la ruta que lo sea): su ficha
    if (!el._man) { el._man = true; CV().mantener(el.querySelector('.svbox'), {busca: (x, y, R) => { let b = R, o = null; const mira = (mk, a) => { const n = mk.getElement(), r = n.getBoundingClientRect(); if (!a || n.style.visibility === 'hidden' || !r.width) return; const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < b) { b = d; o = a; } }; campos.forEach((mk, i) => mira(mk, cerca[i])); marcas.forEach((mk, i) => mira(mk, CV().byId?.[CV().guia.ruta?.pts?.[i]?.id])); return o; }}); }
    const este = mapa; pend = 0; mapa.on('render', () => { if (mapa === este) { pend = 0; nPin++; } }); mapa.on('load', () => { listo = true; fallos = 0; msg.hidden = true; encaja(); pintaRuta(); camara(CV().vueloEstado?.(), true); });
    mapa.on('webglcontextlost', () => { if (mapa !== este) return; listo = false; CV().grafica?.perdida(); msg.hidden = false; msg.textContent = 'La gráfica se ha parado: vuelvo a montar la vista 3D…'; clearTimeout(tRe); tRe = setTimeout(reintenta, 1500); });
    mapa.on('error', e => trozoMal(este, e)); mapa.on('data', e => trozoBien(este, e));
  } catch (e) {
    falla(e, !ml);
  }
  abriendo = false;
}
// los trozos del suelo (foto, mapa y relieve) que no llegan. Que falle alguno es normal en el teléfono: se vuelve a pedir solo (MapLibre no lo hace, y ese pedazo se quedaba borroso)
// y no se dice nada. «Sin conexión» es otra cosa: 12 segundos sin que llegue ninguno y con varios fallos. Entonces se avisa una vez, con un cartel que se va; en medio de la
// pantalla, solo si todavía no se ha visto nada de suelo
const SUELO = new Set(['osm', 'pnoa', 'dem', 'dem2']), caidos = new Map(); let tTrozo = null, espera = 2000, ultBien = 0, ultMal = 0, nMal = 0, dichoRed = 0;
const cualTrozo = e => { const c = e?.tile?.tileID?.canonical, f = e?.sourceId || e?.source?.id; return c && SUELO.has(f) ? {f, c, k: `${f}/${c.z}/${c.x}/${c.y}`} : null; };
function trozoMal(m, e) {
  if (m !== mapa) return; const st = e?.error?.status, red = /Failed to fetch|NetworkError|Load failed|network/i.test(String(e?.error?.message)); if (!red && !(st >= 500 || st === 429)) return;      // (un 404 es que ahí no hay foto: pedirlo otra vez no sirve)
  const t = cualTrozo(e); ultMal = Date.now(); nMal++; if (nMal === 1) CV().log('vista 3D', `no llega un trozo del suelo${t ? ` (${t.f})` : ''}: ${st || 'red'}`, 1); if (t) caidos.set(t.k, {...t, n: (caidos.get(t.k)?.n || 0) + 1});
  tTrozo ||= setTimeout(repite, espera);
}
function trozoBien(m, e) {
  if (m !== mapa || e.dataType !== 'source' || e.tile?.state !== 'loaded') return; const t = cualTrozo(e); if (!t) return;
  caidos.delete(t.k); ultBien = Date.now(); if (nMal) { nMal = 0; espera = 2000; } const g = el.querySelector('.svmsg'); if (g.dataset.red) { delete g.dataset.red; g.hidden = true; }
}
function repite() {
  tTrozo = null; if (!mapa || !caidos.size && !nMal) return;
  // (no con refreshTiles: marca el trozo como «caducado», que para MapLibre es que hay algo que pintar, y al no haberlo revienta el dibujo. Como «cargando», espera a tenerlo)
  for (const [k, t] of caidos) {
    if (t.n > 12) { caidos.delete(k); continue; } const g = mapa.style?.tileManagers?.[t.f], L = g?._inViewTiles; let hay = false;
    for (const id of L?.getAllIds?.() || []) { const x = L.getTileById(id); if (x?.tileID.canonical.equals(t.c)) { hay = true; if (x.state === 'errored') g._reloadTile(id, 'loading'); } }
    if (!hay) caidos.delete(k);       // (ya no se ve: si vuelve a verse, se pide de nuevo)
  }
  const ya = Date.now(); if (nMal >= 3 && ya - ultBien > 12000 && ya - ultMal < 30000) {
    if (!ultBien) { const g = el.querySelector('.svmsg'); g.dataset.red = '1'; g.hidden = false; g.textContent = 'No llega el mapa de la vista 3D. Lo sigo intentando; los instrumentos funcionan igual.'; }
    else if (ya - dichoRed > 300e3 && el.offsetWidth) { dichoRed = ya; CV().toast('No llega el suelo de la vista 3D: puede verse borroso. Vuelve solo al recuperar cobertura. Los instrumentos funcionan igual.', 6000); }
  }
  espera = Math.min(20000, espera * 1.7); if (caidos.size) tTrozo = setTimeout(repite, espera);
}
addEventListener('online', () => { espera = 2000; if (caidos.size) { clearTimeout(tTrozo); repite(); } });
// la línea de la ruta y sus puntos (con número y nombre)
function pintaRuta() {
  if (!listo) return;
  const pts = CV().guia.ruta?.pts || [], sig = pts.map(p => `${p.lat},${p.lon}`).join('|');
  if (sig === rutaSig) return;
  rutaSig = sig; sendaSig = '';
  mapa.getSource('ruta').setData({type: 'FeatureCollection', features: pts.length > 1 ? [{type: 'Feature', geometry: {type: 'LineString', coordinates: pts.map(p => [p.lon, p.lat])}}] : []});
  for (const m of marcas) m.remove();
  marcas = pts.map((p, i) => new ml.Marker({element: etiqueta(`${i + 1}`, CV().guia.ruta.rotulo(i, 18).replace(/^\d+\s*/, ''), 'svwp'), anchor: 'bottom'}).setLngLat([p.lon, p.lat]).addTo(mapa));
  camposEn = null;
}
// la senda en el cielo (como en las pantallas de visión sintética): puertas naranjas de 200 × 80 m (barras de 12 m) cada 0,4 NM en los
// próximos 10 NM de la ruta, centradas en la altitud planificada de cada tramo. Pasar por dentro = ir en ruta y a la
// altitud prevista. (Las alturas de las piezas se dan sobre el terreno de su centro, que es como las pinta MapLibre.)
const MAG = '#d6007e', NAR = '#ff5a00', VACIO = {type: 'FeatureCollection', features: []}, colec = f => ({type: 'FeatureCollection', features: f});
let sendaSig = '', sendaT = 0, limpia = false;
function senda(s) {
  if (!listo || !mapa.getSource('senda')) return; pintaCirc(s);
  const P = CV().guia.perfil?.ruta?.(), src = mapa.getSource('senda');
  // en el circuito de aterrizaje del piloto automático, la senda es la del circuito (más pequeña y más seguida)
  const Cc = CV().simCircuito?.(), src2 = mapa.getSource('senda2'), E = CV().maniobra?.(), man = !!E && E.k !== 'ruta'; pintaPista(CV().pistaCerca?.());   // (la pista sigue ahí después de aterrizar)
  // en la final (o rodando), las etiquetas de los puntos que caen en la pista se quitan
  { const f = Cc?.fase === 'final' || s.suelo; if (f !== limpia) { limpia = f; el.classList.toggle('enfinal', f); } if (!Cc) transparente(man ? 0.32 : 0.85, 0.85); }      // (haciendo otra cosa, la ruta sigue en su sitio, más apagada)
  if (Cc) return sendaCirc(Cc, s, src2, src);
  const R0 = CV().guia.ruta, hay = P?.s.length > 1 && s.leg != null && R0?.pts?.length > 1, cl = Math.cos(s.lat * Math.PI / 180);
  if (!hay && !man) { curvas = []; if (sendaSig) { sendaSig = ''; src.setData(VACIO); src2.setData(VACIO); } return; }
  let bi = 0, bd = Infinity; const d0 = hay ? P.wp[Math.max(0, Math.min(s.leg ?? 0, P.wp.length - 1))] ?? 0 : 0;
  if (hay) P.s.forEach((p, i) => { if (p.d < d0 - 0.01) return; const d = (p.lat - s.lat) ** 2 + ((p.lon - s.lon) * cl) ** 2; if (d < bd) { bd = d; bi = i; } });
  // derecho a un punto (el siguiente de la ruta, si la línea queda a más de 1 NM; donde se coge la línea; o uno de entrada): de tu avión a él, a la altitud planificada
  const recto = man && E.k !== 'rumbo' && R0?.pts?.length, leg = recto ? Math.max(-1, Math.min(s.leg ?? 0, R0.pts.length - 2)) : 0, T = recto ? s.guia || R0.pts[leg + 1] : null, dir = T ? CV().km(s, T) / 1.852 : 0, altD = !T ? 0 : s.punto && s.altSel ? s.altSel : R0.legAlt(Math.max(0, leg));
  const dA = hay ? P.s[bi].d : 0, sig = `${hay ? `${Math.round(dA / 0.2)}|${P.s.length}|${P.D}|${P.s.at(-1).alt}` : ''}#${!man ? '' : E.k === 'rumbo' ? `R|${E.pts[0].lat}|${E.pts[0].lon}|${E.pts.length}|${E.pts.at(-1).alt}|${Math.round(E.va / 0.2)}` : `${E.k}|${T?.lat}|${T?.lon}|${altD}|${Math.round(dir / 0.1)}`}`;
  if (sig === sendaSig && Date.now() - sendaT < 4000) return;
  sendaSig = sig; sendaT = Date.now(); curvas = [];
  // un punto de un camino hecho de muestras, a la distancia d, y su rumbo
  const por = A => d => {
    let i = A.findIndex(p => p.d >= d); if (i <= 0) i = Math.max(1, i < 0 ? A.length - 1 : 1);
    const a = A[i - 1], b = A[i], f = b.d > a.d ? Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d))) : 0;
    const k = Math.cos(a.lat * Math.PI / 180), th = Math.atan2((b.lon - a.lon) * k, b.lat - a.lat);
    return {lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, alt: (a.alt ?? s.alt) + ((b.alt ?? s.alt) - (a.alt ?? s.alt)) * f, t: (a.t || 0) + ((b.t || 0) - (a.t || 0)) * f, th};
  };
  // la ruta, en su sitio (si queda muy lejos, no se vería)
  let F = [], F2 = [];
  if (hay && Math.sqrt(bd) * 60 < 8) {
    const en = por(P.s), V = R0.pts.map((_, i) => ({A: CV().arcoRuta?.(i), d: P.wp[i]})).filter(v => v.A && v.d + v.A.T > dA && v.d - v.A.T < dA + 10);
    F = puertas(en, Math.ceil((dA + 0.15) / 0.4) * 0.4, Math.min(P.D, dA + 10), 0.4, 200, 80, s, 12, 1, V, dA + 0.1); curvas = V.flatMap(v => arco(en, v, 200, 80, 12)).map(q => ({...q, c: NAR, op: man ? 0.38 : 1}));
  }
  if (man && E.k === 'rumbo') { const A = E.pts, d = E.fase + Math.max(0, Math.ceil((E.va + 0.08 - E.fase) / 0.4)) * 0.4; if (A.length > 1) F2 = puertas(por(A), d, Math.min(A.at(-1).d, E.va + 8), 0.4, 200, 80, s, 12); }
  // (contadas desde el punto, para que se queden quietas y se pueda pasar por ellas)
  else if (T && dir > 0.3) { const en = d => { const f = Math.min(1, d / dir); return {lat: s.lat + (T.lat - s.lat) * f, lon: s.lon + (T.lon - s.lon) * f, alt: altD, t: 0, th: Math.atan2((T.lon - s.lon) * cl, T.lat - s.lat)}; }; let d = dir % 0.4; if (d < 0.1) d += 0.4; F2 = puertas(en, d, Math.min(dir, 10), 0.4, 200, 80, s, 12); }
  src.setData(colec(F)); src2.setData(colec(F2));
}
// las puertas a lo largo de un camino «en(d)» (punto, altitud y rumbo a la distancia d, en NM), de d0 a d1 cada «paso»
// El grosor del marco va con lo lejos que está (s: el avión), para que se vea siempre igual de fino, unos 2 píxeles, y no tape al pasar por ella
// Vs: los virajes ({A: el arco, d: dónde está el vértice}): ahí no hay puertas sueltas, sino una donde empieza el arco y otra donde acaba (desde «dm»)
function puertas(en, d0, d1, paso, W, H, s, tope = 8, fino = 1, Vs = [], dm = d0) {
  const feats = [], ds = [];
  for (let d = d0; d <= d1 + 1e-9; d += paso) if (!Vs.some(v => Math.abs(d - v.d) < v.A.T + paso * 0.35)) ds.push(d);
  for (const v of Vs) for (const d of [v.d - v.A.T, v.d + v.A.T]) if (d >= dm && d <= d1 + v.A.T * 2) ds.push(d);
  for (const d of ds) {
    const c = en(d), k = 111320 * Math.cos(c.lat * Math.PI / 180), G = Math.max(0.35, Math.min(tope, Math.hypot((c.lon - s.lon) * k, (c.lat - s.lat) * 111320) * 0.0032 * fino)), ux = Math.sin(c.th), uy = Math.cos(c.th), rx = uy, ry = -ux;
    const at = (x, y) => [c.lon + x / k, c.lat + y / 111320];
    // pieza: centrada a «o» metros a la derecha, «a» de largo (a lo largo de la ruta) y «w» de ancho, de z0 a z1 m
    const pieza = (o, a, w, z0, z1) => {
      const cx = rx * o, cy = ry * o, [lon, lat] = at(cx, cy);
      const g = mapa.queryTerrainElevation?.([lon, lat]) ?? c.t * 0.3048;
      const pt = (i, j) => at(cx + ux * a * i + rx * w * j, cy + uy * a * i + ry * w * j);
      feats.push({type: 'Feature', properties: {b: Math.max(0, z0 - g), h: Math.max(0.5, z1 - g)}, geometry: {type: 'Polygon', coordinates: [[pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), pt(-1, -1)]]}});
    };
    const z = c.alt * 0.3048, lo = z - H / 2, hi = z + H / 2;
    pieza(-W / 2, G / 2, G / 2, lo, hi); pieza(W / 2, G / 2, G / 2, lo, hi);
    pieza(0, G / 2, W / 2, lo, lo + G); pieza(0, G / 2, W / 2, hi - G, hi);
  }
  return feats;
}
// el viraje en un vértice: las cuatro esquinas de la última puerta de un tramo, unidas en arco con las de la primera del siguiente. Son curvas
// de verdad (un punto cada grado), que se dibujan encima de la vista con la misma cámara: con piezas del mapa salían a escalones
let curvas = [], cvC = null;
function arco(en, {A, d}, W, H, tope = 8, fino = 1) {
  const k = 111320 * Math.cos(A.v.lat * Math.PI / 180), N = Math.max(12, Math.ceil(Math.abs(A.giro) * 180 / Math.PI)), r = A.r * 1852, T = A.T * 1852;
  // centro del viraje, en metros desde el vértice; y el punto del arco a «o» metros a la derecha de la línea, con rumbo th
  const s1 = Math.sin(A.th1), c1 = Math.cos(A.th1), cx = -s1 * T + c1 * A.sg * r, cy = -c1 * T - s1 * A.sg * r;
  // la altura, de una puerta a la otra sin quiebros
  const z0 = en(d - A.T).alt * 0.3048, z1 = en(d + A.T).alt * 0.3048;
  return [-W / 2, W / 2].flatMap(o => [-H / 2, H / 2].map(h => ({tope, fino, p: Array.from({length: N + 1}, (_, i) => { const f = i / N, th = A.th1 + A.giro * f, q = o - A.sg * r;
    return [A.v.lon + (cx + Math.cos(th) * q) / k, A.v.lat + (cy - Math.sin(th) * q) / 111320, z0 + (z1 - z0) * f * f * (3 - 2 * f) + h]; })})));
}
function pintaCurvas(c) {
  if (!curvas.length || !c) { if (cvC && !cvC.hidden) cvC.hidden = true; return; }
  const M = mapa.getContainer(), W = M.clientWidth, H = M.clientHeight; if (!W || !H) return;
  if (!cvC || !M.contains(cvC)) { cvC?.remove(); cvC = Object.assign(document.createElement('canvas'), {className: 'svtraf svcurvas'}); M.querySelector('.maplibregl-canvas-container').after(cvC); }
  cvC.hidden = false; cvC.style.opacity = 0.85; const dpr = (CV().grafica?.dpr ?? 1); if (cvC.width !== Math.round(W * dpr) || cvC.height !== Math.round(H * dpr)) { cvC.width = Math.round(W * dpr); cvC.height = Math.round(H * dpr); }
  const g = cvC.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#ff5a00';
  const R = Math.PI / 180, f = H / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * R), ch = Math.cos(c.hdg * R), sh = Math.sin(c.hdg * R), cp = Math.cos(c.cab * R), sp = Math.sin(c.cab * R), cb = Math.cos(c.bank * R), sb = Math.sin(c.bank * R), k = 111320 * Math.cos(c.lat * R);
  for (const q of curvas) {
    // si lo tapa un monte, no se dibuja (se mira cada 2 s, por el medio de la curva)
    if (Date.now() - (q.tv || 0) > 2000) { q.tv = Date.now(); q.no = false; const m = q.p[q.p.length >> 1]; for (let i = 1; i < 10; i++) { const u = i / 10, t = mapa.queryTerrainElevation?.([c.lon + (m[0] - c.lon) * u, c.lat + (m[1] - c.lat) * u]); if (t != null && t > c.alt + (m[2] - c.alt) * u + 5) { q.no = true; break; } } }
    if (q.no) continue; g.strokeStyle = q.c || NAR; g.globalAlpha = q.op ?? 1;
    if (q.fina) {      // rectángulo de la final: de una pieza, y se desvanece al llegar a él (y de lejos)
      const P = q.p.map(p => { const E = (p[0] - c.lon) * k, N = (p[1] - c.lat) * 111320, U = p[2] + (c.desf || 0) - c.alt, ad = E * sh + N * ch, de = E * ch - N * sh, z = ad * cp + U * sp, y0 = U * cp - ad * sp; return z < 25 ? null : [W / 2 + f * (de * cb - y0 * sb) / z, H / 2 - f * (de * sb + y0 * cb) / z, z]; });
      if (P.some(v => !v)) continue; const z = P[0][2];
      g.globalAlpha = 0.6 * Math.min(1, z / 260) * Math.min(1, Math.max(0.35, 2600 / z)); g.lineWidth = 1; g.beginPath(); P.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.stroke(); g.globalAlpha = 1; continue;
    }
    let a = null;
    for (const p of q.p) {
      const E = (p[0] - c.lon) * k, N = (p[1] - c.lat) * 111320, U = p[2] - c.alt, ad = E * sh + N * ch, de = E * ch - N * sh, z = ad * cp + U * sp, y0 = U * cp - ad * sp;
      const b = z < 4 ? null : [W / 2 + f * (de * cb - y0 * sb) / z, H / 2 - f * (de * sb + y0 * cb) / z];
      if (a && b) { g.lineWidth = Math.max(0.8, f * Math.max(0.35, Math.min(q.tope, z * 0.0032 * q.fino)) / z); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      a = b;
    }
  }
}
// la pista de destino en el circuito, con su largo, ancho y tipo de suelo de los datos del campo (el dibujo, en pista.js)
// el circuito de los campos cercanos que lo tienen conocido: se rehace solo al cambiar cuáles son (o si el piloto cambia un lado en la ficha)
let circSig = '';
function pintaCirc(s) {
  const src = mapa.getSource('circ'), A = s && CV().circuito ? CV().circuito.cerca(s.lat, s.lon) : [], sig = A.map(a => a.id + CV().circuito.conocidas(a).map(c => c.id + c.lado).join()).join('|');
  if (!src || sig === circSig) return; circSig = sig; src.setData({type: 'FeatureCollection', features: A.flatMap(a => CV().circuito.rasgos(a))});
}
let pistaSig = '';
function pintaPista(P) {
  const src = mapa.getSource('pista'), sig = P ? `${P.a.lat}|${P.a.lon}|${P.b.lat}|${P.ancho}|${P.sfc}|${P.na}` : '';
  if (!src || sig === pistaSig) return; pistaSig = sig;
  src.setData({type: 'FeatureCollection', features: P ? CV().pista3d.rasgos(P) : []});
}
// la senda del circuito: puertas de 120 × 50 m cada 0,15 NM por los tramos que quedan (hasta 5 NM por delante)
let opac = 0.85;
function transparente(v, v2 = v) { const k = `${v}|${v2}`; if (k === opac) return; opac = k; try { mapa.setPaintProperty('senda', 'fill-extrusion-opacity', v); mapa.setPaintProperty('senda2', 'fill-extrusion-opacity', v2); mapa.setPaintProperty('ruta', 'line-opacity', v2 < 0.5 ? 0 : 0.45); } catch { opac = -1; } }
function sendaCirc(C, s, src, deRuta) {
  const P = C.pts, k0 = Math.cos(s.lat * Math.PI / 180), segs = [];
  let D = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b.lat - a.lat, (b.lon - a.lon) * k0) * 60; segs.push({a, b, d: D, L}); D += L; }
  if (!segs.length) return;
  // dónde estás en el primer tramo
  const g = segs[0], ux = (g.b.lon - g.a.lon) * k0 * 60 / Math.max(1e-6, g.L), uy = (g.b.lat - g.a.lat) * 60 / Math.max(1e-6, g.L);
  const al = Math.max(0, Math.min(g.L, (s.lon - g.a.lon) * k0 * 60 * ux + (s.lat - g.a.lat) * 60 * uy));
  const sig = `C|${C.fase}|${P.length}|${Math.round(al / 0.05)}`;
  if (sig === sendaSig && Date.now() - sendaT < 4000) return;
  sendaSig = sig; sendaT = Date.now();
  const en = d => {
    const sg = segs.find(x => d <= x.d + x.L) || segs[segs.length - 1], f = sg.L ? Math.max(0, Math.min(1, (d - sg.d) / sg.L)) : 0, k = Math.cos(sg.a.lat * Math.PI / 180);
    return {lat: sg.a.lat + (sg.b.lat - sg.a.lat) * f, lon: sg.a.lon + (sg.b.lon - sg.a.lon) * f, alt: sg.a.alt + (sg.b.alt - sg.a.alt) * f, t: (C.e || 0),
      th: Math.atan2((sg.b.lon - sg.a.lon) * k, sg.b.lat - sg.a.lat)};
  };
  // la final: rectángulos de una línea muy fina y tenue, para que guíen sin tapar la pista. Se estrechan al acercarse a ella
  // los virajes del circuito, con el radio al que vira el piloto automático (25° de alabeo)
  const rv = (Math.max(25, s.gs || 60) * 0.514444) ** 2 / (9.80665 * Math.tan(25 * Math.PI / 180)) / 1852;
  const V = C.fase === 'final' ? [] : segs.slice(1).map((x, i) => ({A: CV().arcoEn?.(segs[i].a, x.a, x.b, rv), d: x.d})).filter(v => v.A);
  const U = segs[segs.length - 1], f0 = U.d, enFin = C.fase === 'final', d0 = al + 0.1, fin = Math.min(D, al + 5), sube = (x, p) => Math.ceil(x / p) * p;
  const gordas = !enFin && d0 < f0 ? puertas(en, sube(d0, 0.15), Math.min(fin, f0 - 0.05), 0.15, 120, 50, s, 8, 1, V) : [], finas = [];
  { const e = (C.e || 0) * 0.3048; for (let q = sube(Math.max(d0, f0), 0.15); q <= Math.min(fin, D - 0.08); q += 0.15) { const c = en(q), k = 111320 * Math.cos(c.lat * Math.PI / 180), z = c.alt * 0.3048, h = Math.min(20, Math.max(2, (z - e) * 0.7)), w = Math.min(50, 14 + h * 1.9), rx = Math.cos(c.th), ry = -Math.sin(c.th);
    finas.push({fina: true, p: [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([i, j]) => [c.lon + rx * w * i / k, c.lat + ry * w * i / 111320, z + h * j])}); } }
  transparente(enFin ? 0.3 : 0.85);   // (en la final, la línea de la ruta en el suelo no se dibuja)
  curvas = [...finas, ...(enFin ? [] : V.filter(v => v.d + v.A.T > al && v.d - v.A.T < fin).flatMap(v => arco(en, v, 120, 50, 8)))].map(q => ({...q, c: MAG}));
  deRuta.setData(VACIO); src.setData(colec(gordas));      // (en el circuito la ruta ya se ha acabado: solo estorbaría)
}
const etiqueta = (num, txt, cls) => Object.assign(document.createElement('div'), {className: 'svlbl ' + cls,
  innerHTML: `<span>${num ? `<b>${esc(num)}</b> ` : ''}${esc(txt)}</span><i></i>`});
// aeródromos a menos de 25 NM del avión (se rehacen al moverse 5 NM)
function pintaCampos(s) {
  if (!listo || (camposEn && nm(camposEn, s) < 5)) return;
  camposEn = {lat: s.lat, lon: s.lon};
  for (const m of campos) m.remove();
  const ids = new Set((CV().guia.ruta?.pts || []).map(p => p.id));
  cerca = (CV().all || []).filter(a => !ids.has(a.id) && CV().catOf(a) !== 'heli' && Math.abs(a.lat - s.lat) < 0.5 && Math.abs(a.lon - s.lon) < 0.65 && nm(a, s) < 25).slice(0, 60);
  campos = cerca.map(a => new ml.Marker({element: etiqueta('', a.icao || CV().nombreCorto?.(a, 14) || a.n, 'svcampo'), anchor: 'bottom'}).setLngLat([a.lon, a.lat]).addTo(mapa));
}
// Los carteles de los campos, sin estorbar: más tenues cuanto más lejos está el campo y cuanto más bajo vas; por debajo de 300 ft, en la final y
// en tierra, ninguno (lo que hay que ver es la pista)
function despeja(s) {
  if (!listo || !camP) return;
  const h = (camP.alt - (mapa.queryTerrainElevation?.([s.lon, s.lat]) ?? 0)) / 0.3048, k = s.suelo || limpia || h < 300 ? 0 : Math.min(1, 0.25 + 0.75 * (h - 300) / 1200);
  campos.forEach((m, i) => { const d = nm(cerca[i], s), o = (k * Math.max(0.35, 1 - d / 22)).toFixed(2), e = m.getElement(), sp = e.firstElementChild; if (e.dataset.o !== o) { e.dataset.o = o; e.style.visibility = o < 0.08 ? 'hidden' : ''; sp.style.opacity = o; e.lastElementChild.style.opacity = o; } });
}
// la cámara en el avión: posición, altitud, rumbo, cabeceo y alabeo (mirando unos grados por debajo del horizonte, como por encima del morro)
// (con turbulencia, la cámara se sacude: alabeo, cabeceo, rumbo y altitud)
// Mirando al horizonte, MapLibre pone el centro del mapa a 10 km fijos, y de esa distancia salen el detalle del suelo y lo más cerca que se
// ve (el «plano cercano»). Además, sube la cámara para que ese plano no toque el terreno: con 10 km, a más de 100 m del suelo (y a 400 en una
// ventana pequeña), así que en la final y rodando se veía todo desde mucho más arriba. Aquí ese centro se acerca por la misma línea de mira
// lo justo para que, a la altura a la que se va, el plano cercano quede por encima del suelo
function acerca(c, s, alt, h) {
  const G = Math.PI / 180, k = Math.cos(s.lat * G) * 111320, ce = c.center, la = ce.lat ?? ce[1], lo = ce.lng ?? ce[0], box = mapa.getContainer();
  const t = Math.tan(mapa.getVerticalFieldOfView() / 2 * G), b = (c.roll || 0) * G, asp = box.clientWidth / Math.max(1, box.clientHeight);
  const cae = t * (Math.abs(Math.cos(b)) + asp * Math.abs(Math.sin(b))) + Math.max(0, Math.cos(c.pitch * G));   // lo que baja la esquina de ese plano, por metro de distancia
  const D = Math.max(20, 0.7 * h * 25 / (t * cae));
  const a = Math.hypot((lo - s.lon) * k, (la - s.lat) * 111320, c.elevation - alt), f = Math.max(D / a, 2 ** (c.zoom - 24.9));   // (MapLibre falla por encima de zoom 25)
 
  if (!(f < 1) || !Number.isFinite(f)) return;
  c.center = [s.lon + (lo - s.lon) * f, s.lat + (la - s.lat) * f]; c.elevation = alt + (c.elevation - alt) * f; c.zoom -= Math.log2(f);
}
const OJOS = 1.5;   // los ojos del piloto, sentado en un ultraligero (m)
let campoV = null, campoT = 0, desf = 0, desfT = 0, camAlt = null, camP = null;
function camara(s, ya, dur = 1000) {
  if (!listo || !s) return;
  const T = s.turb || {};
  const bank = s.alab ?? (s.tas > 5 ? Math.atan(s.tas * 0.51444 * s.rot * Math.PI / 180 / 9.81) * 180 / Math.PI : 0) + (T.bank || 0);
  const pitch = s.cabe ?? (s.tas > 5 ? Math.atan2(s.vs, s.tas * 101.27) * 180 / Math.PI : 0) + (T.pitch || 0);
  const suelo = mapa.queryTerrainElevation?.([s.lon, s.lat]) ?? 0;
  // El relieve de la vista y la elevación publicada del campo no casan al metro (10 o 20 m de diferencia son normales): en tierra
  // parecía que seguías volando. En el simulador, cerca del campo la altura se cuenta desde el suelo que se ve: del todo por
  // debajo de 300 ft y cada vez menos hasta 1500 ft
  let q = 0;
  if (!s.real) {
    if (Date.now() - campoT > 1000) { campoT = Date.now(); campoV = CV().simCircuito?.()?.campo || CV().campoCerca?.(s, 4); }
    const ec = CV().elevDe(campoV); if (ec != null && suelo) q = (suelo - ec) * Math.max(0, Math.min(1, (1500 - (s.alt - ec * 3.28084)) / 1200));
  }
  if (ya || desfT === 0) desf = q; else desf += (q - desf) * (1 - Math.exp(-(Date.now() - desfT) / 700)); desfT = Date.now();
  const alt = s.suelo ? (suelo || s.alt * 0.3048) + OJOS : Math.max((s.alt + (T.alt || 0)) * 0.3048 + desf + OJOS, (suelo || 0) + OJOS);
  camAlt = alt;
  try {
    // con los instrumentos encima, la cámara mira donde apunta el morro (el centro del PFD): el horizonte y la escala
    // de cabeceo del PFD coinciden con el terreno; sin ellos, unos grados por debajo del horizonte
    // (nunca a 90° justos: con el centro del mapa a la misma altura que la cámara, MapLibre divide 0 entre 0 y pierde el fotograma)
    let mira = Math.max(10, Math.min(125, (svsOn ? 90 : 86) + pitch)); if (Math.abs(mira - 90) < 0.01) mira = 89.99;
    const c = mapa.calculateCameraOptionsFromCameraLngLatAltRotation([s.lon, s.lat], alt, (s.hdg + (T.hdg || 0) + 360) % 360, mira, bank);
    camP = {lat: s.lat, lon: s.lon, alt, ft: s.alt, hdg: c.bearing, cab: c.pitch - 90, bank, desf};
    acerca(c, s, alt, Math.max(OJOS, alt - (suelo || 0)));
    if (ya) mapa.jumpTo(c); else mapa.easeTo({...c, duration: dur, easing: t => t});
    if (ya) { nCam++; pend ||= performance.now(); }
  } catch (e) { fallaPieza('la cámara', e); }      // (posición fuera de lo que la cámara admite)
}
// visión sintética: los instrumentos (los de los relojes: PFD o los seis clásicos) van encima de la vista, sin fondo,
// y arriba la navegación (la barra del GPS y el estado de la ruta, que pone ahí la ventana del simulador).
// «Cabina» (planta): además, junto a la vista, el mapa en planta y el perfil vertical
let svsOn = false;
function ponCabina() {
  const v = !el.hidden && !el.classList.contains('min'), b = el.querySelector('.svcabb');   // minimizada, los relojes vuelven a su panel
  b.setAttribute('aria-pressed', String(cabina()));
  el.classList.toggle('cab', v);
  el.classList.toggle('mfd', cabina());
  if (v) { CV().relojes?.presta(el.querySelector('.svover')); CV().relojes?.svs(true); CV().relojes?.modo(CV().relojes.digital ? 'digital' : 'clasico'); }
  else { CV().relojes?.svs(false); CV().relojes?.devuelve(); }
  svsOn = v; encSig = '';
  setTimeout(() => { encaja(); coloca(); mapas(); }, 60);
}
// coloca los instrumentos y la cámara para que casen: el PFD ocupa la vista bajo la franja de navegación (alto = 300
// unidades); su centro de actitud (200,120) es el punto al que mira la cámara, y el campo de visión se calcula para que un
// grado de cabeceo mida en la vista lo mismo que en la escala del PFD
let encSig = '';
// zoom: con los botones + y −, la rueda o pellizcando con dos dedos, como el mapa y el perfil. El PFD estira su escala de cabeceo y la vista
// estrecha el campo de visión a la par (relojes.js), para que el horizonte siga encima del horizonte de verdad
function zoomA(z) {
  const R = CV().relojes; if (!R?.zoom) return;
  const antes = R.zs, ahora = R.zoom(z);
  if (ahora !== antes) { encSig = ''; encaja(); CV().log?.('vista', `zoom ${ahora}`); }
  pintaZoom();
}
function pintaZoom() {
  const R = CV().relojes, v = el?.querySelector('.svzv'); if (!v || !R) return;
  v.textContent = R.zs > 1 ? `×${R.zs.toLocaleString('es-ES', {maximumFractionDigits: 1})}` : '';
  el.querySelector('[data-z=mas]').disabled = R.zs >= R.zmax; el.querySelector('[data-z=menos]').disabled = R.zs <= R.zmin;
}
function zoomUI() {
  const box = el.querySelector('.svbox'), zm = el.querySelector('.svzm');
  for (const b of zm.querySelectorAll('button')) { b.addEventListener('pointerdown', e => e.stopPropagation()); b.onclick = e => { e.stopPropagation(); const R = CV().relojes; zoomA(R.zs * (b.dataset.z === 'mas' ? 1.25 : 0.8)); }; }
  box.addEventListener('wheel', e => { if (e.ctrlKey && !e.deltaY) return; e.preventDefault(); const R = CV().relojes; zoomA(R.zs * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, {passive: false});
  const dedos = new Map(); let d0 = 0, z0 = 1;
  const dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  box.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; dedos.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (dedos.size === 2) { d0 = dist(); z0 = CV().relojes.zs; } });
  box.addEventListener('pointermove', e => { if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (dedos.size === 2 && d0 > 20) { e.preventDefault(); zoomA(z0 * dist() / d0); } });
  const fuera = e => { dedos.delete(e.pointerId); if (dedos.size < 2) d0 = 0; };
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(t, fuera);
  pintaZoom();
}
let navK = '', navT = 0;
const dNav = () => (CV().rutaActiva?.() ?? 'x');
function encaja() {
  if (!el || el.hidden || el.classList.contains('min')) return;
  const box = el.querySelector('.svbox'), W = box.clientWidth, H = box.clientHeight, mapEl = el.querySelector('.svmap');
  if (!W || !H) return;
  // las franjas de la navegación: arriba (estado de la ruta y datos) y abajo (botones)
  const nav = el.querySelector('.svnav'), over = el.querySelector('.svover'), r0 = box.getBoundingClientRect();
  // manda la vista: si las franjas pasan de una quinta parte del alto, la navegación se encoge por grados (data-n, de 0 a 4) hasta que caben
  let b = 0, bb = 0;
  const mide = () => {
    b = bb = 0;
    for (const n of nav.querySelectorAll(':scope > .rutaest, .ginfo')) { const r = n.getBoundingClientRect(); if (r.height) b = Math.max(b, r.bottom - r0.top); }
    const g = nav.querySelector('.gacc'), r = g?.getBoundingClientRect(); if (r?.height) bb = r0.bottom - r.top;
  };
  if (svsOn && nav.childElementCount) {
    mide();
    const lim = Math.max(0.2 * H, 46), k = `${W}|${H}|${nav.querySelectorAll('button').length}|${dNav()}`, n0 = +nav.dataset.n || 0;
    if (k !== navK || b + bb > lim && n0 < 4 || n0 && Date.now() - navT > 10e3) {
      navK = k; navT = Date.now();
      for (let n = 0; n < 5; n++) { nav.dataset.n = n; mide(); if (b + bb <= lim) break; }
    }
  }
  nav.style.setProperty('--t', b + 'px'); nav.style.setProperty('--b', bb + 'px');
  const dig = !!CV().relojes?.digital;
  const zs = CV().relojes?.zs || 1;
  let yc = H / 2, f = zs * (H / 2) / Math.tan(18.4 * Math.PI / 180);   // sin instrumentos: el campo de visión de siempre (por el zoom)
  if (svsOn && dig) {
    // más alta que ancha (teléfono en vertical): el PFD crece hacia abajo hasta el pie de la vista
    const u = Math.min((H - b - bb) / 300, W / 400), hv = Math.max(300, (H - b - bb) / u);
    over.style.top = b + 'px'; over.style.height = (hv * u) + 'px'; over.style.bottom = '';
    CV().relojes?.encaja(W / u, hv);
    // el mando, abajo a la derecha: junto a la cinta de altitud y por encima de la franja del rumbo
    box.style.setProperty('--pu', u.toFixed(3)); box.style.setProperty('--pb', (H - b - hv * u).toFixed(1) + 'px');
    yc = b + 120 * u; f = (CV().relojes?.pk || 6) * u * 180 / Math.PI;
  } else if (svsOn) {
    // los seis relojes, en una fila al pie de la vista (como el panel bajo el parabrisas)
    over.style.top = ''; over.style.height = ''; over.style.bottom = '0';
    over.style.bottom = bb + 'px';
    const g = over.offsetHeight || Math.min(W / 6, H * 0.3);
    yc = b + 0.42 * (H - g - b - bb); f = zs * (H - g - b - bb) / 2 / Math.tan(22 * Math.PI / 180);
  }
  const hm = 2 * Math.max(yc, H - yc), top = yc - hm / 2, fov = 2 * Math.atan(hm / 2 / f) * 180 / Math.PI;
  const sig = `${W}|${H}|${b}|${bb}|${dig}|${svsOn}|${hm.toFixed(0)}|${!!mapa}|${zs}`;
  if (sig === encSig) return;
  encSig = sig;
  mapEl.style.top = top.toFixed(1) + 'px'; mapEl.style.height = hm.toFixed(1) + 'px';
  if (mapa) { mapa.resize(); mapa.setVerticalFieldOfView(Math.max(10, Math.min(110, fov))); }
}
// «Planta»: el mapa espejo del principal (espejo.js) y el perfil vertical pequeño (el mismo de la pantalla principal,
// perfil.js), metidos en la columna de mapas; los dos con su zoom y su desplazamiento
const mfdVisible = () => !!el && !el.hidden && !el.classList.contains('min') && cabina();
function mapas() {
  if (!mfdVisible()) return;
  CV().espejo?.monta(el.querySelector('.svmapas'));
  CV().espejo?.tick();
  CV().perfil?.mini?.();
}
// satélite (ortofoto PNOA) o mapa (OpenStreetMap)
function capa() {
  const v = sat(), b = el.querySelector('.svcapa');
  b.innerHTML = v ? '🛰<span class="bt"> Satélite</span>' : '🗺<span class="bt"> Mapa</span>'; b.setAttribute('aria-pressed', String(v));
  el.querySelector('.svfuente').textContent = NOTA[v ? 'sat' : 'mapa'];
  el.querySelector('.svatr').textContent = v ? '© IGN · PNOA · IGN-F · EOX' : '© OpenStreetMap';
  if (!listo) return;
  mapa.setLayoutProperty('pnoa', 'visibility', v ? 'visible' : 'none');
  mapa.setLayoutProperty('osm', 'visibility', v ? 'none' : 'visible');
  mapa.setPaintProperty('sombra', 'hillshade-exaggeration', v ? 0.12 : 0.35);
}
function hud(s0) {
  const T = s0.turb, s = T ? {...s0, tas: Math.max(0, s0.tas + T.ias), alt: s0.alt + T.alt, vs: s0.vs + T.vs, hdg: (s0.hdg + T.hdg + 360) % 360} : s0;
  const t = (sel, v) => { const n = el.querySelector(sel); if (n && n.textContent !== v) n.textContent = v; };
  const ias = s.real ? s.pito ? s.ias : s.gs : s.tas / (1 + 0.02 * Math.max(0, s.alt) / 1000);   // (vuelo real: velocidad GPS)
  t('.h-hdg', p3(s.hdg)); t('.h-ias', String(CV().uv.v(ias))); t('.h-uv', CV().uv.u); t('.h-alt', Math.round(s.alt).toLocaleString('es-ES', {useGrouping: 'always'}));
  t('.h-vs', `${s.vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(s.vs / 10) * 10)} ft/min`);
  t('.h-wp', s.crs != null && s.to ? `→ ${s.to.nombre} · ${p3(s.crs)}° · ${s.to.nm.toFixed(1).replace('.', ',')} NM` : '');
  t('.tsum', `${CV().uv.txt(ias)} · ${Math.round(s.alt).toLocaleString('es-ES', {useGrouping: 'always'})} ft · ${p3(s.hdg)}°`);
}
function coloca() {
  if (!el || el.hidden) return;
  if (el.parentElement?.closest('.simwin')) { el.style.bottom = ''; el.style.left = ''; return; }   // dentro de la ventana del simulador
  if (el.classList.contains('full')) { el.style.bottom = ''; el.style.left = ''; return; }
  const m = CV().map.getContainer().getBoundingClientRect(), mp = document.querySelector('.miniperfil:not([hidden]):not(.enpanel):not(.enemb):not(.oculto)');
  let b = 18, l = 10;
  const rel = document.querySelector('.relpanel:not([hidden]):not(.oculto)');
  if (rel && innerWidth >= 1000) l = rel.getBoundingClientRect().right - m.left + 10;
  else if (mp) { const r = mp.getBoundingClientRect(); if (r.height && r.left < m.left + l + el.offsetWidth) b = m.bottom - r.top + 8; }
  el.style.bottom = b + 'px'; el.style.left = l + 'px';
}
function muestra(v) {
  const s = CV().vueloEstado?.();
  if (v && s && !el) crea();
  if (!el) return;
  el.hidden = !(v && s);
  ponCabina();
  rotulos(s);
  if (!el.hidden) { coloca(); arranca(); tick(s); CV().soloPanel?.(el); if (innerWidth < 700) CV().simPliega?.(true); encSig = ''; setTimeout(encaja, 60); }
}
// lo llama el simulador en cada paso (s) y al salir (null); la cámara y el visor se mueven 4 veces por segundo con el
// estado suavizado (y la turbulencia, si la hay)
// la cámara se coloca en cada fotograma de la pantalla (hasta ~40 por segundo) con jumpTo: sin animaciones que se
// pisen unas a otras (que hacían que la imagen pareciera ir y volver); el visor y los mapas pequeños, 4 veces por segundo
let bucle = null, tCam = 0, tHud = 0;
const suave = () => {
  if (!el || el.hidden || CV().enFondo || el.classList.contains('min')) return;
  if (/planta|perfil/.test(CV().modos?.soloK || '')) return;            // con el mapa o el perfil a pantalla completa, la vista 3D descansa
  const ahora = performance.now(); if (ahora - tCam < (CV().grafica?.n.ms ?? 24)) return;
  const s = CV().simSuave?.(); if (!s) return;
  tCam = ahora; const caja = el.querySelector('.svbox');
  if (listo) { pieza('los gráficos', () => CV().grafica?.cuadro(mapa, caja)); pieza('la luz del sol', () => CV().sol?.cuadro(mapa, s)); pieza('las nubes', () => CV().nubes?.cuadro(mapa, caja, s)); }
  pieza('la cámara', () => camara(s, true));
  if (listo) { pieza('los espacios aéreos', () => CV().espacios3d?.cuadro(mapa, camP, s)); pieza('las curvas de nivel', () => pintaCurvas(camP)); pieza('los buitres', () => CV().buitres3d?.cuadro(mapa, camP, s)); pieza('la manga de viento', () => CV().manga3d?.cuadro(mapa, camP, s)); pieza('el tráfico', () => CV().trafSim?.cuadro(mapa, caja, camP)); }
  if (svsOn) pieza('los instrumentos', () => CV().relojes?.pinta(s));   // los instrumentos, en el mismo fotograma que el terreno (si no, la escala de cabeceo «baila»)
  if (ahora - tHud < 250) return;
  tHud = ahora; hud(s);
};
// Un fallo en una pieza no puede parar la imagen: se apunta, se dice una vez y lo demás sigue. (Antes, un solo error cortaba este bucle para siempre: la vista se quedaba quieta y el avión seguía volando)
const rotas = new Map();
function fallaPieza(n, e) {
  const q = rotas.get(n) || {n: 0, t: 0}; q.n++; rotas.set(n, q); const y = Date.now(); if (y - q.t < 30e3) return; q.t = y; CV().log?.('vista 3D', `falla ${n} (van ${q.n}): ${e?.message || e}${e?.stack ? ` [${String(e.stack).split('\n').slice(1, 4).map(l => l.trim().replace(/https?:\S*\//, '')).join(' < ')}]` : ''}`, 2);
  if (!q.dicho && q.n >= 5) { q.dicho = true; CV().toast?.(`En la vista 3D no se puede pintar: ${n}. Lo demás sigue.`, 6000); }
}
const pieza = (n, f) => { try { f(); } catch (e) { fallaPieza(n, e); } };
const fotograma = () => { if (!bucle) return; bucle = requestAnimationFrame(fotograma); pieza('la vista', suave); };
// El vigía: si la cámara lleva 5 s pidiendo imagen y no se pinta ninguna (el motor del 3D atascado, o la gráfica perdida sin avisar), queda en la caja negra y la vista se monta de nuevo
let pend = 0, nCam = 0, nPin = 0, tVig = 0, nMon = 0;
function vigila() {
  const y = performance.now(); if (document.hidden || CV().enFondo || !listo) { pend = nCam = nPin = 0; tVig = y; return; }
  if (y - tVig > 30e3) { if (tVig && nCam) CV().log?.('vista 3D', `${(nPin / (y - tVig) * 1000).toFixed(1).replace('.', ',')} imágenes por segundo`, nPin ? 0 : 1); tVig = y; nCam = nPin = 0; }
  const perdida = mapa.getCanvas()?.getContext('webgl2')?.isContextLost?.(); if (!perdida && !(pend && y - pend > 5000 && nCam > 10)) return;
  nMon++; CV().log?.('vista 3D', `la imagen se ha quedado parada ${perdida ? '(gráfica perdida)' : `${Math.round((y - pend) / 1000)} s`}: se monta de nuevo (${nMon})`, 2); pend = 0; listo = false; if (nMon > 1) CV().grafica?.perdida(); reintenta();
}
function tick(s) {
  if (!s) { if (el) { el.hidden = true; el.classList.remove('full'); } svsOn = false; CV().relojes?.svs(false); CV().relojes?.devuelve(); cancelAnimationFrame(bucle); bucle = null; return; }
  if (!on()) { if (el && !el.hidden && s.real) el.hidden = true; return; }
  rotulos(s);
  if (!el || el.hidden) return muestra(true);
  if (!mapa && !abriendo && seVe()) arranca();      // (se desmontó mientras no se veía: vuelve a montarse al verse)
  if (!bucle) bucle = requestAnimationFrame(fotograma);
  if (el.classList.contains('min')) return;
  vigila(); pieza('la ruta', () => { pintaRuta(); senda(CV().simSuave?.() || s); }); pieza('los campos', () => { pintaCampos(s); despeja(s); }); coloca(); encaja(); pieza('los mapas', mapas);   // (la franja de navegación cambia de alto)
}
function alterna() { const v = !on(); if (esReal()) realOn = v; else localStorage.setItem(KEY, v ? '1' : '0'); muestra(v); return v; }
// simulador o vuelo real: el rótulo de la ventana, el del anemómetro y la nota de abajo lo dicen
let realPint = null;
function rotulos(s) {
  const r = !!s?.real; if (!el || r === realPint) return; realPint = r;
  el.classList.toggle('real', r);
  el.querySelector('.rsim').textContent = r ? 'GPS · DATOS REALES' : 'SIMULADOR · entrenamiento';
  el.querySelector('.h-iasl').textContent = r ? 'GS·GPS' : 'IAS';
  el.querySelector('.svqueda').textContent = r ? 'Vuelo real con el GPS del teléfono: la velocidad es la del GPS sobre el suelo (no la del pitot) y la altitud, la del GPS; alabeo y cabeceo se estiman con el viraje y el régimen.' : 'Solo en el simulador.';
}
// para la ventana del simulador: modo cabina sí o no, pantalla completa, satélite y reajustar el tamaño
const ponCab = v => { localStorage.setItem(BKEY, v ? '1' : '0'); if (el) ponCabina(); };
const grande = v => { if (!el) return; el.classList.toggle('full', v); setTimeout(encaja, 60); };
const satelite = () => { localStorage.setItem(CKEY, sat() ? 'mapa' : 'sat'); if (el) capa(); return sat(); };
CV().vista = {PNOA, orto, ortoDe, alto: (lat, lon) => { try { return listo ? mapa.queryTerrainElevation?.([lon, lat]) ?? null : null; } catch { return null; } /* (relieve aún sin cargar: no se sabe la altura) */ }, tick, alterna, cam: () => camAlt, get mapa() { return mapa; }, cabina: ponCab, grande, satelite, get sat() { return sat(); }, get el() { return el; }, get nav() { return el?.querySelector('.svnav'); }, perfilSlot: () => mfdVisible() ? el.querySelector('.svpslot') : null, apSlot: () => { const q = el?.querySelector('.svapslot'), sw = CV().simwin?.el, si = !!q && mfdVisible() && innerWidth >= 1100 && innerHeight >= 760 && !!sw?.classList.contains('full') && !/\bsolo-/.test(sw.className); if (q && q.hidden !== !si) q.hidden = !si; return si ? q : null; }, /* (v2.87: en pantallas grandes, el Auto-Pilot tiene su hueco fijo bajo el perfil) */ encaja: () => { encSig = ''; setTimeout(encaja, 30); }, ajusta: () => { encSig = ''; setTimeout(encaja, 60); }, get on() { return on(); }, get _mapa() { return mapa; }};
CV().map.on('resize', coloca);
}
