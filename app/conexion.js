{
// De dónde sale la IA (Maverick, el ángel y la radio). Hay tres maneras, y la app no cobra por ninguna:
//  · invita: una invitación. Es una clave de OpenRouter de quien invita, con un tope en dólares y una fecha de caducidad que hace cumplir OpenRouter, no la app.
//    Llega en un enlace, …/pista-libre/#invita=sk-or-…: lo que va detrás de # no sale del aparato. Siempre con el modelo más barato.
//  · openrouter: la cuenta de OpenRouter del usuario. Se conecta con un botón (OAuth con PKCE) y paga él a OpenRouter lo que gaste.
//  · anthropic: su propia clave de Anthropic, como siempre.
// Las claves se guardan solo en este aparato. Para el dueño de la app (llave de desarrollador): crear, ver y anular invitaciones.
// Se carga antes que app.js: la clave que venga en la dirección se quita de la barra antes de que nadie más la mire.
const CV = () => window.CV, OR = 'https://openrouter.ai', API = `${OR}/api/v1`, WEB = 'https://pistalibrevfr.com/';
const K = {clave: 'pistalibre-ia-clave', tipo: 'pistalibre-ia-conexion', ok: 'pistalibre-ia-ok', pkce: 'pistalibre-or-pkce', gestion: 'pistalibre-or-gestion', inv: 'pistalibre-invitaciones', saldo: 'pistalibre-ia-saldo'};
const ls = k => localStorage.getItem(k) || '', lee = k => { try { return JSON.parse(ls(k) || 'null'); } catch { return null; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const esc = s => CV().esc(String(s ?? '')), log = (t, n = 0) => CV()?.log?.('ia', t, n), NATIVA = !!window.Capacitor?.isNativePlatform?.();
const usd = (n, d = 2) => `${(+n || 0).toLocaleString('es-ES', {minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always'})}\u00a0$`, dia = t => new Date(t).toLocaleDateString('es-ES', {timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric'});
const deOR = k => /^sk-or-/.test(k || ''), clave = () => ls(K.clave);
const tipo = () => !clave() ? '' : !deOR(clave()) ? 'anthropic' : ls(K.tipo) === 'invita' ? 'invita' : 'openrouter';
// lo último que se sabe del saldo: {limite, queda, gastado, caduca, fin, t}
let saldo = lee(K.saldo); const guarda = s => { saldo = s; if (s) localStorage.setItem(K.saldo, JSON.stringify(s)); else localStorage.removeItem(K.saldo); };
const agotada = () => tipo() === 'invita' && !!saldo?.fin;

// ---------- el punto: lo que lleva uno usa la IA. Relleno, lista; hueco, falta conectarla, dar permiso o encenderla ----------
const estado = () => !clave() || agotada() ? 'sin' : ls(K.ok) !== '1' ? 'permiso' : CV()?.angel?.ia === 'no' ? 'apagada' : 'lista';
const PUNTO = '<i class="ipt" role="img" aria-label="Usa la IA" title="Usa la IA"></i>';
// quien vaya a usar la IA pregunta aquí: true si está lista; si no, abre lo que falte y, cuando se arregle, sigue con «luego»
let luego = null;
function vale(f) {
  const e = estado(); if (e === 'lista') return true; log(`hace falta la IA: ${{sin: 'sin conectar', permiso: 'falta el permiso', apagada: 'apagada'}[e]}`);
  luego = f ? {f, t: Date.now()} : null; if (e === 'permiso') CV().angel?.consiente(); else abre(); return false;
}
function marca() {
  const e = estado(); document.body?.classList.toggle('iano', e !== 'lista'); if (!luego) return;
  if (e === 'lista') { const f = luego.f; luego = null; f(); } else if (Date.now() - luego.t > 10 * 60e3) luego = null;
}
setInterval(marca, 500);

// ---------- hablar con OpenRouter ----------
// El puente (servidor/trafico.js, en Cloudflare). OpenRouter no deja usar la clave de gestión desde un navegador (la reconoce por la cabecera
// Origin), así que en la web las invitaciones pasan por él; la app de Android las pide directamente (CapacitorHttp no pone Origin).
// Vacío = sin montar (entonces la ventana de invitaciones lo dice).
window.PL_PUENTE = 'https://pista-libre.pista-libre.workers.dev';
const nativo = (() => { const C = window.Capacitor; return NATIVA ? (C.registerPlugin?.('CapacitorHttp') || C.Plugins?.CapacitorHttp) : null; })();
class ErrorOR extends Error { constructor(m, estado) { super(m); this.estado = estado; } }
async function pide(ruta, {k = clave(), met = 'GET', cuerpo} = {}) {
  const headers = {...(k ? {Authorization: `Bearer ${k}`} : {}), ...(cuerpo ? {'Content-Type': 'application/json'} : {})}; let st, d;
  const gestion = !nativo && /^\/keys(\/|\?|$)/.test(ruta), url = gestion ? `${window.PL_PUENTE}/v1/or${ruta}` : API + ruta;
  if (gestion && !window.PL_PUENTE) throw new ErrorOR('Desde el navegador, OpenRouter no deja usar la clave de gestión, y el puente que lo resuelve todavía no está montado. Hazlo desde la app de Android.', 0);
  try {
    if (nativo) { const r = await nativo.request({url: API + ruta, method: met, headers, ...(cuerpo ? {data: cuerpo} : {}), responseType: 'json', connectTimeout: 15000, readTimeout: 20000}); st = r.status; d = typeof r.data === 'string' ? JSON.parse(r.data || '{}') : r.data; }
    else { const r = await fetch(url, {method: met, headers, cache: 'no-store', ...(cuerpo ? {body: JSON.stringify(cuerpo)} : {})}); st = r.status; d = await r.json().catch(() => ({})); }
  } catch (e) { log(`sin conexión con ${gestion ? 'el puente' : 'OpenRouter'}: ${e.message}`, 1); throw new ErrorOR(`No hay conexión con ${gestion ? 'el puente de Pista Libre' : 'OpenRouter'}. Mira si tienes internet y vuelve a probar.`, 0); }
  if (st < 200 || st >= 300) throw new ErrorOR(String(d?.error?.message || d?.error || `error ${st}`).slice(0, 240), st);
  return d;
}
// cuánto le queda a una clave
async function mira(k) {
  const d = (await pide('/key', {k})).data || {}, caduca = d.expires_at || null, queda = d.limit_remaining ?? null;
  return {limite: d.limit ?? null, queda, gastado: d.usage ?? null, caduca, fin: queda != null && queda <= 0.0005 || !!caduca && Date.parse(caduca) < Date.now(), t: Date.now()};
}
let mirando = null, avisado = false;
function refresca() {
  if (!deOR(clave())) return Promise.resolve(null); const k = clave(), antes = saldo;
  return mirando ||= mira(k).then(s => {
    if (clave() !== k) return null; guarda({...s, caduca: s.caduca || antes?.caduca || null}); pinta();
    if (tipo() === 'invita' && !s.fin && s.limite && s.queda / s.limite < 0.2 && !avisado) { avisado = true; CV().toast(`A tu invitación le queda poco: ${usd(s.queda)} de ${usd(s.limite)}. Para seguir después, conecta tu cuenta en Menú → «Conectar la IA».`, 7000); }
    return saldo;
  }).finally(() => { mirando = null; });
}
// tras cada consulta: como mucho, una mirada por minuto
const gastado = () => { if (deOR(clave()) && Date.now() - (saldo?.t || 0) > 60e3) refresca().catch(e => log(`no se ha podido mirar el saldo: ${e.message}`, 1)); };
// una consulta ha fallado: si es porque la invitación se ha acabado, se dice una vez y se deja de llamar. En vuelo o en el simulador no se abre ninguna ventana encima
async function fallo(estado) {
  if (tipo() !== 'invita' || ![401, 402, 403].includes(estado) || agotada()) return;
  try { await refresca(); } catch (e) { if (e.estado !== 401 && e.estado !== 403) return log(`no se ha podido comprobar la invitación: ${e.message}`, 1); guarda({...(saldo || {}), fin: true, t: Date.now()}); }
  if (!agotada()) return; log('invitación agotada o caducada', 1);
  if (CV().modos?.modo === 'mapa') abre(); else CV().toast('Se ha acabado tu invitación de IA. Lo demás sigue igual. Cuando aterrices, en Menú → «Conectar la IA» puedes seguir con tu cuenta.', 9000);
}
function errorTxt(estado, det) {
  if (tipo() === 'invita') {
    if (agotada()) return 'Se ha acabado tu invitación de IA. Para seguir, conecta tu cuenta en Menú → «Conectar la IA». El resto de la app funciona igual.';
    if (estado === 402) return 'La cuenta que te invita no tiene saldo ahora mismo. Prueba más tarde o díselo a quien te invitó.';
    if (estado === 401) return 'Tu invitación ya no vale: ha caducado o la han anulado.';
  }
  if (estado === 401) return 'OpenRouter no reconoce la conexión. Vuelve a conectarla en Menú → «Conectar la IA».';
  if (estado === 402) return 'Tu cuenta de OpenRouter no tiene saldo, o esta conexión ha llegado al tope que le pusiste. Se arregla en openrouter.ai.';
  if (estado === 429) return 'OpenRouter pide esperar un poco: demasiadas consultas seguidas.';
  if (estado === 403) return `OpenRouter ha rechazado la petición: «${det}».`;
  return null;
}

// ---------- poner y quitar ----------
function pon(k, t, s = null) { if (CV().angel?.ia === 'no') CV().angel.alternaIA();      // (quien la conecta la quiere encendida)
  localStorage.setItem(K.clave, k); localStorage.setItem(K.tipo, t); guarda(s); avisado = false; localStorage.removeItem(K.ok); log(`conexión: ${t}`); CV().angel?.cambiaConexion?.(); pinta(); }
function quita() { for (const k of [K.clave, K.tipo, K.saldo, K.ok]) localStorage.removeItem(k); saldo = null; log('conexión quitada'); CV().angel?.cambiaConexion?.(); pinta(); }
const deTexto = t => String(t || '').match(/sk-or-[\w-]{20,}/)?.[0] || '';
// desde el enlace, sin ventana: si algo no cuadra, se abre la de siempre, que dice el porqué y deja reintentar
async function aceptaSola(k) {
  let s; try { s = await mira(k); } catch (e) { log(`invitación del enlace, no comprobada: ${e.message}`, 1); return abre(); }
  if (s.limite == null || s.fin) return abre();
  pendiente = ''; pon(k, 'invita', s); log('invitación aceptada desde el enlace', 0);
  const marca = () => document.querySelector('.mavboton')?.classList.add('nuevo');
  // lo único que se pregunta es el permiso de mandar los datos a la IA (angel.js): una conexión nueva lo pide siempre (pon() lo borra).
  // Un cartel, no dos: al aceptarlo, el aviso «IA conectada» lo pone angel.js; aquí solo se marca el botón de Maverick
  CV().angel?.consiente?.(); const d = document.querySelector('dialog.angeldlg');
  if (!d?.open) { CV().toast(`Ya tienes la IA: ${usd(s.queda)} de regalo${s.caduca ? `, hasta el ${dia(s.caduca)}` : ''}. Toca el botón morado y habla con Maverick.`, 10000, {ia: 'Maverick'}); return marca(); }
  d.addEventListener('close', () => { if (d.returnValue === 'si') marca(); else CV().toast('La invitación queda guardada. Cuando quieras usar la IA, toca el botón morado.', 8000, {ia: 'Maverick'}); }, {once: true});
}
async function aceptaInvita(k) {
  di('Comprobando la invitación…'); let s;
  try { s = await mira(k); } catch (e) { log(`invitación no aceptada: ${e.message}`, 1); return di([401, 403].includes(e.estado) ? 'Esta invitación ya no vale: ha caducado o la han anulado. Pide otra a quien te la mandó.' : e.message, true); }
  if (s.limite == null) return di('Esta clave no tiene tope de gasto, así que no es una invitación. No la he guardado. Si es tuya, usa «Conectar mi cuenta».', true);
  if (s.fin) return di('Esta invitación ya está gastada o ha caducado. Pide otra, o conecta tu cuenta.', true);
  pendiente = ''; pon(k, 'invita', s); cierra(); CV().angel?.consiente?.();
}

// ---------- la cuenta del usuario (OAuth con PKCE) ----------
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let enlaceOR = '';
// en la web, OpenRouter devuelve aquí con el código en la dirección; en la app de Android no puede volver, así que enseña el código y el usuario lo pega
async function preparaOR() {
  const v = b64(crypto.getRandomValues(new Uint8Array(48))), estado = b64(crypto.getRandomValues(new Uint8Array(12))), c = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  localStorage.setItem(K.pkce, JSON.stringify({v, estado, t: Date.now()})); const q = new URLSearchParams({code_challenge: c, code_challenge_method: 'S256', key_label: 'Pista Libre'});
  if (!NATIVA) { q.set('callback_url', location.origin + location.pathname); q.set('state', estado); }
  return enlaceOR = `${OR}/auth?${q}`;
}
async function canjea(codigo) {
  const p = lee(K.pkce); if (!p?.v) return di('Este código no corresponde a ninguna conexión empezada aquí. Toca otra vez «Conectar con OpenRouter».', true);
  di('Conectando con tu cuenta…'); let d;
  try { d = await pide('/auth/keys', {k: '', met: 'POST', cuerpo: {code: codigo, code_verifier: p.v, code_challenge_method: 'S256'}}); } catch (e) { log(`OpenRouter no ha dado la conexión: ${e.message}`, 1); return di(e.estado === 403 || e.estado === 400 ? 'El código ya no vale (dura 10 minutos y sirve una vez). Toca otra vez «Conectar con OpenRouter».' : e.message, true); }
  if (!deOR(d.key)) return di('OpenRouter ha contestado algo que no se esperaba. Prueba otra vez.', true);
  localStorage.removeItem(K.pkce); pon(d.key, 'openrouter'); refresca().catch(e => log(`saldo: ${e.message}`, 1)); cierra(); CV().angel?.consiente?.();
}

// ---------- la ventana «Conectar la IA» ----------
let dlg = null, pendiente = '', dichoTxt = '', mal = false;
const di = (t, m = false) => { dichoTxt = t; mal = m; const p = dlg?.querySelector('.cxest'); if (p) { p.textContent = t; p.classList.toggle('mal', m); } };
const cierra = () => { dichoTxt = ''; dlg?.close(); };
const barra = s => s?.limite ? `<div class="cxbar" role="img" aria-label="Quedan ${usd(s.queda)} de ${usd(s.limite)}"><i style="width:${Math.max(0, Math.min(100, s.queda / s.limite * 100)).toFixed(1)}%"></i></div>` : '';
function tuya() {
  const t = tipo(), s = saldo; if (!t || pendiente) return '';
  const q = {invita: agotada() ? `<b>Tu invitación se ha acabado.</b> Maverick, el ángel y la radio con IA se paran; todo lo demás sigue gratis. Si te compensa, sigue con tu cuenta, aquí debajo.`
      : `<b>Tienes una invitación.</b> ${s?.limite ? `Quedan <b>${usd(s.queda)}</b> de ${usd(s.limite)}` : 'Está en marcha'}${s?.caduca ? `, hasta el ${dia(s.caduca)}` : ''}. No pagas nada.`,
    openrouter: `<b>Conectada a tu cuenta de OpenRouter.</b>${s?.gastado != null ? ` Llevas gastados ${usd(s.gastado)}${s.limite ? ` de un tope de ${usd(s.limite)}` : ''} con esta conexión.` : ''}`, anthropic: '<b>Conectada con tu clave de Anthropic.</b> El gasto lo ves en tu cuenta de Anthropic.'}[t];
  return `<section class="cxya${agotada() ? ' fin' : ''}"><p>${q}</p>${t === 'invita' ? barra(s) : ''}<div class="cxbt">${deOR(clave()) ? '<button type="button" class="cxs" data-c="mira" title="Preguntar a OpenRouter cuánto queda">Actualizar</button>' : ''}<button type="button" class="cxs" data-c="quita" title="Borrar la conexión de este aparato">Quitar</button></div></section>`;
}
function pinta() {
  if (!dlg?.open) return; if (dlg.querySelector('.cxinv')) return pintaInv();
  const t = tipo(), inv = pendiente, sigue = !inv && t && !agotada();
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Conectar la IA</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <p class="cxest${mal ? ' mal' : ''}" role="status">${esc(dichoTxt)}</p>
    ${!inv && t && !agotada() && CV().angel?.ia === 'no' ? '<section class="cxya"><p><b>La IA está apagada.</b> No gasta nada, y lo que la usa no contesta.</p><div class="cxbt"><button type="button" class="cxp" data-c="enciende" title="Encender la IA">Encenderla</button></div></section>' : ''}
    ${inv ? `<section class="cxya"><h3>Te han invitado</h3><p>Puedes probar gratis lo que lleva IA: <b>Maverick</b> (el copiloto), el <b>ángel</b> y la <b>radio</b>. Lo paga quien te invita, hasta un tope. No tienes que poner tarjeta ni registrarte.</p>${t ? '<p>Ya tienes una conexión puesta: la invitación la sustituye.</p>' : ''}<div class="cxbt"><button type="button" class="cxp" data-c="acepta" title="Comprobar la invitación y empezar">Empezar</button><button type="button" class="cxs" data-c="deja" title="No usar esta invitación">Ahora no</button></div></section>`
      : `${tuya()}
    ${sigue ? '' : `<p class="cxl"><b>Pista Libre es gratis y no cobra nada, nunca.</b> Mapa, rutas, simulador, piloto automático y avisos funcionan sin esto. Solo Maverick, el ángel y la radio necesitan una inteligencia artificial, que es un servicio de otra empresa.</p>`}
    <details ${sigue ? '' : 'open'}><summary title="Usar tu cuenta de OpenRouter">${t === 'openrouter' ? 'Cambiar de cuenta' : 'Con tu cuenta'}</summary>
      <p><b>OpenRouter</b> es una empresa que da acceso a inteligencias artificiales. Te registras allí, cargas el saldo que quieras y gastas según hablas; no es una suscripción.</p>
      <p class="cxojo"><b>Lo que pagas ahí es ese servicio, no la app.</b> El trato es entre OpenRouter y tú: Pista Libre no ve tu tarjeta ni se lleva nada. Si al crear la conexión te deja ponerle un tope de gasto, pónselo.</p>
      <a class="cxp" data-c="or" target="${NATIVA ? '_blank' : '_self'}" rel="noopener" href="${esc(enlaceOR || '#')}" title="Abrir OpenRouter para dar permiso a la app">Conectar con OpenRouter</a>
      ${NATIVA ? `<label class="cxf">Al terminar, OpenRouter te enseña un código. Pégalo aquí:<span><input class="cxcod" autocomplete="off" spellcheck="false" title="El código que te da OpenRouter"><button type="button" class="cxs" data-c="canjea" title="Terminar la conexión con ese código">Conectar</button></span></label>` : ''}
    </details>
    <details ${NATIVA && !t ? 'open' : ''}><summary title="Usar una invitación que te han mandado">Con una invitación</summary><label class="cxf">Pega el enlace que te han mandado:<span><input class="cxi" autocomplete="off" spellcheck="false" title="El enlace de la invitación, entero"><button type="button" class="cxs" data-c="invita" title="Comprobar y usar la invitación">Usar</button></span></label></details>
    <details><summary title="Usar una clave de la API de Anthropic">Con una clave de Anthropic</summary><p>Si ya tienes cuenta de desarrollador en console.anthropic.com. También la pagas tú, a Anthropic.</p><label class="cxf">Clave de la API:<span><input class="cxa" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" title="Tu clave de la API de Anthropic"><button type="button" class="cxs" data-c="ant" title="Guardar la clave en este aparato">Guardar</button></span></label></details>
    <p class="cxn cxpt">${PUNTO} Lo que lleva este punto usa la IA. Relleno: lista. Hueco: falta conectarla o encenderla.</p>
    <p class="cxn">La conexión se guarda solo en este aparato.</p>`}`;
}
function monta() {
  dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg iadlg'}); document.body.append(dlg);
  dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('close', () => { dichoTxt = ''; mal = false; if (estado() === 'sin' || estado() === 'apagada') luego = null; });
  dlg.addEventListener('click', async e => {
    if (e.target === dlg || e.target.closest('.v2x')) return cierra(); const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c, v = q => dlg.querySelector(q).value.trim();
    if (c === 'or') { if (!enlaceOR) { e.preventDefault(); di('Un segundo: preparando la conexión…'); } return; }
    if (c === 'deja') { pendiente = ''; return cierra(); }
    if (b.disabled) return; b.disabled = true;
    try {
      if (c === 'acepta') await aceptaInvita(pendiente);
      else if (c === 'invita') { const k = deTexto(v('.cxi')); if (k) await aceptaInvita(k); else di('Ahí no hay ninguna invitación. Copia el enlace entero, tal como te llegó.', true); }
      else if (c === 'canjea') { const k = v('.cxcod'); if (k) await canjea(k); else di('Pega primero el código.', true); }
      else if (c === 'ant') { const k = v('.cxa'); if (!/^sk-ant-/.test(k)) di('Las claves de Anthropic empiezan por «sk-ant-».', true); else { pon(k, 'anthropic'); cierra(); CV().angel?.consiente?.(); } }
      else if (c === 'enciende') { CV().angel.alternaIA(); cierra(); }
      else if (c === 'mira') { await refresca(); di('Actualizado.'); }
      else if (c === 'quita') { quita(); di('Conexión quitada de este aparato.'); }
      else if (c in INV) await INV[c](b);
    } catch (x) { log(`${c}: ${x.message}`, 1); di(x.message, true); } finally { b.disabled = false; }
  });
}
function abre() {
  if (!dlg) monta(); dlg.innerHTML = ''; if (!dlg.open) dlg.showModal(); pinta(); dlg.scrollTop = 0;
  if (!pendiente) preparaOR().then(u => { const a = dlg.querySelector('[data-c=or]'); if (a) a.href = u; }).catch(e => { log(`PKCE: ${e.message}`, 2); di('Este navegador no permite conectar con OpenRouter. Usa Chrome.', true); });
  if (deOR(clave()) && !pendiente) refresca().catch(e => { if (e.estado === 401 && tipo() === 'invita') { guarda({...(saldo || {}), fin: true, t: Date.now()}); pinta(); } else di(errorTxt(e.estado, e.message) || e.message, true); });
}

// ---------- invitaciones (solo el dueño, con la llave de desarrollador) ----------
const PRE = 'Pista Libre · ', nInv = () => lee(K.inv) || {}; let lista = null;
const enlaceDe = k => `${WEB}#invita=${k}`;
const texto = (k, l, f) => `Te invito a probar la IA de Pista Libre: Maverick, el copiloto, y el ángel de la guarda. Es gratis: tienes ${usd(l)} de uso hasta el ${dia(f)}.\n\nToca este enlace y ya está, la IA queda puesta:\n${enlaceDe(k)}\n\nSi usas la app de Android: Menú → «Conectar la IA» → «Con una invitación», y pega el enlace.`;
async function cargaInv() {
  const L = []; for (let o = 0; o < 1000; o += 100) { const d = (await pide(`/keys?include_disabled=true&offset=${o}`, {k: ls(K.gestion)})).data || []; L.push(...d); if (d.length < 100) break; }
  lista = L.filter(x => String(x.name || '').startsWith(PRE)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
const viva = x => !x.disabled && !(x.expires_at && Date.parse(x.expires_at) < Date.now()) && (x.limit_remaining ?? 1) > 0.0005;
function pintaInv() {
  const g = ls(K.gestion), V = (lista || []).filter(viva), riesgo = V.reduce((s, x) => s + (x.limit_remaining ?? 0), 0), claves = nInv();
  dlg.innerHTML = `<div class="hcab cxinv"><h2 tabindex="-1" autofocus>Invitaciones a la IA</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><p class="cxest${mal ? ' mal' : ''}" role="status">${esc(dichoTxt)}</p>
    ${!g ? `<p>Cada invitación es una clave con tope de gasto y fecha de caducidad. Cuando llega a cualquiera de los dos, OpenRouter la corta.</p>
      <ol class="cxpasos"><li>Crea una cuenta en <a href="https://openrouter.ai/" target="_blank" rel="noopener" title="Abrir OpenRouter">openrouter.ai</a> y carga el saldo que estés dispuesto a gastar.</li><li><b>Deja apagada la recarga automática</b> (Auto Top-Up). Así, pase lo que pase, no se puede gastar más de lo cargado.</li><li>Crea una <a href="https://openrouter.ai/settings/management-keys" target="_blank" rel="noopener" title="Abrir las claves de gestión en OpenRouter">clave de gestión</a> (Management Key) y pégala aquí. No la mandes a nadie.</li></ol>
      <label class="cxf">Clave de gestión:<span><input class="cxg" type="password" autocomplete="off" spellcheck="false" placeholder="sk-or-…" title="La clave de gestión de tu cuenta de OpenRouter"><button type="button" class="cxs" data-c="gestion" title="Comprobar la clave y guardarla solo en este aparato">Guardar</button></span></label>`
    : `<p class="cxl">Lo máximo que te pueden gastar todavía: <b>${lista ? usd(riesgo) : '…'}</b>${lista ? `, en ${V.length} ${V.length === 1 ? 'invitación viva' : 'invitaciones vivas'}` : ''}.</p>
      <form class="cxnueva"><label>Para quién<input class="cxq" maxlength="60" placeholder="Nombre, o el grupo" title="Para saber de quién es cada una"></label><label>Cuántas<input class="cxn1" type="number" min="1" max="20" value="1" title="De 1 a 20 iguales, cada una con su enlace"></label><label>Tope, $<input class="cxd" type="number" min="0.1" max="5" step="0.1" value="1" title="Lo que puede gastar cada una, de 0,1 a 5 dólares"></label><label>Días<input class="cxt" type="number" min="1" max="90" value="30" title="Cuándo caduca, de 1 a 90 días"></label><button type="button" class="cxp" data-c="crea" title="Crear las invitaciones">Crear</button></form>
      <div class="cxlis">${!lista ? '<p>Cargando…</p>' : !lista.length ? '<p>Todavía no hay ninguna.</p>' : lista.map(x => `<div class="cxit${viva(x) ? '' : ' fin'}"><b>${esc(String(x.name).slice(PRE.length))}</b><span>${usd(x.usage)} de ${usd(x.limit)}${x.disabled ? ' · anulada' : x.expires_at ? ` · ${Date.parse(x.expires_at) < Date.now() ? 'caducó' : 'hasta'} el ${dia(x.expires_at)}` : ''}</span>${viva(x) ? `<div class="cxbt">${claves[x.hash] ? `<button type="button" class="cxs" data-c="manda" data-h="${esc(x.hash)}" title="Compartir o copiar el enlace">Enviar</button>` : ''}<button type="button" class="cxs" data-c="anula" data-h="${esc(x.hash)}" title="Cortarla ya: deja de funcionar">Anular</button></div>` : ''}</div>`).join('')}</div>
      <div class="cxbt"><button type="button" class="cxs" data-c="recarga" title="Volver a preguntar a OpenRouter">Actualizar</button><button type="button" class="cxs" data-c="singestion" title="Borrar la clave de gestión de este aparato. Las invitaciones siguen">Quitar la clave de gestión</button></div>`}`;
}
async function manda(t) { if (navigator.share) { try { await navigator.share({text: t}); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(t); di('Copiada. Pégala en WhatsApp o en un correo.'); } catch { CV().pide({t: 'Copia la invitación', v: t, d: 'No se ha podido copiar sola: selecciona el texto y cópialo.', largo: true, ver: true}); } }
const refInv = async t => { await cargaInv(); pintaInv(); if (t) di(t); };
const INV = {
  async gestion() { const k = dlg.querySelector('.cxg').value.trim(); if (!deOR(k)) return di('Las claves de OpenRouter empiezan por «sk-or-».', true); di('Comprobando…'); try { await pide('/keys', {k}); } catch (e) { return di(e.estado ? `OpenRouter no la acepta como clave de gestión (${e.message}). Tiene que ser una «Management Key», no una clave normal.` : e.message, true); } localStorage.setItem(K.gestion, k); await refInv('Lista.'); },
  async crea() {
    const v = q => dlg.querySelector(q).value.trim(), q = v('.cxq'), n = Math.round(+v('.cxn1')), l = +v('.cxd').replace(',', '.'), t = Math.round(+v('.cxt'));
    if (!q) return di('Pon para quién es.', true); if (!(n >= 1 && n <= 20)) return di('Cuántas: de 1 a 20.', true); if (!(l >= 0.1 && l <= 5)) return di('El tope va de 0,1 a 5 $.', true); if (!(t >= 1 && t <= 90)) return di('Los días van de 1 a 90.', true);
    const f = new Date(Date.now() + t * 864e5).toISOString().replace(/\.\d+Z/, 'Z'), M = nInv(), T = []; let err = null;
    for (let i = 1; i <= n && !err; i++) { di(n > 1 ? `Creando ${i} de ${n}…` : 'Creando…'); try { const d = await pide('/keys', {k: ls(K.gestion), met: 'POST', cuerpo: {name: `${PRE}${q}${n > 1 ? ` ${i}` : ''}`, limit: l, expires_at: f, include_byok_in_limit: true}}), x = d.data || {};
      if (!deOR(d.key) || x.limit !== l) { if (x.hash) await pide(`/keys/${x.hash}`, {k: ls(K.gestion), met: 'DELETE'}); throw new Error('OpenRouter no ha puesto el tope, y la he borrado.'); }
      M[x.hash] = d.key; localStorage.setItem(K.inv, JSON.stringify(M)); T.push(texto(d.key, l, f)); } catch (e) { err = e; } }
    await refInv(err ? `${T.length} de ${n} creadas. ${err.message}` : n > 1 ? `${n} creadas. Manda una a cada uno con «Enviar».` : ''); mal = !!err; if (err) di(dichoTxt, true); else if (n === 1) await manda(T[0]);
  },
  async manda(b) { const x = lista.find(y => y.hash === b.dataset.h); await manda(texto(nInv()[x.hash], x.limit_remaining, x.expires_at)); },
  async anula(b) { const x = lista.find(y => y.hash === b.dataset.h); if (!confirm(`¿Anular la invitación de ${String(x.name).slice(PRE.length)}? Deja de funcionar ahora mismo.`)) return; await pide(`/keys/${x.hash}`, {k: ls(K.gestion), met: 'PATCH', cuerpo: {disabled: true}}); await refInv('Anulada.'); },
  async recarga() { await refInv('Actualizado.'); },
  async singestion() { localStorage.removeItem(K.gestion); lista = null; dichoTxt = ''; pintaInv(); },
};
function invitaciones() { if (!dlg) monta(); dichoTxt = ''; mal = false; dlg.innerHTML = ''; if (!dlg.open) dlg.showModal(); pintaInv(); if (ls(K.gestion)) refInv().catch(e => di(e.message, true)); }

// ---------- lo que llega en la dirección ----------
function porEnlace() {
  const k = /^#invita=/i.test(location.hash) ? deTexto(decodeURIComponent(location.hash)) : ''; if (/^#invita=/i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  // la invitación entra sola: un toque al enlace y ya está. Solo se pregunta si ya hay una cuenta propia puesta (la invitación la sustituiría)
  if (k) { if (k === clave()) return () => CV().toast('Esta invitación ya la tienes puesta. Toca el botón morado y habla con Maverick.', 7000, {ia: 'Maverick'}); pendiente = k; return tipo() && tipo() !== 'invita' ? () => abre() : () => aceptaSola(k); }
  const q = new URLSearchParams(location.search), cod = q.get('code'), p = lee(K.pkce);
  if (cod && p?.estado && q.get('state') === p.estado) { history.replaceState(null, '', location.pathname); return () => { abre0(); canjea(cod); }; }
  return null;
}
const abre0 = () => { if (!dlg) monta(); dlg.innerHTML = ''; if (!dlg.open) dlg.showModal(); pinta(); };
{ const f = porEnlace(); if (f) addEventListener('load', () => setTimeout(f, 900)); addEventListener('hashchange', () => porEnlace()?.()); }
// al arrancar, cuánto queda (la invitación puede haber caducado, o quien invita haberla ampliado)
addEventListener('load', () => setTimeout(() => { if (tipo() === 'invita' && !pendiente) refresca().catch(e => { if (e.estado === 401) guarda({...(saldo || {}), fin: true, t: Date.now()}); else log(`invitación: ${e.message}`, 1); }); }, 4000));
window.Conexion = {abre, vale, PUNTO, get estado() { return estado(); }, invitaciones, get tipo() { return tipo(); }, get esOR() { return deOR(clave()); }, get agotada() { return agotada(); }, get saldo() { return saldo; }, gastado, fallo, errorTxt, usd, barra, base: `${OR}/api`};
}
