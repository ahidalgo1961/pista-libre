// Qué rutas se le enseñan al piloto de todas las que se han calculado (#109, parte 2): la mejor y, debajo, hasta cinco más que valgan la pena, cada una con un motivo. Solo elige y pone
// nombre: no calcula nada, así que la app lo repite cada vez que llega otra. Lo decidió Agustín el 01/01/2027: como mucho, un 25 % más de tiempo que la mejor; si solo hay una buena, una.

export const TOPE = 1.25, MAXIMO = 5;
const APARTE = 4;      // «Por otro camino»: se aparta al menos 4 NM de las demás. De esas puede haber dos, la segunda solo si queda sitio

/** Lo que pesa al elegir, de una opción {k, cumple, r, sep}. */
export function cifras(o) {
  const r = o.r, C = r.tramos.filter(t => t.tipo === 'crucero').map(t => t.hasta.alt_ft), M = r.tramos.map(t => t.margen_ruta_min_ft).filter(v => v != null);
  return {min: r.totales.tiempo_min, l: r.totales.combustible_l, alt: C.length ? Math.max(...C) : r.totales.altitud_max_ft, margen: M.length ? Math.min(...M) : null, pide: [...r.controlados_cruzados, ...r.zonas_r_cruzadas, ...(r.notam_cruzados || []).map(x => x.id)], d: r.zonas_d_cruzadas};
}
const nf = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'});
/** Por qué alguien la elegiría en vez de la mejor: [[clave, texto]], lo que más importa primero. */
export function motivos(o, mejor) {
  const a = cifras(mejor), b = cifras(o), L = [], si = (c, k, t) => c && L.push([k, t]);
  si(a.pide.length && !b.pide.length, 'permiso', 'Sin pedir permiso'); si(a.d.length && !b.d.length, 'd', 'Sin zonas peligrosas');
  si(a.min - b.min >= 1, 'antes', `Llega ${nf(a.min - b.min)} min antes`); si(a.l - b.l >= Math.max(0.5, a.l * 0.03), 'litros', 'Menos combustible');
  si(b.alt - a.alt >= 1000, 'alta', `Más alta: ${nf(b.alt)} ft`); si(a.margen != null && b.margen - a.margen >= 500, 'margen', 'Más lejos del terreno');
  si(o.sep >= APARTE, 'otro', 'Por otro camino'); return L;
}
/**
 * L: las opciones calculadas hasta ahora, la pedida primero (las de opciones.js). → {mejor, otras: [{o, k, motivo}], fuera: [{o, porque}]}.
 * porque: 'no_sale' | 'igual' | 'tarda' (más del tope) | 'nada' (no gana nada, o hay otra mejor con el mismo motivo) | 'sobra' (ya hay cinco).
 * Primero las que cumplen todo lo pedido y, entre ellas, las más rápidas: con el mismo motivo se queda la mejor.
 */
export function seleccion(L) {
  const B = L.filter(o => o.r.ok && !o.igual), rapida = X => [...X].sort((a, b) => a.r.totales.tiempo_min - b.r.totales.tiempo_min)[0], cum = B.filter(o => o.cumple), mejor = B.find(o => o.k === 'pedida') || rapida(cum) || rapida(B) || null, otras = [], fuera = [];
  for (const o of L) if (!o.r.ok) fuera.push({o, porque: 'no_sale'}); else if (o.igual) fuera.push({o, porque: 'igual'});
  const tope = mejor ? mejor.r.totales.tiempo_min * TOPE : 0, C = B.filter(o => o !== mejor).sort((a, b) => !!b.cumple - !!a.cumple || a.r.totales.tiempo_min - b.r.totales.tiempo_min);
  let segunda = null;
  for (const o of C) {
    if (o.r.totales.tiempo_min > tope) { fuera.push({o, porque: 'tarda'}); continue; }
    const M = motivos(o, mejor), m = M.find(([k]) => !otras.some(x => x.k === k)); if (!m) { const q = M.find(([k]) => k === 'otro'); if (q && !segunda) segunda = {o, k: q[0], motivo: q[1]}; else fuera.push({o, porque: 'nada'}); continue; }
    if (otras.length >= MAXIMO) fuera.push({o, porque: 'sobra'}); else otras.push({o, k: m[0], motivo: m[1]});
  }
  if (segunda) if (otras.length < MAXIMO) otras.push(segunda); else fuera.push({o: segunda.o, porque: 'sobra'});
  return {mejor, otras, fuera};
}
