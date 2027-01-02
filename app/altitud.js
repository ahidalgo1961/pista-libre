{
// La altitud en vuelo real. El GPS y el altímetro del avión no miden lo mismo:
// · El GPS de Android da la altura sobre el elipsoide WGS84, no sobre el mar: en España, unos 50 m (170 ft) de más. Aquí se pasa a altitud sobre el mar con el geoide
//   EGM96 (data/geoide.json). El iPhone ya la da sobre el mar.
// · El altímetro mide presión y supone que el aire es el de la atmósfera tipo. Con el QNH y la temperatura del METAR más cercano se calcula la presión que hay a tu
//   altitud, y de ella lo que marcaría un altímetro con ese calado: con frío marca de más, y con calor, de menos.
// · Si el teléfono tiene barómetro (en la app de Android), mide la presión de verdad y eso manda. En tierra, en un campo, se corrige con la elevación del campo.
// · Con el Dynon u otro aparato que dé altitud y calado (sensores.js; aquí, «dynon»), la presión y el calado son los suyos: la app marca lo mismo que él.
// Todo en ft, m, hPa y °C. Aquí solo entra el vuelo real: el simulador lleva su propio altímetro (relojes.js).
const CV = () => window.CV, FT = 0.3048, K0 = 288.15, L = 0.0065, X = 5.25588, ISA = 44330.77, HX = 9.80665 / (287.053 * L);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const fmt = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), diez = v => fmt(Math.round(v / 10) * 10), hm = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});

// ---------- del elipsoide al mar ----------
let G = null, geoFallo = 0;
const cargaG = () => fetch('data/geoide.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { G = d; }).catch(e => { geoFallo = Date.now(); CV().log?.('altitud', `no se ha podido cargar el geoide: ${e.message}`, 2); });
cargaG();
function geoide(lat, lon) {      // m del mar sobre el elipsoide, o null fuera de la tabla
  if (!G) { if (geoFallo && Date.now() - geoFallo > 30e3) { geoFallo = 0; cargaG(); } return null; }
  const y = (lat - G.la0) / G.paso, x = (lon - G.lo0) / G.paso, j = Math.floor(y), i = Math.floor(x); if (j < 0 || i < 0 || j >= G.filas - 1 || i >= G.cols - 1) return null;
  const v = (a, b) => G.n[a * G.cols + b], u = y - j, w = x - i; return ((v(j, i) * (1 - w) + v(j, i + 1) * w) * (1 - u) + (v(j + 1, i) * (1 - w) + v(j + 1, i + 1) * w) * u) / 10;
}

// ---------- la presión ----------
const deQnh = (q, z) => q * (1 - z / ISA) ** X;                              // la presión en un sitio a z metros con ese QNH (así se define el QNH)
const marca = (p, q) => ISA * (1 - (p / q) ** (1 / X));                      // lo que marca, en metros, un altímetro calado a q con la presión p
function presion(h, d) {                                                     // la presión a h metros, con la temperatura de verdad en la estación (d.z, d.temp) y 6,5 °C menos cada 1.000 m
  const p0 = deQnh(d.q, d.z), T = (d.temp ?? 15 - L * d.z) + 273.15; return p0 * ((T - L * (h - d.z)) / T) ** HX;
}

// ---------- el QNH del sitio ----------
let dia = null, cal = null, tuyo = false, pide = {t: 0, lat: 99, lon: 0}, campoQ = null, sesgo = null, U = null;      // dia: {q, temp, z, id, t, nm, de}; cal: el calado; tuyo: puesto por ti
const nm = (a, b) => CV().km(a, b) / 1.852;
async function buscaQnh(p) {
  if (Date.now() - pide.t < 120e3 && nm(pide, p) < 10) return; pide = {t: Date.now(), lat: p.lat, lon: p.lon};
  const d = await CV().metar.data().catch(() => null) /* (metar.data no rechaza: si no llegan, sigue con los últimos y meteo.js lo apunta) */, ahora = Date.now(); let m = null;
  for (const e of d?.estaciones || []) { if (!e.q || e.lat == null || !e.t || ahora - e.t * 1e3 > 3 * 36e5) continue; const k = nm(e, p); if (k < 80 && (!m || k < m.k)) m = {k, e}; }
  if (m) { const a = CV().all.find(x => x.icao === m.e.id); dia = {q: Math.round(m.e.q), temp: m.e.temp ?? null, z: CV().elevDe(a) ?? 0, id: m.e.id, t: m.e.t * 1e3, nm: m.k, de: 'metar'}; if (CV().elevDe(a) == null) dia.temp = null; }
  else {
    // sin METAR cerca, el de la previsión
    try {
      const r = await CV().fetchOM(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&current=surface_pressure,temperature_2m&timezone=GMT&timeformat=unixtime`); if (!r.ok) throw new Error(r.status);
      const o = await r.json(), z = o.elevation, ps = o.current?.surface_pressure; if (!(ps > 500) || z == null) throw new Error('sin presión'); dia = {q: Math.round(ps / (1 - z / ISA) ** X), temp: o.current.temperature_2m ?? null, z, id: '', t: o.current.time * 1e3, nm: 0, de: 'prevision'};
    } catch (e) { CV().log?.('altitud', `sin METAR cerca ni previsión de presión: ${e.message}`, 1); if (dia && ahora - dia.t > 3 * 36e5) dia = null; }
  }
  if (!tuyo) cal = null; CV().log?.('altitud', dia ? `QNH ${dia.q} (${dia.id || dia.de})` : 'sin QNH');
}
const elDia = () => dia || campoQ || (tuyo && cal !== 1013 ? {q: cal, temp: null, z: 0, id: '', t: Date.now(), nm: 0, de: 'tuyo'} : null);

const calado = () => tuyo ? cal : elDia()?.q ?? null;
// el Dynon: su altitud de presión y el calado que tiene puesto. null si no llega (o si no manda alguna de las dos cosas)
let delAvion = false, dyRaro = false, dyDicho = false;
const dynon = () => { const a = CV().sensores?.aire; return a?.pa == null || a.qnh == null ? null : {pa: a.pa, q: Math.round(a.qnh), qx: a.qnh, p: 1013.25 * (1 - a.pa * FT / ISA) ** X}; };
const conDynon = (pa, suelto) => { const a = CV().sensores?.aire; return !a || a.qnh == null || !suelto && U?.como !== 'dynon' ? U?.ind ?? null : marca(1013.25 * (1 - pa * FT / ISA) ** X, a.qnh) / FT; };

// ---------- cada posición ----------
// c: las coordenadas del teléfono. Devuelve {alt: ft sobre el mar, elip: ft sobre el elipsoide, ind: ft que marcaría el altímetro (o null), pa: altitud de presión, como: 'baro' | 'calc' | null}
function paso(p, c, gs) {
  buscaQnh(p); const h = Number.isFinite(c.altitude) && c.altitude != null ? c.altitude : null, N = ios ? 0 : geoide(p.lat, p.lon), mar = h == null ? null : N == null ? h : h - N;
  // (si una caja de sensores del avión da la presión sin calado, su barómetro va por delante del del teléfono; la corrección aprendida es de cada uno)
  const av = CV().sensores?.aire, suya = av && av.qnh == null && av.pa != null ? 1013.25 * (1 - av.pa * FT / ISA) ** X : null, pb = suya ?? (c.pressure > 300 && c.pressure < 1100 ? c.pressure : null); if (!!suya !== delAvion) { delAvion = !!suya; sesgo = null; } campo(p, mar, pb, gs);
  const d = elDia(), dy = dynon(), pc = d && mar != null ? presion(mar, d) : null;
  // el barómetro manda, salvo que diga algo imposible al lado de lo calculado (cabina presurizada, sensor estropeado)
  let pr = null, como = null, q = calado(), qx = q; const ps = pb == null ? null : pb + (sesgo?.v || 0), raro = ps != null && pc != null && Math.abs(marca(ps, 1013.25) - marca(pc, 1013.25)) > 120;
  dyRaro = !!dy && (pc != null ? Math.abs(marca(dy.p, 1013.25) - marca(pc, 1013.25)) > 120 : mar != null && Math.abs(marca(dy.p, dy.qx) - mar) > 300);      // (sin QNH del sitio, contra la altitud del GPS, con más margen)
  if (dyRaro && !dyDicho) { dyDicho = true; CV().toast(`La altitud de ${CV().sensores.de} no cuadra con el GPS: no se usa`, 9000); CV().log?.('altitud', `${CV().sensores.de} ${Math.round(dy.pa)} ft de presión, calculada ${pc == null ? '–' : Math.round(marca(pc, 1013.25) / FT)}`, 1); }
  if (dy && !dyRaro) { pr = dy.p; como = 'dynon'; q = dy.q; qx = dy.qx; } else if (ps != null && !raro) { pr = ps; como = 'baro'; } else if (pc != null) { pr = pc; como = 'calc'; }
  U = {t: Date.now(), alt: mar == null ? null : mar / FT, elip: h == null || ios ? null : h / FT, geo: N, ind: pr == null || q == null ? null : marca(pr, qx) / FT, pa: pr == null ? null : marca(pr, 1013.25) / FT, como: pr == null || q == null ? null : como, q, pb, raro, suelo: U?.suelo || null};
  if (dlg?.open) pintaDlg(); return U;
}
// parado en un campo se sabe a qué altitud estás: sirve para corregir el barómetro y, si no hay otro QNH, para sacarlo de él (lo que hace el piloto al calar en tierra)
function campo(p, mar, pb, gs) {
  if (!(gs < 5) && gs != null) { if (U) U.suelo = null; return; }
  let a = null, k = 0.7; for (const x of CV().all) if (x.elev != null && !x.vfr && Math.abs(x.lat - p.lat) < 0.02 && Math.abs(x.lon - p.lon) < 0.03) { const d = nm(x, p); if (d < k) { k = d; a = x; } }
  if (!a || mar != null && Math.abs(mar - a.elev) > 60) { if (U) U.suelo = null; return; }
  if (U) U.suelo = {id: a.icao || a.n, z: a.elev}; if (pb == null) return;
  const bueno = dia?.de === 'metar' ? dia.q : null;
  if (bueno) { const s = deQnh(bueno, a.elev) - pb; if (Math.abs(s) <= 6) sesgo = {v: sesgo && sesgo.id === a.id ? sesgo.v * 0.9 + s * 0.1 : s, id: a.id, n: a.icao || a.n, t: Date.now()}; }
  else campoQ = {q: Math.round(pb / (1 - a.elev / ISA) ** X), temp: null, z: a.elev, id: a.icao || a.n, t: Date.now(), nm: 0, de: 'campo'};
}

// ---------- la ventana «Altímetro» ----------
let dlg = null;
const cala = q => { const d = elDia(); if (q === 'dia') { tuyo = false; cal = null; } else { cal = Math.max(940, Math.min(1060, q)); tuyo = !(d && d.de !== 'tuyo' && cal === d.q); if (!tuyo) cal = null; } CV().log?.('altitud', tuyo ? `calado puesto: ${cal}` : 'calado: el del sitio'); };
const hace = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60e3)); return m < 90 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };
function deQuien() {
  const d = elDia(); if (!d || d.de === 'tuyo') return tuyo ? 'El que has puesto tú' : 'No hay METAR ni previsión: ponlo tú';
  return d.de === 'metar' ? `METAR de ${d.id}, a ${fmt(d.nm)} NM, de las ${hm(d.t)} (${hace(d.t)})` : d.de === 'campo' ? `Sacado en tierra en ${d.id}, con el barómetro y la elevación del campo` : `De la previsión: no hay ningún METAR a menos de 80 NM`;
}
function pintaDlg() {
  const u = U || {}, d = elDia(), dy = u.como === 'dynon', q = dy ? u.q : calado(), n = s => dlg.querySelector(s), pon = (s, t) => { const e = n(s); if (e.innerHTML !== t) e.innerHTML = t; }, fila = (t, v, x = '') => `<div><dt>${t}</dt><dd>${v}</dd>${x ? `<small>${x}</small>` : ''}</div>`;
  pon('.alv', u.ind == null ? '–' : `${diez(u.ind)} <small>ft</small>`);
  pon('.alq', u.ind != null ? dy ? `La de ${esc(CV().sensores.de)}, con el QNH que tiene puesto` : u.como === 'baro' ? delAvion ? 'Con el barómetro del avión' : 'Con el barómetro del teléfono' : 'Calculada con el GPS, el QNH y la temperatura' : u.alt == null ? 'Sin altitud del GPS todavía' : 'Falta el QNH: hasta entonces se enseña la del GPS');
  pon('.alc', q == null ? '–' : String(q)); n('[data-q=dia]').setAttribute('aria-pressed', String(!tuyo && !!d)); n('[data-q=std]').setAttribute('aria-pressed', String(tuyo && cal === 1013));
  for (const b of dlg.querySelectorAll('button[data-q]')) b.disabled = dy; n('.hseg').hidden = dy;
  if (dy) pon('.alo', `El calado se cambia en ${esc(CV().sensores.de)}${malDy(u.q, d) ? `. <b>El del sitio es ${d.q}</b>` : ''}`); else {
  const dif = tuyo && d && d.de !== 'tuyo' ? cal - d.q : 0;
  pon('.alo', deQuien() + (dif && cal !== 1013 ? `. <b>El del sitio es ${d.q}</b>` : '')); }
  pon('dl', fila('Altitud GPS sobre el mar', u.alt == null ? '–' : `${diez(u.alt)} ft`, u.geo && u.elip != null ? `El teléfono dice ${diez(u.elip)} ft, sobre el elipsoide. Aquí el mar está ${diez(u.geo / FT)} ft por encima` : u.elip != null && u.geo == null ? '<b class="mal">Sin corregir: falta la tabla del nivel del mar en este sitio</b>' : '')
    + (u.ind != null && u.alt != null ? fila('El altímetro marca', `${u.ind >= u.alt ? '+' : '−'}${diez(Math.abs(u.ind - u.alt))} ft`, 'respecto a la altitud GPS') : '')
    + (d?.temp != null ? fila('Temperatura', `${fmt(d.temp)} °C`, `en ${d.id || 'el suelo'}: la que tocaría es ${fmt(15 - L * d.z)} °C`) : '')
    + fila('Barómetro', u.pb == null ? 'No' : `${u.pb.toFixed(1).replace('.', ',')} hPa`, u.pb == null ? 'Solo lo leen los teléfonos que lo llevan, con la app de Android' : u.raro ? '<b class="mal">No cuadra con el GPS y el QNH: no se usa</b>' : sesgo ? `Corregido en ${esc(sesgo.n)}: ${sesgo.v >= 0 ? '+' : '−'}${Math.abs(sesgo.v).toFixed(1).replace('.', ',')} hPa` : 'Sin comprobar en un campo')
    + (u.suelo ? fila(`Elevación de ${esc(u.suelo.id)}`, `${fmt(u.suelo.z / FT)} ft`, u.ind != null ? `En tierra: aquí se marcan ${diez(u.ind)} ft` : '') : ''));
}
// con el Dynon, 1 hPa de diferencia con el METAR es normal; 1013 es calar para niveles de vuelo
const malDy = (q, d) => q !== 1013 && !!d && d.de !== 'tuyo' && Math.abs(q - d.q) >= 2;
const esc = s => CV().esc(String(s ?? ''));
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja altimetro'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Altímetro</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <p class="alv"></p><p class="alq"></p>
      <div class="alcal"><button type="button" data-q="-1" title="Bajar el QNH 1 hPa" aria-label="Bajar el QNH">−</button><div><small>QNH</small><b class="alc"></b><small>hPa</small></div><button type="button" data-q="1" title="Subir el QNH 1 hPa" aria-label="Subir el QNH">+</button></div>
      <div class="hseg"><div role="group" aria-label="Calado"><button type="button" data-q="dia" title="El QNH del sitio, que cambia solo según avanzas">El del sitio</button><button type="button" data-q="std" title="Calar 1013: niveles de vuelo">1013</button></div></div>
      <p class="alo"></p><dl></dl><p class="rnote2">Es una ayuda: en vuelo manda el altímetro del avión, con el QNH que te dé control.</p>`;
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const k = e.target.closest('[data-q]')?.dataset.q; if (!k) return; const d = elDia(); cala(k === 'dia' ? 'dia' : k === 'std' ? 1013 : (tuyo ? cal : d?.q ?? 1013) + +k); rehaz(); });
    dlg.addEventListener('keydown', e => e.stopPropagation());
  }
  pintaDlg(); if (!dlg.open) dlg.showModal();
}
// tras cambiar el calado, sin esperar a la posición siguiente
const rehaz = () => { if (U && U.como !== 'dynon') { const d = elDia(), q = tuyo ? cal : d?.q ?? null; U.q = q; const pr = U.pa == null ? null : 1013.25 * (1 - U.pa * FT / ISA) ** X; U.ind = pr == null || q == null ? null : marca(pr, q) / FT; if (U.ind != null && !U.como) U.como = U.pb != null ? 'baro' : 'calc'; } pintaDlg(); CV().vueloCtl?.repinta?.(); };
CV().altitud = {paso, abre, geoide, conDynon, para() { U = null; dyDicho = false; }, get u() { return U && Date.now() - U.t < 60e3 ? U : null; }, get mal() { const d = elDia(); if (U?.como === 'dynon') return malDy(U.q, d); return tuyo && cal !== 1013 && !!d && d.de !== 'tuyo' && cal !== d.q; }, _: {presion, marca, deQnh}};
}
