{
// Vuelos grabados: en modo vuelo, mientras la ruta está activada, se graba el track (posición, altitud GPS, velocidad y
// trayectoria) cada pocos segundos, y se guarda en el dispositivo sobre la marcha (si se cierra la app, no se pierde;
// al volver con la ruta aún activada, sigue el mismo vuelo). «Mis vuelos»: verlos en el mapa, exportarlos en GPX o borrarlos.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const LKEY = 'pistalibre-vuelos', PK = id => `pistalibre-vuelo-${id}`, MAX = 30;
const R_NM = 3440.065, rad = d => d * Math.PI / 180;
const nm = (a, b) => { const dφ = rad(b[1] - a[1]), dλ = rad(b[2] - a[2]);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dλ / 2) ** 2; return 2 * R_NM * Math.asin(Math.sqrt(h)); };
const lista = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch { return []; } };
const ponLista = l => localStorage.setItem(LKEY, JSON.stringify(l));
const carga = id => { try { return JSON.parse(localStorage.getItem(PK(id)) || '[]'); } catch { return []; } };

// ---------- grabación ----------
// cada punto: [t (s, Unix), lat, lon, altitud GPS (ft o null), GS (kt), trayectoria (°)]
let cur = null, buf = [], guardado = 0;
function guarda() {
  if (!cur) return;
  const l = lista().filter(v => v.id !== cur.id); l.unshift(cur);
  for (;;) {
    try { localStorage.setItem(PK(cur.id), JSON.stringify(buf)); ponLista(l.slice(0, MAX)); break; }
    catch {   // sin sitio: se borra el vuelo más antiguo (nunca el actual)
      const v = l.length > 1 ? l.pop() : null; if (!v) break; localStorage.removeItem(PK(v.id));
    }
  }
  for (const v of l.slice(MAX)) localStorage.removeItem(PK(v.id));
  guardado = Date.now();
}
function punto(p, activa) {
  if (!activa) { if (cur) fin(); return; }
  const t = Math.round((CV().ahora?.() ?? Date.now()) / 1000);
  // un salto de la hora (p. ej. al cambiarla en el simulador) cierra el vuelo y empieza otro
  if (cur && (t < cur.t1 - 60 || t - cur.t1 > 1800)) fin();
  if (!cur) {
    // si la app se cerró en vuelo y vuelve con la ruta activada (menos de 30 min después), sigue el mismo vuelo
    const u = lista()[0];
    if (u && !u.fin && !!u.sim === !!p.sim && Math.abs(t - u.t1) < 1800) { cur = u; buf = carga(u.id); }
    else {
      const pts = CV().ruta?.pts || [], nom = q => q.icao || q.n;
      cur = {id: String(Date.now()), n: p.nombre ? p.nombre : pts.length >= 2 ? `${nom(pts[0])} → ${nom(pts.at(-1))}` : 'Vuelo', t0: t, t1: t, nm: 0, maxAlt: null, sim: !!p.sim,
        ruta: p.nombre ? [] : pts.map(q => ({lat: q.lat, lon: q.lon, n: nom(q)}))};
      buf = [];
      CV().toast(`Grabando el vuelo${p.sim ? ' (simulado)' : ''}: lo tendrás en «Mis vuelos».`);
    }
  }
  const nuevo = [t, +p.lat.toFixed(5), +p.lon.toFixed(5), p.alt ?? null, p.gs != null ? Math.round(p.gs) : null, p.trk != null ? Math.round(p.trk) : null];
  const u = buf.at(-1);
  // un punto cada 5 s si te mueves (más de 30 m), y al menos uno cada 30 s
  if (u && (t - u[0] < 5 || (nm(u, nuevo) < 0.016 && t - u[0] < 30))) return;
  if (u) cur.nm += nm(u, nuevo);
  buf.push(nuevo); cur.t1 = t;
  if (nuevo[3] != null) cur.maxAlt = Math.max(cur.maxAlt ?? -1e9, nuevo[3]);
  if (Date.now() - guardado > 20e3 || buf.length === 1) guarda();
}
function fin() {
  if (!cur) return;
  cur.fin = true; guarda();
  if (buf.length > 1) CV().toast(`Vuelo grabado: ${cur.n}, ${dur(cur)}, ${Math.round(cur.nm)} NM. Está en «Mis vuelos».`);
  else { ponLista(lista().filter(v => v.id !== cur.id)); localStorage.removeItem(PK(cur.id)); }
  cur = null; buf = [];
}
addEventListener('pagehide', () => { if (cur) guarda(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && cur) guarda(); });

// ---------- Mis vuelos ----------
const dur = v => { const m = Math.round((v.t1 - v.t0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const fecha = s => new Date(s * 1000).toLocaleString('es-ES', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
let capa = null, dlg = null;
function ver(v) {
  const map = CV().map, b = v.id === cur?.id ? buf : carga(v.id);
  capa?.remove();
  if (!b.length) return CV().toast('Ese vuelo no tiene puntos.');
  const ll = b.map(q => [q[1], q[2]]);
  capa = L.layerGroup([
    L.polyline(ll, {color: '#fff', weight: 7, opacity: 0.9, interactive: false}),
    L.polyline(ll, {color: v.sim ? '#ea580c' : '#2563eb', weight: 3.5, opacity: 1, interactive: false}),
    L.circleMarker(ll[0], {radius: 6, color: '#fff', weight: 2, fillColor: '#16a34a', fillOpacity: 1, interactive: false}),
    L.circleMarker(ll.at(-1), {radius: 6, color: '#fff', weight: 2, fillColor: '#dc2626', fillOpacity: 1, interactive: false}),
  ]).addTo(map);
  map.fitBounds(L.latLngBounds(ll).pad(0.15));
  CV().toast(`${v.n} · ${fecha(v.t0)}: verde la salida, rojo el final. «Quitar del mapa» en Mis vuelos.`);
}
function gpx(v) {
  const b = v.id === cur?.id ? buf : carga(v.id), x = s => String(s).replace(/[<>&"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'})[c]);
  const iso = s => new Date(s * 1000).toISOString().replace('.000', '');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Pista Libre" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${x(v.n)}</name><time>${iso(v.t0)}</time></metadata>
${(v.ruta || []).length >= 2 ? `  <rte><name>Ruta planificada: ${x(v.n)}</name>
${v.ruta.map(q => `    <rtept lat="${q.lat}" lon="${q.lon}"><name>${x(q.n)}</name></rtept>`).join('\n')}
  </rte>\n` : ''}  <trk><name>${x(v.n)}${v.sim ? ' (simulado)' : ''}</name><trkseg>
${b.map(q => `    <trkpt lat="${q[1]}" lon="${q[2]}">${q[3] != null ? `<ele>${Math.round(q[3] * 0.3048)}</ele>` : ''}<time>${iso(q[0])}</time></trkpt>`).join('\n')}
  </trkseg></trk>
</gpx>
`;
  const d = new Date(v.t0 * 1000), two = n => String(n).padStart(2, '0');
  CV().ruta.download(body, 'application/gpx+xml', `vuelo-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}-${v.n.replace(/[^\w-]+/g, '_').slice(0, 40)}.gpx`);
}
function abrir() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg rutasdlg vuelosdlg'});
    document.body.append(dlg);
    dlg.addEventListener('click', e => {
      if (e.target === dlg || e.target.closest('.rdx')) return dlg.close();
      if (e.target.closest('.vquita')) { capa?.remove(); capa = null; return pinta(); }
      const b = e.target.closest('[data-v]'); if (!b) return;
      const v = lista().find(q => q.id === b.dataset.v); if (!v) return;
      if (b.dataset.k === 'ver') { dlg.close(); ver(v); }
      else if (b.dataset.k === 'gpx') gpx(v);
      else if (b.dataset.k === 'borrar' && v.id !== cur?.id && confirm(`¿Borrar el vuelo «${v.n}» del ${fecha(v.t0)}?`)) {
        ponLista(lista().filter(q => q.id !== v.id)); localStorage.removeItem(PK(v.id)); pinta();
      }
    });
  }
  const pinta = () => {
    const l = lista();
    dlg.innerHTML = `<h3>✈ Mis vuelos</h3>${l.length ? `<ul class="rlist">${l.map(v => `<li><div><b>${esc(v.n)}</b>${v.sim ? ' <small class="vsim">simulado</small>' : ''}${v.id === cur?.id ? ' <small class="vrec">● grabando</small>' : ''}<br>
      <small>${fecha(v.t0)} · ${dur(v)} · ${Math.round(v.nm)} NM${v.maxAlt != null ? ` · máx. ${Math.round(v.maxAlt).toLocaleString('es-ES')} ft GPS` : ''}</small></div>
      <button type="button" class="btn small" data-v="${v.id}" data-k="ver">Ver</button><button type="button" class="btn small ghost2" data-v="${v.id}" data-k="gpx" title="Exportar el track en GPX (con la ruta planificada)">GPX</button>${v.id === cur?.id ? '' : `<button type="button" class="rdel" data-v="${v.id}" data-k="borrar" aria-label="Borrar">🗑</button>`}</li>`).join('')}</ul>`
      : '<p>Todavía no hay vuelos grabados. Cada vez que vueles con la ruta activada (en modo vuelo), se graba el track solo.</p>'}
      ${capa ? '<p><button type="button" class="btn small vquita">Quitar del mapa el vuelo que se ve</button></p>' : ''}
      <p class="rnote2">Se guardan en este dispositivo (los ${MAX} últimos). La altitud es la del GPS, no la del altímetro.</p><form method="dialog"><button type="button" class="btn small rdx">Cerrar</button></form>`;
  };
  pinta(); dlg.showModal();
}
// botón en Filtros
(() => {
  const f = document.getElementById('mmf')?.closest('fieldset') || document.querySelector('#filters fieldset:last-of-type'); if (!f) return;
  const fs = document.createElement('fieldset');
  fs.innerHTML = '<legend>Vuelos grabados</legend><div class="chips"><button type="button" class="chip" id="misVuelos">✈ Mis vuelos</button></div>';
  f.after(fs);
  fs.querySelector('#misVuelos').onclick = abrir;
})();
CV().vuelos = {punto, fin, abrir, get grabando() { return !!cur; }, get hay() { return lista().length > 0; }};
}
