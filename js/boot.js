/* Karthik AI — runs before the page paints so the saved theme shows without a flash. */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('kai.settings') || '{}');
    var t = s.theme || 'dark';
    if (t === 'system') t = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  } catch (e) { /* storage blocked: keep the default */ }
  // Google sign-in: Google's setup guide asks for this referrer policy when testing on http://localhost.
  try {
    if (location.protocol === 'http:' && location.hostname === 'localhost') {
      var m = document.querySelector('meta[name="referrer"]');
      if (m) m.setAttribute('content', 'no-referrer-when-downgrade');
    }
  } catch (e) { /* keep the page's policy */ }
})();
