{
// La tira de «dónde estás» y la velocidad del tiempo, siempre a la vista (Agustín, 28/12/2026):
// - En qué espacio aéreo está el avión, en vuelo real y en el simulador. Al tocarla, la respuesta entera de «¿Qué zona es?» (consulta.js).
// - En el simulador, ×N: a cuánto va el tiempo. Un toque para verlas y otro para elegir. Es la misma que la de Más → «Tiempo» (gps.js, simX).
// Sale de los espacios que trae la app: ni NOTAM ni activaciones. Donde no hay datos lo dice, en vez de decir que no hay nada.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? ''));
const GR = ['p', 'r', 'ctr', 'tma', 'rmz', 'd', 'tsa'], QUE = {p: 'Prohibida', r: 'Restringida', d: 'Peligrosa', tsa: 'Temporal', rmz: 'RMZ', ctr: 'CTR', tma: 'TMA'};
const grave = it => it.g === 'p' || it.g === 'r' || it.c === 'A', orden = it => (grave(it) ? 0 : 10) + GR.indexOf(it.g), sello = it => it.c && (it.g === 'ctr' || it.g === 'tma') ? `Clase ${it.c}` : QUE[it.g] || 'Zona';
const mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), frec = it => { const m = String((it.f || [])[0] || '').match(/(\d{3})[.,](\d{1,3})/); return m ? `${m[1]},${m[2].padEnd(3, '0')}` : ''; }, PAIS = {FR: 'Francia', PT: 'Portugal', ES: 'España'};
// → {k: 'grave' | 'zona' | 'fuera' | 'no', sello, t, d, L}
function aqui() {
  const e = CV().vueloEstado?.(), E = CV().espacios; if (!CV().vueloCtl?.hay) return null; if (!e || e.lat == null) return {k: 'no', t: 'Espacio aéreo', d: 'Esperando la posición'};
  if (!E?.n?.()) { E?.ensure?.(); return {k: 'no', t: 'Espacio aéreo', d: 'Sin cargar todavía'}; }
  const h = e.real ? CV().vueloCtl.nav().alt : e.ind ?? e.alt, p = CV().paisAt?.(e.lat, e.lon); if (h == null) return {k: 'no', t: 'Espacio aéreo', d: 'Falta la altitud'}; if (p && CV().PAISES[p]?.aparte && !CV().paisCargado(p)) return {k: 'no', t: 'Sin datos aquí', d: `Los espacios de ${PAIS[p] || p} no están cargados`};
  const t = CV().perfil?.altoYa?.(e.lat, e.lon) ?? 0, suelo = it => it.l[1] === 0 && !it.l[0], T = E.hits(e.lat, e.lon, GR, true).filter(it => it.l && it.u);
  const L = T.filter(it => (suelo(it) || h >= E.ftAt(it.l, t)) && h <= E.ftAt(it.u, t)).sort((a, b) => orden(a) - orden(b));
  if (L.length) { const x = L[0], f = frec(x); return {k: grave(x) ? 'grave' : 'zona', sello: sello(x), t: x.n, d: [`${x.lo} a ${x.hi}`, f, x.g === 'd' || x.g === 'tsa' ? 'puede no estar activa' : ''].filter(Boolean).join(' · '), L}; }
  const s = T.filter(it => E.ftAt(it.l, t) > h).sort((a, b) => E.ftAt(a.l, t) - E.ftAt(b.l, t) || orden(a) - orden(b))[0];
  return {k: 'fuera', t: 'Fuera de zonas', d: s ? `Encima, a ${mil(E.ftAt(s.l, t) - h)} ft: ${s.n}${s.c ? `, clase ${s.c}` : ''}` : 'Nada por encima, según los datos de la app', L: []};
}

// ---------- la velocidad del tiempo ----------
let pop = null; const cierra = () => { pop?.remove(); pop = null; for (const b of document.querySelectorAll('.aqx')) b.setAttribute('aria-expanded', 'false'); };
function elige(b) {
  if (pop) return cierra(); const X = CV().simX, r = b.getBoundingClientRect(); pop = Object.assign(document.createElement('div'), {className: 'aqpop'}); pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', 'Velocidad de la simulación');
  pop.innerHTML = `<p>Velocidad de la simulación</p><div>${X.XS.map(x => `<button type="button" data-x="${x}" aria-pressed="${x === X.x}" title="${x === 1 ? 'El tiempo, a su paso' : `Todo pasa ${x} veces más deprisa`}">×${x}</button>`).join('')}</div>`;
  document.body.append(pop); b.setAttribute('aria-expanded', 'true'); const w = pop.offsetWidth, h = pop.offsetHeight; pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`; pop.style.top = `${r.bottom + h + 12 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)}px`;
  pop.onclick = e => { const q = e.target.closest('[data-x]'); if (!q) return; const x = +q.dataset.x; cierra(); X.pon(x); CV().log?.('sim', `velocidad de la simulación: ×${x}`); pintaTodas(); };
}
addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !e.target.closest?.('.aqx')) cierra(); }, true); addEventListener('resize', cierra);
addEventListener('keydown', e => { if (e.key === 'Escape' && pop) { e.preventDefault(); e.stopImmediatePropagation(); cierra(); } }, true);

// ---------- la tira: una en cada pantalla (la cabina, una sola ventana y el vuelo real); las coloca modos.js ----------
const B = new Set();
function barra() {
  const b = Object.assign(document.createElement('div'), {className: 'v2aqui nodrag'}); b.innerHTML = '<button type="button" class="aqe"></button><button type="button" class="aqx" title="Velocidad de la simulación: acelerar o frenar el tiempo" aria-expanded="false" hidden></button>';
  b.onclick = e => { const x = e.target.closest('.aqx'); if (x) return elige(x); if (e.target.closest('.aqe')) { const C = CV().consulta; if (C.abierta) return C.cierra(); C.abre(true); C.pregunta('¿Qué zona es?'); } };
  B.add(b); return b;
}
let ult = null, tu = 0;
function pinta(b) {
  if (!b?.isConnected) return; const a = b.querySelector('.aqe'), x = b.querySelector('.aqx'), sim = CV().vueloCtl?.hay === 'sim' && !CV().simwin?.real, v = CV().simX?.x || 1; if (Date.now() - tu > 400) { ult = aqui(); tu = Date.now(); }
  const q = ult, s = q ? `${q.sello ? `<i>${esc(q.sello)}</i>` : ''}<span><b>${esc(q.t)}${q.L?.length > 1 ? ` <em>y ${q.L.length - 1} más</em>` : ''}</b><small>${esc(q.d)}</small></span>` : ''; if (a._h !== s) { a._h = s; a.innerHTML = s; a.className = `aqe ${q?.k || ''}`; a.title = 'En qué espacio aéreo estás, según los datos de la app: sin NOTAM ni activaciones. Tócalo para verlo entero'; }
  x.hidden = !sim; const xt = `×${v}`; if (x.textContent !== xt) { x.textContent = xt; x.setAttribute('aria-label', `Velocidad de la simulación: por ${v}`); } x.classList.toggle('on', v > 1); if (pop && !sim) cierra();
}
const pintaTodas = () => { for (const b of B) pinta(b); };
CV().aqui = {barra, pinta, pintaTodas, mira: aqui};
}
