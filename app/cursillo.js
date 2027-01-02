{
// El cursillo: lo básico de la app, aprendido haciéndolo. Una tarjeta pequeña dice qué tocar, lo toca el piloto en la app de verdad, y al verlo hecho pasa sola a lo siguiente.
// - Sale solo cada vez que se abre la app, salvo que se marque «No volver a mostrarme esto» (orden de Agustín, 27/12/2026). Está siempre en Menú → «Cursillos», y ahí se vuelve a desmarcar.
// - Un paso: t (qué hacer), d (por qué o cómo), el() (dónde: se rodea con un aro), ok() (¿hecho?; sin ok, se pasa con «Siguiente»), haz() (lo que hace «Hazlo por mí»; boton: otro nombre
//   para ese botón; larga: tarda; si es un número mayor, los milisegundos que se le dan), evita() (lo que la tarjeta no debe tapar) y si() (solo si se cumple). ini() se ejecuta al empezar el paso. Un paso que ya está hecho al llegar, se salta.
// - Cada parte de la app tiene además el suyo (cursillos.js). Se ofrece al abrir esa parte, una vez por arranque, hasta que se marca «No volver a mostrarme esto»: se recuerda por separado.
//   Para volver a él sin salir de donde estás: el 🎓 de la cabecera de su ventana, o «?» → «Cursillo de esto». Ahí mismo se desmarca la casilla.
// - No bloquea nada: el resto de la app sigue funcionando. Si el piloto se va por otro lado, el aro vuelve a donde toca en cuanto puede.
// - La ruta de práctica no se queda: si había una activa o una preparada, se apartan (también en el aparato, por si se cierra la app a medias) y se devuelven al acabar.
const CV = () => window.CV, $ = (s, d = document) => d.querySelector(s), $$ = (s, d = document) => [...d.querySelectorAll(s)], K = 'pistalibre-cursillo', KA = 'pistalibre-cursillo-aparte';
const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.checkVisibility ? e.checkVisibility({visibilityProperty: true}) : true); };
const despeja = () => { if (!ve('.v2crea')) CV().cajon?.cierra(); };      // (con el teléfono de pie, un cajón abierto quita el botón de la ruta)
const ve = s => $$(s).find(vis) || null, fila = t => $$('dialog[open] .hfila, .v2caj .cajfilas .hfila').find(b => vis(b) && b.textContent.includes(t)) || null, dedo = matchMedia('(pointer: coarse)').matches;
const modo = () => CV().modos.modo, H = () => CV().ruta.h, rec = () => CV().ruta.con('rec', () => CV().ruta.pts.length), abierta = () => !!$('dialog[open]'), cierraDlg = () => { for (const d of $$('dialog[open]')) d.close(); }, bCapas = () => ve('.v2lg[data-l=capas]'), xCaj = () => ve('.v2caj .cajcab .v2x'), conCaj = () => !!CV().cajon?.abierta;
const A = () => CV().byId.LERM, B = () => CV().byId['ES-0136'];      // Robledillo y Sigüenza: 30 millas
const pon = o => { try { localStorage.setItem(K, JSON.stringify({...lee(), ...o})); } catch { /* sin almacenamiento: se volverá a ofrecer */ } }, lee = () => { try { const o = JSON.parse(localStorage.getItem(K)) || {}; if (o.hechos) for (const [n, k] of ['buscar', 'ruta', 'sim', 'aire'].entries()) if (o.hechos[n]) { o.hechos[k] = 1; delete o.hechos[n]; } return o; } catch { return {}; } };      // (hasta la v2.68 las partes se apuntaban por su número)
let toq = null; addEventListener('click', e => { toq = {e: e.target, t: Date.now()}; }, true);
const toque = s => !!toq && toq.t > t0 && !!toq.e.closest?.(s);      // ¿se ha tocado esto desde que empezó el paso?

// dónde cae un campo en la pantalla, y si está a la vista (sin la lista ni la barra de arriba encima)
const enMapa = p => { const c = $('#map').getBoundingClientRect(), q = CV().map.latLngToContainerPoint([p.lat, p.lon]), x = c.left + q.x, y = c.top + q.y; return {left: x - 26, top: y - 26, right: x + 26, bottom: y + 26, width: 52, height: 52, x, y}; };
const seVe = p => { const q = enMapa(p), c = $('#map').getBoundingClientRect(); if (q.x < c.left + 20 || q.x > c.right - 20 || q.y < c.top + 20 || q.y > c.bottom - 20) return false; const e = document.elementsFromPoint(q.x, q.y).find(e => !e.closest('.cursillo, .curaro')); return !!e?.closest('#map') && !e.closest('.leaflet-control, .tpanel, .v2caj, .v2leng, button'); };
const punto = p => ({getBoundingClientRect: () => enMapa(p), mapa: true});
// los dos campos a la vista, en el hueco que deja la ventana de la ruta (al lado si hay sitio; si no, encima o debajo)
const encuadra = () => {
  const c = $('#map').getBoundingClientRect(), w = ve('.rpanel')?.getBoundingClientRect(), P = [60, 60, 70, 60];      // izquierda, arriba, derecha, abajo
  if (w) { if (w.left - c.left > c.width * .5) P[2] = c.right - w.left + 40; else if (w.top - c.top > c.height * .5) P[3] = c.bottom - w.top + 30; else P[1] = w.bottom - c.top + 30; }
  CV().map.fitBounds([[A().lat, A().lon], [B().lat, B().lon]], {paddingTopLeft: [P[0], P[1]], paddingBottomRight: [P[2], P[3]], animate: true, maxZoom: 10});
};
const larga = dedo ? 'Mantén el dedo encima' : 'Mantén pulsado el ratón encima';

// ---------- la ruta de práctica no toca las del piloto ----------
const foto = k => CV().ruta.con(k, () => CV().ruta.pts.length > 1 ? {...CV().ruta.foto(), n: CV().ruta.guardada() || CV().ruta.foto().n} : null);
function aparta() {
  if (localStorage.getItem(KA)) return; const a = foto('act'), r = foto('rec'); if (CV().routeMode) $('.rbtn')?.click();
  localStorage.setItem(KA, JSON.stringify({a, r})); if (a) { H().vaciaRec(); CV().rutaCtl.activar(false); } H().vaciaRec();
}
// la de práctica que se quedó volando (#48): al acabar ese vuelo se quita, si el piloto no la ha cambiado; si la ha cambiado, ya es suya
const huella = () => JSON.stringify(['act', 'rec'].map(k => foto(k)?.ids || null));
let vigia = 0;
function vigilaFin() {
  clearInterval(vigia); vigia = setInterval(() => { if (CV().simEstado?.()) return; clearInterval(vigia); vigia = 0; devuelve(); }, 2000);
}
async function devuelve() {
  const t = localStorage.getItem(KA); if (!t) return; const {a, r, practica} = JSON.parse(t);
  if (practica && huella() !== practica) { localStorage.removeItem(KA); return CV().log?.('cursillo', 'la ruta de práctica ha cambiado: se queda la del piloto'); }
  if (CV().routeMode) $('.rbtn')?.click();
  if (H().hayAct) { H().vaciaRec(); CV().rutaCtl.activar(false); } H().vaciaRec(); if (a && await CV().ruta.cargaAct(a) && CV().simTomas?.()) CV().rutaCtl.nueva(true); if (r) await CV().ruta.carga(r); localStorage.removeItem(KA);
}
const deSerie = () => { aparta(); if (rec() < 2 && !H().hayAct) CV().ruta.prepara([A(), B()], [4500]); };

// ---------- los pasos ----------
const CAPS = [
  {k: 'buscar', t: 'Buscar un campo', d: 'La lista, la ficha y las capas', p: [
    {t: 'Escribe «Robledillo» en el buscador.', d: 'Vale el nombre, el pueblo o el indicativo. La lista se queda solo con lo que coincide.', ini: () => { if (modo() !== 'mapa') CV().modos.ir('mapa'); if (CV().routeMode) $('.rbtn')?.click(); if (ve('#detail .back')) ve('#detail .back').click(); if (!vis($('#q'))) CV().cajon?.abre?.('campos'); }, el: () => $('#q').closest('.search') || $('#q'), ok: () => !!ve('#list button[data-id="LERM"]') && /roble|lerm/i.test($('#q').value), haz: () => { const q = $('#q'); q.value = 'robledillo'; q.dispatchEvent(new Event('input', {bubbles: true})); }},
    {t: 'Toca el campo en la lista.', d: 'Se abre su ficha y el mapa va hasta allí.', el: () => ve('#list button[data-id="LERM"]'), ok: () => !!ve('#detail .back'), haz: () => CV().muestraCampo('LERM'), ini: () => document.activeElement?.blur?.()},
    {t: 'Esta es la ficha. Bájala y mírala.', d: 'La pista a escala, las frecuencias, el combustible, el tiempo y las cámaras, si las hay.', el: () => ve('#detail')},
    {t: 'Ciérrala con la ✕.', el: () => ve('#detail .back'), ok: () => !ve('#detail .back'), haz: () => ve('#detail .back')?.click()},
    {t: 'Abre las capas: la lengüeta «Capas», a la derecha.', d: 'Es lo que se pinta encima del mapa.', el: bCapas, ok: () => !!fila('Espacios aéreos'), haz: () => CV().cajon.abre('capas')},
    {t: 'Enciende «Espacios aéreos».', d: 'Son las zonas en las que hay que hablar, pedir permiso o no entrar.', el: () => fila('Espacios aéreos'), ok: () => fila('Espacios aéreos')?.getAttribute('aria-pressed') === 'true' || (!abierta() && !conCaj()), haz: () => fila('Espacios aéreos')?.click()},
    {t: 'Recoge la lengüeta y míralos en el mapa.', el: xCaj, ok: () => !conCaj(), haz: () => CV().cajon.cierra()}]},
  {k: 'ruta', t: 'Hacer una ruta', d: 'Tocando los campos en el mapa', p: [
    {t: `Mueve el mapa y cambia el zoom ${dedo ? 'con los dedos' : 'con la rueda o con + y −'} hasta ver Robledillo y Sigüenza.`, d: 'Son la salida y la llegada de una ruta de práctica. Si no los encuentras, pulsa «Hazlo por mí».', ini: () => { if (modo() !== 'mapa') CV().modos.ir('mapa'); aparta(); if (ve('#detail .back')) ve('#detail .back').click(); const q = $('#q'); if (q.value) { q.value = ''; q.dispatchEvent(new Event('input', {bubbles: true})); } }, ok: () => seVe(A()) && seVe(B()) && CV().map.getZoom() >= 8, haz: encuadra},
    {t: 'Pulsa «Crear ruta».', ini: despeja, el: () => ve('.v2crea') || ve('.v2caj .cajcab .v2x'), ok: () => !!CV().routeMode, haz: () => CV().modos.crearRuta()},
    {t: `${larga} de Robledillo.`, d: 'Medio segundo, hasta que vibre o salga el punto 1. Un toque rápido no hace nada, para que no marques sin querer.', ini: () => setTimeout(() => { if (!seVe(A()) || !seVe(B())) encuadra(); }, 500), el: () => punto(A()), ok: () => rec() >= 1, haz: () => CV().ruta.con('rec', () => CV().ruta.edita([A()], []))},
    {t: 'Ahora, Sigüenza.', d: 'Igual: mantenlo pulsado. Podrías seguir con más puntos, en orden.', el: () => punto(B()), ok: () => rec() >= 2, haz: () => CV().ruta.con('rec', () => CV().ruta.edita([...CV().ruta.pts, B()], [4500]))},
    {t: 'Ya tienes ruta. Pulsa «Editando ruta» para terminar.', d: 'En su ventana están la distancia, el rumbo, el tiempo y el combustible de cada tramo.', ini: despeja, el: () => ve('.v2crea.on') || ve('.v2caj .cajcab .v2x'), ok: () => !CV().routeMode, haz: () => $('.rbtn')?.click()},
    {t: 'Así queda: azul, preparada.', d: 'La azul es la que preparas. Cuando la sigues pasa a ser la activa, en naranja fosforito, y esa no se cambia por accidente.', el: () => ve('.rbar')}]},
  {k: 'sim', t: 'Volarla en el simulador', d: 'Lo mismo que en el avión, sentado en casa', p: [
    {t: 'Toca el logo, arriba a la izquierda, y elige «Simulador».', d: 'El avión aparece ya volando, en la salida de tu ruta.', ini: () => { if (!CV().simEstado?.()) deSerie(); }, el: () => ve('dialog.v2hoja[open] [data-o=sim]') || ve('.v2logo'), ok: () => modo() === 'sim', haz: () => CV().modos.ir('sim')},
    {t: 'Activa la ruta.', d: 'Hasta que la activas, la app no la sigue.', el: () => ve('.v2nav .act'), ok: () => H().hayAct || !!ve('dialog[open] [data-x=si]'), haz: () => ve('.v2nav .act')?.click()},
    {t: 'Elige empezar en el punto de partida.', el: () => ve('dialog[open] [data-x=si]'), ok: () => H().hayAct, haz: () => ve('dialog[open] [data-x=si]')?.click()},
    {t: 'Abre «Piloto».', d: 'Ahí eliges quién lleva el avión.', el: () => ve('.v2dock [data-d=ap]'), ok: () => !!ve('.pilotwin [data-p=auto]'), haz: () => CV().aipilot.abre()},
    () => CV().aipilot.modo === 'auto' ? {t: 'Ya está puesto «Vuelo automático».', d: 'Hace toda la ruta solo. Otro día prueba «Tú, a mano», que te da la palanca y los gases.', el: () => ve('.pilotwin [data-p=auto]')}
      : {t: 'Elige «Vuelo automático».', d: 'Hace toda la ruta solo. «Tú, a mano» te da la palanca y los gases.', el: () => ve('.pilotwin [data-p=auto]'), ok: () => CV().aipilot.modo === 'auto', haz: () => ve('.pilotwin [data-p=auto]')?.click()},
    {t: 'Está en la cabecera de la pista. Pulsa «Despegar».', ini: () => ve('.pilotwin .tcerrar')?.click(), el: () => ve('.swdesp') || ve('.v2dock [data-d=mas]'), ok: () => !CV().simEstado()?.suelo || !!ve('.listawin .lcok, .listawin .lcap'), haz: () => CV().simDespega()},
    {t: 'Primero, la lista de chequeo.', d: 'Lee cada punto y pulsa «Comprobado». Si algo no está bien, lo dice y te deja arreglarlo. Al acabarla, despega.', el: () => ve('.listawin .lcap') || ve('.listawin .lcok'), ok: () => !CV().simEstado()?.suelo, haz: async () => { for (let k = 0; k < 30 && el && CV().simEstado()?.suelo; k++) { (ve('.listawin .lcap') || ve('.listawin .lcok'))?.click(); await new Promise(r => setTimeout(r, 130)); } }},
    {t: 'Ya vuela solo hacia Sigüenza.', d: 'Arriba, el punto al que vas, a cuánto y con qué rumbo. En medio, lo que verías y los instrumentos. Y el mapa, con el avión en su sitio.', ini: () => ve('.pilotwin .tcerrar')?.click(), el: () => ve('.v2nav')},
    {t: 'Abre el menú del simulador: pulsa «Más».', d: 'Aquí están la hora, el viento, el combustible, las listas de chequeo y todo lo demás del vuelo.', el: () => ve('.v2dock [data-d=mas]'), ok: () => !!fila('Terminar el vuelo'), haz: () => ve('.v2dock [data-d=mas]')?.click()},
    {t: 'Arriba del todo: «Terminar el vuelo».', d: 'Si solo quieres mirar algo, vuelve al mapa sin terminarlo: el avión te espera en pausa.', el: () => ve('dialog.finsim[open] [data-f="0"]') || fila('Terminar el vuelo'), ok: () => modo() !== 'sim', haz: () => CV().finSim.acaba()}]},
  {k: 'aire', t: 'Tu avión y pedir ayuda', d: 'Los Ajustes y el «?»', p: [
    {t: 'Abre el menú: toca el logo, arriba a la izquierda.', ini: () => { if (modo() !== 'mapa') CV().modos.ir('mapa'); }, el: () => ve('.v2logo'), ok: () => !!fila('Ajustes'), haz: () => ve('.v2logo')?.click()},
    {t: 'Entra en «Ajustes».', el: () => fila('Ajustes'), ok: () => !!CV().ajustes.on, haz: () => CV().ajustes.abre()},
    {t: 'Toca «Mi avión».', d: 'De tu avión salen las velocidades, el consumo y hasta dónde llegas sin motor.', ini: () => ve('.ajdlg [data-ap=avion]')?.scrollIntoView({block: 'nearest', inline: 'center'}), el: () => ve('.ajdlg [data-ap=avion]'), ok: () => CV().ajustes.apartado === 'avion' || !CV().ajustes.on, haz: () => CV().ajustes.abre('avion')},
    {t: 'Elige el tuyo y cierra los Ajustes.', d: 'Si no está, deja el más parecido.', el: () => ve('dialog.ajdlg[open] .v2x'), ok: () => !CV().ajustes.on, haz: cierraDlg},
    {t: 'Pulsa el «?».', d: 'Los botones se iluminan: tocas uno y te dice qué hace, sin hacerlo.', ini: cierraDlg, el: () => ve('.v2ayu'), ok: () => CV().ayuda.on, haz: () => CV().ayuda.empieza()},
    {t: 'Toca el botón que quieras. Para salir, la ✕ amarilla.', el: () => ve('.v2ayu.sal'), ok: () => !CV().ayuda.on, haz: () => CV().ayuda.acaba()}]},
];

// ---------- la tarjeta y el aro ----------
let haciendo = 0, act = null, traida = null, el = null, aro = null,      // act: el paso de ahora (los que son función se deciden al llegar)
  cap = -1, ofer = -1, i = 0, reloj = 0, pasa = 0, avisa0 = null, t0 = 0, ult = '';
const dentro = () => $$('dialog[open]').filter(d => d.matches(':modal')).at(-1) || document.body;
function crea() {
  if (el) return; el = document.createElement('div'); el.className = 'cursillo nodrag'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cursillo'); aro = document.createElement('div'); aro.className = 'curaro'; aro.setAttribute('aria-hidden', 'true');
  for (const t of ['click', 'pointerdown', 'mousedown', 'touchstart', 'dblclick', 'wheel', 'keydown']) el.addEventListener(t, e => e.stopPropagation(), {passive: true});      // (dentro de una ventana, sus toques no son para ella)
  el.addEventListener('click', e => { const a = e.target.closest('[data-cu]')?.dataset; if (a) hace(a.cu, +a.n); });
  el.addEventListener('change', e => { const c = e.target.closest('.cunun,.cuvoz')?.dataset.de; if (!c) return; if (c === 'voz') return CV().voz?.ponOir('cursillo', e.target.checked); const v = e.target.checked, no = {...lee().no}; if (v) no[c] = 1; else delete no[c]; pon(c === 'app' ? {nunca: v ? 1 : 0} : {no});
    if ((c === 'app' ? !!lee().nunca : !!lee().no?.[c]) !== v) { e.target.checked = !v; return CV().toast('No se ha podido guardar en este aparato.', 5000); }
    CV().toast(c === 'app' ? v ? 'No volverá a salir solo. Está en Menú → «Cursillos».' : 'Saldrá cada vez que abras la app.' : c === 'mod' ? v ? 'No se ofrecerán solos. Siguen aquí y en el 🎓 de cada ventana.' : 'Se ofrecerán al abrir cada parte.' : v ? `No volverá a salir solo. ${CAPS[ofer]?.cab ? 'Está en el 🎓 de su ventana' : 'Está en el «?»'} y en «Cursillos».` : 'Volverá a salir al abrir esta parte.', 4500); CV().log?.('cursillo', `${c}: ${v ? 'no volver a mostrarlo' : 'que salga solo'}`); });
  arrastra(el, (x, y) => { sitioM = {x, y}; CV().log?.('cursillo', 'tarjeta movida'); }, () => { sitioM = null; ult = ''; if (cap >= 0) mira(); else centro(); });
  document.body.append(aro, el);
}
// se arrastra por su cabecera (Agustín, 31/12/2026: tapaba lo que explicaba) y se queda donde la dejes mientras dure. Si ahí tapa lo que hay que tocar en un paso, ese paso la aparta. Doble toque: vuelve a ponerse sola
let sitioM = null, tapC = 0;
const pinza = (n, x, y) => { n.style.left = `${Math.max(4, Math.min(innerWidth - n.offsetWidth - 4, x))}px`; n.style.top = `${Math.max(4, Math.min(innerHeight - n.offsetHeight - 4, y))}px`; };
function arrastra(n, alSoltar, alDoble) {
  n.addEventListener('pointerdown', e => {
    if (e.button > 0 || !e.target.closest('.cucab') || e.target.closest('button')) return; e.preventDefault(); const r = n.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; let mov = false; n._arr = true; n.style.transition = 'none';
    try { n.setPointerCapture(e.pointerId); } catch { /* el puntero ya se ha ido */ }
    const mv = v => { if (v.pointerId !== e.pointerId || !mov && Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 5) return; mov = true; n.classList.add('cogida'); n.style.right = n.style.bottom = 'auto'; n.style.transform = n.style.translate = 'none'; pinza(n, v.clientX - dx, v.clientY - dy); };
    const up = v => { if (v.pointerId !== e.pointerId) return; for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) n.removeEventListener(t, f); n._arr = false; n.style.transition = ''; n.classList.remove('cogida'); if (mov) { const q = n.getBoundingClientRect(); return alSoltar(q.left, q.top); } if (Date.now() - tapC < 350) { tapC = 0; alDoble(); } else tapC = Date.now(); };
    for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) n.addEventListener(t, f);
  });
}
function quita() { calla(); sitioM = null; if (cap >= 0) CAPS[cap]?.deja?.(); clearInterval(reloj); reloj = 0; el?.remove(); aro?.remove(); el = aro = null; cap = ofer = -1; hueco = Date.now(); if (avisa0) { window.Carteles.avisa = avisa0; avisa0 = null; } }
// ---------- de viva voz (Agustín, 31/12/2026: «no basta con que esté escrito, tienen que oírse») ----------
// Cada tarjeta se lee al salir; su 🔊 la repite, y si la voz está quitada, la pone. Se quita en la lista de cursillos o en «Qué se oye». La lección en el aire (leccion.js) usa lo mismo
let dicho = '';
const oye = () => !!CV().voz?.oye('cursillo');
function paraVoz(h) {
  const t = new DOMParser().parseFromString(String(h), 'text/html').body.textContent;
  return t.replace(/«\?»/g, 'el signo de interrogación').replace(/✕/g, 'aspa').replace(/⇄/g, 'las dos flechas').replace(/\+ y −/g, 'más y menos').replace(/\p{Extended_Pictographic}\uFE0F?/gu, ' ').replace(/[«»“”"‹›▶⏹⌖⤢]/g, ' ').replace(/→/g, ' a ').replace(/×\s?(\d)/g, 'por $1')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/ft\/min/g, 'pies por minuto').replace(/km\/h/g, 'kilómetros por hora').replace(/(\d) ?ft\b/g, '$1 pies').replace(/(\d) ?kt\b/g, '$1 nudos').replace(/(\d) ?NM\b/g, '$1 millas').replace(/(\d) ?°/g, '$1 grados').replace(/(\d) ?hPa\b/g, '$1 hectopascales')
    .replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
}
function habla(...h) { dicho = h.filter(Boolean).map(paraVoz).map(x => /[.!?…:]$/.test(x) ? x : x + '.').join(' '); CV().voz?.calla('cursillo'); if (dicho && oye()) CV().voz.di(dicho, {tipo: 'cursillo', sinSub: true}); }
const calla = () => { dicho = ''; CV().voz?.calla('cursillo'); };
const cara = b => { if (!b) return; const v = oye(); b.textContent = v ? '🔊' : '🔇'; b.title = v ? 'Volver a oírlo' : 'Está sin voz: tócalo para oírlo'; b.setAttribute('aria-label', b.title); };
function repite(b) { if (!oye()) CV().voz?.ponOir('cursillo', true); cara(b); const t = dicho; CV().voz?.calla('cursillo'); if (t) CV().voz?.di(t, {tipo: 'cursillo', sinSub: true}); }
const altavoz = at => { const v = oye(), t = v ? 'Volver a oírlo' : 'Está sin voz: tócalo para oírlo'; return `<button type="button" ${at} class="cuoi" title="${t}" aria-label="${t}">${v ? '🔊' : '🔇'}</button>`; };
const boton = (k, t, d, cls = '', n = '') => `<button type="button" data-cu="${k}"${n !== '' ? ` data-n="${n}"` : ''} class="${cls}" title="${d}">${t}</button>`;
function pinta() {
  const C = CAPS[cap], p = act; el.classList.remove('indice', 'bien', 'oferta'); ult = '';
  el.innerHTML = `<div class="cucab"><small>🎓 ${C.t} · ${i + 1} de ${C.p.length}</small>${altavoz('data-cu="oir"')}${boton('salir', '✕', 'Salir del cursillo', 'cux')}</div><div class="cubar"><i style="width:${Math.round(i / C.p.length * 100)}%"></i></div><p class="cut" aria-live="polite">${p.t}</p>${p.d ? `<p class="cud">${p.d}</p>` : ''}<div class="cupie">${p.ok && p.haz ? boton('haz', p.boton || 'Hazlo por mí', 'La app hace este paso y seguimos', p.boton ? 'si' : '') : boton('sigue', 'Siguiente', 'Ir al paso siguiente', 'si')}</div>`;
}
function paso(n) {
  const C = CAPS[cap]; let p; for (i = n; ; i++) { if (i >= C.p.length) return acabaCap(); p = typeof C.p[i] === 'function' ? C.p[i]() : C.p[i]; if (p.si && !p.si()) continue; p.mide?.(); if (!(i && p.ok?.())) break; }      // (mide: lo que hay al llegar, para saber después si ha cambiado)
  act = p; haciendo = 0; t0 = Date.now(); p.ini?.(); pasa = 0; pinta(); habla(p.t, p.d); mira(); CV().log?.('cursillo', `${C.t}: ${i + 1}`);
}
function mira() {
  if (!el || cap < 0) return; const D = dentro(); if (el.parentElement !== D) D.append(aro, el);      // (dentro de la ventana que haya abierta: lo de fuera no se puede tocar)
  const p = act; if (p?.ok?.() && !pasa && Date.now() - t0 > 300) { pasa = 1; el.classList.add('bien'); aro.hidden = true; const v = [cap, i]; setTimeout(() => { if (el && v[0] === cap && v[1] === i) paso(i + 1); }, 550); return; }
  if (pasa) return; coloca(p?.el?.());
}
// el aro, donde toca; la tarjeta, en el sitio en el que menos tape: primero lejos de lo que hay que tocar
function coloca(q) {
  // (lo que se ve: dentro de una ventana, lo que queda entre su cabecera y su borde de abajo; lo demás está pasado y no se puede tocar)
  const V0 = q?.closest?.('dialog[open]') || null, vC = V0?.querySelector(':scope > .hcab'), vA = V0 && !vC?.contains(q) ? Math.max(vC?.getBoundingClientRect().bottom ?? 0, V0.getBoundingClientRect().top) - 4 : 4, vB = V0 ? Math.min(V0.getBoundingClientRect().bottom + 4, innerHeight - 4) : innerHeight - 4;
  let r = q?.getBoundingClientRect(); if (r && !q.mapa && traida !== act && r.height < innerHeight * .6 && (r.top < vA || r.bottom > vB)) { traida = act; q.scrollIntoView({block: 'center', inline: 'nearest'}); r = q.getBoundingClientRect(); }      // (si queda fuera de la vista, se trae una vez)
  if (r && !q.mapa) { const l = Math.max(r.left, 8), t = Math.max(r.top, 8), d = Math.min(r.right, innerWidth - 8), a = Math.min(r.bottom, innerHeight - 8); r = d - l > 4 && a - t > 4 ? {left: l, top: t, right: d, bottom: a, width: d - l, height: a - t} : null; }
  const g = r && r.width > innerWidth * .8 && r.height > innerHeight * .45, W = innerWidth, V = innerHeight; aro.hidden = !r || g;
  if (r && !g) Object.assign(aro.style, {left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px`}); aro.classList.toggle('redondo', !!q?.mapa); aro.classList.toggle('claro', !!q?.mapa);
  if (el._arr) return;
  const w = el.offsetWidth, h = el.offsetHeight, m = 12, arr = 78, aba = W < 900 && V > 500 ? 92 : 14, X = [(W - w) / 2, m, W - w - m], S = [];
  for (const [y, c] of [[V - h - aba, 0], [arr, 1], [(V - h) / 2, 3]]) for (const [k, x] of X.entries()) S.push({x, y, c: c + (k ? 2 : 0)});
  const ev = cap >= 0 && act?.evita?.()?.getBoundingClientRect(); const pts = CAPS[cap]?.k === 'ruta' && CV().map ? [enMapa(A()), enMapa(B())] : [], tapa = (s, z, f) => Math.max(0, Math.min(s.x + w, z.right + f) - Math.max(s.x, z.left - f)) * Math.max(0, Math.min(s.y + h, z.bottom + f) - Math.max(s.y, z.top - f));
  const D = el.parentElement === document.body ? null : el.parentElement.getBoundingClientRect(), nota = s => (D ? tapa(s, D, 0) * .1 : 0) + (r && !g ? tapa(s, r, 14) : 0) * 10 + pts.reduce((t, z) => t + tapa(s, z, 6), 0) * 5 + (ev ? tapa(s, ev, 0) * 4 : 0) + (g ? s.c && s.y !== S[0].y ? 1 : 0 : 0) + s.c * 40; const ya = ult && S.find(s => s.x + ',' + s.y === ult), b = S.reduce((a, s) => nota(s) < nota(a) ? s : a), f = ya && nota(ya) <= nota(b) + 400 ? ya : b;
  if (sitioM) { const s = {x: Math.max(4, Math.min(W - w - 4, sitioM.x)), y: Math.max(4, Math.min(V - h - 4, sitioM.y))}; if (!(r && !g && tapa(s, r, 4) > 0)) { ult = ''; el.style.left = `${s.x}px`; el.style.top = `${s.y}px`; return; } }
  ult = f.x + ',' + f.y; el.style.left = `${Math.max(m, f.x)}px`; el.style.top = `${Math.max(8, f.y)}px`;
}
function acabaCap() {
  const C = CAPS[cap]; pon({hechos: {...lee().hechos, [C.k]: 1}, visto: 1}); C.fin?.(); C.deja?.(); if (C.g === 'mod') return finMod(C);
  const L = de('app'), n = L.find(k => !lee().hechos[CAPS[k].k] && k > cap); if (n != null) return indice(`Hecho: ${C.t.toLowerCase()}.`, n); fin();
}
const de = g => CAPS.flatMap((c, k) => (c.g || 'app') === g ? [k] : []);
const casilla = (c, t, d) => `<label class="cunun" data-de="${c}" title="${d}"><input type="checkbox"${(c === 'app' ? lee().nunca : lee().no?.[c]) ? ' checked' : ''}> ${t}</label>`;
// al acabar la de una parte, se sigue donde se estaba
function finMod(C) {
  cap = -1; ofer = CAPS.indexOf(C); aro.hidden = true; el.classList.remove('bien', 'indice'); el.classList.add('oferta'); ult = '';
  el.innerHTML = `<div class="cucab"><b>Hecho: ${C.t}</b>${altavoz('data-cu="oir"')}${boton('salir', '✕', 'Cerrar', 'cux')}</div><p class="cud">${C.cab ? 'Para repetirlo, el 🎓 de su ventana.' : 'Para repetirlo, «?» → «Cursillo de esto».'}</p>${casilla(C.k, 'No volver a mostrarme esto', 'Marcada, este cursillo no se ofrece solo')}<div class="cupie">${boton('mod', 'Otro cursillo', 'Ver los demás')}${boton('salir', 'Seguir', 'Cerrar y seguir donde estabas', 'si')}</div>`; habla(`Hecho: ${C.t}.`, C.cab ? 'Para repetirlo, toca el birrete de su ventana.' : ''); coloca(sitioDe(C));
}
// la oferta: sale al abrir una parte de la app (o con su 🎓), sin tapar lo que se acaba de abrir ni parar nada
function oferta(k, mano) {
  const C = CAPS[k]; crea(); cap = -1; ofer = k; ofrecida = mano ? 0 : 1; el.classList.remove('bien', 'indice'); el.classList.add('oferta'); ult = ''; aro.hidden = true; const D = dentro(); if (el.parentElement !== D) D.append(aro, el);
  el.innerHTML = `<div class="cucab"><b>🎓 ${C.t}</b>${boton('salir', '✕', 'Ahora no', 'cux')}</div><p class="cud">${C.d}. Un cursillo corto, haciéndolo tú.</p>${casilla(C.k, 'No volver a mostrarme esto', `Marcada, no se ofrece solo. Sigue en ${C.cab ? 'el 🎓 de su ventana' : 'el «?»'} y en Menú → «Cursillos»`)}<div class="cupie">${boton('salir', 'Ahora no', 'Cerrar. Vuelve a salir la próxima vez')}${boton('cap', 'Enséñame', 'Empezar el cursillo', 'si', k)}</div>`; coloca(sitioDe(C)); CV().log?.('cursillo', `${C.k}: ${mano ? 'pedido' : 'ofrecido'}`);
}
const sitioDe = C => { const v = C.ve?.(); return v?.getBoundingClientRect ? v : C.cab ? ve(C.cab)?.parentElement : null; };
function fin() {
  cap = ofer = -1; aro.hidden = true; devuelve(); el.classList.remove('bien', 'oferta'); el.classList.add('indice');
  el.innerHTML = `<div class="cucab"><b>Ya sabes lo básico</b>${altavoz('data-cu="oir"')}${boton('salir', '✕', 'Cerrar', 'cux')}</div><p class="cud">La ruta de práctica se ha quitado${localStorage.getItem(KA) ? ' y las tuyas vuelven a estar como estaban' : ''}. Lo demás te lo cuenta el «?» de cada ventana, y el manual está en el menú. Cada parte tiene además su cursillo. Esta app es educativa: no es una herramienta para el vuelo real.</p><div class="cupie">${boton('indice', 'Repetir algo', 'Elegir otra parte del cursillo')}${boton('mod', 'Por partes', 'Auto-Pilot, Maverick, despegar, listas…')}${boton('salir', 'A volar', 'Cerrar el cursillo', 'si')}</div>`; habla('Ya sabes lo básico.', el.querySelector('.cud').innerHTML); centro();
}
const centro = () => { if (el._arr) return; const D = dentro(); if (el.parentElement !== D) D.append(aro, el); el.style.left = `${Math.max(10, (innerWidth - el.offsetWidth) / 2)}px`; el.style.top = `${Math.max(10, (innerHeight - el.offsetHeight) / 2)}px`; };
function indice(t = '', sig = -1, g = 'app') {
  crea(); calla(); cap = ofer = -1; aro.hidden = true; const h = lee().hechos || {}, L = de(g), M = g === 'mod'; el.classList.remove('bien', 'oferta'); el.classList.add('indice'); if (sig < 0) sig = L.find(k => !h[CAPS[k].k]) ?? L[0];
  el.innerHTML = `<div class="cucab"><b>${t || (M ? 'Por partes' : 'Para empezar')}</b>${boton('salir', '✕', 'Salir del cursillo', 'cux')}</div><p class="cud">${M ? 'Se ofrecen solos al abrir cada parte. También puedes hacerlos ahora.' : 'Lo haces tú, paso a paso, en la app de verdad. No se rompe nada.'}</p><div class="culis">${L.map((k, n) => { const c = CAPS[k]; return boton('cap', `<i>${h[c.k] ? '✓' : n + 1}</i><span><b>${c.t}</b><small>${c.d}</small></span>`, c.t, k === sig ? 'si' : '', k); }).join('')}</div>${M ? boton('indice', '‹ Para empezar', 'Los cursillos de lo básico', 'cuotro') : boton('mod', 'Por partes: despegar, Auto-Pilot, Maverick… ›', 'Un cursillo para cada parte de la app', 'cuotro')}<label class="cuvoz" data-de="voz" title="Cada paso, leído en voz alta. El altavoz de la tarjeta lo repite"><input type="checkbox"${oye() ? ' checked' : ''}> Leerlos en voz alta</label>${M ? casilla('mod', 'No ofrecérmelos solos', 'Marcada, ninguno sale solo al abrir su parte') : casilla('app', 'No volver a mostrarme esto al abrir la app', 'Marcada, el cursillo no sale al abrir la app. Sigue en Menú')}`; centro();
}
async function empieza(k) {
  if (typeof k === 'string') k = CAPS.findIndex(c => c.k === k); const C = CAPS[k]; if (!C) return;
  if (CV().modos.modo === 'vuelo' || CV().vueloEstado?.()?.real) return CV().toast('En vuelo real, no. Los cursillos te esperan en Menú cuando acabes.', 5000);
  if (!avisa0) { avisa0 = window.Carteles.avisa; window.Carteles.avisa = (m, ms, o) => o?.grave || o?.fijo || o?.boton ? avisa0(m, ms, o) : window.Carteles.apunta?.(m); }      // (los avisos corrientes no se cruzan con la tarjeta; quedan en «Avisos recientes»)
  crea(); if (C.prep) { el.classList.add('espera'); try { await C.prep(); } catch (e) { CV().log?.('cursillo', `${C.k}: no he podido prepararlo: ${e.message}`, 2); (avisa0 || CV().toast)(`No he podido preparar el cursillo: ${e.message}`, 5000); if (C.elige) { C.deja?.(); return salir(); } } if (!el) return; el.classList.remove('espera'); } else cierraDlg(); cap = k; ofer = -1; clearInterval(reloj); reloj = setInterval(mira, 200);
  paso(0);
}
async function salir() {
  const sim = CV().simEstado?.(), mias = localStorage.getItem(KA), {a, r} = mias ? JSON.parse(mias) : {}; pon({visto: 1}); if (CV().ayuda.on) CV().ayuda.acaba(); quita();
  if (mias && (!sim || a || r)) await devuelve();
  else if (mias) { localStorage.setItem(KA, JSON.stringify({a: null, r: null, practica: huella()})); vigilaFin(); CV().log?.('cursillo', 'la ruta de práctica se queda hasta que acabe este vuelo'); }      // (a medias en el simulador y sin rutas suyas: se queda volando la de práctica, y se quita al acabar)
}
function hace(k, n) {
  if (k === 'oir') return repite(el?.querySelector('.cuoi')); if (k === 'salir') return salir(); if (k === 'indice') return indice(); if (k === 'mod') return indice('', -1, 'mod'); if (k === 'cap') return CAPS[n]?.elige ? CAPS[n].elige() : empieza(n); if (k === 'pv') return CV().primerVuelo.sale(n); if (k === 'pd') return empieza('donde');
  if (k === 'sigue') return paso(i + 1); if (k === 'haz') { if (haciendo) return; haciendo = 1; const p = act; try { Promise.resolve(p.haz()).catch(e => { CV().log?.('cursillo', `no he podido: ${e.message}`, 2); }); } catch (e) { CV().log?.('cursillo', `no he podido: ${e.message}`, 2); (avisa0 || CV().toast)(`No he podido hacerlo: ${e.message}`, 5000); } setTimeout(() => { if (el && cap >= 0 && act === p && !p.ok()) paso(i + 1); }, p.larga ? Math.max(90000, +p.larga) : p.boton ? 15000 : 2500); }      // (si no se deja, no se queda atascado)
}
// una tarjeta grande con lo suyo (primervuelo.js), con la salida a los demás cursillos y la casilla de siempre
function cartel(html, t, otros) {
  crea(); cap = ofer = -1; aro.hidden = true; el.classList.remove('bien', 'oferta'); el.classList.add('indice');
  el.innerHTML = `<div class="cucab"><b>${t}</b>${boton('salir', '✕', 'Cerrar', 'cux')}</div>${html}${boton('indice', otros, 'Ver los cursillos de lo básico', 'cuotro')}${casilla('app', 'No volver a mostrarme esto al abrir la app', 'Marcada, no sale al abrir la app. Sigue en Menú → «Cursillos»')}`; centro();
}
// al abrir la app: en cuanto se quita la portada. Si hay algo abierto delante, espera a que se cierre; y si ya se ha ido del mapa (o sigue un vuelo de antes), no se mete por medio
function alAbrir() {
  if (el || lee().nunca || CV().modos && CV().modos.modo !== 'mapa' || CV().vueloEstado?.()?.real) return; if (!CV().modos || !CV().all?.length || document.getElementById('arranque') || CV().educativa?.on || abierta()) return setTimeout(alAbrir, 300);
  if (CV().primerVuelo?.novel()) return CV().primerVuelo.ofrece(); indice();      // (a quien empieza, un vuelo guiado; a los demás, la lista)
}
// ---------- ofrecer el de cada parte al abrirla, y poner su 🎓 ----------
const vistas = new Set(); let ofrecida = 0, hueco = 0;
const libre = () => !CV().ayuda?.on && !CV().educativa?.on && !$('.cursillo.lecc') && !document.getElementById('arranque') && CV().modos && CV().modos.modo !== 'vuelo' && !CV().vueloEstado?.()?.real;
const solos = !navigator.webdriver;       // (en las pruebas automáticas, no se ofrecen)
function vigila() {
  if (document.hidden) return;
  for (const C of CAPS) if (C.cab) { const c = ve(C.cab); if (c && !c.querySelector('.cubt')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'cubt'; b.textContent = '🎓'; b.title = `Cursillo: ${C.t}`; b.setAttribute('aria-label', b.title); b.onclick = e => { e.stopPropagation(); if (cap < 0) oferta(CAPS.indexOf(C), 1); }; c.insertBefore(b, c.querySelector('.ayven, .tmin, .tcerrar, .v2x')); } }
  if (el && ofer >= 0 && cap < 0) { const D = dentro(), q = sitioDe(CAPS[ofer]); if (el.parentElement !== D) D.append(aro, el); if (ofrecida && !CAPS[ofer].ve()) return quita(); return coloca(q); }      // (se ha cerrado su ventana: la oferta se va con ella)
  if (!solos || el || !libre() || Date.now() - hueco < 6000) return; const o = lee(); if (o.no?.mod) return;
  for (const [k, C] of CAPS.entries()) if (C.g === 'mod' && C.ve && !vistas.has(C.k) && !o.no?.[C.k] && C.ve()) { vistas.add(C.k); return oferta(k); }
}
setInterval(vigila, 500);
// el de lo que hay ahora delante, para el «?»
const aqui = () => { const k = CAPS.findIndex(C => C.g === 'mod' && C.ve?.()); return k >= 0 ? CAPS[k] : null; };
addEventListener('resize', () => { if (el && cap < 0 && ofer < 0) centro(); });
CV().cursillo = {arrastra, habla, calla, repite, altavoz, paraVoz, hecho: k => pon({hechos: {...lee().hechos, [k]: 1}}), lee, cartel, abre: g => { cierraDlg(); indice('', -1, g); }, empieza, salir, CAPS, aqui, oferta: k => oferta(CAPS.findIndex(c => c.k === k), 1),
  // cursillos.js: los de empezar van en su sitio (antes o detrás de otro); los de cada parte, al final
  mete: L => { for (const c of L) { const n = c.antes ? CAPS.findIndex(x => x.k === c.antes) : c.tras ? CAPS.findIndex(x => x.k === c.tras) + 1 : CAPS.length; CAPS.splice(n, 0, c); } }, util: {$, $$, ve, fila, modo, H, abierta, cierraDlg, deSerie, aparta, toque, actAparte: () => !!JSON.parse(localStorage.getItem(KA) || 'null')?.a}, get on() { return !!el; }, get donde() { return [cap, i]; }};
if (localStorage.getItem(KA)) { const v = (n = 0) => CV().all.length && CV().modos ? devuelve() : n < 100 && setTimeout(() => v(n + 1), 300); setTimeout(v, 1500); }      // (se cerró la app a medias)
if (!navigator.webdriver) setTimeout(alAbrir, 300);       // (en las pruebas automáticas, no)
}
