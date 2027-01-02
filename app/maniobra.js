{
// Qué está enseñando la senda: la ruta, o la maniobra que se hace en vez de seguirla (lo pidió Agustín, 28/12/2026: en el 3D, los rectángulos del circuito eran iguales que los de la ruta, y con el
// Auto-Pilot en TRK señalaban al punto siguiente aunque el avión fuera a otro lado). La ruta va siempre en naranja; la maniobra, en magenta: en el 3D (vista.js), en el mapa (aquí y el circuito, gps.js) y
// en el rótulo de la vista 3D y del perfil. La maniobra es una capa encima de la ruta activa: no ocupa ninguno de los dos huecos de rutas ni cambia la ruta.
//   CV().maniobra() → {k, t, dR, pts?, fase?} o null si no se vuela nada:
//   k: 'ruta' · 'circ' (circuito) · 'rumbo' (HDG, TRK o alas niveladas) · 'coge' (interceptando la línea) · 'punto' (un punto de entrada o de salida) · 'lejos' (a más de 1 NM de la línea: derecho al punto)
//   t: el rótulo · dR: a cuántas millas está la línea de la ruta · pts: con 'rumbo', por dónde se va, [{lat, lon, alt, d, th}] · fase: a qué distancia va el primer rectángulo
const CV = () => window.CV, MAG = '#d6007e', R = Math.PI / 180, G = 9.80665, n360 = x => (x % 360 + 360) % 360, dif = (a, b) => (a - b + 540) % 360 - 180, h3 = v => String(Math.round(v) % 360 || 360).padStart(3, '0') + '°', n1 = v => v.toFixed(1).replace('.', ',');
const FASE = {costado: 'viento cruzado'}, nm = (a, b) => CV().km(a, b) / 1.852, LARGO = 14, CADA = 0.4;
// a cuánto está la línea de la ruta, desde el tramo que se sigue
function aLaRuta(s) {
  const P = CV().guia.perfil?.ruta?.(); if (!P || P.s.length < 2 || s.leg == null) return null; const d0 = P.wp[Math.max(0, Math.min(s.leg, P.wp.length - 1))] ?? 0, c = Math.cos(s.lat * R); let m = Infinity;
  for (const p of P.s) if (p.d >= d0 - 0.01) m = Math.min(m, (p.lat - s.lat) ** 2 + ((p.lon - s.lon) * c) ** 2); return Math.sqrt(m) * 60;
}
// por dónde va a ir el avión con lo que tiene puesto el Auto-Pilot: el viraje hasta su rumbo (3°/s), y recto; y la altitud a la que va
function camino(s, P) {
  const T = [], w = s.w, wu = w ? -w.kt * Math.sin(w.dir * R) : 0, wv = w ? -w.kt * Math.cos(w.dir * R) : 0, v = Math.max(30, s.tas || s.gs || 60), c = Math.cos(s.lat * R), dt = 1, vira = P.lat === 'ROLL' && Math.abs(P.bank) >= 0.5;
  const meta = P.lat === 'HDG' ? P.dir : P.lat === 'TRK' ? n360(P.dir + (w ? Math.asin(Math.max(-1, Math.min(1, w.kt * Math.sin((w.dir - P.dir) * R) / v))) / R : 0)) : s.hdg;
  const giro = vira ? G * Math.tan(P.bank * R) / (v * 0.514444) / R : 0; let h = s.hdg, lat = s.lat, lon = s.lon, alt = s.alt, d = 0, dado = 0, izq = P.g180 != null && Math.abs(dif(P.g180, h)) > 90;
  for (let t = 0; t <= 1500 && d < LARGO; t += dt) {
    const gu = v * Math.sin(h * R) + wu, gv = v * Math.cos(h * R) + wv, gs = Math.hypot(gu, gv); T.push({lat, lon, alt, d, th: Math.atan2(gu, gv)}); if (vira && dado > 360) break;
    if (vira) { h = n360(h + giro * dt); dado += Math.abs(giro * dt); } else { const q = dif(meta, h); if (izq && Math.abs(q) < 90) izq = false; h = n360(h + (izq ? -3 * dt : Math.max(-3 * dt, Math.min(3 * dt, q)))); }
    const obj = P.ver === 'ALT' ? P.alt : P.ver === 'VNAV' ? s.altSel : P.altA ? P.altB : null, vs = P.ver === 'VS' ? P.vs : P.ver === 'IAS' ? s.vs || 0 : obj == null ? 0 : Math.max(-700, Math.min(700, (obj - alt) * 5)), a1 = alt + vs * dt / 60;
    alt = Math.max(0, obj != null && P.ver !== 'ALT' && P.ver !== 'VNAV' && (obj - alt) * (obj - a1) <= 0 ? obj : a1); lat += gv * dt / 3600 / 60; lon += gu * dt / 3600 / 60 / c; d += gs * dt / 3600;
  }
  return T;
}
// los rectángulos se quedan quietos en el cielo mientras no cambie nada: el camino solo se rehace si se toca el Auto-Pilot, si el avión se aparta de él o si se está acabando
let C = null;
function rumbo(s, P) {
  const k = [P.lat, P.lat === 'ROLL' ? Math.round(P.bank) : Math.round(P.dir), P.ver, P.altB, P.ver === 'ALT' ? P.alt : '', P.ver === 'VS' ? P.vs : '', s.w ? `${Math.round(s.w.dir / 10)}/${Math.round(s.w.kt / 3)}` : ''].join('|'), c = Math.cos(s.lat * R); let fase = CADA;
  if (C?.k === k) {
    let i = 0, m = Infinity; C.pts.forEach((p, j) => { if (p.d > C.va + 1.5) return; const q = (p.lat - s.lat) ** 2 + ((p.lon - s.lon) * c) ** 2; if (p.d >= C.va - 0.3 && q < m) { m = q; i = j; } }); const p = C.pts[i], queda = C.pts.at(-1).d - p.d;
    if (Math.sqrt(m) * 60 < 0.12 && Math.abs(p.alt - s.alt) < 150 && (queda > 5 || C.pts.at(-1).d < LARGO - 1 && queda > 0.3)) { C.va = p.d; return C; }
    if (Math.sqrt(m) * 60 < 0.12) fase = CADA - ((p.d - C.fase) % CADA + CADA) % CADA;      // (el que sigue, donde estaba el del anterior)
  }
  return C = {k, pts: camino(s, P), va: 0, fase};
}
let ult = null, tUlt = 0;
function mira() {
  const s = CV().vueloEstado?.(); if (!s || !Number.isFinite(s.lat)) { C = null; return null; } const Q = CV().simCircuito?.(); if (Q) { C = null; return {k: 'circ', t: `Circuito · ${FASE[Q.fase] || Q.fase}`, dR: null}; }
  const hay = s.leg != null && (CV().guia.ruta?.pts?.length || 0) > 1, dR = hay ? aLaRuta(s) : null, P = s.panel, lejos = dR != null && dR > 0.2 ? ` · ruta a ${n1(dR)} NM` : '';
  if (!s.suelo && P?.lat && P.lat !== 'NAV' && (P.ap || P.fd || P.mano)) { const q = rumbo(s, P); return {k: 'rumbo', t: `${P.lat !== 'ROLL' ? `${P.lat} ${h3(P.dir)}` : Math.abs(P.bank) < 0.5 ? 'Alas niveladas' : `Virando a la ${P.bank > 0 ? 'derecha' : 'izquierda'}`}${lejos}`, dR, pts: q.pts, va: q.va, fase: q.fase, nav: hay && !P.navA, armado: !!P.navA}; }
  C = null; if (s.punto) return {k: 'punto', t: `Hacia ${s.punto}`, dR}; if (!hay) return null; if (s.suelo) return {k: 'ruta', t: 'Ruta', dR};
  const to = CV().guia.ruta.pts[Math.max(0, s.leg + 1)], nom = to ? CV().guia.ruta.rotulo?.(Math.max(0, s.leg + 1), 16).replace(/^\d+\s*/, '') || '' : '';
  if (CV().rutaCtl?.int && dR > 0.15) return {k: 'coge', t: `Cogiendo la ruta · a ${n1(dR)} NM`, dR}; if (dR > 1) return {k: 'lejos', t: `Hacia ${nom} · ruta a ${n1(dR)} NM`, dR};
  return CV().guia.ruta.esDirecta ? {k: 'ruta', t: `Directo a ${nom}`, dR} : {k: 'ruta', t: 'Ruta', dR};
}
CV().maniobra = () => { const y = Date.now(); if (y - tUlt > 200) { tUlt = y; ult = mira(); } return ult; };

// ---------- en el mapa: la línea magenta de hacia dónde vas (la del circuito la pinta gps.js) ----------
let linea = null, puesto = '';
function mapa() {
  // (la maniobra se guarda 0,2 s: si en ese hueco se cierra el simulador, ya no hay avión del que salga la línea. #54)
  const s = CV().vueloEstado?.(), M = CV().maniobra(), v = s && M?.k === 'rumbo' ? M.pts.filter((p, i, A) => p.d >= M.va && (i % 8 === 0 || i === A.length - 1)) : null, sig = v ? `${M.pts.length}|${C?.k}|${M.va.toFixed(1)}|${M.fase}` : ''; if (sig === puesto) return; puesto = sig;
  if (!v?.length) { linea?.remove(); linea = null; return; } const ll = [[s.lat, s.lon], ...v.map(p => [p.lat, p.lon])];
  linea ? linea.setLatLngs(ll) : linea = L.polyline(ll, {pane: 'gps', color: MAG, weight: 3, dashArray: '6 5', interactive: false, className: 'manline'}).addTo(CV().map);
}
// ---------- el rótulo de la vista 3D ----------
function rotulo() {
  const box = CV().vista?.el?.querySelector('.svbox'); if (!box?.offsetHeight) return; let e = box.querySelector('.svque'); const M = CV().maniobra();
  if (!e) { e = Object.assign(document.createElement('div'), {className: 'svque nodrag', hidden: true}); e.innerHTML = '<i aria-hidden="true"></i><span role="status"></span><button type="button" title="Volver a seguir la ruta: arma NAV, y el Auto-Pilot la coge al llegar a su línea" hidden>A la ruta</button>'; box.append(e); e.querySelector('button').onclick = x => { x.stopPropagation(); CV().mando.boton('NAV'); tUlt = 0; rotulo(); }; }
  e.hidden = !M; if (!M) return;
  // justo encima de los relojes, si van al pie de la vista
  { const B = box.getBoundingClientRect(), o = box.querySelector('.svover'), q = o?.firstElementChild?.getBoundingClientRect(), y = q?.height && q.height < B.height * .45 && q.top > B.top + B.height * .5 ? Math.round(B.bottom - q.top + 6) : 8, v = `${y}px`; if (e.style.bottom !== v) e.style.bottom = v; }
  const t = M.t + (M.armado ? ' · NAV armado' : ''), z = e.querySelector('span'), b = e.querySelector('button'); if (z.textContent !== t) z.textContent = t; e.classList.toggle('man', M.k !== 'ruta'); b.hidden = !(M.k === 'rumbo' && M.nav);
  e.title = M.k === 'ruta' ? 'Los rectángulos naranjas son tu ruta activa' : 'Los rectángulos magenta son lo que está haciendo el avión ahora. Los naranjas, más apagados, tu ruta, que sigue donde estaba';
}
setInterval(() => { if (document.hidden) return; mapa(); rotulo(); }, 300);
}
