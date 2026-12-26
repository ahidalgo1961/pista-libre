// Relieve: teselas Terrarium (las mismas que usa la app: AWS, datos de Mapzen).
// Elevación (m) = R·256 + G + B/256 − 32.768. A zoom 10 cada píxel cubre unos 120 m en el ecuador (unos 90 m a 40° N).
// Interfaz que usa el motor: await prepara(caja), luego elev(lat, lon) y recorre(caja, fn) síncronos.
// Este módulo no depende de Node ni del navegador: quien lo usa le da `obten(z, x, y)` → {ancho, alto, e: Float32Array en m}
// (en Node, nodo.js; en el navegador, navegador.js).

export const URL_TERRARIUM = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

/** Descarga una tesela. Si la red falla o el servidor da 5xx, lo intenta tres veces más (a los 2, 5 y 10 s); después, falla. */
export async function bajaTesela(z, x, y, espera = ms => new Promise(r => setTimeout(r, ms))) {
  let ultimo;
  for (const ms of [0, 2000, 5000, 10000]) {
    if (ms) await espera(ms);
    let r;
    try { r = await fetch(URL_TERRARIUM(z, x, y)); } catch (e) { ultimo = new Error(`No se pudo descargar el relieve (tesela ${z}/${x}/${y}): ${e.cause?.code || e.message}`, {cause: e}); continue; }
    if (r.ok) return r;
    ultimo = new Error(`No se pudo descargar el relieve (tesela ${z}/${x}/${y}): HTTP ${r.status}`);
    if (r.status < 500) break;
  }
  throw ultimo;
}
const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const x2lon = (x, z) => x / 2 ** z * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(Math.sinh(n)); };

/** RGB(A) de una tesela Terrarium → elevaciones en metros. */
export function rgbAElevacion(px, ancho, alto, bpp) {
  const e = new Float32Array(ancho * alto);
  for (let i = 0; i < ancho * alto; i++) e[i] = px[i * bpp] * 256 + px[i * bpp + 1] + px[i * bpp + 2] / 256 - 32768;
  return e;
}

/** Proveedor de relieve por teselas. Si una tesela no se puede obtener, falla: no se calcula sobre relieve desconocido. */
export function terrenoTeselas({z = 10, obten, fuente = `Teselas Terrarium (AWS, Mapzen), zoom ${z}`, simultaneas = 8}) {
  const teselas = new Map();                                  // "x/y" → {ancho, alto, e}
  async function carga(x, y) { const clave = `${x}/${y}`; if (!teselas.has(clave)) teselas.set(clave, await obten(z, x, y)); }
  const api = {
    fuente,
    /** Descarga todas las teselas que cubren la caja {s, n, o, e}. */
    async prepara({s, n, o, e}) {
      const x0 = Math.floor(lon2x(o, z)), x1 = Math.floor(lon2x(e, z)), y0 = Math.floor(lat2y(n, z)), y1 = Math.floor(lat2y(s, z));
      const cola = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) cola.push([x, y]);
      const obreros = Array.from({length: simultaneas}, async () => { while (cola.length) { const [x, y] = cola.pop(); await carga(x, y); } });
      await Promise.all(obreros);
      return cola.length;
    },
    /** Elevación máxima (m) en los 2×2 píxeles que rodean el punto. Lanza si la tesela no está preparada. */
    elev(lat, lon) {
      const fx = lon2x(lon, z) * 256, fy = lat2y(lat, z) * 256; let m = -Infinity;
      for (const dx of [0, 1]) for (const dy of [0, 1]) {
        const gx = Math.floor(fx - 0.5) + dx, gy = Math.floor(fy - 0.5) + dy, tx = Math.floor(gx / 256), ty = Math.floor(gy / 256);
        const t = teselas.get(`${tx}/${ty}`); if (!t) throw new Error(`Relieve no preparado en ${lat.toFixed(3)}, ${lon.toFixed(3)}`);
        const v = t.e[(gy - ty * 256) * t.ancho + (gx - tx * 256)]; if (v > m) m = v;
      }
      return m;
    },
    /** Llama a fn(lat, lon, elev_m) con cada píxel de las teselas cargadas que cae dentro de la caja. */
    recorre({s, n, o, e}, fn) {
      for (const [clave, t] of teselas) {
        const [tx, ty] = clave.split('/').map(Number);
        for (let py = 0; py < t.alto; py++) {
          const lat = y2lat(ty + (py + 0.5) / 256, z); if (lat < s || lat > n) continue;
          for (let px = 0; px < t.ancho; px++) {
            const lon = x2lon(tx + (px + 0.5) / 256, z); if (lon < o || lon > e) continue;
            fn(lat, lon, t.e[py * t.ancho + px]);
          }
        }
      }
    },
  };
  return api;
}

/** Relieve sintético para pruebas: fn(lat, lon) → metros. */
export function terrenoFuncion(fn, paso = 0.01) {
  return {
    fuente: 'relieve sintético (pruebas)',
    async prepara() {},
    elev: (lat, lon) => fn(lat, lon),
    recorre({s, n, o, e}, cb) { for (let la = s; la <= n; la += paso) for (let lo = o; lo <= e; lo += paso) cb(la, lo, fn(la, lo)); },
  };
}
