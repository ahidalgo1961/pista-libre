{
// Capa «Viento» del mapa (deseo de Agustín, #33, 28/12/2026): el viento previsto a varias altitudes, con un fondo de color
// por intensidad y líneas que se mueven con el viento, hora a hora durante 48 h.
// - Datos: data/vientos/{10m,a1000…a10000}.json (scripts/fetch_vientos.py, Open-Meteo, rejilla de 1°, cada 6 horas, un
//   dato cada 3 h; aquí se interpola en el espacio y en el tiempo). Solo se baja la altura que se mira.
// - Las altitudes son pies sobre el mar. Donde el terreno está más alto (data/relieve_viento.json) a esa altitud no hay viento: se pinta el de
//   superficie (10m.json), con líneas más finas y tenues y el fondo más apagado, para no dejar huecos que parezcan un fallo (#106). Si no llega, hueco y se dice.
// - Sus mandos van en la lengüeta «Meteo» y en ningún otro sitio (Agustín, 31/12/2026).
// - La hora es la «hora fija» compartida con la meteo (cuando.js): mover una mueve la otra.
// - Si la Previsión VFR o los buitres ya colorean el mapa, el viento no pone su fondo: quedan solo las líneas. Siempre en blanco, nunca en
//   oscuro, que tapaba demasiado (Agustín, 01/01/2027, #108); sin su fondo llevan un borde oscuro muy tenue, para leerse sobre el mapa claro.
// - Las líneas se ajustan solas al aparato: si el mapa no llega a moverse con soltura (menos de unos 45 fotogramas por
//   segundo, o más de 8 ms en pintarlas), se quitan líneas y, si no basta, se pintan una de cada tres veces (de serie, una de cada dos). En modo
//   Vuelo se empieza ya con menos (1.000 como mucho y a 30 por segundo): el vuelo manda.
const PAGES = 'https://ahidalgo1961.github.io/pista-libre/';
const CV = () => window.CV;
const map = CV().map;
const KEY = 'pistalibre-viento';
const ALTS = [1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000];   // los mismos que en scripts/fetch_vientos.py
const miles = n => String(n).replace(/\B(?=(\d{3})+$)/, '.');
const NIV = {'10m': ['Suelo', 'Viento a 10 m sobre el suelo'], ...Object.fromEntries(ALTS.map(a => [`a${a}`, [`${miles(a)} ft`, `Viento a ${miles(a)} ft sobre el mar`]]))};
const ORDEN = Object.keys(NIV);   // de abajo arriba
// a qué velocidad van las líneas: píxeles por segundo por cada nudo. Hasta la 2.93 eran 18 (y el doble en pantallas de 120 Hz)
const VEL = {quieta: [0, 'Quietas', 'Flechas quietas: sin movimiento'], lenta: [1.2, 'Lentas', 'Las líneas se mueven muy despacio'],
  normal: [2.8, 'Normales', 'Las líneas se mueven a un paso tranquilo'], rapida: [7, 'Rápidas', 'Las líneas se mueven deprisa']};
const st = Object.assign({on: false, nivel: 'a2500', alturas: ORDEN.filter(k => k !== 'a4000'), vel: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'quieta' : 'lenta'},
  JSON.parse(localStorage.getItem(KEY) || '{}'));
// lo guardado por la 2.92 y la 2.93, que iban por niveles de presión
st.nivel = {925: 'a2500', 850: 'a5000', 700: 'a10000'}[st.nivel] || st.nivel;
st.alturas = ORDEN.filter(k => st.alturas.includes(k)); if (!st.alturas.length) st.alturas = [...ORDEN];
if (!st.alturas.includes(st.nivel)) st.nivel = st.alturas[0];
if (!VEL[st.vel]) st.vel = 'lenta';
const save = () => localStorage.setItem(KEY, JSON.stringify({on: st.on, nivel: st.nivel, alturas: st.alturas, vel: st.vel}));
// escala propia (no la de otras aplicaciones): azul grisáceo en calma → verde → amarillo → naranja → rojo → morado
const ESC = [[0, [120, 150, 190]], [8, [60, 170, 120]], [15, [210, 200, 60]], [22, [235, 140, 40]], [30, [210, 50, 50]], [40, [150, 50, 170]]];

// ---------- datos ----------
const datos = {}, pidiendo = {};
function carga(n) {
  const d = datos[n];
  if (d && Date.now() - d._t < 3600e3) return Promise.resolve(d);
  if (pidiendo[n]) return pidiendo[n];
  const f = `data/vientos/${n}.json`;
  const pide = u => fetch(u, {cache: 'no-cache'}).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)));
  return pidiendo[n] = pide((location.hostname.endsWith('github.io') ? '' : PAGES) + f).catch(() => pide(f))
    .then(j => { if (!j?.uv?.length || !j.rej) throw new Error('fichero sin datos'); j._t = Date.now(); datos[n] = j; return j; })
    .catch(e => { CV().log?.('viento', `no se ha podido cargar ${f}: ${e.message}`, 2); if (d) return d; throw e; })
    .finally(() => { pidiendo[n] = null; });
}
let D = null, uvAhora = null, msAhora = 0, error = '';
let S = null, uvSup = null;   // el viento de superficie, para donde el terreno está más alto que la altura elegida
const t0Ms = () => D ? D.t0 * 1000 : 0;
const finMs = () => D ? (D.t0 + (D.n - 1) * D.paso) * 1000 : 0;
const enRango = ms => Math.max(t0Ms(), Math.min(finMs(), ms));
// el viento de la hora elegida: mezcla de los dos datos de cada 3 h que la rodean
function mezcla() {
  if (!D) return;
  msAhora = enRango(CV().cuando.fija);
  uvAhora = aHora(D); uvSup = S && st.nivel !== '10m' ? aHora(S) : null;
}
function aHora(d) {
  const x = Math.max(0, Math.min(d.n - 1, (msAhora / 1000 - d.t0) / d.paso)), a = Math.floor(x), b = Math.min(d.n - 1, a + 1), f = x - a, A = d.uv[a], B = d.uv[b];
  return A.map((v, i) => v + (B[i] - v) * f);
}
// viento (u hacia el este, v hacia el norte, nudos) en un punto; null fuera de las rejillas
function uv(lat, lon, d = D, T = uvAhora) {
  if (!T) return null;
  const bl = CV().campo.bilineal;
  let off = 0;
  for (const r of d.rej) {
    const u = bl(r, lat, lon, T, off, 2, 0);
    if (u != null) return [u, bl(r, lat, lon, T, off, 2, 1)];
    off += 2 * r[3] * r[4];
  }
  return null;
}
// el viento se ve entero, también sobre los países apagados en Filtros: ayuda a entender la meteo de forma general (orden de Agustín, 30/12/2026)

// el relieve grueso (25 km): a una altitud no hay viento donde el terreno está más alto
let relieve = null, pideRel = null;
function cargaRelieve() {
  return relieve ? Promise.resolve(relieve) : pideRel = pideRel || fetch('data/relieve_viento.json').then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).then(j => relieve = j)
    .finally(() => { pideRel = null; });
}
function suelo(lat, lon) {
  if (!relieve) return null;
  let off = 0;
  for (const r of relieve.rej) { const v = CV().campo.bilineal(r, lat, lon, relieve.ft, off); if (v != null) return v; off += r[3] * r[4]; }
  return null;
}
const pies = () => st.nivel === '10m' ? Infinity : +st.nivel.slice(1);
const bajoTierra = (lat, lon) => suelo(lat, lon) > pies();
// lo que se dibuja en un sitio: el viento a la altura elegida o, si allí el terreno está más alto, el de superficie (el tercer valor lo dice)
function dibuja(lat, lon) {
  if (!bajoTierra(lat, lon)) return uv(lat, lon);
  const v = uvSup && uv(lat, lon, S, uvSup); if (v) v[2] = 1; return v || null;
}

// ---------- el fondo de color ----------
const pane = map.createPane('viento'); pane.style.zIndex = 356; pane.style.pointerEvents = 'none';
const fpane = map.createPane('vientof'); fpane.style.zIndex = 357; fpane.style.pointerEvents = 'none';
let campo = null;
const otroColor = () => CV().meteoMapa?.vis && CV().meteoMapa.ve('rej') || CV().capas?.vis;   // (lo que su lengüeta ha ocultado no colorea)
// «En el mapa» de la lengüeta Meteo (#80, #81): oculta el viento sin apagarlo; al volver a encenderlo, se ve
let vis = true;
function pintaFondo() {
  if (!st.on || !D || !vis) return campo?.quita();
  if (otroColor()) return campo?.quita();
  campo = campo || CV().campo({pane: 'viento'});
  campo.pon((la, lo) => {
    const v = dibuja(la, lo); if (!v) return null;
    const c = CV().campo.escala(ESC, Math.hypot(v[0], v[1]));
    return [c[0], c[1], c[2], v[2] ? 65 : 115];
  });
}

// ---------- las líneas que se mueven ----------
const cv = L.DomUtil.create('canvas', 'vientolin'), cx = cv.getContext('2d');
cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform';   // capa propia: pintar las líneas no obliga a repintar el mapa
let P = [], N = 0, anda = false, raf = 0, proy = null, tUlt = 0, tBorra = 0, medida = {n: 0, ms: 0, t0: 0}, recortado = false, cada = 2, k = 0;
let ultima = null, seVe = true, f = 0;   // la última medida: lo que costaban las líneas y a cuántos fotogramas iba el mapa
const enVuelo = () => CV().modos?.modo === 'vuelo';
const cadaMin = () => enVuelo() || st.vel !== 'rapida' ? 2 : 1;   // despacio, a 30 por segundo se ve igual y gasta la mitad
const quieto = () => !map._animatingZoom && !moviendo;
let moviendo = false;
const maxLineas = () => { const s = map.getSize(); return Math.round(Math.min(enVuelo() ? 1000 : 2500, s.x * s.y / 110)); };
function colocaLienzo() {
  const s = map.getSize(), d = window.Lienzos?.escala?.() || devicePixelRatio || 1;      // (la finura de los lienzos del mapa: lienzos.js, #60)
  cv.width = Math.round(s.x * d); cv.height = Math.round(s.y * d); cv.style.width = s.x + 'px'; cv.style.height = s.y + 'px';
  cx.setTransform(d, 0, 0, d, 0, 0);
  L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
  proy = CV().campo.proy();
  cada = Math.max(cada, cadaMin());
  const n = maxLineas();
  if (!recortado || n < N) N = n;
  while (P.length < N) P.push(nace({}));
  P.length = N;
}
function nace(p) { const s = map.getSize(); p.x = Math.random() * s.x; p.y = Math.random() * s.y; p.e = 1.5 + Math.random() * 3.5; return p; }
function paso() {
  raf = 0;
  if (!anda || st.vel === 'quieta') return;
  // (mirar si el mapa se ve obliga al navegador a recolocar la página: solo cada medio segundo; de paso, si se ha pasado
  // a modo Vuelo, menos líneas y a 30 por segundo)
  if (!(++f % 30)) {
    seVe = map.getContainer().offsetParent !== null;
    if (enVuelo() && (N > 1000 || cada < 2)) { N = Math.min(N, 1000); P.length = Math.min(P.length, N); cada = Math.max(cada, 2); CV().log?.('viento', `modo Vuelo: ${N} líneas, una pintada de cada ${cada}`); }
  }
  const ve = !document.hidden && seVe;
  if (ve && quieto() && uvAhora && proy && ++k % cada === 0) {
    const t = performance.now(), s = map.getSize();
    if (!medida.n) medida.t0 = t;
    // el tiempo manda, no los fotogramas: igual de deprisa en una pantalla de 60 que en una de 120
    const dt = Math.min(.1, tUlt ? (t - tUlt) / 1000 : 0), px = VEL[st.vel][0] * dt; tUlt = t; tBorra += dt;
    // la estela se borra a golpes de 60 ms: más a menudo y más suave dejaría restos que no se van nunca
    if (tBorra >= .06) {
      cx.globalCompositeOperation = 'destination-in'; cx.fillStyle = `rgba(0,0,0,${Math.exp(-tBorra / (st.vel === 'lenta' ? 1 : st.vel === 'normal' ? .7 : .35)).toFixed(3)})`;
      cx.fillRect(0, 0, s.x, s.y); cx.globalCompositeOperation = 'source-over'; tBorra = 0;
    }
    const alto = new Path2D(), sup = new Path2D();
    for (const p of P) {
      const v = dibuja(proy.lat(p.y), proy.lon(p.x));
      if (!v || (p.e -= dt) < 0 || p.x < 0 || p.y < 0 || p.x > s.x || p.y > s.y) { nace(p); continue; }
      const nx = p.x + v[0] * px, ny = p.y - v[1] * px, q = v[2] ? sup : alto;   // igual a cualquier zoom
      q.moveTo(p.x, p.y); q.lineTo(nx, ny); p.x = nx; p.y = ny;
    }
    trazo(alto, 1.3); trazo(sup, 1, .7);
    // el aparato manda: lo que cuesta pintarlas y cada cuánto llega de verdad un fotograma
    medida.ms += performance.now() - t;
    if (++medida.n === 61) {
      const ms = medida.ms / 61, iv = (t - medida.t0) / 60, lento = ms > 8 || iv > 22 * cada;
      ultima = {ms: +ms.toFixed(1), fps: Math.round(1000 / iv), lineas: N, cada};
      if (lento && N > 300) { N = Math.max(300, Math.round(N * .6)); P.length = N; recortado = true; }
      else if (lento && cada < 3) cada++;
      // y si vuelve a ir sobrado (otra cosa lo frenaba un rato), se recuperan poco a poco
      else if (!lento && ms < 4 && iv < 18 * cada) {
        const tope = maxLineas();
        if (cada > cadaMin()) cada--;
        else if (N < tope) { N = Math.min(tope, Math.round(N * 1.25)); while (P.length < N) P.push(nace({})); }
      }
      if (lento) CV().log?.('viento', `el mapa iba a ${Math.round(1000 / iv)} fotogramas por segundo (${ms.toFixed(1)} ms en las líneas): bajo a ${N} líneas, una pintada de cada ${cada}`, 1);
      medida = {n: 0, ms: 0, t0: 0};
    }
  }
  raf = requestAnimationFrame(paso);
}
// siempre en blanco (#108). Con su fondo de color, sin más; sin él, con un borde oscuro muy tenue por debajo
function trazo(q, ancho, a = .85, c = cx) {
  if (!campo?.puesto) { c.strokeStyle = `rgba(15,23,42,${(a * .14).toFixed(2)})`; c.lineWidth = ancho + 1.2; c.stroke(q); }
  c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = ancho; c.stroke(q);
}
// «Quietas»: una flecha cada tanto, hacia donde sopla, más larga cuanto más fuerte
function flechas() {
  if (!anda || st.vel !== 'quieta' || !proy) return;
  cx.clearRect(0, 0, cv.width, cv.height); if (uvAhora) ponFlechas(cx, proy, 44);
}
function ponFlechas(c, Q, cadaPx) {
  const alto = new Path2D(), sup = new Path2D();
  for (let y = 24; y < Q.h; y += cadaPx) for (let x = 24; x < Q.w; x += cadaPx) {
    const la = Q.lat(y), lo = Q.lon(x), v = dibuja(la, lo); if (!v) continue;
    const kt = Math.hypot(v[0], v[1]); if (kt < 1) continue;
    const q = v[2] ? sup : alto, l = (5 + Math.min(kt, 40) * .3) * (v[2] ? .75 : 1), a = v[0] / kt, b = -v[1] / kt, X = x + a * l, Y = y + b * l;
    q.moveTo(x - a * l, y - b * l); q.lineTo(X, Y);
    q.moveTo(X - 5 * a - 3.5 * b, Y - 5 * b + 3.5 * a); q.lineTo(X, Y); q.lineTo(X - 5 * a + 3.5 * b, Y - 5 * b - 3.5 * a);
  }
  trazo(alto, 1.6, .85, c); trazo(sup, 1, .6, c);
}
// para la planta del Vuelo y del simulador (espejo.js, #111): flechas quietas y separadas. Ahí el mapa gira y sigue al avión, y unas líneas en marcha costarían lo que necesita el vuelo
let version = 0;
const planta = () => st.on && vis && uvAhora ? {v: `${version}|${!!campo?.puesto}`, pinta(Q) {
  const t = document.createElement('canvas'), d = window.Lienzos?.escala?.() || devicePixelRatio || 1, c = t.getContext('2d'); t.width = Math.round(Q.w * d); t.height = Math.round(Q.h * d); c.setTransform(d, 0, 0, d, 0, 0); ponFlechas(c, Q, 62); return t; }} : null;
function ponVel(v) {
  if (!VEL[v]) return;
  st.vel = v; save(); CV().log?.('viento', `líneas ${VEL[v][1].toLowerCase()}`);
  if (st.on) { para(); arranca(); pintaPanel(); }
}
function arranca() {
  if (!vis) return;
  if (!cv.parentNode) fpane.appendChild(cv);
  recortado = false; cada = cadaMin(); tUlt = tBorra = 0; medida = {n: 0, ms: 0, t0: 0};
  colocaLienzo();
  anda = true; if (st.vel === 'quieta') flechas(); else if (!raf) raf = requestAnimationFrame(paso);
}
function para() { anda = false; cancelAnimationFrame(raf); raf = 0; cv.remove(); }
map.on('movestart zoomstart', () => { moviendo = true; if (anda) cx.clearRect(0, 0, cv.width, cv.height); });
map.on('moveend zoomend resize', () => { moviendo = false; if (anda) { colocaLienzo(); cx.clearRect(0, 0, cv.width, cv.height); P.forEach(nace); tUlt = 0; flechas(); } });

// ---------- panel ----------
const fmtH = ms => new Date(ms).toLocaleString('es-ES', {weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'});
const genTxt = () => { const g = D?.generado ? new Date(D.generado.replace('Z', ':00Z')) : null; return g && !isNaN(g) ? fmtH(+g) : '—'; };
let ctl = null, panel = null, eligiendo = false;
// poner o quitar una altura de la ventana; siempre queda una, y la que se está viendo no se quita sin cambiar a otra
function alterna(k) {
  const l = st.alturas.includes(k) ? st.alturas.filter(x => x !== k) : ORDEN.filter(x => x === k || st.alturas.includes(x));
  if (!l.length) return CV().toast('Tiene que quedar al menos una altura.', 3000);
  st.alturas = l; save();
  if (l.includes(st.nivel)) return pintaPanel();
  const i = ORDEN.indexOf(k); ponNivel(l.reduce((a, x) => Math.abs(ORDEN.indexOf(x) - i) < Math.abs(ORDEN.indexOf(a) - i) ? x : a));
}
const Panel = L.Control.extend({options: {position: 'bottomleft'}, onAdd() {
  const el = L.DomUtil.create('div', 'tpanel vtpanel');
  el.innerHTML = `<style>.vtpanel .vtniv{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:6px 0}.vtpanel .vtniv button{min-height:36px;padding:6px 2px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:13px}
      .vtpanel .vtniv.elige button{border-style:dashed}.vtpanel .vtniv.elige button[aria-pressed=true]{background:#e0e7ff;color:#0f172a;border:1px solid #0f172a}
      .vtpanel .vtfil{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.vtpanel .vtfil button{flex:1 1 auto;min-height:36px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:13px;color:#0f172a}
      .vtpanel .tpaso{min-width:40px;min-height:40px}.vtpanel .tt{height:40px}.vtpanel .tmsg:not(.mal){color:#334155;font-weight:500}
      .vtpanel .vtvel{font-size:12px;color:#475569;margin:8px 0 0}
      .vtpanel .vtniv button[aria-pressed=true]{background:#0f172a;color:#fff;border-color:#0f172a;font-weight:600}.vtpanel .vtley{display:flex;height:8px;border-radius:4px;overflow:hidden;margin-top:6px}
      .vtpanel .vtley+div{display:flex;justify-content:space-between;font-size:11px;color:#475569}</style>
    <div class="thead"><b class="ttl">Viento</b><span class="tsum"></span>${CV().visBoton('viento', 'Viento', vis)}
      </div>
    <div class="tbody">
      <div class="vtniv vtalt" role="group" aria-label="Altura"></div>
      <div class="trow"><button type="button" class="tpaso" data-vh="-1" aria-label="Una hora antes" title="Una hora antes">◀</button>
        <input class="tt" type="range" min="0" max="0" step="1" aria-label="Hora de la previsión" title="Hora de la previsión (hora de España)">
        <button type="button" class="tpaso" data-vh="1" aria-label="Una hora después" title="Una hora después">▶</button><output class="tl"></output></div>
      <p class="tdia"><span></span> <button type="button" class="tahora" data-vh="ahora" title="Volver a la hora de ahora">Ahora</button></p>
      <p class="tmsg"></p>
      <div class="vtley">${Array.from({length: 41}, (_, i) => `<span style="flex:1;background:rgb(${CV().campo.escala(ESC, i).map(Math.round)})"></span>`).join('')}</div>
      <div><span>0</span><span>10</span><span>20</span><span>30</span><span>40 kt o más</span></div>
      <p class="vtvel" id="vtvelt">Las líneas del mapa</p>
      <div class="vtniv" role="group" aria-labelledby="vtvelt">${Object.entries(VEL).map(([k, [, t, d]]) => `<button type="button" data-vv="${k}" title="${d}">${t}</button>`).join('')}</div>
      <div class="vtfil"><button type="button" class="vtelige" title="Elegir qué alturas salen en esta ventana">Elegir alturas</button><button type="button" class="vtquita" title="Quitar la capa de viento del mapa">Quitar el viento</button></div>
      <p class="tnote vtgen"></p>
    </div>`;
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  el.querySelector('.vtquita').onclick = () => setOn(false);
  el.querySelector('.vtelige').onclick = () => { eligiendo = !eligiendo; pintaPanel(); };
  el.querySelector('.tt').oninput = e => CV().cuando.setFija(t0Ms() + +e.target.value * 3600e3, 'viento');
  el.addEventListener('click', e => {
    const vv = e.target.closest('[data-vv]'); if (vv) return ponVel(vv.dataset.vv);
    const n = e.target.closest('[data-vn]'); if (n) return eligiendo ? alterna(n.dataset.vn) : ponNivel(n.dataset.vn);
    const b = e.target.closest('[data-vh]'); if (!b || !D) return;
    const ms = b.dataset.vh === 'ahora' ? Date.now() : enRango(msAhora + +b.dataset.vh * 3600e3);
    CV().cuando.setFija(ms, 'viento');
  });
  CV().movible?.(el, '.thead');
  return el;
}});
function pintaPanel() {
  if (!st.on) { ctl?.remove(); return; }
  const corto = D ? `${NIV[st.nivel][0]} · ${CV().cuando.hhmm(msAhora)}` : NIV[st.nivel][0];
  ctl = ctl || new Panel();
  if (!ctl._map) { ctl.addTo(map); panel = ctl.getContainer(); }
  const q = s => panel.querySelector(s);
  CV().visPon(q('.cajvis'), 'Viento', vis);
  const l = eligiendo ? ORDEN : st.alturas, va = q('.vtalt'), clave = eligiendo + l.join();
  if (va.dataset.l !== clave) { va.dataset.l = clave; va.classList.toggle('elige', eligiendo); va.innerHTML = l.map(k => `<button type="button" data-vn="${k}" title="${NIV[k][1]}">${NIV[k][0]}</button>`).join(''); }
  for (const b of va.children) b.setAttribute('aria-pressed', String(eligiendo ? st.alturas.includes(b.dataset.vn) : b.dataset.vn === st.nivel));
  q('.vtelige').textContent = eligiendo ? 'Listo' : 'Elegir alturas'; q('.vtelige').setAttribute('aria-pressed', String(eligiendo));
  for (const b of panel.querySelectorAll('[data-vv]')) b.setAttribute('aria-pressed', String(b.dataset.vv === st.vel));
  const n = D ? Math.round((finMs() - t0Ms()) / 3600e3) : 0, h = D ? Math.round((msAhora - t0Ms()) / 3600e3) : 0;
  const tt = q('.tt'); tt.max = n; tt.disabled = !D; if (document.activeElement !== tt) tt.value = h;
  q('.tl').textContent = D ? CV().cuando.hhmm(msAhora) : '--:--';
  const dif = D ? Math.round((msAhora - Date.now()) / 3600e3) : 0;
  q('.tdia span').textContent = D ? `${new Date(msAhora).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric'})} · ${dif ? `${dif > 0 ? 'dentro de' : 'hace'} ${Math.abs(dif)} h` : 'ahora'}` : '';
  q('.tahora').hidden = !dif || !D;
  q('.trow').hidden = CV().cuando.volando; if (CV().cuando.volando) q('.tahora').hidden = true;      // (volando, siempre la de ahora: #118)
  q('.tsum').textContent = D ? corto : '';
  q('.tmsg').textContent = eligiendo ? 'Toca las alturas que quieras tener aquí.' : error ? error : D ? [otroColor() && 'La Previsión VFR o los buitres ya colorean el mapa: del viento se ven solo las líneas.', st.nivel !== '10m' && relieve && (S ? `Donde el terreno pasa de ${NIV[st.nivel][0]} se ve el viento de superficie, con líneas más finas.` : `Sin viento donde el terreno pasa de ${NIV[st.nivel][0]}: no ha llegado el de superficie.`)].filter(Boolean).join(' ') : 'Cargando el viento previsto…';
  q('.tmsg').classList.toggle('mal', !!error);
  q('.vtgen').textContent = D ? `Previsión de Open-Meteo calculada el ${genTxt()} (se renueva cada 6 horas), en pies sobre el mar y en una rejilla de unos 100 km: no ve el viento local de valles y costas. Orientativa: consulta siempre la meteo oficial (AEMET) antes de volar.` : '';
}
function refresca() {
  if (!st.on) return;
  version++; mezcla(); pintaFondo(); flechas(); pintaPanel();
}
async function ponNivel(n) {
  if (!NIV[n]) return;
  if (!st.alturas.includes(n)) st.alturas = ORDEN.filter(k => k === n || st.alturas.includes(k));
  st.nivel = n; save(); CV().log?.('viento', `altura ${NIV[n][0]}`);
  if (!st.on) return;
  await usa(n);
}
async function usa(n) {
  error = ''; pintaPanel();
  // (sin el relieve se sigue, pero se dice: pintaría viento por dentro de las montañas)
  if (n !== '10m') await cargaRelieve().catch(e => { CV().log?.('viento', `sin el relieve: ${e.message}`, 2); CV().toast('No ha llegado el relieve: el viento se pinta también donde el terreno está más alto.', 5000, {ojo: true}); });
  // (el de superficie hace falta donde el terreno está más alto; si falla, el hueco se queda y lo dice la ventana)
  if (n !== '10m') carga('10m').then(d => { if (S !== d) { S = d; refresca(); } }).catch(() => { /* ya apuntado en carga() */ });
  try { const d = await carga(n); if (st.nivel !== n) return; D = d; }
  catch (e) {
    if (st.nivel !== n) return;
    D = uvAhora = null;   // no dejar en el mapa el viento de otra altura
    error = `No se ha podido bajar el viento previsto (${e.message}). Inténtalo dentro de un rato.`;
    CV().toast('No se ha podido bajar el viento previsto: la capa de viento está vacía.', 5000, {ojo: true});
  }
  refresca();
}
async function setOn(on) {
  if (on) vis = true;
  st.on = on; eligiendo = false; save(); CV().log?.('viento', `capa ${on ? 'encendida' : 'apagada'}`);
  CV().renderChips?.();
  if (!on) { para(); campo?.quita(); pintaPanel(); return; }
  pintaPanel(); arranca();
  await usa(st.nivel);
}

// ---------- detalle en un punto (pulsación larga: «En este punto») ----------
function enPunto(ll) {
  if (!st.on || !D || !vis) return null;
  const v = dibuja(ll.lat, ll.lng), alto = suelo(ll.lat, ll.lng), sup = alto > pies(); if (!v && !(sup && uv(ll.lat, ll.lng))) return null;
  if (sup && !v) return `<div class="espat"><b>Viento previsto · ${NIV[st.nivel][0]}</b><p>Aquí el terreno está a unos ${miles(Math.round(alto / 100) * 100)} ft: a ${NIV[st.nivel][0]} no hay viento que enseñar, y el de superficie no ha llegado. Elige una altura mayor.</p></div>`;
  const s = Math.round(Math.hypot(v[0], v[1])), dir = Math.round((Math.atan2(-v[0], -v[1]) * 180 / Math.PI + 360) % 360) || 360;
  return `<div class="espat"><b>Viento previsto · ${sup ? 'en superficie' : NIV[st.nivel][0]} · ${CV().esc(fmtH(msAhora))}</b>
    ${sup ? `<p>Aquí el terreno está a unos ${miles(Math.round(alto / 100) * 100)} ft, más alto que los ${NIV[st.nivel][0]} elegidos: se enseña el viento de superficie.</p>` : ''}
    <p>${s < 2 ? 'En calma' : `Del <b>${String(dir).padStart(3, '0')}°</b> a <b>${s} kt</b>`}</p>
    <small>Open-Meteo, en una rejilla de unos 100 km: orientativo, consulta siempre la meteo oficial (AEMET) antes de volar.</small></div>`;
}

const enMapa = v => { if (!st.on) return; vis = !!v; CV().log?.('viento', `capa ${vis ? 'a la vista' : 'oculta'} desde su lengüeta`); if (vis) { arranca(); refresca(); } else { para(); campo?.quita(); } pintaPanel(); CV().onCapas?.(); };
// otra capa se enseña o se oculta: el fondo de color entra o sale sin esperar al repaso de abajo
const repasa = () => { if (st.on && vis && D && !!campo?.puesto === !!otroColor()) refresca(); };
CV().vientoCapa = {get planta() { return planta(); }, setOn, enMapa, repasa, dibuja, get hora() { return D ? msAhora : 0; }, get vis() { return st.on && vis; }, get on() { return st.on; }, get nivel() { return st.nivel; }, ponNivel, ponVel, get fallo() { return st.on && vis ? error || '' : ''; }, get vel() { return st.vel; }, get alturas() { return [...st.alturas]; }, suelo, at: enPunto, uv: (la, lo) => uv(la, lo), get panel() { return panel; },
  get lineas() { return anda ? N : 0; }, get cada() { return cada; }, get medida() { return ultima; }};
CV().cuando.on(() => { if (st.on) refresca(); });
// la Previsión VFR o los buitres pueden encenderse o apagarse con el viento puesto: se mira cada poco si cambia el fondo
setInterval(repasa, 1500);
// renovar los datos (en GitHub cada 6 horas) si la app sigue abierta
setInterval(() => { if (st.on && D) { const g = D.generado; if (S) carga('10m').then(d => { if (S !== d) { S = d; refresca(); } }).catch(() => { /* ya apuntado: sigue el anterior */ }); carga(st.nivel).then(d => { if (d.generado !== g) { D = d; refresca(); } }).catch(() => { /* ya apuntado en carga(): se sigue con el dato anterior, que dice en el panel de cuándo es */ }); } }, 30 * 60e3);
if (st.on) setOn(true);
}
