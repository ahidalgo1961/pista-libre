{
// La app se muda de ahidalgo1961.github.io/pista-libre a pistalibrevfr.com. Lo que guarda el navegador (rutas, ajustes, aviones, manuales, vuelos) va atado a la dirección: en la nueva saldría vacío.
// Por eso la dirección vieja sigue viva y ofrece pasarlo: abre mudanza.html en la nueva y se lo da por postMessage, de ventana a ventana y solo a esa dirección. Nada pasa por un servidor ni por el enlace.
// En el iPhone no hay ventana que valga: cada icono de la pantalla de inicio tiene su almacén cerrado, aparte de Safari. Para eso, y para cambiar de aparato, la copia en un archivo (abreCopia); lo lee mudanza.html.
// Aquí no se borra nada: si algo falla, todo sigue en la vieja. Quien ya lo ha pasado y vuelve a la vieja va a la nueva, si contesta.
const CV = () => window.CV, VIEJA = 'https://ahidalgo1961.github.io', NUEVA = 'https://pistalibrevfr.com', K = 'pistalibre-mudada', KN = 'pistalibre-mudanza-no', DIAS = 7 * 864e5;
const vieja = location.origin === VIEJA && !window.Capacitor?.isNativePlatform?.(), icono = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const NO = new Set([K, KN, 'pistalibre-reg-viva', 'pistalibre-or-pkce']);      // (lo que es de esta ventana o de esta dirección)
const BASES = [['pistalibre-manuales', ['m']], ['pistalibre-caja', ['vuelos', 'trozos', 'app']]];      // (el registro de fallos no: es de esta copia)
const pet = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const existe = async n => !indexedDB.databases || (await indexedDB.databases()).some(d => d.name === n);
async function abreBase(n) {      // sin crearla: si no estaba, no hay nada que pasar
  if (!await existe(n)) return null; let nueva = false; const r = indexedDB.open(n); r.onupgradeneeded = () => { nueva = true; r.transaction.abort(); };
  try { return await pet(r); } catch (e) { if (nueva) return null; throw e; }
}
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, aislado = () => IOS && icono();
// lo que no va en el archivo, que puede acabar en la nube o en un correo: las claves, y lo que está a medio enviar desde este aparato
const SECRETO = ['ia-clave', 'ia-conexion', 'ia-ok', 'ia-saldo', 'or-gestion', 'invitaciones', 'safesky', 'safesky-ok', 'safesky-comparte', 'safesky-baja', 'safesky-prueba', 'safesky-abierta', 'claude', 'dev-token', 'dev-cola', 'buzon', 'buzon-borrador', 'visitas', 'apodo', 'avisos'].map(k => `pistalibre-${k}`);
let bar = null, dlg = null, curso = null, dcop = null, hecha = null;
const ajustes = () => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('pistalibre-') && !NO.has(k)).map(k => [k, localStorage.getItem(k)]));
async function manda(w, dice) {
  let oye; const llega = []; const cb = e => { if (e.origin !== NUEVA || e.source !== w || !e.data?.mudanza) return; oye ? (oye(e.data), oye = null) : llega.push(e.data); };
  addEventListener('message', cb);
  const espera = ms => new Promise((ok, ko) => {
    if (llega.length) return ok(llega.shift()); const fin = Date.now() + ms, t = setInterval(() => { if (w.closed || Date.now() > fin) { clearInterval(t); oye = null; ko(new Error(w.closed ? 'se ha cerrado la ventana nueva' : 'la dirección nueva no contesta')); } }, 400);
    oye = x => { clearInterval(t); ok(x); };
  });
  const da = async (x, ms = 60000) => { w.postMessage({mudanza: 1, ...x}, NUEVA); const r = await espera(ms); if (r.t === 'mal') throw new Error(r.por); return r; };
  try {
    if ((await espera(45000)).t !== 'listo') throw new Error('la dirección nueva ha contestado otra cosa');
    const a = ajustes(); let n = 0; dice('Pasando rutas y ajustes…'); if ((await da({t: 'ajustes', d: a}, 6e5)).t === 'no') return false;      // (hasta diez minutos: allí puede preguntar si se sustituye lo que haya)
    for (const [base, tiendas] of BASES) {
      const b = await abreBase(base); if (!b) continue;
      try {
        for (const s of tiendas) {
          if (!b.objectStoreNames.contains(s)) continue; const ks = await pet(b.transaction(s).objectStore(s).getAllKeys());
          for (let i = 0; i < ks.length; i += 20) { const o = b.transaction(s).objectStore(s), d = await Promise.all(ks.slice(i, i + 20).map(k => pet(o.get(k)).then(v => ({k, v})))); await da({t: 'base', base, s, d}); n += d.length; dice(`Pasando ${base.endsWith('caja') ? 'los vuelos guardados' : 'los manuales'}: ${Math.min(i + 20, ks.length)} de ${ks.length}`); }
        }
      } finally { b.close(); }
    }
    const f = await da({t: 'fin', ajustes: Object.keys(a).length, base: n}); if (f.t !== 'hecho') throw new Error('no se ha confirmado');
    localStorage.setItem(K, new Date().toISOString()); return true;
  } finally { removeEventListener('message', cb); }
}
// ---------- la copia en un archivo ----------
// Una línea «PISTALIBRE1 <largo del texto>», el texto (una línea JSON por cosa guardada, y la última con las cuentas) y, detrás, lo que es binario (los PDF). Lo que JSON no sabe escribir va como {$: tipo, v}
function cifra(v, B) {
  if (v === undefined) return {$: 'u'}; if (typeof v === 'number' && !Number.isFinite(v)) return {$: 'n', v: String(v)}; if (v === null || typeof v !== 'object') { if (typeof v === 'bigint') throw new Error('hay un dato que no se sabe copiar'); return v; }
  if (v instanceof Date) return {$: 'd', v: +v}; if (v instanceof Blob) { B.push(v); return {$: 'b', v: B.length - 1, tipo: v.type, ...(v instanceof File ? {nombre: v.name} : {})}; }
  if (v instanceof ArrayBuffer) { B.push(new Blob([v])); return {$: 'a', v: B.length - 1}; } if (ArrayBuffer.isView(v)) { B.push(new Blob([v])); return {$: 't', v: B.length - 1, de: v.constructor.name}; }
  if (Array.isArray(v)) return v.map(x => cifra(x, B)); if (v instanceof Map) return {$: 'm', v: [...v].map(p => cifra(p, B))}; if (v instanceof Set) return {$: 's', v: [...v].map(x => cifra(x, B))};
  if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) throw new Error('hay un dato que no se sabe copiar'); const o = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, cifra(x, B)])); return '$' in v ? {$: 'o', v: Object.entries(o)} : o;
}
async function copia(dice = () => {}) {
  const a = ajustes(), B = [], L = []; for (const k of SECRETO) delete a[k]; let reg = 0; const pon = o => L.push(new Blob([JSON.stringify(o), '\n'])); pon({t: 'ajustes', d: a});
  for (const [base, tiendas] of BASES) {
    const b = await abreBase(base); if (!b) continue;
    try { for (const s of tiendas) { if (!b.objectStoreNames.contains(s)) continue; const ks = await pet(b.transaction(s).objectStore(s).getAllKeys()); for (const k of ks) { pon({t: 'reg', base, s, k: cifra(k, B), v: cifra(await pet(b.transaction(s).objectStore(s).get(k)), B)}); if (!(++reg % 25)) dice(`Preparando… ${reg}`); } } } finally { b.close(); }
  }
  pon({t: 'fin', fecha: new Date().toISOString(), ver: CV()?.verTxt || '', ajustes: Object.keys(a).length, reg, partes: B.map(x => x.size)}); const txt = new Blob(L), d = new Date(), p2 = n => String(n).padStart(2, '0');
  return new File([`PISTALIBRE1 ${String(txt.size).padStart(12, '0')}\n`, txt, ...B], `Pista Libre ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.pistalibre`, {type: 'application/octet-stream'});
}
async function saca(f) {      // el menú de compartir (en el iPhone, «Guardar en Archivos») o, si no lo hay, una descarga
  if (navigator.canShare?.({files: [f]}) && (IOS || /Android/i.test(navigator.userAgent))) { try { await navigator.share({files: [f]}); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const u = URL.createObjectURL(f), a = Object.assign(document.createElement('a'), {href: u, download: f.name}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return true;
}
const megas = n => n < 1e5 ? 'menos de 0,1 MB' : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`;
function abreCopia() {
  if (!dcop) {
    dcop = document.createElement('dialog'); dcop.className = 'v2hoja instala mudanza copiad'; document.body.append(dcop);
    dcop.addEventListener('click', async e => {
      if (e.target === dcop || e.target.closest('.v2x')) return dcop.close(); const est = dcop.querySelector('.muest'), g = e.target.closest('.cog'), dice = (t, mal) => { est.textContent = t; est.classList.toggle('mal', !!mal); };
      if (e.target.closest('.cot')) { location.href = 'mudanza.html#traer'; return; } if (!g || g.disabled) return;
      // en dos toques: preparar puede tardar, y el teléfono solo deja abrir «compartir» justo después de tocar
      if (!hecha) { g.disabled = true; dice('Preparando…'); try { hecha = await copia(dice); g.textContent = 'Guardar el archivo'; g.title = 'Elegir dónde se guarda'; dice(`Lista: ${megas(hecha.size)}. Falta guardarla.`); } catch (x) { CV()?.log?.('mudanza', x.message, 1); dice(`No se ha podido preparar: ${x.message}.`, 1); } g.disabled = false; return; }
      try { dice(await saca(hecha) ? 'Hecho. Comprueba que el archivo está donde lo has guardado.' : 'No se ha guardado. Puedes probar otra vez.'); } catch (x) { dice(`No se ha podido guardar: ${x.message}.`, 1); }
    });
  }
  hecha = null; const pasa = vieja && aislado(), quita = 'No lleva las claves de la IA, que se vuelven a poner, ni SafeSky, que se activa otra vez.';
  dcop.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>${pasa ? 'Pista Libre se muda' : 'Copia de mis datos'}</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><section>${pasa
    ? `<p>La dirección nueva es <b>pistalibrevfr.com</b>. En el iPhone, cada icono guarda sus datos por su lado, así que se pasan con un archivo:</p><ol><li>Pulsa <b>Preparar la copia</b>, después <b>Guardar el archivo</b>, y elige <b>Guardar en Archivos</b>.</li><li>Abre <b>pistalibrevfr.com</b> en Safari, pulsa <b>Compartir</b> y elige <b>Añadir a pantalla de inicio</b>.</li><li>Abre Pista Libre desde el icono <b>nuevo</b>: Menú → <b>Copia de mis datos</b> → <b>Traer una copia</b>, y elige el archivo.</li><li>Cuando veas allí tus rutas, borra este icono. No antes: con él se borra lo que guarda.</li></ol><p>${quita}</p>`
    : `<p>Un archivo con tus rutas, favoritos, ajustes, aviones, manuales y vuelos, para guardarlo o llevarlo a otro aparato. Contiene tus datos personales y por dónde has volado: guárdalo donde solo lo veas tú. ${quita}</p>`}
    <button type="button" class="inok cog" title="Reunir en un archivo lo que guarda la app">Preparar la copia</button><p class="muest" role="status"></p>${pasa ? '' : '<h3>Traer una copia</h3><p>Abre un archivo que guardaste antes, aquí o en otro aparato. Si ya tienes rutas o ajustes, pregunta antes de cambiarlos.</p><button type="button" class="inok cot" title="Elegir el archivo de una copia">Traer una copia</button>'}</section>`;
  dcop.showModal(); dcop.scrollTop = 0;
}
const quita = () => { if (!bar) return; bar.remove(); bar = null; setTimeout(() => CV()?.map?.invalidateSize(), 50); };
function pasa() {
  if (curso) return; const est = dlg.querySelector('.muest'), b = dlg.querySelector('.muok'), dice = (t, mal) => { est.textContent = t; est.classList.toggle('mal', !!mal); };
  const w = window.open(`${NUEVA}/mudanza.html`, '_blank'); if (!w) return dice('El navegador no ha dejado abrir la ventana nueva. Permite las ventanas emergentes de esta web y prueba otra vez.', 1);
  b.disabled = true; dice('Abriendo la dirección nueva…');
  curso = manda(w, dice).then(si => { if (!si) return dice('No se ha pasado nada: allí se ha quedado lo que había.'); dice('Hecho. Sigue en la ventana nueva.'); b.hidden = true; quita(); })
    .catch(e => { CV()?.log?.('mudanza', e.message, 1); dice(`No se ha podido: ${e.message}. Aquí sigue todo; prueba otra vez.`, 1); }).finally(() => { curso = null; b.disabled = false; });
}
function abre() {
  if (aislado()) return abreCopia();
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'v2hoja instala mudanza'; document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Pista Libre se muda</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><section>
      <p>La dirección nueva es <b>pistalibrevfr.com</b>. Es la misma app.</p><p>Tus rutas, favoritos, ajustes, aviones, manuales y vuelos están guardados en este navegador, y no se pasan solos. Con el botón se copian de aquí a la dirección nueva, sin salir de tu aparato. Aquí no se borra nada.</p>
      ${icono() ? '<p>El icono que tienes en la pantalla de inicio abre la dirección antigua: después, instala la nueva desde su Menú y quita este.</p>' : ''}<button type="button" class="inok muok" title="Copia lo que tienes guardado aquí a pistalibrevfr.com y la abre">Pasar mis datos y abrirla</button><p class="muest" role="status"></p></section>`;
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); if (e.target.closest('.muok')) pasa(); });
  }
  dlg.showModal(); dlg.scrollTop = 0;
}
const contesta = () => fetch(`${NUEVA}/apk-version.json`, {cache: 'no-store', signal: AbortSignal.timeout(4000)}).then(r => r.ok).catch(() => false) /* (no contesta = no se muda: se sigue como siempre) */;
function barra(ya) {
  bar = document.createElement('div'); bar.className = 'apkbar mubar';
  bar.innerHTML = `<span><b>Pista Libre se muda a pistalibrevfr.com</b></span>${ya ? `<a class="btn small muab" href="${NUEVA}/" title="Abrir Pista Libre en su dirección nueva">Abrirla</a>` : '<button type="button" class="btn small muab" title="Ver cómo pasar tus rutas y ajustes a la dirección nueva">Pasar mis datos</button>'}<button type="button" class="apkx" title="Quitar el aviso durante 7 días" aria-label="Quitar el aviso durante 7 días">✕</button>`;
  document.body.prepend(bar); if (!ya) bar.querySelector('.muab').onclick = abre; bar.querySelector('.apkx').onclick = () => { localStorage.setItem(KN, String(Date.now())); quita(); }; setTimeout(() => CV()?.map?.invalidateSize(), 50);
}
if (vieja) (async () => {
  const ya = !!localStorage.getItem(K); if (!ya && Date.now() - (+localStorage.getItem(KN) || 0) < DIAS) return;
  if (!await contesta()) return;      // (sin red, o si la nueva no va, aquí se sigue como siempre)
  if (ya && !icono()) return location.replace(`${NUEVA}/${location.search}${location.hash}`);
  barra(ya);
})();
window.CV.mudanza = {abre, abreCopia, copia, vieja};
}
