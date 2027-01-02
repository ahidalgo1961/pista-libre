// Fases B y C: de un aeródromo a otro en varias etapas, repostando por el camino (B) y, si hace falta, durmiendo
// en un campo y siguiendo al día siguiente (C, con escalas.max_dias > 1). Siempre VFR de día.
// Cada etapa es una ruta de la fase A (motor.js). Por encima, un grafo de campos con el combustible que gasta el avión:
// búsqueda «perezosa» — las aristas empiezan con una estimación optimista y solo se calcula de verdad la ruta de una etapa
// cuando la mejor cadena la necesita. Si al calcularla sale más cara o imposible, se vuelve a buscar.
// La estimación: la recta entre los dos campos, a trozos de 20 NM, volando cada trozo en el nivel (hasta el techo del avión)
// donde la previsión da más velocidad sobre el suelo. Con «la TAS máxima más el viento máximo de toda la previsión»
// (la cota estricta) el viento de 500 hPa la hacía tan floja que Robledillo → Normandía calculó 80 etapas en 18 min
// sin acabar. La estimación no es una cota estricta (una ruta torcida podría coger mejor viento fuera de la recta):
// a cambio se calculan pocas etapas, y cada una que entra en la cadena se calcula de verdad.

import {DEFECTOS} from './motor.js';
import {rutaMejor} from './opciones.js';
import {normalizaAvion} from './avion.js';
import {distNm, rumbo, entre, trianguloViento} from './geo.js';
import {ortoOcaso} from './sol.js';

export const DEFECTOS_ETAPAS = {
  escala_min: 45,                 // tiempo en tierra en cada repostaje (aterrizar, repostar, pagar, despegar)
  max_escalas: 4,
  max_dias: 1,
  max_calculadas: 40,             // tope de etapas calculadas de verdad (cada una, de 5 a 20 s): pasado, se dice y se para                    // fase C: con más de 1, se puede dormir en un campo y seguir al día siguiente
  salida_tras_orto_min: 60,       // a la mañana siguiente, se sale una hora después del orto
};

/**
 * entrada: la de la fase A, más avion.combustibles (lista de los que admite el avión: 'avgas', 'ul91', 'mogas', 'jet';
 * si no se da, el tipo_combustible) y escalas: {escala_min, max_escalas, evitar: [ids]}.
 * Devuelve {ok, etapas: [salidas de la fase A], escalas: [...], totales, avisos} o {ok: false, motivo, error}.
 */
export async function rutaConEscalas(entrada, prov, {log = () => {}} = {}) {
  const t0 = Date.now(), E = {...DEFECTOS_ETAPAS, ...(entrada.escalas || {})};
  let av; try { av = normalizaAvion(entrada.avion).avion; } catch (e) { return {ok: false, motivo: 'entrada', error: e.message}; }
  const admite = new Set(entrada.avion.combustibles || (entrada.avion.tipo_combustible ? [entrada.avion.tipo_combustible] : []));
  if (!admite.size) return {ok: false, motivo: 'entrada', error: 'Para repostar hace falta saber qué combustible admite el avión (avion.combustibles o avion.tipo_combustible).'};
  const busca = c => prov.datos.porClave.get(String(c || '').toUpperCase());
  const A = busca(entrada.origen), B = busca(entrada.destino);
  if (!A || !B) return {ok: false, motivo: 'entrada', error: `No conozco el aeródromo «${!A ? entrada.origen : entrada.destino}».`};

  // 1) ¿sin escalas? (si sale, no hace falta más)
  const directa = await rutaMejor({...entrada, opciones: {sugerir_margen: false}}, prov);
  if (directa.ok) return {ok: true, etapas: [directa], escalas: [], noches: [], totales: totales([directa], []), avisos: ['Llega sin repostar.'], calculo: {etapas_calculadas: 1, ms: Date.now() - t0}};
  if (!['autonomia', 'noche'].includes(directa.motivo)) return directa;       // si no hay paso, repostar no lo arregla

  // 2) campos candidatos: con combustible que admita el avión, dentro de una elipse alrededor de la recta
  const D = distNm(A, B), R = {...DEFECTOS, ...(entrada.restricciones || {})};
  const reservaL = R.reserva_min / 60 * av.consumoMaxCrucero, utilL = av.util_l - reservaL;
  const vMax = av.tasMax + (prov.viento.maxKt?.() || 0);                           // cota optimista de velocidad
  const alcance = utilL / av.lhMin * vMax;                                          // NM: cota optimista; la fase A dirá la verdad
  const evitar = new Set((E.evitar || []).map(x => String(x).toUpperCase()));
  const cands = prov.datos.aerodromos.filter(a => a !== A && a !== B && a.combustible?.some(c => admite.has(c)) && !evitar.has(a.id.toUpperCase()) && !evitar.has((a.icao || '').toUpperCase())
    && distNm(A, a) + distNm(a, B) <= D * 1.4 + 40);
  const nodos = [A, ...cands, B], n = nodos.length, iB = n - 1;
  const sinDato = prov.datos.aerodromos.filter(a => !a.combustible && distNm(A, a) + distNm(a, B) <= D * 1.4 + 40).length;
  log(`${cands.length} campos con combustible que vale; ${sinDato} más por el camino sin dato de combustible`);

  // 3) búsqueda perezosa. Cada etapa sale el mismo día (tras la escala) o, si se permiten varios días, a la mañana
  //    siguiente (orto + salida_tras_orto_min) después de dormir en el campo. El coste cuenta el tiempo transcurrido,
  //    noches incluidas: por eso solo se duerme fuera cuando no queda otra.
  const w = entrada.objetivo?.peso_tiempo ?? 1, tRef = D / av.crucero(3000).tas_kt, fRef = tRef * av.crucero(3000).consumo_lh;
  const coste = (h, l) => w * h / tRef + (1 - w) * l / fRef, escMs = E.escala_min * 6e4, margenOcaso = (R.margen_ocaso_min || 0) * 6e4;
  const dia = ms => new Date(ms).toISOString().slice(0, 10);
  const sol = (a, ms) => ortoOcaso(a.lat, a.lon, ms);
  const mananaSig = (a, ms) => sol(a, ms + 864e5).orto + E.salida_tras_orto_min * 6e4;
  // el coste real se guarda por pareja de campos y día de salida; al final, la cadena se recalcula con sus horas exactas
  const real = new Map(), malas = new Set(), clave = (i, j, sal) => `${i}>${j}@${dia(sal)}`;
  const cota = (i, j) => { const d = distNm(nodos[i], nodos[j]); return d > alcance ? null : {h: d / vMax, l: d / vMax * av.lhMin}; };
  const lhCrucero = Math.min(...niveles0(av).map(a => av.crucero(a).consumo_lh));   // sin subida ni bajada: aproximado
  const niveles = niveles0(av);
  const estimadas = new Map();
  // Lo que se aprende al calcular: la ruta de verdad (subida, bajada, rodeos de espacios y relieve) siempre tarda más
  // que la estimación. Se corrige la estimación por la MENOR de esas proporciones vistas (desde la tercera), para que
  // la búsqueda no pruebe decenas de primeras etapas que solo «parecían» mejores. Robledillo-Normandía probaba 29.
  const aprende = {vistas: [], f: 1, ve(x) { this.vistas.push(x); if (this.vistas.length >= 3) this.f = Math.max(1, Math.min(...this.vistas)); }};
  const estima = (i, j, sal) => {                                  // la recta con el mejor nivel de cada trozo (ver arriba)
    const k = `${i}>${j}@${Math.round(sal / 18e5)}`; if (estimadas.has(k)) return estimadas.get(k);
    const a = nodos[i], b = nodos[j], d = distNm(a, b), rb = rumbo(a, b), n = Math.max(1, Math.ceil(d / 20));
    let h = 0, r = null;
    for (let x = 0; x < n; x++) {
      const p = entre(a, b, (x + 0.5) / n), t = sal + h * 3600e3;
      let gs = 0; for (const alt of niveles) { const wv = prov.viento.en(p.lat, p.lon, alt, t), tri = trianguloViento(av.crucero(alt).tas_kt, rb, wv.u, wv.v); if (tri && tri.gs > gs) gs = tri.gs; }
      if (!gs) { h = Infinity; break; }
      h += d / n / gs;
    }
    if (h < Infinity) { const l = h * lhCrucero; if (l <= utilL) r = {h, l}; }
    estimadas.set(k, r); return r;
  };
  const llegaDeDia = (j, sal, h) => !R.solo_dia || sal + h * 3600e3 <= sol(nodos[j], sal).ocaso - margenOcaso;
  const t0vuelo = Date.parse(entrada.salida_utc), diaIni = Date.UTC(...dia(t0vuelo).split('-').map((x, k) => k === 1 ? x - 1 : +x));
  const diasDe = ms => Math.floor((ms - diaIni) / 864e5) + 1;
  const caja = {s: Math.min(...nodos.map(a => a.lat)) - 0.3, n: Math.max(...nodos.map(a => a.lat)) + 0.3,
    o: Math.min(...nodos.map(a => a.lon)) - 0.3, e: Math.max(...nodos.map(a => a.lon)) + 0.3};
  await prov.viento.prepara(caja, t0vuelo, diaIni + E.max_dias * 864e5 + 3600e3);
  let calculadas = 0;
  class Tope extends Error {}
  const calcula = async (i, j, sal) => {
    if (calculadas >= E.max_calculadas) throw new Tope();
    calculadas++;
    const s = await rutaMejor({...entrada, origen: nodos[i].id, destino: nodos[j].id, salida_utc: new Date(sal).toISOString(), opciones: {sugerir_margen: false}}, prov);
    log(`etapa ${nodos[i].icao || nodos[i].id} → ${nodos[j].icao || nodos[j].id} (${new Date(sal).toISOString().slice(5, 16)} UTC): ${s.ok ? `${Math.round(s.totales.tiempo_min)} min` : s.motivo}`);
    return s;
  };
  try {
    for (let vuelta = 0; vuelta < 80; vuelta++) {
      const g = new Array(n).fill(Infinity), hora = new Array(n).fill(0), padre = new Array(n).fill(-1), salida = new Array(n).fill(0);
      const esc = new Array(n).fill(0), hecho = new Array(n).fill(false);
      g[0] = 0; hora[0] = t0vuelo;
      for (;;) {
        let u = -1; for (let i = 0; i < n; i++) if (!hecho[i] && g[i] < Infinity && (u < 0 || g[i] < g[u])) u = i;
        if (u < 0 || u === iB) break; hecho[u] = true;
        if (u && esc[u] >= E.max_escalas) continue;
        const opciones = [u ? hora[u] + escMs : hora[u]];
        if (E.max_dias > 1) opciones.push(mananaSig(nodos[u], hora[u]));
        for (let v = 1; v < n; v++) {
          if (v === u || hecho[v]) continue;
          for (const sal of opciones) {
            if (diasDe(sal) > E.max_dias) continue;
            const k = clave(u, v, sal); if (malas.has(k)) continue;
            let r = real.get(k) || cota(u, v); if (!r || !llegaDeDia(v, sal, r.h)) continue;
            if (!real.has(k)) {                                      // la cota barata no mejora: ni se estima
              if (g[u] + coste((sal + r.h * 3600e3 - hora[u]) / 3600e3, r.l) >= g[v]) break;
              r = estima(u, v, sal); if (!r) continue;
              r = {h: r.h * aprende.f, l: r.l * aprende.f}; if (r.l > utilL || !llegaDeDia(v, sal, r.h)) continue;
            }
            const llega = sal + r.h * 3600e3, gg = g[u] + coste((llega - hora[u]) / 3600e3, r.l);
            if (gg < g[v]) { g[v] = gg; hora[v] = llega; salida[v] = sal; padre[v] = u; esc[v] = esc[u] + (u ? 1 : 0); }
            break;                                                   // la primera opción que vale es la mejor
          }
        }
      }
      if (g[iB] === Infinity) return {ok: false, motivo: 'autonomia', error: `No hay forma de llegar${E.max_dias > 1 ? ` en ${E.max_dias} días` : ' en el día'} repostando en campos con ${[...admite].join(' o ')} (como mucho ${E.max_escalas} escalas). Hay ${sinDato} campos por el camino de los que no sabemos si tienen combustible.`, calculo: {etapas_calculadas: calculadas, ms: Date.now() - t0}};
      const cadena = []; for (let v = iB; v >= 0; v = padre[v]) cadena.push(v); cadena.reverse();
      // calcular de verdad, en orden, las etapas que aún son una cota
      let todoReal = true;
      for (let x = 1; x < cadena.length; x++) {
        const i = cadena[x - 1], j = cadena[x], k = clave(i, j, salida[j]);
        if (real.has(k)) continue;
        const s = await calcula(i, j, salida[j]);
        todoReal = false;
        if (!s.ok) malas.add(k); else real.set(k, {h: s.totales.tiempo_min / 60, l: s.totales.combustible_l, s});
        const e = estima(i, j, salida[j]); if (s.ok && e) aprende.ve(s.totales.tiempo_min / 60 / e.h);
        break;
      }
      if (!todoReal) continue;
      // la cadena entera es real: se recalcula con las horas exactas (la salida de cada etapa depende de la llegada de la anterior)
      const etapas = [], noches = []; let t = t0vuelo, falla = null;
      for (let x = 1; x < cadena.length; x++) {
        const i = cadena[x - 1], j = cadena[x];
        const mismoDia = x === 1 ? t : t + escMs, duerme = salida[j] - (x === 1 ? t0vuelo : hora[i] + escMs) > 6e4;
        const sal = duerme ? mananaSig(nodos[i], t) : mismoDia;
        if (duerme) noches.push({id: nodos[i].id, icao: nodos[i].icao, nombre: nodos[i].nombre, llegada_utc: new Date(t).toISOString(), salida_utc: new Date(sal).toISOString()});
        let s = real.get(clave(i, j, sal))?.s;
        if (!s || s.salida_utc !== new Date(sal).toISOString()) s = await calcula(i, j, sal);
        if (!s.ok) { falla = clave(i, j, sal); break; }
        etapas.push(s); t = Date.parse(s.llegada_utc);
      }
      if (falla) { malas.add(falla); continue; }
      const escalas = cadena.slice(1, -1).map((i, x) => ({id: nodos[i].id, icao: nodos[i].icao, nombre: nodos[i].nombre, combustible: nodos[i].combustible,
        combustible_fuente: nodos[i].combustible_fuente, llegada_utc: etapas[x].llegada_utc, salida_utc: etapas[x + 1].salida_utc,
        noche: noches.some(nn => nn.id === nodos[i].id)}));
      const avisos = [`${escalas.length} ${escalas.length === 1 ? 'escala' : 'escalas'} para repostar, de ${E.escala_min} min cada una${noches.length ? `, y ${noches.length} ${noches.length === 1 ? 'noche' : 'noches'} fuera: ${noches.map(nn => nn.nombre).join(', ')}` : ''}.`,
        'El dato de combustible de cada campo sale de ENAIRE u openAIP; no dice si el surtidor está abierto ese día: llama antes.',
        ...(noches.length ? ['Para dormir fuera no se ha mirado ni alojamiento ni dónde dejar el avión: compruébalo con el campo.'] : []),
        ...(sinDato ? [`Hay ${sinDato} campos por el camino sin dato de combustible: no se han tenido en cuenta.`] : [])];
      return {ok: true, etapas, escalas, noches, totales: totales(etapas, escalas, noches), avisos, calculo: {etapas_calculadas: calculadas, candidatos: cands.length, correccion_estimacion: +aprende.f.toFixed(3), ms: Date.now() - t0}};
    }
  } catch (e) {
    if (!(e instanceof Tope)) throw e;
    return {ok: false, motivo: 'calculo', error: `He calculado ${calculadas} etapas sin dar con la mejor combinación de escalas y he parado (escalas.max_calculadas). Suele pasar con muy poco combustible para la distancia: prueba con más combustible o con un destino intermedio.`, calculo: {etapas_calculadas: calculadas, ms: Date.now() - t0}};
  }
  return {ok: false, motivo: 'calculo', error: 'La búsqueda de escalas no ha terminado en 80 vueltas.'};
}

const niveles0 = av => { const r = []; for (let a = 1000; a <= av.techo_ft; a += 2000) r.push(a); return r; };

function totales(etapas, escalas, noches = []) {
  const ini = Date.parse(etapas[0].salida_utc), fin = Date.parse(etapas.at(-1).llegada_utc);
  return {etapas: etapas.length, escalas: escalas.length, noches: noches.length, distancia_nm: +etapas.reduce((s, e) => s + e.totales.distancia_nm, 0).toFixed(1),
    tiempo_vuelo_min: +etapas.reduce((s, e) => s + e.totales.tiempo_min, 0).toFixed(1), tiempo_total_min: +((fin - ini) / 6e4).toFixed(1),
    combustible_l: +etapas.reduce((s, e) => s + e.totales.combustible_l, 0).toFixed(1), salida_utc: etapas[0].salida_utc, llegada_utc: etapas.at(-1).llegada_utc};
}
