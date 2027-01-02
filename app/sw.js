// Funcionamiento sin conexión: app y datos en caché; teselas del mapa según se visitan.
const V = 'campos-es-v2135';
const SHELL = ['./', 'index.html', 'manual.html', 'novedades.html', 'proximas.html', 'style.css', 'v2.css', 'claro.js', 'aqui.js', 'senala.js', 'modos.js', 'circuito.js', 'navegacion.js', 'eje.js', 'salida.js', 'llegada.js', 'finsim.js', 'gafas.js', 'gafas.html', 'educativa.js', 'buzon.js', 'subecajas.js', 'piloto.js', 'cursillo.js', 'cursillos.js', 'primervuelo.js', 'estreno.js', 'mudanza.js', 'instalar.js', 'esquinas.js', 'registro.js', 'borrar.js', 'ajustes.js', 'escuela.js', 'leccion.js', 'camaras.js', 'data/camaras_campos.json', 'consulta.js', 'rotulos.js', 'carteles.js', 'aspas.js', 'lienzos.js', 'conexion.js', 'rutaoptima.js', 'ordenes.js', 'ordenesruta.js', 'ordenwin.js', 'revisaruta.js', 'a32.js', 's6.js', 'prevuelo.js', 'manuales.js', 'legislacion.js', 'redes.js', 'sensores.js', 'dynon.js', 'cajas.js', 'motorwin.js', 'motor/navegador/worker.js', 'motor/src/alternativas.js', 'motor/src/avion.js', 'motor/src/datos.js', 'motor/src/etapas.js', 'motor/src/geo.js', 'motor/src/magnetico.js', 'motor/src/motor.js', 'motor/src/opciones.js', 'motor/src/navegador.js', 'motor/src/puente.js', 'motor/src/sol.js', 'motor/src/terreno.js', 'motor/src/viento.js', 'app.js', 'divisor.js', 'unidades.js', 'iconos.js', 'voz.js', 'form.js', 'wxdec.js', 'hielo.js', 'meteo.js', 'cuando.js', 'techos.js', 'pide.js', 'ruta.js', 'puntos.js', 'trafsim.js', 'grafica.js', 'pista.js', 'planta.js', 'fotocampo.js', 'rutasim.js', 'sol.js', 'horasim.js', 'nubes.js', 'espacios3d.js', 'manga.js', 'planeo.js', 'listas.js', 'juntos.js', 'buitres3d.js', 'motor.js', 'vientos.js', 'perfil.js', 'rutasvfr.js', 'aeronaves.js', 'aerodinamica.js', 'altitud.js', 'lluvia.js', 'gps.js', 'notam.js', 'safesky.js', 'quemevean.js', 'rescate.js', 'trafico.js', 'meteomapa.js', 'campo.js', 'vientocapa.js', 'examen.js', 'caja.js', 'alternos.js', 'relojes.js', 'fichas.js', 'vista.js', 'maniobra.js', 'espejo.js', 'simwin.js', 'radio.js', 'radioesc.js', 'ptt.js', 'radioia.js', 'radiosim.js', 'rodaje.js', 'escucha.js', 'ayuda.js', 'manos.js', 'puentemcp.js', 'asistente.js', 'angel.js', 'aipilot.js', 'planificador.js', 'cielo3d.js', 'ruta3d.js', 'directo.js', 'prestaciones.js', 'autopiloto.js', 'planvuelo.js', 'espacios.js', 'vigia.js', 'peso.js', 'briefing.js', 'libro.js', 'vendor/jspdf.umd.min.js', 'data/obstaculos.json', 'data/espacios.json', 'data/puntos.json', 'data/puntos_com.json', 'data/rutasvfr.json', 'data/buitres_celdas.json', 'data/relieve_viento.json', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'data/aerodromos.json', 'data/provincias.json', 'data/fronteras.json', 'data/correcciones.json', 'data/osm.json', 'data/actividades.json', 'data/radioayudas.json', 'data/geoide.json', 'data/pistas_geo.json', 'data/rodaje.json', 'visitas.js',
  'vendor/leaflet.css',
  'vendor/leaflet.js',
  'lib/maplibre/maplibre-gl.css', 'lib/maplibre/maplibre-gl.js', 'lib/maplibre/maplibre-gl-worker.js'];
// La caché de teselas no crece sin fin: pasadas MAX_TESELAS se borran las más antiguas (las primeras que se guardaron).
// Francia (aerodromos_fr.json, osm_fr.json, provincias_fr.json) no va en SHELL a propósito: pesa y solo la usa quien la enciende;
// se guarda sola, por la regla de «red primero» de abajo, la primera vez que se abre con conexión.
const MAX_TESELAS = 4000;
let puestas = 0;
async function recorta(c) {
  const ks = await c.keys();
  for (const k of ks.slice(0, Math.max(0, ks.length - MAX_TESELAS))) await c.delete(k);
}
// El código (los .js y .css de la app) se pide con su versión, «?v=N», y no cambia dentro de ella: se guarda al instalar y se sirve de la caché, sin preguntar a la red.
// Con la red por delante, cada arranque hacía unas cien preguntas, una detrás de otra, y la app se veía a medio montar unos segundos.
const N = V.match(/\d+$/)[0], codigo = x => /^[\w-]+\.(js|css)$/.test(x) && x !== 'sw.js' ? `${x}?v=${N}` : x;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(x => new Request(codigo(x), {cache: 'no-cache'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'tiles' && k !== 'om').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === '127.0.0.1' && u.origin !== location.origin) return;   // el buzón de Claude (puentemcp.js): lo pide la página, que es la única a la que el navegador le puede preguntar si deja conectar con este ordenador
  if (u.pathname.endsWith('.apk') || u.pathname.endsWith('apk-version.json')) return;   // la APK no pasa por aquí (si no, la descarga se atasca)
  if (u.hostname.endsWith('tile.openstreetmap.org')) {          // teselas: caché primero
    e.respondWith(caches.open('tiles').then(async c => (await c.match(e.request)) ||
      fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()).then(() => ++puestas % 50 || recorta(c)); return r; })));
    return;
  }
  const red = () => fetch(e.request, u.origin === location.origin ? {cache: 'no-cache'} : {}).then(r => {                     // resto: red primero, caché si no hay red
    if (r.ok && (u.origin === location.origin || u.hostname === 'cdnjs.cloudflare.com')) caches.open(V).then(c => c.put(e.request, r.clone()));
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}));
  e.respondWith(u.origin === location.origin && u.search === `?v=${N}` ? caches.open(V).then(c => c.match(e.request)).then(r => r || red()) : red());
});
