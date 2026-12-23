import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SW_SRC = path.join(ROOT, 'src/sw.js');

function makeCaches(fetchImpl) {
  const stores = new Map();
  const mk = () => {
    const m = new Map();
    return {
      _m: m,
      async put(req, res) { m.set(typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url, res); },
      async addAll(urls) {
        for (const u of urls) {
          const abs = new URL(u, 'https://example.test/').href;
          const r = await fetchImpl(abs);
          if (r && r.ok) m.set(abs, r);
        }
      },
      async match(req) { return m.get(typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url); },
      async keys() { return [...m.keys()].map(url => new Request(url)); },
      async delete(req) { return m.delete(typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url); },
    };
  };
  return {
    async open(name) { if (!stores.has(name)) stores.set(name, mk()); return stores.get(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req) { for (const c of stores.values()) { const hit = await c.match(req); if (hit) return hit; } return undefined; },
  };
}

function loadSw({ fetchImpl }) {
  const precache = ['./', './index.html', './app.css', './js/app.js'];
  const code = fs.readFileSync(SW_SRC, 'utf8')
    .replaceAll('__CACHE_NAME__', 'wg-sprint-testhash')
    .replaceAll('__PRECACHE_JSON__', JSON.stringify(precache));
  const caches = makeCaches(fetchImpl);
  const handlers = {};
  let skippedWaiting = false;
  let claimed = false;
  const loc = { origin: 'https://example.test', href: 'https://example.test/' };
  const selfObj = {
    location: loc,
    addEventListener(type, fn) { handlers[type] = fn; },
    skipWaiting() { skippedWaiting = true; return Promise.resolve(); },
    clients: { claim() { claimed = true; return Promise.resolve(); } },
  };
  const ctx = {
    self: selfObj, location: loc, caches, fetch: fetchImpl,
    URL, Response, Request, Headers, Promise, console,
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'sw.js' });
  return {
    handlers, caches,
    get skipped() { return skippedWaiting; },
    get claimed() { return claimed; },
  };
}

function extendableEvent(extra = {}) {
  const p = [];
  return {
    ...extra,
    waitUntil(pr) { p.push(Promise.resolve(pr)); },
    respondWith(pr) { this._response = Promise.resolve(pr); this._responded = true; },
    _promises: p,
    _responded: false,
    async done() { await Promise.all(p); return this._response; },
  };
}

test('SW install 预缓存核心资源并 skipWaiting，activate 清旧缓存并 claim', async () => {
  const env = loadSw({
    fetchImpl: async (req) => new Response('asset:' + (typeof req === 'string' ? req : req.url), { status: 200 }),
  });
  const inst = extendableEvent();
  env.handlers.install(inst);
  await inst.done();
  assert.equal(env.skipped, true);
  const names = await env.caches.keys();
  assert.deepEqual(Array.from(names), ['wg-sprint-testhash']);
  const keys = await (await env.caches.open('wg-sprint-testhash')).keys();
  assert.ok(keys.some(r => r.url.endsWith('/app.css')), 'app.css precached');

  await env.caches.open('wg-sprint-oldhash');
  const act = extendableEvent();
  env.handlers.activate(act);
  await act.done();
  assert.equal(env.claimed, true);
  assert.deepEqual(Array.from(await env.caches.keys()), ['wg-sprint-testhash']);
});

test('SW 对 /functions/ 同步请求、/audio/ 流媒体与跨域请求直接放行（绝不 respondWith）', async () => {
  const env = loadSw({ fetchImpl: async () => new Response('net', { status: 200 }) });
  for (const url of ['https://example.test/functions/load?code=ABC', 'https://example.test/functions/save', 'https://example.test/audio/a01.mp3', 'https://other.example/api']) {
    const ev = extendableEvent({ request: new Request(url) });
    env.handlers.fetch(ev);
    assert.equal(ev._responded, false, `must not intercept ${url}`);
  }
});

test('SW 网络 500 不写入缓存；离线导航回退缓存的 index.html；在线 JS 取最新网络而非旧缓存', async () => {
  let networkJs = 'JS_V1';
  let offline = false;
  const env = loadSw({
    fetchImpl: async (req) => {
      if (offline) throw new Error('network down');
      const u = new URL(typeof req === 'string' ? req : req.url);
      if (u.pathname.endsWith('/js/app.js')) return new Response(networkJs, { status: 200 });
      if (u.pathname.endsWith('/bad.js')) return new Response('BAD_500', { status: 500 });
      if (u.pathname.endsWith('/') || u.pathname.endsWith('/index.html')) return new Response('<html>HOME_INDEX</html>', { status: 200 });
      return new Response('other', { status: 200 });
    },
  });
  const inst = extendableEvent();
  env.handlers.install(inst);
  await inst.done();

  // 在线请求 app.js 两次，第二次服务器更新后必须拿到新代码
  const a1 = extendableEvent({ request: new Request('https://example.test/js/app.js') });
  env.handlers.fetch(a1);
  assert.equal(await (await a1.done()).text(), 'JS_V1');
  networkJs = 'JS_V2';
  const a2 = extendableEvent({ request: new Request('https://example.test/js/app.js') });
  env.handlers.fetch(a2);
  assert.equal(await (await a2.done()).text(), 'JS_V2', 'online code fetch must be network-first');

  // 500 不污染缓存
  const b1 = extendableEvent({ request: new Request('https://example.test/bad.js') });
  env.handlers.fetch(b1);
  const br = await b1.done();
  assert.equal(br.status, 500);
  const cachedBad = await (await env.caches.open('wg-sprint-testhash')).match('https://example.test/bad.js');
  assert.equal(cachedBad, undefined, '500 response must never be cached');

  // 在线访问过首页后离线打开深层路由，回退到 index.html
  const h1 = extendableEvent({ request: new Request('https://example.test/', { headers: { accept: 'text/html' } }) });
  env.handlers.fetch(h1);
  await h1.done();
  offline = true;
  const navEv = extendableEvent({ request: new Request('https://example.test/exam', { headers: { accept: 'text/html' } }) });
  env.handlers.fetch(navEv);
  const navRes = await navEv.done();
  assert.equal(await navRes.text(), '<html>HOME_INDEX</html>');
});
