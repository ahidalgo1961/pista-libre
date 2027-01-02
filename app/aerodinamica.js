{
// La aerodinámica del vuelo a mano del simulador: el avión como un sólido de seis grados de libertad (avanza, resbala y cae; alabea, cabecea y guiña), para que el resbale, el
// derrape, la pérdida de un ala y la barrena salgan de las fuerzas y no de un guion. La usa gps.js cuando pilotas tú; con el Auto-Pilot sigue el modelo de energía de siempre.
// De dónde sale cada cosa:
// - Sustentación y resistencia sin resbalar: las de la ficha del avión (aeronaves.js: velocidades de pérdida, planeo, flaps, tracción).
// - De lado (veleta, efecto diedro, amortiguaciones, mandos): derivadas publicadas de la Cessna 172, también monomotor de ala alta: el modelo lineal de UIUC/LaRCsim y el de
//   JSBSim (CDβ 0,17). De los ultraligeros no hay medidas publicadas: aquí van esas mismas, pasadas a su envergadura, su superficie y su peso. ESTIMADO.
// - La pérdida: cada ala partida en 5 trozos. Cada uno ve su ángulo (el del avión, más lo que baja o sube al alabear) y su velocidad (al guiñar, el ala de dentro va más
//   despacio); el alerón bajado hace que ese trozo entre antes en pérdida, y también el fuselaje cuando le tapa el viento de lado al ala de sotavento. Así cae el ala que tiene que caer. Los ángulos y lo brusco que es: ESTIMADO.
// - Lo que tiene que cumplir, y se comprueba en pruebas/aerodinamica.test.mjs: lo que cuentan los manuales de la FAA (AFH 9-12 a 9-14, resbales; 5-20, mandos cruzados; 5-22 a
//   5-25, barrena) y las velocidades de la ficha.
// Es un simulador para entender y practicar, no el comportamiento medido de tu avión.
// Signos: x, alerones a la derecha; pie, pedal derecho; β, el viento entra por la derecha; todo de −1 a 1 o en radianes. Ejes del avión: x delante, y derecha, z abajo.
const G = 9.80665, R = Math.PI / 180, KT = 0.514444, RO = 1.225, lim = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v)), suave = t => { t = lim(t, 0, 1); return t * t * (3 - 2 * t); };
const D = {CYb: -0.31, CYp: -0.037, CYr: 0.21, CYdr: 0.187, Clb: -0.089, Clp: -0.47, Clda: 0.178, Cldr: 0.0147, Cnb: 0.065, Cnr: -0.099, Cndr: 0.0657, CDb: 0.17, Cma: -0.89, Cmq: -17.6, kx: 0.102, kz: 0.147, ky: 0.16, alerR: 17.5 * R, pieR: 16 * R};
const SUP = {a32: 12.83, p92: 13.2, s6: 14.3, 's6-582': 14.3};      // superficie alar (m²): la del A-32, de su manual; las otras, aproximadas
// en pérdida y girando no hay derivadas que valgan: estos ajustes están buscados para que la barrena de los cuatro aviones sea la de un ligero corriente (entre 145 y 210°/s y entre 40 y 65° de ángulo
// de ataque, velocidad baja que no crece) y salga en una vuelta, más o menos, con pie contrario y palanca adelante. ESTIMADO. KR y KP: guiñada; ZA y ZB: timón de dirección;
// KM y AM: cabeceo (AM, lo que da la palanca atrás del todo por encima de la pérdida, en grados); KD, KL y KN: resistencia, alabeo y guiñada del ala caída; AL y SO: cuánto adelantan la pérdida el alerón bajado y el fuselaje al tapar el viento. También se buscan para que, pasándose de
// palanca en un viraje, el derrape tumbe el avión hacia dentro y arranque la barrena, y el resbale lo devuelva despacio hacia las alas niveladas
const B = {KR: 1.52, KM: 0.185, ZA: -0.8, ZB: -0.19, KD: 0.8, KP: 0.445, KL: 0.3, KN: 0.39, AM: 32, AL: 0.24, SO: 0.224};
const YS = [0.1, 0.3, 0.5, 0.7, 0.9], LAV = [-0.6, -0.2, 0.3, 0.9, 1.5].map(x => x * R), ALE = [0, 0, 0.6, 1, 1];      // los trozos del ala (de la raíz a la punta), cuánto más aguanta cada uno y cuánto alerón lleva
const AST = 17 * R, A0L = -3.5 * R, BRUSCO = 6 * R;       // ángulo de pérdida y de sustentación cero, limpio; y lo que tarda en perderse

// lo que depende del avión, la masa y los flaps (se calcula una vez)
let gK = '', gV = null;
function datos(A, flap) {
  const F = A.actual, m = A.masa(), k = `${F.id}|${m}|${flap}`; if (k === gK) return gV;
  const S0 = SUP[F.id] || F.envergadura ** 2 / 7, S = Math.max(S0, 2 * m * G / (RO * 1.7 * (A.vs(0) * KT) ** 2)), b = F.envergadura, n = Math.max(1, F.flaps.length - 1), cm = f => 2 * m * G / (RO * S * (A.vs(f) * KT) ** 2), CLM = cm(flap), a = cm(0) / (AST - A0L), ast = AST - 2 * R * flap / n;
  const g = {S, b, c: S / b, m, W: m * G, CLM, a, ast, Ix: m * (D.kx * b) ** 2, Iy: m * (D.ky * F.largo) ** 2, Iz: m * (D.kz * b) ** 2, ka: Math.min(1, -D.Clp / (a * 0.165))};      // ka: lo que cambia el ángulo de cada trozo al alabear, descontado el aire que mueve la propia ala (para que cuadre con la amortiguación del alabeo)
  g.CL0 = CLM - a * ast; for (let i = 0; i < 6; i++) { let M = 0; for (let x = ast - 4 * R; x < ast + 8 * R; x += 0.2 * R) M = Math.max(M, entero(g, x)); g.CL0 += CLM - M; }      // (que la máxima sustentación sea justo la de la velocidad de pérdida de la ficha)
  gK = k; return gV = g;
}
// un trozo de ala: lo que sustenta de menos y resiste de más por estar en pérdida. al: su ángulo; e: lo que le suma el alerón a efectos de la pérdida
function trozo(g, al, e, i) {
  const s = suave((al + e - g.ast - LAV[i]) / BRUSCO), cl = g.CL0 + g.a * al, sn = al < -14 * R ? suave((-14 * R - al) / BRUSCO) : 0, q = Math.max(s, sn);
  return {s: q, dl: q * (post(g, al) - cl), dd: q * B.KD * Math.sin(al) ** 2};
}
// la sustentación que queda en pérdida: cae suave, como dicen los manuales de estos aviones, y desaparece con el aire de abajo
const post = (g, al) => Math.sign(al) * 0.94 * g.CLM * Math.sqrt(Math.abs(Math.sin(2 * al))) * (1 - 0.4 * suave((Math.abs(al) - 25 * R) / (22 * R)));
const entero = (g, al) => { let t = 0; for (let i = 0; i < 5; i++) t += trozo(g, al, 0, i).dl; return g.CL0 + g.a * al + t / 5; };
// el ángulo de ataque que pide una sustentación (dentro de lo normal)
const angulo = (g, CL) => (CL - g.CL0) / g.a;

// ---------- el estado ----------
// v: velocidad en ejes del avión (m/s); q: actitud (cuaternio); p, k, r: alabeo, cabeceo y guiñada (rad/s)
const deEuler = (f, t, s) => { const [a, b, c, d, e, h] = [Math.cos(f / 2), Math.sin(f / 2), Math.cos(t / 2), Math.sin(t / 2), Math.cos(s / 2), Math.sin(s / 2)]; return [a * c * e + b * d * h, b * c * e - a * d * h, a * d * e + b * c * h, a * c * h - b * d * e]; };
const matriz = ([w, x, y, z]) => [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
// V en m/s; gam, alabeo y proa en radianes; de un vuelo sin resbalar
function nuevo(A, {V, gam = 0, bank = 0, proa = 0, alt = 0, flap = 0}) {
  const g = datos(A, flap), ro = RO / A.tas(1, alt) ** 2, al = lim(angulo(g, g.W * Math.cos(gam) / Math.cos(bank) / (0.5 * ro * V * V * g.S)), -5 * R, g.ast), w = G * Math.tan(bank) / V;
  return {v: [V * Math.cos(al), 0, V * Math.sin(al)], q: deEuler(bank, gam + al * Math.cos(bank), proa - al * Math.sin(bank)), p: 0, k: w * Math.sin(bank), r: w * Math.cos(bank), al, be: 0, s: [0, 0], pies: 0, x: 0, bola: 0, n: 1};
}
// ---------- un paso ----------
// m: {x, pie (null: los pone el avión), at (ángulo que pide la palanca) o gc (senda que quiere el modo fácil), bank (alabeo que quiere el modo fácil)}
function paso(e, A, {flap = 0, alt = 0, T = 0}, m, h) {
  const g = datos(A, flap), ro = RO / A.tas(1, alt) ** 2; let x, pie, eat = 0;
  for (let t = h; t > 1e-6;) {
    const dt = Math.min(0.01, t); t -= dt; const M = matriz(e.q), [u, v, w] = e.v, V = Math.max(5, Math.hypot(u, v, w)), al = Math.atan2(w, Math.max(0.1, u)), be = Math.asin(lim(v / V)), q = 0.5 * ro * V * V, qS = q * g.S, b2 = g.b / 2 / V, P = e.p * b2, r = e.r * b2;
    const sm = (e.s[0] + e.s[1]) / 2, CL = (1 - sm) * lim(g.CL0 + g.a * al, -1.2 * g.CLM, 1.2 * g.CLM) + sm * post(g, al), Tq = lim(T / qS, -0.05, 0.4), fi = Math.atan2(M[2][1], M[2][2]), caida = Math.max(...e.s), qp = 1 + 0.15 * Math.max(0, T) / q * (1 - 0.5 * caida);
    // los mandos: en el fácil, un ayudante lleva los alerones al alabeo pedido y el morro a la senda pedida
    x = m.bank != null ? lim((m.bank - fi) * 2.6 - e.p * 0.9) * (1 - 0.7 * caida) : lim(m.x);
    const CnA = -(0.005 + 0.02 * Math.max(0, CL)), Clr = 0.03 + 0.25 * Math.max(0, CL), Cnp = -0.01 - 0.07 * Math.max(0, CL), Cnh = -0.051 * Math.max(0, Tq - 0.03), zc = 1 - B.ZA * caida - B.ZB * suave((al - 30 * R) / (30 * R));       // guiñada adversa, y la hélice: a mucho gas y despacio, el morro se va a la izquierda (estimado)
    const da = x * D.alerR; pie = m.pie != null ? lim(m.pie) : lim(-(CnA * da + D.Cnr * r + Cnp * P + Cnh) / (D.Cndr * D.pieR * qp) + 5 * be); if (m.pie == null && caida > 0.3) pie = lim(-e.r * 1.5);
    const dp = pie * D.pieR;
    let at = m.at; if (at == null) { const gam = Math.asin(lim(-(M[2][0] * u + M[2][1] * v + M[2][2] * w) / V)), n = (Math.cos(gam) + V * lim((m.gc - gam) / 0.9, -0.12, 0.12) / G) / Math.max(0.5, Math.cos(fi)); at = angulo(g, n * g.W / qS); }
    if (m.tira) at += m.tira * Math.max(0, g.ast + 24 * R - at);       // (palanca atrás del todo en el fácil: se pasa, como en el avión)
    at = lim(at, -9 * R, g.ast + (m.tope ?? B.AM * R)); if (m.gc != null && caida < 0.5) at += lim(D.Cmq * e.k * g.c / 2 / V / D.Cma, -4 * R, 4 * R);
    eat = at;
    // el ala por trozos: solo lo que cambia al entrar en pérdida
    let dX = 0, dZ = 0, dL = 0, dN = 0; const sL = [0, 0];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) {
      const s = j ? 1 : -1, y = s * YS[i] * g.b / 2, ui = Math.max(1, u - e.r * y), wi = w + e.p * y, a = al + g.ka * (Math.atan2(wi, ui) - al), z = trozo(g, a, -s * da * ALE[i] * B.AL + (s * be < 0 && i < 3 ? B.SO * Math.min(0.4, Math.abs(be)) : 0), i), k = 0.5 * ro * (ui * ui + wi * wi) * g.S / 10;
      if (!z.s) continue; const Fx = k * (z.dl * Math.sin(a) - z.dd * Math.cos(a)), Fz = -k * (z.dl * Math.cos(a) + z.dd * Math.sin(a)); dX += Fx; dZ += Fz; dL += B.KL * y * Fz; dN -= B.KN * y * Fx; sL[j] += z.s / 5;
    }
    const L = qS * (g.CL0 + g.a * al), Dg = A.resistencia(V / A.tas(1, alt) / KT, flap, lim(CL * qS / g.W, -4, 6)) + qS * (D.CDb * Math.abs(be) + 0.02 * Math.abs(x) + 0.012 * Math.abs(pie));
    const Y = qS * (D.CYb * be * 1.2 - 0.6 * be * Math.abs(be) - D.CYdr * dp + D.CYp * P + D.CYr * r);        // (el costado de estos fuselajes, para su ala, es mayor que el de la 172: ×1,2 más lo que se frena de través; estimado)
    const Fx = T + L * Math.sin(al) - (Dg * Math.cos(be) + Y * Math.sin(be)) * Math.cos(al) + dX, Fz = -L * Math.cos(al) - (Dg * Math.cos(be) + Y * Math.sin(be)) * Math.sin(al) + dZ, Fy = Y * Math.cos(be) - Dg * Math.sin(be);
    const Ml = qS * g.b * (D.Clb * lim(be, -0.35, 0.35) + D.Clp * P + Clr * r + D.Clda * da - D.Cldr * dp) + dL;
    const Mn = qS * g.b * (D.Cnb * be + D.Cnr * r * (1 + B.KR * caida) + Cnp * P * (1 - B.KP * sm) + CnA * da + D.Cndr * dp * qp * zc + Cnh) + dN;
    const Mm = qS * g.c * (D.Cma * (al - at) + D.Cmq * e.k * g.c / 2 / V - 0.12 * (sL[0] + sL[1]) / 2 - B.KM * suave((al - 25 * R) / (25 * R)));
    const ax = Fx / g.m, ay = Fy / g.m, az = Fz / g.m;
    e.v = [u + dt * (ax + G * M[2][0] + e.r * v - e.k * w), v + dt * (ay + G * M[2][1] + e.p * w - e.r * u), w + dt * (az + G * M[2][2] + e.k * u - e.p * v)];
    const {p, k, r: rr} = e; e.p = lim(p + dt * (Ml + (g.Iy - g.Iz) * k * rr) / g.Ix, -6, 6); e.k = lim(k + dt * (Mm + (g.Iz - g.Ix) * p * rr) / g.Iy, -4, 4); e.r = lim(rr + dt * (Mn + (g.Ix - g.Iy) * p * k) / g.Iz, -5, 5);
    const [a, b, c, d] = e.q, f = dt / 2, Q = [a - f * (b * e.p + c * e.k + d * e.r), b + f * (a * e.p + c * e.r - d * e.k), c + f * (a * e.k + d * e.p - b * e.r), d + f * (a * e.r + b * e.k - c * e.p)], N = Math.hypot(...Q); e.q = Q.map(z => z / N);
    e.al = al; e.be = be; e.s = sL; e.n = -az / G; const bo = Math.atan2(-ay, Math.max(0.2 * G, -az)); e.bola += (bo - e.bola) * Math.min(1, dt / 0.15);       // (la bola flota en un líquido: tarda un poco)
  }
  e.x = x; e.pies = pie; e.at = eat; return e;
}
// lo que hace falta fuera, en grados: proa, alabeo, cabeceo, senda, hacia dónde va por el aire respecto a la proa, régimen de guiñada
function lee(e) {
  const M = matriz(e.q), [u, v, w] = e.v, V = Math.hypot(u, v, w), n = M[0][0] * u + M[0][1] * v + M[0][2] * w, o = M[1][0] * u + M[1][1] * v + M[1][2] * w, d = M[2][0] * u + M[2][1] * v + M[2][2] * w, psi = Math.atan2(M[1][0], M[0][0]), va = Math.hypot(n, o) < 0.5 ? psi : Math.atan2(o, n);
  const bank = Math.atan2(M[2][1], M[2][2]), g = x => ((x / R + 540) % 360) - 180;
  return {V, gam: Math.asin(lim(-d / V)), proa: (psi / R + 360) % 360, lado: g(va - psi), bank, cabe: Math.asin(lim(-M[2][0])) / R, be: e.be / R, al: e.al / R, giro: (e.p * M[2][0] + e.k * M[2][1] + e.r * M[2][2]) / R, bola: e.bola / R, caida: Math.max(...e.s), alas: [...e.s], n: e.n, pies: e.pies, x: e.x};
}
// el ángulo que pide la palanca: el de la velocidad a la que se quedaría (vc, kt indicados)
const deVel = (A, flap, vc) => { const g = datos(A, flap); return Math.min(g.ast + B.AM * R, angulo(g, g.CLM * (A.vs(flap) / Math.max(5, vc)) ** 2)); };
// ¿resbala o derrapa? La bola hacia el ala baja es resbale; hacia la alta, derrape. Con las alas niveladas decide hacia dónde vira
function nombre(d) { if (Math.abs(d.bola) < 2.2) return null; const s = Math.abs(d.bank) > 4 * R ? Math.sign(d.bank) : Math.abs(d.giro) > 2.5 ? Math.sign(d.giro) : 0; return s && Math.sign(d.bola) !== s ? 'derrape' : 'resbale'; }
window.CV.aerodinamica = {nuevo, paso, lee, deVel, datos, nombre, D, B};
}
