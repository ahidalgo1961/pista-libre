// Aeródromos y espacios aéreos tal como los genera Pista Libre en app/data/ (scripts/build_*.py).
// prepara() es puro (recibe los JSON ya leídos), para que en la app se le pasen los que ya tiene cargados;
// en Node, nodo.js los lee de app/data/.

import {cajaAnillo, FT_POR_M} from './geo.js';

/**
 * aerodromos: lista de JSON {generado, aerodromos: [...]}; espacios: lista de JSON {generado, items: [...]}.
 * Devuelve {aerodromos: [...], porClave: Map(id u OACI → aeródromo), espacios: [...], generado}.
 */
export function prepara(aerodromos, espacios, rutasRaw = null) {
  const ads = [], porClave = new Map();
  for (const j of aerodromos) for (const a of j.aerodromos) {
    const ad = {id: a.id, icao: a.icao || null, nombre: a.n, tipo: a.c, lat: a.lat, lon: a.lon,
      elev_ft: a.elev == null ? null : Math.round(a.elev * FT_POR_M), ...(a.elev == null && a.elevd ? {elev_dudosa: true} : {}), combustible: a.comb || null, combustible_fuente: a.combs || null};
    ads.push(ad); porClave.set(a.id.toUpperCase(), ad); if (a.icao) porClave.set(a.icao.toUpperCase(), ad);
  }
  const esp = [];
  for (const j of espacios) for (const x of j.items) {
    const anillos = x.p.filter(r => r.length >= 3); if (!anillos.length) continue;
    const cajas = anillos.map(cajaAnillo);
    esp.push({nombre: x.n, tipo: x.g, clase: x.c, inf_txt: x.lo, sup_txt: x.hi, inf: x.l, sup: x.u, anillos,
      caja: {s: Math.min(...cajas.map(c => c.s)), n: Math.max(...cajas.map(c => c.n)), o: Math.min(...cajas.map(c => c.o)), e: Math.max(...cajas.map(c => c.e))}});
  }
  return {aerodromos: ads, porClave, espacios: esp, rutas: rutasRaw ? preparaRutas(rutasRaw) : [], generado: [...aerodromos, ...espacios].map(j => j.generado).filter(Boolean)};
}

/**
 * Grupo de un espacio, tal como los elige el piloto: 'ctr' (controlado de aeropuerto, desde el suelo), 'tma' (áreas controladas: TMA y CTA),
 * 'radio' (RMZ y ATZ no controladas: basta con hablar), 'd', 'r' (restringidas y temporales) y 'p'. null: los demás (fauna, deportivos…).
 * Controlado es lo de clase A a E. Portugal y algunos sectores vienen en los datos como «otras»: se reparten por su nombre.
 */
export function grupoEspacio({tipo, clase, nombre}) {
  if (tipo === 'd' || tipo === 'p') return tipo;
  if (tipo === 'r' || tipo === 'tsa') return 'r';
  if (tipo === 'rmz' || (tipo === 'ctr' && clase === 'G')) return 'radio';
  if (tipo === 'ctr' || tipo === 'tma') return tipo;
  return tipo === 'otras' && /^[A-E]$/.test(clase || '') ? (/\bCTR\b/.test(nombre) ? 'ctr' : 'tma') : null;
}

/**
 * Límite vertical [ft, ref] → altitud en ft sobre el nivel del mar, con el relieve dado (ft) para los AGL.
 * ref 0 = AGL/SFC, 1 = AMSL, 2 = FL. Los FL se toman como altitud (QNH estándar): el motor deja 0 ft de margen
 * aquí y lo dice en sus avisos.
 */
export const limiteAmsl = ([ft, ref], relieveFt) => ref === 0 ? (ft === 0 ? -Infinity : relieveFt + ft) : ft;

/**
 * Rutas VFR de ENAIRE en bruto (data-raw/enaire_rutasvfr.json, capa RutasVFR de INSIGNIA) → [{nombre, alt_ft, ref, trazos, caja}].
 * Solo las que publican altitud con referencia conocida. Los códigos de INSIGNIA se han leído así:
 *   HEIS y ALT → sobre el nivel del mar (comprobado: las de Cuatro Vientos a 3.000–3.500 ft solo tienen sentido así,
 *   bajo el TMA de Madrid que empieza a 3.500–4.500 ft); HEIG → sobre el terreno; STD → nivel de vuelo.
 *   HEISG y sin código: no se sabe, y no se usan.
 * Se toma el máximo publicado (DISTVERTUPPER) o, si no hay, la altitud de crucero.
 */
export function preparaRutas(raw) {
  const REF = {HEIS: 'amsl', ALT: 'amsl', HEIG: 'agl', STD: 'fl'}, out = [];
  for (const f of raw) {
    let v = f.DISTVERTUPPER_VAL, cod = f.DISTVERTUPPER_CODE;
    if (v == null) { v = f.CRUISEALT_VAL; cod = f.CRUISEALT_CODE; }
    const ref = REF[cod]; if (v == null || !ref || !f.paths?.length) continue;
    const alt_ft = ref === 'fl' ? v * 100 : v, trazos = f.paths.filter(t => t.length >= 2); if (!trazos.length) continue;
    const pts = trazos.flat();
    out.push({nombre: f.NAME_TXT || '', alt_ft, ref: ref === 'agl' ? 'agl' : 'amsl', trazos,
      caja: {s: Math.min(...pts.map(p => p[0])), n: Math.max(...pts.map(p => p[0])), o: Math.min(...pts.map(p => p[1])), e: Math.max(...pts.map(p => p[1]))}});
  }
  return out;
}

/**
 * Obstáculos de app/data/obstaculos.json (scripts/build_obstaculos.py: AIP España ENR 5.4, solo los de 100 m o más):
 * {amdt, o: [[lat, lon, cima_ft, altura_ft, tipo, luz], …]} → {amdt, lista: [{lat, lon, cima, alto, tipo}]}. Francia y Portugal no tienen.
 */
export const preparaObstaculos = j => ({amdt: j.amdt || null, lista: j.o.map(([lat, lon, cima, alto, tipo]) => ({lat, lon, cima, alto, tipo}))});

/**
 * Rutas VFR tal como las deja la app en app/data/rutasvfr.json, si traen la altitud con su referencia:
 * {af: ft, ar: 'amsl' | 'agl', p: [[lat, lon], …]}. Hoy no la traen (el script solo guarda el texto «máx. 3.500 ft»):
 * hasta que scripts/fetch_enaire.py la añada, en la app no se usan pasillos.
 */
export function preparaRutasApp(items) {
  const out = [];
  for (const x of items || []) {
    if (typeof x.af !== 'number' || (x.ar !== 'amsl' && x.ar !== 'agl') || !(x.p?.length >= 2)) continue;
    out.push({nombre: x.n || '', alt_ft: x.af, ref: x.ar, trazos: [x.p],
      caja: {s: Math.min(...x.p.map(p => p[0])), n: Math.max(...x.p.map(p => p[0])), o: Math.min(...x.p.map(p => p[1])), e: Math.max(...x.p.map(p => p[1]))}});
  }
  return out;
}
