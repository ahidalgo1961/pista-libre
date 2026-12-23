// Aeronaves del simulador: la ficha de cada avión (velocidades, motor, polar) y su física de vuelo.
// La polar es la parabólica clásica, escrita con dos datos que salen de los manuales: la velocidad de mejor planeo (Vbg)
// y la fineza máxima (E). La resistencia a una velocidad indicada V, con un factor de carga n (en viraje, 1/cos alabeo):
//   D = W / (2E) · ( f · (V/Vbg)² + n² · (Vbg/V)² )
// (el primer término es la resistencia parásita, que los flaps multiplican por f; el segundo, la inducida). La tracción
// de la hélice: T = η · P / V (con la potencia que da el motor a esa altitud), sin pasar de la tracción estática.
// Con eso, el avión acelera o frena según sobre o falte tracción, y al picar gana velocidad: dV/dt = (T − D)/m − g·sen γ.
{
const CV = () => window.CV;
const G = 9.80665, KT = 0.514444;
// --- fichas ---
// Aeroprakt A-32 Vixxen (Rotax 912 ULS). Fuentes: manual de vuelo (POH) del A-32, lista de chequeo de Foxbat Australia
// y la ficha del fabricante. Lo marcado «estimado» no viene en esas fuentes: sale de las prestaciones publicadas
// (crucero, subida) y de aviones parecidos.
const FICHAS = [{
  id: 'a32', nombre: 'Aeroprakt A-32 Vixxen', corto: 'A-32', motor: 'Rotax 912 ULS · 100 CV (73,5 kW) · hélice tripala KievProp',
  mtow: 600, vacio: 320, masa: 540, combustible: 90, envergadura: 9.45, largo: 6.27,
  kw: 73.5, eta: 0.65, tEst: 1650, ralenti: -60,          // η de la hélice y tracción estática (N): estimados
  vbg: 59, fineza: 13,                                     // mejor planeo 110 km/h (POH); fineza: estimada
  flaps: [{n: '0', txt: 'limpio', vs: 33, f: 1, vfe: 125}, {n: '1', txt: 'despegue / aproximación', vs: 30, f: 1.35, vfe: 81},
    {n: '2', txt: 'todo', vs: 27, f: 2.4, vfe: 70}],    // vs flaps 1 y vfe flaps 2: estimados
  vx: 54, vy: 65, va: 90, vno: 108, vne: 125, crucero: 95, vr: 40, flapsViento: 16,   // va y vno: estimados
  // Rotax 912 ULS. Límites: manual del operador de Rotax. Revoluciones, velocidad indicada en llano y consumo: tabla 5.4 del POH del A-32
  // (hélice KievProp ajustada a 5100 rpm en el despegue)
  rpm: {ralenti: 1400, continuo: 5500, max: 5800, estatico: 5100, reductora: 2.43, palas: 3,
    tabla: [[43, 3400, 6.9], [54, 3500, 7.2], [67, 3800, 8.5], [81, 4200, 10.5], [94, 4650, 13], [108, 5150, 16.9], [116, 5500, 21.5]],
    lhRal: 2.8, lhMax: 25,                                 // consumo al ralentí y a todo gas: estimados
    aceiteT: [50, 90, 110, 130], aceiteP: [0.8, 2, 5, 7], agua: 120},
  circ: {alt: 1000, lat: 0.8, fin: 0.9, vDw: 70, vBase: 60, vFin: 52, vUmbral: 49, flapDw: 1, flapFin: 2},
  fuentes: 'POH Aeroprakt A-32 (Vx 100 km/h, Vy 120 km/h, mejor planeo 110 km/h, aproximación ≥ 100 km/h con flaps 1, final 90 km/h con todo el flap); ' +
    'Foxbat Australia (pérdida limpio 33 kt, Vfe 81 kt, Vne 125 kt); fabricante (600 kg MTOW, 320 kg vacío). Motor: manual del operador del Rotax 912 (5800 rpm 5 min, 5500 rpm en continuo) y tabla de revoluciones y consumo del POH (90 L).'
}, {
  id: 'p92', nombre: 'Tecnam P92 (912 ULS)', corto: 'P92', motor: 'Rotax 912 ULS · 100 CV (73,5 kW) · hélice bipala de paso fijo',
  mtow: 600, vacio: 325, masa: 540, combustible: 90, envergadura: 8.7, largo: 6.5,
  kw: 73.5, eta: 0.53, tEst: 1450, ralenti: -60,          // η de la hélice y tracción estática (N): estimados
  vbg: 68, fineza: 12.8,
  flaps: [{n: '0', txt: 'limpio', vs: 44, f: 1, vfe: 134}, {n: '1', txt: '15°, despegue', vs: 42, f: 1.35, vfe: 68},
    {n: '2', txt: '35°, aterrizaje', vs: 39, f: 2.3, vfe: 68}],    // f: estimada
  vx: 60, vy: 68, va: 93, vno: 106, vne: 134, crucero: 96, vr: 48,
  rpm: {ralenti: 1400, continuo: 5500, max: 5800, estatico: 5100, reductora: 2.43, palas: 2,
    tabla: [[50, 3600, 8], [68, 3900, 10], [82, 4250, 12.5], [96, 4600, 15.1], [102, 5000, 18.2], [108, 5200, 20], [118, 5500, 23]],   // por debajo de 96 kt y por encima de 108, estimado
    lhRal: 2.8, lhMax: 25, aceiteT: [50, 90, 110, 130], aceiteP: [0.8, 2, 5, 7], agua: 120},
  circ: {alt: 1000, lat: 0.8, fin: 0.9, vDw: 75, vBase: 64, vFin: 57, vUmbral: 53, flapDw: 1, flapFin: 2},   // velocidades del circuito: estimadas
  fuentes: 'manual de vuelo del P92 Eaglet con Rotax 912 ULS, 600 kg (pérdida, Vx, Vy, Vfe, Vno, Vne, rotación, mejor planeo y fineza 12,8, pesos, crucero y consumo a 75, 65 y 55 %). Hay muchas versiones del P92: comprueba el manual de la tuya. ' +
    'Estimados: velocidades del circuito, hélice y consumo a menos de 96 kt.'
}];
const KEY = 'pistalibre-avion', MKEY = 'pistalibre-avion-masa';
const ficha = id => FICHAS.find(f => f.id === id) || FICHAS[0];
let actual = ficha(localStorage.getItem(KEY));
const masa = () => Math.max(actual.vacio + 60, Math.min(actual.mtow, +localStorage.getItem(MKEY) || actual.masa));
// --- física (velocidades en nudos indicados salvo que se diga; fuerzas en N) ---
const sigmaP = ft => Math.max(0.3, (1 - 6.8756e-6 * ft) ** 4.2559);              // densidad relativa (ISA)
const ias = (tas, ft) => tas / (1 + 0.02 * Math.max(0, ft) / 1000);           // la misma regla que los relojes
const tas = (v, ft) => v * (1 + 0.02 * Math.max(0, ft) / 1000);
const kM = () => Math.sqrt(masa() / actual.mtow);                              // las velocidades van con la raíz del peso
const vs = (flap = 0, n = 1) => actual.flaps[flap].vs * kM() * Math.sqrt(Math.max(0.3, n));
function resistencia(v, flap = 0, n = 1) {
  const W = masa() * G, vb = actual.vbg * kM(), x = Math.max(5, v) / vb;
  return W / (2 * actual.fineza) * (actual.flaps[flap].f * x * x + n * n / (x * x));
}
// tracción con el mando de gases «pot» (0 ralentí … 1 todo) a una velocidad verdadera (kt) y altitud (ft)
function traccion(pot, vt, ft) {
  if (sinMotor) pot = 0;
  const s = sigmaP(ft), P = actual.kw * 1000 * (s - 0.12) / 0.88;                // la potencia baja con la densidad
  const max = Math.min(actual.tEst * s, actual.eta * P / Math.max(1, vt * KT));
  return pot * max + (1 - pot) * actual.ralenti;
}
// Las revoluciones y el consumo: en llano, los de la tabla del manual; con más o menos gases de los que hacen falta para ir en llano a esa
// velocidad, suben hacia las de todo gas (más cuanto más corre el aire por la hélice) o bajan hacia las del ralentí
let sinMotor = false;
const enTabla = (T, v, c) => { if (v <= T[0][0]) return T[0][c]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[c] + (b[c] - a[c]) * (v - a[0]) / (b[0] - a[0]); } const a = T.at(-2), b = T.at(-1); return b[c] + (b[c] - a[c]) * (v - b[0]) / (b[0] - a[0]); };
function motorDe(pot, vt, ft) {
  const R = actual.rpm, v = Math.max(0, ias(vt, ft)), q = (v / 116) ** 2; if (sinMotor) return {rpm: v > 55 ? 900 : 0, lh: 0};
  const pL = v < 30 ? 0.12 : Math.max(0.08, Math.min(0.96, gasesPara(resistencia(v, 0, 1), vt, ft))), rL = v < 43 ? 1400 + (3400 - 1400) * (v / 43) ** 0.7 * 0.55 + 500 : enTabla(R.tabla, v, 1), lL = v < 43 ? 5.5 : enTabla(R.tabla, v, 2);
  const r0 = R.ralenti + 1750 * Math.min(1, q * 1.5), r1 = Math.max(rL, R.estatico + 430 * q), l1 = Math.max(lL, R.lhMax * (1 - ft / 60000));
  const p = Math.max(0, Math.min(1, pot)), k = p < pL ? (p / pL) ** 0.6 : ((p - pL) / (1 - pL)) ** 0.75;
  return p < pL ? {rpm: r0 + (rL - r0) * k, lh: R.lhRal + (lL - R.lhRal) * (p / pL)} : {rpm: rL + (r1 - rL) * k, lh: lL + (l1 - lL) * k};
}
// gases necesarios para una tracción
function gasesPara(T, vt, ft) {
  const max = traccion(1, vt, ft), min = traccion(0, vt, ft);
  return Math.max(0, Math.min(1, (T - min) / (max - min)));
}
// un paso de vuelo (h s): con la trayectoria γ (rad) ya decidida, la velocidad sale de la energía
function acelera(st, h) {
  const v = ias(st.tas, st.alt), n = 1 / Math.cos(st.bank || 0), m = masa();
  const T = traccion(st.pot, st.tas, st.alt), D = resistencia(v, st.flap, n);
  return {T, D, dv: ((T - D) / m - G * Math.sin(st.gam)) / KT};      // kt/s de verdadera
}
const elige = id => { actual = ficha(id); localStorage.setItem(KEY, actual.id); CV().relojes?.velAvion?.(arcos()); const x = lsJ(RKEY)[actual.id]; if (x) localStorage.setItem(RADIO, x); };
// arcos del anemómetro para los relojes
const arcos = () => ({vs0: Math.round(vs(2)), vs1: Math.round(vs(0)), vfe: actual.flaps[2].vfe, vno: actual.vno, vne: actual.vne});
// tasa de descenso (ft/min) planeando a ralentí a una velocidad indicada (para el gráfico de la polar)
function caida(v, flap = 0, pot = 0, ft = 0) {
  const vt = tas(v, ft), W = masa() * G, D = resistencia(v, flap), T = traccion(pot, vt, ft);
  return (T - D) / W * vt * KT / 0.3048 * 60;
}
// para planear con el motor parado: la mejor velocidad (indicada) y lo que se baja a ella (ft/min, negativo)
const mejorPlaneo = () => actual.vbg * kM();
function sinMotorBaja(v, ft) { const X = CV().aeronaves, a = X.sinMotor; X.sinMotor = true; try { return caida(v, 0, 0, ft); } finally { X.sinMotor = a; } }
// ---------- la matrícula de cada avión: la misma para la radio, el tráfico y la ficha ----------
const RKEY = 'pistalibre-matriculas', RADIO = 'pistalibre-radio-yo', lsJ = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
const norma = t => { const x = String(t || '').toUpperCase().replace(/[^A-Z0-9-]/g, ''); return /^EC[A-Z0-9]{3}$/.test(x) ? `EC-${x.slice(2)}` : x; };
const matricula = () => lsJ(RKEY)[actual.id] || '';
function ponMatricula(t) { const m = lsJ(RKEY), x = norma(t); if (x) m[actual.id] = x; else delete m[actual.id]; localStorage.setItem(RKEY, JSON.stringify(m)); localStorage.setItem(RADIO, x); document.dispatchEvent(new CustomEvent('matricula')); return x; }
// la primera vez: la que hubiera en la radio o, si no, la que se puso en los ajustes de tráfico («Mi avión»)
if (localStorage.getItem(RKEY) == null) { const r = norma(localStorage.getItem(RADIO)), t = norma(lsJ('pistalibre-trafico').yo), x = r && r !== 'EC-ABC' ? r : /^[A-Z]{1,2}-[A-Z0-9]{3,4}$/.test(t) ? t : ''; if (x) ponMatricula(x); else localStorage.setItem(RKEY, '{}'); }
// la ficha en HTML (con la polar: régimen vertical frente a velocidad, a ralentí y a todo gas)
function fichaHtml() {
  const F = actual, T = v => CV().uv.txt(v), N = v => CV().uv.v(v);
  const V0 = Math.ceil(vs(2)), V1 = F.vne, X = v => 30 + (v - V0) / (V1 - V0) * 260, Y = f => 20 + (1500 - f) / 3000 * 150;
  const curva = (flap, pot) => { let d = ''; for (let v = Math.ceil(vs(flap)); v <= Math.min(V1, flap ? F.flaps[flap].vfe : V1); v++) { const f = caida(v, flap, pot); if (f < -1500) break; d += `${d ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(f).toFixed(1)}`; } return d; };
  const marcas = [];
  for (let v = Math.ceil(V0 / 10) * 10; v <= V1; v += 10) marcas.push(`<line x1="${X(v)}" x2="${X(v)}" y1="20" y2="170" class="apgr"/><text x="${X(v)}" y="182">${N(v)}</text>`);
  for (let f = -1500; f <= 1500; f += 500) marcas.push(`<line x1="30" x2="290" y1="${Y(f)}" y2="${Y(f)}" class="apgr${f ? '' : ' ap0'}"/><text x="26" y="${Y(f) + 3}" text-anchor="end">${f}</text>`);
  const sube = Math.round(caida(F.vy, 0, 1)), plano = Math.round(-caida(F.vbg * kM(), 0, 0));
  return `<div class="avficha"><b>${F.nombre}</b><small>${F.motor}</small>
    <table><tr><td>Matrícula</td><td><input class="avmatr" maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="EC-…" value="${CV().esc(matricula())}"> ${matricula() ? '<small>la que se dice por la radio</small>' : `<small>sin poner: por la radio sales como ${CV().radio?.miIndicativo?.() || 'EC-ABC'}</small>`}</td></tr><tr><td>Masa de vuelo</td><td><input class="avmasa" type="number" min="${F.vacio + 60}" max="${F.mtow}" step="10" value="${masa()}"> kg (vacío ${F.vacio}, máx. ${F.mtow})</td></tr>
    <tr><td>Pérdida</td><td>${F.flaps.map((f, i) => `flaps ${f.n}: ${T(vs(i))}`).join(' · ')}</td></tr>
    <tr><td>Vx · Vy</td><td>${T(F.vx)} · ${T(F.vy)}, sube unos ${sube} ft/min al nivel del mar</td></tr>
    <tr><td>Mejor planeo</td><td>${T(F.vbg * kM())}, fineza ${F.fineza}: baja ${plano} ft/min a ralentí</td></tr>
    <tr><td>Flaps</td><td>${F.flaps.slice(1).map(f => `${f.n} (${f.txt}) hasta ${T(f.vfe)}`).join(' · ')}</td></tr>
    <tr><td>Crucero · Vno · Vne</td><td>${N(F.crucero)} · ${N(F.vno)} · ${T(F.vne)}</td></tr>
    <tr><td>Motor</td><td>${F.rpm.max} rpm como mucho 5 min, ${F.rpm.continuo} en continuo, ralentí ${F.rpm.ralenti}. En crucero: ${F.rpm.tabla.slice(2, 6).map(t => `${T(t[0])} → ${t[1]} rpm, ${String(t[2]).replace('.', ',')} l/h`).join(' · ')}. Depósitos: ${F.combustible} L</td></tr>
    <tr><td>Circuito</td><td>${F.circ.alt} ft sobre el campo, a ${F.circ.lat} NM de la pista; viento en cola ${T(F.circ.vDw)}, base ${T(F.circ.vBase)}, final ${T(F.circ.vFin)} (umbral ${N(F.circ.vUmbral)})</td></tr></table>
    <svg class="avpolar" viewBox="0 0 300 190" role="img" aria-label="Polar: régimen vertical según la velocidad">${marcas.join('')}
      <path d="${curva(0, 0)}" class="apc a0"/><path d="${curva(1, 0)}" class="apc a1"/><path d="${curva(2, 0)}" class="apc a2"/><path d="${curva(0, 1)}" class="apc at"/>
      <text x="32" y="12" class="apl">ft/min y ${CV().uv.u} · a ralentí: <tspan class="a0">limpio</tspan> · <tspan class="a1">flaps 1</tspan> · <tspan class="a2">flaps 2</tspan> · <tspan class="at">todo gas</tspan></text></svg>
    <small class="avfuente">Datos: ${F.fuentes}</small></div>`;
}
if (localStorage.getItem('pistalibre-vel') == null) localStorage.setItem('pistalibre-vel', JSON.stringify(arcos()));
CV().aeronaves = {motorDe, get sinMotor() { return sinMotor; }, set sinMotor(v) { sinMotor = !!v; }, FICHAS, get actual() { return actual; }, elige, masa, ponMasa: kg => { localStorage.setItem(MKEY, String(kg)); },
  vs, resistencia, traccion, gasesPara, acelera, ias, tas, caida, mejorPlaneo, sinMotorBaja, arcos, fichaHtml, matricula, ponMatricula, G, KT};
}
