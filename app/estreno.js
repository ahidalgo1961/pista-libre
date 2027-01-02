{
// Lo nuevo, encendido (norma de Agustín, 29/12/2026): cuando sale una función que se puede encender y apagar, la app la enciende
// ella sola la primera vez, para que se vea que existe,
// y un aviso dice qué es y dónde se enciende y se apaga. Una sola vez por aparato: si la apagas, se queda apagada.
// - Si ya la habías tocado (hay elección guardada), no se toca.
// - Nunca se estrena sola una que mande datos, cueste dinero, pida permisos o condiciones, suene, o toque la ruta o el avión.
// - Nunca volando ni en el simulador: espera a que estés en el mapa.
// Para estrenar otra, una línea en ESTRENOS. Las que ya no son novedad se quitan de la lista: a quien instale la app después no le salen.
const CV = () => window.CV;
const KEY = 'pistalibre-estrenos';
const ESTRENOS = [
  {k: 'ptt', tocada: () => localStorage.getItem('pistalibre-ptt') !== null, pon: () => CV().ptt.pon(true),
    t: 'Nuevo: habla manteniendo pulsado. En el simulador, el botón azul «PTT» es la radio (se quita en Radio → «Botón PTT»). En toda la app, el morado es Maverick.'},
  {k: 'viento', tocada: () => localStorage.getItem('pistalibre-viento') !== null, pon: () => CV().vientoCapa.setOn(true),
    t: 'Nuevo: el viento previsto, en el mapa. Se apaga y se enciende en Capas → «Viento». En la lengüeta «Meteo» cambias la altura, la hora o la velocidad de las líneas.'},
  {k: 'eje', tocada: () => localStorage.getItem('pistalibre-eje') !== null, pon: () => CV().eje.enciende(),
    t: 'Nuevo: con una ruta activa, el eje de la pista sale prolongado en el mapa, a trazos blancos: unas millas en el despegue y hasta el final en el destino. Se cambia o se quita en Capas → «Eje de la pista».'},
  {k: 'navmapa', tocada: () => localStorage.getItem('pistalibre-nav-enmapa') !== null, pon: () => CV().navegacion.enMapa(true),
    t: 'Nuevo: con una ruta, la distancia, el tiempo (ETE) y la llegada (ETA) se quedan sobre el mapa. Se quita y se pone en la lengüeta «Navegación» → «En el mapa».'},
  {k: 'llegada', tocada: () => localStorage.getItem('pistalibre-llegada') !== null, pon: () => CV().llegada.pon(true),
    t: 'Nuevo: la tarjeta de llegada. A 10 NM del destino te enseña la pista como la vas a ver, el viento y el circuito, y te lo dice. Se cambia o se quita en Capas → «Tarjeta de llegada».'},
];
const hechos = () => JSON.parse(localStorage.getItem(KEY) || '[]');
async function estrena() {
  if (CV().modos?.modo !== 'mapa' || document.querySelector('dialog[open]')) return false;
  for (const e of ESTRENOS) {
    if (hechos().includes(e.k)) continue;
    const tocada = e.tocada();
    localStorage.setItem(KEY, JSON.stringify([...hechos(), e.k]));
    if (tocada) continue;
    CV().log?.('estreno', `se enciende «${e.k}» por primera vez`);
    try { await e.pon(); CV().toast(e.t, 14000); } catch (x) { CV().log?.('estreno', `«${e.k}» no se ha podido encender: ${x.message}`, 2); }
  }
  return true;
}
// con el aviso de uso o el cursillo delante no se vería: se espera a que se cierren
const mira = () => estrena().then(ya => { if (!ya) setTimeout(mira, 3000); });
setTimeout(mira, 2500);
CV().estreno = {lista: ESTRENOS.map(e => e.k)};
}
