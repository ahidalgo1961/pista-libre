{
// La ayuda, sin meter nada dentro de los botones (un «?» dentro de un botón se pulsa sin querer con el dedo):
// · Un solo «?» por pantalla (los pone modos.js: columna del mapa, cabecera del ordenador y del simulador; en vuelo real, en «Más»). Entra en
//   el modo ayuda: los botones se iluminan y, al tocar uno, sale qué hace en vez de hacerlo. El propio «?» pasa a ser la ✕ para salir (o Esc).
// · Un «?» en la cabecera de cada ventana, que explica la ventana y sus botones. La lista sale sola de los «title» de sus controles.
const CV = () => window.CV, B = document.body, esc = s => CV().esc(String(s ?? '')), $ = (s, d = document) => d.querySelector(s);
try { localStorage.removeItem('pistalibre-ayudas'); } catch { /* sin almacenamiento */ }       // (lo que guardaba la ayuda de la v2.11)

// qué explica cada botón: [id, selector, título, texto, apartado del manual]
const A = [
  ['mapa', '[data-ir=mapa]', 'Mapa', 'Para buscar campos, ver su ficha, elegir capas y preparar la ruta. Si vienes del simulador, el simulador se queda en pausa donde estaba; si vienes de un vuelo real, el vuelo se sigue grabando.', 'modos'],
  ['sim', '[data-ir=sim]', 'Simulador', 'Vuela en casa: el avión sale sobre el primer punto de tu ruta (o sobre el campo abierto) y ya está en el aire. Abajo eliges quién pilota (Piloto), coges tú los mandos, hablas por la radio o miras la ruta. Para acabar: Más → Terminar el vuelo.', 'simwin'],
  ['vuelo', '[data-ir=vuelo]', 'Vuelo', 'Para volar de verdad: enciende el GPS, el mapa ocupa la pantalla y esta no se apaga. Arriba, a dónde vas; abajo, velocidad, altitud y derrota. Para acabar: Más → Terminar el vuelo, que guarda la grabación.', 'gps'],
  ['menu', '.v2logo', 'Menú (el logo)', 'Arriba, los tres modos: Mapa, Simulador y Vuelo. Debajo, el manual, las novedades, tus rutas y vuelos guardados, volar juntos, añadir un campo, las unidades, la IA y la ayuda.', 'pantalla'],
  ['filtros', '.v2busca > .btn, .v2pild [aria-label="Filtros"]', 'Filtros', 'Abre la lengüeta «Capas», con los filtros debajo: qué campos se ven en el mapa y en la lista, por tipo, por longitud de pista, por superficie… Lo que quitas ahí desaparece de los dos sitios.', 'buscar'],
  ['full', '.v2full', 'Pantalla completa', 'Quita las barras del navegador o del teléfono para ganar sitio. Se sale con el mismo botón o, en el ordenador, con Esc.', 'completa'],
  ['pausa', '.v2pau', 'Pausa', 'Congela el simulador donde está. Vuelve a pulsarlo para seguir.', 'simwin'],
  ['capas', '.v2lg[data-l=capas]', 'Capas', 'Lengüeta con lo que se pinta encima del mapa (meteo, espacios aéreos, rutas VFR, tráfico en vivo, buitres, altura de las térmicas, cámaras y perfil de la ruta) y, debajo, los filtros de los campos. Cada capa se enciende y se apaga sola.', 'pantalla'],
  ['lenguetas', '.v2lg:not([data-l=capas])', 'Lengüetas', 'Lo que amplía el mapa: Ruta (al abrirla editas la ruta; al recogerla, dejas de editar), Perfil, Meteo, Buitres y Tráfico. Las de las capas salen al encenderlas. Un toque despliega la suya y otro la recoge.', 'pantalla'],
  ['yo', '[data-c=yo]', 'Mi posición', 'Centra el mapa en donde estás y ordena la lista de campos por cercanía. La primera vez el teléfono pide permiso de ubicación.', 'pantalla'],
  ['angel', '[data-c=angel], .simwin.real [data-d=angel]', '👼 Ángel de la guarda', 'Un copiloto con IA que ve lo mismo que la app: tu ruta, la meteo, los espacios aéreos, las zonas del mapa de drones de ENAIRE (no todos los NOTAM) y el relieve. Pregúntale escribiendo o con el micrófono. En vuelo puede vigilar solo y avisarte si hay algo.', 'angel'],
  ['ruta', '.v2crea', 'Crear o editar la ruta', 'Púlsalo y toca en el mapa los campos o puntos por los que quieres pasar, en orden: el primero es la salida y el último la llegada. Mientras editas, el botón se pone amarillo: púlsalo otra vez para terminar. La ruta se guarda sola.', 'ruta'],
  ['aqe', '.aqe', 'En qué espacio aéreo estás', 'El de ahora, a tu altitud: su clase, su nombre, de dónde a dónde va y su frecuencia. En rojo, clase A y zonas prohibidas o restringidas. Si estás fuera, dice el que tienes encima. No cuenta NOTAM ni activaciones. Tócalo para verlo entero.', 'aqui'],
  ['aqx', '.aqx', 'Velocidad de la simulación', 'Acelera el tiempo del simulador, hasta 50 veces, o lo devuelve a su paso (×1). No cambia la velocidad del avión.', 'tiempo'],
  ['3d', '.simwin.real .v2sbar [data-solo]', '3D, Mapa y Perfil', 'Cambia de ventana: la visión sintética en 3D (el relieve, las pistas y los espacios aéreos, con tus datos de GPS), el mapa o el perfil vertical. El vuelo sigue igual en las tres.', 'vista3d'],
  ['centra', '.simwin.real .espejo [data-e=sigue]', 'Centrar en el avión', 'Si has movido el mapa con el dedo, vuelve a seguir a tu avión.', 'gps'],
  ['radio', '.simwin.real [data-d=radio]', '📻 Radio', 'La frecuencia que toca ahora. Tócalo para las frecuencias y las llamadas ya escritas con tu indicativo, tu posición y tu altitud, la conversación y qué se oye.', 'radio'],
  ['dir', '[data-d=dir], .v2sbar .sd', 'Directo a', 'Las listas de sitios a los que ir en línea recta, del más cercano al más lejano: campos alternativos con su viento, todos los campos, VOR y NDB, puntos VFR y los de tu ruta. Con buscador.', 'directo'],
  ['vruta', '.simwin.real [data-d=ruta]', 'Ruta', 'Sin ruta, elige una de las guardadas; con una preparada, actívala para que el GPS te guíe tramo a tramo; con la activa, su ventana: ir directo a un punto, invertirla, el perfil, cambiarla por otra o desactivarla.', 'seguir'],
  ['consulta', '.simwin.real [data-d=cq]', 'Consultar', 'Púlsalo y pregunta en voz alta: «¿qué frecuencia tiene León?», «¿cuánto queda?». Te contesta en grande y por voz. Si el ruido no deja, toca una de las seis preguntas. Las seis las contesta la app sin IA.', 'consultar'],
  ['vmas', '.simwin.real [data-d=mas]', 'Más', 'Todo lo demás del vuelo: capas, listas de chequeo, plan de vuelo, escucha de la radio, volar juntos y, al final, Terminar el vuelo.', 'gps'],
  ['elegir', '.v2nav .act', 'Elegir o activar la ruta', 'Sin ruta, elige una de las guardadas; con una ruta hecha, actívala para que el simulador la siga tramo a tramo.', 'simwin'],
  ['ap', '[data-d=ap]', 'Piloto', 'Dice quién vuela y abre la ventana «Piloto»: ahí eliges tú a mano (se abren los mandos), tú con el Auto-Pilot (sale su panel, que flota), Maverick (le dices una misión y habla contigo) o el Vuelo automático. Manteniéndolo pulsado le hablas a Maverick.', 'aipilot'],
  ['apl', '.appan .apl', 'Qué está haciendo', 'AP en verde: vuela el Auto-Pilot. FD: vuelas tú y él te enseña cómo. Después, el modo de lado, el modo en vertical y, en azul, lo que está armado.', 'autopiloto'],
  ['ap0', '.appan [data-b="AP"]', 'AP', 'Conecta o desconecta el Auto-Pilot. Si no hay ningún modo elegido, mantiene el alabeo y el régimen que lleve el avión. Al desconectarlo, el avión es tuyo.', 'autopiloto'],
  ['ap1', '.appan [data-b="HDG"]', 'HDG: rumbo', 'Pone la proa al rumbo elegido (RUMBO). El viento puede desplazarte.', 'autopiloto'],
  ['ap2', '.appan [data-b="TRK"]', 'TRK: derrota', 'Vuela sobre el suelo en la dirección elegida (RUMBO), corrigiendo el viento.', 'autopiloto'],
  ['ap3', '.appan [data-b="ALT"]', 'ALT: altitud', 'Mantiene la altitud que lleva el avión al pulsarlo, no la elegida. Para ir a la elegida, VS o IAS.', 'autopiloto'],
  ['ap4', '.appan [data-b="VS"]', 'VS: régimen', 'Sube o baja a un régimen constante. Empieza con el que lleve el avión y se cambia con NOSE. Al llegar a la altitud elegida, la captura. Si la elegida queda al otro lado, sigue sin parar.', 'autopiloto'],
  ['ap5', '.appan [data-b="UP"]', 'NOSE UP: morro arriba', 'Con VS, 100 ft/min más. Con IAS, 1 nudo menos. Con ALT, 10 ft más. En el circuito es GA: motor y al aire.', 'autopiloto'],
  ['ap6', '.appan [data-b="LEVEL"]', 'LEVEL', 'Nivela las alas y el morro ya, lleve lo que lleve el avión, y conecta el Auto-Pilot. Para cuando te lías.', 'autopiloto'],
  ['ap7', '.appan [data-b="FD"]', 'FD: director de vuelo', 'Con los mandos en la mano, dos barras magenta en el horizonte del PFD te dicen cómo llevar el avión: ponlo encima de ellas.', 'autopiloto'],
  ['ap8', '.appan [data-b="180"]', '180°', 'Media vuelta por la izquierda, manteniendo la altitud.', 'autopiloto'],
  ['ap9', '.appan [data-b="NAV"]', 'NAV: la ruta', 'Sigue la línea de la ruta activa. Si estás lejos, queda armado (borde azul): vuela hacia ella con HDG o TRK y la coge solo.', 'autopiloto'],
  ['ap10', '.appan [data-b="VNAV"]', 'VNAV: altitudes de la ruta', 'Sube y baja para llevar la altitud de cada tramo de la ruta activa.', 'autopiloto'],
  ['ap11', '.appan [data-b="IAS"]', 'IAS: velocidad', 'Sube con el motor a tope, o baja casi al ralentí, manteniendo la velocidad que llevas, hasta la altitud elegida.', 'autopiloto'],
  ['ap12', '.appan [data-b="DN"]', 'NOSE DN: morro abajo', 'Con VS, 100 ft/min menos. Con IAS, 1 nudo más. Con ALT, 10 ft menos.', 'autopiloto'],
  ['ap13', '.appan [data-b="ATERR"]', 'Aterriza', 'Circuito y toma en el destino de la ruta o, sin ruta, en el campo más cercano. Otra pulsación lo anula. El Auto-Pilot no aterriza si no se lo pides.', 'autopiloto'],
  ['mandos', '.v2dock [data-d=mandos], .v2sbar .sm', 'Mandos', 'Sale cuando pilotas a mano y has cerrado la ventana de los mandos: la vuelve a sacar donde estaba.', 'mando'],
  ['mando', '.simwin [data-w=mando]', 'Mandos', 'Pilotas tú: palanca, pedales, gases, flaps y compensador en pantalla, con el teclado o con un joystick. Al mover los mandos se desconecta el Auto-Pilot.', 'simulador'],
  ['iamic', '.pilotwin .pmic', 'Hablar con Maverick', 'Díselo de viva voz: una instrucción («sube a 4500», «llévame a Ocaña»), una pregunta o charlar. Si le hablas, al acabar te vuelve a escuchar. También puedes escribirlo y pulsar «Enviar».', 'aipilot'],
  ['iaest', '.pilotwin .plog', 'Lo que dice Maverick', 'Toda la conversación con Maverick: lo último, arriba. Con la ventana minimizada, el título dice lo último que ha dicho.', 'aipilot'],
  ['sradio', '[data-d=radio]', 'Radio', 'En el simulador, habla con el controlador o con los otros pilotos: toca la frase, o mantenlo pulsado y dila. Si falta algo o está mal, te lo hacen repetir.', 'radiosim'],
  ['sruta', '[data-d=ruta]', 'Ruta', 'La ventana de la ruta: cambiar de tramo, ir directo a un punto, invertirla, el perfil, los alternativos, guardarla o desactivarla.', 'simwin'],
  ['shora', '.solhora.hstoca', 'La hora', 'La hora del simulador: «real» si es la de verdad, «ficticia» si la has cambiado. Tócala para cambiarla deprisa: amanecer, mediodía, atardecer, noche o la que quieras.', 'sol'],
  ['smas', '[data-d=mas]', 'Más', 'Qué se ve, relojes o pantalla, el tiempo acelerado, despegar, tomas y despegues, plan de vuelo, ángel, listas de chequeo, los Ajustes y el Escenario del simulador (hora, viento, tráfico…).', 'simwin'],
];
// las ventanas con su «?»: [selector, título, para qué sirve, apartado del manual]
const V = [
  ['.filtwin', 'Filtros', 'Qué campos se ven en el mapa y en la lista, y qué se dibuja encima. Lo que quitas aquí desaparece de los dos sitios.', 'buscar'],
  ['.rpanel', 'Ruta', 'La ruta que estás preparando, tramo a tramo: distancia, rumbo, tiempo, combustible y la altitud de cada uno. Es la preparada: si sigues otra, no la tocas. Con ⇄ pasa a ser la activa.', 'ruta'],
  ['dialog.pdlg', 'Perfil vertical', 'La ruta vista de lado, con la altitud de cada tramo para cambiarla. «Ver en 3D» la enseña entera en una maqueta del terreno que se gira.', 'perfil'],
  ['dialog.prest', 'Densidad y pista', 'Cómo rinde tu avión con el aire que habrá en cada punto a la hora a la que pasas: la pista que hace falta para despegar y aterrizar, la potencia que da el motor, lo que sube como mucho y el riesgo de hielo.', 'densidad'],
  ['.miniperfil', 'Perfil vertical', 'La ruta vista de lado: el relieve, tu altitud, las nubes y los espacios aéreos que cruzas.', 'perfil'],
  ['.angelpanel', 'Ángel de la guarda', 'Vela por ti con IA. Ve tu ruta, la meteo, los espacios aéreos, las zonas del mapa de drones de ENAIRE (no todos los NOTAM) y el relieve. Escríbele o háblale. Puede equivocarse: el piloto al mando eres tú.', 'angel'],
  ['.radiowin', 'Radio: conversación', 'Lo que se ha dicho por la radio, escrito. En el simulador, además, las frases que puedes decir ahora: tócalas, o mantén pulsado «PTT» y dilo.', 'radiosim'],
  ['.rodwin', 'Rodaje', 'El plano del campo con tu camino en magenta. El avión se para en el punto de espera (la raya roja): a la pista se entra cuando tú lo dices.', 'rodaje'],
  ['.listawin', 'Listas de chequeo', 'Las listas de tu avión, punto por punto.', 'listas'],
  ['.asiswin', 'Maverick', 'Tu copiloto y tu ayudante en la app, a la vez. Mantén pulsado su botón morado y háblale. Prepara rutas, maneja la app, contesta dudas y, en el simulador, hace la radio, pone flaps o lleva el avión si se lo pides. En vuelo real no pilota.', 'asistente'],
  ['.horawin', 'Hora del simulador', 'Cambia la hora del simulador sin ir a los Ajustes: la luz, el sol, la meteo y los buitres van con ella. «Hora real» vuelve a la de verdad.', 'sol'],
  ['.escuchawin', 'Escucha de la radio', 'Pasa a texto lo que te dicen por la radio y te propone la colación. La dices tú: la app nunca transmite.', 'radio'],
  ['.mandowin', 'Mandos', 'La palanca, los pedales, los gases, los flaps y el compensador, para pilotar tú. La bola va encima de los pedales: se pisa el lado hacia el que se vaya.', 'mando'],
  ['.lluley', 'Lluvia y tormentas', 'En la lengüeta «Meteo»: el radar, los rayos y las nubes de ahora mismo, con la hora de cada dato. ▶ repasa la última hora.', 'lluvia'],
  ['.mmpanel', 'Previsión VFR', 'En la lengüeta «Meteo»: cómo estará para volar en VFR, por zonas y a la hora que elijas, y los METAR. «En el mapa» la oculta o la enseña.', 'meteomapa'],
  ['.buipanel', 'Buitres', 'Dónde se ven buitres y hasta qué altura suben las térmicas.', 'buitres'],
  ['.pilotwin', 'Piloto', 'Quién pilota, y lo suyo debajo. Manda uno solo cada vez. Tú, a mano o con el panel del Auto-Pilot; Maverick, con una misión en tus palabras; o el Vuelo automático, que hace toda la ruta sin IA. En cuanto tocas algo, el avión es tuyo.', 'aipilot'],
  ['dialog.dynon', 'Sensores del avión', 'Lee por wifi lo que mide el avión: con un Dynon SkyView o con otra caja, comercial o casera. Mientras llega, la velocidad, la altitud, el rumbo y el viento son los suyos.', 'dynon'],
  ['.motdlg', 'Instrumentos de motor', 'Lo que marca el motor: el de verdad, con los sensores del avión conectados, o el del simulador. En verde, lo normal; en ámbar, ojo; en rojo, fuera de límites. Minimizado, es la tira de motor de abajo del PFD, que se tiñe de ámbar o de rojo si algo se sale: tócala y sale aquí entero; al cerrar, vuelve a su sitio.', 'motorwin'],
  ['dialog.altimetro', 'Altímetro', 'La altitud que marcaría el altímetro del avión con el QNH del sitio, y de dónde sale: el barómetro del teléfono o, si no lo tiene, el GPS, el QNH y la temperatura.', 'altimetro'],
  ['dialog.pvd', 'Inspección prevuelo', 'La inspección exterior del manual, punto por punto, con el avión en 3D. Marca cada punto con ✓ o ✗. «Voz» los lee en voz alta, «Examen» esconde la respuesta y «Lista» los enseña todos.', 'prevuelo'],
  ['dialog.mandlg', 'Manuales de vuelo', 'El manual de tu avión, que cargas en PDF y se queda en este aparato, y los publicados en internet.', 'manuales'],
  ['dialog.legdlg', 'Legislación', 'Enlaces a las normas básicas en las webs oficiales: el SERA, las de aviación general y las de ULM en España. Se abren en el navegador.', 'legislacion'],
  ['.rbar', 'Tus rutas', 'La activa es la que sigues; la preparada, la siguiente. Con ⇄ cambian. Toca un nombre para ver esa ruta.', 'huecos'],
  ['dialog.ajdlg', 'Ajustes', 'Lo que eliges una vez y se queda, igual en los tres modos. La hora, el viento y el tráfico del simulador están en Más → Escenario.', 'ajustes'],
  ['.r3ops', 'Qué ruta miras', 'Se ven todas a la vez. Aquí eliges cuál miras, con sus datos y su avión; las demás van en fino. La cámara no se mueve.', 'otras3d'],
  ['.v2teo', 'Teoría', 'Explica lo que está haciendo el avión ahora y en qué página de los libros de la FAA se cuenta. Mientras lees, el simulador espera.', 'escuela'],
  ['dialog.esdlg', 'Teoría', 'Lo que pasa ahora, en pocas palabras. El enlace baja de la web de la FAA solo ese capítulo, en inglés.', 'escuela'],
  ['.v3dbtn', 'Ver en 3D', 'El campo en 3D: sus pistas, el terreno que lo rodea, los espacios aéreos y el viento previsto.', 'campo3d'],
  ['dialog.rodlg', 'Ruta óptima', 'Busca por dónde y a qué altitud ir de un campo a otro, con el viento previsto, el relieve, los espacios aéreos y tu combustible. No toca tus rutas hasta que la pones en el mapa.', 'rutaoptima'],
  ['dialog.piloto', 'Mi perfil de piloto', 'Tus licencias y lo que lleva tu aeronave. Con eso la app sabe por dónde puedes ir. Se guarda solo en este aparato.', 'piloto'],
  ['dialog.iadlg', 'Conectar la IA', 'Qué hace falta para lo que lleva el punto morado: una invitación, tu cuenta, o encenderla si está apagada. Todo lo demás funciona sin IA.', 'conectaria'],
  ['dialog.rvdlg', 'Revisión de la ruta', 'Lo que la app ha comprobado de tu ruta y la opinión de Maverick antes de volarla. Es una segunda opinión: decides tú.', 'revisar'],
  ['dialog.fpl', 'Plan de vuelo', 'Prepara el plan con tu ruta. En el simulador lo envías a una oficina virtual; en vuelo real te lo deja listo y lo presentas tú en la oficina oficial.', 'planvuelo'],
  ['dialog.raddlg', 'Plan de radio', 'Con quién hablar en cada parte de la ruta, en qué frecuencia y qué decir.', 'radio'],
  ['dialog.directo', 'Directo a', 'Elige una lista o busca por nombre. «Directo» te lleva en línea recta; tocar el nombre lo enseña en el mapa.', 'directo'],
  ['dialog.caja', 'Caja negra del avión', 'Graba sola cada vuelo, segundo a segundo. Toca uno para analizarlo: qué mirar, gráficas, sucesos y los datos para llevártelos.', 'vuelos'],
  ['dialog.registro', 'Caja negra de la app', 'Todo lo que ha pasado en la app: lo que has tocado, lo que ha dicho y lo que ha fallado. Se puede ver una sesión o un vuelo.', 'registro'],
  ['dialog.rutasdlg:not(.altdlg):not(.vuelosdlg)', 'Rutas', 'Las rutas guardadas en este aparato.', 'ruta'],
  ['dialog.jundlg', 'Volar juntos', 'Para verse en el mapa con otros que usan la app.', 'juntos'],
  ['dialog.vozdlg', 'Qué se oye y qué se ve', 'Qué voces suenan, cuáles salen escritas y con qué voz habla cada uno.', 'queseoye'],
];
const SEL = A.map(a => a[1]).join(', '), MIO = '.cursillo, .aybarra, .v2ayu, .ayudacard, .aymanual';
const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
const limpio = t => String(t || '').replace(/\s+/g, ' ').trim();
// un control cualquiera: su nombre (lo que pone o su etiqueta) y su explicación (el «title»)
function datos(c) {
  const lab = c.closest('label') || (c.id && $(`label[for="${CSS.escape(c.id)}"]`)), pone = limpio(c.matches('input,select,textarea') ? lab?.textContent : c.innerText), et = limpio(c.getAttribute('aria-label'));
  const t = limpio(c.title || lab?.title || c.closest('[title]')?.title), n = pone && /[\p{L}\d]{2}/u.test(pone) && pone.length < 46 ? pone : et || (t.length < 46 ? t : '') || pone.slice(0, 45);
  const d = t && t !== n ? t : et && et !== n ? et : ''; return {n, d};
}

// ---------- el modo ayuda ----------
let barra = null, on = false, pausado = false, luces = 0;
const ilumina = () => { for (const e of document.querySelectorAll('.ayluz')) if (!e.matches(SEL)) e.classList.remove('ayluz'); for (const b of document.querySelectorAll(SEL)) b.classList.add('ayluz'); };
function empieza() {
  if (on) return acaba(); on = true; cierra(); for (const d of document.querySelectorAll('dialog[open]')) d.close();
  pausado = !!CV().simEstado?.() && !CV().simwin?.real && !CV().simPausado?.(); if (pausado) CV().simPausa?.(true);       // (mientras lees, el simulador espera)
  // en vuelo real no hay «?» a la vista (está en «Más»): ahí se sale con un botón suelto
  if (![...document.querySelectorAll('.v2ayu')].some(vis)) { barra = document.createElement('button'); barra.type = 'button'; barra.className = 'aybarra'; barra.textContent = 'Salir de la ayuda ✕'; barra.title = 'Los botones vuelven a hacer lo suyo'; barra.onclick = acaba; B.append(barra); }
  B.classList.add('aymodo'); ilumina(); luces = setInterval(ilumina, 700); document.dispatchEvent(new Event('ayuda'));
  muestra('Ayuda', `<p>Toca cualquier botón y te digo qué hace, <b>sin que lo haga</b>. Para salir, ${barra ? '«Salir de la ayuda»' : 'la ✕ amarilla'}.</p>`);
  card.classList.add('medio');
  // y el cursillo de lo que hay delante
  const C = CV().cursillo?.aqui?.(), b = document.createElement('button'); b.type = 'button'; b.className = 'aymas'; b.textContent = C ? `🎓 Cursillo de esto: ${C.t}` : '🎓 Cursillos'; b.title = 'Aprenderlo haciéndolo, paso a paso'; b.onclick = e => { e.stopPropagation(); acaba(); C ? CV().cursillo.oferta(C.k) : CV().cursillo.abre(); }; if (!barra) card.querySelector('.aypie').append(b);
}
function acaba() {
  if (!on) return; on = false; clearInterval(luces); cierra(); barra?.remove(); barra = null; B.classList.remove('aymodo'); for (const e of document.querySelectorAll('.ayluz')) e.classList.remove('ayluz');
  if (pausado && CV().simPausado?.()) CV().simPausa?.(false); pausado = false; document.dispatchEvent(new Event('ayuda'));
}
// mientras está puesto, ningún toque llega a la app: ni pulsaciones largas, ni arrastres del mapa, ni clics
const corta = e => {
  if (!on || e.target.closest?.(MIO)) return; e.stopImmediatePropagation(); if (e.type !== 'touchstart' && e.type !== 'touchend' && e.type !== 'pointerdown' && e.cancelable) e.preventDefault();
  if (e.type !== 'click') return; const b = e.target.closest?.(SEL), a = b && A.find(x => b.matches(x[1])); if (a) return muestra(a[2], `<p>${esc(a[3])}</p>`, a[4], b);
  const c = e.target.closest?.('button, a, input, select, textarea, label, [title]'), x = c && datos(c); if (x?.d || x?.n) muestra(x.n || 'Este control', `<p>${esc(x.d || 'No tiene más explicación que su nombre.')}</p>`, '', c); else cierra();
};
for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'contextmenu']) addEventListener(t, corta, {capture: true, passive: false});

// ---------- la tarjeta ----------
let card = null;
function cierra() { card?.remove(); card = null; }
function muestra(t, html, man, junto, grande) {
  cierra(); card = document.createElement('div'); card.className = 'ayudacard' + (grande ? ' grande' : ''); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Ayuda: ' + t);
  // en la mitad de la pantalla que no tapa lo que has tocado
  if (junto && !grande) { const r = junto.getBoundingClientRect(); if (r.top + r.height / 2 < innerHeight / 2) card.classList.add('abajo'); }
  card.innerHTML = `<div class="aycab"><h3>${esc(t)}</h3><button type="button" class="v2x" data-a="ok" title="Cerrar esta explicación" aria-label="Cerrar esta explicación">✕</button></div><div class="aytxt">${html}</div><div class="aypie">${man ? '<button type="button" class="aymas" data-a="man" title="Abrir el manual por este apartado">Más en el manual</button>' : ''}<button type="button" class="aymas" data-a="falla" title="Señalar en la pantalla lo que va mal y contárselo a los desarrolladores">Algo falla aquí</button>${on && barra ? '<button type="button" class="aymas" data-a="sal" title="Los botones vuelven a hacer lo suyo">Salir de la ayuda</button>' : ''}</div>`;
  (document.querySelector('dialog[open]:modal') || B).append(card);       // dentro del diálogo abierto, si lo hay: lo de fuera no se puede tocar
  card.querySelector('[data-a=falla]').onclick = e => { e.stopPropagation(); CV().senala.empieza(); };
  card.querySelector('[data-a=ok]').onclick = e => { e.stopPropagation(); cierra(); }; const q = card.querySelector('[data-a=sal]'); if (q) q.onclick = e => { e.stopPropagation(); acaba(); }; const m = card.querySelector('[data-a=man]'); if (m) m.onclick = e => { e.stopPropagation(); cierra(); manual(man); };
}
addEventListener('keydown', e => { if (e.key !== 'Escape' || !card && !on) return; e.preventDefault(); e.stopImmediatePropagation(); if (card) cierra(); else acaba(); }, true);

// ---------- el «?» de cada ventana ----------
function ventana(el, v) {
  const vistos = new Set(), L = [];
  for (const c of el.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')) {
    if (c.matches('.v2x, .tcerrar, .tmin, .ayven') || !vis(c)) continue; const {n, d} = datos(c), k = d.slice(0, 24); if (!n || !d || vistos.has(k) || vistos.has(n)) continue;
    vistos.add(k); vistos.add(n); L.push(`<li><b>${esc(n)}</b> ${esc(d)}</li>`); if (L.length > 23) break;
  }
  muestra(v[1], `<p>${esc(v[2])}</p>${L.length ? `<ul>${L.join('')}</ul>` : ''}`, v[3], el, true);
}
function marca() {
  for (const v of V) for (const el of document.querySelectorAll(v[0])) {
    if (el.querySelector('.ayven')) continue; const x = el.querySelector(':scope>.thead>.tcerrar, :scope>.hcab>.v2x, :scope>.v2x'); if (!x) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ayven'; b.textContent = '?'; b.title = 'Para qué sirve esta ventana y qué hace cada botón'; b.setAttribute('aria-label', b.title);
    b.onclick = e => { e.stopPropagation(); ventana(el, v); };
    const h = x.parentElement; if (h === el) x.after(b); else h.insertBefore(b, h.querySelector('.tmin') || x);
  }
}
let pend = 0;
new MutationObserver(() => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; marca(); }); }).observe(B, {childList: true, subtree: true});

// el manual por su apartado, dentro de la app (salir a otra página pararía el simulador o el vuelo)
function manual(sec) {
  const d = document.createElement('div'); d.className = 'aymanual'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Manual de uso');
  d.innerHTML = `<div class="aymcab"><b>Manual de uso</b><button type="button" class="v2x" title="Cerrar el manual" aria-label="Cerrar el manual">✕</button></div><iframe src="manual.html#${encodeURIComponent(sec || '')}" title="Manual de uso"></iframe>`;
  d.querySelector('.v2x').onclick = () => d.remove();
  (document.querySelector('dialog[open]:modal') || B).append(d);
}

CV().ayuda = {empieza, acaba, get on() { return on; }, cierra, manual, A, V, datos};
marca();
}
