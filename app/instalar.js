{
// Instalar la web como una app, con su icono: en Android y en el ordenador con el aviso del propio navegador, y en iPhone y iPad con los pasos de
// Safari (Apple no deja que una web lo ofrezca con un botón). Dentro de la APK o ya instalada, no sale nada
const CV = () => window.CV, UA = navigator.userAgent, KN = 'pistalibre-apk-no';
const APK = 'https://ahidalgo1961.github.io/pista-libre/pista-libre.apk';      // (la copia de la web, que se publica con el aviso de versión nueva: la de GitHub da 404 un minuto al publicar, #45)
const nativo = !!window.Capacitor?.isNativePlatform?.(), puesta = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement || navigator.standalone === true;
const AND = /Android/i.test(UA), IOS = /iPhone|iPad|iPod/.test(UA) || /Macintosh/.test(UA) && navigator.maxTouchPoints > 1;      // (el iPad dice que es un Mac)
let aviso = null, dlg = null, bar = null;
const hay = () => !nativo && !puesta() && !CV().mudanza?.vieja;      // (en la dirección antigua no: el icono se quedaría allí)
const quitaBarra = () => { if (!bar) return; bar.remove(); bar = null; setTimeout(() => CV().map.invalidateSize(), 50); };
const pasos = l => `<ol>${l.map(x => `<li>${x}</li>`).join('')}</ol>`;
function pinta() {
  const s = dlg.querySelector('section'), boton = aviso ? '<button type="button" class="inok" title="Tu navegador te pedirá que lo confirmes">Instalar</button>' : '';
  if (IOS) s.innerHTML = pasos(['Pulsa <b>Compartir</b>, el cuadrado con una flecha hacia arriba. En las versiones nuevas de Safari puede estar dentro de <b>···</b>.', 'Baja y elige <b>Añadir a pantalla de inicio</b>.', 'Pulsa <b>Añadir</b> y abre Pista Libre desde su icono.'])
    + '<p>Se abre sin las barras de Safari y se actualiza sola. Al abrirla con conexión la primera vez, guarda los datos para usarla sin ella. Lo que ya tengas guardado en Safari no pasa solo: guárdalo antes con Menú, «Copia de mis datos», y tráelo desde el icono nuevo.</p><p>En iPhone y iPad no están los sensores del avión por wifi (Dynon u otra caja), la escucha de la radio por el cable, parte del tráfico en vivo (adsb.fi, adsb.lol y SkyLines) ni el barómetro del teléfono, y en una emergencia el SMS de Búsqueda y rescate no sale solo, hay que pulsar «Enviar»: eso solo lo tiene la app de Android. <a href="manual.html#versiones">Diferencias entre las versiones</a></p>';
  else if (AND) s.innerHTML = `${boton || pasos(['Abre el menú <b>⋮</b> de Chrome.', 'Elige <b>Añadir a pantalla de inicio</b> o <b>Instalar aplicación</b>.', 'Confírmalo y abre Pista Libre desde su icono.'])}
    <p>Se abre sin las barras del navegador, funciona sin conexión y se actualiza sola.</p><h3>Para volar, mejor la APK</h3><p>Es la misma app, y además:</p><ul><li>Lee por wifi los sensores del avión (Dynon u otra caja) y, a la vez, sigue con internet por los datos móviles.</li><li>Escucha la radio del avión por el cable y la pasa a texto.</li><li>Enseña más tráfico en vivo: adsb.fi, adsb.lol y SkyLines.</li><li>En una emergencia, manda sola el SMS de Búsqueda y rescate a tus contactos.</li><li>Lee el barómetro del teléfono, si lo lleva, para afinar la altitud.</li><li>Habla con la voz del teléfono y usa su misma posición.</li></ul><p>A cambio, cada versión nueva hay que instalarla a mano.</p><a class="inapk" href="${APK}" title="Descargar la app para Android en un archivo APK">Descargar la APK</a> <a class="inman" href="manual.html#instalar">Cómo se instala</a> <a class="inman" href="manual.html#versiones">Diferencias con la web</a>`;
  else s.innerHTML = `${boton || '<p>En Chrome o Edge, pulsa el icono de instalar, a la derecha de la barra de direcciones. En Safari para Mac: Archivo, Añadir al Dock.</p>'}<p>Se abre en su propia ventana, funciona sin conexión y se actualiza sola.</p>`;
}
function abre() {
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.className = 'v2hoja instala'; document.body.append(dlg);
    dlg.innerHTML = '<div class="hcab"><h2 tabindex="-1" autofocus>Instalar Pista Libre</h2><button type="button" class="v2x" title="Cerrar" aria-label="Cerrar">✕</button></div><section></section>';
    dlg.addEventListener('click', async e => {
      if (e.target === dlg || e.target.closest('.v2x')) return dlg.close();
      if (e.target.closest('.inok') && aviso) { const a = aviso; aviso = null; a.prompt(); const r = await a.userChoice; if (r?.outcome === 'accepted') { dlg.close(); quitaBarra(); } else pinta(); }
    });
  }
  pinta(); dlg.showModal(); dlg.scrollTop = 0;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); aviso = e; if (dlg?.open) pinta(); });
addEventListener('appinstalled', () => { aviso = null; quitaBarra(); CV().toast('Instalada. Ábrela desde su icono.', 5000); });
if ((AND || IOS) && hay() && localStorage.getItem(KN) !== '1') {
  bar = document.createElement('div'); bar.className = 'apkbar';
  bar.innerHTML = '<span>📲 <b>Pista Libre en tu teléfono</b></span><button type="button" class="btn small inab" title="Ver cómo instalarla">Instalar</button><button type="button" class="apkx" title="No mostrar más" aria-label="No mostrar más">✕</button>';
  document.body.prepend(bar); bar.querySelector('.inab').onclick = abre; bar.querySelector('.apkx').onclick = () => { localStorage.setItem(KN, '1'); quitaBarra(); };
  setTimeout(() => CV().map.invalidateSize(), 50);
}
CV().instalar = {abre, get hay() { return hay(); }, get puesta() { return puesta(); }};
}
