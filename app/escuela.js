{
// Modo escuela (Ajustes → Modo escuela; de serie, apagado): un botón «Teoría» en el simulador, en la revisión de la ruta y en la caja negra del avión que explica lo que
// está pasando y dice en qué página de los manuales de la FAA se cuenta. En vuelo real no sale: volando no se lee.
// La app no lleva los libros: cada enlace baja de faa.gov solo ese capítulo, y lo baja el piloto. Los textos de aquí son propios.
// Direcciones y páginas, comprobadas el 25/12/2026 en los índices oficiales (01_afh_front.pdf y 02_phak_toc.pdf) y en las páginas de cada libro: no siguen todas la misma
// regla (07_phak_ch5_0.pdf), así que un capítulo nuevo se mira en la web, no se deduce.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), K = 'pistalibre-escuela', W = 'https://www.faa.gov/sites/faa.gov/files/', AFH = W + 'regulations_policies/handbooks_manuals/aviation/airplane_handbook/';
const LIB = {
  V: {n: 'Manual de vuelo', en: 'Airplane Flying Handbook (FAA-H-8083-3C)', web: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook', c: {2: ['03_afh_ch2.pdf'], 3: ['04_afh_ch3.pdf'], 4: ['05_afh_ch4.pdf'], 5: ['06_afh_ch5.pdf'], 6: ['07_afh_ch6.pdf'], 7: ['08_afh_ch7.pdf'], 8: ['09_afh_ch8.pdf'], 9: ['10_afh_ch9.pdf'], 18: ['19_afh_ch18.pdf']}, b: AFH},
  C: {n: 'Manual de conocimientos', en: "Pilot's Handbook of Aeronautical Knowledge (FAA-H-8083-25C)", web: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak', c: {5: ['07_phak_ch5_0.pdf', 20], 7: ['09_phak_ch7.pdf', 17], 8: ['10_phak_ch8.pdf', 13], 11: ['13_phak_ch11.pdf', 14], 12: ['14_phak_ch12.pdf', 13], 14: ['16_phak_ch14_0.pdf', 33], 15: ['17_phak_ch15.pdf', 13], 16: ['18_phak_ch16.pdf', 36], 17: ['19_phak_ch17.pdf', 32]}, b: W}};      // capítulo: [archivo, MB]
// tema: [grupo, título, texto, libro, capítulo, página, cómo se llama allí, 1 si explica normas de EE. UU.]
const T = {
  prueba: ['En tierra', 'La prueba antes de despegar', 'Es la última ocasión de encontrar un fallo sin consecuencias. Se hace parado, con el avión hacia el viento si se puede y la lista en la mano: mandos libres, instrumentos, combustible y motor. Si algo no cuadra, se vuelve al hangar.', 'V', 2, 21, 'Before-Takeoff Check'],
  rodaje: ['En tierra', 'Rodar', 'Despacio, como quien va andando deprisa, y mirando fuera. Con viento, los mandos también cuentan en tierra: con viento de cara, alerón hacia el viento; con viento de cola, al contrario.', 'V', 2, 18, 'Taxiing'],
  despegue: ['Despegue y subida', 'El despegue normal', 'El avión se mantiene recto con los pies y se deja volar cuando tiene velocidad: tirar antes de tiempo alarga la carrera y lo deja cerca de la pérdida. Antes de meter gases, decide en qué punto lo abortas si no va bien.', 'V', 6, 3, 'Normal Takeoff'],
  desvc: ['Despegue y subida', 'Despegar con viento cruzado', 'Se empieza con todo el alerón hacia el viento y se va quitando según los alerones cogen fuerza. Los pies mantienen el eje. Al irse al aire, el avión se pone de cara al viento lo justo para no derivar.', 'V', 6, 6, 'Crosswind Takeoff'],
  aborto: ['Despegue y subida', 'Motor que falla en el despegue', 'En la pista, gases fuera y frenar. En el aire, primero el morro abajo para no perder velocidad, y tomar más o menos de frente: volver a la pista a baja altura acaba muchas veces en pérdida.', 'V', 6, 14, 'Rejected Takeoff/Engine Failure'],
  subida: ['Despegue y subida', 'Subir', 'Subir gasta el motor que sobra después de mantenerte en vuelo. Con la velocidad de mejor régimen ganas altura en menos tiempo; con la de mejor ángulo, en menos distancia. Con el morro alto se ve mal por delante: baja el morro o vira un poco de vez en cuando para mirar.', 'V', 3, 17, 'Climbs and Climbing Turns'],
  densidad: ['Despegue y subida', 'Altitud de densidad', 'Con calor o en un campo alto, el aire es menos denso: la hélice tira menos, el motor da menos y las alas necesitan más velocidad sobre el suelo. La carrera se alarga y la subida empeora, aunque el anemómetro marque lo de siempre.', 'C', 11, 3, 'Density Altitude'],
  recto: ['En vuelo', 'Recto y nivelado', 'Se vuela mirando el horizonte y comprobando los instrumentos, no al revés. Pones la actitud, ajustas la potencia y al final compensas, para que el avión se quede solo donde lo has dejado.', 'V', 3, 6, 'Straight-and-Level Flight'],
  viraje: ['En vuelo', 'El viraje', 'Al inclinar, parte de la sustentación se dedica a girar y falta para sostener el avión: hay que tirar un poco. Alerones y pies van a la vez; si la bola se va a un lado, sobra o falta pie.', 'V', 3, 11, 'Level Turns'],
  factor: ['En vuelo', 'Factor de carga', 'En un viraje nivelado a 60° el avión «pesa» el doble, y a 45°, un 41 % más. La velocidad de pérdida sube con la raíz de esa carga: a 60°, otro 41 %. Un viraje cerrado y lento junta las dos cosas.', 'C', 5, 34, 'Load Factors in Steep Turns'],
  energia: ['En vuelo', 'Altura y velocidad son energía', 'La altura se cambia por velocidad y la velocidad por altura con la palanca; lo que cambia el total son los gases. Bajo y lento es lo peor: no queda nada que cambiar.', 'V', 4, 1, 'Energy Management'],
  descenso: ['En vuelo', 'Bajar', 'Se baja reduciendo potencia y dejando que el morro baje, sin pasar al arco amarillo si el aire está movido. En bajadas largas, da un poco de motor de vez en cuando para que no se enfríe.', 'V', 3, 20, 'Descents and Descending Turns'],
  planeo: ['En vuelo', 'Planear', 'Hay una velocidad con la que llegas más lejos sin motor. Más despacio o más deprisa, llegas menos: tirar del morro para alargar el planeo lo acorta.', 'V', 3, 21, 'Glides'],
  arcos: ['En vuelo', 'Los colores del anemómetro', 'Verde, uso normal. Amarillo, solo con el aire en calma y sin tirones. La raya roja no se pasa nunca. El blanco es el margen con flaps.', 'C', 8, 9, 'Airspeed Indicator Markings'],
  motor: ['En vuelo', 'Lo que dicen el aceite y la temperatura', 'El aceite lubrica y enfría. Si la presión baja o la temperatura sube, el motor avisa: menos potencia, más velocidad y un campo cerca. Con la presión a cero, el tiempo que queda es poco.', 'C', 7, 16, 'Oil Systems'],
  deriva: ['Navegación', 'La deriva', 'El aire te lleva consigo. Para seguir la línea del mapa, el morro apunta un poco hacia el viento, y la velocidad sobre el suelo no es la del anemómetro. Por eso el rumbo y la derrota no coinciden.', 'C', 16, 8, 'Effect of Wind'],
  altimetro: ['Navegación', 'El altímetro y el QNH', 'El altímetro mide presión, no altura. Con un QNH más alto que el real marca de más: crees ir más alto de lo que vas. Con aire muy frío pasa lo mismo.', 'C', 8, 5, 'Setting the Altimeter'],
  combustible: ['Navegación', 'Las cuentas del combustible', 'Consumo por tiempo, más la subida, más una reserva que no se toca. Con viento de cara el mismo trayecto cuesta más. Los aforadores engañan: mira los depósitos antes de salir y lleva la cuenta con el reloj.', 'C', 16, 11, 'Fuel Consumption'],
  desvio: ['Navegación', 'Cambiar de destino', 'Se decide pronto, con luz y combustible. Primero pones el avión hacia un sitio mejor, y después afinas rumbo, distancia y tiempo.', 'C', 16, 34, 'Flight Diversion'],
  espacio: ['Navegación', 'El espacio aéreo', 'Cada clase dice quién entra, si hay que hablar y quién separa a quién. Las zonas prohibidas, restringidas y peligrosas van aparte, con su horario. Antes de entrar, mira el suelo, el techo y si está activa.', 'C', 15, 2, 'Controlled Airspace', 1],
  notam: ['Navegación', 'Los NOTAM', 'Son los cambios que aún no están en la carta: una pista cerrada, una zona activada, una grúa. Se miran el mismo día del vuelo, con la hora a la que pasas y la altura a la que vas.', 'C', 14, 4, 'NOTAMs', 1],
  radio: ['Navegación', 'Hablar por la radio', 'A quién llamas, quién eres, dónde estás y qué quieres. Se escucha antes de hablar y se piensa el mensaje antes de pulsar.', 'C', 14, 22, 'Using Proper Radio Procedures', 1],
  terreno: ['Meteo', 'El viento y el relieve', 'A sotavento de una montaña el aire baja y se revuelve, y puede bajar más deprisa de lo que tu avión sube. Las crestas se cruzan con margen y en diagonal, para poder darte la vuelta.', 'C', 12, 8, 'Effect of Obstructions on Wind'],
  nubes: ['Meteo', 'Nubes y niebla', 'Cuando la temperatura y el punto de rocío se acercan, el aire se satura y hay nube, o niebla si es junto al suelo. Al caer la tarde esa diferencia puede cerrarse deprisa.', 'C', 12, 15, 'Fog'],
  imc: ['Meteo', 'Entrar en nube sin querer', 'Sin horizonte, el oído interno engaña y el avión se inclina sin que lo notes. Se evita dándose la vuelta antes. Si ya estás dentro: alas niveladas con los instrumentos, sin brusquedad, y salir.', 'V', 18, 17, 'Inadvertent VFR Flight Into IMC'],
  tormenta: ['Meteo', 'Tormentas', 'Dentro y alrededor hay corrientes fuertes hacia arriba y hacia abajo, granizo y rayos, y el viento cambia de golpe en el suelo. Ni por debajo ni entre dos: se rodean con mucho margen o se espera.', 'C', 12, 22, 'Thunderstorms'],
  hielo: ['Meteo', 'Hielo en el carburador', 'El carburador enfría el aire que entra y, con humedad, puede helarse incluso en un día templado. Se nota en que caen las vueltas o el motor va áspero. Al poner la calefacción puede ir peor un momento, hasta que el hielo se funde.', 'C', 7, 9, 'Carburetor Icing'],
  noche: ['Meteo', 'Ver con poca luz', 'El ojo tarda una media hora en acostumbrarse a la oscuridad, y una luz blanca lo estropea en un instante. De noche, un campo sin iluminar no se ve.', 'C', 17, 22, 'Night Vision'],
  circuito: ['Circuito y toma', 'El circuito', 'Un recorrido igual para todos, para que cada uno sepa dónde buscar a los demás. Mirar fuera va por delante de cualquier otra cosa. La altura y el lado los pone cada campo: están en su ficha.', 'V', 8, 1, 'Airport Traffic Patterns', 1],
  flaps: ['Circuito y toma', 'Los flaps', 'Dan más sustentación y más resistencia: bajas con más pendiente y a menos velocidad. Se sacan por debajo de su límite de velocidad, y se compensa después.', 'V', 9, 1, 'Use of Flaps'],
  estable: ['Circuito y toma', 'La aproximación estabilizada', 'En final, la velocidad, la senda y la configuración ya no se persiguen: solo se corrigen un poco. Si cerca del suelo todavía estás arreglando algo grande, lo que toca es irse al aire.', 'V', 9, 4, 'Stabilized Approach Concept'],
  tomavc: ['Circuito y toma', 'Tomar con viento cruzado', 'El ala baja hacia el viento quita la deriva y el pie contrario mantiene el morro en el eje. Se toca primero con la rueda del lado del viento, y el alerón se sigue metiendo al rodar.', 'V', 9, 15, 'Crosswind Approach and Landing'],
  corta: ['Circuito y toma', 'Pista corta', 'Se gana con la velocidad justa y un punto de toma elegido: cada nudo de más son metros. Mira la carrera con tu peso, la temperatura y la pendiente antes de salir, no en final.', 'V', 9, 20, 'Short-Field Approach and Landing'],
  recogida: ['Circuito y toma', 'La recogida', 'Cerca del suelo se cambia poco a poco la actitud de bajada por la de toma, mirando lejos. El avión se posa cuando deja de volar; si tiras de golpe, vuelve a subir.', 'V', 9, 8, 'Round Out (Flare)'],
  suelo: ['Circuito y toma', 'Efecto suelo', 'A menos de una envergadura del suelo la resistencia baja y el avión flota. Si llegas rápido, se come pista; al despegar, puede levantarte antes de tener velocidad para subir.', 'V', 9, 12, 'Ground Effect'],
  aire: ['Circuito y toma', 'Motor y al aire', 'Es una maniobra normal, no un fracaso, y cuanto antes se decide, más fácil. Gases, actitud de subida, y los flaps poco a poco según ganas velocidad.', 'V', 9, 10, 'Go-Arounds'],
  bote: ['Circuito y toma', 'El bote', 'Suele venir de llegar rápido o de recoger tarde. Uno pequeño se sostiene con un poco de motor y se vuelve a posar; si es grande o vienen más, motor y al aire.', 'V', 9, 33, 'Bouncing During Touchdown'],
  perdida: ['Pérdida y emergencias', 'La pérdida', 'El ala deja de sustentar por exceso de ángulo, no por falta de velocidad: puede pasar a cualquier velocidad y en cualquier actitud. Se sale bajando el morro; después se nivelan las alas y se da motor.', 'V', 5, 12, 'Stalls'],
  barrena: ['Pérdida y emergencias', 'La barrena', 'Una pérdida con guiñada: un ala cae más que la otra y el avión gira cayendo. Cruzar los mandos en el viraje de base a final es la forma clásica de entrar, ya sin altura para salir. Solo se practica con instructor y en un avión que lo admita.', 'V', 5, 22, 'Spin Awareness'],
  parada: ['Pérdida y emergencias', 'Tomar fuera de campo', 'Volar el avión hasta el final. Velocidad de planeo, elegir sitio pronto y no cambiarlo por otro lejano. Importa más llegar despacio y nivelado que salvar el avión.', 'V', 18, 1, 'Emergency Landings']};
const ref = k => { const [, , , l, c, p, en, us] = T[k], L = LIB[l], [f, mb] = L.c[c]; return {k, libro: L.n, cap: c, pag: `${c}-${p}`, url: `${L.b}${f}#page=${p}`, mb, en, us: !!us}; };

// ---------- qué temas vienen a cuento (los tres primeros) ----------
const uno = L => [...new Set(L.filter(k => T[k]))];
// en el simulador, lo que está haciendo el avión en este momento; lo grave, delante
function ahora(s = CV().simEstado?.()) {
  if (!s) return []; const F = CV().aeronaves.actual, L = [], v = s.tas * 0.514444, al = Math.abs(Math.atan(v * (s.rot || 0) * Math.PI / 180 / 9.81) * 180 / Math.PI), f = CV().faseCampo?.(s, s.alt), agl = f?.agl ?? null, w = s.w, x = w ? Math.abs(w.kt * Math.sin((w.dir - s.hdg) * Math.PI / 180)) : 0;
  const p = CV().campoCerca?.({lat: s.lat, lon: s.lon}, 2), alto = p?.elev != null && p.elev * 3.28084 >= 2500;
  if (s.suelo) { if (s.gs >= 20) L.push('despegue'); if (x >= 5) L.push('desvc'); if (s.gs < 1) L.push('prueba'); else if (s.gs < 20) L.push('rodaje'); if (alto) L.push('densidad'); L.push('despegue', 'aborto', 'rodaje'); return uno(L); }
  if (s.perdida) L.push('perdida', 'barrena'); else if (s.aviso) L.push('perdida', 'energia'); if (al >= 40) L.push('factor'); if (s.ias > F.vno) L.push('arcos');
  const E = CV().espacios, z = E?.n?.() ? E.hits(s.lat, s.lon, ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], true).some(it => s.alt >= E.ftAt(it.l, 0) && s.alt <= E.ftAt(it.u, 0)) : false, c = CV().prestaciones?.punto?.(s.lat, s.lon, CV().ahora(), s.alt, null)?.carb?.n;
  if (s.fase === 'motor y al aire') L.push('aire', 'subida'); else if (/^final/.test(s.fase || '')) { if (agl != null && agl < 60) L.push('recogida', 'suelo'); L.push('estable'); if (x >= 5) L.push('tomavc'); L.push('recogida', 'flaps', 'aire'); } else if (s.fase) L.push('circuito', 'flaps', 'radio');
  if (al >= 12) L.push('viraje', 'factor'); if (c >= 2 && s.pot < 0.5) L.push('hielo'); if (s.vs < -200 && s.pot < 0.05) L.push('planeo');
  if (s.vs > 200) { L.push('subida'); if (alto) L.push('densidad'); if (agl != null && agl < 1000) L.push('aborto'); } if (s.vs < -200) L.push('descenso'); if (z) L.push('espacio'); if (c >= 2) L.push('hielo'); if (!s.fase && (w?.kt || 0) >= 8) L.push('deriva');
  return uno([...L, 'recto', 'energia', 'altimetro']);
}
// de la revisión de la ruta, los puntos que no están bien; de la caja negra, lo que ha encontrado el análisis
const REV = {relieve: ['terreno'], espacios: ['espacio'], dia: ['noche'], comb: ['combustible'], nubes: ['nubes', 'imc'], lluvia: ['nubes'], tormenta: ['tormenta'], hielo: ['hielo'], 'viento-desp': ['desvc'], 'viento-aterr': ['tomavc'], pista: ['corta', 'densidad'], notam: ['notam']};
const deRuta = L => uno([...['mal', 'ojo', 'info'].flatMap(n => L.filter(q => q.n === n)).flatMap(q => REV[q.k] || []), 'deriva', 'combustible', 'desvio']);
const CAJA = [[/PÉRDIDA/, ['perdida', 'barrena']], [/VNE|VNO/, ['arcos']], [/VFE/, ['flaps']], [/^Alabeo/, ['factor', 'viraje']], [/del terreno, lejos/, ['terreno']], [/^Bajada de/, ['estable']], [/^Motor por|^Más de 5|aceite|del agua/, ['motor']], [/^Combustible/, ['combustible']], [/^Entra en/, ['espacio']]];
const deVuelo = M => uno([...[2, 1, 0].flatMap(n => M.filter(x => (x.n || 0) === n)).flatMap(x => CAJA.find(([r]) => r.test(x.m))?.[1] || []), 'estable', 'recogida', 'circuito']);

// ---------- la ventana ----------
let dlg = null, L3 = [], titulo = '', todos = false, paro = false;
const tema = k => { const [, t, x] = T[k], r = ref(k), q = `Capítulo ${r.cap}, página ${r.pag}`; return `<section class="estm"><h3>${esc(t)}</h3><p>${esc(x)}</p>${r.us ? '<p class="cxn">El libro cuenta las normas de EE. UU. Aquí mandan las europeas y las del país: el AIP, la carta y la ficha del campo.</p>' : ''}
  <div class="cxbt"><a class="cxs" href="${r.url}" target="_blank" rel="noopener" title="Bajar de faa.gov el capítulo ${r.cap}: «${esc(r.en)}», página ${r.pag}"><span><b>${q}</b><small>«${esc(r.en)}» · ${r.libro} de la FAA${r.mb ? ` · ${r.mb} MB` : ''}</small></span></a><button type="button" class="cxs" data-m="${k}" title="Maverick te lo explica con más detalle">Que me lo explique Maverick${window.Conexion.PUNTO}</button></div></section>`; };
function pinta() {
  const G = [...new Set(Object.values(T).map(t => t[0]))];
  dlg.innerHTML = `<div class="hcab">${todos ? '<button type="button" class="cjat" data-e="atras" title="Volver a los temas de antes" aria-label="Volver">‹</button>' : ''}<h2 tabindex="-1" autofocus>${todos ? 'Todos los temas' : 'Teoría'}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>${todos
    ? G.map(g => `<h3>${esc(g)}</h3>${Object.keys(T).filter(k => T[k][0] === g).map(k => `<button type="button" class="hfila" data-k="${k}" title="${esc(T[k][1])}"><span><b>${esc(T[k][1])}</b></span><em aria-hidden="true">›</em></button>`).join('')}`).join('')
    : `<p class="cxn">${esc(titulo)}</p>${L3.map(tema).join('')}<button type="button" class="hfila" data-e="todos" title="La lista entera de temas"><span><b>Todos los temas</b></span><em aria-hidden="true">›</em></button>
    <p class="cxn">Los libros son de la FAA, en inglés y gratis. Se baja solo el capítulo, con internet, y suele abrirse por el principio: busca el número de página al pie. Mandan el manual de tu avión y tu instructor.</p>`}`;
}
const reanuda = () => { if (paro && CV().simPausado?.()) CV().simPausa?.(false); paro = false; };
function crea() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg esdlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('close', reanuda);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('[data-e],[data-k],[data-m]'), a = e.target.closest('a[href]'); if (a) return CV().log?.('escuela', `abre ${a.href.split('/').pop()}`); if (!b) return;
    if (b.dataset.m) { const t = T[b.dataset.m][1], q = `Explícame con más detalle, como a un alumno piloto: ${t}.`; for (const d of [...document.querySelectorAll('dialog[open]')]) d.close(); const va = () => { CV().asistente.abre(); CV().asistente.dile(q); }; if (window.Conexion.vale(va)) va(); return; }
    if (b.dataset.k) { L3 = [b.dataset.k]; titulo = T[b.dataset.k][0]; } todos = b.dataset.e === 'todos'; pinta(); dlg.scrollTop = 0;
  });
}
// L: los temas, por orden; t: de qué son. En el simulador, mientras lees, el avión espera
function abre(L, t) {
  if (!dlg) crea(); if (!L) { L = ahora(); t = L.length ? 'Lo que está haciendo el avión ahora' : ''; } todos = !L.length; L3 = L.slice(0, 3); titulo = t || '';
  if (!dlg.open && CV().simEstado?.() && !CV().simwin?.real && !CV().simPausado?.()) { paro = true; CV().simPausa?.(true); }
  pinta(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; CV().log?.('escuela', `teoría: ${L3.join(', ') || 'todos'}`);
}
let on = localStorage.getItem(K) === '1';
CV().escuela = {T, LIB, ref, ahora, deRuta, deVuelo, abre, get on() { return on; }, pon(v = !on) { on = !!v; localStorage.setItem(K, on ? '1' : '0'); CV().log?.('escuela', on ? 'encendido' : 'apagado'); document.dispatchEvent(new Event('escuela')); }};
}
