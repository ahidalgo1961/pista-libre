{
// Los seis relojes clásicos, SOLO en el simulador (herramienta de escuela): anemómetro, horizonte artificial, altímetro,
// coordinador de virajes, direccional y variómetro. Marcan los datos del avión simulado (velocidad respecto al aire,
// altitud verdadera, régimen, rumbo y viraje), que son exactos. Con el GPS real no se muestran: el teléfono no mide
// el aire ni la presión. El altímetro tiene ventanilla de QNH: el simulador tiene su «QNH del día» (el METAR más cercano
// o el que ponga el instructor) y, si lo calas mal, marca mal (unos 27 ft por hPa), como en el avión.
// Se puede elegir entre los seis relojes clásicos o una pantalla de vuelo digital moderna (PFD, «cabina de cristal»):
// horizonte a todo el fondo, cintas de velocidad y altitud, variómetro, cinta de rumbo, viento, velocidad sobre el suelo
// y el punto al que vas.
const CV = () => window.CV;
const KEY = 'pistalibre-relojes', VKEY = 'pistalibre-vel', MKEY = 'pistalibre-relojes-min', DKEY = 'pistalibre-relojes-modo';
const digital = () => localStorage.getItem(DKEY) === 'digital';
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const FT_HPA = 27.3;
const VDEF = {vs0: 35, vs1: 40, vfe: 65, vno: 95, vne: 115};
const vel = () => { try { return {...VDEF, ...JSON.parse(localStorage.getItem(VKEY) || '{}')}; } catch { return {...VDEF}; } };
const on = () => localStorage.getItem(KEY) === '1';
const nm = (a, b) => CV().km(a, b) / 1.852;

// ---------- dibujo ----------
const pol = (r, a) => [(r * Math.sin(rad(a))).toFixed(2), (-r * Math.cos(rad(a))).toFixed(2)];
const arco = (r, a0, a1) => { const [x0, y0] = pol(r, a0), [x1, y1] = pol(r, a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
const raya = (r0, r1, a, cls) => { const [x0, y0] = pol(r0, a), [x1, y1] = pol(r1, a); return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="${cls}"/>`; };
const num = (r, a, t, cls = 'inum') => { const [x, y] = pol(r, a); return `<text x="${x}" y="${(+y + 3.4).toFixed(1)}" class="${cls}">${t}</text>`; };
const caja = (cont, titulo, sin) => `<svg viewBox="-50 -50 100 100" class="instsvg" role="img" aria-label="${titulo}">
  <circle r="49" class="ibisel"/>${sin ? '' : '<circle r="45" class="icara"/>'}${cont}</svg>`;
const aguja = (cls, l = 38, w = 2.6) => `<g class="iag ${cls}"><path d="M${-w} 9L0 ${-l}L${w} 9Z"/><circle r="3.2" class="iejecap"/></g>`;

function asi() {
  // (a: de nudos a ángulo; la esfera, en la unidad elegida)
  const V = vel(), f = CV().uv.f, km = f !== 1, G = km ? 40 : 20, max = Math.ceil(V.vne * f * 1.15 / G) * G, a = v => -160 + Math.min(max, Math.max(0, v * f)) / max * 320;
  let t = '';
  for (let v = 0; v <= max; v += G / 4) { const big = v % G === 0; t += raya(44, big ? 37 : v % (G / 2) ? 41.5 : 39.5, a(v / f), 'itick' + (big ? ' big' : '')); if (big && v) t += num(30, a(v / f), v); }
  const arcs = `<path d="${arco(40.5, a(V.vs0), a(V.vfe))}" class="iarc blanco"/><path d="${arco(43, a(V.vs1), a(V.vno))}" class="iarc verde"/>
    <path d="${arco(43, a(V.vno), a(V.vne))}" class="iarc amarillo"/>${raya(45, 35, a(V.vne), 'ivne')}`;
  return {a, html: caja(`${arcs}${t}<text y="13" class="ilbl">${CV().uv.id === 'kmh' ? 'KM/H' : 'KT'}</text><text y="20.5" class="ilbl2 r-iasl">IAS</text>${aguja('r-ias')}`, 'Anemómetro')};
}
function actitud() {
  const k = 1.6;            // px por grado de cabeceo
  let esc = '';
  for (const p of [-20, -15, -10, -5, 5, 10, 15, 20]) { const w = p % 10 ? 7 : 13; esc += `<line x1="${-w}" x2="${w}" y1="${-p * k}" y2="${-p * k}" class="ipitch"/>${p % 10 ? '' : `<text x="${w + 6}" y="${-p * k + 3}" class="ipnum">${Math.abs(p)}</text>`}`; }
  let roll = '';
  for (const b of [-60, -30, -20, -10, 10, 20, 30, 60]) roll += raya(40, Math.abs(b) >= 30 ? 34 : 36.5, b, 'iroll');
  return caja(`<defs><clipPath id="rclip"><circle r="40"/></clipPath></defs>
    <g clip-path="url(#rclip)"><g class="iag r-hor"><rect x="-120" y="-240" width="240" height="240" class="icielo"/><rect x="-120" y="0" width="240" height="240" class="itierra"/>
      <line x1="-120" x2="120" y1="0" y2="0" class="ihorlin"/>${esc}</g></g>
    <circle r="40" class="iaro"/>${roll}<path d="M0 -40L-3 -45L3 -45Z" class="iroll0"/>
    <g class="iag r-bank"><path d="M0 -39L-3.2 -33.5L3.2 -33.5Z" class="ibankp"/></g>
    <path d="M-26 0H-9L-5 5L0 0L5 5L9 0H26" class="iavion"/><circle r="1.8" class="iavionc"/>`, 'Horizonte artificial', false);
}
function alti() {
  let t = '';
  for (let k = 0; k < 50; k++) { const big = k % 5 === 0; t += raya(44, big ? 37.5 : 41, k * 7.2, 'itick' + (big ? ' big' : '')); if (big) t += num(31, k * 7.2, k / 5); }
  return caja(`${t}<rect x="-11" y="13" width="22" height="8.5" rx="1.5" class="ikoll"/><text y="19.5" class="ikolt r-qnh">1013</text>
    <text y="-15" class="idig r-altd"></text><text y="-8.5" class="ilbl2">ALT ft ×100</text>
    <g class="iag r-a10k"><path d="M-0.8 0L0 -43L0.8 0Z"/><path d="M-3.5 -37L0 -44L3.5 -37Z"/></g>${aguja('r-a1k', 23, 3.8)}${aguja('r-a100', 40, 2.2)}`, 'Altímetro');
}
function coord() {
  return caja(`${raya(44, 35, -90, 'itick big')}${raya(44, 35, 90, 'itick big')}${raya(44, 35, -110, 'itick big rstd')}${raya(44, 35, 70, 'itick big rstd')}
    <text x="-36" y="27" class="ilbl">L</text><text x="36" y="27" class="ilbl">R</text><text y="-22" class="ilbl2">VIRAJE COORD.</text><text y="38" class="ilbl2">2 MIN</text>
    <g class="iag r-tc"><path d="M-30 0H-8A8 8 0 0 1 8 0H30" class="iavtc"/><path d="M0 -8V-15" class="iavtc"/><path d="M-6 6H6" class="iavtc"/></g>
    <path d="M-17 18Q0 26 17 18" class="itubo"/><circle cx="0" cy="22" r="3.6" class="ibola"/>`, 'Coordinador de virajes');
}
function dg() {
  let card = '';
  for (let a = 0; a < 360; a += 5) { const big = a % 30 === 0; card += raya(44, big ? 37.5 : a % 10 ? 41.5 : 39.5, a, 'itick' + (big ? ' big' : '')); if (big) card += num(30.5, a, {0: 'N', 90: 'E', 180: 'S', 270: 'W'}[a] ?? a / 10, a % 90 ? 'inum' : 'inum card'); }
  return caja(`<g class="iag r-card">${card}</g>
    <g class="iag r-crs"><path d="M0 -26V26M0 -32L-4 -24H4Z" class="icrs"/></g>
    <g class="iag r-bug"><path d="M-4 -45H4V-41L0 -39L-4 -41Z" class="ibug"/></g>
    <path d="M0 -45L-3 -50H3Z" class="ilubber"/><path d="M0 -10V8M-9 -2H9M-4 7H4" class="iavdg"/>`, 'Direccional');
}
function vsi() {
  const a = v => -90 + Math.max(-2000, Math.min(2000, v)) / 2000 * 170;
  let t = '';
  for (let v = -2000; v <= 2000; v += 100) {
    if (Math.abs(v) > 1000 && v % 500) continue;
    const big = v % 500 === 0; t += raya(44, big ? 37.5 : 41, a(v), 'itick' + (big ? ' big' : ''));
    if (big && Math.abs(v) !== 2000) t += num(30, a(v), Math.abs(v / 100));
  }
  return {a, html: caja(`${t}<text x="-13" y="-17" class="ilbl2">▲ SUBE</text><text x="-13" y="22" class="ilbl2">▼ BAJA</text>
    <text x="14" y="-2" class="ilbl">VS</text><text x="14" y="5.5" class="ilbl2">ft/min ×100</text><text x="14" y="14" class="idig r-vsd"></text>${aguja('r-vs', 38, 2.6)}`, 'Variómetro')};
}

// ---------- pantalla digital (PFD) ----------
// 400×300: centro del horizonte en (200,120); 4 px por grado de cabeceo
// sobre la vista 3D (visión sintética), la escala de cabeceo va a 6 px por grado, a juego con la cámara
const PC = {x: 200, y: 120};
let PK = 4;
function pfd() {
  let esc = '';
  for (let p = -30; p <= 30; p += 2.5) {
    if (!p) continue;
    const y = PC.y - p * PK, w = p % 10 === 0 ? 34 : p % 5 === 0 ? 20 : 9;
    esc += `<line x1="${PC.x - w}" x2="${PC.x + w}" y1="${y}" y2="${y}" class="pladder"/>`;
    if (p % 10 === 0) esc += `<text x="${PC.x - w - 4}" y="${y + 4}" class="pln" text-anchor="end">${Math.abs(p)}</text><text x="${PC.x + w + 4}" y="${y + 4}" class="pln">${Math.abs(p)}</text>`;
  }
  let roll = '';
  for (const b of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
    const big = b % 30 === 0, a = rad(b), r0 = 92, r1 = big ? 102 : 98;
    roll += `<line x1="${(PC.x + r0 * Math.sin(a)).toFixed(1)}" y1="${(PC.y - r0 * Math.cos(a)).toFixed(1)}" x2="${(PC.x + r1 * Math.sin(a)).toFixed(1)}" y2="${(PC.y - r1 * Math.cos(a)).toFixed(1)}" class="proll"/>`;
  }
  const arcR = 92, a60 = rad(60);
  return `<svg viewBox="0 0 400 300" class="pfdsvg" role="img" aria-label="Pantalla de vuelo digital">
    <defs><clipPath id="pclip"><rect width="400" height="246" class="p-clipr"/></clipPath>
      <clipPath id="pspd"><rect x="8" y="26" width="62" height="188"/></clipPath><clipPath id="palt"><rect x="316" y="26" width="64" height="188"/></clipPath>
    </defs>
    <rect width="400" height="300" class="pfdfondo"/>
    <g clip-path="url(#pclip)"><g class="p-hor"><rect x="-600" y="-900" width="1600" height="1020" class="pcielo"/><rect x="-600" y="120" width="1600" height="1020" class="ptierra"/>
      <line x1="-600" x2="1000" y1="120" y2="120" class="phorlin"/>${esc}</g></g>
    <path d="M${(PC.x - arcR * Math.sin(a60)).toFixed(1)} ${(PC.y - arcR * Math.cos(a60)).toFixed(1)}A${arcR} ${arcR} 0 0 1 ${(PC.x + arcR * Math.sin(a60)).toFixed(1)} ${(PC.y - arcR * Math.cos(a60)).toFixed(1)}" class="proll"/>${roll}
    <path d="M200 27L195 19H205Z" class="proll0"/>
    <g class="p-bank"><path d="M200 29L194.5 38H205.5Z" class="pbankp"/><path d="M193.5 40H206.5L208 44H192Z" class="pslip"/></g>
    <path d="M160 120H181V124.5M240 120H219V124.5" class="pavion0"/><path d="M160 120H181V124.5M240 120H219V124.5" class="pavion"/><circle cx="200" cy="120" r="1.7" class="pavionc"/>
    <g class="p-fpv" clip-path="url(#pclip)"><g><circle r="4.2"/><path d="M-11 0H-4.2M4.2 0H11M0-4.2V-8.5"/></g></g>
    <g class="p-izq"><rect x="8" y="26" width="62" height="188" class="ptape"/><g clip-path="url(#pspd)"><g class="p-spd"></g></g>
    <path d="M10 109H56L66 120L56 131H10Z" class="pbox"/><text x="52" y="127" class="pval" text-anchor="end"><tspan class="p-spdv">0</tspan></text>
    <rect x="8" y="6" width="62" height="18" rx="2" class="pselbox"/><text x="39" y="19.5" class="psel p-vsel" text-anchor="middle">IAS</text>${hitBug('gs', 6, 3, 66, 24, 'la velocidad')}</g>
    <g class="p-der">    <rect x="316" y="26" width="64" height="188" class="ptape"/><g clip-path="url(#palt)"><g class="p-alt"></g></g>
    <path d="M326 109H378V131H326L318 120Z" class="pbox"/><text x="374" y="127" class="pval" text-anchor="end"><tspan class="p-altv">0</tspan></text>
    <rect x="316" y="6" width="64" height="18" rx="2" class="pselbox"/><text x="348" y="19.5" class="psel p-sel" text-anchor="middle"></text>
    <rect x="316" y="217" width="64" height="18" rx="2" class="pbarobox"/><text x="348" y="230.5" class="pbaro p-baro" text-anchor="middle">1013 hPa</text><rect x="313" y="26" width="69" height="212" class="palthit"><title>Toca para ver de dónde sale la altitud y cambiar el QNH</title></rect>
    <rect x="383" y="30" width="15" height="180" class="pvsback"/>
    <g class="pvsesc">${[-2000, -1000, -500, 500, 1000, 2000].map(v => `<line x1="383" x2="${Math.abs(v) % 1000 ? 387 : 389}" y1="${(120 - v * 0.045).toFixed(1)}" y2="${(120 - v * 0.045).toFixed(1)}"/>${Math.abs(v) % 1000 ? '' : `<text x="391" y="${(123 - v * 0.045).toFixed(1)}">${Math.abs(v / 1000)}</text>`}`).join('')}<line x1="383" x2="391" y1="120" y2="120"/></g>
    <path d="" class="pbugr p-vsap"/><path d="" class="pbug p-vsbug"/>
    <line x1="383" y1="120" x2="398" y2="120" class="p-vs pvsag"/><text x="399" y="222" class="pvsv p-vsv" text-anchor="end"></text>
    <text x="399" y="243" class="psel pvssel p-vssel" text-anchor="end"></text>${hitBug('altSel', 314, 3, 68, 24, 'la altitud')}${hitBug('vsSel', 352, 233, 48, 14, 'el régimen vertical')}</g>
    <text x="200" y="14" class="pwp p-wp" text-anchor="middle"></text>
    <g class="p-pie"><rect x="0" y="246" width="400" height="54" class="pbanda"/>
    <g class="p-rosag">${rosa()}
    <path d="M181 172H219V187H204.5L200 194.5L195.5 187H181Z" class="pbox"/><text x="200" y="184.2" class="phdgv p-hdgv" text-anchor="middle">000</text></g>
    <g class="p-hdgselb"><text x="136" y="266" class="pinfo pk2" text-anchor="end">RUMBO</text><text x="136" y="279" class="psel p-hdgsel" text-anchor="end"></text>${hitBug('sel', 96, 255, 44, 28, 'el rumbo')}</g>
    <g class="p-tramo"><text x="264" y="266" class="pinfo pk2">TRAMO</text><text x="264" y="279" class="pinfo p-crs"></text></g>
    <g class="p-izq"><text x="8" y="258" class="pinfo"><tspan class="pk p-tasl">TAS</tspan> <tspan class="p-tas">0</tspan></text><text x="8" y="273" class="pinfo"><tspan class="pk">GS</tspan> <tspan class="p-gs">0</tspan></text>
    <text x="8" y="288" class="pinfo"><tspan class="pk">TRK</tspan> <tspan class="p-trk">000°</tspan></text></g>
    <g class="p-der"><g class="p-wind"><text x="392" y="260" class="pinfo" text-anchor="end"><tspan class="pk">VIENTO</tspan></text><text x="392" y="276" class="pinfo p-windt" text-anchor="end"></text>
      <g class="p-windf"><path d="M0 -8V7M-4 2L0 8L4 2" class="pwflecha"/></g></g></g></g>
    </svg>`;
}
// ---------- la rosa: rumbo, derrota, la ruta y cuánto te desvías de ella ----------
// La carta gira y el avión mira siempre hacia arriba. Rumbo: la ventana de arriba. Derrota: triángulo magenta en el borde. Rumbo elegido: marca cian. Tramo de la ruta: flecha magenta partida; el trozo del medio
// se aparta hacia donde queda la línea. Rumbo directo al punto: flecha fina verde azulada. Son los colores de costumbre en las cabinas digitales: magenta, el GPS; cian, lo que eliges tú; verde azulado, la otra ayuda
const RO = {x: 200, y: 244, r: 48}, ROSEC = 5, ROSET = 1;      // millas a tope de escala: en ruta y a menos de 10 NM del destino
function rosa() {
  const {r} = RO; let c = '';
  for (let a = 0; a < 360; a += 5) { const g = a % 10 === 0; c += `<path d="M0 ${-r}V${-r + (g ? 6 : 3.5)}" transform="rotate(${a})"/>`; }
  let n = ''; for (let a = 0; a < 360; a += 30) n += `<text data-a="${a}" class="${a % 90 ? '' : 'car'}">${{0: 'N', 90: 'E', 180: 'S', 270: 'W'}[a] ?? a / 10}</text>`;
  const fijo = [45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M0 ${-r - 2}V${-r - (a % 90 ? 6 : 7.5)}" transform="rotate(${a})"/>`).join('');
  return `<g class="p-rosa" transform="translate(${RO.x} ${RO.y})"><circle r="${r + 1}" class="rofon"/><g class="rofij">${fijo}</g>
    <g class="ro-carta"><g class="roray">${c}</g><g class="ronum">${n}</g></g>
    <g class="ro-punto" style="display:none"><path d="M0 ${-r + 2}V-22M0 22V${r - 2}" class="rob"/><path d="M-4.5 ${-r + 10}L0 ${-r + 4}L4.5 ${-r + 10}" class="rob"/></g>
    <g class="ro-ruta" style="display:none"><path d="M0 ${-r + 8}V-20M0 20V${r - 2}" class="rom"/><path d="M0 ${-r + 1}L-5 ${-r + 10}H5Z" class="romf"/><g class="ropun">${[-26, -13, 13, 26].map(x => `<circle cx="${x}" r="1.5"/>`).join('')}</g><path d="M0 -18V18" class="rom ro-desv"/></g>
    <g class="ro-bug"><path d="M-6 ${-r - 1}H-2.6L0 ${-r + 3.2}L2.6 ${-r - 1}H6V${-r + 6}H-6Z" class="pbug"/></g><g class="ro-bugap" style="display:none"><path d="M-6 ${-r - 1}H-2.6L0 ${-r + 3.2}L2.6 ${-r - 1}H6V${-r + 6}H-6Z" class="pbugr"/></g>
    <g class="ro-trk" style="display:none"><path d="M0 ${-r + 7}L-4.2 ${-r}H4.2Z" class="romf rot"/></g>
    <path d="M0 -6V7M-7.5 0H7.5M-3 6.2H3" class="roav"/><text x="17.5" y="15" class="roesc"></text></g>`;
}
const p3 = n => String(Math.round((n % 360 + 360) % 360) || 360).padStart(3, '0');
// el FD (director de vuelo): unas barras magenta; se vuela llevando el avión amarillo hasta ellas
function pintaFD(svg, s, bank, pitch) {
  let g = svg.querySelector('.p-fd'); if (!s.fd || s.real) { if (g) g.style.display = 'none'; return; }
  if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.setAttribute('class', 'p-fd'); g.setAttribute('d', `M${PC.x - 58} ${PC.y + 13}L${PC.x} ${PC.y - 3}L${PC.x + 58} ${PC.y + 13}`); svg.querySelector('.p-hor').parentNode.after(g); }
  g.style.display = ''; g.setAttribute('transform', `translate(0 ${(Math.max(-14, Math.min(14, pitch - s.fd.pitch)) * PK).toFixed(1)}) rotate(${Math.max(-40, Math.min(40, s.fd.bank - bank)).toFixed(1)} ${PC.x} ${PC.y})`);
}
// el tramo que se sigue: su rumbo, el directo al punto y el desvío (NM, + si estás a la derecha de la línea)
function tramoRosa(s) {
  const G = CV().guia?.ruta, i = CV().rutaActiva?.(), N = i == null ? null : CV().vueloCtl?.nav?.(); if (i == null || !N?.to || !G?.pts?.length) return s.crs != null ? {crs: s.crs, pto: null, xt: 0, esc: ROSEC} : null;
  const leg = i >= 0 && !G.esDirecta && G.pts[i + 1], crs = leg ? G.course(i) : N.b, fin = N.resto ?? N.d;
  return {crs, pto: N.b, xt: N.xt || 0, esc: fin != null && fin < 10 ? ROSET : ROSEC};
}
function pintaPfd(s, ias, ind, qs, bank, pitch) {
  const q = sel => inst.querySelector(sel), V = vel();
  q('.p-hor').setAttribute('transform', `rotate(${(-bank).toFixed(1)} ${PC.x} ${PC.y}) translate(0 ${(Math.max(-30, Math.min(30, pitch)) * PK).toFixed(1)})`);
  q('.p-bank').setAttribute('transform', `rotate(${(-bank).toFixed(1)} ${PC.x} ${PC.y})`);
  q('.pslip').setAttribute('transform', `translate(${(s.slip * 9).toFixed(1)} 0)`);
  // vector de trayectoria: hacia dónde va de verdad el avión sobre el terreno (con viento de lado, a un lado del morro)
  { const g = q('.p-fpv'), v = s.gs ?? s.tas, ok = !s.suelo && v > 25 && s.trk != null; g.style.display = ok ? '' : 'none';
    if (ok) { const der = ((s.trk - s.hdg) % 360 + 540) % 360 - 180, sube = Math.atan2(s.vs, v * 101.27) / rad(1), X = Math.max(-34, Math.min(34, der)) * PK, Y = Math.max(-18, Math.min(18, pitch - sube)) * PK, a = -rad(bank);
      g.firstElementChild.setAttribute('transform', `translate(${(PC.x + X * Math.cos(a) - Y * Math.sin(a)).toFixed(1)} ${(PC.y + X * Math.sin(a) + Y * Math.cos(a)).toFixed(1)})`); } }
  // cinta de velocidad: 3,2 px por nudo, con las franjas de colores de tu avión
  const KS = 3.2, ys = v => (PC.y - (v - ias) * KS).toFixed(1);
  let t = '';
  const fr = (a, b, cls, x = 64, w = 6) => { const y0 = +ys(b), y1 = +ys(a); if (y1 > 20 && y0 < 220) t += `<rect x="${x}" y="${y0}" width="${w}" height="${(y1 - y0).toFixed(1)}" class="${cls}"/>`; };
  fr(V.vs0, V.vfe, 'pfr blanco', 61, 3); fr(V.vs1, V.vno, 'pfr verde'); fr(V.vno, V.vne, 'pfr amarillo'); fr(V.vne, V.vne + 200, 'pfr rojo'); fr(0, V.vs0, 'pfr rojo', 64, 3);
  { const f = CV().uv.f, G = f === 1 ? 10 : 20;                    // rayas y números en la unidad elegida
    for (let v = Math.max(0, Math.floor((ias - 32) * f / (G / 2)) * (G / 2)); v <= (ias + 32) * f; v += G / 2)
      t += `<line x1="${v % G ? 54 : 50}" x2="60" y1="${ys(v / f)}" y2="${ys(v / f)}" class="ptick"/>` + (v % G ? '' : `<text x="46" y="${+ys(v / f) + 4}" class="ptxt" text-anchor="end">${v}</text>`); }
  // bug de velocidad (la que mantiene el avión: VEL)
  const B = k => `pbug${s.manda?.[k] && Date.now() % 2000 > 1000 ? ' off' : ''}`;   // el bug que no se está siguiendo, un segundo sí y otro no
  const mg = (d) => `<path d="${d}" class="pbugr"/>`;   // magenta: lo que pide el piloto automático en este momento, si no es la referencia
  if (s.ap && Math.abs(s.ap.gs - (s.vObj ?? -99)) >= 1) { const y = Math.max(28, Math.min(212, +ys(s.ap.gs))); t += mg(`M70 ${y - 7}H64V${y - 3}L67 ${y}L64 ${y + 3}V${y + 7}H70Z`); }
  if (s.vObj != null) { const y = Math.max(28, Math.min(212, +ys(s.vObj))); t += `<path d="M70 ${y - 7}H64V${y - 3}L67 ${y}L64 ${y + 3}V${y + 7}H70Z" class="${B('gs')}"/>`; }
  q('.p-spd').innerHTML = t;
  txt('.p-vsel', s.real && !s.pito ? `GPS ${CV().uv.u}` : s.vObj != null ? `▸ ${CV().uv.txt(s.vObj)}` : `IAS ${CV().uv.u}`);
  txt('.p-spdv', String(CV().uv.v(ias)));
  // cinta de altitud: 0,2 px por pie
  const KA = 0.2, ya = a => (PC.y - (a - ind) * KA).toFixed(1);
  t = '';
  for (let a = Math.floor((ind - 520) / 100) * 100; a <= ind + 520; a += 100)
    t += `<line x1="316" x2="${a % 500 ? 322 : 326}" y1="${ya(a)}" y2="${ya(a)}" class="ptick"/>` + (a % 200 ? '' : `<text x="376" y="${+ya(a) + 4}" class="ptxt" text-anchor="end">${a}</text>`);
  if (s.ap && Math.abs(s.ap.altSel - (s.altSel ?? -9e3)) >= 10) { const y = Math.max(28, Math.min(212, +ya(s.ap.altSel))); t += `<path d="M316 ${y - 7}H322V${y - 3}L319 ${y}L322 ${y + 3}V${y + 7}H316Z" class="pbugr"/>`; }
  if (s.altSel != null) { const y = Math.max(28, Math.min(212, +ya(s.altSel))); t += `<path d="M316 ${y - 7}H322V${y - 3}L319 ${y}L322 ${y + 3}V${y + 7}H316Z" class="${B('altSel')}"/>`; }
  q('.p-alt').innerHTML = t;
  txt('.p-altv', (Math.round(ind / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'}));
  txt('.p-sel', s.real ? s.ind == null ? 'ALT GPS' : s.como === 'baro' ? 'ALT BARO' : s.como === 'dynon' ? 'ALT AVIÓN' : 'ALT calc.' : s.altSel != null ? `▸ ${(Math.round(s.altSel / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})}` : 'RUTA');
  txt('.p-baro', s.real ? s.qnh == null ? 'sin QNH' : s.qnh === 1013 ? '1013 STD' : `QNH ${s.qnh}` : `${qs} hPa`);
  // variómetro: ±2000 ft/min
  const yv = (PC.y - Math.max(-2000, Math.min(2000, s.vs)) * 0.045).toFixed(1);
  q('.p-vs').setAttribute('y1', yv); q('.p-vs').setAttribute('y2', yv);
  txt('.p-vsv', Math.abs(s.vs) >= 50 ? `${s.vs > 0 ? '+' : '−'}${Math.abs(Math.round(s.vs / 10) * 10)}` : '');
  // bug del régimen vertical (VS): el que lleva hacia la altitud elegida, con su signo
  if (s.vsBug != null) { const y = (PC.y - Math.max(-2000, Math.min(2000, s.vsBug)) * 0.045).toFixed(1); q('.p-vsbug').setAttribute('d', `M381 ${+y - 4}L386 ${y}L381 ${+y + 4}Z`); }
  else q('.p-vsbug').setAttribute('d', '');
  q('.p-vsbug').setAttribute('class', `${B('vsSel')} p-vsbug`);
  { const v = s.ap && (s.vsBug == null || Math.abs(s.ap.vsSel - s.vsBug) >= 20) ? (PC.y - Math.max(-2000, Math.min(2000, s.ap.vsSel)) * 0.045).toFixed(1) : null; q('.p-vsap').setAttribute('d', v == null ? '' : `M381 ${+v - 4}L386 ${v}L381 ${+v + 4}Z`); }
  txt('.p-vssel', s.vsSel != null ? `VS ${s.vsSel}` : '');
  // la rosa: todo son giros respecto al rumbo que llevas
  const gi = (c, h) => { const g = q(c), v = h != null; g.style.display = v ? '' : 'none'; if (v) g.setAttribute('transform', `rotate(${(h - s.hdg).toFixed(1)})`); };
  gi('.ro-carta .roray', 0); for (const e of inst.querySelectorAll('.ronum text')) { const a = rad(e.dataset.a - s.hdg), R = RO.r - (e.dataset.a % 90 ? 13 : 14); e.setAttribute('x', (R * Math.sin(a)).toFixed(1)); e.setAttribute('y', (-R * Math.cos(a) + (e.dataset.a % 90 ? 3.2 : 4.1)).toFixed(1)); }      // (los números, siempre derechos)
  gi('.ro-bug', s.real ? null : s.sel); q('.ro-bug path').setAttribute('class', B('sel')); gi('.ro-bugap', s.ap && s.ap.sel !== s.sel ? s.ap.sel : null); gi('.ro-trk', s.suelo ? null : s.trk);
  { const R = tramoRosa(s); gi('.ro-ruta', R?.crs ?? null); gi('.ro-punto', R?.pto ?? null); q('.p-tramo').style.display = R ? '' : 'none';
    if (R) { const x = Math.max(-1.15, Math.min(1.15, -R.xt / R.esc)) * 26; q('.ro-desv').setAttribute('transform', `translate(${x.toFixed(1)} 0)`); txt('.p-crs', `${p3(R.crs)}°`); } txt('.roesc', R ? `${R.esc} NM` : ''); }
  txt('.p-hdgv', p3(s.hdg));
  txt('.p-hdgsel', s.real || s.sel == null ? '' : `▸ ${p3(s.sel)}°`); q('.p-hdgselb').style.display = s.real || s.sel == null ? 'none' : '';
  txt('.p-tasl', s.real ? 'ALT GPS' : 'TAS'); txt('.p-tas', s.real ? `${(Math.round(s.alt / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} ft` : CV().uv.txt(s.tas)); txt('.p-gs', CV().uv.txt(s.gs ?? s.tas)); txt('.p-trk', `${p3(s.trk ?? s.hdg)}°`);
  txt('.p-wp', s.crs != null && s.to ? `→ ${s.to.nombre} · ${p3(s.crs)}° · ${s.to.nm.toFixed(1).replace('.', ',')} NM` : '');
  const w = s.w && s.w.kt >= 1 ? s.w : null;
  q('.p-wind').style.visibility = w ? '' : 'hidden';
  if (w) { txt('.p-windt', `${p3(w.dir)}°/${Math.round(w.kt)} kt`); q('.p-windf').setAttribute('transform', `translate(311 272) rotate(${((w.dir - s.hdg + 180) % 360).toFixed(0)})`); }
}

// ---------- QNH ----------
let qnhSet = null, qnhTuyo = false, qnhDia = null, qnhMan = false, metarQ = {t: 0, q: null, id: ''};
async function qnhMetar(p) {
  if (Date.now() - metarQ.t < 120e3 && metarQ.p && nm(metarQ.p, p) < 20) return;
  metarQ.t = Date.now(); metarQ.p = {lat: p.lat, lon: p.lon};
  const d = await CV().metar?.data?.().catch(() => null) /* (metar.data no rechaza: si no llegan, sigue con los últimos y meteo.js lo apunta) */;
  let best = null;
  for (const e of d?.estaciones || []) if (e.q && e.lat != null) { const k = nm(e, p); if (k < 80 && (!best || k < best.k)) best = {k, q: Math.round(e.q), id: e.id}; }
  metarQ.q = best?.q ?? null; metarQ.id = best?.id ?? '';
  if (!qnhMan) qnhDia = metarQ.q ?? 1013;
  // si no lo has tocado, el calado va cambiando solo con el QNH de donde estás; el que pongas tú se queda, y se pone naranja si ya no vale
  if (!qnhTuyo) qnhSet = qnhDia;
}

// ---------- panel ----------
// los instrumentos (inst) van en el panel de los relojes o «prestados» a la vista 3D en modo cabina (prestado)
let el = null, aj = null, inst = null, prestado = null, A = null, Vz = null, giro = {};
// el cuentavueltas, con los arcos del motor del avión elegido, y debajo consumo, combustible y temperaturas (solo en el simulador: el teléfono
// no sabe nada del motor de verdad)
const topeRpm = () => (CV().aeronaves?.actual.rpm.max || 5800) > 6000 ? 7500 : 6500, aRpm = r => { const T = topeRpm(); return -135 + Math.max(0, Math.min(T, r)) / T * 270; };
function cuenta() {
  const R = CV().aeronaves?.actual.rpm || {ralenti: 1400, continuo: 5500, max: 5800}, arco = (a, b, c) => { const [x0, y0] = pol(42, aRpm(a)), [x1, y1] = pol(42, aRpm(b)); return `<path d="M${x0} ${y0}A42 42 0 ${aRpm(b) - aRpm(a) > 180 ? 1 : 0} 1 ${x1} ${y1}" class="iarc ${c}"/>`; };
  let t = arco(R.ralenti, R.continuo, 'verde') + arco(R.continuo, R.max, 'amarillo') + raya(46, 37, aRpm(R.max), 'ivne');
  for (let r = 0; r <= topeRpm() - 500; r += 500) { t += raya(44, r % 1000 ? 40 : 37, aRpm(r), 'itick' + (r % 1000 ? '' : ' big')); if (r % 1000 === 0) t += num(29.5, aRpm(r), r / 1000); }
  return `<div class="motd">${caja(`${t}<text x="0" y="-13" class="ilbl2">RPM ×1000</text>${aguja('r-rpm', 36, 2.4)}<rect x="-15" y="17" width="30" height="11" rx="2" class="ikoll"/><text x="0" y="25.6" class="idig mot-rpm" style="font-size:8.5px">0</text>`, 'Cuentavueltas del motor')}</div>
    <div class="mota"><span class="mot-lhs" title="Consumo"><b class="mot-lh"></b> l/h</span><span class="mot-combs" title="Combustible que queda y para cuánto da">⛽ <b class="mot-comb"></b></span><span class="mot-ace" title="Temperatura y presión de aceite">ACE <b class="mot-ta"></b> <b class="mot-pa"></b></span><span class="mot-tws" title="Temperatura del agua">AGUA <b class="mot-tw"></b></span></div>`;
}
// lo que están haciendo los mandos, los lleves tú o el piloto automático: palanca, pies, gases y flaps. Solo se ve con la vista 3D a pantalla completa
// (y en el simulador: el teléfono no sabe dónde están los de verdad). Los pies son los tuyos si los llevas tú; si no, los que pone él para coordinar
const MNDS = `<svg viewBox="0 0 176 72" role="img" aria-label="Posición de los mandos"><g class="mnr"><rect x="3" y="3" width="50" height="50" rx="9"/><path d="M28 8V48M8 28H48"/></g><circle class="mnp" cx="28" cy="28" r="7"/><text x="28" y="68" class="mnt">PALANCA</text>
  <g class="mnr"><rect x="64" y="3" width="15" height="50" rx="5"/><rect x="83" y="3" width="15" height="50" rx="5"/></g><rect class="mni mnb" x="66" y="20" width="11" height="16" rx="3"/><rect class="mnd mnb" x="85" y="20" width="11" height="16" rx="3"/><text x="81" y="68" class="mnt">PIES</text>
  <g class="mnr"><rect x="112" y="3" width="13" height="50" rx="5"/></g><rect class="mng" x="114" y="5" width="9" height="46" rx="3.5"/><rect class="mnm" x="108" y="-2" width="21" height="7" rx="3"/><text x="119" y="68" class="mnt mngv">0 %</text>
  <g class="mnfl"></g><text x="157" y="68" class="mnt mnfv">FLAPS</text></svg>`;
let flK = '';
function pintaMandos(s) {
  const C = CV().simPalancas?.(), v = !C || !!s.real; for (const e of inst.querySelectorAll('.mnds')) {
    if (e.hidden !== v) e.hidden = v; if (v) continue; const q = c => e.querySelector(c), F = CV().aeronaves.actual.flaps, k = `${F.map(f => f.n).join()}|${C.flap}`;
    q('.mnp').style.transform = `translate(${(C.x * 17).toFixed(1)}px,${(C.y * 17).toFixed(1)}px)`; q('.mni').style.transform = `translateY(${(C.pies * 15).toFixed(1)}px)`; q('.mnd').style.transform = `translateY(${(-C.pies * 15).toFixed(1)}px)`;
    q('.mng').style.transform = `scaleY(${C.pot.toFixed(3)})`; q('.mnm').style.transform = `translateY(${(48 - 46 * C.pot).toFixed(1)}px)`; const g = `${Math.round(C.pot * 100)} %`; if (q('.mngv').textContent !== g) q('.mngv').textContent = g;
    if (e._k !== k) { e._k = k; const n = F.length, h = Math.min(16, 50 / n); q('.mnfl').innerHTML = F.map((f, i) => `<g class="${i === C.flap ? 'on' : ''}"><rect x="140" y="${(3 + i * 50 / n + 1).toFixed(1)}" width="34" height="${(50 / n - 2).toFixed(1)}" rx="4"/><text x="157" y="${(3 + (i + .5) * 50 / n + 3.8).toFixed(1)}">${CV().esc(String(f.n))}</text></g>`).join(''); }
  }
}
let uT = 0;
// la tira de motor: el motor minimizado, siempre a la vista (v2.87). En el simulador, el motor simulado; en vuelo real, los sensores del avión (motorwin.js).
// Si algo pasa a ámbar o a rojo, la tira se tiñe de ese color; al tocarla, todo el motor sale en su ventana
function pintaMotor(s) {
  pintaMandos(s);
  const m = CV().motorwin?.tira(), v = !m; for (const e of inst.querySelectorAll('.emot')) { if (e.hidden !== v) e.hidden = v; const z = m ? m.sin ? 'msin' : m.z ? `mz${m.z}` : '' : ''; if (e.dataset.z !== z) { e.dataset.z = z; e.classList.toggle('mza', m?.z === 'a' && !m.sin); e.classList.toggle('mzr', m?.z === 'r'); e.classList.toggle('msin', !!m?.sin); } }
  inst.classList.toggle('conmot', !v); if (v) return;
  if (Date.now() - uT > 700) { uT = Date.now(); const c = inst.querySelector('.pfdsvg')?.getScreenCTM?.(); if (c?.a) inst.style.setProperty('--u', c.a.toFixed(3) + 'px'); }
  const R = CV().aeronaves.actual.rpm, pon = (c, t, mal) => { for (const e of inst.querySelectorAll('.' + c)) { if (e.textContent !== t) e.textContent = t; if (mal != null) e.className = `${c}${c === 'mot-rpm' ? ' idig' : ''}${mal ? ' ' + mal : ''}`; } }, vis = (c, x) => { for (const e of inst.querySelectorAll('.' + c)) if (e.hidden !== !x) e.hidden = !x; };
  if (m.sin) { pon('mot-rpm', '–'); for (const c of ['mot-lh', 'mot-comb', 'mot-ta', 'mot-pa', 'mot-tw']) pon(c, '–', ''); return; }
  const h = m.lh > 0.5 && m.comb != null ? m.comb / m.lh : 0, rpm = m.rpm ?? 0;
  for (const e of inst.querySelectorAll('.r-rpm')) e.style.transform = `rotate(${aRpm(rpm).toFixed(1)}deg)`;
  pon('mot-rpm', m.rpm == null ? '–' : (Math.round(m.rpm / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'}));
  vis('mot-lhs', m.lh != null); if (m.lh != null) pon('mot-lh', m.lh.toFixed(1).replace('.', ','));
  vis('mot-combs', m.comb != null); if (m.comb != null) pon('mot-comb', `${Math.round(m.comb)} L${h ? ` · ${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}` : ''}`, m.comb < 5 ? 'mmal' : m.comb < 12 ? 'mojo' : '');
  const T = R.aceiteT, P = R.aceiteP; vis('mot-ace', T && m.ta != null); if (T && m.ta != null) { pon('mot-ta', `${Math.round(m.ta)}°`, m.ta > T[3] || m.ta < T[0] ? 'mmal' : m.ta > T[2] + 5 ? 'mojo' : ''); if (m.pa != null) pon('mot-pa', `${m.pa.toFixed(1).replace('.', ',')} bar`, m.pa < P[0] || m.pa > P[3] ? 'mmal' : rpm > 3500 && m.pa < P[1] ? 'mojo' : ''); else pon('mot-pa', ''); }
  vis('mot-tws', m.tw != null); if (m.tw != null) pon('mot-tw', `${Math.round(m.tw)}°`, m.tw > R.agua ? 'mmal' : m.tw > R.agua - (R.dosT ? 2 : 8) ? 'mojo' : '');
}
// zona para tocar un número azul (dentro de su grupo, que se desplaza con la pantalla ancha)
const hitBug = (k, x, y, w, h, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="pbughit" data-bk="${k}"><title>Toca para cambiar ${t} elegida con ▲ ▼ (o con la rueda del ratón encima)</title></rect>`;
// las flechas de un valor elegido: un toque, un paso fino (1 kt o km/h, 10 ft, 10 ft/min, 1°); mantenida, sigue y acelera.
// Se cierra al tocar fuera o a los 5 s sin tocarla
const BUGS = {gs: ['VEL', 1, 'Velocidad elegida'], altSel: ['ALT', 10, 'Altitud elegida (ft)'], vsSel: ['VS', 10, 'Régimen vertical elegido (ft/min)'], sel: ['RUMBO', 1, 'Rumbo elegido']};
let fl = null;
function pasoBug(k, d) {
  const st = CV().simBugs?.(); if (!st || st[k] == null) return;
  const km = k === 'gs', v = (km ? CV().uv.v(st.gs) : st[k]) / Math.abs(d), n = (d > 0 ? Math.floor(v + 1e-6) + 1 : Math.ceil(v - 1e-6) - 1) * Math.abs(d);
  CV().simPon(k, km ? CV().uv.de(n) : k === 'sel' ? ((n % 360) + 360) % 360 || 360 : n);
}
function valBug(k) {
  const st = CV().simBugs?.(); if (!st || st[k] == null) return '–';
  return k === 'gs' ? CV().uv.txt(CV().uv.de(CV().uv.v(st.gs))) : k === 'altSel' ? `${Math.round(st[k]).toLocaleString('es-ES', {useGrouping: 'always'})} ft` : k === 'vsSel' ? `${st[k]} ft/min` : `${String(Math.round(st[k]) % 360 || 360).padStart(3, '0')}°`;
}
function cierraFlechas() { if (!fl) return; clearInterval(fl.iv); clearTimeout(fl.tm); fl.d.remove(); removeEventListener('pointerdown', fl.fuera, true); fl = null; }
function flechas(k, r) {
  const mismo = fl?.k === k; cierraFlechas(); if (mismo) return;
  const [n, p, t] = BUGS[k], d = document.createElement('div');
  d.className = 'bugflechas'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', t);
  d.innerHTML = `<button type="button" data-p="${p}" title="${t}: subir (mantén pulsado para ir más deprisa)" aria-label="${t}: subir">▲</button><span><small>${n}</small><b></b></span><button type="button" data-p="-${p}" title="${t}: bajar (mantén pulsado para ir más deprisa)" aria-label="${t}: bajar">▼</button>`;
  document.body.append(d);
  const W = d.offsetWidth, H = d.offsetHeight, x = Math.max(4, Math.min(innerWidth - W - 4, r.left + r.width / 2 - W / 2)), y = r.bottom + 6 + H < innerHeight ? r.bottom + 6 : Math.max(4, r.top - H - 6);
  d.style.left = x + 'px'; d.style.top = y + 'px';
  const pinta = () => { const b = d.querySelector('b'), v = valBug(k); if (b.textContent !== v) b.textContent = v; };
  const espera = () => { clearTimeout(fl.tm); fl.tm = setTimeout(cierraFlechas, 5000); };
  let rep = 0; const suelta = () => { clearTimeout(rep); rep = 0; };
  d.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-p]'); if (!b || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); suelta(); b.setPointerCapture?.(e.pointerId); const dd = +b.dataset.p; pasoBug(k, dd); pinta(); espera();
    const t0 = Date.now(), sigue = () => { if (!b.isConnected) return suelta(); const ms = Date.now() - t0, m = ms < 1500 ? 1 : ms < 3500 ? 5 : 10; pasoBug(k, dd * m); pinta(); espera(); rep = setTimeout(sigue, 120); };
    rep = setTimeout(sigue, 450);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(ev, suelta);
  d.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && e.detail === 0) { pasoBug(k, +b.dataset.p); pinta(); espera(); } });   // (con el teclado)
  d.addEventListener('wheel', e => { e.preventDefault(); pasoBug(k, (e.deltaY < 0 ? 1 : -1) * p * (e.shiftKey ? 10 : 1)); pinta(); espera(); }, {passive: false});
  d.addEventListener('contextmenu', e => e.preventDefault());
  const fuera = e => { if (!d.contains(e.target) && !e.target.closest?.('[data-bk]')) cierraFlechas(); };
  fl = {k, d, fuera, iv: setInterval(pinta, 200), tm: 0}; addEventListener('pointerdown', fuera, true); pinta(); espera();
  d.querySelector('button').focus({preventScroll: true});
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && fl) { e.stopPropagation(); cierraFlechas(); } }, true);
function creaInst() {
  if (inst) return inst;
  A = asi(); Vz = vsi();
  inst = document.createElement('div');
  inst.addEventListener('click', e => { if (e.target.closest('.emot')) { e.stopPropagation(); CV().motorwin?.muestra(); } }); inst.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.emot')) { e.preventDefault(); CV().motorwin?.muestra(); } });      // (la tira de motor: al tocarla, todo el motor)
  inst.className = 'rinst';
  inst.innerHTML = `<div class="rpfd">${pfd()}<div class="psobre"><div class="emot sobre" hidden role="button" tabindex="0" title="El motor: toca para verlo entero" aria-label="Instrumentos de motor: toca para verlos enteros">${cuenta()}</div><div class="mnds" hidden>${MNDS}</div></div></div><div class="mnds mnclas" hidden>${MNDS}</div><div class="rel6">
      <div class="inst r-asi" data-f="asi">${A.html}</div><div class="inst" data-f="ai">${actitud()}</div><div class="inst" data-f="alt">${alti()}</div>
      <div class="inst" data-f="tc">${coord()}</div><div class="inst" data-f="dg">${dg()}</div><div class="inst r-vsi" data-f="vsi">${Vz.html}</div><div class="inst emot" hidden role="button" tabindex="0" title="El motor: toca para verlo entero" aria-label="Instrumentos de motor: toca para verlos enteros">${cuenta()}</div></div>`;
  // los bugs (como en el Dynon): en el PFD del simulador, rueda del ratón o arrastrar sobre la cinta de velocidad, la de
  // altitud, el variómetro o la banda de rumbo mueve el valor elegido (el mismo que VEL, ALT, VS y RUMBO de arriba)
  let arr = null, arrMovido = false;
  const zonaBug = e => {
    const svg = e.target.closest?.('.pfdsvg'); if (!svg || !CV().simPon) return null;
    const m = svg.getScreenCTM?.(); if (!m) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), d = (svsWv - 400) / 2;
    const x = pt.x < 90 ? pt.x + d : pt.x > 310 ? pt.x - d : pt.x, k = m.a || 1;
    return {k: Math.hypot(pt.x - RO.x, pt.y - (294 - (294 - RO.y) * rosK) - svsHv + 300) < (RO.r + 8) * rosK ? 'sel' : x < 72 && pt.y > 4 ? 'gs' : x > 381 ? 'vsSel' : x > 314 && pt.y < 240 ? 'altSel' : null, x: e.clientX, y: e.clientY, esc: k};
  };
  // cuánto cambia cada uno por píxel de la cinta, y el paso de la rueda
  const POR = {gs: 1 / 3.2, altSel: 5, vsSel: 22, sel: 1 / 3}, RUEDA = {gs: 1, altSel: 100, vsSel: 100, sel: 1}, REDONDEO = {gs: 1, altSel: 10, vsSel: 50, sel: 1};
  inst.addEventListener('wheel', e => {
    const z = zonaBug(e); if (!z?.k) return;
    e.preventDefault(); e.stopPropagation();
    const st = CV().simBugs?.(); if (!st) return;
    const n = (e.deltaY < 0 ? 1 : -1) * (z.k === 'sel' ? -1 : 1) * (e.shiftKey ? (z.k === 'altSel' ? 5 : 10) : 1);
    CV().simPon(z.k, z.k === 'gs' ? CV().uv.de(CV().uv.v(st.gs) + n) : st[z.k] + n * RUEDA[z.k]);
  }, {passive: false});
  inst.addEventListener('pointerdown', e => {
    const z = zonaBug(e); if (!z?.k || e.button > 0) return;
    const st = CV().simBugs?.(); if (!st) return;
    e.stopPropagation();   // (que no se mueva la ventana)
    arr = {...z, v0: st[z.k], id: e.pointerId}; arrMovido = false;
  });
  addEventListener('pointermove', e => {
    if (!arr || e.pointerId !== arr.id) return;
    const dx = (e.clientX - arr.x) / arr.esc, dy = (e.clientY - arr.y) / arr.esc;
    if (!arrMovido && Math.hypot(dx, dy) < 4) return;
    arrMovido = true; e.preventDefault();
    // la cinta se arrastra como en la pantalla: hacia abajo sube el valor (la cinta baja); el rumbo, hacia la izquierda
    const v = arr.k === 'sel' ? arr.v0 - dx * POR.sel : arr.v0 + dy * POR[arr.k], r = REDONDEO[arr.k];
    CV().simPon(arr.k, arr.k === 'gs' ? CV().uv.de(CV().uv.v(v)) : Math.round(v / r) * r);
  }, true);
  addEventListener('pointerup', e => { if (arr && e.pointerId === arr.id) { arr = null; if (arrMovido) setTimeout(() => { arrMovido = false; }, 0); } }, true);
  // tocar un número azul (VEL, ALT, VS o RUMBO elegidos): le salen ▲ y ▼ (ya no hay barra de + y − abajo)
  inst.addEventListener('click', e => {
    if (CV().simwin?.real && !arrMovido && e.target.closest?.('.palthit, [data-bk=altSel]')) { e.stopImmediatePropagation(); return CV().altitud?.abre(); }
    const h = e.target.closest?.('[data-bk]'); if (!h || arrMovido || CV().simwin?.real || !CV().simBugs?.()) return;
    e.stopImmediatePropagation(); flechas(h.dataset.bk, h.getBoundingClientRect());
  }, true);
  // tocar un instrumento abre su ficha de escuela (fichas.js)
  inst.addEventListener('click', e => {
    if (arrMovido) return;
    const c = e.target.closest('[data-f]'); if (c) return CV().fichas?.abre(c.dataset.f, false);
    const svg = e.target.closest('.pfdsvg'); if (!svg) return;
    const m = svg.getScreenCTM?.(); if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const d = (svsWv - 400) / 2, x = pt.x < 200 - 110 ? pt.x + d : pt.x > 200 + 110 ? pt.x - d : pt.x;
    CV().fichas?.abre(CV().fichas.zonaPfd(x, pt.y), true);
  });
  modo();
  return inst;
}
document.addEventListener('unidadvel', () => {
  for (const e of aj?.querySelectorAll('.ivelg [data-v]') || []) e.value = CV().uv.v(vel()[e.dataset.v]); for (const e of aj?.querySelectorAll('.uvel') || []) e.textContent = CV().uv.u;
  if (inst) { A = asi(); inst.querySelector('.r-asi').innerHTML = A.html; delete giro['.r-ias']; pinta(CV().simSuave?.() || CV().vueloEstado?.()); }
});
function crea() {
  el = document.createElement('div');
  el.className = 'tpanel relpanel';
  creaInst();
  const V = vel();
  el.innerHTML = `<div class="thead"><b class="ttl">Relojes</b><span class="rsim">SIMULADOR · entrenamiento</span><span class="tsum"></span>
      <button type="button" class="tmin" aria-expanded="true">Minimizar ▾</button><button type="button" class="tcerrar" title="Ocultar esta ventana (vuelve en Menú → Ventanas o con su botón)" aria-label="Ocultar esta ventana">✕</button></div>
    <div class="tbody"><div class="rmodo" role="group" aria-label="Tipo de instrumentos"><button type="button" data-m="clasico">🕰 De aguja</button><button type="button" data-m="digital">🖥 Digital (PFD)</button></div>
      <div class="rslot"></div><p class="rprest" hidden>Los instrumentos están ahora en la vista 3D (modo cabina).</p>
      <div class="relaj"><div class="rqnh">Altímetro: <button type="button" data-q="-1" aria-label="Bajar el QNH">−</button><b class="r-qnht">1013</b> hPa<button type="button" data-q="1" aria-label="Subir el QNH">+</button>
        <button type="button" data-q="std" title="Calar 1013 (altitud de presión, para niveles de vuelo)">1013 STD</button><button type="button" data-q="dia" title="Calar el QNH del día">QNH del día</button></div>
      <details class="rinstr"><summary>Para el instructor</summary><div class="rinfo"></div>
        <label>QNH del día (simulado) <input type="number" class="r-qdia" min="950" max="1050" step="1" inputmode="numeric"> hPa</label>
        <button type="button" class="btn small" data-q="metar">Usar el del METAR</button></details>
      <p class="rtoca">📘 Toca un instrumento para ver qué mide, cómo se lee y sus trampas.</p></div>
      <p class="tnote">Solo en el simulador: marcan los datos del avión simulado. Con el GPS real no salen (el teléfono no mide el aire ni la presión). Rumbos verdaderos.</p></div>`;
  if (!prestado) el.querySelector('.rslot').append(inst);
  el.querySelector('.rprest').hidden = !prestado;
  (CV().simwin?.el && !CV().simwin.el.hidden ? CV().simwin.el.querySelector('.swcab') : CV().map.getContainer()).append(el);   // con el simulador, dentro de su ventana
  CV().movible(el, '.thead');
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
  const min = el.querySelector('.tmin');
  const setMin = m => { el.classList.toggle('min', m); min.textContent = m ? 'Mostrar ▴' : 'Minimizar ▾'; min.setAttribute('aria-expanded', !m); localStorage.setItem(MKEY, m ? '1' : ''); coloca(); };
  min.onclick = () => setMin(!el.classList.contains('min'));
  if (localStorage.getItem(MKEY)) setMin(true);
  modo();
  // los ajustes (altímetro, instructor, velocidades) son una pieza aparte: en la ventana del simulador van en «Escenario»
  aj = el.querySelector('.relaj');
  el.addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (m) ponModo(m.dataset.m); });
  aj.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return; if (CV().vueloEstado?.()?.real) return CV().altitud?.abre();      // (en vuelo real, el calado va en su ventana)
    const q = b.dataset.q;
    if (q === 'std') { qnhSet = 1013; qnhTuyo = true; }
    else if (q === 'dia') { qnhSet = qnhDia ?? 1013; qnhTuyo = false; }
    else if (q === 'metar') { qnhMan = false; qnhDia = metarQ.q ?? 1013; }
    else { qnhSet = Math.max(950, Math.min(1050, (qnhSet ?? 1013) + +q)); qnhTuyo = true; }
    pinta(CV().vueloEstado?.());
  });
  aj.querySelector('.r-qdia').addEventListener('change', e => { const v = Math.round(+e.target.value); if (v >= 950 && v <= 1050) { qnhDia = v; qnhMan = true; } pinta(CV().vueloEstado?.()); });

}
function modo() {
  const d = digital();
  inst?.classList.toggle('dig', d);
  for (const b of document.querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', String((b.dataset.m === 'digital') === d));
}
function ponModo(m) { localStorage.setItem(DKEY, m); modo(); giro = {}; pinta(CV().simSuave?.() || CV().vueloEstado?.()); CV().vista?.encaja?.(); }
// en el móvil el mini perfil ocupa el pie: el panel se pone encima de él
function coloca() {
  if (!el || el.hidden) return;
  if (el.parentElement?.closest('.simwin')) { el.style.bottom = ''; return; }   // dentro de la ventana del simulador
  const mp = document.querySelector('.miniperfil:not([hidden]):not(.enpanel):not(.enemb):not(.oculto)'), m = CV().map.getContainer().getBoundingClientRect();
  let b = 18;
  if (mp) { const r = mp.getBoundingClientRect(); if (r.height && r.left < m.left + 10 + el.offsetWidth) b = m.bottom - r.top + 8; }
  el.style.bottom = b + 'px';
}
// gira (o mueve) una aguja; las que dan vueltas enteras, por el camino corto
function gira(sel, ang, vueltas, extra = '') {
  const g = inst.querySelector(sel); if (!g || !Number.isFinite(ang)) return;
  let a = ang;
  if (vueltas && giro[sel] != null) a = giro[sel] + (((ang - giro[sel]) % 360 + 540) % 360 - 180);
  giro[sel] = a;
  g.style.transform = `rotate(${a.toFixed(1)}deg)${extra}`;
}
const txt = (sel, t) => { const n = inst.querySelector(sel) || aj?.querySelector(sel) || el?.querySelector(sel); if (n && n.textContent !== t) n.textContent = t; };
const visible = () => !!prestado || !!(el && !el.hidden && !el.classList.contains('min'));
function pinta(s0) {
  if (!inst || !s0 || !(prestado || (el && !el.hidden))) return;
  // la turbulencia (ficticia) se suma a lo que marcan los instrumentos
  const T = s0.turb || {}, s = s0.turb ? {...s0, tas: Math.max(0, s0.tas + T.ias), alt: s0.alt + T.alt, vs: s0.vs + T.vs, hdg: (s0.hdg + T.hdg + 360) % 360} : s0;
  qnhMetar(s);
  // vuelo real (GPS del teléfono): no hay pitot ni altímetro; la cinta de velocidad marca la del GPS y la de altitud,
  // lo que marcaría el altímetro (altitud.js): medido con el barómetro del teléfono o calculado con el GPS y el QNH; sin QNH, la del GPS. Los rótulos lo dicen y, si no está medida, van en ámbar
  const ias = s.real ? s.pito ? s.ias : s.gs : s.alab != null ? s.ias : s.tas / (1 + 0.02 * Math.max(0, s.alt) / 1000);
  // altímetro: la altitud verdadera más el error del calado (QNH puesto − QNH del día)
  const qs = s.real ? s.qnh ?? 1013 : qnhSet ?? 1013, qd = s.real ? qs : qnhDia ?? 1013, ind = s.real ? s.ind ?? s.alt : s.alt + (qs - qd) * FT_HPA;
  inst.classList.toggle('real', !!s.real); inst.classList.toggle('medida', !!s.real && (s.como === 'baro' || s.como === 'dynon')); inst.classList.toggle('pito', !!s.pito);
  const il = inst.querySelector('.r-iasl'); if (il && il.textContent !== (s.real && !s.pito ? 'GPS' : 'IAS')) il.textContent = s.real && !s.pito ? 'GPS' : 'IAS';
  // horizonte: alabeo del viraje (tan φ = V·ω/g) y cabeceo de la senda (subida o bajada)
  const bank = s.alab ?? (s.tas > 5 ? deg(Math.atan(s.tas * 0.51444 * rad(s.rot) / 9.81)) : 0) + (T.bank || 0);
  const pitch = s.cabe ?? (s0.tas > 5 ? deg(Math.atan2(s0.vs, s0.tas * 101.27)) : 0) + (T.pitch || 0);
  s.slip = Math.max(-1.6, Math.min(1.6, (T.slip || 0) + (s.real ? 0 : (s.bola || 0) / 7.5)));       // (la bola: con los pies que pone el avión va centrada; con los tuyos, a donde la lleve el resbale o el derrape. En vuelo real no se sabe)
  pintaMotor(s);
  if (digital()) { pintaPfd(s, ias, ind, qs, bank, pitch); pintaFD(inst.querySelector('.pfdsvg') || inst, s, bank, pitch); }
  else pintaSeis(s, ias, ind, qs, bank, pitch);
  inst.classList.toggle('qmal', s.real ? !!CV().altitud?.mal : Math.abs(qs - qd) >= 1 && qs !== 1013);
  if (!el) return;
  txt('.tsum', `${CV().uv.txt(ias)} · ${Math.round(ind).toLocaleString('es-ES', {useGrouping: 'always'})} ft · ${String(Math.round(s.hdg) % 360 || 360).padStart(3, '0')}°`);
  const di = aj.querySelector('.r-qdia'); if (document.activeElement !== di) di.value = qd;
  const err = Math.round((qs - qd) * FT_HPA);
  aj.classList.toggle('real', !!s.real); aj.querySelector('.rinfo').innerHTML = s.real ? `${s.ind == null ? 'Altitud del GPS' : s.como === 'dynon' ? 'Altitud de los sensores del avión' : s.como === 'baro' ? 'Altitud con el barómetro del teléfono' : 'Altitud calculada con el GPS y el QNH'}: <b>${Math.round(ind).toLocaleString('es-ES', {useGrouping: 'always'})} ft</b> · alabeo ${Math.round(bank)}° · cabeceo ${Math.round(pitch)}°` : `Altitud verdadera <b>${Math.round(s.alt).toLocaleString('es-ES', {useGrouping: 'always'})} ft</b> · el altímetro marca <b>${Math.round(ind).toLocaleString('es-ES', {useGrouping: 'always'})} ft</b>`
    + (err ? ` (<b class="pbad">${err > 0 ? '+' : '−'}${Math.abs(err)} ft</b>: calado ${qs}, QNH del día ${qd})` : ' (bien calado)')
    + `<br>QNH del día: ${qd} hPa${qnhMan ? ' (puesto por ti)' : metarQ.q ? ` (METAR de ${metarQ.id})` : ' (sin METAR cerca: 1013)'} · alabeo ${Math.round(bank)}° · cabeceo ${Math.round(pitch)}°`;
  aj?.classList.toggle('qmal', Math.abs(qs - qd) >= 1 && qs !== 1013);
  coloca();
}
function pintaSeis(s, ias, ind, qs, bank, pitch) {
  gira('.r-ias', A.a(ias));
  const hor = inst.querySelector('.r-hor'); if (hor) hor.style.transform = `rotate(${(-bank).toFixed(1)}deg) translateY(${(Math.max(-25, Math.min(25, pitch)) * 1.6).toFixed(1)}px)`;
  gira('.r-bank', -bank);
  gira('.r-a100', ind / 1000 * 360, true); gira('.r-a1k', ind / 10000 * 360, true); gira('.r-a10k', ind / 100000 * 360, true);
  txt('.r-altd', (Math.round(ind / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})); txt('.r-qnh', String(qs)); txt('.r-qnht', String(qs));
  gira('.r-tc', Math.max(-35, Math.min(35, s.rot / 3 * 20)));
  inst.querySelector('.ibola').setAttribute('cx', (Math.max(-1.1, Math.min(1.1, s.slip)) * 12).toFixed(1));
  gira('.r-card', -s.hdg, true); gira('.r-bug', s.sel - s.hdg, true);
  const crs = inst.querySelector('.r-crs'); crs.style.visibility = s.crs == null ? 'hidden' : ''; if (s.crs != null) gira('.r-crs', s.crs - s.hdg, true);
  gira('.r-vs', Vz.a(s.vs)); txt('.r-vsd', `${s.vs >= 0 ? '+' : '−'}${Math.abs(Math.round(s.vs / 10) * 10)}`);
}
function muestra(v) {
  const s = CV().vueloEstado?.();
  if (v && s && !el) crea();
  if (!el) return;
  el.hidden = !(v && s);
  if (!el.hidden) { pinta(s); CV().soloPanel?.(el); if (innerWidth < 700) CV().simPliega?.(true); }
}
// lo llama el simulador en cada paso (s) y al salir de él (null); entre paso y paso se repinta 10 veces por segundo
// con el estado suavizado (y la turbulencia, si la hay)
let bucle = null;
const suave = () => { if (!visible() || inst?.classList.contains('svs')) return; const s = CV().simSuave?.(); if (s) pinta(s); };
function tick(s) {
  if (!s) { if (el) el.hidden = true; clearInterval(bucle); bucle = null; return; }
  if (!on() && !prestado) return;
  if (on() && (!el || el.hidden)) muestra(true);
  if (!bucle) bucle = setInterval(suave, 100);
}
// la vista 3D en modo cabina se lleva los instrumentos (y los devuelve al salir de ese modo)
// visión sintética: el PFD sin fondo, encima de la vista 3D. «Wv» es el ancho de la vista en unidades del PFD (que
// tiene 300 de alto): las cintas de velocidad y de altitud se van a los bordes y la banda del rumbo ocupa todo el ancho
let svsWv = 400, svsHv = 300, rosK = 1;      // rosK: lo que crece la rosa cuando sobra alto
// zoom de la visión sintética (vista.js): acercar es estirar la escala de cabeceo del PFD, y la vista 3D estrecha su campo de visión a la par
// (vista.js lo saca de «pk»), así el horizonte y la escala siguen casando con el terreno
const ZKEY = 'pistalibre-svzoom', ZMIN = 1, ZMAX = 4;
let zs = Math.max(ZMIN, Math.min(ZMAX, +localStorage.getItem(ZKEY) || 1));
function zoomSvs(z) {
  z = Math.round(Math.max(ZMIN, Math.min(ZMAX, z)) * 100) / 100;
  if (z === zs) return zs;
  zs = z; localStorage.setItem(ZKEY, String(z));
  if (inst?.classList.contains('svs')) svs(true);
  return zs;
}
function svs(v) {
  creaInst();
  const pk = v ? 6 * zs : 4;
  if (pk !== PK) { PK = pk; inst.querySelector('.rpfd').innerHTML = pfd() + `<div class="psobre"><div class="emot sobre" hidden role="button" tabindex="0" title="El motor: toca para verlo entero" aria-label="Instrumentos de motor: toca para verlos enteros">${cuenta()}</div><div class="mnds" hidden>${MNDS}</div></div>`; giro = {}; svsWv = 400; }
  inst.classList.toggle('svs', v);
  if (!v) encaja(400, 300);
}
// «Hv», el alto: en una vista más alta que ancha (el teléfono en vertical) el PFD crece hacia abajo y la franja de
// abajo (TAS, GS, TRK, rumbo y viento) se va al pie de la vista, en vez de quedarse en medio
function encaja(Wv, Hv = 300) {
  if (!inst) return;
  Wv = Math.max(400, Wv); svsWv = Wv; Hv = Math.max(300, Hv); svsHv = Hv;
  const svg = inst.querySelector('.pfdsvg'), x0 = 200 - Wv / 2, d = (Wv - 400) / 2, dy = Hv - 300;
  inst.classList.toggle('bajo', Hv - 54 - 240 >= 112);       // (hay sitio debajo de la cinta de velocidad: el motor, ahí, pegado a la izquierda)
  svg.setAttribute('viewBox', `${x0.toFixed(1)} 0 ${Wv.toFixed(1)} ${Hv.toFixed(1)}`);
  svg.querySelector('.p-pie')?.setAttribute('transform', `translate(0 ${dy.toFixed(1)})`);
  rosK = Math.max(1, Math.min(1.5, 1 + (Hv - 340) / 300)); svg.querySelector('.p-rosag')?.setAttribute('transform', `translate(${RO.x} 294) scale(${rosK.toFixed(3)}) translate(${-RO.x} -294)`); inst.style.setProperty('--rosa', (126 * rosK).toFixed(0)); inst.classList.toggle('alto', Hv > Wv);
  svg.querySelector('.p-clipr')?.setAttribute('height', (246 + dy).toFixed(1)); svg.querySelector('.pfdfondo')?.setAttribute('height', Hv.toFixed(1));
  svg.querySelector('.p-hdgselb')?.setAttribute('transform', `translate(${(-RO.r * (rosK - 1)).toFixed(1)} ${(-56 * (rosK - 1)).toFixed(1)})`); svg.querySelector('.p-tramo')?.setAttribute('transform', `translate(${(RO.r * (rosK - 1)).toFixed(1)} ${(-56 * (rosK - 1)).toFixed(1)})`);
  for (const g of svg.querySelectorAll('.p-izq')) g.setAttribute('transform', `translate(${(-d).toFixed(1)} 0)`);
  for (const g of svg.querySelectorAll('.p-der')) g.setAttribute('transform', `translate(${d.toFixed(1)} 0)`);
  for (const r of svg.querySelectorAll('.p-clipr,.pbanda,.pfdfondo')) { r.setAttribute('x', x0.toFixed(1)); r.setAttribute('width', Wv.toFixed(1)); }
}
const pk = () => PK;
function presta(slot) {
  creaInst(); prestado = slot; slot.append(inst); giro = {};
  if (el) el.querySelector('.rprest').hidden = false;
  if (!bucle && CV().vueloEstado?.()) bucle = setInterval(suave, 100);
}
function devuelve() {
  if (!prestado) return;
  prestado = null; giro = {};
  if (el) { el.querySelector('.rslot').append(inst); el.querySelector('.rprest').hidden = true; } else inst.remove();
}
function alterna() { const v = !on(); localStorage.setItem(KEY, v ? '1' : '0'); muestra(v); return v; }
// la ventana del simulador necesita el panel (aunque esté apagado) para llevarse sus ajustes
const asegura = () => { if (!el) { crea(); el.hidden = true; } return {el, aj}; };
// las velocidades del avión elegido en el simulador (aeronaves.js): arcos del anemómetro y franjas de la cinta
function velAvion(v) {
  localStorage.setItem(VKEY, JSON.stringify(v));
  if (!inst) return;
  A = asi(); inst.querySelector('.r-asi').innerHTML = A.html; delete giro['.r-ias']; for (const e of inst.querySelectorAll('.emot')) e.innerHTML = cuenta();      // (y el cuentavueltas, con los límites de su motor)
  pinta(CV().vueloEstado?.());
}
CV().relojes = {marca: a => a == null ? null : a + ((qnhSet ?? 1013) - (qnhDia ?? 1013)) * FT_HPA, tick, vel, velAvion, alterna, presta, devuelve, asegura, svs, encaja, zoom: zoomSvs, get zs() { return zs; }, zmin: ZMIN, zmax: ZMAX, pinta: s => { if (prestado) pinta(s); }, get pk() { return pk(); }, modo: ponModo, get digital() { return digital(); }, get on() { return on(); }};
CV().map.on('resize', coloca);
}
