{
// «Ruta óptima»: de un campo a otro, por dónde y a qué altitud, con el viento previsto, el relieve, los espacios aéreos, las nubes y el combustible. Lo calcula el motor de
// motor-ruta/ (copiado en app/motor/ con scripts/copia_motor.py), en un Web Worker para que el mapa no se pare. Aquí está lo que ve el piloto: los datos de su avión, lo
// que pide, y el resultado, que solo entra en la ruta si él lo dice.
//  · «Mi avión» lo rellena el piloto: no se da por bueno ningún dato que no haya puesto. Las fichas del simulador solo sirven para copiarlas y corregirlas.
//  · Las zonas D se dan por activas. De serie se rodean si se puede y, si cruza alguna, se avisa (lo decidió Agustín, 24/12/2026); el piloto puede pedir que no cruce ninguna.
//  · Qué espacios se pueden cruzar lo dice el piloto, por grupos (Agustín, 25/12/2026). De serie, lo controlado se evita: es lo prudente, y en un ULM lo normal.
//  · El motor se queda solo con la mejor de lo que se le pide. Con el resultado a la vista se calculan otras (por debajo de lo controlado, cruzándolo, por el otro lado…) y se
//    comparan: lo pidió Agustín el 25/12/2026, al ver que una ruta rodeaba el CTA de León sin decir si había probado por debajo.
//  · Si no llega con el combustible, se ofrece buscar dónde parar a repostar.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), KA = 'pistalibre-mi-avion', KO = 'pistalibre-ruta-optima', FT = 3.28084;
const lee = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ }, log = (t, n = 0) => CV().log('ruta-optima', t, n);
const nf = (v, d = 0) => (+v).toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'}), dur = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
const hm = t => new Date(t).toLocaleTimeString('es-ES', {timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit'}), sin = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// ---------- mi avión ----------
// [clave, qué es, unidad, mínimo, máximo, ayuda, opcional]. «v»: velocidad, en la unidad elegida en la app; por dentro, nudos
// los datos del avión y el paso del resultado a una ruta los comparte con el MCP: motor-ruta/src/puente.js
let CAMPOS = [], PU = null, AL = null; const puente = Promise.all([import('./motor/src/puente.js'), import('./motor/src/alternativas.js')]).then(([m, a]) => { PU = m; AL = a; CAMPOS = m.CAMPOS_AVION; return m; }); puente.catch(e => log(`puente: ${e.message}`, 2));
const COMB = [['', 'Sin decir'], ['gas', 'UL91, MOGAS o 100LL, la que haya'], ['ul91', 'UL91'], ['avgas', '100LL'], ['mogas', 'Gasolina (MOGAS)'], ['jet', 'JET A-1']];
let av = lee(KA); const faltan = () => CAMPOS.filter(c => !c[6] && !(av[c[0]] > 0)), U = () => CV().uv;
const ver = (c, v) => v == null ? '' : String(c[2] === 'v' ? U().v(v) : v).replace('.', ','), uni = c => c[2] === 'v' ? U().u : c[2];
// de la ficha del simulador: lo que dice el manual. El combustible utilizable no viene (solo la capacidad) y se deja sin poner
function deFicha(f) {
  const T = f.rpm.tabla, i = Math.max(1, T.findIndex(x => x[0] >= f.crucero)), [a, b] = [T[i - 1], T[i]], k = (f.crucero - a[0]) / (b[0] - a[0]), lh = Math.round((a[2] + (b[2] - a[2]) * k) * 10) / 10;
  return {nombre: f.corto, crucero: f.crucero, lh, skt: f.vy, sfpm: Math.round((f.sub[0] - f.sub[1]) / 10) * 10, slh: T.at(-1)[2], fineza: f.fineza, ficha: f.nombre, cap: f.combustible};
}
const paraMotor = () => PU.avionMotor(av);

// ---------- el cálculo ----------
let W = null, idC = 0, t0 = 0, tic = 0;
function para() { W?.terminate(); W = null; clearInterval(tic); }
function calcula(entrada, escalas = false, comparar = null, cada = null) {
  return new Promise((si, no) => {
    // (un trabajador nuevo solo si no lo hay: guarda el relieve y el viento ya descargados)
    try { W ||= new Worker('motor/navegador/worker.js', {type: 'module'}); } catch (e) { return no(new Error('Este navegador no puede calcular la ruta. Usa Chrome o la app de Android.')); }
    const id = ++idC; W.onerror = e => { e.preventDefault?.(); para(); no(new Error(e.message ? `El cálculo ha fallado: ${e.message}` : 'No se ha podido cargar el motor de rutas. ¿Hay conexión?')); };
    W.onmessage = ({data}) => { if (data.id !== id) return; if (data.opcion) return cada?.(data.opcion); if (data.progreso) { const p = dlg?.querySelector('.rohace'); if (p) p.textContent = String(data.progreso).replace(/^etapa (.+?) \(.*$/, 'Probando $1').replace(/^(\d+) campos con combustible.*$/, '$1 campos donde podrías repostar'); return; } if (!comparar) clearInterval(tic); data.error ? no(new Error(data.error)) : si(data.salida); }; W.postMessage({id, entrada, escalas, siempre: true, comparar, base: '../../data/'});
  });
}
// lo que dice el motor, en palabras de piloto
const claro = e => { const t = String(e?.message || e); return /Failed to fetch|NetworkError|Load failed/i.test(t) ? 'No hay conexión, o no contesta el servidor del relieve o del viento. La ruta óptima necesita internet.' : t.replace(/ Si tienes permiso o sabes que no está activo, ábrelo en restricciones\.espacios\.abrir\./, '').replace(/\s*Puedes abrir un espacio en restricciones\.espacios\.abrir o bajar el margen sobre el terreno\./, '').replace(/\brestricciones(\.\w+)+/g, 'las opciones').replace(/(\d)(?=(\d{3})+(?!\d) ft)/g, '$1.').replace(/\b(\d\d):(\d\d) UTC/g, (_, h, m) => hm(new Date(sale).setUTCHours(+h, +m, 0, 0))); };

// ---------- de los tramos del motor a los puntos de la ruta ----------
// Los giros; y, donde cambia de altitud, el sitio en el que empieza a subir o acaba de bajar: la app sube al principio de cada tramo y baja al final, así que cada tramo queda
// a su nivel y no se cuela por encima de un techo ni por debajo de un suelo que el motor había respetado
const aRuta = r => PU.aRuta(r);
const tramosDe = r => r.etapas ? r.etapas.flatMap(e => e.tramos) : r.tramos, todos = (r, k) => [...new Set((r.etapas || [r]).flatMap(e => e[k] || []))];

// ---------- las opciones comparadas ----------
let opc = null, mini = null;      // opc: {L: [{k, cumple, r, rel, igual, t, c}], sel, hace, err}; mini: el mapa pequeño con todas
// los colores de las opciones, sin los cuatro reservados: naranja y azul de las rutas, magenta de la maniobra y gris de la traza (ESTILO.md, 2.3 y 2.4; #82)
const COL = ['#7c3aed', '#15803d', '#0891b2', '#a16207', '#111827', '#65a30d'], letra = i => 'ABCDEFGH'[i];
const TIT = {pedida: o => o.r.exige?.length ? 'La que más se acerca a lo que has pedido' : 'La que has pedido', debajo: () => 'Por debajo de lo controlado, con menos margen', cruza: () => 'Cruzando lo controlado, con autorización', sin_controlado: o => o.r.ok && o.rel.bajo.length ? 'Por debajo de lo controlado' : 'Rodeando lo controlado', lado: () => 'Rodeando por el otro lado', sin_d: () => 'Sin cruzar zonas peligrosas', alta: () => 'Más alta', izq: () => 'Abriéndose por la izquierda', dcha: () => 'Abriéndose por la derecha', litros: () => 'Como la pedida, gastando menos', tiempo: () => 'Como la pedida, llegando antes'};
// las que se enseñan: la mejor y hasta cinco más, cada una con su motivo (motor-ruta/src/alternativas.js). La letra y el color no bailan mientras llegan otras: solo los suelta la que deja de salir
function elegidas() { const S = AL.seleccion(opc.L), E = [S.mejor, ...S.otras.map(x => x.o)]; for (const o of opc.L) if (!E.includes(o) && o.k !== opc.sel) o.n = null; const pon = o => { if (o.n == null) { o.n = 0; while (opc.L.some(x => x !== o && x.n === o.n)) o.n++; o.c = COL[o.n % COL.length]; } return o; }; if (S.mejor) { pon(S.mejor).mot = S.mejor.k === 'pedida' ? '' : 'La más rápida de las que salen'; } for (const x of S.otras) { pon(x.o).mot = x.motivo; } return S; }
const buenas = () => { if (!opc) return []; const S = elegidas(), B = S.mejor ? [S.mejor, ...S.otras.map(x => x.o).sort((a, b) => a.n - b.n)] : [], y = opc.L.find(o => o.k === opc.sel); return y?.r.ok && y.n != null && !B.includes(y) ? [...B, y] : B; }, crucero = r => { const a = r.tramos.filter(t => t.tipo === 'crucero').map(t => t.hasta.alt_ft); return a.length ? [Math.min(...a), Math.max(...a)] : null; };
const mgn = r => Math.min(...r.tramos.filter(t => t.margen_ruta_min_ft != null).map(t => t.margen_ruta_min_ft)), v10 = v => nf(Math.floor(v / 10) * 10);
async function comparaOpc(entrada, base, v) {
  opc = {L: [], sel: base.ok ? 'pedida' : null, hace: true}; const t = Date.now();
  try { await calcula(entrada, false, base, o => { if (v !== vez) return; if (veta('ctr') && o.r.ok && todos(o.r, 'controlados_cruzados').length) o.r = {ok: false, error: 'Entra en espacio controlado y, según tu perfil de piloto, no puedes.'}; o.t = TIT[o.k]?.(o) || o.k; opc.L.push(o); pintaOpc(); }); if (v !== vez) return; }
  catch (e) { if (v !== vez) return; opc.err = claro(e); log(`opciones: ${e.message}`, 2); }
  opc.hace = false; log(`opciones en ${((Date.now() - t) / 1000).toFixed(1)} s: ${opc.L.map(o => `${o.k} ${o.igual ? `= ${o.igual}` : o.r.ok ? `${Math.round(o.r.totales.distancia_nm)} NM` : o.r.motivo}`).join(', ')}`); pintaOpc();
}
// la que se ha probado y no se enseña, en una línea, con su porqué
function probada({o, porque}) {
  const P = {igual: () => `sale la misma que ${o.igual === 'pedida' ? 'la primera' : `«${(opc.L.find(x => x.k === o.igual)?.t || '').toLowerCase()}»`}`, tarda: () => 'tarda más de un 25 % más que la primera', nada: () => 'no gana nada frente a las de arriba', sobra: () => 'ya hay cinco mejores', no_sale: () => `no sale. ${esc(claro(o.r.error).replace(/, buscando \d+ NM a cada lado de la recta y hasta [\d.]+ ft/, ''))}`};
  return `<li><b>${o.t}:</b> ${P[porque]()}${porque === 'no_sale' ? '' : '.'}</li>`;
}
const tit = o => o.mot || o.t;
function fichaOpc(o, ref) {
  const T = o.r.totales, cab = `<i style="background:${o.c}">${letra(o.n)}</i>`;
  const a = crucero(o.r), m = mgn(o.r), y = L => esc(L.join(', ')), D = o.r.zonas_d_cruzadas, RR = o.r.zonas_r_cruzadas, C = o.r.controlados_cruzados, dif = [[T.distancia_nm - ref.distancia_nm, 'NM'], [T.tiempo_min - ref.tiempo_min, 'min'], [T.combustible_l - ref.combustible_l, 'L']].filter(([x]) => Math.abs(x) >= 0.5).map(([x, u]) => `${x > 0 ? '+' : '−'}${nf(Math.abs(x))} ${u}`);
  const ex = [C.length ? `autorización para entrar en ${y(C)}` : '', (o.k === 'debajo' && !o.cumple) || o.r.exige?.some(x => x.k === 'margen') ? `márgenes menores que los tuyos: ${[op.margen > 500 ? '500 ft sobre el terreno' : '', op.colchon > 100 ? '100 ft hasta el espacio' : ''].filter(Boolean).join(' y ')}` : '', o.rel.bajo.length && isFinite(m) && m < 1000 ? 'mirar los pueblos: sobre ellos hacen falta 1.000 ft y puede no caber' : '', D.length ? `comprobar que no está activa ${y(D)}` : '', RR.length ? `permiso, o que no esté activa, ${y(RR)}` : ''].filter(Boolean);
  return `<button type="button" class="ropc" data-o="${o.k}" aria-pressed="${opc.sel === o.k}" title="Ver esta ruta entera: ${esc(tit(o))}">${cab}<span><b>${esc(tit(o))}</b><strong>${nf(T.distancia_nm)} NM · ${dur(T.tiempo_min)} · ${nf(T.combustible_l, 1)} L</strong><small>${T === ref ? '' : `${dif.length ? `${dif.join(', ')} frente a la primera` : 'Casi lo mismo que la primera'}.`}${o.cumple && o.k !== 'pedida' ? ' Cumple todo lo que has pedido.' : ''}${a ? ` En crucero, a ${a[0] === a[1] ? nf(a[0]) : `${nf(a[0])}–${nf(a[1])}`} ft${isFinite(m) ? ` y, fuera de los campos, nunca a menos de ${v10(m)} ft del terreno` : ''}.` : ''}${o.rel.bajo.length ? ` Pasa por debajo de ${y(o.rel.bajo)}, con ${v10(o.rel.hueco_ft)} ft de hueco.` : ''}${o.rel.encima.length ? ` Pasa por encima de ${y(o.rel.encima)}.` : ''}</small>${ex.length ? `<small class="ex">Exige ${ex.join('; ')}.</small>` : ''}</span></button>`;
}
// si hay una que cumple todo lo pedido y gana a la que estás viendo, se dice arriba
function mejorOpc() {
  const p = dlg.querySelector('.ropmj'); if (!p || !opc) return; const kk = op.obj === 'tiempo' ? 'tiempo_min' : 'combustible_l', B = buenas().filter(o => o.cumple).sort((a, b) => a.r.totales[kk] - b.r.totales[kk])[0], y = opc.L.find(o => o.k === opc.sel), d = B && y ? y.r.totales[kk] - B.r.totales[kk] : 0;
  p.innerHTML = B && B !== y && (!y || y.k === 'pedida' && d >= 1) ? `<button type="button" class="ropc" data-o="${B.k}" title="Verla: ${esc(B.t)}"><i style="background:${B.c}">${letra(B.n)}</i><span><b>${y ? `Hay una mejor: ${op.obj === 'tiempo' ? `${dur(d)} menos` : `${nf(d)} L menos`}` : 'Sí hay una que sale'}</b><small>${B.t}. Cumple todo lo que has pedido.</small></span></button>` : '';
}
const verOpc = () => opc ? '<section class="ropcs" aria-live="polite"></section>' : '';
function pintaOpc() {
  const s = dlg?.querySelector('.ropcs'); if (!s || !opc) return; const S = elegidas(), B = buenas(), n = B.length, ab = s.querySelector('details')?.open;
  s.innerHTML = `<h3>${n > 1 ? 'Rutas para elegir' : 'Otras rutas'}</h3>${B.map(o => fichaOpc(o, B[0].r.totales)).join('')}${opc.hace ? '<p class="cxn ropha">Buscando otras que valgan la pena…</p>' : opc.err ? `<p class="cxojo">No se han podido calcular las demás: ${esc(opc.err)}</p>` : `<p class="cxn">${n > 1 ? 'Todas con el mismo avión, hora y viento. Toca una para verla entera y poder ponerla.' : n ? 'No hay otra que valga la pena: las demás salen igual, tardan mucho más o no tienen paso.' : 'Ninguna tiene paso.'}</p>`}${!opc.hace && S.fuera.length ? `<details class="ropro"${ab ? ' open' : ''}><summary title="Las que se han calculado y no se enseñan, con su porqué">También he probado (${S.fuera.length})</summary><ul>${S.fuera.map(probada).join('')}</ul></details>` : ''}`;
  mejorOpc(); if (B.length) { const h = s.querySelector('h3'); h.after(mapaOpc(), Object.assign(document.createElement('div'), {className: 'cxbt', innerHTML: `<button type="button" class="cxs" data-a="o3d" title="${B.length > 1 ? 'Todas las opciones a la vez, en 3D, con el relieve y los espacios aéreos' : 'Verla en 3D, con el relieve y los espacios aéreos'}">${B.length > 1 ? 'Verlas en 3D' : 'Verla en 3D'}</button>`})); mini.m.invalidateSize({pan: false}); trazaOpc(B); }
}
// todas en un mapa pequeño, con los espacios de la zona. El zoom solo se ajusta una vez, al salir la primera
function mapaOpc() {
  if (mini) return mini.el; const el = Object.assign(document.createElement('div'), {className: 'ropmap'}); el.innerHTML = '<div role="img" aria-label="Mapa con todas las opciones"></div><small>© OpenStreetMap</small>';
  const m = L.map(el.firstChild, {attributionControl: false, zoomSnap: 0.5, preferCanvas: true}).setView([40, -4], 6); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 17, opacity: 0.6}).addTo(m); mini = {el, m, z: L.layerGroup().addTo(m), r: L.layerGroup().addTo(m), de: null}; return el;
}
function trazaOpc(B) {
  const {m, z, r} = mini, E = CV().espacios, ll = o => o.r.tramos.flatMap((t, i) => [...(i ? [] : [[t.desde.lat, t.desde.lon]]), [t.hasta.lat, t.hasta.lon]]); r.clearLayers();
  // la elegida, encima; las que van por el mismo sitio se ven como un borde
  const O = [...B].sort((a, b) => (a.k === opc.sel) - (b.k === opc.sel)); O.forEach((o, i) => { const s = o.k === opc.sel; L.polyline(ll(o), {color: o.c, weight: s ? 4 : 4 + 3 * (O.length - i - 1 || 1), opacity: s ? 1 : 0.7}).on('click', () => elige(o.k)).addTo(r); });
  for (const a of [B[0].r.origen, B[0].r.destino]) L.circleMarker([a.lat, a.lon], {radius: 5, color: '#fff', weight: 2, fillColor: '#14233a', fillOpacity: 1}).bindTooltip(esc(a.icao || a.nombre), {permanent: true, direction: 'top', className: 'roptt'}).addTo(r);
  for (const p of B[0].r.por || []) L.circleMarker([p.lat, p.lon], {radius: 4, color: '#14233a', weight: 2, fillColor: '#fff', fillOpacity: 1}).bindTooltip(esc(p.nombre), {direction: 'top', className: 'roptt'}).addTo(r);
  if (mini.de === opc) return; mini.de = opc; z.clearLayers(); m.fitBounds(L.latLngBounds(B.flatMap(ll)).pad(0.18), {animate: false});
  Promise.resolve(E.ensure()).then(() => { const b = m.getBounds().pad(0.5); for (const it of E.items()) if (['ctr', 'tma', 'p', 'r', 'd', 'tsa'].includes(it.g) && b.intersects([[it.bb[0], it.bb[1]], [it.bb[2], it.bb[3]]])) L.polygon(it.p, {color: E.groups[it.g].color, weight: 1, opacity: 0.6, fillOpacity: 0.05, interactive: false}).addTo(z); }).catch(e => log(`espacios en el mapa de opciones: ${e.message}`, 1));
}
function elige(k) { const o = opc.L.find(x => x.k === k); if (!o?.r.ok) return; opc.sel = k; res = o.r; puestaComo = null; vista = 'res'; log(`opción elegida: ${k}`); pinta(true); }

// ---------- la ventana ----------
// [grupo del motor, nombre, qué es, de serie, qué pasa si se permite]
const ZONAS = [['ctr', 'CTR', 'Controlado, desde el suelo, en torno a un aeropuerto', false, 'Puede cruzarlos: necesitas autorización del controlador'], ['tma', 'TMA y CTA', 'Controlado, por encima de una altitud', false, 'Puede cruzarlos: necesitas autorización, salvo en clase E'],
  ['radio', 'ATZ y RMZ', 'No controlado, pero hay que hablar por radio', true, 'Puede cruzarlos: tienes que llamar por radio'], ['d', 'Peligrosas (D)', 'Tiro, paracaidismo, acrobacia…', true, 'Solo cruza alguna si rodearla sale mucho más largo, y te avisa'], ['r', 'Restringidas (R, TSA)', 'Militares y reservadas', false, 'Solo cruza alguna si rodearla sale mucho más largo. Entra solo con permiso o si no está activa'],
  ['notam', 'NOTAM', 'Zonas del mapa de drones de ENAIRE activas a tu hora de paso (drones, algunos ejercicios). No son todos los NOTAM: los de aviación míralos aparte', false, 'Solo cruza alguna si rodearla sale mucho más largo, y te dice cuál']];
const zonasDe = o => Object.fromEntries(ZONAS.map(z => [z[0], typeof o.z?.[z[0]] === 'boolean' ? o.z[z[0]] : z[0] === 'd' && o.d === 'no' ? false : z[3]]));      // (o.d: como se guardaba hasta la v2.40)
let dlg = null, op = (o => ({obj: 'tiempo', margen: 1000, colchon: 100, ...o, z: zonasDe(o)}))(lee(KO)), ori = null, des = null, sale = 0, vista = 'pide', res = null, fallo = null, antes = null, parada = false, busca = {}, elegida = false, firma = null, visto = false, orig = null, sigue = false, movida = false;      // elegida: la hora la has puesto tú (aquí o en la ruta); firma: con qué ruta y hora de la app se abrió; visto: ya has leído el resultado; orig: la ruta que se está recalculando; movida: la hora la ha puesto la app, porque ahora no daría tiempo de día
const campo = p => p && CV().byId[p.id] && !p.usr && !p.vfr ? p : null, nom = a => a ? `${a.icao ? `${a.icao} · ` : ''}${a.n}` : '';
const local = ms => { const d = new Date(ms), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
const seg = (k, L, v) => `<div class="roseg" role="group">${L.map(([x, t, d]) => `<button type="button" data-g="${k}" data-v="${x}" aria-pressed="${String(x) === String(v)}" title="${d}">${t}</button>`).join('')}</div>`;
// los márgenes, de poco en poco: [mínimo, máximo, de cuánto en cuánto, nombre, qué es]
const PASO = {margen: [500, 3000, 100, 'Sobre el terreno', 'Lo mínimo son 500 ft; sobre un pueblo, 1.000'], colchon: [0, 500, 50, 'Hasta los espacios que evita', 'Por encima y por debajo de cada uno']};
const paso = k => { const [a, b, c, t, d] = PASO[k]; return `<div class="ropas"><p><b>${t}</b><small>${d}</small></p><span><button type="button" data-p="${k}" data-m="-1" title="${t}: ${c} ft menos" aria-label="${t}: ${c} ft menos"${op[k] <= a ? ' disabled' : ''}>−</button><output aria-live="polite">${nf(op[k])} ft</output><button type="button" data-p="${k}" data-m="1" title="${t}: ${c} ft más" aria-label="${t}: ${c} ft más"${op[k] >= b ? ' disabled' : ''}>+</button></span></div>`; };
function formAvion() {
  return `<p>Son los datos con los que se calcula la ruta. Pon los tuyos, los de tu manual o los que mides en vuelo.</p><div class="cxbt">${CV().aeronaves.FICHAS.map(f => `<button type="button" class="cxs" data-a="ficha" data-f="${f.id}" title="Copiar los del manual que usa el simulador, para corregirlos">Copiar los del ${esc(f.corto)}</button>`).join('')}</div>
    ${av.ficha ? `<p class="cxojo">Copiados de la ficha del ${esc(av.ficha)}: son del manual, al nivel del mar y a plena carga. <b>Corrígelos con lo que hace tu avión.</b> El combustible utilizable no viene en la ficha${av.cap ? ` (caben ${nf(av.cap)} L)` : ''}: ponlo tú.</p>` : ''}
    <div class="roav"><label>Nombre<input data-k="nombre" maxlength="40" value="${esc(av.nombre || '')}" title="Cómo llamas a tu avión"></label>${CAMPOS.map(c => `<label title="${esc(c[5])}">${c[1]}${c[6] ? ' (opcional)' : ''}<span><input data-k="${c[0]}" inputmode="decimal" value="${ver(c, av[c[0]])}" aria-describedby="ro-${c[0]}">${uni(c) ? `<i>${uni(c)}</i>` : ''}</span><small id="ro-${c[0]}">${c[5]}</small></label>`).join('')}
    <label>Combustible que usa<select data-k="comb" title="El tipo de combustible de tu avión">${COMB.map(([k, t]) => `<option value="${k}"${k === (av.comb || '') ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <button type="button" class="cxp" data-a="guarda" title="Guardar los datos en este aparato">Guardar mi avión</button>`;
}
// los puntos por los que se quiere pasar, en su orden y sin aterrizar: campos, puntos VFR, radioayudas o coordenadas
let por = []; const MAXP = 12, nomP = p => p.vfr || p.nav ? p.icao || p.cod || p.n : p.usr ? `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`.replace(/\./g, ',').replace(', ', ' · ') : p.icao || p.n, mio = p => ({id: p.id, nombre: nomP(p), lat: p.lat, lon: p.lon});
const dist = (a, b) => CV().km(a, b) / 1.852, largo = L => L.slice(1).reduce((s, p, i) => s + dist(L[i], p), 0), enMedio = () => { if (orig) return orig.medio; const R = CV().ruta, P = R?.pts || []; return P.length > 2 ? P.slice(1, -1) : []; };
const formPor = () => { const M = enMedio(); return `<div class="ropor"><h3>Pasar por</h3>${por.length ? `<ol>${por.map((p, i) => `<li><b>${i + 1}</b><span>${CV().directo.nombre(p)}</span>${i ? `<button type="button" data-pp="sube" data-i="${i}" title="Pasar antes por ${esc(nomP(p))}" aria-label="Pasar antes por ${esc(nomP(p))}">▲</button>` : ''}<button type="button" data-pp="quita" data-i="${i}" title="No pasar por ${esc(nomP(p))}" aria-label="No pasar por ${esc(nomP(p))}">✕</button></li>`).join('')}</ol>` : ''}
    ${por.length < MAXP ? `<label class="roc"><input data-c="via" value="${esc(busca.via || '')}" placeholder="${por.length ? 'Añadir otro' : 'Opcional: campo, punto VFR, VOR o coordenadas'}" autocomplete="off" spellcheck="false" aria-label="Añadir un punto por el que pasar" title="Escribe un campo, un punto VFR, una radioayuda o unas coordenadas, y elígelo"><div class="rosug" data-s="via"></div></label>` : `<p class="cxn">Como mucho, ${MAXP} puntos.</p>`}
    <div class="cxbt">${!por.length && M.length && M.length <= MAXP ? `<button type="button" class="cxs" data-pp="ruta" title="Añadir los puntos intermedios de la ruta que tienes puesta">${M.length === 1 ? 'El punto intermedio' : `Los ${M.length} puntos intermedios`} de mi ruta</button>` : ''}${por.length > 1 && por.length < 8 && ori && des ? '<button type="button" class="cxs" data-pp="ordena" title="Cambiar el orden al que menos distancia suma en línea recta">Ordenar por el camino más corto</button>' : ''}</div>${por.length ? '<p class="cxn">Se pasa por encima, en ese orden y sin aterrizar.</p>' : ''}</div>`; };
function ordena() { let m = Infinity, best = por; const va = (h, q) => { const d = largo([ori, ...h]); if (d >= m) return; if (!q.length) { const t = d + dist(h.at(-1), des); if (t < m) { m = t; best = h; } return; } q.forEach((p, i) => va([...h, p], q.filter((_, j) => j !== i))); }; va([], por); por = best; }
let vezV = 0; async function sugiereVia(t) {
  const c = dlg.querySelector('[data-s="via"]'), mia = ++vezV; if (sin(t).trim().length < 2) return c.replaceChildren(); let L; try { L = await CV().directo.encuentra(t, ori || {lat: CV().map.getCenter().lat, lon: CV().map.getCenter().lng}); } catch (e) { log(`buscar un punto: ${e.message}`, 1); if (mia === vezV) c.innerHTML = '<p>No se ha podido buscar.</p>'; return; }
  if (mia !== vezV) return; L = L.slice(0, 7).map(r => r.p); c._L = L; c.innerHTML = L.length ? L.map((p, i) => `<button type="button" data-pp="pon" data-i="${i}" title="Pasar por ${esc(nomP(p))}">${CV().directo.nombre(p)}<small>${esc(CV().directo.tipo(p))}</small></button>`).join('') : '<p>No lo encuentro.</p>';
}
const casilla = (k, a, t) => `<label class="roc">${t}<input data-c="${k}" value="${esc(busca[k] ?? nom(a))}" placeholder="Nombre o indicativo" autocomplete="off" spellcheck="false" title="${t}: escribe el nombre o el indicativo y elígelo"><div class="rosug" data-s="${k}"></div></label>`;
const perfilTxt = () => { const p = CV().piloto, c = p?.controlado(); if (!p) return ''; return `<button type="button" class="roavb" data-a="piloto" title="Ver y cambiar tus licencias y lo que lleva tu aeronave"><b>${!p.hay() ? '¿Puedes entrar en espacio controlado?' : c.v === 'no' ? 'No puedes entrar en espacio controlado' : c.v === 'si' ? 'Puedes entrar en espacio controlado' : 'Falta algo en tu perfil'}</b><span>${p.hay() ? esc(c.por) : 'Pon tus licencias y tu aeronave, y la app lo tiene en cuenta.'}</span></button>`; };
function formRuta() {
  const f = faltan();
  return `${orig ? '<p>Confirma los datos, o cambia lo que quieras. De la ruta que tienes se usan la salida y la llegada; si quieres pasar también por sus puntos, añádelos en «Pasar por».</p>' : ''}<div class="ro2">${casilla('ori', ori, 'Salida')}${casilla('des', des, 'Llegada')}</div>${formPor()}
    <h3>Qué prefieres</h3>${seg('obj', [['tiempo', 'Llegar antes', 'La ruta más rápida con el viento previsto'], ['litros', 'Gastar menos', 'La que menos combustible gasta']], op.obj)}
    <h3>Márgenes</h3>${paso('margen')}${paso('colchon')}
    <h3>Qué espacios puede cruzar</h3><div class="rozon">${ZONAS.map(([k, t, q, , s]) => `<div><p><b>${t}</b><small>${q}</small></p><div class="roseg" role="group" aria-label="${t}">${[[0, 'Evitar', 'No entra en ninguno. Puede que entonces no haya ruta'], [1, 'Permitir', s]].map(([v, x, d]) => `<button type="button" data-z="${k}" data-v="${v}" aria-pressed="${!!v === (op.z[k] && !veta(k))}" title="${v && veta(k) ? 'Según tu perfil de piloto, no puedes' : d}"${v && veta(k) ? ' disabled' : ''}>${x}</button>`).join('')}</div></div>`).join('')}</div>
    ${perfilTxt()}
    <p class="cxn">Las prohibidas (P) y la clase A se evitan siempre; la A solo se cruza por una ruta VFR publicada, y si permites los TMA.${CV().piloto?.hay() ? '' : ' <b>Si vuelas un ULM</b>, en España solo puedes entrar en espacio controlado con el equipo que pida ese espacio y una licencia europea FCL (LAPL, PPL…), desde el 01/04/2026 (RD 182/2026).'}</p>
    ${cajaHora()}${movida ? '<p class="cxojo">No habías puesto hora, y saliendo ahora no llegarías de día: te propongo la próxima mañana a las 10:00.</p>' : ''}
    <h3>Tu avión</h3><button type="button" class="roavb" data-a="avion" title="Ver y cambiar los datos de tu avión"><b>${esc(av.nombre || 'Mi avión')}</b><span>${f.length ? `Falta: ${f.map(c => c[1].toLowerCase()).join(', ')}` : `${U().txt(av.crucero)} · ${nf(av.lh, av.lh % 1 ? 1 : 0)} L/h · ${nf(av.util)} L · techo ${nf(av.techo)} ft`}</span></button>
    <button type="button" class="cxp" data-a="calcula" title="${orig ? 'Calcular la ruta con estos datos' : 'Buscar la ruta'}">${orig ? 'Confirmar y recalcular' : 'Buscar la ruta'}</button>
    <p class="cxn">Solo VFR de día, con 30 minutos de reserva. Las zonas P, D, R y TSA se dan por activas. Necesita internet.</p>`;
}
function verRes() {
  const r = res, T = r.totales, R = aRuta(r), TT = tramosDe(r), ini = r.etapas?.[0] || r, fin = r.etapas?.at(-1) || r, D = todos(r, 'zonas_d_cruzadas'), RR = todos(r, 'zonas_r_cruzadas'), CC = todos(r, 'controlados_cruzados'), rec = [...new Set(TT.flatMap(t => t.espacios || []))].filter(n => ![...D, ...RR, ...CC].includes(n)), tm = TT.filter(t => t.margen_relieve_min_ft != null).sort((a, b) => a.margen_relieve_min_ft - b.margen_relieve_min_ft)[0], mg = tm?.margen_relieve_min_ft ?? Infinity, nb = Math.max(...TT.map(t => t.nube_max_pct ?? 0)), recta = r.por ? T.recta_nm : CV().km(ini.origen, fin.destino) / 1.852, mas = T.distancia_nm - recta;
  const mismos = orig && ori?.id === orig.a && des?.id === orig.b;
  const O = opc?.L.find(o => o.k === opc.sel), unicos = k => [...new Map((r.etapas || [r]).flatMap(e => e[k] || []).map(x => [x.id, x])).values()], NC = unicos('notam_cruzados'), ND = unicos('notam_dudosos'), verNt = x => `${esc(x.id)} (${esc(x.lo)}–${esc(x.hi)}${x.duda ? `; ${esc(x.duda)}` : ''}), «${esc(x.texto)}»`;
  const X = r.exige || [], ya = new Set(X.flatMap(x => x.nombres || [])), no = X.some(x => x.prohibido), F = PU.faltaTexto([...new Set((r.etapas || [r]).flatMap(e => e.falta || []))]), nuevos = L => L.filter(n => !ya.has(n)), DD = nuevos(D), RN = nuevos(RR), CN = nuevos(CC);
  const aviso = X.length ? `<div class="cxojo roex"><p><b>${no ? 'Lo que has pedido no sale, y esta no puedes volarla.' : 'Lo que has pedido no sale tal cual. Esta es la que más se acerca, y exige:'}</b>${no ? ' Según tu perfil de piloto, no puedes entrar en espacio controlado. Te la enseño para que veas qué lo impide:' : ''}</p><ul>${PU.exigeTexto(X).map(t => `<li>${esc(t)}</li>`).join('')}</ul>${!no && CC.some(n => ya.has(n)) ? '<p>En un ULM, en lo controlado solo se entra con el equipo que pida ese espacio y licencia europea FCL (LAPL, PPL…).</p>' : ''}</div>` : '';
  return `<div class="rores">${aviso}${F.map(t => `<p class="cxojo">${t}</p>`).join('')}${O && O.n != null && buenas().length > 1 ? `<p class="ropq"><i style="background:${O.c}">${letra(O.n)}</i>${esc(tit(O))}</p>` : ''}<p class="rot"><b>${esc([ini.origen, ...(r.por || []), ...(r.etapas || [r]).map(e => e.destino)].map(a => a.icao || a.nombre).join(' → '))}</b></p>${mismos ? `<p>${orig.nm ? `La que tenías: ${nf(orig.nm)} NM, con ${orig.k === 1 ? '1 punto' : `${orig.k || 'ningún'} ${orig.k ? 'puntos' : 'punto'}`} por medio. ` : ''}${r.por ? 'Esta pasa por los puntos que has pedido.' : 'Esta solo conserva la salida y la llegada.'}</p>` : ''}<dl><div><dt>${r.escalas?.length ? 'En vuelo' : 'Tiempo'}</dt><dd>${dur(T.tiempo_min ?? T.tiempo_vuelo_min)}</dd></div><div><dt>Distancia</dt><dd>${nf(T.distancia_nm)} NM</dd></div><div><dt>Combustible</dt><dd>${nf(T.combustible_l, 1)} L</dd></div><div><dt>Llegas</dt><dd>${hm(fin.llegada_utc)}</dd></div></dl>
    <p>${mas < 1 ? 'Casi en línea recta' : `${nf(mas)} NM más que en línea recta`}${r.por ? ' de punto a punto' : ''}, a ${[...new Set(R.alts)].map(a => nf(a)).join(' / ')} ft. Aterrizas con ${nf(fin.totales.combustible_al_llegar_l)} L.${isFinite(mg) ? ` Lo más cerca del relieve, a ${nf(Math.round(mg / 10) * 10)} ft${/subida|bajada|llegada/.test(tm.tipo) ? `, ${/subida/.test(tm.tipo) ? 'subiendo' : 'bajando'}` : ''}.` : ''}${nb >= 20 ? ` Nubes previstas a tu altitud: hasta el ${nf(nb)} %.` : ''}</p>
    ${r.escalas?.length ? `<p><b>Paras a repostar en ${esc(r.escalas.map(e => `${e.nombre} (llegas a las ${hm(e.llegada_utc)} y sales a las ${hm(e.salida_utc)})`).join(' y en '))}.</b> Llama antes: que el campo figure con combustible no asegura que ese día lo haya ni que te lo sirvan. Al ponerla en el mapa, el tiempo de la parada no se suma a las horas de paso.</p>` : ''}
    ${DD.length ? `<p class="cxojo"><b>Cruza ${DD.length === 1 ? 'una zona peligrosa' : `${DD.length} zonas peligrosas`}: ${esc(DD.join(', '))}.</b> Antes de volar, comprueba en los NOTAM y en el AIP que a tu hora no ${DD.length === 1 ? 'está activa' : 'están activas'}.</p>` : ''}
    ${RN.length ? `<p class="cxojo"><b>Cruza ${RN.length === 1 ? 'una zona restringida o temporal' : `${RN.length} zonas restringidas o temporales`}: ${esc(RN.join(', '))}.</b> Solo puedes entrar con permiso o si no ${RN.length === 1 ? 'está activa' : 'están activas'} a tu hora.</p>` : ''}
    ${CN.length ? `<p class="cxojo"><b>Entra en espacio controlado: ${esc(CN.join(', '))}.</b> Pide autorización antes de entrar, salvo en clase E. En un ULM, solo con el equipo que pida ese espacio y licencia europea FCL (LAPL, PPL…).</p>` : ''}
    ${TT.some(t => t.ruta_vfr) ? `<p class="cxojo"><b>Algún tramo va por una ruta VFR publicada${(n => n.length ? `: ${esc(n.join(', '))}` : '')([...new Set(TT.flatMap(t => t.rutas_vfr || []))])}.</b> Ahí puede ir por debajo de un espacio de clase A y a 500 ft del terreno. Sigue la carta: no se ha comprobado su sentido ni sus puntos de entrada.</p>` : ''}
    ${NC.length ? `<p class="cxojo"><b>Atraviesa ${NC.length === 1 ? 'una zona con NOTAM activo' : `${NC.length} zonas con NOTAM activo`} a tu hora:</b> ${NC.map(verNt).join('; ')}. Léelo entero antes de volar.</p>` : ''}
    ${ND.length ? `<p class="cxojo"><b>Decide tú sobre ${ND.length === 1 ? 'este NOTAM, que no se ha podido' : `estos ${ND.length} NOTAM, que no se han podido`} tener en cuenta:</b> ${ND.map(verNt).join('; ')}.</p>` : ''}
    ${(r.etapas || [r]).some(e => !e.notam_mirados) ? '<p class="cxojo"><b>No se han podido cargar los NOTAM.</b> Esta ruta no los tiene en cuenta: compruébalos antes de volar, o búscala otra vez.</p>' : ''}
    ${rec.length ? `<p>Pasa por ${esc(rec.join(', '))}: mira con quién tienes que hablar.</p>` : ''}</div>
    ${no ? '' : CV().modos?.modo === 'mapa' ? '<button type="button" class="cxp" data-a="pon" title="Cargarla como preparada, con sus puntos y altitudes">Ponerla en el mapa</button>' : `<button type="button" class="cxp" data-a="pon" title="Dejarla como preparada, sin activar todavía">Ponerla como preparada</button>`}<div class="cxbt">${no ? '' : '<button type="button" class="cxs" data-a="guardala" title="Guardarla con otro nombre, sin tocar las que tienes">Guardarla en «Mis rutas»</button>'}<button type="button" class="cxs" data-a="pide" title="Cambiar algo y volver a buscar">Cambiar y buscar otra</button></div>
    <details><summary title="Lo que esta ruta no tiene en cuenta">Lo que tienes que comprobar tú</summary><ul class="roavs">${[...new Set([...(r.avisos || []), ...todos(r, 'avisos')])].map(a => `<li>${esc(a)}</li>`).join('')}</ul></details>${verOpc()}`;      // (las otras maneras de ir, al final: van saliendo poco a poco y, si estuvieran encima, «Lo que tienes que comprobar tú» se movía bajo el dedo y se tocaba otra ruta, #70)
}
const dia = ms => new Date(ms).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid'}), cajaHora = () => `<label class="roc">Hora de salida<input type="datetime-local" data-c="sale" value="${local(sale)}" title="Con ella se mira el viento, las nubes y la hora del ocaso"></label>`;
// no llega de día: a qué hora habría que salir, y la hora ahí mismo para volver a buscar
function verNoche() {
  const f = fallo, tope = f.llegada ? Math.floor((f.sale - (f.llegada - f.ocaso)) / 3e5) * 3e5 : null, cabe = tope && tope > f.orto;
  return `<p class="cxojo"><b>${f.llegada ? 'No llegas de día.' : 'Solo se vuela de día.'}</b> ${f.llegada ? `Saliendo a las ${hm(f.sale)} del ${esc(dia(f.sale))}, llegarías hacia las ${hm(f.llegada)}, y allí el sol se pone a las ${hm(f.ocaso)}.` : esc(f.txt)}</p>${f.llegada ? `<p>${cabe ? `Ese día tendrías que salir <b>antes de las ${hm(tope)}</b>, más o menos: depende del viento.` : 'Ese día no hay horas de luz bastantes para hacerla de un tirón.'}</p>` : ''}
    ${cajaHora()}<button type="button" class="cxp" data-a="calcula" title="Buscar la ruta con esta hora">Buscar con esta hora</button><div class="cxbt"><button type="button" class="cxs" data-a="pide" title="Volver a los datos">Cambiar otra cosa</button></div>`;
}
function verFallo() {
  if (fallo.motivo === 'noche') return verNoche(); const f = fallo, esp = f.motivo === 'espacio' || f.motivo === 'sin_paso', abre = esp ? ZONAS.filter(z => !op.z[z[0]] && !veta(z[0]) && f.cierran?.includes(z[0])) : [], m = f.motivo === 'sin_paso' && op.margen > 500 && !f.cierran?.includes('nubes'), e = f.motivo === 'autonomia' && !parada && !por.length;
  return `<p class="cxojo"><b>${f.motivo ? 'No sale ninguna ruta.' : 'No se ha podido calcular.'}</b> ${esc(f.txt)}</p>${f.motivo === 'autonomia' && por.length ? '<p>Con puntos por los que pasar todavía no busco dónde repostar. Quita alguno, o parte el vuelo en dos rutas.</p>' : ''}${e ? '<p>Puedo buscar dónde parar a repostar, entre los campos que figuran con tu combustible. Puede tardar varios minutos.</p>' : ''}
    <div class="cxbt">${e ? '<button type="button" class="cxs" data-a="parada" title="Buscar la ruta con las paradas que hagan falta">Buscar con parada</button>' : ''}${abre.map(z => `<button type="button" class="cxs" data-a="abre" data-k="${z[0]}" title="${z[4]}. Buscar otra vez">Permitir ${z[1].replace(/^[PR][a-z]/, c => c.toLowerCase())}</button>`).join('')}${m ? '<button type="button" class="cxs" data-a="m500" title="Buscar otra vez con 500 ft sobre el terreno">Probar con 500 ft</button>' : ''}<button type="button" class="cxs" data-a="${f.motivo ? 'pide' : 'calcula'}" title="${f.motivo ? 'Volver a los datos' : 'Volver a intentarlo'}">${f.motivo ? 'Cambiar algo' : 'Intentarlo otra vez'}</button></div>${verOpc()}`;
}
function pinta(foco) {
  if (!dlg) return; const V = {pide: [orig ? 'Recalcular la ruta' : 'Ruta óptima', formRuta], avion: ['Mi avión', formAvion], busca: ['Ruta óptima', () => `<div class="robus" role="status"><p><b>Buscando la ruta…</b> <span class="rotic"></span></p><p>Miro el relieve, los obstáculos, los espacios aéreos, los NOTAM y el viento previsto. ${parada ? 'Con paradas puede tardar varios minutos.' : 'Suele tardar menos de un minuto.'}</p><p class="rohace"></p></div><div class="cxbt"><button type="button" class="cxs" data-a="para" title="Dejar de buscar">Cancelar</button></div>`], res: ['Ruta óptima', verRes], fallo: ['Ruta óptima', verFallo], hecha: ['Ruta óptima', () => `<p><b>Ya está en el mapa.</b> Puedes cambiarla, ver su perfil o activarla como cualquier otra. Todavía no está guardada: se guarda en el panel de Ruta.</p><div class="cxbt"><button type="button" class="cxp" data-a="cierra" title="Cerrar y ver la ruta">Verla</button>${antes ? '<button type="button" class="cxs" data-a="vuelve" title="Quitar esta y volver a poner la que tenías">Volver a la de antes</button>' : ''}</div>`]}[vista];
  dlg.innerHTML = `<div class="hcab">${vista === 'avion' ? '<button type="button" class="roatr" data-a="pide" title="Volver a la ruta" aria-label="Volver a la ruta">‹</button>' : ''}<h2 tabindex="-1" autofocus>${V[0]}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><p class="cxest mal" role="status"></p>${opc && ['res', 'fallo'].includes(vista) ? '<div class="ropmj" aria-live="polite"></div>' : ''}${V[1]()}`;
  pintaOpc(); if (foco) dlg.scrollTop = 0;
}
const mal = t => { const p = dlg.querySelector('.cxest'); p.textContent = t; p.scrollIntoView({block: 'nearest'}); };
function guardaAv() {
  const n = {...av}, M = []; for (const i of dlg.querySelectorAll('.roav [data-k]')) {
    const k = i.dataset.k, c = CAMPOS.find(x => x[0] === k), t = i.value.trim(); if (!c) { n[k] = t; continue; } if (!t) { delete n[k]; if (!c[6]) M.push(`falta: ${c[1].toLowerCase()}`); continue; }
    let v = parseFloat(t.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); if (c[2] === 'v') v = U().de(v); if (!(v >= c[3] && v <= c[4])) { M.push(`${c[1].toLowerCase()}: entre ${ver(c, c[3])} y ${c[2] === 'v' ? ver(c, c[4]) : nf(c[4])} ${uni(c)}`); continue; } n[k] = v; }
  av = n; if (!ensayo?.ejemplo) localStorage.setItem(KA, JSON.stringify(av)); if (M.length) { mal(`Revisa: ${M.join('; ')}.`); return false; } return true;
}
// lo que manda el perfil del piloto (piloto.js): si no puede entrar en espacio controlado, no se cruza, diga lo que diga lo elegido
const veta = k => (k === 'ctr' || k === 'tma') && CV().piloto?.controlado().v === 'no';
const evita = () => ZONAS.map(z => z[0]).filter(k => !op.z[k] || veta(k));
// los NOTAM de España, con su horario ya leído (notam.js). Si no se pueden cargar, null: la ruta sale igual, pero lo dice
async function losNotam(sal = sale, dias = parada ? 4 : 1) {
  const N = CV().notam; if (!N?.paraMotor) return null; let tm; await Promise.race([N.carga(), new Promise(s => { tm = setTimeout(s, 15e3); })]); clearTimeout(tm);
  if (!N.loaded || N.failed) { log('sin NOTAM: no se han podido cargar', 1); return null; } const x = N.paraMotor(sal - 3600e3, sal + dias * 864e5); log(`NOTAM para la ruta: ${x.zonas.length} con zona y horario claros, ${x.dudosos.length} dudosos`); return x;
}
async function lanza() {
  if (!ori || !des) return mal('Elige la salida y la llegada de la lista.'); if (ori.id === des.id && !por.length) return mal('Sales y llegas al mismo campo: añade en «Pasar por» algún punto por el que ir.'); if (faltan().length) { vista = 'avion'; sigue = true; pinta(true); return mal('Antes, completa los datos de tu avión.'); }
  if (parada && !av.comb) { vista = 'avion'; pinta(true); return mal('Para buscar dónde repostar, di qué combustible usa tu avión (abajo del todo).'); }
  if (!ensayo) localStorage.setItem(KO, JSON.stringify({obj: op.obj, margen: op.margen, colchon: op.colchon, z: op.z})); if (opc?.hace) para(); opc = null; vista = 'busca'; res = fallo = puestaComo = null; visto = false; pinta(true); t0 = Date.now(); clearInterval(tic); tic = setInterval(() => { const s = dlg?.querySelector('.rotic'); const n = Math.round((Date.now() - t0) / 1000); if (s) s.textContent = `${n < 60 ? `${n} s` : `${Math.floor(n / 60)} min ${n % 60} s`}${n > (parada ? 400 : 120) ? '. Está tardando más de lo normal: puedes esperar o cancelar.' : ''}`; }, 1000);
  const q = `${ori.icao || ori.id}→${por.map(p => `${nomP(p)}→`).join('')}${des.icao || des.id}, ${op.obj}, ${op.margen}/${op.colchon} ft${(L => L.length ? `, evita ${L.join(' ')}` : '')(evita())}${parada ? ', con paradas' : ''}`;
  const entrada = {origen: ori.id, destino: des.id, ...(por.length ? {por: por.map(mio)} : {}), salida_utc: new Date(sale).toISOString(), avion: paraMotor(), restricciones: {margen_terreno_ft: op.margen, margen_vertical_espacios_ft: op.colchon, espacios: {vetar_tipos: ['p'], vetar_grupos: evita()}}, objetivo: {peso_tiempo: op.obj === 'tiempo' ? 1 : 0}};
  const v = ++vez;
  try {
    entrada.notam = await losNotam(); if (v !== vez) return;
    const r = await calcula({...entrada, no_puede: ['ctr', 'tma'].filter(veta)}, parada); if (v !== vez) return; log(`${q}: ${r.ok ? `${r.exige?.length ? `no sale (${r.pedido.motivo}); exige ${r.exige.map(x => x.k).join(', ')}: ` : ''}${Math.round(r.totales.distancia_nm)} NM, ${Math.round(r.totales.tiempo_min ?? r.totales.tiempo_vuelo_min)} min${r.escalas?.length ? `, ${r.escalas.length} paradas` : ''}` : r.motivo} en ${((Date.now() - t0) / 1000).toFixed(1)} s`, r.ok ? 0 : 1);
    if (r.ok) { res = r; vista = 'res'; } else { fallo = {r, motivo: r.motivo, txt: claro(r.error), cierran: r.cierran, sale: Date.parse(entrada.salida_utc), ...(r.llegada_utc ? {llegada: Date.parse(r.llegada_utc), ocaso: Date.parse(r.ocaso_utc), orto: Date.parse(r.orto_utc)} : {})}; vista = 'fallo'; }
  } catch (e) { if (v !== vez) return; log(`${q}: ${e.message}`, 2); fallo = {txt: claro(e)}; vista = 'fallo'; }
  clearInterval(tic); const b0 = res || fallo?.r; if (b0 && !parada && (b0.ok || ['sin_paso', 'autonomia'].includes(b0.motivo))) comparaOpc(entrada, b0, v);
  if (dlg.open) { visto = true; pinta(true); } else CV().toast(res ? res.exige?.length ? 'Lo que has pedido no sale tal cual. La ruta que más se acerca está en Menú → «Ruta óptima».' : 'La ruta óptima ya está calculada: ábrela en Menú → «Ruta óptima».' : 'No ha salido la ruta óptima. El motivo está en Menú → «Ruta óptima».', 5000);
}
// ---------- el mismo motor, sin ventana: para Maverick (aipilot.js y asistente.js) y «Buscar el paso» (ruta3d.js) ----------
// En un trabajador aparte: la ventana puede estar calculando lo suyo. Se cierra solo al minuto de no usarse
let W2 = null, id2 = 0, tW2 = 0;
const fuera2 = () => { W2?.terminate(); W2 = null; };
function calcula2(entrada, ms) {
  clearTimeout(tW2); fuera2.no?.(new Error('Se ha pedido otra ruta.'));      // (uno cada vez)
  return new Promise((si, no) => {
    try { W2 ||= new Worker('motor/navegador/worker.js', {type: 'module'}); } catch (e) { return no(e); }
    const id = ++id2, fin = (f, v) => { clearTimeout(tope); if (fuera2.no === rompe) fuera2.no = null; f(v); }, rompe = e => { fuera2(); fin(no, e); }, tope = setTimeout(() => rompe(new Error(`el cálculo pasa de ${Math.round(ms / 1000)} s`)), ms); fuera2.no = rompe;
    W2.onerror = e => { e.preventDefault?.(); rompe(new Error(e.message || 'no se ha podido cargar el motor')); };
    W2.onmessage = ({data}) => { if (data.id !== id || data.progreso) return; tW2 = setTimeout(fuera2, 6e4); data.error ? fin(no, new Error(data.error)) : fin(si, data.salida); };
    W2.postMessage({id, entrada, base: '../../data/'});
  });
}
// el grupo de un espacio de la app, con los nombres del motor (grupoEspacio, en motor-ruta/src/datos.js)
const grupo = it => it.g === 'tsa' ? 'r' : it.g === 'rmz' || it.g === 'ctr' && it.c === 'G' ? 'radio' : it.g;
const nombreZ = k => (ZONAS.find(z => z[0] === k) || [0, k])[1];
// lo que evita el piloto, menos lo que permite para esta ruta. Lo que le veta su perfil no se permite nunca, salvo en el simulador, donde se practica
const evitaEn = (permite = [], sim = false) => ZONAS.map(z => z[0]).filter(k => !permite.includes(k) && !op.z[k] || !sim && veta(k));
// los espacios que evita y en los que está uno de sus campos (o el avión): sin entrar en ellos no se puede salir o llegar
function conCampo(P, E, sim, alt0) {
  const L = new Set(), S = CV().espacios; for (const [i, p] of P.entries()) { const aire = !i && alt0 != null, suelo = (CV().elevDe(p) ?? 0) * FT; if (!aire && !campo(p)) continue; for (const it of S.items?.() || []) if (E.includes(grupo(it)) && it.g !== 'p' && it.c !== 'A' && !(!sim && veta(grupo(it))) && S.dentro(it, p.lat, p.lon)) { const l = S.ftAt(it.l, suelo), u = S.ftAt(it.u, suelo); if (aire ? alt0 >= l && alt0 <= u : l <= suelo + 500) L.add(it.n); } } return [...L];
}
let obsM = null; const losObs = () => obsM ||= fetch('data/obstaculos.json').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(d => d.o).catch(e => { obsM = null; log(`obstáculos: ${e.message}`, 1); return null; });
/** Lo que la ruta, tal cual, cruza de lo que evita el piloto. r: lo que devuelve comprueba() (aipilot.js), con su traza. → {T: [textos], entra: [nombres]} */
async function estorbos(r, P, {permite = [], sim = false, alt0 = null, t = CV().ahora(), kt = 90} = {}) {
  await CV().espacios?.ensure?.(); const E = evitaEn(permite, sim), entra = conCampo(P, E, sim, alt0), T = [], Z = [...new Set((r.zonas || []).filter(it => E.includes(grupo(it)) && it.g !== 'p' && it.c !== 'A' && !entra.includes(it.n)).map(it => it.n))], S = r.traza || [];
  if (Z.length) T.push(`Cruza ${Z.join(', ')}, y el piloto lo evita.`);
  if (E.includes('notam')) { const N = await losNotam(t, 1), D = new Set(); if (N) for (const s of S) { const q = t + s.d / kt * 36e5; for (const x of N.zonas) if (!D.has(x) && x.ventanas.some(([a, b]) => q >= a - 18e5 && q <= b + 18e5) && s.h >= CV().espacios.ftAt(x.inf, s.t) && s.h <= CV().espacios.ftAt(x.sup, s.t) && CV().espacios.dentro({p: x.anillos, bb: x.bb}, s.lat, s.lon)) D.add(x); }
    if (D.size) T.push(`Atraviesa, a su hora, ${[...D].slice(0, 5).map(x => x.nombre).join(', ')}.`); else if (!N) r.avisos.push('No se han podido cargar los NOTAM: no están comprobados.'); }
  const O = await losObs(), M = new Map(); if (O) { const c = Math.cos((P[0].lat || 40) * Math.PI / 180), b = S.reduce((m, s) => [Math.min(m[0], s.lat), Math.max(m[1], s.lat), Math.min(m[2], s.lon), Math.max(m[3], s.lon)], [90, -90, 180, -180]);
    for (const o of O) if (o[0] > b[0] - 0.01 && o[0] < b[1] + 0.01 && o[1] > b[2] - 0.013 && o[1] < b[3] + 0.013) for (const s of S) if (s.h < o[2] + 500 && Math.hypot((s.lat - o[0]) * 60, (s.lon - o[1]) * 60 * c) <= 0.5) { M.set(o, Math.min(M.get(o) ?? 9e9, s.h - o[2])); } }
  if (M.size) T.push(`Pasa a menos de 500 ft por encima de ${M.size === 1 ? 'un obstáculo' : `${M.size} obstáculos`} (antenas, aerogeneradores…).`);
  return {T, entra};
}
/**
 * Un camino por esos puntos, con el motor de Ruta óptima y lo que evita el piloto. P: [{id?, lat, lon}], el primero y el último, campos o puntos en el aire. alt0: altitud, si se
 * empieza volando; tope: la altitud pedida, que no se pasa si no hace falta; sim: {avion, kt, fpm} del simulador, si es para volarlo ahora; t: hora de salida; ms: lo que se espera.
 * → {np, al, recta, nota, motor} o {error, cierran}. Si el motor no puede contestar (sin viento, sin datos del avión, de noche…), el buscador sencillo, y lo dice
 */
const horaPuesta = () => { const h = CV().ruta?.salidaPuesta; return h > CV().ahora() - 6e5 ? h : null; };      // (una que ya ha pasado no cuenta)
async function camino(P, {alt0 = null, tope = null, sim = null, permite = [], t = null, ms = 45e3, aterriza = true} = {}) {
  if (!PU) try { await puente; } catch (e) { log(`camino, sin el motor: ${e.message}`, 1); } await CV().espacios?.ensure?.(); const E = evitaEn(permite, !!sim), abrir = conCampo(P, E, !!sim, alt0), ult = P.length - 1, ids = new Map(), recta = largo(P), av2 = sim ? sim.avion : faltan().length ? null : av;
  const de = (p, i) => { const f = campo(p), k = f && (i || alt0 == null) && (i < ult || aterriza) ? f.id : null; if (k && (!i || i === ult)) { ids.set(k, p); return k; } const id = p.id ?? `usr:${p.lat.toFixed(5)},${p.lon.toFixed(5)}`; ids.set(id, p); return {id, nombre: p.n ? nomP(p) : 'un punto', lat: p.lat, lon: p.lon, via: true}; };
  const nota = abrir.length ? [`Entra en ${abrir.join(', ')}, que el piloto evita, porque un campo de la ruta${alt0 != null ? ' o el avión' : ''} está dentro.`] : []; let por = '', hora = t || !sim && horaPuesta() || CV().ahora(), r = null;
  if (PU && av2) try {
    const ini = Date.now(), L = P.map(de), base = {origen: L[0], destino: L[ult], ...(ult > 1 ? {por: L.slice(1, -1)} : {}), ...(alt0 != null || L[0].via ? {desde_alt_ft: Math.round(alt0 ?? (CV().elevDe(P[0]) ?? 0) * FT + 1000)} : {}), avion: PU.avionMotor(av2), objetivo: {peso_tiempo: op.obj === 'tiempo' ? 1 : 0}, opciones: {sugerir_margen: false}};
    const prueba = async (margen, max) => calcula2({...base, salida_utc: new Date(hora).toISOString(), notam: await losNotam(hora, 1), restricciones: {margen_terreno_ft: margen, margen_vertical_espacios_ft: op.colchon, solo_dia: !sim, ...(max ? {alt_max_ft: max} : {}), espacios: {vetar_tipos: ['p'], vetar_grupos: E, abrir}}}, Math.max(3e3, ms - (Date.now() - ini)));
    r = await prueba(op.margen, tope);
    if (!r.ok && r.motivo === 'noche' && !sim && !t && !horaPuesta()) { const d = new Date(hora); if (d.getHours() >= 10) d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); hora = +d; nota.push(`Calculada para salir ${dia(hora)} a las ${hm(hora)}: saliendo ahora no se llega de día.`); r = await prueba(op.margen, tope); }
    if (!r.ok && r.motivo === 'sin_paso' && tope) { const q = await prueba(op.margen, null); if (q.ok) nota.push(`Hay que subir por encima de los ${nf(tope)} ft pedidos.`); r = q; }
    if (!r.ok && r.motivo === 'sin_paso' && op.margen > 500) { const q = await prueba(500, null); if (q.ok) nota.push(`Solo sale con 500 ft sobre el terreno en algún sitio, menos de los ${nf(op.margen)} que pide el piloto.`); r = q.ok ? q : r; }
    log(`camino: ${r.ok ? `${Math.round(r.totales.distancia_nm)} NM` : r.motivo} en ${((Date.now() - ini) / 1000).toFixed(1)} s`, r.ok ? 0 : 1);
    if (r.ok) {
      const R = PU.aRuta(r), C = [...r.controlados_cruzados, ...r.zonas_d_cruzadas, ...r.zonas_r_cruzadas].filter(n => !abrir.includes(n)), nt = x => `${x.id} (${x.lo}–${x.hi}${x.duda ? `; ${x.duda}` : ''})`;
      if (C.length) nota.push(`Cruza ${C.join(', ')}.`); if (r.notam_cruzados.length) nota.push(`Atraviesa NOTAM activos: ${r.notam_cruzados.map(nt).join(', ')}.`); if (r.notam_dudosos.length) nota.push(`NOTAM que tiene que mirar él: ${r.notam_dudosos.map(nt).join(', ')}.`); if (!r.notam_mirados) nota.push('No se han podido cargar los NOTAM: no están comprobados.');
      nota.push(...PU.faltaTexto(r.falta || []));
      const ob = r.avisos.find(a => a.startsWith('Al subir o al bajar junto a')); if (ob) nota.push(ob); if (r.tramos.some(x => /espiral/.test(x.tipo) && x.n === 1)) nota.push('Antes de tomar la ruta hay que ganar o perder altura dando vueltas.');
      return {np: R.ids.map(k => { const p = ids.get(k); if (p) return p; const [lat, lon] = k.slice(4).split(',').map(Number); return {lat, lon}; }), al: R.alts, recta, nota: nota.join(' '), motor: 'optima'};
    }
    // si dice que no hay por dónde, no lo hay: el sencillo encontraría algo peor, porque no ve los obstáculos ni los NOTAM
    if (['sin_paso', 'espacio'].includes(r.motivo)) { const c = (r.cierran || []).filter(k => ZONAS.some(z => z[0] === k)); return {error: claro(r.error), sinPaso: r.motivo === 'sin_paso', ...(c.length ? {cierran: c.map(k => ({permitir: k, que_es: nombreZ(k), ...(!sim && veta(k) ? {no_puede: 'su perfil de piloto no le deja entrar'} : {})}))} : {})}; }
    por = r.motivo === 'noche' ? 'a esa hora no se llega de día' : r.motivo === 'autonomia' ? 'según el motor, no llega con el combustible' : claro(r.error);
  } catch (e) { por = claro(e); log(`camino: ${e.message}`, 1); }
  else por = PU ? 'faltan los datos de «Mi avión»' : 'no se ha podido cargar el motor';
  // la reserva: tramo a tramo, con lo que evita
  if (!CV().planifica) return {error: por}; const o = [P[0]], a = []; let h = alt0 ?? (CV().elevDe(P[0]) ?? 0) * FT + 300;
  for (let i = 1; i <= ult; i++) { const q = await CV().planifica(P[i - 1], P[i], {alt0: h, tierra: i === 1 && alt0 == null, llega: i === ult && aterriza && !!campo(P[i]), pref: tope || 5500, kt: sim?.kt || av.crucero || 90, fpm: sim?.fpm || av.sfpm || 500, evita: E, abre: abrir}); if (q.error) return {error: q.error, sinPaso: q.sinPaso};
    o.push(...q.pts.slice(0, -1), P[i]); a.push(...q.alts); h = q.alts.at(-1); if (q.espiral) nota.push(`Antes de tomar la ruta hay que ganar altura dando vueltas, hasta ${q.espiral} ft.`); if (q.alto) nota.push('Es una ruta por encima de 9500 ft.'); }
  nota.push(`Buscada con el método sencillo (${por.replace(/\.$/, '')}): no tiene en cuenta el viento, los obstáculos ni los NOTAM. Díselo.`); return {np: o, al: a, recta, nota: nota.join(' '), motor: 'sencillo'};
}
/**
 * Las rutas para elegir, sin abrir la ventana ni tocar lo que haya en ella (#116: «ruta buscar» y «ruta elegir»). P: dos o más puntos; el primero puede ser un punto en el aire ({lat, lon}, con alt0).
 * evitar: los grupos que no se cruzan ('ctr', 'tma', 'radio', 'd', 'r', 'notam'); sin él, lo que tiene elegido el piloto. Lo que le veda su perfil se evita siempre. t: hora de salida; cada(rutas): según van
 * saliendo; senal: un AbortSignal, para pararlo; ms: lo que se espera (al vencer, las que haya). Pedir otra para la anterior.
 * → {rutas: [{letra, k, t, motivo, min, nm, l, alt, exige: [frases], np, al}], nota} o {error, cierran, parada}. La mejor, la primera; solo las que valen la pena. np y al, como los de camino().
 */
let fuera3 = null;
async function todas(P, {evitar = null, t = null, alt0 = null, cada = null, senal = null, ms = 150e3} = {}) {
  fuera3?.(); let w = null, corta = null; const roto = new Promise((_, no) => { corta = no; }), yo = () => corta(Object.assign(new Error('Se ha parado la búsqueda.'), {parada: true})); roto.catch(() => { /* la parada la recoge con(); esto solo evita el error suelto si se para cuando ya no espera nadie */ }); fuera3 = yo; if (senal?.aborted) yo(); senal?.addEventListener('abort', yo, {once: true});
  const nota = [], L = [], ini = Date.now(); let tope = 0, hora = t || horaPuesta() || CV().ahora(); const con = f => Promise.race([f, roto]);
  try {
    await con(puente); if (P.length < 2) return {error: 'Hacen falta al menos dos puntos.'}; if (faltan().length) return {error: `Faltan datos de tu avión: ${faltan().map(c => c[1].toLowerCase()).join(', ')}. Ponlos en «Ruta óptima», en «Mi avión».`};
    const ult = P.length - 1, E = ZONAS.map(z => z[0]).filter(k => (evitar ? evitar.includes(k) : !op.z[k]) || veta(k)), ids = new Map(), de = (p, i) => { const f = campo(p), k = f && (i || alt0 == null) ? f.id : null; if (k && (!i || i === ult)) { ids.set(k, p); return k; } const id = p.id ?? `usr:${p.lat.toFixed(5)},${p.lon.toFixed(5)}`; ids.set(id, p); return {id, nombre: p.n ? nomP(p) : 'un punto', lat: p.lat, lon: p.lon, via: true}; };
    const Q = P.map(de), pide = async () => ({origen: Q[0], destino: Q[ult], ...(ult > 1 ? {por: Q.slice(1, -1)} : {}), ...(Q[0].via ? {desde_alt_ft: Math.round(alt0 ?? (CV().elevDe(P[0]) ?? 0) * FT + 1000)} : {}), avion: paraMotor(), salida_utc: new Date(hora).toISOString(), notam: await losNotam(hora, 1), restricciones: {margen_terreno_ft: op.margen, margen_vertical_espacios_ft: op.colchon, espacios: {vetar_tipos: ['p'], vetar_grupos: E}}, objetivo: {peso_tiempo: op.obj === 'tiempo' ? 1 : 0}});
    w = new Worker('motor/navegador/worker.js', {type: 'module'}); let n = 0; const manda = (x, al) => con(new Promise((si, no) => { const id = ++n; w.onerror = e => { e.preventDefault?.(); no(new Error(e.message || 'no se ha podido cargar el motor de rutas')); }; w.onmessage = ({data}) => { if (data.id !== id || data.progreso) return; if (data.opcion) return al?.(data.opcion); data.error ? no(new Error(data.error)) : si(data.salida); }; w.postMessage({id, base: '../../data/', ...x}); }));
    tope = setTimeout(() => corta(Object.assign(new Error(`El cálculo pasa de ${Math.round(ms / 1000)} segundos.`), {tarde: true})), ms);
    const busca1 = async () => { const e = await con(pide()); return [e, await manda({entrada: {...e, no_puede: ['ctr', 'tma'].filter(veta)}, siempre: true})]; }; let [e, r] = await busca1();
    if (!r.ok && r.motivo === 'noche' && !t && !horaPuesta()) { const d = new Date(hora); if (d.getHours() >= 10) d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); hora = +d; nota.push(`Calculada para salir ${dia(hora)} a las ${hm(hora)}: saliendo ahora no se llega de día.`); [e, r] = await busca1(); }
    if (!r.ok) { const c = (r.cierran || []).filter(k => ZONAS.some(z => z[0] === k)); return {error: claro(r.error), ...(c.length ? {cierran: c.map(k => ({permitir: k, que_es: nombreZ(k), ...(veta(k) ? {no_puede: 'tu perfil de piloto no te deja entrar'} : {})}))} : {})}; }
    if (r.exige?.some(x => x.prohibido)) return {error: `Según tu perfil de piloto, no puedes: ${PU.exigeTexto(r.exige.filter(x => x.prohibido)).join(' ')}`};
    nota.push(...PU.faltaTexto(r.falta || [])); if (!r.notam_mirados) nota.push('No se han podido cargar los NOTAM: no están comprobados.');
    const lista = () => { const S = AL.seleccion(L), una = (o, motivo, i) => { const q = o.r, R = PU.aRuta(q), ya = new Set((q.exige || []).flatMap(x => x.nombres || [])), mas = [['controlados_cruzados', 'controlado'], ['zonas_r_cruzadas', 'restringida'], ['zonas_d_cruzadas', 'peligrosa']].map(([a, k]) => ({k, nombres: q[a].filter(n => !ya.has(n))})).filter(x => x.nombres.length), X = [...(q.exige || [])]; if (o.k === 'debajo' && !o.cumple && !X.some(x => x.k === 'margen')) X.push({k: 'margen', margen_ft: Math.min(op.margen, 500), colchon_ft: Math.min(op.colchon, 100)});
        return {letra: letra(i), k: o.k, t: motivo, motivo, min: Math.round(q.totales.tiempo_min), nm: Math.round(q.totales.distancia_nm), l: +q.totales.combustible_l.toFixed(1), alt: q.totales.altitud_max_ft, exige: PU.exigeTexto([...X, ...mas]), np: R.ids.map(k => { const p = ids.get(k); if (p) return p; const [lat, lon] = k.slice(4).split(',').map(Number); return {lat, lon}; }), al: R.alts}; };
      return S.mejor ? [una(S.mejor, S.mejor.r.exige?.length ? 'La que más se acerca a lo que has pedido' : 'La mejor', 0), ...S.otras.map((x, i) => una(x.o, x.motivo, i + 1))] : []; };
    try { await manda({entrada: e, comparar: r}, o => { if (veta('ctr') && o.r.ok && o.r.controlados_cruzados.length) o.r = {ok: false, motivo: 'perfil', error: 'Entra en espacio controlado y, según tu perfil de piloto, no puedes.'}; L.push(o); cada?.(lista()); }); }
    catch (x) { if (x.parada || !L.length) throw x; nota.push('No se han podido calcular todas las alternativas.'); log(`todas: ${x.message}`, 1); }
    const R = lista(); log(`todas: ${R.length} rutas en ${((Date.now() - ini) / 1000).toFixed(1)} s`); return {rutas: R, nota: nota.join(' ')};
  } catch (x) { log(`todas: ${x.message}`, x.parada ? 0 : 1); return {error: claro(x), ...(x.parada ? {parada: true} : {})}; }
  finally { clearTimeout(tope); w?.terminate(); senal?.removeEventListener('abort', yo); if (fuera3 === yo) fuera3 = null; }
}
let vez = 0, puestaComo = null;      // con qué nombre se ha guardado este resultado
// la ruta calculada, tal como se carga o se guarda: sus puntos, sus altitudes y las velocidades de tu avión
function comoRuta() {
  const R = aRuta(res), P = {'pistalibre-ruta-kt': av.crucero, 'pistalibre-ruta-ckt': av.skt, 'pistalibre-ruta-fpm': av.sfpm, 'pistalibre-ruta-dfpm': av.bfpm, 'pistalibre-ruta-alt': R.alts[0]};
  return {n: `${ori.icao || ori.n} → ${des.icao || des.n}${por.length ? ` por ${por.slice(0, 2).map(nomP).join(' y ')}${por.length > 2 ? '…' : ''}` : ''}, óptima`, ids: R.ids, alts: R.alts, p: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, String(Math.round(v))]))};
}
async function pon() {
  const F = CV().ruta, R = {...comoRuta(), ...(puestaComo ? {n: puestaComo} : {})};
  // va a preparada: la activa ni se entera. En el simulador o en vuelo se abre después la ventana de las rutas, con ⇄
  if (CV().modos?.modo !== 'mapa') { dlg.close(); return CV().rutaSim.ponla(R, () => { F.ponSalida?.(sale); log(`a preparada: ${R.ids.length} puntos`); vista = 'hecha'; CV().rutaSim.abre(); }); }
  F.h.mira('rec'); antes = F.h.hayRec ? F.con('rec', () => F.foto()) : null;
  if (!await F.carga(R)) return mal('No se ha podido poner la ruta en el mapa.');
  F.ponSalida?.(sale); CV().map.fitBounds(L.latLngBounds(F.pts.map(p => [p.lat, p.lon])), {padding: [40, 40]}); log(`puesta en el mapa: ${R.ids.length} puntos`); vista = 'hecha'; pinta(true);
}
function sugiere(k, t) {
  const c = dlg.querySelector(`[data-s="${k}"]`), q = sin(t).trim().split(/\s+/); if (sin(t).trim().length < 2) return c.replaceChildren();
  const L = CV().all.filter(a => !a.usr).map(a => { const s = sin(`${a.icao || ''} ${a.id} ${a.n} ${a.prov || ''}`); return q.every(x => s.includes(x)) ? {a, p: sin(a.icao) === q[0] ? 0 : sin(a.icao).startsWith(q[0]) ? 1 : sin(a.n).includes(` ${q[0]}`) || sin(a.n).startsWith(q[0]) ? 2 : 3} : null; }).filter(Boolean).sort((a, b) => a.p - b.p || (a.a.c === 'heli') - (b.a.c === 'heli')).slice(0, 6);
  c.innerHTML = L.length ? L.map(({a}) => `<button type="button" data-e="${k}" data-id="${esc(a.id)}" title="Elegir ${esc(a.n)}">${esc(nom(a))}</button>`).join('') : `<p>No lo encuentro.${CV().paisCargado?.('FR') ? '' : ' <button type="button" data-a="fr" title="Cargar los campos de Francia">Buscar también en Francia</button>'}</p>`;
}
function monta() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg rodlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation());
  dlg.addEventListener('input', e => { const k = e.target.dataset.c; if (k === 'ori' || k === 'des') { busca[k] = e.target.value; if (k === 'ori') ori = null; else des = null; sugiere(k, e.target.value); } if (k === 'via') { busca.via = e.target.value; sugiereVia(e.target.value); } if (k === 'sale' && e.target.value) { sale = new Date(e.target.value).getTime(); elegida = true; if (movida) { movida = false; dlg.querySelector('.cxojo')?.remove(); } } });
  dlg.addEventListener('click', async e => {
    if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) { const a = CV().byId[b.dataset.id]; if (b.dataset.e === 'ori') ori = a; else des = a; delete busca[b.dataset.e]; parada = false; return pinta(); }
    if (b.dataset.pp) { const k = b.dataset.pp, i = +b.dataset.i; if (k === 'pon') { const p = b.closest('[data-s]')._L[i], q = por.at(-1); if (q?.id === p.id) return mal('Ese punto ya es el último de la lista.'); por.push(p); delete busca.via; } if (k === 'quita') por.splice(i, 1); if (k === 'sube') por.splice(i - 1, 2, por[i], por[i - 1]); if (k === 'ruta') por = enMedio().slice(0, MAXP); if (k === 'ordena') ordena(); parada = false; const y = dlg.scrollTop; pinta(); dlg.scrollTop = y; return; }
    if (b.dataset.p) { const k = b.dataset.p, [x, y, c] = PASO[k]; op[k] = Math.max(x, Math.min(y, Math.round((op[k] + b.dataset.m * c) / c) * c)); const f = b.closest('.ropas'), m = b.dataset.m; f.outerHTML = paso(k); return dlg.querySelector(`[data-p="${k}"][data-m="${m}"]`)?.focus({preventScroll: true}); }
    if (b.dataset.a === 'o3d') { const B = buenas(); return CV().ruta3d.abre(0, {L: B.map(o => ({k: o.k, letra: letra(o.n), t: tit(o), c: o.c, r: o.r})), sel: B.some(o => o.k === opc.sel) ? opc.sel : B[0].k, elige}); }
    if (b.dataset.o) return elige(b.dataset.o);
    if (b.dataset.z) { op.z[b.dataset.z] = b.dataset.v === '1'; for (const x of dlg.querySelectorAll(`[data-z="${b.dataset.z}"]`)) x.setAttribute('aria-pressed', String(x === b)); return; }
    if (b.dataset.g) { op[b.dataset.g] = b.dataset.g === 'margen' ? +b.dataset.v : b.dataset.v; for (const x of dlg.querySelectorAll(`[data-g="${b.dataset.g}"]`)) x.setAttribute('aria-pressed', String(x === b)); return; }
    const a = b.dataset.a; if (!a) return;
    if (a === 'avion') { vista = 'avion'; sigue = false; pinta(true); } else if (a === 'pide') { vista = 'pide'; parada = false; pinta(true); } else if (a === 'guarda') { if (guardaAv()) { if (parada && av.comb || sigue && ori && des) { if (sigue) ajustaHora(); sigue = false; return lanza(); } vista = 'pide'; pinta(true); } }
    else if (a === 'ficha') { const u = av.util; av = {...deFicha(CV().aeronaves.FICHAS.find(f => f.id === b.dataset.f)), bfpm: av.bfpm, techo: av.techo, util: u, comb: av.comb}; pinta(); }
    else if (a === 'piloto') { CV().piloto.abre(); addEventListener('piloto', () => { if (dlg?.open && vista === 'pide') pinta(); }, {once: true}); }
    else if (a === 'calcula') lanza(); else if (a === 'para') { vez++; para(); vista = 'pide'; log('cancelada'); pinta(true); } else if (a === 'abre') { op.z[b.dataset.k] = true; lanza(); } else if (a === 'parada') { parada = true; lanza(); } else if (a === 'm500') { op.margen = 500; lanza(); }
    else if (a === 'pon') pon(); else if (a === 'guardala') { const n = CV().ruta.anade(comoRuta()); if (n) { puestaComo = n; b.disabled = true; b.textContent = 'Guardada'; CV().toast(`Guardada como «${n}».`); } } else if (a === 'cierra') dlg.close(); else if (a === 'vuelve') { const r = antes; antes = null; await CV().ruta.carga({...r, n: 'la de antes'}); vista = 'res'; pinta(true); }
    else if (a === 'fr') { b.disabled = true; b.textContent = 'Cargando…'; const k = b.closest('[data-s]').dataset.s; try { await CV().loadPais('FR'); sugiere(k, busca[k] || ''); } catch (x) { log(`Francia: ${x.message}`, 1); mal('No se han podido cargar los campos de Francia.'); } }
  });
}
function abre() {
  if (!PU) return puente.then(() => abre(), () => CV().toast('No se ha podido cargar el buscador de rutas. ¿Hay conexión? Vuelve a abrir la app.', 6000));
  if (!dlg) monta(); const P = CV().ruta?.pts || [], puesta = CV().ruta?.salidaPuesta || null, f = `${P[0]?.id}|${P.at(-1)?.id}|${puesta}`;
  if (vista !== 'busca') {      // (una búsqueda en marcha no se toca)
    // si en la app has cambiado la ruta o la hora, se empieza con ellas; si no, se queda lo que habías puesto aquí. Un «no» que ya has leído no se vuelve a enseñar
    const nueva = f !== firma; if (nueva || vista === 'hecha' || vista === 'fallo' && visto) { vista = 'pide'; parada = false; busca = {}; }
    if (nueva) { orig = null; movida = false; por = []; const a = campo(P[0]), b = P.length > 1 ? campo(P.at(-1)) : null; if (a) ori = a; if (b) des = b; elegida = !!puesta; if (puesta) sale = puesta; firma = f; }
    if (!elegida && vista === 'pide' || !sale) sale = Math.ceil(CV().ahora() / 3e5) * 3e5;      // la tuya se respeta aunque ya haya pasado; si no has puesto ninguna, ahora
    visto = true;
  }
  sigue = false; if (!dlg.open) dlg.showModal(); pinta(true);
}
// ---------- recalcular una ruta que ya existe ----------
// De la ruta (la de ahora o una guardada) solo se usan el primer campo y el último: lo de en medio lo decide el motor. La que tenías no se toca hasta que pongas la nueva
// sin hora puesta se sale ahora; si así no se llega de día, la próxima mañana a las 10:00, y se dice
function ajustaHora() {
  if (!ori || !des || elegida || movida || !av.crucero) return; const D = CV().sol?.dia?.(des.lat, des.lon, sale), A = CV().sol?.dia?.(ori.lat, ori.lon, sale), t = largo([ori, ...por, des]) / av.crucero * 1.25 * 36e5 + 6e5;
  if (D?.ocaso && A?.orto && (sale < A.orto || sale + t > D.ocaso)) { const d = new Date(sale); if (sale >= A.orto) d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); sale = +d; movida = true; }
}
async function recalcula(r = CV().ruta.foto()) {
  if (!PU) try { await puente; } catch { return CV().toast('No se ha podido cargar el buscador de rutas. ¿Hay conexión? Vuelve a abrir la app.', 6000); }
  const F = CV().ruta, n = r.ids.length; if (n < 2) return CV().toast('Primero hace falta una ruta con salida y llegada.', 5000);
  let P = r.ids.map(F.punto); if (!P[0] || !P[n - 1]) { try { await CV().loadPais('FR'); P = r.ids.map(F.punto); } catch (e) { log(`Francia: ${e.message}`, 1); } }
  const a = campo(P[0]), b = campo(P[n - 1]); const medio = P.slice(1, -1).filter(Boolean); if (a && a === b && medio.length > MAXP) return CV().toast(`Esa ruta vuelve al mismo campo y tiene ${medio.length} puntos por medio. Se puede calcular con ${MAXP} como mucho: quita alguno.`, 8000);      // (si vuelve al mismo campo, sus puntos se conservan: sin ellos no queda ruta)
  if (!dlg) monta(); if (vista === 'busca') { vez++; para(); }
  ori = a; des = b; por = a && a === b ? [...medio] : []; busca = {}; parada = false; res = fallo = null; movida = false; visto = true; sigue = false; vista = 'pide';
  orig = {nm: P.every(Boolean) ? P.slice(1).reduce((s, p, i) => s + CV().km(P[i], p) / 1.852, 0) : 0, k: n - 2, a: a?.id, b: b?.id, medio};
  const Q = F.pts, puesta = F.salidaPuesta || null; firma = `${Q[0]?.id}|${Q.at(-1)?.id}|${puesta}`; elegida = !!puesta; sale = puesta || Math.ceil(CV().ahora() / 3e5) * 3e5;
  ajustaHora();
  log(`recalcular: ${a?.icao || a?.id || '?'} → ${b?.icao || b?.id || '?'}`); if (!dlg.open) dlg.showModal(); pinta(true);
  if (!a || !b) return mal(`Esa ruta ${a ? 'acaba' : 'empieza'} en un punto que no es un campo. Elige ${a ? 'dónde aterrizas' : 'de dónde sales'}.`);
}
// ---------- el ensayo del cursillo ----------
// Con la salida puesta, las opciones de serie y, si el piloto no ha rellenado su avión, uno inventado. Lo que hubiera en la ventana se aparta y vuelve al acabar; nada de esto se guarda en el aparato.
let ensayo = null; const EJEMPLO = {nombre: 'Avión de ejemplo', crucero: 100, lh: 18, skt: 65, sfpm: 700, slh: 25, bfpm: 500, techo: 9500, util: 70};
async function practica(a, t) {
  if (!a) { const e = ensayo; if (!e) return; vez++; para(); if (dlg?.open) dlg.close(); ({op, ori, des, por, sale, vista, res, fallo, antes, parada, busca, elegida, firma, visto, orig, sigue, movida, opc, puestaComo} = e.v); av = lee(KA); CV().ruta.ponSalida?.(e.salida); ensayo = null; return; }
  await puente; if (ensayo) return; if (!dlg) monta(); if (vista === 'busca') vista = 'pide'; vez++; para(); if (opc) opc.hace = false;
  ensayo = {v: {op, ori, des, por, sale, vista, res, fallo, antes, parada, busca, elegida, firma, visto, orig, sigue, movida, opc, puestaComo}, salida: CV().ruta.salidaPuesta || null, ejemplo: faltan().length > 0};
  if (ensayo.ejemplo) av = {...EJEMPLO}; op = {obj: 'tiempo', margen: 1000, colchon: 100, z: zonasDe({})}; ori = a; des = null; por = []; busca = {}; res = fallo = antes = orig = opc = puestaComo = null; parada = sigue = movida = false; elegida = visto = true; vista = 'pide';
  const d = new Date(t); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); sale = +d;      // mañana a las 11: siempre de día y con previsión de viento
  const P = CV().ruta.pts || []; firma = `${P[0]?.id}|${P.at(-1)?.id}|${CV().ruta.salidaPuesta || null}`; if (!dlg.open) dlg.showModal(); pinta(true); log(`ensayo${ensayo.ejemplo ? ', con el avión de ejemplo' : ''}`);
}
CV().rutaOptima = {camino, todas, horaPuesta, estorbos, grupo, deFicha, abre, practica, get datos() { return {ori, des, sale, vista, ensayo: !!ensayo, ejemplo: !!ensayo?.ejemplo}; }, recalcula, evita: () => lee(KO).z ? evita() : null, aRuta, get res() { return res; }, get opc() { return opc; }, get rutas() { return buenas().map(o => ({k: o.k, letra: letra(o.n), t: tit(o), min: o.r.totales.tiempo_min, nm: o.r.totales.distancia_nm, l: o.r.totales.combustible_l, sel: o.k === opc.sel})); }, elige, para};
}
