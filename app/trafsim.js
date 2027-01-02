{
// Tráfico inventado para el simulador: tantos aviones como se quiera, a unas 10 NM a la redonda, cada uno con su velocidad, su rumbo y una
// intención al azar: llega a aterrizar, sale, da vueltas al circuito, va de travesía a otro campo o está de maniobras. Lo dicen por la
// radio. Entran en el sistema de tráfico (trafico.js) como los de verdad: se ven en los mapas y dan los avisos de proximidad; y en la
// vista 3D son un avioncito en su sitio. Mientras los hay no se mezclan con los reales.
const CV = () => window.CV;
const KEY = 'pistalibre-sim-traficos', EKEY = 'pistalibre-sim-traf-etq', MAX = 20, RADIO = 10;
const rad = d => d * Math.PI / 180, az = (a, b) => a + Math.random() * (b - a), uno = l => l[Math.floor(Math.random() * l.length)], n360 = d => (d % 360 + 360) % 360;
const nm = (a, b) => CV().km(a, b) / 1.852;
const xy = (p, o) => ({x: (p.lon - o.lon) * 60 * Math.cos(rad(o.lat)), y: (p.lat - o.lat) * 60});
const geo = (q, o) => ({lat: o.lat + q.y / 60, lon: o.lon + q.x / (60 * Math.cos(rad(o.lat)))});
const rumbo = (a, b) => { const q = xy(b, a); return n360(Math.atan2(q.x, q.y) / rad(1)); };
const polar = (o, r, d) => geo({x: d * Math.sin(rad(r)), y: d * Math.cos(rad(r))}, o);
const elev = a => (CV().elevDe(a) ?? 0) * 3.28084;
// (antes eran niveles: ninguno, poco, normal, mucho)
const viejo = {no: 0, poco: 3, normal: 6, mucho: 10}[localStorage.getItem('pistalibre-sim-trafico')];
const lee = localStorage.getItem(KEY);
let cuantos = Math.max(0, Math.min(MAX, Math.round(lee != null ? +lee || 0 : viejo ?? 3))), l = [], antes = null, tT = 0, n = 0, ultVoz = 0, llena = false, silencio = 12e3, campos = [], camposEn = null;

const matricula = () => { let m; do m = 'EC-' + Array.from({length: 3}, () => uno([...'ABCDEFGHIJKLMNOPRSTUVXYZ'])).join(''); while (l.some(a => a.cs === m)); return m; };
const TIPOS = [['Cessna 172', 'ga', 105], ['Piper PA-28', 'ga', 110], ['Tecnam P2002', 'ga', 100], ['ULM Tecnam P92', 'lig', 90], ['ULM Savannah', 'lig', 75], ['Autogiro', 'lig', 60], ['Helicóptero R44', 'heli', 100]];
const LADOS = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'], hacia = r => LADOS[Math.round(n360(r) / 45) % 8];
const nombre = a => CV().nombreCorto?.(a, 22) || a.n;

// ---------- los campos de alrededor (con pista), del más cercano al más lejano ----------
const conPista = a => CV().elevDe(a) != null && CV().catOf(a) !== 'heli' && (CV().pistas?.cabeceras(a) || []).length > 0;
function cercanos(s) {
  if (!camposEn || nm(camposEn, s) > 2) {
    camposEn = {lat: s.lat, lon: s.lon};
    campos = (CV().all || []).filter(a => Math.abs(a.lat - s.lat) < 0.4 && Math.abs(a.lon - s.lon) < 0.55 && nm(a, s) < 20 && conPista(a)).sort((a, b) => nm(a, s) - nm(b, s));
  }
  return campos;
}
// el campo de cada avión: casi siempre el más cercano a ti (o el de tus tomas y despegues, o tu destino)
function campoPara(s) {
  const T = CV().simTomas?.()?.campo, C = cercanos(s), D = CV().guia.ruta?.pts?.at(-1), d = D && CV().byId[D.id];
  const p = T || (d && conPista(d) && nm(d, s) < 10 ? d : C[0]); if (!p) return null;
  const otros = C.filter(a => a !== p && nm(a, s) < RADIO); return otros.length && Math.random() < 0.3 ? uno(otros) : p;
}
const lejano = p => { const L = (CV().all || []).filter(a => a !== p && a.icao && conPista(a) && Math.abs(a.lat - p.lat) < 1.6 && Math.abs(a.lon - p.lon) < 2 && nm(a, p) > 18); return L.length ? uno(L) : null; };

// ---------- el circuito de un campo, con la pista en uso ----------
function circuito(a) {
  const rw = CV().simPista?.(a); if (!rw) return null;
  const alt = CV().circuitoDe(a).alt, e = elev(a), k = CV().circuitoLado(a, rw.id) === 'D' ? -1 : 1, W = 0.8;
  const u = {x: Math.sin(rad(rw.hdg)), y: Math.cos(rad(rw.hdg))}, v = {x: -u.y * k, y: u.x * k}, h = Math.max(rw.real ? 0.04 : 0.1, rw.L / 3704), q = (i, j) => geo({x: u.x * i + v.x * j, y: u.y * i + v.y * j}, rw.o);
  const p = (i, j, ft, fase, extra) => ({...q(i, j), ft: e + ft, fase, ...extra});
  return {rw: rw.id, hdg: rw.hdg, mano: k < 0 ? 'derecha' : 'izquierda', e, alt, clave: `${rw.id}|${k}|${alt}`, lado: o => { const P = xy(o, rw.o); return P.x * v.x + P.y * v.y; },
    umbral: p(-h, 0, 0, 'final', {pista: true}), fin: p(h, 0, 0, 'rodando', {pista: true}), sube: p(h + 0.9, 0, alt * 0.7, 'despegando'), cruzado: p(h + 0.9, W, alt, 'viento cruzado'), cola: p(-h, W, alt, 'viento en cola'),
    cola2: p(-h - 0.9, W, alt * 0.65, 'viento en cola'), base: p(-h - 0.9, 0, Math.min(alt * 0.42, 450), 'base'), medio: p(0, W, alt, 'entrando en viento en cola'),
    cuarenta: p(0.9, W + 0.9, alt, 'entrando en viento en cola'), vertical: p(0, 0, alt + 500, 'cruzando la vertical'), fuera: p(0.6, W + 1.9, alt + 250, 'bajando al circuito')};
}
const vuelta = C => [C.cola, C.cola2, C.base, C.umbral];

// ---------- las intenciones: cada una da los puntos por los que pasa ----------
const QUE = [['llega', 30], ['circuito', 22], ['sale', 16], ['travesia', 22], ['maniobras', 10]];
function sortea(hay) { const L = hay ? QUE : QUE.filter(q => q[0] === 'travesia' || q[0] === 'maniobras'); let r = Math.random() * L.reduce((s, q) => s + q[1], 0); for (const q of L) if ((r -= q[1]) <= 0) return q[0]; return 'travesia'; }
const sueloEn = p => Math.max(0, (CV().vista?.alto?.(p.lat, p.lon) ?? 0) * 3.28084);
function nuevo(s, ya) {
  const a = campoPara(s), C = a && circuito(a); let q = sortea(!!C);
  if (q === 'circuito' && l.filter(o => o.que === 'circuito' && o.campo === a).length >= 3) q = 'llega';
  if (q === 'sale' && l.some(o => o.campo === a && o.tierra)) q = 'travesia';
  const [tipo, cat, kt] = uno(q === 'circuito' ? TIPOS.slice(0, 5) : TIPOS), o = {id: `sim${++n}`, cs: matricula(), tipo, cat, crucero: kt + az(-8, 8), campo: a, que: q, vs: 0, i: 0, fase: null};
  const base = s.suelo ? s.alt + 2000 : s.alt, alto = p => Math.round(Math.max(sueloEn(p) + 1200, base + (Math.random() < 0.3 ? az(-250, 250) : uno([-1, 1]) * az(500, 1500))) / 100) * 100;
  if (q === 'circuito') { o.C = C; o.wp = [C.sube, C.cruzado, ...vuelta(C)]; o.i = Math.floor(az(0, 5)); const A = o.i ? o.wp[o.i - 1] : C.umbral, B = o.wp[o.i], f = Math.random(); Object.assign(o, {lat: A.lat + (B.lat - A.lat) * f, lon: A.lon + (B.lon - A.lon) * f, ft: A.ft + (B.ft - A.ft) * f, trk: rumbo(A, B), fase: B.fase, kt: 70}); }
  else if (q === 'llega') { let r, p; for (let i = 0; i < 15; i++) { r = az(0, 360); p = polar(a, r, ya ? az(3.5, 9) : az(8, 10)); if (nm(p, s) < RADIO + 1) break; } Object.assign(o, p, {C, ft: Math.max(C.e + C.alt + 600, sueloEn(p) + 1000), trk: rumbo(p, a), lado: r, kt: o.crucero}); llegada(o); }
  else if (q === 'sale') { const D = lejano(a); Object.assign(o, {C, lat: C.umbral.lat, lon: C.umbral.lon, ft: C.e, trk: C.hdg, kt: 0, tierra: true, dest: D, fase: 'en cabecera', espera: az(4, 25)}); const r = D ? rumbo(a, D) : az(0, 360), p = polar(a, r, 3); o.lado = r; o.wp = [C.sube, {...p, ft: C.e + 2500, fase: 'abandonando el circuito'}, {...polar(a, r, 40), ft: C.e + az(2500, 4500), fase: 'en ruta'}]; }
  else {
    const r = az(0, 360), p = polar(s, r, ya ? az(3, 9) : az(8, RADIO));
    if (q === 'travesia') { const D = lejano(s), m = polar(s, az(0, 360), az(0.5, 4)); Object.assign(o, p, {dest: D, ft: alto(p), kt: o.crucero, fase: 'en ruta'}); const t = rumbo(p, m); o.trk = t; o.wp = [{...polar(m, t, 40), ft: o.ft, fase: 'en ruta'}]; o.lejos = D && Math.abs((rumbo(p, D) - t + 540) % 360 - 180) < 60; }
    else { const c = polar(s, az(0, 360), az(3, 8)); Object.assign(o, c, {centro: c, base: alto(c), kt: o.crucero * 0.85, trk: az(0, 360), fase: 'maniobras'}); o.ft = o.base; o.wp = [vaga(o)]; }
  }
  if (q !== 'sale') o.pend = true;      // al aparecer, dice dónde está y a qué va
  return o;
}
const vaga = o => ({...polar(o.centro, az(0, 360), az(0.4, 1.6)), ft: o.base + az(-500, 500), fase: 'maniobras'});
// la llegada: por el lado del circuito, a 45° al viento en cola; por el otro, cruzando la vertical por encima
function llegada(o) { const C = o.C, a = o.campo, L = (CV().puntosVfr?.de?.(a) || []).filter(p => p.k === 'o' && nm(p, a) > 1 && nm(p, a) < 7 && nm(o, a) > nm(p, a) + 0.5 && Math.abs((rumbo(a, o) - rumbo(a, p) + 540) % 360 - 180) < 100).sort((p, q) => nm(o, p) + nm(p, a) - nm(o, q) - nm(q, a)), pn = L[0]; o.por = pn?.cod || null;
  const D = pn || o; o.wp = [...(pn ? [{lat: pn.lat, lon: pn.lon, ft: C.e + C.alt + 500, fase: 'llegando'}] : []), ...(C.lado(D) > 0.5 ? [] : [C.vertical, C.fuera]), C.cuarenta, C.medio, ...vuelta(C), C.fin]; o.i = 0; o.fase = 'llegando'; }

// ---------- el vuelo: hacia el siguiente punto, virando como un avión y a su altura ----------
function paso(o, h) {
  if (o.espera > 0) {
    // si estás tú en base o en final de su campo, espera fuera de la pista
    const s = CV().simEstado?.(); if (s && !s.suelo && ['base', 'final', 'final larga'].includes(s.fase || CV().radioSim?.tramo) && nm(s, o.campo) < 2.5) return true;
    o.espera -= h; if (o.espera <= 0) { o.fase = 'despegando'; o.dicho = false; } return true; }
  const w = o.wp[o.i]; if (!w) return false;
  if (o.que !== 'travesia' && o.C && (o.i === 0 || w.fase === 'viento en cola') && o.campo) {   // si cambia la pista en uso, circuito nuevo
    const C = CV().simPista?.(o.campo); if (C && C.id !== o.C.rw && !o.tierra && o.que !== 'sale') { o.C = circuito(o.campo); llegada(o); if (o.que === 'circuito') o.wp.pop(); return true; }
  }
  const enPista = w.fase === 'rodando', q = xy(w, o), d = Math.hypot(q.x, q.y);
  // velocidad: despegue, crucero, circuito, final; más despacio si tiene a otro (o a ti) justo delante en el circuito
  let v = o.que === 'circuito' || (w.fase !== 'en ruta' && w.fase !== 'maniobras' && w.fase !== 'abandonando el circuito' && (d < 2 || o.i > 0)) ? (w.fase === 'final' || w.fase === 'base' ? 58 : 72) : o.que === 'maniobras' ? o.crucero * 0.85 : o.crucero;
  if (enPista) v = 0; else if (!o.tierra && o.C && (delante(o) || o.cede > (CV().ahora?.() ?? Date.now()))) v *= 0.72;      // (o.cede: ha dicho por la radio que te deja pasar)
  o.kt += Math.max(-(enPista ? 2.6 : 2) * h, Math.min((o.tierra ? 3.5 : 2) * h, v - o.kt));
  const av = o.kt / 3600 * h, br = n360(Math.atan2(q.x, q.y) / rad(1)), dif = (br - o.trk + 540) % 360 - 180;
  if (!enPista) o.trk = n360(o.trk + Math.max(-4.5 * h, Math.min(4.5 * h, dif)));
  Object.assign(o, polar(o, o.trk, av));
  if (enPista) { o.tierra = true; o.ft = o.C.e; o.vs = 0; return o.kt > 4; }              // ha tomado: frena y desaparece
  if (o.tierra) { if (o.kt < 52) { o.ft = o.C.e; return true; } o.tierra = false; }
  const tr = Math.max(0.1, d / Math.max(30, o.kt) * 60), vs = Math.max(-900, Math.min(o.fase === 'despegando' ? 650 : 600, (w.ft - o.ft) / tr));
  o.vs = Math.abs(w.ft - o.ft) < 20 ? 0 : vs; o.ft += o.vs / 60 * h;
  if (d < Math.max(0.06, w.pista ? av : 0.16) || (d < 0.6 && Math.abs(dif) > 95)) {
    o.i++;
    if (w.pista && o.que === 'circuito') { o.C = circuito(o.campo) || o.C; o.wp = [o.C.sube, o.C.cruzado, ...vuelta(o.C)]; o.i = 0; o.ft = o.C.e + 5; o.trk = o.C.hdg; }
    else if (w.pista) { o.ft = o.C.e; o.trk = o.C.hdg; }
    else if (o.que === 'maniobras') { o.wp = [vaga(o)]; o.i = 0; }
  }
  const f = o.wp[o.i]?.fase; if (f && f !== o.fase && !(o.fase === 'llegando' && d > 1.2)) { o.fase = f; o.dicho = false; }
  return true;
}
function delante(o) {
  const s = CV().simEstado?.(), otro = x => { const q = xy(x, o), d = Math.hypot(q.x, q.y); return d > 0.02 && d < 0.6 && Math.abs((x.ft ?? x.alt) - o.ft) < 500 && Math.abs((n360(Math.atan2(q.x, q.y) / rad(1)) - o.trk + 540) % 360 - 180) < 50; };
  return (s && !s.suelo && otro(s)) || l.some(x => x !== o && !x.tierra && x.C && otro(x));
}

// ---------- lo que dicen por la radio ----------
const estDe = a => { const E = a && CV().radio?.estCampo?.(a) || []; return E.find(e => e.rol === 'twr') || E.find(e => e.rol === 'auto') || null; };
function frase(o) {
  const a = o.campo, d = a ? nm(o, a) : 0, mi = `${Math.max(1, Math.round(d))} ${Math.round(d) <= 1 ? 'milla' : 'millas'}`, donde = `a ${mi} al ${hacia(a ? rumbo(a, o) : 0)}`, pies = `${Math.round(o.ft / 100) * 100} pies`, P = `pista ${o.C?.rw}`;
  if (o.pend && o.que === 'circuito') o.pend = false;   // (en el circuito, canta el tramo en que está)
  if (o.pend) { o.pend = false; o.dicho = true;
    return o.que === 'llega' ? `${o.tipo}, ${donde}, ${pies}, ${o.por ? `hacia el punto ${o.por}, ` : ''}para aterrizar` : o.que === 'travesia' ? `${o.tipo}, ${donde}, ${pies}, ${o.lejos ? `en ruta a ${nombre(o.dest)}` : `cruzando hacia el ${hacia(o.trk)}`}` : o.que === 'maniobras' ? `${o.tipo}, en maniobras ${donde}, entre ${Math.round((o.base - 500) / 100) * 100} y ${Math.round((o.base + 500) / 100) * 100} pies` : null; }
  o.dicho = true;
  if (o.fase === 'final') return `final, ${P}${o.que === 'circuito' ? ', toma y despegue' : ', para aterrizar'}`;
  if (o.fase === 'en cabecera') return `entrando en ${P} para despegar, salida hacia el ${hacia(o.lado)}`;
  if (o.fase === 'despegando') return o.que === 'sale' ? `despegando ${P}` : null;
  if (o.fase === 'rodando') return `${P} libre`;
  if (o.fase === 'abandonando el circuito') return `abandonando el circuito hacia el ${hacia(o.lado)}${o.dest ? `, en ruta a ${nombre(o.dest)}` : ''}`;
  if (o.fase === 'entrando en viento en cola') return `incorporándome a viento en cola ${o.C.mano}, ${P}`;
  if (o.fase === 'viento en cola' || o.fase === 'base') return `${o.fase} ${o.C.mano}, ${P}${o.que === 'circuito' && o.fase !== 'base' ? ', toma y despegue' : ''}`;
  if (o.fase === 'cruzando la vertical') return `cruzando la vertical, ${pies}, para viento en cola ${o.C.mano}, ${P}`;
  return null;
}
function hablan(s, x) {
  const ahora = Date.now(); if (ahora - ultVoz < silencio || CV().radioIA?.ocupada || CV().voz?.ocupada) return;
  const L = l.filter(o => (o.pend || !o.dicho) && o.campo && nm(o, s) < 14).sort((a, b) => (b.fase === 'final') - (a.fase === 'final') || nm(a, s) - nm(b, s));
  for (const o of L) {
    const f = frase(o); if (!f) continue;
    ultVoz = ahora; silencio = az(7e3, 16e3);
    const soloTexto = x > 5;                                            // con el tiempo muy acelerado, solo queda escrito
    CV().radio.transmite({campo: o.campo, cs: o.cs, txt: f, soloTexto});
    // con torre, el controlador contesta
    const P = `pista ${o.C?.rw}`, w = CV().simEstado?.()?.w, v = w && w.kt >= 1 ? `viento ${String(Math.round(w.dir / 10) * 10 % 360 || 360).padStart(3, '0')} grados ${Math.round(w.kt)} nudos` : 'viento en calma';
    const c = o.fase === 'final' ? `${v}, autorizado ${o.que === 'circuito' ? 'toma y despegue' : 'a aterrizar'}, ${P}` : o.fase === 'en cabecera' ? `${v}, autorizado a despegar, ${P}` : o.fase === 'viento en cola' ? 'notifique final' : o.que === 'llega' && o.fase === 'llegando' ? `entre en viento en cola ${o.C.mano}, ${P}` : null;
    if (c) CV().radio.torre({campo: o.campo, cs: o.cs, txt: c, soloTexto});
    return;
  }
}

// ---------- cada segundo ----------
const TXT = {llega: 'llega a aterrizar', circuito: 'en el circuito', sale: 'sale', travesia: 'de travesía', maniobras: 'de maniobras'};
function tic() {
  const s = CV().simEstado?.();
  if (!s || !cuantos) { if (l.length || antes != null) { l = []; antes = null; CV().trafico?.simulados?.(null); } return; }
  const t = CV().ahora?.() ?? Date.now(), ya = antes == null; let dt = ya ? 0 : (t - antes) / 1000; antes = t; tT = Date.now(); if (dt < 0 || dt > 120) dt = 0;
  for (let r = dt; r > 0; r -= 1) { const h = Math.min(1, r); l = l.filter(o => paso(o, h)); }
  l = l.filter(o => nm(s, o) < RADIO + 4 && !(o.que === 'sale' && nm(s, o) > RADIO + 2));
  if (l.length > cuantos) l.length = cuantos;
  // los primeros, repartidos por la zona; luego, según se van unos, van entrando otros
  if (ya || !l.length || llena) { llena = false; while (l.length < cuantos) l.push(nuevo(s, true)); } else if (l.length < cuantos) l.push(nuevo(s, false));
  CV().trafico?.simulados?.(l.map(o => ({id: o.id, lat: o.lat, lon: o.lon, cs: o.cs, reg: o.cs, tipo: o.tipo, desc: `${o.tipo} · ${TXT[o.que]}${o.C && o.que !== 'travesia' ? ` · ${o.fase}, pista ${o.C.rw}` : ''}`, ft: Math.round(o.ft), fg: Math.round(o.ft), tierra: !!o.tierra,
    kt: Math.round(o.kt), trk: o.trk, vs: Math.round(o.vs), sq: '', cat: o.cat, emerg: false, src: 'Inventado (simulador)', sim: true, t: Date.now()})));
  hablan(s, CV().simX?.x || 1);
}
setInterval(tic, 1000);

// ---------- en la vista 3D: un avioncito en el cielo ----------
// Un modelo sencillo (fuselaje, alas, cola y cabina) en su sitio, a su altura y apuntando a donde va, proyectado con la misma cámara que el
// terreno. De cerca, a su tamaño; de lejos se agranda lo justo para que se distinga que es un avión y hacia dónde vuela. A más de 7 NM (12 en
// vuelo real) no se dibuja, y si hay un monte delante, tampoco. Vale para el inventado y, si no lo hay, para el tráfico real.
let cv = null, etq = localStorage.getItem(EKEY) !== '0';
// caras: puntos [derecha, delante, arriba] en metros, y color (0 fuselaje, 1 ala, 2 cola, 3 cristal, 4 hélice o rotor)
const FUS = (() => { const S = [[3.1, 0.12, 0.02], [2.5, 0.42, 0], [1, 0.55, 0.1], [-0.4, 0.5, 0.08], [-3.3, 0.14, 0.18]], C = []; const an = ([y, r, z]) => Array.from({length: 6}, (_, k) => [Math.cos(k * Math.PI / 3) * r, y, z + Math.sin(k * Math.PI / 3) * r]);
  for (let i = 0; i < S.length - 1; i++) { const a = an(S[i]), b = an(S[i + 1]); for (let k = 0; k < 6; k++) C.push([[a[k], a[(k + 1) % 6], b[(k + 1) % 6], b[k]], i === 1 && (k === 0 || k === 1 || k === 2) ? 3 : 0]); } return C; })();
const AVION = [...FUS, [[[-4.7, 0.55, 0.78], [0, 0.95, 0.66], [0, -0.45, 0.66], [-4.7, -0.3, 0.78]], 1], [[[4.7, 0.55, 0.78], [0, 0.95, 0.66], [0, -0.45, 0.66], [4.7, -0.3, 0.78]], 1],
  [[[-1.5, -3.05, 0.25], [1.5, -3.05, 0.25], [1.35, -3.75, 0.25], [-1.35, -3.75, 0.25]], 2], [[[0, -2.6, 0.3], [0, -3.35, 1.5], [0, -3.85, 1.5], [0, -3.7, 0.2]], 2], [[[-0.75, 3.16, -0.08], [0.75, 3.16, 0.12], [0.75, 3.16, 0.02], [-0.75, 3.16, -0.18]], 4]];
const HELI = [...FUS, [[[-4.6, 0.6, 1.25], [4.6, 0.2, 1.25], [4.6, 0.6, 1.25], [-4.6, 0.2, 1.25]], 4], [[[-0.15, 4.8, 1.25], [0.2, 4.8, 1.25], [0.15, -4, 1.25], [-0.2, -4, 1.25]], 4], [[[0, -2.6, 0.3], [0, -3.35, 1.1], [0, -3.85, 1.1], [0, -3.7, 0.1]], 2]];
const COL = [[255, 255, 255], [255, 246, 214], [249, 90, 12], [30, 58, 95], [100, 116, 139]];
const cielo = () => l.length ? [...l, ...(CV().juntos?.lista?.() || []).map(a => ({id: a.id, lat: a.lat, lon: a.lon, ft: a.ft, vs: a.vs, kt: 0, trk: a.trk, cs: a.cs, cat: 'ga', tierra: a.tierra, tipo: a.tipo, real: true}))] : (CV().trafico?.lista?.() || []).filter(a => !a.mio && !a.yoAuto && a.ft != null && !(a.tierra && a.kt < 5)).map(a => ({id: a.id, lat: a.lat, lon: a.lon, ft: a.fg ?? a.ft, vs: a.vs || 0, kt: 0, trk: a.trk || 0, cs: a.nombre, cat: a.cat, tierra: a.tierra, tipo: a.tipo || '', real: true}));
const visto = new Map();   // lo que se recuerda de cada uno entre fotogramas: si lo tapa un monte y cómo va alabeado
function cuadro(mapa, box, c) {
  const todos = c ? cielo() : [];
  if (!todos.length) { if (cv && !cv.hidden) cv.hidden = true; return; }
  const M = mapa.getContainer(), W = M.clientWidth, H = M.clientHeight; if (!W || !H) return;
  if (!cv || !M.contains(cv)) { cv?.remove(); cv = Object.assign(document.createElement('canvas'), {className: 'svtraf svosct'}); M.append(cv); }
  cv.hidden = false; const dpr = (CV().grafica?.dpr ?? 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round';
  const f = H / 2 / Math.tan(mapa.getVerticalFieldOfView() / 2 * Math.PI / 180), ch = Math.cos(rad(c.hdg)), sh = Math.sin(rad(c.hdg)), cp = Math.cos(rad(c.cab)), sp = Math.sin(rad(c.cab)), cb = Math.cos(rad(c.bank)), sb = Math.sin(rad(c.bank));
  const pr = (E, N, U) => { const ad = E * sh + N * ch, de = E * ch - N * sh, z = ad * cp + U * sp, y0 = U * cp - ad * sp; return z < 4 ? null : [W / 2 + f * (de * cb - y0 * sb) / z, H / 2 - f * (de * sb + y0 * cb) / z, z]; };
  const x = CV().simPausado?.() ? 0 : (CV().simX?.x || 1), ex = Math.min(1.3, (Date.now() - tT) / 1000) * x, L = [];   // (entre segundo y segundo, sigue su camino)
  for (const o of todos) {
    const p = o.real ? o : polar(o, o.trk, o.kt / 3600 * ex), q = xy(p, c), E = q.x * 1852, N = q.y * 1852, D = Math.hypot(E, N); if (D > (o.real ? 12 : 7) * 1852 || D < 12 || o.tierra && D > 4000) continue;
    const bajo = o.tierra || o.fase === 'final' || o.fase === 'despegando' ? c.desf || 0 : 0, U = (o.ft + o.vs / 60 * ex) * 0.3048 + 1 + bajo - c.alt, s = pr(E, N, U); if (!s || s[0] < -60 || s[1] < -60 || s[0] > W + 60 || s[1] > H + 60) continue;
    const m = visto.get(o.id) || {trk: o.trk, al: 0, t: Date.now()}; visto.set(o.id, m); if (tapado(mapa, m, p, c, U)) continue;
    // alabeo: el que corresponde a lo que vira (se ve cuando se inclina para girar)
    const dt = (Date.now() - m.t) / 1000; if (dt > 0.9) { const v = ((o.trk - m.trk + 540) % 360 - 180) / dt / Math.max(1, x); m.al += (Math.max(-30, Math.min(30, v * 7)) - m.al) * 0.6; m.trk = o.trk; m.t = Date.now(); }
    L.push({o, E, N, U, D, s, al: m.al});
  }
  if (visto.size > 80) visto.clear();
  L.sort((a, b) => b.D - a.D);
  for (const {o, E, N, U, D, s, al} of L) {
    const nmD = D / 1852, min = 54 - 32 * Math.min(1, nmD / 5), S = Math.max(1, Math.min(min, W / 9) * s[2] / (f * 9.4));     // al menos de 54 px de ala a ala cerca, y de 22 lejos
    const a = rad(o.trk), ca = Math.cos(a), sa = Math.sin(a), b = rad(al), cB = Math.cos(b), sB = Math.sin(b), t = Math.max(-0.2, Math.min(0.2, Math.atan2(o.vs, Math.max(50, o.kt || 90) * 101))), cT = Math.cos(t), sT = Math.sin(t);
    const mundo = ([X, Y, Z]) => { const x1 = X * cB + Z * sB, z1 = Z * cB - X * sB, y2 = Y * cT - z1 * sT, z2 = Y * sT + z1 * cT; return [x1 * ca + y2 * sa, y2 * ca - x1 * sa, z2]; };
    const caras = (o.cat === 'heli' || /giro/i.test(o.tipo || '') ? HELI : AVION).map(([P, k]) => { const w = P.map(mundo), q = w.map(v => pr(E + v[0] * S, N + v[1] * S, U + v[2] * S)); if (q.some(v => !v)) return null;
      const u = [0, 1, 2].map(i => w[1][i] - w[0][i]), v = [0, 1, 2].map(i => w[3][i] - w[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l0 = Math.abs(n[2]) / (Math.hypot(...n) || 1);
      return {q, k, l: (U < 0 ? 0.84 : 0.7) + 0.18 * l0, z: q.reduce((r, v) => r + v[2], 0) / q.length}; }).filter(Boolean).sort((p, q) => q.z - p.z);
    // un cerco oscuro muy fino lo recorta contra el cielo y contra el suelo
    g.globalAlpha = Math.max(0.7, 1 - nmD / 16); g.lineWidth = 2.4; g.strokeStyle = '#0b1220'; const traza = q => { g.beginPath(); q.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.closePath(); };
    for (const e of caras) { traza(e.q); g.stroke(); } for (const e of caras) { g.fillStyle = g.strokeStyle = `rgb(${COL[e.k].map(v => Math.round(Math.min(255, v * e.l))).join()})`; g.lineWidth = 0.5; traza(e.q); g.fill(); g.stroke(); }
    g.globalAlpha = 1;
    if (etq) { const dh = Math.round((o.ft - c.ft) / 100), txt = `${o.cs} ${dh > 0 ? '+' : dh < 0 ? '−' : '±'}${String(Math.abs(dh)).padStart(2, '0')}${o.vs > 200 ? '↑' : o.vs < -200 ? '↓' : ''} ${nmD.toFixed(1).replace('.', ',')}`, alto = Math.max(9, 3 * S * f / s[2]); g.font = '600 11px system-ui'; const w = g.measureText(txt).width; g.fillStyle = '#0b1220b8'; g.fillRect(s[0] - w / 2 - 3, s[1] - alto - 16, w + 6, 14); g.fillStyle = '#fff'; g.fillText(txt, s[0] - w / 2, s[1] - alto - 5); }
  }
}
// ¿hay un monte entre los dos? (se mira cada 2 s por avión)
function tapado(mapa, o, p, c, U) {
  if (Date.now() - (o.tVer || 0) < 2000) return o.tapado;
  o.tVer = Date.now(); o.tapado = false;
  for (let i = 1; i < 12; i++) { const k = i / 12, h = mapa.queryTerrainElevation?.([c.lon + (p.lon - c.lon) * k, c.lat + (p.lat - c.lat) * k]); if (h != null && h > c.alt + U * k + 5) { o.tapado = true; break; } }
  return o.tapado;
}

CV().trafSim = {MAX, get n() { return cuantos; }, cuadro, get etiquetas() { return etq; }, ponEtq(v) { etq = !!v; localStorage.setItem(EKEY, v ? '1' : '0'); }, get lista() { return l; },
  pon(v) { v = Math.max(0, Math.min(MAX, Math.round(+v) || 0)); if (v === cuantos) return; llena = v > cuantos; cuantos = v; localStorage.setItem(KEY, String(v)); if (!v) { l = []; antes = null; CV().trafico?.simulados?.(null); } tic(); },
  // el que dice por la radio que alarga el viento en cola, lo alarga: su base y su final, más lejos
  alarga(o, d = 0.8) { if (!o?.wp || o.larga) return false; o.larga = true; for (let i = o.i; i < o.wp.length && o.wp[i].fase !== 'final'; i++) if (['viento en cola', 'base'].includes(o.wp[i].fase)) o.wp[i] = {...o.wp[i], ...polar(o.wp[i], o.C.hdg + 180, d)}; return true; },
  // para la radio con IA: quién hay cerca, dónde y a qué va
  cerca() {
    const s = CV().simEstado?.(); if (!s) return [];
    return l.map(o => ({matricula: o.cs, tipo: o.tipo, nm: +nm(s, o).toFixed(1), a_tus: `${Math.round(n360(rumbo(s, o) - (s.hdg || 0)) / 30) % 12 || 12}`, altitud_ft: Math.round(o.ft / 100) * 100, rumbo: Math.round(o.trk), intencion: TXT[o.que] + (o.lejos && o.dest ? ` hacia ${nombre(o.dest)}` : ''),
      ...(o.C && o.que !== 'travesia' ? {campo: o.campo.icao || o.campo.n, tramo: o.fase, pista: o.C.rw} : {})})).filter(o => o.nm < 15).sort((x, y) => x.nm - y.nm);
  }};
}
