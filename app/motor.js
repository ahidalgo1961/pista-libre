{
// El ruido del motor, solo en el simulador: se sintetiza (sin grabaciones) a partir de las revoluciones, que salen de los
// gases y de la velocidad (hélice de paso fijo en vuelo). Rotax 912: cuatro cilindros y cuatro tiempos (dos explosiones por
// vuelta), reductora de 2,43 y hélice tripala; más el viento, que crece con el cuadrado de la velocidad. El botón 🔊 de la
// barra lo enciende; el volumen de cada cosa y el tono, en ⚙ Ajustes. Baja solo cuando alguien habla, y se calla del todo mientras escucha el micrófono: si no, el dictado oye el motor en vez de al piloto.
const CV = () => window.CV;
const KEY = 'pistalibre-sim-motor', st = Object.assign({on: false, motor: 60, viento: 40, tono: 50}, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } /* (nada guardado, o estropeado: se empieza de cero) */ })());
const guarda = () => localStorage.setItem(KEY, JSON.stringify(st));
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
let cx = null, n = null, rpm = 0, tAnt = 0;

// revoluciones: el ralentí, lo que piden los gases (con la potencia, a la raíz cúbica) y lo que ayuda el aire a la hélice
function rpmDe(s) {
  const F = CV().aeronaves?.actual, R = F?.rpm || {ralenti: 1700, max: 5600}, v = lim((s.ias ?? s.tas) / (F?.vno || 108), 0, 1.4), g = lim(s.pot ?? 0, 0, 1);
  const est = R.ralenti + (R.max * 0.9 - R.ralenti) * Math.cbrt(g) * (0.25 + 0.75 * Math.cbrt(g)), aire = R.max * 0.42 * v * (1 - g * 0.72);
  return Math.min(R.max * 1.03, Math.hypot(est, aire * (g < 0.05 ? 1 : 0.9)) + R.max * 0.03 * v);
}
function onda(arm) { const re = new Float32Array(arm.length + 1), im = new Float32Array(arm.length + 1); arm.forEach((a, i) => { const f = (i * 2.4) % 6.28; re[i + 1] = a * Math.cos(f); im[i + 1] = a * Math.sin(f); }); return cx.createPeriodicWave(re, im); }
function monta() {
  cx = new (window.AudioContext || window.webkitAudioContext)();
  const g = v => { const x = cx.createGain(); x.gain.value = v; return x; }, f = (t, fr, q = 0.7) => { const x = cx.createBiquadFilter(); x.type = t; x.frequency.value = fr; x.Q.value = q; return x; };
  n = {sal: g(0), motor: g(0), viento: g(0), paso: f('lowpass', 900), cuerpo: f('peaking', 180, 1), comp: cx.createDynamicsCompressor()};
  n.cuerpo.gain.value = 5;
  // el cigüeñal da la base (cada explosión es distinta: medias órdenes); una segunda fuente, apenas desafinada, da cuerpo; la hélice, un zumbido
  n.o1 = cx.createOscillator(); n.o1.setPeriodicWave(onda([0.22, 0.34, 0.2, 1, 0.16, 0.24, 0.13, 0.62, 0.1, 0.13, 0.08, 0.34, 0.06, 0.08, 0.05, 0.2, 0.04, 0.05, 0.03, 0.12, 0.02, 0.03, 0.02, 0.07]));   // media vuelta por armónico: el 4.º son las explosiones
  n.o2 = cx.createOscillator(); n.o2.setPeriodicWave(onda([0, 0.2, 0, 0.8, 0, 0.2, 0, 0.5, 0, 0.1, 0, 0.3])); n.o2.detune.value = 9;
  n.he = cx.createOscillator(); n.he.setPeriodicWave(onda([1, 0.55, 0.32, 0.2, 0.12, 0.07])); n.gh = g(0.5);
  const largo = cx.sampleRate * 4, b = cx.createBuffer(1, largo, cx.sampleRate), d = b.getChannelData(0); let a = 0; for (let i = 0; i < largo; i++) { a = a * 0.97 + (Math.random() * 2 - 1) * 0.1; d[i] = a * 2.2 + (Math.random() * 2 - 1) * 0.12; }
  for (let i = 0; i < 2000; i++) d[i] = d[i] * i / 2000 + d[largo - 2000 + i] * (1 - i / 2000);   // sin salto al repetirse
  n.ru = cx.createBufferSource(); n.ru.buffer = b; n.ru.loop = true; n.ru.loopEnd = (largo - 2000) / cx.sampleRate; n.fv = f('bandpass', 500, 0.5); n.fa = f('bandpass', 260, 0.8); n.ga = g(0.3);
  n.ru.connect(n.fv).connect(n.viento); n.ru.connect(n.fa).connect(n.ga).connect(n.motor);
  // temblor: el ruido, muy lento, mueve un poco la frecuencia
  n.lf = cx.createOscillator(); n.lf.frequency.value = 5.3; n.gl = g(5); n.lf.connect(n.gl); n.gl.connect(n.o1.detune); n.gl.connect(n.o2.detune);
  const g1 = g(0.5), g2 = g(0.28); n.o1.connect(g1).connect(n.motor); n.o2.connect(g2).connect(n.motor); n.he.connect(n.gh).connect(n.motor);
  n.motor.connect(n.cuerpo).connect(n.paso).connect(n.sal); n.viento.connect(n.sal); n.sal.connect(n.comp).connect(cx.destination);
  for (const o of [n.o1, n.o2, n.he, n.lf, n.ru]) o.start();
}
const ve = (p, v, t = 0.12) => p.setTargetAtTime(v, cx.currentTime, t);
function calla() { if (cx && n) { ve(n.sal.gain, 0, 0.08); if (cx.state === 'running' && !calla.t) calla.t = setTimeout(() => { calla.t = null; if (!suena()) cx.suspend(); }, 700); } }
const suena = () => { const s = CV().simEstado?.(), p = CV().simPausado?.(); return st.on && s && !p && !document.hidden ? s : null; };
function tic() {
  const s0 = suena(), e = CV().simEstado?.();
  if (e) { const o = e.mot?.rpm ?? rpmDe(e), dt = Math.min(1, (performance.now() - tAnt) / 1000); rpm = rpm ? rpm + (o - rpm) * (1 - Math.exp(-dt * 2.6)) : o; const t = document.querySelector('.smrpm'); if (t) t.textContent = `${(Math.round(rpm / 10) * 10).toLocaleString('es-ES', {useGrouping: 'always'})} rpm`; } else rpm = 0;
  tAnt = performance.now();
  if (!s0) return calla();
  if (!cx) { try { monta(); } catch { st.on = false; return; } }
  clearTimeout(calla.t); calla.t = null; if (cx.state === 'suspended') cx.resume().catch(() => {}) /* (lo reintenta el siguiente toque) */;
  const F = CV().aeronaves?.actual, R = F?.rpm || {max: 5600, reductora: 2.43, palas: 3}, k = 0.75 + st.tono / 200, rps = rpm / 60, g = lim(s0.pot ?? 0, 0, 1), v = lim((s0.ias ?? s0.tas) / 100, 0, 1.6);
  ve(n.o1.frequency, rps / 2 * k); ve(n.o2.frequency, rps / 2 * k); ve(n.he.frequency, rps / (R.reductora || 2.43) * (R.palas || 3) * k);
  ve(n.paso.frequency, (260 + 1500 * g + 500 * rpm / R.max) * k); ve(n.gh.gain, 0.2 + 0.55 * (rpm / R.max) ** 2); ve(n.ga.gain, 0.15 + 0.5 * g); ve(n.fa.frequency, 160 + 220 * rpm / R.max);
  ve(n.motor.gain, (st.motor / 100) ** 1.6 * (0.28 + 0.5 * (rpm / R.max) + 0.35 * g)); ve(n.viento.gain, (st.viento / 100) ** 1.6 * 1.6 * v * v); ve(n.fv.frequency, 300 + 520 * v);
  const habla = CV().voz?.hablando, micro = CV().voz?.escuchando, oye = CV().radioIA?.ocupada || document.querySelector('.simwin [data-w="angel"][aria-pressed="true"], .angelpanel .amic.on');
  ve(n.sal.gain, micro ? 0 : oye ? 0.05 : habla ? 0.25 : 0.7, 0.1);
}
setInterval(tic, 100);
addEventListener('pointerdown', () => { if (st.on && cx?.state === 'suspended' && suena()) cx.resume().catch(() => {}) /* (lo reintenta el siguiente toque) */; }, true);
const marca = () => { for (const b of document.querySelectorAll('.simwin [data-w="motor"]')) { b.setAttribute('aria-pressed', String(st.on)); b.firstChild.textContent = st.on ? '🔊' : '🔇'; } };
CV().motor = {st, marca, rpmDe, get rpm() { return rpm; }, get estado() { return cx?.state || null; }, get nodos() { return n; },
  alterna() { st.on = !st.on; guarda(); marca(); tic(); return st.on; }, pon(k, v) { st[k] = lim(Math.round(v), 0, 100); guarda(); tic(); }};
}
