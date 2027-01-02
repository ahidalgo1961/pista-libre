{
// Buitres en la vista 3D del simulador, como vuelan de verdad: no aletean, suben girando dentro de las térmicas y, al llegar arriba, se van planeando
// en línea recta a la siguiente. Salen según el día: hace falta que en la zona se vean buitres (GBIF) y que a esa hora haya térmica (previsión); el
// techo de la térmica es el previsto. El sitio de cada térmica y de cada bandada es inventado.
// · La térmica es una columna de aire que sube desde un punto del suelo (mejor, uno alto) y que el viento de cada altura va tumbando.
// · Los de una misma térmica giran todos hacia el mismo lado, repartidos a distintas alturas. Salen de ella con unos segundos de diferencia y hacia
//   el mismo sitio: por eso en las transiciones se les ve en fila o en paralelo, separados.
const CV = () => window.CV, KEY = 'pistalibre-vista-buitres', NUM = [10, 25, 50, 100, 150, 200],
  OP = {no: 'No', real: 'Según el día', ...Object.fromEntries(NUM.map(x => ['n' + x, String(x)]))};      // un número: esos en la zona, sea como sea el día
const R = Math.PI / 180, az = (a, b) => a + Math.random() * (b - a), KM = 111320;
const VEL = 13, CAE = 0.8;                       // girando en la térmica, despacio: 13 m/s (47 km/h) y 0,8 m/s de caída
const FINEZA = 15, VMIN = 70 / 3.6, VMAX = 80 / 3.6, VMED = (VMIN + VMAX) / 2;     // en transición: de 70 a 80 km/h, y 15 metros adelante por cada uno que bajan
let modo = OP[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : localStorage.getItem(KEY) === 'si' ? 'n50' : 'real', T = [], B = [], t0 = null, ocupado = false, dia = null, tDia = 0, prox = 0, cv = null, n = 0, orden = 0;
const n360 = v => ((v % 360) + 360) % 360, giro = (a, b) => n360(a - b + 180) - 180;
// ---------- la densidad, de 1 a 10: cuántos comparten térmica y lo separados que giran. Lo normal son unos pocos, a alturas bien distintas ----------
const DKEY = 'pistalibre-vista-buitres-dens'; let dens = Math.max(1, Math.min(10, Math.round(+localStorage.getItem(DKEY)) || 3));
const porTermica = () => [Math.max(1, Math.round(dens * 0.75)), Math.max(2, Math.round(dens * 1.6))];                     // 1: uno o dos · 3: de 2 a 5 · 10: de 8 a 16
const radio = () => az(34, 34 + 88 - 5.5 * dens);                                                                    // m: con pocos, círculos más abiertos
// ---------- la estela: por dónde ha pasado cada uno hace un momento; se borra sola hacia atrás ----------
const EKEY = 'pistalibre-vista-estela', PE = 1, EST = [0, 10, 20, 30, 60], e0 = localStorage.getItem(EKEY); let estela = e0 == null || !EST.includes(+e0) ? 20 : +e0;   // segundos ('1', el «sí» de antes: 20)
function deja(b, h) { b.te = (b.te || 0) + h; if (b.te < PE || b.lat == null) return; b.te = 0; (b.e = b.e || []).push([b.lon, b.lat, b.z, b.m === 'gira']); while (b.e.length > 60) b.e.shift(); }
// al nacer una bandada, lo que ya traía volado
function previa(b) { const e = [], x = {...b}; for (let i = 0; i < 60; i++) { x.f -= x.t.lado * VEL * x.ta / x.r * PE; x.h -= (x.t.sube - x.cae) * PE; if (x.h < 20) break; donde(x); e.push([x.lon, x.lat, x.z, true]); } b.e = e.reverse(); }
const met = (o, c) => { const k = KM * Math.cos(c.lat * R); return [(o.lon - c.lon) * k, (o.lat - c.lat) * KM]; }, dist = (a, b) => Math.hypot(...met(a, b));
const mueve = (o, x, y) => ({lat: o.lat + y / KM, lon: o.lon + x / (KM * Math.cos(o.lat * R))});

// ---------- el día: cuántos buitres hay por aquí y hasta dónde llega la térmica ----------
function mira(s) {
  const d = CV().capas?.buitres?.(s.lat, s.lon, CV().ahora?.() ?? Date.now()) || {n: null, top: null};
  dia = pedidos() ? {n: Math.max(800, d.n || 0), top: d.top >= 500 ? d.top : 900} : d;
  const w = CV().simEstado?.()?.w; dia.w = w || {dir: 0, kt: 0};
  // las nubes que pinta la vista 3D (nubes.js) mandan sobre la previsión de térmicas: son otra fuente (METAR, previsión por niveles o las de escuela)
  // y lo que ve el piloto tiene que cuadrar. Un manto bajo y cerrado no deja pasar el sol (no hay térmica), y nadie gira por encima de la base de una capa
  const N = (CV().nubes?.capas || []).filter(x => x.c >= 0.5 && !['ci', 'cs'].includes(x.t));
  dia.cubre = N.find(x => x.c >= 0.88 && ['st', 'sc', 'ns', 'as'].includes(x.t)) || null;
  dia.base = N.length ? Math.min(...N.map(x => x.b)) - 60 : null;                  // m QNH: 60 m por debajo de la base más baja
  if (dia.base != null) for (const t of T) { t.alto = Math.min(t.alto, dia.base - t.g); for (const b of B) if (b.t === t && b.h > t.alto) b.h = Math.max(20, t.alto); }
  const r = `día: ${dia.n ?? '–'} vistos, térmica ${dia.top ?? '–'} m, nubes ${dia.cubre ? 'cubierto de ' + dia.cubre.t : dia.base != null ? 'base ' + Math.round(dia.base) + ' m' : 'sin capa'}`; if (r !== ultimo) CV().log?.('buitres', ultimo = r, 0);
}
let ultimo = '';
const pedidos = () => modo[0] === 'n' && +modo.slice(1) || 0;
const deNoche = () => (CV().sol?.l ?? 1) < 0.7;                 // sin sol no hay térmica: están posados
const cuantas = () => deNoche() ? 0 : pedidos() ? 1 : !dia || dia.cubre || !(dia.top >= 350) || !(dia.n >= 30) ? 0 : dia.n >= 2000 ? 4 : dia.n >= 300 ? 3 : 1;       // bandadas a la vez, como mucho
const texto = () => modo === 'no' ? '' : deNoche() ? 'sin sol, posados' : pedidos() ? `${B.length} volando ahora` : !dia ? '' : dia.cubre ? 'cielo cubierto: sin sol no hay térmica' : dia.n == null || dia.top == null ? 'sin previsión: no salen' : dia.n < 30 ? 'en esta zona apenas se ven' : dia.top < 350 ? 'a esta hora no hay térmica' : `térmicas de hasta ${Math.round(dia.top * 3.28084 / 100) * 100} ft sobre el suelo`;

// ---------- las térmicas ----------
const viento = (p, m) => { try { return CV().simVientoEn?.(p.lat, p.lon, m * 3.28084) || dia.w; } catch { return dia.w; } };
async function termica(p, dmin, dmax, rumbo, abre = 50) {
  // de unos cuantos sitios al azar, el más alto: las laderas y las lomas se calientan antes
  let m = null; for (let i = 0; i < 6; i++) { const r = rumbo == null ? az(0, 360) : rumbo + az(-abre, abre), d = az(dmin, dmax), q = mueve(p, Math.sin(r * R) * d, Math.cos(r * R) * d), h = await CV().perfil.alto(q); if (h != null && (!m || h > m.g)) m = {...q, g: h}; }
  if (!m || !dia) return null;
  const alto = Math.min(dia.top * az(0.8, 1), dia.base == null ? Infinity : dia.base - m.g); if (alto < 150) return null;     // (bajo la base de las nubes; si no caben, no hay)
  const sube = Math.max(1.4, Math.min(4.5, 1 + dia.top / 700)) * az(0.8, 1.2), capas = [[0, 0]];   // m/s: más fuerte cuanto más alta
  // cuánto se ha ido con el viento a cada altura, de 50 en 50 m: lo que tarda el aire en subirlos por el viento que hay ahí (algo menos, porque sigue alimentándose del mismo sitio)
  for (let h = 50; h <= alto + 50; h += 50) { const w = viento(m, m.g + h), v = w ? w.kt * 0.5144 : 0, a = ((w?.dir || 0) + 180) * R, k = Math.min(1.3, 0.75 * v / sube) * 50, u = capas.at(-1); capas.push([u[0] + Math.sin(a) * k, u[1] + Math.cos(a) * k]); }
  return {id: ++n, ...m, alto, sube, capas, lado: Math.random() < 0.5 ? 1 : -1, vida: az(900, 2000)};
}
const eje = (t, h) => { const x = Math.max(0, Math.min(t.capas.length - 1.001, h / 50)), i = Math.floor(x), f = x - i, a = t.capas[i], b = t.capas[i + 1] || a; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };

// ---------- una bandada: nace en una térmica ya repartida por alturas, o a medio camino entre dos ----------
async function bandada(s) {
  const t = await termica(s, 2200, pedidos() > 50 ? 10500 : 8000, Math.random() < (pedidos() > 50 ? 0.35 : 0.65) ? s.trk ?? s.hdg : null); if (!t) return; T.push(t);
  const [k0, k1] = porTermica(), k = Math.min(pedidos() ? pedidos() - B.length : dia.n >= 300 ? 99 : 3, Math.floor(az(k0, k1 + 1))), id = ++n, f0 = az(0, 6.283), h0 = az(0, 1);
  for (let i = 0; i < k; i++) B.push({id: ++n, b: id, m: 'gira', t, h: (0.12 + 0.76 * ((i + h0 + az(-0.3, 0.3) + k) % k) / k) * t.alto, f: f0 + i * 2.4 + az(-0.4, 0.4), r: radio(),   // (repartidos de abajo arriba y alrededor)
     tope: az(0.84, 0.97), cae: az(0.8, 1.05), sale: null, ta: az(0.9, 1.1), vt: az(VMIN, VMAX)});
  for (const b of B) if (b.b === id) { donde(b); previa(b); }
}
// hasta dónde llega planeando hacia «a» (rad) gastando dos tercios de su altura, con el viento que lleva
const alcance = (b, a) => Math.min(alcanceA(b, a, 0.95), alcanceA(b, a, 0.4));
function alcanceA(b, a, k) { const w = viento(b, b.t.g + b.h * k) || {dir: 0, kt: 0}, v = w.kt * 0.5144, d = (w.dir + 180) * R - a, va = VMED, l = v * Math.sin(d); if (Math.abs(l) >= va) return 0; return Math.max(0, Math.sqrt(va * va - l * l) + v * Math.cos(d)) * b.h * 0.65 / (VMED / FINEZA); }
async function siguiente(b) {                    // el primero que llega arriba elige; los de su bandada van detrás
  const o = B.find(x => x.b === b.b && x.m === 'cruza') || B.find(x => x.b === b.b && x.a && x !== b); if (o?.a && T.includes(o.a) && o.a !== b.t) return o.a;
  const cerca = T.filter(t => { if (t === b.t || t === b.ant || B.filter(x => (x.t === t && x.m === 'gira') || x.a === t).length >= porTermica()[1]) return false; const c = eje(t, 300), [x, y] = met(mueve(t, c[0], c[1]), b), d = Math.hypot(x, y); return d > 1500 && d < alcance(b, Math.atan2(x, y)); }); if (cerca.length && Math.random() < 0.6) return cerca[Math.floor(Math.random() * cerca.length)];
  // si no hay ninguna a mano, otra nueva hacia donde lleguen con altura de sobra (casi nunca contra el viento)
  let m = null; for (let i = 0; i < 6; i++) { const a = az(0, 6.283), d = alcance(b, a); if (d > 2200 && (!m || Math.random() < 0.4)) m = {a, d}; }
  const t = m && await termica(b, 1500, Math.min(6500, m.d * 0.85), m.a / R, 12); if (t) T.push(t); return t || null;
}
function donde(b) {
  if (b.m === 'gira') { const c = eje(b.t, b.h), q = mueve(b.t, c[0] + Math.sin(b.f) * b.r, c[1] + Math.cos(b.f) * b.r); Object.assign(b, q, {z: b.t.g + b.h, trk: n360(b.f / R + 90 * b.t.lado), al: Math.atan((VEL * b.ta) ** 2 / (9.81 * b.r)) / R * b.t.lado}); }
  return b;
}
function paso(b, h) {
  if (b.m === 'gira') {
    b.f += b.t.lado * VEL * b.ta / b.r * h; b.h += (b.t.sube - b.cae) * h; b.t.vida -= 0; donde(b);
    if ((b.h > b.t.alto * b.tope || b.t.vida <= 0 && b.h > 150) && !b.pide && !b.a && !((b.nada = (b.nada || 0) - h) > 0)) { b.pide = true; b.sale = az(0, 14); siguiente(b).then(a => { b.a = a; if (!a) { b.pide = false; b.nada = 60; } }); }
    if (b.h > b.t.alto) b.h = b.t.alto;
    if (b.a && (b.sale -= h) <= 0) {           // sale en línea recta: cada uno por su calle, para no ir todos pegados
      const c = eje(b.a, b.h * 0.6), q = mueve(b.a, c[0], c[1]), [x, y] = met(q, b), l = az(-130, 130), d = Math.hypot(x, y) || 1; b.m = 'cruza'; b.meta = mueve(q, y / d * l, -x / d * l); b.al = 0; b.pide = false; b.va = 0;
      // al verlo salir, los de su bandada que ya van altos le siguen, uno tras otro
      if (!b.sigue) for (const o of B) if (o !== b && o.b === b.b && o.t === b.t && o.m === 'gira' && !o.a && o.h > o.t.alto * 0.45 && alcance(o, Math.atan2(x, y)) > d) Object.assign(o, {a: b.a, sale: az(4, 110 - 8 * dens), sigue: true});
    }
  } else {
    const [x, y] = met(b.meta, b), d = Math.hypot(x, y), w = viento(b, b.z) || {dir: 0, kt: 0}, a = (w.dir + 180) * R, v = w.kt * 0.5144, rec = Math.atan2(x, y), va = b.vt, quiere = (rec - Math.asin(Math.max(-0.95, Math.min(0.95, v * Math.sin(a - rec) / va)))) / R;   // (el morro, metido en el viento lo justo para ir recto)
    const gir = giro(quiere, b.trk), g = Math.max(-18 * h, Math.min(18 * h, gir)); b.trk = n360(b.trk + g); b.al = Math.max(-26, Math.min(26, gir * 1.2));
    Object.assign(b, mueve(b, (Math.sin(b.trk * R) * va + Math.sin(a) * v) * h, (Math.cos(b.trk * R) * va + Math.cos(a) * v) * h)); b.z -= b.vt / FINEZA * h; b.h = b.z - b.a.g;
    b.va = (b.va || 0) + h; if (b.va > 900) b.fuera = true;      // (no llega: se pierde de vista)
    // llega: entra en la térmica nueva a la altura que trae
    if (d < 118 || d > (b.dm ?? 1e9) + 250) { const t = b.a, hh = Math.max(40, b.z - t.g), c = eje(t, hh), [ex, ey] = met(mueve(t, c[0], c[1]), b); b.f = Math.atan2(-ex, -ey); b.r = Math.max(30, Math.min(118, Math.hypot(ex, ey))); Object.assign(b, {m: 'gira', ant: b.t, t, h: hh, a: null, dm: null, sigue: false, tope: az(0.84, 0.97)}); donde(b); }
    else { b.dm = Math.min(b.dm ?? 1e9, d); if (b.z < b.a.g + 30) b.z = b.a.g + 30; }
  }
}

// ---------- cada segundo: qué hay y cuándo sale otra bandada ----------
setInterval(async () => {
  const s = CV().simEstado?.(); if (!s || modo === 'no') { T = []; B = []; t0 = null; return; }
  if (Date.now() - tDia > 10000) { tDia = Date.now(); mira(s); }
  for (const b of new Set(B.map(x => x.b))) { const L = B.filter(x => x.b === b); if (!cuantas() || L.every(x => x.lat != null && dist(x, s) > 12000)) B = B.filter(x => x.b !== b); }
  B = B.filter(b => !b.fuera);
  T = T.filter(t => (t.vida > 0 || B.some(b => b.t === t || b.a === t)) && dist(t, s) < 16000);
  const h = CV().ahora?.() ?? Date.now(); if (Math.abs(prox - h) > 600e3) prox = h;
  if (!ocupado && !s.suelo && h >= prox && (pedidos() ? B.length < pedidos() : new Set(B.map(x => x.b)).size < cuantas())) { ocupado = true; try { for (let i = 0; i < (pedidos() ? 3 : 1) && (!pedidos() || B.length < pedidos()); i++) await bandada(s); } finally { ocupado = false; prox = h + (pedidos() ? 0 : az(40, 240) * 1000); } }
}, 1000);
function avanza() {
  const t = CV().ahora?.() ?? Date.now(); let dt = t0 == null ? 0 : (t - t0) / 1000; t0 = t; if (dt < 0 || dt > 90) dt = 0;
  for (const x of T) x.vida -= dt; for (; dt > 0; dt -= 0.5) for (const b of B) { const h = Math.min(0.5, dt); paso(b, h); deja(b, h); } for (const b of B) if (b.lat == null) donde(b);
}

// ---------- el dibujo ----------
// alas anchas con los dedos abiertos y un poco en V, cabeza corta y cola corta: [derecha, delante, arriba] en metros
const ALA = [[0, 0.26], [0.45, 0.34], [0.95, 0.27], [1.26, 0.13], [1.18, 0.09], [1.34, 0.02], [1.2, 0], [1.33, -0.1], [1.15, -0.1], [1.24, -0.21], [0.98, -0.21], [0.5, -0.3], [0.1, -0.24]].map(([x, y]) => [x, y, 0.02 + 0.13 * x * x]);
const CARAS = [[ALA, 0], [ALA.map(([x, y, z]) => [-x, y, z]), 0], [[[0, 0.2, 0], [0.42, 0.3, 0.05], [0.9, 0.24, 0.12], [0.86, 0.06, 0.11], [0.4, 0.05, 0.04], [0, 0, 0]], 1], [[[0, 0.2, 0], [-0.42, 0.3, 0.05], [-0.9, 0.24, 0.12], [-0.86, 0.06, 0.11], [-0.4, 0.05, 0.04], [0, 0, 0]], 1],
  [[[0.05, 0.52, 0], [0.11, 0.25, 0], [0.12, -0.2, 0], [0.17, -0.52, 0], [-0.17, -0.52, 0], [-0.12, -0.2, 0], [-0.11, 0.25, 0], [-0.05, 0.52, 0]], 2], [[[0, 0.62, 0], [0.06, 0.52, 0], [0.05, 0.42, 0], [-0.05, 0.42, 0], [-0.06, 0.52, 0]], 3]];
const COL = ['#2b2019', '#8a6a48', '#5b4433', '#e7dcc8'], tapa = new Map();
function cuadro(mapa, c, s) {
  if (!B.length || !c || s?.real || modo === 'no') { if (cv && !cv.hidden) cv.hidden = true; if (!B.length) t0 = null; return; }
  avanza(); const M = mapa.getContainer(), W = M.clientWidth, H = M.clientHeight; if (!W || !H) return;
  if (!cv || !M.contains(cv)) { cv?.remove(); cv = Object.assign(document.createElement('canvas'), {className: 'svtraf svosc'}); M.querySelector('.maplibregl-canvas-container').after(cv); }
  cv.hidden = false; const dpr = (CV().grafica?.dpr ?? 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round';
  const f = H / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * R), ch = Math.cos(c.hdg * R), sh = Math.sin(c.hdg * R), cp = Math.cos(c.cab * R), sp = Math.sin(c.cab * R), cb = Math.cos(c.bank * R), sb = Math.sin(c.bank * R);
  const pr = (E, N, U) => { const ad = E * sh + N * ch, de = E * ch - N * sh, z = ad * cp + U * sp, y0 = U * cp - ad * sp; return z < 3 ? null : [W / 2 + f * (de * cb - y0 * sb) / z, H / 2 - f * (de * sb + y0 * cb) / z, z]; };
  // todo lo del mismo tono va en un solo trazo: con cientos de buitres, uno por uno era un trabajo enorme para la gráfica
  const cercanos = B.length > (CV().grafica?.n.aves ?? 200) ? B.filter(b => b.lat != null).map(b => [dist(b, c), b]).sort((x, y) => x[0] - y[0]).slice(0, CV().grafica.n.aves).map(x => x[1]) : B;
  if (estela) {
    const tonos = new Map(), k = KM * Math.cos(c.lat * R); g.lineWidth = 1; g.lineCap = 'round';
    for (const b of cercanos) {
      if (!b.e || b.e.length < 2 || tapa.get(b.id)?.si) continue; const [E0, N0] = met(b, c), D = Math.hypot(E0, N0); if (D > 6000) continue;
      const E = b.e.slice(-Math.round(estela / PE)), n = E.length, p = D > 3000 ? 2 : 1, lej = Math.floor(D / 2000);
      // en ocho trozos, cada vez más tenues hacia atrás hasta borrarse; cálido subiendo, azul bajando
      let v0 = null, col = null, P = null;
      for (let i = 0; i <= n; i += p) {
        const q = i < n ? E[i] : [b.lon, b.lat, b.z, b.m === 'gira'], v = pr((q[0] - c.lon) * k, (q[1] - c.lat) * KM, q[2] - c.alt), cc = (q[3] ? 0 : 100) + lej * 10 + Math.min(7, Math.floor(i / n * 8));
        if (!v || v[0] < -200 || v[1] < -200 || v[0] > W + 200 || v[1] > H + 200) { v0 = null; col = null; continue; }
        if (cc !== col) { col = cc; P = tonos.get(cc); if (!P) tonos.set(cc, P = new Path2D()); if (v0) { P.moveTo(v0[0], v0[1]); P.lineTo(v[0], v[1]); } else P.moveTo(v[0], v[1]); } else P.lineTo(v[0], v[1]);
        v0 = v;
      }
    }
    for (const [cc, P] of tonos) { g.strokeStyle = cc < 100 ? '#c2410c' : '#1d4ed8'; g.globalAlpha = 0.55 * ((cc % 10 + 0.5) / 8) ** 1.5 * (1 - 0.18 * Math.floor(cc % 100 / 10)); g.stroke(P); }
    g.globalAlpha = 1;
  }
  const L = []; orden = 0;
  for (const b of cercanos) { if (b.lat == null) continue; const [E, N] = met(b, c), D = Math.hypot(E, N); if (D > 6500) continue; const U = b.z - c.alt, q = pr(E, N, U); if (!q || q[0] < -40 || q[1] < -40 || q[0] > W + 40 || q[1] > H + 40) continue;
    const t = tapa.get(b.id) || {t: 0}; tapa.set(b.id, t); if (Date.now() - t.t > 2000) { t.t = Date.now(); t.si = false; for (let i = 1; i < 9; i++) { const k = i / 9, h = mapa.queryTerrainElevation?.([c.lon + (b.lon - c.lon) * k, c.lat + (b.lat - c.lat) * k]); if (h != null && h > c.alt + U * k + 5) { t.si = true; break; } } }
    if (!t.si) { L.push({b, E, N, U, D, q}); orden++; } }
  if (tapa.size > 500) tapa.clear();
  const lejos = new Path2D(); let hayLejos = false;
  for (const {b, E, N, U, D, q} of L.sort((x, y) => y.D - x.D)) {
    // de cerca, a su tamaño (2,6 m de punta a punta); de lejos, lo justo para que se vea que es un ave
    const S = Math.max(1, (15 - 9 * Math.min(1, D / 5000)) * q[2] / (f * 2.6)), a = b.trk * R, ca = Math.cos(a), sa = Math.sin(a), r = b.al * R, cB = Math.cos(r), sB = Math.sin(r);
    // de lejos, solo la silueta, y todas juntas
    if (D > 900) { for (let l = 0; l < 2; l++) { const V = ALA.map(([X, Y, Z]) => { const X1 = l ? -X : X, x = X1 * cB + Z * sB, z = Z * cB - X1 * sB; return pr(E + (x * ca + Y * sa) * S, N + (Y * ca - x * sa) * S, U + z * S); }); if (V.some(v => !v)) continue; V.forEach((v, i) => i ? lejos.lineTo(v[0], v[1]) : lejos.moveTo(v[0], v[1])); lejos.closePath(); hayLejos = true; } continue; }
    g.globalAlpha = Math.max(0.55, 1 - D / 11000);
    for (const [P, k] of CARAS) { if (q[2] / S > 260 && k && k < 3 && k !== 2) continue; let ok = true; g.beginPath(); P.forEach(([X, Y, Z], i) => { const x = X * cB + Z * sB, z = Z * cB - X * sB, v = pr(E + (x * ca + Y * sa) * S, N + (Y * ca - x * sa) * S, U + z * S); if (!v) { ok = false; return; } i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1]); }); if (!ok) continue; g.closePath(); g.fillStyle = COL[k]; g.fill(); if (!k) { g.strokeStyle = COL[0]; g.lineWidth = 0.6; g.stroke(); } }
  }
  if (hayLejos) { g.globalAlpha = 0.8; g.fillStyle = g.strokeStyle = COL[0]; g.lineWidth = 0.6; g.fill(lejos); g.stroke(lejos); }
  g.globalAlpha = 1;
}
CV().buitres3d = {OP, get estela() { return estela; }, ponEstela(v) { estela = EST.includes(+v) ? +v : 20; localStorage.setItem(EKEY, String(estela)); }, EST, get dens() { return dens; }, ponDens(v) { v = Math.max(1, Math.min(10, Math.round(+v) || 3)); if (v === dens) return; dens = v; localStorage.setItem(DKEY, String(v)); T = []; B = []; prox = 0; }, get cuantos() { return B.length; }, cuadro, avanza, texto, get modo() { return modo; }, pon(v) { if (!OP[v]) return; modo = v; localStorage.setItem(KEY, v); T = []; B = []; tDia = 0; prox = 0; }, get aves() { return B; }, get termicas() { return T; }, get dia() { return dia; }, get vistos() { return orden; }, eje};
}
