{
// La prolongación del eje de la pista, en el destino y en el campo de salida. En el de salida, solo unas millas, para tomar referencia al despegar; en el destino, hasta donde llegue el mapa. Las dos longitudes se cambian en Capas y se
// recuerdan (Agustín, 01/01/2027, #113). Si se sale y se vuelve al mismo campo: la corta, hasta que el tramo que se sigue es el que vuelve a él; en tomas y despegues, la corta.
// La prolongación del eje de la pista de destino, dibujada en el mapa (Agustín, 31/12/2026): en los dos sentidos y hasta donde llegue el mapa, para ver desde lejos por dónde va la final.
// Sale cuando se sabe dónde se va a aterrizar: el final de la ruta activa (también un «Directo a») o el campo de las tomas y despegues. Con varias pistas, el eje de todas: cuál toca lo decide el viento, y tú.
// Blanco a trazos con el borde oscuro, como el eje pintado en el asfalto: el naranja, el azul, el magenta y el gris ya significan otra cosa (ESTILO.md 2.4). Solo si se conoce el rumbo de la pista; si no, no se inventa.
// Es una referencia, no un camino: no mira el relieve ni los espacios aéreos. La planta del Vuelo y del simulador lo copia del mapa grande (espejo.js).
const CV = () => window.CV, K = 'pistalibre-eje', R = Math.PI / 180, LEJOS = 1000e3, MI = 1852;
const FIN = 999, LARGO = {sale: {k: 'pistalibre-eje-sale', def: 5, ops: [[0, 'No'], [2, '2 NM'], [5, '5 NM'], [10, '10 NM']]}, llega: {k: 'pistalibre-eje-llega', def: FIN, ops: [[0, 'No'], [10, '10 NM'], [25, '25 NM'], [FIN, 'Sin límite']]}};
const largo = q => { const o = LARGO[q], v = localStorage.getItem(o.k); return v !== null && o.ops.some(([n]) => n === +v) ? +v : o.def; };
const pane = CV().map.createPane('eje'); pane.style.zIndex = 392; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'eje', padding: 0.3});
let on = localStorage.getItem(K) === '1', capa = null, sig = '';
// a cuántos metros y con qué rumbo, por la línea recta de verdad (círculo máximo)
function punto(o, rumbo, m) {
  const d = m / 6371008.8, b = rumbo * R, p = o.lat * R, q = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
  return [q / R, o.lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q)) / R];
}
function destino() {
  const t = CV().simTomas?.()?.campo; if (t) return CV().byId?.[t.id] || t; if (!CV().ruta?.h?.hayAct) return null;
  const f = CV().guia.ruta?.pts?.at(-1); return f ? CV().campoDe?.(f.id) || null : null;
}
// qué ejes tocan ahora: [[campo, millas]]
function tocan() {
  const d = destino(); if (CV().simTomas?.()?.campo) return d ? [[d, largo('sale')]] : []; if (!CV().ruta?.h?.hayAct) return [];
  const P = CV().guia.ruta?.pts || [], s = P.length > 1 ? CV().campoDe?.(P[0].id) || null : null, vuelve = s && d && s.id === d.id;
  return (vuelve ? [[d, largo(CV().rutaActiva?.() === P.length - 2 && P.length > 2 ? 'llega' : 'sale')]] : [[s, largo('sale')], [d, largo('llega')]]).filter(([a, n]) => a && n > 0);
}
// las dos mitades de cada pista, desde su cabecera hacia fuera
function ejes(a, nm = FIN) {
  let P = []; try { P = CV().planta?.pistas(a) || []; } catch (e) { CV().log?.('mapa', `eje de ${a.id}: ${e.message}`, 1); }
  return P.filter(p => Number.isFinite(p.h)).map(p => { const c = p.c || [0, 0], o = {lat: a.lat + c[1] / 111195, lon: a.lon + c[0] / (111195 * Math.cos(a.lat * R))};
    const lado = h => { const l = [punto(o, h, (p.l || 0) / 2)]; if (nm < FIN) return [...l, punto(o, h, (p.l || 0) / 2 + nm * MI)]; for (let m = 5e3; m <= LEJOS; m += m < 50e3 ? 5e3 : 50e3) l.push(punto(o, h, m)); return l; }; return {h: p.h, lados: [lado(p.h), lado(p.h + 180)]}; });
}
function pinta() {
  const T = on ? tocan() : [], E = T.flatMap(([a, n]) => ejes(a, n)), s = E.length ? T.map(([a, n]) => a.id + n) + JSON.stringify(E.map(e => [e.h, e.lados[0][0]])) : ''; if (s === sig) return; sig = s; capa?.remove(); capa = null; if (!E.length) return;
  capa = L.layerGroup(E.flatMap(e => e.lados.flatMap(l => [L.polyline(l, {renderer: rend, pane: 'eje', interactive: false, color: '#0b1426', weight: 5, opacity: .6, eje: 1}), L.polyline(l, {renderer: rend, pane: 'eje', interactive: false, color: '#ffffff', weight: 2.5, opacity: 1, dashArray: '14 9', lineCap: 'butt', eje: 1})]))).addTo(CV().map);
  CV().log?.('mapa', `eje de pista: ${T.map(([a, n]) => `${a.icao || a.n}, ${n === FIN ? 'hasta el final' : `${n} NM`}`).join(' · ')}`);
}
setInterval(pinta, 1000);
CV().eje = {destino, tocan, largo, LARGO, ponLargo(q, v) { localStorage.setItem(LARGO[q].k, String(+v)); pinta(); }, ejes, punto, get on() { return on; }, get puesto() { return !!capa; }, enciende() { on = true; localStorage.setItem(K, '1'); pinta(); }, pon(v) { on = !!v; localStorage.setItem(K, on ? '1' : '0'); pinta(); if (on && !capa) CV().toast('El eje de la pista sale al activar una ruta que empiece o acabe en un campo.', 4000); }};
}
