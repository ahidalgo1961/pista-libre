{
// Toda ventana tiene su aspa para cerrarla (#62, Agustín, 30/12/2026). Las ventanas con showModal() que no la traigan de su módulo reciben aquí una,
// arriba a la derecha. Tocarla es como la tecla Escape: si la ventana no deja cerrarse así (cancela el «cancel»), no se cierra. Los carteles la llevan de carteles.js.
// Cuenta como aspa: .v2x, .tcerrar, .tx o un botón que sea solo ✕ o ×. Una ventana que de verdad no se pueda cerrar lleva data-sin-aspa.
const ASPA = '.v2x, .tcerrar, .tx';
const tiene = d => !!d.querySelector(ASPA) || [...d.querySelectorAll('button')].some(b => /^[✕×✖]$/.test(b.textContent.trim()));
function mira() {
  for (const d of document.querySelectorAll('dialog[open]')) {
    if (d.dataset.sinAspa != null || tiene(d)) continue;
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'v2x aspa62', textContent: '✕', title: 'Cerrar esta ventana'}); b.setAttribute('aria-label', 'Cerrar esta ventana');
    b.onclick = e => { e.stopPropagation(); const c = new Event('cancel', {cancelable: true}); d.dispatchEvent(c); if (!c.defaultPrevented) d.close(); };
    d.prepend(b); window.CV?.log?.('ventana', `aspa puesta en ${d.className || 'una ventana'}`);
  }
}
new MutationObserver(mira).observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['open']});
setInterval(mira, 1000);      // (las que cambian su contenido al abrirse)
window.Aspas = {mira};
}
