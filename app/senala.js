{
// El apodo de este aparato y «Algo falla aquí» (Agustín, 28/12/2026): saber quién manda un aviso sin que nadie se dé de alta, y señalar con el dedo lo que va mal.
// - El apodo se lo inventa la app la primera vez y es fijo («Milano 4821»). Se cambia en «Sugerencias y fallos». No sale del aparato hasta que se manda un aviso o un correo.
// - Señalar: la app se queda quieta (el simulador, en pausa; el vuelo real, no), se toca lo que va mal y se abre «Sugerencias y fallos» (buzon.js) con el sitio ya apuntado.
//   De lo tocado se apunta qué es, su ventana y dónde está; nunca lo escrito en una casilla ni las conversaciones.
const CV = () => window.CV, K = 'pistalibre-apodo', D = document;
const AVES = ['Abejaruco', 'Abubilla', 'Águila', 'Aguilucho', 'Alcotán', 'Alondra', 'Avefría', 'Azor', 'Búho', 'Buitre', 'Cárabo', 'Cernícalo', 'Charrán', 'Chova', 'Cigüeña', 'Cormorán', 'Elanio', 'Garza', 'Gavilán', 'Golondrina', 'Grulla', 'Halcón', 'Jilguero', 'Lechuza', 'Milano', 'Mochuelo', 'Petirrojo', 'Ratonero', 'Vencejo', 'Zorzal'];
const azar = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }, arregla = t => String(t ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24); let mio = null;
const apodo = {
  get yo() { if (mio) return mio; try { mio = arregla(localStorage.getItem(K)); } catch { /* sin almacén */ } if (mio && mio.length > 1) return mio; mio = `${AVES[azar(AVES.length)]} ${1000 + azar(9000)}`; try { localStorage.setItem(K, mio); } catch (e) { CV().log?.('apodo', `solo vale para esta vez: ${e.message}`, 1); } return mio; },
  pon(t) { t = arregla(t); if (t.length < 2) return false; mio = t; localStorage.setItem(K, t); return true; }
};

// ---------- qué hay donde se ha tocado ----------
const VENT = 'dialog,.tpanel,.simwin,.rpanel,#detail,#panel', PRIV = '.asiswin,.angelpanel,.radiowin,.escuchawin,.pilotwin,textarea,input,[contenteditable]', corto = (t, n = 60) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const titulo = w => corto(w && (w.querySelector('h2,.ttl,.phead b')?.textContent || w.getAttribute('aria-label') || w.className.split(' ')[0] || w.id).replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ''), 40);
const ventanas = () => [...new Set([...D.querySelectorAll('.tpanel:not([hidden]):not(.oculto), dialog[open]:not(.buzon)')].filter(w => w.offsetWidth).map(titulo).filter(Boolean))].join(' · ') || 'ninguna';
const ruta = n => { const o = []; for (; n && n !== D.body && o.length < 5; n = n.parentElement) { const c = [...n.classList].filter(x => !/^(on|si|abierto|ayluz|full|min)$/.test(x)).slice(0, 2).map(x => `.${x}`).join(''), k = [...n.attributes].find(a => /^data-/.test(a.name) && a.value && a.value.length < 14); o.unshift(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : c}${k ? `[${k.name}=${k.value}]` : ''}`); if (n.id) break; } return o.join(' > ').slice(-210); };
function que(n) {
  if (!n || n === D.body || n === D.documentElement) return 'la pantalla'; const t = n.closest('.toast'); if (t) return `el cartel «${corto(t.textContent, 90)}»`;
  const c = n.closest('button,a,select,summary,label,input,textarea,[role=button],[role=tab]'); if (c) { const s = c.matches('input,textarea,select') ? c.getAttribute('aria-label') || c.title || c.placeholder : CV().ayuda?.A?.find(x => c.matches(x[1]))?.[2] || CV().ayuda?.datos?.(c)?.n || c.getAttribute('aria-label') || c.textContent || c.title; return `${c.matches('input,textarea,select') ? 'la casilla' : 'el botón'} «${corto(s) || 'sin nombre'}»`; }
  for (const [q, x] of [['.svbox', 'la vista 3D'], ['.espejo', 'el mapa en planta'], ['.svpslot,.miniperfil,.pdlg', 'el perfil vertical'], ['.swinst,.rinst,.motdlg', 'los instrumentos'], ['.leaflet-popup', 'la ficha del mapa'], ['.leaflet-container', 'el mapa']]) if (n.closest(q)) return x;
  const x = !n.closest(PRIV) && n.children.length < 4 && corto(n.textContent, 70); return x ? `el texto «${x}»` : 'la ventana';
}

// ---------- señalar ----------
let on = false, bar = null, pildora = null, pausado = false, t0 = 0, sig = 0;
const encima = () => [...D.querySelectorAll('dialog:modal')].at(-1) || D.body, MIO = '.sebar,.sepil';
function para(seguir = true) { if (!on) return; on = false; bar?.remove(); bar = null; D.body.classList.remove('senalando'); if (seguir && pausado && CV().simPausado?.()) CV().simPausa?.(false); if (seguir) pausado = false; }
function quitaPil() { clearInterval(sig); pildora?.remove(); pildora = null; }
function empieza() {
  if (on) return; CV().ayuda?.on && CV().ayuda.acaba(); CV().ayuda?.cierra?.(); quitaPil(); on = true; t0 = Date.now(); const real = CV().vueloCtl?.hay === 'real';
  pausado = CV().vueloCtl?.hay === 'sim' && !CV().simPausado?.(); if (pausado) CV().simPausa?.(true);
  bar = Object.assign(D.createElement('div'), {className: 'sebar'}); bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Señalar lo que falla');
  bar.innerHTML = `<p><b>Toca lo que va mal</b><small>${real ? 'El vuelo sigue: solo se paran los botones' : 'La app espera'}</small></p><div><button type="button" data-se="mueve" title="La app sigue, y te queda un botón para señalar cuando estés en el sitio">Está en otro sitio</button><button type="button" class="selado" data-se="lado" title="Llevar este cartel al otro lado, si tapa lo que quieres tocar" aria-label="Llevar este cartel al otro lado">⇅</button><button type="button" data-se="no" title="No señalar nada">Cancelar</button></div>`;
  bar.onclick = e => { e.stopPropagation(); const k = e.target.closest('[data-se]')?.dataset.se; if (k === 'no') { para(); CV().log?.('aviso', 'señalar: cancelado'); } if (k === 'lado') bar.classList.toggle('arriba'); if (k === 'mueve') { para(); espera(); } }; encima().append(bar); D.body.classList.add('senalando'); CV().log?.('aviso', 'señalar: empieza');
}
// ir hasta el sitio: la app sigue y queda este botón, también encima de una ventana
function espera() {
  pildora = Object.assign(D.createElement('div'), {className: 'sepil'}); pildora.innerHTML = '<button type="button" data-p="si" title="Ya estoy en el sitio: señalar lo que va mal">👆 Señalar</button><button type="button" data-p="no" title="Dejarlo" aria-label="Dejarlo">✕</button>';
  pildora.onclick = e => { e.stopPropagation(); /* (va dentro de la ventana abierta, que tiene sus propios botones) */ const k = e.target.closest('[data-p]')?.dataset.p; if (k === 'si') empieza(); if (k === 'no') quitaPil(); }; const pon = () => { const d = encima(); if (pildora && pildora.parentElement !== d) d.append(pildora); }; pon(); sig = setInterval(pon, 400);
}
function toca(x, y) {
  const n = D.elementFromPoint(x, y), w = n?.closest(VENT), q = que(n), v = w ? titulo(w) : '', real = CV().vueloCtl?.hay === 'real';
  const s = {t: t0, que: q, ventana: v, sitio: ruta(n), pos: `${Math.round(x / innerWidth * 100)} % de ancho, ${Math.round(y / innerHeight * 100)} % de alto`, ventanas: ventanas(), modo: `${D.body.dataset.modo || '?'}${real ? ' (vuelo real)' : ''}`}; s.dice = `${q}${v && !q.includes(v) ? `, en «${v}»` : ''}`;
  const m = Object.assign(D.createElement('i'), {className: 'semarca'}); m.style.cssText = `left:${x}px;top:${y}px`; encima().append(m); setTimeout(() => m.remove(), 700); CV().log?.('aviso', `señalado: ${s.dice}`);
  bar?.remove(); setTimeout(() => { const p = pausado; para(false); pausado = false; CV().buzon.abre('fallo', s, () => { if (p && CV().simPausado?.()) CV().simPausa?.(false); }); }, 450);
}
let mudo = 0, abajo = null;
const corta = e => {
  if (!on && Date.now() > mudo) return; if (e.target.closest?.(MIO)) return; e.stopImmediatePropagation(); if (e.cancelable && !/^touch|^pointer/.test(e.type)) e.preventDefault();
  if (!on || !bar?.isConnected) return; if (e.type === 'pointerdown') abajo = {x: e.clientX, y: e.clientY}; if (e.type === 'pointerup' && abajo && Math.hypot(e.clientX - abajo.x, e.clientY - abajo.y) < 25) { mudo = Date.now() + 900; abajo = null; toca(e.clientX, e.clientY); }
};
for (const t of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'click', 'dblclick', 'contextmenu', 'wheel']) addEventListener(t, corta, {capture: true, passive: false});
addEventListener('keydown', e => { if (!on) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); para(); } else if (!e.target.closest?.(MIO)) e.preventDefault(); }, true);
CV().apodo = apodo; CV().senala = {empieza, ventanas, get on() { return on; }, get espera() { return !!pildora; }};
}
