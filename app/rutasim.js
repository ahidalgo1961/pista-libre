{
// La ruta, desde la ventana del simulador: un solo botón que dice cómo está y hace lo que toca (elegir, activar o abrir el menú). Es la MISMA ruta que la
// del mapa principal; aquí no se crea ni se edita. Al activarla en el simulador se elige: llevar el avión al punto de partida (gps.js, alOrigen) o ir volando hasta allí.
const CV = () => window.CV, esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const corta = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
let dlg = null;
const ord = (id, a = {}, c) => CV().ordenes.dedo(id, a, c);      // (cada botón lanza su orden: ordenesruta.js)
// dos huecos: la activa (la que se sigue) y la preparada (la que se prepara). Aquí se ven las dos y se cambian con ⇄
const H = () => CV().ruta.h, enRec = f => CV().ruta.con('rec', f);
function como() { const R = CV().ruta, h = H(), act = h.hayAct, hay = act || h.hayRec, rec = h.hayRec ? enRec(() => R.guardada() || R.nombre()) : ''; return {R, hay, act, rec, directa: act && CV().guia.ruta.esDirecta, n: hay ? act && !CV().guia.ruta.esDirecta && CV().guia.ruta.guardada() || CV().guia.ruta.nombre() : ''}; }

// ---------- el botón (dos piezas: la acción y, si hay ruta, ▾ con el menú) ----------
const HTML = '<span class="swver swruta" role="group" aria-label="Ruta"><button type="button" data-w="ruta"></button><button type="button" data-w="rutamenu" title="Las dos rutas, activa y preparada, y tus rutas guardadas" aria-label="Menú de la ruta">▾</button></span>';
function pinta(el) {
  const c = como(), q = el.querySelector('.swruta'); if (!q) return; const [b, m] = q.children, T = !!CV().simTomas?.();
  const h = !c.hay ? '🧭 Elegir ruta' : `${c.act ? '✓' : '▶'} ${c.directa ? '<span class="bt">Directo a </span>' + esc(corta(c.n.split(' → ').pop(), 16)) : esc(corta(c.n, innerWidth < 700 ? 18 : 28))}`;
  if (b._h !== h) { b.innerHTML = b._h = h; } q.classList.toggle('on', c.act); m.hidden = !c.hay; b.disabled = m.disabled = T;
  const t = T ? 'Estás en tomas y despegues: acábalas (🔁) para volver a la ruta' : !c.hay ? 'Elegir una de tus rutas guardadas' : c.act ? 'Ruta activa: pulsa para verla, y la preparada' : 'Activar esta ruta (la misma del mapa principal). En el simulador, pregunta si llevas el avión al punto de partida o vas volando'; if (b.title !== t) b.title = t;
}
const ya = () => { const el = CV().simwin?.el; if (el) pinta(el); };   // (sin esperar al paso siguiente del simulador)
const pulsa = () => { const c = como(); if (!c.hay || c.act) return ord('ver.huecos'); ord('ruta.activar'); };

// ---------- lo que hace ----------
const cab = (t, est = '') => `<div class="hcab"><h2 tabindex="-1" autofocus>${t}${est}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>`;
function pregunta(t, si, ok, otra, ok2) {
  hazDlg(); dlg.innerHTML = `${cab('Ruta')}<p class="rsp">${t}</p><button type="button" class="rsgran" data-x="si" title="${ok}">${ok}</button>${otra ? `<button type="button" class="rsotro" data-x="otra" title="${ok2}">${ok2}</button>` : ''}<button type="button" class="rsotro" data-x="no" title="No cambiar nada">Cancelar</button>`; dlg.scrollTop = 0;
  dlg._si = si; dlg._otra = otra; if (!dlg.open) dlg.showModal();
}
// con el avión ya en el simulador, al activar una ruta se pregunta: llevarlo al punto de partida o ir volando hasta allí. va(false): se lleva; va('volando'): se queda donde está y va
const NM = (a, b) => CV().km(a, b) / 1.852;
function origen(n, a, va, mas = '') {
  const s = CV().simEstado?.(); if (!s) return va(); const d = a ? NM(s, a) : null; if (s.suelo && d != null && d < 1) return va(false);       // (ya está ahí, en tierra)
  const nom = a ? esc(a.icao || CV().ruta.nombreDe(a)) : 'su primer punto', cerca = d != null && d < 1;
  pregunta(`¿Cómo empiezas <b>${esc(n)}</b>? ${cerca ? `Estás volando sobre el punto de partida, <b>${nom}</b>.` : `El punto de partida es <b>${nom}</b>${d == null ? '' : `, a ${d.toLocaleString('es-ES', {maximumFractionDigits: d < 10 ? 1 : 0, useGrouping: 'always'})} NM del avión`}.`}${mas}`,
    () => va(false), 'Llevar el avión al punto de partida', async () => { await va('volando'); if (s.suelo && !CV().enFondo) CV().simDespega?.(); }, cerca ? 'Seguir volando desde aquí' : s.suelo ? 'Despegar e ir volando hasta allí' : 'Ir volando hasta allí');
}
// ⇄: la preparada pasa a activa (y la activa, a preparada). En el simulador se pregunta por dónde empezarla, menos si es la que llevabas hace un momento
// #74: en vuelo, con el traqueteo, un toque doble o triple cambiaba la ruta varias veces: un cambio hecho deja 2,5 s sin otro (el «Deshacer» del cartel sigue a mano)
// (solo si nada ha cambiado desde ese cambio: preparar otra ruta y cambiarla enseguida sí se hace)
let tCambia = 0, tFirma = ''; const PAUSA = 2500, firma = () => `${H().hayAct ? CV().guia.ruta.nombre() : ''}|${H().hayRec ? CV().ruta.con('rec', () => CV().ruta.nombre()) : ''}`, repe = () => Date.now() - tCambia < PAUSA && firma() === tFirma;
function cambia() {
  if (repe()) return CV().log?.('ruta', '⇄ cambiar: otro toque en menos de 2,5 s, no se hace', 1);
  if (!H().hayRec) return CV().toast('No hay ninguna ruta preparada.', 4000); if (CV().simTomas?.()) return CV().toast('Estás en tomas y despegues: acábalas (🔁) para activar una ruta.', 5000);
  const s = CV().simEstado?.(), antes = H().hayAct && !CV().guia.ruta.esDirecta, nada = !H().hayAct;
  const va = aqui => {
    if (repe()) return CV().log?.('ruta', '⇄ cambiar: otro toque en menos de 2,5 s, no se hace', 1);
    cierra(); CV().rutaCtl.cambia(aqui); ya(); tCambia = Date.now(); tFirma = firma(); if (aqui === false) return;      // (con el avión llevado al punto de partida, ya lo dice gps.js, y deshacer no lo devolvería a su sitio)
    CV().toast(`Ahora sigues ${CV().guia.ruta.nombre()}.`, 7000, antes || nada ? {boton: ['Deshacer', () => { nada ? CV().rutaCtl.activar(false) : CV().rutaCtl.cambia(true); ya(); }]} : null);
  }; if (!s || H().sigue != null && !s.suelo) return va();
  origen(como().rec, enRec(() => CV().ruta.pts[0]), va, H().hayAct ? ` La activa pasa a preparada.` : '');
}
// dejar de seguir la activa, con vuelta atrás: en vuelo se toca sin mirar mucho
function quita() {
  const c = como(); if (!c.act) return; const leg = CV().rutaActiva(), f = c.directa ? null : CV().ruta.con('act', () => ({...CV().ruta.foto(), n: c.n})), habia = H().hayRec, esta = !c.directa && CV().guia.ruta.guardada();
  cierra(); CV().rutaCtl.activar(false, 'calla'); ya(); const g = H().bajada;
  const vuelve = async () => {
    if (H().hayAct) return; if (habia) { if (!await CV().ruta.cargaAct(f)) return CV().toast('No he podido volver a activarla. Está en «Mis rutas».', 5000); CV().rutaCtl.activar(true, 'volando'); } else CV().rutaCtl.cambia(true);
    for (let k = 0; k < 60 && leg != null && CV().rutaActiva() != null && CV().rutaActiva() !== leg; k++) CV().rutaCtl.tramo(CV().rutaActiva() < leg ? 1 : -1); ya();      // (al tramo en que iba)
  };
  CV().toast(c.directa ? `Ya no vas directo a ${c.n.split(' → ').pop()}.` : `Ya no sigues ${c.n}. ${habia ? g ? `Queda guardada en «Mis rutas» como «${g}».` : esta ? 'Está en «Mis rutas».' : 'La preparada sigue igual.' : 'Queda preparada.'}`, 8000, f ? {boton: ['Deshacer', vuelve]} : null);
}
// poner una como preparada; si lo que hay allí se perdería, antes se dice
const enRecamara = r => enRec(() => CV().ruta.guardada() === r.n && !CV().ruta.sinGuardar());
function ponla(r, luego) {
  const va = async () => { if (!enRecamara(r) && !(await ord('ruta.cargar', {nombre: r.n}, {r})).ok) return; ya(); luego?.(); return true; }; if (enRecamara(r) || !H().recSinGuardar) return va();
  pregunta(`Tu ruta preparada, <b>${esc(como().rec)}</b>, tiene cambios sin guardar. Si pones <b>${esc(r.n)}</b>, se pierden.`, async () => { if (await enRec(() => CV().ruta.guarda()) && !H().recSinGuardar) va(); }, 'Guardarla y seguir', va, 'Seguir sin guardarla');
}
// una ruta de cero: siempre en la preparada; la activa no se toca. Lo que hubiera allí, si se iba a perder, se ofrece guardar
function nueva() {
  const va = () => { H().vaciaRec(); cierra(); ya(); CV().modos?.crearRuta(true); }; if (!H().recSinGuardar) return va();
  pregunta(`La ruta nueva se prepara donde está <b>${esc(como().rec)}</b>, que no está guardada.${H().hayAct ? ' La activa no se toca.' : ''}`, () => { const n = enRec(() => CV().ruta.anade({...CV().ruta.foto(), n: como().rec})); if (!n) return; va(); CV().toast(`Guardada en «Mis rutas» como «${n}».`, 5000); }, 'Guardarla y empezar la nueva', va, 'Empezar sin guardarla');
}
const elige = r => ponla(r, () => ord('ruta.activar')), mira = (k, id) => { cierra(); ord(id, {cual: k === 'rec' ? 'preparada' : 'activa'}); };
function hazDlg() {
  if (dlg) return; dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja rutasdlg rsdlg'}); document.body.append(dlg); dlg.addEventListener('click', clic);
}
// En el Vuelo, con su mapa a la vista, la ruta es una lengüeta de la derecha, como en el Mapa (orden de Agustín, 30/12/2026): lo mismo, en un cajón (modos.js) y no en una ventana encima.
// Las preguntas (¿cómo empiezas?, ¿la guardas?) siguen saliendo en la ventana: piden una respuesta.
let caj = null;
function hazCaj() { if (!caj) { caj = Object.assign(document.createElement('div'), {className: 'v2hoja rutasdlg rscaj'}); caj.addEventListener('click', clic); document.body.append(caj); } return caj; }
const enCaj = () => document.body.dataset.modo === 'vuelo' && !!CV().cajon?.enVuelo?.();
function clic(e) {
  { const dlg = e.currentTarget;
    if (e.target === dlg || e.target.closest('.v2x')) return cierra();
    if (CV().ruta.lista.clic(e, abre, {activa: elige, para: () => { ord('ruta.desactivar'); abre(); }, ver: r => ponla(r, abre), recalcula: r => { cierra(); ord('ruta.recalcular', {}, {r}); }, edita: r => ponla(r, () => { cierra(); CV().ruta.editaGuardada(); })})) return;
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    if (x === 'no' || x === 'cerrar') return cierra();
    if (x === 'si') { const f = dlg._si; cierra(); return f?.(); }
    if (x === 'otra') { const f = dlg._otra; cierra(); return f?.(); }
    if (x === 'on') return ord('ruta.activar');
    if (x === 'crea') { cierra(); return ord('ruta.editar'); }
    if (x === 'nueva') return ord('ruta.crear');
    if (x === 'copia') { if (ord('ruta.copiar').ok) abre(); return; }
    if (x === 'vacia') { if (H().recSinGuardar && !confirm('La preparada tiene cambios sin guardar. ¿La quitas?')) return; ord('ruta.vaciar'); ya(); return abre(); }
    if (x === 't-' || x === 't+') { ord('ruta.ir', {a: x === 't+' ? 'siguiente' : 'anterior'}); return abre(); }
    if (x === 'int' || x === 'dir') { if (!!CV().rutaCtl.int !== (x === 'int')) ord('ruta.interceptar', x === 'dir' ? {que: 'fin'} : {}); return abre(); }
    if (x === 'alt') { cierra(); return ord('ver.alternativos'); }
    if (x === 'perfil' || x === 'rperfil') return mira(x[0] === 'r' ? 'rec' : 'act', 'ver.perfil');
    if (x === '3d' || x === 'r3d') return mira(x[0] === 'r' ? 'rec' : 'act', 'ver.ruta_3d');
    if (x === 'cam' || x === 'acam') return mira(x === 'cam' ? 'rec' : 'act', 'ver.camaras');
    if (x === 'arevi' || x === 'revi') return mira(x === 'revi' ? 'rec' : 'act', 'ruta.revisar');
    if (x === 'rec') return mira('rec', 'ruta.recalcular');
    if (x === 'guarda') return enRec(() => CV().ruta.guarda()).then(() => abre());
    if (x === 'aguarda') return CV().guia.ruta.guarda().then(() => abre());
    cierra(); if (x === 'off') return ord('ruta.desactivar'); if (x === 'inv') ord('ruta.invertir', H().hayAct ? {cual: 'activa'} : {}); if (x === 'volver') ord('directo.fin'); ya();
  }
}
const cierra = () => { CV().ruta.lista.limpia(); if (dlg?.open) dlg.close(); if (caj?.closest('.cajcuerpo') && CV().cajon?.abierta === 'ruta') CV().cajon.cierra(); };
// ---------- la barra de rutas: qué ruta sigues y cuál tienes preparada, igual en los tres modos (la coloca modos.js) ----------
function barra() {
  const b = Object.assign(document.createElement('div'), {className: 'rbar', hidden: true}); b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Tus rutas');
  b.onclick = e => { const k = e.target.closest('[data-rb]')?.dataset.rb; if (k === 'cambia') ord('ruta.activar'); else if (k === 'quita') ord('ruta.desactivar'); else if (k === 'nueva') ord('ruta.crear'); else if (k) { ord('ver.huecos'); const D = dlg?.open ? dlg : caj; if (k === 'rec') D?.querySelector('.rsrec')?.scrollIntoView({block: 'start'}); } }; return b;
}
function pintaBarra(b, modo) {
  const c = como(), nada = !c.hay || CV().routeMode || !!CV().simTomas?.() || modo === 'sim' && !c.act; b.hidden = nada; if (nada) return;      // (en el simulador, sin activar, ya la enseña y la activa la línea de la ruta; en el Vuelo, desde la v2.116, no hay esa línea: va aquí, con «Activar»)
  const n = (k, t, x, d) => `<button type="button" class="rb-${k}" data-rb="${k}" title="${d}: ${esc(x)}"><i></i><span><small>${t}</small><b>${esc(x.replace(' → ', '→'))}</b></span></button>`;
  const h = `${c.act ? n('act', c.directa ? 'Directo' : 'Activa', c.directa ? c.n.split(' → ').pop() : c.n, 'La ruta que sigues') : ''}${c.act && c.rec ? '<button type="button" class="rb-c" data-rb="cambia" title="Cambiarlas: sigues la preparada, y la activa queda preparada" aria-label="Cambiar la activa por la preparada">⇄</button>' : ''}${c.rec ? n('rec', 'Preparada', c.rec, 'La ruta que tienes preparada') : ''}${c.act ? '' : '<button type="button" class="rb-c on" data-rb="cambia" title="Seguir esta ruta">Activar</button>'}${modo === 'vuelo' ? '' : `<button type="button" class="rb-c rb-nueva" data-rb="nueva" title="Empezar una ruta nueva desde cero${c.act ? '. La que sigues no se toca' : ''}" aria-label="Ruta nueva desde cero">＋ Nueva</button>`}`;
  if (b._h !== h) b.innerHTML = b._h = h;
}
// La ventana: arriba la activa (el tramo y cómo ir); luego la preparada, con ⇄; después, tus rutas guardadas; y al final, desactivarla
let verMis = false;
function abre() {
  if (enCaj() && CV().cajon.abierta !== 'ruta') { CV().cajon.abre('ruta'); return caj; }      // (la lengüeta, al abrirse, vuelve a llamar aquí)
  const enL = enCaj(), dlg = enL ? hazCaj() : (hazDlg(), dlgV()), abierta = (enL || dlg.open) && dlg.querySelector('.rsmos'), sc = abierta ? dlg.scrollTop : 0; if (!abierta) verMis = false;
  const c = como(), R = CV().ruta, G = CV().guia.ruta, L = R.guardadas(), ic = CV().ic || (() => ''), X = CV().rutaCtl, P = G.pts, i = c.act ? CV().rutaActiva() : null, nom = p => esc(p?.icao || p?.n || ''), N = CV().vueloCtl?.nav?.() || {}, dec = v => v.toFixed(1).replace('.', ',');
  const b = (x, t, d, o = '') => `<button type="button" data-x="${x}" title="${d}" ${o}>${t}</button>`, mo = (x, k, t, d, o) => b(x, ic(k, 22) + t, d, o);
  const fila = (x, k, t, d, cls = '') => `<button type="button" class="hfila ${cls}" data-x="${x}" title="${t}">${ic(k, 24)}<span><b>${t}${/^a?revi$/.test(x) ? window.Conexion.PUNTO : ''}</b>${d ? `<small>${d}</small>` : ''}</span></button>`;
  const sim = document.body.dataset.modo === 'sim', espera = sim ? 'El simulador te espera en pausa' : 'Añadir, mover o quitar puntos', consejo = document.querySelector('.gpsbar .gmejor')?.textContent, lat = N.xt != null && !c.directa && i >= 0 ? Math.abs(N.xt) < .1 ? 'en la línea' : `${dec(Math.abs(N.xt))} NM a la ${N.xt > 0 ? 'derecha' : 'izquierda'} de la línea` : '';
  const tramo = !c.act || i == null ? '' : `<div class="rstramo"><div class="rstr">${c.directa ? '' : b('t-', '‹', i > 0 ? 'Tramo anterior' : 'Ir al punto 1', `aria-label="${i > 0 ? 'Tramo anterior' : 'Ir al punto 1'}" ${i < 0 ? 'disabled' : ''}`)}
        <p><small>${c.directa ? 'Directo' : i < 0 ? 'Yendo al punto 1' : `Tramo ${i + 1} de ${P.length - 1}`}</small><b>${i < 0 ? nom(P[0]) : c.directa ? nom(P.at(-1)) : `${nom(P[i])} → ${nom(P[i + 1])}`}</b><small>${N.d != null ? `${dec(N.d)} NM · ${String(Math.round(N.b) % 360 || 360).padStart(3, '0')}°` : ''}</small>${lat ? `<small>${lat}</small>` : ''}</p>
        ${c.directa ? '' : b('t+', '›', 'Tramo siguiente', `aria-label="Tramo siguiente" ${i >= P.length - 2 ? 'disabled' : ''}`)}</div>
      <div class="rsseg" role="group" aria-label="Cómo ir">${b('dir', 'Directo al punto', 'Ir derecho al punto, sin buscar la línea del tramo', `aria-pressed="${!X.int && i >= 0 || i < 0}"`)}${b('int', 'Interceptar tramo', 'Interceptar el tramo: cortar su línea a 45° o 60°, seguirla e ir a su altitud', `aria-pressed="${!!X.int}"`)}</div>
      ${consejo ? `<p class="rscon">${esc(consejo)}</p>` : ''}</div>`;
  const mis = L.length ? R.lista.html() : '<p class="rsp">No tienes ninguna guardada todavía.</p>', nr = c.rec ? enRec(() => { const Q = R.pts; let d = 0; for (let k = 1; k < Q.length; k++) d += NM(Q[k - 1], Q[k]); return `${Q.length} puntos · ${Math.round(d)} NM`; }) : '';
  const recFil = c.rec ? `${fila('crea', 'lapiz', 'Editarla en el mapa', espera)}${fila('revi', 'check', 'Que la revise Maverick', 'La comprueba y te da su opinión')}${fila('cam', 'cam', 'Cámaras de la ruta', 'Cómo está el cielo ahora, de salida a llegada')}${fila('rec', 'dir', 'Recalcularla', 'Con su salida y su llegada, por el mejor camino')}${H().recSinGuardar ? fila('guarda', 'guarda', 'Guardarla', 'Queda en «Mis rutas»') : ''}${fila('nueva', 'mas1', 'Crear una nueva', H().recSinGuardar ? 'De cero, en lugar de esta. Antes puedes guardarla' : 'De cero, en lugar de esta, que ya está guardada')}` : '';
  const misB = `<details class="rsmis"${verMis || dlg.querySelector('.rborr') ? ' open' : ''}><summary title="Ver u ocultar tus rutas guardadas">${ic('carpeta', 24)}<b>Mis rutas</b><small>${L.length}</small></summary>${mis}</details>`;
  dlg.innerHTML = c.act ? `${cab(esc(c.directa ? c.n.split(' → ').pop() : c.n), `<em class="si">${c.directa ? 'Directo, activo' : 'Activa'}</em>`)}<button type="button" class="rsotro mal" data-x="off" title="Dejar de seguirla. No se borra">■ Desactivar la ruta</button>${tramo}
      <div class="rsmos">${mo('perfil', 'perfil', 'Perfil en grande', 'La activa vista de lado, en grande: relieve, altitud y espacios aéreos')}${mo('3d', 'esp', 'En 3D', 'La activa entera en una maqueta del terreno')}${mo('alt', 'alt', 'Alternativos', 'Los campos a los que puedes ir si algo se tuerce')}</div>
      <section class="rsrec"><h3>Preparada</h3>${c.rec ? `<p><b>${esc(c.rec)}</b><small>${nr}</small></p><button type="button" class="rsgran" data-x="on" title="La preparada pasa a activa, y la activa queda preparada">▶ Activar esta</button>
        <div class="rsmos">${mo('rperfil', 'perfil', 'Perfil en grande', 'La preparada vista de lado, en grande')}${mo('r3d', 'esp', 'En 3D', 'La preparada en una maqueta del terreno')}${mo('vacia', 'fin', 'Vaciar', 'Quitar la preparada. Las guardadas no se tocan')}</div><div class="rsfil">${recFil}</div>`
        : `<p><small>Vacía. Prepara aquí la siguiente sin soltar la que sigues.</small></p><div class="rsfil">${c.directa && !G.hayPrevia ? '' : fila('copia', 'lapiz', 'Cambiar la activa', 'Sobre una copia: la activa no se toca')}${fila('nueva', 'mas1', 'Crear una nueva', espera)}</div>`}</section>
      ${misB}<div class="rsfil">${G.hayPrevia ? fila('volver', 'atras', 'Volver a la ruta', 'La que seguías antes del directo') : ''}${fila('acam', 'cam', 'Cámaras de la ruta', 'Cómo está el cielo ahora, de salida a llegada')}${c.directa ? '' : fila('inv', 'inv', 'Invertir la activa', 'Das la vuelta: se empieza por el final')}${!c.directa && G.sinGuardar() ? fila('aguarda', 'guarda', 'Guardar la activa', 'Queda en «Mis rutas»') : ''}</div>`
    : c.rec ? `${cab(esc(c.rec), '<em>Preparada, sin activar</em>')}<button type="button" class="rsgran" data-x="on" title="Seguir esta ruta">Activar la ruta</button><p class="rsp gris">${sim ? 'Al activarla eliges: llevar el avión al punto de partida o ir volando hasta allí.' : 'Al activarla te guía: rumbo, distancia y hora a cada punto.'}</p>
      <div class="rsmos">${mo('rperfil', 'perfil', 'Perfil en grande', 'La ruta vista de lado, en grande: relieve, altitud y espacios aéreos')}${mo('r3d', 'esp', 'En 3D', 'La ruta entera en una maqueta del terreno')}${mo('alt', 'alt', 'Alternativos', 'Los campos a los que puedes ir si algo se tuerce')}</div>
      <div class="rsfil">${fila('inv', 'inv', 'Invertir la ruta', 'Empezar por el final')}${recFil}</div>${misB}`
    : `${cab('Elige una ruta')}${mis}<div class="rsmos" hidden></div><div class="rsfil">${fila('crea', 'mas1', 'Crear una ruta en el mapa', espera)}</div>`;
  const d = dlg.querySelector('.rsmis'); if (d) d.ontoggle = () => { verMis = d.open; };
  if (!enL && !dlg.open) dlg.showModal(); dlg.scrollTop = sc; return dlg;
}
function dlgV() { return dlg; }
localStorage.removeItem('pistalibre-ruta-anterior');      // (de cuando había una sola ruta)
CV().rutaSim = {quita, nueva, barra, pintaBarra, ponla, cambia, origen, pregunta, HTML, pinta, pulsa, abre, elige};
}
