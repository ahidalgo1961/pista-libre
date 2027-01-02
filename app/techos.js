{
// Dos capas independientes sobre la misma malla de celdas de unos 50 km:
//  · «Buitres»: dónde se han observado (GBIF, data/buitres_celdas.json, se renueva en cada ciclo AIRAC).
//  · «Capa convectiva»: altitud a la que hay que volar para quedar por encima de las térmicas
//    (donde ya no hay buitres) a la hora elegida (Open-Meteo, data/techos.json, cada 3 horas).
// Con las dos activas, la capa convectiva va de relleno y las zonas con buitres se marcan con borde.
const PAGES = 'https://ahidalgo1961.github.io/pista-libre/';
const CV = () => window.CV;
const MARGIN = 150;                       // m de margen por encima del techo de las térmicas
// capa convectiva, tramos en ft QNH: [hasta, color, texto]
const BINS = [
  [3000, '#fde68a', 'menos de 3000 ft'], [4500, '#fbbf24', 'de 3000 a 4500 ft'], [6000, '#f97316', 'de 4500 a 6000 ft'],
  [7500, '#dc2626', 'de 6000 a 7500 ft'], [9000, '#9f1239', 'de 7500 a 9000 ft'], [Infinity, '#581c87', 'más de 9000 ft'],
];
const NONE = '#7dd3fc';                   // sin térmicas
// presencia de buitres (observaciones normalizadas a una celda de 0,5°): [mínimo, color, grosor de borde, texto]
const PRES = [[2000, '#3f2a1d', 4, 'muchos buitres', 'más de 2000 avistamientos'], [300, '#8b5e3c', 2.5, 'bastantes buitres', 'de 300 a 2000'], [30, '#c9a27e', 1.5, 'pocos buitres', 'de 30 a 300']];
const EXP_PRES = `Cada cuadro es una zona de unos <b>50 × 50 km</b>. Su color dice <b>cuántos buitres se han visto allí</b> desde 2015 (buitre leonado, negro, alimoche y quebrantahuesos), según los avistamientos que la gente registra en GBIF:<br>
      · <b>Marrón oscuro</b>: muchos buitres, zona habitual de buitres.<br>
      · <b>Marrón medio</b>: bastantes.<br>
      · <b>Marrón claro</b>: pocos.<br>
      · <b>Sin color</b>: apenas se han visto.<br>
      Cuanto más oscuro, más probable es cruzarse con buitres. Para saber <b>a qué altura</b> están, usa el botón «Altura de los buitres».`;
const EXP = `Los buitres no baten las alas: planean aprovechando las <b>térmicas</b>, el aire que calienta el sol y sube desde el suelo. Esa franja de aire se llama <b>capa convectiva</b> y crece a lo largo del día.<br>
      · <b>Dentro</b> de la capa convectiva: <b>puede haber buitres</b>.<br>
      · <b>Por encima</b>: es <b>prácticamente imposible</b> encontrarlos.<br>
      El color dice a qué altitud termina, a la hora que elijas. <b>Vuela por encima de esa altitud.</b>`;
const small = () => innerWidth <= 860;
// La primera vez que se activa la capa se explica a pantalla completa (sobre todo en el móvil, donde el panel es pequeño)
function explainOnce(which) {
  const k = 'pistalibre-exp-vista' + (which === 'pres' ? '-pres' : '');
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, '1');
  const d = document.createElement('dialog');
  d.className = 'expdlg';
  d.innerHTML = (which === 'pres'
    ? `<h3>Buitres: dónde se han visto</h3><p>${EXP_PRES}</p>
    <p class="tnote">Depende de cuánta gente observa aves en cada zona: es una orientación, no un censo.</p>`
    : `<h3>Altura de los buitres: la capa convectiva</h3><p>${EXP}</p>
    <p class="tnote">Con viento también planean en la ladera de sierras y cortados aunque no haya térmicas. Es una previsión: confirma siempre visualmente.</p>`) +
    `<form method="dialog"><button class="btn">Entendido</button></form>`;
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
const pad = n => String(n).padStart(2, '0');
const on = {pres: false, conv: false};
let techos = null, pres = null, layer = null, ctl = null, panel = null, rects = [];
const btns = {};

const fromPages = f => fetch((location.hostname.endsWith('github.io') ? '' : PAGES) + f, {cache: 'no-cache'})
  .then(r => r.ok ? r.json() : null).catch(() => null) /* (lo dice fail() al encender la capa) */;
const loadPres = () => fetch('data/buitres_celdas.json').then(r => r.ok ? r.json() : null).catch(() => null) /* (lo dice fail() al encender la capa) */
  .then(d => d && Object.fromEntries(Object.entries(d).map(([k, v]) => [k.split(',').map(Number).join(','), v])));
const key = c => `${c[0]},${c[1]}`;
function presence(c) {
  const n = pres?.[key(c)];
  if (n == null) return null;
  return PRES.find(p => n * (0.5 / c[2]) ** 2 >= p[0]) || null;
}

// previsión de térmicas (una sola descarga, la use la capa del mapa o el perfil vertical)
let techosP = null;
function loadTechos() {
  return techosP = techosP || fromPages('data/techos.json').then(d => {
    if (d?.cells) techos = {...d, byKey: Object.fromEntries(d.cells.map(c => [key(c), c]))};
    else techosP = null;
    return techos;
  });
}
// techo de los buitres en un punto y un instante, para el perfil vertical: {ft: ft QNH con margen, sin: sin térmicas}
// o null si no hay previsión (fuera de la malla o de las horas previstas)
function vultureTop(lat, lon, ms) {
  if (!techos) return null;
  const c = techos.cells.find(c => Math.abs(lat - c[0]) <= c[2] / 2 && Math.abs(lon - c[1]) <= c[2] / 2);
  const top = c ? topAt(c, ms) : null;
  if (top == null) return null;
  return top < 200 ? {sin: true, ft: null} : {sin: false, ft: safeFt(c, top)};
}
// techo (m sobre el terreno) de una celda en un instante, interpolando entre horas
function topAt(c, ms) {
  const t = techos?.byKey[key(c)]; if (!t) return null;
  const x = (ms / 1000 - techos.t0) / techos.step, i = Math.floor(x), f = x - i, h = t[4];
  if (i < 0 || i >= h.length) return null;
  return h[i] + ((h[i + 1] ?? h[i]) - h[i]) * f;
}
const safeFt = (c, top) => Math.round((c[3] + top + MARGIN) * 3.281 / 100) * 100;
function convColor(c, top) {
  if (top == null) return null;
  if (top < 200) return NONE;
  return BINS.find(b => safeFt(c, top) < b[0])[1];
}

function selectedMs() {
  const d = panel.querySelector('.td').value, t = panel.querySelector('.tt').value;
  const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + +d);
  return day.getTime() + t * 15 * 60000;
}

function fit() {   // el panel no debe tapar los botones de arriba
  if (!panel) return;
  const top = document.querySelector('.mapbtns')?.getBoundingClientRect(), m = CV().map.getContainer().getBoundingClientRect();
  panel.style.maxHeight = panel.classList.contains('redim') ? 'none' : Math.max(120, m.height - (top ? top.bottom - m.top : 0) - 24) + 'px';   // (tamaño a mano: manda ese)
}
function draw() {
  if (!panel) return;
  fit();
  panel.querySelector('.cconv').hidden = !on.conv;
  panel.querySelector('.cpres').hidden = !on.pres;
  if (!on.conv) panel.querySelector('.tsum').textContent = '';
  panel.querySelector('.ttl').textContent = on.conv && on.pres ? 'Buitres y su altura' : on.conv ? 'Altura de los buitres' : 'Buitres';
  let ms = 0, anyConv = false;
  const cu = CV().cuando, lleg = on.conv && cu.pintaBotones(panel.querySelector('.cconv'));
  panel.querySelector('.cconv .trow').hidden = lleg || cu.volando;
  const g = techos?.generado ? new Date(techos.generado.replace('Z', ':00Z')) : null;
  panel.querySelector('.tgen').textContent = g && !isNaN(g) ? `Previsión de Open-Meteo calculada el ${g.toLocaleString('es-ES', {weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'})} (se renueva cada 3 horas).` : '';
  if (on.conv) {
    const t = panel.querySelector('.tt').value;
    panel.querySelector('.tl').textContent = `${pad(Math.floor(t / 4))}:${pad((t % 4) * 15)}`;
    panel.querySelector('.tsum').textContent = `${panel.querySelector('.td').selectedOptions[0].text} ${panel.querySelector('.tl').textContent}`;
    ms = selectedMs();
    if (lleg) panel.querySelector('.tsum').textContent = 'cuando llegues';
  }
  lastMs = ms; llegando = lleg;
  rects.forEach(([c, r]) => {
    if (!CV().celdaOn([c[0], c[1], c[2]])) return r.setStyle({stroke: false, fillOpacity: 0, weight: 0});      // país apagado en Filtros
    const p = on.pres ? presence(c) : null;
    const top = on.conv ? topAt(c, lleg ? cu.en(c[0], c[1]) : ms) : null, col = on.conv ? convColor(c, top) : null;
    if (col) anyConv = true;
    const style = {stroke: false, fillOpacity: 0, fillColor: '#888', color: '#000', weight: 0};
    if (col) Object.assign(style, {fillColor: col, fillOpacity: 0.45});
    if (p && col) Object.assign(style, {stroke: true, color: p[1], weight: p[2], opacity: 0.9});
    else if (p) Object.assign(style, {fillColor: p[1], fillOpacity: 0.5});
    r.setStyle(style);
    const vis = !!(p || col);
    if (vis && !layer.hasLayer(r)) r.addTo(layer); else if (!vis && layer.hasLayer(r)) r.remove();
  });
  panel.querySelector('.tmsg').textContent = on.conv && !anyConv ? (lleg ? 'No hay previsión para cuando llegues (solo hoy y mañana).' : 'No hay previsión para esa hora (solo hoy y mañana).') : '';
  CV().onCapas?.();
}

// texto de una celda (para el aviso al pasar el ratón y para la ventana al tocar el mapa)
let lastMs = 0, llegando = false;
const msDe = c => llegando ? CV().cuando.en(c[0], c[1]) : lastMs;
function cellHtml(c) {
  const p = on.pres ? presence(c) : null, top = on.conv ? topAt(c, msDe(c)) : null, lines = [];
  if (on.conv) lines.push(`<small>${llegando ? 'Cuando llegues, hacia las ' : 'A las '}${CV().cuando.hhmm(msDe(c))}</small>`);
  if (on.pres) lines.push(p ? `<b>${p[3][0].toUpperCase() + p[3].slice(1)}</b> en esta zona (${pres[key(c)].toLocaleString('es-ES', {useGrouping: 'always'})} avistamientos desde 2015)` : 'Apenas se han visto buitres en esta zona');
  if (on.conv) lines.push(top == null ? 'Capa convectiva: sin previsión para esa hora'
    : top < 200 ? 'Sin térmicas a esa hora: casi no hay buitres en vuelo (salvo en laderas con viento)'
    : `Capa convectiva hasta ${Math.round(top / 10) * 10} m sobre el terreno: dentro puede haber buitres.<br>Por encima de ≈ <b>${safeFt(c, top).toLocaleString('es-ES', {useGrouping: 'always'})} ft QNH</b> es prácticamente imposible encontrarlos`);
  return lines.join('<br>');
}
// datos de la celda en un punto, para valorar los tramos de una ruta (ruta.js)
function cellData(ll) {
  if (!(on.pres || on.conv)) return null;
  const hit = rects.find(([c]) => Math.abs(ll.lat - c[0]) <= c[2] / 2 && Math.abs(ll.lng - c[1]) <= c[2] / 2);
  if (!hit) return null;
  const c = hit[0], p = on.pres ? presence(c) : null, top = on.conv ? topAt(c, msDe(c)) : null;
  return {rank: p ? 3 - PRES.indexOf(p) : 0, label: p ? p[3] : null, ft: top != null && top >= 200 ? safeFt(c, top) : null, noThermals: top != null && top < 200};
}
function whenText() { return on.conv && panel ? llegando ? 'a la hora a la que pasas' : panel.querySelector('.tsum').textContent : ''; }
// la hora la comparten la meteo y los buitres: si cambia en el otro panel (o cambia la ruta o la posición), se repinta
function ponHora(ms) {
  if (!panel) return;
  const d = new Date(ms), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dia = Math.round((new Date(d).setHours(0, 0, 0, 0) - hoy) / 86400e3);
  if (dia < 0 || dia > 1) return;
  panel.querySelector('.td').value = String(dia);
  panel.querySelector('.tt').value = Math.max(0, Math.min(95, Math.round((d.getHours() * 60 + d.getMinutes()) / 15)));
}
CV().cuando.on(origen => { if (!panel || !(on.pres || on.conv)) return; if (origen !== 'buitres') ponHora(CV().cuando.fija); draw(); });
function cellAt(ll) {
  if (!(on.pres || on.conv)) return null;
  const hit = rects.find(([c]) => Math.abs(ll.lat - c[0]) <= c[2] / 2 && Math.abs(ll.lng - c[1]) <= c[2] / 2);
  return hit && cellHtml(hit[0]);
}
// los cuadros no capturan el ratón (para no tapar los aeródromos); el aviso se muestra al mover el ratón por el mapa
const hover = L.tooltip({sticky: true, direction: 'top', offset: [0, -8]});
// en el móvil, cada toque manda también un «movimiento de ratón»: ese no cuenta (el aviso es para el ratón del PC)
let toqueT = 0;
for (const ev of ['touchstart', 'pointerdown']) CV().map.getContainer().addEventListener(ev, e => {
  if (ev === 'touchstart' || e.pointerType === 'touch' || e.pointerType === 'pen') { toqueT = Date.now(); if (CV().map.hasLayer(hover)) CV().map.removeLayer(hover); }
}, {passive: true, capture: true});
CV().map.on('mousemove', e => {
  // editando la ruta los toques y el ratón solo sirven para la ruta: sin avisos de espacios aéreos
  if (CV().edMapa?.() || Date.now() - toqueT < 1500 || e.originalEvent?.sourceCapabilities?.firesTouchEvents) { if (CV().map.hasLayer(hover)) CV().map.removeLayer(hover); return; }
  // encima de un aeródromo (el lienzo marca .leaflet-interactive) o de un control, no se muestra
  const map = CV().map, t = e.originalEvent.target;
  const html = t.closest?.('.leaflet-popup,.leaflet-control,button,.tpanel,.ventmenu,.v2pild,.v2col') || t.classList?.contains('leaflet-interactive') ? null
    : [cellAt(e.latlng), CV().espacios?.hoverAt(e.latlng), CV().rutasVfr?.hoverAt(e.latlng), CV().notam?.hoverAt(e.latlng)].filter(Boolean).join('<hr>') || null;
  if (html) { const q = e.containerPoint, W = map.getSize().x;   // cerca de un borde, hacia dentro: que no se corte ni quede debajo de los botones
    const d = q.x < 190 ? 'right' : q.x > W - 190 ? 'left' : q.y < 110 ? 'bottom' : 'top'; hover.options.direction = d; hover.options.offset = L.point(d === 'right' ? 14 : d === 'left' ? -14 : 0, d === 'top' ? -8 : d === 'bottom' ? 22 : 0);
    hover.setLatLng(e.latlng).setContent(html); if (!map.hasLayer(hover)) hover.addTo(map); }
  else if (map.hasLayer(hover)) map.removeLayer(hover);
});
CV().map.on('mouseout', () => CV().map.hasLayer(hover) && CV().map.removeLayer(hover));

// capa propia, por debajo de los aeródromos y sin recibir clics (si no, tapa los puntos y no se pueden seleccionar)
const pane = CV().map.createPane('buitres');
pane.style.zIndex = 380; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'buitres', padding: 0.3});
document.addEventListener('paises', () => { if (rects.length && (on.pres || on.conv)) draw(); });
function build(cells) {
  layer?.remove();
  layer = L.layerGroup();
  rects = cells.map(c => {
    const s = c[2] / 2;
    return [c, L.rectangle([[c[0] - s, c[1] - s], [c[0] + s, c[1] + s]], {stroke: false, fillOpacity: 0, interactive: false, renderer: rend, pane: 'buitres'})];
  });
}

const Panel = L.Control.extend({options: {position: 'bottomleft'}, onAdd() {
  const now = new Date(), q = Math.min(95, Math.max(0, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15)));
  const night = now.getHours() >= 20 || now.getHours() < 7;
  const el = L.DomUtil.create('div', 'tpanel buipanel');
  const li = (col, txt) => `<li><i style="background:${col}"></i>${txt}</li>`;
  el.innerHTML = `<div class="thead"><b class="ttl">Buitres</b><span class="tsum"></span>
      <button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
    <div class="cpres"><p class="lt">Dónde se han visto buitres</p>
      <details class="texp"${localStorage.getItem('pistalibre-exp-cerrada-pres') || small() ? '' : ' open'}><summary>¿Qué significan los cuadros marrones?</summary>${EXP_PRES}</details>
      <ul class="tlist">${PRES.map(p => li(p[1], `<span><b>${p[3]}</b><br><small>${p[4]}</small></span>`)).join('')}<li><i class="empty"></i><span><b>sin color</b><br><small>apenas se han visto</small></span></li></ul>
      <p class="tnote">Observaciones de GBIF desde 2015 (leonado, negro, alimoche y quebrantahuesos). Depende de cuánta gente observa aves.</p></div>
    <div class="cconv"><p class="lt">Altura de los buitres (capa convectiva)</p>
      <details class="texp"${localStorage.getItem('pistalibre-exp-cerrada') || small() ? '' : ' open'}><summary>¿Qué es la capa convectiva?</summary>${EXP}</details>
      ${CV().cuando.botones()}
      <div class="trow"><select class="td" aria-label="Día"><option value="0">Hoy</option><option value="1">Mañana</option></select>
        <input class="tt" type="range" min="0" max="95" step="1" aria-label="Hora de vuelo"><output class="tl"></output></div>
      <p class="tmsg"></p>
      <p class="lt2">A qué altitud termina la capa convectiva (QNH). <b>Por encima no hay buitres:</b></p>
      <ul class="tlist">${BINS.map(b => li(b[1], b[2])).join('')}${li(NONE, 'sin térmicas: casi no hay buitres en vuelo')}</ul>
      <p class="tnote">Techo de la capa convectiva + ${MARGIN} m de margen (previsión Open-Meteo). Por la mañana sube muy deprisa. Ojo: con viento también planean en la ladera de sierras y cortados, aunque no haya térmicas.</p>
      <p class="tnote tgen"></p></div>
    </div>`;
  const min = el.querySelector('.tmin');
  const setMin = m => { el.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !m); localStorage.setItem('pistalibre-panel-min', m ? '1' : ''); fit(); };
  min.onclick = () => setMin(!el.classList.contains('min'));
  if (localStorage.getItem('pistalibre-panel-min')) setTimeout(() => setMin(true));
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  el.querySelector('.td').value = night && now.getHours() >= 20 ? '1' : '0';
  el.querySelector('.tt').value = night ? 44 : q;
  const [exP, ex] = el.querySelectorAll('details.texp');
  exP.ontoggle = () => localStorage.setItem('pistalibre-exp-cerrada-pres', exP.open ? '' : '1');
  ex.ontoggle = () => localStorage.setItem('pistalibre-exp-cerrada', ex.open ? '' : '1');
  el.querySelector('.td').onchange = el.querySelector('.tt').oninput = () => { draw(); CV().cuando.setFija(selectedMs(), 'buitres'); };
  CV().movible(el, ".thead");      // se puede arrastrar por la cabecera
  return el;
}});

// #80: el interruptor de la lengüeta enseña u oculta los colores mientras se usa la app (no se guarda); los de Capas deciden si hay lengüeta
let vis = true;
const enMapa = v => { vis = !!v; const m = CV().map; if (layer && (on.pres || on.conv)) { if (vis) { layer.addTo(m); draw(); } else layer.remove(); } CV().log?.('capas', `buitres ${vis ? 'a la vista' : 'ocultos'} desde su lengüeta`); CV().onCapas?.(); };
async function toggle(which) {
  const b = btns[which];
  on[which] = !on[which]; if (on[which]) vis = true;
  // un solo mosaico de colores a la vez: encima de la meteo no se sabría de qué es cada color
  if (on[which] && CV().meteoMapa?.on) { CV().meteoMapa.setOn(false); CV().toast('He quitado la meteo: las dos colorean el mapa y se mezclarían los colores.', 4000); }
  b.setAttribute('aria-pressed', on[which]);
  localStorage.setItem('pistalibre-capa-' + which, on[which] ? '1' : '');
  const fail = msg => { on[which] = false; b.setAttribute('aria-pressed', 'false'); CV().renderChips(); CV().toast(msg); };
  CV().renderChips();
  if (on[which] && which === 'conv' && !techos) {
    const label = b.textContent; b.textContent = 'Cargando…';
    await loadTechos();
    b.textContent = label;
    if (!techos) return fail('No se pudo cargar la previsión de térmicas (hace falta conexión a internet).');
  }
  if (on[which] && which === 'pres' && !pres) {
    pres = await loadPres();
    if (!pres) return fail('No se pudieron cargar las observaciones de buitres.');
  }
  // la malla sale de la previsión (lleva la elevación de cada celda) o, sin ella, de las observaciones
  if (techos && (!rects.length || rects[0][0].length < 5)) build(techos.cells);
  else if (!layer && pres) build(Object.keys(pres).map(k => { const [la, lo] = k.split(',').map(Number); return [la, lo, la < 30 ? 0.25 : 0.5, 0]; }));
  if (!layer) return;
  const map = CV().map;
  if (on.pres || on.conv) {
    if (vis) layer.addTo(map);
    ctl = ctl || new Panel();
    if (!ctl._map) { ctl.addTo(map); panel = ctl.getContainer(); ponHora(CV().cuando.fija); if (!panel.classList.contains('min')) CV().soloPanel?.(panel); }
    panel = ctl.getContainer();
    draw();
    if (on[which]) explainOnce(which);
  } else { layer.remove(); ctl?.remove(); CV().onCapas?.(); }
}

const Btns = L.Control.extend({options: {position: 'topright'}, onAdd() {
  const box = L.DomUtil.create('div', 'mapbtns');
  for (const [k, txt, tip] of [
    ['pres', 'Buitres', 'Zonas donde se han observado buitres'],
    ['conv', 'Altura de los buitres', 'Capa convectiva: los buitres vuelan dentro de ella; por encima es prácticamente imposible encontrarlos'],
  ]) {
    const b = L.DomUtil.create('button', 'mapbtn', box);
    b.type = 'button'; b.textContent = txt; b.title = tip; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => toggle(k);
    btns[k] = b;
  }
  L.DomEvent.disableClickPropagation(box);
  return box;
}});
new Btns().addTo(CV().map);
// para los buitres del simulador: cuántos se ven en la zona (avistamientos) y el techo de la térmica (m sobre el suelo) a esa hora; null si aún no se sabe
let presP = null;
function buitres(lat, lon, ms) {
  loadTechos(); if (!pres && !presP) presP = loadPres().then(d => { pres = pres || d; });
  const cel = x => (Math.floor(x * 2) / 2 + 0.25), n = pres ? pres[`${cel(lat)},${cel(lon)}`] ?? 0 : null, c = techos?.cells.find(c => Math.abs(lat - c[0]) <= c[2] / 2 && Math.abs(lon - c[1]) <= c[2] / 2);
  return {n, top: c ? topAt(c, ms) : null};
}
CV().capas = {enMapa, get vis() { return (on.pres || on.conv) && vis; }, ley: () => !vis ? null : on.conv ? {t: on.pres ? 'Altura de las térmicas · borde marrón: buitres vistos' : 'Hasta dónde suben los buitres', c: [[NONE, 'sin térmicas'], ...BINS.map(b => [b[1], b[0] === Infinity ? '> 9000 ft' : `< ${b[0]} ft`])]} : on.pres ? {t: 'Dónde se han visto buitres', c: PRES.map(p => [p[1], p[3].split(' ')[0]])} : null, get panel() { return panel; }, buitres, on, toggle, cellAt, cellData, whenText, loadTechos, vultureTop, get techosOk() { return !!techos; }};
CV().renderChips();
CV().map.on('resize', fit);
// estado guardado (la capa combinada anterior se guardaba como «pistalibre-techos»)
if (localStorage.getItem('pistalibre-techos')) { localStorage.removeItem('pistalibre-techos'); localStorage.setItem('pistalibre-capa-pres', '1'); localStorage.setItem('pistalibre-capa-conv', '1'); }
(async () => {
  if (localStorage.getItem('pistalibre-capa-conv')) await toggle('conv');
  if (localStorage.getItem('pistalibre-capa-pres')) await toggle('pres');
})();
}
