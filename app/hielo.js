{
// Punto de rocío, lo que falta para condensar y riesgo de engelamiento, en toda la app.
// · Carburador: el diagrama de temperatura y punto de rocío del folleto GA 5 «Piston Engine Icing» de EGAST/EASA (pág. 8), el mismo de la CAA británica
//   (Safety Sense 14). Los bordes de sus cuatro zonas están leídos de la figura cada 2 °C, con un error de medio grado, que se les suma por prudencia. Vale para «un motor de pistón típico».
// · Avión: los umbrales de temperatura y humedad del algoritmo del NAWAU (servicio meteorológico de EE. UU.), a partir de Schultz y Politovich (1992), tomados
//   de la tabla 1 de DTIC ADA324028. Dicen dónde es favorable el aire: hielo hay si además estás dentro de una nube o te llueve.
const CV = () => window.CV, R0 = Math.round, ft100 = v => (R0(v / 100) * 100).toLocaleString('es-ES', {useGrouping: 'always'}), n1 = v => (R0(v * 10) / 10).toLocaleString('es-ES', {useGrouping: 'always'}), gr = v => `${v < -0.5 ? '−' : ''}${Math.abs(R0(v))}`;
// zonas, de más a menos grave: [borde de abajo, borde de arriba] como [temperatura, rocío]; por arriba el tope es la saturación, salvo lo que se indica
const ZONAS = [
  [4, [[0, -.2], [2, .3], [4, 1.1], [6, 1.8], [8, 2.6], [10, 3.8], [12, 5], [14, 6.5], [16, 8.8], [17.1, 12]], [[15.7, 15.7], [16, 15], [17.1, 12]]],
  [3, [[-4.1, -4.1], [-2, -3.6], [0, -3.2], [2, -2.7], [4, -2], [6, -1.2], [8, -.5], [10, .5], [12, 1.4], [14, 2.5], [16, 3.7], [18, 5], [20, 6.7], [22, 8.4], [24, 10.6], [26, 14.3], [26.6, 17]], [[23.3, 23.3], [24, 22.6], [26, 19.5], [26.6, 17]]],
  [2, [[-7.4, -7.4], [-6, -7.2], [-4, -6.9], [-2, -6.5], [0, -6], [2, -5.4], [4, -4.8], [6, -4], [8, -3.3], [10, -2.3], [12, -1.5], [14, -.6], [16, .4], [18, 1.6], [20, 2.9], [22, 4.1], [24, 5.6], [26, 7.3], [28, 9.2], [30, 11.7], [32, 15], [32.8, 19]], [[27.7, 27.7], [28, 27.4], [30, 25.3], [32, 22.5], [32.8, 19]]],
  [1, [[-14.4, -14.4], [-12, -14], [-10, -13.5], [-8, -12.9], [-6, -12.3], [-4, -11.7], [-2, -11], [0, -10.4], [2, -9.6], [4, -8.7], [6, -7.8], [8, -6.9], [10, -5.8], [12, -4.9], [14, -4], [16, -2.9], [18, -1.7], [20, -.4], [22, .7], [24, 2.1], [26, 3.6], [28, 5.1], [30, 6.9], [32, 8.8], [34, 11.2], [36, 14.4], [37.3, 19.5]], [[30, 30], [32, 28.6], [34, 26.7], [36, 24.1], [37.3, 19.5]]]];
const CARB = [
  {n: 0, c: 'poco', t: 'poco probable', l: 'Hielo en el carburador poco probable'},
  {n: 1, c: 'leve', t: 'leve', l: 'Hielo leve en el carburador'},
  {n: 2, c: 'desc', t: 'grave al bajar', l: 'Hielo grave en el carburador con poca potencia, al bajar'},
  {n: 3, c: 'mod', t: 'moderado; grave al bajar', corto: 'moderado', l: 'Hielo moderado en el carburador en crucero, y grave con poca potencia, al bajar'},
  {n: 4, c: 'grave', t: 'grave', l: 'Hielo grave en el carburador con cualquier potencia'}];
const CEL = [{n: 0, c: 'poco', t: 'no'}, {n: 1, c: 'desc', t: 'posible en nube'}, {n: 2, c: 'grave', t: 'probable en nube'}, {n: 3, c: 'grave', t: 'lluvia engelante'}];
const en = (L, t) => { if (t < L[0][0] || t > L.at(-1)[0]) return null; const k = Math.max(1, L.findIndex(p => p[0] >= t)), [a, b] = [L[k - 1], L[k]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1); };
const vale = (...v) => v.every(x => x != null && Number.isFinite(+x));
// riesgo en el carburador con esa temperatura y ese punto de rocío (°C); null, si falta alguno
function carb(T, Td) {
  if (!vale(T, Td)) return null; const d = Math.min(+T, +Td);
  for (const [n, abajo, arriba] of ZONAS) { const lo = en(abajo, +T); if (lo != null && d >= lo - 0.5 && d <= (en(arriba, +T) ?? +T) + 0.5) return CARB[n]; }
  return CARB[0];
}
// riesgo en el avión: temperatura (°C), humedad relativa (%), altura sobre el suelo (m), lluvia (mm/h) y si hay aire por encima de 0 °C más arriba
function celula(T, hr, h, lluvia = 0, calienteArriba = false) {
  if (!vale(T, hr)) return null; if (T >= 0) return CEL[0];
  if (lluvia >= 0.1 && calienteArriba) return CEL[3];
  if (h < 900 ? T > -20 && hr > 86 : T > -14 && T < -1 && hr > 75) return CEL[2];
  return CEL[T > -19 && hr > 60 ? 1 : 0];
}
const humedad = (T, Td) => 100 * Math.exp(17.625 * Td / (243.04 + Td) - 17.625 * T / (243.04 + T));
const rocio = (T, hr) => { const g = Math.log(Math.max(1, Math.min(100, hr)) / 100) + 17.625 * T / (243.04 + T); return 243.04 * g / (17.625 - g); };
// lo cerca que está el aire de condensar: {d (grados que faltan), base (ft sobre el sitio), n, t}. La base, a 400 ft por cada grado (125 m), es la de los cúmulos: sirve con el aire mezclado, de día
function condensa(T, Td) {
  if (!vale(T, Td)) return null; const d = Math.max(0, T - Td);
  return {d, base: d * 410, n: d <= 1 ? 2 : d <= 2.5 ? 1 : 0, t: d <= 1 ? 'el aire está casi saturado: niebla o nube pegada al suelo' : d <= 2.5 ? 'cerca de condensar: vigila la niebla y las nubes bajas' : 'con margen'};
}
const chip = (x, t) => x ? `<span class="hie ${x.c}" title="${t || x.l || ''}">${x.t}</span>` : '–';
// el aire de un sitio con todo: vientos.js da temperatura, rocío, humedad y altura; aquí se añade el riesgo
const con = a => a && a.td != null ? {...a, carb: carb(a.t, a.td), cel: celula(a.t, a.hr, a.sobre, a.lluvia, a.calor)} : null;
const punto = (lat, lon, ms, ft, elev) => con(CV().vientos?.aire?.(lat, lon, ms, ft, elev));

// ---------- en vuelo (y en el simulador): un aviso cuando entras en aire de riesgo, y no se repite hasta 20 minutos después (el del carburador, una hora: en invierno es lo normal) ----------
const dicho = {}; let ult = null;
function ahora() {
  const s = CV().simEstado?.(), g = !s && CV().gpsOn && CV().gpsPos && Date.now() - CV().gpsPos.t < 60e3 ? CV().gpsPos : null, a = s || g; if (!a || a.alt == null || s?.suelo) return null;
  const x = punto(a.lat, a.lon, Date.now(), a.alt), N = x && CV().vientos.nubes(a.lat, a.lon, Date.now()), m = a.alt * 0.3048; if (!x) return null;
  return {...x, alt: a.alt, gs: a.gs ?? s?.tas ?? 0, vs: a.vs ?? 0, nube: Math.max(0, ...(N?.layers || []).filter(c => m >= c.lo && m <= c.hi).map(c => c.c))};
}
function avisa(k, corto, voz) {
  if (Date.now() - (dicho[k] || 0) < (k === 'cel' ? 20 : 60) * 60e3) return; dicho[k] = Date.now(); CV().toast(corto, 9000, k === 'cel' ? {grave: 'hielo', vale: () => !!ult?.cel?.n} : {ojo: 'hielo'}); CV().voz?.di(voz, {tipo: 'copiloto', sinSub: true}); CV().log?.('hielo', corto, 1);
}
function vigila() {
  const x = ult = ahora(); if (!x || !(x.gs > 30)) return; const q = `${gr(x.t)} °C a ${ft100(x.alt)} ft`;
  if (x.cel?.n === 3) avisa('cel', `Lluvia engelante posible: ${q}. Sal de aquí ya: da la vuelta o ve hacia aire más cálido.`, 'Atención: posible lluvia engelante. Da la vuelta.');
  else if (x.cel?.n && x.nube >= 50) avisa('cel', `Hielo en el avión ${x.cel.n > 1 ? 'probable' : 'posible'}: ${q}, y la previsión da nube a tu altitud. Sal de la nube o baja, si el terreno te deja.`, `Atención: hielo ${x.cel.n > 1 ? 'probable' : 'posible'} en el avión si entras en nube.`);
  if (x.carb?.n === 4) avisa('carb', `Hielo grave en el carburador posible con cualquier potencia: ${q}, rocío ${gr(x.td)} °C. Si pierde vueltas o tiembla, calefacción del carburador, si la llevas.`, 'Riesgo de hielo en el carburador.');
  else if (x.carb?.n >= 2 && x.vs < -250) avisa('carb', `Al bajar con poca potencia, riesgo de hielo grave en el carburador: ${q}, rocío ${gr(x.td)} °C. Calefacción antes de reducir, si la llevas.`, 'Bajando: riesgo de hielo en el carburador.');
}
setInterval(vigila, 20e3);
CV().hielo = {carb, celula, condensa, humedad, rocio, chip, con, punto, ahora: () => ult, vigila, gr, n1, CARB, CEL, _dicho: dicho};
}
