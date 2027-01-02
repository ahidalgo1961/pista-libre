{
// El vigía: mira dónde está el avión, en vuelo real o en el simulador, y no la ruta. Avisa de dos cosas:
//  · Espacios aéreos (CTR, TMA, zonas P, R y D, TSA y RMZ): antes de entrar (lo que tardas a este paso, con su clase, sus límites y la
//    frecuencia), al entrar y al salir. Las P, R y la clase A son avisos graves (rojo); el resto, de atención (ámbar).
//  · Obstáculos de 100 m o más (AIP España ENR 5.4, data/obstaculos.json): si por delante, a menos de 0,5 NM de tu derrota, pasas a
//    menos de 500 ft de su punta. Cerca de un campo, por debajo de 1.500 ft, solo se mira 1 NM y con 300 ft, para no avisar en cada circuito.
// Además pinta los obstáculos en el mapa (capa «Obstáculos», a partir del zoom 9).
// Los dos avisos se apagan en Ajustes → Sonido y avisos. Fuera de España no hay datos de obstáculos: se dice en la capa y en el manual.
const CV = () => window.CV, K = 'pistalibre-vigia', esc = s => CV().esc(String(s ?? ''));
const lee = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const st = Object.assign({esp: true, obs: true, capa: false}, lee()), guarda = () => localStorage.setItem(K, JSON.stringify(st));
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.hypot(x, y) * 3440.065; };
const rumbo = (a, b) => (deg(Math.atan2(rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), rad(b.lat - a.lat))) + 360) % 360;
const lejos = (a, d, r) => ({lat: a.lat + d * Math.cos(rad(r)) / 60, lon: a.lon + d * Math.sin(rad(r)) / 60 / Math.cos(rad(a.lat))});
const n1 = v => v.toFixed(1).replace('.', ','), mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const log = (t, n = 0) => CV().log?.('vigía', t, n);

// ---------- ¿vas por tierra? (vuelo real) ----------
// Con el GPS, «suelo» es solo ir a menos de 25 kt, y un coche va más deprisa (#51). Aquí se mira la altura sobre el terreno, y solo se calla si se sabe que vas pegado a él.
// En la duda (sin relieve, sin altitud, con datos viejos o disparatados) se avisa: callar en el aire es peor que avisar de más en un coche.
// Se deja el suelo con más de 80 ft durante 5 s. Tras 20 s seguidos por encima es un vuelo, y ya no se calla aunque se vuele bajo, hasta ir a menos de 25 kt cerca del suelo.
const BAJO = 80, SUBE = 5e3, VUELO = 20e3, DUDA = 20e3; let enTierra = false, vuelo = false, tAlto = 0, tDuda = 0;
function porTierra(e) {
  const T = Date.now(), g = CV().gpsPos, z = CV().perfil?.altoYa?.(e.lat, e.lon), h = z != null && g?.alt != null && T - g.t < 10e3 ? g.alt - z : null, antes = enTierra;
  if (h == null || h < -300) { tDuda ||= T; if (T - tDuda >= DUDA) { enTierra = false; tAlto = 0; } }          // (al pasar de un trozo de relieve a otro falta un momento: se espera un poco antes de dudar)
  else if (h > BAJO) { tDuda = 0; tAlto ||= T; if (T - tAlto >= VUELO) vuelo = true; if (T - tAlto >= SUBE) enTierra = false; if (vuelo && e.gs < 25 && h < 250) vuelo = false; }
  else { tDuda = tAlto = 0; if (vuelo && e.gs < 25) vuelo = false; enTierra = !vuelo; }
  if (enTierra !== antes) log(enTierra ? 'por tierra: no se vigila' : `ya no consta que vayas por tierra: se vigila${h == null ? ' (no se sabe la altura)' : ''}`); return enTierra;
}
// ---------- de dónde sale el avión ----------
function avion() {
  const hay = CV().vueloCtl?.hay; if (!hay || hay === 'sim' && CV().simPausado?.()) return null;
  const e = CV().vueloEstado?.(); if (!e || e.lat == null) return null; const tierra = hay !== 'sim' && porTierra(e); if (e.suelo) return null;
  if (tierra) { if (dentro.size || sabe.size) olvida(); return null; }          // (y se olvida en qué zonas estabas: al despegar se avisa otra vez)
  const alt = e.ind ?? e.alt; if (alt == null) return null;
  return {lat: e.lat, lon: e.lon, alt, gs: Math.max(40, e.gs || 0), trk: e.trk ?? e.hdg ?? 0, vs: e.vs || 0, hay};
}
// la altitud dentro de t minutos, con la velocidad vertical de ahora y como mucho ±1.000 ft
const altEn = (e, min) => e.alt + Math.max(-1000, Math.min(1000, e.vs * min));

// ---------- espacios aéreos ----------
const GR = ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'];
const QUE = {ctr: 'CTR', tma: 'TMA', p: 'zona prohibida', r: 'zona restringida', d: 'zona peligrosa', tsa: 'zona temporal', rmz: 'RMZ'};
const grave = it => it.g === 'p' || it.g === 'r' || it.c === 'A';
const clave = it => `${it.n}|${it.lo}|${it.hi}`;
const freq = it => { const f = (it.f || [])[0]; if (!f) return ''; const m = String(f).match(/(\d{3})[.,](\d{1,3})\s*(.*)/); return m ? `${m[3] ? m[3] + ' ' : ''}${m[1]},${m[2].padEnd(3, '0')}` : String(f); };
const ficha = it => { const q = /\b(CTR|TMA|ATZ|RMZ|TSA)\b/i.test(it.n) ? '' : QUE[it.g] || 'espacio'; return `${q}${it.c ? `${q ? ' ' : ''}clase ${it.c}` : ''}${q || it.c ? ', ' : ''}de ${it.lo} a ${it.hi}`; };
function enPunto(lat, lon, h) {
  const E = CV().espacios; if (!E?.n?.()) return [];
  const t = CV().perfil?.altoYa?.(lat, lon) ?? 0;     // sin la tesela del relieve, el suelo a 0: los límites AGL salen algo más bajos
  return E.hits(lat, lon, GR, true).filter(it => h >= E.ftAt(it.l, t) && h <= E.ftAt(it.u, t));
}
// lo que hay por delante se vuelve a decir a los 4 min si es grave (prohibida, restringida, clase A); si no, a la media hora (#74: en tomas y despegues, la misma zona en cada circuito)
let dentro = new Map(); const dichos = new Map(), REPITE = 30 * 60e3;
// El borde (#51): pegado al borde, o con la altitud rozando un límite, el GPS entra y sale cada pocos segundos. Para no avisar en cada vaivén:
//  · se sale cuando se está fuera por más de 0,1 NM o 100 ft, o 20 s seguidos;
//  · lo que el piloto sabe va en «sabe» (dentro o fuera, y cuándo se le dijo). Si vuelve a entrar antes de 3 min de un aviso de esa zona, no se le
//    dice; si sigue dentro pasados los 3 min, entonces sí. Y si sale de una en la que no se le dijo que estaba, tampoco. Las graves se avisan siempre al entrar.
const MNM = 0.1, MFT = 100, FUERA = 20e3, CALLA = 180e3, fuera = new Map(), sabe = new Map();
const olvida = () => { dentro = new Map(); fuera.clear(); sabe.clear(); };
function enBorde(it, e) {          // ¿está a menos de 0,1 NM y 100 ft de dentro? (el centro y ocho puntos alrededor)
  const E = CV().espacios, k = clave(it);
  return [e, ...[0, 45, 90, 135, 180, 225, 270, 315].map(r => lejos(e, MNM, r))].some(p => { const t = CV().perfil?.altoYa?.(p.lat, p.lon) ?? 0;
    return E.hits(p.lat, p.lon, GR, true).some(x => clave(x) === k && e.alt >= E.ftAt(x.l, t) - MFT && e.alt <= E.ftAt(x.u, t) + MFT); });
}
// Un cartel por suceso: si entras (o vas a entrar) en varios a la vez, van juntos en uno. Al entrar se quita el que lo anunciaba, y al salir, el de haber entrado.
// La radio avisa de las mismas zonas para llamar a tiempo: si ella ya lo ha hecho, aquí no se repite, salvo en las graves (y al revés, en radio.js)
const juntos = L => L.map(it => it.n).join(L.length > 2 ? ', ' : ' y ').replace(/, ([^,]*)$/, ' y $1'), una = it => { const f = freq(it); return `${ficha(it)}.${f ? ` Frecuencia ${f}.` : ''}`; };
function entra(L, g) {
  if (!L.length) return; const K = L.map(clave), N = L.map(it => it.n); window.Carteles.quitaZona(N); for (const k of N) window.Carteles.zona(k, 'vigia');
  const det = L.length === 1 ? `: ${una(L[0])}` : `. ${L.map(it => `${it.n}: ${una(it)}`).join(' ')}`, act = L.some(it => it.g === 'tsa' || it.g === 'd') ? ' Comprueba si está activa.' : '';
  CV().toast(`Entras en ${juntos(L)}${det}${act}`, 6000, {quien: 'Vigía', zonas: N, ...(g ? {grave: 'espacio', vale: () => K.some(k => dentro.has(k))} : {ojo: 'espacio'})}); di(g ? `Atención, dentro de ${juntos(L)}.` : `Entras en ${juntos(L)}.`, g);
}
function espacios(e) {
  const T = Date.now(), ahora = new Map(enPunto(e.lat, e.lon, e.alt).map(it => [clave(it), it])), sal = [];
  for (const k of ahora.keys()) fuera.delete(k);
  for (const [k, it] of dentro) {
    if (ahora.has(k)) continue; if (!fuera.has(k)) fuera.set(k, T);
    if (T - fuera.get(k) < FUERA && enBorde(it, e)) { ahora.set(k, it); continue; }          // todavía en el borde: sigue dentro
    fuera.delete(k); const dijo = sabe.get(k)?.d; if (dijo) { sal.push(it); sabe.set(k, {d: false, t: T}); } log(`sale ${it.n}${dijo ? '' : ' (sin avisar: no se le dijo que entraba)'}`);
  }
  if (sal.length) { window.Carteles.quitaZona(sal.map(it => it.n)); CV().toast(`Sales de ${juntos(sal)}.`, 3500, {quien: 'Vigía'}); }
  const nue = [...ahora].filter(([k]) => !dentro.has(k)).map(([, it]) => it); dentro = ahora;
  for (const it of nue) log(`entra ${it.n} a ${Math.round(e.alt)} ft`, grave(it) ? 1 : 0);
  // a quién se le dice que entra: a las que no sabe, salvo si se le avisó de esa zona hace menos de 3 min (y entonces se le dirá si sigue dentro)
  const avisa = [...ahora].filter(([k, it]) => !sabe.get(k)?.d && (grave(it) && nue.includes(it) || T - (sabe.get(k)?.t || 0) >= CALLA)).map(([k, it]) => (sabe.set(k, {d: true, t: T}), it));
  for (const it of nue) if (!avisa.includes(it)) log(`vuelve a ${it.n} antes de 3 min: no se avisa`);
  entra(avisa.filter(it => !grave(it)), false); entra(avisa.filter(grave), true);
  // por delante: lo que hay a 2 minutos (entre 1 y 6 NM), cada 0,5 NM. Las que vienen a la misma distancia, en un solo aviso
  const lim = Math.max(1, Math.min(6, e.gs * 2 / 60));
  for (let d = 0.5; d <= lim; d += 0.5) {
    const min = d / e.gs * 60, p = lejos(e, d, e.trk), L = enPunto(p.lat, p.lon, altEn(e, min)).filter(it => !ahora.has(clave(it)) && Date.now() - (dichos.get(clave(it)) || 0) >= (grave(it) ? 240e3 : REPITE));
    if (!L.length) continue; for (const it of L) { dichos.set(clave(it), Date.now()); log(`por delante ${it.n} a ${n1(d)} NM`, grave(it) ? 1 : 0); }
    const cuando = min < 1 ? `En ${Math.max(10, Math.round(min * 6) * 10)} s` : `En ${n1(min)} min`, G = L.filter(grave), O = L.filter(it => !grave(it) && !window.Carteles.zonaDicha(it.n, 'radio', 300e3));
    for (const [Q, g] of [[O, false], [G, true]]) {
      if (!Q.length) continue; const f = Q.length === 1 ? freq(Q[0]) : '', N = Q.map(it => it.n); if (g) window.Carteles.quitaZona(N); for (const k of N) window.Carteles.zona(k, 'vigia');
      const det = Q.length === 1 ? `: ${ficha(Q[0])}.${f ? ` Llama a ${f}.` : ''}` : `. ${Q.map(it => { const x = freq(it); return `${it.n}: ${ficha(it)}.${x ? ` Llama a ${x}.` : ''}`; }).join(' ')}`;
      CV().toast(`${cuando} (${n1(d)} NM) entras en ${juntos(Q)}${det}${g ? ' Cambia de rumbo o de altitud.' : ''}`, 8000, {quien: 'Vigía', zonas: N, ...(g ? {grave: 'espacio'} : {ojo: 'espacio'})});
      di(`${cuando.replace(',', ' coma ')} entras en ${juntos(Q)}.${f && !g ? ` Llama a ${f.replace(',', ' coma ')}.` : ''}`, g);
    }
  }
}

// ---------- obstáculos ----------
const TIPO = {E: 'aerogenerador', T: 'torre', A: 'antena', B: 'edificio', C: 'chimenea', G: 'grúa', P: 'mástil', R: 'puente', S: 'tendido eléctrico', L: 'luces', K: 'torre de control', O: 'obstáculo'};
let obs = null, cargando = null, info = null;
const celda = (la, lo) => `${Math.floor(la * 10)}/${Math.floor(lo * 10)}`;
function cargaObs() {
  return cargando ||= fetch('data/obstaculos.json').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(d => {
    obs = new Map(); info = {n: d.n, amdt: d.amdt, fuente: d.fuente};
    for (const [lat, lon, cima, alt, t, luz] of d.o) { const k = celda(lat, lon); if (!obs.has(k)) obs.set(k, []); obs.get(k).push({lat, lon, cima, alt, t, luz}); }
    log(`${d.n} obstáculos cargados (AIRAC ${d.amdt})`);
  }).catch(x => { cargando = null; log(`obstáculos sin cargar: ${x.message}`, 2); CV().toast(`No se han podido cargar los obstáculos (${x.message}). Sin ellos no hay avisos de obstáculos.`, 8000, {ojo: 'obstdatos', fijo: 1}); throw x; });
}
function cerca(lat, lon, r) {
  if (!obs) return []; const out = [], dl = Math.ceil(r / 6) + 1;
  for (let i = -dl; i <= dl; i++) for (let j = -dl; j <= dl; j++) for (const o of obs.get(celda(lat + i / 10, lon + j / 10)) || []) out.push(o);
  return out;
}
const obsDichos = new Map(); let obsUlt = 0;
function obstaculos(e) {
  if (!obs) { cargaObs().catch(() => {}) /* (cargaObs ya lo apunta y lo dice en un cartel) */; return; }
  const campo = CV().faseCampo?.(e, e.alt), lim = campo ? 1 : Math.max(1, Math.min(3, e.gs * 2 / 60)), margen = campo ? 300 : 500;
  let peor = null;
  for (const o of cerca(e.lat, e.lon, lim + 0.5)) {
    const d = nm(e, o); if (d > lim + 0.5) continue;
    const dif = rad(rumbo(e, o) - e.trk), a = d * Math.cos(dif), x = Math.abs(d * Math.sin(dif));
    if (a < -0.2 || a > lim || x > 0.5) continue;
    const h = altEn(e, Math.max(0, a) / e.gs * 60); if (h >= o.cima + margen) continue;
    if (!peor || a < peor.a) peor = {o, a, h};
  }
  if (!peor) return;
  const {o, a} = peor, k = `${o.lat},${o.lon}`;
  if (Date.now() - (obsDichos.get(k) || 0) < 120e3 || Date.now() - obsUlt < 20e3) return; obsDichos.set(k, Date.now()); obsUlt = Date.now();
  const sube = Math.ceil((o.cima + margen) / 100) * 100, que = TIPO[o.t] || 'obstáculo';
  CV().toast(`Obstáculo a ${n1(Math.max(0, a))} NM por delante: ${que}, punta a ${mil(o.cima)} ft (${mil(o.alt)} ft sobre el suelo). Sube a ${mil(sube)} ft o apártate.`, 8000, {quien: 'Vigía', grave: 'obstaculo', vale: () => Date.now() - obsUlt < 60e3});
  di(`Obstáculo delante. ${que[0].toUpperCase() + que.slice(1)}. Sube a ${mil(sube)} pies.`, true);
  log(`obstáculo ${que} cima ${o.cima} ft a ${n1(a)} NM, vas a ${Math.round(e.alt)} ft`, 1);
}

// ---------- la voz ----------
function di(t, urgente) { CV().voz?.di?.(t, {tipo: urgente ? 'alerta' : 'aviso', quien: 'Vigía', sinSub: true}); }       // (el cartel ya lo escribe)

// ---------- el bucle: cada 3 s, solo con un vuelo en marcha ----------
let ocupado = false, error = '';
setInterval(async () => {
  if (ocupado || !st.esp && !st.obs) return; const e = avion(); if (!e) { if (!CV().vueloCtl?.hay) { olvida(); enTierra = vuelo = false; tAlto = tDuda = 0; } return; }
  ocupado = true;
  try { if (st.esp) { await CV().espacios?.ensure?.(); espacios(e); } if (st.obs) obstaculos(e); error = ''; }
  catch (x) { if (x.message !== error) { error = x.message; log(`fallo: ${x.message}`, 2); CV().toast(`El vigía de espacios y obstáculos ha fallado: ${x.message}`, 8000, {ojo: 'vigia', fijo: 1}); } }
  finally { ocupado = false; }
}, 3000);

// ---------- la capa del mapa ----------
let capa = null;
const COL = {E: '#7c3aed', A: '#dc2626', T: '#dc2626', S: '#ea580c'};
async function pinta() {
  const map = CV().map; if (!map) return;
  if (!st.capa) { capa?.remove(); return; }
  try { await cargaObs(); } catch { st.capa = false; guarda(); return; }
  capa ||= L.layerGroup(); if (!map.hasLayer(capa)) capa.addTo(map); capa.clearLayers();
  if (map.getZoom() < 9) return;
  const b = map.getBounds().pad(0.1), r = L.canvas({padding: 0.2});
  for (const [k, l] of obs) { const [i, j] = k.split('/').map(Number); if (!b.intersects(L.latLngBounds([i / 10, j / 10], [(i + 1) / 10, (j + 1) / 10]))) continue;
    for (const o of l) L.circleMarker([o.lat, o.lon], {renderer: r, radius: o.alt >= 500 ? 5 : 4, color: '#fff', weight: 1, fillColor: COL[o.t] || '#b45309', fillOpacity: .95})
      .bindTooltip(`<b>${esc(TIPO[o.t] || 'Obstáculo')}</b><br>Punta: ${mil(o.cima)} ft · ${mil(o.alt)} ft sobre el suelo${o.luz === 1 ? '<br>Iluminado' : o.luz === 0 ? '<br>Sin iluminar' : ''}`).addTo(capa); }
}
const engancha = () => { const map = CV().map; if (!map) return setTimeout(engancha, 500); map.on('moveend zoomend', () => { if (st.capa) pinta(); }); if (st.capa) pinta(); };
engancha();

CV().vigia = {
  get esp() { return st.esp; }, get obs() { return st.obs; }, get capa() { return st.capa; }, get info() { return info; },
  ponEsp(v) { st.esp = !!v; guarda(); if (!v) olvida(); },
  ponObs(v) { st.obs = !!v; guarda(); },
  ponCapa(v) { st.capa = !!v; guarda(); pinta(); if (v && CV().map?.getZoom() < 9) CV().toast('Acerca el mapa para ver los obstáculos (solo España, de 100 m o más).', 4000); },
  cargaObs, enPunto, cerca: (lat, lon, r) => cerca(lat, lon, r)
};
}
