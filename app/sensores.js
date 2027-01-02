{
// Los sensores del avión, vengan de donde vengan. Cada aparato es una FUENTE (dynon.js, cajas.js): entiende sus líneas y entrega CANALES con nombre fijo y en estas unidades.
// Lo demás de la app (vuelo, altímetro, motor, caja negra, Ángel) solo pregunta aquí, y no sabe qué aparato es. Un aparato nuevo es un archivo más que llame a fuente().
// · Si dos fuentes dan lo mismo, manda la de menos «pri»; la otra tapa huecos. Un canal que deja de llegar se queda vacío: nunca se enseña un dato viejo como si fuera de ahora.
// · Un valor imposible (fuera de lo que admite su canal) no se usa, y se dice. Solo se escucha: a los aparatos no se les manda nada.
// Mientras llega, manda sobre el GPS y el barómetro del teléfono (gps.js, altitud.js, relojes.js). Si calla, vuelven ellos y se dice.
// La conexión la lleva la app de Android (FlujoPlugin.java); un navegador no puede abrirla. El rumbo llega magnético y aquí se pasa a verdadero, como todo en la app.
const CV = () => window.CV, FRESCO = {aire: 2500, motor: 5000}, SKEY = 'pistalibre-sondas';
const fmt = (v, d = 0) => v.toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'}), esc = s => CV().esc(String(s ?? '')), lsJ = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };

// ---------- los canales: nombre, unidad, decimales, el menor y el mayor que se creen ----------
const AIRE = {ias: ['IAS', 'kt', 0, 0, 400], tas: ['TAS', 'kt', 0, 0, 500], pa: ['Altitud de presión', 'ft', 0, -2000, 40000], ps: ['Presión estática', 'hPa', 1, 150, 1100], qnh: ['QNH puesto', 'hPa', 0, 900, 1080], vs: ['Régimen vertical', 'ft/min', 0, -9990, 9990],
  rumboM: ['Rumbo magnético', '°', 0, 0, 360], alabeo: ['Alabeo', '°', 0, -180, 180], cabeceo: ['Cabeceo', '°', 0, -90, 90], giro: ['Régimen de viraje', '°/s', 1, -100, 100], g: ['Factor de carga', 'g', 1, -10, 10], aoa: ['Ángulo de ataque', '%', 0, 0, 99],
  oat: ['Aire exterior', '°C', 0, -70, 70], vientoM: ['Viento, de (magnético)', '°', 0, 0, 360], vientoKt: ['Viento', 'kt', 0, 0, 200], da: ['Altitud de densidad', 'ft', 0, -9999, 60000]};
const varios = (k, n, u, a, b) => Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [`${k}${i}`, [`${n} ${i}`, u, 0, a, b]]));
const MOTOR = {rpm: ['Vueltas', 'rpm', 0, 0, 9000], aceT: ['Aceite, temperatura', '°C', 0, -50, 250], aceP: ['Aceite, presión', 'bar', 1, 0, 12], agua: ['Agua', '°C', 0, -50, 200], combP: ['Combustible, presión', 'bar', 2, 0, 6], map: ['Presión de admisión', 'inHg', 1, 0, 70], potencia: ['Potencia', '%', 0, 0, 150],
  consumo: ['Consumo', 'L/h', 1, 0, 200], comb: ['Combustible', 'L', 0, 0, 600], combI: ['Depósito izquierdo', 'L', 0, 0, 400], combD: ['Depósito derecho', 'L', 0, 0, 400], volt: ['Tensión', 'V', 1, 0, 40], amp: ['Corriente', 'A', 1, -200, 200], horas: ['Horas', 'h', 1, 0, 1e5],
  ...varios('cht', 'Culata', '°C', -50, 350), ...varios('egt', 'Escape', '°C', -50, 1100)};
const CAN = {...AIRE, ...MOTOR}, tipoDe = k => k in AIRE ? 'aire' : 'motor';

// ---------- lo último de cada fuente ----------
const FU = [];      // por orden de preferencia
let gs = null, ah = null, bh = null, asig = lsJ(SKEY);      // gs: el g menor y el mayor desde la última fila de la caja negra: en una toma dura el pico dura menos de un segundo
// v: {canal: valor}. Lo que no se puede creer, fuera
function entra(f, v, t = Date.now()) {
  let hayAire = false;
  for (const [k, x] of Object.entries(v)) {
    if (k === 'sondas') { f.sondas = x.map(s => [...s, t]); continue; } if (k === 'otros') { for (const [n, y, u] of x) f.otros.set(n, [y, u, t]); while (f.otros.size > 24) f.otros.delete(f.otros.keys().next().value); continue; }
    const c = CAN[k]; if (!c || x == null) continue;
    if (!Number.isFinite(x) || x < c[3] || x > c[4]) { if (!f.raros.has(k)) { f.raros.set(k, x); CV().log?.('sensores', `${f.nombre}: ${c[0]} ${x} ${c[1]}, imposible: no se usa`, 1); } continue; }
    f.raros.delete(k); f.D[k] = [x, t]; if (k in AIRE) hayAire = true;
  }
  f.t = t;
  if (hayAire) { ah = bh; bh = junta('aire'); const g = v.g; if (g != null && f === FU.find(x => x.D.g && t - x.D.g[1] < FRESCO.aire)) gs = gs ? [Math.min(gs[0], g), Math.max(gs[1], g)] : [g, g]; }
}
function junta(tipo) {
  const o = {}, a = Date.now(), T = tipo === 'aire' ? AIRE : MOTOR; let t = 0, de = '';
  for (const f of FU) for (const k in f.D) if (k in T && o[k] == null && a - f.D[k][1] < FRESCO[tipo]) { o[k] = f.D[k][0]; t = Math.max(t, f.D[k][1]); de ||= f.nombre; }
  if (tipo === 'motor') { for (const s of sondas()) if (asig[s.id] && o[asig[s.id]] == null) { o[asig[s.id]] = s.v; t = Math.max(t, s.t); de ||= s.de; } o.otros = otros(); if (!t && o.otros.length) { t = a; de = o.otros[0].de; } }
  if (!t) return null; if (tipo === 'aire' && o.pa == null && o.ps != null) o.pa = (1 - (o.ps / 1013.25) ** 0.190263) * 145366.45;
  return Object.assign(o, {t, de});
}
// sondas sin nombre (el Dynon da el número de la conexión, no lo que mide) y los sensores que pone cada uno en su caja
const sondas = () => FU.flatMap(f => (f.sondas || []).filter(s => Date.now() - s.at(-1) < FRESCO.motor).map(([id, n, v, u, d, t]) => ({id: `${f.id}:${id}`, n, v, u, d, t, de: f.nombre})));
const otros = () => FU.flatMap(f => [...f.otros].filter(([, x]) => Date.now() - x[2] < FRESCO.motor).map(([n, [v, u]]) => ({n, v, u, de: f.nombre})));

// la declinación, del modelo magnético mundial que ya usa la ruta óptima
let MAG = null, dec = null, decT = 0;
import('./motor/src/magnetico.js').then(m => { MAG = m; }).catch(e => CV().log?.('sensores', `sin declinación magnética, el rumbo seguirá siendo la derrota del GPS: ${e.message}`, 2));
function declina() { const p = CV().gpsPos; if (MAG && p && Date.now() - decT > 60e3) { dec = MAG.declinacion(p.lat, p.lon, p.alt || 0, Date.now()); decT = Date.now(); } return p ? dec : null; }
const vuelta = v => (v % 360 + 360) % 360, reciente = () => bh && Date.now() - bh.t < FRESCO.aire ? bh : null;
// Pone en el estado del vuelo real (gps.js) lo que mide el avión. Llega varias veces por segundo: entre dos lecturas se va de una a otra
function pon(o) {
  if (!o?.real) return o; const b = reciente();
  // se ha cortado y todavía no ha llegado otra posición del GPS: fuera lo que era del avión
  if (!b) return o.dyn ? Object.assign(o, {dyn: false, pito: false, proa: false, alab: undefined, cabe: undefined, ias: o.gs, tas: o.gs, hdg: o.trk, rot: 0, w: null}, o.como === 'dynon' ? {ind: null, como: null, qnh: null} : null) : o;
  const a = ah && b.t - ah.t < 600 && b.t > ah.t ? ah : b, f = a === b ? 1 : Math.min(1, (Date.now() - b.t) / (b.t - a.t));
  const e = k => b[k] == null ? null : a[k] == null ? b[k] : a[k] + (b[k] - a[k]) * f, x = {dyn: true}, v = declina();
  if (b.ias != null) { x.ias = e('ias'); x.pito = true; } if (b.tas != null) x.tas = e('tas'); else if (b.ias != null) x.tas = CV().aeronaves?.tas?.(x.ias, o.alt || 0) ?? x.ias; if (b.vs != null) x.vs = e('vs'); if (b.giro != null) x.rot = e('giro');
  if (b.alabeo != null && b.cabeceo != null) { x.alab = e('alabeo'); x.cabe = e('cabeceo'); }
  if (b.rumboM != null && v != null) { x.hdg = vuelta((a.rumboM == null ? b.rumboM : a.rumboM + ((b.rumboM - a.rumboM + 540) % 360 - 180) * f) + v); x.proa = true; }
  if (b.vientoM != null && b.vientoKt != null && v != null) x.w = {dir: vuelta(b.vientoM + v), kt: b.vientoKt, src: b.de};
  if (b.pa != null && o.como === 'dynon') x.ind = CV().altitud.conDynon(e('pa'));
  return Object.assign(o, x);
}

// ---------- las conexiones ----------
// o: {id, nombre, d (qué es), plugin (el de Android), clave (dónde se guarda), pri, puerto (si se puede cambiar), pista (qué hacer si no llega), lee(línea) → {mal} o {tipo, v: {canal: valor}}}
function fuente(o) {
  const f = {...o, D: {}, otros: new Map(), raros: new Map(), sondas: null, t: 0, cfg: {on: false, host: '', ...(o.puerto ? {puerto: o.puerto} : {}), ...lsJ(o.clave)}, est: 'apagado', det: '', via: '', de: '', vivo: false, puesto: false, recibia: false, malas: 0, buenas: 0, malaPor: '', dichoMal: '', crudo: {}};
  FU.push(f); FU.sort((a, b) => a.pri - b.pri); return f;
}
const nativo = f => f.P ||= CV().nativo?.(f.plugin) || null, guarda = f => localStorage.setItem(f.clave, JSON.stringify(f.cfg)), llega = f => f.t > 0 && Date.now() - f.t < FRESCO.aire;
function mete(f, lineas) {
  for (const l of lineas) {
    const r = f.lee(l); if (r.mal) { f.malas++; if (f.malaPor !== r.mal) { f.malaPor = r.mal; CV().log?.('sensores', `${f.nombre}: línea que no se usa (${r.mal}): ${l}`, 1); } f.crudo.mal = l; continue; }
    if (!f.crudo[r.tipo]) CV().log?.('sensores', `${f.nombre}: primera línea de ${r.tipo}: ${l}`); f.buenas++; f.crudo[r.tipo] = l; entra(f, r.v);
  }
}
async function enchufa(f) {
  Object.assign(f, {vivo: true, est: 'buscando', det: '', malas: 0, buenas: 0, crudo: {}, malaPor: ''}); f.raros.clear();
  try {
    const p = nativo(f); if (!f.puesto) { f.puesto = true; await p.addListener('datos', d => { f.via = d.via; f.de = d.de; f.est = 'conectado'; mete(f, d.l || []); }); await p.addListener('estado', e => { const t = `${f.nombre}: ${e.est}${e.d ? ': ' + e.d.replace(/ from \/\S+ \(port \d+\)/, '') : ''}`; if (t !== f.dichoEst) { f.dichoEst = t; CV().log?.('sensores', t, e.est === 'fallo' || e.est === 'cortado' ? 1 : 0); }      // (mientras no aparece lo reintenta cada 2 segundos: se apunta una vez)
      if (e.est !== 'fallo') f.est = e.est; f.det = e.d || ''; pinta(); }); }
    await p.empieza({host: f.cfg.host, ...(f.cfg.puerto ? {puerto: f.cfg.puerto} : {})});
  } catch (e) { f.est = 'error'; f.det = e.message; CV().log?.('sensores', `${f.nombre} no arranca: ${e.message}`, 2); }
  pinta();
}
function vacia(f) { f.D = {}; f.otros.clear(); f.sondas = null; f.t = 0; bh = junta('aire'); ah = null; }
function suelta(f) { f.vivo = f.recibia = false; f.est = 'apagado'; vacia(f); nativo(f)?.para?.().catch(e => CV().log?.('sensores', `${f.nombre}, al cerrar: ${e.message}`, 1)); CV().log?.('sensores', `${f.nombre}: desconectado`); }
// En vuelo real, siempre; en tierra, con la ventana abierta y hasta media hora después de encenderlo, abrir la ventana o recibir lo último (#67: se encendía, se cerraba
// la ventana o se pasaba a Mapa antes de entrar en la wifi del avión, y dejaba de buscarla)
const TIERRA = 30 * 60e3, aguanta = f => { f.hasta = Date.now() + TIERRA; }, aTiempo = f => Date.now() < (f.hasta || 0);
const quiere = f => f.cfg.on && !!nativo(f) && (!!CV().vueloEstado?.()?.real || !!dlg?.open || aTiempo(f));
const manda = f => { const h = (...K) => K.some(k => f.D[k]), L = [h('ias') && 'velocidad', h('pa', 'ps') && 'altitud', h('rumboM') && 'rumbo', h('alabeo') && 'actitud', Object.keys(f.D).some(k => k in MOTOR) && 'motor'].filter(Boolean); return L.length > 1 ? `${L.slice(0, -1).join(', ')} y ${L.at(-1)}` : L[0] || 'otros sensores'; };
setInterval(() => {
  for (const f of FU) {
    const r0 = llega(f); if (r0) aguanta(f);
    const q = quiere(f); if (q && !f.vivo) enchufa(f); else if (!q && f.vivo) { if (f.cfg.on) CV().log?.('sensores', `${f.nombre}: deja de buscarlo, media hora en tierra sin datos ni la ventana abierta`); suelta(f); }
    const r = llega(f);
    if (f.vivo && r !== f.recibia) { f.recibia = r; if (r && Date.now() - (f.t0 ||= Date.now()) < 900) { f.recibia = false; continue; } f.t0 = 0; if (!r) pon(CV().vueloEstado?.()); CV().toast(r ? `${f.nombre} conectado: ${manda(f)}, del avión` : `${f.nombre} ha dejado de mandar datos: siguen el GPS y el teléfono`, r ? 5000 : 9000); CV().log?.('sensores', r ? `${f.nombre}: recibiendo por ${f.via} de ${f.de}` : `${f.nombre}: sin datos`, r ? 0 : 1); }
    if (f.vivo && !f.buenas && f.malas > 40 && f.dichoMal !== f.malaPor) { f.dichoMal = f.malaPor; CV().toast(`Llegan datos de ${f.nombre}, pero no los entiendo: no se usan`, 9000); }
  }
  if (dlg?.open) pinta();
}, 500);

// ---------- la ventana ----------
let dlg = null;
const di = f => { if (!nativo(f)) return ['Hace falta la app de Android', 'Un navegador no puede conectarse.']; if (!f.cfg.on) return ['Apagado', f.d];
  if (llega(f)) return ['Recibiendo', `De ${esc(f.de)}, por ${f.via.toUpperCase()}${f.raros.size ? `. No se usa por imposible: ${[...f.raros].map(([k, v]) => `${CAN[k][0]} (${v})`).join(', ')}` : ''}`]; if (f.vivo && f.malas > 8 && !f.buenas) return ['Llegan datos, pero no los entiendo', `${esc(f.malaPor)}. No se usan. En «Conexión» se pueden copiar para mirarlo.`];
  if (f.est === 'sinwifi') return ['Sin wifi', 'Une el teléfono a la wifi del aparato.']; if (f.est === 'error') return ['No arranca', esc(f.det)];
  return ['Buscando…', `${f.pista}${CV().vueloEstado?.()?.real ? '' : ` Lo busca hasta las ${hora(Math.max(f.hasta || 0, Date.now() + (dlg?.open ? TIERRA : 0)))}, aunque cierres esta ventana, y siempre en vuelo.`}`]; };
const hora = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});
const DEST = [['', 'Sin nombre'], ['agua', 'Agua'], ...[1, 2, 3, 4].map(i => [`cht${i}`, `Culata ${i}`]), ...[1, 2, 3, 4].map(i => [`egt${i}`, `Escape ${i}`])];
function pinta() {
  if (!dlg?.open) return; const pone = (e, t) => { if (e._t !== t) { e._t = t; e.innerHTML = t; } }, q = s => dlg.querySelector(s), a = reciente(), m = junta('motor'), v = declina();
  for (const f of FU) { const e = q(`[data-f=${f.id}]`), [t, d] = di(f); pone(e.querySelector('.dyt i'), t); pone(e.querySelector('.dyd'), d); e.querySelector('.dyt i').classList.toggle('ok', t === 'Recibiendo'); const sw = e.querySelector('.dysw'); sw.setAttribute('aria-pressed', String(f.cfg.on)); sw.disabled = !nativo(f); pone(e.querySelector('.dysl'), f.cfg.on ? 'Encendido' : 'Apagado'); sw.title = `${f.cfg.on ? 'Encendido: tócalo para apagarlo' : 'Apagado: tócalo para encenderlo'}. Lee ${esc(f.nombre)} por su wifi, en vuelo real y, en tierra, media hora`; }
  const re = CV().redes?.texto || '', er = q('.dyr'); er.hidden = !re; pone(er, re);
  const F = (k, o) => o?.[k] == null ? '' : `<div><dt>${CAN[k][0]}</dt><dd>${fmt(o[k], CAN[k][2])} ${CAN[k][1]}</dd></div>`, G = (n, r) => r ? `<h3>${n}</h3><dl>${r}</dl>` : '', V = (n, x) => x == null ? '' : `<div><dt>${n}</dt><dd>${CV().uv.txt(x)}</dd></div>`, r3 = x => String(Math.round(x) % 360 || 360).padStart(3, '0');
  const alt = a?.pa != null && a.qnh != null ? CV().altitud.conDynon(a.pa, true) : null, au = autonomia(m);
  pone(q('.dyv'), (a ? G('Vuelo', V('IAS', a.ias) + V('TAS', a.tas) + (alt == null ? F('pa', a) : `<div><dt>Altitud</dt><dd>${fmt(Math.round(alt / 10) * 10)} ft</dd></div>`) + F('ps', a) + F('qnh', a) + F('vs', a) + (a.rumboM == null ? '' : `<div><dt>Rumbo magnético</dt><dd>${r3(a.rumboM)}°</dd></div>`)
    + (a.vientoM == null || a.vientoKt == null ? '' : `<div><dt>Viento${v == null ? ' (magnético)' : ''}</dt><dd>${r3(a.vientoM + (v || 0))}°/${a.vientoKt} kt</dd></div>`) + F('alabeo', a) + F('cabeceo', a) + F('oat', a) + F('aoa', a) + F('g', a)) : '')
    + (m ? G('Motor', ['rpm', 'map', 'potencia', 'aceP', 'aceT', 'agua', ...Object.keys(MOTOR).filter(k => /^(cht|egt)/.test(k)), 'combP', 'volt', 'amp', 'horas'].map(k => F(k, m)).join(''))
      + G('Combustible', ['comb', 'combI', 'combD', 'consumo'].map(k => F(k, m)).join('') + (au == null ? '' : `<div><dt>Autonomía a este consumo</dt><dd>${hm(au)}</dd></div>`)) + G('Otros sensores', m.otros.map(x => `<div><dt>${esc(x.n)}</dt><dd>${fmt(x.v, Math.abs(x.v) < 10 ? 2 : 1)} ${esc(x.u)}</dd></div>`).join('')) : ''));
  // las sondas: el desplegable no se rehace mientras se usa, solo cambia la cifra
  const S = sondas(), K = S.map(s => s.id).join(), z = q('.dysn'); z.hidden = !S.length; if (z._k !== K) { z._k = K; z.querySelector('dl').innerHTML = S.map(s => `<div><dt>${esc(s.n)} <b data-sv="${esc(s.id)}"></b></dt><dd>${s.u === '°C' ? `<select data-s="${esc(s.id)}" title="Qué mide esta sonda en tu avión" aria-label="Qué mide ${esc(s.n)}">${DEST.map(([k, t]) => `<option value="${k}"${(asig[s.id] || '') === k ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}</dd></div>`).join(''); }
  for (const s of S) { const e = z.querySelector(`[data-sv="${s.id}"]`), t = `${fmt(s.v, s.d)} ${s.u}`; if (e.textContent !== t) e.textContent = t; }
  q('[data-x=copia]').hidden = !FU.some(f => Object.keys(f.crudo).length); q('[data-x=motor]').hidden = !m;
}
const hm = h => `${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')} h`;
// lo que queda a este consumo, en horas: del contador y de los depósitos, el que diga menos
const queda = m => { const L = m ? [m.comb, m.combI == null && m.combD == null ? null : (m.combI || 0) + (m.combD || 0)].filter(x => x != null) : []; return L.length ? Math.min(...L) : null; }, autonomia = m => { const l = queda(m); return l != null && m.consumo > 0.5 ? l / m.consumo : null; };
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja altimetro dynon'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Sensores del avión</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      ${FU.map(f => `<div class="dye" data-f="${f.id}"><div><p class="dyt">${esc(f.nombre)}<i></i></p><p class="dyd"></p></div><div class="dysc"><button type="button" class="dysw" title="Leer ${esc(f.nombre)} por su wifi" aria-label="Leer ${esc(f.nombre)}"><i></i></button><small class="dysl" aria-hidden="true"></small></div></div>`).join('')}
      <button type="button" class="btn dymo" data-x="motor" title="Los instrumentos de motor, en una ventana pequeña encima del vuelo" hidden>Ventana del motor</button>
      <p class="rnote2 dyr" role="status" hidden></p>
      <div class="dyv"></div>
      <div class="dysn" hidden><h3>Sondas</h3><p class="rnote2">El Dynon no dice qué mide cada una. Ponles nombre y saldrán en la ventana del motor con sus límites.</p><dl></dl></div>
      <details><summary>Conexión</summary>${FU.map(f => `<label>Dirección de ${esc(f.nombre)} <input type="text" inputmode="decimal" maxlength="15" data-h="${f.id}" value="${esc(f.cfg.host)}" placeholder="La busca sola" autocomplete="off" title="La dirección IP del aparato, solo si no lo encuentra"></label>${f.puerto ? `<label>Puerto <input type="number" min="1024" max="65535" data-p="${f.id}" value="${+f.cfg.puerto}" title="El puerto por el que emite, en UDP o en TCP"></label>` : ''}`).join('')}
        <button type="button" class="btn" data-x="copia" title="Copia las últimas líneas recibidas, para mirar un fallo" hidden>Copiar lo recibido</button></details>
      <p class="rnote2">La app solo escucha: no cambia nada en los aparatos. Las alarmas del motor son las suyas. <a href="manual.html#sensores" target="_blank" rel="noopener">Cómo conectar una caja propia</a></p>`;
    dlg.addEventListener('click', async e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const k = e.target.closest('[data-x]')?.dataset.x, sw = e.target.closest('.dysw');
      if (sw) { const f = FU.find(x => x.id === sw.closest('[data-f]').dataset.f); f.cfg.on = !f.cfg.on; guarda(f); if (f.cfg.on) { aguanta(f); if (!f.vivo) enchufa(f); } else { f.hasta = 0; if (f.vivo) suelta(f); } pinta(); CV().vueloCtl?.repinta?.();
        CV().toast(f.cfg.on ? `${f.nombre} encendido: busca su wifi hasta las ${hora(f.hasta)}, aunque cierres esta ventana, y siempre en vuelo` : `${f.nombre} apagado: no se lee`, 6000); CV().log?.('sensores', `${f.nombre}: ${f.cfg.on ? 'encendido' : 'apagado'} por el piloto`); }
      if (k === 'motor') { dlg.close(); CV().motorwin.muestra(); }
      if (k === 'copia') { try { await navigator.clipboard.writeText(FU.flatMap(f => Object.entries(f.crudo).map(([n, l]) => `${f.nombre}, ${n}: ${l}`)).join('\n')); CV().toast('Copiado'); } catch (x) { CV().toast(`No se ha podido copiar: ${x.message}`); } }
    });
    dlg.addEventListener('change', e => {
      const T = e.target, s = T.dataset.s, f = FU.find(x => x.id === (T.dataset.h || T.dataset.p)), v = T.value.trim();
      if (s) { for (const k in asig) if (v && asig[k] === v) delete asig[k]; if (v) asig[s] = v; else delete asig[s]; localStorage.setItem(SKEY, JSON.stringify(asig)); dlg.querySelector('.dysn')._k = null; return pinta(); } if (!f) return;
      const ok = T.dataset.h ? !v || /^(\d{1,3})(\.\d{1,3}){3}$/.test(v) && v.split('.').every(n => +n < 256) : /^\d+$/.test(v) && +v >= 1024 && +v <= 65535; T.classList.toggle('mal', !ok);
      if (!ok) return CV().toast(T.dataset.h ? 'Esa dirección no vale: son cuatro números con puntos, como 192.168.1.10' : 'El puerto va de 1024 a 65535'); if (T.dataset.h) f.cfg.host = v; else f.cfg.puerto = +v; guarda(f); if (f.vivo) { vacia(f); enchufa(f); }
    });
    dlg.addEventListener('keydown', e => e.stopPropagation());
  }
  if (!dlg.open) dlg.showModal(); for (const f of FU) if (f.cfg.on && nativo(f)) { aguanta(f); if (!f.vivo) enchufa(f); } pinta();
}
// para el Ángel y Maverick: lo que mide el avión, con sus unidades en el nombre
function paraIA() {
  const a = reciente(), m = junta('motor'), v = declina(), r = (x, k = 1) => x == null ? undefined : Math.round(x * k) / k, mx = q => { const L = Object.keys(m).filter(k => k.startsWith(q)).map(k => m[k]); return L.length ? r(Math.max(...L)) : undefined; }; if (!a && !m) return null;
  return {de: `${(a || m).de}, medido ahora en el avión`, ...(a ? {ias_kt: r(a.ias), tas_kt: r(a.tas), altitud_altimetro_ft: a.pa != null && a.qnh != null ? r(CV().altitud.conDynon(a.pa, true)) : undefined, qnh_puesto: r(a.qnh), vs_fpm: r(a.vs), rumbo_magnetico: r(a.rumboM), alabeo: r(a.alabeo), temperatura_exterior: r(a.oat),
    viento: a.vientoKt != null && a.vientoM != null && v != null ? `${Math.round(vuelta(a.vientoM + v)) || 360}°/${a.vientoKt} kt` : undefined} : {}), ...(m ? {rpm: r(m.rpm), aceite_bar: r(m.aceP, 10), aceite_c: r(m.aceT), agua_c: r(m.agua), culata_mas_caliente_c: mx('cht'), escape_mas_caliente_c: mx('egt'), combustible_presion_bar: r(m.combP, 100), combustible_contador_l: r(m.comb), depositos_l: m.combI == null && m.combD == null ? undefined : r((m.combI || 0) + (m.combD || 0)), consumo_lh: r(m.consumo, 10), tension_v: r(m.volt, 10),
    ...(m.otros.length ? {otros: m.otros.map(x => `${x.n}: ${r(x.v, 100)} ${x.u}`)} : {})} : {})};
}
CV().sensores = {fuente, mete, abre, pon, paraIA, queda, autonomia, CAN, pico() { const x = gs; gs = null; return x; }, get aire() { return reciente(); }, get motor() { return junta('motor'); }, get de() { return (reciente() || junta('motor'))?.de || ''; }, get on() { return FU.some(f => f.cfg.on); }, get hay() { return FU.some(f => nativo(f)); }, get fuentes() { return FU; },
  get resumen() { const L = FU.filter(f => f.cfg.on); if (!FU.some(f => nativo(f)) || !L.length) return FU.some(f => nativo(f)) ? 'Dynon SkyView u otra caja, por su wifi' : 'Hace falta la app de Android'; return L.map(f => { const [t] = di(f); return `${f.nombre}: ${t === 'Buscando…' && !f.vivo ? 'se conecta en vuelo' : t.toLowerCase()}`; }).join(' · '); }};
}
