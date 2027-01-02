{
// Los carteles de la ruta en el mapa, puestos donde no tapen ninguna ruta ni se pisen. Cada cartel trae los sitios que le valen, del mejor al peor; se queda con el primero
// libre y, si no hay ninguno, prueba más corto y al final no sale: la línea manda (lo pidió Agustín, 25/12/2026). Aquí solo hay geometría, en píxeles; lo usa ruta.js.
// Una caja: {x, y, w, h, a}: su centro, su tamaño y lo girada que está (radianes)
const g = document.createElement('canvas').getContext('2d'), F = 'Figtree, system-ui, sans-serif';
const ancho = (t, px = 12, peso = 700) => { g.font = `${peso} ${px}px ${F}`; return g.measureText(t).width; };
const giro = (p, c) => { const s = Math.sin(-(c.a || 0)), k = Math.cos(c.a || 0), x = p[0] - c.x, y = p[1] - c.y; return [x * k - y * s, x * s + y * k]; };
// ¿pasa el segmento p–q por la caja, con m píxeles de aire?
function corta(p, q, c, m = 0) {
  const A = giro(p, c), B = giro(q, c), W = c.w / 2 + m, H = c.h / 2 + m; let t0 = 0, t1 = 1;
  for (const [d, a, l] of [[B[0] - A[0], A[0], W], [B[1] - A[1], A[1], H]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(a) > l) return false; continue; } let u = (-l - a) / d, v = (l - a) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false; }
  return true;
}
const esq = c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const s = Math.sin(c.a || 0), k = Math.cos(c.a || 0), x = i * c.w / 2, y = j * c.h / 2; return [c.x + x * k - y * s, c.y + x * s + y * k]; });
const pisa = (a, b, m = 2) => { const E = esq(a); return E.some((p, i) => corta(p, E[(i + 1) % 4], b, m)) || corta([b.x, b.y], [b.x, b.y], a, m); };
/** lineas: [[ [x,y], … ]]; ocupado: cajas ya puestas (se le van añadiendo). → sitio(cands): la primera caja libre, o null */
function hueco(lineas, ocupado = []) {
  const S = lineas.flatMap(l => l.slice(1).map((q, i) => [l[i], q]));
  return {ocupado, libre: (c, m = 3) => !S.some(([p, q]) => corta(p, q, c, m)) && !ocupado.some(o => pisa(c, o)), sitio(cands) { const c = cands.find(c => this.libre(c)); if (c) ocupado.push(c); return c || null; }};
}
// alrededor de un punto: a los lados, arriba, abajo y en las esquinas, cada vez más lejos. izq: primero a la izquierda
function alrededor(p, w, h, izq, D = [12, 24, 38]) { const s = izq ? -1 : 1; return D.flatMap(d => [[s, 0], [s, -1], [s, 1], [0, -1], [0, 1], [-s, 0], [-s, -1], [-s, 1]].map(([i, j]) => ({x: p[0] + i * (d * (j ? 0.6 : 1) + w / 2), y: p[1] + j * (d * (i ? 0.7 : 1) + h / 2), w, h, a: 0}))); }
window.CV.rotulos = {ancho, corta, pisa, hueco, alrededor};
}
