{
// Peso y centrado. Los brazos de cada sitio de carga y los límites de centrado salen del manual de vuelo de cada avión (abajo, con su página).
// La masa en vacío y su brazo son de CADA avión (su informe de pesada) y no vienen en ningún manual: los pone el piloto; sin ellos no se calcula.
// Se comprueban dos momentos: al despegar, con el combustible que lleves, y sin combustible utilizable (el peor caso al final del vuelo), porque
// el combustible tiene un solo brazo y el centrado se mueve en línea recta entre los dos. Masas en kg, brazos en m desde el datum del manual.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), A = () => CV().aeronaves;
const n1 = v => v.toFixed(1).replace('.', ','), n3 = v => v.toFixed(3).replace('.', ','), mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const DATOS = {
  a32: {datum: 'la brida del motor', lim: [1.529, 1.780], mtow: 600, trip: 1.663, comb: 1.960, cap: 90, noUsable: 2, equipaje: 2.320, eqMax: 30,
    fuente: 'POH Aeroprakt A-32, A32-103: límites de centrado de 1,529 m a 1,780 m (19 % y 37 % de la cuerda media), p. 24; brazos de la figura 2, p. 23 (tripulación 1,663 m, combustible 1,960 m, equipaje 2,320 m); equipaje 30 kg como mucho, p. 49; 2×45 L, 2 L no utilizables, p. 8.'},
  p92: {datum: 'la brida del soporte de la hélice', lim: [1.685, 1.867], mtow: 600, trip: 1.76, comb: 1.66, cap: 90, noUsable: 1, equipaje: 2.21, eqMax: 20,
    fuente: 'Manual del Tecnam P92 Echo Super: límites de centrado de 1,685 m a 1,867 m (20 % y 33 % de la cuerda media), p. 29 y 33; brazos de la figura 3-4 y tabla de p. 34-35 (piloto y pasajero 1,76 m, combustible 1,66 m, equipaje 2,21 m); equipaje 20 kg como mucho, p. 14; depósitos opcionales de 2×45 L con 89 L utilizables, p. 28 (la p. 14 dice 86,8 L).'},
  s6: {datum: 'la cara de atrás de la hélice', lim: [1.626, 1.854], mtow: 465, trip: 1.83, comb: 1.83, cap: 49, noUsable: 0, equipaje: 2.29, eqMax: 22.7,
    fuente: 'manual de vuelo de Rans para el S-6ES con Rotax 912: límites de centrado de 64 a 73 pulgadas (1,626 a 1,854 m) y brazos de 72 pulgadas para los ocupantes y los depósitos del ala, y 90 para el equipaje (50 libras como mucho). Masa máxima y depósitos, de la tabla del distribuidor en España: comprueba los del tuyo.'},
  's6-582': {datum: 'la cara de atrás de la hélice', lim: [1.676, 1.854], mtow: 400, trip: 1.83, comb: 1.83, cap: 42, noUsable: 0, equipaje: 2.29, eqMax: 22.7,
    fuente: 'manual del usuario del S-6ES (CEDIMEX, 1998), anexo de peso y centrado, p. 33: con el 582, centrado entre 66 y 73 pulgadas (1,676 a 1,854 m); brazos de 1,83 m para los ocupantes y los depósitos y 2,29 m para el equipaje, que no pasa de 22,7 kg (50 libras). 42 L, todos utilizables. Se pesa con la base de la puerta a nivel.'}
};
const K = 'pistalibre-peso';
const todos = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
const mios = () => ({piloto: 80, pasajero: 0, litros: null, equipaje: 0, dens: 0.72, ...(todos()[A().actual.id] || {})});
const pon = (k, v) => { const t = todos(), id = A().actual.id; t[id] = {...mios(), [k]: v}; localStorage.setItem(K, JSON.stringify(t)); };

function calcula() {
  const de = DATOS[A().actual.id], D = de && {...de, mtow: A().maxima()}; if (!D)      // (la máxima, la de tu avión)
    return {sin: `Para el ${A().actual.nombre} todavía no tenemos los datos de peso y centrado de su manual.`};
  const m = mios(); if (!(m.vacio > 0) || !(m.brazo > 0)) return {D, m, sin: 'Pon la masa en vacío y su brazo: vienen en el informe de pesada de tu avión (no en el manual).'};
  const litros = m.litros ?? D.cap, comb = litros * m.dens, combSec = Math.min(litros, D.noUsable) * m.dens;
  const filas = [['Avión en vacío', m.vacio, m.brazo], ['Piloto y pasajero', m.piloto + m.pasajero, D.trip], ['Equipaje', m.equipaje, D.equipaje], ['Combustible', comb, D.comb]];
  const tot = L => { const kg = L.reduce((s, f) => s + f[1], 0), mom = L.reduce((s, f) => s + f[1] * f[2], 0); return {kg, cg: mom / kg, mom}; };
  const des = tot(filas), sec = tot([...filas.slice(0, 3), ['Combustible no utilizable', combSec, D.comb]]);
  const avisos = [];
  if (des.kg > D.mtow) avisos.push(`Pasas de la masa máxima al despegue: ${n1(des.kg)} kg, ${n1(des.kg - D.mtow)} kg de más (${D.mtow} kg como mucho).`);
  for (const [t, x] of [['al despegar', des], ['sin combustible', sec]]) if (x.cg < D.lim[0]) avisos.push(`Centrado demasiado adelantado ${t}: ${n3(x.cg)} m (mínimo ${n3(D.lim[0])} m).`); else if (x.cg > D.lim[1]) avisos.push(`Centrado demasiado retrasado ${t}: ${n3(x.cg)} m (máximo ${n3(D.lim[1])} m).`);
  if (m.equipaje > D.eqMax) avisos.push(`Demasiado equipaje: ${m.equipaje} kg (${D.eqMax} kg como mucho).`);
  if (litros > D.cap) avisos.push(`Más combustible del que cabe: ${litros} L (${D.cap} L).`);
  return {D, m, litros, filas, des, sec, avisos, ok: !avisos.length};
}

// la barra del centrado: los límites en verde, y dónde caes al despegar (D) y sin combustible (S)
function grafico(R) {
  const {D, des, sec} = R, a = Math.min(D.lim[0], des.cg, sec.cg) - 0.03, b = Math.max(D.lim[1], des.cg, sec.cg) + 0.03, X = v => 10 + 300 * (v - a) / (b - a);
  const marca = (v, t, c, lado) => `<line x1="${X(v)}" y1="18" x2="${X(v)}" y2="46" stroke="${c}" stroke-width="3"/><text x="${X(v) + (lado === 'end' ? -3 : 3)}" y="14" text-anchor="${lado}" font-size="11" fill="${c}">${t}</text>`, dAntes = des.cg <= sec.cg;
  return `<svg viewBox="0 0 320 64" class="pesosvg" role="img" aria-label="Centrado al despegar y sin combustible frente a los límites del manual"><rect x="10" y="26" width="300" height="12" fill="#fee2e2"/><rect x="${X(D.lim[0])}" y="26" width="${X(D.lim[1]) - X(D.lim[0])}" height="12" fill="#bbf7d0"/>
    <text x="${X(D.lim[0])}" y="60" text-anchor="middle" font-size="10">${n3(D.lim[0])}</text><text x="${X(D.lim[1])}" y="60" text-anchor="middle" font-size="10">${n3(D.lim[1])}</text>
    ${marca(des.cg, 'despegue', des.cg < D.lim[0] || des.cg > D.lim[1] ? '#b91c1c' : '#1d4ed8', dAntes ? 'end' : 'start')}${marca(sec.cg, 'sin comb.', sec.cg < D.lim[0] || sec.cg > D.lim[1] ? '#b91c1c' : '#475569', dAntes ? 'start' : 'end')}</svg>`;
}

let dlg = null;
const campo = (k, t, uni, ayuda, step, v) => `<label title="${esc(ayuda)}">${t} <input type="number" inputmode="decimal" step="${step}" min="0" data-pk="${k}" value="${v ?? ''}" title="${esc(ayuda)}"> ${uni}</label>`;
function pinta() {
  if (!dlg) return; const R = calcula(), m = R.m || mios(), D = R.D;
  dlg.querySelector('.pesoav').textContent = A().actual.nombre;
  dlg.querySelector('.pesoin').innerHTML = !D ? '' : [
    campo('vacio', 'Masa en vacío', 'kg', 'La de tu avión, del último informe de pesada', 0.1, m.vacio), campo('brazo', 'Su brazo', 'm', `Centrado en vacío del informe de pesada, en metros desde ${D.datum}`, 0.001, m.brazo),
    campo('piloto', 'Piloto', 'kg', 'Con ropa y cascos', 1, m.piloto), campo('pasajero', 'Pasajero', 'kg', 'Vacío o 0 si vas solo', 1, m.pasajero),
    campo('litros', 'Combustible', 'L', `Lo que llevas al despegar; vacío, los depósitos llenos (${D.cap} L)`, 1, m.litros), campo('equipaje', 'Equipaje', 'kg', `${D.eqMax} kg como mucho`, 1, m.equipaje),
    campo('dens', 'Densidad', 'kg/L', 'De la gasolina: 0,72 es la habitual de la AVGAS y la de automoción; cámbiala si usas otra cifra', 0.01, m.dens)].join('');
  const o = dlg.querySelector('.pesores');
  if (R.sin) { o.innerHTML = `<p class="pesosin">${esc(R.sin)}</p>${D ? `<p class="pesofu">${esc(D.fuente)}</p>` : ''}`; return; }
  o.innerHTML = `<table class="pesotab"><thead><tr><th>Qué</th><th>kg</th><th>brazo m</th><th>momento</th></tr></thead><tbody>${R.filas.map(f => `<tr><td>${esc(f[0])}</td><td>${n1(f[1])}</td><td>${n3(f[2])}</td><td>${n1(f[1] * f[2])}</td></tr>`).join('')}
    <tr class="tot"><td>Al despegar</td><td>${n1(R.des.kg)}</td><td>${n3(R.des.cg)}</td><td>${n1(R.des.mom)}</td></tr><tr class="tot"><td>Sin combustible utilizable</td><td>${n1(R.sec.kg)}</td><td>${n3(R.sec.cg)}</td><td>${n1(R.sec.mom)}</td></tr></tbody></table>
    ${grafico(R)}<p class="${R.ok ? 'pesook' : 'pesomal'}">${R.ok ? `Dentro de límites: ${n1(R.des.kg)} kg de ${R.D.mtow} kg, centrado de ${n3(Math.min(R.des.cg, R.sec.cg))} a ${n3(Math.max(R.des.cg, R.sec.cg))} m.` : R.avisos.map(esc).join('<br>')}</p>
    <button type="button" class="btn small pesouse" title="Pone esta masa en Ajustes → Mi avión, la que usan el simulador y la pista que hace falta">Usar ${mil(R.des.kg)} kg como masa de vuelo</button>
    <p class="pesofu">${esc(R.D.fuente)} Datum: ${esc(R.D.datum)}. Es una ayuda: lo que vale es el manual y el informe de pesada de tu avión.</p>`;
  o.querySelector('.pesouse').onclick = () => { const kg = Math.round(R.des.kg); if (kg > A().maxima()) return CV().toast('Con más de la masa máxima no se puede usar como masa de vuelo.', 4000); A().ponMasa(kg); CV().simUI?.(true); CV().toast(`Masa de vuelo: ${kg} kg.`, 2500); };
}
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja pesodlg'}); document.body.append(dlg);
    dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Peso y centrado</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
      <p class="pesocab">Avión: <b class="pesoav"></b> <small>(se cambia en Ajustes → Mi avión)</small></p><div class="pesoin"></div><div class="pesores"></div>`;
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.v2x')) dlg.close(); }); dlg.addEventListener('keydown', e => e.stopPropagation());
    dlg.addEventListener('change', e => { const k = e.target.dataset?.pk; if (!k) return; const v = e.target.value === '' ? null : +e.target.value; pon(k, Number.isFinite(v) ? v : null); pinta(); });
  }
  pinta(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
// para el briefing en PDF: líneas de texto, o null si no se ha rellenado
function resumen() {
  const R = calcula(); if (R.sin) return null;
  return {lineas: [`${A().actual.nombre}. Al despegar: ${n1(R.des.kg)} kg (máximo ${R.D.mtow} kg), centrado ${n3(R.des.cg)} m. Sin combustible utilizable: ${n1(R.sec.kg)} kg, centrado ${n3(R.sec.cg)} m. Límites ${n3(R.D.lim[0])}–${n3(R.D.lim[1])} m desde ${R.D.datum}.`,
    R.filas.map(f => `${f[0]}: ${n1(f[1])} kg a ${n3(f[2])} m`).join(' · ') + ` (combustible: ${R.litros} L a ${R.m.dens.toFixed(2).replace('.', ',')} kg/L).`, R.ok ? 'Dentro de límites.' : ''].filter(Boolean), avisos: R.avisos};
}
CV().peso = {abre, calcula, resumen, DATOS};
}
