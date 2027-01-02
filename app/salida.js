{
// La salida de un campo (#121, Agustín, 02/01/2027): por dónde se va desde que se despega hasta que se sigue la ruta. Vale para todos los campos; lo de cada uno está en sus datos, nunca aquí (#122).
//   1. Manda el procedimiento publicado del campo, por pista y dirección, si está en sus datos (a.sal, data/correcciones.json).
//   2. Si no, recto por el eje hasta pasar el final de la pista y llegar a la altura del circuito. Ningún viraje antes. Después, a la ruta; hacia el lado del circuito, primero a 45° (o recto) hasta la altura de
//      cruce, para no meterse en el viento en cola; y para dar la vuelta hacia el campo, también por encima de esa altura.
//   3. Nada por encima de lo que no se puede sobrevolar: las zonas prohibidas, restringidas y de fauna que ya tiene la app (espacios.js) y lo propio del campo (a.evita). Ni contra un monte.
// Se prueban varias salidas que cumplen lo anterior y se queda la mejor. Si ninguna libra todo, sale la que menos toca y se dice.
// En los datos del campo:  evita: [{n, lat, lon, r (NM), hasta (ft sobre el campo; sin él, a cualquier altura), src}]
//                          sal: [{pista, hacia: [rumbo, rumbo], pasos: [{n, lat, lon, alt (ft sobre el campo que hay que tener al pasar)}], src}]
const CV = () => window.CV, R = Math.PI / 180, n360 = v => (v % 360 + 360) % 360, dif = (a, b) => (a - b + 540) % 360 - 180, lim = (v, a, b) => Math.max(a, Math.min(b, v));
const ft = v => (Math.round(v / 50) * 50).toLocaleString('es-ES', {useGrouping: 'always'});
const PASO = 0.1, MIRA = 8, MARGEN = 500, GRUPOS = ['p', 'r', 'fauna'];      // cada cuánto se mira (NM), hasta dónde desde el campo, margen sobre el relieve (ft) y qué zonas de la app se evitan
const enSector = (b, [d, h]) => n360(b - d) <= n360(h - d);

// {campo, rw: la cabecera con su sitio (o, L, hdg, id), a: a dónde se va {lat, lon, nom}, grad: lo que sube el avión (ft/NM), alt: la altitud que llevará la ruta (ft)}
// → {tramos: [{trk, lat, lon, alt: la que hay que tener para pasar al siguiente, que}], pts: el dibujo, t: en una frase, src, regla, zonas: [lo que no ha podido evitar], relieve: margen más justo o null si no se sabe}
function plan({campo, rw, a, grad, alt}) {
  const o = rw.o, cl = Math.cos(o.lat * R), loc = p => ({x: (p.lon - o.lon) * 60 * cl, y: (p.lat - o.lat) * 60}), geo = q => ({lat: o.lat + q.y / 60, lon: o.lon + q.x / 60 / cl}), va = (q, trk, d) => ({x: q.x + d * Math.sin(trk * R), y: q.y + d * Math.cos(trk * R)});
  const e = (CV().elevDe(campo) ?? 0) * 3.28084, C = CV().circuitoDe(campo), s = {D: 1, I: -1}[C.lado(rw.id)] || 0, Hc = e + C.alt, Hx = e + C.cruce, top = Math.max(Hx, alt || 0), Lh = rw.L / 1852 / 2, g = lim(grad, 150, 1500), D = loc(a), largo = (p, q) => Math.hypot(q.x - p.x, q.y - p.y), rumbo = (p, q) => n360(Math.atan2(q.x - p.x, q.y - p.y) / R);
  const sube = Math.min(0, -Lh + 0.25), aire = va({x: 0, y: 0}, rw.hdg, sube), cuando = h => (h - e) / g, FIN = Lh + 0.05, d1 = Math.max(FIN - sube, cuando(Hc)), d2 = Math.max(d1, cuando(Hx));      // (en distancia desde donde deja el suelo)
  const zonas = (campo.evita || []).map(z => ({n: z.n, t: z.hasta == null ? 1e9 : e + z.hasta, b: 0, en: (p, q) => { const c = loc(z); return Math.hypot(q.x - c.x, q.y - c.y) < z.r + 0.1; }}));
  const E = CV().espacios; for (const it of E?.items?.() || []) if (GRUPOS.includes(it.g) && it.bb && it.bb[0] < o.lat + 0.17 && it.bb[2] > o.lat - 0.17 && it.bb[1] < o.lon + 0.23 && it.bb[3] > o.lon - 0.23 && !E.dentro(it, o.lat, o.lon)) zonas.push({n: it.n, it, en: p => E.dentro(it, p.lat, p.lon)});
  // vuela un camino de mentira: cuántas millas pasa por encima de algo, y lo más cerca del suelo que va
  const mira = L => {
    let q = aire, h = e, toca = new Map(), min = 9e9, sabe = true, cerca = false, tot = 0; const pts = [{...geo(q), alt: h}], V = [...L, {x: D.x, y: D.y, alt: 0, fin: true}];
    for (const w of V) {
      const l = largo(q, w), trk = rumbo(q, w), n = Math.max(1, Math.ceil(l / PASO)); tot += l;
      for (let k = 1; k <= n; k++) {
        const z = va(q, trk, l * k / n), hz = Math.min(top, h + g * l * k / n); if (Math.hypot(z.x, z.y) > MIRA) break; if (Math.hypot(z.x - D.x, z.y - D.y) < 0.3 && w.fin) break;
        const p = geo(z), T = CV().perfil?.altoYa?.(p.lat, p.lon); if (T == null) sabe = false; else if (hz > e + 300 && T > e + 100) min = Math.min(min, hz - T);      // (en un campo llano, ir bajo nada más salir no es ir cerca de un monte)
        if (Math.hypot(z.x, z.y) < 1 && q !== aire && hz < Hx + 400) cerca = true;
        for (const Z of zonas) { if (Z.it ? hz < E.ftAt(Z.it.u, T ?? e) && hz >= E.ftAt(Z.it.l, T ?? e) && Z.en(p) : hz < Z.t && Z.en(p, z)) toca.set(Z.n, (toca.get(Z.n) || 0) + l / n); }
      }
      h = Math.min(top, h + g * l); q = w; if (!w.fin) pts.push({...geo(w), alt: h});
    }
    return {tot, toca, cerca, sabe, min: min < 9e9 ? min : 9999, pts};
  };
  const hacer = (L, que, pen) => { const m = mira(L); return {L, que, ...m, nota: m.tot + pen + (m.cerca ? 2 : 0) + [...m.toca.values()].reduce((x, y) => x + y, 0) * 200 + (m.toca.size ? 50 : 0) + (m.min < MARGEN ? (MARGEN - m.min) / 10 : 0)}; };
  const cierra = (X, regla, src) => {
    const t = []; let q = aire; for (const w of X.L) { t.push({trk: rumbo(q, w), ...geo(w), alt: w.alt, que: w.que, n: w.n}); q = w; }
    return {tramos: t, pts: X.pts, que: X.que, regla, src, zonas: [...X.toca.keys()], relieve: X.sabe ? X.min : null, lado: s, a, campo: campo.id, pista: rw.id};
  };
  const b0 = rumbo({x: 0, y: 0}, D), pub = (campo.sal || []).find(p => (!p.pista || p.pista === rw.id) && (!p.hacia || enSector(b0, p.hacia)));
  if (pub) { const X = hacer(pub.pasos.map(p => ({...loc(p), alt: p.alt != null ? e + p.alt : 0, n: p.n, que: p.n ? `hacia ${p.n}` : 'salida del campo'})), 'la salida publicada del campo', 0), r = cierra(X, false, pub.src || ''); r.t = `La salida del campo para la pista ${rw.id}${X.L.some(w => w.n) ? `: ${X.L.map(w => w.n).filter(Boolean).join(', ')}` : ''}.`; return r; }
  const K = [], gira = q => dif(rumbo(q, D), rw.hdg);
  for (let d = 0; d <= 5; d += 0.5) {
    for (const [base, alta] of [[d1, false], [d2, true]]) {
      const P = {...va(aire, rw.hdg, base + d), alt: alta ? Hx : Hc, que: 'recto por el eje de la pista'}, t = gira(P), haciaC = s && Math.sign(t) === s && Math.abs(t) > 45;
      if (alta || Math.abs(t) <= 90 && !haciaC) K.push(hacer([P], 'recto', d * 0.3));
      if (alta) continue;
      // a 45° hacia el lado del circuito hasta la altura de cruce; y los demás rodeos, hacia cualquier lado, para librar una zona o un monte
      for (const f of [-90, -60, -45, -30, 30, 45, 60, 90]) {
        const lado = Math.sign(f) === s; if (lado && Math.abs(f) > 45) continue; if (s && lado && f !== 45 * s) continue;
        for (const x of [0, 1, 2, 3]) { const l = Math.max(0.4, cuando(Hx) - base - d) + x, Q = {...va(P, rw.hdg + f, l), alt: Hx, que: `a ${Math.abs(f)}° a la ${f > 0 ? 'derecha' : 'izquierda'} del eje`}; K.push(hacer([P, Q], lado ? '45' : 'rodeo', d * 0.3 + x * 0.3 + (lado ? 0.1 : 1.5))); }
      }
    }
  }
  const X = K.sort((x, y) => x.nota - y.nota)[0], r = cierra(X, true, ''), u = X.L.at(-1), fin = dif(rumbo(u, D), r.tramos.at(-1).trk), giro = Math.abs(fin) < 10 ? 'y sigue' : `y vira a la ${fin > 0 ? 'derecha' : 'izquierda'}`;
  const hasta = w => `${ft(w.alt)} ft${w.alt === Hc ? ' (altura del circuito)' : ''}`;
  r.t = `Recto hasta ${hasta(X.L[0])}${X.L[1] ? `, ${X.L[1].que} hasta ${ft(Hx)} ft` : ''} ${giro} hacia ${a.nom || 'la ruta'}.`; r.siLado = !!s; return r;
}
// lo que hay que avisar del plan: de dónde sale, qué no ha podido evitar y qué falta por saber
function avisos(p) {
  const L = [p.regla ? 'Sin procedimiento del campo en la app: es la regla general.' : p.src ? `Fuente: ${p.src}.` : ''];
  if (p.regla && !p.siLado) L.push('No consta el lado del circuito.'); if (p.zonas.length) L.push(`No he podido evitar ${p.zonas.join(', ')}: mira si te afecta.`); if (p.relieve != null && p.relieve < MARGEN) L.push(`Pasa a ${ft(Math.max(0, p.relieve))} ft del relieve.`); if (p.relieve == null) L.push('Sin comprobar el relieve.');
  return L.filter(Boolean);
}
// ---------- el ajuste: por dónde se sale y por dónde se llega ----------
// 'campo' (de fábrica): como diga el campo · 'punto': por el que haya elegido el piloto en la ficha de ese campo (si no ha elegido, como diga el campo) · 'directo': sin puntos. En los tres, la salida cumple la regla de arriba
const KM = {s: 'pistalibre-sim-sale', l: 'pistalibre-sim-llega'}, KP = 'pistalibre-sim-puntos-campo', MODOS = [['campo', 'Como diga el campo'], ['punto', 'Por el punto que elija'], ['directo', 'Directo a la ruta']];
const modo = k => { const v = localStorage.getItem(KM[k]); return MODOS.some(m => m[0] === v) ? v : localStorage.getItem('pistalibre-sim-puntos') === '0' ? 'directo' : 'campo'; };      // (quien tenía apagado «Pasar por los puntos» sigue sin ellos)
const mapaP = () => { try { return JSON.parse(localStorage.getItem(KP) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ };
function elegido(campo, k) { const id = mapaP()[campo.id]?.[k]; return id && CV().puntosVfr?.de(campo).find(p => p.id === id) || null; }
function elige(campo, k, id) { const m = mapaP(), c = {...m[campo.id]}; if (c[k] === id) delete c[k]; else c[k] = id; m[campo.id] = c; localStorage.setItem(KP, JSON.stringify(m)); if (c[k]) pon(k, 'punto'); else window.CV.simOpc?.cambia?.(); return !!c[k]; }
function pon(k, v) { localStorage.setItem(KM[k], v); window.CV.simOpc?.cambia?.(); }
CV().salida = {plan, avisos, MODOS, modo, pon, elegido, elige};
}
