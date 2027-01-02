{
// La ventana de órdenes (#116), para desarrollar: se escribe una orden, o varias (una por línea), y contesta lo mismo que oiría el piloto. Solo sale en el menú con la llave de desarrollador puesta.
// No hace nada por su cuenta: todo lo lee y lo ejecuta ordenes.js. Lo escrito aquí no se guarda al recargar; en la caja negra queda cada orden, no el texto.
const CV = () => window.CV;
let el = null, antes = [], va = 0;
const AYUDA = 'Escribe una orden, o varias, una por línea. «?» pregunta. «ayuda» las enseña todas; «ayuda altitud», las que hablan de eso.';
function linea(t, c, mas = '') { const l = el.querySelector('.orlog'), d = document.createElement('div'); d.className = `orl ${c}`; d.textContent = t; if (mas) { const s = document.createElement('small'); s.textContent = mas; d.append(s); } l.append(d); while (l.children.length > 120) l.firstChild.remove(); l.scrollTop = l.scrollHeight; }
function ayuda(q) { const L = CV().ordenes.busca(q); if (!L.length) return linea(`No hay órdenes que hablen de «${q}».`, 'mal'); for (const o of L) linea(o.orden, 'ay', `${o.que_hace}${o.ahora_no ? ` Ahora no: ${o.ahora_no}` : ''}`); }
async function manda() {
  const c = el.querySelector('textarea'), t = c.value.trim(), b = el.querySelector('.ormanda'); if (!t || b.disabled) return; if (antes.at(-1) !== t) antes.push(t); va = antes.length; c.value = ''; linea(t, 'tu'); const a = t.match(/^ayuda\b\s*(.*)$/i); if (a) return ayuda(a[1]);
  b.disabled = true; const tm = setTimeout(() => linea('Un momento…', 'esp'), 500);
  try { const r = await CV().ordenes.guion(t, {quien: 'escrito'}); if (r.pasos.length > 1) for (const p of r.pasos.slice(0, r.ok ? undefined : -1)) linea(p.dice, 'ok'); else if (r.ok) linea(r.dice, 'ok'); if (!r.ok) linea(r.dice, 'mal'); } finally { clearTimeout(tm); el.querySelector('.esp')?.remove(); b.disabled = false; }
}
function crea() {
  el = document.createElement('div'); el.className = 'tpanel ordwin'; el.hidden = true;
  el.innerHTML = `<div class="thead"><b class="ttl">Órdenes</b><button type="button" class="tcerrar" title="Cerrar la ventana de órdenes" aria-label="Cerrar">✕</button></div>
    <div class="tbody"><div class="orlog nodrag" role="log" aria-live="polite"></div>
      <form class="nodrag"><textarea rows="2" maxlength="8000" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Órdenes" placeholder="ruta crear LERM LETO" title="Una orden por línea. Con Intro se mandan; Mayúsculas + Intro, línea nueva; flecha arriba, la anterior"></textarea>
        <div class="orbts"><button class="btn small ormanda" title="Hacer lo escrito">Hacer</button><button type="button" class="btn small ghost orayu" title="Ver todas las órdenes y qué hace cada una">Ver las órdenes</button><button type="button" class="btn small ghost orlim" title="Borrar lo que se ve en esta ventana. La ruta no se toca">Limpiar</button></div></form></div>`;
  document.body.append(el); CV().movible?.(el, '.thead'); const c = el.querySelector('textarea'); linea(AYUDA, 'ay');
  el.querySelector('.tcerrar').onclick = () => { el.hidden = true; }; el.querySelector('form').onsubmit = e => { e.preventDefault(); manda(); }; el.querySelector('.orayu').onclick = () => ayuda(''); el.querySelector('.orlim').onclick = () => { el.querySelector('.orlog').textContent = ''; c.focus(); };
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.target !== c) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); return manda(); }
    const d = e.key === 'ArrowUp' && !c.value.slice(0, c.selectionStart).includes('\n') ? -1 : e.key === 'ArrowDown' && !c.value.slice(c.selectionEnd).includes('\n') ? 1 : 0; if (d && antes.length) { e.preventDefault(); va = Math.max(0, Math.min(antes.length, va + d)); c.value = antes[va] || ''; } });
}
CV().ordenwin = {abre() { if (!el) crea(); el.hidden = false; el.querySelector('textarea').focus(); }, get el() { return el; },
  fila: () => CV().asistente?.dev ? {t: 'Órdenes', d: 'Escribir lo que se hace con el dedo. Solo en los aparatos de desarrollo', ic: 'lista', hace: () => CV().ordenwin.abre()} : null};
}
