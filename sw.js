/* Karthik AI — service worker: keeps the app shell available offline.
   Network first (so updates show right away); it never touches requests to AI providers. */
const CACHE = 'karthik-ai-v2';
const SHELL = [
  './', 'index.html', 'preview.html', 'manifest.webmanifest', 'assets/icon.svg', 'css/styles.css',
  'js/boot.js', 'js/util.js', 'js/icons.js', 'js/store.js', 'js/markdown.js', 'js/providers.js', 'js/usage.js',
  'js/attachments.js', 'js/prompts.js', 'js/chat.js', 'js/studio.js', 'js/video.js', 'js/hub.js', 'js/settings.js', 'js/auth.js', 'js/app.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // AI APIs and other sites go straight to the network
  e.respondWith(
    fetch(req).then((res) => {
      // Addresses with ?… (such as a sign-in code coming back) are never stored.
      if (res.ok && res.type === 'basic' && !url.search) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
