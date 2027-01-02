{
// Lo que se le pide a la tarjeta gráfica en la vista 3D. Si va forzada (pocos fotogramas) se aligera sola, y si se para (el navegador pierde la gráfica),
// la vista vuelve ya ligera: insistir igual la tumbaba otra vez, y a la tercera el navegador deja de dar 3D hasta que se cierra.
const CV = () => window.CV, KEY = 'pistalibre-grafica', NKEY = 'pistalibre-grafica-nivel', OP = {auto: 'Automáticos', alta: 'Completos', media: 'Medios', baja: 'Ligeros'};
// px: puntos que pinta como mucho · dpr: el de los dibujos de encima · ms: lo que espera entre fotogramas · nubes y espacios: si los hay · aves: buitres que dibuja, los más cercanos
const NIV = [{px: 2.6e6, dpr: 2, ms: 24, nubes: true, espacios: true, aves: 200}, {px: 1.4e6, dpr: 1.25, ms: 33, nubes: true, espacios: true, aves: 80}, {px: 0.8e6, dpr: 1, ms: 45, nubes: false, espacios: false, aves: 30}];
let modo = OP[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'auto', auto = 0, mapa = null, caja = null, pr = 0, v0 = 0, nF = 0, malas = 0;
try { const g = JSON.parse(localStorage.getItem(NKEY)); if (g && Date.now() - g.t < 7 * 864e5) auto = Math.min(2, g.n); } catch { /* sin guardar */ }   // (lo aprendido vale una semana)
const nivel = () => modo === 'auto' ? auto : {alta: 0, media: 1, baja: 2}[modo], N = () => NIV[nivel()];
const guarda = () => localStorage.setItem(NKEY, JSON.stringify({n: auto, t: Date.now()}));
function baja(n, porque) { n = Math.min(2, n); if (modo !== 'auto' || n <= auto) return; auto = n; guarda(); v0 = 0; malas = 0; CV().simUI?.(); CV().toast?.(`Vista 3D: ${porque}. La aligero${auto === 2 ? ' (sin nubes ni espacios aéreos en 3D)' : ''}. Se cambia en ⚙ Ajustes → GRÁFICOS.`, 9000); }
// en cada fotograma: la resolución que toca y si va sobrada o ahogada
function cuadro(m, box) {
  if (m !== mapa) { mapa = m; pr = 0; v0 = 0; malas = 0; }
  const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  const p = Math.round(Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(N().px / (W * H))) * 20) / 20; if (Math.abs(p - pr) > 0.04) { pr = p; try { m.setPixelRatio(p); } catch { /* la de serie */ } v0 = 0; }
  const t = performance.now(); if (!v0 || t - v0 > 12000 || document.hidden) { v0 = t; nF = 0; return; }
  nF++; if (t - v0 < 5000) return;
  const fps = nF / (t - v0) * 1000; v0 = t; nF = 0; malas = fps < 9 ? malas + 1 : 0; if (malas >= 3) baja(auto + 1, 'este aparato va justo');   // (15 s seguidos a tirones; la carga del principio no cuenta)
}
// se ha perdido la gráfica: al volver, ligera
const perdida = () => baja(2, 'la tarjeta gráfica se ha parado');
// La memoria del teléfono (solo en la APK): se apunta en la caja negra y, si queda poca, se suelta lo que no se ve y se aligera la vista 3D antes de que Android cierre la app
let mem = null, tMem = 0, tSu = 0;
const en3D = () => !!CV().vista?.mapa || !!document.querySelector('dialog.r3d[open], dialog.pvd[open]');
async function memoria() {
  const p = CV().nativo?.('Salidas'), y = Date.now(); if (!p?.memoria || document.hidden || y - tMem < (en3D() ? 15e3 : 6e4)) return; tMem = y;
  let m; try { m = await p.memoria(); } catch (e) { if (mem !== false) CV().log?.('memoria', `sin el dato: ${e?.message || e}`, 1); mem = false; return; }
  const poca = m.baja || m.libre < Math.max(2 * m.umbral, 500); CV().log?.('memoria', `libres ${m.libre} de ${m.total} MB (Android cierra apps por debajo de ${m.umbral}) · app ${m.app} MB${m.grafica != null ? `, ${m.grafica} de gráfica` : ''}`, poca ? 1 : 0);
  mem = m; if (poca && y - tSu > 3e4) { tSu = y; suelta(); if (en3D()) baja(auto + 1, 'al teléfono le queda poca memoria'); }
}
function suelta() { for (const t of Object.values(CV().vista?.mapa?.style?.tileManagers || {})) t._outOfViewCache?.reset?.(); }
setInterval(memoria, 5000);
// la app se cerró por falta de memoria con el simulador o el vuelo delante (o, en la web, de golpe con la vista 3D delante: registro.js): se vuelve con la vista más ligera
const cerrada = (porque = 'Android cerró la app por falta de memoria') => baja(auto + 1, porque);
CV().grafica = {OP, cerrada, memoria, get mem() { return mem; }, cuadro, perdida, get nivel() { return nivel(); }, get n() { return N(); }, get dpr() { return Math.min(N().dpr, devicePixelRatio || 1); }, get pixelRatio() { return pr; }, get modo() { return modo; },
  texto: () => modo === 'auto' && auto ? (auto === 2 ? 'ahora, ligeros' : 'ahora, medios') : '', pon(v) { if (!OP[v]) return; modo = v; localStorage.setItem(KEY, v); auto = 0; localStorage.removeItem(NKEY); v0 = 0; malas = 0; }};
}
