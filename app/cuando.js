{
// A qué hora se miran la meteo y los buitres en el mapa (las dos capas usan la misma):
// - «Hora fija»: la que elijas con el deslizador (es la misma en los dos paneles).
// - «Cuando llegues»: cada zona, a la hora a la que llegarías a ella. En modo vuelo, desde tu posición y ahora (por la ruta
//   activada si la hay, a tu velocidad); sin volar, desde la salida de la ruta y a su hora de salida (con los tiempos de
//   cada tramo de la ruta, viento incluido). A las zonas que no están en la ruta se llega en línea recta (o desviándote
//   desde el punto de la ruta más cercano, si es antes).
//
// Volando de verdad (Agustín, 01/01/2027, #118), el viento y la Previsión VFR van siempre a la hora de ahora, sin poder elegir otra; al acabar el vuelo vuelve la que había. «Cuando llegues» sigue para los buitres y los alternativos.
const CV = () => window.CV;
const volando = () => CV().vueloCtl?.hay === 'real';
const KEY = 'pistalibre-cuando';
const R_NM = 3440.065, rad = d => d * Math.PI / 180;
const nm = (a, b) => {
  const dφ = rad(b.lat - a.lat), dλ = rad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.sqrt(h));
};
let modo = localStorage.getItem(KEY) === 'fija' ? 'fija' : 'llegada';
// Una hora elegida se recuerda. Si su día ya pasó, vale la misma hora de hoy (o, si «futura», la próxima vez que den esas horas)
const misma = (ms, futura) => { const a = new Date(), d = new Date(ms); if (d.toDateString() === a.toDateString() ? !futura || ms > a - 3600e3 : ms > a) return ms;
  const h = new Date(a.getFullYear(), a.getMonth(), a.getDate(), d.getHours(), d.getMinutes()); if (futura && h < a - 3600e3) h.setDate(h.getDate() + 1); return h.getTime(); };
const FKEY = 'pistalibre-cuando-hora';
let fija = (() => { const g = +localStorage.getItem(FKEY); if (g) return misma(g, true); const d = new Date(); d.setMinutes(d.getMinutes() < 30 ? 0 : 60, 0, 0); return d.getTime(); })();
const oyentes = new Set();
const avisa = origen => { plan = null; for (const f of oyentes) try { f(origen); } catch (e) { console.error(e); } };

// ---------- el plan: desde dónde, cuándo y por dónde ----------
let plan = null, firma = '';
function vuelo() { const g = CV().gpsPos; return document.body.classList.contains('vuelo') && g && Date.now() - g.t < 120e3 ? g : null; }
function haz() {
  const R = CV().guia.ruta, pts = R?.pts || [], g = vuelo(), kRuta = +R?.kt?.() || 90;
  if (g) {
    const kt = g.gs > 40 ? g.gs : kRuta, now = CV().ahora?.() ?? Date.now(), act = CV().rutaActiva?.();
    const camino = [{lat: g.lat, lon: g.lon, t: now}];
    if (act != null && pts.length >= 2) {
      let t = now, p = camino[0];
      for (let i = Math.max(0, act + 1); i < pts.length; i++) { t += nm(p, pts[i]) / kt * 3600e3; p = pts[i]; camino.push({lat: p.lat, lon: p.lon, t}); }
    }
    return {kt, t0: now, o: camino[0], camino, txt: `desde tu posición, ahora, a ${Math.round(kt)} kt${camino.length > 1 ? ' por la ruta activada' : ''}`};
  }
  if (pts.length >= 2) {
    const tw = R.times?.() || [];
    if (tw.length === pts.length - 1) {
      const camino = pts.map((p, i) => ({lat: p.lat, lon: p.lon, t: i ? tw[i - 1][1] : tw[0][0]}));
      const s = new Date(camino[0].t), hh = `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`;
      return {kt: kRuta, t0: camino[0].t, o: camino[0], camino, txt: `saliendo de ${pts[0].icao || pts[0].n} a las ${hh} (la salida de la ruta), a ${kRuta} kt`};
    }
  }
  return null;
}
function firmaAhora() {
  const g = vuelo(), R = CV().guia.ruta, pts = R?.pts || [];
  return [modo, g ? `${g.lat.toFixed(2)},${g.lon.toFixed(2)},${Math.round((g.gs || 0) / 10)},${CV().rutaActiva?.()},${Math.floor((CV().ahora?.() ?? Date.now()) / 120e3)}` : '',
    pts.map(p => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`).join(';'), R?.dep && !g ? Math.round(R.dep / 60e3) : '', R?.kt?.()].join('|');
}
// se llama al cambiar la ruta, la salida o la posición; si cambia algo que importa, las capas se repintan
function revisa() {
  if (modo !== 'llegada') return;
  const f = firmaAhora(); if (f === firma) return;
  firma = f; avisa('plan');
}
setInterval(revisa, 15e3);
// al empezar o acabar el vuelo real, y cada 10 minutos volando, las capas pasan a la hora que toca
let antesV = false, ultV = 0;
setInterval(() => { const v = volando(); if (v === antesV && !(v && Date.now() - ultV > 600e3)) return; antesV = v; ultV = Date.now(); avisa('vuelo'); }, 1000);

// hora (ms) a la que estarías en un punto
function en(lat, lon) {
  if (modo !== 'llegada') return fija;
  plan = plan || haz();
  if (!plan) return fija;
  const p = {lat, lon}, kt = plan.kt, c = plan.camino;
  let t = plan.t0 + nm(plan.o, p) / kt * 3600e3;
  // o por la ruta hasta el punto más cercano de cada tramo y de ahí en línea recta
  const cl = Math.cos(rad(lat));
  for (let i = 0; i < c.length - 1; i++) {
    const a = c[i], b = c[i + 1];
    const ax = (a.lon - lon) * cl, ay = a.lat - lat, bx = (b.lon - lon) * cl, by = b.lat - lat;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const f = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
    const q = {lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f};
    t = Math.min(t, a.t + (b.t - a.t) * f + nm(q, p) / kt * 3600e3);
  }
  return t;
}
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
CV().cuando = {
  get modo() { return modo; },
  // ¿se está usando de verdad «cuando llegues»? (hace falta una ruta o el modo vuelo)
  get llegada() { if (modo !== 'llegada') return false; plan = plan || haz(); return !!plan; },
  get fija() { return volando() ? Date.now() : fija; },
  get volando() { return volando(); },
  get llegadaMeteo() { return !volando() && this.llegada; },      // (la de la Previsión VFR)
  misma,
  // (elegir «ahora» es dejar de tener una hora elegida; «auto»: la mueve la app, no tú)
  setFija(ms, origen, auto) { if (volando() || Math.abs(ms - fija) < 60e3) return; fija = ms; if (!auto) { if (Math.abs(ms - Date.now()) < 40 * 60e3) localStorage.removeItem(FKEY); else localStorage.setItem(FKEY, String(ms)); } if (modo === 'fija' || !this.llegada || CV().vientoCapa?.on) avisa(origen || 'fija'); },   // (el viento va siempre a la hora fija, también con «Cuando llegues»)
  setModo(m) { if (m === modo) return; modo = m; localStorage.setItem(KEY, m); firma = ''; avisa('modo'); },
  texto() { plan = plan || haz(); return plan ? plan.txt : ''; },
  en, revisa, hhmm,
  on(f) { oyentes.add(f); },
  // botones «Cuando llegues | Hora fija» de los paneles
  botones: () => `<div class="tcuando" role="group" aria-label="A qué hora"><button type="button" data-cu="llegada" title="Cada zona, a la hora a la que llegarías a ella (con una ruta o en modo vuelo)">Cuando llegues</button><button type="button" data-cu="fija" title="Todas las zonas a la misma hora, la que elijas">Hora fija</button></div><p class="tcinfo"></p>`,
  pintaBotones(el, meteo) {
    const v = volando(); if (meteo) { el.querySelector('.tcuando').hidden = v; if (v) { el.querySelector('.tcinfo').textContent = 'Volando, siempre a la hora de ahora. Al acabar el vuelo vuelve la que tenías.'; return false; } }
    for (const b of el.querySelectorAll('[data-cu]')) b.setAttribute('aria-pressed', String(b.dataset.cu === modo));
    const i = el.querySelector('.tcinfo'), ll = this.llegada;
    if (i) i.innerHTML = modo !== 'llegada' ? '' : ll ? `Cada zona, a la hora a la que llegarías: ${CV().esc(this.texto())}.`
      : `Para verlo «cuando llegues» hace falta una ruta o el modo vuelo; mientras, se ve a la hora ${v ? 'de ahora' : 'que elijas'}:`;
    return ll;
  },
};
document.addEventListener('click', e => { const b = e.target.closest('.tpanel [data-cu]'); if (b) CV().cuando.setModo(b.dataset.cu); });
}
