{
// Pedir un texto con una ventana de la app, no con la del sistema (Agustín, 28/12/2026): la de Android (prompt) se come el texto propuesto y sale vacía, así que
// había que escribir desde cero el nombre de la ruta. No se usa prompt() en ningún sitio. CV().pide({…}) → el texto, o null si se deja.
// t: título · e: qué es la casilla · v: texto propuesto · d: una línea debajo · ok: el botón · largo: casilla de varias líneas · ver: solo para copiar · mira(texto): {aviso, ok} si hay que confirmar antes
let dlg = null, sigue = null;
function pide({t, e = t, v = '', d = '', ok = 'Guardar', largo = false, ver = false, max = 60, mira = null}) {
  const esc = window.CV.esc; if (dlg?.open) dlg.close();
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja pidedlg'}); document.body.append(dlg);
    dlg.addEventListener('close', () => { const f = sigue; sigue = null; f?.(null); }); dlg.addEventListener('click', x => { if (x.target === dlg || x.target.closest('.v2x,[data-p=no]')) dlg.close(); });
  }
  dlg.innerHTML = `<form><div class="hcab"><h2 tabindex="-1" autofocus>${esc(t)}</h2><button type="button" class="v2x" title="Cerrar sin hacer nada" aria-label="Cerrar">✕</button></div>${largo ? `<textarea rows="5" title="${esc(e)}" aria-label="${esc(e)}"${ver ? ' readonly' : ''}></textarea>` : `<input type="text" maxlength="${max}" title="${esc(e)}" aria-label="${esc(e)}" autocomplete="off" enterkeyhint="done">`}
    <p class="pdd" role="status">${esc(d)}</p>${ver ? '' : `<button type="submit" class="rsgran" title="${esc(ok)}">${esc(ok)}</button>`}<button type="button" class="rsotro" data-p="no" title="Cerrar sin hacer nada">${ver ? 'Cerrar' : 'Cancelar'}</button></form>`;
  const i = dlg.querySelector('input,textarea'), b = dlg.querySelector('[type=submit]'), p = dlg.querySelector('.pdd'); let visto = null; i.value = v;
  const lee = () => i.value.trim(), limpia = () => { visto = null; p.textContent = d; p.classList.remove('ojo'); if (b) { b.textContent = ok; b.title = ok; b.disabled = !lee(); } }; limpia(); i.oninput = limpia;
  const f = matchMedia('(pointer:fine)').matches || !v || ver;      // con el dedo y ya propuesto, no sale el teclado hasta que se toca la casilla
  return new Promise(r => {
    sigue = r; dlg.querySelector('form').onsubmit = x => {
      x.preventDefault(); const n = lee(); if (!n || ver) return; const q = visto === n ? null : mira?.(n); if (q) { visto = n; p.textContent = q.aviso; p.classList.add('ojo'); b.textContent = b.title = q.ok; return; }
      sigue = null; dlg.close(); r(n);
    };
    dlg.showModal(); if (f) { i.focus(); i.select(); }
  });
}
window.CV.pide = pide;
}
