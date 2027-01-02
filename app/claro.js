// Navegadores sin light-dark() (Chrome y WebView anteriores al 123, en Android sin actualizar; #42): tiran la línea entera, y la ficha, los menús y los botones salían sin fondo, con el mapa detrás del texto.
// Ahí las hojas de estilo se leen otra vez con el color claro en su sitio, y la app va siempre en claro. En los demás no hace nada.
window.Claro = {
  // light-dark(a, b) → a, aunque dentro haya otros paréntesis
  quita(t) { let o = '', i = 0; for (;;) { const k = t.indexOf('light-dark(', i); if (k < 0) return o + t.slice(i); let n = 1, j = k + 11, c = -1; for (; j < t.length && n; j++) { if (t[j] === '(') n++; else if (t[j] === ')') n--; else if (t[j] === ',' && n === 1 && c < 0) c = j; } o += t.slice(i, k) + this.quita(t.slice(k + 11, c < 0 ? j - 1 : c).trim()); i = j; } },
  async pon() {
    document.documentElement.style.colorScheme = 'light';
    for (const l of [...document.querySelectorAll('link[rel=stylesheet][href*="style.css"],link[rel=stylesheet][href*="v2.css"]')]) {
      try { const r = await fetch(l.href); if (!r.ok) throw new Error(r.status); const s = document.createElement('style'); s.className = 'claro'; s.textContent = this.quita(await r.text()); l.after(s); l.disabled = true; }
      catch (e) { window.Registro?.log?.('estilo', `colores para navegador antiguo: ${e.message}`, 2); }
    }
  }
};
if (!window.CSS?.supports?.('color', 'light-dark(#fff,#000)')) window.Claro.pon();
