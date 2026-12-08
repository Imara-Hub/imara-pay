/*
 * Imara Pay Admin service worker (scope /admin/). Makes the admin installable and keeps it
 * usable on a weak connection, without ever storing private data:
 *  - API answers (/api/…) and admin pages are NEVER cached: orders, money and sessions
 *    always come fresh from the server.
 *  - Only the app's static files (/_next/static, icons) are cached, they never change once built.
 *  - With no network, opening the app shows a small "you are offline" page.
 */
const VERSION = 'imara-admin-v1';
const STATIC = `${VERSION}-static`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(['/admin-app/icon-192.png', '/admin-app/icon-512.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // drop caches of older versions
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Imara Pay Admin</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#F4F7F6;color:#1A202C;text-align:center;padding:24px}
.c{max-width:340px}img{width:72px;height:72px;border-radius:18px}h1{font-size:20px;margin:16px 0 6px}p{color:#4A5568;font-size:14px;line-height:1.5}
button{margin-top:16px;background:#0C5856;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-size:15px;font-weight:600}</style></head>
<body><div class="c"><img src="/admin-app/icon-192.png" alt=""><h1>You are offline</h1><p>The admin needs the internet to show orders and prices. Check your connection, then try again.</p>
<button onclick="location.reload()">Try again</button></div></body></html>`;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // never cache the API (orders, money, login)
  if (url.pathname.startsWith('/api/')) return;

  // pages: always from the network; offline page when there is none
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
    return;
  }

  // built files never change (their name holds a hash): cache first
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/admin-app/')) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
  }
});
