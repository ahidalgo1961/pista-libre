// La caja negra de la app: todo lo que va pasando en ella, para reconstruir después un vuelo, una simulación o cualquier cosa que se haya hecho, y para encontrar fallos.
// (La del avión es otra: caja.js. Con cada vuelo se queda con lo que se apuntó aquí durante ese rato.)
// Se carga antes que nada, para no perderse el arranque.
// - Apunta solo: errores (con su sitio en el código), avisos de consola, archivos que no cargan, peticiones de red (sitio, resultado y lo que tardan), cada botón que se
//   toca, los toques en el mapa y en las vistas, las teclas de atajo, cada mensaje que sale en pantalla, los cambios de modo, ventana y ruta, el estado del vuelo cada 15 s, los parones y si la app se cerró de golpe.
// - Desde el código: window.Registro.log('tema', 'texto', nivel) con nivel 0 (normal), 1 (aviso) o 2 (error). También CV().log.
// - Se guarda en este aparato (IndexedDB), hasta DIAS días o MAX líneas, y no sale de él si no se comparte. Una nota de fallo del asistente lleva las últimas líneas. Si la app se cerró de golpe con la pantalla a la vista, al arrancar
//   la siguiente vez el buzón manda solo lo de ese rato (buzon.js, cierre()).
// - NUNCA guarda claves, lo que se escribe en una casilla de texto, las conversaciones ni lo que va detrás del «?» de una dirección.
{
const MAX = 60000, DIAS = 30, VIVA = 'pistalibre-reg-viva', KSEG = 'pistalibre-golpes-seguidos', SES = Date.now().toString(36), NIV = ['', '⚠', '✖'];
const CV = () => window.CV || {};
const limpia = t => String(t).replace(/(sk-[a-z]+-|gh[pousr]_|github_pat_|AIza)[\w-]+/gi, '$1•••').replace(/(bearer|(?<!unexpected )token|clave|api[-_ ]?key|password|contraseña|secret)(["':=\s]+)[^\s"',;&]{6,}/gi, '$1$2•••').replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '•@•').replace(/\s*\n\s*/g, ' ⏎ ');
// ---------- guardar ----------
const RAM = [], cola = []; let base = null, sinBase = false, tFlush = 0, puestas = 0;
const pide = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const abreBase = () => base ||= new Promise((ok, ko) => { const r = indexedDB.open('pistalibre-registro', 1); r.onupgradeneeded = () => r.result.createObjectStore('lineas', {autoIncrement: true}); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function vuelca() {
  clearTimeout(tFlush); tFlush = 0; if (!cola.length || sinBase) return; const L = cola.splice(0);
  try { const d = await abreBase(), T = d.transaction('lineas', 'readwrite'), S = T.objectStore('lineas'); for (const x of L) S.add(x); puestas += L.length; if (puestas > 2000) { puestas = 0; poda(); } await new Promise((ok, ko) => { T.oncomplete = ok; T.onerror = T.onabort = () => ko(T.error); }); }
  catch (e) { sinBase = true; RAM.push({t: Date.now(), s: SES, c: 'registro', n: 1, m: `No se puede guardar en el aparato (${e?.message || e}): el registro solo dura mientras la app esté abierta` }); }
}
async function poda() {
  try { const d = await abreBase(), S = d.transaction('lineas', 'readwrite').objectStore('lineas'), n = await pide(S.count()), viejo = Date.now() - DIAS * 864e5; let sobra = n - MAX; const c = S.openCursor(); c.onsuccess = () => { const q = c.result; if (q && (sobra-- > 0 || q.value.t < viejo)) { q.delete(); q.continue(); } }; }
  catch (e) { log('registro', `no se ha podido limpiar: ${e?.message || e}`, 1); }
}
function log(c, m, n = 0) {
  m = limpia(m).slice(0, n ? 900 : 400); const u = cola.at(-1); if (u && u.c === c && u.m === m) { u.r = (u.r || 1) + 1; return; }       // (lo mismo muchas veces seguidas: una línea con el número)
  const x = {t: Date.now(), s: SES, c, m, ...(n ? {n} : {})}; RAM.push(x); if (RAM.length > 3000) RAM.splice(0, 500); cola.push(x); if (n === 2) vuelca(); else tFlush ||= setTimeout(vuelca, 1500); for (const f of oye) try { f(x); } catch (e) { oye.delete(f); log('registro', `quien escuchaba ha fallado: ${e?.message || e}`, 1); }
}
const oye = new Set();
async function todo() { await vuelca(); if (sinBase) return [...RAM]; try { const d = await abreBase(); return await pide(d.transaction('lineas').objectStore('lineas').getAll()); } catch { return [...RAM]; } }
async function borra() { cola.length = RAM.length = 0; if (!sinBase) await pide((await abreBase()).transaction('lineas', 'readwrite').objectStore('lineas').clear()); log('registro', 'borrado'); }

// ---------- lo que se apunta solo ----------
const pila = e => (e?.stack ? String(e.stack).split('\n').filter(l => /[:@]/.test(l) && !l.includes(e.message)).slice(0, 5).map(l => l.trim().replace(/https?:\/\/[^/]+\/(?:[\w-]+\/)?/g, '').replace(/\?v=\d+/g, '')).join(' < ') : '');
const di = x => x instanceof Error ? `${x.message}${pila(x) ? ` [${pila(x)}]` : ''}` : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x)?.slice(0, 200) ?? String(x); } catch { return String(x); } })();
const malos = new Map();      // archivos que no cargan: cuántos de cada sitio (las teselas pueden ser cientos)
addEventListener('error', e => {
  const n = e.target; if (n && n !== window && (n.src || n.href)) { let h = '?'; try { h = new URL(n.src || n.href).host; } catch { /* dirección rara */ } const k = `${n.tagName.toLowerCase()} de ${h}`; malos.set(k, (malos.get(k) || 0) + 1); return; }
  if (/ResizeObserver loop/.test(e.message)) return; log('error', `${e.message} (${(e.filename || '').split('/').pop().replace(/\?.*/, '')}:${e.lineno || '?'}:${e.colno || '?'})${pila(e.error) ? ` [${pila(e.error)}]` : ''}`, 2);
}, true);
addEventListener('unhandledrejection', e => log('error', `promesa sin atender: ${di(e.reason)}`, e.reason?.name === 'AbortError' ? 0 : 2));
for (const [k, n] of [['error', 2], ['warn', 1]]) { const c0 = console[k]; console[k] = (...a) => { try { log('consola', a.map(di).join(' '), n); } catch { /* apuntar nunca rompe el aviso original */ } c0.apply(console, a); }; }
// la red: cada fallo y cada petición lenta; las que van bien, sumadas por sitio cada minuto
const bien = new Map(); const sitio = u => { try { const x = new URL(u, location.href); return x.host + (x.host === location.host ? x.pathname.replace(/^.*\//, '/') : x.pathname.length > 60 ? `${x.pathname.slice(0, 60)}…` : x.pathname); } catch { return String(u).slice(0, 60); } };
function red(u, ms, estado, fallo, met = 'GET') {
  const h = sitio(u), s = (ms / 1000).toFixed(1).replace('.', ','); if (fallo) return log('red', `${met} ${h}: ${fallo} (${s} s${navigator.onLine === false ? ', sin conexión' : ''})`, /abort/i.test(fallo) ? 0 : 1);
  if (estado >= 400 || estado === 0) return log('red', `${met} ${h}: HTTP ${estado} (${s} s)`, 1); if (ms > 5000) log('red', `${met} ${h}: bien, pero ha tardado ${s} s`, 1); const k = h.split('/')[0], b = bien.get(k) || {n: 0, ms: 0}; b.n++; b.ms += ms; bien.set(k, b);
}
{ const f0 = window.fetch; if (f0) window.fetch = function (u, o) { const t = performance.now(), dir = typeof u === 'string' ? u : u?.url || String(u), met = o?.method || u?.method || 'GET', p = f0.apply(this, arguments); if (/^http:\/\/127\.0\.0\.1:4763\d\//.test(dir)) return p;      /* (el buzón de Claude, puentemcp.js: pregunta sin parar) */ p.then(r => red(dir, performance.now() - t, r.type === 'opaque' ? 200 : r.status, null, met), e => red(dir, performance.now() - t, null, e?.name === 'AbortError' ? 'abortada' : e?.message || 'falló', met)); return p; }; }
// lo que se toca: el nombre del botón y su ventana. De lo que se escribe, solo que se ha escrito
const nombre = n => (n.getAttribute('aria-label') || n.textContent?.trim() || n.title || n.value || n.className || n.tagName).toString().replace(/\s+/g, ' ').slice(0, 60);
const donde = n => { const w = n.closest('dialog,.tpanel,.simwin,.rpanel,#detail,#panel'); if (!w) return ''; const t = (w.querySelector('h2,.ttl,.phead b')?.textContent || w.getAttribute('aria-label') || w.className.split(' ')[0] || w.id).trim().slice(0, 30); return t ? ` · en «${t}»` : ''; };
addEventListener('click', e => { const n = e.target.closest?.('button,a,summary,[role=button],[role=tab],[data-s],[data-k]'); if (n) { if (!n.matches('input,select,textarea')) log('toque', `«${nombre(n)}»${donde(n)}`); return; }
  const v = e.target.closest?.('svg,canvas'), w = v?.closest('dialog,.tpanel,.simwin,[data-g],figure'); if (w && !v.closest('.leaflet-container')) log('toque', `en la vista${donde(v)}`); }, true);
// las teclas que no son para escribir
addEventListener('keydown', e => { if (e.repeat || e.target.matches?.('input:not([type=range],[type=checkbox],[type=radio]),textarea,select,[contenteditable]') || /^(Shift|Control|Alt|Meta|Tab)/.test(e.key)) return; log('tecla', `${e.ctrlKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.key === ' ' ? 'Espacio' : e.key}`); }, true);
// el mapa: dónde se toca y a dónde se mueve (al soltar)
function sigueMapa() {
  const m = CV().map; if (!m?.on) return log('registro', 'sin mapa: no se apuntan sus toques', 1); const p = q => `${q.lat.toFixed(4)},${q.lng.toFixed(4)}`; let t = 0; const queda = () => { clearTimeout(t); t = setTimeout(() => log('mapa', `queda en ${p(m.getCenter())}, a escala ${m.getZoom().toFixed(1).replace('.', ',')}`), 900); };
  m.on('click', e => log('mapa', `toque en ${p(e.latlng)}`)); m.on('contextmenu', e => log('mapa', `toque largo en ${p(e.latlng)}`)); m.on('dragend zoomend', queda); m.on('popupopen', e => log('mapa', e.popup.getElement()?.querySelector('[data-directo]') ? 'sale: tráfico de SafeSky (no se apunta: solo se puede ver en directo)' : `sale: ${(e.popup.getElement()?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80)}`));
}
addEventListener('gamepadconnected', e => log('mando', `conectado: ${e.gamepad.id}`)); addEventListener('gamepaddisconnected', e => log('mando', `desconectado: ${e.gamepad.id}`));
document.addEventListener('fullscreenchange', () => log('app', document.fullscreenElement ? 'pantalla completa' : 'sale de pantalla completa')); matchMedia('(orientation: landscape)').addEventListener?.('change', e => log('app', `pantalla ${e.matches ? 'apaisada' : 'vertical'}, ${innerWidth}×${innerHeight}`));
addEventListener('change', e => { const n = e.target; if (!n.matches?.('input,select,textarea')) return; const ty = n.type, v = ty === 'checkbox' || ty === 'radio' ? (n.checked ? 'sí' : 'no') : n.tagName === 'SELECT' ? n.selectedOptions[0]?.textContent.trim().slice(0, 40) : ['number', 'range', 'date', 'time', 'datetime-local'].includes(ty) ? n.value : '(texto)', et = n.getAttribute('aria-label') || n.closest('label')?.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) || n.title || n.name || n.className; log('ajuste', `${String(et).slice(0, 50)}: ${v}${donde(n)}`); }, true);
// si no cabe algo en el almacén del navegador, se pierde sin decir nada: aquí sí se dice
{ const p0 = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { try { return p0.call(this, k, v); } catch (e) { log('almacén', `no se ha podido guardar «${k}» (${String(v).length} letras): ${e.message}`, 2); throw e; } }; }
addEventListener('online', () => log('app', 'vuelve la conexión')); addEventListener('offline', () => log('app', 'sin conexión', 1));
addEventListener('webglcontextlost', () => log('gráfica', 'el aparato ha quitado la gráfica a una ventana 3D', 1), true);
const late = fin => { try { localStorage.setItem(VIVA, JSON.stringify({s: SES, t: Date.now(), v: fin ? 'fin' : document.visibilityState, d: window.CV?.vista?.mapa ? 1 : 0})); } catch { /* ya queda apuntado arriba */ } };
document.addEventListener('visibilitychange', () => { log('app', document.hidden ? 'pasa a segundo plano' : 'vuelve a primer plano'); late(); vuelca(); }); addEventListener('pagehide', () => { log('app', 'se cierra'); late(true); vuelca(); }); addEventListener('pageshow', e => { if (e.persisted) { log('app', 'se recupera'); late(); } });
try { let ms = 0, n = 0; new PerformanceObserver(l => { for (const x of l.getEntries()) { if (x.duration > 1000) log('parón', `la app se ha quedado parada ${(x.duration / 1000).toFixed(1).replace('.', ',')} s`, 1); else { n++; ms += x.duration; } } }).observe({entryTypes: ['longtask']}); setInterval(() => { if (ms > 6000) log('parón', `${n} tirones que suman ${(ms / 1000).toFixed(1).replace('.', ',')} s en el último minuto`, 1); ms = n = 0; }, 6e4); } catch { /* este navegador no mide los parones */ }

// ---------- el vigía: qué ha cambiado, mirado cada segundo ----------
let antes = {}, seg = 0;
function mira() {
  const C = CV(), B = document.body, e = C.simEstado?.(), w = C.simwin, R = C.ruta, n = R?.pts?.length || 0, m = e?.panel || {};
  return {modo: B?.dataset.modo, cabina: w?.el && !w.el.hidden ? (w.real ? 'vuelo real' : 'simulador') : 'cerrada', ventana: [...document.querySelectorAll('dialog[open]')].map(d => (d.querySelector('h2,.phead b')?.textContent || d.className).trim().slice(0, 40)).join(' + ') || 'ninguna',
    ruta: n ? `${R.pts.map(p => p.icao || (p.usr ? `${p.lat.toFixed(3)},${p.lon.toFixed(3)}` : p.id)).join(' ')} · ${R.pts.slice(1).map((_, i) => R.legAlt(i)).join('/')} ft${Object.keys(R.pasos || {}).length ? ` · altura propia en ${Object.keys(R.pasos).length}` : ''}` : 'ninguna',
    'ruta activa': C.rutaActiva?.() != null ? 'sí' : 'no', ...(!e && C.gpsOn ? {'GPS': C.gpsPos && Date.now() - C.gpsPos.t < 15e3 ? 'con posición' : 'sin posición', 'sensores del avión': C.sensores?.de || 'no'} : {}), 'caja del avión': C.caja?.grabando ? 'grabando' : 'parada',
    ...(e ? {'quién vuela': e.jefe, 'en el aire': e.suelo ? 'no' : 'sí', fase: e.fase || '–', 'tramo': e.leg ?? '–', piloto: [m.ap && 'AP', m.fd && 'FD', m.lat, m.ver].filter(Boolean).join(' ') || '–', pérdida: e.perdida ? 'SÍ' : 'no', avión: e.avion} : {})};
}
const vueloTxt = e => `${e.lat.toFixed(4)},${e.lon.toFixed(4)} · ${Math.round(e.alt)} ft · ${Math.round(e.ias)} kt · ${Math.round(e.vs)} ft/min · rumbo ${Math.round(e.hdg)}° · gases ${Math.round((e.pot || 0) * 100)} %${e.w ? ` · viento ${Math.round(e.w.dir)}°/${Math.round(e.w.kt)}` : ''}`;
setInterval(() => {
  seg++; if (document.hidden) return; if (seg % 5 === 0) late();
  try { const h = mira(); for (const k of new Set([...Object.keys(antes), ...Object.keys(h)])) if (h[k] !== antes[k] && h[k] !== undefined && !(antes[k] == null && h[k] === '–')) log('estado', `${k}: ${antes[k] ?? '–'} → ${h[k]}`, k === 'pérdida' && h[k] === 'SÍ' ? 1 : 0); antes = {...antes, ...h}; if (seg % 15 === 0) { const e = CV().simEstado?.(); if (e && !e.suelo) log('vuelo', vueloTxt(e)); const g = !e && CV().vueloEstado?.(); if (g?.real) log('vuelo', `real · ${g.lat.toFixed(4)},${g.lon.toFixed(4)} · ${g.ind != null ? Math.round(g.ind) : Math.round(g.alt)} ft${g.como ? ` (${g.como})` : ' GPS'} · ${Math.round(g.gs)} kt${g.pito ? ` · IAS ${Math.round(g.ias)}` : ''} · ${Math.round(g.vs)} ft/min · derrota ${Math.round(g.trk)}°`); } }
  catch (x) { log('registro', `el vigía ha fallado: ${di(x)}`, 1); }
  if (seg % 10 === 0 && malos.size) { for (const [k, n] of malos) log('red', `no se ha${n > 1 ? 'n' : ''} cargado ${n} ${k}`, 1); malos.clear(); }
  if (seg % 60 === 0 && bien.size) { log('red', `bien en el último minuto: ${[...bien].map(([h, b]) => `${h} ×${b.n} (${Math.round(b.ms / b.n)} ms)`).join(', ')}`); bien.clear(); }
}, 1000);

// ---------- el arranque ----------
const ver = () => document.querySelector('script[src*="registro.js?v="]')?.src.match(/v=(\d+)/)?.[1] || '?';
let golpe = false, anterior = null;      // (cómo acabó la vez anterior: lo miran caja.js y buzon.js para no mandar dos veces el mismo informe)
{ let a = null, ins = null; try { a = JSON.parse(localStorage.getItem(VIVA) || 'null'); } catch { /* nada */ }
  try { ins = JSON.parse(localStorage.getItem('pistalibre-instala') || 'null'); localStorage.removeItem('pistalibre-instala'); } catch { /* sin marca: se juzga como siempre */ }
  // se pulsó «Instalar» la versión nueva y ya es otra: Android la cerró para instalarla, no es un cierre de golpe (#88, #71, #66, #64, #63)
  const actualizada = a?.v === 'visible' && ins && ins.de && ins.de !== ver() && a.t - ins.t > -5000 && a.t - ins.t < 15 * 60e3;
  log('app', `ARRANQUE v${ver()} · ${window.Capacitor?.isNativePlatform?.() ? 'APK' : matchMedia('(display-mode: standalone)').matches ? 'web instalada' : 'web'} · ${innerWidth}×${innerHeight} ×${devicePixelRatio} · ${navigator.onLine === false ? 'sin conexión' : 'con conexión'} · ${navigator.deviceMemory || '?'} GB · ${navigator.hardwareConcurrency || '?'} núcleos · ${navigator.userAgent}`);
  if (actualizada) log('app', `la vez anterior se cerró para instalar la versión nueva (de la ${ins.de} a la ${ver()}): no es un cierre de golpe`);
  else if (a?.v === 'visible') { golpe = true; log('app', `la vez anterior la app se cerró de golpe (última señal, ${new Date(a.t).toLocaleString('es-ES')})`, 1);
    // varias seguidas nada más arrancar con un vuelo real en marcha (la app vuelve a él sola, y vuelve a caerse): esta vez arranca en el Mapa y lo dice (#69)
    const corto = a.s && a.t - parseInt(a.s, 36) < 90e3, seguidos = corto ? (+localStorage.getItem(KSEG) || 0) + 1 : 0; localStorage.setItem(KSEG, String(seguidos));
    if (seguidos >= 2 && localStorage.getItem('pistalibre-gps')) { localStorage.removeItem('pistalibre-gps'); log('app', `se ha cerrado de golpe ${seguidos} veces seguidas nada más volver al vuelo: esta vez arranca en el Mapa`, 1);
      addEventListener('load', () => setTimeout(() => CV().toast?.(`La app se ha cerrado sola ${seguidos} veces seguidas nada más abrir el Vuelo. Esta vez arranca en el Mapa; para seguir volando, toca «Vuelo».`, 15000, {ojo: true}), 2500)); }
    addEventListener('load', () => setTimeout(() => salHechas.then(() => golpe && CV().buzon?.cierre?.(a.t)), 5000));      // (después de leer por qué la cerró Android: si fue para instalar la versión nueva, no se manda)
    // en la web nadie dice por qué (en la APK lo dice Android, salidas()): si tenía la vista 3D delante, lo más probable es la memoria, y se vuelve más ligera (#52)
    if (a.d && !window.Capacitor?.isNativePlatform?.()) addEventListener('load', () => setTimeout(() => CV().grafica?.cerrada?.('el navegador cerró la página con la vista 3D delante'), 3000)); }      // (y el informe sale solo: buzon.js)
  else if (a?.v === 'hidden') log('app', `la vez anterior se quedó en segundo plano (última señal, ${new Date(a.t).toLocaleString('es-ES')}, hace ${Math.round((Date.now() - a.t) / 1000)} s) y no llegó a cerrarse: la retiró Android, o se cerró la tapa o se apagó la pantalla`, 1);      // (#72: un reinicio así en vuelo lo manda caja.js)
  anterior = a; if (!golpe) localStorage.removeItem(KSEG);      // (seguidas, de golpe y nada más arrancar: una que arranca bien rompe la racha)
  late(); }
addEventListener('load', () => { log('app', `cargada en ${(performance.now() / 1000).toFixed(1).replace('.', ',')} s`); setTimeout(poda, 8000); setTimeout(sigueMapa, 0); navigator.storage?.estimate?.().then(q => log('almacén', `ocupados ${Math.round(q.usage / 1048576)} MB de ${Math.round(q.quota / 1048576)}`)).catch(x => log('almacén', `sin dato de lo ocupado: ${di(x)}`)); });

// ---------- por qué se cerró la app (solo en la APK: SalidasPlugin.java) ----------
// Android lo apunta aunque la app no pueda, y también lo de antes de actualizar. Lo que no es normal se dice en pantalla
const MOT = {fallo: 'un fallo de la app', 'fallo-nativo': 'un fallo de un componente de Android', parada: 'la app dejó de contestar', memoria: 'falta de memoria', recursos: 'gastaba demasiado', senal: 'la cerró Android', 'no-arranca': 'no pudo arrancar', dependencia: 'falló un componente de Android', permiso: 'cambio de un permiso', usuario: 'la cerraste tú o se actualizó', salida: 'salida normal'}, KSAL = 'pistalibre-salidas';
let finSal; const salHechas = new Promise(r => { finSal = r; });
const salidas = () => salidas0().finally(finSal);
async function salidas0() {
  const p = CV().nativo?.('Salidas') || (navigator.webdriver && window.__salidasPrueba ? {lee: async () => window.__salidasPrueba} : null); if (!p) return; let d; try { d = await p.lee(); } catch (e) { return log('app', `sin el motivo de los cierres: ${di(e)}`, 1); }      // (las pruebas le dan las suyas: pruebas/cierre.py)
  const ult = +localStorage.getItem(KSAL) || 0, N = (d.salidas || []).filter(x => x.t > ult).sort((a, b) => a.t - b.t), malo = x => ['fallo', 'fallo-nativo', 'parada', 'no-arranca', 'recursos', 'dependencia'].includes(x.motivo) || ['memoria', 'senal'].includes(x.motivo) && x.nivel <= 125;
  for (const x of N) log('app', `cerrada el ${new Date(x.t).toLocaleString('es-ES')}: ${MOT[x.motivo] || x.motivo}${x.nivel <= 125 ? ', con la app delante' : ''} · ${x.mb} MB · estado ${x.estado} · ${x.detalle}${x.traza ? ` · ${x.traza}` : ''}`, malo(x) ? 2 : 0);
  if (d.ciclo) { const [t, ...r] = d.ciclo.split('\n'); log('app', `la pantalla de la app se cerró el ${new Date(+t).toLocaleString('es-ES')}: ${r.join(' ')}`, /cambio|retira/.test(r.join(' ')) ? 1 : 0); }      // (MainActivity.onDestroy: por qué)
  if (d.caida) { const [t, h, ...r] = d.caida.split('\n'); log('app', `caída el ${new Date(+t).toLocaleString('es-ES')} (${h}): ${r.join('\n')}`, 2); }
  // Android dice que la cerró para instalar la versión nueva (también si se instaló sin pasar por «Instalar» de la app, o desde una versión que no lo apuntaba): no fue un cierre de golpe (#95)
  if (golpe && anterior?.v === 'visible' && N.some(x => /killDueToPackageUpdate/.test(x.detalle || '') && Math.abs(x.t - anterior.t) < 60e3)) { golpe = false; localStorage.removeItem(KSEG); log('app', 'Android dice que la cerró para instalar la versión nueva: no fue un cierre de golpe'); }
  if (N.length) localStorage.setItem(KSAL, String(N.at(-1).t)); const M = N.filter(x => malo(x) && Date.now() - x.t < 2 * 864e5), u = M.at(-1);
  if (M.some(x => x.motivo === 'memoria')) CV().grafica?.cerrada();
  if (u) window.Carteles?.avisa(`Android cerró la app ${M.length > 1 ? `${M.length} veces` : 'la última vez'}: ${MOT[u.motivo]}. Los detalles están en Menú → «Caja negra de la app».`, 12000);
}
addEventListener('load', () => setTimeout(salidas, 1500));

// ---------- en texto ----------
const hora = t => { const d = new Date(t); return `${d.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', second: '2-digit'})},${String(d.getMilliseconds()).padStart(3, '0')}`; }, dia = t => new Date(t).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric'});
const linea = x => `${hora(x.t)} ${NIV[x.n || 0] || '·'} ${x.c.padEnd(8)} ${x.m}${x.r ? ` (×${x.r})` : ''}`;
function texto(L) { let d = '', s = ''; const o = []; for (const x of L) { if (dia(x.t) !== d || x.s !== s) { d = dia(x.t); s = x.s; o.push(`\n=== ${d} · sesión ${s} ===`); } o.push(linea(x)); } return o.join('\n').trim(); }
async function informe(L, que = '') { const c = {...CV().asistente?.contexto?.(), ...(CV().apodo ? {'Apodo': CV().apodo.yo} : {})}; return `PISTA LIBRE · CAJA NEGRA DE LA APP · ${que ? `${que} · ` : ''}${new Date().toLocaleString('es-ES')} (hora del aparato)\n${Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${texto(L || await todo())}\n`; }

// ---------- la ventana (Menú → Caja negra de la app) ----------
const TEMAS = {todo: ['Todo', () => true], mal: ['Fallos y avisos', x => x.n], toque: ['Lo que hago', x => ['toque', 'ajuste', 'mapa', 'tecla', 'mando', 'mensaje', 'aviso grave'].includes(x.c)], estado: ['Estado y vuelo', x => ['estado', 'vuelo', 'app', 'ruta', 'caja', 'dynon', 'altitud'].includes(x.c)], red: ['Red', x => x.c === 'red']};
let dlg = null, tema = 'todo', busca = '', L = [], tv = null, cuando = '', vuelos = [];      // cuando: '' todo · 's:…' una vez que se abrió la app · 'v:…' un vuelo
const trozo = () => cuando.startsWith('s:') ? L.filter(x => x.s === cuando.slice(2)) : L;
// lo de un vuelo sale de la caja del avión, que lo guarda con él: aquí caduca a los DIAS días
const traeL = async () => cuando.startsWith('v:') ? await CV().caja.app(cuando.slice(2)) || [] : todo();
async function pintaCuando() {
  const T = await todo(), S = new Map(); for (const x of T) { const q = S.get(x.s) || {t: x.t, n: 0, v: ''}; q.n++; if (!q.v && /^ARRANQUE v\d/.test(x.m)) q.v = ` · v${(+x.m.match(/v(\d+)/)[1] / 1000 | 0)}.${+x.m.match(/v(\d+)/)[1] % 1000}`; S.set(x.s, q); }
  try { vuelos = (await CV().caja.lista()).filter(v => v.fin && !v.viejo); } catch (e) { vuelos = []; log('registro', `sin la lista de vuelos: ${e.message}`, 1); } const f = t => `${dia(t)} ${hora(t).slice(0, 5)}`, esc = CV().esc, o = (v, t) => `<option value="${v}"${v === cuando ? ' selected' : ''}>${esc(t)}</option>`;
  dlg.querySelector('.rgc').innerHTML = o('', 'Todo') + (vuelos.length ? `<optgroup label="Durante un vuelo">${vuelos.slice(0, 60).map(v => o(`v:${v.id}`, `${f(v.r0)} · ${v.n}${v.sim ? ' (simulado)' : ''}`)).join('')}</optgroup>` : '') + `<optgroup label="Cada vez que se abrió la app">${[...S].reverse().slice(0, 100).map(([s, q]) => o(`s:${s}`, `${f(q.t)}${s === SES ? ' · ahora' : ''}${q.v} · ${q.n} líneas`)).join('')}</optgroup>`;
}
const queTxt = () => cuando ? dlg.querySelector('.rgc').selectedOptions[0]?.textContent || '' : '';
async function pinta(lee = true) {
  if (!dlg?.open) return; if (lee) L = await traeL(); const q = busca.toLowerCase(), F = trozo().filter(x => TEMAS[tema][1](x) && (!q || linea(x).toLowerCase().includes(q))), esc = CV().esc, V = F.slice(-400).reverse(), malas = trozo().filter(x => x.n === 2).length; let d = '';
  dlg.querySelector('.rgn').textContent = `${F.length.toLocaleString('es-ES', {useGrouping: 'always'})} líneas${F.length > 400 ? ' (se ven las 400 últimas; al compartir van todas; busca o elige cuándo)' : ''}${malas ? ` · ${malas} errores` : ''}. Lo más reciente, arriba.`;
  dlg.querySelector('.rgl').innerHTML = V.map(x => { const k = `${dia(x.t)} · sesión ${x.s}`, c = k !== d ? `<h3>${k}</h3>` : ''; d = k; return `${c}<p class="n${x.n || 0}"><time>${hora(x.t)}</time> <b>${esc(x.c)}</b> ${esc(x.m)}${x.r ? ` <i>×${x.r}</i>` : ''}</p>`; }).join('') || '<p>Nada que enseñar.</p>'; for (const b of dlg.querySelectorAll('[data-r]')) b.setAttribute('aria-pressed', String(b.dataset.r === tema));
}
function abre(o = {}) {
  if (o.vuelo) cuando = `v:${o.vuelo}`; else if (!dlg?.open) cuando = '';
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja registro'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Caja negra de la app</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <p class="rgp">Todo lo que ha pasado en la app: lo que has tocado, lo que ha dicho y lo que ha fallado. Se queda en este aparato ${DIAS} días; lo de un vuelo, mientras guardes el vuelo. No guarda claves, textos ni conversaciones; sí la ruta y las posiciones de tus vuelos.</p>
      <label class="rgw">Cuándo <select class="rgc" title="Ver todo, un vuelo o una de las veces que se abrió la app"></select></label>
      <div class="rgb"><button type="button" data-h="comparte" class="si" title="Guardar o mandar lo elegido en un archivo de texto">Compartir</button><button type="button" data-h="copia" title="Copiar lo elegido">Copiar</button><button type="button" data-h="borra" title="Borrar todo lo apuntado en este aparato. Lo de los vuelos se borra con cada vuelo">Borrar</button></div>
      <div class="rgf" role="group" aria-label="Qué se ve">${Object.entries(TEMAS).map(([k, [t]]) => `<button type="button" data-r="${k}" title="Ver: ${t}">${t}</button>`).join('')}</div>
      <input type="search" class="rgq" placeholder="Buscar" title="Buscar en lo apuntado" aria-label="Buscar en lo apuntado"><p class="rgn" aria-live="polite"></p><div class="rgl"></div>`;
    dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('close', () => { oye.delete(nuevo); L = []; dlg.querySelector('.rgl').textContent = ''; }); dlg.querySelector('.rgc').addEventListener('change', e => { cuando = e.target.value; pinta(); }); dlg.querySelector('.rgq').addEventListener('input', e => { busca = e.target.value; pinta(false); });
    dlg.addEventListener('click', async e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const r = e.target.closest('[data-r]'), b = e.target.closest('[data-h]'); if (r) { tema = r.dataset.r; return pinta(false); } if (!b) return; const av = (t, v) => { b.textContent = t; setTimeout(() => { b.textContent = v; delete b.dataset.si; }, 3500); };
      if (b.dataset.h === 'comparte') CV().descarga(await informe(trozo(), queTxt()), 'text/plain', `caja-negra-app-${new Date().toLocaleString('sv-SE').slice(0, 16).replace(/[: ]/g, '-')}.txt`);
      if (b.dataset.h === 'copia') try { await navigator.clipboard.writeText(await informe(trozo(), queTxt())); av('Copiado', 'Copiar'); } catch (x) { log('registro', `no se ha podido copiar: ${di(x)}`, 1); av('No se puede', 'Copiar'); }
      if (b.dataset.h === 'borra') { if (!b.dataset.si) { av('¿Seguro?', 'Borrar'); b.dataset.si = 1; return; } await borra(); cuando = ''; pintaCuando(); pinta(); }
    });
  }
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; pintaCuando(); pinta(); oye.add(nuevo);
}
const nuevo = x => { if (cuando.startsWith('v:')) return; L.push(x); if (!tv && dlg.scrollTop < 40) tv = setTimeout(() => { tv = null; pinta(false); }, 1500); };
// para un aviso de algo que pasó hace un rato (buzon.js): lo apuntado alrededor de un momento, y los momentos entre los que elegir
const alrededor = async (t, antes = 10, luego = 2) => texto((await todo()).filter(x => x.t >= t - antes * 6e4 && x.t <= t + luego * 6e4).slice(-400));
const momentos = async (n = 60) => { const o = []; for (const x of (await todo()).reverse()) { if (o.length >= n) break; if (/«(Sugerencias y fallos|Algo falla aquí)»|^«?Enviado: /.test(x.m)) continue; const m = x.n === 2 ? 'Error de la app' : x.c === 'toque' || x.c === 'mensaje' ? x.m : x.c === 'app' && /^ARRANQUE/.test(x.m) ? 'Se abrió la app' : x.c === 'estado' && /^(modo|ventana):/.test(x.m) ? x.m : ''; if (m) o.push({t: x.t, m: m.slice(0, 70), hoy: x.s === SES}); } return o; };
window.Registro = {get golpe() { return golpe; }, get anterior() { return anterior; }, sigue: f => oye.add(f), log, red, abre, texto, todo, informe, errores: (n = 10) => RAM.filter(x => x.n === 2).slice(-n).map(x => linea(x).slice(0, 420)), ultimas: (n = 120) => texto(RAM.slice(-n)), sesion: SES, alrededor, momentos};
}
