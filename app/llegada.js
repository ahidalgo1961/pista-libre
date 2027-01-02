{
// La tarjeta de llegada (#98, Agustín, 31/12/2026: «al llegar a un campo cuesta tener en la cabeza la orientación de las pistas respecto a tu rumbo»).
// Unas millas antes del destino (10 de serie) enseña el campo como se va a ver, con tu rumbo arriba: la pista girada, tu avión, el viento, el circuito y por dónde entrar. Lo dice una vez en voz alta
// y pinta el circuito propuesto en el mapa, en magenta (ESTILO.md 2.2), entrando por el punto de notificación si el campo los tiene publicados. En final se recoge sola.
// Es una propuesta: manda la torre, el AFIS, lo que se oiga y la ficha del campo. No se inventa nada: sin viento no se propone pista, y si no se sabe el sentido del circuito se dice «sin confirmar»
// (se pinta el normal, por la izquierda) hasta que el piloto lo guarda con un toque, igual que en la ficha.
// La pista, los puntos, el circuito y el relieve los calcula gps.js (propLlegada), con lo mismo que usa el Auto-Pilot del simulador; y el Auto-Pilot aterriza por la pista que dice la tarjeta (pista()).
const CV = () => window.CV, K = 'pistalibre-llegada', KN = 'pistalibre-llegada-nm', R = Math.PI / 180, MAG = '#d6007e', OPS = [5, 10, 15];
const esc = s => CV().esc(String(s ?? '')), n360 = v => (v % 360 + 360) % 360, dif = (a, b) => (a - b + 540) % 360 - 180, n1 = v => v.toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1}), mil = v => (Math.round(v / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'}), p3 = v => String(Math.round(n360(v)) || 360).padStart(3, '0');
const nm = (a, b) => CV().km(a, b) / 1.852, rumbo = (a, b) => n360(Math.atan2((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * R), b.lat - a.lat) / R);
let on = localStorage.getItem(K) === '1', S = null, el = null, capa = null, sigC = '', lejos = '', prevP = null;
const cuando = () => OPS.includes(+localStorage.getItem(KN)) ? +localStorage.getItem(KN) : 10;

// ---------- ¿se está llegando? ----------
// Con la ruta en su último tramo (o «Directo a»), en el aire y a menos de las millas elegidas. Si se acaba de salir, no: hace falta haber estado más lejos, o venir de otro campo y estar ya más cerca de este
function llegando(s) {
  if (!on || !s || s.suelo || !Number.isFinite(s.lat) || CV().simTomas?.()) return null;
  const P = CV().guia.ruta?.pts || [], i = CV().rutaActiva?.(), f = P.at(-1), to = P.length > 1 && i != null && i >= P.length - 2 && f ? CV().campoDe?.(f.id) || CV().byId?.[f.id] : null; if (!to) { lejos = ''; return null; }
  const d = nm(s, to), o = P.at(-2); if (d > cuando() + 0.5) lejos = to.id; if (d > cuando() + (S?.to.id === to.id ? 1 : 0)) return null;
  return S?.to.id === to.id || lejos === to.id || o.id !== f.id && d < nm(s, o) ? {to, d} : null;
}
// el viento del campo a la hora de llegar: METAR del campo o de uno a menos de 5 NM, o el previsto (alternos.js); en el simulador, el suyo. null: no hay dato
async function viento(to, s, d) {
  if (CV().simEstado?.()) {
    const m = CV().simViento?.(); if (m) return m; let q = 'real'; try { q = JSON.parse(localStorage.getItem('pistalibre-sim-viento') || '{}').m || q; } catch { q = 'real'; }      // (nada guardado, o estropeado)
    const w = CV().simVientoEn?.(to.lat, to.lon, (CV().elevDe(to) ?? 0) * 3.28084); return w ? {...w, src: 'el del simulador, previsto'} : q === 'real' ? null : {dir: null, kt: 0, src: 'simulador sin viento'};
  }
  return CV().alternos.viento(to, Date.now() + (s.gs > 20 ? d / s.gs * 3600e3 : 0));
}
const calma = w => !w || w.kt < 3 || w.vrb || w.dir == null, con = (c, w) => calma(w) ? {...c, cara: 0, cruz: 0} : CV().pistas.comp(c, w);

// ---------- la propuesta ----------
function calcula(s, d) {
  const {to, w} = S, cs = CV().pistas.cabeceras(to), q = {lat: s.lat, lon: s.lon, alt: s.alt, trk: s.trk ?? s.hdg}; S.cs = cs;
  // con el Auto-Pilot del simulador ya en el circuito, o en final, la pista no cambia sola: la que se está volando
  const ya = CV().simCircuito?.()?.rw || S.fin && S.rw?.id; let cab = cs.find(c => c.id === (S.mia || ya)) || null;
  // la que propuso sigue valiendo mientras otra no gane 3 kt de cara: que no baile con cada dato nuevo del viento
  if (!cab && w) { const v = S.rw && cs.find(c => c.id === S.rw.id), m = calma(w) ? null : cs.map(c => con(c, w)).sort((a, b) => b.cara - a.cara || b.len - a.len)[0]; cab = v && (!m || m.cara < con(v, w).cara + 3) ? v : m && cs.find(c => c.id === m.id); }
  if (!cab && !w) { S.rw = S.X = null; return; }
  const lado = CV().circuitoDe(to), k = [cab?.id, cab && lado.lado(cab.id), lado.alt, lado.cruce, S.hechos.length].join(); if (S.X && k === S.k && (d < 3.5 || Date.now() - S.tX < 10e3)) { Object.assign(S.rw, con(S.rw, w)); return; }
  const X = CV().propLlegada(to, q, w, cab, S.hechos); S.X = X; S.tX = Date.now(); if (!X) { S.rw = null; return; } const antes = S.rw?.id; S.rw = {...X.rw, ...con(X.rw, w)}; S.k = [S.rw.id, lado.lado(S.rw.id), lado.alt, lado.cruce, S.hechos.length].join();
  if (antes && antes !== S.rw.id && !S.mia) { CV().log?.('llegada', `${to.icao || to.id}: cambia el viento, de la ${antes} a la ${S.rw.id}`); if (S.dicho) di(s, 'Ha cambiado el viento. '); }
}
const NUM = 'cero uno dos tres cuatro cinco seis siete ocho nueve'.split(' '), LET = {L: 'izquierda', R: 'derecha', C: 'centro'}, voz = id => [...id].map(c => NUM[c] ?? LET[c] ?? c).join(' ');
// cómo te queda la pista, yendo como vas
const queda = (rw, s) => { const g = dif(rw.hdg, s.trk ?? s.hdg), a = Math.abs(g); return a <= 25 ? 'de frente' : a >= 155 ? 'de frente, pero en sentido contrario' : `cruzada, de ${g > 0 ? 'izquierda a derecha' : 'derecha a izquierda'}`; };
const sabido = () => CV().circuitoDe(S.to).lado(S.rw.id), elLado = () => { const b = sabido() || 'I'; return S.X.Q.op?.lado === -1 ? b === 'I' ? 'D' : 'I' : b; };
const entra = () => ({recta: 'Final directa', lado: 'Viento en cola por tu lado', muerto: `Viento en cola al otro lado: cruza la vertical a ${mil(Math.round(S.X.Q.wps[0].alt / 50) * 50)} ft`, 'montaña': 'A la vertical del campo y bajando en espiral: hay montes alrededor'})[S.X.modo] || '';
function di(s, antes = '') {
  const {rw, X, w} = S; S.dicho = true; if (!X) { CV().trafico?.hablar?.(`A ${Math.round(nm(s, S.to))} millas de ${S.to.n}. No tengo viento: elige tú la pista.`, 'copiloto', 1); return; }
  const t = `${antes}Pista ${voz(rw.id)}. Te queda ${queda(rw, s)}. ${X.punto ? `Entra por el punto ${X.punto.nom || X.punto.cod}. ` : ''}${entra().replace(/ a [\d.]+ ft$/, '')}.${X.modo === 'recta' || sabido() ? '' : ' Sentido del circuito, sin confirmar.'}`;
  CV().trafico?.hablar?.(t, 'copiloto', 1); CV().log?.('llegada', `${S.to.icao || S.to.id} a ${n1(nm(s, S.to))} NM: ${t} Viento: ${w ? `${CV().alternos.vTxt(w)}, ${w.src || ''}` : 'sin dato'}`);
}
// ya en final: alineado, cerca del eje y a menos de 2,5 NM
function enFinal(s) {
  if (!S.rw) return false; const o = S.rw.o, u = [Math.sin(S.rw.hdg * R), Math.cos(S.rw.hdg * R)], x = (s.lon - o.lon) * 60 * Math.cos(o.lat * R), y = (s.lat - o.lat) * 60, al = x * u[0] + y * u[1], xt = x * u[1] - y * u[0];
  return al < 0 && al > -2.5 && Math.abs(xt) < 0.25 && Math.abs(dif(s.trk ?? s.hdg, S.rw.hdg)) < 25;
}

// ---------- el dibujo, con tu rumbo arriba ----------
const W = 170, H = 236, CX = 85, CY = 104, ESC = 44;      // (40 puntos por milla: caben unas 2 alrededor del campo; lo que está más lejos sale en el borde, en su dirección)
function svg(s) {
  const {to, rw, X, w} = S, o = rw?.o || to, t = (s.trk ?? s.hdg) * R, c = Math.cos(t), z = Math.sin(t), f = v => v.toFixed(1);
  const pt = p => { const x = (p.lon - o.lon) * 60 * Math.cos(o.lat * R), y = (p.lat - o.lat) * 60; return [CX + (x * c - y * z) * ESC, CY - (x * z + y * c) * ESC]; };
  const borde = ([x, y], m = 15) => { const dx = x - CX, dy = y - CY, k = Math.min(1, (dx > 0 ? W - m - CX : CX - m) / Math.max(0.01, Math.abs(dx)), (dy > 0 ? H - m - CY : CY - m) / Math.max(0.01, Math.abs(dy))); return [CX + dx * k, CY + dy * k, k < 1]; };
  let h = ''; const yo = borde(pt(s));
  if (X) {
    const P = X.Q.wps.map(pt), ini = borde(X.punto ? pt(X.punto) : pt(s)), L = [ini, ...P], n = L.length, conf = X.modo === 'recta' || sabido();
    h += `<polyline class="llcirc" points="${L.map(p => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="none" stroke="${MAG}" stroke-width="3.5" stroke-linejoin="round"${conf ? '' : ' stroke-dasharray="7 5"'}/>`;
    for (let i = 1; i < n; i++) { const a = L[i - 1], b = L[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 26) continue; h += `<path transform="translate(${f(a[0] + dx * .55)} ${f(a[1] + dy * .55)}) rotate(${f(Math.atan2(dy, dx) / R)})" d="M6 0-5-5.5-2 0-5 5.5Z" fill="${MAG}" stroke="#fff" stroke-width=".8"/>`; }
    if (X.punto) h += `<g class="llpto" transform="translate(${f(ini[0])} ${f(ini[1])})"><path d="M0-7 7 5-7 5Z" fill="${MAG}" stroke="#fff" stroke-width="1.5"/><text y="${ini[1] > H - 30 ? -11 : 17}">${esc(X.punto.cod.slice(0, 6))}</text></g>`;
  }
  if (X?.punto) { const i = borde(pt(X.punto)); h = `<line x1="${f(yo[0])}" y1="${f(yo[1])}" x2="${f(i[0])}" y2="${f(i[1])}" stroke="${MAG}" stroke-width="2.5" stroke-dasharray="3 5"/>` + h; }
  // las pistas: la propuesta, clara y con el número de la cabecera por la que se entra; las demás, apagadas
  const T = []; for (const p of CV().planta.pistas(to)) {
    const q = {lat: to.lat + p.c[1] / 111195, lon: to.lon + p.c[0] / (111195 * Math.cos(to.lat * R))}, m = pt(q), g = p.h * R - t, l = Math.max(30, (p.l || 600) / 1852 * ESC) / 2, u = [Math.sin(g) * l, -Math.cos(g) * l], es = rw && p.E.includes(rw.id);
    const A = [m[0] - u[0], m[1] - u[1]], B = [m[0] + u[0], m[1] + u[1]]; h += `<g class="llpista${es ? ' lles' : ''}" data-g="${Math.round(n360(g / R))}"><line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="#0b1426" stroke-width="12"/><line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="${es || !rw ? '#fff' : '#7f8ea3'}" stroke-width="8"/></g>`;
    p.E.slice(0, 2).forEach((id, i) => { if (rw && id !== rw.id) return; const e = i ? B : A, k = (i ? 1 : -1) * 15 / l; T.push(`<text class="llnum" x="${f(e[0] + u[0] * k)}" y="${f(e[1] + u[1] * k + 5)}">${esc(id)}</text>`); });
  }
  h += T.join('');
  h += `<path class="llyo" transform="translate(${f(yo[0])} ${f(yo[1])})" d="M0-12 2.5-4 12 2 12 5 2.5 2.5 2 8 5 11 5 13 0 11.5-5 13-5 11-2 8-2.5 2.5-12 5-12 2-2.5-4Z" fill="#facc15" stroke="#0b1426" stroke-width="1.5"/>`;
  // de dónde viene el viento y el norte, en las esquinas
  if (w && !calma(w)) h += `<g class="llvto" data-g="${Math.round(n360(w.dir + 180 - t / R))}" transform="translate(24 26)"><circle r="19" fill="#0b1426" stroke="#7dd3fc" stroke-width="1.5"/><path transform="rotate(${f(w.dir + 180 - t / R)})" d="M0-14 7 0 2.5 0 2.5 13-2.5 13-2.5 0-7 0Z" fill="#7dd3fc"/></g>`;
  h += `<g transform="translate(${W - 18} 20) rotate(${f(-t / R)})"><path d="M0-12 5 5 0 2-5 5Z" fill="#cbd5e1"/><text y="17" class="lln">N</text></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(rw ? `Pista ${rw.id}: te queda ${queda(rw, s)}` : 'Las pistas del campo, con tu rumbo arriba')}">${h}</svg>`;
}
const pinta1 = (q, h) => { const e = el.querySelector(q); if (e._h !== h) { e._h = h; e.innerHTML = h; } };      // (solo lo que cambia: si no, el botón que vas a tocar se cambia por otro debajo del dedo)
function monta() {
  el = Object.assign(document.createElement('section'), {className: 'llegada', hidden: true}); el.setAttribute('aria-label', 'Tarjeta de llegada');
  el.innerHTML = '<div class="llcab"><b class="llt"></b><b class="lld"></b><button type="button" class="llple"></button></div><div class="llcue"><div class="lldib"></div><div class="lltx"></div><div class="llbo"></div></div>';
  el.title = 'Propuesta de llegada, con tu rumbo arriba. Mantenla pulsada para moverla'; document.body.append(el);
  window.Carteles.mueve(el, 'llegada', () => {}, () => sitio()); addEventListener('resize', () => setTimeout(sitio, 60));
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !S) return;
    if (b.matches('.llple')) { S.pleg = !S.pleg; S.tocada = true; }
    else if (b.dataset.pista) { S.mia = b.dataset.pista; S.k = ''; CV().simOtraPista?.(S.mia); CV().log?.('llegada', `pista elegida por el piloto: ${S.mia}`); }
    else if (b.dataset.lado && S.rw) { CV().ponLado(S.to, S.rw.id, b.dataset.lado); S.k = ''; CV().toast(`Guardado en la ficha de ${S.to.n}: circuito de la ${S.rw.id} por la ${b.dataset.lado === 'D' ? 'derecha' : 'izquierda'}.`, 4000); }
    tic();
  });
}
function sitio() { if (!el || el.hidden) return; for (const k of ['left', 'right', 'top', 'bottom', 'transform', 'margin']) el.style.removeProperty(k); window.Carteles.sitio(el, 'llegada'); }
function tarjeta(s, d) {
  if (!el) monta(); const {to, rw, X, w, cs} = S, tapa = innerWidth < 900 && !!CV().cajon?.abierta, era = el.hidden; el.hidden = tapa; el.classList.toggle('pleg', !!S.pleg);
  pinta1('.llt', `${S.pleg && rw ? `Pista ${esc(rw.id)} · ` : ''}${esc(to.icao || to.n)}`); pinta1('.lld', `${n1(d)} NM`);
  const b = el.querySelector('.llple'), t = S.pleg ? 'Abrir la tarjeta de llegada' : 'Recoger la tarjeta de llegada'; if (b.title !== t) { b.title = t; b.setAttribute('aria-label', t); b.textContent = S.pleg ? '▴' : '▾'; }
  if (!S.pleg) {
    pinta1('.lldib', svg(s)); const L = [], C = CV().circuitoDe(to);
    if (rw) L.push(`<b class="llp">Pista ${esc(rw.id)}</b> <small>${S.mia ? 'elegida por ti' : calma(w) ? 'la más larga' : 'por el viento'}</small>`, `${queda(rw, s).replace(/^./, c => c.toUpperCase())}.`); else L.push('<b class="llp">Elige tú la pista</b>', 'Sin viento no propongo ninguna.');
    const x = rw && !calma(w) ? `${rw.cara >= 0 ? `${rw.cara} kt de cara` : `<b class="llojo">${-rw.cara} kt de cola</b>`}${rw.cruz ? `, ${Math.abs(rw.cruz)} de la ${rw.cruz > 0 ? 'derecha' : 'izquierda'}` : ''}` : '';
    L.push(w ? `${x || (w.vrb ? `Viento variable, ${w.kt} kt` : 'Viento en calma')}${w.g ? ` <b class="llojo">rachas de ${w.g}</b>` : ''} <small>(${esc(w.src || 'previsto')})</small>` : S.tW ? '<b class="llojo">Sin dato de viento</b>' : 'Buscando el viento…');
    if (X) { L.push(`${X.punto ? `Por el punto <b>${esc(X.punto.cod)}</b>${X.punto.nom && X.punto.nom.length < 12 ? ` (${esc(X.punto.nom)})` : ''}. ` : ''}${entra()}.`);
      if (X.modo !== 'recta') L.push(`Circuito por la ${elLado() === 'D' ? 'derecha' : 'izquierda'}, a ${mil(Math.round(X.Q.Hc / 50) * 50)} ft${C.altDato ? '' : ' <small>(la normal, sin dato)</small>'}`);
      if (X.k != null && X.k < 250) L.push('<b class="llojo">Encajonado: mira el relieve.</b>'); }
    pinta1('.lltx', L.map(t => `<p>${t}</p>`).join('') + '<p><small>Propuesta: manda la torre, lo que oigas y la ficha.</small></p>');
    const sin = rw && !sabido(); pinta1('.llbo', `${cs.length > 1 ? `<div role="group" aria-label="Pista">${cs.map(c => `<button type="button" data-pista="${esc(c.id)}" aria-pressed="${c.id === rw?.id}" title="Preparar la llegada por la pista ${esc(c.id)}">${esc(c.id)}</button>`).join('')}</div>` : ''}${sin ? `<p>Sentido del circuito de la ${esc(rw.id)}, <b>sin confirmar</b>. Si lo sabes:</p><div role="group" aria-label="Sentido del circuito"><button type="button" data-lado="I" title="Guardar en la ficha: circuito de la ${esc(rw.id)} por la izquierda">↺ izquierda</button><button type="button" data-lado="D" title="Guardar en la ficha: circuito de la ${esc(rw.id)} por la derecha">↻ derecha</button></div>` : ''}`);
  }
  if (era && !tapa) sitio();
}

// ---------- en el mapa: el circuito propuesto, a escala y en magenta ----------
// Con el Auto-Pilot del simulador ya en el circuito lo pinta gps.js: aquí se quita. El mapa del Vuelo lo copia (espejo.js)
function mapa(s) {
  const X = S?.X && !CV().simCircuito?.() ? S.X : null, sig = X ? `${S.k}|${X.Q.ver}` : ''; if (sig === sigC) return; sigC = sig; capa?.remove(); capa = null; if (!X) return;
  const ll = [X.punto ? [X.punto.lat, X.punto.lon] : [s.lat, s.lon], ...X.Q.wps.map(p => [p.lat, p.lon])], conf = X.modo === 'recta' || sabido(), o = {pane: 'gps', interactive: false, llegada: 1};
  capa = L.layerGroup([L.polyline(ll, {...o, color: '#fff', weight: 6, opacity: .8}), L.polyline(ll, {...o, color: MAG, weight: 3.5, dashArray: conf ? null : '8 6'}),
    ...(X.punto ? [L.circleMarker(ll[0], {...o, radius: 8, color: MAG, weight: 3.5, fillColor: '#fff', fillOpacity: 1})] : [])]).addTo(CV().map);
}
function quita() { if (!S && !capa) return; S = null; mapa(); if (el) el.hidden = true; }
function tic() {
  const s = CV().vueloEstado?.(), Q = llegando(s); if (!Q) return quita(); const {to, d} = Q;
  if (S?.to.id !== to.id) { if (!CV().pistas.cabeceras(to).length) return quita(); S = {to, t0: Date.now(), hechos: [], w: null, tW: 0, cs: []}; CV().log?.('llegada', `a ${n1(d)} NM de ${to.icao || to.id}`); }
  const yo = S; if (!yo.pide && Date.now() - yo.tW > (yo.w ? 60e3 : 5e3)) { yo.pide = true; viento(to, s, d).catch(e => { CV().log?.('llegada', `viento del campo: ${e.message}`, 2); return null; }).then(w => { yo.pide = false; yo.tW = Date.now(); yo.w = w || (yo.w && Date.now() - yo.tB < 1800e3 ? yo.w : null); if (w) yo.tB = Date.now(); if (S === yo) tic(); }); }
  const p = S.X?.punto; if (p) { const e = nm(s, p); prevP = prevP?.p === p ? {p, m: Math.min(prevP.m, e)} : {p, m: e}; if (e < 0.3 || prevP.m < 0.8 && e > prevP.m + 0.1) S.hechos.push(p); }
  if (S.tW || S.mia) calcula(s, d);
  // donde taparía los instrumentos (el simulador y la vista 3D, en un teléfono) sale recogida, con la pista y la distancia: se abre de un toque
  if (!S.tocada) S.pleg = enFinal(s) || !!S.pleg && d < 3 || innerWidth < 900 && !!document.querySelector('body[data-modo=sim], .simwin.solo-3d:not([hidden])'); else if (enFinal(s) && !S.fin) { S.pleg = true; } if (enFinal(s)) S.fin = true;      // (en final se recoge sola, una vez)
  tarjeta(s, d); mapa(s); if (!S.dicho && (S.X || S.tW && Date.now() - S.t0 > 12e3) && d > 1.5) di(s);
}
setInterval(() => { try { tic(); } catch (e) { if (!tic.mal) { tic.mal = true; CV().log?.('llegada', `la tarjeta ha fallado: ${e.stack || e.message}`, 2); CV().toast(`La tarjeta de llegada ha fallado y no sale: ${e.message}`, 8000, {ojo: 'llegada'}); } quita(); } }, 1000);
CV().llegada = {get on() { return on; }, pon(v) { on = !!v; localStorage.setItem(K, on ? '1' : '0'); tic(); }, OPS, get nm() { return cuando(); }, ponNm(v) { localStorage.setItem(KN, String(+v)); tic(); }, get estado() { return S; }, get el() { return el; }, tic,
  // la pista de la tarjeta, para el Auto-Pilot del simulador (gps.js)
  pista: a => on && S?.rw && S.to.id === a?.id ? S.rw : null};
}
