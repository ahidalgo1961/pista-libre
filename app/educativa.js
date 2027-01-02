{
// Al arrancar, siempre (orden de Agustín, 27/12/2026): para qué es la app y para qué no. No bloquea nada, y se queda hasta que se pulsa «Entendido». El cursillo espera a que se cierre.
// El aviso entero sale con «Leer el aviso completo», y está también en Menú → «Aviso legal». Los dos textos se cambian solo aquí (el manual enlaza a la app). Lo redactó Claude: no lo ha revisado un abogado.
const CV = () => window.CV; let el = null, dlg = null;
const TXT = 'No es, bajo ningún concepto, una herramienta para el vuelo real, aunque técnicamente pueda abrirse a bordo. No está certificada, y sus datos pueden tener errores o estar anticuados.';
const TODO = [
  ['Para qué es', 'Pista Libre tiene una finalidad exclusivamente educativa y formativa: aprender, practicar en el simulador y repasar. No es un producto aeronáutico, no está certificada ni aprobada por ninguna autoridad de aviación, y no es una fuente oficial.'],
  ['Para qué no es', 'No debe considerarse, bajo ningún concepto, una herramienta para el vuelo real: ni para prepararlo, ni para navegar, ni para decidir a bordo. Que se pueda abrir en un avión, o que tenga un modo con GPS, no cambia esto.'],
  ['Los datos', 'Los campos, las pistas, las frecuencias, los espacios aéreos, los obstáculos, el relieve, la meteorología, los NOTAM y el tráfico vienen de terceros. Pueden faltar, estar equivocados, llegar tarde o haber cambiado. Que la app no avise de algo no significa que no exista.'],
  ['Los cálculos y la inteligencia artificial', 'Las rutas, los tiempos, el combustible, las prestaciones, el planeo y el peso y centrado son aproximaciones. Lo que dicen Maverick, el ángel y la radio lo genera una inteligencia artificial, que puede equivocarse aunque suene segura.'],
  ['El simulador y las lecciones', 'Son simplificaciones: tu avión no se comporta igual. No sustituyen a la instrucción con un instructor habilitado ni dan ninguna habilitación.'],
  ['El apodo de este aparato y lo que mandas', 'No hay que registrarse. La app se inventa un apodo para este aparato, que puedes cambiar, y lo guarda aquí. Solo sale si mandas un aviso o un correo desde «Sugerencias y fallos», junto con la versión, el modo y el tipo de aparato, y sirve para saber que varios avisos vienen del mismo. Identifica al aparato, no a ti, salvo que pongas tu nombre. Antes de enviar ves todo lo que se manda.'],
  ['Lo que manda', 'La publicación de información aeronáutica (AIP), los NOTAM, la meteorología aeronáutica oficial, las cartas en vigor, el manual de vuelo de tu avión, las instrucciones del control de tránsito aéreo y las normas de cada país.'],
  ['Quién responde', 'El piloto al mando es el único responsable de la preparación y de la realización de su vuelo. Quien use la app fuera de su finalidad lo hace por su cuenta y riesgo.'],
  ['Garantías y responsabilidad', 'La app se ofrece gratis, tal como está, sin garantía de que sea exacta, completa, esté disponible o sirva para un fin concreto. En la medida en que la ley lo permita, sus autores no responden de los daños que se deriven de usarla o de no poder usarla. Nada de esto limita los derechos ni las responsabilidades que la ley no permite excluir.']];
function abre() {
  if (el) return; el = Object.assign(document.createElement('div'), {className: 'avedu'}); el.setAttribute('role', 'alert');
  el.innerHTML = `<p><b>Uso exclusivamente educativo y formativo.</b> ${TXT}</p><button type="button" class="avmas" title="Leer el aviso legal entero">Aviso completo</button><button type="button" class="avok" title="Cerrar este aviso">Entendido</button>`;
  el.querySelector('.avok').onclick = cierra; el.querySelector('.avmas').onclick = todo; for (const t of ['pointerdown', 'click', 'touchstart']) el.addEventListener(t, e => e.stopPropagation(), {passive: true}); document.body.append(el);
}
function cierra() { el?.remove(); el = null; CV().log?.('app', 'aviso educativo: entendido'); }
function todo() {
  if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja avlegal'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Aviso legal</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>${TODO.map(([t, x]) => `<h3>${t}</h3><p>${x}</p>`).join('')}`;
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); }); dlg.addEventListener('keydown', e => e.stopPropagation()); }
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
CV().educativa = {abre, cierra, todo, TXT, TODO, get on() { return !!el; }};
if (!navigator.webdriver) abre();      // (en las pruebas automáticas, no: taparía lo que prueban)
}
