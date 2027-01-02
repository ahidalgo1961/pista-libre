{
// Las manos de Maverick (y de Claude desde el ordenador, puentemcp.js): lo que hay ahora en pantalla y tocarlo, como lo haría un dedo. Los menús ya los pulsa con
// CV().modos.hazAccion; esto es para lo de dentro de cualquier ventana: botones, casillas, números, listas y barras, con el nombre y la explicación que ve el piloto.
// Por eso no hay que apuntar aquí las ventanas nuevas: si un control tiene su texto y su «title», ya se sabe usar.
// - No ve ni toca: claves, archivos, su propia ventana ni los puntos del mapa. Con Maverick a los mandos, tampoco los mandos ni el Auto-Pilot (los lleva por su sitio).
// - Lo que borra, envía, comparte, acaba un vuelo o sale de la app no lo pulsa: le deja al piloto un botón para confirmarlo.
const CV = () => window.CV, limpio = t => String(t ?? '').replace(/\s+/g, ' ').trim(), $$ = (s, d = document) => [...d.querySelectorAll(s)];
const CTL = 'button, a[href], input, select, textarea, summary, [role=button]';
const NO = '.asiswin, .ordsi, .ordwin, .cursillo, .curlid, .toast, .vozsub, .leaflet-marker-pane, .leaflet-popup-pane, .leaflet-control-attribution, .ayven, .tmin, input[type=password], input[type=file], input[type=hidden]', MANDOS = '.mandowin, .appan, .pilotwin';
const VEN = 'dialog[open], .tpanel, .v2hoja, #detail, .simbar', SERIO = /^\W*(borra|elimina|vac[ií]a|olvida|anula|env[ií]a|manda|presenta|comparte|compartir|publica|descarga|baja(r)? |termina|acaba(r)? el vuelo|cerrar el simulador|salir del simulador|quita(r)? la (llave|clave|cuenta)|invita|llama(r)? )/i;
const ids = new WeakMap(), refs = new Map(); let sig = 0;
const num = e => { let n = ids.get(e); if (!n) { ids.set(e, n = ++sig); refs.set(n, new WeakRef(e)); } return n; };
const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.checkVisibility ? e.checkVisibility({visibilityProperty: true, contentVisibilityAuto: true}) : getComputedStyle(e).visibility !== 'hidden'); };
const vale = e => !e.closest(NO) && !(CV().aipilot?.on && e.closest(MANDOS)) && vis(e);
const titulo = v => limpio(v.querySelector('.ttl, h2, h3')?.textContent || v.getAttribute('aria-label') || v.querySelector('b')?.textContent).slice(0, 70) || 'Ventana';
// un modal tapa todo lo demás: si lo hay, solo se ve ese
const ventanas = () => { const m = $$('dialog[open]').filter(d => d.matches(':modal')).at(-1); return m ? [m] : $$(VEN).filter(v => !v.matches(NO) && vis(v) && !v.parentElement.closest(VEN)); };
function describe(e) {
  const {n, d} = CV().ayuda.datos(e), al = limpio(e.closest('[title]')?.title), cerca = limpio(e.closest('.sst')?.parentElement?.textContent).replace(/[−+]/g, '').trim();
  const x = {n: num(e), nombre: n || cerca.slice(0, 60) || al.slice(0, 60) || 'sin nombre'}, t = e.type;
  if (e.matches('select')) Object.assign(x, {tipo: 'lista', valor: e.value, opciones: [...e.options].slice(0, 40).map(o => limpio(o.textContent) === o.value ? o.value : `${o.value} = ${limpio(o.textContent)}`)});
  else if (e.matches('input, textarea')) { if (t === 'checkbox' || t === 'radio') Object.assign(x, {tipo: 'casilla', encendido: e.checked}); else Object.assign(x, {tipo: t === 'number' || t === 'range' ? 'número' : t === 'text' || t === 'search' || e.matches('textarea') ? 'texto' : t, valor: e.value, ...(e.min !== '' && e.min != null ? {min: e.min} : {}), ...(e.max !== '' && e.max != null ? {max: e.max} : {})}); }
  else { x.tipo = e.matches('a') ? 'enlace' : 'botón'; const p = e.getAttribute('aria-pressed') ?? e.getAttribute('aria-checked') ?? (e.matches('summary') ? String(!!e.parentElement.open) : null); if (p != null) x.encendido = p === 'true'; }
  if (e.disabled) x.apagado = true; const q = d || (al !== x.nombre ? al : ''); if (q && q !== x.nombre) x.que_hace = q.slice(0, 160); return x;
}
const sinT = t => limpio(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lo que hay en pantalla: cada ventana con su texto y sus controles, numerados. busca: solo los controles que lleven esas palabras. */
function lee({busca = ''} = {}) {
  const V = ventanas(), modal = V[0]?.matches('dialog'), P = sinT(busca).split(' ').filter(Boolean), pasa = c => !P.length || P.every(w => sinT(`${c.nombre} ${c.que_hace || ''}`).includes(w)), dentro = v => $$(CTL, v).filter(vale).map(describe).filter(pasa);
  const sueltos = modal ? [] : $$(CTL).filter(e => !V.some(v => v.contains(e)) && !e.closest('#list, header.pais, .leaflet-overlay-pane') && vale(e)).map(describe).filter(pasa);
  const R = V.map(v => { const c = dentro(v), t = limpio(v.innerText); return {ventana: titulo(v), ...(P.length ? {} : {texto: t.length > 1500 ? t.slice(0, 1500) + '…' : t}), controles: c.slice(0, 70), ...(c.length > 70 ? {hay_mas: `${c.length - 70} controles más: usa «busca»`} : {})}; }).filter(x => !P.length || x.controles.length);
  return {ventanas: R, ...(sueltos.length ? {fuera_de_ventanas: sueltos.slice(0, 40)} : {}), ...(!R.length && !sueltos.length ? {nada: P.length ? 'Ningún control a la vista lleva esas palabras. Puede estar en una ventana cerrada (acciones_menu) o en un apartado plegado.' : 'No hay ninguna ventana abierta.'} : {})};
}
const espera = ms => new Promise(r => setTimeout(r, ms));
function escribe(e, v) {
  const P = e.matches('select') ? HTMLSelectElement : e.matches('textarea') ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(e, v);
  for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, {bubbles: true}));
}
/** Toca el control n (el número que dio lee()), o le pone un valor. confirma(nombre, hace): deja el botón al piloto. */
async function toca({n, valor} = {}, confirma) {
  const e = refs.get(+n)?.deref(); if (!e?.isConnected || !vale(e)) return {error: `El control ${n} ya no está a la vista. Vuelve a mirar con ver_ventana.`}; if (e.disabled) return {error: 'Ese control está apagado ahora mismo.'};
  const m = ventanas()[0]; if (m?.matches('dialog') && !m.contains(e)) return {error: `Lo tapa la ventana «${titulo(m)}»: ciérrala antes o trabaja en ella.`};
  const d = describe(e), hay = valor != null && valor !== '', v = String(valor ?? '');
  if (e.matches('a[href]') && !/^#/.test(e.getAttribute('href')) || SERIO.test(d.nombre) || SERIO.test(d.que_hace || '')) return confirma(d.nombre, () => e.isConnected ? e.click() : CV().toast('Ese botón ya no está.'));
  if (e.matches('select')) { const o = [...e.options].find(o => o.value === v) || [...e.options].find(o => sinT(o.textContent) === sinT(v)); if (!hay || !o) return {error: `«${d.nombre}» no tiene «${v}». Opciones: ${d.opciones.join('; ')}`}; escribe(e, o.value); }
  else if (e.matches('input[type=checkbox], input[type=radio]') || d.tipo === 'botón' && d.encendido != null && hay) { const q = /^(true|s[ií]|1|on|encendido)$/i.test(v); if (!hay || d.encendido !== q) e.click(); }
  else if (e.matches('input, textarea')) {
    if (!hay && !e.matches('textarea, [type=text], [type=search]')) return {error: `Di qué valor le pongo a «${d.nombre}».`}; let w = v;
    if (/^(number|range)$/.test(e.type)) { w = +v.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'); if (!Number.isFinite(w)) return {error: `«${d.nombre}» es un número.`}; if (e.min !== '' && w < +e.min || e.max !== '' && w > +e.max) return {error: `«${d.nombre}» va de ${e.min} a ${e.max}.`}; w = String(w); }
    e.focus({preventScroll: true}); escribe(e, w); e.blur();
  } else e.click();
  CV().log?.('manos', `${d.nombre}${hay && d.tipo !== 'texto' ? `: ${v}` : ''}`); await espera(450);
  const D = e.isConnected && vale(e) ? describe(e) : null; return {hecho: d.nombre, ...(D && 'valor' in D ? {ahora: D.valor} : D && 'encendido' in D ? {encendido: D.encendido} : {}), ahora_en_pantalla: lee()};
}
CV().manos = {lee, toca};
}
