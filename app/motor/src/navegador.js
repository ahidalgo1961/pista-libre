// Lo que solo sirve en el navegador (o en un Web Worker): leer los datos de la app por fetch y decodificar
// las teselas de relieve con un canvas. Es lo que usará Pista Libre al integrar el motor.
import {prepara, preparaRutasApp, preparaObstaculos} from './datos.js';
import {terrenoTeselas, rgbAElevacion, bajaTesela} from './terreno.js';
import {vientoOpenMeteo, vientoConReserva, vientoFicheros} from './viento.js';

const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`No se pudo leer ${url} (HTTP ${r.status})`); return r.json(); };

/** Datos de la app (base = la carpeta data/ de la web). Las rutas VFR solo se usan si traen la referencia de su altitud. */
export async function cargaDatos(base = 'data/') {
  const [a1, a2, e1, e2, rv, ob] = await Promise.all(['aerodromos', 'aerodromos_fr', 'espacios', 'espacios_fr', 'rutasvfr', 'obstaculos'].map(n => json(`${base}${n}.json`)));
  const d = prepara([a1, a2], [e1, e2]);
  d.rutas = preparaRutasApp(rv.items); d.obstaculos = preparaObstaculos(ob);
  return d;
}

/** Relieve Terrarium decodificado con OffscreenCanvas (vale dentro de un Worker). */
export function terrenoNavegador({z = 10} = {}) {
  return terrenoTeselas({z, async obten(z, x, y) {
    const r = await bajaTesela(z, x, y);
    const bmp = await createImageBitmap(await r.blob(), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
    const cv = new OffscreenCanvas(bmp.width, bmp.height), g = cv.getContext('2d', {willReadFrequently: true});
    g.drawImage(bmp, 0, 0);
    return {ancho: bmp.width, alto: bmp.height, e: rgbAElevacion(g.getImageData(0, 0, bmp.width, bmp.height).data, bmp.width, bmp.height, 4)};
  }});
}

/** Viento de Open-Meteo con caché en memoria mientras viva la página o el Worker. Con base (la carpeta data/), si no contesta, el que publica la app para su mapa; y si tampoco, en calma y dicho. */
export function vientoNavegador({log = t => console.warn(t), base = null} = {}) {
  const m = new Map();
  const om = vientoOpenMeteo({log, espera: !base, cache: {lee: async k => m.get(k) || null, guarda: async (k, v) => { m.set(k, v); }}});
  return base ? vientoConReserva([om, vientoFicheros(n => json(`${base}vientos/${n}.json`))], log) : om;
}
