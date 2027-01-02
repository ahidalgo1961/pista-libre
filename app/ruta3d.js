{
// La ruta entera en 3D: una maqueta del terreno con la ruta a su altitud y los espacios aéreos en bloques translúcidos, que se gira en cualquier dirección.
// Visor propio en WebGL2 (sin librerías). El relieve es el de los mapas de altura de AWS (los de la vista 3D y el perfil), leído a la escala de la ruta; el
// color se calcula aquí, así que funciona igual en cualquier sitio. La altitud de la ruta es la del perfil vertical (perfil.js), con su subida y su bajada.
// Se dibuja solo cuando algo cambia
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), D2R = Math.PI / 180, FT = 0.3048, NM = 1852, KEY = 'pistalibre-ruta3d';
const mX = lon => (lon + 180) / 360, mY = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * D2R / 2)) / Math.PI) / 2, laY = y => (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - Math.PI / 2) / D2R;
const st = Object.assign({ex: 0, piel: 'altura', zonas: 'cruza', g: ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], cortina: true, revi: true, met: ['nubes', 'lluvia', 'viento'], sigue: false, mandos: true, raya: true, obj: ['aero', 'ulm', 'vor']}, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })());
// un campo suelto (abreCampo) se mira con el mismo visor: campo es null en una ruta. El suelo tiene su propio gusto en cada caso
let campo = null, trasCampo = null; const pl = () => campo ? st.pielC ?? 'foto' : st.piel, ponPl = v => { if (campo) st.pielC = v; else st.piel = v; };
// (de cerca el relieve se ve sin exagerarlo, y las rayas de un TMA que cubre todo el cuadro taparían el campo: de entrada, ×1 y sin rayas)
const exP = () => campo?.zona ? st.exZ ?? 3 : campo ? st.exC ?? 1 : st.ex, rayas = () => campo ? !!st.rayaC : st.raya;
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st));
const ft = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), n1 = v => v.toFixed(1).replace('.', ','), ft10 = v => ft(Math.round(v / 10) * 10);
const GR = {ctr: 'CTR y ATZ', tma: 'TMA y CTA', p: 'Prohibidas', r: 'Restringidas', d: 'Peligrosas', tsa: 'Militares', rmz: 'RMZ / TMZ', fauna: 'Fauna', vfr: 'Pasillos VFR'};
let ex = 3, dlg = null, cv = null, gl = null, G = null, M = null, Z = [], P = null, cam = null, pide = 0, vez = 0, sel = 0, play = null, texF = null, toca = null, yo = null;

// ---------- matrices (por columnas) ----------
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const res = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], esca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uni = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
// la cámara: gira alrededor de un punto. az: desde dónde mira (rumbo hacia el que se mira); el: sobre el horizonte (90, desde arriba; negativo, desde debajo)
function vista() {
  const a = cam.az * D2R, e = cam.el * D2R, W = cv.width, H = cv.height, f = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)], ojo = [0, 1, 2].map(i => cam.t[i] - f[i] * cam.d);
  const der = [Math.cos(a), -Math.sin(a), 0], arr = cruz(der, f), n = cam.d * 0.02, l = cam.d * 3 + (campo?.zona && FON ? FON.lado * 2 : M.lado * 4), k = 1 / Math.tan(FOV / 2 * (W < H ? 1 : 0.85)), as = W / H;
  const V = new Float32Array([der[0], arr[0], -f[0], 0, der[1], arr[1], -f[1], 0, der[2], arr[2], -f[2], 0, -esca(der, ojo), -esca(arr, ojo), esca(f, ojo), 1]);
  const Q = new Float32Array([k / Math.max(as, 0.0001) * Math.min(1, as) * (as < 1 ? 1 : 1), 0, 0, 0, 0, k * Math.min(1, as), 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]);
  // en el mapa en 3D, un grado de longitud mide lo que toca en la latitud que se mira (no en la del centro del cuadro): así, al cambiar de cuadro, la imagen no da un salto
  if (campo?.zona && M.fon) { const e = estira(), t = cam.t[0], S = new Float32Array([e, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t * (1 - e), 0, 0, 1]); ojo[0] = t + (ojo[0] - t) / e; return {VP: mul(Q, mul(V, S)), ojo, f, der, arr, kx: Q[0], ky: Q[5]}; }
  return {VP: mul(Q, V), ojo, f, der, arr, kx: Q[0], ky: Q[5]};
}
const FOV = 42 * D2R;

// ---------- los programas ----------
const PRG = {
  suelo: [`#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 t; uniform mat4 uM; uniform float uZ; out vec3 vT; void main(){ vT=t; gl_Position=uM*vec4(p.xy,p.z*uZ,1.); }`,
  // uF: dónde cae el cuadro en la foto del fondo (x, y, ancho, alto). uK: 0, una maqueta suelta; 1, el cuadro, que por los bordes se funde con el fondo; 2, el fondo, con el hueco del cuadro
  `#version 300 es
precision highp float; in vec3 vT; uniform sampler2D uS, uS2; uniform vec4 uF; uniform float uK; out vec4 o; void main(){ vec3 c=texture(uS,vT.xy).rgb;
 if(uK>1.5&&vT.z<.5){ vec2 q=(vT.xy-uF.xy)/uF.zw; if(q.x>.02&&q.y>.02&&q.x<.98&&q.y<.98) discard; } else if(uK>.5){ vec2 q=min(vT.xy,1.-vT.xy); c=mix(texture(uS2,uF.xy+vT.xy*uF.zw).rgb,c,smoothstep(0.,.14,min(q.x,q.y))); } if(vT.z>.5) c=mix(vec3(.16,.13,.11),vec3(.36,.29,.23),clamp(vT.z-1.,0.,1.)); if(!gl_FrontFacing&&vT.z<.5) c*=.45; o=vec4(c,1.); }`],
  cara: [`#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 c; uniform mat4 uM; uniform float uZ; out vec4 vC; void main(){ vC=c; gl_Position=uM*vec4(p.xy,p.z*uZ,1.); }`,
  `#version 300 es
precision highp float; in vec4 vC; uniform float uA; out vec4 o; void main(){ float a=vC.a*uA; o=vec4(vC.rgb*a,a); }`],
  // el rayado de un techo o un suelo: rayas a 45° pegadas al plano (el suelo, al revés que el techo), siempre finas. La separación se dobla con la distancia, para que ni se
  // empasten de lejos ni se pierdan de cerca, y de canto se desvanecen
  raya: [`#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 c; uniform mat4 uM; uniform float uZ; out vec4 vC; out vec2 vP; void main(){ vC=c; vP=p.xy; gl_Position=uM*vec4(p.xy,p.z*uZ,1.); }`,
  `#version 300 es
precision highp float; in vec4 vC; in vec2 vP; uniform float uA, uD; out vec4 o;
float r(float x,float P,float f){ float d=abs(fract(x/P+.5)-.5)*P/f; return 1.-smoothstep(.35*uD,.35*uD+1.,d); }
// una superficie «sobre el terreno» (alfa + 10): malla de 1 NM, de norte a sur y de oeste a este; de lejos, 2, 4, 8…
void malla(){ vec2 f=vec2(length(vec2(dFdx(vP.x),dFdy(vP.x))),length(vec2(dFdx(vP.y),dFdy(vP.y))))+1e-6; float n=log2(min(f.x,f.y)*13.*uD/1852.), e=max(0.,ceil(n)), P=1852.*exp2(e), k=n>0.?e-n:0.;
 vec2 g=smoothstep(vec2(2.5),vec2(7.),P/f/uD), h=smoothstep(vec2(2.5),vec2(7.),P*.5/f/uD)*k; float a=max(max(r(vP.x,P,f.x)*g.x,r(vP.y,P,f.y)*g.y),max(r(vP.x,P*.5,f.x)*h.x,r(vP.y,P*.5,f.y)*h.y))*(vC.a-10.)*uA; if(a<.004) discard; o=vec4(vC.rgb*a,a); }
void main(){ if(vC.a>5.){ malla(); return; } float s=sign(vC.a), x=(vP.x+vP.y*s)*.7071, f=length(vec2(dFdx(x),dFdy(x)))+1e-6, n=log2(f*6.*uD/100.), e=floor(n), k=n-e, P=100.*exp2(e+1.);
 float a=max(r(x,P*2.,f),r(x,P,f)*(1.-k)), g=length(vec2(length(dFdx(vP)),length(dFdy(vP))))/f; a*=abs(vC.a)*uA*(1.-smoothstep(6.,16.,g)); if(a<.004) discard; o=vec4(vC.rgb*a,a); }`],
  // el chispazo: un destello con rayos quebrados que crecen y se apagan. Va por delante de todo, para que se vea aunque el cruce quede detrás de un monte
  chispa: [`#version 300 es
uniform mat4 uM; uniform float uZ, uR; uniform vec3 uO; uniform vec2 uV; out vec2 vU; void main(){ vU=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec4 p=uM*vec4(uO.xy,uO.z*uZ,1.); p.xy+=vU*uR/uV*2.*p.w; gl_Position=p; }`,
  `#version 300 es
precision highp float; in vec2 vU; uniform float uT, uS, uQ; uniform vec3 uC; out vec4 o; float h(float n){ return fract(sin(n*127.1+uS*311.7)*43758.5453); }
void main(){ float r=length(vU), t=uT, v=1.-t, F=1.-v*v*v, b=0.; if(r>1.) discard;
 if(uQ<.5) for(int i=0;i<8;i++){ float n=float(i), an=6.2832*(n+h(n)*.9)/8., L=(.45+.5*h(n+20.))*F, q=r*9., j=floor(q), z=mix(h(n*31.+j+floor(t*9.)*7.),h(n*31.+j+1.+floor(t*9.)*7.),fract(q))-.5; vec2 d=vec2(cos(an),sin(an)), e=vec2(-d.y,d.x); float l=dot(vU,d), s=abs(dot(vU,e)-z*.13*min(1.,l*3.)); if(l>0.) b+=smoothstep(.024,.0,s)*(1.-smoothstep(L*.75,L,l))*smoothstep(L*t*.9-.12,L*t*.9,l)*v*.85; }
 float g=exp(-r*r*45.)*v*v*.8+exp(-r*r*8.)*v*v*.16; vec3 k=mix(uC,vec3(1.),clamp(b*.55+exp(-r*r*60.)*v*.6,0.,1.)); o=vec4(k*min(1.,b+g),min(1.,(b+g)*.55)); }`],
  linea: [`#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec4 c; layout(location=3) in float w; uniform mat4 uM; uniform float uZ, uD, uB; uniform vec2 uV; out vec4 vC; out float vS; out float vW;
void main(){ vec4 A=uM*vec4(a.xy,a.z*uZ,1.), B=uM*vec4(b.xy,b.z*uZ,1.); float e=1e-3*max(abs(A.w),abs(B.w))+1e-6; if(A.w<e&&B.w<e){ gl_Position=vec4(2.,2.,2.,1.); return; }
 if(A.w<e) A=mix(A,B,(e-A.w)/(B.w-A.w)); if(B.w<e) B=mix(B,A,(e-B.w)/(A.w-B.w)); vec2 q=(B.xy/B.w-A.xy/A.w)*uV; float l=length(q); vec2 n=l>1e-4?vec2(-q.y,q.x)/l:vec2(0.,1.), u=l>1e-4?q/l:vec2(1.,0.);
 float s=float(gl_VertexID&1)*2.-1., f=float(gl_VertexID>>1), g=(w*.5+1.)*uD; vec4 R=f<.5?A:B; R.xy+=(n*s*g+u*(f*2.-1.)*g*.35)/uV*2.*R.w; R.z-=uB*R.w; gl_Position=R; vC=c; vS=s*g; vW=w*.5*uD; }`,
  `#version 300 es
precision highp float; in vec4 vC; in float vS, vW; uniform float uA; out vec4 o; void main(){ float a=vC.a*uA*(1.-smoothstep(vW-.5,vW+1.,abs(vS))); if(a<.004) discard; o=vec4(vC.rgb*a,a); }`],
  // una borla de nube: un disco mirando a la cámara, con el borde roto y la base más gris
  nube: [`#version 300 es
layout(location=0) in vec4 p; layout(location=1) in vec3 q; uniform mat4 uM; uniform float uZ; uniform vec3 uDer, uArr; out vec2 vU; out vec2 vS;
void main(){ vec2 u=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; float s=abs(uArr.z), h=mix(p.w,min(q.x*uZ,p.w*1.3),s); vU=u; vS=vec2(q.y,q.z); gl_Position=uM*vec4(vec3(p.xy,p.z*uZ)+uDer*u.x*p.w+uArr*u.y*h,1.); }`,
  `#version 300 es
precision highp float; in vec2 vU, vS; uniform float uA; out vec4 o; float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(r(i),r(i+vec2(1,0)),f.x),mix(r(i+vec2(0,1)),r(i+vec2(1,1)),f.x),f.y); }
void main(){ vec2 s=vU*2.3+vS.y*90.; float k=n(s)*.62+n(s*2.3+7.)*.38, d=length(vU)+(k-.5)*.62, a=(1.-smoothstep(.35,.95,d))*vS.x*uA*(1.-smoothstep(.85,1.,length(vU))); if(a<.004) discard; vec3 c=mix(vec3(.56,.62,.71),vec3(1.),smoothstep(-.75,.45,vU.y+(k-.5)*.5)); o=vec4(c*a,a); }`],
  // el avión: gira con su matriz y no se deforma con la altura exagerada
  avion: [`#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; uniform mat4 uM; uniform mat3 uR; uniform vec3 uO; uniform float uE; out vec3 vN, vC, vP; void main(){ vN=uR*n; vC=c; vP=uO+uR*p*uE; gl_Position=uM*vec4(vP,1.); }`,
  `#version 300 es
precision highp float; in vec3 vN, vC, vP; uniform vec3 uOjo, uT; out vec4 o; void main(){ vec3 v=normalize(uOjo-vP), n=normalize(vN); if(dot(n,v)<0.) n=-n; vec3 l=normalize(vec3(-.45,.35,.82)); float d=max(dot(n,l),0.), b=pow(max(dot(n,normalize(l+v)),0.),40.); o=vec4(vC*uT*(.62+.5*d)+b*.35,1.); }`]
};
function programa(k) {
  const p = gl.createProgram(); [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((t, i) => { const h = gl.createShader(t); gl.shaderSource(h, PRG[k][i]); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`3D (${k}): ${gl.getShaderInfoLog(h)}`); gl.attachShader(p, h); });
  gl.linkProgram(p); const u = {}; for (const n of ['uM', 'uZ', 'uS', 'uA', 'uD', 'uB', 'uV', 'uDer', 'uArr', 'uR', 'uO', 'uE', 'uOjo', 'uT', 'uQ', 'uC', 'uS2', 'uF', 'uK']) u[n] = gl.getUniformLocation(p, n); return {p, u};
}
// un montón de vértices: at = [tamaño de cada atributo]; inst: por segmento, no por vértice
function monton(at, inst) { const vao = gl.createVertexArray(), b = gl.createBuffer(), tot = at.reduce((s, x) => s + x, 0); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); let o = 0; at.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, tot * 4, o * 4); if (inst) gl.vertexAttribDivisor(i, 1); o += n; }); gl.bindVertexArray(null); return {vao, b, tot, n: 0, sube(v) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v instanceof Float32Array ? v : new Float32Array(v), gl.STATIC_DRAW); this.n = v.length / tot; }}; }

// ---------- el relieve ----------
const TE = new Map();
function altura(z, x, y) {
  const k = `${z}/${x}/${y}`; if (TE.has(k)) return TE.get(k); if (TE.size > 90) TE.delete(TE.keys().next().value);
  const p = new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = Math.max(0, d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768); ok(h); } catch { ok(null); } }; im.onerror = () => { TE.delete(k); ok(null); }; im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`; });
  TE.set(k, p); return p;
}
const respira = () => new Promise(r => setTimeout(r, 0));
async function maqueta(s, mia, di, lado, caja) {      // lado: cuánto mide (NM); si no, lo que ocupe la ruta. caja: {s, n, o, e}, el fondo del mapa en 3D
  let a = 90, b = 180, c = -90, e = -180; for (const p of s) { a = Math.min(a, p.lat); c = Math.max(c, p.lat); b = Math.min(b, p.lon); e = Math.max(e, p.lon); }
  const la = caja ? (caja.s + caja.n) / 2 : (a + c) / 2, lo = caja ? (caja.o + caja.e) / 2 : (b + e) / 2, k = Math.cos(la * D2R); let H = (c - a) * 60, W = (e - b) * 60 * k; const m = Math.max(7, Math.max(H, W) * 0.1); H += 2 * m; W += 2 * m; const L = lado || Math.max(H, W, 24); H = lado || Math.max(H, L * 0.5); W = lado || Math.max(W, L * 0.5); if (caja) { H = (caja.n - caja.s) * 60; W = (caja.e - caja.o) * 60 * k; }
  const B = {s: la - H / 120, n: la + H / 120, o: lo - W / 120 / k, e: lo + W / 120 / k}, x0 = mX(B.o), x1 = mX(B.e), y0 = mY(B.n), y1 = mY(B.s);
  let z = lado ? 13 : 11; while (z > 5 && ((x1 - x0) * 2 ** z + 1) * ((y1 - y0) * 2 ** z + 1) > (caja ? 32 : campo?.zona ? innerWidth < 700 ? 24 : 34 : lado ? 40 : innerWidth < 700 ? 22 : 34)) z--;
  // un solo dibujo de alturas, en Mercator, con las teselas pegadas
  const n = 2 ** z, X0 = Math.floor(x0 * n), X1 = Math.floor(x1 * n), Y0 = Math.floor(y0 * n), Y1 = Math.floor(y1 * n), px0 = Math.round((x0 * n - X0) * 256), py0 = Math.round((y0 * n - Y0) * 256), RW = Math.max(2, Math.round((x1 - x0) * n * 256)), RH = Math.max(2, Math.round((y1 - y0) * n * 256)), R = new Float32Array(RW * RH); let mal = 0, tot = 0, van = 0;
  await Promise.all(Array.from({length: (X1 - X0 + 1) * (Y1 - Y0 + 1)}, async (_, i) => { const tx = X0 + i % (X1 - X0 + 1), ty = Y0 + Math.floor(i / (X1 - X0 + 1)); tot++; const h = await altura(z, tx, ty); van++; if (mia === vez) di(`Cargando el relieve… ${van} de ${tot}`); if (!h) { mal++; return; }
    const ox = (tx - X0) * 256 - px0, oy = (ty - Y0) * 256 - py0; for (let y = Math.max(0, -oy); y < 256 && y + oy < RH; y++) for (let x = Math.max(0, -ox); x < 256 && x + ox < RW; x++) R[(y + oy) * RW + x + ox] = h[y * 256 + x]; }));
  if (mia !== vez) return null; await respira();
  const ex = NM * 60 * k, loc = (lat, lon) => [(lon - lo) * ex, (lat - la) * NM * 60];
  // la malla: en cada nudo, la altura mayor de su alrededor, para que las cumbres no se pierdan
  const T = caja ? innerWidth < 700 ? 360 : 480 : innerWidth < 700 ? 260 : 380, q = Math.max(RW, RH) / T, NX = Math.max(8, Math.min(RW, Math.round(RW / q))), NY = Math.max(8, Math.min(RH, Math.round(RH / q))), hz = new Float32Array(NX * NY), xs = [], ys = []; let z0 = 1e9, z1 = -1e9; const r = Math.max(0, Math.floor(q / 2));
  for (let i = 0; i < NX; i++) xs.push((x0 + (x1 - x0) * i / (NX - 1)) * 360 - 180); for (let j = 0; j < NY; j++) ys.push(laY(y0 + (y1 - y0) * j / (NY - 1)));
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const u = Math.min(RW - 1, Math.round(i / (NX - 1) * (RW - 1))), v = Math.min(RH - 1, Math.round(j / (NY - 1) * (RH - 1))); let h = 0; for (let y = Math.max(0, v - r); y <= Math.min(RH - 1, v + r); y++) for (let x = Math.max(0, u - r); x <= Math.min(RW - 1, u + r); x++) h = Math.max(h, R[y * RW + x]); hz[j * NX + i] = h; z0 = Math.min(z0, h); z1 = Math.max(z1, h); }
  const alt = (lat, lon) => { const u = (mX(lon) - x0) / (x1 - x0) * (NX - 1), v = (mY(lat) - y0) / (y1 - y0) * (NY - 1), i = Math.max(0, Math.min(NX - 2, Math.floor(u))), j = Math.max(0, Math.min(NY - 2, Math.floor(v))), f = Math.max(0, Math.min(1, u - i)), g = Math.max(0, Math.min(1, v - j)), o = j * NX + i; return (hz[o] * (1 - f) + hz[o + 1] * f) * (1 - g) + (hz[o + NX] * (1 - f) + hz[o + NX + 1] * f) * g; };
  return {B, la, lo, loc, alt, R, RW, RH, hz, NX, NY, xs, ys, z0, z1, base: z0 - Math.max(120, (z1 - z0) * 0.12), W: W * NM, H: H * NM, lado: Math.max(W, H) * NM, x0, x1, y0, y1, mal, tot, mpx: (x1 - x0) * 40075016 * k / RW};
}
const RAMPA = [[0, 46, 92, 60], [250, 70, 120, 66], [600, 116, 146, 80], [1000, 166, 158, 98], [1500, 160, 122, 84], [2000, 134, 104, 88], [2500, 148, 140, 136], [3000, 228, 230, 234], [9000, 250, 250, 252]];
const tinte = h => { let i = 1; while (i < RAMPA.length - 1 && h > RAMPA[i][0]) i++; const a = RAMPA[i - 1], b = RAMPA[i], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; };
// el color del suelo: por alturas o por el margen que deja la ruta; con la sombra de la luz del noroeste
async function piel(mia) { const p = await pinta2(M, mia); if (p) sube(...p); }
async function pinta2(M, mia, sombra) {      // sombra: solo la luz, en gris
  const {R, RW, RH, mpx} = M, zf = campo?.zona ? 2.2 * Math.max(1, Math.sqrt(mpx / 60)) : 2.2, k = Math.max(1, Math.max(RW, RH) / 1400), w = Math.round(RW / k), h = Math.round(RH / k), d = new Uint8Array(w * h * 4), mar = !campo && pl() === 'margen'; let ref = null; const rw = 72, rh = 72;
  if (mar) { ref = new Float32Array(rw * rh); const S = P.s.map(p => [mX(p.lon), mY(p.lat), p.alt * FT]), fx = M.x1 - M.x0, fy = M.y1 - M.y0; for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) { const x = M.x0 + fx * i / (rw - 1), y = M.y0 + fy * j / (rh - 1); let b = 9e9, v = 0; for (const s of S) { const q = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (q < b) { b = q; v = s[2]; } } ref[j * rw + i] = v; } }
  for (let y = 0; y < h; y++) { const v = Math.min(RH - 1, Math.floor(y * k)), va = Math.max(0, v - 1) * RW, vb = Math.min(RH - 1, v + 1) * RW;
    for (let x = 0; x < w; x++) { const u = Math.min(RW - 1, Math.floor(x * k)), a = R[v * RW + u], dx = (R[v * RW + Math.min(RW - 1, u + 1)] - R[v * RW + Math.max(0, u - 1)]) / (2 * mpx), dy = (R[vb + u] - R[va + u]) / (2 * mpx), l = 1 / Math.sqrt(1 + (dx * zf) ** 2 + (dy * zf) ** 2), luz = Math.max(0, (dx * zf * 0.5 + dy * zf * 0.5 + 0.707) * l), s = 0.42 + 0.82 * luz; let c;
      if (sombra) c = [255, 255, 255]; else if (a <= 0.5) c = [38, 84, 128]; else if (mar) { const i = Math.min(rw - 2, x / w * (rw - 1)) | 0, j = Math.min(rh - 2, y / h * (rh - 1)) | 0, m = (ref[j * rw + i] - a) / FT; c = m < 0 ? [206, 40, 40] : m < 500 ? [232, 112, 36] : m < 1000 ? [226, 190, 60] : [88, 122, 92]; } else c = tinte(a);
      const o = (y * w + x) * 4; d[o] = Math.min(255, c[0] * s); d[o + 1] = Math.min(255, c[1] * s); d[o + 2] = Math.min(255, c[2] * s); d[o + 3] = 255; }
    if (y % 200 === 0) { await respira(); if (mia !== vez) return null; } }
  return [w, h, d];
}
function sube(w, h, d, tex = G?.tex) { if (!gl || gl.isContextLost()) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (d instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); redibuja(); }
// la foto aérea (PNOA en España, IGN francés en Francia, Sentinel-2 en el resto: CV().vista.orto), pegada encima del relieve
async function foto(mia) {
  const {x0, x1, y0, y1} = M; let z = 16; while (z > 5 && ((x1 - x0) * 2 ** z + 1) * ((y1 - y0) * 2 ** z + 1) > (innerWidth < 700 ? 40 : 70)) z--; const n = 2 ** z, w = Math.min(4096, Math.round((x1 - x0) * n * 256)), k = w / ((x1 - x0) * n * 256), h = Math.min(4096, Math.round((y1 - y0) * n * 256 * k)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#5b6b52'; g.fillRect(0, 0, w, h); const J = []; let mal = 0;
  for (let y = Math.floor(y0 * n); y <= Math.floor(y1 * n); y++) for (let x = Math.floor(x0 * n); x <= Math.floor(x1 * n); x++) J.push(new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, (x - x0 * n) * 256 * k, (y - y0 * n) * 256 * k, 256 * k + 0.6, 256 * k + 0.6); ok(); }; im.onerror = () => { mal++; ok(); }; im.src = CV().vista.orto(z, x, y); }));
  await Promise.all(J); if (mia !== vez || pl() !== 'foto') return;
  if (campo && !campo.zona && mal < J.length) {      // los alrededores de la pista, con más detalle, encima
    const Z2 = Math.min(18, Math.ceil(Math.log2(w / 256 / (x1 - x0)) - 0.2)), m = 2 ** Z2, r = 1600 / 40075016 / Math.cos(campo.lat * D2R), cx = mX(campo.lon), cy = mY(campo.lat), e = w / ((x1 - x0) * m * 256), K = []; if (Z2 > z) for (let y = Math.floor((cy - r) * m); y <= Math.floor((cy + r) * m); y++) for (let x = Math.floor((cx - r) * m); x <= Math.floor((cx + r) * m); x++) K.push(new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, (x - x0 * m) * 256 * e, (y - y0 * m) * 256 * e, 256 * e + 0.6, 256 * e + 0.6); ok(); }; im.onerror = ok; im.src = CV().vista.orto(Z2, x, y); }));
    await Promise.all(K); if (mia !== vez || pl() !== 'foto') return;
  } if (mal === J.length) { di('No se ha podido cargar la foto aérea. Sigue el relieve por alturas.', 4000); ponPl('altura'); guarda(); pintaCapas(); return piel(mia); } if (mal) di('Falta parte de la foto aérea (fuera de España no hay).', 4000); sube(w, h, c);
}
function suelo(M_ = M, S = G.suelo, X = G.ix) {
  const M = M_, {NX, NY, xs, ys, hz, base, z0, z1} = M, v = new Float32Array((NX * NY + 4 * (NX + NY)) * 6), ix = []; let o = 0; const V = (x, y, h, s, t, k) => { v[o++] = x; v[o++] = y; v[o++] = h; v[o++] = s; v[o++] = t; v[o++] = k; };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const [x, y] = M.loc(ys[j], xs[i]); V(x, y, hz[j * NX + i], i / (NX - 1), j / (NY - 1), 0); if (i < NX - 1 && j < NY - 1) { const a = j * NX + i; ix.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1); } }
  // los cortes de los lados, como en una maqueta
  const lado = L => { const s = o / 6; L.forEach(([i, j]) => { const [x, y] = M.loc(ys[j], xs[i]), h = hz[j * NX + i]; V(x, y, h, 0, 0, 1.2 + 0.8 * (h - z0) / (z1 - z0 + 1)); V(x, y, base, 0, 0, 1); }); for (let k = 0; k < L.length - 1; k++) { const a = s + k * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
  const A = n => [...Array(n).keys()]; if (!M.fon) { lado(A(NX).map(i => [i, NY - 1])); lado(A(NX).map(i => [i, 0])); lado(A(NY).map(j => [0, j])); lado(A(NY).map(j => [NX - 1, j])); }      // (el cuadro del mapa en 3D no lleva cortes: por los bordes empalma con el fondo)
  S.sube(v.subarray(0, o)); gl.bindVertexArray(S.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return ix.length;
}

// ---------- las demás rutas ----------
// Con dos rutas (activa y preparada) o con las opciones de «Ruta óptima», se ven todas a la vez: una es la que se mira, con sus datos, su cortina y su avión, y las demás
// van en fino con su nombre. Con los botones de arriba se cambia de una a otra sin mover la cámara. OT: las demás; op3: {L: [{k, letra, t, c, r}], sel, elige} si son opciones
let op3 = null, OT = [];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), claro3 = h => rgb(h).map(v => Math.min(1, v * 0.8 + 0.22)), opSel = () => op3?.L.find(o => o.k === op3.sel);
// de lo que da el motor a lo que se dibuja: una muestra cada media milla, con la hora a la que se pasa
function deOpcion(r) {
  const T = r.tramos, s = [], D = r.totales.distancia_nm, paso = Math.max(0.5, D / 300); let d = 0, t0 = Date.parse(r.salida_utc);
  T.forEach((t, i) => { const t1 = Date.parse(t.llegada_utc), l = t.distancia_nm, n = Math.max(1, Math.ceil(l / paso)); for (let k = i ? 1 : 0; k <= n; k++) { const f = k / n; s.push({lat: t.desde.lat + (t.hasta.lat - t.desde.lat) * f, lon: t.desde.lon + (t.hasta.lon - t.desde.lon) * f, alt: t.desde.alt_ft + (t.hasta.alt_ft - t.desde.alt_ft) * f, d: d + l * f, ms: t0 + (t1 - t0) * f, t: null}); } d += l; t0 = t1; });
  const pts = CV().rutaOptima.aRuta(r).ids.map(id => CV().ruta.punto(id)).filter(Boolean); let j = 0; const wp = pts.map((p, i) => { if (!i) return 0; if (i === pts.length - 1) return d; let b = j, m = 1e9; for (let k = j; k < s.length; k++) { const q = Math.hypot(s[k].lat - p.lat, (s[k].lon - p.lon) * Math.cos(p.lat * D2R)); if (q < m - 1e-9) { m = q; b = k; } } j = b; return s[b].d; });
  for (const p of s) { let l = 0; while (l < wp.length - 2 && p.d > wp[l + 1]) l++; p.leg = l; p.real = false; } return {D: d, wp, s, hitos: [], pts: pts.map(p => Object.assign(Object.create(p), {q: null, o: p}))};
}
// la otra ruta de la app, si cabe con esta en una maqueta que se entienda
function laOtra(S) {
  const R = CV().ruta, h = R?.h; if (!h?.hayAct || !h.hayRec) return []; const k = h.cual === 'act' ? 'rec' : 'act', Q = R.con(k, () => CV().perfil.ruta()); if (!Q) return [];
  const mide = L => { const a = L.map(p => p.lat), o = L.map(p => p.lon * Math.cos(p.lat * D2R)); return Math.max(Math.max(...a) - Math.min(...a), Math.max(...o) - Math.min(...o)) * 60; }, lejos = mide([...S, ...Q.s]) > Math.max(40, mide(S) * 2.5);
  return [{k, n: k === 'act' ? 'Activa' : 'Preparada', c: k === 'act' ? [1, 0.45, 0.8] : [1, 0.6, 0.25], s: Q.s, lejos}];
}
const mirable = k => op3 ? op3.L.some(o => o.k === k) : !!CV().ruta?.h.hayAct && !!CV().ruta.h.hayRec;
function pintaOps() {
  const e = dlg.querySelector('.r3ops'), h = CV().ruta?.h, L = campo ? [] : op3 ? op3.L.map(o => [o.k, o.letra, o.t, o.c]) : h?.hayAct && h.hayRec ? [['act', 'Activa', 'La que sigues', '#ff5fbf'], ['rec', 'Preparada', 'La que tienes preparada', '#ff8a1f']] : [], s = op3 ? op3.sel : h?.cual;
  e.hidden = L.length < 2 || ed.on; dlg.classList.toggle('conops', !e.hidden); dlg.classList.toggle('opc', !!op3); e.innerHTML = L.map(([k, t, d, c]) => `<button type="button" data-op="${k}" aria-pressed="${k === s}" title="Mirar esta: ${esc(d)}"><i style="background:${c}"></i>${t}</button>`).join('');
  const o = dlg.querySelector('.r3lot'); o.hidden = L.length < 2; o.querySelector('input').checked = st.otras !== false;
}
function mira3(k) {
  if (!M || !mirable(k) || k === (op3 ? op3.sel : CV().ruta.h.cual)) return; vuela(false); if (op3) { op3.sel = k; op3.elige?.(k); } else CV().ruta.h.mira(k);
  toca = null; dlg.querySelector('.r3inf').hidden = true; sel = 0; const mia = ++vez; monta(mia, true).catch(e => { console.error('ruta 3D', e); if (mia === vez) di(`No se ha podido dibujar esa ruta: ${e.message}`, 6000); });
}
function dibujaOtras() {
  const L = [], V = st.otras === false ? [] : OT.filter(o => !o.lejos); for (const o of V) { let a = null; for (const p of o.s) { const [x, y] = M.loc(p.lat, p.lon), g = M.alt(p.lat, p.lon), b = [x, y, Math.max(p.alt * FT, g), g + 15]; if (a) L.push(a[0], a[1], a[2], b[0], b[1], b[2], ...o.c, 0.95, 3, a[0], a[1], a[3], b[0], b[1], b[3], 0, 0, 0, 0.35, 1.8); a = b; }
    // el nombre, donde más se separa de la que se mira
    let m = -1; for (const p of o.s) { let q = 1e9; for (let i = 0; i < P.s.length; i += 3) q = Math.min(q, Math.hypot(P.s[i].lat - p.lat, (P.s[i].lon - p.lon) * 0.75) + Math.abs(P.s[i].alt - p.alt) / 6e5); if (q > m) { m = q; o.p = [...M.loc(p.lat, p.lon), p.alt * FT]; } } }
  G.otr.sube(L);
}

// ---------- la ruta ----------
// la activa, naranja fosforito; la que no está activa, azul, como en el mapa (ESTILO.md, 2.1). Poco margen: amarillo a menos de 1000 ft y rojo a menos de 500
const ACT = [1, 0.353, 0], AZU = [0.04, 0.3, 1], AMB = [1, 0.92, 0.2], suyo = () => CV().ruta?.h.prepa ? AZU : ACT, ROJ = [0.86, 0, 0.1];      // (rojo oscuro, para que no se confunda con el naranja)
const LIBRE = [1, 1, 1];      // sin espacio aéreo: blanco, en la sonda del avión y en la cortina
const colorDe = p => op3 ? claro3(opSel().c) : p.d < 3 || p.d > P.D - 3 ? suyo() : p.alt - p.th < 500 ? ROJ : p.alt - p.th < 1000 ? AMB : suyo();
function ruta() {
  const L = [], C = [], S = P.s; for (const p of S) { p.th = p.real ? p.t : M.alt(p.lat, p.lon) / FT; p.g = M.alt(p.lat, p.lon); p.p = [...M.loc(p.lat, p.lon), p === S[0] || p === S.at(-1) ? Math.max(p.alt * FT, p.g) : p.alt * FT]; }       // (la salida y la llegada, nunca dentro del monte de la maqueta, que redondea por arriba)
  for (let i = 1; i < S.length; i++) { const a = S[i - 1], b = S[i], c = colorDe(b); L.push(...a.p, ...b.p, ...c, 1, 5); L.push(a.p[0], a.p[1], a.g + 15, b.p[0], b.p[1], b.g + 15, 0, 0, 0, 0.55, 2.5); const q = [...LIBRE, 0.05], A = [a.p[0], a.p[1], a.g], B = [b.p[0], b.p[1], b.g]; C.push(...a.p, ...q, ...b.p, ...q, ...A, ...q, ...A, ...q, ...b.p, ...q, ...B, ...q); }
  G.ruta.sube(L); G.cort.sube(C); dibujaOtras();
  P.wp.forEach((d, i) => { const pt = P.pts[i], p = S.reduce((m, q) => Math.abs(q.d - d) < Math.abs(m.d - d) ? q : m, S[0]); pt.q = p; }); postes();
  // la caja: el marco del suelo y la escala de alturas en una esquina
  const {W, H, base} = M, x = W / 2, y = H / 2, t = M.tope, J = [], g = [0.75, 0.85, 1, 0.35], seg = (a, b, w = 1.2, c = g) => J.push(...a, ...b, ...c, w); M.reglas = [];
  const Q = [[-x, -y], [x, -y], [x, y], [-x, y]]; Q.forEach((q, i) => { const r = Q[(i + 1) % 4]; seg([...q, base], [...r, base]); seg([...q, base], [...q, t]); }); const paso = t / FT > 9000 ? 2000 : 1000; for (let h = Math.max(0, Math.ceil(M.z0 / FT / paso) * paso); h * FT <= t; h += paso) { Q.forEach((q, i) => { const r = Q[(i + 1) % 4], u = [Math.sign(r[0] - q[0]), Math.sign(r[1] - q[1])], l = M.lado * 0.02; seg([...q, h * FT], [q[0] + u[0] * l, q[1] + u[1] * l, h * FT], 1.6, [0.85, 0.92, 1, 0.7]); }); M.reglas.push(h); }
  G.caja.sube(J);
}

// ---------- los espacios aéreos ----------
// recorta un contorno al rectángulo de la maqueta
function recorta(R) { const {W, H} = M, x = W / 2, y = H / 2; for (const [k, s, l] of [[0, 1, -x], [0, -1, -x], [1, 1, -y], [1, -1, -y]]) { const O = []; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], A = a[k] * s - l, B = b[k] * s - l; if (A >= 0) O.push(a); if (A >= 0 !== B >= 0) { const f = A / (A - B); O.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } } R = O; if (R.length < 3) return []; } return R; }
const borde = p => Math.abs(Math.abs(p[0]) - M.W / 2) < 1 || Math.abs(Math.abs(p[1]) - M.H / 2) < 1, mismoB = (a, b) => borde(a) && borde(b) && (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1);
const cerca = (it, m) => P.s.some(p => p.lat > it.bb[0] - m / 60 && p.lat < it.bb[2] + m / 60 && p.lon > it.bb[1] - m / 45 && p.lon < it.bb[3] + m / 45 && [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].some(([a, b]) => CV().espacios.dentro(it, p.lat + a / 60, p.lon + b / 45)));
// un límite «sobre el terreno» sube y baja con él: sus triángulos se cortan en cuadros de media milla (más en una maqueta muy grande) y cada esquina lleva la altura del terreno que tiene debajo
function trocea(T, s) {
  const O = [], corte = (R, k, v, g) => { const Q = []; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], A = (a[k] - v) * g, B = (b[k] - v) * g; if (A >= 0) Q.push(a); if (A >= 0 !== B >= 0) { const f = A / (A - B); Q.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } } return Q; };
  const tiras = (R, k, luego) => { const v = R.map(p => p[k]), n = Math.floor(Math.min(...v) / s), m = Math.ceil(Math.max(...v) / s); for (let i = n; i < m; i++) { const Q = corte(corte(R, k, i * s, 1), k, (i + 1) * s, -1); if (Q.length > 2) luego(Q); } };
  tiras(T, 0, C => tiras(C, 1, Q => { for (let i = 2; i < Q.length; i++) O.push(Q[0], Q[i - 1], Q[i]); })); return O;
}
// la línea vertical de un punto (o del avión) al suelo, por tramos: a cada altura, el color del espacio aéreo dibujado que hay ahí; donde no hay ninguno, el suyo. Si se
// solapan varios manda el más restrictivo (prohibida, restringida, militar, peligrosa, CTR, TMA)
function vara(J, x, y, z0, z1, c, al, w, sutil) {
  if (z1 - z0 < 1) return; const E = CV().espacios, la = M.la + y / NM / 60, lo = M.lo + x / NM / 60 / Math.cos(M.la * D2R), t = M.alt(la, lo) / FT, pr = g => (ORDZ.indexOf(g) + 99) % 99;
  const D = Z.filter(z => E.dentro(z.it, la, lo)).map(z => ({z, a: z.it.l[1] === 0 && !z.it.l[0] ? -1e9 : E.ftAt(z.it.l, t) * FT, b: E.ftAt(z.it.u, t) * FT})).filter(q => q.b > z0 && q.a < z1).sort((a, b) => pr(a.z.it.g) - pr(b.z.it.g));
  const C = [...new Set([z0, z1, ...D.flatMap(q => [q.a, q.b])])].filter(v => v >= z0 && v <= z1).sort((a, b) => a - b), T = [];
  for (let i = 1; i < C.length; i++) { const m = (C[i - 1] + C[i]) / 2, q = D.find(q => m >= q.a && m < q.b), u = T.at(-1); if (u && u.z?.it.g === q?.z.it.g) u.b = C[i]; else T.push({a: C[i - 1], b: C[i], z: q?.z}); }
  if (sutil) { for (const s of T) J.push(x, y, s.a, x, y, s.b, ...(s.z ? s.z.c : c), s.z ? 0.9 : al, s.z ? w + 0.8 : w); return T; }      // (la cortina: rayas sin filo; dentro de un espacio, con su color y bien visibles)
  if (T.some(s => s.z)) J.push(x, y, z0, x, y, z1, 0.03, 0.05, 0.1, 0.6 * al, w + 4);       // (un filo oscuro, para que el azul se vea sobre el azul)
  for (const s of T) J.push(x, y, s.a, x, y, s.b, ...(s.z ? s.z.c : c), s.z ? 1 : al, s.z ? w + 1.5 : w); return T;
}
// la cortina: de la ruta al suelo, un rayado vertical denso; cada raya, por tramos, con el color del espacio aéreo dibujado que hay a esa altura (como la raya que baja del
// avión), el mismo que tiene ese espacio en el mapa. Donde no hay ninguno, blanco, como la sonda: el de la ruta se
// confundía con un espacio aéreo (Agustín, 31/12/2026). La cortina y la sonda salen de la misma cuenta, vara(). #77 (Agustín, 30/12/2026: «con un rayado mucho más denso que refleje con
// colores los espacios aéreos transitados»): unas 900 rayas en toda la ruta (antes 160), nunca más juntas de 0,05 NM
let cortInfo = {rayas: 0, conZona: 0, colores: []};
function cortinaL() {
  const S = P.s, J = []; let n = 0, nz = 0; const col = new Set(); if (S?.length > 1 && S[0].p) { const d0 = S[0].d, d1 = S.at(-1).d, paso = Math.max(0.05, (d1 - d0) / 900); let k = 0;
    for (let d = d0 + paso / 2; d < d1; d += paso) { while (k < S.length - 2 && S[k + 1].d < d) k++; const a = S[k], b = S[k + 1], f = Math.min(1, Math.max(0, (d - a.d) / ((b.d - a.d) || 1))), m = i => a.p[i] + (b.p[i] - a.p[i]) * f;
      const T = vara(J, m(0), m(1), a.g + (b.g - a.g) * f, m(2), LIBRE, 0.45, 1, true); n++; if (T?.some(t => t.z)) { nz++; for (const t of T) if (t.z) col.add(t.z.it.g); } } }
  G.cortL.sube(J); cortInfo = {rayas: n, conZona: nz, colores: [...col], libre: LIBRE};
}
function postes() {
  if (!G || !P?.wp) return; const J = []; if (!campo?.zona) P.wp.forEach((_, i) => { const p = P.pts[i].q; if (p) vara(J, p.p[0], p.p[1], p.g, p.p[2], [1, 1, 1], 0.9, 2); }); for (const h of P.hitos || []) { const a = M.loc(h.lat, h.lon); vara(J, ...a, M.alt(h.lat, h.lon), h.alt * FT, [1, 1, 1], 0.55, 1.5); } G.postes.sube(J); cortinaL();
}
function espacios() {
  const E = CV().espacios, dl = (x, y) => [M.la + y / NM / 60, M.lo + x / NM / 60 / Math.cos(M.la * D2R)], sz = (x, y) => M.alt(...dl(x, y)); Z = []; const F = [], L = [], Y = [];
  const niv = nivel(), cand = niv === 1 ? [] : (E.items?.() || []).filter(it => GR[it.g] && (!campo?.zona || suPais(it.pais)) && (niv === 3 || it.g === 'tma' || it.g === 'ctr' && !/\bATZ\b/.test(it.n)) && it.bb && it.bb[2] > M.B.s && it.bb[0] < M.B.n && it.bb[3] > M.B.o && it.bb[1] < M.B.e);
  for (const it of cand) {
    const den = P.s.filter(p => { if (!E.dentro(it, p.lat, p.lon)) return false; return p.alt >= E.ftAt(it.l, p.th) && p.alt <= E.ftAt(it.u, p.th); }); it._r3 = den.length > 0;
    if (!st.g.includes(it.g) || st.zonas === 'no' || !campo?.zona && (st.zonas === 'cruza' && !it._r3 && !cerca(it, 1.5) || st.zonas === 'dentro' && !it._r3)) continue;      // (en el mapa en 3D no hay ruta: salen todos los del cuadro)
    const lo = it.l[1] === 0 ? null : it.l[0] * FT, corta = it.u[1] !== 0 && it.u[0] * FT > M.tope; if (lo != null && lo >= M.tope) continue;
    const h = E.groups[it.g].color, c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => Math.min(1, v * 0.85 + 0.18)), al = it._r3 ? 0.24 : 0.12, z = {it, c, ini: F.length / 7, yi: Y.length / 7, li: L.length / 11, R: [], cx: 0, cy: 0, cz: 0, q: 0};
    for (const r of it.p) {
      let R = r.map(q => M.loc(q[0], q[1])); if (Math.hypot(R[0][0] - R.at(-1)[0], R[0][1] - R.at(-1)[1]) < 1) R.pop(); R = recorta(R); if (R.length < 3) continue;
      if (it.l[1] === 0 && it.l[0] > 0 || it.u[1] === 0) R = R.flatMap((a, i) => { const b = R[(i + 1) % R.length], m = Math.max(1, Math.min(40, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (NM * 0.8)))); return Array.from({length: m}, (_, j) => [a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); });
      const q = R.map(p => { const s = sz(p[0], p[1]); return [p[0], p[1], it.l[1] === 0 ? it.l[0] ? s + it.l[0] * FT : M.z0 : Math.max(lo, M.base), Math.min(M.tope, it.u[1] === 0 ? s + it.u[0] * FT : it.u[0] * FT)]; }), k = (p, j) => [p[0], p[1], p[j]]; z.R.push(q);
      for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; z.cx += a[0]; z.cy += a[1]; z.cz += (a[2] + a[3]) / 2; z.q++; if (mismoB(a, b)) continue; const A = [...c, al], T = [...c, corta ? al * 0.25 : al]; F.push(...k(a, 2), ...A, ...k(b, 2), ...A, ...k(a, 3), ...T, ...k(a, 3), ...T, ...k(b, 2), ...A, ...k(b, 3), ...T);
        const w = it._r3 ? 2.4 : 1.4, o = it._r3 ? 1 : 0.7; if (!(it.l[1] === 0 && !it.l[0])) L.push(...k(a, 2), ...k(b, 2), ...c, o, w); if (!corta) L.push(...k(a, 3), ...k(b, 3), ...c, o, w); if (q.length < 30 && !borde(a)) L.push(...k(a, 2), ...k(a, 3), ...c, o * 0.6, w * 0.7); }
      const t = CV().espacios3d.triangula(q), ra = it._r3 ? 0.62 : 0.36, sA = it.l[1] === 0 && it.l[0] > 0, tA = it.u[1] === 0 && it.u[0] > 0;
      if ((sA || tA) && niv === 3) { const s = Math.max(NM / 2, M.lado / 110), V = []; for (let i = 0; i < t.length; i += 3) for (const p of trocea([q[t[i]], q[t[i + 1]], q[t[i + 2]]], s)) V.push([p[0], p[1], sz(p[0], p[1])]);
        for (const l of [sA && it.l[0], tA && it.u[0]]) if (l) for (const p of V) { const h = Math.min(M.tope, p[2] + l * FT); F.push(p[0], p[1], h, ...c, al * 0.75); Y.push(p[0], p[1], h, ...c, 10 + ra * 0.8); } }
      if (it.l[1] !== 0) for (const i of t) F.push(...k(q[i], 2), ...c, al * 0.75); if (!corta && !tA) for (const i of t) F.push(...k(q[i], 3), ...c, al * 0.75);
      // el rayado, en los límites que son un plano de verdad; los que van «sobre el terreno» llevan la malla
      if (it.l[1] !== 0 && lo > M.base) for (const i of t) Y.push(...k(q[i], 2), ...c, -ra); if (it.u[1] !== 0 && !corta) for (const i of t) Y.push(...k(q[i], 3), ...c, ra);
    }
    if (!z.q) continue; z.cx /= z.q; z.cy /= z.q; z.cz /= z.q; z.n = F.length / 7 - z.ini; z.nl = L.length / 11 - z.li; z.yn = Y.length / 7 - z.yi; Z.push(z);
  }
  G.zon.sube(F); G.ray.sube(Y); G.zonL.sube(L); postes(); etiquetas(); redibuja();
}

// ---------- los objetos aeronáuticos: campos, radioayudas, puntos y rutas VFR y zonas de actividad ----------
// cada uno, un símbolo en su sitio, sobre el suelo, con su nombre si cabe. Los tapa el terreno, como a cualquier cosa. Tocándolo, sus datos
const OB = {aero: ['Aeródromos', 'Aeropuertos y aeródromos con código OACI'], ulm: ['Campos ULM', 'Campos de vuelo y de ultraligeros'], heli: ['Helipuertos', 'Helipuertos'], vor: ['VOR y DME', 'VOR, DME y TACAN, con su frecuencia'], ndb: ['NDB (ADF)', 'Las balizas que sigue el ADF, con su frecuencia'],
  vfr: ['Puntos VFR', 'Los puntos de notificación y de referencia'], rvfr: ['Rutas VFR', 'Las de ENAIRE, en verde sobre el terreno'], act: ['Actividades', 'Paracaidismo, veleros, parapente, globos, aeromodelismo y drones']};
let OBJ = [], RV = [], obN = '';
const osvg = d => `<svg viewBox="-10 -10 20 20" width="20" height="20" aria-hidden="true">${d}</svg>`, hexa = 'M-7 0L-3.500 -6.100H3.500L7 0L3.500 6.100H-3.500Z', disco = (r, c, x = '') => `<circle r="${r}" fill="${c}" stroke="#fff" stroke-width="1.6"/>${x}`, raya = '<path d="M-3.500 3.500L3.500 -3.500" stroke="#fff" stroke-width="2"/>', PV = '#4ade80';
const OIC = {aero: osvg(disco(7, '#1d5fd1', raya)), ulm: osvg(disco(5.5, '#c0267a', raya)), heli: osvg(disco(6.5, '#6b7a90', '<path d="M-2.200 -3.500V3.500M2.200 -3.500V3.500M-2.200 0H2.200" stroke="#fff" stroke-width="1.6" fill="none"/>')),
  vor: osvg(`<path d="${hexa}" fill="#0b1526" stroke="#7dd3fc" stroke-width="2"/><circle r="1.8" fill="#7dd3fc"/>`), vordme: osvg(`<path d="M-8 -7H8V7H-8Z" fill="#0b1526" stroke="#7dd3fc" stroke-width="1.6"/><path d="${hexa}" fill="none" stroke="#7dd3fc" stroke-width="1.6"/><circle r="1.6" fill="#7dd3fc"/>`), dme: osvg('<path d="M-6.500 -6.500H6.500V6.500H-6.500Z" fill="#0b1526" stroke="#7dd3fc" stroke-width="2"/><circle r="1.6" fill="#7dd3fc"/>'),
  tacan: osvg(`<path d="${hexa}" fill="#0b1526" stroke="#7dd3fc" stroke-width="1.6"/><path d="M-3.500 -6.100H3.500V-9H-3.500ZM-3.500 6.100L-7 0L-9.400 1.400L-6 7.500ZM3.500 6.100L7 0L9.400 1.400L6 7.500Z" fill="#7dd3fc"/><circle r="1.6" fill="#7dd3fc"/>`), ndb: osvg('<circle r="8" fill="#0b1526" fill-opacity=".75" stroke="#f0abfc" stroke-width="2" stroke-dasharray="1.600 2"/><circle r="4.600" fill="none" stroke="#f0abfc" stroke-width="1.6" stroke-dasharray="1.400 1.500"/><circle r="1.8" fill="#f0abfc"/>'),
  vfr: osvg(`<path d="M0 -7L7 5.500H-7Z" fill="${PV}" stroke="#0b1526" stroke-width="1.5"/>`), vfrl: osvg(`<path d="M0 -7L7 5.500H-7Z" fill="#0b1526" stroke="${PV}" stroke-width="2"/>`), rvfr: osvg(`<path d="M-8 5L-2 -3L3 2L8 -5" fill="none" stroke="${PV}" stroke-width="2.600"/>`), act: osvg('<path d="M0 -7L7 0L0 7L-7 0Z" fill="#d7263d" stroke="#fff" stroke-width="1.500"/>')};
const oact = c => osvg(`<path d="M0 -7L7 0L0 7L-7 0Z" fill="${c}" stroke="#fff" stroke-width="1.500"/>`), KP = {o: 'obligatorio', p: 'a petición', r: 'de ruta VFR', l: 'de referencia'};
async function objetos(mia) {
  const niv = nivel(), q = k => st.obj.includes(k) && (niv === 3 || k === 'aero'), mal = [], C = CV(), L = [], pon = (id, lat, lon, ic, t, inf, pr) => { if (lat > M.B.s && lat < M.B.n && lon > M.B.o && lon < M.B.e) L.push({id, lat, lon, ic, t, inf, pr}); }, trae = async (k, n, f) => { if (!k.some(q)) return []; try { const r = await f(); if (!r?.length) throw new Error('vacío'); return r; } catch (e) { mal.push(n); C.log?.('ruta3d', `${n}: ${e.message}`, 1); return []; } };
  const [N, V, W] = await Promise.all([trae(['vor', 'ndb'], 'las radioayudas', () => C.directo.carga()), trae(['vfr'], 'los puntos VFR', async () => Object.values(await C.puntosVfr.carga())), trae(['rvfr'], 'las rutas VFR', async () => (await C.rutasVfr.load())?.items)]); if (mia !== vez || !M) return;
  const cab = (n, x) => `<b>${esc(n)}</b>${x ? ` · ${x}` : ''}`, enR = new Set(P.pts.map(p => p.id));
  for (const a of C.all) { const c = C.catOf(a), k = c === 'aeropuerto' || c === 'aerodromo' ? 'aero' : c === 'heli' ? 'heli' : 'ulm'; if (!q(k) || enR.has(a.id) || campo?.zona && !suPais(C.paisOf(a)) || niv < 3 && c !== 'aeropuerto') continue;
    pon(a.id, a.lat, a.lon, OIC[k], `<b>${esc(a.icao || corto(a.n))}</b>`, `${cab(a.n, a.icao ? esc(a.icao) : '')}<br>${a.elev != null ? `${ft10(a.elev / FT)} ft` : esc(CV().elevTxt(a) || 'elevación desconocida')}${(a.rw || []).slice(0, 2).map(r => ` · pista ${esc(r.id)}${r.len ? `, ${ft(r.len)} m` : ''}${r.sfc ? `, ${esc(String(r.sfc).toLowerCase())}` : ''}`).join('')}${a.fq?.length ? `<br>${a.fq.slice(0, 3).map(f => `${esc(f.d || f.t)} ${esc(C.fmtFq(f.f))}`).join(' · ')}` : ''}`, k === 'aero' ? 2.2 : k === 'ulm' ? 2.6 : 3.6); }
  for (const n of N) { const x = n.x, k = x.t === 'NDB' || x.t === 'L' ? 'ndb' : 'vor'; if (!q(k) || enR.has(n.id)) continue; pon(n.id, n.lat, n.lon, k === 'ndb' ? OIC.ndb : x.t === 'TACAN' ? OIC.tacan : x.t === 'DME' ? OIC.dme : x.t === 'VOR' ? OIC.vor : OIC.vordme, `<b>${esc(x.i)}</b> ${x.mhz ? x.mhz.toFixed(2).replace('.', ',') : x.khz ? String(x.khz).replace('.', ',') : esc(x.ch || '')}`, `${cab(n.n, esc(x.i))}<br>${esc(n.obs)}${x.ch && x.mhz ? ` · canal ${esc(x.ch)}` : ''}`, 2.4); }
  for (const p of V) if (!enR.has(p.id)) pon(p.id, p.lat, p.lon, p.k === 'o' || p.k === 'p' ? OIC.vfr : OIC.vfrl, `<b>${esc((p.cod || p.icao).length > 16 ? `${(p.cod || p.icao).slice(0, 15).trim()}…` : p.cod || p.icao)}</b>`, `${cab(`Punto ${p.cod || p.icao}`, esc(p.nom || ''))}<br>${KP[p.k] || 'VFR'}${p.ad?.length ? ` · ${esc(p.ad.map(i => C.byId[i]?.n || i).join(', '))}` : ''}${p.obs ? `<br>${esc(p.obs)}` : ''}`, 3.2);
  if (q('act')) { if (!C.actZonas.length) mal.push('las actividades'); for (const z of C.actZonas) pon(`act:${z.n}`, z.lat, z.lon, oact(C.ACTS[z.t].color), esc(corto(z.n.split(': ').slice(1).join(': ')).slice(0, 22)), `${cab(z.n)}${z.alt ? `<br>Altura: ${esc(z.alt)}` : ''}`, 3.8); }
  // si hay muchísimos, los más cercanos a la ruta: el teléfono tiene que mover todos los símbolos a la vez
  const S = P.s.filter((_, i) => i % 4 === 0 || i === P.s.length - 1), kx = Math.cos(M.la * D2R), tope = innerWidth < 700 ? 110 : 220; for (const o of L) o.r = Math.min(...S.map(s => (s.lat - o.lat) ** 2 + ((s.lon - o.lon) * kx) ** 2)); L.sort((a, b) => a.r - b.r); if (niv < 3) for (const o of L) { const l = Math.max(0, ...(C.byId[o.id]?.rw || []).map(r => r.len || 0)); o.pr = 2.6 - Math.min(5000, l) / 5000; }      // (de lejos, primero los de pista más larga)
  if (niv < 3) L.sort((a, b) => a.pr - b.pr);
  OBJ = L.slice(0, tope).map(o => ({...o, p: [...M.loc(o.lat, o.lon), M.alt(o.lat, o.lon)]}));
  // las rutas VFR, pegadas al suelo
  RV = []; const F = [], X = M.W / 2, Y = M.H / 2; for (const it of W) { if (it.bb[2] < M.B.s || it.bb[0] > M.B.n || it.bb[3] < M.B.o || it.bb[1] > M.B.e) continue; const T = []; for (let i = 1; i < it.p.length; i++) { const a = it.p[i - 1], b = it.p[i], n = Math.max(1, Math.min(60, Math.ceil(C.km({lat: a[0], lon: a[1]}, {lat: b[0], lon: b[1]}) / 0.7))); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const la = a[0] + (b[0] - a[0]) * j / n, lo = a[1] + (b[1] - a[1]) * j / n, [x, y] = M.loc(la, lo); T.push(Math.abs(x) > X || Math.abs(y) > Y ? null : [x, y, M.alt(la, lo) + 25]); } } for (let i = 1; i < T.length; i++) if (T[i] && T[i - 1]) F.push(...T[i - 1], ...T[i], 0.29, 0.87, 0.5, 0.95, 3); if (T.some(Boolean)) RV.push({it, T}); }
  G.rvfr.sube(F); obN = [mal.length ? `No se han podido cargar ${mal.join(' ni ')}.` : '', L.length > tope ? `Hay ${L.length} en la zona: se ven los ${tope} más ${niv < 3 ? '' : 'cercanos '}${campo?.zona ? niv < 3 ? 'grandes' : 'al centro' : campo ? 'al campo' : 'a la ruta'}.` : ''].filter(Boolean).join(' '); const e = dlg.querySelector('.r3obm'); e.textContent = obN; e.hidden = !obN; etiquetas(); redibuja();
}
// ¿hay un monte entre el ojo y ese punto?
function tapado(K, p) { const z = (p[2] + 40) * ex, dz = K.ojo[2] - z, f = dz > 0 ? Math.min(1, Math.max(0, (M.z1 * ex - z) / dz)) : 1; for (let k = 1; k <= 14; k++) { const l = f * k / 14, x = p[0] + (K.ojo[0] - p[0]) * l, y = p[1] + (K.ojo[1] - p[1]) * l; if (fueraM(x, y)) return false; if (M.alt(M.la + y / NM / 60, M.lo + x / NM / 60 / Math.cos(M.la * D2R)) * ex > z + dz * l + 15 * ex) return true; } return false; }
// qué objeto hay donde se toca: el símbolo más cercano o, si no, la ruta VFR que pase por ahí
const fic = id => `<button type="button" class="r3fic" data-fic="${esc(id)}" title="Ver todos los datos de este campo">Ver ficha</button>`;
function objetoEn(x, y, w, h) {
  // los campos de la ruta llevan su propio rótulo: vale tocarlo, o tocar el punto
  for (const t of ET) if (t.wp) { const c = cv.getBoundingClientRect(), r = t.e.getBoundingClientRect(), s = pantalla(vista(), w, h, t.p), X = x + c.left, Y = y + c.top, a = t.wp; if (t.e.style.visibility !== 'hidden' && X > r.left - 8 && X < r.right + 8 && Y > r.top - 8 && Y < r.bottom + 8 || s && Math.hypot(s[0] - x, s[1] - y) < 20) return `<b>${esc(a.n)}</b>${a.icao ? ` · ${esc(a.icao)}` : ''}<br>${a.elev != null ? `${ft10(a.elev / FT)} ft` : esc(CV().elevTxt(a) || 'elevación desconocida')}${fic(a.id)}`; }
  let b = 24, o = null; for (const t of ET) if (t.obj && t.s) { const d = Math.hypot(t.s[0] - x, t.s[1] - y); if (d < b) { b = d; o = t.obj; } } if (o) return o.inf + (CV().byId?.[o.id] ? fic(o.id) : ''); if (!st.obj.includes('rvfr')) return null;
  const K = vista(); let m = 10, r = null; for (const v of RV) { let a = null; for (const q of v.T) { const s = q && pantalla(K, w, h, q); if (s && a) { const dx = s[0] - a[0], dy = s[1] - a[1], l = dx * dx + dy * dy, f = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0, d = Math.hypot(x - a[0] - f * dx, y - a[1] - f * dy); if (d < m) { m = d; r = v.it; } } a = s; } } return r && CV().rutasVfr.desc(r);
}

// ---------- el dibujo ----------
const redibuja = () => { if (!pide && dlg?.open && M) pide = requestAnimationFrame(() => { pide = 0; pinta(); }); };
function pinta() {
  if (!gl || gl.isContextLost() || !M || !P || !cam || !G.nix && !(campo?.zona && G.nfix)) return; const b = cv.parentElement.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(b.width * dpr), H = Math.round(b.height * dpr); if (!W || !H) return; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  if (campo?.zona && FON) alPaso(); const K = vista(), Q = G.p; M.K = K; gl.viewport(0, 0, W, H); gl.clearColor(0.055, 0.085, 0.14, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  const usa = k => { gl.useProgram(Q[k].p); gl.uniformMatrix4fv(Q[k].u.uM, false, K.VP); gl.uniform1f(Q[k].u.uZ, ex); return Q[k].u; }, lin = (m, a = 1, de = 0, n = m.n, z = 0) => { if (!n) return; const u = usa('linea'); gl.uniform2f(u.uV, W, H); gl.uniform1f(u.uD, dpr * (dpr < 1.5 ? 0.7 : 1));      /* (en una pantalla de ordenador el píxel es más grande y el borde suave pesa más: las rayas, más finas, para que se vean como en el teléfono) */ gl.uniform1f(u.uB, z); gl.uniform1f(u.uA, a); gl.bindVertexArray(m.vao); if (de) { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); let o = 0; [3, 3, 4, 1].forEach((s, i) => { gl.vertexAttribPointer(i, s, gl.FLOAT, false, 44, de * 44 + o); o += s * 4; }); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); if (de) { let o = 0; [3, 3, 4, 1].forEach((s, i) => { gl.vertexAttribPointer(i, s, gl.FLOAT, false, 44, o); o += s * 4; }); } };
  const us = usa('suelo'), solo = campo?.zona && M === FON; gl.uniform1i(us.uS, 0); gl.uniform1i(us.uS2, 1); gl.uniform1f(us.uK, M.fon && !solo ? 1 : 0); if (M.fon) gl.uniform4f(us.uF, ...M.fon); if (campo?.zona && FON) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.ftex); }
  gl.activeTexture(gl.TEXTURE0); if (!solo) { gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.bindVertexArray(G.suelo.vao); gl.drawElements(gl.TRIANGLES, G.nix, gl.UNSIGNED_INT, 0); } if (campo?.zona && FON) pintaFondo(K, us, solo);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  lin(G.caja, 1); if (campo?.zona) lin(G.fro, 1, 0, G.fro.n, 0.00002);
  if (G.pis.n) { const u = usa('cara'); gl.uniform1f(u.uA, 1); gl.bindVertexArray(G.pis.vao); gl.drawArrays(gl.TRIANGLES, 0, G.pis.n); }
  // la parte de la ruta que tapa un monte, muy tenue: que se sepa que sigue por detrás
  gl.depthFunc(gl.GREATER); lin(G.ruta, 0.22); gl.depthFunc(gl.LEQUAL);
  if (st.cortina) { const u = usa('cara'); gl.uniform1f(u.uA, 1); gl.bindVertexArray(G.cort.vao); gl.drawArrays(gl.TRIANGLES, 0, G.cort.n); lin(G.cortL, 1); }
  // los bloques, del más lejano al más cercano
  for (const z of Z) z.d = Math.hypot(z.cx - K.ojo[0], z.cy - K.ojo[1], z.cz * ex - K.ojo[2]); Z.sort((a, b) => b.d - a.d);
  for (const z of Z) { const u = usa('cara'); gl.uniform1f(u.uA, toca && toca !== z.it ? 0.45 : toca === z.it ? 1.7 : 1); gl.bindVertexArray(G.zon.vao); gl.drawArrays(gl.TRIANGLES, z.ini, z.n); if (rayas() && z.yn) { const v = usa('raya'); gl.uniform1f(v.uA, toca && toca !== z.it ? 0.35 : toca === z.it ? 1.4 : 1); gl.uniform1f(v.uD, dpr); gl.bindVertexArray(G.ray.vao); gl.drawArrays(gl.TRIANGLES, z.yi, z.yn); } lin(G.zonL, toca && toca !== z.it ? 0.4 : 1, z.li, z.nl); }
  // la previsión: la lluvia, las nubes (de la más lejana a la más cercana) y el viento. La ruta y el avión se pintan encima, para que las nubes no los escondan
  if (con('lluvia')) lin(G.llu, ed.on ? 0.4 : 1);
  if (con('nubes') && NB.length) { const N = NB; for (const n of N) n.d = (n[0] - K.ojo[0]) * K.f[0] + (n[1] - K.ojo[1]) * K.f[1] + (n[2] * ex - K.ojo[2]) * K.f[2]; N.sort((a, b) => b.d - a.d); const v = G.nubV; N.forEach((n, i) => v.set(n, i * 7)); G.nub.sube(v); const u = usa('nube'); gl.uniform3fv(u.uDer, K.der); gl.uniform3fv(u.uArr, K.arr); gl.uniform1f(u.uA, ed.on ? 0.35 : 1); gl.bindVertexArray(G.nub.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N.length); }
  // (las flechas miden según lo lejos que está la cámara, para que se lean igual de cerca que de lejos; las que quedan pegadas a ella no se pintan)
  if (con('viento') && !ed.on && VI.length) { const F = [], l = Math.min(M.lado * 0.05, cam.d * 0.075); for (const x of VI) { x.p[2] = x.z + l * 0.45 / ex; x.no = Math.hypot(x.p[0] - K.ojo[0], x.p[1] - K.ojo[1], x.p[2] * ex - K.ojo[2]) < cam.d * 0.45; if (!x.no && x.v.kt >= 3) F.push(...CV().cielo3d.flecha(x.p, x.v.dir, l * (0.75 + Math.min(1, x.v.kt / 40) * 0.6), ex, x.v.kt >= 25 ? [1, 0.72, 0.25] : [0.45, 0.9, 1], 0.95)); } G.vie.sube(F); }
  if (con('viento') && !ed.on) { const u = usa('cara'); gl.uniform1f(u.uA, 1); gl.bindVertexArray(G.vie.vao); gl.drawArrays(gl.TRIANGLES, 0, G.vie.n); }
  lin(G.otr, ed.on ? 0.35 : 1, 0, G.otr.n, 0.00001); lin(G.ruta, ed.arr ? 0.35 : 1, 0, G.ruta.n, 0.00002); lin(G.postes, 1); if (G.rvfr.n && st.obj.includes('rvfr')) lin(G.rvfr, 1, 0, G.rvfr.n, 0.00003); if (ed.arr) lin(G.tmp, 1, 0, G.tmp.n, 0.00005); marca(); lin(G.marca, 1, 0, G.marca.n, 0.0001); gl.depthMask(true); gl.disable(gl.BLEND); if (yo) pintaAvion(K, yo.p, yo.az, 0, 0, [1, 0.66, 0.25]); if (!ed.on && !campo && P.s[sel] && !quien()?.mio) { const a = av || actitud(sel); pintaAvion(K, a.p, a.az, a.cab, a.ala, [1, 1, 1]); } chispas(K, usa, W, H, dpr); gl.bindVertexArray(null); rotula(K, b.width, b.height); pintaZoom();
}
// ---------- el chispazo al cruzar un espacio aéreo ----------
// dentro de qué espacios dibujados está cada avión; al cambiar, salta una chispa en el punto del cruce (pared, techo o suelo). Hay que salirse 20 ft para que cuente como fuera: volando justo en el límite no chisporrotea
let CH = []; const DON = new Map(), CHT = 700, quieto = matchMedia('(prefers-reduced-motion: reduce)');
const enBloque = (z, p, era) => { const E = CV().espacios, la = M.la + p[1] / NM / 60, lo = M.lo + p[0] / NM / 60 / Math.cos(M.la * D2R), it = z.it; if (!E.dentro(it, la, lo)) return false; const t = M.alt(la, lo) / FT, h = p[2] / FT, m = era ? 20 : 0; return (it.l[1] === 0 && !it.l[0] || h >= E.ftAt(it.l, t) - m) && h <= E.ftAt(it.u, t) + m; };
function cruza(quien, p) {
  const a = DON.get(quien), nuevo = {p: [...p], Z, en: new Set(), t: a?.Z === Z ? a.t : new Map()}; if (a && a.Z === Z && a.p.every((v, i) => v === p[i])) return;
  for (const z of Z) if (enBloque(z, p, a?.Z === Z && a.en.has(z))) nuevo.en.add(z); DON.set(quien, nuevo);
  if (!a || a.Z !== Z || Math.hypot(a.p[0] - p[0], a.p[1] - p[1]) > Math.max(2 * NM, P.D * NM * 0.03)) return;       // un salto (otra ruta, volver al principio) no es un cruce
  const ya = performance.now();
  for (const z of Z) { const en = nuevo.en.has(z); if (en === a.en.has(z)) continue; if (ya - (nuevo.t.get(z) ?? -1e9) < 3000) continue; nuevo.t.set(z, ya);
    let f = 0, g = 1; for (let i = 0; i < 12; i++) { const m = (f + g) / 2, q = a.p.map((v, j) => v + (p[j] - v) * m); if (enBloque(z, q, !en) === en) g = m; else f = m; }
    CH.push({p: a.p.map((v, j) => v + (p[j] - v) * g), c: z.c, t0: ya, s: Math.random() * 50, n: z.it.n, en}); CV().log?.('mapa', `chispazo: ${en ? 'entra en' : 'sale de'} ${z.it.n}`); }
  if (CH.length > 6) CH = CH.slice(-6);
}
function chispas(K, usa, W, H, dpr) {
  if (ed.on) { DON.clear(); CH = []; return; }
  if (yo) cruza('yo', yo.p); else DON.delete('yo'); const r = quien(); if (!r?.mio && P.s[sel]) cruza('ruta', r ? r.p : P.s[sel].p);
  const ya = performance.now(); CH = CH.filter(c => ya - c.t0 < CHT); if (!CH.length) return;
  const u = usa('chispa'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.uniform2f(u.uV, W, H); gl.uniform1f(u.uQ, quieto.matches ? 1 : 0); gl.bindVertexArray(G.nada);
  for (const c of CH) { gl.uniform3fv(u.uO, c.p); gl.uniform3fv(u.uC, c.c); gl.uniform1f(u.uT, (ya - c.t0) / CHT); gl.uniform1f(u.uS, c.s); gl.uniform1f(u.uR, 54 * dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); redibuja();
}
// ---------- el avión ----------
// av: dónde va mientras se recorre la ruta (entre dos muestras, sin saltos); parado, en el punto elegido
let av = null; const AVK = 0.15;
// de quién son los datos: del avión que recorre la ruta, del tuyo si lo estás siguiendo o (null) del punto de la ruta elegido con la barra
const quien = () => av || (sg?.dat && yo && !ed.on ? {p: yo.p, g: yo.g, th: yo.g / FT, mio: true} : null);
// az: hacia dónde apunta; cab: morro arriba, con la misma pendiente que se ve en la línea; ala: inclinación
function actitud(i) { const S = P.s, a = S[Math.max(0, i - 1)].p, b = S[Math.min(S.length - 1, i + 1)].p, h = Math.hypot(b[0] - a[0], b[1] - a[1]); return {p: S[i].p, az: h > 1 ? Math.atan2(b[0] - a[0], b[1] - a[1]) : 0, cab: h > 1 ? Math.max(-0.3, Math.min(0.3, Math.atan2((b[2] - a[2]) * ex, h))) : 0, ala: 0}; }
function pintaAvion(K, p, az, cab, ala, tono) {
  const s = Math.sin(az), c = Math.cos(az), sc = Math.sin(cab), cc = Math.cos(cab), sa = Math.sin(ala), ca = Math.cos(ala), d = [s * cc, c * cc, sc], r0 = [c, -s, 0], u0 = cruz(r0, d), r = [0, 1, 2].map(i => r0[i] * ca - u0[i] * sa), u = [0, 1, 2].map(i => u0[i] * ca + r0[i] * sa);
  const U = G.p.avion.u; gl.useProgram(G.p.avion.p); gl.uniformMatrix4fv(U.uM, false, K.VP); gl.uniformMatrix3fv(U.uR, false, [...r, ...d, ...u]); gl.uniform3f(U.uO, p[0], p[1], p[2] * ex); gl.uniform1f(U.uE, Math.max(1, cam.d * AVK / 9.45)); gl.uniform3fv(U.uOjo, K.ojo); gl.uniform3fv(U.uT, tono); gl.bindVertexArray(G.avi.vao); gl.drawArrays(gl.TRIANGLES, 0, G.avi.n);
}

// ---------- la previsión: nubes, lluvia y viento ----------
// Cada sitio, con el cielo previsto para la hora a la que pasas más cerca de él: lo mismo que enseña el perfil vertical
let NB = [], VI = [], met = null; const con = k => st.met.includes(k), MET = {nubes: 'Nubes', lluvia: 'Lluvia', viento: 'Viento'};
const horas = () => { if (campo) return [CV().ahora()]; if (op3) return P.s.map(s => s.ms); const tw = CV().ruta.times?.() || [], w = P.wp; return P.s.map(s => { const t = tw[s.leg]; return t ? t[0] + (t[1] - t[0]) * Math.max(0, Math.min(1, (s.d - w[s.leg]) / Math.max(0.01, w[s.leg + 1] - w[s.leg]))) : null; }); };
function cielo() {
  const V = CV().vientos, D = CV().cielo3d, T = horas(), movil = innerWidth < 700, S = P.s.filter((_, i) => i % Math.max(1, Math.round(P.s.length / 90)) === 0).map(s => [s.p[0], s.p[1], T[P.s.indexOf(s)]]).filter(s => s[2]), C = V.cielo(), memo = new Map(); let hay = 0, tot = 0;
  const aire = (x, y) => { const k = `${Math.round(x)},${Math.round(y)}`; if (memo.has(k)) return memo.get(k); let b = 1e18, t = 0; for (const s of S) { const d = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (d < b) { b = d; t = s[2]; } } const la = M.la + y / NM / 60, lo = M.lo + x / NM / 60 / Math.cos(M.la * D2R), c = t ? C(la, lo, t) : null; tot++; if (c) { hay++; c.suelo = M.alt(la, lo); } memo.set(k, c); return c; };
  const n = D.nubes(M, aire, movil ? 22 : 30); NB = []; for (let i = 0; i < n.length; i += 7) NB.push(n.slice(i, i + 7)); G.nubV = new Float32Array(n.length); const L = D.lluvia(M, aire, movil ? 16 : 22); G.llu.sube(L.L);
  // el viento, a la altitud de la ruta, en unos cuantos puntos repartidos
  VI = []; if (campo) { const v = V.punto(campo.lat, campo.lon, T[0], null), p = P.s[0].p, h = (PIS[0]?.h ?? 0) * D2R, e = 500; if (v) VI.push({v: {...v, dir: v.dir ?? 0}, p: [p[0] - Math.cos(h) * e, p[1] + Math.sin(h) * e, p[2] + 90], z: p[2] + 90}); } else {
  const m = Math.max(3, Math.min(movil ? 6 : 10, Math.round(P.D / 9))), w = P.wp; for (let k = 0; k < m; k++) { const d = P.D * (k + 0.5) / m, i = P.s.reduce((b, s, j) => Math.abs(s.d - d) < Math.abs(P.s[b].d - d) ? j : b, 0), s = P.s[i], v = op3 ? V.punto(s.lat, s.lon, T[i], s.alt) : V.en(s.leg, (s.d - w[s.leg]) / Math.max(0.01, w[s.leg + 1] - w[s.leg]), T[i], s.alt); if (!v) continue; VI.push({v, p: [...s.p], z: s.p[2]}); } }
  met = {hay: tot ? hay / tot : 0, vi: VI.length, llu: L.n, t: T.filter(Boolean)}; etiquetas(); redibuja();
}
async function prevision(mia) {
  const V = CV().vientos; met = null; NB = []; VI = []; G.llu.sube([]); G.vie.sube([]); if (!st.met.length) return pintaMet(); pintaMet('Cargando la previsión…'); V.ensure(); for (let i = 0; i < 40 && (V.busy || i < 4 && !(campo ? V.punto(campo.lat, campo.lon, horas()[0], null) : op3 ? V.punto(P.s[0].lat, P.s[0].lon, horas()[0], P.s[0].alt) : V.en(0, 0.5, horas()[0], P.s[0].alt))); i++) { await new Promise(r => setTimeout(r, 300)); if (mia !== vez) return; }
  const T = horas().filter(Boolean); if (!T.length) return pintaMet('La ruta no tiene hora: no se puede saber la previsión.'); cielo();
  const nx = Math.max(2, Math.min(6, Math.round(M.W / NM / 15) + 1)), ny = Math.max(2, Math.min(6, Math.round(M.H / NM / 15) + 1)), pts = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pts.push({lat: M.B.s + (M.B.n - M.B.s) * (j + 0.5) / ny, lon: M.B.o + (M.B.e - M.B.o) * (i + 0.5) / nx});
  const ok = await V.zona(pts, Math.min(...T), Math.max(...T)); if (mia !== vez) return; cielo(); pintaMet(met.hay < 0.05 && !met.vi ? `No hay previsión: ${V.estado() || 'no llega a la hora de la ruta (solo hay 7 días)'}.` : `${ok ? '' : `Solo cerca ${campo ? 'del campo' : 'de la ruta'}: el resto no se ha podido cargar. `}${campo ? 'Ahora' : 'A la hora a la que pasas por cada sitio'} (${[...new Set([Math.min(...T), Math.max(...T)])].map(t => CV().fmtHora?.(t) || new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'})).join(' a ')}).${con('nubes') && !NB.length ? ' Sin nubes hasta la altura de la maqueta.' : ''}${con('lluvia') && !met.llu ? ' Sin lluvia.' : ''}`, met.hay < 0.05 && !met.vi);
}
function pintaMet(t, mal) { const e = dlg.querySelector('.r3met'); e.textContent = t || ''; e.classList.toggle('mal', !!mal); if (mal && !(campo?.zona && performance.now() - malT < 120000)) { malT = performance.now(); di(t, 6000); } }      // (en el mapa en 3D se pide cada vez que se cambia de zona: el fallo se dice una vez cada dos minutos, y en Capas está siempre)
function marca() { const J = [], l = cam.d * 0.009, X = (p, h, g, c, k) => { vara(J, p[0], p[1], g, h, c, 0.9, 2); if (!k) return; const e = h * 1, r = l * k; J.push(p[0] - r, p[1], e, p[0] + r, p[1], e, ...c, 1, 4, p[0], p[1] - r, e, p[0], p[1] + r, e, ...c, 1, 4); }; const s = P.s[sel], v = ed.on ? null : quien(); if (s && !v?.mio && !campo) { const p = v ? v.p : s.p; X(p, p[2], v ? v.g : s.g, [1, 1, 1], ed.on ? 0.9 : 0); } if (yo) X(yo.p, yo.p[2], yo.g, [1, 0.62, 0.1], 0); G.marca.sube(J); }
const pantalla = (K, w, h, p) => { const v = K.VP, x = p[0], y = p[1], z = p[2] * ex, W = v[3] * x + v[7] * y + v[11] * z + v[15]; if (W <= 0) return null; return [(0.5 + (v[0] * x + v[4] * y + v[8] * z + v[12]) / W / 2) * w, (0.5 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / W / 2) * h, W]; };
// ---------- los rótulos ----------
let malT = -1e9, ET = [], rvS = 0;      // rvS: el número de la revisión que se está mirando
function etiquetas() {
  const c = dlg.querySelector('.r3rot'); c.replaceChildren(); ET = []; const pon = (k, t, p, o = {}) => { const e = document.createElement('span'); e.className = k; e.innerHTML = t; if (o.col) e.style.setProperty('--c', o.col); c.append(e); ET.push({e, p, pr: o.pr ?? 1, dy: o.dy ?? 0}); };
  for (const r of PIS) for (const c of r.cab) pon('r3cbz', c.t, c.p, {pr: 0.2, dy: -13});
  const U = P.pts.length - 1; P.pts.forEach((p, i) => { if (campo?.zona || campo && PIS.some(r => r.cab.length) || ed.on && i && i < U) return; pon('r3p', `<b>${esc(p.icao && !p.usr ? p.icao : p.usr ? `P${i + 1}` : String(p.n || '').replace(/^(Aeródromo|Aeropuerto|Campo de vuelo|Base Aérea|Helipuerto) (de |del )?/i, ''))}</b>${i && i < P.pts.length - 1 ? ` ${ft(Math.round(p.q.alt / 10) * 10)} ft` : ''}`, p.q.p, {pr: i && i < U ? 0.5 : 0, dy: ed.on ? -31 : -16}); ET.at(-1).wp = CV().byId?.[p.id]; });
  // los puntos del perfil que no son de la ruta (fin de subida, inicio de bajada, lo más alto): un rombo en su sitio y el rótulo al lado, donde quepa
  for (const h of P.hitos || []) { const p = [...M.loc(h.lat, h.lon), h.alt * FT], a = `${ft(Math.round(h.alt / 10) * 10)} ft`; pon('r3d', '', p, {pr: 0}); ET.at(-1).punto = true; pon('r3k', `<i>${h.n} </i><b>${a}</b>`, p, {pr: 0.4, dy: -16}); Object.assign(ET.at(-1), {dys: [-16, -37, 19, 40, -58], an2: {}}); }
  for (const z of [...Z].sort((a, b) => b.it._r3 - a.it._r3).slice(0, innerWidth < 700 ? 7 : 14)) pon(`r3z${z.it._r3 ? ' si' : ''}`, `${esc(z.it.n.length > 22 ? z.it.n.slice(0, 21) + '…' : z.it.n)}${z.it.c ? ` ${z.it.c}` : ''}`, [z.cx, z.cy, Math.max(...z.R.flat().map(p => p[3]))], {col: CV().espacios.groups[z.it.g].color, pr: z.it._r3 ? 2 : 3});
  if (campo?.zona && nivel() < 3) for (const [t, la, lo] of elegidos().map(k => PN[k])) if (dentroB({lat: la, lon: lo}, M.B)) pon('r3pa', t, [...M.loc(la, lo), M.alt(la, lo)], {pr: 0});
  if (campo?.zona) { pon('r3c', 'N', [0, 0, 0], {pr: 0}); ET.at(-1).norte = true; }
  const {W, H} = M; if (!campo?.zona) for (const [t, x, y] of [['N', 0, H / 2], ['S', 0, -H / 2], ['E', W / 2, 0], ['O', -W / 2, 0]]) pon('r3c', t, [x * 1.05, y * 1.05, M.base], {pr: 0});
  for (const h of M.reglas) pon('r3h', `${ft(h)} ft`, null, {pr: 4}), ET.at(-1).h = h;
  if (con('viento') && !ed.on) for (const x of VI) { pon('r3w', x.v.vrb ? `variable <b>${x.v.kt}</b> kt` : `${String(x.v.dir).padStart(3, '0')}° <b>${x.v.kt}</b> kt`, x.p, {pr: 3.5, dy: -15}); ET.at(-1).vi = x; }
  // en la raya que baja del avión: la altitud que lleva y lo que hay hasta el suelo; va cambiando mientras vuela
  if (!ed.on && !campo) { pon('r3al', '<b></b><small></small><ul></ul>', null, {pr: -1}); ET.at(-1).raya = true; }
  for (const o of OBJ) { if (ed.on && CV().byId[o.id]) continue; pon('r3o', o.ic, o.p, {pr: o.pr}); const t = ET.at(-1); t.obj = o; const e = document.createElement('span'); e.className = 'r3ot'; e.innerHTML = o.t; c.append(e); t.e2 = e; }
  // lo que ha visto la revisión de la ruta (revisaruta.js), con su número, colgado del punto de la ruta al que se refiere
  if (st.otras !== false && (!campo || campo.zona)) for (const o of OT) if (o.p && !o.lejos) pon('r3op', o.n, o.p, {pr: 0.3, dy: -15, col: `rgb(${o.c.map(v => Math.round(v * 255)).join()})`});
  if (!ed.on && !campo && !op3 && st.revi) for (const r of CV().revisaRuta?.puntos || []) for (const d of r.at) { const s = P.s.reduce((m, q) => Math.abs(q.d - d) < Math.abs(m.d - d) ? q : m, P.s[0]); pon(`r3re ${r.c}${r.i === rvS ? ' on' : ''}`, String(r.i), s.p, {pr: -0.5 + r.i / 1000}); Object.assign(ET.at(-1), {rv: r, sm: P.s.indexOf(s)}); }
  if (yo) { pon('r3y', 'Tú', yo.p, {pr: 0, dy: -24}); ET.at(-1).yo = true; }
}
// los espacios aéreos en los que está el avión en ese punto, a su altitud: primero en los que no se entra o hay que pedir permiso. Aunque en la maqueta estén apagados
const ORDZ = ['p', 'r', 'tsa', 'd', 'ctr', 'tma'], dentroDe = s => (s.sp || []).filter(x => s.alt >= x.lo - 1 && s.alt < x.hi).map(x => x.it).sort((a, b) => (ORDZ.indexOf(a.g) + 99) % 99 - (ORDZ.indexOf(b.g) + 99) % 99);
// p: el sitio en la maqueta. Primero, en los que está; después, los que tiene debajo hasta el suelo, de arriba abajo: son los colores de la raya que baja del avión
function htmlEsp(s, p) {
  const E = CV().espacios, la = M.la + p[1] / NM / 60, lo = M.lo + p[0] / NM / 60 / Math.cos(M.la * D2R), t = M.alt(la, lo) / FT, T = [...(s.sp || [])]; for (const z of Z) if (!T.some(x => x.it === z.it) && E.dentro(z.it, la, lo)) T.push({it: z.it, lo: z.it.l[1] === 0 && !z.it.l[0] ? -1e9 : E.ftAt(z.it.l, t), hi: E.ftAt(z.it.u, t)});
  const L = dentroDe({...s, sp: T}), G = E?.groups || {}, n = L.length > 3 ? 2 : 3, D = T.filter(x => GR[x.it.g] && x.hi <= s.alt && x.hi > t + 50 && !L.includes(x.it)).sort((a, b) => b.hi - a.hi).filter((x, i, A) => A.findIndex(y => y.it.n === x.it.n) === i);
  const bajo = D.slice(0, 2).map(x => `<li class="ab" style="--c:${G[x.it.g]?.color || '#94a3b8'}">Debajo: ${esc(x.it.n.length > 18 ? x.it.n.slice(0, 17) + '…' : x.it.n)}${x.it.c ? ` <b>${esc(x.it.c)}</b>` : ''}, hasta ${ft10(x.hi)} ft</li>`).join('') + (D.length > 2 ? `<li class="ab">y ${D.length - 2} más debajo</li>` : '');
  return L.slice(0, n).map(z => { const f = (z.f?.[0] || '').match(/\d{3}[.,]\d{1,3}/)?.[0]?.replace('.', ','); return `<li style="--c:${G[z.g]?.color || '#94a3b8'}">${esc(z.n.length > 20 ? z.n.slice(0, 19) + '…' : z.n)}${z.c ? ` <b>${esc(z.c)}</b>` : ''}${f ? ` · ${f}` : ''}</li>`; }).join('') + (L.length > n ? `<li>y ${L.length - n} más</li>` : '') + bajo;
}
// la etiqueta de la raya: a su lado, a media altura; al otro lado si no cabe, y nunca encima del avión
// lo que hay encima de la maqueta (mandos, zoom, puntos de vista, ficha del espacio tocado…), para no poner el cartel debajo
function mandos(w, h) {
  const r = cv.getBoundingClientRect(); if (!r.width) return []; const e = w / r.width;
  return [...dlg.querySelectorAll('.r3es > :is(.r3ej,.r3man,.r3zo,.r3sg,.r3ops,.r3inf,.r3capas)')].filter(q => q.offsetWidth).map(q => { const b = q.getBoundingClientRect(); return {x0: (b.left - r.left) * e, x1: (b.right - r.left) * e, y0: (b.top - r.top) * e, y1: (b.bottom - r.top) * e}; });
}
function ponRaya(t, K, w, h, O) {
  const s = P.s[sel], v = quien(), p = v ? v.p : s?.p, g = v ? v.g : s?.g, a = p && pantalla(K, w, h, p), b = p && pantalla(K, w, h, [p[0], p[1], g]); if (!a || !b || a[0] < 0 || a[0] > w || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > h) { t.e.style.visibility = 'hidden'; return; }
  const al = v ? p[2] / FT : s.alt, m = Math.max(0, v ? al - v.th : s.alt - s.th), ex = s.d < 3 || s.d > P.D - 3, k = `${ft10(al)}|${ft10(m)}|${sel}|${!!v?.mio}`;
  if (t.k !== k) { t.k = k; const [B, S, Z] = t.e.children, hz = htmlEsp(v?.mio ? {alt: al, sp: sg.lejos ? [] : s.sp} : s, p); B.textContent = `${ft10(al)} ft`; S.textContent = `${ft10(m)} sobre el suelo`; S.className = ex ? '' : m < 500 ? 'mal' : m < 1000 ? 'reg' : ''; { const [, pa, ps] = dlg.querySelector('.r3dat').children; if (ps) { pa.textContent = `${ft10(al)} ft`; ps.textContent = `${ft10(m)} ft sobre el suelo`; ps.className = S.className; } }      /* (el pie, con la misma cuenta) */ if (t.hz !== hz) { t.hz = hz; Z.innerHTML = hz; Z.hidden = !hz; t.l = 0; } if (t.l !== B.textContent.length + S.textContent.length) { t.l = B.textContent.length + S.textContent.length; t.n = t.e.offsetWidth; t.a = t.e.offsetHeight; } }
  // junto a la raya, por debajo del avión, sin taparse con los mandos: si ahí no cabe, sube, baja o cambia de lado (cambiar cuesta, para que no salte de un fotograma a otro)
  const lim = v => Math.max(t.a / 2 + 4, Math.min(h - t.a / 2 - 4, v)), y0 = lim(Math.max((a[1] + b[1]) / 2, a[1] + t.a / 2 + 26)), OB3 = mandos(w, h); let mejor = null;
  for (const y of [y0, ...OB3.flatMap(o => [lim(o.y0 - t.a / 2 - 6), lim(o.y1 + t.a / 2 + 6)])]) for (const iz of [!!t.izq, !t.izq]) {
    const f = Math.abs(b[1] - a[1]) > 1 ? Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1]))) : 0, x0 = a[0] + (b[0] - a[0]) * f, sep = y - t.a / 2 < a[1] + 22 && y + t.a / 2 > a[1] - 22 ? 44 : 10, xq = x0 + (iz ? -1 : 1) * (t.n / 2 + sep), x = Math.max(t.n / 2 + 4, Math.min(w - t.n / 2 - 4, xq));
    let c = Math.abs(y - y0) + Math.abs(x - xq) * 3 + (iz === !!t.izq ? 0 : 60); for (const o of OB3) { const ax = Math.min(x + t.n / 2, o.x1) - Math.max(x - t.n / 2, o.x0), ay = Math.min(y + t.a / 2, o.y1) - Math.max(y - t.a / 2, o.y0); if (ax > 0 && ay > 0) c += 400 + ax * ay / 10; }
    if (!mejor || c < mejor.c) mejor = {c, x, y, iz};
  }
  const {x, y} = mejor; t.izq = mejor.iz;
  t.e.style.visibility = ''; t.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; for (let d = 0; d <= 4; d++) O.push([x, y + (d / 4 - 0.5) * Math.max(0, t.a - 14), t.n]);
}
function rotula(K, w, h) {
  const O = ed.on ? manijas(K, w, h).map(([x, y, r]) => [x, y, r * 2]) : [], {W, H} = M; // la escala, en la esquina que queda más a la izquierda
  const esq = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({a, b, s: pantalla(K, w, h, [a * W / 2, b * H / 2, M.base])})).filter(x => x.s).sort((x, y) => x.s[0] - y.s[0])[0];
  const OI = [], sep = nivel() === 1 ? 34 : 15;
  for (const t of [...ET].sort((a, b) => a.pr - b.pr)) { if (t.raya) { ponRaya(t, K, w, h, O); continue; } if (t.norte) { const g = Math.min(cam.az, 360 - cam.az); if (g < 8 || cam.d > dMax() * 0.9) { t.e.style.visibility = 'hidden'; continue; } const y = cam.t[1] + cam.d * 0.3, la = M.la + y / NM / 60; t.p = [cam.t[0], y, M.alt(la, miraA().lon)]; }
    if (t.obj) {       // el símbolo, en su sitio (si no pisa a otro); el nombre, al lado, donde quepa
      const s = pantalla(K, w, h, t.p), ve = s && s[0] > 6 && s[0] < w - 6 && s[1] > 6 && s[1] < h - 6 && !OI.some(o => Math.abs(o[0] - s[0]) < sep && Math.abs(o[1] - s[1]) < sep) && !tapado(K, t.p); t.s = ve ? s : null; t.e.style.visibility = ve ? '' : 'hidden'; let ok = null;
      if (ve) { OI.push(s); t.e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-50%)`; const n = t.an ||= t.e2.offsetWidth || 40; for (const [x, y] of [[s[0], s[1] + 17], [s[0], s[1] - 18], [s[0] + n / 2 + 11, s[1]], [s[0] - n / 2 - 11, s[1]]]) if (x > n / 2 + 3 && x < w - n / 2 - 3 && y > 10 && y < h - 10 && !O.some(o => Math.abs(o[0] - x) < (o[2] + n) / 2 + 2 && Math.abs(o[1] - y) < 17)) { ok = [x, y, n]; break; } }
      t.e2.style.visibility = ok ? '' : 'hidden'; if (ok) { O.push(ok); t.e2.style.transform = `translate(${ok[0].toFixed(1)}px,${ok[1].toFixed(1)}px) translate(-50%,-50%)`; } continue; } const p = t.h != null ? esq && [esq.a * W / 2, esq.b * H / 2, t.h * FT] : t.yo ? yo?.p : t.p, s = p && pantalla(K, w, h, p); if (!s || s[0] < 4 || s[0] > w - 4 || s[1] < 8 || s[1] > h - 4 || t.vi?.no || t.h != null && Math.abs(cam.el) > 72) { t.s = null; t.e.style.visibility = 'hidden'; continue; }
    if (t.punto) { t.e.style.visibility = ''; t.e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-50%) rotate(45deg)`; continue; }
    if (t.rv) {       // un número de la revisión: colgado del punto o, si hay varios en el mismo sitio, en fila. No se quita nunca
      const Q = []; for (let f = 0; f < 4; f++) for (const x of [0, 1, -1, 2, -2]) Q.push([s[0] + x * 23, s[1] + 20 + f * 23]); const q = Q.find(([x, y]) => x > 12 && x < w - 12 && y > 12 && y < h - 12 && !O.some(o => Math.abs(o[0] - x) < (o[2] + 22) / 2 && Math.abs(o[1] - y) < 21)) || [Math.max(12, Math.min(w - 12, s[0])), Math.min(h - 12, s[1] + 20)];
      O.push([...q, 22]); t.s = q; t.e.style.visibility = ''; t.e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`; continue;
    }
    if (t.dys) {       // busca sitio: entero o, si no cabe, solo la altitud
      let ok = null; for (const c of [false, true]) { t.e.classList.toggle('corto', c); const n = t.an2[c] ||= t.e.offsetWidth || 60, X = Math.max(n / 2 + 4, Math.min(w - n / 2 - 4, s[0])); for (const dy of t.dys) if (s[1] + dy > 10 && s[1] + dy < h - 10 && !O.some(o => Math.abs(o[0] - X) < (o[2] + n) / 2 + 2 && Math.abs(o[1] - s[1] - dy) < 20)) { ok = [X, s[1] + dy, n]; break; } if (ok) break; }
      t.e.style.visibility = ok ? '' : 'hidden'; if (ok) { O.push(ok); t.e.style.transform = `translate(${ok[0].toFixed(1)}px,${ok[1].toFixed(1)}px) translate(-50%,-50%)`; } continue;
    }
    const an = t.an ||= t.e.offsetWidth || 40, al = 20, y = s[1] + t.dy; const X = Math.max(an / 2 + 4, Math.min(w - an / 2 - 4, s[0])); if (O.some(o => Math.abs(o[0] - X) < (o[2] + an) / 2 + 2 && Math.abs(o[1] - y) < al)) { t.e.style.visibility = 'hidden'; continue; } O.push([X, y, an]); t.e.style.visibility = ''; t.e.style.transform = `translate(${X.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; }
}

// ---------- mover la cámara ----------
const lim = () => { cam.el = Math.max(-89.9, Math.min(89.9, cam.el)); cam.az = (cam.az % 360 + 360) % 360; if (campo?.zona && FON) return limZ(); cam.d = Math.max(M.lado * 0.04, Math.min(M.lado * 5, cam.d)); const x = M.W * 0.75, y = M.H * 0.75; cam.t[0] = Math.max(-x, Math.min(x, cam.t[0])); cam.t[1] = Math.max(-y, Math.min(y, cam.t[1])); };
const gira = (dx, dy) => { cam.az -= dx * 0.35; cam.el += dy * 0.3; if (sg) { sg.lado -= dx * 0.35; sg.el = Math.max(-20, Math.min(89, sg.el + dy * 0.3)); sg.norte = false; } if (play && VL) { VL.lado -= dx * 0.35; VL.el = Math.max(-20, Math.min(89, VL.el + dy * 0.3)); } anima(null); lim(); redibuja(); };
const mueve = (dx, dy) => { if (sg && yo) return; const K = vista(), h = cv.clientHeight, e = 2 * cam.d / (K.ky * h), s = Math.sin(cam.el * D2R), sue = Math.abs(cam.el) >= 20, a = cam.az * D2R, F = [Math.sin(a) / s, Math.cos(a) / s, 0]; for (let i = 0; i < 3; i++) cam.t[i] += (-K.der[i] * dx + (sue ? F : K.arr)[i] * dy) * e / (i || !(campo?.zona && M.fon) ? 1 : estira()); anima(null); lim(); redibuja(); };
const acerca = f => { cam.d *= f; if (play && VL) VL.d = Math.max(M.lado * 0.04, Math.min(M.lado * 3, VL.d * f)); anima(null); lim(); redibuja(); };
let an = null; const anima = q => { cancelAnimationFrame(an); an = null; if (!q) return; const a = {...cam, t: [...cam.t]}, t0 = performance.now(), da = ((q.az - a.az + 540) % 360) - 180, T = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 450; const paso = t => { const f = Math.min(1, (t - t0) / T), s = f * f * (3 - 2 * f); cam.az = a.az + da * s; cam.el = a.el + (q.el - a.el) * s; cam.d = a.d * (q.d / a.d) ** s; cam.t = a.t.map((v, i) => v + (q.t[i] - v) * s); redibuja(); an = f < 1 ? requestAnimationFrame(paso) : (lim(), null); }; an = requestAnimationFrame(paso); };
function pose(k) {
  if (campo?.zona) return {planta: {az: 0, el: 89.9}, lado: {az: cam.az, el: 8}, tres: {az: 0, el: elDe()}}[k];      // (el mapa en 3D: con el norte arriba, como el plano)
  const a = P.s[0].p, b = P.s.at(-1).p, r = Math.hypot(b[0] - a[0], b[1] - a[1]) < M.lado * 0.15 ? 90 : Math.atan2(b[0] - a[0], b[1] - a[1]) / D2R, l = M.lado, zc = (M.z0 + (M.z1 - M.z0) * 0.5) * ex, t = [0, 0, zc]; let q = ((r - 90) % 360 + 360) % 360; if (q > 90 && q < 270) q = (q + 180) % 360;       // de lado, mirando hacia el norte: así la derecha sigue siendo el este
  if (campo && k === 'detras') { const h = enUso()?.hdg ?? PIS[0]?.h ?? 0; const t = P.s[0].p, q = [t[0], t[1], t[2] + 30]; return {az: h, el: porEncima(q, h, 9), d: cam.d, t: [t[0], t[1], t[2] * ex]}; }
  if (campo && k === 'lado') return {az: ((PIS[0]?.h ?? 0) + 270) % 360, el: 10, d: cam.d, t: [...cam.t]};
  return encaja({planta: {az: 0, el: 89.9, d: l * 1.5, t}, lado: {az: q, el: 6, d: l * 1.35, t}, detras: {az: (r + 360) % 360, el: 24, d: l * 1.25, t}, tres: {az: cv.clientWidth < cv.clientHeight * 0.8 && Math.max(M.W, M.H) > Math.min(M.W, M.H) * 1.25 ? (r + 378) % 360 : (q + 20) % 360, el: 33, d: l * 1.5, t}}[k]);       // (en vertical se mira a lo largo: si no, queda una tira)
}
// se acerca lo justo para que quepa la maqueta entera, y la centra en el hueco que dejan los botones
function encaja(q, E0, k = 0.92) {
  const c0 = cam, W = cv.clientWidth || 1, H = cv.clientHeight || 1, {W: X, H: Y} = M, lo = M.z0, hi = Math.min(M.tope, M.z1 + (M.tope - M.z1) * 0.4), E = E0 || [lo, hi].flatMap(z => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * X / 2, b * Y / 2, z])), ab = Math.min(70, H * 0.2), as = cv.width / cv.height; if (cv.width !== W && Math.abs(as - W / H) > 0.02) { cv.width = W; cv.height = H; }
  cam = {...q, t: [...q.t]}; for (let i = 0; i < 9; i++) { const K = vista(), S = E.map(p => pantalla(K, W, H, p)); if (S.some(s => !s)) { cam.d *= 1.5; continue; } const x0 = Math.min(...S.map(s => s[0])), x1 = Math.max(...S.map(s => s[0])), y0 = Math.min(...S.map(s => s[1])), y1 = Math.max(...S.map(s => s[1])), f = Math.max((x1 - x0) / (W * k), (y1 - y0) / ((H - ab) * k), E0 ? M.lado * 0.12 / cam.d : 0), e = 2 * cam.d / (K.ky * H), dx = (x0 + x1) / 2 - W / 2, dy = (y0 + y1) / 2 - (H - ab) / 2; for (let j = 0; j < 3; j++) cam.t[j] += (K.der[j] * dx - K.arr[j] * dy) * e; cam.d *= f; }
  const r = pivote(cam); cam = c0; return r;
}
// lo que está en el centro de la pantalla, a la altura de la ruta, es el centro de giro y de zoom: la imagen es la misma, pero al girar o acercar no se escapa ni se acaba mirando bajo tierra
const zRuta = () => P.s.reduce((a, s) => a + s.p[2], 0) / P.s.length;
function pivote(c) {
  if (Math.abs(c.el) < 12) return c; const a = c.az * D2R, e = c.el * D2R, f = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)], s = (zRuta() - c.t[2]) / f[2];
  return c.d + s > 0 ? {...c, t: c.t.map((v, i) => v + f[i] * s), d: c.d + s} : c;
}
// cuánto se exagera la altura si no se ha elegido: que el relieve se vea, sea la ruta de 20 NM o de 300
const EXS = [1, 3, 6, 12], exAuto = () => { const v = M.lado * 0.13 / (M.tope - M.z0); return EXS.reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a); };
function gestos() {
  const D = new Map(); let mov = 0, dist = 0, ang = 0; const dos = () => { const [a, b] = [...D.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), g: Math.atan2(b.y - a.y, b.x - a.x)}; }; let u = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); D.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (D.size === 1) mov = 0; if (D.size === 2) { u = dos(); mov = 99; } cv.focus({preventScroll: true}); });
  cv.addEventListener('pointermove', e => { const p = D.get(e.pointerId); if (!p || !M) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; mov += Math.abs(dx) + Math.abs(dy); if (D.size === 2) { const v = dos(); mueve(v.x - u.x, v.y - u.y); if (v.d > 20 && u.d > 20) acerca(u.d / v.d); let g = v.g - u.g; if (Math.abs(g) < 1) { cam.az += g / D2R; if (sg) { sg.lado += g / D2R; sg.norte = false; } lim(); } u = v; return; } if (D.size > 2) return; const pan = modoP === 'mueve' && !sg; if (pan !== !!(e.buttons & 6 || e.shiftKey || e.ctrlKey)) mueve(dx, dy); else gira(dx, dy); });      // (con «Mover» elegido, arrastrar mueve y el botón derecho o Mayús gira: al revés que con «Girar»)
  const fin = e => { if (D.delete(e.pointerId) && e.type === 'pointerup' && !D.size && mov < 7) elige(e); if (D.size === 2) u = dos(); }; cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin); cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); if (M) acerca(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); }, {passive: false});
  cv.addEventListener('keydown', e => { if (!M) return; const k = {ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, 14], ArrowDown: [0, -14]}[e.key]; if (k) { e.preventDefault(); e.shiftKey ? mueve(-k[0] * 2, k[1] * 2) : gira(...k); } if (e.key === '+') acerca(0.85); if (e.key === '-') acerca(1.18); });
}
// tocar: qué espacio hay ahí, o qué altura tiene el suelo
// un punto de la revisión: su texto, y la raya de la ruta en ese sitio. La cámara no se mueve
function miraRv(n, t, cola = '') {
  const L = ET.filter(x => x.rv?.i === n), e = t || L[0]; if (!e) return; rvS = n; for (const x of ET) if (x.rv) x.e.classList.toggle('on', x.rv.i === n); toca = null; const i = dlg.querySelector('.r3inf');
  i.innerHTML = `<b class="r3re ${e.rv.c}">${n}</b><span><b>${esc(e.rv.g)}</b><br>${esc(e.rv.t)}${L.length > 1 ? `<br><small>Está en ${L.length} sitios.</small>` : ''}${cola ? `<br><small>${esc(cola)}</small>` : ''}</span>`; i.hidden = false; if (!sg && !play) punto(e.sm); redibuja();
}
function elige(e) {
  if (!M?.K) return; const r = cv.getBoundingClientRect(), rx = e.clientX - r.left, ry = e.clientY - r.top; if (yo && !ed.on && cam.el > 80) { const s = pantalla(M.K, r.width, r.height, yo.p); if (s && Math.hypot(s[0] - rx, s[1] - ry) < 28) return otraOri(); }
  const rv = ET.filter(t => t.rv && t.s && Math.hypot(t.s[0] - rx, t.s[1] - ry) < 19).sort((a, b) => Math.hypot(a.s[0] - rx, a.s[1] - ry) - Math.hypot(b.s[0] - rx, b.s[1] - ry))[0]; if (rv) return miraRv(rv.rv.i, rv);
  if (rvS) { rvS = 0; for (const t of ET) if (t.rv) t.e.classList.remove('on'); }
  const K = vista(), x = ((e.clientX - r.left) / r.width * 2 - 1) / K.kx, y = (1 - (e.clientY - r.top) / r.height * 2) / K.ky, d = uni([0, 1, 2].map(i => K.f[i] + K.der[i] * x + K.arr[i] * y)), D0 = cam.d + M.lado * 2.5, es = campo?.zona && M.fon ? estira() : 1, N = 1400; let hz = null, hs = null;
  const den = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  const zz = Z.flatMap(z => z.R.map(q => ({z, q, a: Math.min(...q.map(p => p[2])), b: Math.max(...q.map(p => p[3]))})));
  for (let i = 1; i <= N && !hs; i++) { const l = D0 * i / N, p = [0, 1, 2].map(j => K.ojo[j] + d[j] * l / (j ? 1 : es)); p[2] /= ex; if (fueraM(p[0], p[1])) continue; if (!hz) { const h = zz.find(q => p[2] >= q.a && p[2] <= q.b && den(p, q.q)); if (h) hz = h.z.it; } const la = M.la + p[1] / NM / 60, lo = M.lo + p[0] / NM / 60 / Math.cos(M.la * D2R); if (p[2] <= M.alt(la, lo) && p[2] > (M.fon ? -1e5 : M.base)) hs = {la, lo, h: M.alt(la, lo)}; }
  const i = dlg.querySelector('.r3inf'), oh = objetoEn(e.clientX - r.left, e.clientY - r.top, r.width, r.height); if (oh) { toca = null; i.innerHTML = `<span>${oh}</span>`; i.hidden = false; return redibuja(); } toca = hz && toca !== hz ? hz : null;
  if (toca) { const g = CV().espacios.groups[toca.g]; i.innerHTML = `<i style="background:${g.color}"></i><span><b>${esc(toca.n)}</b>${toca.c ? ` · clase ${esc(toca.c)}` : ''}<br>${esc(toca.lo)} a ${esc(toca.hi)}${toca.f?.length ? ` · ${esc(toca.f.join(', ').replace(/(\d{3})\.(\d{1,3})/g, '$1,$2'))}` : ''}${toca._r3 ? '<br><b class="si">La ruta pasa por dentro</b>' : ''}</span>`; i.hidden = false; }
  else if (hs) { i.innerHTML = `<span>Suelo a <b>${ft10(hs.h / FT)} ft</b> (${ft(hs.h)} m)</span>`; i.hidden = false; } else i.hidden = true; redibuja();
}

// ---------- editar la ruta ----------
// sel: {p: i} un punto, {t: i} un tramo o {c: campo} un campo del mapa. n: cuántos cambios se pueden deshacer. arr: lo que se está arrastrando. Cada cambio se guarda en la ruta de
// verdad al soltar (es la misma del mapa y del simulador)
let ed = {on: false, sel: null, n: 0, arr: null}, H3 = [];
const R_ = () => CV().ruta, altT = i => R_().legAlt(i), esCampo = p => !!CV().byId?.[p?.id], cerrada = () => P.pts.length > 2 && P.pts[0].id === P.pts.at(-1).id, nomP = (p, i) => p.icao && !p.usr ? p.icao : p.usr ? `P${i + 1}` : corto(p.n);
const corto = t => String(t || '').replace(/^(Aeródromo|Aeropuerto|Campo de vuelo|Base Aérea|Helipuerto) (de |del )?/i, ''), dNM = (a, b) => CV().km(a, b) / 1.852;
// lo que queda sobre el relieve en un tramo (ft), sin las 3 NM del campo del que se sale o al que se llega
function margen(a, b, alt, sale, llega) { const D = dNM(a, b), n = Math.max(2, Math.ceil(D / 0.3)); let m = 1e9; for (let i = 0; i <= n; i++) { const d = D * i / n; if (sale && d < 3 || llega && d > D - 3) continue; m = Math.min(m, alt - M.alt(a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n) / FT); } return m > 9e8 ? null : m; }
const mg = m => m == null ? '' : `<span class="${m < 500 ? 'mal' : m < 1000 ? 'reg' : ''}">${m < 0 ? 'choca con el relieve' : `pasa a ${ft10(m)} ft del relieve`}</span>`;
function edita(v) {
  sigueA(false); vuela(false); anima(null); ed.on = v; botonSg(); pintaOps(); if (!v && st.sigue) setTimeout(() => { if (M && !ed.on && dlg.open) sigueA(true); }); ed.sel = ed.arr = null; toca = null; dlg.querySelector('.r3inf').hidden = true; dlg.querySelector('.r3capas').hidden = true; dlg.querySelector('.r3ca').setAttribute('aria-expanded', 'false'); montaManijas(); pintaEd(); etiquetas(); redibuja(); if (v) requestAnimationFrame(() => requestAnimationFrame(aLaVista));
}
// al empezar a editar, si se está mirando a ras de suelo se sube la cámara. El zoom y el sitio son los que tuviera el usuario
function aLaVista() {
  if (!ed.on || !M) return;
  if (cam.el < 12) anima({...cam, t: [...cam.t], el: 30});      // a ras de suelo no se puede arrastrar; el zoom no se toca
}
function montaManijas() {
  const c = dlg.querySelector('.r3edi'); c.replaceChildren(); c.hidden = !ed.on; H3 = []; if (!ed.on) return; const pon = (cl, h, t, o) => { const e = document.createElement('button'); e.type = 'button'; e.className = cl; e.innerHTML = h; e.title = t; e.setAttribute('aria-label', t); c.append(e); H3.push({e, ...o}); agarra(e, o); };
  const den = p => p.lat > M.B.s && p.lat < M.B.n && p.lon > M.B.o && p.lon < M.B.e, en = new Set(P.pts.map(p => p.id));
  const F = (CV().all || []).filter(a => den(a) && !en.has(a.id) && CV().catOf?.(a) !== 'heli').map(a => [Math.min(...P.s.filter((_, i) => i % 6 === 0).map(s => (s.lat - a.lat) ** 2 + ((s.lon - a.lon) * 0.75) ** 2)), a]).sort((x, y) => x[0] - y[0]).slice(0, innerWidth < 700 ? 40 : 80);
  for (const [, a] of F) pon('r3f', `<i></i><span>${esc(a.icao || corto(a.n))}</span>`, `${a.n}: meterlo en la ruta`, {c: a, q: [...M.loc(a.lat, a.lon), M.alt(a.lat, a.lon)]});
  for (let i = 0; i < P.pts.length - 1; i++) { const d = (P.wp[i] + P.wp[i + 1]) / 2, s = P.s.reduce((m, q) => Math.abs(q.d - d) < Math.abs(m.d - d) ? q : m, P.s[0]); pon('r3a', `${ft(altT(i))} ft`, `Tramo ${i + 1}, a ${ft(altT(i))} ft: arrástralo arriba o abajo para cambiar la altitud, o tócalo`, {t: i, q: [s.p[0], s.p[1], Math.max(s.p[2], altT(i) * FT * 0.999)]}); }
  // la manilla de la altura de cada punto, encima de su número: llena si la has puesto tú; hueca si la decide la altitud de los tramos
  P.pts.forEach((p, i) => { if (!R_().conPaso(i)) return; const v = R_().paso(i), h = Math.round(Math.max(v ?? p.q.alt, i && i < P.pts.length - 1 ? 0 : p.q.alt) / 100) * 100; pon(`r3v${v != null ? ' mia' : ''}`, `<b aria-hidden="true">↕</b>${ft(h)}`, `Altura del punto ${i + 1}, ${ft(h)} ft: arrástrala arriba o abajo para cambiarla`, {v: i, q: p.q.p, dy: -30}); });
  P.pts.forEach((p, i) => { if (i && i === P.pts.length - 1 && cerrada()) return; pon('r3m', String(i + 1), `Punto ${i + 1}, ${nomP(p, i)}: arrástralo para moverlo, o tócalo`, {p: i, q: p.q.p}); });
}
function manijas(K, w, h) {
  const O = [], an = (x, es) => es === 'r3a' || es === 'r3v' ? 34 : es === 'r3m' ? 16 : x.an ||= (x.e.textContent.length * 6.2 + 20) / 2; for (const x of [...H3].reverse()) { const q = ed.arr?.e === x.e && ed.arr.q || x.q, s0 = pantalla(K, w, h, q), s = s0 && [s0[0], s0[1] + (x.dy || 0)], es = x.c ? 'r3f' : x.t != null ? 'r3a' : x.v != null ? 'r3v' : 'r3m', on = ed.sel && (ed.sel.p === x.v && x.v != null || ed.sel.p === x.p && x.p != null || ed.sel.t === x.t && x.t != null || x.c && ed.sel.c === x.c); x.e.classList.toggle('on', !!on);
    let v = !!s && s[0] > -10 && s[0] < w + 10 && s[1] > 0 && s[1] < h; if (v && es !== 'r3m' && !(on && es !== 'r3v') && ed.arr?.e !== x.e) { const r = an(x, es), c = s[0] + (es === 'r3f' ? r - 8 : 0); if (O.some(o => Math.abs(o[0] - c) < o[2] + r && Math.abs(o[1] - s[1]) < 17)) v = false; } x.e.style.visibility = v ? '' : 'hidden'; if (!v) continue; O.push([s[0] + (es === 'r3f' ? an(x, es) - 8 : 0), s[1], an(x, es)]); x.e.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-50%)`; }
  return O;
}
// el sitio del terreno que queda bajo el dedo, a una altura dada
function bajo(ex_, ey, z) { const r = cv.getBoundingClientRect(), K = vista(), x = ((ex_ - r.left) / r.width * 2 - 1) / K.kx, y = (1 - (ey - r.top) / r.height * 2) / K.ky, d = [0, 1, 2].map(i => K.f[i] + K.der[i] * x + K.arr[i] * y), t = (z * ex - K.ojo[2]) / d[2]; if (!(t > 0)) return null; const X = Math.max(-M.W / 2, Math.min(M.W / 2, K.ojo[0] + d[0] * t)), Y = Math.max(-M.H / 2, Math.min(M.H / 2, K.ojo[1] + d[1] * t)); return {lat: M.la + Y / NM / 60, lon: M.lo + X / NM / 60 / Math.cos(M.la * D2R), x: X, y: Y}; }
// si se suelta cerca de un campo, es ese campo
function iman(p, K) { const r = cv.getBoundingClientRect(), a = pantalla(K, r.width, r.height, [p.x, p.y, M.alt(p.lat, p.lon)]); if (!a) return null; let b = null, bd = 20; for (const c of CV().all || []) { if (Math.abs(c.lat - p.lat) > 0.4 || Math.abs(c.lon - p.lon) > 0.5) continue; const s = pantalla(K, r.width, r.height, [...M.loc(c.lat, c.lon), M.alt(c.lat, c.lon)]), d = s && Math.hypot(s[0] - a[0], s[1] - a[1]); if (d != null && d < bd) { bd = d; b = c; } } return b; }
const sela = o => o.p != null ? {p: o.p} : o.v != null ? {p: o.v} : o.t != null ? {t: o.t} : {c: o.c}, altP = i => R_().paso(i) ?? Math.round(P.pts[i].q.alt / 100) * 100;
function agarra(e, o) {
  let x0 = 0, y0 = 0, mov = false, id = null, a0 = 0, u = null;
  e.addEventListener('pointerdown', v => { if (ed.ocup || v.button > 0) return; v.preventDefault(); e.setPointerCapture(v.pointerId); id = v.pointerId; x0 = v.clientX; y0 = v.clientY; mov = false; u = null; if (o.t != null) a0 = altT(o.t); if (o.v != null) a0 = R_().paso(o.v) ?? P.pts[o.v].q.alt; anima(null); });
  e.addEventListener('pointermove', v => { if (v.pointerId !== id) return; if (!mov && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; if (o.c) return; if (!mov) { mov = true; ed.sel = sela(o); } u = o.p != null ? arrP(o, v) : (o.v != null ? arrV : arrT)(o, e, a0, v.clientY - y0); redibuja(); });
  const fin = v => { if (v.pointerId !== id) return; id = null; ed.arr = null; if (v.type === 'pointercancel') { montaManijas(); pintaEd(); return redibuja(); } if (!mov) { ed.sel = sela(o); pintaEd(); return redibuja(); } if (u != null) o.p != null ? pontePunto(o.p, u) : o.v != null ? ponPaso(o.v, u) : ponAlt(o.t, u); else { montaManijas(); redibuja(); } };
  e.addEventListener('pointerup', fin); e.addEventListener('pointercancel', fin); e.addEventListener('keydown', v => { if (v.key === 'Enter' || v.key === ' ') { v.preventDefault(); ed.sel = sela(o); pintaEd(); redibuja(); } const f = {ArrowUp: 100, ArrowDown: -100}[v.key]; if (f && o.t != null) { v.preventDefault(); ponAlt(o.t, altT(o.t) + f); } if (f && o.v != null) { v.preventDefault(); ponPaso(o.v, altP(o.v) + f); } });
}
const seg3 = (J, a, b, h, m) => { const c = m == null || m >= 1000 ? suyo() : m >= 500 ? AMB : ROJ, A = M.loc(a.lat, a.lon), B = M.loc(b.lat, b.lon); J.push(...A, h * FT, ...B, h * FT, ...c, 1, 5); }, poste = (J, p, h) => { const A = M.loc(p.lat, p.lon); vara(J, ...A, M.alt(p.lat, p.lon), h * FT, [1, 1, 1], 0.9, 2.5); };
function arrP(o, v) {
  const n = P.pts.length, z = o.q[2], q = bajo(v.clientX, v.clientY, z); if (!q) return ed.arr?.u || null; const c = iman(q, vista()), p = c || {lat: q.lat, lon: q.lon}, J = [], L = [], ce = cerrada(), k = o.p, ant = k ? k - 1 : ce ? n - 2 : -1, sig = k < n - 1 ? k + 1 : -1;
  if (ant >= 0) { const t = k ? k - 1 : n - 2, m = margen(P.pts[ant], p, altT(t), !ant && esCampo(P.pts[0]), t === n - 2 && !!c); seg3(J, P.pts[ant], p, altT(t), m); L.push(`Desde ${nomP(P.pts[ant], ant)}: <b>${n1(dNM(P.pts[ant], p))} NM</b> ${mg(m)}`); }
  if (sig >= 0) { const m = margen(p, P.pts[sig], altT(k), !k && !!c, sig === n - 1 && esCampo(P.pts[sig])); seg3(J, p, P.pts[sig], altT(k), m); L.push(`Hasta ${nomP(P.pts[sig], sig)}: <b>${n1(dNM(p, P.pts[sig]))} NM</b> ${mg(m)}`); } poste(J, p, z / FT); G.tmp.sube(J);
  ed.arr = {e: H3.find(x => x.p === k)?.e, q: [...M.loc(p.lat, p.lon), z], u: p}; dlg.querySelector('.r3et').innerHTML = `${c ? `<b>${esc(corto(c.n))}</b> · ` : ''}suelo a ${ft10(M.alt(p.lat, p.lon) / FT)} ft<br>${L.join('<br>')}`; return p;
}
function arrT(o, e, a0, dy) {
  const r = cv.getBoundingClientRect(), K = vista(), s = z => pantalla(K, r.width, r.height, [o.q[0], o.q[1], z]), a = s(o.q[2]), b = s(o.q[2] + 300); if (!a || !b) return null; const pf = Math.max(0.018, (a[1] - b[1]) * FT / 300), v = Math.max(500, Math.min(19500, Math.round((a0 - dy / pf) / 100) * 100)), i = o.t, n = P.pts.length, m = margen(P.pts[i], P.pts[i + 1], v, !i && esCampo(P.pts[0]), i === n - 2 && esCampo(P.pts[n - 1])), J = [];
  seg3(J, P.pts[i], P.pts[i + 1], v, m); poste(J, P.pts[i], v); poste(J, P.pts[i + 1], v); G.tmp.sube(J); ed.arr = {e, q: [o.q[0], o.q[1], v * FT]}; e.textContent = `${ft(v)} ft`; dlg.querySelector('.r3et').innerHTML = `Tramo ${i + 1} a <b>${ft(v)} ft</b> · ${mg(m)}`; return v;
}
// la altura de un punto: la ruta que saldría, con su subida y su bajada de verdad
const mueveAlt = (o, a0, dy, min) => { const r = cv.getBoundingClientRect(), K = vista(), s = z => pantalla(K, r.width, r.height, [o.q[0], o.q[1], z]), a = s(o.q[2]), b = s(o.q[2] + 300); if (!a || !b) return null; const pf = Math.max(0.018, (a[1] - b[1]) * FT / 300); return Math.max(min, Math.min(19500, Math.round((a0 - dy / pf) / 100) * 100)); };
const sinLlegar = (S, i, v) => { const q = S.s.reduce((m, p) => Math.abs(p.d - S.wp[i]) < Math.abs(m.d - S.wp[i]) ? p : m, S.s[0]); return q.alt < v - 60 ? `<span class="reg">no da tiempo a subir: llegas a ${ft10(q.alt)} ft</span>` : ''; };
// lo que hay justo debajo de la ruta (ft): el dato del perfil, si está cargado; la maqueta toma lo más alto de alrededor, y en un valle estrecho contaría la ladera
const bajoR = (S, p) => S.real ? p.t : M.alt(p.lat, p.lon) / FT;
const margenS = (S, i) => Math.min(9e9, ...S.s.filter(p => p.d >= S.wp[Math.max(0, i - 1)] && p.d <= S.wp[Math.min(S.wp.length - 1, i + 1)] && p.d > 3 && p.d < S.D - 3).map(p => p.alt - bajoR(S, p)));
function arrV(o, e, a0, dy) {
  const v = mueveAlt(o, a0, dy, sueloP(P.pts[o.v])); if (v == null) return null; const S = CV().perfil.prueba(i => i === o.v ? v : R_().paso(i)), J = [];
  for (let i = 1; i < S.s.length; i++) { const a = S.s[i - 1], b = S.s[i], m = b.alt - bajoR(S, b), c = b.d < 3 || b.d > S.D - 3 || m >= 1000 ? suyo() : m >= 500 ? AMB : ROJ; J.push(...M.loc(a.lat, a.lon), a.alt * FT, ...M.loc(b.lat, b.lon), b.alt * FT, ...c, 1, 5); } poste(J, P.pts[o.v], v); G.tmp.sube(J);
  const m = margenS(S, o.v); ed.arr = {e, q: [o.q[0], o.q[1], v * FT]}; e.innerHTML = `<b aria-hidden="true">↕</b>${ft(v)}`; dlg.querySelector('.r3et').innerHTML = [`<b>Punto ${o.v + 1} a ${ft(v)} ft</b>`, m < 8e9 ? mg(m) : '', sinLlegar(S, o.v, v)].filter(Boolean).join('<br>'); return v;
}
const sueloP = p => 100 * Math.ceil(M.alt(p.lat, p.lon) / FT / 100);       // la altura más baja a la que se puede poner un punto: su suelo
function ponPaso(i, v) { if (v != null && v < sueloP(P.pts[i])) { v = sueloP(P.pts[i]); di(`El punto ${i + 1} no puede ir por debajo del terreno: se queda a ${ft(v)} ft.`, 5000); if (R_().paso(i) === v) return pintaEd(); } cambia('ruta.punto.altitud', {punto: i + 1, ...(v == null ? {} : {pies: Math.max(0, Math.min(19500, v))})}, {p: i}); }
// lanza la orden (ordenesruta.js) y rehace el dibujo sin mover la cámara. ed.n: cuántos cambios de aquí se pueden deshacer
async function cambia(id, x, s, c) { const O = R_().ord, z = O.vez; ed.sel = s ?? null; const r = await aplicaR(id, x, c); if (O.vez > z) ed.n++; if (dlg.open) pintaEd(); return r; }
async function aplicaR(id, x, c) { ed.ocup = true; const mia = ++vez; let r = null; try { r = CV().ordenes.dedo(id, x, {sigue: () => mia === vez && ed.on, ...c}); if (r.then) r = await r; if (mia !== vez) return r; await monta(mia, true); if (mia === vez) { const B = P.pts.map((p, i) => R_().paso(i) != null && R_().paso(i) < sueloP(p) - 100 ? i : -1).filter(i => i >= 0); if (B.length) { const W = {...R_().pasos}; for (const i of B) W[P.pts[i].id] = sueloP(P.pts[i]); R_().edita([...R_().pts], [...R_().alts], W); R_().ord.funde(); await monta(mia, true); di(`${B.length > 1 ? 'Varios puntos quedaban' : `El punto ${B[0] + 1} quedaba`} por debajo del terreno: ${B.length > 1 ? 'suben' : 'sube'} hasta el suelo.`, 5000); } } } catch (e) { console.error('ruta 3D', e); di(`No se ha podido redibujar: ${e.message}`, 6000); } finally { ed.ocup = false; if (mia === vez && dlg.open) { montaManijas(); pintaEd(); etiquetas(); redibuja(); } } return r; }
function pontePunto(i, p) { const l = [...P.pts], q = p.id != null ? p : {lat: p.lat, lon: p.lon}; if (l[i - 1]?.id === q.id && q.id != null || l[i + 1]?.id === q.id && q.id != null) { di('Ese campo ya es el punto de al lado.', 3000); montaManijas(); pintaEd(); return redibuja(); } cambia('ruta.mover', {punto: i + 1, sitio: q}, {p: i}); }
function ponAlt(i, v) { v = Math.max(500, Math.min(19500, Math.round(v / 100) * 100)); cambia('ruta.tramo.altitud', {tramo: i + 1, pies: v}, {t: i}); }
function mete(i, q, s) { cambia('ruta.insertar', {punto: i + 2, sitio: q}, s || {p: i + 1}); }
async function hazEd(k) {
  if (ed.ocup) return; const S = ed.sel || {}, n = P.pts.length;
  if (k === 'fin') return edita(false); if (k === 'nada') { ed.sel = null; pintaEd(); return redibuja(); }
  if (k === 'des') { if (ed.n) { ed.n--; ed.sel = null; aplicaR('ruta.deshacer', {}); } return; }
  if (k === 'psube' || k === 'pbaja') return ponPaso(S.p, altP(S.p) + (k === 'psube' ? 500 : -500)); if (k === 'pauto') return ponPaso(S.p, null);
  if (k === 'sube' || k === 'baja') return ponAlt(S.t, altT(S.t) + (k === 'sube' ? 500 : -500));
  if (k === 'medio') return cambia('ruta.partir', {tramo: S.t + 1, millas: dNM(P.pts[S.t], P.pts[S.t + 1]) / 2}, {p: S.t + 1});
  if (k === 'quita') { if (n <= 2 || cerrada() && n <= 3) return di('Una ruta necesita dos puntos. Para quitarla entera, «Quitar ruta» en el mapa.', 5000); return cambia('ruta.quitar', {punto: S.p + 1}); }
  if (k === 'final') return mete(n - 1, S.c); if (k === 'antes') return mete(-1, S.c, {p: 0});
  if (k === 'dentro') { let b = 0, bd = 1e9; for (let i = 0; i < n - 1; i++) { const d = dNM(P.pts[i], S.c) + dNM(S.c, P.pts[i + 1]) - dNM(P.pts[i], P.pts[i + 1]); if (d < bd) { bd = d; b = i; } } return mete(b, S.c); }
  if (k === 'paso') { dlg.querySelector('.r3et').textContent = 'Buscando el paso…'; const r = await cambia('ruta.tramo.paso', {tramo: S.t + 1}); if (r?.ok && ed.on) di(r.dice, 9000); }
}
function pintaEd() {
  const q = s => dlg.querySelector(s), S = ed.sel, b = (k, t, d, c = '') => `<button type="button" data-ed="${k}" class="${c}" title="${d}">${t}</button>`; q('.r3ed').hidden = !ed.on; q('.r3pie').classList.toggle('edi', ed.on); q('.r3eda').setAttribute('aria-pressed', String(ed.on)); q('.r3eda').textContent = ed.on ? 'Listo' : 'Editar'; if (!ed.on || !P || !M) return; let t = '', B = '';
  if (S?.p != null && P.pts[S.p]) { const p = P.pts[S.p]; t = `<b>Punto ${S.p + 1}: ${esc(p.usr ? nomP(p, S.p) : R_().nombreDe(p))}</b>${R_().conPaso(S.p) ? `<br>Se cruza a ${ft10(p.q.alt)} ft${R_().paso(S.p) != null ? '' : ', la que dan los tramos'} · ${[sinLlegar(P, S.p, R_().paso(S.p) ?? 0), ''].filter(Boolean).map(x => x + ' · ').join('')}` : '<br>'}suelo a ${ft10(M.alt(p.lat, p.lon) / FT)} ft`; B = (R_().conPaso(S.p) ? b('pbaja', '− 500', 'Cruzar este punto 500 ft más bajo') + b('psube', '+ 500', 'Cruzar este punto 500 ft más alto') + (R_().paso(S.p) != null ? b('pauto', 'Altura automática', 'Quitar su altura: vuelve a mandar la de los tramos') : '') : '') + b('quita', 'Quitar punto', 'Quitar este punto de la ruta', 'mal'); }
  else if (S?.t != null && P.pts[S.t + 1]) { const i = S.t, n = P.pts.length, m = margen(P.pts[i], P.pts[i + 1], altT(i), !i && esCampo(P.pts[0]), i === n - 2 && esCampo(P.pts[n - 1])); t = `<b>Tramo ${i + 1}: ${esc(nomP(P.pts[i], i))} → ${esc(nomP(P.pts[i + 1], i + 1))}</b><br>${n1(dNM(P.pts[i], P.pts[i + 1]))} NM a ${ft(altT(i))} ft · ${mg(m)}`; B = b('baja', '− 500', 'Bajar este tramo 500 ft') + b('sube', '+ 500', 'Subir este tramo 500 ft') + b('medio', 'Punto en medio', 'Meter un punto a mitad del tramo, para arrastrarlo') + b('paso', 'Buscar el paso', 'La app busca por dónde pasar entre montes y zonas, sin cruzar lo que evitas en «Ruta óptima»'); }
  else if (S?.c) { t = `<b>${esc(S.c.n)}</b>${S.c.elev != null ? `<br>A ${ft10(S.c.elev / FT)} ft` : CV().elevTxt(S.c) ? `<br>${esc(CV().elevTxt(S.c))}` : ''}`; B = b('dentro', 'Meterlo en la ruta', 'En el tramo en el que menos rodeo hace') + (cerrada() ? '' : b('final', 'Ir al final', 'Añadirlo como último punto') + b('antes', 'Salir de aquí', 'Ponerlo como primer punto')); }
  else t = matchMedia('(pointer:coarse)').matches ? 'Arrastra un punto, su altura (↕) o la altitud de un tramo. Toca un campo para meterlo en la ruta.' : 'Arrastra un punto para moverlo, su altura (↕) o la altitud de un tramo. Pulsa un campo para meterlo en la ruta.';
  q('.r3et').innerHTML = t; q('.r3eb').innerHTML = B + b('des', '↶ Deshacer', 'Deshacer el último cambio hecho aquí'); q('[data-ed=des]').disabled = !ed.n;
}

// ---------- recorrer la ruta ----------
// la altitud de densidad y la subida máxima en ese punto, a la hora a la que se pasa por él (vientos.js)
function denTxt(s) { const tw = op3 ? [s.ms, s.ms] : CV().ruta.times?.()?.[s.leg], w = P.wp; if (!tw) return ''; const f = (s.d - w[s.leg]) / Math.max(0.01, w[s.leg + 1] - w[s.leg]), a = CV().prestaciones?.punto(s.lat, s.lon, tw[0] + (tw[1] - tw[0]) * f, s.alt, null); return a ? ` <span title="Altitud de densidad: la que nota el avión">· densidad ${ft10(a.da)} ft, sube ${ft10(Math.max(0, a.fpm))} ft/min</span> ${a.cel?.n ? `<span title="Hielo en las alas y la hélice, dentro de nube o con lluvia">· hielo ${a.cel.t}</span> ` : ''}${a.carb?.n >= 2 ? `<span title="${a.carb.l}">· carburador ${a.carb.t}</span> ` : ''}` : ''; }
function punto(i) {
  if (campo) { sel = 0; return redibuja(); }
  sel = Math.max(0, Math.min(P.s.length - 1, i)); const s = P.s[sel], r = dlg.querySelector('.r3sl'); r.value = sel; const m = s.alt - s.th, ex = s.d < 3 || s.d > P.D - 3;
  r.setAttribute('aria-valuetext', `${n1(s.d)} NM, ${ft10(s.alt)} ft`);
  dlg.querySelector('.r3dat').innerHTML = `<b>${n1(s.d)} NM</b> <b>${ft10(s.alt)} ft</b> <span class="${ex ? '' : m < 500 ? 'mal' : m < 1000 ? 'reg' : ''}">${ft10(Math.max(0, m))} ft sobre el suelo</span>${denTxt(s)}`; redibuja();
}
// al recorrer la ruta la cámara va detrás y a un lado, para que la ruta y su sombra en el suelo no caigan una encima de otra y se vea la altura. lado: cuántos grados mira de través
// (va por fuera de los virajes, para que lo que viene quede a la vista); el: desde qué altura; d: a qué distancia. Girando o acercando mientras vuela se cambian los tres
let VL = null;
function deLado() { const S = P.s, n = Math.max(1, Math.round(S.length / 40)); let g = 0, a0 = null; for (let i = n; i < S.length; i += n) { const a = S[i - n].p, b = S[i].p; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 200) continue; const a1 = Math.atan2(b[0] - a[0], b[1] - a[1]); if (a0 != null) g += Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)); a0 = a1; } return g < 0 ? -1 : 1; }
// si un monte tapa el avión (o su sombra en el suelo, sin pasar de 34°), cuántos grados hay que subir la cámara para verlo
function porEncima(q, az, el) { for (let e = el; e < 60; e += 4) { let ve = true; const c = Math.cos(e * D2R), s = Math.sin(e * D2R); for (let k = 1; k <= 14 && ve; k++) { const l = cam.d * k / 14, x = q[0] - Math.sin(az * D2R) * c * l, y = q[1] - Math.cos(az * D2R) * c * l; if (Math.abs(x) > M.W / 2 || Math.abs(y) > M.H / 2) break; if (M.alt(M.la + y / NM / 60, M.lo + x / NM / 60 / Math.cos(M.la * D2R)) * ex > q[2] * ex + s * l) ve = false; } if (ve) return e; } return 60; }
function vuela(v) {
  cancelAnimationFrame(play); play = null; av = null; const b = dlg.querySelector('.r3pl'); b.setAttribute('aria-pressed', String(!!v)); b.textContent = v ? '⏸' : '▶'; b.title = b.ariaLabel = v ? 'Parar' : 'Recorrer la ruta con la cámara detrás y a un lado'; if (!v) return;
  anima(null); if (sel >= P.s.length - 2) sel = 0; let d = P.s[sel].d, t0 = performance.now(); const vel = Math.max(1.2, P.D / 45), cd = cam.d; VL = {lado: 48 * deLado(), el: 14, d: cd};
  const p = t => { const dt = Math.min(0.1, (t - t0) / 1000); t0 = t; d += vel * dt; let i = sel; while (i < P.s.length - 1 && P.s[i].d < d) i++; const a = P.s[Math.max(0, i - 1)], c = P.s[i], f = c.d > a.d ? Math.max(0, Math.min(1, (d - a.d) / (c.d - a.d))) : 1, q = a.p.map((x, j) => x + (c.p[j] - x) * f); let j = i; while (j < P.s.length - 1 && P.s[j].d < d + Math.max(2, P.D * 0.03)) j++; const g = P.s[j].p, az = Math.hypot(g[0] - q[0], g[1] - q[1]) > 200 ? Math.atan2(g[0] - q[0], g[1] - q[1]) / D2R : cam.az, s = 1 - Math.exp(-dt * 2.2);
    const gz = M.alt(M.la + q[1] / NM / 60, M.lo + q[0] / NM / 60 / Math.cos(M.la * D2R)), baja = Math.min(cam.d * 0.12, Math.max(0, q[2] - gz) * ex * 0.4), aq = az + VL.lado, eq = Math.max(porEncima(q, aq, VL.el), Math.min(34, porEncima([q[0], q[1], gz + 60 + Math.max(0, q[2] - gz) * 0.12], aq, VL.el))); cam.t = cam.t.map((x, n) => x + ((n === 2 ? q[2] * ex - baja : q[n]) - x) * Math.min(1, s * 2)); cam.az += (((aq - cam.az + 540) % 360 + 360) % 360 - 180) * s; cam.el += (eq - cam.el) * s; cam.d += (VL.d - cam.d) * s; const A = actitud(i), g0 = av ? av.az : A.az, dg = Math.atan2(Math.sin(A.az - g0), Math.cos(A.az - g0)), k = Math.min(1, dt * 4), al = Math.max(-0.5, Math.min(0.5, dg * 1.6)); av = {p: q, g: a.g + (c.g - a.g) * f, th: a.th + (c.th - a.th) * f, az: g0 + dg * k, cab: av ? av.cab + (A.cab - av.cab) * k : A.cab, ala: av ? av.ala + (al - av.ala) * k : 0}; if (i !== sel) punto(i); redibuja(); if (d >= P.D) { vuela(false); if (st.sigue) sigueA(true); return; } play = requestAnimationFrame(p); }; play = requestAnimationFrame(p);
}

// ---------- los mandos en pantalla: girar, mover y acercar sin gestos ----------
// Las flechas giran la cámara o mueven el terreno, según lo elegido, mientras se mantienen pulsadas; el cursor vertical acerca y aleja; ⤢ encuadra la ruta entera, y es lo único que cambia el zoom por su cuenta
const ZA = 5, ZB = 0.04, zMax = () => campo?.zona && FON ? dMax() : ZA * M.lado, zMin = () => campo?.zona && FON ? DMIN : ZB * M.lado, aZoom = () => Math.round(1000 * Math.log(zMax() / cam.d) / Math.log(zMax() / zMin())), deZoom = v => zMax() / (zMax() / zMin()) ** (v / 1000);
let modoP = 'gira', zTo = false;
const FL = {ar: [0, 1], ab: [0, -1], iz: [-1, 0], de: [1, 0]}, FT_ = {gira: {ar: 'Mirar desde más arriba', ab: 'Mirar desde más abajo', iz: 'Girar a la izquierda', de: 'Girar a la derecha'}, mueve: {ar: 'Mover hacia arriba', ab: 'Mover hacia abajo', iz: 'Mover a la izquierda', de: 'Mover a la derecha'}};
function pintaMandos() {
  const e = dlg.querySelector('.r3man'); if (!e) return; e.hidden = dlg.querySelector('.r3zo').hidden = !st.mandos || !M; if (sg && modoP === 'mueve') modoP = 'gira'; dlg.querySelector('.r3cm').checked = st.mandos;
  for (const b of e.querySelectorAll('[data-mp]')) { b.setAttribute('aria-pressed', String(b.dataset.mp === modoP)); if (b.dataset.mp === 'mueve') { b.disabled = !!sg; b.title = sg ? 'Siguiendo el avión no se mueve: él va en el centro' : 'Arrastrar y las flechas mueven la cámara sobre el terreno, sin girarla'; } }
  for (const b of e.querySelectorAll('[data-fl]')) b.title = b.ariaLabel = FT_[modoP][b.dataset.fl];
  cv.style.cursor = modoP === 'mueve' && !sg ? 'grab' : '';
}
const pintaZoom = () => { const r = dlg.querySelector('.r3zo input'); if (r && !zTo && cam) { const v = String(aZoom()); if (r.value !== v) r.value = v; } };
function montaMandos() {
  const e = dlg.querySelector('.r3man'), z = dlg.querySelector('.r3zo'), r = z.querySelector('input'); let id = 0;
  // mantener pulsado: sigue, y va cogiendo velocidad; un toque corto, un paso
  const suelta = () => { cancelAnimationFrame(id); id = 0; }, empieza = (b, f) => { suelta(); let t0 = performance.now(), ini = t0; f(14); const p = t => { const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; if (t - ini > 260) f(dt * Math.min(330, 110 + (t - ini) * 0.12)); id = requestAnimationFrame(p); }; id = requestAnimationFrame(p); };
  const pasoFl = k => n => { if (!M) return; const [x, y] = FL[k]; modoP === 'gira' ? gira(-x * n, y * n) : mueve(-x * n * 2, y * n * 2); }, pasoZ = s => n => M && acerca(Math.exp(s * n * 0.008));
  for (const b of [...e.querySelectorAll('[data-fl]'), ...z.querySelectorAll('[data-zz]')]) { const f = () => b.dataset.fl ? pasoFl(b.dataset.fl) : pasoZ(b.dataset.zz === 'mas' ? -1 : 1);
    b.addEventListener('pointerdown', v => { if (v.button > 0) return; v.preventDefault(); b.setPointerCapture(v.pointerId); empieza(b, f()); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, suelta); b.addEventListener('contextmenu', v => v.preventDefault()); b.addEventListener('keydown', v => { if (v.key === 'Enter' || v.key === ' ') { v.preventDefault(); f()(14); } }); }
  r.addEventListener('input', () => { if (M) { zTo = true; acerca(deZoom(+r.value) / cam.d); } }); for (const n of ['change', 'pointerup', 'pointercancel', 'blur']) r.addEventListener(n, () => { zTo = false; });
}
function entera() { if (campo?.zona && FON) return enteraZ(); if (sg) { st.sigue = false; guarda(); sigueA(false); } vuela(false); anima(encaja({az: cam.az, el: cam.el, d: M.lado * 1.5, t: [0, 0, (M.z0 + (M.z1 - M.z0) * 0.5) * ex]})); }

// ---------- seguir a tu avión (el del simulador o el de verdad): se queda en el centro y lo que se mueve es el terreno ----------
// lado y el: desde dónde se le mira, contando desde su rumbo (norte: desde arriba, sin girar con él). Con un dedo se cambia; dos dedos acercan, y no lo sacan del centro
let sg = null, sgR = 0, sgT = 0;
const dAng = a => ((a % 360) + 540) % 360 - 180, SGP = {tres: [28, 33], planta: [0, 89.9, true], lado: [90, 8], detras: [0, 20]};
// en planta, tocando tu avión: el norte arriba, tu rumbo arriba o, si hay ruta, el tramo arriba
const ORP = {norte: 'Norte arriba', rumbo: 'Rumbo arriba', ruta: 'Ruta arriba'}, hayRuta = () => !campo && !op3 && (CV().ruta?.pts?.length || 0) > 1;
const azPlanta = () => st.oriP === 'rumbo' ? sg.h : st.oriP === 'ruta' && hayRuta() ? CV().ruta.course(Math.max(0, Math.min(CV().ruta.pts.length - 2, CV().rutaActiva?.() ?? 0))) : 0;
function otraOri() { const k = Object.keys(ORP).filter(q => q !== 'ruta' || hayRuta()), i = sg?.norte ? k.indexOf(st.oriP || 'norte') + 1 : 1; st.oriP = k[i % k.length]; st.sigue = true; guarda(); sigueA(true, 'planta'); di(ORP[st.oriP], 1800); }
function sigueA(v, k) {      // k: una de las posturas; si no, desde donde se está mirando ahora
  cancelAnimationFrame(sgR); sgR = 0; const b = dlg.querySelector('.r3sg'); b.setAttribute('aria-pressed', String(!!v)); if (!v || !yo) { sg = null; pintaMandos(); return; }
  vuela(false); anima(null); const h = yo.az / D2R, q = SGP[k], arriba = cam.el > 80 && !q; sg = {t: performance.now(), l: 0, lado: q ? q[0] : dAng(cam.az - h), el: q ? q[1] : cam.el, norte: q ? !!q[2] : arriba, h};      // (norte: desde arriba; qué va arriba lo dice st.oriP)
  const p = t => { if (!sg || !M || !dlg.open) return; sgR = requestAnimationFrame(p); const dt = Math.min(0.1, Math.max(0, (t - sg.t) / 1000)); sg.t = t; if (!yo || document.hidden) return;
    const s = CV().simSuave?.(); if (s?.lat != null && s.alt != null) { const n = M.loc(s.lat, s.lon); yo.p = [n[0], n[1], s.alt * FT]; yo.g = M.alt(s.lat, s.lon); yo.az = (s.hdg ?? s.trk ?? 0) * D2R; }
    sg.l += dt; const w = Math.min(1, sg.l / 0.8) ** 2, r = 1 - Math.exp(-dt * 2), a0 = [...cam.t, cam.az, cam.el, cam.d]; sg.h += dAng(yo.az / D2R - sg.h) * r;
    const az = sg.norte ? azPlanta() : sg.h + sg.lado, el = sg.norte ? 89.9 : Math.max(sg.el, sg.el > 0 ? porEncima(yo.p, az, sg.el) : -90); for (let i = 0; i < 3; i++) cam.t[i] += ((i === 2 ? yo.p[2] * ex : yo.p[i]) - cam.t[i]) * w; cam.az += dAng(az - cam.az) * r; cam.el += (el - cam.el) * r;
    cam.az = (cam.az + 360) % 360; if (t > sgT) dato(); if (a0.some((v, i) => Math.abs(v - [...cam.t, cam.az, cam.el, cam.d][i]) > (i < 3 ? cam.d * 1e-5 : i < 5 ? 0.005 : cam.d * 1e-4))) redibuja(); };
  sgR = requestAnimationFrame(p); dato(); pintaMandos();
}
// los datos de abajo, los del punto de la ruta por el que vas (si mueves tú el deslizador, te deja mirar 8 segundos)
function dato() { sgT = performance.now() + 1000; const i0 = op3 ? 0 : P.wp?.[Math.max(0, CV().rutaActiva?.() ?? 0)] ?? 0; let b = Infinity, j = sel; P.s.forEach((s, i) => { if (s.d < i0) return; const q = Math.hypot(s.p[0] - yo.p[0], s.p[1] - yo.p[1]); if (q < b) { b = q; j = i; } }); sg.dat = true; sg.lejos = b > 5 * NM; if (j !== sel && !sg.lejos) punto(j); }

// ---------- la ventana ----------
function ponEx() { if (campo?.zona) return redibuja(); const a = ex; ex = exP() || exAuto(); if (cam) cam.t[2] *= ex / a; dlg.querySelector('.r3exn').textContent = `Altura exagerada: ×${ex}`; }
function pintaCapas() {
  const q = s => dlg.querySelector(s), E = CV().espacios; for (const b of dlg.querySelectorAll('[data-piel]')) b.setAttribute('aria-pressed', String(b.dataset.piel === pl())); for (const b of dlg.querySelectorAll('[data-zo]')) b.setAttribute('aria-pressed', String(b.dataset.zo === st.zonas));
  for (const b of dlg.querySelectorAll('[data-ex]')) b.setAttribute('aria-pressed', String(+b.dataset.ex === exP())); q('.r3gr:not(.r3ob)').innerHTML = Object.entries(GR).map(([k, t]) => `<button type="button" data-g="${k}" aria-pressed="${st.g.includes(k)}" title="Enseñar u ocultar: ${t}"><i style="background:${E.groups[k].color}"></i>${t}</button>`).join(''); q('.r3gr:not(.r3ob)').hidden = st.zonas === 'no'; q('.r3co').checked = st.cortina; q('.r3rv').checked = st.revi; pintaOps(); q('.r3lrv').hidden = campo || op3 || !CV().revisaRuta?.puntos.length; q('.r3ry').checked = rayas(); q('.r3lry').hidden = st.zonas === 'no'; for (const b of dlg.querySelectorAll('[data-ob]')) b.setAttribute('aria-pressed', String(st.obj.includes(b.dataset.ob))); for (const b of dlg.querySelectorAll('[data-met]')) b.setAttribute('aria-pressed', String(con(b.dataset.met)));
  q('.r3ley').innerHTML = pl() === 'margen' ? [['#ce2828', 'más alto que la ruta'], ['#e87024', 'menos de 500 ft por debajo'], ['#e2be3c', 'de 500 a 1000 ft'], ['#587a5c', 'más de 1000 ft']].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join(' ') : '';
}
function crea() {
  dlg = document.createElement('dialog'); dlg.className = 'r3d'; dlg.setAttribute('aria-label', 'La ruta en 3D'); document.body.append(dlg); const seg = (k, l) => l.map(([v, t, d]) => `<button type="button" data-${k}="${v}" title="${d}">${t}</button>`).join('');
  dlg.innerHTML = `<div class="r3cab"><h2 tabindex="-1" autofocus>La ruta en 3D</h2><span class="r3nom"></span><button type="button" class="r3ay" title="Cómo se mueve" aria-label="Cómo se mueve">?</button><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <div class="r3es"><canvas class="r3cv" tabindex="0" aria-label="Maqueta en 3D de la ruta. Con las flechas se gira, con más y menos se acerca"></canvas><div class="r3rot" aria-hidden="true"></div><div class="r3edi" hidden></div><div class="r3ops" hidden role="group" aria-label="Qué ruta se mira"></div><p class="r3msg" role="status"></p><div class="r3inf" hidden role="status"></div>
      <div class="r3ej" role="group" aria-label="Punto de vista">${seg('pose', [['tres', '3D', 'En perspectiva'], ['planta', 'Planta', 'Desde arriba. Tocando tu avión cambia lo que va arriba: el norte, tu rumbo o la ruta'], ['lado', 'De lado', 'De perfil'], ['detras', 'Desde la salida', 'Mirando hacia el destino']])}</div>
      <div class="r3man" hidden role="group" aria-label="Mover la cámara"><div class="r3mp"><button type="button" data-mp="gira" title="Arrastrar y las flechas giran la cámara alrededor">Girar</button><button type="button" data-mp="mueve">Mover</button></div>
        <div class="r3fl"><button type="button" data-fl="ar">▲</button><button type="button" data-fl="iz">◀</button><button type="button" data-a="entera" title="Ver la ruta entera" aria-label="Ver la ruta entera">⤢</button><button type="button" data-fl="de">▶</button><button type="button" data-fl="ab">▼</button></div></div>
      <div class="r3zo" hidden role="group" aria-label="Zoom"><button type="button" data-zz="mas" title="Acercar" aria-label="Acercar">+</button><div><input type="range" min="0" max="1000" step="1" title="Zoom: arriba acerca, abajo aleja" aria-label="Zoom" aria-orientation="vertical"></div><button type="button" data-zz="menos" title="Alejar" aria-label="Alejar">−</button></div>
      <button type="button" class="r3sg" aria-pressed="false" title="Tu avión se queda fijo en el centro y lo que se mueve es el terreno" hidden>⌖ Seguir el avión</button>
      <div class="r3capas" hidden><h3 class="r3exn">Altura exagerada</h3><div class="r3seg" role="group" aria-label="Altura exagerada">${seg('ex', [[0, 'Auto', 'Según lo larga que sea la ruta'], [1, '×1', 'La proporción de verdad'], [3, '×3', 'El triple de alto'], [6, '×6', 'Seis veces más alto'], [12, '×12', 'Doce veces más alto']])}</div>
        <h3>Color del suelo</h3><div class="r3seg" role="group" aria-label="Color del suelo">${seg('piel', [['altura', 'Alturas', 'Verde abajo, blanco en las cumbres'], ['margen', 'Margen', 'En rojo, lo que es más alto que la ruta; naranja y amarillo, lo que queda cerca por debajo'], ['foto', 'Foto', 'La foto aérea del IGN (solo España)']])}</div><p class="r3ley"></p>
        <h3>Espacios aéreos</h3><div class="r3seg" role="group" aria-label="Espacios aéreos">${seg('zo', [['no', 'Ninguno', 'Sin espacios aéreos'], ['dentro', 'Los que cruzas', 'Solo aquellos por los que pasa la ruta, a su altitud'], ['cruza', 'En tu camino', 'También los que quedan por encima, por debajo o a menos de 1,5 NM de la línea'], ['todos', 'Todos', 'Todos los de la zona']])}</div><div class="r3gr" role="group" aria-label="Tipos de espacios"></div><label class="r3lry" title="Rayas finas donde empieza y donde acaba cada espacio; una malla de 1 NM si ese límite va sobre el terreno (AGL)"><input type="checkbox" class="r3ry"> Rayar los techos y los suelos</label>
        <h3>Objetos</h3><div class="r3gr r3ob" role="group" aria-label="Objetos aeronáuticos">${Object.entries(OB).map(([k, [t, d]]) => `<button type="button" data-ob="${k}" title="${d}">${k === 'vor' ? OIC.vordme : OIC[k]}${t}</button>`).join('')}</div><p class="r3obm" role="status" hidden></p>
        <h3>Previsión</h3><div class="r3seg" role="group" aria-label="Previsión del tiempo">${seg('met', [['nubes', 'Nubes', 'Las nubes previstas, a su altura: cuantas más borlas, más cielo cubierto'], ['lluvia', 'Lluvia', 'Dónde llueve o nieva'], ['viento', 'Viento', 'Flechas hacia donde va el viento, a la altitud de la ruta; naranja, desde 25 kt']])}</div><p class="r3met" role="status"></p>
        <label class="r3lot" title="Las demás rutas, en fino y con su nombre"><input type="checkbox" class="r3ot3"> Las otras rutas</label><label title="Un velo de rayas finas desde la ruta hasta el suelo, con el color de los espacios aéreos que hay a cada altura, y en blanco donde no hay ninguno"><input type="checkbox" class="r3co"> Cortina de la ruta al suelo</label><label class="r3lrv" title="Los números de «Que la revise Maverick», en su sitio de la ruta"><input type="checkbox" class="r3rv"> Los puntos de la revisión</label><label title="Los botones para girar, mover y acercar"><input type="checkbox" class="r3cm"> Mandos en pantalla</label></div></div>
    <div class="r3ed" hidden><p class="r3et" role="status"></p><div class="r3eb"></div></div>
    <div class="r3pie"><button type="button" class="r3pl" aria-pressed="false" title="Recorrer la ruta con la cámara detrás y a un lado" aria-label="Recorrer la ruta">▶</button><div><input type="range" class="r3sl" min="0" max="1" value="0" step="1" aria-label="Punto de la ruta" title="Arrastra para ver cada punto de la ruta"><p class="r3dat"></p></div><button type="button" class="r3eda" aria-pressed="false" title="Cambiar la ruta aquí mismo: mover, meter y quitar puntos, y la altitud de cada tramo">Editar</button><button type="button" class="r3ca" aria-expanded="false" title="Altura, color del suelo, espacios aéreos y previsión">Capas</button></div>`;
  cv = dlg.querySelector('canvas'); gestos(); montaMandos(); dlg.querySelector('.r3cm').onchange = e => { st.mandos = e.target.checked; guarda(); pintaMandos(); }; new ResizeObserver(() => redibuja()).observe(cv.parentElement);
  dlg.addEventListener('click', e => {
    const b = e.target.closest('button'), D = b?.dataset; if (!b) return; if (b.classList.contains('v2x')) return dlg.close(); if (b.classList.contains('r3ay')) return di(matchMedia('(pointer:coarse)').matches ? 'Un dedo: girar (con «Mover» elegido, mover). Dos dedos: mover, acercar y torcer. Toca un campo, una radioayuda o un bloque para saber qué es, o el suelo para ver su altura.' : 'Arrastra para girar en cualquier dirección. Con el botón derecho (o Mayús), mover; con «Mover» elegido, al revés. La rueda acerca. Pulsa un campo, una radioayuda o un bloque para saber qué es, o el suelo para ver su altura.', 9000);
    if (b.classList.contains('r3ca')) { const c = dlg.querySelector('.r3capas'); c.hidden = !c.hidden; b.setAttribute('aria-expanded', String(!c.hidden)); return; } if (!M) return; if (b.classList.contains('r3sg')) { st.sigue = !sg; guarda(); return sigueA(st.sigue); } if (b.classList.contains('r3pl')) { const v = !play; if (v) sigueA(false); vuela(v); if (!v && st.sigue) sigueA(true); return; } if (b.classList.contains('r3eda')) return edita(!ed.on); if (D.op) return mira3(D.op); if (D.fic) return CV().muestraCampo(D.fic, false); if (D.ed) return hazEd(D.ed); if (D.mp) { modoP = D.mp; return pintaMandos(); } if (D.a === 'entera') return entera(); if (D.fl || D.zz) return;
    // (un punto de vista solo cambia desde dónde se mira: el zoom y el sitio, los que tenías)
    if (D.pose) { vuela(false); if (st.sigue && yo) return sigueA(true, D.pose); const q = pose(D.pose); return anima({...cam, t: [cam.t[0], cam.t[1], campo?.zona ? cam.t[2] : zRuta()], az: q.az, el: q.el}); }
    if (D.ex) { st[campo?.zona ? 'exZ' : campo ? 'exC' : 'ex'] = +D.ex; ponEx(); } if (D.piel) { ponPl(D.piel); campo?.zona ? pielZ() : D.piel === 'foto' ? foto(vez) : piel(vez); } if (D.ob) { st.obj = st.obj.includes(D.ob) ? st.obj.filter(x => x !== D.ob) : [...st.obj, D.ob]; objetos(vez); } if (D.zo) { st.zonas = D.zo; toca = null; espacios(); } if (D.met) { const v = !st.met.length; st.met = con(D.met) ? st.met.filter(x => x !== D.met) : [...st.met, D.met]; if (campo?.zona) prevZ(); else if (v || !st.met.length || !met) prevision(vez); else etiquetas(); } if (D.g) { st.g = st.g.includes(D.g) ? st.g.filter(x => x !== D.g) : [...st.g, D.g]; espacios(); } guarda(); pintaCapas(); redibuja();
  });
  dlg.querySelector('.r3sl').addEventListener('input', e => { if (!M) return; vuela(false); sgT = performance.now() + 8000; if (sg) sg.dat = false; punto(+e.target.value); }); dlg.querySelector('.r3ry').onchange = e => { st[campo ? 'rayaC' : 'raya'] = e.target.checked; guarda(); redibuja(); }; dlg.querySelector('.r3ot3').onchange = e => { st.otras = e.target.checked; guarda(); if (M) { dibujaOtras(); etiquetas(); redibuja(); } }; dlg.querySelector('.r3rv').onchange = e => { st.revi = e.target.checked; guarda(); if (M) { etiquetas(); redibuja(); } }; dlg.querySelector('.r3co').onchange = e => { st.cortina = e.target.checked; guarda(); redibuja(); };
  dlg.addEventListener('close', () => { cierra(); const f = trasCampo; trasCampo = null; if (f && campo) setTimeout(f); }); dlg.addEventListener('keydown', e => e.stopPropagation());
}
// al cerrar se suelta la gráfica: los teléfonos solo dejan unas pocas ventanas 3D a la vez
function cierra() { vez++; PIS = []; cancelAnimationFrame(play); cancelAnimationFrame(sgR); sg = null; dlg.querySelector('.r3sg').hidden = true; dlg.querySelector('.r3sg').setAttribute('aria-pressed', 'false'); cancelAnimationFrame(pide); anima(null); play = null; pide = 0; clearInterval(cierra.t); M = null; Z = []; CH = []; DON.clear(); ET = []; OBJ = []; RV = []; FON = null; clearTimeout(vT); clearTimeout(vP); vT = vP = 0; vOc = false; NB = []; VI = []; met = av = null; toca = yo = null; ed = {on: false, sel: null, n: 0, arr: null}; dlg.querySelector('.r3edi').replaceChildren(); pintaEd(); const g = gl; gl = G = null; g?.getExtension('WEBGL_lose_context')?.loseContext(); const n = cv.cloneNode(false); cv.replaceWith(n); cv = n; gestos(); }
function arranca() {
  gl = cv.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'high-performance'}); if (!gl) throw new Error('sin WebGL2'); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (gl && dlg.open) msg('La gráfica se ha parado. Cierra esta ventana y vuelve a abrirla.'); });
  G = {p: Object.fromEntries(Object.keys(PRG).map(k => [k, programa(k)])), suelo: monton([3, 3]), ix: gl.createBuffer(), cort: monton([3, 4]), zon: monton([3, 4]), ray: monton([3, 4]), tex: gl.createTexture(), nix: 0, fsu: monton([3, 3]), fix: gl.createBuffer(), ftex: gl.createTexture(), nfix: 0, nub: monton([4, 3], true), nubV: new Float32Array(0), vie: monton([3, 4]), avi: monton([3, 3, 3]), pis: monton([3, 4])}; G.nada = gl.createVertexArray(); G.avi.sube(CV().cielo3d.avion()); for (const k of ['llu', 'otr', 'ruta', 'postes', 'cortL', 'caja', 'zonL', 'marca', 'tmp', 'rvfr', 'fro']) G[k] = monton([3, 3, 4, 1], true);
}
// los avisos, dentro de esta ventana: los normales de la app quedan detrás de ella
let diT = 0; const di = (t, ms) => { const i = dlg.querySelector('.r3inf'); toca = null; i.innerHTML = `<span>${esc(t)}</span>`; i.hidden = false; window.Carteles?.aspa(i, () => { clearTimeout(diT); i.hidden = true; }); window.Carteles?.cuenta(i, Date.now() + ms); clearTimeout(diT); diT = setTimeout(() => { if (i.querySelector(':scope > span')?.textContent === t) { i.hidden = true; window.Carteles?.cuenta(i, 0); } }, ms); redibuja(); };      // (con su aspa y sus segundos, #62)
const msg = t => { const m = dlg.querySelector('.r3msg'); m.textContent = t || ''; m.hidden = !t; };
function donde() { const e = CV().simEstado?.() || (CV().gpsPos && CV().vueloEstado?.()?.real ? {lat: CV().gpsPos.lat, lon: CV().gpsPos.lon, alt: CV().gpsPos.alt, trk: CV().gpsPos.trk} : null), hab = !!yo; yo = null; if (e && e.alt != null && M && dentroB(e, campo?.zona && FON ? FON.B : M.B)) yo = {p: [...M.loc(e.lat, e.lon), e.alt * FT], g: M.alt(e.lat, e.lon), az: (e.hdg ?? e.trk ?? 0) * D2R}; if (hab !== !!yo) { etiquetas(); botonSg(); if (yo && st.sigue && !sg && !ed.on && !play) sigueA(true); else if (!yo && sg) { sigueA(false); di('Tu avión ha salido de la zona de la maqueta.', 6000); } } if (yo || hab) redibuja(); }
const botonSg = () => { dlg.querySelector('.r3sg').hidden = !yo || ed.on; };
// lee la ruta y lo monta todo. sigue: es un cambio de la misma ruta (la cámara no se mueve y el terreno, si la ruta sigue cabiendo, tampoco)
async function monta(mia, sigue) {
  const R = CV().ruta, O = opSel(), [rel] = await Promise.all([O ? {real: true} : CV().perfil.relieve(R.pts, R.legAlt, R.kt()).catch(() => null) /* (sin relieve: lo dice «la bajada de la ruta es aproximada») */, CV().espacios?.ensure?.()]); if (mia !== vez) return; const Q = O ? null : CV().perfil.ruta(), N = O ? deOpcion(O.r) : {D: Q.D, wp: Q.wp, s: Q.s.map(p => ({...p, real: Q.real})), hitos: Q.hitos, pts: R.pts.map(p => Object.assign(Object.create(p), {q: null, o: p}))};
  OT = O ? op3.L.filter(o => o !== O).map(o => ({k: o.k, n: o.letra, c: claro3(o.c), s: deOpcion(o.r).s})) : laOtra(N.s); const S3 = [...N.s, ...OT.filter(o => !o.lejos).flatMap(o => o.s)];
  const b = M?.B, mg = b && [(b.n - b.s) * 0.02, (b.e - b.o) * 0.02], cabe = sigue && b && S3.every(p => p.lat > b.s + mg[0] && p.lat < b.n - mg[0] && p.lon > b.o + mg[1] && p.lon < b.e - mg[1]); let otro = false;
  if (!cabe) { const m = await maqueta(S3, mia, sigue ? () => {} : msg); if (!m || mia !== vez) return; if (m.mal === m.tot) { if (sigue) return di('No se ha podido cargar el relieve de la zona nueva.', 6000); return msg('No se ha podido cargar el relieve: hace falta internet. Cierra y vuelve a probar.'); } if (sigue && cam) { const c = [M.la + cam.t[1] / NM / 60, M.lo + cam.t[0] / NM / 60 / Math.cos(M.la * D2R)], t = m.loc(...c); cam.t[0] = t[0]; cam.t[1] = t[1]; } M = m; otro = true; }
  P = N; M.tope = Math.max(S3.reduce((m, p) => Math.max(m, p.alt), 0) + 3000, M.z1 / FT + 1500) * FT; if (otro && !sigue) ponEx(); if (otro) G.nix = suelo(); ruta(); if (!sigue) { const r = cv.getBoundingClientRect(); cv.width = Math.max(1, r.width); cv.height = Math.max(1, r.height); cam = pose('tres'); }
  pintaMandos();
  dlg.querySelector('.r3sl').max = P.s.length - 1; titula(); pintaOps(); if (otro || pl() === 'margen') await piel(mia); if (mia !== vez) return; espacios(); objetos(mia).catch(e => { console.error('objetos 3D', e); if (mia === vez) di(`No se han podido dibujar los campos y radioayudas: ${e.message}`, 6000); }); if (!sigue) msg(''); av = null; punto(sigue ? Math.min(sel, P.s.length - 1) : 0); prevision(mia).catch(e => { console.error('previsión 3D', e); if (mia === vez) pintaMet(`No se ha podido dibujar la previsión: ${e.message}`, true); }); if (otro && pl() === 'foto') foto(mia); if (!sigue || otro) { yo = null; donde(); } if (sigue) return; clearInterval(cierra.t); cierra.t = setInterval(donde, 1000);
  const ojo = []; if (M.mal) ojo.push(`falta parte del relieve (${M.mal} de ${M.tot} trozos)`); if (!CV().espacios?.n?.()) ojo.push('no se han podido cargar los espacios aéreos'); if (!rel?.real) ojo.push('la bajada de la ruta es aproximada'); if (ojo.length) di(`Ojo: ${ojo.join('; ')}.`, 7000);
}
function titula() { const R = CV().ruta, h = R.h, O = opSel(); dlg.classList.toggle('prepa', !O && h.prepa); dlg.querySelector('.r3cab h2').textContent = O ? `Opción ${O.letra} en 3D` : !h.hayAct ? 'La ruta en 3D' : h.cual === 'act' ? 'La activa en 3D' : 'La preparada en 3D'; dlg.querySelector('.r3nom').textContent = O ? O.t : `${R.nombre?.() || ''}${h.hayAct ? h.cual === 'act' ? ' · activa' : ' · preparada' : ''}`; }
// n: un punto de la revisión, para enseñarlo al abrir. o: las opciones de «Ruta óptima», en vez de la ruta
async function abre(n = 0, o = null) {
  if (!dlg?.open) { campo = null; op3 = o; modo(); }
  const R = CV().ruta; if (!op3 && (R?.pts?.length || 0) < 2) return CV().toast('Para verla en 3D hace falta una ruta con dos puntos o más.', 4000); if (!dlg) crea(); if (dlg.open) return; const mia = ++vez; dlg.showModal(); dlg.querySelector('.r3capas').hidden = true; dlg.querySelector('.r3ca').setAttribute('aria-expanded', 'false'); dlg.querySelector('.r3inf').hidden = true; dlg.querySelector('.r3rot').replaceChildren(); dlg.querySelector('.r3dat').textContent = ''; titula(); sel = 0; rvS = 0; msg('Preparando la ruta…'); pintaCapas();
  try { arranca(); } catch (e) { console.warn('ruta 3D', e); return msg('Este navegador no deja usar la gráfica (WebGL2) ahora mismo. Ciérralo del todo y vuelve a abrirlo.'); }
  try {
    await monta(mia); if (n && mia === vez) { const i = dlg.querySelector('.r3inf'); miraRv(n, null, i.hidden ? '' : i.textContent); }
  } catch (e) { console.error('ruta 3D', e); if (mia === vez) msg(`No se ha podido montar la vista: ${e.message}`); }
}
// ---------- un campo suelto, con lo que tiene alrededor ----------
const LADO = 8;      // NM de lado
// las pistas, como en la vista 3D (pista.js): del firme que es y pegadas al terreno. PIS: {E, h, l, cab: [las cabeceras, con su sitio], nota}
let PIS = []; const enUso = () => { const w = campo && !campo.zona && CV().vientos?.punto?.(campo.lat, campo.lon, CV().ahora(), null); return w && !w.vrb && w.kt >= 3 ? CV().pistas.evalua(campo, w).rw : null; };
async function pistasEn(mia) {
  const a = campo; await CV().planta.carga(a.pais === 'FR'); if (mia !== vez) return; const F = [], k = Math.cos(a.lat * D2R) * 111195; PIS = [];
  const alto = (x, y) => M.alt(M.la + y / NM / 60, M.lo + x / NM / 60 / Math.cos(M.la * D2R)), luz = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255 * 0.96);
  for (const p of CV().planta.pistas(a)) { if (p.sl) { PIS.push({...p, cab: []}); continue; }
    const u = [Math.sin(p.h * D2R) * p.l / 2, Math.cos(p.h * D2R) * p.l / 2], en = s => ({lat: a.lat + (p.c[1] + u[1] * s) / 111195, lon: a.lon + (p.c[0] + u[0] * s) / k}), A = en(-1), B = en(1), an = p.a || 20;
    for (const f of CV().pista3d.rasgos({a: A, b: B, ancho: an, sfc: p.s, na: p.E[0], nb: p.E[1]})) { const c = [...luz(f.properties.c), 1], R = f.geometry.coordinates[0].slice(0, -1).map(q => M.loc(q[1], q[0])); let T = []; const t = CV().espacios3d.triangula(R); for (let i = 0; i < t.length; i += 3) T.push(...trocea([R[t[i]], R[t[i + 1]], R[t[i + 2]]], 45)); for (const q of T) F.push(q[0], q[1], alto(q[0], q[1]) + 3, ...c); }
    PIS.push({...p, cab: [A, B].map((q, i) => p.E[i] && {t: esc(p.E[i]), p: [...M.loc(q.lat, q.lon), M.alt(q.lat, q.lon)]}).filter(Boolean)}); }
  G.pis.sube(F);
}
// lo de abajo: las pistas y, con viento, la que toca
function pieCampo() {
  if (!campo || !M) return; const w = CV().vientos?.punto?.(campo.lat, campo.lon, CV().ahora(), null), r = enUso(), R = campo.rw || [];
  if (campo.zona) return pieZona(w);
  dlg.querySelector('.r3dat').innerHTML = `${campo.elev != null ? `<b>${ft10(campo.elev / FT)} ft</b> ` : CV().elevTxt(campo) ? `<b>${esc(CV().elevTxt(campo))}</b><br>` : ''}${R.length ? R.map(q => `${esc(q.id || '—')}${q.len ? `, ${ft(q.len)} m` : ''}${q.sfc ? ` de ${esc(CV().pista3d.nombre(q.sfc))}` : ''}`).join(' · ') : 'Sin datos de pista'}${w ? `<br>Viento previsto ${w.vrb || w.dir == null ? 'variable' : `${String(w.dir).padStart(3, '0')}°`}, ${w.kt} kt${r ? `: de cara en la <b>${esc(r.id)}</b>` : ''}` : ''}`;
}
// los botones que son de una ruta no salen con un campo
function modo() {
  if (!dlg) return; dlg.classList.toggle('campo', !!campo); dlg.classList.toggle('zona', !!campo?.zona); dlg.setAttribute('aria-label', campo?.zona ? 'El mapa en 3D' : campo ? 'El campo en 3D' : 'La ruta en 3D'); const b = dlg.querySelector('[data-pose=detras]'); b.hidden = !!campo?.zona; b.textContent = campo ? 'En final' : 'Desde la salida'; b.title = campo ? 'Alineado con la pista, como llegando: la que da el viento de cara' : 'Mirando hacia el destino'; const t = dlg.querySelector('[data-a=entera]'); const c = dlg.querySelector('[data-zo=cruza]'); c.textContent = campo?.zona ? 'Todos' : campo ? 'Sobre el campo' : 'En tu camino'; c.title = campo?.zona ? 'Todos los de la zona que miras' : campo ? 'Los que tiene encima o a menos de 1,5 NM' : 'También los que quedan por encima, por debajo o a menos de 1,5 NM de la línea'; t.title = t.ariaLabel = campo?.zona ? campo.ambito.n : campo ? 'Ver el campo y sus alrededores enteros' : 'Ver la ruta entera';
}
async function montaCampo(mia) {
  const a = campo; await CV().espacios?.ensure?.(); if (mia !== vez) return; const m = await maqueta([a], mia, msg, LADO); if (!m || mia !== vez) return; if (m.mal === m.tot) return msg('No se ha podido cargar el relieve: hace falta internet. Cierra y vuelve a probar.');
  M = m; const t = M.alt(a.lat, a.lon) / FT, e = a.elev != null ? a.elev / FT : t; P = {D: 0, wp: [0], hitos: [], s: [{lat: a.lat, lon: a.lon, d: 0, leg: 0, alt: e, t, real: true}], pts: [Object.assign(Object.create(a), {q: null, o: a})]};
  M.tope = Math.max(e + 3000, M.z1 / FT + 1500) * FT; ponEx(); G.nix = suelo(); ruta(); const r = cv.getBoundingClientRect(); cv.width = Math.max(1, r.width); cv.height = Math.max(1, r.height); await pistasEn(mia); if (mia !== vez) return;
  cam = {az: ((PIS[0]?.h ?? 0) + 335) % 360, el: 26, d: Math.max(1500, Math.min(M.lado * 0.4, Math.max(0, ...PIS.filter(p => !p.sl).map(p => p.l)) * 2.6 || M.lado * 0.25)), t: [...P.s[0].p.slice(0, 2), P.s[0].p[2] * ex]}; pintaMandos(); await piel(mia); if (mia !== vez) return; espacios(); objetos(mia).catch(x => { console.error('objetos 3D', x); if (mia === vez) di(`No se han podido dibujar los campos y radioayudas: ${x.message}`, 6000); }); msg(''); av = null; sel = 0; pieCampo(); if (pl() === 'foto') foto(mia); yo = null; donde(); clearInterval(cierra.t); cierra.t = setInterval(donde, 1000);
  prevision(mia).catch(x => { console.error('previsión 3D', x); if (mia === vez) pintaMet(`No se ha podido dibujar la previsión: ${x.message}`, true); }).finally(() => { if (mia === vez) pieCampo(); });
  const ojo = []; if (M.mal) ojo.push(`falta parte del relieve (${M.mal} de ${M.tot} trozos)`); if (!PIS.length) ojo.push('no hay datos de sus pistas'); else if (PIS.some(p => p.sl)) ojo.push('no se sabe el largo de la pista, y no se dibuja'); else if (PIS.some(p => !p.real)) ojo.push(`el sitio exacto de ${PIS.length > 1 ? 'alguna pista' : 'la pista'} es aproximado: va centrada en las coordenadas del campo`); if (!CV().espacios?.n?.()) ojo.push('no se han podido cargar los espacios aéreos'); if (ojo.length) di(`Ojo: ${ojo.join('; ')}.`, 8000);
}
async function abreCampo(id) {
  const a = CV().byId?.[id]; if (!a) return; if (dlg?.open) { const v = !campo, o = op3; dlg.addEventListener('close', () => setTimeout(() => { abreCampo(id); trasCampo = v ? () => abre(0, o) : null; }), {once: true}); return dlg.close(); }      // (desde la ruta en 3D: al cerrar el campo se vuelve a ella)
  if (!dlg) crea(); dlg.classList.remove('prepa'); campo = a; op3 = null; OT = []; modo(); const mia = ++vez; dlg.showModal(); dlg.querySelector('.r3capas').hidden = true; dlg.querySelector('.r3ca').setAttribute('aria-expanded', 'false'); dlg.querySelector('.r3inf').hidden = true; dlg.querySelector('.r3rot').replaceChildren(); dlg.querySelector('.r3dat').textContent = '';
  dlg.querySelector('.r3cab h2').textContent = corto(a.n); dlg.querySelector('.r3nom').textContent = `En 3D${a.icao ? ` · ${a.icao}` : ''}`; sel = 0; rvS = 0; msg('Preparando el campo…'); pintaCapas(); CV().log?.('mapa', `${a.icao || a.id} en 3D`);
  try { arranca(); } catch (e) { console.warn('campo 3D', e); return msg('Este navegador no deja usar la gráfica (WebGL2) ahora mismo. Ciérralo del todo y vuelve a abrirlo.'); }
  try { await montaCampo(mia); } catch (e) { console.error('campo 3D', e); CV().log?.('ruta3d', `campo ${a.id}: ${e.message}`, 2); if (mia === vez) msg(`No se ha podido montar la vista: ${e.message}`); }
}
// ---------- el mapa en 3D (Capas → Vista → 3D), con el mismo visor ----------
// Un fondo con los tres países enteros, a grandes rasgos, y encima el cuadro que se mira (M), con el detalle que toca a esa distancia. Al acercarse, alejarse o moverse
// se carga otro cuadro en su sitio mientras se sigue viendo el de antes. Por los bordes, la altura y el color del cuadro se funden con los del fondo, para que no se
// note el corte. El zoom solo lo cambia quien mira. FON: la maqueta del fondo; cuando se ve todo, el cuadro es el propio fondo (M === FON)
// Abarca los países encendidos en Filtros → Países (con ninguno, los tres), y solo salen los campos y espacios aéreos de esos, como en el mapa plano
const PB = {ES: {s: 35, n: 44.2, o: -9.9, e: 4.9}, PT: {s: 36.6, n: 42.5, o: -9.9, e: -5.9}, FR: {s: 41, n: 51.5, o: -5.5, e: 9.9}}, PN = {ES: ['España', 40.1, -4.2], PT: ['Portugal', 39.6, -8.1], FR: ['Francia', 46.7, 2.4]}, CAN = {s: 27.1, n: 29.9, o: -18.7, e: -12.9};
const elegidos = () => { const L = Object.keys(PB).filter(k => CV().paisOn(k)); return L.length ? L : Object.keys(PB); }, suPais = k => elegidos().includes(k || 'ES');
const cajaDe = L => L.map(k => PB[k]).reduce((a, b) => ({s: Math.min(a.s, b.s), n: Math.max(a.n, b.n), o: Math.min(a.o, b.o), e: Math.max(a.e, b.e)}));
function ambitoDe(p) {
  const L = elegidos(), T = L.map(k => PN[k][0]), B = cajaDe(L), k = Math.cos(p.lat * D2R); if (L.includes('ES') && dentroB(p, CAN)) return {n: 'Ver Canarias entera', B: CAN};
  if (dentroB(p, B) || dentroB(p, cajaDe(Object.keys(PB))) || dentroB(p, CAN)) return {n: `Ver ${T.length > 1 ? `${T.slice(0, -1).join(', ')} y ${T.at(-1)} enteras` : L[0] === 'PT' ? 'Portugal entero' : `${T[0]} entera`}`, B, fuera: !dentroB(p, B)};
  return {n: 'Ver toda la zona', B: {s: p.lat - 3.5, n: p.lat + 3.5, o: p.lon - 3.5 / k, e: p.lon + 3.5 / k}};      // lejos de los tres (Azores, por ejemplo): lo que hay a unas 200 NM
}
const DMIN = 900;
let FON = null, sinT = -1e9, vT = 0, vP = 0, vOc = false, cuadros = 0; const FONS = new Map();      // FONS: los fondos ya hechos, para no volver a cargarlos al abrir otra vez
const dentroB = (p, B) => p.lat > B.s && p.lat < B.n && p.lon > B.o && p.lon < B.e;
const miraA = () => ({lat: M.la + cam.t[1] / NM / 60, lon: M.lo + cam.t[0] / NM / 60 / Math.cos(M.la * D2R)}), estira = () => Math.cos((M.la + cam.t[1] / NM / 60) * D2R) / Math.cos(M.la * D2R);
const fueraM = (x, y) => campo?.zona && FON ? !dentroB({lat: M.la + y / NM / 60, lon: M.lo + x / NM / 60 / Math.cos(M.la * D2R)}, FON.B) : Math.abs(x) > M.W / 2 || Math.abs(y) > M.H / 2;
// qué se enseña según el tamaño del cuadro. 1: relieve, fronteras, la ruta y los aeropuertos; 2: también los CTA y CTR; 3: todo lo que esté encendido en Capas
const nivel = () => !campo?.zona ? 3 : M.lado > 400 * NM ? 1 : M.lado > 130 * NM ? 2 : 3;
const mitad = () => 1 / Math.tan(FOV / 2 * (cv.width < cv.height ? 1 : 0.85));      // (la mitad de lo que se ve, a la distancia d, es d / mitad por el lado corto de la pantalla)
const dDe = nm => nm * NM / 2 * mitad(), dMax = () => FON.lado / 2 * mitad() * 1.5;
const limZ = () => { cam.d = Math.max(DMIN, Math.min(dMax(), cam.d)); const c = miraA(), B = FON.B, p = M.loc(Math.max(B.s, Math.min(B.n, c.lat)), Math.max(B.o, Math.min(B.e, c.lon))); cam.t[0] = p[0]; cam.t[1] = p[1]; };
const elDe = () => Math.round(42 + 16 * Math.max(0, Math.min(1, Math.log(cam.d / (100 * NM)) / Math.log(8))));      // de cerca, 42° sobre el horizonte; de lejos, hasta 58, que a ras no se vería el fondo
const tTodo = d => { const p = M.loc(FON.la, FON.lo); return [p[0], p[1] - (cv.width < cv.height ? 0.1 : 0.04) * d]; };
const dTodo = () => { const B = FON.B, as = cv.width / cv.height, s = Math.max(0.45, Math.sin(Math.abs(cam.el) * D2R)); return Math.min(dMax(), 1.08 * mitad() * Math.max((B.e - B.o) * 30 * NM * Math.cos(FON.la * D2R) / Math.max(1, as), FON.H / 2 * s * Math.min(1, as))); };
function enteraZ() { if (sg) { st.sigue = false; guarda(); sigueA(false); } const d = dTodo(), p = tTodo(d); anima({...cam, t: [p[0], p[1], cam.t[2]], d}); }
// en cada fotograma: cuánto se exagera la altura (más, cuanto más lejos: a escala de un país los montes no se verían), a qué altura está lo que se mira y si hace falta otro cuadro
function alPaso() {
  const e0 = st.exZ || 3, e = Math.max(e0, Math.min(Math.max(e0, 14), e0 * Math.sqrt(cam.d / (100 * NM)))); if (e !== ex) { cam.t[2] *= e / ex; ex = e; }
  if (!sg) { const c = miraA(), z = M.alt(c.lat, c.lon) * ex, v = z - cam.t[2]; if (Math.abs(v) > cam.d * 0.002) { cam.t[2] += v * 0.2; setTimeout(redibuja); } else cam.t[2] = z; }
  const t = `Altura exagerada: ×${n1(ex).replace(',0', '')}`, h = dlg.querySelector('.r3exn'); if (h.textContent !== t) h.textContent = t;
  if (!vT && !vOc) vT = setTimeout(() => { vT = 0; otroCuadro(); }, 220);
}
// el cuadro que toca: algo más ancho que lo que se ve. Cambia si se le queda grande o pequeño, o si se mira cerca de su borde
function toca3() {
  const c = miraA(), L = Math.max(6, cam.d * 1.25 / NM), T = FON.lado / NM; if (L > T * 0.42) return M === FON ? null : {entera: true};
  if (M !== FON) { const r = L / (M.lado / NM), f = Math.max(Math.abs(c.lat - M.la) * 60, Math.abs(c.lon - M.lo) * 60 * Math.cos(M.la * D2R)) * NM / M.lado; if (r > 0.6 && r < 1.65 && f < 0.2) return null; }
  return {...c, lado: L};
}
async function otroCuadro() {
  if (!M || !FON || !campo?.zona || vOc) return; const q = toca3(); if (!q) { const c = miraA(); if (Math.abs(c.lat - campo.lat) + Math.abs(c.lon - campo.lon) > 1e-4) { campo.lat = c.lat; campo.lon = c.lon; pieCampo(); } return; } vOc = true; const mia = ++vez;
  try { const m = q.entera ? FON : await cuadro(q, mia); if (m && mia === vez && M) ponCuadro(m, mia); }
  catch (e) { console.error('mapa 3D', e); CV().log?.('ruta3d', `cuadro del mapa 3D: ${e.message}`, 2); if (mia === vez) di(`No se ha podido cargar el detalle: ${e.message}`, 5000); }
  finally { if (mia === vez || !M) vOc = false; } redibuja();
}
async function cuadro(q, mia) {
  const m = await maqueta([q], mia, () => {}, q.lado); if (!m || mia !== vez) return null;
  if (m.mal === m.tot) { if (performance.now() - sinT > 60000) { sinT = performance.now(); di('Sin internet no llega el detalle de esta zona: se ve a grandes rasgos.', 6000); } await new Promise(r => setTimeout(r, 4000)); return null; }
  // la altura de los bordes, poco a poco hasta la del fondo; y fuera del cuadro, la del fondo
  const {NX, NY, hz, xs, ys} = m, F = FON; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const f = Math.min(i / (NX - 1), 1 - i / (NX - 1), j / (NY - 1), 1 - j / (NY - 1)) / 0.1; if (f < 1) { const g = f * f * (3 - 2 * f), h = F.alt(ys[j], xs[i]); hz[j * NX + i] = h + (hz[j * NX + i] - h) * g; } }
  const a = m.alt; m.alt = (la, lo) => dentroB({lat: la, lon: lo}, m.B) ? a(la, lo) : F.alt(la, lo); m.fon = [(m.x0 - F.x0) / (F.x1 - F.x0), (m.y0 - F.y0) / (F.y1 - F.y0), (m.x1 - m.x0) / (F.x1 - F.x0), (m.y1 - m.y0) / (F.y1 - F.y0)];
  m.pix = await color(m, mia); return m.pix && mia === vez ? m : null;
}
// el color de una maqueta: la foto (con la sombra del relieve, que de lejos la foto sola queda plana) o las alturas
async function color(m, mia) {
  const p = await pinta2(m, mia); if (!p || pl() !== 'foto') return p;
  const f = await foto3(m, mia); if (!f) return null; if (f.mal === f.tot) { if (!color.dicho) { color.dicho = true; di('No se ha podido cargar la foto aérea. Se ve el relieve por alturas.', 5000); } return p; }
  color.dicho = false; const al = Math.max(0, Math.min(0.8, Math.log2(m.mpx / 40) / 5)); if (al > 0) { const q = await pinta2(m, mia, true); if (!q) return null; const c = document.createElement('canvas'); c.width = q[0]; c.height = q[1]; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(q[2].buffer), q[0], q[1]), 0, 0); const g = f.c.getContext('2d'); g.globalCompositeOperation = 'multiply'; g.globalAlpha = al; g.drawImage(c, 0, 0, f.c.width, f.c.height); }
  return [f.c.width, f.c.height, f.c];
}
async function foto3(m, mia) {
  const {x0, x1, y0, y1} = m; let z = 16; while (z > 4 && ((x1 - x0) * 2 ** z + 1) * ((y1 - y0) * 2 ** z + 1) > (innerWidth < 700 ? 40 : 70)) z--; const n = 2 ** z, k = Math.min(1, 2048 / ((x1 - x0) * n * 256)), w = Math.round((x1 - x0) * n * 256 * k), h = Math.round((y1 - y0) * n * 256 * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#34506b'; g.fillRect(0, 0, w, h); const J = []; let mal = 0;
  for (let y = Math.floor(y0 * n); y <= Math.floor(y1 * n); y++) for (let x = Math.floor(x0 * n); x <= Math.floor(x1 * n); x++) J.push(new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { g.drawImage(im, (x - x0 * n) * 256 * k, (y - y0 * n) * 256 * k, 256 * k + 0.6, 256 * k + 0.6); ok(); }; im.onerror = () => { mal++; ok(); }; im.src = CV().vista.orto(z, x, y); }));
  await Promise.all(J); if (mia !== vez) return null; return {c, mal, tot: J.length};
}
// pone un cuadro nuevo en el sitio del que había. La cámara mira al mismo punto del mapa, desde el mismo sitio
function ponCuadro(m, mia) {
  const t0 = performance.now(), c = cam ? miraA() : {lat: campo.lat, lon: campo.lon}; if (!m.fon) m.fon = [0, 0, 1, 1]; M = m; cuadros++; if (cam) { const p = M.loc(c.lat, c.lon); cam.t[0] = p[0]; cam.t[1] = p[1]; } campo.lat = c.lat; campo.lon = c.lon;
  M.tope = Math.max(M.z1 / FT + 1500, 10000) * FT; M.reglas = []; if (M !== FON) { G.nix = suelo(); sube(...M.pix); M.pix = null; }      // (hasta 10.000 ft por lo menos: lo que se vuela en VFR)
  const t = M.alt(c.lat, c.lon) / FT; P = {D: 0, wp: [0], hitos: [], s: [{lat: c.lat, lon: c.lon, d: 0, leg: 0, alt: t, t, th: t, g: t * FT, real: true, p: [...M.loc(c.lat, c.lon), t * FT]}], pts: [Object.assign(Object.create(campo), {q: null, o: campo})]};
  fronteras(); rutasZ(); NB = []; VI = []; met = null; G.llu.sube([]); G.vie.sube([]); if (toca && nivel() === 1) toca = null; espacios(); if (yo) { yo = null; donde(); } objetosZ(mia); pieCampo(); francia(); prevZ(); pintaCapas(); redibuja(); const ms = Math.round(performance.now() - t0); if (ms > 250) CV().log?.('ruta3d', `cuadro de ${Math.round(M.lado / NM)} NM: ${ms} ms, ${Z.length} espacios`, 1); ponCuadro.ms = ms;
}
const objetosZ = mia => { if (nivel() < 3) RV = []; objetos(mia).catch(x => { console.error('objetos 3D', x); if (mia === vez) di(`No se han podido dibujar los campos y radioayudas: ${x.message}`, 6000); }); };
// Francia pesa y no viene de entrada: se carga la primera vez que se mira
async function francia() {
  const C = CV(), B = M.B; if (!suPais('FR') || C.paisCargado('FR') || francia.va) return; let hay = false; for (let j = 0; j <= 6 && !hay; j++) for (let i = 0; i <= 6 && !hay; i++) hay = C.paisAt?.(B.s + (B.n - B.s) * j / 6, B.o + (B.e - B.o) * i / 6) === 'FR'; if (!hay) return;
  francia.va = true; try { await C.loadPais('FR'); await C.espacios?.ensure?.(); } finally { francia.va = false; } if (!M || !campo?.zona) return; if (!C.paisCargado('FR')) return di('No se han podido cargar los campos ni los espacios aéreos de Francia.', 6000); espacios(); objetosZ(vez);
}
// las costas y fronteras, en fino, pegadas al relieve
let FRO = null;
async function traeFro() { if (FRO) return; const r = await fetch('data/fronteras.json'); if (!r.ok) throw new Error(`fronteras: ${r.status}`); FRO = Object.values(await r.json()).flat(); }
function fronteras() {
  const J = [], B = FON.B; for (const R of FRO || []) for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; if (!dentroB({lat: a[0], lon: a[1]}, B)) continue; const d = Math.hypot(b[0] - a[0], b[1] - a[1]), cer = dentroB({lat: a[0], lon: a[1]}, M.B) && M !== FON, n = cer ? Math.max(1, Math.min(24, Math.ceil(d * 60 * NM / M.lado * 60))) : 1; let u = null;
    for (let k = 0; k <= n; k++) { const la = a[0] + (b[0] - a[0]) * k / n, lo = a[1] + (b[1] - a[1]) * k / n, p = [...M.loc(la, lo), M.alt(la, lo) + 15]; if (u) J.push(...u, ...p, 1, 1, 1, 0.55, 1.2); u = p; } }
  G.fro.sube(J);
}
// tus rutas, con sus colores: la activa y la que no lo está
function rutasZ() {
  const R = CV().ruta, h = R?.h, L = []; OT = []; const una = (k, n, c, Q) => { if (!Q?.s?.length) return; let a = null; for (const p of Q.s) { const g = M.alt(p.lat, p.lon), b = [...M.loc(p.lat, p.lon), Math.max(p.alt * FT, g)]; if (a) L.push(...a, ...b, ...c, 1, 3.5); a = b; } const m = Q.s[Math.floor(Q.s.length / 2)]; OT.push({k, n, c: c.map(v => Math.min(1, v * 0.8 + 0.2)), s: Q.s, p: [...M.loc(m.lat, m.lon), m.alt * FT]}); };
  try { if ((R?.pts?.length || 0) > 1) una(h.cual, h.cual === 'act' ? 'Activa' : h.hayAct ? 'Preparada' : 'Tu ruta', h.cual === 'act' ? ACT : AZU, CV().perfil.ruta()); if (h?.hayAct && h.hayRec) { const k = h.cual === 'act' ? 'rec' : 'act'; una(k, k === 'act' ? 'Activa' : 'Preparada', k === 'act' ? ACT : AZU, R.con(k, () => CV().perfil.ruta())); } }
  catch (e) { console.error('rutas en el mapa 3D', e); CV().log?.('ruta3d', `rutas en el mapa 3D: ${e.message}`, 2); di('No se han podido dibujar tus rutas.', 5000); }
  G.otr.sube(L);
}
// la previsión, solo de cerca y cuando la cámara lleva un rato quieta: el servicio cuenta cada punto que se le pide
function prevZ() { clearTimeout(vP); vP = 0; if (!st.met.length) { NB = []; VI = []; met = null; G.llu.sube([]); G.vie.sube([]); etiquetas(); return pintaMet(); } if (nivel() < 3) return pintaMet('La previsión sale al acercarte.'); vP = setTimeout(() => { vP = 0; const mia = vez; prevision(mia).catch(x => { console.error('previsión 3D', x); if (mia === vez) pintaMet(`No se ha podido dibujar la previsión: ${x.message}`, true); }).finally(() => { if (mia === vez && campo) pieCampo(); }); }, 1500); }
function pintaFondo(K, u, solo) {
  const c = Math.cos(M.la * D2R), cf = Math.cos(FON.la * D2R), A = new Float32Array([c / cf, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (FON.lo - M.lo) * NM * 60 * c, (FON.la - M.la) * NM * 60, 0, 1]); gl.uniformMatrix4fv(u.uM, false, mul(K.VP, A)); gl.uniform1f(u.uK, solo ? 0 : 2);
  gl.bindTexture(gl.TEXTURE_2D, G.ftex); gl.bindVertexArray(G.fsu.vao); gl.drawElements(gl.TRIANGLES, G.nfix, gl.UNSIGNED_INT, 0);
}
async function pielZ() { const mia = ++vez; vOc = true; try { FON.pix = await color(FON, mia); if (!FON?.pix || mia !== vez) return; sube(...FON.pix, G.ftex); if (M !== FON) { const p = await color(M, mia); if (!p || mia !== vez) return; sube(...p); } espacios(); objetosZ(mia); prevZ(); } finally { if (mia === vez || !M) vOc = false; } }
function pieZona(w) {
  // un país apagado en Filtros no enseña ni campos ni espacios aéreos: que no parezca que no los hay
  const pa = nivel() > 1 && CV().paisAt?.(campo.lat, campo.lon); if (pa && PN[pa] && !suPais(pa) && !campo.dicho.has(pa)) { campo.dicho.add(pa); di(`${PN[pa][0]} no está encendid${pa === 'PT' ? 'o' : 'a'} en Filtros → Países: sus campos y espacios aéreos no salen.`, 7000); }
  const n = nivel(); dlg.querySelector('.r3dat').innerHTML = `En el centro, suelo a <b>${ft10(Math.max(0, M.alt(campo.lat, campo.lon)) / FT)} ft</b>${n === 1 ? '<br>Más cerca salen los espacios aéreos.' : n === 2 ? '<br>Más cerca salen los campos y lo demás.' : w ? `<br>Viento previsto ${w.vrb || w.dir == null ? 'variable' : `${String(w.dir).padStart(3, '0')}°`}, ${w.kt} kt` : ''}`;
}
async function montaZona(mia) {
  P = null;      // (hasta que esté el primer cuadro no se pinta nada)
  const a = campo, B = a.ambito.B, k = JSON.stringify(B); await Promise.all([CV().espacios?.ensure?.(), traeFro().catch(e => { console.error(e); CV().log?.('ruta3d', e.message, 2); a.sinFro = true; })]); if (mia !== vez) return;
  let F = FONS.get(k); if (!F) { F = await maqueta([a], mia, msg, null, B); if (!F || mia !== vez) return; if (F.mal === F.tot) return msg('No se ha podido cargar el relieve: hace falta internet. Cierra y vuelve a probar.'); if (!F.mal) FONS.set(k, F); }
  F.fon = null; msg('Pintando el mapa…'); if (!F.pix || F.piel !== pl()) { const p = await color(F, mia); if (!p || mia !== vez) return; F.pix = p; F.piel = pl(); } FON = F; G.nfix = suelo(F, G.fsu, G.fix); sube(...F.pix, G.ftex); PIS = []; G.pis.sube([]); G.caja.sube([]); for (const x of ['ruta', 'cort', 'cortL', 'postes']) G[x].sube([]);
  const r = cv.getBoundingClientRect(); cv.width = Math.max(1, r.width); cv.height = Math.max(1, r.height); M = F; F.fon = [0, 0, 1, 1]; ex = st.exZ || 3; cam = {az: 0, el: 42, d: 1, t: [...M.loc(a.lat, a.lon), 0]}; cam.d = Math.max(DMIN, Math.min(dMax(), dDe(a.lado))); if (a.todo) { cam.el = 58; cam.d = dTodo(); cam.t = [...tTodo(cam.d), 0]; } else cam.el = elDe();
  alPaso(); clearTimeout(vT); vT = 0; pintaMandos(); const q = toca3(); vOc = true; let m = F; try { if (q && !q.entera) { msg('Cargando el detalle…'); m = await cuadro(q, mia) || F; } } finally { if (mia === vez || !M) vOc = false; } if (mia !== vez) return;
  ponCuadro(m, mia); cam.t[2] = M.alt(campo.lat, campo.lon) * ex; msg(''); av = null; sel = 0; yo = null; donde(); clearInterval(cierra.t); cierra.t = setInterval(donde, 1000);
  const ojo = []; if (F.mal) ojo.push(`falta parte del relieve (${F.mal} de ${F.tot} trozos)`); if (a.sinFro) ojo.push('no se han podido cargar las fronteras'); if (!CV().espacios?.n?.()) ojo.push('no se han podido cargar los espacios aéreos'); if (ojo.length) di(`Ojo: ${ojo.join('; ')}.`, 8000);
}
async function abreZona() {
  const m = CV().map; if (!m) return; const c = m.getCenter(), b = m.getBounds(), k = Math.cos(c.lat * D2R), an = (b.getEast() - b.getWest()) * 60 * k, al = (b.getNorth() - b.getSouth()) * 60, lado = Math.max(4, Math.min(an, al));
  // con el mapa alejado, los países elegidos enteros; acercado a una zona, esa zona
  const p = {lat: c.lat, lon: c.lng}, amb = ambitoDe(p), Q = amb.B, todo = !!amb.fuera || Math.max(an / ((Q.e - Q.o) * 60 * Math.cos((Q.s + Q.n) / 2 * D2R)), al / ((Q.n - Q.s) * 60)) > 0.8, ini = todo ? {lat: (Q.s + Q.n) / 2, lon: (Q.o + Q.e) / 2} : p;
  const a = {zona: true, id: null, n: 'El mapa en 3D', ...ini, lado, todo, ambito: amb, dicho: new Set(), pais: CV().paisAt?.(ini.lat, ini.lon), rw: []};
  if (dlg?.open) dlg.close(); if (!dlg) crea(); dlg.classList.remove('prepa'); campo = a; op3 = null; OT = []; trasCampo = null; modo(); const mia = ++vez; dlg.showModal(); dlg.querySelector('.r3capas').hidden = true; dlg.querySelector('.r3ca').setAttribute('aria-expanded', 'false'); dlg.querySelector('.r3inf').hidden = true; dlg.querySelector('.r3rot').replaceChildren(); dlg.querySelector('.r3dat').textContent = '';
  dlg.querySelector('.r3cab h2').textContent = 'El mapa en 3D'; dlg.querySelector('.r3nom').textContent = ''; sel = 0; rvS = 0; msg('Preparando el mapa…'); pintaCapas(); CV().log?.('mapa', `mapa en 3D: ${Math.round(lado)} NM en ${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}`);
  try { arranca(); } catch (e) { console.warn('mapa 3D', e); return msg('Este navegador no deja usar la gráfica (WebGL2) ahora mismo. Ciérralo del todo y vuelve a abrirlo.'); }
  try { await montaZona(mia); } catch (e) { console.error('mapa 3D', e); CV().log?.('ruta3d', `mapa 3D: ${e.message}`, 2); if (mia === vez) msg(`No se ha podido montar la vista: ${e.message}`); }
}
CV().ruta3d = {CHISPA: PRG.chispa[1], get cortina() { return cortInfo; }, abre, abreZona, mira: mira3, get otras() { return OT.map(o => ({k: o.k, n: o.n, lejos: !!o.lejos, m: o.s.length})); }, get opcion() { return op3?.sel ?? null; }, abreCampo, get campo() { return campo; }, get zona() { return campo?.zona && FON ? {nivel: nivel(), lado: Math.round(M.lado / NM), entera: M === FON, ocupada: vOc, ex, c: miraA(), n: cuadros, ms: ponCuadro.ms} : null; }, get pistas() { return PIS; }, get on() { return !!dlg?.open; }, get cam() { return cam; }, get zonas() { return Z.map(z => z.it.n); }, get ed() { return ed; }, pintaEd, get listo() { return !!(M && (G?.nix || G?.nfix) && dlg.querySelector('.r3msg').hidden); }, get M() { return M; }, get P() { return P; }, get yo() { return yo; }, get obj() { return {n: OBJ.length, ve: ET.filter(t => t.obj && t.s).map(t => [t.obj.id, ...t.s.slice(0, 2).map(Math.round), t.e2.style.visibility !== 'hidden']), rutas: RV.length, msg: obN}; }, get sigue() { return sg && {...sg}; }, get vuelo() { return av && {p: av.p, ...VL}; }, get met() { return met && {...met, nubes: NB.length, viento: VI.map(x => x.v)}; }, pinta, poste: () => { const s = P.s[sel]; return vara([], s.p[0], s.p[1], s.g, s.p[2], [1, 1, 1], 1, 2)?.map(q => [Math.round(q.a / FT), Math.round(q.b / FT), q.z?.it.n || null]); }, get chispas() { return CH; }, get revi() { return ET.filter(t => t.rv).map(t => [t.rv.i, t.s?.map(Math.round), +P.s[t.sm].d.toFixed(1)]); }, get capas3d() { return {caras: G?.zon.n, rayas: G?.ray.n}; }};
}
