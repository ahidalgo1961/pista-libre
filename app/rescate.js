{
// ---------- «Búsqueda y rescate»: avisar por SMS a tus contactos con tu posición ----------
// Idea de Agustín (31/12/2026), a partir de la función SAR de SafeSky. Aquí el aviso va por SMS y no por internet: sale con muy poca cobertura y no depende de ningún servidor.
// · Los contactos (hasta 3) llaman al 112 y al centro de rescate. La app no llama a nadie ni avisa por su cuenta a los servicios de emergencia.
// · En la app de Android el SMS lo manda la app sola (RescatePlugin) y, si falla, lo vuelve a intentar. En la web, o sin ese permiso, abre los mensajes del teléfono ya escritos y hay que pulsar «Enviar»: se dice siempre.
// · Dos pasos para que no salte sin querer: el botón rojo abre la ventana y, dentro, se mantiene pulsado 2 segundos.
// · La posición es solo la del GPS de verdad (gps.js llama a paso() en vuelo real). Desde el simulador no se puede mandar.
// · Nombre, teléfonos y contactos se guardan solo en el aparato. En el registro no se apunta ninguno, ni la posición.
const CV = () => window.CV, K = 'pistalibre-rescate', log = (t, n) => CV().log?.('rescate', t, n), esc = s => CV().esc(String(s ?? ''));
const PULSA = 2000, VIEJA = 30e3, REINTENTA = 20e3, CADA = 180e3, LEJOS = 500, MAXPOS = 5;      // ms y metros: MAXPOS, cuántas posiciones nuevas manda sola la app de Android después de la primera
const VACIO = {nombre: '', apellidos: '', tel: '', color: '', con: [], acepto: false, on: false};
let malo = false;
const lee = () => { const t = localStorage.getItem(K); if (!t) return {...VACIO}; try { return {...VACIO, ...JSON.parse(t)}; } catch (e) { if (!malo) { malo = true; log(`lo guardado no se puede leer: ${e.message}`, 2); CV().toast('Búsqueda y rescate: no se han podido leer tus contactos. Vuelve a ponerlos.', 12000, {ojo: 1}); } return {...VACIO}; } };
function guarda(o) { try { localStorage.setItem(K, JSON.stringify({...lee(), ...o})); return true; } catch (e) { log(`no se ha podido guardar: ${e.message}`, 2); CV().toast('Búsqueda y rescate: no se ha podido guardar. No cuentes con este cambio.', 9000, {ojo: 1}); return false; } }

// ---------- teléfonos ----------
const tel = t => { let s = String(t || '').replace(/[\s().\-/]/g, ''); if (s.startsWith('00')) s = `+${s.slice(2)}`; if (/^[6789]\d{8}$/.test(s)) s = `+34${s}`; return /^\+\d{8,15}$/.test(s) ? s : ''; };      // (sin prefijo, de España)
const telBien = t => { const s = tel(t); return s.startsWith('+34') ? s.slice(3).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : s; };
const contactos = () => lee().con.filter(c => tel(c.tel));
const falta = (c = lee()) => [!c.nombre.trim() || !c.apellidos.trim() ? 'tu nombre y apellidos' : '', !tel(c.tel) ? 'tu teléfono' : '', !c.con.some(x => tel(x.tel)) ? 'un contacto' : '', !c.acepto ? 'aceptar cómo funciona' : ''].filter(Boolean);
const listo = () => !falta().length, activo = () => lee().on && listo();
const junta = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || '';

// ---------- los centros de rescate: AIP de España, GEN 3.6, enmienda 398/25 (02/10/2025): el Coordinador de Servicio, 24 horas ----------
const FUENTE = 'https://aip.enaire.es/AIP/contenido_AIP/GEN/LE_GEN_3_6_es.pdf';
const ARCC = {M: {n: 'Madrid', tel: '+34916771718'}, P: {n: 'Palma', tel: '+34971491152'}, C: {n: 'Canarias', tel: '+34928577080'}};
// Cada centro lleva un FIR (Madrid, Barcelona, Canarias). La app no tiene dibujada la raya entre Madrid y Barcelona: en una franja ancha a los dos lados se dan los dos. Fuera de España, solo el 112.
function centros(p) {
  if (!p) return []; const s = CV().paisAt?.(p.lat, p.lon), {lat, lon} = p;
  // (paisAt da por francés el mar de delante de Cantabria, el País Vasco y Gerona, y por español el de delante de Portugal)
  if (s === 'PT' || lon > -11 && (lon < -8.9 && lat < 41.86 && lat > 36.9 || lon < -7.4 && lat < 37.2 && lat > 35) || s === 'FR' && !(lat > 43.4 && lat < 44.5 && lon < -1.8) && !(lat < 42.45 && lon > 3.17 && lon < 5)) return [];
  if (p.lat > 26 && p.lat < 31 && p.lon > -20 && p.lon < -12) return [ARCC.C]; if (p.lat < 35 || p.lat > 44.5 || p.lon < -11 || p.lon > 5) return [];
  return p.lon < -2.5 ? [ARCC.M] : p.lon > 1.5 ? [ARCC.P] : [ARCC.M, ARCC.P];
}

// ---------- la posición ----------
let pos = null;      // la última del GPS de verdad: {lat, lon, alt (ft), gs (kt), trk, t (reloj del aparato), acc (m)}
const metros = (a, b) => Math.hypot((a.lat - b.lat) * 111195, (a.lon - b.lon) * 111195 * Math.cos(a.lat * Math.PI / 180));
function paso(p, gs, trk, alt, t, acc) { if (CV().simEstado?.()) return; pos = {lat: p.lat, lon: p.lon, gs, trk, alt, acc, t: Date.now()}; if (al) sigue(); }
const hora = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const gms = (v, a, b) => { const s = Math.round(Math.abs(v) * 3600); return `${Math.floor(s / 3600)}° ${String(Math.floor(s / 60) % 60).padStart(2, '0')}′ ${String(s % 60).padStart(2, '0')}″ ${v < 0 ? b : a}`; };
const num = p => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;      // (con punto: así la entienden los mapas y los servicios de rescate)
// sin volar (o si el vuelo aún no ha dado posición), se le pide una al aparato
let pidiendo = null;
function pide() {
  return pidiendo ||= (async () => {
    const G = CV().nativo?.('Posicion'), o = {enableHighAccuracy: true, timeout: 15000, maximumAge: 5000};
    if (G) { let s = await G.checkPermissions(); if (s.location !== 'granted') s = await G.requestPermissions(); if (s.location !== 'granted' && s.coarseLocation !== 'granted') throw new Error('sin permiso de ubicación'); }
    const q = G ? await G.getCurrentPosition(o) : await new Promise((si, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(si, no, o) : no(new Error('este aparato no da la ubicación'))), c = q.coords;
    if (!pos || Date.now() - pos.t > 3000) pos = {lat: c.latitude, lon: c.longitude, gs: c.speed == null ? null : c.speed * 1.94384, trk: c.heading, alt: null, acc: c.accuracy, t: Math.min(Date.now(), q.timestamp || Date.now())};
  })().catch(e => { log(`sin posición del aparato: ${e.message || e.code}`, 1); errPos = e.code === 1 || /permiso|denied/i.test(e.message) ? 'Sin permiso de ubicación' : 'El GPS no contesta'; }).finally(() => { pidiendo = null; pintaE(); });
}
let errPos = '';

// ---------- los mensajes. Sin tildes: con ellas, un SMS pasa de 160 letras a 70 y se parte en más trozos ----------
const llano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e\n]/g, '');
const yo = () => { const c = lee(); return `${c.nombre} ${c.apellidos}`.replace(/\s+/g, ' ').trim(); };
function avion() { const A = CV().aeronaves; return [A?.matricula?.(), A?.actual?.corto || A?.actual?.nombre, lee().color.trim() && `color ${lee().color.trim()}`].filter(Boolean).join(', '); }
function donde(p) { if (!p) return 'No tengo su posicion: preguntale al telefono.'; const v = Date.now() - p.t > 60e3; return `${v ? 'ULTIMA POSICION CONOCIDA' : 'Posicion'} a las ${hora(p.t)}: ${num(p)}${p.alt != null ? `, ${Math.round(p.alt)} ft sobre el mar` : ''} https://maps.google.com/?q=${num(p)}`; }
function texto(que, p = pos) {
  if (que === 'prueba') return llano(`PRUEBA, no pasa nada. ${yo()} (${tel(lee().tel)}) te ha puesto como contacto de emergencia en Pista Libre, su app de vuelo. Si un dia recibes un SMS de EMERGENCIA AEREA, llama al 112 y dales la posicion que trae.`);
  if (que === 'bien') return llano(`ANULADO: ${yo()} esta bien. Si ya has llamado al 112 o al rescate, vuelve a llamar y diselo. ${hora(Date.now())}`);
  if (que === 'nueva') return llano(`EMERGENCIA de ${yo()}, posicion nueva. ${donde(p)} Diselo al 112.`);
  const c = centros(p);
  return llano(`EMERGENCIA AEREA. ${yo()} (${tel(lee().tel)}) pide ayuda volando. ${donde(p)}\nAvion: ${avion() || 'sin datos'}.\nLLAMA YA AL 112 y dales la posicion.${c.length ? ` Despues, al rescate aereo (SAR): ${c.map(x => `${x.n} ${x.tel}`).join(' o ')}.` : ''}`);
}
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, MOVIL = IOS || /Android/i.test(navigator.userAgent);
const enlace = (t, a = contactos()) => { const n = a.map(c => tel(c.tel)).join(','); return IOS ? `sms:/open?addresses=${n}&body=${encodeURIComponent(t)}` : `sms:${n}?body=${encodeURIComponent(t)}`; };

// ---------- mandarlos ----------
// modo: «sola» (la app de Android, con permiso y con línea) o «mano» (se abren los mensajes del teléfono)
let N = null, modo = 'mano', porque = '';
async function mira(pregunta) {
  N ||= CV().nativo?.('Rescate'); if (!N) { modo = 'mano'; porque = window.Capacitor?.isNativePlatform?.() ? 'Esta versión de la app aún no manda SMS sola: actualízala.' : ''; return modo; }
  try { let s = await N.estado(); if (s.linea && !s.permiso && pregunta) s = await N.permiso(); modo = s.linea && s.permiso ? 'sola' : 'mano'; porque = !s.linea ? 'Este aparato no puede mandar SMS: no tiene línea de teléfono.' : !s.permiso ? 'La app no tiene permiso para mandar SMS.' : ''; }
  catch (e) { modo = 'mano'; porque = 'No se ha podido comprobar si la app puede mandar SMS.'; log(`estado de los SMS: ${e.message}`, 2); }
  return modo;
}
async function uno(c, t) { N ||= CV().nativo?.('Rescate'); if (!N) return 'este aparato no tiene la app de Android'; try { const r = await N.manda({tel: tel(c.tel), texto: t}); return r.ok ? '' : r.motivo || 'no ha salido'; } catch (e) { return e.message || 'no ha salido'; } }

// ---------- la alerta ----------
let al = null;      // {t0, p: posición mandada, tp, n: posiciones nuevas mandadas, est: [{c, ok, fallo, t, van}], quieto}
async function activa() {
  if (al || !listo() || CV().simEstado?.()) return; al = {t0: Date.now(), p: pos && {...pos}, tp: Date.now(), n: 0, modo, est: contactos().map(c => ({c, ok: 0, fallo: '', van: false}))};
  log(`ALERTA: ${al.est.length} contactos, ${modo === 'sola' ? 'la app manda los SMS' : 'se abren los mensajes del teléfono'}${pos ? '' : ', sin posición'}`, 1); navigator.vibrate?.([80, 60, 200]); if (modo === 'sola') reparte(); pintaE();
}
function reparte() { const a = al; if (!a || a.modo !== 'sola') return; const t = texto('sos'); for (const e of a.est) if (!e.ok && !e.van) { e.van = true; e.t = Date.now(); uno(e.c, t).then(f => { e.van = false; e.fallo = f; if (!f) e.ok = Date.now(); log(f ? `un SMS no ha salido: ${f}` : 'un SMS ha salido', f ? 1 : 0); if (a === al) pintaE(); }); } pintaE(); }
// después de la primera, la app de Android manda las posiciones nuevas: al pararse, y cada 3 minutos si te mueves
function sigue() {
  const a = al, p = pos; if (!a || a.modo !== 'sola' || !p || a.n >= MAXPOS || !a.est.some(e => e.ok)) return;
  if (Date.now() - a.tp < 30e3 && (a.p || a.uv || a.fallida)) return; if (!a.p) return otra();
  a.quieto = p.gs != null && p.gs < 4 ? a.quieto || Date.now() : 0; const d = a.p ? metros(a.p, p) : Infinity;
  if (a.quieto && Date.now() - a.quieto > 20e3 && d > 100 || d > LEJOS && Date.now() - a.tp > CADA) otra();
}
async function otra() {
  const a = al, p = pos && {...pos}; if (!a || !p || a.yendo) return; if (a.modo !== 'sola') return; a.yendo = true; const antes = [a.p, a.tp]; a.p = p; a.tp = Date.now(); pintaE();
  const r = await Promise.all(a.est.filter(e => e.ok).map(e => uno(e.c, texto('nueva', p)))); a.yendo = false; if (r.some(f => !f)) { a.n++; a.uv = Date.now(); log('posición nueva mandada'); } else { a.p = antes[0]; a.fallida = true; log(`la posición nueva no ha salido: ${r[0]}`, 1); } if (a === al) pintaE();
}
async function bien() {
  const a = al; if (!a) return; if (a.modo === 'sola') { const q = a.est.filter(e => e.ok || e.van); if (!q.length) { al = null; log('alerta anulada antes de que saliera ningún SMS'); CV().toast('Anulado. No había salido ningún SMS.', 6000); return pintaE(); } a.fin = 'van'; pintaE(); const r = await Promise.all(q.map(e => uno(e.c, texto('bien')))); if (r.some(Boolean)) { a.fin = 'mal'; log('no ha salido el «estoy bien» a todos', 1); return pintaE(); } CV().toast('Ya saben que estás bien.', 6000); }
  al = null; log('alerta anulada: estoy bien'); pintaE();
}
setInterval(() => { if (al && !al.fin && al.modo === 'sola') for (const e of al.est) if (!e.ok && !e.van && Date.now() - e.t > REINTENTA) { reparte(); break; } if (win?.open) pintaE(); }, 1000);
// la alerta en marcha se guarda en el aparato: tras un golpe la app puede cerrarse, y al volver tiene que seguir (reintentar lo que falta, mandar posiciones, «Estoy bien»)
const KA = 'pistalibre-rescate-alerta', CADUCA = 6 * 3600e3;
function recuerda() { try { if (al) localStorage.setItem(KA, JSON.stringify({...al, yendo: false})); else localStorage.removeItem(KA); } catch (e) { log(`no se ha podido guardar la alerta: ${e.message}`, 2); } }
async function retoma() {
  const t = localStorage.getItem(KA); if (!t || al) return; let a; try { a = JSON.parse(t); } catch (e) { localStorage.removeItem(KA); log(`la alerta guardada no se puede leer: ${e.message}`, 2); CV().toast?.('Había un aviso de emergencia en marcha, pero no se ha podido recuperar. Si sigues en apuros, vuelve a avisar desde el botón SOS.', 15000, {grave: 'rescate'}); return; }
  if (!a?.t0 || !Array.isArray(a.est) || Date.now() - a.t0 > CADUCA) { localStorage.removeItem(KA); log('había una alerta guardada de hace más de 6 horas: no se retoma'); return; }
  for (const e of a.est) if (e.van) { e.van = false; e.t = 0; }      // el que estaba saliendo al cerrarse: no se sabe si salió, así que se vuelve a mandar (mejor dos que ninguno)
  if (a.fin === 'van') a.fin = 'mal';      // el «estoy bien» a medias: que se pueda repetir
  al = a; await mira(); log(`alerta retomada al abrir la app, de hace ${Math.round((Date.now() - a.t0) / 60e3)} min: ${a.est.filter(e => e.ok).length} de ${a.est.length} contactos ya la tenían`, 1);
  if (al === a && a.modo === 'sola' && !a.fin) reparte(); pintaE();
  CV().toast?.('Tienes un aviso de emergencia en marcha: la app se había cerrado y lo ha retomado.', 20000, {grave: 'rescate', boton: ['Ver el aviso', emergencia]});
}

// ---------- la ventana roja ----------
let win = null;
function emergencia() {
  if (CV().simEstado?.()) return CV().toast('En el simulador no se mandan avisos de emergencia.', 5000); if (!listo()) return ajustes();
  if (!win) montaE(); if (!pos || Date.now() - pos.t > 10e3) pide(); mira(false).then(pintaE); hecho = ''; pintaE(); if (!win.open) win.showModal(); win.scrollTop = 0; log('se abre la ventana de emergencia');
}
let hecho = '';
function montaE() {
  win = Object.assign(document.createElement('dialog'), {className: 'v2hoja resosdlg'}); document.body.append(win); win.addEventListener('keydown', e => e.stopPropagation());
  win.innerHTML = '<div class="hcab"><h2 tabindex="-1" autofocus>Emergencia</h2><button type="button" class="v2x" title="Cerrar esta ventana. Si ya has avisado, el aviso sigue en marcha" aria-label="Cerrar">✕</button></div><div class="rec"></div>';
  win.addEventListener('click', e => {
    if (al && Date.now() - al.t0 < 700) return;      // (el toque con el que se acaba de avisar no cuenta para nada más)
    if (e.target === win || e.target.closest('.v2x')) return win.close(); const k = e.target.closest('[data-re]')?.dataset.re; if (k === 'bien') bien(); if (k === 'otra') otra(); if (k === 'nada') { al = null; log('alerta anulada: no llegó a enviarse'); pintaE(); }
    if (k === 'copia') copia(texto('sos')); if (e.target.closest('a[data-sms=bien]')) setTimeout(() => { al = null; log('alerta anulada desde los mensajes del teléfono'); pintaE(); }, 400);
  });
  // mantener pulsado: con el dedo, el ratón o el teclado (Intro o espacio)
  let t = 0, b = null; const fuera = () => { if (b) b.classList.remove('va'); if (t) { clearTimeout(t); t = 0; } b = null; };
  const dentro = q => { fuera(); b = q; void q.offsetWidth; q.classList.add('va'); t = setTimeout(() => { t = 0; const mano = modo !== 'sola'; activa(); if (mano) al && (al.abre = true); }, PULSA); };
  // en la web el navegador solo deja abrir los mensajes al soltar el dedo
  const suelta = () => { fuera(); if (al?.abre) { al.abre = false; if (MOVIL) location.href = enlace(texto('sos')); } };
  win.addEventListener('pointerdown', e => { const q = e.target.closest('.repul'); if (q && !(e.button > 0)) { try { q.setPointerCapture(e.pointerId); } catch { /* sin captura: el dedo tiene que quedarse encima */ } dentro(q); } });
  win.addEventListener('pointerup', suelta); win.addEventListener('pointercancel', fuera); win.addEventListener('contextmenu', e => { if (e.target.closest('.repul')) e.preventDefault(); });
  win.addEventListener('keydown', e => { const q = e.target.closest?.('.repul'); if (q && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) dentro(q); } }); win.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') suelta(); }); win.addEventListener('close', fuera);
}
async function copia(t) { try { await navigator.clipboard.writeText(t); CV().toast('Copiado.', 2500); } catch (e) { CV().toast('No se ha podido copiar.', 4000, {ojo: 1}); log(`no se ha podido copiar: ${e.message}`, 1); } }
function sitio() {
  if (!pos) return `<p class="repos mal"><b>${errPos ? 'Sin posición' : 'Buscando tu posición…'}</b><span>${errPos ? `${esc(errPos)}. El aviso saldría sin ella.` : 'El aviso saldría sin ella.'}</span></p>`;
  const s = Math.round((Date.now() - pos.t) / 1000), v = Date.now() - pos.t > VIEJA;
  return `<p class="repos${v ? ' mal' : ''}"><b>${gms(pos.lat, 'N', 'S')}<br>${gms(pos.lon, 'E', 'O')}</b><span>${num(pos).replace(',', ', ')}</span><span>${v ? `De hace ${s < 120 ? `${s} s` : `${Math.round(s / 60)} min`}: es la última que hay` : `GPS de ahora${pos.acc ? `, ±${Math.round(pos.acc)} m` : ''}`}</span></p>`;
}
function pintaE() {
  marca(); recuerda(); if (!win) return; const c = win.querySelector('.rec'), C = contactos(), quien = junta(C.map(x => esc(x.n || telBien(x.tel)))); let h;
  const llama = `<p class="retel"><a class="rsotro" href="tel:112" title="Llamar al 112">📞 Llamar al 112</a></p>`, radio = '<p class="reno">Primero, vuela el avión. MAYDAY en la frecuencia que lleves o en 121,500, y transpondedor en 7700.</p>';
  if (!al) h = `${radio}${sitio()}<button type="button" class="repul" title="Mantenlo pulsado 2 segundos para avisar a tus contactos"><i></i><span>Mantén pulsado 2 segundos<small>Avisa por SMS a ${quien}</small></span></button>
    ${modo === 'sola' ? '' : `<p class="reno ojo">${MOVIL ? 'Se abrirán los mensajes del teléfono con el texto puesto: <b>hay que pulsar «Enviar»</b>.' : '<b>Este aparato no puede mandar SMS.</b> Úsalo desde el teléfono.'}</p>`}${llama}`;
  else {
    const S = al.modo === 'sola', todos = al.est.every(e => e.ok), alg = al.est.some(e => e.ok);
    h = `${S ? `<p class="reest${todos ? ' ok' : ''}"><b>${todos ? 'Tus contactos ya tienen el aviso' : alg ? 'El aviso ha salido, pero no a todos' : 'El aviso todavía no ha salido'}</b></p><ul class="relis">${al.est.map(e => `<li class="${e.ok ? 'ok' : e.fallo ? 'mal' : ''}"><b>${esc(e.c.n || telBien(e.c.tel))}</b><span>${e.ok ? `Enviado a las ${hora(e.ok)}` : e.van ? 'Enviando…' : `No ha salido: ${esc(e.fallo)}. Se intenta otra vez`}</span></li>`).join('')}</ul>`
      : `<p class="reest"><b>${MOVIL ? 'Falta que pulses «Enviar» en los mensajes' : 'Este aparato no puede mandar SMS'}</b><span>La app no puede saber si lo has enviado.</span></p>${MOVIL ? `<a class="rsgran" data-sms="sos" href="${esc(enlace(texto('sos')))}" title="Abrir los mensajes del teléfono con el aviso y tu posición de ahora">Abrir el mensaje, con tu posición de ahora</a>` : ''}<button type="button" class="rsotro" data-re="copia" title="Copiar el texto del aviso, para mandarlo por otro sitio">Copiar el texto del aviso</button>`}
      ${sitio()}${S && alg ? `<button type="button" class="rsotro" data-re="otra"${al.yendo || !pos ? ' disabled' : ''} title="Mandar a tus contactos otro SMS con tu posición de ahora">${al.yendo ? 'Mandando la posición…' : 'Mandar mi posición de ahora'}</button><p class="reno">${al.uv ? `Última posición nueva, a las ${hora(al.uv)}. ` : ''}La app manda sola la posición al pararte, y cada 3 minutos si te mueves.</p>` : ''}${llama}
      ${al.fin === 'mal' ? '<p class="reno ojo"><b>El «estoy bien» no ha llegado a salir a todos.</b> Inténtalo otra vez, o llámales tú.</p>' : ''}
      ${S || !MOVIL ? `<button type="button" class="rsotro" data-re="bien"${al.fin === 'van' ? ' disabled' : ''} title="Anular el aviso y decir a tus contactos que estás bien">${al.fin === 'van' ? 'Avisando…' : S ? 'Estoy bien: anular y decírselo' : 'Estoy bien: anular'}</button>` : `<a class="rsotro" data-sms="bien" href="${esc(enlace(texto('bien')))}" title="Abrir los mensajes del teléfono para decir que estás bien">Estoy bien: decírselo</a><button type="button" class="rsotro" data-re="nada" title="Volver atrás, si no has enviado el mensaje">No lo he enviado: anular</button>`}`;
  }
  // (no se repinta mientras se mantiene pulsado: perdería el dedo)
  if (c.querySelector('.repul.va') && !al) return; if (h !== hecho) { const f = c.contains(document.activeElement) ? document.activeElement.dataset.re : null; hecho = h; c.innerHTML = h; if (f) c.querySelector(`[data-re=${f}]`)?.focus(); }
}
const marca = () => document.querySelector('.v2dock [data-d=sos]')?.classList.toggle('va', !!al);

// ---------- los ajustes ----------
let dlg = null;
const PROC = `<ol><li><b>Antes de volar:</b> pones a una, dos o tres personas de confianza y les mandas la prueba, para que sepan de qué va.</li><li><b>En una emergencia:</b> tocas «SOS», a la izquierda en el Vuelo, y mantienes pulsado 2 segundos. Les llega un SMS con tu posición, tu avión y a quién llamar.</li><li><b>Ellos llaman al 112</b> y al centro de rescate aéreo. La app no llama a nadie.</li><li><b>Si estás bien,</b> lo anulas en la misma ventana y se lo dices.</li></ol>
  <p><b>Lo que no hace.</b> No sustituye a la radio, al transpondedor ni a la baliza (ELT o PLB). Sin cobertura no sale ningún SMS. Nada salta solo: si no puedes tocar el teléfono, no avisa a nadie. Cada SMS lo cobra tu operador según tu tarifa.</p>
  <p>Avisar sin motivo pone en marcha un rescate de verdad: tú respondes del uso que hagas.</p>`;
function ajustes() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja rescdlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('input', e => { const f = e.target.dataset.f, i = e.target.dataset.i; if (!f) return; if (i == null) guarda({[f]: e.target.type === 'checkbox' ? e.target.checked : e.target.value}); else { const con = [0, 1, 2].map(j => lee().con[j] || {n: '', tel: ''}); con[i][f] = e.target.value; guarda({con}); } if (!listo() && lee().on) guarda({on: false}); estado(); });
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const k = e.target.closest('[data-re]')?.dataset.re; if (k === 'on') enciende(); if (k === 'prueba') prueba(); if (k === 'sos') { dlg.close(); emergencia(); } if (k === 'permiso') mira(true).then(estado); });
  }
  const c = lee(), camp = (f, t, x, a, i) => `<label class="recam"><span>${t}</span><input data-f="${f}"${i == null ? '' : ` data-i="${i}"`} ${a} title="${x}" value="${esc(i == null ? c[f] : c.con[i]?.[f])}"></label>`, T = 'type="tel" inputmode="tel" autocomplete="off"', X = 'type="text" autocomplete="off" maxlength="40"';
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Búsqueda y rescate</h2><button type="button" class="v2x" title="Cerrar. Lo escrito se queda guardado" aria-label="Cerrar">✕</button></div>
    <p>En una emergencia, manda un SMS con tu posición a tus contactos para que llamen al 112 y al rescate aéreo.</p>
    <div class="reon"><div><b>Botón SOS en el Vuelo</b><small class="reque"></small></div><button type="button" class="dysw" data-re="on" title="Encender o apagar el botón SOS en el Vuelo" aria-label="Botón SOS en el Vuelo"><i></i></button></div>
    <p class="recomo"></p><div class="resi"></div>
    <h3>Tú</h3><div class="redos">${camp('nombre', 'Nombre', 'Tu nombre, para que sepan quién pide ayuda', X)}${camp('apellidos', 'Apellidos', 'Tus apellidos', X)}</div><div class="redos">${camp('tel', 'Tu teléfono', 'El que llevas en el avión: a él te llamarán', T)}${camp('color', 'Color del avión', 'Lo que busca un equipo de rescate. Se puede dejar en blanco', X)}</div>
    <h3>Contactos</h3><p class="reno">Hasta tres. Mejor alguien que suela coger el teléfono y que no vuele contigo.</p>
    ${[0, 1, 2].map(i => `<div class="redos">${camp('n', `Contacto ${i + 1}`, 'Cómo se llama', X, i)}${camp('tel', 'Teléfono', 'Su móvil. Sin prefijo, se entiende que es de España', T, i)}</div>`).join('')}
    <button type="button" class="rsotro" data-re="prueba" title="Mandar a tus contactos un SMS que dice que es una prueba">Mandarles una prueba</button><p class="repru" role="status"></p>
    <h3>Cómo funciona</h3><div class="reproc">${PROC}</div><label class="reace"><input type="checkbox" data-f="acepto"${c.acepto ? ' checked' : ''} title="Hace falta para encender el botón SOS"><span>Lo he leído y lo acepto.</span></label>
    <h3>Rescate aéreo en España (24 horas)</h3><ul class="retels">${Object.values(ARCC).map(a => `<li>${a.n} <a href="tel:${a.tel}" title="Llamar al centro de rescate de ${a.n}">${telBien(a.tel)}</a></li>`).join('')}</ul><p class="reno">Del <a href="${FUENTE}" target="_blank" rel="noopener" title="Abrir el AIP de España, GEN 3.6">AIP de España, GEN 3.6</a>, enmienda de 02/10/2025. Lo primero es siempre el 112.</p>
    <p class="reno">Tus datos y los de tus contactos se quedan en este aparato. Solo salen en esos SMS.</p>`;
  estado(); mira(false).then(estado); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
function estado() {
  if (!dlg?.open && !dlg?.innerHTML) return; const q = s => dlg.querySelector(s), c = lee(), f = falta(c), b = q('[data-re=on]'); b.setAttribute('aria-pressed', String(activo())); b.disabled = !!f.length; q('.reque').textContent = f.length ? `Falta ${junta(f)}` : activo() ? 'Puesto: sale al volar' : 'Todo listo: enciéndelo';
  for (const i of dlg.querySelectorAll('input[type=tel]')) i.classList.toggle('mal', !!i.value.trim() && !tel(i.value)); q('[data-re=prueba]').disabled = !contactos().length || !yo() || !tel(c.tel);
  const nat = !!N; q('.recomo').innerHTML = modo === 'sola' ? 'En este teléfono, la app manda los SMS sola.' : nat ? `${esc(porque)} ${/permiso/.test(porque) ? 'Sin él, se abren los mensajes del teléfono y hay que pulsar «Enviar».' : 'Úsalo desde un teléfono.'}` : MOVIL ? `${esc(porque)} En la web se abren los mensajes del teléfono con el texto puesto y <b>hay que pulsar «Enviar»</b>. Para que salga solo hace falta la app de Android.` : 'Este aparato no puede mandar SMS. Ponlo en el teléfono que llevas al volar. Para que el aviso salga solo hace falta la app de Android.'; q('.recomo').classList.toggle('ojo', modo !== 'sola');
  q('.resi').innerHTML = `${/permiso/.test(porque) ? '<button type="button" class="rsotro" data-re="permiso" title="Android te pregunta si la app puede mandar SMS">Dar permiso para mandar SMS</button>' : ''}${activo() ? '<button type="button" class="rsotro" data-re="sos" title="Abrir la ventana de emergencia, también sin estar volando">Abrir la ventana de emergencia</button>' : ''}`;
}
async function enciende() { if (!listo()) return; const v = !lee().on; if (!guarda({on: v})) return; log(`botón SOS: ${v ? 'puesto' : 'quitado'}`); if (v) await mira(true); estado(); }
async function prueba() {
  const e = dlg.querySelector('.repru'), t = texto('prueba'); await mira(true); estado(); if (modo !== 'sola') { if (MOVIL) location.href = enlace(t); e.textContent = MOVIL ? 'Pulsa «Enviar» en los mensajes del teléfono.' : 'Este aparato no puede mandar SMS.'; return; }
  e.textContent = 'Enviando…'; const C = contactos(), r = await Promise.all(C.map(c => uno(c, t))); e.innerHTML = C.map((c, i) => `${esc(c.n || telBien(c.tel))}: ${r[i] ? `no ha salido (${esc(r[i])})` : 'enviado'}`).join('<br>') + '<br>Pregúntales si les ha llegado.'; log(`prueba: ${r.filter(x => !x).length} de ${C.length}`);
}

const fila = () => ({t: 'Búsqueda y rescate', d: al ? 'Aviso en marcha' : activo() ? 'Puesto: botón SOS en el Vuelo' : 'Avisar a tus contactos por SMS si tienes una emergencia', ic: 'sos', hace: () => al ? emergencia() : ajustes()});
window.CV.rescate = {paso, abre: emergencia, retoma, ajustes, fila, texto, tel, centros, get activo() { return activo(); }, get alerta() { return al; }};
{ const va = () => setTimeout(() => retoma().catch(e => log(`no se ha podido retomar la alerta: ${e.message}`, 2)), 1500); document.readyState === 'complete' ? va() : addEventListener('load', va); }
}
