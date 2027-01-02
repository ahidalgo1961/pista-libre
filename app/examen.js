{
// El examen de cada vuelo (Agustín, 28/12/2026): al acabar, la app se revisa A SÍ MISMA con sus dos cajas negras, la del avión (caja.js) y la suya (registro.js). Juzga a la app, nunca al piloto:
// eso es «Qué mirar», que es otra cosa. No sale nada del aparato: si el piloto dice que algo ha ido mal, se abre «Sugerencias y fallos» y lo manda él.
// Mira: errores, parones, vista 3D que se aligera, cortes del GPS y de los sensores, si avisó a tiempo de cada zona, si avisó de más, el tiempo previsto y si hubo botones que no contestaban.
// Lo que no se ha podido mirar se dice, con su motivo. Un cálculo nuevo se añade en PRUEBAS. pruebas/examen.py lo prueba; pruebas/repite.py repite vuelos enteros contra cada versión.
const CV = () => window.CV, esc = s => CV().esc(String(s ?? '')), rad = d => d * Math.PI / 180;
const n0 = v => Math.round(v).toLocaleString('es-ES', {useGrouping: 'always'}), n1 = v => v.toFixed(1).replace('.', ','), seg = s => s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`, veces = n => n === 1 ? 'una vez' : `${n} veces`;
// ¿va casi por el suelo o el techo de la zona? Entonces, con cien pies más o menos, se entra o no: no se podía avisar
const roza = (z, f, h) => { const I = Object.fromEntries(CV().caja.COL.map(([k], i) => [k, i])), X = CV().espacios, g = f[I.gnd] ?? 0, it = X?.hits?.(f[I.lat], f[I.lon], ['ctr', 'tma', 'p', 'r', 'd', 'tsa', 'rmz'], true).find(x => x.n === z); return !!it && (Math.abs(h - X.ftAt(it.l, g)) < 300 || Math.abs(X.ftAt(it.u, g) - h) < 300); };
const dif = (a, b) => Math.abs((a - b + 540) % 360 - 180);
// cada prueba devuelve {no: 'motivo'} si no se puede mirar, o {mal: [{t, m, n}], c: {cifras}}
const PRUEBAS = {
  errores: ['Sin errores', ({L, hora}) => {
    const X = new Map(); for (const x of L) if (x.n === 2) { const k = x.m.replace(/\d+/g, '#').slice(0, 70); X.has(k) ? X.get(k).v += x.r || 1 : X.set(k, {x, v: x.r || 1}); }
    return {mal: [...X.values()].map(({x, v}) => ({t: hora(x.t), n: 2, m: `Error de la app${v > 1 ? ` (${veces(v)})` : ''}: ${x.m.replace(/ \[.*$/, '').slice(0, 110)}`})), c: {errores: X.size}};
  }],
  cierres: ['No se ha cerrado sola', ({E}) => { const X = E.filter(x => /^La app se (ha cerrado y ha vuelto|cerró de golpe)/.test(x.m)); return {mal: X.map(x => ({t: x.t, n: 2, m: 'La app se cerró en pleno vuelo'})), c: {cierres: X.length}}; }],
  parones: ['Sin parones', ({L, hora}) => {
    const X = L.map(x => [x, x.c === 'parón' && x.m.match(/parada ([\d,]+) s/)]).filter(q => q[1]).map(([x, k]) => [+k[1].replace(',', '.'), x]).filter(q => q[0] >= 2).sort((a, b) => b[0] - a[0]);
    return {mal: X.length ? [{t: hora(X[0][1].t), n: 1, m: `La app se quedó parada ${veces(X.length)}; la peor, ${n1(X[0][0])} s`}] : [], c: {parones: X.length, parón_máx_s: X[0]?.[0] || 0}};
  }],
  grafica: ['Vista 3D fluida', ({L, hora}) => { const X = L.filter(x => x.c === 'gráfica' && x.n || /^Vista 3D: .*La aligero/.test(x.m)); return {mal: X.length ? [{t: hora(X[0].t), n: 1, m: 'La vista 3D iba justa en este aparato y hubo que aligerarla'}] : [], c: {'3d_aligerada': X.length}}; }],
  gps: ['GPS sin cortes', ({m, E}) => {
    if (m.sim) return {no: ''}; const X = E.filter(x => x.k === 'hueco').map(x => [+(x.m.match(/durante (\d+) s/)?.[1] || 0), x]).sort((a, b) => b[0] - a[0]), S = E.filter(x => x.k === 'salto'), q = [];
    if (X.length) q.push({t: X[0][1].t, n: 1, m: `Sin posición del GPS ${veces(X.length)}; la más larga, ${seg(X[0][0])}`}); if (S.length) q.push({t: S[0].t, n: 1, m: `La posición del GPS dio un salto ${veces(S.length)}`}); return {mal: q, c: {cortes_gps: X.length, corte_máx_s: X[0]?.[0] || 0, saltos_gps: S.length}};
  }],
  sensores: ['Sensores del avión sin cortes', ({m, E}) => { if (m.sim) return {no: ''}; const D = E.filter(x => x.c === 'datos'); if (!D.some(x => /^Entran los sensores/.test(x.m)) && !E.some(x => /^Empieza\..*Datos de /.test(x.m))) return {no: ''}; const X = D.filter(x => x.n); return {mal: X.length ? [{t: X[0].t, n: 1, m: `Se perdieron los datos del avión ${veces(X.length)}`}] : [], c: {cortes_sensores: X.length}}; }],
  // de cada zona en la que se entró en el aire, cuánto antes lo dijo. Solo cuenta como fallo si el avión venía recto y sin cambiar de altitud el último minuto: si no, no se podía saber
  zonas: ['Avisó a tiempo de cada zona', ({m, F, E, I, L, hora}) => {
    if (m.vig === false) return {no: 'los avisos de zonas (estaban apagados)'}; const Z = E.filter(x => x.c === 'zonas' && /^Entra en /.test(x.m)), V = L.filter(x => x.c === 'vigía'); if (!Z.length) return {no: ''}; if (!V.length) return {no: 'los avisos de zonas (la app no guardó lo que dijo)'};
    const P = V.filter(x => /^por delante /.test(x.m)).map(x => ({t: hora(x.t), z: x.m.match(/^por delante (.+) a [\d,]+ NM$/)?.[1]})), mal = []; let ok = 0, min = null; const desp = E.filter(x => x.k === 'desp' || x.k === 'aire' || x.k === 'salto' || x.k === 'hueco').map(x => x.t);      // (tras despegar, un salto o un corte del GPS, no le ha dado tiempo)
    for (const e of Z) {
      const z = e.m.match(/^Entra en (.+?)(?: \(clase \w\))?, /)?.[1]; if (!z || E.some(x => x.m === `Sale de ${z}` && x.t >= e.t && x.t - e.t < 15e3) || desp.some(t => e.t - t >= -5e3 && e.t - t < 150e3)) continue;
      // (arriba: las que solo toca de esquina, unos segundos, no cuentan)
      const Q = F.filter(f => f[0] > e.t - 90e3 && f[0] <= e.t), a = Q[0], b = Q.at(-1); if (Q.length < 20 || b[0] - a[0] < 80e3) continue; if ((b[0] - a[0]) / Math.max(1, b[1] - a[1]) > 6) continue;      // (con el tiempo a más de ×6, el vigía no da abasto: no es un vuelo de verdad)
      const h = f => f[I.ind] ?? f[I.altg], recto = Q.every(f => f[I.trk] == null || dif(f[I.trk], b[I.trk]) < 15) && Q.every(f => Math.abs(h(f) - h(b)) < 200), p = P.find(x => x.z === z && x.t <= e.t && x.t > e.t - 420e3), s = p ? (e.t - p.t) / 1000 : null;
      if (s != null && (min == null || s < min)) min = s; if (s != null && s >= 40) { ok++; continue; } if (!recto || roza(z, b, h(b))) continue;
      mal.push({t: e.t, n: 2, m: s == null ? `No avisó antes de entrar en ${z}` : `Avisó tarde de ${z}: ${seg(Math.max(0, s))} antes de entrar`});
    }
    return ok || mal.length ? {mal, c: {zonas_bien: ok, zonas_mal: mal.length, antelación_mín_s: min == null ? null : Math.round(min)}} : {no: 'los avisos de zonas (ninguna entrada con la que comprobarlos)'};
  }],
  // de más: muchos seguidos no se leen. 12 en 5 minutos es un criterio nuestro
  avisos: ['Sin avisos de más', ({L, hora}) => {
    const A = L.filter(x => x.c === 'aviso' || x.c === 'aviso grave'), T = 5 * 60e3; let peor = 0, en = 0; for (let i = 0, j = 0; i < A.length; i++) { while (A[i].t - A[j].t > T) j++; if (i - j + 1 > peor) { peor = i - j + 1; en = A[j].t; } }
    const R = new Map(); for (const x of A) { const k = x.m.replace(/(?<![\w-])[\d.,]+/g, '#'), q = R.get(k) || {x, v: 0}; q.v += x.r || 1; R.set(k, q); } const rep = [...R.values()].filter(q => q.v >= 6).sort((a, b) => b.v - a.v)[0], mal = [];
    if (peor >= 12) mal.push({t: hora(en), n: 1, m: `Demasiados avisos: ${peor} en 5 minutos`}); if (rep) mal.push({t: hora(rep.x.t), n: 1, m: `Repitió ${rep.v} veces el mismo aviso: «${rep.x.m.slice(0, 70)}${rep.x.m.length > 70 ? '…' : ''}»`}); return {mal, c: {avisos: A.length, avisos_en_5_min: peor}};
  }],
  // solo con los tramos volados enteros de una misma ruta, sin recolocar el avión
  tiempo: ['El tiempo previsto ha salido', ({m, E}) => {
    const T = E.filter(x => /^Tramo \d+: /.test(x.m)).map(x => ({t: x.t, i: +x.m.match(/\d+/)[0]})), R = m.ruta || []; if (!T.length || R.length < 2) return {no: ''}; if (R[1].min == null || E.filter(x => /^Ruta activa/.test(x.m)).length !== 1 || E.some(x => x.k === 'salto')) return {no: 'el tiempo previsto (la ruta cambió en vuelo, o se recolocó el avión)'};
    let real = 0, prev = 0, n = 0; for (let k = 0; k < T.length - 1; k++) if (T[k + 1].i === T[k].i + 1 && T[k].i > 1 && R[T[k].i]?.min) { real += (T[k + 1].t - T[k].t) / 60e3; prev += R[T[k].i].min; n++; } if (!n) return {no: 'el tiempo previsto (ningún tramo entero, sin contar el del despegue)'};
    const d = real - prev; return {mal: Math.abs(d) > 4 && Math.abs(d) / prev > 0.15 ? [{t: T[0].t, n: 1, m: `El tiempo no salió como estaba previsto: ${Math.round(real)} min en vez de ${Math.round(prev)} en ${n === 1 ? 'un tramo' : `${n} tramos`}. Puede ser el viento, o que volaras a otra velocidad`}] : [], c: {tiempo_real_min: Math.round(real), tiempo_previsto_min: Math.round(prev)}};
  }],
  manejo: ['Los botones contestaban', ({L, hora}) => {
    const T = L.filter(x => x.c === 'toque'), mal = [], ya = new Set(); let n = 0; const paso = /«(\s*[+−\-–▲▼◀▶⟲⟳↑↓‹›<>]|.{0,3}[+−]?\d+|.*\b(más|menos|subir|bajar|izquierda|derecha|ampliar|alejar|gases|flaps?|siguiente|anterior|tramo)\b)/i;      // (los de subir y bajar se tocan muchas veces)
    for (let i = 0; i < T.length; i++) { const x = T[i]; if (paso.test(x.m) || ya.has(x.m)) continue; const v = T.filter(y => y.m === x.m && y.t >= x.t && y.t - x.t < 3000).reduce((s, y) => s + (y.r || 1), 0); if (v >= 4) { ya.add(x.m); n++; mal.push({t: hora(x.t), n: 1, m: `Tocaste ${v} veces seguidas ${x.m.split(' · ')[0]}: puede que no contestara`}); } }
    const W = L.filter(x => x.c === 'estado' && /^ventana: /.test(x.m)), C = new Map(); for (let i = 0; i < W.length - 1; i++) { const a = W[i].m.match(/→ (.+)$/)?.[1]; if (a && a !== 'ninguna' && / → ninguna$/.test(W[i + 1].m) && W[i + 1].t - W[i].t < 2500) { const q = C.get(a) || {v: 0, t: W[i].t}; q.v++; C.set(a, q); } }
    for (const [w, q] of C) if (q.v >= 3) mal.push({t: hora(q.t), n: 1, m: `Abriste y cerraste ${q.v} veces «${w}»: quizá no estaba ahí lo que buscabas`}); return {mal, c: {botones_repetidos: n, ventanas_equivocadas: [...C.values()].filter(q => q.v >= 3).length}};
  }]
};
// m, F, E: el vuelo, como en caja.js. L: lo que apuntó la app en ese rato
function mira(m, F, E, L) {
  const I = Object.fromEntries(CV().caja.COL.map(([k], i) => [k, i])), r = {mal: [], bien: [], no: [], c: {}}; if (m.viejo || F.length < 2) return {...r, no: ['nada: es un vuelo de antes de la caja negra']};
  L = (L || []).filter(x => x.t >= m.r0 - 5e3 && x.t <= m.r1 + 5e3); if (!L.length) return {...r, no: ['nada: no se guardó lo que apuntó la app']};
  // de la hora del aparato a la del vuelo (en el simulador, el tiempo puede ir más deprisa)
  const hora = t => { let a = 0, b = F.length - 1; if (t <= F[0][1]) return F[0][0]; if (t >= F[b][1]) return F[b][0]; while (b - a > 1) { const k = a + b >> 1; F[k][1] <= t ? a = k : b = k; } const u = F[a], v = F[b]; return u[0] + (v[0] - u[0]) * (t - u[1]) / Math.max(1, v[1] - u[1]); };
  for (const [k, [bien, f]] of Object.entries(PRUEBAS)) {
    let q; try { q = f({m, F, E, L, I, hora}); } catch (e) { CV().log?.('examen', `${k}: ${e.message}`, 2); q = {no: `una de las pruebas, que ha fallado (${k})`}; }
    if (q.no != null) { if (q.no) r.no.push(q.no); continue; } Object.assign(r.c, q.c); if (q.mal.length) r.mal.push(...q.mal); else r.bien.push(bien);
  }
  r.mal.sort((a, b) => b.n - a.n || a.t - b.t); return r;
}
const cuenta = x => x.no.length && !x.bien.length && !x.mal.length ? '' : x.mal.length ? `La app ha visto ${x.mal.length === 1 ? 'una cosa que no fue bien' : `${x.mal.length} cosas que no fueron bien`}` : 'La app no ha visto fallos suyos';
// en la ficha del vuelo (caja.js)
function html(x, m) {
  const hms = t => new Date(t).toLocaleTimeString('es-ES', {timeZone: 'Europe/Madrid'}), t = cuenta(x);
  return `<section class="exa"><h3>La app en este vuelo</h3>${t ? `<p class="exr ${x.mal.length ? 'mal' : 'si'}">${t}</p>` : ''}${x.mal.length ? `<ul class="cjm">${x.mal.map(q => `<li><button type="button" class="n${q.n}" data-t="${q.t}" title="Ir a ese momento"><time>${hms(q.t)}</time><span>${esc(q.m)}</span></button></li>`).join('')}</ul>` : ''}
    ${x.bien.length ? `<p class="exb">${x.bien.map(b => `<span>✓ ${b}</span>`).join('')}</p>` : ''}${x.no.length ? `<p class="rnote2">Sin mirar: ${esc(x.no.join('; '))}.</p>` : ''}
    <div class="exq"><b>¿Algo ha ido mal?</b><button type="button" data-c="exno" aria-pressed="${m.resp === 'bien'}" title="Todo ha ido bien con la app en este vuelo">No, todo bien</button><button type="button" data-c="exsi" aria-pressed="${m.resp === 'mal'}" title="Contárselo a los desarrolladores: ves lo que se manda antes de enviarlo">Sí, contarlo</button></div><p class="rnote2">Esto lo mira tu aparato y no se manda. Juzga a la app, no cómo has volado.</p></section>`;
}
// contarlo: el buzón, en el momento del vuelo, con lo que ha encontrado la app en una línea
function cuentalo(x, m, F) {
  const q = x.mal[0]; let r = m.r1 - 1000; if (q) { const f = F.find(f => f[0] >= q.t); if (f) r = f[1]; } CV().buzon.abre('fallo', null, null, {t: r, m: x.mal.length ? x.mal.map(y => y.m).join(' · ').slice(0, 215) : 'la app no ha encontrado nada'});
}
CV().examen = {mira, cuenta, html, cuentalo};
}
