{
// El libro de vuelo, con las columnas del libro europeo de licencias (Part-FCL, AMC1 FCL.050). Se rellena solo con los vuelos REALES de la
// caja negra del avión (caja.js) que tienen despegue y toma; los del simulador no cuentan. Lo que la caja no sabe (matrícula si no estaba
// puesta, función a bordo, nombre del piloto al mando, observaciones) se completa a mano en cada vuelo, y se pueden añadir vuelos hechos sin la app.
//  · Tiempo de vuelo: del primer despegue a la última toma que ve la app (el libro oficial cuenta de calzos a calzos: se dice al pie).
//  · Noche: el rato con el sol más de 6° bajo el horizonte (fin y principio del crepúsculo civil); las tomas de noche, igual.
//  · Experiencia reciente (FCL.060): tomas de los últimos 90 días, para llevar pasajeros hacen falta 3.
// Además, el repaso de cada vuelo en el mapa (una barra mueve el avión por su traza con la hora, la altitud y la velocidad) y todos tus vuelos a la vez.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), K = 'pistalibre-libro', KP = 'pistalibre-libro-piloto';
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const datos = () => lee(K, {ed: {}, man: []}), guarda = d => localStorage.setItem(K, JSON.stringify(d));
const hm = ms => new Date(ms).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'UTC'}), fecha = ms => new Date(ms).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'});
const hh = min => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`, mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pl = (n, s, p = s + 's') => `${n} ${n === 1 ? s : p}`;
const FUN = [['pic', 'Piloto al mando'], ['dual', 'Con instructor (doble mando)'], ['copi', 'Copiloto'], ['fi', 'Instructor']];
const noche = (lat, lon, t) => CV().sol.pos(lat, lon, t).h < -6;

// ---------- de la caja negra al libro ----------
let cache = new Map();
async function deCaja() {
  const C = CV().caja; if (!C) throw new Error('la caja negra del avión no está cargada');
  const L = (await C.lista()).filter(m => !m.sim && m.fin !== false && m.desp > 0), I = Object.fromEntries(C.COL.map(([k], i) => [k, i])), out = [];
  for (const m of L) {
    if (cache.has(m.id + m.t1)) { out.push(cache.get(m.id + m.t1)); continue; }
    const {F, E} = await C.lee(m.id), d = E.filter(x => x.k === 'desp'), t = E.filter(x => x.k === 'toma'); if (!d.length || !t.length) continue;
    const t0 = d[0].t, t1 = t.at(-1).t, at = (ms) => F.reduce((b, f) => Math.abs(f[I.t] - ms) < Math.abs(b[I.t] - ms) ? f : b, F[0]);
    let nmin = 0; for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i]; if (a[I.t] >= t0 && b[I.t] <= t1 && b[I.t] - a[I.t] < 60e3 && noche(b[I.lat], b[I.lon], b[I.t])) nmin += (b[I.t] - a[I.t]) / 60000; }
    const tn = t.filter(x => { const f = at(x.t); return noche(f[I.lat], f[I.lon], x.t); }).length;
    const v = {id: m.id, caja: true, t0, t1, de: m.sale || '?', a: m.llega || '?', tipo: m.avion?.n || '', min: (t1 - t0) / 60000, tomas: t.length, tomasN: tn, nocheMin: nmin, nm: m.nm || 0};
    cache.set(m.id + m.t1, v); out.push(v);
  }
  return out;
}
async function vuelos() {
  const D = datos(), P = lee(KP, {}), mat = CV().aeronaves?.matricula?.() || '';
  const L = [...await deCaja(), ...D.man.map(x => ({...x, man: true}))].map(v => ({fun: 'pic', pic: v.fun === 'dual' ? '' : P.nombre || 'YO', mat, obs: '', ...v, ...(D.ed[v.id] || {})}));
  return L.sort((a, b) => b.t0 - a.t0);
}
const totales = L => { const h90 = Date.now() - 90 * 864e5; return {n: L.length, min: L.reduce((s, v) => s + v.min, 0), tomas: L.reduce((s, v) => s + (v.tomas || 0), 0), noche: L.reduce((s, v) => s + (v.nocheMin || 0), 0),
  pic: L.filter(v => v.fun === 'pic').reduce((s, v) => s + v.min, 0), dual: L.filter(v => v.fun === 'dual').reduce((s, v) => s + v.min, 0), t90: L.filter(v => v.t1 >= h90).reduce((s, v) => s + (v.tomas || 0), 0)}; };

// ---------- CSV con las columnas del libro europeo ----------
function csv(L) {
  const c = s => `"${String(s ?? '').replace(/"/g, '""')}"`, F = Object.fromEntries(FUN);
  const cab = ['Fecha', 'Salida: lugar', 'Salida: hora UTC', 'Llegada: lugar', 'Llegada: hora UTC', 'Tipo', 'Matrícula', 'Monomotor monopiloto', 'Tiempo total de vuelo', 'Piloto al mando (nombre)', 'Tomas de día', 'Tomas de noche', 'Noche', 'Piloto al mando', 'Copiloto', 'Doble mando', 'Instructor', 'Observaciones'];
  const f = v => [fecha(v.t0), v.de, hm(v.t0), v.a, hm(v.t1), v.tipo, v.mat, hh(v.min), hh(v.min), v.pic, (v.tomas || 0) - (v.tomasN || 0), v.tomasN || 0, hh(v.nocheMin || 0), v.fun === 'pic' ? hh(v.min) : '', v.fun === 'copi' ? hh(v.min) : '', v.fun === 'dual' ? hh(v.min) : '', v.fun === 'fi' ? hh(v.min) : '', [v.obs, v.caja && !(datos().ed[v.id]?.min) ? '(tiempo de la app, de despegue a toma)' : ''].filter(Boolean).join(' ')];
  return '\ufeff' + [cab, ...[...L].reverse().map(f)].map(r => r.map(c).join(';')).join('\r\n');
}

// ---------- la ventana ----------
let dlg = null, lista = [];
async function pinta() {
  const o = dlg.querySelector('.lbcuerpo'); o.innerHTML = '<p>Leyendo la caja negra…</p>';
  try { lista = await vuelos(); } catch (x) { CV().log?.('libro', `fallo: ${x.message}`, 2); o.innerHTML = `<p class="lbmal">No se ha podido leer la caja negra del avión: ${esc(x.message)}</p>`; return; }
  const T = totales(lista), P = lee(KP, {});
  o.innerHTML = `<p class="lbtot"><b>${pl(lista.length, 'vuelo')}</b> · <b>${hh(T.min)}</b> h en total (al mando ${hh(T.pic)}, doble mando ${hh(T.dual)}, de noche ${hh(T.noche)}) · <b>${pl(T.tomas, 'toma')}</b></p>
    <p class="${T.t90 >= 3 ? 'lbok' : 'lbmal'}">Últimos 90 días: ${pl(T.t90, 'toma')}. ${T.t90 >= 3 ? 'Puedes llevar pasajeros (hacen falta 3, FCL.060).' : 'Para llevar pasajeros hacen falta 3 despegues y tomas en 90 días (FCL.060).'}</p>
    <div class="lbbar"><label title="El nombre que se pone como piloto al mando en tus vuelos">Tu nombre <input class="lbnom" value="${esc(P.nombre || '')}" maxlength="40" title="Tu nombre, para la columna «piloto al mando»"></label>
      <button type="button" class="btn small lbcsv" title="Descarga el libro en CSV, con las columnas del libro europeo, para una hoja de cálculo">CSV</button>
      <button type="button" class="btn small lbtodos" title="Pinta en el mapa todos tus vuelos reales a la vez">Todos en el mapa</button>
      <button type="button" class="btn small lbmas" title="Apunta un vuelo hecho sin la app">Añadir un vuelo</button></div>
    ${lista.length ? `<div class="lbtabla"><table><thead><tr><th>Fecha</th><th>De – a</th><th>UTC</th><th>Tiempo</th><th>Tomas</th><th>Avión</th><th></th></tr></thead><tbody>${lista.map((v, i) => `<tr>
      <td>${fecha(v.t0)}</td><td>${esc(v.de)} – ${esc(v.a)}</td><td>${hm(v.t0)}–${hm(v.t1)}</td><td>${hh(v.min)}${v.nocheMin >= 1 ? ` <small title="De noche">(${hh(v.nocheMin)} N)</small>` : ''}</td><td>${pl(v.tomas || 0, 'toma')}</td><td>${esc(v.tipo)} ${esc(v.mat)}</td>
      <td><button type="button" class="btn small" data-lbed="${i}" title="Matrícula, función, piloto al mando y observaciones">Editar</button>${v.caja ? ` <button type="button" class="btn small" data-lbver="${i}" title="Repasa el vuelo en el mapa con una barra que mueve el avión">Repasar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<p>Todavía no hay vuelos reales con despegue y toma en la caja negra. Los del simulador no van al libro.</p>'}
    <p class="lbpie">El tiempo de la app va del despegue a la toma; el libro oficial cuenta de calzos a calzos: corrígelo en «Editar» si lo necesitas. Noche: sol más de 6° bajo el horizonte. Se guarda solo en este aparato: descarga el CSV de vez en cuando.</p>`;
}
function editor(v) {
  const nuevo = !v, x = v || {id: 'm' + Date.now(), t0: Date.now() - 3600e3, t1: Date.now(), de: '', a: '', tipo: CV().aeronaves?.actual?.corto || '', mat: CV().aeronaves?.matricula?.() || '', tomas: 1, tomasN: 0, nocheMin: 0, fun: 'pic', pic: lee(KP, {}).nombre || 'YO', obs: ''};
  const iso = ms => new Date(ms).toISOString().slice(0, 16), f = document.createElement('form'); f.className = 'lbform';
  f.innerHTML = `<h3>${nuevo ? 'Añadir un vuelo' : `Vuelo del ${fecha(x.t0)}`}</h3>
    ${nuevo || x.man ? `<label>Salida (UTC) <input type="datetime-local" name="t0" value="${iso(x.t0)}" required title="Fecha y hora de salida, en UTC"></label><label>Llegada (UTC) <input type="datetime-local" name="t1" value="${iso(x.t1)}" required title="Fecha y hora de llegada, en UTC"></label>
      <label>De <input name="de" value="${esc(x.de)}" required title="Campo de salida"></label><label>A <input name="a" value="${esc(x.a)}" required title="Campo de llegada"></label><label>Tomas <input type="number" name="tomas" min="0" value="${x.tomas}" title="Número de tomas"></label>
      <label>De noche, tomas <input type="number" name="tomasN" min="0" value="${x.tomasN || 0}" title="Cuántas de las tomas fueron de noche"></label><label>De noche, minutos <input type="number" name="nocheMin" min="0" value="${Math.round(x.nocheMin || 0)}" title="Minutos de vuelo de noche"></label>`
      : `<label title="Para corregirlo a calzos">Minutos de vuelo <input type="number" name="min" min="1" value="${Math.round(x.min)}" title="Tiempo de vuelo en minutos (la app pone de despegue a toma)"></label>`}
    <label>Tipo <input name="tipo" value="${esc(x.tipo)}" title="Tipo de avión"></label><label>Matrícula <input name="mat" value="${esc(x.mat)}" title="Matrícula del avión"></label>
    <label>Función <select name="fun" title="Tu función a bordo">${FUN.map(([k, t]) => `<option value="${k}"${x.fun === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Piloto al mando <input name="pic" value="${esc(x.pic)}" title="Nombre del piloto al mando (YO si eres tú)"></label><label class="lbobs">Observaciones <input name="obs" value="${esc(x.obs)}" title="Lo que quieras apuntar"></label>
    <div class="lbbar"><button class="btn" title="Guardar los cambios">Guardar</button><button type="button" class="btn lbno" title="Cerrar sin guardar">Cancelar</button>${x.man ? '<button type="button" class="btn lbborra" title="Quitar este vuelo del libro">Borrar</button>' : ''}</div>`;
  const o = dlg.querySelector('.lbcuerpo'); o.prepend(f); f.scrollIntoView({block: 'nearest'});
  f.querySelector('.lbno').onclick = () => f.remove();
  f.querySelector('.lbborra')?.addEventListener('click', () => { const D = datos(); D.man = D.man.filter(m => m.id !== x.id); guarda(D); pinta(); });
  f.onsubmit = e => { e.preventDefault(); const g = Object.fromEntries(new FormData(f)), D = datos();
    const comun = {tipo: g.tipo, mat: g.mat, fun: g.fun, pic: g.pic, obs: g.obs};
    if (nuevo || x.man) { const t0 = Date.parse(g.t0 + 'Z'), t1 = Date.parse(g.t1 + 'Z'); if (!(t1 > t0)) return CV().toast('La llegada tiene que ser después de la salida.', 4000);
      const m = {id: x.id, t0, t1, de: g.de, a: g.a, min: (t1 - t0) / 60000, tomas: +g.tomas || 0, tomasN: +g.tomasN || 0, nocheMin: +g.nocheMin || 0, ...comun}; D.man = [...D.man.filter(y => y.id !== x.id), m]; }
    else D.ed[x.id] = {...comun, ...(+g.min > 0 ? {min: +g.min} : {})};
    guarda(D); pinta(); CV().toast('Libro de vuelo guardado.', 2000); };
}
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja libdlg'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Libro de vuelo</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><div class="lbcuerpo"></div>`;
    dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('click', async e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lbed != null) editor(lista[+b.dataset.lbed]);
      else if (b.dataset.lbver != null) { dlg.close(); repasa(lista[+b.dataset.lbver].id); }
      else if (b.classList.contains('lbmas')) editor(null);
      else if (b.classList.contains('lbcsv')) CV().descarga(csv(lista), 'text/csv;charset=utf-8', `libro-de-vuelo-${new Date().toISOString().slice(0, 10)}.csv`);
      else if (b.classList.contains('lbtodos')) { dlg.close(); todos(); }
    });
    dlg.addEventListener('change', e => { if (e.target.classList.contains('lbnom')) { localStorage.setItem(KP, JSON.stringify({nombre: e.target.value.trim()})); pinta(); } });
  }
  if (!dlg.open) dlg.showModal(); pinta();
}

// ---------- repasar un vuelo en el mapa ----------
let capa = null, barra = null;
function quita() { capa?.remove(); capa = null; barra?.remove(); barra = null; }
async function repasa(id) {
  const C = CV().caja, map = CV().map; quita();
  const {F} = await C.lee(id), I = Object.fromEntries(C.COL.map(([k], i) => [k, i])), P = F.filter(f => f[I.lat] != null);
  if (P.length < 2) return CV().toast('Ese vuelo no tiene recorrido que enseñar.', 4000);
  capa = L.layerGroup().addTo(map); const ll = P.map(f => [f[I.lat], f[I.lon]]);
  L.polyline(ll, {color: '#1d4ed8', weight: 3, opacity: .85}).addTo(capa);
  const yo = L.circleMarker(ll[0], {radius: 8, color: '#fff', weight: 2, fillColor: '#dc2626', fillOpacity: 1}).addTo(capa);
  map.fitBounds(L.latLngBounds(ll).pad(0.1));
  barra = document.createElement('div'); barra.className = 'lbrepaso';
  barra.innerHTML = `<div class="lbdato"></div><input type="range" min="0" max="${P.length - 1}" value="0" title="Mueve el avión por su traza" aria-label="Momento del vuelo"><button type="button" class="btn small" title="Dejar de repasar el vuelo">✕</button>`;
  document.body.append(barra);
  const dato = barra.querySelector('.lbdato'), v = (f, k) => f[I[k]], pon = i => { const f = P[i], alt = v(f, 'ind') ?? v(f, 'altg'); yo.setLatLng(ll[i]);
    dato.textContent = `${hm(v(f, 't'))} UTC · ${alt != null ? mil(alt) + ' ft' : 'altitud sin dato'} · ${v(f, 'gs') != null ? Math.round(v(f, 'gs')) + ' kt' : 'velocidad sin dato'}${v(f, 'vs') != null ? ` · ${v(f, 'vs') > 0 ? '+' : ''}${mil(v(f, 'vs'))} ft/min` : ''}${v(f, 'acc') > 50 ? ' · GPS impreciso' : ''}`; };
  barra.querySelector('input').oninput = e => pon(+e.target.value); barra.querySelector('button').onclick = quita; pon(0);
}
// ---------- todos los vuelos a la vez: donde más se ha volado, más intenso ----------
async function todos() {
  const C = CV().caja, map = CV().map; quita();
  const L0 = (await C.lista()).filter(m => !m.sim); if (!L0.length) return CV().toast('Todavía no hay vuelos reales grabados.', 4000);
  capa = L.layerGroup().addTo(map); const I = Object.fromEntries(C.COL.map(([k], i) => [k, i])), B = L.latLngBounds([]);
  for (const m of L0) { const {F} = await C.lee(m.id), ll = F.filter(f => f[I.lat] != null).filter((_, i) => i % 5 === 0).map(f => [f[I.lat], f[I.lon]]); if (ll.length < 2) continue; ll.forEach(p => B.extend(p)); L.polyline(ll, {color: '#dc2626', weight: 4, opacity: .25}).addTo(capa); }
  if (B.isValid()) map.fitBounds(B.pad(0.1));
  barra = document.createElement('div'); barra.className = 'lbrepaso'; barra.innerHTML = `<div class="lbdato">${L0.length} vuelos reales: más rojo, más veces por ahí.</div><button type="button" class="btn small" title="Quitar los vuelos del mapa">✕</button>`;
  document.body.append(barra); barra.querySelector('button').onclick = quita;
}

CV().libro = {abre, vuelos, csv, repasa, todos, totales};
}
