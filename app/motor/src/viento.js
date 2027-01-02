// Viento y nubosidad en altura: Open-Meteo (modelo por defecto «best match»), los mismos niveles que app/vientos.js.
// Malla de 0,5° (el viento cambia despacio; la app usa 0,25° porque pinta flechas). Interpolación bilineal en el plano,
// lineal en la altitud (por la altura geopotencial de cada nivel) y lineal en el tiempo entre horas.
// Interfaz que usa el motor: await prepara(caja, t0, t1) y luego en(lat, lon, alt_ft, t_ms) síncrono → {u, v, nube}.
// No depende de Node ni del navegador: la caché (opcional) y los avisos se le pasan desde fuera (nodo.js, navegador.js).

import {vientoUV, FT_POR_M} from './geo.js';

// Open-Meteo cobra cada punto por separado y, pasadas 10 variables, en proporción a cuántas se piden (600 «llamadas» por
// minuto gratis): por eso se piden solo las 24 que usa el motor (viento, altura y nubosidad en 6 niveles), sin temperatura.
const LV = [1000, 925, 850, 700, 600, 500];
const CLV = LV;
const VARS = LV.flatMap(l => [`wind_speed_${l}hPa`, `wind_direction_${l}hPa`, `geopotential_height_${l}hPa`, `cloud_cover_${l}hPa`]).join(',');
const PASO = 0.5, H = 3600e3;
const dia = ms => new Date(ms).toISOString().slice(0, 10);

function perfil(h, i) {
  // Perfil vertical de una hora en un punto: niveles ordenados por altura (ft) con u, v, tC y nube (%).
  const alt = l => h[`geopotential_height_${l}hPa`][i] * FT_POR_M;
  const lv = LV.map(l => {
    const kt = h[`wind_speed_${l}hPa`][i], dir = h[`wind_direction_${l}hPa`][i], a = alt(l);
    if ([kt, dir, a].some(x => x == null)) throw new Error(`Open-Meteo no da el nivel de ${l} hPa en la hora ${i}`);
    return {a, ...vientoUV(dir, kt)};
  });
  const nv = CLV.map(l => {
    const c = h[`cloud_cover_${l}hPa`][i], a = alt(l);
    if (c == null || a == null) throw new Error(`Open-Meteo no da la nubosidad de ${l} hPa en la hora ${i}`);
    return {a, c};
  });
  return {lv, nv};
}

function interpola(niveles, a, campos) {
  const r = {};
  if (a <= niveles[0].a) { for (const c of campos) r[c] = niveles[0][c]; return r; }
  for (let k = 1; k < niveles.length; k++) if (a <= niveles[k].a) {
    const p = niveles[k - 1], q = niveles[k], f = (a - p.a) / (q.a - p.a);
    for (const c of campos) r[c] = p[c] + (q[c] - p[c]) * f; return r;
  }
  const u = niveles[niveles.length - 1]; for (const c of campos) r[c] = u[c]; return r;
}

const huella = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0') + t.length.toString(16); };

/** cache: {lee(clave) → datos | null, guarda(clave, datos)} opcional; log(texto) para avisar de las esperas. */
export function vientoOpenMeteo({cache = null, log = () => {}, porPeticion = 60, espera = true} = {}) {
  const puntos = new Map();                       // "lat,lon" → {t0: ms, perfiles: [por hora]}
  let tPrim = Infinity, tUlt = -Infinity, maxKt = 0;
  async function pide(trozo, d0, d1) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${trozo.map(p => p[0]).join(',')}&longitude=${trozo.map(p => p[1]).join(',')}` +
      `&hourly=${VARS}&wind_speed_unit=kn&timezone=GMT&start_date=${d0}&end_date=${d1}&timeformat=unixtime`;
    // la previsión cambia cada pocas horas: la caché solo vale dentro del mismo tramo de 3 h
    const clave = huella(url + '|' + Math.floor(Date.now() / (3 * H)));
    if (cache) { const c = await cache.lee(clave); if (c) return c; }
    let r = await fetch(url);
    // límite por minuto (429) o servicio saturado (5xx): esperar y repetir, tres veces como mucho; después, falla
    for (let intento = 1; espera && (r.status === 429 || r.status >= 500) && intento <= 3; intento++) {      // (espera: false, si hay un viento de reserva: no se hace esperar minutos al piloto)
      const seg = r.status === 429 ? 65 : 15 * intento;
      log(`Open-Meteo ${r.status === 429 ? 'pide esperar (límite por minuto)' : `está saturado (HTTP ${r.status})`}: reintento ${intento} de 3 dentro de ${seg} s…`);
      await new Promise(ok => setTimeout(ok, seg * 1e3)); r = await fetch(url);
    }
    if (!r.ok) throw new Error(`Open-Meteo no ha dado el viento (HTTP ${r.status}): ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(); const lista = Array.isArray(j) ? j : [j];
    if (cache) await cache.guarda(clave, lista);
    return lista;
  }
  const punto = (la, lo) => {
    const p = puntos.get(`${la.toFixed(1)},${lo.toFixed(1)}`);
    if (!p) throw new Error(`Viento no preparado en ${la.toFixed(1)}, ${lo.toFixed(1)}`);
    return p;
  };
  function enPunto(p, a, t) {
    const fh = (t - p.t0) / H, i = Math.floor(fh), f = fh - i;
    if (i < 0 || i + 1 >= p.perfiles.length) throw new Error(`No hay previsión de viento para ${new Date(t).toISOString().slice(0, 16)} UTC`);
    const r0 = interpola(p.perfiles[i].lv, a, ['u', 'v']), r1 = interpola(p.perfiles[i + 1].lv, a, ['u', 'v']);
    const n0 = interpola(p.perfiles[i].nv, a, ['c']).c, n1 = interpola(p.perfiles[i + 1].nv, a, ['c']).c;
    return {u: r0.u + (r1.u - r0.u) * f, v: r0.v + (r1.v - r0.v) * f, nube: n0 + (n1 - n0) * f};
  }
  return {
    fuente: 'Open-Meteo, modelo «best match», niveles de 1000 a 500 hPa, malla de 0,5°',
    async prepara({s, n, o, e}, t0, t1) {
      // un punto se pide si no se tiene o si lo que se tiene no cubre [t0, t1] (las escalas de varios días piden
      // días que la primera etapa no pidió); al volver a pedirlo se pide también lo que ya cubría
      const lista = []; let ini = t0;
      const cubre = q => q && q.t0 <= t0 && q.t0 + (q.perfiles.length - 1) * H >= t1;
      for (let la = Math.floor(s / PASO) * PASO; la <= Math.ceil(n / PASO) * PASO + 1e-9; la += PASO)
        for (let lo = Math.floor(o / PASO) * PASO; lo <= Math.ceil(e / PASO) * PASO + 1e-9; lo += PASO) {
          const q = puntos.get(`${la.toFixed(1)},${lo.toFixed(1)}`);
          if (!cubre(q)) { lista.push([+la.toFixed(1), +lo.toFixed(1)]); if (q) ini = Math.min(ini, q.t0 + H); }
        }
      const d0 = dia(ini - H), d1 = dia(t1 + H);
      for (let k = 0; k < lista.length; k += porPeticion) {
        const trozo = lista.slice(k, k + porPeticion), res = await pide(trozo, d0, d1);
        if (res.length !== trozo.length) throw new Error(`Open-Meteo devolvió ${res.length} puntos y se pidieron ${trozo.length}`);
        res.forEach((rec, j) => {
          const h = rec.hourly; if (!h?.time?.length) throw new Error('Open-Meteo devolvió un punto sin horas');
          const perfiles = h.time.map((_, i) => perfil(h, i));
          for (const pf of perfiles) for (const l of pf.lv) maxKt = Math.max(maxKt, Math.hypot(l.u, l.v));
          puntos.set(`${trozo[j][0].toFixed(1)},${trozo[j][1].toFixed(1)}`, {t0: h.time[0] * 1000, perfiles});
          tPrim = Math.min(tPrim, h.time[0] * 1000); tUlt = Math.max(tUlt, h.time[h.time.length - 1] * 1000);
        });
      }
      if (t0 < tPrim || t1 > tUlt) throw new Error(`La previsión de viento cubre de ${new Date(tPrim).toISOString().slice(0, 16)} a ${new Date(tUlt).toISOString().slice(0, 16)} UTC; el vuelo se sale de ahí`);
    },
    /** Viento máximo (kt) de todo lo preparado: para la estimación optimista del A*. */
    maxKt: () => maxKt,
    en(lat, lon, altFt, t) {
      const la0 = Math.floor(lat / PASO) * PASO, lo0 = Math.floor(lon / PASO) * PASO, fy = (lat - la0) / PASO, fx = (lon - lo0) / PASO;
      const q = [[la0, lo0, (1 - fy) * (1 - fx)], [la0 + PASO, lo0, fy * (1 - fx)], [la0, lo0 + PASO, (1 - fy) * fx], [la0 + PASO, lo0 + PASO, fy * fx]];
      const r = {u: 0, v: 0, nube: 0};
      for (const [la, lo, w] of q) { if (!w) continue; const x = enPunto(punto(la, lo), altFt, t); for (const k in r) r[k] += w * x[k]; }
      return r;
    },
  };
}

/** Viento uniforme para pruebas (o calma con kt = 0). Sin nubes. */
export function vientoFijo(dirDesde = 0, kt = 0) {
  const {u, v} = vientoUV(dirDesde, kt);
  return {fuente: kt ? `viento fijo de ${dirDesde}° a ${kt} kt (pruebas)` : 'calma (pruebas)', async prepara() {}, maxKt: () => kt, en: () => ({u, v, nube: 0})};
}

/**
 * El viento que se pueda tener (#109): el bueno; si no contesta, el de reserva; y si tampoco (o el vuelo cae fuera de la previsión), en calma. `falta` dice lo que la ruta no ha mirado:
 * 'nubes' con el de reserva, 'viento' y 'nubes' en calma. L: proveedores, del mejor al peor. Lo que haya salido vale para todo el cálculo: no se mezclan dos.
 */
export function vientoConReserva(L, log = () => {}) {
  let i = 0; const calma = vientoFijo(0, 0), todos = [...L, {...calma, fuente: 'sin viento: no se ha podido cargar la previsión', sinNubes: true, sinViento: true}], v = () => todos[i];
  return {
    get fuente() { return v().fuente; }, get falta() { return [...(v().sinViento ? ['viento'] : []), ...(v().sinNubes ? ['nubes'] : [])]; },
    async prepara(caja, t0, t1) { for (;;) try { return await v().prepara(caja, t0, t1); } catch (e) { if (i >= todos.length - 1) throw e; log(`${e.message}. Sigo con ${i + 1 < L.length ? 'la previsión del mapa de la app' : 'viento en calma'}.`); i++; } },
    maxKt: () => v().maxKt(), en: (...a) => v().en(...a),
  };
}

/**
 * El viento de reserva (#109): la previsión que la app ya publica para su mapa (data/vientos/a1000…a10000.json, scripts/fetch_vientos.py: Open-Meteo, 1°, cada 3 h, 48 h). Sirve cuando
 * Open-Meteo no contesta o ha llegado a su tope de peticiones. No trae nubes: `sinNubes` lo dice, y la ruta sale avisándolo. lee(nombre) → el JSON del fichero.
 */
export function vientoFicheros(lee) {
  const ALT = [1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000]; let F = null, maxKt = 0;
  const uv = (d, la, lo, k) => {
    let o = 0; for (const [la0, lo0, s, nx, ny] of d.rej) {
      const y = (la - la0) / s, x = (lo - lo0) / s;
      if (x >= 0 && y >= 0 && x <= nx - 1 && y <= ny - 1) { const i = Math.min(nx - 2, x | 0), j = Math.min(ny - 2, y | 0), f = x - i, g = y - j, a = o + 2 * (j * nx + i), V = d.uv[k], q = c => (V[a + c] * (1 - f) + V[a + 2 + c] * f) * (1 - g) + (V[a + 2 * nx + c] * (1 - f) + V[a + 2 * nx + 2 + c] * f) * g; return [q(0), q(1)]; }
      o += 2 * nx * ny;
    }
    throw new Error(`El viento de reserva no cubre ${la.toFixed(1)}, ${lo.toFixed(1)}`);
  };
  return {
    fuente: 'la previsión que la app publica para su mapa (Open-Meteo, malla de 1°, cada 3 h)', sinNubes: true,
    async prepara({s, n, o, e}, t0, t1) {
      F ||= await Promise.all(ALT.map(a => lee(`a${a}`))); const d = F[0];
      if (t0 < d.t0 * 1e3 || t1 > (d.t0 + (d.n - 1) * d.paso) * 1e3) throw new Error('El viento de reserva no llega a la hora de este vuelo');
      for (const [la, lo] of [[s, o], [s, e], [n, o], [n, e]]) uv(d, la, lo, 0);
      for (const x of F) for (const V of x.uv) for (let i = 0; i < V.length; i += 2) maxKt = Math.max(maxKt, Math.hypot(V[i], V[i + 1]));
    },
    maxKt: () => maxKt,
    en(lat, lon, altFt, t) {
      const a = Math.max(ALT[0], Math.min(ALT.at(-1), altFt)); let i = 0; while (i < ALT.length - 2 && ALT[i + 1] < a) i++; const g = (a - ALT[i]) / (ALT[i + 1] - ALT[i]);
      const d = F[0], x = Math.max(0, Math.min(d.n - 1, (t / 1e3 - d.t0) / d.paso)), k = Math.min(d.n - 2, x | 0), f = x - k, r = {u: 0, v: 0, nube: 0};
      for (const [l, w] of [[i, 1 - g], [i + 1, g]]) for (const [h, z] of [[k, 1 - f], [k + 1, f]]) { if (!(w * z)) continue; const q = uv(F[l], lat, lon, h); r.u += q[0] * w * z; r.v += q[1] * w * z; }
      return r;
    },
  };
}
