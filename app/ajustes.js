{
// Los Ajustes: una sola ventana para los tres modos. Aquí va lo que se elige una vez y se queda; lo que se enciende y se apaga mirando el mapa está en «Capas», y la
// situación que se practica en el simulador (hora, viento, tráfico…), en «Escenario». En vuelo real no sale el apartado del simulador.
// Un ajuste nuevo se añade en su apartado, con una de estas formas (las tres primeras, como las filas de modos.js):
//   {t, d, ops: [[k, texto]], cual(), elige(k)} · {t, d, on(), pon()} · {t, d, hace()} · {t, d, sel: [[k, texto]], cual(), elige(k)} lista larga
//   {t, d, num: [mín, máx, paso, unidad], val(), da(v)} número · {t, d, ran: [mín, máx], val(), da(v)} barra · {t, d, txt: {largo, pista}, val(), da(v)} texto · {html()} · {sub}
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), M = () => CV().modos, real = () => M()?.modo === 'vuelo' || !!CV().simwin?.real;
const sim = () => CV().simUI?.(true);      // (si el simulador está en marcha, que se entere)
const APS = {
  avion: ['Mi avión', () => { const A = CV().aeronaves, F = A.actual, U = CV().uv, V = CV().relojes.vel; return [
    {t: 'Avión', d: `${F.nombre}: sus velocidades, su motor y su polar`, ops: A.FICHAS.map(f => [f.id, f.corto]), cual: () => A.actual.id, elige: k => { A.elige(k); sim(); }},
    {t: 'Matrícula', d: 'La que se dice por la radio y con la que se te reconoce en el tráfico', txt: {largo: 10, pista: 'EC-…', cls: 'avmatr'}, val: () => A.matricula(), da: v => { A.ponMatricula(v); }},
    {t: 'Mi perfil de piloto', d: 'Tus licencias y lo que lleva tu avión: por dónde puedes ir', hace: () => CV().piloto.abre()},
    {t: 'Peso y centrado', d: 'Cargas, combustible y centrado frente a los límites del manual', hace: () => CV().peso?.abre()},
    {t: 'Masa máxima', d: 'La de la placa y los papeles de tu avión. Con ella se avisa en «Peso y centrado»', num: [F.vacio + 60, F.mtow, 5, 'kg'], val: () => A.maxima(), da: v => { A.ponMaxima(v); sim(); }},
    {t: 'Masa de vuelo', d: `Vacío, ${F.vacio} kg; máxima, ${A.maxima()} kg`, num: [F.vacio + 60, A.maxima(), 5, 'kg'], val: () => A.masa(), da: v => { A.ponMasa(v); sim(); }},
    {html: () => `<details class="ajmas"><summary title="Pérdida, planeo, motor, circuito y polar">Ficha y polar</summary>${A.fichaHtml()}</details>`},
    {html: () => `<h3>Arcos del anemómetro</h3>`}, ...[['vs0', 'Vs0', 'El blanco empieza'], ['vs1', 'Vs1', 'El verde empieza'], ['vfe', 'Vfe', 'El blanco acaba'], ['vno', 'Vno', 'El amarillo empieza'], ['vne', 'Vne', 'La raya roja']].map(([k, t, d]) =>
      ({t, d, num: [10, 560, 1, U.u], val: () => U.v(V()[k]), da: v => CV().relojes.velAvion({...V(), [k]: Math.max(10, Math.min(300, U.de(v)))})}))]; }],
  pantalla: ['Unidades y pantalla', () => [
    {t: 'Velocidades en', d: 'El viento y la radio, siempre en nudos', ops: Object.entries(CV().uv.OP), cual: () => CV().uv.id, elige: k => CV().uv.pon(k)}, ...M().filas.pantalla(),
    CV().visitas ? {t: 'Contar mi visita', d: 'Una vez al día, sin decir quién eres: si es tu primera vez, si usas la web, el icono o la APK, y si es iPhone, Android u ordenador', on: () => CV().visitas.on, pon: () => CV().visitas.pon()} : null]],
  mapa: ['Mapa', () => [
    {t: 'Los campos, como', ops: [['pista', 'Pistas'], ['punto', 'Círculos']], cual: () => CV().campos?.como, elige: k => CV().campos?.pon(k)},
    {t: 'Nombres de los campos', d: 'Más grandes cuanto más acercas el mapa', on: () => CV().nombres?.on, pon: () => CV().nombres?.pon(!CV().nombres.on)},
    {t: 'Hasta dónde llegas sin motor', d: 'La zona verde alrededor del avión', on: () => CV().planeo?.on, pon: () => CV().planeo?.pon(!CV().planeo.on)}]],
  sonido: ['Sonido y avisos', () => [
    {t: 'Qué se oye y qué sale en pantalla', d: 'Radios, navegación, ángel, y con qué voz', hace: () => CV().voz?.ajustes()},
    {t: 'Avisar de espacios aéreos', d: 'En vuelo y en el simulador: antes de entrar, al entrar y al salir, con su frecuencia', on: () => CV().vigia?.esp, pon: () => CV().vigia?.ponEsp(!CV().vigia.esp)},
    {t: 'Avisar de obstáculos', d: 'Antenas, aerogeneradores y torres de 100 m o más por delante (solo España)', on: () => CV().vigia?.obs, pon: () => CV().vigia?.ponObs(!CV().vigia.obs)},
    {t: 'Avisar de lluvia fuerte', d: 'En vuelo, si el radar la ve por delante', on: () => CV().lluvia?.avisa, pon: () => CV().lluvia?.ponAvisa(!CV().lluvia.avisa)},
    {t: 'Los avisos, a su sitio', d: 'Si los has movido, vuelven a donde salían', hace: () => { window.Carteles.deSerie(); CV().toast('Los avisos vuelven a su sitio.', 2500); }}]],
  ia: ['IA', () => { const I = CV().angel.opciones; return [M().filas.conexion(),
    {t: 'Cuándo interviene', d: 'Apagada, no se llama a la IA para nada. Los avisos de tráfico y terreno siguen', ops: Object.entries(CV().angel.IAM), cual: () => CV().angel.ia, elige: k => CV().angel.ponIA(k)},
    I.elegible ? {t: 'Modelo', d: I.gasto(), sel: I.modelos(), cual: () => I.modelo, elige: k => I.ponModelo(k)} : null,
    {t: 'El ángel avisa hablando', on: () => I.voz, pon: () => I.ponVoz(!I.voz)}, {t: 'Qué datos se envían', hace: () => I.privacidad()},
    CV().claude?.hay ? {t: 'Dejar que Claude maneje la app', d: CV().claude.estado, on: () => CV().claude.on, pon: () => CV().claude.pon()} : null]; }],
  cabina: ['Instrumentos y 3D', () => { const G = CV().grafica, E = CV().espacios3d; return [
    {t: 'Cómo se ven los instrumentos', d: 'Los mismos datos, dibujados de dos maneras', ops: [['digital', 'Pantalla digital'], ['clasico', 'Relojes de aguja']], cual: () => CV().relojes.digital ? 'digital' : 'clasico', elige: k => CV().relojes.modo(k)}, real() ? M().filas.altimetro() : null, M().filas.dynon(), M().filas.motor(), {sub: 'Vista 3D'},
    {t: 'Gráficos', d: `Lo que trabaja la tarjeta gráfica${G?.texto() ? `: ${G.texto()}` : '. En automático se aligeran solos'}`, sel: Object.entries(G?.OP || {}), cual: () => G?.modo, elige: k => { G?.pon(k); sim(); }},
    {t: 'Espacios aéreos en 3D', d: 'Con su suelo y su techo', sel: Object.entries(E?.OP || {}), cual: () => E?.modo, elige: k => { E?.pon(k); marca('esp', k !== 'no'); }},
    {t: 'Suelo de satélite', d: 'Apagado: el mapa', on: () => CV().vista?.sat, pon: () => { marca('sat', !!CV().vista?.satelite()); }}, {t: 'Manga de viento', d: 'En los campos', on: () => CV().manga3d?.on, pon: () => CV().manga3d?.pon(!CV().manga3d.on)}]; }],
  escuela: ['Modo escuela', () => [{t: 'Modo escuela', d: 'Un botón «Teoría» en el simulador, en la revisión de la ruta y en la caja negra del avión: explica lo que pasa y dónde leerlo', on: () => CV().escuela.on, pon: () => CV().escuela.pon()},
    CV().escuela.on ? {t: 'Todos los temas', d: 'Con su página en los libros de la FAA', hace: () => CV().escuela.abre([])} : null]],
  sim: ['Simulador', () => { const S = CV().motor, O = CV().simOpc, r = (t, k, d) => ({t, d, ran: [0, 100], val: () => S.st[k], da: v => S.pon(k, v)}); return [
    // lo de cada vuelo de práctica no es un ajuste: está en el Escenario del simulador. Se busca aquí, así que aquí se lleva a él
    {t: 'Escenario: tráfico, buitres, hora, viento…', d: 'Aviones inventados, buitres, nubes, turbulencia y combustible del vuelo de práctica', hace: abreEscenario},
    {t: 'Chocar con el terreno', d: 'Encendido, si tocas el monte el vuelo se para ahí. Apagado, el avión rebota y sigue subiendo', on: () => CV().finSim.choca, pon: () => { CV().finSim.choca = !CV().finSim.choca; }},
    {t: 'Ruido del motor', on: () => S.st.on, pon: () => S.alterna()}, r('Volumen del motor', 'motor'), r('Volumen del viento', 'viento'), r('Tono del motor', 'tono', 'De grave a agudo'),
    {t: 'La app hace mis llamadas', d: 'Por la radio, en el circuito, si no llevas los mandos', on: () => O.llamadas, pon: () => { O.llamadas = !O.llamadas; }}, 
    // (#121, Agustín, 02/01/2027: separado para salir y para llegar. Directo no quita la regla de altura antes de virar: salida.js)
    ...[['s', 'Salir de un campo', 'Siempre recto hasta la altura del circuito. El punto, en la ficha del campo'],
      ['l', 'Llegar a un campo', 'También en la tarjeta de llegada. El punto, en la ficha del campo']]
      .map(([k, t, d]) => ({t, d, sel: CV().salida.MODOS.map(([v, x]) => [v, k === 'l' && v === 'directo' ? 'Directo al circuito' : x]), cual: () => CV().salida.modo(k), elige: v => CV().salida.pon(k, v)}))]; }]};
function abreEscenario() {
  dlg?.close(); CV().log?.('ajustes', 'al Escenario del simulador', 0);
  const ve = () => { const b = document.querySelector('.simwin [data-w="aj"]'); if (!b) return CV().toast('No he podido abrir el Escenario. Está en el simulador: Más → Escenario.', 8000, {ojo: 'escenario'}); if (b.getAttribute('aria-pressed') !== 'true') b.click(); };
  if (M()?.modo !== 'sim') { M()?.ir('sim'); setTimeout(ve, 1500); } else ve();
}
const marca = (k, v) => document.querySelector(`.simwin [data-w="${k}"]`)?.setAttribute('aria-pressed', String(v));      // (los botones de siempre, al día)
const hay = () => Object.keys(APS).filter(k => k !== 'sim' || !real()), filas = k => APS[k][1]().filter(Boolean);
const DE = {mapa: 'mapa', sim: 'sim', vuelo: 'cabina'};
let dlg = null, ap = 'mapa', F = [];
const pie = f => `<b>${esc(f.t)}</b>${f.d ? `<small>${esc(f.d)}</small>` : ''}`;
function fila(f, i) {
  if (f.sub) return `<h3>${esc(f.sub)}</h3>`; if (f.html) return f.html(); const t = esc(f.t), a = `data-i="${i}" title="${t}" aria-label="${t}"`;
  if (f.ops) return `<div class="hseg"><span>${esc(f.t)}${f.d ? `<small>${esc(f.d)}</small>` : ''}</span><div role="group" aria-label="${t}">${f.ops.map(([k, x]) => `<button type="button" data-i="${i}" data-o="${esc(k)}" title="${t}: ${esc(x)}" aria-pressed="${String(f.cual()) === String(k)}">${esc(x)}</button>`).join('')}</div></div>`;
  if (f.sel) return `<label class="ajf"><span>${pie(f)}</span><select ${a}>${f.sel.map(([k, x]) => `<option value="${esc(k)}"${String(f.cual()) === String(k) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  if (f.num) return `<div class="ajf"><span>${pie(f)}</span><span class="ajn"><button type="button" data-i="${i}" data-m="-1" title="${t}: menos" aria-label="${t}: menos">−</button><input type="number" inputmode="numeric" min="${f.num[0]}" max="${f.num[1]}" step="${f.num[2]}" value="${f.val()}" ${a}><button type="button" data-i="${i}" data-m="1" title="${t}: más" aria-label="${t}: más">+</button><i>${esc(f.num[3])}</i></span></div>`;
  if (f.ran) return `<label class="ajf"><span>${pie(f)}</span><input type="range" min="${f.ran[0]}" max="${f.ran[1]}" value="${f.val()}" ${a}></label>`;
  if (f.txt) return `<label class="ajf"><span>${pie(f)}</span><input type="text" class="${f.txt.cls || ''}" maxlength="${f.txt.largo}" placeholder="${esc(f.txt.pista)}" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(f.val())}" ${a}></label>`;
  return `<button type="button" class="hfila" data-i="${i}" title="${t}"${f.pon ? ` aria-pressed="${!!f.on()}"` : ''}><span>${pie(f)}</span>${f.pon ? '<i class="v2int"></i>' : '<em aria-hidden="true">›</em>'}</button>`;
}
// un carrusel que se nota (Agustín, 31/12/2026: «un usuario puede desconocer que hay opciones ocultas»; ESTILO.md 1.8): en el borde por el que quedan opciones, una flecha que se puede tocar, sobre un
// desvanecido. Al llegar al final, esa flecha se va. La tira va dentro de un .carr. Devuelve la función que lo pone al día
function carrusel(t) {
  const c = t.parentElement, F = [[-1, 'iz', 'M15 5l-7 7 7 7', 'Ver las opciones anteriores'], [1, 'de', 'M9 5l7 7-7 7', 'Ver más opciones']].map(([s, k, d, n]) => {
    const b = Object.assign(document.createElement('button'), {type: 'button', className: `carf ${k}`, title: n, hidden: true}); b.setAttribute('aria-label', n); b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    b.onclick = e => { e.stopPropagation(); t.scrollBy({left: s * t.clientWidth * .65, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }; c.append(b); return b; });
  const al = () => { const max = t.scrollWidth - t.clientWidth; F[0].hidden = t.scrollLeft < 6; F[1].hidden = t.scrollLeft > max - 6; };
  t.addEventListener('scroll', al, {passive: true}); new ResizeObserver(al).observe(t); al(); return al;
}
let mueveCarr = null;
function pinta() {
  if (!dlg) return; if (!hay().includes(ap)) ap = 'mapa'; const c = dlg.querySelector('.ajc'), ab = !!c.querySelector('details[open]'), foco = document.activeElement?.closest?.('.ajc') ? document.activeElement.dataset : null; F = filas(ap);
  dlg.querySelector('.ajt').innerHTML = hay().map(k => `<button type="button" role="tab" data-ap="${k}" aria-selected="${k === ap}" title="Ajustes: ${APS[k][0]}">${APS[k][0]}</button>`).join('');
  c.innerHTML = F.map(fila).join(''); if (ab) c.querySelector('details')?.setAttribute('open', '');
  if (foco?.i) [...c.querySelectorAll(`[data-i="${foco.i}"]`)].find(e => e.dataset.o === foco.o && e.dataset.m === foco.m)?.focus({preventScroll: true});
}
function crea() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja ajdlg'}); document.body.append(dlg);
  dlg.innerHTML = '<div class="hcab"><h2 tabindex="-1" autofocus>Ajustes</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><div class="carr"><div class="ajt" role="tablist" aria-label="Apartados"></div></div><div class="ajc" role="tabpanel"></div>';
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const p = e.target.closest('[data-ap]'); if (p) { ap = p.dataset.ap; pinta(); dlg.scrollTop = 0; return aLaVista(); }
    const b = e.target.closest('button[data-i]'), f = b && F[+b.dataset.i]; if (!f) return;
    if (f.ops) f.elige(b.dataset.o); else if (f.num) f.da(cabe(f, Math.round((+f.val() + b.dataset.m * f.num[2]) / f.num[2]) * f.num[2])); else if (f.pon) f.pon(); else if (f.hace) return f.hace(); pinta(); setTimeout(pinta, 400);
  });
  dlg.addEventListener('input', e => { const f = e.target.type === 'range' && F[+e.target.dataset.i]; if (f) f.da(+e.target.value); });
  dlg.addEventListener('change', e => { const f = F[+e.target.dataset.i], v = e.target.value; if (!f || f.ran) return; if (f.sel) f.elige(v); else if (f.num) { if (v !== '' && Number.isFinite(+v)) f.da(cabe(f, +v)); } else if (f.txt) f.da(v); pinta(); });
  dlg.addEventListener('keydown', e => e.stopPropagation()); mueveCarr = carrusel(dlg.querySelector('.ajt'));
}
const cabe = (f, v) => Math.max(f.num[0], Math.min(f.num[1], v));
const aLaVista = () => { const t = dlg.querySelector('.ajt'), b = t.querySelector('[aria-selected=true]'); t.scrollLeft = b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2; mueveCarr?.(); };
// k: el apartado; si no, el del modo en que estás
function abre(k) { if (!dlg) crea(); ap = APS[k] ? k : DE[real() ? 'vuelo' : M()?.modo] || 'mapa'; pinta(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; aLaVista(); }
document.addEventListener('close', e => { if (e.target !== dlg && dlg?.open) pinta(); }, true);      // (al volver de una ventana abierta desde aquí)
// las filas de todos los apartados, para Maverick (modos.js, acciones): las que son una elección, un interruptor o una acción
const lista = () => hay().flatMap(k => filas(k).filter(f => f.t && (f.ops || f.pon || f.hace || f.sel)).map(f => f.sel ? {...f, ops: f.sel} : f));
CV().ajustes = {abre, lista, get on() { return !!dlg?.open; }, get apartado() { return ap; }};
}
