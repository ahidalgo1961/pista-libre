{
// Perfil vertical de la ruta: la ruta «vista de lado». En horizontal, la distancia recorrida (NM);
// en vertical, la altitud (ft). Dibuja el relieve, los espacios aéreos entre sus límites inferior y
// superior, la capa convectiva (si está activada), las nubes (previsión de Open-Meteo a la hora a la que pasas
// y, en los aeródromos con METAR, las capas observadas) y el perfil de vuelo: subida y bajada a 500 ft/min
// y crucero a la altitud elegida. También dice en qué espacios entras a esa altitud y si vas dentro de nubes.
const CV = () => window.CV, ord = (id, a = {}, c) => CV().ordenes.dedo(id, a, c);
// tu avión en el perfil: de lado, con el morro hacia donde vuelas y subiendo o bajando (el ángulo, exagerado para que se vea)
// a pantalla completa el perfil deja margen a los lados para que quepan las altitudes y tu avión entero
const margMini = () => CV().modos?.soloK === 'perfil' ? [44, 30] : [4, 4];
function avionLado(cx, cy, esc) {
  const s = CV().vueloEstado?.(), R = CV().ruta, i = s?.leg != null && !(R?.h?.hayAct && R.h.cual === 'rec') ? Math.max(0, Math.min((R?.pts?.length || 2) - 2, s.leg)) : null;
  const alreves = s && i != null && R?.pts?.length > 1 && Math.abs(((s.trk ?? s.hdg) - R.course(i) + 540) % 360 - 180) > 100;
  const ang = s ? Math.max(-22, Math.min(22, Math.atan2(s.vs || 0, Math.max(40, s.gs || s.tas || 80) * 101.27) * 180 / Math.PI * 3)) : 0;
  return `<g class="avlado" transform="translate(${(+cx).toFixed(1)} ${(+cy).toFixed(1)}) scale(${alreves ? -esc : esc} ${esc}) rotate(${(-ang).toFixed(1)})"><path class="avb" d="M-14-1.6L-15.6-7.4H-12.4L-8.6-2.6L-4.4-3.4C-3-5.6 3.6-5.8 5.8-2.8L12-1.6C13.6-1 13.6 1.5 12 2L3 3.1L-6 1.7L-14 .2Z"/><path class="avv" d="M-1.8-3.2C-.6-4.6 3-4.6 4.6-2.6L-1.6-2.3Z"/><path class="ava" d="M-4.6-6.4H4.4C5.6-6.3 5.6-4.9 4.4-4.8H-4.6Z"/><path class="avh" d="M14.2-5V5.2"/><circle class="avr" cx="-.6" cy="5" r="1.7"/><circle class="avr" cx="9.4" cy="4.6" r="1.4"/><path class="avt" d="M-.6 4V2.6M9.4 3.6V2"/></g>`;
}
const esc = s => CV().esc(s);
// los demás aviones, de lado: con el morro hacia donde van y subiendo o bajando; el que cruza, visto de frente
function trafLado(t, e) {
  if (Math.abs(t.along) <= 0.4) return `<g transform="scale(${e})"><path d="M-14-1.6H14V.6H2.6A2.8 2.8 0 1 1-2.6.6H-14Z"/></g>`;
  const ang = Math.max(-20, Math.min(20, Math.atan2(t.vs || 0, Math.max(40, t.kt || 80) * 101.27) * 180 / Math.PI * 3));
  return `<g transform="scale(${t.along < 0 ? -e : e} ${e}) rotate(${(-ang).toFixed(1)})"><path d="M-14-1.6L-15.6-7.4H-12.4L-8.6-2.6L-4.4-3.4C-3-5.6 3.6-5.8 5.8-2.8L12-1.6C13.6-1 13.6 1.5 12 2L3 3.1L-6 1.7L-14 .2Z"/></g>`;
}
const M2FT = 3.28084, R_NM = 3440.065, FPM = 500;
const rad = d => d * Math.PI / 180;
const fmt = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'});
const elevM = a => CV().elevDe(a), ftOf = a => (elevM(a) ?? 0) * M2FT;
const known = (pts, i) => { for (let d = 0; d < pts.length; d++) for (const j of [i - d, i + d]) if (elevM(pts[j]) != null) return ftOf(pts[j]); return 0; };
function distNm(a, b) {
  const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
}

// ---------- relieve ----------
// De las teselas de elevación «terrarium» (Mapzen/AWS, datos abiertos, las mismas de la vista 3D): gratis y sin límite
// de peticiones, unas 20 imágenes para una ruta de 300 NM. Antes venía del servicio de elevación de Open-Meteo, que
// gastaba su cupo gratuito (cada punto cuenta como una consulta) y dejaba sin viento ni previsión. Si una tesela no
// llega, esos puntos se piden a Open-Meteo, como antes.
let miniFallo = 0;
const elev = new Map();                    // "lat,lon" → m
const key = p => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
const ZT = 10, teselas = new Map();        // zoom 10: unos 120 m por píxel en España
function tesela(x, y) {
  const k = `${x}/${y}`;
  if (!teselas.has(k)) {
    if (teselas.size > 160) teselas.delete(teselas.keys().next().value);
    teselas.set(k, new Promise(res => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0); res(g.getImageData(0, 0, 256, 256).data); } catch { res(null); } };
      im.onerror = () => { teselas.delete(k); res(null); };
      im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZT}/${x}/${y}.png`;
    }));
  }
  return teselas.get(k);
}
async function altTesela(p) {
  const n = 2 ** ZT, la = rad(p.lat), xf = (p.lon + 180) / 360 * n, yf = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
  const x = Math.floor(xf), y = Math.floor(yf), d = await tesela(x, y); if (!d) return null;
  const i = (Math.min(255, Math.floor((yf - y) * 256)) * 256 + Math.min(255, Math.floor((xf - x) * 256))) * 4;
  return Math.max(0, d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768);   // (en el mar, 0)
}
async function loadTerrain(s) {
  const need = [...new Map(s.filter(p => !elev.has(key(p))).map(p => [key(p), p])).values()];
  const falta = [];
  await Promise.all(need.map(async p => { const m = await altTesela(p); if (m == null) falta.push(p); else elev.set(key(p), m); }));
  for (let i = 0; i < falta.length; i += 100) {
    const ch = falta.slice(i, i + 100);
    const r = await CV().fetchOM(`https://api.open-meteo.com/v1/elevation?latitude=${ch.map(p => p.lat.toFixed(4)).join(',')}&longitude=${ch.map(p => p.lon.toFixed(4)).join(',')}`, 30 * 86400e3);
    if (!r.ok) throw new Error('elevation ' + r.status);
    const j = await r.json();
    ch.forEach((p, k) => elev.set(key(p), j.elevation?.[k] ?? 0));
  }
}

// ---------- muestras a lo largo de la ruta ----------
// pts: puntos de la ruta; altOf(i): altitud del tramo i (ft); kt: velocidad. Devuelve {D, wp (distancias de los puntos), s, real}
// paso(i): a qué altitud se cruza el punto i, si se ha puesto (ruta.js); rapido: sin espacios aéreos, para dibujar mientras se arrastra
function build(pts, altOf, kt, paso, rapido) {
  const wp = [0];
  for (let i = 1; i < pts.length; i++) wp.push(wp[i - 1] + distNm(pts[i - 1], pts[i]));
  const D = wp[wp.length - 1], step = Math.max(0.5, D / 300), s = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil((wp[i] - wp[i - 1]) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const f = k / n;
      s.push({d: wp[i - 1] + (wp[i] - wp[i - 1]) * f, lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f,
        leg: i - 1, fb: known(pts, i - 1) + (known(pts, i) - known(pts, i - 1)) * f});
    }
  }
  let real = true;
  for (const p of s) {
    const m = elev.get(key(p));
    if (m == null) real = false;
    p.t = m != null ? m * M2FT : p.fb;                         // sin datos: recta entre las elevaciones de los campos
  }
  // despegue y aterrizaje a ras de suelo: la elevación del aeródromo o, si el punto no es un aeródromo
  // (punto VFR o de usuario), la del terreno en ese sitio
  const fpn = (CV().ruta?.descFpm?.() || FPM) * 60 / (CV().ruta?.descKt?.() || kt);   // bajada: ft por milla
  const fpnUp = (CV().ruta?.climbFpm?.() || FPM) * 60 / (CV().ruta?.climbKt?.() || kt);   // subida, con su velocidad y régimen
  // (la altura que se le haya puesto a un punto, nunca por debajo del suelo que tiene)
  const suelo = i => { const q = s.reduce((m, p) => Math.abs(p.d - wp[i]) < Math.abs(m.d - wp[i]) ? p : m, s[0]); return elev.has(key(q)) ? q.t : -Infinity; };
  const C = pts.map((_, i) => { const v = paso?.(i); return v == null ? null : Math.max(v, suelo(i)); }), E0 = C[0] ?? (elevM(pts[0]) != null ? ftOf(pts[0]) : s[0].t), E1 = C.at(-1) ?? (elevM(pts[pts.length - 1]) != null ? ftOf(pts[pts.length - 1]) : s[s.length - 1].t);
  // hasta dónde se puede subir en cada sitio: la altitud del tramo; más, si hay que llegar al punto por encima de ella (o se viene de uno más alto); y en el punto, la suya
  const tope = p => { const l = p.leg, a = l ? C[l] : E0, b = l + 2 < pts.length ? C[l + 1] : E1; let T = altOf(l); if (a != null) T = Math.max(T, a - (p.d - wp[l]) * fpn); if (b != null) { T = Math.max(T, b - (wp[l + 1] - p.d) * fpnUp); if (wp[l + 1] - p.d < 1e-6) T = Math.min(T, b); } else if (l + 2 < pts.length && wp[l + 1] - p.d < 1e-6) T = Math.min(T, altOf(l + 1)); return T; };   // (al punto se llega ya a la altitud del tramo siguiente, si es más bajo)
  const E = CV().espacios, groups = E?.routeGroups?.() || [];
  // perfil de vuelo: cada tramo a su altitud; las subidas empiezan en el punto de paso y las bajadas
  // terminan en él (se llega al tramo siguiente ya a su altitud), a FPM ft/min
  s.forEach((p, i) => {
    const T = tope(p);
    p.alt = i ? Math.min(T, s[i - 1].alt + (p.d - s[i - 1].d) * fpnUp) : E0;
  });
  for (let i = s.length - 1; i >= 0; i--) {
    const nx = i < s.length - 1 ? s[i + 1].alt + (s[i + 1].d - s[i].d) * fpn : E1;
    // …pero sin meterse en el monte: hasta pasar la última cresta no se baja de 500 ft por encima (lo que quede, se pierde sobre el campo)
    const cresta = s[i].d > 3 && s[i].d < D - 3 && elev.has(key(s[i])) ? s[i].t + 500 : -Infinity;
    s[i].alt = Math.min(s[i].alt, Math.max(cresta, nx));
  }
  s[0].alt = E0; s.at(-1).alt = E1;       // se sale y se llega a la altura del suelo (o a la puesta), aunque el tramo vaya más bajo o no dé tiempo a subir
  if (!rapido) for (const p of s) {
    p.sp = E?.hits ? [...E.hits(p.lat, p.lon, groups), ...(CV().notam?.hits(p.lat, p.lon) || []), ...(CV().actsHits?.(p.lat, p.lon) || [])].filter(it => it.l && it.u)
      .map(it => ({it, lo: E.ftAt(it.l, p.t), hi: E.ftAt(it.u, p.t)})) : [];
  }
  return {D, wp, s, real, hitos: hitos(s, wp, altOf)};
}
// los puntos del perfil que no son puntos de la ruta: dónde se acaba de subir, dónde se empieza a bajar y lo más alto a lo que se llega. Se buscan los cambios entre subir, ir
// llano y bajar (sin contar escalones de menos de 200 ft); el sitio exacto, donde se cruzan las dos rectas, porque las muestras van cada media milla o más
const HITO = {'1,0': ['Fin de subida', 'subida'], '0,-1': ['Empieza la bajada', 'bajada'], '-1,0': ['Fin de bajada', 'nivel'], '0,1': ['Empieza la subida', 'sube'], '1,-1': ['Lo más alto', 'cima'], '-1,1': ['Lo más bajo', 'fondo']};
function hitos(s, wp, altOf) {
  const m = i => (s[i + 1].alt - s[i].alt) / Math.max(1e-6, s[i + 1].d - s[i].d); let R = [];
  const junta = () => { const N = []; for (const r of R) { const u = N.at(-1); if (u && u.c === r.c) u.b = r.b; else N.push({...r}); } R = N; };
  for (let i = 0; i + 1 < s.length; i++) if (s[i + 1].d - s[i].d > 1e-6) { const v = m(i); R.push({c: v > 40 ? 1 : v < -40 ? -1 : 0, a: i, b: i + 1}); }
  junta(); for (const r of R) if (r.c && Math.abs(s[r.b].alt - s[r.a].alt) < 200) r.c = 0; junta();
  R = R.filter((r, k) => !(r.c === 0 && k && k < R.length - 1 && R[k - 1].c === -R[k + 1].c && s[r.b].d - s[r.a].d < 1.2));
  const med = r => { const L = []; for (let i = r.a; i < r.b; i++) L.push(m(i)); L.sort((x, y) => x - y); return L[L.length >> 1]; }, out = [];
  for (let k = 1; k < R.length; k++) {
    const A = R[k - 1], B = R[k], p = s[Math.max(A.a, A.b - 1)], q = s[Math.min(B.b, B.a + 1)], ma = med(A), mb = med(B); if (A.c === B.c || Math.abs(ma - mb) < 20) continue;
    const d = Math.max(p.d, Math.min(q.d, (q.alt - p.alt + ma * p.d - mb * q.d) / (ma - mb))), alt = p.alt + ma * (d - p.d); if (wp.some(w => Math.abs(w - d) < 0.4)) continue;
    const j = Math.max(1, s.findIndex(x => x.d >= d)), u = s[j - 1], v = s[j], f = (d - u.d) / Math.max(1e-6, v.d - u.d), pide = altOf(v.leg), t = HITO[`${A.c},${B.c}`];
    out.push({d, alt, leg: v.leg, lat: u.lat + (v.lat - u.lat) * f, lon: u.lon + (v.lon - u.lon) * f, t: u.t + (v.t - u.t) * f, n: t[0], k: t[1], ...(t[1] === 'cima' && pide - alt > 100 ? {pide} : {})});
  }
  return out;
}
const hitoTxt = h => `${h.n}: ${fmt(Math.round(h.alt / 10) * 10)} ft${h.pide ? `. El tramo está a ${fmt(h.pide)} ft, pero no da tiempo a llegar: hay que empezar a bajar antes` : ''}`;

// espacios en los que entras a la altitud del perfil, por tramo: [[{it, d}], …]
function inside(P, nLegs) {
  const out = Array.from({length: nLegs}, () => new Map());
  for (const p of P.s) for (const x of p.sp)
    if (x.lo <= p.alt + 1 && p.alt < x.hi && !out[p.leg].has(x.it)) out[p.leg].set(x.it, p.d);
  return out.map(m => [...m.keys()]);
}
// lo mínimo que pasas sobre el relieve
function clearance(P) {
  let min = null;
  for (const p of P.s) {
    if (p.d < 3 || p.d > P.D - 3) continue;                      // despegue y aterrizaje no cuentan
    const c = p.alt - p.t;
    if (!min || c < min.c) min = {c, d: p.d};
  }
  return min;
}

// ---------- ventana ----------
let dlg = null, cur = null, busy = false, vulLoading = false, zoom = 1;
function ensureDlg() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'pdlg';
  dlg.setAttribute('aria-label', 'Perfil vertical de la ruta');
  dlg.innerHTML = `<div class="phead"><b>Perfil vertical de la ruta</b>
      <label class="pstep">Crucero (todos) <button type="button" class="pdn" data-all aria-label="Bajar 500 ft todos los tramos">▼</button><input class="palt" type="number" min="500" max="19500" step="500" inputmode="numeric"><button type="button" class="pup" data-all aria-label="Subir 500 ft todos los tramos">▲</button> ft</label>
      <button type="button" class="p3d" title="La ruta entera en una maqueta del terreno, con los espacios aéreos en bloques">Ver en 3D</button>
      <button type="button" class="p3d pden" title="La densidad del aire en cada punto: pista necesaria, potencia y subida máxima">Densidad y pista</button>
      <button type="button" class="pclose">Cerrar ✕</button></div>
    <p class="psub"></p>
    <p class="pnub"></p>
    <p class="pnub phie"></p>
    <p class="pbui"></p>
    <div class="pchart"><div class="pzoom"><span>Zoom</span><button type="button" data-z="-" title="Alejar el perfil" aria-label="Alejar el perfil">−</button><b class="pzv">×1</b><button type="button" data-z="+" title="Acercar el perfil" aria-label="Acercar el perfil">+</button>
      <button type="button" data-z="0">Ver toda la ruta</button><span class="pvsel" role="group" aria-label="Viento previsto a cada altitud, a la hora a la que pasas"><span>Viento</span><button type="button" data-pv="0" title="Sin viento">No</button><button type="button" data-pv="af" title="De cara, de cola y cruzado, en nudos, según el rumbo de cada tramo">Cómo me afecta</button><button type="button" data-pv="ba" title="Las barbas de los mapas del tiempo, con el norte arriba">Barbas</button></span><small class="pzh">Pellizca con dos dedos o pulsa + y luego desliza a los lados</small></div>
    <p class="pvl"></p>
      <div class="pscw"><div class="pscroll"></div><svg class="pyax" aria-hidden="true"></svg><div class="pglobo" role="group" hidden></div></div>
      <p class="pinfo"></p><div class="pkey"></div></div>
    <div class="ptramos"></div>
    <details class="pedit"><summary>Editar los puntos de la ruta</summary><div class="pedl"></div></details>
    <div class="pleg"></div>
    <p class="pnote">Vista de lado: a la izquierda la salida, a la derecha la llegada; abajo, millas recorridas y hora local de paso (según la salida, la velocidad, la subida, la bajada y el viento previsto en cada tramo); a la izquierda, altitud en pies.
      Subida a la velocidad y el régimen de subida de la ruta; bajada a la velocidad y el régimen de bajada. Espacios aéreos de openAIP (los activados en Filtros o, si no hay ninguno,
      todos los útiles para VFR); los límites sobre el terreno (AGL) siguen el relieve y los niveles de vuelo se dibujan como si fueran pies QNH.
      Relieve: Open-Meteo (Copernicus DEM, 90 m). Buitres: la raya de puntos con buitres es el techo de la capa convectiva (las térmicas en las que
      planean) más 150 m de margen, a la hora a la que pasas por cada sitio según la salida y la velocidad; por debajo puede haber buitres, por encima
      es prácticamente imposible (con viento también planean en laderas). Nubes: previsión de nubosidad por niveles de Open-Meteo a la hora a la que pasas por cada sitio
      (cuanto más oscuro, más cubierto) y, en los aeródromos de la ruta con METAR, las capas observadas (FEW pocas, SCT dispersas, BKN muy nuboso, OVC cubierto).
      Orientativo: compruébalo en el AIP y los NOTAM, y la meteorología en AEMET, IPMA o Météo-France.</p>`;
  const pvPinta = () => { const m = vientoOn() ? vientoModo() : '0'; for (const b of dlg.querySelectorAll('[data-pv]')) b.setAttribute('aria-pressed', String(b.dataset.pv === m)); dlg.querySelector('.pvl').innerHTML = {0: '', af: 'Viento en nudos (kt): <b class="vt">→ te empuja</b>, <b class="vh">← te frena</b>. Debajo, el cruzado y de qué lado te viene.', ba: 'Viento en nudos (kt), con el <b>norte arriba</b>: el palo señala de dónde viene; raya larga, 10 kt; corta, 5; triángulo, 50. <b class="vt">Verde</b>, te empuja; <b class="vh">rojo</b>, te frena.'}[m]; };
  dlg.querySelector('.pvsel').addEventListener('click', e => { const b = e.target.closest('[data-pv]'); if (!b) return; localStorage.setItem('pistalibre-perfil-viento', b.dataset.pv); pvPinta(); draw(); }); pvPinta();
  document.body.append(dlg);
  dlg.querySelector('.pclose').onclick = () => dlg.close(); dlg.querySelector('.p3d').onclick = () => ord('ver.ruta_3d'); dlg.querySelector('.pden').onclick = () => ord('ver.densidad');
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  // cambiar el crucero general pone todos los tramos a esa altitud
  dlg.querySelector('.palt').onchange = e => { if (!ord('ruta.altitud', {pies: e.target.value}).ok) e.target.value = CV().ruta.alt(); draw(); };
  dlg.querySelector('.pglobo').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) globoHaz(b.dataset.g, +b.dataset.v); });
  dlg.addEventListener('close', () => { globo = null; });
  dlg.addEventListener('cancel', e => { if (globo) { e.preventDefault(); globo = null; svg(); } });      // Escape o «atrás» cierran primero el globo
  dlg.querySelector('.pscroll').addEventListener('scroll', () => ponGlobo(), {passive: true});
  dlg.querySelector('.pedl').addEventListener('click', e => {
    const b = e.target.closest('[data-ed]'); if (!b) return;
    CV().ruta.edit(b.dataset.ed, +b.dataset.k);
    if (b.dataset.ed === 'ins') { dlg.close(); return; }      // para insertar hay que tocar en el mapa
    if (CV().ruta.pts.length < 2) { dlg.close(); return; }
    draw();
  });
  // flechas ▲ ▼: suben o bajan 500 ft (más cómodo que escribir en el móvil)
  dlg.addEventListener('click', e => {
    const b = e.target.closest('.pup, .pdn'); if (!b) return;
    const R = CV().ruta, d = b.classList.contains('pup') ? 500 : -500;
    const lim = v => Math.max(500, Math.min(19500, Math.round(v / 500) * 500));
    if (b.hasAttribute('data-all')) { const v = lim(R.alt() + d); dlg.querySelector('.palt').value = v; ord('ruta.altitud', {pies: v}); }
    else ord('ruta.tramo.altitud', {tramo: +b.dataset.leg + 1, pies: lim(R.legAlt(+b.dataset.leg) + d)});
    draw();
    dlg.querySelector(b.hasAttribute('data-all') ? '.phead .' + b.className : `.ptramos .${b.className}[data-leg="${b.dataset.leg}"]`)?.focus();
  });
  dlg.querySelector('.ptramos').addEventListener('change', e => {
    const inp = e.target.closest('input[data-leg]'); if (!inp) return;
    ord('ruta.tramo.altitud', {tramo: +inp.dataset.leg + 1, ...(inp.value.trim() ? {pies: inp.value} : {})}); draw();
  });
  new ResizeObserver(() => dlg.open && cur && svg()).observe(dlg.querySelector('.pscw'));
  // zoom: botones, pellizco con dos dedos y Ctrl + rueda; con zoom, se desliza a los lados
  const sc = dlg.querySelector('.pscroll');
  dlg.querySelector('.pzoom').addEventListener('click', e => {
    const b = e.target.closest('[data-z]'); if (!b) return;
    setZoom(b.dataset.z === '0' ? 1 : b.dataset.z === '+' ? zoom * 2 : zoom / 2);
  });
  sc.addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = sc.getBoundingClientRect();
    setZoom(zoom * (e.deltaY < 0 ? 1.25 : 0.8), (e.clientX - r.left) / r.width);
  }, {passive: false});
  let pinch = null;
  const sep = t => Math.max(30, Math.abs(t[0].clientX - t[1].clientX));
  sc.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    const s = sc.querySelector('svg'), r = sc.getBoundingClientRect();
    pinch = {d: sep(e.touches), z: zoom, k: 1, s, w: s.getBoundingClientRect().width, left: sc.scrollLeft,
      ax: ((e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left) / r.width};
    s.setAttribute('preserveAspectRatio', 'none');
  }, {passive: false});
  sc.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    pinch.k = Math.max(1, Math.min(ZMAX, pinch.z * sep(e.touches) / pinch.d)) / pinch.z;
    pinch.s.style.width = pinch.w * pinch.k + 'px';         // mientras se pellizca, se estira el dibujo; al soltar se redibuja
    sc.scrollLeft = (pinch.left + pinch.ax * sc.clientWidth) * pinch.k - pinch.ax * sc.clientWidth;
  }, {passive: false});
  const finPinch = e => {
    if (!pinch || e.touches.length >= 2) return;
    const p = pinch; pinch = null;
    zoom = Math.max(1, Math.min(ZMAX, p.z * p.k));
    const left = sc.scrollLeft; svg(); sc.scrollLeft = left;
  };
  sc.addEventListener('touchend', finPinch); sc.addEventListener('touchcancel', finPinch);
  return dlg;
}

async function open() {
  const r = CV().ruta;
  if (!r || r.pts.length < 2) return CV().toast('Añade al menos dos puntos a la ruta para ver el perfil.');
  ensureDlg();
  zoom = 1;
  dlg.querySelector('.palt').value = r.alt();
  dlg.classList.toggle('prepa', r.h.prepa); if (!dlg.open) dlg.showModal(); dlg.querySelector('.phead b').textContent = `Perfil vertical de la ruta${!r.h.hayAct ? '' : r.h.cual === 'act' ? ' activa' : ' preparada'}`;
  await CV().espacios?.ensure?.();
  draw();
  if (busy) return;
  busy = true;
  try { await loadTerrain(cur.s); } catch { CV().toast('Sin conexión con el servicio de relieve: el terreno se dibuja aproximado.'); }
  busy = false;
  draw();
  r.render();          // los avisos de la ruta usan el mismo relieve
}

// ---------- el globo para partir el tramo, junto al dedo: {d}, la milla por la que se corta ----------
let globo = null, enDibujo = null;
const coma1 = v => v.toFixed(1).replace('.', ',');
const cercaDe = d => cur.wp.findIndex(w => Math.abs(w - d) < 1), tramoDe = d => Math.max(0, Math.min(cur.wp.length - 2, cur.wp.findIndex((w, i) => i < cur.wp.length - 1 && d < cur.wp[i + 1])));
function globoHaz(k, v) {
  if (!globo) return;
  if (k === 'x') globo = null;
  if (k === 'mueve') globo.d = Math.max(0, Math.min(cur.D, Math.round(globo.d + v)));
  if (k === 'parte') { const d = globo.d, i = tramoDe(d); globo = null; ord('ruta.partir', {tramo: i + 1, millas: d - cur.wp[i]}); return draw(); }
  svg(); dlg.querySelector(`.pglobo [data-g="${k}"][data-v="${v}"]`)?.focus();
}
function pintaGlobo() {
  const g = dlg.querySelector('.pglobo'); if (globo && globo.d > cur.D) globo = null; g.hidden = !globo; if (!globo) return;
  const p = enDibujo.en(globo.d), c = cercaDe(globo.d);
  g.innerHTML = `<div class="pgt"><span><b>${coma1(globo.d)} NM</b> · ${fmt(p.alt)} ft · margen ${fmt(p.alt - p.t)} ft${cur.real ? '' : ' (aprox.)'}</span><button type="button" class="pgx" data-g="x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <div class="pgb"><button type="button" data-g="mueve" data-v="-1" title="Mover el corte 1 NM hacia la salida" aria-label="Mover el corte 1 milla hacia la salida">◀</button><button type="button" class="si" data-g="parte"${c >= 0 ? ' disabled' : ''} title="Crear aquí un punto y poner cada trozo a su altitud">${c >= 0 ? 'Muy cerca de un punto' : '✂ Partir aquí'}</button><button type="button" data-g="mueve" data-v="1" title="Mover el corte 1 NM hacia la llegada" aria-label="Mover el corte 1 milla hacia la llegada">▶</button></div>`;
  ponGlobo();
}
// junto al punto, sin taparlo ni salirse del dibujo
function ponGlobo() {
  const g = dlg.querySelector('.pglobo'); if (!globo || !enDibujo || g.hidden) return; const sc = dlg.querySelector('.pscroll'), W = sc.clientWidth, H = enDibujo.H, x = enDibujo.x(globo.d) - sc.scrollLeft, y = enDibujo.y(enDibujo.en(globo.d).alt), w = g.offsetWidth, h = g.offsetHeight;
  g.style.visibility = x < 20 || x > W + 4 ? 'hidden' : '';
  const abajo = y + 26 + h <= H + 90, arriba = y - 26 - h >= -8;
  let L = Math.max(4, Math.min(W - w - 4, x - w / 2)), T = abajo ? y + 26 : arriba ? y - 26 - h : null; if (T == null) { T = Math.max(0, Math.min(H - h, y - h / 2)); L = x + 26 + w <= W ? x + 26 : Math.max(4, x - 26 - w); }
  g.style.left = `${L.toFixed(0)}px`; g.style.top = `${T.toFixed(0)}px`; aVista(g);
}
const aVista = g => { const b = g.getBoundingClientRect(), q = dlg.getBoundingClientRect(), m = b.bottom + 8 - Math.min(q.bottom, innerHeight); if (m > 0) dlg.scrollTop += m; };       // si queda por debajo de la ventana, la ventana se desplaza lo justo

function draw() {
  const r = CV().ruta;
  if (!dlg?.open || !r || r.pts.length < 2) return;
  cur = build(r.pts, r.legAlt, r.kt(), r.paso);
  cur.legs = inside(cur, r.pts.length - 1);
  const nm = p => esc(p.icao || p.n);
  { const h = `<p class="phint">↑ ↓ cambian el orden, ✕ quita el punto y ＋ cierra el perfil para que toques en el mapa los puntos que quieras meter después.</p>${r.editHtml()}`; const e = dlg.querySelector('.pedl'); if (e._h !== h) { e.innerHTML = h; e._h = h; } }
  dlg.querySelector('.ptramos').innerHTML = `<b>Altitud de cada tramo</b> <span class="phint">(pulsa ▲ ▼, escríbela o, en el dibujo, mantén pulsado el círculo o la línea de cada tramo y arrástralo arriba o abajo)</span>
    <div class="ptlist">${r.pts.slice(1).map((b, i) => `<label><span>${i + 1}. ${nm(r.pts[i])} → ${nm(b)}</span>
      <span class="pstep"><button type="button" class="pdn" data-leg="${i}" aria-label="Bajar 500 ft">▼</button><input data-leg="${i}" type="number" min="500" max="19500" step="500" inputmode="numeric" value="${r.legAlt(i)}"><button type="button" class="pup" data-leg="${i}" aria-label="Subir 500 ft">▲</button> ft</span></label>`).join('')}</div>`;
  dlg.querySelector('.pinfo').textContent = 'Toca el dibujo para ver qué hay en cada punto y partir ahí el tramo.';
  const c = clearance(cur), alts = [...new Set(r.pts.slice(1).map((_, i) => r.legAlt(i)))];
  dlg.querySelector('.psub').innerHTML = `${esc(r.pts.map(p => p.icao || p.n).join(' – '))} · ${cur.D.toFixed(0)} NM · ${alts.length > 1 ? 'altitudes' : 'crucero'} <b>${alts.map(fmt).join(' / ')} ft</b>` +
    (busy ? ' · <span class="pwait">cargando el relieve…</span>' : !cur.real ? ' · <span class="pbad">relieve aproximado (sin datos)</span>'
      : c ? ` · margen mínimo sobre el relieve: <b class="${c.c < 1000 ? 'pbad' : ''}">${fmt(c.c)} ft</b> (a ${c.d.toFixed(0)} NM)` : '');
  const legs = cur.legs.map((l, i) => {
    const a = r.pts[i], b = r.pts[i + 1];
    return `<li><b>${esc(a.icao || a.n)} → ${esc(b.icao || b.n)}</b> a ${fmt(r.legAlt(i))} ft: ${l.length ? l.map(it =>
      `<span style="border-color:${CV().espacios.gc(it.g).color}">${esc(it.n)}${it.c ? ` (${it.c})` : ''} ${esc(it.lo)}–${esc(it.hi)}${it.f.length ? ` · <b>${esc(it.f.join(', '))}</b>` : ''}</span>`).join(' ')
      : 'no entras en ningún espacio aéreo'}</li>`;
  }).join('');
  dlg.querySelector('.pleg').innerHTML = `<b>Espacios aéreos en los que entras a esas altitudes:</b><ul>${legs}</ul>`;
  svg();
}

// tu posición en el perfil grande: en el punto de la ruta más cercano (si estás a menos de 10 NM de ella), a tu altitud GPS
let yoEsc = null;
function pintaYo() {
  const el = dlg?.open && dlg.querySelector('.pyo'); if (!el || !yoEsc) return;
  const g = CV().gpsPos, {x, y, P, ymax, top, bot} = yoEsc;
  if (!g || Date.now() - g.t > 30000) { el.innerHTML = ''; return; }
  let best = null, bd = Infinity;
  for (const p of P.s) { const d = (p.lat - g.lat) ** 2 + ((p.lon - g.lon) * Math.cos(rad(g.lat))) ** 2; if (d < bd) { bd = d; best = p; } }
  const lejos = Math.sqrt(bd) * 60;
  if (!best || lejos > 10) { el.innerHTML = ''; return; }
  const alt = g.alt ?? best.alt, cx = x(best.d), cy = y(Math.min(alt, ymax)), dif = alt - best.alt;
  el.innerHTML = `<line x1="${cx}" x2="${cx}" y1="${top}" y2="${bot}" class="pyol"/>${avionLado(cx, cy, 1.25)}
    <text x="${cx + 12}" y="${cy - 10}" class="pyot">Tú · ${Math.round(alt / 10) * 10 >= 0 ? (Math.round(alt / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'}) : '–'} ft${Math.abs(dif) >= 100 ? ` (${dif > 0 ? '+' : '−'}${Math.abs(Math.round(dif / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'})})` : ''}${lejos >= 0.5 ? ` · a ${lejos.toFixed(1).replace('.', ',')} NM de la ruta` : ''}</text>
    <title>Tu posición (GPS${CV().gpsSim ? ' simulado' : ''}), a tu altitud GPS; entre paréntesis, lo que estás por encima o por debajo de la altitud planificada</title>`;
}
setInterval(pintaYo, 1000);
// el tráfico en el perfil pequeño: a su altitud (si va por encima de lo que se ve, arriba del todo con ▲) y más tenue cuanto más al lado
function trafMini(rp, wp, e) {
  const {x, y, ymax, W, H, a0, a1} = e;
  const puestos = [];   // los números que ya están: si otro cae encima, se queda sin él (manda el más cercano a tu línea)
  return traficoEnRuta(rp, wp).filter(t => t.d >= a0 && t.d <= a1).sort((a, b) => a.xt - b.xt).map(t => {
    const alto = t.ft > ymax, cx = Math.max(12, Math.min(W - 12, x(t.d))), cy = Math.max(17, y(Math.min(t.ft, ymax))), izq = cx > W - 70;
    const tx = cx + (izq ? -26 : 26), ty = cy + 6, cabe = !puestos.some(([a, b]) => Math.abs(a - tx) < 36 && Math.abs(b - ty) < 11); if (cabe) puestos.push([tx, ty]);
    return `<g class="ptrf mptrf${t.nivel ? ' al-' + t.nivel : ''}" transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})" fill="${t.color}" opacity="${t.nivel ? 1 : Math.max(0.5, 1 - t.xt / 10).toFixed(2)}"><title>${esc(t.nombre)} · ${fmt(Math.round(t.ft / 100) * 100)} ft · a ${t.xt.toFixed(1).replace('.', ',')} NM a la ${t.izq ? 'izquierda' : 'derecha'}</title>${t.nivel ? '<circle r="10"/>' : ''}${trafLado(t, 0.62)}`
      + (!cabe ? '</g>' : `<text x="${izq ? -10 : 10}" y="${cy > H - 14 ? -3 : 9}" text-anchor="${izq ? 'end' : 'start'}">${alto ? '▲' : ''}${fmt(Math.round(t.ft / 100) * 100)}</text></g>`);
  }).reverse().join('');
}
// tráfico en vivo (trafico.js) proyectado sobre la ruta: distancia a lo largo de la ruta, distancia al lado y sentido
function traficoEnRuta(rp, wp) {
  const T = CV().trafico;
  if (!T?.on) return [];
  const out = [];
  for (const a of T.lista()) {
    if (a.tierra || a.ft == null || (a.mio && CV().gpsPos)) continue;
    let best = null;
    for (let i = 0; i < rp.length - 1; i++) {
      const o = rp[i], b = rp[i + 1], k = Math.cos(o.lat * Math.PI / 180);
      const ve = (b.lon - o.lon) * 60 * k, vn = (b.lat - o.lat) * 60, e = (a.lon - o.lon) * 60 * k, n = (a.lat - o.lat) * 60;
      const L2 = ve * ve + vn * vn; if (!L2) continue;
      const t = (e * ve + n * vn) / L2; if (t < -0.02 || t > 1.02) continue;
      const cr = (ve * n - vn * e) / Math.sqrt(L2);
      if (!best || Math.abs(cr) < best.xt) {
        const tr = (a.trk ?? 0) * Math.PI / 180, mv = a.kt > 15 && a.trk != null;
        best = {d: wp[i] + Math.max(0, Math.min(1, t)) * (wp[i + 1] - wp[i]), xt: Math.abs(cr), izq: cr > 0,
          along: mv ? (Math.sin(tr) * ve + Math.cos(tr) * vn) / Math.sqrt(L2) : 0};
      }
    }
    if (best && best.xt <= 5) out.push({...a, ...best});
  }
  return out;
}

const ZMAX = 16;
// cambia el zoom manteniendo a la vista el mismo sitio (ax: dónde está ese sitio en la ventana, de 0 a 1)
function setZoom(z, ax = 0.5) {
  const sc = dlg.querySelector('.pscroll'), bw = sc.clientWidth, frac = (sc.scrollLeft + ax * bw) / Math.max(1, sc.scrollWidth);
  zoom = Math.max(1, Math.min(ZMAX, z));
  svg();
  sc.scrollLeft = frac * sc.scrollWidth - ax * bw;
}
const svgMejor = R => R.pts.slice(1).some((_, i) => R.mejorAlt?.(i));
const vientoOn = () => localStorage.getItem('pistalibre-perfil-viento') !== '0', vientoModo = () => localStorage.getItem('pistalibre-perfil-viento') === 'ba' ? 'ba' : 'af';
// El viento en un punto del dibujo, de una de estas dos maneras:
// · af, cómo te afecta: en el perfil se vuela hacia la derecha, así que la flecha solo puede ir a favor (→, de cola) o en contra (←, de cara), con esos nudos; debajo, el cruzado y de qué lado viene.
// · ba, la barba de los mapas del tiempo: el norte arriba, el palo hacia donde viene el viento, y en la punta una raya larga por cada 10 kt, una corta por 5 y un triángulo por 50.
// En las dos: verde si te empuja 5 kt o más, rojo si te frena 5 o más y gris si es casi todo cruzado. mini: el perfil pequeño, sin la segunda línea
function vientoEn(w, trk, mini) {
  const r = (w.dir - trk) * Math.PI / 180, cara = Math.round(w.kt * Math.cos(r)), cruz = Math.round(w.kt * Math.sin(r)), n = Math.abs(cara), c = Math.abs(cruz), lado = cruz > 0 ? 'dcha' : 'izq', cls = w.kt < 3 ? 'vc' : cara >= 5 ? 'vh' : cara <= -5 ? 'vt' : 'vx', p3 = CV().vientos.p3;
  const t = `${p3(w.dir)}°/${w.kt} kt: ${n < 1 ? 'ni de cara ni de cola' : `${cara > 0 ? 'de cara' : 'de cola'} ${n} kt`}${c < 1 ? '' : `, cruzado ${c} kt de la ${cruz > 0 ? 'derecha' : 'izquierda'}`}`; let g;
  if (vientoModo() === 'ba') {
    if (w.kt < 3) g = '<circle r="3.5" class="vo"/><circle r="1.2"/>';
    else { let k = Math.round(w.kt / 5) * 5, y = -19, q = ''; const L = mini ? 15 : 19; y = -L; if (k >= 50) { for (; k >= 50; k -= 50) { q += `<path d="M0 ${y}L8.500 ${y + 1.5}L0 ${y + 4.5}Z"/>`; y += 5.5; } y += 1; } for (; k >= 10; k -= 10) { q += `<path class="vb" d="M0 ${y}L8.500 ${y - 3.5}"/>`; y += 3.4; } if (k >= 5) { if (y === -L) y += 3.4; q += `<path class="vb" d="M0 ${y}L4.600 ${y - 1.9}"/>`; } g = `<g transform="rotate(${w.dir})"><path class="vb" d="M0 0V${-L}"/>${q}</g><circle r="1.8"/>`; }
    return {cls, t, g: `<g transform="translate(0,${mini ? 0 : -2})">${g}</g>${mini ? '' : `<text y="${Math.cos(w.dir * Math.PI / 180) < -0.3 ? 30 : 13}">${p3(w.dir)}/${w.kt}</text>`}`, y0: -23, y1: Math.cos(w.dir * Math.PI / 180) < -0.3 ? 33 : 16, an: 24};
  }
  const l = 7 + Math.min(n, 40) / 40 * (mini ? 7 : 12), s = cara > 0 ? -1 : 1, fl = n < 3 ? '' : `<line x1="${-l * s}" x2="${(l - 4) * s}"/><path d="M${l * s} 0L${(l - 7) * s} -4.500L${(l - 7) * s} 4.500Z"/>`;
  if (mini) return {cls, t, g: `${fl || '<circle r="2"/>'}<text y="-7">${n} kt</text>`};
  return {cls, t, g: w.kt < 3 ? '<circle r="2.5" cy="-6"/><text y="9">calma</text>' : `${fl && `<g transform="translate(0,-7)">${fl}</g>`}${n < 3 ? '' : `<text y="9">${n} kt</text>`}${c < 3 ? '' : `<text y="${n < 3 ? 4 : 20}" class="vz">cruz. ${c} ${lado}</text>`}`, y0: -13, y1: c < 3 ? 12 : 23, an: 31};
}
// Nubes con forma de nube: cada capa prevista se llena de cúmulos sueltos, tantos como diga la cobertura (si está cubierto, se tocan), con la base
// casi plana y la copa redondeada. La forma sale de una cuenta fija: no bailan al redibujar. Detrás, el cielo, para que se vean blancas
function dibujaNubes(bandas, id, W, y0, y1, x0 = 0) {
  let sem = 7, n = 0; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647, f1 = v => v.toFixed(1);
  let h = `<defs><linearGradient id="cielo${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3f6"/><stop offset="1" stop-color="#f3f8fd"/></linearGradient>
    <linearGradient id="nube${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f1f5fa"/><stop offset="1" stop-color="#a9b9cd"/></linearGradient></defs>
    <rect x="${x0}" y="${f1(y0)}" width="${W - x0}" height="${f1(Math.max(0, y1 - y0))}" fill="url(#cielo${id})" class="pskybg"/>`;
  const nube = (cx, base, an, al, op) => {                      // una nube: arcos por arriba y base casi recta
    const k = Math.max(4, Math.min(8, Math.round(an / Math.max(7, al * .55)))), x0 = cx - an / 2; let px = x0, py = base - al * .12, d = `M${f1(px)} ${f1(py)}`;
    for (let i = 1; i <= k; i++) { const u = i / k, qx = x0 + an * Math.min(1, u + (i < k ? (az() - .5) * .5 / k : 0)), qy = i === k ? base - al * .12 : base - al * (.2 + .58 * Math.sin(Math.PI * Math.min(.95, u)) * (.7 + .3 * az())), r = Math.hypot(qx - px, qy - py) * (.54 + .08 * az()); d += `A${f1(r)} ${f1(r)} 0 0 1 ${f1(qx)} ${f1(qy)}`; px = qx; py = qy; }
    return `<path d="${d}Q${f1(px)} ${f1(base)} ${f1(px - an * .1)} ${f1(base)}H${f1(x0 + an * .1)}Q${f1(x0)} ${f1(base)} ${f1(x0)} ${f1(base - al * .12)}Z" fill="url(#nube${id})" fill-opacity="${op.toFixed(2)}" class="pnube"/>`; };
  bandas.forEach((b, bi) => {
    sem = 1013 * (bi + 3) + Math.round(b.c) * 31; const alto = Math.max(7, b.y1 - b.y0), filas = Math.max(1, Math.min(4, Math.round(alto / 42))), al = alto / filas, cub = b.c / 100;
    for (let q = 0; q < filas; q++) { const paso = Math.max(20, Math.min(110, al * 2.1)), m = Math.max(1, Math.round((b.x1 - b.x0) / paso)), an = (b.x1 - b.x0) / m;
      for (let i = 0; i < m && n < 260; i++) { if (az() > .12 + cub * 1.05) continue; n++;
        const t = .75 + .5 * az(), w = Math.max(16, Math.min(an, paso) * (.7 + .75 * cub) * t), hh = al * (.62 + .38 * az());
        h += nube(b.x0 + (i + .5 + (az() - .5) * .5) * an, b.y0 + (q + 1) * al - az() * al * .1, w, hh, .62 + .36 * cub); } }
    h += `<rect x="${f1(b.x0)}" y="${f1(b.y0)}" width="${f1(Math.max(1, b.x1 - b.x0))}" height="${f1(alto)}" fill="#fff" fill-opacity="0"><title>${b.t}</title></rect>`;
  });
  return h;
}
function svg() {
  const box = dlg.querySelector('.pscroll'), P = cur, R = CV().ruta, alt = Math.max(...R.pts.slice(1).map((_, i) => R.legAlt(i)));
  const BW = Math.max(300, box.clientWidth), W = Math.round(BW * zoom), H = BW < 600 ? 336 : 356, L0 = 50, R0 = 12, T0 = 42, B0 = 40;
  // hora a la que pasas por cada sitio (salida + velocidad de cada tramo)
  const tw = R.times?.() || [];
  for (const p of P.s) {
    const t = tw[p.leg], len = P.wp[p.leg + 1] - P.wp[p.leg], f = len ? (p.d - P.wp[p.leg]) / len : 0;
    p.ms = t ? t[0] + (t[1] - t[0]) * f : null;
  }
  // techo de los buitres a tu hora de paso: la capa convectiva (térmicas) + margen. Por debajo puede haber buitres; por encima, no
  const cap = CV().capas;
  if (cap?.vultureTop && !cap.techosOk && !vulLoading) { vulLoading = true; cap.loadTechos().then(() => { vulLoading = false; if (cap.techosOk) draw(); }); }
  for (const p of P.s) {
    p.vt = cap?.vultureTop && p.ms ? cap.vultureTop(p.lat, p.lon, p.ms) : null;
    p.cv = p.vt && !p.vt.sin && p.vt.ft > p.t ? p.vt.ft : null;
  }
  const maxT = Math.max(...P.s.map(p => p.t)), maxV = Math.max(0, ...P.s.map(p => p.cv ?? 0));
  const ymax = Math.min(25000, Math.ceil((Math.max(alt, maxT, maxV) + 2500) / 1000) * 1000);
  const x = d => L0 + d / P.D * (W - L0 - R0), y = f => T0 + (1 - Math.max(0, Math.min(ymax, f)) / ymax) * (H - T0 - B0);
  const pts = (arr, fx, fy) => arr.map(p => `${x(fx(p)).toFixed(1)},${y(fy(p)).toFixed(1)}`).join(' ');
  let g = '';
  // rejilla y ejes
  const ys = ymax <= 6000 ? 1000 : ymax <= 14000 ? 2000 : 5000;
  for (let f = 0; f <= ymax; f += ys) g += `<line x1="${L0}" x2="${W - R0}" y1="${y(f)}" y2="${y(f)}" class="pg"/><text x="${L0 - 4}" y="${y(f) + 4}" class="pyl">${fmt(f)}</text>`;
  // eje de abajo, en dos filas: millas desde la salida y hora (local) a la que pasas por ahí
  const hm = ms => new Date(ms).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'});
  const tAt = d => { const i = Math.max(0, P.wp.findIndex((w, k) => k < P.wp.length - 1 && d <= P.wp[k + 1])), t = tw[i];
    if (!t) return null; const len = P.wp[i + 1] - P.wp[i]; return t[0] + (t[1] - t[0]) * (len ? Math.max(0, Math.min(1, (d - P.wp[i]) / len)) : 0); };
  const ejes = `<text x="4" y="${H - B0 + 14}" class="pxu">NM</text>${tw.length ? `<text x="4" y="${H - 6}" class="pxu pxth">hora</text>` : ''}`;
  g += `<line x1="${L0}" x2="${W - R0}" y1="${H - B0 + 19}" y2="${H - B0 + 19}" class="pg"/>`;
  const yax = g.replace(/<line[^>]*\/>/g, '') + `<text x="4" y="14" class="pyl0">ft</text>` + ejes;        // fijo a la izquierda cuando hay zoom
  const xs = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(v => P.D / v <= 8 * zoom && v >= (zoom > 1 ? 1 : 5)) || 500;
  // en las horas, el paso de las marcas es el de las millas, pero sin que los rótulos se monten (unos 44 px cada uno)
  const sx = Math.max(1, Math.ceil(44 / (xs / P.D * (W - L0 - R0))));
  for (let d = 0, k = 0; d <= P.D; d += xs, k++) {
    g += `<text x="${x(d)}" y="${H - B0 + 14}" class="pxl">${d}</text>`;
    const t = tAt(d); if (t != null && k % sx === 0 && x(d) < W - R0 - 44) g += `<text x="${x(d)}" y="${H - 6}" class="pxl pxt">${hm(t)}</text>`;
  }
  { const t = tAt(P.D); if (t != null) g += `<text x="${W - R0}" y="${H - 6}" class="pxl pxt pxr">${hm(t)}</text>`; }
  g += `<text x="4" y="14" class="pyl0">ft</text>` + ejes;
  const vruns = [];
  { let run = [];
    for (const p of P.s) { if (p.cv != null) run.push(p); else { if (run.length > 1) vruns.push(run); run = []; } }
    if (run.length > 1) vruns.push(run); }
  // con la capa «Altura de los buitres» activa, además se rellena la zona donde puede haberlos
  if (cap?.on.conv) for (const run of vruns) g += `<polygon class="pconv" points="${pts(run, p => p.d, p => p.cv)} ${pts([...run].reverse(), p => p.d, p => p.t)}"/>`;
  // nubes previstas (Open-Meteo, a la hora de paso): un bloque por cada trozo de ruta con la misma previsión
  const V = CV().vientos;
  for (const p of P.s) {
    const len = P.wp[p.leg + 1] - P.wp[p.leg], f = len ? (p.d - P.wp[p.leg]) / len : 0;
    p.cl = V?.clouds && p.ms ? V.clouds(p.leg, f, p.ms) : null;
  }
  const bandas = [];
  for (let i = 0; i < P.s.length;) {
    const k = P.s[i].cl?.k; let j = i;
    while (j + 1 < P.s.length && P.s[j + 1].cl?.k === k) j++;
    const d0 = i ? (P.s[i - 1].d + P.s[i].d) / 2 : 0, d1 = j < P.s.length - 1 ? (P.s[j].d + P.s[j + 1].d) / 2 : P.D;
    for (const c of P.s[i].cl?.layers || []) {
      if (c.lo >= ymax) continue;
      bandas.push({x0: x(d0), x1: x(d1), y0: y(c.hi), y1: y(c.lo), c: c.c, t: `Nubes ${c.c} % entre ${fmt(c.lo)} y ${fmt(c.hi)} ft`});
    }
    i = j + 1;
  }
  g = dibujaNubes(bandas, 'g', W - R0, T0, y(0), L0) + g;
  // viento previsto por altitudes, a la hora a la que pasas (vientoEn). Se coloca al final, cuando ya se sabe dónde van los rótulos: donde se pisarían, no se pinta
  let hayV = false; const VV = [];
  if (vientoOn() && V?.en) {
    const cols = Math.max(2, Math.floor((W - L0 - R0) / 68)), hueco = f => y(0) - y(f), paso = [1000, 2000, 3000, 5000].find(f => hueco(f) >= (vientoModo() === 'ba' ? 46 : 40)) || 5000;
    for (let c = 0; c < cols; c++) {
      const d = (c + 0.5) / cols * P.D, p = P.s.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a);
      if (!p.ms) continue;
      const len = P.wp[p.leg + 1] - P.wp[p.leg], f = len ? (p.d - P.wp[p.leg]) / len : 0, trk = R.course(p.leg);
      for (let ft = paso; ft <= Math.min(ymax - paso / 2, 18000); ft += paso) {
        if (ft < p.t + 300) continue;
        const w = V.en(p.leg, f, p.ms, ft); if (!w) continue;
        hayV = true; const q = vientoEn(w, trk), X = x(p.d), Y = y(ft); if (Y + q.y0 < T0 + 16) continue;
        VV.push({X, a: x(P.wp[p.leg]), z: x(P.wp[p.leg + 1]), b: [X - q.an, Y + q.y0, X + q.an, Y + q.y1], h: dx => `<g class="pv ${q.cls}" transform="translate(${(X + dx).toFixed(1)},${Y.toFixed(1)})">${q.g}<title>${fmt(ft)} ft, hacia las ${hm(p.ms)}: ${q.t}</title></g>`});
      }
    }
    g += '<g class="pvs">@VIENTO@</g>';
    // altitud recomendada de cada tramo (la del 💡 del panel de la ruta)
    for (let i = 0; i < P.wp.length - 1; i++) {
      const m = R.mejorAlt?.(i); if (!m || m.H > ymax) continue;
      const x0 = x(P.wp[i]) + 6, x1 = x(P.wp[i + 1]) - 6;
      g += `<g class="pmejor"><line x1="${x0}" x2="${x1}" y1="${y(m.H)}" y2="${y(m.H)}"/><text x="${(x0 + x1) / 2}" y="${y(m.H) + 13}">💡 ${fmt(m.H)} ft: ${Math.round(m.gana)} min menos</text></g>`;
    }
  }
  const hasCl = P.s.some(p => p.cl);
  // ¿vas dentro de nubes (50 % o más)? tramos de la ruta en los que pasa, sin contar el despegue y el aterrizaje
  const inCl = p => p.cl?.layers.some(c => c.c >= 50 && p.alt >= c.lo && p.alt <= c.hi);
  const zonas = [];
  for (const p of P.s) {
    if (!inCl(p) || p.d < 2 || p.d > P.D - 2) continue;
    const z = zonas[zonas.length - 1];
    if (z && p.d - z[1] < 3) z[1] = p.d; else zonas.push([p.d, p.d]);
  }
  const nub = dlg.querySelector('.pnub:not(.phie)');
  nub.className = 'pnub' + (zonas.length ? ' pbad' : '');
  nub.innerHTML = !hasCl ? (V?.failed ? 'Sin previsión de nubes (no se pudo descargar).' : V?.busy ? 'Cargando la previsión de nubes…' : '')
    : zonas.length ? `¡Ojo! Según la previsión, a tu altitud vas <b>dentro de nubes</b> ${zonas.map(([a, b]) => b - a < 1 ? `hacia ${a.toFixed(0)} NM` : `de ${a.toFixed(0)} a ${b.toFixed(0)} NM`).join(', ')}. Cambia la altitud de ese tramo o revisa la meteorología.`
    : 'Según la previsión, a tu altitud vas fuera de las nubes.';
  // engelamiento a tu altitud y a la hora de paso (hielo.js), e isoterma de 0 °C
  const Hi = CV().hielo, phi = dlg.querySelector('.phie'), hz = {cel: [], carb: [], cru: []}, km = l => l.map(([a, b]) => b - a < 1 ? `hacia ${a.toFixed(0)} NM` : `de ${a.toFixed(0)} a ${b.toFixed(0)} NM`).join(', ').replace(/, ([^,]*)$/, ' y $1');
  for (const p of P.s) {
    p.hi = p.cl ? Hi.con(p.cl.aire(p.alt)) : null; if (!p.hi) continue; p.hi.nube = inCl(p);
    const mete = (l, n) => { const z = l.at(-1); if (z && z[2] === n && p.d - z[1] < 3) z[1] = p.d; else l.push([p.d, p.d, n]); };
    if (p.hi.cel.n === 3 || p.hi.cel.n && (p.hi.nube || p.hi.cel.n > 1)) mete(hz.cel, p.hi.nube && p.hi.cel.n < 3 ? 9 : p.hi.cel.n); if (p.hi.carb.n >= 2) mete(hz.carb, 2); if (p.hi.carb.n >= 3) mete(hz.cru, 3);
  }
  const hay = P.s.some(p => p.hi), de = (l, n) => l.filter(z => z[2] === n), ceros = P.s.filter(p => p.cl?.cero != null).map(p => p.cl.cero), cmin = ceros.length ? Math.min(...ceros) : null, cmax = ceros.length ? Math.max(...ceros) : null, c1 = v => fmt(Math.round(v / 100) * 100);
  phi.className = 'pnub phie' + (de(hz.cel, 9).length || de(hz.cel, 3).length ? ' pbad' : '');
  phi.innerHTML = !hay ? '' : [de(hz.cel, 3).length && `<b>Lluvia engelante posible</b> ${km(de(hz.cel, 3))}: no pases por ahí.`, de(hz.cel, 9).length && `<b>Hielo en el avión</b>, dentro de nube bajo cero, ${km(de(hz.cel, 9))}.`, !de(hz.cel, 9).length && de(hz.cel, 2).length && `Hielo probable si entras en nube, ${km(de(hz.cel, 2))}.`,
    hz.carb.length && `<b>Carburador:</b> ${hz.cru.length ? `hielo moderado o grave en crucero, ${km(hz.cru)}; y ` : 'hielo '}grave al bajar con poca potencia, ${km(hz.carb)}.`,
    !hz.cel.length && !hz.carb.length && 'Sin riesgo de hielo a tu altitud.', cmax == null ? 'No hiela por debajo de 18.000 ft.' : cmax === 0 ? 'Hiela ya en el suelo.' : `Hiela por encima de ${cmin === 0 ? 'el suelo' : `${c1(cmin)} ft`}${cmax - cmin > 300 ? `, y de ${c1(cmax)} en otros sitios` : ''}.`].filter(Boolean).join(' ').replace('de el suelo', 'del suelo');
  { let run = [], fin = () => { if (run.length > 1) g += `<polyline class="pcero" points="${pts(run, p => p.d, p => p.cl.cero)}"><title>Isoterma de 0 °C: por encima hiela</title></polyline>`; run = []; };
    for (const p of P.s) if (p.cl?.cero > 0 && p.cl.cero < ymax) run.push(p); else fin(); const u = run[0]; fin(); if (u) g += `<text class="pcerot" x="${x(u.d) + 4}" y="${y(u.cl.cero) - 4}">0 °C</text>`; }
  // capas de nubes observadas (METAR) en los aeródromos de la ruta
  const M = CV().metar, WORD = {FEW: 'pocas', SCT: 'dispersas', BKN: 'muy nuboso', OVC: 'cubierto', VV: 'cielo invisible'};
  let metarCl = false;
  for (const st of M?.routeStations ? M.routeStations(R.pts) : []) {
    const pt = R.pts[st.i];
    if (st.d > 10 || elevM(pt) == null || !st.m.metar) continue;
    const e = ftOf(pt), xd = x(P.wp[st.i]), half = 26;
    const x0 = Math.max(L0, xd - half), x1 = Math.min(W - R0, xd + half);
    for (const m of st.m.metar.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?\b/g)) {
      const ft = e + +m[2] * 100;
      if (ft >= ymax) continue;
      metarCl = true;
      const yy = y(ft), lbl = `${m[1]}${m[3] || ''} ${fmt(+m[2] * 100)}`;
      g += `<g class="pmet${m[3] ? ' pcb' : ''}"><title>METAR ${esc(st.m.id)}: ${WORD[m[1]]}${m[3] ? (m[3] === 'CB' ? ', cumulonimbos' : ', torres de cúmulos') : ''} a ${fmt(+m[2] * 100)} ft sobre el aeródromo (${fmt(ft)} ft QNH)</title>` +
        `<line x1="${x0}" x2="${x1}" y1="${yy}" y2="${yy}"/><text x="${xd + (xd + half > W - R0 ? -half : xd - half < L0 ? half : 0)}" y="${yy - 3}" text-anchor="${xd + half > W - R0 ? 'end' : xd - half < L0 ? 'start' : 'middle'}">${esc(lbl)}</text></g>`;
    }
  }
  // espacios aéreos: un bloque por cada tramo continuo dentro de cada espacio
  const runs = new Map();
  P.s.forEach((p, i) => { for (const sp of p.sp) { if (sp.lo >= ymax) continue; const a = runs.get(sp.it) || []; const last = a[a.length - 1];
    if (last && last.i === i - 1) { last.list.push({...sp, d: p.d}); last.i = i; } else a.push({i, list: [{...sp, d: p.d}]}); runs.set(sp.it, a); } });
  const labels = [];
  for (const [it, a] of [...runs].sort((u, v) => v[0].lof - u[0].lof)) {
    const gr = CV().espacios.gc(it.g);
    for (const r of a) {
      let l = r.list;
      if (l.length === 1) { const h = P.D / 600; l = [{...l[0], d: Math.max(0, l[0].d - h)}, {...l[0], d: Math.min(P.D, l[0].d + h)}]; }
      g += `<polygon points="${pts(l, p => p.d, p => p.hi)} ${pts([...l].reverse(), p => p.d, p => p.lo)}" fill="${gr.color}" fill-opacity="0.16" stroke="${gr.color}" stroke-width="1.5"${gr.dash ? ` stroke-dasharray="${gr.dash}"` : ''}/>`;
      const w = x(l[l.length - 1].d) - x(l[0].d);
      if (w > 46) { const m = l[l.length >> 1]; labels.push({x: x(m.d), y: vientoOn() ? Math.min((y(Math.min(m.hi, ymax)) + y(m.lo)) / 2, y(Math.min(m.hi, ymax)) + 11) : (y(Math.min(m.hi, ymax)) + y(m.lo)) / 2, t: it.n, c: gr.color, w}); }
    }
  }
  // relieve
  g += `<polygon class="pterr" points="${x(0)},${y(0)} ${pts(P.s, p => p.d, p => p.t)} ${x(P.D)},${y(0)}"/>`;
  // nombres de los espacios (sin pisarse)
  const placed = [];
  // el rumbo de cada tramo, arriba: sin él no se sabe por dónde te viene el viento
  let rb = ''; if (vientoOn()) for (let i = 0; i < P.wp.length - 1; i++) { const a = x(P.wp[i]), b = x(P.wp[i + 1]), t = b - a > 92 ? `rumbo ${CV().vientos.p3(Math.round(R.course(i)))}° →` : b - a > 42 ? `${CV().vientos.p3(Math.round(R.course(i)))}°` : ''; if (!t) continue; placed.push({x: (a + b) / 2, y: T0 + 8, h: t.length * 3.6}); rb += `<text x="${((a + b) / 2).toFixed(1)}" y="${T0 + 12}" class="prumbo"><title>Rumbo del tramo ${i + 1}: en el dibujo se vuela hacia la derecha</title>${t}</text>`; }
  for (const lb of labels.sort((a, b) => b.w - a.w)) {
    const t = lb.t.length > lb.w / 6.2 ? lb.t.slice(0, Math.max(4, Math.floor(lb.w / 6.2) - 1)) + '…' : lb.t;
    const half = t.length * 3.1;
    let yy = lb.y;
    while (placed.some(q => Math.abs(q.y - yy) < 13 && Math.abs(q.x - lb.x) < q.h + half)) yy += 13;
    if (yy > H - B0 - 4) continue;
    placed.push({x: lb.x, y: yy, h: half});
    g += `<text x="${lb.x}" y="${yy + 4}" class="pesp" fill="${lb.c}">${esc(t)}</text>`;
  }
  g += rb;
  // raya de puntos del techo de los buitres, con buitres dibujados encima
  const BUITRE = 'M0 -1.6C-2.2-3.4-6-4.4-10.5-3.8L-13-2.6-10.8-2.4-13.6-1.2-11-1.1-13.2.2-10.3-.1-11.6 1.2C-7.6.6-3.6.9-1.2 2.6L-.9 4.2.9 4.2 1.2 2.6C3.6.9 7.6.6 11.6 1.2L10.3-.1 13.2.2 11-1.1 13.6-1.2 10.8-2.4 13-2.6 10.5-3.8C6-4.4 2.2-3.4 0-1.6ZM-1.3-3.1A1.4 1.4 0 1 0 1.3-3.1 1.4 1.4 0 1 0-1.3-3.1Z';
  for (const run of vruns) {
    g += `<polyline class="pvul" points="${pts(run, p => p.d, p => p.cv)}"/>`;
    const w = x(run[run.length - 1].d) - x(run[0].d), n = w < 40 ? 0 : Math.max(1, Math.round(w / 150));
    for (let k = 0; k < n; k++) {
      const q = run[Math.round((k + 0.5) / n * (run.length - 1))];
      g += `<g class="pbuitre" transform="translate(${x(q.d).toFixed(1)},${(y(q.cv) - 11).toFixed(1)})"><title>Techo de los buitres a tu paso: ≈ ${fmt(q.cv)} ft. Por debajo puede haber buitres; por encima, prácticamente no.</title><path d="${BUITRE}"/></g>`;
    }
  }
  // ¿vas por debajo del techo de los buitres? (sin contar el despegue y el aterrizaje)
  const vz = [];
  for (const p of P.s) {
    if (p.cv == null || p.alt >= p.cv || p.d < 2 || p.d > P.D - 2) continue;
    const z = vz[vz.length - 1];
    if (z && p.d - z[1] < 3) z[1] = p.d; else vz.push([p.d, p.d]);
  }
  const bui = dlg.querySelector('.pbui'), anyVt = P.s.some(p => p.vt);
  bui.className = 'pbui' + (vz.length ? ' pbad' : '');
  bui.innerHTML = !anyVt ? (vulLoading ? 'Cargando el techo de los buitres…' : 'Techo de los buitres: sin previsión para esa hora o esa zona (se prevé hoy y mañana).')
    : vz.length ? `Buitres: a tu hora de paso vas <b>por debajo de su techo</b> ${vz.map(([a, b]) => b - a < 1 ? `hacia ${a.toFixed(0)} NM` : `de ${a.toFixed(0)} a ${b.toFixed(0)} NM`).join(', ')}: ahí puede haberlos. Por encima de la raya de puntos es prácticamente imposible encontrarlos.`
    : vruns.length ? 'Buitres: a tu hora de paso vas por encima de su techo (la raya de puntos con buitres) en toda la ruta.'
    : 'Buitres: sin térmicas a tu hora de paso; casi no hay buitres en vuelo (salvo en laderas con viento).';
  // puntos de la ruta y perfil de vuelo
  const r = CV().ruta;
  // en dos niveles: abajo, el número de cada punto; encima, el nombre de los que lo tienen. Si dos números caen casi en el mismo sitio, se separan y una rayita lleva cada uno a su línea
  const N = P.wp.map((d, i) => { const w = String(i + 1).length * 7.5; return {i, X: x(d), c: Math.max(L0 + w / 2, x(d)), w}; });
  N.forEach((n, i) => { if (i) n.c = Math.max(n.c, N[i - 1].c + (N[i - 1].w + n.w) / 2 + 4); });
  for (let i = N.length - 1, tope = W - 1; i >= 0; i--) { N[i].c = Math.min(N[i].c, tope - N[i].w / 2); tope = N[i].c - N[i].w / 2 - 4; }
  for (const n of N) g += `<path d="M${n.c.toFixed(1)} ${T0 - 6}L${n.X.toFixed(1)} ${T0}" class="pwp0"/><line x1="${n.X}" x2="${n.X}" y1="${T0}" y2="${H - B0}" class="pwp"/><text x="${n.c.toFixed(1)}" y="${T0 - 9}" class="pwpl" text-anchor="middle">${n.i + 1}</text>`;
  // los nombres: primero la salida y el destino; los demás, si caben enteros o, si no, en corto. El que no quepa se queda solo con su número
  { const oc = [], sin = t => t.replace(/^\d+\s*/, '');
    for (const n of [N[0], N.at(-1), ...N.slice(1, -1)]) for (const t of [sin(r.rotulo(n.i, 30, true)), sin(r.rotulo(n.i, 16))]) {
      const w = t.length * 7.2, a = Math.max(L0, Math.min(W - w - 1, n.c - w / 2)), corto = t === sin(r.rotulo(n.i, 16)); if (!t) break;
      if (oc.some(o => a < o[1] + 8 && a + w > o[0] - 8) || !corto && N.some(m => m !== n && m.c > a - 4 && m.c < a + w + 4 && sin(r.rotulo(m.i, 16)))) continue;
      oc.push([a, a + w]); g += `<text x="${(a + w / 2).toFixed(1)}" y="${T0 - 24}" class="pwpl" text-anchor="middle">${esc(t)}</text>`; break; } }
  g += `<polyline class="pfly" points="${pts(P.s, p => p.d, p => p.alt)}"/>`;
  // los puntos del perfil que no son de la ruta, con su nombre y su altitud donde quepan sin pisar otro rótulo (si no caben los dos, solo la altitud)
  { const oc = P.wp.slice(1).map((_, i) => { const X = x((P.wp[i] + P.wp[i + 1]) / 2), Y = y(R.legAlt(i)); return [X - 26, Y - 34, X + 26, Y + 15]; }), libre = b => b[0] > L0 && b[2] < W && !oc.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]);
    for (const h of P.hitos) {
      const X = x(h.d), Y = y(h.alt), T = [h.n, `${fmt(Math.round(h.alt / 10) * 10)} ft`]; let t = '';
      busca: for (const L of [T, T.slice(1)]) for (const dy of [20, -10 - (L.length - 1) * 15]) for (const an of ['middle', 'start', 'end']) {
        const w = Math.max(...L.map(q => q.length)) * 6.8, x0 = an === 'middle' ? X - w / 2 : an === 'start' ? X - 4 : X + 4 - w, b = [x0, Y + dy - 12, x0 + w, Y + dy + (L.length - 1) * 15 + 4]; if (!libre(b)) continue;
        oc.push(b); t = L.map((q, k) => `<text x="${(an === 'middle' ? 0 : an === 'start' ? -4 : 4)}" y="${dy + k * 15}" text-anchor="${an}">${esc(q)}</text>`).join(''); break busca;
      }
      g += `<g class="phito" transform="translate(${X.toFixed(1)},${Y.toFixed(1)})"><title>${esc(hitoTxt(h))}</title><path d="M0 -6L6 0L0 6L-6 0Z"/>${t}</g>`;
    }
    // el viento, donde no pise un nombre de espacio, la altitud de un tramo ni la línea de vuelo de un punto señalado
    const ob = [...oc, ...placed.map(q => [q.x - q.h, q.y - 8, q.x + q.h, q.y + 6])]; // (si no cabe en su sitio, se corre un poco a un lado, pero nunca a otro tramo: con otro rumbo, el mismo viento afecta de otra manera)
    const pisa = (o, u) => o[0] < u[2] && o[2] > u[0] && o[1] < u[3] && o[3] > u[1], ok = []; for (const v of VV) for (const dx of [0, 16, -16, 32, -32, 46, -46]) { const u = [v.b[0] + dx, v.b[1], v.b[2] + dx, v.b[3]]; if (dx && (v.X + dx < v.a + 6 || v.X + dx > v.z - 6) || u[0] < L0 - 4 || u[2] > W - R0 + 6 || ob.some(o => pisa(o, u)) || ok.some(o => pisa(o.u, u))) continue; ok.push({u, h: v.h(dx)}); break; }
    g = g.replace('@VIENTO@', () => ok.map(v => v.h).join('')); }
  // tráfico en vivo a menos de 5 NM de la ruta (posición de ahora, no a tu hora de paso)
  const trf = traficoEnRuta(R.pts, P.wp);
  const trfFuera = trf.filter(t => t.ft > ymax).length;
  for (const t of trf.filter(t => t.ft <= ymax).sort((a, b) => b.xt - a.xt)) {
    const cx = x(t.d).toFixed(1), cy = y(t.ft).toFixed(1), rot = t.along > 0.4 ? 90 : t.along < -0.4 ? -90 : null, forma = trafLado(t, 0.85);
    const lado = t.xt < 0.3 ? 'sobre la ruta' : `a ${t.xt.toFixed(1).replace('.', ',')} NM a la ${t.izq ? 'izquierda' : 'derecha'}`;
    const sentido = rot == null ? 'cruza la ruta' : t.along > 0 ? 'va en tu mismo sentido' : 'viene de frente';
    g += `<g class="ptrf${t.nivel ? ' al-' + t.nivel : ''}" transform="translate(${cx},${cy})" fill="${t.color}"><title>${esc(t.nombre)} · ${fmt(Math.round(t.ft / 100) * 100)} ft · ${lado} · ${sentido} (posición de ahora)</title>${t.nivel ? '<circle r="13"/>' : ''}${forma}`
      + `<text x="${rot === -90 ? -12 : 12}" y="-7" text-anchor="${rot === -90 ? 'end' : 'start'}">${esc(t.nombre)}</text></g>`;
  }
  // tu avión (modo vuelo o simulador): se coloca en pintaYo() y se mueve cada segundo
  g += '<g class="pyo"></g>';
  yoEsc = {x, y, P, ymax, top: T0, bot: H - B0};
  // asas para cambiar la altitud de cada tramo arrastrando. Si la altitud de un tramo pisa la del anterior, sube un nivel
  const altR = [];
  for (let i = 0; i < P.wp.length - 1; i++) {
    const v = R.legAlt(i), xm = x((P.wp[i] + P.wp[i + 1]) / 2);
    const x0 = x(P.wp[i]) - xm, x1 = x(P.wp[i + 1]) - xm, rr = BW < 600 ? 14 : 9, band = BW < 600 ? 20 : 12, aw = `${fmt(v)} ft`.length * 3.6 + 2; let ty = -rr - 5;
    const pisa = () => altR.some(o => Math.abs(o[0] - xm) < o[2] + aw && Math.abs(o[1] - y(v) - ty) < 13), dicha = altR.some(o => o[3] === v && Math.abs(o[0] - xm) < o[2] + aw);      // (la misma altitud, pegada a la de al lado, no se repite: sale al arrastrar)
    for (let n = 0; n < 3 && !dicha && pisa(); n++) ty -= 14;
    if (!dicha) altR.push([xm, y(v) + ty, aw, v]);
    g += `<g class="phandle" data-leg="${i}" transform="translate(${xm},${y(v)})"><rect class="pgrab" x="${x0 + 4}" y="${-band}" width="${Math.max(0, x1 - x0 - 8)}" height="${band * 2}"/>` +
      `<circle r="${rr}"/><text y="${ty}">${dicha ? '' : `${fmt(v)} ft`}</text><path d="M-3 -2 L0 -5 L3 -2 M-3 2 L0 5 L3 2"/></g>`;
  }
  g += `<g class="pcur" visibility="hidden"><line y1="${T0}" y2="${H - B0}"/><circle r="4"/></g>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:${W}px;height:${H}px;touch-action:${zoom > 1 ? 'pan-x pan-y' : 'pan-y'}" role="img" aria-label="Perfil vertical: relieve, espacios aéreos y altitud de vuelo a lo largo de la ruta">${g}</svg>`;
  pintaYo();
  const ya = dlg.querySelector('.pyax');
  ya.setAttribute('viewBox', `0 0 ${L0} ${H}`); ya.setAttribute('width', L0); ya.setAttribute('height', H);
  ya.innerHTML = `<rect width="${L0}" height="${H}" fill="#fff" fill-opacity=".92"/>${yax.replace(/<line[^>]*\/>/g, '')}`;
  ya.style.display = zoom > 1 ? '' : 'none';
  dlg.querySelector('.pzv').textContent = '×' + (Math.round(zoom * 10) / 10).toLocaleString('es-ES', {useGrouping: 'always'});
  dlg.querySelector('[data-z="-"]').disabled = dlg.querySelector('[data-z="0"]').disabled = zoom <= 1;
  dlg.querySelector('[data-z="+"]').disabled = zoom >= ZMAX;
  dlg.querySelector('.pkey').innerHTML = `<span><i class="kfly"></i>tu vuelo</span><span><i class="kterr"></i>relieve</span><span><i class="kesp"></i>espacio aéreo (entre sus límites)</span>${vruns.length ? '<span><i class="kvul"></i>techo de los buitres a tu hora de paso (por debajo puede haberlos)</span>' : ''}${cap?.on.conv && vruns.length ? '<span><i class="kconv"></i>zona con buitres</span>' : ''}${hasCl ? '<span><i class="knube"></i>nubes previstas (cuantas más, más cubierto)</span>' : ''}${hayV ? (svgMejor(R) ? '<span><i class="kmejor"></i>altitud recomendada por el viento (💡)</span>' : '') + '<span><i class="kvt"></i><i class="kvh"></i>viento a cada altitud a tu hora de paso, en kt (verde, de cola; rojo, de cara; gris, cruzado)</span>' : ''}${metarCl ? '<span><i class="kmet"></i>nubes del METAR (altura sobre el campo)</span>' : ''}${trf.length ? `<span><i class="ktrf"></i>tráfico ahora a menos de 5 NM de la ruta (${trf.length}${trfFuera ? `, ${trfFuera} por encima del dibujo` : ''}; de lado, con el morro hacia donde va; de frente, si cruza)</span>` : CV().trafico?.on ? '<span><i class="ktrf"></i>sin tráfico a menos de 5 NM de la ruta</span>' : ''}${CV().safesky?.rotulo() ? `<span>${esc(CV().safesky.rotulo())}</span>` : ''}`;
  const s = box.querySelector('svg'), cg = s.querySelector('.pcur'), info = dlg.querySelector('.pinfo');
  const ftAtY = cy => Math.round(Math.max(500, Math.min(19500, (1 - (cy - T0) / (H - T0 - B0)) * ymax)) / 500) * 500;
  for (const h of s.querySelectorAll('.phandle')) {
    // el dedo sobre un círculo o línea de tramo no desplaza la ventana (si no, el navegador cancelaría el gesto)
    h.addEventListener('touchstart', e => e.preventDefault(), {passive: false});
    h.onpointerdown = e => {
      e.stopPropagation(); e.preventDefault();
      h.setPointerCapture(e.pointerId);
      const xm = h.transform.baseVal[0].matrix.e;
      let v = R.legAlt(+h.dataset.leg), moved = false;
      const y0 = e.clientY;
      // con el dedo, la altitud solo se cambia tras una pulsación larga (medio segundo quieto: leve temblor);
      // así un toque o un roce sin querer no la mueve. Con ratón se arrastra directamente.
      let armado = e.pointerType === 'mouse';
      const tm = armado ? null : setTimeout(() => { armado = true; CV().tiembla?.(); h.classList.add('drag'); }, 500);
      if (armado) h.classList.add('drag');
      h.onpointermove = ev => {
        if (!armado) { if (Math.abs(ev.clientY - y0) > 10 || Math.abs(ev.clientX - e.clientX) > 10) clearTimeout(tm); return; }
        if (!moved && Math.abs(ev.clientY - y0) < 4) return;
        moved = true;
        const bb = s.getBoundingClientRect();
        v = ftAtY((ev.clientY - bb.top) * H / bb.height);
        h.setAttribute('transform', `translate(${xm},${y(v)})`);
        h.querySelector('text').textContent = `${fmt(v)} ft`;
      };
      h.onpointerup = h.onpointercancel = ev => {
        clearTimeout(tm);
        h.onpointermove = h.onpointerup = h.onpointercancel = null; h.classList.remove('drag');
        if (moved) { ord('ruta.tramo.altitud', {tramo: +h.dataset.leg + 1, pies: v}); draw(); }
        else if (ev.type === 'pointerup' && Math.hypot(ev.clientX - e.clientX, ev.clientY - y0) < 10) show(ev, true);       // un toque: como en el dibujo, el globo para partir
      };
    };
  }
  // mover el ratón enseña lo que hay; un clic (o tocar) fija el punto y ofrece partir ahí el tramo
  const en = d => P.s.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a);
  const show = (e, fix) => {
    if (globo && !fix) return;
    const bb = s.getBoundingClientRect(), px = (e.clientX - bb.left) * W / bb.width;
    const d = Math.max(0, Math.min(P.D, (px - L0) / (W - L0 - R0) * P.D));
    if (fix) globo = {d}; ensena(d); if (fix) pintaGlobo();
  };
  const ensena = d => {
    const p = en(d);
    cg.setAttribute('visibility', 'visible');
    cg.querySelector('line').setAttribute('x1', x(p.d)); cg.querySelector('line').setAttribute('x2', x(p.d));
    cg.querySelector('circle').setAttribute('cx', x(p.d)); cg.querySelector('circle').setAttribute('cy', y(p.alt));
    const sp = [...p.sp].sort((a, b) => a.lo - b.lo);
    info.innerHTML = `<b>${p.d.toFixed(0)} NM</b>${p.ms ? ` · pasas a las <b>${hm(p.ms)}</b>` : ''} · tú a <b>${fmt(p.alt)} ft</b> · relieve ${fmt(p.t)} ft${cur.real ? '' : ' (aprox.)'} · margen <b>${fmt(p.alt - p.t)} ft</b>` +
      (p.cv != null ? `<br>Buitres: techo ≈ ${fmt(p.cv)} ft a tu paso (${new Date(p.ms).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})})${p.alt < p.cv ? ' <b class="pbad">vas por debajo: puede haber buitres</b>' : ' · vas por encima'}`
        : p.vt?.sin ? `<br>Buitres: sin térmicas a tu paso (${new Date(p.ms).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})})` : '') +
      (() => { const len = P.wp[p.leg + 1] - P.wp[p.leg], w = V?.en?.(p.leg, len ? (p.d - P.wp[p.leg]) / len : 0, p.ms, p.alt); if (!w) return '';
        const c = Math.round(w.kt * Math.cos((w.dir - R.course(p.leg)) * Math.PI / 180)); return `<br>Viento a ${fmt(p.alt)} ft: <b>${V.p3(w.dir)}°/${w.kt} kt</b> (${c >= 0 ? `de cara ${c}` : `de cola ${-c}`} kt)`; })() +
      (p.cl ? '<br>Nubes previstas: ' + (p.cl.layers.length ? p.cl.layers.map(c => `${c.c >= 50 && p.alt >= c.lo && p.alt <= c.hi ? '<b class="pbad">DENTRO</b> ' : ''}${c.c} % de ${fmt(c.lo)} a ${fmt(c.hi)} ft`).join(' · ') : 'despejado') : '') +
      (p.hi ? `<br>${CV().hielo.gr(p.hi.t)} °C, rocío ${CV().hielo.gr(p.hi.td)} °C · carburador: ${CV().hielo.chip(p.hi.carb)} · avión: ${CV().hielo.chip(p.hi.cel)}` : '') +
      (sp.length ? '<br>' + sp.map(x => `${x.lo <= p.alt + 1 && p.alt < x.hi ? '<b class="pin">DENTRO</b> ' : ''}${esc(x.it.n)}${x.it.c ? ` (${x.it.c})` : ''} ${esc(x.it.lo)}–${esc(x.it.hi)}${x.it.f.length ? ` · ${esc(x.it.f.join(', '))}` : ''}`).join('<br>') : '<br>Sin espacios aéreos aquí.');
    cg.classList.toggle('pinned', !!globo);
  };
  enDibujo = {x, y, H, en}; if (globo && globo.d <= P.D) ensena(globo.d); pintaGlobo();
  s.onpointermove = e => show(e, false);
  // un toque (o un clic) enseña lo que hay y abre el globo; si el dedo se mueve, está desplazando la ventana
  s.onpointerdown = e => {
    if (e.target.closest('.phandle')) return;
    if (e.pointerType === 'mouse') return show(e, true);
    if (!e.isPrimary) return; const x0 = e.clientX, y0 = e.clientY;
    const fin = ev => { s.removeEventListener('pointerup', fin); s.removeEventListener('pointercancel', fin); s.removeEventListener('pointerdown', otro); if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 10) show({clientX: x0, clientY: y0}, true); }, otro = ev => { if (!ev.isPrimary) fin(ev); };
    s.addEventListener('pointerup', fin); s.addEventListener('pointercancel', fin); s.addEventListener('pointerdown', otro);
  };
}


// ---------- mini perfil al pie del mapa (se activa y desactiva; editando la ruta va dentro de su panel) ----------
const MINI_KEY = 'pistalibre-miniperfil';
let miniEsp = false, mini = null, miniSig = '', miniBSig = '', miniP = null, miniBusy = false, miniEsc = null;
// zoom y desplazamiento: «vw» es el trozo de la ruta que se ve (en NM; null = toda) y, en vuelo, «sigueP» hace que la
// ventana vaya con el avión (40 NM: 8 por detrás y 32 por delante) hasta que la mueves a mano
let vw = null, sigueP = true, miniWin = null, miniArr = false;
const enVuelo = () => { const g = CV().gpsPos; return !!g && Date.now() - g.t < 30000; };
function ventana(P, emb) {
  const D = P.D, cl = w => { const n = Math.max(Math.min(2, D), Math.min(D, w.a1 - w.a0)), a0 = Math.max(0, Math.min(D - n, w.a0)); return {a0, a1: a0 + n}; };
  if (vw) return vw = cl(vw);
  if (sigueP && enVuelo() && (emb || CV().simEstado?.()) && D > 40) {
    const g = CV().gpsPos; let dA = 0, bd = Infinity;
    for (const p of P.s) { const d = (p.lat - g.lat) ** 2 + ((p.lon - g.lon) * Math.cos(rad(g.lat))) ** 2; if (d < bd) { bd = d; dA = p.d; } }
    return cl({a0: Math.floor((dA - 8) / 2) * 2, a1: Math.floor((dA - 8) / 2) * 2 + 40});
  }
  return {a0: 0, a1: D};
}
function zoomMini(f, frac = 0.5) {
  if (!miniWin || !miniP) return;
  const w = miniWin.a1 - miniWin.a0, c = miniWin.a0 + frac * w, n = w * f;
  vw = {a0: c - frac * n, a1: c - frac * n + n}; sigueP = false; miniSig = ''; miniUpd();
}
function panMini(dNm) { if (!miniWin) return; vw = {a0: miniWin.a0 + dNm, a1: miniWin.a1 + dNm}; sigueP = false; miniSig = ''; miniUpd(); }
const miniOn = () => localStorage.getItem(MINI_KEY) !== '0';
function miniSet(on) {
  localStorage.setItem(MINI_KEY, on ? '1' : '0');
  for (const b of document.querySelectorAll('.minitgl')) b.setAttribute('aria-pressed', on);
  miniUpd();
  CV().toast(on ? CV().routeMode ? 'Mini perfil activado: se ve aquí, en el panel de la ruta, y al pie del mapa al terminar de editar.' : 'Mini perfil activado: se ve al pie del mapa cuando hay una ruta.' : 'Mini perfil desactivado. Se vuelve a activar en Filtros → Mapa o en el panel de la ruta.');
}
function miniEl() {
  if (mini) return mini;
  mini = document.createElement('div');
  mini.className = 'miniperfil'; mini.hidden = true;
  // como los demás paneles: cabecera con «Minimizar ▾ / Mostrar ▴», y se mueve arrastrándolo por la cabecera
  mini.innerHTML = `<div class="thead"><b class="ttl">Perfil vertical</b><span class="tsum"></span>
    <button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="mpbody nodrag" title="Perfil vertical de la ruta: tócalo para verlo en grande; rueda o pellizco para acercar, arrastra para desplazarlo"><svg class="mpsvg" aria-hidden="true"></svg>
      <div class="mpbtns"><button type="button" data-z="mas" title="Acercar el perfil" aria-label="Acercar el perfil">+</button><button type="button" data-z="menos" title="Alejar el perfil" aria-label="Alejar el perfil">−</button><button type="button" data-z="toda" title="Toda la ruta en el perfil" aria-label="Toda la ruta en el perfil">⤢</button><button type="button" data-z="sigue" title="Seguir al avión en el perfil" aria-label="Seguir al avión en el perfil">⌖</button></div></div>`;
  const min = mini.querySelector('.tmin');
  const setMin = m => { mini.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !m);
    localStorage.setItem('pistalibre-mini-min', m ? '1' : ''); miniSig = ''; miniUpd(); };
  min.onclick = e => { e.stopPropagation(); setMin(!mini.classList.contains('min')); };
  if (localStorage.getItem('pistalibre-mini-min')) mini.classList.add('min'), min.textContent = 'Mostrar ▴', min.setAttribute('aria-expanded', 'false');
  const mb = mini.querySelector('.mpbody');
  mb.onclick = e => {
    const z = e.target.closest('[data-z]');
    if (z) { e.stopPropagation(); const k = z.dataset.z;
      if (k === 'mas') zoomMini(0.6); else if (k === 'menos') zoomMini(1 / 0.6);
      else { vw = null; sigueP = k === 'sigue'; miniSig = ''; miniUpd(); }
      return; }
    if (!(CV().ruta?.pts?.length >= 2)) return;   // sin ruta no hay perfil grande
    if (miniArr) { miniArr = false; return; }      // venía de arrastrar: no abre el grande
    if (miniGuia() && CV().ruta.h.cual !== 'act') CV().ruta.h.mira('act');      // en grande, la misma que enseña el pequeño
    CV().perfil.open();
  };
  // rueda: acercar o alejar donde está el ratón; arrastrar: desplazar; dos dedos: pellizco
  const fr = cx => { const r = mb.getBoundingClientRect(); return Math.max(0, Math.min(1, (cx - r.left - margMini()[0]) / Math.max(1, r.width - margMini()[0] - margMini()[1]))); };
  mb.addEventListener('wheel', e => { e.preventDefault(); zoomMini(e.deltaY > 0 ? 1.25 : 0.8, fr(e.clientX)); }, {passive: false});
  const dedos = new Map(); let ini = null;
  mb.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button > 0) return;
    dedos.set(e.pointerId, e.clientX);
    ini = {x: e.clientX, w: miniWin ? {...miniWin} : null, dist: dedos.size === 2 ? Math.abs([...dedos.values()][0] - [...dedos.values()][1]) : 0, mov: false};
  });
  mb.addEventListener('pointermove', e => {
    if (!ini || !dedos.has(e.pointerId) || !ini.w) return;
    dedos.set(e.pointerId, e.clientX);
    const W = Math.max(1, mb.getBoundingClientRect().width - margMini()[0] - margMini()[1]), w = ini.w.a1 - ini.w.a0;
    if (dedos.size === 2 && ini.dist > 10) {
      const [a, b] = [...dedos.values()], d = Math.abs(a - b), f = ini.dist / Math.max(10, d), c = ini.w.a0 + fr((a + b) / 2) * w, n = w * f;
      vw = {a0: c - fr((a + b) / 2) * n, a1: c - fr((a + b) / 2) * n + n}; sigueP = false; ini.mov = miniArr = true; miniSig = ''; miniUpd(); return;
    }
    const dx = e.clientX - ini.x;
    if (!ini.mov && Math.abs(dx) < 5) return;
    if (!ini.mov) { ini.mov = miniArr = true; try { mb.setPointerCapture(e.pointerId); } catch { /* ya soltado */ } }
    vw = {a0: ini.w.a0 - dx / W * w, a1: ini.w.a1 - dx / W * w}; sigueP = false; miniSig = ''; miniUpd();
  });
  const suelta = e => { dedos.delete(e.pointerId); if (!dedos.size) { ini = null; setTimeout(() => { miniArr = false; }, 60); } else if (ini) { ini.x = [...dedos.values()][0]; ini.w = miniWin ? {...miniWin} : ini.w; ini.dist = 0; } };
  mb.addEventListener('pointerup', suelta); mb.addEventListener('pointercancel', suelta);
  for (const ev of ['click', 'dblclick', 'pointerdown', 'wheel', 'touchstart']) L.DomEvent.on(mini, ev, L.DomEvent.stopPropagation);
  CV().map.getContainer().append(mini);
  // el avión del simulador, a otra altitud: pulsación larga encima y arrastrar arriba o abajo. Por encima del dibujo también se puede
  CV().cogeAvion?.(mb, {
    donde: () => { if (!yoMini || !CV().simEstado?.() || CV().simwin?.real) return null; const r = mb.querySelector('.mpsvg').getBoundingClientRect(); return [r.left + yoMini.X * r.width / (mb.querySelector('.mpsvg').viewBox.baseVal.width || r.width), r.top + yoMini.Y * r.height / yoMini.H]; },
    coge: e => { dedos.clear(); ini = null; miniArr = true; yoArr = {...yoMini, y0: e.clientY, v: yoMini.a}; CV().simArrastra(true); const s = mb.querySelector('.mpsvg'); s.insertAdjacentHTML('beforeend', '<text class="mpcog" text-anchor="middle"></text>'); mueveYo(e); },
    mueve: mueveYo, suelta: (e, vale) => { if (vale) mueveYo(e); const v = yoArr.v, igual = Math.abs(e.clientY - yoArr.y0) < 4; yoArr = null; setTimeout(() => { miniArr = false; }, 80); miniSig = ''; if (!vale || igual) CV().simArrastra(false); else { CV().log('vuelo', `avión puesto a mano a ${v} ft`); CV().simAltura(v); } miniUpd(); }
  });
  function mueveYo(e) {
    const q = yoArr, s = mb.querySelector('.mpsvg'), r = s.getBoundingClientRect(), pf = (q.H - 16) / q.ymax * r.height / q.H, min = Math.ceil((q.t + 300) / 100) * 100; q.v = Math.max(min, Math.min(19500, Math.round((q.a + (q.y0 - e.clientY) / pf) / 100) * 100));
    const Y = Math.max(8, 13 + (1 - Math.min(q.ymax, q.v) / q.ymax) * (q.H - 16)), W = s.viewBox.baseVal.width, t = s.querySelector('.mpcog'); s.querySelector('.mpav')?.setAttribute('transform', `translate(0,${(Y - q.Y).toFixed(1)})`); t.textContent = `${fmt(q.v)} ft`; t.setAttribute('x', Math.max(34, Math.min(W - 34, q.X + (q.X > W - 90 ? -52 : 52)))); t.setAttribute('y', Math.max(15, Math.min(q.H - 6, Y + 5)));
  }
  CV().movible(mini, '.thead');
  return mini;
}
// techo del perfil pequeño: 1.500 ft sobre lo más alto (vuelo o relieve); y si hay espacios aéreos justo encima (su base, a menos de 3.000 ft
// de lo más alto), se sube hasta enseñar 1.000 ft del más alto de ellos: es el techo que no puedes pasar, y antes quedaba fuera del dibujo (TMA a 6.500 ft volando a 4.500)
function techoMini(P, top) {
  const bases = P.s.flatMap(p => (p.sp || []).map(x => x.lo)).filter(v => v > top && v < top + 3000);
  return Math.ceil((Math.max(top + 1500, bases.length ? Math.max(...bases) + 1000 : 0)) / 1000) * 1000;
}
// espacios aéreos, NOTAM y zonas que cruza el perfil pequeño, entre sus límites
function zonasMini(P, ymax, ln) {
  const E = CV().espacios; let g = '';
  const runs = new Map();
  P.s.forEach((p, i) => { for (const sp of p.sp) { if (sp.lo >= ymax) continue; const a = runs.get(sp.it) || []; const last = a[a.length - 1];
    if (last && last.i === i - 1) { last.list.push({...sp, d: p.d}); last.i = i; } else a.push({i, list: [{...sp, d: p.d}]}); runs.set(sp.it, a); } });
  for (const [it, a] of [...runs].sort((u, v) => v[0].lof - u[0].lof)) {
    const gr = E.gc(it.g);
    for (const rr of a) {
      let l = rr.list;
      if (l.length === 1) { const h = P.D / 300; l = [{...l[0], d: Math.max(0, l[0].d - h)}, {...l[0], d: Math.min(P.D, l[0].d + h)}]; }
      g += `<polygon points="${ln(l, p => p.hi)} ${ln([...l].reverse(), p => p.lo)}" fill="${gr.color}" fill-opacity="0.18" stroke="${gr.color}" stroke-width="1"${gr.dash ? ` stroke-dasharray="${gr.dash}"` : ''}><title>${esc(it.n)} ${esc(it.lo)}–${esc(it.hi)}</title></polygon>`;
    }
  }
  return g;
}
// sin ruta, volando: lo que tienes delante si sigues con el rumbo que llevas (5 NM por detrás y 25 por delante), y los demás aviones
let libre = null, libreBusy = false, libreFallo = 0;
function miniLibre(el) {
  const g = CV().gpsPos, v = CV().vueloEstado?.(), trk = v?.trk ?? v?.hdg ?? g.trk ?? 0, alt = g.alt ?? 0, k = Math.cos(rad(g.lat));
  const punto = nm => ({id: 'x' + nm, n: '', lat: g.lat + nm * Math.cos(rad(trk)) / 60, lon: g.lon + nm * Math.sin(rad(trk)) / 60 / k});
  // se rehace al virar o al avanzar; entre medias, el avión se mueve por el que hay
  const dv = libre ? Math.abs((trk - libre.trk + 540) % 360 - 180) : 999;
  let yo = 5;
  if (libre) { const e = (g.lon - libre.lon) * 60 * k, n = (g.lat - libre.lat) * 60, t = rad(libre.trk); yo = 5 + e * Math.sin(t) + n * Math.cos(t); if (dv > 3 || yo > 6 || yo < 4.5 || Math.abs(e * Math.cos(t) - n * Math.sin(t)) > 0.5) libre = null; }
  if (!libre || !libre.P.real && libre.n !== elev.size) { if (!libre) { libre = {trk, lat: g.lat, lon: g.lon, pts: [punto(-5), punto(25)]}; yo = 5; } libre.P = build(libre.pts, () => alt, 90); libre.n = elev.size; }
  const P = libre.P, sv = el.querySelector('.mpsvg'), W = sv.clientWidth || el.clientWidth || 300, H = sv.clientHeight || 86;
  const ymax = techoMini(P, Math.max(alt, ...P.s.map(p => p.t))), T0 = 13, B0 = 3;
  const [ML, MR] = margMini(), x = d => ML + d / P.D * (W - ML - MR), y = f => T0 + (1 - Math.max(0, Math.min(ymax, f)) / ymax) * (H - T0 - B0);
  const ln = (arr, fy) => arr.map(p => `${x(p.d).toFixed(1)},${y(fy(p)).toFixed(1)}`).join(' ');
  let h = ''; const paso = ymax > 8000 ? 4000 : 2000;
  for (let f = paso; f < ymax; f += paso) h += `<line x1="4" x2="${W - 4}" y1="${y(f)}" y2="${y(f)}" class="mpgrid"/><text x="5" y="${y(f) - 2}" class="mpft">${f.toLocaleString('es-ES', {useGrouping: 'always'})}</text>`;
  h += zonasMini(P, ymax, ln) + `<polygon class="mpterr" points="${x(0)},${y(0)} ${ln(P.s, p => p.t)} ${x(P.D)},${y(0)}"/>`;
  for (const d of [10, 20]) h += `<line x1="${x(yo + d)}" x2="${x(yo + d)}" y1="${T0 - 1}" y2="${H - B0}" class="mpwp"/><text x="${x(yo + d)}" y="10" class="mpl" text-anchor="middle">${d} NM</text>`;
  // hacia dónde vas si sigues subiendo o bajando igual
  const fpn = (v?.vs || 0) * 60 / Math.max(40, v?.gs || v?.tas || 80), sue = P.s.reduce((a, b) => Math.abs(b.d - yo) < Math.abs(a.d - yo) ? b : a).t, d2 = Math.abs(fpn) < 5 ? P.D : Math.min(P.D, yo + (fpn > 0 ? ymax - alt : alt - Math.min(alt, sue)) / Math.abs(fpn));
  h += `<line x1="${x(yo)}" y1="${y(alt)}" x2="${x(d2)}" y2="${y(alt + fpn * (d2 - yo))}" class="mpfly mplibre"/>`;
  h += trafMini(libre.pts, P.wp, {x, y, ymax, W, H, a0: 0, a1: P.D}) + `<g class="mpav">${avionLado(x(yo), y(alt), 0.95)}</g>`; yoMini = {X: x(yo), Y: y(alt), a: alt, ymax, H, t: P.s.reduce((a, b) => Math.abs(b.d - yo) < Math.abs(a.d - yo) ? b : a).t};
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.innerHTML = h;
  if (!P.real && !libreBusy && Date.now() - libreFallo > 120e3) { libreBusy = true; loadTerrain(P.s).catch(() => { libreFallo = Date.now(); }).finally(() => { libreBusy = false; }); }
}
function lejosRuta(rp) {
  const g = CV().gpsPos, k = Math.cos(rad(g.lat)); let m = Infinity;
  for (let i = 0; i + 1 < rp.length; i++) {
    const ax = (rp[i].lon - g.lon) * 60 * k, ay = (rp[i].lat - g.lat) * 60, vx = (rp[i + 1].lon - rp[i].lon) * 60 * k, vy = (rp[i + 1].lat - rp[i].lat) * 60;
    const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / (vx * vx + vy * vy || 1))); m = Math.min(m, Math.hypot(ax + t * vx, ay + t * vy));
  }
  return m > 10;
}
// dónde está dibujado tu avión en el perfil pequeño, para cogerlo; mientras se arrastra, el perfil no se rehace
let yoMini = null, yoArr = null;
// qué ruta enseña: en la cabina (o volando, al pie del mapa), siempre la activa, que es por la que va el avión, aunque se esté mirando o cambiando la preparada (#115);
// en el Mapa y dentro del panel de la ruta, la que se está mirando
const miniGuia = () => !!CV().ruta?.h?.hayAct && (!!CV().vista?.perfilSlot?.() || enVuelo() && !CV().routeMode);
function miniUpd() { if (yoArr) return; if (miniGuia()) CV().ruta.con('guia', miniPinta); else miniPinta(); }
function miniPinta() {
  const r = CV().ruta, el = miniEl(); el.classList.toggle('prepa', !!r?.h?.prepa);
  // editando la ruta va dentro del panel de la ruta (para no taparlo); si no, al pie del mapa
  // (con el panel minimizado, al pie del mapa, justo encima de la barra del panel)
  const rp = CV().routeMode ? document.querySelector('.rpanel') : null;
  const panel = rp && !rp.classList.contains('min') ? rp.querySelector('.tbody') : null;
  // con el simulador en «planta», va dentro de su ventana (la vista 3D le da el sitio)
  const emb = CV().vista?.perfilSlot?.() || null;
  const cj = emb ? null : CV().cajon?.sitio?.(el);      // en el Mapa, en su lengüeta «Perfil» (modos.js)
  const host = cj || emb || panel || CV().map.getContainer();
  if (emb) el.style.bottom = '';
  else if (!panel && rp) { const m = CV().map.getContainer().getBoundingClientRect(), r = rp.getBoundingClientRect(); el.style.bottom = `${Math.max(18, m.bottom - r.top + 8)}px`; }
  else el.style.bottom = '';
  if (el.parentNode !== host) {
    panel && !emb && !cj ? panel.prepend(el) : host.append(el); el.classList.toggle('enpanel', !!panel && !emb && !cj); el.classList.toggle('enemb', !!emb); miniSig = '';
    el.style.translate = ''; el.dataset.mov = ''; el.classList.remove('movido');      // al cambiar de sitio, a su posición normal
  }
  // sin ruta, o volando a más de 10 NM de ella (donde el perfil de la ruta no te sirve): lo que tienes delante
  const hay = r?.pts?.length >= 2, sinR = !hay || enVuelo() && !CV().routeMode && lejosRuta(r.pts), ver = (miniOn() || !!emb) && !(rp && !panel && !emb && (innerHeight < 500 || !document.body.classList.contains('ancho'))) && (hay || enVuelo() && !CV().routeMode);
  el.classList.toggle('mplib', ver && sinR);
  for (const b of document.querySelectorAll('.minitgl')) b.setAttribute('aria-pressed', miniOn());
  el.hidden = !ver;
  document.body.classList.toggle('conmini', ver && !panel && !emb);
  if (!ver) return;
  if (sinR) { el.querySelector('.tsum').textContent = 'lo que tienes delante'; miniSig = miniBSig = ''; miniP = miniEsc = miniWin = null; if (!el.classList.contains('min') || panel || emb) miniLibre(el); return; }
  el.querySelector('.tsum').textContent = `${r.pts[0].icao || r.pts[0].n} → ${r.pts.at(-1).icao || r.pts.at(-1).n}${r.h?.hayAct && r.h.prepa ? ' · preparada' : ''}`;
  if (el.classList.contains('min') && !panel && !emb) { miniSig = ''; return; }
  el.querySelector('[data-z="sigue"]').hidden = !enVuelo();
  const sv = el.querySelector('.mpsvg'), W = sv.clientWidth || el.clientWidth || 300, H = sv.clientHeight || 86;
  // espacios aéreos: cargarlos si aún no están (y redibujar al llegar); la firma cambia con las capas visibles
  const E = CV().espacios, carga = E?.ensure?.();
  if (carga instanceof Promise && !miniEsp) { miniEsp = true; carga.then(() => { miniSig = ''; miniUpd(); }).catch(() => {}) /* (espacios.load() no rechaza: si falla, ya lo dice su toast) */; }
  const sig = [r.pts.map(p => p.id).join(), r.pts.slice(1).map((_, i) => r.legAlt(i)).join(), JSON.stringify(r.pasos), elev.size, W, H,
    carga instanceof Promise ? 0 : 1, E?.routeGroups?.().join(), CV().st?.acts?.join(), CV().notam?.on].join('|');
  if (sig !== miniBSig || !miniP) { miniBSig = sig; miniP = build(r.pts, r.legAlt, r.kt(), r.paso); miniSig = ''; }
  // ¿hay ya previsión de viento? (cuando llega, se vuelve a dibujar con las flechas)
  const V = CV().vientos, tw = r.times?.() || [], vtok = vientoOn() && V?.en && tw[0] ? (V.en(0, 0.5, (tw[0][0] + tw[0][1]) / 2, r.legAlt(0)) ? 2 : 1) : 0;
  const win = miniWin = ventana(miniP, emb), dsig = `${sig}|${win.a0.toFixed(2)}|${win.a1.toFixed(2)}|${vtok}${vientoModo()}`;
  el.classList.toggle('mpzoom', win.a1 - win.a0 < miniP.D - 0.01);
  if (dsig !== miniSig) {
    miniSig = dsig;
    const P = miniP, top = Math.max(...P.s.map(p => Math.max(p.alt, p.t))), ymax = techoMini(P, top);
    const [L0, R0] = margMini(), T0 = 13, B0 = 3, A0 = win.a0, AW = win.a1 - win.a0;
    const x = d => L0 + (d - A0) / AW * (W - L0 - R0), y = f => T0 + (1 - Math.max(0, Math.min(ymax, f)) / ymax) * (H - T0 - B0);
    const dentro = d => d >= A0 - 0.01 && d <= A0 + AW + 0.01;
    miniEsc = {x, y, P, ymax, W, H, a0: A0, a1: A0 + AW};
    const ln = (arr, fy) => arr.map(p => `${x(p.d).toFixed(1)},${y(fy(p)).toFixed(1)}`).join(' ');
    // rejilla de altitudes con su valor a la izquierda
    let g = '';
    const paso = ymax > 8000 ? 4000 : 2000;
    for (let f = paso; f < ymax; f += paso) g += `<line x1="${L0}" x2="${W - R0}" y1="${y(f)}" y2="${y(f)}" class="mpgrid"/><text x="${L0 > 9 ? 6 : L0 + 1}" y="${y(f) + (L0 > 9 ? 4 : -2)}" class="mpft">${f.toLocaleString('es-ES', {useGrouping: 'always'})}</text>`;
    // las nubes previstas a tu hora de paso, detrás de todo
    { const bs = []; let u = null;
      for (const p of P.s) { const t = tw[p.leg], len = P.wp[p.leg + 1] - P.wp[p.leg], f = len ? (p.d - P.wp[p.leg]) / len : 0, cl = t && V?.clouds?.(p.leg, f, t[0] + (t[1] - t[0]) * f) || null;
        if (u && u.k === cl?.k) u.d1 = p.d; else { if (u) u.d1 = p.d; u = cl ? {k: cl.k, l: cl.layers, d0: p.d, d1: p.d} : null; if (u) bs.push(u); } }
      g = dibujaNubes(bs.flatMap(b => b.l.filter(c => c.lo < ymax).map(c => ({x0: Math.max(L0, x(b.d0)), x1: Math.min(W - R0, x(b.d1)), y0: y(c.hi), y1: y(c.lo), c: c.c, t: `Nubes ${c.c} %`}))).filter(b => b.x1 > b.x0 + 2), 'm', W, 0, H) + g; }
    // espacios aéreos, NOTAM y zonas de actividad que cruza la ruta, entre sus límites (como en el perfil grande)
    g += zonasMini(P, ymax, ln);
    g += `<polygon class="mpterr" points="${x(0)},${y(0)} ${ln(P.s, p => p.t)} ${x(P.D)},${y(0)}"/>`;
    // tramos con poco margen sobre el relieve (menos de 500 ft, fuera del despegue y la llegada), en rojo
    for (const p of P.s) if (p.d > 3 && p.d < P.D - 3 && p.alt - p.t < 500) g += `<circle cx="${x(p.d)}" cy="${y(p.alt)}" r="2.5" class="mpbad"/>`;
    g += `<polyline class="mpfly" points="${ln(P.s, p => p.alt)}"/>`;
    // los números y los nombres, sin pisarse: primero la salida y el destino; si el nombre no cabe, solo el número, y si tampoco, solo la línea
    const ocN = [], ordN = [0, P.wp.length - 1, ...P.wp.keys()].filter((v, i, l) => l.indexOf(v) === i);
    ordN.forEach(i => { const d = P.wp[i];
      if (!dentro(d)) return;
      const a = r.pts[i], tx = Math.max(L0 + 14, Math.min(W - R0 - 46, x(d))), cabe = t => { const w = t.length * 3.3 + 2; if (ocN.some(o => Math.abs(o[0] - tx) < o[1] + w)) return ''; ocN.push([tx, w]); return t; }, rN = cabe(r.rotulo(i, 7)) || cabe(String(i + 1));
      g += `<line x1="${x(d)}" x2="${x(d)}" y1="${T0 - 1}" y2="${H - B0}" class="mpwp"/><text x="${tx}" y="10" class="mpl">${esc(rN)}</text>`;
    });
    // altitud de cada tramo, encima de la línea, si cabe
    const rot = [];   // dónde queda la altitud de cada tramo
    // los puntos del perfil que no son de la ruta: un rombo, y con su altitud donde no se llega a la del tramo (que no se escribe, porque no se vuela)
    for (const h of P.hitos) if (dentro(h.d)) { const X = x(h.d), Y = y(h.alt); g += `<g class="mphito"><title>${esc(hitoTxt(h))}</title><path d="M${X.toFixed(1)} ${(Y - 4.5).toFixed(1)}l4.5 4.5l-4.5 4.5l-4.5 -4.5Z"/></g>`; if (h.pide) { const yy = Math.max(T0 + 9, Y - 7), tx = Math.max(L0 + 24, Math.min(W - R0 - 24, X)); rot.push({x: tx, y: yy}); g += `<text x="${tx}" y="${yy}" class="mpalt">${fmt(Math.round(h.alt / 10) * 10)} ft</text>`; } }
    for (let i = 0; i + 1 < P.wp.length; i++) {
      const x0 = Math.max(L0, x(P.wp[i])), x1 = Math.min(W - R0, x(P.wp[i + 1])), alt = r.legAlt(i);
      if (x1 - x0 < 44 || !alt || P.hitos.some(h => h.leg === i && h.pide && dentro(h.d))) continue;
      const yy = Math.max(T0 + 9, y(alt) - 4); rot.push({x: (x0 + x1) / 2, y: yy});
      g += `<text x="${(x0 + x1) / 2}" y="${yy}" class="mpalt">${alt >= 10000 ? 'FL' + Math.round(alt / 100) : alt.toLocaleString('es-ES', {useGrouping: 'always'}) + ' ft'}</text>`;
    }
    // viento previsto a lo largo de la trayectoria (a la altitud planificada y a la hora a la que pasas), encima de la
    // línea, como en el perfil grande (vientoEn)
    // (la línea, con x2 delante: el recorte se cierra en la primera «<line x1» de los puntos de la ruta)
    if (vtok === 2) {
      const cols = Math.max(2, Math.floor((W - L0 - R0) / 58));
      let vs = '';
      for (let c = 0; c < cols; c++) {
        const d = A0 + (c + 0.5) / cols * AW, p = P.s.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a), t = tw[p.leg];
        if (!t || p.d < 1 || p.d > P.D - 1) continue;
        const len = P.wp[p.leg + 1] - P.wp[p.leg], f = len ? (p.d - P.wp[p.leg]) / len : 0, ms = t[0] + (t[1] - t[0]) * f;
        const w = V.en(p.leg, f, ms, p.alt); if (!w) continue;
        const q = vientoEn(w, r.course(p.leg), true);
        const yy = Math.max(T0 + 16, y(p.alt) - 9), xx = x(p.d);
        if (rot.some(q => Math.abs(q.x - xx) < 34 && Math.abs(q.y - yy + 6) < 20)) continue;   // taparía el rótulo de la altitud del tramo
        vs += `<g class="pv ${q.cls}" transform="translate(${xx.toFixed(1)},${yy.toFixed(1)})">${q.g}<title>Viento a ${p.alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft, ${q.t}</title></g>`;
      }
      g += `<g class="pvs mpvs">${vs}</g>`;
    }
    g += `<g class="mpyo"></g>`;
    // lo que queda fuera del trozo que se ve, recortado (la rejilla y los rótulos van fuera del recorte)
    const k = g.indexOf('<polygon'), rec = `<defs><clipPath id="mpclipv"><rect x="${L0}" y="0" width="${W - L0 - R0}" height="${H}"/></clipPath></defs>`;
    const gg = k < 0 ? g : g.slice(0, k) + `<g clip-path="url(#mpclipv)">` + g.slice(k).replace('<line x1="', '</g><line x1="');
    if (AW < P.D - 0.01) g = rec + gg + `<text x="${W - R0 - 2}" y="${H - B0 - 3}" class="mpft" text-anchor="end">${Math.round(A0)}–${Math.round(A0 + AW)} de ${Math.round(P.D)} NM</text>`;
    else g = rec + gg;
    el.querySelector('.mpsvg').setAttribute('viewBox', `0 0 ${W} ${H}`);
    el.querySelector('.mpsvg').innerHTML = g;
    if (!P.real && !miniBusy && Date.now() - miniFallo > 120e3) { miniBusy = true; loadTerrain(P.s).then(() => { miniBusy = false; miniSig = ''; miniUpd(); }).catch(() => { miniBusy = false; miniFallo = Date.now(); }); }   // (si falla, otra vez dentro de 2 min, no a cada momento)
  }
  // tu avión en el perfil (modo vuelo): el punto de la ruta más cercano a tu posición, a tu altitud GPS
  const g = CV().gpsPos, yo = el.querySelector('.mpyo');
  yoMini = null; if (yo) yo.innerHTML = miniEsc ? trafMini(r.pts, miniEsc.P.wp, miniEsc) : '';
  if (g && yo && miniEsc && Date.now() - g.t < 30000) {
    const {x, y, P} = miniEsc;
    let best = null, bd = Infinity;
    for (const p of P.s) { const d = (p.lat - g.lat) ** 2 + ((p.lon - g.lon) * Math.cos(rad(g.lat))) ** 2; if (d < bd) { bd = d; best = p; } }
    const lejos = Math.sqrt(bd) * 60 > 10;          // a más de 10 NM de la ruta no se dibuja
    // en el simulador sale siempre, para poder cogerlo: si está fuera del trozo que se ve (o lejos de la ruta), en el borde de su lado, a su altitud y con una flecha
    const fuera = !best ? 0 : miniWin && best.d < miniWin.a0 ? -1 : miniWin && best.d > miniWin.a1 ? 1 : lejos ? (best.d > P.D / 2 ? 1 : -1) : 0, enSim = !!CV().simEstado?.() && !CV().simwin?.real;
    if (best && (!fuera || enSim)) {
      const {W, H, ymax} = miniEsc, [ML, MR] = margMini(), a = g.alt ?? best.alt, Y = Math.max(fuera ? 14 : 8, y(a)), der = Y < 46 ? 46 : Y > H - 46 ? 128 : 0, X = fuera < 0 ? ML + 28 : fuera > 0 ? W - MR - 28 - der : x(best.d), f = X + fuera * 25;       // (a la derecha, sin meterse debajo de los botones)
      yo.innerHTML += `<g class="mpav${fuera ? ' fuera' : ''}">${avionLado(X, Y, 0.95)}${fuera ? `<path d="M${f} ${Y}l${-fuera * 8} -6v12z"/><text x="${X}" y="${Y > H - 26 ? Y - 11 : Y + 21}" text-anchor="middle">${fmt(Math.round(a / 10) * 10)} ft</text>` : ''}</g>`; { const M = CV().maniobra?.(); if (M && M.k !== 'ruta') yo.innerHTML += `<text class="mpman" x="${ML + 6}" y="${H - 24}">${M.k === 'circ' ? 'En el circuito' : 'Fuera de la ruta'}</text>`; }      // (el perfil es el de la ruta: si se está haciendo otra cosa, se dice)
      yoMini = {X, Y, a, ymax, H, t: lejos ? 0 : best.t};
    }
  }
}
new ResizeObserver(() => { miniSig = ''; miniUpd(); }).observe(CV().map.getContainer());
setInterval(miniUpd, 2000);
setTimeout(miniUpd, 500);
// en fase de captura: el panel de la ruta no deja pasar los clics hacia arriba y el botón no hacía nada
document.addEventListener('click', e => { const b = e.target.closest?.('.minitgl'); if (b) CV().ordenes.dedo('ver.capa', {capa: 'mini-perfil', estado: miniOn() ? 'no' : 'si'}); }, true);

// altitud planificada de la ruta (con subidas y bajadas) en el punto de la ruta más cercano, a partir del tramo «desde»
// (para el simulador: «seguir la altitud de la ruta»)
let altCache = new Map();       // (dos rutas a la vez: la activa y la preparada)
function perfilRuta() {
  const r = CV().ruta; if (!r || r.pts.length < 2) return null;
  const sig = [r.pts.map(p => p.id).join(), r.pts.slice(1).map((_, i) => r.legAlt(i)).join(), JSON.stringify(r.pasos), r.kt(), r.climbFpm(), r.descFpm(), elev.size, (CV().espacios?.routeGroups?.() || []).join(), CV().espacios?.cargado].join('|');
  let P = altCache.get(sig); if (!P) { if (altCache.size > 2) altCache.delete(altCache.keys().next().value); altCache.set(sig, P = build(r.pts, r.legAlt, r.kt(), r.paso)); setTimeout(() => CV().ruta?.pintaHitos?.()); }
  return P;
}
// para la altitud recomendada de un tramo: el relieve más alto del tramo (sin contar las 3 NM del despegue y del aterrizaje)
// y los espacios aéreos (y NOTAM, zonas activas) que hay encima del tramo, con sus límites en ft
function tramoInfo(i) {
  const P = perfilRuta(); if (!P) return null;
  let terr = -Infinity; const sp = new Map();
  for (const p of P.s) {
    if (p.leg !== i) continue;
    if (p.d >= 3 && p.d <= P.D - 3) terr = Math.max(terr, p.t);
    for (const x of p.sp) { const o = sp.get(x.it); if (!o) sp.set(x.it, {lo: x.lo, hi: x.hi}); else { o.lo = Math.min(o.lo, x.lo); o.hi = Math.max(o.hi, x.hi); } }
  }
  return {terr: isFinite(terr) ? terr : null, sp, real: P.real};
}
function altRuta(lat, lon, desde = 0) {
  const P = perfilRuta(); if (!P) return null;
  const d0 = P.wp[Math.max(0, Math.min(desde, P.wp.length - 1))] ?? 0;
  let best = -1, bd = Infinity;
  P.s.forEach((p, i) => { if (p.d < d0) return; const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos(rad(lat))) ** 2; if (d < bd) { bd = d; best = i; } });
  if (best < 0) return null;
  // en la subida, la altitud a la que acaba (si ya vas más alto que la línea de subida, no hay que bajar)
  let k = best; while (k + 1 < P.s.length && P.s[k + 1].alt > P.s[k].alt + 1) k++;
  // el relieve más alto de la ruta desde un poco antes hasta 5 NM por delante (para no comerse el monte)
  const dB = P.s[best].d; let suelo = -Infinity;
  for (let j = best; j >= 0 && dB - P.s[j].d <= 1; j--) suelo = Math.max(suelo, P.s[j].t ?? -Infinity);
  const delante = [];                                            // [NM por delante, relieve en ft] hasta 5 NM
  for (let j = best; j < P.s.length && P.s[j].d - dB <= 5; j++) { suelo = Math.max(suelo, P.s[j].t ?? -Infinity); if (P.s[j].t != null) delante.push([P.s[j].d - dB, P.s[j].t]); }
  // pendiente de la línea planificada aquí (ft por NM; + sube, − baja)
  const n1 = P.s[Math.min(best + 1, P.s.length - 1)], n0 = P.s[best], pend = n1.d > n0.d ? (n1.alt - n0.alt) / (n1.d - n0.d) : 0;
  // la altitud a la que se va: el final de la subida o de la bajada en la que se está (o la del tramo, en llano)
  let b = best; while (b + 1 < P.s.length && P.s[b + 1].alt < P.s[b].alt - 1) b++;
  return {meta: Math.round(k > best ? P.s[k].alt : P.s[b].alt), pend, delante, alt: Math.round(P.s[best].alt), sube: k > best, techo: Math.round(P.s[k].alt), suelo: isFinite(suelo) ? Math.round(suelo) : null};
}
// ¿hay que avisar del terreno? Lejos de los campos, si pasas a menos de 500 ft del relieve de las próximas 5 NM. Cerca de un campo y bajo
// (despegando, en el circuito o aterrizando) el suelo está cerca por fuerza: solo cuenta un monte (más de 500 ft sobre el campo) que, a lo
// que subes, no vayas a pasar con 200 ft; y con el circuito del piloto automático, nada
function terrenoAviso(p, alt, desde, sube) {
  if (alt == null) return null;
  const a = altRuta(p.lat, p.lon, desde); if (!a || a.suelo == null) return null;
  const f = CV().faseCampo?.(p, alt);
  if (!f) return alt - a.suelo < 500 ? {margen: Math.round(alt - a.suelo)} : null;
  if (f.aterriza) return null;
  const e = ftOf(f.campo), m = a.delante.filter(([d, t]) => t > e + 500 && alt + (sube ? 250 * d : 0) < t + 200);
  return m.length ? {margen: Math.round(alt - Math.max(...m.map(x => x[1]))), nm: m[0][0]} : null;
}
// el relieve de un sitio, ya (ft), si su trozo está cargado; si no, lo pide y devuelve null
const listas = new Map();
function altoYa(lat, lon) {
  const n = 2 ** ZT, la = rad(lat), xf = (lon + 180) / 360 * n, yf = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n, x = Math.floor(xf), y = Math.floor(yf), k = `${x}/${y}`, d = listas.get(k);
  if (!d) { if (d === undefined) { if (listas.size > 12) listas.delete(listas.keys().next().value); listas.set(k, null); tesela(x, y).then(v => { v ? listas.set(k, v) : listas.delete(k); }); } return null; }
  const i = (Math.min(255, Math.floor((yf - y) * 256)) * 256 + Math.min(255, Math.floor((xf - x) * 256))) * 4; return Math.max(0, d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768) * M2FT;
}
CV().perfil = {hitoTxt, prueba: paso => { const r = CV().ruta; return build(r.pts, r.legAlt, r.kt(), paso, true); }, avion: avionLado, alto: altTesela, altoYa, tesela, ZT, mini: miniUpd, altRuta, terrenoAviso, tramoInfo, ruta: perfilRuta, miniOn, miniSet, open, refresh: () => dlg?.open && draw(), refreshTraf: () => dlg?.open && cur && svg(),
  // el relieve de una ruta que todavía no está puesta, para comprobarla antes (aipilot.js); ini y fin: las NM de cada extremo que no cuentan, por despegar o aterrizar ahí
  async relieve(pts, altOf, kt, ini = 3, fin = 3) {
    const l = pts.map(p => p.elev === undefined ? {...p, elev: null} : p); let P = build(l, altOf, kt); try { await loadTerrain(P.s); P = build(l, altOf, kt); } catch { /* sin conexión: aproximado */ }
    return {D: P.D, real: P.real, s: P.s, tramos: pts.slice(1).map((_, i) => { const m = P.s.filter(p => p.leg === i && p.d >= ini && p.d <= P.D - fin).map(p => p.t); return {max: m.length ? Math.max(...m) : null}; })};
  },
  // para el panel de la ruta y el texto copiado (relieve real si ya se cargó, si no aproximado)
  inside: (pts, altOf, kt) => { const P = build(pts, altOf, kt); return {legs: inside(P, pts.length - 1), real: P.real, clr: clearance(P)}; }};
}
