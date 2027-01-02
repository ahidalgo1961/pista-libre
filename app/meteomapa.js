{
// Meteo sobre el mapa general:
// - Calidad VFR prevista (data/meteo.json, Open-Meteo, la prepara GitHub cada 3 horas): cada zona de unos 50 km tiene
//   su nota, de verde (buena) a rojo (no volar), según su peor dato: techo de nubes estimado, visibilidad, rachas y
//   lluvia/tormentas. Se pinta como un campo continuo (campo.js), que pasa de una zona a la de al lado poco a poco: el
//   mundo no está hecho de rectángulos (Agustín, 28/12/2026). Con un deslizador para ver las próximas 48 horas.
// - METAR en los aeropuertos (data/metar.json): un aro de color por categoría (VFR, MVFR, IFR, LIFR), solo «ahora».
const PAGES = 'https://ahidalgo1961.github.io/pista-libre/';
const CV = () => window.CV;
const esc = s => CV().esc(s);
const map = CV().map;
const KEY = 'pistalibre-meteomapa';
const st = Object.assign({on: false, rej: true, metar: true, por: 'vfr'}, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify({on: st.on, rej: st.rej, metar: st.metar, por: st.por}));
let hora = 0;                         // horas desde la primera de la previsión

const COL = ['#16a34a', '#eab308', '#f97316', '#dc2626'];
const NIVEL = ['Buena', 'Marginal', 'Mala', 'No volar'];
const POR = {vfr: 'Calidad VFR (todo junto)', techo: 'Techo de nubes', vis: 'Visibilidad', viento: 'Rachas de viento', tiempo: 'Lluvia y tormentas'};
const METCOL = {VFR: '#16a34a', MVFR: '#2563eb', IFR: '#dc2626', LIFR: '#c026d3'};

// ---------- cómo de bueno está cada dato (0 buena … 3 no volar; null sin dato) ----------
const nTecho = b => b >= 30 ? 0 : b >= 15 ? 1 : b >= 10 ? 2 : 3;                    // cientos de ft sobre el terreno
// la visibilidad de los modelos es poco fiable (contrastada con los METAR, sale muy baja): sin niebla ni precipitación
// fuerte cuenta como mucho «marginal»; con lluvia o nieve fuerte, como mucho «mala»; solo la niebla llega a «no volar»
const nVis = (v, w) => { if (v < 0) return null; const n = v >= 80 ? 0 : v >= 50 ? 1 : v >= 30 ? 2 : 3;
  return Math.min(n, w === 45 || w === 48 ? 3 : nTiempo(w) >= 2 ? 2 : 1); };
// viento: sobre todo el medio (las rachas de los modelos salen exageradas); las rachas solo si son muy fuertes
const nViento = (s, g) => Math.max(s < 12 ? 0 : s < 18 ? 1 : s < 25 ? 2 : 3, g < 25 ? 0 : g < 30 ? 1 : g < 38 ? 2 : 3);
function nTiempo(w) {
  if (w >= 95 || w === 45 || w === 48) return 3;                                      // tormenta, niebla
  if ([65, 67, 75, 82, 86, 66, 73, 81].includes(w)) return 2;                         // lluvia/nieve fuerte, chubascos fuertes
  if ((w >= 51 && w <= 63) || w === 71 || w === 77 || w === 80 || w === 85) return 1;  // llovizna, lluvia débil o moderada, nieve débil
  return 0;
}
function datos(cel, i) {
  const [, , , b, v, g, w, s] = cel;
  return {b: b[i], v: v[i], g: g[i], w: w[i], s: s[i]};
}
function nivel(d, por) {
  const n = {techo: nTecho(d.b), vis: nVis(d.v, d.w), viento: nViento(d.s, d.g), tiempo: nTiempo(d.w)};
  if (por !== 'vfr') return n[por];
  return Math.max(...Object.values(n).filter(x => x != null));
}
const WMO = w => w >= 95 ? 'tormenta' : w === 45 || w === 48 ? 'niebla' : w >= 85 ? 'chubascos de nieve' : w >= 80 ? 'chubascos'
  : w >= 71 ? 'nieve' : w >= 61 ? (w >= 65 ? 'lluvia fuerte' : w >= 63 ? 'lluvia' : 'lluvia débil') : w >= 51 ? 'llovizna'
  : w === 3 ? 'cubierto' : w === 2 ? 'nubes y claros' : w === 1 ? 'poco nuboso' : 'despejado';

// ---------- datos ----------
let meteo = null, meteoP = null, metarSt = null;
const desde = f => fetch((location.hostname.endsWith('github.io') ? '' : PAGES) + f, {cache: 'no-cache'})
  .then(r => r.ok ? r.json() : Promise.reject(r.status))
  .catch(() => fetch(f, {cache: 'no-cache'}).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).catch(e => { CV().log?.('red', `${f} sin cargar (el panel dice que no ha llegado): ${e?.message || e}`, 1); return null; }));
function carga() {
  // se vuelve a pedir si lo que hay tiene más de una hora (en GitHub se renueva cada 3 horas)
  if (meteoP && !(meteo && Date.now() - meteo._t > 3600e3)) return meteoP;
  return meteoP = desde('data/meteo.json').then(d => {
    if (d?.cells?.length && d.v === 2) { d._t = Date.now(); meteo = d; } return meteo;
  });
}
const t0Ms = () => meteo ? meteo.t0 * 1000 : 0;
function horaActual() { return meteo ? Math.max(0, Math.min(meteo.n - 1, Math.floor((Date.now() - t0Ms()) / 3600e3))) : 0; }
const idx = ms => meteo ? Math.max(0, Math.min(meteo.n - 1, Math.round((ms - t0Ms()) / 3600e3))) : 0;
const fijaHora = auto => CV().cuando.setFija(t0Ms() + hora * 3600e3, 'meteo', auto);
const horaTxt = i => new Date(t0Ms() + i * 3600e3).toLocaleString('es-ES', {weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'});

// ---------- capas ----------
const pane = map.createPane('meteo'); pane.style.zIndex = 355; pane.style.pointerEvents = 'none';
const mpane = map.createPane('metarp'); mpane.style.zIndex = 402; mpane.style.pointerEvents = 'none';
const mrend = L.canvas({pane: 'metarp', padding: 0.2});
const capaMetar = L.layerGroup();
// ---------- el campo de colores ----------
// Cada zona tiene su nota (0 buena … 3 no volar) en su centro; entre centros se mezcla con sus cuatro vecinas
// (bilineal). Las que faltan (mar, país apagado en Filtros) no cuentan, y el color se desvanece hacia ellas.
const RGB = COL.map(h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)));
const SIN = [148, 163, 184];                               // gris: zona sin dato
const colorDe = n => { const i = Math.min(2, Math.floor(n)), t = n - i; return RGB[i].map((c, j) => c + (RGB[i + 1][j] - c) * t); };
let campo = null, malla = null;                            // malla: por tamaño de zona, índice entero del centro → nº de zona
function pintaRejilla() {
  if (!meteo) return;
  campo = campo || CV().campo({pane: 'meteo'});
  if (!malla) { malla = {}; meteo.cells.forEach((c, k) => { const s = c[2]; (malla[s] ??= new Map()).set(Math.round(c[0] / s - .5) * 100000 + Math.round(c[1] / s - .5), k); }); }
  const i = Math.min(hora, meteo.n - 1), cu = CV().cuando, lleg = cu.llegadaMeteo;
  // undefined: no cuenta (país apagado); null: sin dato (gris tenue)
  const nv = meteo.cells.map(cel => { if (!CV().celdaOn(cel)) return undefined;
    const n = nivel(datos(cel, lleg ? idx(cu.en(cel[0], cel[1])) : i), st.por); return Number.isFinite(n) ? n : null; });
  const S = Object.keys(malla).map(Number);
  campo.pon((la, lo) => {
    let suma = 0, peso = 0, gris = 0;
    for (const s of S) {
      const fy = la / s - .5, fx = lo / s - .5, j = Math.floor(fy), ii = Math.floor(fx), ty = fy - j, tx = fx - ii, M = malla[s];
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const k = M.get((j + a) * 100000 + ii + b); if (k === undefined) continue;
        const n = nv[k]; if (n === undefined) continue;
        const w = (a ? ty : 1 - ty) * (b ? tx : 1 - tx);
        if (n === null) gris += w; else { suma += n * w; peso += w; }
      }
    }
    if (peso > 0) { const c = colorDe(suma / peso); return [c[0], c[1], c[2], 92 * Math.min(1, peso * 1.6)]; }
    return gris > 0 ? [...SIN, 32 * Math.min(1, gris * 1.6)] : null;
  });
}
const quitaCampo = () => campo?.quita();
async function pintaMetar() {
  capaMetar.clearLayers();
  if (!st.metar) return;
  const d = await CV().metar?.data?.(); if (!d?.estaciones) return;
  metarSt = d.estaciones;
  // solo con la hora de ahora (o casi): el METAR es lo observado, no una previsión
  if (meteo && !CV().cuando.llegadaMeteo && hora - horaActual() >= 3) return;
  for (const e of d.estaciones) {
    if (e.lat == null || !e.cat || !CV().paisOn(CV().paisIcao(e.id || e.icao))) continue;
    const viejo = Date.now() / 1000 - e.t > 3 * 3600;
    L.circleMarker([e.lat, e.lon], {renderer: mrend, interactive: false, radius: 10, fill: false, weight: 3.5,
      color: viejo ? '#94a3b8' : METCOL[e.cat] || '#94a3b8', dashArray: viejo ? '3 3' : null}).addTo(capaMetar);
  }
}

// ---------- panel (el mismo formato que el de los buitres: abajo a la izquierda, con cabecera y «Minimizar») ----------
const small = () => innerWidth <= 860;
const EXP = `La previsión va por zonas de unos <b>50 km</b> y el color pasa de una a la de al lado poco a poco. Cada zona se colorea según su <b>peor dato</b> a la hora a la que llegarías a ella («Cuando llegues», con una ruta o en modo vuelo) o a la que elijas («Hora fija»):
      techo de nubes estimado, visibilidad, viento y lluvia o tormentas.<br>
      · <b style="color:#16a34a">Verde</b>: buena para VFR. · <b style="color:#ca8a04">Amarillo</b>: marginal, con cuidado.<br>
      · <b style="color:#ea580c">Naranja</b>: mala. · <b style="color:#dc2626">Rojo</b>: no volar.<br>
      Los <b>aros</b> de los aeropuertos son el <b>METAR</b> (lo observado ahora). Mantén pulsado un punto para ver el detalle.`;
const horaCorta = i => new Date(t0Ms() + i * 3600e3).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const diaTxt = i => new Date(t0Ms() + i * 3600e3).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric'});
const genTxt = () => { const g = meteo?.generado ? new Date(meteo.generado.replace('Z', ':00Z')) : null;
  return g && !isNaN(g) ? g.toLocaleString('es-ES', {weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}) : '—'; };
let ctl = null, panel = null;
// #80: el interruptor de la lengüeta enseña u oculta la capa mientras se usa la app (no se guarda); st.on, el de Capas, decide si hay lengüeta y cómo arranca
let vis = true;
const titulo = () => st.rej ? 'Previsión VFR' : 'METAR';      // (el mismo nombre que su fila en Capas)
const Panel = L.Control.extend({options: {position: 'bottomleft'}, onAdd() {
  const el = L.DomUtil.create('div', 'tpanel mmpanel');
  const li = (col, txt) => `<li><i style="background:${col}"></i>${txt}</li>`;
  const ring = (col, txt) => `<li><i class="ring" style="border-color:${col}"></i>${txt}</li>`;
  el.innerHTML = `<div class="thead"><b class="ttl">${titulo()}</b><span class="tsum"></span>${CV().visBoton('meteo', titulo(), vis)}
      <button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
    <div class="crej"><p class="lt">Calidad para volar en VFR, por zonas</p>
      <details class="texp"${localStorage.getItem('pistalibre-exp-cerrada-meteo') || small() ? '' : ' open'}><summary>¿Qué significan los colores?</summary>${EXP}</details>
      ${CV().cuando.botones()}
      <div class="trow"><button type="button" class="tpaso" data-mm="-1" aria-label="Una hora antes">◀</button>
        <input class="tt" type="range" min="0" max="0" step="1" aria-label="Hora de la previsión">
        <button type="button" class="tpaso" data-mm="1" aria-label="Una hora después">▶</button><output class="tl"></output></div>
      <p class="tdia"><span></span> <button type="button" class="tahora" data-mm="ahora">Ahora</button></p>
      <p class="tmsg"></p>
      <label class="tpor" title="Qué dato colorea el mapa: la calidad VFR de todo junto, o solo el techo, la visibilidad, el viento o la lluvia">Colorear por <select class="td">${Object.entries(POR).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <ul class="tlist">${COL.map((c, k) => li(c, NIVEL[k])).join('')}</ul></div>
    <div class="cmet"><p class="lt">METAR (lo observado ahora)</p>
      <ul class="tlist">${Object.entries(METCOL).map(([k, c]) => ring(c, k)).join('')}</ul>
      <p class="tnote mmmetn"></p></div>
    <p class="tnote tgen mmgen"></p>
    </div>`;
  const min = el.querySelector('.tmin');
  const setMin = m => { el.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !m); localStorage.setItem('pistalibre-meteo-min', m ? '1' : ''); };
  min.onclick = () => setMin(!el.classList.contains('min'));
  if (localStorage.getItem('pistalibre-meteo-min')) setTimeout(() => setMin(true));
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const ex = el.querySelector('details.texp');
  ex.ontoggle = () => localStorage.setItem('pistalibre-exp-cerrada-meteo', ex.open ? '' : '1');
  el.querySelector('.tt').oninput = e => { hora = +e.target.value; refresca(); fijaHora(); };
  el.querySelector('.td').onchange = e => { st.por = e.target.value; save(); refresca(); CV().renderChips?.(); };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-mm]'); if (!b) return;
    hora = b.dataset.mm === 'ahora' ? horaActual() : Math.max(0, Math.min((meteo?.n || 1) - 1, hora + (+b.dataset.mm)));
    refresca(); fijaHora();
  });
  CV().movible(el, '.thead');
  return el;
}});
function pintaBarra() {
  if (!st.on) { ctl?.remove(); return; }
  ctl = ctl || new Panel();
  if (!ctl._map) { ctl.addTo(map); panel = ctl.getContainer(); if (!panel.classList.contains('min')) CV().soloPanel?.(panel); }
  const q = s => panel.querySelector(s);
  q('.ttl').textContent = titulo(); CV().visPon(q('.cajvis'), titulo(), vis);
  const n = meteo?.n || 1, ahora = horaActual(), dif = hora - ahora;
  q('.crej').hidden = !st.rej; q('.cmet').hidden = !st.metar;
  const lleg = CV().cuando.pintaBotones(q('.crej'), true);
  q('.crej .trow').hidden = lleg || CV().cuando.volando; q('.tdia').hidden = lleg;
  const tt = q('.tt'); tt.max = n - 1; if (document.activeElement !== tt || +tt.value !== hora) tt.value = hora;
  tt.disabled = !meteo;
  q('.tl').textContent = meteo ? horaCorta(hora) : '--:--';
  q('.tdia span').textContent = meteo ? `${diaTxt(hora)} · ${dif ? `${dif > 0 ? 'dentro de' : 'hace'} ${Math.abs(dif)} h` : 'ahora'}` : '';
  q('.tahora').hidden = !dif || !meteo;
  q('.td').value = st.por;
  q('.tsum').textContent = st.rej && meteo ? lleg ? 'cuando llegues' : `${diaTxt(hora).split(' ')[0].slice(0, 3)} ${horaCorta(hora)}` : '';
  q('.tmsg').textContent = st.rej && !meteo ? (meteoP ? 'Cargando la previsión… Si no llega, aún no hay previsión disponible (se prepara cada 3 horas).' : '') : '';
  q('.mmmetn').textContent = meteo && !lleg && dif >= 3 ? 'Los METAR solo se ven a la hora de ahora (son lo observado, no una previsión).' : 'Gris discontinuo: METAR de hace más de 3 horas.';
  q('.mmgen').textContent = meteo ? `Previsión Open-Meteo calculada el ${genTxt()} (se renueva cada 3 horas). Orientativa: consulta siempre la meteo oficial (AEMET) antes de volar.` : '';
}
function refresca() {
  if (!st.on) return;
  if (!vis) { quitaCampo(); capaMetar.remove(); return pintaBarra(); }
  if (st.rej) pintaRejilla(); else quitaCampo();
  if (!map.hasLayer(capaMetar)) capaMetar.addTo(map);
  pintaMetar();
  pintaBarra();
}
document.addEventListener('paises', refresca);
async function setOn(on) {
  if (on && CV().capas) { const q = ['pres', 'conv'].filter(k => CV().capas.on[k]); q.forEach(k => CV().capas.toggle(k));   // (un solo mosaico de colores a la vez)
    if (q.length) CV().toast(`He quitado ${q.length > 1 ? 'los buitres y sus térmicas' : q[0] === 'pres' ? 'los buitres' : 'la altura de las térmicas'}: colorean el mapa y se mezclarían con la meteo.`, 4000); }
  st.on = on; save(); vis = true;
  btn?.setAttribute('aria-pressed', on);
  CV().renderChips?.();
  if (!on) { quitaCampo(); capaMetar.remove(); ctl?.remove(); return; }
  pintaBarra();
  if (st.rej) { await carga(); if (meteo && !campo?.puesto) hora = CV().cuando.volando ? horaActual() : idx(CV().cuando.fija); }
  refresca();
}

// ---------- detalle en un punto (pulsación larga: ventana «En este punto») ----------
function enPunto(ll) {
  if (!st.on || !vis || !st.rej || !meteo) return null;
  let cel = null;
  for (const c of meteo.cells) if (Math.abs(ll.lat - c[0]) <= c[2] / 2 && Math.abs(ll.lng - c[1]) <= c[2] / 2) { cel = c; break; }
  if (!cel) return null;
  const cu = CV().cuando, lleg = cu.llegadaMeteo, ms = lleg ? cu.en(ll.lat, ll.lng) : 0, i = lleg ? idx(ms) : hora;
  const d = datos(cel, i), n = nivel(d, 'vfr');
  const fila = (t, v, k) => `<li><span class="mmdot" style="background:${k == null ? '#94a3b8' : COL[k]}"></span>${t}: <b>${v}</b></li>`;
  return `<div class="espat mmat"><b>Meteo prevista · ${lleg ? `cuando llegues (hacia las ${cu.hhmm(ms)}): ${esc(horaTxt(i))}` : esc(horaTxt(i))}</b>
    <p class="mmniv" style="border-color:${COL[n]}"><span class="mmdot" style="background:${COL[n]}"></span>${NIVEL[n]} para VFR</p><ul>
    ${fila('Techo de nubes', d.b >= 99 ? 'sin nubes bajas' : d.b === 0 ? 'niebla o casi a ras de suelo' : `unos ${(d.b * 100).toLocaleString('es-ES', {useGrouping: 'always'})} ft sobre el terreno (estimado, ±500 ft)`, nTecho(d.b))}
    ${fila('Visibilidad', d.v < 0 ? 'sin dato' : d.v >= 200 ? '20 km o más' : `${(d.v / 10).toLocaleString('es-ES', {useGrouping: 'always'})} km`, nVis(d.v, d.w))}
    ${fila('Viento', `${d.s} kt, rachas ${d.g} kt`, nViento(d.s, d.g))}
    ${fila('Tiempo', WMO(d.w), nTiempo(d.w))}</ul>
    <small>Previsión de Open-Meteo para una zona de unos 50 km: orientativa, consulta siempre la meteo oficial (AEMET) antes de volar.</small></div>`;
}

// ---------- botón del mapa y filtros ----------
let btn = null;
// junto a «Buitres» y «Altura de los buitres», con el mismo aspecto
(() => {
  btn = L.DomUtil.create('button', 'mapbtn mmbtn');
  btn.type = 'button'; btn.textContent = 'Meteo'; btn.setAttribute('aria-pressed', st.on);
  btn.title = 'Ver en el mapa lo bueno que está para volar en VFR, hora a hora, y los METAR';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = () => setOn(!st.on);
  const box = map.getContainer().querySelector('.mapbtns');
  if (box) box.append(btn);
  else new (L.Control.extend({options: {position: 'topright'}, onAdd: () => btn}))().addTo(map);
})();
function chips() {
  const el = document.getElementById('mmf'); if (!el) return;
  el.innerHTML = `<div class="chips">
    <button type="button" class="chip" data-mmf="on" aria-pressed="${st.on}">🌦 Meteo en el mapa</button>
    <button type="button" class="chip" data-mmf="rej" aria-pressed="${st.rej}">Previsión por zonas (48 h)</button>
    <button type="button" class="chip" data-mmf="metar" aria-pressed="${st.metar}">METAR en los aeropuertos</button></div>
    <label>Colorear por <select id="mmfpor">${Object.entries(POR).map(([k, l]) => `<option value="${k}"${k === st.por ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
}
(() => {
  const f = document.querySelector('#filters .minitgl')?.closest('fieldset'); if (!f) return;
  const fs = document.createElement('fieldset');
  fs.innerHTML = '<legend>Meteo (verde buena, amarillo marginal, naranja mala, rojo no volar)</legend><div id="mmf"></div>';
  f.after(fs); chips();
  fs.addEventListener('click', e => {
    const b = e.target.closest('[data-mmf]'); if (!b) return;
    const k = b.dataset.mmf;
    if (k === 'on') return setOn(!st.on);
    st[k] = !st[k]; save();
    if (!st.on && st[k]) return setOn(true);
    setOn(st.on);
  });
  fs.addEventListener('change', e => { if (e.target.id === 'mmfpor') { st.por = e.target.value; save(); refresca(); chips(); } });
})();
const rc = CV().renderChips;
CV().renderChips = (...a) => { rc?.(...a); chips(); };

// una capa sola, desde el menú de capas: 'rej' (previsión VFR por zonas) o 'metar'. Encender una con la meteo apagada no
// enciende la otra; apagar la última apaga la meteo entera.
function ver(k, on) {
  const otra = k === 'rej' ? 'metar' : 'rej';
  if (on === undefined) on = !(st.on && st[k]);
  if (on) { if (!st.on) st[otra] = false; st[k] = true; save(); CV().log?.('meteo', `capa ${k} encendida`); return setOn(true); }
  st[k] = false; save(); CV().log?.('meteo', `capa ${k} apagada`);
  return setOn(st.on && st[otra]);
}
const enMapa = v => { if (!st.on) return; vis = !!v; CV().log?.('meteo', `capa ${vis ? 'a la vista' : 'oculta'} desde su lengüeta`); refresca(); CV().onCapas?.(); };
CV().meteoMapa = {ver, enMapa, get titulo() { return titulo(); }, get vis() { return st.on && vis; }, get hora() { return meteo ? t0Ms() + hora * 3600e3 : 0; }, ve: k => st.on && !!st[k], ley:() => st.on && vis && st.rej ? {t: `Meteo · ${st.por === 'vfr' ? 'calidad para volar en VFR' : POR[st.por].toLowerCase()}`, c: COL.map((c, k) => [c, NIVEL[k].toLowerCase()])} : null, get panel() { return panel; }, at: enPunto, setOn, get on() { return st.on; }};
// avanzar sola la hora «ahora» si la app sigue abierta, y renovar los datos
CV().cuando.on(origen => { if (!st.on) return; if (origen !== 'meteo' && meteo) hora = CV().cuando.volando ? horaActual() : idx(CV().cuando.fija); refresca(); });
setInterval(() => { if (st.on && meteo) { const a = horaActual(); if (hora < a) { hora = a; refresca(); fijaHora(true); } const g = meteo.generado; carga().then(() => { if (meteo?.generado !== g) { malla = null; refresca(); } }); } }, 15 * 60e3);
if (st.on) setOn(true);
}
