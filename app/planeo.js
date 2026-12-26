{
// Hasta dónde llegas si se para el motor: una zona verde alrededor del avión, en el mapa y en la planta.
// En 48 direcciones se baja, paso a paso, a la velocidad de mejor planeo de la ficha del avión (con el motor parado), con lo que se pierde al
// virar hacia allí, el viento de cada altura según bajas (a favor llegas más lejos y en contra menos) y el relieve: acaba donde tocarías el suelo.
const CV = () => window.CV, KEY = 'pistalibre-planeo';
const rad = d => d * Math.PI / 180, NR = 48, PASO = 0.2, ALABEO = 30, REACCION = 5;   // PASO en NM; REACCION: segundos hasta poner el morro
let on = localStorage.getItem(KEY) !== '0', capa = null, zona = null, rot = null, ocupado = false, ult = null;
// el viento a la altitud h (ft): el puesto a mano en el simulador o el previsto a esa altura (hasta el del suelo); si no hay previsión, el que
// llevas ahora; en el simulador sin viento, ninguno
const viento = (s, h) => { const m = CV().simViento?.(); if (m) return m; if (!s.real && !s.w) return null; try { return CV().vientos?.punto?.(s.lat, s.lon, CV().ahora?.() ?? Date.now(), h) || s.w || null; } catch { return s.w || null; } };
// velocidad sobre el suelo yendo por la derrota «t» (rad) con velocidad del aire v y viento w (nudos); null: el viento no te deja ir hacia ahí
function sobreSuelo(v, t, w) {
  if (!w?.kt) return v; const de = rad(w.dir), cola = -w.kt * Math.cos(de - t), lado = w.kt * Math.sin(de - t);
  if (Math.abs(lado) >= v) return null; const g = Math.sqrt(v * v - lado * lado) + cola; return g > 3 ? g : null;
}
async function calcula(s) {
  const A = CV().aeronaves, alto = CV().perfil?.alto; if (!A || !alto) return null;
  const vi = A.mejorPlaneo(), h0 = s.alt, k = Math.cos(rad(s.lat)), trk = s.trk ?? s.hdg ?? 0;
  // lo que se baja y el viento cada 500 ft de altitud, una vez para todas las direcciones
  const baja = [], tas = [], vto = []; const en = h => { const i = Math.max(0, Math.round(h / 500)); if (baja[i] == null) { baja[i] = Math.max(100, -A.sinMotorBaja(vi, i * 500)); tas[i] = A.tas(vi, i * 500); vto[i] = viento(s, i * 500); } return i; };
  const giro = 9.80665 * Math.tan(rad(ALABEO)) / (A.tas(vi, h0) * A.KT) * 180 / Math.PI, carga = 1.25;      // °/s y cuánto más baja virando
  const lados = await Promise.all(Array.from({length: NR}, async (_, i) => {
    const t = 360 / NR * i, seg = REACCION + Math.abs((t - trk + 540) % 360 - 180) / giro, j = en(h0); let h = h0 - baja[j] / 60 * seg * carga, d = 0, hA = h, dA = 0, margen = null;
    const p = x => ({lat: s.lat + x * Math.cos(rad(t)) / 60, lon: s.lon + x * Math.sin(rad(t)) / 60 / k});
    for (let n = 0; n < 250; n++) {
      const m = await alto(p(d)); if (m == null) return null; const suelo = m * 3.28084, mg = h - suelo;
      if (mg <= 0) { if (d) d = dA + (d - dA) * (margen > 0 ? margen / (margen - mg) : 0); break; }
      margen = mg; dA = d; const q = en(h), g = sobreSuelo(tas[q], rad(t), vto[q]); if (!g) break;
      h -= baja[q] * PASO / g * 60; d += PASO;
    }
    return {...p(d), d, t};
  }));
  return lados.some(x => !x) ? null : {lados, vi, vientos: vto};
}
const quita = () => { capa?.remove(); capa = zona = rot = null; ult = null; };
async function tic() {
  const s = CV().vueloEstado?.();
  if (!on || !s || s.suelo || s.alt == null || s.real && (s.gs ?? 0) < 30) return quita();
  if (ocupado) return; ocupado = true;
  try {
    const r = await calcula(s); if (!on || !CV().vueloEstado?.()) return quita();
    if (!r || Math.max(...r.lados.map(x => x.d)) < 0.1) { if (r) quita(); return; }      // (sin relieve todavía: se queda lo que había)
    ult = r; const ll = r.lados.map(x => [x.lat, x.lon]), f = r.lados.reduce((a, b) => b.d > a.d ? b : a), txt = `sin motor · ${f.d.toFixed(1).replace('.', ',')} NM`;
    const ic = L.divIcon({className: 'plarot', iconSize: [0, 0], html: `<span>${txt}</span>`});
    if (!capa) {
      zona = L.polygon(ll, {pane: 'trafico', interactive: false, color: '#15803d', weight: 2, opacity: 0.9, fillColor: '#22c55e', fillOpacity: 0.1, smoothFactor: 0.5});
      rot = L.marker([f.lat, f.lon], {pane: 'trafico', interactive: false, keyboard: false, icon: ic}); capa = L.layerGroup([zona, rot]).addTo(CV().map);
    } else { zona.setLatLngs(ll); rot.setLatLng([f.lat, f.lon]); if (rot._txt !== txt) rot.setIcon(ic); }
    rot._txt = txt;
  } finally { ocupado = false; }
}
setInterval(tic, 2000);
CV().planeo = {get on() { return on; }, pon(v) { on = !!v; localStorage.setItem(KEY, v ? '1' : '0'); if (!v) quita(); else tic(); }, calcula, get ultimo() { return ult; }};
}
