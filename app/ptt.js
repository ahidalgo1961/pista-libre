{
// Pulsar para hablar (PTT, encargo de Agustín, 29/12/2026): se mantiene pulsado mientras se habla y se suelta al acabar, como en la radio del avión.
//  · El botón azul «PTT», solo en el simulador: transmite por la radio, al controlador o a los otros pilotos. Un toque corto abre la conversación.
//  · El botón morado de Maverick, en toda la app: igual, pero le hablas a él. Un toque corto abre su ventana.
//  · También mantienen: «Radio» en la barra del simulador y el 🎤 de la ventana de la radio.
const CV = () => window.CV, K = 'pistalibre-ptt', KS = 'pistalibre-pttsitio', ESPERA = 260;
const vibra = ms => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

// a: {el, prompt(), habla(texto), vale() → si se puede hablar ahora}. Devuelve {hablando()}: mientras se habla, el botón no se arrastra
function mantiene(a) {
  const {el} = a; let tm = 0, on = false, x0 = 0, y0 = 0, traga = 0;
  const fin = () => { clearTimeout(tm); tm = 0; if (!on) return; on = false; traga = Date.now(); el.classList.remove('hablando'); vibra(20); CV().oido.acaba(); };
  const empieza = async () => {
    tm = 0; if (a.vale && !a.vale()) { traga = Date.now() + 1500; return; } on = true; traga = Date.now() + 60e3; el.classList.add('hablando'); vibra(40); CV().log?.('ptt', a.nombre);
    try { const t = String(await CV().oido('es-ES', `${a.prompt()} · suelta al acabar`) || '').trim(); if (t) a.habla(t); }
    catch (e) { if (!/cancel/i.test(e?.message || '')) CV().toast(e?.message || 'No se pudo escuchar.', 5000); }
    finally { if (on) { on = false; el.classList.remove('hablando'); traga = Date.now(); } }
  };
  el.addEventListener('pointerdown', e => { if (e.button > 0 || a.solo && !e.target.closest(a.solo)) return; x0 = e.clientX; y0 = e.clientY; clearTimeout(tm); tm = setTimeout(empieza, ESPERA); });
  el.addEventListener('pointermove', e => { if (tm && Math.hypot(e.clientX - x0, e.clientY - y0) >= 8) { clearTimeout(tm); tm = 0; } });
  for (const t of ['pointerup', 'pointercancel']) { el.addEventListener(t, fin); addEventListener(t, () => { if (on || tm) fin(); }); }
  el.addEventListener('contextmenu', e => { if (!a.solo || e.target.closest(a.solo)) e.preventDefault(); });
  // el clic que llega al soltar no es un toque
  el.addEventListener('click', e => { if (a.solo && !e.target.closest(a.solo)) return; if (Date.now() - traga < 500) { traga = 0; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  return {hablando: () => on};
}

// ---------- la radio ----------
const hay = () => !!CV().simEstado?.() && !CV().simwin?.real, puesto = () => localStorage.getItem(K) !== '0';
const porRadio = t => CV().radio.habla(t);
const vale = () => { if (CV().radioEsc?.sinRadio) { CV().toast('La radio no funciona: es el fallo simulado.', 4000); return false; } return hay(); };
const aQuien = () => { const e = CV().radioSim?.con; return e ? CV().radio.nombreEst(e, false) : 'por la radio'; };
let bt = null, sitio = null;
const lee = () => { try { return JSON.parse(localStorage.getItem(KS)) || null; } catch { return null; } /* (nada guardado, o estropeado: se empieza de cero) */ };
// el botón no se pone encima de una ventana abierta: se aparta a su lado, arriba o abajo. Si no hay hueco, se quita (queda mantener pulsado «Radio»)
let sinSitio = false;
// (las que se ven de verdad: en el simulador puede haber ventanas del mapa abiertas por detrás)
const encima = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; return [[.5, .08], [.2, .5], [.8, .5], [.5, .92]].some(([a, b]) => { const p = document.elementsFromPoint(r.left + r.width * a, r.top + r.height * b).find(x => !x.closest('.pttboton,.mavboton,.avisos,.vozsub')); return !!p && e.contains(p); }); };
function situa() {
  if (!bt || bt.classList.contains('moviendo') || bt.classList.contains('hablando')) return; const T = 56, M = 6, s = sitio || {lado: 'r', y: innerWidth >= 900 ? .46 : innerHeight > innerWidth ? .54 : .5}, y0 = Math.round(Math.min(innerHeight - 64, Math.max(8, s.y * innerHeight - 28))), xl = 8, xr = innerWidth - T - 8, x0 = s.lado === 'l' ? xl : xr, x1 = s.lado === 'l' ? xr : xl;
  const V = [...document.querySelectorAll('.tpanel:not(.simwin,.svpanel,.relpanel)')].filter(e => e.offsetWidth && encima(e)).map(e => e.getBoundingClientRect()), libre = (x, y) => x >= 0 && x + T <= innerWidth && y >= 8 && y + T <= innerHeight - 8 && !V.some(r => x < r.right && x + T > r.left && y < r.bottom && y + T > r.top);
  const mb = document.querySelector('.mavboton:not([hidden])')?.getBoundingClientRect(), bien = (x, y) => libre(x, y) && !(mb && x < mb.right && x + T > mb.left && y < mb.bottom && y + T > mb.top), C = [[x0, y0]];
  if (!libre(x0, y0)) for (const r of V) { const lado = s.lado === 'l' ? [r.right + M, r.left - T - M] : [r.left - T - M, r.right + M]; if (r.top - T - M >= 110) C.push([x0, r.top - T - M]); if (r.bottom + M + T <= innerHeight - 130) C.push([x0, r.bottom + M]); for (const x of lado) C.push([x, y0]); }
  C.push([x1, y0]); const q = libre(x0, y0) ? C[0] : C.slice(1).find(c => bien(...c)); sinSitio = !q; if (!q) return;
  bt.style.top = `${Math.round(q[1])}px`; bt.style.left = q[0] === xr ? '' : `${Math.round(q[0])}px`; bt.style.right = q[0] === xr ? '8px' : '';
}
function pinta() {
  if (!bt) return; let v = hay() && puesto() && !document.body.classList.contains('v2solo'); if (v) { situa(); v = !sinSitio || bt.classList.contains('hablando'); } if (bt.hidden === v) bt.hidden = !v;
  if (v) bt.classList.toggle('llama', !!document.querySelector('.v2dock [data-d=radio].llama'));
}
function monta() {
  sitio = lee(); bt = document.createElement('button'); bt.type = 'button'; bt.className = 'pttboton'; bt.hidden = true; bt.title = 'Mantenlo pulsado para hablar por la radio y suéltalo al acabar. Un toque abre la conversación. Se puede arrastrar'; bt.setAttribute('aria-label', 'Hablar por la radio: mantener pulsado');
  bt.innerHTML = `${CV().ic ? CV().ic('radio', 20) : ''}<b>PTT</b>`; let d0 = null, mov = false; const P = mantiene({el: bt, nombre: 'radio', prompt: aQuien, habla: porRadio, vale});
  bt.addEventListener('pointerdown', e => { d0 = {x: e.clientX, y: e.clientY}; mov = false; bt.setPointerCapture(e.pointerId); });
  bt.addEventListener('pointermove', e => { if (!d0 || P.hablando() || !mov && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) < 8) return; mov = true; bt.classList.add('moviendo'); bt.style.right = ''; bt.style.left = `${Math.max(0, Math.min(innerWidth - 56, e.clientX - 28))}px`; bt.style.top = `${Math.max(0, Math.min(innerHeight - 56, e.clientY - 28))}px`; });
  const suelta = e => { d0 = null; bt.classList.remove('moviendo'); if (!mov) return; sitio = {lado: e.clientX < innerWidth / 2 ? 'l' : 'r', y: Math.max(.05, Math.min(.95, e.clientY / innerHeight))}; localStorage.setItem(KS, JSON.stringify(sitio)); situa(); };
  bt.addEventListener('pointerup', suelta); bt.addEventListener('pointercancel', suelta);
  bt.addEventListener('click', e => { e.stopPropagation(); if (mov) { mov = false; return; } const w = document.querySelector('.radiowin:not([hidden]):not(.oculto)'); if (w) w.hidden = true; else CV().radio.ventana(); });
  document.body.append(bt); situa(); addEventListener('resize', situa); setInterval(pinta, 700);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(monta)); else setTimeout(monta);
window.CV.ptt = {mantiene, get on() { return puesto(); }, pon(v) { localStorage.setItem(K, v ? '1' : '0'); pinta(); if (!v) CV().toast('Botón PTT quitado. Para volver a ponerlo: Radio → «Botón PTT». También puedes mantener pulsado «Radio».', 5000); }, porRadio, aQuien, vale};
}
