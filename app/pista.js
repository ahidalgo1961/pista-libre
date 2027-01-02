{
// La pista en la vista 3D, según de qué es en los datos del campo: asfalto y hormigón, lisos y pintados; hierba, tierra y grava, con los bordes irregulares, manchas y
// rodadas, y sin pintura (casi ningún campo de tierra la tiene). El dibujo es inventado; el sitio, el largo, el ancho y el tipo de suelo, los del campo.
const CV = () => window.CV;
// base: el suelo · tonos: las manchas · roda: por donde ruedan · ralo: el borde, medio comido por el campo
const T = {
  asfalto: {n: 'asfalto', base: '#4b5563', dura: true}, hormigon: {n: 'hormigón', base: '#a3a7a8', junta: '#7f8485', dura: true},
  hierba: {n: 'hierba', base: '#6f8f45', tonos: ['#7c9c4e', '#64843d', '#8a9a55', '#5d7a3a'], roda: '#93935a', ralo: '#7a8f4d', franjas: '#789a4b'},
  tierra: {n: 'tierra', base: '#a9825a', tonos: ['#b48d65', '#9b744d', '#bd9a72', '#8f6b47'], roda: '#c0a07a', ralo: '#9a8455'},
  grava: {n: 'grava o zahorra', base: '#b3a68f', tonos: ['#c0b49e', '#a39680', '#cbc1ae', '#968a76'], roda: '#c9bfab', ralo: '#a19a72'},
  arena: {n: 'arena', base: '#cdb27f', tonos: ['#d8c094', '#c0a36f', '#e0cca4', '#b69a68'], roda: '#dcc79d', ralo: '#b5a56c'}};
const BLANCO = '#f8fafc', CAL = '#f6f3e8', ROJO = '#dc2626', BALIZA = '#fef3c7';
const tipo = t => { t = String(t || '').toLowerCase(); return /asf|tarmac|asp|mac|hard|bit|pem/.test(t) ? 'asfalto' : /horm|con/.test(t) ? 'hormigon' : /hier|gr[as]s?$|grass|^g$|turf/.test(t) ? 'hierba' : /grava|zah|gravel/.test(t) ? 'grava' : /sand|aren/.test(t) ? 'arena' : 'tierra'; };   // (sin dato: tierra; es lo más corriente en los campos que no lo dicen)
// todos los colores que salen, para que la vista los oscurezca con la luz (sol.js)
const COLORES = [...new Set([BLANCO, CAL, ROJO, BALIZA, ...Object.values(T).flatMap(t => [t.base, t.junta, t.roda, t.ralo, t.franjas, ...(t.tonos || [])])].filter(Boolean))];
// los números de la cabecera, como los reglamentarios: 9 m de alto, 3 de ancho y trazo de 0,9 [x, y desde abajo, en metros]
const b = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], g = 0.9, AB = b(0, 0, 3, g), AR = b(0, 9 - g, 3, 9), ME = b(0, 4.05, 3, 4.95), II = b(0, 0, g, 4.5), IA = b(0, 4.5, g, 9), DI = b(3 - g, 0, 3, 4.5), DA = b(3 - g, 4.5, 3, 9);
const CIF = {0: [AB, AR, II, IA, DI, DA], 1: [b(1.2, 0, 2.1, 9), [[1.2, 9], [0.3, 7.6], [0.3, 6.5], [1.2, 7.5]]], 2: [AB, [[0, 0.9], [1.1, 0.9], [3, 4.9], [3, 6], [2.1, 6]], b(2.1, 5.6, 3, 8.6), AR, b(0, 6.8, g, 9)], 3: [AB, AR, b(0.8, 4.05, 3, 4.95), DI, DA, b(0, 0, g, 2), b(0, 7, g, 9)], 4: [b(1.9, 0, 2.8, 9), b(0, 2.2, 3.4, 3.1), [[0, 3.1], [1, 3.1], [2.1, 9], [1.9, 9]]],
  5: [AB, AR, IA, b(0, 4.4, 3, 5.3), DI, b(0, 0, g, 1.8)], 6: [AB, AR, ME, II, IA, DI, b(3 - g, 7.2, 3, 9)], 7: [AR, [[0.7, 0], [1.7, 0], [3, 8.1], [2, 8.1]]], 8: [AB, AR, ME, II, IA, DI, DA], 9: [AB, AR, ME, IA, DI, DA, b(0, 0, g, 1.8)],
  L: [AB, II, IA], C: [AB, AR, II, IA], R: [II, IA, AR, ME, DA, [[1.2, 4.05], [2.2, 4.05], [3, 0], [2, 0]]]};
function rasgos(P) {
  const k = 111320 * Math.cos(P.a.lat * Math.PI / 180), dx = (P.b.lon - P.a.lon) * k, dy = (P.b.lat - P.a.lat) * 111320, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, rx = uy, ry = -ux;
  const pt = ([s, o]) => [P.a.lon + (ux * s + rx * o) / k, P.a.lat + (uy * s + ry * o) / 111320], S = T[tipo(P.sfc)], W = P.ancho / 2, f = [];
  const pol = (l, c, h) => f.push({type: 'Feature', properties: h ? {c, h} : {c}, geometry: {type: 'Polygon', coordinates: [[...l, l[0]].map(pt)]}}), rect = (s0, s1, o0, o1, c, h) => pol([[s0, o0], [s1, o0], [s1, o1], [s0, o1]], c, h);
  let z = Math.abs(Math.round(P.a.lat * 1e5) * 31 + Math.round(P.a.lon * 1e5) * 17) % 2147483647 || 1; const az = (a, b) => { z = z * 48271 % 2147483647; return a + (b - a) * z / 2147483647; };   // (siempre igual en el mismo campo)
  if (S.dura) {
    rect(0, L, -W, W, S.base);
    if (S.junta) { for (let s = 6; s < L; s += 6) rect(s, s + 0.12, -W, W, S.junta); for (let o = 0; o < W; o += 5) for (const q of o ? [-o, o] : [0]) rect(0, L, q - 0.05, q + 0.05, S.junta); }
    for (const s0 of [6, L - 36]) { const n = Math.max(2, Math.floor((W * 2 - 2.2) / 3.4)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 3.4; rect(s0, s0 + 30, o - 0.8, o + 0.8, BLANCO); } }   // umbrales
    for (let s0 = 75; s0 < L - 90; s0 += 50) rect(s0, s0 + 25, -0.5, 0.5, BLANCO);                                     // eje
  } else {
    // el borde: una línea que se come el campo a ratos y a ratos se sale
    const orilla = (e, v) => { const n = Math.max(6, Math.round(L / 9)), l = []; for (let i = 0; i <= n; i++) l.push([L * i / n + (i && i < n ? az(-2, 2) : az(-v, v)), -W - e + az(-v, v)]); for (let i = n; i >= 0; i--) l.push([L * i / n + (i && i < n ? az(-2, 2) : az(-v, v)), W + e + az(-v, v)]); return l; };
    pol(orilla(0.9, 1.1), S.ralo); pol(orilla(-0.3, 0.6), S.base);
    if (S.franjas) for (let o = -W + 0.8, i = 0; o < W - 0.8; o += 2.6, i++) if (i % 2) rect(2, L - 2, o, Math.min(W - 0.8, o + 2.6), S.franjas);   // las pasadas del cortacésped
    const mancha = (s, o, a, b, c) => { const n = 9, g = az(0, 6), l = []; for (let i = 0; i < n; i++) { const t = g + i / n * 6.283, r = az(0.65, 1.15); l.push([Math.max(1, Math.min(L - 1, s + Math.cos(t) * a * r)), Math.max(-W + 0.4, Math.min(W - 0.4, o + Math.sin(t) * b * r))]); } pol(l, c); };
    for (let i = 0; i < Math.min(260, L / 3.2); i++) mancha(az(0, L), az(-W, W), az(2, 9), az(0.5, 1.8), S.tonos[Math.floor(az(0, 3.999))]);
    // las rodadas: las tres ruedas, más gastado cerca de los extremos, donde se toca y se da la vuelta
    for (const o of [-1.1, 0, 1.1]) for (let s = 4; s < L - 4;) { const l = az(10, 34), c = Math.min(s, L - s) < L * 0.25; if (c || az(0, 1) < 0.55) { const d = o + az(-0.35, 0.35); rect(s, Math.min(L - 3, s + l), d - 0.22, d + 0.22, S.roda); } s += l + az(2, 9); }
    for (const s of [14, L - 14]) for (let i = 0; i < 5; i++) mancha(s + az(-9, 9), az(-W * 0.5, W * 0.5), az(3, 8), az(0.8, 2.2), S.roda);
  }
  // el número de cada cabecera, derecho para el que aterriza por ella; en lo que no es asfalto, encalado y más cerca del extremo. En una pista estrecha, más pequeño
  const pon = (n, s0, d) => {
    const m = /^(\d{1,2})([LRC]?)$/.exec(String(n || '')); if (!m) return; const e = Math.min(1, (W * 2 - 2) / 9), cal = S.dura ? BLANCO : CAL, cada = 5 * e;
    const fila = (t, y0) => { const x0 = -(t.length * cada - 2 * e) / 2; [...t].forEach((q, i) => { for (const l of CIF[q]) pol(l.map(([x, y]) => [s0 + d * (y0 + y * e), d * (x0 + i * cada + x * e)]), cal); }); };
    if (m[2]) fila(m[2], 0); fila(m[1].padStart(2, '0'), m[2] ? 12 * e : 0);      // (la letra, debajo del número: más cerca del umbral)
  };
  if (L > 150) { const s0 = S.dura ? 48 : 12; pon(P.na, s0, 1); pon(P.nb, L - s0, -1); }
  // balizas de borde (0,8 m de alto; rojas en los extremos): dan la medida de lo cerca que está el suelo. En tierra y hierba, mojones blancos más separados
  const paso = S.dura ? 30 : 50, n = Math.max(1, Math.round(L / paso)), e = S.dura ? 1.5 : 2.4;
  for (let i = 0; i <= n; i++) for (const o of [-W - e, W + e]) { const s0 = L * i / n; rect(s0 - 0.4, s0 + 0.4, o - 0.4, o + 0.4, i === 0 || i === n ? ROJO : S.dura ? BALIZA : BLANCO, S.dura ? 0.8 : 0.6); }
  return f;
}
CV().pista3d = {rasgos, tipo, COLORES, nombre: t => T[tipo(t)].n};
}
