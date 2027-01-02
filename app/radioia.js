{
// Radio con IA (Claude, con la clave y el modelo del ángel; sin clave, no aparece nada que la necesite):
//  · 🎧 Controlador virtual (pestaña Ejercicios, para el simulador): hace de torre, aproximación o información de la
//    estación que elijas, con la posición real del avión simulado; tú hablas (🎤) o escribes y te contesta en voz.
//    Corrige lo que falte por colacionar y, al pedir «Evaluar», te da una nota de la sesión.
//  · 🤖 ¿Qué digo? (pestaña Llamadas): la llamada exacta para ahora, con tu posición, altitud y la estación.
//  · 🤖 ¿Qué me ha dicho?: cuentas lo que te dijo el controlador y te explica qué significa y cómo colacionarlo,
//    o que pidas que te lo repitan si no está claro.
// Orientativo y de escuela: manda el controlador real y tu formación.
const CV = () => window.CV;
const esc = s => CV().esc(String(s ?? ''));
const R = () => CV().radio, A = () => CV().angel;
const ls = k => localStorage.getItem(k) || '';
const en = () => ls('pistalibre-radio-idioma') === 'en';
const listo = () => window.Conexion.estado === 'lista';

const ATC = `Eres un controlador de tránsito aéreo virtual (o el operador AFIS o de información de vuelo, según la estación) para que un alumno piloto VFR de aviación ligera o ULM practique la radio en el simulador de la app Pista Libre (España, Portugal y Francia).
Reglas:
- Haces de la estación de <estacion> (nombre, frecuencia y tipo de servicio), y también de los demás pilotos que estén en esa frecuencia.
- Con controlador o AFIS (servicio twr, app, gnd, del o afis): contesta él en <atc>. Tiene en cuenta los aviones de <trafico> (informa de ellos, da orden de aterrizaje).
- Sin controlador (servicio «auto», autoinformación): allí nadie autoriza nada. Deja <atc></atc> vacío y contesta como uno o dos de los otros pilotos de <trafico> que estén en ese campo o cerca, solo si de verdad contestarían (dicen su posición, su intención, que te tienen a la vista, que te dejan pasar, qué pista está en uso), cada uno en su <otro>. Usa solo las matrículas y posiciones de <trafico>; si no hay nadie, no contesta nadie, y dilo en <nota>. Si el alumno pide autorización en un campo sin control, corrígeselo en <nota>.
- Fraseología OACI y SERA, la de ENAIRE en español de España; si <idioma> es «en» o el alumno habla en inglés, fraseología OACI en inglés. Transmisiones cortas y realistas, como por radio: empieza por el indicativo del alumno (abreviado cuando ya se ha establecido el contacto).
- Usa los datos reales de <situacion>: posición, altitud, rumbo, ruta, espacios aéreos y METAR cercano (de ahí el QNH y la pista en servicio según el viento). Puedes decidir lo que decidiría un controlador (código de transpondedor, orden de tráfico, que espere o se mantenga fuera, puntos de entrada VFR del contexto). Nunca inventes frecuencias: solo las de <estaciones>.
- <plan_de_vuelo> es lo que tienes en la mesa. Si consta, ya sabes adónde va y no se lo preguntas; si no consta y el alumno quiere entrar en espacio controlado, pídele los datos (en vuelo se presenta por radio). Si te comunica la salida o la llegada, confírmale que activas o cierras su plan.
- Si el alumno no colaciona algo obligatorio (autorizaciones, pista, QNH, altitudes, código, rumbo, frecuencia) pídeselo como lo haría el controlador («colacione el QNH»). Si dice algo mal, corrígelo en la frecuencia.
- Formato de la respuesta, siempre y solo:
<atc>la transmisión del controlador tal cual se diría por radio, sin markdown</atc>
<otro matricula="EC-ABC">solo si contesta otro piloto: su transmisión, corta y como se diría por radio; puede haber dos</otro>
<nota>opcional: una línea de instructor, fuera de la frecuencia y en español, solo si hay algo que corregir o aprender</nota>
- Si el alumno escribe «EVALUAR», deja <atc></atc> vacío y en <nota> evalúa la sesión: qué hizo bien, qué debe mejorar y una nota de 0 a 10.
Es un ejercicio de escuela, no control real.`;

const QUE = `Eres un instructor de radio para pilotos VFR de aviación ligera y ULM en España, Portugal y Francia. El piloto está volando (o en el simulador) y te pide la llamada exacta que debe hacer AHORA por radio.
Responde siempre y solo con:
<llamada>la frase que debe decir por radio: corta, con la fraseología correcta (OACI/SERA, la de ENAIRE en España), su indicativo, la posición referida a un punto VFR, campo o población del contexto, la altitud y la intención</llamada>
<antes>opcional, una línea: qué hacer antes de llamar (poner la frecuencia, escuchar el ATIS, esperar a que la frecuencia esté libre…)</antes>
Usa solo frecuencias y nombres de estación de <estaciones>. Lo que no sepas, déjalo como hueco entre corchetes [así]. La llamada, en el idioma de <idioma> (es o en); <antes>, en español.`;

const OIDO = `Eres un instructor de radio para pilotos VFR de aviación ligera y ULM en España, Portugal y Francia. El piloto te cuenta (dictado o escrito, quizá incompleto o mal transcrito) lo que acaba de decirle el controlador o el operador por radio.
Responde siempre y solo con:
<significa>qué le han dicho y qué tiene que hacer, en claro, en español, en una o dos líneas</significa>
<colacion>la colación que debe decir, con la fraseología correcta y en el idioma en que le hablaron (termina con su indicativo)</colacion>
<ojo>opcional: si algo es ambiguo, parece mal transcrito o falta un dato (un número, una pista), dile que pida que se lo repitan y cómo («Repita…», «Say again…»); o un aviso importante (por ejemplo, que no entre hasta oír «autorizado»)</ojo>
No inventes valores que no estén en lo oído. Usa <situacion> y <estaciones> solo como contexto.`;

const tag = (t, n) => (String(t).match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) || [])[1]?.trim() || '';

// lo que acompaña a cada petición: la situación del ángel y la radio (estaciones, bloc, tu indicativo)
async function contexto(extra = {}) {
  const sit = await A().situacion();
  const c = R().contexto();
  const ests = c.ests.slice(0, 14).map(e => ({estacion: R().nombreEst(e, en()), mhz: e.mhz, servicio: e.rol, de: e.it?.n || (e.campo ? (e.campo.icao || e.campo.n) : undefined), donde: e.por}));
  const bloc = JSON.parse(ls('pistalibre-radio-bloc') || '{}');
  const yo = {indicativo: ls('pistalibre-radio-yo') || null, avion: ls('pistalibre-radio-tipo') || 'ultraligero', a_bordo: +ls('pistalibre-radio-pob') || 1};
  return `<situacion>${JSON.stringify(sit)}</situacion>\n<plan_de_vuelo>${JSON.stringify(CV().planVuelo?.paraIA() ?? 'no consta')}</plan_de_vuelo>\n<estaciones>${JSON.stringify(ests)}</estaciones>\n<piloto>${JSON.stringify(yo)}</piloto>\n<bloc>${JSON.stringify(bloc)}</bloc>\n<idioma>${en() ? 'en' : 'es'}</idioma>` +
    Object.entries(extra).map(([k, v]) => `\n<${k}>${typeof v === 'string' ? v : JSON.stringify(v)}</${k}>`).join('');
}
const repinta = () => { if (R().abierto) R().pinta(); R().pintaCabina?.(); for (const b of document.querySelectorAll('.simwin [data-w="radio"]')) b.setAttribute('aria-pressed', String(atc.oyendo || atc.cargando)); };

// ---------- ¿Qué digo? / ¿Qué me ha dicho? ----------
let ayuda = {cargando: null, que: null, oido: null, err: null, intento: '', oyendo: false};
async function queDigo() {
  if (ayuda.cargando) return;
  ayuda = {...ayuda, cargando: 'que', err: null}; repinta();
  try {
    const ctx = await contexto({intencion: ayuda.intento || 'dedúcela de la situación (ruta, siguiente espacio, destino)'});
    const r = await A().llama([{role: 'user', content: `${ctx}\n¿Qué digo ahora por radio?`}], {system: QUE, effort: 'low'});
    ayuda.que = {llamada: tag(r.texto, 'llamada') || r.texto, antes: tag(r.texto, 'antes')};
  } catch (e) { ayuda.err = A().errorTxt(e); }
  ayuda.cargando = null; repinta();
}
async function meHaDicho(oido) {
  if (ayuda.cargando || !oido.trim()) return;
  ayuda = {...ayuda, cargando: 'oido', err: null, oidoTxt: oido}; repinta();
  try {
    const ctx = await contexto();
    const r = await A().llama([{role: 'user', content: `${ctx}\n<oido>${oido}</oido>\n¿Qué me ha dicho?`}], {system: OIDO, effort: 'low'});
    ayuda.oido = {significa: tag(r.texto, 'significa') || r.texto, colacion: tag(r.texto, 'colacion'), ojo: tag(r.texto, 'ojo')};
  } catch (e) { ayuda.err = A().errorTxt(e); }
  ayuda.cargando = null; repinta();
}
const sinClave = () => `<div class="riabox"><b>Con IA${window.Conexion.PUNTO}</b> <span class="rnote2">«¿Qué digo?», «¿Qué me ha dicho?» y el controlador virtual necesitan la IA.</span> <button type="button" class="btn small ghost" data-ia="clave" title="Lo que falte: conectarla, dar permiso o encenderla">${window.Conexion.estado === 'apagada' ? 'Encender la IA' : 'Conectar la IA'}</button></div>`;
function htmlLlamadas() {
  if (!listo()) return sinClave();
  const hay = CV().oido?.hay?.(), c = ayuda.cargando;
  let h = `<div class="riabox"><b>Con IA${window.Conexion.PUNTO}</b>
    <div class="riafila"><input class="riaint" placeholder="Qué quieres hacer (opcional): cruzar el CTR, entrar en el circuito…" value="${esc(ayuda.intento)}"><button type="button" class="btn small" data-ia="que" ${c ? 'disabled' : ''}>${c === 'que' ? '…' : '¿Qué digo?'}</button></div>`;
  if (ayuda.que) h += `<div class="riares"><button type="button" class="rdi" data-ia="diq" aria-label="Escuchar">🔊</button><span class="rq">Di</span> <b class="riallam">${esc(ayuda.que.llamada)}</b>${ayuda.que.antes ? `<br><small>${esc(ayuda.que.antes)}</small>` : ''}</div>`;
  h += `<div class="riafila"><textarea class="riaoido" rows="2" placeholder="Lo que te ha dicho el controlador, tal cual lo recuerdes…">${esc(ayuda.oidoTxt || '')}</textarea>
    <span class="riabtns">${hay ? `<button type="button" class="rxmic${ayuda.oyendo ? ' on' : ''}" data-ia="micoido" title="Dictar">🎤</button>` : ''}<button type="button" class="btn small" data-ia="oido" ${c ? 'disabled' : ''}>${c === 'oido' ? '…' : '¿Qué me ha dicho?'}</button></span></div>`;
  if (ayuda.oido) h += `<div class="riares"><span class="rq">Significa</span> ${esc(ayuda.oido.significa)}${ayuda.oido.colacion ? `<br><button type="button" class="rdi" data-ia="dic" aria-label="Escuchar">🔊</button><span class="rq">Colación</span> <b>${esc(ayuda.oido.colacion)}</b>` : ''}${ayuda.oido.ojo ? `<br><span class="riaojo">⚠ ${esc(ayuda.oido.ojo)}</span>` : ''}</div>`;
  if (ayuda.err) h += `<p class="rwarn2">${esc(ayuda.err)}</p>`;
  return h + '<p class="rnote2">Orientativo: si dudas de lo que te han dicho, pide que te lo repitan. Lo que se envía es lo mismo que con el ángel.</p></div>';
}

// ---------- controlador virtual ----------
let atc = {conv: [], log: [], est: null, cargando: false, oyendo: false, err: null};
// las estaciones, por el orden en que las llamarías: la torre de la zona en que estás, el campo que tienes a menos de 8 NM, el
// espacio en que estás y luego las de la ruta. Mientras no elijas una a mano, va cambiando sola según avanzas
const estsAtc = () => {
  const c = R().contexto(), dist = e => e.campo ? CV().km(c.p, e.campo) / 1.852 : 999;
  const peso = e => e.por === 'aquí' && e.rol === 'twr' ? 0 : dist(e) < 8 ? 1 + dist(e) / 10 : e.por === 'aquí' ? 2 : e.por === 'ruta' ? 3 : 4;
  return c.ests.filter(e => e.rol !== 'atis').map((e, i) => ({e, k: peso(e), i})).sort((x, y) => x.k - y.k || x.i - y.i).map(x => x.e);
};
function estAtc() {
  const l = estsAtc();
  if (atc.fija && atc.est && l.some(e => e.mhz === atc.est.mhz && e.base === atc.est.base)) return l.find(e => e.mhz === atc.est.mhz && e.base === atc.est.base);
  return l[0] || null;
}
async function habla(txt) {
  txt = txt.trim(); if (!txt || atc.cargando) return;
  const e = estAtc(); atc.est = e;
  atc.cargando = true; atc.err = null; if (txt !== 'EVALUAR') { atc.log.push({q: 'yo', t: txt}); R().anota('tu', txt); } repinta();
  const n0 = atc.conv.length;
  try {
    const ctx = await contexto({estacion: e ? {nombre: R().nombreEst(e, en()), mhz: e.mhz, servicio: e.rol, espacio: e.it?.n} : 'sin estación: elige una o di a quién llamas', trafico: CV().trafSim?.cerca?.() || []});
    atc.conv.push({role: 'user', content: `${ctx}\n<alumno>${txt}</alumno>`});
    if (atc.conv.length > 30) atc.conv.splice(0, atc.conv.length - 30);
    while (atc.conv[0]?.role !== 'user') atc.conv.shift();
    const r = await A().llama(atc.conv, {system: ATC, effort: 'low'});
    const t = tag(r.texto, 'atc'), nota = tag(r.texto, 'nota');
    const otros = [...String(r.texto).matchAll(/<otro(?:\s+matricula="([^"]*)")?\s*>([\s\S]*?)<\/otro>/g)].map(m => ({m: m[1] || 'Otro piloto', t: m[2].trim()})).filter(x => x.t).slice(0, 2);
    if (t) { atc.log.push({q: 'atc', t}); R().anota('atc', t, e ? R().nombreEst(e, en()) : 'ATC'); }
    for (const x of otros) { atc.log.push({q: 'otro', t: x.t, quien: x.m}); R().anota('otro', x.t, x.m); }
    // cada uno con su voz: el controlador y los otros pilotos
    if (t) R().di(t, en() ? 'en' : 'es', {tipo: 'atc', quien: e ? R().nombreEst(e, en()) : 'Control'});
    for (const x of otros) R().di(x.t, en() ? 'en' : 'es', {tipo: 'piloto', quien: x.m});
    if (nota) { atc.log.push({q: 'nota', t: nota}); R().anota('nota', nota); }
    if (!t && !nota && !otros.length) atc.log.push({q: 'nota', t: r.texto || '(sin respuesta)'});
  } catch (err) { atc.err = A().errorTxt(err); atc.conv.length = n0; }
  atc.cargando = false; repinta();
  setTimeout(() => { const l = document.querySelector('.riatclog'); if (l) l.scrollTop = l.scrollHeight; }, 0);
}
function htmlAtc() {
  if (!listo()) return sinClave();
  const l = estsAtc(), e = estAtc(), hay = CV().oido?.hay?.(), sim = !!CV().simEstado?.();
  return `<p class="rnote2">Un controlador virtual con IA: llamas como en la radio (🎤 o escrito) y te contesta en voz, con la posición del avión ${sim ? 'simulado' : '(arranca el simulador para practicar en vuelo)'}. Al terminar, «Evaluar» te da una nota.</p>
    <label class="rsel">Estación <select class="riaest">${l.length ? l.map((x, i) => `<option value="${i}"${e && x.mhz === e.mhz && x.base === e.base ? ' selected' : ''}>${x.mhz} · ${esc(R().nombreEst(x, en()))}${x.it ? ` (${esc(x.it.n)})` : ''}</option>`).join('') : '<option>— sin estaciones cerca ni en la ruta —</option>'}</select></label>
    <div class="riatclog">${atc.log.length ? atc.log.map(x => `<div class="r-${x.q === 'yo' ? 'tu' : x.q}"><span class="rq">${x.q === 'yo' ? 'Tú' : x.q === 'otro' ? esc(x.quien) : x.q === 'atc' ? (e ? esc(R().nombreEst(e, en())) : 'ATC') : 'Instructor'}</span> ${esc(x.t)}</div>`).join('') : '<p class="rnote2">Empieza tú: «' + esc(e ? R().nombreEst(e, en()) : 'Estación') + ', ' + esc(ls('pistalibre-radio-yo') || 'EC-ABC') + '».</p>'}${atc.cargando ? '<div class="r-atc"><span class="rq">…</span></div>' : ''}</div>
    ${atc.err ? `<p class="rwarn2">${esc(atc.err)}</p>` : ''}
    <div class="riafila"><textarea class="riatin" rows="2" placeholder="Tu transmisión…"></textarea><span class="riabtns">${hay ? `<button type="button" class="rxmic${atc.oyendo ? ' on' : ''}" data-ia="micatc" title="Hablar">🎤</button>` : ''}<button type="button" class="btn small" data-ia="enviar" ${atc.cargando ? 'disabled' : ''}>Transmitir</button></span></div>
    <p><button type="button" class="btn small ghost" data-ia="nuevaatc">Nueva sesión</button> <button type="button" class="btn small ghost" data-ia="evaluar" ${atc.log.length && !atc.cargando ? '' : 'disabled'}>📝 Evaluar</button> <button type="button" class="btn small ghost" data-ia="repatc" ${atc.log.some(x => x.q === 'atc') ? '' : 'disabled'}>🔁 Repetir</button></p>`;
}

function dicta(campo, alAcabar) {
  const k = campo === 'oido' ? ayuda : atc;
  if (k.oyendo) return;
  k.oyendo = true; repinta(); CV().voz?.escucha(true);
  const e = campo === 'atc' ? estAtc() : null; CV().oido(en() ? 'en-GB' : 'es-ES', campo === 'oido' ? 'lo que te han dicho' : e ? `${R().nombreEst(e, en())}, ${String(e.mhz).replace('.', ',')}` : 'por la radio').finally(() => CV().voz?.escucha(false)).then(t => { k.oyendo = false; repinta(); if (t) alAcabar(t); })
    .catch(err => { k.oyendo = false; repinta(); if (!/cancel/i.test(err?.message || '')) CV().toast?.(err?.message || 'No se pudo dictar.'); });
}
function clic(e) {
  const b = e.target.closest('[data-ia]'); if (!b) return false;
  const a = b.dataset.ia, val = s => document.querySelector(s)?.value || '';
  if (a === 'clave') { document.querySelector('.raddlg')?.close(); window.Conexion.vale(() => R().abrir()); }
  else if (a === 'que') { ayuda.intento = val('.riaint'); queDigo(); }
  else if (a === 'oido') meHaDicho(val('.riaoido'));
  else if (a === 'micoido') dicta('oido', t => meHaDicho(t));
  else if (a === 'diq') R().di(ayuda.que?.llamada?.replace(/\[[^\]]*\]/g, '') || '', en() ? 'en' : 'es');
  else if (a === 'dic') R().di(ayuda.oido?.colacion || '', en() ? 'en' : 'es');
  else if (a === 'enviar') habla(val('.riatin'));
  else if (a === 'micatc') dicta('atc', t => habla(t));
  else if (a === 'evaluar') habla('EVALUAR');
  else if (a === 'nuevaatc') { atc = {conv: [], log: [], est: atc.est, fija: atc.fija, cargando: false, oyendo: false, err: null}; repinta(); }
  else if (a === 'repatc') { const u = [...atc.log].reverse().find(x => x.q === 'atc'); if (u) R().di(u.t, en() ? 'en' : 'es', {tipo: 'atc'}); }
  return true;
}
function cambio(e) {
  const t = e.target;
  if (t.matches('.riaest')) { const l = estsAtc(); const n = l[+t.value]; if (n && (n.mhz !== atc.est?.mhz || n.base !== atc.est?.base)) { atc = {conv: [], log: [], est: n, fija: true, cargando: false, oyendo: false, err: null}; } repinta(); return true; }
  if (t.matches('.riaint')) { ayuda.intento = t.value; return true; }
  return t.matches('.riaoido,.riatin');
}
// ---------- hablar desde la cabina: el botón 🎙 del simulador y la ventana «📻 Radio: conversación» ----------
function hablaCabina() {
  if (!window.Conexion.vale()) return;
  R().ventana();
  if (!CV().oido?.hay?.()) { CV().toast('Este navegador no tiene dictado: escribe la transmisión en la ventana de la radio.', 4500); return document.querySelector('.radiowin .rwtx')?.focus(); }
  if (atc.oyendo || atc.cargando) return;
    dicta('atc', t => habla(t));
}
const cabina = () => { const l = listo() ? estsAtc() : []; return {listo: listo(), ests: l.map((e, i) => ({i, t: `${e.mhz} · ${R().nombreEst(e, en())}`})), sel: l.length ? (atc.fija && atc.est ? Math.max(0, l.findIndex(e => e.mhz === atc.est.mhz && e.base === atc.est.base)) : 0) : -1, cargando: atc.cargando, oyendo: atc.oyendo, err: atc.err, fija: !!atc.fija}; };
const eligeEst = i => { const n = i < 0 ? null : estsAtc()[i]; atc = {...atc, est: n, fija: !!n, conv: [], err: null}; repinta(); };
CV().radioIA = {dictaSim: f => dicta('atc', f), hablaCabina, cabina, eligeEst, habla, get ocupada() { return atc.oyendo || atc.cargando; },htmlLlamadas, htmlAtc, clic, cambio};
}
