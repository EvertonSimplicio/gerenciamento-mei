// Aplica o tema salvo antes de a página aparecer, para a tela não piscar clara.
// Fica em arquivo próprio porque a política de segurança (CSP) não aceita script dentro do HTML.
(function () {
  var dark = false;
  try { dark = localStorage.getItem('mei_theme') === 'dark'; } catch (e) {}
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (dark) document.querySelector('meta[name="theme-color"]').content = '#1e293b';
})();
