{
// La lengüeta «Navegación» (#76, Agustín, 30/12/2026: «nos falta en la derecha una lengüeta de Navegación, con todos los datos generales de la ruta: ETE, ETA, TOA, etc.»).
// Es para mirar: no cambia nada del vuelo, así que va con las lengüetas de la derecha (modos.js, LENG), en el Mapa y en el Vuelo.
// Sin volar, lo planeado de la ruta en primer plano (ruta.js, nav(): velocidad de la ruta, subida y bajada, y el viento previsto en cada tramo a su hora).
// Volando con una ruta activa, desde la posición del avión y con su velocidad sobre el suelo (gps.js, vueloCtl.nav()).
// Lo que ya está a la vista en la misma pantalla no se repite: la distancia al punto siguiente va en la cabecera del Vuelo; aquí, su rumbo, ETE y ETA.
const CV = () => window.CV, esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const n1 = v => v.toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1}), mil = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'});
const two = n => String(n).padStart(2, '0'), hm = ms => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const dur = m0 => { if (m0 == null) return '—'; const m = Math.round(m0); return m >= 60 ? `${Math.floor(m / 60)} h ${two(m % 60)} min` : `${m} min`; };
const p3 = v => String(Math.round(((v % 360) + 360) % 360) || 360).padStart(3, '0');
let el = null;
function caja() { if (!el) { el = Object.assign(document.createElement('div'), {className: 'navcaj'}); el.setAttribute('aria-live', 'off'); document.body.append(el); } return el; }
const hay = () => (CV().ruta?.pts?.length || 0) > 1 || (CV().guia?.ruta?.pts?.length || 0) > 1;
const fila = (t, v, d = '') => `<div class="navf"><span>${t}</span><b>${v}</b>${d ? `<small>${d}</small>` : ''}</div>`;
const viento = w => w ? `${p3(w.dir)}°/${Math.round(w.kt)} kt` : '—';

function pinta() {
  const D = caja(), ahora = CV().ahora?.() ?? Date.now(), N = document.body.dataset.modo === 'vuelo' ? CV().vueloCtl?.nav?.() : null, volando = !!(N?.to && CV().ruta?.h?.hayAct);
  const P = volando ? CV().ruta.con('act', () => CV().ruta.nav()) : CV().ruta?.nav?.();
  if (!P) { D.innerHTML = '<p class="navp">Sin ruta. Crea una o elige una de las tuyas en la lengüeta «Ruta».</p>'; return; }
  const lh = CV().briefing?.consumo?.(P.kt), L = m => lh && m != null ? `${n1(m / 60 * lh)} L` : '—';
  let cab = '', filas = '';
  if (volando) {
    // desde el avión: lo que queda, con la velocidad sobre el suelo de ahora (por debajo de 20 kt no se calcula: parado no dice nada)
    const gs = N.gs > 20 ? N.gs : null, i0 = N.tramo;      // (i0: el punto al que vas)
    cab = `<h3 class="navh">${esc(N.destino)}<small>Destino · tramo ${N.tramo} de ${N.n}</small></h3>
      ${fila('Queda', `${n1(N.resto)} NM`, `de ${mil(P.nm)} NM`)}${fila('Tiempo al destino (ETE)', gs ? dur(N.minD) : '—', gs ? `a ${Math.round(gs)} kt sobre el suelo` : 'con más de 20 kt sobre el suelo')}
      ${fila('Llegada (ETA)', gs ? hm(ahora + N.minD * 60e3) : '—', 'hora de España')}${fila('Combustible hasta el destino', gs ? L(N.minD) : '—', lh ? `${n1(lh)} L/h, de la tabla del manual; sin reserva` : 'falta la tabla de consumo del avión')}
      ${fila(`Siguiente: ${esc(N.to)}`, `${p3(N.b)}°`, gs ? `ETE ${dur(N.min)} · ETA ${N.eta}` : 'ETE y ETA con más de 20 kt sobre el suelo')}
      ${fila('Viento en este tramo', viento(P.legs[Math.max(0, i0 - 1)]?.viento), 'previsto, a la altitud del tramo')}`;
    let t = gs ? N.min : null;
    for (let i = i0; i < P.puntos.length; i++) {
      if (i > i0) t = t == null ? null : t + (P.legs[i - 1].nm / gs * 60);
      const l = P.legs[i - 1];
      filas += `<tr${i === i0 ? ' class="navsig"' : ''}><td>${esc(P.puntos[i].n)}</td><td>${p3(l.rumbo)}°</td><td>${n1(i === i0 ? N.d : l.nm)}</td><td>${t == null ? '—' : hm(ahora + t * 60e3)}</td><td>${viento(l.viento)}</td></tr>`;
    }
  } else {
    // lo planeado: desde la salida (la que se haya puesto, o ahora)
    const llega = P.salida + P.min * 60e3;
    cab = `<h3 class="navh">${esc(P.puntos[0].n)} → ${esc(P.puntos.at(-1).n)}<small>Lo planeado, a ${Math.round(P.kt)} kt</small></h3>
      ${fila('Distancia', `${n1(P.nm)} NM`, `${P.legs.length} tramo${P.legs.length > 1 ? 's' : ''}`)}${fila('Tiempo en ruta (ETE)', dur(P.min), 'con la subida, la bajada y el viento previsto')}
      ${fila('Salida', hm(P.salida), P.salidaPuesta ? 'la que has puesto' : 'si sales ahora')}${fila('Llegada (ETA)', hm(llega), 'hora de España')}
      ${fila('Combustible previsto', L(P.min), lh ? `${n1(lh)} L/h, de la tabla del manual; sin rodaje ni reserva` : 'falta la tabla de consumo del avión')}`;
    filas = P.puntos.map((p, i) => { const l = P.legs[i - 1];
      return `<tr><td>${esc(p.n)}</td><td>${l ? `${p3(l.rumbo)}°` : '—'}</td><td>${l ? n1(l.nm) : '—'}</td><td>${i ? (l.pasa ? hm(l.pasa[1]) : '—') : hm(P.salida)}</td><td>${l ? viento(l.viento) : '—'}</td></tr>`; }).join('');
  }
  D.innerHTML = `${cab}<table class="navt"><caption>Hora de paso por cada punto (TOA)</caption><thead><tr><th>Punto</th><th title="Derrota verdadera del tramo que llega a ese punto">Derrota V</th><th>NM</th><th title="Hora de España a la que pasas por el punto">TOA</th><th title="Viento previsto en el tramo, de dónde viene y su fuerza">Viento</th></tr></thead><tbody>${filas}</tbody></table>
    <p class="navp">Derrota verdadera (sin declinación). Viento de la previsión de Open-Meteo${volando ? '; las horas, con tu velocidad sobre el suelo de ahora' : ''}. Orientativo: compruébalo antes de volar.</p>`;
}
// abierta, se pone al día cada 2 s (volando cambia; en el Mapa, al tocar la ruta)
setInterval(() => { if (CV().cajon?.abierta === 'nav') pinta(); }, 2000);
// ---------- sobreimpreso en el mapa, con la lengüeta recogida (Agustín, 31/12/2026) ----------
// Cuatro cifras, sin fondo y sin coger los toques: el mapa se ve y se maneja por debajo. En verde lima con reborde oscuro: el naranja, el azul, el magenta y el gris ya
// significan otra cosa en el mapa (ESTILO.md, 2.4). Volando, sin ruta activa no hay nada que contar. La distancia al punto siguiente no sale: va en la cabecera del Vuelo.
const KV = 'pistalibre-nav-enmapa';
let sobre = null;
const vis = () => localStorage.getItem(KV) === '1';
function cifras() {
  const m = document.body.dataset.modo, ahora = CV().ahora?.() ?? Date.now();
  if (m === 'vuelo') {
    const N = CV().vueloCtl?.nav?.(); if (!N?.to || !CV().ruta?.h?.hayAct) return null; const v = N.gs > 20;
    return [['Queda', `${n1(N.resto)} NM`, 'Lo que queda hasta el destino'], ['ETE', v ? dur(N.minD) : '—', 'Tiempo hasta el destino'], ['ETA', v ? hm(ahora + N.minD * 60e3) : '—', 'Hora de llegada'],
      ...(N.n > 1 && N.tramo < N.n ? [['Siguiente', v ? dur(N.min) : '—', 'Tiempo hasta el punto siguiente']] : [])];
  }
  const P = m === 'mapa' ? CV().ruta?.nav?.() : null; if (!P) return null;
  return [['Ruta', `${n1(P.nm)} NM`, 'Distancia de la ruta'], ['ETE', dur(P.min), 'Tiempo en ruta previsto'], ['ETA', hm(P.salida + P.min * 60e3), P.salidaPuesta ? 'Llegada, con la salida que has puesto' : 'Llegada, si sales ahora']];
}
function pintaSobre() {
  const lat = document.querySelector('.v2lat'), C = vis() && lat && !lat.hidden && !CV().cajon?.abierta ? cifras() : null;
  document.body.classList.toggle('connavs', !!C); if (!C) { if (sobre) sobre.hidden = true; return; }
  if (!sobre) { sobre = Object.assign(document.createElement('div'), {className: 'navsobre'}); sobre.setAttribute('role', 'group'); sobre.setAttribute('aria-label', 'Datos de la ruta'); }
  if (sobre.parentElement !== lat.parentElement) lat.parentElement.append(sobre);      // (donde están las lengüetas: el mapa grande o el del Vuelo)
  sobre.hidden = false; const h = C.map(([t, v, d]) => `<span title="${d}"><small>${t}</small><b>${v}</b></span>`).join(''); if (sobre._h !== h) sobre.innerHTML = sobre._h = h;
}
setInterval(pintaSobre, 1000);
caja();
CV().navegacion = {pinta, hay, get vis() { return vis(); }, enMapa(v) { localStorage.setItem(KV, v ? '1' : '0'); pintaSobre(); }, sobre: pintaSobre};
}
