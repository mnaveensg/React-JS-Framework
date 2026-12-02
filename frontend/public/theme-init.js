// Runs before first paint (loaded synchronously from index.html) so a dark-mode user never sees a white flash.
// Kept as a separate file instead of an inline <script> so a strict Content-Security-Policy (script-src 'self') works.
(function () {
  try {
    var stored = localStorage.getItem('app.theme') || 'system';
    var dark = stored === 'dark' || (stored === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch (error) {
    // storage blocked: fall back to light
  }
})();
