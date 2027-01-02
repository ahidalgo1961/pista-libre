{
// Espacios aéreos (openAIP, data/espacios.json), con sus propios filtros en el panel «Filtros».
// Se dibujan por debajo de los aeródromos y sin recibir clics; al tocar el mapa se listan los que hay en ese punto,
// y la ruta indica cuáles cruza cada tramo.
const CV = () => window.CV;
const esc = s => CV().esc(s);
const GROUPS = {
  ctr:   {label: 'CTR y ATZ', color: '#c026d3', fill: 0.10, dash: '6 4', w: 2},
  tma:   {label: 'TMA y CTA', color: '#2563eb', fill: 0.03, w: 1},
  p:     {label: 'Prohibidas (P)', color: '#b91c1c', fill: 0.22, w: 2},
  r:     {label: 'Restringidas (R)', color: '#ef4444', fill: 0.14, w: 2},
  d:     {label: 'Peligrosas (D)', color: '#f97316', fill: 0.12, w: 1.5},
  tsa:   {label: 'Militares (TSA/TRA)', color: '#7c3aed', fill: 0.07, dash: '8 4', w: 1.5},
  rmz:   {label: 'RMZ / TMZ / FIZ', color: '#0891b2', fill: 0.05, dash: '4 4', w: 1.5},
  vfr:   {label: 'Pasillos VFR', color: '#16a34a', fill: 0.08, w: 3},
  fauna: {label: 'Protección de fauna', color: '#854d0e', fill: 0.14, dash: '2 4', w: 2},
  dep:   {label: 'Actividades deportivas', color: '#ca8a04', fill: 0.10, w: 1.5},
  otras: {label: 'Otras', color: '#6b7280', fill: 0.04, w: 1},
};
const DEFAULT = ['ctr', 'p', 'r', 'd', 'tsa', 'fauna', 'vfr'];
const ALTS = [[0, 'cualquier altura'], [2000, '2000 ft'], [3000, '3000 ft'], [5000, '5000 ft'], [10000, 'FL100']];
const st = Object.assign({on: [], alt: 0}, JSON.parse(localStorage.getItem('pistalibre-esp') || '{}'));
let data = null, loading = null, layer = null;
const pane = CV().map.createPane('espacios');
pane.style.zIndex = 370; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'espacios', padding: 0.3});

const visible = it => st.on.includes(it.g) && (!st.alt || it.lof < st.alt);
function boxes(items) {
  for (const it of items) {
    let a = 90, b = 180, c = -90, e = -180;
    for (const r of it.p) for (const [y, x] of r) { a = Math.min(a, y); c = Math.max(c, y); b = Math.min(b, x); e = Math.max(e, x); }
    it.bb = [a, b, c, e];
  }
}
function load() {
  return loading = loading || fetch('data/espacios.json').then(r => r.ok ? r.json() : null).catch(() => null) /* (lo dice el toast de abajo) */.then(d => {
    if (!d) { CV().toast('No se pudieron cargar los espacios aéreos.'); loading = null; return null; }
    boxes(d.items);
    return data = d;
  });
}
// espacios de un país en fichero aparte (Francia: data/espacios_fr.json), al activarlo o si la ruta pasa por allí
const extra = {};
function addPais(k) {
  return extra[k] = extra[k] || fetch(`data/espacios_${k.toLowerCase()}.json`).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { CV().log?.('red', `espacios aéreos de ${k} sin cargar: ${e?.message || e}`, 1); return null; }).then(async d => {
    if (!d) { extra[k] = null; CV().toast(`No se pudieron cargar los espacios aéreos de ${CV().PAISES?.[k]?.label || k}.`); return; }
    boxes(d.items);
    if (!data && !(await load())) { extra[k] = null; return; }
    data.items.push(...d.items);
    if (st.on.length) draw(); else CV().onCapas?.();
  });
}

async function draw() {
  layer?.remove(); layer = null;
  if (!st.on.length) { CV().onCapas?.(); return; }
  if (!data && !(await load())) return;
  layer = L.layerGroup();
  for (const it of data.items) {
    if (CV().paisOn && !CV().paisOn(it.pais)) continue;   // espacios de un país desactivado en Filtros: no se dibujan (la ruta sí los tiene en cuenta)
    if (!visible(it)) continue;
    const g = GROUPS[it.g];
    L.polygon(it.p, {renderer: rend, pane: 'espacios', interactive: false, color: g.color, weight: g.w, dashArray: g.dash,
      fillColor: g.color, fillOpacity: g.fill, opacity: 0.9}).addTo(layer);
  }
  layer.addTo(CV().map);
  CV().onCapas?.();   // la ruta vuelve a calcular qué cruza
}

function inside(lat, lon, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// groups: grupos a tener en cuenta (por defecto, los activados en Filtros)
function hits(lat, lon, groups, todos) {       // (todos: sin hacer caso del filtro de altitud, que es solo para lo que se dibuja)
  if (!data || !(groups || st.on).length) return [];
  const ok = groups ? it => groups.includes(it.g) && (todos || !st.alt || it.lof < st.alt) : visible;
  return data.items.filter(it => ok(it) && lat >= it.bb[0] && lat <= it.bb[2] && lon >= it.bb[1] && lon <= it.bb[3]
    && it.p.some(r => inside(lat, lon, r)));
}
const line = it => `<li><i style="background:${GROUPS[it.g].color}"></i><b>${esc(it.n)}</b>${it.c ? ` · clase ${it.c}` : ''}<br>
  <span>${esc(it.lo)} – ${esc(it.hi)}${it.f.length ? ` · ${esc(it.f.join(', '))}` : ''}</span></li>`;
function at(ll) {
  const h = hits(ll.lat, ll.lng);
  if (!h.length) return null;
  h.sort((a, b) => a.lof - b.lof);
  return `<div class="espat"><b>Espacios aéreos en este punto</b><ul>${h.map(line).join('')}</ul>
    <p class="hint">Datos de openAIP: comprueba siempre en el AIP de ENAIRE y los NOTAM.</p></div>`;
}
function hoverAt(ll) {
  const h = hits(ll.lat, ll.lng);
  return h.length ? h.sort((a, b) => a.lof - b.lof).slice(0, 4).map(it => `<b>${esc(it.n)}</b> ${esc(it.lo)}–${esc(it.hi)}`).join('<br>') : null;
}
// espacios que cruza un tramo (muestras cada ~1 NM)
function crossed(a, b, groups) {
  if (!data || !(groups || st.on).length) return null;
  const d = CV().km(a, b) / 1.852, n = Math.max(2, Math.ceil(d)), seen = new Map();
  for (let i = 0; i <= n; i++) for (const it of hits(a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n, groups)) seen.set(it, 1);
  return [...seen.keys()].sort((x, y) => x.lof - y.lof);
}

// ---------- filtros ----------
function chips() {
  const box = document.getElementById('esp'); if (!box) return;
  box.innerHTML = Object.entries(GROUPS).map(([k, g]) =>
    `<button class="chip" data-esp="${k}" aria-pressed="${st.on.includes(k)}"><span class="sq" style="background:${g.color}"></span>${g.label}</button>`).join('');
  const sel = document.getElementById('espAlt');
  sel.innerHTML = ALTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  sel.value = st.alt;
}
function saveDraw() { localStorage.setItem('pistalibre-esp', JSON.stringify(st)); chips(); draw(); if (st.on.length && CV().vistaGeneral?.()) CV().toast('Acerca el mapa para ver los espacios aéreos.', 4000); }
document.getElementById('esp').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  const k = b.dataset.esp;
  st.on = st.on.includes(k) ? st.on.filter(x => x !== k) : [...st.on, k];
  saveDraw();
});
document.getElementById('espAll').onclick = () => { st.on = st.on.length ? [] : [...DEFAULT]; saveDraw(); };
document.getElementById('espAlt').onchange = e => { st.alt = +e.target.value; saveDraw(); };
document.getElementById('reset').addEventListener('click', () => { st.on = []; st.alt = 0; saveDraw(); });

// para copiar la ruta: los grupos activados o, si no hay ninguno, todos los útiles para VFR (carga los datos si hace falta)
async function forCopy() {
  if (!data && !(await load())) return null;
  const groups = st.on.length ? st.on : Object.keys(GROUPS).filter(g => g !== 'otras' && g !== 'dep');
  return (a, b) => crossed(a, b, groups);
}
// grupos para la ruta y el perfil: los activados o, si no hay ninguno, todos los útiles para VFR
const routeGroups = () => st.on.length ? st.on : Object.keys(GROUPS).filter(g => g !== 'otras' && g !== 'dep');
// límites en ft QNH en un punto con terreno «terr» (ft): referencia 0 = sobre el terreno, 1 = QNH, 2 = nivel de vuelo (aprox.)
const ftAt = (lim, terr) => lim[1] === 0 ? (lim[0] === 0 ? terr : terr + lim[0]) : lim[0];
// estilo de un grupo; «notam» no es un filtro de espacios, pero se dibuja igual en la ruta y el perfil
const EXTRA = {notam: {label: 'NOTAM', color: '#dc2626', fill: 0.15, dash: '6 4', w: 2}, act: {label: 'Zona de actividad', color: '#ea580c', fill: 0.15, dash: '4 3', w: 1.5}};
const gc = g => GROUPS[g] || EXTRA[g] || GROUPS.otras;
CV().espacios = {items: () => data?.items, n: () => data?.items.length, activo: g => st.on.includes(g), at, hoverAt, crossed, forCopy, routeGroups, ftAt, gc, ensure: () => data || load(), addPais, hits: (lat, lon, groups, todos) => hits(lat, lon, groups, todos), dentro: (it, lat, lon) => lat >= it.bb[0] && lat <= it.bb[2] && lon >= it.bb[1] && lon <= it.bb[3] && it.p.some(r => inside(lat, lon, r)), groups: GROUPS, get on() { return st.on.length > 0; }, get cargado() { return !!data; }};
chips();
if (st.on.length) draw();
// al cambiar los países de Filtros, se redibuja (solo si de verdad han cambiado)
let paisesSig = (CV().st?.paises || []).join();
document.addEventListener('paises', () => { const s = (CV().st?.paises || []).join(); if (s !== paisesSig) { paisesSig = s; if (st.on.length) draw(); } });
}
