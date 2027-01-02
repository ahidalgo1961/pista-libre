{
// Claude, en el ordenador, maneja la app que tienes abierta ahí (mcp/app.js): la app pregunta a un buzón de este mismo ordenador si hay algo que hacer, lo hace con las
// manos de Maverick (asistente.js, manos.js) y deja la respuesta. No sale nada a internet. De serie, apagado: se enciende en Ajustes → IA con el código que da Claude.
// En el teléfono no sale: Claude corre en el ordenador y no llega hasta aquí.
const CV = () => window.CV, K = 'pistalibre-claude', PUERTOS = [47631, 47632, 47633], HACE = ['ver_ventana', 'tocar', 'acciones_menu', 'hacer', 'cambiar_modo', 'depositos_simulador', 'abrir_campo', 'preparar_ruta', 'estado_app', 'buscar_ordenes', 'ordenes'];
const hay = !window.Capacitor?.isNativePlatform?.() && matchMedia('(pointer: fine)').matches;
let cod = localStorage.getItem(K) || '', est = 'nadie', malo = false, corre = 0;
const espera = ms => new Promise(r => setTimeout(r, ms)), pide = (p, ruta, o = {}) => fetch(`http://127.0.0.1:${p}${ruta}`, {...o, cache: 'no-store', headers: {'x-codigo': cod, ...(o.body ? {'content-type': 'application/json'} : {})}, signal: AbortSignal.timeout(35000)});
async function atiende(p, m) {
  let r; try { if (!HACE.includes(m.h)) throw new Error(`La app no deja usar «${m.h}» desde fuera.`); CV().log?.('claude', m.h); CV().toast(`Claude está manejando la app: ${{ver_ventana: 'mira la pantalla', acciones_menu: 'mira los menús', estado_app: 'mira cómo está', buscar_ordenes: 'mira las órdenes'}[m.h] || 'hace un cambio'}`, 2200); r = await CV().asistente.herramienta(m.h, m.a || {}, 'claude'); } catch (e) { r = {error: String(e?.message || e)}; }
  await pide(p, '/respuesta', {method: 'POST', body: JSON.stringify({id: m.id, r: r ?? {hecho: true}})});
}
async function oye(p, yo) {      // un puerto: mientras haya alguien al otro lado, sigue ahí
  while (cod && corre === yo) {
    let r; try { r = await pide(p, '/recado'); } catch { return; } /* (nadie escuchando en ese puerto: es lo normal) */
    if (r.status === 401 || r.status === 429) { malo = true; est = 'nadie'; return; } if (!r.ok) return; malo = false; if (est !== 'si') { est = 'si'; CV().log?.('claude', 'conectado'); }
    if (r.status === 200) { const m = await r.json(); try { await atiende(p, m); } catch (e) { CV().log?.('claude', `no he podido contestarle: ${e.message}`, 1); return; } }
  }
}
async function vigila() { const yo = ++corre; while (cod && corre === yo) { await Promise.all(PUERTOS.map(p => oye(p, yo))); if (corre === yo) est = 'nadie'; await espera(4000); } }
function pon(v) {
  if (!v) { cod = ''; corre++; est = 'nadie'; malo = false; localStorage.removeItem(K); return CV().toast('Claude ya no puede manejar la app.', 3000); }
  const d = document.createElement('dialog'); d.className = 'pdlg cldlg'; d.setAttribute('aria-label', 'Dejar que Claude maneje la app');
  d.innerHTML = `<h3>Dejar que Claude maneje la app</h3><p>Para usarlo con Claude en este ordenador, con el complemento de Pista Libre puesto. Pídele cualquier cosa de la app; te dará un código de 8 cifras. Escríbelo aquí: es una sola vez.</p><p>Podrá hacer lo mismo que Maverick. Lo que borra, envía o acaba un vuelo te lo pregunta la app. Si el navegador pregunta si puede conectar con este ordenador, di que sí.</p>
    <form><input inputmode="numeric" maxlength="8" autocomplete="off" placeholder="8 cifras" aria-label="Código que da Claude" title="El código de 8 cifras que te da Claude"> <button class="btn" title="Guardar el código y empezar a atender a Claude">Encender</button></form><button type="button" class="v2x" title="Cerrar sin encenderlo" aria-label="Cerrar">✕</button>`;
  d.querySelector('.v2x').onclick = () => d.close(); d.onclose = () => { d.remove(); CV().ajustes?.pinta?.(); };
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const c = d.querySelector('input').value.replace(/\D/g, ''); if (c.length !== 8) return CV().toast('El código tiene 8 cifras.'); cod = c; malo = false; localStorage.setItem(K, c); d.close(); vigila(); CV().toast('Encendido. Vuelve a pedírselo a Claude.', 4000); };
  document.body.append(d); d.showModal();
}
CV().claude = {hay, get on() { return !!cod; }, pon: () => pon(!cod), get estado() { return !cod ? 'En este ordenador, con el complemento de Pista Libre para Claude' : malo ? 'El código no es el de este ordenador: apágalo y vuelve a ponerlo' : est === 'si' ? 'Conectado' : 'Encendido. Esperando a que Claude lo use'; }};
if (hay && cod) vigila();
}
