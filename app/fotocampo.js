{
// La foto aérea del campo, arriba del todo en su ficha: se ve nada más abrirla, sin ir a Google Maps. Norte arriba y encuadrada en las pistas.
// Es la misma foto de las vistas 3D (vista.js): la del IGN en España, la del IGN francés en Francia y la de Sentinel-2 (10 m por punto) en el resto.
// La de Google no se puede incrustar sin una clave suya; un toque en la foto abre ese mismo sitio en Google Maps, en vista satélite.
const CV = () => window.CV, D2R = Math.PI / 180, PROP = 1.5, ANCHO = 760, TIERRA = 40075016;   // ancho/alto del recuadro; puntos de foto a lo ancho (nítida en un teléfono)
const DE = {pnoa: 'PNOA © IGN', ignf: '© IGN-F Géoplateforme', eox: 'Sentinel-2 © EOX (datos Copernicus)'}, MAXZ = {pnoa: 19, ignf: 19, eox: 14};
const mX = lon => (lon + 180) / 360, mY = lat => (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
// el centro y los metros a lo ancho: las pistas con sitio conocido y el punto del campo, con aire alrededor
function encuadre(a) {
  const X = [0], Y = [0];
  for (const p of CV().planta.pistas(a)) { const x = Math.sin(p.h * D2R) * p.l / 2, y = Math.cos(p.h * D2R) * p.l / 2, c = p.real ? p.c : [0, 0]; X.push(c[0] - x, c[0] + x); Y.push(c[1] - y, c[1] + y); }
  const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  return {lat: a.lat + (y0 + y1) / 2 / 111195, lon: a.lon + (x0 + x1) / 2 / (111195 * Math.cos(a.lat * D2R)), m: Math.max(600, (x1 - x0) * 1.35, (y1 - y0) * 1.35 * PROP)};
}
const google = E => `https://www.google.com/maps/@?api=1&map_action=map&center=${E.lat.toFixed(6)},${E.lon.toFixed(6)}&zoom=${Math.max(12, Math.min(19, Math.round(Math.log2(TIERRA * Math.cos(E.lat * D2R) * 400 / 256 / E.m))))}&basemap=satellite`;
async function pon(c, a) {
  await CV().planta.carga(a.pais === 'FR'); if (!c.isConnected) return;
  const E = encuadre(a), V = CV().vista, cx = mX(E.lon), cy = mY(E.lat), de = V.ortoDe(14, Math.floor(cx * 2 ** 14), Math.floor(cy * 2 ** 14));
  if (de === 'eox') E.m = Math.max(E.m, 2400);   // más cerca, a 10 m por punto, solo hay manchas
  const w = E.m / (TIERRA * Math.cos(E.lat * D2R)), h = w / PROP, z = Math.min(MAXZ[de], Math.ceil(Math.log2(ANCHO / 256 / w) - 0.3)), n = 2 ** z, x0 = cx - w / 2, y0 = cy - h / 2;
  const esc = [2000, 1000, 500, 200, 100].find(v => v <= E.m * 0.3) || 100, url = google(E);
  c.innerHTML = `<a class="fcfoto" href="${url}" target="_blank" rel="noopener" title="Foto aérea del campo, con el norte arriba. Tócala para abrir este sitio en Google Maps (vista satélite)" aria-label="Foto aérea de ${CV().esc(a.n)}. Abrir en Google Maps"><span class="fcg">Google Maps ↗</span><span class="fce" style="width:${(esc / E.m * 100).toFixed(2)}%">${esc.toLocaleString('es-ES', {useGrouping: 'always'})} m</span></a><small>Foto: ${DE[de]}. Norte arriba.${de === 'eox' ? ' Aquí no hay foto de detalle: la buena, en Google Maps.' : ''}</small><p class="fcmal" role="status" hidden><span></span> <button type="button" class="btn ghost small" title="Volver a pedir la foto aérea">Reintentar</button></p>`;
  c.hidden = false;
  const A = c.firstChild, M = c.querySelector('.fcmal'); let mal = 0, van = 0, tot = 0;
  M.querySelector('button').onclick = () => pon(c, a);
  const fin = () => { if (++van < tot) return; if (!mal) { M.hidden = true; return; } const nada = mal === tot; A.classList.toggle('sinfoto', nada); M.querySelector('span').textContent = nada ? 'No ha llegado la foto aérea: hace falta internet.' : 'Faltan trozos de la foto: no han llegado.'; M.hidden = false; CV().log?.('red', `foto del campo ${a.id}: faltan ${mal} de ${tot} trozos`, 1); };
  const T = []; for (let y = Math.floor(y0 * n); y <= Math.floor((y0 + h) * n); y++) for (let x = Math.floor(x0 * n); x <= Math.floor((x0 + w) * n); x++) T.push([x, y]);
  tot = T.length;
  setTimeout(() => { if (van < tot && A.isConnected) { M.querySelector('span').textContent = 'La foto aérea tarda en llegar: la conexión va lenta.'; M.hidden = false; } }, 8000);   // colgada: ni llega ni falla
  for (const [x, y] of T) {
    const i = new Image(); i.alt = ''; i.decoding = 'async'; i.draggable = false; i.onload = fin; i.onerror = () => { mal++; i.remove(); fin(); };
    i.style.cssText = `left:${(x / n - x0) / w * 100}%;top:${(y / n - y0) / h * 100}%;width:${100 / n / w + 0.15}%;height:${100 / n / h + 0.15}%`; i.src = V.orto(z, x, y); A.prepend(i);
  }
}
CV().fotocampo = {pon, encuadre, google};
// si la app se abre ya en un campo (por un enlace), su ficha se pinta antes de cargar este archivo: se pone ahora
const ya = document.querySelector('#detail .fcampo'), campo = CV().byId[decodeURIComponent(location.hash.slice(1))]; if (ya && campo) pon(ya, campo);
}
