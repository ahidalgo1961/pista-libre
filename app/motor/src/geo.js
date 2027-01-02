// Geometría sobre la esfera, en millas náuticas y grados. Sin dependencias.

export const R_NM = 3440.065;            // radio medio de la Tierra en NM
export const FT_POR_M = 3.28084;
const rad = g => g * Math.PI / 180, deg = r => r * 180 / Math.PI;

/** Distancia ortodrómica en NM entre {lat, lon} y {lat, lon}. */
export function distNm(a, b) {
  const p1 = rad(a.lat), p2 = rad(b.lat), dp = p2 - p1, dl = rad(b.lon - a.lon);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo verdadero inicial de a hacia b, en grados 0–360. */
export function rumbo(a, b) {
  const p1 = rad(a.lat), p2 = rad(b.lat), dl = rad(b.lon - a.lon);
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Punto a fracción f (0–1) del camino de a a b (interpolación lineal en grados: válida para tramos cortos). */
export const entre = (a, b, f) => ({lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f});

/** ¿Está el punto dentro del anillo [[lat, lon], …]? (regla del rayo) */
export function dentroAnillo(lat, lon, anillo) {
  let d = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [yi, xi] = anillo[i], [yj, xj] = anillo[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}

/** Caja {s, n, o, e} de un anillo. */
export function cajaAnillo(anillo) {
  let s = 90, n = -90, o = 180, e = -180;
  for (const [la, lo] of anillo) { if (la < s) s = la; if (la > n) n = la; if (lo < o) o = lo; if (lo > e) e = lo; }
  return {s, n, o, e};
}

function cortanSegmentos(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const o1 = o(ax, ay, bx, by, cx, cy), o2 = o(ax, ay, bx, by, dx, dy), o3 = o(cx, cy, dx, dy, ax, ay), o4 = o(cx, cy, dx, dy, bx, by);
  return o1 !== o2 && o3 !== o4;
}

/**
 * ¿Toca el anillo el cuadrilátero convexo q = [[lat, lon] × 4]? Conservador: basta con que se toquen.
 * Sirve para decidir si una celda de la malla queda afectada por un espacio aéreo.
 */
export function anilloTocaCuadro(anillo, q) {
  for (const [la, lo] of q) if (dentroAnillo(la, lo, anillo)) return true;
  if (dentroAnillo(anillo[0][0], anillo[0][1], q)) return true;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i], q[(i + 1) % 4]];
    for (let k = 0, j = anillo.length - 1; k < anillo.length; j = k++)
      if (cortanSegmentos(a[1], a[0], b[1], b[0], anillo[j][1], anillo[j][0], anillo[k][1], anillo[k][0])) return true;
  }
  return false;
}

/** Componentes del viento (desde dir, en kt) → {u: hacia el este, v: hacia el norte}. */
export const vientoUV = (dirDesde, kt) => ({u: -kt * Math.sin(rad(dirDesde)), v: -kt * Math.cos(rad(dirDesde))});
export const uvAViento = (u, v) => ({kt: Math.hypot(u, v), dir: (deg(Math.atan2(-u, -v)) + 360) % 360});

/**
 * Triángulo de viento: con TAS, derrota verdadera y viento (u, v en kt), devuelve
 * {gs, rumbo} (velocidad sobre el suelo y rumbo verdadero a poner), o null si el viento no deja avanzar.
 */
export function trianguloViento(tas, derrota, u, v) {
  const t = rad(derrota), ex = Math.sin(t), ey = Math.cos(t);
  const along = u * ex + v * ey, cross = u * ey - v * ex;     // viento a favor y viento cruzado (hacia la derecha)
  if (Math.abs(cross) >= tas) return null;
  const gs = Math.sqrt(tas * tas - cross * cross) + along;
  if (gs <= 1) return null;
  const wca = Math.asin(-cross / tas);                          // corrección de deriva: se pone la proa contra el viento cruzado
  return {gs, rumbo: (derrota + deg(wca) + 360) % 360};
}
