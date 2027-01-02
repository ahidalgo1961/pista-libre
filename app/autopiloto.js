{
// El panel del Auto-Pilot: los botones de un piloto automático de avioneta (los del modo «experto» del Dynon SkyView, con el aspecto de la app).
// Aquí solo se pinta y se pulsa; lo que hace cada modo está en gps.js (CV().mando.boton). Maverick pulsa los mismos botones
const CV = () => window.CV;
const B = [
  ['AP', 'AP', 'Conecta o desconecta el Auto-Pilot. Al conectarlo sin nada elegido, mantiene el alabeo y el régimen que lleve el avión'],
  ['HDG', 'HDG', 'Rumbo: pone la proa al rumbo elegido (el valor RUMBO)'],
  ['TRK', 'TRK', 'Derrota: vuela sobre el suelo en la dirección elegida, corrigiendo el viento'],
  ['ALT', 'ALT', 'Mantiene la altitud que lleva el avión al pulsarlo'],
  ['VS', 'VS', 'Sube o baja a un régimen constante, hasta la altitud elegida. Se ajusta con NOSE, de 100 en 100 ft/min'],
  ['UP', '▲', 'NOSE UP: morro arriba. Con VS, 100 ft/min más; con IAS, 1 nudo menos; con ALT, 10 ft más'],
  ['LEVEL', 'LEVEL', 'Nivela las alas y el morro ya, lleve lo que lleve. También conecta el Auto-Pilot'],
  ['FD', 'FD', 'Director de vuelo: con los mandos en la mano, unas barras te dicen cómo llevar el avión'],
  ['180', '180°', 'Media vuelta por la izquierda, manteniendo la altitud'],
  ['NAV', 'NAV', 'Sigue la línea de la ruta activa. Si estás lejos de ella, queda armado y la coge al llegar'],
  ['VNAV', 'VNAV', 'Lleva las altitudes de cada tramo de la ruta activa'],
  ['IAS', 'IAS', 'Sube o baja manteniendo la velocidad que lleva, hasta la altitud elegida'],
  ['DN', '▼', 'NOSE DN: morro abajo. Con VS, 100 ft/min menos; con IAS, 1 nudo más; con ALT, 10 ft menos'],
  ['ATERR', 'Aterriza', 'No es un modo del Auto-Pilot: pide la maniobra de circuito y toma en el destino de la ruta o en el campo más cercano. Otra pulsación la anula']
];
let el = null, sig = '';
const p3 = v => String(Math.round(v) || 360).padStart(3, '0'), es = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + es(Math.abs(v));
function crea() {
  el = document.createElement('div'); el.className = 'appan nodrag'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Auto-Pilot');
  el.innerHTML = `<div class="apl" title="Qué está haciendo el Auto-Pilot"><b class="aps">AP</b><span class="apt"></span></div><div class="apb">${B.map(([k, t, d]) => `<button type="button" data-b="${k}" title="${d}" aria-label="${d}">${t}</button>`).join('')}</div>`;
  el.addEventListener('click', e => {
    const k = e.target.closest('[data-b]')?.dataset.b; if (!k) return; CV().mando.boton(k === 'UP' && el.classList.contains('ga') ? 'GA' : k); sig = ''; pinta();
  });
}
// ---------- su ventana (v2.87: integrada, ya no flota ni se arrastra) ----------
// Minimizado, el Auto-Pilot es su botón de la barra de abajo, que enseña el modo vivo («HDG 110 · ALT 4.500»). Al tocarlo, la botonera sube pegada
// a él; se cierra con ✕ o tocando fuera. Sale sola cuando hace falta que decidas algo (motivo), con el botón que toca marcado, y al resolverlo se
// vuelve a cerrar. Si la cierras durante un aviso, ese aviso ya no la vuelve a sacar
let win = null, abierta = false, pedida = false, sola = false, callado = '', mot = null, hecho = 0, vsMal = 0, volaba = null;
const sale = () => !!win && !win.hidden && !win.classList.contains('oculto');
const cerrada = () => { win?.classList.remove('oculto'); abierta = false; sola = false; pedida = false; callado = mot?.k || ''; };
function creaWin() {
  win = document.createElement('div'); win.className = 'tpanel apwin'; win.hidden = true;
  win.innerHTML = `<div class="thead"><b class="ttl">Auto-Pilot</b><button type="button" class="appil" title="Cambiar quién vuela: tú con el Auto-Pilot, a mano, Maverick o el vuelo automático" aria-label="Cambiar quién vuela">Piloto</button><button type="button" class="tcerrar" title="Cerrar el panel (el Auto-Pilot sigue volando; el panel sale solo si hace falta que decidas algo)" aria-label="Cerrar el panel del Auto-Pilot">✕</button></div><div class="tbody nodrag"><p class="apq" role="status" hidden></p></div>`;
  document.body.append(win); crea(); win.querySelector('.tbody').append(el);
  win.querySelector('.appil').onclick = () => { cerrada(); pinta(); CV().aipilot?.abre(); };
  // tocar fuera la cierra (menos su propio botón de la barra, que ya la cierra él; los valores, que se usan a la vez; Maverick, los cursillos y los avisos)
  addEventListener('pointerdown', e => { if (!sale() || win.classList.contains('enemb') || win.contains(e.target) || e.target.closest?.('.v2dock [data-d="ap"], .v2dock [data-d="mandos"], .v2sbar .sm, .v2vals, .bugflechas, [data-bk], .mavboton, dialog[open], .cursillo, .curaro, .avisos, .toast')) return; cerrada(); CV().log?.('ap', 'panel: cerrado al tocar fuera'); pinta(); }, true);
  win.querySelector('.tcerrar').onclick = () => { cerrada(); pinta(); };
  win.addEventListener('click', e => { if (e.target.closest('[data-b]')) hecho = Date.now(); });
  new ResizeObserver(() => sitio()).observe(win);
}
// pegada a su botón de la barra de abajo: encima de él y de los valores, sin salirse de la pantalla
const hueco = () => CV().vista?.apSlot?.() || null;
function acopla() {      // en pantallas grandes, en su hueco fijo de la columna derecha (como el perfil: vista.js), sin flotar; si no, en <body>, pegada a su botón
  const h = hueco(), casa = h || document.body; if (win.parentNode !== casa) { casa.append(win); win.classList.toggle('enemb', !!h); for (const k of ['bottom', 'left', 'right', 'maxHeight', 'translate']) win.style[k] = ''; sig = ''; } return !!h;
}
function sitio() {
  if (!sale() || win.classList.contains('enemb')) return; const d = document.querySelector('.simwin .v2dock'), b = (d?.querySelector('[data-d="mandos"]:not([hidden])') || d?.querySelector('[data-d="ap"]'))?.getBoundingClientRect(), v = document.querySelector('.simwin .v2vals')?.getBoundingClientRect();
  const tope = Math.min(...[d?.getBoundingClientRect(), v].filter(r => r?.height).map(r => r.top), innerHeight - 8), w = win.offsetWidth;
  win.style.bottom = `${Math.max(8, Math.round(innerHeight - tope + 6))}px`; win.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, b?.width ? b.left : 8)))}px`; win.style.right = 'auto';
  win.style.maxHeight = `${Math.max(160, Math.round(tope - 14))}px`;
}
// qué tiene que decidir el piloto ahora mismo: {k, t (lo que se le dice), b (los botones que se marcan)} o null
const KM = (a, b) => CV().km(a, b) / 1.852;
function motivo(s, m, j) {
  if (s.red) return {k: 'red', t: 'La red de seguridad está subiendo para no chocar. Cuando pase el terreno, elige altitud.', b: ['ALT', 'LEVEL']};
  const aire = !s.suelo, manda = j === 'tu' && !!m.lat, R = CV().guia.ruta?.pts || [], act = CV().rutaActiva?.();
  if (!aire || j !== 'tu') { volaba = aire && j === 'tu' ? volaba : null; vsMal = 0; if (aire && j !== 'tu') volaba = 'otro'; return null; }
  if (CV().mando.fin) return {k: 'fin' + CV().mando.fin, t: 'Se ha acabado la ruta: mantiene rumbo y altitud. ¿Aterrizas o sigues a otro sitio?', b: ['ATERR', 'HDG', 'TRK']};
  if (!manda) { volaba ??= 'maniobra'; return null; }
  const te = CV().guia.perfil?.terrenoAviso?.(s, s.alt, Math.max(0, act ?? 0), (s.vs || 0) > 100);
  if (te) return {k: 'terreno', t: `Terreno delante${te.nm ? `, a ${te.nm.toFixed(0)} NM` : ''}: sube o da media vuelta.`, b: ['VS', 'UP', '180']};
  const fin = act != null && R.length > 1 && CV().elevDe(R.at(-1)) != null ? R.at(-1) : null, d = fin && KM(s, fin);
  if (fin && d < 8 && act >= R.length - 2 && !m.ater) return {k: `llega${fin.id}`, t: `Llegas a ${fin.icao || fin.n}: faltan ${Math.max(1, Math.round(d))} NM. El Auto-Pilot no aterriza si no se lo pides.`, b: ['ATERR']};
  // sube o baja sin que haya una altitud a la que parar
  const mal = m.ap && m.ver === 'VS' && Math.abs(m.vs) >= 100 && !m.altA; vsMal = mal ? vsMal || Date.now() : 0;
  if (vsMal && Date.now() - vsMal > 8000) return {k: `vs${Math.sign(m.vs)}`, t: `${m.vs > 0 ? 'Sube' : 'Baja'} sin parar: la altitud elegida, ${es(m.altB)} ft, queda al otro lado.`, b: ['ALT', 'LEVEL']};
  // te acaba de quedar el avión (despegue hecho, Maverick o el Vuelo automático fuera) y no hay nada que lo lleve a un sitio
  if (volaba) { if (volaba.t) { if (hecho > volaba.t || m.lat === 'NAV' || m.navA || Date.now() - volaba.t > 25e3) volaba = null; } else volaba = m.ap && m.lat !== 'NAV' && !m.navA ? {t: Date.now(), k: volaba} : null; }
  if (volaba?.t) return {k: 'tuyo' + volaba.t, t: 'Mandas tú: elige a dónde va, con rumbo, derrota o la ruta.', b: act != null ? ['NAV', 'HDG', 'ALT'] : ['HDG', 'TRK', 'ALT']};
  return null;
}
// el modo vivo, corto, para el botón de la barra: «HDG 110 · ALT 4.500» (o lo que esté haciendo, si no es el Auto-Pilot)
let res = '';
function resumen(s, m, j, man) {
  if (s.red) return 'RED'; if (j === 'auto' || !(m.ap || m.fd || m.mano)) return '';
  const lat = {ROLL: 'ROLL', HDG: `HDG ${p3(m.dir)}`, TRK: `TRK ${p3(m.dir)}`, NAV: 'NAV'}[m.lat], ve = {ALT: `ALT ${es(m.alt)}`, VS: `VS ${sg(m.vs)}`, IAS: 'IAS', VNAV: 'VNAV'}[m.ver];
  return [lat, ve].filter(Boolean).join(' · ');
}
function pinta() {
  const M = CV()?.mando, s = document.querySelector('.simwin:not(.real):not([hidden])') ? CV().simEstado?.() : null;
  if (!s || !CV().modos || document.body.dataset.modo !== 'sim') { if (win) win.hidden = true; mot = null; res = ''; return; }
  if (!win) creaWin(); if (win.classList.contains('oculto')) cerrada();       // (la han ocultado con su ✕ o desde la lista de ventanas)
  const m0 = M.modos || {}, j0 = s.jefe, man0 = CV().aipilot?.modo === 'man';
  const q = motivo(s, m0, j0 === 'tu' && man0 ? 'man' : j0); if (q?.k !== mot?.k) { if (q) { callado = ''; CV().log?.('ap', `panel: ${q.t}`); } mot = q; }
  // le toca estar: con el Auto-Pilot en tus manos, o a mano con el FD puesto
  if (!man0) pedida = false; const chica = innerWidth < 700 || innerHeight < 500;      // (a mano en el teléfono no caben los mandos y el panel: el panel, con su botón)
  const toca = j0 === 'tu' && (!man0 || m0.fd && (pedida || !chica)) || !!s.red, llama = !!mot && callado !== mot.k;
  if (toca && !abierta && llama && !sola) { sola = true; navigator.vibrate?.(40); }
  if (sola && !llama && Date.now() - hecho > 5000) sola = false;
  const emb = acopla(), elige = chica && !!document.querySelector('.pilotwin:not([hidden]):not(.min):not(.oculto)'), ver1 = toca && !elige && (abierta || !!sola || emb),      // (en el teléfono, no tapa la ventana «Piloto»)
     era = win.hidden; res = resumen(s, m0, j0, man0); win.hidden = !ver1; if (era !== !ver1) { sig = ''; document.dispatchEvent(new Event('mandos')); } if (!ver1) return;
  const pq = win.querySelector('.apq'), tx = mot?.t || ''; if (pq.textContent !== tx) pq.textContent = tx; pq.hidden = !tx; win.classList.toggle('pide', !!tx);
  for (const b of el.querySelectorAll('[data-b]')) b.classList.toggle('toca', !!mot?.b.includes(b.dataset.b));
  sitio();
  const m = m0, j = j0, man = man0;
  const lat = {ROLL: m.bank ? `ROLL ${Math.abs(m.bank)}° ${m.bank > 0 ? 'D' : 'I'}` : 'ROLL', HDG: `HDG ${p3(m.dir)}`, TRK: `TRK ${p3(m.dir)}`, NAV: 'NAV'}[m.lat], ve = {ALT: `ALT ${es(m.alt)}`, VS: `VS ${sg(m.vs)}`, IAS: `IAS ${CV().uv.txt(CV().simBugs().gs)}`, VNAV: 'VNAV'}[m.ver];
  const act = m.ap || m.fd || m.mano, arm = [m.navA && 'NAV', m.altA && `ALT ${es(m.altB)}`].filter(Boolean);
  const t = s.red ? 'RED DE SEGURIDAD: subiendo' : j === 'auto' ? `Vuelo automático${m.circ ? ' · circuito' : ''}` : act ? `${m.mano ? 'A mano · ' : ''}${lat} · ${ve}${arm.length ? ` <em>armado ${arm.join(', ')}</em>` : ''}` : m.txt || (man ? 'Vuelas a mano' : 'desconectado');
  const k = JSON.stringify([m, t, j, man, s.suelo]); el.hidden = false; if (k === sig) return; sig = k;
  el.classList.toggle('brilla', !!m.brilla); el.classList.toggle('ga', !!m.circ); el.classList.toggle('red', !!s.red);
  const a = el.querySelector('.aps'), et = j === 'auto' ? 'AUTO' : m.ap ? 'AP' : m.fd ? 'FD' : j === 'ia' ? 'AI' : 'AP'; a.textContent = et; a.className = `aps ${j === 'auto' || m.ap ? 'on' : m.fd ? 'fd' : ''}`;
  el.querySelector('.apt').innerHTML = t; 
  const on = {AP: m.ap, FD: m.fd, HDG: m.lat === 'HDG', TRK: m.lat === 'TRK', NAV: m.lat === 'NAV', ALT: m.ver === 'ALT', VS: m.ver === 'VS', IAS: m.ver === 'IAS', VNAV: m.ver === 'VNAV', LEVEL: m.lat === 'ROLL' && !m.bank && m.ver === 'VS' && !m.vs, ATERR: m.ater};
  for (const b of el.querySelectorAll('[data-b]')) { const q = b.dataset.b, v = !!on[q] && (act || q === 'ATERR'); b.classList.toggle('on', v); b.classList.toggle('arm', q === 'NAV' && !!m.navA || q === 'ALT' && !!m.altA); if (!/^(180|UP|DN|LEVEL)$/.test(q)) b.setAttribute('aria-pressed', String(v)); b.disabled = !!s.suelo; }
  const up = el.querySelector('[data-b=UP]'), g = m.circ ? 'GA' : '▲'; if (up.textContent !== g) { up.textContent = g; up.title = g === 'GA' ? 'GA: motor y al aire, y otra vuelta al circuito' : B[5][2]; up.setAttribute('aria-label', up.title); }
}
setInterval(pinta, 400); for (const v of ['resize', 'orientationchange']) addEventListener(v, () => setTimeout(sitio, 80)); document.addEventListener('v2solo', () => setTimeout(sitio, 60));
CV().panelAP = {get vista() { return sale(); }, get resumen() { return res; }, alterna() { if (win?.classList.contains('enemb')) { win.classList.remove('llama'); void win.offsetWidth; win.classList.add('llama'); return; } if (sale()) { cerrada(); CV().log?.('ap', 'panel: cerrado con su botón'); pinta(); } else CV().panelAP.muestra(); }, get falta() { const s = CV().simEstado?.(); return !!s && s.jefe === 'tu' && (CV().aipilot?.modo === 'tu' || !!CV().mando.modos?.fd) && !sale(); }, get motivo() { return mot; },
  muestra() { win?.classList.remove('oculto'); abierta = pedida = true; sola = false; callado = ''; pinta(); requestAnimationFrame(sitio); }};
document.addEventListener('aipilot', () => setTimeout(pinta, 0));
}
