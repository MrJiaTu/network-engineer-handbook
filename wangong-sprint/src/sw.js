// Service Worker 模板：构建时注入内容哈希缓存名与精确预缓存清单
const CACHE_NAME = '__CACHE_NAME__';
const CACHE_PREFIX = 'wg-sprint-';
const PRECACHE = __PRECACHE_JSON__;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 同步接口绝不进 Service Worker（防串号/防旧响应），音频走原生 Range 流
  if (url.pathname.includes('/functions/') || url.pathname.includes('/audio/')) return;

  const accept = req.headers.get('accept') || '';
  const isNav = req.mode === 'navigate' || accept.includes('text/html');

  if (isNav) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put('./index.html', res.clone());
        }
        return res;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // JS/CSS/JSON/图标：在线优先拿最新网络并刷新缓存，离线回退缓存；非 2xx 绝不写缓存
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(req, res.clone());
      }
      return res;
    } catch {
      const hit = await caches.match(req);
      return hit || new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
