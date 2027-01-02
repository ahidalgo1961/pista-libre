// El avión lo pone el piloto: el motor no inventa ningún dato de rendimiento. Si falta algo, lo dice.

const num = x => typeof x === 'number' && Number.isFinite(x);

/**
 * Comprueba y normaliza el avión de la entrada. Devuelve {avion, avisos} o lanza un Error con lo que falta.
 * crucero: {tas_kt, consumo_lh} o lista [{alt_ft, tas_kt, consumo_lh}] (se interpola por altitud).
 * subida: {kt, fpm, consumo_lh} o lista [{alt_ft, kt, fpm, consumo_lh}] (en altura el avión sube menos); bajada: {fpm, kt?, consumo_lh?}; techo_ft; combustible_util_l.
 */
export function normalizaAvion(a) {
  const faltan = [], avisos = [];
  if (!a || typeof a !== 'object') throw new Error('Falta el avión.');
  let crucero = Array.isArray(a.crucero) ? a.crucero : a.crucero ? [{alt_ft: 0, ...a.crucero}] : null;
  if (!crucero?.length) faltan.push('crucero (tas_kt y consumo_lh)');
  else crucero.forEach((c, i) => { if (!num(c.tas_kt) || c.tas_kt <= 0) faltan.push(`crucero[${i}].tas_kt`); if (!num(c.consumo_lh) || c.consumo_lh <= 0) faltan.push(`crucero[${i}].consumo_lh`); if (crucero.length > 1 && !num(c.alt_ft)) faltan.push(`crucero[${i}].alt_ft`); });
  let subida = Array.isArray(a.subida) ? a.subida : a.subida ? [{alt_ft: 0, ...a.subida}] : [{}];
  const b = a.bajada || {};
  subida.forEach((x, i) => { const nm = subida.length > 1 ? `subida[${i}]` : 'subida';
    if (!num(x.kt) || x.kt <= 0) faltan.push(`${nm}.kt`); if (!num(x.fpm) || x.fpm <= 0) faltan.push(`${nm}.fpm`);
    if (!num(x.consumo_lh) || x.consumo_lh <= 0) faltan.push(`${nm}.consumo_lh`); if (subida.length > 1 && !num(x.alt_ft)) faltan.push(`${nm}.alt_ft`); });
  if (!num(b.fpm) || b.fpm <= 0) faltan.push('bajada.fpm');
  if (!num(a.techo_ft) || a.techo_ft <= 0) faltan.push('techo_ft');
  if (!num(a.combustible_util_l) || a.combustible_util_l <= 0) faltan.push('combustible_util_l');
  if (faltan.length) throw new Error(`Faltan datos del avión: ${faltan.join(', ')}.`);
  crucero = [...crucero].sort((x, y) => x.alt_ft - y.alt_ft);
  subida = [...subida].sort((x, y) => x.alt_ft - y.alt_ft);
  const interp = (L, alt, campos) => {
    if (L.length === 1 || alt <= L[0].alt_ft) return L[0];
    for (let i = 1; i < L.length; i++) if (alt <= L[i].alt_ft) {
      const p = L[i - 1], q = L[i], f = (alt - p.alt_ft) / (q.alt_ft - p.alt_ft), r = {};
      for (const c of campos) r[c] = p[c] + (q[c] - p[c]) * f; return r;
    }
    return L[L.length - 1];
  };
  const sub = alt => { const x = interp(subida, alt, ['kt', 'fpm', 'consumo_lh']); return {kt: x.kt, fpm: x.fpm, lh: x.consumo_lh}; };
  const s = {kt: Math.max(...subida.map(x => x.kt)), consumo_lh: Math.min(...subida.map(x => x.consumo_lh))};
  const cr = alt => {
    if (crucero.length === 1 || alt <= crucero[0].alt_ft) return crucero[0];
    for (let i = 1; i < crucero.length; i++) if (alt <= crucero[i].alt_ft) {
      const p = crucero[i - 1], q = crucero[i], f = (alt - p.alt_ft) / (q.alt_ft - p.alt_ft);
      return {tas_kt: p.tas_kt + (q.tas_kt - p.tas_kt) * f, consumo_lh: p.consumo_lh + (q.consumo_lh - p.consumo_lh) * f};
    }
    return crucero[crucero.length - 1];
  };
  const tasMaxCrucero = Math.max(...crucero.map(c => c.tas_kt)), consumoMaxCrucero = Math.max(...crucero.map(c => c.consumo_lh));
  if (!num(b.kt)) avisos.push('No se ha dado la velocidad de bajada: se usa la de crucero.');
  if (!num(b.consumo_lh)) avisos.push('No se ha dado el consumo en bajada: se usa el de crucero (queda del lado de la prudencia).');
  if (subida.length === 1) avisos.push('La subida no cambia con la altitud: en altura el avión sube menos de lo calculado.');
  if (crucero.length === 1) avisos.push('El crucero no cambia con la altitud (solo se ha dado una velocidad y un consumo).');
  return {
    avisos,
    avion: {
      nombre: a.nombre || 'avión sin nombre', crucero: cr, fineza: num(a.fineza) && a.fineza > 0 ? a.fineza : null, techo_ft: a.techo_ft, util_l: a.combustible_util_l, tipo_combustible: a.tipo_combustible || null,
      subida: sub,
      bajada: {fpm: b.fpm, kt: num(b.kt) ? b.kt : null, lh: num(b.consumo_lh) ? b.consumo_lh : null},
      tasMax: Math.max(tasMaxCrucero, s.kt, num(b.kt) ? b.kt : 0), consumoMaxCrucero,
      // consumo mínimo por hora entre todos los regímenes (para la estimación optimista del A*)
      lhMin: Math.min(...crucero.map(c => c.consumo_lh), s.consumo_lh, num(b.consumo_lh) ? b.consumo_lh : Infinity),
    },
  };
}
