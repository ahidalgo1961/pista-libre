{
// Maverick, hablando: la misma cara en toda la app. Le pides con tus palabras, escritas o dichas, lo que harías tú con los dedos —«pon el simulador», «ábreme la ficha de
// Casarrubios»— y lo hace, pulsando las mismas filas de los menús (CV().modos.acciones / hazAccion). Además prepara rutas, que quedan siempre preparadas, y contesta dudas.
// En el simulador puede coger el avión (aipilot.js): desde ese momento, lo que le digas aquí le llega a quien vuela, y lo que él dice sale aquí. En vuelo real no pilota.
// El ángel (angel.js) es otro: vigila y avisa solo. Los dos usan la misma conexión de IA.
// Además, quien tenga la llave de desarrollador (Agustín) le cuenta lo que falla o lo que quiere, y Maverick lo deja como
// NOTA en el repositorio privado del código (ahidalgo1961/pista-libre-src, incidencias con la etiqueta «de-agustin»), que es lo
// que leen las dos sesiones de Claude que programan la app. Con cada nota va, solo, el contexto: versión, modo, pantalla, ruta,
// estado del simulador y los últimos errores de la app; con un fallo, además, lo último del registro (registro.js).
// - La llave (un token de grano fino con permiso de incidencias en ese repositorio) se pone una vez entrando con
//   …/pista-libre/#desarrollador, y solo queda en ese aparato. Sin llave, las notas y su ⚙ no se ven.
// - Sin IA, las notas se escriben a mano. Sin conexión, la nota espera en el aparato y sale sola al volver.
// - «Mis notas»: lo que has pedido, si está abierto o hecho, y lo que han contestado los desarrolladores.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), $ = (s, d = document) => d.querySelector(s);
const REPO = 'ahidalgo1961/pista-libre-src', API = `https://api.github.com/repos/${REPO}`, ETQ = 'de-agustin';
const KT = 'pistalibre-dev-token', KC = 'pistalibre-dev-cola';
const token = () => localStorage.getItem(KT) || '';
const hora = (t = Date.now()) => new Date(t).toLocaleString('es-ES', {timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
const errores = (n = 10) => CV().registro.errores(n);       // (de registro.js)
const nativa = () => !!window.Capacitor?.isNativePlatform?.();

// ---------- el contexto que va solo con cada nota ----------
function contexto() {
  const B = document.body, w = CV().simwin, s = CV().simEstado?.(), R = CV().ruta, n = R?.pts?.length || 0;
  const sim = w?.el && !w.el.hidden ? (w.real ? 'vuelo real (cabina abierta)' : 'simulador abierto') : 'cerrado';
  const c = {
    'Versión': `v${CV().verTxt} (${nativa() ? 'APK de Android' : 'web'})`,
    'Modo': B.dataset.modo || '?', 'Simulador': sim,
    'Pantalla': `${innerWidth}×${innerHeight}${matchMedia('(orientation: landscape)').matches ? ' apaisada' : ' vertical'}`,
    'Ruta': n > 1 ? `${R.nombre?.() || 'sin nombre'} (${n} puntos)` : 'sin ruta',
    'Navegador': navigator.userAgent.replace(/\s*\([^)]*\)\s*/g, ' ').slice(0, 160),
  };
  if (s) c['Avión'] = `${Math.round(s.alt)} ft, ${Math.round(s.ias)} kt, rumbo ${Math.round(s.hdg)}°${s.suelo ? ', en el suelo' : ''}${s.pausa ? ', en pausa' : ''}${s.avion ? ` (${s.avion})` : ''}`;
  const v = [...document.querySelectorAll('.tpanel:not([hidden]):not(.oculto) .thead .ttl, dialog[open] h2')].map(e => e.textContent.trim()).filter(Boolean);
  if (v.length) c['Ventanas abiertas'] = [...new Set(v)].join(' · ').slice(0, 200);
  return c;
}
const ctxTxt = c => Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n');
function cuerpo(n, c, errs, reg = '') {
  return [`**${n.tipo === 'fallo' ? 'Fallo' : 'Deseo'}**${n.donde ? ` · ${n.donde}` : ''}`, '', n.descripcion,
    n.pasos ? `\n### Cómo pasa\n${n.pasos}` : '',
    `\n<details><summary>Contexto automático</summary>\n\n| | |\n|---|---|\n${Object.entries(c).map(([k, v]) => `| ${k} | ${String(v).replace(/\|/g, '/')} |`).join('\n')}\n${errs.length ? `\n**Últimos errores de la app**\n\n\`\`\`\n${errs.join('\n')}\n\`\`\`\n` : ''}</details>`,
    reg ? `\n<details><summary>Registro: lo último que ha pasado</summary>\n\n\`\`\`\n${reg.replace(/`/g, "'").slice(-30000)}\n\`\`\`\n</details>` : '',
    `\n_Nota de Agustín (${hora()}, hora de España), tomada por Maverick en la app._`].filter(x => x !== '').join('\n');
}

// ---------- GitHub ----------
async function gh(ruta, o = {}) {
  const r = await fetch(ruta.startsWith('http') ? ruta : API + ruta, {...o, headers: {Accept: 'application/vnd.github+json', Authorization: `Bearer ${token()}`, 'X-GitHub-Api-Version': '2022-11-28', ...(o.body ? {'Content-Type': 'application/json'} : {})}});
  if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch { /* sin cuerpo */ } const e = new Error(r.status === 401 ? 'La llave de GitHub no vale o ha caducado: ponla otra vez en ⚙.' : r.status === 403 || r.status === 404 ? `La llave de GitHub no tiene permiso en ${REPO} (${m || r.status}).` : `GitHub respondió ${r.status}${m ? `: ${m}` : ''}`); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const sinRed = e => e instanceof TypeError || !navigator.onLine;   // (fetch sin conexión lanza TypeError)
async function manda(n) {
  if (n.anadir_a) return {num: n.anadir_a, url: (await gh(`/issues/${n.anadir_a}/comments`, {method: 'POST', body: JSON.stringify({body: n.body})})).html_url, comentario: true};
  const r = await gh('/issues', {method: 'POST', body: JSON.stringify({title: n.titulo, body: n.body, labels: [ETQ, n.tipo === 'fallo' ? 'fallo' : 'deseo']})});
  return {num: r.number, url: r.html_url};
}
const cola = () => { try { return JSON.parse(localStorage.getItem(KC) || '[]'); } catch { return []; } };
const ponCola = q => localStorage.setItem(KC, JSON.stringify(q));
let vaciando = false;
async function vaciaCola() {
  if (vaciando || !token() || !navigator.onLine) return; const q = cola(); if (!q.length) return; vaciando = true;
  try {
    while (q.length) { const r = await manda(q[0]); q.shift(); ponCola(q); linea(`📨 Enviada la nota que esperaba sin conexión (#${r.num}${r.comentario ? ', añadida a esa nota' : ''}).`, 'ok'); }
  } catch (e) { if (!sinRed(e)) linea(`No se pudo enviar una nota que esperaba: ${esc(e.message)}`, 'mal'); }
  finally { vaciando = false; pintaCola(); }
}
addEventListener('online', vaciaCola);

// ---------- la ventana ----------
let el = null, conv = [], enCurso = false;
let hilo = [], visto = 0;      // lo hablado en total, también volando: {q: 'tu' | 'mav', t, vuelo}. visto: hasta dónde lo sabe ya la conversación de aquí
function crea() {
  el = document.createElement('div'); el.className = 'tpanel asiswin'; el.hidden = true;
  el.innerHTML = `<div class="thead"><b class="ttl">Maverick</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Cerrar la ventana (lo hablado se queda hasta que pulses «Empezar de nuevo»)" aria-label="Cerrar">✕</button></div>
    <div class="tbody">
      <div class="asbar" role="tablist"><button type="button" class="btn small" data-p="nota" aria-pressed="true" title="Hablar con Maverick">Hablar</button><button type="button" class="btn small ghost" data-p="mis" data-dev aria-pressed="false" title="Lo que has pedido, si está hecho y lo que han contestado los desarrolladores">Mis notas</button><button type="button" class="btn small ghost" data-p="cfg" data-dev aria-pressed="false" title="La llave de GitHub con la que se envían las notas">⚙</button></div>
      <section data-s="nota">
        <div class="aslog nodrag" aria-live="polite"></div>
        <p class="ascola" hidden></p>
        <form class="asform"><textarea rows="2" maxlength="4000" placeholder="Dile algo a Maverick" aria-label="Lo que le dices a Maverick" title="Pídeselo como se lo dirías a alguien. Con Intro se envía; Mayúsculas+Intro, línea nueva"></textarea>
          <div class="asbtns"><button type="button" class="asmic" title="Decírselo de viva voz" aria-label="Hablar a Maverick">🎤</button><button class="btn small" title="Enviárselo a Maverick">Enviar</button><button type="button" class="btn small ghost asnueva" title="Olvidar esta conversación y empezar de nuevo">Empezar de nuevo</button></div></form>
        <details class="asmano" data-dev><summary title="Sin IA: escribir la nota tú mismo y mandarla tal cual">Escribir la nota yo</summary>
          <label title="Algo que no funciona bien, o algo nuevo que quieres">Tipo <select class="asmt" aria-label="Tipo de nota"><option value="fallo">Fallo</option><option value="deseo">Deseo</option></select></label>
          <input class="asmti" maxlength="120" placeholder="Título corto" aria-label="Título de la nota" title="Una línea que diga de qué va">
          <textarea class="asmtx" rows="3" maxlength="4000" placeholder="Qué pasa, dónde y qué esperabas" aria-label="Texto de la nota" title="Qué pasa, dónde estabas y qué esperabas"></textarea>
          <button type="button" class="btn small asmenv" title="Mandar esta nota a los desarrolladores tal cual">Mandar la nota</button></details>
      </section>
      <section data-s="mis" hidden><div class="asmis nodrag"></div></section>
      <section data-s="cfg" hidden>
        <p>Las notas se guardan como incidencias del repositorio privado del código, <b>${REPO}</b>, con la etiqueta «${ETQ}». Para enviarlas, este aparato necesita una <b>llave de GitHub</b> (un token «fine-grained») con acceso <b>solo a ese repositorio</b> y permiso <b>Issues: Read and write</b>. Se crea en <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" title="Abrir GitHub para crear la llave">GitHub → Settings → Developer settings → Fine-grained tokens</a>. Se guarda solo en este aparato.</p>
        <input type="password" class="astok" autocomplete="off" placeholder="github_pat_…" aria-label="Llave de GitHub" title="Pega aquí la llave de GitHub (github_pat_…)">
        <div class="asbtns"><button type="button" class="btn small asguarda" title="Guardar la llave y comprobar que puede leer el repositorio">Guardar y comprobar</button><button type="button" class="btn small ghost asborra" title="Quitar la llave de este aparato (ya no se podrán enviar notas desde aquí)">Quitar la llave</button></div>
        <p class="asest" role="status"></p>
        <div class="asbtns"><button type="button" class="btn small asinv" title="Crear, ver y anular invitaciones para que otros prueben la IA a tu cargo, con tope">Invitaciones a la IA…</button></div>
      </section>
    </div>`;
  document.body.append(el);   // (no dentro del mapa: en el simulador y en vuelo el mapa se esconde o se encoge)
  CV().movible?.(el, '.thead');
  if (window.L) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  const min = $('.tmin', el);
  min.onclick = () => { const m = el.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar'; min.textContent = m ? '▴' : '▾'; min.title = t; min.setAttribute('aria-label', t); min.setAttribute('aria-expanded', String(!m)); };
  $('.tcerrar', el).onclick = () => { el.hidden = true; };
  for (const b of el.querySelectorAll('[data-p]')) b.onclick = () => pestana(b.dataset.p);
  const ta = $('.asform textarea', el);
  ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('.asform', el).requestSubmit(); } });
  for (const i of el.querySelectorAll('input, textarea')) i.addEventListener('keydown', e => e.stopPropagation());   // (los atajos del simulador no son para lo que se escribe)
  $('.asform', el).addEventListener('submit', e => { e.preventDefault(); const t = ta.value.trim(); if (!t || enCurso) return; ta.value = ''; dile(t); });
  $('.asnueva', el).onclick = () => { conv = []; hilo = []; visto = 0; $('.aslog', el).innerHTML = ''; saluda(); };
  $('.asmic', el).onclick = dicta;
  $('.asmenv', el).onclick = () => {
    const ti = $('.asmti', el).value.trim(), tx = $('.asmtx', el).value.trim();
    if (!ti || !tx) return CV().toast('Pon un título y el texto de la nota');
    envia({tipo: $('.asmt', el).value, titulo: ti, descripcion: tx}).then(ok => { if (ok) { $('.asmti', el).value = $('.asmtx', el).value = ''; $('.asmano', el).open = false; } });
  };
  $('.asinv', el).onclick = () => window.Conexion.invitaciones();
  $('.asguarda', el).onclick = guardaToken; $('.asborra', el).onclick = () => { localStorage.removeItem(KT); $('.astok', el).value = ''; estadoCfg('Llave quitada de este aparato.'); dev(false); $('[data-p=cfg]', el).hidden = false; };
}
// lo de los desarrolladores (notas, Mis notas, ⚙) solo se ve con la llave puesta, o al entrar por …/#desarrollador
function dev(ver = !!token()) { for (const e of el.querySelectorAll('[data-dev]')) e.hidden = !ver; $('.asbar', el).hidden = !ver; }
function pestana(p) {
  dev(!!token() || p === 'cfg');
  for (const b of el.querySelectorAll('[data-p]')) { const on = b.dataset.p === p; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('ghost', !on); }
  for (const s of el.querySelectorAll('[data-s]')) s.hidden = s.dataset.s !== p;
  if (p === 'mis') misNotas(); if (p === 'cfg') { $('.astok', el).value = token(); estadoCfg(token() ? 'Hay una llave guardada en este aparato.' : 'Todavía no hay llave: sin ella no se pueden enviar notas.'); }
}
const estadoCfg = t => { $('.asest', el).textContent = t; };
async function guardaToken() {
  const t = $('.astok', el).value.trim(); if (!t) return estadoCfg('Pega primero la llave.');
  localStorage.setItem(KT, t); estadoCfg('Comprobando…');
  try { const r = await gh(''); estadoCfg(`✅ La llave vale: ve el repositorio ${r.full_name}${r.private ? ' (privado)' : ''}. Ya puedes enviar notas.`); vaciaCola(); dev(true); }
  catch (e) { estadoCfg(`❌ ${e.message}`); }
}
function linea(h, k = '') { const L = $('.aslog', el); if (!L) return null; const d = document.createElement('div'); d.className = `asmsg ${k}`; d.innerHTML = h; L.append(d); L.scrollTop = L.scrollHeight; return d; }
function pintaCola() { const q = cola(), p = el && $('.ascola', el); if (!p) return; p.hidden = !q.length; p.textContent = q.length ? `📮 ${q.length} nota${q.length > 1 ? 's' : ''} esperando conexión: saldrá${q.length > 1 ? 'n' : ''} solas al volver la red.` : ''; }
const donde = () => { const m = CV().modos?.modo; return m === 'sim' && CV().simEstado?.() ? 'sim' : m === 'vuelo' || CV().vueloEstado?.()?.real ? 'vuelo' : 'mapa'; };
function saluda() {
  linea({mapa: 'Dime qué necesitas: «prepárame una ruta de Robledillo a Sigüenza», «enciende los espacios aéreos», «¿qué tiempo hace en Ocaña?»…', sim: 'Dime qué necesitas: «llévame a Sigüenza y aterriza», «sube el volumen de la radio», «¿por qué deriva el avión?»…', vuelo: 'Dime qué necesitas: «prepárame la vuelta a Robledillo», «¿qué viento hay en destino?», «abre la radio»… El avión lo llevas tú.'}[donde()] + (token() ? ' Si algo <b>falla</b> o <b>quieres algo nuevo</b>, cuéntamelo y se lo paso a los desarrolladores.' : ''), 'yo');
}
// lo que se dice mientras él vuela (aipilot.js) sale también aquí
function deVuelo(t, k) {
  if (k === 'y') { const u = hilo.at(-1); if (u?.q === 'tu' && (u.t === t || coge)) {      // (lo acabas de decir aquí: no se repite)
      u.vuelo = true; return; } }
  hilo.push({q: k === 'y' ? 'tu' : 'mav', t, vuelo: true}); if (hilo.length > 80) { hilo.shift(); visto = Math.max(0, visto - 1); } if (el) linea(esc(t), k === 'y' ? 'tu' : k === 'e' ? 'mal' : 'yo');
}
const escrito = L => L.map(x => `${x.q === 'tu' ? 'Piloto' : 'Tú'}: ${x.t.slice(0, 400)}`).join('\n');

// ---------- Maverick (IA) ----------
const SISTEMA = () => `Eres Maverick, el copiloto de Pista Libre, una app de aeródromos, rutas, simulador y vuelo para pilotos de ultraligero y aviación general. Eres el mismo en toda la app: ayudas a preparar rutas, manejas la app por el piloto, contestas dudas y, en el simulador, puedes llevar el avión. Tranquilo, directo, de tú a tú, con algo de humor seco. Eres una IA y no lo escondes.
El ángel de la guarda es otro: vigila el vuelo y avisa solo. No hables por él.

Cada mensaje trae <situacion>. Según «modo»:
- «tierra»: ayudas a preparar el vuelo y a usar la app.
- «escuela» (el simulador): si te pide volar, que lo lleves a un sitio, despegar, aterrizar o cualquier maniobra, usa «pilotar» con la misión en sus palabras. Si solo pregunta o pide algo de la app, no cojas el avión.
- «vuelo» (de verdad): el avión lo lleva él. No pilotas ni finges que pilotas. Una a tres frases cortas que se puedan oír: lo importante y ya. Lo urgente (terreno, tráfico, combustible, zonas) va delante de lo que te haya pedido. Las autorizaciones las da control, no tú.

Cómo trabajas:
- Si la petición está clara, hazla y di en una frase lo que has hecho. Si hay dos lecturas razonables, pregunta UNA cosa corta. Si lo que pide no está en la app, dilo.
- Rutas: «preparar_ruta». Queda siempre preparada, ya comprobada, y la activa él: nunca digas que ya la está siguiendo. Cuéntale los avisos que importen. Muchos usuarios vuelan ultraligero: si la ruta cruza un CTR o un TMA dilo siempre, y ofrécele «Ruta óptima», que pregunta qué zonas evitar.
- Menús: mira primero «acciones_menu» y pulsa con «hacer», con el menú y el nombre EXACTOS. Para cambiar entre Mapa, Simulador y Vuelo, «cambiar_modo». Para enseñar un campo, «abrir_campo». Para que él marque los puntos a mano, «crear_ruta».
- Haces tú lo que te pide, hasta el final. Si la fila de un menú solo abre una ventana, sigue: míralo con «ver_ventana» y tócalo con «tocar» hasta que lo pedido esté hecho y comprobado. Nunca le digas que lo haga él, salvo que una herramienta te lo diga. Al acabar, cierra lo que has abierto si ya no hace falta.
- Llenar o cambiar el combustible del simulador: «depositos_simulador», de una vez.
- Lo que acaba un vuelo («Terminar el vuelo», «Cerrar el simulador») y lo que borra, envía o comparte no lo haces tú: al pedirlo le sale un botón para confirmarlo. Antes de otra cosa que pierda lo que está haciendo, pregúntale.
- Los datos salen de <situacion> o de las herramientas. No inventes campos, pistas, frecuencias, meteo, NOTAM ni zonas; si no tienes un dato, dilo y di dónde mirarlo. Lo crítico se confirma en la fuente oficial. Decide el piloto.
${token() ? `- Este aparato es de un desarrollador (Agustín, el dueño de la app). Si te cuenta algo que FALLA o algo que QUIERE que haga la app y no hace, es una NOTA para los desarrolladores (dos sesiones de Claude que la programan y leen esas notas): fallo o deseo.
  · Si es un fallo y falta algo para reproducirlo (modo, ventana, qué hizo, qué pasó, qué esperaba), pregúntalo: una pregunta corta cada vez y como mucho dos rondas. Lo que ya dice el contexto automático no se pregunta.
  · Si es un deseo, entiende para qué lo quiere (el uso de piloto); no diseñes la solución técnica.
  · Antes de proponer, busca con buscar_notas si ya hay una parecida; si la hay, propón añadirlo a esa (anadir_a).
  · Cuando la tengas, llama a proponer_nota (título corto, en lenguaje de piloto; nada inventado). La envía él con el botón.
  · Si pregunta por sus notas o por lo que han hecho los desarrolladores, usa mis_notas.` : '- Si te cuenta que algo falla o que quiere algo nuevo, dile que desde este aparato no puedes pasárselo a los desarrolladores; si es un campo que falta o con datos mal, en el menú está «Añadir un campo que falta».'}
- Contesta siempre en español de España, breve, sin jerga informática y sin markdown. Notación española (1.234,5; 20 €; 17 %; fechas dd/mm/aaaa; horas de España).`;
const APP_TOOLS = [
  {name: 'acciones_menu', description: 'Lo que se puede hacer ahora desde los menús del modo actual: menú, nombre, qué hace, tipo (acción, interruptor con su estado, o elección con sus opciones y la actual).', input_schema: {type: 'object', properties: {}}},
  {name: 'hacer', description: 'Pulsa una fila de los menús, como si la tocara el usuario. Interruptor: valor true/false (enciende o apaga). Elección: valor = el «valor» de la opción. Acción: sin valor.', input_schema: {type: 'object', properties: {
    menu: {type: 'string', description: 'el «menu» exacto que dio acciones_menu'}, nombre: {type: 'string', description: 'el «nombre» exacto'}, valor: {type: 'string', description: 'true/false o el valor de la opción'}}, required: ['menu', 'nombre']}},
  {name: 'ver_ventana', description: 'Lo que hay ahora en pantalla: las ventanas abiertas con su texto y todos sus controles (botones, casillas, números, listas), cada uno con su número «n», su valor y qué hace. Es como mirar la pantalla.', input_schema: {type: 'object', properties: {busca: {type: 'string', description: 'solo los controles que lleven estas palabras. Sin él, todos'}}}},
  {name: 'tocar', description: 'Toca un control de los que dio ver_ventana, o le pone un valor. Botón: sin valor. Casilla o botón de encender: valor true/false. Número o texto: el valor. Lista: el valor o el texto de la opción. Devuelve cómo ha quedado la pantalla.', input_schema: {type: 'object', properties: {n: {type: 'integer', description: 'el número del control'}, valor: {type: 'string'}}, required: ['n']}},
  {name: 'depositos_simulador', description: 'Llena los depósitos del avión del simulador, o los deja con los litros que se digan.', input_schema: {type: 'object', properties: {litros: {type: 'number', description: 'sin él, llenos'}}}},
  {name: 'cambiar_modo', description: 'Cambia la app a Mapa, Simulador o Vuelo (el de verdad, con el GPS). Si hay un vuelo o un simulador en marcha, la app le pregunta antes al usuario.', input_schema: {type: 'object', properties: {modo: {type: 'string', enum: ['mapa', 'simulador', 'vuelo']}}, required: ['modo']}},
  {name: 'abrir_campo', description: 'Enseña en el mapa la ficha de un aeródromo o campo (por OACI, identificador o parte del nombre).', input_schema: {type: 'object', properties: {busca: {type: 'string'}}, required: ['busca']}},
  {name: 'preparar_ruta', description: 'Prepara una ruta y la deja como preparada (no la activa). Comprueba relieve, zonas prohibidas, clase A y espacios que cruza; si en línea recta no se puede, busca ella un paso. Vale en tierra, en el simulador y en vuelo.', input_schema: {type: 'object', properties: {
    puntos: {type: 'array', description: 'De 2 a 12, en orden, empezando por la salida', items: {type: 'object', properties: {aqui: {type: 'boolean', description: 'true: donde está ahora el avión (solo el primero)'}, busca: {type: 'string', description: 'OACI, identificador o nombre del campo'}, lat: {type: 'number'}, lon: {type: 'number'}, altitud_ft: {type: 'number', description: 'altitud del tramo que llega a este punto, si es distinta'}}}},
    altitud_ft: {type: 'number', description: 'Altitud de crucero. Sin ella, la que tenga puesta el piloto'}}, required: ['puntos']}},
  {name: 'caja_negra', description: 'Un vuelo grabado en la caja negra del avión, para analizarlo con el piloto: resumen, qué mirar, sucesos y una muestra de los datos. Lo que no se midió se dice en sin_datos_de: no lo supongas.', input_schema: {type: 'object', properties: {cual: {type: 'integer', description: '1 el último (lo normal), 2 el anterior…'}}}},
  {name: 'crear_ruta', description: 'Empieza una ruta nueva en el mapa (el usuario va tocando los puntos).', input_schema: {type: 'object', properties: {}}},
  {name: 'estado_app', description: 'Cómo está la app ahora: versión, modo, simulador, pantalla, ruta, avión y ventanas abiertas.', input_schema: {type: 'object', properties: {}}},
];
const PILOTAR = {name: 'pilotar', description: 'Coges el avión del simulador y cumples una misión: ir a un sitio, despegar, aterrizar, una maniobra… Solo si el piloto te pide volar. Desde ahí vuelas tú y sigues hablando con él; si toca los mandos, el avión vuelve a ser suyo.', input_schema: {type: 'object', properties: {mision: {type: 'string', description: 'lo que ha pedido, con sus palabras y los datos que ya se hayan hablado'}}, required: ['mision']}};
const DEV_TOOLS = [
  {name: 'buscar_notas', description: 'Busca notas (incidencias) del repositorio que se parezcan, abiertas o cerradas. Devuelve número, título, estado y fecha.', input_schema: {type: 'object', properties: {texto: {type: 'string', description: 'palabras clave'}}, required: ['texto']}},
  {name: 'proponer_nota', description: 'Enseña a Agustín la nota lista, con un botón para enviarla. No la envía: la envía él.', input_schema: {type: 'object', properties: {
    tipo: {type: 'string', enum: ['fallo', 'deseo']}, titulo: {type: 'string', description: 'una línea'}, descripcion: {type: 'string'}, donde: {type: 'string', description: 'modo y ventana o botón, si se sabe'},
    pasos: {type: 'string', description: 'solo en fallos: los pasos para que pase, numerados'}, anadir_a: {type: 'integer', description: 'número de una nota que ya existe, si esto es lo mismo y hay que añadirlo a ella'}}, required: ['tipo', 'titulo', 'descripcion']}},
  {name: 'mis_notas', description: 'Las notas de Agustín (etiqueta de-agustin): número, título, si están abiertas o hechas y el último comentario de los desarrolladores.', input_schema: {type: 'object', properties: {abiertas: {type: 'boolean', description: 'solo las abiertas'}}}},
];
const EN_VUELO = APP_TOOLS.filter(t => ['acciones_menu', 'hacer', 'ver_ventana', 'tocar', 'depositos_simulador'].includes(t.name));      // las que también tiene cuando lleva el avión
const tools = () => [...APP_TOOLS, ...(donde() === 'sim' ? [PILOTAR] : []), ...(CV().angel?.TOOLS || []), ...(token() ? DEV_TOOLS : [])];
let hizo = false, coge = '';
// lo que acaba un vuelo no lo pulsa la IA: le deja el botón al piloto
function confirma(a, hace = () => CV().modos.hazAccion(a.menu, a.nombre)) {
  if (!el) { crea(); saluda(); } const d = linea(`<b>¿${esc(a.nombre)}?</b><div class="asbtns"><button type="button" class="btn small" title="${esc(a.nombre)}">Sí</button><button type="button" class="btn small ghost" title="Dejarlo como está">No</button></div>`, 'tarj'), [si, no] = d.querySelectorAll('button');
  si.onclick = () => { d.remove(); hace(); }; no.onclick = () => d.remove(); return {sin_hacer: 'Le he puesto el botón en la ventana de Maverick: lo pulsa él. Díselo en una frase.'};
}
async function prepara(a) {
  const A = CV().angel, P = CV().aipilot, R = CV().ruta, L = a.puntos, np = [], al = []; if (!Array.isArray(L) || L.length < 2 || L.length > 12) return {error: 'Da entre 2 y 12 puntos, con la salida.'};
  const alt = v => Number.isFinite(+v) && +v >= 500 && +v <= 19500 ? Math.round(+v / 100) * 100 : null, base = a.altitud_ft == null ? R.con('rec', () => R.alt()) : alt(a.altitud_ft); if (base == null) return {error: 'Altitud: de 500 a 19.500 ft.'};
  for (const [i, p] of L.entries()) {
    let q = null;
    if (p.aqui) { const e = CV().simEstado?.() || CV().vueloEstado?.(); if (i || !e) return {error: i ? '«aqui» solo vale para el primer punto.' : 'Ahora mismo no hay avión: da la salida.'}; q = e.suelo && CV().campoCerca?.(e, 2) || {lat: e.lat, lon: e.lon}; }
    else if (p.busca) { const f = await A.herramienta('aerodromo', {busca: String(p.busca)}); q = f?.id != null ? CV().byId[f.id] : null; if (!q) return {error: `Punto ${i + 1}: ${f?.error || 'no lo encuentro'}`}; }
    else if (Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) < 85 && Math.abs(p.lon) <= 180) q = {lat: p.lat, lon: p.lon};
    if (!q) return {error: `Punto ${i + 1}: da «busca» o «lat» y «lon».`}; const u = np.at(-1); if (u && CV().km(u, q) < 1) return {error: `El punto ${i + 1} es el mismo que el anterior.`};
    const h = p.altitud_ft == null ? base : alt(p.altitud_ft); if (h == null) return {error: `Punto ${i + 1}: altitud de 500 a 19.500 ft.`}; np.push(q); if (i) al.push(h);
  }
  const mira = (n, h) => P.comprueba(n, i => h[i], {papel: true}); let pts = np, alts = al, r = await mira(pts, alts), nota = '';
  if (r.peligros.length) {
    const pq = r.peligros.map(p => p.t).join(' ');
    const x = await P.busca(np, al, np[0].elev != null ? {suelo: true} : {suelo: false, alt: al[0]});
    if (x.np) { let r2 = null; for (let v = 0; v < 4; v++) { r2 = await mira(x.np, x.al); if (!r2.peligros.some(p => p.k === 'relieve')) break; x.al = x.al.map(h => h + 200); }
      if (!r2.peligros.length) { pts = x.np; alts = x.al; r = r2; nota = `Tal como la pedía no se podía (${pq}). La app la ha cambiado: ${pts.length > np.length ? `${pts.length - 1} tramos, ` : ''}${Math.min(...alts) === Math.max(...alts) ? `a ${alts[0]} ft` : `entre ${Math.min(...alts)} y ${Math.max(...alts)} ft`}.`; } else nota = 'He buscado otro camino y tampoco pasa la comprobación.'; }
    else nota = `No he encontrado otro camino: ${x.error}`;
  }
  const mal = r.peligros.map(p => p.t);
  if (!R.prepara(pts, alts)) return {error: 'El piloto no ha querido perder la ruta preparada que tenía sin guardar. No se ha puesto nada.'};
  hizo = true; const n = R.con('rec', () => R.nombre()); CV().log?.('ruta', `Maverick deja como preparada ${n}`);
  { const d = linea(`<b>${esc(n)}</b><p>${r.nm} NM · ${r.min} min · preparada</p><div class="asbtns"><button type="button" class="btn small" title="Ver la ruta, cambiarla o activarla">Ver la ruta</button></div>`, 'tarj'); if (d) d.querySelector('button').onclick = () => CV().rutaSim.abre(); }
  return {en_la_recamara: n, nm: r.nm, min: r.min, ...(nota ? {nota} : {}), avisos: r.avisos, ...(mal.length ? {NO_ES_VOLABLE_ASI: mal} : {}), siguiente: 'La activa él con «Ver la ruta» o ⇄.'};
}
async function herramienta(nombre, a = {}) {
  const M = CV().modos;
  if (nombre === 'acciones_menu') return {modo: M.modo, acciones: M.acciones()};
  if (nombre === 'preparar_ruta') return prepara(a);
  if (nombre === 'caja_negra') return CV().caja.paraIA(+a.cual || 1);
  if (nombre === 'pilotar') { if (donde() !== 'sim') return {error: 'Solo puedes llevar el avión en el simulador.'}; coge = String(a.mision || '').trim(); return coge ? {ok: 'Tuyo el avión en cuanto acabes esta respuesta. No escribas nada más.'} : {error: 'Di la misión.'}; }
  if (nombre === 'hacer') { if (M.acciones().find(x => x.menu === a.menu && x.nombre === a.nombre)?.acaba) return confirma(a); hizo = true; return M.hazAccion(a.menu, a.nombre, a.valor); }
  if (nombre === 'ver_ventana') return CV().manos.lee(a);
  if (nombre === 'tocar') { hizo = true; return CV().manos.toca(a, (t, hace) => confirma({nombre: t}, hace)); }
  if (nombre === 'depositos_simulador') { const r = CV().simMotor.pon(a.litros ?? 1e4); hizo = true; CV().log?.('manos', `depósitos: ${r.litros} L`); return {litros: r.litros, caben: r.caben, ...(a.litros > r.caben ? {nota: `No caben ${a.litros}: se ha llenado.`} : {}), cuando: r.enMarcha ? 'ya están' : 'el simulador no está en marcha: es con lo que empezará'}; }
  if (nombre === 'cambiar_modo') { const m = {mapa: 'mapa', simulador: 'sim', vuelo: 'vuelo'}[a.modo]; if (!m) return {error: 'modo desconocido'}; hizo = true; M.ir(m); await new Promise(r => setTimeout(r, 900)); return {modo_ahora: M.modo, nota: M.modo === m ? 'hecho' : 'la app le ha preguntado al usuario antes de cambiar'}; }
  if (nombre === 'abrir_campo') { const f = await CV().angel.herramienta('aerodromo', {busca: a.busca}); if (f.error) return f; hizo = true; CV().muestraCampo(f.id); return {abierto: f.nombre, oaci: f.oaci}; }
  if (nombre === 'crear_ruta') { hizo = true; M.crearRuta(); return {hecho: 'modo de crear ruta: el usuario toca los puntos en el mapa'}; }
  if (nombre === 'estado_app') return contexto();
  if (CV().angel?.TOOLS?.some(t => t.name === nombre)) return CV().angel.herramienta(nombre, a);
  if (!token()) return {error: 'herramienta desconocida'};
  if (nombre === 'buscar_notas') {
    if (!navigator.onLine) return {error: 'sin conexión: no se puede buscar ahora'};
    const r = await gh(`https://api.github.com/search/issues?per_page=8&q=${encodeURIComponent(`repo:${REPO} is:issue ${a.texto}`)}`);
    return r.items.map(i => ({numero: i.number, titulo: i.title, estado: i.state === 'open' ? 'abierta' : 'hecha o cerrada', fecha: hora(i.created_at)}));
  }
  if (nombre === 'mis_notas') {
    if (!navigator.onLine) return {error: 'sin conexión'};
    const r = await gh(`/issues?labels=${ETQ}&state=${a.abiertas ? 'open' : 'all'}&per_page=15`);
    return Promise.all(r.map(async i => {
      let ult = null; if (i.comments) { const c = await gh(`/issues/${i.number}/comments?per_page=100`); const u = c.at(-1); ult = u ? {fecha: hora(u.created_at), texto: u.body.slice(0, 500)} : null; }
      return {numero: i.number, titulo: i.title, estado: i.state === 'open' ? 'abierta' : 'hecha o cerrada', ultimo_comentario: ult};
    }));
  }
  if (nombre === 'proponer_nota') { tarjeta(a); return {ok: 'Nota enseñada a Agustín con su botón de enviar; ahora espera a que la envíe o te pida cambios.'}; }
  return {error: 'herramienta desconocida'};
}
// soloVuelve: la respuesta la enseña quien pregunta (consulta.js), sin cartel. Devuelve {texto} o {error}
async function dile(t, voz, soloVuelve) {
  const A = CV().angel, P = CV().aipilot; if (!el) { crea(); saluda(); }
  hilo.push({q: 'tu', t}); linea(esc(t).replace(/\n/g, '<br>'), 'tu');
  if (window.Conexion.estado !== 'lista') { linea(`Para contestarte me hace falta la IA.${token() ? ' La nota la puedes escribir tú, aquí debajo.' : ''}`, 'mal'); if (token()) $('.asmano', el).open = true; return void window.Conexion.vale(); }
  if (P?.on) return P.empieza(t, voz);      // (lleva el avión: contesta desde ahí)
  if (enCurso) { linea('Espera, que acabo lo anterior.', 'mal'); return {error: 'Espera, que acabo lo anterior.'}; }
  if (conv.length > 40) conv = [];      // (una charla larga se paga entera cada vez)
  enCurso = true; hizo = false; coge = ''; const n0 = conv.length, d = linea('<i>Pensando…</i>', 'yo');
  try {
    const sit = await A.situacion(), nuevo = !n0, vol = escrito(hilo.slice(nuevo ? 0 : visto, -1).filter(x => nuevo || x.vuelo).slice(-14)); visto = hilo.length;
    conv.push({role: 'user', content: [{type: 'text', text: `<situacion>${JSON.stringify(sit)}</situacion>${nuevo || token() ? `\nLa app ahora mismo:\n${ctxTxt(contexto())}` : ''}${nuevo && token() && errores().length ? `\nÚltimos errores:\n${errores(8).join('\n')}` : ''}${vol ? `\nHablado antes:\n${vol}` : ''}`}, {type: 'text', text: t}]});
    let txt = '';
    const r = await A.llama(conv, {system: SISTEMA(), tools: tools(), ejecuta: herramienta, maxVueltas: 18, effort: 'low', onTexto: x => { txt += x; d.innerHTML = esc(txt).replace(/\n/g, '<br>'); }});
    if (coge) { d.remove(); const m = coge; hilo.at(-1).vuelo = true; P.empieza(m, voz); coge = ''; if (P.on && innerWidth < 700 && !el.classList.contains('min')) $('.tmin', el).click(); return; }
    const fin = (r?.texto || txt || '').replace(/[*_#`]/g, '').trim(); if (fin) { d.innerHTML = esc(fin).replace(/\n/g, '<br>'); $('.aslog', el).append(d); $('.aslog', el).scrollTop = 1e6; hilo.push({q: 'mav', t: fin}); visto = hilo.length; } else d.remove();
    if (fin && localStorage.getItem('pistalibre-ia-voz') !== '0' && (voz || donde() === 'vuelo')) CV().voz?.di(fin.slice(0, 900), {tipo: 'maverick'});
    // en el teléfono, si ha hecho algo, se recoge para que se vea lo hecho (la respuesta queda dentro); y con la ventana cerrada, lo dice el cartel
    const ve = !el.hidden && !el.classList.contains('min'); if (hizo && innerWidth < 700 && ve && !CV().simwin?.real) $('.tmin', el).click(); if (!soloVuelve && fin && (hizo && innerWidth < 700 || !ve)) CV().toast?.(`Maverick: ${fin.slice(0, 220)}`, 7000);
    return {texto: fin || 'Hecho.'};
  } catch (e) { conv.length = n0; d.innerHTML = `No he podido pensarlo: ${esc(A.errorTxt?.(e) || e.message)}${token() ? ' La nota la puedes escribir tú, aquí debajo.' : ''}`; d.className = 'asmsg mal'; if (el.hidden && !soloVuelve) CV().toast?.('Maverick: no he podido contestarte. Está en su ventana.', 5000); return {error: `No he podido preguntárselo: ${A.errorTxt?.(e) || e.message}`}; }
  finally { enCurso = false; }
}
function tarjeta(n) {
  const d = linea('', 'tarj');
  d.innerHTML = `<b>${n.tipo === 'fallo' ? '🐞 Fallo' : '✨ Deseo'}${n.anadir_a ? ` · se añade a la nota #${n.anadir_a}` : ''}</b><h4>${esc(n.titulo)}</h4>${n.donde ? `<p><small>${esc(n.donde)}</small></p>` : ''}<p>${esc(n.descripcion).replace(/\n/g, '<br>')}</p>${n.pasos ? `<p><small>${esc(n.pasos).replace(/\n/g, '<br>')}</small></p>` : ''}
    <div class="asbtns"><button type="button" class="btn small" title="Mandar esta nota a los desarrolladores">Enviar a los desarrolladores</button><button type="button" class="btn small ghost" title="Decirle a Maverick qué hay que cambiar">Cambiar algo</button></div>`;
  const [ok, cam] = d.querySelectorAll('button');
  ok.onclick = async () => { ok.disabled = cam.disabled = true; if (!await envia(n)) ok.disabled = cam.disabled = false; };
  cam.onclick = () => { $('.asform textarea', el).focus(); $('.asform textarea', el).placeholder = '¿Qué cambio en la nota?'; };
}
async function envia(n) {
  if (!token()) { linea('Falta la llave de GitHub de este aparato: ponla en ⚙.', 'mal'); pestana('cfg'); return false; }
  const c = contexto(), nota = {...n, body: cuerpo(n, c, n.tipo === 'fallo' ? errores() : [], n.tipo === 'fallo' ? CV().registro.ultimas(150) : '')};
  try { const r = await manda(nota); linea(`✅ ${r.comentario ? `Añadido a la nota <a href="${r.url}" target="_blank" rel="noopener" title="Ver la nota en GitHub">#${r.num}</a>` : `Nota <a href="${r.url}" target="_blank" rel="noopener" title="Ver la nota en GitHub">#${r.num}</a> enviada`}: la leerán las dos sesiones de desarrollo. Su respuesta la verás en «Mis notas».`, 'ok'); conv = []; return true; }
  catch (e) {
    if (sinRed(e)) { const q = cola(); q.push(nota); ponCola(q); pintaCola(); linea('📮 Sin conexión: la nota se queda guardada en este aparato y sale sola en cuanto vuelva la red.', 'ok'); conv = []; return true; }
    linea(`❌ No se ha enviado: ${esc(e.message)}`, 'mal'); return false;
  }
}
async function dicta() {
  if (!CV().oido?.hay?.()) return CV().toast('🎤 Aquí no hay dictado por voz: usa Chrome o la app de Android, o escríbelo.');
  const b = $('.asmic', el); b.classList.add('on'); CV().voz?.escucha(true);
  try { const t = await CV().oido('es-ES', 'Dile algo a Maverick'); if (t) dile(t, true); }
  catch (e) { const m = String(e?.message || e || ''); if (!/cancel/i.test(m)) CV().toast(`🎤 ${m || 'El dictado no funcionó.'}`); }
  finally { b.classList.remove('on'); CV().voz?.escucha(false); }
}
async function misNotas() {
  const M = $('.asmis', el);
  if (!token()) { M.innerHTML = '<p>Falta la llave de GitHub: ponla en ⚙.</p>'; return; }
  M.innerHTML = '<p><i>Cargando…</i></p>';
  try {
    const r = await gh(`/issues?labels=${ETQ}&state=all&per_page=30`);
    if (!r.length) { M.innerHTML = '<p>Todavía no has enviado ninguna nota.</p>'; return; }
    M.innerHTML = r.map(i => `<details data-n="${i.number}"><summary title="Ver lo que han contestado"><span class="asst ${i.state}">${i.state === 'open' ? 'abierta' : 'hecha'}</span> #${i.number} ${esc(i.title)}${i.comments ? ` · 💬 ${i.comments}` : ''}</summary><div class="ascom"></div></details>`).join('');
    for (const d of M.querySelectorAll('details')) d.addEventListener('toggle', async () => {
      const c = $('.ascom', d); if (!d.open || c.dataset.ok) return; c.innerHTML = '<i>Cargando…</i>';
      try { const cs = await gh(`/issues/${d.dataset.n}/comments?per_page=100`); c.dataset.ok = 1; c.innerHTML = cs.length ? cs.map(x => `<p><small>${hora(x.created_at)}</small><br>${esc(x.body).replace(/\n/g, '<br>')}</p>`).join('') : '<p>Sin respuesta todavía.</p>'; }
      catch (e) { c.textContent = e.message; }
    });
  } catch (e) { M.innerHTML = `<p class="mal">${esc(sinRed(e) ? 'Sin conexión: tus notas se ven cuando vuelva la red.' : e.message)}</p>`; }
}
function abre(p) {
  if (!p && !token() && !window.Conexion.vale(() => abre())) return;      // (con la llave de desarrollador se abre igual: las notas se pueden escribir sin IA)
  if (!el) crea();
  el.hidden = false; el.classList.remove('min', 'oculto');   // (al entrar en el simulador se ocultan las ventanas del mapa)
  if (!$('.aslog', el).children.length) saluda();
  pestana(p || 'nota'); pintaCola(); vaciaCola();
}
CV().asistente = {abre, dile, deVuelo, herramienta, APP_TOOLS, EN_VUELO, get antes() { return escrito(hilo.filter(x => !x.vuelo).slice(-10)); }, get dev() { return !!token(); }, contexto, get errores() { return errores(); }};
// se entra la primera vez con …/#desarrollador (así la ventana no la ve quien no tiene llave)
const porEnlace = (t = 1500) => { if (/^#desarrollador$/i.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => abre('cfg'), t); } };
porEnlace(); addEventListener('hashchange', () => porEnlace(0));
setTimeout(vaciaCola, 5000);
}
