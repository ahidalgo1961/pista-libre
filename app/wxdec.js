// Traductor de METAR y TAF a castellano normal, para que se entiendan sin saber el código.
// decodeMetar(texto) → {when, lines: [frases]} · decodeTaf(texto) → {when, valid, lines, periods: [{title, lines}]}
// Las horas del código son UTC; se muestran también en la hora local del dispositivo.
(function () {
const hieloCarb = (T, D) => { const h = D != null && window.CV?.hielo?.carb(T, D); return h && h.n >= 2 ? ` ${h.l}.` : ''; };
const two = n => String(n).padStart(2, '0');
const PTS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const point = d => PTS[Math.round(d / 45) % 8];
const nf = n => n.toLocaleString('es-ES', {useGrouping: 'always'});

// fecha a partir del día del mes y la hora UTC del código (mes actual, o el anterior/siguiente si encaja mejor)
function dateOf(day, hh, mm = 0) {
  const n = new Date();
  let best = null;
  for (const k of [-1, 0, 1]) {
    const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + k, day, hh, mm));
    if (d.getUTCDate() !== day) continue;
    if (!best || Math.abs(d - n) < Math.abs(best - n)) best = d;
  }
  return best || new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), day, hh, mm));
}
function dayWord(d) {
  const n = new Date(), y = new Date(+n - 864e5), t = new Date(+n + 864e5);
  const same = (a, b) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
  return same(d, n) ? 'hoy' : same(d, t) ? 'mañana' : same(d, y) ? 'ayer' : `el día ${d.getDate()}`;
}
const loc = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
const utc = d => `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
const when = d => `${dayWord(d)} a las ${loc(d)} hora local (${utc(d)} UTC)`;
// «2006» (día 20, 06 UTC) → fecha; «2024» = fin del día
const dh = s => { const day = +s.slice(0, 2), h = +s.slice(2, 4); return h === 24 ? new Date(+dateOf(day, 0) + 864e5) : dateOf(day, h); };
const range = (a, b) => {
  const x = dh(a), y = dh(b);
  return dayWord(x) === dayWord(y) ? `${dayWord(x)} de ${loc(x)} a ${loc(y)} hora local (${utc(x)}–${utc(y)} UTC)`
    : `de ${when(x)} a ${when(y)}`;
};

// ---- tiempo presente (lluvia, niebla…) ----
const INT = {'-': 'débil', '+': 'fuerte'};
const DESC = {MI: 'baja', BC: 'en bancos', PR: 'parcial', DR: 'levantada por el viento (a ras de suelo)', BL: 'levantada por el viento',
  SH: 'en chubascos', TS: 'tormenta', FZ: 'engelante'};
const PHEN = {DZ: 'llovizna', RA: 'lluvia', SN: 'nieve', SG: 'cinarra', IC: 'cristales de hielo', PL: 'hielo granulado', GR: 'granizo',
  GS: 'granizo pequeño', UP: 'precipitación desconocida', BR: 'neblina', FG: 'niebla', FU: 'humo', VA: 'ceniza volcánica',
  DU: 'polvo', SA: 'arena', HZ: 'calima', PY: 'rociones', PO: 'remolinos de polvo', SQ: 'turbonada', FC: 'tromba o tornado',
  SS: 'tempestad de arena', DS: 'tempestad de polvo'};
function weather(tk) {
  const m = tk.match(/^(RE)?([-+]|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)*)$/);
  if (!m || (!m[3] && !m[4])) return null;
  const ph = (m[4].match(/../g) || []).map(p => PHEN[p]);
  let s;
  if (m[3] === 'TS') s = 'tormenta' + (ph.length ? ` con ${ph.join(' y ')}` : '');
  else if (m[3] === 'SH') s = ph.length ? `chubascos de ${ph.join(' y ')}` : 'chubascos';
  else s = [ph.join(' y '), m[3] ? DESC[m[3]] : ''].filter(Boolean).join(' ');
  if (m[2] === '-' || m[2] === '+') s += ` ${INT[m[2]]}`;
  if (m[2] === 'VC') s += ' en las proximidades';
  if (m[1]) s = `${s} reciente`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---- grupos comunes a METAR y TAF ----
const COV = {FEW: 'Pocas nubes (1–2 octavos)', SCT: 'Nubes dispersas (3–4 octavos)', BKN: 'Nubes abundantes (5–7 octavos)', OVC: 'Cielo cubierto (8 octavos)'};
function group(tk, ctx) {
  let m;
  if ((m = tk.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) {
    const k = m[4] === 'MPS' ? 1.94384 : 1, v = Math.round(+m[2] * k), g = m[3] ? Math.round(+m[3] * k) : null;
    if (v === 0 && !g) return 'Viento en calma.';
    const dir = m[1] === 'VRB' ? 'Viento de dirección variable' : `Viento del ${point(+m[1])} (${m[1]}°)`;
    return `${dir} a ${v} nudos${g ? `, con rachas de ${g} nudos` : ''}${v >= 25 || g >= 30 ? ' (fuerte)' : g ? ' (racheado)' : ''}.`;
  }
  if ((m = tk.match(/^(\d{3})V(\d{3})$/))) return `Dirección del viento variando entre ${m[1]}° y ${m[2]}°.`;
  if (tk === 'CAVOK') return 'CAVOK: visibilidad de 10 km o más, sin nubes por debajo de 5.000 ft ni cumulonimbos, y sin fenómenos de tiempo significativo. Buen tiempo.';
  if ((m = tk.match(/^(\d{4})(N|NE|E|SE|S|SW|W|NW|NDV)?$/)) && !ctx.vis) {
    ctx.vis = true;
    const v = +m[1], dir = m[2] && m[2] !== 'NDV' ? ` hacia el ${point({N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315}[m[2]])}` : '';
    return v >= 9999 ? 'Visibilidad de 10 km o más.' : v < 1500 ? `Visibilidad muy reducida: ${nf(v)} m${dir}.`
      : v < 5000 ? `Visibilidad reducida: ${nf(v)} m${dir} (por debajo del mínimo VFR de 5 km).` : `Visibilidad de ${nf(v / 1000)} km${dir}.`;
  }
  if ((m = tk.match(/^(\d{4})(N|NE|E|SE|S|SW|W|NW)$/))) return `Visibilidad mínima de ${nf(+m[1])} m hacia el ${point({N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315}[m[2]])}.`;
  if ((m = tk.match(/^R(\d\d[LCR]?)\/([PM])?(\d{4})(?:V([PM])?(\d{4}))?([UDN])?$/)))
    return `Alcance visual en la pista ${m[1]}: ${m[2] === 'P' ? 'más de ' : m[2] === 'M' ? 'menos de ' : ''}${nf(+m[3])} m${m[5] ? ` a ${nf(+m[5])} m` : ''}${m[6] === 'U' ? ', mejorando' : m[6] === 'D' ? ', empeorando' : ''}.`;
  if ((m = tk.match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/))) {
    const h = m[2] === '///' ? null : +m[2] * 100;
    const t = m[3] === 'CB' ? ' de cumulonimbos (tormenta: evítalos)' : m[3] === 'TCU' ? ' de cúmulos de gran desarrollo' : '';
    const low = h != null && (m[1] === 'BKN' || m[1] === 'OVC') && h < 1500 ? ' Techo bajo para VFR.' : '';
    return `${COV[m[1]]}${t}${h != null ? ` a ${nf(h)} ft sobre el aeródromo` : ''}.${low}`;
  }
  if ((m = tk.match(/^VV(\d{3}|\/\/\/)$/))) return `Cielo invisible (niebla o precipitación)${m[1] !== '///' ? `; visibilidad vertical ${nf(+m[1] * 100)} ft` : ''}. No apto para VFR.`;
  if (tk === 'NSC') return 'Sin nubes significativas.';
  if (tk === 'NCD' || tk === 'SKC' || tk === 'CLR') return 'Cielo despejado.';
  if (tk === 'NSW') return 'Fin del tiempo significativo.';
  const w = weather(tk);
  if (w) return `${w}.`;
  return null;
}

function decodeMetar(raw) {
  const tk = String(raw || '').trim().replace(/=$/, '').split(/\s+/), lines = [], ctx = {}, un = [];
  let i = 0, d = null, trend = null;
  if (/^(METAR|SPECI)$/.test(tk[i])) { if (tk[i] === 'SPECI') lines.push('Observación especial (SPECI): el tiempo ha cambiado de forma notable.'); i++; }
  if (/^(COR)$/.test(tk[i])) i++;
  if (/^[A-Z]{4}$/.test(tk[i])) i++;
  let m;
  if ((m = (tk[i] || '').match(/^(\d\d)(\d\d)(\d\d)Z$/))) { d = dateOf(+m[1], +m[2], +m[3]); i++; }
  for (; i < tk.length; i++) {
    const t = tk[i];
    if (t === 'RMK') break;
    if (t === 'AUTO') { lines.push('Observación automática (sin observador).'); continue; }
    if (t === 'COR') continue;
    if (t === 'NIL') { lines.push('Sin observación.'); break; }
    if (t === 'NOSIG') { trend = 'Sin cambios importantes previstos en las próximas 2 horas.'; continue; }
    if (t === 'BECMG' || t === 'TEMPO') {
      const rest = tk.slice(i + 1), end = rest.indexOf('RMK'), body = (end < 0 ? rest : rest.slice(0, end)).filter(x => !/^(FM|TL|AT)\d{4}$/.test(x));
      trend = `En las próximas 2 horas, ${t === 'TEMPO' ? 'a ratos' : 'cambiando a'}: ${conds(body, {}, un).join(' ')}`;
      break;
    }
    if ((m = t.match(/^(M?\d\d)\/(M?\d\d)?$/))) {
      const T = +m[1].replace('M', '-'), D = m[2] != null ? +m[2].replace('M', '-') : null;
      lines.push(`Temperatura ${T} °C${D != null ? `, punto de rocío ${D} °C` : ''}.${D != null ? ` Faltan ${Math.max(0, T - D)} °C para condensar.` : ''}${D != null && T - D <= 2 ? ' Aire casi saturado: riesgo de niebla o nubes bajas.' : ''}${T <= 3 && D != null && T - D <= 3 ? ' Ojo con el hielo en la pista y en las alas.' : ''}${hieloCarb(T, D)}`);
      continue;
    }
    if ((m = t.match(/^Q(\d{4})$/))) { lines.push(`QNH ${+m[1]} hPa (ajusta el altímetro a este valor).`); continue; }
    if ((m = t.match(/^A(\d{4})$/))) { lines.push(`Altímetro ${(+m[1] / 100).toFixed(2)} inHg.`); continue; }
    if (/^WS$/.test(t)) { lines.push('Cizalladura del viento' + (tk[i + 1] === 'ALL' ? ' en todas las pistas.' : ` en la pista ${(tk[i + 2] || '').replace('R', '')}.`)); i += tk[i + 1] === 'ALL' ? 2 : 2; continue; }
    if (/^R\d\d[LCR]?\/\d{6}$/.test(t) || /^R\d\d[LCR]?\/(CLRD|\/\/)/.test(t)) continue;   // estado de la pista: se omite
    const g = group(t, ctx);
    if (g) lines.push(g); else un.push(t);
  }
  if (trend) lines.push(trend);
  if (un.length) lines.push(`(Sin traducir: ${un.join(' ')})`);
  return {when: d ? `Observado ${when(d)}${Date.now() - d > 90 * 60e3 ? ' — ya es antiguo' : ''}.` : '', lines};
}

function conds(tk, ctx, un) {
  const out = [];
  for (const t of tk) {
    let m;
    if ((m = t.match(/^T([XN])(M?\d\d)\/(\d\d)(\d\d)Z$/))) {
      const d = dateOf(+m[3], +m[4]);
      out.push(`Temperatura ${m[1] === 'X' ? 'máxima' : 'mínima'} ${+m[2].replace('M', '-')} °C ${when(d)}.`);
      continue;
    }
    const g = group(t, ctx);
    if (g) out.push(g); else un.push(t);
  }
  return out;
}
function decodeTaf(raw) {
  const tk = String(raw || '').trim().replace(/=$/, '').split(/\s+/), un = [];
  let i = 0, m, issued = '', valid = '', amd = false, vf = null, vt = null;
  if (tk[i] === 'TAF') i++;
  while (/^(AMD|COR)$/.test(tk[i])) { if (tk[i] === 'AMD') amd = true; i++; }
  if (/^[A-Z]{4}$/.test(tk[i])) i++;
  if ((m = (tk[i] || '').match(/^(\d\d)(\d\d)(\d\d)Z$/))) { issued = `Emitido ${when(dateOf(+m[1], +m[2], +m[3]))}${amd ? ' (corregido)' : ''}.`; i++; }
  if ((m = (tk[i] || '').match(/^(\d{4})\/(\d{4})$/))) { valid = `Válido ${range(m[1], m[2])}.`; vf = +dh(m[1]); vt = +dh(m[2]); i++; }
  // trocear en periodos
  const parts = [{title: 'Al principio del periodo', tk: [], kind: 'base', from: vf, to: vt}];
  for (; i < tk.length; i++) {
    const t = tk[i];
    if (t === 'RMK') break;
    let x;
    if ((x = t.match(/^PROB(\d\d)$/))) {
      const tempo = tk[i + 1] === 'TEMPO', r = (tk[i + (tempo ? 2 : 1)] || '').match(/^(\d{4})\/(\d{4})$/);
      parts.push({title: `Con un ${x[1]} % de probabilidad${tempo ? ', a ratos' : ''}${r ? `, ${range(r[1], r[2])}` : ''}`, tk: [], prob: true,
        kind: 'prob', pr: +x[1], tempo, from: r ? +dh(r[1]) : vf, to: r ? +dh(r[2]) : vt});
      i += (tempo ? 1 : 0) + (r ? 1 : 0); continue;
    }
    if (t === 'BECMG' || t === 'TEMPO') {
      const r = (tk[i + 1] || '').match(/^(\d{4})\/(\d{4})$/);
      parts.push({title: `${t === 'TEMPO' ? 'A ratos' : 'Cambio gradual'}${r ? `, ${range(r[1], r[2])}` : ''}`, tk: [], tempo: t === 'TEMPO',
        kind: t, from: r ? +dh(r[1]) : vf, to: r ? +dh(r[2]) : vt});
      if (r) i++; continue;
    }
    if ((x = t.match(/^FM(\d\d)(\d\d)(\d\d)$/))) { const f = dateOf(+x[1], +x[2], +x[3]); parts.push({title: `A partir de ${when(f)}`, tk: [], kind: 'FM', from: +f, to: vt}); continue; }
    parts[parts.length - 1].tk.push(t);
  }
  const periods = parts.filter(p => p.tk.length).map(p => ({title: p.title, lines: conds(p.tk, {}, un), prob: p.prob, tempo: p.tempo}));
  if (un.length) periods.push({title: 'Sin traducir', lines: [un.join(' ')]});
  return {issued, valid, periods, parts, from: vf, to: vt};
}

// ---- TAF para un momento concreto (p. ej. la hora de llegada) ----
// Parte de las condiciones base, aplica los cambios FM y BECMG que ya han empezado y añade lo que puede pasar
// «a ratos» (TEMPO) o con probabilidad (PROB) a esa hora.
const kindOf = t => /(KT|MPS)$/.test(t) ? 'wind' : /^\d{3}V\d{3}$/.test(t) ? 'wvar' : /^(\d{4}([NSEW]{1,2}|NDV)?)$/.test(t) ? 'vis'
  : /^(FEW|SCT|BKN|OVC|VV)|^(NSC|NCD|SKC|CLR)$/.test(t) ? 'cld' : /^T[XN]/.test(t) ? null : 'wx';
function tafAt(raw, ms) {
  const d = decodeTaf(raw);
  if (!d.from || !d.to) return null;
  if (ms < d.from || ms > d.to) return {out: true, valid: d.valid, issued: d.issued};
  let st = {};
  const apply = tk => {
    const n = {};
    for (const t of tk) {
      if (t === 'CAVOK') { n.vis = ['CAVOK']; n.cld = []; n.wx = []; continue; }
      const k = kindOf(t); if (!k) continue;
      (n[k] ||= []).push(t);
    }
    if (n.wind && !n.wvar) n.wvar = [];
    if (n.vis?.[0] !== 'CAVOK' && n.vis && st.vis?.[0] === 'CAVOK') { n.cld ||= ['NSC']; n.wx ||= []; }
    if (n.wx?.includes('NSW')) n.wx = [];
    Object.assign(st, n);
  };
  let changing = null;
  for (const p of d.parts) {
    if (p.kind === 'base') apply(p.tk);
    else if (p.kind === 'FM' && ms >= p.from) { st = {}; apply(p.tk); }
    else if (p.kind === 'BECMG' && ms >= p.from) { apply(p.tk); if (ms < p.to) changing = p; }
  }
  const tk = [...(st.wind || []), ...(st.wvar || []), ...(st.vis || []), ...(st.wx || []), ...(st.cld || [])];
  const ctx = {}, un = [];
  const lines = conds(tk.filter(t => t !== 'CAVOK'), ctx, un);
  if (tk.includes('CAVOK')) lines.splice((st.wind || []).length + (st.wvar || []).length, 0, group('CAVOK', {}));
  const extra = d.parts.filter(p => (p.kind === 'TEMPO' || p.kind === 'prob') && p.from <= ms && ms < p.to && p.tk.length)
    .map(p => ({title: p.kind === 'prob' ? `Con un ${p.pr} % de probabilidad${p.tempo ? ', a ratos' : ''}` : 'A ratos', lines: conds(p.tk, {}, [])}));
  return {lines, extra, changing: changing ? `El tiempo está cambiando a esa hora (cambio gradual ${range0(changing)}).` : '', valid: d.valid, issued: d.issued};
}
const range0 = p => { const a = new Date(p.from), b = new Date(p.to); return `de ${loc(a)} a ${loc(b)} hora local`; };

const api = {decodeMetar, decodeTaf, tafAt, weather};
if (typeof module !== 'undefined') module.exports = api; else window.WXDEC = api;
})();
