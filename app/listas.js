{
// Listas de chequeo por fases, para escuela: se eligen las que se quieren usar y, en el simulador, salen solas cuando toca. Los puntos del despegue
// se hacen antes de meter gases: hasta acabarlos no se despega. Lo que el simulador sabe (flaps, combustible, temperaturas…) lo comprueba de verdad.
// Los valores salen del avión elegido (aeronaves.js); los puntos siguen el manual del A-32 y valen para cualquier ultraligero de tres ejes. Se pueden editar.
const CV = () => window.CV, KEY = 'pistalibre-listas', esc = t => CV().esc(t);
const F = () => CV().aeronaves.actual, V = k => CV().uv.txt(k), S = () => CV().simEstado?.();
const flapsDesp = () => { const s = S(), lim = F().flapsViento; return s?.w && lim && s.w.kt > lim ? 0 : 1; };
// con el riesgo de hielo que da la previsión donde está el avión (hielo.js)
const calef = () => { const k = CV().hielo?.ahora?.()?.carb; return !k ? 'según haga falta' : k.n >= 2 ? 'puesta antes de reducir, si la llevas: hay riesgo de hielo' : 'según haga falta: ahora, poco riesgo'; };
const nf = n => n ? `en ${n}` : 'arriba', maxF = n => F().flaps[n]?.vfe;
const pf = n => ({ve: s => s.flap === n, mal: s => s.flap < n && s.ias > maxF(n) ? `Están ${nf(s.flap)}, y vas a ${V(s.ias)}: para sacarlos, menos de ${V(maxF(n))}` : `Están ${nf(s.flap)}`, haz: [`Aplicar: flaps ${n}`, () => { for (let i = 0; i < 3 && (S()?.flap ?? n) !== n; i++) CV().simFlaps(Math.sign(n - S().flap)); }]});
// el combustible: los litros que lleva y, en tierra, cambiarlos sin salir de la lista
const cap = () => F().combustible, litros = () => S()?.mot ? Math.round(S().mot.comb) : null, verLit = {lit: 1};
const lleno = {lit: 1, ve: s => (s.mot?.comb ?? 99) > 12, mal: s => `Solo quedan ${Math.round(s.mot.comb)} L`, haz: ['Aplicar: llenar los depósitos', () => S()?.suelo && CV().simMotor?.llena()]};
const dosT = () => !!F().rpm.dosT;      // (el 582: dos tiempos, aceite mezclado con la gasolina y otros límites)
const caliente = (k, m, n) => ({ve: s => (s.mot?.[k] ?? 99) >= m, mal: s => `Está a ${Math.round(s.mot[k])} °C`, haz: ['Aplicar: motor caliente', () => CV().simMotor?.calienta()]});
// llevar el avión a una velocidad: no es de golpe, así que el punto espera y se marca solo al llegar
const aVel = v => ({haz: [() => `${S()?.ias > v() ? 'Bajar' : 'Subir'} a ${V(v())}`, () => CV().simVel(v()), 1]}), vFlaps = () => Math.max(Math.ceil(CV().aeronaves.vs(0) * 1.3), F().flaps[1].vfe - 4);
// cada punto: [qué, cómo ha de estar, {ve: lo que comprueba el simulador, mal: qué pasa si no, haz: [botón, qué hace]}]
const L = {
  exterior: {n: 'Inspección exterior', c: 'antes de subir al avión (primer despegue)', tierra: 1, p: () => [['Documentación y meteo', 'a bordo y revisadas'], ['Batería, magnetos y llave', 'cortados, llave fuera'], ['Combustible', 'cantidad vista en los depósitos, sin agua, tapones puestos', lleno],
    ['Aceite y refrigerante', 'niveles correctos'], ['Hélice y capó', 'sin daños, capó cerrado'], ['Alas, montantes y bordes', 'limpios, sin daños ni hielo'], ['Alerones, flaps y cola', 'libres, bisagras y frenados puestos'], ['Ruedas y frenos', 'presión, sin fugas'], ['Pitot y estática', 'funda quitada, limpios'], ['Calzos y amarres', 'quitados']]},
  arranque: {n: 'Antes de arrancar', c: 'ya sentado (primer despegue)', tierra: 1, p: () => [['Pasajero', 'instruido'], ['Asientos y cinturones', 'ajustados y abrochados'], ['Puertas', 'cerradas'], ['Mandos', 'libres y completos'], ['Llaves de combustible', 'abiertas'], ['Freno', 'puesto'], ['Gases', 'ralentí'], ['Estárter', 'puesto si el motor está frío'], ['Zona de la hélice', 'libre: «¡Hélice!»']]},
  calienta: {n: 'Después de arrancar', c: 'con el motor recién arrancado (primer despegue)', tierra: 1, p: () => [...(dosT() ? [] : [['Presión de aceite', 'sube en 10 segundos']]), ['Estárter', 'fuera, poco a poco'], ['Revoluciones', dosT() ? '2000, dos minutos como poco' : 'de 2000 a 2500 para calentar'], ['Radio y transpondedor', 'encendidos, frecuencia puesta'], ['Altímetro', 'reglado con el QNH o a la elevación del campo'], ['Luces', 'encendidas']]},
  rodaje: {n: 'Antes de rodar', c: 'antes de moverte (primer despegue)', tierra: 1, p: () => [['Viento y pista en uso', 'conocidos'], ['Camino', 'libre'], ['Freno', 'quitado y probado al empezar a rodar'], ['Pedales y dirección', 'responden'], ['Instrumentos de rumbo y bola', 'se mueven bien al girar'], ['Alerones', 'hacia el viento cruzado']]},
  motor: {n: 'Prueba de motor', c: 'en el punto de espera (primer despegue)', tierra: 1, p: () => [['Freno', 'puesto, nadie detrás'], ...(dosT() ? [['Temperatura del agua', '65 °C o más', caliente('tw', 64)], ['Gases', '3000 rpm'], ['Encendidos', 'uno y otro: caída de 200 rpm como mucho']] : [['Temperatura del aceite', '50 °C o más', caliente('ta', 50)], ['Temperatura del refrigerante', '60 °C o más', caliente('tw', 60)], ['Gases', '4000 rpm'], ['Encendidos', 'uno y otro: caída de 300 rpm como mucho, y no más de 115 entre ellos'], ['Presión de aceite', 'entre 2 y 5 bar']]), ['Calefacción del carburador', 'probada y fuera, si la lleva'], ['Ralentí', `estable, ${F().rpm.ralenti} rpm o más`]]},
  despegue: {n: 'Antes de despegar', c: 'en cada despegue: hasta acabarla no se despega', tierra: 1, siempre: 1, on: 1, p: () => [['Mandos', 'libres y completos'], ['Compensador', 'en posición de despegue'], ['Flaps', `en ${flapsDesp()}${flapsDesp() ? '' : ', por el viento'}`, pf(flapsDesp())], ['Combustible', 'suficiente, llaves abiertas', lleno], ['Temperaturas y presiones', 'en verde', {ve: s => (s.mot?.ta ?? 99) >= 50 && (s.mot?.tw ?? 99) >= 60, mal: s => `${s.mot.ta == null ? 'Agua' : `Aceite a ${Math.round(s.mot.ta)} °C y agua`} a ${Math.round(s.mot.tw)} °C: está frío`, haz: ['Aplicar: motor caliente', () => CV().simMotor?.calienta()]}],
    ['Cinturones y puertas', 'abrochados y cerradas'], ['Plan si falla el motor', `morro abajo, ${V(CV().aeronaves.mejorPlaneo())} y al frente`], ['Pista y final', 'libres; llamada hecha']]},
  alineado: {n: 'En pista, alineado', c: 'después de la anterior, en cada despegue', tierra: 1, siempre: 1, p: () => [['Rumbo', 'coincide con el de la pista'], ['Manga', 'viento comprobado'], ['Hora', 'apuntada'], ['Gases', `a fondo; rotación a ${V(F().vr)}`]]},
  subida: {n: 'Después de despegar', c: 'al pasar de 300 ft', on: 1, p: () => [['Velocidad', `${V(F().vy)} o más, subiendo`, {ve: s => s.ias >= F().vx - 3, mal: s => `Llevas ${V(s.ias)}`, ...aVel(() => F().vy)}], ['Flaps', 'arriba, despacio', pf(0)], ['Motor', `por debajo de ${F().rpm.continuo} rpm en cuanto se pueda; temperaturas en verde`], ['Tráfico', 'vigilado']]},
  crucero: {n: 'Crucero', c: 'al nivelar por encima de 1000 ft', p: () => [['Gases', 'de crucero', {ve: s => (s.mot?.rpm ?? 0) <= F().rpm.continuo + 20, mal: s => `Llevas ${Math.round(s.mot.rpm / 10) * 10} rpm`}], ['Compensador', 'ajustado'], ['Temperaturas y presiones', 'en verde'], ['Combustible', 'consumo y autonomía según lo previsto; depósitos igualados', verLit], ['Rumbo y hora', 'comprobados con el plan'], ['Altímetro', 'reglado']]},
  aprox: {n: 'Antes de entrar en el circuito', c: 'al dirigirte al circuito', p: () => [['Información del campo', 'viento, pista y tráfico'], ['Radio', 'frecuencia del campo puesta y llamada hecha'], ['Altímetro', 'reglado'], ['Altitud', 'la de circuito o la de cruce'], ['Combustible', 'suficiente, llaves abiertas', verLit], ['Cinturones', 'ajustados']]},
  aterriza: {n: 'Antes de aterrizar', c: 'en el viento en cola, en cada vuelta', on: 1, siempre: 1, p: () => [['Velocidad', `por debajo de ${V(F().flaps[1].vfe)} para sacar flaps`, {ve: s => s.ias <= F().flaps[1].vfe, mal: s => `Llevas ${V(s.ias)}`, ...aVel(vFlaps)}], ['Flaps', `1 en viento en cola; después, ${F().circ.flapFin}`], ['Calefacción del carburador', calef()], ['Frenos', 'sueltos'], ['Cinturones', 'abrochados'], ['Pista', 'libre, viento comprobado'], ['Velocidad en final', V(F().circ.vFin)]]},
  aire: {n: 'Motor y al aire', c: 'si se frustra la toma', p: () => [['Gases', 'a fondo, con suavidad'], ['Morro', `nivelado hasta ${V(F().vx)}, y a subir`], ['Flaps', 'a 1; arriba con altura'], ['Radio', '«motor y al aire»']]},
  libre: {n: 'Pista libre', c: 'parado después de aterrizar', tras: 1, p: () => [['Pista', 'libre, avisado por radio'], ['Flaps', 'arriba', pf(0)], ['Calefacción del carburador', 'fuera'], ['Luces y transpondedor', 'según el campo'], ['Hora de llegada', 'apuntada']]},
  parada: {n: 'Parada de motor', c: 'después de la anterior', tras: 1, p: () => [['Freno', 'puesto'], ['Gases', 'ralentí, dejar que se enfríe'], ['Radio y equipos', 'apagados'], ['Encendidos', 'cortados'], ['Batería', 'cortada, llave fuera'], ['Combustible', 'llaves cerradas'], ['Calzos y amarres', 'puestos'], ['Horas y combustible', 'anotados']]},
  fallo: {n: 'Fallo de motor', c: 'si se para en vuelo', on: 1, ya: 1, p: () => [['Velocidad', V(CV().aeronaves.mejorPlaneo()), {ve: s => Math.abs(s.ias - CV().aeronaves.mejorPlaneo()) < 8, mal: s => `Llevas ${V(s.ias)}`, ...aVel(() => CV().aeronaves.mejorPlaneo())}], ['Campo', 'elegido, con el viento de cara'], ['Si hay altura: combustible, encendidos y arranque', 'intentado'], ['Socorro', 'MAYDAY en la frecuencia en uso o en 121,5'], ['Combustible y encendidos', 'cortados antes de tocar'], ['Cinturones', 'apretados'], ['Flaps', 'todos, con el campo asegurado']]}};
const st = Object.assign({on: Object.fromEntries(Object.entries(L).filter(([, x]) => x.on).map(([k]) => [k, 1])), voz: true, para: false, txt: {}}, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })());
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st));
// los puntos de una lista: los de serie o los que haya escrito el usuario (uno por línea, «qué | cómo»); si el nombre coincide, se sigue comprobando
function puntos(k) {
  const B = L[k].p(); if (!st.txt[k]) return B;
  return st.txt[k].split('\n').map(x => x.trim()).filter(Boolean).map(x => { const [a, ...b] = x.split('|').map(y => y.trim()), o = B.find(y => y[0] === a); return [a, b.join(' ') || 'comprobado', o?.[2]]; });
}
let el = null, act = null, cola = [], fin = null, vista = 'lista', paro = false, edita = null;

// ---------- hacer una lista ----------
const di = t => { if (st.voz) CV().voz?.di(t, {tipo: 'lista', sinSub: !!el && !el.hidden}); };
// lo que no cumple el punto en el que se está, según el simulador ('' si cumple o no se puede saber)
const falta = () => { const c = act?.P[act.i]?.[2], s = S(); return c?.ve && s && !c.ve(s) ? c.mal(s) : ''; };
const lee = () => { const p = act?.P[act.i]; if (p) di(`${p[0]}: ${p[1].replace(/kt\b/g, 'nudos').replace(/km\/h/g, 'kilómetros por hora')}.${p[2]?.lit && litros() != null ? ` Llevas ${litros()} litros.` : ''}`); };
function empieza(ks, alAcabar, aMano) {
  ks = ks.filter(k => L[k]); if (!ks.length) return alAcabar?.();
  if (act && !alAcabar && !aMano && !L[ks[0]].ya) { cola.push(...ks.filter(k => k !== act.k && !cola.includes(k))); return; }
  if (act && L[ks[0]].ya) cola = []; fin = alAcabar || (act && L[ks[0]].ya ? null : fin); cola = ks.slice(1); pon(ks[0]);
  if ((CV().simX?.x || 1) > 1) CV().simX.pon(1);                   // con el tiempo acelerado no daría tiempo a hacerla
  if (st.para && S() && !S().suelo && !CV().simPausado()) { CV().simPausa?.(true); paro = true; }
}
function pon(k) { act = {k, P: puntos(k), i: 0, e: []}; vista = 'lista'; abre(); di(`Lista: ${L[k].n}.`); lee(); }
function siguiente() {
  const x = cola.shift(); if (x) return pon(x);
  act = null; const f = fin; fin = null; if (paro) { paro = false; CV().simPausa?.(false); }
  if (el) el.hidden = true; f?.();
}
function ponLit(v) { if (!S()?.suelo) return; CV().simMotor.pon(v); if (v > cap()) CV().toast(`Caben ${cap()} L.`, 3000); act.aviso = null; pinta(); }
function marca(i, igual) {
  if (!act || i !== act.i) return; const p = act.P[i], c = p[2], s = S();
  if (c?.ve && s && !igual && !c.ve(s)) { act.aviso = c.mal(s); di(act.aviso); pinta(); const a = el?.querySelector('.lca'); a?.classList.add('toca'); return; }
  act.e[i] = igual ? 'x' : 'ok'; act.aviso = null; act.i++;
  if (act.i >= act.P.length) { const n = L[act.k].n; di('Lista completa.'); CV().toast(`✓ ${n}: completa${act.e.includes('x') ? ', con puntos sin cumplir' : ''}.`, 3000); return siguiente(); }
  lee(); pinta();
}
// antes de despegar (lo llama el simulador): si hay listas de tierra elegidas, primero se hacen y luego se despega. true: que espere
let hechas = false, listo = false;      // listo: la de antes de despegar ya está hecha en esta parada; no se repite hasta el siguiente despegue
function antes(despega) {
  if (listo) return false;
  const ks = Object.keys(L).filter(k => L[k].tierra && st.on[k] && (L[k].siempre || !hechas)); if (!ks.length) return false;
  if (act && fin) {
    if (el && (el.hidden || el.classList.contains('oculto'))) { act = null; cola = []; fin = null; listo = true; return false; }   // la cerraste con la ✕: no la quieres; a volar
    abre(); return true; }
  empieza(ks, () => { hechas = listo = true; despega(); }, true); return true;
}

// ---------- cuándo salen ----------
let e0 = null;
setInterval(() => {
  const s = S(); if (!s) { if (act && !act.mano) { act = null; cola = []; fin = null; if (el) el.hidden = true; } e0 = null; listo = false; return; }
  if (CV().simPausado()) return;
  const e = e0 || (e0 = {suelo: s.suelo, h: null, dicho: {}, fase: '', nivel: 0, ap: {}}), pide = k => { if (st.on[k]) empieza([k]); };
  if (e.suelo && !s.suelo) Object.assign(e, {h: s.alt, dicho: {}, nivel: 0});
  e.suelo = s.suelo; if (!s.suelo) listo = false;
  const una = k => { if (!e.dicho[k]) { e.dicho[k] = 1; pide(k); } }, fase = s.fase || '';
  if (!s.suelo) {
    if (e.h != null && s.alt > e.h + 300) una('subida');
    e.nivel = Math.abs(s.vs) < 150 ? e.nivel + 1 : 0; if (e.h != null && s.alt > e.h + 1000 && e.nivel > 12 && !fase) una('crucero');
    if (/^hacia (la vertical|la entrada|la final)/.test(fase) || s.to && s.leg != null && s.leg >= (CV().guia.ruta?.pts?.length || 9) - 2 && s.to.nm < 8) una('aprox');
    if (fase !== e.fase) { if (fase === 'viento en cola' || fase === 'final larga') pide('aterriza'); else if (fase === 'motor y al aire') pide('aire'); }
    if (s.mot && (s.mot.comb <= 0 || s.mot.parado && !CV().cursillo?.on)) una('fallo');
    e.tierra = false;
  } else if (e.h != null && s.gs < 1 && !e.tierra && !s.tyd) { e.tierra = true; e.h = null; if (st.on.parada) hechas = false; const ks = Object.keys(L).filter(k => L[k].tras && st.on[k]); if (ks.length) empieza(ks); }
  e.fase = fase;
  if (act?.va) { if (act.vaI !== act.i) act.va = 0; else if (!falta()) { act.va = 0; marca(act.i); } else if (Date.now() - act.va > 90e3) { act.va = 0; pinta(); } }
  if (act && el && !el.hidden) for (const b of el.querySelectorAll('.lclit b')) if (b.textContent !== `${litros()} L`) b.textContent = `${litros()} L`;
  if (act && el && !el.hidden && vista === 'lista' && !edita && falta() !== act.visto) {
    // si sigue sin cumplir y solo cambia la cifra, se cambia el texto y ya: redibujar el botón bajo el dedo se comería el toque
    const n = falta(), t = el.querySelector('.lca b'); if (n && t) { act.visto = n; t.textContent = `⚠ ${n}.`; } else { if (!n) act.aviso = null; pinta(); }
  }
}, 1000);

// ---------- la ventana ----------
function abre() { crea(); el.hidden = false; el.classList.remove('min', 'oculto'); pinta(); }
function crea() {
  if (el) return; el = Object.assign(document.createElement('div'), {className: 'tpanel listawin', hidden: true});
  el.innerHTML = `<div class="thead"><b class="ttl">✅ Listas</b><span class="tsum"></span><button type="button" class="tmin" aria-expanded="true" aria-label="Minimizar" title="Minimizar">▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con ✅ Listas)" aria-label="Ocultar esta ventana">✕</button></div><div class="tbody nodrag"></div>`;
  CV().map.getContainer().append(el); CV().movible(el, '.thead');
  const m = el.querySelector('.tmin'); m.onclick = () => { const v = el.classList.toggle('min'); m.textContent = v ? '▴' : '▾'; m.setAttribute('aria-expanded', String(!v)); };
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-l]'); if (!b) return; const k = b.dataset.l, v = b.dataset.v;
    if (k === 'lit') ponLit(litros() + +v);
    else if (k === 'ok') marca(+v); else if (k === 'igual') marca(act.i, true); else if (k === 'haz' && act.P[act.i][2].haz[2]) { act.va = Date.now(); act.vaI = act.i; act.P[act.i][2].haz[1](); pinta(); }
    else if (k === 'haz') { act.P[act.i][2].haz[1](); setTimeout(() => marca(act.i), 60); }
    else if (k === 'salta') { CV().toast(`${L[act.k].n}: sin acabar.`, 2500); siguiente(); }
    else if (k === 'cfg') { vista = 'cfg'; edita = null; pinta(); } else if (k === 'volver') { vista = 'lista'; edita = null; pinta(); }
    else if (k === 'hacer') { fin = null; cola = []; empieza([v], null, true); act.mano = true; }
    else if (k === 'edita') { edita = v; pinta(); } else if (k === 'serie') { delete st.txt[v]; guarda(); edita = null; pinta(); }
    else if (k === 'guarda') { const t = el.querySelector('.lctx').value.trim(), s0 = L[v].p().map(p => `${p[0]} | ${p[1]}`).join('\n'); if (t && t !== s0) st.txt[v] = t; else delete st.txt[v]; guarda(); edita = null; pinta(); }
  });
  el.addEventListener('keydown', ev => { if (ev.target.matches('.lclt')) { ev.stopPropagation(); if (ev.key === 'Enter') ev.target.blur(); } });
  el.addEventListener('change', ev => { const t = ev.target; if (t.matches('.lclt')) { if (t.value.trim() === '') return pinta(); return ponLit(+t.value); } if (t.dataset.on) { if (t.checked) st.on[t.dataset.on] = 1; else delete st.on[t.dataset.on]; } else if (t.dataset.op) st[t.dataset.op] = t.checked; else return; guarda(); });
  L_stop(el);
}
const L_stop = x => { window.L.DomEvent.disableClickPropagation(x); window.L.DomEvent.disableScrollPropagation(x); };
function pinta() {
  if (!el) return; const c = el.querySelector('.tbody'), sum = el.querySelector('.tsum');
  if (edita) {
    c.innerHTML = `<p class="lch"><b>${esc(L[edita].n)}</b></p><p class="hint">Un punto por línea: qué se comprueba, una barra | y cómo ha de estar.</p><textarea class="lctx" rows="11" spellcheck="false">${esc(puntos(edita).map(p => `${p[0]} | ${p[1]}`).join('\n'))}</textarea>
      <div class="lcb"><button type="button" class="btn small" data-l="guarda" data-v="${edita}">Guardar</button><button type="button" class="btn small ghost" data-l="serie" data-v="${edita}">La de serie</button><button type="button" class="btn small ghost" data-l="cfg">Cancelar</button></div>`; return; }
  if (vista === 'cfg' || !act) {
    sum.textContent = ''; c.innerHTML = `<p class="hint">Marca las que quieres usar. En el simulador salen solas cuando toca; tócalas para hacerlas ahora.</p>
      ${Object.entries(L).map(([k, x]) => `<div class="lcr"><input type="checkbox" data-on="${k}" ${st.on[k] ? 'checked' : ''} aria-label="Usar: ${esc(x.n)}"><button type="button" data-l="hacer" data-v="${k}"><b>${esc(x.n)}${st.txt[k] ? ' ✎' : ''}</b><small>${esc(x.c)}</small></button><button type="button" class="lce" data-l="edita" data-v="${k}" title="Cambiar los puntos" aria-label="Cambiar los puntos de ${esc(x.n)}">✎</button></div>`).join('')}
      <label class="lco"><input type="checkbox" data-op="voz" ${st.voz ? 'checked' : ''}> Leer cada punto en voz alta</label><label class="lco"><input type="checkbox" data-op="para" ${st.para ? 'checked' : ''}> Parar el simulador mientras hago una lista en vuelo</label>
      ${act ? '<div class="lcb"><button type="button" class="btn small" data-l="volver">Volver a la lista</button></div>' : ''}<p class="hint">Son para aprender y practicar. En tu avión, usa las de su manual.</p>`; return; }
  sum.textContent = `${act.i} de ${act.P.length}`; const p = act.P[act.i], k = p[2], no = act.visto = falta();
  // lo que no cumple va dentro del propio punto, con su botón: debajo de la lista quedaba fuera de la vista
  const arregla = no ? `<div class="lca" role="alert"><b>⚠ ${esc(no)}.</b><span>${k.haz && act.va ? '<em class="lcva" role="status">En ello: se marca solo al llegar</em>' : k.haz ? `<button type="button" class="btn small lcap" data-l="haz" title="Lo pone el simulador y pasa al punto siguiente">${esc(typeof k.haz[0] === 'function' ? k.haz[0]() : k.haz[0])}</button>` : ''}<button type="button" class="btn small ghost" data-l="igual" title="Dejarlo como está y pasar al punto siguiente">Seguir así</button></span></div>` : '';
  const lt = q => q[2]?.lit && litros() != null ? `<em class="lclit">Llevas <b>${litros()} L</b> de ${cap()}</em>` : '';
  const cambia = k?.lit && litros() != null && S().suelo ? `<div class="lcfu"><button type="button" data-l="lit" data-v="-5" title="5 litros menos" aria-label="5 litros menos">−5</button><button type="button" data-l="lit" data-v="-1" title="1 litro menos" aria-label="1 litro menos">−</button><label><input type="number" inputmode="numeric" class="lclt" min="0" max="${cap()}" value="${litros()}" aria-label="Litros en los depósitos" title="Los litros que hay en los depósitos, hasta ${cap()}"> L</label><button type="button" data-l="lit" data-v="1" title="1 litro más" aria-label="1 litro más">+</button><button type="button" data-l="lit" data-v="5" title="5 litros más" aria-label="5 litros más">+5</button></div>` : '';
  c.innerHTML = `<p class="lch"><b>${esc(L[act.k].n)}</b><button type="button" data-l="cfg" title="Elegir y cambiar las listas" aria-label="Elegir y cambiar las listas">⚙</button></p><progress max="${act.P.length}" value="${act.i}"></progress>
    <ol class="lcl">${act.P.map((q, i) => `<li class="${i < act.i ? (act.e[i] === 'x' ? 'mal' : 'ok') : i === act.i ? 'ya' : ''}"><button type="button" data-l="ok" data-v="${i}"${i === act.i ? '' : ' disabled'}><i>${i < act.i ? (act.e[i] === 'x' ? '✕' : '✓') : ''}</i><span><b>${esc(q[0])}</b><small>${esc(q[1])}</small>${lt(q)}</span></button>${i === act.i ? cambia + arregla : ''}</li>`).join('')}</ol>
    <div class="lcb"><button type="button" class="btn lcok" data-l="ok" data-v="${act.i}">✓ Comprobado</button><button type="button" class="btn small ghost" data-l="salta">Dejarla</button></div>`;
  el.querySelector('li.ya')?.scrollIntoView({block: 'nearest'});
}
CV().listas = {antes, abre() { if (el && !el.hidden && !el.classList.contains('oculto') && !act) { el.hidden = true; return; } if (!act) vista = 'cfg'; abre(); }, hacer: k => empieza([k], null, true), get activa() { return act && {k: act.k, i: act.i, n: act.P.length, aviso: act.aviso}; }, get st() { return st; }, L};
}
