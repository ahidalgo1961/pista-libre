{
// La manga de viento en la vista 3D: junto a la cabecera de la pista en uso (al final de ella, antes de despegar), con su poste, su aro y sus cinco franjas. Señala adónde va el
// viento del campo y se hincha según lo fuerte que sople: caída con calma, a medias con 5 a 8 kt y tiesa con 15 o más; con rachas, se mueve más.
// De cerca tiene su tamaño (3,6 m, en un poste de 6); de lejos se agranda, y se aparta de la pista, para poder leerla desde la final.
// El sitio es inventado (no hay datos de dónde está la de cada campo).
const CV = () => window.CV, G = Math.PI / 180, KEY = 'pistalibre-vista-manga';
const LARGO = 3.6, POSTE = 6, R0 = 0.45, R1 = 0.2, N = 15, M = 14;
let on = localStorage.getItem(KEY) !== '0', cv = null, suav = null, dato = null, tD = 0, salida = false, izq = false;
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// la malla: anillos desde el aro hacia la punta. u: hacia dónde va (rumbo), kt: fuerza, t: segundos
function anillos(u, kt, racha, t) {
  const f = lim(kt / 15, 0, 1), agita = 0.25 + racha / 12 + f * 0.5, A = []; let p = [0, 0, 0];
  for (let i = 0; i <= N; i++) {
    const s = i / N, lleno = 1 - ss(f * 1.25 - 0.3, f * 1.25 + 0.25, s);                       // hasta dónde llega hinchada
    const el = -(4 + 78 * (1 - lleno)) * G + Math.sin(t * (3.1 + f * 4) - s * 5) * 0.09 * agita * s * (0.4 + f), az = u * G + Math.sin(t * 1.7 - s * 2.6) * 0.13 * agita * s + Math.sin(t * 0.63) * 0.09 * (1.15 - f);
    const d = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)], a = [Math.cos(az), -Math.sin(az), 0], b = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
    const r = R0 + (R1 - R0) * s, ra = r * (0.55 + 0.45 * lleno) * (1 + 0.05 * Math.sin(t * 9 - s * 9) * agita), rb = r * (0.28 + 0.72 * lleno);
    A.push({c: p, a, b, ra, rb, d}); const h = LARGO / N; p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h];
  }
  return A;
}
const NAR = [234, 88, 12], BLA = [248, 250, 252], SOL = [0.45, -0.35, 0.82];
const tinta = (c, l) => `rgb(${c.map(v => Math.round(lim(v * l, 0, 255))).join()})`;

function cuadro(mapa, c, s) {
  const P = on && c && !s.real ? CV().pistaCerca?.() : null, w = P ? CV().simVientoEn?.(P.a.lat, P.a.lon, P.elev) : null;
  const fuera = () => { if (cv) cv.hidden = true; suav = null; };
  if (!P) return fuera();
  const box = mapa.getContainer(), W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  // a la izquierda o a la derecha de la pista: por fuera del circuito, a 120 m de la cabecera
  const kx = 111320 * Math.cos(c.lat * G), dx = (P.b.lon - P.a.lon) * kx, dy = (P.b.lat - P.a.lat) * 111320, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, lado = salida && izq ? -1 : P.lado === 'D' ? -1 : 1;
  // en tierra y al despegar, al final de la pista, que es lo que miras antes de meter gases; en vuelo, junto a la cabecera
  if (s.suelo) { salida = true; izq = s.gs < 1 || izq; } else if (salida && (s.fase && !/costado|aire/.test(s.fase) || s.alt > P.elev + 600)) salida = izq = false;
  const al = salida ? L - 40 : 120, bx = (P.a.lon - c.lon) * kx + ux * al, by = (P.a.lat - c.lat) * 111320 + uy * al, dist = Math.hypot(bx, by); if (dist > 3 * 1852) return fuera();
  const f = H / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * G), quiere = Math.min(W, H) * (0.10 + 0.07 * ss(4500, 700, dist)), S = Math.max(1, quiere * dist / (f * LARGO)), ap = P.ancho / 2 + 14 + S * LARGO * 1.35;
  const alza = POSTE - (POSTE - 2.9) * ss(1, 6, S);   // agrandada, con el poste más corto: que no se salga por arriba ni tape
  const pie = [bx + uy * ap * lado, by - ux * ap * lado], z0 = (mapa.queryTerrainElevation?.([c.lon + pie[0] / kx, c.lat + pie[1] / 111320]) ?? c.alt - 2) - c.alt;
  const ch = Math.cos(c.hdg * G), sh = Math.sin(c.hdg * G), cp = Math.cos(c.cab * G), sp = Math.sin(c.cab * G), cb = Math.cos(c.bank * G), sb = Math.sin(c.bank * G);
  const pr = (x, y, z) => { const E = pie[0] + x * S, Y = pie[1] + y * S, U = z0 + z * S, ad = E * sh + Y * ch, de = E * ch - Y * sh, Z = ad * cp + U * sp, y0 = U * cp - ad * sp; if (Z < 3) return null; const X = de * cb - y0 * sb, V = de * sb + y0 * cb; return [W / 2 + f * X / Z, H / 2 - f * V / Z, Z]; };
  const base = pr(0, 0, 0), alto = pr(0, 0, alza); if (!base || !alto || alto[0] < -200 || alto[0] > W + 200) return fuera();
  if (!cv || !box.contains(cv)) { cv?.remove(); cv = Object.assign(document.createElement('canvas'), {className: 'svtraf svosc'}); box.append(cv); }
  cv.hidden = false; const dpr = (CV().grafica?.dpr ?? 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round';
  // el viento, suavizado (que no dé saltos)
  const kt = w?.kt || 0, hacia = ((w?.dir ?? 0) + 180) % 360; if (!suav) suav = {kt, u: hacia, t: performance.now(), fase: Math.random() * 100};
  const ah = performance.now(), dt = Math.min(0.2, (ah - suav.t) / 1000); suav.t = ah; suav.kt += (kt - suav.kt) * Math.min(1, dt * 1.2); suav.u += (((hacia - suav.u) % 360 + 540) % 360 - 180) * Math.min(1, dt * 1.2); if (!CV().simPausado?.()) suav.fase += dt;
  const A = anillos(suav.u, suav.kt, w?.g ? Math.max(0, w.g - w.kt) : suav.kt * 0.15, suav.fase);
  // la sombra y la zapata, el poste (con su brillo) y el aro
  const an = Math.max(1.2, f * 0.09 * S / base[2]), gr = g.createLinearGradient(base[0] - an, 0, base[0] + an, 0); gr.addColorStop(0, '#6b7280'); gr.addColorStop(0.35, '#f3f4f6'); gr.addColorStop(1, '#4b5563');
  g.fillStyle = '#00000040'; g.beginPath(); g.ellipse(base[0], base[1], an * 3.2, an * 0.9, 0, 0, 7); g.fill(); g.fillStyle = '#9ca3af'; g.beginPath(); g.ellipse(base[0], base[1], an * 1.7, an * 0.6, 0, 0, 7); g.fill();
  g.fillStyle = gr; g.beginPath(); g.moveTo(base[0] - an * 0.62, base[1]); g.lineTo(alto[0] - an * 0.42, alto[1]); g.lineTo(alto[0] + an * 0.42, alto[1]); g.lineTo(base[0] + an * 0.62, base[1]); g.fill();
  const pt = (q, k) => { const o = k / M * 2 * Math.PI, C = Math.cos(o) * q.ra, Se = Math.sin(o) * q.rb; return [q.c[0] + q.a[0] * C + q.b[0] * Se + A[0].d[0] * 0.25, q.c[1] + q.a[1] * C + q.b[1] * Se + A[0].d[1] * 0.25, q.c[2] + q.a[2] * C + q.b[2] * Se + alza - 0.35]; };
  const X = A.map(q => Array.from({length: M}, (_, k) => { const p = pt(q, k); return {p, s: pr(...p)}; })); if (X.some(r => r.some(v => !v.s))) return;
  // caras, de la más lejana a la más cercana
  const caras = []; for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = X[i][k], b = X[i][(k + 1) % M], c2 = X[i + 1][(k + 1) % M], d = X[i + 1][k]; caras.push({q: [a, b, c2, d], z: (a.s[2] + b.s[2] + c2.s[2] + d.s[2]) / 4, i, k}); }
  caras.sort((a, b) => b.z - a.z);
  for (const e of caras) {
    const [a, b, c2, d] = e.q.map(v => v.s), o = (e.k + 0.5) / M * 2 * Math.PI, q = A[e.i], n = [0, 1, 2].map(j => q.a[j] * Math.cos(o) * q.rb + q.b[j] * Math.sin(o) * q.ra), m = Math.hypot(...n) || 1, luz = (n[0] * SOL[0] + n[1] * SOL[1] + n[2] * SOL[2]) / m;
    const vx = pie[0] + e.q[0].p[0] * S, vy = pie[1] + e.q[0].p[1] * S, vz = z0 + e.q[0].p[2] * S, dentro = e.i < 3 && n[0] * vx + n[1] * vy + n[2] * vz > 0;   // la cara de dentro: su normal se aleja de ti
    // tela al trasluz: nunca del todo oscura, con un pliegue suave a lo largo
    const l = (dentro ? 0.5 : 0.74 + 0.3 * Math.max(-0.35, luz)) + 0.035 * Math.sin(e.k * 2.7 + e.i * 0.8 + suav.fase * 3), col = Math.floor(e.i / 3) % 2 ? BLA : NAR;
    g.fillStyle = g.strokeStyle = tinta(col, l); g.lineWidth = 0.7; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); g.stroke();
  }
  g.lineWidth = Math.max(1, an * 0.45); g.strokeStyle = '#e5e7eb'; g.beginPath(); X[0].forEach((v, k) => k ? g.lineTo(v.s[0], v.s[1]) : g.moveTo(v.s[0], v.s[1])); g.closePath(); g.stroke();
  g.lineWidth = Math.max(1, an * 0.35); g.beginPath(); for (const k of [0, Math.floor(M / 2)]) { g.moveTo(alto[0], alto[1]); g.lineTo(X[0][k].s[0], X[0][k].s[1]); } g.stroke();
}
CV().manga3d = {cuadro, anillos, get on() { return on; }, pon(v) { on = !!v; localStorage.setItem(KEY, v ? '1' : '0'); }};
}
