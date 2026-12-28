// Suba VERSION a cada publicação. Os downloads ficam no IndexedDB e não são tocados aqui.
const VERSION = '1.3.0';
const SHELL = `jm-shell-${VERSION}`;
const IMG = 'jm-img';
const IMG_MAX = 300;

const FILES = [
  './', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/db.js', 'js/ui.js', 'js/icons.js', 'js/player.js', 'js/player-web.js', 'js/player-native.js', 'js/native.js', 'js/pages/equalizer.js', 'js/pages/browse.js', 'js/downloads.js', 'js/library.js',
  'js/providers/index.js', 'js/providers/util.js', 'js/providers/audius.js', 'js/providers/jamendo.js',
  'js/providers/archive.js', 'js/providers/openverse.js',
  'js/pages/home.js', 'js/pages/search.js', 'js/pages/collection.js', 'js/pages/library.js',
  'js/pages/downloads.js', 'js/pages/profile.js', 'js/pages/settings.js',
  'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('jm-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function image(req) {
  const cache = await caches.open(IMG);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    await cache.put(req, res.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - IMG_MAX)).map(k => cache.delete(k)));
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
  } else if (req.destination === 'image') {
    e.respondWith(image(req));
  }
  // áudio e APIs passam direto pela rede
});
