{
// El manual de vuelo de cada avión de la app: el enlace a los que hay publicados y el tuyo, el de tu número de serie, que cargas en PDF y se queda en este aparato (se abre sin conexión).
// Los manuales tienen derechos de su fabricante: aquí no se copia ninguno, ni el tuyo sale del aparato.
const CV = () => window.CV, esc = t => CV().esc(t), log = (t, n) => CV().log?.('manuales', t, n);
const MAX = 80e6, mb = n => `${(n / 1e6).toLocaleString('es-ES', {maximumFractionDigits: 1, useGrouping: 'always'})} MB`;
// ---------- el almacén (IndexedDB): un PDF por avión ----------
let base = null;
const abreBase = () => base ||= new Promise((ok, mal) => { const r = indexedDB.open('pistalibre-manuales', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; mal(r.error); }; });
const pide = async (modo, f) => { const b = await abreBase(); return new Promise((ok, mal) => { const t = b.transaction('m', modo), r = f(t.objectStore('m')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => mal(t.error || new Error('no se ha podido guardar')); }); };
const lee = id => pide('readonly', s => s.get(id)), pon = (id, v) => pide('readwrite', s => s.put(v, id)), quita = id => pide('readwrite', s => s.delete(id));
async function abrePdf(m) {
  const C = window.Capacitor, X = C?.isNativePlatform?.() && (C.registerPlugin?.('Exportar') || C.Plugins?.Exportar);
  if (X) { const d = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => mal(r.error); r.readAsDataURL(m.blob); }); return X.abrir({nombre: m.nombre, datos: d, tipo: 'application/pdf'}); }
  const u = URL.createObjectURL(m.blob), a = Object.assign(document.createElement('a'), {href: u, target: '_blank', rel: 'noopener'}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e5);
}
// ---------- la ventana ----------
let dlg = null, solo = null;
async function pinta(aviso = '') {
  const F = CV().aeronaves.FICHAS, act = CV().aeronaves.actual.id, L = solo ? F.filter(f => f.id === solo) : [...F].sort((a, b) => (b.id === act) - (a.id === act)); let M = {}, mal = aviso;
  try { for (const f of L) M[f.id] = await lee(f.id); } catch (e) { mal ||= `No se puede leer lo guardado en este aparato: ${e.message}`; log(e.message, 2); }
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>${solo ? 'Manual de vuelo' : 'Manuales de vuelo'}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>${mal ? `<p class="cxest mal" role="alert">${esc(mal)}</p>` : ''}
    ${L.map(f => { const m = M[f.id]; return `<section class="mnav"><h3>${esc(f.nombre)}</h3>
      ${m ? `<button type="button" class="hfila" data-ver="${f.id}" title="Abrir tu manual"><span><b>El de tu avión</b><small>${esc(m.nombre)} · ${mb(m.tam)} · guardado en este aparato</small></span></button>` : '<p>Carga el PDF del manual de <b>tu</b> avión, el de su número de serie. Se queda en este aparato y se abre sin conexión.</p>'}
      <div class="cxbt"><label class="cxs mnfi" title="Elegir el PDF en este aparato">${m ? 'Cambiarlo' : 'Cargar mi manual (PDF)'}<input type="file" accept="application/pdf,.pdf" data-carga="${f.id}"></label>${m ? `<button type="button" class="cxs" data-quita="${f.id}" title="Borrar el PDF de este aparato">Quitarlo</button>` : ''}</div>
      ${f.manuales?.length ? `<p class="mnpu">Publicados en internet, para consultar:</p>${f.manuales.map(x => `<a class="doc" href="${esc(x.u)}" target="_blank" rel="noopener" title="Abrir en el navegador"><span class="pdf">PDF</span><span>${esc(x.t)}<small>${esc(x.d)}</small></span></a>`).join('')}` : ''}</section>`; }).join('')}
    <p class="cxn">Los publicados son de otros aviones del mismo modelo. Salvo los que lo dicen, están en inglés. Para volar, manda el manual del tuyo.</p>`;
}
async function abre(id = null) {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg mandlg'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('click', async e => { if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('[data-ver],[data-quita]'); if (!b) return;
      try { if (b.dataset.ver) { const m = await lee(b.dataset.ver); if (!m) return pinta(); await abrePdf(m); } else { if (b.textContent !== '¿Seguro? Quitarlo') { b.textContent = '¿Seguro? Quitarlo'; return; } await quita(b.dataset.quita); log('quitado'); pinta(); } } catch (x) { log(x.message, 2); pinta(b.dataset.ver ? `No se ha podido abrir: ${x.message}` : `No se ha podido quitar: ${x.message}`); } });
    dlg.addEventListener('change', async e => { const k = e.target.dataset.carga, f = e.target.files?.[0]; if (!k || !f) return;
      try { if (f.size > MAX) throw new Error(`pesa ${mb(f.size)}, y el máximo es ${mb(MAX)}`); if (await f.slice(0, 1024).text().then(t => !t.includes('%PDF'))) throw new Error('ese archivo no es un PDF'); await pon(k, {nombre: f.name, tam: f.size, fecha: Date.now(), blob: new Blob([await f.arrayBuffer()], {type: 'application/pdf'})}); navigator.storage?.persist?.().catch(() => {}) /* (pedir que no se borre es un favor: sin él, el PDF se guarda igual) */; log(`cargado, ${mb(f.size)}`); pinta(); } catch (x) { log(x.message, 2); pinta(`No se ha guardado: ${x.message}.`); } });
  }
  solo = id; await pinta(); if (!dlg.open) dlg.showModal();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-manualvuelo]'); if (b) { e.preventDefault(); abre(b.dataset.manualvuelo || null); } });
CV().manuales = {abre, lee};
}
