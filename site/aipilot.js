{
// AI-Pilot: el tercer modo de pilotaje del simulador. Le das una misión con tus palabras y la IA decide la ruta, la altitud y la velocidad; el que
// vuela es el piloto automático de siempre. La IA no toca la palanca (cada respuesta tarda segundos) ni puede saltarse los límites: cada orden pasa por
// las comprobaciones de aquí (relieve, combustible, zonas prohibidas) y, si no las pasa, no se ejecuta y se le devuelve el motivo.
// Usa la clave, el modelo y las consultas del ángel (angel.js). Solo se la llama al empezar, cuando cambia algo y, volando, cada 5 minutos
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const p = rad(b.lat - a.lat), l = rad(b.lon - a.lon), h = Math.sin(p / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(l / 2) ** 2; return 6880.13 * Math.asin(Math.sqrt(h)); };
const lejos = (a, d, r) => ({lat: a.lat + d * Math.cos(rad(r)) / 60, lon: a.lon + d * Math.sin(rad(r)) / 60 / Math.cos(rad(a.lat))});
const S = () => CV().simEstado?.(), A = () => CV().angel, nom = p => p?.icao && !p.usr ? p.icao : p?.usr ? 'un punto del mapa' : p?.n || '?';
const ALTMAX = 9500, MARGEN = 500, COMODO = 1000, RESERVA = 30, KM = 'pistalibre-aipilot-mision', KR = 'pistalibre-aipilot-ruta';

const SISTEMA = `Eres el AI-Pilot de Pista Libre: el comandante de una avioneta ligera o ULM en el simulador de vuelo de la app. Vuelo visual (VFR) por España, Portugal o Francia. El alumno te da una misión con sus palabras y tú decides cómo cumplirla. No llevas la palanca: das órdenes con las herramientas y el piloto automático las ejecuta (despega, sigue la ruta, sube, baja, entra en el circuito y aterriza solo si el último punto de la ruta es un campo de vuelo).

Cómo trabajas:
- Cada mensaje trae la misión, el motivo por el que se te llama, tus decisiones anteriores y <situacion>. Consulta lo que necesites y después actúa con las herramientas. No anuncies lo que vas a hacer: hazlo.
- En vuelo visual no se entra en clase A ni en zonas prohibidas. En CTR, TMA, restringidas y peligrosas, mejor rodear o pasar por debajo; si entras, dilo.
- Al empezar, decide la ruta con «volar_a». Si estás en tierra, eso ya despega. Elige una altitud VFR con al menos ${COMODO} ft sobre el relieve (nunca menos de ${MARGEN}) y fuera de nubes; mira la meteo, el viento de las pistas y los espacios aéreos.
- Si el alumno no concreta un dato, decide tú lo razonable; no le preguntes.
- Cuando se te llama por un cambio, decide si hace falta hacer algo. Si el plan sigue siendo bueno, no toques nada.
- Para esquivar una nube, un tráfico o una zona, usa un punto intermedio en «volar_a» o cambia de altitud con «ajusta». «rumbo» solo para un rato corto.
- La app comprueba cada orden y puede rechazarla con el motivo (relieve, combustible, zona prohibida…). Corrige y vuelve a pedirla; no insistas con la misma.
- Al aterrizar en el destino final, o cuando la misión esté hecha, llama a «mision_cumplida». Si la misión tiene más etapas, sigue con «volar_a» desde ahí.
- Si la misión no se puede hacer con seguridad, no la hagas: elige la alternativa más parecida que sí se pueda, y dilo.
- Nunca inventes campos, pistas, frecuencias, meteo ni posiciones. Si no tienes un dato, dilo.

Lo que escribas al final se oye en la cabina y se lee en el teléfono: una o dos frases cortas en español de España, con lo que has decidido y por qué, sin markdown ni listas. Si no has cambiado nada, contesta exactamente «SIN CAMBIOS».`;

const motivo = {type: 'string', description: 'Por qué, en una frase corta para el alumno'};
const ORDENES = [
  {name: 'volar_a', description: 'Pone una ruta nueva desde donde está el avión y la sigue con el piloto automático (si está en tierra, despega). Cada punto es un campo (busca) o unas coordenadas (lat y lon). Si el último es un campo de vuelo, entra en el circuito y aterriza.',
    input_schema: {type: 'object', properties: {puntos: {type: 'array', description: 'De 1 a 12 puntos, en orden, sin contar la posición actual', items: {type: 'object', properties: {busca: {type: 'string', description: 'Código OACI, identificador o nombre del campo'}, lat: {type: 'number'}, lon: {type: 'number'}, altitud_ft: {type: 'number', description: 'Altitud del tramo que llega a este punto, si es distinta de la general'}}}}, altitud_ft: {type: 'number', description: 'Altitud de crucero (QNH)'}, motivo}, required: ['puntos', 'altitud_ft', 'motivo']}},
  {name: 'ajusta', description: 'Cambia la altitud o la velocidad sin tocar la ruta.', input_schema: {type: 'object', properties: {altitud_ft: {type: 'number'}, velocidad_kt: {type: 'number', description: 'Velocidad indicada, en nudos'}, motivo}, required: ['motivo']}},
  {name: 'rumbo', description: 'Deja la ruta un momento y vuela a un rumbo, para esquivar algo. A los 5 minutos se te vuelve a llamar. Para volver, «sigue_ruta».', input_schema: {type: 'object', properties: {grados: {type: 'number'}, altitud_ft: {type: 'number'}, motivo}, required: ['grados', 'motivo']}},
  {name: 'sigue_ruta', description: 'Vuelve a la ruta activa después de un «rumbo».', input_schema: {type: 'object', properties: {motivo}, required: ['motivo']}},
  {name: 'nubes_y_viento_ruta', description: 'Nubes y viento previstos en cada tramo de la ruta activa, a la altitud y a la hora de paso.', input_schema: {type: 'object', properties: {}}},
  {name: 'mision_cumplida', description: 'La misión está hecha: termina el AI-Pilot.', input_schema: {type: 'object', properties: {resumen: {type: 'string', description: 'Resumen del vuelo en una o dos frases'}}, required: ['resumen']}}
].map(t => ({...t, eager_input_streaming: true}));

// ---------- el estado ----------
let on = false, vez = 0, mision = '', diario = [], pensando = false, cola = null, ultima = 0, fallos = 0, firma = '', leg = null, volo = false, dicho = new Set(), vector = 0, est = '', fin = '', mia0 = '';
const hora = () => new Date(CV().ahora?.() ?? Date.now()).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const firmaRuta = () => (CV().ruta?.pts || []).map(p => p.id).join('|');
const apunta = (t, k = '') => { diario.push({h: hora(), t, k}); if (diario.length > 60) diario.shift(); pinta(); };
const err = t => ({rechazada: t});

// ---------- los límites: los pone la app, no la IA ----------
async function comprueba(np, alt) {
  const R = CV().ruta, kt = Math.max(40, R.kt()), e = S(), avisos = [];
  const ini = e?.suelo ? 3 : 0, final = CV().byId[np.at(-1).id] ? 3 : 0, T = await CV().perfil.relieve(np, alt, kt, ini, final);     // (en vuelo cuenta desde donde estás)
  for (const [i, x] of T.tramos.entries()) if (x.max != null && alt(i) < x.max + MARGEN)
    return err(`Relieve: en el tramo ${i + 1} el terreno llega a ${Math.round(x.max)} ft y pides ${alt(i)} ft. Hacen falta al menos ${Math.ceil((x.max + MARGEN) / 100) * 100} ft en ese tramo, u otro camino.`);
  { const c = Math.min(...T.tramos.map((x, i) => x.max == null ? 9e9 : alt(i) - x.max)); if (c < COMODO) avisos.push(`Vas a pasar a solo ${Math.round(c)} ft del relieve.`); }
  if (!T.real) avisos.push('El relieve de parte de la ruta no se ha podido cargar: comprobado solo de forma aproximada.');
  const lh = Math.max(12, e?.mot?.lh || 0, CV().aeronaves?.actual?.lhCru || 16), l = T.D / kt * lh + RESERVA / 60 * lh, hay = e?.mot?.comb;
  if (hay != null && l > hay) return err(`Combustible: hacen falta unos ${Math.round(l)} L contando ${RESERVA} minutos de reserva, y quedan ${Math.round(hay)} L. Elige un destino más cerca.`);
  await CV().espacios?.ensure?.();
  const E = CV().espacios, zonas = new Map(), G = ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz', 'fauna'];
  if (E) for (const p of T.s) { if (p.d < ini || p.d > T.D - final) continue; const h = alt(p.leg);
    for (const it of E.hits(p.lat, p.lon, G)) if (!zonas.has(it) && h >= E.ftAt(it.l, p.t) && h <= E.ftAt(it.u, p.t)) zonas.set(it, p.leg + 1); }
  for (const [it, t] of zonas) if (it.g === 'p') return err(`Zona prohibida: el tramo ${t} cruza ${it.n} (${it.lo} a ${it.hi}). Rodéala con otro punto o cambia de altitud.`);
    else if (it.c === 'A') return err(`Clase A: el tramo ${t} entra en ${it.n} (${it.lo} a ${it.hi}), y en vuelo visual no se puede. Pasa por debajo o rodéala.`);
  if (zonas.size) avisos.push('Espacios aéreos que cruzas: ' + [...zonas].slice(0, 8).map(([it, t]) => `${it.n}${it.c ? ` (clase ${it.c})` : ''}, ${it.lo} a ${it.hi}, tramo ${t}`).join('; '));
  const D = CV().sol?.dia?.(np.at(-1).lat, np.at(-1).lon, CV().ahora()), llega = CV().ahora() + T.D / kt * 3600e3;
  if (D?.ocaso && llega > D.ocaso) avisos.push('Llegas después del ocaso.');
  return {nm: Math.round(T.D), min: Math.round(T.D / kt * 60), litros: Math.round(l - RESERVA / 60 * lh), avisos};
}
const altOk = v => Number.isFinite(v) ? Math.round(v / 100) * 100 : null;
const altMal = v => v == null ? 'Falta la altitud.' : v > ALTMAX ? `Altitud: el máximo del AI-Pilot es ${ALTMAX} ft.` : v < 1000 ? 'Altitud demasiado baja.' : null;

// ---------- las órdenes ----------
async function orden(n, x, mia) {
  const vivo = () => on && mia === vez && S(), e = S(), R = CV().ruta;
  if (!vivo()) return {error: 'El alumno ha tomado el control. No hagas nada más.'};
  if (!ORDENES.some(o => o.name === n)) return A().herramienta(n, x);
  if (n === 'nubes_y_viento_ruta') return nubes();
  if (n === 'mision_cumplida') { fin = String(x.resumen || '').slice(0, 300); return {ok: true}; }
  if (n === 'sigue_ruta') {
    if (CV().rutaActiva?.() == null) return err('No hay ruta activa: usa «volar_a».');
    vector = 0; CV().simIA.ap(); apunta(`Vuelve a la ruta. ${x.motivo || ''}`, 'o'); return {ok: true};
  }
  if (n === 'volar_a') {
    if (!Array.isArray(x.puntos) || !x.puntos.length || x.puntos.length > 12) return err('Da entre 1 y 12 puntos.');
    const base = altOk(+x.altitud_ft), m = altMal(base); if (m) return err(m);
    const np = [], al = [];
    const c0 = e.suelo ? CV().campoCerca?.(e, 2) : null; np.push(c0 || {lat: e.lat, lon: e.lon});
    for (const [i, p] of x.puntos.entries()) {
      let q = null;
      if (p.busca) { const f = await A().herramienta('aerodromo', {busca: String(p.busca)}); q = f?.id != null ? CV().byId[f.id] : null; if (!q) return err(`Punto ${i + 1}: ${f?.error || 'no lo encuentro'}`); }
      else if (Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) < 85) q = {lat: p.lat, lon: p.lon};
      if (!q) return err(`Punto ${i + 1}: da «busca» o «lat» y «lon».`);
      if (nm(np.at(-1), q) < 0.5) { if (i < x.puntos.length - 1 || np.length > 1) continue; return err('El destino es donde ya estás. Para volver al mismo campo, pon antes algún punto intermedio.'); }
      const a = p.altitud_ft == null ? base : altOk(+p.altitud_ft), ma = altMal(a); if (ma) return err(`Punto ${i + 1}: ${ma}`);
      np.push(q); al.push(a);
    }
    if (np.length < 2) return err('No queda ningún punto al que ir.');
    const r = await comprueba(np, i => al[i]); if (r.rechazada) return r;
    if (!vivo()) return {error: 'El alumno ha tomado el control. No hagas nada más.'};
    if (!localStorage.getItem(KR) && (R.pts?.length || 0) > 1) localStorage.setItem(KR, JSON.stringify(R.foto()));
    vector = 0; R.pon(np, al); firma = mia0 = firmaRuta(); CV().rutaCtl.nueva(); CV().simIA.ap(); leg = CV().rutaActiva?.(); dicho.clear();
    apunta(`${np.slice(1).map(nom).join(' → ')}, a ${base.toLocaleString('es-ES')} ft · ${r.nm} NM, ${r.min} min. ${x.motivo || ''}`, 'o');
    return {ok: true, ...r, final: CV().byId[np.at(-1).id] ? 'Aterriza en el último punto.' : 'El último punto no es un campo: al llegar se te volverá a llamar.'};
  }
  if (n === 'ajusta') {
    const alt = x.altitud_ft == null ? null : altOk(+x.altitud_ft); let hecho = [];
    if (x.altitud_ft != null) {
      const m = altMal(alt); if (m) return err(m);
      const act = CV().rutaActiva?.(), pts = R.pts || [];
      if (act != null && !vector && pts.length > 1) {
        const i0 = Math.max(0, act), np = [{lat: e.lat, lon: e.lon}, ...pts.slice(i0 + 1)], r = await comprueba(np, () => alt); if (r.rechazada) return r; if (!vivo()) return {error: 'El alumno ha tomado el control.'};
        for (let i = i0; i < pts.length - 1; i++) R.setLegAlt(i, alt); CV().simIA.ap();
      } else { const r = await comprueba([{lat: e.lat, lon: e.lon}, lejos(e, 10, e.trk)], () => alt); if (r.rechazada) return r; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; CV().simIA.pon('altSel', alt); }
      hecho.push(`${alt.toLocaleString('es-ES')} ft`);
    }
    if (x.velocidad_kt != null) {
      const F = CV().aeronaves.actual, v = Math.round(+x.velocidad_kt); if (!Number.isFinite(v)) return err('Velocidad no válida.');
      if (v > F.vno || v < CV().aeronaves.vs(0) * 1.3) return err(`Velocidad: entre ${Math.ceil(CV().aeronaves.vs(0) * 1.3)} y ${F.vno} kt.`);
      CV().simIA.pon('gs', v); hecho.push(CV().uv.txt(v));
    }
    if (!hecho.length) return err('Di qué quieres cambiar: altitud o velocidad.');
    apunta(`${hecho.join(', ')}. ${x.motivo || ''}`, 'o'); return {ok: true};
  }
  if (n === 'rumbo') {
    if (e.suelo) return err('Estás en tierra: usa «volar_a».');
    const g = ((+x.grados % 360) + 360) % 360, alt = x.altitud_ft == null ? altOk(e.altSel) : altOk(+x.altitud_ft), m = altMal(alt); if (!Number.isFinite(g)) return err('Rumbo no válido.'); if (m) return err(m);
    const r = await comprueba([{lat: e.lat, lon: e.lon}, lejos(e, 10, g)], () => alt); if (r.rechazada) return r; if (!vivo()) return {error: 'El alumno ha tomado el control.'};
    CV().simIA.pon('altSel', alt); CV().simIA.pon('sel', g); vector = Date.now(); apunta(`Rumbo ${String(Math.round(g) || 360).padStart(3, '0')}°, ${alt.toLocaleString('es-ES')} ft. ${x.motivo || ''}`, 'o'); return {ok: true, avisos: r.avisos};
  }
}
function nubes() {
  const R = CV().ruta, V = CV().vientos, tw = R?.times?.() || [], n = (R?.pts?.length || 0) - 1; if (n < 1) return {error: 'No hay ruta. Ponla antes con «volar_a».'};
  const out = [];
  for (let i = Math.max(0, CV().rutaActiva?.() ?? 0); i < n; i++) for (const f of [0.25, 0.75]) {
    const ms = tw[i] ? tw[i][0] + (tw[i][1] - tw[i][0]) * f : null, c = ms && V?.clouds?.(i, f, ms), w = ms && V?.en?.(i, f, ms, R.legAlt(i));
    out.push({tramo: i + 1, parte: f < 0.5 ? 'primera mitad' : 'segunda mitad', altitud_ft: R.legAlt(i), nubes: c ? c.layers.filter(l => l.c >= 25 && l.lo < 14000).map(l => ({base_ft: Math.round(l.lo / 100) * 100, techo_ft: Math.round(l.hi / 100) * 100, cubierto: l.c})) : 'sin previsión todavía', viento: w ? `${w.dir}° ${w.kt} kt` : 'sin previsión todavía'});
  }
  return {tramos: out, nota: 'Alturas aproximadas, de la previsión por niveles de presión.'};
}

// ---------- pensar: una consulta, cuando pasa algo ----------
async function piensa(porque) {
  if (!on) return; if (pensando) { cola = porque; return; }
  const mia = vez, x0 = CV().simX?.x || 1; pensando = true; est = 'Pensando…'; ultima = Date.now(); pinta();
  if (x0 > 1) CV().simX.pon(1);          // con el tiempo acelerado, mientras piensa volarías kilómetros
  try {
    const sit = await A().situacion(), e = S() || {}, D = CV().sol?.dia?.(e.lat, e.lon, CV().ahora());
    Object.assign(sit, {modo: 'simulador, vuelas tú', combustible_l: e.mot ? Math.round(e.mot.comb) : null, consumo_l_h: e.mot?.lh ? Math.round(e.mot.lh) : null, en_tierra: !!e.suelo, crucero_kt: CV().aeronaves?.actual?.crucero, avion_tipo: CV().aeronaves?.actual?.corto, ocaso: D?.ocaso ? new Date(D.ocaso).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'}) : null, ...(vector ? {fuera_de_ruta: 'vas a un rumbo; usa «sigue_ruta» para volver'} : {})});
    const txt = `MISIÓN: ${mision}\n\nTE LLAMO PORQUE: ${porque}\n\n${diario.length ? `LO ANTERIOR:\n${diario.slice(-12).map(d => `${d.h} ${d.k === 'y' ? 'Alumno: ' : ''}${d.t}`).join('\n')}` : 'Acabas de recibir la misión.'}`;
    fin = '';
    const r = await A().llama([{role: 'user', content: [{type: 'text', text: `<situacion>${JSON.stringify(sit)}</situacion>`}, {type: 'text', text: txt}]}],
      {system: SISTEMA, tools: [...A().TOOLS, ...ORDENES], effort: 'low', maxVueltas: 14, ejecuta: (n, x) => orden(n, x || {}, mia), onHerr: n => { if (mia === vez && on) { est = `Pensando… (${({volar_a: 'pone la ruta', ajusta: 'ajusta', rumbo: 'vira', nubes_y_viento_ruta: 'mira las nubes', meteo: 'mira la meteo', aerodromo: 'mira el campo', alternativos: 'busca campos', espacios_aereos: 'mira los espacios', relieve_ruta: 'mira el relieve', trafico: 'mira el tráfico', notam: 'lee los NOTAM'})[n] || 'decide'})`; pinta(); } }});
    if (mia !== vez || !on) return;
    fallos = 0; est = ''; const t = (fin || r.texto || '').replace(/[*_#`]/g, '').trim();
    if (t && !/^SIN CAMBIOS/i.test(t)) { apunta(t, 'v'); CV().toast(`AI-Pilot: ${t.slice(0, 220)}`, 7000); if (localStorage.getItem('pistalibre-ia-voz') !== '0') CV().decir?.(t.slice(0, 600)); }
    if (fin) return para('Misión cumplida.', true);
  } catch (e2) {
    if (mia !== vez || !on) return;
    fallos++; est = ''; const m = A().errorTxt(e2);
    if (fallos >= 3 || e2?.status === 401 || e2?.status === 402 || e2?.status === 403 || e2?.status === 404) return para(`${m} Sigue el Auto-Pilot.`);
    apunta(`${m} Sigue el Auto-Pilot; lo vuelvo a intentar en un minuto.`, 'e'); cola = porque; ultima = Date.now();
  } finally {
    if (mia === vez) { pensando = false; if (x0 > 1 && CV().simX?.x === 1) CV().simX.pon(x0); pinta(); }
  }
}
function empieza(t) {
  t = String(t || '').trim(); if (!t) return CV().toast('Escribe primero qué quieres que haga.');
  if (!S()) return CV().toast('El AI-Pilot vuela en el simulador: ábrelo primero.');
  if (A().ia === 'no') return CV().toast('La IA está apagada. Enciéndela en Más → IA.', 5000);
  if (!A().listo) { dlg?.close(); return A().ajustes(true); }
  localStorage.setItem(KM, t);
  if (on) { mision += `\nAhora el alumno añade: ${t}`; apunta(t, 'y'); return piensa(`El alumno te dice: «${t}»`); }
  if (document.querySelector('.simwin [data-w="mando"][aria-pressed=true]')) document.querySelector('.simwin [data-w="mando"]').click();
  if (CV().simTomas?.()) CV().simIA.finTyd();
  if (CV().simPausado?.()) CV().simPausa(false);
  if (firmaRuta() !== mia0) localStorage.removeItem(KR);          // (si la ruta puesta es la suya, la tuya sigue guardada)
  on = true; vez++; mision = t; diario = []; fallos = 0; cola = null; vector = 0; dicho.clear(); firma = firmaRuta(); leg = CV().rutaActiva?.(); volo = !S().suelo; pensando = false;
  apunta(t, 'y'); CV().toast('AI-Pilot: pensando el vuelo. Si tocas los mandos, el avión vuelve a ser tuyo.', 5000);
  piensa('Empieza la misión.');
}
// deja de mandar la IA; el avión sigue con lo que llevaba (piloto automático) o con tus mandos
function para(t, bien) {
  if (!on) return; on = false; vez++; pensando = false; cola = null; est = ''; vector = 0; A().aborta?.();
  apunta(t, bien ? 'v' : 'e'); CV().toast(`AI-Pilot: ${t}`, 6000); if (!bien) CV().decir?.('Fin del AI-Pilot.'); pinta();
}
const tocado = k => { if (on) para({ap: 'Has quitado el Auto-Pilot: el avión es tuyo.', man: 'Has cogido los mandos: el avión es tuyo.'}[k] || 'Has cambiado los valores: el avión es tuyo. Sigue con lo que has puesto.'); };

// ---------- qué ha cambiado: cada 2 s, sin gastar; solo si hay un motivo se consulta ----------
setInterval(() => {
  if (!on) return; const e = S(); if (!e) return para('El simulador se ha cerrado.');
  if (CV().simPausado?.() || pensando) return;
  const act = CV().rutaActiva?.(), R = CV().ruta, pts = R?.pts || [], espera = Date.now() - ultima; let m = null;
  const una = (k, t) => { if (!m && !dicho.has(k)) { dicho.add(k); m = t; } };
  if (firmaRuta() !== firma) { firma = firmaRuta(); leg = act; m = 'El alumno ha cambiado la ruta.'; }
  if (!e.suelo && e.gs > 40) volo = true;
  if (volo && e.suelo && e.gs < 1) { volo = false; m = `Has aterrizado y estás parado${CV().campoCerca?.(e, 2) ? ` en ${nom(CV().campoCerca(e, 2))}` : ''}.`; }
  else if (!e.suelo) {
    if (act == null && !vector) una('fin' + firma, 'Has llegado al final de la ruta y el avión sigue en el aire, sin ruta.');
    if (vector && Date.now() - vector > 300e3) { vector = Date.now(); m = m || 'Llevas 5 minutos a un rumbo, fuera de la ruta.'; }
    if (act != null && leg != null && act !== leg && !m) m = pts[act + 1] ? `Tramo nuevo: vas hacia ${nom(pts[act + 1])}.` : null;
    if (e.mot && e.mot.comb < 20) una('comb', `Quedan ${Math.round(e.mot.comb)} L de combustible.`);
    const D = CV().sol?.dia?.(e.lat, e.lon, CV().ahora()); if (D?.ocaso && D.ocaso - CV().ahora() < 30 * 60e3 && D.ocaso > CV().ahora()) una('ocaso', 'Quedan menos de 30 minutos para el ocaso.');
    const f = CV().faseCampo?.(e, e.alt);
    if (act != null && !f) for (const i of [Math.max(0, act), Math.max(0, act) + 1]) {
      const tw = R.times?.()?.[i], c = tw && CV().vientos?.clouds?.(i, 0.6, tw[0] + (tw[1] - tw[0]) * 0.6), h = R.legAlt?.(i);
      if (c?.layers?.some(l => l.c >= 60 && l.lo < h + 300 && l.hi > h - 300)) una('nube' + i, `La previsión da nubes a tu altitud (${h} ft) en el tramo ${i + 1}.`);
    }
    if (!m && !f && espera > 300e3) m = 'Revisión periódica (5 minutos sin mirar).';
  }
  leg = act;
  if (m) cola = cola && !cola.includes(m) ? `${cola} ${m}` : m;
  if (cola && espera > (fallos ? 60e3 : 20e3)) { const c = cola; cola = null; piensa(c); }
}, 2000);

// ---------- la hoja «¿Quién pilota?» ----------
let dlg = null, abierta = false;
const modo = () => on ? 'ia' : document.querySelector('.simwin [data-w="mando"]')?.getAttribute('aria-pressed') === 'true' ? 'man' : S()?.ap || document.querySelector('.simwin [data-w="ap"]')?.getAttribute('aria-pressed') === 'true' ? 'ap' : 'val';
const IDEAS = ['Vuela mi ruta y aterriza', 'Aterriza en el campo más cercano que valga', 'Una vuelta de 20 minutos y vuelve', 'Llévame a un campo que no conozca'];
function abre() {
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'v2hoja piloto'; document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>¿Quién pilota?</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <div class="pmod" role="group" aria-label="Quién pilota">
        <button type="button" data-p="man"><b>Manual</b><small>Tú, con los mandos</small></button><button type="button" data-p="ap"><b>Auto-Pilot</b><small></small></button><button type="button" data-p="ia"><b>AI-Pilot</b><small>Le das una misión y decide</small></button></div>
      <section class="pia" hidden><p class="pest" aria-live="polite"></p><label for="pmis">Misión</label><textarea id="pmis" rows="3" maxlength="600" placeholder="Por ejemplo: llévame a Sigüenza evitando las nubes y aterriza"></textarea>
        <div class="pid">${IDEAS.map(i => `<button type="button" data-i="${esc(i)}">${esc(i)}</button>`).join('')}</div>
        <div class="pbt"><button type="button" class="pemp"></button><button type="button" class="ppar" hidden>Quitar el AI-Pilot</button></div>
        <button type="button" class="pvu" hidden>Volver a la ruta que tenías</button>
        <ol class="plog" reversed></ol>
        <p class="pnota">Solo en el simulador. Usa tu clave de Anthropic, y cada consulta se cobra en tu cuenta. La app comprueba el relieve, el combustible y las zonas prohibidas antes de cumplir cada orden.</p></section>`;
    dlg.addEventListener('click', e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close();
      const p = e.target.closest('[data-p]')?.dataset.p, i = e.target.closest('[data-i]')?.dataset.i, W = k => document.querySelector(`.simwin [data-w="${k}"]`);
      if (i) { dlg.querySelector('textarea').value = i; return; }
      if (e.target.closest('.pemp')) { const ta = dlg.querySelector('textarea'), t = ta.value; if (t.trim()) { ta.value = ''; } empieza(t); if (on) dlg.close(); return pinta(); }
      if (e.target.closest('.ppar')) { para('Lo has quitado. Sigue el Auto-Pilot.'); return pinta(); }
      if (e.target.closest('.pvu')) { const f = JSON.parse(localStorage.getItem(KR) || 'null'); if (on) para('Vuelves a tu ruta.'); localStorage.removeItem(KR); if (f) CV().ruta.carga(f).then(v => v && CV().rutaCtl.nueva()); return dlg.close(); }
      if (p === 'ia') { abierta = true; const ta = dlg.querySelector('textarea'); if (!on && !ta.value) ta.value = localStorage.getItem(KM) || ''; return pinta(); }
      if (p === 'man') { dlg.close(); if (modo() !== 'man') { tocado('man'); W('mando')?.click(); } }
      if (p === 'ap') {
        const eraIA = on; if (on) para('Lo has quitado. Sigue el Auto-Pilot.'); dlg.close();
        if (modo() === 'man') W('mando')?.click();
        if (CV().rutaActiva?.() == null) return CV().toast('El Auto-Pilot necesita una ruta activa: actívala en «Ruta».', 5000);
        if (!eraIA && modo() !== 'ap') W('ap')?.click();
      }
    });
    dlg.addEventListener('close', () => { abierta = false; });
  }
  abierta = on; dlg.showModal(); pinta(); dlg.scrollTop = 0;
}
function pinta() {
  document.dispatchEvent(new CustomEvent('aipilot'));
  if (!dlg?.open) return; const q = s => dlg.querySelector(s), m = modo();
  for (const b of dlg.querySelectorAll('[data-p]')) b.setAttribute('aria-pressed', String(b.dataset.p === (abierta && !on ? 'ia' : m)));
  q('[data-p=ap] small').textContent = CV().rutaActiva?.() != null ? 'Sigue la ruta activa' : 'Necesita una ruta activa';
  q('.pia').hidden = !(abierta || on); q('.pest').textContent = on ? est || 'Al mando. Te aviso si cambio algo.' : ''; q('.pest').hidden = !on; q('.pest').classList.toggle('pp', !!est);
  q('label').textContent = on ? 'Dile algo más' : 'Misión'; q('textarea').placeholder = on ? 'Por ejemplo: sube a 6500 pies, o mejor aterriza en Casarrubios' : 'Por ejemplo: llévame a Sigüenza evitando las nubes y aterriza';
  q('.pid').hidden = on; q('.pemp').textContent = on ? 'Enviar' : 'Empezar'; q('.pemp').disabled = false; q('.ppar').hidden = !on; q('.pvu').hidden = !localStorage.getItem(KR) || pensando;
  const h = [...diario].reverse().map(d => `<li class="k${d.k}"><time>${d.h}</time><span>${esc(d.t)}</span></li>`).join(''), l = q('.plog'); if (l._h !== h) l.innerHTML = l._h = h; l.hidden = !h;
}
CV().aipilot = {abre, empieza, para, tocado, get on() { return on; }, get pensando() { return pensando; }, get modo() { return modo(); }, get diario() { return diario; }, orden: (n, x) => orden(n, x, vez)};
}
