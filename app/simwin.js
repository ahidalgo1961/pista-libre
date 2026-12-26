{
// Ventana única del simulador. Junta en una sola ventana lo que antes iba suelto:
// - cabecera: los datos del momento (velocidad, rumbo, altitud), pausa, Escenario, pantalla completa, minimizar y ✕;
// - fila rápida: qué se ve (vista 3D con relojes, solo 3D, solo relojes o nada), velocidad, altitud y rumbo con − / +,
//   piloto automático y satélite;
// - cabina: la vista 3D (vista.js) y/o los relojes (relojes.js), que se meten dentro de esta ventana;
// - Escenario: una hoja que tapa la cabina mientras preparas la situación (lo que se queda fijo, en ajustes.js): los controles del simulador (los de gps.js: hora,
//   viento, turbulencia, ritmo, velocidad de la simulación, salir…) y los de los relojes (altímetro, instructor,
//   velocidades del avión).
const CV = () => window.CV;
const GMKEY = 'pistalibre-simwin-grande-movil';   // el teléfono apaisado, a pantalla completa salvo que la quites
const VKEY = 'pistalibre-simwin-ver', MKEY = 'pistalibre-simwin-min', GKEY = 'pistalibre-simwin-grande';
const VER = [['3dr', '🏔🗺', 'Visión sintética (vista 3D con los instrumentos y la navegación encima) y, al lado, el mapa en planta y el perfil'], ['3d', '🏔', 'Solo la visión sintética (vista 3D con los instrumentos y la navegación encima)'], ['rel', '⏲', 'Solo los relojes'], ['no', '🧭', 'Solo la navegación (sin vista 3D ni relojes)']];
// tamaños de la vista 3D y de la planta: tres preajustes (vista grande, equilibrado, mapa grande) y, además, el separador
// que se arrastra entre las dos y el tirador de abajo (el alto). Se guardan por tipo de aparato y orientación: el
// teléfono apaisado, el teléfono vertical y el ordenador tienen cada uno los suyos
const TAM = [['vista', '◧', 'Vista grande: la visión sintética ocupa casi todo y la planta va estrecha (sin el perfil)'], ['equi', '◫', 'Equilibrado: la vista 3D y, al lado, la planta y el perfil'], ['mapa', '◨', 'Mapa grande: la planta tan ancha como la vista']];
const COL = {vista: 22, equi: 32, mapa: 50}, FIL = {vista: 64, equi: 52, mapa: 38};   // ancho de la planta (%); en vertical, alto de la vista (%)
const compacto = () => matchMedia('(max-height: 500px)').matches;   // teléfono apaisado (o ventana muy baja)
const tamKey = () => `pistalibre-simwin-tam-${matchMedia('(pointer: coarse)').matches ? 't' : 'p'}${innerWidth >= innerHeight ? 'h' : 'v'}`;
const tamLee = () => { try { const t = JSON.parse(localStorage.getItem(tamKey()) || 'null'); if (t && COL[t.p]) return t; } catch { /* nada */ } return {p: compacto() ? 'vista' : 'equi'}; };
const ver = () => { const v = localStorage.getItem(VKEY); return VER.some(x => x[0] === v) ? v : '3dr'; };
const p3 = n => String(Math.round((n % 360 + 360) % 360) || 360).padStart(3, '0');
let el = null, sb = null, ajAbierto = false;

function crea() {
  el = document.createElement('div');
  el.className = 'tpanel simwin';
  // cada valor elegido es una ficha como los recuadros del PFD (fondo negro y el azul de los bugs), con el + encima del −
  const paso = (r, k, d, t) => `<i>${r}</i><b class="q-${k}">–</b><button type="button" class="mas" data-q="${k}:${d}" aria-label="${t} más">+</button><button type="button" class="menos" data-q="${k}:-${d}" aria-label="${t} menos">−</button><em class="a-${k}" hidden title="Lo que se está siguiendo en este momento"></em>`;
  el.innerHTML = `<div class="thead"><b class="ttl">🕹 Simulador</b><span class="ver" title="Versión de Pista Libre">v${CV().verTxt || ''}</span><span class="rsim">entrenamiento</span><span class="solhora" hidden></span><span class="swsum"></span>
      <button type="button" class="swb" data-w="pausa" title="Pausa">⏸</button>
      <button type="button" class="swb" data-w="aj" aria-pressed="false" title="Escenario: hora, viento, nubes, turbulencia, tráfico, buitres y combustible">🌤<span class="bt"> Escenario</span></button>
      <button type="button" class="swb" data-w="grande" aria-pressed="false" title="Pantalla completa">⛶</button>
      <button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en ☰ Menú → Ventanas; el simulador sigue)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody">
      <div class="swbar">
        <span class="swver" role="group" aria-label="Qué se ve en la cabina">${VER.map(([k, i, t]) => `<button type="button" data-v="${k}" title="${t}" aria-label="${t}">${i}</button>`).join('')}</span>
        <span class="swq" title="Velocidad">${paso('VEL', 'gs', 1, 'Velocidad')}</span>
        <span class="swq" title="Altitud (ft)">${paso('ALT', 'altSel', 10, 'Altitud')}</span>
        <button type="button" class="swr" data-w="altruta" hidden title="La altitud de la ruta en este tramo no es la de tu bug (manda el bug). Toca para volver a la de la ruta"><i>↩ RUTA</i><b class="q-ruta">–</b></button>
        <span class="swq" title="Régimen vertical para ir a la altitud elegida (ft/min)">${paso('VS', 'vsSel', 10, 'Régimen vertical')}</span>
        <span class="swq" title="Rumbo (°)">${paso('RUMBO', 'sel', 1, 'Rumbo')}</span>
        <span class="swver swtam" role="group" aria-label="Tamaños: vista 3D y planta">${TAM.map(([k, i, t]) => `<button type="button" data-t="${k}" title="${t}" aria-label="${t}">${i}</button>`).join('')}</span>
        <span class="swver swinst" role="group" aria-label="Tipo de instrumentos"><button type="button" data-m="digital" title="Pantalla digital (PFD)">🖥</button><button type="button" data-m="clasico" title="Los seis relojes clásicos">🕰</button></span>
        <label class="swx" title="Acelerar el tiempo del simulador: todo pasa 2, 5, 10, 20 o 50 veces más rápido"><span aria-hidden="true">⏩</span><select aria-label="Velocidad del tiempo del simulador">${(CV().simX?.XS || [1]).map(x => `<option value="${x}">×${x}</option>`).join('')}</select></label>
        <button type="button" class="swb swdesp" data-w="despega" hidden title="Despegar otra vez: desde la cabecera de la pista en uso (con 🕹 abierto, lo despegas tú)">🛫 Despegar</button>
        ${CV().rutaSim?.HTML || ''}
        <button type="button" class="swb" data-w="alt" title="Los campos más cercanos, con su viento y la pista en uso, y «directo a» cualquiera de ellos">🛬<span class="bt"> Alternativos</span></button>
        <button type="button" class="swb swtyd" data-w="tyd" aria-pressed="false" title="Tomas y despegues en el campo más cercano, en bucle, para escuela. Otra pulsación: la siguiente toma es la última">🔁<span class="bt"> Tomas y despegues</span><b class="tydn"></b></button>
        <button type="button" class="swb" data-w="ap" aria-pressed="false" title="Auto-Pilot: conectarlo o desconectarlo, con los modos que tenga puestos">AP</button>
        <span class="swpal" hidden role="img" aria-label="Lo que se está haciendo con los mandos" title="Lo que se está haciendo con los mandos: palanca, gases y flaps (solo se mira; para pilotar tú, 🕹)">
          <svg viewBox="0 0 116 38"><rect x="1" y="1" width="36" height="36" rx="6" class="plc"/><path d="M19 5V33M5 19H33" class="pll"/><g class="plp"><circle cx="19" cy="19" r="5.5"/></g>
            <rect x="46" y="3" width="9" height="32" rx="3" class="plc"/><rect x="47.5" y="4.5" width="6" height="29" rx="2" class="plg"/><rect x="43" y="-2" width="15" height="5" rx="2" class="plm"/><text x="60" y="13" class="plt">GAS</text><text x="60" y="27" class="plv plgv">0 %</text>
            <text x="92" y="13" class="plt">FLAP</text><text x="98" y="27" class="plv plf">0</text></svg></span>
        <button type="button" class="swb" data-w="mando" aria-pressed="false" title="Mando manual: pilota tú (ratón, flechas del teclado o, en el teléfono, inclinándolo). Abre la ventana de los mandos">🕹</button>
        <button type="button" class="swb" data-w="radio" aria-pressed="false" title="Hablar por la radio: te contesta el controlador o, en un campo sin torre, los otros pilotos (con IA)">🎙<span class="bt"> Radio</span></button>
        <button type="button" class="swb" data-w="angel" aria-pressed="false" title="Hablar con el ángel de la guarda">👼<span class="bt"> Ángel</span></button>
        <button type="button" class="swb swia" data-w="ia" aria-pressed="true" title="Apagar o encender la IA (el ángel y la radio). Apagada, no gasta tokens">IA</button>
        <button type="button" class="swb" data-w="oir" aria-pressed="true" title="Qué se oye: otros aviones, controlador, tus llamadas, navegación y ángel">🔊 Radios</button>
        <button type="button" class="swb" data-w="listas" title="Listas de chequeo: elegir cuáles salen en cada fase, o hacer una ahora">✅ Listas</button>
        <button type="button" class="swb" data-w="juntos" aria-pressed="false" title="Volar juntos: conecta con la app de otros y os veis volar, sin servidor">🤝 Juntos</button>
        <button type="button" class="swb" data-w="motor" aria-pressed="false" title="Sonido del motor (volumen y tono, en Ajustes)">🔇</button>
        <button type="button" class="swb" data-w="esp" aria-pressed="true" title="Espacios aéreos en la vista 3D: muros con su suelo y su techo">🧊</button>
        <button type="button" class="swb" data-w="sat" aria-pressed="true" title="Suelo de la vista 3D: ortofoto (satélite) o mapa">🛰</button>
      </div>
      <div class="swaj" hidden>
        <div class="swajh"><b>Escenario</b><button type="button" class="swb v2x" data-w="aj" title="Cerrar el escenario" aria-label="Cerrar el escenario">✕</button></div>
        <div class="swajs"></div>
        <details class="swajr"><summary>Altímetro: QNH y lo del instructor</summary></details>
      </div>
      <div class="swcab"></div>
      <div class="swnav"></div>
    </div>`;
  CV().map.getContainer().append(el);
  CV().movible(el, '.thead');
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  setTimeout(() => CV().motor?.marca(), 0);
  const min = el.querySelector('.tmin');
  el._setMin = m => {
    // minimizar quita la pantalla completa (si no, se seguía viendo la vista 3D sin instrumentos, planta ni perfil)
    if (m && el.classList.contains('full')) grande(false);
    el.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', String(!m));
    localStorage.setItem(MKEY, m ? '1' : '');
    // la vista 3D deja de pintarse mientras no se ve (y los relojes vuelven a su sitio)
    const v = CV().vista?.el; if (v && v.classList.contains('min') !== m) v.querySelector('.tmin')?.click();
    coloca(); if (!m) CV().vista?.ajusta();
  };
  min.onclick = () => el._setMin(!el.classList.contains('min'));
  // + y − de los bugs: un toque, un paso fino (1 kt, 10 ft, 10 ft/min, 1°); mantenido, sigue y va acelerando
  let bt = null; const suelta = () => { clearTimeout(bt); bt = null; };
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-q]'); if (!b || e.button > 0) return;
    e.stopPropagation(); suelta(); b.setPointerCapture?.(e.pointerId); bug(b, 1);
    const t0 = Date.now(), sigue = () => { if (!b.isConnected) return suelta(); const t = Date.now() - t0; bug(b, t < 1500 ? 1 : t < 3500 ? 5 : 10); bt = setTimeout(sigue, 120); };
    bt = setTimeout(sigue, 450);
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, suelta);
  el.querySelector('.swx select').addEventListener('change', e => { CV().simX?.pon(+e.target.value); e.target.blur(); });
  el.addEventListener('contextmenu', e => { if (e.target.closest('[data-q]')) e.preventDefault(); });
  el.addEventListener('click', e => {
    // compacta (teléfono apaisado): VEL, ALT, VS y RUMBO solo con su valor; al tocarlo salen su − y su +
    const q = e.target.closest('.swq');
    if (q && !e.target.closest('button') && matchMedia('(max-height: 500px), (max-width: 700px)').matches) { const ab = !q.classList.contains('abierto'); for (const o of el.querySelectorAll('.swq.abierto')) o.classList.remove('abierto'); q.classList.toggle('abierto', ab); return; }
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    if (b.dataset.v) { ponVer(b.dataset.v); setTimeout(sitioMando, 150); return; }
    if (b.dataset.m) { CV().relojes?.modo(b.dataset.m); setTimeout(sitioMando, 150); return; }
    if (b.dataset.q) { if (e.detail === 0) bug(b, 1); return; }   // (con el ratón o el dedo, en pointerdown; aquí, con el teclado)
    if (b.dataset.t) return ponTam({p: b.dataset.t});
    const w = b.dataset.w; if (!w) return;
    if (w === 'aj') return ajustes(!ajAbierto);
    if (w === 'pausa') return manda('pausa');
    if (w === 'juntos') return CV().juntos?.abre();
    if (w === 'listas') return CV().listas?.abre();
    if (w === 'oir') return CV().voz?.ajustes();
    if (w === 'ia') return CV().angel?.alternaIA?.();
    if (w === 'alt') return CV().alternos?.abrir();
    if (w === 'ruta') return CV().rutaSim?.pulsa();
    if (w === 'rutamenu') return CV().rutaSim?.abre();
    if (w === 'tyd') return CV().simTyd?.();
    if (w === 'ap') { if (mandoOn && CV().simTomas?.()) return mando(false); return manda('ap'); }
    if (w === 'altruta') return CV().simAltRuta?.();
    if (w === 'despega') return CV().simDespega?.();
    if (w === 'motor') return CV().motor?.alterna();
    if (w === 'radio') return CV().radioIA?.hablaCabina();
    if (w === 'angel') return CV().angel?.habla();
    if (w === 'mando') return mando(!mandoOn || mWin.classList.contains('oculto'));   // (con los mandos ocultos, los vuelve a enseñar)
    if (w === 'esp') { const v = CV().espacios3d?.alterna(); b.setAttribute('aria-pressed', String(!!v)); CV().toast(v ? 'Espacios aéreos a la vista en 3D.' : 'Espacios aéreos quitados de la vista 3D.', 2500); return; }
    if (w === 'sat') { b.setAttribute('aria-pressed', String(CV().vista?.satelite?.())); return; }
    // en el navegador, ⛶ usa además todo el monitor; al salir (o con Esc), se deja como estaba
    if (w === 'grande') { const v = !el.classList.contains('full'); if (v && !CV().enPantalla?.()) { fsMia = true; CV().pantalla?.(true); } else if (!v && fsMia) { fsMia = false; CV().pantalla?.(false); } return grande(v); }
  });
}
// ---------- mando manual (🕹) ----------
// Sin piloto automático, el avión mantiene el rumbo, la altitud y la velocidad de la fila rápida. Con el mando lo pilotas
// tú: la bola a izquierda o derecha alabea (hasta 30°) y vira; arriba pica (baja), abajo encabrita (sube), hasta
// ±1500 ft/min. Al soltarla vuelve al centro y el avión se nivela con el rumbo y la altitud que lleve. En el PC, también
// con las flechas del teclado; en el teléfono, «📱 Inclinar» lo maneja inclinando el teléfono (el centro es la posición
// en que lo tengas al pulsarlo).
let mandoOn = false, mEl = null, mx = 0, my = 0, incl = null;
const teclas = {};
const lim = v => Math.max(-1, Math.min(1, v));
let R = 36;   // recorrido de la bola (px): un tercio del mando (más pequeño en el teléfono apaisado)
const IKEY = 'pistalibre-mando-inv';   // invertir izquierda y derecha al inclinar
const inclinaOk = () => ('DeviceMotionEvent' in window) && matchMedia('(pointer: coarse)').matches;
// los mandos van en su propia ventana («🕹 Mandos»): se mueve, cambia de tamaño desde las esquinas, se minimiza y se oculta
// como las demás (app.js). Los controles crecen o encogen con ella: todas sus medidas dependen de --u (1 px a tamaño normal)
let mWin = null;
function creaVentanaMando() {
  mWin = document.createElement('div');
  mWin.className = 'tpanel mandowin'; mWin.hidden = true;
  mWin.innerHTML = `<div class="thead"><b class="ttl">🕹 Mandos</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar los mandos" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Ocultar los mandos (vuelven con el botón «Mandos» de abajo; sigues pilotando con el teclado)" aria-label="Ocultar los mandos">✕</button></div><div class="tbody"></div>`;
  CV().map.getContainer().append(mWin);
  creaMando(); mWin.querySelector('.tbody').append(mEl);
  CV().movible(mWin, '.thead');
  const min = mWin.querySelector('.tmin');
  min.onclick = () => {
    const m = mWin.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar';
    min.textContent = m ? '▴' : '▾'; min.title = t; min.setAttribute('aria-label', t + ' los mandos'); min.setAttribute('aria-expanded', String(!m));
    sitioMando(); escalaMando();
  };
  new ResizeObserver(escalaMando).observe(mWin);
  new MutationObserver(() => document.dispatchEvent(new Event('mandos'))).observe(mWin, {attributes: true, attributeFilter: ['class', 'hidden']});      // (la barra de abajo enseña un botón para recuperarlos)
}
// con un tamaño puesto a mano, los controles ocupan todo lo que quepa sin deformarse
function escalaMando() {
  if (!mWin || mWin.hidden || mWin.classList.contains('min')) return;
  if (!mWin.classList.contains('redim')) mEl.style.removeProperty('--u');
  else {
    const b = mWin.querySelector('.tbody');
    mEl.style.setProperty('--u', '1px');
    const u = Math.min(b.clientWidth / mEl.offsetWidth, b.clientHeight / mEl.offsetHeight);
    mEl.style.setProperty('--u', Math.max(0.3, u * 0.99).toFixed(3) + 'px');
  }
  pintaBola();
}
// dónde sale: a pantalla completa, abajo a la derecha de la vista (junto a la cinta de altitud); si no, en la esquina de
// abajo a la derecha del mapa y, en el móvil, encima de la ventana del simulador. Si la has movido, se queda donde esté
function sitioMando() {
  if (!mWin || mWin.hidden || mWin.classList.contains('oculto')) return;
  const full = el.classList.contains('full') && !el.hidden && !el.classList.contains('oculto'), movida = !!mWin.dataset.mov;
  const r0 = mWin.getBoundingClientRect(), cambia = mWin.classList.contains('sobre') !== full;
  mWin.classList.toggle('sobre', full);   // a pantalla completa va fija y por encima, y se mueve por toda la pantalla
  const m = full ? {left: 0, top: 0, right: innerWidth, bottom: innerHeight} : CV().map.getContainer().getBoundingClientRect();
  if (!movida) {
    let r = 10, b = 18;
    if (full) {
      const box = CV().vista?.on && CV().vista.el?.querySelector('.svbox'), q = box?.getBoundingClientRect();
      if (q?.height) { const v = k => parseFloat(box.style.getPropertyValue(k)) || 0; r = innerWidth - q.right + 88 * (v('--pu') || 1) + 4; b = innerHeight - q.bottom + v('--pb') + 58 * (v('--pu') || 1);
        const cl = !CV().relojes?.digital && box.querySelector('.svover')?.getBoundingClientRect();   // con los seis relojes, por encima de ellos
        if (cl?.height) { r = innerWidth - q.right + 10; b = innerHeight - cl.top + 8; } }
    } else if (movil() && !el.hidden && !el.classList.contains('oculto')) { const s = el.getBoundingClientRect(); r = 6; b = m.bottom - s.top + 8; }
    if (full && innerWidth < 700 && innerHeight > innerWidth) { const q = CV().vista?.on && CV().vista.el?.querySelector('.svbox')?.getBoundingClientRect(); if (q?.height && q.bottom < innerHeight * 0.6) { r = 10; b = innerHeight - q.bottom - 6 - r0.height; } }       // (en vertical, debajo del horizonte: hay que verlo para volar, y más con las barras del FD)
    // que quepa entera
    b = Math.max(0, Math.min(b, m.bottom - m.top - mWin.offsetHeight)); r = Math.max(0, Math.min(r, m.right - m.left - mWin.offsetWidth));
    mWin.style.right = r + 'px'; mWin.style.bottom = b + 'px';
    return;
  }
  // movida a mano: en el mismo punto de la pantalla (al entrar o salir de pantalla completa) y siempre a la vista
  const r1 = mWin.getBoundingClientRect(), p = cambia ? r0 : r1;
  const x = Math.max(m.left, Math.min(m.right - r1.width, p.left)), y = Math.max(m.top, Math.min(m.bottom - r1.height, p.top));
  if (Math.abs(x - r1.left) < 0.5 && Math.abs(y - r1.top) < 0.5) return;
  const [tx, ty] = mWin.dataset.mov.split(',').map(Number), nx = tx + x - r1.left, ny = ty + y - r1.top;
  mWin.style.translate = `${nx}px ${ny}px`; mWin.dataset.mov = `${nx},${ny}`;
}
function pintaBola() {
  R = Math.round((mEl.querySelector('.smpad').clientWidth || 104) * 0.35);
  mEl.querySelector('.smknob').style.translate = `${(mx * R).toFixed(1)}px ${(-my * R).toFixed(1)}px`;
}
function pintaMando() {
  if (!mEl) return;
  pintaBola(); CV().simMando?.(true, mx, my);
}
function creaMando() {
  mEl = document.createElement('div');
  mEl.className = 'smando nodrag';
  mEl.innerHTML = `<div class="smfila"><label class="smgas" title="Gases (en el PC: + y −, o Re Pág / Av Pág)"><input type="range" min="0" max="100" step="1" aria-label="Gases"><b>–</b><small>gases</small></label>
      <div class="smpad" role="application" aria-label="Mando: arrastra la bola" title="Arrastra la bola: a los lados alabea y vira; arriba pica y acelera; abajo encabrita y frena. Al soltar, vuelve al centro y el avión vuelve a la velocidad compensada. En el PC también con las flechas del teclado.">
      <span class="smt">▲ pica</span><span class="smb">▼ tira</span><span class="sml">◀</span><span class="smr">▶</span><div class="smknob"></div></div></div>
    <span class="smtb smfl"><button type="button" data-fl="-1" title="Subir flaps (Mayús + F)" aria-label="Subir flaps">▴</button><b class="smflv" title="Flaps">F0</b><button type="button" data-fl="1" title="Bajar flaps (F)" aria-label="Bajar flaps">▾</button></span>
    <span class="smtb smtrim" role="group" aria-label="Compensador" title="Compensador: la velocidad a la que se queda el avión con el mando suelto. Mantén pulsado para cambiarla seguido">
      <button type="button" data-tr="-1" title="Compensar a menos velocidad, morro arriba (Mayús + T)" aria-label="Compensar a menos velocidad, morro arriba">− veloc.<small>morro ▲</small></button><b class="smtrv"><small>compensado</small><span>–</span></b><button type="button" data-tr="1" title="Compensar a más velocidad, morro abajo (T)" aria-label="Compensar a más velocidad, morro abajo">+ veloc.<small>morro ▼</small></button></span>
    <span class="smtb smgp" hidden role="group" aria-label="Joystick o mando conectado"><b class="smgpn">🎮</b>
      <label title="Qué eje del mando son los gases (cada joystick los numera a su manera). En un mando de consola, los gatillos: derecho más, izquierdo menos">gases <select aria-label="Eje de los gases del mando"></select></label>
      <button type="button" class="smgpdet" title="Detectar el eje de los gases: pulsa y, en 4 segundos, mueve la palanca de gases de punta a punta">Detectar</button>
      <button type="button" class="smgpig" aria-pressed="false" title="Invertir los gases (si al empujar la palanca de gases bajan)" aria-label="Invertir los gases">⇅ gases</button>
      <button type="button" class="smgpic" aria-pressed="false" title="Invertir el cabeceo (si al empujar la palanca el avión sube)" aria-label="Invertir el cabeceo">⇅ cabeceo</button></span>
    ${inclinaOk() ? '<span class="smtb"><button type="button" class="smtilt" aria-pressed="false" title="Manejar inclinando el teléfono (el centro es la posición en que lo tengas al pulsar)">📱 Inclinar</button><button type="button" class="sminv" aria-pressed="false" title="Invertir izquierda y derecha al inclinar (si en tu aparato vira al revés)">⇄</button></span>' : ''}`;
  const pad = mEl.querySelector('.smpad');
  let id = null;
  const pon = e => { const b = pad.getBoundingClientRect(); mx = lim((e.clientX - b.left - b.width / 2) / R); my = lim(-(e.clientY - b.top - b.height / 2) / R); pintaMando(); };
  pad.addEventListener('pointerdown', e => { if (incl) return; e.preventDefault(); e.stopPropagation(); id = e.pointerId; pad.setPointerCapture(id); pad.classList.add('activo'); pon(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === id) pon(e); });
  const suelta = e => { if (e.pointerId !== id) return; id = null; pad.classList.remove('activo'); mx = my = 0; pintaMando(); };
  pad.addEventListener('pointerup', suelta); pad.addEventListener('pointercancel', suelta);
  mEl.querySelector('.smtilt')?.addEventListener('click', () => inclina(!incl));
  const gas = mEl.querySelector('.smgas input');
  gas.addEventListener('input', () => { CV().simGases?.(+gas.value / 100); pintaAvion(); });
  mEl.querySelector('.smfl').addEventListener('click', e => { const b = e.target.closest('[data-fl]'); if (b) { CV().simFlaps?.(+b.dataset.fl); pintaAvion(); } });
  // compensador: un toque, 1 kt; mantenido, sigue cambiando hasta soltar (con el teclado, cada pulsación es 1 kt)
  for (const b of mEl.querySelectorAll('[data-tr]')) {
    let t = null;
    const da = () => { CV().simCompensa?.(+b.dataset.tr); pintaAvion(); }, para = () => { clearTimeout(t); t = null; };
    const sigue = () => { if (!mandoOn || !b.isConnected) return para(); da(); t = setTimeout(sigue, 110); };
    b.addEventListener('pointerdown', e => { if (e.button > 0) return; e.stopPropagation(); para(); b.setPointerCapture(e.pointerId); da(); t = setTimeout(sigue, 450); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, para);
    b.addEventListener('click', e => { if (e.detail === 0) da(); });
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  const inv = mEl.querySelector('.sminv'), pintaInv = () => inv?.setAttribute('aria-pressed', String(localStorage.getItem(IKEY) === '1'));
  inv?.addEventListener('click', () => { localStorage.setItem(IKEY, localStorage.getItem(IKEY) === '1' ? '' : '1'); pintaInv(); if (incl) incl.c = null; });
  pintaInv();
  const gp = mEl.querySelector('.smgp');
  gp.querySelector('select').addEventListener('change', e => { gpGuarda({gas: +e.target.value}); gpGas = null; e.target.blur(); });
  gp.querySelector('.smgpdet').addEventListener('click', () => { gpDet = {t0: performance.now(), max: {}, base: null}; gpPinta(); gpArranca(); });
  gp.querySelector('.smgpig').addEventListener('click', () => { gpGuarda({ig: !gpCfg().ig}); gpGas = null; gpPinta(); });
  gp.querySelector('.smgpic').addEventListener('click', () => { gpGuarda({ic: !gpCfg().ic}); gpPinta(); });
  gpPinta();
}
// los gases y los flaps que lleva el avión, en el mando
function pintaAvion() {
  const a = CV().simAvion?.(); if (!mEl || !a) return;
  const g = mEl.querySelector('.smgas input'); if (document.activeElement !== g) g.value = Math.round(a.pot * 100);
  mEl.querySelector('.smgas b').textContent = `${Math.round(a.pot * 100)} %`;
  mEl.querySelector('.smflv').textContent = `F${a.flap}`;
  mEl.querySelector('.smtrv span').textContent = a.vtrim == null ? '–' : CV().uv.txt(a.vtrim);
}
// los mandos manuales: si pilotas tú, si su ventana se ve, y volver a enseñarla donde estaba
CV().mandos = {get on() { return mandoOn; }, get vista() { return !!mWin && !mWin.hidden && !mWin.classList.contains('oculto'); }, muestra: () => mando(true)};
function mando(v) {
  mandoOn = v; el.querySelector('[data-w="mando"]').setAttribute('aria-pressed', String(v));
  mx = my = 0;
  if (!v) { inclina(false); if (mWin) { mWin.hidden = true; mWin.classList.remove('oculto'); } CV().simMando?.(false); return; }
  if (!mWin) creaVentanaMando();
  mWin.hidden = false; mWin.classList.remove('oculto');
  if (mWin.classList.contains('min')) mWin.querySelector('.tmin').click();
  pintaAvion(); gpPinta(); escalaMando(); sitioMando(); pintaMando();
}
// flechas del teclado (con el mando abierto y sin estar escribiendo en un campo)
const FLE = {ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1};
const OTRAS = {'+': 0.1, '-': -0.1, PageUp: 0.1, PageDown: -0.1};
function teclado(e) {
  if (!mandoOn || e.target.closest?.('input,select,textarea')) return;
  // gases, flaps y compensar
  if (e.type === 'keydown' && (OTRAS[e.key] || /^[fFtT]$/.test(e.key))) {
    e.preventDefault(); e.stopPropagation();
    const a = CV().simAvion?.(); if (!a) return;
    if (OTRAS[e.key]) CV().simGases(a.pot + OTRAS[e.key]);
    else if (/^[fF]$/.test(e.key)) CV().simFlaps(e.shiftKey ? -1 : 1);
    else CV().simCompensa(e.shiftKey ? -1 : 1);
    return pintaAvion();
  }
  if (!FLE[e.key]) return;
  e.preventDefault(); e.stopPropagation();
  teclas[e.key] = e.type === 'keydown';
  mx = 0.6 * ((teclas.ArrowRight ? 1 : 0) - (teclas.ArrowLeft ? 1 : 0)); my = 0.6 * ((teclas.ArrowUp ? 1 : 0) - (teclas.ArrowDown ? 1 : 0));
  pintaMando();
}
addEventListener('keydown', teclado, true); addEventListener('keyup', teclado, true);
// inclinando el teléfono: con la gravedad (acelerómetro) pasada a los ejes de la pantalla, el giro como un volante da el
// alabeo y inclinar la parte de arriba hacia fuera (o hacia ti) da el cabeceo; relativo a la posición del principio
// (algunos navegadores responden «prompt» al pedir permiso: se intenta igual; solo «denied» lo impide)
async function inclina(v) {
  if (v) {
    try { if (typeof DeviceMotionEvent.requestPermission === 'function' && await DeviceMotionEvent.requestPermission() === 'denied') throw 0; }
    catch { CV().toast('No hay permiso para usar el movimiento del teléfono.'); return; }
    incl = {c: null, s: 1}; addEventListener('devicemotion', movimiento);
    CV().toast('📱 Inclinar: el centro es la posición en que lo tienes ahora. Gíralo como un volante para virar; la parte de arriba hacia fuera, para bajar.');
  } else if (incl) { incl = null; removeEventListener('devicemotion', movimiento); mx = my = 0; if (mandoOn) pintaMando(); }
  mEl?.querySelector('.smtilt')?.setAttribute('aria-pressed', String(!!incl));
  mEl?.classList.toggle('incl', !!incl);
}
function movimiento(e) {
  const g = e.accelerationIncludingGravity; if (!incl || !g || g.x == null) return;
  const a = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360 * Math.PI / 180;
  let xs = g.x * Math.cos(a) - g.y * Math.sin(a), ys = g.x * Math.sin(a) + g.y * Math.cos(a), z = g.z;
  if (!incl.c && ys + z < 0) incl.s = -1;            // (algunos teléfonos dan la gravedad con el signo contrario)
  xs *= incl.s; ys *= incl.s; z *= incl.s;
  // el giro como un volante: el ángulo de la vertical vista en el plano de la pantalla (vale en vertical, en horizontal
  // y sea cual sea la orientación que diga el aparato); el cabeceo: cuánto mira la pantalla hacia arriba
  const rol = Math.atan2(-xs, ys) * 180 / Math.PI, cab = Math.atan2(z, Math.hypot(xs, ys)) * 180 / Math.PI;
  if (!incl.c) incl.c = {rol, cab};
  const zm = v => Math.abs(v) < 0.06 ? 0 : v;   // zona muerta en el centro
  const dr = ((rol - incl.c.rol + 540) % 360 - 180) * (localStorage.getItem(IKEY) === '1' ? -1 : 1);
  mx = mx * 0.7 + zm(lim(dr / 25)) * 0.3; my = my * 0.7 + zm(lim((cab - incl.c.cab) / 20)) * 0.3;
  pintaMando();
}
// ---------- joystick o mando de consola (🎮) ----------
// El navegador lee los joysticks y mandos USB o Bluetooth (Gamepad API, sin instalar nada). Solo los enseña después de
// tocar un botón o mover un eje del mando con la página abierta. Palanca: los dos primeros ejes (a los lados alabea,
// adelante pica). Gases: el eje que elijas en los mandos (cada joystick numera los suyos a su manera: «Detectar» lo
// averigua) o, en un mando de consola, los gatillos (derecho, más; izquierdo, menos). Botones, con los números del
// navegador: 0 baja flaps, 1 sube flaps, 4 y 5 compensan (− y + velocidad), 9 pausa.
// Convive con el ratón, el teclado y el teléfono: mientras la palanca está en el centro no toca nada, y los gases solo
// cuando se mueve su eje. Al mover la palanca con el simulador abierto, se abre 🕹 y pilotas tú (quita el piloto automático).
const GPKEY = 'pistalibre-mando-gp';   // {gas: índice del eje de gases o -1, ig: invertir gases, ic: invertir cabeceo}
const DZ = 0.08;                        // zona muerta de la palanca
const gpCfg = () => { try { return {gas: -1, ig: false, ic: false, ...JSON.parse(localStorage.getItem(GPKEY) || '{}')}; } catch { return {gas: -1, ig: false, ic: false}; } };
const gpGuarda = c => localStorage.setItem(GPKEY, JSON.stringify({...gpCfg(), ...c}));
let gpRaf = 0, gpPal = false, gpGas = null, gpBot = [], gpDet = null, gpUlt = 0;
const gpLista = () => [...(navigator.getGamepads?.() || [])].filter(Boolean);
const gpUno = () => gpLista().find(g => g.connected !== false) || null;
const gpNombre = g => (g.id || 'Mando').replace(/\s*\((?:Vendor|STANDARD)[^)]*\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
const simVivo = () => el && !el.hidden && !real && CV().simAvion?.();
function gpBucle() {
  gpRaf = 0;
  const g = gpUno(); if (!g) return;
  gpRaf = requestAnimationFrame(gpBucle);
  if (gpDet) return gpDetecta(g);
  if (!simVivo()) { gpPal = false; return; }
  const c = gpCfg(), zm = v => Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ);
  const jx = lim(zm(g.axes[0] || 0)), jy = lim(zm(-(g.axes[1] || 0)) * (c.ic ? -1 : 1));
  // la palanca: fuera del centro, manda ella; al volver al centro, la suelta (y vuelven a mandar el ratón o el teclado)
  if (jx || jy) {
    if (!mandoOn) { mando(true); CV().toast('🎮 Pilotas con el mando. Para volver al Auto-Pilot, AP.', 3500); }
    gpPal = true; mx = jx; my = jy; pintaMando();
  } else if (gpPal) { gpPal = false; mx = my = 0; if (mandoOn) pintaMando(); }
  if (!mandoOn) { gpBot = g.buttons.map(b => b.pressed); return; }
  const a = CV().simAvion();
  // los gases: un eje (absoluto, solo cuando se mueve) o los gatillos de un mando de consola (relativos, mientras se aprietan)
  if (c.gas >= 0 && g.axes[c.gas] != null) {
    const v = g.axes[c.gas], p = Math.max(0, Math.min(1, (c.ig ? 1 + v : 1 - v) / 2));
    if (gpGas == null || Math.abs(v - gpGas) > 0.01) { gpGas = v; CV().simGases(p); pintaAvion(); }
  } else if (g.mapping === 'standard' && g.buttons[7]) {
    const d = (g.buttons[7].value || 0) - (g.buttons[6]?.value || 0), t = performance.now();
    if (Math.abs(d) > 0.05 && t - gpUlt > 50) { gpUlt = t; CV().simGases(a.pot + d * 0.02); pintaAvion(); }
  }
  // los botones: al apretarlos (no mientras siguen apretados)
  g.buttons.forEach((b, i) => {
    if (b.pressed && !gpBot[i]) {
      if (i === 0) CV().simFlaps(1); else if (i === 1) CV().simFlaps(-1);
      else if (i === 4) CV().simCompensa(-1); else if (i === 5) CV().simCompensa(1);
      else if (i === 9) manda('pausa');
      pintaAvion();
    }
  });
  gpBot = g.buttons.map(b => b.pressed);
}
const gpArranca = () => { if (!gpRaf && gpUno()) gpRaf = requestAnimationFrame(gpBucle); gpPinta(); };
addEventListener('gamepadconnected', e => { gpBot = []; gpGas = null; CV().toast(`🎮 Mando conectado: ${gpNombre(e.gamepad)}. Mueve la palanca para pilotar; los gases, en 🕹 Mandos.`, 5000); gpArranca(); });
addEventListener('gamepaddisconnected', e => {
  if (gpPal) { gpPal = false; mx = my = 0; if (mandoOn) pintaMando(); }
  gpDet = null; CV().toast(`🎮 Mando desconectado: ${gpNombre(e.gamepad)}. Sigues con el ratón o el teclado.`, 5000); gpPinta();
});
// «Detectar»: durante 4 s, el eje que más se mueve (sin contar la palanca) es el de los gases
function gpDetecta(g) {
  if (!gpDet.base) gpDet.base = g.axes.slice();
  g.axes.forEach((v, i) => { if (i > 1) gpDet.max[i] = Math.max(gpDet.max[i] || 0, Math.abs(v - gpDet.base[i])); });
  if (performance.now() - gpDet.t0 < 4000) return;
  const [i, d] = Object.entries(gpDet.max).sort((x, y) => y[1] - x[1])[0] || [-1, 0];
  gpDet = null; gpGas = null;
  if (d < 0.3) { CV().toast('🎮 No se ha movido ningún eje de gases. Prueba otra vez moviéndolo de punta a punta.', 5000); }
  else { gpGuarda({gas: +i}); CV().toast(`🎮 Gases en el eje ${i}. Si van al revés, ⇅ en 🕹 Mandos.`, 4000); }
  gpPinta();
}
// la fila 🎮 de la ventana de los mandos: solo con un mando conectado
function gpPinta() {
  const f = mEl?.querySelector('.smgp'); if (!f) return;
  const g = gpUno(); f.hidden = !g; if (!g) return;
  const c = gpCfg(), s = f.querySelector('select');
  f.querySelector('.smgpn').textContent = gpNombre(g); f.querySelector('.smgpn').title = `Mando conectado: ${gpNombre(g)}`;
  const ops = [['-1', g.mapping === 'standard' ? 'gatillos' : 'ninguno'], ...g.axes.map((_, i) => [String(i), `eje ${i}`]).slice(2)];
  if (s.options.length !== ops.length) s.innerHTML = ops.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  s.value = String(c.gas >= 0 && c.gas < g.axes.length ? c.gas : -1);
  f.querySelector('.smgpdet').textContent = gpDet ? 'Mueve los gases…' : 'Detectar';
  f.querySelector('.smgpig').setAttribute('aria-pressed', String(c.ig));
  f.querySelector('.smgpic').setAttribute('aria-pressed', String(c.ic));
}
// los botones rápidos hacen lo mismo que los del panel de ajustes del simulador (gps.js)
// un paso (por «mult») del valor elegido, siempre a múltiplos del paso: de 4512 ft, el + va a 4520 y el − a 4510
function bug(b, mult) {
  const [k, d0] = b.dataset.q.split(':'), st = CV().simBugs?.(); if (!st || st[k] == null) return;
  const p = Math.abs(+d0) * mult, km = k === 'gs', v = (km ? CV().uv.v(st.gs) : st[k]) / p, n = (+d0 > 0 ? Math.floor(v + 1e-6) + 1 : Math.ceil(v - 1e-6) - 1) * p;
  CV().simPon(k, km ? CV().uv.de(n) : n);
}
const manda = k => sb?.querySelector(`[data-s="${k}"]`)?.click();
function ajustes(v) {
  ajAbierto = v;
  el.classList.toggle('conaj', v);
  el.querySelector('.swaj').hidden = !v;
  el.querySelector('.swcab').hidden = v;
  el.querySelector('[data-w="aj"]').setAttribute('aria-pressed', String(v));
  if (!v) CV().vista?.ajusta();
}
function ponTam(c) {
  const t = {...tamLee(), ...c};
  if (c.p) { delete t.col; delete t.h; delete t.fil; }   // un preajuste borra lo arrastrado a mano
  localStorage.setItem(tamKey(), JSON.stringify(t));
  aplicaTam();
}
function aplicaTam() {
  if (!el) return;
  const t = tamViva || tamLee();
  el.style.setProperty('--mapcol', (t.col ?? COL[t.p]) + '%');
  if (t.h) el.style.setProperty('--svh', t.h + 'px'); else el.style.removeProperty('--svh');
  el.style.setProperty('--fil', (t.fil ?? FIL[t.p]) + '%');
  if (t.per) el.style.setProperty('--perh', t.per + 'px'); else el.style.removeProperty('--perh');
  for (const p of Object.keys(COL)) el.classList.toggle('t' + p, t.p === p);
  for (const b of el.querySelectorAll('[data-t]')) b.setAttribute('aria-pressed', String(b.dataset.t === t.p && t.col == null && t.fil == null));
  separadores(); cabe();
  if (!tamViva) CV().vista?.ajusta();
}
// el separador (entre la vista y la planta: su ancho) y el tirador (abajo: el alto de la cabina, fuera de pantalla completa)
// de pie, las tres ventanas llenan la pantalla justo: si con las medidas guardadas no caben (otra postura, más botones), se encoge el perfil y, si no basta, la vista. Lo guardado no se toca
let ojoTam = null;
function cabe() {
  const tb = CV().vista?.el?.querySelector('.tbody'), ma = tb?.querySelector('.svmapas'), slot = ma?.querySelector('.svpslot'); if (!ma || !el.classList.contains('full') || el.classList.contains('solo') || !ma.clientHeight) return;
  if (!ojoTam) { ojoTam = new ResizeObserver(() => { if (!tamViva) cabe(); }); ojoTam.observe(tb); }
  const c = getComputedStyle(tb); if (c.display !== 'flex' || c.flexDirection !== 'column') return;
  const t = tamViva || tamLee(); el.style.setProperty('--fil', (t.fil ?? FIL[t.p]) + '%'); if (t.per) el.style.setProperty('--perh', t.per + 'px'); else el.style.removeProperty('--perh');
  let sobra = ma.scrollHeight - ma.clientHeight; if (sobra <= 1) return; const cu = slot?.querySelector('.mpbody'), h = cu?.offsetHeight || 0;
  if (h > 60) { el.style.setProperty('--perh', `${Math.max(60, h - sobra)}px`); sobra = ma.scrollHeight - ma.clientHeight; }
  if (sobra > 1) el.style.setProperty('--fil', `${Math.max(120, tb.querySelector('.svbox').offsetHeight - sobra)}px`);
}
let tamViva = null;   // lo que se está arrastrando: se guarda al soltar
const mueveTam = c => { tamViva = {...tamLee(), ...c}; aplicaTam(); }, sueltaTam = () => { if (!tamViva) return; localStorage.setItem(tamKey(), JSON.stringify(tamViva)); tamViva = null; aplicaTam(); };
const entre = (a, v, b) => Math.max(a, Math.min(b, v));
function separadores() {
  const tb = CV().vista?.el?.querySelector('.tbody'); if (!tb) return;
  const nuevo = (cls, title) => Object.assign(document.createElement('div'), {className: `${cls} nodrag`, title}), box = tb.querySelector('.svbox');
  // el del perfil: entre la planta y el perfil (su alto)
  const ma = tb.querySelector('.svmapas'), slot = ma?.querySelector('.svpslot');
  const minP = () => parseFloat(getComputedStyle(ma.querySelector('.espejo') || ma).minHeight) || 60;   // lo que mide la planta como poco
  if (slot && !ma.querySelector('.svpsplit')) {
    const ps = nuevo('svpsplit', 'Arrastra para repartir el alto entre la planta y el perfil (doble toque: el de siempre)'); slot.before(ps);
    CV().divisor(ps, {empieza: () => ({h: slot.offsetHeight, max: Math.max(60, slot.offsetHeight + (ma.querySelector('.espejo')?.offsetHeight || 0) - minP() - Math.max(0, ma.scrollHeight - ma.clientHeight))}), mueve: (d, s) => mueveTam({per: Math.round(entre(50, s.h - d, s.max))}), fin: sueltaTam,
      valor: () => 100 - slot.offsetHeight / ma.clientHeight * 100, doble: () => { const t = tamLee(); delete t.per; localStorage.setItem(tamKey(), JSON.stringify(t)); aplicaTam(); }});
  }
  if (tb.querySelector('.svsplit')) return;
  const sp = nuevo('svsplit', 'Arrastra para repartir el sitio entre la vista y los mapas (doble toque: el de siempre)'), gr = nuevo('svgrip', 'Arrastra para cambiar el alto (doble toque: el de siempre)');
  box.after(sp); tb.append(gr); const doble = () => ponTam({p: tamLee().p});
  // en el teléfono en vertical la vista va arriba y los mapas abajo, y se cambia el alto de la vista; si no, el ancho de los mapas
  const col = () => { const c = getComputedStyle(tb); return c.flexDirection === 'column' && c.display === 'flex'; };
  CV().divisor(sp, {empieza: () => ({col: col(), v: box.offsetHeight, m: ma.offsetWidth, tope: box.offsetHeight + ma.clientHeight - minP() - 18 - (slot?.offsetHeight || 0), W: tb.clientWidth, H: tb.clientHeight}), fin: sueltaTam, doble,
    mueve: (d, s) => mueveTam(s.col ? {fil: +entre(25, Math.min(s.v + d, s.tope) / s.H * 100, 85).toFixed(1)} : {col: +entre(15, (s.m - d) / s.W * 100, 70).toFixed(1)}), valor: () => col() ? box.offsetHeight / tb.clientHeight * 100 : box.offsetWidth / tb.clientWidth * 100});
  CV().divisor(gr, {empieza: () => box.offsetHeight, mueve: (d, h) => mueveTam({h: Math.round(entre(140, h + d, innerHeight - 120))}), fin: sueltaTam, doble, valor: () => box.offsetHeight / innerHeight * 100});
}
let fsMia = false;   // la pantalla completa del navegador la puso ⛶
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && fsMia) { fsMia = false; if (el?.classList.contains('full')) grande(false); } });
function grande(v) {
  if (v && el.classList.contains('min')) el._setMin(false);   // a pantalla completa, nunca minimizada
  el.classList.toggle('full', v); if (compacto()) localStorage.setItem(GMKEY, v ? '1' : '0'); else localStorage.setItem(GKEY, v ? '1' : '');
  el.querySelector('[data-w="grande"]').setAttribute('aria-pressed', String(v));
  CV().vista?.grande?.(v); coloca();
}
// qué se ve en la cabina: 3D con relojes (modo cabina de la vista 3D), solo 3D, solo relojes o nada
function ponVer(v) {
  localStorage.setItem(VKEY, v);
  const V = CV().vista, R = CV().relojes, q3 = v === '3dr' || v === '3d', qr = v === 'rel';
  V?.cabina(v === '3dr');
  if (V && V.on !== q3) V.alterna();
  if (R && R.on !== qr) R.alterna();
  for (const b of el.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  el.querySelector('[data-w="sat"]').hidden = !q3;
  el.querySelector('.swinst').hidden = !(q3 || qr);
  el.classList.toggle('con3d', q3); el.classList.toggle('conmfd', v === '3dr');
  el.querySelector('.swtam').hidden = v !== '3dr';
  CV().relojes?.modo(CV().relojes.digital ? 'digital' : 'clasico');
  if (ajAbierto) ajustes(false);
  monta();
}
// la franja de navegación: la barra del GPS (punto siguiente, distancia, ETE/ETA, desvío, radio y sus botones) y el
// cartel del estado de la ruta, que con el simulador van dentro de su ventana (al salir, vuelven a su sitio)
const navEls = () => [document.querySelector('.rutaest'), document.querySelector('.gpsbar')].filter(Boolean);
const suelta = n => { n.style.translate = ''; n.dataset.mov = ''; n.classList.remove('movido', 'oculto'); };
// mete dentro de la ventana lo que esté fuera: la vista 3D, los relojes, los controles del simulador, los ajustes
// de los relojes y la franja de navegación
function monta() {
  // con la vista 3D, la navegación va encima de ella (franja de arriba); si no, debajo de la cabina
  const V0 = CV().vista, nav = V0?.el && !V0.el.hidden && V0.nav ? V0.nav : el.querySelector('.swnav');
  for (const n of navEls()) if (n.parentElement !== nav) { suelta(n); nav.append(n); }
  const cab = el.querySelector('.swcab');
  const V = CV().vista?.el; if (V && V.parentElement !== cab) { V.style.translate = ''; V.dataset.mov = ''; V.classList.remove('movido'); cab.prepend(V); }
  const r = CV().relojes?.asegura?.();
  if (r?.el && r.el.parentElement !== cab) { r.el.style.translate = ''; r.el.dataset.mov = ''; r.el.classList.remove('movido'); cab.append(r.el); }
  if (r?.aj && r.aj.parentElement !== el.querySelector('.swajr')) el.querySelector('.swajr').append(r.aj);
  // dentro de la ventana, la vista 3D y los relojes no se minimizan por su cuenta (lo hace la ventana entera)
  const m = el.classList.contains('min');
  if (V && !V.hidden && V.classList.contains('min') !== m) V.querySelector('.tmin')?.click();
  if (r?.el && r.el.classList.contains('min')) r.el.querySelector('.tmin')?.click();
  if (sb && sb.parentElement !== el.querySelector('.swajs')) { sb.classList.remove('plegado', 'movido'); sb.style.translate = ''; el.querySelector('.swajs').append(sb); }
}
const movil = () => CV().map.getContainer().clientWidth < 700;
function coloca() { colocaSim(); sitioMando(); }
function colocaSim() {
  if (!el || el.hidden) return;
  if (el.classList.contains('full')) { el.style.bottom = ''; el.style.left = ''; el.style.maxHeight = el.classList.contains('redim') ? 'none' : ''; return; }
  const m = CV().map.getContainer().getBoundingClientRect(), mp = document.querySelector('.miniperfil:not([hidden]):not(.enpanel):not(.enemb):not(.oculto)');
  let b = movil() ? 6 : 18;
  if (mp) { const r = mp.getBoundingClientRect(); if (r.height && r.left < m.left + 10 + el.offsetWidth) b = m.bottom - r.top + 8; }
  el.style.bottom = b + 'px'; el.style.left = movil() ? '6px' : '10px';
  // en el móvil, la ventana en la mitad de abajo (como mucho el 60 % de la pantalla; dentro se desplaza): arriba se ve el mapa
  el.style.maxHeight = el.classList.contains('redim') ? 'none' : movil() ? `${Math.max(220, Math.round(m.height * 0.6) - b)}px` : '';   // (tamaño a mano: manda ese)
}
// real: la misma ventana en vuelo real, con los datos del GPS (sin los mandos del simulador: VEL, ALT, VS, RUMBO, AP,
// mando y pausa, que no tienen sentido con un avión de verdad)
let real = false;
function modoReal(v) {
  real = v; el.classList.toggle('real', v);
  el.querySelector('.ttl').textContent = v ? '🏔 Visión sintética' : '🕹 Simulador';
  el.querySelector('.rsim').textContent = v ? 'GPS · datos reales' : 'entrenamiento';
  el.querySelector('.tcerrar').title = v ? 'Cerrar la visión sintética (vuelve con 🏔 3D en la barra del GPS)' : 'Ocultar esta ventana (vuelve en ☰ Menú → Ventanas; el simulador sigue)';
}
function abre(simBar, enReal = false) {
  sb = simBar;
  if (!el) crea();
  modoReal(enReal);
  el.hidden = false; el.classList.remove('oculto');
  el.classList.toggle('compacto', compacto());
  if (localStorage.getItem(MKEY)) el._setMin(true);
  ajustes(false);
  ponVer(ver());
  if ((compacto() ? localStorage.getItem(GMKEY) !== '0' : localStorage.getItem(GKEY)) && !localStorage.getItem(MKEY)) grande(true);
  aplicaTam();
  // en el móvil, el mini perfil se minimiza (la cabina ya lleva el perfil, y así el simulador cabe abajo)
  if (movil()) { const mp = document.querySelector('.miniperfil:not([hidden]):not(.min)'); mp?.querySelector('.tmin')?.click(); }
  coloca(); setTimeout(coloca, 300);
}
function cierra() {
  if (!el) return;
  if (mandoOn) mando(false);
  for (const n of navEls()) if (el.contains(n)) CV().dock(n, n.classList.contains('gpsbar') ? 2 : 0);
  if (el.classList.contains('full')) { el.classList.remove('full'); CV().vista?.grande?.(false); }
  el.hidden = true; sb = null;
  if (real) { CV().vista?.tick(null); CV().relojes?.tick(null); }
}
// en cada paso del simulador: los datos de la cabecera y de la fila rápida, y que todo siga dentro
function tick(s, sim) {
  if (!el || el.hidden || !s) return;
  if (real && s.real) {   // vuelo real: solo los datos de la cabecera (todo lo demás es igual que en el simulador)
    monta();
    const t = (sel, v) => { const n = el.querySelector(sel); if (n && n.textContent !== v) n.textContent = v; };
    t('.swsum', `${s.pito ? `IAS ${CV().uv.txt(s.ias)} · ` : ''}GS·GPS ${CV().uv.txt(s.gs)} · ${p3(s.trk ?? s.hdg)}° · ${s.ind == null ? 'ALT GPS' : 'ALT'} ${Math.round(s.ind ?? s.alt).toLocaleString('es-ES', {useGrouping: 'always'})} ft`);
    el.querySelector('[data-w="sat"]').setAttribute('aria-pressed', String(!!CV().vista?.sat)); el.querySelector('[data-w="esp"]').setAttribute('aria-pressed', String(CV().espacios3d?.modo !== 'no'));
    return;
  }
  if (!sim) return;
  monta();
  const t = (sel, v) => { const n = el.querySelector(sel); if (n && n.textContent !== v) n.textContent = v; };
  const est = s.perdida ? ' · ⚠ PÉRDIDA' : s.aviso ? ' · ⚠ cerca de la pérdida' : '';
  t('.swsum', `${s.avion ? s.avion + ' · ' : ''}${CV().uv.txt(s.ias ?? s.tas)} · ${p3(s.hdg)}° · ${Math.round(s.alt).toLocaleString('es-ES', {useGrouping: 'always'})} ft · gases ${Math.round((s.pot ?? 0) * 100)} %${s.mot ? ` · ${(Math.round(s.mot.rpm / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} rpm` : ''} · flaps ${s.flap ?? 0}${s.fase ? ' · ' + s.fase : ''}${s.suelo ? ' · en tierra' : ''}${est}${sim.pausa ? ' · EN PAUSA' : ''}`);
  el.querySelector('.swsum').classList.toggle('perd', !!(s.perdida || s.aviso));
  t('.q-gs', sim.suelo && !sim.despega ? '0' : String(CV().uv.v(s.vObj ?? sim.vsel ?? 0)));
  { const e = el.querySelector('.q-gs').previousElementSibling, x = CV().uv.id === 'kmh' ? 'VEL km/h' : 'VEL'; if (e.textContent !== x) e.textContent = x; }
  for (const k of ['gs', 'altSel', 'vsSel', 'sel']) el.querySelector('.q-' + k).classList.toggle('parpa', !!s.manda?.[k]);   // tu valor no es el que se sigue ahora
  for (const k of ['gs', 'altSel', 'vsSel', 'sel']) {   // debajo de cada bug, en magenta, lo que pide el piloto automático ahora mismo
    const e = el.querySelector('.a-' + k), v = !s.ap || !!s.panel?.lat; if (e.hidden !== v) e.hidden = v;
    if (s.ap) t('.a-' + k, k === 'sel' ? p3(s.ap.sel) : k === 'vsSel' ? (s.ap.vsSel > 0 ? '+' : s.ap.vsSel < 0 ? '−' : '') + Math.abs(s.ap.vsSel) : (k === 'gs' ? CV().uv.v(s.ap.gs) : s.ap[k]).toLocaleString('es-ES', {useGrouping: 'always'}));
  }
  // con el mando, la velocidad elegida no se usa (la da el mando): se ve atenuada; la real está en la cinta del PFD
  el.querySelector('.q-gs').parentElement.classList.toggle('sinuso', !!sim.man); t('.q-altSel', Math.round(s.altSel ?? s.alt).toLocaleString('es-ES', {useGrouping: 'always'}));
  { const r = el.querySelector('.swr'), v = s.altRuta == null || !!sim.man || !!s.sigueRuta || !!s.fase || Math.abs(s.altRuta - s.altSel) < 10;   // solo si tu bug no es la de la ruta: un toque y vuelve a ella
    if (r.hidden !== v) r.hidden = v; if (!v) { t('.q-ruta', s.altRuta.toLocaleString('es-ES', {useGrouping: 'always'})); } } t('.q-vsSel', s.vsSel == null ? '–' : `${s.vsSel < 0 ? '−' : ''}${Math.abs(s.vsSel)}`); t('.q-sel', p3(s.sel));
  t('[data-w="pausa"]', sim.pausa ? '▶' : '⏸');
  el.classList.toggle('pausada', !!sim.pausa);   // (en pausa, que se vea: si no, parece que el avión se ha quedado parado)
  CV().rutaSim?.pinta(el);
  const ap = el.querySelector('[data-w="ap"]'); ap.setAttribute('aria-pressed', String(!!s.ap));
  if (mandoOn && mEl) pintaAvion();
  { const b = el.querySelector('.swtyd'); b.setAttribute('aria-pressed', String(!!s.tyd)); t('.tydn', !s.tyd ? '' : s.tyd.ultima ? ' · última' : s.tyd.n ? ` · ${s.tyd.n}` : ''); }
  const sx = el.querySelector('.swx'), xs = sx.querySelector('select'); if (document.activeElement !== xs && xs.value !== String(sim.x)) xs.value = String(sim.x); sx.classList.toggle('on', sim.x > 1);
  const de = el.querySelector('.swdesp'), dv = !(sim.suelo && !sim.despega && sim.gs < 1); if (de.hidden !== dv) de.hidden = dv;
  // la miniatura de los mandos, solo con el piloto automático puesto
  const pl = el.querySelector('.swpal'), pv = !!s.ap && !sim.man; if (pl.hidden === pv) pl.hidden = !pv;
  if (pv) {
    const g = Math.max(0, Math.min(1, s.pot ?? 0)), m = sim.pal || {x: 0, y: 0};
    pl.querySelector('.plp').style.transform = `translate(${(m.x * 11).toFixed(1)}px, ${(m.y * 11).toFixed(1)}px)`;   // (hacia abajo: palanca atrás, morro arriba, como en 🕹)
    pl.querySelector('.plg').style.transform = `scaleY(${g.toFixed(3)})`; pl.querySelector('.plm').style.transform = `translateY(${(33 - 29 * g).toFixed(1)}px)`;
    t('.plgv', `${Math.round(g * 100)} %`); t('.plf', String(s.flap ?? 0));
  }
  const apSb = sb?.querySelector('[data-s="ap"]'); ap.disabled = !!apSb?.disabled; ap.title = apSb?.title || ap.title;
  el.querySelector('[data-w="sat"]').setAttribute('aria-pressed', String(!!CV().vista?.sat)); el.querySelector('[data-w="esp"]').setAttribute('aria-pressed', String(CV().espacios3d?.modo !== 'no'));
}
CV().simwin = {grande, abre, cierra, tick, get el() { return el; }, get real() { return real && !!el && !el.hidden && !el.classList.contains('oculto'); }};
CV().map.on('resize', () => { coloca(); el && !el.hidden && aplicaTam(); el?.classList.toggle('compacto', compacto()); });
}
