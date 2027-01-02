{
// Las cajas negras de este aparato, para los desarrolladores (orden de Agustín, 30/12/2026: que las sesiones de Claude las lean sin tener que pedírselas).
// Solo en el aparato que lleva la llave de desarrollador (la de Maverick, asistente.js): sin ella no hace nada. Sube solo, sin carteles:
// - la caja de la app (registro.js), una por sesión, también las de antes (lo que pasó antes de un cierre de golpe es lo que más importa): a los 20 s de arrancar y cada 5 minutos, si ha cambiado;
// - cada vuelo de la caja del avión (caja.js), el que está en marcha cada 5 minutos y otra vez al acabar.
// Va al servidor de Pista Libre (servidor/cajas.js), que solo deja entrar con una llave de GitHub que vea el repositorio del código. Lo de los últimos 14 días.
// No sube el apodo (no sale del aparato) ni nada que no esté ya en las cajas: ni claves, ni lo escrito en casillas, ni conversaciones con la IA.
// Sin conexión espera; si falla, lo apunta en el registro y lo vuelve a intentar la vez siguiente.
const CV = () => window.CV, KT = 'pistalibre-dev-token', KS = 'pistalibre-cajas-subidas', CADA = 5 * 60e3, DIAS = 14;
const token = () => localStorage.getItem(KT) || '';
const lee = () => { try { const o = JSON.parse(localStorage.getItem(KS) || '{}'); return {app: o.app || {}, avion: o.avion || {}, t: o.t || 0}; } catch { return {app: {}, avion: {}, t: 0}; } };
const guarda = o => localStorage.setItem(KS, JSON.stringify(o));
const aparato = () => { const u = navigator.userAgent; return (/Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(u)?.[1] || (/iPad|iPhone|Macintosh|Windows|Linux/.exec(u)?.[0]) || 'otro').trim(); };
async function gz(texto) {
  if (!window.CompressionStream) return {cuerpo: texto, gz: false};
  const s = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip')); return {cuerpo: await new Response(s).arrayBuffer(), gz: true};
}
async function sube(tipo, id, texto, meta = {}) {
  const {cuerpo, gz: g} = await gz(texto), h = {authorization: `Bearer ${token()}`, 'content-type': 'application/octet-stream', 'x-caja-version': `v${CV().verTxt || '?'}`, 'x-caja-aparato': encodeURIComponent(aparato()), ...(g ? {'x-caja-gzip': '1'} : {})};
  for (const [k, v] of Object.entries(meta)) if (v != null && v !== '') h[`x-caja-${k}`] = encodeURIComponent(String(v));
  const r = await fetch(`${window.PL_PUENTE}/v1/caja/${tipo}/${encodeURIComponent(id)}`, {method: 'PUT', headers: h, body: cuerpo, signal: AbortSignal.timeout(60000)});
  if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch { /* sin cuerpo */ } throw new Error(`el servidor ha contestado ${r.status}${m ? `: ${m}` : ''}`); }
}
let andando = false, ultimo = '';
async function ronda(porque = '') {
  if (andando || !token() || !navigator.onLine || !window.PL_PUENTE || !window.Registro) return; andando = true;
  const S = lee(), desde = Date.now() - DIAS * 864e5; let n = 0;
  try {
    // la de la app, por sesiones
    const L = await window.Registro.todo(), P = new Map(); for (const x of L) if (x.t >= desde) (P.get(x.s) || P.set(x.s, []).get(x.s)).push(x);
    for (const [s, X] of P) { const f = `${X.length}:${X.at(-1).t}`; if (S.app[s] === f) continue; await sube('app', s, window.Registro.texto(X), {de: X[0].t, a: X.at(-1).t}); S.app[s] = f; n++; guarda(S); }
    for (const s of Object.keys(S.app)) if (!P.has(s)) delete S.app[s];
    // los vuelos de la del avión
    const C = CV().caja; if (C?.lista) for (const m of await C.lista()) {
      if ((m.r1 || m.t1 || 0) < desde) continue; const f = `${m.fin ? 1 : 0}:${m.t1}:${m.nt || 0}`; if (S.avion[m.id] === f) continue;
      const d = await C.lee(m.id); await sube('avion', m.id, JSON.stringify({m, F: d.F, E: d.E}), {de: m.t0, a: m.t1, nombre: `${m.sim ? 'Simulador' : 'Real'} · ${m.n || ''}`}); S.avion[m.id] = f; n++; guarda(S);
    }
    if (n) { S.t = Date.now(); guarda(S); CV().log?.('cajas', `subidas ${n}${porque ? ` (${porque})` : ''}`); } ultimo = '';
  } catch (e) { const m = e?.message || String(e); if (m !== ultimo) CV().log?.('cajas', `no se han podido subir: ${m}`, 1); ultimo = m; }
  finally { andando = false; pinta(); }
}
// en el ⚙ de Maverick, con la llave: que se sabe y cuándo fue la última
function pinta() {
  const c = document.querySelector('.asiswin [data-s=cfg]'); if (!c) return; let p = c.querySelector('.ascajas'); if (!token()) { p?.remove(); return; }
  if (!p) { p = Object.assign(document.createElement('p'), {className: 'ascajas'}); c.append(p); }
  const t = lee().t, h = t ? new Date(t).toLocaleString('es-ES', {timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : 'todavía ninguna';
  p.textContent = `📦 Las cajas negras de este aparato se suben solas para los desarrolladores · última subida: ${h}`; p.title = 'La de la app (cada sesión) y la del avión (cada vuelo) se suben solas al servidor de Pista Libre, para que los desarrolladores las lean. Solo en este aparato, por llevar la llave';
}
setTimeout(() => ronda('al arrancar'), 20000); setInterval(ronda, CADA); addEventListener('online', () => setTimeout(() => ronda('vuelve la red'), 3000));
// al acabar un vuelo, en cuanto queda escrito
{ let antes = false; setInterval(() => { const g = !!CV()?.caja?.grabando; if (antes && !g) setTimeout(() => ronda('vuelo terminado'), 15000); antes = g; pinta(); }, 3000); }
window.SubeCajas = {ronda, get subidas() { return lee(); }};
}
