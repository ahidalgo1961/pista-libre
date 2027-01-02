{
// Plan de vuelo OACI (FPL) para vuelo visual. Se rellena con la ruta, la hora de salida, el viento y tu avión, y sirve para dos cosas que no se
// mezclan nunca:
//  · Simulador: envío VIRTUAL a una oficina ficticia (este mismo código), que lo revisa, lo acepta o lo rechaza, y vigila la salida y el cierre.
//  · Vuelo real: lo deja listo para presentarlo tú en la oficina oficial. Las oficinas también los reciben por la red AFTN, pero hace falta un intermediario conectado a ella y todavía no lo hay aquí: se hace en
//    ICARO, con tu usuario, o por teléfono. Por eso aquí nunca se dice «presentado» si no lo marcas tú.
// Fuentes (consultadas el 23/12/2026): AIP España ENR 1.10 y AIC 07/26 (ARO centralizada), AIP Portugal ENR 1.10 y GEN 3.1 y su manual VFR, AIP Francia ENR 1.10
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), $ = (s, d = document) => d.querySelector(s), $$ = (s, d = document) => [...d.querySelectorAll(s)];
const PK = 'pistalibre-fpl-piloto', K = {real: 'pistalibre-fpl-real', sim: 'pistalibre-fpl-sim'}, OK = 'pistalibre-fpl-oficina', p2 = n => String(n).padStart(2, '0');
const lee = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, pon = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ---------- las oficinas ----------
// AIP ENR 1.10 y AIC 07/26: qué ARO lleva cada campo (los que no están aquí no se han podido emparejar con seguridad: se elige a mano)
const CAMPOS = {1: 'LECO LEST LEVX LEAS LEBB LESO LEXJ ES-0072 ES-0013 ES-0174 LERP LEMR ES-0175 ES-0014 LERO LEVF', 2: 'LEBG LELO LEPP LEVT ES-0198 ES-0105 ES-0146 LEGY', 3: 'LEMD LEHC LEZG ES-0145 LENA ES-0051 LECA LECI LETL ES-0054', 4: 'LECU ES-0069 ES-0100 ES-0219 ES-0067 LEOC ES-0136 ES-0339 LEEV LEMT LETI LEFM LEGU LELA LEMX LELT ES-0143 LERM LETP', 5: 'LELL', 6: 'LEBL LERS LECF LEIG LEMS ENAIRE-LEAI', 7: 'LEGE LEIB LEMH LEPA ES-0059 LESB ES-0058 ES-0061 LEAP LECD', 8: 'LEVC ES-0385 ES-0224 ES-0052 LECN LERE LESS', 9: 'LEAL LEMI ES-0036 LELH LEMP LEMU', 10: 'LEAM LEBA LEGR ES-0276 ES-0120 ES-0181 LENE LEBE LECT LEIZ LESE LENN ES-0129', 11: 'LEZL ES-0081 ES-0212 LEGC LEJU LEMF', 12: 'LEJR ES-0018 LETF ES-0001', 13: 'LEMG LEAX', 14: 'AEI GECE GEML', 15: 'GCHI GCFV GCLP GCGM GCLA GCRR GCXO GCTS GCLB', AB: 'LEAB ES-0041 ES-0196 ES-0189 ES-0390 ES-0097 LEPI LEOT', BZ: 'LEBZ ES-0108 ENAIRE-LEIJ ES-0332 ES-0190 ES-0238 ES-0062 LEVE LEEM LETE', LN: 'LELN ES-0213 ES-0092 ES-0090 ES-0009 LEOS', SA: 'LESA ES-0006 ES-0207', VD: 'LEVD LEVB LETC LETZ'};
const OFI = {...Object.fromEntries(Array.from({length: 15}, (_, i) => [i + 1, {n: `ARO centralizada, zona ${i + 1}`, tel: `918 603 5${56 + i}`}])),
  AB: {n: 'ARO de Albacete', tel: '967 555 703'}, BZ: {n: 'ARO de Badajoz / Talavera la Real', tel: '924 210 406'}, LN: {n: 'ARO de León', tel: '987 877 700'}, SA: {n: 'ARO de Salamanca / Matacán', tel: '923 329 600'}, VD: {n: 'ARO de Valladolid / Villanubla', tel: '983 415 503'}};
const REF = {1: 'Galicia, Asturias, Cantabria y País Vasco', 2: 'Burgos, La Rioja, Navarra, Álava y Soria', 3: 'Barajas, Huesca, Zaragoza y Teruel', 4: 'Cuatro Vientos, Guadalajara, Segovia y Toledo', 5: 'Sabadell', 6: 'Barcelona y Reus', 7: 'Girona y Baleares', 8: 'Valencia y Castellón', 9: 'Alicante y Murcia', 10: 'Almería, Córdoba, Granada, Jaén y Ciudad Real', 11: 'Sevilla y Huelva', 12: 'Jerez', 13: 'Málaga', 14: 'Algeciras, Ceuta y Melilla', 15: 'Canarias'};
const deCampo = {}; for (const [z, l] of Object.entries(CAMPOS)) for (const id of l.split(' ')) deCampo[id] = z;
const PAIS = {
  ES: {web: 'https://notampib.enaire.es/icaro/', sitio: 'ICARO (ENAIRE)', nota: 'La primera vez hay que darse de alta y pedir que activen los planes de vuelo: ENAIRE tarda alrededor de una semana.', pre: 60, cierra: 'la torre o el AFIS si lo hay; si no, la misma ARO'},
  PT: {web: 'https://fplbriefing.nav.pt', sitio: 'FPL and Briefing (NAV Portugal)', nota: 'También por teléfono a ARO Portugal. Un plan enviado por correo solo vale cuando te confirman que lo han recibido.', tel: '+351 218 553 341', ofi: 'ARO Portugal', pre: 30, cierra: 'por radio, en FPL and Briefing o por teléfono a ARO Portugal'},
  FR: {web: 'https://sofia-briefing.aviation-civile.gouv.fr/', sitio: 'SOFIA-Briefing (DGAC)', nota: 'Con cuenta gratuita, y solo para salidas desde campos franceses.', tel: '+33 1 56 301 301', ofi: 'BRIA', pre: 30, preInt: 60, cierra: 'por radio o en el 01 56 301 301'}};
const pais = p => p?.pais || (p && !p.usr ? 'ES' : null);
const oficina = c => { const P = PAIS[pais(c)]; if (!P) return null; if (pais(c) !== 'ES') return {n: P.ofi, tel: P.tel}; const z = deCampo[c.id] || lee(OK, {})[c.id]; return z ? {...OFI[z], z, mano: !deCampo[c.id]} : null; };

// ---------- piezas del mensaje ----------
const limpia = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 /.,+]/g, ' ').replace(/ +/g, ' ').trim();
const utc = ms => { const d = new Date(ms); return p2(d.getUTCHours()) + p2(d.getUTCMinutes()); }, dof = ms => { const d = new Date(ms); return p2(d.getUTCFullYear() % 100) + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()); };
const hhmm = min => p2(Math.floor(min / 60)) + p2(Math.round(min) % 60), local = ms => new Date(ms).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const coord = p => { const u = (v, n, pos, neg) => { let m = Math.round(Math.abs(v) * 60); return String(Math.floor(m / 60)).padStart(n, '0') + p2(m % 60) + (v < 0 ? neg : pos); }; return u(p.lat, 2, 'N', 'S') + u(p.lon, 3, 'E', 'W'); };
const oaci = p => p && !p.usr && /^[A-Z]{4}$/.test(p.icao || '') ? p.icao : null, corto = p => !p ? '' : p.usr ? 'punto del mapa' : p.icao || p.n;
const sitio = p => p.usr ? coord(p) : `${limpia(p.n).replace(/^(AERODROMO|AEROPUERTO|CAMPO DE VUELO|CAMPO DE ULTRALIGEROS) (DE (LA |LOS |LAS )?|DEL )?/, '').slice(0, 40)} ${coord(p)}`;
const mat = () => (piloto().mat || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const PIL0 = {mat: '', tipo: '', typ: '', col: '', aut: '', pob: 1, pic: '', tel: '', v: true, g: true, y: false, o: false, xp: 'N', elt: false, vhf: true, jac: false};
const piloto = () => { const F = CV().aeronaves?.actual, g = lee(PK, {}); return {...PIL0, mat: localStorage.getItem('pistalibre-radio-yo') || '', pob: +localStorage.getItem('pistalibre-radio-pob') || 1, typ: F ? limpia(F.nombre) : '', ...g}; };
let modoD = null, sal = {real: null, sim: null}, opc = {niv: 'VFR', alt: '', rmk: '', eet: ''}, zonas = null, zonasDe = '';
const ahora = m => m === 'sim' ? CV().ahora() : Date.now(), simOn = () => !!CV().simEstado?.();
const plan = m => lee(K[m], null);
const R = () => CV().ruta;
const minutos = () => { const t = R()?.times?.() || []; return t.length ? Math.max(1, Math.ceil((t.at(-1)[1] - t[0][0]) / 60e3)) : 0; };
function salida(m) {
  if (sal[m] && sal[m] > ahora(m) - 864e5) return sal[m];
  const r = (t, d) => Math.ceil((t + d * 60e3) / 300e3) * 300e3, dep = R()?.dep;
  return sal[m] = m === 'real' ? (dep && dep > Date.now() + 60e3 ? Math.round(dep / 60e3) * 60e3 : r(Date.now(), 75)) : r(ahora('sim'), 5);
}
// el plan entero, a partir de la ruta y de tus datos: las casillas del formulario OACI
function arma(m) {
  const pts = R()?.pts || [], P = piloto(), d = pts[0], a = pts.at(-1), t = salida(m), ete = minutos(), air = m === 'sim' && simOn() && !CV().simEstado().suelo;
  const D = oaci(d), A = oaci(a), alt = opc.alt ? CV().byId?.[opc.alt] : null, ALT = oaci(alt), tipo = /^[A-Z][A-Z0-9]{1,3}$/.test(limpia(P.tipo)) ? limpia(P.tipo) : 'ZZZZ';
  const c10 = ((P.g ? 'G' : '') + (P.o ? 'O' : '') + (P.v ? 'V' : '') + (P.y ? 'Y' : '')) || 'N', kt = Math.round(R()?.kt?.() || 0);
  const c15 = pts.slice(1, -1).map(p => coord(p)), c18 = [];
  if (pts.length > 1) { if (!D && !air) c18.push(`DEP/${sitio(d)}`); if (!A) c18.push(`DEST/${sitio(a)}`); }
  c18.push(`DOF/${dof(t)}`); if (opc.eet.trim()) c18.push(`EET/${limpia(opc.eet)}`); if (tipo === 'ZZZZ' && P.typ) c18.push(`TYP/${limpia(P.typ)}`); if (alt && !ALT) c18.push(`ALTN/${sitio(alt)}`); if (opc.rmk.trim()) c18.push(`RMK/${limpia(opc.rmk)}`);
  const f = {
    7: mat(), 8: 'V/G', 9: `${tipo}/L`, 10: `${c10}/${P.xp}`, 13: `${air ? 'AFIL' : D || 'ZZZZ'}${utc(air ? ahora(m) : t)}`,
    15: `N${String(kt).padStart(4, '0')}${opc.niv === 'VFR' ? 'VFR' : 'A' + String(Math.round((R()?.legAlt?.(0) || 0) / 100)).padStart(3, '0')} DCT${c15.length ? ' ' + c15.join(' DCT ') + ' DCT' : ''}`,
    16: `${A || 'ZZZZ'}${hhmm(ete)}${alt ? ' ' + (ALT || 'ZZZZ') : ''}`, 18: c18.join(' '),
    19: `E/${String(P.aut).replace(/\D/g, '').padStart(4, '0')} P/${String(P.pob).padStart(3, '0')} R/${(P.vhf ? 'V' : '') + (P.elt ? 'E' : '') || 'NIL'}${P.jac ? ' J/' : ''} A/${limpia(P.col)}${P.tel ? ` N/TEL ${limpia(P.tel)}` : ''} C/${limpia(P.pic)}`};
  return {f, eobt: air ? ahora(m) : t, ete, dep: d, dest: a, air, dD: D || 'ZZZZ', dA: A || 'ZZZZ', firma: pts.map(p => p.id).join('|'), alt,
    msg: `(FPL-${f[7]}-${f[8].replace('/', '')}\n-${f[9]}-${f[10]}\n-${f[13]}\n-${f[15]}\n-${f[16]}\n-${f[18]})`};
}
// ---------- la revisión: lo que falta y lo que hay que saber ----------
const FPMZ = {LEBG: 'Burgos', LEHC: 'Huesca', LEBA: 'Córdoba', GCGM: 'La Gomera', GCHI: 'El Hierro', LESU: 'Andorra-La Seu', LESB: 'Son Bonet', LEAG: 'Algeciras'};
function revisa(m, x) {
  const P = piloto(), mal = [], ojo = [], por = [], n = R()?.pts?.length || 0;
  if (n < 2) return {mal: ['No hay ruta. Créala en el mapa: la salida, los puntos y el destino salen de ella.'], ojo, por, pre: 60};
  if (!/^[A-Z0-9]{2,7}$/.test(x.f[7])) mal.push('Falta la matrícula (casilla 7).');
  if (!limpia(P.tipo) && !limpia(P.typ)) mal.push('Falta el tipo de avión (casilla 9).');
  if (limpia(P.tipo) && x.f[9].startsWith('ZZZZ')) ojo.push('El designador de tipo tiene de 2 a 4 letras o cifras. Mientras, va como ZZZZ con el nombre en la casilla 18.');
  const au = String(P.aut).replace(/\D/g, '').padStart(4, '0'), am = +au.slice(0, 2) * 60 + +au.slice(2); if (!am || +au.slice(2) > 59) mal.push('Falta la autonomía, en horas y minutos (casilla 19).'); else if (am < x.ete + 30) mal.push(`La autonomía (${au.slice(0, 2)} h ${au.slice(2)} min) no llega al tiempo de vuelo más 30 minutos de reserva.`);
  if (!limpia(P.pic)) mal.push('Falta el nombre del piloto al mando (casilla 19).'); if (!limpia(P.col)) mal.push('Falta el color del avión (casilla 19): es lo que busca un equipo de rescate.');
  if (!(P.pob >= 1)) mal.push('Falta cuántos vais a bordo (casilla 19).');
  if (!P.v && !P.y) ojo.push('No has marcado ninguna radio.');
  const pd = pais(x.dep), pa = pais(x.dest), inter = pd && pa && pd !== pa;
  if (inter) { por.push('cruza una frontera'); if (!opc.eet.trim()) ojo.push('Cruzas una frontera: pon en EET/ la región de información (FIR) en que entras y los minutos desde la salida. Por ejemplo, LPPC0045.'); }
  const Z = zonasDe === x.firma ? zonas : null;
  if (Z) { if (Z.A.length) ojo.push(`La ruta entra en clase A (${Z.A.slice(0, 3).join(', ')}), donde no se puede volar en visual.`); if (Z.P.length) ojo.push(`La ruta cruza zona prohibida: ${Z.P.slice(0, 3).join(', ')}.`);
    if (Z.C.length) por.push(`entra en espacio controlado (${Z.C.slice(0, 4).join(', ')}${Z.C.length > 4 ? '…' : ''})`); if (Z.E.length) ojo.push(`Pasas por clase E (${Z.E.slice(0, 3).join(', ')}): confirma con la oficina si te lo exigen.`); if (Z.falta) ojo.push('No se han podido cargar los espacios aéreos: comprueba tú si entras en espacio controlado.'); }
  const fz = [oaci(x.dep), oaci(x.dest)].filter(c => FPMZ[c]).map(c => FPMZ[c]); if (fz.length) por.push(`${fz.join(' y ')}: zona de plan de vuelo obligatorio`);
  const S = CV().sol?.dia?.(x.dest.lat, x.dest.lon, x.eobt); if (S?.ocaso && x.eobt + x.ete * 60e3 > S.ocaso) { por.push('acaba después del ocaso'); ojo.push(`Llegas después del ocaso (${local(S.ocaso)}).`); }
  if (x.dep.usr) ojo.push('La salida es un punto del mapa, no un campo: irá con sus coordenadas.'); if (x.dest.usr) ojo.push('El destino es un punto del mapa, no un campo: irá con sus coordenadas.');
  const Q = PAIS[pd] || PAIS.ES, pre = pd === 'FR' ? inter ? 60 : 30 : Q.pre, falta = (x.eobt - ahora(m)) / 60e3;
  if (!x.air) { if (falta < 0) mal.push('La hora de salida ya ha pasado.'); else if (falta < pre) (m === 'real' && por.length ? mal : ojo).push(`Hay que presentarlo ${pre} minutos antes de la salida, y quedan ${Math.floor(falta)}. ${m === 'real' ? 'Retrasa la salida.' : 'En la realidad te lo rechazarían.'}`); if (falta > 120 * 60) mal.push('No se admite con más de 120 horas de antelación.'); if (pd === 'FR' && falta > 1440) mal.push('En Francia no se admite con más de 24 horas de antelación.'); }
  return {mal, ojo, por, pre, inter, controlado: !!Z?.C.length};
}
// qué espacios cruza la ruta a su altitud (con el relieve de cada punto, para los que se miden desde el suelo)
async function miraZonas() {
  const r = R(), pts = r?.pts || [], fir = pts.map(p => p.id).join('|'); if (pts.length < 2 || zonasDe === fir) return; const E = CV().espacios, z = {A: [], P: [], C: [], E: [], falta: false};
  try {
    await E.ensure(); const T = await CV().perfil.relieve(pts, r.legAlt, r.kt());
    for (const s of T.s) for (const it of E.hits(s.lat, s.lon, ['ctr', 'tma', 'p'])) { const h = Math.max(s.t || 0, s.alt ?? r.legAlt(s.leg)); if (h < E.ftAt(it.l, s.t) || h > E.ftAt(it.u, s.t)) continue; const l = it.g === 'p' ? z.P : it.c === 'A' ? z.A : it.c === 'E' ? z.E : /^[BCD]$/.test(it.c || '') || it.g === 'ctr' ? z.C : null; if (l && !l.includes(it.n)) l.push(it.n); }
  } catch { z.falta = true; }
  if ((R()?.pts || []).map(p => p.id).join('|') === fir) { zonas = z; zonasDe = fir; pinta(); }
}

// ---------- la vida del plan ----------
const EST = {borrador: 'Sin enviar', enviado: 'Enviado', rechazado: 'Rechazado', aceptado: 'Aceptado', vuelo: 'En vuelo', tierra: 'Sin cerrar', cerrado: 'Cerrado', cancelado: 'Cancelado', presentado: 'Presentado por ti'};
const vivo = p => p && !['cerrado', 'cancelado', 'rechazado'].includes(p.est);
// los planes que has enviado o guardado: con su ruta, para usarlos otro día. Se guardan solos (los 40 últimos)
const LK = 'pistalibre-fpl-lista', lista = () => lee(LK, []);
function archiva(p, m, est) {
  const l = lista(), i = l.findIndex(x => x.id === p.id), v = {...(i >= 0 ? l[i] : {foto: R().foto(), opc: {...opc}, id: p.id, m, dep: p.dep, dest: p.dest, mat: p.f[7]}), est: est || p.est, eobt: p.eobt};
  if (i >= 0) l[i] = v; else l.unshift(v); try { pon(LK, l.slice(0, 40)); return true; } catch { di('No queda sitio en el aparato para guardar el plan de vuelo.'); return false; }
}
const guarda = (m, p) => { pon(K[m], p); archiva(p, m); pinta(); };
const apunta = (m, p, est, t, msg) => { if (est) p.est = est; p.hist.unshift({h: ahora(m), t, ...(msg ? {msg} : {})}); guarda(m, p); };
const nuevo = (m, x, est) => ({id: Date.now(), est, f: x.f, msg: x.msg, eobt: x.eobt, ete: x.ete, dep: corto(x.dep), dest: corto(x.dest), dc: {lat: x.dep.lat, lon: x.dep.lon}, ac: {lat: x.dest.lat, lon: x.dest.lon}, idD: x.dep.id, idA: x.dest.id, dD: x.dD, dA: x.dA, pd: pais(x.dep), pa: pais(x.dest), air: x.air, hist: []});
const mens = {   // los mensajes asociados (Doc 4444 de la OACI)
  DLA: (p, t) => `(DLA-${p.f[7]}-${p.dD}${utc(t)}-${p.dA}-DOF/${dof(t)})`, CNL: p => `(CNL-${p.f[7]}-${p.dD}${utc(p.eobt)}-${p.dA}-DOF/${dof(p.eobt)})`,
  DEP: (p, t) => `(DEP-${p.f[7]}-${p.dD}${utc(t)}-${p.dA}-DOF/${dof(t)})`, ARR: (p, t, c) => `(ARR-${p.f[7]}-${p.dD}${utc(p.eobt)}-${p.dA}${c && c !== p.dA ? '-' + c : ''}${utc(t)})`};
const di = (t, ms = 6000, o) => { CV().toast(t, ms, o); };
function enviaSim() {
  if (!simOn()) return di('Abre el simulador para el envío virtual.');
  const x = arma('sim'), v = revisa('sim', x); if ((R()?.pts?.length || 0) < 2) return di(v.mal[0]);
  const p = nuevo('sim', x, 'enviado'); apunta('sim', p, 'enviado', 'Enviado a la oficina virtual.', x.msg);
  setTimeout(() => {
    const q = plan('sim'); if (!q || q.id !== p.id || q.est !== 'enviado') return;
    if (v.mal.length) { apunta('sim', q, 'rechazado', `RECHAZADO (REJ). ${v.mal.join(' ')}`); di('Simulado: plan de vuelo rechazado. Mira el motivo en «Plan de vuelo».'); return CV().decir?.('Plan de vuelo rechazado.', 1); }
    q.ctl = v.controlado || v.inter; apunta('sim', q, x.air ? 'vuelo' : 'aceptado', `ACEPTADO (ACK).${x.air ? ' Presentado en vuelo: en la realidad se hace por radio, y la casilla 18 lleva DEP/ con la dependencia que lo recibe.' : ` Salida prevista a las ${local(q.eobt)}.`}${v.ojo.length ? ' Ojo: ' + v.ojo.join(' ') : ''}`);
    if (x.air) { q.sale = ahora('sim'); guarda('sim', q); } di('Simulado: plan de vuelo aceptado.'); CV().decir?.('Plan de vuelo aceptado.', 1);
  }, 4000);
}
function hazlo(m, que, extra) {
  const p = plan(m); if (!p) return; const t = ahora(m), s = m === 'sim' ? 'Simulado: ' : '';
  if (que === 'dla') { const n = extra; p.eobt = n; p.f[13] = p.dD + utc(n); p.f[18] = p.f[18].replace(/DOF\/\d{6}/, `DOF/${dof(n)}`); p.dla = false; sal[m] = n; apunta(m, p, null, `Demora: nueva salida a las ${local(n)}.${m === 'real' ? ' Comunícala a la oficina.' : ''}`, mens.DLA(p, n)); }
  if (que === 'cnl') apunta(m, p, 'cancelado', m === 'real' ? 'Cancelado en la app. Comunícalo también a la oficina.' : 'Cancelado.', mens.CNL(p));
  if (que === 'dep') { p.sale = t; apunta(m, p, 'vuelo', `Salida a las ${local(t)}.`, mens.DEP(p, t)); }
  if (que === 'arr') { const c = CV().campoCerca?.(m === 'sim' ? CV().simEstado?.() || p.ac : pos() || p.ac, 3), o = oaci(c); apunta(m, p, 'cerrado', `Cerrado: llegada a ${c ? corto(c) : p.dest} a las ${local(p.llega || t)}.`, mens.ARR(p, p.llega || t, o)); di(s + 'plan de vuelo cerrado.'); }
  if (que === 'pre') apunta(m, p, 'presentado', 'Has marcado que lo has presentado en la oficina oficial.'); if (que === 'ace') apunta(m, p, 'aceptado', 'Has marcado que te lo han aceptado.');
}
const pos = () => CV().gpsPos && Number.isFinite(CV().gpsPos.lat) ? CV().gpsPos : null;
// vigila la salida, la llegada y los plazos, del virtual y del de verdad
let quieto = 0;
setInterval(() => {
  { const p = plan('sim'), e = CV().simEstado?.(); if (p && vivo(p) && e && !CV().simPausado?.()) {
    const t = CV().ahora();
    if (p.est === 'aceptado' && !e.suelo && e.gs > 40) { p.sale = t; apunta('sim', p, 'vuelo', `Salida a las ${local(t)}. En la realidad, la comunicas tú o la torre: es lo que activa el plan.`, mens.DEP(p, t)); di('Simulado: plan de vuelo activado con tu salida.'); }
    else if (p.est === 'aceptado' && !p.dla && t > p.eobt + (p.ctl ? 30 : 60) * 60e3) { p.dla = true; apunta('sim', p, null, `Ha pasado más de ${p.ctl ? 30 : 60} minutos de la hora de salida sin despegar ni avisar: en la realidad, el plan se cancela solo. Manda una demora.`); di('Simulado: tu plan de vuelo caduca. Manda una demora.'); }
    else if (p.est === 'vuelo' && e.suelo && e.gs < 1) { p.llega = t; apunta('sim', p, 'tierra', `Has aterrizado a las ${local(t)}. Falta cerrar el plan.`); di('Simulado: has aterrizado. Cierra el plan de vuelo.', 8000); CV().decir?.('Has aterrizado. Acuérdate de cerrar el plan de vuelo.', 1); }
    else if (p.est === 'tierra' && !e.suelo && e.gs > 40) { p.llega = null; p.sar = false; apunta('sim', p, 'vuelo', 'Vuelves a despegar: el plan sigue abierto.'); }
    if (['vuelo', 'tierra'].includes(p.est) && !p.sar && t > (p.sale || p.eobt) + (p.ete + 30) * 60e3) { p.sar = true; apunta('sim', p, null, 'Han pasado 30 minutos de tu hora de llegada sin noticias tuyas: en la realidad empezaría la fase de incertidumbre (INCERFA) y te buscarían.'); di('Simulado: nadie sabe si has llegado. En la realidad empezarían a buscarte.', 9000); }
  } }
  { const p = plan('real'); if (!p || !['presentado', 'aceptado', 'vuelo', 'tierra'].includes(p.est)) return; const t = Date.now(), g = CV().vueloCtl?.hay === 'real' ? CV().vueloCtl.nav() : null;
    if (g?.hay && ['presentado', 'aceptado'].includes(p.est) && g.gs > 45 && Math.abs(t - p.eobt) < 3 * 3600e3) { p.sale = t; apunta('real', p, 'vuelo', `La app te ve en vuelo desde las ${local(t)}. Comunica la salida si no lo ha hecho la torre.`, mens.DEP(p, t)); di('Comunica la salida para activar el plan de vuelo.', 9000); }
    else if (g?.hay && p.est === 'vuelo' && g.gs != null && g.gs < 5) { quieto = quieto || t; if (t - quieto > 60e3) { quieto = 0; p.llega = t - 60e3; apunta('real', p, 'tierra', `Parece que has aterrizado a las ${local(p.llega)}. Falta cerrar el plan.`); avisaCierre(); } }
    else quieto = 0;
    if (['vuelo', 'tierra'].includes(p.est) && t > (p.sale || p.eobt) + (p.ete + 10) * 60e3 && t - (p.avis || 0) > 10 * 60e3) { p.avis = t; pon(K.real, p); avisaCierre(); }
    if (['presentado', 'aceptado'].includes(p.est) && !p.dla && t > p.eobt + 20 * 60e3) { p.dla = true; pon(K.real, p); di('Tu plan de vuelo tenía la salida hace 20 minutos. Si te retrasas, comunica una demora o se cancelará.', 12000); pinta(); }
  }
}, 2000);
function avisaCierre() { navigator.vibrate?.([300, 150, 300]); di('Cierra el plan de vuelo: si no avisas de que has llegado, empezarán a buscarte.', 15000, {ojo: 'plan', fijo: 1}); CV().decir?.('Cierra el plan de vuelo.', 1); }

// ---------- la hoja ----------
let dlg = null;
const inp = (k, t, x = '', ay = '') => `<label class="pc"><span>${t}</span><input data-p="${k}" autocomplete="off" ${x} title="${esc(ay || t)}"></label>`, chk = (k, t, ay) => `<label class="pk" title="${esc(ay || t)}"><input type="checkbox" data-p="${k}"> ${t}</label>`;
const CAS = {7: 'Identificación', 8: 'Reglas y tipo de vuelo', 9: 'Tipo y estela', 10: 'Equipo', 13: 'Salida y hora (UTC)', 15: 'Velocidad, nivel y ruta', 16: 'Destino, duración y alternativo', 18: 'Otros datos', 19: 'Información suplementaria'};
function abre(m) {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja fpl'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Plan de vuelo</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <div class="pseg" role="group" aria-label="Para qué es"><button type="button" data-m="sim" title="Envío virtual, para practicar">Simulador</button><button type="button" data-m="real" title="Prepararlo para la oficina oficial">Vuelo real</button></div>
      <p class="pband"></p><section class="pestado"></section>
      <section class="pform"><h3>El vuelo</h3><p class="prut"></p><p class="phace"></p>
        <div class="pg"><label class="pc"><span>Hora de salida (la de fuera de calzos)</span><input type="datetime-local" class="psal" title="Hora local de salida. En el plan va en UTC"></label>
          <label class="pc"><span>Campo alternativo</span><select class="palt" title="Adónde irías si no puedes aterrizar en el destino"></select></label>
          <label class="pc"><span>Nivel de crucero</span><select class="pniv" title="En visual sin control basta con VFR"><option value="VFR">VFR (sin nivel fijo)</option><option value="A">La altitud de la ruta</option></select></label>
          <label class="pc"><span>Observaciones</span><input class="prmk" maxlength="120" title="Casilla 18, RMK/" autocomplete="off"></label>
          <label class="pc peet"><span>FIR y minutos (EET/)</span><input class="peeti" maxlength="60" placeholder="LPPC0045" title="Al cruzar una frontera: la FIR y el tiempo desde la salida" autocomplete="off"></label></div>
        <details class="pyo"><summary>Tu avión y tú <small></small></summary><p class="pnota">Se guarda solo en este aparato.</p><div class="pg">
          ${inp('mat', 'Matrícula', 'maxlength="10" autocapitalize="characters" placeholder="EC-ABC"')}${inp('tipo', 'Designador OACI del tipo, si lo sabes', 'maxlength="4" autocapitalize="characters"', 'Vacío: va como ZZZZ con el nombre del avión, que siempre vale')}${inp('typ', 'Nombre del avión', 'maxlength="40"')}${inp('col', 'Color y marcas', 'maxlength="50" placeholder="Blanco y azul"')}
          ${inp('aut', 'Autonomía (horas y minutos)', 'maxlength="5" inputmode="numeric" placeholder="0400"', 'Cuatro cifras: 0400 son 4 horas')}${inp('pob', 'Personas a bordo', 'type="number" min="1" max="99" inputmode="numeric"')}${inp('pic', 'Piloto al mando', 'maxlength="50"')}${inp('tel', 'Teléfono (opcional)', 'maxlength="20" inputmode="tel"', 'Para que te localicen si no cierras el plan')}
          <label class="pc"><span>Transpondedor</span><select data-p="xp" title="Casilla 10b"><option value="N">No llevo</option><option value="A">Modo A</option><option value="C">Modo A y C</option><option value="S">Modo S (altitud e identificación)</option></select></label></div>
          <div class="pks">${chk('v', 'Radio VHF')}${chk('y', 'Radio 8,33 kHz')}${chk('g', 'GNSS (GPS)')}${chk('o', 'VOR')}${chk('vhf', 'Emergencia 121,5')}${chk('elt', 'Radiobaliza ELT o PLB')}${chk('jac', 'Chalecos')}</div></details>
        <div class="prev" aria-live="polite"></div></section>
      <section class="pcas"><h3>El formulario</h3><p class="pnota pcn"></p><div class="pcl">${Object.entries(CAS).map(([k, t]) => `<button type="button" data-c="${k}" title="Copiar la casilla ${k}"><i>${k}</i><span><small>${t}</small><b></b></span></button>`).join('')}</div></section>
      <section class="pacc"></section><section class="phist"></section><details class="pyo pmis"><summary>Mis planes <small></small></summary><ul></ul></details>
      <p class="pnota pfu">Oficinas y plazos: AIP España ENR 1.10 y AIC 07/26, AIP de Portugal y de Francia, consultados el 23/12/2026. Compruébalos antes de volar: pueden cambiar. Prototipo, no apto para navegación.</p>`;
    dlg.addEventListener('click', pulsa); dlg.addEventListener('input', cambia); dlg.addEventListener('change', cambia);
  }
  modoD = m || (simOn() && !CV().simwin?.real && CV().modos?.modo === 'sim' ? 'sim' : 'real');
  const P = piloto(); for (const e of $$('[data-p]', dlg)) if (e.type === 'checkbox') e.checked = !!P[e.dataset.p]; else e.value = P[e.dataset.p] ?? '';
  $('.prmk', dlg).value = opc.rmk; $('.peeti', dlg).value = opc.eet; $('.pniv', dlg).value = opc.niv === 'VFR' ? 'VFR' : 'A'; ponSal();
  { const pts = R()?.pts || [], a = pts.at(-1), l = a ? (CV().all || []).filter(c => c.c !== 'heli' && c.id !== a.id && !c.cerrado).map(c => ({c, d: CV().km(a, c) / 1.852})).sort((p, q) => p.d - q.d).slice(0, 25) : []; if (!l.some(o => o.c.id === opc.alt)) opc.alt = '';
    $('.palt', dlg).innerHTML = `<option value="">Ninguno</option>` + l.map(o => `<option value="${esc(o.c.id)}">${esc(corto(o.c))}${o.c.icao ? ' · ' + esc(o.c.n) : ''}, a ${Math.round(o.d)} NM</option>`).join(''); $('.palt', dlg).value = opc.alt; }
  $('.pyo:not(.pmis)', dlg).open = !P.mat || !P.pic || !P.aut || !P.col; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; pinta(); miraZonas();
}
const ponSal = () => { const d = new Date(salida(modoD)); $('.psal', dlg).value = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
function cambia(e) {
  const t = e.target, k = t.dataset.p;
  if (k) { const P = lee(PK, {}); P[k] = t.type === 'checkbox' ? t.checked : k === 'pob' ? Math.max(1, +t.value || 1) : t.value; pon(PK, {...piloto(), ...P}); }
  else if (t.matches('.psal')) { const v = new Date(t.value).getTime(); if (v) sal[modoD] = v; } else if (t.matches('.palt')) opc.alt = t.value; else if (t.matches('.prmk')) opc.rmk = t.value; else if (t.matches('.peeti')) opc.eet = t.value; else if (t.matches('.pniv')) opc.niv = t.value;
  else if (t.matches('.pofi')) { const o = lee(OK, {}), d = R()?.pts?.[0]; if (d) { if (t.value) o[d.id] = t.value; else delete o[d.id]; pon(OK, o); } }
  pinta();
}
async function copia(t, q) { try { await navigator.clipboard.writeText(t); di(`${q} copiado.`, 2000); } catch { di('No se ha podido copiar: mantén pulsado el texto y cópialo a mano.'); } }
function pulsa(e) {
  if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
  if (b.dataset.m) { modoD = b.dataset.m; ponSal(); return pinta(); }
  if (b.dataset.c) { const x = arma(modoD); return copia(casillas(x)[b.dataset.c], `Casilla ${b.dataset.c}:`); }
  if (a === 'borr') { const x = arma(modoD); if (archiva(nuevo(modoD, x, 'borrador'), modoD)) di('Guardado en «Mis planes», con su ruta.'); return pinta(); }
  if (a === 'usa' || a === 'fuera') { const l = lista(), i = l.findIndex(x => String(x.id) === b.dataset.id); if (i < 0) return; if (a === 'fuera') { l.splice(i, 1); pon(LK, l); return pinta(); }
    return R().carga(l[i].foto).then(v => { if (!v) return; Object.assign(opc, l[i].opc); sal[modoD] = null; di('Cargado, con su ruta. Pon la hora de salida.'); abre(modoD); }); }
  if (a === 'sim') return enviaSim(); if (a === 'copia') return copia((congelado() || arma(modoD)).msg, 'Mensaje');
  if (a === 'pre') { const x = arma('real'), v = revisa('real', x); if (v.mal.length) return di(v.mal[0]); guarda('real', nuevo('real', x, 'presentado')); return hazlo('real', 'pre'); }
  if (a === 'dla') { const p = plan(modoD), n = Math.max(ahora(modoD), p.eobt) + 30 * 60e3; hazlo(modoD, 'dla', Math.ceil(n / 300e3) * 300e3); return ponSal(); }
  if (a === 'nuevo') { localStorage.removeItem(K[modoD]); sal[modoD] = null; ponSal(); return pinta(); }
  if (['cnl', 'dep', 'arr', 'ace'].includes(a)) return hazlo(modoD, a);
}
const congelado = () => { const p = plan(modoD); return vivo(p) ? p : null; }, casillas = x => (congelado() || x).f;
const bot = (a, t, c = '', ay = t) => `<button type="button" data-a="${a}" class="${c}" title="${esc(ay)}">${t}</button>`, enl = (h, t, ay, c = '') => `<a href="${h}" ${h.startsWith('tel') ? '' : 'target="_blank" rel="noopener"'} class="${c}" title="${esc(ay)}">${t}</a>`, tel = n => 'tel:' + (/^\+/.test(n) ? '' : '+34') + n.replace(/ /g, '');
const pone = (el, h) => { if (el._h !== h) el.innerHTML = el._h = h; };
function pinta() {
  document.dispatchEvent(new CustomEvent('planvuelo')); if (!dlg?.open) return; const m = modoD, x = arma(m), p = plan(m), v = revisa(m, x), viv = vivo(p), q = s => $(s, dlg), hay = (R()?.pts?.length || 0) > 1;
  dlg.classList.toggle('desim', m === 'sim'); for (const b of $$('[data-m]', dlg)) b.setAttribute('aria-pressed', String(b.dataset.m === m));
  q('.pband').textContent = m === 'sim' ? 'SIMULADO: es una práctica. No le llega a ninguna oficina.' : 'La app lo prepara, pero todavía no lo envía: lo presentas tú en la oficina oficial.';
  pone(q('.pestado'), p ? `<b class="e-${p.est}">${EST[p.est]}</b><span>${esc(p.f[7])} · ${esc(p.dep)} → ${esc(p.dest)} · salida ${local(p.eobt)} · ${p.ete} min</span>` : ''); q('.pestado').hidden = !p;
  q('.pform').hidden = viv; q('.pcas').hidden = !hay && !viv;
  if (hay) { pone(q('.prut'), `<b>${esc(corto(x.dep))} → ${esc(corto(x.dest))}</b> ${R().pts.length > 2 ? `con ${R().pts.length - 2} ${R().pts.length === 3 ? 'punto' : 'puntos'} de paso · ` : '· '}${x.ete} min · salida a las ${utc(x.eobt).replace(/(..)(..)/, '$1:$2')} UTC`);
    const mir = zonasDe !== x.firma; pone(q('.phace'), v.por.length ? `<b>El plan de vuelo es obligatorio</b>: ${esc(v.por.join('; '))}.` : zonasDe === x.firma && zonas?.falta ? 'No se ha podido comprobar si es obligatorio: no se han cargado los espacios aéreos.' : mir ? 'Mirando por qué espacios aéreos pasas…' : 'Por lo que ve la app, no es obligatorio. Aun así, presentarlo te da el servicio de alerta: si no llegas, te buscan.'); }
  else { pone(q('.prut'), ''); pone(q('.phace'), ''); }
  q('.peet').hidden = !v.inter; { const P = piloto(); q('.pyo:not(.pmis) small').textContent = [P.mat, P.typ, P.pic].filter(Boolean).join(' · '); }
  pone(q('.prev'), viv ? '' : v.mal.map(t => `<p class="mal">${esc(t)}</p>`).join('') + v.ojo.map(t => `<p class="ojo">${esc(t)}</p>`).join('') + (!v.mal.length && !v.ojo.length ? '<p class="bien">Está completo.</p>' : ''));
  { const f = casillas(x); for (const b of $$('.pcl [data-c]', dlg)) $('b', b).textContent = f[b.dataset.c] || '—'; q('.pcn').textContent = m === 'real' ? 'Toca una casilla para copiarla y pegarla en ICARO. La 19 no viaja en el mensaje: la guarda la oficina.' : 'Las mismas casillas que en la realidad. Toca una para copiarla.'; }
  let h = '';
  if (m === 'sim') h = !viv ? bot('sim', 'Enviar a control (virtual)', 'pr', 'Lo revisa una oficina ficticia') : p.est === 'aceptado' ? bot('dla', 'Demorar 30 minutos', '', 'Manda un mensaje de demora (DLA)') + bot('cnl', 'Cancelar el plan', 'no') : p.est === 'vuelo' ? bot('arr', 'Cerrar el plan', '', 'Avisar de la llegada') + '<p class="pnota">Al aterrizar te avisa para que lo cierres.</p>' : p.est === 'tierra' ? bot('arr', 'Cerrar el plan', 'pr', 'Avisar de la llegada') : '<p class="pnota">La oficina virtual lo está mirando…</p>';
  else {
    const c = viv ? CV().byId?.[p.est === 'tierra' || p.est === 'vuelo' ? p.idA : p.idD] : x.dep, L = PAIS[viv ? (['tierra', 'vuelo'].includes(p.est) ? p.pa : p.pd) || 'ES' : pais(x.dep) || 'ES'], o = c ? oficina(c) : null, es = L === PAIS.ES;
    const llama = o ? enl(tel(o.tel), `Llamar: ${o.tel}`, `Llamar a ${o.n}`, 'tl') : '';
    const eli = es && c && !deCampo[c.id] ? `<label class="pc"><span>Oficina de ${esc(corto(c))}: no está en la tabla que tiene la app. Míralo en el AIP (ENR 1.10) y elígela</span><select class="pofi" title="Qué ARO lleva este campo"><option value="">Sin elegir</option>${Object.entries(OFI).map(([k, f]) => `<option value="${k}"${o?.z == k ? ' selected' : ''}>${esc(f.n)}${REF[k] ? ` (${REF[k]})` : ''}</option>`).join('')}</select></label>` : '';
    if (!viv) h = !hay ? '' : `<h3>Presentarlo</h3><p>${o ? `Te toca <b>${esc(o.n)}</b>.` : ''} ${es && o ? `En ICARO, elige ${/^\d/.test(o.z) ? '«ARO CENTRALIZADA» como oficina' : 'esa oficina'}. ` : ''}${esc(L.nota)}</p>${eli}<div class="pbs">${bot('copia', 'Copiar el mensaje entero', '', 'El FPL en formato OACI')}${enl(L.web, `Abrir ${L.sitio}`, 'Se abre la web oficial', 'pr')}${llama}</div><p class="pnota">Por teléfono, díctalo en el orden de las casillas.</p>${bot('pre', 'Ya lo he presentado', '', 'Solo lo apunta en la app, para recordarte los plazos y el cierre')}`;
    else h = p.est === 'presentado' ? `<p>Espera a que te confirmen que está aceptado: hasta entonces no hay plan de vuelo.</p>${bot('ace', 'Me lo han aceptado', 'pr')}<div class="pbs">${enl(L.web, `Ver en ${L.sitio}`, 'Web oficial')}${llama}</div>${bot('dla', 'Demorar 30 minutos', '', 'Prepara el mensaje: comunícalo tú')}${bot('cnl', 'Cancelar', 'no')}`
      : p.est === 'aceptado' ? `<p>Al salir, comunica la salida a la torre o a la oficina: es lo que lo activa. Si te retrasas más de 30 minutos (60 si no entras en espacio controlado), comunica una demora.</p>${bot('dep', 'He salido', 'pr')}<div class="pbs">${llama}</div>${bot('dla', 'Demorar 30 minutos', '', 'Prepara el mensaje: comunícalo tú')}${bot('cnl', 'Cancelar', 'no')}`
      : `<p><b>Cierra el plan nada más llegar</b>: ${esc(L.cierra)}. Si no avisas, empezarán a buscarte.</p>${eli}<div class="pbs">${llama}</div>${bot('arr', 'Ya lo he cerrado', 'pr', 'Márcalo cuando te lo haya confirmado la oficina')}`;
  }
  if (hay && !viv) h += bot('borr', 'Guardarlo para otro día', '', 'Lo deja en «Mis planes», con su ruta, sin enviarlo');
  if (p && !viv) h += bot('nuevo', 'Borrar el anterior', '', 'Quita de aquí el último plan'); pone(q('.pacc'), h);
  pone(q('.phist'), p?.hist?.length ? `<h3>Lo que ha pasado</h3><ol>${p.hist.map(i => `<li><time>${local(i.h)}</time><span>${esc(i.t)}${i.msg ? `<code>${esc(i.msg)}</code>` : ''}</span></li>`).join('')}</ol>` : '');
  { const l = lista(); q('.pmis').hidden = !l.length; q('.pmis small').textContent = l.length === 1 ? '1 guardado' : `${l.length} guardados`;
    pone(q('.pmis ul'), l.map(i => `<li><span><b>${esc(i.dep)} → ${esc(i.dest)}</b><small>${new Date(i.eobt).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric'})} · ${local(i.eobt)} · ${esc(i.mat)} · ${i.m === 'sim' ? 'simulado' : 'real'} · ${esc(EST[i.est] || '')}</small></span><button type="button" data-a="usa" data-id="${i.id}" title="Cargar este plan y su ruta">Usar</button><button type="button" data-a="fuera" data-id="${i.id}" title="Borrar este plan de la lista" aria-label="Borrar">✕</button></li>`).join('')); }
}
CV().planVuelo = {abre, lista, arma, revisa, plan, get sim() { const p = plan('sim'); return vivo(p) ? p : null; }, get real() { const p = plan('real'); return vivo(p) ? p : null; }, est: p => EST[p?.est] || '', oficina,
  // para la IA de la radio y el ángel: lo que un controlador tendría delante
  paraIA() { const e = simOn(), p = plan(e ? 'sim' : 'real'); return vivo(p) && ['aceptado', 'vuelo', 'tierra'].includes(p.est) ? {estado: EST[p.est], identificacion: p.f[7], salida: p.f[13], ruta: p.f[15], destino: p.f[16], otros: p.f[18]} : 'no consta ningún plan de vuelo'; }};
}
