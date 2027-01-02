{
// Lo que se ve en el aire de «La ruta en 3D» (ruta3d.js): el avión, y las nubes, la lluvia y el viento previstos. Aquí solo se hacen las formas; las dibuja ruta3d.js.
const CV = () => window.CV, NM = 1852, D2R = Math.PI / 180;
const azar = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };       // (siempre el mismo para el mismo sitio: las nubes no bailan al volver a pintar)

// ---------- el avión: un Aeroprakt A-32, en metros (derecha, delante, arriba) ----------
// Envergadura 9,45, largo 6,27, alto 2,22, superficie alar 12,83 m² y vía 1,75: las del manual de vuelo. Lo demás (secciones del fuselaje, cola, montantes) es aproximado, a ojo por fotos.
// Cada vértice: posición, normal y color
function avion() {
  const o = [], B = [0.93, 0.94, 0.96], Z = [0.1, 0.3, 0.66], V = [0.1, 0.17, 0.27], N = [0.16, 0.17, 0.2], G = [0.62, 0.65, 0.7];
  const re = (a, b) => a.map((v, i) => v - b[i]), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tri = (a, b, c, col, na, nb, nc) => { const n = na || cr(re(b, a), re(c, a)); for (const [p, q] of [[a, n], [b, nb || n], [c, nc || n]]) { const l = Math.hypot(...q) || 1; o.push(...p, q[0] / l, q[1] / l, q[2] / l, ...col); } };
  const cua = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  // el fuselaje: secciones [y, media anchura, abajo, arriba], de morro a cola
  const S = [[2.02, .13, -.16, .12], [1.86, .33, -.38, .22], [1.45, .43, -.5, .31], [.98, .52, -.56, .4], [.5, .6, -.58, .76], [.12, .62, -.57, .97], [-.55, .62, -.54, .99], [-1.2, .53, -.4, .92], [-1.85, .34, -.14, .68], [-2.8, .2, .03, .48], [-4.1, .08, .17, .37]], K = 20;
  const P = S.map(([y, w, a, b]) => Array.from({length: K}, (_, k) => { const t = k / K * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), e = .8, x = w * Math.sign(c) * Math.abs(c) ** e, z = Math.sign(s) * Math.abs(s) ** e, h = (b - a) / 2; return {p: [x, y, (a + b) / 2 + h * z], n: [c / w, 0, s / h], z}; }));
  const cristal = (i, z) => i === 3 ? z > .35 : i === 4 ? z > -.05 : i === 5 || i === 6 ? z > -.05 && z < .72 : i === 7 ? z > .3 && z < .9 : false;
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < K; k++) { const a = P[i][k], b = P[i][(k + 1) % K], c = P[i + 1][(k + 1) % K], d = P[i + 1][k], z = (a.z + b.z) / 2, q = cristal(i, z) ? V : z < -.45 ? Z : B; tri(a.p, b.p, c.p, q, a.n, b.n, c.n); tri(a.p, c.p, d.p, q, a.n, c.n, d.n); }
  for (let k = 0; k < K; k++) { tri([0, 2.2, -.02], P[0][k].p, P[0][(k + 1) % K].p, Z); tri([0, -4.17, .27], P.at(-1)[k].p, P.at(-1)[(k + 1) % K].p, B); }
  // un plano (ala, estabilizador o deriva): dos perfiles [borde de ataque, borde de salida], con su grueso g hacia u
  const plano = (r, t, u, g, col, pt) => { const f = ([a, b], k) => { const m = a.map((v, i) => v + (b[i] - v) * .3), h = u.map(v => v * g * k / 2); return [a, m.map((v, i) => v + h[i]), b, m.map((v, i) => v - h[i])]; }, R = f(r, 1), T = f(t, .7); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; cua(R[i], R[j], T[j], T[i], col); } cua(...T, pt || col); };
  for (const s of [-1, 1]) {
    plano([[0, .16, .99], [0, -1.22, .95]], [[s * 4.2, .16, 1.1], [s * 4.2, -1.22, 1.06]], [0, 0, 1], .2, B); plano([[s * 4.2, .16, 1.1], [s * 4.2, -1.22, 1.06]], [[s * 4.725, -.02, 1.12], [s * 4.725, -1.12, 1.09]], [0, 0, 1], .14, Z);
    plano([[0, -3.42, .33], [0, -4.1, .31]], [[s * 1.42, -3.52, .33], [s * 1.42, -4.08, .31]], [0, 0, 1], .08, B, Z);
    const tubo = (a, b, w, col) => { plano([[a[0], a[1] + w, a[2]], [a[0], a[1] - w, a[2]]], [[b[0], b[1] + w, b[2]], [b[0], b[1] - w, b[2]]], [s * .7, 0, .7], w * .9, col); };
    tubo([s * .5, -.3, -.42], [s * 2.35, -.38, .98], .06, B); tubo([s * .4, -.45, -.46], [s * .87, -.47, -.76], .07, G);
  }
  plano([[0, -2.75, .42], [0, -4.0, .34]], [[0, -3.72, 1.24], [0, -4.17, 1.24]], [1, 0, 0], .1, Z);
  // las ruedas carenadas y la pata de morro
  const huevo = (c, r, col) => { const A = 8, C = 10, q = (i, j) => { const u = i / A * Math.PI, v = j / C * 2 * Math.PI, n = [Math.sin(u) * Math.cos(v), Math.cos(u), Math.sin(u) * Math.sin(v)]; return [c.map((x, k) => x + n[k] * r[k]), n.map((x, k) => x / r[k])]; }; for (let i = 0; i < A; i++) for (let j = 0; j < C; j++) { const [a, na] = q(i, j), [b, nb] = q(i + 1, j), [d, nd] = q(i + 1, j + 1), [e, ne] = q(i, j + 1); tri(a, b, d, col, na, nb, nd); tri(a, d, e, col, na, nd, ne); } };
  for (const [x, y] of [[-.875, -.47], [.875, -.47], [0, .8]]) { huevo([x, y - .06, -.76], [.1, .36, .15], B); huevo([x, y, -.83], [.055, .15, .15], N); }
  plano([[0, .9, -.5], [0, .76, -.5]], [[0, .86, -.76], [0, .74, -.76]], [1, 0, 0], .07, G);
  for (let k = 0; k < 3; k++) { const a = (k / 3 + .25) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = (r, w) => [c * r - s * w, 2.07, s * r + c * w]; cua(e(.1, -.05), e(.1, .05), e(.86, .04), e(.86, -.04), N); }
  return new Float32Array(o);
}

// ---------- las nubes: borlas [x, y, z, radio, medio grueso, opacidad, semilla] (m) ----------
// En cada casilla, y en cada altura con nubes previstas, hay borla o no según la parte de cielo cubierta: con un 30 %, en 3 casillas de cada 10. aire(x, y) da el cielo de ese sitio (vientos.js)
function nubes(M, aire, tam) {
  const o = [], paso = Math.max(M.lado / tam, 1.1 * NM), nx = Math.max(2, Math.round(M.W / paso)), ny = Math.max(2, Math.round(M.H / paso)), px = M.W / nx, py = M.H / ny, r = Math.max(px, py) * .92;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -M.W / 2 + (i + .5) * px, y = -M.H / 2 + (j + .5) * py, c = aire(x, y); if (!c) continue; let q = null; const g = c.suelo, mete = () => { if (!q) return; const h = (q.hi - q.lo) / 2; o.push(x + (azar(i, j, 7) - .5) * px * .7, y + (azar(i, j, 11) - .5) * py * .7, (q.hi + q.lo) / 2, r * (.85 + .3 * azar(i, j, 3)), Math.max(130, h * 1.15), .3 + .5 * q.c / 100, azar(i, j, q.k)); q = null; };
    c.capas.forEach((l, k) => { const lo = Math.max(l.lo, g + 30), hi = Math.min(l.hi, M.tope), si = l.c >= 10 && hi - lo > 40 && azar(i, j, 20 + (k >> 1)) < Math.max(.12, l.c >= 85 ? 1 : l.c / 100); if (!si) return mete(); if (q && hi - q.lo > 1500) mete(); if (q) { q.hi = hi; q.c = Math.max(q.c, l.c); } else q = {lo, hi, c: l.c, k}; }); mete();
  }
  return o;
}
// la lluvia: rayas de la base de la nube al suelo [de, a, color, opacidad, grueso]; más cuanto más llueve. Con el suelo a 0,5 °C o menos, nieve: trazos cortos y blancos
function lluvia(M, aire, tam) {
  const L = [], paso = Math.max(M.lado / tam, 1.1 * NM), nx = Math.max(2, Math.round(M.W / paso)), ny = Math.max(2, Math.round(M.H / paso)); let n = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = -M.W / 2 + (i + .5) * M.W / nx, cy = -M.H / 2 + (j + .5) * M.H / ny, c = aire(cx, cy); if (!c || !(c.lluvia >= .1)) continue; n++; const b = c.capas.find(l => l.c >= 40 && l.hi > c.suelo + 300), z1 = Math.min(M.tope, Math.max(c.suelo + 400, b ? (Math.max(b.lo, c.suelo) + b.hi) / 2 : c.suelo + 1500)), nieve = c.t != null && c.t <= .5, m = Math.min(12, 3 + Math.round(c.lluvia * 4));
    for (let k = 0; k < m; k++) { const x = cx + (azar(i, j, 40 + k) - .5) * M.W / nx, y = cy + (azar(i, j, 60 + k) - .5) * M.H / ny, h = z1 - c.suelo; if (nieve) for (let s = 0; s < 4; s++) { const z = c.suelo + h * (s + azar(i, k, 80 + s)) / 4; L.push(x, y, z, x, y, z + h * .025, 1, 1, 1, .85, 2.6); } else { const f = azar(i, j, 90 + k) * .25; L.push(x, y, c.suelo + h * f * .3, x, y, c.suelo + h * (.75 + f), .5, .74, 1, .62, 1.5); } }
  }
  return {L, n};
}
// una flecha de viento: hacia dónde va (dir es de dónde viene), centrada en p; tumbada y de canto, para que se vea también de lado
function flecha(p, dir, l, ex, col, a) {
  const t = (dir + 180) * D2R, u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]], F = [], P = (s, w, k) => k ? [p[0] + u[0] * s, p[1] + u[1] * s, p[2] + w / ex] : [p[0] + u[0] * s + v[0] * w, p[1] + u[1] * s + v[1] * w, p[2]], T = (...q) => q.forEach(x => F.push(...x, ...col, a)), c = Math.min(l * .42, l), g = l * .075, e = l * .2;
  for (const k of [0, 1]) { T(P(-l / 2, -g, k), P(-l / 2, g, k), P(l / 2 - c, g, k)); T(P(-l / 2, -g, k), P(l / 2 - c, g, k), P(l / 2 - c, -g, k)); T(P(l / 2 - c, -e, k), P(l / 2 - c, e, k), P(l / 2, 0, k)); }
  return F;
}
CV().cielo3d = {avion: () => CV().aeronaves?.actual?.modelo === 's6' ? CV().s6.exterior() : avion(), nubes, lluvia, flecha};
}
