{
// La unidad de las velocidades del avión: nudos o km/h, para toda la app (🗔 Ventanas o ⚙ Ajustes del simulador). Por dentro, todo sigue en
// nudos: solo cambia lo que se ve y lo que se escribe. El viento y la radio, siempre en nudos.
const KEY = 'pistalibre-unidad-vel', F = {kt: 1, kmh: 1.852};
let u = F[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'kt';
const U = {get id() { return u; }, get f() { return F[u]; }, get u() { return u === 'kmh' ? 'km/h' : 'kt'; }, OP: {kt: 'Nudos (kt)', kmh: 'km/h'},
  v: kt => Math.round((+kt || 0) * F[u]), txt: kt => `${U.v(kt)} ${U.u}`, de: x => Math.round((+x || 0) / F[u] * 10) / 10,
  pon(x) { if (!F[x] || x === u) return; u = x; localStorage.setItem(KEY, x); document.dispatchEvent(new CustomEvent('unidadvel')); window.CV.toast?.(x === 'kmh' ? 'Velocidades en km/h. El viento y la radio siguen en nudos.' : 'Velocidades en nudos.', 3500); }};
window.CV.uv = U;
}
