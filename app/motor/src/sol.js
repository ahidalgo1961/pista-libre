// Orto y ocaso (algoritmo de la NOAA, precisión de un minuto). Sin datos externos.
// Se usa el disco solar entero bajo el horizonte con refracción: altura −0,833°.

const rad = g => g * Math.PI / 180, deg = r => r * 180 / Math.PI;

/** {orto, ocaso} en ms UTC para el día UTC que contiene t_ms, en lat/lon. null si es día o noche polar. */
export function ortoOcaso(lat, lon, tMs) {
  const d0 = Date.UTC(new Date(tMs).getUTCFullYear(), new Date(tMs).getUTCMonth(), new Date(tMs).getUTCDate());
  const jd = d0 / 864e5 + 2440587.5 + 0.5 - lon / 360, T = (jd - 2451545) / 36525;     // mediodía local aproximado
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * T));
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(125.04 - 1934.136 * T));
  const dec = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqT = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  const cosH = (Math.cos(rad(90.833)) - Math.sin(rad(lat)) * Math.sin(rad(dec))) / (Math.cos(rad(lat)) * Math.cos(rad(dec)));
  if (cosH < -1 || cosH > 1) return null;
  const Hmin = 4 * deg(Math.acos(cosH)), mediodia = 720 - 4 * lon - eqT;            // minutos UTC
  return {orto: d0 + (mediodia - Hmin) * 6e4, ocaso: d0 + (mediodia + Hmin) * 6e4};
}
