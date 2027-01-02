{
// NOTAM de la ruta: los NOTAM con zona (áreas temporales, TRA, drones, paracaidismo, ejercicios…) del servicio
// público de ENAIRE (capa «NOTAM» del mapa de drones, INSIGNIA). Se descargan al momento desde el navegador.
// Con una ruta de 2 o más puntos se dibujan en rojo los activos ahora y en naranja discontinuo los que empiezan
// en las próximas 24 h, si cruzan un pasillo de 2 NM a cada lado de la ruta. También entran en el perfil vertical
// y en los avisos «A X ft entras en».
const CV = () => window.CV;
const esc = s => CV().esc(s);
const SRC = 'https://servais.enaire.es/insignias/rest/services/NOTAM/NOTAM_UAS_APP_V3/MapServer/1/query' +
  '?where=1%3D1&outFields=notamId,itemA,itemB,itemC,itemBstr,itemCstr,itemD,itemE,itemF,itemG,qcode,LOWER_VAL,UPPER_VAL,FLYING_LEVELS_DESC,areaSactaName' +
  '&returnGeometry=true&outSR=4326&geometryPrecision=4&maxAllowableOffset=0.001&f=json';
const KEY = 'pistalibre-notam', CORR = 2, SOON = 24 * 3600e3;          // pasillo (NM) y «próximos» (24 h)
const pane = CV().map.createPane('notam'); pane.style.zIndex = 385; pane.style.pointerEvents = 'none';
const rend = L.canvas({pane: 'notam', padding: 0.3});
let sig = '', on = localStorage.getItem(KEY) !== '0', data = null, at0 = 0, loading = null, layer = null, near = [], failed = false;

// referencia de un límite: SFC/GND = suelo; «AGL» = sobre el terreno; «FL» = nivel de vuelo; si no, sobre el nivel del mar
const ref = (txt, v) => /^(SFC|GND)/i.test(txt || '') ? [0, 0] : /AGL|AGND/i.test(txt || '') ? [+v || 0, 0] : /^FL/i.test(txt || '') ? [+v || 0, 2] : [+v || 0, 1];
const lim = t => String(t || '').replace(/^0+(?=\d)/, '').replace(/(\d)(FT|M)\b/, '$1 $2');

function load(force) {
  if (!force && data && Date.now() - at0 < 10 * 60e3) return Promise.resolve(data);
  return loading = loading || fetch(SRC).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => {
    data = (d.features || []).filter(f => f.geometry?.rings?.length).map(f => {
      const a = f.attributes, rings = f.geometry.rings.map(r => r.map(([x, y]) => [y, x]));
      let b0 = 90, b1 = 180, b2 = -90, b3 = -180;
      for (const r of rings) for (const [y, x] of r) { b0 = Math.min(b0, y); b2 = Math.max(b2, y); b1 = Math.min(b1, x); b3 = Math.max(b3, x); }
      return {g: 'notam', id: a.notamId, n: `NOTAM ${a.notamId}${a.areaSactaName ? ` ${a.areaSactaName}` : ''}`, c: '', f: [],
        lo: lim(a.itemF) || 'SFC', hi: lim(a.itemG), l: ref(a.itemF, a.LOWER_VAL), u: ref(a.itemG, a.UPPER_VAL), lof: +a.LOWER_VAL || 0,
        b: a.itemB, e: a.itemC, bs: a.itemBstr, es: a.itemCstr, d: a.itemD || '', txt: a.itemE || '', ad: a.itemA, q: a.qcode, rings, bb: [b0, b1, b2, b3]};
    });
    at0 = Date.now(); failed = false; loading = null;
    return data;
  }).catch(() => { loading = null; failed = true; return data; });
}
// ---- Horario del NOTAM (campo D, en UTC) ----
// Entiende lo habitual en España: «0700-2000», «SR-SS», «MON-FRI 0600-1400», «01-04 09-11 0700-1930»,
// «JAN 27 1915-2359, 28 0000-0730», «DEC 10-11 SR-SS, JAN 04-08 SR-SS», «DAILY», «H24». El mes se arrastra
// a los grupos siguientes. Si no lo entiende, el NOTAM se da por activo y se avisa («horario sin interpretar»).
const DAY = 864e5, WEEK = 7 * DAY;
const MON = {JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11};
const WD = {SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6};
function parseD(d) {
  const s = String(d || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!s) return [];
  let m = null; const out = [];
  for (const g of s.split(',')) {
    const x = {m: null, days: null, wd: null, tt: []};
    for (const tk of g.trim().split(' ')) {
      let r;
      if (tk in MON) m = MON[tk];
      else if (tk === 'DAILY' || tk === '') continue;
      else if (tk === 'H24') x.tt.push(['0000', '2400']);
      else if ((r = tk.match(/^(SR|SS|\d{4})-(SR|SS|\d{4})$/))) x.tt.push([r[1], r[2]]);
      else if ((r = tk.match(/^(\d{2})(?:-(\d{2}))?$/))) {
        x.days ||= new Set();
        const a = +r[1], b = +(r[2] || r[1]);
        if (a < 1 || b > 31 || b < a) return null;
        for (let i = a; i <= b; i++) x.days.add(i);
      } else if ((r = tk.match(/^(SUN|MON|TUE|WED|THU|FRI|SAT)(?:-(SUN|MON|TUE|WED|THU|FRI|SAT))?$/))) {
        x.wd ||= new Set();
        const a = WD[r[1]], b = WD[r[2] || r[1]];
        for (let i = a; ; i = (i + 1) % 7) { x.wd.add(i); if (i === b) break; }
      } else return null;
    }
    if (!x.tt.length) return null;
    x.m = m; out.push(x);
  }
  return out;
}
// orto y ocaso (minutos UTC desde las 00) de un día (días desde 1970) en un punto
function sun(lat, lon, D) {
  const r = Math.PI / 180, J = D - 10957 - lon / 360;
  const M = (357.5291 + 0.98560028 * J) % 360, C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const lam = (M + C + 282.9372) % 360, tr = J + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * lam * r);
  const dec = Math.asin(Math.sin(lam * r) * Math.sin(23.44 * r));
  const w = Math.acos(Math.max(-1, Math.min(1, (Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(dec)) / (Math.cos(lat * r) * Math.cos(dec))))) / r;
  const noon = (tr + 10957.5 - D) * 1440;
  return [noon - w * 4, noon + w * 4];
}
// ventanas [inicio, fin] (ms) de actividad del NOTAM que tocan [from, to]; null si el horario no se entiende
function windows(it, from, to) {
  const end = it.e || Infinity, a = Math.max(from, it.b), z = Math.min(to, end);
  if (a > z) return [];
  if (it.pd === undefined) it.pd = parseD(it.d);
  if (!it.pd) return null;
  if (!it.pd.length) return [[it.b, end]];
  const lat = (it.bb[0] + it.bb[2]) / 2, lon = (it.bb[1] + it.bb[3]) / 2, out = [];
  for (let D = Math.floor(a / DAY) - 1; D <= Math.floor(z / DAY); D++) {
    const dt = new Date(D * DAY);
    let ss = null;
    const mins = v => v === 'SR' || v === 'SS' ? (ss ||= sun(lat, lon, D))[v === 'SR' ? 0 : 1] : v === '2359' ? 1440 : +v.slice(0, 2) * 60 + +v.slice(2);
    for (const g of it.pd) {
      if ((g.m != null && g.m !== dt.getUTCMonth()) || (g.days && !g.days.has(dt.getUTCDate())) || (g.wd && !g.wd.has(dt.getUTCDay()))) continue;
      for (const [x, y] of g.tt) {
        let s0 = D * DAY + mins(x) * 60e3, e0 = D * DAY + mins(y) * 60e3;
        if (e0 <= s0) e0 += DAY;
        s0 = Math.max(s0, it.b); e0 = Math.min(e0, end);
        if (e0 > s0 && e0 >= from && s0 <= to) out.push([s0, e0]);
      }
    }
  }
  // juntar las que se tocan (p. ej. «2000-2359» y «0000-0600» del día siguiente)
  out.sort((p, q) => p[0] - q[0]);
  const m = [];
  for (const w of out) { const l = m[m.length - 1]; if (l && w[0] <= l[1] + 60e3) l[1] = Math.max(l[1], w[1]); else m.push(w); }
  return m;
}
// estado del NOTAM durante tu paso por un tramo, w = [inicio, fin] (ms; por defecto, ahora):
// 'act' activo a tu paso · 'unk' en vigor, horario sin interpretar · 'soon' activo a menos de 1 h de tu paso ·
// 'off' en vigor pero fuera de horario a tu paso · null no aplica
const MARGIN = 3600e3;
const nowW = () => { const t = Date.now(); return [t, t]; };
function info(it, w = nowW()) {
  const [t0, t1] = w;
  if ((it.e && it.e < t0 - MARGIN) || it.b > t1 + WEEK) return null;
  const ws = windows(it, t0 - MARGIN, t1 + WEEK);
  if (ws === null) return it.b <= t1 && !(it.e && it.e < t0) ? {s: 'unk'} : it.b <= t1 + MARGIN ? {s: 'soon', a: it.b, z: it.e} : {s: 'off', a: it.b};
  const hit = ws.find(([a, b]) => a <= t1 && b >= t0);
  if (hit) return {s: 'act', a: hit[0], z: hit[1]};
  const near = ws.find(([a, b]) => a <= t1 + MARGIN && b >= t0 - MARGIN);
  if (near) return {s: 'soon', a: near[0], z: near[1]};
  const nx = ws.find(([a]) => a > t1);
  return nx ? {s: 'off', a: nx[0], z: nx[1]} : it.b <= t1 ? {s: 'off'} : null;
}
const state = (it, w) => info(it, w)?.s || null;
const shown = (it, w) => ['act', 'unk', 'soon'].includes(state(it, w));
const hm = ms => { const d = new Date(ms); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const lhm = ms => new Date(ms).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const dd = ms => { const d = new Date(ms), n = new Date(); return d.toDateString() === n.toDateString() ? 'hoy' : d.toDateString() === new Date(+n + DAY).toDateString() ? 'mañana' : `${d.getDate()}/${d.getMonth() + 1}`; };
const at = ms => `${dd(ms)} ${hm(ms)} UTC (${lhm(ms)} local)`;
// franja de actividad: «hoy 07:00–14:00 UTC (08:00–15:00 local)»; si dura más de un día, con las dos fechas
const span = (a, z) => !z || z === Infinity || z - a > WEEK ? `desde ${at(a)}` : dd(a) === dd(z) ? `${dd(a)} ${hm(a)}–${hm(z)} UTC (${lhm(a)}–${lhm(z)} local)` : `${at(a)} → ${at(z)}`;
// frase corta sobre el NOTAM a tu paso (o ahora, sin w)
function now(it, w) {
  const i = info(it, w), pass = w && w[1] - w[0] > 0 ? 'a tu paso' : 'ahora';
  if (!i) return '';
  if (i.s === 'act') return i.z && i.z !== Infinity && i.z - i.a < WEEK ? `activo ${pass}: ${span(i.a, i.z)}` : `activo ${pass}`;
  if (i.s === 'unk') return 'en vigor; horario sin interpretar, compruébalo';
  if (i.s === 'soon') return `activo a menos de 1 h de tu hora: ${span(i.a, i.z)}`;
  return i.a ? `fuera de horario ${pass}; se activa ${at(i.a)}` : `fuera de horario ${pass}`;
}

function inRing(lat, lon, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [yi, xi] = r[i], [yj, xj] = r[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// distancia (NM, aproximada) de un punto al borde de una zona
function edgeNm(lat, lon, rings) {
  const k = Math.cos(lat * Math.PI / 180);
  let m = Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    const ax = (r[i - 1][1] - lon) * k * 60, ay = (r[i - 1][0] - lat) * 60, bx = (r[i][1] - lon) * k * 60, by = (r[i][0] - lat) * 60;
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
    m = Math.min(m, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return m;
}
const hitAt = (it, lat, lon, corr = 0) => lat >= it.bb[0] - corr / 60 && lat <= it.bb[2] + corr / 60 && lon >= it.bb[1] - corr / 45 && lon <= it.bb[3] + corr / 45
  && (it.rings.some(r => inRing(lat, lon, r)) || (corr > 0 && edgeNm(lat, lon, it.rings) <= corr));

// NOTAM (activos o próximos) que tocan el pasillo de un tramo
function forLeg(a, b, all, w) {
  if (!data) return [];
  const d = CV().km(a, b) / 1.852, n = Math.max(2, Math.ceil(d)), out = new Set();
  const cand = data.filter(it => Math.min(a.lat, b.lat) - 0.1 <= it.bb[2] && Math.max(a.lat, b.lat) + 0.1 >= it.bb[0]
    && Math.min(a.lon, b.lon) - 0.13 <= it.bb[3] && Math.max(a.lon, b.lon) + 0.13 >= it.bb[1] && (all ? state(it, w) : shown(it, w)));
  for (const it of cand) for (let i = 0; i <= n; i++)
    if (hitAt(it, a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n, CORR)) { out.add(it); break; }
  return [...out].sort((x, y) => x.b - y.b);
}

const when = it => `${it.bs?.slice(0, 16) || ''} → ${it.es?.slice(0, 16) || 'PERM'} UTC${it.d ? ` · horario ${it.d}` : ''}`;
const TAG = {act: '<span class="nact">activo a tu paso</span>', unk: '<span class="nact">en vigor</span>', soon: '<span class="nsoon">cerca de tu hora</span>', off: '<span class="noff">fuera de horario</span>'};
// NOTAM de la ruta a dibujar: cada uno con su estado más serio entre los tramos que toca y la franja de ese tramo
let nearInfo = new Map();
const RANK = {act: 3, unk: 3, soon: 2};
function routeNotams() {
  const r = CV().ruta, pts = r?.pts || [], tw = r?.times?.() || [], m = new Map();
  for (let i = 1; i < pts.length; i++) for (const it of forLeg(pts[i - 1], pts[i], false, tw[i - 1])) {
    const s = state(it, tw[i - 1]), o = m.get(it);
    if (!o || RANK[s] > RANK[o.s]) m.set(it, {s, w: tw[i - 1]});
  }
  return m;
}
const line = it => { const o = nearInfo.get(it) || {s: state(it)}; return `<b>${esc(it.n)}</b> ${TAG[o.s] || ''}<br>${esc(now(it, o.w))}<br>
  ${esc(it.lo)}–${esc(it.hi)} · ${esc(when(it))}<br><small>${esc(it.txt.slice(0, 300))}${it.txt.length > 300 ? '…' : ''}</small>`; };
const sigOf = m => [...m].map(([it, o]) => it.id + o.s).join();

async function draw() {
  layer?.remove(); layer = null; near = []; nearInfo = new Map();
  const r = CV().ruta, pts = r?.pts || [];
  if (!on || !CV().routeMode || pts.length < 2) { CV().onNotam?.(); return; }
  await load();
  if (!on || !CV().routeMode) return;
  nearInfo = routeNotams();                       // solo activos a tu paso, sin interpretar o a menos de 1 h
  near = [...nearInfo.keys()];
  const soon = it => nearInfo.get(it).s === 'soon';
  layer = L.layerGroup(near.map(it => L.polygon(it.rings, {renderer: rend, pane: 'notam', interactive: false,
    color: soon(it) ? '#ea580c' : '#dc2626', weight: 2, dashArray: soon(it) ? '6 4' : null,
    fillColor: soon(it) ? '#f97316' : '#dc2626', fillOpacity: soon(it) ? 0.12 : 0.18}))).addTo(CV().map);
  sig = sigOf(nearInfo);
  CV().onNotam?.();
}

// para el motor de Ruta óptima (motor-ruta/): los que están activos en algún momento entre desde y hasta (ms). Solo cuentan como zona los que tienen claros la zona, las
// alturas y el horario; los demás van en «dudosos», para enseñarlos si la ruta pasa por ellos
const pies = (txt, l) => { const m = /^FL\s*(\d+)/i.exec(txt || ''); return m ? [+m[1] * 100, 2] : /^UNL/i.test(txt || '') ? [99900, 2] : l; };
function paraMotor(desde, hasta) {
  const zonas = [], dudosos = [];
  for (const it of data || []) {
    if (it.e && it.e < desde || it.b > hasta || /CN$/i.test(it.q || '')) continue;      // (CN: anulado)
    const v = Number.isFinite(it.b) && it.b ? windows(it, desde, hasta) : null; if (v && !v.length) continue;
    const inf = pies(it.lo, it.l), sup = pies(it.hi, it.u), alto = !!it.hi && !(inf[1] === sup[1] && sup[0] <= inf[0]) && sup[0] > 0, baja = /CD$/i.test(it.q || '');
    const x = {id: it.id, nombre: it.n, tipo: /^Q?R[^D]/i.test(it.q || '') ? 'cierre' : 'aviso', anillos: it.rings, bb: it.bb, inf, sup, lo: it.lo, hi: it.hi || '¿?', texto: it.txt.replace(/\s+/g, ' ').slice(0, 160)};
    if (v && alto && !baja) zonas.push({...x, ventanas: v});
    else dudosos.push({...x, ...(alto ? {} : {inf: null, sup: null}), desde: it.b || null, hasta: it.e || null, duda: baja ? 'dice que la zona está desactivada' : !v ? `no se entiende su horario${it.d ? ` (${it.d})` : ''}` : 'no están claras sus alturas'});
  }
  return {zonas, dudosos};
}

CV().notam = {
  paraMotor,
  get on() { return on; }, get failed() { return failed; }, get loaded() { return !!data; },
  toggle() { on = !on; localStorage.setItem(KEY, on ? '1' : '0'); for (const b of document.querySelectorAll('.rpanel .rntmb')) b.setAttribute('aria-pressed', on); draw(); },
  refresh: draw, carga: () => load(), forLeg, cerca: (it, lat, lon) => hitAt(it, lat, lon, CORR), line, when, state, now, at, windows, parseD, sun,
  // para el perfil vertical: los NOTAM de la ruta activos a tu paso que hay en un punto
  hits: (lat, lon) => on ? near.filter(it => nearInfo.get(it)?.s !== 'soon' && hitAt(it, lat, lon)) : [],
  hoverAt: ll => { const h = on ? near.filter(it => hitAt(it, ll.lat, ll.lng)) : []; return h.length ? h.slice(0, 3).map(line).join('<hr>') : null; },
  at: ll => { const h = on ? near.filter(it => hitAt(it, ll.lat, ll.lng)) : []; return h.length ? `<div class="espat ntm">${h.map(line).join('<hr>')}</div>` : null; },
};
// recargar cada 10 min mientras haya una ruta en pantalla
// y cada minuto, si algún NOTAM ha cambiado de estado (entra o sale de su horario), volver a dibujar
setInterval(() => { if (on && CV().routeMode && (CV().ruta?.pts.length || 0) > 1) load(true).then(draw); }, 10 * 60e3);
setInterval(() => { if (on && CV().routeMode && data && sigOf(routeNotams()) !== sig) draw(); }, 60e3);
}
