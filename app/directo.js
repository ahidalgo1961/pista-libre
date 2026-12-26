{
// «Directo a»: una ventana, siempre a mano en el simulador y en vuelo, con listas de sitios a los que ir en línea recta, del más cercano al más lejano: los campos alternativos
// (con su viento y su pista), todos los campos, las radioayudas (VOR, DME, TACAN y NDB), los puntos VFR y los de la ruta. Y un buscador, que también entiende coordenadas.
// Ir a uno pone una ruta temporal de un solo tramo (gps.js, directoA) y guarda la que llevabas. Las radioayudas son las del AIP (data/radioayudas.json): sirven de punto de paso,
// la app no las sintoniza.
const CV = () => window.CV, esc = t => CV().esc(String(t ?? '')), rad = d => d * Math.PI / 180, nm = (a, b) => CV().km(a, b) / 1.852;
const sin = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), n1 = v => v.toFixed(1).replace('.', ','), p3 = v => String(Math.round((v + 360) % 360) || 360).padStart(3, '0');
const brg = (a, b) => { const d = rad(b.lon - a.lon); return Math.atan2(Math.sin(d) * Math.cos(rad(b.lat)), Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(d)) * 180 / Math.PI; };
// ---------- las radioayudas ----------
let nav = null, navMal = '', edic = '';
const frec = x => x.mhz ? `${x.mhz.toFixed(2).replace('.', ',')} MHz` : x.khz ? `${String(x.khz).replace('.', ',')} kHz` : `canal ${x.ch}`, TIPO = {L: 'NDB (localizador)'};
const punto = x => ({id: x.id, vfr: true, nav: true, icao: x.i, cod: x.i, ad: [], k: 'r', lat: x.lat, lon: x.lon, elev: null, obs: `${TIPO[x.t] || x.t} ${frec(x)}`, n: `${x.t === 'L' ? 'NDB' : x.t} ${x.n}`, x});
const carga = () => nav ? Promise.resolve(nav) : fetch('data/radioayudas.json').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(d => { edic = d.enmienda; navMal = ''; return nav = d.items.map(punto); }, e => { navMal = navigator.onLine === false ? 'sin conexión' : e.message; CV().log('directo', `radioayudas: ${e.message}`, 1); return []; });
// un punto de una ruta guardada, por su id («nav:CJN:40.372,-2.545»): el de la lista o, si no está cargada o ya no existe, el que dice el propio id
const deId = id => { const p = nav?.find(x => x.id === id); if (p) return p; const [, i, c] = String(id).split(':'), [lat, lon] = (c || '').split(',').map(Number); if (!nav) carga(); return i && isFinite(lat) && isFinite(lon) ? {id, vfr: true, nav: true, icao: i, cod: i, ad: [], k: 'r', lat, lon, elev: null, obs: 'Radioayuda', n: `Radioayuda ${i}`} : null; };

// ---------- las listas ----------
const TABS = [['alt', 'Alternativos', 'Los campos más cercanos, con su viento y la pista que usarías'], ['campos', 'Campos', 'Todos los campos, del más cercano al más lejano'], ['nav', 'VOR y NDB', 'Las radioayudas del AIP, con su frecuencia'], ['vfr', 'Puntos VFR', 'Los puntos de notificación, y los tuyos'], ['ruta', 'Mi ruta', 'Los puntos de la ruta que tienes puesta']];
const KT = 'pistalibre-directo-lista', MAXL = 40; let dlg = null, tab = '', busca = '', filas = [], vez = 0;
const desde = () => { const s = CV().simEstado?.(), g = CV().gpsPos, c = CV().map.getCenter(); return s ? {lat: s.lat, lon: s.lon, vuela: true} : g ? {lat: g.lat, lon: g.lon, vuela: document.body.classList.contains('vuelo')} : {lat: c.lat, lon: c.lng}; };
const cerca = (l, yo) => l.map(p => ({p, d: nm(yo, p)})).sort((a, b) => a.d - b.d).slice(0, MAXL);
// «40,5 -3,2», «40.5, -3.2», «N40 22 19 W3 32 40» o «402219N 0023240W»
function coords(t) {
  let m = t.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)[\s,;]+(-?\d{1,3}(?:[.,]\d+)?)$/); const pon = (a, b) => Math.abs(a) <= 90 && Math.abs(b) <= 180 ? CV().guia.ruta.punto(`usr:${a.toFixed(5)},${b.toFixed(5)}`) : null; if (m) return pon(+m[1].replace(',', '.'), +m[2].replace(',', '.'));
  m = t.toUpperCase().replace(/[°º'´’"”,;]/g, ' ').replace(/\s+/g, ' ').trim().match(/^([NS])? ?(\d{2}) ?(\d{2}) ?(\d{2}) ?([NS])? ?([EWO])? ?(\d{1,3}?) ?(\d{2}) ?(\d{2}) ?([EWO])?$/); if (!m || !(m[1] || m[5]) || !(m[6] || m[10])) return null;
  const a = +m[2] + m[3] / 60 + m[4] / 3600, b = +m[7] + m[8] / 60 + m[9] / 3600; return pon((m[1] || m[5]) === 'S' ? -a : a, (m[6] || m[10]) === 'E' ? b : -b);
}
// todo lo que se llama así, del más cercano a yo al más lejano: campos, radioayudas y puntos VFR; o unas coordenadas. También lo usa «Ruta óptima»
async function encuentra(busca, yo) {
    const c = coords(busca); if (c) return [{p: c, d: nm(yo, c)}]; const q = sin(busca).trim().split(/\s+/), [N, V] = await Promise.all([carga(), CV().puntosVfr.carga()]), va = p => { const t = sin(`${p.icao || ''} ${p.cod || ''} ${p.n} ${p.nom || ''} ${p.x?.n || ''}`); return q.every(w => t.includes(w)); };
    const l = cerca([...(CV().all || []), ...N, ...Object.values(V)].filter(va), yo), ex = sin(busca).trim(), es = r => sin(r.p.icao) === ex || sin(r.p.cod) === ex; return [...l.filter(es), ...l.filter(r => !es(r))];
}
async function lista(yo) {
  if (busca.trim().length >= 2) return encuentra(busca, yo);
  if (tab === 'alt') return (await CV().alternos.cercanosDe(yo, yo.gs)).map(x => ({p: x.a, d: x.d, alt: x}));
  if (tab === 'campos') return cerca((CV().all || []).filter(a => CV().catOf(a) !== 'heli'), yo);
  if (tab === 'nav') return cerca(await carga(), yo);
  if (tab === 'vfr') return cerca(Object.values(await CV().puntosVfr.carga()), yo);
  const R = CV().guia.ruta, P = R?.pts || []; return P.map((p, i) => ({p, i, d: nm(yo, p)}));
}
const tipo = p => p.nav ? p.obs : p.usr ? 'Coordenadas' : p.vfr ? `Punto VFR${p.ad?.length ? ` de ${p.ad.join(', ')}` : ''}${p.obs ? ` · ${p.obs}` : ''}` : [CV().CATS?.[CV().catOf(p)]?.label || '', p.rw?.length ? `pista ${Math.max(...p.rw.map(r => r.len || 0)) || '?'} m` : ''].filter(Boolean).join(' · ');
const nombre = p => p.nav ? `<b>${esc(p.icao)}</b> ${esc(p.x?.n || '')}` : p.vfr ? `<b>${esc(p.icao)}</b> ${esc(p.nom || '')}` : p.icao && !p.usr ? `<b>${esc(p.icao)}</b> ${esc(p.n)}` : `<b>${esc(p.usr ? `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`.replace(/\./g, ',').replace(', ', ' · ') : p.n)}</b>`;
function fila(r, k, yo) {
  const A = CV().alternos, x = r.alt, rt = tab === 'ruta' && busca.trim().length < 2, act = CV().rutaActiva?.(), aqui = r.d < 0.3;
  const b = yo.vuela ? `<button type="button" class="si" data-dk="ir" data-di="${k}"${aqui ? ' disabled' : ''} title="${rt && act != null ? 'Ir derecho a este punto y seguir la ruta desde él' : 'Dejar la ruta y seguir una temporal, en línea recta, a este sitio'}">${aqui ? 'Aquí' : 'Directo'}</button>` : `<button type="button" class="si" data-dk="mas" data-di="${k}" title="Añadirlo al final de la ruta">Añadir</button>`;
  return `<li class="dfila${x ? ` n-${x.ev.nivel}` : ''}">${x ? `<span class="altico">${A.mangaSvg(x.w, 34, x.ev.nivel)}</span>` : ''}<button type="button" class="dver" data-dk="ver" data-di="${k}" title="Verlo en el mapa"><span>${rt ? `${r.i + 1}. ` : ''}${nombre(r.p)}</span><small><b>${p3(brg(yo, r.p))}°</b> · ${n1(r.d)} NM · ${Math.max(1, Math.round(r.d / yo.gs * 60))} min</small>${x ? `<small class="altv n-${x.ev.nivel}">${x.w ? `Viento ${esc(A.vTxt(x.w))} · ${esc(A.NIVEL[x.ev.nivel])}${x.ev.txt ? ` · ${esc(x.ev.txt)}` : ""}` : "Sin datos de viento"}</small>` : `<small>${esc(tipo(r.p))}</small>`}</button>${b}</li>`;
}
async function pinta() {
  if (!dlg?.open) return; const mia = ++vez, yo = desde(), g = CV().gpsPos, q = s => dlg.querySelector(s), hay = busca.trim().length >= 2; yo.gs = g?.gs > 30 ? g.gs : CV().guia.ruta?.kt?.() || 90;
  for (const b of dlg.querySelectorAll('[data-dt]')) b.setAttribute('aria-pressed', String(!hay && b.dataset.dt === tab)); q('.dvuelve').hidden = !(yo.vuela && CV().guia.ruta?.hayPrevia); let L; try { L = await lista(yo); } catch (e) { CV().log('directo', e.message, 2); if (mia === vez) q('.dlis').innerHTML = `<p class="mal">No se ha podido hacer la lista: ${esc(e.message)}</p>`; return; }
  if (mia !== vez) return; filas = L; const vacio = hay ? 'No encuentro nada con ese nombre. También puedes escribir unas coordenadas: 40,5 -3,2.' : {alt: 'No hay campos a menos de 50 NM.', nav: navMal ? `No se han podido cargar las radioayudas (${esc(navMal)}).` : 'No hay radioayudas.', ruta: 'No tienes ninguna ruta puesta.'}[tab] || 'No hay nada cerca.';
  q('.dlis').innerHTML = L.length ? `<ul>${L.map((r, k) => fila(r, k, yo)).join('')}</ul>` : `<p>${vacio}</p>`;
  q('.dnota').textContent = `Desde ${yo.vuela || g ? 'tu posición' : 'el centro del mapa'}: rumbo verdadero, distancia y tiempo a ${CV().uv.txt(yo.gs)}. ${hay || tab === 'nav' ? `Radioayudas: AIP España, ENR 4.1 (${edic || 'ENAIRE'}); las de Portugal y Francia no están. La app no las sintoniza: son puntos de paso. Comprueba los NOTAM. ` : ''}${tab === 'alt' && !hay ? `Viento: METAR de menos de 3 h o, si no, el previsto. Límite de cruzado: ${CV().alternos.limite()} kt (en Filtros). Comprueba siempre la ficha del campo.` : ''}`;
}
function ir(r) {
  const R = CV().guia.ruta, act = CV().rutaActiva?.(); dlg.close();
  if (tab === 'ruta' && busca.trim().length < 2 && act != null && r.i > 0 && !R.esDirecta) { if (CV().rutaCtl.int) CV().rutaCtl.inter(); if (r.i - 1 !== act) CV().rutaCtl.tramo(r.i - 1 - act); CV().log('directo', `al punto ${r.i + 1} de la ruta`); return CV().toast(`Directo al punto ${r.i + 1}, ${R.nombreDe(r.p)}, y sigues la ruta desde ahí.`, 5000); }
  CV().log('directo', `a ${r.p.icao || r.p.n}`); CV().directoA(r.p);
}
function ver(r) {
  const sim = CV().modos?.modo === 'sim'; if (sim) return CV().espejo?.mira?.(r.p) && dlg.close(); dlg.close(); const m = CV().map; m.setView([r.p.lat, r.p.lon], Math.max(m.getZoom(), 11));
  L.popup({className: 'altpop'}).setLatLng([r.p.lat, r.p.lon]).setContent(`<div class="altp">${nombre(r.p)}<br><small>${esc(tipo(r.p))}</small></div>`).openOn(m);
}
function abre(k) {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja directo'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Directo a</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <button type="button" class="dvuelve" data-dk="vuelve" title="Dejar el directo y seguir con la ruta de antes" hidden>↩ Volver a la ruta de antes</button>
      <input type="search" class="dq" placeholder="Campo, VOR, punto o coordenadas" title="Buscar un campo, una radioayuda o un punto, o escribir unas coordenadas" aria-label="Buscar un sitio" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <div class="dtab" role="group" aria-label="Qué lista se ve">${TABS.map(([i, t, d]) => `<button type="button" data-dt="${i}" title="${d}">${t}</button>`).join('')}</div><div class="dlis"></div><p class="dnota"></p>`;
    let t = 0; const c = dlg.querySelector('.dq'); c.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { busca = c.value; pinta(); }, 180); }); dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('click', e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const T = e.target.closest('[data-dt]'), b = e.target.closest('[data-dk]'); if (T) { tab = T.dataset.dt; localStorage.setItem(KT, tab); busca = c.value = ''; dlg.querySelector('.dlis').textContent = 'Un momento…'; return pinta(); } if (!b) return;
      if (b.dataset.dk === 'vuelve') { dlg.close(); return CV().rutaCtl.vuelve(); } const r = filas[+b.dataset.di]; if (!r) return; if (b.dataset.dk === 'ir') ir(r); if (b.dataset.dk === 'ver') ver(r); if (b.dataset.dk === 'mas') { CV().addWaypoint(r.p); b.textContent = '✓'; }
    });
  }
  if (dlg.open) return; tab = TABS.some(([i]) => i === k) ? k : TABS.some(([i]) => i === localStorage.getItem(KT)) ? localStorage.getItem(KT) : 'alt'; busca = dlg.querySelector('.dq').value = ''; dlg.querySelector('.dlis').textContent = 'Un momento…'; dlg.showModal(); dlg.scrollTop = 0; pinta();
}
CV().directo = {encuentra, nombre, tipo, abre, deId, carga};
}
