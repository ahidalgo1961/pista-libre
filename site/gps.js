{
// GPS en vuelo: botón «GPS» del mapa. Sigue la posición del teléfono (watchPosition) y muestra el avión con su
// rumbo, la traza recorrida y una barra con velocidad sobre el suelo, rumbo, altitud GPS y, si hay una ruta,
// el siguiente punto con su distancia, rumbo y tiempo. El mapa sigue al avión hasta que lo mueves a mano.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const map = CV().map;
const R_NM = 3440.065, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => {
  const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
};
const brg = (a, b) => {
  const φ1 = rad(a.lat), φ2 = rad(b.lat), dλ = rad(b.lon - a.lon);
  return (deg(Math.atan2(Math.sin(dλ) * Math.cos(φ2), Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ))) + 360) % 360;
};
const hdg = v => `${String(Math.round(v) % 360).padStart(3, '0')}°`;

const pane = map.createPane('gps'); pane.style.zIndex = 650; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'gps', padding: 0.3});
// la traza (por dónde has pasado) va encima de la ruta y de las ayudas, y el avión, encima de todo
map.createPane('traza').style.zIndex = 652; map.getPane('traza').style.pointerEvents = 'none';
map.createPane('avion').style.zIndex = 653; map.getPane('avion').style.pointerEvents = 'none';
const rendT = L.canvas({pane: 'traza', padding: 0.3});
// lista de tramos: al mover el avión a mano empieza otro (sin raya entre los dos) y lo volado se conserva
const cortaTraza = () => { if (track.at(-1)?.length) track.push([]); };
function apuntaTraza(ll) {
  if (!track.length) track.push([]);
  track.at(-1).push(ll);
  // en vuelos muy largos, la parte vieja se aclara (un punto de cada dos) en vez de perderse
  if (track.reduce((n, t) => n + t.length, 0) > 8000) track = track.map((t, i) => { const fin = i === track.length - 1 ? t.length - 2000 : t.length; return t.filter((_, j) => j >= fin || j % 2 === 0 || j === t.length - 1); });
}
let watch = null, follow = true, last = null, track = [[]], trail = null, plane = null, acc = null, bar = null, btn = null, lock = null;

const avionMio = () => CV().iconos.ligero(CV().iconos.de(CV().aeronaves?.actual?.nombre), CV().iconos.MIO, 46);

// En la app de Android se usa la ubicación nativa del teléfono (la misma «ubicación combinada» de Google Maps:
// satélites, wifi y red móvil), que da la posición enseguida; la del navegador integrado puede no llegar nunca.
const NATIVE = (() => { const C = window.Capacitor; return C?.isNativePlatform?.() ? (C.registerPlugin?.('Posicion') || C.Plugins?.Posicion) : null; })();
let nativeId = null;
const SIMBTN = ' <button type="button" class="gcenter" data-ra="sim" title="Simulador: tú pones el avión, su velocidad, altitud y rumbo">🕹 Simular</button>';
const noPerm = () => { bar.innerHTML = `<b>GPS</b> sin permiso de ubicación: actívalo en Ajustes → Aplicaciones → Pista Libre → Permisos → Ubicación (precisa)${SIMBTN}`; stop(false); };
async function startNative() {
  try {
    let st = await NATIVE.checkPermissions();
    if (st.location !== 'granted' && st.coarseLocation !== 'granted') st = await NATIVE.requestPermissions();
    if (st.location !== 'granted' && st.coarseLocation !== 'granted') return noPerm();
    if (watch !== 'native') return;       // se paró (o pasó al simulador) mientras se pedía el permiso
    const id = await NATIVE.watchPosition({enableHighAccuracy: true, interval: 1000},
      (pos, err) => {
        if (pos) return onPos({coords: pos.coords, timestamp: pos.timestamp || Date.now()});
        const m = String(err?.message || err || '');
        if (/permission|permiso|denied/i.test(m)) noPerm();
        else bar.innerHTML = `<b>GPS</b> ${/disabled|services|desactivad/i.test(m) ? 'la ubicación del teléfono está desactivada: actívala en los ajustes rápidos' : 'sin señal todavía…'}${SIMBTN}`;
      });
    if (watch !== 'native') NATIVE.clearWatch({id}); else nativeId = id;
  } catch (e) {
    const m = String(e?.message || e || '');
    if (/permission|permiso|denied/i.test(m)) return noPerm();
    if (/disabled/i.test(m)) { bar.innerHTML = '<b>GPS</b> la ubicación del teléfono está desactivada: actívala en los ajustes rápidos y vuelve a pulsar «Modo vuelo»'; return stop(false); }
    if (watch === 'native') watch = webWatch();       // sin servicios de Google (o APK antigua): la del navegador
  }
}
function webWatch() {
  return navigator.geolocation?.watchPosition(onPos, e => {
    bar.innerHTML = `<b>GPS</b> ${e.code === 1 ? 'sin permiso de ubicación. Si la web se abrió dentro de otra app, ábrela en Chrome (menú ⋮ → «Abrir en Chrome»); luego toca el candado junto a la dirección → Permisos → Ubicación → Permitir. Comprueba también que la ubicación del teléfono está encendida. Mejor aún: usa la APK.' : 'sin señal todavía…'}${SIMBTN}`;
    if (e.code === 1) stop(false);
  }, {enableHighAccuracy: true, maximumAge: 2000, timeout: 30000}) ?? null;
}
function arrancaReal() {
  bar.innerHTML = `<b>GPS</b> buscando la posición…${SIMBTN}`;
  if (NATIVE) { watch = 'native'; startNative(); }
  else watch = webWatch();
}
function paraWatch() {
  if (watch === 'native') { if (nativeId != null) NATIVE.clearWatch({id: nativeId}).catch(() => {}); nativeId = null; }
  else if (watch === 'sim') { clearInterval(simId); simId = null; }
  else if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null;
}
function start(simular) {
  if (!simular && !NATIVE && !navigator.geolocation) return start(true);
  follow = true; track = [[]];
  bar = bar || Object.assign(document.createElement('div'), {className: 'gpsbar'});
  CV().dock(bar, 2);
  if (!bar._ra) { bar._ra = true;
  // la barra se rehace con cada posición (una por segundo): si el botón se rehízo entre apretar y soltar, el «click»
  // llega a la barra; se usa el botón que se apretó
  bar.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ra]'); bar._pd = b && !b.disabled ? {k: b.dataset.ra, t: Date.now()} : null; });
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-ra]');
    const k = b ? b.dataset.ra : bar._pd && Date.now() - bar._pd.t < 1500 && e.target === bar ? bar._pd.k : null;
    bar._pd = null; if (!k) return;
    if (k === 'perfil') return CV().perfil?.open();
    if (k === 'alt') return CV().alternos?.abrir();
    if (k === 'radio') return CV().radio?.abrir();
    if (k === 'min') { localStorage.setItem('pistalibre-gps-min', barMin() ? '' : '1'); return lastE && onPos(lastE); }
    if (k === 'sim') return watch == null ? start(true) : simStart();
    if (k === 'inv') return invierteRuta();
    if (k === 'int') return interceptar();
    if (k === 'volver') return vuelveRuta();
    if (k === '3d') { const W = CV().simwin; if (W?.real) W.cierra(); else W?.abre(null, true); return lastE && onPos(lastE); }
    k === 'on' ? activar(true) : k === 'off' ? activar(false) : cambiaTramo(k === 'next' ? 1 : -1);
  }); }
  if (simular) { bar.innerHTML = '<b>SIMULADOR</b>'; simStart(); } else arrancaReal();
  // que la pantalla no se apague mientras se navega (si el teléfono lo permite)
  navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
  btn.setAttribute('aria-pressed', 'true'); btn.textContent = '■ Fin del vuelo'; btn.title = 'Salir del modo vuelo (apaga el GPS)';
  if (!simular) localStorage.setItem('pistalibre-gps', '1');
  // modo vuelo: solo el mapa (sin cabecera, lista ni pie); la ruta se puede ver y cambiar desde su ventana, pero no tocando el mapa; quedan el zoom, Tráfico y los buitres
  // (la ventana de la ruta puede seguir abierta: se edita desde dentro, pero el mapa ya no toca los puntos)
  document.body.classList.add('gpsfull', 'vuelo'); CV().vueloCambia?.(); setTimeout(() => { map.invalidateSize(); CV().dockAncho?.(); }, 50);
  setTimeout(repinta, 0);
}
// keepMsg === false: deja la barra con el aviso (p. ej. falta de permiso) unos segundos
function stop(keepMsg) {
  rPrev = rEst = null; rSnaps = [];
  CV().relojes?.tick(null); CV().vista?.tick(null); CV().simwin?.cierra();
  paraWatch(); sim = null; simBar?.remove(); bar?.classList.remove('sim');
  plane?.remove(); acc?.remove(); trail?.remove(); rLines?.remove(); plane = acc = trail = rLines = null; lastE = null;
  if (CV().ruta?.hayPrevia) { if (CV().ruta.esDirecta) CV().ruta.finDirecto(); else CV().ruta.olvidaPrevia(); }   // el «directo a» no sobrevive al vuelo (si has cambiado la ruta por otra, se queda la nueva)
  rInt = null;
  rAct = null; rGuardada = null; guardaAct();                 // al salir del modo vuelo, la ruta queda sin activar
  CV().vuelos?.fin();
  if (bar) { if (keepMsg === false) { const b = bar; setTimeout(() => { if (watch == null) b.remove(); }, 8000); } else bar.remove(); }
  lock?.release?.(); lock = null;
  btn.setAttribute('aria-pressed', 'false'); btn.textContent = '✈ Modo vuelo'; btn.title = 'Modo vuelo: tu posición GPS, el mapa a pantalla completa y, si quieres, la ruta activada';
  localStorage.removeItem('pistalibre-gps');
  CV().gpsOn = false; CV().gpsPos = null; CV().onGps?.();
  document.body.classList.remove('gpsfull', 'vuelo', 'fichavuelo'); CV().vueloCambia?.(); setTimeout(() => { map.invalidateSize(); CV().dockAncho?.(); }, 50);
  repinta();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && watch != null && !lock) navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
});

// ---------- seguir la ruta ----------
// Sin activar, el GPS no mira la ruta. Activada («▶ Seguir la ruta»), hay un tramo activo: el cartel dice a qué punto vas,
// la distancia, el rumbo y el tiempo, cuánto te has desviado a un lado (y hacia dónde corregir), el rumbo del tramo, su
// altitud y lo que falta hasta el destino. Al llegar a un punto (o al pasarlo de través) se pasa solo al siguiente tramo.
const pname = p => p.icao || p.n || 'punto';
const firma = pts => pts.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(';');
let rAct = null, rLines = null, rHold = false;           // índice del tramo activo (de pts[i] a pts[i+1])
// al abrir la app, sigue activa la ruta que lo estaba (si no ha cambiado); la ruta se carga después, por eso se mira al usarla
let rGuardada = (() => { try { return JSON.parse(localStorage.getItem('pistalibre-ruta-act') || 'null'); } catch { return null; } })();
const guardaAct = () => rAct == null ? localStorage.removeItem('pistalibre-ruta-act') : localStorage.setItem('pistalibre-ruta-act', JSON.stringify({i: rAct, f: firma(CV().ruta.pts)}));
// posición respecto a un tramo: desviación lateral (+ a la derecha) y distancia recorrida a lo largo de él
function respecto(p, a, b) {
  const d13 = nm(a, p) / R_NM, t = rad(brg(a, p) - brg(a, b));
  const xt = Math.asin(Math.sin(d13) * Math.sin(t)) * R_NM;
  const at = Math.acos(Math.max(-1, Math.min(1, Math.cos(d13) / Math.cos(xt / R_NM)))) * R_NM * (Math.cos(t) < 0 ? -1 : 1);
  return {xt, at, L: nm(a, b)};
}
// al activar: el tramo más cercano por delante de ti
function tramoInicial(p, pts) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const r = respecto(p, pts[i], pts[i + 1]);
    const d = r.at < 0 ? nm(p, pts[i]) : r.at > r.L ? nm(p, pts[i + 1]) : Math.abs(r.xt);
    if (d < bd - 0.05) { bd = d; best = i; }
  }
  if (pts.length > 2 && pts[0].id === pts.at(-1).id && nm(p, pts[0]) < 3) best = 0;   // ruta cerrada: junto a la salida, se empieza por el principio, no por la vuelta
  const r = respecto(p, pts[best], pts[best + 1]);
  // aún antes del punto 1 y lejos de él: primero, directo al punto 1
  if (best === 0 && r.at < 0 && nm(p, pts[0]) > 1) return -1;
  return r.at > r.L - 0.5 && best < pts.length - 2 ? best + 1 : best;
}
const leeRumbo = v => String(Math.round(v) % 360).padStart(3, '0').split('').map(c => 'cero uno dos tres cuatro cinco seis siete ocho nueve'.split(' ')[c]).join(' ');
const decir = t => CV().trafico?.hablar?.(t, /^(Pérdida|Terreno|Impacto|Motor )/.test(t) ? 'critica' : 'copiloto');
// tramo activo, para el cartel de estado y la línea de la ruta (solo en modo vuelo)
function rutaActiva() {
  const pts = CV().ruta?.pts || [];
  if (watch == null || pts.length < 2) return null;
  if (rAct == null && rGuardada) { if (rGuardada.f === firma(pts)) rAct = rGuardada.i; rGuardada = null; }
  return rAct;
}
CV().rutaActiva = rutaActiva;
const repinta = () => CV().ruta?.render?.();
function activar(on) {
  const pts = CV().ruta?.pts || [];
  rInt = null;
  rAct = on && pts.length >= 2 ? (last ? tramoInicial(last, pts) : 0) : null; rHold = false; rGuardada = null;
  guardaAct();
  if (rAct != null) { const b = pts[rAct + 1]; decir(`Ruta activada. Hacia ${pname(b)}${last ? `, rumbo ${leeRumbo(brg(last, b))}` : ''}.`); }
  else { rLines?.remove(); rLines = null; CV().vuelos?.fin(); }
  repinta();
  if (lastE) onPos(lastE);
}
// invertir la ruta en vuelo: das la vuelta hacia el punto que acabas de dejar (el mismo tramo, al revés)
function invierteRuta() {
  const R = CV().ruta, n = R?.pts?.length || 0; if (n < 2) return;
  rInt = null; R.invierte();
  if (rAct != null && rAct >= 0) rAct = Math.max(0, Math.min(n - 2, n - 2 - rAct));
  rHold = true; if (sim) { sim.apr = null; sim.uiPend = true; } guardaAct();
  const pts = R.pts, to = pts[Math.max(0, (rAct ?? -1) + 1)];
  CV().toast(`Ruta invertida: ${R.nombre()}.`); if (rAct != null) decir(`Ruta invertida. Hacia ${pname(to)}.`);
  repinta();
  if (lastE) onPos(lastE);
}
// para el botón «Ruta» de la ventana del simulador (rutasim.js)
// para los modos de la 2.0 (modos.js): arrancar, parar y los datos de la navegación
CV().vueloCtl = {start, stop() { stop(); last = null; track = [[]]; CV().gpsPos = null; }, simStart: () => watch == null ? start(true) : simStart(), get hay() { return watch == null ? null : watch === 'sim' ? 'sim' : 'real'; }, get texto() { return bar?.isConnected || bar ? bar.textContent.trim() : ''; }, get sigue() { return follow; }, suelta() { follow = false; },
  centra() { follow = true; if (last) centra([last.lat, last.lon]); },
  nav() {
    const R = CV().ruta, pts = R?.pts || [], p = last, e = CV().vueloEstado?.(), o = {gs: p?.gs ?? null, trk: p?.trk ?? null, alt: watch === 'sim' ? e?.alt ?? null : CV().gpsPos?.alt ?? null, hay: !!p};
    if (!p || rAct == null || pts.length < 2) return o;
    const to = pts[Math.min(pts.length - 1, rAct + 1)], d = nm(p, to), min = p.gs > 20 ? d / p.gs * 60 : null, r = rAct >= 0 ? respecto(p, pts[rAct], to) : null; let resto = d; for (let i = rAct + 1; i < pts.length - 1; i++) resto += nm(pts[i], pts[i + 1]);
    return {...o, to: pname(to), d, b: brg(p, to), min, eta: min == null ? null : hhmm((CV().ahora?.() ?? Date.now()) + min * 60e3), tramo: rAct + 1, n: pts.length - 1, xt: r?.xt ?? null, resto, destino: pname(pts.at(-1)), minD: p.gs > 20 ? resto / p.gs * 60 : null, directa: R.esDirecta};
  }};
CV().rutaCtl = {tramo: cambiaTramo, inter: () => interceptar(), get int() { return !!rInt; }, activar, invierte: invierteRuta, vuelve: vuelveRuta, get ap() { return !!sim?.ap; },
  nueva() { rInt = null; if (sim) { sim.apr = null; sim.uiPend = true; } activar(true); }};
// ---------- «Directo a» un campo (desde 🛬 Alternativos): ruta temporal de un tramo (ruta.js, directo) ----------
const apOn = () => { if (sim && !sim.man && !sim.suelo) { if (!sim.ap) sim.velMan = false; sim.ap = true; sigueAlt(); } if (sim) { sim.apr = null; sim.uiPend = true; } };
CV().directoA = a => {
  const R = CV().ruta, p = sim || last; if (watch == null || !a || !R) return;
  if (!p) return CV().toast('Aún no hay posición: espera a que el GPS te sitúe.');
  if (nm(p, a) < 0.3) return CV().toast(`Ya estás en ${pname(a)}.`);
  rutaActiva();
  const alt = sim ? (sim.suelo ? null : altBug()) : (last?.gs > 25 && rEst?.alt) || null;   // la altitud que llevas (en el suelo, la de crucero)
  const mia = alt != null && alt >= 500 ? Math.round(alt / 100) * 100 : null;
  R.directo(a, {lat: p.lat, lon: p.lon}, rAct, mia);
  rAct = 0; rHold = false; rInt = null; rGuardada = null; guardaAct(); apOn();
  CV().toast(`Directo a ${pname(a)}: ${n1(nm(p, a))} NM, rumbo ${hdg(brg(p, a))}, a ${R.legAlt(0).toLocaleString('es')} ft. Mira en «Perfil» el relieve y los espacios aéreos.`, 6000);
  decir(`Directo a ${pname(a)}, rumbo ${leeRumbo(brg(p, a))}.`);
  repinta(); if (lastE) onPos(lastE);
};
function vuelveRuta() {
  const R = CV().ruta; if (!R?.hayPrevia) return;
  R.finDirecto(act => {
    const pts = R.pts; rAct = act != null && pts.length >= 2 ? Math.max(-1, Math.min(pts.length - 2, act)) : null;
    rHold = false; rInt = null; guardaAct(); if (sim) { sim.apr = null; sim.uiPend = true; }
    CV().toast(rAct != null ? `De vuelta a la ruta ${R.nombre()}: directo a ${pname(pts[rAct + 1])}. Con «Interceptar» te pones sobre el tramo.` : pts.length > 1 ? `De vuelta a la ruta ${R.nombre()}, sin activar.` : 'Directo quitado.', 5000);
    if (rAct != null) decir(`De vuelta a la ruta. Hacia ${pname(pts[rAct + 1])}.`);
    if (rAct == null) { rLines?.remove(); rLines = null; }
    repinta(); if (lastE) onPos(lastE);
  });
}
// ---------- interceptar el tramo: ponerse sobre su línea y seguirla (sin esto, se va directo al punto) ----------
// Se corta la línea a 45° (a 60° si a 45° no da tiempo antes del punto) y, desde media milla, el ángulo se cierra con la
// distancia (90° por milla) para entrar sin pasarse; después se corrige igual para no salirse. Vale en los tramos siguientes
let rInt = null;                                          // {ang, cap}: ángulo de corte y si ya la has cogido
const desde = (a, r, d) => { const x = d / R_NM, f = rad(a.lat), t = rad(r), la = Math.asin(Math.sin(f) * Math.cos(x) + Math.cos(f) * Math.sin(x) * Math.cos(t));
  return {lat: deg(la), lon: a.lon + deg(Math.atan2(Math.sin(t) * Math.sin(x) * Math.cos(f), Math.cos(x) - Math.sin(f) * Math.sin(la)))}; };
// rumbo sobre el suelo que hay que llevar y punto X donde se coge la línea
function guiaInt(p, a, b, ang) {
  const r = respecto(p, a, b), ax = Math.abs(r.xt), c0 = brg(a, b), corte = d => desde(a, c0, clamp(d, 0, r.L)), lejos = 90 * ax >= ang;
  if (r.at < 0 && r.at + ax / Math.tan(rad(ang)) < 0 && nm(p, a) > 0.3) return {trk: brg(p, a), X: a, ax, falta: nm(p, a)};   // antes del tramo: se coge en su principio
  const crs = r.L - r.at > 1 && r.at > 0 ? brg(desde(a, c0, r.at), b) : c0;
  const X = corte(lejos ? r.at + ax / Math.tan(rad(ang)) : r.at + 1);
  return {trk: (crs - Math.sign(r.xt) * Math.min(ang, 90 * ax) + 360) % 360, X, ax, falta: nm(p, X)};
}
// en vertical: la altitud que toca (la del tramo subiendo; bajando, la de la línea en este punto), lo que te falta y a cuántas millas la coges
function vertInt(p) {
  const a = rAct != null && rAct >= 0 ? CV().perfil?.altRuta?.(p.lat, p.lon, rAct) : null, alt = sim ? sim.alt : rEst?.alt; if (!a || alt == null) return null;
  const obj = Math.round((a.sube || a.pend >= 0 ? a.meta : a.alt) / 10) * 10, dif = obj - alt, vs = dif > 0 ? CV().ruta?.climbFpm?.() || 500 : CV().ruta?.descFpm?.() || 500, gs = (sim ? sim.gnd?.gs ?? sim.gs : last?.gs) || 80;
  return {obj, dif, ok: Math.abs(dif) < 100, falta: Math.abs(dif) / vs * gs / 60};
}
const vertTxt = v => !v || v.ok ? '' : `${v.dif > 0 ? 'subes' : 'bajas'} a ${v.obj.toLocaleString('es-ES')} ft (en ${n1(v.falta)} NM)`;
// ---------- el viraje en cada punto de la ruta: un arco que toca los dos tramos ----------
// lo dibuja la vista 3D (las esquinas de los rectángulos, unidas) y lo vuela el piloto automático. a, v, b: punto anterior, vértice y siguiente;
// r0: radio que se quiere (NM); tMin: desde cuánto antes del vértice, como poco; hueco: lo más que puede alejarse del vértice.
// Devuelve el giro (rad, + a la derecha), el radio y a qué distancia del vértice empieza y acaba (NM), o null si casi no hay viraje o es una vuelta atrás
function arcoEn(a, v, b, r0, tMin = 0, hueco = 9) {
  const k = 60 * Math.cos(rad(v.lat)), x1 = (v.lon - a.lon) * k, y1 = (v.lat - a.lat) * 60, x2 = (b.lon - v.lon) * k, y2 = (b.lat - v.lat) * 60;
  const L1 = Math.hypot(x1, y1), L2 = Math.hypot(x2, y2); if (L1 < 0.05 || L2 < 0.05) return null;
  const th1 = Math.atan2(x1, y1), th2 = Math.atan2(x2, y2), g = Math.atan2(Math.sin(th2 - th1), Math.cos(th2 - th1)), m = Math.abs(g);
  if (m < rad(5) || m > rad(165)) return null;
  const tg = Math.tan(m / 2), r = Math.min(Math.max(tMin, r0 * tg), 0.45 * L1, 0.45 * L2, hueco / (1 / Math.cos(m / 2) - 1) * tg) / tg;
  return r < 0.065 ? null : {v, th1, th2, giro: g, sg: Math.sign(g), r, T: r * tg};
}
function arcoRuta(i) {
  const R = CV().ruta, P = R?.pts || []; if (!(i > 0 && i < P.length - 1)) return null;
  return arcoEn(P[i - 1], P[i], P[i + 1], 0.45 * Math.max(60, R.kt()) / 80, 0.5, 0.45);   // (viraje estándar; pasa a menos de 0,5 NM del punto, que es cuando se cambia de tramo)
}
// el piloto automático en el arco: la tangente, corregida hacia él
function guiaArco(p) {
  for (const i of [rAct, rAct + 1]) {
    const A = arcoRuta(i); if (!A) continue;
    const x = (p.lon - A.v.lon) * 60 * Math.cos(rad(A.v.lat)), y = (p.lat - A.v.lat) * 60, s1 = Math.sin(A.th1), c1 = Math.cos(A.th1);
    if (x * s1 + y * c1 < -A.T || x * Math.sin(A.th2) + y * Math.cos(A.th2) > A.T) continue;
    const qx = x + s1 * A.T - c1 * A.sg * A.r, qy = y + c1 * A.T + s1 * A.sg * A.r, e = Math.hypot(qx, qy) - A.r; if (Math.abs(e) > 0.3) continue;
    const t = n360(deg(Math.atan2(qx, qy)) + A.sg * 90 + A.sg * clamp(e * 300, -40, 40));
    if (Math.abs((t - p.trk + 540) % 360 - 180) < 75) return {trk: t, rot: 6};
  }
  return null;
}
const guiaAhora = p => { const pts = CV().ruta?.pts || []; return rInt && rAct != null && rAct >= 0 && pts[rAct + 1] && !sim?.apr ? guiaInt(p, pts[rAct], pts[rAct + 1], rInt.ang) : null; };
function interceptar() {
  const pts = CV().ruta?.pts || [], p = sim || last; if (rAct == null || !p) return;
  const fin = () => { repinta(); if (lastE) onPos(lastE); };
  if (rInt) { rInt = null; CV().toast(`Dejas de seguir la línea: directo a ${pname(pts[rAct + 1])}.`); if (sim) sim.uiPend = true; return fin(); }
  const p1 = rAct < 0; if (p1) { if (sim?.apr) return; rAct = 0; }   // yendo al punto 1: se coge directamente el primer tramo
  if (sim?.apr) return CV().toast('Ya estás en el circuito de aterrizaje.');
  const a = pts[rAct], b = pts[rAct + 1], r = respecto(p, a, b), ax = Math.abs(r.xt);
  const queda = r.L - r.at - (sim && rAct >= pts.length - 2 ? 8 : 0) - 0.5;      // (en el simulador, a 8 NM del destino empieza el circuito)
  const ang = ax < queda ? 45 : ax / Math.tan(rad(60)) < queda ? 60 : null;
  const v = vertInt(p), vt = vertTxt(v);
  if (!ang && p1) { rAct = -1; return CV().toast(`No da tiempo a coger el primer tramo antes de ${pname(b)}: sigues directo al punto 1.`, 4500); }
  if (p1) { rHold = true; guardaAct(); if (sim) sim.uiPend = true; }
  if (!ang && v && !v.ok && sim) { apOn(); fin(); }   // en horizontal no llegas, pero en vertical sí
  if (!ang) return CV().toast(`No da tiempo a coger este tramo antes de ${sim && rAct >= pts.length - 2 ? 'empezar el circuito' : `llegar a ${pname(b)}`}: sigues directo${vt ? `, y ${vt}` : ''}.`, 4500);
  rInt = {ang, cap: ax < 0.15, capV: !v || v.ok}; apOn();
  const g = guiaInt(p, a, b, ang);
  if (rInt.cap) { CV().toast(vt ? `Ya estás sobre la línea del tramo: ${vt}.` : 'Ya estás en el tramo, en su línea y a su altitud: los sigues.', 4500); if (vt) decir(`Interceptando en vertical. ${v.dif > 0 ? 'Subo' : 'Bajo'} a ${v.obj} pies.`); }
  else { CV().toast(`Interceptando el tramo ${rAct + 1}${g.X === a ? ' en su principio' : ` a ${ang}°`}: rumbo ${hdg(g.trk)}, lo coges en ${n1(g.falta)} NM${vt ? `; y ${vt}` : ''}.`, 5000); decir(`Interceptando el tramo, rumbo ${leeRumbo(g.trk)}${vt ? `, ${v.dif > 0 ? 'subiendo' : 'bajando'} a ${v.obj} pies` : ''}.`); }
  fin();
}
function cambiaTramo(k) {
  const pts = CV().ruta?.pts || []; if (rAct == null) return;
  rAct = Math.max(-1, Math.min(pts.length - 2, rAct + k)); rHold = true; rInt = null; guardaAct();
  decir(`Hacia ${pname(pts[rAct + 1])}.`);
  repinta();
  if (lastE) onPos(lastE);
}
// tramo «-1»: directo al punto 1 (el origen) desde donde estés; al llegar a él (0,5 NM) empieza el tramo 1
function directoP1(p, gs, alt, pts, R) {
  const to = pts[0];
  if (nm(p, to) < 0.5) {
    rAct = 0; rHold = false; guardaAct(); setTimeout(repinta, 0);
    decir(`Punto ${pname(to)}. Ahora hacia ${pname(pts[1])}, rumbo ${leeRumbo(brg(to, pts[1]))}.`);
    return rutaHtml(p, gs, alt);
  }
  const d = nm(p, to), b = brg(p, to);
  let resto = d; for (let i = 0; i < pts.length - 1; i++) resto += nm(pts[i], pts[i + 1]);
  const ete = gs > 20 ? d / gs * 60 : null, eteT = gs > 20 ? resto / gs * 60 : null;
  const la = R.legAlt(0), dif = alt != null ? alt - la : null;
  rLines = rLines || L.layerGroup([L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#d6007e', weight: 9, opacity: 0.35}),
    L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#111827', weight: 2, dashArray: '6 6'})]).addTo(map);
  const [lt, ld] = rLines.getLayers();
  lt.setLatLngs([]); ld.setLatLngs([[p.lat, p.lon], [to.lat, to.lon]]);
  return `<span class="gwp">→ <b>1 · ${esc(pname(to))}</b> ${n1(d)} NM · ${hdg(b)}${eta(ete)}</span>
    <span class="gxte ok">directo al punto 1 (origen)</span><span class="gleg">luego tramo 1 a ${la.toLocaleString('es')} ft${dif != null && Math.abs(dif) >= 100 ? ` (tú ${dif > 0 ? '+' : '−'}${Math.abs(Math.round(dif / 50) * 50).toLocaleString('es')})` : ''}</span>
    <span class="gdest">Destino <b>${esc(pname(pts.at(-1)))}</b> ${n1(resto)} NM${eta(eteT)}</span>
    <span class="gbtns"><button type="button" data-ra="prev" disabled>◀ Tramo</button><button type="button" data-ra="next" title="Saltar al tramo 1 (hacia el punto 2)">Tramo ▶</button><button type="button" data-ra="int" aria-pressed="false" title="Dejar el punto 1 y coger directamente el primer tramo: cortar su línea y seguirla, a su altitud">⤳<span class="bt"> Interceptar</span></button><button type="button" data-ra="perfil" title="Ver la ruta de perfil">📈<span class="bt"> Perfil</span></button><button type="button" data-ra="off" title="Dejar de seguir la ruta (sigues en modo vuelo)">■<span class="bt"> Desactivar ruta</span></button></span>`;
}
// tiempo hasta el punto (ETE) y hora a la que llegas (ETA, hora local; en el simulador, su hora)
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const eta = min => min == null ? ' · <small>ETA con GS > 20 kt</small>' : ` · ETE ${fmtMin(min)} · <span class="geta">ETA ${hhmm((CV().ahora?.() ?? Date.now()) + min * 60e3)}</span>`;
const fmtMin = m0 => { const m = Math.round(m0); return `${Math.floor(m / 60) ? `${Math.floor(m / 60)} h ` : ''}${m % 60} min`; };   // (redondeando antes: nunca «1 h 60 min»)
const n1 = v => v.toFixed(1).replace('.', ',');
function rutaHtml(p, gs, alt) {
  const R = CV().ruta, pts = R?.pts || [];
  if (pts.length < 2) { rLines?.remove(); rLines = null; return ''; }
  const antes = rAct; rutaActiva(); if (antes !== rAct) setTimeout(repinta, 0);
  if (rAct == null) { rLines?.remove(); rLines = null; }
  const volver = R.hayPrevia ? `<button type="button" data-ra="volver" title="Quitar el directo y recuperar la ruta que llevabas, en el mismo tramo">↩ ${R.esDirecta ? 'Volver a la ruta' : 'Ruta anterior'}</button>` : '';
  if (rAct == null) return `${volver ? `<span class="gbtns">${volver}</span>` : ''}<button type="button" class="gract" data-ra="on" title="El GPS te guía por la ruta, tramo a tramo">▶ Activar la ruta</button>`;
  if (rAct > pts.length - 2) rAct = pts.length - 2;
  if (rAct < 0) return directoP1(p, gs, alt, pts, R);
  // paso automático al siguiente tramo: a menos de 0,5 NM del punto o al pasarlo de través
  // (si acabas de elegir el tramo a mano, solo cuando lo pasas de largo)
  let r = respecto(p, pts[rAct], pts[rAct + 1]);
  if (rHold && nm(p, pts[rAct + 1]) > 1) rHold = false;
  while (rAct < pts.length - 2 && (rHold ? r.at > r.L + 0.5 : nm(p, pts[rAct + 1]) < 0.5 || r.at > r.L)) {
    rAct++; rHold = false; if (rInt) rInt.ang = 45; guardaAct(); r = respecto(p, pts[rAct], pts[rAct + 1]); setTimeout(repinta, 0);
    decir(`Punto ${pname(pts[rAct])}. Ahora hacia ${pname(pts[rAct + 1])}, rumbo ${leeRumbo(brg(pts[rAct], pts[rAct + 1]))}, ${n1(r.L).replace(',', ' coma ')} millas.`);
  }
  const to = pts[rAct + 1], d = nm(p, to), b = brg(p, to), dtk = brg(pts[rAct], to);
  let resto = d; for (let i = rAct + 1; i < pts.length - 1; i++) resto += nm(pts[i], pts[i + 1]);
  const ete = gs > 20 ? d / gs * 60 : null, eteT = gs > 20 ? resto / gs * 60 : null;
  const ax = Math.abs(r.xt), lado = r.xt > 0 ? 'dcha.' : 'izda.', otro = r.xt > 0 ? 'izda.' : 'dcha.';
  const G = guiaAhora(p), PN = puntoAhora();
  const vI = rInt ? vertInt(p) : null, vT = vertTxt(vI);
  if (G && !rInt.cap && G.ax < 0.15) { rInt.cap = true; decir(vT ? 'En la línea del tramo.' : 'En ruta.'); }
  if (rInt && vI && !rInt.capV && vI.ok) { rInt.capV = true; decir(rInt.cap ? 'En ruta y en altitud.' : 'En altitud.'); }
  const xte = PN ? `<span class="gxte med">por el punto <b>${esc(cPunto(PN))}</b>${PN.nom ? ` ${esc(PN.nom)}` : ''} · ${n1(nm(p, PN))} NM · rumbo <b>${hdg(brg(p, PN))}</b></span>` : G && !(ax < 0.1) ? `<span class="gxte med">${rInt.cap ? 'siguiendo la línea' : `⤳ interceptando · en ${n1(G.falta)} NM`} · rumbo <b>${hdg(G.trk)}</b> · ${n1(ax)} NM a la ${lado}${vT ? ` · ${vI.dif > 0 ? '↑' : '↓'} ${vT}` : ''}</span>` : vT ? `<span class="gxte med">✓ en la línea · ${vI.dif > 0 ? '↑' : '↓'} ${Math.abs(Math.round(vI.dif / 10) * 10).toLocaleString('es-ES')} ft: ${vT}</span>` : ax < 0.1 ? '<span class="gxte ok">✓ en ruta</span>'
    : `<span class="gxte ${ax >= 1 ? 'mal' : ax >= 0.3 ? 'med' : 'ok'}">${r.xt > 0 ? '' : '◀ '}${n1(ax)} NM a la ${lado}${r.xt > 0 ? ' ▶' : ''} · corrige a ${otro}</span>`;
  const la = R.legAlt(rAct), dif = alt != null ? alt - la : null;
  const altTxt = `tramo a ${la.toLocaleString('es')} ft${dif != null && Math.abs(dif) >= 100 ? ` (tú ${dif > 0 ? '+' : '−'}${Math.abs(Math.round(dif / 50) * 50).toLocaleString('es')})` : ''}`;
  // en el mapa: el tramo activo resaltado y una línea de tu avión al punto
  rLines = rLines || L.layerGroup([L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#d6007e', weight: 9, opacity: 0.35}),
    L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#111827', weight: 2, dashArray: '6 6'})]).addTo(map);
  const [lt, ld] = rLines.getLayers();
  lt.setLatLngs([[pts[rAct].lat, pts[rAct].lon], [to.lat, to.lon]]); ld.setLatLngs([[p.lat, p.lon], ...(PN ? [[PN.lat, PN.lon]] : G ? [[G.X.lat, G.X.lon]] : []), [to.lat, to.lon]]);
  const directa = R.esDirecta, bInt = `<button type="button" data-ra="int" aria-pressed="${!!rInt}" title="${rInt ? 'Dejar de seguir la línea e ir directo al punto' : 'Coger el tramo en horizontal (cortar su línea a 45° o 60° y seguirla) y en vertical (ir a su altitud)'}">⤳<span class="bt"> Interceptar</span></button>`;
  return `<span class="gwp">→ <b>${esc(pname(to))}</b> ${n1(d)} NM · ${hdg(b)}${eta(ete)}</span>
    ${xte}<span class="gleg">${directa ? 'DIRECTO' : `tramo ${rAct + 1}/${pts.length - 1}`} · rumbo ${hdg(dtk)} · ${altTxt}</span>${mejor()}
    ${rAct < pts.length - 2 ? `<span class="gdest">Destino <b>${esc(pname(pts.at(-1)))}</b> ${n1(resto)} NM${eta(eteT)}</span>` : ''}
    <span class="gbtns">${volver}${directa ? '' : `<button type="button" data-ra="prev" title="${rAct ? 'Volver al tramo anterior' : 'Ir directo al punto 1 (el origen)'}">${rAct ? '◀<span class="bt"> Tramo</span>' : '◀<span class="bt"> Al punto 1</span>'}</button><button type="button" data-ra="next" title="Saltar al tramo siguiente" ${rAct < pts.length - 2 ? '' : 'disabled'}><span class="bt">Tramo </span>▶</button><button type="button" data-ra="inv" title="Invertir el sentido de la ruta: vuelves por donde has venido, hacia el punto que acabas de dejar">⇄<span class="bt"> Invertir</span></button>`}${bInt}<button type="button" data-ra="perfil" title="Ver la ruta de perfil">📈<span class="bt"> Perfil</span></button><button type="button" data-ra="off" title="Dejar de seguir la ruta (sigues en modo vuelo)">■<span class="bt"> Desactivar ruta</span></button></span>`;
}

// en el tramo actual, si a otra altitud practicable el viento va mejor (ruta.js, mejorAlt)
function mejor() {
  const m = rAct >= 0 ? CV().ruta?.mejorAlt?.(rAct) : null;
  return m ? `<span class="gmejor">💡 A ${m.H.toLocaleString('es')} ft: GS ${CV().uv.txt(m.w.gs)} (aquí ${CV().uv.v(m.w0.gs)}) · ${Math.round(m.gana)} min menos en el tramo</span>` : '';
}
// el avión, en el centro de la parte del mapa que no tapan los carteles (en el móvil, la columna de carteles ocupa
// todo el ancho de arriba; el mini perfil, el pie)
function centra(ll, animate) {
  const z = Math.max(map.getZoom(), 10), m = map.getContainer().getBoundingClientRect(), d = CV().dockEl?.getBoundingClientRect();
  let top = 0, bot = m.height;
  if (d?.height && d.left < m.left + m.width / 2 && d.right > m.left + m.width / 2) top = d.bottom - m.top;
  const mp = document.querySelector('.miniperfil:not([hidden])')?.getBoundingClientRect();
  if (mp?.height) bot = Math.min(bot, mp.top - m.top);
  const dy = bot - top > 140 ? (top + bot) / 2 - m.height / 2 : 0;
  map.setView(dy ? map.unproject(map.project(ll, z).subtract([0, dy]), z) : ll, z, {animate: !!animate});
}
let lastE = null;
function ponTraza() { const v = track.filter(t => t.length > 1); trail?.eachLayer(l => l.setLatLngs(v)); }
const barMin = () => !!localStorage.getItem('pistalibre-gps-min') && !bar?.closest('.simwin');   // en la ventana del simulador, entera
function onPos(e) {
  if (watch == null) return;                       // llega una posición después de apagar el GPS
  lastE = e;
  const c = e.coords, p = {lat: c.latitude, lon: c.longitude}, ll = [p.lat, p.lon];
  // rumbo: el del GPS si se mueve; si no, el calculado con la posición anterior
  let trk = Number.isFinite(c.heading) && c.speed > 1 ? c.heading : (last && nm(last, p) > 0.02 ? brg(last, p) : last?.trk ?? null);
  // velocidad: la del GPS o, si no la da, la calculada con la posición anterior
  const dt = last ? (e.timestamp - last.t) / 3600000 : 0;
  const calc = dt * 3600 >= 2 ? nm(last, p) / dt : null;          // al menos 2 s entre posiciones
  const gs = Number.isFinite(c.speed) && c.speed != null ? c.speed * 1.94384 : calc != null && calc < 500 ? calc : last?.gs ?? null;
  p.trk = trk; p.t = e.timestamp; p.gs = gs;
  if (!last || nm(last, p) > 0.02) apuntaTraza(ll);
  last = p;
  CV().gpsOn = true; CV().setHere?.(p, 'gps');      // «Más cercanos» sigue la posición del GPS
  if (!plane) {
    plane = L.marker(ll, {pane: 'avion', interactive: !!sim, draggable: !!sim, keyboard: false, autoPan: true,
      title: sim ? 'Arrástrame para poner el avión donde quieras' : '', icon: L.divIcon({className: 'gpsplane' + (sim ? ' sim' : ''), html: avionMio(), iconSize: [46, 46]})}).addTo(map);
    if (sim) {
      plane.on('dragstart', () => { sim.drag = true; });
      plane.on('dragend', () => { const q = plane.getLatLng(); Object.assign(sim, {lat: q.lat, lon: q.lng, drag: false, pausa: false, t: Date.now()}); sobreElSuelo(true); cortaTraza(); last = null; simTick(true); });
    }
  }
  plane.setLatLng(ll);
  plane.getElement()?.querySelector('svg')?.style.setProperty('transform', `rotate(${(sim ? sim.trk : trk) ?? 0}deg)`);   // en el simulador, la proa: con viento de lado se ve la deriva (el GPS real solo sabe la trayectoria)
  acc = acc || L.circle(ll, {renderer: rend, pane: 'gps', interactive: false, radius: 1, color: '#2563eb', weight: 1, fillOpacity: 0.08}).addTo(map);
  acc.setLatLng(ll).setRadius(c.accuracy || 1);
  if (!trail) { const o = {renderer: rendT, pane: 'traza', interactive: false}; trail = L.layerGroup([L.polyline([], {...o, color: '#fff', weight: 6, opacity: 0.85}), L.polyline([], {...o, color: sim ? '#ea580c' : '#2563eb', weight: 3, opacity: 1})]).addTo(map); }
  ponTraza();
  if (follow) centra(ll, true);

  const alt = Number.isFinite(c.altitude) && c.altitude != null ? Math.round(c.altitude * 3.28084) : null;
  // posición propia para los avisos de tráfico (trafico.js); altitud GPS sobre el elipsoide, como la «geométrica» del ADS-B
  CV().gpsPos = {lat: p.lat, lon: p.lon, trk, gs, alt, t: Date.now()}; CV().onGps?.();
  if (watch !== 'sim') realPaso(p, gs, trk, alt, e.timestamp);
  const wp = rutaHtml(p, gs, alt);
  // con la ruta activada, el vuelo se graba (vuelos.js)
  CV().vuelos?.punto({lat: p.lat, lon: p.lon, alt, gs, trk, sim: !!sim, nombre: sim?.tyd ? `Tomas y despegues en ${pname(sim.tyd.campo)}` : null}, rAct != null || !!sim?.tyd);
  const rec = CV().vuelos?.grabando ? '<span class="grec" title="Se está grabando el track del vuelo (Mis vuelos)">● REC</span>' : '';
  bar.classList.toggle('sim', !!sim);
  bar.classList.toggle('min', barMin());
  // minimizada: solo lo básico (velocidad, rumbo, altitud y el punto al que vas) y el botón para desplegarla
  if (barMin()) { bar.innerHTML = `${sim ? '<span class="gsim">SIM</span>' : ''}${rec}<span><small>GS</small> <b>${gs != null ? Math.round(gs) : '–'}</b></span>
    <span><small>TRK</small> <b>${trk != null ? hdg(trk) : '–'}</b></span><span><small>ALT</small> <b>${alt != null ? alt.toLocaleString('es') : '–'}</b></span>
    <button type="button" class="gcenter gmin" data-ra="min" aria-expanded="false" title="Mostrar la barra completa">▾</button>`; return; }
  bar.innerHTML = `${sim ? '<span class="gsim">SIMULADO</span>' : ''}${rec}<span><small>GS</small> <b>${gs != null ? CV().uv.v(gs) : '–'}</b> ${CV().uv.u}</span>
    <span><small>TRK</small> <b>${trk != null ? hdg(trk) : '–'}</b></span>
    <span><small>ALT GPS</small> <b>${alt != null ? alt.toLocaleString('es') : '–'}</b> ft</span>
    <span class="gpos">${CV().dms(p.lat, 'N', 'S')} ${CV().dms(p.lon, 'E', 'W')} <small>±${Math.round(c.accuracy || 0)} m</small></span>
    ${wp}${follow ? '' : '<button type="button" class="gcenter" title="Centrar el mapa en el avión">⌖<span class="bt"> Centrar</span></button>'}<button type="button" class="gcenter" data-ra="alt" title="Los campos más cercanos, con su viento y la pista">🛬<span class="bt"> Alternativos</span></button>${sim ? '' : `<button type="button" class="gcenter" data-ra="3d" aria-pressed="${!!CV().simwin?.real}" title="Visión sintética con los datos reales del GPS (la misma ventana que la del simulador; velocidad GPS, no la del pitot)">🏔<span class="bt"> 3D</span></button>`}${CV().radio?.barra?.({lat: p.lat, lon: p.lon, alt, gs, trk}) || ''}${sim ? '' : SIMBTN}<button type="button" class="gcenter gmin" data-ra="min" aria-expanded="true" title="Minimizar la barra">Minimizar ▴</button>`;
  bar.querySelector('.gcenter:not([data-ra])')?.addEventListener('click', () => { follow = true; centra(ll); onPos(e); });
  // dos grupos: los datos y los botones (normalmente no se nota; en la visión sintética del simulador, los datos van
  // arriba de la vista y los botones abajo, como las teclas de una pantalla de cabina)
  const gAcc = document.createElement('div'); gAcc.className = 'gacc';
  gAcc.append(...bar.querySelectorAll(':scope > .gbtns, :scope > .gcenter, :scope > .gradio, :scope > .gract'));
  const gInf = document.createElement('div'); gInf.className = 'ginfo';
  gInf.append(...bar.children); bar.append(gInf, gAcc);
}
// si mueves el mapa a mano, deja de seguir al avión (botón «Centrar» para volver)
map.on('dragstart', () => { if (watch != null && follow) { follow = false; if (last) bar.insertAdjacentHTML('beforeend', '<button type="button" class="gcenter" title="Centrar el mapa en el avión">⌖<span class="bt"> Centrar</span></button>');
  bar.querySelector('.gcenter:not([data-ra])')?.addEventListener('click', () => { follow = true; centra([last.lat, last.lon]); bar.querySelector('.gcenter:not([data-ra])')?.remove(); }); } });

// ---------- simulador ----------
// En vez del GPS, un avión que pones tú: lo arrastras a donde quieras, le das velocidad, altitud y rumbo, y vuela solo
// (gira a 3°/s, viraje estándar). Cada segundo entrega una posición como las del GPS, así que todo lo demás (ruta
// activada, avisos de tráfico, perfil…) funciona igual. Con «Piloto auto» pone rumbo al punto de la ruta activada.
let sim = null, simId = null, simBar = null;
// «ahora» para el resto de la app (la meteo y los buitres «cuando llegues»): en el simulador, su hora
CV().simPausado = () => !!sim?.pausa;
CV().simPausa = v => { if (sim) { sim.pausa = !!v; sim.t = Date.now(); simUI(true); simTick(true); } };
CV().ahora = () => sim && watch === 'sim' ? sim.ms : Date.now();
// el viento del simulador, si es manual (para la manga del destino)
// estado del avión simulado, para los relojes (relojes.js): velocidad del aire, altitud verdadera, régimen, rumbo, viraje
CV().simEstado = () => {
  if (!sim || watch !== 'sim') return null;
  const pts = CV().ruta?.pts || [], to = rAct != null ? pts[Math.max(0, rAct + 1)] : null;
  const A = CV().aeronaves;
  return {lat: sim.lat, lon: sim.lon, tas: sim.gs, ias: A ? A.ias(sim.gs, sim.alt) : sim.gs, alt: sim.alt, vs: sim.pausa ? 0 : sim.vsi || 0, rot: sim.pausa ? 0 : sim.rot || 0,
    vObj: sim.man || (sim.suelo && !sim.despega) ? null : gsBug(), ap: momento(), manda: manda(), vsSel: vsElegido(), vsBug: vsBug(),
    pot: sim.pot, flap: sim.flap, suelo: !!sim.suelo, perdida: !!sim.perdida, aviso: !!sim.aviso, fase: sim.apr ? sim.apr.wps[sim.apr.i].tramo : null, avion: A?.actual.corto,
    hdg: sim.trk, sel: selBug(), crs: puntoAhora() ? brg(sim, puntoAhora()) : to ? guiaAhora(sim)?.trk ?? brg(sim, to) : sim.tyd && !sim.suelo ? sim.tydTrk ?? null : null, guia: puntoAhora() || guiaAhora(sim)?.X || null, punto: puntoAhora() ? cPunto(puntoAhora()) : null, to: to ? {nombre: pname(to), nm: nm(sim, to)} : null,
    gs: sim.gnd?.gs ?? sim.gs, trk: sim.gnd?.trk ?? sim.trk, w: sim.w ? {dir: sim.w.dir, kt: sim.w.kt} : null,
    altSel: altBug(), altRuta: altRutaMeta(), sigueRuta: sim.altModo === 'ruta', mot: sim.mot || null, leg: rAct, tyd: sim.tyd ? {campo: pname(sim.tyd.campo), n: sim.tyd.tomas.length, ultima: sim.tyd.ultima} : null};
};
// turbulencia ficticia (solo visual, para escuela): sacude los relojes y la vista 3D, pero no cambia la trayectoria.
// Intensidad de 0 a 100 % y «ritmo» (constante de tiempo, de 1 a 10 s): ruido suave hecho con senos lentos de fases al
// azar, sin componentes más rápidas que lo que marca la constante de tiempo (así no tiembla), en alabeo, cabeceo,
// velocidad, régimen, altitud, rumbo y bola, cada uno con su propio vaivén.
const FASE = Array.from({length: 40}, () => Math.random() * 6.283);
// al 100 % (fuerte). La altitud no tiene amplitud fija: se calcula para que la aceleración vertical no pase de
// ±0,12 g (con un ritmo rápido, el sube y baja es más pequeño), que es lo que se nota en una turbulencia fuerte sin
// romper nada; lo que más se ve es el alabeo, como en el aire de verdad.
const TURB = {bank: 12, pitch: 1.5, ias: 4, vs: 250, alt: 0, hdg: 1.5, slip: 0.5};
const turbPct = () => { const v = localStorage.getItem('pistalibre-sim-turbp'); if (v != null) return Math.max(0, Math.min(100, +v || 0));
  return [0, 25, 60][+localStorage.getItem('pistalibre-sim-turb') | 0] ?? 0; };
const turbTau = () => Math.max(1, Math.min(10, +localStorage.getItem('pistalibre-sim-turbt') || 4));
const TC = [[0.5, 0.7], [0.3, 1.9], [0.2, 3.7]];   // [peso, frecuencia relativa] de cada seno
function turb() {
  const pc = sim?.turb || 0; if (!pc || sim.pausa || sim.gs < 20) return null;
  const t = Date.now() / 1000, w = 1 / (sim.tau || 4), I = (pc / 100) ** 1.5, o = {};   // curva: más finura en lo flojo
  let i = 0;
  for (const [k, a0] of Object.entries(TURB)) {
    const p = FASE.slice(i * 4, i * 4 + 4), wk = w * (1 + 0.17 * i++);
    const a = k === 'alt' ? 1.2 * I / TC.reduce((s, [c, f]) => s + c * (f * wk) ** 2, 0) / 0.3048 : a0 * I;   // en ft (±0,12 g)
    o[k] = a * (TC.reduce((s, [c, f], j) => s + c * Math.sin(f * wk * t + p[j]), 0) + (k === 'alt' ? 0 : I * 0.1 * Math.sin(6.1 * wk * t + p[3])));
  }
  return o;
}
// el estado suavizado para pintar varias veces por segundo: se interpola entre los dos últimos pasos del simulador
// (va un segundo por detrás) y lleva la turbulencia del momento (turb: alabeo, cabeceo, velocidad, régimen, altitud, rumbo, bola)
// Se guardan los últimos pasos con su hora y se pinta el momento de hace 1 s interpolando entre los dos que lo rodean:
// así el movimiento es continuo y siempre hacia delante aunque los pasos lleguen a destiempo (o haya uno de más).
let snaps = [], retraso = 1000, suaveT = 0, mandoId = null;
// el mando manual: abierto (pasos más seguidos) y su posición (x: alabeo, y: cabeceo, de −1 a 1; y > 0 = picar)
// mover el avión simulado desde otro mapa (la planta del simulador), como arrastrándolo en el principal
CV().simArrastra = v => { if (sim) sim.drag = !!v; };
CV().simColoca = (lat, lon) => { if (!sim) return; Object.assign(sim, {rep: null, salP: null, lat, lon, drag: false, pausa: false, t: Date.now()}); sobreElSuelo(true); cortaTraza(); last = null; snaps = []; simTick(true); };
CV().simMando = (abierto, x = 0, y = 0) => {
  if (!sim) return;
  const A = CV().aeronaves;
  if (!abierto) {
    // al cerrarlo, el avión sigue solo: con el rumbo, la altitud y la velocidad que lleve
    if (sim.man) { sim.man = null; sim.sel = n360(sim.trk); sim.altSel = Math.round(sim.alt / 10) * 10; if (!sim.suelo) { sim.vsel = Math.round(A.ias(sim.gs, sim.alt)); sim.velMan = true; }
      if (sim.tyd) { sim.ap = true; sim.velMan = false; if (sim.suelo && sim.gs < 1) despegar(); }   // en tomas y despegues, sigue el piloto automático
    }
    clearInterval(mandoId); mandoId = null; return;
  }
  // al abrirlo, el avión queda compensado a la velocidad que lleva (con los gases y los flaps que tenga)
  CV().aipilot?.tocado('man');
  if (!sim.man) { sim.vtrim = Math.max(A.vs(sim.flap) * 1.3, A.ias(sim.gs, sim.alt)); sim.flapC = sim.flap; if (!sim.tyd) sim.apr = null; }
  sim.man = {x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y))}; sim.ap = false;
  if (!mandoId) mandoId = setInterval(() => simTick(), 200);
};
// el régimen vertical elegido (VS, ft/min, sin signo) para subir o bajar a la altitud elegida; si no se ha tocado,
// el de la ruta (subida o bajada). El bug del variómetro lo lleva con el signo hacia donde va (0 si ya está en ella).
// Dos altitudes que no hay que mezclar: el bug (azul), a la que va el avión, y la que pide la ruta (magenta). Con el piloto automático
// siguiendo la ruta son la misma: la del tramo (5000 ft), no la que toca en este punto de la subida (4070), que es cosa del guiado.
// Si tocas el bug, manda el bug; con el número magenta (o volviendo a poner AP) se vuelve a la de la ruta
let metaT = 0, metaV = null;
function altRutaMeta() {
  if (!sim) return null;
  if (sim.apr) return Math.round(sim.apr.wps[sim.apr.i].alt / 10) * 10;
  if (rAct == null) return null;
  if (Date.now() - metaT > 700) { metaT = Date.now(); metaV = CV().perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct))?.meta ?? CV().ruta?.legAlt?.(Math.max(0, rAct)) ?? null; }
  return metaV == null ? null : Math.round(Math.max(metaV, sim.altModo === 'ruta' ? sim.altMin ?? -Infinity : -Infinity) / 10) * 10;
}
// Cada bug tiene dos valores: la referencia (azul: lo que has elegido o lo que dice la ruta) y, con el piloto automático, lo que él pide en
// este instante (magenta): menos velocidad para subir, la altitud de ese punto del circuito, el régimen del momento, la proa con la deriva…
const apV = () => sim.ap && !sim.man && !(sim.suelo && !sim.despega);
const gsBug = () => apV() && !sim.velMan && rAct != null ? CV().ruta?.kt?.() ?? sim.vsel ?? 0 : (sim.ap && !sim.velMan ? sim.vBug : sim.vsel) ?? 0;
const selBug = () => { const P = CV().ruta?.pts || []; return n360(!apV() || sim.trkObj == null ? sim.sel : rInt && rAct >= 0 && P[rAct + 1] && !sim.apr ? brg(P[rAct], P[rAct + 1]) : sim.trkObj); };   // (cortando la línea, la referencia es el rumbo del tramo)
// el piloto automático manda por encima de tu valor: no va a la velocidad, la altitud, el régimen o el rumbo del bug, sino a otros (para subir,
// en el circuito, por el terreno, cortando la línea del tramo…). La corrección por el viento no cuenta: esa sí sigue tu rumbo
const manda = () => {
  if (!apV()) return null; const m = momento(), cerca = Math.abs(altBug() - sim.alt) < 150, t = sim.trkObj;
  return {gs: Math.abs(m.gs - gsBug()) >= 3, altSel: Math.abs(m.altSel - altBug()) >= 50, vsSel: !cerca && Math.abs(m.vsSel - (vsBug() ?? 0)) >= 100, sel: t != null && Math.abs((t - selBug() + 540) % 360 - 180) >= 3};
};
const momento = () => apV() ? {gs: Math.round(sim.vObj ?? sim.vsel ?? 0), altSel: Math.round((sim.esq?.min ?? sim.altSel ?? sim.alt) / 10) * 10, vsSel: Math.round((sim.vsCmd ?? 0) / 10) * 10, sel: n360(sim.sel)} : null;
const altBug = () => (sim.altModo === 'ruta' || sim.apr ? altRutaMeta() : null) ?? sim.altSel ?? sim.alt;
const sigueAlt = () => { if (sim) { sim.altModo = 'ruta'; metaT = 0; localStorage.setItem('pistalibre-sim-alt', 'ruta'); } };
CV().simAltRuta = () => { if (!sim || rAct == null) return; sigueAlt(); CV().toast(`Altitud: la de la ruta, ${altRutaMeta()?.toLocaleString('es-ES')} ft.`); simUI(true); simTick(true); };
const vsElegido = () => { if (!sim) return null; if (sim.vsSel != null) return sim.vsSel; const R = CV().ruta; return (altBug() >= sim.alt ? R?.climbFpm?.() : R?.descFpm?.()) || 500; };
const vsBug = () => { if (!sim || sim.man || sim.suelo) return null; const dA = altBug() - sim.alt; return Math.abs(dA) < 30 ? 0 : Math.sign(dA) * vsElegido(); };
// los valores elegidos (bugs) para el PFD, y ponerlos desde él (rueda o arrastre sobre las cintas)
document.addEventListener('unidadvel', () => { if (lastE) onPos(lastE); });
CV().simUI = () => { if (sim) simUI(true); };
setTimeout(() => CV().puntosVfr?.carga?.().catch?.(() => {}), 4000);
CV().simBugs = () => sim ? {gs: gsBug(), altSel: Math.round(altBug()), sel: selBug(), vsSel: vsElegido()} : null;
CV().simPon = (k, v) => simBar?._pon?.(k, v);
// gases (0–1), flaps (0, 1, 2) y compensar, desde el mando
CV().simGases = v => { if (!sim) return; sim.pot = Math.max(0, Math.min(1, v)); };
CV().simFlaps = d => {
  if (!sim) return; const A = CV().aeronaves, F = A.actual, n = Math.max(0, Math.min(F.flaps.length - 1, sim.flap + d)), v = A.ias(sim.gs, sim.alt);
  if (n > sim.flap && v > F.flaps[n].vfe) return CV().toast(`Demasiado rápido para flaps ${F.flaps[n].n}: hasta ${CV().uv.txt(F.flaps[n].vfe)} (llevas ${CV().uv.v(v)}).`);
  sim.flap = n; simTick(true);
};
// el compensador: la velocidad a la que se queda el avión con el mando suelto (con más flaps, más despacio). Se sube o se
// baja nudo a nudo, entre 1,2 veces la de pérdida y la máxima (Vne o, con flaps, la suya)
const vComp = A => sim.vtrim * A.vs(sim.flap) / A.vs(sim.flapC ?? sim.flap);
CV().simCompensa = d => {
  if (!sim || sim.vtrim == null) return;
  const A = CV().aeronaves, F = A.actual, mx = sim.flap ? F.flaps[sim.flap].vfe : F.vne, mn = Math.ceil(A.vs(sim.flap) * 1.2);
  sim.vtrim = Math.max(mn, Math.min(mx, Math.round(vComp(A)) + d)); sim.flapC = sim.flap;
};
CV().simAvion = () => sim ? {pot: sim.pot, flap: sim.flap, vtrim: sim.vtrim == null ? null : Math.round(vComp(CV().aeronaves)), suelo: !!sim.suelo} : null;
const lerpA = (a, b, f) => ((a + (((b - a) % 360 + 540) % 360 - 180) * f) % 360 + 360) % 360;
// ---------- vuelo real: el mismo estado que el simulador, hecho con el GPS, para la vista 3D y su PFD ----------
// Velocidad: la del GPS sobre el suelo (no hay pitot: el PFD lo marca «GPS»); altitud: la del GPS; régimen vertical
// y régimen de viraje, de las diferencias entre posiciones (suavizadas); alabeo y cabeceo salen de ellos, como en el
// simulador (el teléfono no sabe la actitud del avión)
let rPrev = null, rEst = null, rSnaps = [];
function realPaso(p, gs, trk, alt, t) {
  let vs = rEst?.vs ?? 0, rot = rEst?.rot ?? 0;
  if (rPrev) {
    const dt = (t - rPrev.t) / 1000;
    if (dt >= 0.5 && dt < 30) {
      if (alt != null && rPrev.alt != null) vs = vs * 0.6 + (alt - rPrev.alt) / dt * 60 * 0.4;
      if (trk != null && rPrev.trk != null) rot = rot * 0.6 + (((trk - rPrev.trk + 540) % 360) - 180) / dt * 0.4;
    } else { vs = 0; rot = 0; }
  }
  if (!(gs > 15)) rot = 0;
  rot = Math.max(-6, Math.min(6, rot));
  rPrev = {t, alt, trk};
  const pts = CV().ruta?.pts || [], to = rAct != null ? pts[Math.max(0, rAct + 1)] : null, v = gs ?? 0;
  rEst = {real: true, lat: p.lat, lon: p.lon, tas: v, ias: v, gs: v, alt: alt ?? rEst?.alt ?? 0, vs: Math.round(vs), rot,
    hdg: trk ?? rEst?.hdg ?? 0, trk: trk ?? rEst?.trk ?? 0, sel: null, crs: to ? guiaAhora(p)?.trk ?? brg(p, to) : null, guia: guiaAhora(p)?.X || null, to: to ? {nombre: pname(to), nm: nm(p, to)} : null,
    w: null, altSel: null, vObj: null, vsSel: null, vsBug: null, leg: rAct, suelo: v < 25, avion: 'GPS'};
  rSnaps.push({...rEst, t: Date.now()}); if (rSnaps.length > 6) rSnaps.shift();
  // la ventana de la visión sintética (la misma que la del simulador), solo si está abierta
  if (CV().simwin?.real && !CV().enFondo) { CV().relojes?.tick(rEst); CV().vista?.tick(rEst); CV().simwin.tick(rEst, null); }
}
// el estado para la vista 3D: el del simulador o, en vuelo real, el del GPS
CV().vueloEstado = () => CV().simEstado?.() || (watch != null && watch !== 'sim' ? rEst : null);
CV().simSuave = () => {
  const real = watch != null && watch !== 'sim';
  if (!real && (!sim || watch !== 'sim')) return null;
  const snaps = real ? rSnaps : snapsSim();
  if (!snaps.length) return null;
  // con el mando, los pasos van cada 0,2 s y se pinta con menos retraso (para que responda); el retraso cambia poco a
  // poco (nunca hacia atrás en el tiempo)
  const ahoraR = Date.now(), dR = Math.min(200, ahoraR - (suaveT || ahoraR)); suaveT = ahoraR;
  const meta = mandoId ? 350 : 1000; retraso += Math.max(-dR * 0.5, Math.min(dR * 0.5, meta - retraso));
  const T = ahoraR - retraso, n = snaps.length;
  let A = snaps[0], B = snaps[0];
  if (T >= snaps[n - 1].t) A = B = snaps[n - 1];
  else for (let i = n - 1; i > 0; i--) if (snaps[i - 1].t <= T) { A = snaps[i - 1]; B = snaps[i]; break; }
  const f = B.t > A.t ? Math.max(0, Math.min(1, (T - A.t) / (B.t - A.t))) : 1, o = {...B};
  for (const k of ['lat', 'lon', 'tas', 'ias', 'alt', 'vs', 'rot', 'gs', 'pot']) if (B[k] != null && A[k] != null) o[k] = A[k] + (B[k] - A[k]) * f;
  for (const k of ['hdg', 'trk']) if (B[k] != null && A[k] != null) o[k] = lerpA(A[k], B[k], f);
  o.turb = real ? null : turb();
  return o;
};
function snapsSim() { return snaps; }
// plegar el panel del simulador (en el móvil, al abrir los relojes)
CV().simPliega = v => { if (!simBar || !sim || CV().simwin) return; simBar.classList.toggle('plegado', v); localStorage.setItem('pistalibre-sim-plegado', v ? '1' : ''); simUI(); };
CV().simViento = () => sim && watch === 'sim' && sim.viento === 'manual' ? {dir: sim.wdir, kt: sim.wkt, src: 'viento del simulador'} : null;
const mueve = (p, b, d) => {
  const δ = d / R_NM, θ = rad(b), φ1 = rad(p.lat), λ1 = rad(p.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return {lat: deg(φ2), lon: deg(λ2)};
};
const n360 = v => ((Math.round(v) % 360) + 360) % 360;
const ponComb = v => { if (!sim?.mot || !Number.isFinite(v)) return; sim.mot.comb = Math.max(0, Math.min(CV().aeronaves.actual.combustible, Math.round(v))); localStorage.setItem('pistalibre-sim-comb', String(sim.mot.comb || 60)); };
const XS = [1, 2, 5, 10, 20];   // a cuánto va el tiempo del simulador
CV().simX = {XS, get x() { return sim?.x || 1; }, pon: x => { if (sim && XS.includes(x)) { sim.x = x; simUI(true); simTick(true); } }};
// lo que eliges en el simulador se recuerda para la próxima vez: la hora, la velocidad, la altitud y el régimen vertical
const HSIM = 'pistalibre-sim-hora', horaSim = () => { const g = +localStorage.getItem(HSIM); return g ? CV().cuando.misma(g) : null; };
function simStart() {
  CV().vuelos?.fin();                                    // si se estaba grabando un vuelo real, se cierra
  const d0 = last ? null : CV().simDonde?.(), c = d0 ? {lat: d0.lat, lng: d0.lon} : map.getCenter(), g = CV().gpsPos, dep = CV().ruta?.pts?.length >= 2 ? CV().ruta.dep : Date.now();
  paraWatch(); localStorage.removeItem('pistalibre-gps');   // (al volver a abrir la app solo se reanuda un vuelo real)
  // gs: velocidad del avión (TAS); sel: rumbo elegido; trk: rumbo (proa) actual. Con viento, la trayectoria y la velocidad
  // sobre el suelo que da el «GPS» salen del triángulo de velocidades.
  const v0 = JSON.parse(localStorage.getItem('pistalibre-sim-viento') || '{}');
  const A = CV().aeronaves, alt = g?.alt > 0 ? Math.round(g.alt / 100) * 100 : d0?.alt || +localStorage.getItem('pistalibre-sim-altsel') || 3000, v0kt = last?.gs > 40 ? Math.min(A.actual.vno, Math.round(last.gs)) : Math.max(Math.ceil(A.vs(0) * 1.3), Math.min(A.actual.vne - 5, +localStorage.getItem('pistalibre-sim-vel') || A.actual.crucero));
  sim = {lat: last?.lat ?? c.lat, lon: last?.lon ?? c.lng, gs: A.tas(v0kt, alt), vsel: v0kt, pot: 0.6, flap: 0, gam: 0, bank: 0, suelo: false, alt,
    trk: n360(last?.trk ?? d0?.trk ?? 0), sel: n360(last?.trk ?? d0?.trk ?? 0), x: 1, altModo: rAct != null || localStorage.getItem('pistalibre-sim-alt') === 'ruta' ? 'ruta' : 'fija', altSel: null, ap: rAct != null, pausa: false, t: Date.now(),
    ms: horaSim() ?? Math.max(Date.now(), dep), vsSel: +localStorage.getItem('pistalibre-sim-vs') || null, viento: v0.m || 'no', wdir: v0.d ?? 270, wkt: v0.k ?? 15, w: null, gnd: null, turb: turbPct(), tau: turbTau()};
  snaps = [];
  sobreElSuelo(false);
  trail?.remove(); trail = null;   // (el color de la traza: naranja, simulada; azul, real)
  watch = 'sim'; last = null; track = [[]]; plane?.remove(); plane = null; follow = true;
  simBar = simBar || Object.assign(document.createElement('div'), {className: 'simbar'});
  if (!CV().simwin) CV().dock(simBar, 3);         // con la ventana única del simulador, sus controles van en ⚙ Ajustes
  simBar.classList.toggle('plegado', !!localStorage.getItem('pistalibre-sim-plegado'));
  const paso = (k, d, ar, al, mn, mx, st) => `<span class="sst"><button type="button" data-s="${k}:-${d}" aria-label="${ar}">−</button><input data-k="${k}" type="number" min="${mn}" max="${mx}" step="${st}" inputmode="numeric"><button type="button" data-s="${k}:${d}" aria-label="${al}">+</button></span>`;
  simBar.innerHTML = `<div class="thead"><b class="stit">🕹 Simulador</b><button type="button" class="tmin" data-s="plegar" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en ☰ Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <h4>Avión</h4>
    <label class="savion" title="El avión que vuela el simulador: sus velocidades, su motor y su polar">Avión <select data-k="avion">${CV().aeronaves.FICHAS.map(f => `<option value="${f.id}">${esc(f.nombre)}</option>`).join('')}</select></label>
    <details class="savf"><summary>Ficha del avión y su polar</summary><div class="savfc"></div></details>
    <span class="scomb" title="Litros en los depósitos al empezar o al repostar">Combustible ${paso('comb', 5, 'Menos combustible', 'Más combustible', 0, 90, 1)} L</span>
    <label class="snub" title="Para las velocidades del avión, en toda la app. El viento y la radio, siempre en nudos">Velocidades en <select data-k="uvel">${Object.entries(CV().uv.OP).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label class="salt" title="Altitud: la que pongas, o la planificada en la ruta (con sus subidas y bajadas)">Altitud <select data-k="altModo"><option value="fija">Fija</option><option value="ruta">La de la ruta</option></select> ${paso('altSel', 10, 'Bajar', 'Subir', 0, 19500, 10)} ft</label>
    <label class="sq" title="Velocidad indicada que mantiene el avión (con los gases): sin el mando. En tierra, dar velocidad es despegar">VEL ${paso('gs', 1, 'Menos velocidad', 'Más velocidad', 0, 560, 1)} <span class="uvel">${CV().uv.u}</span></label>
    <label class="sq" title="Régimen vertical (VS) con el que subir o bajar a la altitud elegida, en ft/min (sin tocarlo, el de la ruta)">VS ${paso('vsSel', 10, 'Menos régimen', 'Más régimen', 100, 2000, 10)} ft/min</label>
    <label class="sq" title="Rumbo de la proa (con viento, la trayectoria se desvía: la ves en TRK)">RUMBO ${paso('sel', 1, 'Girar a la izquierda', 'Girar a la derecha', 0, 359, 1)}°</label>
    <h4>Hora y tiempo</h4>
    <label class="shora" title="Hora simulada: la que usan el viento real, la meteo y los buitres «cuando llegues»">Hora <input data-k="ms" type="datetime-local"><button type="button" class="sahora" data-s="ahora">Ahora</button></label>
    <label class="sviento">Viento <select data-k="viento"><option value="no">Sin viento</option><option value="real">El previsto (real)</option><option value="manual">Manual</option></select></label>
    <span class="swman">de ${paso('wdir', 10, 'Menos', 'Más', 0, 359, 5)}° a ${paso('wkt', 5, 'Menos viento', 'Más viento', 0, 80, 1)} kt</span>
    <span class="swinfo"></span>
    <label class="snub" title="Nubes en la vista 3D: las reales salen del METAR más cercano y de la previsión; el sitio exacto de cada nube es inventado">Nubes <select data-k="nubes">${Object.entries(CV().nubes?.OP || {}).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select> <small class="snubt"></small></label>
    <span class="sturb" title="Turbulencia ficticia: solo mueve los relojes y la vista 3D (no cambia la trayectoria)"><label>Turbulencia <input data-k="turb" type="range" min="0" max="100" step="1" aria-label="Intensidad de la turbulencia"> <b class="sturbv"></b></label>
      <label title="Constante de tiempo: cuánto tarda cada meneo. Más segundos = movimiento más lento y tendido">Ritmo <input data-k="tau" type="range" min="1" max="10" step="0.25" aria-label="Constante de tiempo de la turbulencia, en segundos"> <b class="sturbt"></b></label></span>
    <h4>Tráfico y buitres</h4>
    <span class="straf" title="Aviones inventados a unas 10 NM: unos llegan a aterrizar, otros salen, dan vueltas al circuito, van de travesía o están de maniobras. Mientras los hay, no se ve el tráfico real">Tráfico inventado ${paso('traf', 1, 'Menos aviones', 'Más aviones', 0, 20, 1)} <label><input data-k="trafetq" type="checkbox"> con etiqueta en la vista 3D</label></span>
    <label class="snub" title="Buitres en la vista 3D: son inventados. «Según el día» usa lo que se ve en la zona y la térmica prevista; con un número, hay esos en la zona cualquier día">Buitres <select data-k="buitres">${Object.entries(CV().buitres3d?.OP || {}).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select> <small class="sbuit"></small></label>
    <label class="snub sdens" title="Cuántos buitres comparten cada térmica y lo separados que giran. El número de buitres de la zona no cambia: con menos densidad, se reparten en más térmicas">Densidad de los buitres <span>sueltos <input type="range" min="1" max="10" step="1" data-k="bdens"> apiñados</span></label>
    <label class="snub" title="Una línea muy fina por donde acaba de pasar cada buitre, que se borra sola: anaranjada donde sube, dentro de la térmica, y azul donde baja planeando">Estela de los buitres <select data-k="estela"><option value="0">No</option><option value="10">Los últimos 10 s</option><option value="20">Los últimos 20 s</option><option value="30">Los últimos 30 s</option><option value="60">El último minuto</option></select></label>
    <h4>Vista 3D</h4>
    <label class="snub" title="Lo que trabaja la tarjeta gráfica con la vista 3D. En automático se aligera sola si el aparato va justo. «Ligeros» quita las nubes y los espacios aéreos en 3D">Gráficos <select data-k="grafica">${Object.entries(CV().grafica?.OP || {}).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select> <small class="sgraf"></small></label>
    <label class="snub" title="Espacios aéreos en la vista 3D, con su suelo y su techo">Espacios aéreos <select data-k="esp3d">${Object.entries(CV().espacios3d?.OP || {}).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label class="smanga">Manga de viento <input data-k="manga3d" type="checkbox"></label>
    <h4>Sonido e IA</h4>
    <span class="smot" title="El sonido se enciende con el botón 🔊 de la barra del simulador"><label>Motor <input data-k="smotor" type="range" min="0" max="100" aria-label="Volumen del motor"></label> <label>Viento <input data-k="sviento" type="range" min="0" max="100" aria-label="Volumen del viento"></label> <label>Tono del motor <input data-k="stono" type="range" min="0" max="100" aria-label="Tono del motor, de grave a agudo"></label> <b class="smrpm"></b></span>
    <label class="snub" title="El ángel y la radio con IA gastan de tu cuenta de Anthropic. Apagada, no se llama a la IA para nada">IA, que gasta tokens <select data-k="ia">${Object.entries(CV().angel?.IAM || {}).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <span class="sbtns"><button type="button" data-s="ap" title="Pone rumbo al punto al que vas de la ruta activada, corrigiendo la deriva">Piloto auto</button>
    <select data-k="x" title="Velocidad de la simulación">${XS.map(x => `<option value="${x}">×${x}</option>`).join('')}</select>
    <button type="button" data-s="voces" title="Qué voz tiene cada uno: alertas, ángel, controlador y otros pilotos">🔊 Qué se oye…</button>
    <button type="button" data-s="puntos" aria-pressed="true" title="Con el piloto automático, llegar y salir por los puntos de notificación del campo">📍 Por los puntos</button>
    <button type="button" data-s="misradios" title="Con el piloto automático, la app hace tus llamadas en el circuito. Con 🕹 te tocan a ti">📻 Mis llamadas</button>
    <button type="button" data-s="pausa">⏸ Pausa</button>
    <button type="button" data-s="relojes" title="Los relojes del avión simulado: clásicos o pantalla digital (escuela)">⏲ Relojes</button>
    <button type="button" data-s="vista" title="Vista 3D desde la cabina: relieve, ruta y aeródromos (escuela)">🏔 Vista 3D</button>
    <button type="button" data-s="centro" title="Pone el avión en el centro del mapa">⌖ Al centro</button>
    <button type="button" data-s="fin" title="Salir del simulador y volver al GPS real">✕ Salir</button></span>
    <small>Arrastra el avión (naranja) para ponerlo donde quieras.</small>`;
  if (!simBar._on) {
    simBar._on = true;
    const LIM = {gs: [0, 300], altSel: [0, 19500], wkt: [0, 80], vsSel: [100, 2000]};
    const pon = (k, v) => {
      if (!deIA && /^(gs|sel|altSel|vsSel)$/.test(k)) CV().aipilot?.tocado(k);
      if (k === 'gs') {
        // la velocidad que mantener; en tierra, darla es despegar (todo gas por la pista, rotación y subida)
        const A = CV().aeronaves, F = A.actual;
        if (sim.suelo) { if (v > 0) despegar(v); return; }
        sim.vsel = Math.max(Math.ceil(A.vs(0) * 1.3), Math.min(F.vne - 5, v)); sim.velMan = true; localStorage.setItem('pistalibre-sim-vel', String(Math.round(sim.vsel))); return;
      }
      if (k === 'sel') { sim.sel = n360(v); sim.ap = false; }
      else if (k === 'altSel') { sim.altSel = Math.max(0, Math.min(19500, v)); sim.altModo = 'fija'; localStorage.setItem('pistalibre-sim-alt', 'fija'); localStorage.setItem('pistalibre-sim-altsel', String(Math.round(sim.altSel))); }
      else if (k === 'wdir') sim.wdir = n360(v);
      else sim[k] = Math.max(LIM[k][0], Math.min(LIM[k][1], v));
      if (k === 'wdir' || k === 'wkt') guardaViento();
      if (k === 'vsSel') localStorage.setItem('pistalibre-sim-vs', String(Math.round(sim.vsSel)));
    };
    // desde el PFD (los bugs): el mismo cambio que con los botones
    simBar._pon = (k, v) => { if (!sim || !Number.isFinite(v)) return; pon(k, v); simUI(true); simTick(true); };
    document.addEventListener('unidadvel', () => { if (sim) { simUI(true); fichaUI(); simTick(true); } });
    simBar.addEventListener('click', e => {
      const b = e.target.closest('[data-s]'); if (!b || !sim) return;
      const [k, v] = b.dataset.s.split(':');
      if (k === 'fin') return simFin();
      if (k === 'comb') { ponComb((sim.mot?.comb ?? 60) + +v); return simUI(true); }
      if (k === 'voces') return CV().voz?.ajustes();
      if (k === 'puntos') { localStorage.setItem(PNKEY, conPuntos() ? '0' : '1'); sim.rep = sim.salP = null; CV().toast(conPuntos() ? 'El piloto automático llega y sale por los puntos de notificación.' : 'El piloto automático va directo al campo.', 3500); return simUI(true); }
      if (k === 'misradios') { const v = localStorage.getItem(MISR) === '0'; localStorage.setItem(MISR, v ? '1' : '0'); CV().toast(v ? 'La app hace tus llamadas en el circuito con el piloto automático.' : 'Tus llamadas las haces tú.', 3500); return simUI(true); }
      if (k === 'traf') { CV().trafSim?.pon((CV().trafSim?.n ?? 0) + +v); return simUI(true); }
      if (k === 'relojes') { CV().relojes?.alterna(); return simUI(); }
      if (k === 'vista') { CV().vista?.alterna(); return simUI(); }
      if (k === 'plegar') { simBar.classList.toggle('plegado'); localStorage.setItem('pistalibre-sim-plegado', simBar.classList.contains('plegado') ? '1' : ''); simUI(); return simTick(true); }
      if (k === 'ap') { CV().aipilot?.tocado('ap'); const b = altBug(); sim.ap = !sim.ap; if (!sim.ap) { finTyd(); sim.sel = n360(sim.trk); sim.altSel = b; sim.altModo = 'fija'; } else { sim.velMan = false; if (rAct != null) sigueAlt(); if (sim.pausa) { sim.pausa = false; sim.t = Date.now(); } if (sim.suelo && rAct != null) despegar(); } }
      else if (k === 'pausa') { sim.pausa = !sim.pausa; sim.t = Date.now(); }
      else if (k === 'ahora') { sim.ms = Date.now(); localStorage.removeItem(HSIM); }
      else if (k === 'centro') { const q = map.getCenter(); Object.assign(sim, {lat: q.lat, lon: q.lng, t: Date.now()}); cortaTraza(); last = null; }
      else pon(k, (k === 'sel' ? selBug() : k === 'gs' ? (CV().uv.v(gsBug()) + +v) / CV().uv.f - +v : k === 'vsSel' ? vsElegido() : k === 'altSel' ? altBug() : sim[k]) + +v);
      simUI(true); simTick(true);
    });
    simBar.addEventListener('input', e => {
      const k = e.target.dataset.k; if (/^s(motor|viento|tono)$/.test(k)) return CV().motor?.pon(k.slice(1), +e.target.value);
      if (!sim || (k !== 'turb' && k !== 'tau')) return;
      sim[k] = +e.target.value || (k === 'tau' ? 4 : 0); turbTxt();
    });
    simBar.addEventListener('change', e => {
      if (e.target.classList.contains('avmasa') && sim) { CV().aeronaves.ponMasa(+e.target.value); return fichaUI(); }
      const k = e.target.dataset.k; if (!k || !sim) return;
      if (/^s(motor|viento|tono)$/.test(k)) return;      // (ya lo ha hecho «input»)
      if (k === 'uvel') return CV().uv.pon(e.target.value);
      if (k === 'ia') return CV().angel?.ponIA(e.target.value);
      if (k === 'grafica') { CV().grafica?.pon(e.target.value); return simUI(true); }
      if (k === 'esp3d') return CV().espacios3d?.pon(e.target.value);
      if (k === 'estela') return CV().buitres3d?.ponEstela(e.target.value);
      if (k === 'bdens') return CV().buitres3d?.ponDens(e.target.value);
      if (k === 'buitres') { CV().buitres3d?.pon(e.target.value); return simUI(true); }
      if (k === 'nubes') return CV().nubes?.pon(e.target.value);
      if (k === 'traf') { CV().trafSim?.pon(e.target.value); return simUI(true); }
      if (k === 'comb') { ponComb(+e.target.value); return simUI(true); }
      if (k === 'manga3d') return CV().manga3d?.pon(e.target.checked);
      if (k === 'trafetq') return CV().trafSim?.ponEtq(e.target.checked);
      if (k === 'viento') { sim.viento = e.target.value; guardaViento(); }
      else if (k === 'avion') { CV().aeronaves.elige(e.target.value); fichaUI(); }
      else if (k === 'turb') { sim.turb = +e.target.value || 0; localStorage.setItem('pistalibre-sim-turbp', String(sim.turb)); }
      else if (k === 'tau') { sim.tau = +e.target.value || 4; localStorage.setItem('pistalibre-sim-turbt', String(sim.tau)); }
      else if (k === 'altModo') { sim.altModo = e.target.value; localStorage.setItem('pistalibre-sim-alt', sim.altModo); }
      else if (k === 'ms') { const t = new Date(e.target.value).getTime(); if (Number.isFinite(t)) { sim.ms = t; localStorage.setItem(HSIM, String(t)); } }
      else {
        const v = +e.target.value; if (e.target.value === '' || !Number.isFinite(v)) return simUI(true);
        if (k === 'x') sim.x = v; else pon(k, k === 'gs' ? CV().uv.de(v) : v);
      }
      simUI(true); simTick(true); CV().cuando?.revisa();
    });
  }
  simUI(true); fichaUI();
  simId = setInterval(() => simTick(), 1000);
  CV().simwin?.abre(simBar);
  simTick(true);
  CV().toast('Simulador: arrastra el avión a donde quieras y dale velocidad, altitud, rumbo, hora y viento. La app se comporta como con el GPS.');
}
// la ficha del avión elegido (con su polar) en los ajustes del simulador
function fichaUI() {
  if (!simBar) return;
  const A = CV().aeronaves, sel = simBar.querySelector('select[data-k="avion"]'); if (sel) sel.value = A.actual.id;
  const c = simBar.querySelector('.savfc'); if (c) { c.innerHTML = A.fichaHtml(); if (!c._matr) { c._matr = true; c.addEventListener('change', e => { if (e.target.matches('.avmatr')) { e.stopPropagation(); const x = A.ponMatricula(e.target.value); CV().toast(x ? `Matrícula ${x}: así sales por la radio.` : 'Matrícula quitada.', 3500); fichaUI(); } }); } }
}
const turbTxt = () => {
  const pc = sim.turb || 0;
  simBar.querySelector('.sturbv').textContent = pc ? `${pc} % · ${pc <= 30 ? 'ligera' : pc <= 65 ? 'moderada' : 'fuerte'}` : 'ninguna';
  simBar.querySelector('.sturbt').textContent = `${sim.tau} s`;
};
const guardaViento = () => localStorage.setItem('pistalibre-sim-viento', JSON.stringify({m: sim.viento, d: sim.wdir, k: sim.wkt}));
const dosD = n => String(n).padStart(2, '0');
const localInput = ms => { const d = new Date(ms); return `${d.getFullYear()}-${dosD(d.getMonth() + 1)}-${dosD(d.getDate())}T${dosD(d.getHours())}:${dosD(d.getMinutes())}`; };
// el viento del momento: ninguno, el que pongas o el previsto en ese sitio, a esa altitud y a la hora simulada
function simViento() {
  if (sim.viento === 'manual') return {dir: sim.wdir, kt: sim.wkt};
  if (sim.viento === 'real') return CV().vientos?.punto?.(sim.lat, sim.lon, sim.ms, sim.alt) || null;
  return null;
}
function simUI(todo) {
  if (!simBar || !sim) return;
  for (const i of simBar.querySelectorAll('input[data-k]')) {
    if (document.activeElement === i || i.type === 'checkbox') continue;
    if (i.dataset.k === 'comb') { i.value = Math.round(sim.mot?.comb ?? 60); continue; }
    if (i.dataset.k === 'traf') { i.value = CV().trafSim?.n ?? 0; continue; }
    if (i.dataset.k === 'ms') { if (todo || !i.value || Math.abs(new Date(i.value).getTime() - sim.ms) > 90e3) i.value = localInput(sim.ms); }
    else if (i.dataset.k === 'altSel') i.value = Math.round(altBug());
    else if (i.dataset.k === 'gs') i.value = CV().uv.v(gsBug());
    else if (i.dataset.k === 'vsSel') i.value = vsElegido();
    else if (i.dataset.k === 'masa') continue;
    else if (/^s(motor|viento|tono)$/.test(i.dataset.k)) i.value = CV().motor?.st[i.dataset.k.slice(1)] ?? 50;
    else i.value = sim[i.dataset.k];
  }
  simBar.querySelector('select[data-k="x"]').value = String(sim.x);
  CV().angel?.marcaIA?.(); simBar.querySelector('select[data-k="uvel"]').value = CV().uv.id; simBar.querySelector('.uvel').textContent = CV().uv.u;
  { const q = CV().grafica; if (q) { simBar.querySelector('select[data-k="grafica"]').value = q.modo; simBar.querySelector('.sgraf').textContent = q.texto(); } }
  simBar.querySelector('select[data-k="esp3d"]').value = CV().espacios3d?.modo || 'no';
  { const b = CV().buitres3d; if (b) { simBar.querySelector('select[data-k="buitres"]').value = b.modo; simBar.querySelector('.sbuit').textContent = b.texto(); simBar.querySelector('select[data-k="estela"]').value = String(b.estela); { const r = simBar.querySelector('input[data-k="bdens"]'); if (document.activeElement !== r) r.value = b.dens; } } }
  simBar.querySelector('select[data-k="nubes"]').value = CV().nubes?.modo || 'no'; simBar.querySelector('.snubt').textContent = CV().nubes?.texto() || '';
  simBar.querySelector('input[data-k="manga3d"]').checked = !!CV().manga3d?.on;
  simBar.querySelector('input[data-k="trafetq"]').checked = !!CV().trafSim?.etiquetas;
  simBar.querySelector('select[data-k="viento"]').value = sim.viento;
  turbTxt();
  simBar.querySelector('select[data-k="altModo"]').value = sim.altModo;
  simBar.querySelector('.salt').classList.toggle('ruta', sim.altModo === 'ruta');
  simBar.querySelector('.swman').hidden = sim.viento !== 'manual';
  const w = sim.w, gnd = sim.gnd;
  simBar.querySelector('.swinfo').textContent = sim.viento === 'no' ? '' : sim.viento === 'real' && !w ? 'Viento previsto: cargando (o sin previsión para esa hora): de momento, sin viento.'
    : w ? `Viento ${String(w.dir).padStart(3, '0')}°/${w.kt} kt${gnd ? ` → TRK ${String(Math.round(gnd.trk) % 360).padStart(3, '0')}°, GS ${CV().uv.txt(gnd.gs)}${Math.abs(gnd.wca) >= 1 ? `, deriva ${Math.abs(Math.round(gnd.wca))}° a la ${gnd.wca > 0 ? 'dcha.' : 'izda.'}` : ''}` : ''}` : '';
  const ap = simBar.querySelector('[data-s="ap"]'); ap.setAttribute('aria-pressed', String(sim.ap)); ap.disabled = rAct == null && !sim.ap;
  ap.title = rAct == null ? 'Activa la ruta para que el piloto automático la siga' : 'Pone rumbo al punto al que vas de la ruta activada, corrigiendo la deriva';
  simBar.querySelector('[data-s="puntos"]').setAttribute('aria-pressed', String(conPuntos())); simBar.querySelector('[data-s="misradios"]').setAttribute('aria-pressed', String(localStorage.getItem(MISR) !== '0'));
  simBar.querySelector('[data-s="pausa"]').textContent = sim.pausa ? '▶ Seguir' : '⏸ Pausa';
  simBar.querySelector('[data-s="relojes"]')?.setAttribute('aria-pressed', String(!!CV().relojes?.on));
  simBar.querySelector('[data-s="vista"]')?.setAttribute('aria-pressed', String(!!CV().vista?.on));
  const pl = simBar.classList.contains('plegado'), tm = simBar.querySelector('.tmin');
  tm.textContent = pl ? 'Mostrar ▴' : 'Minimizar ▾'; tm.setAttribute('aria-expanded', String(!pl));
}
// ---------- el vuelo simulado ----------
// Cada segundo (cada 0,2 s con el mando) el tiempo simulado avanza en pasos cortos (de 0,2 s como mucho, también a ×20).
// En cada paso: el guiado (piloto automático con su circuito de aterrizaje, o el mando), los gases, la trayectoria y la
// física del avión elegido (aeronaves.js): al picar gana velocidad, al subir la pierde, y los gases y los flaps cuentan.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function simTick(soloPinta) {
  if (!sim || watch !== 'sim' || sim.drag) { if (!sim && mandoId) { clearInterval(mandoId); mandoId = null; } return; }
  const now = Date.now(), dt = soloPinta || sim.pausa ? 0 : Math.min(5, (now - sim.t) / 1000) * sim.x;
  if (!soloPinta || sim.pausa) sim.t = now;   // un repintado (al tocar un botón) no se come el tiempo que ha pasado
  const w = sim.w = simViento();
  const alt0 = sim.alt, trk0 = sim.trk, ban0 = sim.bank || 0, gam0 = sim.gam || 0;
  for (let r = dt; r > 1e-6 && sim && !sim.pausa;) { const h = Math.min(0.2, r); r -= h; paso(h, w); }
  if (!sim) return;
  // régimen vertical y ritmo de viraje (para los relojes): en tiempo simulado
  // lo que harían los mandos (para la miniatura del piloto automático): la palanca a un lado mientras alabea, y atrás para
  // levantar la trayectoria o sostener el viraje
  if (dt) sim.pal = {x: clamp(((sim.bank || 0) - ban0) / dt / rad(8), -1, 1), y: clamp((sim.gam - gam0) / dt / rad(1.6) + (1 / Math.cos(sim.bank || 0) - 1) * 4, -1, 1)};
  if (dt) { sim.vsi = (sim.alt - alt0) / dt * 60; sim.rot = (((sim.trk - trk0 + 540) % 360) - 180) / dt; }
  motorTic(dt);
  if (sim.uiPend) { sim.uiPend = false; simUI(); }
  const g = sobreSuelo(w);
  sim.gnd = w ? {gs: g.gs, trk: g.trk, wca: ((sim.trk - g.trk + 540) % 360) - 180} : null;
  pintaCircuito();
  onPos({timestamp: now, coords: {latitude: sim.lat, longitude: sim.lon, altitude: sim.alt / 3.28084, accuracy: 5,
    speed: g.gs / 1.94384, heading: g.gs > 0.5 ? g.trk : null}});
  if (soloPinta === undefined || dt) simUI();
  const est = CV().simEstado();
  // un paso nuevo para el movimiento suave (los repintados sin avanzar, solo si cambia algo)
  if (est) {
    const u = snaps[snaps.length - 1];
    if (!u || dt || sim.pausa || u.lat !== est.lat || u.lon !== est.lon || u.alt !== est.alt || u.hdg !== est.hdg) {
      if (u && !dt && !sim.pausa && (u.lat !== est.lat || u.lon !== est.lon)) snaps = [];   // lo han movido a mano: sin animar el salto
      snaps.push({...est, t: Date.now()}); if (snaps.length > 6) snaps.shift();
    }
  }
  if (!CV().enFondo) { CV().relojes?.tick(est); CV().vista?.tick(est); CV().simwin?.tick(est, sim); }   // (en el modo mapa, el simulador espera en pausa sin gastar gráfica)
}
// el motor: revoluciones, consumo, combustible que queda, y temperatura y presión de aceite y agua (estas, aproximadas: van a su sitio poco
// a poco). Avisa si se pasa de vueltas más de 5 minutos, si queda poco combustible y si se para
function motorTic(dt) {
  const A = CV().aeronaves, R = A.actual.rpm, m = sim.mot = sim.mot || {rpm: 0, lh: 0, comb: Math.max(1, Math.min(A.actual.combustible, +(localStorage.getItem('pistalibre-sim-comb') || 60))), ta: 92, tw: 85, pa: 4, pasado: 0};
  A.sinMotor = m.comb <= 0; const o = A.motorDe(sim.pot || 0, sim.gs, sim.alt), k = m.rpm ? 1 - Math.exp(-dt / 0.7) : 1;
  m.rpm += (o.rpm - m.rpm) * k; m.lh += (o.lh - m.lh) * k; const antes = m.comb; m.comb = Math.max(0, m.comb - m.lh * dt / 3600);
  const P = Math.min(1, m.lh / R.lhMax), aire = Math.min(1, A.ias(sim.gs, sim.alt) / 90);
  m.ta += (78 + 42 * P + 8 * (1 - aire) - m.ta) * (1 - Math.exp(-dt / 90)); m.tw += (72 + 34 * P + 8 * (1 - aire) - m.tw) * (1 - Math.exp(-dt / 50)); m.pa = m.rpm < 200 ? 0 : Math.min(5, 1.3 + 3.1 * Math.min(1, m.rpm / 4800) - (m.ta - 95) * 0.012);
  m.pasado = m.rpm > R.continuo + 20 ? m.pasado + dt : 0;
  if (m.pasado > 300 && !m.dichoV) { m.dichoV = true; decir('Motor pasado de vueltas. Baja gases.'); CV().toast(`Llevas más de 5 minutos por encima de ${R.continuo} rpm: baja gases.`, 5000); } if (!m.pasado) m.dichoV = false;
  if (antes > 12 && m.comb <= 12) { decir('Queda poco combustible.'); CV().toast(`Quedan 12 L: ${Math.round(12 / Math.max(5, m.lh) * 60)} min con este consumo.`, 6000); }
  if (antes > 0 && !m.comb) { decir('Motor parado. Sin combustible.'); CV().toast('Sin combustible: motor parado. Mejor planeo y busca campo. Para repostar, ⚙ Ajustes → COMBUSTIBLE.', 9000); }
}
// velocidad sobre el suelo = la del avión (por su proa) + el viento (en tierra, el viento no lo arrastra)
function sobreSuelo(w) {
  const aire = w && !sim.suelo && sim.gs > 0;
  const wu = aire ? -w.kt * Math.sin(rad(w.dir)) : 0, wv = aire ? -w.kt * Math.cos(rad(w.dir)) : 0;
  const gu = sim.gs * Math.sin(rad(sim.trk)) + wu, gv = sim.gs * Math.cos(rad(sim.trk)) + wv;
  const gs = Math.hypot(gu, gv);
  return {gs, trk: gs > 0.5 ? (deg(Math.atan2(gu, gv)) + 360) % 360 : sim.trk};
}
const avanza = (h, w) => { const g = sobreSuelo(w); if (g.gs > 0.01) Object.assign(sim, mueve(sim, g.trk, g.gs * h / 3600)); };
// el rumbo de proa para seguir una derrota con el viento que hay
const proaPara = (trk, w) => { const c = w && sim.gs > 0 ? w.kt * Math.sin(rad(w.dir - trk)) / sim.gs : 0; return (trk + deg(Math.asin(clamp(c, -1, 1))) + 360) % 360; };
// la altitud del suelo bajo el avión (ft): la del campo si estás encima de uno; si no, el relieve de la vista 3D o el
// de la ruta (si se conocen)
function campoCerca(p, d = 1.2) {
  const pts = CV().ruta?.pts || [], dest = pts.at(-1);
  if (dest && nm(p, dest) < d) return dest;
  let b = null, bd = d;
  for (const a of CV().all || []) { if (Math.abs(a.lat - p.lat) > 0.05 || Math.abs(a.lon - p.lon) > 0.07) continue; const x = nm(p, a); if (x < bd) { bd = x; b = a; } }
  return b;
}
CV().campoCerca = campoCerca;
const elevFt = a => a?.elev != null ? a.elev * 3.28084 : 0;
// ¿despegando, en el circuito o aterrizando? El campo que tienes a menos de 5 NM si vas a menos de 1500 ft sobre él (o el del circuito
// del piloto automático); si no, null
function faseCampo(p, alt) {
  if (sim?.apr) return {campo: sim.apr.to, agl: alt - elevFt(sim.apr.to), aterriza: true};
  if (alt == null) return null;
  const c = campoCerca(p, 5); if (!c || c.elev == null) return null;
  const agl = alt - elevFt(c); return agl < 1500 ? {campo: c, agl, aterriza: false} : null;
}
CV().faseCampo = faseCampo;
function sueloBajo() {
  const c = campoCerca(sim); if (c) return {ft: elevFt(c), campo: c};
  const v = CV().vista?.alto?.(sim.lat, sim.lon);
  return {ft: v != null ? v * 3.28084 : sim.sueloAqui ?? 0, campo: null};
}
// que el avión (en el aire) nunca empiece ni quede puesto por debajo del terreno: al arrancar el simulador o al moverlo
// a mano, al menos 1000 ft sobre el campo o el relieve de ese sitio (si no, la física lo daba por aterrizado o
// estrellado y el simulador se quedaba parado)
function sobreElSuelo(avisa) {
  if (!sim || sim.suelo) return;
  // el suelo: el del campo o el de la vista 3D, y también el relieve del perfil de la ruta si estás cerca de ella
  let g = sueloBajo().ft;
  const P = CV().perfil?.ruta?.(), cl = Math.cos(rad(sim.lat));
  if (P?.s?.length) { let b = null, bd = Infinity; for (const q of P.s) { const d = Math.hypot(q.lat - sim.lat, (q.lon - sim.lon) * cl) * 60; if (d < bd) { bd = d; b = q; } } if (b?.t != null && bd < 3) g = Math.max(g, b.t); }
  const min = Math.ceil((g + 1000) / 100) * 100;
  if (sim.alt >= g + 300) return;
  sim.alt = min; sim.gam = 0;
  if (sim.altSel == null || sim.altSel < min) sim.altSel = min;   // (si habías pedido más, se queda lo tuyo)
  if (avisa) CV().toast(`Simulador: ahí el suelo está a ${Math.round(g / 10) * 10} ft; pongo el avión a ${min} ft.`);
}
function paso(h, w) {
  const A = CV().aeronaves, F = A.actual, pts = CV().ruta?.pts || [];
  sim.ms += h * 1000;
  if (sim.suelo) return rueda(h, w, A, F);
  if (sim.man) { manual(h, A); avanza(h, w); if (sim.tyd) guiaTyd(w, A, F); return tierra(A); }
  const v = A.ias(sim.gs, sim.alt);
  let trkObj = null, rotMax = null, vsCmd = null, vObj = sim.vsel, flapObj = 0, senda = false, gases = null;
  // piloto automático: hacia el punto al que vas de la ruta; en el último tramo, el circuito de aterrizaje
  if (sim.ap && sim.tyd) {
    const g = guiaTyd(w, A, F);
    if (g.c) { ({trk: trkObj, rot: rotMax, vs: vsCmd, v: vObj, flap: flapObj, senda, gases} = g.c); if (g.c.altT != null) sim.altSel = Math.round(g.c.altT / 10) * 10; }
    else { trkObj = g.trk; sim.altModo = 'fija'; if (g.alt) sim.altSel = g.alt; if (!sim.velMan) vObj = F.crucero; }
  } else if (sim.ap) {
    if (rAct == null || pts.length < 2) { sim.ap = false; sim.apr = null; sim.uiPend = true; }
    else {
      // recién despegado: recto por el eje de la pista hasta 400 ft, y luego a la ruta (o al circuito)
      if (sim.sale && sim.alt > sim.sale.alt) { if (sim.sale.id !== (sim.sale.hecho = pts[Math.max(0, rAct + 1)]?.id)) sim.sale = null; }
      const recto = sim.sale && !sim.sale.hecho;
      const to = pts[Math.max(0, rAct + 1)], ga = !recto && !sim.apr ? guiaArco(sim) : null, rp = !recto && !ga ? haciaPunto() : null, c = !recto && !ga && !rp && rAct >= pts.length - 2 ? circuito(to, w, A, F) : null;
      if (recto) { trkObj = sim.sale.trk; sim.altSel = Math.max(sim.altSel ?? 0, Math.ceil((sim.sale.alt + 600) / 100) * 100); }
      else if (c) { ({trk: trkObj, rot: rotMax, vs: vsCmd, v: vObj, flap: flapObj, senda, gases} = c); if (c.altT != null) sim.altSel = Math.round(c.altT / 10) * 10; }
      else {
        trkObj = ga?.trk ?? rp?.trk ?? guiaAhora(sim)?.trk ?? brg(sim, to); if (ga) rotMax = ga.rot;
        if (rp?.alt != null) { vsCmd = clamp((rp.alt - sim.alt) * 5, -700, 700); sim.altSel = rp.alt; }
        if (!sim.velMan) { const R = CV().ruta, dA = (sim.altSel ?? sim.alt) - sim.alt; vObj = dA > 300 ? R.climbKt() : dA < -300 ? R.descKt() : R.kt(); if (rp?.v) vObj = Math.min(vObj, rp.v); }
      }
    }
  }
  if (!sim.ap && !sim.tyd) sim.apr = sim.sale = sim.rep = sim.salP = null;
  if (trkObj != null) sim.sel = proaPara(trkObj, w);
  sim.trkObj = trkObj; if (vsCmd == null) vsCmd = vsAltitud(pts);
  // terreno por delante (se mira una vez por segundo simulado; con el piloto automático)
  if (!sim.ap) sim.esq = null; else if ((sim.esqT = (sim.esqT || 0) + h) >= 1) { sim.esqT = 0; esquiva(pts, w, A, F); }
  const esq = sim.ap ? sim.esq : null;
  if (esq) { if (sim.alt < esq.min - 60) { vsCmd = clamp((esq.min - sim.alt) * 5, 0, 2000); vObj = F.vy; sim.subeVy = true; flapObj = 0; } else vsCmd = clamp((esq.min - sim.alt) * 4, -400, 300); if (esq.vueltas) { sim.sel = n360(sim.trk + (esq.dcha ? 80 : -80)); rotMax = 3; } }
  sim.vsCmd = vsCmd;
  // subiendo más de 300 ft, a la velocidad de mejor subida (Vy) o poco más, no a la de crucero; recién despegado, a Vy
  const subir = Math.max(esq ? esq.min - sim.alt : -1e9, (sim.altSel ?? sim.alt) - sim.alt);
  sim.vBug = vObj;   // el bug: la elegida (la del circuito o la de la ruta), sin el límite de la subida a Vy
  if (!sim.apr && subir > 300) vObj = Math.min(vObj, sim.subeVy ? F.vy : Math.max(F.vy + 5, Math.min(vObj, CV().ruta?.climbKt?.() || F.vy + 5)));
  if (sim.subeVy && subir < 100) sim.subeVy = false;
  if (A.sinMotor && !sim.apr) vObj = A.mejorPlaneo();   // sin motor, a la de mejor planeo
  vObj = clamp(vObj, Math.ceil(A.vs(sim.flap) * 1.3), F.vne - 5); sim.vObj = vObj;
  // recién despegado (o al irse al aire): los flaps del despegue no se tocan hasta tener altura y velocidad, mande quien mande
  if (sim.depF) {
    if (sim.alt >= sim.depF.alt + 300 && v >= F.vx + 4) { sim.depF = null; if (flapObj < sim.flap) decir('Flaps arriba.'); } else flapObj = Math.max(flapObj, sim.depF.n);
  }
  if (flapObj !== sim.flap) muevaFlaps(flapObj, v, F, h);
  // gases y trayectoria (como un piloto automático con gases automáticos: los gases llevan la energía y el morro la
  // reparte entre altura y velocidad; si no hay potencia para subir a esa velocidad, sube menos)
  const m = A.masa(), W = m * A.G, V = Math.max(10, sim.gs * A.KT);
  const n = 1 / Math.cos(sim.bank || 0), D = A.resistencia(v, sim.flap, n);
  let gc = Math.asin(clamp(vsCmd * 0.00508 / V, -0.3, 0.3));
  const vdc = clamp(0.12 * (A.tas(vObj, sim.alt) - sim.gs) * A.KT, -0.6, 0.6);
  const potC = gases ?? A.gasesPara(D + W * Math.sin(gc) + m * vdc, sim.gs, sim.alt);
  sim.pot += clamp(potC - sim.pot, -0.35 * h, 0.35 * h);
  const T = A.traccion(sim.pot, sim.gs, sim.alt), gE = Math.asin(clamp((T - D - m * vdc) / W, -1, 1));
  // sin más potencia: sube menos (pero no baja para ganar velocidad); a ralentí: baja menos (no se embala)
  // (a Vy o más rápido, la altitud manda: sube con lo que sobra manteniendo la velocidad que lleva)
  const gE0 = Math.asin(clamp((T - D) / W, -1, 1));
  if (!senda && sim.pot > 0.995 && gc > gE) gc = Math.max(gE, Math.min(gc, v >= F.vy ? Math.max(0, gE0) : 0));
  if (!senda && sim.pot < 0.005 && gc < gE && vdc < 0) gc = Math.min(gE, Math.max(gc, 0));
  if (v < A.vs(sim.flap, n) * 1.15) gc = Math.min(gc, Math.asin(clamp((T - D - m * 0.6) / W, -1, 1)));   // nunca a la pérdida
  if (A.sinMotor) gc = clamp(gE, -0.35, 0.1);   // sin motor manda la velocidad: el morro la mantiene, y se baja lo que haga falta
  sim.gam += clamp(gc - sim.gam, -rad(2.5) * h, rad(2.5) * h);
  // viraje hacia el rumbo elegido: en ruta, el viraje estándar (3°/s); en el circuito, con 25° de alabeo
  const lim = rotMax ?? 3;
  const dif = ((sim.sel - sim.trk + 540) % 360) - 180, giro = clamp(dif, -lim * h, lim * h);
  sim.trk = (sim.trk + giro + 360) % 360;
  sim.bank += clamp(Math.atan(V * rad(h ? giro / h : 0) / A.G) - (sim.bank || 0), -rad(15) * h, rad(15) * h);
  fisica(h, A); avanza(h, w); tierra(A);
}
// la física: velocidad por la energía, y altitud por la trayectoria
function fisica(h, A) {
  const r = A.acelera({tas: sim.gs, alt: sim.alt, pot: sim.pot, flap: sim.flap, gam: sim.gam, bank: sim.bank}, h);
  sim.acel = r.dv * A.KT;
  sim.gs = Math.max(15, sim.gs + r.dv * h);   // (en el aire, nunca parado del todo)
  sim.alt += sim.gs * A.KT * Math.sin(sim.gam) * h / 0.3048;
  const v = A.ias(sim.gs, sim.alt), n = 1 / Math.cos(sim.bank || 0);
  const perd = v < A.vs(sim.flap, n);
  if (perd && !sim.perdida) { decir('Pérdida. Pérdida.'); CV().toast('⚠ Pérdida: baja el morro (mando hacia arriba) y da gases.'); }
  sim.perdida = perd; sim.aviso = !perd && v < A.vs(sim.flap, n) * 1.1;
}
// flaps: de uno en uno, cada 3 s, y sin pasar de su velocidad máxima
function muevaFlaps(obj, v, F, h) {
  sim.flapT = (sim.flapT || 0) + h; if (sim.flapT < 3) return;
  const sig = sim.flap + Math.sign(obj - sim.flap);
  if (sig > sim.flap && v > F.flaps[sig].vfe) return;
  sim.flap = sig; sim.flapT = 0; sim.uiPend = true;
}
// la altitud a llevar: la elegida, o la planificada de la ruta en el punto más cercano por delante; da el régimen vertical
function vsAltitud(pts) {
  if (sim.altModo === 'ruta') {
    const a = pts.length >= 2 ? CV().perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct ?? 0)) : null;
    if (a) {
      let alt = a.sube ? a.techo : a.alt;   // subiendo, directo a la del tramo (al menos con el régimen que pide la línea)
      // nunca por debajo de 500 ft sobre el relieve de las próximas 5 NM: si la línea planificada se mete en el monte, sube antes
      const min = a.suelo != null ? Math.ceil((a.suelo + 500) / 100) * 100 : -Infinity;
      sim.altMin = min > alt + 50 ? min : null;
      if (min > alt + 50) {
        alt = min;
        // cerca de un campo y bajo (despegue, circuito, aterrizaje) lo normal es tener el suelo cerca: solo se avisa si de verdad hay un monte delante
        if (sim.ap || faseCampo(sim, sim.alt) && !CV().perfil.terrenoAviso(sim, sim.alt, rAct ?? 0, true)) sim.terr = null;   // (con el piloto automático lo dice «esquiva»)
        else if (!sim.terr || sim.terr < min - 100) { sim.terr = min; CV().toast(`Simulador: la ruta pasa demasiado cerca del relieve; subo a ${min} ft (500 ft sobre el terreno).`); decir(`Terreno. Subo a ${min} pies.`); }
      } else if (min < alt) sim.terr = null;
      sim.altSel = Math.round(alt / 10) * 10;
      const v = Math.max(40, sim.gnd?.gs ?? sim.gs);
      sim.vsTerr = Math.min(2500, Math.max(0, ...(a.delante || []).map(([d, t]) => (t + 500 - sim.alt) / (Math.max(0.2, d) / v * 60))));
      sim.sueloAqui = a.delante?.[0]?.[1] ?? null;
      sim.vsLinea = Math.min(3000, Math.max(0, a.pend) * v / 60 + Math.max(0, a.alt - sim.alt) * 2);
    }
  }
  if (sim.altSel == null) sim.altSel = sim.alt;
  const dA = sim.altSel - sim.alt, sube = dA > 0, R = CV().ruta;
  const terr = sim.altModo === 'ruta' && sube ? Math.max(sim.vsTerr || 0, sim.vsLinea || 0) : 0;
  const lim = sim.subeVy && sube ? 2000 : Math.max(sim.vsSel ?? ((sube ? R?.climbFpm?.() : R?.descFpm?.()) || 500), terr);   // recién despegado: a todo gas
  return clamp(dA * 5, -lim, lim);
}
// El piloto automático no se come el monte, y lo pasa volando: mira el relieve 4 NM por delante; si hace falta más altitud, gases a fondo y a la
// velocidad de mejor subida (Vy); y si ni así llega a pasarlo, sube dando vueltas, hacia el lado del terreno más bajo, hasta que sí
function esquiva(pts, w, A, F) {
  if (sim.apr || sim.sale && !sim.sale.hecho) { sim.esq = null; return null; }
  const V = CV().vista?.alto, g = sobreSuelo(w), L = [], alto = (p) => { const m = V?.(p.lat, p.lon); return m == null ? null : m * 3.28084; };
  if (V) for (let d = 0.2; d <= 4; d += 0.2) { const t = alto(mueve(sim, sim.trkObj ?? g.trk, d)); if (t != null) L.push([d, t]); }
  if (rAct != null && pts.length >= 2 && !sim.esq?.vueltas) for (const [d, t] of CV().perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct))?.delante || []) if (d <= 4) L.push([Math.max(0.1, d), t]);
  if (!L.length || faseCampo(sim, sim.alt) && !CV().perfil?.terrenoAviso?.(sim, sim.alt, Math.max(0, rAct ?? 0), true)) { if (!sim.esq?.vueltas) { sim.esq = null; return null; } }
  const roc = Math.max(150, A.caida(F.vy, 0, 1, sim.alt) * 0.8), grad = roc / Math.max(40, sim.gnd?.gs ?? sim.gs) * 60, falta = m => L.some(([d, t]) => t + m > sim.alt + d * grad);
  const min = Math.ceil((Math.max(...L.map(x => x[1])) + 500) / 100) * 100, e = sim.esq;
  if (e?.vueltas) {   // subiendo en espiral: hasta que, a lo que sube, pase por encima con margen
    e.min = Math.max(e.min, min); if (sim.alt >= e.min - 150 || Date.now() - e.t > 2000 && !e.L.some(([d, t]) => t + 350 > sim.alt + d * grad)) { decir('Ya paso. Sigo la ruta.'); sim.esq = {min: e.min, t: Date.now()}; return sim.esq; }
    return e;
  }
  // arriba ya: se queda a esa altitud mientras el monte siga cerca; cuando la de la ruta (o la elegida) vuelve a valer, se sigue con ella
  const meta = sim.altModo === 'ruta' ? altRutaMeta() ?? sim.altSel ?? sim.alt : sim.altSel ?? sim.alt;
  if (min <= meta + 60 && !falta(100)) { sim.esq = null; return null; }
  if (falta(e ? 40 : 200)) {
    const lado = [-1, 1].map(k => Math.max(...[0.5, 1, 1.5].map(d => alto(mueve(sim, sim.trk + 90 * k, d)) ?? 0))), dcha = lado[1] <= lado[0];
    decir(`Terreno. Subo en viraje a ${min} pies.`); CV().toast(`Simulador: el terreno sube más de lo que puede subir el avión. Subo dando vueltas a la ${dcha ? 'derecha' : 'izquierda'} hasta ${min.toLocaleString('es-ES')} ft y sigo.`, 6000);
    return sim.esq = {vueltas: true, dcha, min, L, t: Date.now()};
  }
  { if (!e || min > e.min + 290) { decir(`Terreno. Subo a ${min} pies.`); CV().toast(`Simulador: terreno por delante. Subo a ${min.toLocaleString('es-ES')} ft (500 ft por encima).`, 4500); } return sim.esq = {min, t: Date.now()}; }
}
// ---------- mando manual ----------
// El mando mueve el timón de profundidad, y en un avión eso es elegir la velocidad: con él centrado, el avión vuelve
// a la velocidad a la que está compensado (la de cuando abriste el mando, o la que pongas con el compensador); hacia delante, pica y
// acelera (hasta un 40 % más); hacia atrás, encabrita y frena (y, si te pasas, entra en pérdida y el morro cae solo).
// Con los gases decides si esa velocidad es subiendo, en llano o bajando, como en el avión de verdad. A los lados,
// alabeo hasta 30°: en viraje, la resistencia sube y, con los mismos gases, bajas un poco.
function manual(h, A) {
  const v = A.ias(sim.gs, sim.alt), {x, y} = sim.man, m = A.masa();
  sim.bank = (sim.bank || 0) + clamp(rad(x * 30) - (sim.bank || 0), -rad(20) * h, rad(20) * h);
  const n = 1 / Math.cos(sim.bank), vsN = A.vs(sim.flap, n);
  const vt = vComp(A);
  const vc = vt * (y >= 0 ? 1 + 0.4 * y : 1 + 0.6 * y);
  const T = A.traccion(sim.pot, sim.gs, sim.alt), D = A.resistencia(v, sim.flap, n);
  // la trayectoria que lleva a esa velocidad en unos 6 s (con lo que sobra o falta de tracción)
  let gc = Math.asin(clamp(((T - D) / m - clamp((A.tas(vc, sim.alt) - sim.gs) * A.KT / 6, -2.5, 2.5)) / A.G, -0.45, 0.45));
  if (v < vsN) sim.cae = true; else if (v > vsN * 1.08 && vc > vsN) sim.cae = false;
  if (sim.cae) gc = Math.min(gc, -rad(14));                                  // en pérdida, el morro cae
  sim.gam += clamp(gc - sim.gam, -rad(6) * h, rad(6) * h);
  const V = Math.max(10, sim.gs * A.KT);
  sim.trk = (sim.trk + deg(A.G * Math.tan(sim.bank) / V) * h + 360) % 360;
  sim.sel = n360(sim.trk);
  fisica(h, A);
}
// tocar el suelo: en un campo, con poca velocidad vertical, es una toma; en otro sitio, un choque
function tierra(A) {
  const s = sueloBajo(); if (sim.alt > s.ft) return;
  const vs = sim.gs * A.KT * Math.sin(sim.gam) / 0.00508;
  if (s.campo && vs > -900 && A.ias(sim.gs, sim.alt) < A.actual.vno) {
    Object.assign(sim, {perdida: false, aviso: false, pista: sim.apr?.rw || (sim.tyd ? sim.pista : null), alt: s.ft, gam: 0, suelo: true, rodando: s.campo, bank: 0, despega: false});
    if (sim.ap && sim.apr) sim.sel = sim.trk = sim.apr.rw.hdg % 360;
    const dura = vs < -500 ? ' (dura)' : '';
    if (sim.tyd) tomaTyd(s.campo, vs, A);
    else { decir(`Toma${dura ? ' dura' : ''}.`); CV().toast(`Simulador: toma en ${pname(s.campo)}${dura}, ${Math.round(-vs)} ft/min.`); }
  } else {
    // sin saltos de altitud: sale del suelo volando, a todo gas y a Vy, siguiendo la ladera si sube más que él, hasta 1000 ft por encima
    if (sim.rescate) { sim.alt = s.ft; sim.gam = Math.max(sim.gam, rad(3)); if (Date.now() - sim.rescate < 20e3) return; }
    sim.rescate = Date.now();
    const sobre = Math.ceil((s.ft + 1000) / 100) * 100; Object.assign(sim, {alt: s.ft, gam: rad(5), bank: 0, pot: 1, flap: 0, subeVy: true, gs: Math.max(sim.gs, A.tas(A.actual.vy, s.ft))});
    if ((sim.altSel ?? 0) < sobre) { sim.altSel = sobre; sim.altModo = 'fija'; }   // (si no, volvía a chocar)
    decir('Impacto con el terreno.'); CV().toast(`💥 Simulador: has chocado con el terreno (ahí está a ${Math.round(s.ft / 10) * 10} ft). Sigues en vuelo, a todo gas y subiendo a ${sobre.toLocaleString('es-ES')} ft: para pasar las montañas, sube antes la altitud elegida (ALT).`);
  }
  sim.uiPend = true;
}
// en tierra: carrera de despegue (todo gas, rota a la Vr) o frenada tras la toma hasta parar
// los flaps del despegue: el primer punto; con más de 16 nudos de viento, sin flaps (lista de comprobación del A-32)
const flapDesp = () => (simViento()?.kt ?? 0) > (CV().aeronaves.actual.flapsViento ?? 99) ? 0 : 1;
function rueda(h, w, A, F) {
  const head = w ? w.kt * Math.cos(rad(w.dir - sim.trk)) : 0, va = Math.max(0, sim.gs + head), m = A.masa(), W = m * A.G;
  // toma y despegue: unos segundos rodando con la pista de sobra, y a volar otra vez
  if (sim.tyd?.rueda > 0 && !sim.man && !sim.tyd.ultima) { sim.tyd.rueda -= h; if (sim.tyd.rueda <= 0) { Object.assign(sim, {despega: true, rodando: null, vsel: F.crucero, velMan: false}); decir('Gases a fondo.'); } }
  const despega = sim.despega || (sim.man && sim.pot > 0.5);
  const potC = sim.man ? sim.pot : despega ? 1 : 0;
  sim.pot += clamp(potC - sim.pot, -0.5 * h, 0.5 * h);
  if (despega && !sim.man) sim.flap = flapDesp();
  const T = A.traccion(sim.pot, Math.max(5, va), sim.alt);
  const Dg = A.resistencia(Math.max(5, va), sim.flap, 0) * (va / Math.max(5, va)) ** 2;   // en tierra, sin resistencia inducida (n = 0)
  const mu = despega || (sim.tyd?.rueda > 0 && !sim.tyd.ultima) ? 0.04 : sim.gs > 0.3 ? 0.3 : 0;            // rodadura o frenos
  sim.gs = Math.max(0, sim.gs + (T - Dg - mu * W) / m / A.KT * h);
  sim.gam = 0; sim.bank = 0;
  if (sim.gs > 0.01) Object.assign(sim, mueve(sim, sim.trk, sim.gs * h / 3600));
  // rodando sin que lo lleves tú, al eje de la pista (con el tiempo acelerado la toma puede quedar unos metros a un lado)
  if (!sim.man && sim.pista && sim.gs > 2) {
    const c = campoCerca(sim), u = {x: Math.sin(rad(sim.pista.hdg)), y: Math.cos(rad(sim.pista.hdg))}, P = c && aLoc(sim, c), x = P ? P.x * u.y - P.y * u.x : 1;
    if (Math.abs(x) < 0.03) Object.assign(sim, aGeo({x: P.x - x * u.y * Math.min(1, h), y: P.y + x * u.x * Math.min(1, h)}, c));
  }
  if (despega && va >= F.vr * Math.sqrt(m / F.mtow) && (!sim.man || sim.man.y < -0.15)) {
    Object.assign(sim, {suelo: false, cab: false, despega: false, rodando: null, gam: rad(4), subeVy: true, altSel: sim.altModo === 'ruta' ? sim.altSel : Math.max(sim.altSel ?? 0, sim.alt + 1000)});
    sim.sale = {trk: sim.trk, alt: sim.alt + 400, id: campoCerca(sim)?.id}; if (!sim.tyd) { sim.salP = {campo: campoCerca(sim)}; sim.rep = null; }
    sim.depF = sim.man ? null : {alt: sim.alt, n: sim.flap}; decir('Rotación.'); sim.uiPend = true; return;
  }
  if (!despega && sim.gs < 0.5) { sim.gs = 0; if (sim.rodando) parado(sim.rodando); }
}
// despegar (también después de aterrizar): si está parado, se pone en la cabecera de la pista en uso con el viento que haya, a todo gas,
// rotación y subida a 1000 ft sobre el campo (o a lo que diga la ruta, si está activada, con el piloto automático). Con 🕹 abierto, lo despegas tú
const pistaGeo = (to, rw) => { const u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, Lh = Math.max(0.1, (rw.len || 600) / 1852 / 2); return {TH: suma([-Lh, u]), END: suma([Lh, u]), TO: suma([-Lh + 0.015, u])}; };
function despegar(v, ya) {
  if (!sim?.suelo) return;
  if (!ya && sim.gs < 1 && CV().listas?.antes(() => { despegar(v, true); simUI(true); simTick(true); })) { CV().toast('Primero, la lista de chequeo: al acabarla, despegas.', 3500); return; }
  const A = CV().aeronaves, F = A.actual, c = campoCerca(sim);
  if (sim.gs < 1 && c) {
    const rw = eligePista(c, simViento()) || sim.pista;
    if (rw) { Object.assign(sim, aGeo(pistaGeo(c, rw).TO, c)); sim.trk = sim.sel = rw.hdg % 360; sim.pista = rw; snaps = []; }
  }
  Object.assign(sim, {rodando: null, apr: null, perdida: false, aviso: false, pausa: false, t: Date.now()});
  const pista = sim.pista ? `, pista ${sim.pista.id.split('').join(' ')}` : '';
  if (sim.man) { sim.cab = true; sim.flap = sim.flapC = 1; decir(`En cabecera${pista}. Tuyo el avión.`); CV().toast(`Simulador: en cabecera. Gases a fondo y, a ${CV().uv.txt(F.vr)}, tira suave de la palanca. Si prefieres que despegue solo, pulsa otra vez «Despegar».`, 8000); sim.uiPend = true; return; }
  sim.flap = flapDesp(); decir(sim.flap ? 'Flaps uno, comprobados.' : 'Sin flaps, por el viento.');
  sim.despega = true; sim.vsel = v > 0 ? clamp(v, F.vy, F.vno) : F.crucero; sim.velMan = rAct == null || v > 0;
  sim.altSel = Math.ceil((sim.alt + 1000) / 100) * 100;
  if (sim.tyd) { sim.ap = true; sim.velMan = false; sim.altModo = 'fija'; }
  else if (rAct != null) { sim.ap = true; sigueAlt(); }
  if (!(c && sim.pista && porRadio(c, `entrando en pista ${sim.pista.id} para despegar${sim.tyd ? ', tomas y despegues' : ''}`, `${vientoTxt()}, autorizado a despegar, pista ${sim.pista.id}`))) decir(`Despegando${pista}.`);
  CV().toast(`Simulador: despegando de ${c ? pname(c) : 'la pista'}${sim.pista ? `, pista ${sim.pista.id}` : ''}${sim.tyd ? ' y al circuito' : rAct == null ? `; sube a ${sim.altSel} ft con el rumbo de la pista` : ' y a seguir la ruta'}.`);
  sim.uiPend = true;
}
// con los mandos abiertos, la primera vez te deja en cabecera para que despegues tú; si lo pulsas otra vez sin haberte movido, cierra los mandos y despega solo
// las órdenes del AI-Pilot (aipilot.js): las mismas del piloto automático y de los valores, sin que cuenten como que los has tocado tú
let deIA = false;
CV().simIA = {
  ap() { if (!sim) return; if (sim.man) CV().simMando(false); Object.assign(sim, {velMan: false, apr: null, ...(sim.pausa ? {pausa: false, t: Date.now()} : {})}); if (sim.suelo) { if (!sim.despega) despegar(undefined, true); } else { sim.ap = true; sigueAlt(); } simUI(true); simTick(true); },
  pon(k, v) { deIA = true; try { CV().simPon(k, v); } finally { deIA = false; } },
  finTyd: () => finTyd()
};
CV().simDespega = () => {
  if (sim?.suelo && sim.man && sim.cab && sim.gs < 1) { sim.cab = false; document.querySelector('.simwin [data-w="mando"]')?.click(); if (sim.man) CV().simMando(false); if (!sim.despega) despegar(undefined, true); }
  else despegar();
  simUI(true); simTick(true);
};
// ---------- tomas y despegues (escuela) ----------
// No es una ruta: el avión da vueltas al circuito de un campo tocando y saliendo hasta que se le dice basta. Lo vuela el piloto automático
// o tú con 🕹: entonces el circuito sigue ahí de guía (la senda, el mapa y los tramos cantados) y cada toma se mide.
function campoTyd() {
  const w = simViento(); if (sim.suelo) { const c = campoCerca(sim); if (c && eligePista(c, w)) return c; }
  const L = (CV().all || []).filter(a => a.elev != null && CV().catOf?.(a) !== 'heli' && Math.abs(a.lat - sim.lat) < 1.5 && Math.abs(a.lon - sim.lon) < 2).map(a => [nm(sim, a), a]).sort((x, y) => x[0] - y[0]);
  return L.find(x => eligePista(x[1], w))?.[1] || null;
}
CV().simTyd = () => {
  if (!sim) return;
  const T = sim.tyd;
  if (T && !T.ultima && !(sim.suelo && sim.gs < 1)) { T.ultima = true; T.rueda = 0; decir('La última: toma completa.'); CV().toast('Esta es la última: aterriza y para. Si vuelves a pulsar, se quitan ya.', 5000); }
  else if (T) { finTyd(); sim.apr = null; if (!sim.man) { sim.ap = false; sim.sel = n360(sim.trk); sim.altSel = Math.round(sim.alt / 10) * 10; sim.vsel = Math.round(CV().aeronaves.ias(sim.gs, sim.alt)); } }
  else {
    const c = campoTyd(); if (!c) return CV().toast('No hay ningún campo con pista cerca del avión.');
    const d = nm(sim, c); if (rAct != null) activar(false);
    Object.assign(sim, {tyd: {campo: c, tomas: [], ultima: false, rueda: 0}, apr: null, sale: null, altModo: 'fija', velMan: false, pausa: false, t: Date.now()});
    if (!sim.man) sim.ap = true;
    CV().toast(`Tomas y despegues en ${pname(c)}${d > 2 ? `, a ${n1(d)} NM` : ''}. Pulsa otra vez cuando quieras que la siguiente sea la última. Con 🕹 las haces tú.`, 7000); decir(`Tomas y despegues en ${pname(c)}.`);
    if (sim.suelo) despegar();
  }
  simUI(true); simTick(true); CV().ruta?.estado?.();
};
// el guiado de cada momento: recto tras despegar, el circuito, o hacia el campo si está lejos
function guiaTyd(w, A, F) {
  const to = sim.tyd.campo; let g;
  if (sim.sale && !sim.sale.hecho) { if (sim.alt > sim.sale.alt) sim.sale.hecho = to.id; else g = {trk: sim.sale.trk, alt: Math.ceil((sim.sale.alt + 600) / 100) * 100}; }
  const rp = !g ? haciaPunto() : null; if (rp) g = {trk: rp.trk, alt: rp.alt ?? sim.altSel};
  if (!g) { const c = circuito(to, w, A, F); g = c ? {c, trk: c.trk} : {trk: brg(sim, to), alt: Math.ceil((elevFt(to) + (CV().circuitoDe?.(to)?.cruce ?? 1500) + 200) / 100) * 100}; }
  sim.tydTrk = g.trk; return g;
}
// cada toma, medida: régimen, metros desde el umbral y a qué lado del eje
function tomaTyd(c, vs, A) {
  const T = sim.tyd, rw = sim.pista || eligePista(c, simViento()), P = aLoc(sim, c), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, L = Math.max(370, rw.len || 600);
  const dist = Math.round((P.x * u.x + P.y * u.y) * 1852 + L / 2), lat = Math.round((P.x * u.y - P.y * u.x) * 1852), fpm = Math.round(-vs), dentro = c === T.campo && Math.abs(lat) < 40 && dist > -30 && dist < L;
  T.tomas.push({fpm, dist, lat, ias: Math.round(A.ias(sim.gs, sim.alt)), dentro, piloto: !!sim.man});
  sim.pista = rw; sim.apr = null; sim.sale = null; T.rueda = !T.ultima && L - dist > 450 ? 3 : 0;   // sin pista de sobra: para y sale otra vez de la cabecera
  const como = fpm > 500 ? 'dura' : fpm > 300 ? 'firme' : 'suave', n = T.tomas.length;
  CV().toast(`Toma ${n}: ${como}, ${fpm} ft/min · ${dentro ? `a ${dist} m del umbral · ${Math.abs(lat) < 2 ? 'en el eje' : `${Math.abs(lat)} m a la ${lat > 0 ? 'derecha' : 'izquierda'} del eje`}` : 'fuera de la pista'}.`, 7000);
  decir(`Toma ${n}, ${dentro ? como : 'fuera de la pista'}.`);
}
function finTyd() {
  const T = sim?.tyd; if (!T) return; sim.tyd = null; sim.sale = null;
  const l = T.tomas, m = k => Math.round(l.reduce((s, t) => s + Math.abs(t[k]), 0) / l.length);
  CV().toast(l.length ? `Fin de tomas y despegues: ${l.length} toma${l.length > 1 ? 's' : ''} en ${pname(T.campo)}; de media, ${m('fpm')} ft/min y ${m('lat')} m del eje.` : 'Fin de tomas y despegues.', 7000);
  setTimeout(() => CV().ruta?.estado?.(), 0);
}
CV().simTomas = () => sim?.tyd ? {campo: sim.tyd.campo, tomas: sim.tyd.tomas, ultima: sim.tyd.ultima} : null;
// parado en la pista: si es el destino de la ruta, se desactiva (y el vuelo grabado se cierra)
function parado(c) {
  const rw = sim.apr?.rw;
  sim.rodando = null; sim.apr = null;
  if (sim.tyd && !sim.tyd.ultima) {   // pista corta (o te has parado a mano): otra vez desde la cabecera
    if (!sim.man) return despegar(undefined, true);
    CV().toast('Parado. «🛫 Despegar» te pone otra vez en la cabecera.', 5000); sim.uiPend = true; return;
  }
  const eraTyd = !!sim.tyd; finTyd();
  sim.ap = false; sim.vsel = 0; sim.altSel = sim.alt; sim.altModo = 'fija'; localStorage.setItem('pistalibre-sim-alt', 'fija');
  decir(`Parado en ${pname(c)}.`);
  if (!eraTyd) CV().toast(`Simulador: parado en ${pname(c)}${rw ? `, pista ${rw.id}` : ''}. Para volver a volar, «🛫 Despegar»; si antes activas una ruta, el piloto automático la seguirá.`);
  const pts = CV().ruta?.pts || []; if (rAct != null && rAct >= pts.length - 2 && pts.at(-1) && nm(pts.at(-1), c) < 1.5) activar(false);
  sim.uiPend = true;
}
// ---------- circuito de aterrizaje (piloto automático) ----------
// A 8 NM del destino se elige la pista por el viento y se monta el circuito de tráfico, por el lado y a la altura del
// campo (ficha del campo; sin dato, por la izquierda y a 1000 ft): entrada a 45° al tramo de viento en cola (o, si llegas por el otro lado, por la vertical del campo y
// por encima del circuito, bajando por fuera), viento en cola, base y final, con la velocidad y los flaps de cada tramo; en final, la senda hasta
// el punto de toma, la recogida y la toma; luego frena por la pista. Si en final va alto, bajo, rápido o desviado:
// motor y al aire, y otra vuelta al circuito. Cada punto lleva la altitud a la que pasar por él.
function eligePista(a, w) {
  const P = CV().pistas, cs = P?.cabeceras(a) || []; if (!cs.length) return null;
  if (!w || w.kt < 1 || w.dir == null) return {...cs.reduce((b, c) => c.len > b.len ? c : b), cara: 0, cruz: 0};
  const c = P.evalua(a, w).rw; return c ? {...c, cruz: Math.abs(c.cruz)} : null;
}
// coordenadas locales (NM, x al este, y al norte) alrededor del campo
const aLoc = (p, o) => ({x: (p.lon - o.lon) * 60 * Math.cos(rad(o.lat)), y: (p.lat - o.lat) * 60});
const aGeo = (q, o) => ({lat: o.lat + q.y / 60, lon: o.lon + q.x / (60 * Math.cos(rad(o.lat)))});
const suma = (...vs) => vs.reduce((a, [k, v]) => ({x: a.x + k * v.x, y: a.y + k * v.y}), {x: 0, y: 0});
// n: hacia el lado del circuito (a la izquierda de la pista, o a la derecha si el piloto lo ha elegido en la ficha del campo)
const ladoN = (to, rw, u) => { const s = CV().circuitoLado?.(to, rw.id) === 'D' ? -1 : 1; return {x: -u.y * s, y: u.x * s}; };
// ---------- los puntos de notificación del campo: se llega y se sale por ellos, no directo al campo ----------
// Se usan los obligatorios (o, si no hay, los de «a petición») a menos de 16 NM. De ellos, el que menos rodeo hace; si es una cadena (un CTR), uno
// tras otro. No se usa ninguno si ya estás más cerca del campo que el punto, si lo has puesto tú en la ruta o si queda al otro lado de un campo sin torre
const PNKEY = 'pistalibre-sim-puntos', conPuntos = () => localStorage.getItem(PNKEY) !== '0';
const txPunto = p => `${p.cod} ${p.nom || ''} ${p.obs || ''}`, cPunto = p => p.cod.replace(/\s+(RWY|DEP|ARR)\b.*$/, '').slice(0, 16);
// (los que son solo de salida, solo de llegada, de otra pista o de helicópteros, no valen)
function puntosDe(a, sale) {
  const rw = eligePista(a, simViento())?.id, L = (CV().puntosVfr?.de(a) || []).filter(p => {
    const d = nm(a, p), t = txPunto(p), r = (t.match(/\bRWY (\d\d[LRC]?)/) || [])[1];
    return d > 1 && d < 16 && !(sale ? /\bARR\b|LLEGADAS|-A\d\b/ : /\bDEP\b|SALIDAS|-D\d\b/).test(t) && !/\bFATO\b|HELIC/i.test(t) && (!r || !rw || r === rw);
  });
  for (const k of ['o', 'p', 'r']) { const x = L.filter(p => p.k === k && (k !== 'r' || p.cod.length <= 4)); if (x.length) return x; }
  return [];
}
const angulo = (a, b) => Math.abs((a - b + 540) % 360 - 180);
function mejorPunto(L, de, a, tope) { let m = null; for (const p of L) { const t = nm(de, p) + nm(p, a); if (t <= tope && (!m || t < m.t)) m = {p, t}; } return m?.p || null; }
function eligeLlegada(to, hechos) {
  const L = puntosDe(to), d = nm(sim, to), u = hechos.at(-1), torre = CV().radio?.estCircuito?.(to)?.rol === 'twr';
  if (u) return mejorPunto(L.filter(p => !hechos.includes(p) && nm(p, to) < nm(u, to) - 1.5), sim, to, d * 1.15);
  return mejorPunto(L.filter(p => d > nm(p, to) + 0.5 && (torre || angulo(brg(to, sim), brg(to, p)) < 120)), sim, to, Infinity);
}
const pdicho = p => `punto ${cPunto(p)}`;
// hacia el punto que toca: {p, trk, alt (si ya toca bajar), v} o null si no hay ninguno
function haciaPunto() {
  if (!sim || !conPuntos() || sim.apr || !(sim.ap || sim.tyd)) return null;
  const R = CV().ruta, pts = R?.pts || [];
  if (sim.salP && !sim.tyd) {                                     // recién despegado
    const S = sim.salP, a = pts[Math.max(0, (rAct ?? -1) + 1)];
    if (S.p === undefined) { const c = S.campo; S.p = !a || !c || c.id === a.id ? null : mejorPunto(puntosDe(c, true).filter(p => nm(p, c) < nm(a, c)), sim, a, nm(sim, a) * 1.35); if (S.p) { decir(`Salgo por el ${pvoz(S.p)}.`); CV().toast(`Simulador: sales por el punto ${cPunto(S.p)}${S.p.nom ? ` (${S.p.nom})` : ''}.`, 4000); } }
    if (S.p && !pasado(S)) return {p: S.p, trk: brg(sim, S.p)};
    if (S.p) porRadio(S.campo, `${pdicho(S.p)}, abandonando`) || decir(`${pvoz(S.p)}.`);
    sim.salP = null;
  }
  const to = sim.tyd ? sim.tyd.campo : rAct != null && rAct >= pts.length - 2 ? CV().byId[pts.at(-1)?.id] : null; if (!to) return null;
  if (!sim.tyd && (pts.at(-2)?.vfr && pts.at(-2).ad?.some(x => x === to.icao || x === to.id) || rInt && nm(sim, to) > 10)) return null;
  let Q = sim.rep; if (Q?.id !== to.id) Q = sim.rep = {id: to.id, hechos: [], p: undefined};
  if (Q.fin) return null;
  if (Q.p === undefined) { Q.p = eligeLlegada(to, Q.hechos); Q.min = 99; if (!Q.p) { Q.fin = true; return null; } decir(`Hacia el ${pvoz(Q.p)}${Q.p.nom ? `, ${Q.p.nom}` : ''}.`); CV().toast(`Simulador: a ${pname(to)} se llega por el punto ${cPunto(Q.p)}${Q.p.nom ? ` (${Q.p.nom})` : ''}.`, 5000); sim.uiPend = true; }
  if (pasado(Q)) {
    const p = Q.p; Q.hechos.push(p); Q.p = undefined; porRadio(to, `${pdicho(p)}, ${Math.round(sim.alt / 100) * 100} pies, ${sim.tyd ? 'para tomas y despegues' : 'para aterrizar'}`) || decir(`${pvoz(p)}.`);
    return haciaPunto();
  }
  // a la altura de cruce del campo, bajando a unos 500 ft/min para llegar con ella al punto; hasta entonces, la del tramo
  const D = CV().circuitoDe?.(to), alt = Math.round((elevFt(to) + (D?.cruce ?? (D?.alt ?? 1000) + 500)) / 50) * 50, d = nm(sim, Q.p), V = Math.max(40, sim.gs);
  const toca = d + Math.max(0, nm(Q.p, to) - 2) < Math.max(3, Math.max(0, sim.alt - alt) / 500 * V / 60 + 1);
  return {p: Q.p, trk: brg(sim, Q.p), alt: toca ? alt : !sim.tyd && sim.altModo === 'ruta' ? R.legAlt(pts.length - 2) : null, v: d < 3 ? CV().aeronaves.actual.circ.vDw : null};
}
function pasado(Q) { const d = nm(sim, Q.p); Q.min = Math.min(Q.min ?? 99, d); return d < 0.3 || Q.min < 0.8 && d > Q.min + 0.1; }
const pvoz = p => `punto ${cPunto(p).length <= 4 && CV().radio?.deletrea ? CV().radio.deletrea(cPunto(p)) : cPunto(p)}`;
// el punto al que se va ahora (para la pantalla y la senda)
const puntoAhora = () => !sim || sim.suelo || sim.apr || !(sim.ap || sim.tyd) ? null : sim.salP?.p || (sim.rep && !sim.rep.fin && (sim.tyd ? sim.rep.id === sim.tyd.campo.id : rAct != null && rAct >= (CV().ruta?.pts?.length || 0) - 2) ? sim.rep.p : null) || null;
function planCircuito(to, rw, F, modo) {
  const D = CV().circuitoDe?.(to), C = {...F.circ, alt: D?.alt ?? F.circ.alt}, e = elevFt(to), Hc = e + C.alt, Hx = e + (D?.cruce ?? C.alt + 500), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, n = ladoN(to, rw, u);
  const Lh = Math.max(0.1, (rw.len || 600) / 1852 / 2), lat = C.lat, fin = C.fin;
  const TH = suma([-Lh, u]), TD = suma([-Lh + 0.06, u]), END = suma([Lh, u]);
  const DW0 = suma([1, END], [0.4, u], [lat, n]), AB = suma([1, TH], [lat, n]), B = suma([1, TH], [-fin, u], [lat, n]), FT = suma([1, TH], [-fin, u]);
  const M = suma([0.5, DW0], [0.5, AB]), E = suma([1, M], [Math.SQRT1_2, u], [Math.SQRT1_2, n]);
  // cada punto: dónde, el tramo que lleva a él (para la voz y la pantalla), la altitud al pasar, la velocidad y los flaps
  const p = (q, tramo, alt, v, flap, extra) => ({...aGeo(q, to), q, tramo, alt, v, flap, ...extra});
  const dw = [p(DW0, 'costado', Hc, C.vDw, 0), p(AB, 'viento en cola', Hc, C.vDw, 0),
    p(B, 'viento en cola, bajando', e + C.alt * 0.65, C.vBase, C.flapDw), p(FT, 'base', e + Math.min(C.alt * 0.42, 450), C.vBase, C.flapDw),
    p(TD, 'final', e, C.vFin, C.flapFin, {final: true})];
  let wps;
  if (modo === 'recta') wps = [p(suma([1, TH], [-3, u]), 'hacia la final larga', e + Math.min(C.alt, 3 * 330), C.vBase + 5, C.flapDw), p(FT, 'final larga', e + Math.min(C.alt * 0.42, 450), C.vBase, C.flapDw), dw[4]];
  else if (modo === 'aire') wps = [p(suma([1, END], [0.5, u]), 'motor y al aire', e + C.alt * 0.6, F.vy, 1, {aire: true}), ...dw];
  else if (modo === 'muerto') {
    // llegas por el lado contrario al circuito: se cruza el campo por el centro, por encima del circuito (Hx); pasado el viento
    // en cola se baja por fuera de él, se da la vuelta y se entra a 45° al centro del viento en cola, ya a su altura
    const L = k => suma([lat + k, n]);
    wps = [p({x: 0, y: 0}, 'hacia la vertical del campo', Hx, C.vDw, 0), p(L(0.4), 'cruzando por encima del circuito', Hx, C.vDw, 0), p(L(1.7), 'bajando por fuera del circuito', Hc + (Hx - Hc) * 0.45, C.vDw, 0),
      p(suma([1, L(1.7)], [1.8, u]), 'bajando por fuera del circuito', Hc, C.vDw, 0), p(M, 'entrada a 45°', Hc, C.vDw, 0), ...dw.slice(1)];
  }
  else wps = [p(E, 'hacia la entrada a 45°', Hc, C.vDw, 0), p(M, 'entrada a 45°', Hc, C.vDw, 0), ...dw.slice(1)];
  return {rw, to, e, Hc, u, n, TH, TD, END, wps, i: 0, desde: {lat: sim.lat, lon: sim.lon, alt: sim.alt}, ver: Math.random()};
}
// tus llamadas en el circuito: con el piloto automático las hace la app por la radio, como las haría un piloto (y la torre, si la hay,
// contesta). Con 🕹 no: te tocan a ti, y solo se dice en qué tramo estás
const MISR = 'pistalibre-sim-misradios', misRadios = () => localStorage.getItem(MISR) !== '0' && !sim?.man && CV().radio?.transmite;
function porRadio(campo, txt, torre) {
  if (!misRadios()) return false; const cs = CV().radio.miIndicativo(), soloTexto = sim.x > 5;
  if (!CV().radio.transmite({campo, cs, txt, yo: true, soloTexto})) return false;
  if (torre) CV().radio.torre({campo, cs, txt: torre, soloTexto}); return true;
}
const vientoTxt = () => { const w = simViento(); return w && w.kt >= 1 ? `viento ${String(Math.round(w.dir / 10) * 10 % 360 || 360).padStart(3, '0')} grados ${Math.round(w.kt)} ${Math.round(w.kt) === 1 ? 'nudo' : 'nudos'}` : 'viento en calma'; };
function cantaTramo(Q, wp) {
  const T = wp.tramo, P = `pista ${Q.rw.id}`, m = CV().circuitoLado?.(Q.to, Q.rw.id) === 'D' ? 'derecha' : 'izquierda', ty = sim.tyd && !sim.tyd.ultima;
  const que = T === 'viento en cola' ? [`viento en cola ${m}, ${P}${ty ? ', toma y despegue' : ''}`, 'notifique final'] : T === 'base' ? [`base ${m}, ${P}`] : T === 'final' ? [`final, ${P}, ${ty ? 'toma y despegue' : 'para aterrizar'}`, `${vientoTxt()}, autorizado ${ty ? 'toma y despegue' : 'a aterrizar'}, ${P}`]
    : T === 'final larga' ? [`final larga, ${P}`] : /^entrada a 45/.test(T) ? [`incorporándome a viento en cola ${m}, ${P}`] : /^cruzando/.test(T) ? [`cruzando la vertical, ${Math.round(sim.alt / 100) * 100} pies, para viento en cola ${m}, ${P}`] : null;
  if (que && porRadio(Q.to, ...que)) return;
  if (T === 'costado' || T === 'motor y al aire') return;
  decir(wp.final ? `Final, ${P.replace(/(\d)(\d)/, '$1 $2')}.` : T[0].toUpperCase() + T.slice(1) + '.');
}
function circuito(to, w, A, F) {
  const d = nm(sim, to);
  if (!sim.apr) {
    if (d > 8) return null;
    const rw = eligePista(to, w); if (!rw) return null;
    // por dónde llegas: por el lado del circuito, por el otro lado o ya alineado con la final
    const P = aLoc(sim, to), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, n = ladoN(to, rw, u);
    const ax = P.x * u.x + P.y * u.y, ny = P.x * n.x + P.y * n.y, alin = Math.abs(((sim.trk - rw.hdg + 540) % 360) - 180) < 40;
    // si acabas de despegar de ese mismo campo, no hay que «llegar»: se sigue recto y se entra en el circuito por el viento cruzado
    const mismo = sim.sale?.hecho === to.id && (!sim.pista || sim.pista.id === rw.id); sim.sale = null;   // (si ha cambiado el viento, y con él la pista, se entra como quien llega)
    const modo = mismo ? 'aire' : ax < -2 && Math.abs(ny) < Math.max(0.4, -ax * 0.2) && alin ? 'recta' : ny > 0.3 ? 'lado' : 'muerto';
    sim.apr = planCircuito(to, rw, F, modo);
    const vt = w ? `, viento ${String(w.dir).padStart(3, '0')}/${w.kt}${rw.cara > 0 ? `: ${rw.cara} kt de cara` : rw.cara < 0 ? `: ${-rw.cara} kt de cola` : ''}${rw.cruz ? `, ${rw.cruz} de cruzado` : ''}` : '';
    const como = modo === 'aire' ? 'otra vuelta al circuito' : modo === 'recta' ? 'directo a final' : modo === 'lado' ? 'entrada a 45° al viento en cola' : `cruzando el campo a ${Math.round((CV().circuitoDe?.(to).cruce ?? 1500) / 50) * 50} pies y entrada al viento en cola`;
    const der = CV().circuitoLado?.(to, rw.id) === 'D';
    CV().toast(`Simulador: circuito ${der ? 'por la derecha' : 'por la izquierda'} de ${pname(to)}, pista ${rw.id}${vt}; ${como}, a ${Math.round(sim.apr.Hc / 10) * 10} ft${CV().circuitoDe?.(to).lado(rw.id) ? '' : ' (no hay dato del lado: ponlo en la ficha del campo)'}.`, 5000);
    decir(`Circuito ${der ? 'por la derecha' : 'por la izquierda'} de ${pname(to)}, pista ${rw.id.split('').join(' ')}, ${como}.`);
    sim.uiPend = true;
  }
  const Q = sim.apr, P = aLoc(sim, Q.to), V = Math.max(25, sim.gnd?.gs ?? sim.gs);
  // tramo actual: del punto anterior (o de donde empezó el circuito) al siguiente
  const tramo = i => { const a = i ? Q.wps[i - 1].q : aLoc(Q.desde, Q.to), b = Q.wps[i].q, L = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y)); return {a, b, L, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L}; };
  let t = tramo(Q.i);
  const bankMax = rad(25), r = (V * A.KT) ** 2 / (A.G * Math.tan(bankMax)) / 1852;   // radio de viraje (NM)
  for (;;) {
    const al = (P.x - t.a.x) * t.ux + (P.y - t.a.y) * t.uy, falta = t.L - al;
    if (Q.i >= Q.wps.length - 1) break;
    const t2 = tramo(Q.i + 1), giro = Math.acos(clamp(t.ux * t2.ux + t.uy * t2.uy, -1, 1));
    if (falta > r * Math.tan(giro / 2) + 0.02) break;
    Q.i++; t = t2; sim.uiPend = true;
    const wp = Q.wps[Q.i], ant = Q.wps[Q.i - 1].tramo;
    if (wp.tramo !== ant) cantaTramo(Q, wp);
  }
  const wp = Q.wps[Q.i], prev = Q.i ? Q.wps[Q.i - 1] : {alt: Q.desde.alt};
  const al = (P.x - t.a.x) * t.ux + (P.y - t.a.y) * t.uy, xtk = (P.x - t.a.x) * t.uy - (P.y - t.a.y) * t.ux;   // + a la derecha
  const f = clamp(al / t.L, 0, 1), crs = (deg(Math.atan2(t.ux, t.uy)) + 360) % 360;
  const trk = (crs + clamp(-xtk * (wp.final ? 340 : 90), -40, 40) + 360) % 360;
  const rot = deg(A.G * Math.tan(bankMax) / (V * A.KT));
  const e = Q.e, hAgl = sim.alt - e;
  // altura: en el primer tramo, ir a la de circuito cuanto antes; luego, la línea entre puntos (la senda en la final)
  const altT = Q.i === 0 && !wp.final ? wp.alt : prev.alt + (wp.alt - prev.alt) * f;
  const pend = Q.i === 0 ? 0 : (wp.alt - prev.alt) / t.L * V / 60;            // ft/min por la pendiente del tramo
  let vs = clamp(pend + (altT - sim.alt) * (wp.final ? 6 : 4), wp.aire ? 0 : -1000, wp.aire ? 2000 : 800), v = wp.v, flap = wp.flap, gases = wp.aire ? 1 : null;
  // a mano, el motor y al aire lo decides tú: si pasas la pista sin tomar, el circuito empieza otra vez
  if (wp.final && sim.man) { if (al - t.L > 0.3) { Object.assign(sim.apr, planCircuito(Q.to, Q.rw, F, 'aire')); decir('Al aire. Otra vuelta.'); } }
  else if (wp.final) {
    const racha = w?.g ? Math.max(0, (w.g - w.kt) / 2) : 0, faltan = Math.max(0, t.L - al);
    v = (faltan < 0.3 ? F.circ.vUmbral : F.circ.vFin) + Math.min(10, racha);
    // recogida: a menos de 15 ft, gases a ralentí y bajar cada vez más despacio hasta tocar
    if (hAgl < 15) { vs = -Math.max(150, hAgl * 12); gases = 0; }
    // motor y al aire: por debajo de 300 ft, si va muy desviado de la senda, rápido, lento o fuera del eje
    const desv = sim.alt - altT, vi = A.ias(sim.gs, sim.alt);
    if (hAgl < 300 && hAgl > 20 && (Math.abs(desv) > 150 || vi > F.circ.vFin + 18 || vi < A.vs(sim.flap) * 1.1 || Math.abs(xtk) > 0.12)) {
      const por = Math.abs(desv) > 150 ? (desv > 0 ? 'muy alto' : 'muy bajo') : Math.abs(xtk) > 0.12 ? 'fuera del eje' : vi > F.circ.vFin + 18 ? 'muy rápido' : 'muy lento';
      Q.idas = (Q.idas || 0) + 1;
      sim.depF = {alt: Q.e, n: 1}; decir('Motor y al aire.'); porRadio(Q.to, `motor y al aire, pista ${Q.rw.id}`); CV().toast(`Simulador: motor y al aire (${por} en la final). Otra vuelta al circuito.`);
      Object.assign(sim.apr, planCircuito(Q.to, Q.rw, F, 'aire'), {idas: Q.idas}); sim.uiPend = true;
      return {trk: crs, rot, vs: 800, v: F.vy, flap: 1, senda: false, gases: 1};
    }
  }
  return {trk, rot, vs, v, flap, senda: !!wp.final, gases, altT};
}
// el circuito en el mapa (línea magenta discontinua) y para la senda de la vista 3D
let circLinea = null, circVer = null;
function pintaCircuito() {
  const Q = sim?.apr, v = Q ? Q.ver : null; if (v === circVer) return; circVer = v;
  if (!Q) { circLinea?.remove(); circLinea = null; return; }
  const ll = [[Q.desde.lat, Q.desde.lon], ...Q.wps.map(p => [p.lat, p.lon])];
  if (!circLinea) circLinea = L.polyline(ll, {pane: 'gps', renderer: rend, color: '#d6007e', weight: 3, dashArray: '6 5', interactive: false}).addTo(map);
  else circLinea.setLatLngs(ll);
}
CV().simPista = a => eligePista(a, sim ? simViento() : null);   // la pista en uso de un campo con el viento de ahora (trafsim.js)
// el viento a ras del campo (para su manga)
CV().simVientoEn = (lat, lon, ft) => !sim ? null : sim.viento === 'real' ? CV().vientos?.punto?.(lat, lon, sim.ms, (ft || 0) + 30) || null : simViento();
// la pista que se dibuja en la vista 3D: la del circuito, la última usada o la que toca con el viento, mientras el campo esté cerca
CV().pistaCerca = () => {
  if (!sim || watch !== 'sim') return null;
  const to = sim.apr?.to || campoCerca(sim, 4); if (!to) return null;
  const rw = sim.apr?.rw || (sim.suelo && sim.pista) || eligePista(to, simViento()); if (!rw) return null;
  const r = (to.rw || []).find(x => String(x.id).toUpperCase().split('/').map(t => t.trim()).includes(rw.id)), g = pistaGeo(to, rw);
  return {elev: elevFt(to), lado: CV().circuitoLado?.(to, rw.id), a: aGeo(g.TH, to), b: aGeo(g.END, to), ancho: Math.max(8, Math.min(60, r?.wid || 18)), sfc: r?.sfc || '', na: rw.id, nb: String(r?.id || '').toUpperCase().split('/').map(t => t.trim()).find(t => t && t !== rw.id) || ''};
};
CV().arcoRuta = arcoRuta; CV().arcoEn = arcoEn;
CV().simCircuito = () => {
  const Q = sim && watch === 'sim' ? sim.apr : null; if (!Q) return null;
  const r = (Q.to.rw || []).find(x => String(x.id).toUpperCase().split('/').map(t => t.trim()).includes(Q.rw.id));
  return {pts: [Q.i ? Q.wps[Q.i - 1] : Q.desde, ...Q.wps.slice(Q.i)].map(p => ({lat: p.lat, lon: p.lon, alt: p.alt})), fase: Q.wps[Q.i].tramo, campo: Q.to, rw: Q.rw.id, e: Q.e,
    pista: {a: aGeo(Q.TH, Q.to), b: aGeo(Q.END, Q.to), ancho: Math.max(8, Math.min(60, r?.wid || 18))}};
};
function simFin() {
  CV().relojes?.tick(null); CV().vista?.tick(null); CV().simwin?.cierra();
  CV().vuelos?.fin();                                    // el vuelo simulado termina al salir del simulador
  paraWatch(); sim = null; simBar?.remove();
  plane?.remove(); plane = null; last = null; track = [[]]; ponTraza();
  bar.classList.remove('sim');
  if (!NATIVE && !navigator.geolocation) return stop();
  arrancaReal();
  CV().toast('Simulador apagado: vuelve el GPS real.');
}

const Btn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  btn = L.DomUtil.create('button', 'mapbtn gpsbtn');
  btn.type = 'button'; btn.textContent = '✈ Modo vuelo'; btn.setAttribute('aria-pressed', 'false');
  btn.title = 'Modo vuelo: tu posición GPS, el mapa a pantalla completa y, si quieres, la ruta activada';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = () => watch == null ? start() : stop();
  return btn;
}});
new Btn().addTo(map);
if (localStorage.getItem('pistalibre-gps')) start();
}
