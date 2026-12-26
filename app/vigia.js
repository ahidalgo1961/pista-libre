{
// El vigía: mira dónde está el avión, en vuelo real o en el simulador, y no la ruta. Avisa de dos cosas:
//  · Espacios aéreos (CTR, TMA, zonas P, R y D, TSA y RMZ): antes de entrar (lo que tardas a este paso, con su clase, sus límites y la
//    frecuencia), al entrar y al salir. Las P, R y la clase A son avisos graves; el resto, normales.
//  · Obstáculos de 100 m o más (AIP España ENR 5.4, data/obstaculos.json): si por delante, a menos de 0,5 NM de tu derrota, pasas a
//    menos de 500 ft de su punta. Cerca de un campo, por debajo de 1.500 ft, solo se mira 1 NM y con 300 ft, para no avisar en cada circuito.
// Además pinta los obstáculos en el mapa (capa «Obstáculos», a partir del zoom 9).
// Los dos avisos se apagan en Ajustes → Sonido y avisos. Fuera de España no hay datos de obstáculos: se dice en la capa y en el manual.
const CV = () => window.CV, K = 'pistalibre-vigia', esc = s => CV().esc(String(s ?? ''));
const lee = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
const st = Object.assign({esp: true, obs: true, capa: false}, lee()), guarda = () => localStorage.setItem(K, JSON.stringify(st));
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.hypot(x, y) * 3440.065; };
const rumbo = (a, b) => (deg(Math.atan2(rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), rad(b.lat - a.lat))) + 360) % 360;
const lejos = (a, d, r) => ({lat: a.lat + d * Math.cos(rad(r)) / 60, lon: a.lon + d * Math.sin(rad(r)) / 60 / Math.cos(rad(a.lat))});
const n1 = v => v.toFixed(1).replace('.', ','), mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const log = (t, n = 0) => CV().log?.('vigía', t, n);

// ---------- de dónde sale el avión ----------
function avion() {
  const hay = CV().vueloCtl?.hay; if (!hay || hay === 'sim' && CV().simPausado?.()) return null;
  const e = CV().vueloEstado?.(); if (!e || e.lat == null || e.suelo) return null;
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
let dentro = new Map(); const dichos = new Map();
function espacios(e) {
  const ahora = new Map(enPunto(e.lat, e.lon, e.alt).map(it => [clave(it), it]));
  for (const [k, it] of ahora) if (!dentro.has(k)) {
    const f = freq(it), t = `Entras en ${it.n}: ${ficha(it)}.${f ? ` Frecuencia ${f}.` : ''}${it.g === 'tsa' || it.g === 'd' ? ' Comprueba si está activa.' : ''}`;
    CV().toast(t, 6000, grave(it) ? {grave: 'espacio', vale: () => dentro.has(k)} : {}); di(grave(it) ? `Atención, dentro de ${it.n}.` : `Entras en ${it.n}.`, grave(it)); log(`entra ${it.n} a ${Math.round(e.alt)} ft`, grave(it) ? 1 : 0);
  }
  for (const [k, it] of dentro) if (!ahora.has(k)) { CV().toast(`Sales de ${it.n}.`, 3500); log(`sale ${it.n}`); }
  dentro = ahora;
  // por delante: lo que hay a 2 minutos (entre 1 y 6 NM), cada 0,5 NM
  const lim = Math.max(1, Math.min(6, e.gs * 2 / 60));
  for (let d = 0.5; d <= lim; d += 0.5) {
    const min = d / e.gs * 60, p = lejos(e, d, e.trk), nuevos = enPunto(p.lat, p.lon, altEn(e, min)).filter(it => !ahora.has(clave(it)));
    for (const it of nuevos) {
      const k = clave(it); if (Date.now() - (dichos.get(k) || 0) < 240e3) continue; dichos.set(k, Date.now());
      const f = freq(it), cuando = min < 1 ? `En ${Math.max(10, Math.round(min * 6) * 10)} s` : `En ${n1(min)} min`;
      const t = `${cuando} (${n1(d)} NM) entras en ${it.n}: ${ficha(it)}.${f ? ` Llama a ${f}.` : ''}${grave(it) ? ' Cambia de rumbo o de altitud.' : ''}`;
      CV().toast(t, 8000, grave(it) ? {grave: 'espacio'} : {}); di(`${cuando.replace(',', ' coma ')} entras en ${it.n}.${f && !grave(it) ? ` Llama a ${f.replace(',', ' coma ')}.` : ''}`, grave(it));
      log(`por delante ${it.n} a ${n1(d)} NM`, grave(it) ? 1 : 0);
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
  }).catch(x => { cargando = null; log(`obstáculos sin cargar: ${x.message}`, 2); CV().toast(`No se han podido cargar los obstáculos (${x.message}). Sin ellos no hay avisos de obstáculos.`, 8000, {grave: 'obstdatos'}); throw x; });
}
function cerca(lat, lon, r) {
  if (!obs) return []; const out = [], dl = Math.ceil(r / 6) + 1;
  for (let i = -dl; i <= dl; i++) for (let j = -dl; j <= dl; j++) for (const o of obs.get(celda(lat + i / 10, lon + j / 10)) || []) out.push(o);
  return out;
}
const obsDichos = new Map(); let obsUlt = 0;
function obstaculos(e) {
  if (!obs) { cargaObs().catch(() => {}); return; }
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
  CV().toast(`Obstáculo a ${n1(Math.max(0, a))} NM por delante: ${que}, punta a ${mil(o.cima)} ft (${mil(o.alt)} ft sobre el suelo). Sube a ${mil(sube)} ft o apártate.`, 8000, {grave: 'obstaculo', vale: () => Date.now() - obsUlt < 60e3});
  di(`Obstáculo delante. ${que[0].toUpperCase() + que.slice(1)}. Sube a ${mil(sube)} pies.`, true);
  log(`obstáculo ${que} cima ${o.cima} ft a ${n1(a)} NM, vas a ${Math.round(e.alt)} ft`, 1);
}

// ---------- la voz ----------
function di(t, urgente) { CV().voz?.di?.(t, {tipo: urgente ? 'alerta' : 'aviso', quien: 'Vigía'}); }

// ---------- el bucle: cada 3 s, solo con un vuelo en marcha ----------
let ocupado = false, error = '';
setInterval(async () => {
  if (ocupado || !st.esp && !st.obs) return; const e = avion(); if (!e) { if (!CV().vueloCtl?.hay) dentro = new Map(); return; }
  ocupado = true;
  try { if (st.esp) { await CV().espacios?.ensure?.(); espacios(e); } if (st.obs) obstaculos(e); error = ''; }
  catch (x) { if (x.message !== error) { error = x.message; log(`fallo: ${x.message}`, 2); CV().toast(`El vigía de espacios y obstáculos ha fallado: ${x.message}`, 8000, {grave: 'vigia'}); } }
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
  ponEsp(v) { st.esp = !!v; guarda(); if (!v) dentro = new Map(); },
  ponObs(v) { st.obs = !!v; guarda(); },
  ponCapa(v) { st.capa = !!v; guarda(); pinta(); if (v && CV().map?.getZoom() < 9) CV().toast('Acerca el mapa para ver los obstáculos (solo España, de 100 m o más).', 4000); },
  cargaObs, enPunto, cerca: (lat, lon, r) => cerca(lat, lon, r)
};
}
