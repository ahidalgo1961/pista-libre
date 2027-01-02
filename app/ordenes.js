{
// El lenguaje de órdenes (#116): lo que se hace con el dedo, escrito en una línea. Aquí está quien las entiende y las ejecuta; las órdenes de cada zona van en su archivo
// (las rutas, en ordenesruta.js). Hay un solo catálogo y cuatro entradas: el dedo, lo escrito (ordenwin.js), Maverick (asistente.js) y Claude (puentemcp.js).
// Cada orden es la ficha de una herramienta de MCP, con algo más:
//   id          el nombre interno, con punto y sin eñes: 'ruta.anadir'
//   formas      cómo se escribe: 'ruta insertar {punto:puesto} {sitio:sitio}'. Lo que va entre llaves es un dato y su tipo (TIPOS)
//   titulo, hace_que   para el piloto y para la IA
//   datos       el JSON Schema de sus datos; pide: los que no pueden faltar
//   mira        true si solo consulta
//   vale()      por qué no se puede ahora, o nada si se puede
//   confirma(a) la pregunta que tiene que contestar el piloto, o nada si no hace falta
//   hace(a, c)  la hace. Devuelve la frase que se lee en voz alta, o {dice, datos}. Si no puede: throw new Mal('por qué')
// - Lo que confirma, lo confirma una persona: con el dedo o el ratón en el cartel. Ni un script, ni Maverick, ni Claude pueden pulsarlo (isTrusted, y manos.js no lo ve).
// - Un script solo lleva órdenes del catálogo: aquí no se ejecuta código.
const CV = () => window.CV, limpio = t => String(t ?? '').replace(/\s+/g, ' ').trim(), sin = t => limpio(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
class Mal extends Error {}
const C = new Map(), LARGO = 200, ESPERA = 60e3;

// ---------- leer una línea ----------
// trozos: «"Vuelta a Toledo"» es uno solo; lo que va detrás de # es un comentario
function trozos(t) {
  const L = [], rx = /"([^"]*)"|«([^»]*)»|“([^”]*)”|#.*$|([^\s"«“]+)/g; let m;
  while ((m = rx.exec(t))) { if (m[0][0] === '#') break; const q = m[1] ?? m[2] ?? m[3]; L.push(q != null ? {t: q, q: true} : {t: m[4]}); }
  const impar = (t.replace(/#.*$/, '').match(/"/g) || []).length % 2; if (impar) throw new Mal('Faltan unas comillas por cerrar.');
  return L;
}
// 4.500 es cuatro mil quinientos; 40,95 y 40.95, cuarenta con noventa y cinco
const numero = t => { const s = String(t).trim(); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return +s.replace(/\./g, '').replace(',', '.'); return /^-?\d+([.,]\d+)?$/.test(s) ? +s.replace(',', '.') : NaN; };
const coord = t => /^-?\d{1,3}([.,]\d+)?$/.test(t) ? +t.replace(',', '.') : NaN;
// cada tipo lee de los trozos que quedan: [valor, cuántos gasta], o null si no es eso
const TIPOS = {
  numero: L => { const v = L[0] && !L[0].q ? numero(L[0].t) : NaN; return Number.isFinite(v) ? [v, 1] : null; },
  puesto: L => L[0] && (/^\d+$/.test(L[0].t) ? [+L[0].t, 1] : /^[uú]ltimo$/i.test(L[0].t) ? ['ultimo', 1] : null),
  hora: L => L[0] && (/^([01]?\d|2[0-3])[:.]\d\d$/.test(L[0].t) ? [L[0].t.replace('.', ':').padStart(5, '0'), 1] : null),
  texto: L => L.length ? L[0].q ? [L[0].t, 1] : [L.map(x => x.t).join(' '), L.length] : null,
  // un sitio: OACI, «nombre entre comillas», aqui, o dos coordenadas
  sitio: L => { const a = L[0]; if (!a) return null; if (a.q) return [a.t, 1]; const x = coord(a.t.replace(/,$/, '')), y = L[1] && !L[1].q ? coord(L[1].t) : NaN; if (Number.isFinite(x)) return Number.isFinite(y) ? [`${x}, ${y}`, 2] : null; return [/^aqu[ií]$/i.test(a.t) ? 'aqui' : a.t, 1]; },
  sitios: L => { const R = []; let i = 0; while (i < L.length) { const s = TIPOS.sitio(L.slice(i)); if (!s) return null; R.push(s[0]); i += s[1]; } return R.length ? [R, i] : null; },
  palabras: L => L.length ? [L.map(x => sin(x.t)), L.length] : null
};
const piezas = f => f.split(' ').map(p => { const m = p.match(/^\{(\w+):([\w|-]+)\}$/); return m ? {k: m[1], tipo: m[2]} : {lit: p}; });
// casa una forma con los trozos: {a: datos, n: cuántas palabras fijas coinciden, mal: en qué se ha parado}
function casa(F, L) {
  const a = {}; let i = 0, n = 0;
  for (const [j, p] of F.entries()) {
    const x = L[i]; if (p.lit) { if (!x || x.q || sin(x.t) !== sin(p.lit)) return {n, falta: true}; i++; n++; continue; }
    if (!TIPOS[p.tipo]) { const v = x && !x.q && p.tipo.split('|').find(o => sin(o) === sin(x.t)); if (!v) return {n, falta: true}; a[p.k] = sin(v); i++; n += .5; continue; }
    // (un sitio sin comillas y con varias palabras, si es lo último: «ruta añadir la juliana»)
    let r = TIPOS[p.tipo](L.slice(i)); if (r && p.tipo === 'sitio' && j === F.length - 1 && i + r[1] < L.length && L.slice(i).every(q => !q.q) && !/\d/.test(L[i].t)) r = [L.slice(i).map(q => q.t).join(' '), L.length - i];
    if (!r) return {n, falta: true}; a[p.k] = r[0]; i += r[1];
  }
  return i < L.length ? {n, sobra: L.slice(i).map(x => x.t).join(' ')} : {n, a};
}
const comoSe = f => f.replace(/\{(\w+):([^}]+)\}/g, (_, k, t) => !TIPOS[t] ? t : t === 'texto' ? `"${k}"` : `‹${k}›`);      // (de una lista, las opciones: crucero|subida|bajada)
/** De una línea a {id, a}. Lanza Mal si no se entiende, y dice cómo se escribe. */
function lee(linea) {
  const L = trozos(linea); if (!L.length) return null; let mejor = null;
  // «ruta preparada altitud ?»: lo mismo, de esa. El signo de preguntar puede ir pegado
  const u = L.at(-1); let pre = false; if (!u.q && /\?$/.test(u.t)) { pre = true; u.t = u.t.replace(/^¿|\?$/g, ''); if (!u.t) L.pop(); }
  let cual = null; if (pre && L[0] && sin(L[0].t) === 'ruta' && /^(preparada|activa)$/.test(sin(L[1]?.t))) cual = sin(L.splice(1, 1)[0].t); if (pre) L.push({t: '?'});
  for (const o of C.values()) for (const f of o.formas) { const r = casa((o._f ??= {})[f] ??= piezas(f), L); if (r.a && (!mejor?.a || r.n > mejor.n)) mejor = {...r, o}; else if (!mejor?.a && (!mejor || r.n > mejor.n)) mejor = {...r, o, f}; }
  if (mejor?.a) return {id: mejor.o.id, a: {...mejor.a, ...(cual ? {cual} : {})}};
  if (!mejor || mejor.n < 1) throw new Mal(`No conozco la orden «${limpio(linea).slice(0, 60)}».`);
  const n = Math.floor(mejor.n), pal = L.slice(0, n).map(x => sin(x.t)).join(' '), S = [...new Set([...C.values()].flatMap(o => o.formas).filter(f => sin(f).startsWith(pal)))].slice(0, 4);
  throw new Mal(mejor.sobra ? `Sobra «${mejor.sobra}». Se escribe: ${comoSe(mejor.f)}` : `No la entiendo entera. Se escribe: ${S.map(comoSe).join(' · ')}`);
}

// ---------- mirar los datos antes de hacerla ----------
function valida(o, a, c) {
  const P = o.datos || {}, x = {}; for (const k of Object.keys(a || {})) if (a[k] != null) { if (!(k in P)) throw new Mal(`«${o.id}» no lleva «${k}»${Object.keys(P).length ? `. Lleva: ${Object.keys(P).join(', ')}` : ''}.`); x[k] = a[k]; }
  for (const k of o.pide || []) if (x[k] == null) throw new Mal(`Falta ${P[k].description || k}. Se escribe: ${comoSe(o.formas[0])}`);
  for (const [k, v] of Object.entries(x)) {
    const S = P[k], q = S.description || k;
    if (S.type === 'number' || S.type === 'integer') { const n = typeof v === 'number' ? v : numero(v); if (!Number.isFinite(n) || S.type === 'integer' && !Number.isInteger(n)) throw new Mal(`${q}: tiene que ser un número.`); if (S.minimum != null && n < S.minimum || S.maximum != null && n > S.maximum) throw new Mal(`${q}: de ${S.minimum.toLocaleString('es-ES')} a ${S.maximum.toLocaleString('es-ES', {useGrouping: 'always'})}.`); x[k] = n; }
    else if (Array.isArray(S.type)) { if (/^\d+$/.test(v)) x[k] = +v; else if (!Number.isInteger(v) && v !== 'ultimo') throw new Mal(`${q}: un número, o «ultimo».`); }
    else if (S.type === 'array') { if (!Array.isArray(v)) throw new Mal(`${q}: tiene que ser una lista.`); if (S.items?.enum) for (const e of v) if (!S.items.enum.includes(e)) throw new Mal(`${q}: «${e}» no vale. Puede ser ${S.items.enum.join(', ')}.`); }
    else if (S.enum && !S.enum.includes(v)) throw new Mal(`${q}: «${v}» no vale. Puede ser ${S.enum.join(', ')}.`);
    else if (S.type === 'string' && typeof v !== 'string' && c.quien !== 'dedo') throw new Mal(`${q}: tiene que ser un texto.`);
  }
  return x;
}

// ---------- el sí del piloto ----------
// Un cartel que no para el vuelo. Sin respuesta en un minuto es que no
let sig = 0;
function pideSi(t) {
  return new Promise(si => {
    const e = Object.assign(document.createElement('div'), {className: 'ordsi n-ambar'}); e.setAttribute('role', 'alertdialog'); e.setAttribute('aria-label', 'Confirmar una orden'); e.id = `ordsi${++sig}`;
    e.innerHTML = '<p></p><div><button type="button" class="btn small" data-si="1" title="Sí, que se haga">Sí</button><button type="button" class="btn small ghost" data-si="0" title="No hacerlo: todo queda como está">No</button></div>'; e.querySelector('p').textContent = t;
    const fin = v => { clearTimeout(tm); e.remove(); si(v); }, tm = setTimeout(() => fin(null), ESPERA);
    e.addEventListener('click', ev => { const b = ev.target.closest('[data-si]'); if (!b) return; if (!ev.isTrusted) return CV().log?.('orden', 'algo que no es el piloto ha querido confirmar: no vale', 1); fin(b.dataset.si === '1'); });
    (document.querySelector('dialog:modal') || document.body).append(e); CV().trafico?.hablar?.(t, 'copiloto', 1);
  });
}

// ---------- ejecutar ----------
const escrita = (o, a) => `${o.id}${Object.entries(a).filter(([k]) => !o.calla?.includes(k)).map(([k, v]) => ` ${k}=${typeof v === 'object' && !Array.isArray(v) ? v.icao || v.id || 'sitio' : Array.isArray(v) ? v.map(x => x?.icao || x?.id || (typeof x === 'object' ? 'sitio' : x)).join(',') : v}`).join('')}`;
const apunta = (o, a, c, r) => CV().log?.('orden', `[${c.quien}] ${escrita(o, a)} → ${r.ok ? o.mira ? 'contestada' : 'hecha' : r.dice}`.slice(0, 300), r.ok ? 0 : 1);
const bien = r => typeof r === 'string' ? {ok: true, dice: r} : {ok: true, ...r, dice: r?.dice || 'Hecho.'};
const mal = e => { if (!(e instanceof Mal)) { console.error('orden', e); CV().log?.('orden', `fallo: ${e?.message || e}`, 2); } return {ok: false, dice: e instanceof Mal ? e.message : `Ha fallado: ${e?.message || e}`}; };
/** Hace una orden por su nombre interno. Si no hay que esperar a nada, contesta al momento (el dedo lo necesita); si no, una promesa. Nunca lanza: {ok, dice, datos}. */
function haz(id, a = {}, c = {}) {
  c.quien ||= 'escrito'; const o = C.get(id); if (!o) return {ok: false, dice: `No hay ninguna orden «${id}».`}; let x;
  const acaba = r => { apunta(o, x || {}, c, r); if (r.ok && !o.mira) document.dispatchEvent(new CustomEvent('orden', {detail: {id, quien: c.quien}})); return r; };
  const ya = () => { const r = o.hace(x, c); return r?.then ? r.then(bien, mal).then(acaba) : acaba(bien(r)); };
  try {
    x = valida(o, a, c); const no = o.vale?.(x, c); if (no) throw new Mal(no);
    // (el dedo ya es el sí del piloto: lo que pregunta al tocar un botón, lo pregunta ese botón)
    const q = c.quien !== 'dedo' && o.confirma?.(x, c); if (!q) return ya();
    return pideSi(q).then(v => { if (!v) return acaba({ok: false, dice: v === null ? 'Nadie ha dicho que sí: no lo he hecho.' : 'Has dicho que no: no lo he hecho.'}); try { return ya(); } catch (e) { return acaba(mal(e)); } });
  } catch (e) { return acaba(mal(e)); }
}
/** Lo mismo, desde un botón o un gesto: sin confirmar otra vez, y si no se puede, lo dice un cartel. */
const dedo = (id, a, c) => { const r = haz(id, a, {...c, quien: 'dedo'}), f = x => { if (!x.ok) CV().toast(x.dice, 5000, {ojo: 'orden'}); return x; }; return r.then ? r.then(f) : f(r); };

/** El escuchador de un contenedor: un botón con data-ord="ruta invertir" hace esa orden. Devuelve true si el toque era para él. */
function clic(e) { const b = e.target.closest?.('[data-ord]'); if (!b || b.disabled) return false; const o = lee(b.dataset.ord); dedo(o.id, o.a); return true; }

// ---------- scripts ----------
const OP = {'<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '=': (a, b) => a === b};
// «si ruta.llegada.combustible < 15 avisar "…"»: el dato sale de una pregunta del catálogo
async function condicion(l, c) {
  const m = l.match(/^si\s+([\wáéíóúñ.]+)\s*(<=|>=|<|>|=)\s*(-?[\d.,]+)\s+(.+)$/i); if (!m) throw new Mal('No entiendo la condición. Se escribe: si ruta.llegada.combustible < 15 ‹orden›');
  const P = sin(m[1]).split('.'), k = P.pop(); let cual = null; if (/^(preparada|activa)$/.test(P[1])) cual = P.splice(1, 1)[0]; const o = C.get(`${P.join('.')}.ver`), n = numero(m[3]); if (!o) throw new Mal(`No sé de dónde sale «${m[1]}».`); if (!Number.isFinite(n)) throw new Mal(`«${m[3]}» no es un número.`);
  lee(m[4]); const r = await haz(o.id, cual ? {cual} : {}, c); if (!r.ok) throw new Mal(r.dice); const v = r.datos?.[k]; if (r.datos && !(k in r.datos)) throw new Mal(`«${P.join('.')}» no da «${k}». Da: ${Object.keys(r.datos).join(', ')}.`); if (typeof v !== 'number') throw new Mal(`No puedo mirar «${m[1]}»: ahora no consta.`);
  return OP[m[2]](v, n) ? m[4] : null;
}
let corriendo = false;
/** Un script: una orden por línea. Se para en la primera que falla, dice en cuál y deja la ruta preparada como estaba. */
async function guion(texto, c = {}) {
  c.quien ||= 'escrito'; const L = String(texto || '').split(/\r?\n/).map((t, i) => ({n: i + 1, t: t.trim()})).filter(x => x.t && x.t[0] !== '#'), R = []; if (!L.length) return {ok: false, dice: 'No hay ninguna orden escrita.', pasos: R};
  if (L.length > LARGO) return {ok: false, dice: `Son ${L.length} órdenes: caben ${LARGO}.`, pasos: R}; if (corriendo) return {ok: false, dice: 'Hay otras órdenes en marcha: espera a que acaben.', pasos: R};
  // (antes de empezar se leen todas: una mal escrita en la línea 9 no deja hechas las ocho primeras)
  for (const x of L) try { if (!/^si\s/i.test(x.t)) lee(x.t); } catch (e) { return {ok: false, linea: x.n, dice: `${L.length > 1 ? `Línea ${x.n}: ` : ''}${mal(e).dice}${L.length > 1 ? ' No he hecho ninguna.' : ''}`, pasos: R}; }
  corriendo = true; let foto = CV().ruta?.ord?.foto(); c.guion = L.length > 1;
  try {
    for (const x of L) {
      let t = x.t, r; try { if (/^si\s/i.test(t)) t = await condicion(t, c); r = t == null ? {ok: true, dice: 'No se cumple: sigo.'} : await (q => haz(q.id, q.a, c))(lee(t)); } catch (e) { r = mal(e); }
      R.push({linea: x.n, orden: x.t, ...r}); if (r.ok) { if (r.cambio) foto = CV().ruta.ord.foto(); continue; }      // (r.cambio: se ha activado otra ruta. De ahí no se vuelve)
      const vuelve = c.guion && foto && CV().ruta.ord.pon(foto); return {ok: false, linea: x.n, dice: `${c.guion ? `Parado en la línea ${x.n}: ` : ''}${r.dice}${vuelve ? ' La ruta preparada vuelve a como estaba.' : ''}`, pasos: R};
    }
    return {ok: true, dice: R.at(-1).dice, pasos: R};
  } finally { corriendo = false; }
}

// ---------- el catálogo, para quien pregunta ----------
const ficha = o => ({name: o.id, title: o.titulo, description: o.hace_que, inputSchema: {type: 'object', properties: o.datos || {}, required: o.pide || [], additionalProperties: false}, annotations: {readOnlyHint: !!o.mira, destructiveHint: !!o.confirma, openWorldHint: false}});
/** Las que lleven esas palabras (todas, si no se dicen): cómo se escriben y qué hacen. */
function busca(t = '') {
  const P = sin(t).replace(/[¿?]/g, '').split(' ').filter(w => w.length > 2).map(w => w.replace(/(es|s|r)$/, '')), L = [...C.values()].map(o => { const q = sin(`${o.id} ${o.formas.join(' ')} ${o.titulo} ${o.hace_que} ${o.tambien || ''}`); return {o, n: P.filter(w => q.includes(w)).length}; }).filter(x => !P.length || x.n).sort((a, b) => b.n - a.n).slice(0, P.length ? 14 : 99);
  return L.map(({o}) => ({orden: o.formas.map(comoSe).join('  ·  '), que_hace: o.hace_que, ...(o.confirma ? {confirma: 'puede pedirle el sí al piloto'} : {}), ...(o.vale?.({}, {quien: 'escrito'}) ? {ahora_no: o.vale({}, {quien: 'escrito'})} : {})}));
}
const alta = L => { for (const o of L) { if (C.has(o.id)) throw new Error(`orden repetida: ${o.id}`); C.set(o.id, o); } };
alta([{id: 'avisar', formas: ['avisar {texto:texto}'], titulo: 'Avisar', hace_que: 'Enseña un aviso y lo dice en voz alta. Sirve para los scripts.', datos: {texto: {type: 'string', description: 'Lo que dice el aviso'}}, pide: ['texto'], calla: ['texto'], hace: ({texto}) => { CV().toast(texto, 8000, {ojo: 'aviso'}); CV().trafico?.hablar?.(texto, 'copiloto', 1); return texto; }}]);
CV().ordenes = {alta, haz, dedo, clic, guion, lee, busca, Mal, fichas: () => [...C.values()].map(ficha), hay: id => C.has(id), comoSe: id => C.get(id)?.formas.map(comoSe)};
}
