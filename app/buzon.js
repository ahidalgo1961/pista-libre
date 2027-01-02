{
// El buzón: cualquiera manda una sugerencia o un fallo a los desarrolladores, sin cuenta ni correo (Menú → «Sugerencias y fallos»). Orden de Agustín, 27/12/2026: abierto a todos y sin respuesta escrita.
// - Va por el servidor de Cloudflare (servidor/trafico.js, /v1/buzon), que lo deja como incidencia del repositorio privado, con la etiqueta «de-pilotos». Aquí no hay ninguna llave.
// - Se puede señalar en la pantalla lo que falla (senala.js) y decir cuándo pasó; en ese caso la caja negra que se manda es la de ese rato. Cada aviso enseña su número, o su código si el servidor aún no lo da.
// - Quien espera respuesta tiene el correo (Agustín, 28/12/2026): abre el programa de correo del aparato con la versión puesta.
// - Con el texto van solo la versión, el modo, el aparato y su apodo. La caja negra de la app, únicamente si se marca su casilla, y sin coordenadas ni matrícula. Todo se puede ver antes de mandarlo.
// - La excepción (orden de Agustín, 30/12/2026): si la vez anterior la app se cerró de golpe con la pantalla a la vista (colgada o cerrada por el sistema), al volver a arrancar manda sola un fallo con la caja negra de ese rato, limpia igual (cierre(), lo llama registro.js).
// - Sin conexión, o si el buzón no contesta, espera en el aparato y sale solo.
const CV = () => window.CV, K = 'pistalibre-buzon', KB = 'pistalibre-buzon-borrador', URLB = () => `${window.PL_PUENTE}/v1/buzon`, MAX = 4000, KA = 'pistalibre-avisos', CORREO = 'info@pistalibrevfr.com', $ = (s, d = dlg) => d.querySelector(s); let dlg = null, tipo = 'idea', mandando = false, id = '', sen = null, rato = 0, exam = null, regRato = '', vent = '', alCerrar = null, vezR = 0, busca = false;      // sen: lo señalado · rato: cuándo pasó, si no es ahora
const lee = () => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch { return []; } /* (nada guardado, o estropeado: se empieza de cero) */ }, guarda = q => { try { q.length ? localStorage.setItem(K, JSON.stringify(q)) : localStorage.removeItem(K); return true; } catch { return false; } /* (quien llama dice si no se ha podido guardar) */ };
const limpia = t => { const yo = CV().radio?.miIndicativo?.() || ''; t = String(t).replace(/-?\d{1,3}\.\d{3,}\s*[,;]\s*-?\d{1,3}\.\d{3,}/g, '(posición quitada)').replace(/\b(lat|lon|lng|latitude|longitude)(["':=\s]+)-?\d+\.\d+/gi, '$1$2(quitada)'); return yo && yo !== 'EC-ABC' ? t.split(yo).join('(matrícula)') : t; };
const cuando = t => new Date(t).toLocaleString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'}), codigo = i => i.replace(/-/g, '').slice(0, 5).toUpperCase();
const contexto = () => ({'Apodo': CV().apodo.yo, 'Código': codigo(id), 'Sesión de la app': CV().registro.sesion, 'Versión': `v${CV().verTxt} (${window.Capacitor?.isNativePlatform?.() ? 'APK de Android' : 'web'})`, 'Modo': sen?.modo || document.body.dataset.modo || '?', ...(tipo === 'fallo' ? {...(sen ? {'Señalado': sen.dice, 'Sitio': sen.sitio, 'En la pantalla': sen.pos} : {}), 'Cuándo': rato ? `${cuando(rato)} (hora del aparato), hacía ${hace(rato)}` : `ahora, ${cuando(sen?.t || Date.now())} (hora del aparato)`} : {}), ...(exam && tipo === 'fallo' ? {'Examen del vuelo': exam.m} : {}), 'Ventanas abiertas': sen?.ventanas || vent || 'ninguna', 'Pantalla': `${innerWidth}×${innerHeight}`, 'Aparato': (navigator.userAgent.match(/\(([^)]*)\)/)?.[1] || '').slice(0, 120), 'Navegador': (navigator.userAgent.match(/(Chrome|Firefox|Version|Edg)\/[\d.]+/)?.[0] || '')});
const hace = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'menos de un minuto' : m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} días`; };
const registro = () => limpia(rato ? regRato : CV().registro.ultimas(400)).slice(-38000);
const nuevoId = () => (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
function monta() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja buzon'}); document.body.append(dlg);
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Sugerencias y fallos</h2><button type="button" class="v2x" title="Cerrar. Lo escrito se queda" aria-label="Cerrar">✕</button></div>
    <p class="bzp">Lo leen los desarrolladores. Sirve para mejorar la app, pero <b>no contestamos</b>.</p>
    <div class="rsseg" role="group" aria-label="Qué es"><button type="button" data-bz="idea" title="Algo que te gustaría que hiciera la app">Una sugerencia</button><button type="button" data-bz="fallo" title="Algo que no funciona bien">Algo falla</button></div>
    <div class="bzdon"><button type="button" class="bzsen" title="Se cierra esta ventana, tocas lo que va mal y vuelves aquí. Lo escrito se queda">👆 Señalarlo en la pantalla</button><p hidden><span></span><button type="button" class="bzqui" title="Quitar lo señalado" aria-label="Quitar lo señalado">✕</button></p>
      <div class="rsseg" role="group" aria-label="Cuándo ha pasado"><button type="button" data-cu="0" title="Está pasando, o acaba de pasar">Ahora mismo</button><button type="button" data-cu="1" title="Elegir en qué momento pasó">Hace un rato</button></div><select class="bzmom" title="Lo que hacías cuando pasó: así se busca en ese punto" aria-label="En qué momento pasó" hidden></select></div>
    <div class="bztx"><textarea rows="5" maxlength="${MAX}" aria-label="Tu mensaje" title="Tu mensaje. Se guarda aquí hasta que lo mandes"></textarea><button type="button" class="bzmic" title="Dictarlo" aria-label="Dictarlo">🎤</button></div>
    <label class="bzreg"><input type="checkbox" title="Lo último que ha pasado en la app, para encontrar el fallo"> Mandar también la caja negra de la app: los botones que has tocado y los errores. Sin coordenadas, sin tu matrícula y sin conversaciones; pueden salir los nombres de los campos de tu ruta.</label>
    <details class="bzve"><summary title="Ver, tal cual, lo que sale de tu aparato">Ver lo que se manda</summary><pre></pre></details>
    <p class="bzapo"><span></span> <button type="button" class="bzcam" title="Poner otro apodo a este aparato">Cambiar</button></p>
    <button type="button" class="rsgran bzenv" title="Mandarlo a los desarrolladores">Enviar</button><p class="bzest" role="status"></p><p class="bzn">No pongas datos personales. Para una emergencia o una duda de vuelo, esto no sirve.</p>
    <div class="bzcor"><p><b>¿Esperas respuesta?</b> Escríbenos a <span>${CORREO}</span>.</p><a class="bzmail" target="_blank" rel="noopener" title="Abre tu programa de correo con nuestra dirección, la versión y lo que hayas escrito">✉ Escribir un correo</a><button type="button" class="bzcop" title="Copiar la dirección, por si no se abre tu correo">Copiar la dirección</button></div>
    <details class="bzmis"><summary title="Lo que has mandado desde este aparato, con su número">Mis avisos</summary><ul></ul></details>`;
  dlg.addEventListener('keydown', e => e.stopPropagation()); const ta = $('textarea');
  ta.addEventListener('input', () => { try { localStorage.setItem(KB, ta.value); } catch { /* sin sitio: solo mientras esté abierta */ } pinta(); }); $('.bzreg input').addEventListener('change', pinta); $('.bzve').addEventListener('toggle', pinta); $('.bzmom').addEventListener('change', e => ponRato(+e.target.value)); dlg.addEventListener('close', () => { const f = alCerrar; alCerrar = null; f?.(); });
  dlg.addEventListener('click', async e => {
    if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('[data-bz]'); if (b) { tipo = b.dataset.bz; return pinta(); } if (e.target.closest('.bzenv')) return envia();
    if (e.target.closest('.bzsen')) { dlg.close(); return CV().senala.empieza(); } if (e.target.closest('.bzqui')) { sen = null; return pinta(); } const c = e.target.closest('[data-cu]'); if (c) return c.dataset.cu === '1' ? eligeRato(exam?.t) : ponRato(0); if (e.target.closest('.bzcam')) return cambia();
    if (e.target.closest('.bzmail')) return CV().log?.('buzón', 'abre el correo'); if (e.target.closest('.bzcop')) { const b = $('.bzcop'); try { await navigator.clipboard.writeText(CORREO); b.textContent = 'Copiada'; } catch { b.textContent = 'No se puede copiar'; } return setTimeout(() => { b.textContent = 'Copiar la dirección'; }, 2500); }
    if (e.target.closest('.bzmic')) { try { const t = await CV().oido('es-ES', 'tu mensaje'); if (t) { ta.value = `${ta.value.trim()} ${t}`.trim().slice(0, MAX); ta.dispatchEvent(new Event('input')); } } catch (x) { if (!/cancel|abort/i.test(x.message)) $('.bzest').textContent = x.message; } }
  });
}
const mensaje = () => ({tipo, texto: $('textarea').value.trim(), contexto: contexto(), ...(tipo === 'fallo' && $('.bzreg input').checked ? {registro: registro()} : {})});
// cuándo pasó: se elige entre lo último que se ha hecho en la app, y la caja negra que se manda es la de ese rato
async function eligeRato(t0) {
  const s = $('.bzmom'), v = ++vezR; busca = true; s.innerHTML = '<option>Buscando…</option>'; pinta(); const L = await CV().registro.momentos(80), esc = CV().esc; if (v !== vezR) return; busca = false; if (t0) L.unshift({t: t0, m: 'El vuelo que acabas de mirar'}); if (!L.length) { pinta(); s.hidden = false; s.innerHTML = '<option>No hay nada apuntado</option>'; return; }
  const hoy = new Date().toDateString(); s.innerHTML = L.map(x => `<option value="${x.t}">${new Date(x.t).toDateString() === hoy ? '' : `${new Date(x.t).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit'})} `}${new Date(x.t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})} · ${esc(x.m)}</option>`).join(''); ponRato(L[0].t);
}
async function ponRato(t) { const v = ++vezR; busca = false; rato = t || 0; regRato = ''; pinta(); if (!rato) return; const r = await CV().registro.alrededor(rato); if (v === vezR) { regRato = r; pinta(); } }
function cambia() {
  const p = $('.bzapo'); p.innerHTML = '<input type="text" maxlength="24" title="El apodo de este aparato: letras y números" aria-label="El apodo de este aparato"> <button type="button" class="bzgua" title="Quedarse con este apodo">Guardar</button>'; const i = $('input', p); i.value = CV().apodo.yo; i.focus(); i.select();
  const ok = () => { if (!CV().apodo.pon(i.value)) { i.focus(); return; } p.innerHTML = '<span></span> <button type="button" class="bzcam" title="Poner otro apodo a este aparato">Cambiar</button>'; pinta(); }; $('.bzgua', p).onclick = e => { e.stopPropagation(); ok(); }; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
}
const mios = () => { try { return JSON.parse(localStorage.getItem(KA)) || []; } catch { return []; } /* (nada guardado, o estropeado: se empieza de cero) */ }, numero = x => x.n ? `Aviso ${x.n}` : `Código ${x.c}`;
function apunta(m, n) { const x = {t: Date.now(), c: codigo(m.id), n, x: m.texto.slice(0, 80)}; try { localStorage.setItem(KA, JSON.stringify([x, ...mios()].slice(0, 20))); } catch { /* sin sitio: el número ya ha salido en el cartel */ } return x; }
function correo() {
  const c = contexto(), t = $('textarea').value.trim(); delete c['Código']; return `mailto:${CORREO}?subject=${encodeURIComponent(`Pista Libre v${CV().verTxt}: ${tipo === 'fallo' ? 'algo falla' : 'una sugerencia'}`)}&body=${encodeURIComponent(`${t.slice(0, 1500)}\n\n\n---\n${Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n')}`)}`;
}
function pinta() {
  for (const b of dlg.querySelectorAll('[data-bz]')) b.setAttribute('aria-pressed', String(b.dataset.bz === tipo)); const f = tipo === 'fallo'; $('.bzreg').hidden = $('.bzdon').hidden = !f; $('textarea').placeholder = f ? 'Qué hacías, qué ha pasado y qué esperabas' : 'Qué te gustaría que hiciera la app';
  { const p = $('.bzdon p'); p.hidden = !sen; if (sen) $('span', p).innerHTML = `Señalado: <b>${CV().esc(sen.dice)}</b>`; $('.bzsen').textContent = sen ? '👆 Señalar otra cosa' : '👆 Señalarlo en la pantalla'; for (const b of dlg.querySelectorAll('[data-cu]')) b.setAttribute('aria-pressed', String((b.dataset.cu === '1') === (!!rato || busca))); $('.bzmom').hidden = !rato && !busca; }
  { const s = $('.bzapo>span'); if (s) s.innerHTML = `Apodo de este aparato: <b>${CV().esc(CV().apodo.yo)}</b>`; const M = mios(); $('.bzmis').hidden = !M.length; $('.bzmis ul').innerHTML = M.map(x => `<li><b>${CV().esc(numero(x))}</b> <small>${cuando(x.t).slice(0, 17).replace(',', '')}</small><br>${CV().esc(x.x)}</li>`).join(''); $('.bzmail').href = correo(); }
  if ($('.bzve').open) { const m = mensaje(); $('pre').textContent = [f ? 'Algo falla' : 'Una sugerencia', m.texto || '(todavía sin texto)', Object.entries(m.contexto).map(([k, v]) => `${k}: ${v}`).join('\n'), m.registro ? `Caja negra de la app:\n${m.registro}` : ''].filter(Boolean).join('\n\n'); }
  const n = lee().length, e = $('.bzest'); if (!mandando && !e._fijo) e.textContent = n ? `${n === 1 ? 'Hay un mensaje esperando' : `Hay ${n} mensajes esperando`}. ${n === 1 ? 'Saldrá solo' : 'Saldrán solos'}.` : '';
}
function abre(q, s = null, luego = null, x = null) { if (!dlg) monta(); exam = x;      /* (x: {t, m}, lo que ha encontrado el examen de un vuelo, y cuándo) */ vent = CV().senala.ventanas(); sen = s; rato = 0; regRato = ''; vezR++; busca = false; id = nuevoId(); alCerrar = luego; if (q === 'fallo' || q === 'idea') tipo = q; if (!$('textarea').value) $('textarea').value = localStorage.getItem(KB) || ''; $('.bzest')._fijo = 0; $('.bzreg input').checked = false; $('.bzve').open = false; pinta(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; if (x) eligeRato(x.t); }
async function uno(m) {
  let r; try { r = await fetch(URLB(), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(m), cache: 'no-store', signal: AbortSignal.timeout(20000)}); } catch { return 'espera'; }      // (sin red, o el buzón no contesta)
  if (r.ok) { try { return {n: +(await r.json()).n || 0}; } catch { return {n: 0}; } } CV().log?.('buzón', `no lo ha cogido: ${r.status}`, 1); return [400, 413].includes(r.status) ? 'mal' : 'espera';
}
async function envia() {
  if (mandando) return; const m = {id, ...mensaje()}, e = $('.bzest'); e._fijo = 1; if (m.texto.length < 5) { e.textContent = 'Escribe primero qué quieres contar.'; return $('textarea').focus(); }
  if (tipo === 'fallo' && (busca || rato && m.registro !== undefined && !regRato)) { e.textContent = 'Espera un momento: se está buscando ese rato en la caja negra.'; return; } mandando = true; $('.bzenv').disabled = true; e.textContent = 'Enviando…'; const q = await uno(m); mandando = false; $('.bzenv').disabled = false; CV().log?.('buzón', `${m.tipo}, ${m.texto.length} letras${m.registro ? ', con caja negra' : ''}: ${q.n != null ? `aviso ${q.n || codigo(id)}` : q}`);
  if (q === 'mal') { e.textContent = 'No se ha podido enviar así. Prueba con un texto más corto.'; return; }
  if (q === 'espera' && !guarda([...lee(), m].slice(-10))) { e.textContent = 'No se ha podido enviar ni guardar. Prueba otra vez cuando tengas internet.'; return; }
  $('textarea').value = ''; localStorage.removeItem(KB); id = nuevoId(); const x = q === 'espera' ? null : apunta(m, q.n); dlg.close(); CV().toast(x ? `Enviado: ${x.n ? `es el aviso ${x.n}` : `su código es ${x.c}`}. Gracias: lo leemos, aunque no contestemos.` : 'Guardado. Ahora no se puede enviar; saldrá solo en cuanto se pueda.', 8000);
}
// los que esperan: al abrir la app, al volver la red y cada media hora
let vaciando = false;
async function vacia() {
  if (vaciando || !navigator.onLine || !lee().length) return; vaciando = true; let n = 0, u = null;
  try { for (const m of lee()) { const q = await uno(m); if (q === 'espera') break; guarda(lee().filter(x => x.id !== m.id)); if (q.n != null) { n++; u = apunta(m, q.n); } } } finally { vaciando = false; }
  if (n) CV().log?.('buzón', `han salido ${n} que esperaban`); if (n && !CV().vueloEstado?.()?.real) CV().toast(n === 1 ? `Ha salido el mensaje que esperaba: ${numero(u).toLowerCase()}.` : `Han salido ${n} mensajes que esperaban.`, 4000); if (dlg?.open) pinta();
}
addEventListener('online', () => setTimeout(vacia, 2000)); setTimeout(vacia, 15000); setInterval(vacia, 30 * 60e3);
// La vez anterior la app se cerró de golpe (registro.js): el informe sale solo, sin preguntar, con lo que pasó en los 10 minutos de antes (orden de Agustín, 30/12/2026).
// Es la caja negra de la app, que nunca lleva claves, lo que se escribe en una casilla ni las conversaciones con la IA. Sin red, espera en la cola como cualquier mensaje.
async function cierre(t, como = 'golpe') {      // como: «golpe» (registro.js) o «vuelo», la app volvió a arrancar en pleno vuelo sin que constara un cierre de golpe (caja.js, #72)
  if (navigator.webdriver && !window.__pruebaCierre) return;      // (las pruebas automáticas no mandan nada de verdad, salvo la suya: pruebas/cierre.py)
  let reg = ''; try { reg = limpia(await CV().registro.alrededor(t)).slice(-38000); } catch (e) { reg = `(no se ha podido leer la caja negra: ${e?.message || e})`; }
  const m = {id: nuevoId(), tipo: 'fallo', texto: como === 'vuelo' ? `La app volvió a arrancar en pleno vuelo. Lo último que grabó la caja del avión: ${cuando(t)} (hora del aparato). Este aviso lo manda la app sola al volver a arrancar.` : `La app se cerró de golpe. Lo último con la app a la vista: ${cuando(t)} (hora del aparato). Este aviso lo manda la app sola al volver a arrancar.`,
    contexto: {'Apodo': CV().apodo?.yo, 'Sesión de la app': CV().registro.sesion, 'Versión': `v${CV().verTxt} (${window.Capacitor?.isNativePlatform?.() ? 'APK de Android' : 'web'})`, 'Pantalla': `${innerWidth}×${innerHeight}`, 'Aparato': (navigator.userAgent.match(/\(([^)]*)\)/)?.[1] || '').slice(0, 120), 'Navegador': (navigator.userAgent.match(/(Chrome|Firefox|Version|Edg)\/[\d.]+/)?.[0] || '')},
    registro: reg};
  if (!guarda([...lee(), m].slice(-10))) return CV().log?.('buzón', 'no se ha podido guardar el informe del cierre de golpe', 2);
  CV().log?.('buzón', como === 'vuelo' ? 'la app ha vuelto a arrancar en pleno vuelo: el informe sale solo' : 'la vez anterior se cerró de golpe: el informe sale solo'); vacia();
}
CV().buzon = {abre, vacia, limpia, cierre, get esperan() { return lee().length; }};
}
