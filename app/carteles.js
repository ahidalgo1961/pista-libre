{
// Los carteles que salen solos: los avisos (.avisos, con uno o varios .toast dentro) y lo que se oye (.vozsub, voz.js).
// · El color dice cuánto corre prisa o de dónde viene, y es el mismo para todos (orden de Agustín, 27/12/2026: un criterio y solo uno; la leyenda, en «Avisos recientes» y en el manual):
//   rojo, peligro: haz algo ya (grave) · ámbar, atención: hay que hacer algo pronto, o algo ha fallado (ojo) · gris, información · azul, la radio · morado, la IA (Maverick y el ángel).
// · Una cosa, un cartel: lo que ya está escrito en un aviso se dice con sinSub (voz.js) y no sale otra vez como subtítulo. Las zonas que avisan el vigía y la radio se apuntan en zona(), y avisa el primero.
// · Un aviso grave (terreno, pérdida, motor, hielo, zona prohibida) no se va solo: se queda, en rojo, hasta que lo tocas o deja de ser verdad (vale); como mucho, 3 minutos.
// · Los demás duran lo que se tarda en leerlos, según lo largos que son. Uno nuevo no borra al anterior, salvo que diga lo mismo con otra cifra: se apilan, tres a la vista como mucho (dos en el teléfono de pie; dentro de una ventana, uno), y los demás esperan su turno (turno()).
// · Con una ventana abierta encima (un diálogo), salen dentro de ella: detrás no se verían.
// · Todo queda en «Avisos recientes», con su hora. Solo en memoria: al cerrar la app se borra.
// · Un toque corto los cierra; pulsados un momento, se cogen y se dejan donde se quiera, y vuelven a salir ahí. El sitio se guarda aparte para el teléfono de pie y tumbado, desde el borde de arriba o el de abajo, el que esté más
//   cerca: así crecen hacia dentro de la pantalla.
// · Todos llevan su aspa (✕) para cerrarlos. El que se va a ir solo la lleva intermitente, con los segundos que le quedan dentro (#62, Agustín, 30/12/2026).
const CV = () => window.CV, KEY = 'pistalibre-carteles', MG = 4, H = [], esc = s => CV().esc(String(s ?? ''));
const st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })();
const ori = () => innerWidth > innerHeight ? 'h' : 'v', LADOS = ['left', 'right', 'top', 'bottom', 'transform', 'margin'], pon = (el, o) => { for (const [k, v] of Object.entries(o)) el.style.setProperty(k, v, 'important'); }, suelta = el => { for (const k of LADOS) el.style.removeProperty(k); };
// lo que se tarda en leerlo sin prisa, con la vista yendo y viniendo de fuera a la pantalla (ms)
const lectura = t => Math.min(16000, 3000 + 75 * String(t || '').length);

// ---------- el sitio ----------
// x: el centro; a: del borde de arriba al cartel; b: del de abajo. En partes de la pantalla
function enSitio(el, p) {
  const w = Math.min(el.offsetWidth, innerWidth - 2 * MG), h = el.offsetHeight, X = Math.max(MG + w / 2, Math.min(innerWidth - MG - w / 2, p.x * innerWidth)), d = v => `${Math.max(MG, Math.min(innerHeight - h - MG, v * innerHeight))}px`;
  pon(el, {left: `${X}px`, right: 'auto', transform: 'translateX(-50%)', margin: '0', ...(p.a != null ? {top: d(p.a), bottom: 'auto'} : {bottom: d(p.b), top: 'auto'})});
}
// de serie, con la vista 3D a pantalla completa: sin tapar la velocidad ni la altitud. De pie, por debajo de los instrumentos; tumbado, entre las dos cintas
function hueco() {
  const T = [...document.querySelectorAll('.simwin.solo-3d .ptape')].map(e => e.getBoundingClientRect()).filter(r => r.height > 4); if (T.length !== 2) return null;
  const b = document.querySelector('.simwin.solo-3d .pvssel')?.getBoundingClientRect(), tum = innerWidth > innerHeight; return tum ? {y: T[0].top + 4, w: Math.round(T[1].left - T[0].right - 16)} : {y: Math.max(T[0].bottom, b?.bottom || 0, T[1].bottom + 26) + 8, w: innerWidth - 20};
}
// lo pone donde lo dejaste. false: no lo has movido ni está la vista 3D entera, y va donde toque de serie
function coloca(el, k) { if (el._arr) return true; suelta(el); el.style.removeProperty('max-width'); const p = st[k]?.[ori()]; if (p) { enSitio(el, p); return true; } const h = hueco(); if (!h) return false; pon(el, {'max-width': `${h.w}px`}); enSitio(el, {x: 0.5, a: h.y / innerHeight}); return true; }
// si los avisos y lo que se oye caen en el mismo sitio, se corre arriba o abajo el que llega: el que ya estaba no se mueve, que lo puedes estar yendo a tocar
function aparta(nuevo = caja) {
  const v = document.querySelector('.vozsub:not([hidden])'), a = nuevo === v ? v : caja, b = a === v ? caja : v; if (!a?.isConnected || !b?.isConnected || a.hidden || b.hidden || a._arr || b._arr || !modal().contains(b)) return; const r = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (!r.height || !q.height) return;
  if (r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom) return; const abajo = q.bottom + 6 + r.height <= innerHeight - MG && (q.top < innerHeight / 2 || q.top - 6 - r.height < MG), x = (r.left + r.width / 2) / innerWidth;
  enSitio(a, abajo ? {x, a: (q.bottom + 6) / innerHeight} : {x, b: (innerHeight - q.top + 6) / innerHeight});
}
// Un gesto y solo uno para todos los carteles (avisos, radio, tráfico, lo que se oye), estén donde estén:
//   toque corto: leído, se cierra · mantenerlo pulsado (tiembla): lo coges y lo dejas donde quieras (medio segundo, como al coger un campo en el mapa) · con el ratón, también se arrastra directamente.
// Los botones y enlaces de dentro hacen lo suyo. k: con qué nombre se guarda el sitio; toque(en): qué hacer al cerrarlo; fin: al soltarlo
const LARGO = 500, NOSON = 'button, a, input, select, textarea';
// al quitar un cartel de debajo del dedo, el navegador manda después el «clic» a lo que haya detrás: se lo queda esto, hasta que haya otro toque de verdad
function traga() {
  const T = ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'], no = e => { e.stopImmediatePropagation(); e.preventDefault(); }, fin = () => { clearTimeout(tm); for (const t of T) removeEventListener(t, no, true); removeEventListener('pointerdown', fin, true); }, tm = setTimeout(fin, 700);
  for (const t of T) addEventListener(t, no, true); addEventListener('pointerdown', fin, true);
}
function mueve(el, k, toque, fin) {
  el.addEventListener('pointerdown', e => {
    e.stopPropagation(); if (e.button > 0 || el._arr || e.target.closest(NOSON)) return; e.preventDefault();
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top, x0 = e.clientX, y0 = e.clientY, t0 = e.timeStamp, en = e.target, raton = e.pointerType === 'mouse'; let cogido = false, mov = false, nada = false; el._arr = true;
    try { el.setPointerCapture(e.pointerId); } catch { /* el puntero ya se ha ido */ }
    let tm = 0; const coge = () => { clearTimeout(tm); cogido = true; el.classList.add('moviendo'); if (!raton) CV()?.tiembla?.(45); }; tm = raton ? 0 : setTimeout(() => { tm = setTimeout(() => { if (!nada) coge(); }, 30); }, LARGO);      // (en dos pasos: si la app va atascada, el dedo que ya se ha levantado llega antes)
    const mv = v => {
      if (v.pointerId !== e.pointerId) return; const d = Math.hypot(v.clientX - x0, v.clientY - y0);
      if (!cogido) { if (raton ? d < 7 : d < 12) return; if (!raton) { nada = true; clearTimeout(tm); return; } coge(); }
      if (d >= 4) mov = true; enSitio(el, {x: (v.clientX - dx) / innerWidth, a: (v.clientY - dy) / innerHeight});
    };
    const up = v => {
      if (v.pointerId !== e.pointerId) return; clearTimeout(tm); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el._arr = false; el.classList.remove('moviendo'); traga();
      const corto = v.type === 'pointerup' && !nada && !mov && (raton ? !cogido : v.timeStamp - t0 < LARGO);      // (cuenta lo que ha durado el toque, no lo que ha tardado la app en enterarse)
      if (corto) toque(en); if (corto || !cogido) return fin?.();
      if (!mov) return fin?.();
      const q = el.getBoundingClientRect(), x = +((q.left + q.width / 2) / innerWidth).toFixed(4), p = q.top + q.height / 2 < innerHeight / 2 ? {x, a: +(q.top / innerHeight).toFixed(4)} : {x, b: +(1 - q.bottom / innerHeight).toFixed(4)};
      (st[k] ||= {})[ori()] = p; localStorage.setItem(KEY, JSON.stringify(st)); enSitio(el, p); CV()?.log?.('carteles', `${k}: movido`); fin?.();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  el.addEventListener('contextmenu', e => { if (!e.target.closest(NOSON)) e.preventDefault(); });
  for (const t of ['click', 'touchstart', 'mousedown', 'dblclick']) el.addEventListener(t, e => e.stopPropagation(), {passive: true});
}

// ---------- los avisos ----------
let caja = null; const modal = () => [...document.querySelectorAll('dialog[open]')].filter(d => d.matches(':modal')).at(-1) || document.body;
const oido = () => document.querySelector('.vozsub');
function recoloca() {
  const s = oido(); if (s && !s._arr && s.parentElement !== modal()) { modal().append(s); ponOido(s); }      // (detrás de una ventana se vería, pero no se podría tocar)
  if (!caja) return; const d = modal(); if (caja.parentElement !== d) d.append(caja); caja.hidden = !caja.childElementCount; if (caja.hidden) { caja._q = null; return; } if (caja._arr) return;
  // mientras haya avisos a la vista, la pila no cambia de sitio (salvo que cambie la pantalla o la ventana de debajo)
  const p = document.querySelector('.rpanel:not(.min):not(.plegado)')?.getBoundingClientRect(), k = [innerWidth, innerHeight, document.body.dataset.modo, d === document.body ? '' : d.className, p?.height ? Math.round(p.left / 20) : '', !!hueco(), document.body.style.getPropertyValue('--vav')].join(), R = caja.getBoundingClientRect();
  if (caja._q === k && R.top >= 0 && R.bottom <= innerHeight) return aparta(s && !s.hidden ? s : caja);
  caja._q = k; if (!coloca(caja, 'aviso')) alLado(caja, d); aparta();
}
// lo que se oye: donde lo dejaste, al lado de la ventana abierta o donde diga voz.js. Devuelve false si lo tiene que poner voz.js
function ponOido(s) { const d = modal(); if (s.parentElement !== d) d.append(s); if (coloca(s, 'voz')) return true; if (d === document.body) return false; alLado(s, d); return true; }
// con una ventana abierta, y si no los has movido: al lado de ella si queda sitio (pantalla ancha); si no, arriba del todo
function alLado(caja, d) {
  const v = d !== document.body ? d : document.body.classList.contains('ancho') ? document.querySelector('.rpanel:not(.min):not(.plegado)') : null, r = v?.getBoundingClientRect(); if (!r?.height) return;
  if (r.left >= 280) { pon(caja, {'max-width': `${Math.min(560, r.left - 16)}px`}); enSitio(caja, {x: r.left / 2 / innerWidth, a: d !== document.body ? 0.012 : 0.14}); } else if (d !== document.body) enSitio(caja, {x: 0.5, a: 0.012});
}
const fuera = t => { t.remove(); turno(); if (caja && !document.querySelector('.vozsub:not([hidden])')) caja._q = null; recoloca(); };      // (al irse uno, la pila se recoloca de todas formas: si se había apartado, vuelve a su sitio)
const clase = m => /^[^:]{8,40}: /.test(m) ? String(m).toLowerCase().split(':')[0].replace(/\d+/g, '#') : String(m).toLowerCase().replace(/[\d.,:]+/g, '#').replace(/\s+/g, ' ').slice(0, 26);       // (lo mismo con otra cifra)
// lo que no ha salido bien también es ámbar, aunque quien avisa no lo diga
const nivel = (m, o = {}) => o.grave ? 'rojo' : o.ojo || /^(⚠|No (se )?ha(n)? podido|No he podido|Sin (internet|conexión|señal|radar)|Fallo|Error)/i.test(m) ? 'ambar' : o.radio ? 'radio' : o.ia ? 'ia' : 'info';
function apunta(m, o) { o = o || {}; const u = H.at(-1); if (u && u.m === m && Date.now() - u.t < 60e3) { u.t = Date.now(); u.n = (u.n || 1) + 1; return; } H.push({t: Date.now(), m, c: nivel(m, o), q: o.quien || (typeof o.ia === 'string' ? o.ia : '')}); if (H.length > 80) H.shift(); }
function hazCaja() {
  if (!caja) { caja = Object.assign(document.createElement('div'), {className: 'avisos', hidden: true, title: 'Un toque lo cierra. Mantenlo pulsado para moverlo: volverá a salir ahí'}); mueve(caja, 'aviso', en => { const t = [...caja.children].find(x => x.contains(en)); if (t) { t._leido?.(); fuera(t); } }, () => { turno(); recoloca(); }); }
}
// un aviso con su propio aspecto (radio, tráfico, versión nueva) en la misma pila y con el mismo gesto. leido: qué hacer si lo cierras tú
function pieza(el, {ms = 0, leido} = {}) {
  hazCaja(); el.classList.add('pieza'); el._leido = leido; aspa(el, () => { el._leido?.(); fuera(el); }); if (el.parentElement !== caja) caja.append(el); el._ms = 0; if (ms) reloj(el, ms); else { if (corre === el) { corre = null; clearTimeout(tCorre); } cuenta(el, 0); turno(); } recoloca();
}
// las zonas de las que ya se ha avisado, y quién: {nombre: {vigia: hora, radio: hora}}
const Z = {}; const zona = (n, q) => { (Z[n] ||= {})[q] = Date.now(); }, zonaDicha = (n, q, ms) => Date.now() - (Z[n]?.[q] || 0) < ms;
function quitaZona(N) { for (const t of [...caja?.children || []]) if (t._zonas?.length && t._zonas.every(z => N.includes(z))) fuera(t); }
// msg; ms: lo que dura como poco; o: {grave: 'clase' (rojo: terreno, motor…), ojo: 'clase' (ámbar), ia: 'Maverick' (morado), quien: el título, fijo: no se va solo (los graves nunca), zonas: de qué espacios habla, vale: función que dice si sigue siendo verdad, boton: [texto, función]}
function avisa(msg, ms = 0, o) { o = o || {};      // (también con null)
  msg = String(msg ?? ''); if (!msg) return; apunta(msg, o); ventana();      // (antes de ponerle su hora: si la ventana se acaba de abrir, este aviso es posterior a ella y no se aparta)
  hazCaja();
  const g = o.grave || '', fijo = !!(g || o.fijo), c = nivel(msg, o), quien = o.quien || (typeof o.ia === 'string' ? o.ia : ''), k = g || o.ojo && o.ojo !== true ? `!${g || o.ojo}` : clase(msg); for (const t of [...caja.children]) if (t._k === k) t.remove();
  const t = Object.assign(document.createElement('div'), {className: `toast n-${c}${g ? ' grave' : ''}${fijo ? ' fijo' : ''}`, _k: k, _zonas: o.zonas, _vale: o.vale, _n: Date.now(), _sim: !!g && window.CV?.vueloCtl?.hay === 'sim'}); t.setAttribute('role', g ? 'alert' : 'status'); if (quien) t.append(Object.assign(document.createElement('b'), {className: 'tqn', textContent: quien})); const p = document.createElement('span'); p.textContent = msg; t.append(p);
  if (o.boton) { for (const v of [...caja.children]) if (v.querySelector('.tbot')) v.remove();      // (un solo «Deshacer» a la vista: el del último cambio)
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'tbot', textContent: o.boton[0], title: o.boton[0]}); b.onclick = () => { fuera(t); o.boton[1](); }; t.append(b); }
  if (fijo) { const s = document.createElement('small'); s.textContent = 'Toca cuando lo hayas leído'; t.append(s); } aspa(t, () => fuera(t)); caja.append(t); if (g) navigator.vibrate?.([180, 90, 180]);
  if (!fijo) reloj(t, Math.max(ms, lectura(msg))); else turno(); recoloca();
}
// el aspa de un cartel: cierra(): lo que hace al tocarla. Se ve a la derecha
function aspa(el, cierra) {
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  let b = el.querySelector(':scope > .tx'); if (!b) { b = Object.assign(document.createElement('button'), {type: 'button', className: 'tx', title: 'Cerrar este aviso'}); b.setAttribute('aria-label', 'Cerrar este aviso'); b.append(Object.assign(document.createElement('span'), {textContent: '✕'}), document.createElement('i')); el.append(b); }      // (al final: lo que se lee del cartel empieza por su texto)
  b.onclick = e => { e.stopPropagation(); cierra(); }; return b;
}
// los segundos que le quedan a uno que se va solo (fin: la hora a la que se va; 0, que no se va solo)
function cuenta(el, fin) { el._fin = fin || 0; el.classList.toggle('sola', !!fin); pintaCuenta(el); }
function pintaCuenta(el) { const i = el.querySelector(':scope > .tx > i'); if (!i) return; const esp = el.classList.contains('espera'), s = el._fin ? Math.max(0, Math.ceil((el._fin - Date.now()) / 1000)) : esp ? Math.ceil(el._ms / 1000) : 0; i.textContent = s ? String(s) : ''; el.querySelector(':scope > .tx').title = !s ? 'Cerrar este aviso' : esp ? `Cerrar este aviso (sus ${s} s empiezan cuando se vaya el anterior)` : `Cerrar este aviso (se cierra solo en ${s} s)`; }
setInterval(() => { turno(); for (const e of document.querySelectorAll('.sola')) pintaCuenta(e); }, 250);
// · Se leen de uno en uno (Agustín, 31/12/2026): solo corre el tiempo del primero que salió. Los demás esperan, con sus segundos parados, y empiezan cuando ese se va. Si no caben, el que sobra espera sin verse (nunca se
//   quita uno a medio leer para poner otro); los de atención pasan delante de los de información. Uno que lleva 30 s sin haber podido salir ya no es de ahora: se queda en «Avisos recientes».
let corre = null, tCorre = 0; const VIEJO = 30e3;
function frena() { const t = corre; corre = null; clearTimeout(tCorre); if (!t) return; t._ms = Math.max(500, t._fin - Date.now()); cuenta(t, 0); }
function arranca(t) { corre = t; if (t._cogido) { t._cogido = 0; t._ms = Math.max(3000, t._ms); } cuenta(t, Date.now() + t._ms); clearTimeout(tCorre); tCorre = setTimeout(() => { corre = null; t._ms = 0; fuera(t); }, t._ms); }
// Al abrir una ventana (el menú, los ajustes), los de información que ya estaban se apartan con su tiempo parado y siguen al cerrarla: no tapan lo que se ha abierto para tocar. Los que salen con ella abierta, sí se ven
let venA = null, venT = 0;
const ventana = () => { const V = modal(); if (V !== venA) { venA = V; venT = Date.now(); } return V; };
function reparte() {
  const V = ventana(), aparte = x => V !== document.body && x.matches('.n-info') && x._n < venT;
  const L = [...caja.children].filter(x => x.matches('.toast:not(.fijo)')), M = caja.parentElement !== document.body ? 1 : innerWidth < 700 ? 2 : 3, urge = x => x.matches('.n-ambar') ? 0 : 1;
  const ven = new Set(L.filter(x => !aparte(x)).sort((a, b) => urge(a) - urge(b) || L.indexOf(a) - L.indexOf(b)).slice(0, M)); let n = 0;
  for (const t of L) {
    const cola = !ven.has(t); if (cola && !t._visto && Date.now() - t._n > VIEJO) { t.remove(); n++; continue; } if (!cola) t._visto ||= Date.now();
    if (cola !== t.classList.contains('encola')) { t.classList.toggle('encola', cola); n++; }
  }
  return n;
}
function turno() {
  if (!caja) return; const n = reparte();
  if (corre && (!corre.isConnected || corre.parentElement !== caja)) { corre = null; clearTimeout(tCorre); }
  if (caja._arr) { if (corre) { corre._cogido = 1; frena(); } } else {
    if (corre?.classList.contains('encola')) frena();
    const s = oido(), oye = !!s && !s.hidden && s._fin > Date.now();      // (lo que se oye, si está contando, es uno más de la fila; pero con charla seguida en la radio no puede frenarlos sin fin: 8 s a la vista y empieza)
    if (!corre) { const t = [...caja.children].find(x => x._ms > 0 && !x.classList.contains('encola')); if (t && (!oye || Date.now() - (t._visto || t._n || 0) > 8000)) arranca(t); }
  }
  for (const t of caja.children) { const e = t._ms > 0 && t !== corre; t.classList.toggle('espera', e); if (e) pintaCuenta(t); }
  if (n) { caja._q = null; recoloca(); }
}
function reloj(t, ms) { t._ms = ms; if (t === corre) arranca(t); else turno(); }
// los graves de un vuelo simulado que espera en pausa mientras estás en el Mapa: se guardan, con su reloj parado, y vuelven al seguir; si el vuelo se termina, fuera. Los del vuelo real no se tocan (#46)
function enPausa() {
  const hay = window.CV?.vueloCtl?.hay, guarda = hay === 'sim' && !!window.CV.enFondo; let n = 0;
  for (const t of [...caja?.children || []]) if (t._vale && !t.matches('.fijo') && !t._vale()) fuera(t);      // (los de información que ya no son verdad, en el acto: #117)
  for (const t of [...caja?.children || []]) { if (!t._sim) continue; if (hay !== 'sim') { fuera(t); continue; } if (guarda === !!t._g) continue; n++; if (guarda) t._g = Date.now(); else { t._n += Date.now() - t._g; t._g = 0; } t.style.display = guarda ? 'none' : ''; }
  if (n) recoloca();
}
// los graves: cuánto hace que salieron, y fuera los que ya no son verdad (después de verse 8 segundos) o llevan 3 minutos
setInterval(() => { { const v = oido(); if (v && !v.hidden && v.parentElement !== modal()) recoloca(); } if (!caja || caja._arr) return; enPausa(); for (const t of caja.querySelectorAll('.fijo')) { if (t._g) continue; const s = Math.round((Date.now() - t._n) / 1000); let v = true; try { v = t._vale ? !!t._vale() : true; } catch { v = true; } if (!v && s >= 8 || s >= 180) { fuera(t); continue; } if (s >= 10) t.querySelector('small').textContent = `Hace ${s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`} · toca cuando lo hayas leído`; } if (caja.parentElement !== modal() || caja.childElementCount && document.body.classList.contains('ancho')) recoloca(); }, 1000);
document.addEventListener('close', () => setTimeout(recoloca), true); addEventListener('resize', () => setTimeout(recoloca, 60)); document.addEventListener('v2solo', () => setTimeout(recoloca, 80));

// ---------- avisos recientes ----------
let dlg = null; const hm = t => new Date(t).toLocaleTimeString('es-ES', {timeZone: 'Europe/Madrid'});
function abre() {
  if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja recientes'}); document.body.append(dlg); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); }); dlg.addEventListener('keydown', e => e.stopPropagation()); }
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Avisos recientes</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><p class="rcp">Lo último que ha salido en pantalla o se ha dicho desde que abriste la app, lo más nuevo arriba. </p><p class="rcl"><span class="n-rojo">Peligro: haz algo ya</span><span class="n-ambar">Atención, o algo ha fallado</span><span class="n-info">Información</span><span class="n-radio">Radio</span><span class="n-ia">IA: Maverick y el ángel</span></p>${H.length ? `<ol>${[...H].reverse().map(x => `<li class="n-${x.c}"><time>${hm(x.t)}</time><span>${x.q ? `<b>${esc(x.q)}:</b> ` : ''}${esc(x.m)}${x.n ? ` <i>×${x.n}</i>` : ''}</span></li>`).join('')}</ol>` : '<p>Todavía no ha salido ninguno.</p>'}`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
window.Carteles = {aspa, cuenta, enPausa, recoloca, avisa, pieza, zona, zonaDicha, quitaZona, sitio: (el, k) => { const p = st[k]?.[ori()]; if (p && !el._arr) enSitio(el, p); return !!p; }, quita: el => { if (el?.parentElement === caja && caja) fuera(el); }, get ocupada() { return !!caja?._arr; }, ponOido, apunta, lectura, mueve, coloca, aparta, abre, get lista() { return H; }, deSerie() { for (const k of Object.keys(st)) delete st[k]; localStorage.removeItem(KEY); if (caja) caja._q = null; recoloca(); }};
}
