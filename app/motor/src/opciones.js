// Las opciones de una ruta. rutaOptima() se queda solo con la mejor de lo que se le pide; aquí se le piden varias cosas distintas y se comparan: pasar por debajo de lo
// controlado, cruzarlo con autorización, rodear por el otro lado, no cruzar zonas peligrosas, y el otro objetivo (gastar menos o llegar antes).
import {rutaOptima, DEFECTOS} from './motor.js';
import {distNm, entre, dentroAnillo} from './geo.js';
import {limiteAmsl, grupoEspacio} from './datos.js';

const FINO = {piso: 100, alto: 6000};
const CONTROLADO = ['ctr', 'tma'], FLOJO = ['d', 'radio'], BAJO = {margen: 500, colchon: 100};      // por debajo: 500 ft sobre el terreno (SERA.5005 f, fuera de poblado) y 100 ft bajo el suelo del CTA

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
  if (['notam_cruzados'].some(k => a[k].map(x => x.id).sort().join() !== b[k].map(x => x.id).sort().join())) return false;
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
  if (!g.ok && !g.llegada_utc && ['noche', 'autonomia'].includes(g.motivo) && !g.calculo && [entrada.origen, entrada.destino].some(c => c?.via)) return g;      // (no se ha llegado a buscar: ni siquiera está cargado el relieve de los puntos)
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
    tramos: S.flatMap(r => r.tramos).map((x, i) => ({...x, n: i + 1})), ...Object.fromEntries(['espacios_evitados', 'espacios_con_recargo', 'zonas_d_cruzadas', 'zonas_r_cruzadas', 'controlados_cruzados', 'obstaculos_junto_a_campos', 'notam_cruzados', 'notam_dudosos', 'avisos'].map(k => [k, u(k)])),
    calculo: {...Z.calculo, ms: S.reduce((a, r) => a + r.calculo.ms, 0), estados_explorados: S.reduce((a, r) => a + r.calculo.estados_explorados, 0)}};
}

/**
 * Que siempre conteste (#109): si con lo pedido no hay ruta, la que más se acerca y, en `exige`, qué le pide al piloto. Nunca cruza algo cerrado sin decirlo; las prohibidas (P) y la
 * clase A fuera de ruta VFR siguen cerradas siempre, y lo elegido por el piloto no se cambia: solo se prueba. De menos a más:
 *   extremo: un campo está dentro de una zona cerrada. Se abre esa, por su nombre, y solo esa.   nubes: sin el tope de cielo cubierto.
 *   margen: 500 ft sobre el terreno y 100 ft hasta los espacios.   peligrosa, radio: por una D, un ATZ o una RMZ, si los evita.   controlado: con autorización.   restringida: por una R o TSA.   agua: más lejos de tierra de lo que planea.
 * Lo que está en entrada.no_puede (grupos que el perfil del piloto le veda) sale con `prohibido: true`: se enseña como lo que es, no como una ruta buena.
 * → lo de rutaMejor, con exige: [{k, nombres?, campos?, prohibido?}] ([] si cumple todo), `pedido`: por qué no salía la pedida, y `usada`: las restricciones con las que ha salido (de ahí parten las alternativas). Si no hay manera, lo mismo que rutaMejor.
 */
export async function rutaSiempre(entrada, prov, avisa = () => {}) {
  const pedida = await rutaMejor(entrada, prov); if (pedida.ok) return {...pedida, exige: []};
  const no = entrada.no_puede || [], sal = (r, exige, e = E) => ({...r, exige, usada: e.restricciones, pedido: {motivo: pedida.motivo, error: pedida.error, cierran: pedida.cierran}});
  const R0 = entrada.restricciones || {}, col = R0.margen_vertical_espacios_ft ?? DEFECTOS.margen_vertical_espacios_ft; let E = entrada, r = pedida; const exige = [];
  const con = (e, res) => ({...e, opciones: {...e.opciones, sugerir_margen: false}, restricciones: {...e.restricciones, ...res, espacios: {...e.restricciones?.espacios, ...res.espacios}}});
  const abre = () => { const D = r.dentro || []; if (!D.length || D.some(x => ['p', 'a', 'mano'].includes(x.grupo))) return false;
    let x = exige.find(q => q.k === 'extremo'); if (!x) exige.push(x = {k: 'extremo', nombres: [], campos: [], grupos: []}); for (const d of D) for (const [k, v] of [['nombres', d.nombre], ['campos', d.campo], ['grupos', d.grupo]]) if (!x[k].includes(v)) x[k].push(v);
    if (x.grupos.some(g => no.includes(g))) x.prohibido = true; E = con(E, {espacios: {abrir: [...(E.restricciones?.espacios?.abrir || []), ...D.map(d => d.nombre)]}}); return true; };
  for (let i = 0; i < 6 && r.motivo === 'espacio'; i++) { if (!abre()) return sal(r, []); avisa('uno de los campos está en una zona cerrada'); r = await rutaMejor(E, prov); }      // (de una en una si hay puntos por los que pasar)
  const nubes = async () => { if (!(r.motivo === 'sin_paso' && r.cierran?.includes('nubes'))) return; E = con(E, {nubes_max_pct: null}); exige.push({k: 'nubes'}); avisa('sin contar las nubes'); r = await rutaMejor(E, prov); };
  await nubes(); if (r.ok) return sal(r, exige); if (r.motivo !== 'sin_paso') return sal(r, exige);
  // sin paso: qué es lo mínimo que hay que aflojar (probar una que no tiene paso cuesta poco: motor.js, inalcanzable)
  const V = R0.espacios?.vetar_grupos || [], menos = {margen_terreno_ft: Math.min(R0.margen_terreno_ft, BAJO.margen), margen_vertical_espacios_ft: Math.min(col, BAJO.colchon)}, cabe = R0.margen_terreno_ft > BAJO.margen || col > BAJO.colchon;
  const cont = V.some(g => CONTROLADO.includes(g)), sinC = V.filter(g => !CONTROLADO.includes(g)), sinR = sinC.filter(g => g !== 'r' && !FLOJO.includes(g)), caro = {ctr: 4, tma: 1.5}, flojo = V.some(g => FLOJO.includes(g));      // (caro: entra en lo controlado donde hace falta, no de paso)
  const P = [cabe && ['margen', menos], flojo && ['peligrosa', {espacios: {vetar_grupos: V.filter(g => !FLOJO.includes(g)), penalizar: caro}}], cont && ['controlado', {espacios: {vetar_grupos: sinC, penalizar: caro}}], cont && cabe && ['margen controlado', {...menos, espacios: {vetar_grupos: sinC, penalizar: caro}}],
    (V.includes('r') || flojo) && ['controlado restringida', {espacios: {vetar_grupos: sinR, penalizar: caro}}], (V.includes('r') || flojo) && cabe && ['margen controlado restringida', {...menos, espacios: {vetar_grupos: sinR, penalizar: caro}}], R0.sobre_agua !== 'libre' && ['margen controlado restringida agua', {...menos, sobre_agua: 'libre', espacios: {vetar_grupos: sinR, penalizar: caro}}]].filter(Boolean);
  const E1 = E; for (const [k, res] of P) {
    avisa({margen: 'con menos margen', peligrosa: 'cruzando una zona peligrosa o con radio', controlado: 'con autorización'}[k] || 'aflojando algo más'); let e = con(E1, res), q = await rutaMejor(e, prov), nub = false;
    if (q.motivo === 'sin_paso' && q.cierran?.includes('nubes')) { e = con(e, {nubes_max_pct: null}); nub = true; q = await rutaMejor(e, prov); }
    if (!q.ok && q.motivo === 'sin_paso') continue;
    if (nub && !exige.some(x => x.k === 'nubes')) exige.push({k: 'nubes'}); if (!q.ok) return sal(q, exige, e);
    const ya = exige.find(x => x.k === 'extremo')?.nombres || [], C = q.controlados_cruzados.filter(n => !ya.includes(n)), Z = q.zonas_r_cruzadas.filter(n => !ya.includes(n));
    if (k.includes('agua')) exige.push({k: 'agua'}); if (k.includes('margen') && cabe) exige.push({k: 'margen', margen_ft: menos.margen_terreno_ft, colchon_ft: menos.margen_vertical_espacios_ft}); if (C.length) exige.push({k: 'controlado', nombres: C, ...(no.some(g => CONTROLADO.includes(g)) ? {prohibido: true} : {})}); if (Z.length) exige.push({k: 'restringida', nombres: Z});
    const S = prov.datos.espacios, pasa = new Set(q.tramos.flatMap(t => t.espacios || [])), D = V.includes('d') ? q.zonas_d_cruzadas.filter(n => !ya.includes(n)) : [], A = V.includes('radio') ? [...pasa].filter(n => !ya.includes(n) && S.some(s => s.nombre === n && grupoEspacio(s) === 'radio')) : [];
    if (D.length) exige.push({k: 'peligrosa', nombres: D}); if (A.length) exige.push({k: 'radio', nombres: A});
    return sal(q, exige, e);
  }
  return sal(r, exige);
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
 * Otras maneras de ir, respetando lo mismo que la mejor (#109, parte 2): más alta, y por cada lado. Se buscan una sola vez cada una, de 500 en 500 ft: son para comparar, y tienen que salir pronto.
 * Por los lados: `barrera` cierra el de un punto; si la mejor ya se aparta 3 NM de la recta, el otro lado lo prueba «lado» (planes) y aquí solo falta abrirse más por el suyo, que no se busca.
 */
export function variantes(entrada, base) {
  if (!base.ok) return []; const P = [], R = entrada.restricciones, A = base.origen, B = base.destino, con = (k, res) => P.push({k, cumple: true, una: !entrada.por?.length, entrada: {...entrada, opciones: {...entrada.opciones, sugerir_margen: false}, restricciones: {...R, ...res}}});
  const C = base.tramos.filter(t => t.tipo === 'crucero').map(t => t.hasta.alt_ft), alto = C.length ? Math.max(...C) : base.totales.altitud_max_ft, sube = Math.ceil((alto + 1500) / 500) * 500; if (sube < Math.min(R.alt_max_ft ?? Infinity, entrada.avion.techo_ft ?? Infinity)) con('alta', {alt_min_ft: sube});
  if (!entrada.por?.length && desvioMax(base).nm < 3) { const m = entre(A, B, 0.5), k = Math.cos(m.lat * Math.PI / 180), x = (B.lon - A.lon) * k, y = B.lat - A.lat, n = Math.hypot(x, y) || 1, q = s => ({lat: m.lat + s * x / n / 12, lon: m.lon - s * y / n / 12 / k}); con('izq', {barrera: q(-1)}); con('dcha', {barrera: q(1)}); }
  return P;
}
/** Lo más que se aparta una ruta de otra, de lado (NM). */
export function separacion(a, b) { const Y = trazo(b); let d = 0; for (const p of trazo(a)) { let x = Infinity; for (const y of Y) x = Math.min(x, distNm(p, y)); d = Math.max(d, x); } return +d.toFixed(1); }
// lo que exige una alternativa que parte de lo que hubo que aflojar para la mejor: lo mismo, con las zonas que cruza ella
function exigeDe(r, X) {
  const ya = new Set(X.find(x => x.k === 'extremo')?.nombres || []), pasa = new Set(r.tramos.flatMap(t => t.espacios || [])), cruza = {controlado: r.controlados_cruzados, restringida: r.zonas_r_cruzadas, peligrosa: r.zonas_d_cruzadas};
  return X.flatMap(x => x.k === 'extremo' || !x.nombres ? [x] : (L => L.length ? [{...x, nombres: L}] : [])((cruza[x.k] || x.nombres.filter(n => pasa.has(n))).filter(n => !ya.has(n))));
}

/**
 * Calcula y compara. base: lo que ha dado rutaMejor con la misma entrada. cada(opción): se llama según van saliendo.
 * → [{k, cumple, r}] con r de rutaOptima (r.ok false: no sale, con su porqué); `igual`: la clave de otra opción a la que ha salido la misma ruta.
 */
export async function opciones(entrada, prov, base, cada = () => {}) {
  // si lo pedido no salía tal cual, las demás parten de lo mismo que ha habido que dar por hecho: el campo dentro de una zona, las nubes
  const X = base.exige || [], ks = X.map(x => x.k); if (X.length) { const R = entrada.restricciones || {}, E = R.espacios || {}; entrada = {...entrada, restricciones: {...R, ...(ks.includes('nubes') ? {nubes_max_pct: null} : {}), espacios: {...E, abrir: [...(E.abrir || []), ...(X.find(x => x.k === 'extremo')?.nombres || [])]}}}; }
  const aflojada = ks.some(k => !['extremo', 'nubes'].includes(k)), L = [{k: 'pedida', cumple: !X.length, r: base, ...(base.ok ? {rel: relacion(base, prov)} : {})}]; cada(L[0]);
  const V = variantes(base.usada ? {...entrada, restricciones: base.usada} : entrada, base);
  for (const p of [...planes(entrada, base), ...V]) {
    const va = V.includes(p); if (aflojada && !va && !['debajo', 'cruza'].includes(p.k)) continue; if (X.length) p.cumple = false;
    let r = await (p.una ? rutaOptima : rutaMejor)(p.entrada, prov); if (va && r.ok && X.length) r = {...r, exige: exigeDe(r, X)};
    const o = {k: p.k, cumple: p.cumple, r, ...(r.ok ? {rel: relacion(r, prov), ...(base.ok ? {sep: Math.min(separacion(r, base), ...L.filter(x => x.r.ok && !x.igual && x.r !== base).map(x => separacion(r, x.r)))} : {})} : {})}, q = r.ok && L.find(x => x.r.ok && !x.igual && misma(x.r, r)); if (q) o.igual = q.k;
    // qué se enseña, y con qué motivo, lo decide alternativas.js
    L.push(o); cada(o);
  }
  return L;
}
export const DE_SERIE = {bajo: BAJO, colchon: DEFECTOS.margen_vertical_espacios_ft};
