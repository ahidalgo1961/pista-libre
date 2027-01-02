{
// Nubes en la vista 3D, solo en el simulador. Qué hay y a qué altura sale del METAR más cercano (si es reciente) y de la
// previsión por niveles (vientos.js, nubes); el género (cúmulos, estratocúmulos, estratos, altocúmulos, cirros…) se deduce
// de la altura, la cantidad, el grosor, la inestabilidad y la lluvia. DÓNDE está cada nube es inventado: ningún dato lo da.
// Se pintan con una capa propia de MapLibre (WebGL): las de desarrollo vertical, con grupos de bolas de vapor iluminadas
// por el sol de esa hora, y las capas extensas, con mantos de textura. Las montañas las tapan, el viento las mueve y, si
// entras en una, dejas de ver.
const CV = () => window.CV;
const KEY = 'pistalibre-sim-nubes';
const FT = 0.3048, D2R = Math.PI / 180, MX = 111320 * Math.cos(40 * D2R), MY = 110950;   // metros locales por grado (fijos: las nubes no bailan)
const OP = {real: 'Las reales (METAR y previsión)', no: 'Sin nubes', cu: 'Cúmulos de buen tiempo', sct: 'Cúmulos dispersos', tcu: 'Cúmulos congestus', cb: 'Cumulonimbos (tormenta)', sc: 'Estratocúmulos', st: 'Estratos (cubierto bajo)', ns: 'Nimboestratos (lluvia)', ac: 'Altocúmulos', as: 'Altoestratos', ci: 'Cirros', cs: 'Cirroestratos'};
const NOMBRE = {cu: 'cúmulos', tcu: 'cúmulos congestus', cb: 'cumulonimbos', sc: 'estratocúmulos', st: 'estratos', ns: 'nimboestratos', ac: 'altocúmulos', as: 'altoestratos', ci: 'cirros', cs: 'cirroestratos'};
let modo = OP[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'real';

// ---------- qué nubes hay: [{t: género, b: base m, h: techo m, c: cobertura 0–1}] ----------
function genero(bAgl, c, grosor, x) {                       // bAgl y grosor en metros
  if (bAgl > 6000) return c > 0.75 ? 'cs' : 'ci';
  if (bAgl > 2300) return c > 0.85 ? 'as' : 'ac';
  if (x.lluvia > 0.3 && c > 0.8) return 'ns';
  if (x.cape > 700 && grosor > 2500 && c > 0.35) return x.lluvia > 0.2 ? 'cb' : 'tcu';
  if (c > 0.88) return bAgl < 700 ? 'st' : 'sc';
  if (c > 0.55) return 'sc';
  return 'cu';
}
const OCT = {FEW: 0.2, SCT: 0.44, BKN: 0.75, OVC: 1, VV: 1};
function delMetar(e, elev) {
  const t = String(e.metar || '').split(/\b(?:TEMPO|BECMG|NOSIG|RMK)\b/)[0], l = [];
  for (const m of t.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?/g)) l.push({b: +m[2] * 100 * FT + elev, c: OCT[m[1]], tipo: m[3] ? m[3].toLowerCase() : null});
  return {l, limpio: /\bCAVOK\b/.test(t) ? 5000 * FT : /\b(NSC|NCD|SKC|CLR)\b/.test(t) ? 10000 * FT : 0, lluvia: /(?:^|\s)(?:\+|-)?(?:TS|SH)?(?:RA|DZ|SN)\b/.test(t) ? 1 : 0};
}
let metar = null, tMetar = 0;
function real(s, ms) {
  if (Date.now() - tMetar > 600e3) { tMetar = Date.now(); CV().metar?.data?.().then(d => { metar = d?.estaciones || []; tCapas = 0; }); }
  const P = CV().vientos?.nubes?.(s.lat, s.lon, ms), x = {cape: P?.cape || 0, lluvia: P?.lluvia || 0}, suelo = P?.elev || 0, out = [];
  // METAR: a menos de 40 NM y de hace menos de 2 h respecto a la hora del simulador
  const near = (metar || []).filter(e => e.lat != null && Math.abs(e.t * 1000 - ms) < 2 * 3600e3).map(e => ({e, d: CV().km(s, {lat: +e.lat, lon: +e.lon}) / 1.852})).filter(o => o.d < 40).sort((p, q) => p.d - q.d)[0];
  let tope = 0;
  if (near) {
    const a = (CV().all || []).find(q => q.icao === near.e.id), el = CV().elevDe(a) ?? suelo, M = delMetar(near.e, el); x.lluvia = Math.max(x.lluvia, M.lluvia);
    for (const n of M.l) { const g = n.tipo || genero(n.b - el, n.c, 600, x); out.push({t: g, b: n.b, h: n.b + GROSOR[g], c: n.c}); tope = Math.max(tope, n.b + 600); }
    if (M.limpio) tope = Math.max(tope, el + M.limpio);
    else if (M.l.length) tope = Math.max(tope, el + 10000 * FT);   // (por debajo de 10.000 ft manda el METAR; por encima, la previsión)
  }
  // previsión: los niveles seguidos con nubes son una sola capa
  let g = null; const capas = [];
  for (const n of P?.layers || []) { if (n.c < 15) { g = null; continue; } if (g && n.lo - g.h < 5) { g.h = n.hi; g.c = Math.max(g.c, n.c / 100); } else capas.push(g = {b: n.lo, h: n.hi, c: n.c / 100}); }
  for (const n of capas) if (n.b >= tope && n.b < 6000) { const t = genero(n.b - suelo, n.c, n.h - n.b, x); out.push({t, b: n.b, h: ['cu', 'sc', 'ac', 'st', 'as'].includes(t) ? Math.min(n.h, n.b + GROSOR[t] * 1.3) : n.h, c: n.c}); }
  if (P?.altas >= 15) { const c = P.altas / 100, t = c > 0.75 ? 'cs' : 'ci'; out.push({t, b: 8500, h: 8500 + GROSOR[t], c}); }
  return {l: out.slice(0, 5), fuente: near && P ? `METAR ${near.e.id} y previsión` : near ? `METAR ${near.e.id}` : P ? 'previsión' : ''};
}
const GROSOR = {cu: 550, tcu: 2600, cb: 8000, sc: 450, st: 350, ns: 2500, ac: 300, as: 900, ci: 300, cs: 300};
// las de escuela: la altura, sobre el terreno que tienes debajo al elegirlas
const ESC = {cu: [1200, 0.2], sct: [1300, 0.45], tcu: [1200, 0.35], cb: [1100, 0.5], sc: [1200, 0.75], st: [450, 1], ns: [700, 1], ac: [3800, 0.6], as: [3600, 1], ci: [8500, 0.5], cs: [8500, 0.95]};
let sueloEsc = null;
function capasDe(s, ms) {
  if (modo === 'no') return {l: [], fuente: ''};
  if (modo === 'real') return real(s, ms);
  if (sueloEsc == null) { const a = CV().vista?.alto?.(s.lat, s.lon); sueloEsc = a ?? Math.max(0, s.alt * FT - 700); }
  const [h, c] = ESC[modo], t = modo === 'sct' ? 'cu' : modo;
  return {l: [{t, b: sueloEsc + h, h: sueloEsc + h + GROSOR[t], c}], fuente: 'inventadas'};
}

// ---------- texturas: ruido que se repite; el canal R, repartido por igual (umbral = cobertura exacta), G: celdillas ----------
const N = 256; let ruidoR = null, tex = null;
function ruido() {
  let sem = 7; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  const oct = (p) => { const g = Array.from({length: p * p}, rnd), o = new Float32Array(N * N), su = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * p, fy = y / N * p, i = fx | 0, j = fy | 0, u = su(fx - i), v = su(fy - j), G = (a, b) => g[(b % p) * p + a % p]; o[y * N + x] = (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; } return o; };
  const fbm = ps => { const o = new Float32Array(N * N); let a = 1; for (const p of ps) { const q = oct(p); for (let i = 0; i < o.length; i++) o[i] += q[i] * a; a *= 0.55; } return o; };
  const igual = o => { const ix = Array.from(o.keys()).sort((a, b) => o[a] - o[b]), r = new Uint8Array(o.length); ix.forEach((i, k) => { r[i] = k / o.length * 256; }); return r; };
  const R = igual(fbm([4, 8, 16, 32, 64])), K = 14, pt = Array.from({length: K * K}, () => [rnd(), rnd()]), G = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * K, fy = y / N * K, i = fx | 0, j = fy | 0; let d = 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = pt[((j + b + K) % K) * K + (i + a + K) % K], e = Math.hypot(i + a + q[0] - fx, j + b + q[1] - fy); if (e < d) d = e; } G[y * N + x] = -d; }
  const g = igual(G), B = igual(fbm([16, 32, 64, 128])), px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { px[i * 4] = R[i]; px[i * 4 + 1] = g[i]; px[i * 4 + 2] = B[i]; px[i * 4 + 3] = 255; }
  ruidoR = R; return px;
}
const lee = (u, v) => { const x = ((u % 1) + 1) % 1 * N | 0, y = ((v % 1) + 1) % 1 * N | 0; return ruidoR[y * N + x] / 255; };
// mantos: tamaño del dibujo (m), estirado, cuánto pesan las celdillas, borde, opacidad y luz por debajo y por encima
const MANTO = {sc: {m: 26000, e: 1, g: 0.55, s: 0.22, a: 0.93, ab: 0.70, ar: 1}, st: {m: 60000, e: 1, g: 0, s: 0.5, a: 0.97, ab: 0.68, ar: 0.98}, ns: {m: 70000, e: 1, g: 0, s: 0.5, a: 1, ab: 0.50, ar: 0.97},
  ac: {m: 13000, e: 1, g: 0.85, s: 0.3, a: 0.85, ab: 0.88, ar: 1}, as: {m: 80000, e: 1.6, g: 0, s: 0.6, a: 0.9, ab: 0.74, ar: 0.98}, ci: {m: 52000, e: 5, g: 0, s: 0.75, a: 0.62, ab: 1, ar: 1}, cs: {m: 90000, e: 2.5, g: 0, s: 0.9, a: 0.5, ab: 0.97, ar: 1}};
// género → cómo se siembran las nubes sueltas: lado de la casilla, radio, achatado
const BULTO = {cu: {k: 3000, r: [380, 820]}, tcu: {k: 6500, r: [900, 1700]}, cb: {k: 26000, r: [3200, 5200]}, sc: {k: 1150, r: [430, 700]}};
const h3 = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 - 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// una nube suelta: bolas [x, y, z, r, achatado, semilla, luz, base]; x, y en metros locales
function bolas(L, cx, cy, i, j, lejos, out) {
  const B = BULTO[L.t], R = B.r[0] + (B.r[1] - B.r[0]) * h3(i, j, 3) ** 1.4, H = L.h - L.b, q = k => h3(i * 31 + k, j * 17 - k, 5 + k), P = (x, y, z, r, sy, k) => out.push([cx + x, cy + y, z, r, sy, q(k + 90), Math.min(1, Math.max(0, (z - L.b) / H)), L.b]);
  if (L.t === 'sc') { const n = lejos ? 1 : 3; for (let k = 0; k < n; k++) P((q(k) - 0.5) * R, (q(k + 9) - 0.5) * R, L.b + H * (0.42 + 0.2 * q(k + 20)), R * (0.75 + 0.35 * q(k + 30)), Math.min(0.6, H * 0.75 / R), k); return; }
  if (L.t === 'cu') {
    const alto = H * (0.55 + 0.6 * h3(i, j, 4)), n = lejos ? 7 : 24, giro = q(300) * 3.14, cg = Math.cos(giro), sg = Math.sin(giro);
    // un zócalo de bolas grandes y planas (la base común) y, encima, coliflor que crece hacia el centro
    for (let k = 0; k < n; k++) {
      const zoc = k < n * 0.35, a = (k + q(k) * 0.8) / (zoc ? n * 0.35 : n) * 6.283 * (zoc ? 1 : 2.6), d = Math.sqrt(q(k + 30)) * R * (zoc ? 0.8 : 0.72), up = zoc ? 0 : (1 - (d / R) ** 1.5) * alto * (0.3 + 0.7 * q(k + 60)), r = R * (lejos ? 0.7 : zoc ? 0.6 : 0.42) * (0.75 + 0.45 * q(k + 45)) * (1 - 0.3 * d / R);
      const X = Math.cos(a) * d * 1.35, Y = Math.sin(a) * d * 0.85; P(X * cg - Y * sg, X * sg + Y * cg, L.b + r * (zoc ? 0.25 : 0.45) + up, r, zoc ? 0.62 : 0.9, k);
    }
    return;
  }
  // torres: varias columnas que se estrechan hacia arriba; el cumulonimbo acaba en yunque
  const cb = L.t === 'cb', n = lejos ? 20 : cb ? 58 : 38;
  for (let k = 0; k < n; k++) { const f = (k + q(k + 7)) / n, a = q(k) * 6.283, anch = R * (1 - 0.5 * f) * (cb ? 0.75 : 1), d = Math.sqrt(q(k + 30)) * anch * 0.8, r = R * (cb ? 0.36 : 0.4) * (0.75 + 0.5 * q(k + 45)) * (1 - 0.3 * f) * (lejos ? 1.35 : 1); P(Math.cos(a) * d, Math.sin(a) * d, L.b + r * 0.45 + f * H * (cb ? 0.86 : 0.92), r, 0.9, k); }
  if (cb) for (let k = 0; k < (lejos ? 9 : 22); k++) { const a = q(k + 200) * 6.283, d = Math.sqrt(q(k + 230)) * R * 2.1; P(Math.cos(a) * d + R * 0.9, Math.sin(a) * d, L.b + H * (0.9 + 0.06 * q(k + 260)), R * (0.6 + 0.4 * q(k + 245)), 0.24, k + 100); }
}

// ---------- estado ----------
let mapa = null, caja = null, velo = null, gl = null, pB = null, pM = null, vaoB = null, vaoM = null, buf = null, mal = false;
let capas = [], fuente = '', tCapas = 0, clave = '', L0 = null, B = [], datos = null, nB = 0, tOrden = 0, cam = null, luz = null, cieloK = '', velado = 0;
const movil = matchMedia('(pointer: coarse)').matches, RAD = movil ? 17000 : 27000, RSC = movil ? 6000 : 10000;
const loc = (lat, lon) => [lon * MX, lat * MY];
// el viento a la altura de la nube la mueve
const derivaDe = (L, ms) => { const w = L.w; if (!w) return [0, 0]; const t = (ms % 864e5) / 1000 * w.kt * 0.5144; return [-Math.sin(w.dir * D2R) * t, -Math.cos(w.dir * D2R) * t]; };
const grosBase = L => L.t === 'sc' || !BULTO[L.t];

function siembra(ms) {
  B = [];
  for (const [n, L] of capas.entries()) {
    const b = BULTO[L.t]; if (!b) continue;
    const [dx, dy] = derivaDe(L, ms), rad = L.t === 'sc' ? RSC : L.t === 'cb' ? 70000 : L.t === 'tcu' ? RAD * 1.4 : RAD, x0 = cam.x - dx, y0 = cam.y - dy, M = MANTO.sc;
    for (let j = Math.floor((y0 - rad) / b.k); j <= (y0 + rad) / b.k; j++) for (let i = Math.floor((x0 - rad) / b.k); i <= (x0 + rad) / b.k; i++) {
      const x = (i + 0.15 + 0.7 * h3(i, j, 1 + n)) * b.k, y = (j + 0.15 + 0.7 * h3(i, j, 2 + n)) * b.k, d = Math.hypot(x - x0, y - y0); if (d > rad) continue;
      if (L.t === 'sc') { if (lee(x / M.m, y / M.m) < 1 - L.c * 0.97) continue; } else if (h3(i, j, 9 + n) > L.c * (L.t === 'cb' ? 1 : 1.25) * (0.45 + 1.1 * lee(x / 60000, y / 60000))) continue;   // (en grupos, no repartidas por igual)
      bolas(L, x + dx, y + dy, i, j, d > (L.t === 'sc' ? RSC * 0.5 : L.t === 'cb' ? 35000 : 10000), B);
    }
  }
  if (B.length > (movil ? 2600 : 6500)) { B.sort((p, q) => (p[0] - cam.x) ** 2 + (p[1] - cam.y) ** 2 - (q[0] - cam.x) ** 2 - (q[1] - cam.y) ** 2); B.length = movil ? 2600 : 6500; }
  tOrden = 0;
}
// de lejos a cerca (las transparencias lo necesitan), unas pocas veces por segundo
function ordena() {
  for (const p of B) p.d = (p[0] - cam.x) ** 2 + (p[1] - cam.y) ** 2 + (p[2] - cam.z) ** 2;
  B.sort((p, q) => q.d - p.d);
  if (!datos || datos.length < B.length * 8) datos = new Float32Array(Math.max(64, B.length) * 8);
  B.forEach((p, i) => { datos[i * 8] = p[0] - L0.x; datos[i * 8 + 1] = p[1] - L0.y; for (let k = 2; k < 8; k++) datos[i * 8 + k] = p[k]; });
  nB = B.length;
}

// ---------- el sol de esa hora ----------
function sol(lat, lon, ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545, g = (357.53 + 0.98560028 * d) * D2R, l = (280.46 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R, e = 23.44 * D2R;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = (280.46 + 360.985647 * d + lon) * D2R - ra, f = lat * D2R;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h)), az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(h));
  const a = Math.max(alt, 0.12), bajo = Math.max(0, Math.min(1, 1 - (alt - 0.02) / 0.3));
  const k = 1;                                               // (lo que oscurecen de noche va con el resto de la escena: noche())
  return {dir: [Math.sin(az) * Math.cos(a), Math.cos(az) * Math.cos(a), Math.sin(a)], luz: [k, (1 - 0.13 * bajo) * k, (1 - 0.3 * bajo) * k], som: [(0.60 + 0.03 * bajo) * k, (0.66 - 0.04 * bajo) * k, 0.76 * k]};
}

// ---------- WebGL ----------
const COMUN = `precision highp float; uniform sampler2D uT; uniform vec3 uLuz, uSom, uBruma;`;
const VB = `#version 300 es
precision highp float; layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; uniform mat4 uM; uniform vec3 uC; uniform float uR; out vec2 vQ; out vec4 vD; out vec3 vN0, vN1, vN2; out float vS;
void main(){ vec3 c=a.xyz; vec3 f=c-uC; float d=length(f); vec3 w=f/max(d,1.); vec3 r=normalize(cross(w, abs(w.z)>.985?vec3(0.,1.,0.):vec3(0.,0.,1.))); vec3 u=cross(r,w); float R=a.w;
 vec3 p=c+(r*q.x+u*q.y*vec3(1.,1.,b.x))*R; vQ=q; vS=b.y; vD=vec4(p.z-b.w, b.z, d, clamp((d-R*.25)/(R*.9+60.),0.,1.)*smoothstep(uR, uR*.8, d)); vN0=r; vN1=u; vN2=-w; gl_Position=uM*vec4(p,1.); gl_Position.z=min(gl_Position.z, gl_Position.w*.99999); }`;
const FB = `#version 300 es
${COMUN} uniform vec3 uSol; in vec2 vQ; in vec4 vD; in vec3 vN0, vN1, vN2; in float vS; out vec4 o;
void main(){ float r2=dot(vQ,vQ); if(r2>1.) discard; vec2 s=vec2(vS*7.3, vS*3.1); vec4 n1=texture(uT, vQ*.17+s), n2=texture(uT, vQ*.3+s.yx); float n=n1.r*.5+n2.b*.5;
 float a=smoothstep(.06,.62, (1.-sqrt(r2))*1.25+(n-.5)*.75); a*=smoothstep(-25.,45.,vD.x)*vD.w; if(a<.01) discard;
 vec2 g=(vec2(texture(uT,vQ*.3+s.yx+vec2(.012,0.)).b, texture(uT,vQ*.3+s.yx+vec2(0.,.012)).b)-n2.b)*1.1; vec2 m=vQ*.8-g; vec3 N=normalize(vN0*m.x+vN1*m.y+vN2*sqrt(max(.08,1.-dot(m,m)*.8)));
 float l=clamp(dot(N,uSol)*.5+.5,0.,1.); l=l*l*.5+l*.5; float al=smoothstep(0.,.75,vD.y); l=clamp(l*(.38+.34*al)+al*.4+(n-.5)*.10,0.,1.); vec3 c=mix(uSom,uLuz,l); c+=pow(max(dot(-vN2,uSol),0.),12.)*(1.-a)*.35*uLuz;
 float h=1.-exp(-vD.z/42000.); c=mix(c,uBruma,h*.85); o=vec4(c*a,a)*.96; }`;
const VM = `#version 300 es
precision highp float; layout(location=0) in vec2 q; uniform mat4 uM; uniform vec3 uP; uniform float uX; out vec2 vP; void main(){ vP=q*uX; gl_Position=uM*vec4(uP.xy+vP, uP.z, 1.); gl_Position.z=min(gl_Position.z, gl_Position.w*.99999); }`;
const FM = `#version 300 es
${COMUN} uniform vec4 uA, uE; uniform vec3 uF; uniform vec2 uO; uniform float uX, uH; in vec2 vP; out vec4 o;
void main(){ float d=length(vP); if(d>uX) discard; vec2 w=vec2(dot(vP,uE.xy), dot(vP,uE.zw)*uF.x); vec4 t=texture(uT, w*uA.x+uO), t2=texture(uT, (w*uA.x+uO)*5.3+.37); float cel=texture(uT, w*uA.x+uO).g;
 float n=mix(t.r, t.r*.45+cel*.55, uF.y)+(t2.b-.5)*.22; float e=1.-uA.y; float a=uA.y>.96?mix(1.,smoothstep(0.,.5,n+.3),.25):smoothstep(e-uA.z*.35, e+uA.z*.65, n);
 a*=uA.w*smoothstep(uX, uX*.55, d)*uF.z; a*=smoothstep(uH*.5, uH, length(vec2(d, 0.))+.001); if(a<.01) discard;
 float re=0.; if(uRe.w>0.){ vec2 u=w*uA.x+uO, k=uRe.xy; re=(texture(uT,u*3.+k*.022).b-texture(uT,u*3.-k*.022).b)*1.1+(texture(uT,u*9.+k*.03).r-texture(uT,u*9.-k*.03).r)*.7*exp(-d/9000.)+(texture(uT,u*31.+k*.04).r-texture(uT,u*31.-k*.04).r)*.5*exp(-d/2500.); re*=uRe.w; }
 vec3 c=mix(uSom, uLuz, clamp(uE.x*0.+uH*0.+uBr(n,t2.b)-uRe.w*.16-re,0.,1.)); float h=1.-exp(-d/52000.); c=mix(c,uBruma,h*.8); o=vec4(c*a,a); }`;
function programa(v, f) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('nubes: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('nubes: ' + gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return {p, u};
}
const CAPA = {id: 'nubes', type: 'custom', renderingMode: '3d',
  onAdd(_, g) {
    gl = g; mal = false;
    try {
      pB = programa(VB, FB); pM = programa(VM, FM.replace('uniform float uX, uH;', 'uniform float uX, uH; uniform vec4 uRe; uniform vec2 uBr2; float uBr(float n,float m){ return mix(uBr2.x,uBr2.y,n)+(m-.5)*.12; }'));
      const px = ruido(); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const q = gl.createBuffer(); buf = gl.createBuffer(); const quad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
      vaoB = gl.createVertexArray(); gl.bindVertexArray(vaoB); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); quad();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (const [i, o] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i, 1); }
      vaoM = gl.createVertexArray(); gl.bindVertexArray(vaoM); quad(); gl.bindVertexArray(null);
    } catch (e) { mal = true; console.error(e); }
  },
  onRemove(_, g) { for (const p of [pB, pM]) if (p) g.deleteProgram(p.p); for (const v of [vaoB, vaoM]) if (v) g.deleteVertexArray(v); if (buf) g.deleteBuffer(buf); if (tex) g.deleteTexture(tex); pB = pM = vaoB = vaoM = buf = tex = null; tOrden = 0; subir = true; },
  render(_, args) {
    if (!pB || mal || !cam || !L0 || !capas.length) return;
    const M0 = args.defaultProjectionData?.mainMatrix || args.modelViewProjectionMatrix, W = 40075016.686, lat = L0.lat * D2R;
    // de metros locales (este, norte, altura) alrededor de L0 a la proyección: en doble precisión hasta el final
    const mx = (L0.lon + 180) / 360, my = (1 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / Math.PI) / 2, sx = 1 / MX / 360, sy = -1 / MY / 360 / Math.cos(lat), sz = 1 / (W * Math.cos(lat)), M = new Float32Array(16);
    for (let r = 0; r < 4; r++) { M[r] = M0[r] * sx; M[4 + r] = M0[4 + r] * sy; M[8 + r] = M0[8 + r] * sz; M[12 + r] = M0[r] * mx + M0[4 + r] * my + M0[12 + r]; }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    const comun = P => { gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uM, false, M); gl.uniform1i(P.u.uT, 0); const q = noche(); gl.uniform3fv(P.u.uLuz, luz.luz.map(v => v * q)); gl.uniform3fv(P.u.uSom, luz.som.map(v => v * q)); gl.uniform3fv(P.u.uBruma, bruma); };
    const cx = cam.x - L0.x, cy = cam.y - L0.y, ms = CV().ahora?.() ?? Date.now();
    // los mantos más lejanos en altura, primero; las bolas, en medio de los que quedan al otro lado y a este
    const mantos = capas.flatMap(L => { const m = MANTO[L.t]; if (!m) return []; const z = L.h - L.b > 700 && L.t !== 'ci' ? [L.b, L.h] : [L.b + (L.h - L.b) * 0.4]; return z.map(alt => ({L, m, alt})); }).sort((a, b) => Math.abs(b.alt - cam.z) - Math.abs(a.alt - cam.z));
    const manto = ({L, m, alt}) => {
      const dz = Math.abs(cam.z - alt), P = pM, X = L.b > 5500 ? 160000 : 90000, d = derivaDe(L, ms), a = L.w ? (L.w.dir + 90) * D2R : 0.5, dir = m.e > 1 ? [Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)] : [1, 0], T = 1 / m.m, wx = cam.x - d[0], wy = cam.y - d[1];
      const U = (wx * dir[0] + wy * dir[1]) * T / m.e, V = (-wx * dir[1] + wy * dir[0]) * T;
      comun(P); gl.uniform3f(P.u.uP, cx, cy, alt); gl.uniform1f(P.u.uX, X); gl.uniform4f(P.u.uA, T, L.c, m.s, m.a); gl.uniform4f(P.u.uE, dir[0] / m.e, dir[1] / m.e, -dir[1], dir[0]);
      gl.uniform3f(P.u.uF, 1, m.g, Math.min(1, dz / 90)); gl.uniform2f(P.u.uO, U % 1, V % 1); gl.uniform1f(P.u.uH, L.t === 'sc' ? RSC * 0.9 : 0.001);
      // desde arriba, el lado de los bultos que da al sol, claro, y el otro en sombra: si no, un cubierto es una pantalla en blanco
      { const sx = luz.dir[0], sy = luz.dir[1], q = Math.hypot(sx, sy) || 1; gl.uniform4f(P.u.uRe, (sx * dir[0] + sy * dir[1]) / q, (-sx * dir[1] + sy * dir[0]) / q, 0, cam.z > alt && L.b < 5500 ? 1 : 0); }
      const bajo = cam.z < alt, l = bajo ? m.ab : m.ar; gl.uniform2f(P.u.uBr2, bajo ? Math.min(1, l * 1.25 - 0.12) : l - 0.22, bajo ? l * 0.72 : l);   // por debajo, lo más grueso es lo más gris
      gl.bindVertexArray(vaoM); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const zB = capas.filter(L => BULTO[L.t]), corte = zB.length ? Math.min(...zB.map(L => Math.abs((L.b + L.h) / 2 - cam.z))) : 0; let hechas = !zB.length || !nB;
    const pinta = () => { hechas = true; if (tOrden === 0 || subir) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, datos.subarray(0, nB * 8), gl.DYNAMIC_DRAW); subir = false; }
      comun(pB); gl.uniform3f(pB.u.uC, cx, cy, cam.z); gl.uniform3fv(pB.u.uSol, luz.dir); gl.uniform1f(pB.u.uR, capas.some(L => L.t === 'cb') ? 70000 : capas.every(L => !BULTO[L.t] || L.t === 'sc') ? RSC : RAD * 1.4); gl.bindVertexArray(vaoB); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const TANDA = 400; for (let i = 0; i < nB; i += TANDA) { gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, i * 32); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, i * 32 + 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(TANDA, nB - i)); } };   // (por tandas: ninguna ocupa la gráfica mucho rato)
    for (const x of mantos) { if (!hechas && Math.abs(x.alt - cam.z) < corte && x.L.t !== 'sc') pinta(); manto(x); }
    if (!hechas) pinta();
    gl.bindVertexArray(null); gl.depthMask(true);
  }};
let subir = false, S0 = null; const bruma = [0.86, 0.91, 0.96];

const noche = () => { const l = CV().sol?.l ?? 1; return l > 0.75 ? 1 : 0.1 + 1.2 * l; };   // las nubes, con la luz que queda
// dentro de una nube no se ve: cuánto (0–1)
function dentro() {
  let v = 0, ms = CV().ahora?.() ?? Date.now();
  for (const p of B) { const r = p[3], dx = p[0] - cam.x, dy = p[1] - cam.y, dz = (p[2] - cam.z) / p[4]; if (cam.z < p[7] || Math.abs(dx) > r || Math.abs(dy) > r) continue; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / r; if (d < 0.8) v = 1 - (1 - v) * (1 - Math.min(0.75, (0.8 - d) * 1.7)); }
  for (const L of capas) { const m = MANTO[L.t]; if (!m || L.t === 'sc' || cam.z < L.b || cam.z > L.h) continue; const d = derivaDe(L, ms), f = Math.min(1, Math.min(cam.z - L.b, L.h - cam.z) / 60), n = L.c > 0.96 ? 1 : Math.max(0, Math.min(1, (lee((cam.x - d[0]) / m.m, (cam.y - d[1]) / m.m) - (1 - L.c)) / 0.15)); v = Math.max(v, f * n * (L.b > 5500 ? 0.45 : 1)); }
  return Math.min(1, v);
}
// cielo más gris cuanto más cubierto lo tienes por encima
function cielo() {
  let g = 0; for (const L of capas) if (cam.z < L.b + 100) g = 1 - (1 - g) * (1 - L.c ** 2 * ({ns: 1, st: 0.95, as: 0.8, sc: 0.75, cb: 0.6, cs: 0.35}[L.t] || 0.15));
  const N = CV().sol?.ahora(S0), n = N ? N.l : 1; g = Math.round(g * 10) / 10; const k = `${g}|${n.toFixed(2)}`; if (k === cieloK) return; cieloK = k;
  // de día, del azul al gris según lo cubierto; con el sol bajo o puesto, el color de esa hora (y cubierto, el mismo gris con esa luz)
  const mz = (a, b, h) => a.map((v, i) => { const x = h && n < 1 ? h[i] : v; return x + (b[i] * (n < 1 ? n : 1) - x) * g; }), mez = (a, b, h) => '#' + mz(a, b, h).map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  try { mapa.setSky({'sky-color': mez([91, 155, 213], [150, 162, 175], N?.cielo), 'horizon-color': mez([219, 233, 246], [205, 212, 219], N?.horiz), 'fog-color': mez([232, 238, 243], [205, 211, 217], N?.bruma), 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 - 0.2 * g, 'atmosphere-blend': 0.6}); } catch { /* sin cielo */ }
  const f = mz([219, 233, 246], [205, 212, 219], N?.horiz); bruma.forEach((_, i) => { bruma[i] = f[i] / 255; });
}

// ---------- lo llama la vista 3D en cada fotograma, antes de colocar la cámara ----------
function cuadro(m, box, s) {
  if (m !== mapa) mal = false;
  S0 = s; if (mal) { if (m !== mapa) { mapa = m; cieloK = ''; } capas = []; cam = {x: 0, y: 0, z: s.alt * FT}; return cielo(); }
  if (m !== mapa) { mapa = m; caja = box; clave = ''; cieloK = ''; velo = Object.assign(document.createElement('div'), {className: 'svnube'}); box.querySelector('.svmap').after(velo); }
  const hay = !!mapa.getLayer('nubes');
  if (s.real || modo === 'no' || CV().grafica?.n.nubes === false) { if (hay) mapa.removeLayer('nubes'); if (capas.length || velado) { capas = []; B = []; nB = 0; velo.style.opacity = 0; velado = 0; } rotulo(); if (mapa) { cam = {x: 0, y: 0, z: s.alt * FT}; cielo(); } return; }
  const ms = CV().ahora?.() ?? Date.now(), ahora = performance.now(), [x, y] = loc(s.lat, s.lon); cam = {x, y, z: s.alt * FT};
  if (!tCapas || ahora - tCapas > 15000) {
    tCapas = ahora; const r = capasDe(s, ms); fuente = r.fuente;
    capas = r.l.map(L => ({...L, w: modo === 'real' ? CV().vientos?.punto?.(s.lat, s.lon, ms, L.b / FT) || s.w : s.w})); luz = sol(s.lat, s.lon, ms); avisa();
  }
  if (!capas.length) { if (hay) mapa.removeLayer('nubes'); B = []; nB = 0; rotulo(); cielo(); velo.style.opacity = velado = 0; return; }
  if (!hay) mapa.addLayer(CAPA);
  rotulo();
  const k = capas.map(L => [L.t, Math.round(L.b / 50), Math.round(L.h / 50), L.c.toFixed(2), L.w?.dir, L.w?.kt].join()).join('|') + `|${Math.round(x / 1500)}|${Math.round(y / 1500)}|${Math.floor(ms / 60e3)}`;
  if (k !== clave) { clave = k; if (!L0 || Math.hypot(x - L0.x, y - L0.y) > 20000) L0 = {x, y, lat: s.lat, lon: s.lon}; siembra(ms); }
  if (!tOrden || ahora - tOrden > 200) { ordena(); subir = true; tOrden = ahora; }
  cielo();
  const v = dentro(); velado += (v - velado) * 0.12; if (velado < 0.004) velado = 0; velo.style.opacity = velado.toFixed(3);
}
// el rótulo de la vista: que se sepa que lo blanco de abajo son nubes, y de dónde sale
let rot = null, rotK = '';
function rotulo() {
  const L = capas.filter(c => cam && cam.z > c.h && c.c >= 0.6 && c.b < 6000).sort((a, b) => b.h - a.h)[0], t = L ? `Nubes debajo, a ${pies(L.b)} ft` : '';
  if (!rot || rot.parentElement !== caja) { rot?.remove(); rot = Object.assign(document.createElement('button'), {type: 'button', className: 'svmar', hidden: true, title: 'Qué nubes son y de dónde sale el dato'}); rotK = null; /* vacío no se ve (antes quedaba una píldora negra sin texto encima de «VS») */ rot.onclick = e => { e.stopPropagation(); CV().toast?.(`Vuelas por encima de las nubes: ${texto()}. Se pueden quitar en Más → Nubes.`, 7000); }; caja.append(rot); rotK = ''; }
  if (rotK !== t) { rotK = t; rot.textContent = t; rot.hidden = !t; }
}
const pies = m => (Math.round(m / FT / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'});
const texto = () => modo === 'no' ? '' : !capas.length ? (modo === 'real' ? (fuente ? `Sin nubes (${fuente})` : 'Esperando los datos de nubes…') : '') : capas.map(L => `${NOMBRE[L.t]} ${Math.round(L.c * 8) || 1}/8 a ${pies(L.b)} ft`).join(' · ') + ` · ${fuente}`;
const avisa = () => { const e = document.querySelector('.snubt'); if (e) e.textContent = texto(); };
CV().nubes = {OP, cuadro, texto, get modo() { return modo; }, get capas() { return capas; }, get bolas() { return nB; }, get cerca() { return B.map(p => ({x: p[0] - cam.x, y: p[1] - cam.y, z: p[2] - cam.z, r: p[3]})); }, get velo() { return velado; }, get mal() { return mal; }, metarCapas: delMetar, genero,
  pon(v) { if (!OP[v]) return; modo = v; localStorage.setItem(KEY, v); tCapas = 0; sueloEsc = null; clave = ''; avisa(); }};
}
