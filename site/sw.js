// Funcionamiento sin conexión: app y datos en caché; teselas del mapa según se visitan.
const V = 'campos-es-v2006';
const SHELL = ['./', 'index.html', 'manual.html', 'novedades.html', 'style.css', 'v2.css', 'modos.js', 'app.js', 'unidades.js', 'iconos.js', 'voz.js', 'form.js', 'wxdec.js', 'meteo.js', 'cuando.js', 'techos.js', 'ruta.js', 'puntos.js', 'trafsim.js', 'grafica.js', 'pista.js', 'rutasim.js', 'sol.js', 'nubes.js', 'espacios3d.js', 'manga.js', 'planeo.js', 'listas.js', 'juntos.js', 'buitres3d.js', 'motor.js', 'vientos.js', 'perfil.js', 'rutasvfr.js', 'aeronaves.js', 'gps.js', 'notam.js', 'trafico.js', 'meteomapa.js', 'vuelos.js', 'alternos.js', 'relojes.js', 'fichas.js', 'vista.js', 'espejo.js', 'simwin.js', 'radio.js', 'radioesc.js', 'radioia.js', 'angel.js', 'aipilot.js', 'espacios.js', 'data/espacios.json', 'data/puntos.json', 'data/puntos_com.json', 'data/rutasvfr.json', 'data/buitres_celdas.json', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'data/aerodromos.json', 'data/provincias.json', 'data/correcciones.json', 'data/osm.json', 'data/actividades.json',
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
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'tiles' && k !== 'om').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.pathname.endsWith('.apk') || u.pathname.endsWith('apk-version.json')) return;   // la APK no pasa por aquí (si no, la descarga se atasca)
  if (u.hostname.endsWith('tile.openstreetmap.org')) {          // teselas: caché primero
    e.respondWith(caches.open('tiles').then(async c => (await c.match(e.request)) ||
      fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()).then(() => ++puestas % 50 || recorta(c)); return r; })));
    return;
  }
  e.respondWith(fetch(e.request, u.origin === location.origin ? {cache: 'no-cache'} : {}).then(r => {                     // resto: red primero, caché si no hay red
    if (r.ok && (u.origin === location.origin || u.hostname === 'cdnjs.cloudflare.com')) caches.open(V).then(c => c.put(e.request, r.clone()));
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
