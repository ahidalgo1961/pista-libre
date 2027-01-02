{
// Rodar por el aeródromo en el simulador (encargo de Agustín, 29/12/2026): del aparcamiento al punto de espera, entrar en pista, y al aterrizar, salir de ella y volver a aparcar.
// Las calles, los puntos de espera y las plataformas son los de OpenStreetMap (data/rodaje.json, scripts/build_rodaje.py). Lo que no está ahí no se inventa: se dice, y se rueda por la pista.
//  · Con el avión solo, rueda él por la calle, despacio (15 kt como mucho, menos en las curvas), y SIEMPRE se para en el punto de espera: a la pista se entra cuando tú lo dices.
//  · Con los mandos en la mano, lo llevas tú: gas para andar, a cero frena, y los pedales (o la palanca a los lados) para girar.
//  · Sin marca en los datos, el punto de espera se pone a la distancia del eje que pide la pista por su largo (30, 40 o 75 m), y se dice que es aproximado.
// Todo en metros alrededor del sitio del campo: x al este, y al norte.
const CV = () => window.CV, S = () => CV().simEstado?.(), esc = t => CV().esc(String(t ?? '')), R = Math.PI / 180, MD = 111195, KT = 1.94384, hy = Math.hypot, n360 = v => (v % 360 + 360) % 360, dif = (a, b) => (a - b + 540) % 360 - 180, h3 = v => String(Math.round(v / 10) * 10 % 360 || 360).padStart(3, '0');
const VMAX = 15 / KT, FRENO = 0.8, LADO = 0.8;      // m/s, m/s² y m/s² de lado en las curvas
const D = {}; const datos = fr => D[fr] ||= fetch(`data/rodaje${fr ? '_fr' : ''}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => d.campos).catch(e => { D[fr] = null; CV().log?.('red', `calles de rodaje: ${e.message}`, 2); throw e; });

// ---------- el campo, en un grafo ----------
const G = new Map(); let C = {};      // C: los datos crudos, por país
async function campo(a) {
  if (G.has(a.id)) return G.get(a.id); await CV().planta.carga(a.pais === 'FR'); const d = C[a.pais === 'FR'] ||= await datos(a.pais === 'FR'); const g = grafo(a, d[a.id] || {}); G.set(a.id, g); return g;
}
const traza = (l, k) => { const o = []; let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { y += l[i]; x += l[i + 1]; o.push({x: x * 1e-6 * MD * k, y: y * 1e-6 * MD, c: `${x},${y}`}); } return o; };
function grafo(a, d) {
  const k = Math.cos(a.lat * R), N = [], A = [], ix = new Map(), nodo = p => { if (p.c && ix.has(p.c)) return ix.get(p.c); N.push({x: p.x, y: p.y}); A.push([]); if (p.c) ix.set(p.c, N.length - 1); return N.length - 1; };
  const une = (i, j, o) => { if (i === j) return; const l = hy(N[i].x - N[j].x, N[i].y - N[j].y); A[i].push({j, l, ...o}); A[j].push({j: i, l, ...o}); };
  const P = CV().planta.pistas(a).filter(p => p.real && p.l > 0).map((p, r) => { const u = {x: Math.sin(p.h * R), y: Math.cos(p.h * R)}; return {r, E: p.E, h: p.h, l: p.l, w: Math.max(4, (p.a || 18) / 2), u, a: {x: p.c[0] - u.x * p.l / 2, y: p.c[1] - u.y * p.l / 2}, t: [[0], [p.l]], esp: p.l < 800 ? 30 : p.l < 1200 ? 40 : 75}; });
  const enEje = (p, q) => { const dx = q.x - p.a.x, dy = q.y - p.a.y; return {t: dx * p.u.x + dy * p.u.y, o: dx * p.u.y - dy * p.u.x}; }, pto = (p, t) => ({x: p.a.x + p.u.x * t, y: p.a.y + p.u.y * t});
  const L = (d.c || []).map(([n, t]) => ({n, p: traza(t, k)}));
  for (const c of L) {
    const I = c.p.map(nodo);
    for (let i = 1; i < I.length; i++) {
      // donde la calle cruza el eje de una pista
      let cor = []; for (const p of P) { const q = enEje(p, N[I[i - 1]]), s = enEje(p, N[I[i]]); if (q.o * s.o < 0) { const f = q.o / (q.o - s.o), t = q.t + (s.t - q.t) * f; if (t > -20 && t < p.l + 20) cor.push({f, p, t: Math.max(0, Math.min(p.l, t))}); } }
      let ant = I[i - 1]; for (const z of cor.sort((x, y) => x.f - y.f)) { const m = nodo(pto(z.p, z.t)); z.p.t.push([z.t, m]); une(ant, m, {n: c.n}); ant = m; } une(ant, I[i], {n: c.n});
    }
    // la que muere en el borde de la pista (o en su eje)
    for (const [i, e] of [[I[0], 0], [I.at(-1), 1]]) for (const p of P) { const q = enEje(p, N[i]); if (Math.abs(q.o) < p.w + 15 && q.t > -25 && q.t < p.l + 25 && !p.t.some(z => z[1] === i)) { const t = Math.max(0, Math.min(p.l, q.t)); if (Math.abs(q.o) < 0.6) p.t.push([t, i]); else { const m = nodo(pto(p, t)); p.t.push([t, m]); une(i, m, {n: c.n}); } } }
  }
  // cabos sueltos que casi se tocan (menos de 12 m): la misma calle
  const cabo = N.map((_, i) => i).filter(i => A[i].length === 1); for (const i of cabo) { if (A[i].length !== 1) continue; let b = null; for (let j = 0; j < N.length; j++) if (j !== i && j !== A[i][0].j) { const l = hy(N[i].x - N[j].x, N[i].y - N[j].y); if (l < 12 && (!b || l < b.l)) b = {j, l}; } if (b) une(i, b.j, {n: ''}); }
  // la pista, de punta a punta, pasando por cada entrada
  for (const p of P) { p.t.sort((x, y) => x[0] - y[0]); for (const z of p.t) if (z[1] == null) z[1] = nodo(pto(p, z[0])); for (let i = 1; i < p.t.length; i++) une(p.t[i - 1][1], p.t[i][1], {r: p.r}); }
  const puntos = l => traza(l || [], k), pl = (d.a || []).map(t => traza(t, k)), dentro = (q, z) => { let v = false; for (let i = 0, j = z.length - 1; i < z.length; j = i++) if (z[i].y > q.y !== z[j].y > q.y && q.x < (z[j].x - z[i].x) * (q.y - z[i].y) / (z[j].y - z[i].y) + z[i].x) v = !v; return v; };
  // puestos y puntos de espera van sueltos (cada uno desde el sitio del campo)
  const sueltos = l => { const o = []; for (let i = 0; i < (l || []).length; i += 2) o.push({x: l[i + 1] * 1e-6 * MD * k, y: l[i] * 1e-6 * MD}); return o; };
  const g = {a, k, N, A, P, L, pl, esp: sueltos(d.e), manga: sueltos(d.m), enEje, pto, hay: L.length > 0};
  // dónde se aparca: los puestos; si no hay, el final de una calle dentro de una plataforma; si tampoco, el cabo de calle más apartado de la pista
  const lejos = q => Math.min(...P.map(p => { const e = enEje(p, q); return e.t > -50 && e.t < p.l + 50 ? Math.abs(e.o) : 1e9; }), 1e9), cabos = N.map((q, i) => ({i, q})).filter(({i, q}) => A[i].length === 1 && lejos(q) > 35);
  let sit = (d.s || []).map(([n, y, x]) => ({n, x: x * 1e-6 * MD * k, y: y * 1e-6 * MD})).map(q => { const c = cerca(g, q, e => e.r == null); return c && c.d < 90 ? {...q, c} : null; }).filter(Boolean);
  if (sit.length) for (const q of sit) q.i = cuelga(g, q, q.c);
  else { sit = cabos.filter(({q}) => pl.some(z => dentro(q, z))).map(({i, q}) => ({n: '', i, ...q})); if (!sit.length && pl.length) sit = pl.map(z => { const q = {x: z.reduce((s, v) => s + v.x, 0) / z.length, y: z.reduce((s, v) => s + v.y, 0) / z.length}, c = cerca(g, q, e => e.r == null); return c && c.d < 90 && dentro(q, z) && lejos(q) > 35 ? {n: '', ...q, i: cuelga(g, q, c)} : null; }).filter(Boolean); if (!sit.length) sit = cabos.map(({i, q}) => ({n: '', i, ...q}));
    // muchos campos pequeños solo tienen una calle que da la vuelta a la pista: ahí, lo más apartado de ella. Se dice que no se sabe dónde se aparca
    if (!sit.length) { let b = null; N.forEach((q, i) => { const l = A[i].some(e => e.r == null) ? lejos(q) : 0; if (l < 1e9 && l > 20 && (!b || l > b.l)) b = {l, i, q}; }); if (b) sit = [{n: '', i: b.i, ...b.q, calle: 1}]; } }
  g.sit = sit; return g;
}
// lo más cercano del grafo a un punto: {i, j, f, d}
function cerca(g, q, vale = () => true) {
  let b = null; g.A.forEach((v, i) => { for (const e of v) { if (e.j < i || !vale(e)) continue; const a = g.N[i], c = g.N[e.j], dx = c.x - a.x, dy = c.y - a.y, f = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = hy(a.x + dx * f - q.x, a.y + dy * f - q.y); if (!b || d < b.d) b = {i, j: e.j, f, d, e}; } }); return b;
}
// mete un punto en una arista (y, si está apartado, lo une a ella). Devuelve su nodo
function parte(g, c) {
  if (c.f < 0.001) return c.i; if (c.f > 0.999) return c.j; const {i, j, e} = c, a = g.N[i], b = g.N[j], m = g.N.push({x: a.x + (b.x - a.x) * c.f, y: a.y + (b.y - a.y) * c.f}) - 1; g.A.push([]); const {n, r} = e;
  for (const [u, v] of [[i, j], [j, i]]) { const z = g.A[u].find(x => x.j === v && x.r === r && x.n === n); const l = hy(g.N[u].x - g.N[m].x, g.N[u].y - g.N[m].y); if (z) { z.j = m; z.l = l; } g.A[m].push({j: u, l, n, r}); } if (r != null) { const p = g.P[r]; p.t.push([g.enEje(p, g.N[m]).t, m]); p.t.sort((x, y) => x[0] - y[0]); } return m;
}
function cuelga(g, q, c0) { const c = cerca(g, q, e => e.r == null) || c0, m = parte(g, c); if (c.d < 0.5) return m; const i = g.N.push({x: q.x, y: q.y}) - 1; g.A.push([]); const l = hy(q.x - g.N[m].x, q.y - g.N[m].y); g.A[i].push({j: m, l, n: ''}); g.A[m].push({j: i, l, n: ''}); return i; }
// el camino más corto; por la pista se anda lo menos posible. no: vecino del origen por el que no se sale
function camino(g, de, a, no = null) {      // a: un nodo, o un Set: al que antes se llegue
  const n = g.N.length, D = new Float64Array(n).fill(Infinity), V = new Int32Array(n).fill(-1), ok = new Uint8Array(n), Ar = []; D[de] = 0;
  for (;;) { let u = -1, m = Infinity; for (let i = 0; i < n; i++) if (!ok[i] && D[i] < m) { m = D[i]; u = i; } if (u < 0) return null; if (u === a || a.has?.(u)) { a = u; break; } ok[u] = 1; for (const e of g.A[u]) { if (u === de && no?.(e)) continue; const w = D[u] + e.l * (e.r != null ? 3 : 1); if (w < D[e.j]) { D[e.j] = w; V[e.j] = u; Ar[e.j] = e; } } }
  const o = []; for (let i = a; i !== de; i = V[i]) o.push({i, e: Ar[i]}); o.push({i: de, e: null}); o.reverse(); return {c: D[a], n: o, a};
}

// ---------- el camino, como lo hace un avión: con las curvas redondeadas, y punto a punto ----------
function suave(P) {      // P: [{x, y, r (pista), n (calle)}]
  P = P.filter((p, i) => !i || hy(p.x - P[i - 1].x, p.y - P[i - 1].y) > 0.3); const o = [], pon = (x, y, p) => { const u = o.at(-1); if (u && hy(x - u.x, y - u.y) < 0.05) return; o.push({x, y, r: p.r, n: p.n}); };
  for (let i = 0; i < P.length; i++) {
    const p = P[i], a = P[i - 1], b = P[i + 1]; if (!a || !b || p.fijo) { pon(p.x, p.y, p); continue; } const la = hy(p.x - a.x, p.y - a.y), lb = hy(b.x - p.x, b.y - p.y), ang = Math.abs(dif(Math.atan2(p.x - a.x, p.y - a.y) / R, Math.atan2(b.x - p.x, b.y - p.y) / R)); if (ang < 4) { pon(p.x, p.y, p); continue; }
    const r = Math.min(la * 0.48, lb * 0.48, 6 + ang / 9), A = {x: p.x - (p.x - a.x) / la * r, y: p.y - (p.y - a.y) / la * r}, B = {x: p.x + (b.x - p.x) / lb * r, y: p.y + (b.y - p.y) / lb * r}, m = Math.max(4, Math.ceil(r / 1.2)); for (let j = 0; j <= m; j++) { const t = j / m; pon((1 - t) ** 2 * A.x + 2 * t * (1 - t) * p.x + t * t * B.x, (1 - t) ** 2 * A.y + 2 * t * (1 - t) * p.y + t * t * B.y, t < 0.5 ? p : b); }
  }
  // cada metro, con su rumbo y la velocidad que admite la curva
  const Q = []; let s = 0; for (let i = 1; i < o.length; i++) { const a = o[i - 1], b = o[i], l = hy(b.x - a.x, b.y - a.y), m = Math.max(1, Math.round(l)); for (let j = i > 1 ? 1 : 0; j <= m; j++) Q.push({x: a.x + (b.x - a.x) * j / m, y: a.y + (b.y - a.y) * j / m, r: b.r, n: b.n, s: s + l * j / m}); s += l; }
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 2)], b = Q[Math.min(Q.length - 1, i + 2)]; q.h = n360(Math.atan2(b.x - a.x, b.y - a.y) / R); });
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 4)], b = Q[Math.min(Q.length - 1, i + 4)], g = Math.abs(dif(b.h, a.h)) * R, l = b.s - a.s; q.v = g > 0.03 ? Math.max(1.8, Math.min(VMAX, Math.sqrt(LADO * l / g))) : VMAX; });
  for (let i = Q.length - 2; i >= 0; i--) Q[i].v = Math.min(Q[i].v, Math.sqrt(Q[i + 1].v ** 2 + 2 * FRENO * (Q[i + 1].s - Q[i].s))); return Q;
}
// media vuelta en la pista: se abre a un lado y gira. p: pista, t: dónde, sen: hacia dónde se iba (+1 o −1 sobre su eje)
function vuelve(g, p, t, sen) {
  const rr = Math.max(3, Math.min(9, p.w - 3)), q = (z, o) => ({x: p.a.x + p.u.x * z + p.u.y * o * sen, y: p.a.y + p.u.y * z - p.u.x * o * sen, r: p.r, fijo: 1}), o = [q(t - sen * 28, 0), q(t - sen * 14, -rr * 0.7), q(t - sen * 4, -rr)];
  for (let i = 0; i <= 14; i++) { const w = Math.PI * i / 14; o.push(q(t + sen * Math.sin(w) * rr, -rr * Math.cos(w))); } o.push(q(t - sen * 8, rr * 0.8), q(t - sen * 22, rr * 0.15), q(t - sen * 32, 0)); return o;
}
const suya = (g, id) => g.P.find(p => p.E.includes(id)), senDe = (p, id) => p.E.indexOf(id) === 1 ? -1 : 1;
// las paradas: antes de cada pista, en su punto de espera
function paradas(g, Q) {
  const o = []; for (let i = 1; i < Q.length; i++) if (Q[i].r != null && Q[i - 1].r !== Q[i].r) {
    const p = g.P[Q[i].r]; let j = i, marca = null; while (j > 0 && Q[j].s > Q[i].s - 260) { const e = g.enEje(p, Q[j]); if (Math.abs(e.o) > p.w + 3 && g.esp.some(z => hy(z.x - Q[j].x, z.y - Q[j].y) < 3.5)) { marca = j; break; } j--; }
    if (marca == null) { j = i; while (j > 0 && Math.abs(g.enEje(p, Q[j]).o) < p.esp && g.enEje(p, Q[j]).t > -p.esp && g.enEje(p, Q[j]).t < p.l + p.esp) j--; } else j = marca;
    if ((Q[j].r == null || j === 0) && !(o.length && Math.abs(o.at(-1).s - Q[j].s + 3) < 6)) o.push({s: Math.max(0, Q[j].s - 3), r: p.r, i: j, ap: marca == null, ok: false});
  } return o;
}
const local = (g, s) => ({x: (s.lon - g.a.lon) * MD * g.k, y: (s.lat - g.a.lat) * MD}), mundo = (g, q) => ({lat: g.a.lat + q.y / MD, lon: g.a.lon + q.x / (MD * g.k)});
const copia = g => ({...g, N: g.N.slice(), A: g.A.map(v => v.map(e => ({...e}))), P: g.P.map(p => ({...p, t: p.t.map(z => [...z])}))});
const puntosDe = (g, c) => c.n.map(({i, e}) => ({x: g.N[i].x, y: g.N[i].y, r: e?.r, n: e?.n || ''})), arr = P => { if (P.length > 1) { P[0].r = P[1].r; P[0].n = P[1].n; } return P; };

// al principio de la pista id, desde donde esté el avión (o desde un aparcamiento)
function aPista(g0, id, q) {
  const g = copia(g0), p = suya(g, id); if (!p) return null; const sen = senDe(p, id), t0 = sen > 0 ? Math.min(14, p.l * 0.05) : p.l - Math.min(14, p.l * 0.05), c = q.i != null ? {i: q.i} : cerca(g, q, e => g0.hay ? true : e.r != null); if (!c) return null;
  const de = q.i ?? parte(g, c), fin = p.t[sen > 0 ? 0 : p.t.length - 1][1], v = camino(g, de, fin); if (!v) return null; let P = arr(puntosDe(g, v)); if (q.i == null && c.d > 1) P.unshift({x: q.x, y: q.y, n: P[0].n, r: undefined});
  // por la pista: hasta la cabecera, media vuelta y al eje; o, si se entra por la misma cabecera, al eje sin más
  let i = P.length - 1; while (i > 0 && P[i].r === p.r) i--; const ent = g.enEje(p, P[i]).t, van = P.slice(0, i + 1), falta = Math.abs(ent - t0), eje = (z, o = {}) => ({...g.pto(p, z), r: p.r, ...o}); if (g.enEje(p, P[i]).o) { /* la entrada, en el eje */ }
  if (falta > 45) { const giro = t0 + sen * 8, V = vuelve(g, p, giro, -sen); van.push(...V, eje(t0 + sen * 44)); } else van.push(eje(ent + sen * 22), eje(ent + sen * 34));
  return {g, p, id, van, Q: suave(van)};
}
// de la pista al aparcamiento
function aAparcar(g0, q, h) {
  const g = copia(g0), c = cerca(g, q, e => e.r != null), c2 = cerca(g, q), enP = c && c.d < g.P[c.e.r].w + 6; const usa = enP ? c : c2; if (!usa || !g.sit.length) return null; const p = enP ? g.P[usa.e.r] : null, de = parte(g, usa), sen = p ? Math.abs(dif(h, p.h)) < 90 ? 1 : -1 : 0;
  const atras = e => p && e.r === p.r && Math.sign(g.enEje(p, g.N[e.j]).t - g.enEje(p, g.N[de]).t) === -sen; let b = null, ba = null;
  // el puesto que menos rodaje pida; dando media vuelta en la pista, solo si no hay salida por delante (o si queda lejísimos)
  const T = new Set(g.sit.map(z => z.i)), con = no => { const v = camino(g, de, T, no); return v && {v, z: g.sit.find(z => z.i === v.a)}; }; b = con(atras); ba = con(null);
  const gira = !b || ba && ba.v.c + 1500 < b.v.c, w = gira ? ba : b; if (!w) return null; let P = arr(puntosDe(g, w.v));
  if (gira && p && atras(w.v.n[1].e)) { const t = g.enEje(p, g.N[de]).t, tt = Math.max(10, Math.min(p.l - 10, t + sen * 30)), V = vuelve(g, p, tt, sen); P = [P[0], ...V, ...P.slice(1).filter(z => z.r !== p.r || (g.enEje(p, z).t - tt) * sen < -34)]; } if (!enP && usa.d > 1) P.unshift({x: q.x, y: q.y, n: P[0].n});
  return {g, p, id: p ? p.E[sen > 0 ? 0 : 1] : null, z: w.z, Q: suave(P)};
}

// ---------- el rodaje en marcha ----------
// que: 'sale' (a despegar) o 'llega' (a aparcar) · est: 'rueda' | 'espera' | 'entra' | 'alineado' | 'aparcado' | 'libre'
let E = null, win = null;
const F = () => CV().aeronaves?.actual, tyd = () => !!CV().simTomas?.(), dice = (t, o) => CV().toast(t, 5000, o), nom = a => CV().radio?.corto?.(a) || a.icao || a.n, llevas = () => !!E?.man;
const calles = Q => { const o = []; for (const q of Q) if (q.r == null && q.n && o.at(-1) !== q.n) o.push(q.n); return [...new Set(o)].slice(0, 6); };
function arranca(que, g, r) {
  const Q = r.Q; if (!Q?.length) return false; const par = paradas(r.g, Q); let lib = null;
  if (que === 'llega' && r.p) { let i = Q.findIndex(q => q.r == null); if (i > 0) { while (i < Q.length - 1 && Math.abs(r.g.enEje(r.p, Q[i]).o) < r.p.esp) i++; lib = Q[i].s; } }
  E = {que, a: g.a, g, gr: r.g, p: r.p, id: r.id, Q, par, i: 0, s: 0, v: 0, est: 'rueda', L: Q.at(-1).s, lib, z: r.z || null, man: false, calles: calles(Q), av: {}, t: Date.now(), enP: que === 'llega' && !!r.p};
  CV().log?.('rodaje', `${que === 'sale' ? `a la pista ${r.id}` : 'a aparcar'} en ${g.a.icao || g.a.id}: ${Math.round(E.L)} m, ${par.length} paradas`); abre(); capas(); pinta(); return true;
}
const aqui = () => { const s = S(); return s?.suelo ? CV().campoCerca?.(s) || CV().campoCerca?.(s, 3) : null; };
async function prepara() { const a = aqui(); if (!a) { CV().toast('Para rodar, el avión tiene que estar en tierra, en un campo.', 4500); return null; } try { return await campo(a); } catch { CV().toast('No han llegado los datos de las calles de rodaje. Hace falta conexión la primera vez.', 5000); return null; } }
const enUso = a => CV().simPista?.(a)?.id || null;
// desde el aparcamiento hasta la pista en uso
async function desdePuesto() {
  const g = await prepara(); if (!g) return false; const id = enUso(g.a); if (!id || !suya(g, id)) { CV().toast('De este campo no se sabe dónde está la pista: no se puede rodar.', 5000); return false; } if (!g.hay || !g.sit.length) { CV().toast(`De ${nom(g.a)} no hay calles de rodaje en los datos. Puedes rodar por la pista.`, 5000); return false; }
  const p = suya(g, id), v = camino(g, p.t[senDe(p, id) > 0 ? 0 : p.t.length - 1][1], new Set(g.sit.map(z => z.i))), z = v && g.sit.find(q => q.i === v.a), r = z && aPista(g, id, z), b = r?.Q.length > 5 ? {z, r} : null; if (!b) { CV().toast(`Las calles de ${nom(g.a)} no llegan a la pista en los datos.`, 5000); return false; }
  const q = b.r.Q[0]; if (!CV().simPosa({...mundo(g, q), hdg: q.h, campo: g.a})) return false; b.r.z = b.z; return arranca('sale', g, b.r);
}
// desde donde está, a la pista en uso
async function aLaPista() { const g = await prepara(); if (!g) return false; const s = S(), id = enUso(g.a), r = id && aPista(g, id, local(g, s)); if (!r?.Q?.length) { CV().toast('No encuentro por dónde ir a la pista.', 4500); return false; } return arranca('sale', g, r); }
// tras aterrizar: fuera de la pista y a aparcar
async function sale() {
  const g = await prepara(); if (!g) return false; const s = S(); if (!g.hay) { CV().toast(`De ${nom(g.a)} no hay calles de rodaje en los datos: no se sabe por dónde se sale.`, 5500); return false; } const r = aAparcar(g, local(g, s), s.hdg); if (!r?.Q?.length) { CV().toast(`Las calles de ${nom(g.a)} no llegan a la pista en los datos.`, 5000); return false; } return arranca('llega', g, r);
}
function para(calla) { if (!E) return; const e = E; E = null; capas(); if (!calla) CV().log?.('rodaje', `fin: ${e.est}`); pinta(); }

// ¿se puede entrar? Quién hay en la final o en la pista, y lo que diga la torre
function pistaOcupada() {
  const L = CV().trafSim?.lista || []; for (const o of L) { if (o.campo?.id !== E.a.id || o.que === 'travesia') continue; if (['final', 'base'].includes(o.fase)) return `${o.cs} está en ${o.fase}. Espera a que aterrice y deje la pista libre.`; if (['rodando', 'despegando', 'en cabecera'].includes(o.fase) && (o.tierra || CV().km(o, E.a) < 1.5)) return `${o.cs} está en la pista. Espera a que se vaya.`; } return null;
}
// (en algunos campos la torre no viene en la ficha, sino en el espacio que lo rodea)
const torre = () => CV().radio?.estCircuito?.(E.a)?.rol === 'twr' || ['twr', 'app'].includes(CV().radioSim?.con?.rol);
function entra() {
  if (!E || E.est !== 'espera') return false; const p = E.par.find(x => !x.ok); if (!p) return false; const no = pistaOcupada(); if (no) { dice(no, {ojo: 'rodaje'}); E.no = no; pinta(); return false; }
  const ult = E.que === 'sale' && E.par.filter(x => !x.ok).length === 1, rs = CV().radioSim, id = E.gr.P[p.r].E.join('/'), pi = ult ? E.id : id;
  if (rs?.mia && torre() && !rs.pistaOk?.(E.a, ult ? E.id : null)) { E.no = 'La torre no te ha autorizado todavía. Díselo por la radio y repite lo que te diga.'; dice(E.no, {ojo: 'rodaje'}); pinta(); return false; }
  if (!rs?.mia && CV().simMisRadios?.()) { const cs = CV().radio.miIndicativo(), w = S().w, vi = w && w.kt >= 1 ? `viento ${h3(w.dir)} grados ${Math.round(w.kt)} nudos` : 'viento en calma'; CV().radio.transmite({campo: E.a, cs, yo: true, txt: ult ? torre() ? `en el punto de espera de la pista ${pi}, listo` : `entrando en pista ${pi} para despegar` : `cruzando la pista ${pi}`}); if (torre()) CV().radio.torre({campo: E.a, cs, txt: ult ? `${vi}, pista ${pi}, autorizado a despegar` : `cruce la pista ${pi}`}); else rs?.oyen?.(E.a, 'entro'); }
  p.ok = true; E.no = null; E.est = 'entra'; E.enP = true; CV().log?.('rodaje', `entra en la ${pi}`); pinta(); return true;
}

// ---------- el movimiento: lo llama gps.js en cada paso, en tierra ----------
function paso(h, m) {
  if (!E) return null; const Q = E.Q, g = E.g; E.man = !!m.man; let q = local(g, m), v = m.gs / KT, hdg = m.trk; const obj = E.par.find(x => !x.ok), lim = obj ? obj.s : E.L;
  if (!m.man) {
    // va solo: por la línea, a la velocidad que admite la curva, y parándose donde toca
    if (E.est === 'espera' || E.est === 'alineado' || E.est === 'aparcado') return {...m, gs: 0, pot: 0}; const falta = Math.max(0, lim - E.s), c = Q[E.i], vo = Math.min(c.v, Math.sqrt(2 * FRENO * 0.8 * falta) + 0.25); v += Math.max(-FRENO * 1.6 * h, Math.min(0.7 * h, vo - v)); v = Math.max(0, v); E.s = Math.min(lim, E.s + v * h); while (E.i < Q.length - 1 && Q[E.i].s < E.s) E.i++;
    const b = Q[E.i], a = Q[Math.max(0, E.i - 1)], f = b.s > a.s ? (E.s - a.s) / (b.s - a.s) : 1; q = {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f}; const gi = dif(b.h, hdg); hdg = n360(hdg + Math.max(-40 * h, Math.min(40 * h, gi)));
    if (lim - E.s < 0.4) { v = 0; llega(obj); }
  } else {
    // lo llevas tú: gas para andar y a cero frena; los pedales, o la palanca a los lados, giran
    const gas = m.man.gas ?? 0, pie = m.man.pie ?? m.man.x ?? 0; if (gas > 0.6 && E.p && enPista(E.gr, E.p, q) && Math.abs(dif(hdg, E.p.h + (senDe(E.p, E.id) > 0 ? 0 : 180))) < 20 && E.que === 'sale') { despega(); return null; }
    const vo = gas < 0.05 ? 0 : gas * 36 / KT; v += Math.max(-(gas < 0.05 ? 1.8 : 0.7) * h, Math.min(1.1 * h, vo - v)); v = Math.max(0, v); hdg = n360(hdg + pie * Math.min(v / 7, 1.9 / Math.max(0.5, v)) / R * h); q = {x: q.x + Math.sin(hdg * R) * v * h, y: q.y + Math.cos(hdg * R) * v * h};
    let b = null; for (let i = Math.max(0, E.i - 25); i < Math.min(Q.length, E.i + 45); i++) { const d = hy(Q[i].x - q.x, Q[i].y - q.y); if (!b || d < b.d) b = {i, d}; } E.i = b.i; E.s = Q[b.i].s; E.off = b.d; vigila(v, b.d, obj, q); if (v < 0.3 && lim - E.s < 9) llega(obj); else if (E.est === 'espera' && obj && lim - E.s > 14) E.est = 'rueda';
  }
  E.v = v; libre(q); const w = mundo(g, q); return {lat: w.lat, lon: w.lon, trk: hdg, gs: v * KT, pot: m.man ? null : v > 0.2 ? 0.16 : 0.08};
}
const enPista = (g, p, q) => { const e = g.enEje(p, q); return Math.abs(e.o) < p.w + 2 && e.t > -20 && e.t < p.l + 20; };
function llega(obj) {
  if (obj) { if (E.est !== 'espera') { E.est = 'espera'; CV().log?.('rodaje', 'en el punto de espera'); CV().voz?.di(`Punto de espera, pista ${E.que === 'sale' && E.par.filter(x => !x.ok).length === 1 ? E.id : E.gr.P[obj.r].E.join(' ')}.`, {tipo: 'copiloto', sinSub: true}); pinta(); } return; }
  const f = E.que === 'sale' ? 'alineado' : 'aparcado'; if (E.est === f) return; E.est = f; CV().log?.('rodaje', f); if (f === 'aparcado') CV().voz?.di('Aparcado.', {tipo: 'copiloto', sinSub: true}); pinta();
}
// al rodar tú, lo que está mal se dice, una vez cada rato
const una = (k, ms = 9000) => { if (Date.now() - (E.av[k] || 0) < ms) return false; E.av[k] = Date.now(); return true; };
function vigila(v, d, obj, q) {
  if (v * KT > 22 && E.est !== 'entra' && una('rapido')) dice(`Vas a ${Math.round(v * KT)} kt. Rodando, como un paso ligero: hasta 15, y menos en las curvas.`, {ojo: 'rodaje'}); if (d > 14 && una('fuera')) dice('Te has salido de la calle. Para y vuelve a la línea.', {ojo: 'rodaje'});
  if (obj) for (const p of E.gr.P) if (p.r === obj.r && Math.abs(E.gr.enEje(p, q).o) < Math.min(p.esp - 6, p.w + 10) && enPista({enEje: E.gr.enEje}, {...p, w: p.esp - 6}, q)) { obj.ok = true; E.est = 'entra'; E.enP = true; E.mal = (E.mal || 0) + 1; CV().log?.('rodaje', 'entra en pista sin parar en la espera', 1); dice('Has pasado el punto de espera sin parar. Eso es una incursión en pista: se para siempre, se mira la final y se dice por la radio.', {grave: 'rodaje'}); pinta(); }
}
function libre() { if (!E.enP || E.que !== 'llega' || E.lib == null || E.s < E.lib) return; E.enP = false; const rs = CV().radioSim; if (!rs?.mia && CV().simMisRadios?.()) CV().radio.transmite({campo: E.a, cs: CV().radio.miIndicativo(), yo: true, txt: `pista ${E.id} libre`}); CV().log?.('rodaje', 'pista libre'); pinta(); }
function despega() { if (!E) return; para(true); if (win) win.hidden = true; }
// ¿está puesto en una pista, mirando hacia donde despega? Entonces «Despegar» sale desde ahí, sin llevar el avión a la cabecera
function alineado(a, s) { if (E?.est !== 'alineado' || E.a.id !== a.id) return null; return CV().pistas.cabeceras(a).find(c => c.id === E.id) || null; }

// ---------- la ventana: el plano del campo, qué toca y los botones ----------
const TXT = () => {
  if (!E) return null; const o = E.par.find(x => !x.ok), pq = o && (E.que === 'sale' && E.par.filter(x => !x.ok).length === 1 ? E.id : E.gr.P[o.r].E.join('/')), por = E.calles.length ? ` por ${E.calles.join(', ')}` : '', solo = !llevas();
  if (E.est === 'espera') return {t: `Punto de espera de la pista ${pq}`, d: `${E.no || 'Para, mira la final y la base a los dos lados, y dilo por la radio. Solo se entra si está libre'}${E.no ? '' : torre() ? ' y la torre te lo autoriza.' : '.'}${o.ap ? ' (Sitio aproximado: no hay marca en los datos.)' : ''}`, b: [['entra', E.que === 'sale' ? `Entrar en la ${pq}` : `Cruzar la ${pq}`, 1]]};
  if (E.est === 'alineado') return {t: `En la pista ${E.id}, listo`, d: solo ? 'Alineado con el eje y con el rumbo de la pista. Pulsa «Despegar».' : 'Comprueba que el rumbo es el de la pista. Gases a fondo.', b: solo ? [['despega', 'Despegar', 1]] : []};
  if (E.est === 'aparcado') return {t: `Aparcado en ${nom(E.a)}${E.z?.n ? `, puesto ${E.z.n}` : ''}`, d: `${E.z?.calle ? 'No se sabe dónde se aparca aquí: te dejo en la calle, apartado de la pista. ' : ''}Freno puesto, y a parar el motor con la lista.`, b: [['fin', 'Terminar el vuelo'], ['otra', 'Volver a salir', 1]]};
  if (E.est === 'entra' && E.que === 'sale') return {t: `Entrando en la pista ${E.id}`, d: 'Al eje, hasta la cabecera si hace falta, y media vuelta. Sin entretenerse: la pista es de todos.', b: []};
  if (E.que === 'sale') return {t: `Al punto de espera de la ${pq || E.id}${por}`, d: solo ? 'Despacio, por la línea. Mira las alas, prueba frenos y comprueba que la brújula gira.' : 'Gas para andar, a cero frena. Pedales, o la palanca a los lados, para girar.', b: []};
  return E.enP ? {t: `Sal de la pista ${E.id}`, d: solo ? 'Por la primera salida, sin pararse hasta pasar el punto de espera.' : 'Sin parar hasta que todo el avión pase el punto de espera.', b: []} : {t: `Pista libre. Al aparcamiento${por}`, d: 'Ahora sí, con calma: flaps arriba y a rodar despacio.', b: []};
};
function plano() {
  const g = E?.g || win?._g; if (!g) return ''; const s = S(), yo = s && local(g, s), Q = E?.Q || [], cae = [...Q.map(q => [q.x, q.y]), ...(yo ? [[yo.x, yo.y]] : [])]; if (!E) for (const p of g.P) cae.push([p.a.x, p.a.y], [p.a.x + p.u.x * p.l, p.a.y + p.u.y * p.l]); if (!cae.length) return '';
  let x0 = Math.min(...cae.map(v => v[0])), x1 = Math.max(...cae.map(v => v[0])), y0 = Math.min(...cae.map(v => v[1])), y1 = Math.max(...cae.map(v => v[1])); const W = 340, H = innerHeight < 500 ? 120 : 170, m = Math.max(40, (x1 - x0) * .06, (y1 - y0) * .06); x0 -= m; x1 += m; y0 -= m; y1 += m; const k = Math.min(W / (x1 - x0), H / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = q => `${(W / 2 + (q.x - cx) * k).toFixed(1)} ${(H / 2 - (q.y - cy) * k).toFixed(1)}`, d = l => l.map((q, i) => (i ? 'L' : 'M') + f(q)).join('');
  let o = `<rect width="${W}" height="${H}" fill="#e8eddf"/>`; for (const z of g.pl) o += `<path d="${d(z)}Z" fill="#cfd4d8"/>`; const an = Math.max(2.4, 9 * k); for (const c of g.L) o += `<path d="${d(c.p)}" fill="none" stroke="#9aa3ab" stroke-width="${an.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`; for (const c of g.L) o += `<path d="${d(c.p)}" fill="none" stroke="#facc15" stroke-width="1"/>`;
  for (const p of g.P) { const a = p.a, b = g.pto(p, p.l); o += `<path d="${d([a, b])}" stroke="#374151" stroke-width="${Math.max(5, p.w * 2 * k).toFixed(1)}"/><path d="${d([a, b])}" stroke="#fff" stroke-width="1" stroke-dasharray="7 6"/>`; }
  if (Q.length) o += `<path d="${d(Q.filter((_, i) => i >= (E.i || 0) && (i % 3 === 0 || i === Q.length - 1)))}" fill="none" stroke="#d6007e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const e of E ? E.par : []) { const q = Q[e.i], h = (q.h + 90) * R, l = 9, a = {x: q.x + Math.sin(h) * l / k, y: q.y + Math.cos(h) * l / k}, b = {x: q.x - Math.sin(h) * l / k, y: q.y - Math.cos(h) * l / k}; o += `<path d="${d([a, b])}" stroke="${e.ok ? '#16a34a' : '#dc2626'}" stroke-width="4"/>`; }
  for (const p of g.P) p.E.slice(0, 2).forEach((t, i) => { const q = g.pto(p, i ? p.l + 16 / k : -16 / k), [x, y] = f(q).split(' '); if (+x > 6 && +x < W - 6 && +y > 8 && +y < H - 4) o += `<text x="${x}" y="${+y + 4}" class="rdn">${esc(t)}</text>`; }); const ya = new Set(); for (const c of g.L) { if (!c.n || ya.has(c.n) || c.n.length > 4 || k < .12) continue; ya.add(c.n); const [x, y] = f(c.p[c.p.length >> 1]).split(' '); o += `<text x="${x}" y="${+y + 3}" class="rdc">${esc(c.n)}</text>`; }
  for (const q of g.manga) { const [x, y] = f(q).split(' '); o += `<path d="M${x} ${y}v-9l8 2.5l-8 2.5" fill="#ea580c" stroke="#ea580c"/>`; } for (const t of CV().trafSim?.lista || []) { const q = local(g, t); if (t.ft - s?.alt > 1500 || q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue; const [x, y] = f(q).split(' '); o += `<path d="M0-7 4 6 0 3-4 6Z" transform="translate(${x} ${y}) rotate(${Math.round(t.trk)})" fill="#7c3aed"/>`; }
  if (yo) { const [x, y] = f(yo).split(' '); o += `<path d="M0-10 6 8 0 4-6 8Z" transform="translate(${x} ${y}) rotate(${Math.round(s.hdg)})" fill="#111827" stroke="#fff" stroke-width="1.5"/>`; } return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Plano del campo, con el norte arriba: calles de rodaje, pistas, tu camino y el avión">${o}<g transform="translate(${W - 13} 17)"><path d="M0-9 4 4 0 1-4 4Z" fill="#111827"/><text y="14" class="rdc">N</text></g></svg>`;
}
function crea() {
  win = document.createElement('div'); win.className = 'tpanel rodwin'; win.hidden = true; win.innerHTML = `<div class="thead"><b class="ttl">Rodaje</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Cerrar la ventana (el avión sigue rodando)" aria-label="Cerrar">✕</button></div><div class="tbody nodrag"><div class="rdp"></div><p class="rdt" aria-live="polite"></p><p class="rdd"></p><div class="rdb"></div><small class="rdf">Plano: © OpenStreetMap. No vale para rodar de verdad: usa la carta del aeródromo.</small></div>`;
  CV().map.getContainer().append(win); CV().movible(win, '.thead'); const mi = win.querySelector('.tmin'); mi.onclick = () => { const v = win.classList.toggle('min'), t = v ? 'Mostrar' : 'Minimizar'; mi.textContent = v ? '▴' : '▾'; mi.title = t; mi.setAttribute('aria-label', t); mi.setAttribute('aria-expanded', String(!v)); pinta(); }; win.querySelector('.tcerrar').addEventListener('click', () => { win.hidden = true; });
  win.addEventListener('click', e => { const k = e.target.closest('[data-rd]')?.dataset.rd; if (!k) return; e.stopPropagation(); if (k === 'entra') entra(); else if (k === 'despega') CV().simDespega(); else if (k === 'fin') { win.hidden = true; para(true); CV().finSim.acaba(); } else if (k === 'otra' || k === 'puesto') { para(true); desdePuesto(); } else if (k === 'sale') sale(); else if (k === 'pista') aLaPista(); });
}
async function abre() {
  if (!win) crea(); win.hidden = false; win.classList.remove('oculto'); if (win.classList.contains('min')) win.querySelector('.tmin').click(); if (!E) { const g = await prepara(); if (!g) { win.hidden = true; return; } win._g = g; } pinta();
}
// dónde está el avión, sin estar rodando: en la pista, o fuera
function menu() {
  const g = win._g, s = S(); if (!g || !s) return null; const q = local(g, s), en = g.P.find(p => enPista(g, p, q)), id = enUso(g.a); if (!g.hay) return {t: `De ${nom(g.a)} no hay calles de rodaje en los datos`, d: 'No se inventan: aquí solo se puede rodar por la pista, hasta la cabecera en uso, y dar la vuelta.', b: g.P.length && id ? [['pista', `Rodar por la pista a la ${id}`, 1]] : []};
  return {t: nom(g.a), d: `Pista en uso: ${id || '—'}. ${en ? 'El avión está en la pista.' : ''}`, b: [['puesto', 'Empezar aparcado y rodar a la pista', 1], ...(en ? [['sale', 'Salir de la pista y aparcar']] : [['pista', 'Rodar a la pista']])]};
}
function pinta() {
  if (!win || win.hidden) return; const x = TXT() || menu(); if (!x) return; win.querySelector('.ttl').textContent = E ? E.est === 'rueda' || E.est === 'entra' ? `${E.a.icao || nom(E.a)} · ${Math.round(E.v * KT)} kt` : `Rodaje · ${E.a.icao || nom(E.a)}` : 'Rodaje'; win.classList.toggle('mano', llevas()); if (win.classList.contains('min')) return;
  const h = x.b.map(([k, t, v]) => `<button type="button" data-rd="${k}" class="btn small${v ? '' : ' ghost'}" title="${esc(t)}">${esc(t)}</button>`).join(''), b = win.querySelector('.rdb'); if (b._h !== h) { b._h = h; b.innerHTML = h; } win.querySelector('.rdt').textContent = x.t; win.querySelector('.rdd').textContent = x.d; win.querySelector('.rdp').innerHTML = plano();
}
setInterval(() => { const s = S(); if (!s || !s.suelo && E) { if (E) para(true); if (win && !win.hidden) win.hidden = true; return; } if (win && !win.hidden) { if (!s.suelo) win.hidden = true; else pinta(); } }, 500);

// ---------- en la vista 3D: las líneas amarillas, los puntos de espera y el camino, en el suelo ----------
let mapa3 = null, sig3 = '';
const FC = f => ({type: 'FeatureCollection', features: f}), ancho = m => ['interpolate', ['exponential', 2], ['zoom'], 12, m * 0.069, 22, m * 70];
async function capas() {
  const M = CV().vista?.mapa; if (!M?.isStyleLoaded?.() && !M?.getSource?.('pista')) return; const s = S(), a = E?.a || (s?.suelo ? aqui() : null), g = a && (G.get(a.id) || await campo(a).catch(() => null) /* (datos() ya apunta en «red» por qué no hay calles) */), k = `${g?.a.id || ''}|${E?.t || ''}|${E?.par.map(p => +p.ok).join('') || ''}|${E?.est === 'alineado' || E?.est === 'aparcado'}`; if (M === mapa3 && k === sig3) return; mapa3 = M; sig3 = k;
  try {
    if (!M.getSource('calles')) { M.addSource('calles', {type: 'geojson', maxzoom: 24, data: FC([])}); const pon = (id, c, w, o = 1) => M.addLayer({id, type: 'line', source: 'calles', filter: ['==', ['get', 'k'], id], layout: {'line-cap': 'butt', 'line-join': 'round'}, paint: {'line-color': c, 'line-width': ancho(w), 'line-opacity': o}}, 'pista'); pon('rodl', '#facc15', 0.3, .85); pon('rodc', '#d6007e', 0.7, .75); pon('rode', '#dc2626', 0.9); pon('rodv', '#16a34a', 0.9); }
    if (!g) return M.getSource('calles').setData(FC([])); const ll = q => { const w = mundo(g, q); return [w.lon, w.lat]; }, ln = (id, P) => ({type: 'Feature', properties: {k: id}, geometry: {type: 'LineString', coordinates: P.map(ll)}}), f = g.L.map(c => ln('rodl', c.p));
    if (E && !['alineado', 'aparcado'].includes(E.est)) { f.push(ln('rodc', E.Q)); for (const p of E.par) { const q = E.Q[p.i], h = (q.h + 90) * R; f.push(ln(p.ok ? 'rodv' : 'rode', [-7, 7].map(l => ({x: q.x + Math.sin(h) * l, y: q.y + Math.cos(h) * l})))); } } M.getSource('calles').setData(FC(f));
  } catch (e) { CV().log?.('rodaje', `calles en 3D: ${e.message}`, 1); }
}
setInterval(() => { if (S() && !document.hidden) capas(); }, 1500);
CV().rodaje = {abre, desdePuesto, aLaPista, sale, entra, para, paso, alineado, despega, campo, get va() { return !!E; }, get est() { return E?.est || null; }, get que() { return E?.que || null; }, get campoAhora() { return E?.a || null; }, get pista() { return E?.id || null; }, get calles() { return E?.calles || []; }, get enPista() { return !!E?.enP; }, get datos() { return E && {L: E.L, s: E.s, v: E.v * KT, par: E.par.map(p => ({s: p.s, ok: p.ok, ap: p.ap, r: p.r})), lib: E.lib, off: E.off, mal: E.mal || 0, z: E.z?.n}; }, _: {guia: () => { if (!E) return null; const o = E.par.find(x => !x.ok), lim = o ? o.s : E.L, q = E.Q[Math.min(E.Q.length - 1, E.i + 9)], s = S(), y = local(E.g, s); return {dh: dif(Math.atan2(q.x - y.x, q.y - y.y) / R, s.hdg), falta: lim - E.s}; }, aPista, aAparcar, paradas, grafo, suya, enPista, local}};
}
