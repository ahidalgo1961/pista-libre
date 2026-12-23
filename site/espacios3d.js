{
// Espacios aéreos en la vista 3D: cada uno es un volumen de verdad, con sus muros translúcidos entre el suelo y el techo que tiene
// publicados, el borde de abajo y el de arriba marcados, y su suelo (o su techo) con una retícula de 1 NM para que se note a qué distancia
// está. Con los colores del mapa. Los que vas a tocar en los próximos 2 minutos, si sigues igual, se ven más fuertes. Una etiqueta dice
// cuál es cada muro y sus límites. Los límites sobre el terreno (AGL) siguen el relieve de la vista.
const CV = () => window.CV;
const KEY = 'pistalibre-vista-esp', OP = {si: 'Los que afectan al VFR', filtros: 'Los activados en Filtros', no: 'No'};
let modo = OP[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'si';
const FT = 0.3048, W = 40075016.686, D2R = Math.PI / 180, ALC = 20;           // alcance, NM
const mX = lon => (lon + 180) / 360, mY = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * D2R / 2)) / Math.PI) / 2;
let mapa = null, gl = null, P = null, vao = null, buf = null, mal = false, O = null, L = [], n = 0, datos = null, subir = false, cv = null, hecho = {t: 0, k: ''}, rev = 0;

// ---------- qué espacios ----------
const grupos = () => { const E = CV().espacios; if (modo === 'filtros') return Object.keys(E.groups).filter(g => E.activo?.(g)); return ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz']; };
function elige(c) {
  const suelo = (mapa.queryTerrainElevation?.([c.lon, c.lat]) || 0) / FT, E = CV().espacios, G = new Set(grupos()), d = ALC / 60, k = Math.cos(c.lat * D2R);
  return (E.items?.() || []).filter(it => G.has(it.g) && it.bb && c.lat > it.bb[0] - d && c.lat < it.bb[2] + d && c.lon > it.bb[1] - d / k && c.lon < it.bb[3] + d / k)
    .filter(it => (it.l[1] === 0 ? 0 : it.l[0]) < c.ft + 2500 && (it.u[1] === 0 ? suelo + it.u[0] : it.u[0]) > c.ft - 2500);   // los que quedan muy por encima o por debajo solo estorban
}
// ---------- triangular el contorno (recortando orejas) ----------
function triangula(p) {
  const N = p.length, idx = []; let A = 0; for (let i = 0, j = N - 1; i < N; j = i++) A += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  const V = [...Array(N).keys()]; if (A < 0) V.reverse();
  const cz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let v = 0, tope = 2 * V.length;
  while (V.length > 2 && tope-- > 0) {
    const m = V.length, a = V[(v + m - 1) % m], b = V[v % m], c = V[(v + 1) % m], pa = p[a], pb = p[b], pc = p[c];
    let oreja = cz(pa, pb, pc) > 0;
    if (oreja) for (const q of V) { if (q === a || q === b || q === c) continue; const x = p[q]; if (cz(pa, pb, x) >= 0 && cz(pb, pc, x) >= 0 && cz(pc, pa, x) >= 0) { oreja = false; break; } }
    if (oreja) { idx.push(a, b, c); V.splice(v % m, 1); tope = 2 * V.length; v = v % V.length; } else v = (v + 1) % m;
  }
  return idx;
}
// ---------- la geometría, en metros alrededor de O ----------
const loc = (lat, lon) => { const e = W * Math.cos(O.lat * D2R); return [(mX(lon) - mX(O.lon)) * e, (mY(O.lat) - mY(lat)) * e]; };
function construye(c) {
  O = {lat: c.lat, lon: c.lon}; L = []; const v = [], terr = (la, lo) => { const h = mapa.queryTerrainElevation?.([lo, la]); return h == null ? 0 : h; };
  for (const it of elige(c)) for (const r of it.p) {
    let R = r.map(q => ({lat: q[0], lon: q[1]})); const f = R[0], u = R.at(-1); if (Math.abs(f.lat - u.lat) + Math.abs(f.lon - u.lon) < 1e-7) R.pop(); if (R.length < 3) continue;
    // con límites sobre el terreno, el contorno se parte cada 1 NM como mucho, para que el borde siga el relieve
    if (it.l[1] === 0 && it.l[0] > 0 || it.u[1] === 0) R = R.flatMap((a, i) => { const b = R[(i + 1) % R.length], m = Math.min(12, Math.ceil(CV().km(a, b) / 1.852)); return Array.from({length: Math.max(1, m)}, (_, j) => ({lat: a.lat + (b.lat - a.lat) * j / m, lon: a.lon + (b.lon - a.lon) * j / m})); });
    const q = R.map(a => { const h = terr(a.lat, a.lon), z = (l, ab) => l[1] === 0 ? (l[0] === 0 ? (ab ? -300 : h) : h + l[0] * FT) : Math.min(l[0], 45000) * FT; return [...loc(a.lat, a.lon), z(it.l, true), z(it.u, false)]; });
    const ini = v.length / 6; let s = 0;
    // vértice: x, y, z, piso, techo, lo recorrido por el borde
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], s1 = s + Math.hypot(b[0] - a[0], b[1] - a[1]), V = (o, z, d) => v.push(o[0], o[1], o[z], o[2], o[3], d);
      V(a, 2, s); V(b, 2, s1); V(a, 3, s); V(a, 3, s); V(b, 2, s1); V(b, 3, s1); s = s1;
    }
    const mur = v.length / 6 - ini, T = triangula(q), suelo = !(it.l[1] === 0 && it.l[0] === 0);
    if (suelo) for (const i of T) v.push(q[i][0], q[i][1], q[i][2], q[i][2], q[i][3], -1);
    const pis = suelo ? T.length : 0; for (const i of T) v.push(q[i][0], q[i][1], q[i][3], q[i][2], q[i][3], -1);
    const h = CV().espacios.groups[it.g].color; L.push({it, ini, mur, pis, tec: T.length, q, col: [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), z0: Math.min(...q.map(x => x[2])), z1: Math.max(...q.map(x => x[3])), r: R, ojo: 0});
  }
  datos = new Float32Array(v); n = v.length / 6; subir = true;
}
const dentro = (x, y, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };

// ---------- el dibujo ----------
const VS = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in vec3 b; uniform mat4 uM; uniform vec3 uC; out vec3 vB; out float vZ; out vec2 vP; out float vD;
void main(){ vB=b; vZ=p.z; vP=p.xy; vD=distance(p,uC); gl_Position=uM*vec4(p,1.); gl_Position.z=min(gl_Position.z, gl_Position.w*.99999); }`;
const FS = `#version 300 es
precision highp float; in vec3 vB; in float vZ; in vec2 vP; in float vD; uniform vec3 uK; uniform float uF, uO, uX; out vec4 o;
float raya(float x, float g){ float w=max(fwidth(x),1e-5); return 1.-smoothstep(g*.5, g*.5+1., abs(x)/w); }
void main(){ float a, l; float lej=smoothstep(uX, uX*.55, vD), cer=smoothstep(15., 120., vD);
 if(uO<.5){ float ab=max(0.,vZ-vB.x), ar=max(0.,vB.y-vZ); a=.035+.17*exp(-ab/220.)+.10*exp(-ar/160.); l=max(raya(vZ-vB.x,2.4), raya(vZ-vB.y,2.)); float s=vB.z/1852.; float fw=fwidth(s); l=max(l, raya(fract(s+.5)-.5,1.)*.3*(1.-smoothstep(.02,.09,fw))); }
 else { vec2 g=vP/1852., w=fwidth(g); vec2 r=abs(fract(g+.5)-.5)/max(w,vec2(1e-5)); float f=1.-smoothstep(.06,.3,max(w.x,w.y)); l=(1.-smoothstep(.5,1.5,min(r.x,r.y)))*.38*f; a=.07; }
 a=clamp(max(a*uF, l*min(1.,.62+.3*uF)),0.,.9)*lej*cer; if(a<.004) discard; vec3 c=mix(uK, vec3(1.), l*.28+.06); o=vec4(c*a,a); }`;
function programa() {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('espacios 3D: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('espacios 3D: ' + gl.getProgramInfoLog(p));
  return {p, u: Object.fromEntries(['uM', 'uC', 'uK', 'uF', 'uO', 'uX'].map(k => [k, gl.getUniformLocation(p, k)]))};
}
const CAPA = {id: 'esp3d', type: 'custom', renderingMode: '3d',
  onAdd(_, g) {
    gl = g; mal = false;
    try {
      P = programa(); buf = gl.createBuffer(); vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); gl.bindVertexArray(null); subir = true;
    } catch (e) { mal = true; console.error(e); }
  },
  render(_, args) {
    if (mal || !O || !L.length || !cam) return;
    const M0 = args.defaultProjectionData?.mainMatrix || args.modelViewProjectionMatrix, k = 1 / (W * Math.cos(O.lat * D2R)), mx = mX(O.lon), my = mY(O.lat), M = new Float32Array(16);
    for (let r = 0; r < 4; r++) { M[r] = M0[r] * k; M[4 + r] = -M0[4 + r] * k; M[8 + r] = M0[8 + r] * k; M[12 + r] = M0[r] * mx + M0[4 + r] * my + M0[12 + r]; }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(vao); if (subir) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW); subir = false; }
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uM, false, M); gl.uniform3f(P.u.uC, cam.x, cam.y, cam.z); gl.uniform1f(P.u.uX, ALC * 1852);
    for (const e of L) {
      gl.uniform3fv(P.u.uK, e.col); gl.uniform1f(P.u.uF, e.ojo ? 2 : 1); gl.uniform1f(P.u.uO, 0); gl.drawArrays(gl.TRIANGLES, e.ini, e.mur);
      gl.uniform1f(P.u.uO, 1); if (e.pis && cam.z < e.z0 + 300) gl.drawArrays(gl.TRIANGLES, e.ini + e.mur, e.pis); if (e.tec && cam.z > e.z1 - 300) gl.drawArrays(gl.TRIANGLES, e.ini + e.mur + e.pis, e.tec);
    }
    gl.bindVertexArray(null); gl.depthMask(true);
  }};
let cam = null;

// ---------- lo llama la vista en cada fotograma, con la cámara ya puesta ----------
function cuadro(m, c, s) {
  if (mal) return;
  if (m !== mapa) { mapa = m; hecho = {t: 0, k: ''}; cv = null; }
  const hay = !!mapa.getLayer('esp3d'), E = CV().espacios;
  if (modo === 'no' || CV().grafica?.n.espacios === false || !c || !E) { if (hay) mapa.removeLayer('esp3d'); L = []; O = null; if (cv) cv.hidden = true; return; }
  if (!E.cargado) { E.ensure?.(); return; }
  // se rehace al moverse 4 NM, al cambiar bastante de altitud o de filtros, y al principio unas veces más, mientras se carga el relieve
  const t = performance.now(), k = `${modo}|${grupos().join()}|${Math.round(c.ft / 1000)}|${E.n?.()}`;
  if (!O || k !== hecho.k || CV().km(O, c) > 7.4 || (rev < 4 && t - hecho.t > 4000)) { if (k !== hecho.k || !O || CV().km(O, c) > 7.4) rev = 0; else rev++; hecho = {t, k}; construye(c); }
  const [x, y] = loc(c.lat, c.lon); cam = {x, y, z: c.alt};
  if (!L.length) { if (hay) mapa.removeLayer('esp3d'); if (cv) cv.hidden = true; return; }
  if (!hay) mapa.addLayer(CAPA, mapa.getLayer('nubes') ? 'nubes' : undefined);
  if (t - (cuadro.t || 0) > 500) { cuadro.t = t; mira(c, s); }
  enFinal = !!s.suelo || s.fase === 'final'; rotula(c);
}
let enFinal = false;
// los que tocarías en 2 minutos siguiendo igual; y dónde va la etiqueta de cada uno
function mira(c, s) {
  const v = (s.gs ?? s.tas ?? 0) * 0.51444, a = (s.trk ?? s.hdg) * D2R, vz = (s.vs || 0) / 196.85, z = s.alt * FT;
  for (const e of L) {
    e.yo = z > e.z0 && z < e.z1 && dentro(cam.x, cam.y, e.q); e.sobre = !e.yo && dentro(cam.x, cam.y, e.q); e.ojo = 0;
    if (!e.yo && !s.suelo && v > 12) for (let t = 10; t <= 120; t += 10) { const h = z + vz * Math.min(t, 60); if (h > e.z0 && h < e.z1 && dentro(cam.x + Math.sin(a) * v * t, cam.y + Math.cos(a) * v * t, e.q)) { e.ojo = t; break; } }
    // el punto del borde más cercano de los que caen delante
    let b = null, bd = Infinity; const H = c.hdg * D2R;
    for (let i = 0; i < e.q.length; i++) { const p = e.q[i], r = e.q[(i + 1) % e.q.length], m = Math.max(1, Math.min(10, Math.round(Math.hypot(r[0] - p[0], r[1] - p[1]) / 1500)));
      for (let j = 0; j < m; j++) { const f = j / m, X = p[0] + (r[0] - p[0]) * f - cam.x, Y = p[1] + (r[1] - p[1]) * f - cam.y, d = Math.hypot(X, Y), g = Math.atan2(X, Y) - H, G = Math.abs(Math.atan2(Math.sin(g), Math.cos(g))); if (G < 0.42 && d > 400 && d * (1 + G) < bd) { bd = d * (1 + G); b = {x: X + cam.x, y: Y + cam.y, lo: p[2] + (r[2] - p[2]) * f, hi: p[3] + (r[3] - p[3]) * f, d}; } } }
    e.et = b;
  }
}
const lim = t => t.replace(' AMSL', '').replace(' ft', '').replace(' AGL', ' AGL');
function rotula(c) {
  const M = mapa.getContainer(), w = M.clientWidth, h = M.clientHeight; if (!w || !h) return;
  if (!cv || !M.contains(cv)) { cv?.remove(); cv = Object.assign(document.createElement('canvas'), {className: 'svtraf'}); M.append(cv); }
  cv.hidden = false; const dpr = (CV().grafica?.dpr ?? 1); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const agl = (c.alt - (mapa.queryTerrainElevation?.([c.lon, c.lat]) ?? 0)) / FT, bajo = agl < 300 || enFinal;   // en la final y rodando, sin etiquetas
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (bajo) return; g.font = '600 11px system-ui'; g.textBaseline = 'middle';
  const f = h / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * D2R), S = Math.sin, C = Math.cos, a = c.hdg * D2R, p = c.cab * D2R, b = c.bank * D2R, puestas = [];
  const orden = L.filter(e => e.et && e.et.d < 14 * 1852).sort((x, y) => (y.ojo > 0) - (x.ojo > 0) || x.et.d - y.et.d);
  for (const e of orden) {
    if (puestas.length >= (w < 500 ? 3 : 5)) break;
    // a la altura del borde que tienes más a mano: el de abajo si el espacio está por encima, el de arriba si está por debajo
    const z = cam.z < e.et.lo ? e.et.lo : cam.z > e.et.hi ? e.et.hi : cam.z + e.et.d * 0.035, E = e.et.x - cam.x, N = e.et.y - cam.y, U = z - cam.z, ad = E * S(a) + N * C(a), de = E * C(a) - N * S(a), Z = ad * C(p) + U * S(p), y0 = U * C(p) - ad * S(p); if (Z < 50) continue;
    const X = w / 2 + f * (de * C(b) - y0 * S(b)) / Z, Y0 = h / 2 - f * (de * S(b) + y0 * C(b)) / Z; if (X < 60 || X > w - 60 || Y0 < 30 || Y0 > h * 0.8) continue;
    const n1 = e.it.n.length > 24 ? e.it.n.slice(0, 23) + '…' : e.it.n, t = `${n1}${e.it.c ? ' ' + e.it.c : ''}  ${lim(e.it.lo)}–${lim(e.it.hi)}${e.ojo ? `  ⚠ ${e.ojo < 60 ? `${e.ojo} s` : `${Math.round(e.ojo / 60)} min`}` : ''}`, an = g.measureText(t).width + 12;
    let Y = Y0, ok = false; for (let i = 0; i < 4 && !ok; i++) { ok = !puestas.some(q => Math.abs(q[0] - X) < (q[2] + an) / 2 + 4 && Math.abs(q[1] - Y) < 17); if (!ok) Y -= 18; } if (!ok || Y < 14) continue;
    puestas.push([X, Y, an]); const col = CV().espacios.groups[e.it.g].color;
    g.globalAlpha = e.ojo ? 1 : 0.88; g.fillStyle = col; g.beginPath(); g.roundRect(X - an / 2, Y - 8, an, 16, 4); g.fill(); if (e.ojo) { g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); } g.fillStyle = '#fff'; g.fillText(t, X - an / 2 + 6, Y + 0.5);
  }
  g.globalAlpha = 1;
}
CV().espacios3d = {OP, cuadro, get modo() { return modo; }, get lista() { return L; }, get mal() { return mal; }, get tri() { return n / 3; },
  pon(v) { if (!OP[v]) return; modo = v; localStorage.setItem(KEY, v); hecho = {t: 0, k: ''}; },
  alterna() { this.pon(modo === 'no' ? 'si' : 'no'); return modo !== 'no'; }};
}
