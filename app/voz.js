{
// La voz de la app: una sola cola para todo lo que se dice, así nadie pisa a nadie.
// · Quién habla se distingue por la voz (y por un subtítulo): alertas, copiloto (avisos de navegación), ángel, controlador, otros pilotos y tú.
//   La radio lleva además su soplido de fondo y el clic del final; el ángel, dos notas antes de empezar.
// · Una alerta corta lo que esté sonando; al acabar, lo cortado sigue: el ángel, desde la frase en que iba; la radio y la navegación, desde
//   el principio, si aún vienen a cuento.
const CV = () => window.CV, ls = k => { try { return localStorage.getItem(k); } catch { return null; } /* (localStorage bloqueado: como si no hubiera nada) */ };
const KEY = 'pistalibre-voces';
// p: prioridad · cad: lo que aguanta en la cola (s) · max: cuántos esperan como mucho · tono y ritmo de partida
const TIPOS = {
  critica:  {p: 100, cad: 6, max: 1, n: 'Alertas', ic: '⚠', ritmo: 1.15, tono: 1, voz: 'alerta'},
  alerta:   {p: 95, cad: 6, max: 1, n: 'Alerta de tráfico', ic: '⚠', ritmo: 1.15, tono: 1, voz: 'alerta'},
  aviso:    {p: 70, cad: 8, max: 1, n: 'Aviso de tráfico', ic: '⚠', ritmo: 1.1, tono: 1, voz: 'alerta'},
  atc:      {p: 60, cad: 40, max: 3, n: 'Control', ic: '📻', ritmo: 1.05, tono: 0.85, voz: 'atc', radio: true},
  tu:       {p: 55, cad: 15, max: 2, n: 'Tú', ic: '📻', ritmo: 1.05, tono: 1, voz: 'tu', radio: true},
  piloto:   {p: 50, cad: 14, max: 2, n: 'Otro piloto', ic: '📻', ritmo: 1.1, tono: 1, voz: 'piloto', radio: true},
  freq:     {p: 45, cad: 12, max: 2, n: 'Frecuencias', ic: '📻', ritmo: 1.1, tono: 1, voz: 'alerta'},      // (su cartel es el de la radio)
  copiloto: {p: 40, cad: 12, max: 2, n: 'Navegación', ic: '🧭', ritmo: 1.1, tono: 1, voz: 'alerta'},
  lista:    {p: 42, cad: 25, max: 2, n: 'Lista de chequeo', ic: '✓', ritmo: 1.05, tono: 1, voz: 'alerta'},      // (se enciende y se apaga en la propia lista)
  cursillo: {p: 43, cad: 60, max: 1, n: 'Cursillo', ic: '🎓', ritmo: 1, tono: 1, voz: 'alerta'},      // (lo escribe su tarjeta: cursillo.js)
  angel:    {p: 30, cad: 150, max: 3, n: 'Ángel', ic: '👼', ritmo: 1, tono: 1.1, voz: 'angel'},
  maverick: {p: 35, cad: 90, max: 2, n: 'Maverick', ic: '✈', ritmo: 1.05, tono: 0.95, voz: 'maverick'}};
const PAPEL = {alerta: 'Alertas y navegación', angel: 'Ángel', atc: 'Controlador', piloto: 'Otros pilotos', tu: 'Tus llamadas de radio', maverick: 'Maverick'};
// lo que se puede oír o no, a elegir (las alertas suenan siempre)
const OIR = {piloto: ['Otros aviones', 'lo que dicen por la radio los aviones inventados, y lo que les contesta la torre'], atc: ['Controlador', 'lo que te contesta la torre (lo que contesta a los demás va con «Otros aviones»)'], tu: ['Tus llamadas', 'las que hace la app por ti si no llevas los mandos'],
  freq: ['Frecuencias', 'el aviso de a quién toca llamar al acercarte a un espacio o a un campo'], copiloto: ['Navegación', 'puntos de la ruta, altitudes, despegue y toma'], angel: ['Ángel', 'el asistente con IA'], maverick: ['Maverick', 'tu copiloto'], cursillo: ['Cursillos', 'cada paso, leído en voz alta. El 🔊 de su tarjeta lo repite']};
const st = Object.assign({ruido: true, v: {}, off: {}, nover: {}}, (() => { try { return JSON.parse(ls(KEY) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })());
// (antes había una sola casilla de subtítulos para todos; y la voz de las frecuencias se guardaba con la radio)
if (st.subt === false) for (const k in OIR) if (k !== 'freq') st.nover[k] = 1; delete st.subt;
if (ls('pistalibre-radio-voz') === '0') st.off.freq = 1; else delete st.off.freq;
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st));

// ---------- las voces que hay: las del teléfono (plugin nativo) o las del navegador ----------
let nat = [], web = [];
const nativa = () => CV()?.nativo?.('Voz') || null;
const cargaWeb = () => { try { web = window.speechSynthesis?.getVoices?.() || []; } catch { web = []; } };
cargaWeb(); try { window.speechSynthesis?.addEventListener?.('voiceschanged', cargaWeb); } catch { /* sin voces */ }
async function cargaNat() { const n = nativa(); if (!n?.voces) return; for (let i = 0; i < 6 && !nat.length; i++) { nat = (await n.voces().catch(() => null) /* (se reintenta 6 veces; sin voces nativas, se usan las del navegador) */)?.voces || []; if (!nat.length) await new Promise(r => setTimeout(r, 1500)); } }
// (la calidad: las de red suenan mejor, pero en vuelo no hay red; las que no la necesitan van primero)
const lista = lang => { const L = nat.length ? nat.map(v => ({id: v.nombre, lang: v.lang, red: !!v.red, n: v.nombre})) : web.map(v => ({id: v.voiceURI || v.name, lang: v.lang, red: v.localService === false, n: v.name, v}));
  const A = L.filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(lang)), pref = lang === 'en' ? 'en-gb' : 'es-es';
  return A.sort((x, y) => (y.lang.replace('_', '-').toLowerCase() === pref) - (x.lang.replace('_', '-').toLowerCase() === pref) || x.red - y.red || x.n.localeCompare(y.n)); };
const hash = s => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// a cada papel, una voz: la que se haya elegido o, si no, repartidas; cuando no hay bastantes, se distinguen por el tono
function vozDe(it) {
  const T = TIPOS[it.tipo], L = lista(it.lang === 'en' ? 'en' : 'es'), el = it.lang === 'en' ? null : st.v[T.voz], fija = el && L.find(v => v.id === el); let v, tono = T.tono, ritmo = T.ritmo;
  const orden = {alerta: 0, angel: 1, atc: 2, tu: 3, maverick: 4}, otras = L.slice(1);
  if (T.voz === 'piloto') { const h = hash(it.quien); v = fija || (otras.length ? otras[h % otras.length] : L[0]); tono = [0.72, 0.85, 0.95, 1.12, 1.25, 1.35][(h >>> 4) % 6]; ritmo = [1.05, 1.12, 1.2][(h >>> 8) % 3]; }
  else { v = fija || (L.length ? L[orden[T.voz] % L.length] : null); if (L.length < 4 && !fija) tono = {alerta: 1, angel: 1.28, atc: 0.72, tu: 0.9, maverick: 0.82}[T.voz]; }
  return {v, tono, ritmo};
}

// ---------- la cola ----------
let cola = [], act = null, oyendo = false, num = 0, ficha = 0;
// en frases, para poder seguir donde se cortó; la radio va de una pieza
const parte = (t, tipo) => TIPOS[tipo].radio ? [t] : (t.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|$)|[^.!?…]*[.!?…]\S*/g) || [t]).reduce((L, f) => { const u = L.at(-1); if (u != null && (u.length < 25 || !/[.!?…]\s*$/.test(u))) L[L.length - 1] = u + f; else L.push(f); return L; }, []).map(x => x.trim()).filter(Boolean);
function di(t, op = {}) {
  t = String(t || '').replace(/\s+/g, ' ').trim(); const tipo = TIPOS[op.tipo] ? op.tipo : 'copiloto', T = TIPOS[tipo]; const mudo = !!st.off[tipo] && !op.prueba; if (!t || mudo && (st.nover[tipo] || tipo === 'freq' || op.sinSub)) return;
  const it = {id: ++num, t, tipo, lang: op.lang || 'es', quien: op.quien || '', f: parte(t, tipo), i: 0, nace: Date.now(), cad: op.cad || T.cad, cortes: 0, mudo, sinSub: !!op.sinSub, ver: op.ver || t.replace(/(\d) coma (?=\d)/g, '$1,')};      // (sinSub: ya está escrito en otro sitio de la pantalla)
  if (act && act.tipo === tipo && act.t === t || cola.some(x => x.tipo === tipo && x.t === t)) return;   // ya se está diciendo
  cola.push(it);
  const mios = cola.filter(x => x.tipo === tipo && !x.cortes); while (mios.length > T.max) { const x = mios.shift(); cola = cola.filter(y => y !== x); }
  if (act && !oyendo && T.p >= 95 && T.p > TIPOS[act.tipo].p) corta(true); else sigue();
  return it.id;
}
// corta lo que suena; con «vuelve», se queda en la cola para seguir después
function corta(vuelve) {
  const x = act; act = null; ficha++; apaga();
  if (x && vuelve) { x.cortes++; x.cortado = Date.now(); if (x.cortes < 5) cola.push(x); }
  setTimeout(sigue, 80);
}
function apaga() { clearTimeout(perro); ruidoFin(false); try { nativa()?.stop?.()?.catch?.(() => {}); } catch { /* */ } try { window.speechSynthesis?.cancel(); } catch { /* */ } pintaSub(null); }
let perro = null;
function siguiente() {
  const t = Date.now(); cola = cola.filter(x => t - (x.cortado || x.nace) < x.cad * 1000);
  if (!cola.length) return null;
  cola.sort((a, b) => TIPOS[b.tipo].p - TIPOS[a.tipo].p || (b.cortes > 0) - (a.cortes > 0) || a.id - b.id); return cola.shift();
}
function sigue() {
  if (act || oyendo) return; const x = siguiente(); if (!x) return;
  act = x; const k = ++ficha, T = TIPOS[x.tipo], reanuda = x.cortes > 0 && x.i > 0; if (T.radio) x.i = 0;
  const empieza = () => { if (k === ficha) frase(x, k, x.tipo === 'angel' && reanuda ? 'Sigo. ' : ''); };
  if (x.mudo) empieza(); else if (T.radio && st.ruido) { ruidoIni(); setTimeout(empieza, 220); } else if (x.tipo === 'angel' && !reanuda) { notas(); setTimeout(empieza, 420); } else empieza();
}
async function frase(x, k, antes = '') {
  if (k !== ficha) return; const f = x.f[x.i];
  if (f == null) { ruidoFin(true); act = null; pintaSub(null); setTimeout(sigue, TIPOS[x.tipo].radio ? 350 : 200); return; }
  // entre frase y frase, lo más urgente pasa delante (y esto sigue luego)
  if (x.i > 0 && cola.some(y => TIPOS[y.tipo].p > TIPOS[x.tipo].p && Date.now() - y.nace < y.cad * 1000)) { x.cortes++; x.cortado = Date.now(); cola.push(x); act = null; pintaSub(null); return setTimeout(sigue, 80); }
  pintaSub(x, f); const V = vozDe(x), txt = antes + f; let hecho = false;
  const fin = () => { if (hecho || k !== ficha) return; hecho = true; clearTimeout(perro); x.i++; frase(x, k); };
  clearTimeout(perro); perro = setTimeout(fin, 4000 + txt.length * 130 / V.ritmo);   // si el motor de voz no avisa de que ha acabado, no se atasca
  if (x.mudo) { clearTimeout(perro); return setTimeout(fin, 1500 + txt.length * 45); }      // solo el cartel, el tiempo de leerlo
  const n = nativa();
  if (n) { try { await n.speak({text: txt, rate: V.ritmo, pitch: V.tono, lang: x.lang, voz: V.v?.id || ''}); fin(); } catch { setTimeout(fin, 300); } return; }
  const ss = window.speechSynthesis; if (!ss || !window.SpeechSynthesisUtterance) return setTimeout(fin, 60);
  try { const u = new SpeechSynthesisUtterance(txt); u.lang = V.v?.lang || (x.lang === 'en' ? 'en-GB' : 'es-ES'); if (V.v?.v) u.voice = V.v.v; u.rate = V.ritmo; u.pitch = V.tono; u.onend = fin; u.onerror = fin; x.u = u; ss.speak(u); } catch { setTimeout(fin, 60); }
}

// ---------- los sonidos que dicen quién habla ----------
let ac = null, soplo = null;
const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}) /* (lo reintenta el siguiente sonido) */; return ac; } catch { return null; } /* (sin audio en este navegador: quien llama no suena) */ };
let bufR = null;
function ruidoIni() {
  const c = audio(); if (!c || soplo) return;
  try {
    if (!bufR) { bufR = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = bufR.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = bufR; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.012, t + 0.2); s.connect(f).connect(g).connect(c.destination); s.start(); soplo = {s, g};
  } catch { soplo = null; }
}
function ruidoFin(cola) { const x = soplo; soplo = null; if (!x || !ac) return; const t = ac.currentTime; try { x.g.gain.cancelScheduledValues(t); if (cola) { x.g.gain.setValueAtTime(0.1, t); x.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14); } else x.g.gain.setValueAtTime(0.0001, t); x.s.stop(t + 0.16); } catch { /* */ } }
function notas() { const c = audio(); if (!c || !st.ruido) return; try { [659, 880].forEach((h, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16; o.type = 'sine'; o.frequency.value = h; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.22); }); } catch { /* */ } }

// ---------- el subtítulo: quién habla y qué dice ----------
let sub = null, trasArr = null, tSub = 0;
function pintaSub(x, f) {
  if (x?.sinSub) x = null;
  if (sub?._arr) { trasArr = [x, f]; return; }       // (lo estás arrastrando: lo nuevo, al soltarlo)
  // al acabar de decirlo no se va de golpe: se queda lo que falte para leerlo
  clearTimeout(tSub); if (sub) window.Carteles.cuenta(sub, 0); if (!x) { if (sub && !sub.hidden) { const ms = Math.max(3000, sub._hasta - Date.now()); window.Carteles.cuenta(sub, Date.now() + ms); tSub = setTimeout(() => { if (!sub._arr) sub.hidden = true; window.Carteles.cuenta(sub, 0); }, ms); } return; }
  // (el tráfico, si ya está su aviso en pantalla, no se escribe dos veces: solo se dice)
  if ((x.tipo === 'alerta' || x.tipo === 'aviso') && document.querySelector('.avisos>.trfalert')?.offsetHeight && !x.visto) { x.visto = true; window.Carteles.apunta(x.ver, {quien: 'Tráfico', grave: x.tipo === 'alerta', ojo: x.tipo === 'aviso'}); }
  if (st.nover[x.tipo] || x.tipo === 'freq' || x.visto) { if (sub) sub.hidden = true; return; }
  if (!sub) { sub = Object.assign(document.createElement('div'), {className: 'vozsub'}); sub.innerHTML = '<b></b><span></span>'; document.body.append(sub);
    sub.title = 'Un toque lo cierra. Mantenlo pulsado para moverlo: volverá a salir ahí'; window.Carteles.aspa(sub, () => { trasArr = null; clearTimeout(tSub); sub.hidden = true; window.Carteles.cuenta(sub, 0); }); window.Carteles.mueve(sub, 'voz', () => { trasArr = null; clearTimeout(tSub); sub.hidden = true; }, () => { const a = trasArr; trasArr = null; if (a) pintaSub(...a); else if (!act) pintaSub(null); }); }
  const T = TIPOS[x.tipo]; const nueva = sub.hidden || sub._id !== x.id; sub.className = `vozsub n-${T.p >= 95 ? 'rojo' : x.tipo === 'aviso' ? 'ambar' : T.radio ? 'radio' : x.tipo === 'angel' || x.tipo === 'maverick' ? 'ia' : 'info'} v-${T.voz} t-${x.tipo}`; sub.hidden = false;
  sub.querySelector(':scope > b').textContent = `${T.ic} ${x.quien || T.n}`; const tx = T.radio || x.t.length <= 240 ? x.ver : f; if (sub.querySelector(':scope > span').textContent !== tx || sub._id !== x.id) sub._hasta = Date.now() + window.Carteles.lectura(tx); sub.querySelector(':scope > span').textContent = tx;
  if (sub._id !== x.id) { sub._id = x.id; window.Carteles.apunta(x.ver, {quien: x.quien || T.n, grave: T.p >= 95, ojo: x.tipo === 'aviso', radio: T.radio, ia: x.tipo === 'angel' || x.tipo === 'maverick'}); }
  if (nueva) { if (!window.Carteles.ponOido(sub)) colocaSub(); window.Carteles.aparta(sub); }      // (lo que ya está escrito no cambia de sitio)
}
// dónde va el cartel: en el mapa, al pie, justo encima de los botones que haya abajo; en el simulador y en vuelo, abajo están
// los mandos y los números (VEL, ALT, VS…), así que va arriba, debajo de las barras, sobre el cielo de la vista 3D
function colocaSub() {
  const arriba = (document.body.dataset.modo || 'mapa') !== 'mapa';
  for (const k of ['left', 'right', 'transform', 'margin']) sub.style.removeProperty(k); sub.style.top = 'auto'; sub.style.bottom = '6px';
  const r = sub.getBoundingClientRect(); let lim = arriba ? 0 : innerHeight;
  for (const b of document.querySelectorAll('button, input, select')) {
    if (!b.offsetParent || b.closest('.vozsub')) continue;
    const q = b.getBoundingClientRect();
    if (!q.height || q.right < r.left || q.left > r.right) continue;
    if (arriba ? q.bottom > innerHeight * (document.body.dataset.modo === 'vuelo' ? 0.36 : 0.25) : q.top < innerHeight * 0.75) continue;
    lim = arriba ? Math.max(lim, q.bottom) : Math.min(lim, q.top);
  }
  if (arriba) { sub.style.bottom = 'auto'; sub.style.top = `${lim + 6}px`; }
  else sub.style.bottom = `${Math.max(6, innerHeight - lim + 6)}px`;
}

// ---------- los ajustes ----------
let dlg = null;
function ajustes() {
  cargaWeb(); if (!dlg) { dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg vozdlg'}); document.body.append(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.vzx')) return dlg.close(); const b = e.target.closest('[data-prueba]'); if (b) prueba(b.dataset.prueba); if (e.target.closest('.vzr')) CV().radio?.ventana?.(), dlg.close(); });
    dlg.addEventListener('change', e => { const o = e.target.dataset.oir, k = e.target.dataset.papel, w = e.target.dataset.ver; if (w) { if (e.target.checked) delete st.nover[w]; else { st.nover[w] = 1; if (act?.tipo === w) pintaSub(null); } return guarda(); } if (o) { ponOir(o, e.target.checked); dlg.querySelector('.vzq').textContent = porque(); return; } if (e.target.dataset.mis != null) { localStorage.setItem('pistalibre-sim-misradios', e.target.checked ? '1' : '0'); return CV().simUI?.(); } if (k) { if (e.target.value) st.v[k] = e.target.value; else delete st.v[k]; } else st[e.target.dataset.op] = e.target.checked; guarda(); }); }
  const L = lista('es'), op = k => `<option value="">Automática</option>${L.map((v, i) => `<option value="${CV().esc(v.id)}"${st.v[k] === v.id ? ' selected' : ''}>${i + 1}. ${CV().esc(v.n)}${v.red ? ' (con internet)' : ''}</option>`).join('')}`;
  dlg.innerHTML = `<h3>🔊 Qué se oye y qué se ve</h3><table class="vzt"><tr><th></th><th>🔊 Se oye</th><th>💬 Cartel</th></tr>${Object.entries(OIR).map(([k, [n, d]]) => `<tr><td><b>${n}</b><small>${d}</small></td><td><input type="checkbox" data-oir="${k}" aria-label="${n}: se oye" ${st.off[k] ? '' : 'checked'}></td><td>${k === 'cursillo' ? '' : `<input type="checkbox" data-ver="${k}" aria-label="${n}: sale el cartel" ${st.nover[k] ? '' : 'checked'}>`}</td></tr>`).join('')}</table>
    <p class="vzq hint" role="status">${CV().esc(porque())}</p>
    <label class="vzc"><input type="checkbox" data-mis ${localStorage.getItem('pistalibre-sim-misradios') === '0' ? '' : 'checked'}> La app hace mis llamadas en el circuito (si no llevas los mandos)</label>
    <p class="hint">Las alertas de tráfico y terreno suenan siempre. Todo lo que se dice por la radio queda escrito, se oiga o no. <button type="button" class="btn small ghost vzr">📻 Ver la conversación</button></p>
    <details class="vzd"><summary>🗣 Con qué voz habla cada uno</summary><p class="hint">Cada uno habla con su voz. ${L.length > 3 ? '' : `Este aparato tiene ${L.length === 1 ? 'una sola voz' : `${L.length} voces`} en español, así que se distinguen también por el tono. ${nat.length || nativa() ? 'Puedes instalar más en los ajustes de Android → Síntesis de voz.' : ''}`}</p>
    ${Object.entries(PAPEL).map(([k, n]) => `<div class="vzf"><label>${n}<select data-papel="${k}">${op(k)}</select></label><button type="button" class="btn small ghost" data-prueba="${k}" aria-label="Probar la voz: ${n}">🔊 Probar</button></div>`).join('')}</details>
    <label class="vzc"><input type="checkbox" data-op="ruido" ${st.ruido ? 'checked' : ''}> Sonido de radio y aviso del ángel</label>
    <p style="text-align:right"><button type="button" class="btn small vzx">Hecho</button></p>`;
  if (!dlg.open) dlg.showModal();
}
const PRUEBA = {alerta: ['aviso', 'Tráfico, a las dos, una milla y media, a tu altura.'], angel: ['angel', 'Soy el ángel. Así te hablo yo: con calma y sin prisa.'], atc: ['atc', 'Eco Charlie Alfa Bravo Charlie, viento uno cuatro cero grados, seis nudos, autorizado a aterrizar, pista uno cuatro.'],
  piloto: ['piloto', 'Robledillo tráfico, Eco Charlie Delta Eco Foxtrot, final, pista uno cuatro.'], tu: ['tu', 'Robledillo tráfico, Eco Charlie Alfa Bravo Charlie, viento en cola derecha, pista uno cuatro.'], maverick: ['maverick', 'Soy Maverick. Yo llevo el avión y tú eliges de qué hablamos.']};
function prueba(k) { const [tipo, t] = PRUEBA[k]; calla(); di(t, {tipo, prueba: true, quien: tipo === 'piloto' ? 'EC-DEF' : ''}); }
function ponOir(k, v) { if (!OIR[k]) return; if (v) delete st.off[k]; else { st.off[k] = 1; calla(k); } if (k === 'freq') localStorage.setItem('pistalibre-radio-voz', v ? '1' : '0'); guarda(); marca(); }
const marca = () => { const n = ['piloto', 'atc', 'tu'].filter(k => !st.off[k]).length; for (const b of document.querySelectorAll('[data-w="oir"]')) { b.textContent = n ? '🔊 Radios' : '🔇 Radios'; b.setAttribute('aria-pressed', String(n > 0)); } };
// por qué no se oye ahora mismo a los demás, si es que no se oye
function porque() {
  const S = CV().simEstado?.(), n = CV().trafSim?.n || 0, x = CV().simX?.x || 1;
  if (!nativa() && !window.speechSynthesis) return 'Este navegador no sabe hablar: las radios solo salen escritas.';
  if (!nativa() && !lista('es').length) return 'Este navegador no tiene ninguna voz en español: puede que no se oiga nada. Se instalan en los ajustes del sistema.';
  if (!S) return 'Los demás aviones solo hablan en el simulador.';
  if (st.off.piloto) return 'Has quitado las radios de los otros aviones.';
  if (!n) return 'No hay aviones inventados: elige cuántos en 🛩, en la barra del simulador.';
  if (S.pausa) return 'El simulador está en pausa.';
  if (x > 5) return `Vas a ×${x}: por encima de ×5 las radios solo se escriben en «📻 Radio: conversación».`;
  return `Hay ${n} ${n === 1 ? 'avión inventado' : 'aviones inventados'}: hablan por turnos, uno cada 10 o 15 segundos, si están a menos de 14 NM.`;
}
// calla: lo que suena y lo que espera (todo, o solo de unos tipos)
function calla(...tipos) { const va = x => !tipos.length || tipos.includes(x.tipo); cola = cola.filter(x => !va(x)); if (act && va(act)) corta(false); }
setInterval(marca, 3000);
CV().voz = {recoloca() { if (sub && !sub.hidden && !sub._arr && !window.Carteles.ponOido(sub)) colocaSub(); }, di, calla, ajustes, ponOir, porque, oye: k => !st.off[k], ve: k => !st.nover[k], tipos: TIPOS, vozDe, get hablando() { return !!act; }, get escuchando() { return oyendo; }, get quien() { return act?.tipo || null; }, get ocupada() { return !!act || cola.length > 0; }, get cola() { return cola.map(x => [x.tipo, x.t, x.i, x.cortes]); },
  // mientras te escucha el micrófono, silencio; lo cortado sigue después
  escucha(v) { oyendo = !!v; if (v) { if (act) corta(true); } else setTimeout(sigue, 300); }};
setTimeout(cargaNat, 1500);
}
