{
// El primer vuelo guiado (encargo de Agustín, 29/12/2026): a quien abre la app por primera vez se le ofrece un vuelo en el simulador, de Robledillo (LERM) a un campo cercano que elige él.
// Lo vuela el piloto automático, y una tarjeta va contando qué hace el avión en cada momento, señalándolo. Lo que hay que leer con calma para el vuelo («para»); lo demás se lee volando.
// - Es un cursillo más (cursillo.js pone la tarjeta y el aro): se repite desde Menú → «Cursillos». No toca las rutas del piloto ni deja puestos el viento y la hora que usa.
// - Destinos: con pista de sitio conocido (pistas_geo.json) y de 400 m o más, y un camino recto que cabe entre el relieve y el TMA de Madrid (clase A: ahí no se entra en VFR) sin cruzar CTR, zonas
//   prohibidas ni restringidas. techo es la altitud más alta que cabe; pel, las zonas peligrosas (LED) del camino. Comprobado con app/data/espacios.json; lo vigila pruebas/primervuelo.py.
const CV = () => window.CV, {$, ve, modo, H, abierta, cierraDlg, aparta} = CV().cursillo.util;
const DEST = [
  {id: 'ES-0067', n: 'Hiendelaencina', d: 'Hacia la sierra, con una pista larga', alt: 5500, techo: 6400, pel: 1},
  {id: 'ES-0136', n: 'Sigüenza', d: 'Un poco más lejos, con una pista corta', alt: 5500, techo: 6400},
  {id: 'ES-0176', n: 'Guadalix de la Sierra', d: 'Hacia Madrid, por debajo de sus espacios aéreos', alt: 4300, techo: 4400, pel: 1}];
const A = () => CV().byId.LERM, S = () => CV().simEstado?.(), F = () => CV().aeronaves.actual, U = v => CV().uv.txt(v), n0 = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), g3 = v => String(Math.round(v) % 360 || 360).padStart(3, '0');
let D = DEST[0], w0 = null, trf = null, lis = null, dist = 0, salio = 0;
const B = () => CV().byId[D.id], nm = (a, b) => CV().km(a, b) / 1.852, falta = () => S() ? nm(S(), B()) : 0, minutos = d => Math.max(5, Math.round((nm(A(), CV().byId[d.id]) / (F()?.crucero || 100) * 60 + 6)));
const enAire = () => !!S() && !S().suelo, fase = () => S()?.fase || '', llego = () => !!salio && !!S()?.suelo && falta() < 3, espera = async (f, ms = 12000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await new Promise(r => setTimeout(r, 150)); return !!f(); };
const vista = () => ve('.svpanel') || ve('.svbox'), numeros = () => ve('.v2vals') || ve('.svover') || ve('.svbox'), planta = () => ve('.esmap');

// cambia algo solo para este vuelo: lo guardado se deja como estaba
const sinTocar = (k, f) => { const v = localStorage.getItem(k); try { f(); } finally { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } };
// ---------- lo que se pone para este vuelo, y se quita después ----------
async function prep() {
  cierraDlg(); if (CV().aipilot?.on) CV().aipilot.para('Empieza el primer vuelo guiado.'); if (S()) CV().modos.termina(); aparta(); salio = 0;
  // la altitud: 1.000 ft por encima del monte más alto del camino, si cabe por debajo del TMA
  let alt = D.alt; try { const r = await Promise.race([CV().perfil.relieve([A(), B()], () => D.alt, F().crucero), new Promise((_, no) => setTimeout(() => no(new Error('tarda demasiado')), 6000))]), m = r.real ? r.tramos[0].max : null; if (m != null) alt = Math.min(D.techo, Math.max(D.alt, Math.ceil((m + 1000) / 100) * 100)); CV().log?.('cursillo', `primer vuelo a ${B().n}: a ${alt} ft${m != null ? `, monte más alto ${Math.round(m)} ft` : ', sin el relieve'}`); }
  catch (e) { CV().log?.('cursillo', `primer vuelo: sin el relieve del camino (${e.message}), a ${alt} ft`, 1); }
  if (!CV().ruta.prepara([A(), B()], [alt])) throw new Error('hay otra ruta a medias');
  dist = nm(A(), B()); CV().modos.ir('sim'); if (!await espera(() => S() && ve('.v2dock'))) throw new Error('el simulador no ha arrancado');
  // de día y con una brisa de cara a la pista: es el primero
  // y sin tráfico simulado: un aviso rojo de choque no es para el primer día. Lo que tenga puesto el piloto sigue guardado en el aparato, por si se cierra la app a medias
  sinTocar('pistalibre-sim-hora', () => CV().simHora.pon(new Date().setHours(12, 0, 0, 0))); trf = CV().trafSim?.n ?? null; if (trf) sinTocar('pistalibre-sim-traficos', () => CV().trafSim.pon(0)); w0 = CV().simPonViento({m: 'manual', d: 10, k: 5}); CV().rutaCtl.activar(true); if (!await espera(() => S()?.suelo, 6000)) throw new Error('el avión no se ha puesto en la pista');
  lis = {...CV().listas.st.on};
}
// las listas de después del despegue las pasa el avión: aquí solo se cruzarían con la tarjeta (se vuelven a poner al acabar)
const sinListas = () => { CV().listas.st.on = {}; };
function deja() {
  if (lis) CV().listas.st.on = lis; lis = null; if (S()) CV().simPausa(false); if (w0) CV().simPonViento(w0); w0 = null;
  if (trf) sinTocar('pistalibre-sim-traficos', () => CV().trafSim.pon(trf)); trf = null;
}
// deprisa hasta que pase algo
const corre = async (f, x = 5) => { const t = Date.now(); try { while (!f() && S() && CV().cursillo.on && Date.now() - t < 9e5) { if (CV().simX.x !== x) CV().simX.pon(x); await new Promise(r => setTimeout(r, 120)); } } finally { if (CV().simX.x !== 1) CV().simX.pon(1); } };
const hasta = (f, x) => ({ok: f, boton: 'Más deprisa', larga: 9e5, haz: () => corre(f, x)});

// ---------- los pasos ----------
const P = [
  () => ({para: 1, t: `Estás en la pista de Robledillo. Vamos a ${D.n}.`, d: `Son ${n0(dist)} millas. Hoy vuela el piloto automático: tú mira, y yo te cuento qué hace. Nada de lo que toques se rompe.`, el: vista}),
  {para: 1, t: 'Esto es lo que verías desde la cabina.', d: 'Y estos son los números que un piloto mira todo el rato: a qué velocidad va, a qué altitud, cuánto sube o baja y hacia dónde.', el: numeros},
  () => ({para: 1, t: 'Las unidades son las de la aviación.', d: 'Velocidad en nudos: 100 son 185 km/h. Altitud en pies: 1.000 son unos 300 metros. Distancia en millas náuticas: una son 1.852 metros.', el: numeros}),
  () => ({para: 1, t: 'Se despega de cara al viento.', d: `Sopla flojo, del norte. Por eso salimos por la pista ${CV().simPista(A())?.id || '01'}: con el viento de cara, el avión necesita menos pista.`, el: vista}),
  {t: 'Cuando quieras, pulsa «Despegar».', d: 'Es lo único que tienes que hacer tú.', ini: () => { ve('.pilotwin .tcerrar')?.click(); }, el: () => ve('.swdesp') || ve('.v2dock [data-d=mas]'), ok: () => enAire() || !!ve('.listawin .lcok, .listawin .lcap'), haz: () => CV().simDespega()},
  {t: 'Primero, la lista de chequeo.', d: 'En aviación no se fía nada a la memoria. Lee cada punto y pulsa «Comprobado». Al acabar, el avión despega.', el: () => ve('.listawin .lcap') || ve('.listawin .lcok'), ok: () => !CV().listas.activa && !ve('.listawin .lcok, .listawin .lcap') || enAire(), haz: async () => { for (let k = 0; k < 40 && CV().cursillo.on && S()?.suelo && CV().listas.activa; k++) { (ve('.listawin .lcap') || ve('.listawin .lcok'))?.click(); await new Promise(r => setTimeout(r, 130)); } }},
  () => ({t: 'Gases a fondo. El avión corre por la pista.', d: `Mira la velocidad: al llegar a unos ${U(F().vr)} levanta el morro y se va al aire.`, ini: () => { sinListas(); if (S()?.suelo && !(S().gs > 1) && !CV().listas.activa) setTimeout(() => { if (S()?.suelo && !(S().gs > 1)) CV().simDespega(); }, 2500); }, el: numeros, ok: enAire, boton: 'Más deprisa', larga: 1, haz: () => corre(enAire)}),
  () => ({t: '¡Estás volando!', d: `Ahora sube a ${U(F().vy)}, la velocidad con la que más altura gana. Primero, recto; con altura, vira hacia ${D.n}.`, ini: () => { salio = 1; if (CV().mando.jefe !== 'auto') CV().mando.pon('auto', false); }, el: vista, ...hasta(() => S()?.alt > A().elev * 3.28084 + 900 || llego())}),
  () => ({para: 1, t: 'Arriba, a dónde vas.', d: `El siguiente punto, a cuánto está y con qué rumbo. El rumbo es la dirección en la brújula: 360 es el norte y 090, el este. A ${D.n} vamos con ${g3(S().crs ?? S().hdg)}.`, el: () => ve('.v2nav')}),
  () => ({para: 1, t: 'La línea naranja es tu ruta.', d: 'En el mapa, el avión se mueve sobre el terreno de verdad. La ruta que sigues siempre va en naranja; en azul, la que estás preparando.', el: () => planta() || vista()}),
  () => ({para: 1, t: `Vamos a ${n0(S().altRuta || S().altSel || D.alt)} pies.`, d: `Ni bajo ni alto: por encima del monte más alto del camino, y por debajo del espacio aéreo de los aviones de Madrid, donde hoy no podríamos entrar.${D.pel ? ' Además, en el camino hay zonas que a veces usan los militares: en un vuelo real se mira antes si están activas.' : ''}`, el: numeros}),
  {para: 1, t: '¿Quién lleva el avión?', d: 'El piloto automático: mantiene el rumbo, la altitud y la velocidad. El piloto lo vigila, mira fuera y decide. En «Piloto» puedes coger tú los mandos; hoy, no.', el: () => ve('.v2dock [data-d=ap]')},
  () => ({si: () => falta() > 7, t: 'Disfruta del viaje.', d: `Quedan ${n0(falta())} millas. Mira el paisaje y cómo cambian los números. Si tienes prisa, pulsa «Más deprisa».`, el: vista, ...hasta(() => falta() < 7 || !!S()?.circuito || llego())}),
  () => ({si: () => enAire(), para: 1, t: 'Ya casi estamos. Toca bajar.', d: 'Bajar se empieza con tiempo, para llegar a la altura justa y sin correr de más. En un vuelo real, ahora avisas por la radio de que llegas.', el: () => ve('.v2dock [data-d=radio]')}),
  () => /final larga/.test(fase()) ? {t: 'Llegamos de frente a la pista.', d: 'Lo normal es dar antes una vuelta alrededor, el circuito. Hoy venimos ya alineados y el piloto automático va directo.', el: vista, ...hasta(() => /^final/.test(fase()) && falta() < 3.5 || llego())}
    : ({t: 'Se acerca al campo.', d: 'Antes de aterrizar se hace el circuito: un rectángulo alrededor de la pista. Todos lo hacen igual, para saber dónde buscar a los demás.', el: vista, ...hasta(() => /^(viento en cola|base|final)/.test(fase()) || llego())}),
  () => ({si: () => /^viento en cola/.test(fase()), t: 'Viento en cola: paralelo a la pista.', d: `La pista queda a un lado y vamos al revés de como aterrizaremos. El avión frena hasta ${U(F().circ.vDw)}.`, el: vista, ...hasta(() => /^(base|final)/.test(fase()) || llego())}),
  () => ({si: () => /^base/.test(fase()), t: 'Base: vira hacia la pista y sigue bajando.', d: 'Saca los flaps, que cambian la forma del ala: así puede volar más despacio sin caerse.', el: vista, ...hasta(() => /^final/.test(fase()) || llego())}),
  () => ({si: () => /^final/.test(fase()), para: 1, t: 'Final: la pista, delante.', d: `Viene a ${U(F().circ.vFin)} y bajando poco a poco. Si algo no cuadrase, se daría motor y otra vuelta: es lo normal, y siempre está bien.`, el: vista}),
  {t: 'Mira la pista: no la pierdas de vista.', d: 'Cerca del suelo quita motor, levanta un poco el morro y se posa.', el: vista, ...hasta(llego, 2)},
  // (frena en unos segundos: se deja a la vista el tiempo de leerlo, aunque ya esté parado)
  () => { const t = Date.now(); return {t: '¡Ha tocado! Ahora frena.', d: 'El vuelo no acaba hasta que el avión está parado y fuera de la pista.', el: vista, ...hasta(() => !!S()?.suelo && S().gs < 1 && Date.now() - t > 5000, 1)}; },
  () => ({t: `Has llegado a ${D.n}. ¡Enhorabuena!`, d: `${n0(dist)} millas y tu primer aterrizaje en el simulador. Ahora puedes repetirlo a otro campo, aprender a moverte por la app o, cuando te animes, coger tú los mandos. A volar de verdad se aprende con un instructor.`, el: vista})];
// «para»: mientras se lee, el vuelo espera
// (mientras se vuela, la tarjeta no tapa los números)
const con = p => ({evita: () => ve('.v2vals'), ...p, ini: () => { CV().simPausa(!!p.para && !!S()); p.ini?.(); }});
CV().cursillo.mete([{k: 'primer', t: 'Tu primer vuelo', d: 'De Robledillo a un campo cercano. Vuela el piloto automático y te lo voy contando', antes: 'donde', elige: () => ofrece(true), prep, deja, fin: () => { deja(); CV().modos.termina(); },
  p: P.map(p => typeof p === 'function' ? () => con(p()) : con(p))}]);

// ---------- la oferta ----------
// novel: no ha hecho ningún cursillo ni ha puesto licencias en su perfil. A los demás les sale lo de siempre
const novel = () => { const o = CV().cursillo.lee(); return !o.nunca && !Object.keys(o.hechos || {}).length && !CV().piloto?.hay?.(); };
const flecha = b => ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][Math.round((Math.atan2((b.lon - A().lon) * Math.cos(A().lat * Math.PI / 180), b.lat - A().lat) * 180 / Math.PI + 360) / 45) % 8];
function ofrece(mano) {
  CV().cursillo.cartel(`<p class="cud">${mano ? '' : 'Haz un vuelo guiado en el simulador. '}Sales de Robledillo, en Guadalajara. Lo vuela el piloto automático y te voy contando todo, paso a paso. <b>¿A dónde vamos?</b></p><div class="culis">${DEST.map((d, k) => `<button type="button" data-cu="pv" data-n="${k}" title="Empezar el vuelo guiado a ${d.n}"><i>${flecha(CV().byId[d.id])}</i><span><b>${d.n}</b><small>${n0(nm(A(), CV().byId[d.id]))} millas, unos ${minutos(d)} minutos. ${d.d}</small></span></button>`).join('')}</div>${mano ? '' : `<p class="cud pvo">O, si prefieres empezar por conocer la app:</p><div class="culis"><button type="button" data-cu="pd" title="Empezar el cursillo de 2 minutos"><i>?</i><span><b>Dónde está cada cosa</b><small>Menú, capas, filtros y ajustes, en 2 minutos</small></span></button></div>`}`, mano ? 'Tu primer vuelo' : '¿Es tu primera vez?', mano ? '‹ Los cursillos' : 'Todos los cursillos ›');
  CV().log?.('cursillo', `primer vuelo: ${mano ? 'pedido' : 'ofrecido'}`);
}
CV().primerVuelo = {novel, ofrece, DEST, sale(k) { D = DEST[k] || DEST[0]; return CV().cursillo.empieza('primer'); }, get destino() { return D; }};
}
