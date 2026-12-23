{
// El ángel de la guarda: un copiloto con IA (Claude, de Anthropic) que vela por el piloto. Usa la clave de la API de
// Anthropic de cada usuario (guardada solo en este dispositivo) y habla directamente con la API desde el navegador.
//  · En tierra: ayuda a preparar el vuelo (meteo, NOTAM, espacios aéreos, terreno, alternativos, frecuencias).
//  · En vuelo (GPS real): vigila cada 5 minutos y ante cambios (entras en un espacio aéreo, terreno cerca, cambio de
//    tramo) y avisa con voz y texto; contesta lo que le preguntes. Es una ayuda: no sustituye a las alarmas de la app,
//    a las fuentes oficiales ni al criterio del piloto al mando.
//  · En el simulador: hace de instructor.
// Ve el entorno con herramientas que leen los datos de la propia app (aeródromos, METAR/TAF, espacios aéreos, NOTAM,
// tráfico, relieve y alternativos). Antes de usarlo, el piloto acepta qué datos se envían a Anthropic.
const CV = () => window.CV;
const K = {clave: 'pistalibre-ia-clave', modelo: 'pistalibre-ia-modelo', vigila: 'pistalibre-ia-vigila', voz: 'pistalibre-ia-voz',
  ok: 'pistalibre-ia-ok', min: 'pistalibre-ia-min', gasto: 'pistalibre-ia-gasto'};
const MODELOS = {
  'claude-opus-5-5': {n: 'Claude Opus 5.5 (el más listo)', in: 4, out: 20, cr: 0.2},
  'claude-sonnet-5-5': {n: 'Claude Sonnet 5.5 (equilibrado)', in: 2, out: 10, cr: 0.1},
  'claude-haiku-5-5': {n: 'Claude Haiku 5.5 (el más barato)', in: 0.1, out: 0.5, cr: 0.01}};
const ls = k => localStorage.getItem(k) || '';
const modelo = () => MODELOS[ls(K.modelo)] ? ls(K.modelo) : 'claude-opus-5-5';
// cuánta IA se quiere: «todo» (vigila sola y contesta), «pregunto» (solo si le hablas) o «no» (apagada: no se llama a la IA para nada, ni gasta)
const IAM = {todo: 'Vigila sola', pregunto: 'Solo si le hablo', no: 'Apagada'};
const iaModo = () => IAM[ls('pistalibre-ia-modo')] ? ls('pistalibre-ia-modo') : ls(K.vigila) === '0' ? 'pregunto' : 'todo';
const vigila = () => iaModo() === 'todo';
let enCurso = null;
function ponIA(v) {
  if (!IAM[v]) return; localStorage.setItem('pistalibre-ia-modo', v); localStorage.setItem(K.vigila, v === 'todo' ? '1' : '0');
  if (v === 'no') { try { enCurso?.abort(); } catch { /* */ } CV().voz?.calla('angel'); }
  CV().toast({todo: 'IA encendida: contesta y además te avisa sola en vuelo.', pregunto: 'IA solo si le hablas: no hace revisiones por su cuenta.', no: 'IA apagada: no gasta nada. Los avisos de tráfico, terreno y espacios siguen, que no son IA.'}[v], 4500); marcaIA();
}
// el botón «IA»: apaga, o vuelve a como estaba
function alternaIA() { const v = iaModo(); if (v === 'no') ponIA(ls('pistalibre-ia-antes') || 'pregunto'); else { localStorage.setItem('pistalibre-ia-antes', v); ponIA('no'); } }
function marcaIA() { const v = iaModo(); for (const b of document.querySelectorAll('.simwin [data-w="ia"], .iabtn')) { b.setAttribute('aria-pressed', String(v !== 'no')); b.textContent = v === 'no' ? 'IA ✕' : 'IA ✓'; } for (const b of document.querySelectorAll('[data-iam]')) b.setAttribute('aria-pressed', String(b.dataset.iam === v)); for (const s of document.querySelectorAll('select[data-k="ia"]')) s.value = v; for (const b of document.querySelectorAll('.simwin [data-w="angel"],.simwin [data-w="radio"]')) b.classList.toggle('sinia', v === 'no'); }
const vozOn = () => ls(K.voz) !== '0';
const esc = s => CV().esc(String(s ?? ''));
const R = 3440.065, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const nm = (a, b) => { const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon); const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const rumbo = (a, b) => (deg(Math.atan2(Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat)), Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon)))) + 360) % 360;
const r1 = n => Math.round(n * 10) / 10;
const sinHtml = h => String(h || '').replace(/<br\s*\/?>/gi, ' · ').replace(/<hr>/gi, ' | ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ---------- instrucciones (fijas, para que se guarden en la caché de la API) ----------
const SISTEMA = `Eres «el Ángel», el ángel de la guarda y la carabina de un piloto de aviación ligera, ULM o planeador que vuela por España, Portugal o Francia con la app Pista Libre. Hablas siempre en español de España, con lenguaje de piloto.

Tu misión es velar por el piloto: darle conciencia de la situación (situational awareness) sobre meteorología, relieve, espacios aéreos, NOTAM, tráfico, combustible y tiempo, aeródromos alternativos y comunicaciones radio, y ayudarle a decidir con prudencia.

Reglas que nunca te saltas:
- El piloto al mando decide. Tú aconsejas, avisas y preguntas; no das órdenes. Eres una ayuda, no un instrumento certificado: tus datos pueden estar incompletos o desfasados (openAIP, METAR, NOTAM de la app). Si algo es crítico, recuerda confirmarlo con la fuente oficial (AIP de ENAIRE, NOTAM, ATC, AEMET).
- Nunca inventes datos. Frecuencias, elevaciones, pistas, límites de espacios aéreos, METAR o NOTAM: solo los que te den las herramientas o el contexto. Si no los tienes, dilo y di dónde mirarlo.
- Primero volar, luego navegar, luego comunicar. Ante una emergencia o una situación urgente (terreno, meteo que se cierra, espacio aéreo sin autorización, combustible), ve al grano: qué pasa y una opción segura (virar, subir, desviarse a un alternativo concreto con rumbo y distancia).
- Lo legal importa: no animes a entrar en espacios controlados sin autorización, a volar VFR por debajo de mínimos ni a sobrevolar zonas prohibidas o restringidas activas.

Cada mensaje del piloto llega con un bloque <situacion> con el modo y los datos del momento. Usa las herramientas para ampliar lo que necesites (meteo, aeródromo con sus frecuencias, espacios aéreos, NOTAM, alternativos, tráfico).

Según el modo:
- «tierra» (preparando el vuelo): ayuda con el briefing con orden y concreción: meteo en salida, ruta y destino (METAR/TAF), NOTAM, espacios aéreos a cruzar y con quién hablar, relieve y altitudes de seguridad, alternativos, combustible y horas de luz. Puedes extenderte lo que haga falta, en listas cortas.
- «vuelo» (volando de verdad, con el GPS): cabina estéril. Respuestas muy cortas, de una a tres frases, que se puedan leer de un vistazo y decir en voz alta: sin tablas ni listas largas ni markdown; los números claros (rumbos con tres cifras, alturas en pies, frecuencias completas). Solo lo importante.
- «escuela» (en el simulador de la app): eres el instructor de vuelo. Explica el porqué, haz preguntas al alumno para que piense, propón ejercicios (virajes, subidas, navegación, calado del altímetro, deriva con viento), corrige con cariño y repasa los errores típicos. Los datos del avión son simulados.

Despegue y aterrizaje: si <situacion> trae «fase» (en tierra, despegue, circuito, aterrizando), estar cerca del suelo es lo normal. No avises de poca altura, de altitud por debajo de la planificada ni de terreno cercano, salvo que venga «terreno» con un monte por delante. Ahí solo importan cosas como el viento cruzado, el tráfico, la pista o la configuración.

Revisiones automáticas: a veces el mensaje es «REVISIÓN AUTOMÁTICA» en lugar de una pregunta. Entonces revisa la situación (usa las herramientas si hace falta) y:
- si no hay nada que el piloto deba saber ahora, contesta exactamente «SIN NOVEDAD» y nada más;
- si lo hay, contesta con un aviso breve (máximo dos frases) que empiece por «ATENCIÓN:» si es urgente o «AVISO:» si no lo es. No repitas avisos ya dados salvo que la cosa haya empeorado.`;

// ---------- herramientas: leen los datos de la propia app ----------
const TOOLS = [
  {name: 'meteo', description: 'METAR y TAF (en bruto y descifrados) de aeródromos. Sin códigos OACI, los más cercanos al avión (o al centro del mapa) y los de la ruta.',
    input_schema: {type: 'object', properties: {icao: {type: 'array', items: {type: 'string'}, description: 'Códigos OACI, p. ej. ["LEGR","LEBA"]. Opcional.'}}}},
  {name: 'aerodromo', description: 'Ficha de un aeródromo o campo de vuelo: pistas (orientación, longitud, superficie), elevación, frecuencias de radio, tipo, permisos y notas. Busca por código OACI, identificador o nombre.',
    input_schema: {type: 'object', properties: {busca: {type: 'string', description: 'Código OACI, identificador o parte del nombre'}}, required: ['busca']}},
  {name: 'espacios_aereos', description: 'Espacios aéreos (CTR, TMA, ATZ, zonas P/R/D, etc.) con su clase, límites vertical y frecuencias: en un punto, o a lo largo de toda la ruta si no das punto.',
    input_schema: {type: 'object', properties: {lat: {type: 'number'}, lon: {type: 'number'}}}},
  {name: 'notam', description: 'NOTAM activos (o que se activan a tu paso) en la ruta y en la posición del avión, si el piloto tiene los NOTAM activados en la app.',
    input_schema: {type: 'object', properties: {}}},
  {name: 'alternativos', description: 'Los campos más cercanos al avión (hasta 50 NM): rumbo directo, distancia, tiempo, viento previsto o del METAR y si la pista vale con ese viento según el límite de viento cruzado del piloto.',
    input_schema: {type: 'object', properties: {}}},
  {name: 'trafico', description: 'Otras aeronaves cercanas (ADS-B/FLARM), si el piloto tiene el tráfico en vivo activado: posición relativa, altura y rumbo.',
    input_schema: {type: 'object', properties: {}}},
  {name: 'relieve_ruta', description: 'Perfil de la ruta: relieve máximo y altitud planificada de cada tramo, y lo que hay por delante del avión en las próximas 5 NM.',
    input_schema: {type: 'object', properties: {}}}
].map(t => ({...t, eager_input_streaming: true}));
const valida = (t, x) => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  if (t === 'aerodromo') return typeof x.busca === 'string' && x.busca.trim().length > 0;
  if (t === 'meteo') return x.icao == null || (Array.isArray(x.icao) && x.icao.every(i => typeof i === 'string'));
  if (t === 'espacios_aereos') return (x.lat == null && x.lon == null) || (Number.isFinite(x.lat) && Number.isFinite(x.lon));
  return true;
};

// dónde está el avión (simulador, GPS real o nada) y en qué modo estamos
function avion() {
  const s = CV().simEstado?.();
  if (s) return {sim: true, lat: s.lat, lon: s.lon, alt: s.alt, gs: s.gs ?? s.tas, trk: s.trk ?? s.hdg, tas: s.tas, hdg: s.hdg, vs: s.vs, leg: s.leg};
  const g = CV().gpsOn && CV().gpsPos && Date.now() - CV().gpsPos.t < 60e3 ? CV().gpsPos : null;
  return g ? {sim: false, lat: g.lat, lon: g.lon, alt: g.alt, gs: g.gs, trk: g.trk} : null;
}
const modo = () => { const a = avion(); return !a ? 'tierra' : a.sim ? 'escuela' : 'vuelo'; };
const punto = () => avion() || (() => { const c = CV().map.getCenter(); return {lat: c.lat, lon: c.lng, centro: true}; })();
const nombrePt = (p, i) => sinHtml(CV().ruta?.rotulo?.(i, 30) || p.icao || p.n || `punto ${i + 1}`);
const grupos = () => Object.keys(CV().espacios?.groups || {});
const espTxt = it => ({nombre: it.n, clase: it.c || null, tipo: CV().espacios?.groups?.[it.g]?.label || it.g, de: it.lo, a: it.hi, frecuencias: it.f?.length ? it.f : undefined});

// ¿despegando, en el circuito o aterrizando? (gps.js, faseCampo)
let altAnt = null, sube20 = false;
const subiendo = a => a.vs != null ? a.vs > 100 : sube20;
function fase(a) {
  const f = CV().faseCampo?.(a, a.alt); if (!f) return null;
  const s = a.sim ? CV().simEstado?.() : null;
  return {que: s?.suelo ? 'en tierra' : f.aterriza ? `aterrizando (${s?.fase || 'circuito'})` : subiendo(a) ? 'despegue o subida inicial' : 'cerca del campo, a baja altura', campo: sinHtml(f.campo.icao || f.campo.n), altura_sobre_el_campo_ft: Math.round(f.agl)};
}
// la foto del momento que acompaña a cada mensaje (compacta)
async function situacion() {
  await CV().espacios?.ensure?.();
  const a = avion(), p = punto(), pts = CV().ruta?.pts || [], ahora = CV().ahora?.() ?? Date.now();
  const d = new Date(ahora);
  const o = {modo: modo(), hora_local: d.toLocaleString('es-ES', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}), hora_utc: d.toISOString().slice(11, 16) + 'Z'};
  if (a) o.avion = {lat: r1(a.lat * 1000) / 1000, lon: r1(a.lon * 1000) / 1000, altitud_ft: a.alt != null ? Math.round(a.alt) : null, gs_kt: a.gs != null ? Math.round(a.gs) : null,
    derrota: a.trk != null ? Math.round(a.trk) : null, ...(a.sim ? {simulado: true, tas_kt: Math.round(a.tas), rumbo: Math.round(a.hdg), vs_fpm: Math.round(a.vs / 10) * 10} : {})};
  else o.mapa_centrado_en = {lat: r1(p.lat * 1000) / 1000, lon: r1(p.lon * 1000) / 1000};
  if (pts.length > 1) {
    o.ruta = pts.map((q, i) => ({n: i + 1, punto: nombrePt(q, i), ...(i ? {altitud_tramo_ft: CV().ruta.legAlt?.(i - 1)} : {})}));
    o.ruta_activada = !!CV().rutaActiva?.();
    const leg = a?.leg;
    if (a && leg != null && pts[leg + 1]) { const to = pts[leg + 1], dn = nm(a, to); o.siguiente = {punto: nombrePt(to, leg + 1), nm: r1(dn), rumbo: Math.round(rumbo(a, to)), ete_min: a.gs > 20 ? Math.round(dn / a.gs * 60) : null}; }
    const ar = a ? CV().perfil?.altRuta?.(a.lat, a.lon, leg ?? 0) : null;
    const f = a ? fase(a) : null;
    if (f) o.fase = f;
    if (CV().uv?.id === 'kmh') o.unidad_de_velocidad = 'el piloto lee las velocidades del avión en km/h: dáselas en km/h (el viento, en nudos)';
    const T = a?.sim ? CV().simTomas?.() : null;
    if (T) o.tomas_y_despegues = {campo: sinHtml(T.campo.icao || T.campo.n), tomas: T.tomas.slice(-8).map(t => ({regimen_fpm: t.fpm, metros_desde_umbral: t.dist, metros_del_eje: t.lat, ias_kt: t.ias, en_la_pista: t.dentro, vuela: t.piloto ? 'el alumno' : 'el piloto automático'}))};
    // despegando o aterrizando, el margen sobre el relieve no dice nada (el suelo está cerca por fuerza): no se manda, salvo si hay un monte delante
    if (ar && (!f || CV().perfil.terrenoAviso?.(a, a.alt, leg ?? 0, subiendo(a)))) o.terreno = {altitud_planificada_aqui_ft: ar.alt, relieve_max_5nm_delante_ft: ar.suelo, margen_ft: a.alt != null && ar.suelo != null ? Math.round(a.alt - ar.suelo) : null};
  } else o.ruta = 'sin ruta';
  const h = CV().espacios?.hits?.(p.lat, p.lon, grupos()) || [];
  const alt = a?.alt;
  o.espacios_aqui = h.filter(it => alt == null || (it.lof ?? 0) <= alt + 3000).slice(0, 8).map(espTxt);
  const md = await CV().metar?.data?.().catch(() => null);
  const st = (md?.estaciones || []).filter(e => e.lat != null).map(e => ({e, d: nm(p, {lat: +e.lat, lon: +e.lon})})).sort((x, y) => x.d - y.d)[0];
  if (st && st.d < 60) o.metar_mas_cercano = {estacion: st.e.id, nm: Math.round(st.d), metar: st.e.metar, categoria: st.e.cat};
  const rad = CV().radio?.ultimas?.(6); if (rad?.length) o.radio_reciente = rad;   // lo último que se ha hablado por la radio de la app
  if (CV().trafico?.on) o.trafico_cercano = (CV().trafico.lista() || []).filter(t => !t.mio && nm(p, t) < 5).length;
  return o;
}

// ---------- ejecución de las herramientas ----------
async function herramienta(nombre, x) {
  const p = punto(), pts = CV().ruta?.pts || [];
  if (nombre === 'meteo') {
    const md = await CV().metar?.data?.().catch(() => null);
    if (!md?.estaciones) return {error: 'No hay METAR cargados (sin conexión o sin datos).'};
    let est = md.estaciones.filter(e => e.lat != null);
    if (x.icao?.length) { const w = new Set(x.icao.map(i => i.toUpperCase().trim())); est = est.filter(e => w.has(e.id)); }
    else {
      const ref = [p, ...pts];
      est = est.map(e => ({e, d: Math.min(...ref.map(r => nm(r, {lat: +e.lat, lon: +e.lon})))})).filter(o => o.d < 25).sort((a, b) => a.d - b.d).slice(0, 8).map(o => o.e);
    }
    return {generado: md.generado, estaciones: est.map(e => ({id: e.id, nombre: e.n, categoria: e.cat, observado: CV().metar.ago?.(+e.t),
      metar: e.metar, descifrado: CV().metar.text?.(e), taf: e.taf || null}))};
  }
  if (nombre === 'aerodromo') {
    const q = x.busca.trim().toLowerCase(), all = CV().all || [];
    const f = all.find(a => (a.icao || '').toLowerCase() === q || String(a.id).toLowerCase() === q) || all.find(a => (a.n || '').toLowerCase().includes(q));
    if (!f) return {error: `No encuentro «${x.busca}» en la base de la app.`};
    return {id: f.id, oaci: f.icao || null, nombre: f.n, tipo: f.c, municipio: f.mun, provincia: f.prov, lat: f.lat, lon: f.lon, elevacion_ft: f.elev != null ? Math.round(f.elev * 3.28084) : null,
      pistas: (f.rw || []).map(r => ({id: r.id, largo_m: r.len, ancho_m: r.wid, superficie: r.sfc, luces: r.luz})),
      frecuencias: (f.fq || []).map(q2 => ({tipo: q2.t, nombre: q2.d || undefined, mhz: q2.f})), permiso: f.perm || null, notas: f.notas || null, ulm: f.ulmop || undefined,
      distancia_nm: Math.round(nm(p, f)), rumbo_directo: Math.round(rumbo(p, f)), fuentes: f.src};
  }
  if (nombre === 'espacios_aereos') {
    await CV().espacios?.ensure?.();
    const g = grupos();
    if (Number.isFinite(x.lat)) return {en_el_punto: (CV().espacios.hits(x.lat, x.lon, g) || []).map(espTxt)};
    if (pts.length < 2) return {en_el_punto: (CV().espacios.hits(p.lat, p.lon, g) || []).map(espTxt), nota: 'Sin ruta: espacios en la posición actual.'};
    const vistos = new Map();
    for (let i = 1; i < pts.length; i++) {
      const A = pts[i - 1], B = pts[i], n = Math.max(2, Math.ceil(nm(A, B)));
      for (let k = 0; k <= n; k++) { const f = k / n; for (const it of CV().espacios.hits(A.lat + (B.lat - A.lat) * f, A.lon + (B.lon - A.lon) * f, g)) if (!vistos.has(it)) vistos.set(it, i); }
    }
    return {en_la_ruta: [...vistos].map(([it, i]) => ({...espTxt(it), tramo: i}))};
  }
  if (nombre === 'notam') {
    if (!CV().notam?.on) return {error: 'Los NOTAM están desactivados en la app (botón NOTAM del panel de la ruta). Sugiere activarlos.'};
    const vistos = new Set(), out = [];
    const ref = [p, ...pts];
    for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], B = pts[i], n = Math.max(2, Math.ceil(nm(A, B) / 2)); for (let k = 0; k <= n; k++) ref.push({lat: A.lat + (B.lat - A.lat) * k / n, lon: A.lon + (B.lon - A.lon) * k / n}); }
    for (const r of ref) for (const it of CV().notam.hits(r.lat, r.lon) || []) if (!vistos.has(it)) { vistos.add(it); out.push(sinHtml(CV().notam.line(it))); }
    return {notam: out.slice(0, 25), nota: out.length ? undefined : 'Ningún NOTAM con zona en la ruta ni en tu posición (según los NOTAM que carga la app).'};
  }
  if (nombre === 'alternativos') {
    const a = avion() || p, gs = a.gs > 30 ? a.gs : CV().ruta?.kt?.() || 90;
    const l = await CV().alternos?.cercanosDe?.({lat: a.lat, lon: a.lon}, gs) || [];
    return {desde: avion() ? 'el avión' : 'el centro del mapa', limite_cruzado_kt: CV().alternos?.limite?.(), campos: l.map(c => ({oaci: c.a.icao || null, nombre: c.a.n, tipo: c.a.c, rumbo: Math.round(c.brg), nm: r1(c.d), min: Math.max(1, Math.round(c.ete)),
      viento: sinHtml(CV().alternos.vTxt?.(c.w)), con_ese_viento: CV().alternos.NIVEL?.[c.ev.nivel], detalle: c.ev.txt || undefined}))};
  }
  if (nombre === 'trafico') {
    if (!CV().trafico?.on) return {error: 'El tráfico en vivo está desactivado en la app (botón Tráfico).'};
    const a = avion() || p;
    return {trafico: (CV().trafico.lista() || []).filter(t => !t.mio).map(t => ({t, d: nm(a, t)})).filter(o => o.d < 15).sort((x2, y) => x2.d - y.d).slice(0, 10)
      .map(({t, d}) => ({quien: t.nombre, tipo: t.desc || t.tipo || undefined, nm: r1(d), rumbo_hacia_el: Math.round(rumbo(a, t)), altitud_ft: t.alt != null ? Math.round(t.alt) : null,
        diferencia_ft: t.alt != null && a.alt != null ? Math.round(t.alt - a.alt) : null, su_derrota: t.trk != null ? Math.round(t.trk) : null, aviso: t.nivel || undefined}))};
  }
  if (nombre === 'relieve_ruta') {
    const P = CV().perfil?.ruta?.(); if (!P) return {error: 'No hay ruta.'};
    const tramos = [];
    for (let i = 0; i < pts.length - 1; i++) { const ti = CV().perfil.tramoInfo(i); tramos.push({tramo: i + 1, de: nombrePt(pts[i], i), a: nombrePt(pts[i + 1], i + 1), nm: r1(P.wp[i + 1] - P.wp[i]), altitud_ft: CV().ruta.legAlt?.(i), relieve_max_ft: ti?.terr != null ? Math.round(ti.terr) : null}); }
    const a = avion(), ar = a ? CV().perfil.altRuta(a.lat, a.lon, a.leg ?? 0) : null;
    return {relieve_real: P.real, tramos, ...(ar ? {delante_5nm: ar.delante.filter((_, i) => i % 3 === 0).map(([dd, t]) => ({nm: r1(dd), relieve_ft: Math.round(t)})), altitud_avion_ft: Math.round(a.alt)} : {})};
  }
  return {error: 'Herramienta desconocida'};
}

// ---------- la API ----------
let SDK = null;
async function cliente() {
  if (!SDK) SDK = (await import('./lib/anthropic/sdk.js')).default;
  // la clave es del usuario y se queda en su dispositivo; la API admite llamadas directas desde el navegador
  return new SDK({apiKey: ls(K.clave), dangerouslyAllowBrowser: true, maxRetries: 2});
}
let gasto = +ls(K.gasto) || 0;
function cuenta(u, m) {
  const c = MODELOS[m] || MODELOS['claude-opus-5-5'];
  gasto += ((u.input_tokens || 0) * c.in + (u.cache_creation_input_tokens || 0) * c.in * 1.25 + (u.cache_read_input_tokens || 0) * c.cr + (u.output_tokens || 0) * c.out) / 1e6;
  localStorage.setItem(K.gasto, gasto.toFixed(4)); pintaGasto();
}
// un turno completo (con las llamadas a herramientas que haga falta); onTexto recibe el texto según llega
// system y tools: los del ángel por defecto; la radio (radioia.js) usa sus propias instrucciones y ninguna herramienta
let sinRespaldo = false;
async function turno(msgs, {effort = 'medium', onTexto, onHerr, maxVueltas = 6, system = SISTEMA, tools = TOOLS, ejecuta = herramienta} = {}) {
  if (iaModo() === 'no') throw new Error('IA apagada');
  const c = await cliente(), m = modelo();
  let jsonErr = 0;
  for (let v = 0; v < maxVueltas; v++) {
    const req = {model: m, max_tokens: 16000, system: [{type: 'text', text: system, cache_control: {type: 'ephemeral'}}], ...(tools?.length ? {tools} : {}), messages: msgs,
      cache_control: {type: 'ephemeral'}, output_config: {effort}};
    // Opus y Sonnet: si el modelo declina por sus filtros de seguridad, la API repite la petición en otro modelo
    // (si con eso Anthropic responde 403, se repite sin ese respaldo, y ya no se pide más en esta sesión)
    const conRespaldo = m !== 'claude-haiku-5-5' && !sinRespaldo;
    if (conRespaldo) Object.assign(req, {betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'});
    const st = enCurso = c.beta.messages.stream(req);
    if (onTexto) st.on('text', onTexto);
    let msg;
    try { msg = await st.finalMessage(); jsonErr = 0; }
    catch (e) {
      if (conRespaldo && e instanceof SDK.PermissionDeniedError) { sinRespaldo = true; v--; continue; }
      if (e instanceof SDK.APIError || jsonErr++ >= 2) throw e; continue;
    }
    cuenta(msg.usage || {}, m);
    if (msg.stop_reason === 'refusal') return {texto: textoDe(msg) || 'No puedo ayudar con eso.', fin: 'refusal'};
    if (msg.stop_reason === 'pause_turn') { msgs.push({role: 'assistant', content: msg.content}); continue; }
    const usos = msg.content.filter(b => b.type === 'tool_use');
    msgs.push({role: 'assistant', content: msg.content});
    // sin herramientas que ejecutar (o cortado por max_tokens: nunca se ejecuta una llamada a medias) se acaba el turno
    if (msg.stop_reason !== 'tool_use' || !usos.length) return {texto: textoDe(msg), fin: msg.stop_reason};
    const res = [];
    for (const u of usos) {
      onHerr?.(u.name);
      let out, err = false;
      if (!valida(u.name, u.input)) { out = {INVALID_JSON: JSON.stringify(u.input)}; err = true; }
      else try { out = await ejecuta(u.name, u.input); } catch (e) { out = {error: String(e?.message || e)}; err = true; }
      res.push({type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out), ...(err ? {is_error: true} : {})});
    }
    msgs.push({role: 'user', content: res});
  }
  return {texto: '', fin: 'vueltas'};
}
const textoDe = m => m.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
function errorTxt(e) {
  if (iaModo() === 'no') return 'La IA está apagada. Enciéndela arriba, en «IA».';
  if (!SDK) return 'No se pudo cargar la librería de Claude (¿sin conexión?).';
  if (e instanceof SDK.AuthenticationError) return 'La clave de la API no es válida. Revísala en ⚙ Ajustes.';
  // el motivo exacto lo da Anthropic (permiso del espacio de trabajo, región, verificación…): se enseña tal cual
  const det = String(e?.error?.error?.message || e?.message || '').replace(/^\d{3}\s*/, '').slice(0, 300);
  if (e instanceof SDK.PermissionDeniedError) return `Anthropic ha rechazado la petición (error 403, permiso). Motivo que da Anthropic: «${det}». Prueba otro modelo en ⚙ Ajustes o revisa tu cuenta en console.anthropic.com.`;
  if (e instanceof SDK.NotFoundError) return `Tu cuenta no tiene acceso a este modelo (error 404): «${det}». Prueba otro en ⚙ Ajustes.`;
  if (e?.status === 402) return `Problema de facturación en tu cuenta de Anthropic (error 402): «${det}». Revisa el saldo en console.anthropic.com.`;
  if (e instanceof SDK.RateLimitError) return 'Límite de uso de tu cuenta de Anthropic alcanzado: espera un poco.';
  if (e instanceof SDK.BadRequestError) return `La API rechazó la petición: ${e.message}`;
  if (e instanceof SDK.APIConnectionError) return 'Sin conexión con Anthropic. En vuelo, sin cobertura no hay ángel: las alarmas de la app siguen funcionando.';
  if (e instanceof SDK.APIError) return `Error de la API (${e.status ?? '?'}): ${e.message}`;
  return `Error: ${e?.message || e}`;
}

// ---------- conversación ----------
let conv = [], ocupado = false, convModo = null;
const MAXCONV = 40;
async function pregunta(txt, porVoz = false) {
  if (ocupado || !txt.trim()) return;
  if (!listo()) return ajustes(true);
  const m = modo();
  if (convModo && convModo !== m) { conv = []; nota(`Nueva conversación: modo ${NOMBRE_MODO[m]}.`); }
  if (conv.length > MAXCONV) { conv = []; nota('Conversación larga: empiezo una nueva para no gastar de más.'); }
  convModo = m;
  ocupado = true; ui();
  burbuja('yo', txt);
  const b = burbuja('ia', '…');
  let acc = '';
  const n0 = conv.length;
  try {
    const sit = await situacion();
    conv.push({role: 'user', content: [{type: 'text', text: `<situacion>${JSON.stringify(sit)}</situacion>`}, {type: 'text', text: txt}]});
    const r = await turno(conv, {effort: m === 'vuelo' ? 'low' : 'medium',
      onTexto: d => { acc += d; pinta(b, acc); }, onHerr: n => { if (!acc) b.querySelector('.agt').textContent = `Consultando ${HERR[n] || n}…`; }});
    pinta(b, r.texto || acc || '(sin respuesta)');
    // en vuelo, en el simulador o si se lo preguntaste hablando, contesta también en voz alta, se vea o no su ventana
    if (vozOn() && (m !== 'tierra' || porVoz)) CV().decir?.(paraVoz(r.texto || acc));
  } catch (e) { pinta(b, errorTxt(e)); b.classList.add('aerr'); conv.length = n0; }
  ocupado = false; ui();
}
const HERR = {meteo: 'la meteo', aerodromo: 'el aeródromo', espacios_aereos: 'los espacios aéreos', notam: 'los NOTAM', alternativos: 'los alternativos', trafico: 'el tráfico', relieve_ruta: 'el relieve'};
const NOMBRE_MODO = {tierra: 'en tierra (preparar el vuelo)', vuelo: 'en vuelo', escuela: 'escuela (simulador)'};
const paraVoz = t => String(t || '').replace(/[*_#`>]/g, '').replace(/([.!?…:;,])?\s*\n+\s*/g, (_, p) => (p || '.') + ' ').slice(0, 1200).replace(/^([\s\S]{1100,}[.!?…])\s[^.!?…]*$/, '$1');   // (entero; si es larguísimo, hasta el final de una frase)

// ---------- vigilancia en vuelo y en el simulador ----------
let ultRev = 0, ultEvento = 0, ultAvisos = [], revisando = false, espAnt = '', legAnt = null;
async function revisa(motivo) {
  if (revisando || ocupado || !listo() || !vigila()) return;
  const m = modo(); if (m === 'tierra') return;
  revisando = true; ultRev = Date.now(); estado(`Revisando (${motivo})…`);
  try {
    const sit = await situacion();
    const msgs = [{role: 'user', content: [{type: 'text', text: `<situacion>${JSON.stringify(sit)}</situacion>`},
      {type: 'text', text: `REVISIÓN AUTOMÁTICA. Motivo: ${motivo}.${ultAvisos.length ? ` Avisos que ya diste: ${ultAvisos.slice(-4).join(' | ')}` : ''}`}]}];
    const r = await turno(msgs, {effort: 'low', maxVueltas: 4});
    const t = (r.texto || '').trim();
    if (t && !/^SIN NOVEDAD/i.test(t)) {
      ultAvisos.push(t.slice(0, 160));
      // el aviso no abre ni mueve ninguna ventana: se apunta en la conversación y se oye; si la ventana del ángel no está a
      // la vista, sale además un cartel corto y el botón 👼 lleva la cuenta de los avisos sin leer
      if (!el) { crea(); el.hidden = true; }
      const b = burbuja('ia', ''); pinta(b, t); b.classList.add(/^ATENCI/i.test(t) ? 'aurg' : 'aaviso');
      if (vozOn()) CV().decir?.(paraVoz(t));
      if (!aLaVista()) { sinLeer++; pintaBtn(); CV().toast(`👼 ${paraVoz(t).slice(0, 140)}`, 6000); }
      estado('');
    } else estado(`Sin novedad · ${new Date().toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})}`);
  } catch (e) { estado(errorTxt(e)); }
  revisando = false;
}
// cada 20 s mira si hay un motivo para revisar: el tiempo (5 min) o un cambio (espacio aéreo, tramo, terreno)
setInterval(() => {
  if (!listo() || !vigila() || modo() === 'tierra' || CV().aipilot?.on) return;      // (con el AI-Pilot al mando ya mira él: no se paga dos veces)
  // sin gastar cuando no merece la pena: en pausa, con el tiempo acelerado o dando vueltas al circuito, no revisa por su cuenta
  if (modo() === 'escuela' && (CV().simPausado?.() || (CV().simX?.x || 1) > 2 || CV().simTomas?.())) return;
  const a = avion(); if (!a || !(a.gs > 25)) return;
  sube20 = altAnt != null && a.alt != null && a.alt - altAnt > 30; altAnt = a.alt;
  // rodando, despegando o en la final (a menos de 500 ft sobre el campo), cabina en silencio: la revisión, cuando pase, salvo un monte delante
  const fc = CV().faseCampo?.(a, a.alt);
  if (fc && fc.agl < 500 && !CV().perfil?.terrenoAviso?.(a, a.alt, a.leg ?? 0, subiendo(a))) return;
  const h = (CV().espacios?.hits?.(a.lat, a.lon, grupos()) || []).filter(it => (it.lof ?? 0) <= (a.alt ?? 0) + 500).map(it => it.n).sort().join('|');
  let motivo = null;
  if (espAnt && h !== espAnt) { const nuevos = h.split('|').filter(n => n && !espAnt.split('|').includes(n)); if (nuevos.length) motivo = `entras en ${nuevos.join(', ')}`; }
  espAnt = h;
  if (a.leg != null && legAnt != null && a.leg !== legAnt) motivo = motivo || `nuevo tramo (${a.leg + 1})`;
  legAnt = a.leg ?? legAnt;
  const ar = (CV().ruta?.pts || []).length > 1 ? CV().perfil?.altRuta?.(a.lat, a.lon, a.leg ?? 0) : null;
  const te = ar && CV().perfil.terrenoAviso(a, a.alt, a.leg ?? 0, subiendo(a));
  if (te) motivo = motivo || (te.margen < 0 ? `relieve ${-te.margen} ft por encima de ti en las próximas 5 NM` : `relieve a ${te.margen} ft por debajo en las próximas 5 NM`);
  if (motivo && Date.now() - ultEvento > 60e3) { ultEvento = Date.now(); return revisa(motivo); }
  if (modo() === 'vuelo' && Date.now() - ultRev > 5 * 60e3) revisa('revisión periódica (cada 5 min)');
}, 20e3);

// ---------- interfaz ----------
let el = null, btn = null, sinLeer = 0;
const aLaVista = () => !!el && !el.hidden && !el.classList.contains('min') && !el.classList.contains('oculto');
const pintaBtn = () => { if (btn) btn.textContent = `👼 Ángel${sinLeer ? ` (${sinLeer})` : ''}`; };
const listo = () => !!ls(K.clave) && ls(K.ok) === '1';
function crea() {
  el = document.createElement('div');
  el.className = 'tpanel angelpanel';
  el.innerHTML = `<div class="thead"><b class="ttl">👼 Ángel de la guarda</b><span class="amodo"></span><span class="tsum"></span>
      <button type="button" class="agrande" aria-pressed="false" aria-label="Conversación en grande" title="Ver la conversación en grande">⛶</button><button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en ☰ Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody"><div class="iamf" role="group" aria-label="Uso de la IA"><b>IA</b>${Object.entries(IAM).map(([k, t]) => `<button type="button" data-iam="${k}">${t}</button>`).join('')}</div><details class="acfg"><summary>⚙ Ajustes (clave de la API, modelo, voz…)</summary><div class="acfgb"></div></details>
      <div class="alog" aria-live="polite"></div>
      <div class="algrip nodrag" role="separator" aria-label="Alto de la conversación" title="Arrastra para agrandar o achicar la conversación (doble toque: el tamaño de siempre)"></div>
      <p class="aest"></p>
      <form class="aform"><textarea class="ain" rows="2" placeholder="Pregúntale lo que quieras: «¿cómo está la meteo en destino?», «¿con quién hablo para cruzar el CTR?»…"></textarea>
        <div class="abtns"><button type="button" class="btn small ghost anueva" title="Empezar una conversación nueva">Nueva</button><button type="button" class="amic" title="Hablar (dictado)" hidden>🎤</button><button type="submit" class="btn small aenv">Enviar</button></div></form>
      <div class="arapid"></div>
      <p class="tnote">Ayuda con IA (Claude, de Anthropic): puede equivocarse y no sustituye a las fuentes oficiales, a las alarmas de la app ni a tu criterio. Tú decides.</p></div>`;
  el.querySelector('.iamf').addEventListener('click', e => { const b = e.target.closest('[data-iam]'); if (b) ponIA(b.dataset.iam); }); setTimeout(marcaIA, 0);
  sitio();
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const min = el.querySelector('.tmin');
  el.querySelector('.agrande').onclick = () => grande(!el.classList.contains('full'));
  const setMin = mm => { if (mm && el.classList.contains('full')) grande(false); el.classList.toggle('min', mm); min.textContent = mm ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !mm); localStorage.setItem(K.min, mm ? '1' : ''); if (!mm) { sinLeer = 0; pintaBtn(); setTimeout(scroll, 0); } };
  min.onclick = () => setMin(!el.classList.contains('min'));
  el._setMin = setMin;
  tirador();
  const ta = el.querySelector('.ain');
  el.querySelector('.aform').onsubmit = e => { e.preventDefault(); const t = ta.value; ta.value = ''; pregunta(t); };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.querySelector('.aform').requestSubmit(); } });
  el.querySelector('.arapid').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) pregunta(b.dataset.q); });
  el.querySelector('.anueva').onclick = () => { conv = []; el.querySelector('.alog').innerHTML = ''; nota('Conversación nueva.'); };
  cfgSeguro();
  try { dictado(); } catch (e) { console.warn('dictado', e); }   // (si el dictado falla, que no se lleve por delante el resto)
  if (!el.querySelector('.alog').children.length) nota('Hola. Soy tu ángel de la guarda: pregúntame lo que necesites. En vuelo vigilo la ruta y te aviso si veo algo.');
}
// el tirador de la conversación: arrastrándolo cambia su alto (y el de la ventana con ella), hasta donde quepa en el mapa.
// En el móvil la hoja está pegada abajo y crece hacia arriba, así que el tirador va encima de la conversación. Se recuerda
const ALTOK = 'pistalibre-angel-alto';
// que el tirador y la casilla para escribir queden siempre a la vista: si no cabe todo, primero se quitan las preguntas
// rápidas y la nota del pie, y si aun así no cabe, la conversación se encoge lo justo
function cabe() {
  const log = el?.querySelector('.alog'); if (!log || !aLaVista() || el.classList.contains('redim') || el.classList.contains('full')) return;
  const tb = el.querySelector('.tbody'), sobra = () => Math.max(el.getBoundingClientRect().bottom - CV().map.getContainer().getBoundingClientRect().bottom + 6, tb.scrollHeight - tb.clientHeight);
  el.classList.remove('justo'); if (sobra() > 1) el.classList.add('justo');
  const s = sobra(); if (s > 1 && log.classList.contains('alto')) log.style.height = `${Math.max(80, log.offsetHeight - s)}px`;
}
// ⛶: la conversación en grande, a toda la altura de la pantalla, para leer textos largos
function grande(v) {
  el.classList.toggle('full', v);
  const b = el.querySelector('.agrande'); b.setAttribute('aria-pressed', String(v)); b.title = v ? 'Volver al tamaño normal' : 'Ver la conversación en grande';
  if (v && el.classList.contains('min')) el._setMin(false);
  if (v) alFrente(true); else cabe();
  setTimeout(scroll, 0);
}
function tirador() {
  const g = el.querySelector('.algrip'), log = el.querySelector('.alog'), pon = h => { log.style.height = h ? `${h}px` : ''; log.classList.toggle('alto', !!h); };
  const h0 = +localStorage.getItem(ALTOK); if (h0) pon(Math.min(h0, Math.round(innerHeight * 0.7)));
  let tap = 0;
  g.addEventListener('pointerdown', e => {
    if (e.button > 0) return; e.preventDefault(); e.stopPropagation();
    const now = Date.now();
    if (now - tap < 350 && !el.classList.contains('redim')) { tap = 0; localStorage.removeItem(ALTOK); return pon(0); }
    tap = now;
    const mov = innerWidth < 700, y0 = e.clientY, a = log.offsetHeight, w = el.offsetHeight, abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
    g.setPointerCapture(e.pointerId); g.classList.add('activo');
    const mv = ev => {
      const d = Math.max(80 - a, (ev.clientY - y0) * (mov ? -1 : 1)); if (Math.abs(ev.clientY - y0) < 3) return;
      if (el.classList.contains('redim')) el.style.height = `${Math.round(w + d)}px`;   // con tamaño puesto desde una esquina, la conversación llena la ventana
      else { pon(Math.round(a + d)); cabe(); }
      if (abajo) scroll();
    };
    const fin = () => {
      g.classList.remove('activo'); for (const k of ['pointermove', 'pointerup', 'pointercancel']) g.removeEventListener(k, k === 'pointermove' ? mv : fin);
      if (el.classList.contains('redim')) localStorage.setItem('pistalibre-tam-angelpanel', JSON.stringify({w: el.offsetWidth, h: el.offsetHeight}));
      else if (log.classList.contains('alto')) localStorage.setItem(ALTOK, log.offsetHeight);
    };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', fin); g.addEventListener('pointercancel', fin);
  });
}
// en pantalla ancha va en la columna de la derecha, con las barras del GPS y del simulador (sin taparlas); en el móvil,
// como una hoja abajo, a todo el ancho
function sitio() {
  if (!el) return;
  const m = CV().map.getContainer();
  if (innerWidth < 700) { if (el.parentNode !== m) { m.append(el); el.style.translate = ''; } CV().registraV?.(el); }   // (en el móvil no se mueve, pero sale en «🗔 Ventanas»)
  else if (el.parentNode !== CV().dockEl) CV().dock(el, 4);
}
addEventListener('resize', () => { sitio(); setTimeout(cabe, 60); });
const RAPIDAS = {
  tierra: ['Hazme el briefing de la ruta', '¿Cómo está la meteo en salida y destino?', '¿Qué espacios aéreos cruzo y con quién hablo?', '¿Qué NOTAM me afectan?'],
  vuelo: ['¿Algo que deba saber ahora?', '¿Alternativo más cercano?', '¿Con quién hablo aquí?', '¿Meteo en destino?'],
  escuela: ['Propónme un ejercicio', '¿Qué estoy haciendo mal?', 'Explícame el instrumento que más me cueste', 'Hazme preguntas de examen']};
function ui() {
  if (!el) return;
  const m = modo();
  el.querySelector('.amodo').textContent = {tierra: 'EN TIERRA', vuelo: 'EN VUELO', escuela: 'ESCUELA'}[m];
  el.querySelector('.amodo').className = `amodo m-${m}`;
  el.querySelector('.aenv').disabled = ocupado; el.querySelector('.aenv').textContent = ocupado ? '…' : 'Enviar';
  const r = el.querySelector('.arapid'), sig = m + ocupado;
  if (r.dataset.sig !== sig) { r.dataset.sig = sig; r.innerHTML = RAPIDAS[m].map(q => `<button type="button" class="chip" data-q="${esc(q)}" ${ocupado ? 'disabled' : ''}>${esc(q)}</button>`).join(''); }
}
setInterval(() => { ui(); if (sinLeer && aLaVista()) { sinLeer = 0; pintaBtn(); } }, 5000);
function burbuja(quien, txt) {
  const log = el.querySelector('.alog');
  const b = Object.assign(document.createElement('div'), {className: `abur a-${quien}`});
  b.innerHTML = `<div class="agt"></div>`;
  log.append(b); pinta(b, txt);
  return b;
}
function nota(t) { if (!el) return; const p = Object.assign(document.createElement('p'), {className: 'anota'}); p.textContent = t; el.querySelector('.alog').append(p); scroll(); }
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-•]\s+/gm, '• ').replace(/\n/g, '<br>');
function pinta(b, t) { b.querySelector('.agt').innerHTML = md(t); scroll(); }
function scroll() { const l = el?.querySelector('.alog'); if (l) l.scrollTop = l.scrollHeight; }
function estado(t) { if (el) el.querySelector('.aest').textContent = t; }
function pintaGasto() { const g = el?.querySelector('.agasto'); if (g) g.textContent = `Gasto aproximado acumulado en este dispositivo: ${gasto < 0.01 ? '< 0,01' : gasto.toFixed(2).replace('.', ',')} $ (tu cuenta de Anthropic tiene el dato exacto).`; }
// dictado por voz: el reconocedor del teléfono en la APK o el del navegador (radio.js)
function dictado() {
  const b = el.querySelector('.amic');
  b.hidden = false;   // siempre a la vista: si el dictado no se puede usar aquí, al tocarlo se explica por qué
  b.onclick = () => {
    if (b.classList.contains('on')) return;
    if (!CV().oido?.hay?.()) return nota('🎤 Este navegador no tiene dictado por voz. Usa Chrome (en el PC o en el teléfono) o la app para Android.');
    b.classList.add('on');
    estado('🎤 Te escucho…');
    CV().oido('es-ES', 'Pregúntale al ángel').then(t => { b.classList.remove('on'); estado(''); if (t) pregunta(t, true); else nota('No se oyó nada. Vuelve a tocar 🎤 y habla.'); })
      .catch(e => { b.classList.remove('on'); estado(''); const m = String(e?.message || e || ''); if (!/cancel/i.test(m)) nota(`🎤 ${m || 'El dictado no funcionó.'}`); });
  };
}
// desde la barra del simulador: escucha, pregunta y contesta en voz, sin abrir la ventana (la respuesta sale además en un cartel)
const marcaBtn = on => { for (const b of document.querySelectorAll('.simwin [data-w="angel"]')) b.setAttribute('aria-pressed', String(on)); };
let oyendoCab = false;
async function habla() {
  if (iaModo() === 'no') { CV().toast('La IA está apagada. La enciendes aquí, en «IA».', 4000); return abre(); }
  if (!listo()) return abre();
  if (!CV().oido?.hay?.()) return abre();                 // sin dictado: su ventana, para escribirle
  if (oyendoCab || ocupado) return;
  if (!el) { crea(); el.hidden = true; }
  oyendoCab = true; marcaBtn(true); CV().voz?.escucha(true); CV().toast('👼 Te escucho…', 4000);
  let t = ''; try { t = await CV().oido('es-ES', 'Pregúntale al ángel'); } catch (e) { const m = String(e?.message || e || ''); if (!/cancel/i.test(m)) CV().toast(`👼 ${m || 'El dictado no funcionó.'}`, 4000); }
  oyendoCab = false; CV().voz?.escucha(false); if (!t) return marcaBtn(false);
  await pregunta(t, true); marcaBtn(false);
  const u = [...el.querySelectorAll('.alog .a-ia')].at(-1)?.innerText?.trim();
  if (u && !aLaVista()) CV().toast(`👼 ${u.slice(0, 260)}${u.length > 260 ? '…' : ''}`, 9000);
}
// rellenar ⚙ Ajustes sin que un fallo deje el recuadro vacío: si algo falla, se ve el error (para poder arreglarlo)
function cfgSeguro() {
  try { cfg(); } catch (e) {
    const c = el.querySelector('.acfgb');
    c.innerHTML = `<p class="aerr">No se pudieron mostrar los ajustes (${esc(String(e?.message || e))}). Escribe aquí tu clave:</p><input type="password" class="akey" autocomplete="off" spellcheck="false" placeholder="sk-ant-…">`;
    c.querySelector('.akey').addEventListener('change', ev => { const v = ev.target.value.trim(); if (v) { localStorage.setItem(K.clave, v); ev.target.value = '••••••••'; if (ls(K.ok) !== '1') consentimiento(); else nota('Clave guardada.'); } });
  }
}
function cfg() {
  const c = el.querySelector('.acfgb');
  c.innerHTML = `<label>Clave de la API de Anthropic (se guarda solo en este dispositivo) <input type="password" class="akey" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${ls(K.clave) ? '••••••••' : ''}"></label>
    <small>Consíguela en console.anthropic.com (API keys). Pagas tú el uso, directamente a Anthropic.</small>
    <button type="button" class="btn small ghost aborra">Borrar la clave</button>
    <label>Modelo <select class="amod">${Object.entries(MODELOS).map(([k, v]) => `<option value="${k}" ${k === modelo() ? 'selected' : ''}>${esc(v.n)} · ${String(v.in).replace('.', ',')} $ / ${String(v.out).replace('.', ',')} $ por millón de tokens</option>`).join('')}</select></label>
    <label class="achk"><input type="checkbox" class="avig" ${vigila() ? 'checked' : ''}> Vigilar en vuelo y en el simulador (en vuelo real, cada 5 min; y siempre al entrar en espacios aéreos, cambiar de tramo o acercarte al relieve)</label>
    <label class="achk"><input type="checkbox" class="avoz" ${vozOn() ? 'checked' : ''}> Avisos por voz</label> <button type="button" class="btn small ghost avoces">🗣 Voces…</button>
    <p class="agasto"></p>
    <button type="button" class="btn small ghost aprivi">Qué datos se envían</button>`;
  pintaGasto();
  c.querySelector('.akey').addEventListener('change', e => { const v = e.target.value.trim(); if (v && !/^•+$/.test(v)) { localStorage.setItem(K.clave, v); e.target.value = '••••••••'; if (ls(K.ok) !== '1') consentimiento(); else nota('Clave guardada.'); } });
  c.querySelector('.aborra').onclick = () => { localStorage.removeItem(K.clave); c.querySelector('.akey').value = ''; nota('Clave borrada de este dispositivo.'); };
  c.querySelector('.amod').onchange = e => { localStorage.setItem(K.modelo, e.target.value); conv = []; nota(`Modelo: ${MODELOS[e.target.value].n}. Conversación nueva.`); };
  c.querySelector('.avig').onchange = e => ponIA(e.target.checked ? 'todo' : 'pregunto');
  c.querySelector('.avoces').onclick = () => CV().voz?.ajustes();
  c.querySelector('.avoz').onchange = e => localStorage.setItem(K.voz, e.target.checked ? '1' : '0');
  c.querySelector('.aprivi').onclick = () => consentimiento(true);
}
// abrir ⚙ Ajustes y llevarlos a la vista (en el teléfono quedaban por debajo del borde de la ventana y parecía que no
// se abrían); sin clave, el cursor en su casilla
function verAjustes() {
  const d = el.querySelector('.acfg'); d.open = true;
  setTimeout(() => { d.scrollIntoView({block: 'start', behavior: 'smooth'}); if (!ls(K.clave)) d.querySelector('.akey')?.focus({preventScroll: true}); }, 60);
}
function ajustes(falta) {
  abre(); verAjustes();
  if (falta) nota(!ls(K.clave) ? 'Para empezar, escribe tu clave de la API de Anthropic en ⚙ Ajustes.' : 'Antes, acepta el aviso de qué datos se envían.');
  if (ls(K.clave) && ls(K.ok) !== '1') consentimiento();
}
let dlg = null;
function consentimiento(soloVer) {
  dlg = dlg || Object.assign(document.createElement('dialog'), {className: 'expdlg angeldlg'});
  if (!dlg.isConnected) document.body.append(dlg);
  dlg.innerHTML = `<h3>👼 Antes de usar el ángel de la guarda</h3>
    <p>Para ayudarte, cada vez que le preguntas (y en las revisiones automáticas en vuelo) la app envía a <b>Anthropic</b>, la empresa de Claude, con <b>tu clave</b> y a cargo de <b>tu cuenta</b>:</p>
    <ul><li>tu <b>posición, altitud, velocidad y rumbo</b> (GPS o simulador), la hora y el modo;</li><li>tu <b>ruta</b> y sus altitudes;</li>
      <li>los datos que consulte de la app: <b>meteo, NOTAM, espacios aéreos, aeródromos, relieve, alternativos y tráfico cercano</b>;</li><li>y lo que tú le escribas o le digas.</li></ul>
    <p>Anthropic trata esos datos según sus condiciones de uso de la API y su política de privacidad. Pista Libre no los guarda ni los ve: van directamente de tu dispositivo a Anthropic. La clave se queda solo en este dispositivo.</p>
    <p><b>Es una ayuda, no un instrumento certificado.</b> Puede equivocarse o no tener cobertura. No sustituye a las fuentes oficiales (AIP, NOTAM, ATC, AEMET), a las alarmas de la app ni a tu criterio: <b>el piloto al mando eres tú</b>.</p>
    <p>El uso se cobra en tu cuenta de Anthropic según el modelo (ver ⚙ Ajustes). En vuelo, con la vigilancia activada, son unas 12 consultas por hora o más si hay cambios.</p>
    <form method="dialog" class="adlgb">${soloVer ? '<button class="btn small">Cerrar</button>' : '<button value="no" class="btn small ghost">Ahora no</button><button value="si" class="btn small">Acepto</button>'}</form>`;
  dlg.onclose = () => { if (dlg.returnValue === 'si') { localStorage.setItem(K.ok, '1'); nota('¡Listo! Ya puedes preguntarme.'); } };
  dlg.returnValue = '';
  if (!dlg.open) dlg.showModal();
}
// al abrirlo tú, sale por delante del simulador (en el PC); al tocar el simulador, vuelve a quedar detrás
const alFrente = v => { const c = CV().dockEl.parentElement; if (c) c.style.zIndex = v ? '1010' : ''; };
CV().map.getContainer().addEventListener('pointerdown', e => { if (e.target.closest?.('.simwin, .mandowin')) alFrente(false); else if (el && el.contains(e.target)) alFrente(true); }, true);
function abre() {
  if (!el) crea();
  if (!el.querySelector('.acfgb .akey')) cfgSeguro();   // (por si la primera vez no se llegó a rellenar)
  el.hidden = false; el.classList.remove('oculto'); el._setMin(false); ui(); alFrente(true); CV().soloPanel?.(el); setTimeout(cabe, 60);
  if (innerWidth < 700) CV().simPliega?.(true);
  if (!ls(K.clave)) { verAjustes(); nota('Para empezar, escribe tu clave de la API de Anthropic aquí abajo, en ⚙ Ajustes.'); }
  const d = el.querySelector('.acfg');
  if (!d._vista) { d._vista = true; d.addEventListener('toggle', () => { if (d.open) setTimeout(() => d.scrollIntoView({block: 'start', behavior: 'smooth'}), 30); }); }
}
const Btn = L.Control.extend({options: {position: 'topleft'}, onAdd() {
  btn = L.DomUtil.create('button', 'mapbtn angelbtn');
  btn.type = 'button'; btn.textContent = '👼 Ángel'; btn.title = 'El ángel de la guarda: copiloto con IA (Claude) que vela por ti';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = () => { if (aLaVista()) el._setMin(true); else abre(); };
  // al lado, apagar o encender la IA de un toque (apagada no gasta tokens)
  const w = L.DomUtil.create('div', 'angelctl'), i = Object.assign(document.createElement('button'), {type: 'button', className: 'mapbtn iabtn', title: 'Apagar o encender la IA (el ángel y la radio). Apagada, no gasta tokens'});
  L.DomEvent.disableClickPropagation(w); i.onclick = alternaIA; w.append(btn, i);
  return w;
}});
new Btn().addTo(CV().map);
setTimeout(marcaIA, 0);
// para la radio con IA: una llamada con instrucciones propias (sin herramientas), con la clave y el modelo del ángel
const llama = (msgs, o = {}) => turno(msgs, {tools: [], maxVueltas: 3, ...o});
CV().angel = {alternaIA, IAM, get ia() { return iaModo(); }, ponIA, marcaIA, habla, abre, pregunta, revisa, situacion, herramienta, llama, errorTxt, ajustes, TOOLS, aborta() { try { enCurso?.abort(); } catch { /* */ } }, get listo() { return listo(); }, get modo() { return modo(); }};
}
