{
// Las pistas del campo dibujadas en planta, para la ficha: norte arriba, a escala entre ellas, cada una con su número en su cabecera y del color de lo que es (pista.js).
// La orientación y el sitio salen de data/pistas_geo.json (scripts/build_pistas.py): los dos extremos si se saben; si no, el número de la pista (± 5°).
// Es la única que dice dónde está una pista: el mapa, la foto, la vista 3D y el simulador (sitio) preguntan aquí.
const CV = () => window.CV, D2R = Math.PI / 180, esc = s => CV().esc(String(s ?? '')), es = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'});
const G = {}, F = fr => fr ? 'fr' : ''; const carga = fr => G[fr] ||= fetch(`data/pistas_geo${fr ? '_fr' : ''}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => { CV().pistas.geo(F(fr), d); return d.pistas; }).catch(e => { G[fr] = null; CV().log?.('red', `posición de las pistas: ${e.message}`, 2); if (!carga.dicho) { carga.dicho = true; CV().toast?.('No ha llegado la posición de las pistas: se dibujan por su número, en el punto del campo.', 5000); } return {}; });
// las pistas en metros alrededor del campo (x al este, y al norte): {E: [cabeceras], h: rumbo de la primera, c: centro, l: largo, sl: sin dato de largo, a: ancho, s: firme, real: con sitio de verdad}
function pistas(a) {
  const P = [], k = Math.cos(a.lat * D2R) * 111195;
  for (const r of a.rw || []) {
    const E = String(r.id || '').toUpperCase().split('/').map(t => t.trim()), z = CV().pistas.cabeceras({id: a.id, pais: a.pais, lat: a.lat, lon: a.lon, rw: [r]}).find(c => c.id === E[0]); if (!z) continue; const p = {E, l: r.len || 0, a: r.wid || 0, s: r.sfc || '', h: z.hdg, c: [0, 0]};
    if (z.c) { p.c = [(z.c.lon - a.lon) * k, (z.c.lat - a.lat) * 111195]; p.l = z.L; p.real = true; p.f = z.f; }      // el largo, el que se ve en la foto; el publicado va en la ficha
    // algunas vienen como dos pistas de un solo número (03 y 21): son la misma
    const o = E.length === 1 && P.find(z => z.E.length === 1 && Math.abs(((z.h - p.h) % 360 + 360) % 360 - 180) < 11); if (o) { o.E.push(E[0]); o.l = Math.max(o.l, p.l); o.a ||= p.a; o.s ||= p.s; continue; } P.push(p);
  }
  const L = Math.max(0, ...P.map(p => p.l)) || 600; for (const p of P) if (!p.l) { p.sl = true; p.l = L; }
  // las que van a la misma dirección y no se sabe dónde están: una al lado de la otra, L a la izquierda
  const S = P.filter(p => !p.real), ya = new Set(); for (const p of S) { if (ya.has(p)) continue; const F = S.filter(q => !ya.has(q) && Math.abs(((q.h - p.h + 90) % 180 + 180) % 180 - 90) < 8); F.forEach(q => ya.add(q)); const re = P.find(q => q.real && Math.abs(((q.h - p.h + 90) % 180 + 180) % 180 - 90) < 8); if (re) { F.forEach((q, i) => { const n = q.E[0].at(-1), d = (n === 'L' ? -1 : 1) * L * 0.16 * (i + 1); q.h = re.h; q.c = [re.c[0] + Math.cos(p.h * D2R) * d, re.c[1] - Math.sin(p.h * D2R) * d]; }); continue; } if (F.length < 2) continue; const ord = q => ({L: -1, R: 1}[q.E[0].at(-1)] || 0); F.sort((x, y) => ord(x) - ord(y)); F.forEach((q, i) => { const d = (i - (F.length - 1) / 2) * L * 0.2; q.c = [Math.cos(p.h * D2R) * d, -Math.sin(p.h * D2R) * d]; }); }
  return P;
}
function svg(a) {
  const P = pistas(a); if (!P.length) return '';
  const R = P.map(p => { const u = [Math.sin(p.h * D2R), Math.cos(p.h * D2R)]; return {p, u, A: [p.c[0] - u[0] * p.l / 2, p.c[1] - u[1] * p.l / 2], B: [p.c[0] + u[0] * p.l / 2, p.c[1] + u[1] * p.l / 2]}; }), Ci = CV().circuito?.extremos(a) || [], X = [...R.flatMap(r => [r.A[0], r.B[0]]), ...Ci.map(q => q[0])], Y = [...R.flatMap(r => [r.A[1], r.B[1]]), ...Ci.map(q => q[1])],      /* (con el circuito, si se sabe su lado: #75) */ x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  // la escala, para que quepa todo; el ancho de las pistas se exagera, o serían un hilo
  const W = 360, m = 52, k = Math.min((W - 2 * m) / Math.max(1, x1 - x0), (P.length > 2 ? 270 : 180) / Math.max(1, y1 - y0)), H = Math.max(132, Math.round((y1 - y0) * k + 2 * m - 10)), f = q => [W / 2 + (q[0] - (x0 + x1) / 2) * k, H / 2 - (q[1] - (y0 + y1) / 2) * k], n = v => v.toFixed(1), g = P.length > 2 ? 11 : 15; let s = CV().circuito?.svg(a, f, n) || '', T = [], V = [];      // (el circuito, debajo de las pistas)
  for (const r of R) {
    const A = f(r.A), B = f(r.B), w = Math.max(g * 0.75, Math.min(g * 1.5, (r.p.a || 25) / 25 * g)), t = CV().pista3d.tipo(r.p.s), c = r.p.s ? {asfalto: '#4b5563', hormigon: '#9aa0a3', hierba: '#5f8f3c', tierra: '#a9825a', grava: '#b3a68f', arena: '#cdb27f'}[t] || '#64748b' : '#64748b', d = [(B[0] - A[0]), (B[1] - A[1])], l = Math.hypot(...d) || 1, e = [d[0] / l, d[1] / l], v = [-e[1], e[0]], dura = /asf|horm/.test(t) && r.p.s;
    s += `<line x1="${n(A[0])}" y1="${n(A[1])}" x2="${n(B[0])}" y2="${n(B[1])}" stroke="var(--rwb)" stroke-width="${n(w + 3)}"${r.p.sl ? ' stroke-dasharray="17.5 3.5"' : ''}/><line x1="${n(A[0])}" y1="${n(A[1])}" x2="${n(B[0])}" y2="${n(B[1])}" stroke="${c}" stroke-width="${n(w)}"${r.p.sl ? ' stroke-dasharray="15 6" stroke-dashoffset="-1.2"' : ''}/>`;
    if (dura && l > 60) s += `<line x1="${n(A[0] + e[0] * 13)}" y1="${n(A[1] + e[1] * 13)}" x2="${n(B[0] - e[0] * 13)}" y2="${n(B[1] - e[1] * 13)}" stroke="#fff" stroke-width="1.6" stroke-dasharray="9 7"/>` + [[A, 1], [B, -1]].map(([q, z]) => [-0.3, -0.1, 0.1, 0.3].map(o => `<line x1="${n(q[0] + e[0] * 3 * z + v[0] * o * w)}" y1="${n(q[1] + e[1] * 3 * z + v[1] * o * w)}" x2="${n(q[0] + e[0] * 9 * z + v[0] * o * w)}" y2="${n(q[1] + e[1] * 9 * z + v[1] * o * w)}" stroke="#fff" stroke-width="1.4"/>`).join('')).join('');
    V.push({A, B, w});
    // el número de una cabecera va en el extremo por el que se entra: la 18 se vuela hacia el sur y está al norte
    r.p.E.slice(0, 2).forEach((t, i) => T.push({t, q: i ? B : A, e: [e[0] * (i ? 1 : -1), e[1] * (i ? 1 : -1)], w, an: 13 + 13 * t.length}));
  }
  // cada número, pegado a su cabecera: delante o, si ahí se pisa con otra pista u otro número o queda más cerca de otra cabecera, a un lado. Se prueban los sitios hasta que ninguno mejora
  const dSeg = (x, y, v) => { const dx = v.B[0] - v.A[0], dy = v.B[1] - v.A[1], q = Math.max(0, Math.min(1, ((x - v.A[0]) * dx + (y - v.A[1]) * dy) / (dx * dx + dy * dy || 1))); return [v.A[0] + dx * q - x, v.A[1] + dy * q - y]; };
  const sitio = (t, g, d) => { const c = Math.cos(g * D2R), z = Math.sin(g * D2R), u = [t.e[0] * c - t.e[1] * z, t.e[0] * z + t.e[1] * c], r = Math.min(t.an / 2 / Math.max(0.01, Math.abs(u[0])), 12 / Math.max(0.01, Math.abs(u[1]))) + d + Math.abs(z) * t.w / 2; return [t.q[0] + u[0] * r, t.q[1] + u[1] * r]; };
  const pega = (t, x, y, g) => { let c = Math.abs(g) / 30; if (x < t.an / 2 + 1 || x > W - t.an / 2 - 1 || y < 13 || y > H - 13) c += 60; if (x > W - 34 - t.an / 2 && y < 62) c += 25; if (x < 90 + t.an / 2 && y > H - 40) c += 15;
    for (const v of V) { const [dx, dy] = dSeg(x, y, v), l = Math.hypot(dx, dy) || 0.01, f = v.w / 2 + Math.min(t.an / 2 / Math.max(0.01, Math.abs(dx / l)), 11 / Math.max(0.01, Math.abs(dy / l))) - l; if (f > 0) c += 8 + f * 3; }
    const mia = Math.hypot(x - t.q[0], y - t.q[1]); for (const o of T) if (o !== t) { if (Math.hypot(x - o.q[0], y - o.q[1]) < mia * 1.15) c += 30; if (o.x != null) { const ox = (o.an + t.an) / 2 + 2 - Math.abs(o.x - x), oy = 25 - Math.abs(o.y - y); if (ox > 0 && oy > 0) c += 20 + Math.min(ox, oy) * 3; } } return c; };
  for (let z = 0; z < 5; z++) for (const t of T) { let b = 1e9; for (const g of [0, 35, -35, 60, -60, 90, -90, 115, -115, 140, -140]) for (const d of [4, 10]) { const [x, y] = sitio(t, g, d), c = pega(t, x, y, g) + d / 10; if (c < b) { b = c; t.nx = x; t.ny = y; } } t.x = t.nx; t.y = t.ny; }
  for (const t of T) { t.x = Math.max(t.an / 2 + 2, Math.min(W - t.an / 2 - 2, t.x)); t.y = Math.max(15, Math.min(H - 15, t.y)); s += `<text x="${n(t.x)}" y="${n(t.y)}" class="rwn">${esc(t.t)}</text>`; }
  // la escala, en números redondos
  const E = P.some(p => p.sl) ? 0 : [2000, 1000, 500, 200, 100, 50].find(v => v * k <= 90) || 50; if (E) s += `<path d="M10 ${H - 9}v4h${n(E * k)}v-4" class="rwe"/><text x="10" y="${H - 14}" class="rwt">${es(E)} m</text>`;
  s += `<g transform="translate(${W - 17} 25)" class="rwo"><path d="M0-13 6 6 0 2-6 6Z"/><text y="19">N</text></g>`;
  const txt = P.map(p => p.E.join('/')).join(', '), nota = P.some(p => p.sl) ? 'No se sabe el largo: el dibujo solo enseña la orientación.' : P.length > 1 && P.some(p => !p.real) ? 'Cada pista, con su orientación y a escala; dónde está una respecto a otra es aproximado.' : '';
  // el rumbo que marca la brújula en cada cabecera, y de dónde sale: sin sitio conocido, es el del número y se dice
  const r3 = v => String(Math.round(v) % 360 || 360).padStart(3, '0'), cs = CV().pistas.cabeceras(a), ap = cs.filter(c => c.aprox), oa = cs.some(c => c.f === 'oa'), de = [...new Set(cs.map(c => ({osm: 'OpenStreetMap', aip: 'ENAIRE'})[c.f]).filter(Boolean))].join(' y ');
  const rumbos = `Rumbo magnético: ${cs.map(c => `<b>${esc(c.id)}</b> ${c.aprox ? '≈ ' : ''}${r3(c.mag)}°`).join(' · ')}. ${ap.length ? `Orientación aproximada, por el número de la pista${ap.length < cs.length ? ` (${ap.map(c => esc(c.id)).join(', ')})` : ''}. ` : ''}${oa ? 'Sitio aproximado (OurAirports). ' : ''}${de ? `Sitio y orientación: ${de}.` : ''}`.trim();
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dibujo en planta, con el norte arriba: ${P.length > 1 ? 'pistas' : 'pista'} ${esc(txt)}">${s}</svg><small>${rumbos}</small>${nota ? `<small>${nota}</small>` : ''}`;
}
// pone el dibujo en la ficha: en cuanto se abre, con lo que haya, y lo afina al llegar las posiciones
async function pon(c, a) { c.innerHTML = svg(a); c.hidden = !c.innerHTML; if (c.hidden) return; await carga(a.pais === 'FR'); if (c.isConnected) c.innerHTML = svg(a); }
// una cabecera (de CV().pistas.cabeceras), con su sitio: o, el centro de la pista (lat, lon); L, su largo (m); hdg, su rumbo verdadero; real, si se sabe de verdad dónde está
function sitio(a, cab) {
  const p = pistas(a).find(q => q.E.includes(cab.id)); if (!p) return {o: {lat: a.lat, lon: a.lon}, L: cab.L || cab.len || 600, hdg: cab.hdg, real: false};
  return {o: {lat: a.lat + p.c[1] / 111195, lon: a.lon + p.c[0] / (Math.cos(a.lat * D2R) * 111195)}, L: p.sl ? 600 : p.l, hdg: (p.h + (p.E.indexOf(cab.id) === 1 ? 180 : 0)) % 360, real: !!p.real};
}
CV().planta = {pon, svg, pistas, carga, sitio};
carga(false).then(() => document.dispatchEvent(new Event('pistas')));      // desde el principio: también las necesitan el viento cruzado y el simulador
// si la app se abre ya en un campo (por un enlace), su ficha se pinta antes de cargar este archivo: se pone cuando estén todos
addEventListener('DOMContentLoaded', () => { const c = document.querySelector('#detail .rwplano'), a = CV().byId[decodeURIComponent(location.hash.slice(1))]; if (c && a && !c.innerHTML) pon(c, a); }, {once: true});
}
