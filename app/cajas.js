{
// Otras cajas de sensores, comerciales o caseras, como fuente de sensores.js: cualquiera que mande líneas de texto por wifi (UDP o TCP). Dos formatos:
// · «$PLM,rpm=4980,aceT=92,aceP=3.4*5D»: el abierto de Pista Libre (manual.html#sensores). Los nombres son los canales de sensores.js. Un sensor propio va como «x:Nombre:unidad=valor».
// · «$POV,P,1018.35,Q,23.3*..»: el de OpenVario (github.com/Turbo87/openvario-protocol): P y R presión estática y total en hPa, Q dinámica en Pa, S TAS en km/h, T temperatura, H humedad, E variómetro de energía total en m/s.
// La suma tras el * es la de NMEA (XOR de lo que hay entre $ y *) y es obligatoria: una cifra estropeada por el camino no se puede enseñar como buena.
const CV = () => window.CV, KT = 0.514444, P0 = 1013.25;
const suma = b => { let s = 0; for (let i = 0; i < b.length; i++) s ^= b.charCodeAt(i); return s.toString(16).toUpperCase().padStart(2, '0'); };
const num = t => /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? +t : null;
// la presión dinámica (hPa), en velocidad indicada (kt): la fórmula del anemómetro, con el aire del nivel del mar
const iasDe = q => q <= 0 ? 0 : 340.294 / KT * Math.sqrt(5 * ((q / P0 + 1) ** (2 / 7) - 1));
const NOM = new Map(Object.keys(CV().sensores.CAN).map(k => [k.toLowerCase(), k]));
function lee(l) {
  const m = /^\$([^*]+)\*([0-9A-Fa-f]{2})$/.exec(l.trim()); if (!m) return {mal: 'falta el $ del principio o la suma del final (*hh)'}; if (suma(m[1]) !== m[2].toUpperCase()) return {mal: `la suma no cuadra: debería ser ${suma(m[1])}`};
  const [t, ...c] = m[1].split(','), v = {}, otros = [];
  if (t === 'PLM') {
    const no = []; for (const x of c) { const i = x.lastIndexOf('='), k = x.slice(0, i).trim(), n = num(x.slice(i + 1).trim()); if (i < 1) { no.push(x); continue; } if (n == null) { if (x.slice(i + 1).trim()) no.push(x); continue; }      // (vacío: sin dato)
      const p = /^x:([^:]{1,24})(?::([^:]{0,8}))?$/.exec(k); if (p) otros.push([p[1].trim(), n, (p[2] || '').trim()]); else if (NOM.has(k.toLowerCase())) v[NOM.get(k.toLowerCase())] = n; else no.push(k); }
    if (no.length) avisa(no); if (!Object.keys(v).length && !otros.length) return {mal: no.length ? `no conozco: ${no.slice(0, 4).join(', ')}` : 'sin ningún dato'};
    return {tipo: 'PLM', v: {...v, ...(otros.length ? {otros} : {})}};
  }
  if (t === 'POV') {
    const D = {}; for (let i = 0; i + 1 < c.length; i += 2) { const n = num(c[i + 1]); if (n != null) D[c[i]] = n; }
    if (D.P != null) v.ps = D.P; const q = D.Q != null ? D.Q / 100 : D.R != null && D.P != null ? D.R - D.P : null; if (q != null) v.ias = iasDe(q); if (D.S != null) v.tas = D.S / 1.852; if (D.T != null) v.oat = D.T;
    if (D.H != null) otros.push(['Humedad', D.H, '%']); if (D.E != null) otros.push(['Variómetro de energía total', D.E, 'm/s']);
    return Object.keys(v).length || otros.length ? {tipo: 'POV', v: {...v, ...(otros.length ? {otros} : {})}} : {mal: 'sin ningún dato que conozca'};
  }
  return {mal: `no conozco las líneas $${t}`};
}
const dichos = new Set(), avisa = L => { for (const k of L) if (!dichos.has(k) && dichos.size < 40) { dichos.add(k); CV().log?.('sensores', `Otra caja: no conozco el dato «${k}»`, 1); } };
const f = CV().sensores.fuente({id: 'caja', nombre: 'Otra caja', d: 'Comercial o casera: motor, presiones, actitud… El formato está en el manual.', plugin: 'Caja', clave: 'pistalibre-caja-sensores', pri: 2, puerto: 49160, lee, pista: 'Une el teléfono a su wifi. Tiene que mandar líneas $PLM o $POV al puerto que pone en «Conexión».'});
CV().cajas = {lee, suma, iasDe, mete: L => CV().sensores.mete(f, L)};
}
