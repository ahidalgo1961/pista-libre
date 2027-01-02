{
// Meteorología y NOTAM en la ficha de cada campo.
// - METAR/TAF (emitidos por AEMET, IPMA y Météo-France): data/metar.json, que GitHub Actions actualiza cada 30 min.
// - Previsión de viento en el propio campo: Open-Meteo (gratuito, sin clave).
const PAGES = 'https://ahidalgo1961.github.io/pista-libre/';
const $ = id => document.getElementById(id);
const CV = () => window.CV;
const esc = s => CV().esc(s);
let metarP = null, metarT = 0, metarCache = null;

function metarData() {
  // se vuelve a pedir a los 10 minutos (en un vuelo largo el QNH cambia); si no llega, se sigue con el último y se reintenta al minuto
  if (!metarP || Date.now() - metarT > 600e3) {
    const antes = metarP; metarT = Date.now();
    const url = (location.hostname.endsWith('github.io') ? '' : PAGES) + 'data/metar.json';
    metarP = fetch(url, {cache: 'no-cache'}).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { CV().log?.('red', `METAR sin renovar (se sigue con los de antes, cada uno con su hora): ${e?.message || e}`, 1); return null; }).then(d => { if (d) { metarCache = d; return d; } metarT = Date.now() - 540e3; return antes; });
  }
  return metarP;
}
function ago(unix) {
  const min = Math.round((Date.now() / 1000 - unix) / 60);
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h ${min % 60} min`;
}
const arrow = d => d == null ? '' : `<span class="arrow" style="transform:rotate(${(d + 180) % 360}deg)" aria-hidden="true">↑</span>`;
function windOnRunway(a, dir, spd) {
  const ends = CV().pistas?.cabeceras(a) || [];
  if (!ends.length || dir == null || spd == null) return '';
  let best = null;
  for (const e of ends) {
    const diff = (dir - e.hdg) * Math.PI / 180, head = spd * Math.cos(diff), cross = spd * Math.sin(diff);
    if (!best || head > best.head) best = {...e, head, cross};
  }
  const side = best.cross > 0 ? 'de la derecha' : 'de la izquierda';
  return `<p class="xw">Pista recomendada <b>${esc(best.id)}</b>: viento ${best.head >= 0 ? 'de cara' : 'de cola'} ${Math.abs(Math.round(best.head))} kt, cruzado ${Math.abs(Math.round(best.cross))} kt ${Math.abs(best.cross) >= 1 ? side : ''}.</p>`;
}

// METAR y TAF explicados en castellano (wxdec.js); el código original queda plegado debajo
const CATX = {VFR: 'Buenas condiciones para volar en VFR.', MVFR: 'VFR marginal: visibilidad o techo justos, vuela con precaución.',
  IFR: 'Condiciones de vuelo instrumental: no apto para VFR.', LIFR: 'Condiciones muy malas: no apto para VFR.'};
const li = l => `<li${/cumulonimbos|Tormenta|No apto|Techo bajo|muy reducida|fuerte|reducida/.test(l) ? ' class="wxwarn"' : ''}>${esc(l)}</li>`;
function metarHtml(m) {
  const W = window.WXDEC, d = W?.decodeMetar(m.metar);
  if (!d) return `<p class="raw">${esc(m.metar || '')}</p>`;
  return `<div class="wxdec">${m.cat && CATX[m.cat] ? `<p class="wxcat ${esc(m.cat)}">${CATX[m.cat]}</p>` : ''}<p class="wxwhen">${esc(d.when)}</p>
    <ul>${d.lines.map(li).join('')}</ul></div>
    <details class="wxraw"><summary>METAR original (código)</summary><p class="raw">${esc(m.metar || '')}</p></details>`;
}
function tafHtml(taf) {
  const d = window.WXDEC?.decodeTaf(taf);
  if (!d) return `<details><summary>TAF (pronóstico de aeródromo)</summary><p class="raw">${esc(taf)}</p></details>`;
  return `<details class="wxtaf"><summary>Previsión para las próximas horas (TAF)</summary><div class="wxdec">
    <p class="wxwhen">${esc(d.valid)} ${esc(d.issued)}</p>
    ${d.periods.map(p => `<p class="wxper${p.tempo || p.prob ? ' tmp' : ''}"><b>${esc(p.title)}:</b></p><ul>${p.lines.map(li).join('')}</ul>`).join('')}</div>
    <details class="wxraw"><summary>TAF original (código)</summary><p class="raw">${esc(taf)}</p></details></details>`;
}
function stationHtml(m, a) {
  const d = Math.round(CV().km(a, m));
  return `<div class="wxst"><header><span>${esc(m.id)} · ${esc(m.n.split(',')[0])}${m.id === a.icao ? '' : ` · a ${d} km`}</span>
    <span>${m.cat ? `<span class="cat ${esc(m.cat)}">${esc(m.cat)}</span> ` : ''}${m.t ? ago(m.t) : ''}</span></header>
    ${metarHtml(m)}
    ${m.taf ? tafHtml(m.taf) : ''}</div>`;
}

async function renderMetar(a, box) {
  const d = await metarData();
  if (!$('wx') || box.dataset.id !== a.id) return;
  const el = box.querySelector('.metar');
  if (!d?.estaciones?.length) { el.innerHTML = '<p class="empty">No se pudieron cargar los METAR (hace falta conexión a internet).</p>'; return; }
  const fresh = d.estaciones.filter(m => m.t && Date.now() / 1000 - m.t < 3 * 3600);   // descarta METAR de más de 3 h
  const near = fresh.map(m => ({m, d: CV().km(a, m)})).sort((x, y) => x.d - y.d);
  const own = near.find(x => x.m.id === a.icao);
  const pick = own ? [own] : near.filter(x => x.d <= 80).slice(0, 2);
  el.innerHTML = pick.length
    ? (own ? '' : '<p class="hint">Este campo no emite METAR. Estaciones más cercanas:</p>') + pick.map(x => stationHtml(x.m, a)).join('')
      + (own ? windOnRunway(a, own.m.wdir, own.m.wspd) : '')
    : '<p class="empty">No hay ninguna estación METAR a menos de 80 km.</p>';
}

// Índice de la hora local actual dentro de la previsión (Open-Meteo devuelve horas locales desde las 00:00 de hoy)
function nowIndex(f) {
  const local = new Date(Date.now() + (f.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 13);
  const i = f.hourly.time.findIndex(t => t.slice(0, 13) >= local);
  return i < 0 ? 0 : i;
}
const fcUrl = (lat, lon, extra = '') => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
  '&hourly=temperature_2m,dew_point_2m,boundary_layer_height,shortwave_radiation' + extra + '&timezone=auto&forecast_days=2';

// rocío, grados que faltan para condensar y hielo en el carburador (hielo.js)
function rocioTd(h, i) {
  const T = h.temperature_2m[i], D = h.dew_point_2m?.[i], H = CV().hielo, c = H.condensa(T, D); if (!c) return '<td>–</td><td>–</td><td>–</td>';
  return `<td>${H.gr(D)}°</td><td class="cnd${c.n}">${H.n1(c.d)}°</td><td>${H.chip({...H.carb(T, D), t: H.carb(T, D).corto || H.carb(T, D).t})}</td>`;
}
// encima de la tabla: cómo está ahora y cuándo estará más cerca de condensar en las próximas 12 horas
function condensaHtml(h, idx) {
  const H = CV().hielo, en = i => H.condensa(h.temperature_2m[i], h.dew_point_2m?.[i]), i0 = idx[0], c = en(i0); if (!c) return '';
  const m = idx.reduce((b, i) => (en(i)?.d ?? 99) < en(b).d - 0.05 ? i : b, i0), p = en(m), k = H.carb(h.temperature_2m[i0], h.dew_point_2m[i0]);
  return `<div class="cnds"><p class="cnd${c.n}">Ahora, ${H.gr(h.temperature_2m[i0])} °C y rocío de ${H.gr(h.dew_point_2m[i0])} °C: <b>faltan ${H.n1(c.d)} °C para condensar</b>, ${c.t}.${c.n < 2 ? ` Base de los cúmulos, si se forman: unos ${(Math.round(c.base / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'})} ft sobre el campo.` : ''}</p>${
    m !== i0 && p.n > c.n ? `<p class="cnd${p.n}">A las ${esc(h.time[m].slice(11, 16))} será lo más cerca: ${H.n1(p.d)} °C; ${p.t}.</p>` : ''}<p>${k.l}.</p></div>`;
}
async function renderForecast(a, box) {
  const el = box.querySelector('.fcst');
  const url = fcUrl(a.lat, a.lon, ',wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover_low,precipitation_probability&wind_speed_unit=kn');
  try {
    const f = await CV().fetchOM(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    if (box.dataset.id !== a.id) return;
    renderVultureBand(a, box.querySelector('.buiv'), f);
    const h = f.hourly, i0 = nowIndex(f), idx = [...Array(12).keys()].map(k => i0 + k).filter(i => i < h.time.length);
    const rows = idx.map(i => `<tr><td>${esc(h.time[i].slice(11, 16))}</td>
      <td>${arrow(h.wind_direction_10m[i])} ${Math.round(h.wind_direction_10m[i])}° <b>${Math.round(h.wind_speed_10m[i])}</b>/${Math.round(h.wind_gusts_10m[i])}</td>
      <td>${CV().hielo.gr(h.temperature_2m[i])}°</td>${rocioTd(h, i)}
      <td>${Math.round(h.cloud_cover_low[i])} %</td><td>${h.precipitation_probability[i] ?? '–'} %</td></tr>`).join('');
    el.innerHTML = windOnRunway(a, h.wind_direction_10m[i0], h.wind_speed_10m[i0]) +
      condensaHtml(h, idx) + `<div class="scroll"><table class="fc"><thead><tr><th>Hora</th><th title="De dónde viene, nudos y rachas">Viento/rachas kt</th><th>Temp.</th><th title="La temperatura a la que ese aire se satura y condensa">Rocío</th><th title="Grados que faltan para condensar: temperatura menos rocío">Falta</th><th title="Riesgo de hielo en el carburador, con esa temperatura y ese rocío">Hielo carb.</th><th>Nubes bajas</th><th>Lluvia</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="rev">Previsión de modelo para el punto exacto del campo (Open-Meteo), no es un pronóstico oficial.</p>`;
  } catch {
    el.innerHTML = '<p class="empty">No se pudo cargar la previsión (hace falta conexión a internet).</p>';
    renderVultureBand(a, box.querySelector('.buiv'), null);
  }
}

// ---------- buitres ----------
const LEVEL = ['Sin observaciones registradas', 'Baja', 'Media', 'Alta', 'Muy alta'];
function vultureHorizontal(a) {
  if (!a.bui) return '<p class="empty">Sin datos de observaciones para este campo.</p>';
  const [n, l] = a.bui;
  return `<p class="builvl l${l}"><b>Presencia en la zona: ${LEVEL[l]}</b> · ${n.toLocaleString('es-ES', {useGrouping: 'always'})} observaciones a menos de 15 km desde 2015</p>
    <p class="hint">Comparado con los campos de España (GBIF: buitre leonado, negro, alimoche y quebrantahuesos). Depende de cuánta gente observa aves en la zona: úsalo como orientación, no como censo. El riesgo también existe en ruta: activa «Buitres» o «Altura de los buitres» en el mapa y toca cualquier punto para consultarlo.</p>`;
}

// Techo de las térmicas hora a hora: altura de la capa límite convectiva (Open-Meteo);
// si el modelo no la da, base de los cúmulos ≈ 125 m × (T − Td). Sin sol apenas hay térmicas.
function thermalTops(h) {
  return h.time.map((t, i) => {
    const sun = h.shortwave_radiation?.[i] ?? 0;
    const blh = h.boundary_layer_height?.[i];
    const cb = Math.max(0, 125 * ((h.temperature_2m[i] ?? 0) - (h.dew_point_2m?.[i] ?? h.temperature_2m[i])));
    const raw = Math.round(blh ?? cb);
    const state = sun >= 200 && raw >= 400 ? 'on' : sun >= 80 && raw >= 200 ? 'weak' : 'off';
    return {day: t.slice(0, 10), hh: +t.slice(11, 13), t: t.slice(11, 16), top: state === 'off' ? 0 : raw, state, src: blh != null ? 'capa límite' : 'base de cúmulos'};
  });
}
function renderVultureBand(a, el, f) {
  // El selector de día y hora sale siempre; si no hay previsión se dice por qué.
  if (!el) return;
  const ok = !!f?.hourly, rows = ok ? thermalTops(f.hourly) : [], elev = CV().elevDe(a) ?? f?.elevation ?? 0;
  const ft = m => (Math.round(m * 3.281 / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'});
  const local = new Date(Date.now() + (ok ? f.utc_offset_seconds || 0 : -new Date().getTimezoneOffset() * 60) * 1000);
  const days = ok ? [...new Set(rows.map(r => r.day))]
    : [0, 1].map(k => new Date(local.getTime() + k * 864e5).toISOString().slice(0, 10));
  const nowH = local.getUTCHours() + local.getUTCMinutes() / 60;
  // hora propuesta: ahora si es de día; si no, mañana a las 11:00
  let day = days[0], hour = Math.ceil(nowH * 4) / 4;
  if (hour > 19.5 || hour < 7) { day = days[1] || days[0]; hour = 11; }
  const pad = n => String(n).padStart(2, '0');
  const fmt = x => `${pad(Math.floor(x))}:${pad(Math.round((x % 1) * 60))}`;
  el.innerHTML = `<div class="when"><label>Día<select class="wd">${days.map((d, i) => `<option value="${d}">${i === 0 ? 'Hoy' : 'Mañana'}</option>`).join('')}</select></label>
      <label>Hora de vuelo<input class="wt" type="time" step="900" min="06:00" max="22:00"></label></div>
    <div class="wout"></div><div class="band"></div>
    <p class="hint">Techo de las térmicas sobre el terreno (${esc(rows[0]?.src || 'capa límite')}, previsión Open-Meteo, interpolado entre horas). Por la mañana sube muy deprisa: unos minutos cambian mucho la altura. Con viento también aprovechan la ascendencia de ladera sin térmicas, sobre todo cerca de cortados y sierras.</p>`;
  const wd = el.querySelector('.wd'), wt = el.querySelector('.wt');
  wd.value = day; wt.value = fmt(hour);
  const draw = () => {
    if (!ok) { el.querySelector('.wout').innerHTML = `<p class="empty">${f === undefined ? 'Cargando la previsión…' : 'No se pudo cargar la previsión de térmicas (hace falta conexión a internet), así que no se puede calcular la altura.'}</p>`; return; }
    const dr = rows.filter(r => r.day === wd.value);
    const [hh, mm] = (wt.value || '12:00').split(':').map(Number), x = hh + mm / 60;
    const at = v => { const a0 = dr.find(r => r.hh === Math.floor(v)), a1 = dr.find(r => r.hh === Math.floor(v) + 1) || a0;
      return a0 ? a0.top + (a1.top - a0.top) * (v - Math.floor(v)) : 0; };
    const top = Math.round(at(x)), rate = Math.round(at(x + 0.5) - at(x - 0.5));
    const peak = dr.reduce((p, r) => r.top > p.top ? r : p, {top: 0});
    const trend = Math.abs(rate) < 50 ? 'estable' : rate > 0 ? `subiendo unos <b>${rate} m por hora</b>` : `bajando unos ${-rate} m por hora`;
    el.querySelector('.wout').innerHTML = top >= 200
      ? `<p class="xw">A las <b>${esc(wt.value)}</b>, la capa convectiva llega hasta unos <b>${top} m sobre el terreno</b> (≈ ${ft(elev + top)} ft QNH), ${trend}. Por debajo puede haber buitres; por encima, prácticamente imposible.${peak.top ? ` Máximo del día: ${peak.top} m hacia las ${esc(peak.t)}.` : ''}</p>`
      : `<p class="xw">A las <b>${esc(wt.value)}</b> no se esperan térmicas útiles: los buitres vuelan poco, salvo en laderas con viento.${peak.top ? ` Las térmicas llegarán a unos ${peak.top} m hacia las ${esc(peak.t)}.` : ''}</p>`;
    const max = Math.max(1500, ...dr.map(r => r.top));
    el.querySelector('.band').innerHTML = dr.filter(r => r.hh >= 7 && r.hh <= 20).map(r =>
      `<div class="brow${r.hh === hh ? ' sel' : ''}"><span>${esc(r.t)}</span><span class="btrack"><i class="${r.state}" style="width:${Math.round(100 * r.top / max)}%"></i></span><span>${r.top ? `${r.top} m` : 'sin térmicas'}</span></div>`).join('');
  };
  wd.onchange = wt.oninput = draw;
  draw();
}

function notamHtml(a) {
  let ref = a.icao;
  if (!ref) {
    const n = CV().all.filter(x => /^(LE|GC|LP|LF)[A-Z]{2}$/.test(x.icao || '') && x.c !== 'heli')
      .map(x => ({x, d: CV().km(a, x)})).sort((p, q) => p.d - q.d)[0];
    if (n) ref = n.x.icao + ` (${n.x.n}, a ${Math.round(n.d)} km)`;
  }
  return `<h3>NOTAM</h3>
    <p>${a.icao ? `Consulta los NOTAM de <b>${esc(a.icao)}</b>` : `Este campo no tiene código OACI: consulta los NOTAM del aeródromo más cercano, ${esc(ref || '—')},`} y los de la zona en la que vas a volar.</p>
    <div class="links">${CV().paisOf(a) === 'FR' ? `
      <a href="https://sofia-briefing.aviation-civile.gouv.fr/" target="_blank" rel="noopener">SOFIA Briefing (DGAC): NOTAM y plan de vuelo en Francia</a>
      <a href="https://www.sia.aviation-civile.gouv.fr/" target="_blank" rel="noopener">SIA Francia: AIP, cartas VAC de cada aeródromo y SUP AIP</a>
      <a href="https://aviation.meteo.fr/" target="_blank" rel="noopener">Météo-France Aéroweb: METAR, TAF y mapas significativos (registro gratuito)</a>` : CV().paisOf(a) === 'PT' ? `
      <a href="https://ais.nav.pt/" target="_blank" rel="noopener">NAV Portugal (AIS): AIP de Portugal, NOTAM e información previa al vuelo</a>
      <a href="https://www.ipma.pt/pt/aeronautica/" target="_blank" rel="noopener">IPMA aeronáutica: METAR, TAF y mapas significativos de Portugal</a>
      <a href="https://notampib.enaire.es/icaro/" target="_blank" rel="noopener">ICARO de ENAIRE: también da los NOTAM de Portugal si los pides por su OACI (registro gratuito)</a>` : `
      <a href="https://notampib.enaire.es/icaro/" target="_blank" rel="noopener">ICARO de ENAIRE: NOTAM y boletines de información previa al vuelo (registro gratuito)</a>
      <a href="https://insigniavfr.enaire.es/" target="_blank" rel="noopener">Insignia VFR de ENAIRE: espacio aéreo y zonas activas en el mapa</a>
      <a href="https://ama.aemet.es/" target="_blank" rel="noopener">AEMET Autoservicio Aeronáutico: METAR, TAF y mapas significativos (registro gratuito)</a>`}
    </div>`;
}

// ---------- riesgo de buitres en cualquier punto del mapa (toque en una zona sin campo) ----------
const TAXA = [2480389, 5229165, 2480696, 2480649];
async function pointQuery(ll) {
  const lat = +ll.lat.toFixed(4), lon = +ll.lng.toFixed(4);
  const pop = L.popup({maxWidth: 320}).setLatLng(ll).setContent('<p class="hint">Calculando el riesgo de buitres en este punto…</p>').openOn(CV().map);
  const gbif = fetch('https://api.gbif.org/v1/occurrence/search?limit=0&hasCoordinate=true&' + TAXA.map(t => 'taxonKey=' + t).join('&') +
    `&geoDistance=${lat},${lon},15km&year=2015,${new Date().getFullYear()}`).then(r => r.json()).then(d => d.count).catch(() => null) /* (lo dice «No se pudieron consultar las observaciones») */;
  const fc = CV().fetchOM(fcUrl(lat, lon)).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { CV().log?.('red', `previsión del punto (buitres) sin cargar: ${e?.message || e}`, 1); return null; });
  const [n, f] = await Promise.all([gbif, fc]);
  const cuts = CV().buiCuts || [0, 0, 0];
  const l = n == null ? null : n === 0 ? 0 : n > cuts[2] ? 4 : n > cuts[1] ? 3 : n > cuts[0] ? 2 : 1;
  const box = document.createElement('div');
  box.className = 'ptq';
  const cell = CV().capas?.cellAt(ll);
  const esp = [CV().notam?.at(ll), CV().rutasVfr?.at(ll), CV().espacios?.at(ll)].filter(Boolean).join('');
  box.innerHTML = `<b>Buitres en este punto</b>${cell ? `<p class="cellinfo">${cell}</p>` : ''}
    <p class="builvl l${l ?? 0}">${l == null ? 'No se pudieron consultar las observaciones' : `Presencia: <b>${LEVEL[l]}</b> · ${n.toLocaleString('es-ES', {useGrouping: 'always'})} observaciones a 15 km`}</p>
    <div class="buiv"></div>
    <p class="hint">${f?.elevation != null ? `Terreno: ${Math.round(f.elevation)} m. ` : ''}Toca otros puntos de tu ruta para compararlos.</p>${esp || ''}`;
  renderVultureBand({elev: f?.elevation}, box.querySelector('.buiv'), f?.hourly ? f : null);
  box.querySelector('.buiv > .hint')?.remove();
  pop.setContent(box);
}
// lo que hay en un punto, de las capas encendidas. Lo usan el mapa principal y la planta de la cabina (espejo.js)
CV().queHay = (ll, mapa) => [CV().meteoMapa?.at(ll), CV().vientoCapa?.at(ll), CV().actsAt?.(ll), CV().notam?.at(ll), CV().rutasVfr?.at(ll, mapa), CV().espacios?.at(ll)].filter(Boolean).join('');
CV().map.on('pulsalarga', e => {                              // solo con pulsación larga (un toque rápido no selecciona)
  if (!document.getElementById('pickBar').hidden) return;   // marcando un campo nuevo en el formulario
  if (e.cvTomado || CV().edMapa?.()) return;                   // ya lo atendió el gestor de toques (campo, punto VFR, modo ruta)
  // la ventana de buitres solo sale si hay alguna capa de buitres activa
  const c = CV().capas, buitres = c?.on.pres || c?.on.conv || CV().st.birds.length;
  if (buitres) return pointQuery(e.latlng);
  // zona sin campo: lo que hay en este punto (zonas de actividad, NOTAM, rutas VFR, espacios aéreos)
  const esp = CV().queHay(e.latlng);
  if (esp) L.popup({maxWidth: 320}).setLatLng(e.latlng).setContent(esp).openOn(CV().map);
  else if (!e.cvPopupAbierto) CV().toast('Aquí no hay ningún campo ni zona de las capas activas. Mantén pulsado sobre un campo para ver su ficha.');
});

CV().onShow = a => {
  const box = $('wx'); if (!box) return;
  box.dataset.id = a.id;
  box.innerHTML = `<h3>Meteorología</h3>
    <h4>METAR y TAF</h4><div class="metar"><p class="hint">Cargando…</p></div>
    <h4>Previsión en el campo (próximas 12 h)</h4><div class="fcst"><p class="hint">Cargando…</p></div>
    <h3 id="buitres">Buitres</h3>
    <h4>Dónde: presencia alrededor del campo</h4>${vultureHorizontal(a)}
    <h4>A qué altura: capa convectiva según el día y la hora de vuelo</h4>
    <p class="texp">Los buitres planean aprovechando las térmicas, el aire que calienta el sol y sube desde el suelo. Esa franja se llama <b>capa convectiva</b> y crece a lo largo del día. <b>Dentro de ella puede haber buitres; por encima es prácticamente imposible encontrarlos.</b></p>
    <div class="buiv"></div>
    <div class="links"><a href="https://aip.enaire.es/AIP/contenido_AIP/ENR/LE_ENR_5_6_en.pdf" target="_blank" rel="noopener">Carta oficial de presencia de buitres y cigüeñas y colonias de buitre leonado (AIP España, ENR 5.6)</a></div>
    ${notamHtml(a)}`;
  renderVultureBand(a, box.querySelector('.buiv'), undefined);
  renderMetar(a, box);
  renderForecast(a, box);
};

// ---- METAR para la ruta: la estación de cada aeródromo o, si no tiene, la más cercana (≤ 30 km) ----
metarData().then(d => { metarCache = d; CV().onMetar?.(); });
function routeStations(pts) {
  const st = (metarCache?.estaciones || []).filter(m => m.t && Date.now() / 1000 - m.t < 3 * 3600);
  const out = [], seen = new Set();
  pts.forEach((p, i) => {
    const own = p.icao && st.find(m => m.id === p.icao);
    const near = own ? {m: own, d: 0} : st.map(m => ({m, d: CV().km(p, m)})).filter(x => x.d <= 30).sort((a, b) => a.d - b.d)[0];
    if (!near || seen.has(near.m.id)) return;
    // salida, llegada y los aeródromos de en medio; los puntos VFR y de usuario solo si hay estación a menos de 10 km
    if (i && i < pts.length - 1 && (p.vfr || /^usr:/.test(p.id)) && near.d > 10) return;
    seen.add(near.m.id);
    out.push({p, i, m: near.m, d: near.d, role: i === 0 ? 'Salida' : i === pts.length - 1 ? 'Llegada' : 'En ruta'});
  });
  return out;
}
CV().metar = {data: metarData,
  get loaded() { return !!metarCache; }, get failed() { return metarCache === null ? false : !metarCache?.estaciones; },
  routeStations, metarHtml, tafHtml, ago, CATX,
  text(m) { const d = window.WXDEC?.decodeMetar(m.metar); return d ? [d.when, ...d.lines].join(' ') : m.metar; },
};
}
