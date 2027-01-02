{
// ---------- «Que me vean»: mandar la posición de TU avión a la SafeSky Network ----------
// Reglas de Agustín (28 y 29/12/2026): solo en vuelo real y en el aire, jamás desde el simulador, y con su propio permiso, aparte del de ver el tráfico.
// Lo que exige SafeSky (https://developers.safesky-network.com/docs/tracking-server y /docs/technical-check):
// · nada antes de despegar; en el aire, una posición cada 1-5 s (aquí, cada 2: la mitad de peticiones que cada segundo y dentro de su margen); al aterrizar, GROUNDED unos 10 s y se acaba.
// · metros sobre el mar, metros por segundo y derrota verdadera, con la hora del GPS. Si algo falla, no se repite lo viejo: va la siguiente posición.
// · se explica qué sale y quién lo ve, casilla sin marcar, y se quita igual de fácil.
// La clave no está aquí: la app se lo da a nuestro servidor (servidor/safesky.js), que lo firma. De la posición no se guarda nada, ni allí ni en el registro.
// Con la clave de pruebas SafeSky NO enseña la posición a nadie: se dice siempre, para que ningún piloto crea que le ven.
// Con la app en segundo plano o la pantalla apagada, el teléfono la para y deja de salir: también se dice.
const CV = () => window.CV, SS = () => CV().safesky, esc = s => CV().esc(String(s ?? '')), log = (t, n) => CV().log?.('safesky', t, n);
const KC = 'pistalibre-safesky-comparte', KB = 'pistalibre-safesky-baja', URLS = () => `${window.PL_PUENTE}/v1/safesky`, FT = 0.3048;
const CADA = 1900, SUELO = 11e3, CALLA = 12e3;      // ms: entre posiciones, los avisos de «en tierra», y cuánto sin que llegue ninguna para decirlo
const lee = () => { try { return JSON.parse(localStorage.getItem(KC)); } catch { return null; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const on = () => { const o = lee(), u = SS()?.visible() && SS().codigo; return u && o?.u === u ? o : null; };      // (si se vuelven a aceptar las condiciones con otro código, hay que volver a pedirlo)
let prueba = true;      // mientras no se sepa, se da por hecho que nadie te ve

async function manda(o, ms = 15000) {      // (texto simple: así el navegador no hace una petición de permiso por cada posición)
  const r = await fetch(URLS(), {method: 'POST', headers: {'Content-Type': 'text/plain;charset=UTF-8'}, body: JSON.stringify(o), cache: 'no-store', signal: AbortSignal.timeout(ms)}), d = await r.json().catch(() => null) /* (sin JSON: lo trata el !r.ok / !d de abajo) */;
  if (!r.ok || !d?.ok) throw Object.assign(new Error(d?.error || `el servidor contesta ${r.status}`), {falta: d?.falta, motivo: d?.motivo}); return d;
}
const porque = e => e.name === 'TimeoutError' ? 'no contesta' : e instanceof TypeError ? 'sin conexión' : e.motivo === 'timestamp' ? 'la hora del teléfono va mal' : e.motivo === 'direction' ? 'SafeSky aún no nos deja mandar' : e.message;

// ---------- ¿en el aire? ----------
// Para empezar: más de 35 nudos y más de 80 ft por encima del campo y del relieve, en 4 posiciones seguidas (un coche por la autovía no cuenta). Sin saber a qué altura está el suelo, no se empieza.
// Para acabar: menos de 25 nudos, a la altura del suelo y durante 5 s (en final, con viento fuerte de cara, se puede ir así de despacio por el aire).
let aire = false, si = 0, no = 0, hasta = 0, tEnv = 0, enviando = false, tFix = 0, ultOk = 0, desde = 0, fallo = '', dicho = false, yo = 0;
function suelos(p) { const c = CV().campoCerca?.(p, 1.5), e = c ? CV().elevDe(c) : null, t = CV().perfil?.altoYa?.(p.lat, p.lon); return [e == null ? null : e / FT, t].filter(v => v != null); }
function mira(p, gs, alt, t) {
  const S = suelos(p), h = alt != null && S.length ? S.map(v => alt - v) : null;
  if (!aire) { no = 0; si = h && gs > 35 && Math.min(...h) > 80 ? si + 1 : 0; if (si < 4) return; aire = true; si = 0; hasta = 0; ultOk = 0; desde = Date.now(); fallo = ''; dicho = false; log('en el aire: empieza a salir la posición'); return; }
  const bajo = h ? gs < 25 && Math.min(...h.map(Math.abs)) < 120 : gs < 8; no = bajo ? no || t : 0;
  if (no && t - no >= 5000) { aire = false; no = 0; hasta = t + SUELO; log('en tierra: se avisa y deja de salir'); }
}
function acaba() { if (aire || hasta) log('se apaga el GPS: la posición deja de salir'); aire = false; hasta = si = no = 0; fallo = ''; SS()?.pinta(); }

// ---------- cada posición del GPS de verdad (gps.js, solo en vuelo real) ----------
// p: {lat, lon}; gs en nudos; trk, derrota verdadera; alt, ft sobre el mar; t, la hora del GPS; acc, metros
function paso(p, gs, trk, alt, t, acc) {
  const c = on(); if (!c || CV().simEstado?.()) { if (aire || hasta) { aire = false; hasta = 0; SS()?.pinta(); } return; }
  if (tFix && t - tFix > 60e3) { si = no = 0; } tFix = t; yo = Date.now(); if (gs == null || alt == null) return; mira(p, gs, alt, t);
  if (hasta && t > hasta) { hasta = 0; SS().pinta(); } if (!aire && !hasta || enviando || t - tEnv < CADA || trk == null) return;
  tEnv = t; envia(c, {lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5), alt: +(alt * FT).toFixed(1), t: Math.floor(t / 1000), gs: +(gs / 1.94384).toFixed(1), trk: +(((trk % 360) + 360) % 360).toFixed(1) % 360, aire, ...(acc > 0 ? {acc: Math.round(acc)} : {}), ...ficha(c)});
}
function ficha(c) {
  const A = CV().aeronaves, m = c.matricula ? A?.matricula?.() : '', y = String(CV().trafico?.miAvion || '').trim();
  return {tipo: (A?.actual?.mtow || 600) <= 600 ? 'THREE_AXES_LIGHT_PLANE' : 'MOTORPLANE', ...(m ? {cs: m} : {}), ...(/^[0-9a-f]{6}$/i.test(y) ? {icao: y.toUpperCase()} : {})};
}
async function envia(c, pos) {
  enviando = true; const vuelo = pos.aire;
  try { const d = await manda({u: c.u, pos}, 4500); prueba = d.prueba !== false; ultOk = Date.now(); if (fallo && dicho) { log('la posición vuelve a salir'); CV().toast(prueba ? 'La posición vuelve a salir hacia SafeSky (en pruebas: aún no te ve nadie).' : 'Tu posición vuelve a salir en SafeSky.', 4000); } fallo = ''; dicho = false; if (vuelo && !c.estrenado) estrena(c); }
  catch (e) {
    fallo = porque(e);
    if (e.falta === 'comparte' && Date.now() - Date.parse(c.hora) > 180e3 || e.falta === 'acepta' && Date.now() - Date.parse(c.hora) > 180e3) { localStorage.removeItem(KC); log('el servidor no tiene tu permiso: deja de salir', 1); CV().toast('SafeSky: hay que volver a dar permiso para que te vean. Tu posición ya no sale.', 9000, {ojo: 1}); acaba(); }
    else if (!dicho && Date.now() - (ultOk || desde) > CALLA) { dicho = true; log(`la posición no sale: ${fallo}`, 1); CV().toast(`Tu posición no sale en SafeSky: ${fallo}. No cuentes con que te vean.`, 7000, {ojo: 1}); }
  } finally { enviando = false; SS()?.pinta(); }
}
function estrena(c) { c.estrenado = 1; const o = lee(); if (o) localStorage.setItem(KC, JSON.stringify({...o, estrenado: 1})); CV().toast(prueba ? 'Tu posición sale hacia SafeSky, en pruebas: todavía no te ve nadie.' : 'Tu posición ya sale en SafeSky. Sigue mirando fuera: no todos la ven.', 7000); }

// ---------- lo que se dice ----------
function rotulo() {      // en el mapa, solo mientras tiene que estar saliendo
  if (!on() || !aire) return ''; const q = Date.now() - (ultOk || desde);
  if (Date.now() - yo > CALLA) return 'Tu posición no sale: sin GPS'; if (q > CALLA) return `Tu posición no sale: ${fallo || 'sin respuesta'}`;
  return !ultOk ? 'Mandando tu posición…' : prueba ? 'Tu posición, en pruebas: aún no te ve nadie' : 'Tu posición sale en SafeSky';
}
const mal = () => /no sale/.test(rotulo());
const resumen = () => !on() ? 'Mandar tu posición a SafeSky, solo volando de verdad' : rotulo() || (prueba ? 'Puesto, en pruebas: aún no te ve nadie' : 'Puesto: sale sola al despegar');
const fila = () => SS()?.visible() ? {t: 'Que me vean', d: resumen(), ic: 'vista', on: () => !!on(), pon: () => on() ? quita() : SS().abre(null, 'comparte')} : null;

// ---------- el permiso ----------
// La frase de la casilla es la que da SafeSky, traducida sin cambiar lo que dice
const AVPR = '<p class="ssojo"><b>Todavía es una prueba.</b> SafeSky tiene que aprobar Pista Libre: hasta entonces no enseña tu posición a los demás. <b>Aún no te ve nadie</b>, tampoco con esto puesto.</p>';
function html() {
  const c = on(), m = CV().aeronaves?.matricula?.() || '', hora = c && new Date(c.hora).toLocaleString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  const mat = `<label><input type="checkbox" class="ss4"${c?.matricula ? ' checked' : ''}${m ? '' : ' disabled'} title="Con ella, los que te conocen saben que eres tú"><span>Que salga también mi matrícula${m ? ` (${esc(m)})` : ': antes hay que ponerla en «Mi avión»'}.</span></label>`;
  return `<section class="ssvean"><h3>Que me vean</h3>${prueba ? AVPR : ''}
    ${c ? `<p><b>Puesto</b> desde el ${esc(hora)}. ${esc(rotulo())}</p>${mat}<button type="button" class="rsgran ssno" title="Dejar de mandar tu posición desde ahora mismo">Dejar de compartir</button>`
      : `<p>Mientras vuelas, Pista Libre manda a SafeSky <b>dónde estás, tu altitud, velocidad y rumbo, el tipo de avión y un código al azar</b>; y el código ICAO de tu transpondedor, si lo has puesto en Filtros → «Mi avión». Lo pueden ver los pilotos conectados a la red y también servicios con licencia.</p>
      <label><input type="checkbox" class="ss3" title="Hace falta para que salga tu posición"><span>Compartir la posición de mi aeronave y la información de vuelo asociada con la SafeSky Network, donde la pueden ver los participantes conectados, incluidos servicios con licencia. Puedo dejar de compartirla desde estos ajustes.</span></label>${mat}
      <button type="button" class="rsgran sssi" disabled title="Dar permiso para mandar tu posición mientras vuelas">Compartir mi posición</button>`}<p class="ssest2" role="status"></p>
    <p class="ssn">Sale sola al despegar y se para al aterrizar. Nunca desde el simulador. Hace falta internet y tener Pista Libre en pantalla: con la pantalla apagada o en otra app, el teléfono la para. Que salga no asegura que te vean: SafeSky no llega a los equipos que solo reciben por radio.</p></section>`;
}
async function estado() {      // ¿clave de pruebas o la de verdad?
  try { const r = await fetch(`${URLS()}?estado`, {cache: 'no-store', signal: AbortSignal.timeout(8000)}), d = await r.json(); if (r.ok) { const antes = prueba; prueba = !(d.listo && d.prueba === false); return antes !== prueba; } } catch (e) { log(`no se sabe si es de pruebas: ${e.message}`); } return false;
}
async function pon(d) {
  const b = d.querySelector('.sssi'), e = d.querySelector('.ssest2'), u = SS().codigo; if (!u || b.disabled) return; b.disabled = true; e.textContent = 'Guardando…'; const matricula = !!d.querySelector('.ss4')?.checked;
  try { const r = await manda({u, comparte: true, version: SS().VERSION}); prueba = r.prueba !== false; localStorage.removeItem(KB); localStorage.setItem(KC, JSON.stringify({u, hora: r.hora, matricula})); log('permiso para mandar la posición: dado'); CV().toast(prueba ? 'Hecho. Saldrá al despegar, en pruebas: aún no te ve nadie.' : 'Hecho. Tu posición saldrá sola al despegar.', 6000); return true; }
  catch (x) { log(`no se ha podido guardar el permiso: ${x.message}`, 1); e.textContent = `No se ha podido activar: ${porque(x)}. Prueba otra vez.`; b.disabled = false; }
}
// quitarlo vale ya, haya red o no; al servidor se le dice en cuanto se pueda
function quita() { const u = lee()?.u; localStorage.removeItem(KC); acaba(); log('permiso para mandar la posición: quitado'); if (u) { localStorage.setItem(KB, u); baja(); } CV().toast('Tu posición ya no se comparte.', 4000); }
async function baja() { const u = localStorage.getItem(KB); if (!u || !window.PL_PUENTE) return; try { await manda({u, comparte: false}); if (localStorage.getItem(KB) === u) localStorage.removeItem(KB); } catch (e) { log(`la baja se dirá al servidor más tarde: ${e.message}`); } }
function matricula(v) { const o = lee(); if (o) localStorage.setItem(KC, JSON.stringify({...o, matricula: !!v})); }
setTimeout(baja, 15e3); addEventListener('online', baja);
window.CV.quemevean = {paso, acaba, rotulo, resumen, fila, html, estado, pon, quita, matricula, get on() { return !!on(); }, get mal() { return mal(); }, get enAire() { return aire; }};
}
