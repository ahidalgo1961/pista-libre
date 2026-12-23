{
// Pista Libre 2.0: tres modos que se alternan y no se amontonan.
//  · Mapa (azul): campos, rutas, meteo y espacios. · Simulador (naranja): ocupa la pantalla; al volver al mapa se queda en pausa. · Vuelo (verde): el GPS de verdad; al
//    mirar el mapa sigue grabando, y solo se acaba con «Terminar el vuelo».
// Este módulo pone la cara nueva: los botones de siempre siguen por debajo (ocultos) y los de aquí los manejan.
const CV = () => window.CV, map = CV().map, B = document.body, cont = map.getContainer(), $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = t => CV().esc(String(t ?? '')), ancho = matchMedia('(min-width:861px),(max-height:500px)');
B.classList.add('v2');
const P = {
  pantno: 'M9 3.5V9H3.5M15 3.5V9h5.5M9 20.5V15H3.5M15 20.5V15h5.5',
  nombre: 'M4 7V4.5h16V7M12 4.5V20M9 20h6',
  lapiz: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5',
  mapa: 'M3 6l6-2.5 6 2.5 6-2.5v14.5l-6 2.5-6-2.5-6 2.5zM9 3.5V18M15 6v14.5', sim: 'M12 2.5a3 3 0 1 0 0 6 3 3 0 1 0 0-6M12 8.5V16M5 20c0-2.5 1.5-4 4-4h6c2.5 0 4 1.5 4 4z', vuelo: 'M12 3v18M3 12.5l9-3.5 9 3.5M8.5 20.5L12 18.5l3.5 2',
  capas: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5', yo: 'M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12M12 2v4M12 18v4M2 12h4M18 12h4', angel: 'M8 21c0-4 1.6-6.5 4-6.5s4 2.5 4 6.5M12 7.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2M8 3.5c1-1.3 7-1.3 8 0s-7 1.3-8 0M7.5 14.5C4.5 14 3 12 2.5 9c2.5.4 4.5 1.7 5.7 3.6M16.5 14.5c3-.5 4.5-2.5 5-5.5-2.5.4-4.5 1.7-5.7 3.6',
  filtro: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4 2 2 0 1 0 0-4M8 15a2 2 0 1 0 0 4 2 2 0 1 0 0-4', lupa: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M16.5 16.5L21 21', mas: 'M4 7h16M4 12h16M4 17h16', atras: 'M15 5l-7 7 7 7', pausa: 'M8 5v14M16 5v14', sigue: 'M7 4.5l12 7.5-12 7.5z', lista: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  ruta: 'M5 16.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M19 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M7.5 18.5C16 18 8 6 16.5 5.5', radio: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', alt: 'M3 20h18M4 12l3 1 5-2-5-7 2-.5 8 5.5 4-1c1.5-.3 2.5 1.5 1 2.3L8 16.5 5 15z',
  meteo: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 10.5 3.8 3.8 0 0 0 7 18z', esp: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', vfr: 'M4 20L9 7l6 8 5-11', traf: 'M12 3v18M3 14l9-5 9 5M8.5 21L12 19l3.5 2', bui: 'M2 9c4-1 7 0 10 4 3-4 6-5 10-4-3 1-5 3-6.5 6L12 17l-3.5-2C7 12 5 10 2 9z', term: 'M8 20c-3-3 3-5 0-8s3-5 0-8M16 20c-3-3 3-5 0-8s3-5 0-8', perfil: 'M3 19l5-8 4 4 4-9 5 13z',
  vista: 'M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6', vuelta: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5', check: 'M4 6l2 2 3-4M4 14l2 2 3-4M12 6h8M12 14h8', gente: 'M8 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6M2.5 20c0-4 2-6 5.5-6s5.5 2 5.5 6M16 6a2.5 2.5 0 1 1 0 5M16 14c3 0 5 2 5 6', son: 'M4 9.5v5h3.5L13 19V5L7.5 9.5zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11',
  aj: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1', fin: 'M6 6h12v12H6z', libro: 'M5 4h9a4 4 0 0 1 4 4v12H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10', chispa: 'M12 3l2 6.5L20.5 12 14 14l-2 7-2-7-6.5-2L10 9.5z', pant: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', mas1: 'M12 5v14M5 12h14', despega: 'M3 20h18M4 14l4.5-.5L20 7.5c1.5-1 .5-2.8-1-2.3L14.5 7 8 5l-1.5.7L11 9l-4 2-2-1.3-1.3.6z', bajar: 'M12 4v11M7 11l5 5 5-5M5 20h14'};
const ic = (k, t = 24) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="${k === 'sigue' || k === 'fin' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k]}"/></svg>`;
const crea = (tag, cls, html, donde) => { const e = Object.assign(document.createElement(tag), {className: cls, innerHTML: html}); if (tag === 'button') e.type = 'button'; donde?.append(e); return e; };
const pulsada = s => $(s)?.getAttribute('aria-pressed') === 'true';

// ---------- la hoja: un solo aspecto para capas, menú y «Más». En el teléfono sube desde abajo; en el ordenador, a la derecha ----------
// filas: {t, d, ic, on(): bool, pon(): cambia} interruptor · {t, d, ic, hace()} acción · {t, ops: [[k, texto]], cual(), elige(k)} elección · {sub: 'título'}
let hoja = null, filasH = null;
function abreHoja(titulo, filas) {
  if (!hoja) {
    hoja = crea('dialog', 'v2hoja', '', B);
    hoja.addEventListener('click', e => {
      if (e.target === hoja || e.target.closest('.v2x')) return hoja.close();
      const o = e.target.closest('[data-o]'), b = e.target.closest('[data-f]');
      if (o) { const f = filasH()[+o.dataset.f]; f.elige(o.dataset.o); return setTimeout(pintaHoja, 60); }
      if (!b) return; const f = filasH()[+b.dataset.f];
      if (f.pon) { f.pon(); setTimeout(pintaHoja, 60); setTimeout(pintaHoja, 600); } else if (f.hace) { hoja.close(); f.hace(); }
    });
    hoja.addEventListener('close', () => setTimeout(pinta, 50));
  }
  B.classList.remove('verpie'); if (alto === 'max' && !ancho.matches) ponHoja('med'); filasH = typeof filas === 'function' ? filas : () => filas; hoja._t = titulo; pintaHoja(); if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0;
}
function pintaHoja() {
  if (!hoja || !filasH) return; const sc = hoja.scrollTop;
  hoja.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>${esc(hoja._t)}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>${filasH().map((f, i) => !f ? '' : f.sub ? `<h3>${esc(f.sub)}</h3>`
    : f.ops ? `<div class="hseg"><span>${esc(f.t)}</span><div role="group" aria-label="${esc(f.t)}">${f.ops.map(([k, t]) => `<button type="button" data-f="${i}" data-o="${esc(k)}" aria-pressed="${String(f.cual()) === String(k)}">${esc(t)}</button>`).join('')}</div></div>`
    : `<button type="button" class="hfila${f.mal ? ' mal' : ''}" data-f="${i}"${f.pon ? ` aria-pressed="${!!f.on()}"` : ''}>${ic(f.ic || 'mas', 26)}<span><b>${esc(f.t)}</b>${f.d ? `<small>${esc(f.d)}</small>` : ''}</span>${f.pon ? '<i class="v2int"></i>' : ''}</button>`).join('')}`;
  hoja.scrollTop = sc;
}

// ---------- cerrar: siempre igual, una ✕ redonda arriba a la derecha (v2.css). Aquí se la pone a los diálogos, que antes tenían cada uno su botón ----------
{ const abre0 = HTMLDialogElement.prototype.showModal, pon = d => {
    if (d.classList.contains('v2hoja') || d.querySelector(':scope>.v2x')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'v2x'; b.title = 'Cerrar'; b.setAttribute('aria-label', 'Cerrar'); b.textContent = '✕';
    b.onclick = e => { e.stopPropagation(); d.close(); }; d.prepend(b); };
  HTMLDialogElement.prototype.showModal = function () {
    pon(this); if (!this._x) { this._x = new MutationObserver(() => pon(this)); this._x.observe(this, {childList: true}); this.tabIndex = -1; }   // (varios se repintan enteros)
    abre0.call(this); if (!this.querySelector('[autofocus]')) this.focus({preventScroll: true});
  }; }

// ---------- las capas del mapa ----------
let espAntes = null;
const espOn = () => $$('#esp .chip[aria-pressed=true]').map(b => b.dataset.esp).filter(Boolean);
function espacios() { const l = espOn(), pulsa = k => $(`#esp .chip[data-esp="${CSS.escape(k)}"]`)?.click(); if (l.length) { espAntes = l; l.forEach(pulsa); } else if (espAntes?.length) espAntes.forEach(pulsa); else $('#espAll')?.click(); }
const capas = () => [
  {t: 'Nombres de los campos', d: 'Más grandes cuanto más acercas el mapa', ic: 'nombre', on: () => CV().nombres?.on, pon: () => CV().nombres?.pon(!CV().nombres.on)},
  {t: 'Meteo', d: 'Viento, nubes y METAR', ic: 'meteo', on: () => pulsada('.mmbtn'), pon: () => { $('.mmbtn')?.click(); if (!ancho.matches && pulsada('.mmbtn')) ponHoja('min'); }},
  {t: 'Espacios aéreos', d: 'CTR, TMA, zonas y parques', ic: 'esp', on: () => espOn().length, pon: espacios},
  {t: 'Rutas VFR', d: 'Las de ENAIRE, con sus altitudes', ic: 'vfr', on: () => pulsada('#rvfr'), pon: () => $('#rvfr')?.click()},
  {t: 'Tráfico', d: 'Aviones en vivo', ic: 'traf', on: () => pulsada('.trfbtn'), pon: () => $('.trfbtn')?.click()},
  {t: 'Buitres', d: 'Dónde se ven', ic: 'bui', on: () => CV().capas?.on.pres, pon: () => CV().capas?.toggle('pres')},
  {t: 'Altura de las térmicas', d: 'Hasta dónde suben los buitres', ic: 'term', on: () => CV().capas?.on.conv, pon: () => CV().capas?.toggle('conv')},
  (CV().ruta?.pts?.length || 0) > 1 && $('[data-re=ver]') ? {t: 'La ruta en el mapa', d: CV().ruta.nombre(), ic: 'ruta', on: () => pulsada('[data-re=ver]'), pon: () => $('[data-re=ver]')?.click()} : null,
  {t: 'Perfil de la ruta', d: 'Al pie del mapa', ic: 'perfil', on: () => pulsada('.minitgl'), pon: () => $('.minitgl')?.click()},
  {t: 'Tipos de campo, combustible y más', d: 'Todos los filtros', ic: 'filtro', hace: () => $('#filtersBtn')?.click()}];

// ---------- el menú general ----------
const nativo = () => !!window.Capacitor?.isNativePlatform?.();
// pantalla completa: un botón en cada modo (cabecera del ordenador, columna del mapa, cabina y vuelo), y su fila en los menús
const filaPant = () => CV().hayPantalla ? {t: 'Pantalla completa', d: 'Sin las barras del aparato', ic: 'pant', on: () => CV().enPantalla(), pon: () => CV().pantalla(!CV().enPantalla())} : null;
const botonPant = () => { const b = crea('button', 'v2full', '', null); b.type = 'button'; b.hidden = !CV().hayPantalla; b.onclick = e => { e.stopPropagation(); CV().pantalla(!CV().enPantalla()); };
  const p = () => { const v = CV().enPantalla?.(), t = v ? 'Salir de pantalla completa' : 'Pantalla completa'; b.innerHTML = ic(v ? 'pantno' : 'pant', 24); b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', String(!!v)); };
  p(); document.addEventListener('pantallacompleta', p); return b; };
const menu = () => [
  {t: 'Manual de uso', ic: 'libro', hace: () => { location.href = 'manual.html'; }},
  {t: 'Novedades', d: `Tienes la v${CV().verTxt}`, ic: 'chispa', hace: () => { location.href = 'novedades.html'; }},
  filaPant(), nativo() ? {t: 'Buscar una versión nueva', ic: 'bajar', hace: () => CV().actualiza?.()} : null,
  {t: 'Mis rutas', d: 'Las guardadas en este aparato', ic: 'ruta', hace: () => CV().ruta?.misRutas?.()},
  {t: 'Mis vuelos', d: 'Los tracks grabados', ic: 'vuelo', hace: () => CV().vuelos?.abrir?.()},
  {t: 'Volar juntos', d: 'Ver en el mapa a otros que usan la app', ic: 'gente', hace: () => CV().juntos?.abre()},
  {t: 'Añadir un campo que falta', ic: 'mas1', hace: () => $('#addField')?.click()},
  {t: 'Velocidades en', ops: Object.entries(CV().uv.OP).map(([k, t]) => [k, t]), cual: () => CV().uv.id, elige: k => CV().uv.pon(k)},
  {t: 'IA', ops: Object.entries(CV().angel?.IAM || {}), cual: () => CV().angel?.ia, elige: k => CV().angel?.ponIA(k)},
  {t: 'Ventanas', d: 'Recuperar una que hayas ocultado', ic: 'pant', hace: () => $('.ventbtn')?.click()},
  {t: 'Fuentes y licencias', d: 'Prototipo, no apto para navegación', ic: 'libro', hace: () => { const f = $('footer details'); B.classList.add('verpie'); f.open = true; f.ontoggle = () => { if (!f.open) B.classList.remove('verpie'); }; }}];

// ---------- la cabecera, el buscador y la lista ----------
const top0 = $('#top'), panel = $('#panel'), busca = $('.search'), nav = crea('nav', 'v2modos', '', B); nav.setAttribute('aria-label', 'Modo');
const MODOS = [['mapa', 'Mapa'], ['sim', 'Simulador'], ['vuelo', 'Vuelo']];
nav.innerHTML = MODOS.map(([k, t]) => `<button type="button" data-ir="${k}">${ic(k, 22)}<span>${t}</span><i></i></button>`).join('');
nav.addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir); });
const der = crea('div', 'v2der', `<span class="solhora"></span><button type="button" class="v2pau" aria-label="Pausa"></button><button type="button" class="v2men">${ic('mas', 22)}<span>Menú</span></button>`, top0);
der.insertBefore(botonPant(), $('.v2men', der)); $('.v2men', der).onclick = () => abreHoja('Menú', menu); $('.v2pau', der).onclick = () => pausa();
// en el teléfono, el buscador flota sobre el mapa con el menú y los filtros a los lados
const pild = crea('div', 'v2pild', '', cont); L.DomEvent.disableClickPropagation(pild); L.DomEvent.disableScrollPropagation(pild);
const bMen = crea('button', '', ic('mas', 22), null), bFil = crea('button', '', ic('filtro', 22), null); bMen.setAttribute('aria-label', 'Menú'); bFil.setAttribute('aria-label', 'Filtros');
bMen.onclick = () => abreHoja('Menú', menu); bFil.onclick = () => $('#filtersBtn').click();
$('#q').placeholder = 'Campo, OACI o pueblo';
const asa = crea('button', 'v2asa', '<i></i>', null); asa.setAttribute('aria-label', 'Agrandar o encoger la lista'); panel.prepend(asa);
const cab = crea('div', 'v2busca', '', null); asa.after(cab);
const bRuta = crea('button', 'v2crea', '', null); bRuta.onclick = () => { const v = !CV().routeMode; $('.rbtn')?.click(); if (!ancho.matches && v) ponHoja('min'); pinta(); if (v) { aLaRuta(); if (CV().ruta?.pts?.length) CV().toast('Editando la ruta: mantén pulsado un campo para añadirlo. Para terminar, pulsa otra vez «Editando ruta».', 5000); } };
// al editar una ruta que no está a la vista, el mapa va a ella (con hueco a la derecha para su ventana)
const aLaRuta = () => setTimeout(() => {
  const p = CV().ruta?.pts || [], w = $('.rpanel')?.getBoundingClientRect(), m = cont.getBoundingClientRect(); if (!p.length || !CV().routeMode) return;
  const v = {l: 30, t: ancho.matches ? 70 : 84, r: m.width - 30, b: m.height - 40};                       // lo que queda a la vista, sin su ventana
  if (w?.width) { if (ancho.matches) v.r = Math.max(260, w.left - m.left - 30); else if (w.top - m.top > 200) v.b = w.top - m.top - 14; else v.t = w.bottom - m.top + 20; }
  if (p.every(q => { const c = map.latLngToContainerPoint([q.lat, q.lon]); return c.x > v.l && c.x < v.r && c.y > v.t && c.y < v.b; })) return;
  L.Map.prototype.fitBounds.call(map, L.latLngBounds(p.map(q => [q.lat, q.lon])), {paddingTopLeft: [v.l + 20, v.t], paddingBottomRight: [m.width - v.r, m.height - v.b], maxZoom: 11});
}, 350);
$('.listHead').insertBefore(bRuta, $('#listHide'));
const cuenta = $('#count'); $('#listTitle').after(cuenta);
const ley = crea('div', 'v2ley', '', cont); ley.hidden = true; L.DomEvent.disableClickPropagation(ley);
ley.onclick = e => { const f = ley._f, P = f?.panel; if (!P) return;
  if (e.target.closest('.v2x')) { if (f === CV().meteoMapa) f.setOn(false); else for (const k of ['pres', 'conv']) if (f.on[k]) f.toggle(k); return setTimeout(pinta, 50); }   // cerrar la leyenda es quitar los colores
  if (P.classList.contains('min')) $('.tmin', P)?.click(); P.classList.remove('oculto'); if (!ancho.matches && modo === 'mapa') ponHoja('min'); setTimeout(pinta, 50); };
// botones redondos del mapa
const col = crea('div', 'v2col', `<button type="button" data-c="lista" aria-label="Ver la lista de campos" title="Ver la lista de campos">${ic('lista')}</button><button type="button" data-c="capas" aria-label="Capas" title="Capas">${ic('capas')}</button><button type="button" data-c="yo" aria-label="Mi posición" title="Mi posición">${ic('yo')}</button><button type="button" data-c="angel" class="az" aria-label="Ángel de la guarda" title="Ángel de la guarda">${ic('angel', 26)}</button>`, cont);
L.DomEvent.disableClickPropagation(col); { const b = botonPant(); b.classList.add('movil'); col.append(b); }
col.addEventListener('click', e => { const k = e.target.closest('[data-c]')?.dataset.c; if (k === 'capas') abreHoja('Capas', capas); if (k === 'yo') modo === 'vuelo' ? CV().vueloCtl.centra() : $('#nearBtn')?.click(); if (k === 'angel') $('.angelbtn')?.click(); if (k === 'lista') { CV().setList?.(true); pinta(); } });
map.zoomControl?.setPosition('bottomright'); map.attributionControl?.setPrefix(`<b class="v2ver">Pista Libre v${CV().verTxt}</b>`);
// la lista del teléfono: tres alturas
let alto = 'med';
function ponHoja(h) { alto = h; if (h !== 'ficha') localStorage.setItem('pistalibre-hoja', h); B.dataset.hoja = h; setTimeout(() => map.invalidateSize(), 260); }
const sube = d => { const l = ['min', 'med', 'max'], i = l.indexOf(alto) + d; ponHoja(l[Math.max(0, Math.min(2, i))]); };
{ let y0 = null, mov = false;
  asa.addEventListener('pointerdown', e => { y0 = e.clientY; mov = false; asa.setPointerCapture(e.pointerId); });
  asa.addEventListener('pointermove', e => { if (y0 == null) return; const d = y0 - e.clientY; if (Math.abs(d) > 36) { mov = true; sube(Math.sign(d)); y0 = e.clientY; } });
  asa.addEventListener('pointerup', () => { if (y0 != null && !mov) ponHoja(alto === 'max' ? 'min' : alto === 'med' ? 'max' : 'med'); y0 = null; }); }
new MutationObserver(() => { if (!$('#detail').hidden) { if (alto !== 'max') ponHoja('ficha'); } else if (alto === 'ficha') ponHoja('med'); }).observe($('#detail'), {attributes: true, attributeFilter: ['hidden']});
$('#q').addEventListener('focus', () => { if (!ancho.matches && alto === 'min') ponHoja('med'); });
function coloca() {
  const a = ancho.matches; B.classList.toggle('ancho', a);
  if (a) { top0.insertBefore(nav, der); cab.append(busca); cab.append($('#filtersBtn')); } else { B.append(nav); pild.replaceChildren(bMen, busca, bFil); top0.append($('#filtersBtn')); }
  setTimeout(() => map.invalidateSize(), 60);
}
ancho.addEventListener('change', coloca); coloca(); ponHoja(['min', 'max'].includes(localStorage.getItem('pistalibre-hoja')) ? localStorage.getItem('pistalibre-hoja') : 'med');
// en el teléfono la hoja tapa la parte de abajo del mapa: lo que se enseña se centra en lo que queda a la vista
const tapado = () => ancho.matches || B.dataset.modo !== 'mapa' ? 0 : Math.max(0, cont.getBoundingClientRect().bottom - innerHeight * ($('#detail').hidden ? 1 : 0) - ($('#detail').hidden ? panel.getBoundingClientRect().top - innerHeight : innerHeight * .38)), ARR = 66;
{ const vuela = map.flyTo.bind(map), encaja = map.fitBounds.bind(map);
  map.flyTo = (ll, z = map.getZoom(), o) => { const t = tapado(); return vuela(t ? map.unproject(map.project(L.latLng(ll), z).add([0, (t - ARR) / 2]), z) : ll, z, o); };
  map.fitBounds = (b, o = {}) => { const t = tapado(), q = L.point(o.padding || [0, 0]); return encaja(b, t ? {...o, paddingTopLeft: q.add([0, ARR]), paddingBottomRight: q.add([0, t])} : o); }; }
if (!ancho.matches && !CV().mapaGuardado) setTimeout(() => { if (B.dataset.modo === 'mapa' && $('#detail').hidden) map.fitBounds([[36, -9.3], [43.8, 3.3]], {animate: false}); }, 350);

// ---------- los modos ----------
let modo = 'mapa', antesPausa = false;
const hay = () => CV().vueloCtl.hay, clases = v => { B.classList.toggle('vuelo', v); B.classList.toggle('gpsfull', v); CV().vueloCambia?.(); setTimeout(() => { map.invalidateSize(); CV().dockAncho?.(); }, 60); };
function pon(m) { modo = m; B.dataset.modo = m; pinta(); }
function ir(m) {
  if (m === modo) return; const h = hay();
  if (m === 'mapa') return alMapa();
  if (m === 'sim') { if (h === 'real') return CV().rutaSim.pregunta('Tienes un <b>vuelo real</b> en marcha. Para simular hay que terminarlo: la grabación se guarda en Mis vuelos.', entraSim, 'Terminar el vuelo y simular'); return entraSim(); }
  if (h === 'sim') return CV().rutaSim.pregunta('Tienes el <b>simulador</b> en marcha. Para volar con el GPS de verdad hay que cerrarlo.', () => { deFondo(false); CV().vueloCtl.stop(); entraVuelo(); }, 'Cerrar el simulador y volar');
  entraVuelo();
}
// dónde aparece el avión al abrir el simulador: sobre la salida de la ruta, sobre el campo de la ficha abierta o en el centro de lo que se ve
CV().simDonde = () => {
  const P = CV().ruta?.pts || [], a = P[0], b = P[1], r = Math.PI / 180;
  if (a && b) return {lat: a.lat, lon: a.lon, alt: CV().ruta.alt?.() || null, trk: (Math.atan2((b.lon - a.lon) * Math.cos(a.lat * r), b.lat - a.lat) / r + 360) % 360};
  const f = !$('#detail').hidden && CV().byId?.[decodeURIComponent(location.hash.slice(1))]; if (f) return {lat: f.lat, lon: f.lon};
  if (map.getZoom() < 8) return {lat: 40.63, lon: -3.45};                 // con media España en pantalla el centro no dice nada (y puede ser el mar)
  const s = map.getSize(), t = tapado(), q = map.containerPointToLatLng([s.x / 2, (s.y - t + (t ? ARR : 0)) / 2]); return {lat: q.lat, lon: q.lng};
};
const deFondo = v => { CV().enFondo = v; };
function alMapa() {
  if (soloK) solo(null);
  if (hay() === 'sim') { antesPausa = !!CV().simPausado?.(); CV().simPausa?.(true); }
  if (CV().simwin?.real) CV().simwin.cierra();
  deFondo(true); CV().vueloCtl.suelta(); clases(false); pon('mapa');
}
function entraSim() {
  if (hay() === 'sim') { deFondo(false); clases(true); pon('sim'); CV().simPausa?.(antesPausa); CV().vista?.ajusta?.(); }
  else { if (hay() === 'real') CV().vuelos?.fin?.(); deFondo(false); pon('sim'); CV().vueloCtl.simStart(); clases(true); }
  setTimeout(montaSim, 30); setTimeout(() => CV().vista?.ajusta?.(), 400);
}
function entraVuelo() { if (soloK) solo(null); deFondo(false); if (hay() !== 'real') CV().vueloCtl.start(); clases(true); pon('vuelo'); CV().vueloCtl.centra(); pintaVuelo(); }
function termina() { if (soloK) solo(null); deFondo(false); CV().vueloCtl.stop(); B.classList.remove('vuelo', 'gpsfull'); clases(false); pon('mapa'); }
const pausa = () => { CV().simPausa?.(!CV().simPausado?.()); pinta(); };

// ---------- el simulador: una línea arriba, los valores y cinco botones; lo demás, en «Más» ----------
const w = k => $(`.simwin [data-w="${k}"]`), clic = k => () => w(k)?.click(), pw = k => () => w(k)?.getAttribute('aria-pressed') === 'true';
const seg = (t, at, ops) => ({t, ops, cual: () => $(`.simwin [data-${at}][aria-pressed=true]`)?.dataset[at], elige: k => $(`.simwin [data-${at}="${k}"]`)?.click()});
const masSim = () => { const real = CV().simwin?.real, S = CV().simEstado?.(); return [
  filaSolo(), seg('Vista', 'v', [['3dr', '3D y mapa'], ['3d', 'Solo 3D'], ['rel', 'Relojes']]), seg('Instrumentos', 'm', [['digital', 'Pantalla'], ['clasico', 'Relojes']]),
  ancho.matches ? seg('Reparto', 't', $$('.simwin [data-t]').map((b, i) => [b.dataset.t, ['Más vista', 'Igual', 'Más mapa'][i] || b.dataset.t])) : null,
  real ? null : {t: 'Tiempo', ops: (CV().simX?.XS || [1]).map(x => [x, '×' + x]), cual: () => CV().simX?.x || 1, elige: x => CV().simX?.pon(+x)},
  {sub: 'Volar'},
  real ? null : S?.suelo ? {t: 'Despegar', d: 'Desde la cabecera de la pista en uso', ic: 'despega', hace: () => CV().simDespega?.()} : null,
  real ? null : {t: 'Tomas y despegues', d: 'En el campo más cercano, en bucle', ic: 'vuelta', on: () => !!CV().simTomas?.(), pon: clic('tyd')},
  {t: 'Campos alternativos', d: 'Los más cercanos, y «directo a»', ic: 'alt', hace: () => CV().alternos?.abrir()},
  {t: 'Ángel de la guarda', d: 'Hablar con él', ic: 'angel', hace: clic('angel')}, {t: 'Listas de chequeo', ic: 'check', hace: () => CV().listas?.abre()}, {t: 'Volar juntos', ic: 'gente', hace: () => CV().juntos?.abre()},
  {sub: 'Ver y oír'}, filaPant(),
  {t: 'Espacios aéreos en 3D', ic: 'esp', on: pw('esp'), pon: clic('esp')}, {t: 'Suelo de satélite', d: 'Apagado: el mapa', ic: 'mapa', on: pw('sat'), pon: clic('sat')},
  real ? null : {t: 'Ruido del motor', ic: 'son', on: pw('motor'), pon: clic('motor')}, {t: 'Qué se oye', d: 'Radios, navegación y ángel', ic: 'son', hace: () => CV().voz?.ajustes()}, {t: 'IA', d: 'El ángel y la radio', ic: 'chispa', on: () => CV().angel?.ia !== 'no', pon: clic('ia')},
  {sub: real ? 'Ajustes' : 'Simulador'},
  {t: 'Ajustes', d: real ? 'Relojes e instrumentos' : 'Avión, hora, viento, tráfico, buitres, gráficos…', ic: 'aj', hace: clic('aj')},
  real ? {t: 'Volver al mapa del vuelo', ic: 'mapa', hace: () => CV().simwin.cierra()} : {t: 'Cerrar el simulador', ic: 'fin', mal: 1, hace: termina}].filter(Boolean); };
const radio = () => [{t: 'Hablar por la radio', d: 'Te contestan el controlador o los otros pilotos (con IA)', ic: 'radio', hace: () => CV().radioIA?.hablaCabina()}, {t: 'Frecuencias y llamadas', d: 'La de ahora, la siguiente y qué decir', ic: 'lista', hace: () => CV().radio?.abrir()}, {t: 'Conversación', d: 'Lo que se ha dicho', ic: 'libro', hace: () => CV().radio?.ventana()}, {t: 'Qué se oye', d: 'Voces, volumen y tarjetas', ic: 'son', hace: () => CV().voz?.ajustes()}];
const txtRadio = () => ($('.gpsbar .gradio')?.textContent || '').replace(/📻/g, '').replace(/\s+/g, ' ').trim();   // (la que calcula gps.js en cada posición)
const frec = () => (txtRadio().match(/\d{3}[.,]\d{3}/) || [])[0];
const DOCK = [['ap', 'Piloto', ''], ['mando', 'Mandos', 'sim'], ['radio', 'Radio', 'radio'], ['ruta', 'Ruta', 'ruta'], ['mas', 'Más', 'mas']];
let dock = null, vals = null, linea = null;
function montaSim() {
  const el = CV().simwin?.el; if (!el) return;
  if (!dock || !el.contains(dock)) {
    const th = $('.thead', el), tb = $('.tbody', el);
    const v = crea('button', 'v2volver nodrag', `${ic('atras', 20)}<span></span>`, null); v.onclick = () => CV().simwin.real ? CV().simwin.cierra() : alMapa(); th.prepend(v); { const b = botonPant(); th.append(b); }
    linea = crea('div', 'v2nav', '', null); tb.prepend(linea); linea.onclick = e => { const b = e.target.closest('[data-n]'), q = b?.dataset.n; if (q) { q === 'int' ? CV().rutaCtl.inter() : CV().rutaCtl.tramo(+q); return setTimeout(pinta, 60); } e.target.closest('.act') ? CV().rutaSim?.pulsa() : CV().rutaSim?.abre(); };
    vals = crea('div', 'v2vals', '', null); vals.append(...$$('.swbar .swdesp, .swbar .swq, .swbar .swr, .swbar .swpal', el));
    dock = crea('nav', 'v2dock', DOCK.map(([k, t, i]) => `<button type="button" data-d="${k}">${i ? ic(i) : '<b>AP</b>'}<span>${t}</span></button>`).join(''), null); dock.setAttribute('aria-label', 'Mandos del simulador');
    tb.append(vals, dock);
    dock.onclick = e => { const k = e.target.closest('[data-d]')?.dataset.d; if (k === 'ap') CV().aipilot.abre(); if (k === 'mando') w('mando')?.click(); if (k === 'radio') abreHoja('Radio', radio); if (k === 'ruta') CV().rutaSim?.pulsa(); if (k === 'mas') abreHoja(CV().simwin.real ? 'Visión sintética' : 'Simulador', masSim); setTimeout(pinta, 80); };
  }
  if (el.classList.contains('min')) el._setMin(false);
  if (!el.classList.contains('full')) CV().simwin.grande(true);
  if ($('.simwin [data-v="no"][aria-pressed=true]')) $('.simwin [data-v="3dr"]').click();
  pinta();
}
// ---------- una sola ventana a pantalla completa: la vista 3D, el mapa en planta o el perfil vertical ----------
// En el simulador y en vuelo real (que abre la misma ventana de la visión sintética con los datos del GPS). Arriba queda una barra con la que se
// cambia de una a otra, los datos del vuelo y salir. Nada se para: el avión sigue volando
const SOLO = [['3d', '3D'], ['planta', 'Mapa'], ['perfil', 'Perfil']];
let soloK = null, soloA = null, barraS = null;
function solo(k) {
  const W = CV().simwin; if (k === soloK) k = null;
  if (!k) {
    if (!soloK) return; const a = soloA || {}; soloK = soloA = null; B.classList.remove('v2solo'); W?.el?.classList.remove('solo', 'solo-3d', 'solo-planta', 'solo-perfil');
    if (a.v && a.v !== '3dr') $(`.simwin [data-v="${a.v}"]`)?.click(); if (a.fs) CV().pantalla?.(false); if (a.real) W?.cierra();
    return ajustaSolo();
  }
  if (!hay()) return;
  if (!soloK) {
    soloA = {fs: CV().hayPantalla && !CV().enPantalla()}; if (soloA.fs) CV().pantalla(true);     // y sin las barras del aparato, si se puede
    if (modo === 'vuelo' && !W?.real) { soloA.real = true; W?.abre(null, true); }
    montaSim(); soloA.v = $('.simwin [data-v][aria-pressed=true]')?.dataset.v; if (soloA.v !== '3dr') $('.simwin [data-v="3dr"]')?.click();
  }
  soloK = k; const el = W.el; B.classList.add('v2solo'); el.classList.add('solo'); for (const [q] of SOLO) el.classList.toggle('solo-' + q, q === k);
  if (!barraS) {
    barraS = crea('div', 'v2sbar nodrag', `<div role="group" aria-label="Qué ventana">${SOLO.map(([q, t]) => `<button type="button" data-solo="${q}">${t}</button>`).join('')}</div><p></p><button type="button" class="sp" aria-label="Pausa"></button><button type="button" class="sx" title="Volver a las tres ventanas" aria-label="Volver a las tres ventanas">${ic('pantno', 24)}</button>`, null);
    barraS.onclick = e => { const q = e.target.closest('[data-solo]')?.dataset.solo; if (q) { if (q !== soloK) solo(q); } else if (e.target.closest('.sp')) pausa(); else if (e.target.closest('.sx')) solo(null); };
  }
  if (barraS.parentElement !== $('.tbody', el)) $('.tbody', el).prepend(barraS);
  for (const b of $$('[data-solo]', barraS)) b.setAttribute('aria-pressed', String(b.dataset.solo === k));
  pintaSolo(); ajustaSolo();
}
const ajustaSolo = () => { for (const t of [40, 250, 700]) setTimeout(() => { map.invalidateSize(); CV().vista?.ajusta?.(); CV().espejo?.tick?.(); CV().perfil?.mini?.(); }, t); pinta(); };
function pintaSolo() {
  if (!soloK || !barraS) return; const N = CV().vueloCtl.nav(), e = CV().vueloEstado?.() || {}, d = (t, v) => `<span><small>${t}</small> <b>${v}</b></span>`, real = CV().simwin?.real, U = CV().uv;
  const v = real ? N.gs : e.ias, a = N.alt ?? e.alt, h = real ? N.trk : e.hdg;
  pone($('p', barraS), `${N.to ? `<span class="to"><i>→</i> <b>${esc(N.to)}</b> ${n1(N.d)} NM</span>` : ''}${d(real ? 'GS' : 'VEL', v == null ? '–' : U.v(v))}${d('ALT', a == null ? '–' : Math.round(a / 10) * 10)}${d(real ? 'TRK' : 'RUMBO', h == null ? '–' : h3(h).slice(0, 3))}`);
  const p = $('.sp', barraS); p.hidden = !!real; pone(p, ic(CV().simPausado?.() ? 'sigue' : 'pausa', 22));
}
document.addEventListener('pantallacompleta', () => { if (soloK && soloA?.fs && !CV().enPantalla()) { soloA.fs = false; solo(null); } });      // (Esc en el navegador sale de las dos cosas)
addEventListener('keydown', e => { if (e.key === 'Escape' && soloK && !$('dialog[open]')) { e.preventDefault(); e.stopImmediatePropagation(); solo(null); } }, true);
document.addEventListener('aipilot', () => { if (dock) pinta(); });
// el botón de agrandar, en la esquina de cada ventana
function botonesSolo(el) {
  for (const [k, sel, t] of [['3d', '.svbox', 'la vista 3D'], ['planta', '.espejo', 'el mapa'], ['perfil', '.svpslot', 'el perfil vertical']]) {
    const c = $(sel, el); if (!c || $(':scope>.v2amp', c)) continue;
    const b = crea('button', `v2amp a-${k} nodrag`, ic('pant', 18), c); b.type = 'button'; b.title = `Ver ${t} a pantalla completa`; b.setAttribute('aria-label', b.title);
    b.addEventListener('pointerdown', e => e.stopPropagation()); b.onclick = e => { e.stopPropagation(); solo(k); };
  }
}
const filaSolo = () => ({t: 'Una ventana a pantalla completa', ops: SOLO, cual: () => soloK, elige: k => { hoja?.close(); solo(k); }});
const n1 = v => v.toFixed(1).replace('.', ','), h3 = v => String(Math.round(v) % 360 || 360).padStart(3, '0') + '°', durar = m => m == null ? '' : m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}` : `${Math.round(m)} min`;
const pone = (e, h) => { if (e && e._h !== h) e.innerHTML = e._h = h; };
const desvio = N => N.xt == null || N.directa || Math.abs(N.xt) < 0.1 ? '' : `<em>${n1(Math.abs(N.xt))} NM a la ${N.xt > 0 ? 'dcha.' : 'izda.'}</em>`;
// la línea de la ruta: a dónde vas y, a los lados, tramo anterior y siguiente; al final, interceptar (todo lo demás, al tocarla)
function tramos(N, R) {
  const i = CV().rutaActiva?.(), n = R?.pts?.length || 0, dir = R?.esDirecta, I = !!CV().rutaCtl.int, b = (k, t, x, d) => `<button type="button" class="nb${k === 'int' ? ' ni' : ''}" data-n="${k}" title="${t}" aria-label="${t}"${d}>${x}</button>`;
  // los botones no se rehacen con cada cifra (se perdería la pulsación): solo cambian los textos
  const k = [N.to, i, n, dir, I].join('|');
  if (linea._k !== k || !$('[data-v]', linea)) { linea._k = k; linea._h = null; linea.innerHTML = `${dir ? '' : b('-1', i > 0 ? 'Tramo anterior' : 'Ir al punto 1', '◀', i < 0 ? ' disabled' : '')}<b><i>→</i> ${esc(N.to)}</b>${dir ? '' : b('1', 'Tramo siguiente', '▶', i >= n - 2 ? ' disabled' : '')}<span data-v="0"></span><span data-v="1"></span><span data-v="2"></span><span data-v="3" class="a"></span><span data-v="4" class="h"></span>${b('int', I ? 'Dejar de interceptar e ir directo al punto' : 'Interceptar el tramo: cortar su línea y seguirla', '⤳<span class="bt"> Interceptar</span>', ` aria-pressed="${I}"`)}`; }
  [`${n1(N.d)} NM`, h3(N.b), desvio(N), durar(N.min), N.eta || ''].forEach((h, q) => { const e = $(`[data-v="${q}"]`, linea); pone(e, h); e.hidden = !h; });
}
function pintaSim() {
  if (!dock) return; botonesSolo(CV().simwin.el); pintaSolo(); const el = CV().simwin.el, real = CV().simwin.real, N = CV().vueloCtl.nav(), T = CV().simTomas?.(), R = CV().ruta;
  pone($('.v2volver span', el), real ? 'Vuelo real' : 'Simulador'); $('.v2volver', el).dataset.ver = 'v' + CV().verTxt;
  if (!T && N.to) tramos(N, R); else pone(linea, T ? `<b>Tomas y despegues</b><span>${esc(T.campo.icao || T.campo.n)}</span>${T.ultima ? '<span>la última</span>' : ''}`
    : `<span class="t">${R?.pts?.length > 1 ? esc(R.nombre()) : 'Sin ruta'}</span><button type="button" class="act">${ic('ruta', 18)}${R?.pts?.length > 1 ? 'Activar la ruta' : 'Elegir ruta'}</button>`);
  const p = k => $(`[data-d="${k}"]`, dock); p('ap').hidden = p('mando').hidden = real; { const m = CV().aipilot?.modo || 'val', b = p('ap'); b.setAttribute('aria-pressed', String(m === 'ap' || m === 'ia')); b.classList.toggle('ia', m === 'ia'); b.classList.toggle('pensando', !!CV().aipilot?.pensando); pone($('b', b), m === 'ia' ? 'AI' : m === 'man' ? 'MAN' : 'AP'); pone($('span', b), m === 'ia' ? (CV().aipilot.pensando ? 'Pensando' : 'AI-Pilot') : 'Piloto'); } p('mando').setAttribute('aria-pressed', String(pw('mando')())); p('ruta').setAttribute('aria-pressed', String(CV().rutaActiva?.() != null)); p('ruta').disabled = !!T;
  pone($('span', p('radio')), frec() || 'Radio');
}

// ---------- el vuelo real: el mapa en grande y lo justo encima ----------
const vue = crea('div', 'v2vuelo', `<header><button type="button" class="v2volver">${ic('atras', 20)}<span>Vuelo real</span></button><span class="rec"></span></header><button type="button" class="sig"></button>
  <div class="lado"><button type="button" class="tres" aria-label="Visión sintética en 3D">3D</button><button type="button" class="cen" aria-label="Centrar en el avión">${ic('yo', 26)}</button></div>
  <section><div class="nums"></div><button type="button" class="rad"></button><nav aria-label="Acciones en vuelo">${[['alt', 'Alternativos'], ['ruta', 'Ruta'], ['angel', 'Ángel'], ['mas', 'Más']].map(([k, t]) => `<button type="button" data-u="${k}">${ic(k)}<span>${t}</span></button>`).join('')}</nav></section>`, cont);
L.DomEvent.disableClickPropagation(vue); L.DomEvent.disableScrollPropagation(vue); { const b = botonPant(); b.classList.add('movil'); $('.lado', vue).prepend(b); }
const masVuelo = () => { const act = CV().rutaActiva?.() != null; return [
  filaPant(), filaSolo(),
  {t: 'Capas del mapa', ic: 'capas', hace: () => abreHoja('Capas', capas)}, {t: 'Radio', d: 'Frecuencias, llamadas y qué se oye', ic: 'radio', hace: () => abreHoja('Radio', radio)},
  act ? {t: 'Perfil de la ruta', ic: 'perfil', hace: () => CV().perfil?.open()} : null, {t: 'Listas de chequeo', ic: 'check', hace: () => CV().listas?.abre()}, {t: 'Volar juntos', ic: 'gente', hace: () => CV().juntos?.abre()},
  {t: 'Velocidades en', ops: Object.entries(CV().uv.OP), cual: () => CV().uv.id, elige: k => CV().uv.pon(k)}, {t: 'IA', ops: Object.entries(CV().angel?.IAM || {}), cual: () => CV().angel?.ia, elige: k => CV().angel?.ponIA(k)},
  {t: 'Terminar el vuelo', d: 'Apaga el GPS y guarda la grabación', ic: 'fin', mal: 1, hace: termina}].filter(Boolean); };
vue.addEventListener('click', e => {
  if (e.target.closest('.v2volver')) return alMapa(); if (e.target.closest('.sig')) return CV().rutaSim?.pulsa(); if (e.target.closest('.cen')) return CV().vueloCtl.centra(); if (e.target.closest('.rad')) return CV().radio?.abrir();
  if (e.target.closest('.tres')) { CV().simwin?.abre(null, true); setTimeout(montaSim, 30); return; }
  const k = e.target.closest('[data-u]')?.dataset.u; if (k === 'alt') CV().alternos?.abrir(); if (k === 'ruta') CV().rutaSim?.abre(); if (k === 'angel') CV().angel?.abre(); if (k === 'mas') abreHoja('Vuelo', masVuelo);
});
function pintaVuelo() {
  if (modo !== 'vuelo') return; const N = CV().vueloCtl.nav(), g = CV().vuelos?.grabando, R = CV().ruta;
  pone($('.rec', vue), !N.hay ? 'Buscando el GPS…' : g ? '<i></i> Grabando' : 'GPS'); $('.rec', vue).classList.toggle('mal', !N.hay);
  pone($('.sig', vue), !N.hay ? `<span class="txt">${esc(CV().vueloCtl.texto.replace(/🕹 Simular.*$/, '').slice(0, 220) || 'Esperando la primera posición.')}</span>` : N.to ? `<span><b><i>→</i> ${esc(N.to)}</b><small>${n1(N.d)} NM · ${h3(N.b)}${desvio(N) ? ' · ' + desvio(N) : ''}</small></span><span><b class="h">${N.eta || '–'}</b><small>${durar(N.min) || 'sin velocidad'}</small></span>` : `<span class="txt"><b>${R?.pts?.length > 1 ? 'Activar la ruta' : 'Sin ruta'}</b><small>${R?.pts?.length > 1 ? esc(R.nombre()) : 'Toca para elegir una guardada'}</small></span>`);
  pone($('.nums', vue), [[N.gs == null ? '–' : CV().uv.v(N.gs), `${CV().uv.u} suelo`], [N.alt == null ? '–' : Math.round(N.alt).toLocaleString('es-ES'), 'pies GPS'], [N.trk == null ? '–' : h3(N.trk), 'derrota']].map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join(''));
  const f = txtRadio(); pone($('.rad', vue), `${ic('radio', 20)}<span>${esc(f || 'Radio')}</span>`);
}

// ---------- al día ----------
function pinta() {
  for (const b of $$('[data-ir]', nav)) { const k = b.dataset.ir, h = hay(); b.setAttribute('aria-pressed', String(k === modo)); const viva = k !== modo && (k === 'sim' ? h === 'sim' : k === 'vuelo' ? h === 'real' : false); b.classList.toggle('viva', viva); b.title = viva ? (k === 'sim' ? 'En pausa: sigue donde lo dejaste' : 'El vuelo sigue y se está grabando') : ''; }
  const pau = $('.v2pau', der), par = !!CV().simPausado?.(); pone(pau, ic(par ? 'sigue' : 'pausa', 20)); pau.setAttribute('aria-label', par ? 'Seguir' : 'Pausa');
  const R = CV().ruta?.pts?.length || 0; { const q = ancho.matches && B.classList.contains('nolist') ? cont : $('.listHead'); if (bRuta.parentElement !== q) q.append(bRuta);
    let av = $('.avcaja'); if (!av && $('.avfilt')) { av = crea('div', 'avcaja', '', null); av.append(...$$('.avfilt')); L.DomEvent.disableClickPropagation(av); $('#list').before(av); }
    if (av && (av.parentElement === cont) !== (q === cont)) q === cont ? cont.append(av) : $('#list').before(av); }   // con la lista cerrada, sobre el mapa
  // qué significan los colores del mapa, siempre a la vista: si su ventana está cerrada, una tira con la leyenda (al tocarla, se abre)
  { const f = CV().meteoMapa?.ley?.() ? CV().meteoMapa : CV().capas?.ley?.() ? CV().capas : null, y = f?.ley(), P = f?.panel, ab = P?.isConnected && !P.classList.contains('oculto') && !P.classList.contains('min');
    ley.hidden = !y || ab || modo === 'sim'; ley._f = f;
    if (y) { const h = P?.querySelector('.tsum')?.textContent; pone(ley, `<header><b>${esc(y.t)}</b>${h ? `<em>${esc(h)}</em>` : ''}<button type="button" class="ab">Ver más</button><button type="button" class="v2x" title="Quitar estos colores del mapa" aria-label="Quitar estos colores del mapa">✕</button></header><p>${y.c.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('')}</p>`); } }
  { const q = !ley.hidden && $('.miniperfil:not(.enpanel):not(.enemb)'), r = q?.offsetWidth && !q.classList.contains('oculto') ? q.getBoundingClientRect() : null, l = ley.getBoundingClientRect(), c = cont.getBoundingClientRect(); ley.style.bottom = r && r.left < l.right + 8 && r.right > l.left && r.bottom > c.bottom - 420 ? `${Math.round(c.bottom - r.top + 10)}px` : ''; }
  const ed = !!CV().routeMode; pone(bRuta, ed ? `${ic('lapiz', 18)}<span>Editando ruta</span>` : `${ic('ruta', 18)}<span>${R ? 'Editar ruta' : 'Crear ruta'}</span>`);
  bRuta.classList.toggle('on', ed); bRuta.setAttribute('aria-pressed', String(ed)); bRuta.title = ed ? 'Pulsa para terminar de editar la ruta (no se borra)' : R ? 'Cambiar los puntos, las altitudes o la velocidad de la ruta' : 'Crear una ruta marcando los campos en el mapa';
  $('[data-c="lista"]', col).hidden = !(ancho.matches && B.classList.contains('nolist'));
  if (CV().simwin?.el && !CV().simwin.el.hidden) pintaSim(); pintaVuelo();
}
setInterval(() => {
  const h = hay();
  if (modo === 'sim' && h === 'real') return termina();                          // («Salir» de los ajustes: al mapa, sin encender el GPS)
  if (modo !== 'mapa' && !h) { clases(false); pon('mapa'); }
  if (modo === 'sim' && CV().simwin?.el && (!dock || !CV().simwin.el.contains(dock) || !CV().simwin.el.classList.contains('full'))) montaSim();
  if (modo === 'vuelo' && CV().simwin?.real && !dock) montaSim();
  pinta();
}, 500);
CV().modos = {solo, get soloK() { return soloK; }, crearRuta: () => { alMapa(); if (!CV().routeMode) $('.rbtn')?.click(); if (!ancho.matches) ponHoja('min'); pinta(); }, ir, get modo() { return modo; }, abreHoja, termina};
pon('mapa'); if (hay()) { pon(hay() === 'sim' ? 'sim' : 'vuelo'); clases(true); }      // (la app se cerró en vuelo: sigue en vuelo)
}
