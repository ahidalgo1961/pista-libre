{
// Escucha de la radio (📻): pasa a texto lo que entra por la radio del avión y, si es para ti, te propone la colación.
// - En la APK: el plugin nativo «Escucha» graba la entrada del cable (radio del avión → USB-C del teléfono), corta cada
//   transmisión (la radio calla entre una y otra) y la pasa al reconocedor de voz del teléfono. Cada transmisión se puede
//   volver a oír. La voz de la app sigue saliendo por los cascos (Bluetooth): la colación sugerida te la puede leer al oído.
// - En el navegador (ordenador): el dictado del navegador, con el micrófono que tenga elegido el sistema.
// - Siempre: escribir a mano lo que has oído (o lo que no has entendido) y ver qué es y cómo se colaciona.
// La colación la sugiere la app; la dices TÚ por la radio. La app nunca transmite.
// Qué se colaciona (OACI, Anexo 10 vol. II 5.2.1.7.3; SERA.14045): autorizaciones de pista (aterrizar, despegar, entrar,
// cruzar, mantener antes), pista en uso, QNH, código del transpondedor, altitudes y niveles, rumbos y velocidades, y
// frecuencias. El viento y la información de tráfico no se colacionan.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), $ = (s, d = document) => d.querySelector(s);
const KC = 'pistalibre-escucha-cfg', KI = 'pistalibre-radio-yo';
const CFG0 = {id: -1, lang: 'es-ES', offline: true, leer: true, tira: true, sola: false};
const cfg = () => { try { return {...CFG0, ...JSON.parse(localStorage.getItem(KC) || '{}')}; } catch { return {...CFG0}; } };      // (sin callar nada: con los ajustes estropeados valen los de fábrica)
const guarda = c => localStorage.setItem(KC, JSON.stringify({...cfg(), ...c}));
const hora = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Madrid'});

// ---------- entender una transmisión ----------
const NUM = {cero: 0, zero: 0, uno: 1, una: 1, one: 1, wun: 1, dos: 2, two: 2, too: 2, tres: 3, three: 3, tree: 3, cuatro: 4, four: 4, fower: 4, cinco: 5, five: 5, fife: 5,
  seis: 6, six: 6, siete: 7, seven: 7, ocho: 8, eight: 8, ait: 8, nueve: 9, nine: 9, niner: 9};
const ABC = {alfa: 'A', alpha: 'A', bravo: 'B', charlie: 'C', charly: 'C', delta: 'D', eco: 'E', echo: 'E', foxtrot: 'F', fox: 'F', golf: 'G', hotel: 'H', india: 'I', juliett: 'J', juliet: 'J',
  kilo: 'K', lima: 'L', mike: 'M', maik: 'M', november: 'N', oscar: 'O', papa: 'P', quebec: 'Q', romeo: 'R', sierra: 'S', tango: 'T', uniform: 'U', victor: 'V', whiskey: 'W', whisky: 'W',
  xray: 'X', 'x-ray': 'X', yankee: 'Y', zulu: 'Z'};
const sinTilde = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// el texto, en minúsculas y sin tildes, con las cifras dichas una a una juntas («uno uno ocho decimal cinco» → 118.5)
// y el alfabeto aeronáutico en letras («eco bravo charlie» → EBC, marcadas con ‹›)
function normaliza(t) {
  // un indicativo escrito en mayúsculas por el reconocedor («EBC», «EC-ABC») se queda como indicativo; «Cuatro Vientos» no es un número
  const w = sinTilde(String(t)).replace(/\b([A-Z]{1,2}-?[A-Z0-9]{2,4})\b/g, m => /^(QNH|ATIS|VOR|NDB|ILS|VFR|IFR|CTR|TMA|FIS|ATZ|RWY|ATC|TWR|APP|GND|DME|ADF)$/.test(m) ? m : `@${m.replace('-', '')}`)
    .replace(/cuatro vientos/gi, 'cuatro_vientos').toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/[¿?¡!;:"]/g, ' ').replace(/,/g, ' , ').split(/\s+/).filter(Boolean);
  const out = []; let num = '', letras = '';
  const cierra = () => { if (num) { out.push(num); num = ''; } if (letras) { out.push(`‹${letras}›`); letras = ''; } };
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    if (x in NUM) { if (letras) cierra(); num += NUM[x]; continue; }
    if (/^\d+(\.\d+)?$/.test(x)) { if (letras) cierra(); num += x; continue; }
    if ((x === 'decimal' || x === 'coma' || x === 'punto' || x === 'point') && num && (w[i + 1] in NUM || /^\d/.test(w[i + 1] || ''))) { num += '.'; continue; }
    if (x in ABC) { if (num) cierra(); letras += ABC[x]; continue; }
    if (/^@[a-z0-9]+$/.test(x)) { cierra(); out.push(`‹${x.slice(1).toUpperCase()}›`); continue; }
    cierra(); out.push(x.replace('cuatro_vientos', 'cuatro vientos'));
  }
  cierra();
  return out.join(' ').replace(/ , /g, ', ');
}
// mi indicativo: completo (ECABC) o abreviado (EBC: la primera y las dos últimas), en letras del alfabeto
function paraMi(n, yo) {
  const c = String(yo || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 3) return null;
  const ab = c[0] + c.slice(-2), cola3 = c.slice(-3);
  for (const m of n.matchAll(/‹([A-Z0-9]+)›/g)) { const s = m[1]; if (s.includes(c)) return c; if (s === ab || s.endsWith(ab)) return ab; if (s === cola3) return cola3; }
  return null;
}
// ¿Quién habla? El cable trae lo que suena en los cascos: la radio y también tu voz. No hay nada en el sonido que diga cuál es cuál, así que se SUPONE
// por la fraseología: a ti te llaman diciendo primero tu indicativo y mandando; tú contestas con él al final, o llamas primero a la estación.
// Si no está claro, es la radio. El piloto lo corrige con un toque.
const MANDA = /\b(contacte|llame|monitorice|suba|ascienda|descienda|baje|mantenga|notifique|ruede|espere|entre|cruce|vire|reduzca|incorporese|prosiga|confirme|acuse|contact|monitor|climb|descend|maintain|report|taxi via|hold short|stand ?by|turn|reduce|join|say again|continue)\b/;
const DIGO = /\b(solicito|solicitamos|notificare|llamare|subo|subiendo|desciendo|descendiendo|mantengo|ruedo|rodando|cruzo|abandono|abandonando|procedo|procedemos|estoy|estamos|listo|listos|copiado|request|requesting|wilco|climbing|descending|maintaining|holding|crossing|ready|leaving|inbound)\b|\ben (?:final|base|viento en cola|punto de espera)\b/;
function quien(n, mio) {
  if (!mio) return 'radio';
  const w = n.replace(/,/g, ' ').split(/\s+/).filter(Boolean), k = w.map((x, i) => /^‹[A-Z0-9]+›$/.test(x) && (x.includes(mio) || x.slice(1, -1).endsWith(mio)) ? i : -1).filter(i => i >= 0);
  if (!k.length || MANDA.test(n)) return 'radio';
  return k[0] > 0 || DIGO.test(n) ? 'yo' : 'radio';
}
const ingles = n => /\b(cleared|runway|climb|descend|maintain|contact|squawk|heading|report|taxi|hold|wind|line up|approach|tower|ground|information|via|join|expect|roger|wilco|affirm)\b/.test(n);
// las piezas: {k, v (para la colación), ver (para leerla), col (si se colaciona)}
function piezas(n, en) {
  const P = [], add = (k, v, ver, col = true, i = 0) => { if (k === 'alt' && P.some(p => p.k === 'alt')) return; P.push({k, v, ver, col, i}); };
  const pista = r => r.replace(/\s/g, '').toUpperCase().replace(/IZQUIERDA|LEFT/, 'L').replace(/DERECHA|RIGHT/, 'R').replace(/CENTRO|CENTER|CENTRE/, 'C');
  const rw = '(\\d{2})\\s?(izquierda|derecha|centro|left|right|center|centre|[lrc])?\\b';
  let m;
  const R = [
    [new RegExp(`(?:autorizad[oa] (?:a|para) aterrizar|cleared to land)(?:,? (?:en )?(?:la )?(?:pista|runway) ${rw})?`), m => add('aterriza', en ? `cleared to land${m[1] ? ' runway ' + pista(m[1] + (m[2] || '')) : ''}` : `autorizado a aterrizar${m[1] ? ' pista ' + pista(m[1] + (m[2] || '')) : ''}`, 'Autorizado a aterrizar', true, m.index)],
    [new RegExp(`(?:autorizad[oa] (?:a|para) despegar|cleared for take ?-?off)(?:,? (?:en )?(?:la )?(?:pista|runway) ${rw})?`), m => add('despega', en ? `cleared for take-off${m[1] ? ' runway ' + pista(m[1] + (m[2] || '')) : ''}` : `autorizado a despegar${m[1] ? ' pista ' + pista(m[1] + (m[2] || '')) : ''}`, 'Autorizado a despegar', true, m.index)],
    [new RegExp(`(?:autorizad[oa] (?:a|para) (?:la )?toma y despegue|cleared (?:for )?touch and go)(?:,? (?:pista|runway) ${rw})?`), m => add('tyd', en ? 'cleared touch and go' : 'autorizado toma y despegue', 'Toma y despegue', true, m.index)],
    [new RegExp(`(?:entre|alineese|ruede a posicion)(?: en (?:la )?pista ${rw})? y mantenga|line up(?: runway ${rw})? and wait`), m => add('alinea', en ? 'line up and wait' : 'entrar y mantener', 'Entrar en pista y esperar', true, m.index)],
    [new RegExp(`(?:mantenga (?:corto|antes|fuera) de (?:la )?pista|hold short (?:of )?runway) ${rw}`), m => add('corto', en ? `holding short runway ${pista(m[1] + (m[2] || ''))}` : `mantengo antes de pista ${pista(m[1] + (m[2] || ''))}`, 'Esperar antes de la pista', true, m.index)],
    [new RegExp(`(?:cruce (?:la )?pista|cross runway) ${rw}`), m => add('cruza', en ? `crossing runway ${pista(m[1] + (m[2] || ''))}` : `cruzo pista ${pista(m[1] + (m[2] || ''))}`, 'Cruzar la pista', true, m.index)],
    [/(?:ruede|rodar|taxi)(?: (?:al|hasta el|to))? (?:punto de espera|holding point)(?: (?:de )?(?:la )?(?:pista|runway) (\d{2}))?/, m => add('rueda', en ? `taxi holding point${m[1] ? ' runway ' + m[1] : ''}` : `ruedo al punto de espera${m[1] ? ' pista ' + m[1] : ''}`, 'Rodar al punto de espera', true, m.index)],
    [/(?:pista en (?:uso|servicio)|runway in use)(?: es)? (\d{2})/, m => add('pista', en ? `runway ${m[1]}` : `pista ${m[1]}`, `Pista en uso ${m[1]}`, true, m.index)],
    [/qnh (\d{3,4})/, m => add('qnh', `QNH ${m[1]}`, `QNH ${m[1]} hPa`, true, m.index)],
    [/(?:transpondedor|squawk|codigo|code) (\d{4})/, m => add('sqk', en ? `squawk ${m[1]}` : `transpondedor ${m[1]}`, `Transpondedor ${m[1]}`, true, m.index)],
    [/(?:contacte|llame|monitorice|contact|monitor)(?: (?:con|a))? ([a-zA-Z0-9‹› ]{3,40}?) (?:en |on )?(\d{3}\.\d{1,3})/, m => add('frec', en ? `${m[2]} ${m[1]}` : `${m[1]} ${m[2]}`, `Cambiar a ${m[1]} ${m[2]}`, true, m.index)],
    [/(?:suba|ascienda|climb)(?: (?:a|y mantenga|and maintain|to))?(?: altitud| altitude)? (\d{3,5}) (?:pies|feet|ft)/, m => add('alt', en ? `climb ${m[1]} feet` : `subo a ${m[1]} pies`, `Subir a ${m[1]} ft`, true, m.index)],
    [/(?:descienda|baje|descend)(?: (?:a|y mantenga|and maintain|to))?(?: altitud| altitude)? (\d{3,5}) (?:pies|feet|ft)/, m => add('alt', en ? `descend ${m[1]} feet` : `desciendo a ${m[1]} pies`, `Bajar a ${m[1]} ft`, true, m.index)],
    [/(?:mantenga|maintain)(?: altitud| altitude)? (\d{3,5}) (?:pies|feet|ft)/, m => add('alt', en ? `maintain ${m[1]} feet` : `mantengo ${m[1]} pies`, `Mantener ${m[1]} ft`, true, m.index)],
    [/(?:nivel de vuelo|nivel|flight level) (\d{2,3})/, m => add('nivel', en ? `flight level ${m[1]}` : `nivel de vuelo ${m[1]}`, `Nivel de vuelo ${m[1]}`, true, m.index)],
    [/(?:rumbo|heading) (\d{3})/, m => add('rumbo', en ? `heading ${m[1]}` : `rumbo ${m[1]}`, `Rumbo ${m[1]}°`, true, m.index)],
    [/(?:notifique|report)(?: (?:en|sobre|at|over))? ((?:punto |point )?(?:‹[a-z0-9]+›|[a-z]+)(?: (?:‹[a-z0-9]+›|\d))?)/i, m => add('notif', en ? `wilco, report ${m[1]}` : `notificaré ${m[1]}`, `Avisar en ${m[1]}`, true, m.index)],
    [/(?:incorporese|entre|unase|join)(?: (?:al|en|el|a))*(?: tramo(?: de)?)? (viento en cola|base|final|downwind|crosswind|viento cruzado)/, m => add('circ', en ? `join ${m[1]}` : `${m[1]}`, `Entrar en ${m[1]}`, true, m.index)],
    [/(?:viento|wind) (\d{3}) (?:grados |degrees )?(\d{1,2}) (?:nudos|knots|kt)/, m => add('viento', '', `Viento de ${m[1]}° a ${m[2]} kt`, false, m.index)],
    [/(?:informacion|information) ‹([A-Z])›/, m => add('atis', '', `ATIS información ${m[1]}`, false, m.index)],
    [/\b(?:espere|stand ?by)\b/, m => add('espera', '', 'Espera: te llamarán', false, m.index)],
  ];
  for (const [re, f] of R) if ((m = re.exec(n))) f(m);
  return P.sort((a, b) => a.i - b.i);
}
function interpreta(texto, yo = localStorage.getItem(KI) || '') {
  const n = normaliza(texto), en = ingles(n), mio = paraMi(n, yo), P = piezas(n, en), col = P.filter(p => p.col && p.v);
  const crudo = String(yo).toUpperCase().replace(/[^A-Z0-9]/g, ''), ind = mio === crudo ? String(yo).toUpperCase() : mio;
  const limpio = v => v.replace(/‹([A-Z0-9]+)›/g, '$1');
  for (const p of P) { p.v = limpio(p.v); p.ver = limpio(p.ver); p.vz = p.v; }
  const colacion = mio && col.length ? `${col.map(p => p.v).join(', ')}, ${ind}` : '';
  // para leerla al oído: el indicativo con el alfabeto, y las cifras una a una («QNH uno cero uno tres»)
  const NOM = Object.fromEntries(Object.entries(ABC).filter(([k]) => !/charly|juliet$|maik|whisky|alpha|x-ray|fox$|^(eco|echo)$/.test(k)).map(([k, v]) => [v, k[0].toUpperCase() + k.slice(1)])); NOM.E = en ? 'Echo' : 'Eco';
  const cif = en ? ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'] : ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
  const voz = colacion ? `${col.map(p => p.v.replace(/\d+(?:\.\d+)?/g, x => [...x].map(c => c === '.' ? (en ? ' decimal ' : ' decimal ') : ' ' + cif[c] + ' ').join('').replace(/\s+/g, ' ').trim())).join(', ')}, ${[...mio].map(c => /\d/.test(c) ? cif[c] : NOM[c] || c).join(' ')}` : '';
  return {texto, n, en, mio, piezas: P, colacion, voz, quien: quien(n, mio)};
}

// ---------- la ventana ----------
let el = null, oyendo = false, modo = null, lista = [], nat = null, rec = null, nivel = null, oyeA = [];
const N = () => nat === null ? (nat = CV().nativo?.('Escucha') || false) : nat;
function crea() {
  el = document.createElement('div'); el.className = 'tpanel escuchawin'; el.hidden = true;
  el.innerHTML = `<div class="thead"><b class="ttl">📻 Escucha de la radio</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (sigue escuchando; vuelve en Menú → Escucha de la radio)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
      <div class="esbar"><button type="button" class="btn small esgo" aria-pressed="false" title="Empezar o dejar de escuchar la radio">▶ Escuchar</button>
        <span class="esniv" role="meter" aria-label="Nivel de la entrada" title="Nivel de lo que entra por la radio: se pone verde cuando hay una transmisión"><i></i></span>
        <span class="esest" role="status"></span></div>
      <details class="escfg"><summary title="Entrada, idioma e indicativo">⚙ Ajustes</summary>
        <label title="Por dónde entra la radio. Con el cable de la radio enchufado al USB-C, elige la entrada USB">Entrada <select class="esent" aria-label="Entrada de audio"><option value="-1">automática (el cable, si está)</option></select></label>
        <label title="El idioma en que habla la radio">Idioma <select class="eslang" aria-label="Idioma de la radio"><option value="es-ES">español</option><option value="en-GB">inglés</option></select></label>
        <label title="Tu indicativo: la matrícula o el que uses en la radio. Es el mismo que en 📻 Radio">Indicativo <input class="esyo" maxlength="10" placeholder="EC-ABC" aria-label="Tu indicativo"></label>
        <label class="achk" title="Usar el reconocedor de voz del teléfono sin conexión (hay que tener descargado el idioma en los ajustes de voz del teléfono): en vuelo casi nunca hay datos"><input type="checkbox" class="esoff"> Sin conexión</label>
        <label class="achk" title="Cuando una transmisión es para ti, leerte al oído (por los cascos) la colación que te propone"><input type="checkbox" class="esleer"> Leerme la colación</label>
        <label class="achk" title="Lo último que se ha dicho, en grande y sobre la pantalla del vuelo, sin abrir esta ventana"><input type="checkbox" class="estirac"> Escrito en pantalla</label>
        <label class="achk essolac" title="En el Vuelo, empezar a escuchar al enchufar el cable de la radio, sin tocar nada"><input type="checkbox" class="essolap"> Empezar sola con el cable</label>
      </details>
      <div class="eslog nodrag" aria-live="polite"></div>
      <button type="button" class="btn small ghost escopia" title="Copiar todo lo escrito, con su hora y quién habla">Copiar lo escrito</button>
      <form class="esmano" title="Escribe lo que has oído (o lo que no has entendido) y te digo qué es y cómo se colaciona">
        <input class="esmtx" placeholder="O escribe lo que has oído…" aria-label="Lo que has oído por la radio"><button class="btn small" title="Interpretar lo escrito">Ver</button></form>
      <p class="esnota">La app solo escucha: la colación la dices tú, pulsando el botón de transmitir.</p>
    </div>`;
  CV().map.getContainer().append(el);
  CV().movible(el, '.thead');
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const min = el.querySelector('.tmin');
  min.onclick = () => { const m = el.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar'; min.textContent = m ? '▴' : '▾'; min.title = t; min.setAttribute('aria-label', t); min.setAttribute('aria-expanded', String(!m)); };
  const c = cfg(), yo = el.querySelector('.esyo');
  el.querySelector('.eslang').value = c.lang; el.querySelector('.esoff').checked = c.offline; el.querySelector('.esleer').checked = c.leer;
  yo.value = localStorage.getItem(KI) || '';
  yo.addEventListener('change', () => { localStorage.setItem(KI, yo.value.trim().toUpperCase()); pinta(); });
  el.querySelector('.eslang').addEventListener('change', e => { guarda({lang: e.target.value}); if (oyendo) reinicia(); });
  el.querySelector('.esoff').addEventListener('change', e => { guarda({offline: e.target.checked}); if (oyendo) reinicia(); });
  el.querySelector('.esleer').addEventListener('change', e => guarda({leer: e.target.checked}));
  el.querySelector('.estirac').checked = c.tira; el.querySelector('.essolap').checked = c.sola; el.querySelector('.essolac').hidden = !N();
  el.querySelector('.estirac').addEventListener('change', e => { guarda({tira: e.target.checked}); pintaTira(); });
  el.querySelector('.essolap').addEventListener('change', e => guarda({sola: e.target.checked}));
  el.querySelector('.escopia').addEventListener('click', async () => { if (!lista.length) return CV().toast('Todavía no hay nada escrito.');
    try { await navigator.clipboard.writeText([...lista].reverse().filter(x => x.texto).map(x => `${hora(x.t)} ${esYo(x) ? 'TÚ' : 'RADIO'}: ${x.texto}`).join('\n')); CV().toast('Copiado.'); } catch (e) { CV().toast('No se ha podido copiar: ' + e.message, 6000); } });
  el.querySelector('.esent').addEventListener('change', e => { guarda({id: +e.target.value}); if (oyendo) reinicia(); });
  el.querySelector('.escfg').addEventListener('toggle', e => { if (e.target.open) entradas(); });
  el.querySelector('.esgo').addEventListener('click', () => oyendo ? para() : empieza());
  el.querySelector('.esmano').addEventListener('submit', e => { e.preventDefault(); const i = el.querySelector('.esmtx'), v = i.value.trim(); if (!v) return; i.value = ''; nueva({t: Date.now(), texto: v, mano: true}); });
  el.querySelector('.esmtx').addEventListener('keydown', e => e.stopPropagation());
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-es]'); if (!b) return;
    const it = lista.find(x => x.id === +b.dataset.id); if (!it) return;
    if (b.dataset.es === 'oir' && it.wav) { const a = new Audio('data:audio/wav;base64,' + it.wav); a.play().catch(err => CV().toast('No se pudo reproducir la transmisión: ' + err.message)); }
    if (b.dataset.es === 'leer' && it.i?.colacion) CV().voz?.di(it.i.voz, {lang: it.i.en ? 'en' : 'es', tipo: 'angel'});
    if (b.dataset.es === 'quien') { it.quien = esYo(it) ? 'radio' : 'yo'; pinta(); }
    if (b.dataset.es === 'ia') explica(it);
  });
}
async function entradas() {
  const s = el.querySelector('.esent'), c = cfg(); let L = [];
  try {
    if (N()) L = (await N().entradas()).entradas.map(d => ({id: d.id, t: `${{usb: '🔌 USB', cable: '🎧 Jack', micro: '📱 Micro del teléfono', bluetooth: '🎧 Bluetooth'}[d.tipo] || d.tipo} · ${d.nombre}`}));
    else if (navigator.mediaDevices?.enumerateDevices) L = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').map((d, i) => ({id: i, t: d.label || `Entrada ${i + 1}`, dev: d.deviceId}));
  } catch (e) { CV().toast('No se pudieron leer las entradas de audio: ' + e.message); }
  s.innerHTML = '<option value="-1">automática (el cable, si está)</option>' + L.map(d => `<option value="${d.id}">${esc(d.t)}</option>`).join('');
  s.value = L.some(d => d.id === c.id) ? String(c.id) : '-1';
  if (!N() && L.length) s.title = 'En el navegador, el dictado usa el micrófono que tenga elegido el sistema: elige el cable de la radio como micrófono en los ajustes de sonido del ordenador';
}
const estado = t => { if (el) el.querySelector('.esest').textContent = t; };
async function empieza() {
  parada = false; conCable = false;
  const c = cfg();
  if (N()) {
    try {
      if (!oyeA.length) oyeA = await Promise.all([
        N().addListener('nivel', d => { nivel = d; pintaNivel(); }),
        N().addListener('segmento', d => nueva({id: d.id, t: d.t, ms: d.ms, wav: d.wav, texto: null})),
        N().addListener('texto', d => texto(d.id, d.texto, d.alternativas)),
        N().addListener('aviso', d => { modo = d.modo; CV().toast('📻 ' + d.msg, 8000); if (d.modo === 'sistema') estado('Escuchando (reconocedor del teléfono)'); }),
        N().addListener('error', d => { const it = lista.find(x => x.id === d.id); if (it) { it.err = d.msg; pinta(); } else CV().toast('📻 ' + d.msg, 8000); })]);
      const r = await N().empieza({id: c.id, lang: c.lang, offline: c.offline});
      modo = r.modo; oyendo = true;
      estado(r.modo === 'sistema' ? 'Escuchando (reconocedor del teléfono)' : `Escuchando · ${r.entrada}`); conCable = /^(usb|cable):/.test(r.entrada || '');
      if (r.modo === 'propio' && !conCable && c.id < 0) CV().toast('📻 No veo el cable de la radio: estoy oyendo el micrófono del teléfono.', 8000);
    } catch (e) { oyendo = false; CV().toast('📻 No se pudo empezar a escuchar: ' + (e.message || e), 8000); estado('Parada'); }
  } else {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { CV().toast('📻 Este navegador no tiene dictado por voz. En el teléfono, usa la app (APK); en el ordenador, Chrome o Edge.', 8000); return; }
    rec = new SR(); rec.lang = c.lang; rec.continuous = true; rec.interimResults = false; rec.maxAlternatives = 3;
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) nueva({t: Date.now(), texto: e.results[i][0].transcript, alt: [...e.results[i]].map(a => a.transcript)}); };
    rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') { CV().toast('📻 El dictado del navegador ha fallado: ' + e.error, 8000); para(); } };
    rec.onend = () => { if (oyendo) try { rec.start(); } catch { /* ya arrancado */ } };
    try { rec.start(); oyendo = true; modo = 'navegador'; estado('Escuchando (dictado del navegador, con el micrófono del sistema)'); } catch (e) { CV().toast('📻 No se pudo empezar a escuchar: ' + e.message, 8000); }
  }
  pintaBoton();
}
async function para() {
  oyendo = false; parada = true;
  try { if (N()) await N().para(); else rec?.stop(); } catch (e) { CV().toast('📻 ' + e.message); }
  nivel = null; pintaNivel(); estado('Parada'); pintaBoton();
}
async function reinicia() { await para(); await empieza(); }
const pintaBoton = () => { const b = el.querySelector('.esgo'); b.textContent = oyendo ? '⏹ Parar' : '▶ Escuchar'; b.setAttribute('aria-pressed', String(oyendo)); el.classList.toggle('oyendo', oyendo); pintaTira(); };
function pintaNivel() {
  const i = el?.querySelector('.esniv i'); if (!i) return;
  const v = nivel ? Math.max(0, Math.min(1, (nivel.db + 60) / 60)) : 0;
  i.style.width = (v * 100).toFixed(0) + '%'; i.classList.toggle('voz', !!nivel?.voz);
}
let sig = 1e6;
function nueva(it) {
  it.id = it.id ?? sig++; lista.unshift(it); if (lista.length > 200) lista.length = 200;
  for (const x of lista.slice(20)) delete x.wav;      // (el sonido pesa hasta 1,3 MB por transmisión: solo el de las 20 últimas)
  if (it.texto != null) texto(it.id, it.texto, it.alt); else pinta();
}
function texto(id, t, alt) {
  let it = lista.find(x => x.id === id); if (!it) { it = {id, t: Date.now()}; lista.unshift(it); }
  it.texto = t || ''; it.alt = alt || [];
  it.i = it.texto ? interpreta(it.texto) : null;
  pinta();
  if (it.i?.colacion && !esYo(it) && cfg().leer && !it.mano) CV().voz?.di(it.i.voz, {lang: it.i.en ? 'en' : 'es', tipo: 'angel'});
}
const esYo = it => (it.quien || it.i?.quien) === 'yo';
function pinta() {
  pintaTira(); if (!el) return;
  const yo = localStorage.getItem(KI) || '';
  el.querySelector('.eslog').innerHTML = lista.length ? lista.map(it => {
    const yoHe = esYo(it), I = it.i && {...it.i, colacion: yoHe ? '' : it.i.colacion, mio: yoHe ? null : it.i.mio}, cab = `<small>${hora(it.t)}${it.ms ? ` · ${(it.ms / 1000).toLocaleString('es-ES', {maximumFractionDigits: 1, useGrouping: 'always'})} s` : ''}${it.mano ? ' · escrito' : ''}</small>${it.texto ? ` <button type="button" class="esquien${yoHe ? ' yo' : ''}" data-es="quien" data-id="${it.id}" title="${yoHe ? 'Parece que lo has dicho tú. Tócalo si era la radio' : 'Parece que lo ha dicho la radio. Tócalo si eras tú'}">${yoHe ? 'TÚ' : 'RADIO'}</button>` : ''}`;
    const tx = it.err ? `<span class="eserr">⚠ ${esc(it.err)}</span>` : it.texto == null ? '<i>pasando a texto…</i>' : it.texto ? `«${esc(it.texto)}»` : '<i>no se ha entendido nada</i>';
    const ch = I?.piezas.length ? `<span class="eschips">${I.piezas.map(p => `<b class="${p.col ? 'col' : ''}" title="${p.col ? 'Se colaciona' : 'No hace falta colacionarlo'}">${esc(p.ver)}</b>`).join('')}</span>` : '';
    const col = I?.colacion ? `<div class="escol" title="Lo que deberías contestar (lo dices tú por la radio)">↩ ${esc(I.colacion)}</div>` : I?.mio && I.piezas.some(p => p.col) === false ? '<div class="escol">↩ Contesta con tu indicativo (o «recibido»)</div>' : '';
    const bt = `${it.wav ? `<button type="button" class="btn small ghost" data-es="oir" data-id="${it.id}" title="Volver a oír esta transmisión">🔁 Oír</button>` : ''}${I?.colacion ? `<button type="button" class="btn small ghost" data-es="leer" data-id="${it.id}" title="Leerme al oído la colación">🔊</button>` : ''}${it.texto ? `<button type="button" class="btn small ghost" data-es="ia" data-id="${it.id}" title="Que la IA me explique esta transmisión">Explícamela${window.Conexion.PUNTO}</button>` : ''}`;
    return `<div class="estx${I?.mio ? ' mio' : ''}">${cab}${I?.mio ? ' <b class="espara">PARA TI</b>' : ''}<div>${tx}</div>${ch}${col}${it.exp ? `<div class="esexp">${esc(it.exp)}</div>` : ''}<div class="esbt">${bt}</div></div>`;
  }).join('') : `<p class="esvacio">${yo ? '' : 'Pon tu indicativo en ⚙ Ajustes para saber qué es para ti. '}Las transmisiones salen aquí, la última arriba.</p>`;
}
// ---------- escrito en pantalla: lo último que se ha dicho, en grande, sin abrir la ventana ----------
let tira = null, conCable = false, parada = false;
const TIRA_S = 120;      // (pasado ese tiempo, la línea se quita: ya no es de ahora)
function pintaTira() {
  const hay = oyendo && cfg().tira && (!el || el.hidden || el.classList.contains('min') || el.classList.contains('oculto'));
  if (!hay) { if (tira) tira.hidden = true; return; }
  if (!tira) {
    tira = Object.assign(document.createElement('div'), {className: 'radtira'}); tira.setAttribute('role', 'log'); tira.setAttribute('aria-label', 'Lo que se dice por la radio');
    tira.innerHTML = '<div class="rtcab"><b>📻 Radio</b><button type="button" class="rtab" title="Abrir la escucha de la radio: volver a oír, colación y ajustes">Abrir</button><button type="button" class="rtx" title="Quitar este texto de la pantalla (sigue escuchando; vuelve en Escucha de la radio → Ajustes)" aria-label="Quitar este texto de la pantalla">✕</button></div><div class="rtl"></div>';
    document.body.append(tira); CV().movible(tira, '.rtcab');
    tira.querySelector('.rtab').onclick = () => abre(); tira.querySelector('.rtx').onclick = () => { guarda({tira: false}); if (el) el.querySelector('.estirac').checked = false; pintaTira(); };
  }
  tira.hidden = false;
  { const v = document.querySelector('.navsobre:not([hidden])')?.getBoundingClientRect(), e = document.querySelector('.simwin .espejo')?.getBoundingClientRect(); tira.style.setProperty('--rt', `${Math.round((v?.height ? v.bottom : e?.height ? e.top : 60) + 4)}px`); }      // (tumbado va arriba: debajo de los datos de la ruta, si están)
  const L = lista.filter(x => Date.now() - x.t < TIRA_S * 1e3 && x.texto !== '').slice(0, 3).reverse();
  const h = L.map(x => { const y = esYo(x), m = !y && x.i?.mio; return `<p class="${y ? 'yo' : m ? 'mio' : ''}"><i>${y ? 'TÚ' : m ? 'PARA TI' : 'RADIO'}</i>${x.err ? '⚠ ' + esc(x.err) : x.texto == null ? '…' : esc(x.texto)}</p>`; }).join('') || '<p class="nada">Escuchando. Lo que se diga saldrá aquí.</p>';
  const d = tira.querySelector('.rtl'); if (d._h !== h) d.innerHTML = d._h = h;
}
setInterval(() => { if (oyendo || (tira && !tira.hidden)) pintaTira(); }, 1000);      // (al cerrar o minimizar la ventana, y para quitar lo viejo)
// el cable, vigilado: si se suelta, Android se pasa al micrófono del teléfono sin decir nada; y si se enchufa en el Vuelo, empieza sola (si lo has pedido)
setInterval(async () => {
  if (document.hidden) return; const c = cfg(); if (!(oyendo && modo === 'propio' && c.id < 0) && !(c.sola && !oyendo && !parada && document.body.classList.contains('vuelo'))) return;
  if (!N()) return;      // (lo último: la primera pregunta se guarda, y no se hace hasta que hace falta)
  let hay; try { hay = (await N().entradas()).entradas.some(d => d.tipo === 'usb' || d.tipo === 'cable'); } catch (e) { return CV().log?.('radio', `no se han podido mirar las entradas: ${e.message}`, 1); }
  if (!oyendo) { if (hay) { if (!el) { crea(); } await empieza(); } return; }
  if (conCable && !hay) { conCable = false; estado('Sin cable: oye el micrófono del teléfono'); CV().toast('📻 Se ha soltado el cable de la radio. Lo que salga escrito ya no es la radio.', 10000); CV().log?.('radio', 'cable suelto', 1); }
  else if (!conCable && hay) { CV().log?.('radio', 'cable enchufado'); await reinicia(); }
}, 4000);

// la IA (el ángel) explica la transmisión: qué te piden, qué tienes que hacer y la colación correcta
async function explica(it) {
  const A = CV().angel; if (!window.Conexion.vale(() => explica(it))) return;
  it.exp = 'Pensando…'; pinta();
  const yo = localStorage.getItem(KI) || 'sin indicar', S = CV().simEstado?.();
  const sys = 'Eres un instructor de vuelo español experto en radiotelefonía aeronáutica (fraseología OACI y la española de ENAIRE). Te pasan una transmisión de radio pasada a texto por un reconocedor de voz (puede tener errores: números o letras mal oídos). Explica en español, en 2-4 frases cortas: quién habla a quién, qué te piden o te informan y qué tienes que hacer. Si es para el piloto, da la colación correcta, con su indicativo al final. Si algo es dudoso por el reconocimiento, dilo y no lo inventes. Sin listas ni formato.';
  try {
    const r = await A.llama([{role: 'user', content: `Mi indicativo: ${yo}.${S ? ` Voy a ${Math.round(S.alt)} ft, rumbo ${Math.round(S.hdg ?? S.trk ?? 0)}.` : ''}\nTransmisión oída: «${it.texto}»${it.alt?.length > 1 ? `\nOtras lecturas del reconocedor: ${it.alt.slice(1).map(a => `«${a}»`).join(', ')}` : ''}`}], {system: sys, effort: 'low'});
    it.exp = r.texto || 'La IA no ha contestado.';
  } catch (e) { it.exp = '⚠ ' + (A.errorTxt?.(e) || e.message); }
  pinta();
}
function abre() {
  if (!el) crea();
  // #86 (ESTILO.md 5): lo que solo tiene la app de Android se dice donde se usa. En el navegador no hay cable ni corte de cada transmisión: escucha el micrófono del sistema
  if (!N() && !el.querySelector('.essolo')) el.querySelector('.esbar')?.insertAdjacentHTML('afterend', '<p class="rnote2 essolo">La radio por el cable, con cada transmisión cortada y para volver a oírla, hace falta la app de Android. Aquí escucha el micrófono que tenga elegido el sistema. <a href="manual.html#versiones" target="_blank" rel="noopener">Diferencias</a></p>');
  el.hidden = false; el.classList.remove('oculto');
  if (el.classList.contains('min')) el.querySelector('.tmin').click();
  pinta(); pintaBoton();
}
CV().escucha = {abre, interpreta, normaliza, get oyendo() { return oyendo; }};
}
