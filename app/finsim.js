{
// Acabar un vuelo simulado y chocar con el terreno.
// · Terminar: Más → «Terminar el vuelo» (la primera fila), el botón del aviso al volver al mapa y el del aviso al aterrizar. En el aire, pregunta antes.
// · El choque (Ajustes → Simulador → «Chocar con el terreno»): apagado, de serie, el avión rebota y sigue subiendo; encendido, el vuelo se para ahí y se elige: un minuto antes, otra vez desde
//   el principio, seguir N ft más arriba en el mismo sitio (a elegir; se recuerda), o acabar. Fuera de los campos, encendido, tocar despacio y nivelado es una toma fuera de campo, no un choque. La física, en gps.js (tierra).
const CV = () => window.CV, K = 'pistalibre-sim-choque', esc = s => CV().esc(String(s ?? '')); let dlg = null;
const puede = () => localStorage.getItem(K) === '1';
function hoja(t, p, B) {
  if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja finsim'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = dlg._B[+b.dataset.f][2], n = cuanto(); if (b.closest('.fsalt') && !n) return CV().toast('Pon cuántos pies, de 100 a 10.000.', 3000, {ojo: true}); dlg.close(); f?.(n); });
    dlg.addEventListener('input', e => { if (e.target.matches('.fsalt input')) rotula(); });
    dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.fsalt input')) { e.preventDefault(); dlg.querySelector('.fsalt [data-f]')?.click(); } }); }
  dlg._B = B; dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>${esc(t)}</h2></div><p class="fsp">${esc(p)}</p>${B.map(([x, d, , campo], i) => campo ? `<div class="fsalt"><input type="number" inputmode="numeric" min="100" max="10000" step="100" value="${subir()}" aria-label="Cuántos pies más arriba" title="Cuántos pies sube el avión, en el mismo sitio (de 100 a 10.000)"><span>ft</span><button type="button" data-f="${i}" class="${i ? 'rsotro' : 'rsgran'}" title="${esc(d)}">${esc(x)}</button></div>` : `<button type="button" data-f="${i}" class="${i ? 'rsotro' : 'rsgran'}" title="${esc(d)}">${esc(x)}</button>`).join('')}`; if (!dlg.open) dlg.showModal(); rotula();
}
// «Seguir más arriba»: cuántos pies, a elegir; se recuerda el último
const KS = 'pistalibre-sim-subir', subir = () => +localStorage.getItem(KS) || 1000, miles = n => n.toLocaleString('es-ES', {useGrouping: 'always'});
const cuanto = () => { const i = dlg?.querySelector('.fsalt input'); if (!i) return null; const n = Math.round(+i.value / 10) * 10; return n >= 100 && n <= 10000 ? n : 0; };
function rotula() { const b = dlg?.querySelector('.fsalt [data-f]'), n = cuanto(); if (b) b.textContent = n ? `Seguir ${miles(n)} ft más arriba` : 'Seguir más arriba'; }
const acaba = () => { CV().log?.('sim', 'vuelo terminado'); CV().modos.termina(); };
function termina() {
  const s = CV().simEstado?.(); if (!s || s.suelo) return acaba();
  const era = CV().simPausado?.(); CV().simPausa?.(true); hoja('¿Terminar el vuelo?', 'Estás en el aire. La grabación se queda en la caja negra del avión.', [['Terminar el vuelo', 'Cerrar el simulador y volver al mapa', acaba], ['Seguir volando', 'No cerrar nada', () => CV().simPausa?.(era && CV().modos.modo !== 'sim')]]);
}
// lo llama gps.js con el avión ya parado donde ha chocado. antes: vuelve a donde estaba hace un minuto
function choque(ft, vs, antes) {
  const ruta = !!CV().ruta?.h.hayAct; document.querySelectorAll('dialog[open]').forEach(d => d !== dlg && d.close());
  hoja('Has chocado con el terreno', `Ahí el suelo está a ${(Math.round(ft / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} ft${vs < -300 ? ` y bajabas a ${(Math.round(-vs / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} ft/min` : ''}. El vuelo se para aquí.`,
    [...(antes ? [['Volver un minuto atrás', 'El avión vuelve a donde estaba hace un minuto, para salir de otra manera', antes]] : []),
      ['Seguir más arriba', 'El avión sube esos pies en el mismo sitio y sigue volando a esa altitud', n => { const a = Math.ceil((ft + n) / 100) * 100; localStorage.setItem(KS, String(n)); CV().log?.('sim', `choque: sigue ${n} ft más arriba, a ${a} ft`); CV().simAltura(a); CV().simPon?.('altSel', a); CV().simPausa?.(false); }, 1],
      ...(ruta ? [['Empezar otra vez la ruta', 'Desde la salida', () => { CV().rutaCtl.activar(false); CV().rutaCtl.activar(true); CV().simPausa?.(false); }]] : []),
      ['Terminar el vuelo', 'Cerrar el simulador y volver al mapa', acaba]]);
}
CV().finSim = {termina, acaba, choque, get choca() { return puede(); }, set choca(v) { localStorage.setItem(K, v ? '1' : '0'); CV().log?.('sim', `chocar con el terreno: ${v ? 'sí' : 'no'}`); }};
}
