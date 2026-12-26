{
// Los carteles que salen solos: los avisos (.avisos, con uno o varios .toast dentro) y lo que se oye (.vozsub, voz.js).
// · Un aviso grave (terreno, pérdida, motor, hielo, zona prohibida) no se va solo: se queda, en rojo, hasta que lo tocas o deja de ser verdad (vale); como mucho, 3 minutos.
// · Los demás duran lo que se tarda en leerlos, según lo largos que son. Uno nuevo no borra al anterior, salvo que diga lo mismo con otra cifra: se apilan, tres como mucho (dos en el teléfono de pie; dentro de una ventana, solo el último).
// · Con una ventana abierta encima (un diálogo), salen dentro de ella: detrás no se verían.
// · Todo queda en «Avisos recientes», con su hora. Solo en memoria: al cerrar la app se borra.
// · Un toque corto los cierra; pulsados un momento, se cogen y se dejan donde se quiera, y vuelven a salir ahí. El sitio se guarda aparte para el teléfono de pie y tumbado, desde el borde de arriba o el de abajo, el que esté más
//   cerca: así crecen hacia dentro de la pantalla.
const CV = () => window.CV, KEY = 'pistalibre-carteles', MG = 4, H = [], esc = s => CV().esc(String(s ?? ''));
const st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } })();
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
  const p = document.querySelector('.rpanel:not(.min):not(.plegado)')?.getBoundingClientRect(), k = [innerWidth, innerHeight, document.body.dataset.modo, d === document.body ? '' : d.className, p?.height ? Math.round(p.left / 20) : '', !!hueco()].join(), R = caja.getBoundingClientRect();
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
const fuera = t => { clearTimeout(t._t); t.remove(); if (caja && !document.querySelector('.vozsub:not([hidden])')) caja._q = null; recoloca(); };      // (al irse uno, la pila se recoloca de todas formas: si se había apartado, vuelve a su sitio)
const clase = m => /^[^:]{8,40}: /.test(m) ? String(m).toLowerCase().split(':')[0].replace(/\d+/g, '#') : String(m).toLowerCase().replace(/[\d.,:]+/g, '#').replace(/\s+/g, ' ').slice(0, 26);       // (lo mismo con otra cifra)
function apunta(m, o) { o = o || {}; const u = H.at(-1); if (u && u.m === m && Date.now() - u.t < 60e3) { u.t = Date.now(); u.n = (u.n || 1) + 1; return; } H.push({t: Date.now(), m, g: !!o.grave, q: o.quien || ''}); if (H.length > 80) H.shift(); }
function hazCaja() {
  if (!caja) { caja = Object.assign(document.createElement('div'), {className: 'avisos', hidden: true, title: 'Un toque lo cierra. Mantenlo pulsado para moverlo: volverá a salir ahí'}); mueve(caja, 'aviso', en => { const t = [...caja.children].find(x => x.contains(en)); if (t) { t._leido?.(); fuera(t); } }, () => { for (const t of caja.children) if (t._t === 0) reloj(t, 3000); recoloca(); }); }
}
// un aviso con su propio aspecto (radio, tráfico, versión nueva) en la misma pila y con el mismo gesto. leido: qué hacer si lo cierras tú
function pieza(el, {ms = 0, leido} = {}) {
  hazCaja(); el.classList.add('pieza'); el._leido = leido; if (el.parentElement !== caja) caja.append(el); clearTimeout(el._t); el._t = -1; if (ms) reloj(el, ms); recoloca();
}
// msg; ms: lo que dura como poco; o: {grave: 'clase' (terreno, motor…), vale: función que dice si sigue siendo verdad, boton: [texto, función]}
function avisa(msg, ms = 0, o) { o = o || {};      // (también con null)
  msg = String(msg ?? ''); if (!msg) return; apunta(msg, o);
  hazCaja();
  const g = o.grave || '', k = g ? `!${g}` : clase(msg); for (const t of [...caja.children]) if (t._k === k) { clearTimeout(t._t); t.remove(); }
  const t = Object.assign(document.createElement('div'), {className: `toast${g ? ' grave' : ''}`, _k: k, _vale: o.vale, _n: Date.now()}); t.setAttribute('role', g ? 'alert' : 'status'); const p = document.createElement('span'); p.textContent = msg; t.append(p);
  if (o.boton) { for (const v of [...caja.children]) if (v.querySelector('.tbot')) { clearTimeout(v._t); v.remove(); }      // (un solo «Deshacer» a la vista: el del último cambio)
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'tbot', textContent: o.boton[0], title: o.boton[0]}); b.onclick = () => { fuera(t); o.boton[1](); }; t.append(b); }
  if (g) { const s = document.createElement('small'); s.textContent = 'Toca cuando lo hayas leído'; t.append(s); caja.append(t); navigator.vibrate?.([180, 90, 180]); } else caja.append(t);
  const n = [...caja.children].filter(x => x.matches('.toast:not(.grave)')); while (n.length > (innerWidth < 700 ? 2 : 3)) { const v = n.shift(); clearTimeout(v._t); v.remove(); }
  if (!g) reloj(t, Math.max(ms, lectura(msg))); recoloca();
}
function reloj(t, ms) { clearTimeout(t._t); t._t = setTimeout(() => { if (caja._arr) { t._t = 0; return; } fuera(t); }, ms); }
// los graves: cuánto hace que salieron, y fuera los que ya no son verdad (después de verse 8 segundos) o llevan 3 minutos
setInterval(() => { { const v = oido(); if (v && !v.hidden && v.parentElement !== modal()) recoloca(); } if (!caja || caja._arr) return; for (const t of caja.querySelectorAll('.grave')) { const s = Math.round((Date.now() - t._n) / 1000); let v = true; try { v = t._vale ? !!t._vale() : true; } catch { v = true; } if (!v && s >= 8 || s >= 180) { fuera(t); continue; } if (s >= 10) t.querySelector('small').textContent = `Hace ${s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`} · toca cuando lo hayas leído`; } if (caja.parentElement !== modal() || caja.childElementCount && document.body.classList.contains('ancho')) recoloca(); }, 1000);
document.addEventListener('close', () => setTimeout(recoloca), true); addEventListener('resize', () => setTimeout(recoloca, 60)); document.addEventListener('v2solo', () => setTimeout(recoloca, 80));

// ---------- avisos recientes ----------
let dlg = null; const hm = t => new Date(t).toLocaleTimeString('es-ES', {timeZone: 'Europe/Madrid'});
function abre() {
  if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja recientes'}); document.body.append(dlg); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); }); dlg.addEventListener('keydown', e => e.stopPropagation()); }
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Avisos recientes</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><p class="rcp">Lo último que ha salido en pantalla o se ha dicho desde que abriste la app, lo más nuevo arriba. En rojo, lo grave.</p>${H.length ? `<ol>${[...H].reverse().map(x => `<li${x.g ? ' class="g"' : ''}><time>${hm(x.t)}</time><span>${x.q ? `<b>${esc(x.q)}:</b> ` : ''}${esc(x.m)}${x.n ? ` <i>×${x.n}</i>` : ''}</span></li>`).join('')}</ol>` : '<p>Todavía no ha salido ninguno.</p>'}`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
window.Carteles = {avisa, pieza, quita: el => { if (el?.parentElement === caja && caja) fuera(el); }, get ocupada() { return !!caja?._arr; }, ponOido, apunta, lectura, mueve, coloca, aparta, abre, get lista() { return H; }, deSerie() { for (const k of Object.keys(st)) delete st[k]; localStorage.removeItem(KEY); if (caja) caja._q = null; recoloca(); }};
}
