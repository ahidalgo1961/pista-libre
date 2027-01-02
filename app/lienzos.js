{
// Los lienzos del mapa (Leaflet pinta cada capa en uno, a toda pantalla y al doble de resolución) gastan mucha memoria gráfica: con ocho capas, cerca de 300 MB en un
// teléfono, y seguían ahí aunque el simulador tapara el mapa entero. Android cerraba la app por falta de memoria (27/12/2026). Aquí un lienzo solo ocupa si se ve:
//  · sin nada que pintar, a los 3 segundos se queda en cero;
//  · con el mapa tapado del todo (simulador o vuelo a pantalla completa, el 3D), en cero todos, y no se piden trozos de mapa.
// Vuelven solos, repintados, en cuanto hacen falta.
// Y cuando se ven, más pequeños (#60, 30/12/2026: una tableta de 4 GB cerrada dos veces en vuelo, con 870 MB de gráfica). Leaflet los pinta al doble en cualquier pantalla
// fina (aunque sea de 1,75) y con un margen de 0,3 pantallas por lado: medido a 1143×614, cinco lienzos de 24,6 MB. Aquí, a la finura de la pantalla, como mucho 1,5 en aparatos
// de 4 GB o menos, y con el margen de serie de Leaflet (0,1): el mapa no gira, así que no hace falta más. Unas tres veces menos por lienzo.
const R = L.Renderer.prototype, C = L.Canvas.prototype, G = L.GridLayer.prototype, red = C._redraw, gup = G._update;
const escala = () => Math.max(1, Math.min(devicePixelRatio || 1, (navigator.deviceMemory || 8) <= 4 ? 1.5 : 2));
function up() {      // (el _update de Leaflet, con la escala y el margen de aquí)
  if (this.options.padding > 0.1) this.options.padding = 0.1; R._update.call(this);
  const b = this._bounds, c = this._container, z = b.getSize(), k = escala(); L.DomUtil.setPosition(c, b.min);
  c.width = Math.round(k * z.x); c.height = Math.round(k * z.y); c.style.width = z.x + 'px'; c.style.height = z.y + 'px';
  this._ctx.setTransform(k, 0, 0, k, 0, 0); this._ctx.translate(-b.min.x, -b.min.y); this.fire('update');
}
const vacio = r => !r._drawFirst, tapado = r => !!r._map?._tapado;
function suelta(r) { r._dorm = true; clearTimeout(r._tSue); r._tSue = 0; if (r._container.width) r._container.width = r._container.height = 0; }
C._update = function () {
  if (this._map._animatingZoom && this._bounds) return; if (this.options.padding > 0.1) this.options.padding = 0.1;
  if (!vacio(this) && !tapado(this)) { this._dorm = false; return up.call(this); }
  R._update.call(this); suelta(this);      // (las medidas sí se llevan al día: las capas proyectan con ellas)
};
C._redraw = function () {
  if (!this._ctx) return red.call(this);
  if (vacio(this) || tapado(this)) {
    this._redrawRequest = null; this._redrawBounds = null; if (this._dorm) return;
    if (tapado(this)) return suelta(this);
    this._clear(); this._tSue ||= setTimeout(() => { this._tSue = 0; if (this._map && this._container && vacio(this)) suelta(this); }, 3000); return;
  }
  if (this._dorm) { this._redrawRequest = null; this._redrawBounds = null; this._dorm = false; for (const k in this._layers) this._layers[k]._project(); return this._update(); }
  return red.call(this);
};
G._update = function (c) { if (this._map?._tapado) return; return gup.call(this, c); };
function tapa(map, v) {
  if (!map || !!map._tapado === !!v) return; map._tapado = !!v; map.getContainer().classList.toggle('tapado', !!v);
  map.eachLayer(l => {
    if (l instanceof L.Canvas) v ? suelta(l) : l._redraw();
    else if (!v && l instanceof L.GridLayer) l._resetView();
  });
  window.CV?.log?.('mapa', v ? 'tapado: suelta su memoria' : 'se vuelve a ver');
}
// lo que tapa el mapa entero, sin dejar ver nada debajo
const TAPAN = '.simwin.full:not([hidden]):not(.oculto), dialog.r3d[open]';
const cubre = (e, m) => { const r = e.getBoundingClientRect(); return r.left <= m.left + 1 && r.top <= m.top + 1 && r.right >= Math.min(innerWidth, m.right) - 1 && r.bottom >= Math.min(innerHeight, m.bottom) - 1; };
const mira = () => { const m = window.CV?.map; if (!m) return; const c = m.getContainer().getBoundingClientRect(); tapa(m, [...document.querySelectorAll(TAPAN)].some(e => cubre(e, c))); };
setInterval(mira, 500);
window.Lienzos = {mira, tapa, escala};
}
