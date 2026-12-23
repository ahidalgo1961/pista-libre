{
// Viento en ruta: el viento previsto a la altitud de cada tramo y a la hora a la que pasas por él (Open-Meteo,
// modelos globales y de Europa, niveles de presión 1000–500 hPa y viento a 10 m). Con él se calcula el rumbo a seguir
// (corrección de deriva), la velocidad sobre el suelo y el tiempo del tramo. Gratuito y sin clave.
// De la misma petición sale la nubosidad prevista en 10 niveles (de 1000 a 500 hPa, del suelo a unos 18.000 ft),
// que el perfil vertical dibuja a la hora a la que pasas por cada sitio.
const CV = () => window.CV;
const LV = [1000, 925, 850, 700, 600, 500];
const CLV = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500];          // niveles de las nubes (más finos abajo)
const VARS = [...LV.flatMap(l => [`wind_speed_${l}hPa`, `wind_direction_${l}hPa`]),
  ...CLV.flatMap(l => [`geopotential_height_${l}hPa`, `cloud_cover_${l}hPa`]), 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cloud_cover_high', 'cape', 'precipitation'].join(',');
const R = Math.PI / 180;
let recs = new Map(), key = '', busy = false, failed = false, tmr = null;
// viento en el suelo de sitios sueltos (los alternativos, los campos cercanos): solo 3 variables, que gastan mucho menos
// del cupo gratuito de Open-Meteo (que cuenta por variables y por minuto) que la previsión completa por altitudes
let sup = new Map(), falloT = 0;
const VSUP = 'wind_speed_10m,wind_direction_10m,wind_gusts_10m';

const kp = p => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
// puntos de muestra de cada tramo: uno cada 25 NM más o menos (al menos el centro, como mucho 8)
function samples(pts, i) {
  const a = pts[i], b = pts[i + 1], nm = CV().km(a, b) / 1.852, n = Math.min(8, Math.max(1, Math.round(nm / 25)));
  return Array.from({length: n}, (_, k) => (k + 0.5) / n).map(f => ({f, lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f}));
}
// hora de la previsión más cercana a «ms» (o -1 si no la hay)
function hourIdx(rec, ms) {
  const H = rec?.hourly; if (!H?.time) return -1;
  const t = ms / 1000, i = H.time.findIndex(x => x > t - 1800);
  return i < 0 || Math.abs(H.time[i] - t) > 1800 * 2 ? -1 : i;
}
async function load(pts) {
  const all = [], seen = new Set();
  for (let i = 0; i < pts.length - 1; i++) for (const s of samples(pts, i)) { const k = kp(s); if (!seen.has(k) && !recs.has(k)) { seen.add(k); all.push(s); } }
  if (!all.length) return;
  busy = true;
  try {
    for (let j = 0; j < all.length; j += 50) {
      const ch = all.slice(j, j + 50);
      const r = await CV().fetchOM(`https://api.open-meteo.com/v1/forecast?latitude=${ch.map(p => p.lat.toFixed(2)).join(',')}&longitude=${ch.map(p => p.lon.toFixed(2)).join(',')}` +
        `&hourly=${VARS}&wind_speed_unit=kn&timezone=GMT&forecast_days=7&timeformat=unixtime`);
      if (!r.ok) throw new Error(r.status);
      const d = await r.json(), arr = Array.isArray(d) ? d : [d];
      arr.forEach((x, n) => recs.set(kp(ch[n]), x));
    }
    failed = false;
  } catch { failed = true; falloT = Date.now(); }
  busy = false;
}
// viento (dirección de donde viene, nudos) en un punto, a una altitud (ft) y una hora (ms)
function at(rec, ms, ft) {
  const H = rec?.hourly, i = hourIdx(rec, ms);
  if (i < 0) return null;
  const lv = [];
  const add = (h, s, d) => { if (h != null && s != null && d != null) lv.push({h, u: -s * Math.sin(d * R), v: -s * Math.cos(d * R)}); };
  add((rec.elevation || 0) + 10, H.wind_speed_10m?.[i], H.wind_direction_10m?.[i]);
  for (const l of LV) { const h = H[`geopotential_height_${l}hPa`]?.[i]; if (h != null && h > (rec.elevation || 0) + 10) add(h, H[`wind_speed_${l}hPa`]?.[i], H[`wind_direction_${l}hPa`]?.[i]); }
  if (!lv.length) return null;
  lv.sort((a, b) => a.h - b.h);
  const h = ft * 0.3048;
  let u, v;
  if (h <= lv[0].h) ({u, v} = lv[0]);
  else if (h >= lv[lv.length - 1].h) ({u, v} = lv[lv.length - 1]);
  else {
    const k = lv.findIndex(x => x.h >= h), a = lv[k - 1], b = lv[k], f = (h - a.h) / (b.h - a.h);
    u = a.u + (b.u - a.u) * f; v = a.v + (b.v - a.v) * f;
  }
  return {u, v};
}
// viento medio del tramo i y triángulo de velocidades
// (win: [entrada, salida] del tramo; si no se da, las horas de la ruta, que ya tienen en cuenta el viento)
function leg(i, win, ft) {  // ft: otra altitud para el tramo (para comparar altitudes)
  const r = CV().ruta, pts = r?.pts || [], tw = [];
  tw[i] = win || r?.times?.()[i];
  if (i >= pts.length - 1 || !tw[i]) return null;
  let u = 0, v = 0, n = 0;
  for (const s of samples(pts, i)) {
    const w = at(recs.get(kp(s)), tw[i][0] + (tw[i][1] - tw[i][0]) * s.f, ft ?? r.legAlt(i));
    if (w) { u += w.u; v += w.v; n++; }
  }
  if (!n) return null;
  u /= n; v /= n;
  const kt = Math.hypot(u, v), dir = (Math.atan2(-u, -v) / R + 360) % 360;
  const tas = r.kt(), tc = r.course(i), rel = (dir - tc) * R;
  const s = Math.max(-1, Math.min(1, kt * Math.sin(rel) / tas)), wca = Math.asin(s) / R;
  const gs = tas * Math.cos(wca * R) - kt * Math.cos(rel);
  return {dir: Math.round(dir), kt: Math.round(kt), hdg: Math.round((tc + wca + 360) % 360), wca: Math.round(wca), gs: Math.round(gs),
    head: Math.round(kt * Math.cos(rel)), cross: Math.round(kt * Math.sin(rel)), t: (tw[i][0] + tw[i][1]) / 2};
}
// nubes en el tramo i, en la fracción f del tramo (0 = principio, 1 = final), a la hora ms:
// capas [{lo, hi, c}] en ft QNH con su cobertura c (%); cada nivel ocupa desde la mitad hasta el de abajo hasta la mitad hasta el de arriba
// nubes sobre un sitio cualquiera a la hora ms (para la vista 3D, nubes.js): las capas en metros, las altas (cirros), la
// inestabilidad (CAPE, J/kg) y la lluvia (mm/h). Con la previsión más cercana que haya; si no la hay a menos de 30 NM, se pide
function nubes(lat, lon, ms) {
  let rec = null, bd = Infinity;
  for (const [k, r] of recs) { const [a, o] = k.split(',').map(Number), d = Math.hypot(a - lat, (o - lon) * Math.cos(lat * R)) * 60; if (d < bd) { bd = d; rec = r; } }
  if (bd > 30) pedir(lat, lon, false);
  const h = rec && bd < 80 ? hourIdx(rec, ms) : -1; if (h < 0) return null;
  const H = rec.hourly, c = capas(rec, h); if (!c) return null;
  return {elev: rec.elevation || 0, layers: c, altas: H.cloud_cover_high?.[h] ?? 0, cape: H.cape?.[h] ?? 0, lluvia: H.precipitation?.[h] ?? 0};
}
function capas(rec, h) {
  const H = rec.hourly, lv = CLV.map(l => ({h: H[`geopotential_height_${l}hPa`]?.[h], c: H[`cloud_cover_${l}hPa`]?.[h]})).filter(x => x.h != null && x.c != null).sort((a, b) => a.h - b.h);
  if (!lv.length) return null;
  const g = rec.elevation || 0, out = [];
  lv.forEach((x, k) => {
    const lo = k ? (lv[k - 1].h + x.h) / 2 : x.h - ((lv[1]?.h ?? x.h + 200) - x.h) / 2, hi = k < lv.length - 1 ? (x.h + lv[k + 1].h) / 2 : x.h + (x.h - (lv[k - 1]?.h ?? x.h - 400)) / 2;
    if (hi > g) out.push({lo: Math.max(lo, g), hi, c: x.c});
  });
  return out;
}
function clouds(i, f, ms) {
  const pts = CV().ruta?.pts || [];
  if (i >= pts.length - 1) return null;
  const sm = samples(pts, i).reduce((a, b) => Math.abs(b.f - f) < Math.abs(a.f - f) ? b : a);
  const rec = recs.get(kp(sm)), H = rec?.hourly, h = hourIdx(rec, ms);
  if (h < 0) return null;
  const lv = CLV.map(l => ({h: H[`geopotential_height_${l}hPa`]?.[h], c: H[`cloud_cover_${l}hPa`]?.[h]})).filter(x => x.h != null && x.c != null).sort((a, b) => a.h - b.h);
  if (!lv.length) return null;
  const g = rec.elevation || 0, out = [];
  lv.forEach((x, k) => {
    const lo = k ? (lv[k - 1].h + x.h) / 2 : x.h - ((lv[1]?.h ?? x.h + 200) - x.h) / 2;
    const hi = k < lv.length - 1 ? (x.h + lv[k + 1].h) / 2 : x.h + (x.h - (lv[k - 1]?.h ?? x.h - 400)) / 2;
    if (x.c >= 10 && hi > g) out.push({lo: Math.max(lo, g) * 3.28084, hi: hi * 3.28084, c: Math.round(x.c)});
  });
  return {k: kp(sm) + ':' + h, layers: out};
}
// viento en el tramo i, en la fracción f del tramo, a la hora ms y a la altitud ft (para el perfil): {dir, kt} o null
function en(i, f, ms, ft) {
  const pts = CV().ruta?.pts || [];
  if (i >= pts.length - 1 || !ms) return null;
  const sm = samples(pts, i).reduce((a, b) => Math.abs(b.f - f) < Math.abs(a.f - f) ? b : a);
  const w = at(recs.get(kp(sm)), ms, ft); if (!w) return null;
  return {dir: Math.round((Math.atan2(-w.u, -w.v) / R + 360) % 360), kt: Math.round(Math.hypot(w.u, w.v))};
}
// pedir lo que falte (con pausa, para no llamar en cada tecla) y volver a pintar la ruta
function ensure() {
  const pts = CV().ruta?.pts || [];
  if (pts.length < 2) return;
  const k = pts.map(kp).join('|');
  if (k === key) return;
  clearTimeout(tmr);
  tmr = setTimeout(async () => {
    key = k;
    if (recs.size > 400) recs = new Map();
    await load(pts);
    CV().ruta?.render();
    CV().perfil?.refresh();
  }, 600);
}
// recargar cada 3 h (las previsiones se renuevan)
setInterval(() => { recs = new Map(); sup = new Map(); key = ''; if (CV().routeMode) ensure(); }, 3 * 3600e3);
// viento previsto en cualquier punto (para el simulador): con la previsión más cercana que ya haya (a menos de 30 NM);
// si no la hay, se pide la de ese sitio (cuadrícula de 0,25°) y mientras tanto se usa la más cercana (hasta 80 NM)
const pend = new Map();
function punto(lat, lon, ms, ft) {
  const cerca = mapa => { let b = null, bd = Infinity; for (const [k, rec] of mapa) { const [a, o] = k.split(',').map(Number); const d = Math.hypot(a - lat, (o - lon) * Math.cos(lat * R)) * 60; if (d < bd) { bd = d; b = rec; } } return [b, bd]; };
  let [best, bd] = cerca(recs);
  // en el suelo vale también la previsión ligera (la más cercana de las dos)
  if (ft == null) { const [b2, d2] = cerca(sup); if (b2 && d2 < bd) { best = b2; bd = d2; } }
  if (bd > 30) pedir(lat, lon, ft == null);
  if (!best || bd > 80) return null;
  // ft null: el viento en el suelo (a 10 m), con sus rachas
  const suelo = ft == null, w = at(best, ms, suelo ? ((best.elevation || 0) + 10) * 3.28084 : ft); if (!w) return null;
  const i = hourIdx(best, ms), g = suelo ? best.hourly?.wind_gusts_10m?.[i] : null;
  const kt = Math.round(Math.hypot(w.u, w.v));
  return {dir: Math.round((Math.atan2(-w.u, -w.v) / R + 360) % 360), kt, ...(g != null && g >= kt + 5 ? {g: Math.round(g)} : {})};
}
// pedir de una vez la previsión de varios sitios (los alternativos de la ruta): los que no tengan una a menos de 15 NM
async function varios(list) {
  const faltan = [], seen = new Set();
  for (const q of list) {
    const p = {lat: Math.round(q.lat * 4) / 4, lon: Math.round(q.lon * 4) / 4}, k = kp(p);
    if (seen.has(k) || recs.has(k) || sup.has(k) || Date.now() - (pend.get(k) || 0) < 120e3) continue;
    let cerca = false;
    for (const kk of [...recs.keys(), ...sup.keys()]) { const [a, o] = kk.split(',').map(Number); if (Math.hypot(a - q.lat, (o - q.lon) * Math.cos(q.lat * R)) * 60 < 15) { cerca = true; break; } }
    if (!cerca) { seen.add(k); faltan.push(p); }
  }
  for (let j = 0; j < faltan.length; j += 50) {
    const ch = faltan.slice(j, j + 50); ch.forEach(p => pend.set(kp(p), Date.now()));
    try {
      const r = await CV().fetchOM(`https://api.open-meteo.com/v1/forecast?latitude=${ch.map(p => p.lat).join(',')}&longitude=${ch.map(p => p.lon).join(',')}` +
        `&hourly=${VSUP}&wind_speed_unit=kn&timezone=GMT&forecast_days=7&timeformat=unixtime`);
      if (!r.ok) { falloT = Date.now(); continue; }
      const d = await r.json(), arr = Array.isArray(d) ? d : [d];
      arr.forEach((x, n) => sup.set(kp(ch[n]), x)); falloT = 0;
    } catch { falloT = Date.now(); /* sin conexión, o Open-Meteo ha limitado las peticiones (responde sin permiso CORS) */ }
  }
  return faltan.length > 0;
}
async function pedir(lat, lon, soloSuelo) {
  const p = {lat: Math.round(lat * 4) / 4, lon: Math.round(lon * 4) / 4}, k = kp(p);
  if (recs.has(k) || (soloSuelo && sup.has(k)) || Date.now() - (pend.get(k) || 0) < 120e3) return;
  pend.set(k, Date.now());
  try {
    const r = await CV().fetchOM(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=${soloSuelo ? VSUP : VARS}&wind_speed_unit=kn&timezone=GMT&forecast_days=7&timeformat=unixtime`);
    if (r.ok) { (soloSuelo ? sup : recs).set(k, await r.json()); falloT = 0; } else falloT = Date.now();
  } catch { falloT = Date.now(); /* sin conexión: se vuelve a intentar dentro de 2 minutos */ }
}
// por qué no hay previsión: null (aún cargando o no hace falta) o el texto para el piloto
const estado = () => !falloT || Date.now() - falloT > 10 * 60e3 ? null
  : navigator.onLine === false ? 'sin conexión a internet' : 'Open-Meteo no ha respondido (quizá por su límite de peticiones gratuitas); se reintenta en 2 min';
const p3 = n => String((n + 360) % 360).padStart(3, '0');
CV().vientos = {leg, ensure, p3, clouds, nubes, punto, varios, en, estado, get busy() { return busy; }, get failed() { return failed; }};
}
