{
// Puntos de notificación de cada campo: los oficiales (ENAIRE, openAIP), los añadidos por pilotos (data/puntos_com.json) y
// los tuyos, que creas aquí y se guardan en el dispositivo. Salen en la ficha del campo, en el mapa (con la ficha abierta;
// en vuelo, los de la salida y la llegada de la ruta) y, como los demás puntos VFR, al hacer una ruta y en las llamadas.
const CV = () => window.CV;
const P = () => CV().puntosVfr;
const esc = s => CV().esc(String(s ?? ''));
const rad = d => d * Math.PI / 180;
const NM = (a, b) => CV().km(a, b) / 1.852;
const rumbo = (a, b) => { const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat)), x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return String(Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360) || 360).padStart(3, '0'); };
const coord = p => `${CV().dms(p.lat, 'N', 'S')} ${CV().dms(p.lon, 'E', 'W')}`;
const fuente = p => p.mio ? 'tuyo' : p.src === 'ENAIRE' ? 'ENAIRE' : p.src || '';

// ---------- coordenadas escritas: «40.8647, -3.2917», «40°51'53"N 003°17'30"W» o «405153N 0031730W» ----------
function leeCoord(t) {
  t = String(t || '').trim().toUpperCase().replace(/[º˚]/g, '°').replace(/[’′´`]/g, "'").replace(/[”″“]|''/g, '"').replace(/\bO\b|(?<=[\d"'°\s])O(?=$|[\s,;])/g, 'W');
  const ok = (lat, lon) => isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? {lat: +lat.toFixed(5), lon: +lon.toFixed(5)} : null;
  const num = '(\\d+(?:[.,]\\d+)?)';
  let m = t.match(new RegExp(`^([+-]?\\d{1,2}[.]\\d+)\\s*[,;\\s]\\s*([+-]?\\d{1,3}[.]\\d+)$`)) || t.match(/^([+-]?\d{1,2},\d+)\s*[;\s]\s*([+-]?\d{1,3},\d+)$/);
  if (m) return ok(+m[1].replace(',', '.'), +m[2].replace(',', '.'));
  m = t.match(/^(\d{2})(\d{2})(\d{2}(?:\.\d+)?)\s*([NS])[\s,;]*(\d{3})(\d{2})(\d{2}(?:\.\d+)?)\s*([EW])$/);
  if (!m) m = t.match(new RegExp(`^(\\d{1,2})\\s*[°\\s]\\s*(?:${num}\\s*['\\s]\\s*(?:${num}\\s*"?)?)?\\s*([NS])[\\s,;.]*(\\d{1,3})\\s*[°\\s]\\s*(?:${num}\\s*['\\s]\\s*(?:${num}\\s*"?)?)?\\s*([EW])$`));
  if (!m) return null;
  const n = v => +(v || '0').replace(',', '.');
  if (n(m[2]) >= 60 || n(m[3]) >= 60 || n(m[6]) >= 60 || n(m[7]) >= 60) return null;
  return ok((+m[1] + n(m[2]) / 60 + n(m[3]) / 3600) * (m[4] === 'S' ? -1 : 1), (+m[5] + n(m[6]) / 60 + n(m[7]) / 3600) * (m[8] === 'W' ? -1 : 1));
}

// ---------- en la ficha del campo ----------
let ficha = null;
CV().puntosFicha = async a => { ficha = a; await P().carga(); if (ficha === a) { pinta(); enMapa(); } };
function pinta() {
  const box = document.getElementById('pnot'), a = ficha; if (!box || !a) return;
  const l = P().de(a).filter(p => NM(a, p) > 0.15).sort((x, y) => x.cod.localeCompare(y.cod));   // (el que está sobre el propio campo no dice nada)
  box.innerHTML = `<h3>Puntos de notificación</h3>
    ${l.length ? `<ul class="pnl">${l.map(p => `<li><b class="pnc">${esc(p.cod)}</b><span>${p.nom ? `${esc(p.nom)} · ` : ''}${esc(P().tipos[p.k] || '')}<br>
      <small>A ${NM(a, p).toFixed(1).replace('.', ',')} NM del campo, al ${rumbo(a, p)}° · ${coord(p)}${p.obs ? `<br>${esc(p.obs)}` : ''}${fuente(p) ? `<br>Fuente: ${esc(fuente(p))}` : ''}</small></span>
      <span class="pnb"><button type="button" class="btn ghost small" data-pn="ver" data-id="${esc(p.id)}">Ver</button>${[['s', 'Salir', 'Salir'], ['l', 'Llegar', 'Llegar']].map(([q, x]) => { const si = CV().salida.modo(q) === 'punto' && CV().salida.elegido(a, q)?.id === p.id, t = `${x} por ${esc(p.cod)} en el simulador${q === 'l' ? ' y en la tarjeta de llegada' : ''}`; return `<button type="button" class="btn ghost small" data-pn="por" data-q="${q}" data-id="${esc(p.id)}" aria-pressed="${si}" title="${t}" aria-label="${t}">${x}${si ? ' ✓' : ''}</button>`; }).join('')}${p.mio ? `<button type="button" class="btn ghost small" data-pn="edita" data-id="${esc(p.id)}">Editar</button>` : ''}</span></li>`).join('')}</ul>`
      : '<p class="empty">Sin puntos de notificación en la app. Si los conoces, créalos.</p>'}
    <p class="pna"><button type="button" class="btn small" data-pn="nuevo">+ Crear un punto</button>
      <button type="button" class="btn ghost small" data-pn="copia"${P().mios().length ? '' : ' hidden'}>Copiar mis puntos</button> <button type="button" class="btn ghost small" data-pn="pega">Pegar puntos</button></p>
    <p class="rev">Compruébalos con el campo o en su carta. Los que creas se guardan solo en este dispositivo; «Copiar» y «Pegar» sirven para pasarlos a otro.</p>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest?.('#pnot [data-pn]'); if (!b || !ficha) return;
  const k = b.dataset.pn, p = P().de(ficha).find(x => x.id === b.dataset.id);
  if (k === 'nuevo') edita({n: '', nom: '', k: 'o', obs: '', ad: ficha.icao || ficha.id});
  else if (k === 'edita') { const m = P().mios().find(x => x.id === b.dataset.id); if (m) edita({...m, ad: m.ad.join(', ')}); }
  else if (k === 'ver' && p) CV().map.flyTo([p.lat, p.lon], Math.max(CV().map.getZoom(), 13), {duration: 0.8});
  else if (k === 'por' && p) {
    const q = b.dataset.q, a = ficha, s = CV().salida; if (s.modo(q) !== 'punto' && s.elegido(a, q)?.id === p.id) s.pon(q, 'punto'); else s.elige(a, q, p.id); const si = s.elegido(a, q)?.id === p.id; pinta();
    CV().toast(si ? `${q === 's' ? 'Saldrás' : 'Llegarás'} por ${p.cod}. Se cambia aquí o en Ajustes → Simulador.` : `Ya no hay punto elegido para ${q === 's' ? 'salir de' : 'llegar a'} ${a.n}: como diga el campo.`, 4500);
  } else if (k === 'copia') {
    const t = JSON.stringify(P().mios());
    try { await navigator.clipboard.writeText(t); CV().toast('Tus puntos están copiados. En el otro aparato, abre la ficha de un campo y toca «Pegar puntos».', 5000); } catch { CV().pide({t: 'Copia tus puntos', v: t, d: 'No se han podido copiar solos: selecciona el texto y cópialo.', largo: true, ver: true}); }
  } else if (k === 'pega') pega(await CV().pide({t: 'Pegar puntos', e: 'El texto de «Copiar mis puntos»', d: 'Pega aquí el texto de «Copiar mis puntos» del otro aparato.', ok: 'Añadirlos', largo: true}) || '');
});
function pega(t) {
  if (!t.trim()) return;
  let l; try { l = JSON.parse(t); } catch { l = null; }
  const bien = (Array.isArray(l) ? l : []).filter(p => p && typeof p.id === 'string' && /^vfr:MIO:[^:]*:-?[\d.]+,-?[\d.]+$/.test(p.id) && p.n && isFinite(p.lat) && isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && Array.isArray(p.ad))
    .map(p => ({id: p.id, n: String(p.n).slice(0, 12), nom: String(p.nom || '').slice(0, 60), k: P().tipos[p.k] ? p.k : 'o', ad: p.ad.map(x => String(x).slice(0, 12)).slice(0, 4), lat: +p.lat, lon: +p.lon, el: null, obs: String(p.obs || '').slice(0, 200), src: 'propio'}));
  if (!bien.length) return CV().toast('Ese texto no tiene puntos de notificación.');
  const ids = new Set(bien.map(p => p.id));
  P().guarda([...P().mios().filter(p => !ids.has(p.id)), ...bien]); pinta(); enMapa();
  CV().toast(`${bien.length} punto${bien.length > 1 ? 's' : ''} añadido${bien.length > 1 ? 's' : ''}.`);
}

// ---------- crear o cambiar un punto ----------
let dlg = null, cur = null;
const val = s => dlg.querySelector(s).value.trim();
const lee = () => Object.assign(cur, {n: val('.pn-n').toUpperCase(), nom: val('.pn-nom'), k: val('.pn-k'), ad: val('.pn-ad').toUpperCase(), xy: val('.pn-xy'), obs: val('.pn-obs')});
function edita(p) {
  cur = p; if (cur.xy == null) cur.xy = p.lat != null ? coord(p) : '';
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg pndlg'}); document.body.append(dlg);
    dlg.addEventListener('submit', e => { e.preventDefault(); guarda(); });
    dlg.addEventListener('click', e => {
      const k = e.target.closest('[data-pd]')?.dataset.pd;
      if (k === 'no') dlg.close();
      else if (k === 'mapa') { lee(); dlg.close(); elige(); }
      else if (k === 'borra' && confirm(`¿Borrar el punto ${cur.n}?`)) { P().guarda(P().mios().filter(x => x.id !== cur.id)); dlg.close(); pinta(); enMapa(); CV().toast('Punto borrado.'); }
    });
  }
  dlg.innerHTML = `<form novalidate><h3>${p.id ? 'Cambiar el punto' : 'Nuevo punto de notificación'}</h3>
    <label>Nombre corto<input class="pn-n" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="W, NE, S-1…" value="${esc(p.n)}"></label>
    <label>Lugar<input class="pn-nom" maxlength="60" autocomplete="off" placeholder="Matarrubia" value="${esc(p.nom)}"></label>
    <label>Campo (código)<input class="pn-ad" maxlength="40" autocapitalize="characters" autocomplete="off" placeholder="LERM" value="${esc(p.ad)}"></label>
    <label>Tipo<select class="pn-k">${['o', 'p', 'l'].map(k => `<option value="${k}"${k === p.k ? ' selected' : ''}>${esc(P().tipos[k][0].toUpperCase() + P().tipos[k].slice(1))}</option>`).join('')}</select></label>
    <label>Coordenadas<input class="pn-xy" autocomplete="off" placeholder="40°51'53&quot;N 003°17'30&quot;W o 40.8647, -3.2917" value="${esc(p.xy)}"></label>
    <button type="button" class="btn ghost small" data-pd="mapa">📍 Elegir en el mapa</button>
    <label>Nota (altitud, referencia…)<input class="pn-obs" maxlength="200" autocomplete="off" placeholder="1.000 ft AGL, sobre la carretera" value="${esc(p.obs)}"></label>
    <p class="pnerr" role="alert"></p>
    <div class="pnbt">${p.id ? '<button type="button" class="btn ghost small" data-pd="borra">Borrar</button>' : ''}<button type="button" class="btn ghost small" data-pd="no">Cancelar</button><button type="submit" class="btn small">Guardar</button></div></form>`;
  if (!dlg.open) dlg.showModal();
}
// el campo puede ponerse por su código OACI o por el de la app; vale más de uno, separados por comas
const campo = t => CV().all.find(a => a.icao === t) || CV().byId[t] || CV().all.find(a => String(a.id).toUpperCase() === t);
function guarda() {
  lee();
  const mal = t => { dlg.querySelector('.pnerr').textContent = t; };
  if (!cur.n) return mal('Pon el nombre corto del punto (W, NE…).');
  if (/[:,<>]/.test(cur.n)) return mal('El nombre no puede llevar : , < ni >.');
  const xy = leeCoord(cur.xy); if (!xy) return mal('No entiendo las coordenadas. Escríbelas como 40°51\'53"N 003°17\'30"W o 40.8647, -3.2917, o elige el punto en el mapa.');
  const cods = cur.ad.split(/[\s,;]+/).filter(Boolean), as = cods.map(campo), malo = cods.find((c, i) => !as[i]);
  if (!cods.length) return mal('Di de qué campo es (su código, por ejemplo LERM).');
  if (malo) return mal(`No conozco el campo «${malo}».`);
  const lejos = as.find(a => NM(a, xy) > 40); if (lejos && !confirm(`El punto queda a ${Math.round(NM(lejos, xy))} NM de ${lejos.n}. ¿Guardarlo así?`)) return;
  const p = {id: cur.id || `vfr:MIO:${cur.n}-${Date.now().toString(36)}:${xy.lat},${xy.lon}`, n: cur.n, nom: cur.nom, k: cur.k, ad: as.map(a => a.icao || a.id), ...xy, el: null, obs: cur.obs, src: 'propio'};
  P().guarda([...P().mios().filter(x => x.id !== p.id), p]);
  dlg.close(); pinta(); enMapa(); CV().toast(`Punto ${p.n} guardado en ${as.map(a => a.icao || a.n).join(', ')}.`);
}
// elegir en el mapa: el siguiente toque (sin arrastrar) pone las coordenadas; Esc lo deja como estaba
function elige() {
  const c = CV().map.getContainer(); let ini = null;
  if (ficha && cur.lat == null && CV().map.getZoom() < 11) CV().map.setView([ficha.lat, ficha.lon], 12);
  const cartel = Object.assign(document.createElement('div'), {className: 'pnelige', innerHTML: `<span>Toca en el mapa dónde está ${cur.n ? `<b>${esc(cur.n)}</b>` : 'el punto'}</span><button type="button">Cancelar</button>`});
  c.append(cartel); c.classList.add('eligiendo'); cartel.scrollIntoView({block: 'nearest'});
  const fin = xy => {
    c.removeEventListener('pointerdown', dn, true); c.removeEventListener('click', cl, true); removeEventListener('keydown', tecla, true);
    cartel.remove(); c.classList.remove('eligiendo');
    if (xy) Object.assign(cur, xy, {xy: coord(xy)});
    edita(cur);
  };
  const dn = e => { ini = {x: e.clientX, y: e.clientY}; };
  const cl = e => {
    if (cartel.contains(e.target)) { e.stopPropagation(); return e.target.closest('button') && fin(null); }
    if (e.target.closest('.leaflet-control, .tpanel, .movible')) return;       // los botones y las ventanas siguen funcionando
    e.stopPropagation(); e.preventDefault();
    if (!ini || Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 8) return;   // era un arrastre del mapa
    const q = CV().map.mouseEventToLatLng(e); fin({lat: +q.lat.toFixed(5), lon: +q.lng.toFixed(5)});
  };
  const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); fin(null); } };
  c.addEventListener('pointerdown', dn, true); c.addEventListener('click', cl, true); addEventListener('keydown', tecla, true);
}

// ---------- en el mapa, sin estar editando la ruta: los del campo de la ficha y, en vuelo, los de la salida y la llegada ----------
let capa = null, firma = '';
function enMapa() {
  const map = CV().map, d = document.getElementById('detail'), R = CV().ruta?.pts || [], cs = [];
  if (!CV().edMapa()) {
    if (ficha && d && !d.hidden) cs.push(ficha);
    if (document.body.classList.contains('vuelo') && R.length > 1) cs.push(R[0], R[R.length - 1]);
  }
  const l = [...new Set(cs.filter(a => !a.vfr && !a.usr).flatMap(a => P().de(a).filter(p => NM(a, p) > 0.15)))], f = l.map(p => [p.id, p.lat, p.lon, p.icao, p.n].join()).join('|');
  if (f === firma) return; firma = f;
  capa?.remove(); capa = null; if (!l.length) return;
  capa = L.layerGroup(l.map(p => L.marker([p.lat, p.lon], {keyboard: false, interactive: false, title: p.n,
    icon: L.divIcon({className: `vfrpt pnfijo k${p.k}${p.mio ? ' mio' : ''}`, html: `<i></i><span>${esc(p.icao)}</span>`, iconSize: [16, 16], iconAnchor: [8, 10]})}))).addTo(map);
}
setInterval(() => { if (document.body.classList.contains('vuelo') && CV().ruta?.pts?.length > 1) P().carga().then(enMapa); else enMapa(); }, 1500);
CV().puntosLee = leeCoord;
}
