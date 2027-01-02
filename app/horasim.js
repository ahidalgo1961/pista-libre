{
// ⏱ El atajo de la hora del simulador: en la cabecera del simulador la hora dice si es la REAL o una FICTICIA, y al tocarla
// sale esta ventanita para cambiarla sin ir al Escenario (allí sigue estando lo mismo, «Hora»). La hora la
// guarda y la aplica gps.js (CV().simHora); aquí solo se elige.
const CV = () => window.CV, $ = (s, d = document) => d.querySelector(s);
const hm = t => new Date(t).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
const fecha = t => new Date(t).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'});
const loc = ms => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };   // (para el selector de fecha y hora)
const enSim = () => document.body.dataset.modo === 'sim' && CV().simHora?.ms != null && !CV().simwin?.real;
let el = null;
// #79: qué botón se ve marcado. La hora puesta a mano la guarda gps.js en HSIM; aquí, cuál de las rápidas (u «Otra») la puso, para marcarla mientras siga esa
const HSIM = 'pistalibre-sim-hora', KEL = 'pistalibre-sim-hora-boton', elige = (k, t) => localStorage.setItem(KEL, JSON.stringify({k, t: String(t)}));
const marcada = () => { const H = CV().simHora; if (!H.ficticia) return 'real'; try { const e = JSON.parse(localStorage.getItem(KEL) || 'null'); if (e && e.t === localStorage.getItem(HSIM)) return e.k; } catch { localStorage.removeItem(KEL); } return H.puesta ? 'otra' : ''; };
function crea() {
  el = document.createElement('div'); el.className = 'tpanel horawin'; el.hidden = true;
  el.innerHTML = `<div class="thead"><b class="ttl">⏱ Hora del simulador</b><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <div class="tbody nodrag">
      <p class="hsest" role="status"></p>
      <div class="hsya" role="group" aria-label="Horas rápidas">
        <button type="button" class="btn small" data-h="real" title="Volver a la hora de verdad">Hora real</button>
        <button type="button" class="btn small ghost" data-h="alba" title="Media hora después de salir el sol, en el sitio del avión">Amanecer</button>
        <button type="button" class="btn small ghost" data-h="mediodia" title="Las 13:00 del mismo día">Mediodía</button>
        <button type="button" class="btn small ghost" data-h="tarde" title="Tres cuartos de hora antes de ponerse el sol, en el sitio del avión">Atardecer</button>
        <button type="button" class="btn small ghost" data-h="noche" title="Una hora después de acabar el crepúsculo civil">Noche</button>
      </div>
      <label class="hsotra" title="Cualquier fecha y hora (de España)">Otra <input type="datetime-local" class="hsin" aria-label="Fecha y hora del simulador"></label>
      <button type="button" class="btn small hspon" title="Poner en el simulador la fecha y hora elegidas">Poner esta hora</button>
      <p class="hsnota">Cambia la luz, el sol, la meteo y los buitres «a esa hora». Lo mismo está en Más → Escenario.</p>
    </div>`;
  document.body.append(el); CV().movible?.(el, '.thead');
  if (window.L) { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }
  const mn = $('.tmin', el); mn.onclick = () => { const m = el.classList.toggle('min'), t = m ? 'Mostrar' : 'Minimizar'; mn.textContent = m ? '▴' : '▾'; mn.title = t; mn.setAttribute('aria-label', t); mn.setAttribute('aria-expanded', String(!m)); };
  $('.hsin', el).addEventListener('keydown', e => e.stopPropagation());
  el.addEventListener('click', e => {
    const k = e.target.closest('[data-h]')?.dataset.h; if (k) return pon(k);
    if (e.target.closest('.hspon')) { const t = new Date($('.hsin', el).value).getTime(); if (!Number.isFinite(t)) return CV().toast('Elige la fecha y la hora'); aplica(t); }
  });
}
// las horas rápidas, con el sol del sitio donde está el avión y del día que lleva el simulador
function pon(k) {
  const H = CV().simHora; if (k === 'real') { H.real(); return pinta(true); }
  const s = CV().simEstado?.(), ms = H.ms, D = s && CV().sol?.dia?.(s.lat, s.lon, ms);
  const dia = (h, m = 0) => { const d = new Date(ms); d.setHours(h, m, 0, 0); return d.getTime(); };
  const t = k === 'mediodia' ? dia(13) : k === 'alba' ? (D?.orto ? D.orto + 30 * 6e4 : dia(8, 30)) : k === 'tarde' ? (D?.ocaso ? D.ocaso - 45 * 6e4 : dia(18)) : (D?.crep ? D.crep + 60 * 6e4 : dia(22));
  aplica(t, k);
}
function aplica(t, k = 'otra') { if (!CV().simHora.pon(t)) return CV().toast('Solo con el simulador abierto'); elige(k, t); pinta(true); CV().toast(`Hora del simulador: ${hm(t)} (ficticia)`, 3000); }
function pinta(ent) {
  if (!el || el.hidden) return; const H = CV().simHora;
  if (!enSim()) { el.hidden = true; return; }
  $('.hsest', el).innerHTML = `<b>${hm(H.ms)}</b> · ${fecha(H.ms)} · <span class="${H.ficticia ? 'hfic' : 'hrea'}">${H.ficticia ? 'ficticia' : 'real'}</span>`;
  if (ent || document.activeElement !== $('.hsin', el)) $('.hsin', el).value = loc(H.ms);
  const m = marcada(); for (const b of el.querySelectorAll('[data-h]')) { const on = b.dataset.h === m; b.classList.toggle('ghost', !on); b.setAttribute('aria-pressed', String(on)); }
  $('.hsotra', el).classList.toggle('sel', m === 'otra');
}
function abre() {
  if (!enSim()) return; if (!el) crea();
  el.hidden = false; el.classList.remove('oculto'); if (el.classList.contains('min')) $('.tmin', el).click(); pinta(true);
}
// tocar la hora de la cabecera abre la ventanita (solo en el simulador: en el mapa y en vuelo real la hora es la de verdad)
document.addEventListener('click', e => { if (e.target.closest('.solhora') && enSim()) { e.stopPropagation(); abre(); } }, true);
setInterval(() => pinta(false), 1000);
CV().horaSim = {abre};
}
