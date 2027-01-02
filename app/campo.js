{
// Campo continuo sobre el mapa: pinta un valor que cambia poco a poco (la meteo VFR, la intensidad del viento) en vez de
// rectángulos. Se calcula a 1/3 de la resolución de la pantalla y el navegador lo suaviza al estirarlo: así cuesta poco
// (unas decenas de ms al mover el mapa o cambiar de hora) y no se ven escalones.
//   const c = CV().campo({pane: 'meteo'});  c.pon((lat, lon) => [r, g, b, a] | null);  c.quita();
// Lo usan meteomapa.js (Previsión VFR) y vientocapa.js (Viento).
const CV = () => window.CV;
const map = CV().map;
const K = 3;   // un punto calculado cada 3 px de pantalla
const vivos = new Set();   // los que están puestos: la planta del Vuelo y del simulador los pinta en su mapa (espejo.js, #111)

// pantalla → lat/lon sin pasar por Leaflet en cada punto: en Mercator la longitud va lineal con x y la latitud solo
// depende de y. Vale mientras no se mueva el mapa: se rehace en cada pintada.
function proy() {
  const s = map.getSize(), a = map.containerPointToLatLng([0, 0]), b = map.containerPointToLatLng([s.x, s.y]);
  return proyDe(a, b, s.x, s.y);
}
// lo mismo para un trozo cualquiera: a, su esquina noroeste; b, la sureste; w y h, lo que mide
function proyDe(a, b, w, h) {
  const m = l => Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)), my = m(a.lat), dmy = (m(b.lat) - my) / h, dlo = (b.lng - a.lng) / w;
  return {w, h, lon: x => a.lng + x * dlo, lat: y => (2 * Math.atan(Math.exp(my + y * dmy)) - Math.PI / 2) * 180 / Math.PI};
}

// interpolación bilineal en una rejilla regular [lat0, lon0, paso, nx, ny] de valores escalares (v[j*nx+i]) o pares (k = 2)
function bilineal(r, lat, lon, v, off = 0, k = 1, c = 0) {
  const [la0, lo0, s, nx, ny] = r, y = (lat - la0) / s, x = (lon - lo0) / s;
  if (x < 0 || y < 0 || x > nx - 1 || y > ny - 1) return null;
  const i = Math.min(nx - 2, x | 0), j = Math.min(ny - 2, y | 0), fx = x - i, fy = y - j, p = q => v[off + k * q + c];
  const a = j * nx + i;
  return (p(a) * (1 - fx) + p(a + 1) * fx) * (1 - fy) + (p(a + nx) * (1 - fx) + p(a + nx + 1) * fx) * fy;
}

// los colores de fn en un lienzo de un punto cada k píxeles
function lienzo(P, fn, k = K, t2 = document.createElement('canvas')) {
  const w = Math.ceil(P.w / k), h = Math.ceil(P.h / k), c2 = (t2.width = w, t2.height = h, t2.getContext('2d')), img = c2.createImageData(w, h), D = img.data;
  const LO = Array.from({length: w}, (_, x) => P.lon(x * k));
  for (let y = 0; y < h; y++) {
    const la = P.lat(y * k);
    for (let x = 0; x < w; x++) {
      const c = fn(la, LO[x]); if (!c) continue;
      const o = 4 * (y * w + x); D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = c[3];
    }
  }
  c2.putImageData(img, 0, 0); return t2;
}

function campo({pane}) {
  const cv = L.DomUtil.create('canvas', 'campo'), cx = cv.getContext('2d');
  cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
  let fn = null, puesto = false, pend = 0;
  const repinta = () => {
    if (!fn || !puesto) return;
    const t = performance.now(), P = proy(), d = window.Lienzos?.escala?.() || devicePixelRatio || 1;
    if (P.w < 2 || P.h < 2) return;   // mapa sin tamaño (tapado o aún sin colocar): se pinta en su «resize»
    cv.width = Math.round(P.w * d); cv.height = Math.round(P.h * d); cv.style.width = P.w + 'px'; cv.style.height = P.h + 'px';
    L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
    const t2 = lienzo(P, fn);
    cx.imageSmoothingEnabled = true; cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(t2, 0, 0, cv.width, cv.height);
    cv.style.opacity = 1;
    const ms = performance.now() - t; if (ms > 250) CV().log?.('campo', `pintar el campo de ${pane} ha tardado ${Math.round(ms)} ms`, 1);
  };
  const pide = () => { cancelAnimationFrame(pend); pend = requestAnimationFrame(repinta); };
  const oculta = () => { cv.style.opacity = 0; };
  const yo = {
    pane, v: 0, get fn() { return fn; },      // (v: cambia cada vez que cambian los colores)
    pon(f) {
      fn = f; yo.v++; vivos.add(yo);
      if (!puesto) { map.getPane(pane).appendChild(cv); map.on('moveend resize zoomend', pide); map.on('zoomstart', oculta); puesto = true; }
      pide();
    },
    quita() {
      if (!puesto) return; puesto = false; fn = null; vivos.delete(yo); cv.remove(); map.off('moveend resize zoomend', pide); map.off('zoomstart', oculta);
    },
    get puesto() { return puesto; },
  };
  return yo;
}
campo.proy = proy; campo.proyDe = proyDe; campo.lienzo = lienzo; campo.vivos = vivos;
campo.bilineal = bilineal;
// mezcla lineal en una escala de colores [[valor, [r, g, b]], ...]
campo.escala = (E, v) => { if (v <= E[0][0]) return E[0][1]; for (let i = 1; i < E.length; i++) if (v <= E[i][0]) { const [a, ca] = E[i - 1], [b, cb] = E[i], t = (v - a) / (b - a); return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]; } return E.at(-1)[1]; };
CV().campo = campo;
}
