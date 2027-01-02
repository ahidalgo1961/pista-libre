// Declinación magnética con el World Magnetic Model WMM2025 (válido del 01/01/2025 al 01/01/2030).
//
// Algoritmo estándar de NOAA/BGS (informe técnico «The US/UK World Magnetic Model for 2025-2030»):
// armónicos esféricos de grado 12 con funciones de Legendre semi-normalizadas de Schmidt,
// coordenadas geodésicas WGS84 → geocéntricas esféricas, coeficientes llevados a la fecha
// con la variación secular lineal desde la época 2025.0, y giro final del vector al marco geodésico.
//
// Módulo puro: sin dependencias ni imports de Node; vale igual en el navegador.
//
// COEFICIENTES: copiados tal cual del fichero oficial WMM.COF (cabecera «2025.0 WMM-2025 11/13/2024»)
// del zip WMM2025COF de NOAA/NCEI:
//   https://www.ncei.noaa.gov/sites/default/files/2024-12/WMM2025COF.zip
//   (enlazado desde https://www.ncei.noaa.gov/products/world-magnetic-model)
//   SHA-256 del zip: 2e76569370d081f2cd7919490218bd094ca9afde347b198eff5621e0af460d03
// Descargado el 24/12/2026. El WMM es obra del Gobierno de EE. UU. (NOAA/NCEI) y del BGS:
// dominio público en EE. UU., de libre uso.
// Columnas: n, m, g (nT), h (nT), gdot (nT/año), hdot (nT/año).

const EPOCA = 2025.0;
const FIN_VALIDEZ = 2030.0;
const N_MAX = 12;

const COEF = [
  [1, 0, -29351.8, 0.0, 12.0, 0.0],
  [1, 1, -1410.8, 4545.4, 9.7, -21.5],
  [2, 0, -2556.6, 0.0, -11.6, 0.0],
  [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8.0, -12.1],
  [3, 0, 1361.0, 0.0, -1.3, 0.0],
  [3, 1, -2404.1, -56.6, -4.2, 4.0],
  [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1],
  [4, 0, 895.0, 0.0, -1.6, 0.0],
  [4, 1, 799.5, 278.6, -2.4, -1.1],
  [4, 2, 55.7, -133.9, -6.0, 4.1],
  [4, 3, -281.1, 212.0, 5.6, 1.6],
  [4, 4, 12.1, -375.6, -7.0, -4.4],
  [5, 0, -233.2, 0.0, 0.6, 0.0],
  [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0.0, 2.2],
  [5, 3, -138.7, -122.9, 0.6, 0.4],
  [5, 4, -142.0, 43.0, 2.2, 1.7],
  [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0.0, -0.2, 0.0],
  [6, 1, 63.8, -18.4, -0.4, 0.3],
  [6, 2, 76.9, 16.8, 0.9, -1.6],
  [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9],
  [6, 5, 14.9, 10.9, 0.3, 0.7],
  [6, 6, -60.7, 72.7, 0.9, 0.9],
  [7, 0, 79.5, 0.0, -0.0, 0.0],
  [7, 1, -77.0, -48.9, -0.1, 0.6],
  [7, 2, -8.8, -14.4, -0.1, 0.5],
  [7, 3, 59.3, -1.0, 0.5, -0.8],
  [7, 4, 15.8, 23.4, -0.1, 0.0],
  [7, 5, 2.5, -7.4, -0.8, -1.0],
  [7, 6, -11.1, -25.1, -0.8, 0.6],
  [7, 7, 14.2, -2.3, 0.8, -0.2],
  [8, 0, 23.2, 0.0, -0.1, 0.0],
  [8, 1, 10.8, 7.1, 0.2, -0.2],
  [8, 2, -17.5, -12.6, 0.0, 0.5],
  [8, 3, 2.0, 11.4, 0.5, -0.4],
  [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5],
  [8, 6, 15.0, 0.7, 0.2, -0.6],
  [8, 7, -16.8, -5.2, -0.0, 0.3],
  [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0.0, -0.0, 0.0],
  [9, 1, 7.8, -24.8, -0.1, -0.3],
  [9, 2, 3.0, 12.2, 0.1, 0.3],
  [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3],
  [9, 5, -13.1, -5.2, 0.0, 0.2],
  [9, 6, 2.4, 7.2, 0.3, -0.1],
  [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4],
  [9, 9, -12.9, 10.0, -0.1, 0.1],
  [10, 0, -1.3, 0.0, 0.1, 0.0],
  [10, 1, -6.4, 3.3, 0.0, 0.0],
  [10, 2, 0.2, 0.0, 0.1, -0.0],
  [10, 3, 2.0, 2.4, 0.1, -0.2],
  [10, 4, -1.0, 5.3, -0.0, 0.1],
  [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0.0, 0.1],
  [10, 7, 1.5, -4.2, -0.1, 0.0],
  [10, 8, 0.9, -3.8, -0.1, -0.1],
  [10, 9, -2.7, 0.9, -0.0, 0.2],
  [10, 10, -3.9, -9.1, -0.0, -0.0],
  [11, 0, 2.9, 0.0, 0.0, 0.0],
  [11, 1, -1.5, 0.0, -0.0, -0.0],
  [11, 2, -2.5, 2.9, 0.0, 0.1],
  [11, 3, 2.4, -0.6, 0.0, -0.0],
  [11, 4, -0.6, 0.2, 0.0, 0.1],
  [11, 5, -0.1, 0.5, -0.1, -0.0],
  [11, 6, -0.6, -0.3, 0.0, -0.0],
  [11, 7, -0.1, -1.2, -0.0, 0.1],
  [11, 8, 1.1, -1.7, -0.1, -0.0],
  [11, 9, -1.0, -2.9, -0.1, 0.0],
  [11, 10, -0.2, -1.8, -0.1, 0.0],
  [11, 11, 2.6, -2.3, -0.1, 0.0],
  [12, 0, -2.0, 0.0, 0.0, 0.0],
  [12, 1, -0.2, -1.3, 0.0, -0.0],
  [12, 2, 0.3, 0.7, -0.0, 0.0],
  [12, 3, 1.2, 1.0, -0.0, -0.1],
  [12, 4, -1.3, -1.4, -0.0, 0.1],
  [12, 5, 0.6, -0.0, -0.0, -0.0],
  [12, 6, 0.6, 0.6, 0.1, -0.0],
  [12, 7, 0.5, -0.1, -0.0, -0.0],
  [12, 8, -0.1, 0.8, 0.0, 0.0],
  [12, 9, -0.4, 0.1, 0.0, -0.0],
  [12, 10, -0.2, -1.0, -0.1, -0.0],
  [12, 11, -1.3, 0.1, -0.0, 0.0],
  [12, 12, -0.7, 0.2, -0.1, -0.1],
];

// Elipsoide WGS84 y radio de referencia del modelo (km).
const A_WGS84 = 6378.137;
const F_WGS84 = 1 / 298.257223563;
const E2 = F_WGS84 * (2 - F_WGS84);
const R_REF = 6371.2;
const RAD = Math.PI / 180;
const FT_A_KM = 0.0003048;

// Tablas g, h, gdot, hdot indexadas [n][m].
const tabla = () => Array.from({length: N_MAX + 1}, () => new Float64Array(N_MAX + 1));
const G = tabla(), H = tabla(), GD = tabla(), HD = tabla();
for (const [n, m, g, h, gd, hd] of COEF) { G[n][m] = g; H[n][m] = h; GD[n][m] = gd; HD[n][m] = hd; }

// Factores de Schmidt que pasan de la normalización de Gauss a la semi-normalizada de Schmidt.
const S = tabla();
S[0][0] = 1;
for (let n = 1; n <= N_MAX; n++) {
  S[n][0] = S[n - 1][0] * (2 * n - 1) / n;
  for (let m = 1; m <= n; m++) S[n][m] = S[n][m - 1] * Math.sqrt((n - m + 1) * (m === 1 ? 2 : 1) / (n + m));
}

/** Milisegundos UTC → año decimal (2027.0 = 01/01/2027 00:00 UTC). */
export function anioDecimal(fechaMs) {
  const y = new Date(fechaMs).getUTCFullYear();
  const ini = Date.UTC(y, 0, 1), fin = Date.UTC(y + 1, 0, 1);
  return y + (fechaMs - ini) / (fin - ini);
}

/**
 * Componentes geodésicas del campo (nT): X norte, Y este, Z abajo.
 * Falla en voz alta si la fecha está fuera de la validez del WMM2025 o los datos no son números.
 */
export function campo(lat, lon, alt_ft, fechaMs) {
  for (const [k, v] of Object.entries({lat, lon, alt_ft, fechaMs})) {
    if (!Number.isFinite(v)) throw new TypeError(`magnetico: ${k} no es un número (${v})`);
  }
  if (lat < -90 || lat > 90) throw new RangeError(`magnetico: latitud fuera de rango (${lat})`);
  const t = anioDecimal(fechaMs);
  if (t < EPOCA || t > FIN_VALIDEZ) throw new RangeError(`magnetico: fecha ${t.toFixed(3)} fuera de la validez del WMM2025 (2025,0–2030,0)`);
  const dt = t - EPOCA;
  const h = alt_ft * FT_A_KM;

  // Geodésica → geocéntrica esférica.
  const phi = lat * RAD, lam = lon * RAD;
  const sphi = Math.sin(phi), cphi = Math.cos(phi);
  const rc = A_WGS84 / Math.sqrt(1 - E2 * sphi * sphi);
  const xp = (rc + h) * cphi, zp = (rc * (1 - E2) + h) * sphi;
  const r = Math.hypot(xp, zp);
  const phic = Math.asin(zp / r); // latitud geocéntrica
  const ct = Math.sin(phic), st = Math.cos(phic); // cos y sen de la colatitud

  // Legendre (Gauss) y su derivada respecto a la colatitud.
  const P = tabla(), dP = tabla();
  P[0][0] = 1;
  for (let n = 1; n <= N_MAX; n++) {
    for (let m = 0; m <= n; m++) {
      if (n === m) {
        P[n][m] = st * P[n - 1][m - 1];
        dP[n][m] = st * dP[n - 1][m - 1] + ct * P[n - 1][m - 1];
      } else if (n === 1) {
        P[n][m] = ct * P[n - 1][m];
        dP[n][m] = ct * dP[n - 1][m] - st * P[n - 1][m];
      } else {
        const k = n - 2 >= m ? ((n - 1) ** 2 - m * m) / ((2 * n - 1) * (2 * n - 3)) : 0;
        const p2 = n - 2 >= m ? P[n - 2][m] : 0, dp2 = n - 2 >= m ? dP[n - 2][m] : 0;
        P[n][m] = ct * P[n - 1][m] - k * p2;
        dP[n][m] = ct * dP[n - 1][m] - st * P[n - 1][m] - k * dp2;
      }
    }
  }

  // Suma armónica en el marco geocéntrico (X' norte, Y' este, Z' abajo).
  let xs = 0, ys = 0, zs = 0;
  for (let n = 1; n <= N_MAX; n++) {
    const ar = (R_REF / r) ** (n + 2);
    for (let m = 0; m <= n; m++) {
      const g = G[n][m] + dt * GD[n][m], hh = H[n][m] + dt * HD[n][m];
      const cm = Math.cos(m * lam), sm = Math.sin(m * lam);
      const p = S[n][m] * P[n][m], dp = S[n][m] * dP[n][m];
      const a = g * cm + hh * sm;
      xs += ar * a * dp;                       // −∂/∂φ' = +∂/∂θ
      ys += ar * m * (g * sm - hh * cm) * p;   // se divide por cos φ' al final
      zs -= (n + 1) * ar * a * p;
    }
  }
  if (st < 1e-10) throw new RangeError('magnetico: en el polo geográfico la declinación no está definida');
  ys /= st;

  // Giro al marco geodésico (Y no cambia).
  const psi = phic - phi;
  return {x: xs * Math.cos(psi) - zs * Math.sin(psi), y: ys, z: xs * Math.sin(psi) + zs * Math.cos(psi), anio: t};
}

/** Declinación magnética en grados (positiva = Este) en lat/lon WGS84, altura en pies y fecha en ms UTC. */
export function declinacion(lat, lon, alt_ft, fechaMs) {
  const {x, y} = campo(lat, lon, alt_ft, fechaMs);
  return Math.atan2(y, x) / RAD;
}
