{
// Rutas VFR de ENAIRE (servicio INSIGNIA): tramos de entrada y salida, circuitos y pasillos visuales.
// Líneas verdes; con zoom, su nombre, rumbo magnético y altitud. No capturan clics (no tapan los aeródromos);
// al pasar el ratón cerca se ve su información.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const KEY = 'pistalibre-rutasvfr';
const pane = CV().map.createPane('rutasvfr'); pane.style.zIndex = 378; pane.style.pointerEvents = 'none';
const lpane = CV().map.createPane('rutasvfrlbl'); lpane.style.zIndex = 379; lpane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'rutasvfr', padding: 0.3});
let data = null, loading = null, layer = null, labels = null;
let on = localStorage.getItem(KEY) !== '0';          // activada por defecto

const deg = v => v != null ? `${String(Math.round(v) % 360).padStart(3, '0')}°` : '';
const desc = it => `<b>Ruta VFR ${esc(it.n || '')}</b>${it.dir === 'F' ? ' (un solo sentido)' : ''}${it.rm != null ? ` · ${deg(it.rm)}${it.rr != null ? `/${deg(it.rr)}` : ''} mag.` : ''}${it.alt ? ` · ${esc(it.alt)}` : ''}${it.r ? `<br><small>${esc(it.r)}</small>` : ''}`;

function load() {
  return loading = loading || fetch('data/rutasvfr.json').then(r => r.ok ? r.json() : null).catch(() => null) /* (lo dice el toast de abajo) */.then(d => {
    if (!d) { loading = null; CV().toast('No se pudieron cargar las rutas VFR.'); return null; }
    for (const it of d.items) {
      let a = 90, b = 180, c = -90, e = -180;
      for (const [y, x] of it.p) { a = Math.min(a, y); c = Math.max(c, y); b = Math.min(b, x); e = Math.max(e, x); }
      it.bb = [a, b, c, e];
    }
    return data = d;
  });
}
async function draw() {
  layer?.remove(); labels?.remove(); layer = labels = null;
  btn();
  if (!on) return;
  if (!data && !(await load())) return;
  if (!on) return;
  layer = L.layerGroup(data.items.map(it => L.polyline(it.p, {renderer: rend, pane: 'rutasvfr', interactive: false,
    color: '#15803d', weight: 2.5, opacity: 0.9, dashArray: it.dir === 'F' ? '8 5' : null}))).addTo(CV().map);
  labels = L.layerGroup(data.items.filter(it => it.n || it.alt).map(it => {
    const m = it.p[it.p.length >> 1], m2 = it.p.length === 2 ? [(it.p[0][0] + it.p[1][0]) / 2, (it.p[0][1] + it.p[1][1]) / 2] : m;
    return L.marker(m2, {pane: 'rutasvfrlbl', interactive: false, keyboard: false,
      icon: L.divIcon({className: 'rvfrlbl', html: `<span>${esc(it.n || '')}${it.alt ? ` ${esc(it.alt.replace(/^crucero /, ''))}` : ''}</span>`, iconSize: [0, 0]})});
  }));
  zoom();
}
function zoom() { if (!labels) return; const z = CV().map.getZoom() >= 10; if (z && !CV().map.hasLayer(labels)) labels.addTo(CV().map); if (!z) labels.remove(); }
CV().map.on('zoomend', zoom);

// distancia en píxeles de un punto a un segmento
function segPx(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function near(ll, px = 7, map = CV().map) {      // (map: el mapa en el que se ha tocado: el margen del dedo depende de su zoom)
  if (!on || !data) return [];
  const p = map.latLngToContainerPoint(ll), m = px * 156543 / 2 ** map.getZoom() / 111000;   // px → grados (aprox.)
  return data.items.filter(it => ll.lat >= it.bb[0] - m && ll.lat <= it.bb[2] + m && ll.lng >= it.bb[1] - m * 1.4 && ll.lng <= it.bb[3] + m * 1.4)
    .filter(it => it.p.some((q, i) => i && segPx(p, map.latLngToContainerPoint(it.p[i - 1]), map.latLngToContainerPoint(q)) <= px));
}
const hoverAt = ll => { const h = near(ll); return h.length ? h.slice(0, 3).map(desc).join('<br>') : null; };

function btn() {
  const b = document.getElementById('rvfr');
  if (b) b.setAttribute('aria-pressed', on);
}
document.getElementById('rvfr')?.addEventListener('click', () => { on = !on; localStorage.setItem(KEY, on ? '1' : '0'); draw(); });
CV().rutasVfr = {load, desc, hoverAt, at: (ll, mapa) => { const h = near(ll, 10, mapa); return h.length ? `<div class="espat"><b>Rutas VFR (ENAIRE)</b><p>${h.map(desc).join('<br>')}</p></div>` : null; }};
draw();
}
