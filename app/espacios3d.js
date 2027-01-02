{
// Espacios aéreos en la vista 3D: cada uno es un volumen de verdad, con sus muros translúcidos entre el suelo y el techo que tiene
// publicados, y los cantos marcados: igual que en la ventana «La ruta en 3D» (ruta3d.js). Con los colores del mapa. Los que vas a tocar en los próximos 2 minutos, si sigues igual, se ven más fuertes. Una etiqueta dice
// cuál es cada muro y sus límites. Los límites sobre el terreno (AGL) siguen el relieve de la vista.
const CV = () => window.CV;
const KEY = 'pistalibre-vista-esp', OP = {si: 'Los del VFR', filtros: 'Los de Filtros', no: 'No'};
let modo = OP[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'si';
const FT = 0.3048, W = 40075016.686, D2R = Math.PI / 180, ALC = 20;           // alcance, NM
const mX = lon => (lon + 180) / 360, mY = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * D2R / 2)) / Math.PI) / 2;
let PL = null, vaoL = null, bufL = null, lineas = null, mapa = null, gl = null, P = null, vao = null, buf = null, mal = false, O = null, L = [], n = 0, datos = null, subir = false, cv = null, hecho = {t: 0, k: ''}, rev = 0;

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
  O = {lat: c.lat, lon: c.lon}; L = []; const v = [], l = [], terr = (la, lo) => { const h = mapa.queryTerrainElevation?.([lo, la]); return h == null ? 0 : h; };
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
    // los cantos: el de abajo, el de arriba y las esquinas (en un arco, con tantas esquinas seguidas, solo alguna)
    const li = l.length / 6, nq = q.length, raso = it.l[1] === 0 && it.l[0] === 0; let g0 = 1e9; for (let i = 0; i < nq; i++) { const a = q[i], b = q[(i + 1) % nq], z = q[(i + nq - 1) % nq]; if (!raso) l.push(a[0], a[1], a[2], b[0], b[1], b[2]); l.push(a[0], a[1], a[3], b[0], b[1], b[3]);
      const g = Math.abs(((Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.atan2(a[0] - z[0], a[1] - z[1]) + 9.4248) % 6.2832) - 3.1416), d = Math.hypot(b[0] - a[0], b[1] - a[1]); g0 += d; if (g > 0.35 || g0 > 9000 && g > 0.03) { g0 = 0; l.push(a[0], a[1], a[2], a[0], a[1], a[3]); } }
    const mur = v.length / 6 - ini, T = triangula(q), suelo = it.l[1] !== 0;       // (un suelo que sigue el relieve no se tapa: con la malla del borde atravesaría los montes)
    if (suelo) for (const i of T) v.push(q[i][0], q[i][1], q[i][2], q[i][2], q[i][3], -1);
    const pis = suelo ? T.length : 0; for (const i of T) v.push(q[i][0], q[i][1], q[i][3], q[i][2], q[i][3], -1);
    const h = CV().espacios.groups[it.g].color; L.push({it, li, nl: l.length / 6 - li, cx: q.reduce((s, x) => s + x[0], 0) / nq, cy: q.reduce((s, x) => s + x[1], 0) / nq, ini, mur, pis, tec: T.length, q, col: [1, 3, 5].map(i => Math.min(1, parseInt(h.slice(i, i + 2), 16) / 255 * 0.85 + 0.18)), z0: Math.min(...q.map(x => x[2])), z1: Math.max(...q.map(x => x[3])), r: R, ojo: 0});
  }
  datos = new Float32Array(v); lineas = new Float32Array(l); n = v.length / 6; subir = true;
}
const dentro = (x, y, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };

// ---------- el dibujo ----------
const VS = `#version 300 es
precision highp float; layout(location=0) in vec3 p; layout(location=1) in vec3 b; uniform mat4 uM; uniform vec3 uC; out vec3 vB; out float vZ; out vec2 vP; out float vD;
void main(){ vB=b; vZ=p.z; vP=p.xy; vD=distance(p,uC); gl_Position=uM*vec4(p,1.); gl_Position.z=min(gl_Position.z, gl_Position.w*.99999); }`;
// caras de color parejo, como bloques de cristal: se funden a lo lejos y muy cerca de ti, para no tapar la vista al cruzarlas. Lo que sigue más arriba de lo que se
// dibuja se va abriendo hacia el techo
const FS = `#version 300 es
precision highp float; in vec3 vB; in float vZ; in vec2 vP; in float vD; uniform vec3 uK; uniform float uF, uO, uX; out vec4 o;
void main(){ float lej=smoothstep(uX, uX*.6, vD), cer=smoothstep(20., 400., vD), a=uO<.5?.25:.15; a=min(.5,a*uF)*lej*cer; if(a<.004) discard; o=vec4(uK*a,a); }`;
// los cantos: líneas de grosor fijo en la pantalla (un cuadrado por segmento)
const VL = `#version 300 es
precision highp float; layout(location=0) in vec3 a; layout(location=1) in vec3 b; uniform mat4 uM; uniform vec3 uC; uniform vec2 uV; uniform float uW; out float vS, vD;
void main(){ vec4 A=uM*vec4(a,1.), B=uM*vec4(b,1.); float e=1e-3*max(abs(A.w),abs(B.w))+1e-6; if(A.w<e&&B.w<e){ gl_Position=vec4(2.,2.,2.,1.); return; } vec3 P=a, Q=b;
 if(A.w<e){ float f=(e-A.w)/(B.w-A.w); A=mix(A,B,f); P=mix(a,b,f); } if(B.w<e){ float f=(e-B.w)/(A.w-B.w); B=mix(B,A,f); Q=mix(b,a,f); }
 vec2 q=(B.xy/B.w-A.xy/A.w)*uV; float l=length(q); vec2 n=l>1e-4?vec2(-q.y,q.x)/l:vec2(0.,1.); float s=float(gl_VertexID&1)*2.-1., g=uW*.5+1.; bool k=(gl_VertexID>>1)==0; vec4 R=k?A:B; vD=distance(k?P:Q,uC); R.xy+=n*s*g/uV*2.*R.w; R.z=min(R.z-.00001*R.w, R.w*.99999); gl_Position=R; vS=s*g; }`;
const FL = `#version 300 es
precision highp float; in float vS, vD; uniform vec3 uK; uniform float uW, uX, uF; out vec4 o; void main(){ float a=(1.-smoothstep(uW*.5-.5,uW*.5+1.,abs(vS)))*smoothstep(uX,uX*.75,vD)*smoothstep(10.,150.,vD)*uF; if(a<.004) discard; o=vec4(mix(uK,vec3(1.),.38)*a,a); }`;
function programa(vs, fs) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('espacios 3D: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('espacios 3D: ' + gl.getProgramInfoLog(p));
  return {p, u: Object.fromEntries(['uM', 'uC', 'uK', 'uF', 'uO', 'uX', 'uV', 'uW'].map(k => [k, gl.getUniformLocation(p, k)]))};
}
const CAPA = {id: 'esp3d', type: 'custom', renderingMode: '3d',
  onAdd(_, g) {
    gl = g; mal = false;
    try {
      P = programa(VS, FS); PL = programa(VL, FL); buf = gl.createBuffer(); bufL = gl.createBuffer(); vaoL = gl.createVertexArray(); gl.bindVertexArray(vaoL); gl.bindBuffer(gl.ARRAY_BUFFER, bufL); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); gl.bindVertexArray(null); subir = true;
    } catch (e) { mal = true; console.error(e); }
  },
  render(_, args) {
    if (mal || !O || !L.length || !cam) return;
    const M0 = args.defaultProjectionData?.mainMatrix || args.modelViewProjectionMatrix, k = 1 / (W * Math.cos(O.lat * D2R)), mx = mX(O.lon), my = mY(O.lat), M = new Float32Array(16);
    for (let r = 0; r < 4; r++) { M[r] = M0[r] * k; M[4 + r] = -M0[4 + r] * k; M[8 + r] = M0[8 + r] * k; M[12 + r] = M0[r] * mx + M0[4 + r] * my + M0[12 + r]; }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(vao); if (subir) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, bufL); gl.bufferData(gl.ARRAY_BUFFER, lineas, gl.STATIC_DRAW); subir = false; }
    for (const q of [P, PL]) { gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uM, false, M); gl.uniform3f(q.u.uC, cam.x, cam.y, cam.z); gl.uniform1f(q.u.uX, ALC * 1852); }
    const V = gl.getParameter(gl.VIEWPORT), dpr = V[2] / Math.max(1, mapa.getContainer().clientWidth);
    // del más lejano al más cercano, para que las transparencias se sumen bien; primero sus caras y luego sus cantos
    for (const e of [...L].sort((a, b) => Math.hypot(b.cx - cam.x, b.cy - cam.y) - Math.hypot(a.cx - cam.x, a.cy - cam.y))) {
      gl.useProgram(P.p); gl.bindVertexArray(vao); gl.uniform3fv(P.u.uK, e.col); gl.uniform1f(P.u.uF, e.ojo ? 1.9 : 1); gl.uniform1f(P.u.uO, 0); gl.drawArrays(gl.TRIANGLES, e.ini, e.mur);
      gl.uniform1f(P.u.uO, 1); if (e.pis && !e.yo) gl.drawArrays(gl.TRIANGLES, e.ini + e.mur, e.pis); if (e.tec && !e.yo) gl.drawArrays(gl.TRIANGLES, e.ini + e.mur + e.pis, e.tec);
      gl.useProgram(PL.p); gl.bindVertexArray(vaoL); gl.uniform3fv(PL.u.uK, e.col); gl.uniform2f(PL.u.uV, V[2], V[3]); gl.uniform1f(PL.u.uW, (e.ojo ? 4 : 2.6) * dpr); gl.uniform1f(PL.u.uF, e.ojo ? 1 : 0.95);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufL); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, e.li * 24); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, e.li * 24 + 12); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, e.nl);
    }
    gl.bindVertexArray(null); gl.depthMask(true);
  }};
let cam = null;

// ---------- el chispazo al entrar en un espacio aéreo (el mismo que en «La ruta en 3D», ruta3d.js) ----------
// Desde la cabina la pared se cruza justo donde estás, así que el destello salta por delante, hacia donde va el avión. Con dos a la vez, uno detrás de otro y separados.
// Cuenta igual aunque los espacios no se dibujen en la vista. Hay que salirse 20 ft para que cuente como fuera; un salto (otro sitio, otro vuelo) no es una entrada.
const CHT = 1000, quieto = matchMedia('(prefers-reduced-motion: reduce)'); let CH = [], den = null, denP = null, denT = 0, PC = null, vaoC = null, glC = null, camC = null;
const VC = `#version 300 es
uniform vec2 uV, uP; uniform float uR; out vec2 vU; void main(){ vU=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; gl_Position=vec4(uP+vU*uR/uV*2.,0.,1.); }`;
const CHI = {id: 'chispazo', type: 'custom', renderingMode: '2d',
  onAdd(_, g) {
    if (glC === g) return; const antes = gl; gl = g; glC = g;
    try { PC = programa(VC, CV().ruta3d.CHISPA); PC.u = Object.fromEntries(['uV', 'uP', 'uR', 'uT', 'uS', 'uQ', 'uC'].map(k => [k, g.getUniformLocation(PC.p, k)])); vaoC = g.createVertexArray(); } catch (e) { PC = null; CV().log?.('mapa', `chispazo: ${e.message}`, 2); } gl = antes || g;
  },
  render(g) {
    if (!PC || !camC) return; const ya = performance.now(), V = g.getParameter(g.VIEWPORT), M = mapa.getContainer(), w = M.clientWidth, h = M.clientHeight, dpr = V[2] / Math.max(1, w), [px, py] = haciaDonde(w, h), R = Math.min(w, h) * .42;
    g.disable(g.DEPTH_TEST); g.depthMask(false); g.disable(g.CULL_FACE); g.disable(g.STENCIL_TEST); g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(PC.p); g.bindVertexArray(vaoC); g.uniform2f(PC.u.uV, V[2], V[3]); g.uniform1f(PC.u.uQ, quieto.matches ? 1 : 0); g.uniform1f(PC.u.uR, R * dpr);
    for (const c of CH) { const t = (ya - c.t0) / CHT; if (t < 0 || t > 1) continue; g.uniform2f(PC.u.uP, (px + c.dx * R) / w * 2 - 1, 1 - py / h * 2); g.uniform3fv(PC.u.uC, c.c); g.uniform1f(PC.u.uT, t); for (const [q, z] of [[1, 0], [.72, 9], [.45, 21]]) { g.uniform1f(PC.u.uR, R * dpr * q); g.uniform1f(PC.u.uS, c.s + z); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } }      // (tres a la vez: sobre el cielo claro, uno solo se veía poco)
    g.bindVertexArray(null); g.enable(g.DEPTH_TEST); g.depthMask(true); mapa.triggerRepaint();
  }};
// el punto de la pantalla hacia el que se mueve el avión, sin salirse de la parte de arriba (abajo están los instrumentos)
function haciaDonde(w, h) {
  const {c, s} = camC, v = Math.max(20, (s.gs ?? s.tas ?? 0) * .51444), dr = ((s.trk ?? s.hdg ?? c.hdg) - c.hdg) * D2R, U = (s.vs || 0) / 196.85 / v, C = Math.cos, S = Math.sin, p = c.cab * D2R, b = c.bank * D2R, f = h / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * D2R);
  const ad = C(dr), de = S(dr), Z = Math.max(.2, ad * C(p) + U * S(p)), y0 = U * C(p) - ad * S(p), x = w / 2 + f * (de * C(b) - y0 * S(b)) / Z, y = h / 2 - f * (de * S(b) + y0 * C(b)) / Z; return [Math.max(w * .25, Math.min(w * .75, x)), Math.max(h * .25, Math.min(h * .55, y))];
}
const deClave = it => `${it.g}|${it.n}|${it.l}|${it.u}`, deColor = g => { const h = CV().espacios.groups[g].color; return [1, 3, 5].map(i => Math.min(1, parseInt(h.slice(i, i + 2), 16) / 255 * .85 + .18)); };
function cruza(c, s) {
  const t = performance.now(), hay = !!mapa.getLayer('chispazo'); CH = CH.filter(x => t - x.t0 < CHT); camC = {c, s}; if (!CH.length && hay) mapa.removeLayer('chispazo');
  if (t - denT < 200) return; denT = t; const E = CV().espacios, G = modo === 'filtros' ? grupos() : ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], alt = s.alt, la = s.lat ?? c.lat, lo = s.lon ?? c.lon; if (alt == null) return;
  const te = (mapa.queryTerrainElevation?.([lo, la]) || 0) / FT, nu = new Map();
  for (const it of E.hits(la, lo, G, true)) { const k = deClave(it), m = den?.has(k) ? 20 : 0; if ((it.l[1] === 0 && !it.l[0] || alt >= E.ftAt(it.l, te) - m) && alt <= E.ftAt(it.u, te) + m) nu.set(k, it); }
  const salto = !den || !denP || CV().km(denP, {lat: la, lon: lo}) > 3; if (!salto) { let n = 0; for (const [k, it] of nu) if (!den.has(k) && t - (yaT.get(k) ?? -1e9) > 3000) { yaT.set(k, t); CH.push({c: deColor(it.g), t0: t + n * 180, s: Math.random() * 50, dx: n % 2 ? .7 : n ? -.7 : 0}); n++; ultima = it.n; CV().log?.('mapa', `chispazo: entra en ${it.n}`); } }
  den = nu; denP = {lat: la, lon: lo}; if (CH.length && !mapa.getLayer('chispazo')) mapa.addLayer(CHI);
}
const yaT = new Map(); let ultima = '';

// ---------- lo llama la vista en cada fotograma, con la cámara ya puesta ----------
function cuadro(m, c, s) {
  if (mal) return;
  if (m !== mapa) { mapa = m; hecho = {t: 0, k: ''}; cv = null; CH = []; den = null; }
  const hay = !!mapa.getLayer('esp3d'), E = CV().espacios; if (c && E?.cargado && s) cruza(c, s); else if (c && E) E.ensure?.();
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
CV().espacios3d = {OP, cuadro, triangula, get modo() { return modo; }, get lista() { return L; }, get mal() { return mal; }, get tri() { return n / 3; },
  get chispas() { return CH.length; }, get ultima() { return ultima; },
  pon(v) { if (!OP[v]) return; modo = v; localStorage.setItem(KEY, v); hecho = {t: 0, k: ''}; },
  alterna() { this.pon(modo === 'no' ? 'si' : 'no'); return modo !== 'no'; }};
}
