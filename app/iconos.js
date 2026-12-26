{
// Los aviones ligeros vistos desde arriba, proa al norte y centrados en su sitio (viewBox -16 -16 32 32). El tuyo, el Aeroprakt A-32: ala alta y recta de punta a punta
// (9,4 m) con las puntas redondeadas, cabina ancha en forma de gota, cola muy fina, estabilizador de una pieza y hélice delante. Los demás: ala alta (Cessna, P92, Savannah) y ala
// baja (Piper, P2002). Nada de flechas en las alas, que es lo que los hacía parecer aviones de línea.
const ala = (y, c, p = c) => { const r = 1.3; return `M0 ${y}L${14.6 - r} ${y + (c - p) / 2}Q14.9 ${y + (c - p) / 2} 14.9 ${y + (c - p) / 2 + r}V${y + (c + p) / 2 - r}Q14.9 ${y + (c + p) / 2} ${14.6 - r} ${y + (c + p) / 2}L0 ${y + c}L${r - 14.6} ${y + (c + p) / 2}Q-14.9 ${y + (c + p) / 2} -14.9 ${y + (c + p) / 2 - r}V${y + (c - p) / 2 + r}Q-14.9 ${y + (c - p) / 2} ${r - 14.6} ${y + (c - p) / 2}Z`; };
const cola = (y, a, c) => `M${-a + 0.9} ${y}H${a - 0.9}Q${a} ${y} ${a} ${y + 0.9}V${y + c - 0.7}Q${a} ${y + c} ${a - 0.7} ${y + c}H${-a + 0.7}Q${-a} ${y + c} ${-a} ${y + c - 0.7}V${y + 0.9}Q${-a} ${y} ${-a + 0.9} ${y}Z`;
const F = {
  a32: {al: ala(-4.6, 4.7), fu: 'M0-9.6C1.2-9.6 1.8-8.6 2.1-7.2L2.7-3.6C2.8-1 1.9 1.6 1.2 4L.75 11.6Q0 12.6-.75 11.6L-1.2 4C-1.9 1.6-2.8-1-2.7-3.6L-2.1-7.2C-1.8-8.6-1.2-9.6 0-9.6Z', co: cola(9, 4.7, 2.3), vi: 'M-1.75-6.9Q0-7.7 1.75-6.9L2.15-4.6H-2.15Z', he: -10.1},
  // Rans Coyote II: ala recta de 10,5 m en montantes, muy adelantada; fuselaje de tela que se afila derecho hasta la cola y morro puntiagudo
  s6: {al: ala(-5, 4.1, 3.9), fu: 'M0-10.6C.7-10.6 1.2-9.6 1.6-8.2L2.2-4.8 2.2-.6 1.5 3 .7 10.8Q0 11.8-.7 10.8L-1.5 3-2.2-.6-2.2-4.8-1.6-8.2C-1.2-9.6-.7-10.6 0-10.6Z', co: cola(8.2, 4.3, 3), vi: 'M-1.7-6.9Q0-7.5 1.7-6.9L2-5H-2Z', he: -10.7},
  alta: {al: ala(-4.8, 4.9, 4.1), fu: 'M0-10C1.4-10 2-9 2.1-7.6L2.2-1 1.1 5 .8 12Q0 12.8-.8 12L-1.1 5-2.2-1-2.1-7.6C-2-9-1.4-10 0-10Z', co: cola(9.2, 5, 2.6), vi: 'M-1.7-6.6Q0-7.3 1.7-6.6L1.9-4.8H-1.9Z', he: -10.4},
  baja: {al: ala(-3.8, 5.2, 3.7), fu: 'M0-10.6C1.2-10.6 1.7-9.6 1.8-8.2L2-1 1 6 .7 12Q0 12.8-.7 12L-1 6-2-1-1.8-8.2C-1.7-9.6-1.2-10.6 0-10.6Z', co: cola(9.2, 4.8, 2.5), vi: 'M-1.3-4.9Q0-5.7 1.3-4.9L1.5.4Q0 1-1.5.4Z', he: -11}};
// [n]: cuál · c: color · t: tamaño en píxeles
const MIO = '#fdb40c';   // el amarillo del A-32 de verdad
function ligero(n, c, t, g = null) {
  const f = F[n] || F.alta, d = f.al + f.fu + f.co, he = `M-3.4 ${f.he}H3.4`;
  return `<svg viewBox="-16 -16 32 32" width="${t}" height="${t}"${g == null ? '' : ` style="transform:rotate(${g}deg)"`}><path d="${d}${he}" fill="#fff" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="${he}" fill="none" stroke="#1f2937" stroke-width="1" stroke-linecap="round"/>${c === MIO ? `<path d="${d}" fill="#3b2a05" stroke="#3b2a05" stroke-width="1.1" stroke-linejoin="round"/>` : ''}<path class="cu" d="${d}" fill="${c}"/>`
    + `<path d="${n === 'baja' ? '' : f.al}" fill="#000" opacity=".12"/><path d="${f.vi}" fill="#1f2937" opacity=".75"/><path d="M-13.4 ${n === 'baja' ? 0.3 : -0.9}H-7M7 ${n === 'baja' ? 0.3 : -0.9}H13.4M0 7V12" fill="none" stroke="#000" stroke-width=".6" opacity=".35"/></svg>`;
}
window.CV.iconos = {MIO, ligero, de: t => /a-?32|vixxen/i.test(t || '') ? 'a32' : /coyote|rans|s-?6e?s?\b/i.test(t || '') ? 's6' : /piper|pa-?\d|p200|robin|dr-?4|p2002|sirius|cirrus|sr2/i.test(t || '') ? 'baja' : 'alta'};
}
