{
// Consultar en vuelo: un botón, preguntas de palabra (o tocas una de las seis preguntas) y contesta en grande y por voz.
// Lo que ya está en el teléfono lo contesta la app sola, sin internet y al momento: frecuencias, campos cercanos, lo que queda, espacios aéreos, un campo y su tiempo.
// Lo demás se lo pasa a Maverick (asistente.js), si la IA está conectada. Si no entiende algo, lo dice: nunca contesta otra cosa.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), R = Math.PI / 180, FT = 3.28084;
const sin = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
const n0 = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), n1 = v => v < 10 ? v.toFixed(1).replace('.', ',') : n0(v), p3 = b => String(Math.round(b) % 360 || 360).padStart(3, '0');
const nm = (a, b) => CV().km(a, b) / 1.852, rumbo = (a, b) => (Math.atan2(Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R), Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R)) / R + 360) % 360;
const dur = m => m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min`, durV = m => { const q = Math.max(1, Math.round(m)), h = Math.floor(q / 60), r = q % 60; return [h ? `${h} ${h > 1 ? 'horas' : 'hora'}` : '', r || !h ? `${r} ${r === 1 ? 'minuto' : 'minutos'}` : ''].filter(Boolean).join(' y '); };
const horaDe = ms => new Date(ms).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});
const mhz = m => String(m).replace('.', ','), Rd = () => CV().radio, dig = s => Rd().digitos(String(s), false), mhzV = m => dig(String(m).replace(/0+$/, '').replace(/\.$/, '.0'));
const nom = a => Rd().corto(a), millas = d => { const q = d < 10 ? Math.round(d * 10) / 10 : Math.round(d); return `${String(q).replace('.', ' coma ')} ${q === 1 ? 'milla' : 'millas'}`; };
const aTiempo = (p, ms, si) => Promise.race([Promise.resolve(p).catch(() => si), new Promise(r => setTimeout(() => r(si), ms))]);
const avion = () => Rd().avion();
const NOHAY = {t: 'Todavía no hay posición', l: [['', 'Espera a que el GPS te sitúe.']], v: 'Todavía no tengo tu posición.'};

// ---------- lo que sabe contestar sola: {t: título, l: [[grande, pequeño]], v: lo que dice, dir: un campo al que ir} ----------
function frecuencia(a) {
  if (a) { const E = Rd().estCampo(a); return E.length ? {t: `Radio de ${nom(a)}`, l: E.slice(0, 5).map(e => [mhz(e.mhz), Rd().nombreEst(e, false)]), v: E.slice(0, 2).map(e => `${Rd().nombreEst(e, false)}, ${mhzV(e.mhz)}`).join('. ') + '.'} : {t: `Radio de ${nom(a)}`, l: [['Sin frecuencia', 'No consta ninguna en los datos de la app.']], v: `No tengo ninguna frecuencia de ${nom(a)}.`}; }
  const p = avion(); if (!p) return NOHAY; const V = Rd().vivo(p); if (!V) return {t: 'Frecuencia', l: [['Un momento', 'Se están cargando los espacios aéreos. Prueba otra vez.']], v: 'Dame un momento, estoy cargando los datos.'};
  const l = [], v = []; if (V.activa?.e) { l.push([mhz(V.activa.e.mhz), `Ahora: ${Rd().nombreEst(V.activa.e, false)}`]); v.push(`Ahora, ${Rd().nombreEst(V.activa.e, false)}, ${mhzV(V.activa.e.mhz)}`); } else { l.push(['Ninguna', 'Aquí no te corresponde ninguna, según los datos de la app']); v.push('Aquí no te corresponde ninguna'); }
  if (V.sig?.e) { l.push([mhz(V.sig.e.mhz), `Después, en ${n1(V.sig.nm)} NM: ${Rd().nombreEst(V.sig.e, false)}`]); v.push(`Después, en ${millas(V.sig.nm)}, ${Rd().nombreEst(V.sig.e, false)}, ${mhzV(V.sig.e.mhz)}`); }
  return {t: 'Con quién hablar', l, v: v.join('. ') + '.'};
}
const pistasT = a => (a.rw || []).map(r => [r.id, r.len ? `${n0(r.len)} m` : '', r.sfc ? String(r.sfc).toLowerCase() : ''].filter(Boolean).join(', ')).join(' · ');
const cercaDe = p => (CV().all || []).filter(a => CV().catOf(a) !== 'heli' && Math.abs(a.lat - p.lat) < 1 && Math.abs(a.lon - p.lon) < 1.4).map(a => ({a, d: nm(p, a)})).filter(x => x.d < 50).sort((x, y) => x.d - y.d).slice(0, 8);
async function cercano() {
  const p = avion(); if (!p) return NOHAY; const gs = p.gs > 30 ? p.gs : CV().guia.ruta?.kt?.() || 90, L = (await aTiempo(CV().alternos.cercanosDe(p, gs), 2500, null) || cercaDe(p)).slice(0, 3);
  if (!L.length) return {t: 'Campos cercanos', l: [['Ninguno', 'No hay campos a menos de 50 NM en los países que tienes cargados.']], v: 'No tengo ningún campo a menos de 50 millas.'};
  const x = L[0], b = rumbo(p, x.a), r = x.a.rw?.[0];
  return {t: 'Campos más cercanos', l: L.map(q => [`${esc(nom(q.a))} · ${n1(q.d)} NM`, [`rumbo ${p3(rumbo(p, q.a))}°`, dur(q.d / gs * 60), pistasT(q.a) || 'sin datos de pista', q.w ? `viento ${CV().alternos.vTxt(q.w)}` : ''].filter(Boolean).join(' · ')]), v: `${nom(x.a)}, a ${millas(x.d)}, rumbo ${dig(p3(b))}, ${durV(x.d / gs * 60)}.${r ? ` Pista ${Rd().digitos(String(r.id).split('/')[0], false)}${r.len ? `, ${Math.round(r.len)} metros` : ''}.` : ''}`, dir: x.a};
}
function queda() {
  const N = CV().vueloCtl.nav(); if (!N.hay) return NOHAY; if (!N.to) return {t: 'Lo que queda', l: [['Sin ruta activa', 'Activa una ruta, o ve «Directo a» un campo, y te digo distancia y hora.']], v: 'No tienes ninguna ruta activa.'};
  const ah = CV().ahora?.() ?? Date.now(), l = [], v = [], pon = (n, d, m) => { l.push([`${m == null ? '–' : dur(m)} · ${n1(d)} NM`, `${n}${m == null ? ': sin velocidad para calcular la hora' : `, a las ${horaDe(ah + m * 60e3)}`}`]); v.push(`${n}: ${millas(d)}${m == null ? '' : `, ${durV(m)}, a las ${horaDe(ah + m * 60e3)}`}`); };
  if (N.destino !== N.to || N.tramo < N.n) pon(`Siguiente, ${N.to}`, N.d, N.min); pon(`Destino, ${N.destino}`, N.resto, N.minD); return {t: 'Lo que queda', l, v: v.reverse().join('. ') + '.'};
}
const lim = q => { const s = String(q); return s === 'SFC' ? 'el suelo' : s; };
async function espacio() {
  const p = avion(); if (!p) return NOHAY; const E = CV().espacios; await aTiempo(E.ensure?.(), 3000); if (!E.cargado) return {t: 'Espacio aéreo', l: [['No se ha podido cargar', 'Prueba otra vez en un momento.']], v: 'No he podido cargar los espacios aéreos.'};
  const c = cercaDe(p)[0]?.a, t = (CV().elevDe(c) ?? 0) * FT, G = ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], H = E.hits(p.lat, p.lon, G, true).filter(i => i.l && i.u), alt = p.alt ?? 0, den = H.filter(i => E.ftAt(i.l, t) <= alt + 1 && alt < E.ftAt(i.u, t)), enc = H.filter(i => E.ftAt(i.l, t) > alt).sort((a, b) => E.ftAt(a.l, t) - E.ftAt(b.l, t))[0], V = Rd().vivo(p);
  const cl = i => i.c ? `, clase ${i.c}` : '', l = den.slice(0, 3).map(i => [esc(i.n), `${i.c ? `Clase ${i.c} · ` : ''}de ${i.lo} a ${i.hi}${i.f?.length ? ` · ${mhz(i.f[0])}` : ''}`]), v = den.slice(0, 2).map(i => `Estás en ${i.n}${cl(i)}`);
  if (!den.length) { l.push(['Fuera de espacio controlado y de zonas', `a ${n0(alt)} ft, según los datos de la app`]); v.push('No estás dentro de ninguna zona'); }
  if (enc) { l.push([`Encima: ${esc(enc.n)}`, `Empieza a ${enc.lo}${enc.c ? ` · clase ${enc.c}` : ''}`]); v.push(`Por encima tienes ${enc.n}, desde ${lim(enc.lo)}`); }
  if (V?.sig?.it) { const i = V.sig.it; l.push([`En ${n1(V.sig.nm)} NM: ${esc(i.n)}`, `${i.c ? `Clase ${i.c} · ` : ''}de ${i.lo} a ${i.hi}${V.sig.e ? ` · ${mhz(V.sig.e.mhz)}` : ''}`]); v.push(`En ${millas(V.sig.nm)} entras en ${i.n}${cl(i)}`); }
  return {t: 'Espacio aéreo', l, v: v.join('. ') + '.'};
}
// el campo del que se pregunta: el que se ha dicho o, si no, el destino de la ruta activa; sin ruta, el más cercano
function deQuien(a) { if (a) return {a, q: ''}; const P = CV().guia.ruta?.pts || [], d = CV().rutaActiva?.() != null && P.length > 1 && CV().byId[P.at(-1).id]; if (d) return {a: d, q: 'Destino'}; const p = avion(), c = p && cercaDe(p)[0]?.a; return c ? {a: c, q: 'El más cercano'} : null; }
async function campo(a0) {
  const Q = deQuien(a0); if (!Q) return NOHAY; const a = Q.a, p = avion(), d = p && nm(p, a), w = await aTiempo(CV().alternos.viento(a, (CV().ahora?.() ?? Date.now()) + (p?.gs > 30 ? d / p.gs * 3600e3 : 0)), 2500, null), ev = w && CV().pistas.evalua(a, w), e = Rd().estCampo(a).find(x => x.rol !== 'atis'), l = [], v = [nom(a)];
  l.push([pistasT(a) || 'Sin datos de pista', 'Pistas']); if (ev?.rw?.id) { l.push([`Pista ${esc(ev.rw.id)}`, `${w.vrb || w.kt < 3 ? 'La más larga' : 'La más a favor'}; viento: ${CV().alternos.vTxt(w)}`]); v.push(`pista ${dig(ev.rw.id)}${w.vrb || w.kt < 3 ? '' : `, viento ${dig(p3(w.dir))}, ${Math.round(w.kt)} nudos`}`); } else { l.push([w ? CV().alternos.vTxt(w) : 'Sin datos de viento', 'Viento']); if (a.rw?.[0]) v.push(`pista ${dig(String(a.rw[0].id).split('/')[0])}`); }
  if (a.elev != null) { l.push([`${n0(a.elev * FT)} ft`, 'Elevación']); v.push(`elevación ${Math.round(a.elev * FT / 10) * 10} pies`); } else if (a.elevr != null) { l.push([`Suelo a unos ${n0(Math.round(a.elevr * FT / 10) * 10)} ft, según el relieve`, a.elevd ? 'Elevación dudosa' : 'Sin elevación publicada']); v.push(`${a.elevd ? 'elevación dudosa' : 'sin elevación publicada'}; el terreno está a unos ${Math.round(a.elevr * FT / 10) * 10} pies`); } if (e) { l.push([mhz(e.mhz), Rd().nombreEst(e, false)]); v.push(`${Rd().nombreEst(e, false)}, ${mhzV(e.mhz)}`); }
  return {t: `${Q.q ? `${Q.q}: ` : ''}${nom(a)}${d ? ` · ${n1(d)} NM` : ''}`, l, v: v.join(', ') + '.', dir: a};
}
async function tiempo(a0) {
  const Q = deQuien(a0); if (!Q) return NOHAY; const a = Q.a, M = CV().metar, md = await aTiempo(M.data(), 3000, null), ah = CV().ahora?.() ?? Date.now(), l = [], v = [];
  const e = (md?.estaciones || []).filter(s => s.lat != null && s.metar).map(s => ({s, d: nm(a, {lat: +s.lat, lon: +s.lon})})).filter(x => x.d < 30).sort((x, y) => x.d - y.d)[0];
  // (escrito va entero; de viva voz, solo lo que decide: viento, visibilidad, fenómenos, nubes y QNH, sin paréntesis)
  if (e) { const L = window.WXDEC?.decodeMetar(e.s.metar)?.lines || [e.s.metar], ed = String(M.ago(+e.s.t)); l.push([esc(L[0]), esc(L.slice(1).join(' '))]); l[0][1] += `${L.length > 1 ? '<br>' : ''}METAR de ${esc(e.s.n || e.s.id)}${e.d > 1 ? `, a ${n1(e.d)} NM` : ''} · ${esc(ed)}`; v.push(`${e.s.n || e.s.id}, ${ed.replace(/\bmin\b/, 'minutos').replace(/\b1 h\b/, '1 hora').replace(/\bh\b/, 'horas')}. ${L.filter(x => !/^(Temperatura|Falta|Hielo|Observado)/i.test(x)).join(' ').replace(/\s*\([^)]*\)/g, '')}`); }
  const w = CV().vientos?.punto?.(a.lat, a.lon, ah, null); if (w) { l.push([w.vrb || w.dir == null ? `Variable, ${w.kt} kt` : `${p3(w.dir)}° / ${w.kt} kt`, `Viento previsto ahora en ${esc(nom(a))}`]); if (!e) v.push(`Viento previsto en ${nom(a)}: ${w.vrb || w.dir == null ? 'variable' : dig(p3(w.dir))}, ${Math.round(w.kt)} nudos`); }
  if (!l.length) return {t: `Tiempo en ${nom(a)}`, l: [['Sin datos', 'No hay METAR a menos de 30 NM ni previsión guardada. Hace falta internet para traerlos.']], v: `No tengo datos del tiempo en ${nom(a)}.`};
  return {t: `Tiempo en ${nom(a)}`, l, v: v.join('. ').replace(/\.+\s*$/, '') + '.', dir: null};
}
const PRE = [['frec', 'radio', '¿Con quién hablo?', frecuencia, 'La frecuencia de ahora y la siguiente'], ['cerca', 'yo', '¿Dónde aterrizo?', cercano, 'Los tres campos más cercanos'], ['queda', 'reloj', '¿Cuánto queda?', queda, 'Distancia y hora al siguiente punto y al destino'],
  ['esp', 'esp', '¿Qué zona es?', espacio, 'El espacio aéreo en el que estás, el de encima y el siguiente'], ['campo', 'vuelo', 'Datos del destino', campo, 'Pistas, viento, elevación y frecuencia'], ['met', 'meteo', '¿Qué tiempo hay?', tiempo, 'METAR y viento previsto en el destino'], ['cam', 'cam', 'Ver cámaras', null, 'La cámara del destino y las de los campos que tienes cerca']];

// ---------- entender la pregunta ----------
const RX = [['cam', /\b(camara|camaras|webcam|webcams)\b/], ['queda', /\b(cuanto|que|cuantas millas|cuantos minutos)\b.*\b(queda|quedan|falta|faltan)\b|\b(cuando|a que hora)\b.*\b(llego|llegamos|llegare|llegaremos)\b|\bcuanto tardo\b/], ['frec', /\b(frecuencia|frecuencias|con quien (hablo|hablamos)|a quien (llamo|llamamos)|que radio)\b/], ['cerca', /\b(cercano|cercanos|cercana|mas cerca|donde (aterrizo|puedo aterrizar|aterrizamos|bajo)|alternativo|alternativos|emergencia)\b/],
  ['met', /\b(tiempo|viento|metar|taf|nubes|visibilidad|techo|lluvia)\b/], ['esp', /\b(espacio|espacios|zona|zonas|ctr|tma|cta|donde estoy|donde estamos)\b/], ['campo', /\b(pista|pistas|elevacion|datos|ficha|destino)\b/]];
const VACIAS = new Set(('camara camaras webcam webcams ensena ensename ensenanos muestra muestrame ver veamos vemos quiero pon ponme abre que cual cuales cuanto cuanta cuantas cuantos cuando donde quien como a al ahora aqui alli antes aterrizar aterrizamos aterrizo aereo aereos aeropuerto aerodromo bajo campo campos cerca cercano cercanos cercana con da dame datos de del despues dime el en encima entro es esta estan estamos este esto estoy ficha frecuencia frecuencias ha hablamos hablo hace hacer hasta hay hora la las le llamamos llamo llegamos llego llegar llegare llegaremos lo los mas me metar mi millas minutos misma necesito nos o para pista pistas por porfa favor puedo punto queda quedan falta faltan radio ruta se siguiente sobre son soy su sus tardo tenemos tengo tiene tiempo tienes toca un una uno usar uso va vamos voy y ya zona zonas espacio espacios ctr tma cta taf viento nubes visibilidad techo lluvia alternativo alternativos emergencia elevacion destino maverick oye hola esa ese esta previsto prevision previsión torre').split(' '));
const GEN = new Set('aeroclub aerodromo aeropuerto airport campo vuelo vuelos ultraligeros ultraligero club base aerea helipuerto escuela centro deportivo ulm san santa santo villa nueva nuevo pista'.split(' '));
function campoDicho(t) {
  const T = ` ${sin(t)} `, p = avion(), lejos = a => p ? nm(p, a) : 0; let b = null; const mira = (a, k, x) => { if (k.length < 4 || VACIAS.has(k) || !T.includes(` ${k} `)) return; const d = lejos(a), v = x + k.length; if (!b || v > b.v || v === b.v && d < b.d) b = {a, v, d, k}; };
  for (const a of CV().all || []) { if (CV().catOf(a) === 'heli') continue; if (a.icao) mira(a, sin(a.icao), 100); const n = sin(nom(a)); mira(a, n, 50); if (a.mun) mira(a, sin(a.mun), 20); for (const w of n.split(' ')) if (w.length > 4 && !GEN.has(w)) mira(a, w, 0); }
  return b;
}
// {k: qué se pregunta, a: el campo dicho, resto: palabras que no se han entendido}
function entiende(t) { const s = sin(t), k = RX.find(([, r]) => r.test(s))?.[0] || null, c = campoDicho(t), de = new Set((c?.k || '').split(' ')); return {k, a: c?.a || null, resto: s.split(' ').filter(w => w && !VACIAS.has(w) && !de.has(w))}; }

// ---------- el panel ----------
let el = null, vez = 0, oye = false;
const boca = t => { if (localStorage.getItem('pistalibre-ia-voz') !== '0') { CV().voz?.calla('maverick'); CV().voz?.di(t.slice(0, 700), {tipo: 'maverick', sinSub: true}); } };
function crea() {
  el = document.createElement('section'); el.className = 'consulta'; el.hidden = true; el.setAttribute('aria-label', 'Consultar');
  el.innerHTML = `<header><button type="button" class="cqoye" title="Preguntar de palabra">${CV().ic('radio', 24)}<span>Preguntar</span></button><button type="button" class="cqx" title="Cerrar" aria-label="Cerrar">✕</button></header><div class="cqres" role="status" aria-live="polite" hidden></div><div class="cqops">${PRE.map(([k, i, t, , d]) => `<button type="button" data-k="${k}" title="${d}">${CV().ic(i, 22)}<span>${t}</span></button>`).join('')}</div>`;
  document.body.append(el); if (window.L) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('cqx')) return cierra(); if (b.classList.contains('cqoye')) return oye ? calla() : escucha(); if (b.dataset.k) { calla(); return contesta(b.dataset.k); } if (b.dataset.dir) { const a = CV().byId[b.dataset.dir]; cierra(); if (a) CV().ordenes.dedo('directo.ir', {sitio: a}); } });
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') cierra(); });
}
const pintaOye = () => { const b = el.querySelector('.cqoye'); b.classList.toggle('on', oye); b.setAttribute('aria-pressed', String(oye)); b.querySelector('span').textContent = oye ? 'Dejar de escuchar' : 'Preguntar'; b.title = oye ? 'Dejar de escuchar' : 'Preguntar de palabra'; };
function pinta(r) { const c = el.querySelector('.cqres'); c.hidden = !r; el.classList.toggle('conres', !!r); if (!r) return; c.innerHTML = `<h2>${esc(r.t)}</h2>${r.l.map(([g, p]) => `<p><b>${g}</b>${p ? `<small>${p}</small>` : ''}</p>`).join('')}${r.dir && CV().vueloCtl?.hay ? `<button type="button" data-dir="${esc(r.dir.id)}" title="Poner rumbo directo a ${esc(nom(r.dir))}. Deja la ruta que llevas">Directo a ${esc(nom(r.dir))}</button>` : ''}`; c.scrollTop = 0; }
async function contesta(k, a, habla) {
  if (k === 'cam') { const Q = deQuien(a || null); CV().log?.('consulta', `cámaras · ${habla ? 'de palabra' : 'tocando'}`); cierra(); return CV().camaras.vuelo(Q?.a, avion(), a ? nom(a) : Q?.q); }
  const mia = ++vez, f = PRE.find(x => x[0] === k); let r; CV().log?.('consulta', `${f[2]} · ${habla ? 'de palabra' : 'tocando'}`);
  try { r = await f[3](a || null); } catch (e) { console.error('consulta', e); CV().log?.('consulta', `${k}: ${e.message}`, 2); r = {t: f[2], l: [['No he podido mirarlo', esc(e.message)]], v: 'No he podido mirarlo.'}; }
  if (mia !== vez || el.hidden) return; pinta(r); boca(r.v);
}
async function pregunta(t) {
  const q = entiende(t); if (!q.k && q.a && !q.resto.length) q.k = 'campo'; if (q.k && !q.resto.length) return contesta(q.k, q.a, true);
  // lo que no es una de las seis, o trae algo que no se ha entendido, a Maverick
  const mia = ++vez, ia = window.Conexion?.estado === 'lista', dice = `Has dicho: «${t}»`; CV().log?.('consulta', ia && navigator.onLine ? 'a Maverick' : 'sin respuesta: ni es de las seis ni hay IA');
  if (!ia || !navigator.onLine) { const r = {t: 'No sé contestar a eso', l: [[ia ? 'Sin internet no puedo preguntar a Maverick' : 'Para eso hace falta la IA, y no está conectada', `${esc(dice)}. Toca una de estas preguntas: esas las contesto siempre.`]], v: ia ? 'Sin internet, a eso no sé contestarte.' : 'A eso no sé contestarte sin la IA.'}; pinta(r); return boca(r.v); }
  pinta({t: 'Maverick', l: [['Pensando…', esc(dice)]]}); const x = await CV().asistente.dile(t, true, true); if (mia !== vez || el.hidden) return;
  pinta({t: 'Maverick', l: [[esc(x?.texto || x?.error || 'Te contesta mientras lleva el avión.'), esc(dice)]]}); if (x?.error) boca('No he podido contestarte.');
}
let turno = 0;
const calla = () => { turno++; if (!oye) return; oye = false; CV().voz?.escucha(false); CV().oido.para?.(); pintaOye(); };
const MAL = {'not-allowed': 'Falta el permiso del micrófono', 'service-not-allowed': 'Este navegador no deja usar el dictado', 'audio-capture': 'No encuentro ningún micrófono', network: 'El dictado necesita internet', 'no-speech': 'No te he oído'};
async function escucha() {
  if (oye) return; if (!CV().oido?.hay?.()) return pinta({t: 'Aquí no hay dictado por voz', l: [['', 'Toca una de estas preguntas.']]});
  const mia = ++turno; vez++; oye = true; CV().voz?.calla('maverick'); CV().voz?.escucha(true); pintaOye(); let t = '', m = '';
  const una = off => CV().oido('es-ES', '', true, off);
  try { t = await una(!navigator.onLine); } catch (e) { m = String(e?.message || e || ''); if (mia === turno && navigator.onLine && /conexi|network/i.test(m)) { try { t = await una(true); m = ''; } catch (e2) { m = String(e2?.message || e2 || ''); } } }
  if (mia !== turno) return; oye = false; CV().voz?.escucha(false); pintaOye(); if (el.hidden) return; t = String(t || '').trim(); if (t) return pregunta(t);
  if (!/cancel|abort/i.test(m)) { const [, a, b] = m.match(/^(.*?)\. (.+)$/s) || [null, m.replace(/\.$/, ''), 'Inténtalo otra vez.']; pinta({t: MAL[m] || a || 'No te he oído', l: [['', esc(`${b} O toca una de estas preguntas.`)]]}); }
}
function abre(callado) { if (!el) crea(); el.hidden = false; document.body.classList.add('conconsulta'); pinta(null); pintaOye(); for (const b of document.querySelectorAll('.cqbtn')) b.setAttribute('aria-expanded', 'true'); if (callado !== true && CV().oido?.hay?.()) escucha(); }
function cierra() { if (!el) return; calla(); vez++; CV().voz?.calla('maverick'); el.hidden = true; document.body.classList.remove('conconsulta'); for (const b of document.querySelectorAll('.cqbtn')) b.setAttribute('aria-expanded', 'false'); }
CV().consulta = {abre, cierra, pregunta, entiende, get abierta() { return !!el && !el.hidden; }, get oyendo() { return oye; }};
}
