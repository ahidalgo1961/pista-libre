{
// El sentido del circuito de tráfico, dibujado (#75, Agustín, 30/12/2026: «si en un campo conocemos los sentidos del circuito, tenemos que pintarlos en los mapas y gráficos»).
// Solo las cabeceras cuyo lado se conoce: el de los datos del campo (a.cir, data/correcciones.json) o el que ha puesto el piloto en la ficha (circuitoDe, app.js).
// Donde no se sabe, no se pinta nada: el simulador vuela por la izquierda, pero eso es lo que hace él, no un dato del campo.
// El dibujo es el rectángulo de siempre: final y despegue sobre la pista, viraje, viento en cola por el lado que toca y base, con flechas en el sentido en que se vuela.
// Medidas orientativas (las reales dependen del avión): 1.300 m al lado, 1.300 m de final y 800 m pasado el final de la pista.
// Lo usan el mapa principal y el del vuelo y el simulador (capa(map), Leaflet), la vista 3D (rasgos, vista.js) y la planta de la ficha (svg, planta.js).
const CV = () => window.CV, R = Math.PI / 180, COLOR = '#0f766e', LADO = 1300, ANTES = 1300, DESPUES = 800;
const enM = (o, x, y) => [o.lat + y / 111195, o.lon + x / (111195 * Math.cos(o.lat * R))];

// las cabeceras de un campo con su lado conocido: [{id, lado: 'I'|'D', hdg, o, L, tuyo}]
function conocidas(a) {
  if (!a?.rw?.length || !CV().circuitoDe || !CV().pistas) return [];
  const C = CV().circuitoDe(a);
  return CV().pistas.cabeceras(a).filter(c => C.lado(c.id)).map(c => ({...c, ...CV().planta.sitio(a, c), lado: C.lado(c.id), tuyo: C.tuyo(c.id), src: C.src}));
}
const sabe = a => !!(a?.cir?.lados && Object.keys(a.cir.lados).length) || !!CV().circuitoDe?.(a)?.mio;

// en metros alrededor del centro de la pista (x al este, y al norte): el rectángulo, en el orden en que se vuela, y las flechas de los tres tramos fuera de la pista.
// Cada flecha va a un 30 % de su tramo: si las dos cabeceras de una pista tienen el circuito del mismo lado, el rectángulo es el mismo y sus flechas no se pisan
// (en la ficha va en pequeño, a la escala de la pista: chico, true)
function plano(c, chico) {
  const u = [Math.sin(c.hdg * R), Math.cos(c.hdg * R)], s = c.lado === 'D' ? 1 : -1, n = [u[1] * s, -u[0] * s], L = (c.L || 600) / 2;
  const [LA, AN, DE, K] = chico ? [L * 0.9, L * 0.45, L * 0.3, L * 0.13] : [LADO, ANTES, DESPUES, 170];
  const P1 = [-u[0] * (L + AN), -u[1] * (L + AN)], P2 = [u[0] * (L + DE), u[1] * (L + DE)], P3 = [P2[0] + n[0] * LA, P2[1] + n[1] * LA], P4 = [P1[0] + n[0] * LA, P1[1] + n[1] * LA];
  const flecha = (A, B, f = 0.5, k = K) => { const d = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...d), e = [d[0] / l, d[1] / l], p = [-e[1], e[0]], M = [A[0] + d[0] * f, A[1] + d[1] * f];
    return [[M[0] - e[0] * k + p[0] * k * 0.6, M[1] - e[1] * k + p[1] * k * 0.6], M, [M[0] - e[0] * k - p[0] * k * 0.6, M[1] - e[1] * k - p[1] * k * 0.6]]; };
  return {anillo: [P1, P2, P3, P4, P1], flechas: [flecha(P2, P3, 0.3), flecha(P3, P4, 0.3), flecha(P4, P1, 0.3)], rotulo: [(P3[0] + P4[0]) / 2 + n[0] * 260, (P3[1] + P4[1]) / 2 + n[1] * 260]};
}
const txt = c => `Circuito ${c.id}: por la ${c.lado === 'D' ? 'derecha' : 'izquierda'}`;
// en coordenadas: lo mismo, en [lat, lon]
function geo(a) {
  return conocidas(a).map(c => { const p = plano(c), g = q => enM(c.o, q[0], q[1]);
    return {id: c.id, lado: c.lado, txt: txt(c), anillo: p.anillo.map(g), flechas: p.flechas.map(f => f.map(g)), rotulo: g(p.rotulo)}; });
}
// para la vista 3D (MapLibre): líneas pegadas al terreno
function rasgos(a) {
  return geo(a).flatMap(c => [{type: 'Feature', properties: {k: 'anillo'}, geometry: {type: 'LineString', coordinates: c.anillo.map(([y, x]) => [x, y])}},
    ...c.flechas.map(f => ({type: 'Feature', properties: {k: 'flecha'}, geometry: {type: 'LineString', coordinates: f.map(([y, x]) => [x, y])}}))]);
}
// los campos con el circuito conocido cerca de un punto (km)
const cerca = (lat, lon, km = 18) => (CV().all || []).filter(a => sabe(a) && CV().km({lat, lon}, a) < km);

// una capa de Leaflet que se pone sola en el mapa que se le dé: de cerca (zoom 11 o más) y solo en lo que se ve
const CAPAS = [];
function capa(map) {
  const g = L.layerGroup().addTo(map); let sig = '';
  const pinta = () => {
    const z = map.getZoom(), b = map.getBounds().pad(0.3), A = z < 11 ? [] : (CV().all || []).filter(a => sabe(a) && b.contains([a.lat, a.lon]));
    const s = A.map(a => a.id + JSON.stringify(CV().circuitoDe(a).lado && conocidas(a).map(c => c.lado + c.id))).join() + '|' + (z >= 13);
    if (s === sig) return; sig = s; g.clearLayers();
    for (const a of A) for (const c of geo(a)) {
      L.polyline(c.anillo, {color: COLOR, weight: 2.5, opacity: 0.9, dashArray: '8 6', interactive: false, className: 'circ'}).addTo(g);
      for (const f of c.flechas) L.polyline(f, {color: COLOR, weight: 3, opacity: 1, interactive: false, className: 'circ'}).addTo(g);
      if (z >= 13) L.marker(c.rotulo, {interactive: false, keyboard: false, icon: L.divIcon({className: 'circrot', html: `<span title="${c.txt}">${c.lado === 'D' ? '↻' : '↺'} ${c.id}</span>`, iconSize: null})}).addTo(g);
    }
  };
  map.on('moveend zoomend', pinta); setTimeout(pinta, 0);
  const c = {pinta: () => { sig = ''; pinta(); }, capa: g}; CAPAS.push(c); return c;
}
// para la planta de la ficha (planta.js): en sus metros (x al este, y al norte, desde el campo), con su función de dibujo f
function svg(a, f, n) {
  return conocidas(a).map(c => { const p = plano(c, true), k = Math.cos(a.lat * R) * 111195, dx = (c.o.lon - a.lon) * k, dy = (c.o.lat - a.lat) * 111195, q = v => f([v[0] + dx, v[1] + dy]);
    const linea = P => P.map(q).map(([x, y]) => `${n(x)},${n(y)}`).join(' ');
    return `<g class="circsvg"><title>${txt(c)}</title><polyline points="${linea(p.anillo)}" fill="none" stroke="${COLOR}" stroke-width="1.6" stroke-dasharray="6 4"/>${p.flechas.map(F => `<polyline points="${linea(F)}" fill="none" stroke="${COLOR}" stroke-width="2.2"/>`).join('')}</g>`; }).join('');
}
// lo que ocupa (para que la planta de la ficha lo meta en su escala)
const extremos = a => conocidas(a).flatMap(c => { const p = plano(c, true), k = Math.cos(a.lat * R) * 111195, dx = (c.o.lon - a.lon) * k, dy = (c.o.lat - a.lat) * 111195; return p.anillo.map(v => [v[0] + dx, v[1] + dy]); });

CV().circuito = {conocidas, sabe, geo, rasgos, cerca, capa, svg, extremos, COLOR, cambia: () => CAPAS.forEach(c => c.pinta())};
if (CV().map) capa(CV().map);      // (el mapa principal)
}
