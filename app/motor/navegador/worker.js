// Web Worker del motor: la app le manda {id, entrada, escalas?} y recibe {id, salida} o {id, error}; con escalas: true
// usa las fases B y C (repostar y, con entrada.escalas.max_dias > 1, dormir fuera), y va mandando {id, progreso: texto}. Así el cálculo
// (de 2 a 30 s) no congela el mapa. `base` es la carpeta data/ de la web, relativa a este fichero.
// Con siempre: true, si lo pedido no sale da la que más se acerca, con lo que exige (rutaSiempre).
// Con comparar: (la salida de antes) calcula las demás opciones (src/opciones.js): manda {id, opcion} según salen y, al acabar, {id, salida: 'hecho'}.
import {rutaMejor, rutaSiempre, opciones} from '../src/opciones.js';
import {rutaConEscalas} from '../src/etapas.js';
import {cargaDatos, terrenoNavegador, vientoNavegador} from '../src/navegador.js';

let datos = null, vto = null;      // vto: el viento ya pedido para esta misma ruta y hora: las opciones no lo vuelven a pedir
const terreno = terrenoNavegador();
self.onmessage = async ({data: {id, entrada, escalas = false, siempre = false, comparar = null, base = '../../app/data/'}}) => {
  try {
    datos ||= cargaDatos(new URL(base, self.location.href).href);
    const k = [entrada.origen, entrada.destino, entrada.salida_utc].join(); if (vto?.k !== k) vto = {k, v: vientoNavegador({base: new URL(base, self.location.href).href, log: t => self.postMessage({id: vto.id, progreso: t})})}; vto.id = id;
    const prov = {datos: await datos, terreno, viento: vto.v};
    if (comparar) { await opciones(entrada, prov, comparar, opcion => self.postMessage({id, opcion})); return self.postMessage({id, salida: 'hecho'}); }
    const salida = escalas ? await rutaConEscalas(entrada, prov, {log: t => self.postMessage({id, progreso: t})}) : siempre ? await rutaSiempre(entrada, prov, t => self.postMessage({id, progreso: `Así no hay paso. Pruebo ${t}`})) : await rutaMejor(entrada, prov);
    self.postMessage({id, salida});
  } catch (e) {
    datos = null;                                                 // si lo que falló fue la carga, se reintenta la próxima vez
    self.postMessage({id, error: e.message || String(e)});
  }
};
