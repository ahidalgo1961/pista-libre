{
// ---------- SafeSky Network: ULM, parapentes, aviación general… (trafico.js lo mezcla con las demás fuentes) ----------
// La clave es nuestra y la guarda el servidor (servidor/safesky.js): aquí no hay ninguna. Se pide la zona del mapa y, con GPS, lo que haya alrededor del avión.
// Lo que exige SafeSky (https://developers.safesky-network.com/guidelines), y no se quita:
// · Nadie ve su tráfico sin haber aceptado antes sus condiciones y tener a mano su política de privacidad: dos casillas sin marcar. Queda constancia en el servidor
//   (un código al azar, la versión y la hora). Si cambia la versión, se vuelven a pedir: VERSION, aquí y en el servidor.
// · «Información de tráfico: SafeSky Network», siempre a la vista junto al mapa, y el aviso de limitaciones, siempre a mano.
// · Cada posición enseña su edad, a los 30 s sale apagada y a los 45 s desaparece, haya red o no. Si deja de llegar, se dice con palabras.
// · Solo se enseña en directo: ni se graba (tampoco en las cajas negras), ni se exporta, ni se le pasa a la IA.
// · Los avisos (advisories) son zonas con actividad anunciada, casi siempre drones: no son aeronaves, no se mueven y se dibujan aparte.
// · Aquí solo se mira. Mandar la posición del piloto es otra cosa, con su propio permiso: quemevean.js.
// Con la clave de pruebas solo vale para unos pocos aparatos: se ve en el de Agustín (llave de desarrollador) y en los que abran la app con ?safesky=prueba.
// Cuando el servidor tenga la clave definitiva, sale para todos sin publicar nada.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? ''));
const VERSION = '1.0.0', COND = 'https://safesky-network.com/user-terms', K = 'pistalibre-safesky-ok', KP = 'pistalibre-safesky-prueba', KA = 'pistalibre-safesky-abierta';
const VIEJA = 30e3, CADUCA = 45e3, CALLA = 25e3, LIM = {s: 26, w: -33, n: 53, e: 12}, LADO = 25;
const URLS = () => `${window.PL_PUENTE}/v1/safesky`;
{ const q = new URLSearchParams(location.search).get('safesky'); if (q === 'prueba') localStorage.setItem(KP, '1'); else if (q === 'no') localStorage.removeItem(KP); }

const deprueba = () => localStorage.getItem(KP) === '1' || !!localStorage.getItem('pistalibre-dev-token');
const visible = () => deprueba() || localStorage.getItem(KA) === '1';
const ok = () => { try { const o = JSON.parse(localStorage.getItem(K)); return o?.version === VERSION && o.u ? o : null; } catch { return null; } /* (nada guardado, o estropeado: se empieza de cero) */ };
let mirado = false;
// ¿tiene ya el servidor la clave definitiva? Se pregunta una vez por sesión, al encender el tráfico
async function mira() {
  if (mirado || visible() || !window.PL_PUENTE) return; mirado = true;
  try { const r = await fetch(`${URLS()}?estado`, {cache: 'no-store', signal: AbortSignal.timeout(8000)}), d = await r.json(); if (r.ok && d.listo && !d.prueba) { localStorage.setItem(KA, '1'); CV().trafico?.cambia(); } }
  catch (e) { mirado = false; CV().log?.('safesky', `no se sabe si está abierto: ${e.message}`); }
}

// ---------- la descarga ----------
const CAT = {GLIDER: 'lig', PARA_GLIDER: 'lig', HAND_GLIDER: 'lig', PARA_MOTOR: 'lig', FLEX_WING_TRIKES: 'lig', THREE_AXES_LIGHT_PLANE: 'lig', GYROCOPTER: 'lig', MOTORPLANE: 'ga', JET: 'lin', HELICOPTER: 'heli', MILITARY: 'mil'};
const TIPO = {GLIDER: 'Planeador', PARA_GLIDER: 'Parapente', HAND_GLIDER: 'Ala delta', PARA_MOTOR: 'Paramotor', FLEX_WING_TRIKES: 'ULM pendular', THREE_AXES_LIGHT_PLANE: 'ULM de 3 ejes', GYROCOPTER: 'Autogiro', MOTORPLANE: 'Avión',
  JET: 'Reactor', HELICOPTER: 'Helicóptero', MILITARY: 'Militar', UAV: 'Dron', BALLOON: 'Globo', AIRSHIP: 'Dirigible', PARACHUTE: 'Paracaidista', PAV: 'Aeronave personal', UNKNOWN: 'Tipo desconocido'};
const N = (v, k = 1) => Number.isFinite(v) ? v * k : null;
// la edad sale de los dos relojes del servidor y de SafeSky, no del de este aparato, que puede ir mal
function convierte(b, ahora) {
  const edad = ahora - b.last_update * 1000; if (!b.id || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude) || !(edad > -10e3 && edad <= CADUCA) || ['STATIC_OBJECT', 'SLACKLINE'].includes(b.aircraft_type)) return null;
  const ft = b.altitude == null ? null : Math.round(b.altitude / 0.3048);
  return {id: String(b.id).toLowerCase(), lat: b.latitude, lon: b.longitude, cs: String(b.call_sign || '').trim(), reg: '', tipo: TIPO[b.aircraft_type] || TIPO.UNKNOWN, desc: '', ft, msl: ft, tierra: b.status === 'GROUNDED',
    kt: N(b.ground_speed, 1.94384), trk: N(b.course), vs: N(b.vertical_rate, 196.85), sq: '', cat: CAT[b.aircraft_type] || 'otr', emerg: false, src: 'SafeSky', tec: b.transponder_type || '', icao: /^[0-9a-f]{6}$/i.test(b.id), t: Date.now() - Math.max(0, edad)};
}
const E = {ok: 0, desde: 0, fallo: '', completo: true, prueba: false, zona: ''};
let ultimos = new Map(), espera = 0;
const recorta = z => { const q = {s: Math.max(LIM.s, z.s), w: Math.max(LIM.w, z.w), n: Math.min(LIM.n, z.n), e: Math.min(LIM.e, z.e)}; return q.s < q.n && q.w < q.e ? q : null; };
const dentro = (a, b) => !!a && a.s <= b.s && a.w <= b.w && a.n >= b.n && a.e >= b.e;
async function pide(z, techo) {
  const q = new URLSearchParams({u: ok()?.u || '', ...(CV().quemevean?.on ? {yo: 1} : {}), ...Object.fromEntries(Object.entries(z).map(([k, v]) => [k, v.toFixed(3)])), ...(techo ? {techo} : {})});
  const r = await fetch(`${URLS()}?${q}`, {cache: 'no-store', signal: AbortSignal.timeout(10000)}), d = await r.json().catch(() => null) /* (sin JSON: lo trata el !r.ok / !d de abajo) */;
  if (r.status === 429) { espera = Date.now() + 1000 * Math.min(120, +r.headers.get('retry-after') || 15); throw new Error('hay demasiadas consultas; se vuelve a intentar enseguida'); }
  if (r.status === 403 && d?.falta === 'acepta') {      // el servidor no tiene la constancia (recién aceptado, puede tardar un momento en verse en todas partes)
    if (Date.now() - Date.parse(ok()?.hora || 0) > 120e3) { localStorage.removeItem(K); CV().log?.('safesky', 'el servidor pide aceptar otra vez las condiciones', 1); } throw new Error('falta aceptar sus condiciones'); }
  if (!r.ok || !Array.isArray(d?.ac)) throw new Error(`el servidor contesta ${r.status}`);
  return d;
}
// b: lo que enseña el mapa; yo: el avión, con GPS; ft: la altura del filtro. Si falla, tira el error; lo que quede sin caducar lo da vivos()
async function carga(b, yo, ft) {
  if (!ok()) throw new Error('falta aceptar sus condiciones');
  try {
    if (Date.now() < espera) throw new Error('hay demasiadas consultas; se vuelve a intentar enseguida');
    let m = recorta({s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast()}); const fuera = !m; if (m && (m.n - m.s > LADO || m.e - m.w > LADO)) m = null;
    const c = yo && recorta({s: yo.lat - 0.4, w: yo.lon - 0.5, n: yo.lat + 0.4, e: yo.lon + 0.5}), techo = ft ? Math.ceil(ft * 0.3048) : 0;
    E.zona = m ? '' : fuera ? 'fuera' : 'lejos';
    const R = await Promise.all([m && pide(m, techo), c && !dentro(m, c) && pide(c)]);
    // si no caben todas las del mapa, llega una muestra: las de alrededor del avión se piden aparte, para que no falte ninguna de las que importan
    if (R[0] && !R[0].completo && c && !R[1]) R[1] = await pide(c);
    const Q = R.filter(Boolean), nuevos = new Map(), av = new Map();
    for (const d of Q) { for (const x of d.ac) { const a = convierte(x, d.ahora), p = a && (nuevos.get(a.id) || ultimos.get(a.id)); if (a) nuevos.set(a.id, p && p.t > a.t + 1500 ? p : a); } for (const x of d.avisos || []) av.set(x.id, x); }
    ultimos = nuevos; if (Q.length) { E.prueba = !!Q[0].prueba; } E.completo = !R[0] || R[0].completo; E.ok = Date.now(); E.desde = 0; E.fallo = ''; avisos(av); pinta(); return vivos();
  } catch (e) { E.fallo = e.name === 'TimeoutError' ? 'no contesta' : e instanceof TypeError ? 'sin conexión' : e.message; E.desde ||= Date.now(); pinta(); throw e; }
}
const caducado = a => a.src === 'SafeSky' && Date.now() - a.t > CADUCA, viejo = a => a.src === 'SafeSky' && Date.now() - a.t > VIEJA;
const vivos = () => [...ultimos.values()].filter(a => !caducado(a));

// ---------- las zonas con actividad anunciada ----------
let capa = null; const zonas = new Map();      // id → {t: cuándo llegó por última vez, x, l}
const pies = m => m == null ? 'altura máxima desconocida' : `hasta ${(Math.round(m / 0.3048 / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'})} ft sobre el mar`;
function globo(x) {
  const min = Math.max(0, Math.round((Date.now() / 1000 - x.last_update) / 60)), con = x.advisory?.area || x.advisory?.radius > 0;
  return `<div class="trfpop" data-directo><b>Actividad anunciada: ${esc(x.call_sign || 'sin nombre')}</b><br>${esc(TIPO[x.aircraft_type] || TIPO.UNKNOWN)} · ${pies(x.altitude)}${x.advisory?.remarks ? `<br>${esc(x.advisory.remarks)}` : ''}<br>${con ? 'Se dibuja la zona anunciada, no una aeronave.' : 'No se sabe cuánto ocupa la zona: solo su centro.'}
    <br><small>Información de tráfico: SafeSky Network${Number.isFinite(min) ? ` · la puso al día hace ${min < 90 ? `${min} min` : `${Math.round(min / 60)} h`}` : ''}</small></div>`;
}
function dibuja(x) {
  const o = {color: '#7c3aed', weight: 2, dashArray: '3 6', fillColor: '#7c3aed', fillOpacity: 0.1, interactive: false}, g = L.layerGroup(), a = x.advisory || {};
  try { if (a.area) L.geoJSON(a.area, {style: () => o, interactive: false}).addTo(g); else if (a.radius > 0) L.circle([x.latitude, x.longitude], {...o, radius: a.radius}).addTo(g); } catch (e) { CV().log?.('safesky', `una zona no se puede dibujar: ${e.message}`, 1); }
  const m = L.marker([x.latitude, x.longitude], {pane: 'trafico', interactive: false, keyboard: false, icon: L.divIcon({className: 'ssav', iconSize: [22, 22], html: `<i aria-hidden="true">!</i><span>${esc(x.call_sign || 'Actividad')}</span>`})}).bindPopup(() => globo(x), {maxWidth: 260}); m.addTo(g); g._m = m; return g;
}
function avisos(av) {
  capa ||= L.layerGroup();
  for (const [id, x] of av) { if (!Number.isFinite(x.latitude) || !Number.isFinite(x.longitude)) continue; const p = zonas.get(id), igual = p && JSON.stringify(p.x) === JSON.stringify(x); if (igual) { p.t = Date.now(); continue; } if (p) capa.removeLayer(p.l); const l = dibuja(x); capa.addLayer(l); zonas.set(id, {t: Date.now(), x, l}); }
  for (const [id, z] of zonas) if (!av.has(id)) { capa.removeLayer(z.l); zonas.delete(id); }
  ajusta();
}
const ajusta = () => { if (!capa) return; if (activa() && CV().trafico.ve('otr')) capa.addTo(CV().map); else capa.remove(); };      // (van con «Globos, drones y otros»)
CV().tocables?.push(() => capa && CV().map.hasLayer(capa) ? [...zonas.values()].map(z => ({ll: z.l._m.getLatLng(), extra: -2, act: () => z.l._m.openPopup()})) : []);

// ---------- lo que se dice en pantalla ----------
const activa = () => visible() && !!ok() && !!CV().trafico?.safesky;
function rotulo() {
  if (!activa()) return ''; const q = Date.now() - (E.ok || E.desde || Date.now());
  if (E.fallo || q > CALLA) return q < CADUCA && E.ok ? `SafeSky Network: sin datos nuevos desde hace ${Math.round(q / 1000)} s` : 'SafeSky Network: sin conexión. Su tráfico no se ve';
  return 'Información de tráfico: SafeSky Network';
}
const letrero = () => [rotulo(), CV().quemevean?.rotulo()].filter(Boolean).join('\n');      // lo del tráfico y, volando con «Que me vean», si sale la posición
const mal = () => /: sin /.test(rotulo()) || !!CV().quemevean?.mal;
let el = null;
function pinta() {
  for (const [id, z] of zonas) if (Date.now() - z.t > 60e3) { capa.removeLayer(z.l); zonas.delete(id); }
  if (!activa() && zonas.size) { capa.clearLayers(); zonas.clear(); } const t = letrero(); if (!t) { el?.remove(); el = null; ajusta(); return; }
  if (!el) { el = Object.assign(document.createElement('button'), {type: 'button', className: 'ssatr', title: 'Qué es SafeSky Network, sus condiciones y sus límites'}); el.onclick = () => abre(); L.DomEvent.disableClickPropagation(el); const at = CV().map.attributionControl?.getContainer(); at ? at.before(el) : CV().map.getContainer().append(el); }      // (encima de los créditos del mapa: esa esquina ya se aparta de la hoja de abajo)
  if (el.textContent !== t) el.textContent = t; el.classList.toggle('mal', mal()); el.classList.toggle('dos', t.includes('\n'));
}
setInterval(() => { if (el || activa() || CV().quemevean?.rotulo()) pinta(); }, 1000);
// para la barra del tráfico (trafico.js)
const linea = () => !activa() ? '' : E.zona === 'lejos' ? 'SafeSky: acerca el mapa.' : E.zona === 'fuera' ? 'SafeSky: aquí solo se pide España, Portugal y Francia.' : E.fallo ? `SafeSky: ${E.fallo}.` : !E.completo ? 'SafeSky: hay más aeronaves de las que caben; acerca el mapa o pon una altura en Filtros.' : E.prueba ? 'SafeSky: conexión de pruebas.' : '';

// ---------- aceptar las condiciones ----------
// El texto es el que da SafeSky, traducido sin cambiar lo que dice
const LIMITES = `SafeSky Network ofrece información de tráfico no certificada y, por su naturaleza, incompleta, solo como ayuda complementaria para saber qué hay alrededor. Puede ser inexacta, llegar tarde, estar incompleta o duplicada, o no estar disponible. No todas las aeronaves son visibles por medios electrónicos. Que no se vea tráfico, o que no salte ningún aviso, no significa que el espacio aéreo de alrededor esté libre. SafeSky Network no es un sistema aprobado ni certificado para evitar colisiones, navegar, vigilar, separar aeronaves ni detectar y evitar. La visibilidad electrónica complementa la vigilancia visual, la radio, los procedimientos aeronáuticos y el buen hacer del piloto: no los sustituye. Los pilotos y los operadores siguen siendo responsables de sus decisiones, de sus actos y de cumplir la normativa. Las instrucciones oficiales del control y los procedimientos aeronáuticos mandan. No te fíes nunca de estos datos para separarte de otro, para evitar una colisión ni para una maniobra evasiva, en ninguna condición de vuelo, tampoco en IMC.`;
let dlg = null, luego = null;
const $ = s => dlg.querySelector(s);
function abre(f, ir) {      // ir: 'comparte', para ir derecho a «Que me vean» (si faltan las condiciones, primero ellas)
  luego = f || (ir && !ok() ? () => abre(null, ir) : null); if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja ssdlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); else if (e.target.closest('.ssok')) acepta(); else if (e.target.closest('.sssi')) CV().quemevean.pon(dlg).then(v => v && rehaz()); else if (e.target.closest('.ssno')) { CV().quemevean.quita(); rehaz(); } }); dlg.addEventListener('change', e => { puede(); if (e.target.matches('.ss3')) $('.sssi').disabled = !e.target.checked; else if (e.target.matches('.ss4')) CV().quemevean.matricula(e.target.checked); }); }
  const a = ok(), hora = a && new Date(a.hora).toLocaleString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>SafeSky Network</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <p>${a ? '<b>Conectado a SafeSky Network.</b> ' : ''}Es una red en la que muchos pilotos de ULM, parapente y aviación general se ven unos a otros. ${a ? 'Pista Libre enseña su tráfico. Tu posición no sale si no lo pides en «Que me vean».' : 'Esto es para ver su tráfico: <b>no comparte tu posición</b>.'}</p>
    ${a && CV().quemevean ? CV().quemevean.html() : ''}
    <h3>Lo que tienes que saber</h3><p class="sslim">${LIMITES}</p>
    <p><a href="${COND}" target="_blank" rel="noopener" title="Se abre en la web de SafeSky, en inglés">Condiciones para usuarios finales y política de privacidad</a> (en inglés, versión ${VERSION}) · <a href="https://safesky-network.com" target="_blank" rel="noopener" title="La web de la red">safesky-network.com</a></p>
    ${a ? `<p class="ssn">Aceptadas el ${esc(hora)} (versión ${esc(a.version)}). Tu código: <span class="sscod">${esc(a.u)}</span>. Para dejar de usarlo, quita SafeSky en Filtros → «Tráfico en vivo».</p>`
      : `<label><input type="checkbox" class="ss1" title="Hace falta para ver el tráfico de SafeSky"><span>Acepto las condiciones de SafeSky Network para usuarios finales y las condiciones contractuales de mi región que correspondan. Entiendo las limitaciones de la red.</span></label>
    <label><input type="checkbox" class="ss2" title="No es un consentimiento: solo dice que la has tenido a mano"><span>Confirmo que he tenido a mi disposición la política de privacidad de SafeSky Network.</span></label>
    <button type="button" class="rsgran ssok" disabled title="Guardar que lo aceptas y empezar a ver su tráfico">Activar SafeSky</button><p class="ssest" role="status"></p>
    <p class="ssn">Al activarlo, nuestro servidor guarda un código al azar de este aparato, la versión de las condiciones y la hora, porque SafeSky pide que conste. No guarda quién eres ni dónde estás. A SafeSky le llega solo la zona que se mira, sin decir quién pregunta.</p>`}`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; if (a && ir) $('.ssvean')?.scrollIntoView({block: 'start'});
  if (a) CV().quemevean?.estado().then(v => v && dlg.open && !$('.ss3')?.checked && rehaz());
}
const rehaz = () => { const y = dlg.scrollTop; $('.ssvean').outerHTML = CV().quemevean.html(); dlg.scrollTop = y; };
const puede = () => { if ($('.ssok')) $('.ssok').disabled = !($('.ss1').checked && $('.ss2').checked); };
const codigo = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join(''); };
async function acepta() {
  const b = $('.ssok'), e = $('.ssest'); if (b.disabled) return; b.disabled = true; e.textContent = 'Guardando…'; const u = codigo();
  try {
    const r = await fetch(URLS(), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({u, version: VERSION, acepta: true, privacidad: true}), cache: 'no-store', signal: AbortSignal.timeout(15000)}), d = await r.json().catch(() => null) /* (sin JSON: lo trata el !r.ok / !d de abajo) */;
    if (!r.ok || !d?.ok) throw new Error(d?.error || `el servidor contesta ${r.status}`);
    localStorage.setItem(K, JSON.stringify({u, version: VERSION, hora: d.hora})); CV().log?.('safesky', `condiciones aceptadas, versión ${VERSION}`); const f = luego; dlg.close(); CV().toast('SafeSky activado. Lo que no se ve también puede estar ahí: sigue mirando fuera.', 6000); f?.();
  } catch (x) { CV().log?.('safesky', `no se ha podido aceptar: ${x.message}`, 1); e.textContent = `No se ha podido activar: ${x instanceof TypeError ? 'no hay conexión' : x.name === 'TimeoutError' ? 'el servidor no contesta' : x.message}. Prueba otra vez.`; puede(); }
}
window.CV.safesky = {VERSION, get codigo() { return ok()?.u || ''; }, visible, acepto: () => !!ok(), mira, carga, vivos, caducado, viejo, rotulo, linea, abre, pinta, ajusta, get mal() { return mal(); }, E};
}
