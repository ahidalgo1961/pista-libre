{
// La caja negra del avión: graba sola cada vuelo, real o simulado, para poder analizarlo después. Cada segundo, una fila con todo lo que se sabe (posición, altitudes,
// velocidades, actitud, viento, motor…) y, aparte, los sucesos: despegue y toma, zonas en las que se entra, tramos, quién vuela, avisos graves, cortes de datos.
// - Lo que no se mide se deja vacío. En vuelo real el teléfono solo da posición, altitud y velocidad sobre el suelo; con los sensores del avión conectados (sensores.js), casi todo lo demás.
// - Se guarda en el aparato (IndexedDB) cada 10 s: si la app se cierra en vuelo, al volver sigue el mismo. Los reales no se borran solos; de los simulados quedan los últimos MAXSIM.
// - Con cada vuelo se guarda lo que apuntó la otra caja, la de la app (registro.js), durante ese rato.
// - El análisis (analiza) solo juzga con datos medidos: sin IAS no comprueba velocidades, y lo dice.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), log = (t, n) => CV().log?.('caja', t, n);
const MAXSIM = 30, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const x = rad(b[LAT] - a[LAT]), y = rad(b[LON] - a[LON]), h = Math.sin(x / 2) ** 2 + Math.cos(rad(a[LAT])) * Math.cos(rad(b[LAT])) * Math.sin(y / 2) ** 2; return 6880.13 * Math.asin(Math.min(1, Math.sqrt(h))); };
// las columnas de cada fila, en orden: [clave, nombre, unidad, decimales]. Se añaden al final: las grabaciones viejas siguen valiendo
const COL = [['t', 'Hora UTC', ''], ['r', 'Reloj del aparato', ''], ['lat', 'Latitud', '°', 5], ['lon', 'Longitud', '°', 5], ['altg', 'Altitud GPS', 'ft', 0], ['ind', 'Altitud del altímetro', 'ft', 0], ['qnh', 'QNH', 'hPa', 0], ['pa', 'Altitud de presión', 'ft', 0], ['gnd', 'Terreno debajo', 'ft', 0],
  ['ias', 'IAS', 'kt', 0], ['tas', 'TAS', 'kt', 0], ['gs', 'Velocidad sobre el suelo', 'kt', 0], ['vs', 'Régimen vertical', 'ft/min', 0], ['hdg', 'Rumbo verdadero', '°', 0], ['trk', 'Derrota', '°', 0], ['bank', 'Alabeo', '°', 0], ['pitch', 'Cabeceo', '°', 1], ['rot', 'Régimen de viraje', '°/s', 1],
  ['gmax', 'g máximo', 'g', 1], ['gmin', 'g mínimo', 'g', 1], ['aoa', 'Ángulo de ataque', '%', 0], ['wd', 'Viento, de', '°', 0], ['wk', 'Viento', 'kt', 0], ['oat', 'Aire exterior', '°C', 0], ['pot', 'Gases', '%', 0], ['flap', 'Flaps', '', 0], ['rpm', 'Vueltas', 'rpm', 0], ['map', 'Presión de admisión', 'inHg', 1],
  ['act', 'Aceite, temperatura', '°C', 0], ['acp', 'Aceite, presión', 'bar', 1], ['agua', 'Agua', '°C', 0], ['lh', 'Consumo', 'L/h', 1], ['comb', 'Combustible', 'L', 0], ['volt', 'Tensión', 'V', 1], ['acc', 'Precisión del GPS', 'm', 0], ['aire', 'En el aire', '', 0],
  ['cht', 'Culata más caliente', '°C', 0], ['egt', 'Escape más caliente', '°C', 0], ['cbp', 'Combustible, presión', 'bar', 2], ['amp', 'Corriente', 'A', 1], ['bola', 'Bola (+ a la derecha)', '°', 1], ['resb', 'Ángulo de resbale', '°', 1], ['pies', 'Pies (+ derecho)', '%', 0]];
const I = Object.fromEntries(COL.map(([k], i) => [k, i])), LAT = I.lat, LON = I.lon, RED = COL.map(c => c[3]);

// ---------- el almacén ----------
let base = null, falla = false;
const pide = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const abreBase = () => base ||= new Promise((ok, ko) => { const r = indexedDB.open('pistalibre-caja', 1); r.onupgradeneeded = () => { r.result.createObjectStore('vuelos', {keyPath: 'id'}); r.result.createObjectStore('trozos'); r.result.createObjectStore('app'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function tx(tiendas, modo, f) { const d = await abreBase(), T = d.transaction(tiendas, modo), v = f(...tiendas.map(n => T.objectStore(n))); if (modo === 'readonly') return v; await new Promise((ok, ko) => { T.oncomplete = ok; T.onerror = T.onabort = () => ko(T.error || new Error('no se ha podido escribir')); }); return v; }
const suyos = id => IDBKeyRange.bound(`${id}:`, `${id}:\uffff`), clave = (id, n) => `${id}:${String(n).padStart(6, '0')}`;
async function lee(id) { const L = await tx(['trozos'], 'readonly', S => pide(S.getAll(suyos(id)))), F = [], E = []; for (const x of L) { F.push(...x.F); E.push(...x.E); } return {F, E}; }
const lista = async () => (await tx(['vuelos'], 'readonly', S => pide(S.getAll()))).sort((a, b) => b.r0 - a.r0);
const borra = id => tx(['vuelos', 'trozos', 'app'], 'readwrite', (V, T, A) => { V.delete(id); T.delete(suyos(id)); A.delete(id); });
// si no cabe, se va el simulado más antiguo; los reales no se tocan sin preguntar. Lo que no se ha podido escribir espera al siguiente intento
async function escribe(m, F, E) {
  for (;;) {
    try { await tx(['vuelos', 'trozos'], 'readwrite', (V, T) => { V.put(m); if (F.length || E.length) T.put({F, E}, clave(m.id, m.nt++)); }); if (falla) { falla = false; CV().toast('La caja negra vuelve a grabar.', 5000); } return true; }
    catch (e) {
      const v = /quota/i.test(e?.name + e?.message) ? (await lista().catch(() => []) /* (sin la lista no se libera sitio: el error de sitio sigue su curso) */).filter(x => x.sim && x.id !== m.id).pop() : null; if (v) { log(`sin sitio: se borra el simulado más antiguo (${v.n})`, 1); await borra(v.id); continue; }
      if (!falla) { falla = true; log(`no se puede guardar: ${e?.message || e}`, 2); CV().toast('La caja negra no puede guardar en el aparato: no queda sitio. Borra algún vuelo.', 9000); } return false;
    }
  }
}

// ---------- la grabación ----------
let cur = null, F = [], E = [], W = {f: 0, e: 0}, volcando = null, tV = 0, previo = [], listo = false, ult = 0, mueve = 0, quieto = 0, aire = null, zonas = new Map(), estAnt = {}, tZ = 0, hayN = 0;
const suceso = (c, m, n = 0, k) => { if (cur) E.push({t: F.at(-1)?.[0] ?? cur.t0, r: Date.now(), c, m, ...(n ? {n} : {}), ...(k ? {k} : {})}); };
let otraVez = false;      // lo que se pidió guardar mientras se estaba guardando: se guarda al acabar
function vuelca() {
  if (!cur) return volcando; if (volcando) { otraVez = true; return volcando; } const w = W, b = F.length, d = E.length; tV = Date.now();      // (w: hasta dónde está escrito este vuelo)
  return volcando = escribe(cur, F.slice(w.f, b), E.slice(w.e, d)).then(ok => { if (ok) { w.f = b; w.e = d; } }).finally(() => { volcando = null; if (otraVez) { otraVez = false; vuelca(); } });
}
const red = (v, i) => v == null || !Number.isFinite(+v) ? null : RED[i] == null ? +v : +(+v).toFixed(RED[i]);
const mayor = (m, q) => { const L = m ? Object.keys(m).filter(k => k.startsWith(q)).map(k => m[k]) : []; return L.length ? Math.max(...L) : null; };
function fila(p, s) {
  const D = !p.sim && CV().sensores || null, a = D?.aire, m = p.sim ? s?.mot : null, dm = D?.motor, pc = !p.sim ? CV().gpsPos : null, sim = p.sim, ter = CV().perfil?.altoYa?.(p.lat, p.lon), pico = a ? D.pico() : null;
  const bank = sim && s && s.alab == null ? s.tas > 5 ? deg(Math.atan(s.tas * 0.51444 * rad(s.rot) / 9.81)) : 0 : s?.alab;
  const o = {t: p.t, r: Date.now(), lat: p.lat, lon: p.lon, altg: p.alt, ind: sim ? CV().relojes?.marca?.(s?.alt) : s?.ind, qnh: s?.qnh, pa: pc?.pa, gnd: ter, ias: sim || s?.pito ? s?.ias : null, tas: sim ? s?.tas : a?.tas, gs: p.gs,
    vs: s?.vs, hdg: sim || s?.proa ? s?.hdg : null, trk: p.trk, bank, pitch: sim && s && s.cabe == null ? s.tas > 5 ? deg(Math.atan2(s.vs, s.tas * 101.27)) : 0 : s?.cabe, rot: s?.rot, gmax: sim ? s?.nz ?? 1 / Math.cos(rad(bank || 0)) : pico?.[1], gmin: pico?.[0], aoa: a?.aoa, wd: s?.w?.dir, wk: s?.w?.kt, oat: a?.oat,
    pot: sim && s ? (s.pot || 0) * 100 : null, flap: sim ? s?.flap ?? 0 : null, rpm: m?.rpm ?? dm?.rpm, map: dm?.map, act: m?.ta ?? dm?.aceT, acp: m?.pa ?? dm?.aceP, agua: m?.tw ?? dm?.agua, cht: mayor(dm, 'cht'), egt: mayor(dm, 'egt'), cbp: dm?.combP, amp: dm?.amp, lh: m?.lh ?? dm?.consumo, comb: m?.comb ?? CV().sensores?.queda(dm), volt: dm?.volt, bola: sim ? s?.bola : null, resb: sim ? s?.be : null, pies: sim && s?.pies != null ? s.pies * 100 : null, acc: sim ? null : p.acc, aire: null};
  return COL.map(([k], i) => red(o[k], i));
}
const campoDe = p => CV().campoCerca?.({lat: p.lat, lon: p.lon}, 1.5), nomC = c => c ? c.icao || c.n : null, FT = 3.28084;
// (sin parar del todo, una toma y despegue solo se ve como una pasada muy baja sobre el campo: así se dice)
let alto = false, baja = '';
// ¿en el aire? En el simulador se sabe. En vuelo real se deduce: con velocidad y ya por encima del suelo, y en tierra al ir despacio otra vez a la altura del terreno
function vuela(p, s, f) {
  if (p.sim) return !s?.suelo; const c = campoDe(p), z = CV().elevDe(c) != null ? CV().elevDe(c) * FT : f[I.gnd], h = f[I.altg] != null && z != null ? f[I.altg] - z : null, gs = f[I.gs] ?? 0;
  if (!aire) alto = false; else if (h > 300) { if (baja) suceso('vuelo', `Toma y despegue, o pasada muy baja, en ${baja}`, 0, 'baja'); alto = true; baja = ''; } else if (alto && c && h != null && h < 120 && nm(f, [0, 0, c.lat, c.lon]) < 0.7) baja = nomC(c);
  if (!aire) return gs > 35 && (h == null ? gs > 50 : h > 80); return !(gs < 25 && (h == null || h < 250));
}
// p: la posición de gps.js {lat, lon, alt, gs, trk, sim, nombre, ts, acc}
// un fallo de la caja no puede tocar el vuelo: se apunta, se dice una vez y la navegación sigue
let roto = 0;
function punto(p) { try { anota(p); } catch (e) { if (!roto || Date.now() - roto > 60e3) { log(`al grabar: ${e.message} [${String(e.stack).split('\n')[1]?.trim() || ''}]`, 2); if (!roto) CV().toast('La caja negra del avión ha fallado: puede que falten datos de este vuelo.', 8000); } roto = Date.now(); } }
function anota(p) {
  if (!listo || p.sim && CV().simPausado?.()) return; const s = CV().vueloEstado?.() || null; p.t = p.sim ? CV().ahora() : p.ts || Date.now();
  if (cur && (cur.sim !== !!p.sim || p.t < ult - 60e3 || p.t - ult > 1800e3)) fin(); if (p.t - ult < 950 && p.t >= ult) return;
  const f = fila(p, s), gs = p.gs || 0; if (!cur) {
    previo.push(f); if (previo.length > 60) previo.shift(); mueve = gs >= 6 || CV().sensores?.motor?.rpm > 500 && !p.sim ? mueve + 1 : 0; ult = p.t; aire = null;
    if (!(p.sim ? gs > 5 || s && !s.suelo : mueve >= 6)) return; empieza(p, s);
  } else {
    const h = (p.t - ult) / 1000, d = nm(F.at(-1), f);
    if (d > 0.3 && d / Math.max(1, h) * 3600 > 700) { suceso('grabación', p.sim ? 'El avión se ha recolocado a mano' : 'Salto de la posición del GPS', p.sim ? 0 : 1, 'salto'); }
    else cur.nm += d;
    if (!p.sim && h > 10) suceso('grabación', `Sin posición del GPS durante ${Math.round(h)} s`, 1, 'hueco'); ult = p.t; F.push(f); cur.t1 = p.t; cur.r1 = Date.now();
  }
  const a = vuela(p, s, f), cambia = a !== aire; if (cambia) {
    const c = campoDe(p); if (a && aire === false) { cur.desp++; cur.sale ??= nomC(c); suceso('vuelo', `Despegue${c ? ` de ${nomC(c)}` : ''}`, 0, 'desp'); } if (a && aire == null) suceso('vuelo', 'La grabación empieza en el aire', 0, 'aire');
    if (!a && aire && E.slice(-4).some(x => x.k === 'salto' && Date.now() - x.r < 3000)) suceso('vuelo', `Puesto en tierra a mano${c ? ` en ${nomC(c)}` : ''}`); else if (!a && aire) { cur.tomas++; cur.llega = nomC(c); const v = F.slice(-6).map(x => x[I.vs]).filter(x => x != null); suceso('vuelo', `Toma${c ? ` en ${nomC(c)}` : ''}${p.sim && v.length ? ` a ${Math.round(Math.min(...v))} ft/min` : ''}`, 0, 'toma'); } aire = a;
  }
  f[I.aire] = a ? 1 : 0; if (a) cur.aire = (cur.aire || 0) + 1; mira(p, s, f);
  quieto = gs < 3 && !a ? quieto || Date.now() : 0; if (!p.sim && quieto && Date.now() - quieto > 10 * 60e3) return void fin();
  if (cambia || Date.now() - tV > 10e3) vuelca();      // (un despegue o una toma se guardan en el acto: si la app se cierra justo después, al volver no debe creer que sigue en el aire, #100)
}
function empieza(p, s) {
  const A = CV().aeronaves?.actual, R = CV().guia.ruta, P = R?.pts || [], q = previo.splice(0), k = Math.max(0, q.findIndex((x, i) => q.slice(i + 1).every((y, j) => { const z = q[i + j]; return y[0] >= z[0] && y[0] - z[0] < 10e3; })));
  F = q.slice(k); E = []; W = {f: 0, e: 0}; zonas = new Map(); estAnt = {}; aire = null; quieto = 0; const r = Date.now();
  cur = {id: String(r), sim: !!p.sim, n: p.nombre || '', t0: F[0][0], t1: p.t, r0: F[0][1], r1: r, nm: 0, nt: 0, desp: 0, tomas: 0, v: CV().verTxt, ses: CV().registro.sesion, col: COL.map(c => c[0]), vig: CV().vigia?.esp !== false, avion: A ? {id: A.id, n: A.corto, vne: A.vne, vno: A.vno, vfe: (A.flaps || []).map(x => x.vfe), rpm: A.rpm} : null, ruta: foto()};
  for (let i = 1; i < F.length; i++) cur.nm += nm(F[i - 1], F[i]); hayN++; suceso('grabación', `Empieza. Avión: ${A?.corto || 'sin elegir'}. ${p.sim ? 'Simulado' : CV().sensores?.aire ? `Datos de ${CV().sensores.de} y del GPS` : 'Datos del GPS del aparato'}`);
  navigator.storage?.persist?.().then(ok => ok || log('el navegador no garantiza que lo guardado se quede si le falta sitio', 1)).catch(e => log(`almacén: ${e.message}`, 1));
  Promise.resolve(CV().espacios?.ensure?.()).catch(e => { suceso('grabación', 'Sin espacios aéreos: no se apuntan las zonas', 1); log(`sin espacios: ${e.message}`, 1); }); CV().toast(`La caja negra está grabando el vuelo${p.sim ? ' simulado' : ''}.`, 3000); vuelca();
}
const foto = () => { const R = CV().guia.ruta, P = R?.pts || [], T = P.length > 1 && R.times?.() || []; return P.length > 1 && CV().rutaActiva?.() != null ? P.map((q, i) => ({lat: q.lat, lon: q.lon, n: CV().ruta.nombreDe(q), ...(i ? {alt: R.legAlt(i - 1), min: (w => w ? +((w[1] - w[0]) / 6e4).toFixed(1) : null)(T[i - 1])} : {})})) : []; };
// lo que ha cambiado desde la fila anterior
const cambia = (k, v, f) => { if (v === undefined || estAnt[k] === v) return; const a = estAnt[k]; estAnt[k] = v; const t = f(v, a); if (t) suceso(...[].concat(t)); };
function mira(p, s, f) {
  const act = CV().rutaActiva?.() ?? null, P = CV().guia.ruta?.pts || [], nom = q => q ? CV().ruta.nombreDe(q) : '?';
  cambia('ruta', act == null ? '' : P.map(q => q.id).join('|'), (v, a) => { if (!v) return a ? ['ruta', 'Ruta desactivada'] : null; cur.ruta = foto(); return ['ruta', `Ruta activa: ${P.map(nom).join(' → ')}`]; });
  cambia('tramo', act, v => v == null || v < 0 || !P[v + 1] ? null : ['ruta', `Tramo ${v + 1}: hacia ${nom(P[v + 1])}`]);
  cambia('fuente', p.sim ? 'sim' : CV().sensores?.aire ? 'dynon' : s?.como || 'gps', (v, a) => a === undefined || p.sim ? null : ['datos', {dynon: `Entran los sensores del avión (${CV().sensores?.de || ''}): lo que miden sustituye al GPS`, baro: 'Altitud con el barómetro del aparato', calc: 'Altitud calculada con el GPS y el QNH', gps: 'Solo GPS'}[v], a === 'dynon' ? 1 : 0]);
  cambia('qnh', f[I.qnh], (v, a) => a == null || v == null ? null : ['datos', `QNH ${v}`]); if (p.sim && s) {
    cambia('manda', s.jefe, v => ['mandos', `Vuela ${{ia: 'Maverick', auto: 'el vuelo automático', tu: 'el piloto'}[v] || v}`]); const m = s.panel || {};
    cambia('ap', [m.ap && 'AP', m.lat, m.ver].filter(Boolean).join(' '), (v, a) => a === undefined && !v ? null : ['mandos', `Auto-Pilot: ${v || 'desconectado'}`]);
    cambia('flap', s.flap ?? 0, (v, a) => a === undefined ? null : ['mandos', `Flaps ${v}`]); cambia('perd', !!s.perdida, v => v ? ['vuelo', `PÉRDIDA${s.cruz ? ` en ${s.cruz}` : ''}`, 2, 'perdida'] : null); cambia('barr', s.barrena || '', (v, a) => v ? ['vuelo', `BARRENA a la ${v}`, 2, 'barrena'] : a ? ['vuelo', 'Sale de la barrena'] : null);
  }
  // las zonas, cada 3 s: con la altitud, la de dentro y la de fuera
  if (Date.now() - tZ < 3000) return; tZ = Date.now(); const X = CV().espacios, h = f[I.ind] ?? f[I.altg]; if (!X?.n?.() || h == null || !aire) return; const g = f[I.gnd] ?? 0;
  const ya = new Set(X.hits(p.lat, p.lon, ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], true).filter(it => h >= X.ftAt(it.l, g) && h <= X.ftAt(it.u, g)));
  for (const it of ya) if (!zonas.has(it)) { zonas.set(it, 0); suceso('zonas', `Entra en ${it.n}${it.c ? ` (clase ${it.c})` : ''}, ${it.lo} a ${it.hi}`, it.g === 'p' || it.c === 'A' ? 2 : it.g === 'tma' || it.g === 'rmz' ? 0 : 1); }
  for (const [it, n] of zonas) if (!ya.has(it)) { if (n) { zonas.delete(it); suceso('zonas', `Sale de ${it.n}`); } else zonas.set(it, 1); } else zonas.set(it, 0);
}
window.Registro.sigue(x => { if (cur && x.c === 'aviso grave') suceso('avisos', x.m, 1); });
function fin() {
  if (!cur) { previo = []; return; } const m = cur, f = F, e = E, w = W; suceso('grabación', 'Termina'); cur = null; F = []; E = []; previo = []; mueve = 0; ult = 0; aire = null;
  (async () => {
    await volcando; const nada = !m.aire && (m.nm < 0.5 || m.sim) || (m.t1 - m.t0) < 20e3; if (nada) { hayN--; return borra(m.id); }
    m.fin = true; resume(m, f, e); await escribe(m, f.slice(w.f), e.slice(w.e)); await guardaApp(m); await poda(); let x = null; try { x = await examina(m, f, e); await escribe(m, [], []); log(`examen de ${m.n}: ${x.mal.length} mal, ${x.bien.length} bien`); } catch (y) { log(`el examen ha fallado: ${y.message}`, 2); }
    CV().toast(`Vuelo grabado: ${m.n}, ${dur(m.t1 - m.t0)}, ${Math.round(m.nm)} NM.${x && CV().examen.cuenta(x) ? ` ${CV().examen.cuenta(x)}. ¿Y tú, algo ha ido mal?` : ''}`, 12000, {boton: ['Verlo', () => abre(m.id)]});
  })().catch(x => { log(`al cerrar el vuelo: ${x.message}`, 2); CV().toast('No se ha podido cerrar bien la grabación del vuelo.', 7000); });
}
const guardaApp = async m => { const L = (await window.Registro.todo()).filter(x => x.t >= m.r0 - 6e4 && x.t <= m.r1 + 6e4); await tx(['app'], 'readwrite', S => S.put(L, m.id)); };
// el examen de la app (examen.js): se queda la cuenta con el vuelo
async function examina(m, f, e) { const x = CV().examen.mira(m, f, e, await tx(['app'], 'readonly', S => pide(S.get(m.id)))); m.ex = {v: m.v, mal: x.mal.length, c: x.c}; return x; }
async function poda() { const L = (await lista()).filter(v => v.sim && v.fin); for (const v of L.slice(MAXSIM)) await borra(v.id); }
function resume(m, f, e) {
  const mx = k => f.reduce((s, x) => x[I[k]] != null && (s == null || x[I[k]] > s) ? x[I[k]] : s, null); m.maxAlt = mx('ind') ?? mx('altg');
  const R = m.ruta || []; m.n ||= m.sale || m.llega ? `${m.sale || 'En el aire'} → ${m.llega || 'en el aire'}` : R.length > 1 ? `${R[0].n} → ${R.at(-1).n}` : m.desp || m.aire ? 'Vuelo' : 'Rodaje';
}
addEventListener('pagehide', () => { vuelca(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) vuelca(); });

// ---------- al arrancar: lo que se quedó a medias, y los vuelos de antes ----------
async function arranca() {
  const L = await lista(); hayN = L.length;
  for (const v of L.filter(x => !x.fin)) {
    const {F: f, E: e} = await lee(v.id); if (f.length) { v.t1 = f.at(-1)[0]; v.r1 = f.at(-1)[1]; }
    if (!cur && !v.sim && f.length > 1 && Date.now() - v.r1 < 30 * 60e3 && localStorage.getItem('pistalibre-gps')) { cur = v; F = f; E = e; W = {f: f.length, e: e.length}; ult = v.t1; aire = f.at(-1)[I.aire] === 1; suceso('grabación', 'La app se ha cerrado y ha vuelto: sigue el mismo vuelo', 1); log('sigue el vuelo que quedó a medias'); if (aire && !window.Registro?.golpe) { const t = v.r1, va = () => setTimeout(() => CV().buzon?.cierre?.(t, 'vuelo'), 5000); if (document.readyState === 'complete') va(); else addEventListener('load', va, {once: true}); } continue; }      // (#72: en el aire, un reinicio que no fue un cierre de golpe también se avisa solo)
    if (f.length < 20) { hayN--; await borra(v.id); continue; } e.push({t: v.t1, r: v.r1, c: 'grabación', m: 'La app se cerró de golpe: la grabación acaba aquí', n: 1}); v.fin = true; resume(v, f, e); await escribe(v, [], e.slice(-1)); await guardaApp(v);
  }
  // «Mis vuelos», hasta la 2.45: solo posición, altitud GPS y velocidad
  let l = []; try { l = JSON.parse(localStorage.getItem('pistalibre-vuelos') || '[]'); } catch (x) { log(`la lista de vuelos antigua no se entiende: ${x.message}`, 1); }
  for (const v of l) {
    const K = `pistalibre-vuelo-${v.id}`; let b = []; try { b = JSON.parse(localStorage.getItem(K) || '[]'); } catch (x) { log(`vuelo antiguo ${v.n}: ${x.message}`, 1); continue; }
    if (b.length > 1) { const f = b.map(q => { const o = Array(COL.length).fill(null); o[0] = q[0] * 1000; o[1] = q[0] * 1000; o[LAT] = q[1]; o[LON] = q[2]; o[I.altg] = q[3]; o[I.gs] = q[4]; o[I.trk] = q[5]; return o; });
      const ok = await escribe({id: String(v.id), sim: !!v.sim, n: v.n, t0: v.t0 * 1000, t1: v.t1 * 1000, r0: v.t0 * 1000, r1: v.t1 * 1000, nm: v.nm, nt: 0, desp: 0, tomas: 0, maxAlt: v.maxAlt, ruta: v.ruta || [], viejo: true, fin: true, avion: null}, f, [{t: v.t0 * 1000, r: v.t0 * 1000, c: 'grabación', m: 'Grabado con una versión anterior: solo posición, altitud GPS y velocidad'}]); if (!ok) return; hayN++; }
    localStorage.removeItem(K);
  }
  if (l.length) { localStorage.removeItem('pistalibre-vuelos'); log(`${l.length} vuelos de «Mis vuelos» pasados a la caja negra`); }
}
arranca().then(() => { listo = true; }).catch(e => { log(`no arranca: ${e?.message || e}`, 2); CV().toast?.('La caja negra no puede usar el almacén de este aparato: los vuelos no se van a grabar.', 9000); });

// ---------- el análisis ----------
const dur = ms => { const m = Math.round(ms / 60e3); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min` : `${Math.round(ms / 1000)} s`; };
const fmt = (v, d = 0) => (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'});
const alt = f => f[I.ind] ?? f[I.altg], agl = f => f[I.altg] != null && f[I.gnd] != null ? f[I.altg] - f[I.gnd] : null;
function analiza(m, F, E) {
  const hay = k => F.some(f => f[I[k]] != null), V = F.filter(f => f[I.aire] !== 0), ext = (k, L = V) => { let a = null, b = null; for (const f of L) { const v = typeof k === 'function' ? k(f) : f[I[k]]; if (v == null) continue; if (a == null || v < a[0]) a = [v, f[0]]; if (b == null || v > b[0]) b = [v, f[0]]; } return {min: a, max: b}; };
  const M = [], A = m.avion || {}, U = A.rpm || {};
  // una racha: seguidas las filas que cumplen; se dice la peor
  const racha = (cond, val, txt, n = 1, s = 2) => { let a = -1, w = null; const cierra = i => { if (a >= 0 && F[i][0] - F[a][0] >= s * 1000) M.push({t: F[a][0], t1: F[i][0], n, m: txt(w, (F[i][0] - F[a][0]) / 1000)}); a = -1; w = null; }; F.forEach((f, i) => { if (cond(f)) { if (a < 0) a = i; const v = val(f); if (w == null || Math.abs(v) > Math.abs(w)) w = v; } else cierra(i - 1); }); cierra(F.length - 1); };
  const g = (k, c) => f => f[I[k]] != null && c(f[I[k]], f), v = k => f => f[I[k]], seg = s => s < 90 ? `${Math.round(s)} s` : dur(s * 1000), no = [];
  if (hay('ias') && A.vne) { racha(g('ias', x => x > A.vne), v('ias'), (w, s) => `Por encima de la VNE (${CV().uv.txt(A.vne)}): ${CV().uv.txt(w)}, ${seg(s)}`, 2, 0); racha(g('ias', x => x > A.vno && x <= A.vne), v('ias'), (w, s) => `Por encima de la VNO (${CV().uv.txt(A.vno)}): ${CV().uv.txt(w)}, ${seg(s)}`, 1, 3); if (hay('flap')) racha(f => f[I.flap] > 0 && f[I.ias] > (A.vfe?.[f[I.flap]] ?? 1e9), v('ias'), (w, s) => `Con flaps, por encima de la VFE: ${CV().uv.txt(w)}, ${seg(s)}`, 2, 1); } else no.push('las velocidades (no hay IAS)');
  if (hay('bank')) { racha(g('bank', x => Math.abs(x) > 60), v('bank'), (w, s) => `Alabeo de ${Math.round(Math.abs(w))}°, ${seg(s)}`, 2, 1); racha(g('bank', x => Math.abs(x) > 45 && Math.abs(x) <= 60), v('bank'), (w, s) => `Alabeo de ${Math.round(Math.abs(w))}°, ${seg(s)}`, 1); } else no.push('el alabeo');
  if (hay('gnd') && hay('altg')) { const L = new Map(), cerca = f => { const k = `${f[LAT].toFixed(2)},${f[LON].toFixed(2)}`; if (!L.has(k)) L.set(k, !!CV().campoCerca?.({lat: f[LAT], lon: f[LON]}, 2.5)); return L.get(k); };
    racha(f => f[I.aire] === 1 && agl(f) != null && agl(f) < 500 && !cerca(f), f => 500 - agl(f), (w, s) => `A unos ${fmt(Math.max(0, Math.round((500 - w) / 10) * 10))} ft del terreno, lejos de un campo, ${seg(s)}`, 1, 5);
    racha(f => f[I.aire] === 1 && f[I.vs] < -1000 && agl(f) != null && agl(f) < 1000, v('vs'), (w, s) => `Bajada de ${fmt(Math.round(-w / 10) * 10)} ft/min a menos de 1.000 ft del terreno, ${seg(s)}`, 1, 4); } else no.push('la altura sobre el terreno');
  if (hay('rpm')) { if (U.max) racha(g('rpm', x => x > U.max), v('rpm'), (w, s) => `Motor por encima de ${fmt(U.max)} rpm: ${fmt(w)}, ${seg(s)}`, 2, 2); if (U.continuo) racha(g('rpm', x => x > U.continuo), v('rpm'), (w, s) => `Más de 5 minutos por encima de ${fmt(U.continuo)} rpm: ${seg(s)}`, 1, 300); } else no.push('el motor');
  if (hay('act') && U.aceiteT) racha(g('act', x => x > U.aceiteT[3]), v('act'), w => `Temperatura del aceite: ${Math.round(w)} °C (máximo, ${U.aceiteT[3]})`, 2, 3); if (hay('acp') && U.aceiteP) racha(f => f[I.acp] != null && f[I.acp] < U.aceiteP[0] && f[I.rpm] > 2000, f => 1 / (f[I.acp] + 0.1), () => `Presión del aceite por debajo de ${fmt(U.aceiteP[0], 1)} bar con el motor en marcha`, 2, 3); if (hay('agua') && U.agua) racha(g('agua', x => x > U.agua), v('agua'), w => `Temperatura del agua: ${Math.round(w)} °C (máximo, ${U.agua})`, 2, 3);
  if (hay('comb') && hay('lh')) racha(f => f[I.aire] === 1 && f[I.comb] != null && f[I.lh] > 5 && f[I.comb] / f[I.lh] < 0.5, f => 100 - f[I.comb], w => `Combustible para menos de 30 minutos: quedan ${fmt(100 - w)} L`, 2, 5); else no.push('el combustible');
  for (const e of E) if (e.k === 'perdida' || e.k === 'hueco' || e.c === 'avisos' || e.c === 'zonas' && e.n === 2) M.push({t: e.t, n: e.n, m: e.m}); M.sort((a, b) => a.t - b.t);
  const cb = hay('comb') ? F.filter(f => f[I.comb] != null) : [], gx = ext('gmax'), R = [['Duración', dur(m.t1 - m.t0)], ['En el aire', m.viejo ? null : dur(V.length > 1 ? V.reduce((s, f, i) => i && f[0] - V[i - 1][0] < 30e3 ? s + f[0] - V[i - 1][0] : s, 0) : 0)], ['Distancia', `${fmt(m.nm)} NM`], ['Despegues y tomas', m.viejo ? null : `${m.desp} y ${m.tomas}`], ['Altitud máxima', (x => x && `${fmt(Math.round(x[0] / 10) * 10)} ft`)(ext(alt).max)],
    ['IAS máxima', (x => x && CV().uv.txt(x[0]))(ext('ias').max)], ['Velocidad máxima (suelo)', (x => x && CV().uv.txt(x[0]))(ext('gs').max)], ['Subida y bajada máximas', hay('vs') ? `${fmt(Math.round(ext('vs').max[0] / 10) * 10)} y ${fmt(Math.round(ext('vs').min[0] / 10) * 10)} ft/min` : null], ['Alabeo máximo', hay('bank') ? `${Math.round(Math.max(Math.abs(ext('bank').max[0]), Math.abs(ext('bank').min[0])))}°` : null], ['Factor de carga', gx.max ? `hasta ${fmt(gx.max[0], 1)} g` : null], ['Combustible gastado', cb.length > 1 && cb[0][I.comb] >= cb.at(-1)[I.comb] ? `${fmt(cb[0][I.comb] - cb.at(-1)[I.comb])} L` : null]].filter(x => x[1]);
  return {R, M, no: m.viejo ? [] : no, hay};
}

// ---------- sacar los datos ----------
const iso = t => new Date(t).toISOString().replace(/\.\d+Z/, 'Z'), dos = n => String(n).padStart(2, '0'), archivo = (m, x) => { const d = new Date(m.t0); return `vuelo-${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}-${m.n.replace(/→/g, '-').normalize('NFD').replace(/[^\w-]+/g, '').slice(0, 40)}${x}`; };
// CSV para una hoja de cálculo en español: punto y coma y coma decimal. Cada suceso va en la última columna de su fila
function csv(m, F, E) {
  const q = s => `"${String(s).replace(/"/g, '""')}"`, n = v => v == null ? '' : String(v).replace('.', ','), S = new Map(); let i = 0; for (const e of [...E].sort((a, b) => a.t - b.t)) { while (i < F.length - 1 && F[i + 1][0] <= e.t) i++; S.set(i, [...(S.get(i) || []), e.m]); }
  const K = COL.map((c, j) => j).filter(j => j > 1 && F.some(f => f[j] != null)); return '\ufeff' + [['Hora UTC', 'Hora de España', ...K.map(j => COL[j][1] + (COL[j][2] ? ` (${COL[j][2]})` : '')), 'Sucesos'].map(q).join(';'), ...F.map((f, k) => [iso(f[0]).replace('T', ' ').replace('Z', ''), new Date(f[0]).toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}), ...K.map(j => n(f[j])), S.has(k) ? q(S.get(k).join(' | ')) : ''].join(';'))].join('\r\n');
}
function gpx(m, F) {
  const x = s => String(s).replace(/[<>&"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'})[c]), R = m.ruta || [];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Pista Libre" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${x(m.n)}</name><time>${iso(m.t0)}</time></metadata>\n${R.length > 1 ? `  <rte><name>Ruta planificada: ${x(m.n)}</name>\n${R.map(q => `    <rtept lat="${q.lat}" lon="${q.lon}"><name>${x(q.n)}</name></rtept>`).join('\n')}\n  </rte>\n` : ''}  <trk><name>${x(m.n)}${m.sim ? ' (simulado)' : ''}</name><trkseg>\n${F.map(f => `    <trkpt lat="${f[LAT]}" lon="${f[LON]}">${f[I.altg] != null ? `<ele>${Math.round(f[I.altg] * 0.3048)}</ele>` : ''}<time>${iso(f[0])}</time></trkpt>`).join('\n')}\n  </trkseg></trk>\n</gpx>\n`;
}
// un vuelo para pruebas/repite.py: por dónde fue, segundo a segundo desde el principio, y la ruta. Sin fecha (solo la hora del día), sin matrícula y sin lo que apuntó la app
function paraPrueba(m, F) {
  const K = ['lat', 'lon', 'altg', 'ind', 'gnd', 'gs', 'trk', 'qnh', 'acc'], d = new Date(m.t0); return {formato: 1, nombre: m.n, simulado: !!m.sim, version: m.v, hora: `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`, ruta: (m.ruta || []).map(({lat, lon, n, alt}) => ({lat, lon, n, alt})), col: ['s', ...K], F: F.map(f => [Math.round((f[0] - F[0][0]) / 1000), ...K.map(k => f[I[k]])])};
}
let capa = null;
function enMapa(m, F) {
  const ll = F.map(f => [f[LAT], f[LON]]), c = (p, col) => L.circleMarker(p, {radius: 6, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1, interactive: false}); capa?.remove();
  capa = L.layerGroup([L.polyline(ll, {color: '#fff', weight: 6, opacity: 0.9, interactive: false}), L.polyline(ll, {color: '#475569', weight: 3, interactive: false}), c(ll[0], '#16a34a'), c(ll.at(-1), '#dc2626')]).addTo(CV().map);
  CV().map.fitBounds(L.latLngBounds(ll).pad(0.15)); CV().toast(`${m.n}: verde la salida, rojo el final. Se quita desde la caja negra del avión.`, 5000);
}

// ---------- la ventana ----------
let dlg = null, ver = null, i0 = 0, zoom = 1;       // ver: {m, F, E, A} el vuelo abierto; i0: la fila del cursor; zoom: cuánto se amplía alrededor de ella
const fecha = t => new Date(t).toLocaleString('es-ES', {timeZone: 'Europe/Madrid', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}), hms = t => new Date(t).toLocaleTimeString('es-ES', {timeZone: 'Europe/Madrid'});
const cab = (t, atras) => `<div class="hcab">${atras ? '<button type="button" class="cjat" data-c="lista" title="Volver a la lista de vuelos" aria-label="Volver a la lista de vuelos">‹</button>' : ''}<h2 tabindex="-1" autofocus>${t}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>`;
async function pintaLista() {
  ver = null; const V = await lista(); if (ver) return; const D = V.filter(v => v.fin), kb = await navigator.storage?.estimate?.().catch(() => null) /* (solo es para enseñar el espacio usado: sin él, no se enseña) */;
  dlg.innerHTML = `${cab('Caja negra del avión')}<p class="cjp">Graba sola cada vuelo, con todos los datos que haya, segundo a segundo.${cur ? ` <b class="cjrec">Ahora está grabando.</b>` : ''}</p>${D.length ? D.map(v => `<button type="button" class="hfila" data-v="${v.id}" title="Analizar este vuelo"><span><b>${esc(v.n)}${v.sim ? '<em>simulado</em>' : ''}</b><small>${fecha(v.t0)} · ${dur(v.t1 - v.t0)} · ${fmt(v.nm)} NM${v.maxAlt != null ? ` · ${fmt(Math.round(v.maxAlt / 10) * 10)} ft` : ''}</small></span></button>`).join('') : '<p>Todavía no hay ninguno. Empieza a grabar cuando el avión se mueve, en vuelo real o en el simulador, y acaba al terminar el vuelo.</p>'}
    ${capa ? '<div class="rgb"><button type="button" data-c="quita" title="Quitar del mapa el vuelo que se está viendo">Quitar del mapa el que se ve</button></div>' : ''}<p class="rnote2">Se queda en este aparato. Los reales no se borran solos; de los simulados se guardan los ${MAXSIM} últimos.${kb?.usage ? ` La app ocupa ${fmt(kb.usage / 1048576)} MB.` : ''}</p>`;
}
async function abreVuelo(id) {
  const m = (await lista()).find(v => v.id === id); if (!m) return; const {F, E} = await lee(id); E.sort((a, b) => a.t - b.t); if (F.length < 2) return CV().toast('Ese vuelo no tiene datos.'); ver = {m, F, E, A: analiza(m, F, E), X: await examina(m, F, E)}; i0 = 0; zoom = 1; pintaVuelo(); dlg.scrollTop = 0;
}
// qué gráficas hay: solo de lo que se grabó
const GRAF = () => { const h = ver.A.hay, alt0 = h('ind') ? 'ind' : 'altg'; return [{t: 'Altitud', u: 'ft', k: [alt0], suelo: h('gnd')}, {t: h('ias') ? 'IAS y velocidad sobre el suelo' : 'Velocidad sobre el suelo', u: CV().uv.u, f: CV().uv.f, k: h('ias') ? ['ias', 'gs'] : ['gs'], cero: 1}, {t: 'Régimen vertical', u: 'ft/min', k: ['vs'], eje: 1}, {t: 'Alabeo', u: '°', k: ['bank'], eje: 1}, {t: 'Motor', u: 'rpm', k: ['rpm'], cero: 1}, {t: 'Combustible', u: 'L', k: ['comb'], cero: 1}].filter(g => g.k.some(h)); };
function pintaVuelo() {
  const {m, A, E} = ver, G = GRAF(), ap = t => `<time>${hms(t)}</time>`;
  dlg.innerHTML = `${cab(esc(m.n), true)}<p class="cjp">${fecha(m.t0)}${m.sim ? ' · <b>simulado</b>' : ''}${m.avion ? ` · ${esc(m.avion.n)}` : ''}</p>
    <dl class="cjr">${A.R.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
    ${CV().examen.html(ver.X, m)}<h3>Qué mirar</h3>${A.M.length ? `<ul class="cjm">${A.M.map(x => `<li><button type="button" class="n${x.n || 0}" data-t="${x.t}" title="Ir a ese momento">${ap(x.t)}<span>${esc(x.m)}</span></button></li>`).join('')}</ul>` : m.viejo ? '<p>Este vuelo es de antes de la caja negra: no hay datos para analizarlo.</p>' : '<p>Nada fuera de lo normal en lo que se ha podido comprobar.</p>'}
    ${CV().escuela?.on ? '<div class="rgb"><button type="button" data-c="teo" title="La teoría de lo que ha pasado en este vuelo, y dónde leerla">Teoría</button></div>' : ''}${A.no.length ? `<p class="rnote2">Sin datos para comprobar: ${A.no.join(', ')}.${m.sim ? '' : ' Con los sensores del avión conectados se graban.'}</p>` : ''}${m.avion && A.hay('ias') ? `<p class="rnote2">Los límites son los de la ficha del ${esc(m.avion.n)} en la app; algunos son estimados.</p>` : ''}
    <div class="cjg"><div class="cjcur"><b class="cjh"></b><span class="cjz"><button type="button" data-c="menos" title="Ver más tiempo" aria-label="Alejar">−</button><button type="button" data-c="mas" title="Ampliar alrededor del cursor" aria-label="Ampliar">+</button></span></div><input type="range" class="cjs" min="0" max="${ver.F.length - 1}" value="${i0}" aria-label="Momento del vuelo" title="Mueve el momento del vuelo">
      ${G.map((g, i) => `<figure data-g="${i}"><figcaption>${g.t}<b></b></figcaption><div class="cjv"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="${g.t} durante el vuelo"></svg><small class="a"></small><small class="b"></small><i></i></div></figure>`).join('')}<div class="cjd"></div></div>
    <h3>Sucesos</h3><ol class="cjm">${E.map(x => `<li><button type="button" class="n${x.n || 0}" data-t="${x.t}" title="Ir a ese momento">${ap(x.t)}<span>${esc(x.m)}</span></button></li>`).join('')}</ol>
    <h3>Llevártelo</h3><div class="rgb"><button type="button" data-c="mapa" title="Ver por dónde fue, en el mapa">Ver en el mapa</button><button type="button" data-c="app" title="Lo que apuntó la caja negra de la app durante este vuelo">Qué pasó en la app</button><button type="button" data-c="csv" title="Todos los datos, segundo a segundo, para una hoja de cálculo">Datos (CSV)</button><button type="button" data-c="gpx" title="El recorrido, para SkyDemon o Google Earth">Recorrido (GPX)</button>${CV().asistente?.dev ? '<button type="button" data-c="prueba" title="El vuelo entero en un archivo, para repetirlo contra cada versión nueva antes de publicarla. Lleva el recorrido, sin la fecha">Para las pruebas</button>' : ''}<button type="button" data-c="borra" title="Borrar este vuelo del aparato">Borrar</button></div>`;
  dibuja();
}
// la parte del vuelo que se ve, y cada gráfica en 500 trozos (de cada uno, el menor y el mayor: no se pierde ningún pico)
function ventana() { const n = ver.F.length, w = Math.max(20, Math.ceil(n / zoom)); let a = Math.round(i0 - w / 2); a = Math.max(0, Math.min(n - w, a)); return [Math.max(0, a), Math.min(n - 1, a + w)]; }
function dibuja() {
  if (!ver) return; const {F} = ver, [a, b] = ventana(), T0 = F[a][0], T1 = Math.max(T0 + 1, F[b][0]), X = t => ((t - T0) / (T1 - T0) * 1000).toFixed(1); ver.v = [a, b];
  GRAF().forEach((g, i) => {
    const el = dlg.querySelector(`[data-g="${i}"]`), S = F.slice(a, b + 1), vs = []; for (const f of S) { for (const k of g.k) if (f[I[k]] != null) vs.push(f[I[k]]); if (g.suelo && f[I.gnd] != null) vs.push(f[I.gnd]); } if (!vs.length) return;
    let lo = vs.reduce((x, y) => Math.min(x, y)), hi = vs.reduce((x, y) => Math.max(x, y)); if (g.cero) lo = Math.min(0, lo); if (g.eje) { const q = Math.max(Math.abs(lo), Math.abs(hi), 10); lo = -q; hi = q; } if (hi - lo < 10) hi = lo + 10; const Y = v => (96 - (v - lo) / (hi - lo) * 92).toFixed(1);
    const P = k => { const j = I[k], paso = Math.max(1, S.length / 500), o = []; let corta = true; for (let q = 0; q < S.length; q += paso) { let m = null, x = null; for (let r = Math.floor(q); r < Math.min(S.length, Math.floor(q + paso)); r++) { const v = S[r][j]; if (v == null) continue; if (!m || v < m[j]) m = S[r]; if (!x || v > x[j]) x = S[r]; } if (!m) { corta = true; continue; } for (const f of m === x ? [m] : m[0] < x[0] ? [m, x] : [x, m]) { o.push(`${corta || o._t && f[0] - o._t > 60e3 ? 'M' : 'L'}${X(f[0])} ${Y(f[j])}`); corta = false; o._t = f[0]; } } return o.join(''); };
    const su = g.suelo ? P('gnd') : ''; el.querySelector('svg').innerHTML = `${su ? `<path class="su" d="${su.replace(/(?!^)M/g, 'L')}L${X(S.findLast(f => f[I.gnd] != null)[0])} 100L${X(S.find(f => f[I.gnd] != null)[0])} 100Z"/>` : ''}${g.eje ? `<path class="ej" d="M0 ${Y(0)}H1000"/>` : ''}${[...g.k].reverse().map(k => `<path class="${k === g.k[0] ? 'l1' : 'l2'}" d="${P(k)}"/>`).join('')}`;
    const n = v => fmt(Math.round(v * (g.f || 1))); el.querySelector('.a').textContent = n(hi); el.querySelector('.b').textContent = n(lo);
  }); cursor();
}
function cursor() {
  const {F} = ver, [a, b] = ver.v, f = F[i0], x = Math.max(0, Math.min(100, (f[0] - F[a][0]) / Math.max(1, F[b][0] - F[a][0]) * 100)), s = dlg.querySelector('.cjs'); if (+s.value !== i0) s.value = i0;
  dlg.querySelector('.cjh').textContent = hms(f[0]); GRAF().forEach((g, i) => { const el = dlg.querySelector(`[data-g="${i}"]`); el.querySelector('i').style.left = `${x}%`; el.querySelector('figcaption b').textContent = g.k.map(k => f[I[k]] == null ? '–' : fmt(Math.round(f[I[k]] * (g.f || 1)))).join(' / ') + ` ${g.u}`; });
  const ya = new Set(['lat', 'lon', 't', 'r', 'aire', ...GRAF().flatMap(g => g.k)]), h = agl(f), O = COL.filter(([k]) => !ya.has(k) && f[I[k]] != null).map(([k, n, u, d]) => [n, `${fmt(f[I[k]], d)} ${u}`]); if (h != null) O.push(['Altura sobre el terreno', `${fmt(Math.max(0, Math.round(h / 10) * 10))} ft`]);
  const t = O.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join(''), c = dlg.querySelector('.cjd'); if (c._t !== t) c.innerHTML = `<dl>${c._t = t}</dl>`;
}
const irA = t => { let k = 0; ver.F.forEach((f, i) => { if (f[0] <= t) k = i; }); i0 = k; dibuja(); };
function abre(id) {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja registro caja'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('close', () => { ver = null; });
    dlg.addEventListener('input', e => { if (e.target.matches('.cjs')) { i0 = +e.target.value; zoom > 1 ? dibuja() : cursor(); } });
    const lleva = e => { const v = e.target.closest?.('.cjv'); if (!v || !ver || e.type === 'pointermove' && !(e.buttons & 1)) return; const r = v.getBoundingClientRect(), [a, b] = ver.v, t = ver.F[a][0] + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (ver.F[b][0] - ver.F[a][0]); let k = a; while (k < b && ver.F[k + 1][0] <= t) k++; i0 = k; cursor(); };
    dlg.addEventListener('pointerdown', lleva); dlg.addEventListener('pointermove', lleva);
    dlg.addEventListener('click', async e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const v = e.target.closest('[data-v]')?.dataset.v, t = e.target.closest('[data-t]')?.dataset.t, b = e.target.closest('[data-c]'), c = b?.dataset.c;
      try {
        if (v) return await abreVuelo(v); if (t) { irA(+t); return dlg.querySelector('.cjg').scrollIntoView({block: 'start', behavior: 'smooth'}); }
        if (c === 'lista') { await pintaLista(); dlg.scrollTop = 0; } if (c === 'quita') { capa?.remove(); capa = null; pintaLista(); } if (c === 'mas') { zoom = Math.min(64, zoom * 2); dibuja(); } if (c === 'menos') { zoom = Math.max(1, zoom / 2); dibuja(); } if (!c || !ver) return; const {m, F, E, X} = ver; if (c === 'teo') return CV().escuela.abre(CV().escuela.deVuelo(ver.A.M), 'De lo que ha pasado en este vuelo');
        if (c === 'mapa') { dlg.close(); enMapa(m, F); } if (c === 'csv') CV().descarga(csv(m, F, E), 'text/csv', archivo(m, '.csv')); if (c === 'gpx') CV().descarga(gpx(m, F), 'application/gpx+xml', archivo(m, '.gpx'));
        if (c === 'prueba') CV().descarga(JSON.stringify(paraPrueba(m, F)), 'application/json', archivo(m, '.json').replace(/^vuelo-\d+-\d+-/, 'prueba-'));
        if (c === 'exno') { m.resp = m.resp === 'bien' ? null : 'bien'; await escribe(m, [], []); for (const y of dlg.querySelectorAll('.exq button')) y.setAttribute('aria-pressed', String(m.resp === (y.dataset.c === 'exno' ? 'bien' : 'mal'))); } if (c === 'exsi') { m.resp = 'mal'; await escribe(m, [], []); dlg.close(); return CV().examen.cuentalo(X, m, F); }
        if (c === 'app') window.Registro.abre({vuelo: m.id}); if (c === 'borra') { if (!b.dataset.si) { b.dataset.si = 1; b.textContent = '¿Seguro?'; setTimeout(() => { delete b.dataset.si; b.textContent = 'Borrar'; }, 3500); return; } await borra(m.id); hayN--; pintaLista(); }
      } catch (x) { log(`en la ventana: ${x.message}`, 2); CV().toast(`No se ha podido: ${x.message}`, 6000); }
    });
  }
  dlg.innerHTML = cab('Caja negra del avión'); if (!dlg.open) dlg.showModal(); (id ? abreVuelo(id) : pintaLista()).catch(e => { log(`no se puede leer: ${e.message}`, 2); dlg.innerHTML = `${cab('Caja negra del avión')}<p>No se puede leer lo grabado: ${esc(e.message)}</p>`; });
}
// para Maverick: el resumen de un vuelo (cual: 1, el último)
async function paraIA(cual = 1) {
  const V = (await lista()).filter(v => v.fin), m = V[Math.max(0, cual - 1)]; if (!m) return {error: V.length ? `Solo hay ${V.length} vuelos grabados.` : 'No hay vuelos grabados.'}; const {F, E} = await lee(m.id), A = analiza(m, F, E), paso = Math.max(1, Math.ceil(F.length / 40)), K = ['altg', 'ind', 'gnd', 'ias', 'gs', 'vs', 'bank', 'rpm', 'comb'].filter(A.hay);
  return {vuelo: m.n, cuando: fecha(m.t0), simulado: m.sim, avion: m.avion?.n, resumen: Object.fromEntries(A.R), que_mirar: A.M.slice(0, 40).map(x => `${hms(x.t)} ${x.m}`), sin_datos_de: A.no, sucesos: E.slice(-80).map(x => `${hms(x.t)} ${x.m}`), muestras: {columnas: ['hora', ...K], filas: F.filter((f, i) => i % paso === 0).map(f => [hms(f[0]), ...K.map(k => f[I[k]])])}, vuelos_grabados: V.length};
}
// botón en Filtros
{ const f = document.getElementById('mmf')?.closest('fieldset') || document.querySelector('#filters fieldset:last-of-type'); if (f) { const s = document.createElement('fieldset'); s.innerHTML = '<legend>Vuelos grabados</legend><div class="chips"><button type="button" class="chip" id="misVuelos" title="Los vuelos grabados, para analizarlos">Caja negra del avión</button></div>'; f.after(s); s.querySelector('#misVuelos').onclick = () => abre(); } }
CV().caja = {punto, fin, abre, lista, paraIA, analiza, csv, lee, app: id => tx(['app'], 'readonly', S => pide(S.get(id))), get grabando() { return !!cur; }, get hay() { return hayN > 0; }, get COL() { return COL; }, get _() { return {cur, F, E}; }, vuelca};
}
