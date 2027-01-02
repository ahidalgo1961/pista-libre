{
// La manilla que separa dos ventanas: una sola para toda la app (la vista y los mapas, la planta y el perfil, el alto de la cabina y la conversación del Ángel).
// Se ve como una pastilla con tres puntos; con el dedo se agarra en una zona mucho mayor que la que se ve (.dvs::after, en v2.css), y se mueve desde donde se ha
// cogido, sin saltos. Doble toque: el tamaño de siempre. Con el teclado: las flechas.
// o: {empieza(): estado al agarrar, mueve(d, estado): d = píxeles arrastrados, fin(movido), doble(), valor(): 0-100 para el lector de pantalla}
const CV = () => window.CV; let activo = 0; const tras = new Map();
const vert = n => { const r = n.getBoundingClientRect(); return r.height > r.width; };
function divisor(n, o) {
  let id = null, x0 = 0, y0 = 0, v = false, est = null, mov = false, raf = 0, d = 0, tap = 0; n.classList.add('dvs'); n.setAttribute('role', 'separator'); n.tabIndex = 0;
  const pon = () => { raf = 0; o.mueve(d, est); }, dice = () => { n.setAttribute('aria-orientation', vert(n) ? 'vertical' : 'horizontal'); const x = o.valor?.(); if (x != null) n.setAttribute('aria-valuenow', Math.round(x)); };
  n.addEventListener('pointerdown', e => { if (e.button > 0 || id != null) return; e.preventDefault(); e.stopPropagation(); id = e.pointerId; n.setPointerCapture(id); n.classList.add('activo'); v = vert(n); x0 = e.clientX; y0 = e.clientY; d = 0; mov = false; est = o.empieza(e); activo++; if (e.pointerType !== 'mouse') CV().tiembla?.(); });
  n.addEventListener('pointermove', e => { if (e.pointerId !== id) return; d = v ? e.clientX - x0 : e.clientY - y0; if (!mov && Math.abs(d) < 3) return; mov = true; if (!raf) raf = requestAnimationFrame(pon); });
  const fin = e => {
    if (e.pointerId !== id) return; id = null; n.classList.remove('activo'); if (raf) { cancelAnimationFrame(raf); pon(); } activo--; o.fin?.(mov); if (!activo) { const L = [...tras.values()]; tras.clear(); for (const t of L) { clearTimeout(t.id); t.f(); } }
    if (!mov && e.type === 'pointerup') { if (e.timeStamp - tap < 400) { tap = 0; o.doble?.(); } else tap = e.timeStamp; } dice();
  };
  n.addEventListener('pointerup', fin); n.addEventListener('pointercancel', fin); n.addEventListener('lostpointercapture', fin);
  n.addEventListener('focus', dice);
  n.addEventListener('keydown', e => { const k = {ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1}[e.key]; if (!k && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (k) { o.mueve(k * 16, o.empieza(e)); o.fin?.(true); } else o.doble?.(); dice(); });
}
// lo que cuesta redibujar (la vista 3D, los mapas): mientras se arrastra, como mucho cada 160 ms; al soltar, enseguida
divisor.calma = (k, f) => { if (!activo) return f(); if (!tras.has(k)) tras.set(k, {f, id: setTimeout(() => { tras.delete(k); f(); }, 160)}); };
CV().divisor = divisor;
// coger el avión del simulador para moverlo a mano (en la planta y en el perfil): con el dedo, pulsación larga encima (el teléfono tiembla) y arrastrar; con el ratón, directamente.
// Hasta que se coge, el dedo sigue moviendo el mapa como siempre. o: {donde(): [x, y] del avión en la pantalla, o null si no está, coge(e), mueve(e), suelta(e, vale)}; vale: false si se ha cortado
CV().cogeAvion = (n, o) => {
  let esp = null, id = null, u = null; const deja = () => { clearTimeout(esp?.t); esp = null; };
  const coge = e => { deja(); id = e.pointerId; u = e; try { n.setPointerCapture(id); } catch { /* ya soltado */ } n.classList.add('cogido'); if (e.pointerType !== 'mouse') CV().tiembla?.(45); o.coge(e); };
  n.addEventListener('pointerdown', e => {
    if (id != null || esp) return deja(); if (e.button > 0 || e.pointerType === 'mouse' && e.target.closest('button')) return; const p = o.donde(); if (!p || Math.hypot(p[0] - e.clientX, p[1] - e.clientY) > (e.pointerType === 'mouse' ? 26 : 40)) return;
    if (e.pointerType === 'mouse') { e.preventDefault(); e.stopImmediatePropagation(); return coge(e); } esp = {id: e.pointerId, x: e.clientX, y: e.clientY, t: setTimeout(() => { if (esp) esp.t = setTimeout(() => esp && coge(e), 40); }, 420)};       // (en dos pasos: si la app va atascada, los movimientos que esperan turno llegan antes y lo anulan)
  }, true);
  n.addEventListener('pointermove', e => { if (esp?.id === e.pointerId && Math.hypot(e.clientX - esp.x, e.clientY - esp.y) > 10) deja(); if (e.pointerId !== id) return; e.preventDefault(); e.stopImmediatePropagation(); u = e; o.mueve(e); }, true);
  const fin = e => { if (esp?.id === e.pointerId) deja(); if (e.pointerId !== id) return; e.stopImmediatePropagation(); id = null; n.classList.remove('cogido'); const no = q => { q.preventDefault(); q.stopImmediatePropagation(); }; n.addEventListener('click', no, {capture: true, once: true}); setTimeout(() => n.removeEventListener('click', no, true), 350); o.suelta(e.type === 'pointerup' ? e : u, e.type === 'pointerup'); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(t, fin, true);
  n.addEventListener('touchmove', e => { if (id != null) { e.preventDefault(); e.stopImmediatePropagation(); } }, {capture: true, passive: false}); n.addEventListener('contextmenu', e => { if (id != null || esp) e.preventDefault(); });
};
}
