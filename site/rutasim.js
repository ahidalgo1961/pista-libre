{
// La ruta, desde la ventana del simulador: un solo botón que dice cómo está y hace lo que toca (elegir, activar o abrir el menú). Es la MISMA ruta que la
// del mapa principal; aquí no se crea ni se edita. Activarla no mueve el avión ni enciende el piloto automático.
const CV = () => window.CV, KEY = 'pistalibre-ruta-anterior', esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const corta = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
let dlg = null;
const anterior = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
function como() { const R = CV().ruta, hay = (R?.pts?.length || 0) >= 2, act = CV().rutaActiva?.() != null; return {R, hay, act, directa: !!(hay && R.esDirecta), n: hay ? R.nombre() : ''}; }
const apVolando = () => { const s = CV().simEstado?.(); return !!s && CV().rutaCtl.ap && !s.suelo; };

// ---------- el botón (dos piezas: la acción y, si hay ruta, ▾ con el menú) ----------
const HTML = '<span class="swver swruta" role="group" aria-label="Ruta"><button type="button" data-w="ruta"></button><button type="button" data-w="rutamenu" title="Cambiar de ruta, invertirla o desactivarla" aria-label="Menú de la ruta">▾</button></span>';
function pinta(el) {
  const c = como(), q = el.querySelector('.swruta'); if (!q) return; const [b, m] = q.children, T = !!CV().simTomas?.();
  const h = !c.hay ? '🧭 Elegir ruta' : `${c.act ? '✓' : '▶'} ${c.directa ? '<span class="bt">Directo a </span>' + esc(corta(c.n.split(' → ').pop(), 16)) : esc(corta(c.n, innerWidth < 700 ? 18 : 28))}`;
  if (b._h !== h) { b.innerHTML = b._h = h; } q.classList.toggle('on', c.act); m.hidden = !c.hay; b.disabled = m.disabled = T;
  const t = T ? 'Estás en tomas y despegues: acábalas (🔁) para volver a la ruta' : !c.hay ? 'Elegir una de tus rutas guardadas' : c.act ? 'Ruta activada: pulsa para desactivarla, invertirla o cambiarla' : 'Activar esta ruta (la misma del mapa principal). No mueve el avión'; if (b.title !== t) b.title = t;
}
const ya = () => { const el = CV().simwin?.el; if (el) pinta(el); };   // (sin esperar al paso siguiente del simulador)
const pulsa = () => { const c = como(); if (!c.hay || c.act) return abre(); activa(); };

// ---------- lo que hace ----------
function pregunta(t, si, ok) {
  hazDlg(); dlg.innerHTML = `<h3>🧭 Ruta</h3><p>${t}</p><div class="rsbt"><button type="button" class="btn" data-x="si">${ok}</button><button type="button" class="btn small" data-x="no">Cancelar</button></div>`;
  dlg._si = si; if (!dlg.open) dlg.showModal();
}
function activa() {
  if (!apVolando()) { cierra(); CV().rutaCtl.activar(true); return ya(); }
  pregunta(`Llevas el <b>piloto automático</b> puesto: al activar la ruta <b>${esc(como().n)}</b> dejará el rumbo que lleva y la seguirá.`, () => { CV().rutaCtl.activar(true); ya(); }, 'Activar y seguirla');
}
async function pon(r) {
  const R = CV().ruta, c = como(), foto = c.hay ? R.foto() : null;
  if (!await R.carga(r)) return;
  if (foto && foto.ids.join() !== r.ids.join()) localStorage.setItem(KEY, JSON.stringify(foto));
  CV().rutaCtl.nueva(); ya();
}
function elige(r) {
  const c = como(), s = CV().simEstado?.(), vuela = s ? !s.suelo : true;
  if (!c.hay || !vuela && !c.act) { cierra(); return pon(r); }
  pregunta(`¿Cambiar <b>${esc(c.n)}</b> por <b>${esc(r.n)}</b>? Queda activada${apVolando() ? ' y el piloto automático la seguirá' : ''}. La de ahora se guarda para poder volver a ella.`, () => pon(r), 'Cambiar');
}
function hazDlg() {
  if (dlg) return; dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg rutasdlg rsdlg'}); document.body.append(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg) return cierra(); const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    if (x === 'no' || x === 'cerrar') return cierra();
    if (x === 'si') { const f = dlg._si; cierra(); return f?.(); }
    if (x === 'on') return activa();
    if (x === 'crea') { cierra(); return CV().modos?.crearRuta(); }
    if (x === 't-' || x === 't+') { CV().rutaCtl.tramo(x === 't+' ? 1 : -1); return abre(); }
    if (x === 'int' || x === 'dir') { if (!!CV().rutaCtl.int !== (x === 'int')) CV().rutaCtl.inter(); return abre(); }
    if (x === 'perfil') { cierra(); return CV().perfil?.open(); } if (x === 'alt') { cierra(); return CV().alternos?.abrir(); }
    if (x === 'guarda') { CV().ruta.guarda(); return abre(); }
    if (x === 'ant') return elige(anterior());
    if (x[0] === 'r') { const r = CV().ruta.guardadas()[+x.slice(1)]; return r && elige(r); }
    cierra(); if (x === 'off') CV().rutaCtl.activar(false); if (x === 'inv') CV().rutaCtl.invierte(); if (x === 'volver') CV().rutaCtl.vuelve(); ya();
  });
}
const cierra = () => { if (dlg?.open) dlg.close(); };
function abre() {
  hazDlg(); const c = como(), L = CV().ruta.guardadas(), a = anterior(), bt = (x, t) => `<button type="button" class="btn small" data-x="${x}">${t}</button>`;
  const ids = c.hay ? c.R.pts.map(p => p.id).join() : '';
  const X = CV().rutaCtl, i = c.act ? CV().rutaActiva() : null, P = c.R?.pts || [], nom = p => esc(p?.icao || p?.n || ''), N = CV().vueloCtl?.nav?.() || {}, dec = v => v.toFixed(1).replace('.', ',');
  const btx = (x, t, o = '') => `<button type="button" class="btn small" data-x="${x}" ${o}>${t}</button>`, consejo = document.querySelector('.gpsbar .gmejor')?.textContent;
  // con la ruta activada, lo primero es volarla: el tramo, cómo cogerlo y cambiar de tramo (la ventana sigue abierta mientras cambias)
  const tramo = !c.act || i == null ? '' : `<div class="rstramo"><p><small>${c.directa ? 'Directo' : i < 0 ? 'Yendo al punto 1' : `Tramo ${i + 1} de ${P.length - 1}`}</small><b>${i < 0 ? `→ ${nom(P[0])}` : c.directa ? `→ ${nom(P.at(-1))}` : `${nom(P[i])} → ${nom(P[i + 1])}`}</b>
        <small>${N.d != null ? `${dec(N.d)} NM · ${String(Math.round(N.b) % 360 || 360).padStart(3, '0')}°` : ''}${N.xt != null && !c.directa && i >= 0 ? Math.abs(N.xt) < .1 ? ' · en la línea' : ` · ${dec(Math.abs(N.xt))} NM a la ${N.xt > 0 ? 'derecha' : 'izquierda'} de la línea` : ''}</small></p>
      ${c.directa ? '' : `<div class="rspar">${btx('t-', i > 0 ? '◀ Tramo anterior' : '◀ Ir al punto 1', i < 0 ? 'disabled' : '')}${btx('t+', 'Tramo siguiente ▶', i >= P.length - 2 ? 'disabled' : '')}</div>`}
      <h4>Cómo ir</h4><div class="rspar">${btx('dir', '→ Directo al punto', `aria-pressed="${!X.int && i >= 0 || i < 0}"`)}${btx('int', '⤳ Interceptar el tramo', `aria-pressed="${!!X.int}"`)}</div>
      <p class="rnote2">${X.int ? 'Cortas la línea del tramo, la sigues y vas a su altitud.' : 'Interceptar corta la línea del tramo a 45° (o 60°), la sigue y va a su altitud.'}</p>${consejo ? `<p class="rscon">${esc(consejo)}</p>` : ''}</div>`;
  const sinGuardar = c.hay && !c.directa && !L.some(r => r.ids.join() === ids);
  dlg.innerHTML = `<h3>🧭 Ruta</h3>${c.hay ? `<p><b>${c.directa ? 'Directo: ' : ''}${esc(c.n)}</b> · ${c.act ? 'activada' : 'sin activar'}</p>${tramo}
      ${c.act ? '<h4>La ruta entera</h4>' : ''}<div class="rsbt">${c.act ? bt('off', '■ Desactivar') : bt('on', '▶ Activar')}${c.directa ? '' : bt('inv', '⇄ Invertir')}${bt('perfil', '📈 Perfil')}${bt('alt', '🛬 Alternativos')}${sinGuardar ? bt('guarda', '💾 Guardar') : ''}${c.R.hayPrevia ? bt('volver', '↩ Volver a la ruta de antes del directo') : ''}</div>` : ''}
    ${a && a.ids.join() !== ids ? `<div class="rsbt">${bt('ant', `↩ Volver a ${esc(a.n)}`)}</div>` : ''}
    <h4>${c.hay ? 'Cambiar por una guardada' : 'Elige una ruta guardada'}</h4>
    ${L.length ? `<ul class="rlist">${L.map((r, i) => `<li><div><b>${esc(r.n)}</b><br><small>${r.ids.length} puntos · ${r.nm ?? '?'} NM</small></div>${r.ids.join() === ids ? '<small>es la de ahora</small>' : bt('r' + i, c.hay ? 'Cambiar' : 'Activar')}</li>`).join('')}</ul>` : '<p>No tienes ninguna guardada todavía.</p>'}
    <div class="rsbt">${bt('crea', c.hay ? '✎ Editar la ruta en el mapa' : '＋ Crear una ruta en el mapa')}</div><p class="rnote2">El simulador te espera en pausa mientras la preparas. Al volver, actívala con el botón de arriba. Activarla no mueve el avión.</p>`;
  if (!dlg.open) dlg.showModal();
}
CV().rutaSim = {pregunta, HTML, pinta, pulsa, abre, elige};
}
