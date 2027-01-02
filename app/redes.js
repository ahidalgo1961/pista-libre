{
// Las dos redes a la vez, en la app de Android: la wifi del avión para los sensores y los datos móviles para lo demás. Lo hace RedesPlugin.java; aquí solo se cuenta.
// En la web no hay nada que hacer: un navegador no puede elegir por qué red sale.
const CV = () => window.CV, P = CV().nativo?.('Redes') || null;
const TXT = {buscando: 'Esta wifi no tiene internet. Buscando los datos móviles…', datos: 'Internet por los datos móviles, a la vez que esta wifi.', sindatos: 'Sin internet: esta wifi no tiene, y no hay datos móviles.', fallo: 'Esta wifi no tiene internet, y no se han podido usar los datos móviles.'};
let est = 'normal', det = ''; const dicho = new Set();      // (en vuelo la cobertura va y viene: cada cosa se dice una vez por wifi; el estado de ahora está en «Sensores del avión»)
function llega(e) {
  if (!e?.est || e.est === est && (e.d || '') === det) return; est = e.est; det = e.d || '';
  CV().log?.('redes', `${est === 'normal' ? 'una sola red, la que lleve Android' : TXT[est] || est}${det ? ` (${det})` : ''}`, est === 'fallo' ? 2 : est === 'sindatos' ? 1 : 0);
  if (est === 'normal') return dicho.clear();
  if (est === 'datos') window.dispatchEvent(new Event('online'));      // lo que se quedó a medias por la wifi, que se vuelva a pedir ya
  if (est === 'buscando' || dicho.has(est)) return; dicho.add(est);
  if (est === 'datos') CV().toast('Esta wifi no tiene internet: Pista Libre sigue por los datos móviles.', 6000);
  else CV().toast(`${TXT[est]} Sigue lo que ya está guardado.`, 9000, {ojo: true});
}
if (P) (async () => { try { await P.addListener('estado', llega); llega(await P.estado()); } catch (e) { CV().log?.('redes', `no se sabe por qué red va: ${e.message}`, 2); } })();
CV().redes = {get est() { return est; }, get texto() { return TXT[est] || ''; }};
}
