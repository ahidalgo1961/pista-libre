{
// «Mi perfil de piloto»: licencias, habilitaciones, fechas y lo que lleva el avión. Con eso se sabe qué rutas puede hacer (lo pidió Agustín, 27/12/2026: junto con la aeronave, define las rutas posibles,
// técnica y legalmente). Lo usan «Ruta óptima» (qué espacios puede cruzar), la revisión de la ruta y la IA.
// - Lo pone el piloto y se queda en este aparato. No se piden números de licencia ni nada que identifique. A la IA solo le llega el resultado (qué licencias y qué puede), nunca las fechas ni lo del médico.
// - Lo que no se ha puesto no se supone: sale «sin decir», y entonces la app no prohíbe ni permite nada.
// - Nombres y reglas, comprobados el 27/12/2026 en AESA (circulares LIC-ULM-CI01 ed. 2 y CI02 ed. 1, preguntas frecuentes del RD 182/2026, página «Licencia de piloto de ULM») y EASA (Parte FCL):
//   · Licencia: lo que se tiene (de piloto de ULM; LAPL, PPL, CPL, ATPL). Habilitación: lo que va anotado en ella (MAF, DCG, AG, H, HD y RTC en la de ULM; clase SEP y vuelo nocturno en la FCL).
//   · La de ULM es nacional (RD 123/2015): los ULM y los de construcción por aficionado quedan fuera de EASA: anexo I del Reglamento (UE) 2018/1139 (antes, anexo II del 216/2008) y, para los ULM de hasta 600 o 650 kg, su art. 2.8. No hay licencia europea de ULM;
//     que con una FCL se pueda volar un ULM lo permite la norma española, no EASA, y vale en España. Las FCL son europeas (Reglamento (UE) 1178/2011); «(A)» es avión. La MPL no está: AESA no la nombra entre las que valen para volar un ULM.
//   · Con licencia FCL se vuela un ULM si se pueden ejercer sus atribuciones, con clase equivalente (para MAF, SEP) y un vuelo de una hora con instructor de ULM.
//   · Construcción por aficionado: con LAPL o PPL no hace falta la de ULM; con la de ULM, solo si cumple como ULM (RD 765/2022, art. 1), y entonces con las limitaciones de un ULM.
//   · Con solo la licencia de ULM no se entra en espacio controlado. Con una FCL, sí, si la aeronave está equipada.
// Si cambia la norma, se cambia aquí, en reglas().
const CV = () => window.CV, K = 'pistalibre-piloto', esc = s => CV().esc(String(s ?? '')), HOY = () => new Date(CV().ahora?.() || Date.now());
const lee = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ }; let P = lee(), dlg = null; const hay = () => ['ulm', 'ue', 'av'].some(k => P[k]);
const guarda = () => { try { localStorage.setItem(K, JSON.stringify(P)); } catch (e) { CV().toast(`No se ha podido guardar tu perfil: ${e.message}`, 5000, {ojo: 1}); } };
const fecha = t => { const m = String(t || '').match(/^(\d{4})-(\d\d)-(\d\d)$/); return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59) : null; }, dma = d => d.toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric'});
const UE = {lapl: 'LAPL(A)', ppl: 'PPL(A)', cpl: 'CPL(A)', atpl: 'ATPL(A)'}, AV = {ulm: 'ULM', afi: 'Construcción por aficionado', cert: 'Avión certificado'};
const TIPO = {MAF: 'multiejes de ala fija', DCG: 'pendular', AG: 'autogiro', H: 'helicóptero', HD: 'hidro'};

// ---------- lo que se puede ----------
// p: el perfil; cuando: el día del vuelo. Cada respuesta: {v: 'si' | 'no' | '?', por: el motivo}
const r3 = (v, por) => ({v, por});
function reglas(p = P, cuando = HOY()) {
  const ue = p.ue && p.ue !== 'no', nue = UE[p.ue], ulm = p.av === 'ulm', afi = p.av === 'afi', hab = p.hab || [], tipos = hab.filter(h => TIPO[h]), L = [], pasa = k => { const d = fecha(p[k]); return !!d && d < cuando; };
  // ¿puede ejercer hoy su licencia FCL en un avión de clase SEP?
  const clase = !p.ue ? r3('?', 'Di si tienes licencia FCL (LAPL, PPL…).') : !ue ? r3('no', 'No tienes licencia FCL (LAPL, PPL…).')
    : p.sep === 'no' ? r3('no', `Tu ${nue} no tiene la clase SEP.`) : p.ue !== 'lapl' && pasa('sepf') ? r3('no', `Tu habilitación de clase SEP caducó el ${dma(fecha(p.sepf))}.`)
    : p.ue === 'lapl' && p.recl === 'no' ? r3('no', 'Te falta la experiencia reciente de la LAPL(A).') : p.sep !== 'si' ? r3('?', 'Di si tienes la clase SEP.') : r3('si', `Con tu ${nue}, clase SEP.`);
  // con la licencia de piloto de ULM
  const t = afi ? 'MAF' : p.tipo, nac = !p.ulm ? r3('?', 'Di si tienes la licencia de piloto de ULM.') : p.ulm === 'no' ? r3('no', 'No tienes la licencia de piloto de ULM.') : !t ? r3('?', 'Di de qué tipo es tu ULM.') : !tipos.length ? r3('?', 'Marca las habilitaciones de tu licencia de ULM.')
    : !hab.includes(t) ? r3('no', `Tu licencia de ULM no tiene la habilitación ${t} (${TIPO[t]}).`) : pasa('ulmf') ? r3('no', `Tu habilitación ${t} caducó el ${dma(fecha(p.ulmf))}.`) : p.reciente === 'no' ? r3('no', 'Te falta la experiencia reciente de ULM: 12 horas, 12 despegues y 12 aterrizajes en 24 meses, o una verificación de competencia.') : r3('si', `Con tu licencia de piloto de ULM, habilitación ${t}.`);
  // con la FCL, según lo que sea la aeronave
  const eq = !ulm || clase.v === 'no' ? clase : !t ? r3('?', 'Di de qué tipo es tu ULM.') : t !== 'MAF' ? r3('?', `Con una licencia de avión, AESA solo dice que se vuela un ULM MAF, y con clase SEP. Para un ULM ${t}, pregúntaselo.`) : clase;
  const fcl = !ulm || eq.v !== 'si' ? eq : p.hora === 'si' ? r3('si', `${eq.por} Y el vuelo de una hora con un instructor de ULM.`) : r3(p.hora === 'no' ? 'no' : '?', `Con tu ${nue} puedes volar un ULM tras un vuelo de al menos una hora con un instructor de ULM.`);
  const una = (a, b) => a.v === 'si' ? a : b.v === 'si' ? b : a.v === '?' || b.v === '?' ? r3('?', (p.ulm === 'si' || !ue ? a.v === '?' ? a : b : b.v === '?' ? b : a).por) : r3('no', p.ulm === 'si' && ue ? `${a.por} ${b.por}` : ue ? b.por : a.por);
  const como = p.asim === 'si' ? nac : r3(p.asim === 'no' ? 'no' : '?', p.asim === 'no' ? 'No cumple como ULM: hace falta una licencia FCL (LAPL, PPL…).' : 'Di si tu avión cumple como ULM.');
  let lic = !p.av ? r3('?', 'Di qué es tu aeronave.') : ulm ? una(nac, fcl) : afi ? fcl.v === 'si' ? r3('si', `${fcl.por} Sin volar sobre poblaciones ni reuniones de gente al aire libre.`) : p.ulm === 'no' ? fcl : una(como, fcl) : clase.v === 'no' && !ue ? r3('no', 'La licencia de piloto de ULM no vale para un avión certificado: hace falta LAPL(A), PPL(A), CPL(A) o ATPL(A).') : clase;
  // espacio controlado (clases B a E): licencia FCL que se pueda ejercer, competencia lingüística para la radio (FCL.055) y el equipo que pida el espacio
  const ctl = !p.av ? r3('?', 'Di qué es tu aeronave.') : lic.v === 'no' ? r3('no', lic.por) : eq.v === 'no' ? r3('no', ue ? eq.por : 'Con la licencia de piloto de ULM no se entra, salvo permiso especial de AESA: hace falta una FCL (LAPL, PPL…).') : p.radio === 'no' ? r3('no', 'Tu aeronave no lleva radio.') : p.cl === 'no' || pasa('clf') ? r3('no', p.cl === 'no' ? 'No tienes anotada la competencia lingüística, que se pide para usar la radio.' : `Tu competencia lingüística caducó el ${dma(fecha(p.clf))}.`)
    : eq.v === '?' ? eq : lic.v === '?' ? lic : p.radio !== 'si' ? r3('?', 'Di si tu aeronave lleva radio.') : p.cl !== 'si' ? r3('?', 'Di si tienes la competencia lingüística.') : r3('si', `Tienes ${nue} y radio. Pide autorización, y mira qué equipo exige ese espacio.`);
  const xp = p.xp === 'no' ? 'Tu aeronave no lleva transpondedor, y muchos espacios controlados lo piden.' : '';
  // de noche: habilitación de vuelo nocturno (FCL.810) y aeronave equipada
  const noc = !p.av || !p.ue ? r3('?', 'Di qué es tu aeronave y si tienes licencia FCL.') : !ue ? r3('no', 'Hace falta una licencia FCL con la habilitación de vuelo nocturno.') : eq.v === 'no' ? eq : p.noche === 'no' ? r3('no', 'No tienes la habilitación de vuelo nocturno.') : p.luces === 'no' ? r3('no', 'Tu aeronave no está equipada para la noche.') : p.noche !== 'si' || p.luces !== 'si' ? r3('?', 'Di si tienes la habilitación de vuelo nocturno y si tu aeronave está equipada.') : eq.v === '?' ? eq : r3('si', 'Tienes la habilitación y la aeronave equipada. La ruta óptima, de momento, solo calcula de día.');
  // la radio: con la licencia de ULM, la habilitación de radiofonista (RTC); con la FCL, la competencia lingüística
  const rad = tipos.length && hab.includes('RTC') || p.cl === 'si' && !pasa('clf') ? 'si' : p.ulm === 'si' && tipos.length && (p.ue === 'no' || p.cl === 'no') || p.ulm === 'no' && p.cl === 'no' ? 'no' : '?';
  // por encima de 10.000 ft (ULM): con oxígeno, más de 30 minutos entre 10.000 y 13.000, y siempre por encima
  const alto = !ulm ? null : p.o2 === 'si' ? r3('si', 'Llevas oxígeno: para todos los de a bordo.') : p.o2 === 'no' ? r3('no', 'Sin oxígeno, como mucho 30 minutos entre 10.000 y 13.000 ft, y nunca más arriba.') : r3('?', 'Di si llevas oxígeno.');
  const vence = (k, x, solo) => { const d = fecha(p[k]); if (!d) return; const dias = Math.ceil((d - cuando) / 864e5); if (dias < 1) L.push({n: solo || lic.v === 'no' ? 'mal' : 'ojo', t: `${x}: caducó el ${dma(d)}.`}); else if (dias <= 45) L.push({n: 'ojo', t: `${x}: caduca el ${dma(d)}, en ${dias === 1 ? '1 día' : `${dias} días`}.`}); };
  vence('medico', 'Certificado médico', 1); if (ue && p.ue !== 'lapl') vence('sepf', 'Habilitación de clase SEP'); if (ue) vence('clf', 'Competencia lingüística'); if (p.ulm === 'si') vence('ulmf', 'Habilitación de ULM');
  return {lic, ctl, noc, alto, xp, rad, L};
}
// para la revisión de la ruta: [{n: 'mal' | 'ojo' | 'nd', t}]. o: {cuando, controlado: nombres, radio: nombres (ATZ y RMZ), noche, alto: minutos por encima de 10.000 ft, max: altitud máxima, fuera: sale de España}
function revisa(o) {
  if (!hay()) return []; const r = reglas(P, new Date(o.cuando || HOY())), L = [...r.L]; if (r.lic.v === '?') L.push({n: 'nd', t: `No sé si puedes volar esta aeronave. ${r.lic.por} (Menú → «Mi perfil de piloto».)`}); if (r.lic.v === 'no') L.push({n: 'mal', t: `Según tu perfil no puedes volar esta aeronave. ${r.lic.por}`});
  if (o.controlado && r.lic.v !== 'no') { if (r.ctl.v === 'no') L.push({n: 'mal', t: `La ruta entra en espacio controlado (${o.controlado}) y, según tu perfil, no puedes. ${r.ctl.por}`}); else if (r.ctl.v === '?' && r.lic.v === 'si') L.push({n: 'nd', t: `La ruta entra en espacio controlado (${o.controlado}) y a tu perfil le falta algo para saber si puedes. ${r.ctl.por}`}); else if (r.xp) L.push({n: 'ojo', t: `${r.xp} Esta ruta entra en ${o.controlado}.`}); }
  if (o.radio && r.lic.v !== 'no' && (P.radio === 'no' || r.rad === 'no')) L.push({n: 'mal', t: `La ruta pasa por ${o.radio}, donde hay que hablar por radio, y ${P.radio === 'no' ? 'tu aeronave no la lleva' : 'no tienes la habilitación de radiofonista (RTC) ni la competencia lingüística'}.`});
  if (o.noche && r.noc.v === 'no') L.push({n: 'mal', t: `La ruta tiene parte de noche. ${r.noc.por}`});
  if (r.alto?.v === 'no' && (o.max > 13000 || o.alto > 30)) L.push({n: 'mal', t: o.max > 13000 ? `Subes a más de 13.000 ft sin oxígeno. ${r.alto.por}` : `Vas ${Math.round(o.alto)} minutos por encima de 10.000 ft sin oxígeno. ${r.alto.por}`});
  if (o.fuera && P.av === 'ulm') L.push({n: 'ojo', t: 'La ruta sale de España. Tu perfil se comprueba con la norma española: en otro país mandan las suyas, y a un ULM le puede hacer falta un permiso.'});
  return L;
}
const paraIA = () => { if (!hay()) return null; const r = reglas(), S = {si: 'sí', no: 'no', '?': 'sin decir'}; return {aeronave: P.av ? `${AV[P.av]}${P.av === 'ulm' && P.tipo ? ` ${P.tipo}` : ''}` : 'sin decir', licencia_de_piloto_de_ulm: P.ulm === 'si' ? `sí${P.hab?.length ? `, con ${P.hab.join(', ')}` : ''}` : S[P.ulm] || 'sin decir', licencia_fcl: UE[P.ue] || S[P.ue] || 'sin decir', puede_volar_esta_aeronave: S[r.lic.v], puede_espacio_controlado: S[r.ctl.v], puede_de_noche: S[r.noc.v], puede_usar_la_radio: S[r.rad], transpondedor: {no: 'no', ac: 'A/C', s: 'S'}[P.xp] || 'sin decir', algo_caducado: r.L.some(x => /caducó/.test(x.t))}; };

// ---------- la ventana ----------
const SN = [['si', 'Sí'], ['no', 'No']], RE = [['si', 'Al día'], ['no', 'Me falta']], puesto = (k, v) => k === 'hab' ? !!P.hab?.includes(v) : P[k] === v;
const seg = (k, t, d, ops, nota = '') => `<div class="pifi"><p><b>${t}</b>${d ? `<small>${d}</small>` : ''}${nota ? `<small>${nota}</small>` : ''}</p><div class="roseg" role="group" aria-label="${t}">${ops.map(([v, x]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${puesto(k, v)}" title="${t}: ${TIPO[v] || (v === 'RTC' ? 'radiofonista' : x)}. Otra vez, para dejarlo sin decir">${x}</button>`).join('')}</div></div>`;
const dia = (k, t, d) => `<label class="pifi"><span><b>${t}</b><small>${d}</small></span><input type="date" data-f="${k}" value="${esc(P[k] || '')}" title="${t}: ${d}"></label>`;
const IC = {si: '✓', no: '✕', '?': '–'};
function pinta() {
  if (!dlg) return; const y = dlg.scrollTop, ue = P.ue && P.ue !== 'no', ulm = P.av === 'ulm', r = reglas(), que = (t, x) => `<li class="p${x.v === '?' ? 'n' : x.v}"><i aria-hidden="true">${IC[x.v]}</i><span><b>${t}: ${{si: 'sí', no: 'no', '?': 'falta decirlo'}[x.v]}</b><small>${esc(x.por)}</small></span></li>`;
  dlg.innerHTML = `<div class="hcab"><h2 tabindex="-1" autofocus>Mi perfil de piloto</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div>
    <p>Con tu licencia y lo que lleva tu aeronave, la app sabe por dónde puedes ir. Se guarda solo en este aparato.</p>
    ${hay() ? `<ul class="pipu" aria-label="Lo que puedes hacer, según lo que has puesto">${que('Volar esta aeronave', r.lic)}${que('Entrar en espacio controlado', r.ctl)}${que('Volar de noche', r.noc)}${r.alto ? que('Seguir por encima de 10.000 ft', r.alto) : ''}</ul>${r.L.map(x => `<p class="cxojo">${esc(x.t)}</p>`).join('')}${r.xp && r.ctl.v === 'si' ? `<p class="cxojo">${esc(r.xp)}</p>` : ''}` : ''}
    <h3>Tu aeronave</h3>${seg('av', 'Qué es', 'Lo dicen sus papeles', [['ulm', 'ULM'], ['afi', 'Aficionado'], ['cert', 'Certificado']], 'Aficionado: de construcción por aficionado')}${ulm ? seg('tipo', 'Tipo de ULM', 'La habilitación que pide', Object.entries(TIPO).map(([k]) => [k, k])) : ''}${P.av === 'afi' && P.ulm !== 'no' ? seg('asim', 'Cumple como ULM', 'Por peso, plazas y velocidad de pérdida (RD 765/2022, art. 1)', SN) : ''}${seg('radio', 'Radio', '', SN)}${seg('xp', 'Transpondedor', '', [['no', 'No'], ['ac', 'A/C'], ['s', 'S']])}${seg('luces', 'Equipada para la noche', 'Luces e instrumentos que pide la norma', SN)}${ulm ? seg('o2', 'Oxígeno', 'Para todos los de a bordo', SN) : ''}
    <h3>Licencia de piloto de ultraligero (ULM)</h3>${seg('ulm', 'La tienes', 'Es nacional, de AESA (RD 123/2015): los ULM quedan fuera de EASA y no hay licencia europea de ULM', SN)}${P.ulm === 'si' ? `${seg('hab', 'Habilitaciones', 'Marca todas las que tengas anotadas. MAF: multiejes de ala fija · DCG: pendular · AG: autogiro · H: helicóptero · HD: hidro · RTC: radiofonista', [...Object.keys(TIPO), 'RTC'].map(k => [k, k]))}${seg('reciente', 'Experiencia reciente', '12 horas, 12 despegues y 12 aterrizajes en 24 meses, o verificación de competencia', RE)}${dia('ulmf', 'Caducidad', 'Solo si tu habilitación lleva fecha: las nuevas no caducan')}` : ''}
    <h3>Licencia europea de avión (Parte FCL)</h3>${seg('ue', 'Cuál', 'LAPL: piloto de aeronave ligera · PPL: privado · CPL: comercial · ATPL: transporte de línea aérea', [['no', 'Ninguna'], ...Object.entries(UE)])}${ue ? `${seg('sep', 'Clase SEP', 'Monomotor de pistón', SN)}${P.ue === 'lapl' ? seg('recl', 'Experiencia reciente', 'La que pide la LAPL(A), FCL.140.A', RE) : dia('sepf', 'Clase SEP, hasta', 'La fecha de la habilitación')}${seg('noche', 'Vuelo nocturno', 'La habilitación, FCL.810', SN)}${seg('cl', 'Competencia lingüística', 'Para usar la radio, FCL.055', SN)}${P.cl === 'si' ? dia('clf', 'Competencia, hasta', 'Vacío si es de nivel 6, que no caduca') : ''}${ulm && P.ulm !== 'si' ? seg('hora', 'Vuelo con instructor de ULM', 'El de al menos una hora, para volar un ULM con licencia FCL', SN) : ''}` : ''}
    <h3>Certificado médico</h3>${dia('medico', 'Válido hasta', 'Para ULM y LAPL, clase LAPL o clase 2; para PPL, clase 2')}
    <p class="cxn">Nombres y normas de AESA y EASA, a 27/12/2026: RD 123/2015 y RD 765/2022, con los cambios del RD 182/2026, y Parte FCL. Es una ayuda para aprender y preparar: lo que manda es la norma en vigor y tu licencia.</p>
    <p class="cxn">Si usas la IA, le llega qué licencias tienes y qué puedes hacer; nunca las fechas.</p>${Object.keys(P).length ? '<button type="button" class="cxs pibo" data-a="borra" title="Quitar todo lo que has puesto en tu perfil">Borrar mi perfil</button>' : ''}`;
  dlg.scrollTop = y;
}
function abre() {
  if (!dlg) {
    dlg = Object.assign(document.createElement('dialog'), {className: 'v2hoja cxdlg piloto'}); document.body.append(dlg); dlg.addEventListener('keydown', e => e.stopPropagation()); dlg.addEventListener('close', () => { CV().log?.('piloto', hay() ? 'perfil puesto' : 'perfil vacío'); dispatchEvent(new Event('piloto')); });
    dlg.addEventListener('click', e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close(); const b = e.target.closest('[data-k]');
      if (b) { const {k, v} = b.dataset; if (k === 'hab') { P.hab = puesto(k, v) ? P.hab.filter(h => h !== v) : [...P.hab || [], v]; if (!P.hab.length) delete P.hab; } else if (P[k] === v) delete P[k]; else P[k] = v; guarda(); pinta(); return dlg.querySelector(`[data-k="${k}"][data-v="${v}"]`)?.focus({preventScroll: true}); }
      if (e.target.closest('[data-a=borra]')) { const antes = P; P = {}; localStorage.removeItem(K); pinta(); CV().toast('Perfil borrado.', 6000, {boton: ['Deshacer', () => { P = antes; guarda(); pinta(); }]}); }
    });
    dlg.addEventListener('change', e => { const k = e.target.dataset.f; if (!k) return; if (e.target.value) P[k] = e.target.value; else delete P[k]; guarda(); pinta(); });
  }
  P = lee(); pinta(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
const resumen = () => { if (!hay()) return 'Tus licencias y tu avión: por dónde puedes ir'; const r = reglas(), m = r.L[0]; return m ? m.t : [AV[P.av], P.ulm === 'si' ? `licencia de ULM${P.hab?.length ? ` (${P.hab.join(', ')})` : ''}` : '', UE[P.ue]].filter(Boolean).join(' · '); };
CV().piloto = {abre, hay, reglas, revisa, paraIA, resumen, controlado: () => hay() ? reglas().ctl : {v: '?', por: ''}, get datos() { return {...P}; }};
}
