{
// La planta de la ventana del simulador: un mapa pequeño que repite EN DIRECTO lo que hay en el mapa principal (el fondo,
// los espacios aéreos, los campos y sus nombres, los techos, las rutas VFR, la ruta, el avión, el tráfico, la meteo…),
// con su propio zoom y desplazamiento. Sigue al avión hasta que lo mueves a mano (⌖ vuelve a seguirlo).
// No dibuja nada por su cuenta: copia cada capa del mapa principal y, una vez por segundo, le pasa los cambios
// (posición, forma, estilo, icono), así que todo lo que se añada al mapa principal sale también aquí.
const CV = () => window.CV;
const ZKEY = 'pistalibre-espejo-zoom';
let m = null, el = null, sigue = true, syncT = 0, propios = null;
// orientación: norte arriba, rumbo arriba (la trayectoria real) o ruta arriba (el rumbo del tramo activo de la ruta).
// Girada, el mapa es un cuadrado de lado la diagonal que gira bajo la ventana; los nombres se giran al revés para que se
// lean derechos, y el avión va abajo (más mapa por delante).
const OKEY = 'pistalibre-espejo-ori', ORI = {norte: ['N↑', 'norte arriba'], rumbo: ['TRK↑', 'rumbo arriba'], ruta: ['DTK↑', 'ruta arriba']};
let ori = ORI[localStorage.getItem(OKEY)] ? localStorage.getItem(OKEY) : 'norte', giro = 0, giroT = null, arrastre = null;
const clones = new Map(), rends = {};
// cada panel (capa de dibujo) con su propio lienzo, en el mismo orden que en el mapa principal
const rend = pane => rends[pane] = rends[pane] || L.canvas({pane, padding: 0.3});
function panes() {
  for (const [k, p] of Object.entries(CV().map.getPanes())) {
    if (m.getPane(k)) continue;
    const q = m.createPane(k); q.style.zIndex = p.style.zIndex; q.style.pointerEvents = 'none';
  }
}
// los rótulos de los tramos y las flechas de viento de la ruta dependen del zoom: la planta los calcula a su zoom
function rehace() {
  if (!m) return;
  propios?.remove(); propios = null;
  if (!m.getPane('rutalbl')) panes();
  const ms = CV().ruta?.porZoom?.(m) || [];
  if (ms.length) propios = L.layerGroup(ms).addTo(m);
}
function clona(l) {
  if (l.options.porZoom) return null;
  // el panel lo puede dar el lienzo (renderer) de la capa en vez de su opción «pane» (así va el mapa base sin conexión)
  const o = {...l.options, interactive: false}; const rp = l.options.renderer?.options?.pane; delete o.renderer;
  if (rp) o.pane = rp;
  if (o.pane && !m.getPane(o.pane)) panes();
  let c = null;
  if (l instanceof L.TileLayer.WMS) c = L.tileLayer.wms(l._url, {...o, ...l.wmsParams});
  else if (l instanceof L.TileLayer) c = l._url ? L.tileLayer(l._url, o) : null;
  else if (l instanceof L.ImageOverlay) c = l._url ? L.imageOverlay(l._url, l.getBounds(), o) : null;
  else if (l instanceof L.Circle) c = L.circle(l.getLatLng(), {...o, renderer: rend(o.pane || 'overlayPane')});
  else if (l instanceof L.CircleMarker) c = L.circleMarker(l.getLatLng(), {...o, renderer: rend(o.pane || 'overlayPane')});
  else if (l instanceof L.Polygon) c = L.polygon(l.getLatLngs(), {...o, renderer: rend(o.pane || 'overlayPane')});
  else if (l instanceof L.Polyline) c = L.polyline(l.getLatLngs(), {...o, renderer: rend(o.pane || 'overlayPane')});
  else if (l instanceof L.Marker) c = L.marker(l.getLatLng(), {...o, draggable: false, keyboard: false, autoPan: false, title: ''});
  if (!c) return null;
  const t = l.getTooltip?.();
  if (t && t.options.permanent && typeof t._content === 'string') c.bindTooltip(t._content, {...t.options, interactive: false});
  c._src = l._latlngs;
  return c;
}
function pasa(l, c) {
  if (arrastre && c === arrastre.c) return;     // el avión que estás arrastrando
  if (l.getLatLng && c.setLatLng && !(l instanceof L.ImageOverlay)) { const a = l.getLatLng(), b = c.getLatLng(); if (a && (a.lat !== b.lat || a.lng !== b.lng)) c.setLatLng(a); }
  else if (l._latlngs && c.setLatLngs && l._latlngs !== c._src) { c._src = l._latlngs; c.setLatLngs(l.getLatLngs()); }
  if (c.setRadius && l.getRadius && l.getRadius() !== c.getRadius()) c.setRadius(l.getRadius());
  if (c.setStyle && (l.options.color !== c.options.color || l.options.weight !== c.options.weight || l.options.opacity !== c.options.opacity || l.options.fillColor !== c.options.fillColor))
    c.setStyle({color: l.options.color, weight: l.options.weight, opacity: l.options.opacity, fillColor: l.options.fillColor, fillOpacity: l.options.fillOpacity, dashArray: l.options.dashArray});
  if (l instanceof L.Marker) {
    if (l.options.icon !== c.options.icon) c.setIcon(l.options.icon);
    const e1 = l.getElement?.(), e2 = c.getElement?.();       // el avión gira dentro de su icono
    if (e1 && e2 && e1.innerHTML !== e2.innerHTML) e2.innerHTML = e1.innerHTML;
  }
  const lt = l.getTooltip?.(), ct = c.getTooltip?.();   // (el cartel del destino cambia: su viento)
  if (lt && ct && typeof lt._content === 'string' && lt._content !== ct._content) ct.setContent(lt._content);
  if (c.setOpacity && l.options.opacity !== c.options.opacity && l instanceof L.GridLayer) c.setOpacity(l.options.opacity);
}
function sync() {
  if (!m || !visible()) return;
  syncT = Date.now();
  const vivos = new Set(); let nuevos = false;
  CV().map.eachLayer(l => {
    vivos.add(l);
    if (!clones.has(l)) { if (l.options.porZoom) nuevos = true; const c = clona(l); clones.set(l, c); c?.addTo(m); return; }
    const c = clones.get(l); if (c) pasa(l, c);
  });
  for (const [l, c] of clones) if (!vivos.has(l)) { c?.remove(); clones.delete(l); }
  if (nuevos || (!propios && (CV().ruta?.pts?.length || 0) > 1)) rehace();   // la ruta o su viento han cambiado en el principal
}
const visible = () => !!el?.isConnected && el.offsetParent !== null;
function pintaSigue() { el?.querySelector('[data-e="sigue"]')?.setAttribute('aria-pressed', String(sigue)); }
function crea() {
  el = document.createElement('div');
  el.className = 'espejo nodrag';
  el.innerHTML = `<div class="esmap" role="img" aria-label="Mapa en planta: lo mismo que el mapa principal"></div>
    <div class="esbtns"><button type="button" data-e="mas" title="Acercar" aria-label="Acercar">+</button><button type="button" data-e="menos" title="Alejar" aria-label="Alejar">−</button><button type="button" data-e="sigue" aria-pressed="true" title="Seguir al avión (al mover el mapa a mano deja de seguirlo)" aria-label="Seguir al avión">⌖</button><button type="button" data-e="ori" class="esori" title="Orientación: norte arriba, rumbo arriba (tu trayectoria) o ruta arriba (el rumbo del tramo activo)">N↑</button></div>
    <span class="estit">Planta · norte arriba</span><span class="esn" hidden title="Norte"><i>▲</i>N</span><span class="esatr">© OpenStreetMap</span>`;
  m = L.map(el.querySelector('.esmap'), {zoomControl: false, attributionControl: false, zoomSnap: 0.5, zoomDelta: 0.5, wheelPxPerZoomLevel: 90,
    scrollWheelZoom: 'center', touchZoom: 'center', doubleClickZoom: 'center', keyboard: false, fadeAnimation: false, inertia: false, boxZoom: false});
  const g = CV().gpsPos, c = CV().map.getCenter();
  m.setView(g ? [g.lat, g.lon] : c, +localStorage.getItem(ZKEY) || 10);
  // la escala, fuera del mapa (que puede ir girado)
  const esc = L.control.scale({imperial: false, position: 'bottomleft'}).addTo(m), ec = esc.getContainer();
  ec.classList.add('esesc'); el.append(ec);
  panes();
  m.on('dragstart', () => { sigue = false; pintaSigue(); });
  m.on('zoomend', () => { localStorage.setItem(ZKEY, String(m.getZoom())); rehace(); });
  el.querySelector('.esbtns').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    if (b.dataset.e === 'mas') m.zoomIn(0.5); else if (b.dataset.e === 'menos') m.zoomOut(0.5);
    else if (b.dataset.e === 'ori') { const k = Object.keys(ORI); ponOri(k[(k.indexOf(ori) + 1) % k.length]); }
    else { sigue = true; pintaSigue(); centra(); }
  });
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  new ResizeObserver(() => { if (giroT) gira(true); else m.invalidateSize({pan: false}); }).observe(el);
  // arrastrar el avión (lo pone donde lo sueltes) o, con el mapa girado, desplazarlo (Leaflet no sabe de giros)
  el.addEventListener('pointerdown', e => {
    if (arrastre || e.button > 0 || e.target.closest('.esbtns')) return;   // (un segundo dedo es para el zoom)
    const avion = e.target.closest('.gpsplane.sim') && CV().simColoca ? clonAvion() : null;
    if (!avion && !giro) return;
    e.preventDefault(); e.stopPropagation();
    m.dragging.disable(); el.setPointerCapture(e.pointerId);
    arrastre = {c: avion, id: e.pointerId, x: e.clientX, y: e.clientY};
    if (avion) CV().simArrastra(true); else { sigue = false; pintaSigue(); }
  });
  el.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    if (arrastre.c) arrastre.c.setLatLng(aLatLng(e.clientX, e.clientY));
    else { const d = aMapa(e.clientX - arrastre.x, e.clientY - arrastre.y); m.panBy([-d.x, -d.y], {animate: false}); arrastre.x = e.clientX; arrastre.y = e.clientY; }
  });
  const suelta = e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const a = arrastre; arrastre = null;
    if (!giro) m.dragging.enable();
    if (a.c) { const q = aLatLng(e.clientX, e.clientY); CV().simColoca(q.lat, q.lng); sigue = true; pintaSigue(); centra(); }
  };
  el.addEventListener('pointerup', suelta); el.addEventListener('pointercancel', suelta);
  ponOri(ori);
  // las capas que se añaden o quitan en el mapa principal, enseguida (no hace falta esperar al segundo)
  let t = null; const pronto = () => { clearTimeout(t); t = setTimeout(sync, 150); };
  CV().map.on('layeradd layerremove', pronto);
}
// el avión del simulador en la planta (la copia del del mapa principal)
function clonAvion() { for (const [l, c] of clones) if (c && l.options.pane === 'gps' && l.options.draggable) return c; return null; }
// de la pantalla al mapa: el mapa va girado −giro, así que un vector de la pantalla se gira +giro para pasarlo al mapa
function aMapa(dx, dy) { const a = giro * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return L.point(dx * c - dy * s, dx * s + dy * c); }
function aLatLng(x, y) {
  const r = el.getBoundingClientRect(), v = aMapa(x - r.left - r.width / 2, y - r.top - r.height / 2), z = m.getSize();
  return m.containerPointToLatLng([z.x / 2 + v.x, z.y / 2 + v.y]);
}
// el ángulo que va arriba
function arriba() {
  if (ori === 'norte') return 0;
  const s = CV().simSuave?.() || CV().simEstado?.(), trk = s?.trk ?? s?.hdg ?? CV().gpsPos?.trk;
  if (ori === 'ruta') { const R = CV().ruta, leg = s ? s.leg : null; if (R?.pts?.length > 1) return R.course(Math.max(0, Math.min(R.pts.length - 2, leg ?? 0))); }
  return trk ?? 0;
}
function ponOri(k) {
  ori = k; localStorage.setItem(OKEY, k);
  const b = el.querySelector('.esori'); b.textContent = ORI[k][0]; b.setAttribute('aria-label', 'Orientación: ' + ORI[k][1]);
  el.querySelector('.estit').textContent = 'Planta · ' + ORI[k][1];
  clearInterval(giroT); giroT = null;
  if (k === 'norte') {
    giro = 0; el.classList.remove('rot');
    const e = el.querySelector('.esmap'); for (const p of ['left', 'top', 'width', 'height', 'transform']) e.style.removeProperty(p);
    el.querySelector('.esn').hidden = true;
    m.invalidateSize({pan: false}); m.dragging.enable(); centra();
  } else { el.classList.add('rot'); m.dragging.disable(); giroT = setInterval(() => gira(), 200); gira(true); }
}
// gira el mapa al rumbo (5 veces por segundo; el giro va suave con una transición) y sigue al avión
function gira(tam) {
  if (!m || !visible()) return;
  const e = el.querySelector('.esmap'), W = el.clientWidth, H = el.clientHeight, D = Math.ceil(Math.hypot(W, H));
  if (tam || Math.abs(parseFloat(e.style.width) - D) > 1) {
    for (const [p, v] of [['left', (W - D) / 2 + 'px'], ['top', (H - D) / 2 + 'px'], ['width', D + 'px'], ['height', D + 'px']]) e.style.setProperty(p, v, 'important');
    m.invalidateSize({pan: false});
  }
  const a = arriba(), d = ((a - giro) % 360 + 540) % 360 - 180;   // por el lado corto (sin dar la vuelta entera al pasar por el norte)
  giro += d;
  e.style.transform = `rotate(${(-giro).toFixed(2)}deg)`;
  el.style.setProperty('--contra', `${giro.toFixed(2)}deg`);
  const n = el.querySelector('.esn'); n.hidden = false; n.querySelector('i').style.rotate = `${(-giro).toFixed(1)}deg`;
  // los números y los nombres se giran al revés para leerse derechos, cada uno sobre su centro: Leaflet los coloca con
  // «transform» (translate3d) y el giro (la propiedad «rotate») se hace alrededor de «transform-origin», que hay que
  // llevar a donde ha quedado cada uno; si no, giraban alrededor de la esquina del mapa y salían lejos de la ruta
  const es = [...el.querySelectorAll('.leaflet-marker-icon:not(.gpsplane):not(.rlegl):not(.rvflecha),.leaflet-tooltip')];
  const os = es.map(x => { const q = /translate3d\(([-\d.]+)px, *([-\d.]+)px/.exec(x.style.transform); return q ? `${+q[1] + x.offsetWidth / 2}px ${+q[2] + x.offsetHeight / 2}px` : null; });
  es.forEach((x, i) => { if (os[i] && x.style.transformOrigin !== os[i]) x.style.transformOrigin = os[i]; });
  if (sigue && !arrastre) centra();
}
function centra() {
  const g = CV().gpsPos; if (!m || !g) return;
  if (!giro) return m.setView([g.lat, g.lon], m.getZoom(), {animate: false});
  // girado, el avión va abajo: el centro, un 22 % del alto por delante de él
  const a = giro * Math.PI / 180, p = m.latLngToContainerPoint([g.lat, g.lon]), k = el.clientHeight * 0.22;
  m.setView(m.containerPointToLatLng([p.x + Math.sin(a) * k, p.y - Math.cos(a) * k]), m.getZoom(), {animate: false});
}
// el sitio de la planta (lo pone la vista 3D en su columna de mapas)
function monta(host) {
  if (!el) crea();
  if (el.parentElement !== host) { host.prepend(el); setTimeout(() => { m.invalidateSize(); sync(); centra(); }, 30); }
}
// una vez por segundo (desde el simulador): copia los cambios y sigue al avión
function tick() {
  if (!visible()) return;
  if (Date.now() - syncT > 800) sync();
  if (sigue) centra();
}
CV().espejo = {monta, tick, get mapa() { return m; }};
}
