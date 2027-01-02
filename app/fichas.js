{
// Fichas de escuela de los instrumentos (relojes clásicos y pantalla digital del simulador): tocas un instrumento y sale
// qué mide, cómo funciona, cómo se lee, sus errores y trampas, y algo para practicar en el simulador. Al pie, dónde
// ampliarlo en los manuales de la FAA (dominio público, en inglés). Orientativo: mandan el manual del avión y el instructor.
const CV = () => window.CV;
const PHAK = 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak';
const MANUALES = 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation';
const F = {
  asi: {t: 'Anemómetro (velocidad indicada, IAS)', mide: 'La velocidad del avión respecto al aire, a partir de la <b>presión dinámica</b>: la diferencia entre la presión total que entra por el <b>tubo pitot</b> y la presión estática de las <b>tomas estáticas</b>.',
    como: 'Dentro hay un diafragma: por dentro le llega la presión del pitot y por fuera la estática. Cuanto más rápido vas, más se hincha y más gira la aguja.',
    lee: `<ul><li><b>Arco blanco</b>: de Vs0 (pérdida con flaps y tren fuera) a Vfe (máxima con flaps).</li><li><b>Arco verde</b>: de Vs1 (pérdida limpio) a Vno (máxima estructural de crucero).</li>
      <li><b>Arco amarillo</b>: de Vno a Vne, solo con aire en calma y con cuidado.</li><li><b>Raya roja</b>: Vne, nunca exceder.</li>
      <li>Marca <b>IAS</b>. La velocidad verdadera (TAS) es mayor con la altitud: aproximadamente un <b>2 % más por cada 1.000 ft</b>. Las velocidades de pérdida y de los arcos van en IAS: valen a cualquier altitud.</li></ul>`,
    err: `<ul><li><b>Pitot obstruido</b> (hielo, insectos, la funda puesta): si el drenaje también se tapa, el anemómetro se porta como un altímetro: <b>marca más al subir y menos al bajar</b>. Muy traicionero.</li>
      <li><b>Toma estática obstruida</b>: al bajar marca <b>más</b> de lo real y al subir marca <b>menos</b>. Si tu avión la tiene, usa la estática alternativa.</li>
      <li>Errores de instalación y de posición: la tabla de calibración del manual pasa de IAS a CAS.</li></ul>`,
    sim: 'Sube a 8.000 ft a 100 kt de TAS: el anemómetro marcará unos 86 kt. En la pantalla digital ves la IAS en la cinta y la TAS abajo a la izquierda.',
    pfd: 'En la pantalla digital es la <b>cinta de la izquierda</b>: el número en la caja negra es la IAS, y las franjas de colores del borde son los mismos arcos.'},
  ai: {t: 'Horizonte artificial (indicador de actitud)', mide: 'La <b>actitud</b> del avión: el <b>alabeo</b> (cuánto inclinas las alas) y el <b>cabeceo</b> (morro arriba o abajo) respecto al horizonte real.',
    como: 'Un <b>giróscopo</b> que gira muy deprisa y, por su <b>rigidez en el espacio</b>, mantiene su orientación mientras el avión se mueve a su alrededor. En las avionetas clásicas suele moverlo la succión (bomba de vacío); en las modernas, sensores electrónicos (AHRS).',
    lee: `<ul><li>El <b>avioncito</b> fijo es tu avión; la línea entre azul y marrón es el horizonte.</li><li>Arriba, el <b>índice de alabeo</b> con marcas a 10°, 20°, 30°, 45° y 60°.</li>
      <li>Las rayas horizontales son grados de <b>cabeceo</b> (de 5 en 5).</li><li>Es el <b>instrumento central</b>: la vista va de él a los demás y vuelve («escaneo en T»).</li></ul>`,
    err: `<ul><li><b>Fallo de la succión</b>: se va inclinando poco a poco sin que lo notes. Vigila el manómetro de succión y compáralo con el coordinador y el variómetro.</li>
      <li>Los antiguos se «tumban» si superas sus límites de alabeo o cabeceo; tras arrancar tardan unos minutos en ponerse rectos.</li>
      <li>Pequeños errores tras virajes largos o aceleraciones fuertes (precesión).</li></ul>`,
    sim: 'Pon un viraje: a 90 kt, el viraje estándar (3° por segundo) pide unos <b>14° de alabeo</b>. Regla rápida: velocidad en nudos ÷ 10 + 5. Con turbulencia, aprende a leer la media.',
    pfd: 'En la pantalla digital ocupa <b>todo el fondo</b>: el cielo y la tierra, la escala de cabeceo en el centro y la de alabeo arriba, con el triángulo que marca el alabeo y la barrita de deslizamiento debajo.'},
  alt: {t: 'Altímetro', mide: 'La <b>altitud</b> a partir de la presión estática del aire: cuanto más subes, menos presión. Marca la altura sobre el nivel de presión que cales en la ventanilla.',
    como: 'Unas <b>cápsulas aneroides</b> selladas se dilatan al bajar la presión y mueven las agujas. Con la ventanilla (Kollsman) calas la presión de referencia.',
    lee: `<ul><li>Tres agujas: la <b>larga</b> marca centenas de pies (una vuelta = 1.000 ft), la <b>corta</b> miles y la <b>fina</b> decenas de miles.</li>
      <li>Con <b>QNH</b> marca la <b>altitud sobre el nivel del mar</b>: la de las cartas y los techos de los espacios aéreos. Con <b>QFE</b>, la altura sobre el campo. Con <b>1013 hPa</b> (estándar) marca altitud de presión: los <b>niveles de vuelo</b>, por encima de la altitud de transición (mírala en la carta o en el AIP).</li>
      <li>Cerca del mar, <b>1 hPa ≈ 27-30 ft</b>.</li></ul>`,
    err: `<ul><li><b>Mal calado</b>: si no actualizas el QNH y vas hacia bajas presiones, el altímetro marca <b>más</b> de lo que vas. «<b>De alta a baja, ojo abajo</b>».</li>
      <li><b>Aire frío</b>: con temperaturas bajo la estándar vas más bajo de lo que marca (unos 4 % por cada 10 °C por debajo). Lo mismo: «de calor a frío, ojo abajo».</li>
      <li>Leer mal las agujas por <b>10.000 ft</b> (la aguja fina) o por 1.000 ft: error clásico.</li><li>Toma estática obstruida: el altímetro se queda congelado.</li></ul>`,
    sim: 'En «Para el instructor», cambia el «QNH del día» y mira cuánto error lleva el altímetro hasta que el alumno cale el QNH correcto. Con 1013 STD ves la altitud de presión.',
    pfd: 'En la pantalla digital es la <b>cinta de la derecha</b>: la caja negra es la altitud indicada; arriba, en cian, la altitud seleccionada; abajo, el calado (en ámbar si no coincide con el QNH del día).'},
  tc: {t: 'Coordinador de virajes y bola', mide: 'El <b>ritmo de viraje</b> (cuántos grados por segundo giras) y, con la bola, si el viraje está <b>coordinado</b> (sin derrapar ni resbalar).',
    como: 'Un giróscopo eléctrico inclinado unos 30°, que nota tanto el alabeo como el giro. La <b>bola</b> es un inclinómetro: una bolita en un tubo con líquido.',
    lee: `<ul><li>Con el avioncito en la marca «L» o «R», haces un <b>viraje estándar</b>: 3° por segundo, 360° en 2 minutos.</li>
      <li><b>No da cabeceo</b>: el avioncito no indica si el morro está arriba o abajo.</li>
      <li><b>«Pisa la bola»</b>: si la bola se sale hacia un lado, pisa el pedal de ese lado para centrarla.</li></ul>`,
    err: `<ul><li>Bola hacia dentro del viraje: <b>resbalas</b> (falta pie o sobra alabeo). Bola hacia fuera: <b>derrapas</b> (sobra pie). Derrapar cerca de la pérdida es la receta de la barrena.</li>
      <li>Al ser eléctrico, es el respaldo si falla la succión del horizonte.</li></ul>`,
    sim: 'Con rumbo elegido, el simulador vira al ritmo estándar: mira que el avioncito queda en la marca. La bola solo se mueve con turbulencia.',
    pfd: 'En la pantalla digital no hay un reloj aparte: el ritmo de viraje se ve en lo deprisa que gira la rosa y la coordinación en la <b>barrita bajo el triángulo de alabeo</b>.'},
  dg: {t: 'Direccional (indicador de rumbo)', mide: 'El <b>rumbo</b> hacia el que apunta el morro.',
    como: 'Un giróscopo que mantiene su orientación. No sufre los errores de la brújula, pero <b>no sabe dónde está el norte</b>: se ajusta con la brújula y se desvía con el tiempo (precesión).',
    lee: `<ul><li>Arriba, bajo el triángulo, el rumbo actual. N, E, S, W y los números en decenas de grados (3 = 030°, 12 = 120°).</li>
      <li>La marca naranja es el <b>rumbo seleccionado</b>; la flecha rosa, el rumbo al punto al que vas de la ruta.</li></ul>`,
    err: `<ul><li><b>Se desvía</b>: ajústalo con la brújula cada 15 minutos, en vuelo recto y nivelado y sin acelerar.</li>
      <li>La <b>brújula</b> engaña en los virajes y al acelerar (en el hemisferio norte, acelerando al este o al oeste marca un giro al norte). Por eso se usa el direccional.</li>
      <li>Rumbo no es derrota: con viento, el avión va de lado (deriva).</li></ul>`,
    sim: 'El simulador da <b>rumbos verdaderos</b> y su direccional no se desvía. Pon viento cruzado y compara el rumbo (morro) con la derrota (TRK) del GPS: la diferencia es la deriva.',
    pfd: 'En la pantalla digital es la <b>rosa de abajo</b>: la marca cian es el rumbo elegido, el triángulo magenta del borde la derrota real y la flecha magenta el tramo de la ruta, con el trozo del medio apartado hacia donde queda la línea.'},
  vsi: {t: 'Variómetro (velocidad vertical)', mide: 'Lo que <b>subes o bajas</b>, en pies por minuto.',
    como: 'Compara la presión estática de ahora con la de hace unos segundos (a través de una fuga calibrada). Por eso va un poco <b>por detrás</b>.',
    lee: `<ul><li>Agujas arriba: subes; abajo: bajas. Escala en cientos de pies por minuto.</li><li>Da la <b>tendencia</b> (si empiezas a subir o bajar) enseguida, pero el valor exacto tarda <b>6-9 segundos</b> en estabilizarse.</li></ul>`,
    err: `<ul><li><b>No persigas la aguja</b>: tras un cambio, espera a que se asiente.</li><li>En turbulencia da saltos: usa la media.</li><li>Toma estática obstruida: se queda en cero.</li></ul>`,
    sim: 'Sube con 500 ft/min de régimen: a 90 kt, el horizonte muestra unos 3° de morro arriba. Con turbulencia, practica a leer la media del variómetro.',
    pfd: 'En la pantalla digital es la <b>escala estrecha a la derecha de la cinta de altitud</b>, en miles de pies por minuto, con el número debajo.'},
  datos: {t: 'TAS, GS, derrota y viento (pantalla digital)', mide: 'Datos de navegación que en un avión clásico calculas tú con el computador de vuelo:',
    lee: `<ul><li><b>TAS</b>: velocidad verdadera respecto al aire.</li><li><b>GS</b>: velocidad sobre el suelo (la de tus tiempos y tu combustible): TAS más o menos el viento.</li>
      <li><b>TRK</b>: la <b>derrota</b>, por dónde vas de verdad sobre el suelo. Con viento cruzado no coincide con el rumbo del morro: la diferencia es la <b>deriva</b>.</li>
      <li><b>Viento</b>: de dónde sopla y su fuerza; la flecha muestra hacia dónde va, respecto a tu morro.</li></ul>`,
    err: '<ul><li>Para seguir una línea con viento cruzado, apunta el morro hacia el lado del viento hasta que la derrota (rombo rosa) coincida con el rumbo al punto (triángulo rosa).</li></ul>',
    sim: 'En el simulador, pon viento manual de 90° respecto a tu rumbo y corrige la deriva a mano. El Auto-Pilot, con TRK, lo hace solo: mira cuánto corrige.'}
};
const ESC = (i, html) => `<h4>${i}</h4>${/^<ul>/.test(html) ? html : `<p>${html}</p>`}`;
let el = null;
function abre(id, enPfd) {
  const f = F[id]; if (!f) return;
  if (!el) {
    el = document.createElement('div');
    el.className = 'rficha'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'false');
    document.body.append(el);
    el.addEventListener('click', e => { if (e.target.closest('.rfcerrar')) cierra(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && el && !el.hidden) cierra(); });
  }
  el.innerHTML = `<div class="rfhead"><b>📘 ${f.t}</b><button type="button" class="rfcerrar" aria-label="Cerrar">✕</button></div><div class="rfbody">
    ${enPfd && f.pfd ? `<p class="rfpfd">${f.pfd}</p>` : ''}${ESC('Qué mide', f.mide)}${f.como ? ESC('Cómo funciona', f.como) : ''}${ESC('Cómo se lee', f.lee)}${ESC('Errores y trampas', f.err)}
    ${ESC('Practica en el simulador', f.sim)}${!enPfd && f.pfd ? `<p class="rfnota">${f.pfd}</p>` : ''}
    <p class="rffaa">Para saber más (en inglés, dominio público): FAA, <a href="${PHAK}" target="_blank" rel="noopener"><i>Pilot's Handbook of Aeronautical Knowledge</i></a>, capítulo 8 «Flight Instruments», y
    <a href="${MANUALES}" target="_blank" rel="noopener"><i>Instrument Flying Handbook</i></a> (FAA-H-8083-15), capítulo 5. Son PDF grandes; las unidades y normas son de EE. UU. (calado en pulgadas de mercurio).</p>
    <p class="rfnota">Orientativo, para la escuela: mandan el manual de tu avión y tu instructor.</p></div>`;
  el.hidden = false;
  el.querySelector('.rfcerrar').focus({preventScroll: true});
}
function cierra() { if (el) el.hidden = true; }
// en la pantalla digital, qué instrumento hay en cada zona (coordenadas del dibujo, 400×300)
function zonaPfd(x, y) {
  if (Math.hypot(x - 200, y - 244) < 60) return 'dg';
  if (y >= 246) return 'datos';
  if (x < 74) return 'asi';
  if (x >= 382) return 'vsi';
  if (x > 312) return 'alt';
  return 'ai';
}
CV().fichas = {abre, cierra, zonaPfd, F};
}
