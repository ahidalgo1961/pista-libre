{
// Cuánta gente usa la app, sin saber quién. Una vez al día, como mucho, este aparato manda: si es su primera visita (de siempre, de esta semana y de este mes), si va por la web, por el icono o por la APK, y si es iPhone, Android u ordenador.
// Ni nombre, ni número de aparato, ni posición, ni qué se hace en la app. El servidor (servidor/visitas.js) solo suma. Aquí se guarda el día de la última vez, para no contar dos.
// Se apaga en Ajustes → Unidades y pantalla. Tampoco se manda si el navegador pide que no le sigan, ni en las pruebas.
const CV = () => window.CV, K = 'pistalibre-visitas', nat = () => !!window.Capacitor?.isNativePlatform?.();
const lee = () => { try { return localStorage.getItem(K); } catch { return 'no'; } };      // (sin sitio donde apuntarlo, contaría de más: no se manda)
const dia = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'}).format(t), lunes = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const sitio = () => nat() || ['pistalibrevfr.com', 'ahidalgo1961.github.io'].includes(location.hostname), pide = () => navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
const datos = (u, d) => ({nuevo: !u, semana: !u || lunes(u) !== lunes(d), mes: !u || u.slice(0, 7) !== d.slice(0, 7), desde: nat() ? 'apk' : navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'icono' : 'web', en: /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iphone' : /Android/.test(navigator.userAgent) ? 'android' : 'ordenador'});
let va = false;
async function cuenta() {
  const u = lee(), d = dia(); if (va || u === 'no' || u === d || !sitio() || pide() || !navigator.onLine || navigator.webdriver && !window.PL_PRUEBA_VISITAS) return; va = true;
  try { const r = await fetch(`${window.PL_PUENTE}/v1/visita`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(datos(/^\d{4}-\d\d-\d\d$/.test(u) ? u : null, d)), credentials: 'omit', referrerPolicy: 'no-referrer'}); if (r.ok && lee() !== 'no') localStorage.setItem(K, d); }
  catch { /* sin red: otro rato será; al piloto no le cambia nada */ } va = false;
}
const V = {get on() { return lee() !== 'no'; }, pon() { try { V.on ? localStorage.setItem(K, 'no') : localStorage.setItem(K, dia()); } catch { /* sin sitio, ya está apagado */ } }};      // (al volver a encenderlo no cuenta como nuevo)
const pon = () => { if (!window.CV) return setTimeout(pon, 300); window.CV.visitas = V; setTimeout(cuenta, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) cuenta(); }); }; pon();
}
