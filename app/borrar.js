{
// Una ✕ a la derecha de cada casilla de texto que tenga algo escrito, para borrarlo de un toque y empezar de cero. Vale para toda la app: una casilla nueva la lleva sin hacer nada.
// No la llevan los números con sus flechas, las que no se pueden cambiar ni las muy estrechas; con data-sinx en la casilla, tampoco.
const Q = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=url],input[type=tel],input[type=email],input[type=password]', X = new Map();
const vale = e => e.value && !e.readOnly && !e.disabled && !('sinx' in e.dataset) && e.offsetWidth >= 84 && getComputedStyle(e).visibility !== 'hidden';
function borra(e) {
  e.value = ''; e.dispatchEvent(new Event('input', {bubbles: true})); e.focus({preventScroll: true});
  // lo que se guarda al salir de la casilla se entera también si se deja vacía (el navegador, en ese caso, no avisa)
  e.addEventListener('blur', () => { if (!e.value) e.dispatchEvent(new Event('change', {bubbles: true})); }, {once: true}); mira();
}
function pon(e) {
  const h = e.parentElement; if (!h) return; if (getComputedStyle(h).position === 'static') h.style.position = 'relative';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bx'; b.title = b.ariaLabel = 'Borrar lo escrito'; b.textContent = '✕';
  b.addEventListener('pointerdown', v => v.preventDefault()); b.addEventListener('click', v => { v.preventDefault(); v.stopPropagation(); borra(e); }); h.append(b); X.set(e, {b, pad: e.style.paddingRight}); e.style.paddingRight = '36px'; return X.get(e);
}
const quita = (e, x) => { x.b.remove(); e.style.paddingRight = x.pad; X.delete(e); };
function mira() {
  for (const [e, x] of X) if (!e.isConnected || !x.b.isConnected || !vale(e)) quita(e, x);
  for (const e of document.querySelectorAll(Q)) {
    if (!vale(e)) continue; const x = X.get(e) || pon(e); if (!x) continue;
    const l = `${e.offsetLeft + e.offsetWidth - 34}px`, t = `${e.offsetTop + (e.tagName === 'TEXTAREA' ? 3 : (e.offsetHeight - 32) / 2)}px`; if (x.l !== l || x.t !== t) { x.b.style.left = x.l = l; x.b.style.top = x.t = t; }
  }
}
for (const n of ['input', 'focusin', 'change']) document.addEventListener(n, mira);
setInterval(() => { if (!document.hidden) mira(); }, 500);      // (también lo que se escribe dictando o rellena la app)
window.CV.borrar = {mira};
}
