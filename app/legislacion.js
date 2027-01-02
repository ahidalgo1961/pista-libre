{
// Legislación: solo enlaces a las webs oficiales (EUR-Lex, BOE, EASA y AESA). Aquí no se copia ni se resume ninguna norma: cambian, y la app se quedaría atrás sin avisar.
// Se enlaza a la página de cada norma que lleva siempre a su texto consolidado de hoy, no a una versión con fecha. Al tocar una dirección, compruébala en un navegador.
const CV = () => window.CV, esc = t => CV().esc(t);
const UE = c => `https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX:${c}`, BOE = r => `https://www.boe.es/buscar/act.php?id=${r}`, AESA = p => `https://www.seguridadaerea.gob.es/es/ambitos/${p}`;
const NORMAS = [
  {t: 'Reglamento del aire (SERA)', l: [
    ['SERA: Reglamento (UE) 923/2012', 'Las reglas del aire en Europa. Elige arriba la versión consolidada actual', UE('32012R0923'), 'EUR-Lex'],
    ['SERA, edición de lectura fácil', 'Con el material de guía de EASA, en PDF y en línea (en inglés)', 'https://www.easa.europa.eu/en/document-library/easy-access-rules/easy-access-rules-standardised-european-rules-air', 'EASA'],
    ['Real Decreto 1180/2018', 'Desarrolla el SERA en España', BOE('BOE-A-2018-15406'), 'BOE']]},
  {t: 'Aviación general', l: [
    ['Ley 48/1960, sobre Navegación Aérea', 'La ley básica de la aviación en España', BOE('BOE-A-1960-10905'), 'BOE'],
    ['Ley 21/2003, de Seguridad Aérea', 'Obligaciones, inspección y sanciones', BOE('BOE-A-2003-13616'), 'BOE'],
    ['Operaciones: Reglamento (UE) 965/2012', 'La parte NCO (anexo VII) es la del vuelo no comercial con aviones sencillos', UE('32012R0965'), 'EUR-Lex'],
    ['Licencias: Reglamento (UE) 1178/2011', 'La parte FCL (anexo I): LAPL, PPL y habilitaciones', UE('32011R1178'), 'EUR-Lex'],
    ['Aviación general en AESA', 'Normativa, guías y trámites', AESA('aviacion-general'), 'AESA']]},
  {t: 'ULM en España', l: [
    ['Real Decreto 765/2022', 'El uso de los ultraligeros: qué es un ULM y cómo y dónde vuela', BOE('BOE-A-2022-16402'), 'BOE'],
    ['Real Decreto 123/2015', 'La licencia y las habilitaciones del piloto de ultraligero', BOE('BOE-A-2015-2670'), 'BOE'],
    ['Real Decreto 141/2025', 'La aeronavegabilidad de los ULM', BOE('BOE-A-2025-3781'), 'BOE'],
    ['Los ULM en AESA', 'Normativa, preguntas y trámites', AESA('aviacion-general/aeronaves-de-estructura-ultraligera-ulm'), 'AESA']]}];
let dlg = null;
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg legdlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); });
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Legislación</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      ${NORMAS.map(g => `<section class="mnav"><h3>${esc(g.t)}</h3>${g.l.map(([t, d, u, de]) => `<a class="doc" href="${esc(u)}" target="_blank" rel="noopener" title="Abrir en la web de ${esc(de)}, en el navegador"><span class="pdf">${esc(de)}</span><span>${esc(t)}<small>${esc(d)}</small></span></a>`).join('')}</section>`).join('')}
      <p class="cxn">Son enlaces a las webs oficiales: hace falta internet. No están todas las normas, solo las básicas. Vale lo publicado en el BOE y en el Diario Oficial de la UE.</p>`;
  }
  if (!dlg.open) dlg.showModal();
}
CV().legislacion = {abre, NORMAS};
}
