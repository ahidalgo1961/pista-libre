{
// Escuela de radio (pestaña «🎓 Ejercicios» de la ventana Radio), sin IA:
//  · Colación: la app dice (en voz) una instrucción del controlador con valores al azar y tú la colacionas por el 🎤
//    o escribiéndola; te marca lo que has repetido bien y lo que falta. Tres niveles, en español o en inglés.
//  · Señales luminosas de la torre: qué significa cada una, en el aire y en tierra.
//  · Fallo de radio: simulado al momento o «sorpresa» durante el simulador; la barra dice SIN RADIO y hay que
//    resolverlo paso a paso (qué compruebas, qué código, qué haces, qué te dice la torre con luces).
const CV = () => window.CV;
const esc = s => CV().esc(String(s ?? ''));
const R = () => CV().radio;
const K = {nivel: 'pistalibre-rx-nivel', texto: 'pistalibre-rx-texto', modo: 'pistalibre-rx-modo', puntos: 'pistalibre-rx-puntos', sorpresa: 'pistalibre-rx-sorpresa'};
const ls = k => localStorage.getItem(k) || '';
const en = () => ls('pistalibre-radio-idioma') === 'en';
const rnd = a => a[Math.floor(Math.random() * a.length)];
const ent = (a, b, paso = 1) => a + paso * Math.floor(Math.random() * ((b - a) / paso + 1));
const sinTilde = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- piezas con su texto y su voz ----------
const dig = s => ({d: String(s), v: R().digitos(String(s), en())});
const alt = n => ({d: `${n.toLocaleString(en() ? 'en' : 'es-ES')} ft`, v: `${n} ${en() ? 'feet' : 'pies'}`});
const frec = f => ({d: f, v: R().digitos(f.replace(/0+$/, '').replace(/\.$/, '.0'), en())});
const pto = p => ({d: p, v: p.replace(/-/g, '').length <= 4 ? R().deletrea(p, en()) : p});
const junta = partes => ({d: partes.map(x => typeof x === 'string' ? x : x.d).join(''), v: partes.map(x => typeof x === 'string' ? x : x.v).join('')});

// contexto: tu indicativo, puntos VFR y estaciones de la ruta (o unos de ejemplo)
let VFRS = [];
function ctx() {
  const yo = (ls('pistalibre-radio-yo') || 'EC-ABC').toUpperCase(), c = yo.replace(/[^A-Z0-9]/g, '');
  const indA = c.length > 4 ? c[0] + c.slice(-2) : c;
  const r = R().plan?.(), ests = [];
  for (const x of r?.ev || []) if (x.k === 'entra') for (const e of R().estEsp(x.it)) ests.push(e);
  if (r?.llegada) ests.push(...R().estCampo(r.llegada).filter(e => e.rol !== 'atis'));
  const icaos = new Set([r?.salida?.icao, r?.llegada?.icao].filter(Boolean));
  let pts = VFRS.filter(v => v.ad?.some(a => icaos.has(a))).map(v => String(v.icao).replace(/^[A-Z]{4}-/, ''));
  if (pts.length < 3) pts = ['N', 'S', 'E', 'W', 'N1', 'S1', 'E2', 'W2', 'SA', 'NB'];
  const pistas = (r?.llegada?.rw || r?.salida?.rw || []).flatMap(x => String(x.id || '').split('/')).filter(x => /^\d{1,2}[LRC]?$/.test(x));
  return {indA, yo, pts, pistas: pistas.length ? pistas : ['09', '27', '15', '33', '04', '22', '18', '36'],
    ests: ests.length ? ests.map(e => ({n: R().nombreEst(e, en()), f: e.mhz})) : [{n: en() ? 'Seville Approach' : 'Sevilla Aproximación', f: '128.500'},
      {n: en() ? 'Madrid Information' : 'Madrid Información', f: '124.350'}, {n: en() ? 'Valencia Tower' : 'Valencia Torre', f: '118.150'}]};
}
const sq = () => { let s; do s = [0, 0, 0, 0].map(() => ent(0, 7)).join(''); while (/^(7000|7500|7600|7700|0000|2000)$/.test(s)); return s; };
const qnh = () => String(ent(996, 1031));

// ---------- instrucciones: lo que dice el controlador, lo que hay que repetir y la colación correcta ----------
// req: [tipo, valor, etiqueta]: n número, f frecuencia, p punto VFR, w palabras (expresión regular)
function instruccion(nivel) {
  const c = ctx(), I = en(), cs = {d: c.indA, v: R().deletrea(c.indA, I)};
  const T = (es, ing) => I ? ing : es;
  const tipos = {
    1: ['qnh', 'squawk', 'frec', 'rumbo', 'alt'],
    2: ['rodaje', 'altqnh', 'notifique', 'aterrizar', 'despegar', 'fuera'],
    3: ['cruce', 'contacto', 'circuito', 'esperaPista']}[nivel] || ['qnh'];
  const k = rnd(tipos);
  const Q = qnh(), S = sq(), A = ent(15, 55) * 100, H = String(ent(1, 36) * 10).padStart(3, '0'), P = rnd(c.pts), RW = rnd(c.pistas), E = rnd(c.ests);
  const lado = rnd(['izq', 'der']), LADO = lado === 'izq' ? T('izquierda', 'left') : T('derecha', 'right');
  let x;
  switch (k) {
    case 'qnh': x = {dice: [cs, ', QNH ', dig(Q), '.'], req: [['n', +Q, `QNH ${Q}`]], col: T(`QNH ${Q}, ${c.indA}.`, `QNH ${Q}, ${c.indA}.`)}; break;
    case 'squawk': x = {dice: [cs, ', squawk ', dig(S), '.'], req: [['n', +S, `squawk ${S}`]], col: `Squawk ${S}, ${c.indA}.`}; break;
    case 'frec': x = {dice: [cs, T(', contacte con ', ', contact '), E.n, ' ', frec(E.f), '.'], req: [['f', +E.f, E.f]], col: `${E.f}, ${c.indA}.`}; break;
    case 'rumbo': x = {dice: [cs, T(`, vire a la ${LADO} rumbo `, `, turn ${LADO} heading `), dig(H), '.'], req: [['w', lado === 'izq' ? 'izquierda|left' : 'derecha|right', LADO], ['n', +H, T(`rumbo ${H}`, `heading ${H}`)]],
      col: T(`Viro a la ${LADO} rumbo ${H}, ${c.indA}.`, `Turn ${LADO} heading ${H}, ${c.indA}.`)}; break;
    case 'alt': x = {dice: [cs, T(', mantenga ', ', maintain '), alt(A), T(' o inferior.', ' or below.')], req: [['n', A, alt(A).d], ['w', 'inferior|below|debajo', T('o inferior', 'or below')]],
      col: T(`Mantengo ${alt(A).d} o inferior, ${c.indA}.`, `Maintain ${alt(A).d} or below, ${c.indA}.`)}; break;
    case 'rodaje': x = {dice: [cs, T(', ruede al punto de espera pista ', ', taxi to holding point runway '), dig(RW), ', QNH ', dig(Q), '.'],
      req: [['w', 'espera|holding', T('punto de espera', 'holding point')], ['n', parseInt(RW, 10), T(`pista ${RW}`, `runway ${RW}`)], ['n', +Q, `QNH ${Q}`]],
      col: T(`Ruedo al punto de espera pista ${RW}, QNH ${Q}, ${c.indA}.`, `Taxi to holding point runway ${RW}, QNH ${Q}, ${c.indA}.`)}; break;
    case 'altqnh': x = {dice: [cs, T(', descienda a ', ', descend to '), alt(A), ', QNH ', dig(Q), '.'], req: [['n', A, alt(A).d], ['n', +Q, `QNH ${Q}`]],
      col: T(`Desciendo a ${alt(A).d}, QNH ${Q}, ${c.indA}.`, `Descend to ${alt(A).d}, QNH ${Q}, ${c.indA}.`)}; break;
    case 'notifique': x = {dice: [cs, T(', notifique en ', ', report at '), pto(P), '.'], req: [...(I ? [] : [['p', P, P]]), ['w', 'notific|cumplire|wilco|report', T('notificaré / cumpliré', 'wilco')]],
      col: T(`Notificaré en ${P}, ${c.indA}.`, `Wilco, ${c.indA}.`)}; break;
    case 'aterrizar': x = {dice: [cs, T(', pista ', ', runway '), dig(RW), T(', autorizado a aterrizar, viento ', ', cleared to land, wind '), dig(String(ent(1, 36) * 10).padStart(3, '0')), T(' grados ', ' degrees '), String(ent(3, 14)), T(' nudos.', ' knots.')],
      req: [['w', 'autorizado|cleared', T('autorizado', 'cleared')], ['w', 'aterriz|land', T('aterrizar', 'to land')], ['n', parseInt(RW, 10), T(`pista ${RW}`, `runway ${RW}`)]],
      col: T(`Autorizado a aterrizar pista ${RW}, ${c.indA}.`, `Runway ${RW}, cleared to land, ${c.indA}.`)}; break;
    case 'despegar': x = {dice: [cs, T(', pista ', ', runway '), dig(RW), T(', autorizado a despegar.', ', cleared for take-off.')],
      req: [['w', 'autorizado|cleared', T('autorizado', 'cleared')], ['w', 'despeg|take ?-?off|takeoff', T('despegar', 'for take-off')], ['n', parseInt(RW, 10), T(`pista ${RW}`, `runway ${RW}`)]],
      col: T(`Autorizado a despegar pista ${RW}, ${c.indA}.`, `Runway ${RW}, cleared for take-off, ${c.indA}.`)}; break;
    case 'fuera': x = {dice: [cs, T(', manténgase fuera de la zona de control, espere.', ', remain outside controlled airspace, stand by.')],
      req: [['w', 'fuera|outside', T('me mantengo fuera', 'remain outside')]], col: T(`Me mantengo fuera, ${c.indA}.`, `Remain outside, ${c.indA}.`),
      nota: T('«Espere» no autoriza nada: sigue fuera hasta que te llamen.', '"Stand by" clears nothing: stay outside until called.')}; break;
    case 'cruce': x = {dice: [cs, T(', autorizado a cruzar vía ', ', cleared zone transit via '), pto(P), T(', mantenga ', ', maintain '), alt(A), T(' o inferior, QNH ', ' or below, QNH '), dig(Q), ', squawk ', dig(S), '.'],
      req: [['w', 'autorizado|cleared', T('autorizado', 'cleared')], ['p', P, T(`vía ${P}`, `via ${P}`)], ['n', A, alt(A).d], ['w', 'inferior|below|debajo', T('o inferior', 'or below')], ['n', +Q, `QNH ${Q}`], ['n', +S, `squawk ${S}`]],
      col: T(`Autorizado a cruzar vía ${P}, mantengo ${alt(A).d} o inferior, QNH ${Q}, squawk ${S}, ${c.indA}.`, `Cleared zone transit via ${P}, maintain ${alt(A).d} or below, QNH ${Q}, squawk ${S}, ${c.indA}.`)}; break;
    case 'contacto': x = {dice: [cs, T(', squawk ', ', squawk '), dig(S), T(', contacte con ', ', contact '), E.n, ' ', frec(E.f), '.'], req: [['n', +S, `squawk ${S}`], ['f', +E.f, E.f]],
      col: T(`Squawk ${S}, ${E.f}, ${c.indA}.`, `Squawk ${S}, ${E.f}, ${c.indA}.`)}; break;
    case 'circuito': x = {dice: [cs, T(', incorpórese a viento en cola ', ', join '), T(LADO, `${LADO}-hand downwind`), T(' pista ', ' runway '), dig(RW), ', QNH ', dig(Q), T(', notifique en base.', ', report base.')],
      req: [['w', T('viento en cola|cola', 'downwind'), T('viento en cola', 'downwind')], ['w', lado === 'izq' ? 'izquierda|left' : 'derecha|right', LADO], ['n', parseInt(RW, 10), T(`pista ${RW}`, `runway ${RW}`)], ['n', +Q, `QNH ${Q}`], ['w', I ? 'base|wilco' : 'base', T('notificaré en base', 'wilco')]],
      col: T(`Me incorporo a viento en cola ${LADO} pista ${RW}, QNH ${Q}, notificaré en base, ${c.indA}.`, `Join ${LADO}-hand downwind runway ${RW}, QNH ${Q}, wilco, ${c.indA}.`)}; break;
    case 'esperaPista': x = {dice: [cs, T(', ruede al punto de espera pista ', ', taxi to holding point runway '), dig(RW), T(', manténgase fuera de pista, tráfico en final.', ', hold short of runway, traffic on final.')],
      req: [['w', 'espera|holding', T('punto de espera', 'holding point')], ['n', parseInt(RW, 10), T(`pista ${RW}`, `runway ${RW}`)], ['w', 'fuera|short', T('fuera de pista', 'hold short')]],
      col: T(`Ruedo al punto de espera pista ${RW}, me mantengo fuera de pista, ${c.indA}.`, `Taxi to holding point runway ${RW}, holding short, ${c.indA}.`),
      nota: T('«Manténgase fuera de pista» se colaciona siempre.', '"Hold short" is always read back.')}; break;
  }
  x.req.push(['cs', c.indA, T(`tu indicativo (${c.indA})`, `your callsign (${c.indA})`)]);
  return {...junta(x.dice), req: x.req, col: x.col, nota: x.nota, I};
}

// ---------- entender lo que dijiste ----------
const DIG = {cero: 0, zero: 0, uno: 1, un: 1, una: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, tree: 3, cuatro: 4, four: 4, cinco: 5, five: 5, fife: 5,
  seis: 6, six: 6, siete: 7, seven: 7, ocho: 8, eight: 8, nueve: 9, nine: 9, niner: 9};
const COMP = {diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
  veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300,
  cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90};
const SEP = new Set(['decimal', 'coma', 'punto', 'point', 'dot']);
// números que hay en el texto: dígitos dictados uno a uno («uno cero uno ocho» → 1018), compuestos («tres mil quinientos») y cifras
function numeros(t) {
  const w = t.replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2').replace(/(\d)[,](\d)/g, '$1.$2').replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[,;:]\s+|\.\s+|\.$/g, ' | ').split(/[^a-z0-9.ñ|]+/).filter(Boolean);   // una coma o un punto con espacio cortan el número
  const out = []; let run = '', comp = null, prevY = false;
  const fin = () => { if (run && run !== '.') out.push(run.replace(/\.$/, '')); run = ''; if (comp != null) out.push(String(comp)); comp = null; };
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    if (/^\d+(\.\d+)?$/.test(x)) { if (comp != null) fin(); if (x.length > 1) { fin(); out.push(x); } else run += x; continue; }
    if (x in DIG) {
      if (w[i + 1] === 'hundred') { const v = DIG[x] * 100; if (run) fin(); comp = (comp ?? 0) + v; i++; continue; }
      if (comp != null && (prevY || (comp >= 20 && comp % 10 === 0 && comp < 100) || comp >= 1000)) { comp += DIG[x]; prevY = false; continue; }
      if (comp != null) fin();
      run += DIG[x]; continue;
    }
    if (x === 'y' || x === 'and') { if (comp != null) { prevY = true; continue; } fin(); continue; }
    if (x === 'mil' || x === 'thousand') { const b = comp ?? (run && !run.includes('.') ? +run : 1); run = ''; comp = b * 1000; continue; }
    if (x === 'hundred') { const b = comp ?? (run ? +run : 1); run = ''; comp = b * 100; continue; }
    if (x in COMP) { if (run) { out.push(run); run = ''; } comp = (comp ?? 0) + COMP[x]; continue; }
    if (SEP.has(x)) { if (!run && comp == null && /^\d+$/.test(out[out.length - 1] || '')) run = out.pop(); if (run && !run.includes('.')) { run += '.'; continue; } }
    fin(); prevY = false;
  }
  fin();
  return out;
}
const FON = {A: 'alfa|alpha', B: 'bravo', C: 'charlie', D: 'delta', E: 'eco|echo', F: 'foxtrot|fox', G: 'golf', H: 'hotel', I: 'india', J: 'juliett?|juliet', K: 'kilo', L: 'lima',
  M: 'mike|maik', N: 'november|noviembre', O: 'oscar', P: 'papa', Q: 'quebec', R: 'romeo', S: 'sierra', T: 'tango', U: 'uniform', V: 'victor', W: 'whiskey|whisky', X: 'x ?-?ray|xray', Y: 'yankee', Z: 'zulu'};
const NUMW = ['cero|zero', 'uno|one', 'dos|two', 'tres|three|tree', 'cuatro|four', 'cinco|five|fife', 'seis|six', 'siete|seven', 'ocho|eight', 'nueve|nine|niner'];
// un punto VFR o un indicativo, dicho letra a letra (en fonético o tal cual) o, si es largo, por su nombre
function reNombre(p) {
  const c = p.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length > 4) return new RegExp(sinTilde(c).split('').join('\\s*'));
  const tal = c.toLowerCase().split('').join('[\\s.-]*');                                  // «EBC», «E-1», «e 1»
  const fon = c.split('').map(ch => /\d/.test(ch) ? `(?:${ch}|${NUMW[ch]})` : `(?:${FON[ch]})`).join('[\\s,.-]*');   // «eco bravo charlie», «eco uno»
  return new RegExp(`(?:^|[^a-z0-9])(?:${tal}(?![a-z0-9])|${fon})`);
}
function comprueba(it, dicho) {
  const t = ` ${sinTilde(dicho)} `, nums = numeros(t);
  return it.req.map(([tipo, v, etq]) => {
    let ok = false;
    if (tipo === 'n') ok = nums.some(x => Math.abs(+x - v) < 0.001);
    else if (tipo === 'f') { const sinCeros = String(v).replace('.', '').replace(/0+$/, ''); ok = nums.some(x => Math.abs(+x - v) < 0.003 || x.replace('.', '').replace(/0+$/, '') === sinCeros); }
    else if (tipo === 'w') ok = new RegExp(v).test(t);
    else if (tipo === 'p') ok = reNombre(v).test(t);
    else if (tipo === 'cs') ok = reNombre(v).test(t) || (v.length >= 3 && reNombre(v.slice(-2)).test(t));
    return {ok, etq};
  });
}

// ---------- señales luminosas ----------
const LUZ = [{c: 'verde', css: '#16a34a', fija: true, aire: 'Autorizado a aterrizar', tierra: 'Autorizado a despegar'},
  {c: 'roja', css: '#dc2626', fija: true, aire: 'Ceda el paso a otras aeronaves y siga en el circuito', tierra: 'Deténgase'},
  {c: 'verde', css: '#16a34a', fija: false, aire: 'Regrese para aterrizar', tierra: 'Autorizado a rodar'},
  {c: 'roja', css: '#dc2626', fija: false, aire: 'Aeródromo peligroso, no aterrice', tierra: 'Apártese del área de aterrizaje en uso'},
  {c: 'blanca', css: '#f8fafc', fija: false, aire: 'Aterrice en este aeródromo y diríjase a la plataforma', tierra: 'Regrese al punto de partida en el aeródromo'},
  {c: 'bengala roja', css: '#dc2626', bengala: true, aire: 'No aterrice por ahora, pese a cualquier instrucción anterior', tierra: null}];
const SIGNIF = [...new Set(LUZ.flatMap(l => [l.aire, l.tierra]).filter(Boolean))];
function preguntaLuz(soloAire) {
  const cand = LUZ.flatMap(l => [['aire', l], ...(l.tierra && !soloAire ? [['tierra', l]] : [])]);
  const [donde, l] = rnd(cand), bien = l[donde];
  const ops = [bien, ...SIGNIF.filter(x => x !== bien).sort(() => Math.random() - 0.5).slice(0, 3)].sort(() => Math.random() - 0.5);
  return {q: `${donde === 'aire' ? 'Estás <b>en el aire</b>' : 'Estás <b>en tierra</b>'} y la torre te apunta con una luz <b>${l.bengala ? 'bengala roja' : `${l.c} ${l.fija ? 'fija' : 'intermitente'}`}</b>. ¿Qué significa?`,
    luz: l, ops, bien: ops.indexOf(bien), por: `${l.bengala ? 'Bengala roja' : `${l.c[0].toUpperCase() + l.c.slice(1)} ${l.fija ? 'fija' : 'intermitente'}`} ${donde === 'aire' ? 'en el aire' : 'en tierra'}: ${bien}.`};
}

// ---------- fallo de radio ----------
const FALLO = [
  {q: 'Se te ha callado la radio. ¿Qué haces lo primero?', ops: ['Volar el avión y comprobar volumen, silenciador, frecuencia, cascos, clavija y disyuntor; probar otra frecuencia o la anterior',
    'Declarar MAYDAY por 121.500', 'Poner 7700 en el transpondedor', 'Aterrizar en el primer campo que veas'], bien: 0, por: 'Primero vuela el avión; muchas «averías» son el volumen, la frecuencia o la clavija.'},
  {q: 'Sigue sin funcionar. ¿Qué código pones en el transpondedor?', ops: ['7600', '7700', '7500', '7000'], bien: 0, por: '7600 es fallo de comunicaciones (7700 emergencia, 7500 interferencia ilícita, 7000 VFR).'},
  {q: 'Estás en condiciones visuales (VMC). ¿Qué haces?', ops: ['Sigo en VMC, aterrizo en el aeródromo adecuado más cercano y aviso de mi llegada a los servicios de tránsito aéreo',
    'Entro en el CTR más cercano para que me vean en el radar', 'Subo para tener mejor cobertura y sigo con el plan sin avisar a nadie', 'Me quedo dando vueltas hasta que vuelva la radio'], bien: 0,
    por: 'Reglas del aire (SERA): en VMC, sigue en VMC, aterriza en el aeródromo adecuado más cercano y notifica la llegada.'},
  {q: 'Puede que tu emisora funcione y lo que falle sea el receptor. ¿Qué haces?', ops: ['Transmito «a ciegas» mi posición e intenciones, por si me oyen', 'No transmito nada para no molestar',
    'Transmito solo en 121.500 cada 30 segundos', 'Apago la radio para que no se gaste la batería'], bien: 0, por: 'Transmitir a ciegas: «Transmitiendo a ciegas, …» con posición, altitud e intenciones.'},
  'luz'];

// ---------- estado y pantalla ----------
let modo = ls(K.modo) || 'colacion', cur = null, res = null, quiz = null, oyendo = false;
let sinRadio = false, sorpT = null;
const puntos = () => { try { return JSON.parse(ls(K.puntos) || '{"ok":0,"tot":0}'); } catch { return {ok: 0, tot: 0}; } };
const suma = ok => { const p = puntos(); p.tot++; if (ok) p.ok++; localStorage.setItem(K.puntos, JSON.stringify(p)); };
const nivel = () => +ls(K.nivel) || 1;
const verTexto = () => ls(K.texto) === '1';

function html() {
  if (!VFRS.length) R().cargaVfr?.().then(v => { VFRS = v || []; });
  const p = puntos();
  const tabs = [['colacion', '🗣 Colación'], ['luces', '💡 Señales luminosas'], ['fallo', '📵 Fallo de radio'], ['atc', '🎧 Controlador (IA)']];
  let h = `<div class="rxmodos">${tabs.map(([k, t]) => `<button type="button" data-rx="${k}" aria-pressed="${k === modo}">${t}</button>`).join('')}</div>`;
  if (modo === 'colacion') h += hColacion();
  else if (modo === 'luces') h += hQuiz('luces');
  else if (modo === 'atc') h += CV().radioIA?.htmlAtc() || '';
  else h += hFallo();
  h += `<p class="rnote2">Aciertos en este dispositivo: <b>${p.ok}</b> de ${p.tot}${p.tot ? ` (${Math.round(p.ok / p.tot * 100)} %)` : ''} <button type="button" class="rxlink" data-rxa="cero">poner a cero</button></p>`;
  return h;
}
function hColacion() {
  const I = en(), hay = CV().oido?.hay?.();
  let h = `<p class="rnote2">La app te dice una instrucción del controlador, como en la radio. Repítela (colaciónala) ${hay ? 'con el 🎤 o escribiéndola' : 'escribiéndola'}, terminando con tu indicativo. Idioma: el de la pestaña Llamadas (${I ? 'inglés' : 'español'}).</p>
    <div class="rxfila"><label class="rsel">Nivel <select class="rxnivel">${[[1, 'Básico: un dato (QNH, código, frecuencia, rumbo, altitud)'], [2, 'Medio: pista, aterrizar, despegar, notificar…'], [3, 'Avanzado: autorizaciones de cruce y circuito']]
      .map(([v, t]) => `<option value="${v}"${v === nivel() ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="altchk"><input type="checkbox" class="rxtxt" ${verTexto() ? 'checked' : ''}> Ver el texto de la instrucción</label></div>
    <p><button type="button" class="btn small" data-rxa="nueva">▶ ${cur ? 'Otra instrucción' : 'Empezar'}</button>${cur ? ' <button type="button" class="btn small ghost" data-rxa="repite">🔁 Repetir</button>' : ''}</p>`;
  if (cur) {
    h += `<div class="rxinst">${verTexto() || res ? `<span class="rq">ATC</span> ${esc(cur.d)}` : '<i>🔊 Escucha… (o marca «Ver el texto»)</i>'}</div>
      <div class="rxresp"><textarea class="rxin" rows="2" placeholder="${I ? 'Your read-back…' : 'Tu colación…'}">${esc(res?.dicho || '')}</textarea>
      <div>${hay ? `<button type="button" class="rxmic${oyendo ? ' on' : ''}" data-rxa="mic" title="Dictar">🎤</button>` : ''}<button type="button" class="btn small" data-rxa="comprueba">Comprobar</button></div></div>`;
    if (res) {
      const bien = res.r.every(x => x.ok);
      h += `<div class="rxres ${bien ? 'ok' : 'mal'}"><b>${bien ? '✔ ¡Bien colacionado!' : '✘ Te ha faltado algo'}</b><ul>${res.r.map(x => `<li class="${x.ok ? 'ok' : 'mal'}">${x.ok ? '✔' : '✘'} ${esc(x.etq)}</li>`).join('')}</ul>
        <p><span class="rq">${I ? 'Read-back' : 'Colación'}</span> ${esc(cur.col)}</p>${cur.nota ? `<p class="rnote2">${esc(cur.nota)}</p>` : ''}</div>`;
    }
  }
  return h;
}
function hQuiz(tipo) {
  if (!quiz || quiz.tipo !== tipo) quiz = tipo === 'luces' ? {tipo, ...preguntaLuz(false)} : quiz;
  if (!quiz) return '';
  return pintaPregunta(quiz) + (quiz.resp != null ? '<p><button type="button" class="btn small" data-rxa="otraluz">Otra señal</button></p>' : '');
}
function pintaPregunta(q) {
  const l = q.luz;
  return `${l ? `<div class="rxluz"><span class="rxfoco${l.fija || l.bengala ? '' : ' parpa'}${l.bengala ? ' bengala' : ''}" style="--c:${l.css}"></span></div>` : ''}
    <p class="rxq">${q.q}</p><ol class="rxops">${q.ops.map((o, i) => `<li><button type="button" data-rxo="${i}" class="${q.resp == null ? '' : i === q.bien ? 'ok' : i === q.resp ? 'mal' : ''}" ${q.resp != null ? 'disabled' : ''}>${esc(o)}</button></li>`).join('')}</ol>
    ${q.resp != null ? `<p class="rxres ${q.resp === q.bien ? 'ok' : 'mal'}">${q.resp === q.bien ? '✔ Correcto. ' : '✘ No. '}${esc(q.por)}</p>` : ''}`;
}
function hFallo() {
  const enSim = !!CV().simEstado?.();
  if (quiz?.tipo === 'fallo') {
    const q = quiz.pasos[quiz.i];
    const fin = quiz.i >= quiz.pasos.length;
    if (fin) return `<div class="rxres ok"><b>📻 Radio recuperada.</b> Has acertado ${quiz.ok} de ${quiz.pasos.length}.</div><p><button type="button" class="btn small" data-rxa="fallo">Repetir el ejercicio</button></p>`;
    return `<p class="rxpaso">Fallo de radio · paso ${quiz.i + 1} de ${quiz.pasos.length}</p>${pintaPregunta(q)}${q.resp != null ? `<p><button type="button" class="btn small" data-rxa="sigue">${quiz.i + 1 < quiz.pasos.length ? 'Siguiente' : 'Terminar'}</button></p>` : ''}`;
  }
  return `<p>Practica qué hacer si te quedas sin radio: la barra del GPS dice <b>SIN RADIO</b> y tienes que resolverlo paso a paso (qué compruebas, qué código pones, qué haces y qué te dice la torre con luces).</p>
    <p><button type="button" class="btn small" data-rxa="fallo">📵 Fallo de radio ahora</button></p>
    <label class="altchk"><input type="checkbox" class="rxsorp" ${ls(K.sorpresa) === '1' ? 'checked' : ''}> <b>Fallo sorpresa</b> durante el simulador: entre 2 y 8 minutos después, cuando menos te lo esperes</label>
    ${enSim ? '' : '<p class="rnote2">El fallo sorpresa solo salta con el simulador en marcha (Modo vuelo → 🕹 Simular).</p>'}`;
}
function empiezaFallo() {
  sinRadio = true;
  const pasos = FALLO.map(f => { if (f !== 'luz') return {...f, ops: [...f.ops]}; const l = preguntaLuz(true); return {...l, q: `Llegas al aeródromo (con torre) sin radio. ${l.q}`}; });
  for (const p of pasos) if (!p.luz) { const bien = p.ops[p.bien]; p.ops.sort(() => Math.random() - 0.5); p.bien = p.ops.indexOf(bien); }
  quiz = {tipo: 'fallo', pasos, i: 0, ok: 0};
  modo = 'fallo'; localStorage.setItem(K.modo, modo);
}
function terminaFallo() { sinRadio = false; }
function nueva() { cur = instruccion(nivel()); res = null; di(); }
function di() { if (cur) R().di(cur.v, cur.I ? 'en' : 'es', {tipo: 'atc'}); }
let anotada = null;
function compruebaYa() {
  const d = document.querySelector('.rxin')?.value.trim() || '';
  if (!d) return CV().toast?.('Escribe o dicta tu colación.');
  if (cur !== anotada) { anotada = cur; R().anota('atc', cur.d, 'ATC (ejercicio)'); }   // la instrucción, al contestar (antes sería chivarla)
  R().anota('tu', d);
  const r = comprueba(cur, d); res = {dicho: d, r}; suma(r.every(x => x.ok));
}
function clic(e) {
  if (CV().radioIA?.clic(e)) return true;
  const t = e.target, b = t.closest('[data-rx],[data-rxa],[data-rxo]'); if (!b) return false;
  if (b.dataset.rx) { modo = b.dataset.rx; localStorage.setItem(K.modo, modo); if (modo !== 'fallo' || quiz?.tipo !== 'fallo') quiz = null; }
  const a = b.dataset.rxa;
  if (a === 'nueva') nueva();
  else if (a === 'repite') di();
  else if (a === 'comprueba') compruebaYa();
  else if (a === 'otraluz') quiz = null;
  else if (a === 'fallo') empiezaFallo();
  else if (a === 'cero') { if (!confirm('¿Poner a cero los aciertos?')) return true; localStorage.removeItem(K.puntos); }
  else if (a === 'sigue') { quiz.i++; if (quiz.i >= quiz.pasos.length) terminaFallo(); }
  else if (a === 'mic') {
    if (oyendo) return true;
    oyendo = true; R().pinta();
    CV().oido(cur?.I ? 'en-GB' : 'es-ES', cur?.I ? 'Read back' : 'Colaciona').then(txt => {
      oyendo = false; const i = document.querySelector('.rxin'); if (i) i.value = txt;
      if (txt) compruebaYa(); R().pinta();
    }).catch(err => { oyendo = false; R().pinta(); if (!/cancel/i.test(err?.message || '')) CV().toast?.(err?.message || 'No se pudo dictar.'); });
    return true;
  }
  if (b.dataset.rxo != null) {
    const q = quiz?.tipo === 'fallo' ? quiz.pasos[quiz.i] : quiz; if (!q || q.resp != null) return true;
    q.resp = +b.dataset.rxo; const ok = q.resp === q.bien; suma(ok); if (quiz.tipo === 'fallo' && ok) quiz.ok++;
  }
  R().pinta(); return true;
}
function cambio(e) {
  const t = e.target;
  if (CV().radioIA?.cambio(e)) return true;
  if (t.matches('.rxnivel')) { localStorage.setItem(K.nivel, t.value); cur = null; res = null; R().pinta(); return true; }
  if (t.matches('.rxtxt')) { localStorage.setItem(K.texto, t.checked ? '1' : '0'); R().pinta(); return true; }
  if (t.matches('.rxsorp')) { localStorage.setItem(K.sorpresa, t.checked ? '1' : '0'); programa(); return true; }
  return t.matches('.rxin');
}

// fallo sorpresa: con el simulador en marcha, una vez, entre 2 y 8 minutos después
function programa() {
  clearTimeout(sorpT); sorpT = null;
  if (ls(K.sorpresa) !== '1' || !CV().simEstado?.() || sinRadio) return;
  sorpT = setTimeout(() => {
    sorpT = null;
    if (ls(K.sorpresa) !== '1' || !CV().simEstado?.() || sinRadio) return;
    empiezaFallo();
    R().cartel('📵 <b>FALLO DE RADIO</b> (simulado): no oyes nada y nadie te contesta. Toca aquí para resolverlo.', {clase: 'rxfallo', dura: 0, alPulsar: () => R().abrir('ejercicios')});
    if (R().abierto) R().pinta();
  }, ent(120, 480) * 1000);
}
let simAntes = false;
setInterval(() => {                                      // arranca (o anula) el fallo sorpresa al entrar o salir del simulador
  const s = !!CV().simEstado?.();
  if (s && !simAntes) programa();
  if (!s && simAntes) { clearTimeout(sorpT); sorpT = null; if (sinRadio && quiz?.tipo === 'fallo') sinRadio = false; }
  simAntes = s;
}, 3000);

CV().radioEsc = {html, clic, cambio, get sinRadio() { return sinRadio; }, numeros, comprueba, instruccion, empiezaFallo};
}
