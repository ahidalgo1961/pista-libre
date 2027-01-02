{
// Busca una ruta que de verdad se pueda volar: rodea los montes y las zonas donde no se puede entrar, o pasa por encima si se llega a tiempo.
// Es una búsqueda A* en tres dimensiones: celdas de 1 NM (más grandes si el viaje es largo) y pisos de 300 ft. El relieve es el máximo de cada celda, no el de
// un punto, para que no se escape una cresta. Después se quitan los puntos que sobran y se comprueba cada tramo cada 0,25 NM.
// Es la reserva del motor de Ruta óptima (rutaoptima.js, camino): sirve cuando falta la previsión de viento o los datos del avión. No mira el viento, los obstáculos ni los NOTAM. No inventa nada: si el relieve o las zonas no se han podido cargar, no da ruta y lo dice
const CV = () => window.CV, rad = d => d * Math.PI / 180, FT = 3.28084, PASO = 300, MARGEN = 600;
const nm = (a, b) => { const p = rad(b.lat - a.lat), l = rad(b.lon - a.lon), h = Math.sin(p / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(l / 2) ** 2; return 6880.13 * Math.asin(Math.sqrt(h)); };
const respira = () => new Promise(r => setTimeout(r, 0));
// el relieve de una caja, leído de una vez: devuelve una función síncrona (ft) y carga las teselas que toquen
async function relieve(quiere) {
  const T = CV().perfil.tesela, n = 2 ** CV().perfil.ZT, D = new Map(), pide = new Set(quiere); let mal = 0;
  const L = [...pide]; for (let i = 0; i < L.length; i += 24) await Promise.all(L.slice(i, i + 24).map(async k => { const [x, y] = k.split('/').map(Number), d = await T(x, y); if (d) D.set(k, d); else mal++; }));
  const xy = (lat, lon) => { const la = rad(lat); return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n]; };
  return {mal, xy, alt(lat, lon) { const [xf, yf] = xy(lat, lon), x = Math.floor(xf), y = Math.floor(yf), d = D.get(`${x}/${y}`); if (!d) return null; const i = (Math.min(255, Math.floor((yf - y) * 256)) * 256 + Math.min(255, Math.floor((xf - x) * 256))) * 4; return Math.max(0, d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768) * FT; }};
}
// montículo binario: [coste, nodo]
class Cola {
  constructor() { this.c = []; this.v = []; }
  get n() { return this.c.length; }
  mete(c, v) { const C = this.c, V = this.v; let i = C.length; while (i) { const p = (i - 1) >> 1; if (C[p] <= c) break; C[i] = C[p]; V[i] = V[p]; i = p; } C[i] = c; V[i] = v; }
  saca() { const C = this.c, V = this.v, r = V[0], c = C.pop(), v = V.pop(), n = C.length; if (n) { let i = 0; for (;;) { let h = 2 * i + 1; if (h >= n) break; if (h + 1 < n && C[h + 1] < C[h]) h++; if (C[h] >= c) break; C[i] = C[h]; V[i] = V[h]; i = h; } C[i] = c; V[i] = v; } return r; }
}
// a y b: {lat, lon, elev?}. alt0: altitud de salida (ft). pref: la que se quiere llevar. kt y fpm: velocidad y subida.
// Devuelve {pts: [{lat, lon}], alts, nm, alta} o {error}
async function planifica(a, b, {alt0, tierra = false, llega = false, pref = 5500, techo = 9500, kt = 90, fpm = 500, ancho = 14, evita = [], abre = []} = {}) {
  await CV().espacios?.ensure?.(); const E = CV().espacios; if (!E?.n?.()) return {error: 'No se han podido cargar los espacios aéreos: sin ellos no busco ruta.'};
  const D = nm(a, b), c = Math.max(1, D / 130), cl = Math.cos(rad((a.lat + b.lat) / 2)), dLat = c / 60, dLon = c / 60 / cl, m = Math.ceil(ancho / c) + 1;
  const la0 = Math.min(a.lat, b.lat) - m * dLat, lo0 = Math.min(a.lon, b.lon) - m * dLon, W = Math.ceil((Math.abs(a.lon - b.lon)) / dLon) + 2 * m + 1, H = Math.ceil(Math.abs(a.lat - b.lat) / dLat) + 2 * m + 1, N = W * H;
  const cen = i => ({lat: la0 + (Math.floor(i / W) + 0.5) * dLat, lon: lo0 + (i % W + 0.5) * dLon}), cel = p => { const x = Math.floor((p.lon - lo0) / dLon), y = Math.floor((p.lat - la0) / dLat); return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; };
  const ux = (b.lon - a.lon) * cl * 60 / (D || 1), uy = (b.lat - a.lat) * 60 / (D || 1), fuera = p => { const x = (p.lon - a.lon) * cl * 60, y = (p.lat - a.lat) * 60, s = Math.max(0, Math.min(D, x * ux + y * uy)); return Math.hypot(x - s * ux, y - s * uy) > ancho; };
  // ---- el relieve: solo las teselas de la franja
  const n = 2 ** CV().perfil.ZT, need = new Set(), Z = p => { const la = rad(p.lat); return `${Math.floor((p.lon + 180) / 360 * n)}/${Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)}`; };
  const vale = new Uint8Array(N); for (let i = 0; i < N; i++) { const p = cen(i); if (fuera(p)) continue; vale[i] = 1; for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) need.add(Z({lat: p.lat + y * dLat * 0.75, lon: p.lon + x * dLon * 0.75})); }
  if (need.size > 420) return {error: 'El viaje es demasiado largo para buscarlo de una vez: hazlo por etapas, con un campo intermedio.'};
  const R = await relieve(need); if (R.mal) return {error: `No se ha podido cargar el relieve (${R.mal} de ${need.size} trozos): sin él no busco ruta.`};
  const suelo = new Float32Array(N).fill(1e9), medio = new Float32Array(N), K = Math.max(9, Math.round(c * 15));
  for (let i = 0; i < N; i++) { if (!vale[i]) continue; const p = cen(i); let mx = 0, s = 0, q = 0; for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const h = R.alt(p.lat + ((y + 0.5) / K - 0.5) * dLat * 1.3, p.lon + ((x + 0.5) / K - 0.5) * dLon * 1.3); if (h > mx) mx = h; s += h; q++; } suelo[i] = mx; medio[i] = s / q; if (i % 1500 === 0) await respira(); }
  // ---- las zonas: donde no se puede (prohibidas y clase A) y donde es mejor no pasar
  const veto = new Map(), pena = new Map(), PE = {ctr: 6, r: 3, d: 2, tsa: 2, rmz: 0.15, tma: 0.05, fauna: 0.3};
  for (const it of E.items()) {      // evita: los grupos que el piloto no quiere cruzar; abre: los nombres que sí, porque el campo está dentro
    const v = it.g === 'p' || it.c === 'A' || evita.includes(CV().rutaOptima?.grupo(it)) && !abre.includes(it.n), g = PE[it.g]; if (!v && !g || !it.bb || it.bb[2] < la0 || it.bb[0] > la0 + H * dLat || it.bb[3] < lo0 || it.bb[1] > lo0 + W * dLon) continue;
    const y0 = Math.max(0, Math.floor((it.bb[0] - la0) / dLat) - 1), y1 = Math.min(H - 1, Math.floor((it.bb[2] - la0) / dLat) + 1), x0 = Math.max(0, Math.floor((it.bb[1] - lo0) / dLon) - 1), x1 = Math.min(W - 1, Math.floor((it.bb[3] - lo0) / dLon) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!vale[i]) continue; const p = cen(i);
      if (!(v ? [[0, 0], [-0.6, -0.6], [-0.6, 0.6], [0.6, -0.6], [0.6, 0.6], [0, 0.6], [0.6, 0], [0, -0.6], [-0.6, 0]] : [[0, 0]]).some(([dx, dy]) => E.dentro(it, p.lat + dy * dLat, p.lon + dx * dLon))) continue;
      const M = v ? veto : pena, z = [E.ftAt(it.l, medio[i]) - (v ? 150 : 0), E.ftAt(it.u, medio[i]) + (v ? 150 : 0), g, it.n]; (M.get(i) || M.set(i, []).get(i)).push(z); }
  }
  // ---- la búsqueda
  const L = Math.floor(techo / PASO) + 1, A = cel(a), B = cel(b), NL = N * L, G = new Float32Array(NL).fill(Infinity), de = new Int32Array(NL).fill(-1), hecho = new Uint8Array(NL), Q = new Cola();
  const elB = CV().elevDe(b) != null ? CV().elevDe(b) * FT : medio[B], cerca = (i, p, r) => { const q = cen(i); return nm(q, p) < r; };
  const piso = new Float32Array(N); for (let i = 0; i < N; i++) piso[i] = vale[i] ? suelo[i] + MARGEN : 1e9;
  if (tierra) for (let i = 0; i < N; i++) if (vale[i] && cerca(i, a, 2)) piso[i] = Math.min(piso[i], medio[i] + 300);
  if (llega) piso[B] = Math.min(piso[B], elB + 1000);
  const l0 = Math.max(0, Math.min(L - 1, Math.round(alt0 / PASO))), malo = (i, h) => { const z = veto.get(i); return !!z && z.some(x => h >= x[0] && h <= x[1]); }, h0 = i => nm(cen(i), b);
  piso[A] = Math.min(piso[A], l0 * PASO); const dentro = malo(A, alt0);       // (si ya se está dentro de una zona, salir cuesta, pero se puede)
  const sube = Math.max(1, Math.round(fpm / kt * 60 * c / PASO)), baja = Math.max(1, Math.round(500 / kt * 60 * c / PASO)), V8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], dz = [...new Set([0, 1, -1, sube, -baja])], pl = Math.round(pref / PASO);
  G[A * L + l0] = 0; Q.mete(h0(A), A * L + l0); let fin = -1, k = 0;
  while (Q.n) {
    const s = Q.saca(); if (hecho[s]) continue; hecho[s] = 1; const i = Math.floor(s / L), l = s % L; if (++k % 40000 === 0) await respira();
    if (i === B) { fin = s; break; }
    if (i === A && l < L - 1) { const t = s + 1, g = G[s] + 2.5; if (g < G[t]) { G[t] = g; de[t] = s; Q.mete(g + h0(i), t); } }       // ganar altura dando vueltas, solo en la salida
    const x = i % W, y = (i - x) / W;
    for (const [dx, dy] of V8) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (!vale[j]) continue; const dist = c * (dx && dy ? Math.SQRT2 : 1);
      for (const d of dz) {
        const q = l + d; if (q < 0 || q >= L) continue; const h = q * PASO, t = j * L + q; if (hecho[t] || h < piso[j]) continue;
        let e = 1 + Math.abs(q - pl) * 0.02 + (h < suelo[j] + 1000 ? 0.35 : 0) + (d ? 0.03 : 0); if (malo(j, h)) { if (!dentro) continue; e += 25; }
        for (const z of pena.get(j) || []) if (h >= z[0] && h <= z[1]) e += z[2];
        const g = G[s] + dist * e; if (g < G[t]) { G[t] = g; de[t] = s; Q.mete(g + h0(j), t); }
      }
    }
  }
  if (fin < 0) {       // el paso más bajo: con el mismo mapa, qué altitud haría falta
    return {error: `No hay paso hasta ahí por debajo de ${techo} ft con ${MARGEN} ft de margen, ni buscando ${ancho} NM a cada lado.`, sinPaso: true};
  }
  const cam = []; for (let s = fin; s >= 0; s = de[s]) cam.push([Math.floor(s / L), (s % L) * PASO]); cam.reverse(); let esp = 0; while (cam.length > 1 && cam[1][0] === A) { cam.shift(); esp = cam[0][1]; }
  // ---- fuera los puntos que sobran: el tramo más largo que, comprobado de verdad, libra el relieve y las zonas
  const P = cam.map(([i, h], j) => ({...(j === 0 ? {lat: a.lat, lon: a.lon} : j === cam.length - 1 ? {lat: b.lat, lon: b.lon} : cen(i)), h})), fpn = fpm / kt * 60;
  const libre = (p, q, h, alt, sal, fnl) => {       // devuelve la altitud al final, o null
    const d = nm(p, q), n1 = Math.max(1, Math.ceil(d / 0.25)), lx = -(q.lat - p.lat) * 60 / (d || 1), ly = (q.lon - p.lon) * cl * 60 / (d || 1); let H0 = h;
    for (let j = 1; j <= n1; j++) { const f = j / n1, la = p.lat + (q.lat - p.lat) * f, lo = p.lon + (q.lon - p.lon) * f; H0 = h < alt ? Math.min(alt, h + fpn * d * f) : alt;
      if (!(sal && d * f < 2) && !(fnl && d * (1 - f) < 1)) for (const o of [-0.25, 0, 0.25]) if (R.alt(la + ly * o / 60, lo + lx * o / 60 / cl) + MARGEN - 80 > H0) return null;
      const i = cel({lat: la, lon: lo}); if (i < 0 || !vale[i]) return null; const T = medio[i]; if (!dentro) for (const z of veto.get(i) || []) if (H0 >= z[0] && H0 <= z[1] && E.hits(la, lo, ['p', 'ctr', 'tma', 'r', 'd', 'tsa', 'rmz'], true).some(it => it.n === z[3])) return null;
      for (const z of pena.get(i) || []) if (z[2] >= 0.8 && H0 >= z[0] && H0 <= z[1] && !cam.some(([ci, ch]) => ci === i && ch >= z[0] && ch <= z[1])) return null; }
    return H0;
  };
  const pts = [], alts = []; let i = 0, h = esp || alt0, ant = 0;
  while (i < P.length - 1) {
    let mejor = null; const mx = [P[i].h];
    for (let j = i + 1; j < P.length; j++) { mx.push(P[j].h); const top = Math.max(...mx); for (const al of [...new Set([Math.max(top, ant), top])]) { const r = libre(P[i], P[j], h, al, tierra && i === 0, llega && j === P.length - 1); if (r != null) { mejor = {j, al, r}; break; } } if (mejor && j - mejor.j > 25) break; }
    if (!mejor) mejor = {j: i + 1, al: Math.max(P[i].h, P[i + 1].h), r: P[i + 1].h};       // (el paso de la búsqueda, que ya está comprobado por celdas)
    pts.push(P[mejor.j]); alts.push(Math.ceil(mejor.al / 100) * 100); h = mejor.r; ant = mejor.al; i = mejor.j;
  }
  // dos tramos seguidos casi en línea y a la misma altitud, que sean uno
  for (let j = pts.length - 2; j >= 0; j--) { const p = j ? pts[j - 1] : a; if (alts[j] === alts[j + 1] && libre(p, pts[j + 1], alts[j], alts[j], tierra && j === 0, llega && j === pts.length - 2) != null && j > 0) { pts.splice(j, 1); alts.splice(j, 1); } }
  let t = 0, q = a; for (const p of pts) { t += nm(q, p); q = p; }
  return {pts: pts.map(p => ({lat: p.lat, lon: p.lon})), alts, nm: t, coste: G[fin] / Math.max(1, D), recta: D, espiral: esp > alt0 + 200 ? esp : 0};
}
// primero por la franja estrecha y a la altitud normal; si no hay paso, más ancho y más alto
CV().planifica = async (a, b, o = {}) => {
  let r = await planifica(a, b, {...o, ancho: 14, techo: 9500}); if (r.error && !r.sinPaso) return r;
  // (si por la franja estrecha hay que cruzar un CTR o una zona peligrosa, se mira si dando más rodeo se evita)
  if (r.sinPaso || r.coste > 1.35) { const q = await planifica(a, b, {...o, ancho: 32, techo: 9500}); if (!q.error && (r.sinPaso || q.coste < r.coste * 0.9)) r = q; }
  if (r.sinPaso) { r = await planifica(a, b, {...o, ancho: 32, techo: 12500}); if (!r.error) r.alto = true; }
  return r;
};
}
