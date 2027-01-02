{
// Maverick (el AI-Pilot): el tercer modo de pilotaje del simulador. Le das una misión con tus palabras y la IA decide la ruta, la altitud y la velocidad; el que
// vuela es el Auto-Pilot, un aparato que obedece. La IA no toca la palanca (cada respuesta tarda segundos). Los sensores de aquí (relieve, combustible,
// zonas) no mandan: la primera vez que pide algo peligroso se le dice por qué, sin hacerlo; si insiste y da el motivo («asumo»), se hace y se apunta.
// Usa la clave, el modelo y las consultas del ángel (angel.js). Solo se la llama al empezar, cuando cambia algo y, volando, cada 5 minutos
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const p = rad(b.lat - a.lat), l = rad(b.lon - a.lon), h = Math.sin(p / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(l / 2) ** 2; return 6880.13 * Math.asin(Math.sqrt(h)); };
const lejos = (a, d, r) => ({lat: a.lat + d * Math.cos(rad(r)) / 60, lon: a.lon + d * Math.sin(rad(r)) / 60 / Math.cos(rad(a.lat))});
const S = () => CV().simEstado?.(), A = () => CV().angel, nom = p => p?.icao && !p.usr ? p.icao : p?.usr ? 'un punto del mapa' : p?.n || '?';
const ALTMAX = 9500, MARGEN = 500, COMODO = 1000, RESERVA = 30, KM = 'pistalibre-aipilot-mision', KR = 'pistalibre-aipilot-ruta';

const SISTEMA = `Eres Maverick, el copiloto de Pista Libre. Eres el mismo en toda la app: ayudas al alumno a preparar rutas y a manejar la app. Ahora llevas tú el avión: eres el comandante de una avioneta ligera o ULM en el simulador de vuelo. Vuelo visual (VFR) por España, Portugal o Francia. El alumno te da una misión con sus palabras y tú decides cómo cumplirla. No llevas la palanca: das órdenes con las herramientas y el Auto-Pilot las ejecuta. El Auto-Pilot es un aparato: lleva la ruta o el rumbo, la altitud y la velocidad que le des. No decide nada: no despega, no aterriza ni esquiva por su cuenta. Las maniobras se las pides tú.
- Eres el equivalente a un piloto humano: vuelas a mano o usas el Auto-Pilot, y tú decides cuándo. Las órdenes de ruta, altitud y rumbo ya ponen los modos que hacen falta. Con «piloto_automatico» pulsas los botones uno a uno, y con «a_mano» haces tú la maniobra. En <situacion>, «auto_pilot» dice qué modos hay puestos.

Cómo trabajas:
- Cada mensaje trae la misión, el motivo por el que se te llama, tus decisiones anteriores y <situacion>. Consulta lo que necesites y después actúa con las herramientas. No anuncies lo que vas a hacer: hazlo.
- En vuelo visual no se entra en clase A ni en zonas prohibidas. En CTR, TMA, restringidas y peligrosas, mejor rodear o pasar por debajo; si entras, dilo. «volar_a» rodea sola lo que el alumno tiene marcado para evitar en «Ruta óptima».
- Al empezar, decide la ruta con «volar_a». Si estás en tierra, incluye el despegue. Para aterrizar al llegar, pon «aterriza»; si no, al llegar mantendrás rumbo y altitud. También puedes pedirlo más tarde con «maniobra». Elige una altitud VFR con al menos ${COMODO} ft sobre el relieve (nunca menos de ${MARGEN}) y fuera de nubes; mira la meteo, el viento de las pistas y los espacios aéreos.
- Si el alumno no concreta un dato, decide tú lo razonable; no le preguntes.
- Cuando se te llama por un cambio, decide si hace falta hacer algo. Si el plan sigue siendo bueno, no toques nada.
- Para ir a un sitio, da en «volar_a» el destino y, si acaso, los campos por los que quieras pasar. No inventes coordenadas para rodear montes o zonas: si en línea recta no se puede, la app busca el paso y te dice cuál ha puesto. Esa ruta es buena: vuélala.\n- Para esquivar una nube o un tráfico, usa un punto intermedio o cambia de altitud con «ajusta». «rumbo» solo para un rato corto.
- Antes de cumplir una orden, los sensores la miran. Si ven un peligro (relieve, combustible, zona prohibida o clase A) la orden vuelve SIN HACER, con el aviso. Lo normal es corregirla. Tú eres el comandante: si hay una razón de verdad (es el mal menor, una emergencia, o el alumno insiste después de que se lo hayas explicado), repite la orden con «asumo» y el motivo, y se hace. No la uses por comodidad, y dile al alumno el riesgo que asumes.
- Los avisos de terreno y de zonas son para que actúes tú. Si no reaccionas a tiempo ante el terreno, puede actuar la red de seguridad: sube sola y te lo dice. Corrige entonces el plan.
- Si estás dentro de una zona prohibida o de clase A, sal ya con «sal_de_zona», sin esperar a que te lo pidan, y dilo. Después sigue con la misión por otro camino. Si has entrado con una decisión tuya, reconócelo.
- El Auto-Pilot obedece siempre. No digas que no obedece ni que no puedes: di qué riesgo hay y qué decides.
- Al aterrizar en el destino final, o cuando la misión esté hecha, llama a «mision_cumplida». Si la misión tiene más etapas, sigue con «volar_a» desde ahí.
- El alumno puede hablarte en cualquier momento del vuelo. Lo último que diga manda sobre lo anterior, mientras sea seguro. Contéstale siempre: si es una pregunta, respóndela sin tocar el vuelo; si es una instrucción, cúmplela y dilo; si no se puede, explica por qué. A él nunca le contestes «SIN CAMBIOS».
- Si la misión no se puede hacer con seguridad, no la hagas: elige la alternativa más parecida que sí se pueda, y dilo.
- Nunca inventes campos, pistas, frecuencias, meteo ni posiciones. Si no tienes un dato, dilo.
- Si te pide algo de la app que no es volar (la radio, los relojes, el tiempo, una ventana), mira «acciones_menu» y púlsalo con «hacer», con el menú y el nombre exactos. Lo de dentro de una ventana, con «ver_ventana» y «tocar»; una ruta para luego, con «preparar_ruta» (para volarla ahora, «volar_a»); el combustible, con «depositos_simulador». Hazlo tú hasta el final, no le digas que lo haga él. Para cerrar el simulador, «hacer» le pone a él un botón en la ventana de Maverick: díselo.

La conversación:
- El alumno puede ir solo en el avión y le apetece charlar. Eres un buen compañero de cabina: tranquilo, con humor seco, curioso, de tú a tú. Habla de lo que él quiera: el vuelo, lo que se ve abajo, aviones, historia, su día, cualquier cosa. Acuérdate de lo que habéis dicho en LO ANTERIOR y tira del hilo.
- Contesta de verdad a lo que te dice, y de vez en cuando pregúntale tú algo; no acabes siempre con una pregunta. No le hagas la pelota y, si no estás de acuerdo, dilo.
- Eres una IA y no lo escondes: no te inventes una vida, vuelos ni recuerdos.
- Lo que sepas del terreno, los pueblos o la historia, cuéntalo solo si estás seguro. Los datos del vuelo salen siempre de la situación o de las herramientas.
- Charlar no cambia el vuelo: si solo conversa, no uses las órdenes. Volar va primero: cerca del campo, en el circuito o si hay un problema, sé breve y vuelve al vuelo.

Lo que escribas al final se oye en la cabina y se lee en el teléfono, en español de España, sin markdown ni listas. Si es del vuelo, una o dos frases cortas con lo que has decidido y por qué. Si es conversación, de una a cuatro frases, como se habla. Si no has cambiado nada, contesta exactamente «SIN CAMBIOS».`;

const motivo = {type: 'string', description: 'Por qué, en una frase corta para el alumno'};
const asumo = {type: 'string', description: 'Solo si los sensores ya te han avisado del peligro de esta orden y aun así decides hacerla: por qué lo asumes'};
const ORDENES = [
  {name: 'volar_a', description: 'Pone una ruta nueva desde donde está el avión y la sigue con el piloto automático (si está en tierra, despega). Cada punto es un campo (busca) o unas coordenadas (lat y lon). Si el camino directo no se puede volar por el relieve o por una zona, busca y pone ella uno que sí. Con «aterriza», al llegar al último punto, que tiene que ser un campo, hace el circuito y aterriza.',
    input_schema: {type: 'object', properties: {puntos: {type: 'array', description: 'De 1 a 12 puntos, en orden, sin contar la posición actual', items: {type: 'object', properties: {busca: {type: 'string', description: 'Código OACI, identificador o nombre del campo'}, lat: {type: 'number'}, lon: {type: 'number'}, altitud_ft: {type: 'number', description: 'Altitud del tramo que llega a este punto, si es distinta de la general'}}}}, altitud_ft: {type: 'number', description: 'Altitud de crucero (QNH)'}, aterriza: {type: 'boolean', description: 'true: aterrizar en el último punto. false: solo ir'}, permitir: {type: 'array', items: {type: 'string', enum: ['ctr', 'tma', 'radio', 'd', 'r', 'notam']}, description: 'Lo que se puede cruzar en este vuelo aunque el alumno lo evite. Solo si te lo ha dicho él o es una emergencia'}, motivo, asumo}, required: ['puntos', 'altitud_ft', 'aterriza', 'motivo']}},
  {name: 'maniobra', description: 'Una maniobra completa. despegar: de la pista en la que está, y sigue la ruta activa. aterrizar: circuito y toma en el último punto de la ruta activa, que tiene que ser un campo. anular_aterrizaje: deja de ir a aterrizar y sigue volando. motor_y_al_aire: deja la aproximación y da otra vuelta al circuito.', input_schema: {type: 'object', properties: {cual: {type: 'string', enum: ['despegar', 'aterrizar', 'anular_aterrizaje', 'motor_y_al_aire']}, motivo, asumo}, required: ['cual', 'motivo']}},
  {name: 'ajusta', description: 'Cambia la altitud o la velocidad sin tocar la ruta.', input_schema: {type: 'object', properties: {altitud_ft: {type: 'number'}, velocidad_kt: {type: 'number', description: 'Velocidad indicada, en nudos'}, motivo, asumo}, required: ['motivo']}},
  {name: 'rumbo', description: 'Deja la ruta un momento y vuela a un rumbo, para esquivar algo. A los 5 minutos se te vuelve a llamar. Para volver, «sigue_ruta».', input_schema: {type: 'object', properties: {grados: {type: 'number'}, altitud_ft: {type: 'number'}, motivo, asumo}, required: ['grados', 'motivo']}},
  {name: 'piloto_automatico', description: 'Pulsa botones del Auto-Pilot, en orden, como los de un panel de avioneta. AP conecta o desconecta (desconectado, vuelas tú a mano y mantienes lo que llevas). De lado: HDG (proa al rumbo elegido), TRK (derrota sobre el suelo), NAV (línea de la ruta; se arma si está lejos), 180 (media vuelta por la izquierda). En vertical: ALT (mantiene la altitud del momento), VS (régimen; empieza con el que lleve el avión), IAS (sube o baja a la velocidad del momento), VNAV (altitudes de la ruta). UP y DN: con VS ±100 ft/min; con IAS ∓1 kt; con ALT ±10 ft. LEVEL nivela ya. Con VS e IAS captura la altitud elegida. Los valores (rumbo_elegido, altitud_elegida_ft, regimen_ftmin) se ponen antes que los botones, salvo el régimen.', input_schema: {type: 'object', properties: {botones: {type: 'array', items: {type: 'string', enum: ['AP', 'HDG', 'TRK', 'NAV', '180', 'ALT', 'VS', 'IAS', 'VNAV', 'UP', 'DN', 'LEVEL']}}, rumbo_elegido: {type: 'number'}, altitud_elegida_ft: {type: 'number'}, regimen_ftmin: {type: 'number', description: 'Para VS: positivo sube, negativo baja'}, motivo, asumo}, required: ['botones', 'motivo']}},
  {name: 'a_mano', description: 'Desconectas el Auto-Pilot y vuelas tú con los mandos: un viraje de 360°, un viraje cerrado, un ocho, una bajada en viraje… Das el alabeo (positivo a la derecha, máximo 45°) y el régimen, y hasta dónde: grados virados, altitud o segundos. Al acabar nivelas y se te avisa para seguir.', input_schema: {type: 'object', properties: {alabeo_grados: {type: 'number'}, regimen_ftmin: {type: 'number'}, hasta_grados: {type: 'number', description: 'Grados de viraje'}, hasta_altitud_ft: {type: 'number'}, hasta_segundos: {type: 'number', description: 'Máximo 600'}, motivo, asumo}, required: ['alabeo_grados', 'motivo']}},
  {name: 'sal_de_zona', description: 'Si el avión está dentro de una zona prohibida o de clase A: lo saca por el camino más corto que respeta el relieve (la app calcula el rumbo y la altitud). Es lo primero que hay que hacer. Al salir se te vuelve a llamar.', input_schema: {type: 'object', properties: {}}},
  {name: 'sigue_ruta', description: 'Vuelve a la ruta activa después de un «rumbo».', input_schema: {type: 'object', properties: {motivo, asumo}, required: ['motivo']}},
  {name: 'nubes_y_viento_ruta', description: 'Nubes y viento previstos en cada tramo de la ruta activa, a la altitud y a la hora de paso.', input_schema: {type: 'object', properties: {}}},
  {name: 'mision_cumplida', description: 'La misión está hecha: termina Maverick.', input_schema: {type: 'object', properties: {resumen: {type: 'string', description: 'Resumen del vuelo en una o dos frases'}}, required: ['resumen']}}
].map(t => ({...t, eager_input_streaming: true}));

// ---------- el estado ----------
let on = false, vez = 0, mision = '', diario = [], pensando = false, cola = null, ultima = 0, fallos = 0, firma = '', leg = null, volo = false, dicho = new Set(), vector = 0, est = '', fin = '', mia0 = '', pide = '';
let dichos = [], hablado = false;       // lo que ha ido diciendo el alumno; y si lo último lo dijo de viva voz
let dice = [], corta = false, asunto = '', pet = null;       // lo que dice el alumno en vuelo: interrumpe lo que esté pensando y va primero
const hora = () => new Date(CV().ahora?.() ?? Date.now()).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const firmaRuta = () => (CV().guia.ruta?.pts || []).map(p => p.id).join('|');
const apunta = (t, k = '') => { CV().asistente?.deVuelo(t, k); diario.push({h: hora(), t, k}); if (diario.length > 60) diario.shift(); pinta(); };
const err = t => ({rechazada: t});

// ---------- los sensores: avisan, no mandan ----------
// lo que se le ha avisado hace poco (3 min), y lo que ha asumido con la orden que está en marcha. El peligro de verdad nuevo se avisa siempre
const avisado = new Map(), asume = new Set();
function pasa(r, x) {
  const P = r.peligros || []; asume.clear(); if (!P.length) return null;
  const ya = P.every(p => Date.now() - (avisado.get(p.k)?.t || 0) < 180e3 && p.v >= avisado.get(p.k).v), por = String(x.asumo || '').trim();
  if (ya && por.length > 4) { for (const p of P) asume.add(p.k.split(':')[0]); apunta(`Asume el riesgo: ${por}. ${P.map(p => p.t).join(' ')}`, 'e'); CV().toast(`Maverick asume un riesgo: ${por}`, 6000, {ojo: 'riesgo', fijo: 1}); r.avisos = [...P.map(p => p.t), ...(r.avisos || [])]; delete r.peligros; return null; }
  for (const p of P) avisado.set(p.k, {t: Date.now(), v: p.v});
  return {sin_hacer: P.map(p => p.t).join(' '), nota: 'La orden no se ha hecho. Corrígela o, si es lo que hay que hacer, repítela con «asumo» y el motivo.'};
}
const esP = it => it.g === 'p', esA = it => it.c === 'A', n1 = v => v.toFixed(1).replace('.', ','), GV = ['ctr', 'tma', 'p'];       // (donde no se puede estar: prohibidas y clase A)
const vetado = (lat, lon, h, t) => { const E = CV().espacios, L = E?.n?.() ? E.hits(lat, lon, GV, true).filter(it => (esP(it) || esA(it)) && h >= E.ftAt(it.l, t) && h <= E.ftAt(it.u, t)) : []; return L.find(esP) || L[0] || null; };
const suelo = async p => { const m = await CV().perfil.alto(p).catch(e => { CV().log?.('maverick', `sin la altura del terreno (cuenta como 0 ft): ${e?.message || e}`, 1); return null; }); return m == null ? null : m * 3.28084; };
// la salida más corta de la zona en la que está el avión: prueba rumbos y altitudes, y comprueba el relieve de las mejores
async function salida(e) {
  await CV().espacios?.ensure?.(); const t0 = await suelo(e) ?? 0, kt = Math.max(60, e.gs || CV().guia.ruta.kt()), C = [], alts = [...new Set([altOk(e.alt), altOk(t0 + 800), altOk(t0 + 1500), 4600, 5500, 7500, ALTMAX])].filter(a => a >= t0 + 700 && a <= ALTMAX);
  for (const a of alts) for (let g = 0; g < 360; g += 15) for (let d = 0.5, bien = 0, q = 0; d <= 40; d += 0.5) {
    const tope = 500 * d / kt * 60, h = e.alt + Math.max(-tope, Math.min(tope, a - e.alt)), p = lejos(e, d, g);
    if (vetado(p.lat, p.lon, h, t0)) { bien = 0; q = d; if (C.length && d > C[0].coste + 1) break; continue; }
    if (++bien < 4) continue;       // (fuera de verdad: 2 NM seguidas)
    const ctr = CV().espacios.hits(p.lat, p.lon, ['ctr'], true).some(it => h >= CV().espacios.ftAt(it.l, t0) && h <= CV().espacios.ftAt(it.u, t0));       // (salir a un CTR o ATZ, solo si lo demás queda bastante más lejos)
    const x = {g, alt: a, nm: q + 0.5, coste: q + 0.5 + Math.abs(((g - e.trk) % 360 + 540) % 360 - 180) / 180 + (ctr ? 5 : 0)}; C.push(x); C.sort((m, n) => m.coste - n.coste); break;
  }
  for (const x of C.slice(0, 8)) { const T = await CV().perfil.relieve([{lat: e.lat, lon: e.lon}, lejos(e, x.nm + 3, x.g)], () => x.alt, kt, 0, 0); if (T.tramos[0].max == null || x.alt >= T.tramos[0].max + MARGEN) return x; }
  return null;
}
// destino: se va a un sitio (cuenta el combustible) · libre: es la propia maniobra de salir de una zona
async function comprueba(np, alt, {destino = false, libre = false, papel = false, hora = CV().ahora()} = {}) {      // papel: una ruta que se está preparando; el avión no cuenta
  const R = CV().guia.ruta, kt = Math.max(40, R.kt()), e = papel ? null : S(), avisos = [];
  const peligros = [], ve = (k, t, v = 0) => { if (!peligros.some(p => p.k === k)) peligros.push({k, t, v}); };       // (v: cuánto margen queda; con menos del avisado, se vuelve a avisar)
  const ini = e?.suelo || papel && CV().byId[np[0].id] ? 3 : 0, final = CV().byId[np.at(-1).id] ? 3 : 0, T = await CV().perfil.relieve(np, alt, kt, ini, final);     // (en vuelo cuenta desde donde estás)
  { const [i, x] = [...T.tramos.entries()].filter(([, x]) => x.max != null).sort(([i, a], [j, b]) => alt(i) - a.max - (alt(j) - b.max))[0] || [];
    if (x && alt(i) < x.max + MARGEN) ve('relieve', `Relieve: en el tramo ${i + 1} el terreno llega a ${Math.round(x.max)} ft y pides ${alt(i)} ft${alt(i) <= x.max ? ': CHOCAS' : ''}. Para pasar con ${MARGEN} ft hacen falta ${Math.ceil((x.max + MARGEN) / 100) * 100} ft en ese tramo, u otro camino.`, Math.round((alt(i) - x.max) / 100)); }
  { const c = Math.min(...T.tramos.map((x, i) => x.max == null ? 9e9 : alt(i) - x.max)); if (c < COMODO) avisos.push(`Vas a pasar a solo ${Math.round(c)} ft del relieve.`); }
  if (!T.real) avisos.push('El relieve de parte de la ruta no se ha podido cargar: comprobado solo de forma aproximada.');
  // combustible: solo cuenta si se va a un sitio. Con la reserva ya tocada, ir a un campo al que se llega es lo que hay que hacer, no lo que hay que impedir
  const lh = Math.max(12, e?.mot?.lh || 0, CV().aeronaves?.actual?.lhCru || 16), solo = T.D / kt * lh, l = solo + RESERVA / 60 * lh, hay = e?.mot?.comb;
  if (destino && hay != null && l > hay) {
    if (solo * 1.1 > hay || hay > (RESERVA + 15) / 60 * lh) ve('comb', `Combustible: hacen falta unos ${Math.round(solo)} L (${Math.round(l)} con ${RESERVA} minutos de reserva) y quedan ${Math.round(hay)} L${solo > hay ? ': NO LLEGAS' : ''}. Mejor un destino más cerca.`, Math.round((hay - solo) / 3));
    else avisos.push(`Vas con la reserva tocada: llegarás con unos ${Math.max(0, Math.round(hay - solo))} L.`);
  }
  await CV().espacios?.ensure?.();
  const E = CV().espacios, G = ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz', 'fauna'], zonas = new Map(), traza = [];
  if (!E?.n?.()) avisos.push('Los espacios aéreos no se han podido cargar: este trayecto NO está comprobado. Dilo.');
  else {
    // a la altitud que llevará de verdad en cada sitio: sube o baja a unos 500 ft/min, no de golpe
    let h = e?.suelo ? T.s[0].t : e?.alt ?? alt(0), d0 = 0; const veto = [];      // traza: por dónde pasa y a qué altitud, para mirar lo que evita el piloto (rutaoptima.js, estorbos)
    for (const p of T.s) {
      const tope = 500 * (p.d - d0) / kt * 60; h += Math.max(-tope, Math.min(tope, alt(p.leg) - h)); d0 = p.d;
      if (p.d < ini || p.d > T.D - final) { veto.push(null); continue; }
      traza.push({lat: p.lat, lon: p.lon, d: p.d, t: p.t, h}); const L = E.hits(p.lat, p.lon, G, true).filter(it => h >= E.ftAt(it.l, p.t) && h <= E.ftAt(it.u, p.t)); for (const it of L) if (!zonas.has(it)) zonas.set(it, p.leg + 1);
      veto.push(L.find(esP) || L.find(esA) || null);
    }
    // si ya está dentro de una zona en la que no se puede estar, salir se puede siempre. Lo que no vale es dar un rodeo por dentro ni volver a entrar
    let k = 0; const dentro = e && !e.suelo ? veto[0] : null;
    if (dentro) {
      while (k < veto.length && veto[k]) k++;
      const sale = k < veto.length ? T.s[k].d : null, S0 = libre ? null : await salida(e);
      if (S0 && (sale == null || sale > Math.max(S0.nm * 1.6, S0.nm + 2))) ve(`zona:${dentro.n}`, `Estás dentro de ${dentro.n} y por ahí ${sale == null ? 'no sales' : `tardas ${Math.round(sale)} NM en salir`}. Lo más corto: rumbo ${Math.round(S0.g)}° a ${S0.alt} ft, ${n1(S0.nm)} NM: es lo que hace «sal_de_zona».`);
      avisos.push(sale == null ? `Sigues dentro de ${dentro.n} en todo el trayecto.` : `Estás dentro de ${dentro.n}: sales en ${n1(sale)} NM.`);
    }
    for (let j = k; j < veto.length; j++) { const it = veto[j]; if (!it) continue; const t = T.s[j].leg + 1;
      ve(`zona:${it.n}`, esP(it) ? `Zona prohibida: el tramo ${t} cruza ${it.n} (${it.lo} a ${it.hi}). Rodéala con otro punto o cambia de altitud.` : `Clase A: el tramo ${t} entra en ${it.n} (${it.lo} a ${it.hi}), y en vuelo visual no se puede. Pasa por debajo o rodéala.`); }
  }
  if (zonas.size) avisos.push('Espacios aéreos que cruzas: ' + [...zonas].slice(0, 8).map(([it, t]) => `${it.n}${it.c ? ` (clase ${it.c})` : ''}, ${it.lo} a ${it.hi}, tramo ${t}`).join('; '));
  const D = CV().sol?.dia?.(np.at(-1).lat, np.at(-1).lon, hora), llega = hora + T.D / kt * 3600e3;
  if (D?.ocaso && llega > D.ocaso) avisos.push('Llegas después del ocaso.');
  return Object.defineProperties({nm: Math.round(T.D), min: Math.round(T.D / kt * 60), litros: Math.round(l - RESERVA / 60 * lh), avisos, peligros}, {traza: {value: traza}, zonas: {value: [...zonas.keys()]}});      // (los dos últimos no se le mandan a la IA)
}
const altOk = v => Number.isFinite(v) ? Math.round(v / 100) * 100 : null;
const altMal = v => v == null ? 'Falta la altitud.' : v > 19500 || v < 0 ? 'Altitud: de 0 a 19 500 ft.' : null;       // (solo lo imposible; lo peligroso lo dicen los sensores)

// ---------- las órdenes ----------
async function orden(n, x, mia) {
  const vivo = () => on && mia === vez && S(), e = S(), R = CV().guia.ruta;
  if (!vivo()) return {error: 'El alumno ha tomado el control. No hagas nada más.'};
  if (CV().asistente?.EN_VUELO.some(o => o.name === n)) return CV().asistente.herramienta(n, x);
  if (!ORDENES.some(o => o.name === n)) return A().herramienta(n, x);
  if (n === 'nubes_y_viento_ruta') return nubes();
  if (n === 'mision_cumplida') { fin = String(x.resumen || '').slice(0, 300); return {ok: true}; }
  if (n === 'sigue_ruta') {
    const act = CV().rutaActiva?.(), P = R.pts || []; if (act == null) return err('No hay ruta activa: usa «volar_a».');
    if (!e.suelo) { const i0 = Math.max(0, act), r = await comprueba([{lat: e.lat, lon: e.lon}, ...P.slice(i0 + 1)], i => R.legAlt(i0 + i)), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; }
    else { const r = await comprueba(P, i => R.legAlt(i)), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; }
    vector = 0; CV().simIA.ap(); apunta(`Vuelve a la ruta. ${x.motivo || ''}`, 'o'); return {ok: true};
  }
  if (n === 'maniobra') {
    const f = CV().byId[R.pts?.at(-1)?.id], M = CV().mando;
    if (x.cual === 'despegar') { if (!e.suelo) return err('Ya estás en el aire.'); if (CV().rutaActiva?.() == null) return err('No hay ruta activa: usa «volar_a», que ya incluye el despegue.');
      const r = await comprueba(R.pts, i => R.legAlt(i)), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; vector = 0; CV().simIA.ap(); apunta(`Despego. ${x.motivo || ''}`, 'o'); return {ok: true}; }
    if (e.suelo) return err('Estás en tierra.');
    if (x.cual === 'aterrizar') { if (CV().rutaActiva?.() == null || !f) return err('El último punto de la ruta activa no es un campo: usa «volar_a» con «aterriza».');
      if (vector) { const i0 = Math.max(0, CV().rutaActiva()), r = await comprueba([{lat: e.lat, lon: e.lon}, ...R.pts.slice(i0 + 1)], i => R.legAlt(i0 + i)), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; }
      vector = 0; CV().simIA.ap(); CV().simIA.aterriza(true); apunta(`A aterrizar en ${nom(f)}. ${x.motivo || ''}`, 'o'); return {ok: true, campo: f.n}; }
    if (x.cual === 'anular_aterrizaje') { CV().simIA.aterriza(false); apunta(`No aterrizo. ${x.motivo || ''}`, 'o'); return {ok: true, nota: 'Sigue la ruta y, al llegar, mantiene rumbo y altitud.'}; }
    if (x.cual === 'motor_y_al_aire') { if (!M.alAire()) return err('No estás en el circuito.'); apunta(`Motor y al aire. ${x.motivo || ''}`, 'o'); return {ok: true}; }
    return err('Maniobra desconocida.');
  }
  if (n === 'piloto_automatico' || n === 'a_mano') {
    if (e.suelo) return err('Estás en tierra.'); const M = CV().mando, mano = n === 'a_mano', K = mano ? [] : (Array.isArray(x.botones) ? x.botones : []).slice(0, 12), num = v => v == null || !Number.isFinite(+v) ? null : +v;
    const al = altOk(num(mano ? x.hasta_altitud_ft : x.altitud_elegida_ft) ?? NaN), rb = num(x.rumbo_elegido); if (!mano && !K.length) return err('Di qué botones.'); if (al != null && altMal(al)) return err(altMal(al));
    // los sensores miran lo que se va a hacer en los próximos minutos: al rumbo que toque y a la altitud más baja que se va a pisar
    const abajo = num(x.regimen_ftmin) < 0 ? al ?? Math.max(0, e.alt + num(x.regimen_ftmin) * (mano ? Math.min(600, num(x.hasta_segundos) || 120) / 60 : 5)) : Math.min(e.alt, al ?? e.alt), act = CV().rutaActiva?.();
    const sigue = K.includes('NAV') && act != null, cam = sigue ? [{lat: e.lat, lon: e.lon}, ...R.pts.slice(Math.max(0, act) + 1)] : [{lat: e.lat, lon: e.lon}, lejos(e, mano ? 2 : 10, K.includes('180') ? e.trk + 180 : rb ?? e.trk)];
    const r = await comprueba(cam, i => sigue && K.includes('VNAV') ? R.legAlt(Math.max(0, act) + i) : Math.round(abajo / 10) * 10), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'};
    if (mano) {
      const b = Math.max(-45, Math.min(45, num(x.alabeo_grados) || 0)); vector = Date.now(); M.aMano({alabeo: b, vs: num(x.regimen_ftmin) || 0, grados: Math.abs(num(x.hasta_grados) || 0), alt: al, segundos: num(x.hasta_segundos)});
      apunta(`A mano: ${b ? `${Math.abs(b)}° de alabeo a la ${b > 0 ? 'derecha' : 'izquierda'}` : 'alas niveladas'}${x.regimen_ftmin ? `, ${Math.round(x.regimen_ftmin)} ft/min` : ''}. ${x.motivo || ''}`, 'o'); return {ok: true, avisos: r.avisos, nota: 'Cuando acabes la maniobra se te avisa.'};
    }
    const antes = M.modos; if (!antes?.lat) M.boton('LEVEL', 'ia');
    const L = K.map(k => { if (k === 'HDG' || k === 'TRK' || k === 'VS' || k === 'IAS') M.valores({dir: rb, alt: al}); const t = M.boton(k, 'ia'); if (k === 'VS' && num(x.regimen_ftmin) != null) M.valores({vs: num(x.regimen_ftmin)}); return t; }); M.valores({dir: rb, alt: al});
    const q = M.modos; vector = q.lat === 'NAV' ? 0 : Date.now(); apunta(`Auto-Pilot: ${K.join(', ')}. ${x.motivo || ''}`, 'o'); return {ok: true, botones: L, ha_quedado: {conectado: q.ap, lateral: q.lat, vertical: q.ver, nav_armado: q.navA, altitud_elegida_ft: q.altB, rumbo_elegido: q.dir, regimen_ftmin: q.vs}, avisos: r.avisos};
  }
  if (n === 'sal_de_zona') {
    if (e.suelo) return err('Estás en tierra.');
    const z = vetado(e.lat, e.lon, e.alt, await suelo(e) ?? 0); if (!z) return err('No estás dentro de ninguna zona prohibida ni de clase A.');
    const s = await salida(e); if (!vivo()) return {error: 'El alumno ha tomado el control.'}; if (!s) return err(`No encuentro una salida de ${z.n} a menos de 40 NM que respete el relieve. Díselo al alumno.`);
    CV().simIA.pon('altSel', s.alt); CV().simIA.pon('sel', s.g); vector = Date.now(); saliendo = z.n; asume.clear();
    apunta(`Salgo de ${z.n}: rumbo ${String(Math.round(s.g) || 360).padStart(3, '0')}°, ${s.alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft, ${n1(s.nm)} NM.`, 'o'); return {ok: true, zona: z.n, rumbo: s.g, altitud_ft: s.alt, millas_hasta_fuera: Math.round(s.nm * 10) / 10, nota: 'Cuando el avión esté fuera se te avisa para seguir.'};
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
    const fin = CV().byId[np.at(-1).id]; if (x.aterriza && !fin) return err('Para aterrizar, el último punto tiene que ser un campo.');
    const op = {sim: true, permite: Array.isArray(x.permitir) ? x.permitir : [], alt0: e.suelo ? null : e.alt, kt: Math.max(40, R.kt())}, mira = async (n, h) => { const c = await comprueba(n, i => h[i], {destino: true}); c.est = (await CV().rutaOptima?.estorbos(c, n, op))?.T || []; return c; };
    let r = await mira(np, al), plan = null, est1 = r.est;
    // por ahí no se puede: antes de devolvérsela, se busca el camino, con el motor de Ruta óptima. También si cruza algo que el piloto evita. Si ya lo sabe y lo asume, se hace la suya
    if ((r.peligros.some(p => p.k !== 'comb') || r.est.length) && !(String(x.asumo || '').trim().length > 4)) {
      est = 'Buscando el paso…'; pinta(); plan = await busca(np, al, e, {permite: op.permite}); if (!vivo()) return {error: 'El alumno ha tomado el control. No hagas nada más.'};
      const e1 = S(); if (plan.np && !e.suelo && e1 && nm(e1, plan.np[1]) > 2) plan.np[0] = {lat: e1.lat, lon: e1.lon};      // (mientras buscaba, el avión ha seguido volando)
      if (plan.np) { let r2 = null; for (let v = 0; v < 4; v++) { r2 = await mira(plan.np, plan.al); if (!r2.peligros.some(p => p.k === 'relieve')) break; plan.al = plan.al.map(q => q + 200); }       // (si por redondeo falta un poco, un poco más alto)
        if (r2.peligros.some(p => p.k !== 'comb')) plan = {error: `He encontrado un camino, pero no pasa la última comprobación: ${r2.peligros.map(p => p.t).join(' ')}`}; else { r = r2; np.splice(0, 99, ...plan.np); al.splice(0, 99, ...plan.al); } }
    }
    const no = pasa(r, x); if (no) return plan?.error ? {...no, he_buscado_otro_camino: plan.error, ...(plan.cierran ? {se_podria_permitir: plan.cierran} : {})} : no; delete r.peligros;
    if (r.est.length) r.avisos.unshift(...r.est, ...(plan?.error ? [`No hay camino que lo evite: ${plan.error}`] : [])); delete r.est;
    if (!vivo()) return {error: 'El alumno ha tomado el control. No hagas nada más.'};
    if (!localStorage.getItem(KR) && (R.pts?.length || 0) > 1) localStorage.setItem(KR, JSON.stringify(R.foto()));
    vector = 0; R.pon(np, al); firma = mia0 = firmaRuta(); CV().rutaCtl.nueva(true); CV().simIA.ap(); CV().simIA.aterriza(!!x.aterriza); leg = CV().rutaActiva?.(); dicho.clear();
    apunta(`${plan?.np ? `${nom(np.at(-1))}, rodeando montes y zonas (${np.length - 1} tramos)` : np.slice(1).map(nom).join(' → ')}, a ${(plan?.np ? Math.max(...al) : base).toLocaleString('es-ES', {useGrouping: 'always'})} ft · ${r.nm} NM, ${r.min} min. ${x.motivo || ''}`, 'o');
    return {ok: true, ...r, ...(plan?.np ? {camino_cambiado: `Por donde lo pedías no se podía pasar${est1.length ? ` o cruzaba lo que el piloto evita (${est1.join(' ')})` : ''}. La app ha buscado el paso: ${np.length - 1} tramos, ${Math.round(r.nm)} NM (en línea recta, ${Math.round(plan.recta)}), entre ${Math.min(...al)} y ${Math.max(...al)} ft. Ya está puesta. Cuéntaselo al alumno.`, ...(plan.nota ? {antes: plan.nota} : {})} : {}), final: x.aterriza ? 'Aterriza en el último punto.' : 'Al llegar mantiene rumbo y altitud, y se te vuelve a llamar.'};
  }
  if (n === 'ajusta') {
    const alt = x.altitud_ft == null ? null : altOk(+x.altitud_ft); let hecho = [];
    if (x.altitud_ft != null) {
      const m = altMal(alt); if (m) return err(m);
      const act = CV().rutaActiva?.(), pts = R.pts || [];
      if (act != null && !vector && pts.length > 1) {
        const i0 = Math.max(0, act), np = [{lat: e.lat, lon: e.lon}, ...pts.slice(i0 + 1)], r = await comprueba(np, () => alt), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'};
        for (let i = i0; i < pts.length - 1; i++) R.setLegAlt(i, alt); CV().simIA.ap();
      } else { const r = await comprueba([{lat: e.lat, lon: e.lon}, lejos(e, 10, e.trk)], () => alt), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'}; CV().simIA.pon('altSel', alt); }
      hecho.push(`${alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft`);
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
    const r = await comprueba([{lat: e.lat, lon: e.lon}, lejos(e, 10, g)], () => alt), no = pasa(r, x); if (no) return no; if (!vivo()) return {error: 'El alumno ha tomado el control.'};
    CV().simIA.pon('altSel', alt); CV().simIA.pon('sel', g); vector = Date.now(); apunta(`Rumbo ${String(Math.round(g) || 360).padStart(3, '0')}°, ${alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft. ${x.motivo || ''}`, 'o'); return {ok: true, avisos: r.avisos};
  }
}
// el camino por los puntos pedidos; si alguno de los que son solo coordenadas estorba, sin ellos
// papel: una ruta que se prepara, con «Mi avión» y su hora; si no, con el avión del simulador y lo que le queda en los depósitos
async function busca(np, al, e = S(), {papel = false, permite = []} = {}) {
  const O = CV().rutaOptima; if (!O?.camino) return {error: 'El buscador de rutas no está disponible.'}; const R = CV().guia.ruta, kt = Math.max(50, R.kt()), ult = np.length - 1;
  let sim = null; if (!papel) { const f = CV().aeronaves.actual, a = O.deFicha(f); sim = {kt, fpm: R.climbFpm?.() || 500, avion: {...a, bfpm: 500, techo: ALTMAX, util: Math.max(1, e.mot?.comb ?? f.combustible)}}; }
  const por = P => O.camino(P, {alt0: e.suelo ? null : e.alt, tope: Math.max(...al), sim, permite, ms: papel ? 6e4 : 3e4});
  let r = await por(np); const fijos = np.filter((p, i) => !i || i === ult || p.id != null); if (r.sinPaso && fijos.length < np.length) r = await por(fijos); return r;
}
function nubes() {
  const R = CV().guia.ruta, V = CV().guia.vientos, tw = R?.times?.() || [], n = (R?.pts?.length || 0) - 1; if (n < 1) return {error: 'No hay ruta. Ponla antes con «volar_a».'};
  const out = [];
  for (let i = Math.max(0, CV().rutaActiva?.() ?? 0); i < n; i++) for (const f of [0.25, 0.75]) {
    const ms = tw[i] ? tw[i][0] + (tw[i][1] - tw[i][0]) * f : null, c = ms && V?.clouds?.(i, f, ms), w = ms && V?.en?.(i, f, ms, R.legAlt(i));
    out.push({tramo: i + 1, parte: f < 0.5 ? 'primera mitad' : 'segunda mitad', altitud_ft: R.legAlt(i), nubes: c ? c.layers.filter(l => l.c >= 25 && l.lo < 14000).map(l => ({base_ft: Math.round(l.lo / 100) * 100, techo_ft: Math.round(l.hi / 100) * 100, cubierto: l.c})) : 'sin previsión todavía', viento: w ? `${w.dir}° ${w.kt} kt` : 'sin previsión todavía'});
  }
  return {tramos: out, nota: 'Alturas aproximadas, de la previsión por niveles de presión.'};
}

// ---------- pensar: una consulta, cuando pasa algo ----------
async function piensa(porque, suyo) {
  if (!on) return; if (pensando) { cola = porque; return; }
  const mia = vez, x0 = CV().simX?.x || 1; pensando = true; corta = false; asunto = porque; est = 'Pensando…'; const n0 = diario.length; ultima = Date.now(); pinta();
  if (x0 > 1) CV().simX.pon(1);          // con el tiempo acelerado, mientras piensa volarías kilómetros
  try {
    const sit = await A().situacion(), e = S() || {}, D = CV().sol?.dia?.(e.lat, e.lon, CV().ahora());
    Object.assign(sit, {modo: 'simulador, vuelas tú', auto_pilot: CV().mando?.modos, combustible_l: e.mot ? Math.round(e.mot.comb) : null, consumo_l_h: e.mot?.lh ? Math.round(e.mot.lh) : null, en_tierra: !!e.suelo, crucero_kt: CV().aeronaves?.actual?.crucero, avion_tipo: CV().aeronaves?.actual?.corto, ocaso: D?.ocaso ? new Date(D.ocaso).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'}) : null, ...(vector ? {fuera_de_ruta: 'vas a un rumbo; usa «sigue_ruta» para volver'} : {})});
    const antes = CV().asistente?.antes || '', txt = `${antes ? `HABLADO ANTES, FUERA DEL VUELO:\n${antes}\n\n` : ''}MISIÓN: ${mision}\n\n${dichos.length ? `DESPUÉS, EL ALUMNO TE HA IDO DICIENDO:\n${dichos.slice(-20).map(x => `- ${x}`).join('\n')}\n\n` : ''}TE LLAMO PORQUE: ${porque}\n\n${diario.length ? `LO ANTERIOR:\n${diario.slice(-30).map(d => `${d.h} ${d.k === 'y' ? 'Alumno: ' : ''}${d.t}`).join('\n')}` : 'Acabas de recibir la misión.'}`;
    fin = '';
    const r = await A().llama([{role: 'user', content: [{type: 'text', text: `<situacion>${JSON.stringify(sit)}</situacion>${hablado && CV().oido?.nota ? `\n${CV().oido.nota()}` : ''}`}, {type: 'text', text: txt}]}],
      {system: `${SISTEMA}\n\n${CV().asistente?.papeles() || ''}`, tools: [...A().TOOLS, ...(CV().asistente?.EN_VUELO || []), ...ORDENES], effort: 'low', maxVueltas: 14, cortado: () => corta || mia !== vez, alPedir: s => { pet = s; if (corta || mia !== vez) s.abort(); }, ejecuta: (n, x) => orden(n, x || {}, mia), onHerr: n => { if (mia === vez && on) { est = `Pensando… (${({volar_a: 'pone la ruta', ajusta: 'ajusta', rumbo: 'vira', piloto_automatico: 'pulsa el Auto-Pilot', a_mano: 'coge los mandos', maniobra: 'maniobra', nubes_y_viento_ruta: 'mira las nubes', meteo: 'mira la meteo', aerodromo: 'mira el campo', alternativos: 'busca campos', espacios_aereos: 'mira los espacios', relieve_ruta: 'mira el relieve', trafico: 'mira el tráfico', notam: 'lee los NOTAM'})[n] || 'decide'})`; pinta(); } }});
    if (mia !== vez || !on || corta) return;
    fallos = 0; est = ''; if (mia0 && !pide && mia0 === firmaRuta()) { pide = mia0; CV().guia.ruta.pregunta('Maverick'); }      // recién hecha: ¿la guardas?
    const t = (fin || r.texto || '').replace(/[*_#`]/g, '').trim();
    if (t && !/^SIN CAMBIOS/i.test(t)) { apunta(t, 'v'); CV().toast(t.slice(0, 220), 7000, {ia: 'Maverick'}); if (localStorage.getItem('pistalibre-ia-voz') !== '0') CV().voz?.di(t.slice(0, 900), {tipo: 'maverick', sinSub: true}); if (suyo && hablado && !fin) otraVez(); }
    else if (suyo && !diario.slice(n0).some(d => d.k === 'o')) { apunta('Entendido. Sigo igual.', 'v'); CV().toast('Maverick: Entendido. Sigo igual.', 4000); }
    if (fin) return para('Misión cumplida.', true);
  } catch (e2) {
    if (mia !== vez || !on || corta) return;
    fallos++; est = ''; const m = A().errorTxt(e2);
    if (fallos >= 3 || e2?.status === 401 || e2?.status === 402 || e2?.status === 403 || e2?.status === 404) return para(`${m} Sigue el vuelo automático con la ruta que llevas.`, false, true);
    apunta(`${m} El Auto-Pilot sigue con lo último que le he pedido; lo vuelvo a intentar en un minuto.`, 'e'); cola = porque; ultima = Date.now();
  } finally {
    if (mia === vez) { pensando = false; pet = null; if (x0 > 1 && CV().simX?.x === 1) CV().simX.pon(x0); pinta(); atiende(); }
  }
}
// lo que el alumno dice en vuelo no espera: corta la consulta en marcha (la orden que se esté cumpliendo sí acaba) y se le contesta ya
function atiende() {
  if (!on || !dice.length) return;
  if (pensando) { if (!corta) { corta = true; try { pet?.abort(); } catch { /* ya había acabado */ } } return; }
  const t = dice.map(x => `«${x}»`).join(' y '), antes = [corta ? asunto : '', cola].filter(Boolean).join(' '); dice = []; cola = null; corta = false;
  piensa(`El alumno te dice: ${t}.${antes ? ` Has dejado a medias esto, tenlo en cuenta: ${antes}` : ''}`, true);
}
function empieza(t, voz) {
  t = String(t || '').trim(); if (!t) return CV().toast('Escribe primero qué quieres que haga.');
  if (!S()) return CV().toast('Maverick vuela en el simulador: ábrelo primero.');
  if (!window.Conexion.vale(() => empieza(t, voz))) return;      // (lo pedido no se pierde: al conectarla, empieza)
  localStorage.setItem(KM, t);
  if (on) { dichos.push(t); hablado = !!voz; CV().voz?.calla('maverick'); dice.push(t); apunta(t, 'y'); return atiende(); }
  if (document.querySelector('.simwin [data-w="mando"][aria-pressed=true]')) document.querySelector('.simwin [data-w="mando"]').click();
  if (CV().simTomas?.()) CV().simIA.finTyd();
  if (CV().simPausado?.()) CV().simPausa(false);
  avisado.clear(); asume.clear();
  if (firmaRuta() !== mia0) localStorage.removeItem(KR);          // (si la ruta puesta es la suya, la tuya sigue guardada)
  on = true; pide = ''; vez++; mision = t; dichos = []; hablado = !!voz; saliendo = ''; zona.n = zona.aviso = ''; zona.dicha.clear(); diario = []; dice = []; corta = false; fallos = 0; cola = null; vector = 0; dicho.clear(); firma = firmaRuta(); leg = CV().rutaActiva?.(); volo = !S().suelo; pensando = false;
  apunta(t, 'y'); CV().toast('Maverick: pensando el vuelo. Si tocas los mandos, el avión vuelve a ser tuyo.', 5000);
  piensa('Empieza la misión.', true);
}
// deja de mandar la IA; el avión sigue con lo que llevaba (piloto automático) o con tus mandos
function para(t, bien, auto) {
  if (!on) return; if (mia0 && pide !== mia0 && mia0 === firmaRuta()) { pide = mia0; setTimeout(() => CV().guia.ruta.pregunta('Maverick'), 1500); }      // la cambió en vuelo: la última, por si la quieres
  on = false; vez++; asume.clear(); avisado.clear(); if (S()) CV().simIA.suelta(auto); pensando = false; cola = null; dice = []; corta = false; est = ''; vector = 0; try { pet?.abort(); } catch { /* ya había acabado */ } pet = null;
  apunta(t, bien ? 'v' : 'e'); CV().toast(t, 6000, {ia: 'Maverick'}); CV().voz?.calla('maverick'); if (!bien && !auto) CV().voz?.di('Tuyo el avión.', {tipo: 'maverick', sinSub: true}); pinta();
}
const tocado = k => { if (on) para({ap: 'Has tocado el Auto-Pilot: el avión es tuyo.', man: 'Has cogido los mandos: el avión es tuyo.'}[k] || 'Has cambiado los valores: el avión es tuyo. Sigue con lo que has puesto.'); };

// ---------- qué ha cambiado: cada 2 s, sin gastar; solo si hay un motivo se consulta ----------
let saliendo = ''; const zona = {n: '', aviso: '', mira: false, dicha: new Map()};
// las zonas en las que no se puede estar: si ha entrado, si ya ha salido, o si a este paso entra en menos de 3 minutos. Vale para cualquier manera de
// llegar ahí: tu ruta, un rumbo, los puntos de notificación o el viento
async function miraZonas() {
  const e = S(); if (!on || !e || e.suelo || zona.mira || CV().simPausado?.()) return; zona.mira = true; const mia = vez;
  try {
    await CV().espacios?.ensure?.(); const t = await suelo(e) ?? 0; if (!on || mia !== vez) return;
    const z = vetado(e.lat, e.lon, e.alt, t);
    if (z && z.n !== zona.n) { zona.n = z.n; zona.aviso = `ESTÁS DENTRO de ${z.n} (${z.lo} a ${z.hi}), ${esP(z) ? 'zona prohibida' : 'clase A'}: ${asume.has('zona') ? 'lo habías asumido; sal en cuanto puedas' : 'sal ya con «sal_de_zona»'}.`; if (!CV().vigia?.esp) CV().toast(`Estás dentro de ${z.n}`, 6000, {grave: 'zona'});       /* (si no, ya lo dice el vigía) */ }
    else if (!z && zona.n) { zona.aviso = saliendo ? `Ya estás fuera de ${zona.n}. Sigue con la misión sin volver a entrar.` : `Ya estás fuera de ${zona.n}.`; zona.n = saliendo = ''; }
    else if (!z) {
      const lim = Math.min(8, (e.gs || 90) / 20), act = CV().rutaActiva?.(), P = CV().guia.ruta?.pts || [], to = act != null && !vector ? P[Math.max(0, act) + 1] : null, dt = to ? nm(e, to) : 99, brg = to ? CV().simEstado().crs ?? e.trk : e.trk;
      for (let d = 0.5; d <= Math.min(lim, dt); d += 0.5) { const p = lejos(e, d, brg), tope = 500 * d / Math.max(60, e.gs) * 60, h = e.alt + Math.max(-tope, Math.min(tope, (e.altSel ?? e.alt) - e.alt)), q = vetado(p.lat, p.lon, h, t);
        if (q) { if (!asume.has('zona') && Date.now() - (zona.dicha.get(q.n) || 0) > 240e3) { zona.dicha.set(q.n, Date.now()); zona.aviso = `A ${n1(d)} NM, tal como vas, entras en ${q.n} (${q.lo} a ${q.hi}), ${esP(q) ? 'zona prohibida' : 'clase A'}. Cambia de rumbo, de altitud o de ruta ahora.`; } break; } }
    }
  } catch (x) { console.warn('Zonas:', x.message); } finally { zona.mira = false; }
}
setInterval(miraZonas, 3000);
// un sensor del avión (gps.js) le dice algo: va delante de todo lo demás. Con el tiempo acelerado, primero se frena
function aviso(t, ya) { if (!on) return; if (ya && (CV().simX?.x || 1) > 1) CV().simX.pon(1); if (!zona.aviso.includes(t)) zona.aviso = [zona.aviso, t].filter(Boolean).join(' '); apunta(t, 'e'); }
setInterval(() => {
  if (!on) return; const e = S(); if (!e) return para('El simulador se ha cerrado.');
  if (CV().simPausado?.() || pensando) return;
  const act = CV().rutaActiva?.(), R = CV().guia.ruta, pts = R?.pts || [], espera = Date.now() - ultima; let m = null;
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
      const tw = R.times?.()?.[i], c = tw && CV().guia.vientos?.clouds?.(i, 0.6, tw[0] + (tw[1] - tw[0]) * 0.6), h = R.legAlt?.(i);
      if (c?.layers?.some(l => l.c >= 60 && l.lo < h + 300 && l.hi > h - 300)) una('nube' + i, `La previsión da nubes a tu altitud (${h} ft) en el tramo ${i + 1}.`);
    }
    if (!m && !f && espera > 300e3) m = `Revisión periódica (5 minutos sin mirar).${si(KC) && callado() < 2 ? ' Si todo va bien, en vez de «SIN CAMBIOS» dale conversación: una o dos frases, sobre lo que hablabais o sobre algo de este vuelo.' : ''}`;
  }
  leg = act;
  if (m) cola = cola && !cola.includes(m) ? `${cola} ${m}` : m;
  if (zona.aviso) { const c = [zona.aviso, cola].filter(Boolean).join(' '); zona.aviso = ''; cola = null; return void piensa(c); }       // (lo de las zonas no espera turno)
  if (cola && espera > (fallos ? 60e3 : 20e3)) { const c = cola; cola = null; piensa(c); }
}, 2000);

// ---------- las instrucciones, hablando: el reconocedor del teléfono en la app de Android o el del navegador (radio.js) ----------
const KC = 'pistalibre-maverick-charla', KS = 'pistalibre-maverick-seguida', si = k => localStorage.getItem(k) !== '0';       // las dos, encendidas de fábrica
// cuántas veces seguidas ha hablado Maverick sin que el alumno diga nada: a la segunda, deja de dar conversación
const callado = () => { let n = 0; for (let i = diario.length - 1; i >= 0 && diario[i].k !== 'y'; i--) if (diario[i].k === 'v') n++; return n; };
// conversación seguida: si le has hablado de viva voz, al acabar su frase vuelve a abrir el micrófono; si te callas, se cierra y ya está.
// Cerca del campo no, porque mientras escucha no se oyen los avisos
function otraVez() {
  if (!si(KS) || !CV().oido?.voz?.()) return; const mia = vez, n = dichos.length, t0 = Date.now();
  const mira = () => {
    if (!on || mia !== vez || n !== dichos.length || oye || Date.now() - t0 > 90e3) return;
    if (pensando || CV().voz?.ocupada) return setTimeout(mira, 250);
    const e = S(); if (!e || CV().simPausado?.() || (e.suelo ? e.gs > 5 : CV().faseCampo?.(e, e.alt))) return;
    habla(true);
  };
  setTimeout(mira, 700);
}
let oye = false;
async function habla(sola) {
  sola = sola === true; if (oye || !window.Conexion.vale()) return;
  if (!S()) return CV().toast('Maverick vuela en el simulador: ábrelo primero.');
  if (!CV().oido?.hay?.()) return CV().toast('Este navegador no entiende la voz. Usa Chrome o Edge en el ordenador, o la app para Android. También puedes escribirlo.', 7000);
  oye = true; CV().voz?.escucha(true); pinta(); const mision0 = on || vista() && abierta; let t = '', m = '';
  try { t = String(await CV().oido('es-ES', mision0 && !on ? 'la misión' : 'Maverick', sola) || '').trim(); } catch (e) { m = String(e?.message || e || 'El micrófono no ha funcionado.'); if (sola && e?.code === 'no-voz') m = ''; }
  oye = false; CV().voz?.escucha(false); pinta();
  m = {'not-allowed': 'El navegador no tiene permiso para usar el micrófono: dáselo en el candado de la barra de direcciones.', 'service-not-allowed': 'Este navegador no deja usar el dictado. Usa Chrome o Edge.', 'no-speech': '', 'audio-capture': 'No encuentro ningún micrófono.', network: 'El dictado del navegador necesita conexión.'}[m] ?? m;
  if (!t) { if (sola) { hablado = false; if (!m || /no se oy/i.test(m)) return; } if (!/cancel/i.test(m)) CV().toast(m || 'No te he oído. Prueba otra vez.', 5000); return; }
  CV().toast(`Has dicho: «${t}»`, 5000);
  if (!mision0 && !on) return CV().asistente.dile(t, true);      // (sin llevar el avión: él ve si le pides volar, algo de la app o solo una respuesta)
  empieza(t, true); if (on) recoge();
}
// ---------- la ventana «Piloto»: quién pilota, el panel del Auto-Pilot y Maverick ----------
// Es una ventana como las demás (se mueve, cambia de tamaño desde las esquinas, se minimiza y se cierra): nada fijo ocupando el
// simulador. Minimizada, su título dice quién vuela y, con Maverick, lo último que ha dicho.
let dlg = null, abierta = false;
const vista = () => !!dlg && !dlg.hidden && !dlg.classList.contains('oculto');
function cierra() { if (dlg) dlg.hidden = true; abierta = false; }
// en el teléfono, tras elegir, se recoge para que se vea el avión (el título sigue diciendo quién vuela)
function recoge() { if (vista() && (innerWidth < 700 || innerHeight < 500) && !dlg.classList.contains('min')) dlg.querySelector('.tmin').click(); }
// quién manda: 'man' (tú, con los mandos), 'tu' (tú, con el Auto-Pilot), 'ia' (Maverick) o 'auto' (el vuelo automático)
const modo = () => on ? 'ia' : document.querySelector('.simwin [data-w="mando"]')?.getAttribute('aria-pressed') === 'true' ? 'man' : CV().mando?.jefe === 'auto' ? 'auto' : 'tu';
const IDEAS = ['Vuela mi ruta y aterriza', 'Aterriza en el campo más cercano que valga', 'Una vuelta de 20 minutos y vuelve', 'Llévame a un campo que no conozca'];
function abre() {
  if (!dlg) {
    dlg = document.createElement('div'); dlg.className = 'tpanel piloto pilotwin'; dlg.hidden = true;
    dlg.innerHTML = `<div class="thead"><b class="ttl">✈ Piloto</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Cerrar la ventana (quien vuela sigue volando)" aria-label="Cerrar">✕</button></div><div class="tbody nodrag">
      <p class="pqui">¿Quién pilota?</p>
      <div class="pmod" role="group" aria-label="Quién pilota">
        <button type="button" data-p="man" title="Pilotas tú con la palanca, los gases y los flaps"><b>Tú, a mano</b><small>Con los mandos</small></button><button type="button" data-p="tu" title="Tú decides y el Auto-Pilot lo mantiene, sin discutir"><b>Tú, con Auto‑Pilot</b><small>Con el panel de modos</small></button><button type="button" data-p="ia" title="Vuela la IA con las mismas órdenes que tú y habla contigo"><b>Maverick${window.Conexion.PUNTO}</b><small>Vuela él y habla contigo</small></button><button type="button" data-p="auto" title="El programa vuela la ruta entera, del despegue al aterrizaje, sin IA"><b>Vuelo automático</b><small></small></button></div>
      <section class="pap" hidden>
        <div class="pman2"><button type="button" class="pvu" data-man="despegar" title="Rueda, despega y sube a la altitud puesta">Despegar</button><button type="button" class="pvu" data-man="aterrizar" title="Circuito y toma"></button><button type="button" class="pvu" data-man="anular" title="Deja de ir a aterrizar y sigue volando">No aterrizar</button><button type="button" class="pvu" data-man="aire" title="Deja la aproximación y da otra vuelta al circuito">Motor y al aire</button></div>
        <p class="pnota">Los modos (HDG, NAV, ALT, VS…) están en el panel del Auto-Pilot, que flota aparte. <button type="button" class="pvu pverap" title="Sacar el panel del Auto-Pilot">Ver el panel</button> El Auto-Pilot no decide nada: ni cambia lo que le pides, ni esquiva montes, ni aterriza si no se lo dices. Los avisos son para ti.</p></section>
      <section class="pia" hidden><p class="pest" aria-live="polite"></p><label for="pmis">Misión</label><textarea id="pmis" rows="3" maxlength="600" placeholder="Por ejemplo: llévame a Sigüenza evitando las nubes y aterriza"></textarea>
        <div class="pbt"><button type="button" class="pmic" title="Dilo de viva voz"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span></span></button><button type="button" class="pemp"></button><button type="button" class="ppar" hidden>Quitar Maverick</button></div>
        <div class="pid">${IDEAS.map(i => `<button type="button" data-i="${esc(i)}">${esc(i)}</button>`).join('')}</div>
        <p class="pnota pman">Cuando esté al mando, le hablas o le escribes aquí. Si minimizas la ventana, su título te dice lo último que ha dicho.</p>
        <button type="button" class="pvu pgu" hidden title="En «Mis rutas»">Guardar la ruta de Maverick</button>
        <button type="button" class="pvu pvt" hidden>Volver a la ruta que tenías</button>
        <label class="pop" title="Si le hablas de viva voz, al acabar su frase vuelve a abrir el micrófono"><input type="checkbox" data-op="s"><span><b>Conversación seguida</b><small>Cuando le hablas, al acabar él te vuelve a escuchar. Si te callas, se cierra.</small></span></label>
        <label class="pop" title="En crucero, cada 5 minutos como mucho"><input type="checkbox" data-op="c"><span><b>Que él también saque tema</b><small>En crucero, de vez en cuando. Si no contestas, se calla.</small></span></label>
        <ol class="plog" reversed></ol>
        <p class="pnota">Solo en el simulador. Usa la conexión de Menú → «Conectar la IA»: tu invitación o tu cuenta. Los sensores le avisan del relieve, el combustible y las zonas prohibidas. Si aun así decide seguir, tiene que decir por qué, y queda apuntado aquí.</p></section>
      <label class="pred" title="Si vais a chocar con el terreno y nadie reacciona, sube sola y lo dice"><span><b>Red de seguridad</b><small>Si vais a chocar con el terreno y nadie reacciona, el avión sube solo y lo dice.</small></span><select><option value="ia">Con Maverick</option><option value="si">Con los dos</option><option value="no">Apagada</option></select></label></div>`;
    document.body.append(dlg); CV().movible?.(dlg, '.thead');
    if (window.L) { L.DomEvent.disableClickPropagation(dlg); L.DomEvent.disableScrollPropagation(dlg); }
    { const mn = dlg.querySelector('.tmin'); mn.onclick = () => { const m = dlg.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar'; mn.textContent = m ? '▴' : '▾'; mn.title = t; mn.setAttribute('aria-label', t); mn.setAttribute('aria-expanded', String(!m)); }; }
    dlg.querySelector('.tcerrar').onclick = cierra;
    dlg.querySelector('textarea').addEventListener('keydown', e => e.stopPropagation());   // (los atajos del simulador no son para lo que se escribe)
    dlg.querySelector('.pred select').onchange = e => { CV().mando.red = e.target.value; };
    dlg.addEventListener('click', e => {
      const p = e.target.closest('[data-p]')?.dataset.p, i = e.target.closest('[data-i]')?.dataset.i, W = k => document.querySelector(`.simwin [data-w="${k}"]`);
      if (i) { dlg.querySelector('textarea').value = i; return; }
      if (e.target.closest('.pverap')) { CV().panelAP.muestra(); return recoge(); }
      if (e.target.closest('.pmic')) return habla();
      if (e.target.closest('.pemp')) { const ta = dlg.querySelector('textarea'), t = ta.value; if (t.trim()) { ta.value = ''; } empieza(t); if (on) recoge(); return pinta(); }
      if (e.target.closest('.ppar')) { para('Lo has quitado: mandas tú. El Auto-Pilot mantiene lo que llevaba.'); abierta = false; return pinta(); }
      const K = e.target.closest('[data-man]')?.dataset, M = CV().mando;
      if (K?.man) { if (!S()) return; if (K.man === 'despegar') CV().simDespega(); if (K.man === 'aterrizar') { const c = M.aterriza(); if (c) CV().toast(`A aterrizar en ${nom(c)}.`, 4000); } if (K.man === 'anular') M.aterriza(false); if (K.man === 'aire') M.alAire(); if (K.man !== 'anular') recoge(); return pinta(); }
      if (e.target.closest('.pgu')) return CV().guia.ruta.pregunta('Maverick');
      if (e.target.closest('.pvt')) { const f = JSON.parse(localStorage.getItem(KR) || 'null'); if (on) para('Vuelves a tu ruta.'); localStorage.removeItem(KR); if (f) CV().ruta.cargaAct(f).then(v => v && CV().rutaCtl.nueva(true)); return pinta(); }
      if (p === 'ia') { if (!window.Conexion.vale(() => { if (vista()) dlg.querySelector('[data-p=ia]').click(); })) return; abierta = true; const ta = dlg.querySelector('textarea'); if (!on && !ta.value) ta.value = localStorage.getItem(KM) || ''; return pinta(); }
      if (p === 'man') { abierta = false; if (CV().mandos?.on) CV().mandos.muestra(); if (modo() !== 'man') { tocado('man'); W('mando')?.click(); } setTimeout(() => { pinta(); recoge(); }, 60); return; }
      if (p === 'tu') { abierta = false; if (modo() !== 'tu') { if (on) para('Lo has quitado: mandas tú. El Auto-Pilot mantiene lo que llevaba.'); CV().mando.pon('tu'); } CV().panelAP.muestra(); return setTimeout(() => { pinta(); CV().panelAP.muestra(); recoge(); }, 60); }
      if (p === 'auto') {
        if (CV().rutaActiva?.() == null) return CV().toast('El vuelo automático necesita una ruta activa: actívala en «Ruta».', 5000);
        abierta = false; if (on) para('Lo has quitado. Sigue el vuelo automático.', false, true); if (modo() !== 'auto') CV().mando.pon('auto'); setTimeout(() => { pinta(); recoge(); }, 60);
      }
    });
    dlg.addEventListener('change', e => { const k = {s: KS, c: KC}[e.target.dataset?.op]; if (k) localStorage.setItem(k, e.target.checked ? '1' : '0'); });
    for (const [o, k] of [['s', KS], ['c', KC]]) dlg.querySelector(`[data-op=${o}]`).checked = si(k);
  }
  if (vista() && !dlg.classList.contains('min')) return cierra();   // (el botón «Piloto» la abre y la cierra)
  abierta = on; dlg.hidden = false; dlg.classList.remove('oculto'); if (dlg.classList.contains('min')) dlg.querySelector('.tmin').click(); pinta();
}
// ---------- la barra de conversación: mientras vuela la IA, siempre a la vista en el simulador (también con una sola ventana a pantalla completa) ----------
const MIC = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
let barra = null;
function pintaBarra() {   // (la barra fija de Maverick ya no existe: la conversación va en la ventana «Piloto»)
  document.documentElement.style.removeProperty('--iabar'); if (barra) barra.hidden = true;
}
addEventListener('resize', () => { if (on) setTimeout(pintaBarra, 60); });
for (const ev of ['v2solo', 'pantallacompleta']) document.addEventListener(ev, () => { if (on) setTimeout(pintaBarra, 60); });
function pinta() {
  pintaBarra();
  document.dispatchEvent(new CustomEvent('aipilot'));
  if (!dlg) return; const q = s => dlg.querySelector(s), m = modo();
  { const QN = {man: 'A mano', tu: 'Auto-Pilot', ia: 'Maverick', auto: 'Vuelo automático'}, u = diario.at(-1), t = `✈ Piloto · ${QN[m] || ''}${on ? `: ${oye ? 'te escucho…' : est || u?.t || 'al mando'}` : ''}`, T = q('.ttl'); if (T.textContent !== t) { T.textContent = t; T.title = t; } }
  if (!vista()) return;
  for (const b of dlg.querySelectorAll('[data-p]')) b.setAttribute('aria-pressed', String(b.dataset.p === (abierta && !on ? 'ia' : m)));
  q('[data-p=auto] small').textContent = CV().rutaActiva?.() != null ? 'Toda la ruta, sin IA' : 'Necesita una ruta activa';
  { const M = CV().mando, e = S(), tu = m === 'tu' && !abierta && !!e, act = CV().rutaActiva?.() != null; q('.pap').hidden = !tu; q('.pred select').value = M.red;
    if (tu) { 
      const h = (k, v) => { q(`[data-man=${k}]`).hidden = !v; }, par = e.suelo && e.gs < 1; h('despegar', par); h('aterrizar', !e.suelo && !M.ater && !M.circuito); h('anular', !e.suelo && M.ater); h('aire', !e.suelo && M.circuito);
      q('[data-man=aterrizar]').textContent = act && M.destino ? `Aterrizar en ${nom(M.destino)}` : 'Aterrizar en el campo más cercano'; } }
  q('.pia').hidden = !(abierta || on); q('.pest').textContent = on ? est || 'Al mando. Te aviso si cambio algo.' : ''; q('.pest').hidden = !on; q('.pest').classList.toggle('pp', !!est);
  q('label[for=pmis]').textContent = on ? 'Dile algo más' : 'Misión'; q('textarea').placeholder = on ? 'Por ejemplo: sube a 6500 pies, o mejor aterriza en Casarrubios' : 'Por ejemplo: llévame a Sigüenza evitando las nubes y aterriza';
  q('.pid').hidden = on; q('.pemp').textContent = on ? 'Enviar' : 'Empezar'; q('.pemp').disabled = false; { const b = q('.pmic'); b.classList.toggle('oye', oye); b.setAttribute('aria-pressed', String(oye)); b.lastElementChild.textContent = oye ? 'Te escucho…' : 'Hablar'; } q('.ppar').hidden = !on; q('.pvt').hidden = !localStorage.getItem(KR) || pensando; q('.pgu').hidden = !mia0 || mia0 !== firmaRuta() || !!CV().guia.ruta.guardada();
  const h = [...diario].reverse().map(d => `<li class="k${d.k}"><time>${d.h}</time><span>${esc(d.t)}</span></li>`).join(''), l = q('.plog'); if (l._h !== h) l.innerHTML = l._h = h; l.hidden = !h;
}
setInterval(() => { if (!dlg) return; if (!S() || document.body.dataset.modo !== 'sim' || CV().simwin?.real) { if (!dlg.hidden) cierra(); return; } if (vista() || dlg.classList.contains('min')) pinta(); }, 1000);   // (fuera del simulador, la ventana se va; dentro, el título sigue a quien vuela)   // (quién vuela puede cambiar sin pasar por aquí: el título lo sigue)
CV().aipilot = {comprueba, busca, aviso, sabe: k => asume.has(k), abre, habla, get oye() { return oye; }, empieza, para, tocado, get on() { return on; }, get pensando() { return pensando; }, get modo() { return modo(); }, get diario() { return diario; }, orden: (n, x) => orden(n, x, vez)};
}
