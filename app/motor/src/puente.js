// Lo que comparten la app (rutaoptima.js) y el MCP (mcp/): del avión tal como lo escribe el piloto a la entrada del motor, del resultado a los puntos de una
// ruta de la app, y el enlace que abre esa ruta en Pista Libre. No depende de Node ni del navegador.

/** Los datos del avión que pide «Mi avión»: [clave, nombre, unidad (v: nudos), mínimo, máximo, ayuda, opcional]. */
export const CAMPOS_AVION = [['crucero', 'Velocidad de crucero', 'v', 30, 250, 'La que marca el anemómetro en crucero. En altura vas más rápido de lo que marca: la app lo tiene en cuenta (un 2 % cada 1.000 ft)'], ['lh', 'Consumo en crucero', 'L/h', 2, 120, 'Litros por hora a esa velocidad'],
  ['skt', 'Velocidad de subida', 'v', 25, 200, 'La de mejor régimen, normalmente la Vy'], ['sfpm', 'Régimen de subida', 'ft/min', 100, 3000, 'El que consigues con el peso con el que vuelas. En altura sube menos: no pongas el del folleto'], ['slh', 'Consumo en subida', 'L/h', 2, 160, 'Litros por hora subiendo'],
  ['bfpm', 'Régimen de bajada', 'ft/min', 100, 2000, 'Al que bajas normalmente'], ['techo', 'Techo', 'ft', 2000, 19500, 'Lo más alto a lo que quieres o puedes ir'], ['util', 'Combustible utilizable', 'L', 5, 600, 'Con el que vas a salir, sin contar lo que no se puede usar'],
  ['fineza', 'Fineza', '', 4, 60, 'Cuántos metros planea por cada metro que baja, sin motor. Sirve para no alejarse de la costa más de lo que se puede planear', true]];

export const avionMotor = av => ({nombre: av.nombre || 'mi avión', crucero: [{alt_ft: 0, tas_kt: av.crucero, consumo_lh: av.lh}, {alt_ft: 10000, tas_kt: av.crucero * 1.2, consumo_lh: av.lh}], subida: {kt: av.skt, fpm: av.sfpm, consumo_lh: av.slh},
  bajada: {fpm: av.bfpm}, techo_ft: av.techo, combustible_util_l: av.util, ...(av.comb === 'gas' ? {combustibles: ['ul91', 'mogas', 'avgas'], tipo_combustible: 'ul91'} : av.comb ? {tipo_combustible: av.comb} : {}), ...(av.fineza ? {fineza: av.fineza} : {})});

/** Del resultado del motor a una ruta de la app: {ids, alts}. Un punto donde gira o donde vuelve a subir tras bajar; cada tramo, a su altitud más alta. */
export function aRuta(r) {
  if (r.etapas) { const L = r.etapas.map(aRuta); return {ids: L.flatMap((x, i) => i ? x.ids.slice(1) : x.ids), alts: L.flatMap(x => x.alts)}; }
  const T = [], P = [], A = [], V = new Map(); let alt = 0, via = null; for (const t of r.tramos) { if (t.distancia_nm > 0.01 && t.derrota_v != null) { if (via) V.set(t, via); via = null; T.push(t); } if (t.via) via = t.via; }      // V: los tramos que empiezan en un punto por el que se pidió pasar
  T.forEach((t, i) => {
    const q = T[i - 1], gira = q && Math.abs((t.derrota_v - q.derrota_v + 540) % 360 - 180) > 1.5, sube = q && t.hasta.alt_ft > t.desde.alt_ft && q.hasta.alt_ft <= q.desde.alt_ft, baja = q && q.hasta.alt_ft < q.desde.alt_ft && t.hasta.alt_ft >= t.desde.alt_ft;
    if (gira || sube || baja || V.has(t)) { P.push(V.get(t) || {lat: t.desde.lat, lon: t.desde.lon}); A.push(alt); alt = 0; } alt = Math.max(alt, t.desde.alt_ft * (i ? 1 : 0), t.hasta.alt_ft);
  });
  A.push(alt); const red = v => +v.toFixed(5);
  return {ids: [r.origen.id, ...P.map(p => p.id || `usr:${red(p.lat)},${red(p.lon)}`), r.destino.id], alts: A.map(a => Math.min(19500, Math.max(500, Math.round(a / 100) * 100)))};
}

/** El enlace que abre una ruta en Pista Libre, en la recámara: {n, ids, alts, kt}. Lo lee app/ruta.js. */
export function enlaceRuta({n, ids, alts, kt}, base = 'https://ahidalgo1961.github.io/pista-libre/') {
  const c = v => encodeURIComponent(v); return `${base}#ruta=${ids.map(c).join('|')}&alts=${alts.map(a => a ?? '').join('|')}${kt ? `&kt=${Math.round(kt)}` : ''}${n ? `&n=${c(n)}` : ''}`;
}
