const CACHE = 'vibely-v0.45.0';
const CORE = [
 './landing.css?v=0.45.0', './landing.js?v=0.45.0',
  './', './styles.css', './premium.css', './live.css?v=0.45.0', './studio.js?v=0.45.0', './studio.css?v=0.45.0', './meet.css?v=0.45.0',
  './pilot-owner.js?v=0.45.0','./mobile.js?v=0.45.0','./mobile.css?v=0.45.0','./console.js?v=0.45.0','./console.css?v=0.45.0','./admin.css?v=0.45.0', './config.js', './live.js?v=0.45.0',
  './wingman.js?v=0.45.0', './admin.js?v=0.45.0', './manifest.webmanifest', './vibely-icon.svg'
];
const assets = new Set(CORE.slice(1).map(path => new URL(path, self.registration.scope).href));
const home = new URL('./', self.registration.scope).href;
const pagePaths = new Set([home, new URL('index.html', home).href].map(url => new URL(url).pathname));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('vibely-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

async function appResponse(request, key) {
  const cache = await caches.open(CACHE);
  let response;
  try {
    response = await fetch(request);
  } catch {
    return (await cache.match(key)) || Response.error();
  }
  if (response.ok) {
    try { await cache.put(key, response.clone()); } catch {}
  }
  return response;
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && pagePaths.has(url.pathname)) {
    event.respondWith(appResponse(event.request, home));
  } else if (assets.has(url.href)) {
    event.respondWith(appResponse(event.request, url.href));
  }
});
