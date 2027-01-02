{
// Con una sola ventana a pantalla completa (modos.js, «solo»), lo básico de las otras dos en las esquinas de abajo: la ruta y tu avión, sin marco
// ni fondo. Son dibujos propios y ligeros (no otro mapa ni otra vista 3D). Al tocar uno, se pasa a esa ventana.
// · Planta: la ruta entera, siempre con el norte arriba. · Perfil: la ruta entera de lado, con el relieve. · 3D: lo que tienes delante.
const CV = () => window.CV, rad = d => d * Math.PI / 180, W = 160, H = 104, MAG = '#ff5a00', HECHO = '#ffc9a8', LEJOS = 25;
const OTRAS = {'3d': ['planta', 'perfil'], planta: ['3d', 'perfil'], perfil: ['3d', 'planta']}, NOM = {'3d': 'la vista 3D', planta: 'el mapa', perfil: 'el perfil vertical'};
const f1 = v => v.toFixed(1), linea = l => l.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ');
// cada trazo, con su halo blanco: se tiene que ver igual sobre el cielo, la tierra o el mapa
const trazo = (l, c, g, x = '') => l.length < 2 ? '' : `<polyline points="${linea(l)}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="${g + 3}" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${linea(l)}" fill="none" stroke="${c}" stroke-width="${g}" stroke-linejoin="round" stroke-linecap="round"${x}/>`;
const punto = (x, y, r = 3, c = MAG) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${c}" stroke="#fff" stroke-width="1.5"/>`;
const estado = () => { const s = CV().simSuave?.() || CV().vueloEstado?.(); return s?.lat != null ? s : null; };
const tramo = () => CV().rutaActiva?.();       // el tramo activo, o null
const enRuta = s => tramo() != null || !!s?.punto || !!s?.guia;       // una ruta cargada pero sin activar no se dibuja: parecería que la vas siguiendo

function planta(s) {
  const P = CV().guia.ruta?.pts || []; if (P.length < 2 || !enRuta(s)) return '';
  const k = Math.cos(rad(P[0].lat)), xy = p => [p.lon * k, -p.lat], T = [...P, ...(s ? [s] : [])].map(xy), x0 = Math.min(...T.map(p => p[0])), x1 = Math.max(...T.map(p => p[0])), y0 = Math.min(...T.map(p => p[1])), y1 = Math.max(...T.map(p => p[1]));
  const m = 16, e = Math.min((W - 2 * m) / Math.max(1e-6, x1 - x0), (H - 2 * m) / Math.max(1e-6, y1 - y0)), a = p => { const [x, y] = xy(p); return [W / 2 + (x - (x0 + x1) / 2) * e, H / 2 + (y - (y0 + y1) / 2) * e]; };
  // lo ya volado, en claro; lo que queda, en fuerte, y más grueso el tramo en el que vas. El corte, a la altura del avión
  const i = tramo(), Q = P.map(a); let hecho = [], queda = Q, act = [];
  if (i != null && i >= 0 && Q[i + 1]) { const [A, Z] = [Q[i], Q[i + 1]], q = s ? a(s) : A, dx = Z[0] - A[0], dy = Z[1] - A[1], f = Math.max(0, Math.min(1, ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / (dx * dx + dy * dy || 1))), c = [A[0] + dx * f, A[1] + dy * f]; hecho = [...Q.slice(0, i + 1), c]; queda = [c, ...Q.slice(i + 1)]; act = [c, Z]; }
  return trazo(hecho, HECHO, 2.5) + trazo(queda, MAG, 2.5) + trazo(act, MAG, 4.5) + Q.map((p, k) => punto(...p, 3, i != null && k <= i ? HECHO : MAG)).join('') + (s ? avion(a(s), s.trk ?? s.hdg ?? 0) : '');
}
const avion = ([x, y], g) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(g)})">${CV().iconos.ligero(CV().iconos.de(CV().aeronaves?.actual?.nombre), CV().iconos.MIO, 28).replace('<svg ', '<svg x="-14" y="-14" ')}</g>`;

function perfil(s) {
  const P = CV().guia.perfil?.ruta?.(); if (!P?.s?.length || !enRuta(s)) return '';
  // dónde vas de la ruta: el punto más cercano, sin mirar los tramos que ya has pasado
  let d = null; if (s) { const d0 = P.wp?.[Math.max(0, tramo() ?? 0)] ?? 0, k = Math.cos(rad(s.lat)); let b = Infinity; for (const p of P.s) { if (p.d < d0) continue; const q = (p.lat - s.lat) ** 2 + ((p.lon - s.lon) * k) ** 2; if (q < b) { b = q; d = p.d; } } }
  const L = P.s.filter(p => p.t != null), lo = Math.min(...L.map(p => p.t)), hi = Math.max(...P.s.map(p => Math.max(p.alt, p.t ?? 0)), s?.alt ?? 0), h = Math.max(1500, hi - lo), x = v => 14 + v / Math.max(0.1, P.D) * (W - 28), y = v => H - 10 - (v - lo) / h * (H - 32);
  // como en la planta: en claro lo ya volado y en fuerte lo que queda
  const corte = () => { const S = P.s, xy = p => [x(p.d), y(p.alt)], j = d == null || tramo() == null ? 0 : Math.max(0, S.findIndex(p => p.d >= d)); return trazo(S.slice(0, j + 1).map(xy), HECHO, 3) + trazo(S.slice(j).map(xy), MAG, 3); };
  return trazo(L.map(p => [x(p.d), y(p.t)]), '#7a5f3c', 2.5) + corte() + (d == null || s.alt == null ? '' : CV().perfil.avion(x(d), y(s.alt), 0.95));
}

function vista(s) {
  if (!s) return ''; const CX = 70;      // el centro, entre las dos cintas
  const fx = W / 2 / Math.tan(rad(32)), rumbo = rad(s.hdg ?? s.trk ?? 0), cab = s.cabe != null ? rad(s.cabe) : s.tas > 5 ? Math.atan2(s.vs || 0, s.tas * 101.27) : 0, bal = s.alab != null ? rad(s.alab) : s.tas > 5 ? Math.atan(s.tas * 0.51444 * rad(s.rot || 0) / 9.81) : 0, cy = H * 0.52, cb = Math.cos(-bal), sb = Math.sin(-bal), k = Math.cos(rad(s.lat));
  // de «delante, derecha, arriba» (NM) a la pantalla, con el cabeceo y el alabeo
  const cam = (a, b, c) => { const z = a * Math.cos(cab) + c * Math.sin(cab), v = c * Math.cos(cab) - a * Math.sin(cab); if (z < 0.02) return null; const X = b / z * fx, Y = -v / z * fx; return [CX + X * cb - Y * sb, cy + X * sb + Y * cb]; };
  const rel = p => { const n = (p.lat - s.lat) * 60, e = (p.lon - s.lon) * 60 * k; return [n * Math.cos(rumbo) + e * Math.sin(rumbo), e * Math.cos(rumbo) - n * Math.sin(rumbo), ((p.alt ?? s.alt) - s.alt) / 6076.12]; };
  const hz = [cam(50, -60, 0), cam(50, 60, 0)]; let g = trazo(hz, '#33506e', 2);
  const P = CV().guia.perfil?.ruta?.();
  if (P?.s?.length && enRuta(s)) {
    const i0 = Math.max(0, tramo() ?? 0), R = P.s.filter(p => p.leg >= i0).map(rel), V = [];
    // los recuadros de la senda, cada vez más lejos, y la línea que los une
    let toca = 0.35, t = []; const tr = [];
    for (let i = 1; i < R.length; i++) {
      const A = R[i - 1], Z = R[i], l = Math.hypot(Z[0] - A[0], Z[1] - A[1]), n = Math.max(1, Math.ceil(l / 0.1));
      for (let j = 0; j <= n; j++) { const f = j / n, q = A.map((v, m) => v + (Z[m] - v) * f), D = Math.hypot(q[0], q[1]); if (q[0] < 0.12 || D > LEJOS) { if (t.length > 1) tr.push(t); t = []; continue; } const c = cam(...q); if (c) t.push(c);
        if (D >= toca) { const u = l ? [(Z[1] - A[1]) / l, (Z[0] - A[0]) / l] : [0, 1], e = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([w, h]) => cam(q[0] - u[0] * w * 0.09, q[1] + u[1] * w * 0.09, q[2] + h * 0.035)); if (e.every(Boolean)) V.push(e); toca = D * 1.8; } }
      if (R[i][0] > 0 && Math.hypot(R[i][0], R[i][1]) > LEJOS) break;
    }
    if (t.length > 1) tr.push(t);
    g += tr.map(l => trazo(l, MAG, 2)).join('') + V.slice(0, 7).reverse().map(l => trazo(l, MAG, 1.6)).join('');
  }
  // tu avión: el símbolo amarillo de los horizontes artificiales
  const av = [[[CX - 25, cy], [CX - 12, cy], [CX - 7, cy + 6]], [[CX + 25, cy], [CX + 12, cy], [CX + 7, cy + 6]]].map(linea);
  // los números, los mismos que en la ventana grande: velocidad a la izquierda, altitud y variómetro a la derecha y rumbo arriba
  const U = CV().uv, real = !!s.real, kt = real ? s.pito ? s.ias : s.gs ?? s.tas : s.ias ?? s.tas, alt = real ? s.ind ?? s.alt : CV().relojes?.marca?.(s.alt) ?? s.alt, fm = v => (Math.round(v / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'}), n3 = h => String(Math.round((h % 360 + 360) % 360) || 360).padStart(3, '0');
  const tx = (x, y, t, z = 13, a = 'middle', c = '#fff') => `<text x="${x}" y="${f1(y)}" font-size="${z}" font-weight="800" text-anchor="${a}" fill="${c}" font-family="Inter,system-ui,sans-serif" style="font-variant-numeric:tabular-nums">${t}</text>`;
  // una cinta: rayas que corren con el valor y, en medio, el número
  const cinta = (x, w, v, paso, px, t, dcha) => { let r = `<rect x="${x}" y="17" width="${w}" height="${H - 17}" rx="5" fill="#0b1526" fill-opacity=".72"/>`; for (let q = Math.ceil((v - 40 / px) / paso) * paso; q <= v + 40 / px; q += paso) { const y = cy - (q - v) * px; if (y > 20 && y < H - 3) r += `<line x1="${dcha ? x + 2 : x + w - 2}" x2="${dcha ? x + 8 : x + w - 8}" y1="${f1(y)}" y2="${f1(y)}" stroke="#fff" stroke-width="1.4"/>`; } return `${r}<rect x="${x - 1}" y="${f1(cy - 9)}" width="${w + 2}" height="18" rx="4" fill="#000" stroke="#fff" stroke-width="1"/>${tx(x + w / 2, cy + 4.6, t)}`; };
  let num = kt == null ? '' : cinta(1, 32, kt * U.f, 10, 1, U.v(kt)); if (alt != null) num += cinta(107, 43, alt, 100, 0.1, fm(alt), true);
  if (s.vs != null) { const vs = Math.max(-1500, Math.min(1500, s.vs)), h = Math.abs(vs) / 1500 * 40, sube = vs > 0; num += `<rect x="152" y="17" width="7" height="${H - 17}" rx="3" fill="#0b1526" fill-opacity=".72"/><line x1="152" x2="159" y1="${f1(cy)}" y2="${f1(cy)}" stroke="#fff"/>`; if (h > 1) num += `<rect x="153" y="${f1(sube ? cy - h : cy)}" width="5" height="${f1(h)}" rx="1.5" fill="${sube ? '#4ade80' : '#fdb40c'}"/>`; if (Math.abs(s.vs) >= 50) num += tx(128.5, sube ? 29 : H - 5, `${sube ? '+' : '−'}${fm(Math.abs(s.vs))}`, 11.5, 'middle', sube ? '#86efac' : '#fcd34d'); }
  const hd = real && !s.proa ? s.trk : s.hdg; if (hd != null) num += `<rect x="${CX - 19}" y="0" width="38" height="16" rx="4" fill="#000" stroke="#fff" stroke-width="1"/>${tx(CX, 12.4, `${n3(hd)}°`)}`;
  return `<defs><clipPath id="esqc"><rect x="34" y="17" width="72" height="${H - 17}"/></clipPath></defs><g clip-path="url(#esqc)">${g}</g>${av.map(l => `<polyline points="${l}" fill="none" stroke="#1a1400" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${l}" fill="none" stroke="#fdb40c" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}<circle cx="${CX}" cy="${f1(cy)}" r="2.6" fill="#fdb40c" stroke="#1a1400" stroke-width="1.2"/>${num}`;
}
const DIB = {'3d': vista, planta, perfil};

let cual = null, reloj = 0, L = null, elige = null;
// Con la pantalla digital, uno a cada lado de la rosa de los vientos y lo más abajo que quepan, sin tapar ningún número, mando ni botón (#114, Agustín, 01/01/2027). Los dos del mismo tamaño y a la misma
// altura: el mayor tamaño que entre en los dos lados. Si al lado de la rosa no caben (con el teléfono tumbado), por encima. Solo se buscan otra vez si cambia algo de sitio
const OCUPA = '.ptape, .pselbox, .pbarobox, .p-vsv, .p-vssel, .p-hdgselb, .p-tramo, .p-pie text.pinfo, .psobre > *, .mnclas, .svzm button, .svatr, .svque, .v2amp', HUECO = 5, MIN = 68;
const choca = (r, O) => O.some(o => r[0] < o[2] + HUECO && r[2] > o[0] - HUECO && r[1] < o[3] + HUECO && r[3] > o[1] - HUECO);
function aLosLados(c, b, R) {
  const caja = r => [r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top], O = [...c.querySelectorAll(OCUPA)].map(e => e.getBoundingClientRect()).filter(r => r.width > 2 && r.height > 2).map(caja), ro = caja(R); O.push(ro);
  const k = [b.width, b.height, ...ro].map(v => Math.round(v / 3)).join(), pon = S => { L._s = S; L.forEach((e, i) => { e.style.right = 'auto'; e.style.left = `${S.x[i]}px`; e.style.width = `${S.w}px`; e.style.bottom = `${Math.round(b.height - S.y - S.w * H / W)}px`; }); return true; };
  if (L._s?.k === k && ![0, 1].some(i => choca([L._s.x[i], L._s.y, L._s.x[i] + L._s.w, L._s.y + L._s.w * H / W], O))) return true;
  if (L._no === k + O.length) return false;
  for (const techo of [ro[1], b.height * 0.45]) for (let w = Math.min(190, Math.round(b.width * 0.42)); w >= MIN; w -= 3) { const h = w * H / W;
    for (let y = b.height - h - 4; y >= techo; y -= 3) { const x = [null, null];
      for (let d = HUECO; x[0] == null && ro[0] - d - w >= 4; d += 5) if (!choca([ro[0] - d - w, y, ro[0] - d, y + h], O)) x[0] = Math.round(ro[0] - d - w);
      if (x[0] != null) for (let d = HUECO; x[1] == null && ro[2] + d + w <= b.width - 4; d += 5) if (!choca([ro[2] + d, y, ro[2] + d + w, y + h], O)) x[1] = Math.round(ro[2] + d);
      if (x[0] != null && x[1] != null) return pon({k, x, y: Math.round(y), w}); } }
  L._no = k + O.length; return false;
}
// de pie, los botones del zoom estaban justo a la derecha de la rosa: pasan al hueco de la izquierda, encima del motor y los mandos
function zoom3d(c, b, R) {
  const z = c.querySelector('.svzm'); if (!z) return; const va = !!R && b.height > b.width && !document.body.classList.contains('ancho'); if (!va) { if (z._l) { z._l = null; z.style.left = z.style.right = z.style.bottom = ''; } return; }
  const t = Math.min(R.top, ...[...c.querySelectorAll('.psobre > *')].map(e => e.getBoundingClientRect()).filter(r => r.height > 4).map(r => r.top)), y = Math.round(b.bottom - t + 12); if (z._l !== y) { z._l = y; z.style.left = '8px'; z.style.right = 'auto'; z.style.bottom = `${y}px`; }
}
function coloca(c) {
  // por encima de lo que haya abajo en esa ventana: los relojes en 3D, los botones en el perfil y la escala en el mapa
  const b = c.getBoundingClientRect(), t = s => { const r = c.querySelector(s)?.getBoundingClientRect(); return r?.height && r.top > b.top + b.height * 0.5 ? b.bottom - r.top : 0; };
  // en 3D: por encima de la franja del rumbo (o de los relojes) y del motor y los mandos, si les quitan el sitio
  const en3d = () => { const q = [...c.querySelectorAll('.pbanda, .rel6, .psobre, .mnclas')].map(e => e.getBoundingClientRect()).filter(r => r.height > 4); return Math.max(0, ...L.map(e => { const k = e.getBoundingClientRect(); return Math.max(0, ...q.filter(r => r.right > k.left + 2 && r.left < k.right - 2).map(r => b.bottom - r.top)); })); };
  const q = cual === '3d' && c.querySelector('.rinst.dig .p-rosag')?.getBoundingClientRect(), R = q?.height > 4 ? q : null; zoom3d(c, b, R); if (R && aLosLados(c, b, R)) { L._y = null; return; }
  if (L._s) { L._s = null; for (const e of L) e.style.left = e.style.right = e.style.width = ''; }
  const y = Math.round(cual === '3d' ? en3d() + 6 : cual === 'perfil' ? t('.mpbtns') + 8 : 34); if (L._y !== y) { L._y = y; for (const e of L) e.style.bottom = `${y}px`; }
}
// se puede quitar: en los Ajustes (encendido de fábrica)
const KE = 'pistalibre-esquinas', activo = () => localStorage.getItem(KE) !== '0';
function activa(v) { localStorage.setItem(KE, v ? '1' : '0'); if (cual) pon(cual, elige); }
function pinta() {
  const c = document.querySelector('.simwin.solo .svpanel > .tbody'); if (!cual || !c) return;
  if (!L) L = ['izq', 'der'].map(l => { const b = document.createElement('button'); b.type = 'button'; b.className = `esq ${l} nodrag`; b.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg>`; b.addEventListener('pointerdown', e => e.stopPropagation()); b.onclick = e => { e.stopPropagation(); elige?.(b.dataset.v); }; return b; });
  const s = estado();
  L.forEach((b, i) => { if (b.parentElement !== c) c.append(b); const k = OTRAS[cual][i];
    if (b.dataset.v !== k) { b.dataset.v = k; b.title = `Pasar a ${NOM[k]}`; b.setAttribute('aria-label', b.title); }
    const h = DIB[k](s); if (b._h !== h) b.firstChild.innerHTML = b._h = h; b.hidden = !h; });
  coloca(c);
}
// k: la ventana que está a pantalla completa ('3d', 'planta' o 'perfil'), o null; al: qué hacer al tocar una esquina
function pon(k, al) {
  cual = k; elige = al; clearInterval(reloj); reloj = 0; if (k !== '3d' || !activo()) { const c = document.querySelector('.simwin .svpanel > .tbody'); if (c) zoom3d(c, c.getBoundingClientRect(), null); } if (!k || !activo()) { L?.forEach(b => b.remove()); return; }
  pinta(); reloj = setInterval(() => { if (!document.hidden) pinta(); }, 200);
}
CV().esquinas = {pon, activa, get activo() { return activo(); }};
}
