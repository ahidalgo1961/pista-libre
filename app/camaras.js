{
// Cámaras: cómo está el cielo ahora, a ojo. Dos clases, siempre por separado:
//  · Las de los propios aeródromos (data/camaras_campos.json), lo primero en todas partes. Se ven dentro de la app: foto, directo, o la foto que saca
//    CamaraPlugin de las cámaras antiguas por http (solo en la APK; en la web, su enlace). Si el dueño solo deja verla en su página, el enlace.
//  · Las de tráfico de la DGT (data/camaras.json, la lista se renueva una vez al día en el repositorio público, con scripts/fetch_camaras.py).
//    Sin Cataluña ni País Vasco. En la ficha van plegadas.
// Las fotos se piden a su dueño al enseñarlas, no se guardan ni se retocan. Se ven en la ficha, en la hoja de la ruta, en Vuelo y en el mapa (dos capas).
const CV = () => window.CV, K = 'pistalibre-camaras', esc = s => CV().esc(String(s ?? '')), $ = s => document.querySelector(s);
const PAGES = 'https://ahidalgo1961.github.io/pista-libre/', CERCA = 30, ANCHO = 10;      // km: hasta dónde se buscan junto a un campo, y a cada lado de la ruta
const log = (t, n = 0) => CV().log?.('cámaras', t, n);
const nativa = () => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Camara : null;
const rad = d => d * Math.PI / 180;
const xy = (o, p) => [rad(p.lon - o.lon) * Math.cos(rad(o.lat)) * 6371, rad(p.lat - o.lat) * 6371];      // km al este y al norte de o
const km = (a, b) => Math.hypot(...xy(a, b));
const donde = (a, b) => { const [x, y] = xy(a, b); return ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round((Math.atan2(x, y) * 180 / Math.PI + 360) / 45) % 8]; };
const kmTxt = v => `${v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)} km`, nm = v => Math.round(v / 1.852);
const campoN = a => a.icao || a.n;

// ---------- los datos ----------
let L0 = null, pide = null, fuente = '', S0 = null, pideS = null, D0 = null, faltan = null;
function datos() {
  return pide ||= fetch((location.hostname.endsWith('github.io') ? '' : PAGES) + 'data/camaras.json', {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(d => {
    fuente = d.generado; log(`${d.c.length} cámaras de la DGT, lista de ${d.generado}`);
    return L0 = d.c.map(([id, lat, lon, via, pk, sen]) => ({id, lat, lon, t: 'img', dgt: 1, sen, n: [via, pk != null ? `km ${String(pk).replace('.', ',')}` : ''].filter(Boolean).join(' · ') || 'Cámara de tráfico', url: /^https:/.test(id) ? id : `${d.base}${id}.jpg`}));
  }).catch(x => { pide = null; log(`lista sin cargar: ${x.message}`, 1); throw x; });
}
function propias() {      // con el campo de cada una, para saber dónde está
  return (pideS ||= fetch('data/camaras_campos.json').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(d => { D0 = d.campos; }).catch(x => { pideS = null; log(`cámaras de campos sin cargar: ${x.message}`, 2); throw x; })).then(situa);
}
// a cada cámara, su campo. Si al llegar la lista aún no estaban todos los campos (arranque lento, otro país), se vuelve a mirar la próxima vez que se pidan: si no, se perdían para toda la sesión
function situa() {
  if (S0 && !faltan?.length) return S0; const sin = [];
  S0 = Object.entries(D0).flatMap(([id, l]) => { const a = CV().byId?.[id]; if (!a) { sin.push(id); return []; }
    return l.map((c, i) => ({id: `${id}:${i}`, a, lat: a.lat, lon: a.lon, t: c.t, n: c.n, url: c.u, pag: c.p, nota: c.nota, vista: c.vista})); });
  if (sin.length && sin.join() !== faltan?.join()) log(`cámaras de ${sin.length} campos que aún no están: ${sin.slice(0, 6).join(', ')}`, CV().all?.length ? 1 : 0); faltan = sin; return S0;
}
const cercaDe = (p, max = CERCA, n = 3) => (L0 || []).map(c => ({c, d: km(p, c)})).filter(x => x.d <= max).sort((a, b) => a.d - b.d).slice(0, n);
const suyas = a => (S0 || []).filter(c => c.a.id === a.id);
// los campos con cámara más cercanos, uno por campo
function camposCerca(p, max, n, menos) { const v = new Map(); for (const c of S0 || []) if (c.a.id !== menos && !v.has(c.a.id)) { const d = km(p, c); if (d <= max) v.set(c.a.id, {a: c.a, d}); } return [...v.values()].sort((x, y) => x.d - y.d).slice(0, n); }
const SINRED = 'No se ha podido cargar la lista de cámaras. Hace falta internet.';
const pideTodo = () => Promise.allSettled([propias(), datos()]);

// ---------- enseñar una: foto, foto de cámara antigua, directo o enlace ----------
const fresca = (c, ya) => `${c.url}${c.url.includes('?') ? '&' : '?'}t=${Math.floor(Date.now() / (ya ? 1 : 60000))}`;       // una foto por minuto como mucho, menos si la pides tú
const seVe = c => c.t !== 'pag' && (c.t !== 'mjpg' || !!nativa());
const enlace = c => `<a class="camir" href="${esc(c.t === 'mjpg' ? c.url : c.pag)}" target="_blank" rel="noopener" title="Abre la cámara en su página">${CV().ic('cam', 26)}<b>Ver en su página ↗</b></a>`;
const caja = (c, chica) => !seVe(c) ? (chica ? `<span class="camf camlink">${CV().ic('cam', 26)}<b>Ver en su página ↗</b></span>` : `<span class="camf">${enlace(c)}</span>`)
  : c.t === 'marco' ? `<span class="camf cammarco" data-cam="${esc(c.id)}">${chica ? `${CV().ic('cam', 26)}<b>Ver en directo</b>` : ''}</span>`
  : `<span class="camf" data-cam="${esc(c.id)}"><img alt="${esc(c.n)}" decoding="async"></span>`;
const TODAS = id => (S0 || []).find(c => c.id === id) || (L0 || []).find(c => c.id === id);
// una foto que no llega se dice: nunca queda el hueco, ni una de antes
async function carga(f, ya) {
  const i = f.querySelector('img'), c = TODAS(f.dataset.cam); if (!i || !c) return; const vez = f._vez = (f._vez || 0) + 1, sigue = () => f._vez === vez && f.isConnected;
  if (!i.src || f.classList.contains('nada')) { f.classList.remove('nada'); f.classList.add('espera'); }
  try {
    const src = c.t === 'mjpg' ? await nativa().foto({url: c.url}).then(r => `data:image/jpeg;base64,${r.b64}`) : fresca(c, ya); if (!sigue()) return;
    await new Promise((ok, no) => { const m = new Image(); m.onload = ok; m.onerror = () => no(new Error('no llega la foto')); m.src = src; }); if (!sigue()) return;
    i.src = src; f.classList.remove('nada', 'espera');
  } catch (x) { if (!sigue()) return; f.classList.remove('espera'); f.classList.add('nada'); log(`sin foto ${c.id}: ${x?.message || x}`, 1); }
}
const vigila = raiz => { for (const f of raiz.querySelectorAll('.camf[data-cam]')) if (!f._v && f.querySelector('img')) { f._v = 1; carga(f); } };
const alLlegar = (g, f) => { if (!g) return; const o = new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)) { o.disconnect(); f(g); } }, {rootMargin: '300px'}); o.observe(g); };

// ---------- el visor: una a lo ancho, y se pasa a la siguiente con el dedo o con los botones ----------
let dlg = null, vista = [], en = 0, vig = null, reloj = 0;
const hoja = i => dlg.querySelectorAll('.camp')[i];
function hazDlg() {
  if (dlg) return; dlg = Object.assign(document.createElement('dialog'), {className: 'camdlg'}); document.body.append(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'ant' || k === 'sig') return va(en + (k === 'sig' ? 1 : -1));
    if (k === 'act') { const f = hoja(en)?.querySelector('.camf[data-cam]'); if (!f) return; if (f.classList.contains('cammarco')) { f.innerHTML = ''; marco(); } else carga(f, true); }
  });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowRight') va(en + 1); else if (e.key === 'ArrowLeft') va(en - 1); });
  dlg.addEventListener('close', () => { vig?.disconnect(); clearInterval(reloj); dlg.innerHTML = ''; });
}
const va = i => { const t = dlg.querySelector('.camt'), p = hoja(Math.max(0, Math.min(vista.length - 1, i))); if (p) t.scrollTo({left: p.offsetLeft - t.offsetLeft, behavior: 'smooth'}); };
// el directo solo corre en la que miras: al pasar a otra, se corta
function marco() {
  dlg.querySelectorAll('.camp').forEach((p, i) => { const f = p.querySelector('.cammarco'); if (!f) return;
    if (i !== en) f.innerHTML = ''; else if (!f.firstChild) f.innerHTML = `<iframe src="${esc(vista[i].c.url)}" title="${esc(vista[i].c.n)}, en directo" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; });
}
function pie() {
  const q = s => dlg.querySelector(s), c = vista[en].c; q('.camn').textContent = `${en + 1} de ${vista.length}`; q('[data-k=ant]').disabled = !en; q('[data-k=sig]').disabled = en >= vista.length - 1; q('[data-k=act]').hidden = !seVe(c); marco();
  q('.camnota').textContent = [dlg._nota, c.nota || (c.dgt ? 'La hora va escrita en la foto. Imagen: DGT.' : c.t === 'marco' ? 'En directo. Gasta más datos que una foto.' : seVe(c) ? 'Mira la hora de la foto, si la lleva.' : c.t === 'mjpg' ? 'Esta cámara solo se ve dentro de la app de Android.' : 'Su dueño solo deja verla en su página.')].filter(Boolean).join(' ');
}
// lista: [{c, x}], con x = la línea que dice dónde está
function abre(lista, i = 0, titulo = 'Cámaras', nota = '') {
  if (!lista.length) return; hazDlg(); vista = lista; en = i; dlg._nota = nota; vig?.disconnect(); clearInterval(reloj);
  dlg.innerHTML = `<div class="camcab"><h2 tabindex="-1" autofocus>${esc(titulo)}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <div class="camt" tabindex="0" role="group" aria-label="Las cámaras: pasa de una a otra con el dedo">${lista.map(({c, x}) => `<figure class="camp">${caja(c)}<figcaption><b>${esc(c.a ? CV().nombreCorto?.(c.a) || c.a.n : c.n)}</b>${c.sen ? ` <span>sentido ${esc(c.sen)}</span>` : ''}<small>${esc(x)}${c.a ? `${x ? ' · ' : ''}<a href="${esc(c.pag)}" target="_blank" rel="noopener" title="La página de donde sale la cámara">${esc(c.n)} ↗</a>` : ''}</small></figcaption></figure>`).join('')}</div>
    <div class="camb"><button type="button" data-k="ant" title="La cámara anterior" aria-label="La cámara anterior">‹</button><span class="camn"></span><button type="button" data-k="sig" title="La cámara siguiente" aria-label="La cámara siguiente">›</button><button type="button" class="camact" data-k="act" title="Pedir la imagen otra vez">Actualizar</button></div>
    <p class="camnota"></p>`;
  if (!dlg.open) dlg.showModal(); const t = dlg.querySelector('.camt'), P = [...dlg.querySelectorAll('.camp')]; t.scrollLeft = P[i].offsetLeft - t.offsetLeft; pie();
  let quieto = 0;
  t.onscroll = () => { clearTimeout(quieto); quieto = setTimeout(() => { if (!dlg.open) return; const m = t.scrollLeft + t.clientWidth / 2, k = P.findIndex(p => p.offsetLeft - t.offsetLeft + p.offsetWidth >= m); if (k >= 0 && k !== en) { en = k; pie(); } }, 60); };
  // cada foto se pide al acercarse a ella: no se gastan datos en las que no miras
  vig = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) vigila(x.target); }, {root: t, rootMargin: '0px 60% 0px 60%'}); P.forEach(p => vig.observe(p));
  // la que miras se renueva sola: las antiguas, que son vídeo, cada 10 s; las demás, cada minuto
  let n = 0; reloj = setInterval(() => { n++; const c = vista[en]?.c, f = hoja(en)?.querySelector('.camf[data-cam]'); if (document.hidden || !f || f.classList.contains('espera') || !(c.t === 'mjpg' || c.t === 'img' && n % 6 === 0)) return; carga(f, true); }, 10e3);
  log(`${titulo}: ${lista.length}`);
}

// ---------- en la ficha del campo ----------
const propuesta = a => `https://github.com/ahidalgo1961/pista-libre/issues/new?title=${encodeURIComponent(`Cámara en ${a.n}`)}&body=${encodeURIComponent(`Campo: ${a.n} (${a.icao || a.id})\nDirección de la página donde se ve la cámara: \n¿De quién es y permite el campo que se enlace?: `)}`;
const mini = ({c, x}, k, i, t) => `<button type="button" class="camm" data-${k}="${i}" title="Ver en grande: ${esc(c.n)}">${caja(c, true)}<b>${esc(c.n)}</b>${t ? `<small>${esc(t)}</small>` : ''}</button>`;
async function ficha(a, box) {
  if (!box) return; box.dataset.id = a.id; const mia = () => box.isConnected && box.dataset.id === a.id; box.innerHTML = '<h3>Cámara del campo</h3><p class="hint">Cargando…</p>';
  const [pr, dg] = await pideTodo(); if (!mia()) return;
  const P = suyas(a).map(c => ({c, x: ''})), C = cercaDe(a).map(({c, d}) => ({c, x: `a ${kmTxt(d)} al ${donde(a, c)} del campo`})), O = camposCerca(a, 80, 3, a.id);
  box.innerHTML = `<h3>${P.length > 1 ? 'Cámaras' : 'Cámara'} del campo</h3>
    ${pr.status === 'rejected' ? '<p class="empty">No se ha podido cargar la lista de cámaras de los campos.</p>' : P.length ? `<div class="camg suya${P.length > 1 ? ' dos' : ''}">${P.map((p, i) => mini(p, 'p', i, '')).join('')}</div>`
      : `<p class="empty">No conocemos ninguna en este campo. <a href="${esc(propuesta(a))}" target="_blank" rel="noopener" title="Abre una propuesta con los datos del campo ya puestos">¿La tiene? Proponla para todos</a></p>`}
    ${O.length ? `<p class="camot"><span>Campos cercanos con cámara:</span>${O.map(o => `<button type="button" class="btn ghost small" data-o="${esc(o.a.id)}" title="Ver la cámara de ${esc(o.a.n)}">${esc(CV().nombreCorto?.(o.a) || o.a.n)} · ${kmTxt(o.d)}</button>`).join('')}</p>` : ''}
    <details class="camca"><summary title="Las cámaras de tráfico de la DGT más cercanas">Cámaras de carretera cercanas</summary>${C.length ? `<div class="camg">${C.map((p, i) => mini(p, 'c', i, p.x.replace(' del campo', ''))).join('')}</div><p class="hint">Son de tráfico, de la DGT. La hora va escrita en la foto. No sustituyen al METAR.</p>`
      : `<p class="empty">${dg.status === 'rejected' ? SINRED : (a.pais || 'ES') !== 'ES' ? 'Las que tenemos son de la DGT, solo de España.' : `No hay ninguna de la DGT a menos de ${CERCA} km. En Cataluña y el País Vasco no hay: tienen su propio servicio de tráfico.`}</p>`}</details>`;
  box.onclick = e => { const m = e.target.closest('.camm'), o = e.target.closest('[data-o]')?.dataset.o; if (o) return abre(suyas(CV().byId[o]).map(c => ({c, x: `a ${kmTxt(km(a, c))} al ${donde(a, c)} de ${campoN(a)}`})), 0, 'Campo cercano'); if (!m) return; m.dataset.p != null ? abre(P, +m.dataset.p, `Cámara de ${campoN(a)}`) : abre(C, +m.dataset.c, `Carreteras cerca de ${campoN(a)}`); };
  alLlegar(box.querySelector('.suya'), vigila); box.querySelector('.camca').ontoggle = e => { if (e.target.open) vigila(e.target); };
}

// ---------- las de la ruta: las de los campos, todas; de carretera, una cada 15 km más o menos, la más pegada a la línea. En el orden en que se pasa ----------
function enRuta(pts) {
  const T = []; let S = 0;
  for (let i = 1; i < pts.length; i++) { const [x, y] = xy(pts[i - 1], pts[i]), d = Math.hypot(x, y); T.push({o: pts[i - 1], x, y, d, s: S}); S += d; }
  const cae = c => { let m = null; for (const t of T) { const [x, y] = xy(t.o, c), f = t.d ? Math.max(0, Math.min(1, (x * t.x + y * t.y) / (t.d * t.d))) : 0, l = Math.hypot(x - f * t.x, y - f * t.y); if (l <= ANCHO && (!m || l < m.l)) m = {c, l, s: t.s + f * t.d}; } return m; };
  const paso = Math.max(15, S / 24), cub = new Map(), suy = (S0 || []).map(cae).filter(Boolean);
  for (const c of L0 || []) { const m = cae(c); if (!m || suy.some(s => Math.abs(s.s - m.s) < 6)) continue; const k = Math.floor(m.s / paso), v = cub.get(k); if (!v || m.l < v.l) cub.set(k, m); }
  const l = [...suy, ...cub.values()].sort((a, b) => a.s - b.s), sin = []; let u = 0;
  for (const s of [...l.map(m => m.s), S]) { if (s - u > 40) sin.push([u, s]); u = s; }
  return {l, sin, S};
}
async function ruta(pts, titulo = 'Cámaras de la ruta') {
  pts = (pts || []).filter(p => p && p.lat != null); if (pts.length < 2) return CV().toast('Hace falta una ruta con dos puntos al menos.', 4000);
  await pideTodo(); if (!L0 && !S0) return CV().toast(SINRED, 6000);
  const {l, sin, S} = enRuta(pts); if (!l.length) return CV().toast(`No hay cámaras a menos de ${ANCHO} km de esta ruta.`, 7000);
  const nota = [L0 ? '' : 'Faltan las de carretera: no se ha podido cargar su lista.', sin.length ? `Sin cámaras: ${sin.map(([a, b]) => a === 0 ? `las primeras ${nm(b)} NM` : b === S ? `las últimas ${nm(b - a)} NM` : `de la ${nm(a)} a la ${nm(b)} NM`).join('; ')}.` : ''].filter(Boolean).join(' ');
  abre(l.map(m => ({c: m.c, x: m.s < 2 ? 'En la salida' : S - m.s < 2 ? 'En la llegada' : `A ${nm(m.s)} NM de la salida, a ${kmTxt(m.l)} de la línea`})), 0, titulo, nota);
}

// ---------- en vuelo: la del destino, la de los campos que tienes cerca y, al final, las carreteras junto al destino ----------
async function vuelo(dest, p, dicho) {
  await pideTodo(); if (!L0 && !S0) return CV().toast(SINRED, 6000); const o = p || dest; if (!o) return CV().toast('Todavía no hay posición. Espera a que el GPS te sitúe.', 5000);
  const lejos = c => p ? `a ${nm(km(p, c))} NM, al ${donde(p, c)}` : '', l = dest ? suyas(dest).map(c => ({c, x: `${dicho || 'Destino'}${p ? `, ${lejos(c)}` : ''}`})) : [], hay = l.length;
  // si el destino no tiene, interesan las más cercanas a él; si la tiene, las que hay alrededor del avión
  const junto = dest && !hay; for (const x of camposCerca(junto ? dest : o, 185, 8, dest?.id)) l.push(...suyas(x.a).map(c => ({c, x: junto ? `A ${nm(x.d)} NM al ${donde(dest, c)} de ${campoN(dest)}` : lejos(c).replace(/^a/, 'A')})));
  if (dest) l.push(...cercaDe(dest).map(({c, d}) => ({c, x: `Carretera, a ${kmTxt(d)} al ${donde(dest, c)} de ${campoN(dest)}`})));
  if (!l.length) return CV().toast('No hay ninguna cámara cerca: ni de campos, a 100 NM, ni de carretera junto al destino.', 6000);
  abre(l, 0, 'Cámaras', dest && !hay ? `${CV().nombreCorto?.(dest) || dest.n} no tiene cámara propia, que sepamos.` : '');
}

// ---------- las dos capas del mapa: apagadas de fábrica ----------
let on = localStorage.getItem(K) === '1', onC = localStorage.getItem(K + '-campos') === '1', capa = null, capaC = null;
const ico = n => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><path d="M3 8h11v8H3zM14 11l6-3v8l-6-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const toca = f => e => { if (CV().routeMode) return CV().map.fire('click', {latlng: e.latlng, originalEvent: e.originalEvent}); f(); };
async function pinta() {
  const map = CV().map; if (!map) return; if (!on) { capa?.remove(); return; }
  try { await datos(); } catch { on = false; localStorage.setItem(K, '0'); CV().toast(SINRED, 6000); return; }
  if (!on) return; capa ||= L.layerGroup(); if (!map.hasLayer(capa)) capa.addTo(map); capa.clearLayers(); if (map.getZoom() < 8 || !CV().paisOn('ES')) return;      // (las de carretera son todas de la DGT)
  const b = map.getBounds().pad(.1), z = map.getZoom(), vistas = new Set();      // donde hay muchas juntas sale una; al acercar aparecen las demás
  for (const c of L0) { if (!b.contains([c.lat, c.lon])) continue; const p = map.project([c.lat, c.lon], z), k = `${Math.floor(p.x / 40)}/${Math.floor(p.y / 40)}`; if (z < 15 && vistas.has(k)) continue; vistas.add(k);
    L.marker([c.lat, c.lon], {icon: L.divIcon({className: 'camico', html: ico(13), iconSize: [24, 24]}), title: `Cámara de carretera: ${c.n}`, alt: `Cámara de carretera ${c.n}`, zIndexOffset: -600})
      .on('click', toca(() => abre(cercaDe(c, CERCA, 12).map(({c: o, d}) => ({c: o, x: d < .05 ? 'La que has tocado' : `a ${kmTxt(d)} al ${donde(c, o)} de la que has tocado`})), 0, 'Cámaras de carretera'))).addTo(capa); }
}
async function pintaC() {
  const map = CV().map; if (!map) return; if (!onC) { capaC?.remove(); return; }
  try { await propias(); } catch { onC = false; localStorage.setItem(K + '-campos', '0'); CV().toast('No se han podido cargar las cámaras de los aeródromos.', 6000); return; }
  if (!onC) return; capaC ||= L.layerGroup(); if (!map.hasLayer(capaC)) capaC.addTo(map); capaC.clearLayers();
  for (const {a} of camposCerca({lat: 40, lon: -4}, 1e5, 999)) if (CV().paisOn(CV().paisOf(a))) L.marker([a.lat, a.lon], {icon: L.divIcon({className: 'camico campo', html: ico(19), iconSize: [34, 34], iconAnchor: [17, 42]}), title: `Cámara de ${a.n}`, alt: `Cámara de ${a.n}`, zIndexOffset: 500})
    .on('click', toca(() => abre(suyas(a).map(c => ({c, x: ''})), 0, `Cámara de ${campoN(a)}`))).addTo(capaC);
}
const engancha = () => { const map = CV().map; if (!map || !CV().all?.length) return setTimeout(engancha, 500); map.on('moveend zoomend', () => { if (on) pinta(); }); if (on) pinta(); if (onC) pintaC(); document.addEventListener('paises', () => { if (onC) pintaC(); if (on) pinta(); }); };
engancha();

CV().camaras = {datos, propias, ficha, ruta, vuelo, abre, enRuta, cercaDe, suyas, get capa() { return on; }, get capaC() { return onC; }, get lista() { return L0; }, get fecha() { return fuente; },
  ponCapa(v) { on = !!v; localStorage.setItem(K, on ? '1' : '0'); log(`capa ${on ? 'puesta' : 'quitada'}`); const p = pinta(); if (on && CV().map?.getZoom() < 8) CV().toast('Acerca el mapa para ver las cámaras de carretera (España, sin Cataluña ni País Vasco).', 5000); return p; },
  ponCapaC(v) { onC = !!v; localStorage.setItem(K + '-campos', onC ? '1' : '0'); log(`capa de campos ${onC ? 'puesta' : 'quitada'}`); if (onC && CV().vistaGeneral?.()) CV().toast('Acerca el mapa para ver las cámaras de los aeródromos.', 5000); return pintaC(); }};
}
