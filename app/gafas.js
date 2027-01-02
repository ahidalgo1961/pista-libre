{
// Prototipo (Agustín, 31/12/2026): los tres datos de la vista mínima para gafas con pantalla (gafas.html, 600×600): rumbo y distancia al punto, y el tráfico más próximo.
// Esta parte vive en la app: una vez por segundo, y solo mientras haya una vista abierta en el mismo navegador, le pasa lo que la app ya sabe. No calcula nada del vuelo
// ni manda nada fuera del aparato (BroadcastChannel no sale del navegador).
const CV = () => window.CV, D_MAX = 10, DV_MAX = 3000;      // (tráfico: a menos de 10 NM y de 3.000 ft por encima o por debajo; el que ya da aviso sale siempre)
const rad = Math.PI / 180, canal = window.BroadcastChannel ? new BroadcastChannel('pistalibre-gafas') : null;
let pedido = 0;
const dist = (a, b) => CV().map.distance(a, b) / 1852;
const rumbo = (a, b) => { const d = (b.lon - a.lon) * rad, p = a.lat * rad, q = b.lat * rad; return (Math.atan2(Math.sin(d) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) / rad + 360) % 360; };
// a dónde se va: el punto siguiente de la ruta activa; sin ruta, el campo más próximo (los helipuertos no cuentan)
function destino(p) {
  const N = CV().vueloCtl.nav();
  if (N.to) return {n: N.to, d: N.d, b: (N.b + 360) % 360, ruta: true};
  let m = null, md = 1e9; for (const a of CV().all || []) if (a.c !== 'heli') { const d = dist(p, a); if (d < md) { md = d; m = a; } }
  return m && {n: m.icao || m.n, d: md, b: rumbo(p, m), ruta: false};
}
const peso = {roja: 0, ambar: 1};
function trafico(p) {
  const T = CV().trafico, L = T.lista().filter(a => !a.mio && !a.yoAuto && !a.tierra).map(a => ({n: a.nombre, d: dist(p, a), b: rumbo(p, a), dv: a.ft == null || p.alt == null ? null : a.ft - p.alt, nivel: a.nivel, edad: a.t ? Math.round((Date.now() - a.t) / 1000) : null}))
    .filter(a => a.nivel || a.d < D_MAX && (a.dv == null || Math.abs(a.dv) < DV_MAX)).sort((a, b) => (peso[a.nivel] ?? 2) - (peso[b.nivel] ?? 2) || a.d - b.d);
  return {on: !!(T.on || CV().trafSim?.n && CV().simEstado?.() || CV().juntos?.n), mas: L[0] || null};
}
function estado() {
  const p = CV().gpsPos, hay = CV().vueloCtl.hay; if (!hay || !p) return {hay: false};
  return {hay: true, sim: hay === 'sim', pausa: !!CV().simPausado?.(), tPos: p.t, trk: p.trk, gs: p.gs, dest: destino(p), traf: trafico(p)};
}
function manda() {
  if (!canal || Date.now() - pedido > 8000) return;
  try { canal.postMessage({de: 'app', t: Date.now(), ...estado()}); } catch (e) { CV().log?.('gafas', e.message, 2); canal.postMessage({de: 'app', t: Date.now(), error: true}); }
}
if (canal) canal.onmessage = e => { if (e.data?.de !== 'vista') return; if (Date.now() - pedido > 8000) CV().log?.('gafas', 'vista para gafas abierta'); pedido = Date.now(); manda(); };
setInterval(manda, 1000);
const abre = () => { if (!window.open('gafas.html', 'pistalibre-gafas', 'width=600,height=600')) CV().toast('El navegador no ha dejado abrir la vista para gafas. Permite las ventanas emergentes de Pista Libre.', 6000, {ojo: true}); };
// Solo en un ordenador (ratón y sin APK), donde las dos ventanas se ven a la vez: en el teléfono la vista taparía la app o la dejaría en segundo plano, también en vuelo.
const hay = !window.Capacitor?.isNativePlatform?.() && matchMedia('(pointer: fine)').matches;
CV().gafas = {abre, estado, hay};
}
