{
// La radio del simulador, sin IA (encargo de Agustín, 29/12/2026): se habla con el controlador de cada espacio y con los otros pilotos, tocando lo que se quiere decir (o diciéndolo por el 🎤).
//  · Con controlador (CTR, TMA, torre): hay que llamar antes de entrar. Autoriza o no según la clase del espacio, pide la colación y no la da por buena si falta o cambia algo, avisa del tráfico, dice
//    si te metes sin permiso y te pasa a la siguiente frecuencia al salir.
//  · Con AFIS: informa (viento, pista, tráfico), no autoriza.
//  · En un campo sin torre: contestan los aviones simulados que estén en su circuito o llegando, según dónde estén de verdad, y después lo hacen: esperan fuera de la pista, alargan o te siguen.
// Quién habla: mientras no toques nada, el avión hace tus llamadas («Mis llamadas»). En cuanto dices algo tú, la radio es tuya hasta acabar el vuelo.
// Las reglas del espacio: clase A, no se entra en VFR; B, C y D, con autorización (SERA.6001 y su apéndice 4). La fraseología, como en radio.js. Es un ejercicio de escuela: manda el controlador de verdad.
const CV = () => window.CV, R = () => CV().radio, S = () => CV().simEstado?.(), esc = t => CV().esc(String(t ?? '')), nm = (a, b) => CV().km(a, b) / 1.852, rad = d => d * Math.PI / 180;
const uno = l => l[Math.floor(Math.random() * l.length)], mil = v => (Math.round(v / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'}), g3 = v => String(Math.round(v / 10) * 10 % 360 || 360).padStart(3, '0');
const LADO = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'], rumbo = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos(rad(a.lat)), b.lat - a.lat) * 180 / Math.PI + 360) % 360, hacia = r => LADO[Math.round(r / 45) % 8];
const cs = () => R().miIndicativo(), llano = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const viento = w => w && w.kt >= 1 ? `viento ${g3(w.dir)} grados ${Math.round(w.kt)} nudos` : 'viento en calma', clave = it => it.n;
// «SALAMANCA CTR» → «el CTR de Salamanca»; «MADRID TMA 13» → «el TMA 13 de Madrid»; lo que no tenga esa forma, tal cual
const mayus = t => t.toLowerCase().replace(/(^|[\s/-])(?!de |del |la |el )(\p{L})/gu, (_, a, b) => a + b.toUpperCase()), zona = n => { const m = n.replace(/^LE[A-Z]{2} /, '').match(/^(.+?) (CTR|TMA|CTA|ATZ|RMZ)\b\s*(.*)$/i); return m ? `el ${m[2]}${m[3] ? ` ${m[3]}` : ''} de ${mayus(m[1])}` : n; };

// ---------- lo que ha pasado en este vuelo ----------
// mia: la radio la lleva el piloto. ses: por estación, si ya se ha hablado y qué ha autorizado. esp: la colación que se espera. dicho: lo ya notificado en este tramo del circuito
let callo = 0, mia = false, ses = new Map(), esp = null, dicho = '', avisos = new Map(), dentro = null, vuelo = 0, ult = 0, ops = [], V = null, qnh = null;
const nuevo = () => { mia = false; ses = new Map(); esp = null; pok = null; dicho = ''; avisos = new Map(); dentro = null; };
const de = e => { const k = e.mhz + e.base; if (!ses.has(k)) ses.set(k, {aut: new Set(), cto: false}); return ses.get(k); };
const una = (k, ms = 180e3) => { const t = avisos.get(k); if (t && Date.now() - t < ms) return false; avisos.set(k, Date.now()); return true; };
// el QNH: el del METAR más cercano. Si no lo hay, el controlador no lo dice: no se inventa
let metar = [], metarT = 0;
async function pideMetar() { metarT = Date.now(); try { metar = (await CV().metar?.data?.())?.estaciones || []; } catch (e) { CV().log?.('radio', `sin METAR para el QNH de la radio: ${e.message}`, 1); } }
function ponQnh(s) { if (Date.now() - metarT > 300e3) pideMetar(); const L = metar.filter(m => m.q && m.lat != null && Date.now() / 1000 - m.t < 3 * 3600).sort((a, b) => nm(a, s) - nm(b, s)); qnh = L[0] && nm(L[0], s) < 80 ? Math.round(L[0].q) : null; }
const tq = () => qnh ? `, QNH ${qnh}` : '';

// ---------- dónde estás y con quién toca hablar ----------
function mira() {
  const s = S(); if (!s) return null; const v = R().vivo({lat: s.lat, lon: s.lon, alt: s.alt, trk: s.trk ?? s.hdg, gs: s.gs}); if (!v) return null;
  const lim = Math.max(6, (s.gs || 90) * 5 / 60), manda = it => it && R().pide(it) !== 'inf', sig = v.sig && v.sig.nm <= (v.sig.a ? 10 : lim) ? v.sig : null;
  // antes de entrar en lo controlado se habla con el que viene; si no, con el de aquí
  const pend = sig && (sig.a || manda(sig.it)) && !de(sig.e).cto && !(v.activa?.it && manda(v.activa.it) && !de(v.activa.e).cto) ? sig : null, q = pend || v.activa || (s.suelo ? null : sig);
  const campo = q?.a || CV().campoCerca?.(s, 6) || null; if (!q && !campo) return {s, campo: null, aqui: v.aqui || []};
  const e = q?.e || R().estCircuito(campo) || {rol: 'auto', base: R().corto(campo), mhz: '', campo}; return {s, e, it: q?.it || null, a: q?.a || null, campo, viene: !!pend, nm: pend?.nm ?? null, aqui: v.aqui || []};
}
const pista = c => CV().simPista?.(c)?.id || null, mano = (c, p) => CV().circuitoLado?.(c, p) === 'D' ? 'derecha' : 'izquierda', dest = () => CV().guia.ruta?.pts?.at(-1) || null;
const sitio = (s, ref) => { if (!ref) return `rumbo ${g3(s.trk ?? s.hdg)} grados`; const d = nm(s, ref); return d < 1.2 ? `sobre ${R().corto(ref)}` : `a ${Math.round(d)} millas al ${hacia(rumbo(ref, s))} de ${R().corto(ref)}`; };
// el campo desde el que se da la posición: el suyo, el destino o el más cercano
const refe = (s, c) => c || dest() || (CV().all || []).filter(a => a.n && Math.abs(a.lat - s.lat) < 1 && Math.abs(a.lon - s.lon) < 1.3 && CV().catOf?.(a) !== 'heli').sort((a, b) => nm(a, s) - nm(b, s))[0];
const avion = () => CV().aeronaves.actual.corto, tipoDe = e => e.rol === 'twr' || e.rol === 'app' ? 'atc' : e.rol === 'afis' ? 'afis' : 'auto';
// el campo al que va: el de esta estación, si es el final de la ruta o es el que está cerca
const mio = v => { const d = dest(); return v.campo && (d?.id === v.campo.id || !d || !CV().rutaActiva || nm(v.s, v.campo) < 4) ? v.campo : null; };

// en qué tramo del circuito vas: lo sabe el piloto automático; a mano, se mide por dónde vas y hacia dónde
function tramoDe(s, c) {
  if (s.fase) return s.fase; const w = !s.suelo && c && CV().simPista?.(c); if (!w?.o || nm(s, w.o) > 5) return '';
  const h = rad(w.hdg), x = (s.lon - w.o.lon) * 60 * Math.cos(rad(w.o.lat)), y = (s.lat - w.o.lat) * 60, k = CV().circuitoLado?.(c, w.id) === 'D' ? 1 : -1, m = (w.L || 500) / 3704, alo = x * Math.sin(h) + y * Math.cos(h), lat = (x * Math.cos(h) - y * Math.sin(h)) * k, dif = ((s.trk ?? s.hdg) - w.hdg + 540) % 360 - 180;
  const alto = s.alt - (CV().elevDe(c) || 0) * 3.28084; if (alto > 1900) return '';
  if (Math.abs(dif) < 30 && alo < -m && alo > -4 && Math.abs(lat) < .3) return 'final'; if (Math.abs(dif) > 150 && lat > .25 && lat < 2 && alo < 1.5 && alo > -2) return 'viento en cola';
  return Math.abs(dif + k * 90) < 35 && alo < -m && alo > -3.5 && lat > .15 && lat < 2 ? 'base' : '';
}
// ---------- hablar ----------
const voz = t => t.replace(/pista (\d)(\d)/g, (_, a, b) => `pista ${R().digitos(a + b, false)}`).replace(/QNH (\d{4})/g, (_, q) => `QNH ${R().digitos(q, false)}`).replace(/(responda|respondiendo) (\d{4})/g, (_, r, q) => `${r} ${R().digitos(q, false)}`).replace(/(\d{3})[.,](\d{3})/g, (_, a, b) => `${R().digitos(`${a}.${b.replace(/0+$/, '') || '0'}`, false)}`).replace(/\b([A-Z]{2})-([A-Z]{3})\b/g, (_, a, b) => R().deletrea(a + b, false)).replace(/(\d{3}) grados/g, (_, g) => `${R().digitos(g, false)} grados`).replace(/(\d)\.(\d{3}) pies/g, '$1$2 pies');
const muda = () => (CV().simX?.x || 1) > 5;
function digo(e, txt) { const est = e.mhz || e.campo ? R().nombreEst(e, false) : `${e.base} tráfico`, t = `${est}, ${cs()}, ${txt}${/[?.]$/.test(txt) ? '' : '.'}`; if (callo) { ult = Date.now(); return; } R().anota('tu', t); CV().juntos?.radio?.(cs(), t, voz(t)); if (!muda()) R().di(voz(t), 'es', {tipo: 'tu', ver: t}); ult = Date.now(); }
function atc(e, txt, col = null, otro = cs()) {
  const est = R().nombreEst(e, false), t = `${otro}, ${txt}.`; R().anota('atc', t, est); if (!muda()) R().di(voz(t), 'es', {tipo: 'atc', quien: est, ver: t}); ult = Date.now();
  if (col) esp = {e, items: col, t: Date.now(), n: 0, al: null}; pintaOps(); return t;
}
function piloto(o, txt) { const t = `${cs()}, ${o.cs}, ${txt}.`; R().anota('otro', t, o.cs); if (!muda()) R().di(voz(t), 'es', {tipo: 'piloto', quien: o.cs, ver: t}); ult = Date.now(); }
const nota = t => R().anota('nota', t);
const luego = (f, ms) => { const n = vuelo; setTimeout(() => { if (n === vuelo && S()) f(); }, ms ?? 1500 + Math.random() * 1500); };

// ---------- la colación ----------
// items: [{k: qué es, v: como se dice, mal: el mismo dato cambiado}]
const frase = L => L.map(x => x.v).join(', '), otroNum = (v, d) => v.replace(/\d+(?=\D*$)/, n => String(+n + d).padStart(n.length, '0'));
function opsColacion() {
  const L = esp.items; if (!esp.al) { const conMal = L.filter(x => x.mal); esp.f0 ??= Math.floor(Math.random() * L.length);
    const sin = L.length > 1 ? L.filter((_, i) => i !== esp.f0) : null, m = conMal.length ? uno(conMal) : null;
    esp.al = [{t: frase(L), ok: 1}, ...(sin ? [{t: frase(sin), falta: L[esp.f0]}] : [{t: 'Recibido', falta: L[0]}]), ...(m ? [{t: frase(L.map(x => x === m ? {...x, v: x.mal} : x)), cambia: m}] : [])].sort(() => Math.random() - .5); }
  return esp.al.map(a => ({t: `${a.t.charAt(0).toUpperCase()}${a.t.slice(1)}, ${cs()}`, hace: () => colaciona(a)}));
}
function colaciona(a) {
  const E = esp; R().anota('tu', `${a.t.charAt(0).toUpperCase()}${a.t.slice(1)}, ${cs()}.`); if (!muda()) R().di(voz(`${a.t}, ${cs()}.`), 'es', {tipo: 'tu', ver: `${a.t}, ${cs()}.`}); ult = Date.now(); E.al = null; E.t = Date.now(); E.n++;
  if (a.ok) { esp = null; E.bien?.(); luego(() => atc(E.e, 'correcto'), 1600); }
  else { esp = E; luego(() => atc(E.e, a.cambia ? `negativo, ${a.cambia.v.replace('respondiendo', 'responda')}. Colacione` : `colacione ${a.falta.k}`), 1600); nota(a.cambia ? `Has repetido mal ${a.cambia.k}. Por eso se colaciona: para que el controlador lo pille.` : `Te ha faltado ${a.falta.k}. Se repiten siempre las autorizaciones, la pista, el QNH, las altitudes, el código y las frecuencias.`); }
  pintaOps();
}
const pideCol = (e, txt, items, bien) => { atc(e, txt, items); esp.bien = bien; pintaOps(); };

// ---------- con controlador ----------
const iQnh = () => qnh ? [{k: 'el QNH', v: `QNH ${qnh}`, mal: `QNH ${qnh + uno([-10, 10, 2])}`}] : [], iPista = p => ({k: 'la pista', v: `pista ${p}`, mal: `pista ${String((+p.slice(0, 2) + 18 - 1) % 36 + 1).padStart(2, '0')}${p.slice(2)}`});
const codigo = () => { let c; do c = Array.from({length: 4}, () => Math.floor(Math.random() * 8)).join(''); while (/^(7[567]..|0000|7000|2000)$/.test(c)); return c; };
const frecTxt = m => m.replace('.', ',');
function entrar(v, aterriza) {
  const {e, it, s, campo} = v, st = de(e), c = aterriza ? mio(v) || campo : null; digo(e, `${avion()}, ${sitio(s, refe(s, campo))}, ${mil(s.alt)} pies, solicito ${aterriza ? 'entrar para aterrizar' : `cruzar ${it ? zona(it.n) : 'la zona'}`}`); st.cto = true;
  luego(() => {
    if (it?.c === 'A') { st.no = 1; atc(e, `negativo, no puedo autorizarle VFR en espacio de clase A. Manténgase fuera, por debajo de ${it.lo.replace(' AMSL', '').replace(' ft', ' pies')}`, [{k: 'que te mantienes fuera', v: `me mantengo fuera, por debajo de ${it.lo.replace(' AMSL', '').replace(' ft', ' pies')}`}]); nota('En clase A no se vuela en VFR, ni con permiso. Se pasa por debajo o se rodea.'); return; }
    const p = c && pista(c), sq = e.rol === 'app' ? codigo() : null, L = [{k: 'la autorización', v: c ? 'autorizado a entrar' : 'autorizado a cruzar'}, ...(c ? [] : [{k: 'la altitud', v: `a ${mil(s.alt)} pies o inferior`, mal: `a ${mil(s.alt + 500)} pies o inferior`}]), ...(p ? [iPista(p)] : []), ...iQnh(), ...(sq ? [{k: 'el código', v: `respondiendo ${sq}`, mal: `respondiendo ${otroNum(sq, sq.endsWith('7') ? -1 : 1)}`}] : [])];
    const tr = traf(v)[0]; pideCol(e, `${frase(L).replace('respondiendo', 'responda')}${c ? `. Notifique viento en cola ${mano(c, p)}` : '. Notifique abandonando la zona'}${tr ? `. Tráfico: ${dondeTraf(s, tr)}` : ''}`, L, () => { if (it) st.aut.add(clave(it)); st.todo = 1; if (c) st.ate = c; });
  });
}
// los aviones simulados de alrededor, del más cercano al más lejano
const traf = (v, lim = 6) => (CV().trafSim?.lista || []).filter(o => !o.tierra && nm(o, v.s) < lim && Math.abs(o.ft - v.s.alt) < 1500).sort((a, b) => nm(a, v.s) - nm(b, v.s));
const dondeTraf = (s, o) => { const h = Math.round(((rumbo(s, o) - (s.hdg ?? s.trk) + 360) % 360) / 30) % 12 || 12, d = Math.max(1, Math.round(nm(s, o))), z = o.ft - s.alt; return `${o.tipo}, a sus ${h}, a ${d} ${d === 1 ? 'milla' : 'millas'}, ${Math.abs(z) < 200 ? 'a su misma altitud' : `${mil(Math.abs(z))} pies por ${z > 0 ? 'encima' : 'debajo'}`}`; };
function notifica(v, tramo) {
  const {e, s} = v, c = mio(v) || v.campo, p = pista(c), at = tipoDe(e); if (!c || !p) return; const m = mano(c, p); dicho = `${c.id}|${tramo}`;
  digo(e, {cola: `viento en cola ${m}, pista ${p}`, base: `base ${m}, pista ${p}`, final: `final, pista ${p}, para aterrizar`, entro: `entrando en pista ${p} para despegar`, listo: `en el punto de espera de la pista ${p}, listo para salir`, libre: `pista ${p} libre`, sale: `despegando de la pista ${p}, salida hacia el ${hacia(s.hdg)}`, vert: `cruzando la vertical, ${mil(s.alt)} pies, para viento en cola ${m}, pista ${p}`, llego: `${avion()}, ${sitio(s, c)}, ${mil(s.alt)} pies, para aterrizar`}[tramo]);
  if (at === 'auto') return contestan(v, c, tramo); de(e).cto = true;
  const del = (CV().trafSim?.lista || []).filter(o => o.campo?.id === c.id && ['final', 'base'].includes(o.fase)), w = viento(s.w);
  if (at === 'afis') { const t = del[0]; return luego(() => atc(e, `recibido. Pista ${p} en uso, ${w}${tq()}${t ? `. Tráfico: ${t.tipo} en ${t.fase}` : '. Sin tráfico notificado'}`)); }
  luego(() => tramo === 'final' ? pideCol(e, `${w}, autorizado a aterrizar, pista ${p}`, [{k: 'la autorización', v: 'autorizado a aterrizar'}, iPista(p)]) : tramo === 'entro' || tramo === 'listo' ? del.length ? atc(e, `mantenga en el punto de espera, tráfico: ${del[0].tipo} en ${del[0].fase}`) : pideCol(e, `${w}, autorizado a despegar, pista ${p}`, [{k: 'la autorización', v: 'autorizado a despegar'}, iPista(p)], () => { pok = {a: c.id, t: Date.now()}; }) : tramo === 'cola' ? atc(e, del.length ? `número ${del.length + 1}, detrás de ${del.at(-1).tipo} en ${del.at(-1).fase}. Notifique tráfico a la vista` : 'número uno, notifique final') : tramo === 'libre' ? atc(e, 'recibido, buen vuelo') : tramo === 'llego' ? entrarYa(v, c, p) : atc(e, 'recibido, notifique final'));
}
const entrarYa = (v, c, p) => pideCol(v.e, `entre en viento en cola ${mano(c, p)}, pista ${p}${tq()}`, [{k: 'el tramo', v: `viento en cola ${mano(c, p)}`}, iPista(p), ...iQnh()]);

// ---------- los otros pilotos, en un campo sin torre: contestan según dónde están, y lo hacen ----------
function contestan(v, c, tramo) {
  const L = (CV().trafSim?.lista || []).filter(o => o.campo?.id === c.id && o.que !== 'travesia' && nm(o, c) < 9), p = pista(c), a = f => L.filter(o => f.includes(o.fase)), d = o => `${Math.max(1, Math.round(nm(o, c)))} ${nm(o, c) < 1.5 ? 'milla' : 'millas'}`;
  const cab = L.find(o => o.tierra && o.fase === 'en cabecera'), fin = a(['final'])[0], bas = a(['base'])[0], col = a(['viento en cola', 'entrando en viento en cola', 'viento cruzado'])[0] || L.find(o => !o.tierra && o.fase === 'despegando'), lle = a(['llegando', 'cruzando la vertical', 'bajando al circuito'])[0]; let n = 0;
  const di = (o, t, f) => { if (!o || n > 1) return; n++; const k = n; luego(() => { piloto(o, t); f?.(); }, 1200 + k * 5200 - 4000 * (k === 1)); };
  const espera = o => { o.espera = Math.max(o.espera || 0, 90); }, cede = (o, s = 90) => { o.cede = (CV().ahora?.() ?? Date.now()) + s * 1e3; };
  if (tramo === 'final' || tramo === 'base') { di(cab, `recibido, espero fuera de la pista ${p}`, () => espera(cab)); di(tramo === 'final' ? bas || col : col, 'te tengo a la vista, voy detrás de ti', () => { const o = tramo === 'final' ? bas || col : col; cede(o); if (o === col) CV().trafSim.alarga(o); }); if (tramo === 'base' && fin) di(fin, `estoy yo en final, pista ${p}. Te aviso con la pista libre`); }
  else if (tramo === 'cola') { di(bas || fin, `voy delante, en ${(bas || fin)?.fase}`); di(lle, 'recibido, entro detrás de ti', () => cede(lle, 120)); di(col, 'te tengo a la vista, alargo el viento en cola', () => CV().trafSim.alarga(col)); di(cab, `en cabecera de la pista ${p}, salgo ya, antes de tu base`); }
  else if (tramo === 'entro' || tramo === 'listo') { if (fin || bas) { di(fin || bas, `estoy en ${(fin || bas).fase}, pista ${p}. ¿Puedes esperar?`); nota('Hay alguien en final o en base: espera fuera de la pista hasta que aterrice y la deje libre.'); } else di(col || lle, `recibido, estoy ${col ? 'en viento en cola' : `llegando, a ${d(lle)}`}: sal tranquilo`); }
  else if (tramo === 'llego' || tramo === 'vert' || tramo === 'pista') { di(col || bas || fin, `pista ${p} en uso, circuito por la ${mano(c, p)}. Estoy en ${(col || bas || fin)?.fase}`); di(cab, `en cabecera de la pista ${p}, salgo en un momento`); di(lle, `yo también llego, a ${d(lle || c)} al ${hacia(rumbo(c, lle || c))}. Te dejo pasar`, () => cede(lle, 150)); }
  else if (tramo === 'libre') di(col || bas || fin || cab, 'recibido, gracias');
  if (!n && mia && una(`solo|${c.id}`, 600e3)) nota('No contesta nadie: en esta frecuencia ahora no hay otro avión. Es lo normal, y se dice igual: puede haber alguien que te oiga y no conteste.');
}

// ---------- rodando (rodaje.js) ----------
let pok = null; const pistaOk = a => pok?.a === a.id && Date.now() - pok.t < 300e3;
function rodar(v, c, p) {
  const {e} = v, at = tipoDe(e), por = CV().rodaje.calles, cal = por.length ? ` por ${por.join(', ')}` : ''; dicho = `${c.id}|rueda`; digo(e, at === 'auto' ? `rodando al punto de espera de la pista ${p}` : `${avion()}, en el aparcamiento, solicito rodar para salida hacia el ${dest() && dest().id !== c.id ? hacia(rumbo(c, dest())) : 'local'}`.replace('hacia el local', 'local')); de(e).cto = true;
  if (at === 'auto') return contestan(v, c, 'pista'); if (at === 'afis') return luego(() => atc(e, `recibido. Pista ${p} en uso, ${viento(v.s.w)}${tq()}`));
  luego(() => pideCol(e, `ruede al punto de espera de la pista ${p}${cal}${tq()}`, [{k: 'el límite: el punto de espera', v: `ruedo al punto de espera de la pista ${p}${cal}`, mal: `ruedo a la pista ${p}${cal} y entro`}, ...iQnh()]));
}
function cruzo(v, c) { const {e} = v, at = tipoDe(e); digo(e, at === 'atc' ? 'en el punto de espera, solicito cruzar la pista' : 'cruzando la pista'); if (at !== 'atc') return contestan(v, c, 'entro'); luego(() => pideCol(e, 'cruce la pista, notifique libre', [{k: 'la autorización', v: 'cruzo la pista, notificaré libre', mal: 'mantengo en el punto de espera'}], () => { pok = {a: c.id, t: Date.now()}; })); }

// ---------- qué se puede decir ahora ----------
// toca: es lo que habría que decir ya (se avisa en el botón de la radio)
function opciones() {
  V = mira(); if (!V || CV().radioEsc?.sinRadio) return []; if (esp) return opsColacion();
  const {s, e, it, campo} = V; if (!e) return []; const at = tipoDe(e), st = de(e), c = mio(V) || campo, d = c ? nm(s, c) : 99, f = tramoDe(s, c), L = [], p = c && pista(c), ya = t => dicho === `${c?.id}|${t}`;
  const mete = (t, hace, toca) => L.push({t, hace, toca: !!toca}), n = (k, t, toca) => mete(t, () => notifica(V, k), toca && !ya(k));
  const manda = it && R().pide(it) !== 'inf' && at !== 'auto';
  if (s.suelo) {
    if (!c || !p) return L; const ro = CV().rodaje, rv = ro?.va && ro.campoAhora?.id === c.id ? ro.est : null;
    if (rv && ro.que === 'sale' && rv === 'rueda') mete(at === 'auto' ? `Rodando al punto de espera, pista ${p}` : 'Pedir rodar al punto de espera', () => rodar(V, c, p), !ya('rueda')); if (rv === 'espera' && ro.que === 'llega') mete('Pedir cruzar la pista', () => cruzo(V, c), 1);
    if (rv ? ro.que === 'llega' && !ro.enPista : salio && s.gs < 25) n('libre', `Pista ${p} libre`, rv || s.gs < 5); else if (rv && (ro.que === 'llega' || rv === 'rueda')) { /* rodando: lo de la pista, al llegar a ella */ } else if (at === 'atc') n('listo', `Listo para salir, pista ${p}`, 1); else if (!rv || rv === 'espera') n('entro', `Entrando en pista ${p} para despegar`, 1); mete(at === 'auto' ? '¿Hay alguien? ¿Qué pista usáis?' : 'Pedir viento, pista y QNH', () => pregunta(V, c)); return L;
  }
  if (manda && !st.aut.has(clave(it)) && !st.no) { const va = c && c.id === dest()?.id; if (va) mete('Pedir entrar para aterrizar', () => entrar(V, true), 1); mete('Pedir cruzar la zona', () => entrar(V, false), !va); if (!va && c) mete('Pedir entrar para aterrizar', () => entrar(V, true)); return L; }
  if (c && p && d < 10) {
    if (/^viento en cola/.test(f)) n('cola', `Viento en cola, pista ${p}`, 1); else if (/^base/.test(f)) n('base', `Base, pista ${p}`, 1); else if (/^final/.test(f)) n('final', `Final, pista ${p}`, 1);
    else if (s.vs > 200 && d < 2.5 && salio === 1) n('sale', 'Decir hacia dónde salgo', 1);
    else { n('llego', `Decir que llego: a ${Math.round(d)} millas, para aterrizar`, c.id === dest()?.id && !st.ate); if (d < 3) n('vert', 'Cruzando la vertical'); if (at === 'auto') mete('¿Qué pista usáis?', () => pregunta(V, c)); }
  }
  if (st.traf && at !== 'auto') { mete('Tráfico a la vista', () => { digo(e, 'tráfico a la vista'); st.traf = 0; luego(() => atc(e, 'recibido, mantenga separación visual')); }, 1); mete('No lo veo', () => { digo(e, 'negativo contacto, busco el tráfico'); const o = traf(V, 9)[0]; st.traf = 0; luego(() => atc(e, o ? `recibido. Ahora ${dondeTraf(S(), o)}` : 'recibido, ya no es factor')); }); }
  if (at !== 'auto' && !(c && d < 4)) { mete('Dar mi posición', () => { digo(e, `${sitio(s, refe(s, c))}, ${mil(s.alt)} pies${dest() ? `, en ruta a ${R().corto(dest())}` : ''}`); st.cto = true; luego(() => atc(e, `recibido${tq()}, notifique cualquier cambio`, qnh ? iQnh() : null)); }); }
  return L;
}
function pregunta(v, c) {
  const p = pista(c), at = tipoDe(v.e); digo(v.e, at === 'auto' ? `${sitio(v.s, c)}. ¿Pista en uso?` : 'solicito viento, pista en servicio y QNH');
  if (at === 'auto') return contestan(v, c, 'pista'); luego(() => atc(v.e, `pista ${p}, ${viento(v.s.w)}${tq()}`, [iPista(p), ...iQnh()]));
}

// ---------- lo que se dice por el micrófono: se busca la opción que más se le parece; en la colación, que no falte ningún dato ----------
const NUM = {cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9}, cifras = t => llano(t).replace(/\b(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g, m => NUM[m]).replace(/(\d)[ .,]+(?=\d)/g, '$1');
// otras maneras de decir cada cosa
const OTRAS = [[/^Pedir cruzar/, /cruzar|atraves|transit|pasar por/], [/^Pedir entrar/, /entrar|aterriz/], [/^Decir que llego/, /millas|aterriz|llegando|procedente/], [/pista usáis|viento, pista/, /en uso|en servicio|que pista|informacion/], [/^Entrando|^Listo/, /despeg|listo|salir|punto de espera/], [/libre$/, /libre|abandon/], [/a la vista/, /a la vista|lo veo|tengo/], [/^No lo veo/, /negativo|no lo veo|sin contacto/], [/^Rodando|^Pedir rodar/, /rod(ar|ando)|punto de espera/], [/^Dar mi/, /posicion|millas|sobre|vertical/], [/^Cruzando/, /vertical/], [/salgo$/, /abandon|salgo|salida/]];
function oido(txt) {
  coge(); const t = cifras(txt); R().anota('tu', txt);
  if (esp) { const E = esp, falta = E.items.find(x => { const n = cifras(x.v).match(/\d+/g); return n ? !n.every(k => t.includes(k)) : !cifras(x.v).split(/\W+/).filter(w => w.length > 4).some(w => t.includes(w.slice(0, 6))); }); E.n++; E.t = Date.now();
    if (!falta) { esp = null; E.bien?.(); luego(() => atc(E.e, 'correcto')); } else { nota(`Te ha faltado ${falta.k}, o no se ha entendido.`); luego(() => atc(E.e, `colacione ${falta.k}`)); } return pintaOps(); }
  const O = opciones(), P = t.split(/\W+/).filter(w => w.length > 3), pts = O.map(o => { const w = cifras(o.t).split(/\W+/).filter(x => x.length > 3), otras = OTRAS.find(([re]) => re.test(o.t))?.[1]; return w.filter(x => P.some(q => q.slice(0, 5) === x.slice(0, 5))).length / Math.max(1, w.length) + (otras?.test(t) ? .4 : 0); }), b = pts.indexOf(Math.max(...pts));
  if (O.length && pts[b] >= .3) { callo = 1; try { O[b].hace(); } finally { callo = 0; } } else if (V?.e && tipoDe(V.e) !== 'auto') luego(() => atc(V.e, 'no le he entendido, repita')); else nota('No te he entendido. Prueba a tocar una de las frases, o dilo más despacio.');
  pintaOps();
}

// ---------- cada segundo: lo que dice el controlador sin que le llamen ----------
let salio = 0;
function cadaSegundo() {
  const s = S(); if (!s || CV().simwin?.real) { if (vuelo) { vuelo = 0; nuevo(); salio = 0; V = null; pintaOps(); } return; }
  if (!vuelo) { nuevo(); vuelo = Date.now(); salio = s.suelo ? 0 : 1; } ponQnh(s); if (!s.suelo && s.gs > 30 && !salio) salio = 1; if (CV().simPausado?.() || CV().radioEsc?.sinRadio) return pintaOps();
  const v = mira(); V = v; if (!v) return pintaOps(); const libre = Date.now() - ult > 9000 && (!CV().voz?.ocupada || Date.now() - ult > 25e3) && !CV().radioIA?.ocupada;      // (si la voz se queda colgada, no se calla para siempre)
  // si ya estás lejos de quien la espera (te has ido de su espacio sin entrar, o has movido el avión), deja de esperarla. La de cambio de frecuencia se da ya fuera: esa sí se espera
  if (esp && esp.items[0].k !== 'la frecuencia') { const E = esp.e, cerca = E.it ? v.it === E.it || (v.aqui || []).includes(E.it) : E.campo ? nm(s, E.campo) < 15 : true; if (cerca) esp.lejos = 0; else if (!esp.lejos) esp.lejos = Date.now(); else if (Date.now() - esp.lejos > 6000) { CV().log?.('radio', `ya no espera la colación ${R().nombreEst(E, false)}: estás lejos`); esp = null; } }
  // una colación que no llega
  if (esp && muda() && !mia) esp = null; if (esp && Date.now() - esp.t > 25e3 && libre) { if ((esp.no = (esp.no || 0) + 1) > 2) { esp = null; } else { esp.t = Date.now(); atc(esp.e, `colacione ${esp.items[0].k}`, null); } return; }
  const dn = (v.aqui || []).find(x => R().pide(x) === 'aut' && !x.n.includes('ATZ')) || null, eD = dn && R().estEsp(dn)[0];
  // (en cuál estás con permiso: se apunta siempre, aunque ahora no se pueda hablar)
  const sale = dentro && !(v.aqui || []).some(x => clave(x) === dentro.k) && de(dentro.e).aut.has(dentro.k); if (!sale && dn && eD && de(eD).aut.has(clave(dn))) dentro = {k: clave(dn), e: eD};
  if (muda()) { if (sale) { de(dentro.e).aut.delete(dentro.k); de(dentro.e).cto = false; dentro = null; } return pintaOps(); }      // (con el tiempo muy acelerado, nadie llama)
  if (!libre || esp) { if (!mia && v.e) sola_(v); return pintaOps(); }
  // dentro sin permiso
  if (mia && dn && eD && !s.suelo && !de(eD).aut.has(clave(dn)) && una(`sin|${dn.n}`, 120e3)) { atc(eD, `está usted en ${zona(dn.n)} sin autorización. Identifíquese y diga intenciones`); nota(`Has entrado en ${zona(dn.n)} sin permiso. Antes de entrar en un espacio controlado se llama y se espera a oír «autorizado». Si no contestan, se da la vuelta.`); de(eD).no = 0; return; }
  // al salir: adiós, y a quién llamar ahora
  if (sale) { const D = dentro; dentro = null; de(D.e).aut.delete(D.k); de(D.e).cto = false; const q = v.e?.mhz && v.e.mhz !== D.e.mhz && tipoDe(v.e) !== 'auto' ? v.e : null; if (q) pideCol(D.e, `abandona la zona. Contacte con ${R().nombreEst(q, false)} en ${frecTxt(q.mhz)}`, [{k: 'la frecuencia', v: `${R().nombreEst(q, false)} en ${frecTxt(q.mhz)}`, mal: `${R().nombreEst(q, false)} en ${frecTxt((+q.mhz + .1).toFixed(3))}`}]); else atc(D.e, 'abandona la zona, cambio de frecuencia aprobado, buen vuelo'); return; }
  if (!v.e) return pintaOps(); const {e} = v, st = de(e); if (!mia) { sola_(v); return pintaOps(); }
  // tráfico que se acerca
  if (st.cto && tipoDe(e) !== 'auto' && !s.suelo) { const o = traf(v, 3.5)[0]; if (o && Math.abs(o.ft - s.alt) < 800 && una(`tr|${o.cs}`)) { st.traf = Date.now(); atc(e, `tráfico: ${dondeTraf(s, o)}. Notifique a la vista`); return; } }
  if (st.traf && Date.now() - st.traf > 60e3) st.traf = 0;
  // en final sin que te hayan autorizado: te lo dice él
  if (tipoDe(e) === 'atc' && mio(v) && /^final/.test(tramoDe(s, mio(v))) && dicho !== `${mio(v).id}|final` && nm(s, mio(v)) < 1.5 && una(`fin|${mio(v).id}`, 120e3)) { atc(e, 'le tengo a la vista en final. Notifique intenciones'); return; }
  pintaOps();
}
// mientras no hables tú, el avión también pide los permisos de los espacios («Mis llamadas»), y colaciona bien: así se oye cómo se hace
function sola_(v) {
  if (!CV().simMisRadios?.() || muda() || Date.now() - ult < 3500 || CV().voz?.ocupada) return;
  if (esp) { const k = opsColacion() && esp.al.find(a => a.ok); if (Date.now() - esp.t > 3500) colaciona(k); return; }
  const {s, e, it, a} = v, st = de(e); if (s.suelo || !it || a || it.c === 'A' || R().pide(it) !== 'aut' || tipoDe(e) !== 'atc' || st.cto || st.aut.has(clave(it)) || (v.viene && v.nm > 5)) return;
  entrar(v, !!(v.campo && v.campo.id === dest()?.id));
}
const coge = () => { if (mia) return; mia = true; CV().log?.('radio', 'el piloto lleva la radio'); CV().toast('Desde ahora la radio la llevas tú, hasta acabar el vuelo.', 4500); };

// ---------- los botones, en la ventana de la radio, y el aviso en el botón «Radio» ----------
function pintaOps() {
  ops = S() ? opciones() : []; const toca = ops.some(o => o.toca) || !!esp, b = document.querySelector('.v2dock [data-d=radio]'); if (b) { const v = mia && toca; b.classList.toggle('llama', v); b.title = v ? esp ? 'Radio: esperan tu colación' : 'Radio: te toca hablar' : 'Radio'; }
  const w = document.querySelector('.radiowin:not([hidden]) .rwops'); if (!w) return; w.closest('.radiowin').classList.toggle('ensim', !!S()); const e = esp?.e || V?.e, h = !S() ? '' : `<p class="rwq">${esp ? `<b>${esc(R().nombreEst(esp.e, false))}</b> ${mia ? 'espera que lo repitas. ¿Cuál es la buena?' : 'espera que lo repitas. Lo hace el avión; si tocas tú, la radio pasa a ser tuya.'}` : e ? `Hablas con <b>${esc(e.rol ? R().nombreEst(e, false) : e.base)}</b>${e.mhz ? `, ${frecTxt(e.mhz)}` : ', sin frecuencia publicada'}${tipoDe(e) === 'atc' ? '' : tipoDe(e) === 'afis' ? '. Informa, no autoriza' : '. No hay controlador: hablas con los otros pilotos'}` : 'Aquí no hay nadie con quien hablar.'}</p>${ops.map((o, i) => `<button type="button" data-ro="${i}" class="${o.toca ? 'toca' : ''}" title="Decirlo por la radio">${esc(o.t)}</button>`).join('')}`;
  if (w._h !== h) { w._h = h; w.innerHTML = h; w.classList.toggle('col', !!esp); } w._ops = ops;
}
document.addEventListener('click', e => { const b = e.target.closest('.rwops [data-ro]'); if (!b) return; const o = b.closest('.rwops')._ops?.[+b.dataset.ro]; if (!o) return; coge(); o.hace(); pintaOps(); });
setInterval(cadaSegundo, 1000);
CV().radioSim = {get mia() { return mia; }, coge, pistaOk, get dentro() { return dentro?.k || null; }, get tramo() { const s = S(), c = s && (V?.campo || CV().campoCerca?.(s, 6)); return c ? tramoDe(s, c) : ''; },
  oyen(c, T) { const k = /^viento en cola/.test(T) ? 'cola' : /^base/.test(T) ? 'base' : /^final/.test(T) ? 'final' : /^cruzando/.test(T) ? 'vert' : null, e = R().estCircuito(c); if (k && !muda() && (!e || e.rol === 'auto')) contestan({s: S(), e}, c, k); }, oido, pinta: pintaOps, opciones: () => ops.map(o => ({t: o.t, toca: !!o.toca})), di: i => { coge(); ops[i]?.hace(); pintaOps(); }, get espera() { return esp && {items: esp.items.map(x => x.v), al: esp.al?.map(a => !!a.ok)}; }, get autorizado() { return [...ses.values()].flatMap(x => [...x.aut]); }, get con() { return V?.e ? {...V.e, it: V.it?.n, viene: V.viene} : null; }};
}
