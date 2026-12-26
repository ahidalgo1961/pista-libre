// Las opciones de una ruta. rutaOptima() se queda solo con la mejor de lo que se le pide; aquí se le piden varias cosas distintas y se comparan: pasar por debajo de lo
// controlado, cruzarlo con autorización, rodear por el otro lado, no cruzar zonas peligrosas, y el otro objetivo (gastar menos o llegar antes).
import {rutaOptima, DEFECTOS} from './motor.js';
import {distNm, entre, dentroAnillo} from './geo.js';
import {limiteAmsl, grupoEspacio} from './datos.js';

const FINO = {piso: 100, alto: 6000};
const CONTROLADO = ['ctr', 'tma'], BAJO = {margen: 500, colchon: 100};      // por debajo: 500 ft sobre el terreno (SERA.5005 f, fuera de poblado) y 100 ft bajo el suelo del CTA

/** Puntos de la ruta cada media milla, con su altitud. */
export function trazo(r) {
  return r.tramos.flatMap(t => { const n = Math.max(1, Math.ceil(t.distancia_nm / 0.5)); return Array.from({length: n + 1}, (_, i) => ({...entre(t.desde, t.hasta, i / n), alt: t.desde.alt_ft + (t.hasta.alt_ft - t.desde.alt_ft) * i / n})); });
}
/** El punto que más se aparta de la recta, y cuánto (NM). */
export function desvioMax(r) {
  const A = r.origen, B = r.destino, D = distNm(A, B), T = trazo(r); let m = null, d = 0;
  for (const p of T) { let x = Infinity; for (let i = 0, n = Math.ceil(D); i <= n; i++) x = Math.min(x, distNm(p, entre(A, B, i / n))); if (x > d) { d = x; m = p; } }
  return {punto: m, nm: d};
}
/** Cómo pasa la ruta por lo controlado (CTR y TMA/CTA): {bajo, dentro, encima}, con los nombres; hueco_ft: lo más cerca que pasa por debajo de uno. */
export function relacion(r, prov) {
  const T = trazo(r), G = {bajo: new Set(), dentro: new Set(), encima: new Set()}; let hueco = Infinity;
  for (const x of prov.datos.espacios) if (CONTROLADO.includes(grupoEspacio(x))) for (const p of T) {
    if (p.lat < x.caja.s || p.lat > x.caja.n || p.lon < x.caja.o || p.lon > x.caja.e || !x.anillos.some(a => dentroAnillo(p.lat, p.lon, a))) continue;
    const e = prov.terreno.elev(p.lat, p.lon) * 3.28084, inf = limiteAmsl(x.inf, e), sup = limiteAmsl(x.sup, e); if (p.alt < inf) { G.bajo.add(x.nombre); hueco = Math.min(hueco, inf - p.alt); } else G[p.alt > sup ? 'encima' : 'dentro'].add(x.nombre);
  }
  return {bajo: [...G.bajo].filter(n => !G.dentro.has(n)), dentro: [...G.dentro], encima: [...G.encima].filter(n => !G.dentro.has(n)), ...(G.bajo.size ? {hueco_ft: Math.round(hueco)} : {})};
}
/** ¿Es la misma ruta? Cruza las mismas zonas, y ningún punto a más de 2 NM de la otra, ni a más de 700 ft en vertical en el mismo sitio (sin contar 4 NM junto a los campos). */
export function misma(a, b) {
  if (['controlados_cruzados', 'zonas_d_cruzadas', 'zonas_r_cruzadas'].some(k => [...a[k]].sort().join() !== [...b[k]].sort().join())) return false;
  const X = trazo(a), Y = trazo(b), ext = p => distNm(p, a.origen) < 4 || distNm(p, a.destino) < 4;
  const cabe = (P, Q) => P.every(p => { if (ext(p)) return true; let d = Infinity, q = null; for (const y of Q) { const e = distNm(p, y); if (e < d) { d = e; q = y; } } return d <= 2 && Math.abs(q.alt - p.alt) <= 700; });
  return cabe(X, Y) && cabe(Y, X);
}

/**
 * La ruta, buscada siempre con detalle: es lo que usan la app y el MCP. El motor se pasa dos veces con lo mismo que pide el piloto y se queda la mejor: una mira todas las
 * altitudes, de 500 en 500 ft; la otra, lo que hay hasta 6.000 ft sobre los campos, de 100 en 100 ft y en celdas de media milla, donde están los huecos estrechos (bajo un CTA
 * que empieza a 1.000 ft del suelo, por un valle). Solo no hay ruta si no sale con ninguna. Al piloto se le da un resultado, no dos (Agustín, 25/12/2026).
 */
export async function rutaMejor(entrada, prov) {
  if (entrada.por?.length) return conPuntos(entrada, prov);
  const sin = {...entrada, opciones: {...entrada.opciones, sugerir_margen: false}}, g = await rutaOptima(sin, prov); if (entrada.malla || ['entrada', 'dato', 'espacio'].includes(g.motivo)) return g;
  const R = entrada.restricciones, ad = [entrada.origen, entrada.destino].map(c => c?.via ? {...c, elev_ft: prov.terreno.elev(c.lat, c.lon) * 3.28084} : prov.datos.porClave.get(String(c).toUpperCase())), D = distNm(...ad), alt = Math.min(R.alt_max_ft ?? Infinity, Math.max(entrada.desde_alt_ft ?? 0, ...ad.map(a => a.elev_ft ?? 0)) + FINO.alto);
  let f; for (const m of D <= 150 ? [{celda_nm: 0.5, franjas_nm: [20]}, {celda_nm: 1, franjas_nm: [45]}] : [{celda_nm: 1, franjas_nm: [20, 45]}]) { f = await rutaOptima({...sin, restricciones: {...R, alt_max_ft: alt}, malla: {...m, piso_ft: FINO.piso}}, prov); if (f.ok || f.motivo !== 'sin_paso') break; }
  if (g.ok && f.ok) { const w = entrada.objetivo?.peso_tiempo ?? 1, A = g.totales, B = f.totales, c = x => w * x.tiempo_min / A.tiempo_min + (1 - w) * x.combustible_l / A.combustible_l; return c(B) < c(A) ? f : g; }
  if (g.ok || f.ok) return g.ok ? g : f;
  if (g.motivo === 'sin_paso' && f.motivo !== 'sin_paso') return f; if (g.motivo !== 'sin_paso') return g;
  return entrada.opciones?.sugerir_margen === false ? g : rutaOptima(entrada, prov);      // (no la hay: que diga si la habría con 500 ft)
}

/**
 * Pasando por unos puntos, en su orden y sin aterrizar: entrada.por = [{id, nombre, lat, lon}]. Se busca trozo a trozo, y cada uno empieza donde, cuando y a la altitud a la que
 * acaba el anterior, con el combustible que queda. Con puntos se puede volver al campo de salida.
 */
async function conPuntos(entrada, prov) {
  const {por, ...base} = entrada, P = [entrada.origen, ...por.map(p => ({...p, via: true})), entrada.destino], n = P.length - 1, S = [], nom = p => p.via ? p.nombre : String(p); let t = entrada.salida_utc, alt, gas = 0;
  const lugar = c => c.via ? c : prov.datos.porClave.get(String(c || '').toUpperCase()); for (let i = 0; i < n; i++) { const a = lugar(P[i]), b = lugar(P[i + 1]); if (a && b && distNm(a, b) < 0.3) return {ok: false, motivo: 'entrada', error: `${nom(P[i])} y ${nom(P[i + 1])} están seguidos y son el mismo sitio.`}; }
  for (let i = 0; i < n; i++) {
    const r = await rutaMejor({...base, origen: P[i], destino: P[i + 1], salida_utc: t, gastado_l: gas, ...(i ? {desde_alt_ft: alt} : {})}, prov);
    if (!r.ok) return {...r, error: n > 1 ? `Entre ${nom(P[i])} y ${nom(P[i + 1])}: ${r.error}` : r.error, trozo: i};
    S.push(r); t = r.llegada_utc; gas += r.totales.combustible_l; alt = r.tramos.at(-1).hasta.alt_ft; r.tramos.at(-1).via = i < n - 1 ? por[i] : undefined;
  }
  const u = k => [...new Set(S.flatMap(r => r[k]))], s = k => +S.reduce((a, r) => a + r.totales[k], 0).toFixed(1), Z = S.at(-1);
  return {...Z, origen: S[0].origen, salida_utc: S[0].salida_utc, sol: S[0].sol && Z.sol ? {orto_origen_utc: S[0].sol.orto_origen_utc, ocaso_destino_utc: Z.sol.ocaso_destino_utc} : Z.sol, por,
    totales: {...Z.totales, distancia_nm: s('distancia_nm'), recta_nm: s('recta_nm'), tiempo_min: s('tiempo_min'), combustible_l: s('combustible_l'), altitud_max_ft: Math.max(...S.map(r => r.totales.altitud_max_ft))},
    tramos: S.flatMap(r => r.tramos).map((x, i) => ({...x, n: i + 1})), ...Object.fromEntries(['espacios_evitados', 'espacios_con_recargo', 'zonas_d_cruzadas', 'zonas_r_cruzadas', 'controlados_cruzados', 'avisos'].map(k => [k, u(k)])),
    calculo: {...Z.calculo, ms: S.reduce((a, r) => a + r.calculo.ms, 0), estados_explorados: S.reduce((a, r) => a + r.calculo.estados_explorados, 0)}};
}

/** Qué se prueba, según lo pedido y lo que haya salido. Cada una: {k, entrada, cumple}: cumple, si respeta todo lo que pidió el piloto. */
export function planes(entrada, base) {
  const R = entrada.restricciones, E = R.espacios || {}, V = E.vetar_grupos || [], P = [], w = entrada.objetivo?.peso_tiempo ?? 1, cont = V.filter(g => CONTROLADO.includes(g));
  const con = (k, cumple, res, mas = {}) => P.push({k, cumple, entrada: {...entrada, ...mas, opciones: {...entrada.opciones, sugerir_margen: false}, restricciones: {...R, ...res, espacios: {...E, ...res.espacios}}}});
  const cruzaCont = base.ok && base.controlados_cruzados.length > 0;
  // con tus márgenes ya se ha buscado por debajo; con los mínimos (500 ft sobre el terreno y 100 ft hasta el espacio), solo si los tuyos son mayores
  const col = R.margen_vertical_espacios_ft ?? DEFECTOS.margen_vertical_espacios_ft;
  if ((cont.length || cruzaCont) && (R.margen_terreno_ft > BAJO.margen || col > BAJO.colchon)) con('debajo', false, {margen_terreno_ft: Math.min(R.margen_terreno_ft, BAJO.margen), margen_vertical_espacios_ft: Math.min(col, BAJO.colchon), espacios: {vetar_grupos: [...new Set([...V, ...CONTROLADO])]}});
  if (cont.length) con('cruza', false, {espacios: {vetar_grupos: V.filter(g => !CONTROLADO.includes(g))}});
  if (cruzaCont) con('sin_controlado', true, {espacios: {vetar_grupos: [...new Set([...V, ...CONTROLADO])]}});
  if (base.ok && !entrada.por?.length) { const d = desvioMax(base); if (d.nm >= 3) con('lado', true, {barrera: {lat: d.punto.lat, lon: d.punto.lon}}); }
  if (base.ok && base.zonas_d_cruzadas.length) con('sin_d', true, {espacios: {vetar_grupos: [...new Set([...V, 'd'])]}});
  if (base.ok) con(w >= 0.5 ? 'litros' : 'tiempo', false, {}, {objetivo: {peso_tiempo: w >= 0.5 ? 0 : 1}});
  return P;
}

/**
 * Calcula y compara. base: lo que ha dado rutaMejor con la misma entrada. cada(opción): se llama según van saliendo.
 * → [{k, cumple, r}] con r de rutaOptima (r.ok false: no sale, con su porqué); `igual`: la clave de otra opción a la que ha salido la misma ruta.
 */
export async function opciones(entrada, prov, base, cada = () => {}) {
  const L = [{k: 'pedida', cumple: true, r: base, ...(base.ok ? {rel: relacion(base, prov)} : {})}]; cada(L[0]);
  for (const p of planes(entrada, base)) {
    const r = await rutaMejor(p.entrada, prov);
    const o = {k: p.k, cumple: p.cumple, r, ...(r.ok ? {rel: relacion(r, prov)} : {})}, q = r.ok && L.find(x => x.r.ok && !x.igual && misma(x.r, r)); if (q) o.igual = q.k;
    // el otro objetivo, al recalcular tramo a tramo, puede no ganar nada: se dice y no se ofrece
    if (r.ok && !q && (p.k === 'debajo' && base.ok && r.totales.tiempo_min > base.totales.tiempo_min - 1 || p.k === 'litros' && r.totales.combustible_l > base.totales.combustible_l - 0.3 || p.k === 'tiempo' && r.totales.tiempo_min > base.totales.tiempo_min - 1)) o.peor = true; L.push(o); cada(o);
  }
  return L;
}
export const DE_SERIE = {bajo: BAJO, colchon: DEFECTOS.margen_vertical_espacios_ft};
