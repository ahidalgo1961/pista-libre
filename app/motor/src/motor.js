// Motor de ruta óptima, fase A: de un aeródromo a otro sin repostar, VFR de día.
// A* dependiente del tiempo sobre una malla de celdas (1–2 NM) × pisos de 500 ft, alineada con la recta entre los dos campos.
// Coste = w·tiempo + (1 − w)·combustible (normalizados), con el viento previsto a la hora y altitud de cada paso.
// Ver FASE0.md para el diseño y las decisiones.

import {distNm, rumbo, entre, dentroAnillo, anilloTocaCuadro, trianguloViento, uvAViento, FT_POR_M} from './geo.js';
import {limiteAmsl, grupoEspacio} from './datos.js';
import {normalizaAvion} from './avion.js';
import {ortoOcaso} from './sol.js';
import {declinacion} from './magnetico.js';

const PISO_DEF = 500;                          // ft entre pisos (malla.piso_ft lo afina: opciones.js usa 100 para pasar por debajo de un CTA)
const VFR_MAX_FT = 19500;                      // por encima de FL195 no se vuela VFR (SERA.5005)

/** Valores por defecto de las restricciones. Los de pilotos los decidió Agustín el 24/12/2026. */
export const DEFECTOS = {
  reserva_min: 30,                             // Agustín, 24/12/2026
  solo_dia: true,                              // Agustín: VFR de día
  margen_ocaso_min: 0,                         // llegar como tarde a la puesta de sol (pendiente de confirmar)
  alt_min_ft: 0,
  margen_vertical_espacios_ft: 200,            // colchón por encima y por debajo de cada espacio vetado o evitado
  obstaculos: {margen_ft: 500, radio_nm: 0.5},   // por encima de la punta, y a cuánto de ella por los lados: lo mismo con lo que avisa el Vigía de la app (vigia.js)
  notam_margen_min: 30,                        // una zona de NOTAM cuenta desde media hora antes hasta media hora después: por si se sale tarde o el viento cambia
  nubes_max_pct: 50,
  sobre_agua: 'planeo',
  niveles_semicirculares: true,                // SERA.5005 g: en crucero a más de 3.000 ft del suelo, impares+500 al este y pares+500 al oeste (rumbo magnético)                        // sobre el mar, siempre a distancia de planeo de tierra ('libre' lo quita)                           // no se vuela a una altitud con más nubosidad prevista (pendiente de confirmar)
  espacios: {
    vetar_tipos: ['p', 'r', 'tsa'],            // Agustín: las prohibidas, restringidas y temporales, siempre activas y cerradas
    vetar_clases: ['A'],                       // en clase A no se vuela VFR
    vetar_grupos: [],                          // grupos que el piloto no quiere cruzar: 'ctr', 'tma', 'radio', 'd', 'r' (ver grupoEspacio en datos.js), y 'notam'
    abrir: [],                                 // nombres que el piloto abre a mano (tiene permiso, o sabe que no están activas)
    vetar: [],                                 // nombres que el piloto cierra a mano
    // recargo en el coste por pasar dentro. Las peligrosas (D), «evitar si se puede» (Agustín, 24/12/2026): cada NM dentro
    // cuesta como 11, así que solo se cruzan si rodearlas sale mucho más largo; y se avisa. Para cerrarlas, 'd' en vetar_grupos.
    // Las R y TSA cuentan igual si el piloto las permite (quitándolas de vetar_tipos).
    penalizar: {d: 10, r: 10, tsa: 10, notam: 10, ctr: 0.3, tma: 0.05, rmz: 0.1, fauna: 0.3, dep: 0.1},
  },
};

class Monticulo {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(k, v) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = k; V[i] = v;
    }
    return top;
  }
}

const fusiona = (base, x) => ({...base, ...(x || {}), obstaculos: {...base.obstaculos, ...(x?.obstaculos || {})}, espacios: {...base.espacios, ...(x?.espacios || {}), penalizar: {...base.espacios.penalizar, ...(x?.espacios?.penalizar || {})}}});

const TIPO_OBS = {E: 'un aerogenerador', T: 'una torre', A: 'una antena', B: 'un edificio', C: 'una chimenea', G: 'una grúa', P: 'un mástil', R: 'un puente', S: 'un tendido eléctrico', K: 'una torre de control'};

class ErrorRuta extends Error { constructor(motivo, msg, mas = {}) { super(msg); this.motivo = motivo; this.mas = mas; } }

/**
 * entrada: {origen, destino, salida_utc, avion, restricciones, objetivo: {peso_tiempo}, malla?: {celda_nm, franjas_nm}}
 * prov: {datos (de datos.js), terreno, viento}
 * Devuelve el objeto de salida (ver README). Nunca lanza por un caso sin ruta: devuelve {ok: false, motivo, error}.
 */
export async function rutaOptima(entrada, prov) {
  const t0ms = Date.now();
  try { return await calcula(entrada, prov, t0ms); }
  catch (e) { if (e instanceof ErrorRuta) return {ok: false, motivo: e.motivo, error: e.message, ...e.mas}; throw e; }
}

async function calcula(entrada, {datos, terreno, viento}, t0ms) {
  const avisos = [];
  const R = fusiona(DEFECTOS, entrada.restricciones);
  if (!(typeof R.margen_terreno_ft === 'number' && R.margen_terreno_ft >= 0)) throw new ErrorRuta('entrada', 'Falta la altura mínima sobre el terreno (restricciones.margen_terreno_ft).');
  let av; try { const n = normalizaAvion(entrada.avion); av = n.avion; avisos.push(...n.avisos); } catch (e) { throw new ErrorRuta('entrada', e.message); }
  const w = entrada.objetivo?.peso_tiempo ?? 1;
  if (!(w >= 0 && w <= 1)) throw new ErrorRuta('entrada', 'objetivo.peso_tiempo va de 0 (lo que menos gasta) a 1 (lo más rápido).');
  // un extremo puede ser un punto por el que se pasa volando: {id, nombre, lat, lon, via: true} (rutaMejor, entrada.por). Se empieza a entrada.desde_alt_ft y se acaba a la altitud que convenga
  const busca = c => { if (c?.via) return {...c, icao: null, elev_ft: null, combustible: null}; const a = datos.porClave.get(String(c || '').toUpperCase()); if (!a) throw new ErrorRuta('entrada', `No conozco el aeródromo «${c}».`); return a; };
  const A = busca(entrada.origen), B = busca(entrada.destino);
  if (A === B) throw new ErrorRuta('entrada', 'El origen y el destino son el mismo aeródromo.');
  const salida = Date.parse(entrada.salida_utc);
  if (!Number.isFinite(salida)) throw new ErrorRuta('entrada', 'Falta la hora de salida (salida_utc, en ISO 8601 con zona: 2026-12-26T09:00Z).');

  const reservaL = R.reserva_min / 60 * av.consumoMaxCrucero, utilL = av.util_l - reservaL - (entrada.gastado_l || 0);
  if (utilL <= 0) throw new ErrorRuta('autonomia', `La reserva de ${R.reserva_min} min (${reservaL.toFixed(1)} L) se come todo el combustible utilizable.`);

  // Sol: VFR de día
  let limiteDia = Infinity, sol = null;
  if (R.solo_dia) {
    const so = ortoOcaso(A.lat, A.lon, salida), sd = ortoOcaso(B.lat, B.lon, salida);
    if (!so || !sd) throw new ErrorRuta('dato', 'No se ha podido calcular el orto y el ocaso.');
    sol = {orto_origen_utc: new Date(so.orto).toISOString(), ocaso_destino_utc: new Date(sd.ocaso).toISOString()};
    if (salida < so.orto) throw new ErrorRuta('noche', `La salida es antes del orto en ${A.icao || A.id} (${sol.orto_origen_utc.slice(11, 16)} UTC).`);
    limiteDia = sd.ocaso - R.margen_ocaso_min * 6e4;
    if (salida >= limiteDia) throw new ErrorRuta('noche', `La salida es después del ocaso en el destino (${sol.ocaso_destino_utc.slice(11, 16)} UTC).`);
  }

  // celdas de 1 NM hasta 250 NM; más lejos, de 2 NM y, si no hay paso, otra vez de 1 NM (la de 2 NM veta de más en los pasillos estrechos)
  const D = distNm(A, B), celdas = entrada.malla?.celda_nm ? [entrada.malla.celda_nm] : D <= 250 ? [1] : [2, 1];
  const franjas = entrada.malla?.franjas_nm ?? [20, 45, 90];
  // notam: {zonas: [{id, nombre, tipo, anillos, inf, sup, lo, hi, ventanas: [[ms, ms]], texto}], dudosos: [{…, inf: null si no se sabe la altura, desde, hasta, duda}]}; sin él, se dice que no se han mirado
  const ctx = {notam: entrada.notam || null, gastadoL: entrada.gastado_l || 0, desdeAlt: A.via ? entrada.desde_alt_ft : null, PISO: entrada.malla?.piso_ft ?? PISO_DEF, A, B, D, R, av, w, salida, limiteDia, orto_utc: sol?.orto_origen_utc, utilL, reservaL, datos, terreno, viento, avisos};
  let ult = null;
  fuera: for (const W of franjas) for (const celda of celdas) {
    const m = await montaMalla(ctx, celda, W);
    const r = buscaConDiagnostico(ctx, m);
    if (r.ok) return construyeSalida(ctx, m, r, t0ms, sol);
    ult = r;
    if (r.motivo !== 'sin_paso' || r.nubes) break fuera;     // ensanchar o afinar solo ayuda si no había paso (y no, si lo que lo cierra son las nubes)
  }
  // sin paso: un último intento con celdas de 0,5 NM. El veto cierra entera la celda que toca un espacio, y con celdas
  // de 1 NM eso deja hasta 1 NM de colchón: entre dos zonas cercanas se cierran huecos por los que sí se pasa (incidencia #8).
  if (ult.motivo === 'sin_paso' && !ult.nubes && !entrada.malla?.celda_nm && D <= 250) {
    const m = await montaMalla(ctx, 0.5, 20), r = buscaConDiagnostico(ctx, m);
    if (r.ok) return construyeSalida(ctx, m, r, t0ms, sol);
  }
  // sin paso con el margen pedido: ¿lo habría con 500 ft (el mínimo de SERA fuera de poblado)? Se dice, no se cambia.
  if (ult.motivo === 'sin_paso' && !ult.nubes && R.margen_terreno_ft > 500 && entrada.opciones?.sugerir_margen !== false) {
    const ctx2 = {...ctx, R: {...R, margen_terreno_ft: 500}, avisos: []};
    const m2 = await montaMalla(ctx2, 1, 45), r2 = buscaConDiagnostico(ctx2, m2);
    if (r2.ok) ult = {...ult, error: `${ult.error} Con 500 ft de margen sobre el terreno sí hay paso.`};
  }
  throw new ErrorRuta(ult.motivo, ult.error, ult.llegada_utc ? {llegada_utc: ult.llegada_utc, ocaso_utc: ult.ocaso_utc, orto_utc: ult.orto_utc} : ult.cierran ? {cierran: ult.cierran} : {});
}

// ---------------------------------------------------------------- malla

async function montaMalla(ctx, c, W) {
  const {PISO, A, B, R, av, datos, terreno, viento, salida} = ctx;
  const lat0 = (A.lat + B.lat) / 2, kx = Math.cos(lat0 * Math.PI / 180) * 60;
  const bx = (B.lon - A.lon) * kx, by = (B.lat - A.lat) * 60, Dxy = Math.hypot(bx, by), ux = bx / Dxy, uy = by / Dxy;
  const aUV = (lat, lon) => { const x = (lon - A.lon) * kx, y = (lat - A.lat) * 60; return [x * ux + y * uy, -x * uy + y * ux]; };
  const deUV = (u, v) => ({lat: A.lat + (u * uy + v * ux) / 60, lon: A.lon + (u * ux - v * uy) / kx});
  const marg = Math.min(W, 15), umin = -marg, ni = Math.ceil((Dxy + 2 * marg) / c), nj = 2 * Math.ceil(W / c), vmin = -nj * c / 2;
  const N = ni * nj, celdaDe = (u, v) => { const i = Math.floor((u - umin) / c), j = Math.floor((v - vmin) / c); return i < 0 || j < 0 || i >= ni || j >= nj ? -1 : i * nj + j; };
  const centro = new Array(N);
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) centro[i * nj + j] = deUV(umin + (i + 0.5) * c, vmin + (j + 0.5) * c);
  const esquinas = [deUV(umin, vmin), deUV(umin, vmin + nj * c), deUV(umin + ni * c, vmin), deUV(umin + ni * c, vmin + nj * c)];
  const caja = {s: Math.min(...esquinas.map(p => p.lat)) - 0.02, n: Math.max(...esquinas.map(p => p.lat)) + 0.02,
    o: Math.min(...esquinas.map(p => p.lon)) - 0.02, e: Math.max(...esquinas.map(p => p.lon)) + 0.02};

  // relieve: máximo y mínimo de cada celda, en ft
  await terreno.prepara(caja);
  const tMax = new Float32Array(N).fill(-Infinity), tMin = new Float32Array(N).fill(Infinity);
  terreno.recorre(caja, (lat, lon, e) => {
    const [u, v] = aUV(lat, lon), k = celdaDe(u, v); if (k < 0) return;
    const f = e * FT_POR_M; if (f > tMax[k]) tMax[k] = f; if (f < tMin[k]) tMin[k] = f;
  });
  for (let k = 0; k < N; k++) if (tMax[k] === -Infinity) { const p = centro[k], f = terreno.elev(p.lat, p.lon) * FT_POR_M; tMax[k] = tMin[k] = f; }

  // viento: hasta el ocaso o hasta lo que da de sí el depósito, lo que llegue antes
  const finVuelo = Math.min(ctx.limiteDia, salida + (av.util_l / av.lhMin) * 3600e3) + 3600e3;
  await viento.prepara(caja, salida, finVuelo);

  // pisos
  const elevA = A.elev_ft ?? terreno.elev(A.lat, A.lon) * FT_POR_M, elevB = B.elev_ft ?? terreno.elev(B.lat, B.lon) * FT_POR_M;
  if (A.elev_ft == null && !A.via) ctx.avisos.push(`${A.icao || A.id} ${A.elev_dudosa ? 'tiene una elevación publicada dudosa, que no casa con el relieve' : 'no tiene elevación publicada'}: se toma la del relieve (${Math.round(elevA)} ft).`);
  if (B.elev_ft == null && !B.via) ctx.avisos.push(`${B.icao || B.id} ${B.elev_dudosa ? 'tiene una elevación publicada dudosa, que no casa con el relieve' : 'no tiene elevación publicada'}: se toma la del relieve (${Math.round(elevB)} ft).`);
  const k0 = Math.floor(Math.min(elevA, elevB) / PISO), techo = Math.max(Math.min(av.techo_ft, R.alt_max_ft ?? Infinity, VFR_MAX_FT), ctx.desdeAlt != null ? Math.ceil(ctx.desdeAlt / PISO) * PISO : 0);      // (si se empieza volando por encima del tope, la malla llega hasta ahí: si no, esa altitud no se comprobaba)
  const k1 = Math.floor(techo / PISO), NK = k1 - k0 + 1;
  if (NK < 2) throw new ErrorRuta('sin_paso', `El techo de ${Math.round(techo)} ft no deja volar por encima de los aeródromos.`);
  const cA = celdaDe(...aUV(A.lat, A.lon)), cB = celdaDe(...aUV(B.lat, B.lon));
  const kSueloA = Math.ceil(elevA / PISO), kSueloB = Math.ceil(elevB / PISO);

  // rutas VFR publicadas (ENAIRE, solo España): por dentro de ellas, hasta su altitud, se puede cruzar un espacio
  // que solo está cerrado por ser de clase A (los TMA de Madrid, Barcelona…), y basta con 500 ft sobre el relieve
  const pasillo = new Float32Array(N).fill(-Infinity), pasillosUsables = [], pasilloNom = new Map();   // celda → Set(nombre de la ruta)
  for (const r of datos.rutas || []) {
    const b = r.caja; if (b.n < caja.s || b.s > caja.n || b.e < caja.o || b.o > caja.e) continue;
    let toca = false;
    for (const tr of r.trazos) for (let i = 0; i < tr.length - 1; i++) {
      const a = {lat: tr[i][0], lon: tr[i][1]}, z = {lat: tr[i + 1][0], lon: tr[i + 1][1]}, n = Math.max(1, Math.ceil(distNm(a, z) / 0.25));
      for (let t = 0; t <= n; t++) {
        const q = entre(a, z, t / n), k = celdaDe(...aUV(q.lat, q.lon)); if (k < 0) continue;
        const tope = r.ref === 'agl' ? tMin[k] + r.alt_ft : r.alt_ft;
        if (tope > pasillo[k]) pasillo[k] = tope; toca = true;
        if (r.nombre) { let ns = pasilloNom.get(k); if (!ns) pasilloNom.set(k, ns = new Set()); ns.add(r.nombre); }
      }
    }
    if (toca) pasillosUsables.push(r);
  }
  const margenPasillo = Math.min(R.margen_terreno_ft, 500);

  // obstáculos: en cada celda, los que quedan a menos de radio_nm de alguno de sus puntos, y la altitud que piden (la punta más alta + margen)
  const obs = new Map(), oMin = new Float32Array(N).fill(-Infinity), RO = R.obstaculos, rad = RO.radio_nm * 1.05;      // (el 5 %, por lo que se deforma la malla en los viajes largos)
  for (const o of datos.obstaculos?.lista || []) {
    if (o.lat < caja.s - 0.05 || o.lat > caja.n + 0.05 || o.lon < caja.o - 0.05 || o.lon > caja.e + 0.05) continue;
    const [u, v] = aUV(o.lat, o.lon), x = u - umin, y = v - vmin;
    for (let i = Math.max(0, Math.floor((x - rad) / c)); i <= Math.min(ni - 1, Math.floor((x + rad) / c)); i++) for (let j = Math.max(0, Math.floor((y - rad) / c)); j <= Math.min(nj - 1, Math.floor((y + rad) / c)); j++) {
      if (Math.hypot(x - Math.max(i * c, Math.min(x, (i + 1) * c)), y - Math.max(j * c, Math.min(y, (j + 1) * c))) > rad) continue;
      const k = i * nj + j, l = obs.get(k); if (l) l.push(o); else obs.set(k, [o]); oMin[k] = Math.max(oMin[k], o.cima + RO.margen_ft);
    }
  }

  // sobre el agua: no alejarse de tierra más de lo que se llega planeando (si el avión trae su fineza)
  const mar = new Uint8Array(N), distTierra = new Float32Array(N).fill(Infinity);
  // mar: toda la celda por debajo de −1 m (Terrarium da la batimetría en negativo; la tierra baja de la costa queda en 0 o más)
  for (let k = 0; k < N; k++) mar[k] = tMax[k] < -3.3 ? 1 : 0;
  { // distancia a la celda de tierra más cercana (dentro de la malla), por barrido en dos pasadas
    for (let k = 0; k < N; k++) if (!mar[k]) distTierra[k] = 0;
    const d1 = c, d2 = c * Math.SQRT2, f = (i, j) => i * nj + j;
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { let v = distTierra[f(i, j)];
      if (i) { v = Math.min(v, distTierra[f(i - 1, j)] + d1); if (j) v = Math.min(v, distTierra[f(i - 1, j - 1)] + d2); if (j < nj - 1) v = Math.min(v, distTierra[f(i - 1, j + 1)] + d2); }
      if (j) v = Math.min(v, distTierra[f(i, j - 1)] + d1); distTierra[f(i, j)] = v; }
    for (let i = ni - 1; i >= 0; i--) for (let j = nj - 1; j >= 0; j--) { let v = distTierra[f(i, j)];
      if (i < ni - 1) { v = Math.min(v, distTierra[f(i + 1, j)] + d1); if (j < nj - 1) v = Math.min(v, distTierra[f(i + 1, j + 1)] + d2); if (j) v = Math.min(v, distTierra[f(i + 1, j - 1)] + d2); }
      if (j < nj - 1) v = Math.min(v, distTierra[f(i, j + 1)] + d1); distTierra[f(i, j)] = v; }
  }
  const fineza = R.sobre_agua === 'libre' ? null : av.fineza;
  if (R.sobre_agua !== 'libre' && !fineza && mar.some(x => x)) ctx.avisos.push('Hay mar en la zona y el avión no trae su fineza (avion.fineza): no se ha limitado lo que se aleja de la costa.');
  const aguaOk = (k, alt) => !fineza || !mar[k] || alt / 6076.12 * fineza >= distTierra[k];

  // espacios aéreos: qué pisos de qué celdas quedan vetados o recargados
  const E = R.espacios, vetoTipo = new Set(E.vetar_tipos), vetoClase = new Set(E.vetar_clases), vetoGrupo = new Set(E.vetar_grupos);
  const abrir = new Set(E.abrir.map(s => s.toUpperCase())), cerrar = new Set(E.vetar.map(s => s.toUpperCase()));
  const veto = new Uint8Array(N * NK), recargo = new Float32Array(N * NK), nombresRecargo = new Map();   // idx → Set(nombre)
  const nombresVeto = new Map(), enD = new Uint8Array(N * NK);                                                                          // celda → Set(nombre)
  const usados = {vetados: [], evitados: []}, grupoVeto = new Map(), dentro = [], mv = R.margen_vertical_espacios_ft;
  const contienePunto = (x, p) => x.anillos.some(r => dentroAnillo(p.lat, p.lon, r));
  for (const x of datos.espacios) {
    const b = x.caja; if (b.n < caja.s || b.s > caja.n || b.e < caja.o || b.o > caja.e) continue;
    const nom = x.nombre.toUpperCase();
    const grupo = grupoEspacio(x), porClase = !!x.clase && vetoClase.has(x.clase);
    const vetado = cerrar.has(nom) || (!abrir.has(nom) && (vetoGrupo.has(grupo) || vetoTipo.has(x.tipo) || (x.clase && vetoClase.has(x.clase))));
    const soloPorClase = vetado && !cerrar.has(nom) && !vetoTipo.has(x.tipo) && !vetoGrupo.has(grupo);      // lo que un pasillo VFR puede cruzar
    let pen = vetado ? 0 : (E.penalizar[x.tipo === 'otras' ? grupo : x.tipo] || 0);
    if (!vetado && !pen) continue;
    if (vetado) grupoVeto.set(x.nombre, cerrar.has(nom) ? 'mano' : porClase ? 'a' : grupo);       // qué tendría que permitir el piloto para abrirlo
    // espacio que contiene un aeródromo extremo: si es evitable, no se recarga (hay que entrar o salir), pero se dice que se cruza; si está vetado hasta el suelo, no hay ruta
    let enExtremo = false;
    for (const [ad, elev] of [[A, elevA], [B, elevB]]) if (contienePunto(x, ad)) {
      enExtremo = true;
      if (vetado && limiteAmsl(x.inf, elev) <= elev + 500) dentro.push([ad, x]);         // ni siquiera deja el circuito por debajo
    }
    if (!vetado && enExtremo) pen = 0;
    // celdas que toca
    const cs = [[b.s, b.o], [b.s, b.e], [b.n, b.o], [b.n, b.e]].map(([la, lo]) => aUV(la, lo));
    const i0 = Math.max(0, Math.floor((Math.min(...cs.map(p => p[0])) - umin) / c)), i1 = Math.min(ni - 1, Math.floor((Math.max(...cs.map(p => p[0])) - umin) / c));
    const j0 = Math.max(0, Math.floor((Math.min(...cs.map(p => p[1])) - vmin) / c)), j1 = Math.min(nj - 1, Math.floor((Math.max(...cs.map(p => p[1])) - vmin) / c));
    let toca = false;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const q = [deUV(umin + i * c, vmin + j * c), deUV(umin + (i + 1) * c, vmin + j * c), deUV(umin + (i + 1) * c, vmin + (j + 1) * c), deUV(umin + i * c, vmin + (j + 1) * c)].map(p => [p.lat, p.lon]);
      if (!x.anillos.some(r => anilloTocaCuadro(r, q))) continue;
      const k = i * nj + j, inf = limiteAmsl(x.inf, tMin[k]) - mv, sup = limiteAmsl(x.sup, tMax[k]) + mv;
      for (let p = 0; p < NK; p++) {
        const alt = (k0 + p) * PISO; if (alt < inf || alt > sup) continue;
        // en una ruta VFR publicada: se cruza la clase A; y, si se evita lo controlado, se puede ir justo por debajo de su suelo, sin el colchón
        if (alt <= pasillo[k] && (soloPorClase || (vetado && (grupo === 'ctr' || grupo === 'tma') && alt <= inf + mv))) continue;
        toca = true;
        if (vetado) { veto[k * NK + p] = 1; let s = nombresVeto.get(k); if (!s) nombresVeto.set(k, s = new Set()); s.add(x.nombre); }
        else { recargo[k * NK + p] += pen; if (grupo === 'd' || grupo === 'r') enD[k * NK + p] = 1; let s = nombresRecargo.get(k * NK + p); if (!s) nombresRecargo.set(k * NK + p, s = new Set()); s.add(x.nombre); }
      }
    }
    if (toca || !vetado && enExtremo) (vetado ? usados.vetados : usados.evitados).push(x);
  }
  if (dentro.length) {        // todos de una vez, para que el piloto sepa de golpe qué tendría que permitir
    const t = dentro.slice(0, 4).map(([ad, x]) => `${ad.icao || ad.id} está dentro de «${x.nombre}» (${x.tipo === 'otras' ? '' : x.tipo.toUpperCase()}${x.clase ? `${x.tipo === 'otras' ? '' : ', '}clase ${x.clase}` : ''}, de ${x.inf_txt} a ${x.sup_txt})`);
    throw new ErrorRuta('espacio', `${t.join('; ')}, que ${dentro.length === 1 ? 'está cerrado' : 'están cerrados'}. Si tienes permiso o sabes que no está activo, ábrelo en restricciones.espacios.abrir.`, {cierran: [...new Set(dentro.map(([, x]) => grupoVeto.get(x.nombre)))], dentro: dentro.map(([ad, x]) => ({campo: ad.icao || ad.nombre || ad.id, nombre: x.nombre, grupo: grupoVeto.get(x.nombre)}))});
  }

  // NOTAM con zona (entrada.notam.zonas, de app/notam.js). No cierran siempre: solo a su hora, así que van aparte del veto, y se miran con la hora a la que se pasa.
  // Con 'notam' en vetar_grupos cierran; si no, se rodean como las D. tipo 'cierre': restringida, prohibida o reservada; 'aviso': drones, paracaidistas, ejercicios…
  const nt = new Map(), NZ = ctx.notam?.zonas || [], mg = R.notam_margen_min * 6e4, evitaN = vetoGrupo.has('notam'), notamCerca = [], dentroN = [];
  for (const x of NZ) {
    const cs0 = x.caja ||= (a => ({s: Math.min(...a.map(p => p[0])), n: Math.max(...a.map(p => p[0])), o: Math.min(...a.map(p => p[1])), e: Math.max(...a.map(p => p[1]))}))(x.anillos.flat());
    if (cs0.n < caja.s || cs0.s > caja.n || cs0.e < caja.o || cs0.o > caja.e || !x.ventanas.some(([a, z]) => z + mg >= salida && a - mg <= finVuelo)) continue;
    let cierra = evitaN && !abrir.has(x.nombre.toUpperCase()), exento = false;
    for (const [ad, elev, t0, t1] of [[A, elevA, salida, salida], [B, elevB, salida + ctx.D / (av.tasMax + viento.maxKt()) * 3600e3, finVuelo]]) if (!ad.via && contienePunto(x, ad) && limiteAmsl(x.inf, elev) <= elev + 500) {
      if (!cierra || x.tipo === 'aviso') exento = true;                                             // hay que entrar o salir: se dice, no se cierra
      else if (x.ventanas.some(([a, z]) => a - mg <= t0 && z + mg >= t1)) dentroN.push([ad, x]);      // cerrada todo el rato en el que se podría salir o llegar
    }
    if (exento) cierra = false;
    if (cierra) { grupoVeto.set(x.nombre, 'notam'); notamCerca.push(x.id); }
    const z = {x, cierra, pen: exento ? 0 : E.penalizar.notam || 0}, cs = [[cs0.s, cs0.o], [cs0.s, cs0.e], [cs0.n, cs0.o], [cs0.n, cs0.e]].map(([la, lo]) => aUV(la, lo));
    const i0 = Math.max(0, Math.floor((Math.min(...cs.map(p => p[0])) - umin) / c)), i1 = Math.min(ni - 1, Math.floor((Math.max(...cs.map(p => p[0])) - umin) / c));
    const j0 = Math.max(0, Math.floor((Math.min(...cs.map(p => p[1])) - vmin) / c)), j1 = Math.min(nj - 1, Math.floor((Math.max(...cs.map(p => p[1])) - vmin) / c));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * nj + j, q = [deUV(umin + i * c, vmin + j * c), deUV(umin + (i + 1) * c, vmin + j * c), deUV(umin + (i + 1) * c, vmin + (j + 1) * c), deUV(umin + i * c, vmin + (j + 1) * c)].map(p => [p.lat, p.lon]);
      if (k === cA && !A.via ? !contienePunto(x, A) : k === cB && !B.via ? !contienePunto(x, B) : !x.anillos.some(r => anilloTocaCuadro(r, q))) continue;      // (en la celda de un campo, solo si el campo está dentro)
      const e = {z, inf: limiteAmsl(x.inf, tMin[k]) - mv, sup: limiteAmsl(x.sup, tMax[k]) + mv}, l = nt.get(k); if (l) l.push(e); else nt.set(k, [e]);
      if (cierra) { let s = nombresVeto.get(k); if (!s) nombresVeto.set(k, s = new Set()); s.add(x.nombre); }
    }
  }
  if (dentroN.length) throw new ErrorRuta('espacio', `${dentroN.slice(0, 3).map(([ad, x]) => `${ad.icao || ad.nombre} está dentro del ${x.nombre} (de ${x.lo} a ${x.hi}), activo a esa hora`).join('; ')}.`, {cierran: ['notam']});
  // lo que cuesta estar en la celda k, piso p, a la hora t (ms): 0, el recargo, o Infinity si está cerrado
  const notamEn = (k, p, t) => { const l = nt.get(k); if (!l) return 0; const alt = (k0 + p) * PISO; let r = 0;
    for (const {z, inf, sup} of l) if (alt >= inf && alt <= sup && (z.cierra || z.pen) && z.x.ventanas.some(([a, b]) => t >= a - mg && t <= b + mg)) { if (z.cierra) return Infinity; r += z.pen; } return r; };

  // barrera: {lat, lon}. Cierra el lado de la recta en el que está ese punto, a su altura: así opciones.js busca el rodeo por el otro lado
  if (R.barrera) { const [ub, vb] = aUV(R.barrera.lat, R.barrera.lon), lado = Math.sign(vb) || 1;
    for (let i = 0; i < ni; i++) if (Math.abs(umin + (i + 0.5) * c - ub) <= c) for (let j = 0; j < nj; j++) if ((vmin + (j + 0.5) * c) * lado > 0) veto.fill(1, (i * nj + j) * NK, (i * nj + j + 1) * NK); }

  // ¿se puede estar en la celda k, piso p?
  // En la celda del aeródromo basta con estar por encima de él; en las ocho de alrededor, por encima del relieve
  // (al despegar y al aterrizar no se exige la altura mínima: SERA.5005 f). Más allá, relieve + margen del piloto.
  const anillo = new Uint8Array(N), ij = k => [(k / nj) | 0, k % nj];
  for (const c0 of [A.via ? -1 : cA, B.via ? -1 : cB]) { if (c0 < 0) continue; const [i0, j0] = ij(c0); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const i = i0 + di, j = j0 + dj; if (i >= 0 && j >= 0 && i < ni && j < nj) anillo[i * nj + j] = 1; } }
  const valido = (k, p) => {
    if (p < 0 || p >= NK || veto[k * NK + p]) return false;
    const alt = (k0 + p) * PISO;
    if (k === cA && !A.via) return alt >= elevA;
    if (k === cB && !B.via) return alt >= elevB;
    if (!aguaOk(k, alt)) return false;
    if (anillo[k]) return alt >= tMax[k];
    if (alt < oMin[k]) return false;      // (junto a los campos no se exige, como la altura mínima: se dice en la salida)
    if (alt <= pasillo[k]) return alt >= tMax[k] + margenPasillo;
    return alt >= tMax[k] + R.margen_terreno_ft && alt >= R.alt_min_ft;
  };
  const decl = new Float32Array(N).fill(NaN), fechaDecl = salida;
  const declDe = k => { if (Number.isNaN(decl[k])) decl[k] = declinacion(centro[k].lat, centro[k].lon, 0, fechaDecl); return decl[k]; };
  const tipoDe = new Map(usados.evitados.map(x => [x.nombre, grupoEspacio(x)]));
  return {notamEn, notamCerca, contienePunto, hayNotam: nt.size > 0, obs, oMin, enD, tipoDe, declDe, c, W, ni, nj, N, NK, k0, centro, tMax, tMin, veto, recargo, nombresRecargo, nombresVeto, anillo, techo, valido, pasillo, pasilloNom, margenPasillo, pasillosUsables, aguaOk, cA, cB, kSueloA, kSueloB, elevA, elevB, caja, usados, grupoVeto, aUV, celdaDe};
}

// ---------------------------------------------------------------- búsqueda

/**
 * ¿Se puede llegar? Lo mismo que busca(), pero sin viento, nubes, coste, hora ni combustible: solo si hay por dónde. Todo eso quita pasos y no pone ninguno, así que si aquí no se llega
 * no hay ruta, y se sabe en una fracción de segundo y no en minutos (#109: demostrar un «no hay paso» era casi toda la espera). null: se llega; si no, las casillas alcanzadas.
 */
function inalcanzable(ctx, m) {
  const {N, NK, nj, ni, k0, valido, cA, cB, kSueloA, elevB} = m, {PISO, B} = ctx, meta = B.via ? NK : Math.floor((elevB + 1500) / PISO) - k0;
  const ini = cA * NK + (ctx.desdeAlt != null ? Math.min(NK - 1, Math.round(ctx.desdeAlt / PISO) - k0) : kSueloA - k0), cerrado = new Uint8Array(N * NK), libre = new Uint8Array(N * NK), P = [ini]; cerrado[ini] = 1;
  const v = (k, p) => { if (p < 0 || p >= NK) return false; const s = k * NK + p; return (libre[s] ||= valido(k, p) ? 1 : 2) === 1; }, mete = s => { if (!cerrado[s]) { cerrado[s] = 1; P.push(s); } };
  while (P.length) {
    const s = P.pop(), k = (s / NK) | 0, p = s % NK, i = (k / nj) | 0, j = k % nj; if (k === cB && p <= meta) return null;
    for (const q of [p - 1, p + 1]) if (v(k, q)) mete(k * NK + q);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i2 = i + di, j2 = j + dj; if (!di && !dj || i2 < 0 || j2 < 0 || i2 >= ni || j2 >= nj) continue; const k2 = i2 * nj + j2, a = i2 * nj + j, b = i * nj + j2; if (!v(k2, p)) continue;
      for (let q = p - 2; q <= p + 2; q++) if (!cerrado[k2 * NK + q] && v(k2, q) && v(k, q) && (!(di && dj) || v(a, p) && v(a, q) && v(b, p) && v(b, q))) mete(k2 * NK + q);
    }
  }
  return cerrado;
}

const sinPaso = (ctx, m, cerrado) => { const F = frontera(ctx, m, cerrado); return {cierran: F.cierran, error: `No hay paso entre ${ctx.A.icao || ctx.A.id} y ${ctx.B.icao || ctx.B.id} con estas restricciones, buscando ${m.W} NM a cada lado de la recta y hasta ${Math.round((m.k0 + m.NK - 1) * ctx.PISO)} ft. ${F.texto}`}; };

function buscaConDiagnostico(ctx, m) {
  const no = inalcanzable(ctx, m); if (no) return {ok: false, motivo: 'sin_paso', ...sinPaso(ctx, m, no)};
  const r = busca(ctx, m, ctx.w, true);
  if (r.ok) return r;
  // ¿hay paso aunque no quepa en el depósito ni en el día?
  const libre = busca(ctx, m, ctx.w, false);
  if (!libre.ok) {
    // ¿lo cierran las nubes? Si sin ese límite hay paso, se dice eso y no «el relieve y los espacios», que confunde (LEBG–LEVD, 01/01/2027: el 73 % de cielo cubierto)
    if (ctx.R.nubes_max_pct != null && libre.nubes) {
      const R0 = ctx.R; ctx.R = {...R0, nubes_max_pct: null}; let sin; try { sin = busca(ctx, m, ctx.w, false); } finally { ctx.R = R0; }
      if (sin.ok) return {ok: false, motivo: 'sin_paso', nubes: true, cierran: ['nubes'], error: `No hay paso entre ${ctx.A.icao || ctx.A.id} y ${ctx.B.icao || ctx.B.id} por las nubes: por donde se podría ir, la previsión da más del ${R0.nubes_max_pct} % del cielo cubierto a la hora de paso. Sin contar las nubes, saldría. Prueba a salir a otra hora, o mira la previsión.`};
    }
    return {ok: false, motivo: 'sin_paso', error: libre.error, cierran: libre.cierran};
  }
  if (ctx.w > 0) {                                          // la más rápida no cabe: ¿cabe la que menos gasta?
    const eco = busca(ctx, m, 0, true);
    if (eco.ok) { ctx.avisos.push('La ruta más rápida no cabe en la autonomía o en el día: se da la que menos combustible gasta.'); return eco; }
  }
  const litros = libre.combustible, llegada = ctx.salida + libre.tiempo * 3600e3;
  if (litros > ctx.utilL) return {ok: false, motivo: 'autonomia', error: `No llega sin repostar: necesita unos ${litros.toFixed(0)} L y solo hay ${ctx.utilL.toFixed(0)} L utilizables dejando ${ctx.R.reserva_min} min de reserva.`};
  return {ok: false, motivo: 'noche', error: `Llegaría hacia las ${new Date(llegada).toISOString().slice(11, 16)} UTC, después del ocaso en el destino (${new Date(ctx.limiteDia).toISOString().slice(11, 16)} UTC).`, llegada_utc: new Date(llegada).toISOString(), ocaso_utc: new Date(ctx.limiteDia).toISOString(), orto_utc: ctx.orto_utc};
}

function busca(ctx, m, w, conLimites) {
  const {PISO, av, R, viento, B, D, salida} = ctx, {N, NK, nj, ni, k0, centro, valido, recargo, cA, cB, kSueloA, kSueloB, elevB} = m;
  const S = N * NK, g = new Float64Array(S).fill(Infinity), tH = new Float64Array(S), fL = new Float64Array(S), padre = new Int32Array(S).fill(-1), cerrado = new Uint8Array(S);
  const tasRef = av.crucero(3000).tas_kt, tRef = D / tasRef, fRef = tRef * av.crucero(3000).consumo_lh;
  const vMax = av.tasMax + viento.maxKt(), coste = (t, f) => w * t / tRef + (1 - w) * f / fRef;
  const dRest = new Float32Array(N); for (let k = 0; k < N; k++) dRest[k] = distNm(centro[k], B);
  const h = k => { const t = dRest[k] / vMax; return coste(t, t * av.lhMin); };
  const memo = new Map(); let nubes = 0;      // nubes: cuántos pasos se han descartado por el cielo cubierto (para explicar un «no hay paso»)
  const vientoEn = (k, p, tms) => {
    const q = Math.round(tms / 9e5), clave = (k * NK + p) * 4096 + (q & 4095);
    let x = memo.get(clave); if (!x) { x = viento.en(centro[k].lat, centro[k].lon, (k0 + p) * PISO, q * 9e5); memo.set(clave, x); }
    return x;
  };
  const pSueloA = ctx.desdeAlt != null ? Math.min(NK - 1, Math.round(ctx.desdeAlt / PISO) - k0) : kSueloA - k0, pMetaB = B.via ? NK : Math.floor((elevB + 1500) / PISO) - k0, pSueloB = kSueloB - k0;
  const ini = cA * NK + pSueloA;
  g[ini] = 0; tH[ini] = 0; fL[ini] = 0;
  const H = new Monticulo(); H.push(h(cA), ini);
  let explorados = 0, mejorMeta = -1;
  const relaja = (de, a, dt, df) => {
    if (cerrado[a]) return; const nz = m.hayNotam ? m.notamEn((a / NK) | 0, a % NK, salida + (tH[de] + dt) * 3600e3) : 0; if (nz === Infinity) return;
    const t = tH[de] + dt, f = fL[de] + df, gg = g[de] + coste(dt, df) * (1 + recargo[a] + nz);
    if (gg >= g[a]) return;
    if (conLimites) {
      const k = (a / NK) | 0, opt = dRest[k] / vMax;
      if (f + opt * av.lhMin > ctx.utilL) return;
      if (salida + (t + opt) * 3600e3 > ctx.limiteDia) return;
    }
    g[a] = gg; tH[a] = t; fL[a] = f; padre[a] = de; H.push(gg + h((a / NK) | 0), a);
  };
  const VEC = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  while (H.size) {
    const s = H.pop(); if (cerrado[s]) continue; cerrado[s] = 1; explorados++;
    const k = (s / NK) | 0, p = s % NK, i = (k / nj) | 0, j = k % nj, alt = (k0 + p) * PISO, tms = salida + tH[s] * 3600e3, libre = m.hayNotam ? (kk, q) => valido(kk, q) && m.notamEn(kk, q, tms) !== Infinity : valido;
    if (k === cB && p <= pMetaB) { mejorMeta = s; break; }
    // subir o bajar sin moverse de la celda (en espiral)
    for (const dp of [1, -1]) {
      const q = p + dp; if (!libre(k, q)) continue;
      const su = av.subida(alt + PISO / 2), dt = PISO / (dp > 0 ? su.fpm : av.bajada.fpm) / 60, lh = dp > 0 ? su.lh : (av.bajada.lh ?? av.crucero(alt).consumo_lh);
      relaja(s, k * NK + q, dt, dt * lh);
    }
    // a las ocho celdas vecinas, manteniendo, subiendo o bajando
    for (const [di, dj] of VEC) {
      const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= ni || j2 >= nj) continue;
      const k2 = i2 * nj + j2, diag = di && dj, kx1 = i2 * nj + j, kx2 = i * nj + j2;
      const d = distNm(centro[k], centro[k2]), derrota = rumbo(centro[k], centro[k2]);
      for (let dp = -2; dp <= 2; dp++) {
        const q = p + dp;
        if (!libre(k2, q) || !libre(k2, p) || !libre(k, q)) continue;
        if (diag && !(libre(kx1, p) && libre(kx1, q) && libre(kx2, p) && libre(kx2, q))) continue;
        const altM = alt + dp * PISO / 2, wv = vientoEn(k2, Math.max(p, q), tms);
        let tas, lh, fpm;
        if (dp > 0) { const su = av.subida(altM); tas = su.kt; lh = su.lh; fpm = su.fpm; }
        else if (dp < 0) { const cr = av.crucero(altM); tas = av.bajada.kt ?? cr.tas_kt; lh = av.bajada.lh ?? cr.consumo_lh; fpm = av.bajada.fpm; }
        else { const cr = av.crucero(alt); tas = cr.tas_kt; lh = cr.consumo_lh; }
        if (R.nubes_max_pct != null && wv.nube > R.nubes_max_pct) { nubes++; continue; }
        if (dp === 0 && R.niveles_semicirculares && alt > m.tMax[k2] + 3000 && !nivelBien(alt, derrota - m.declDe(k2))) continue;
        const tri = trianguloViento(tas, derrota, wv.u, wv.v); if (!tri) continue;
        const dt = dp ? Math.max(d / tri.gs, Math.abs(dp) * PISO / fpm / 60) : d / tri.gs;
        relaja(s, k2 * NK + q, dt, dt * lh);
      }
    }
  }
  if (mejorMeta < 0) return {ok: false, nubes, explorados, ...sinPaso(ctx, m, cerrado)};
  // bajada final hasta el suelo del destino, en el sitio
  const pFin = mejorMeta % NK, tBaj = B.via ? 0 : Math.max(0, pFin - pSueloB) * PISO / av.bajada.fpm / 60;
  const cadena = []; for (let s = mejorMeta; s >= 0; s = padre[s]) cadena.push(s); cadena.reverse();
  return {ok: true, cadena, horas: cadena.map(s => tH[s]), tiempo: tH[mejorMeta] + tBaj, combustible: fL[mejorMeta] + tBaj * (av.bajada.lh ?? av.crucero(elevB).consumo_lh), explorados, w};
}

/** ¿Es el nivel de crucero el que toca a esa derrota magnética? (impares + 500 de 000 a 179, pares + 500 de 180 a 359) */
const nivelBien = (alt, derrotaM) => { const d = ((derrotaM % 360) + 360) % 360, r = ((alt % 2000) + 2000) % 2000; return d < 180 ? r === 1500 : r === 500; };

// Qué cierra el paso: mira las celdas vecinas de lo alcanzado a las que no se ha podido llegar.
function frontera(ctx, m, cerrado) {
  const {N, NK, nj, ni} = m, alc = new Uint8Array(N);
  for (let s = 0; s < N * NK; s++) if (cerrado[s]) alc[(s / NK) | 0] = 1;
  const zonas = new Map(); let relieve = 0, borde = 0;
  for (let k = 0; k < N; k++) if (alc[k]) {
    const i = (k / nj) | 0, j = k % nj;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= ni || j2 >= nj) { borde++; continue; }
      const k2 = i2 * nj + j2; if (alc[k2]) continue;
      for (const z of m.nombresVeto.get(k2) || []) zonas.set(z, (zonas.get(z) || 0) + 1);
      if (!m.anillo[k2] && Math.max(m.tMax[k2] + ctx.R.margen_terreno_ft, m.oMin[k2]) > m.techo) relieve++;
    }
  }
  const orden = [...zonas].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([z]) => z), top = orden.map(z => `«${z}»`);
  const partes = [];
  if (top.length) partes.push(`lo cierran sobre todo ${top.join(', ')}`);
  if (relieve) partes.push(`el relieve o los obstáculos, con ${ctx.R.margen_terreno_ft} ft de margen sobre el terreno, superan el techo de ${m.techo} ft`);
  if (!partes.length) partes.push('lo cierran el relieve con el margen pedido y los espacios cercanos');
  return {cierran: [...new Set(orden.map(z => m.grupoVeto.get(z)))], texto: `Al borde de lo alcanzable, ${partes.join('; ')}. Puedes abrir un espacio en restricciones.espacios.abrir o bajar el margen sobre el terreno.`};
}

// ---------------------------------------------------------------- de la cadena de celdas a la ruta

function construyeSalida(ctx, m, r, t0ms, sol) {
  const {PISO, A, B, R, av, terreno, viento, salida, avisos} = ctx, {NK, k0, centro, cA, cB} = m;
  // 1) puntos 3D; los extremos, en el propio aeródromo
  let pts = r.cadena.map((s, x) => { const k = (s / NK) | 0, p = s % NK, c = k === cA ? A : k === cB ? B : centro[k]; return {lat: c.lat, lon: c.lon, alt: (k0 + p) * PISO, k, t: salida + r.horas[x] * 3600e3}; });
  pts[0].alt = ctx.desdeAlt ?? m.elevA; if (pts.length === 1) pts.push({lat: B.lat, lon: B.lon, alt: B.via ? pts[0].alt : m.elevB, k: cB, t: pts[0].t});
  const ultimo = pts[pts.length - 1]; if (B.via) { /* se llega volando */ } else if (ultimo.alt > m.elevB) pts.push({lat: B.lat, lon: B.lon, alt: m.elevB, k: cB, t: ultimo.t}); else ultimo.alt = m.elevB;
  // 2) tensar en 3D: desde cada punto, saltar al más lejano al que se llegue en línea recta subiendo al principio
  //    (o bajando al final) sin romper el margen sobre el relieve ni entrar en un espacio vetado
  const tasBaj = alt => av.bajada.kt ?? av.crucero(alt).tas_kt;
  const perfil = (a, b) => {                       // → {d, dc (NM subiendo), dd (NM bajando)} o null si el régimen no da
    const d = distNm(a, b), dh = b.alt - a.alt;
    let dc = 0;
    for (let h = a.alt; h < b.alt; h += 250) { const su = av.subida(h + 125), paso = Math.min(250, b.alt - h); dc += paso / su.fpm / 60 * su.kt; }
    const dd = dh < 0 ? -dh / av.bajada.fpm / 60 * tasBaj(a.alt) : 0;
    return dc + dd > d ? null : {d, dc, dd, dh};
  };
  const altEn = (a, P, s) => P.dh > 0 ? a.alt + P.dh * Math.min(1, s / P.dc) : P.dh < 0 ? (s <= P.d - P.dd ? a.alt : a.alt + P.dh * (s - (P.d - P.dd)) / P.dd) : a.alt;
  const ringNm = m.c * 1.5, junto = (q, r = ringNm) => !A.via && distNm(q, A) <= r || !B.via && distNm(q, B) <= r;      // cerca de un campo del que se sale o en el que se aterriza
  const fino = 0.1;             // cada cuántas NM se mira el relieve al enderezar la ruta y al decir por dónde pasa más cerca
  // recargo (CTR, TMA, zonas D…) de un punto: el del piso más caro de los dos que lo rodean
  const recEn = (kq, alt, t) => { let r = 0; for (const pq of [Math.floor(alt / PISO) - k0, Math.ceil(alt / PISO) - k0]) if (pq >= 0 && pq < NK) r = Math.max(r, m.recargo[kq * NK + pq] + (m.hayNotam ? m.notamEn(kq, pq, t) : 0)); return r; };
  // valida → false, o lo que cuesta el atajo: NM más NM recargados (como el A*, que multiplica por 1 + recargo)
  const valida = (a, b) => {
    const P = perfil(a, b); if (!P) return false;
    const n = Math.max(1, Math.ceil(P.d / fino)); let pen = 0;
    for (let i = 0; i <= n; i++) {
      const s = P.d * i / n, q = entre(a, b, i / n), alt = altEn(a, P, s);
      const cerca = junto(q), suelo = terreno.elev(q.lat, q.lon) * FT_POR_M;
      const kq = m.celdaDe(...m.aUV(q.lat, q.lon)); if (kq < 0) return false;
      if (alt < suelo + (cerca ? 0 : alt <= m.pasillo[kq] ? m.margenPasillo : R.margen_terreno_ft)) return false;
      if (!cerca && alt < m.oMin[kq]) for (const o of m.obs.get(kq)) if (alt < o.cima + R.obstaculos.margen_ft && distNm(q, o) <= R.obstaculos.radio_nm) return false;
      if (!cerca && !m.aguaOk(kq, alt)) return false;
      const crucero = P.dh > 0 ? s >= P.dc : P.dh < 0 ? s <= P.d - P.dd : true;
      if (R.niveles_semicirculares && crucero && !cerca && alt > suelo + 3000 && !nivelBien(alt, rumbo(a, b) - m.declDe(kq))) return false;
      if (Math.ceil(alt / PISO) - k0 >= NK) return false;      // fuera de la malla no se sabe qué hay
      for (const pq of [Math.floor(alt / PISO) - k0, Math.ceil(alt / PISO) - k0]) if (pq >= 0 && pq < NK && (m.veto[kq * NK + pq] || (m.enD[kq * NK + pq] && !dDeLaRuta.has(kq)))) return false;
      const rq = recEn(kq, alt, a.t + (b.t - a.t) * i / n); if (rq === Infinity) return false;
      if (i) pen += rq * P.d / n;
    }
    return P.d + pen;
  };
  const mismo = (a, b) => distNm(a, b) < 0.01;
  const dDeLaRuta = new Set(r.cadena.filter(s => m.enD[s]).map(s => (s / NK) | 0));
  // lo que cuesta la cadena original hasta cada punto: un atajo solo vale si no cuesta más que el trozo que sustituye
  // (sin esto, el estirado cruzaba zonas que el A* había rodeado: LED50 Bardenas con penalizar.d bajo)
  const acum = [0]; for (let x = 1; x < pts.length; x++) { const d = distNm(pts[x - 1], pts[x]); acum.push(acum[x - 1] + d + Math.min(1e6, recEn(pts[x].k, pts[x].alt, pts[x].t)) * d); }
  const tenso = [pts[0]];
  for (let i = 0; i < pts.length - 1;) {
    let j = i + 1;
    if (!mismo(pts[i], pts[j])) {
      // el más lejano que se vea en línea recta (mirando hasta 80 puntos más allá), sin cruzar una espiral
      let tope = i + 1; while (tope + 1 < pts.length && tope - i < 80 && !mismo(pts[tope], pts[tope + 1])) tope++;
      for (let x = tope; x > j; x--) { const cv = valida(pts[i], pts[x]); if (cv !== false && cv <= acum[x] - acum[i] + 1e-6) { j = x; break; } }
    }
    tenso.push(pts[j]); i = j;
  }
  // 3) juntar subidas o bajadas seguidas en el mismo sitio
  const wp = [tenso[0]];
  for (let i = 1; i < tenso.length; i++) {
    const p = tenso[i], q = wp[wp.length - 1], prev = wp[wp.length - 2];
    const mismoSitio = distNm(p, q) < 0.01, sentido = Math.sign(p.alt - q.alt);
    if (mismoSitio && prev && distNm(prev, q) < 0.01 && Math.sign(q.alt - prev.alt) === sentido) wp[wp.length - 1] = p; else wp.push(p);
  }
  const wp2 = [wp[0]];
  for (let i = 0; i < wp.length - 1; i++) {
    const a = wp[i], b = wp[i + 1], P = mismo(a, b) ? null : perfil(a, b);
    if (P && P.dh > 0 && P.d - P.dc > 0.1) wp2.push({...entre(a, b, P.dc / P.d), alt: b.alt});
    if (P && P.dh < 0 && P.d - P.dd > 0.1) wp2.push({...entre(a, b, (P.d - P.dd) / P.d), alt: a.alt});
    wp2.push(b);
  }
  wp.splice(0, wp.length, ...wp2);
  // 4) recalcular cada tramo con el viento a su hora, en trozos de 5 NM como mucho
  const bajos = new Map();      // obstáculos con menos altura de la pedida: solo puede pasar junto a los campos, al subir y al bajar
  const nCruza = new Set(), nDuda = new Set();      // NOTAM que la ruta atraviesa a su hora, y los que atraviesa y no se entienden del todo
  const tramos = []; let t = salida, litros = 0, dist = 0;
  for (let i = 0; i < wp.length - 1; i++) {
    const a = wp[i], b = wp[i + 1], d = distNm(a, b), dAlt = b.alt - a.alt;
    let tipo = dAlt > 0 ? 'subida' : dAlt < 0 ? 'bajada' : 'crucero';
    let dt = 0, df = 0, rumboV = null, gsSum = 0, vU = 0, vV = 0, nubeMax = 0, margenMin = Infinity, margenRuta = Infinity;
    const derrota = d > 0.01 ? rumbo(a, b) : null, espacios = new Set();
    let vientoTramo = null, gsMedia = null, enPasillo = false; const nomPasillo = new Set();
    if (d < 0.01) {
      tipo = distNm(a, A) < 0.01 && !A.via ? (dAlt > 0 ? 'subida sobre el campo' : 'bajada sobre el campo') : distNm(a, B) < 0.01 && !B.via ? (dAlt > 0 ? 'subida sobre el campo' : 'llegada y aterrizaje') : (dAlt > 0 ? 'subida en espiral' : 'bajada en espiral');
      if (dAlt > 0) for (let h = a.alt; h < b.alt; h += 250) { const su = av.subida(h + 125), x = Math.min(250, b.alt - h) / su.fpm / 60; dt += x; df += x * su.lh; }
      else { dt = -dAlt / av.bajada.fpm / 60; df = dt * (av.bajada.lh ?? av.crucero(b.alt).consumo_lh); }
      // en vertical también se cruzan espacios: un CTR de 1.000 ft sobre el suelo solo se pisa aquí, al subir o bajar sobre su campo, y había que decirlo
      const suelo = terreno.elev(a.lat, a.lon) * FT_POR_M, bajo = Math.min(a.alt, b.alt), alto = Math.max(a.alt, b.alt);
      for (const x of m.usados.evitados) if (m.contienePunto(x, a) && limiteAmsl(x.inf, suelo) < alto && limiteAmsl(x.sup, suelo) > bajo) espacios.add(x.nombre);
    } else {
      const n = Math.max(1, Math.ceil(d / 5));
      for (let s = 0; s < n; s++) {
        const f = (s + 0.5) / n, q = entre(a, b, f), alt = a.alt + dAlt * f, x = viento.en(q.lat, q.lon, alt, t + dt * 3600e3);
        let tas, lh;
        if (tipo === 'subida') { const su = av.subida(alt); tas = su.kt; lh = su.lh; }
        else if (tipo === 'bajada') { const cr = av.crucero(alt); tas = av.bajada.kt ?? cr.tas_kt; lh = av.bajada.lh ?? cr.consumo_lh; }
        else { const cr = av.crucero(alt); tas = cr.tas_kt; lh = cr.consumo_lh; }
        const tri = trianguloViento(tas, derrota, x.u, x.v);
        if (!tri) throw new ErrorRuta('viento', `En el tramo ${i + 1} el viento previsto no deja avanzar.`);
        const h = Math.max(d / n / tri.gs, tipo === 'crucero' ? 0 : Math.abs(dAlt) / n / (tipo === 'subida' ? av.subida(alt).fpm : av.bajada.fpm) / 60); dt += h; df += h * lh; gsSum += tri.gs; vU += x.u; vV += x.v; rumboV = tri.rumbo; nubeMax = Math.max(nubeMax, x.nube);
      }
      vU /= n; vV /= n;
      for (let s = 0, n2 = Math.max(1, Math.ceil(d / fino)); s <= n2; s++) {
        const q = entre(a, b, s / n2), altQ = a.alt + dAlt * s / n2, kq = m.celdaDe(...m.aUV(q.lat, q.lon));
        if (kq >= 0 && altQ < m.oMin[kq]) for (const o of m.obs.get(kq)) { const sob = Math.round(altQ - o.cima), x = bajos.get(o); if (sob < R.obstaculos.margen_ft && distNm(q, o) <= R.obstaculos.radio_nm && !(x <= sob)) bajos.set(o, sob); }
        if (junto(q, m.c * 0.75)) continue;
        const sobre = (a.alt + dAlt * s / n2) - terreno.elev(q.lat, q.lon) * FT_POR_M; margenMin = Math.min(margenMin, sobre);
        if (!junto(q) && !(kq >= 0 && m.anillo[kq])) margenRuta = Math.min(margenRuta, sobre);      // (junto a los campos, subiendo o bajando, no se exige la altura mínima)
        const pq = Math.round((a.alt + dAlt * s / n2) / PISO) - k0;
        if (kq >= 0 && pq >= 0 && pq < NK) for (const nom of m.nombresRecargo.get(kq * NK + pq) || []) espacios.add(nom);
        if (kq >= 0 && (a.alt + dAlt * s / n2) <= m.pasillo[kq] + 1) { enPasillo = true; for (const nom of m.pasilloNom.get(kq) || []) nomPasillo.add(nom); }
      }
      const vt = uvAViento(vU, vV);
      vientoTramo = {dir: Math.round(vt.dir), kt: Math.round(vt.kt)}; gsMedia = gsSum / n;
    }
    if (ctx.notam) for (let s = 0, n3 = Math.max(4, Math.ceil(d / fino)); s <= n3; s++) {      // también en vertical, sobre los campos
      const q = entre(a, b, s / n3), altQ = a.alt + dAlt * s / n3, tq = t + dt * 3600e3 * s / n3, suelo = terreno.elev(q.lat, q.lon) * FT_POR_M, mg = R.notam_margen_min * 6e4;
      const toca = x => { const b = x.caja ||= (l => ({s: Math.min(...l.map(p => p[0])), n: Math.max(...l.map(p => p[0])), o: Math.min(...l.map(p => p[1])), e: Math.max(...l.map(p => p[1]))}))(x.anillos.flat());
        return q.lat >= b.s && q.lat <= b.n && q.lon >= b.o && q.lon <= b.e && m.contienePunto(x, q) && (!x.inf || altQ >= limiteAmsl(x.inf, suelo) && altQ <= limiteAmsl(x.sup, suelo)); };
      for (const x of ctx.notam.zonas) if (!nCruza.has(x) && x.ventanas.some(([a, z]) => tq >= a - mg && tq <= z + mg) && toca(x)) nCruza.add(x);
      for (const x of ctx.notam.dudosos || []) if (!nDuda.has(x) && tq >= (x.desde ?? -Infinity) && tq <= (x.hasta ?? Infinity) && toca(x)) nDuda.add(x);
    }
    t += dt * 3600e3; litros += df; dist += d;
    tramos.push({
      n: i + 1, tipo,
      desde: {lat: +a.lat.toFixed(5), lon: +a.lon.toFixed(5), alt_ft: Math.round(a.alt)},
      hasta: {lat: +b.lat.toFixed(5), lon: +b.lon.toFixed(5), alt_ft: Math.round(b.alt)},
      distancia_nm: +d.toFixed(1), derrota_v: derrota == null ? null : Math.round(derrota), rumbo_v: rumboV == null ? null : Math.round(rumboV),
      declinacion: +declinacion((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, 0, salida).toFixed(1),
      derrota_m: derrota == null ? null : Math.round(((derrota - declinacion((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, 0, salida)) % 360 + 360) % 360),
      rumbo_m: rumboV == null ? null : Math.round(((rumboV - declinacion((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, 0, salida)) % 360 + 360) % 360),
      gs_kt: d < 0.01 ? null : Math.round(gsMedia), viento: d < 0.01 ? null : vientoTramo,
      tiempo_min: +(dt * 60).toFixed(1), combustible_l: +df.toFixed(1), llegada_utc: new Date(t).toISOString(),
      margen_relieve_min_ft: Number.isFinite(margenMin) ? Math.round(margenMin) : null, margen_ruta_min_ft: Number.isFinite(margenRuta) ? Math.round(margenRuta) : null, nube_max_pct: d < 0.01 ? null : Math.round(nubeMax),
      espacios: [...espacios], ruta_vfr: enPasillo, rutas_vfr: [...nomPasillo],
    });
  }
  if (litros > ctx.utilL) throw new ErrorRuta('autonomia', `Recalculada tramo a tramo, la ruta pide ${litros.toFixed(1)} L y solo hay ${ctx.utilL.toFixed(1)} L utilizables con la reserva.`);
  if (t > ctx.limiteDia) throw new ErrorRuta('noche', `Recalculada tramo a tramo, la llegada (${new Date(t).toISOString().slice(11, 16)} UTC) es después del ocaso.`);

  const RO = R.obstaculos, junto_a = [...bajos].map(([o, sobre]) => { const [ad, d] = [A, B].filter(x => !x.via).map(x => [x, distNm(x, o)]).sort((x, y) => x[1] - y[1])[0] || [null, null];
    return {lat: o.lat, lon: o.lon, tipo: o.tipo, cima_ft: o.cima, altura_ft: o.alto, sobre_la_punta_ft: sobre, campo: ad && (ad.icao || ad.nombre), del_campo_nm: d && +d.toFixed(1)}; }).sort((x, y) => x.sobre_la_punta_ft - y.sobre_la_punta_ft);
  if (junto_a.length) { const x = junto_a[0], ft = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), n = junto_a.length;
    avisos.unshift(`Al subir o al bajar junto a ${[...new Set(junto_a.map(o => o.campo).filter(Boolean))].join(' y ') || 'los campos'} hay ${n === 1 ? 'un obstáculo' : `${n} obstáculos`} a menos de ${String(RO.radio_nm).replace('.', ',')} NM de la ruta y sin ${RO.margen_ft} ft por encima. ${n === 1 ? 'Es' : 'El que más estorba es'} ${TIPO_OBS[x.tipo] || 'un obstáculo'}, con la punta a ${ft(x.cima_ft)} ft${x.del_campo_nm == null ? '' : `, a ${String(x.del_campo_nm).replace('.', ',')} NM de ${x.campo}`}. Míralo en el mapa (Capas → Obstáculos).`); }
  avisos.push(ctx.datos.obstaculos ? `Obstáculos: se han esquivado los de 100 m o más que publica el AIP de España${ctx.datos.obstaculos.amdt ? ` (${ctx.datos.obstaculos.amdt})` : ''}. No hay datos de los más bajos, como casi todos los tendidos, ni de los de Francia y Portugal.`
    : 'No hay datos de obstáculos (antenas, aerogeneradores, tendidos): el margen se ha calculado solo sobre el relieve.');
  const deN = x => ({id: x.id, nombre: x.nombre, tipo: x.tipo, lo: x.lo, hi: x.hi, texto: x.texto, ...(x.duda ? {duda: x.duda} : {})});
  avisos.push(ctx.notam ? `Zonas del mapa de drones de ENAIRE (NOTAM): ${m.notamCerca.length ? `se ${m.notamCerca.length === 1 ? 'ha evitado la que está activa' : `han evitado las ${m.notamCerca.length} que están activas`} por aquí a tu hora` : 'ninguna cerrada por aquí a tu hora'}. Solo son las que ENAIRE publica para drones, con algunos ejercicios: no son todos los NOTAM. Los de aviación, los de cada aeródromo y los de Francia y Portugal no se han mirado: míralos antes de salir.`
    : 'No se han mirado los NOTAM: compruébalos antes de volar.');
  avisos.push('Los niveles de vuelo (FL) de los límites de los espacios se han tomado como altitud con QNH estándar.');
  avisos.push('No se sabe cuándo están activos los espacios P, R, D y TSA: se han dado por activos. Se han evitado, salvo los que se hayan permitido o abierto a mano.');
  avisos.push('Rumbos magnéticos con la declinación del WMM2025 (NOAA) en el centro de cada tramo.');
  if (R.niveles_semicirculares) avisos.push('Los niveles de crucero a más de 3.000 ft del suelo siguen la regla semicircular, en altitud: por encima de la altitud de transición pásalos a nivel de vuelo.');
  avisos.push('Las salidas y llegadas (circuito, puntos de notificación, autorizaciones) no se han trazado: la ruta va de campo a campo.');
  const cruza = g => [...new Set(tramos.flatMap(t => t.espacios.filter(n => m.tipoDe.get(n) === g)))], dCruzadas = cruza('d'), rCruzadas = cruza('r');
  if (rCruzadas.length) avisos.unshift(`Cruza ${rCruzadas.length === 1 ? 'una zona restringida o temporal' : rCruzadas.length + ' zonas restringidas o temporales'}, porque las has permitido: ${rCruzadas.join(', ')}. Solo se puede entrar con permiso o si no está activa: compruébalo en el AIP y en los NOTAM.`);
  if (dCruzadas.length) avisos.unshift(`Cruza ${dCruzadas.length === 1 ? 'una zona peligrosa' : dCruzadas.length + ' zonas peligrosas'} (D) porque rodearla salía mucho más largo: ${dCruzadas.join(', ')}. Mira sus NOTAM y su horario antes de volar, o ciérralas (restricciones.espacios.vetar_grupos).`);
  if (tramos.some(x => x.ruta_vfr)) avisos.push('Algún tramo va por una ruta VFR publicada (ENAIRE) por debajo de su altitud: ahí basta con 500 ft sobre el relieve y se cruza el espacio de clase A que la rodea. No se ha comprobado el sentido de la ruta ni sus puntos de entrada: sigue la carta.');
  if (tramos.some(x => x.tipo.includes('espiral') || x.tipo === 'subida sobre el campo')) avisos.push('Hay tramos de subida o bajada en espiral: el relieve no deja hacerlo en línea recta con la altura mínima pedida.');
  return {
    ok: true,
    origen: resumenAd(A, m.elevA), destino: resumenAd(B, m.elevB),
    salida_utc: new Date(salida).toISOString(), llegada_utc: new Date(t).toISOString(),
    objetivo: {peso_tiempo: r.w},
    totales: {distancia_nm: +dist.toFixed(1), recta_nm: +ctx.D.toFixed(1), tiempo_min: +((t - salida) / 6e4).toFixed(1), combustible_l: +litros.toFixed(1),
      reserva_l: +ctx.reservaL.toFixed(1), combustible_al_llegar_l: +(av.util_l - ctx.gastadoL - litros).toFixed(1), altitud_max_ft: Math.max(...tramos.map(x => x.hasta.alt_ft))},
    tramos,
    sol,
    obstaculos_junto_a_campos: junto_a, notam_mirados: !!ctx.notam, notam_cruzados: [...nCruza].map(deN), notam_dudosos: [...nDuda].map(deN),
    espacios_evitados: m.usados.vetados.map(x => x.nombre), espacios_con_recargo: m.usados.evitados.map(x => x.nombre), zonas_d_cruzadas: dCruzadas, zonas_r_cruzadas: rCruzadas, controlados_cruzados: [...cruza('ctr'), ...cruza('tma')],
    avisos,
    datos: {aerodromos_y_espacios: ctx.datos.generado, relieve: terreno.fuente, viento: viento.fuente},
    falta: [...(viento.falta || [])],      // lo que no se ha podido mirar: 'viento' o 'nubes' (viento.js, vientoConReserva)
    calculo: {celda_nm: m.c, franja_nm: m.W, pisos: `${k0 * PISO}–${(k0 + NK - 1) * PISO} ft cada ${PISO}`, estados_explorados: r.explorados, ms: Date.now() - t0ms},
  };
}

const resumenAd = (a, elev) => ({id: a.id, icao: a.icao, nombre: a.nombre, lat: a.lat, lon: a.lon, elev_ft: Math.round(elev), combustible: a.combustible});
