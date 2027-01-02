{
// Radio, sin IA y sin conexión (con los datos de la app):
//  · Plan de radio de la ruta: qué frecuencias vas a necesitar, en orden, y dónde llamar antes de cada espacio.
//  · En vuelo y en el simulador, en la barra del GPS: la frecuencia activa y la siguiente, con aviso (voz y texto)
//    unos minutos antes de entrar en un espacio con frecuencia y al acercarte al destino.
//  · Llamadas ya rellenadas (tu indicativo, posición, altitud, estación…), en español y en inglés, con 🔊.
//  · Bloc de autorizaciones (QNH, pista, transpondedor…) y chuleta de fraseología, con el fallo de radio.
// Orientativo: manda lo que diga el controlador, el AIP y la formación del piloto.
const CV = () => window.CV;
const esc = s => CV().esc(String(s ?? ''));
const R_NM = 3440.065, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon), h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2; return 2 * R_NM * Math.asin(Math.sqrt(h)); };
const brg = (a, b) => (deg(Math.atan2(Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat)), Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon)))) + 360) % 360;
const destino = (p, t, d) => { const δ = d / R_NM, θ = rad(t), φ1 = rad(p.lat), λ1 = rad(p.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  return {lat: deg(φ2), lon: deg(λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)))}; };
const K = {yo: 'pistalibre-radio-yo', tipo: 'pistalibre-radio-tipo', pob: 'pistalibre-radio-pob', idioma: 'pistalibre-radio-idioma', voz: 'pistalibre-radio-voz',
  bloc: 'pistalibre-radio-bloc', notas: 'pistalibre-radio-notas', pest: 'pistalibre-radio-pestana', sit: 'pistalibre-radio-sit', lado: 'pistalibre-radio-lado'};
const ls = k => localStorage.getItem(k) || '';
const en = () => ls(K.idioma) === 'en';
const vozOn = () => ls(K.voz) !== '0';

// ---------- frecuencias: tipo de servicio y nombre de la estación ----------
const NO = /\b(EMR|EMERG\w*|EMER|FIRE|MIL|PMSV|PTD|POST|MISC|OPS|COMPANY|METRO|GCA|AWOS)\b/i;
const ROLES = [['atis', /\bATIS\b/i], ['del', /\b(DEL|CLD|CLR|DLV|DLVR|DELIVERY)\b/i], ['gnd', /\b(GND|GMC|GROUND|RODADURA)\b/i], ['twr', /\b(TWR|TOWER|TORRE)\b/i],
  ['app', /\b(APP|APPROACH|APROXIMACI[OÓ]N|DEP|DEPARTURE|ACC|CONTROL|RADAR|CON)\b/i], ['afis', /\b(AFIS|INFORMATION|INFORMACI[OÓ]N|INFO|RADIO|RDO|FIS)\b/i],
  ['auto', /(\bCTAF\b|\bUNICOM\b|\bUNIC\b|\bMULTICOM\b|\bSAFETYCOM\b|\bA\/A\b|\bAIR\/AIR\b|\bA\/G\b|\bTRAFFIC\b|\bTR[AÁ]FICO\b|AUTO ?INFO|\bBANDA\b|\bRF\b|\bVHF\b|\bOTRA\b|\bAEROCLUB\b|\bVFR\b)/i]];
const ROL = {atis: ['ATIS', 'ATIS'], del: ['Autorizaciones', 'Delivery'], gnd: ['Rodadura', 'Ground'], twr: ['Torre', 'Tower'], app: ['Aproximación', 'Approach'],
  afis: ['Información', 'Information'], auto: ['tráfico', 'Traffic']};
const ORDEN = {twr: 0, afis: 1, auto: 2, app: 3, gnd: 4, del: 5, atis: 6};
const rolDe = s => (ROLES.find(([, re]) => re.test(s)) || [])[0] || null;
// centros de control (ACC/FIR): su código no es de ningún campo («118.750 LECM» es Madrid, no un aeródromo)
const CENTROS = {LECM: 'Madrid', LECB: 'Barcelona', LECS: 'Sevilla', LECP: 'Palma', GCCC: 'Canarias', LPPC: 'Lisboa', LPPO: 'Santa Maria',
  LFFF: 'Paris', LFBB: 'Bordeaux', LFMM: 'Marseille', LFRR: 'Brest', LFEE: 'Reims'};
let refBase = null;                                     // un código OACI solo vale si ese campo está cerca (< 60 NM) del espacio
const campoCerca = c => { const a = campoIcao(c); return a && (!refBase || nm(refBase, a) < 60) ? a : null; };
const limpia = s => s.replace(/_/g, ' ').replace(/\b[A-Z]{4}\b(?= |$)/g, m => CENTROS[m] ? `@${m}` : campoCerca(m) ? `#${m}` : m)
  .replace(new RegExp(ROLES.map(([, re]) => re.source).join('|'), 'gi'), ' ').replace(/[\/\-–]+\s*$/, '').replace(/\s+/g, ' ').trim();
const MIN = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'd\'']);
const titulo = s => s.toLowerCase().split(' ').map((w, i) => i && MIN.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const campoIcao = c => (CV().all || []).find(a => a.icao === c) || null;
// nombre para la radio: «F.G.L. Airport Granada-Jaén» → «Granada», «Adolfo Suárez Madrid–Barajas Airport» → «Madrid»
const LLAMA = {LECU: 'Cuatro Vientos', LEVS: 'Cuatro Vientos', LETO: 'Torrejón'};   // (se llaman por su nombre, no por el de la ciudad)
function corto(a) {
  if (LLAMA[a.icao]) return LLAMA[a.icao];
  let t = a.n.replace(/F\.G\.L\.\s*/g, '').replace(/\b(Adolfo Suárez|Airport|Airfield|Aerodrome|Airstrip|Heliport|Aeropuerto|Aeródromo privado|Aeródromo|Aerodromo|Aérodrome|Helipuerto|Campo de vuelos?|Campo de ultraligeros|Base Aérea|^Pista)\b/gi, ' ')
    .replace(/^\s*(de|del|d')\s+/i, '').replace(/\s+/g, ' ').trim();
  if (/[-–]/.test(t) && !/\s[-–]\s/.test(t)) t = t.split(/[-–]/)[0];
  return t.trim() || a.n;
}
const mhzOk = f => { const v = parseFloat(f); return v >= 118 && v < 137; };
const fmtMhz = f => { const [e, d = ''] = String(f).split('.'); return `${e}.${(d + '000').slice(0, 3)}`; };
// base del nombre: lo que no es el tipo de servicio; un código OACI se cambia por el nombre del campo
function base(txt, porDefecto) {
  let b = limpia(txt || '');
  b = b.replace(/@([A-Z]{4})/g, (_, c) => CENTROS[c]).replace(/#([A-Z]{4})/g, (_, c) => corto(campoIcao(c))).replace(/\b[A-Z]{4}\b/g, '').replace(/[:\/]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!b || /^[A-Z]{1,3}$/.test(b)) return porDefecto;
  return /[a-z]/.test(b) ? b : titulo(b);
}
const nombreEst = (e, ing) => e.rol === 'auto' ? (ing ? `${e.base} Traffic` : `${e.base} tráfico`) : e.rol === 'atis' ? `${e.base} ATIS` : `${e.base} ${ROL[e.rol][ing ? 1 : 0]}`;
// frecuencias de un aeródromo, ordenadas (la principal primero)
function estCampo(a) {
  if (!a) return [];
  refBase = a;
  const out = [], vistas = new Set();
  for (const q of a.fq || []) {
    const s = `${q.t || ''} ${q.d || ''}`;
    if (!mhzOk(q.f) || NO.test(s)) continue;
    const rol = rolDe(q.t || '') || rolDe(q.d || '') || 'auto', mhz = fmtMhz(q.f);
    if (vistas.has(rol + mhz)) continue; vistas.add(rol + mhz);
    out.push({mhz, rol, base: base(q.d, corto(a)), campo: a});
  }
  return out.sort((x, y) => ORDEN[x.rol] - ORDEN[y.rol]);
}
const principal = a => estCampo(a).find(e => e.rol !== 'atis' && e.rol !== 'gnd' && e.rol !== 'del') || null;
// frecuencias de un espacio aéreo: «118.500 TWR», «119.650 MENORCA TWR», «120.700»
const ROLGRUPO = {ctr: 'twr', tma: 'app'};
function baseEsp(it) {
  const cods = it.n.match(/\b[A-Z]{4}\b/g) || [], acc = cods.find(x => CENTROS[x]);
  if (acc) return CENTROS[acc];
  const c = cods.map(campoCerca).find(Boolean);
  if (c) return corto(c);
  return titulo(it.n.replace(/\b(CTR|TMA|ATZ|CTA|RMZ|TMZ|FIZ|TSA|TRA|SECTOR|SECT|PJE|AFIS|TFC|FIS|ACC|UIR|FIR)\b/gi, ' ').replace(/[:\/()]+/g, ' ')
    .replace(/\b\d+[A-Z]?\b/g, ' ').replace(/\s+/g, ' ').trim()) || it.n;
}
function estEsp(it) {
  refBase = it.bb ? {lat: (it.bb[0] + it.bb[2]) / 2, lon: (it.bb[1] + it.bb[3]) / 2} : null;
  return (it.f || []).map(s => {
    const m = String(s).match(/(\d{3}\.\d+)\s*(.*)/); if (!m || !mhzOk(m[1]) || NO.test(m[2])) return null;
    return {mhz: fmtMhz(m[1]), rol: rolDe(m[2]) || ROLGRUPO[it.g] || 'afis', base: base(m[2], baseEsp(it)), it};
  }).filter(Boolean).sort((x, y) => (x.rol === 'atis') - (y.rol === 'atis'));
}
// lo que pide el espacio: autorización, contacto o solo escucha
function pide(it) {
  if (/^[A-D]$/.test(it.c || '')) return 'aut';
  if (it.g === 'ctr') return /ATZ/i.test(it.n) ? 'con' : 'aut';
  return it.g === 'rmz' ? 'con' : 'inf';
}
const PIDE = {aut: 'Autorización: llama antes de entrar y no entres hasta que te autoricen', con: 'Contacto radio obligatorio: llama antes de entrar',
  inf: 'Frecuencia de la zona: escúchala y notifica si procede'};
const PRIO = {aut: 0, con: 1, inf: 2};
const porPrio = (a, b) => PRIO[pide(a)] - PRIO[pide(b)] || (a.u?.[0] ?? 9e4) - (b.u?.[0] ?? 9e4);

// ---------- espacios en un punto, a una altitud ----------
const grupos = () => Object.keys(CV().espacios?.groups || {}).filter(g => g !== 'dep');
const sueloC = new Map();
// elevación aproximada del suelo (ft) para los límites «sobre el terreno»: la del campo más cercano
function suelo(p) {
  const k = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
  if (sueloC.has(k)) return sueloC.get(k);
  let best = null, bd = 20;
  for (const a of CV().all || []) { if (CV().elevDe(a) == null || Math.abs(a.lat - p.lat) > 0.4 || Math.abs(a.lon - p.lon) > 0.5) continue; const d = nm(p, a); if (d < bd) { bd = d; best = a; } }
  const v = best ? CV().elevDe(best) * 3.28084 : 0; sueloC.set(k, v); return v;
}
function espaciosEn(p, alt, terr) {
  const E = CV().espacios; if (!E?.cargado) return [];
  return E.hits(p.lat, p.lon, grupos()).filter(it => it.f?.length && estEsp(it).length && it.l && it.u
    && E.ftAt(it.l, terr) <= alt + 1 && alt < E.ftAt(it.u, terr));
}

// ---------- plan de radio de la ruta ----------
let planC = {P: null, r: null};
function plan() {
  const R = CV().guia.ruta, pts = R?.pts || []; if (pts.length < 2) return null;
  const E = CV().espacios; if (!E?.cargado) { E?.ensure?.(); return null; }
  const P = CV().guia.perfil?.ruta?.(); if (!P) return null;
  if (planC.P === P) return planC.r;
  const ev = [], dentro = new Map(), salio = new Map();
  for (const s of P.s) {
    const act = new Set(espaciosEn(s, s.alt, s.t));
    for (const it of act) if (!dentro.has(it)) {
      const x = salio.get(it);
      if (x && s.d - x.d < 2) { ev.splice(ev.indexOf(x), 1); salio.delete(it); dentro.set(it, s); continue; }   // roza el borde: no cuenta
      dentro.set(it, s); ev.push({k: 'entra', d: s.d, it, leg: s.leg, lat: s.lat, lon: s.lon, alt: Math.round(s.alt)});
    }
    for (const it of [...dentro.keys()]) if (!act.has(it)) { dentro.delete(it); const x = {k: 'sale', d: s.d, it, leg: s.leg, lat: s.lat, lon: s.lon}; ev.push(x); salio.set(it, x); }
  }
  const campo = p => R.esCampo?.(p) ? p : null;
  planC = {P, r: {P, ev, D: P.D, salida: campo(pts[0]), llegada: campo(pts[pts.length - 1])}};
  return planC.r;
}
// distancia recorrida a lo largo de la ruta (la muestra más cercana del tramo)
function alo(P, p, leg) {
  let best = null, bd = Infinity; const k = Math.cos(rad(p.lat));
  for (const s of P.s) { if (leg != null && s.leg !== leg) continue; const d = (s.lat - p.lat) ** 2 + ((s.lon - p.lon) * k) ** 2; if (d < bd) { bd = d; best = s; } }
  return best ? {d: best.d, off: Math.sqrt(bd) * 60} : null;
}

// ---------- en vuelo: frecuencia activa y siguiente ----------
let avisados = new Set(), ultVivo = 0, ultimo = null, ultFrec = null;
function vivo(pos) {
  if (Date.now() - ultVivo > 120e3) avisados = new Set();     // vuelo nuevo
  ultVivo = Date.now();
  const E = CV().espacios; if (!E?.cargado) { E?.ensure?.(); return null; }
  const alt = pos.alt ?? 0, aqui = espaciosEn(pos, alt, suelo(pos)).sort(porPrio);
  const r = plan(), leg = CV().rutaActiva?.();
  let prox = null, dest = null;
  const en = r && leg != null ? alo(r.P, pos, Math.max(0, leg)) : null;
  if (en && en.off < 8) {                                       // siguiendo la ruta: lo que viene en ella
    const dav = leg < 0 ? 0 : en.d;
    const e = r.ev.find(x => x.k === 'entra' && x.d > dav + 0.2 && !aqui.includes(x.it));
    if (e) prox = {it: e.it, nm: e.d - dav, lat: e.lat, lon: e.lon};
    // lo que falta para el campo: nunca menos que la distancia derecha (separado de la línea, lo que queda de ruta se queda corto: decía «a 1 NM» estando a 7)
    if (r.llegada) { const f = Math.max(r.D - dav, nm(pos, r.llegada)); if (f < 15) dest = {a: r.llegada, nm: f}; }
  } else if (pos.trk != null && pos.gs > 25) {
    for (let k = 1; k <= 24 && !prox; k++) {
      const q = destino(pos, pos.trk, k * 0.5), h = espaciosEn(q, alt, suelo(q)).sort(porPrio).find(it => !aqui.includes(it));
      if (h) prox = {it: h, nm: k * 0.5, lat: q.lat, lon: q.lon};
    }
  }
  // cerca de un campo y bajo: su frecuencia
  let cerca = null;
  for (const a of CV().all || []) {
    if (!a.fq || Math.abs(a.lat - pos.lat) > 0.1 || Math.abs(a.lon - pos.lon) > 0.13) continue;
    const d = nm(pos, a); if (d < 5 && (!cerca || d < cerca.d) && (CV().elevDe(a) == null || alt - CV().elevDe(a) * 3.28084 < 2000) && principal(a)) cerca = {a, d};
  }
  const activa = aqui.length ? {e: estEsp(aqui[0])[0], it: aqui[0]} : cerca ? {e: principal(cerca.a), a: cerca.a} : null;
  let sig = prox ? {e: estEsp(prox.it)[0], it: prox.it, nm: prox.nm, lat: prox.lat, lon: prox.lon} : null;
  if (!sig && dest && principal(dest.a) && activa?.a !== dest.a) sig = {e: principal(dest.a), a: dest.a, nm: dest.nm};
  if (sig && activa && sig.e.mhz === activa.e.mhz) sig = null;
  ultimo = {pos, aqui, activa, sig};
  if (activa && activa.e.mhz !== ultFrec) { ultFrec = activa.e.mhz; anota('frec', `${activa.e.mhz} · ${nombreEst(activa.e, false)}`); }
  avisa(pos, sig);
  return ultimo;
}
function avisa(pos, sig) {
  if (!sig) return;
  const lim = Math.max(5, (pos.gs || 90) * 4 / 60), clave = sig.it || sig.a;
  if (sig.nm > (sig.a ? 10 : lim) || avisados.has(clave)) return;
  avisados.add(clave); const zn = sig.it?.n, ya = zn && window.Carteles.zonaDicha(zn, 'vigia', 240e3);      // (el vigía acaba de avisar de esta misma zona, con su frecuencia: no se repite)
  if (zn && !ya) window.Carteles.zona(zn, 'radio');
  const n = Math.max(1, Math.round(sig.nm)), mi = n === 1 ? 'milla' : 'millas', est = nombreEst(sig.e, false);
  const t = sig.a ? `Radio: a ${n} ${mi} de ${corto(sig.a)}. ${estCampo(sig.a).some(e => e.rol === 'atis') ? 'Escucha el ATIS y llama' : 'Llama'} a ${est}, ${hablaMhz(sig.e.mhz)}.`
    : `Radio: en ${n} ${mi} entras en ${sig.it.n}. ${pide(sig.it) === 'inf' ? 'Frecuencia' : 'Llama antes de entrar a'} ${est}, ${hablaMhz(sig.e.mhz)}.`;
  if (!ya && CV().voz?.ve('freq') !== false) cartel(`📻 ${sig.a ? `A ${n} NM de <b>${esc(corto(sig.a))}</b>` : `En ${n} NM entras en <b>${esc(sig.it.n)}</b>`}: ${pide(sig.it || {}) !== 'inf' || sig.a ? 'llama a' : 'frecuencia'} <b>${sig.e.mhz}</b> ${esc(nombreEst(sig.e, false))}${sig.it ? `<br><small>${PIDE[pide(sig.it)]}</small>` : ''}`, {clase: sig.a || pide(sig.it) !== 'inf' ? 'ojo' : '', zonas: zn ? [zn] : null});
  anota('app', t.replace(/^Radio: /, '').replace(/^./, c => c.toUpperCase()).replace(hablaMhz(sig.e.mhz), sig.e.mhz));
  if (!ya) di(t, 'es', {tipo: 'freq'});
}
// aviso que se queda un rato bajo la barra del GPS (tócalo para quitarlo)
let cartelEl = null;
function cartel(html, {clase = '', alPulsar = null, dura = 25e3, zonas = null} = {}) {
  cartelEl ||= document.createElement('div'); cartelEl.className = `radaviso ${clase}`; cartelEl.innerHTML = html + (alPulsar ? '<button type="button" title="Abrir el ejercicio">Resolverlo</button>' : '');
  if (alPulsar) cartelEl.querySelector('button').onclick = () => { window.Carteles.quita(cartelEl); alPulsar(); };
  cartelEl._zonas = zonas; window.Carteles.apunta(cartelEl.textContent.replace(/^📻 ?|Resolverlo$/g, '').trim(), {quien: 'Radio', ojo: /ojo|rxfallo/.test(clase)}); window.Carteles.pieza(cartelEl, {ms: dura});      // (se cierra y se mueve como todos los avisos)
}
// para la barra del GPS (se llama con cada posición)
function barra(pos) {
  if (CV().radioEsc?.sinRadio) return '<button type="button" class="gradio grfallo" data-ra="radio" title="Fallo de radio simulado: toca para resolverlo">📻 <b>SIN RADIO</b> <small>fallo simulado · toca</small></button>';
  const v = vivo(pos); if (!v) return '';
  const a = v.activa, s = v.sig;
  if (!a && !s) return '<button type="button" class="gcenter gradio" data-ra="radio" title="Radio: plan, llamadas, bloc y chuleta">📻 Radio</button>';
  return `<button type="button" class="gradio" data-ra="radio" title="Radio: frecuencia activa y siguiente; toca para el plan, las llamadas y el bloc">📻
    ${a ? `<b>${a.e.mhz}</b> <small>${esc(nombreEst(a.e, false))}</small>` : '<small>—</small>'}${s ? ` <span class="grsig">→ <b>${s.e.mhz}</b> <small>${esc(nombreEst(s.e, false))} · ${Math.round(s.nm)} NM</small></span>` : ''}</button>`;
}

// ---------- voz ----------
const NUM_ES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const NUM_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
const ABC = {A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November',
  O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu'};
const deletrea = (s, ing) => [...String(s).toUpperCase().replace(/[^A-Z0-9]/g, '')].map(c => /\d/.test(c) ? (ing ? NUM_EN : NUM_ES)[c] : c === 'E' && !ing ? 'Eco' : ABC[c]).join(' ');
const digitos = (s, ing) => [...String(s)].map(c => /\d/.test(c) ? (ing ? NUM_EN : NUM_ES)[c] : c === '.' ? (ing ? 'decimal' : 'decimal') : '').filter(Boolean).join(' ');
const hablaMhz = m => digitos(m.replace(/0+$/, '').replace(/\.$/, '.0'), false);
// dice algo por la radio; op.tipo: 'atc' (el controlador), 'piloto' (otro avión, con su matrícula en op.quien) o 'tu'
// (con la conversación abierta en el simulador, ya queda escrita ahí: sin cartel)
const enVentana = op => ['atc', 'piloto', 'tu'].includes(op.tipo || 'tu') && !!CV().simEstado?.() && !!document.querySelector('.radiowin.ensim:not([hidden]):not(.oculto):not(.min)');
const di = (t, lang, op = {}) => CV().voz?.di(t, {tipo: 'tu', lang, sinSub: enVentana(op), ...op});
// una transmisión como Dios manda: a quién llamas, quién eres, dónde estás y qué vas a hacer («Robledillo tráfico, EC-ABC, final, pista 01»)
const pistaVoz = t => t.replace(/pista (\d)(\d)([LRC]?)/g, (_, p, q, r) => `pista ${NUM_ES[p]} ${NUM_ES[q]}${{L: ' izquierda', R: ' derecha', C: ' centro'}[r] || ''}`).replace(/(\d{3}) grados/g, (_, g) => `${digitos(g, false)} grados`).replace(/\bpunto ([A-Z]{1,3}(?:-?\d|-[A-Z]\d)?)(?![\wÁÉÍÓÚÑ-])/g, (_, c) => `punto ${deletrea(c, false)}`);
const estCircuito = a => { const E = estCampo(a); return E.find(e => e.rol === 'twr') || E.find(e => e.rol === 'auto') || null; };
function transmite({campo, cs, txt, yo, soloTexto}) {
  const e = estCircuito(campo);
  const est = e ? nombreEst(e, false) : `${corto(campo)} tráfico`, t = `${est}, ${cs}, ${txt}.`; anota(yo ? 'tu' : 'otro', t, yo ? '' : cs);
  if (yo) CV().juntos?.radio(cs, t, `${est}, ${deletrea(cs.replace(/[^A-Z0-9]/gi, ''), false)}, ${pistaVoz(txt)}.`);
  if (!soloTexto) di(`${est}, ${deletrea(cs.replace(/[^A-Z0-9]/gi, ''), false)}, ${pistaVoz(txt)}.`, 'es', {tipo: yo ? 'tu' : 'piloto', quien: cs, ver: t});
  return e || true;
}
// la torre contesta (campos con torre): autoriza a aterrizar, a despegar o a la toma y despegue, con el viento
function torre({campo, cs, txt, soloTexto}) {
  const e = estCircuito(campo); if (e?.rol !== 'twr') return;
  const est = nombreEst(e, false), t = `${cs}, ${txt}.`; anota('atc', t, est);
  // lo que la torre contesta a OTRO avión es parte de su conversación: con «Otros aviones» quitado, tampoco se oye (queda escrito)
  const aOtro = String(cs || '').toUpperCase().replace(/\s+/g, '') !== miIndicativo();
  if (!soloTexto && !(aOtro && CV().voz?.oye('piloto') === false)) di(`${deletrea(cs.replace(/[^A-Z0-9]/gi, ''), false)}, ${pistaVoz(txt)}.`, 'es', {tipo: 'atc', quien: est, ver: t});
}
const miIndicativo = () => String(ls(K.yo) || '').toUpperCase().replace(/\s+/g, '') || 'EC-ABC';

// ---------- dictado: el reconocedor del teléfono en la APK (plugin Oido) o el del navegador; devuelve el texto oído ----------
// Una sola ventanita para todos los dictados: dice cuándo se puede empezar a hablar (antes de que el micrófono esté abierto, lo dicho se pierde), cuánto te oye y qué va entendiendo.
// También se puede escribir ahí mismo («Escribir»): sirve igual que dicho, y si el aparato no tiene dictado se abre ya para escribir.
// Mientras escucha, la app se calla entera (voces y motor). En la caja negra queda cómo ha ido (tiempos, nivel y fallo), nunca lo que se ha dicho.
const oidoNat = () => oidoNat.p = oidoNat.p || CV().nativo('Oido');
let srWeb = null, oy = null;      // oy: el dictado de ahora
const PAL = ['autopilot', 'Maverick', 'Pista Libre', 'QNH', 'squawk', 'METAR', 'TAF', 'NOTAM', 'viento en cola', 'base', 'final', 'pista', 'circuito', 'motor y al aire', 'autorizado', 'notifique', 'mantenga', 'rumbo', 'pies', 'nudos', 'tráfico', 'torre', 'aproximación', 'información', 'espacio aéreo', 'CTR', 'TMA', 'alternativo', 'combustible'];
// lo que es probable que diga: los campos de su ruta y los de alrededor, las estaciones, su matrícula y las palabras de costumbre
function palabras() {
  try {
    const c = CV().map?.getCenter?.(), p = avion() || (c ? {lat: c.lat, lon: c.lng} : null), R0 = (CV().guia.ruta?.pts || []).map(a => a.n && corto(a)), L = p ? (CV().all || []).filter(a => Math.abs(a.lat - p.lat) < 1 && Math.abs(a.lon - p.lon) < 1.3).map(a => [CV().km(p, a), corto(a)]).sort((a, b) => a[0] - b[0]).slice(0, 45).map(x => x[1]) : [];
    const e = contexto().ests.slice(0, 12).map(x => nombreEst(x, false)), yo = miIndicativo(); return [...new Set([...R0, ...L, ...e, ...(ls(K.yo) ? [yo, deletrea(yo, false)] : []), ...PAL].filter(Boolean))].slice(0, 110);
  } catch (e) { CV().log?.('dictado', `sin nombres de la zona: ${e.message}`, 1); return PAL; }
}
const llano = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// de lo que cree haber oído, lo que lleva más nombres conocidos; a igualdad, lo primero
function mejor(L, P) { const N = P.map(llano).filter(x => x.length > 3), n = t => { const x = ` ${llano(t)} `; return N.reduce((s, q) => s + (x.includes(` ${q} `) ? q.length : 0), 0); }; return L.reduce((a, b) => n(b) > n(a) ? b : a, L[0] || ''); }
let oEl = null;
function oPinta(que) {
  if (!oy) return; if (!oEl) {
    oEl = document.createElement('div'); oEl.className = 'oidor nodrag'; oEl.setAttribute('role', 'status'); oEl.innerHTML = '<b></b><i class="onv" aria-hidden="true"><i></i></i><p></p><form hidden><textarea rows="2" maxlength="2000" aria-label="Escríbelo" title="Con Intro se envía; Mayúsculas+Intro, línea nueva"></textarea></form><div><button type="button" class="oes" title="Escribirlo en vez de decirlo">Escribir</button><button type="button" class="ono" title="No escuchar">Cancelar</button><button type="button" class="osi" title="Ya he acabado de hablar">Ya está</button></div>';
    oEl.querySelector('textarea').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); oEl.querySelector('.osi').click(); } else if (e.key === 'Escape') CV().oido.para(); });
    for (const t of ['pointerdown', 'mousedown', 'touchstart', 'dblclick', 'wheel']) oEl.addEventListener(t, e => e.stopPropagation(), {passive: true});
    oEl.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('.ono')) CV().oido.para(); else if (e.target.closest('.oes')) escribe(); else if (e.target.closest('.osi') && oy?.escribe) { const t = oEl.querySelector('textarea').value.trim(); if (t) oy.escribe(t); else oEl.querySelector('textarea').focus(); } else if (e.target.closest('.osi')) { oEl.classList.add('pensando'); oEl.querySelector('b').textContent = 'Un momento…'; if (oy) oy.otra = 1; oy?.termina?.(); } });
  }
  const D = [...document.querySelectorAll('dialog[open]')].filter(d => d.matches(':modal')).at(-1) || document.body; if (oEl.parentElement !== D) D.append(oEl);
  oEl.className = `oidor nodrag ${que}`; oEl.querySelector('b').textContent = que === 'espera' ? 'Espera…' : `Habla ahora${oy.prompt ? ` · ${oy.prompt}` : ''}`; oEl.querySelector('p').textContent = ''; oEl.querySelector('form').hidden = true; oEl.querySelector('.osi').textContent = 'Ya está'; oEl.querySelector('.osi').title = 'Ya he acabado de hablar'; oEl.querySelector('.onv>i').style.width = '0';
}
// de hablar a escribir: se cierra el micrófono y lo que ya hubiera entendido queda puesto para corregirlo
function escribe() {
  if (!oy || oy.escribe) return; const yo = oy; oy.deja?.(); oPinta('escribe'); oEl.querySelector('b').textContent = `Escríbelo${oy.prompt ? ` · ${oy.prompt}` : ''}`; oEl.querySelector('form').hidden = false; oEl.querySelector('.osi').textContent = 'Enviar'; oEl.querySelector('.osi').title = 'Enviarlo';
  const t = oEl.querySelector('textarea'); t.value = yo.parcial || ''; t.focus();
}
const oNivel = v => { if (!oy) return; const n = Math.max(0, Math.min(1, (v + 2) / 12)); oy.max = Math.max(oy.max ?? -99, v); oy.min = Math.min(oy.min ?? 99, v); if (oEl) oEl.querySelector('.onv>i').style.width = `${Math.round(n * 100)}%`; };
const oParcial = t => { if (oy && oEl && !oy.escribe) { oEl.querySelector('p').textContent = t; oy.parcial = t; } };
function oListo() { if (!oy || oy.listo || oy.escribe) return; oy.listo = Date.now() - oy.t0; oPinta('oye'); try { const n = CV().nativo('Tacto'); if (n) n.tiembla({ms: 60}).catch(() => {}); else navigator.vibrate?.(60); } catch { /* sin vibración */ } }
let puestos = null;
const avisos = n => puestos ||= Promise.all([n.addListener('oyendo', oListo), n.addListener('nivel', d => oNivel(d.v)), n.addListener('parcial', d => oParcial(d.texto)), n.addListener('micro', d => { if (oy) oy.micro = d.de || ''; })]);
const FALLO = {'no-voz': 'No te he oído. Acerca el teléfono a la boca y espera a que ponga «Habla ahora».', 'no-entiende': 'Te oigo, pero no te entiendo. Prueba más cerca del micrófono y más despacio.',
  ruido: 'Con el motor en marcha no te entiendo: el ruido tapa la voz. Escríbelo, o conecta unos auriculares con micrófono (Bluetooth, cable o USB): el dictado escucha por el suyo.',
  'ruido-cascos': 'Ni por el micrófono de los auriculares te entiendo con este ruido. Escríbelo, o acerca el micrófono a la boca y habla más despacio.'};
async function una(lang, offline, P) {
  const n = oidoNat(); oy.listo = 0; oPinta('espera');
  if (n) { await avisos(n); oy.termina = () => n.termina().catch(() => {}) /* (terminar una escucha que ya acabó: da igual) */; const r = await n.escucha({lang, prompt: oy.prompt, directo: true, offline, palabras: P}); return r?.alternativas?.length ? r.alternativas : [r?.texto || '']; }
  return new Promise((ok, ko) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return ko(new Error('Este navegador no tiene dictado por voz.'));
    const r = srWeb = new SR(); r.lang = lang; r.interimResults = true; r.maxAlternatives = 5; let hecho = false; oy.termina = () => { try { r.stop(); } catch { /* ya había acabado */ } };
    r.onaudiostart = oListo; r.onresult = e => { const x = e.results[e.results.length - 1]; if (!x.isFinal) return oParcial([...e.results].map(q => q[0].transcript).join(' ')); hecho = true; ok([...x].map(q => q.transcript)); };
    r.onerror = e => { hecho = true; ko(Object.assign(new Error(e.error || 'error'), {code: {'no-speech': 'no-voz', network: 'sin-red'}[e.error]})); };
    r.onend = () => { if (!hecho) oy?.parcial ? ok([oy.parcial]) : ko(Object.assign(new Error('No se oyó nada.'), {code: 'no-voz'})); };
    r.start();
  });
}
let escrito = false;      // lo último se ha escrito, no dictado
async function dictado(lang = 'es-ES', prompt = '', directo = false, offline = false) {
  if (oy) throw new Error('cancelado'); const yo = oy = {t0: Date.now(), prompt}; escrito = false; let teclea;
  // lo que llegue antes: lo dicho, o lo escrito (si se pasa a escribir, el micrófono se cierra y se espera lo que haga falta)
  const mano = new Promise((ok, ko) => { teclea = {ok, ko}; }); mano.catch(() => {}) /* (cancelar sin nadie esperando no es un fallo) */; yo.fuera = () => teclea.ko(new Error('cancelado'));
  yo.deja = () => { yo.escribe = t => { escrito = true; teclea.ok(t); }; CV().voz?.escucha(false); const n = oidoNat(); if (n) n.para?.()?.catch?.(() => {}); else try { srWeb?.abort(); } catch { /* ya había acabado */ } };
  try {
    if (!hayDictado()) { oPinta('espera'); escribe(); return await mano; }
    return await Promise.race([mano, deViva(yo, lang, offline).catch(e => { if (yo.escribe) return mano; throw e; }).then(t => yo.escribe ? mano : t)]);
  } finally { if (oy === yo) { oy = null; oEl?.remove(); } }
}
async function deViva(yo, lang, offline) {
  const P = /^en/.test(lang) ? [] : palabras(); let sin = offline || !navigator.onLine, err = null;
  const nota = (t, n) => CV().log?.('dictado', `${t} · micrófono abierto a los ${yo.listo ? n1c(yo.listo / 1000) : '–'} s · ${n1c((Date.now() - yo.t0) / 1000)} s en total${yo.max != null ? ` · nivel de ${Math.round(yo.min)} a ${Math.round(yo.max)} dB` : ''}${sin ? ' · sin internet' : ''}${yo.micro != null ? ` · micrófono: ${yo.micro || 'el del teléfono'}` : ''}`, n);
  // si no ha oído a nadie, sigue escuchando una vez más; y si se ha ido la red, con el reconocedor del teléfono
  for (let k = 0; k < 3; k++) {
    try { const L = (await una(lang, sin, P)).map(x => String(x || '').trim()).filter(Boolean), t = mejor(L, P); nota(t ? 'entendido' : 'vacío', t ? 0 : 1); return t; }
    catch (e) { err = e; if (oy !== yo || yo.escribe) break; nota(`fallo: ${e.code || e.message}`, 1); if (e.code === 'sin-red' && !sin) sin = true; else if (e.code !== 'no-voz' || yo.otra) break; else yo.otra = 1; }
  }
  if (err?.code === 'no-entiende' && conMotor()) { nota('no entiende con el motor en marcha: se dice que es el ruido', 1); { const c = /^auriculares/.test(yo.micro || '') ? 'ruido-cascos' : 'ruido'; err = Object.assign(new Error(FALLO[c]), {code: c}); } }
  throw err && FALLO[err.code] ? Object.assign(new Error(FALLO[err.code]), {code: err.code}) : err;
}
// #73: con el motor en marcha, el teléfono oye la voz pero el ruido no deja entenderla, y «acércate al micrófono» no sirve: se dice qué pasa y qué hacer
const conMotor = () => { const e = CV().vueloEstado?.(), m = CV().sensores?.motor; return m?.rpm > 500 || !!(e?.real && !e.suelo && (e.gs ?? 0) > 30); };
const n1c = v => v.toFixed(1).replace('.', ',');
CV().oido = (...a) => { CV().voz?.escucha(true); return dictado(...a).finally(() => CV().voz?.escucha(false)); };
CV().oido.palabras = palabras;
// «ya he acabado» (al soltar el PTT): se queda con lo dicho. Si el micrófono aún no se había abierto, no hay nada que oír
CV().oido.acaba = () => { if (!oy || oy.escribe) return; if (!oy.listo) { CV().oido.para(); return CV().toast('Mantenlo pulsado, espera a «Habla ahora» y suelta al acabar.', 4500); } oEl?.classList.add('pensando'); if (oEl) oEl.querySelector('b').textContent = 'Un momento…'; oy.otra = 1; oy.termina?.(); };
// para la IA: lo que llega viene del dictado, y qué nombres pueden ser los mal oídos
CV().oido.nota = () => escrito ? '' : `(Esto lo ha dictado de viva voz, quizá con ruido: puede haber palabras mal oídas. Si algo no encaja, piensa en cuál de estos nombres suena parecido: ${palabras().slice(0, 60).join(', ')}. Si sigue sin estar claro, pregúntale; no te inventes lo que ha dicho.)`;
CV().oido.para = () => { const n = oidoNat(); oy?.fuera(); oy = null; oEl?.remove(); if (n) n.para?.()?.catch?.(() => { /* una APK antigua no lo tiene: acaba sola */ }); else try { srWeb?.abort(); } catch { /* ya había acabado */ } };
const hayDictado = () => !!(oidoNat() || window.SpeechRecognition || window.webkitSpeechRecognition);
CV().oido.hay = () => true;      // (sin dictado, se escribe)
CV().oido.voz = hayDictado;

// ---------- contexto para las llamadas ----------
function avion() {
  const s = CV().simEstado?.();
  if (s) return {lat: s.lat, lon: s.lon, alt: s.alt, gs: s.gs ?? s.tas, trk: s.trk ?? s.hdg};
  const g = CV().gpsOn && CV().gpsPos && Date.now() - CV().gpsPos.t < 60e3 ? CV().gpsPos : null;
  return g ? {lat: g.lat, lon: g.lon, alt: g.ind ?? g.alt, gs: g.gs, trk: g.trk} : null;
}
const CARD = [['norte', 'north'], ['noreste', 'northeast'], ['este', 'east'], ['sureste', 'southeast'], ['sur', 'south'], ['suroeste', 'southwest'], ['oeste', 'west'], ['noroeste', 'northwest']];
const card = (b, ing) => CARD[Math.round(b / 45) % 8][ing ? 1 : 0];
const cargaVfr = () => Promise.resolve(CV().guia.ruta?.vfr?.()).then(m => Object.values(m || {})).catch(() => []);   // (sin guardarla: puede haber puntos propios nuevos)
let VFR = [];
const vfrNom = v => String(v.icao || '').replace(/^[A-Z]{4}-/, '');
// referencia para dar la posición: punto VFR (8 NM) o campo (25 NM) más cercano
function refDe(p) {
  let best = null;
  for (const v of VFR) { const d = nm(p, v); if (d < 8 && (!best || d < best.d)) best = {d, b: brg(v, p), n: vfrNom(v), vfr: v}; }
  if (best) return best;
  for (const a of CV().all || []) { if (Math.abs(a.lat - p.lat) > 0.5 || Math.abs(a.lon - p.lon) > 0.6 || CV().catOf?.(a) === 'heli') continue; const d = nm(p, a); if (d < 25 && (!best || d < best.d)) best = {d, b: brg(a, p), n: corto(a), a}; }
  return best;
}
function contexto() {
  const av = avion(), r = plan(), R = CV().guia.ruta, pts = R?.pts || [];
  const c = CV().map.getCenter(), p = av || (r ? {lat: pts[0].lat, lon: pts[0].lon} : {lat: c.lat, lon: c.lng});
  const alt = av?.alt != null ? Math.round(av.alt / 100) * 100 : pts.length > 1 ? R.legAlt(0) : 3000;
  // estaciones a mano: las de la ruta y las de alrededor
  const ests = [], ya = new Set(), mete = (e, por) => { const k = e.rol + e.mhz + e.base; if (!ya.has(k)) { ya.add(k); ests.push({...e, por}); } };
  if (r?.salida) for (const e of estCampo(r.salida)) mete(e, 'salida');
  for (const x of r?.ev || []) if (x.k === 'entra') for (const e of estEsp(x.it)) mete({...e, ent: x}, 'ruta');
  if (r?.llegada) for (const e of estCampo(r.llegada)) mete(e, 'llegada');
  if (CV().espacios?.cargado) for (const it of espaciosEn(p, alt, suelo(p)).sort(porPrio)) for (const e of estEsp(it)) mete(e, 'aquí');
  const camposCerca = (CV().all || []).filter(a => a.fq?.length && Math.abs(a.lat - p.lat) < 0.5 && Math.abs(a.lon - p.lon) < 0.6).map(a => ({a, d: nm(p, a)})).sort((x, y) => x.d - y.d).slice(0, 4);
  for (const {a} of camposCerca) for (const e of estCampo(a)) mete(e, 'cerca');
  const campos = [r?.salida, r?.llegada, ...camposCerca.map(x => x.a)].filter((a, i, l) => a && l.indexOf(a) === i);
  return {av, p, alt, r, ests, campos, orig: r?.salida || (pts[0] && R.esCampo?.(pts[0]) ? pts[0] : null), dest: r?.llegada || null};
}

// ---------- llamadas ----------
const SIT = [['inicial', 'Primera llamada'], ['cruce', 'Cruzar un espacio controlado'], ['pos', 'Notificar posición'], ['llegaT', 'Llegada a un campo con torre o AFIS'],
  ['llegaA', 'Llegada a un campo sin control (autoinformación)'], ['saleT', 'Salida de un campo con torre o AFIS'], ['saleA', 'Salida de un campo sin control (autoinformación)'],
  ['deja', 'Dejar la frecuencia'], ['emerg', 'Emergencia, urgencia y fallo de radio']];
const POR_SIT = {inicial: e => true, cruce: e => e.por === 'ruta' || e.por === 'aquí', pos: e => e.rol === 'app' || e.rol === 'afis' || e.por === 'aquí',
  llegaT: e => e.campo && (e.rol === 'twr' || e.rol === 'afis'), llegaA: e => e.campo && e.rol === 'auto', saleT: e => e.campo && /twr|afis|gnd|del/.test(e.rol),
  saleA: e => e.campo && e.rol === 'auto', deja: e => !!e.it, emerg: e => true};
let sel = {sit: ls(K.sit) || 'inicial', est: null, campo: null, rw: null};

// helpers de texto: h.v = true para la voz (números dígito a dígito, sin marcas)
function helpers(v, ing, c, st) {
  const yo = ls(K.yo).toUpperCase().replace(/\s+/g, ''), crudo = yo.replace(/[^A-Z0-9]/g, '');
  const ph = t => v ? '' : `<i class="rph">${esc(t)}</i>`;
  const t = x => v ? String(x) : esc(x);
  const pt = n => v ? (n.length <= 4 ? deletrea(n, ing) : n) : esc(n);   // punto VFR: «S-1» se dice «Sierra uno»
  const indA = crudo.length > 4 ? crudo[0] + crudo.slice(-2) : crudo;
  const b = JSON.parse(ls(K.bloc) || '{}');
  const ref = refDe(st.lugar || c.p);
  const alt = Math.round((st.alt ?? c.alt) / 100) * 100;
  const h = {v, ing, t, ph, pt,
    ind: crudo ? (v ? deletrea(crudo, ing) : `${esc(yo)}`) : ph(ing ? 'callsign' : 'indicativo'),
    indA: crudo ? (v ? deletrea(indA, ing) : esc(indA.length < crudo.length ? `${indA}` : yo)) : ph(ing ? 'callsign' : 'indicativo'),
    tipo: ls(K.tipo) ? t(ls(K.tipo)) : (ing ? 'microlight' : 'ultraligero'),
    pob: +ls(K.pob) || 1,
    alt: v ? `${alt.toLocaleString(ing ? 'en' : 'es-ES', {useGrouping: 'always'})} ${ing ? 'feet' : 'pies'}` : `${alt.toLocaleString(ing ? 'en' : 'es-ES', {useGrouping: 'always'})} ft`,
    altN: alt,
    pos: (() => { if (!ref) return ph(ing ? 'position' : 'posición'); const n = ref.vfr ? (ing ? 'point ' : 'punto ') + pt(ref.n) : t(ref.n), d = Math.round(ref.d);
      return ref.d < 1 ? (ing ? `over ${n}` : `sobre ${n}`) : ing ? `${d} ${d === 1 ? 'mile' : 'miles'} ${card(ref.b, true)} of ${n}` : `a ${d} ${d === 1 ? 'milla' : 'millas'} al ${card(ref.b)} de ${n}`; })(),
    qnh: b.qnh ? (v ? digitos(b.qnh, ing) : t(b.qnh)) : ph('hPa'),
    sq: b.sq ? (v ? digitos(b.sq, ing) : t(b.sq)) : ph('····'),
    atis: b.atis ? (v ? deletrea(b.atis, ing) : t(ABC[b.atis.toUpperCase()] || b.atis)) : '',
    mhz: m => v ? digitos(m, ing) : t(m),
    num: n => v ? digitos(n, ing) : t(n),
    orig: c.orig ? t(corto(c.orig)) : ph(ing ? 'departure' : 'origen'), dest: c.dest ? t(corto(c.dest)) : ph(ing ? 'destination' : 'destino'),
    mm: min => { const d = new Date((CV().ahora?.() ?? Date.now()) + min * 60e3); const s = String(d.getUTCMinutes()).padStart(2, '0'); return v ? digitos(s, ing) : s; }};
  return h;
}
// texto de las llamadas de una situación: [[quién, texto]] (quién: tu, atc, nota)
// lado del circuito en las llamadas: el del campo para esa pista, si se sabe; si no, el elegido aquí
const ladoCampo = (a, rw) => { const l = a && rw ? CV().circuitoDe?.(a).lado(String(rw)) : null; return l && (l === 'D' ? 'der' : 'izq'); };
const ladoLl = (a, rw) => ladoCampo(a, rw) || ls(K.lado);
function guion(sit, h, c, e, campo, rw, lado) {
  const I = h.ing, E = e ? h.t(nombreEst(e, I)) : h.ph(I ? 'station' : 'estación'), C = campo ? h.t(corto(campo)) : h.ph(I ? 'airfield' : 'campo');
  const RW = rw ? h.num(rw) : h.ph(I ? 'RWY' : 'pista'), atis = h.atis ? (I ? `, information ${h.atis}` : `, con información ${h.atis}`) : '';
  const L = lado === 'der' ? (I ? 'right-hand' : 'derecha') : (I ? 'left-hand' : 'izquierda');
  const ent = e?.ent, pv = ent && VFR.length ? VFR.filter(x => nm(x, ent) < 6).sort((x, y) => nm(x, ent) - nm(y, ent))[0] : null;
  const gs = c.av?.gs > 30 ? c.av.gs : CV().guia.ruta?.kt?.() || 90;
  const est = ent && c.av ? `, ${I ? 'estimating' : 'estimando'} ${pv ? h.pt(vfrNom(pv)) : I ? 'zone boundary' : 'entrada'} ${I ? 'at' : 'a los'} ${h.mm(nm(c.av, pv || ent) / gs * 60)}` : '';
  const vfrEnt = campo?.icao ? VFR.filter(x => x.ad?.includes(campo.icao) && x.k === 'o').sort((x, y) => nm(x, c.p) - nm(y, c.p))[0] : null;
  const PE = vfrEnt ? h.pt(vfrNom(vfrEnt)) : h.ph(I ? 'VFR point' : 'punto VFR');
  const dir = c.orig && CV().guia.ruta?.pts?.[1] ? card(brg(c.orig, CV().guia.ruta.pts[1]), I) : h.ph(I ? 'direction' : 'dirección');
  const ES = (es, en) => I ? en : es;
  switch (sit) {
    case 'inicial': return [['tu', `${E}, ${h.ind}.`], ['atc', ES(`${h.ind}, ${E}, adelante.`, `${h.ind}, ${E}, go ahead.`)],
      ['tu', ES(`${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, VFR de ${h.orig} a ${h.dest}${atis}.`, `${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, VFR from ${h.orig} to ${h.dest}${atis}.`)],
      ['nota', ES('Primero solo la estación y tu indicativo; cuando te contesten, el resto: quién eres, dónde estás, a qué altitud y qué quieres.', 'First just the station and your callsign; when they answer, the rest: who, where, altitude and intentions.')]];
    case 'cruce': return [['tu', `${E}, ${h.ind}.`], ['atc', ES(`${h.ind}, ${E}, adelante.`, `${h.ind}, ${E}, go ahead.`)],
      ['tu', ES(`${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, VFR de ${h.orig} a ${h.dest}, solicito cruzar su zona${pv ? ` por ${h.pt(vfrNom(pv))}` : ''}${est}.`,
        `${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, VFR from ${h.orig} to ${h.dest}, request zone transit${pv ? ` via ${h.pt(vfrNom(pv))}` : ''}${est}.`)],
      ['atc', ES(`${h.indA}, autorizado a cruzar${pv ? ` vía ${h.pt(vfrNom(pv))}` : ''}, mantenga ${h.alt} o inferior, QNH ${h.qnh}, squawk ${h.sq}.`,
        `${h.indA}, cleared zone transit${pv ? ` via ${h.pt(vfrNom(pv))}` : ''}, maintain ${h.alt} or below, QNH ${h.qnh}, squawk ${h.sq}.`)],
      ['tu', ES(`Autorizado a cruzar${pv ? ` vía ${h.pt(vfrNom(pv))}` : ''}, mantengo ${h.alt} o inferior, QNH ${h.qnh}, squawk ${h.sq}, ${h.indA}.`,
        `Cleared zone transit${pv ? ` via ${h.pt(vfrNom(pv))}` : ''}, maintain ${h.alt} or below, QNH ${h.qnh}, squawk ${h.sq}, ${h.indA}.`)],
      ['nota', ES('No entres hasta oír «autorizado». Si te dicen «manténgase fuera» (o «stand by», «espere»), quédate fuera. Colaciona siempre altitud, QNH, código y rumbos.', 'Do not enter until you hear "cleared". If told to remain outside (or "stand by"), stay out. Always read back altitude, QNH, squawk and headings.')]];
    case 'pos': return [['tu', ES(`${E}, ${h.indA}, ${h.pos}, ${h.alt}${est}.`, `${E}, ${h.indA}, ${h.pos}, ${h.alt}${est}.`)],
      ['atc', ES(`${h.indA}, recibido, notifique ${h.ph('punto')}.`, `${h.indA}, roger, report ${h.ph('point')}.`)], ['tu', ES(`Notificaré ${h.ph('punto')}, ${h.indA}.`, `Wilco, ${h.indA}.`)]];
    case 'llegaT': return [['tu', `${E}, ${h.ind}.`], ['atc', ES(`${h.ind}, ${E}, adelante.`, `${h.ind}, ${E}, go ahead.`)],
      ['tu', ES(`${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}${atis}, para aterrizar.`, `${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}${atis}, for landing.`)],
      ['atc', ES(`${h.indA}, entre por ${PE}, pista ${RW}, QNH ${h.qnh}, notifique en ${PE}.`, `${h.indA}, join via ${PE}, runway ${RW}, QNH ${h.qnh}, report at ${PE}.`)],
      ['tu', ES(`Entro por ${PE}, pista ${RW}, QNH ${h.qnh}, notificaré en ${PE}, ${h.indA}.`, `Join via ${PE}, runway ${RW}, QNH ${h.qnh}, wilco, ${h.indA}.`)],
      ['tu', ES(`${h.indA}, en ${PE}, ${h.alt}.`, `${h.indA}, ${PE}, ${h.alt}.`)], ['tu', ES(`${h.indA}, en final pista ${RW}.`, `${h.indA}, final runway ${RW}.`)],
      ['atc', ES(`${h.indA}, autorizado a aterrizar pista ${RW}, viento ${h.ph('dirección/kt')}.`, `${h.indA}, runway ${RW}, cleared to land, wind ${h.ph('dir/kt')}.`)],
      ['tu', ES(`Autorizado a aterrizar pista ${RW}, ${h.indA}.`, `Runway ${RW}, cleared to land, ${h.indA}.`)],
      ['nota', ES('Escucha el ATIS (si lo hay) antes de llamar y apunta la letra y el QNH en el Bloc. En un campo con AFIS no te «autorizan»: te dan información y tú decides.', 'Listen to the ATIS (if any) before calling and note the letter and QNH in the Pad. An AFIS does not clear you: it gives information and you decide.')]];
    case 'llegaA': return [['tu', ES(`${C} tráfico, ${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, para aterrizar, ${C}.`, `${C} Traffic, ${h.ind}, ${h.tipo}, ${h.pos}, ${h.alt}, inbound for landing, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, sobre el campo, incorporándome a viento en cola ${L} pista ${RW}, ${C}.`, `${C} Traffic, ${h.indA}, overhead, joining ${L} downwind runway ${RW}, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, en base pista ${RW}, ${C}.`, `${C} Traffic, ${h.indA}, base runway ${RW}, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, en final pista ${RW}, toma completa, ${C}.`, `${C} Traffic, ${h.indA}, final runway ${RW}, full stop, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, pista libre, ${C}.`, `${C} Traffic, ${h.indA}, runway vacated, ${C}.`)],
      ['nota', ES('En autoinformación nadie contesta: hablas para los demás. Empieza y acaba con el nombre del campo, escucha antes de hablar y mira fuera: hay quien vuela sin radio.', 'On a traffic frequency nobody answers: you talk to the others. Start and end with the airfield name, listen before talking and look out: some fly without radio.')]];
    case 'saleT': return [['tu', ES(`${E}, ${h.ind}, ${h.tipo}, en ${h.ph('plataforma')}${atis}, VFR a ${h.dest}, solicito rodar.`, `${E}, ${h.ind}, ${h.tipo}, at ${h.ph('apron')}${atis}, VFR to ${h.dest}, request taxi.`)],
      ['atc', ES(`${h.indA}, ruede al punto de espera pista ${RW}, QNH ${h.qnh}, squawk ${h.sq}.`, `${h.indA}, taxi to holding point runway ${RW}, QNH ${h.qnh}, squawk ${h.sq}.`)],
      ['tu', ES(`Ruedo al punto de espera pista ${RW}, QNH ${h.qnh}, squawk ${h.sq}, ${h.indA}.`, `Taxi to holding point runway ${RW}, QNH ${h.qnh}, squawk ${h.sq}, ${h.indA}.`)],
      ['tu', ES(`${h.indA}, listo para salir.`, `${h.indA}, ready for departure.`)],
      ['atc', ES(`${h.indA}, autorizado a despegar pista ${RW}, viento ${h.ph('dirección/kt')}.`, `${h.indA}, runway ${RW}, cleared for take-off, wind ${h.ph('dir/kt')}.`)],
      ['tu', ES(`Autorizado a despegar pista ${RW}, ${h.indA}.`, `Runway ${RW}, cleared for take-off, ${h.indA}.`)],
      ['nota', ES('«Mantenga fuera de pista» y «ruede al punto de espera» se colacionan siempre. Nunca cruces ni entres en una pista sin autorización.', '"Hold short" and taxi instructions are always read back. Never enter or cross a runway without clearance.')]];
    case 'saleA': return [['tu', ES(`${C} tráfico, ${h.ind}, rodando a cabecera ${RW}, ${C}.`, `${C} Traffic, ${h.ind}, taxiing to runway ${RW}, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, entrando en pista ${RW} para despegar, saldré por el ${dir}, ${C}.`, `${C} Traffic, ${h.indA}, lining up runway ${RW} for departure to the ${dir}, ${C}.`)],
      ['tu', ES(`${C} tráfico, ${h.indA}, abandonando el circuito por el ${dir}, ${h.alt}, ${C}.`, `${C} Traffic, ${h.indA}, leaving the circuit to the ${dir}, ${h.alt}, ${C}.`)]];
    case 'deja': return [['tu', ES(`${E}, ${h.indA}, ${h.pos}, fuera de su zona, solicito abandonar frecuencia.`, `${E}, ${h.indA}, ${h.pos}, leaving your zone, request frequency change.`)],
      ['atc', ES(`${h.indA}, abandono de frecuencia aprobado, squawk 7000.`, `${h.indA}, frequency change approved, squawk 7000.`)],
      ['tu', ES(`Abandono frecuencia, squawk 7000, ${h.indA}.`, `Frequency change, squawk 7000, ${h.indA}.`)]];
    case 'emerg': return [['nota', ES('<b>Primero vuela el avión.</b> MAYDAY: peligro grave e inminente (motor parado, fuego…). PAN PAN: urgencia sin peligro inmediato. Usa la frecuencia en la que estés; si no tienes ninguna, 121.500. Transpondedor 7700.', '<b>Aviate first.</b> MAYDAY: grave and imminent danger (engine failure, fire…). PAN PAN: urgency without immediate danger. Use the frequency you are on; if none, 121.500. Squawk 7700.')],
      ['tu', ES(`MAYDAY, MAYDAY, MAYDAY, ${E}, ${h.ind}, ${h.tipo}, ${h.ph('fallo de motor')}, ${h.ph('aterrizaje de emergencia')}, ${h.pos}, ${h.alt}, rumbo ${c.av?.trk != null ? h.num(String(Math.round(c.av.trk)).padStart(3, '0')) : h.ph('rumbo')}, ${h.pob} ${h.pob === 1 ? 'persona' : 'personas'} a bordo.`,
        `MAYDAY, MAYDAY, MAYDAY, ${E}, ${h.ind}, ${h.tipo}, ${h.ph('engine failure')}, ${h.ph('forced landing')}, ${h.pos}, ${h.alt}, heading ${c.av?.trk != null ? h.num(String(Math.round(c.av.trk)).padStart(3, '0')) : h.ph('heading')}, ${h.pob} ${h.pob === 1 ? 'person' : 'persons'} on board.`)],
      ['tu', ES(`PAN PAN, PAN PAN, PAN PAN, ${E}, ${h.ind}, ${h.tipo}, ${h.ph('problema')}, ${h.ph('intenciones')}, ${h.pos}, ${h.alt}, ${h.pob} a bordo.`,
        `PAN PAN, PAN PAN, PAN PAN, ${E}, ${h.ind}, ${h.tipo}, ${h.ph('problem')}, ${h.ph('intentions')}, ${h.pos}, ${h.alt}, ${h.pob} on board.`)],
      ['nota', ES('<b>Fallo de radio</b>: transpondedor <b>7600</b>. Comprueba volumen, frecuencia, cascos, clavija y disyuntor; prueba otra frecuencia. Si sigues en condiciones visuales: sigue en VMC, aterriza en el aeródromo adecuado más cercano y avisa de tu llegada a los servicios de tránsito aéreo (por teléfono). Transmite «a ciegas» por si te oyen, y en el campo mira las señales luminosas de la torre (chuleta).',
        '<b>Radio failure</b>: squawk <b>7600</b>. Check volume, frequency, headset, jack and breaker; try another frequency. If in visual conditions: remain VMC, land at the nearest suitable aerodrome and report your arrival to ATS (by phone). Transmit blind in case they hear you, and watch the tower light signals (cheat sheet).')],
      ['tu', ES(`Transmitiendo a ciegas, ${E}, ${h.ind}, ${h.pos}, ${h.alt}, ${h.ph('intenciones')}.`, `Transmitting blind, ${E}, ${h.ind}, ${h.pos}, ${h.alt}, ${h.ph('intentions')}.`)]];
  }
  return [];
}

// ---------- ventana ----------
let dlg = null;
const pest = () => ls(K.pest) || 'plan';
async function abrir(p) {
  if (!p && CV().radioEsc?.sinRadio) p = 'ejercicios';   // fallo de radio simulado: directo al ejercicio
  if (p) localStorage.setItem(K.pest, p);
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg raddlg'});
    dlg.setAttribute('aria-label', 'Radio');
    document.body.append(dlg);
    dlg.addEventListener('click', clic); dlg.addEventListener('change', cambio);
  }
  await CV().espacios?.ensure?.();
  VFR = await cargaVfr();
  pinta();
  if (!dlg.open) dlg.showModal();
}
const coma = f => String(f ?? '').replace(/^(\d{3})\.(\d+)$/, '$1,$2');
const fq = (e, ing = false) => `<span class="rfq"><b>${coma(e.mhz)}</b> ${esc(nombreEst(e, ing))}</span>`;
const limTxt = it => `${it.c ? `clase ${esc(it.c)}, ` : ''}${esc(it.lo)}–${esc(it.hi)}`;
function htmlPlan() {
  const r = plan(), v = avion() && ultimo;
  let h = '';
  if (v && (v.activa || v.sig)) h += `<p class="rahora">Ahora: ${v.activa ? fq(v.activa.e) : '—'}${v.sig ? ` · siguiente ${fq(v.sig.e)} a ${Math.round(v.sig.nm)} NM` : ''}</p>`;
  if (!r) return h + `<p>${(CV().guia.ruta?.pts?.length || 0) < 2 ? 'Haz una ruta (botón «Ruta») y aquí saldrán, en orden, las frecuencias que vas a necesitar y dónde llamar.' : 'Calculando…'}</p>
    <p class="rnote2">Sin ruta, en vuelo y en el simulador la barra de arriba te dice igualmente la frecuencia de donde estás y la del espacio que tienes por delante.</p>`;
  const campo = (t, a) => {
    if (!a) return `<h4>${t}</h4><p class="rnote2">No es un aeródromo.</p>`;
    const l = estCampo(a);
    return `<h4>${t}: ${esc(a.icao ? `${a.icao} · ${corto(a)}` : corto(a))}</h4>${l.length ? `<p>${l.map(e => fq(e)).join(' ')}</p>` : '<p class="rnote2">Sin frecuencia publicada en la app: consulta al campo (muchos campos de ULM usan una frecuencia de autoinformación).</p>'}`;
  };
  h += campo('🛫 Salida', r.salida);
  const ini = r.ev.filter(x => x.k === 'entra' && x.d < 0.6);
  if (ini.length) h += `<p>Despegas dentro de: ${ini.map(x => `<b>${esc(x.it.n)}</b> (${limTxt(x.it)}) ${estEsp(x.it).map(e => fq(e)).join(' ')}`).join('; ')}</p>`;
  const lis = r.ev.filter(x => !(x.k === 'entra' && x.d < 0.6) && !(x.k === 'sale' && pide(x.it) === 'inf') && !(x.k === 'sale' && r.D - x.d < 0.6)).map(x => {
    const at = `<span class="rnm">NM ${Math.round(x.d)} · tramo ${x.leg + 1}</span>`;
    if (x.k === 'sale') return `<li class="rsale">${at} Sales de <b>${esc(x.it.n)}</b>: despídete o pide cambio de frecuencia.</li>`;
    const ll = Math.max(0, x.d - 5);
    return `<li>${at} Entras en <b>${esc(x.it.n)}</b> (${limTxt(x.it)}) a ${x.alt.toLocaleString('es-ES', {useGrouping: 'always'})} ft.<br>📞 ${ll > 0 ? `Hacia la NM ${Math.round(ll)}` : 'Antes de salir'}: ${estEsp(x.it).map(e => fq(e)).join(' ')}<br><small class="rpide r-${pide(x.it)}">${PIDE[pide(x.it)]}</small></li>`;
  });
  h += lis.length ? `<ol class="rplan">${lis.join('')}</ol>` : '<p class="rnote2">Por el camino, a las altitudes de la ruta, no entras en espacios con frecuencia (según los datos de la app).</p>';
  h += campo('🛬 Llegada', r.llegada);
  if (r.llegada && estCampo(r.llegada).length) h += `<p class="rnote2">${estCampo(r.llegada).some(e => e.rol === 'atis') ? 'Escucha el ATIS hacia 20 NM; l' : 'L'}lama hacia 10 NM del campo.</p>`;
  h += `<p class="rnote2">Emergencia <b>121,500</b> · transpondedor <b>7700</b> emergencia, <b>7600</b> fallo de radio, <b>7000</b> VFR. Frecuencias de openAIP y de las fuentes de cada campo, con las altitudes de la ruta: compruébalas en el AIP y en los NOTAM, que cambian.</p>`;
  return h;
}
function htmlLlamadas() {
  const c = contexto(), ing = en(), s = sel.sit;
  const cand = c.ests.filter(POR_SIT[s] || (() => true)), auto = s === 'llegaA' || s === 'saleA';
  let campo;
  if (auto) {
    campo = (c.campos.includes(sel.forzado) && sel.forzado) || (s === 'llegaA' ? c.dest : c.orig) || c.campos[0] || null;
    sel.est = campo ? estCampo(campo).find(e => e.rol === 'auto') || principal(campo) : null;
  } else {
    if (!cand.includes(sel.est)) sel.est = cand.find(e => sel.est && e.mhz === sel.est.mhz && e.base === sel.est.base)
      || (s === 'cruce' && cand.find(e => e.ent && e.ent.d > 0.6 && pide(e.it) === 'aut')) || cand[0] || null;
    campo = sel.est?.campo || (s === 'llegaT' ? c.dest : s === 'saleT' ? c.orig : null) || c.campos[0] || null;
  }
  if (sel.campo !== campo) { sel.campo = campo; sel.rw = null; }
  const ends = (campo?.rw || []).flatMap(r => String(r.id || '').split('/')).map(x => x.trim()).filter(x => /^\d{1,2}[LRC]?$/.test(x));
  if (!ends.includes(sel.rw)) sel.rw = ends[0] || null;
  const st = ejemplo(c, s);
  const g = guion(s, helpers(false, ing, c, st), c, sel.est, campo, sel.rw, ladoLl(campo, sel.rw));
  const yo = ls(K.yo);
  return `${CV().radioIA?.htmlLlamadas() || ''}<div class="ryo"><label>Indicativo <input class="ryoi" maxlength="10" autocapitalize="characters" placeholder="EC-ABC" value="${esc(yo)}"></label>
      <label>Avión <input class="rtipo" maxlength="24" placeholder="${ing ? 'microlight' : 'ultraligero'}" value="${esc(ls(K.tipo))}"></label>
      <label>A bordo <input class="rpob" type="number" min="1" max="9" inputmode="numeric" value="${+ls(K.pob) || 1}"></label>
      <span class="rlang"><button type="button" data-lang="es" aria-pressed="${!ing}">ES</button><button type="button" data-lang="en" aria-pressed="${ing}">EN</button></span></div>
    ${yo ? '' : '<p class="rwarn2">Pon tu indicativo (la matrícula) y las llamadas saldrán con él.</p>'}
    <label class="rsel">Situación <select class="rsit">${SIT.map(([k, t]) => `<option value="${k}"${k === s ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    ${s !== 'llegaA' && s !== 'saleA' ? `<label class="rsel">Con quién <select class="rest">${cand.length ? cand.map((e, i) => `<option value="${i}"${e === sel.est ? ' selected' : ''}>${coma(e.mhz)} · ${esc(nombreEst(e, ing))}${e.it ? ` (${esc(e.it.n)})` : ''}</option>`).join('') : '<option>— sin estaciones cerca ni en la ruta —</option>'}</select></label>` : ''}
    ${s === 'llegaA' || s === 'saleA' ? `<label class="rsel">Campo <select class="rcampo">${c.campos.map((a, i) => `<option value="${i}"${a === campo ? ' selected' : ''}>${esc(a.icao ? `${a.icao} · ${corto(a)}` : corto(a))}${principal(a) ? ` · ${coma(principal(a).mhz)}` : ''}</option>`).join('') || '<option>—</option>'}</select></label>` : ''}
    ${/llega|sale/.test(s) && ends.length ? `<span class="rrw">Pista ${ends.map(x => `<button type="button" data-rw="${esc(x)}" aria-pressed="${x === sel.rw}">${esc(x)}</button>`).join('')}</span>` : ''}
    ${s === 'llegaA' && !ladoCampo(campo, sel.rw) ? `<span class="rrw">Circuito <button type="button" data-lado="izq" aria-pressed="${ls(K.lado) !== 'der'}">izquierda</button><button type="button" data-lado="der" aria-pressed="${ls(K.lado) === 'der'}">derecha</button></span>` : ''}
    ${s === 'llegaA' || s === 'saleA' ? (campo && principal(campo) ? `<p>${fq(principal(campo), ing)}</p>` : '<p class="rnote2">Este campo no tiene frecuencia en la app: pregunta cuál usa.</p>') : ''}
    <ol class="rguion">${g.map(([q, t], i) => `<li class="r-${q}">${q === 'tu' ? `<button type="button" class="rdi" data-i="${i}" aria-label="Escuchar">🔊</button>` : ''}<span class="rq">${q === 'tu' ? (ing ? 'You' : 'Tú') : q === 'atc' ? (ing ? 'ATC (example)' : 'ATC (ejemplo)') : ''}</span> ${t}</li>`).join('')}</ol>
    <p class="rnote2">${c.av ? 'Posición y altitud del avión ahora' : 'Sin GPS: posición y altitud de ejemplo (el inicio de la ruta o el sitio donde entras)'}; QNH, letra del ATIS y código, del Bloc. Las frases son orientativas: lo que diga el controlador manda.</p>`;
}
// sin GPS: un sitio de ejemplo según la situación (5 NM antes de entrar, 10 NM antes del destino, el campo de salida)
function ejemplo(c, s) {
  if (c.av) return {};
  const P = c.r?.P, en = d => { if (!P) return null; let b = P.s[0]; for (const x of P.s) if (Math.abs(x.d - d) < Math.abs(b.d - d)) b = x; return b; };
  if (s === 'cruce' || s === 'inicial') { const e = sel.est?.ent; const x = e ? en(Math.max(0, e.d - 5)) : null; return x ? {lugar: x, alt: Math.max(x.alt, e.alt)} : {}; }
  if (/llega/.test(s) && P && c.dest) { const x = en(Math.max(0, P.D - 10)); return {lugar: x, alt: x.alt}; }
  if (s === 'deja') { const e = sel.est?.it && c.r?.ev.find(x => x.k === 'sale' && x.it === sel.est.it); const x = e ? en(e.d + 1) : null; return x ? {lugar: x, alt: x.alt} : {}; }
  return {};
}
const BLOC = [['qnh', 'QNH', 'numeric', 4], ['atis', 'ATIS (letra)', 'text', 1], ['sq', 'Transpondedor', 'numeric', 4], ['rw', 'Pista', 'text', 3], ['mhz', 'Frecuencia', 'decimal', 7]];
function htmlBloc() {
  const b = JSON.parse(ls(K.bloc) || '{}'), n = JSON.parse(ls(K.notas) || '[]');
  return `<div class="rbloc">${BLOC.map(([k, t, im, ml]) => `<label>${t}<input data-b="${k}" inputmode="${im}" maxlength="${ml}" value="${esc(b[k] || '')}" autocomplete="off"></label>`).join('')}</div>
    <label class="rsel rauto">Autorización o instrucción <textarea class="rtxt" rows="2" placeholder="p. ej. «autorizado a cruzar vía S, 3.000 ft o inferior»"></textarea></label>
    <p><button type="button" class="btn small rano">✍ Anotar</button> <button type="button" class="btn small rlimp">Limpiar el bloc</button></p>
    ${n.length ? `<ul class="rnotas">${n.slice().reverse().map(x => `<li><b>${esc(x.h)}</b> ${esc(x.t)}</li>`).join('')}</ul>` : '<p class="rnote2">«Anotar» guarda lo de arriba con la hora. El QNH, la letra del ATIS y el código se usan en las llamadas.</p>'}`;
}
const LUCES = [['Verde fijo', 'Autorizado a aterrizar', 'Autorizado a despegar'], ['Rojo fijo', 'Ceda el paso y siga en el circuito', 'Deténgase'],
  ['Verde intermitente', 'Regrese para aterrizar', 'Autorizado a rodar'], ['Rojo intermitente', 'Aeródromo peligroso, no aterrice', 'Apártese del área de aterrizaje'],
  ['Blanco intermitente', 'Aterrice aquí y vaya a la plataforma', 'Regrese al punto de partida'], ['Bengala roja', 'No aterrice por ahora', '—']];
function htmlChuleta() {
  const abc = Object.entries(ABC).map(([k, v]) => `<span><b>${k}</b> ${k === 'E' ? 'Echo (Eco)' : v}</span>`).join('');
  return `<h4>Alfabeto</h4><p class="rabc">${abc}</p>
    <p class="rnote2">Números dígito a dígito: 118.500 → «uno uno ocho decimal cinco». Altitudes: «tres mil quinientos pies». En inglés, el 9 es «niner».</p>
    <h4>Qué se colaciona (se repite) siempre</h4>
    <ul><li>Autorizaciones de ruta y de cruce, y condiciones («o inferior», «vía…»).</li><li>Entrar, aterrizar, despegar, cruzar o mantenerse fuera de una pista; pista en uso.</li>
      <li>QNH, altitudes y niveles, rumbos y velocidades.</li><li>Código de transpondedor y cambios de frecuencia.</li>
      <li>Si no entiendes algo: <b>«repita»</b> (say again). Si dudas, pregunta: no adivines.</li></ul>
    <h4>Palabras clave</h4>
    <ul><li><b>Recibido</b> (roger): lo he oído. <b>Afirmo / negativo</b>. <b>Cumpliré</b> (wilco): lo haré.</li><li><b>Adelante</b>: habla. <b>Espere</b> (stand by): espera, te llamarán.</li>
      <li><b>Notifique</b>: avisa cuando… <b>Mantenga</b>: sigue así. <b>Autorizado</b>: puedes. «Ruede», «mantenga fuera de pista» (hold short).</li>
      <li>Circuito: <b>viento en cola</b> (downwind), <b>base</b>, <b>final</b>, <b>pista libre</b> (vacated), <b>motor y al aire</b> (go around).</li></ul>
    <h4>Transpondedor y emergencias</h4>
    <ul><li><b>7000</b> VFR sin código asignado · <b>7700</b> emergencia · <b>7600</b> fallo de radio · <b>7500</b> interferencia ilícita.</li>
      <li><b>121.500</b>: frecuencia de emergencia. MAYDAY (peligro grave) y PAN PAN (urgencia): situación «Emergencia» en Llamadas.</li></ul>
    <h4>Fallo de radio</h4>
    <ol><li>Vuela el avión. Comprueba volumen, frecuencia, silenciador, cascos, clavija, disyuntor; prueba otra frecuencia o la anterior.</li>
      <li>Transpondedor <b>7600</b>. Transmite «a ciegas» lo que haces, por si te oyen.</li>
      <li>En condiciones visuales: sigue en VMC, aterriza en el aeródromo adecuado más cercano y avisa de tu llegada a los servicios de tránsito aéreo (por teléfono).</li>
      <li>No entres en espacio controlado sin autorización salvo que sea tu destino y el procedimiento publicado lo permita; en el circuito, mira a la torre.</li></ol>
    <h4>Señales luminosas de la torre</h4>
    <table class="rluz"><thead><tr><th>Señal</th><th>En el aire</th><th>En tierra</th></tr></thead><tbody>${LUCES.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table>
    <p class="rnote2">Resumen orientativo de las reglas del aire europeas (<a href="https://eur-lex.europa.eu/eli/reg_impl/2012/923/oj" target="_blank" rel="noopener">SERA, Reglamento 923/2012</a>) y la fraseología habitual. Manda tu formación, el AIP y lo que diga el controlador.</p>`;
}
const PEST = [['plan', '🗺 Plan'], ['llamadas', '🎙 Llamadas'], ['ejercicios', '🎓 Ejercicios'], ['bloc', '✍ Bloc'], ['chuleta', '📘 Chuleta']];
function pinta() {
  if (!dlg) return;
  const p = pest();
  dlg.innerHTML = `<div class="radhead"><h3>Radio</h3><button type="button" class="btn small ghost rdv" title="Ver en una ventana todo lo que se habla">Conversación</button><button type="button" class="btn small rdx">Cerrar</button></div>
    <div class="radtabs" role="tablist">${PEST.map(([k, t]) => `<button type="button" role="tab" data-p="${k}" aria-selected="${k === p}">${t}</button>`).join('')}</div>
    <div class="radbody">${p === 'plan' ? htmlPlan() : p === 'llamadas' ? htmlLlamadas() : p === 'ejercicios' ? (CV().radioEsc?.html() || '') : p === 'bloc' ? htmlBloc() : htmlChuleta()}</div>
    ${p === 'plan' ? `<label class="altchk rvozchk"><input type="checkbox" class="rvoz" ${vozOn() ? 'checked' : ''}> Avisarme por voz de la frecuencia a la que toca llamar</label>` : ''}`;
}
function guardaBloc() {
  const b = {}; for (const i of dlg.querySelectorAll('[data-b]')) if (i.value.trim()) b[i.dataset.b] = i.value.trim().toUpperCase();
  localStorage.setItem(K.bloc, JSON.stringify(b));
}
function clic(e) {
  const t = e.target;
  if (t.closest('.rdv')) { dlg.close(); return ventana(); }
  if (t === dlg || t.closest('.rdx')) return dlg.close();
  if (pest() === 'ejercicios' && !t.closest('[data-p]') && CV().radioEsc?.clic(e)) return;
  if (pest() === 'llamadas' && CV().radioIA?.clic(e)) return;
  const tab = t.closest('[data-p]'); if (tab) { localStorage.setItem(K.pest, tab.dataset.p); return pinta(); }
  const lg = t.closest('[data-lang]'); if (lg) { localStorage.setItem(K.idioma, lg.dataset.lang); return pinta(); }
  const rw = t.closest('[data-rw]'); if (rw) { sel.rw = rw.dataset.rw; return pinta(); }
  const ld = t.closest('[data-lado]'); if (ld) { localStorage.setItem(K.lado, ld.dataset.lado); return pinta(); }
  const d = t.closest('.rdi'); if (d) {
    const c = contexto(), ing = en(), s = sel.sit;
    const st = ejemplo(c, s);
    const g = guion(s, helpers(true, ing, c, st), c, sel.est, sel.campo, sel.rw, ladoLl(sel.campo, sel.rw));
    const x = g[+d.dataset.i]; if (x) di(x[1].replace(/<[^>]+>/g, '').replace(/,\s*,/g, ',').replace(/\s+/g, ' '), ing ? 'en' : 'es');
    return;
  }
  if (t.closest('.rano')) {
    guardaBloc();
    const b = JSON.parse(ls(K.bloc) || '{}'), txt = dlg.querySelector('.rtxt')?.value.trim();
    const partes = [b.qnh && `QNH ${b.qnh}`, b.atis && `ATIS ${b.atis}`, b.sq && `squawk ${b.sq}`, b.rw && `pista ${b.rw}`, b.mhz && `frec. ${b.mhz}`, txt && `«${txt}»`].filter(Boolean);
    if (!partes.length) return CV().toast?.('El bloc está vacío.');
    const n = JSON.parse(ls(K.notas) || '[]'), d0 = new Date(CV().ahora?.() ?? Date.now());
    n.push({h: `${d0.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})} (${String(d0.getUTCHours()).padStart(2, '0')}:${String(d0.getUTCMinutes()).padStart(2, '0')}Z)`, t: partes.join(' · ')});
    localStorage.setItem(K.notas, JSON.stringify(n.slice(-30)));
    return pinta();
  }
  if (t.closest('.rlimp')) { if (confirm('¿Borrar el bloc y las notas?')) { localStorage.removeItem(K.bloc); localStorage.removeItem(K.notas); pinta(); } }
}
function cambio(e) {
  const t = e.target;
  if (pest() === 'ejercicios' && CV().radioEsc?.cambio(e)) return;
  if (pest() === 'llamadas' && CV().radioIA?.cambio(e)) return;
  if (t.matches('[data-b]')) return guardaBloc();
  if (t.matches('.ryoi')) { CV().aeronaves ? CV().aeronaves.ponMatricula(t.value) : localStorage.setItem(K.yo, t.value.trim().toUpperCase()); return pinta(); }
  if (t.matches('.rtipo')) { localStorage.setItem(K.tipo, t.value.trim()); return pinta(); }
  if (t.matches('.rpob')) { localStorage.setItem(K.pob, Math.max(1, Math.min(9, Math.round(+t.value) || 1))); return pinta(); }
  if (t.matches('.rsit')) { sel.sit = t.value; localStorage.setItem(K.sit, t.value); sel.est = null; return pinta(); }
  if (t.matches('.rest')) { const c = contexto(), cand = c.ests.filter(POR_SIT[sel.sit]); sel.est = cand[+t.value] || null; return pinta(); }
  if (t.matches('.rcampo')) { sel.forzado = contexto().campos[+t.value] || null; return pinta(); }
  if (t.matches('.rvoz')) CV().voz?.ponOir ? CV().voz.ponOir('freq', t.checked) : localStorage.setItem(K.voz, t.checked ? '1' : '0');
}

// ---------- ventana «📻 Radio»: todo lo que se habla ----------
// Lo que dices y lo que te contesta el controlador virtual, los ejercicios de colación, los avisos de radio de la app y
// los cambios de frecuencia, con la hora (la del simulador, si está en marcha). No es la radio del avión: la app no la
// oye. Se guarda aunque la ventana esté cerrada, hasta cerrar la app
const QUIEN = {tu: 'Tú', atc: 'ATC', nota: 'Instructor', otro: 'Otro piloto', app: 'Aviso', frec: 'Frecuencia'};
let habladas = [], rWin = null;
function anota(q, t, quien) {
  t = String(t || '').trim(); if (!t) return;
  const d = new Date(CV().ahora?.() ?? Date.now());
  habladas.push({q, t, quien: quien || QUIEN[q] || '', h: d.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})});
  if (habladas.length > 400) habladas.splice(0, habladas.length - 400);
  pintaWin();
}
function pintaWin() {
  if (!rWin || rWin.hidden) return;
  const l = rWin.querySelector('.rwlog'), abajo = l.scrollHeight - l.scrollTop - l.clientHeight < 40;   // si estás leyendo más arriba, no se mueve
  l.innerHTML = habladas.length ? habladas.map(x => `<div class="r-${x.q}"><small>${x.h}</small> <span class="rq">${esc(x.quien)}</span> ${esc(x.t)}</div>`).join('')
    : '<p class="rnote2">Aún no se ha hablado nada. Aquí irá saliendo, con su hora, lo que digas y lo que te conteste el controlador virtual, los ejercicios, los avisos de radio y los cambios de frecuencia. La app no oye la radio del avión.</p>';
  if (abajo) l.scrollTop = l.scrollHeight;
  rWin.querySelector('.tsum').textContent = habladas.length ? String(habladas.length) : '';
}
// con quién hablas y en qué está (escuchando, esperando la respuesta…)
// en el simulador se puede hablar sin IA (radiosim.js); y si el controlador espera una colación, se le contesta a él
const sinIA = () => !!CV().simEstado?.() && !!CV().radioSim && (!!CV().radioSim.espera || !CV().radioIA?.cabina?.().listo);
function pintaCabina() {
  CV().radioSim?.pinta();
  if (!rWin || rWin.hidden) return;
  const c = CV().radioIA?.cabina?.(), s = rWin.querySelector('.rwest'); if (!c) return;
  s.closest('label').hidden = !c.listo;
  if (c.listo && document.activeElement !== s) {
    const h = `<option value="-1">Automático${!c.fija && c.ests[c.sel] ? `: ${esc(c.ests[c.sel].t)}` : ''}</option>` + c.ests.map(x => `<option value="${x.i}">${esc(x.t)}</option>`).join('');
    if (s._h !== h) { s._h = h; s.innerHTML = h; } s.value = c.fija ? String(c.sel) : '-1';
  }
  rWin.querySelector('.rwenv').disabled = c.cargando; const mic = rWin.querySelector('.rwmic'); mic.disabled = c.cargando; mic.setAttribute('aria-pressed', String(c.oyendo));
  rWin.querySelector('.rwest2').textContent = c.err || (c.oyendo ? '🎙 Transmitiendo: te escucho…' : c.cargando ? 'Esperando respuesta…' : c.listo ? '' : CV().simEstado?.() ? 'Toca lo que quieras decir, o dilo con el 🎤.' : 'Para que te contesten hay que conectar la IA (Menú → «Conectar la IA»).');
}
function ventana() {
  if (!rWin) {
    rWin = document.createElement('div'); rWin.className = 'tpanel radiowin'; rWin.hidden = true;
    rWin.innerHTML = `<div class="thead"><b class="ttl">📻 Radio: conversación</b><span class="tsum"></span><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas; se sigue guardando lo que se habla)" aria-label="Ocultar esta ventana">✕</button></div>
      <div class="tbody"><div class="rwlog nodrag" aria-live="polite"></div>
      <div class="rwops nodrag" role="group" aria-label="Qué decir ahora"></div>
      <div class="rwcab"><label>Hablas con <select class="rwest"></select></label>
        <div class="rwfila"><textarea class="rwtx" rows="2" placeholder="Tu transmisión…" aria-label="Tu transmisión"></textarea><span><button type="button" class="btn small ghost rwmic" data-rw2="mic" title="Mantenlo pulsado para hablar, o tócalo y habla">🎤</button><button type="button" class="btn small rwenv" data-rw2="envia">Transmitir</button></span></div>
        <p class="rnote2 rwest2" role="status"></p></div>
      <div class="rwbtns"><button type="button" class="btn small ghost" data-rw2="abrir">📻 Llamadas y controlador</button><button type="button" class="btn small ghost" data-rw2="oir">🔊 Qué se oye</button><button type="button" class="btn small ghost" data-rw2="vacia">Vaciar</button></div></div>`;
    CV().map.getContainer().append(rWin);
    CV().movible(rWin, '.thead');
    const min = rWin.querySelector('.tmin');
    min.onclick = () => { const m = rWin.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar'; min.textContent = m ? '▴' : '▾'; min.title = t; min.setAttribute('aria-label', t); min.setAttribute('aria-expanded', String(!m)); if (!m) pintaWin(); };
    rWin.addEventListener('click', e => { const k = e.target.closest('[data-rw2]')?.dataset.rw2; const tx = rWin.querySelector('.rwtx');
      if (k === 'abrir') abrir(); else if (k === 'oir') CV().voz?.ajustes(); else if (k === 'vacia') { habladas = []; pintaWin(); }
      else if (k === 'mic') sinIA() ? CV().radioIA?.dictaSim(t => CV().radioSim.oido(t)) : CV().radioIA?.hablaCabina();
      else if (k === 'envia') { if (sinIA()) { const v = tx.value.trim(); if (v) { tx.value = ''; CV().radioSim.oido(v); } return; } if (!CV().radioIA?.cabina().listo) return CV().radioIA?.hablaCabina(); const v = tx.value.trim(); if (v && !CV().radioIA.ocupada) { tx.value = ''; CV().radioIA.habla(v); } } });
    CV().ptt?.mantiene({el: rWin.querySelector('.rwmic'), nombre: 'radio (ventana)', prompt: () => CV().simEstado?.() ? CV().ptt.aQuien() : 'por la radio', habla: hablaRadio, vale: () => sinIA() || !!window.Conexion.vale()});
    rWin.querySelector('.rwtx').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); rWin.querySelector('.rwenv').click(); } });
    rWin.querySelector('.rwest').addEventListener('change', e => CV().radioIA?.eligeEst(+e.target.value));
    setInterval(() => { if (rWin && !rWin.hidden && !rWin.classList.contains('min') && !rWin.classList.contains('oculto')) pintaCabina(); }, 3000);
  }
  rWin.hidden = false; rWin.classList.remove('oculto');
  if (rWin.classList.contains('min')) rWin.querySelector('.tmin').click();
  pintaWin(); pintaCabina(); const l = rWin.querySelector('.rwlog'); l.scrollTop = l.scrollHeight;
}

// texto del plan de radio para «Copiar la ruta»
function texto() {
  const r = plan(); if (!r) return '';
  const l = [];
  const campo = (t, a) => { if (!a) return; const e = estCampo(a); l.push(`${t} ${a.icao || corto(a)}: ${e.length ? e.map(x => `${x.mhz} ${nombreEst(x)}`).join(', ') : 'sin frecuencia publicada'}`); };
  campo('Salida', r.salida);
  for (const x of r.ev) {
    if (x.k !== 'entra' || pide(x.it) === 'inf' && x.d < 0.6) continue;
    l.push(`NM ${Math.round(x.d)} (tramo ${x.leg + 1}): entras en ${x.it.n} (${x.it.c ? `clase ${x.it.c}, ` : ''}${x.it.lo}–${x.it.hi}) → ${estEsp(x.it).map(e => `${e.mhz} ${nombreEst(e)}`).join(', ')}${pide(x.it) === 'aut' ? ' · autorización' : pide(x.it) === 'con' ? ' · contacto obligatorio' : ''}`);
  }
  campo('Llegada', r.llegada);
  return `\nPlan de radio:\n${l.map(x => '   ' + x).join('\n')}\n   Emergencia 121.500 · 7700 emergencia · 7600 fallo de radio\n`;
}
// lo que se dice por la radio, venga del PTT, del 🎤 o escrito: al controlador sin IA, o al de la IA si está conectada
const hablaRadio = t => sinIA() ? CV().radioSim.oido(t) : CV().radioIA.habla(t);
CV().radio = {habla: hablaRadio, pide, transmite, torre, miIndicativo, estCircuito, anota, ventana, pintaCabina, ultimas: n => habladas.filter(x => x.q !== 'frec').slice(-n).map(x => `${x.h} ${x.quien}: ${x.t}`), abrir, barra, plan, texto, vivo, estCampo, estEsp, nombreEst, deletrea, digitos, di, cartel, pinta, contexto, cargaVfr, corto, avion,
  get abierto() { return !!dlg?.open; }};
}
