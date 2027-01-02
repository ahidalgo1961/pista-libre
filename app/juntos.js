{
// Volar juntos: cada aplicación se conecta directamente con las demás (WebRTC), sin servidor nuestro. Uno crea la sala e invita; los demás entran con
// un código que se mandan (por WhatsApp, por ejemplo) y devuelven el suyo. El que invita reparte a todos las posiciones y las llamadas de radio.
// Para saber su propia dirección en internet, cada equipo pregunta a un servicio público (STUN); los datos del vuelo no pasan por él.
const CV = () => window.CV, esc = t => CV().esc(String(t ?? ''));
const STUN = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']}], MAX = 8;
const yo = 'p' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36)).join('');
const hay = () => typeof RTCPeerConnection === 'function';
let papel = null, pares = [], gente = new Map(), espera = null, dlg = null, codigo = '', nota = '';     // papel: 'casa' (invita) o 'visita'

// ---------- el código: lo justo del SDP (claves, huella y direcciones), en texto corto ----------
const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), d64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
function comprime(sdp, tipo) {
  const v = r => (sdp.match(r) || [])[1], c = [...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ (host|srflx)/gim)].map(m => [m[4] === 'host' ? 'h' : 's', m[2], m[3], m[1]].join(',')).slice(0, 8);
  if (!c.length) throw new Error('sin direcciones');
  return `PL${tipo}.${b64([v(/a=ice-ufrag:(\S+)/), v(/a=ice-pwd:(\S+)/), v(/a=fingerprint:sha-256 (\S+)/i).replace(/:/g, ''), ...c].join('|'))}.`;
}
function expande(cod, tipo) {
  const m = String(cod).match(new RegExp(`PL${tipo}\\.([A-Za-z0-9_-]{60,1600})(?:\\.|\\s|$)`)); if (!m) return null;
  let f; try { f = d64(m[1]).split('|'); } catch { return null; } /* (código mal copiado: no vale, como los demás return null) */
  const [u, w, h, ...c] = f; if (!/^[\w+/]{4,256}$/.test(u) || !/^[\w+/]{22,256}$/.test(w) || !/^[0-9A-F]{64}$/i.test(h)) return null;
  const cs = c.map(x => x.split(',')).filter(x => /^[hs]$/.test(x[0]) && /^[\w.:-]{3,64}$/.test(x[1]) && +x[2] > 0 && +x[2] < 65536 && /^\d+$/.test(x[3])).slice(0, 8);
  return ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${u}`, `a=ice-pwd:${w}`,
    `a=fingerprint:sha-256 ${h.toUpperCase().match(/../g).join(':')}`, `a=setup:${tipo === 'I' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:65536',
    ...cs.map((x, i) => `a=candidate:${i + 1} 1 udp ${x[3]} ${x[1]} ${x[2]} typ ${x[0] === 'h' ? 'host' : 'srflx raddr 0.0.0.0 rport 0'}`), 'a=end-of-candidates', ''].join('\r\n');
}
const listoIce = pc => new Promise(r => { const f = () => { if (pc.iceGatheringState === 'complete') r(); }; pc.addEventListener('icegatheringstatechange', f); f(); setTimeout(r, 5000); });

// ---------- conectar ----------
// Al pasar a WhatsApp para mandar el código, Android duerme la app: mientras, no contesta a nadie. Por eso ninguno de los dos se rinde: se sigue
// llamando a la puerta del otro cada pocos segundos, y en cuanto despierta conectan. También después, si uno se va un rato y vuelve
function insiste(P, sdp) {
  P.cs = sdp.split('\r\n').filter(l => l.startsWith('a=candidate:')).map(l => l.slice(2)); clearInterval(P.rep);
  P.rep = setInterval(() => { if (P.muerto) return clearInterval(P.rep); if (P.pc.connectionState === 'connected') return; for (const candidate of P.cs) P.pc.addIceCandidate({candidate, sdpMid: '0', sdpMLineIndex: 0}).catch(() => {}) /* (candidato repetido o caducado: se reintenta a los 4 s) */; }, 4000);
}
function nuevoPar() {
  const pc = new RTCPeerConnection({iceServers: STUN}), P = {pc, ch: null, vivo: false, ids: new Set(), t: Date.now()};
  P.ch = pc.createDataChannel('vuelo', {negotiated: true, id: 0, ordered: true});
  P.ch.onopen = () => { P.vivo = true; P.t = Date.now(); if (espera === P) espera = null; if (!pares.includes(P)) pares.push(P); codigo = ''; nota = ''; CV().toast('🤝 Conectados: ya os veis.', 4000); envia(); pinta(); };
  P.ch.onmessage = e => { P.t = Date.now(); recibe(P, e.data); };
  P.ch.onclose = () => cae(P);
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'closed') cae(P); };
  return P;
}
function cae(P) {
  if (P.muerto) return; P.muerto = true; clearInterval(P.rep); const n = [...P.ids].map(i => gente.get(i)?.cs).filter(Boolean); pares = pares.filter(x => x !== P); for (const i of P.ids) gente.delete(i);
  try { P.pc.close(); } catch { /* */ } if (P.vivo) CV().toast(`🤝 Se ha ido ${n.join(', ') || 'un compañero'}.`, 4000); if (!pares.length && papel === 'visita') papel = null; vuelca(); pinta();
}
async function invita() {
  if (pares.length >= MAX) return; papel = 'casa'; if (espera) { clearInterval(espera.rep); try { espera.pc.close(); } catch { /* */ } }
  const P = espera = nuevoPar(); codigo = ''; nota = 'Preparando la invitación…'; pinta();
  try { await P.pc.setLocalDescription(await P.pc.createOffer()); await listoIce(P.pc); if (espera !== P) return; codigo = comprime(P.pc.localDescription.sdp, 'I'); nota = ''; } catch { nota = 'No se ha podido preparar: ¿hay conexión?'; }
  pinta();
}
async function acepta(txt) {                                     // el que invita, con la respuesta del otro
  const sdp = expande(txt, 'R'); if (!sdp || !espera) { nota = /PLI\./.test(txt) ? 'Eso es una invitación, no una respuesta: pega lo que te ha devuelto tu compañero.' : 'Ese código no está completo. Cópialo entero.'; return pinta(); }
  // otra vez la misma respuesta: ya está puesta y se sigue llamando. Una distinta (el otro ha vuelto a pegar la invitación) no vale con esta
  if (espera.puesta) { nota = espera.puesta === sdp ? 'Esa respuesta ya está puesta: no hace falta repetirla. Sigo llamando… Abre Pista Libre en el otro aparato y déjala en pantalla.' : 'Tu compañero ha hecho una respuesta nueva, y esta invitación ya tenía otra. Cancela, invítale de nuevo y que use solo la última.'; return pinta(); }
  try { await espera.pc.setRemoteDescription({type: 'answer', sdp}); espera.puesta = sdp; nota = 'Conectando…'; insiste(espera, sdp); vigila(espera); } catch { nota = 'Esa respuesta es de otra invitación. Cancela, invítale de nuevo y que use solo la última.'; } pinta();
}
async function entra(txt) {                                      // el invitado, con la invitación
  const sdp = expande(txt, 'I'); if (!sdp) { nota = /PLR\./.test(txt) ? 'Eso es una respuesta, no una invitación.' : 'Ese código no está completo. Cópialo entero.'; return pinta(); }
  if (espera) try { espera.pc.close(); } catch { /* */ }
  papel = 'visita'; const P = espera = nuevoPar(); nota = 'Preparando tu respuesta…'; codigo = ''; pinta();
  try {
    await P.pc.setRemoteDescription({type: 'offer', sdp}); await P.pc.setLocalDescription(await P.pc.createAnswer()); await listoIce(P.pc); if (espera !== P) return;
    codigo = comprime(P.pc.localDescription.sdp, 'R'); nota = '';
    insiste(P, sdp);
  } catch { nota = 'No se ha podido usar esa invitación. Pide otra.'; }
  pinta();
}
function vigila(P) {
  const dice = (t, s) => setTimeout(() => { if (!P.vivo && !P.muerto && espera === P) { nota = t; pinta(); } }, s * 1000);
  dice('Sigo llamando… Abre Pista Libre en el otro aparato y déjala en pantalla: si está en segundo plano (por ejemplo, en WhatsApp), Android la duerme y no contesta. Al volver a ella conectáis solos.', 7);
  dice('Sigo llamando. Con las dos apps en pantalla ya tendría que haber conectado. Mira que ninguno esté en una wifi de invitados ni con una VPN puesta; con datos móviles a veces no se puede. Si no, cancela y que invite el otro.', 90);
}
function sal() { for (const P of [...pares, espera].filter(Boolean)) { P.vivo = false; P.muerto = true; clearInterval(P.rep); try { P.pc.close(); } catch { /* */ } } pares = []; espera = null; papel = null; codigo = nota = ''; gente.clear(); vuelca(); pinta(); }

// ---------- lo que se manda y lo que llega ----------
const num = (x, a, b, d = 0) => { x = +x; return Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d; }, txt = (x, n) => String(x ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
function mio() {
  const s = CV().vueloEstado?.(); if (!s || s.lat == null) return null; const A = CV().aeronaves;
  return {k: 'p', id: yo, cs: A?.matricula?.() || CV().radio?.miIndicativo?.() || 'EC-ABC', av: A?.actual.corto || '', lat: +s.lat.toFixed(5), lon: +s.lon.toFixed(5), ft: Math.round(s.alt || 0), trk: Math.round(s.trk ?? s.hdg ?? 0), gs: Math.round(s.gs || 0), vs: Math.round(s.vs || 0), su: s.suelo ? 1 : 0, sim: s.real ? 0 : 1};
}
const manda = (o, menos) => { const t = JSON.stringify(o); for (const P of pares) if (P !== menos && P.ch.readyState === 'open' && P.ch.bufferedAmount < 65536) try { P.ch.send(t); } catch { /* */ } };
function envia() { const m = mio(); if (m && pares.length) manda(m); else if (pares.length) manda({k: 'v', id: yo}); }
function recibe(P, d) {
  if (typeof d !== 'string' || d.length > 2000) return; const h = Date.now(); if (h - (P.t0 || 0) > 1000) { P.t0 = h; P.n = 0; } if (++P.n > 60) return;     // (más de 60 mensajes por segundo no son de esta app)
  let o; try { o = JSON.parse(d); } catch { return; } /* (mensaje que no es de esta app: se ignora) */ const id = txt(o?.id, 24); if (!/^p\w{4,}$/.test(id) || id === yo) return;
  if (o.k === 'p') {
    const lat = num(o.lat, -90, 90, NaN), lon = num(o.lon, -180, 180, NaN); if (!Number.isFinite(lat + lon)) return; if (!gente.has(id) && gente.size >= MAX * 2) return;
    const g = {id, cs: txt(o.cs, 10) || '¿?', av: txt(o.av, 16), lat, lon, ft: num(o.ft, -1500, 60000), trk: num(o.trk, 0, 360), gs: num(o.gs, 0, 700), vs: num(o.vs, -9000, 9000), su: !!o.su, sim: !!o.sim, t: h}; gente.set(id, g); P.ids.add(id);
    if (papel === 'casa') manda({k: 'p', ...g, su: g.su ? 1 : 0, sim: g.sim ? 1 : 0, t: undefined}, P); vuelca();
  } else if (o.k === 'r') {
    const m = {k: 'r', id, cs: txt(o.cs, 10), ver: txt(o.ver, 220), voz: txt(o.voz, 400)}; if (!m.ver) return; CV().radio?.anota?.('otro', m.ver, m.cs); CV().voz?.di(m.voz || m.ver, {tipo: 'piloto', quien: m.cs, ver: m.ver}); if (papel === 'casa') manda(m, P);
  }
}
// como tráfico: mapa, planta, perfil, vista 3D y avisos
const lista = () => [...gente.values()].map(g => { const dt = g.su ? 0 : Math.min(4, (Date.now() - g.t) / 1000), d = g.gs * dt / 3600 / 60, r = g.trk * Math.PI / 180;
  return {id: 'j' + g.id, lat: g.lat + d * Math.cos(r), lon: g.lon + d * Math.sin(r) / Math.cos(g.lat * Math.PI / 180), cs: g.cs, reg: g.cs, tipo: g.av, desc: `${g.av} · vuela contigo${g.sim ? ' (simulador)' : ''}`, ft: g.ft, fg: g.ft, tierra: g.su, kt: g.gs, trk: g.trk, vs: g.vs, sq: '', cat: 'ga', emerg: false, src: 'Volar juntos', sim: true, junto: true, t: g.t}; });
function vuelca() { CV().trafico?.juntos?.(); }
setInterval(() => {
  const h = Date.now(); for (const [i, g] of gente) if (h - g.t > 12000) { gente.delete(i); }
  for (const P of pares) if (h - P.t > 300000) cae(P);
  if (pares.length) { envia(); vuelca(); if (dlg?.open) pintaGente(); }
  for (const b of document.querySelectorAll('[data-w="juntos"]')) { const t = gente.size ? `🤝 Juntos · ${gente.size}` : '🤝 Juntos'; if (b.textContent !== t) { b.textContent = t; b.setAttribute('aria-pressed', String(!!pares.length)); } }
}, 500);

// ---------- la ventana ----------
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'expdlg jundlg'}); document.body.append(dlg);
    dlg.addEventListener('click', async e => {
      const k = e.target.closest('[data-j]')?.dataset.j; if (e.target === dlg || k === 'x') return dlg.close(); if (!k) return; const caja = dlg.querySelector('.jin')?.value || '';
      if (k === 'invita') invita(); else if (k === 'tengo') { papel = 'visita'; codigo = nota = ''; pinta(); } else if (k === 'entra') entra(caja); else if (k === 'acepta') acepta(caja); else if (k === 'sal') sal(); else if (k === 'atras') { if (!pares.length) sal(); else { try { espera?.pc.close(); } catch { /* */ } espera = null; codigo = nota = ''; pinta(); } }
      else if (k === 'pega') { try { dlg.querySelector('.jin').value = await navigator.clipboard.readText(); } catch { CV().toast('Mantén pulsada la casilla y elige «Pegar».', 3000); } }
      else if (k === 'copia' || k === 'comparte') {
        const t = papel === 'casa' ? `Vuela conmigo en Pista Libre. Abre 🤝 Juntos → «Tengo una invitación» y pega este mensaje entero:\n\n${codigo}` : `Mi respuesta para volar juntos en Pista Libre. Pégala en «Su respuesta»:\n\n${codigo}`;
        if (k === 'comparte' && navigator.share) { try { await navigator.share({text: t}); } catch { /* cancelado */ } } else { try { await navigator.clipboard.writeText(t); CV().toast('Copiado. Mándaselo a tu compañero.', 3000); } catch { CV().pide({t: 'Copia el texto', v: t, d: 'No se ha podido copiar solo: selecciona el texto y cópialo.', largo: true, ver: true}); } }
      }
    });
  }
  pinta(); if (!dlg.open) dlg.showModal();
}
const btn = (k, t, c = '') => `<button type="button" class="btn small ${c}" data-j="${k}">${t}</button>`;
const caja = (r, k, b) => `<textarea class="jin" rows="3" placeholder="${r}" autocomplete="off" spellcheck="false"></textarea><div class="jb">${btn('pega', '📋 Pegar', 'ghost')}${btn(k, b)}</div>`;
const suyo = () => `<textarea class="jcod" rows="3" readonly>${esc(codigo)}</textarea><div class="jb">${btn('comparte', '📤 Enviar')}${btn('copia', 'Copiar', 'ghost')}</div>`;
function pintaGente() { const c = dlg?.querySelector('.jge'); if (!c) return; const s = CV().vueloEstado?.();
  const h = [...gente.values()].map(g => `<li><b>${esc(g.cs)}</b> ${esc(g.av)} · ${g.su ? 'en tierra' : `${Math.round(g.ft / 100) * 100} ft`}${s?.lat != null ? ` · a ${(CV().km(s, g) / 1.852).toFixed(1).replace('.', ',')} NM` : ''}${g.sim ? '' : ' · vuelo real'}</li>`).join('') || '<li>Conectados. Todavía no llega la posición de nadie: tiene que estar en el simulador o en modo vuelo, con la app en pantalla.</li>'; if (c._h !== h) c.innerHTML = c._h = h; }
function pinta() {
  if (!dlg) return; let h = '<h3>🤝 Volar juntos</h3>'; const n = nota ? `<p class="jn" role="status">${esc(nota)}</p>` : '', antes = dlg.querySelector('.jin')?.value || '';
  if (!hay()) h += '<p>Este navegador no permite conectar equipos entre sí.</p>';
  else if (pares.length && !espera) h += `<ul class="jge"></ul><div class="jb">${papel === 'casa' ? btn('invita', '+ Invitar a otro') : ''}${btn('sal', 'Desconectar', 'ghost')}</div><p class="hint">Se ven en el mapa, la planta, el perfil y la vista 3D, y se oyen sus llamadas. Volad todos a ×1, con la app en pantalla: si alguien sale de ella, desaparece hasta que vuelve.</p>`;
  else if (papel === 'casa') h += codigo ? `<p><b>1.</b> Mándale esta invitación:</p>${suyo()}<p><b>2.</b> Te devolverá su respuesta. Pégala aquí:</p>${caja('Su respuesta', 'acepta', 'Conectar')}${n}<p class="hint">Deja esta ventana abierta hasta conectar. Cada invitación vale para una persona.</p>${btn('atras', 'Cancelar', 'ghost')}` : n;
  else if (papel === 'visita') h += codigo ? `<p><b>2.</b> Devuélvele esta respuesta:</p>${suyo()}${n}<p class="hint"><b>En cuanto la mandes, vuelve aquí</b> y deja la app en pantalla: en segundo plano se duerme y no conecta. Cuando tu compañero la pegue, conectáis solos.</p>${btn('atras', 'Cancelar', 'ghost')}` : `<p><b>1.</b> Pega la invitación que te han mandado:</p>${caja('La invitación', 'entra', 'Seguir')}${n}${btn('atras', 'Atrás', 'ghost')}`;
  else h += `<p>Conecta tu app con la de otros y os veis volar. No hay servidor: los equipos se hablan entre sí.</p><div class="jb">${btn('invita', 'Invitar a alguien')}${btn('tengo', 'Tengo una invitación', 'ghost')}</div>${n}<p class="hint">Tus compañeros de sala reciben tu posición, tu matrícula y la dirección de internet de tu equipo. Compártelo solo con gente de confianza. <b>En vuelo real no sirve para separarse de otros aviones.</b></p>`;
  dlg.innerHTML = h + `<p style="text-align:right">${btn('x', 'Cerrar', 'ghost')}</p>`; const c = dlg.querySelector('.jin'); if (c && antes && nota) c.value = antes; pintaGente();
}
CV().juntos = {abre, sal, lista, invita, entra, acepta, get codigo() { return codigo; }, get nota() { return nota; }, get n() { return gente.size; }, get conectados() { return pares.length; },
  radio(cs, ver, voz) { if (pares.length) manda({k: 'r', id: yo, cs, ver, voz}); }};
}
