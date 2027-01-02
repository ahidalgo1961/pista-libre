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
const MS6 = [{t: 'S-6ES con Rotax 582 o 503', d: 'En español, de CEDIMEX, 1998. Primera parte: características, límites y procedimientos', u: 'https://www.aviasport.com/RANS/Coyote_II/S6ES/Manual_usuario_S6.pdf'}, {t: 'S-6ES con Rotax 582 o 503', d: 'En español. Segunda parte: mantenimiento, inspección prevuelo y peso y centrado', u: 'https://www.aviasport.com/RANS/Coyote_II/S6ES/Manual_usuario_S6_2.pdf'}];
// culata (máximo, °C) y presión del combustible (mínima y máxima, bar): manual del operador del Rotax 912, 10.1.1 (UL) y 10.1.2 (ULS)
const ULS = {cht: 135, combP: [0.15, 0.4]}, UL = {cht: 150, combP: [0.15, 0.4]};
const FICHAS = [{
  id: 'a32', nombre: 'Aeroprakt A-32 Vixxen', corto: 'A-32', motor: 'Rotax 912 ULS · 100 CV (73,5 kW) · hélice tripala KievProp',
  // mtow: la masa a la que están dadas las velocidades y las distancias de la ficha, y lo más que admite el modelo. placa: la máxima de serie de TU avión (la placa del EC-HK6, 450 kg); se cambia en Mi avión
  mtow: 600, placa: 450, vacio: 320, masa: 440, combustible: 90, envergadura: 9.45, largo: 6.27,
  kw: 73.5, eta: [[65, 0.545], [105, 0.65]], tEst: 1650, ralenti: -60,   // η de la hélice según la velocidad (de paso fijo: rinde menos en subida que en crucero); ajustada a la subida del manual (827 ft/min a 65 kt y 600 kg) y a la velocidad máxima. Tracción estática (N): estimada
  vbg: 59, fineza: 13,                                     // mejor planeo 110 km/h (POH); fineza: estimada
  flaps: [{n: '0', txt: 'limpio', vs: 33, f: 1, vfe: 125}, {n: '1', txt: 'despegue / aproximación', vs: 30, f: 1.35, vfe: 81},
    {n: '2', txt: 'todo', vs: 27, f: 2.4, vfe: 70}],    // vs flaps 1 y vfe flaps 2: estimados
  vx: 54, vy: 65, va: 90, vno: 108, vne: 125, crucero: 95, vr: 40, flapsViento: 16,   // va y vno: estimados
  // Rotax 912 ULS. Límites: manual del operador de Rotax. Revoluciones, velocidad indicada en llano y consumo: tabla 5.4 del POH del A-32
  // (hélice KievProp ajustada a 5100 rpm en el despegue)
  rpm: {ralenti: 1400, continuo: 5500, max: 5800, estatico: 5100, reductora: 2.43, palas: 3,
    tabla: [[43, 3400, 6.9], [54, 3500, 7.2], [67, 3800, 8.5], [81, 4200, 10.5], [94, 4650, 13], [108, 5150, 16.9], [116, 5500, 21.5]],
    lhRal: 2.8, lhMax: 25,                                 // consumo al ralentí y a todo gas: estimados
    aceiteT: [50, 90, 110, 130], aceiteP: [0.8, 2, 5, 7], agua: 120, ...ULS},
  circ: {alt: 1000, lat: 0.8, fin: 0.9, vDw: 70, vBase: 60, vFin: 52, vUmbral: 49, flapDw: 1, flapFin: 2},
  // pista: [rodaje, distancia hasta (o desde) 15 m], en m, a 600 kg, al nivel del mar, en atmósfera estándar, sin viento y en pista dura
  // subida a todo gas a la Vy, a 600 kg: [lo que da el motor al nivel del mar, lo que se come la resistencia], en ft/min
  sub: [1303, 476], subF: 'Subida: 827 ft/min al nivel del mar a 600 kg y techo de 5000 m, del manual.',
  pista: {desp: [120, 319], aterr: [158, 404], f: 'Distancias del manual de vuelo del A-32 de 600 kg (A32-060): despegue, 120 m de rodaje y 319 m hasta 15 m; aterrizaje, 404 m desde 15 m, 158 m rodando. A nivel del mar, en atmósfera estándar y pista dura y lisa.'},
  fuentes: 'POH Aeroprakt A-32 (Vx 100 km/h, Vy 120 km/h, mejor planeo 110 km/h, aproximación ≥ 100 km/h con flaps 1, final 90 km/h con todo el flap); ' +
    'Foxbat Australia (pérdida limpio 33 kt, Vfe 81 kt, Vne 125 kt); fabricante (600 kg MTOW, 320 kg vacío). Motor: manual del operador del Rotax 912 (5800 rpm 5 min, 5500 rpm en continuo) y tabla de revoluciones y consumo del POH (90 L).',
  manuales: [{t: 'A-32 con Rotax 912 ULS', d: 'Manual del avión n.º 103, el que siguen esta app y la inspección prevuelo', u: 'https://www.foxbataircraft.com/wp-content/uploads/2017/04/A32-103-POH.pdf'}, {t: 'A-32 con Rotax 912 iS, de inyección', d: 'Manual del avión n.º 350', u: 'https://hangar50.com/wp-content/uploads/2025/06/A32-iS-350-POH-Rev-2.pdf'}]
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
    lhRal: 2.8, lhMax: 25, aceiteT: [50, 90, 110, 130], aceiteP: [0.8, 2, 5, 7], agua: 120, ...ULS},
  circ: {alt: 1000, lat: 0.8, fin: 0.9, vDw: 75, vBase: 64, vFin: 57, vUmbral: 53, flapDw: 1, flapFin: 2},
  sub: [1303, 364], subF: 'Subida: deducida del ejemplo publicado (654 ft/min a 580 kg, 5600 ft y 17 °C).',
  pista: {desp: [127, 274], aterr: [100, 248], f: 'Aterrizaje: tabla del manual del P92 Eaglet a 600 kg (285 m desde 15 m y 115 m rodando, en hierba compacta), pasada a pista dura. Despegue: el manual solo lo da en un gráfico; está deducido de su ejemplo (450 kg, 2900 ft, 15 °C: 253 m y 117 m), así que es menos seguro.'},   // velocidades del circuito: estimadas
  fuentes: 'manual de vuelo del P92 Eaglet con Rotax 912 ULS, 600 kg (pérdida, Vx, Vy, Vfe, Vno, Vne, rotación, mejor planeo y fineza 12,8, pesos, crucero y consumo a 75, 65 y 55 %). Hay muchas versiones del P92: comprueba el manual de la tuya. ' +
    'Estimados: velocidades del circuito, hélice y consumo a menos de 96 kt.',
  manuales: [{t: 'P92 Eaglet', d: 'Revisión 8, de 2021', u: 'https://www.abul.org.br/biblioteca/137.pdf'}, {t: 'P92 Echo Super', d: 'Rotax 912 ULS', u: 'https://www.sebring-aviation.com/images/docs/P92-echo%20super-manual.pdf'}, {t: 'P92 Classic Deluxe', d: 'Primera edición, de 2009', u: 'https://www.vliegclub-fryslan.nl/sites/default/files/Flight%20Manual%20PH-4M6.pdf'}]
}, {
  // Rans S-6ES Coyote II, el de la escuela de Robledillo. Dos motores: el 912 de cuatro tiempos y el 582 de dos. Fuentes: manual del usuario en español (CEDIMEX, S-6ES con 582 y 503, 1998),
  // manual de vuelo de Rans para el 912, características publicadas por Rans y tabla del distribuidor en España. Lo marcado «estimado» no viene en ellas
  id: 's6', modelo: 's6', nombre: 'Rans S-6ES Coyote II (912)', corto: 'Coyote II 912', motor: 'Rotax 912 UL · 80 CV (59,6 kW) · hélice de paso fijo',
  mtow: 465, vacio: 222, masa: 430, combustible: 49, envergadura: 10.5, largo: 6.09,
  kw: 59.6, eta: [[51, 0.59], [85, 0.62]], tEst: 1600, ralenti: -50,        // η y tracción estática: ajustadas a la subida (300 m/min) y al crucero publicados
  vbg: 52, fineza: 9,
  flaps: [{n: '0', txt: 'limpio', vs: 34, f: 1, vfe: 104}, {n: '1', txt: '11°', vs: 33, f: 1.2, vfe: 56}, {n: '2', txt: '30°', vs: 32, f: 1.8, vfe: 56}, {n: '3', txt: '43°, todo', vs: 30, f: 2.6, vfe: 56}],   // intermedias y f: estimadas
  vx: 42, vy: 51, va: 81, vno: 92, vne: 104, crucero: 80, vr: 33, flapsViento: 13, arco: [30, 35],
  rpm: {ralenti: 1400, continuo: 5500, max: 5800, estatico: 5000, reductora: 2.27, palas: 2,
    tabla: [[43, 3600, 7.5], [52, 3800, 8.5], [62, 4200, 10.5], [70, 4500, 12.3], [78, 4900, 14.5], [85, 5300, 18], [89, 5500, 21]],
    lhRal: 2.5, lhMax: 23, aceiteT: [50, 90, 110, 140], aceiteP: [0.8, 2, 5, 7], agua: 120, ...UL},
  circ: {alt: 1000, lat: 0.7, fin: 0.8, vDw: 62, vBase: 54, vFin: 48, vUmbral: 43, flapDw: 1, flapFin: 2},
  sub: [1518, 583], subF: 'Subida: 300 m/min (unos 985 ft/min) según la tabla del distribuidor, y 1.000 ft/min según Rans; aquí, algo menos.',
  pista: {desp: [58, 165], aterr: [76, 215], f: 'Rodaje de despegue (190 pies, 58 m) y de aterrizaje (250 pies, 76 m), los publicados por Rans. La distancia hasta 15 m no la dan: está estimada, con margen.'},
  fuentes: 'manual de vuelo de Rans para el S-6ES con Rotax 912 (Vne 120 mph, Vno 106, Va 93, Vfe 65), características de Rans (pérdida, pista, subida, planeo 9:1) y tabla del distribuidor en España (222 kg en vacío, 465 kg como mucho, 49 L). Motor: manual del operador del Rotax 912 UL. ' +
    'Estimados: velocidades de subida y del circuito, pérdidas intermedias, revoluciones y consumo por velocidad. Hay Coyote II con pesos y depósitos muy distintos: manda la documentación del tuyo.',
  manuales: MS6
}, {
  id: 's6-582', modelo: 's6', nombre: 'Rans S-6ES Coyote II (582)', corto: 'Coyote II 582', motor: 'Rotax 582 · 65 CV (48 kW) · dos tiempos · hélice bipala de madera',
  mtow: 400, vacio: 199, masa: 380, combustible: 42, envergadura: 10.5, largo: 6.09,
  kw: 48, eta: [[48, 0.6], [78, 0.65]], tEst: 1300, ralenti: -50,
  vbg: 48, fineza: 9,
  flaps: [{n: '0', txt: 'limpio', vs: 29, f: 1, vfe: 104}, {n: '1', txt: '11°', vs: 29, f: 1.2, vfe: 56}, {n: '2', txt: '30°', vs: 28, f: 1.8, vfe: 56}, {n: '3', txt: '43°, todo', vs: 24, f: 2.6, vfe: 56}],
  vx: 39, vy: 48, va: 74, vno: 80, vne: 104, crucero: 70, vr: 30, flapsViento: 13, arco: [24, 35],
  rpm: {dosT: true, ralenti: 2000, continuo: 6500, max: 6800, estatico: 6000, reductora: 2.58, palas: 2,
    tabla: [[40, 4400, 10], [48, 4700, 11], [55, 4900, 12.5], [62, 5250, 14.5], [70, 5700, 17.5], [78, 6150, 21.8], [83, 6500, 26]],
    lhRal: 3, lhMax: 27, aceiteT: null, aceiteP: null, agua: 80, aguaMin: 65},      // (el aceite va mezclado con la gasolina: ni temperatura ni presión)
  circ: {alt: 1000, lat: 0.7, fin: 0.8, vDw: 58, vBase: 50, vFin: 43, vUmbral: 39, flapDw: 1, flapFin: 2},
  sub: [1440, 542], subF: 'Subida: 900 ft/min según Rans, con el 582.',
  pista: {desp: [50, 160], aterr: [76, 210], f: 'Rodaje de despegue (160 pies, 49 m) y de aterrizaje (250 pies, 76 m), los publicados por Rans. La distancia hasta 15 m no la dan: está estimada, con margen.'},
  fuentes: 'manual del usuario del S-6ES con Rotax 582, de CEDIMEX, 1998 (pérdidas, Vx 45 mph, Vy 55, Va 85, Vno 92, Vne 120, Vfe 65, pesos, 42 L y velocidades de aproximación) y características de Rans (pista, subida, planeo 9:1, 21,8 l/h al 85 %). Motor: 6500 rpm en continuo, 6800 como mucho y agua entre 65 y 80 °C. ' +
    'Estimados: mejor planeo, revoluciones y consumo a las demás velocidades. El manual pone 400 kg como máximo; hay otros con más: manda la documentación del tuyo.',
  manuales: MS6
}];
const KEY = 'pistalibre-avion', MKEY = 'pistalibre-avion-masa', XKEY = 'pistalibre-avion-maxima';
const ficha = id => FICHAS.find(f => f.id === id) || FICHAS[0];
let actual = ficha(localStorage.getItem(KEY));
// la masa máxima de tu avión, la de su placa y sus papeles: dos aviones del mismo modelo pueden tenerla distinta. Nunca más que la del modelo
const maximas = () => { try { return JSON.parse(localStorage.getItem(XKEY) || '{}') || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const maxima = () => Math.max(actual.vacio + 60, Math.min(actual.mtow, +maximas()[actual.id] || actual.placa || actual.mtow));
const masa = () => Math.max(actual.vacio + 60, Math.min(maxima(), +localStorage.getItem(MKEY) || actual.masa));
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
// rendimiento de la hélice: un número, o dos puntos [kt, η] entre los que cambia en línea recta (y por debajo del primero sigue bajando)
const rinde = vt => { const e = actual.eta; if (typeof e === 'number') return e; const [a, b] = e; return Math.max(0.3, Math.min(b[1], a[1] + (b[1] - a[1]) * (vt - a[0]) / (b[0] - a[0]))); };
// tracción con el mando de gases «pot» (0 ralentí … 1 todo) a una velocidad verdadera (kt) y altitud (ft)
function traccion(pot, vt, ft) {
  if (sinMotor) pot = 0;
  const s = sigmaP(ft), P = actual.kw * 1000 * (s - 0.12) / 0.88;                // la potencia baja con la densidad
  const max = Math.min(actual.tEst * s, rinde(vt) * P / Math.max(1, vt * KT));
  return pot * max + (1 - pot) * actual.ralenti;
}
// Las revoluciones y el consumo: en llano, los de la tabla del manual; con más o menos gases de los que hacen falta para ir en llano a esa
// velocidad, suben hacia las de todo gas (más cuanto más corre el aire por la hélice) o bajan hacia las del ralentí
let sinMotor = false;
const enTabla = (T, v, c) => { if (v <= T[0][0]) return T[0][c]; for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[c] + (b[c] - a[c]) * (v - a[0]) / (b[0] - a[0]); } const a = T.at(-2), b = T.at(-1); return b[c] + (b[c] - a[c]) * (v - b[0]) / (b[0] - a[0]); };
function motorDe(pot, vt, ft) {
  const R = actual.rpm, v = Math.max(0, ias(vt, ft)), T0 = R.tabla[0], q = (v / 116) ** 2; if (sinMotor) return {rpm: v > 55 ? 900 : 0, lh: 0};
  const pL = v < 30 ? 0.12 : Math.max(0.08, Math.min(0.96, gasesPara(resistencia(v, 0, 1), vt, ft))), rL = v < T0[0] ? R.ralenti + (T0[1] - R.ralenti) * (v / T0[0]) ** 0.7 * 0.55 + 500 : enTabla(R.tabla, v, 1), lL = v < T0[0] ? T0[2] * 0.8 : enTabla(R.tabla, v, 2);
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
// (si el manual da los suyos, los del manual)
const todo = () => actual.flaps.length - 1;
const arcos = () => ({vs0: actual.arco?.[0] ?? Math.round(vs(todo())), vs1: actual.arco?.[1] ?? Math.round(vs(0)), vfe: actual.flaps[todo()].vfe, vno: actual.vno, vne: actual.vne});
// tasa de descenso (ft/min) planeando a ralentí a una velocidad indicada (para el gráfico de la polar)
function caida(v, flap = 0, pot = 0, ft = 0) {
  const vt = tas(v, ft), W = masa() * G, D = resistencia(v, flap), T = traccion(pot, vt, ft);
  return (T - D) / W * vt * KT / 0.3048 * 60;
}
// para planear con el motor parado: la mejor velocidad (indicada) y lo que se baja a ella (ft/min, negativo)
const mejorPlaneo = () => actual.vbg * kM();
function sinMotorBaja(v, ft) { const X = CV().aeronaves, a = X.sinMotor; X.sinMotor = true; try { return caida(v, 0, 0, ft); } finally { X.sinMotor = a; } }
// ---------- la matrícula de cada avión: la misma para la radio, el tráfico y la ficha ----------
const RKEY = 'pistalibre-matriculas', RADIO = 'pistalibre-radio-yo', lsJ = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const norma = t => { const x = String(t || '').toUpperCase().replace(/[^A-Z0-9-]/g, ''); return /^EC[A-Z0-9]{3}$/.test(x) ? `EC-${x.slice(2)}` : x; };
const matricula = () => lsJ(RKEY)[actual.id] || '';
function ponMatricula(t) { const m = lsJ(RKEY), x = norma(t); if (x) m[actual.id] = x; else delete m[actual.id]; localStorage.setItem(RKEY, JSON.stringify(m)); localStorage.setItem(RADIO, x); document.dispatchEvent(new CustomEvent('matricula')); return x; }
// la primera vez: la que hubiera en la radio o, si no, la que se puso en los ajustes de tráfico («Mi avión»)
if (localStorage.getItem(RKEY) == null) { const r = norma(localStorage.getItem(RADIO)), t = norma(lsJ('pistalibre-trafico').yo), x = r && r !== 'EC-ABC' ? r : /^[A-Z]{1,2}-[A-Z0-9]{3,4}$/.test(t) ? t : ''; if (x) ponMatricula(x); else localStorage.setItem(RKEY, '{}'); }
// la ficha en HTML (con la polar: régimen vertical frente a velocidad, a ralentí y a todo gas)
function fichaHtml() {
  const F = actual, T = v => CV().uv.txt(v), N = v => CV().uv.v(v);
  const V0 = Math.ceil(vs(todo())), V1 = F.vne, X = v => 30 + (v - V0) / (V1 - V0) * 260, Y = f => 20 + (1500 - f) / 3000 * 150;
  const curva = (flap, pot) => { let d = ''; for (let v = Math.ceil(vs(flap)); v <= Math.min(V1, flap ? F.flaps[flap].vfe : V1); v++) { const f = caida(v, flap, pot); if (f < -1500) break; d += `${d ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(f).toFixed(1)}`; } return d; };
  const marcas = [];
  for (let v = Math.ceil(V0 / 10) * 10; v <= V1; v += 10) marcas.push(`<line x1="${X(v)}" x2="${X(v)}" y1="20" y2="170" class="apgr"/><text x="${X(v)}" y="182">${N(v)}</text>`);
  for (let f = -1500; f <= 1500; f += 500) marcas.push(`<line x1="30" x2="290" y1="${Y(f)}" y2="${Y(f)}" class="apgr${f ? '' : ' ap0'}"/><text x="26" y="${Y(f) + 3}" text-anchor="end">${f}</text>`);
  const sube = Math.round(caida(F.vy, 0, 1)), plano = Math.round(-caida(F.vbg * kM(), 0, 0));
  return `<div class="avficha"><b>${F.nombre}</b><small>${F.motor}</small>
    <table><tr><td>Pérdida</td><td>${F.flaps.map((f, i) => `flaps ${f.n}: ${T(vs(i))}`).join(' · ')}</td></tr>
    <tr><td>Vx · Vy</td><td>${T(F.vx)} · ${T(F.vy)}, sube unos ${sube} ft/min al nivel del mar</td></tr>
    <tr><td>Mejor planeo</td><td>${T(F.vbg * kM())}, fineza ${F.fineza}: baja ${plano} ft/min a ralentí</td></tr>
    <tr><td>Flaps</td><td>${F.flaps.slice(1).map(f => `${f.n} (${f.txt}) hasta ${T(f.vfe)}`).join(' · ')}</td></tr>
    <tr><td>Crucero · Vno · Vne</td><td>${N(F.crucero)} · ${N(F.vno)} · ${T(F.vne)}</td></tr>
    <tr><td>Motor</td><td>${F.rpm.max} rpm como mucho 5 min, ${F.rpm.continuo} en continuo, ralentí ${F.rpm.ralenti}. En crucero: ${F.rpm.tabla.slice(2, 6).map(t => `${T(t[0])} → ${t[1]} rpm, ${String(t[2]).replace('.', ',')} l/h`).join(' · ')}. Depósitos: ${F.combustible} L</td></tr>
    <tr><td>Circuito</td><td>${F.circ.alt} ft sobre el campo, a ${String(F.circ.lat).replace('.', ',')} NM de la pista; viento en cola ${T(F.circ.vDw)}, base ${T(F.circ.vBase)}, final ${T(F.circ.vFin)} (umbral ${N(F.circ.vUmbral)})</td></tr></table>
    <svg class="avpolar" viewBox="0 0 300 190" role="img" aria-label="Polar: régimen vertical según la velocidad">${marcas.join('')}
      <path d="${curva(0, 0)}" class="apc a0"/><path d="${curva(1, 0)}" class="apc a1"/><path d="${curva(todo(), 0)}" class="apc a2"/><path d="${curva(0, 1)}" class="apc at"/>
      <text x="32" y="12" class="apl">ft/min y ${CV().uv.u} · a ralentí: <tspan class="a0">limpio</tspan> · <tspan class="a1">flaps 1</tspan> · <tspan class="a2">flaps ${F.flaps[todo()].n}</tspan> · <tspan class="at">todo gas</tspan></text></svg>
    <button type="button" class="btn small" data-manualvuelo="${F.id}" title="El de tu avión y los publicados">Manual de vuelo</button>
    <small class="avfuente">Datos: ${F.fuentes}</small></div>`;
}
if (localStorage.getItem('pistalibre-vel') == null) localStorage.setItem('pistalibre-vel', JSON.stringify(arcos()));
CV().aeronaves = {motorDe, consumo: (vt, ft) => enTabla(actual.rpm.tabla, Math.max(actual.rpm.tabla[0][0], ias(vt, ft)), 2),      // (L/h en llano a esa velocidad verdadera, de la tabla del manual)
   get sinMotor() { return sinMotor; }, set sinMotor(v) { sinMotor = !!v; }, FICHAS, get actual() { return actual; }, elige, maxima, ponMaxima: kg => { localStorage.setItem(XKEY, JSON.stringify({...maximas(), [actual.id]: Math.round(kg)})); }, masa, ponMasa: kg => { localStorage.setItem(MKEY, String(kg)); },
  vs, resistencia, traccion, gasesPara, acelera, ias, tas, caida, mejorPlaneo, sinMotorBaja, arcos, fichaHtml, matricula, ponMatricula, G, KT};
}
