// 自托管同步后端 + 前端跨设备合并 E2E（模拟两台独立设备：独立浏览器上下文、独立 localStorage）
// 使用临时目录测试数据文件，测试结束后彻底删除，不触碰任何真实云端或用户记录。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');
const require = createRequire(import.meta.url);
const defaultPw = path.join(ROOT, 'work', 'pw', 'node_modules', 'playwright-core');
const pwPath = process.env.PLAYWRIGHT_CORE_PATH || (fs.existsSync(defaultPw) ? defaultPw : 'playwright-core');
const { chromium } = require(pwPath);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

function startStaticProxy(syncPort) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname.startsWith('/functions/')) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const upstream = await fetch(`http://127.0.0.1:${syncPort}${u.pathname}${u.search}`, {
          method: req.method,
          headers: { 'content-type': req.headers['content-type'] || 'application/json', 'x-real-ip': '127.0.0.1' },
          body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
        });
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' });
        res.end(buf);
        return;
      }
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/index.html';
      const full = path.join(DIST, path.normalize(rel));
      if (!full.startsWith(DIST) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' });
      res.end(fs.readFileSync(full));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function startSyncProcess(dataFile) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'sync-server.mjs')], {
      cwd: ROOT,
      env: { ...process.env, SYNC_HOST: '127.0.0.1', SYNC_PORT: '0', SYNC_DATA_FILE: dataFile, SYNC_RATE_MAX: '5000' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let errBuf = '';
    proc.stderr.on('data', d => { errBuf += d.toString(); });
    proc.stdout.on('data', (d) => {
      const m = d.toString().match(/listening on http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) resolve({ proc, port: Number(m[1]) });
    });
    proc.once('exit', code => reject(new Error(`sync server exited early code=${code} err=${errBuf}`)));
    setTimeout(() => reject(new Error('sync server start timeout ' + errBuf)), 10000).unref();
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-selfhost-e2e-'));
const dataFile = path.join(tmp, 'study_state.json');
let syncChild = null;
let staticSrv = null;
let browser = null;

async function waitSynced(page) {
  await page.waitForFunction(() => {
    const t = (document.querySelector('#sideSync')?.textContent || '') + (document.querySelector('#meSyncStatus')?.textContent || '');
    return t.includes('已同步') || t.includes('已合并同步');
  }, null, { timeout: 15000 });
}

try {
  syncChild = await startSyncProcess(dataFile);
  const { server, port } = await startStaticProxy(syncChild.port);
  staticSrv = server;
  const base = `http://127.0.0.1:${port}`;

  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });

  const ctxA = await browser.newContext({ serviceWorkers: 'block' });
  const pageA = await ctxA.newPage();
  const errsA = [];
  pageA.on('pageerror', e => errsA.push(String(e)));

  await pageA.goto(`${base}/#/me`, { waitUntil: 'networkidle' });
  await pageA.waitForSelector('#myCode');
  const code = (await pageA.locator('#myCode').innerText()).replace(/[^A-Za-z0-9]/g, '');
  if (!/^[A-Z0-9]{12}$/.test(code)) throw new Error('unexpected sync code: ' + code);

  // 本机预置数据并上传到自托管服务器（模拟设备 A）
  await pageA.fill('#reP1', '49');
  await pageA.fill('#reP2', '51');
  await pageA.click('[data-save-realexam]');
  await pageA.waitForSelector('#meSyncStatus');
  await pageA.click('[data-sync-now]');
  await waitSynced(pageA);

  // 设备 B：全新浏览器上下文，用自己的新码打开 → 输入设备 A 的同步码连接合并
  const ctxB = await browser.newContext({ serviceWorkers: 'block' });
  const pageB = await ctxB.newPage();
  const errsB = [];
  pageB.on('pageerror', e => errsB.push(String(e)));
  await pageB.goto(`${base}/#/me`, { waitUntil: 'networkidle' });
  await pageB.waitForSelector('#connectInput');
  await pageB.fill('#connectInput', code);
  await pageB.click('[data-connect]');
  await pageB.waitForSelector('.overlay [data-ok]');
  await pageB.click('.overlay [data-ok]');
  await pageB.waitForFunction(() => document.querySelector('#reP1')?.value === '49' && document.querySelector('#reP2')?.value === '51', null, { timeout: 15000 });

  // 反向：设备 B 修改考期为非默认日期 → 同步上传 → 设备 A 拉取后考期确实变化
  await pageB.fill('#examDateInput', '2027-06-18T09:30');
  await pageB.click('[data-save-examdate]');
  await pageB.click('[data-sync-now]');
  await waitSynced(pageB);

  await pageA.click('[data-pull-now]');
  await pageA.waitForFunction(() => (document.querySelector('#examDateInput')?.value || '').startsWith('2027-06-18'), null, { timeout: 15000 });

  if (errsA.length || errsB.length) throw new Error('pageerror: ' + [...errsA, ...errsB].join('; '));

  const onDisk = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const row = onDisk.rows[code];
  if (!row || row.rev < 2 || row.state.realExam?.p1 !== 49) throw new Error('server file persistence mismatch: ' + JSON.stringify(row)?.slice(0, 200));

  console.log(`SELFHOST SYNC E2E PASS: two isolated devices synced bidirectionally via self-host server; code=${code}, serverRev=${row.rev}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (staticSrv) await new Promise(r => staticSrv.close(r)).catch(() => {});
  if (syncChild) {
    syncChild.proc.kill('SIGTERM');
    await new Promise(r => { syncChild.proc.once('exit', r); setTimeout(r, 2000); });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
