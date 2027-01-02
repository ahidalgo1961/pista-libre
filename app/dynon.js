{
// El Dynon SkyView como fuente de sensores.js: emite por su wifi lo que mide (aire, actitud, motor y combustible). Aquí se entienden sus líneas, según el apéndice E del manual de instalación del
// SkyView: posiciones fijas, cifras sin coma decimal, X donde no hay dato y, al final, la suma de comprobación. Una línea con la suma mal, o de una versión que no se conoce, no se usa.
const CV = () => window.CV, GAL = 3.785411784, PSI = 0.0689476, INHG = 33.8639;

// ---------- las líneas ----------
const LARGO = {1: ['1', 72], 2: ['2', 91], 3: ['2', 223]};      // tipo: versión que se conoce y longitud sin el fin de línea
const suma = l => { let s = 0; for (let i = 0; i < l.length - 2; i++) s += l.charCodeAt(i); return (s & 255).toString(16).toUpperCase().padStart(2, '0'); };
function lee(l) {
  const L = LARGO[l[1]]; if (l[0] !== '!' || !L) return {mal: 'no es una línea del Dynon'};
  if (l[2] !== L[0] || l.length !== L[1]) return {mal: `tipo ${l[1]} versión ${l[2]} con ${l.length} caracteres: no la conozco`};
  if (suma(l) !== l.slice(-2).toUpperCase()) return {mal: 'la suma no cuadra'};
  const n = (p, w, k = 1) => { const t = l.slice(p - 1, p - 1 + w); return /^[+-]?\d+$/.test(t) ? +t / k : null; };      // (posiciones desde 1, como en el manual)
  const con = (v, f) => v == null ? null : f(v);
  if (l[1] === '1') return {tipo: 'aire', v: {cabeceo: n(12, 4, 10), alabeo: n(16, 5, 10), rumboM: n(21, 3), ias: n(24, 4, 10), pa: n(28, 6), giro: n(34, 4, 10), g: n(41, 3, 10), aoa: n(44, 2), vs: con(n(46, 4), v => v * 10), oat: n(50, 3), tas: n(53, 4, 10),
    qnh: con(n(57, 3), v => (27.5 + v / 100) * INHG), da: n(60, 6), vientoM: n(66, 3), vientoKt: n(69, 2)}};
  if (l[1] === '2') return {tipo: 'sistema', v: {rumboSel: n(12, 3), altSel: con(n(15, 5), v => v * 10), ap: con(n(41, 1), v => v > 0)}};
  const sondas = []; for (let i = 0; i < 14; i++) { const v = n(68 + 4 * i, 4); if (v != null) sondas.push([`t${i + 1}`, `Sonda ${i + 1}`, v, '°C', 0]); }
  const U = {C: [10, '°C', 0], P: [10 / PSI, 'bar', 1], G: [10 / GAL, 'L', 0], V: [100, 'V', 1]};
  for (let i = 0; i < 13; i++) { const v = n(124 + 6 * i, 5), u = U[l[128 + 6 * i]]; if (v != null && u) sondas.push([`e${i + 1}`, `Entrada ${i + 1}`, v / u[0], u[1], u[2]]); }
  const lit = p => con(n(p, 3, 10), v => v * GAL);
  return {tipo: 'motor', v: {aceP: con(n(12, 3), v => v * PSI), aceT: n(15, 4), rpm: con(n(19, 4), v => Math.max(v, n(23, 4) || 0)), map: n(27, 3, 10), consumo: con(lit(30), v => Math.max(0, v - (lit(33) || 0))), combP: con(n(36, 3, 10), v => v * PSI),
    combI: lit(39), combD: lit(42), comb: lit(45), volt: n(48, 3, 10), amp: n(54, 4, 10), horas: n(58, 5, 10), potencia: n(218, 3), sondas}};
}
const f = CV().sensores.fuente({id: 'dynon', nombre: 'Dynon SkyView', d: 'Une el teléfono a la wifi del SkyView y enciéndelo.', plugin: 'Dynon', clave: 'pistalibre-dynon', pri: 1, lee, pista: 'En el SkyView: SETUP MENU → SYSTEM SETUP → DATA LOG → NETWORK SERIAL DATA STREAM, en TCP o UDP (programa 16.4 o posterior; el puerto es siempre el 49155).'});
CV().dynon = {lee, mete: L => CV().sensores.mete(f, L)};
}
