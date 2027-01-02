{
// La planta de la ventana del simulador: un mapa pequeño que repite EN DIRECTO lo que hay en el mapa principal (el fondo,
// los espacios aéreos, los campos y sus nombres, los techos, las rutas VFR, la ruta, el avión, el tráfico, la meteo…),
// con su propio zoom y desplazamiento. Sigue al avión hasta que lo mueves a mano (⌖ vuelve a seguirlo).
// No dibuja nada por su cuenta: copia cada capa del mapa principal y, una vez por segundo, le pasa los cambios
// (posición, forma, estilo, icono), así que todo lo que se añada al mapa principal sale también aquí.
const CV = () => window.CV;
const ZKEY = 'pistalibre-espejo-zoom';
let m = null, el = null, sigue = true, syncT = 0, propios = null, delante = '';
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
  const ms = CV().guia.ruta?.porZoom?.(m) || [];
  if (ms.length) propios = L.layerGroup(ms).addTo(m);
}
function clona(l) {
  if (l.options.porZoom || l.options.nocabina) return null;
  if (l.options.pane && !m.getPane(l.options.pane)) panes();
  if (l.options.copia) return l.options.copia();      // (el radar de lluvia, que se dibuja solo)
  // el panel lo puede dar el lienzo (renderer) de la capa en vez de su opción «pane» (así va el mapa base sin conexión)
  const o = {...l.options, interactive: false}; const rp = l.options.renderer?.options?.pane; delete o.renderer;
  if (rp) o.pane = rp;
  if (o.pane && !m.getPane(o.pane)) panes();
  let c = null;
  if (l instanceof L.TileLayer.WMS) { const {crs, srs, width, height, ...q} = l.wmsParams; c = L.tileLayer.wms(l._url, {...o, ...q}); }
  else if (l instanceof L.TileLayer) c = l._url ? L.tileLayer(l._url, o) : null;
  else if (l instanceof L.ImageOverlay) c = l._url ? L.imageOverlay(l._url, l.getBounds(), o) : null;
  else if (l instanceof L.Circle) c = L.circle(l.getLatLng(), {...o, renderer: rend(o.pane || 'overlayPane')});
  else if (l instanceof L.CircleMarker) c = new l.constructor(l.getLatLng(), {...o, renderer: rend(o.pane || 'overlayPane')});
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
  if (l.wmsParams?.time && l.wmsParams.time !== c.wmsParams?.time) c.setParams({time: l.wmsParams.time});
  if (arrastre?.c === c) return;     // el avión que estás arrastrando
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
  const at = el.querySelector('.esatr'), ta = `© OpenStreetMap${CV().lluvia?.on ? ', EUMETNET OPERA, EUMETSAT' : ''}${CV().safesky?.rotulo() ? ` · ${CV().safesky.rotulo()}` : ''}${CV().quemevean?.rotulo() ? ` · ${CV().quemevean.rotulo()}` : ''}`; if (at.textContent !== ta) at.textContent = ta;
  const q = CV().ruta?.h?.cual; if (q !== delante) { delante = q; nuevos = true; }      // (qué ruta tiene delante el mapa: de eso depende si los puntos de la activa se copian o se ponen aquí)
  if (nuevos || (!propios && (CV().guia.ruta?.pts?.length || 0) > 1)) rehace();   // la ruta o su viento han cambiado en el principal
  meteo(); despeja();
}
// Lo que el mapa principal pinta en lienzos suyos (la Previsión VFR y el viento) no es una capa de Leaflet y no se puede copiar: se pinta aquí, al zoom de la planta (#111). Con un margen
// alrededor, y solo otra vez si cambian los datos, el zoom o se sale de lo pintado: volando, cada varios minutos
const laminas = new Map();
function meteo() {
  const C = CV().campo, V = CV().vientoCapa?.planta, b = m.getBounds(), z = m.getZoom(), Q = [...(C?.vivos || [])].map(c => [c.pane, c.v, P => C.lienzo(P, c.fn, 6)]); if (V) Q.push(['vientof', V.v, V.pinta]); if (b.getNorth() === b.getSouth()) return;
  for (const [k, v, pinta] of Q) {
    const a = laminas.get(k), s = `${v}|${z}`; if (a?.s === s && a.B.contains(b)) continue; if (!m.getPane(k)) panes();
    const t = performance.now(), B = b.pad(0.25), no = B.getNorthWest(), se = B.getSouthEast(), p = m.project(no, z), q = m.project(se, z), cv = pinta(C.proyDe(no, se, q.x - p.x, q.y - p.y)); a?.o.remove();
    laminas.set(k, {s, B, o: L.svgOverlay(cv, B, {pane: k, interactive: false}).addTo(m)}); const ms = performance.now() - t; if (ms > 120) CV().log('vuelo', `pintar ${k} en la planta ha tardado ${Math.round(ms)} ms`, 1);
  }
  for (const [k, a] of laminas) if (!Q.some(q => q[0] === k)) { a.o.remove(); laminas.delete(k); }
}
// Ningún rótulo encima de otro (#110). Tu avión, los puntos de la ruta y sus carteles no se tocan; después, las etiquetas del tráfico, por lo que te importan (trafico.js, planta()), que buscan
// hueco a la derecha, a la izquierda, arriba o abajo; y por último los nombres de los puntos y los campos, las rutas VFR y las cámaras. Lo que no cabe se queda sin letra, no sin dibujo (las
// cámaras, sí). Se mide lo que hay en la pantalla: vale igual con el mapa girado. Las marcas van en el elemento de fuera: pasa() repone el de dentro cada segundo, y los nombres parpadearían
function despeja() {
  const T = CV().trafico?.planta?.(m.getZoom()), A = []; if (T) for (const [l, c] of clones) { const i = T.get(l), e = i && c?.getElement?.(); if (!e) continue; e.classList.toggle('sobra', i.sobra); e.style.removeProperty('--et'); if (!i.sobra) A.push({i, e, s: e.querySelector('span')}); }
  const R = el.getBoundingClientRect(), P = [], ve = r => r.width > 0 && r.right > R.x && r.x < R.right && r.bottom > R.y && r.y < R.bottom, choca = r => P.some(q => r.x < q.right - 1 && r.right > q.x + 1 && r.y < q.bottom - 1 && r.bottom > q.y + 1);
  const cajas = s => [...el.querySelectorAll(s)].map(e => [e, e.getBoundingClientRect()]).filter(x => ve(x[1])), pon = [], va = (e, r) => { const no = choca(r); pon.push([e, no]); if (!no) P.push(r); };
  const fijo = cajas('.gpsplane,.rnum,.rlegl>span,.rhito>b,.rotra>span,.plarot>span'), N = cajas('.rnomtip'), K = ['.vfrpt>span', '.cnom>span', '.rvfrlbl>span', '.camico'].flatMap(cajas), E = A.map(x => x.s?.getBoundingClientRect());
  for (const [, r] of fijo) P.push(r); for (const [e, r] of N) if (!e.classList.contains('medio')) P.push(r); for (const [e, r] of N) if (e.classList.contains('medio')) va(e, r);
  for (const [x, r] of A.map((x, k) => [x, E[k]]).sort((a, b) => a[0].i.orden - b[0].i.orden)) {
    if (!r || !ve(r)) continue; if (!x.i.fija && !x.i.letra) { pon.push([x.e, true]); continue; }
    const q = [[0, 0], [-r.width - 26, 0], [0, -20], [0, 20], [-r.width - 26, -20], [-r.width - 26, 20]].map(([a, b]) => ({a, b, x: r.x + a, right: r.right + a, y: r.y + b, bottom: r.bottom + b})).find(c => c.x >= R.x && c.right <= R.right && !choca(c));
    pon.push([x.e, !q && !x.i.fija]); if (q || x.i.fija) P.push(q || r); if (q && (q.a || q.b)) x.e.style.setProperty('--et', `${q.a.toFixed(0)}px ${q.b}px`);
  }
  for (const [e, r] of K) va(e.matches('span') ? e.parentElement : e, r); for (const [e, no] of pon) e.classList.toggle('tapado', no);
}
document.addEventListener('campos', () => { for (const c of clones.values()) if (c?.options?.campo && c._map) { c._updateBounds(); c.redraw(); } });      // (han cambiado de círculo a pista, o al revés)
const visible = () => !!el?.isConnected && el.offsetParent !== null;
function pintaSigue() { el?.querySelector('[data-e="sigue"]')?.setAttribute('aria-pressed', String(sigue)); }
function crea() {
  el = document.createElement('div');
  el.className = 'espejo nodrag';
  el.innerHTML = `<div class="esmap" role="img" aria-label="Mapa en planta: lo mismo que el mapa principal"></div>
    <div class="esbtns"><button type="button" data-e="mas" title="Acercar el mapa en planta" aria-label="Acercar el mapa en planta">+</button><button type="button" data-e="menos" title="Alejar el mapa en planta" aria-label="Alejar el mapa en planta">−</button><button type="button" data-e="sigue" aria-pressed="true" title="Seguir al avión en el mapa en planta (al mover el mapa a mano deja de seguirlo)" aria-label="Seguir al avión en el mapa en planta">⌖</button><button type="button" data-e="ori" class="esori" title="Orientación: norte arriba, rumbo arriba (tu trayectoria) o ruta arriba (el rumbo del tramo activo). También se cambia tocando tu avión">N↑</button></div>
    <span class="estit">Planta · norte arriba</span><button type="button" class="esn" title="Dónde está el norte. Tócalo para cambiar lo que va arriba: el norte, tu rumbo o la ruta (también tocando tu avión)" aria-label="Norte: cambiar lo que va arriba"><i>▲</i>N</button><span class="esatr">© OpenStreetMap</span>`;
  m = L.map(el.querySelector('.esmap'), {zoomControl: false, attributionControl: false, zoomSnap: 0.5, zoomDelta: 0.5, wheelPxPerZoomLevel: 90,
    scrollWheelZoom: 'center', touchZoom: 'center', doubleClickZoom: 'center', keyboard: false, fadeAnimation: false, inertia: false, boxZoom: false});
  const g = CV().gpsPos, c = CV().map.getCenter();
  m.setView(g ? [g.lat, g.lon] : c, +localStorage.getItem(ZKEY) || 10);
  // la escala, fuera del mapa (que puede ir girado)
  const esc = L.control.scale({imperial: false, position: 'bottomleft'}).addTo(m), ec = esc.getContainer();
  ec.classList.add('esesc'); el.append(ec);
  panes(); CV().circuito?.capa(m);      // (el sentido del circuito de los campos que lo tienen: circuito.js)
  m.on('dragstart', () => { sigue = false; pintaSigue(); });
  m.on('zoomend', () => { localStorage.setItem(ZKEY, String(m.getZoom())); rehace(); if (visible()) { meteo(); despeja(); } });
  el.querySelector('.esbtns').addEventListener('click', e => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    if (b.dataset.e === 'mas') m.zoomIn(0.5); else if (b.dataset.e === 'menos') m.zoomOut(0.5);
    else if (b.dataset.e === 'ori') otraOri();
    else { sigue = true; pintaSigue(); centra(); }
  });
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  el.querySelector('.esn').addEventListener('click', e => { e.stopPropagation(); otraOri(); });      // (Agustín, 30/12/2026: el norte, siempre a la vista, cambia lo que va arriba, como tocar tu avión)
  new ResizeObserver(() => CV().divisor.calma('planta', () => { if (giroT) gira(true); else m.invalidateSize({pan: false}); })).observe(el);
  // el avión del simulador, a mano: se pone donde lo sueltes. Al acercarlo al borde, el mapa corre
  let borde = 0, tit = '', toque = null, girado = false;
  // tocar tu avión (sin moverlo) cambia lo que va arriba: el norte, tu rumbo o, si hay ruta, el tramo. (Va antes que cogeAvion: con el ratón, ese se queda el gesto)
  el.addEventListener('pointerdown', e => { const b = [...clones].find(([l, c]) => c && l.options.pane === 'avion' && c.getElement?.()?.classList.contains('gpsplane'))?.[1].getElement().getBoundingClientRect(); girado = false; toque = b && !toque && e.button <= 0 && !e.target.closest('.esbtns, .esn') && Math.hypot(b.x + b.width / 2 - e.clientX, b.y + b.height / 2 - e.clientY) < 30 ? {id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp} : null; }, true);
  el.addEventListener('pointermove', e => { if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 8) toque = null; }, true);
  el.addEventListener('pointercancel', () => { toque = null; }, true);
  el.addEventListener('pointerup', e => { const q = toque; toque = null; if (q?.id !== e.pointerId || e.timeStamp - q.t > 400) return; girado = true; setTimeout(otraOri); }, true);
  CV().cogeAvion(el, {
    donde: () => { const c = CV().simEstado?.() && !CV().simwin?.real ? clonAvion()?.getElement() : null, b = c?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; },
    coge: e => {
      const c = clonAvion(), b = c.getElement().getBoundingClientRect(), t = el.querySelector('.estit'); m.dragging.disable(); arrastre = {c, dx: b.x + b.width / 2 - e.clientX, dy: b.y + b.height / 2 - e.clientY, e}; CV().simArrastra(true); c.getElement().classList.add('cogido'); tit = t.textContent; t.textContent = 'Suelta el avión donde quieras';
      clearInterval(borde); borde = setInterval(() => { const a = arrastre?.e; if (!a) return; const q = el.getBoundingClientRect(), f = (v, lo, hi) => v < lo + 30 ? -14 : v > hi - 30 ? 14 : 0, x = f(a.clientX, q.left, q.right), y = f(a.clientY, q.top, q.bottom); if (x || y) { m.panBy(aMapa(x, y), {animate: false}); pon(); } }, 50);
    },
    mueve: e => { if (arrastre) { arrastre.e = e; pon(); } },
    suelta: (e, vale) => { const a = arrastre; clearInterval(borde); arrastre = null; if (!giro) m.dragging.enable(); a.c.getElement()?.classList.remove('cogido'); el.querySelector('.estit').textContent = tit; if (!vale || girado) { CV().simArrastra(false); return sync(); } a.e = e; const q = aLatLng(a.e.clientX + a.dx, a.e.clientY + a.dy); CV().log('vuelo', `avión movido a mano a ${q.lat.toFixed(4)},${q.lng.toFixed(4)}`); CV().simColoca(q.lat, q.lng); sigue = true; pintaSigue(); centra(); }
  });
  const pon = () => arrastre.c.setLatLng(aLatLng(arrastre.e.clientX + arrastre.dx, arrastre.e.clientY + arrastre.dy));
  // mantener pulsado: la ficha del campo o, si ahí no hay campo, los espacios aéreos y lo demás de ese punto, como en el mapa principal (el avión del simulador, si está ahí, manda)
  CV().mantener(el, {no: e => { const a = clonAvion()?.getElement(), b = a?.getBoundingClientRect(); return !!b && CV().simEstado?.() && !CV().simwin?.real && Math.hypot(b.x + b.width / 2 - e.clientX, b.y + b.height / 2 - e.clientY) < 30; },
    busca: (x, y, R) => { const p = m.latLngToContainerPoint(aLatLng(x, y)), T = CV().trafico?.planta?.(m.getZoom()); let b = R, o = null; for (const [l, c] of clones) if (c?._map && T?.get(l) && !T.get(l).sobra) { const d = m.latLngToContainerPoint(c.getLatLng()).distanceTo(p) - 2; if (d < b) { b = d; o = {abre: () => tarjeta(CV().trafico.ficha(l), c.getLatLng(), x, y)}; } } for (const c of clones.values()) { if (!c?.options?.campo || !c._map) continue; const q = m.latLngToContainerPoint(c.getLatLng()), d = c.lejos(p.x - q.x, p.y - q.y); if (d < b) { b = d; o = c.options.campo; } } return o || (editando() ? null : {abre: () => punto(aLatLng(x, y), x, y)}); }});
  el.addEventListener('pointerdown', e => { if (info && Date.now() - abierta > 400 && !e.target.closest('.esbtns, .esn')) cierraInfo(); }, true);
  // con el mapa girado, desplazarlo a mano (Leaflet no sabe de giros)
  el.addEventListener('pointerdown', e => {
    if (arrastre || e.button > 0 || e.target.closest('.esbtns, .esn')) return;   // (un segundo dedo es para el zoom)
    if (!giro) return;
    e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); arrastre = {id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY};
  });
  el.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return; if (!arrastre.va) { if (Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) < 6) return; arrastre.va = true; sigue = false; pintaSigue(); }      // (un toque o una pulsación no son un desplazamiento)
    const d = aMapa(e.clientX - arrastre.x, e.clientY - arrastre.y); m.panBy([-d.x, -d.y], {animate: false}); arrastre.x = e.clientX; arrastre.y = e.clientY;
  });
  const suelta = e => { if (arrastre && e.pointerId === arrastre.id) arrastre = null; };
  el.addEventListener('pointerup', suelta); el.addEventListener('pointercancel', suelta);
  ponOri(ori);
  // las capas que se añaden o quitan en el mapa principal, enseguida (no hace falta esperar al segundo)
  let t = null; const pronto = () => { clearTimeout(t); t = setTimeout(sync, 150); };
  CV().map.on('layeradd layerremove', pronto);
}
// Lo que hay en un punto: la misma información que da el mapa principal. Va en una tarjeta de la cabina y no en una ventana del mapa, porque la planta puede ser muy pequeña, gira y se mueve
// con el avión. El punto queda marcado; se cierra con la ✕, con Escape o tocando otra vez la planta. No para el vuelo
let info = null, marcaP = null; const editando = () => !!CV().edMapa?.();
function cierraInfo() { info?.remove(); marcaP?.remove(); info = marcaP = null; }
// (antes que el Escape de la pantalla completa, de modos.js: por eso va en window y se pone al cargar)
addEventListener('keydown', e => { if (e.key === 'Escape' && info && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopImmediatePropagation(); cierraInfo(); } }, true);
function punto(ll, x, y) {
  const h = CV().queHay(ll, m); if (!h) { cierraInfo(); return CV().toast('Aquí no hay ningún campo ni zona de las capas activas.'); } tarjeta(h, ll, x, y);
}
function tarjeta(h, ll, x, y) {
  cierraInfo();
  const caja = el.closest('.simwin') || document.body, r = caja.getBoundingClientRect(), pl = el.getBoundingClientRect(); marcaP = L.circleMarker(ll, {radius: 7, color: '#0b1526', weight: 2, fillColor: '#ffd400', fillOpacity: 0.9, interactive: false}).addTo(m);
  info = Object.assign(document.createElement('div'), {className: 'esinfo nodrag'}); info.setAttribute('role', 'dialog'); info.setAttribute('aria-label', 'Lo que hay en este punto'); info.innerHTML = `<button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button><div>${h}</div>`; caja.append(info);
  L.DomEvent.disableClickPropagation(info); L.DomEvent.disableScrollPropagation(info); info.querySelector('.v2x').onclick = cierraInfo;
  // encima del dedo si cabe; si no, debajo; y si tampoco, arriba del todo. Siempre entera dentro de la ventana
  const W = info.offsetWidth, H = info.offsetHeight, arr = y - r.top - H - 16, aba = y - r.top + 16, minY = 8, maxY = r.height - H - 8;
  info.style.left = `${Math.max(8, Math.min(r.width - W - 8, x - r.left - W / 2))}px`; info.style.top = `${arr >= minY ? arr : aba <= maxY ? aba : Math.max(minY, Math.min(maxY, pl.top - r.top))}px`; abierta = Date.now();
}
let abierta = 0;
// el avión del simulador en la planta (la copia del del mapa principal)
function clonAvion() { for (const [l, c] of clones) if (c && l.options.pane === 'avion' && l.options.draggable) return c; return null; }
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
  if (ori === 'ruta') { const R = CV().guia.ruta, leg = s ? s.leg : null; if (R?.pts?.length > 1) return R.course(Math.max(0, Math.min(R.pts.length - 2, leg ?? 0))); }
  return trk ?? 0;
}
// la siguiente (la de la ruta, solo si hay una)
function otraOri() { const k = Object.keys(ORI).filter(q => q !== 'ruta' || (CV().guia.ruta?.pts?.length || 0) > 1); sigue = true; pintaSigue(); ponOri(k[(k.indexOf(ori) + 1) % k.length]); }
function ponOri(k) {
  ori = k; localStorage.setItem(OKEY, k);
  const b = el.querySelector('.esori'); b.textContent = ORI[k][0]; b.setAttribute('aria-label', 'Orientación: ' + ORI[k][1]);
  el.querySelector('.estit').textContent = 'Planta · ' + ORI[k][1];
  clearInterval(giroT); giroT = null;
  if (k === 'norte') {
    giro = 0; el.classList.remove('rot');
    const e = el.querySelector('.esmap'); for (const p of ['left', 'top', 'width', 'height', 'transform']) e.style.removeProperty(p);
    el.querySelector('.esn i').style.rotate = '0deg';      // (norte arriba: la flecha, derecha; sigue a la vista para cambiar la orientación)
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
  const n = el.querySelector('.esn'); n.querySelector('i').style.rotate = `${(-giro).toFixed(1)}deg`;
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
// llevar la planta a un sitio (deja de seguir al avión hasta que se pulse ⌖)
function mira(p) { if (!m || !visible()) return false; sigue = false; pintaSigue(); m.setView([p.lat, p.lon], Math.max(m.getZoom(), 10), {animate: false}); L.popup({className: 'altpop', autoPan: false}).setLatLng([p.lat, p.lon]).setContent(`<b>${CV().esc(p.icao || p.n)}</b>`).openOn(m); return true; }
CV().espejo = {mira, monta, tick, get mapa() { return m; }};
}
