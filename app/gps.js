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
  if (watch === 'native') { if (nativeId != null) NATIVE.clearWatch({id: nativeId}).catch(() => {}) /* (cleanup: si ya no estaba, da igual) */; nativeId = null; }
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
    if (k === 'perfil') { if (CV().ruta.h.hayAct) CV().ruta.h.mira('act'); return CV().ordenes.dedo('ver.perfil'); }
    if (k === 'alt') return CV().ordenes.dedo('ver.alternativos');
    if (k === 'radio') return CV().radio?.abrir();
    if (k === 'min') { localStorage.setItem('pistalibre-gps-min', barMin() ? '' : '1'); return lastE && onPos(lastE); }
    if (k === 'sim') return watch == null ? start(true) : simStart();
    if (k === 'inv') return CV().ordenes.dedo('ruta.invertir', {cual: 'activa'});
    if (k === 'int') return interceptar();
    if (k === 'volver') return vuelveRuta();
    if (k === '3d') { const W = CV().simwin; if (W?.real) W.cierra(); else W?.abre(null, true); return lastE && onPos(lastE); }
    k === 'on' ? activar(true) : k === 'off' ? activar(false) : cambiaTramo(k === 'next' ? 1 : -1);
  }); }
  if (simular) { bar.innerHTML = '<b>SIMULADOR</b>'; simStart(); } else arrancaReal();
  // que la pantalla no se apague mientras se navega (si el teléfono lo permite)
  navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {}) /* (el navegador no deja bloquear la pantalla: el GPS sigue igual) */;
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
  if (H()?.hayAct && CV().ruta.temporal) CV().ruta.finDirecto();   // el «directo a» no sobrevive al vuelo (si has cambiado la ruta por otra, se queda la nueva)
  rInt = null;
  rAct = null; rGuardada = null; guardaAct(); H()?.baja();                 // al salir del modo vuelo, la ruta queda sin activar
  CV().caja?.fin(); CV().quemevean?.acaba();
  if (bar) { if (keepMsg === false) { const b = bar; window.Carteles?.aspa(b, () => b.remove()); window.Carteles?.cuenta(b, Date.now() + 8000); setTimeout(() => { if (watch == null) b.remove(); }, 8000); } else bar.remove(); }      // (con su aspa y sus segundos, #62)
  lock?.release?.(); lock = null;
  btn.setAttribute('aria-pressed', 'false'); btn.textContent = '✈ Modo vuelo'; btn.title = 'Modo vuelo: tu posición GPS, el mapa a pantalla completa y, si quieres, la ruta activada';
  localStorage.removeItem('pistalibre-gps');
  CV().gpsOn = false; CV().gpsPos = null; CV().onGps?.();
  document.body.classList.remove('gpsfull', 'vuelo'); CV().vueloCambia?.(); setTimeout(() => { map.invalidateSize(); CV().dockAncho?.(); }, 50);
  repinta();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && watch != null && !lock) navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {}) /* (el navegador no deja bloquear la pantalla: el GPS sigue igual) */;
});

// ---------- seguir la ruta ----------
// Sin activar, el GPS no mira la ruta. Activada («▶ Seguir la ruta»), hay un tramo activo: el cartel dice a qué punto vas,
// la distancia, el rumbo y el tiempo, cuánto te has desviado a un lado (y hacia dónde corregir), el rumbo del tramo, su
// altitud y lo que falta hasta el destino. Al llegar a un punto (o al pasarlo de través) se pasa solo al siguiente tramo.
const pname = p => p.icao || p.n || 'punto';
const firma = pts => pts.map(p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(';');
const H = () => CV().ruta?.h;           // los dos huecos: la activa y la preparada (ruta.js)
let rAct = null, rLines = null, rHold = false;           // índice del tramo activo (de pts[i] a pts[i+1])
// al abrir la app, sigue activa la ruta que lo estaba (si no ha cambiado); la ruta se carga después, por eso se mira al usarla
let rGuardada = (() => { try { return JSON.parse(localStorage.getItem('pistalibre-ruta-act') || 'null'); } catch { return null; } /* (nada guardado, o estropeado: se empieza de cero) */ })();
const guardaAct = () => rAct == null ? localStorage.removeItem('pistalibre-ruta-act') : localStorage.setItem('pistalibre-ruta-act', JSON.stringify({i: rAct, f: firma(CV().guia.ruta.pts)}));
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
// escrito: ya sale en un aviso (toast), así que se dice pero no se escribe otra vez en el cartel de la voz
const decir = (t, escrito) => CV().trafico?.hablar?.(t, /^(Pérdida|Barrena|Terreno|Impacto|Motor )/.test(t) ? 'critica' : 'copiloto', escrito);
// tramo activo, para el cartel de estado y la línea de la ruta (solo en modo vuelo)
function rutaActiva() {
  const pts = CV().guia.ruta?.pts || [];
  if (watch == null || pts.length < 2) return null;
  if (!H().hayAct) rAct = null; else if (rAct == null) { rAct = rGuardada?.f === firma(pts) ? rGuardada.i : 0; rGuardada = null; }
  return rAct;
}
CV().rutaActiva = rutaActiva;
const repinta = () => CV().ruta?.render?.();
// En el simulador, una ruta se empieza por el principio: el avión se pone en el punto de partida. Si es un campo con pista, parado en la cabecera de la que
// conviene con el viento, listo para despegar; si no (un punto del mapa, un helipuerto), volando sobre él, hacia el siguiente y a la altitud del tramo
function alOrigen() {
  const R = CV().guia.ruta, pts = R?.pts || []; if (!sim || pts.length < 2 || R.esDirecta) return;
  const [a, b] = pts, c = R.esCampo?.(a) ? CV().byId?.[a.id] : null, A = CV().aeronaves, F = A.actual, rumbo = n360(brg(a, b)), rw = c && eligePista(c, simViento()); if (CV().aipilot?.on) CV().aipilot.para('Empiezas una ruta desde el principio.'); finTyd();
  Object.assign(sim, {lat: a.lat, lon: a.lon, apr: null, ater: null, sale: null, rep: null, recuerdo: null, depF: null, rodando: null, despega: false, perdida: false, aviso: false, cae: false, rescate: null, esq: null, drag: false, subeVy: false, velMan: false, bank: 0, gam: 0, pista: rw || null, m: null, mOn: false, t: Date.now()});
  if (rw) {
    Object.assign(sim, aGeo(pistaGeo(c, rw).TO, rw.o), {suelo: true, cab: !!sim.man, alt: elevFt(c), gs: 0, vsel: 0, pot: 0, flap: sim.man ? flapDesp() : 0, ap: false, trk: rw.hdg, sel: n360(rw.hdg), altModo: 'fija', altSel: elevFt(c)}); sim.flapC = sim.flap;
  } else {
    const alt = R.legAlt?.(0) || 3000; Object.assign(sim, {suelo: false, cab: false, alt, gs: A.tas(F.crucero, alt), vsel: F.crucero, pot: 0.6, flap: 0, flapC: 0, ap: true, trk: rumbo, sel: rumbo}); sigueAlt(); sobreElSuelo(true); if (sim.man) sim.ap = false;
  }
  rAct = 0; rHold = false; cortaTraza(); last = null; snaps = []; follow = true; sim.uiPend = true; simTick(true); CV().log?.('sim', `en el punto de partida: ${a.icao || a.id}${rw ? `, pista ${rw.id}` : ', en vuelo'}`);
  CV().toast(rw ? `Avión en ${pname(a)}, en la cabecera de la ${rw.id}. ${sim.man ? 'Gases a fondo para despegar' : 'Pulsa «Despegar»'} y a seguir la ruta.` : `Avión en el punto de partida, ${pname(a)}, volando hacia ${pname(b)}.`, 6000);
}
// aqui: sin mover el avión. 'volando': va por el aire hasta el punto de partida y de ahí sigue la ruta; true: desde donde está (las rutas de Maverick salen de ahí)
function activar(on, aqui) {
  if (on) dejaTyd();
  if (on && !H().hayAct) H().cambia(); if (!on) { rAct = null; H().baja(aqui === 'calla'); }       // (sin ninguna activa, se activa la preparada; al desactivar, baja allí)
  const pts = CV().guia.ruta?.pts || [];
  rInt = null; if (on && sim && !aqui && pts.length >= 2) alOrigen();
  rAct = on && pts.length >= 2 ? (last ? aqui === 'volando' && nm(last, pts[0]) > 1 ? -1 : tramoInicial(last, pts) : 0) : null; rHold = false; rGuardada = null;
  if (rAct != null && sim && aqui === 'volando') apOn();
  guardaAct();
  if (rAct != null) { const b = pts[rAct + 1]; if (watch != null) decir(`Ruta activada. Hacia ${pname(b)}${last ? `, rumbo ${leeRumbo(brg(last, b))}` : ''}.`); }
  else { rLines?.remove(); rLines = null; }
  repinta();
  if (lastE) onPos(lastE);
}
// ⇄: la preparada pasa a activa y la activa baja. Si es la que llevabas hace un momento, se sigue por el tramo en que ibas
function cambia(aqui) {
  dejaTyd(); const r = H().cambia(rAct); rGuardada = null; if (sim) { sim.apr = null; sim.uiPend = true; }
  if (r == null || !last || sim?.suelo) return activar(true, aqui);
  rInt = null; rAct = r; rHold = true; guardaAct(); const pts = CV().guia.ruta.pts, to = pname(pts[r + 1]); decir(`Ruta cambiada. Hacia ${to}.`); repinta(); if (lastE) onPos(lastE);
}
// invertir la ruta en vuelo: das la vuelta hacia el punto que acabas de dejar (el mismo tramo, al revés)
function invierteRuta() {
  const R = CV().guia.ruta, n = R?.pts?.length || 0; if (n < 2) return;
  rInt = null; R.invierte();
  if (rAct != null && rAct >= 0) rAct = Math.max(0, Math.min(n - 2, n - 2 - rAct));
  rHold = true; if (sim) { sim.apr = null; sim.uiPend = true; } guardaAct();
  const pts = R.pts, to = pts[Math.max(0, (rAct ?? -1) + 1)];
  CV().toast(`Ruta invertida: ${R.nombre()}.`); if (rAct != null) decir(`Ruta invertida. Hacia ${pname(to)}.`, 1);
  repinta();
  if (lastE) onPos(lastE);
}
// para el botón «Ruta» de la ventana del simulador (rutasim.js)
// para los modos de la 2.0 (modos.js): arrancar, parar y los datos de la navegación
CV().vueloCtl = {start, repinta() { if (lastE && watch != null && watch !== 'sim') onPos(lastE); }, stop() { stop(); last = null; track = [[]]; CV().gpsPos = null; }, simStart: () => watch == null ? start(true) : simStart(), get hay() { return watch == null ? null : watch === 'sim' ? 'sim' : 'real'; }, get texto() { return bar?.isConnected || bar ? bar.textContent.trim() : ''; }, get sigue() { return follow; }, suelta() { follow = false; },
  centra() { follow = true; if (last) centra([last.lat, last.lon]); },
  nav() {
    const R = CV().guia.ruta, pts = R?.pts || [], p = last, e = CV().vueloEstado?.(), o = {gs: p?.gs ?? null, trk: p?.trk ?? null, alt: watch === 'sim' ? e?.alt ?? null : CV().gpsPos?.ind ?? CV().gpsPos?.alt ?? null, qnh: watch !== 'sim' && CV().gpsPos?.ind != null ? CV().altitud?.u?.q ?? null : null, hay: !!p};
    if (!p || rAct == null || pts.length < 2) return o;
    const to = pts[Math.min(pts.length - 1, rAct + 1)], d = nm(p, to), min = p.gs > 20 ? d / p.gs * 60 : null, r = rAct >= 0 ? respecto(p, pts[rAct], to) : null; let resto = d; for (let i = rAct + 1; i < pts.length - 1; i++) resto += nm(pts[i], pts[i + 1]);
    return {...o, to: pname(to), d, b: brg(p, to), min, eta: min == null ? null : hhmm((CV().ahora?.() ?? Date.now()) + min * 60e3), tramo: rAct + 1, n: pts.length - 1, xt: r?.xt ?? null, resto, destino: pname(pts.at(-1)), minD: p.gs > 20 ? resto / p.gs * 60 : null, directa: R.esDirecta};
  }};
CV().rutaCtl = {get espera() { return watch == null && !!H()?.hayAct; },       // (activada en el mapa, sin volar: se sigue al entrar en el simulador o en Vuelo)
  tramo: cambiaTramo, inter: () => interceptar(), get int() { return !!rInt; }, activar, cambia, invierte: invierteRuta, vuelve: vuelveRuta, get ap() { return !!sim?.ap; },
  nueva(aqui) { rInt = null; if (sim) { sim.apr = null; sim.uiPend = true; } activar(true, aqui); }};
// ---------- «Directo a» un campo (desde 🛬 Alternativos): ruta temporal de un tramo (ruta.js, directo) ----------
const apOn = vert => { if (sim && !sim.man && !sim.suelo) { if (!sim.ap && jefe() !== 'tu') sim.velMan = false; sim.ap = true; if (vert || jefe() !== 'tu') sigueAlt(); if (sim.m) { sim.m.navA = false; sim.m.lat = 'NAV'; } } if (sim) { sim.apr = null; sim.uiPend = true; } };
// ir a un sitio o seguir una ruta acaba las tomas y despegues: manda la última orden. Recién despegado, sigue recto por el eje hasta tener altura.
// Y la altitud del circuito (en final, casi la del suelo) no vale para el viaje: se va a la de la ruta
const dejaTyd = () => {
  if (!sim?.tyd) return false; const s = sim.sale, c = sim.tyd.campo; finTyd(true); if (!sim.suelo && s && !s.hecho) sim.sale = s;
  sim.apr = sim.rep = null; if (!sim.man && !sim.suelo) sigueAlt(); sim.uiPend = true; CV().log?.('sim', `acaban las tomas y despegues en ${pname(c)}: ahora manda la ruta`); return true;
};
CV().directoA = a => {
  const R = CV().guia.ruta, p = sim || last; if (watch == null || !a || !R) return;
  if (!p) return CV().toast('Aún no hay posición: espera a que el GPS te sitúe.');
  if (nm(p, a) < 0.3) return CV().toast(`Ya estás en ${pname(a)}.`);
  const eraTyd = dejaTyd(); rutaActiva();
  const alt = sim ? (sim.suelo || eraTyd ? null : altBug()) : (last?.gs > 25 && rEst?.alt) || null;   // la altitud que llevas (en el suelo, la de crucero)
  const mia = alt != null && alt >= 500 ? Math.round(alt / 100) * 100 : null;
  R.directo(a, {lat: p.lat, lon: p.lon}, rAct, mia);
  rAct = 0; rHold = false; rInt = null; rGuardada = null; guardaAct(); apOn();
  CV().toast(`${eraTyd ? 'Dejas las tomas y despegues. ' : ''}Directo a ${pname(a)}: ${n1(nm(p, a))} NM, rumbo ${hdg(brg(p, a))}, a ${R.legAlt(0).toLocaleString('es-ES', {useGrouping: 'always'})} ft. Mira en «Perfil» el relieve y los espacios aéreos.`, 6000);
  decir(`Directo a ${pname(a)}, rumbo ${leeRumbo(brg(p, a))}.`);
  repinta(); if (lastE) onPos(lastE);
};
function vuelveRuta() {
  const R = CV().guia.ruta; if (!R?.hayPrevia) return; dejaTyd();
  R.finDirecto(act => {
    const pts = R.pts; rAct = act != null && pts.length >= 2 ? Math.max(-1, Math.min(pts.length - 2, act)) : null;
    rHold = false; rInt = null; guardaAct(); if (sim) { sim.apr = null; sim.uiPend = true; }
    CV().toast(rAct != null ? `De vuelta a la ruta ${R.nombre()}: directo a ${pname(pts[rAct + 1])}. Con «Interceptar» te pones sobre el tramo.` : 'Directo quitado.', 5000);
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
  const a = rAct != null && rAct >= 0 ? CV().guia.perfil?.altRuta?.(p.lat, p.lon, rAct) : null, alt = sim ? sim.alt : rEst?.alt; if (!a || alt == null) return null;
  const obj = Math.round((a.sube || a.pend >= 0 ? a.meta : a.alt) / 10) * 10, dif = obj - alt, vs = dif > 0 ? CV().guia.ruta?.climbFpm?.() || 500 : CV().guia.ruta?.descFpm?.() || 500, gs = (sim ? sim.gnd?.gs ?? sim.gs : last?.gs) || 80;
  return {obj, dif, ok: Math.abs(dif) < 100, falta: Math.abs(dif) / vs * gs / 60};
}
const vertTxt = v => !v || v.ok ? '' : `${v.dif > 0 ? 'subes' : 'bajas'} a ${v.obj.toLocaleString('es-ES', {useGrouping: 'always'})} ft (en ${n1(v.falta)} NM)`;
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
  const R = CV().guia.ruta, P = R?.pts || []; if (!(i > 0 && i < P.length - 1)) return null;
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
// con el Auto-Pilot a rumbo o en el circuito no se va derecho al punto siguiente: la línea hasta él sobra (maniobra.js pinta por dónde se va)
const otraCosa = () => ['rumbo', 'circ'].includes(CV().maniobra?.()?.k), tono = l => l.setStyle({color: ['coge', 'punto', 'lejos'].includes(CV().maniobra?.()?.k) ? '#d6007e' : '#111827'});      // (derecho a un punto o a coger la línea: es una maniobra)
const guiaAhora = p => { const pts = CV().guia.ruta?.pts || []; return rInt && rAct != null && rAct >= 0 && pts[rAct + 1] && !sim?.apr ? guiaInt(p, pts[rAct], pts[rAct + 1], rInt.ang) : null; };
function interceptar() {
  const pts = CV().guia.ruta?.pts || [], p = sim || last; if (rAct == null || !p) return;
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
  if (!ang && v && !v.ok && sim) { apOn(true); fin(); }   // en horizontal no llegas, pero en vertical sí
  if (!ang) return CV().toast(`No da tiempo a coger este tramo antes de ${sim && rAct >= pts.length - 2 ? 'empezar el circuito' : `llegar a ${pname(b)}`}: sigues directo${vt ? `, y ${vt}` : ''}.`, 4500);
  rInt = {ang, cap: ax < 0.15, capV: !v || v.ok}; apOn(true);
  const g = guiaInt(p, a, b, ang);
  if (rInt.cap) { CV().toast(vt ? `Ya estás sobre la línea del tramo: ${vt}.` : 'Ya estás en el tramo, en su línea y a su altitud: los sigues.', 4500); if (vt) decir(`Interceptando en vertical. ${v.dif > 0 ? 'Subo' : 'Bajo'} a ${v.obj} pies.`, 1); }
  else { CV().toast(`Interceptando el tramo ${rAct + 1}${g.X === a ? ' en su principio' : ` a ${ang}°`}: rumbo ${hdg(g.trk)}, lo coges en ${n1(g.falta)} NM${vt ? `; y ${vt}` : ''}.`, 5000); decir(`Interceptando el tramo, rumbo ${leeRumbo(g.trk)}${vt ? `, ${v.dif > 0 ? 'subiendo' : 'bajando'} a ${v.obj} pies` : ''}.`, 1); }
  fin();
}
function cambiaTramo(k) {
  const pts = CV().guia.ruta?.pts || []; if (rAct == null) return;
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
  rLines = rLines || L.layerGroup([L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#ff5a00', weight: 9, opacity: 0.35}),
    L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#111827', weight: 2, dashArray: '6 6'})]).addTo(map);
  const [lt, ld] = rLines.getLayers();
  lt.setLatLngs([]); tono(ld); ld.setLatLngs(otraCosa() ? [] : [[p.lat, p.lon], [to.lat, to.lon]]);
  return `<span class="gwp">→ <b>1 · ${esc(pname(to))}</b> ${n1(d)} NM · ${hdg(b)}${eta(ete)}</span>
    <span class="gxte ok">directo al punto 1 (origen)</span><span class="gleg">luego tramo 1 a ${la.toLocaleString('es-ES', {useGrouping: 'always'})} ft${dif != null && Math.abs(dif) >= 100 ? ` (tú ${dif > 0 ? '+' : '−'}${Math.abs(Math.round(dif / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'})})` : ''}</span>
    <span class="gdest">Destino <b>${esc(pname(pts.at(-1)))}</b> ${n1(resto)} NM${eta(eteT)}</span>
    <span class="gbtns"><button type="button" data-ra="prev" disabled>◀ Tramo</button><button type="button" data-ra="next" title="Saltar al tramo 1 (hacia el punto 2)">Tramo ▶</button><button type="button" data-ra="int" aria-pressed="false" title="Dejar el punto 1 y coger directamente el primer tramo: cortar su línea y seguirla, a su altitud">⤳<span class="bt"> Interceptar</span></button><button type="button" data-ra="perfil" title="Ver la ruta de perfil">📈<span class="bt"> Perfil</span></button><button type="button" data-ra="off" title="Dejar de seguir la ruta (sigues en modo vuelo)">■<span class="bt"> Desactivar ruta</span></button></span>`;
}
// tiempo hasta el punto (ETE) y hora a la que llegas (ETA, hora local; en el simulador, su hora)
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const eta = min => min == null ? ' · <small>ETA con GS > 20 kt</small>' : ` · ETE ${fmtMin(min)} · <span class="geta">ETA ${hhmm((CV().ahora?.() ?? Date.now()) + min * 60e3)}</span>`;
const fmtMin = m0 => { const m = Math.round(m0); return `${Math.floor(m / 60) ? `${Math.floor(m / 60)} h ` : ''}${m % 60} min`; };   // (redondeando antes: nunca «1 h 60 min»)
const n1 = v => v.toFixed(1).replace('.', ',');
function rutaHtml(p, gs, alt) {
  const R = CV().guia.ruta, pts = R?.pts || [];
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
  const xte = PN ? `<span class="gxte med">por el punto <b>${esc(cPunto(PN))}</b>${PN.nom ? ` ${esc(PN.nom)}` : ''} · ${n1(nm(p, PN))} NM · rumbo <b>${hdg(brg(p, PN))}</b></span>` : G && !(ax < 0.1) ? `<span class="gxte med">${rInt.cap ? 'siguiendo la línea' : `⤳ interceptando · en ${n1(G.falta)} NM`} · rumbo <b>${hdg(G.trk)}</b> · ${n1(ax)} NM a la ${lado}${vT ? ` · ${vI.dif > 0 ? '↑' : '↓'} ${vT}` : ''}</span>` : vT ? `<span class="gxte med">✓ en la línea · ${vI.dif > 0 ? '↑' : '↓'} ${Math.abs(Math.round(vI.dif / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} ft: ${vT}</span>` : ax < 0.1 ? '<span class="gxte ok">✓ en ruta</span>'
    : `<span class="gxte ${ax >= 1 ? 'mal' : ax >= 0.3 ? 'med' : 'ok'}">${r.xt > 0 ? '' : '◀ '}${n1(ax)} NM a la ${lado}${r.xt > 0 ? ' ▶' : ''} · corrige a ${otro}</span>`;
  const la = R.legAlt(rAct), dif = alt != null ? alt - la : null;
  const altTxt = `tramo a ${la.toLocaleString('es-ES', {useGrouping: 'always'})} ft${dif != null && Math.abs(dif) >= 100 ? ` (tú ${dif > 0 ? '+' : '−'}${Math.abs(Math.round(dif / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'})})` : ''}`;
  // en el mapa: el tramo activo resaltado y una línea de tu avión al punto
  rLines = rLines || L.layerGroup([L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#ff5a00', weight: 9, opacity: 0.35}),
    L.polyline([], {renderer: rend, pane: 'gps', interactive: false, color: '#111827', weight: 2, dashArray: '6 6'})]).addTo(map);
  const [lt, ld] = rLines.getLayers();
  lt.setLatLngs([[pts[rAct].lat, pts[rAct].lon], [to.lat, to.lon]]); tono(ld); ld.setLatLngs(otraCosa() ? [] : [[p.lat, p.lon], ...(PN ? [[PN.lat, PN.lon]] : G ? [[G.X.lat, G.X.lon]] : []), [to.lat, to.lon]]);
  const directa = R.esDirecta, bInt = `<button type="button" data-ra="int" aria-pressed="${!!rInt}" title="${rInt ? 'Dejar de seguir la línea e ir directo al punto' : 'Coger el tramo en horizontal (cortar su línea a 45° o 60° y seguirla) y en vertical (ir a su altitud)'}">⤳<span class="bt"> Interceptar</span></button>`;
  return `<span class="gwp">→ <b>${esc(pname(to))}</b> ${n1(d)} NM · ${hdg(b)}${eta(ete)}</span>
    ${xte}<span class="gleg">${directa ? 'DIRECTO' : `tramo ${rAct + 1}/${pts.length - 1}`} · rumbo ${hdg(dtk)} · ${altTxt}</span>${mejor()}
    ${rAct < pts.length - 2 ? `<span class="gdest">Destino <b>${esc(pname(pts.at(-1)))}</b> ${n1(resto)} NM${eta(eteT)}</span>` : ''}
    <span class="gbtns">${volver}${directa ? '' : `<button type="button" data-ra="prev" title="${rAct ? 'Volver al tramo anterior' : 'Ir directo al punto 1 (el origen)'}">${rAct ? '◀<span class="bt"> Tramo</span>' : '◀<span class="bt"> Al punto 1</span>'}</button><button type="button" data-ra="next" title="Saltar al tramo siguiente" ${rAct < pts.length - 2 ? '' : 'disabled'}><span class="bt">Tramo </span>▶</button><button type="button" data-ra="inv" title="Invertir el sentido de la ruta: vuelves por donde has venido, hacia el punto que acabas de dejar">⇄<span class="bt"> Invertir</span></button>`}${bInt}<button type="button" data-ra="perfil" title="Ver la ruta de perfil">📈<span class="bt"> Perfil</span></button><button type="button" data-ra="off" title="Dejar de seguir la ruta (sigues en modo vuelo)">■<span class="bt"> Desactivar ruta</span></button></span>`;
}

// en el tramo actual, si a otra altitud practicable el viento va mejor (ruta.js, mejorAlt)
function mejor() {
  const m = rAct >= 0 ? CV().guia.ruta?.mejorAlt?.(rAct) : null;
  return m ? `<span class="gmejor">💡 A ${m.H.toLocaleString('es-ES', {useGrouping: 'always'})} ft: GS ${CV().uv.txt(m.w.gs)} (aquí ${CV().uv.v(m.w0.gs)}) · ${Math.round(m.gana)} min menos en el tramo</span>` : '';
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
  // la traza (lo ya volado) va en gris: en naranja o en azul se confundía con las rutas (ESTILO.md, 2.3)
  if (!trail) { const o = {renderer: rendT, pane: 'traza', interactive: false}; trail = L.layerGroup([L.polyline([], {...o, color: '#fff', weight: 6, opacity: 0.85}), L.polyline([], {...o, color: '#475569', weight: 3, opacity: 1})]).addTo(map); }
  ponTraza();
  if (follow) centra(ll, true);

  // alt: sobre el mar. En vuelo real, además (altitud.js): ind, la que marcaría el altímetro con el QNH; elip, sobre el elipsoide, y pa, la de presión, como las del ADS-B (trafico.js)
  const U = watch !== 'sim' ? CV().altitud?.paso(p, c, gs) : null, alt = U ? U.alt == null ? null : Math.round(U.alt) : Number.isFinite(c.altitude) && c.altitude != null ? Math.round(c.altitude * 3.28084) : null, ind = U?.ind == null ? null : Math.round(U.ind);
  CV().gpsPos = {lat: p.lat, lon: p.lon, trk, gs, alt, t: Date.now(), ...(U ? {ind, elip: U.elip, pa: U.pa} : {})}; CV().onGps?.();
  if (watch !== 'sim') { realPaso(p, gs, trk, alt, e.timestamp, U); CV().quemevean?.paso(p, gs, trk, U?.geo == null ? null : U.alt, e.timestamp, c.accuracy); CV().rescate?.paso(p, gs, trk, alt, e.timestamp, c.accuracy); }      // (solo la posición de verdad: el simulador no pasa nunca por aquí. Sin la tabla del nivel del mar la altitud iría 50 m mal: no se manda)
  const wp = rutaHtml(p, gs, ind ?? alt), aRot = ind != null ? `<small>ALT · QNH ${U.q}</small>` : `<small>ALT GPS</small>`, aVer = ind ?? alt;
  // la caja negra del avión (caja.js): graba todo el vuelo, con ruta o sin ella
  CV().caja?.punto({lat: p.lat, lon: p.lon, alt, gs, trk, sim: !!sim, ts: e.timestamp, acc: c.accuracy, nombre: sim?.tyd ? `Tomas y despegues en ${pname(sim.tyd.campo)}` : null});
  const rec = CV().caja?.grabando ? '<span class="grec" title="La caja negra del avión está grabando">● REC</span>' : '';
  bar.classList.toggle('sim', !!sim);
  bar.classList.toggle('min', barMin());
  // minimizada: solo lo básico (velocidad, rumbo, altitud y el punto al que vas) y el botón para desplegarla
  if (barMin()) { bar.innerHTML = `${sim ? '<span class="gsim">SIM</span>' : ''}${rec}<span><small>GS</small> <b>${gs != null ? Math.round(gs) : '–'}</b></span>
    <span><small>TRK</small> <b>${trk != null ? hdg(trk) : '–'}</b></span><span><small>ALT</small> <b>${aVer != null ? aVer.toLocaleString('es-ES', {useGrouping: 'always'}) : '–'}</b></span>
    <button type="button" class="gcenter gmin" data-ra="min" aria-expanded="false" title="Mostrar la barra completa">▾</button>`; return; }
  bar.innerHTML = `${sim ? '<span class="gsim">SIMULADO</span>' : ''}${rec}<span><small>GS</small> <b>${gs != null ? CV().uv.v(gs) : '–'}</b> ${CV().uv.u}</span>
    <span><small>TRK</small> <b>${trk != null ? hdg(trk) : '–'}</b></span>
    <span>${aRot} <b>${aVer != null ? aVer.toLocaleString('es-ES', {useGrouping: 'always'}) : '–'}</b> ft</span>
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
// la hora del simulador, para el atajo de la hora (horasim.js): ficticia si se ha puesto a mano o se aleja más de 2 min de la de verdad
CV().simHora = {get ms() { return sim && watch === 'sim' ? sim.ms : null; }, get ficticia() { return !!sim && watch === 'sim' && (!!localStorage.getItem(HSIM) || Math.abs(sim.ms - Date.now()) > 12e4); },
  get puesta() { return !!sim && watch === 'sim' && !!localStorage.getItem(HSIM); },      // (puesta a mano: ruta.js calcula con ella)
  pon(t) { if (!sim || !Number.isFinite(t)) return false; sim.ms = t; localStorage.setItem(HSIM, String(t)); simUI(true); return true; },
  real() { if (!sim) return false; sim.ms = Date.now(); localStorage.removeItem(HSIM); simUI(true); return true; }};
// el viento del simulador, si es manual (para la manga del destino)
// estado del avión simulado, para los relojes (relojes.js): velocidad del aire, altitud verdadera, régimen, rumbo, viraje
CV().simEstado = () => {
  if (!sim || watch !== 'sim') return null;
  const pts = CV().guia.ruta?.pts || [], to = rAct != null ? pts[Math.max(0, rAct + 1)] : null;
  const A = CV().aeronaves;
  const d = sim.man && !sim.suelo ? sim.din : null, pito = d ? Math.cos(rad(Math.max(0, Math.hypot(d.al, d.be) - 20))) : 1;       // (muy de lado o en barrena, el pitot no ve todo el aire)
  return {lat: sim.lat, lon: sim.lon, tas: sim.gs, ias: (A ? A.ias(sim.gs, sim.alt) : sim.gs) * pito, ...(d ? {alab: deg(d.bank), cabe: d.cabe, bola: d.bola, be: d.be, nz: d.n, pies: d.pies, giro: d.giro, cruz: CV().aerodinamica.nombre(d), barrena: sim.barr ? sim.barr.lado : null} : {}), alt: sim.alt, vs: sim.pausa ? 0 : sim.vsi || 0, rot: sim.pausa ? 0 : sim.rot || 0,
    vObj: sim.man || (sim.suelo && !sim.despega) ? null : gsBug(), ap: momento(), manda: manda(), vsSel: vsElegido(), vsBug: vsBug(),
    pot: sim.pot, flap: sim.flap, suelo: !!sim.suelo, perdida: !!sim.perdida, aviso: !!sim.aviso, fase: sim.apr ? sim.apr.wps[sim.apr.i].tramo : null, avion: A?.actual.corto,
    hdg: sim.trk, sel: selBug(), crs: puntoAhora() ? brg(sim, puntoAhora()) : to ? guiaAhora(sim)?.trk ?? brg(sim, to) : sim.tyd && !sim.suelo ? sim.tydTrk ?? null : null, guia: puntoAhora() || guiaAhora(sim)?.X || null, punto: puntoAhora() ? cPunto(puntoAhora()) : null, to: to ? {nombre: pname(to), nm: nm(sim, to)} : null,
    gs: sim.gnd?.gs ?? sim.gs, trk: sim.gnd?.trk ?? sim.trk, w: sim.w ? {dir: sim.w.dir, kt: sim.w.kt} : null,
    altSel: altBug(), altRuta: altRutaMeta(), sigueRuta: sim.altModo === 'ruta', nav: !!sim.ap, jefe: jefe(), panel: estadoM(), fd: sim.man && sim.m?.fd ? sim.fdB : null, red: !!(sim.esq && !autoOn()), circuito: !!sim.apr, mot: sim.mot || null, leg: rAct, tyd: sim.tyd ? {campo: pname(sim.tyd.campo), n: sim.tyd.tomas.length, ultima: sim.tyd.ultima} : null};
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
CV().simArrastra = v => { if (sim) { sim.drag = !!v; if (!v) sim.t = Date.now(); } };
// ponerlo a mano a otra altitud (arrastrándolo en el perfil). Si estaba en tierra, queda volando. La altitud elegida pasa a ser esa, salvo que siga la de la ruta: entonces vuelve a ella
CV().simAltura = ft => {
  if (!sim) return; const A = CV().aeronaves; ft = Math.round(Math.max(0, Math.min(19500, ft)) / 10) * 10;
  if (sim.suelo) Object.assign(sim, {suelo: false, cab: false, despega: false, rodando: null, bank: 0, flap: 0, pot: 0.6, gs: Math.max(sim.gs || 0, A.tas(A.actual.crucero * 0.85, ft))});
  const ruta = sim.altModo === 'ruta' && rAct != null && !sim.man; Object.assign(sim, {alt: ft, gam: 0, rep: null, drag: false, pausa: false, t: Date.now()});
  if (!ruta) { sim.altSel = ft; sim.altModo = 'fija'; if (sim.m) { sim.m.altB = ft; if (sim.m.ver === 'ALT') sim.m.alt = ft; } }
  sobreElSuelo(true); cortaTraza(); last = null; snaps = []; simTick(true); if (sim.alt === ft) CV().toast(`Avión a ${ft.toLocaleString('es-ES', {useGrouping: 'always'})} ft.${ruta ? ' Va siguiendo la altitud de la ruta: volverá a ella.' : ''}`, 4000);
};
CV().simColoca = (lat, lon) => { if (!sim) return; Object.assign(sim, {rep: null, lat, lon, drag: false, pausa: false, t: Date.now()}); sobreElSuelo(true); cortaTraza(); last = null; snaps = []; simTick(true); };
// pie: el pedal, de −1 (izquierdo) a 1 (derecho), o null para que coordine él; real: los mandos de verdad, sin ayudante
CV().simMando = (abierto, x = 0, y = 0, {pie = null, real = false} = {}) => {
  if (!sim) return;
  const A = CV().aeronaves;
  if (!abierto) {
    // al cerrarlo, el avión sigue solo: con el rumbo, la altitud y la velocidad que lleve
    if (sim.man) { sim.man = null; sim.fis = sim.din = sim.barr = null; sim.bank = clamp(sim.bank || 0, -1, 1); sim.perdida = sim.aviso = false; sim.sel = n360(sim.trk); sim.altSel = Math.round(sim.alt / 10) * 10; if (!sim.suelo) { sim.vsel = Math.round(Math.max(A.vs(sim.flap) * 1.3, A.ias(sim.gs, sim.alt))); sim.velMan = true; sim.altModo = 'fija'; siembra(); }
      if (sim.tyd) { sim.ap = true; sim.velMan = false; if (sim.suelo && sim.gs < 1) despegar(); }   // en tomas y despegues, sigue el piloto automático
    }
    clearInterval(mandoId); mandoId = null; return;
  }
  // al abrirlo, el avión queda compensado a la velocidad que lleva (con los gases y los flaps que tenga)
  const eraM = conM() && !!sim.m?.ap; CV().aipilot?.tocado('man'); cogeTu(); if (!sim.man) { if (!sim.m) siembra(); Object.assign(sim.m, {ap: false, fd: eraM || sim.m.fd && !sim.m.ap}); }       // (desconectar el AP deja el FD, como en el avión)
  if (!sim.man) { sim.vtrim = Math.max(A.vs(sim.flap) * 1.3, A.ias(sim.gs, sim.alt)); sim.flapC = sim.flap; if (!sim.tyd) sim.apr = null; }
  sim.man = {x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), pie: pie == null ? null : clamp(pie, -1, 1), real}; sim.ap = false;
  if (!mandoId) { let n = 0; mandoId = setInterval(() => { if (++n % 4 === 0 || !sim) simTick(); else if (sim.man?.real) simTick(undefined, true); }, 50); }       // (de verdad, el avión se calcula cada 0,05 s para que la palanca responda; el resto de la app, cada 0,2)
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
  if (Date.now() - metaT > 700) { metaT = Date.now(); metaV = CV().guia.perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct))?.meta ?? CV().guia.ruta?.legAlt?.(Math.max(0, rAct)) ?? null; }
  return metaV == null ? null : Math.round(Math.max(metaV, sim.altModo === 'ruta' ? sim.altMin ?? -Infinity : -Infinity) / 10) * 10;
}
// Cada bug tiene dos valores: la referencia (azul: lo que has elegido o lo que dice la ruta) y, con el piloto automático, lo que él pide en
// este instante (magenta): menos velocidad para subir, la altitud de ese punto del circuito, el régimen del momento, la proa con la deriva…
const apV = () => (sim.ap || conM() && sim.m?.ap) && !sim.man && !(sim.suelo && !sim.despega);
const gsBug = () => conM() && (sim.velMan || sim.m?.lat !== 'NAV') ? sim.vsel ?? 0 : apV() && !sim.velMan && rAct != null ? CV().guia.ruta?.kt?.() ?? sim.vsel ?? 0 : (sim.ap && !sim.velMan ? sim.vBug : sim.vsel) ?? 0;
const selBug = () => { if (conM() && sim.m) return sim.m.dir; const P = CV().guia.ruta?.pts || []; return n360(!apV() || sim.trkObj == null ? sim.sel : rInt && rAct >= 0 && P[rAct + 1] && !sim.apr ? brg(P[rAct], P[rAct + 1]) : sim.trkObj); };   // (cortando la línea, la referencia es el rumbo del tramo)
// el piloto automático manda por encima de tu valor: no va a la velocidad, la altitud, el régimen o el rumbo del bug, sino a otros (para subir,
// en el circuito, por el terreno, cortando la línea del tramo…). La corrección por el viento no cuenta: esa sí sigue tu rumbo
const manda = () => {
  if (conM()) return null;       // (con los modos, lo elegido y lo que se hace se ven en el panel)
  if (!apV()) return null; const m = momento(), cerca = Math.abs(altBug() - sim.alt) < 150, t = sim.trkObj;
  return {gs: Math.abs(m.gs - gsBug()) >= 3, altSel: Math.abs(m.altSel - altBug()) >= 50, vsSel: !cerca && Math.abs(m.vsSel - (vsBug() ?? 0)) >= 100, sel: t != null && Math.abs((t - selBug() + 540) % 360 - 180) >= 3};
};
const momento = () => apV() ? {gs: Math.round(sim.vObj ?? sim.vsel ?? 0), altSel: Math.round((sim.esq?.min ?? sim.altSel ?? sim.alt) / 10) * 10, vsSel: Math.round((sim.vsCmd ?? 0) / 10) * 10, sel: n360(sim.sel)} : null;
const altBug = () => conM() && sim.m ? sim.m.altB : (sim.altModo === 'ruta' || sim.apr ? altRutaMeta() : null) ?? sim.altSel ?? sim.alt;
const sigueAlt = () => { if (sim) { sim.altModo = 'ruta'; metaT = 0; localStorage.setItem('pistalibre-sim-alt', 'ruta'); } };
CV().simAltRuta = () => { if (!sim || rAct == null) return; sigueAlt(); CV().toast(`Altitud: la de la ruta, ${altRutaMeta()?.toLocaleString('es-ES', {useGrouping: 'always'})} ft.`); simUI(true); simTick(true); };
const vsElegido = () => { if (!sim) return null; if (conM() && sim.m) return sim.m.vs; if (sim.vsSel != null) return sim.vsSel; const R = CV().guia.ruta; return (altBug() >= sim.alt ? R?.climbFpm?.() : R?.descFpm?.()) || 500; };
const vsBug = () => { if (!sim || sim.man || sim.suelo) return null; if (conM() && sim.m) return sim.m.ver === 'VS' ? sim.m.vs : sim.m.ver === 'ALT' ? 0 : null; const dA = altBug() - sim.alt; return Math.abs(dA) < 30 ? 0 : Math.sign(dA) * vsElegido(); };
// ---------- quién manda ----------
// Uno solo cada vez: tú (con los mandos o dándole valores al Auto-Pilot), Maverick (aipilot.js) o el vuelo automático (sim.auto: el programa que vuela
// la ruta entera sin IA). Debajo está el Auto-Pilot, que es un aparato: lleva el rumbo o la línea de la ruta (sim.ap), la altitud, el régimen y la
// velocidad que le den, con los modos de más abajo. No tiene criterio: ni rechaza ni cambia lo que se le pide. Las maniobras (despegar, circuito y aterrizar, puntos) solo las hace
// si se le piden (sim.ater: el campo en el que aterrizar) o si manda el vuelo automático. Los sensores avisan a quien mande y no tocan nada; la
// excepción es la red de seguridad contra el terreno, que se enciende y se apaga
const KAUT = 'pistalibre-sim-auto', KRED = 'pistalibre-sim-red';
const autoOn = () => !!sim?.auto && !sim.man && !CV().aipilot?.on && (!!sim.tyd || rAct != null && !!(sim.ap || sim.suelo));       // (si no va siguiendo una ruta, no hay nada que volar solo: mandas tú)
const jefe = () => CV().aipilot?.on ? 'ia' : autoOn() ? 'auto' : 'tu';
const destino = () => CV().byId?.[CV().guia.ruta?.pts?.at(-1)?.id] || null;
const circOk = () => autoOn() || sim?.ater != null && sim.ater === CV().guia.ruta?.pts?.at(-1)?.id;       // ¿se hace el circuito al llegar?
const red = () => localStorage.getItem(KRED) || 'ia';       // 'no', 'ia' (con Maverick) o 'si' (también cuando mandas tú)
const redOn = () => !sim.man && (red() === 'si' || red() === 'ia' && jefe() === 'ia');
// has tocado algo: el avión es tuyo. El Auto-Pilot sigue con lo que tenga puesto
// ---------- el Auto-Pilot: sus modos ----------
// Los de un panel de avioneta (el modo «experto» del Dynon SkyView). ap: conectado (vuela él); fd: solo enseña lo que haría.
// De lado: ROLL (el alabeo que haya), HDG (proa al rumbo elegido), TRK (derrota sobre el suelo, corrige el viento) y NAV (la línea de la ruta; si no está
// centrada, se arma y la coge al llegar). En vertical: ALT (la altitud del momento), VS, IAS (sube o baja manteniendo la velocidad) y VNAV (las altitudes de la
// ruta). Con VS e IAS, la altitud elegida se arma sola y se captura; si la elegida queda al otro lado, no se avisa ni se corrige: es un aparato.
// sim.ap (sigue la ruta) y sim.altModo === 'ruta' son NAV y VNAV por dentro. Con «mano», los mismos ejes los llevan las manos de Maverick
const maniobra = () => !!sim && !sim.man && !!(sim.suelo || sim.apr || sim.sale && !sim.sale.hecho && sim.ap);       // despegar o hacer el circuito: no son modos
const conM = () => !!sim && !autoOn() && !sim.tyd && !maniobra() && (!sim.man || !!sim.m?.fd);
function siembra() {       // los modos que equivalen a lo que el avión lleva ahora
  sim.mOn = true; if (jefe() === 'tu') sim.velMan = true;       // (la velocidad es la elegida: el Auto-Pilot no la cambia para subir)
  const vS = sim.man ? null : vsBug0(), alt = Math.round((sim.altSel ?? sim.alt) / 10) * 10, lejos = Math.abs(alt - sim.alt) > 100;
  sim.m = {ap: !sim.man, fd: !sim.man, lat: sim.ap && rAct != null ? 'NAV' : 'HDG', navA: false, dir: n360(sim.trk), bank: 0, ver: sim.altModo === 'ruta' && rAct != null ? 'VNAV' : lejos ? 'VS' : 'ALT', altB: Math.round((altRutaMeta() && sim.altModo === 'ruta' ? altRutaMeta() : alt) / 10) * 10, alt, vs: lejos ? vS || Math.sign(alt - sim.alt) * 500 : 0};
}
const vsBug0 = () => { const R = CV().guia.ruta, d = (sim.altSel ?? sim.alt) - sim.alt; return Math.round((Math.abs(d) < 30 ? 0 : Math.sign(d) * (sim.vsSel ?? ((d > 0 ? R?.climbFpm?.() : R?.descFpm?.()) || 500))) / 10) * 10; };
const aplicaM = () => { const m = sim.m; if (!sim.man) sim.ap = m.lat === 'NAV'; sim.altModo = m.ver === 'VNAV' ? 'ruta' : 'fija'; metaT = 0; sim.uiPend = true; };
const haciaB = m => m.ver === 'VS' ? (m.altB - sim.alt) * m.vs > 0 : m.ver === 'IAS' && Math.abs(m.altB - sim.alt) > 20;       // ¿se va hacia la altitud elegida? (armada)
// lo que piden los modos en este momento: proa, giro, régimen. pts: la ruta
function modos(pts, w, A, h) {
  const m = sim.m, ft = v => v.toLocaleString('es-ES', {useGrouping: 'always'}), g = {sel: null, rot: null, vs: 0, porVel: false, pot: null, bank: null};
  if (!sim.man) {       // algo de fuera (un «directo a», quitar la ruta) ha cambiado lo que se sigue
    if (m.lat === 'NAV' && (!sim.ap || rAct == null)) { m.lat = 'HDG'; m.dir = n360(sim.sel); } else if (m.lat !== 'NAV' && sim.ap) { m.lat = 'NAV'; m.navA = false; m.g180 = null; }
  } else if (m.lat === 'NAV' && rAct == null) { m.lat = 'HDG'; m.dir = n360(sim.trk); }
  if (m.ver === 'VNAV' && (sim.altModo !== 'ruta' || rAct == null)) { m.ver = 'ALT'; m.alt = Math.round((sim.altSel ?? sim.alt) / 10) * 10; sim.altModo = 'fija'; } else if (m.ver !== 'VNAV' && sim.altModo === 'ruta' && rAct != null) m.ver = 'VNAV';
  if (rAct == null) m.navA = false;
  if (m.navA) {       // NAV armado: coge la línea con el viraje justo para no pasarse
    const a = rAct >= 0 ? pts[rAct] : null, b = pts[Math.max(0, rAct + 1)], r = a && b ? respecto(sim, a, b) : null, c = r ? Math.abs((brg(a, b) - (sim.gnd?.trk ?? sim.trk) + 540) % 360 - 180) : 0;
    if (!r || Math.abs(r.xt) < Math.max(0.15, sim.gs / 60 / Math.PI * (1 - Math.cos(rad(Math.min(90, c)))) + 0.05)) { m.navA = false; m.lat = 'NAV'; m.g180 = null; if (r) rInt = {ang: 45, cap: true, capV: true}; m.brilla = Date.now(); aplicaM(); }
  }
  // ---- de lado
  const V = Math.max(10, sim.gs * A.KT);
  if (m.g180 != null) { const q = (sim.trk - m.g180 + 360) % 360; if (q > 90 && q < 200) g.sel = n360(sim.trk - 90); else m.g180 = null; }
  if (g.sel != null) { /* media vuelta por la izquierda */ }
  else if (m.lat === 'ROLL') { g.bank = m.bank; if (Math.abs(m.bank) < 0.5) g.sel = sim.trk; else { g.sel = (sim.trk + Math.sign(m.bank) * 90 + 360) % 360; g.rot = Math.abs(deg(A.G * Math.tan(rad(m.bank)) / V)); } }
  else if (m.lat === 'NAV') { if (sim.man) { const to = pts[Math.max(0, rAct + 1)]; g.sel = proaPara(guiaAhora(sim)?.trk ?? brg(sim, to), w); } }
  else g.sel = m.lat === 'TRK' ? proaPara(m.dir, w) : m.dir;
  // ---- en vertical, y la captura de la altitud elegida
  if ((m.ver === 'VS' || m.ver === 'IAS') && haciaB(m)) { const d = m.altB - sim.alt; if (Math.abs(d) < 25 || Math.abs(d) * 5 < Math.abs(sim.vsi || 0) && d * (sim.vsi || 0) > 0) { m.ver = 'ALT'; m.alt = m.altB; m.brilla = Date.now(); if (m.vTras) { sim.vsel = m.vTras; m.vTras = null; } } }
  else if (m.ver === 'IAS') { m.ver = 'ALT'; m.alt = m.altB; }
  if (m.ver === 'VNAV') { g.vs = vsAltitud(pts); }
  else if (m.ver === 'ALT') { sim.altSel = m.alt; g.vs = clamp((m.alt - sim.alt) * 5, -700, 700); }
  else if (m.ver === 'VS') { sim.altSel = haciaB(m) ? m.altB : Math.max(0, Math.round(sim.alt + m.vs / 3)); g.vs = m.vs; }
  else { sim.altSel = m.altB; g.porVel = true; g.pot = m.altB > sim.alt ? 1 : 0.12; g.vs = clamp(A.caida(sim.vsel, sim.flap, g.pot, sim.alt), -2000, 2000); }
  // ---- a mano (Maverick): hasta donde haya dicho
  const M = m.mano;
  if (M && h) {
    M.seg = (M.seg || 0) + h; if (M.trk != null) M.giro = (M.giro || 0) + ((sim.trk - M.trk + 540) % 360 - 180); M.trk = sim.trk;
    const f = M.grados && Math.abs(M.giro) >= M.grados ? `has virado ${M.grados}°` : M.alt != null && (M.alt - M.alt0) * (M.alt - sim.alt) <= 0 ? `estás a ${ft(M.alt)} ft` : M.seg >= M.max ? `han pasado ${Math.round(M.seg)} segundos` : null;
    if (f) { m.mano = null; m.lat = 'HDG'; m.dir = n360(sim.trk); m.ver = 'ALT'; m.alt = Math.round(sim.alt / 10) * 10; aplicaM(); CV().aipilot.aviso(`Has acabado la maniobra a mano: ${f}. Estás nivelado, a rumbo ${hdg(sim.trk)} y ${ft(m.alt)} ft.`); }
  }
  return g;
}
// los botones del panel. deQuien: 'ia' si los pulsa Maverick
function boton(k, deQuien) {
  if (!sim) return null; const di = (t, ms = 3500) => { if (deQuien !== 'ia') CV().toast(t, ms); return t; }, A = CV().aeronaves, mio = deQuien !== 'ia';
  if (sim.suelo) return di('El Auto-Pilot se usa en el aire. Despega primero.');
  if (mio) { CV().aipilot?.tocado('ap'); cogeTu(); }
  sim.finR = 0; if (sim.tyd) { finTyd(); sim.ap = false; }
  if (k === 'GA') { if (CV().mando.alAire()) return 'Motor y al aire.'; }
  if (k === 'ATERR') { const v = !sim.ater; const c = CV().mando.aterriza(v); return v ? c && di(`A aterrizar en ${pname(c)}.`) : di('Ya no aterrizas: el Auto-Pilot sigue la ruta.'); }
  if (maniobra()) { sim.ater = null; sim.apr = sim.rep = sim.sale = null; sim.altModo = 'fija'; sim.altSel = Math.round(sim.alt / 10) * 10; sim.ap = false; sim.m = null; }
  if (!sim.m) siembra();
  const m = sim.m, vs = Math.round((sim.vsi || 0) / 10) * 10, ias = Math.round(A.ias(sim.gs, sim.alt)), b = Math.round(deg(sim.bank || 0)), ini = !m.ap && !m.fd, r3 = v => String(Math.round(v) || 360).padStart(3, '0');
  m.g180 = k === '180' ? m.g180 : null; m.mano = null;
  const base = () => { m.lat = 'ROLL'; m.bank = Math.abs(b) < 6 ? 0 : clamp(b, -30, 30); m.navA = false; m.ver = 'VS'; m.vs = Math.abs(vs) < 80 ? 0 : clamp(vs, -2000, 2000); };
  if (ini) base();       // sin nada puesto: lo que lleve el avión
  let t = null;
  if (k === 'AP') {
    if (m.ap && !sim.man) { m.ap = false; m.fd = true; aplicaM(); if (mio) document.querySelector('.simwin [data-w="mando"]')?.click(); return di('Auto-Pilot desconectado: tuyo el avión. El FD te sigue enseñando lo que haría.', 4500); }
    if (sim.man) { const c = {...m}; document.querySelector('.simwin [data-w="mando"]')?.click(); if (sim.man) CV().simMando(false); sim.m = {...c, ap: true, fd: true}; } else m.ap = m.fd = true; t = 'Auto-Pilot conectado.';
  } else if (k === 'FD') { if (m.ap && !sim.man) return di('Con el Auto-Pilot conectado, el FD va siempre.'); m.fd = !m.fd; t = m.fd ? 'FD: las barras te dicen cómo llevar el avión.' : 'FD apagado.'; }
  else if (k === 'LEVEL') { if (sim.man) { document.querySelector('.simwin [data-w="mando"]')?.click(); if (sim.man) CV().simMando(false); } Object.assign(sim.m, {ap: true, fd: true, lat: 'ROLL', bank: 0, navA: false, ver: 'VS', vs: 0}); t = 'LEVEL: alas y morro nivelados.'; }
  else {
    if (!m.ap) m.fd = true;
    if (k === '180') { const c = n360(sim.trk + 180); m.lat = 'TRK'; m.navA = false; m.dir = c; m.g180 = c; if (m.ver !== 'ALT') { m.ver = 'ALT'; m.alt = Math.round(sim.alt / 10) * 10; } t = `Media vuelta por la izquierda, a ${r3(c)}°, manteniendo la altitud.`; }
    else if (k === 'HDG' || k === 'TRK') { if (m.lat === k && !m.navA && !ini) { m.lat = 'ROLL'; m.bank = 0; t = `${k} quitado: alas niveladas.`; } else { m.lat = k; m.navA = false; t = k === 'HDG' ? `HDG: proa al rumbo elegido, ${r3(m.dir)}°.` : `TRK: derrota ${r3(m.dir)}° sobre el suelo, corrigiendo el viento.`; } }
    else if (k === 'NAV') { if (m.navA) { m.navA = false; t = 'NAV desarmado.'; } else if (m.lat === 'NAV') { m.lat = 'HDG'; m.dir = n360(sim.trk); t = 'Deja la ruta y mantiene este rumbo.'; } else if (rAct == null) return di('NAV sigue la ruta activa: actívala antes en «Ruta».', 4500); else { m.navA = true; const p = CV().guia.ruta.pts, r = rAct >= 0 ? respecto(sim, p[rAct], p[rAct + 1]) : null; t = r && Math.abs(r.xt) > 0.5 ? `NAV armado: la línea está a ${n1(Math.abs(r.xt))} NM por la ${r.xt > 0 ? 'izquierda' : 'derecha'}. Vuela hacia ella y la coge solo.` : 'NAV: sigue la ruta.'; } }
    else if (k === 'ALT') { m.ver = 'ALT'; m.alt = Math.round(sim.alt / 10) * 10; t = `ALT: mantiene ${m.alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft.`; }
    else if (k === 'VS') { m.ver = 'VS'; m.vs = Math.round(clamp(vs, -2000, 2000) / 100) * 100; t = `VS: ${m.vs} ft/min. Cámbialo con NOSE.`; }
    else if (k === 'IAS') { m.ver = 'IAS'; sim.vsel = ias; sim.velMan = true; if (Math.abs(m.altB - sim.alt) < 60) return m.ver = 'ALT', m.alt = m.altB, aplicaM(), di('IAS sube o baja hasta la altitud elegida, y ya estás en ella. Elige antes otra altitud.', 5000); t = `IAS: ${m.altB > sim.alt ? 'sube' : 'baja'} a ${CV().uv.txt(ias)} hasta ${m.altB.toLocaleString('es-ES', {useGrouping: 'always'})} ft.`; }
    else if (k === 'VNAV') { if (rAct == null) return di('VNAV lleva las altitudes de la ruta activa: actívala antes en «Ruta».', 4500); if (m.ver === 'VNAV') { m.ver = 'ALT'; m.alt = Math.round(sim.alt / 10) * 10; } else m.ver = 'VNAV'; t = m.ver === 'VNAV' ? 'VNAV: las altitudes de la ruta.' : `ALT: mantiene ${m.alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft.`; }
    else if (k === 'UP' || k === 'DN') { const s = k === 'UP' ? 1 : -1; if (m.ver === 'VS') m.vs = clamp(m.vs + 100 * s, -2000, 2000); else if (m.ver === 'IAS') sim.vsel = Math.max(Math.ceil(A.vs(0) * 1.3), Math.min(A.actual.vne - 5, Math.round(sim.vsel) - s)); else if (m.ver === 'ALT') m.alt += 10 * s; else return di('NOSE solo vale con VS, IAS o ALT.'); }
  }
  aplicaM(); if (t && k !== 'UP' && k !== 'DN') di(t); return t || 'hecho';
}
// lo que enseña el panel
const estadoM = () => { if (!sim) return null; const m = sim.m, v = conM() || sim.man; if (!m || !v || autoOn()) return {ap: false, fd: false, txt: sim.tyd ? 'Tomas y despegues' : sim.suelo ? 'En tierra' : maniobra() ? sim.sale?.plan?.i ? 'Saliendo' : sim.apr ? `Aterrizando · ${sim.apr.wps[sim.apr.i].tramo}` : 'Despegando' : '', circ: !!sim.apr, ater: !!sim.ater};
  return {ap: m.ap && !sim.man, fd: m.fd, lat: m.lat, navA: m.navA, ver: m.ver, altA: haciaB(m), altB: m.altB, alt: m.alt, vs: m.vs, dir: m.dir, bank: m.bank, g180: m.g180, mano: !!m.mano, brilla: Date.now() - (m.brilla || 0) < 10e3, circ: false, ater: !!sim.ater}; };
function cogeTu() { if (sim?.esq) { sim.esq = null; sim.redDicha = false; sim.redNo = Date.now() + 30e3; }       // (si estaba actuando la red, la dejas fuera medio minuto)
  if (!autoOn()) { if (sim) sim.auto = false; return; } const v = gsBug(); sim.auto = false; sim.ater = null; if (!sim.suelo && !sim.tyd) { sim.vsel = v || sim.vsel; sim.velMan = true; siembra(); } sim.uiPend = true; CV().toast('Mandas tú. El Auto-Pilot sigue con los modos que ves en el panel; despegar y aterrizar, si se lo pides.', 5000); }
CV().mando = {
  boton(k, q) { const t = boton(k, q); simUI(true); simTick(true); return t; }, get modos() { return estadoM(); }, valores({dir, alt, vs}) { if (!sim) return; if (!sim.m) siembra(); if (dir != null) sim.m.dir = n360(dir); if (alt != null) sim.m.altB = alt; if (vs != null) sim.m.vs = clamp(vs, -2000, 2000); }, get hay() { return !!sim; },
  // las manos de Maverick: un viraje, una subida… sin Auto-Pilot, hasta donde diga
  aMano({alabeo = 0, vs = 0, grados, alt, segundos}) { if (!sim || sim.suelo || sim.man) return false; if (maniobra()) { sim.ater = null; sim.apr = sim.rep = sim.sale = null; sim.ap = false; } if (!sim.m) siembra(); const m = sim.m; Object.assign(m, {ap: false, fd: false, lat: 'ROLL', navA: false, g180: null, bank: clamp(alabeo, -45, 45), ver: 'VS', vs: clamp(vs, -2000, 2000), altB: alt ?? m.altB, mano: {grados: grados || 0, alt: alt ?? null, alt0: sim.alt, max: clamp(segundos || 120, 5, 600)}}); aplicaM(); simUI(true); return true; },
  get jefe() { return sim ? jefe() : null; }, get ater() { return !!sim && circOk() && !autoOn(); }, get circuito() { return !!sim?.apr; }, get fin() { return sim && !sim.ap && !sim.ater && !sim.suelo && sim.finR || 0; }, get destino() { return destino(); },
  // 'auto': el programa · 'tu': tú, con el Auto-Pilot
  pon(q, guarda = true) { if (!sim) return; CV().aipilot?.on && CV().aipilot.para('Lo has quitado.'); if (sim.man) document.querySelector('.simwin [data-w="mando"]')?.click(); sim.auto = q === 'auto'; if (q !== 'auto') { sim.ater = null; sim.velMan = true; if (!sim.suelo) siembra(); } if (guarda) localStorage.setItem(KAUT, q === 'auto' ? '1' : '0');
    if (q === 'auto' && rAct != null) { if (sim.suelo) despegar(); else { sim.ap = true; sim.velMan = false; sim.apr = null; sigueAlt(); } } simUI(true); simTick(true); },
  // la maniobra de aterrizar: circuito y toma en el destino de la ruta o, sin ruta, en el campo más cercano con pista. Con v = false, se anula
  aterriza(v = true) {
    if (!sim) return null; if (!v) { sim.ater = null; sim.apr = sim.rep = null; simUI(true); return null; }
    if (sim.suelo) return null; let c = rAct != null ? destino() : null; if (!c || !eligePista(c, simViento())) { c = campoTyd(); if (!c) { CV().toast('No hay ningún campo con pista cerca del avión.'); return null; } CV().directoA(c); }
    sim.ap = true; sim.ater = c.id; sim.velMan = false; simUI(true); simTick(true); return c;
  },
  // motor y al aire: se deja la final y se da otra vuelta al circuito
  alAire() { const Q = sim?.apr; if (!Q || sim.suelo) return false; Q.idas = (Q.idas || 0) + 1; sim.depF = {alt: Q.e, n: 1}; decir('Motor y al aire.'); porRadio(Q.to, `motor y al aire, pista ${Q.rw.id}`); Object.assign(sim.apr, planCircuito(Q.to, Q.rw, CV().aeronaves.actual, 'aire', null, Q.op), {idas: Q.idas}); sim.uiPend = true; return true; },
  get red() { return red(); }, set red(v) { localStorage.setItem(KRED, v); }
};
// los valores elegidos (bugs) para el PFD, y ponerlos desde él (rueda o arrastre sobre las cintas)
document.addEventListener('unidadvel', () => { if (lastE) onPos(lastE); });
// «ponte a esta velocidad», para la lista de chequeo: en el circuito, hasta el tramo siguiente, que tiene la suya; fuera, la elegida. A mano, gases y compensador para esa velocidad: la altitud la lleva el piloto
CV().simVel = v => {
  if (!sim || sim.suelo) return false; const A = CV().aeronaves; v = Math.max(Math.ceil(A.vs(sim.flap) * 1.3), Math.min(A.actual.vne - 5, Math.round(v)));
  if (sim.man) { const ias = A.ias(sim.gs, sim.alt), p = A.gasesPara(A.resistencia(v, sim.flap, 1), A.tas(v, sim.alt), sim.alt); sim.pot = clamp(ias > v ? p * 0.8 : p + 0.15, 0, 1); sim.vtrim = v; sim.flapC = sim.flap; }
  else if (sim.apr) sim.pideV = {v, t: sim.apr.wps[sim.apr.i].tramo}; else { sim.vsel = v; sim.velMan = true; }
  CV().log?.('sim', `velocidad pedida desde la lista: ${v} kt`); simUI(true); return true;
};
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
// dónde van los mandos (relojes.js): x, a la derecha; y, hacia ti (morro arriba); pies, a la derecha. Si los llevas tú, la palanca es la tuya; si no, la que haría falta para
// lo que el avión está haciendo. En los pies, lo que coordina el alabeo y, rodando, lo que aguanta el viento de lado (el morro se va hacia el viento: pie contrario)
CV().simPalancas = () => {
  if (!sim) return null; const m = sim.man, P = m ? {x: m.x, y: -m.y} : sim.pal || {x: 0, y: 0}, w = sim.w, q = !!sim.suelo, l = w && w.kt >= 1 ? w.kt * Math.sin(rad(w.dir - sim.trk)) : 0;
  if (m && !q && sim.din) return {x: clamp(sim.din.x, -1, 1), y: clamp(P.y, -1, 1), pies: clamp(sim.din.pies, -1, 1), pot: clamp(sim.pot ?? 0, 0, 1), flap: sim.flap || 0};
  return {x: clamp(P.x, -1, 1), y: clamp(P.y, -1, 1), pies: q && m?.pie != null ? m.pie : q ? sim.gs < 2 ? 0 : clamp(-l / 25 + (m ? P.x * 0.6 : 0), -1, 1) : clamp(P.x * 0.5, -1, 1), pot: clamp(sim.pot ?? 0, 0, 1), flap: sim.flap || 0};
};
CV().simAvion = () => sim ? {pot: sim.pot, flap: sim.flap, vtrim: sim.vtrim == null ? null : Math.round(vComp(CV().aeronaves)), suelo: !!sim.suelo} : null;
const lerpA = (a, b, f) => ((a + (((b - a) % 360 + 540) % 360 - 180) * f) % 360 + 360) % 360;
// ---------- vuelo real: el mismo estado que el simulador, hecho con el GPS, para la vista 3D y su PFD ----------
// Velocidad: la del GPS sobre el suelo (no hay pitot: el PFD lo marca «GPS»); altitud: la del GPS; régimen vertical
// y régimen de viraje, de las diferencias entre posiciones (suavizadas); alabeo y cabeceo salen de ellos, como en el
// simulador (el teléfono no sabe la actitud del avión)
let rPrev = null, rEst = null, rSnaps = [];
function realPaso(p, gs, trk, alt, t, U) {
  let vs = rEst?.vs ?? 0, rot = rEst?.rot ?? 0;
  if (rPrev) {
    const dt = (t - rPrev.t) / 1000, b = U?.como === rPrev.como && (U?.como === 'baro' || U?.como === 'dynon') && rPrev.pa != null, h1 = b ? U.pa : alt, h0 = b ? rPrev.pa : rPrev.alt;      // (con barómetro, el régimen sale de él, como en un variómetro)
    if (dt >= 0.5 && dt < 30) {
      if (h1 != null && h0 != null) vs = vs * 0.6 + (h1 - h0) / dt * 60 * 0.4;
      if (trk != null && rPrev.trk != null) rot = rot * 0.6 + (((trk - rPrev.trk + 540) % 360) - 180) / dt * 0.4;
    } else { vs = 0; rot = 0; }
  }
  if (!(gs > 15)) rot = 0;
  rot = Math.max(-6, Math.min(6, rot));
  rPrev = {t, alt, trk, como: U?.como, pa: U?.como === 'baro' || U?.como === 'dynon' ? U.pa : null};
  const pts = CV().guia.ruta?.pts || [], to = rAct != null ? pts[Math.max(0, rAct + 1)] : null, v = gs ?? 0;
  rEst = {real: true, lat: p.lat, lon: p.lon, tas: v, ias: v, gs: v, alt: alt ?? rEst?.alt ?? 0, ind: U?.ind ?? null, como: U?.como ?? null, qnh: U?.ind == null ? null : U.q, vs: Math.round(vs), rot,
    hdg: trk ?? rEst?.hdg ?? 0, trk: trk ?? rEst?.trk ?? 0, sel: null, crs: to ? guiaAhora(p)?.trk ?? brg(p, to) : null, guia: guiaAhora(p)?.X || null, to: to ? {nombre: pname(to), nm: nm(p, to)} : null,
    w: null, altSel: null, vObj: null, vsSel: null, vsBug: null, leg: rAct, suelo: v < 25, avion: 'GPS'};
  CV().sensores?.pon(rEst);      // lo que mida el avión, si hay sensores conectados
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
  const meta = mandoId ? sim?.man?.real ? 130 : 350 : 1000; retraso += Math.max(-dR * 0.5, Math.min(dR * 0.5, meta - retraso));
  const T = ahoraR - retraso, n = snaps.length;
  let A = snaps[0], B = snaps[0];
  if (T >= snaps[n - 1].t) A = B = snaps[n - 1];
  else for (let i = n - 1; i > 0; i--) if (snaps[i - 1].t <= T) { A = snaps[i - 1]; B = snaps[i]; break; }
  const f = B.t > A.t ? Math.max(0, Math.min(1, (T - A.t) / (B.t - A.t))) : 1, o = {...B};
  for (const k of ['lat', 'lon', 'tas', 'ias', 'alt', 'ind', 'vs', 'rot', 'gs', 'pot']) if (B[k] != null && A[k] != null) o[k] = A[k] + (B[k] - A[k]) * f;
  for (const k of ['hdg', 'trk']) if (B[k] != null && A[k] != null) o[k] = lerpA(A[k], B[k], f);
  if (!real && B.alab != null) { for (const k of ['cabe', 'bola', 'be', 'nz', 'pies', 'giro']) if (A[k] != null) o[k] = A[k] + (B[k] - A[k]) * f; if (A.alab != null) o.alab = (lerpA(A.alab, B.alab, f) + 180) % 360 - 180; }
  o.turb = real ? null : turb(); if (o.turb && o.alab != null && !real) { o.alab += o.turb.bank; o.cabe += o.turb.pitch; } if (real) CV().sensores?.pon(o);
  return o;
};
function snapsSim() { return snaps; }
// plegar el panel del simulador (en el móvil, al abrir los relojes)
CV().simPliega = v => { if (!simBar || !sim || CV().simwin) return; simBar.classList.toggle('plegado', v); localStorage.setItem('pistalibre-sim-plegado', v ? '1' : ''); simUI(); };
// un viento prestado (para practicar): no se guarda, y devuelve el que había para volver a ponerlo
CV().simPonViento = o => { if (!sim) return null; const a = {m: sim.viento, d: sim.wdir, k: sim.wkt}; sim.viento = o.m; if (o.d != null) sim.wdir = o.d; if (o.k != null) sim.wkt = o.k; simUI(true); return a; };
CV().simViento = () => sim && watch === 'sim' && sim.viento === 'manual' ? {dir: sim.wdir, kt: sim.wkt, src: 'viento del simulador'} : null;
const mueve = (p, b, d) => {
  const δ = d / R_NM, θ = rad(b), φ1 = rad(p.lat), λ1 = rad(p.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return {lat: deg(φ2), lon: deg(λ2)};
};
const n360 = v => ((Math.round(v) % 360) + 360) % 360;
// pon: los litros que diga (Maverick o la lista de chequeo). Sin simulador en marcha, son con los que empezará el próximo
CV().simMotor = {pon: l => { const cap = CV().aeronaves.actual.combustible, v = Math.max(0, Math.min(cap, Math.round(l))); if (sim?.mot) { ponComb(v); simUI(true); } else localStorage.setItem('pistalibre-sim-comb', String(v || 60)); return {litros: v, caben: cap, enMarcha: !!sim}; }, get litros() { return sim?.mot ? Math.round(sim.mot.comb) : null; },
  // para practicar un fallo de motor: se para (con gasolina) y se vuelve a arrancar
  get parado() { return !!sim?.mot?.parado; }, para(calla) { if (!sim?.mot || sim.suelo || sim.mot.parado) return false; sim.mot.parado = true; CV().log?.('sim', `motor parado para practicar, a ${Math.round(sim.alt)} ft`); decir('Motor parado.', 1); if (!calla) CV().toast(`Motor parado. Primero, la velocidad: ${CV().uv.txt(CV().aeronaves.mejorPlaneo())}. Después, el campo.`, 9000, {grave: 'motor', vale: () => !!sim?.mot?.parado, boton: ['Arrancarlo', () => CV().simMotor.arranca()]}); simUI(true); return true; },
  arranca() { if (!sim?.mot?.parado) return false; sim.mot.parado = false; CV().aeronaves.sinMotor = sim.mot.comb <= 0; if (!sim.suelo) sim.pot = Math.max(sim.pot || 0, 0.6); CV().log?.('sim', 'motor en marcha'); decir(sim.mot.comb > 0 ? 'Motor en marcha.' : 'No arranca: no hay combustible.', 1); simUI(true); return true; },
  llena: () => CV().simMotor.pon(CV().aeronaves.actual.combustible), calienta: () => { const m = sim?.mot; if (m) { if (m.ta != null) m.ta = Math.max(m.ta, 75); m.tw = Math.max(m.tw, CV().aeronaves.actual.rpm.dosT ? 68 : 80); simUI(true); } }};       // (para la lista de chequeo)
const ponComb = v => { if (!sim?.mot || !Number.isFinite(v)) return; sim.mot.comb = Math.max(0, Math.min(CV().aeronaves.actual.combustible, Math.round(v))); localStorage.setItem('pistalibre-sim-comb', String(sim.mot.comb || 60)); };
const XS = [1, 2, 5, 10, 20, 50];   // a cuánto va el tiempo del simulador
CV().simX = {XS, get x() { return sim?.x || 1; }, pon: x => { if (sim && XS.includes(x)) { sim.x = x; simUI(true); simTick(true); } }};
// lo que eliges en el simulador se recuerda para la próxima vez: la hora, la velocidad, la altitud y el régimen vertical
const HSIM = 'pistalibre-sim-hora', horaSim = () => { const g = +localStorage.getItem(HSIM); return g ? CV().cuando.misma(g) : null; };
function simStart() {
  CV().caja?.fin();                                    // si se estaba grabando un vuelo real, se cierra
  const d0 = last ? null : CV().simDonde?.(), c = d0 ? {lat: d0.lat, lng: d0.lon} : map.getCenter(), g = CV().gpsPos, dep = CV().guia.ruta?.pts?.length >= 2 ? CV().guia.ruta.dep : Date.now();
  paraWatch(); localStorage.removeItem('pistalibre-gps');   // (al volver a abrir la app solo se reanuda un vuelo real)
  // gs: velocidad del avión (TAS); sel: rumbo elegido; trk: rumbo (proa) actual. Con viento, la trayectoria y la velocidad
  // sobre el suelo que da el «GPS» salen del triángulo de velocidades.
  const v0 = JSON.parse(localStorage.getItem('pistalibre-sim-viento') || '{}');
  const A = CV().aeronaves, alt = g?.alt > 0 ? Math.round(g.alt / 100) * 100 : d0?.alt || +localStorage.getItem('pistalibre-sim-altsel') || 3000, v0kt = last?.gs > 40 ? Math.min(A.actual.vno, Math.round(last.gs)) : Math.max(Math.ceil(A.vs(0) * 1.3), Math.min(A.actual.vne - 5, +localStorage.getItem('pistalibre-sim-vel') || A.actual.crucero));
  sim = {lat: last?.lat ?? c.lat, lon: last?.lon ?? c.lng, gs: A.tas(v0kt, alt), vsel: v0kt, pot: 0.6, flap: 0, gam: 0, bank: 0, suelo: false, alt,
    trk: n360(last?.trk ?? d0?.trk ?? 0), sel: n360(last?.trk ?? d0?.trk ?? 0), x: 1, altModo: rAct != null || localStorage.getItem('pistalibre-sim-alt') === 'ruta' ? 'ruta' : 'fija', altSel: null, ap: rAct != null, auto: localStorage.getItem(KAUT) !== '0', ater: null, pausa: false, t: Date.now(),
    ms: horaSim() ?? Math.max(Date.now(), dep), vsSel: +localStorage.getItem('pistalibre-sim-vs') || null, viento: v0.m || 'no', wdir: v0.d ?? 270, wkt: v0.k ?? 15, w: null, gnd: null, turb: turbPct(), tau: turbTau()};
  snaps = [];
  sobreElSuelo(false);
  trail?.remove(); trail = null;   // (el color de la traza: naranja, simulada; azul, real)
  watch = 'sim'; last = null; track = [[]]; plane?.remove(); plane = null; follow = true;
  simBar = simBar || Object.assign(document.createElement('div'), {className: 'simbar'});
  if (!CV().simwin) CV().dock(simBar, 3);         // con la ventana única del simulador, sus controles van en «Escenario»
  simBar.classList.toggle('plegado', !!localStorage.getItem('pistalibre-sim-plegado'));
  const paso = (k, d, ar, al, mn, mx, st) => `<span class="sst"><button type="button" data-s="${k}:-${d}" aria-label="${ar}">−</button><input data-k="${k}" type="number" min="${mn}" max="${mx}" step="${st}" inputmode="numeric"><button type="button" data-s="${k}:${d}" aria-label="${al}">+</button></span>`;
  simBar.innerHTML = `<div class="thead"><b class="stit">🕹 Simulador</b><button type="button" class="tmin" data-s="plegar" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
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
    <h4>El avión en vuelo</h4>
    <span class="scomb" title="Litros en los depósitos al empezar o al repostar">Combustible ${paso('comb', 5, 'Menos combustible', 'Más combustible', 0, CV().aeronaves.actual.combustible, 1)} L</span>
    <label class="salt" title="Altitud: la que pongas, o la planificada en la ruta (con sus subidas y bajadas)">Altitud <select data-k="altModo"><option value="fija">Fija</option><option value="ruta">La de la ruta</option></select> ${paso('altSel', 10, 'Bajar', 'Subir', 0, 19500, 10)} ft</label>
    <label class="sq" title="Velocidad indicada que mantiene el avión (con los gases): sin el mando. En tierra, dar velocidad es despegar">VEL ${paso('gs', 1, 'Menos velocidad', 'Más velocidad', 0, 560, 1)} <span class="uvel">${CV().uv.u}</span></label>
    <label class="sq" title="Régimen vertical (VS) con el que subir o bajar a la altitud elegida, en ft/min (sin tocarlo, el de la ruta)">VS ${paso('vsSel', 10, 'Menos régimen', 'Más régimen', 100, 2000, 10)} ft/min</label>
    <label class="sq" title="Rumbo de la proa (con viento, la trayectoria se desvía: la ves en TRK)">RUMBO ${paso('sel', 1, 'Girar a la izquierda', 'Girar a la derecha', 0, 359, 1)}°</label>
    <span class="sbtns"><button type="button" data-s="ap" title="Pone rumbo al punto al que vas de la ruta activada, corrigiendo la deriva">Piloto auto</button>
    <select data-k="x" title="Velocidad de la simulación">${XS.map(x => `<option value="${x}">×${x}</option>`).join('')}</select>
    <button type="button" data-s="pausa">⏸ Pausa</button>
    <button type="button" data-s="relojes" title="Los relojes del avión simulado: clásicos o pantalla digital (escuela)">⏲ Relojes</button>
    <button type="button" data-s="vista" title="Vista 3D desde la cabina: relieve, ruta y aeródromos (escuela)">🏔 Vista 3D</button>
    <button type="button" data-s="centro" title="Pone el avión en el centro del mapa">⌖ Al centro</button>
    <button type="button" data-s="fin" title="Salir del simulador y volver al GPS real">✕ Salir</button></span>
    <small>Arrastra el avión (naranja) para ponerlo donde quieras.</small>`;
  if (!simBar._on) {
    simBar._on = true;
    const pistas = {}, pista = (k, t) => { if (Date.now() - (pistas[k] || 0) > 15e3) CV().toast(t, 4000); pistas[k] = Date.now(); };       // (una vez, no con cada toque)
    const LIM = {gs: [0, 300], altSel: [0, 19500], wkt: [0, 80], vsSel: [100, 2000]};
    const pon = (k, v) => {
      if (!deIA && /^(gs|sel|altSel|vsSel)$/.test(k)) { CV().aipilot?.tocado(k); cogeTu(); }
      if (k === 'gs') {
        // la velocidad que mantener; en tierra, darla es despegar (todo gas por la pista, rotación y subida)
        const A = CV().aeronaves, F = A.actual;
        if (sim.suelo) { if (v > 0) despegar(v); return; }
        sim.vsel = Math.max(Math.ceil(A.vs(0) * 1.3), Math.min(F.vne - 5, v)); sim.velMan = true; localStorage.setItem('pistalibre-sim-vel', String(Math.round(sim.vsel))); return;
      }
      if (k === 'sel' && maniobra() && !sim.suelo) { sim.ater = null; sim.apr = sim.rep = sim.sale = null; sim.ap = false; sim.altModo = 'fija'; siembra(); }
      if (conM() && /^(sel|altSel|vsSel)$/.test(k)) {       // el bug se mueve; que el avión vaya a él depende del modo, como en el avión
        if (!sim.m) siembra(); const m = sim.m;
        if (k === 'sel') { m.dir = n360(v); m.g180 = null; if (deIA) { m.lat = 'HDG'; m.navA = false; m.mano = null; m.ap = m.fd = true; } else if (m.lat !== 'HDG' && m.lat !== 'TRK') pista('sel', `Rumbo elegido: ${String(m.dir || 360).padStart(3, '0')}°. Pulsa HDG o TRK para ir a él.`); }
        else if (k === 'altSel') { m.altB = Math.round(Math.max(0, Math.min(19500, v)) / 10) * 10; localStorage.setItem('pistalibre-sim-altsel', String(m.altB)); if (deIA) { m.mano = null; m.ap = m.fd = true; m.vs = Math.sign(m.altB - sim.alt) * ((m.altB > sim.alt ? CV().guia.ruta?.climbFpm?.() : CV().guia.ruta?.descFpm?.()) || 500); m.ver = Math.abs(m.altB - sim.alt) < 60 ? 'ALT' : 'VS'; m.alt = m.altB; } else if (m.ver === 'ALT' || m.ver === 'VNAV') pista('alt', `Altitud elegida: ${m.altB.toLocaleString('es-ES', {useGrouping: 'always'})} ft. Pulsa VS o IAS para ir a ella.`); }
        else { m.vs = Math.round(clamp(v, -2000, 2000) / 10) * 10; if (m.ver !== 'VS') pista('vs', 'Pulsa VS para volar a un régimen, y ajústalo después.'); }
        return aplicaM();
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
    document.addEventListener('unidadvel', () => { if (sim) { simUI(true); simTick(true); } });
    simBar.addEventListener('click', e => {
      const b = e.target.closest('[data-s]'); if (!b || !sim) return;
      const [k, v] = b.dataset.s.split(':');
      if (k === 'fin') return simFin();
      if (k === 'comb') { ponComb((sim.mot?.comb ?? 60) + +v); return simUI(true); }
      if (k === 'traf') { CV().trafSim?.pon((CV().trafSim?.n ?? 0) + +v); return simUI(true); }
      if (k === 'relojes') { CV().relojes?.alterna(); return simUI(); }
      if (k === 'vista') { CV().vista?.alterna(); return simUI(); }
      if (k === 'plegar') { simBar.classList.toggle('plegado'); localStorage.setItem('pistalibre-sim-plegado', simBar.classList.contains('plegado') ? '1' : ''); simUI(); return simTick(true); }
      if (k === 'ap') { if (!sim.suelo && !sim.tyd) return void CV().mando.boton('AP'); CV().aipilot?.tocado('ap'); const b = altBug(); sim.ap = !sim.ap; if (!sim.ap) { cogeTu(); finTyd(); sim.sel = n360(sim.trk); sim.altSel = b; sim.altModo = 'fija'; } else { sim.velMan = false; if (rAct != null) sigueAlt(); if (sim.pausa) { sim.pausa = false; sim.t = Date.now(); } if (sim.suelo && rAct != null) despegar(); } }
      else if (k === 'pausa') { sim.pausa = !sim.pausa; sim.t = Date.now(); }
      else if (k === 'ahora') { sim.ms = Date.now(); localStorage.removeItem(HSIM); }
      else if (k === 'centro') { const q = map.getCenter(); Object.assign(sim, {lat: q.lat, lon: q.lng, t: Date.now()}); cortaTraza(); last = null; }
      else pon(k, (k === 'sel' ? selBug() : k === 'gs' ? (CV().uv.v(gsBug()) + +v) / CV().uv.f - +v : k === 'vsSel' ? vsElegido() : k === 'altSel' ? altBug() : sim[k]) + +v);
      simUI(true); simTick(true);
    });
    simBar.addEventListener('input', e => {
      const k = e.target.dataset.k;
      if (!sim || (k !== 'turb' && k !== 'tau')) return;
      sim[k] = +e.target.value || (k === 'tau' ? 4 : 0); turbTxt();
    });
    simBar.addEventListener('change', e => {
      const k = e.target.dataset.k; if (!k || !sim) return;
      if (k === 'estela') return CV().buitres3d?.ponEstela(e.target.value);
      if (k === 'bdens') return CV().buitres3d?.ponDens(e.target.value);
      if (k === 'buitres') { CV().buitres3d?.pon(e.target.value); return simUI(true); }
      if (k === 'nubes') return CV().nubes?.pon(e.target.value);
      if (k === 'traf') { CV().trafSim?.pon(e.target.value); return simUI(true); }
      if (k === 'comb') { ponComb(+e.target.value); return simUI(true); }
      if (k === 'trafetq') return CV().trafSim?.ponEtq(e.target.checked);
      if (k === 'viento') { sim.viento = e.target.value; guardaViento(); }
      else if (k === 'turb') { sim.turb = +e.target.value || 0; localStorage.setItem('pistalibre-sim-turbp', String(sim.turb)); }
      else if (k === 'tau') { sim.tau = +e.target.value || 4; localStorage.setItem('pistalibre-sim-turbt', String(sim.tau)); }
      else if (k === 'altModo') { CV().aipilot?.tocado('altSel'); cogeTu(); sim.altModo = e.target.value; localStorage.setItem('pistalibre-sim-alt', sim.altModo); }
      else if (k === 'ms') { const t = new Date(e.target.value).getTime(); if (Number.isFinite(t)) { sim.ms = t; localStorage.setItem(HSIM, String(t)); } }
      else {
        const v = +e.target.value; if (e.target.value === '' || !Number.isFinite(v)) return simUI(true);
        if (k === 'x') sim.x = v; else pon(k, k === 'gs' ? CV().uv.de(v) : v);
      }
      simUI(true); simTick(true); CV().cuando?.revisa();
    });
  }
  simUI(true);
  simId = setInterval(() => simTick(), 1000);
  CV().simwin?.abre(simBar);
  simTick(true);
  if (rutaActiva() != null && !CV().guia.ruta.esDirecta) return activar(true);       // con una ruta activada, desde su punto de partida
  CV().toast('Simulador: arrastra el avión a donde quieras y dale velocidad, altitud, rumbo, hora y viento. La app se comporta como con el GPS.');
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
    if (i.dataset.k === 'comb') { i.max = CV().aeronaves.actual.combustible; i.value = Math.round(sim.mot?.comb ?? 60); continue; }
    if (i.dataset.k === 'traf') { i.value = CV().trafSim?.n ?? 0; continue; }
    if (i.dataset.k === 'ms') { if (todo || !i.value || Math.abs(new Date(i.value).getTime() - sim.ms) > 90e3) i.value = localInput(sim.ms); }
    else if (i.dataset.k === 'altSel') i.value = Math.round(altBug());
    else if (i.dataset.k === 'gs') i.value = CV().uv.v(gsBug());
    else if (i.dataset.k === 'vsSel') i.value = vsElegido();
    else i.value = sim[i.dataset.k];
  }
  simBar.querySelector('select[data-k="x"]').value = String(sim.x);
  simBar.querySelector('.uvel').textContent = CV().uv.u;
  { const b = CV().buitres3d; if (b) { simBar.querySelector('select[data-k="buitres"]').value = b.modo; simBar.querySelector('.sbuit').textContent = b.texto(); simBar.querySelector('select[data-k="estela"]').value = String(b.estela); { const r = simBar.querySelector('input[data-k="bdens"]'); if (document.activeElement !== r) r.value = b.dens; } } }
  simBar.querySelector('select[data-k="nubes"]').value = CV().nubes?.modo || 'no'; simBar.querySelector('.snubt').textContent = CV().nubes?.texto() || '';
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
  simBar.querySelector('[data-s="pausa"]').textContent = sim.pausa ? '▶ Seguir' : '⏸ Pausa';
  simBar.querySelector('[data-s="relojes"]')?.setAttribute('aria-pressed', String(!!CV().relojes?.on));
  simBar.querySelector('[data-s="vista"]')?.setAttribute('aria-pressed', String(!!CV().vista?.on));
  const pl = simBar.classList.contains('plegado'), tm = simBar.querySelector('.tmin');
  tm.textContent = pl ? 'Mostrar ▴' : 'Minimizar ▾'; tm.setAttribute('aria-expanded', String(!pl));
}
// ---------- el vuelo simulado ----------
// Cada segundo (cada 0,2 s con el mando) el tiempo simulado avanza en pasos cortos (de 0,2 s como mucho, también a ×50).
// En cada paso: el guiado (piloto automático con su circuito de aterrizaje, o el mando), los gases, la trayectoria y la
// física del avión elegido (aeronaves.js): al picar gana velocidad, al subir la pierde, y los gases y los flaps cuentan.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function simTick(soloPinta, ligero) {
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
  if (ligero) { const est = CV().simEstado(); if (est && dt) { snaps.push({...est, t: now}); if (snaps.length > 8) snaps.shift(); } return; }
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
      snaps.push({...est, t: Date.now()}); if (snaps.length > 8) snaps.shift();
    }
  }
  if (!CV().enFondo) { CV().relojes?.tick(est); CV().vista?.tick(est); CV().simwin?.tick(est, sim); }   // (en el modo mapa, el simulador espera en pausa sin gastar gráfica)
}
// el motor: revoluciones, consumo, combustible que queda, y temperatura y presión de aceite y agua (estas, aproximadas: van a su sitio poco
// a poco). Avisa si se pasa de vueltas más de 5 minutos, si queda poco combustible y si se para
function motorTic(dt) {
  const A = CV().aeronaves, R = A.actual.rpm, m = sim.mot = sim.mot || {rpm: 0, lh: 0, comb: Math.max(1, Math.min(A.actual.combustible, +(localStorage.getItem('pistalibre-sim-comb') || 60))), ta: R.aceiteT ? 92 : null, tw: R.dosT ? 70 : 85, pa: R.aceiteT ? 4 : null, pasado: 0}; m.comb = Math.min(m.comb, A.actual.combustible);
  A.sinMotor = m.comb <= 0 || !!m.parado; const o = A.motorDe(sim.pot || 0, sim.gs, sim.alt), k = m.rpm ? 1 - Math.exp(-dt / 0.7) : 1;
  m.rpm += (o.rpm - m.rpm) * k; m.lh += (o.lh - m.lh) * k; const antes = m.comb; m.comb = Math.max(0, m.comb - m.lh * dt / 3600);
  const P = Math.min(1, m.lh / R.lhMax), aire = Math.min(1, A.ias(sim.gs, sim.alt) / 90);
  if (R.aceiteT && m.ta != null) m.ta += (78 + 42 * P + 8 * (1 - aire) - m.ta) * (1 - Math.exp(-dt / 90)); m.tw += ((R.dosT ? 64 + 13 * P + 4 * (1 - aire) : 72 + 34 * P + 8 * (1 - aire)) - m.tw) * (1 - Math.exp(-dt / 50)); if (!R.aceiteT) m.ta = m.pa = null; else if (m.ta == null) m.ta = 80; if (R.aceiteT) m.pa = m.rpm < 200 ? 0 : Math.min(5, 1.3 + 3.1 * Math.min(1, m.rpm / 4800) - (m.ta - 95) * 0.012);
  m.pasado = m.rpm > R.continuo + 20 ? m.pasado + dt : 0;
  if (m.pasado > 300 && !m.dichoV) { m.dichoV = true; decir('Motor pasado de vueltas. Baja gases.', 1); CV().toast(`Llevas más de 5 minutos por encima de ${R.continuo} rpm: baja gases.`, 5000, {grave: 'motor'}); } if (!m.pasado) m.dichoV = false;
  if (antes > 12 && m.comb <= 12) { decir('Queda poco combustible.', 1); CV().toast(`Quedan 12 L: ${Math.round(12 / Math.max(5, m.lh) * 60)} min con este consumo.`, 6000, {ojo: 'combustible', fijo: 1}); }
  if (antes > 0 && !m.comb) { decir('Motor parado. Sin combustible.', 1); CV().toast('Sin combustible: motor parado. Mejor planeo y busca campo. Para repostar, Más → Escenario → Combustible.', 9000, {grave: 'motor', vale: () => sim?.mot && !sim.mot.comb}); }
}
// velocidad sobre el suelo = la del avión (por su proa) + el viento (en tierra, el viento no lo arrastra)
function sobreSuelo(w) {
  const aire = w && !sim.suelo && sim.gs > 0;
  const wu = aire ? -w.kt * Math.sin(rad(w.dir)) : 0, wv = aire ? -w.kt * Math.cos(rad(w.dir)) : 0, va = sim.gs * (sim.fis ? Math.cos(sim.gam || 0) : 1), ra = rad(sim.trk + (sim.beta || 0));       // (resbalando o derrapando, el avión no va hacia donde apunta el morro)
  const gu = va * Math.sin(ra) + wu, gv = va * Math.cos(ra) + wv;
  const gs = Math.hypot(gu, gv);
  return {gs, trk: gs > 0.5 ? (deg(Math.atan2(gu, gv)) + 360) % 360 : sim.trk};
}
const avanza = (h, w) => { const g = sobreSuelo(w); if (g.gs > 0.01) Object.assign(sim, mueve(sim, g.trk, g.gs * h / 3600)); };
// el rumbo de proa para seguir una derrota con el viento que hay
const proaPara = (trk, w) => { const c = w && sim.gs > 0 ? w.kt * Math.sin(rad(w.dir - trk)) / sim.gs : 0; return (trk + deg(Math.asin(clamp(c, -1, 1))) + 360) % 360; };
// la altitud del suelo bajo el avión (ft): la del campo si estás encima de uno; si no, el relieve de la vista 3D o el
// de la ruta (si se conocen)
function campoCerca(p, d = 1.2) {
  const pts = CV().guia.ruta?.pts || [], dest = pts.at(-1);
  if (dest && nm(p, dest) < d) return dest;
  let b = null, bd = d;
  for (const a of CV().all || []) { if (Math.abs(a.lat - p.lat) > 0.05 || Math.abs(a.lon - p.lon) > 0.07) continue; const x = nm(p, a); if (x < bd) { bd = x; b = a; } }
  return b;
}
CV().campoCerca = campoCerca;
const elevFt = a => (CV().elevDe(a) ?? 0) * 3.28084;      // la del campo o, si es dudosa o no la hay, la del relieve
// ¿despegando, en el circuito o aterrizando? El campo que tienes a menos de 5 NM si vas a menos de 1500 ft sobre él (o el del circuito
// del piloto automático); si no, null
function faseCampo(p, alt) {
  if (sim?.apr) return {campo: sim.apr.to, agl: alt - elevFt(sim.apr.to), aterriza: true};
  if (alt == null) return null;
  const c = campoCerca(p, 5); if (!c || CV().elevDe(c) == null) return null;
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
  const P = CV().guia.perfil?.ruta?.(), cl = Math.cos(rad(sim.lat));
  if (P?.s?.length) { let b = null, bd = Infinity; for (const q of P.s) { const d = Math.hypot(q.lat - sim.lat, (q.lon - sim.lon) * cl) * 60; if (d < bd) { bd = d; b = q; } } if (b?.t != null && bd < 3) g = Math.max(g, b.t); }
  const min = Math.ceil((g + 1000) / 100) * 100;
  if (sim.alt >= g + 300) return;
  sim.alt = min; sim.gam = 0;
  if (sim.altSel == null || sim.altSel < min) sim.altSel = min;   // (si habías pedido más, se queda lo tuyo)
  if (avisa) CV().toast(`Simulador: ahí el suelo está a ${Math.round(g / 10) * 10} ft; pongo el avión a ${min} ft.`);
}
// el FD con los mandos en la mano: las barras, con el alabeo y el morro que piden los modos
function barrasFD(pts, w, A) {
  const g = modos(pts, w, A, 0), V = Math.max(10, sim.gs * A.KT), v = A.ias(sim.gs, sim.alt), d = g.sel == null ? 0 : ((g.sel - sim.trk + 540) % 360) - 180;
  sim.fdB = {bank: g.bank ?? clamp(d * 1.5, -20, 20), pitch: g.porVel ? deg(sim.gam) + clamp((v - sim.vsel) * 0.4, -6, 6) : deg(Math.asin(clamp(g.vs * 0.00508 / V, -0.25, 0.25)))};
}
// el Auto-Pilot ha llegado al último punto y nadie le ha pedido aterrizar: mantiene el rumbo y la altitud, y lo dice. Antes, a 8 NM de un campo, lo recuerda
function finRuta(to, w) {
  const d = nm(sim, to), c = CV().byId?.[to.id], q = c && eligePista(c, w);
  if (q && !circOk() && d < 8 && sim.recuerdo !== to.id) { sim.recuerdo = to.id; const t = `A ${Math.round(d)} millas de ${pname(to)}.`;
    if (jefe() === 'ia') CV().aipilot.aviso(`${t} Si vas a aterrizar ahí, pídelo con «maniobra»: el Auto-Pilot no lo hace solo.`); else { decir(`${t} Para aterrizar, pídelo o coge los mandos.`, 1); CV().toast(`${t} El Auto-Pilot no aterriza solo: pide «Aterrizar» en «Piloto» o coge los mandos.`, 8000); } }
  const a = CV().guia.ruta.pts[rAct], r = a && respecto(sim, a, to); if (d > 0.3 && !(d < 2 && r && r.at > r.L)) return; const alt = altBug(); sim.ap = false; sim.sel = n360(sim.trk); sim.altSel = alt; sim.altModo = 'fija'; sim.uiPend = true; sim.finR = Date.now();
  if (jefe() === 'ia') CV().aipilot.aviso(`Has llegado a ${pname(to)}, el último punto: el Auto-Pilot mantiene rumbo y altitud.`); else { decir(`Fin de la ruta en ${pname(to)}. Mantengo rumbo y altitud.`, 1); CV().toast(`Fin de la ruta en ${pname(to)}: el Auto-Pilot mantiene el rumbo y la altitud.`, 6000); }
}
function paso(h, w) {
  const A = CV().aeronaves, F = A.actual, pts = CV().guia.ruta?.pts || [];
  sim.ms += h * 1000;
  if (sim.beta && !(sim.man && !sim.suelo)) { const b = sim.suelo ? sim.beta : sim.beta * Math.min(1, h / 0.7); sim.trk = n360f(sim.trk + (sim.suelo ? 0 : b)); sim.beta = sim.suelo || Math.abs(sim.beta) < 0.05 ? 0 : sim.beta - b; }       // (al soltar los mandos, el morro vuelve hacia donde va el avión)
  if (sim.suelo) return rueda(h, w, A, F);
  if (sim.man) { if (sim.sale?.plan && sim.alt > sim.sale.plan.tramos[0].alt) sim.sale = null; if (sim.m?.fd && !sim.tyd) barrasFD(pts, w, A); manual(h, A); avanza(h, w); if (sim.tyd) guiaTyd(w, A, F); if ((sim.esqT = (sim.esqT || 0) + h) >= 1) { sim.esqT = 0; esquiva(pts, w, A, F); } return tierra(A, h); }
  const v = A.ias(sim.gs, sim.alt);
  let porVel = false, trkObj = null, rotMax = null, vsCmd = null, vObj = sim.vsel, flapObj = 0, senda = false, gases = null, selT = null;
  if (!sim.tyd && !circOk()) { if (sim.apr) sim.apr = null; sim.rep = null; }       // (nadie ha pedido aterrizar)
  // piloto automático: hacia el punto al que vas de la ruta; en el último tramo, el circuito de aterrizaje
  if (sim.ap && sim.tyd) {
    const g = guiaTyd(w, A, F);
    if (g.c) { ({trk: trkObj, rot: rotMax, vs: vsCmd, v: vObj, flap: flapObj, senda, gases} = g.c); if (g.c.altT != null) sim.altSel = Math.round(g.c.altT / 10) * 10; }
    else { trkObj = g.trk; sim.altModo = 'fija'; if (g.alt) sim.altSel = g.alt; if (!sim.velMan) vObj = F.crucero; }
  } else if (sim.ap) {
    if (rAct == null || pts.length < 2) { sim.ap = false; sim.apr = null; sim.uiPend = true; }
    else {
      // recién despegado: recto por el eje de la pista hasta 400 ft, y luego a la ruta (o al circuito)
      // (con salida calculada, la que diga ella: recto hasta la altura del circuito, y los virajes, por encima. salida.js)
      const gs = sim.sale?.plan ? guiaSalida() : null;
      if (sim.sale && !sim.sale.plan && sim.alt > sim.sale.alt) { if (sim.sale.id !== (sim.sale.hecho = pts[Math.max(0, rAct + 1)]?.id)) sim.sale = null; }
      const recto = sim.sale && !sim.sale.plan && !sim.sale.hecho;
      const to = pts[Math.max(0, rAct + 1)], ga = !gs && !recto && !sim.apr ? guiaArco(sim) : null, rp = !gs && !recto && !ga ? haciaPunto() : null, c = !gs && !recto && !ga && !rp && circOk() && rAct >= pts.length - 2 ? circuito(to, w, A, F) : null;
      if (!gs && !recto && !c && !ga && !rp && rAct >= pts.length - 2) finRuta(to, w);
      if (!sim.ap) { /* se ha acabado la ruta: sigue a rumbo */ }
      else if (gs) { trkObj = gs.trk; if (gs.alt > sim.alt) { sim.altSel = Math.max(sim.altSel ?? 0, Math.ceil((gs.alt + 100) / 100) * 100); vsCmd = clamp((sim.altSel - sim.alt) * 5, 0, 2000); } if (!sim.velMan) vObj = CV().guia.ruta.climbKt(); }
      else if (recto) { trkObj = sim.sale.trk; sim.altSel = Math.max(sim.altSel ?? 0, Math.ceil((sim.sale.alt + 600) / 100) * 100); }
      else if (c) { ({trk: trkObj, rot: rotMax, vs: vsCmd, v: vObj, flap: flapObj, senda, gases} = c); if (c.altT != null) sim.altSel = Math.round(c.altT / 10) * 10; }
      else {
        trkObj = ga?.trk ?? rp?.trk ?? guiaAhora(sim)?.trk ?? brg(sim, to); if (ga) rotMax = ga.rot;
        if (rp?.alt != null) { vsCmd = clamp((rp.alt - sim.alt) * 5, -700, 700); sim.altSel = rp.alt; }
        if (!sim.velMan) { const R = CV().guia.ruta, dA = (sim.altSel ?? sim.alt) - sim.alt; vObj = dA > 300 ? R.climbKt() : dA < -300 ? R.descKt() : R.kt(); if (rp?.v) vObj = Math.min(vObj, rp.v); }
      }
    }
  }
  if (!sim.ap && !sim.tyd) sim.apr = sim.sale = sim.rep = null;
  if (trkObj != null) sim.sel = proaPara(trkObj, w);
  if (conM()) {       // los modos del Auto-Pilot (o las manos de Maverick)
    if (!sim.mOn || !sim.m) { if (!sim.m || !sim.mOn) siembra(); sim.mOn = true; if (sim.subeVy && sim.m.ver === 'VS') { sim.m.ver = 'IAS'; sim.m.vTras = sim.vsel; sim.vsel = F.vy; } }
    const g = modos(pts, w, A, h); if (g.sel != null) { sim.sel = g.sel; trkObj = null; rotMax = g.rot; } vsCmd = g.vs; porVel = g.porVel; if (g.pot != null) gases = g.pot; if (sim.velMan || sim.m.lat !== 'NAV') vObj = sim.vsel;
  } else sim.mOn = false;
  sim.trkObj = trkObj; if (vsCmd == null) vsCmd = vsAltitud(pts);
  // terreno por delante (se mira una vez por segundo simulado). El vuelo automático lo libra; a los demás se les avisa, y actúa la red si está puesta
  if ((sim.esqT = (sim.esqT || 0) + h) >= 1) { sim.esqT = 0; esquiva(pts, w, A, F); }
  const esq = sim.esq;
  if (esq) { if (sim.alt < esq.min - 60) { vsCmd = clamp((esq.min - sim.alt) * 5, 0, 2000); porVel = false; gases = null; vObj = F.vy; sim.subeVy = true; flapObj = 0; } else vsCmd = clamp((esq.min - sim.alt) * 4, -400, 300); if (esq.vueltas) { selT = n360(sim.trk + (esq.dcha ? 80 : -80)); rotMax = 3; } }
  sim.vsCmd = vsCmd;
  // subiendo más de 300 ft, a la velocidad de mejor subida (Vy) o poco más, no a la de crucero; recién despegado, a Vy
  const subir = Math.max(esq ? esq.min - sim.alt : -1e9, (sim.altSel ?? sim.alt) - sim.alt);
  sim.vBug = vObj;   // el bug: la elegida (la del circuito o la de la ruta), sin el límite de la subida a Vy
  if (!sim.apr && subir > 300 && (autoOn() || sim.subeVy || !sim.velMan)) vObj = Math.min(vObj, sim.subeVy ? F.vy : Math.max(F.vy + 5, Math.min(vObj, CV().guia.ruta?.climbKt?.() || F.vy + 5)));
  if (sim.subeVy && subir < 100) sim.subeVy = false;
  if (sim.pideV) { if (sim.apr?.wps[sim.apr.i].tramo === sim.pideV.t) vObj = sim.pideV.v; else sim.pideV = null; }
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
  if (porVel) gc = clamp(gE, -0.3, 0.3);       // IAS: el morro lleva la velocidad
  if (v < A.vs(sim.flap, n) * 1.15) gc = Math.min(gc, Math.asin(clamp((T - D - m * 0.6) / W, -1, 1)));   // nunca a la pérdida
  if (A.sinMotor) { gc = clamp(gE, -0.35, 0.1); { const q = sim.alt - sueloBajo().ft; if (q < 40) gc = Math.max(gc, rad(q < 10 && v > A.vs(sim.flap) * 1.25 ? -0.3 : -1.2)); } }   // sin motor manda la velocidad: el morro la mantiene, y se baja lo que haga falta. Cerca del suelo, recoge
  sim.gam += clamp(gc - sim.gam, -rad(2.5) * h, rad(2.5) * h);
  // viraje hacia el rumbo elegido: en ruta, el viraje estándar (3°/s); en el circuito, con 25° de alabeo
  const lim = rotMax ?? 3;
  const dif = (((selT ?? sim.sel) - sim.trk + 540) % 360) - 180, giro = clamp(dif, -lim * h, lim * h);
  sim.trk = (sim.trk + giro + 360) % 360;
  sim.bank += clamp(Math.atan(V * rad(h ? giro / h : 0) / A.G) - (sim.bank || 0), -rad(15) * h, rad(15) * h);
  fisica(h, A); avanza(h, w); tierra(A, h);
}
// la física: velocidad por la energía, y altitud por la trayectoria
function fisica(h, A) {
  const r = A.acelera({tas: sim.gs, alt: sim.alt, pot: sim.pot, flap: sim.flap, gam: sim.gam, bank: sim.bank}, h);
  sim.acel = r.dv * A.KT;
  sim.gs = Math.max(15, sim.gs + r.dv * h);   // (en el aire, nunca parado del todo)
  sim.alt += sim.gs * A.KT * Math.sin(sim.gam) * h / 0.3048;
  const v = A.ias(sim.gs, sim.alt), n = 1 / Math.cos(sim.bank || 0);
  const perd = v < A.vs(sim.flap, n);
  if (perd && !sim.perdida) { decir('Pérdida. Pérdida.', 1); CV().toast('⚠ Pérdida: baja el morro (mando hacia arriba) y da gases.', 6000, {grave: 'pérdida', vale: () => !!sim?.perdida}); }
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
    const a = pts.length >= 2 ? CV().guia.perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct ?? 0)) : null;
    if (a) {
      let alt = a.sube ? a.techo : a.alt;   // subiendo, directo a la del tramo (al menos con el régimen que pide la línea)
      // nunca por debajo de 500 ft sobre el relieve de las próximas 5 NM: si la línea planificada se mete en el monte, sube antes
      // (solo el vuelo automático: el Auto-Pilot lleva la que diga la ruta)
      const min = a.suelo != null && autoOn() ? Math.ceil((a.suelo + 500) / 100) * 100 : -Infinity;
      sim.altMin = min > alt + 50 ? min : null;
      if (min > alt + 50) {
        alt = min;
        // cerca de un campo y bajo (despegue, circuito, aterrizaje) lo normal es tener el suelo cerca: solo se avisa si de verdad hay un monte delante
        if (sim.ap || faseCampo(sim, sim.alt) && !CV().guia.perfil.terrenoAviso(sim, sim.alt, rAct ?? 0, true)) sim.terr = null;   // (con el piloto automático lo dice «esquiva»)
        else if (!sim.terr || sim.terr < min - 100) { sim.terr = min; CV().toast(`Simulador: la ruta pasa demasiado cerca del relieve; subo a ${min} ft (500 ft sobre el terreno).`, 6000, {grave: 'terreno'}); decir(`Terreno. Subo a ${min} pies.`, 1); }
      } else if (min < alt) sim.terr = null;
      sim.altSel = Math.round(alt / 10) * 10;
      const v = Math.max(40, sim.gnd?.gs ?? sim.gs);
      sim.vsTerr = !autoOn() ? 0 : Math.min(2500, Math.max(0, ...(a.delante || []).map(([d, t]) => (t + 500 - sim.alt) / (Math.max(0.2, d) / v * 60))));
      sim.sueloAqui = a.delante?.[0]?.[1] ?? null;
      sim.vsLinea = Math.min(3000, Math.max(0, a.pend) * v / 60 + Math.max(0, a.alt - sim.alt) * 2);
      sim.vsBaja = a.pend < 0 ? Math.min(1000, -a.pend * v / 60 + Math.max(0, sim.alt - a.alt) * 5) : 0;       // (bajando, si va por encima de la línea, la alcanza: así cruza el punto a su altura)
    }
  }
  if (sim.altSel == null) sim.altSel = sim.alt;
  const dA = sim.altSel - sim.alt, sube = dA > 0, R = CV().guia.ruta;
  const terr = sim.altModo !== 'ruta' ? 0 : sube ? Math.max(sim.vsTerr || 0, sim.vsLinea || 0) : sim.vsBaja || 0;
  const lim = sim.subeVy && sube ? 2000 : Math.max(sim.vsSel ?? ((sube ? R?.climbFpm?.() : R?.descFpm?.()) || 500), terr);   // recién despegado: a todo gas
  return clamp(dA * 5, -lim, lim);
}
// El piloto automático no se come el monte, y lo pasa volando: mira el relieve 4 NM por delante; si hace falta más altitud, gases a fondo y a la
// velocidad de mejor subida (Vy); y si ni así llega a pasarlo, sube dando vueltas, hacia el lado del terreno más bajo, hasta que sí
function esquiva(pts, w, A, F) {
  if (sim.apr || sim.sale && !sim.sale.hecho && !(sim.sale.plan && sim.alt > sim.sale.alt)) { sim.esq = null; return null; }
  const V = CV().vista?.alto, g = sobreSuelo(w), L = [], alto = (p) => { const m = V?.(p.lat, p.lon); return m == null ? null : m * 3.28084; };
  { const u = sim.tyd?.campo || CV().byId?.[pts.at(-1)?.id]; if (u && nm(sim, u) < 15) relieveCampo(u); }       // (el relieve del campo al que se va, cargado antes de elegir el circuito)
  // siguiendo la ruta, en línea recta solo hasta el punto en el que gira: más allá, lo que cuenta es la ruta
  const rec = sim.ap && rAct != null && pts[Math.max(0, rAct + 1)] && !sim.esq?.vueltas ? Math.min(4, nm(sim, pts[Math.max(0, rAct + 1)]) + 0.3) : 4;
  if (V) for (let d = 0.2; d <= rec; d += 0.2) { const t = alto(mueve(sim, sim.trkObj ?? g.trk, d)); if (t != null) L.push([d, t]); }
  if (rAct != null && sim.ap && pts.length >= 2 && !sim.esq?.vueltas) for (const [d, t] of CV().guia.perfil?.altRuta?.(sim.lat, sim.lon, Math.max(0, rAct))?.delante || []) if (d <= 4) L.push([Math.max(0.1, d), t]);
  if (!L.length || faseCampo(sim, sim.alt) && !CV().guia.perfil?.terrenoAviso?.(sim, sim.alt, Math.max(0, rAct ?? 0), true)) { if (!sim.esq?.vueltas) { sim.esq = null; return null; } }
  const roc = Math.max(150, A.caida(F.vy, 0, 1, sim.alt) * 0.8), grad = roc / Math.max(40, sim.gnd?.gs ?? sim.gs) * 60, falta = m => L.some(([d, t]) => t + m > sim.alt + d * grad);
  const min = Math.ceil((Math.max(...L.map(x => x[1])) + 500) / 100) * 100, e = sim.esq;
  // quien no es el vuelo automático decide él: se le avisa. La red solo actúa si ya no se puede esperar más (medio minuto, a lo que sube el avión)
  if (!autoOn() && !sim.tyd && !e) {
    const m0 = sim.altModo === 'ruta' ? altRutaMeta() ?? sim.altSel ?? sim.alt : sim.altSel ?? sim.alt; if (!(sim.man ? falta(100) || min > sim.alt : min > m0 + 60 || falta(100))) { sim.terrDicho = 0; return null; }
    if (!(jefe() === 'ia' && CV().aipilot.sabe('relieve')) && Date.now() - (sim.terrDicho || 0) > 25e3) { sim.terrDicho = Date.now(); const t = min.toLocaleString('es-ES', {useGrouping: 'always'}); if (jefe() === 'ia') CV().aipilot.aviso(`TERRENO por delante: con lo que llevas no lo libras con 500 ft. Hacen falta ${min} ft, o virar.`, true); else { decir(`Terreno. Sube a ${min} pies.`, 1); CV().toast(`Terreno por delante: hacen falta ${t} ft para librarlo con 500.`, 6000, {grave: 'terreno'}); } }
    if (!redOn() || Date.now() < (sim.redNo || 0) || !L.some(([d, t]) => t + 150 > sim.alt && t + 150 > sim.alt + Math.max(0, d - 0.7) * grad)) return null;
    sim.redDicha = true; decir(`Terreno. Red de seguridad: subo a ${min} pies.`, 1); CV().toast(`Red de seguridad: subo a ${min.toLocaleString('es-ES', {useGrouping: 'always'})} ft para librar el terreno.`, 6000, {grave: 'terreno'}); if (jefe() === 'ia') CV().aipilot.aviso('La red de seguridad ha tomado el avión y está subiendo para librar el terreno. Corrige tu plan.', true);
    if (!falta(40)) return sim.esq = {min, t: Date.now()};
  }
  if (e?.vueltas) {   // subiendo en espiral: hasta que, a lo que sube, pase por encima con margen
    e.min = Math.max(e.min, min); if (sim.alt >= e.min - 150 || Date.now() - e.t > 2000 && !e.L.some(([d, t]) => t + 350 > sim.alt + d * grad)) { decir('Ya paso. Sigo la ruta.'); sim.esq = {min: e.min, t: Date.now()}; return sim.esq; }
    return e;
  }
  // arriba ya: se queda a esa altitud mientras el monte siga cerca; cuando la de la ruta (o la elegida) vuelve a valer, se sigue con ella
  const meta = sim.altModo === 'ruta' ? altRutaMeta() ?? sim.altSel ?? sim.alt : sim.altSel ?? sim.alt;
  if (min <= meta + 60 && !falta(100)) { if (sim.redDicha) { sim.redDicha = false; decir('Terreno librado. Vuelve a mandar quien mandaba.'); } sim.esq = null; return null; }
  if (falta(e || !autoOn() ? 40 : 200)) {
    const lado = [-1, 1].map(k => Math.max(...[0.5, 1, 1.5].map(d => alto(mueve(sim, sim.trk + 90 * k, d)) ?? 0))), dcha = lado[1] <= lado[0];
    decir(`Terreno. Subo en viraje a ${min} pies.`, 1); CV().toast(`Simulador: el terreno sube más de lo que puede subir el avión. Subo dando vueltas a la ${dcha ? 'derecha' : 'izquierda'} hasta ${min.toLocaleString('es-ES', {useGrouping: 'always'})} ft y sigo.`, 6000, {grave: 'terreno'});
    return sim.esq = {vueltas: true, dcha, min, L, t: Date.now()};
  }
  { if (!e || min > e.min + 290) { decir(`Terreno. Subo a ${min} pies.`, 1); CV().toast(`Simulador: terreno por delante. Subo a ${min.toLocaleString('es-ES', {useGrouping: 'always'})} ft (500 ft por encima).`, 4500, {grave: 'terreno'}); } return sim.esq = {min, t: Date.now()}; }
}
// ---------- a mano ----------
// Vuela con la aerodinámica de aerodinamica.js: seis grados de libertad, con su resbale, su derrape, su pérdida y su barrena. Dos maneras de llevarlo:
// - «Fácil» (para el dedo, el teclado o inclinar el teléfono): la palanca pide alabeo (hasta 30°) y velocidad, y un ayudante mueve los mandos para conseguirlo. Con la palanca en el
//   centro, alas niveladas y la velocidad compensada. Con los gases decides si esa velocidad es subiendo, en llano o bajando.
// - «Real» (de serie con un joystick): la palanca mueve los alerones y el timón de profundidad, como en el avión. Al soltarla, el alabeo se queda.
// En las dos, los pies: los tuyos (sim.man.pie) o, si no los tocas (null), los que coordinan el viraje.
function manual(h, A) {
  const X = CV().aerodinamica, M = sim.man, R = Math.PI / 180, sello = e => e.sello && e.sello[0] === sim.gs && e.sello[1] === sim.gam && e.sello[2] === sim.bank && e.sello[3] === sim.trk;
  if (!sim.fis || !sello(sim.fis)) sim.fis = X.nuevo(A, {V: Math.max(8, sim.gs * A.KT), gam: sim.gam || 0, bank: clamp(sim.bank || 0, -1, 1), proa: rad(sim.trk), alt: sim.alt, flap: sim.flap});       // (lo han movido desde fuera: despegue, altura puesta a mano…)
  const e = sim.fis, m = A.masa(), v = A.ias(sim.gs, sim.alt), {x, y} = M, vt = vComp(A), T = A.traccion(sim.pot, sim.gs, sim.alt), g = X.datos(A, sim.flap), man = {pie: M.pie ?? null};
  if (M.real) {
    // la palanca: con ella en el centro, el ángulo de ataque de la velocidad compensada; atrás del todo, por encima de la pérdida. Suave cerca del centro
    const a0 = X.deVel(A, sim.flap, vt); man.x = x; man.at = y < 0 ? a0 + (-y) ** 1.8 * (g.ast + X.B.AM * R - a0) : a0 + y ** 1.4 * (Math.min(-2 * R, a0 - 9 * R) - a0);
  } else {
    const n = 1 / Math.max(0.5, Math.cos(sim.bank || 0)), vc = vt * (y >= 0 ? 1 + 0.4 * y : 1 + 0.6 * y), D = A.resistencia(v, sim.flap, n);
    man.bank = rad(x * 30);       // la trayectoria que lleva a esa velocidad en unos 6 s (con lo que sobra o falta de tracción)
    man.gc = Math.asin(clamp(((T - D) / m - clamp((A.tas(vc, sim.alt) - sim.gs) * A.KT / 6, -2.5, 2.5)) / A.G, -0.45, 0.45)); man.tope = y < -0.6 ? 26 * R : 6 * R; man.tira = clamp((-y - 0.6) / 0.35, 0, 1) * clamp((2 - v / A.vs(sim.flap, n)) / 0.5, 0, 1);
  }
  if (sim.demo) { const q = sim.demo; q.t += h; const o = q.f({d: X.lee(e), t: q.t, v, vs: A.vs(sim.flap), ast: g.ast, A, X, flap: sim.flap, alt: sim.alt, reg: sim.gs * A.KT * Math.sin(sim.gam) / 0.00508, p: e.p}); if (o.pot != null) sim.pot = o.pot; for (const k of ['x', 'bank', 'at', 'gc', 'tope', 'tira', 'pie']) delete man[k]; Object.assign(man, {pie: null}, o); }       // (la lección enseña la maniobra: los mandos los mueve ella)
  X.paso(e, A, {flap: sim.flap, alt: sim.alt, T}, man, h); if (sim.demo) { const a0 = X.deVel(A, sim.flap, vt), at = e.at; M.y = at > a0 ? -(clamp((at - a0) / (g.ast + X.B.AM * R - a0), 0, 1) ** (1 / 1.8)) : clamp((a0 - at) / (9 * R), 0, 1); }       // (la palanca que se ve es la que está moviendo)
  const d = sim.din = X.lee(e), gs0 = sim.gs;
  sim.gs = Math.max(8, d.V / A.KT); sim.gam = d.gam; sim.bank = d.bank; sim.trk = d.proa; sim.beta = d.lado; e.sello = [sim.gs, sim.gam, sim.bank, sim.trk]; sim.acel = (sim.gs - gs0) * A.KT / h;
  sim.sel = n360(sim.trk); sim.alt += d.V * Math.sin(d.gam) * h / 0.3048;
  const perd = d.caida > 0.5, av = !perd && d.al > g.ast / R - 3;
  if (perd && !sim.perdida && !sim.leccion) { decir('Pérdida. Pérdida.', 1); CV().toast('⚠ Pérdida: baja el morro (palanca adelante), alas niveladas y gases.', 6000, {grave: 'pérdida', vale: () => !!sim?.perdida}); }
  if (d.caida < 0.05) sim.cz = X.nombre(d); if (perd && !sim.perdida) sim.cruz = sim.cz; else if (d.caida <= 0.2) sim.cruz = null;       // (cómo iba justo antes de entrar: después el ala ya ha caído)
  sim.perdida = perd || (sim.perdida && d.caida > 0.2); sim.aviso = av;
  barrena(d, h);
  if (Math.abs(d.n) > 4 && Date.now() - (sim.gT || 0) > 8000) { sim.gT = Date.now(); CV().toast(`⚠ ${d.n.toFixed(1).replace('.', ',')} g. Muchos ultraligeros no están hechos para pasar de 4: afloja la palanca.`, 5000, {ojo: 'g'}); }
}
// para las lecciones (leccion.js): pone el avión alto y en su sitio, y deja que una función mueva los mandos
CV().simLeccion = {
  pon({v, bank = 0, flap = 0, pot = 0, ft = 4000}) {
    if (!sim || watch !== 'sim') return false; if (sim.tyd) finTyd(); Object.assign(sim, {leccion: true, demo: null, x: 1}); const alt = Math.ceil((sueloBajo().ft + ft) / 100) * 100; if (sim.suelo || Math.abs(sim.alt - alt) > 300) CV().simAltura(alt);
    const A = CV().aeronaves; Object.assign(sim, {gs: A.tas(v, sim.alt), gam: rad(-3), bank: rad(bank), flap, flapC: flap, pot, vtrim: Math.max(v, A.vs(flap) * 1.35), fis: null, din: null, barr: null, barrU: null, beta: 0, perdida: false, aviso: false, pausa: false, t: Date.now(), uiPend: true}); return true;
  },
  demo(f) { if (sim) sim.demo = f ? {f, t: 0} : null; }, fin() { if (sim) sim.leccion = sim.demo = null; },
  get est() { return sim ? {d: sim.din, ias: CV().aeronaves.ias(sim.gs, sim.alt), alt: sim.alt, agl: sim.alt - sueloBajo().ft, reg: sim.gs * CV().aeronaves.KT * Math.sin(sim.gam || 0) / 0.00508, perdida: !!sim.perdida, cruz: sim.cruz, barr: sim.barr, barrU: sim.barrU, suelo: !!sim.suelo, cab: !!sim.suelo && !!sim.cab, man: !!sim.man, pie: sim.man?.pie ?? 0, lleva: !!sim.demo, dt: sim.demo?.t} : null; },
};
// La barrena: en pérdida y girando deprisa durante más de un segundo. Se cuentan las vueltas y los pies que cuesta
function barrena(d, h) {
  const B = sim.barr, gira = Math.abs(d.giro) > 45 && d.caida > 0.4; sim.barT = gira ? (sim.barT || 0) + h : 0; if (B) { B.v += Math.abs(d.giro) * h / 360; B.q = !gira && Math.abs(d.giro) < 40 && d.caida < 0.3 ? (B.q || 0) + h : 0; }
  if (!B && sim.barT > 1.2) {
    const L = d.giro < 0 ? 'izquierda' : 'derecha', C = d.giro < 0 ? 'derecho' : 'izquierdo'; sim.barr = {lado: L, alt: sim.alt, v: Math.abs(d.giro) * 1.2 / 360}; sim.barrU = null;
    if (!sim.leccion) { decir(`Barrena a la ${L}. Gases fuera, pie ${C} a fondo y palanca adelante.`, 1); CV().toast(`⚠ Barrena a la ${L}: gases fuera, alerones al centro, pie ${C} a fondo y palanca adelante. Cuando deje de girar, pies al centro y sal suave del picado.`, 9000, {grave: 'barrena', vale: () => !!sim?.barr}); }
    CV().log?.('sim', `barrena a la ${L} a ${Math.round(sim.alt)} ft`);
  } else if (B && B.q > 0.4) {
    sim.barrU = {lado: B.lado, v: B.v, ft: B.alt - sim.alt}; sim.barr = null; const t = `${B.v.toFixed(1).replace('.', ',')} ${B.v >= 1.95 || B.v < 0.95 ? 'vueltas' : 'vuelta'} y ${Math.round(sim.barrU.ft / 10) * 10} ft`;
    if (!sim.leccion) { decir('Ha dejado de girar. Pies al centro y sal suave.', 1); CV().toast(`Ha dejado de girar: ${t}. Pies al centro y sal suave del picado, sin tirar de golpe.`, 7000); } CV().log?.('sim', `barrena parada: ${t}`);
  }
}
// Rodando con tus pies: la rueda de morro despacio y el timón deprisa; y el viento de lado empuja la cola, así que el morro se va hacia él
function ruedaPies(h, w) {
  const p = sim.man?.pie; if (p == null || sim.gs < 0.5) return; const V = sim.gs * 0.514444, l = w ? w.kt * Math.sin(rad(w.dir - sim.trk)) : 0;
  sim.trk = n360f(sim.trk + deg(p * Math.min(V / 5.6, 0.25 * 9.81 / V)) * h + l * V * 0.002 * h); sim.sel = n360(sim.trk);
  const c = sim.pista && campoCerca(sim), P = c && aLoc(sim, sim.pista.o); if (!P || Date.now() - (sim.fueraT || 0) < 6000) return; const a = rad(sim.pista.hdg), x = (P.x * Math.cos(a) - P.y * Math.sin(a)) * 1852, y = Math.abs(P.x * Math.sin(a) + P.y * Math.cos(a)) * 1852;
  if (Math.abs(x) > 12 && y < sim.pista.L / 2 && sim.gs > 8) { sim.fueraT = Date.now(); CV().toast(`Te vas por la ${x > 0 ? 'derecha' : 'izquierda'} de la pista: pie ${x > 0 ? 'izquierdo' : 'derecho'}.`, 3000); }
}
const n360f = v => ((v % 360) + 360) % 360;
// por dónde iba, cada 5 segundos de vuelo, para poder volver un minuto atrás después de un choque
const HC = ['lat', 'lon', 'alt', 'gs', 'trk', 'sel', 'pot', 'flap', 'flapC', 'gam', 'vsel', 'velMan', 'altSel', 'altModo', 'ap', 'vtrim'];
function apunta(h) {
  sim.tv = (sim.tv || 0) + h; const H = sim.hist = sim.hist || []; if (H.length && sim.tv - H.at(-1).tv < 5) return;
  H.push({tv: sim.tv, m: sim.m && {...sim.m, mano: null}, ...Object.fromEntries(HC.map(k => [k, sim[k]]))}); if (H.length > 30) H.shift();
}
function vuelve(q) {
  if (!sim) return; const {tv, m, ...e} = q; Object.assign(sim, e, {m: m && sim.m ? m : sim.m, bank: 0, gam: Math.max(0, q.gam || 0), fis: null, din: null, barr: null, beta: 0, suelo: false, apr: null, sale: null, rep: null, rescate: 0, pausa: false, t: Date.now(), uiPend: true}); sim.hist = sim.hist.filter(x => x.tv <= tv); sim.tv = tv;
  cortaTraza(); last = null; snaps = []; simUI(true); simTick(true); CV().toast('Estás donde ibas hace un minuto. El avión es tuyo.', 5000);
}
// tocar el suelo: en un campo, con poca velocidad vertical, es una toma; en otro sitio, un choque
function tierra(A, h) {
  apunta(h); const s = sueloBajo(); if (sim.alt > s.ft) return;
  const vs = sim.gs * A.KT * Math.sin(sim.gam) / 0.00508;
  if (s.campo && vs > -900 && A.ias(sim.gs, sim.alt) < A.actual.vno) {
    const G = sobreSuelo(sim.w), cruz = sim.man && G.gs > 15 ? ((G.trk - sim.trk + 540) % 360) - 180 : 0, ala = sim.man ? Math.abs(deg(sim.bank || 0)) : 0, mal = `${Math.abs(cruz) >= 6 ? ` Has tocado cruzado ${Math.round(Math.abs(cruz))}°: justo antes, pie ${cruz > 0 ? 'derecho' : 'izquierdo'} para poner el morro en la pista.` : ''}${ala >= 12 ? ` Y con ${Math.round(ala)}° de alabeo.` : ''}`;
    Object.assign(sim, {fis: null, din: null, barr: null, beta: 0, perdida: false, aviso: false, pista: sim.apr?.rw || (sim.tyd ? sim.pista : null), alt: s.ft, gam: 0, suelo: true, rodando: s.campo, bank: 0, despega: false});
    if (sim.ap && sim.apr) { sim.trk = sim.apr.rw.hdg; sim.sel = n360(sim.trk); }
    const dura = vs < -500 ? ' (dura)' : '';
    if (sim.tyd) tomaTyd(s.campo, vs, A);
    else { decir(`Toma${dura ? ' dura' : ''}.`, 1); CV().toast(`Simulador: toma en ${pname(s.campo)}${dura}, ${Math.round(-vs)} ft/min.${mal}`, 9000, {boton: ['Terminar el vuelo', () => CV().finSim.acaba()]}); }
  } else if ((CV().finSim?.choca || A.sinMotor) && !sim.leccion && !s.campo && vs > -700 && A.ias(sim.gs, sim.alt) < Math.max(48, A.vs(sim.flap) * 1.6, A.sinMotor && vs > -400 ? A.mejorPlaneo() + 8 : 0) && Math.abs(deg(sim.bank || 0)) < 15) {
    // despacio y nivelado fuera de un campo: una toma de emergencia. Se queda donde pare
    Object.assign(sim, {fis: null, din: null, barr: null, beta: 0, perdida: false, aviso: false, pista: null, alt: s.ft, gam: 0, suelo: true, rodando: null, bank: 0, despega: false, apr: null, ater: null, pot: 0});
    decir('Toma fuera de campo.', 1); CV().toast(`Toma fuera de campo, a ${CV().uv.txt(A.ias(sim.gs, sim.alt))} y ${Math.round(-vs)} ft/min. La app no sabe si ahí hay árboles, zanjas o cables.`, 9000, {ojo: 'toma', boton: ['Terminar el vuelo', () => CV().finSim.acaba()]});
  } else if ((CV().finSim?.choca || A.sinMotor) && !sim.leccion) {
    // (Ajustes → Simulador, y siempre con el motor parado: no hay con qué volver a subir): el vuelo se para ahí, y se elige qué hacer
    Object.assign(sim, {alt: s.ft, pausa: true, perdida: false, aviso: false, barr: null}); decir('Impacto con el terreno.', 1); CV().log?.('sim', `choque a ${Math.round(s.ft)} ft, ${Math.round(vs)} ft/min`, 1);
    const H = (sim.hist || []).filter(q => sim.tv - q.tv >= 55), q = H.at(-1) || sim.hist?.[0]; CV().finSim.choque(s.ft, vs, q && sim.tv - q.tv > 10 ? () => vuelve(q) : null);
  } else {
    // sin saltos de altitud: sale del suelo volando, a todo gas y a Vy, siguiendo la ladera si sube más que él, hasta 1000 ft por encima
    if (sim.rescate) { sim.alt = s.ft; sim.gam = Math.max(sim.gam, rad(3)); sim.barr = null; if (Date.now() - sim.rescate < 20e3) return; }
    sim.rescate = Date.now();
    const sobre = Math.ceil((s.ft + 1000) / 100) * 100; Object.assign(sim, {alt: s.ft, gam: rad(5), bank: 0, pot: 1, flap: 0, subeVy: true, gs: Math.max(sim.gs, A.tas(A.actual.vy, s.ft))});
    if ((sim.altSel ?? 0) < sobre) { sim.altSel = sobre; sim.altModo = 'fija'; }   // (si no, volvía a chocar)
    if (conM() && sim.m && !sim.man && sim.m.altB < sobre + 1) { const m = sim.m; if (m.ver !== 'IAS') m.vTras = sim.vsel; Object.assign(m, {ver: 'IAS', altB: sobre, mano: null}); sim.vsel = A.actual.vy; aplicaM(); }       // (el Auto-Pilot también sube: si no, volvía a bajar al monte)
    decir('Impacto con el terreno.', 1); CV().toast(`💥 Simulador: has chocado con el terreno (ahí está a ${Math.round(s.ft / 10) * 10} ft). Sigues en vuelo, a todo gas y subiendo a ${sobre.toLocaleString('es-ES', {useGrouping: 'always'})} ft: para pasar las montañas, sube antes.`, 6000, {grave: 'terreno'});
  }
  sim.uiPend = true;
}
// en tierra: carrera de despegue (todo gas, rota a la Vr) o frenada tras la toma hasta parar
// los flaps del despegue: el primer punto; con más de 16 nudos de viento, sin flaps (lista de comprobación del A-32)
const flapDesp = () => (simViento()?.kt ?? 0) > (CV().aeronaves.actual.flapsViento ?? 99) ? 0 : 1;
function rueda(h, w, A, F) {
  // rodando por las calles (rodaje.js): despacio, por la línea o llevándolo tú
  if (CV().rodaje?.va && !sim.despega) { const q = CV().rodaje.paso(h, {lat: sim.lat, lon: sim.lon, trk: sim.trk, gs: sim.gs, man: sim.man ? {pie: sim.man.pie ?? null, x: sim.man.x || 0, gas: sim.pot} : null}); if (q) { if (q.pot != null) sim.pot = q.pot; Object.assign(sim, {lat: q.lat, lon: q.lon, trk: q.trk, sel: n360(q.trk), gs: q.gs, gam: 0, bank: 0, rodando: null}); return; } }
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
  sim.gam = 0; sim.bank = 0; ruedaPies(h, w);
  if (sim.gs > 0.01) Object.assign(sim, mueve(sim, sim.trk, sim.gs * h / 3600));
  // rodando sin que lo lleves tú, al eje de la pista (con el tiempo acelerado la toma puede quedar unos metros a un lado)
  if (!sim.man && sim.pista && sim.gs > 2) {
    const c = campoCerca(sim), u = {x: Math.sin(rad(sim.pista.hdg)), y: Math.cos(rad(sim.pista.hdg))}, P = c && aLoc(sim, sim.pista.o), x = P ? P.x * u.y - P.y * u.x : 1;
    if (Math.abs(x) < 0.03) Object.assign(sim, aGeo({x: P.x - x * u.y * Math.min(1, h), y: P.y + x * u.x * Math.min(1, h)}, sim.pista.o));
  }
  // deja el suelo con margen sobre la pérdida: a la Vr justa (la del Coyote es casi su pérdida) entraba en pérdida nada más despegar, con el automático
  if (despega && va >= Math.max(F.vr * Math.sqrt(m / F.mtow), A.vs(sim.flap) * (sim.man ? 1.06 : 1.15)) && (!sim.man || sim.man.y < -0.15 || va > F.vr * 1.6)) {      // (sin tirar, el avión también acaba yéndose al aire: antes rodaba millas y millas)
    Object.assign(sim, {suelo: false, cab: false, despega: false, rodando: null, gam: rad(4), subeVy: true, altSel: sim.altModo === 'ruta' ? sim.altSel : Math.max(sim.altSel ?? 0, sim.alt + 1000)});
    sim.sale = {trk: sim.trk, alt: sim.alt + 400, id: campoCerca(sim)?.id}; if (!sim.tyd) { sim.rep = null; empiezaSalida(); }
    sim.depF = sim.man ? null : {alt: sim.alt, n: sim.flap}; decir('Rotación.'); sim.uiPend = true; return;
  }
  if (!despega && sim.gs < 0.5) { sim.gs = 0; if (sim.rodando) parado(sim.rodando); }
}
// despegar (también después de aterrizar): si está parado, se pone en la cabecera de la pista en uso con el viento que haya, a todo gas,
// rotación y subida a 1000 ft sobre el campo (o a lo que diga la ruta, si está activada, con el piloto automático). Con 🕹 abierto, lo despegas tú
// (en metros alrededor del centro de la pista, rw.o, que rara vez es el punto del campo)
const medioL = rw => Math.max(rw.real ? 0.04 : 0.1, rw.L / 1852 / 2);
const pistaGeo = (to, rw) => { const u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, Lh = medioL(rw); return {TH: suma([-Lh, u]), END: suma([Lh, u]), TO: suma([-Lh + 0.015, u])}; };
function despegar(v, ya) {
  if (!sim?.suelo) return; if (sim.mot) sim.mot.parado = false;
  if (!ya && sim.gs < 1 && CV().listas?.antes(() => { despegar(v, true); simUI(true); simTick(true); })) { CV().toast('Primero, la lista de chequeo: al acabarla, despegas.', 3500); return; }
  const A = CV().aeronaves, F = A.actual, c = campoCerca(sim);
  if (sim.gs < 1 && c) {
    // si has rodado hasta ella y estás alineado, sale desde ahí; si no, el avión se pone en la cabecera
    const ya = CV().rodaje?.alineado(c, sim), rw = ya ? {...ya, ...CV().planta.sitio(c, ya)} : eligePista(c, simViento()) || sim.pista; CV().rodaje?.despega();
    if (rw && ya) { sim.trk = rw.hdg; sim.sel = n360(rw.hdg); sim.pista = rw; } else if (rw) { Object.assign(sim, aGeo(pistaGeo(c, rw).TO, rw.o)); sim.trk = rw.hdg; sim.sel = n360(rw.hdg); sim.pista = rw; snaps = []; }
  }
  Object.assign(sim, {rodando: null, apr: null, perdida: false, aviso: false, pausa: false, t: Date.now()});
  const pista = sim.pista ? `, pista ${sim.pista.id.split('').join(' ')}` : '';
  if (sim.man) { sim.cab = true; sim.flap = sim.flapC = 1; decir(`En cabecera${pista}. Tuyo el avión.`, 1); CV().toast(`Simulador: en cabecera. Gases a fondo y, a ${CV().uv.txt(F.vr)}, tira suave de la palanca. Si prefieres que despegue solo, pulsa otra vez «Despegar».`, 8000); sim.uiPend = true; return; }
  sim.flap = flapDesp(); decir(sim.flap ? 'Flaps uno, comprobados.' : 'Sin flaps, por el viento.');
  sim.despega = true; sim.vsel = v > 0 ? clamp(v, F.vy, F.vno) : F.crucero; sim.velMan = rAct == null || v > 0;
  sim.altSel = Math.ceil((sim.alt + 1000) / 100) * 100;
  if (sim.tyd) { sim.ap = true; sim.velMan = false; sim.altModo = 'fija'; }
  else if (rAct != null) { sim.ap = true; sigueAlt(); } else sim.altModo = 'fija';
  sim.m = null; sim.mOn = false;
  if (!(c && sim.pista && porRadio(c, `entrando en pista ${sim.pista.id} para despegar${sim.tyd ? ', tomas y despegues' : ''}`, `${vientoTxt()}, autorizado a despegar, pista ${sim.pista.id}`))) decir(`Despegando${pista}.`, 1);
  CV().toast(`Simulador: despegando de ${c ? pname(c) : 'la pista'}${sim.pista ? `, pista ${sim.pista.id}` : ''}${sim.tyd ? ' y al circuito' : rAct == null ? `; sube a ${sim.altSel} ft con el rumbo de la pista` : ' y a seguir la ruta'}.`);
  sim.uiPend = true;
}
// con los mandos abiertos, la primera vez te deja en cabecera para que despegues tú; si lo pulsas otra vez sin haberte movido, cierra los mandos y despega solo
// las órdenes del AI-Pilot (aipilot.js): las mismas del piloto automático y de los valores, sin que cuenten como que los has tocado tú
let deIA = false;
CV().simIA = {
  ap() { if (!sim) return; if (sim.man) CV().simMando(false); Object.assign(sim, {velMan: false, apr: null, ...(sim.pausa ? {pausa: false, t: Date.now()} : {})}); if (sim.suelo) { if (!sim.despega) despegar(undefined, true); } else { sim.ap = true; sigueAlt(); siembra(); } simUI(true); simTick(true); },
  pon(k, v) { deIA = true; try { CV().simPon(k, v); } finally { deIA = false; } },
  finTyd: () => finTyd(),
  aterriza(v) { if (sim) { sim.ater = v ? CV().guia.ruta?.pts?.at(-1)?.id ?? null : null; sim.recuerdo = v ? null : sim.recuerdo; sim.apr = sim.rep = null; } },
  // deja de mandar: el avión es tuyo o, si se ha quedado sin conexión, del vuelo automático
  suelta(auto) { if (sim) { sim.auto = !!auto; if (auto && rAct != null && !sim.suelo) { sim.ap = true; sim.velMan = false; sigueAlt(); } else { sim.ater = null; sim.velMan = true; if (sim.m?.mano) { sim.m.mano = null; Object.assign(sim.m, {ap: true, fd: true, bank: 0, vs: 0}); } } sim.uiPend = true; } }
};
// ponerlo parado en tierra, en un sitio de un campo (el aparcamiento)
CV().simPosa = ({lat, lon, hdg, campo}) => {
  if (!sim || !sim.suelo) return false; finTyd(); Object.assign(sim, {lat, lon, trk: n360f(hdg), sel: n360(hdg), alt: elevFt(campo), altSel: elevFt(campo), altModo: 'fija', gs: 0, vsel: 0, pot: 0, flap: 0, flapC: 0, ap: false, apr: null, ater: null, pista: null, rodando: null, cab: false, despega: false, pausa: false, drag: false, t: Date.now()});
  cortaTraza(); last = null; snaps = []; sim.uiPend = true; simTick(true); return true;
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
  const L = (CV().all || []).filter(a => CV().elevDe(a) != null && CV().catOf?.(a) !== 'heli' && Math.abs(a.lat - sim.lat) < 1.5 && Math.abs(a.lon - sim.lon) < 2).map(a => [nm(sim, a), a]).sort((x, y) => x[0] - y[0]);
  return L.find(x => eligePista(x[1], w))?.[1] || null;
}
CV().simTyd = aviso => {
  if (!sim) return;
  const T = sim.tyd;
  if (T && !T.ultima && !(sim.suelo && sim.gs < 1 && !sim.despega)) { T.ultima = true; T.rueda = 0; decir('La última: toma completa.', 1); CV().toast(aviso || 'Esta es la última: aterriza y para. Si vuelves a pulsar, se quitan ya.', aviso ? 8000 : 5000); }
  else if (T) { finTyd(); sim.apr = null; if (!sim.man) { sim.ap = false; sim.sel = n360(sim.trk); sim.altSel = Math.round(sim.alt / 10) * 10; sim.vsel = Math.round(CV().aeronaves.ias(sim.gs, sim.alt)); } }
  else {
    const c = campoTyd(); if (!c) return CV().toast('No hay ningún campo con pista cerca del avión.');
    const d = nm(sim, c); if (rAct != null) activar(false);
    Object.assign(sim, {tyd: {campo: c, tomas: [], ultima: false, rueda: 0}, apr: null, sale: null, altModo: 'fija', velMan: false, pausa: false, t: Date.now()});
    if (!sim.man) sim.ap = true;
    CV().toast(`Tomas y despegues en ${pname(c)}${d > 2 ? `, a ${n1(d)} NM` : ''}. Pulsa otra vez cuando quieras que la siguiente sea la última. Con 🕹 las haces tú.`, 7000); decir(`Tomas y despegues en ${pname(c)}.`, 1);
    if (sim.suelo) despegar();
  }
  simUI(true); simTick(true); CV().guia.ruta?.estado?.();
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
  const T = sim.tyd, rw = sim.pista || eligePista(c, simViento()), P = aLoc(sim, rw.o), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, L = medioL(rw) * 2 * 1852;
  const dist = Math.round((P.x * u.x + P.y * u.y) * 1852 + L / 2), lat = Math.round((P.x * u.y - P.y * u.x) * 1852), fpm = Math.round(-vs), dentro = c === T.campo && Math.abs(lat) < 40 && dist > -30 && dist < L;
  T.tomas.push({fpm, dist, lat, ias: Math.round(A.ias(sim.gs, sim.alt)), dentro, piloto: !!sim.man});
  sim.pista = rw; sim.apr = null; sim.sale = null; T.rueda = !T.ultima && L - dist > 450 ? 3 : 0;   // sin pista de sobra: para y sale otra vez de la cabecera
  const como = fpm > 500 ? 'dura' : fpm > 300 ? 'firme' : 'suave', n = T.tomas.length;
  CV().toast(`Toma ${n}: ${como}, ${fpm} ft/min · ${dentro ? `a ${dist} m del umbral · ${Math.abs(lat) < 2 ? 'en el eje' : `${Math.abs(lat)} m a la ${lat > 0 ? 'derecha' : 'izquierda'} del eje`}` : 'fuera de la pista'}.`, 7000);
  decir(`Toma ${n}, ${dentro ? como : 'fuera de la pista'}.`, 1);
}
function finTyd(calla) {
  const T = sim?.tyd; if (!T) return; sim.tyd = null; sim.sale = null; setTimeout(() => CV().guia.ruta?.estado?.(), 0); if (calla) return;
  const l = T.tomas, m = k => Math.round(l.reduce((s, t) => s + Math.abs(t[k]), 0) / l.length);
  CV().toast(l.length ? `Fin de tomas y despegues: ${l.length} toma${l.length > 1 ? 's' : ''} en ${pname(T.campo)}; de media, ${m('fpm')} ft/min y ${m('lat')} m del eje.` : 'Fin de tomas y despegues.', 7000);
}
CV().simTomas = () => sim?.tyd ? {campo: sim.tyd.campo, tomas: sim.tyd.tomas, ultima: sim.tyd.ultima} : null;
// parado en la pista: si es el destino de la ruta, se desactiva (y el vuelo grabado se cierra)
function parado(c) {
  const rw = sim.apr?.rw;
  sim.rodando = null; sim.apr = null; sim.ater = sim.recuerdo = null;
  if (sim.tyd && !sim.tyd.ultima) {   // pista corta (o te has parado a mano): otra vez desde la cabecera
    if (!sim.man) return despegar(undefined, true);
    CV().toast('Parado. «🛫 Despegar» te pone otra vez en la cabecera.', 5000); sim.uiPend = true; return;
  }
  const eraTyd = !!sim.tyd; finTyd();
  sim.ap = false; sim.vsel = 0; sim.altSel = sim.alt; sim.altModo = 'fija'; localStorage.setItem('pistalibre-sim-alt', 'fija');
  decir(`Parado en ${pname(c)}.`);
  if (!eraTyd) CV().toast(`Simulador: parado en ${pname(c)}${rw ? `, pista ${rw.id}` : ''}. Para volver a volar, «🛫 Despegar»; si antes activas una ruta, la seguirá.`, 7000, CV().rodaje ? {boton: ['Salir de la pista', () => CV().rodaje.sale()]} : undefined);
  const pts = CV().guia.ruta?.pts || []; if (rAct != null && rAct >= pts.length - 2 && pts.at(-1) && nm(pts.at(-1), c) < 1.5) activar(false);
  sim.uiPend = true;
}
// ---------- circuito de aterrizaje (piloto automático) ----------
// A 8 NM del destino se elige la pista por el viento y se monta el circuito de tráfico, por el lado y a la altura del
// campo (ficha del campo; sin dato, por la izquierda y a 1000 ft): entrada a 45° al tramo de viento en cola (o, si llegas por el otro lado, por la vertical del campo y
// por encima del circuito, bajando por fuera), viento en cola, base y final, con la velocidad y los flaps de cada tramo; en final, la senda hasta
// el punto de toma, la recogida y la toma; luego frena por la pista. Si en final va alto, bajo, rápido o desviado:
// motor y al aire, y otra vuelta al circuito. Cada punto lleva la altitud a la que pasar por él.
// (quién llega: el avión del simulador o, mientras se calcula una propuesta para la tarjeta de llegada, el que dé ella: llegada.js)
let prop = null; const av = () => prop || sim;
function eligePista(a, w) {
  const P = CV().pistas, cs = P?.cabeceras(a) || []; if (!cs.length) return null;
  const con = c => ({...c, ...CV().planta.sitio(a, c)});      // con su sitio de verdad: o (centro), L (largo) y hdg (rumbo)
  if (!w || w.kt < 1 || w.dir == null) return {...con(cs.reduce((b, c) => c.len > b.len ? c : b)), cara: 0, cruz: 0};
  const c = P.evalua(a, w).rw; return c ? {...con(c), cruz: Math.abs(c.cruz)} : null;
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
const conPuntos = () => CV().salida.modo('l') !== 'directo';      // (por dónde se sale y se llega lo elige el piloto en Ajustes: salida.js)
// para los Ajustes: llegar y salir por los puntos de notificación, y que la app haga tus llamadas en el circuito
CV().simOpc = {cambia() { if (sim) { sim.rep = null; if (sim.sale?.plan && sim.suelo) sim.sale = null; planVer = ''; } }, get llamadas() { return localStorage.getItem(MISR) !== '0'; }, set llamadas(v) { localStorage.setItem(MISR, v ? '1' : '0'); }};
const txPunto = p => `${p.cod} ${p.nom || ''} ${p.obs || ''}`, cPunto = p => p.cod.replace(/\s+(RWY|DEP|ARR)\b.*$/, '').slice(0, 16);
// (los que son solo de salida, solo de llegada, de otra pista o de helicópteros, no valen)
function puntosDe(a, sale) {
  const rw = prop ? prop.rw : eligePista(a, simViento())?.id, L = (CV().puntosVfr?.de(a) || []).filter(p => {
    const d = nm(a, p), t = txPunto(p), r = (t.match(/\bRWY (\d\d[LRC]?)/) || [])[1];
    return d > 1 && d < 16 && !(sale ? /\bARR\b|LLEGADAS|-A\d\b/ : /\bDEP\b|SALIDAS|-D\d\b/).test(t) && !/\bFATO\b|HELIC/i.test(t) && (!r || !rw || r === rw);
  });
  for (const k of ['o', 'p', 'r']) { const x = L.filter(p => p.k === k && (k !== 'r' || p.cod.length <= 4)); if (x.length) return x; }
  return [];
}
const angulo = (a, b) => Math.abs((a - b + 540) % 360 - 180);
function mejorPunto(L, de, a, tope) { let m = null; for (const p of L) { const t = nm(de, p) + nm(p, a); if (t <= tope && (!m || t < m.t)) m = {p, t}; } return m?.p || null; }
function eligeLlegada(to, hechos) {
  const M = CV().salida.modo('l'), mio = M === 'punto' ? CV().salida.elegido(to, 'l') : null; if (M === 'directo') return null; if (mio) return hechos.length || nm(av(), to) < nm(mio, to) + 0.5 ? null : mio;
  const yo = av(), L = puntosDe(to), d = nm(yo, to), u = hechos.at(-1), torre = CV().radio?.estCircuito?.(to)?.rol === 'twr';
  if (u) return mejorPunto(L.filter(p => !hechos.includes(p) && nm(p, to) < nm(u, to) - 1.5), yo, to, d * 1.15);
  return mejorPunto(L.filter(p => d > nm(p, to) + 0.5 && (torre || angulo(brg(to, yo), brg(to, p)) < 120)), yo, to, Infinity);
}
const pdicho = p => `punto ${cPunto(p)}`;
// hacia el punto que toca: {p, trk, alt (si ya toca bajar), v} o null si no hay ninguno
function haciaPunto() {
  if (!sim || !conPuntos() || sim.apr || !(sim.ap || sim.tyd) || !circOk() && !sim.tyd) return null;
  const R = CV().guia.ruta, pts = R?.pts || [];
  const to = sim.tyd ? sim.tyd.campo : rAct != null && rAct >= pts.length - 2 ? CV().byId[pts.at(-1)?.id] : null; if (!to) return null;
  if (!sim.tyd && (pts.at(-2)?.vfr && pts.at(-2).ad?.some(x => x === to.icao || x === to.id) || rInt && nm(sim, to) > 10)) return null;
  let Q = sim.rep; if (Q?.id !== to.id) Q = sim.rep = {id: to.id, hechos: [], p: undefined};
  if (Q.fin) return null;
  if (Q.p === undefined) { Q.p = eligeLlegada(to, Q.hechos); Q.min = 99; if (!Q.p) { Q.fin = true; return null; } decir(`Hacia el ${pvoz(Q.p)}${Q.p.nom ? `, ${Q.p.nom}` : ''}.`, 1); CV().toast(`Simulador: a ${pname(to)} se llega por el punto ${cPunto(Q.p)}${Q.p.nom ? ` (${Q.p.nom})` : ''}.`, 5000); sim.uiPend = true; }
  if (pasado(Q)) {
    const p = Q.p; Q.hechos.push(p); Q.p = undefined; porRadio(to, `${pdicho(p)}, ${Math.round(sim.alt / 100) * 100} pies, ${sim.tyd ? 'para tomas y despegues' : 'para aterrizar'}`) || decir(`${pvoz(p)}.`);
    return haciaPunto();
  }
  // a la altura de cruce del campo, bajando a unos 500 ft/min para llegar con ella al punto; hasta entonces, la del tramo
  const D = CV().circuitoDe?.(to), alt = Math.round((elevFt(to) + (D?.cruce ?? (D?.alt ?? 1000) + 500)) / 50) * 50, d = nm(sim, Q.p), V = Math.max(40, sim.gs);
  const toca = d + Math.max(0, nm(Q.p, to) - 2) < Math.max(3, Math.max(0, sim.alt - alt) / 500 * V / 60 + 1);
  return {p: Q.p, trk: brg(sim, Q.p), alt: toca ? alt : !sim.tyd && sim.altModo === 'ruta' ? R.legAlt(pts.length - 2) : null, v: d < 3 ? CV().aeronaves.actual.circ.vDw : null};
}
// ---------- la salida ----------
// A dónde se va al salir: al punto de la ruta que sigue al campo o, si el piloto ha elegido uno en la ficha (o el campo tiene torre, y entonces cuentan los suyos), al punto de notificación. Un punto que solo consta
// como de llegada, o que no se sabe para qué es en un campo sin torre, no se usa para salir
const puntosSal = (c, a) => {
  const M = CV().salida.modo('s'), mio = M === 'punto' ? CV().salida.elegido(c, 's') : null; if (M === 'directo') return null; if (mio) return mio;
  const torre = CV().radio?.estCircuito?.(c)?.rol === 'twr', L = puntosDe(c, true).filter(p => nm(p, c) < nm(a, c) && (torre || /\bDEP\b|SALIDAS|-D\d\b/.test(txPunto(p))));
  return mejorPunto(L, c, a, nm(c, a) * 1.35);
};
function planSalida(c, rw) {
  const P = CV().guia.ruta?.pts || []; if (!c || !rw || rAct == null || P.length < 2) return null; let i = Math.max(0, rAct + 1); if (P[i] && nm(P[i], c) < 1 && P[i + 1]) i++; const a = P[i]; if (!a || a.id === c.id || nm(a, c) < 1) return null;
  const A = CV().aeronaves, F = A.actual, e = elevFt(c), pto = puntosSal(c, a), al = pto || a, rw1 = rw.o && rw.L ? rw : {...rw, ...CV().planta.sitio(c, rw)};
  const X = CV().salida.plan({campo: c, rw: rw1, a: {lat: al.lat, lon: al.lon, nom: pto ? `el punto ${cPunto(pto)}` : pname(a)}, grad: Math.max(150, A.caida(F.vy, 0, 1, e + 500) * 0.85) / Math.max(30, A.tas(F.vy, e + 500)) * 60, alt: CV().guia.ruta.legAlt(Math.max(0, i - 1))});
  return Object.assign(X, {pto, ver: Math.random(), i: 0});
}
// en tierra, con una ruta activa, la salida ya se ve en el mapa antes de despegar; se rehace si cambia la pista, el punto siguiente o lo que se sabe del campo
let planTierra = null, planVer = '', planT = 0;
function salidaTierra() {
  if (!sim?.suelo || sim.tyd || rAct == null) { planTierra = null; planVer = ''; return null; } const c = campoCerca(sim), rw = c && (CV().rodaje?.alineado?.(c, sim) || eligePista(c, simViento())); if (!c || !rw) return planTierra = null;
  const C = CV().circuitoDe(c), P = CV().guia.ruta?.pts || [], n = P[Math.max(0, rAct + 1)], s = [c.id, rw.id, rAct, n?.id, n?.lat, P[1]?.lat, C.alt, C.cruce, C.lado(rw.id), CV().aeronaves.actual.id].join('|');
  if (s !== planVer || planTierra?.relieve == null && Date.now() - planT > 3000) { planVer = s; planT = Date.now(); CV().espacios?.ensure?.(); planTierra = planSalida(c, rw); } return planTierra;
}
function empiezaSalida() {
  const c = campoCerca(sim), X = planSalida(c, sim.pista || c && eligePista(c, simViento())); if (!X) return; sim.sale.plan = X;
  if (sim.man) return; const V = CV().salida.avisos(X); CV().toast(`Salida por la ${X.pista}. ${X.t} ${V.join(' ')}`, 9000); decir(X.t.replace(/\(.*?\)/g, '').replace(/(\d)\.(\d)/g, '$1$2').replace(/ ft/g, ' pies'), 1); CV().log?.('salida', `${c.icao || c.id} ${X.pista}: ${X.t} ${V.join(' ')}`, X.zonas.length ? 1 : 0);
}
// {trk, alt: la que hay que alcanzar} o null si ya se ha acabado y toca la ruta. De un tramo se pasa al siguiente cuando se ha llegado a su sitio Y se tiene su altura: si el avión sube menos de lo calculado, sigue recto
function guiaSalida() {
  const X = sim.sale.plan, T = X.tramos;
  while (X.i < T.length) {
    const w = T[X.i], al = nm(sim, w) * Math.cos(rad(brg(sim, w) - w.trk)), xt = nm(sim, w) * Math.sin(rad(brg(sim, w) - w.trk));      // (lo que falta a lo largo del tramo, y a qué lado queda su línea: + a la derecha)
    if (al > 0.08 || sim.alt < w.alt - 30) return {trk: n360f(w.trk + (X.i && X.tarde ? 0 : clamp(xt * 90, -25, 25))), alt: Math.max(w.alt, X.i + 1 < T.length ? T[X.i + 1].alt : 0)};
    if (al < -0.2) X.tarde = true; X.i++; sim.uiPend = true;
  }
  if (X.pto) { X.Q ??= {p: X.pto}; if (!pasado(X.Q)) return {trk: brg(sim, X.pto), alt: 0}; porRadio(CV().byId[X.campo], `${pdicho(X.pto)}, abandonando`) || decir(`${pvoz(X.pto)}.`); }
  sim.sale = null; sim.uiPend = true; return null;
}
// el sitio al que se va ahora durante la salida (para la senda y el rótulo)
function salidaAhora() {
  const X = sim?.sale?.plan; if (!X || !sim.ap) return null; const w = X.tramos[X.i]; if (!w) return X.pto || null;
  return nm(sim, w) * Math.cos(rad(brg(sim, w) - w.trk)) > 0.3 ? {lat: w.lat, lon: w.lon, cod: 'la salida'} : {...mueve(sim, w.trk, 2), cod: 'la salida'};
}
CV().simSalida = () => sim?.suelo ? salidaTierra() : sim?.sale?.plan || null;
function pasado(Q) { const d = nm(sim, Q.p); Q.min = Math.min(Q.min ?? 99, d); return d < 0.3 || Q.min < 0.8 && d > Q.min + 0.1; }
const pvoz = p => `punto ${cPunto(p).length <= 4 && CV().radio?.deletrea ? CV().radio.deletrea(cPunto(p)) : cPunto(p)}`;
// el punto al que se va ahora (para la pantalla y la senda)
const puntoAhora = () => !sim || sim.suelo || sim.apr || !(sim.ap || sim.tyd) ? null : salidaAhora() || (sim.rep && !sim.rep.fin && (sim.tyd ? sim.rep.id === sim.tyd.campo.id : rAct != null && rAct >= (CV().guia.ruta?.pts?.length || 0) - 2) ? sim.rep.p : null) || null;
// el relieve más alto de lo que queda de ruta hasta el campo (ft), sin contar la última milla
function cresta(to) {
  const P = CV().guia.perfil?.ruta?.(); if (!P?.real || !P.s.length) return null; const Q = P.s.filter(p => { const d = nm(p, to); return d > 1 && d < nm(av(), to) + 0.3 && P.D - p.d < 12; }).map(p => p.t); return Q.length ? Math.max(...Q) : null;
}
// El circuito tiene que caber entre los montes. El normal, si libra el relieve; si no, se miden los demás (más pequeño, por el otro lado si el campo no dice
// cuál es, directo a la final por el valle, o en espiral sobre el campo) y se vuela el que más margen deja
const relieveCampo = to => [[0, 0], [0.05, 0.06], [0.05, -0.06], [-0.05, 0.06], [-0.05, -0.06]].map(([y, x]) => CV().perfil?.altoYa?.(to.lat + y, to.lon + x)).every(h => h != null);
function holguraC(Q) {
  const T = CV().perfil.altoYa; const yo = av(); let a = {lat: yo.lat, lon: yo.lon, alt: yo.alt}, min = 9e9;
  for (const wp of Q.wps) { const L = nm(a, wp), k = Math.max(1, Math.ceil(L / 0.1)); for (let j = 1; j <= k; j++) { const f = j / k, la = a.lat + (wp.lat - a.lat) * f, lo = a.lon + (wp.lon - a.lon) * f; if (wp.final || wp.tramo === 'base' && f > 0.6 || nm({lat: la, lon: lo}, Q.to) < 0.35) continue; for (const o of [-0.12, 0.12]) { const t = T(la + o / 60, lo + o / 60); if (t == null) return null; min = Math.min(min, a.alt + (wp.alt - a.alt) * f - t); } }
    if (a.alt - wp.alt > 900 * Math.max(0.3, L) + 300) min = Math.min(min, -50);       // (bajar eso en ese trecho no se puede)
    a = wp; }
  return min;
}
function eligeCircuito(to, rw, F, modo) {
  const e = elevFt(to), D = CV().circuitoDe?.(to), cr = cresta(to), hx = Math.max(e + 1500, cr != null ? cr + 500 : 0), base = {modo, Q: planCircuito(to, rw, F, modo)}, h = modo === 'aire' || !CV().perfil?.altoYa ? null : holguraC(base.Q);
  if (h == null || h >= 250) return base;
  const nota = (x, p) => Math.min(400, x) - p, L = [[nota(h, 0), base]], lados = D?.lado?.(rw.id) ? [1] : [1, -1];
  for (const esc of [1, 0.75, 0.6, 0.5]) for (const lado of lados) for (const [m, c] of [['lado'], ['recta'], ['montaña', 0.45], ['montaña', 0], ['montaña', -0.45]]) {
    const op = {esc, lado, c}, Q = planCircuito(to, rw, F, m, m === 'montaña' ? Math.max(hx, Math.min(av().alt, hx + 500)) : null, op), k = holguraC(Q); if (k != null) L.push([nota(k, (1 - esc) * 60 + (lado < 0 ? 15 : 0) + (m === 'montaña' ? 40 : 10)), {modo: m, Q, k}]);
  }
  const X = L.sort((x, y) => y[0] - x[0])[0][1]; if ((X.k ?? h) < 200 && !prop) CV().toast(`${pname(to)} está encajonado: el mejor circuito pasa a solo ${Math.max(0, Math.round((X.k ?? h) / 10) * 10)} ft del relieve.`, 7000);
  return X;
}
function planCircuito(to, rw, F, modo, hV, op = {}) {
  const D = CV().circuitoDe?.(to), esc = op.esc ?? 1, C = {...F.circ, alt: D?.alt ?? F.circ.alt, lat: F.circ.lat * esc, fin: F.circ.fin * esc}, e = elevFt(to), Hc = e + C.alt, Hx = e + (D?.cruce ?? C.alt + 500), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, n0 = ladoN(to, rw, u), n = {x: n0.x * (op.lado ?? 1), y: n0.y * (op.lado ?? 1)}, hB = Math.min(C.alt * 0.42, 450, esc < 1 ? C.fin * 560 : 9e9);
  const Lh = medioL(rw), lat = C.lat, fin = C.fin;
  const TH = suma([-Lh, u]), TD = suma([-Lh + Math.min(0.06, Lh * 0.5), u]), END = suma([Lh, u]);
  const DW0 = suma([1, END], [0.4, u], [lat, n]), AB = suma([1, TH], [lat, n]), B = suma([1, TH], [-fin, u], [lat, n]), FT = suma([1, TH], [-fin, u]);
  const M = suma([0.5, DW0], [0.5, AB]), E = suma([1, M], [Math.SQRT1_2, u], [Math.SQRT1_2, n]);
  // cada punto: dónde, el tramo que lleva a él (para la voz y la pantalla), la altitud al pasar, la velocidad y los flaps
  const p = (q, tramo, alt, v, flap, extra) => ({...aGeo(q, rw.o), q, tramo, alt, v, flap, ...extra});
  const dw = [p(DW0, 'costado', Hc, C.vDw, 0), p(AB, 'viento en cola', Hc, C.vDw, 0),
    p(B, 'viento en cola, bajando', e + C.alt * 0.65, C.vBase, C.flapDw), p(FT, 'base', e + hB, C.vBase, C.flapDw),
    p(TD, 'final', e, C.vFin, C.flapFin, {final: true})];
  let wps;
  if (modo === 'recta') wps = [p(suma([1, TH], [-3, u]), 'hacia la final larga', e + Math.min(C.alt, 3 * 330), C.vBase + 5, C.flapDw), p(FT, 'final larga', e + hB, C.vBase, C.flapDw), dw[4]];
  else if (modo === 'aire') wps = [p(suma([1, END], [0.5, u]), 'motor y al aire', e + C.alt * 0.6, F.vy, 1, {aire: true}), ...dw];
  else if (modo === 'montaña') {
    // media milla de radio, por el lado del circuito, bajando unos 1000 ft por vuelta hasta la altura del circuito; luego, viento en cola
    const cE = suma([op.c ?? 0.45, n]), R = 0.45, V = []; let h = hV; const g0 = op.c ? Math.atan2(-cE.y, -cE.x) : Math.atan2(-n.y, -n.x), s = n.x * u.y - n.y * u.x > 0 ? 1 : -1;
    for (let k = 1; h > Hc + 60; k++) { h = Math.max(Hc, h - 170); const g = g0 + s * k * Math.PI / 3; V.push(p({x: cE.x + R * Math.cos(g), y: cE.y + R * Math.sin(g)}, 'bajando en espiral sobre el campo', h, C.vDw, 0)); }
    wps = [p({x: 0, y: 0}, 'hacia la vertical del campo, por encima del monte', hV, C.vDw, 0), ...V, ...dw];
  }
  else if (modo === 'muerto') {
    // llegas por el lado contrario al circuito: se cruza el campo por el centro, por encima del circuito (Hx); pasado el viento
    // en cola se baja por fuera de él, se da la vuelta y se entra a 45° al centro del viento en cola, ya a su altura
    const L = k => suma([lat + k, n]);
    wps = [p({x: 0, y: 0}, 'hacia la vertical del campo', Hx, C.vDw, 0), p(L(0.4), 'cruzando por encima del circuito', Hx, C.vDw, 0), p(L(1.7), 'bajando por fuera del circuito', Hc + (Hx - Hc) * 0.45, C.vDw, 0),
      p(suma([1, L(1.7)], [1.8, u]), 'bajando por fuera del circuito', Hc, C.vDw, 0), p(M, 'entrada a 45°', Hc, C.vDw, 0), ...dw.slice(1)];
  }
  else wps = [p(E, 'hacia la entrada a 45°', Hc, C.vDw, 0), p(M, 'entrada a 45°', Hc, C.vDw, 0), ...dw.slice(1)];
  return {op, rw, to, e, Hc, u, n, TH, TD, END, wps, i: 0, desde: {lat: av().lat, lon: av().lon, alt: av().alt}, ver: Math.random()};
}
// tus llamadas en el circuito: con el piloto automático las hace la app por la radio, como las haría un piloto (y la torre, si la hay,
// contesta). Con 🕹 no: te tocan a ti, y solo se dice en qué tramo estás
const MISR = 'pistalibre-sim-misradios', misRadios = () => localStorage.getItem(MISR) !== '0' && !sim?.man && !CV().radioSim?.mia && CV().radio?.transmite; CV().simMisRadios = () => !!misRadios();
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
  if (que && porRadio(Q.to, ...que)) { CV().radioSim?.oyen(Q.to, T); return; }
  if (T === 'costado' || T === 'motor y al aire') return;
  decir(wp.final ? `Final, ${P.replace(/(\d)(\d)/, '$1 $2')}.` : T[0].toUpperCase() + T.slice(1) + '.');
}
// por dónde se llega: ya alineado con la final, por el lado del circuito o por el otro
function porDonde(to, rw, q) {
  const P = aLoc(q, rw.o), u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, n = ladoN(to, rw, u), ax = P.x * u.x + P.y * u.y, ny = P.x * n.x + P.y * n.y;
  return ax < -2 && Math.abs(ny) < Math.max(0.4, -ax * 0.2) && Math.abs(((q.trk - rw.hdg + 540) % 360) - 180) < 40 ? 'recta' : ny > 0.3 ? 'lado' : 'muerto';
}
// La propuesta para la tarjeta de llegada (llegada.js): los mismos puntos de notificación, el mismo circuito y el mismo relieve que usa el Auto-Pilot del simulador, para un avión q {lat, lon, alt, trk}
// que llega con el viento w. cab: la cabecera elegida (de CV().pistas.cabeceras) o null, para la que toque con ese viento. hechos: los puntos de notificación ya pasados
CV().propLlegada = (to, q, w, cab, hechos = []) => {
  const rw = cab ? {...cab, ...CV().planta.sitio(to, cab)} : eligePista(to, w); if (!rw) return null;
  try {
    prop = {...q, w, rw: rw.id}; const p = eligeLlegada(to, hechos), de = p ? {lat: p.lat, lon: p.lon, trk: brg(p, to), alt: Math.max(Math.min(q.alt, elevFt(to) + 1000), q.alt - 300 * nm(q, p))} : q; prop = {...prop, ...de};      // (con punto de notificación, al circuito se entra desde él)
    const X = eligeCircuito(to, rw, CV().aeronaves.actual, porDonde(to, rw, de)); return {rw, modo: X.modo, Q: X.Q, punto: p, k: X.k ?? null, relieve: relieveCampo(to), elev: elevFt(to)};
  } finally { prop = null; }
};
// el piloto ha elegido otra pista en la tarjeta con el circuito ya empezado: se hace otro, por esa
CV().simOtraPista = id => { if (sim?.apr && !sim.tyd && !sim.suelo && sim.apr.rw.id !== id) { sim.apr = null; sim.uiPend = true; } };
function circuito(to, w, A, F) {
  const d = nm(sim, to);
  if (!sim.apr) {
    if (d > 8) return null;
    const rw = !sim.tyd && CV().llegada?.pista(to) || eligePista(to, w); if (!rw) return null;      // (la que dice la tarjeta de llegada, si está puesta: lo que se lee es lo que se hace)
    if (!relieveCampo(to) && (sim.espT ??= Date.now()) > Date.now() - 5000) return null;       // (sin el relieve de alrededor no se elige circuito; si en 5 s no llega, el normal)
    // si acabas de despegar de ese mismo campo, no hay que «llegar»: se sigue recto y se entra en el circuito por el viento cruzado
    const mismo = sim.sale?.hecho === to.id && (!sim.pista || sim.pista.id === rw.id); sim.sale = null;   // (si ha cambiado el viento, y con él la pista, se entra como quien llega)
    const modo = mismo ? 'aire' : porDonde(to, rw, sim);
    sim.espT = null; const X = eligeCircuito(to, rw, F, modo), alto = X.modo === 'montaña'; sim.apr = X.Q;
    const vt = w ? `, viento ${String(w.dir).padStart(3, '0')}/${w.kt}${rw.cara > 0 ? `: ${rw.cara} kt de cara` : rw.cara < 0 ? `: ${-rw.cara} kt de cola` : ''}${rw.cruz ? `, ${rw.cruz} de cruzado` : ''}` : '';
    const como = modo === 'aire' ? 'otra vuelta al circuito' : X.modo === 'recta' ? 'directo a final' : alto ? 'por encima del monte hasta la vertical, y espiral' : X.modo === 'lado' ? 'entrada a 45° al viento en cola' : `cruzando el campo a ${Math.round((CV().circuitoDe?.(to).cruce ?? 1500) / 50) * 50} pies y entrada al viento en cola`;
    const der = CV().circuitoLado?.(to, rw.id) === 'D';
    CV().toast(`Simulador: circuito ${der ? 'por la derecha' : 'por la izquierda'} de ${pname(to)}, pista ${rw.id}${vt}; ${como}, a ${Math.round(sim.apr.Hc / 10) * 10} ft${CV().circuitoDe?.(to).lado(rw.id) ? '' : ' (no hay dato del lado: ponlo en la ficha del campo)'}.`, 5000);
    decir(`Circuito ${der ? 'por la derecha' : 'por la izquierda'} de ${pname(to)}, pista ${rw.id.split('').join(' ')}, ${como}.`);
    sim.uiPend = true;
  }
  const Q = sim.apr, P = aLoc(sim, Q.rw.o), V = Math.max(25, sim.gnd?.gs ?? sim.gs);
  // tramo actual: del punto anterior (o de donde empezó el circuito) al siguiente
  const tramo = i => { const a = i ? Q.wps[i - 1].q : aLoc(Q.desde, Q.rw.o), b = Q.wps[i].q, L = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y)); return {a, b, L, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L}; };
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
  if (wp.final && sim.man) { if (al - t.L > 0.3) { Object.assign(sim.apr, planCircuito(Q.to, Q.rw, F, 'aire', null, Q.op)); decir('Al aire. Otra vuelta.'); } }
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
      sim.depF = {alt: Q.e, n: 1}; decir('Motor y al aire.', 1); porRadio(Q.to, `motor y al aire, pista ${Q.rw.id}`); CV().toast(`Simulador: motor y al aire (${por} en la final). Otra vuelta al circuito.`);
      Object.assign(sim.apr, planCircuito(Q.to, Q.rw, F, 'aire', null, Q.op), {idas: Q.idas}); sim.uiPend = true;
      return {trk: crs, rot, vs: 800, v: F.vy, flap: 1, senda: false, gases: 1};
    }
  }
  return {trk, rot, vs, v, flap, senda: !!wp.final, gases, altT};
}
// el circuito en el mapa (línea magenta discontinua) y para la senda de la vista 3D
let circLinea = null, circVer = null;
function pintaCircuito() {
  const Q = sim?.apr, S = Q || !sim || sim.man && !sim.suelo ? null : CV().simSalida(), v = Q ? Q.ver : S ? S.ver : null; if (v === circVer) return; circVer = v;
  if (!Q && !S) { circLinea?.remove(); circLinea = null; return; }
  const ll = S ? [...S.pts, S.a].map(p => [p.lat, p.lon]) : [[Q.desde.lat, Q.desde.lon], ...Q.wps.map(p => [p.lat, p.lon])];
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
  return {elev: elevFt(to), lado: CV().circuitoLado?.(to, rw.id), a: aGeo(g.TH, rw.o), b: aGeo(g.END, rw.o), ancho: Math.max(8, Math.min(60, r?.wid || 18)), sfc: r?.sfc || '', na: rw.id, nb: String(r?.id || '').toUpperCase().split('/').map(t => t.trim()).find(t => t && t !== rw.id) || ''};
};
CV().arcoRuta = arcoRuta; CV().arcoEn = arcoEn;
CV().simCircuito = () => {
  const Q = sim && watch === 'sim' ? sim.apr : null; if (!Q) return null;
  const r = (Q.to.rw || []).find(x => String(x.id).toUpperCase().split('/').map(t => t.trim()).includes(Q.rw.id));
  return {pts: [Q.i ? Q.wps[Q.i - 1] : Q.desde, ...Q.wps.slice(Q.i)].map(p => ({lat: p.lat, lon: p.lon, alt: p.alt})), fase: Q.wps[Q.i].tramo, campo: Q.to, rw: Q.rw.id, e: Q.e,
    pista: {a: aGeo(Q.TH, Q.rw.o), b: aGeo(Q.END, Q.rw.o), ancho: Math.max(8, Math.min(60, r?.wid || 18))}};
};
function simFin() {
  CV().relojes?.tick(null); CV().vista?.tick(null); CV().simwin?.cierra();
  CV().caja?.fin();                                    // el vuelo simulado termina al salir del simulador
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
