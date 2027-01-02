{
// El briefing en PDF: todo lo de la ruta en un documento para imprimir o llevar en el teléfono. Tramos (con rumbo, viento, velocidad
// suelo, horas de paso y combustible), perfil vertical, peso y centrado (peso.js), fichas de los campos, espacios aéreos y NOTAM de cada
// tramo, tiempo (METAR y TAF), radio y coordenadas. Sale de los mismos datos que «Copiar» (CV().ruta.datos) y se hace con jsPDF
// (vendor/jspdf.umd.min.js, MIT), que se carga solo al pedirlo. En la app de Android se abre con el visor de PDF del teléfono.
const CV = () => window.CV;
const mil = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), n1 = v => v.toFixed(1).replace('.', ',');
const p3 = v => String(Math.round(v) % 360).padStart(3, '0'), hm = ms => ms == null ? '—' : new Date(ms).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});
const utc = ms => new Date(ms).toISOString().slice(11, 16), fecha = ms => new Date(ms).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Madrid'});
const dur = min => min == null ? '—' : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
// las fuentes de serie del PDF solo tienen los caracteres de Windows-1252: lo demás se cambia por su equivalente
const WIN = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const limpia = s => String(s ?? '').replace(/[→⇒]/g, '>').replace(/[←]/g, '<').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[−]/g, '-').replace(/[\u2009\u202f\u00a0]/g, ' ')
  .replace(/[^\n\x20-\xff]/g, c => WIN.has(c) ? c : '');
// las frecuencias con coma y tres decimales (118,725), también las que vienen escritas con punto de otros textos de la app
const fq = s => String(s ?? '').replace(/\b(1[1-3]\d)\.(\d{1,3})\b/g, (m, a, b) => `${a},${b.padEnd(3, '0')}`);
let libro = null;
const cargaPdf = () => libro ||= new Promise((ok, mal) => { if (window.jspdf) return ok(window.jspdf); const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js';
  s.onload = () => window.jspdf ? ok(window.jspdf) : mal(new Error('jsPDF no se ha cargado')); s.onerror = () => { libro = null; mal(new Error('no se ha podido cargar el generador de PDF')); }; document.head.append(s); });

// consumo de crucero: la tabla de revoluciones y consumo del manual (aeronaves.js), interpolada a la velocidad de crucero
function consumo(kt) {
  const T = CV().aeronaves?.actual?.rpm?.tabla; if (!T?.length) return null;
  if (kt <= T[0][0]) return T[0][2]; for (let i = 1; i < T.length; i++) if (kt <= T[i][0]) { const [a, , la] = T[i - 1], [b, , lb] = T[i]; return la + (lb - la) * (kt - a) / (b - a); }
  return T.at(-1)[2];
}

function nuevo(J) {
  const doc = new J.jsPDF({unit: 'mm', format: 'a4'}), W = 210, H = 297, M = 12;
  const o = {doc, y: M, W, H, M, ancho: W - 2 * M};
  o.salto = h => { if (o.y + h > H - 14) { doc.addPage(); o.y = M; } };
  o.titulo = t => { o.salto(14); o.y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(20, 56, 110); doc.text(limpia(t), M, o.y + 4); doc.setDrawColor(20, 56, 110); doc.setLineWidth(.4); doc.line(M, o.y + 6, W - M, o.y + 6); o.y += 10; doc.setTextColor(0); };
  o.texto = (t, {tam = 9, negrita = false, sangria = 0, color = 0} = {}) => { doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(tam); doc.setTextColor(color);
    for (const l of doc.splitTextToSize(limpia(t), o.ancho - sangria)) { o.salto(tam * .45); doc.text(l, M + sangria, o.y + tam * .35); o.y += tam * .42; } doc.setTextColor(0); };
  o.tabla = (cab, filas, anchos, {tam = 8} = {}) => {
    const fila = (cel, negrita) => { doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(tam);
      const lin = cel.map((c, i) => doc.splitTextToSize(limpia(c), anchos[i] - 1.5)), h = Math.max(...lin.map(l => l.length)) * tam * .4 + 1.6;
      o.salto(h); let x = M; if (negrita) { doc.setFillColor(226, 232, 240); doc.rect(M, o.y, anchos.reduce((a, b) => a + b, 0), h, 'F'); }
      lin.forEach((l, i) => { doc.text(l, x + .8, o.y + tam * .36 + .6); x += anchos[i]; }); doc.setDrawColor(203, 213, 225); doc.setLineWidth(.15); doc.line(M, o.y + h, x, o.y + h); o.y += h; };
    fila(cab, true); filas.forEach(f => fila(f, false)); o.y += 2;
  };
  return o;
}

// el perfil: el relieve en gris y tu altitud en azul, con los puntos de la ruta
function perfil(o) {
  const P = CV().perfil?.ruta?.(); if (!P?.s?.length) return o.texto('Sin perfil: la ruta necesita al menos dos puntos.');
  const {doc, M, ancho} = o, h = 55; o.salto(h + 12);
  const t = p => p.t ?? p.fb ?? 0, maxA = Math.max(...P.s.map(p => Math.max(t(p), p.alt || 0))) * 1.1 + 200, X = d => M + 12 + (ancho - 12) * d / P.D, Y = a => o.y + h - h * a / maxA;
  doc.setFontSize(7); doc.setTextColor(100);
  for (let a = 0; a <= maxA; a += maxA > 8000 ? 2000 : 1000) { doc.setDrawColor(226, 232, 240); doc.line(M + 12, Y(a), M + ancho, Y(a)); doc.text(mil(a), M + 10, Y(a) + 1, {align: 'right'}); }
  doc.setFillColor(168, 162, 158); doc.setDrawColor(120, 113, 108);
  const suelo = [[X(0), Y(0)], ...P.s.map(p => [X(p.d), Y(t(p))]), [X(P.D), Y(0)]];
  doc.lines(suelo.slice(1).map((q, i) => [q[0] - suelo[i][0], q[1] - suelo[i][1]]), suelo[0][0], suelo[0][1], [1, 1], 'FD', true);
  doc.setDrawColor(29, 78, 216); doc.setLineWidth(.6);
  for (let i = 1; i < P.s.length; i++) if (P.s[i].alt != null && P.s[i - 1].alt != null) doc.line(X(P.s[i - 1].d), Y(P.s[i - 1].alt), X(P.s[i].d), Y(P.s[i].alt));
  doc.setLineWidth(.15); doc.setTextColor(0); const R = CV().ruta;
  P.wp.forEach((d, i) => { doc.setDrawColor(100); doc.line(X(d), o.y, X(d), o.y + h); const n = limpia(R.nombreDe?.(R.pts[i]) || R.pts[i]?.n || ''); doc.text(n.length > 18 ? n.slice(0, 17) + '…' : n, X(d), o.y + h + 3, {align: i === 0 ? 'left' : i === P.wp.length - 1 ? 'right' : 'center'}); });
  o.y += h + 6; o.texto(`Altitudes en ft. ${P.real === false ? 'Relieve aproximado: no se ha podido descargar el detallado.' : 'Relieve de Terrain Tiles (AWS).'}`, {tam: 7, color: 100});
}

function campos(o, D) {
  const vistos = new Set();
  for (const p of D.puntos) { const c = CV().byId?.[p.id]; if (!c || vistos.has(c.id) || !c.rw && !c.fq) continue; vistos.add(c.id);
    o.texto(`${c.n}${c.icao ? ` (${c.icao})` : ''}`, {tam: 10, negrita: true});
    const l = [c.elev != null ? `Elevación ${mil(c.elev)} m (${mil(c.elev * 3.28084)} ft)` : c.elevd ? `Elevación DUDOSA: ${c.elevd.s} dice ${mil(c.elevd.v)} m (${mil(c.elevd.v * 3.28084)} ft) y el relieve, unos ${mil(c.elevr)} m (${mil(c.elevr * 3.28084)} ft). Compruébala.` : c.elevr != null ? `Sin elevación publicada; según el relieve, unos ${mil(c.elevr)} m (${mil(c.elevr * 3.28084)} ft)` : null, (c.rw || []).map(r => `Pista ${r.id}: ${r.len ? mil(r.len) + ' m' : 'longitud sin dato'}${r.sfc ? `, ${r.sfc}` : ''}`).join(' · '),
      (c.fq || []).map(f => `${f.d || f.t}: ${CV().fmtFq(f.f)}`).join(' · '), c.perm || null, c.tel ? `Teléfono ${c.tel}` : null].filter(Boolean);
    l.forEach(x => o.texto(x, {sangria: 3})); o.y += 1.5; }
  if (!vistos.size) o.texto('La ruta no pasa por campos con ficha.');
}

async function crea() {
  const R = CV().ruta; if (!R || (R.pts?.length || 0) < 2) { CV().toast('Para el briefing hace falta una ruta con al menos dos puntos.', 4000); return; }
  CV().toast('Preparando el briefing en PDF…', 2500);
  const [J, D, MAG] = await Promise.all([cargaPdf(), R.datos(), import('./motor/src/magnetico.js').catch(e => { CV().log?.('briefing', `sin declinación: ${e.message}`, 1); return null; })]);
  // rumbos magnéticos con la declinación del modelo WMM en el punto medio de cada tramo; sin el modelo, verdaderos y se dice
  const dec = i => { if (!MAG) return 0; const a = D.puntos[i], b = D.puntos[i + 1]; return MAG.declinacion((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, D.legs[i].alt, D.salida); }, RM = MAG ? 'M' : 'V'; const o = nuevo(J), {doc} = o, A = CV().aeronaves?.actual, lh = consumo(D.kt);
  // cabecera
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(20, 56, 110); doc.text('Briefing de vuelo', o.M, o.y + 6); doc.setTextColor(0); o.y += 10;
  o.texto(D.nombre, {tam: 11, negrita: true});
  o.texto(`Salida: ${fecha(D.salida)} a las ${hm(D.salida)} hora de España (${utc(D.salida)} UTC)${D.salidaPuesta ? '' : ', la hora a la que se ha hecho este briefing'}.`);
  o.texto(`Avión: ${A?.nombre || '—'}${CV().aeronaves?.matricula?.() ? ` · ${CV().aeronaves.matricula()}` : ''} · ${D.perf}.`);
  o.texto(`Total: ${mil(D.nm)} NM en ${dur(D.min)}${lh ? ` · combustible de ruta ${mil(D.min / 60 * lh)} L (${n1(lh)} L/h a ${D.kt} kt, de la tabla del manual), sin rodaje ni reserva` : ''}.`);
  // tramos
  o.titulo('Tramos');
  o.tabla(['#', 'De – a', `Derrota ${RM}`, 'NM', 'Alt. ft', 'Viento', `Rumbo ${RM} a seguir`, 'GS kt', 'Tiempo', 'Pasas (local)', 'Comb. L'],
    D.legs.map((l, i) => [String(i + 1), `${l.de} – ${l.a}`, `${p3(l.rumbo - dec(i) + 360)}°`, n1(l.nm), mil(l.alt), l.viento ? `${p3(l.viento.dir)}°/${l.viento.kt} kt` : '—', l.viento ? `${p3(l.viento.hdg - dec(i) + 360)}°` : '—',
      l.viento ? String(l.viento.gs) : String(D.kt), dur(l.min), l.pasa ? `${hm(l.pasa[0])}–${hm(l.pasa[1])}` : '—', lh && l.min != null ? n1(l.min / 60 * lh) : '—']),
    [7, 44, 13, 11, 13, 22, 15, 11, 13, 21, 16]);
  o.texto(`${MAG ? 'Derrota y rumbo magnéticos (M), con la declinación del modelo WMM2025 en cada tramo' : 'Derrota y rumbo VERDADEROS (V): no se ha podido calcular la declinación magnética'}; el viento, de la previsión de Open-Meteo a tu altitud y hora de paso. Viento en grados verdaderos.`, {tam: 7, color: 100});
  o.titulo('Perfil vertical'); perfil(o);
  const W = CV().peso?.resumen?.(); o.titulo('Peso y centrado');
  if (W) { W.lineas.forEach(x => o.texto(x)); if (W.avisos.length) W.avisos.forEach(x => o.texto(x, {negrita: true, color: [185, 28, 28]})); }
  else o.texto('Sin calcular: rellénalo en Ajustes → Mi avión → Peso y centrado.');
  o.titulo('Campos'); campos(o, D);
  o.titulo('Espacios aéreos y NOTAM de cada tramo');
  D.legs.forEach((l, i) => { o.texto(`${i + 1}. ${l.de} – ${l.a}`, {negrita: true});
    if (l.espacios == null) o.texto('Espacios aéreos sin cargar.', {sangria: 3}); else if (!l.espacios.length) o.texto('No cruza espacios aéreos.', {sangria: 3});
    else l.espacios.forEach(e => o.texto(`${e.n}${e.c ? ` (clase ${e.c})` : ''} ${e.lo}–${e.hi}: ${e.f?.length ? e.f.map(fq).join(', ') : 'sin frecuencia publicada'}`, {sangria: 3}));
    if (l.notam?.length) l.notam.forEach(n => o.texto(`NOTAM ${n.n} ${n.lo}–${n.hi}: ${n.ahora} (${n.cuando})`, {sangria: 3})); else if (l.notam) o.texto('Sin NOTAM de zona.', {sangria: 3}); else o.texto('NOTAM sin cargar: enciéndelos en la ruta para que salgan aquí.', {sangria: 3}); });
  if (D.wx.trim()) { o.titulo('Tiempo'); o.texto(D.wx.trim()); }
  if (D.radio.trim()) { o.titulo('Radio'); o.texto(fq(D.radio.trim())); }
  o.titulo('Puntos de la ruta');
  o.tabla(['#', 'Punto', 'Coordenadas', 'Frecuencias'], D.puntos.map((p, i) => [String(i + 1), `${p.n}${p.icao ? ` (${p.icao})` : ''}`, `${CV().dms(p.lat, 'N', 'S')} ${CV().dms(p.lon, 'E', 'W')}`, fq(p.fq)]), [7, 60, 50, 69]);
  o.texto('Espacios aéreos: openAIP; obstáculos y cartas: AIP de ENAIRE. Compruébalo todo en las fuentes oficiales y en los NOTAM.', {tam: 7, color: 100});
  // pie de cada página
  const n = doc.getNumberOfPages(), hecho = `${fecha(Date.now())} ${hm(Date.now())}`;
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120);
    doc.text(limpia(`Pista Libre · prototipo, no apto para navegación · hecho el ${hecho}`), o.M, o.H - 7); doc.text(`Página ${i} de ${n}`, o.W - o.M, o.H - 7, {align: 'right'}); }
  const nombre = `briefing-${limpia(D.nombre).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'ruta'}.pdf`;
  await entrega(doc, nombre); CV().log?.('briefing', `PDF de ${n} páginas: ${nombre}`);
  return {paginas: n, nombre, doc};
}

async function entrega(doc, nombre) {
  const C = window.Capacitor, X = C?.isNativePlatform?.() && (C.registerPlugin?.('Exportar') || C.Plugins?.Exportar);
  if (X) return X.abrir({nombre, datos: doc.output('datauristring').split(',')[1], tipo: 'application/pdf'});
  doc.save(nombre);
}

CV().briefing = {consumo, crea: () => crea().catch(e => { CV().log?.('briefing', `fallo: ${e.message}`, 2); CV().toast(`No se ha podido hacer el briefing: ${e.message}`, 8000, {ojo: 'briefing', fijo: 1}); }), _crea: crea, limpia};
}
