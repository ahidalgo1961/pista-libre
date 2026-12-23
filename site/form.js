{
// Formulario para que los pilotos propongan correcciones o campos nuevos.
// No hay servidor: la propuesta se envía como "issue" al repositorio de GitHub
// (o se copia como texto). Las aprobadas se pasan a data/correcciones.json.
const REPO = 'https://github.com/ahidalgo1961/pista-libre';
const SFC = ['', 'Hierba', 'Tierra', 'Grava/zahorra', 'Asfalto', 'Hormigón'];
const $ = id => document.getElementById(id);
const CV = () => window.CV;
const dlg = $('fixDlg'), form = $('fixForm');
let cur = null, original = {}, pickMarker = null, lastText = '';

const FIELDS = ['f_n', 'f_icao', 'f_lat', 'f_lon', 'f_elev', 'f_mun', 'f_fqd', 'f_fq', 'f_ulm', 'f_perm', 'f_comb', 'f_tel', 'f_web', 'f_notas'];

function rwRow(r = {}) {
  const i = $('f_rws').children.length;
  const li = document.createElement('div');
  li.className = 'rwrow';
  li.innerHTML = `
    <label>Pista<input id="f_rw${i}_id" placeholder="09/27" maxlength="9"></label>
    <label>Largo (m)<input id="f_rw${i}_len" type="number" inputmode="numeric" min="50" max="5000"></label>
    <label>Ancho (m)<input id="f_rw${i}_wid" type="number" inputmode="numeric" min="5" max="100"></label>
    <label>Superficie<select id="f_rw${i}_sfc">${SFC.map(s => `<option value="${s}">${s || '—'}</option>`).join('')}</select></label>
    <button type="button" class="btn ghost small del" aria-label="Quitar esta pista">Quitar</button>`;
  $('f_rws').append(li);
  li.querySelector(`#f_rw${i}_id`).value = r.id || '';
  li.querySelector(`#f_rw${i}_len`).value = r.len ?? '';
  li.querySelector(`#f_rw${i}_wid`).value = r.wid ?? '';
  li.querySelector(`#f_rw${i}_sfc`).value = SFC.includes(r.sfc) ? r.sfc : '';
  li.querySelector('.del').onclick = () => li.remove();
}
function readRws() {
  return [...$('f_rws').children].map(li => {
    const [id, len, wid, sfc] = li.querySelectorAll('input,select');
    return {id: id.value.trim(), len: +len.value || null, wid: +wid.value || null, sfc: sfc.value};
  }).filter(r => r.id || r.len || r.sfc);
}

function snapshot() {
  const o = {};
  for (const f of FIELDS) o[f.slice(2)] = $(f).value.trim();
  o.rw = JSON.stringify(readRws());
  return o;
}

function openForm(id) {
  cur = id ? CV().byId[id] : null;
  const a = cur || {};
  form.reset();
  $('f_kind').value = cur ? 'corregir' : 'nuevo';
  $('fixTitle').textContent = cur ? `Corregir: ${a.n}` : 'Añadir un campo que falta';
  $('f_kindRow').hidden = !cur;
  const fq = (a.fq || []).find(f => /^(CTAF|UNIC|INFO|A\/G|AFIS|RDO|MULTICOM|TWR)/i.test(f.t)) || (a.fq || [])[0];
  const set = {f_n: a.n, f_icao: a.icao, f_lat: a.lat, f_lon: a.lon, f_elev: a.elev, f_mun: a.mun,
    f_fqd: fq?.d, f_fq: fq?.f, f_ulm: a.c === 'ulm' || a.ulm === true ? 'sí' : (a.ulm === false ? 'no' : ''), f_perm: a.perm, f_tel: a.tel, f_web: a.web, f_notas: a.notas};
  for (const [k, v] of Object.entries(set)) $(k).value = v ?? '';
  $('f_rws').innerHTML = '';
  (a.rw?.length ? a.rw : [{}]).forEach(rwRow);
  original = snapshot();
  showStep('edit'); toggleKind();
  dlg.showModal();
  $(cur ? 'f_kind' : 'f_n').focus();
}

function toggleKind() {
  const closed = $('f_kind').value === 'cerrado';
  form.querySelectorAll('.data').forEach(e => e.hidden = closed);
}
function showStep(s) {
  $('fixEdit').hidden = s !== 'edit'; $('fixDone').hidden = s !== 'done';
}

// Coordenada escrita como la escriba el piloto: 40.4512, 40,4512 (coma decimal), 40°14'06"N, 40 14 06 N, 4°01'35"W o -4,0260.
// Devuelve grados decimales o NaN si no se entiende. 'neg' son las letras del hemisferio negativo (S para latitud, W/O para longitud).
function coord(txt, neg) {
  let t = String(txt || '').trim().toUpperCase().replace(/[″”]/g, '"').replace(/[′’´]/g, "'").replace(/''/g, '"');
  if (!t) return NaN;
  let sg = 1;
  const h = t.match(/[NSEWO]/g);
  if (h) { if (h.length > 1) return NaN; if (neg.includes(h[0])) sg = -1; else if (!'NE'.includes(h[0])) return NaN; t = t.replace(/[NSEWO]/, ' '); }
  if (/^\s*-/.test(t)) { if (!h) sg = -1; t = t.replace('-', ' '); }
  if (/^[\s\d.,]+$/.test(t) && !/\d\s+\d/.test(t.trim())) { const v = +t.trim().replace(',', '.'); return t.trim() && isFinite(v) ? sg * v : NaN; }
  const n = t.replace(/[°º'"]/g, ' ').trim().split(/\s+/).map(x => +x.replace(',', '.'));
  if (!n.length || n.length > 3 || n.some(x => !isFinite(x)) || (n[1] ?? 0) >= 60 || (n[2] ?? 0) >= 60) return NaN;
  return sg * (n[0] + (n[1] || 0) / 60 + (n[2] || 0) / 3600);
}
const latV = () => coord($('f_lat').value, 'S'), lonV = () => coord($('f_lon').value, 'WO');

function validate() {
  const err = [];
  const lat = latV(), lon = lonV(), kind = $('f_kind').value;
  if (kind === 'nuevo' && !$('f_n').value.trim()) err.push('Pon el nombre del campo.');
  if (kind !== 'cerrado') {
    if (!$('f_lat').value || !$('f_lon').value) err.push('Faltan las coordenadas: escríbelas o pulsa «Marcar en el mapa».');
    else if (isNaN(lat) || isNaN(lon)) err.push('No entiendo las coordenadas. Valen 40,4512 y -3,7021 (o con punto), o en grados, minutos y segundos: 40°27\'04"N y 3°42\'08"W.');
    else if (!((lat > 27 && lat < 44.5 && lon > -18.5 && lon < 4.6) || (lat > 32 && lat < 40.5 && lon > -31.5 && lon < -15) || (lat > 41.3 && lat < 51.2 && lon > -5.3 && lon < 9.7))) err.push(`Las coordenadas (${lat.toFixed(4).replace('.', ',')}, ${lon.toFixed(4).replace('.', ',')}) no caen en España, Portugal ni Francia. ¿Falta el signo menos o la W de la longitud?`);
    const f = $('f_fq').value.trim();
    if (f && !(/^\d{3}[.,]\d{1,3}$/.test(f) && +f.replace(',', '.') >= 118 && +f.replace(',', '.') < 137)) err.push('La frecuencia debe estar entre 118,000 y 136,975 MHz (p. ej. 123,500).');
    const w = $('f_web').value.trim();
    if (w && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(w)) err.push('La web tiene que empezar por https:// o http:// (p. ej. https://www.aeroclub.es).');
    const el = $('f_elev').value.trim();
    if (el && !(+el >= -50 && +el <= 4000)) err.push('La elevación va en metros y en estos países está entre -50 y 4.000 m.');
    if ($('f_icao').value.trim() && !/^[A-Z]{4}$/i.test($('f_icao').value.trim())) err.push('El código OACI tiene 4 letras (p. ej. LEMD).');
  }
  if (!$('f_quien').value) err.push('Indica tu relación con el campo.');
  if (kind === 'corregir' && JSON.stringify(snapshot()) === JSON.stringify(original)) err.push('No has cambiado ningún dato.');
  return err;
}

const LABELS = {n: 'Nombre', icao: 'OACI', lat: 'Latitud', lon: 'Longitud', elev: 'Elevación (m)', mun: 'Municipio',
  fqd: 'Indicativo radio', fq: 'Frecuencia (MHz)', ulm: 'Admite ULM', perm: 'Permiso previo', comb: 'Combustible', tel: 'Contacto', web: 'Web', notas: 'Notas', rw: 'Pistas'};

function build() {
  const kind = $('f_kind').value, now = snapshot();
  const changes = {};
  for (const k of Object.keys(now)) if (kind === 'nuevo' ? now[k] && now[k] !== '[]' : now[k] !== original[k]) changes[k] = now[k];
  // formato listo para data/correcciones.json
  const data = {};
  if (changes.n) data.n = changes.n;
  if ('icao' in changes) data.icao = changes.icao.toUpperCase();
  if (changes.lat) data.lat = +latV().toFixed(5);
  if (changes.lon) data.lon = +lonV().toFixed(5);
  if ('elev' in changes) data.elev = changes.elev ? +changes.elev : null;
  if ('mun' in changes) data.mun = changes.mun;
  if ('fq' in changes || 'fqd' in changes) data.fq = now.fq ? [{t: 'CTAF', d: now.fqd || 'Radio', f: now.fq.replace(',', '.')}] : [];
  if ('comb' in changes) { const t = now.comb; delete data.comb; if (t === 'No hay') data.comb = []; else if (/MOGAS|AVGAS|Jet/.test(t)) data.comb = [['MOGAS', 'mogas'], ['AVGAS', 'avgas'], ['Jet', 'jet']].filter(x => t.includes(x[0])).map(x => x[1]); if (data.comb) data.combs = 'pilotos'; }
  if ('ulm' in changes) data.ulm = now.ulm === 'sí' ? true : now.ulm === 'no' ? false : null;
  for (const k of ['perm', 'tel', 'web', 'notas']) if (k in changes) data[k] = changes[k];
  if ('rw' in changes) data.rw = JSON.parse(now.rw).map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== '')));
  if (kind === 'cerrado') data.cerrado = true;

  const a = cur || {};
  const title = kind === 'nuevo' ? `[Campo nuevo] ${now.n}` : kind === 'cerrado' ? `[Cerrado] ${a.n} (${a.id})` : `[Corrección] ${a.n} (${a.id})`;
  const rows = Object.keys(changes).map(k => {
    const before = k === 'rw' ? (a.rw || []).map(r => `${r.id || '?'} ${r.len || '?'} m ${r.sfc || ''}`).join('; ') : original[k];
    const after = k === 'rw' ? JSON.parse(now.rw).map(r => `${r.id || '?'} ${r.len || '?'} m ${r.sfc || ''}`).join('; ') : now[k];
    return `| ${LABELS[k]} | ${String(before || '—').replace(/\|/g, '/')} | ${String(after || '—').replace(/\|/g, '/')} |`;
  });
  const body = [
    kind === 'cerrado' ? `**El campo ${a.n} (${a.id}) está cerrado o ya no se puede usar.**` :
      kind === 'nuevo' ? `**Propuesta de campo nuevo**` : `**Corrección de ${a.n}** — ${location.origin}${location.pathname}#${a.id}`,
    '',
    rows.length ? ['| Dato | Antes | Propuesto |', '|---|---|---|', ...rows].join('\n') : '',
    '',
    `**Quien lo propone:** ${$('f_quien').value}${$('f_firma').value.trim() ? ` — ${$('f_firma').value.trim()}` : ''}`,
    $('f_fuente').value.trim() ? `**Cómo lo sabe:** ${$('f_fuente').value.trim()}` : '',
    '',
    '<details><summary>Datos para data/correcciones.json</summary>',
    '',
    '```json',
    JSON.stringify(kind === 'nuevo' ? {nuevo: Object.assign({id: 'ES-N-' + Date.now().toString(36).toUpperCase()}, data)} : {id: a.id, cambios: data}, null, 1),
    '```',
    '</details>',
  ].filter(x => x !== null).join('\n');
  return {title, body};
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const err = validate();
  $('fixErr').innerHTML = err.map(x => `<li>${CV().esc(x)}</li>`).join('');
  $('fixErr').hidden = !err.length;
  if (err.length) { $('fixErr').scrollIntoView({block: 'nearest'}); return; }
  const {title, body} = build();
  lastText = `${title}\n\n${body}`;
  const url = `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  $('fixGh').href = url.length < 7800 ? url : `${REPO}/issues/new?title=${encodeURIComponent(title)}`;
  $('fixLong').hidden = url.length < 7800;
  $('fixPreview').textContent = lastText;
  showStep('done');
});
$('fixCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(lastText); CV().toast('Texto copiado'); }
  catch { CV().toast('No se pudo copiar: selecciona el texto y cópialo'); }
};
$('fixBack').onclick = () => showStep('edit');
$('fixClose').onclick = $('fixClose2').onclick = () => dlg.close();
$('f_kind').onchange = toggleKind;
$('f_addRw').onclick = () => rwRow();
$('addField').onclick = () => openForm(null);

// Marcar la posición tocando el mapa
$('f_pick').onclick = () => {
  dlg.close();
  $('pickBar').hidden = false;
  CV().map.getContainer().style.cursor = 'crosshair';
  CV().map.once('click', e => {
    $('f_lat').value = e.latlng.lat.toFixed(5); $('f_lon').value = e.latlng.lng.toFixed(5);
    pickMarker?.remove();
    pickMarker = L.circleMarker(e.latlng, {radius: 9, color: '#000', weight: 3, fillColor: '#ffc400', fillOpacity: 1}).addTo(CV().map);
    endPick();
  });
};
function endPick() {
  $('pickBar').hidden = true; CV().map.getContainer().style.cursor = '';
  dlg.showModal();
}
$('pickCancel').onclick = () => { CV().map.off('click'); endPick(); };
dlg.addEventListener('close', () => { pickMarker?.remove(); pickMarker = null; });

window.CV.openForm = openForm;
}
