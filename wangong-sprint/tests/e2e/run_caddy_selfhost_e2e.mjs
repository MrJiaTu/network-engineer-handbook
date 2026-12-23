// 真实 Caddy 进程 + 真实自托管同步后端 + 真 Chrome 端到端验证（公开版 + Basic Auth 版）
// 可选集成测试：默认找环境变量 CADDY_BIN 或 work/caddy/caddy.exe，找不到则安全跳过（不报错）。
import { createRequire } from 'node:module';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');
const require = createRequire(import.meta.url);
const defaultPw = path.join(ROOT, 'work', 'pw', 'node_modules', 'playwright-core');
const pwPath = process.env.PLAYWRIGHT_CORE_PATH || (fs.existsSync(defaultPw) ? defaultPw : 'playwright-core');
const { chromium } = require(pwPath);

function findCaddy() {
  const candidates = [process.env.CADDY_BIN, path.join(ROOT, 'work', 'caddy', process.platform === 'win32' ? 'caddy.exe' : 'caddy')].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}

const CADDY_BIN = findCaddy();
if (!CADDY_BIN) {
  console.log('SKIP caddy integration E2E: CADDY_BIN not found (set CADDY_BIN to run).');
  process.exit(0);
}

function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
}

function startSyncServer(dataFile) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'sync-server.mjs')], {
      cwd: ROOT,
      env: { ...process.env, SYNC_HOST: '127.0.0.1', SYNC_PORT: '0', SYNC_DATA_FILE: dataFile, SYNC_RATE_MAX: '5000' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stdout.on('data', (d) => {
      const m = d.toString().match(/listening on http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) resolve({ proc, port: Number(m[1]) });
    });
    proc.once('exit', code => reject(new Error('sync exited ' + code)));
    setTimeout(() => reject(new Error('sync start timeout')), 8000).unref();
  });
}

function stopChild(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.exitCode !== null) return resolve();
    const t = setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} resolve(); }, 4000);
    proc.once('exit', () => { clearTimeout(t); resolve(); });
    try { proc.kill('SIGTERM'); } catch { resolve(); }
  });
}

function pyHashPassword(pw) {
  const py = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
  const r = spawnSync(py, ['-c', `import bcrypt,sys;print(bcrypt.hashpw(sys.argv[1].encode(), bcrypt.gensalt(rounds=12)).decode())`, pw], { encoding: 'utf-8' });
  if (r.status !== 0) throw new Error('bcrypt hash failed: ' + r.stderr);
  return r.stdout.trim();
}

function makeCaddyInstance({ workDir, httpPort, rootDir, syncPort, basicAuth }) {
  const tmpl = fs.readFileSync(path.join(ROOT, 'deploy', 'caddy-block.caddy'), 'utf8');
  let block = tmpl
    .replaceAll('__DOMAIN__', `http://127.0.0.1:${httpPort}`)
    .replaceAll('__ROOT__', rootDir.replace(/\\/g, '/'))
    .replaceAll('__SYNC_UPSTREAM__', `127.0.0.1:${syncPort}`);
  if (basicAuth) {
    const hash = pyHashPassword(basicAuth.password);
    block = block.replace('__BASIC_AUTH__', `\tbasic_auth {\n\t\t${basicAuth.username} ${hash}\n\t}\n\n`);
  } else {
    block = block.replace('__BASIC_AUTH__', '');
  }
  // 顶层加入本地测试存储隔离与 admin 端口偏移，避免占用默认 2019
  const adminPort = freePortSyncPlaceholder();
  const caddyfile = `{\n\tadmin 127.0.0.1:${adminPort}\n\tstorage file_system {\n\t\troot ${workDir.replace(/\\/g, '/')}/storage\n\t}\n}\n\n${block}`;
  fs.mkdirSync(workDir, { recursive: true });
  const file = path.join(workDir, 'Caddyfile');
  fs.writeFileSync(file, caddyfile, 'utf8');
  const env = { ...process.env, XDG_DATA_HOME: path.join(workDir, 'xdg'), XDG_CONFIG_HOME: path.join(workDir, 'xdg-cfg') };
  const v = spawnSync(CADDY_BIN, ['validate', '--config', file, '--adapter', 'caddyfile'], { env, encoding: 'utf-8' });
  if (v.status !== 0) throw new Error('caddy validate failed:\n' + v.stdout + '\n' + v.stderr);
  const proc = spawn(CADDY_BIN, ['run', '--config', file, '--adapter', 'caddyfile'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  return { proc, env, file, workDir, adminPort };
}

let _portPlaceholder = 40000 + Math.floor(Math.random() * 20000);
function freePortSyncPlaceholder() { return ++_portPlaceholder; }

async function waitHttp(url, headers = {}, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url, { headers });
      if (r.status > 0) return r;
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('timeout waiting for ' + url);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-caddy-e2e-'));
let sync = null;
const caddies = [];
let browser = null;

try {
  // 准备 current/dist 目录结构（junction 免管理员权限）
  const relRoot = path.join(tmp, 'srv');
  fs.mkdirSync(path.join(relRoot, 'current'), { recursive: true });
  fs.symlinkSync(DIST, path.join(relRoot, 'current', 'dist'), 'junction');

  sync = await startSyncServer(path.join(tmp, 'sync_state.json'));

  // 1) 公开模式：Caddy 静态 + /functions 反代 + SPA fallback + 音频 Range + 真浏览器 SW
  const p1 = await freePort();
  const c1 = makeCaddyInstance({ workDir: path.join(tmp, 'c1'), httpPort: p1, rootDir: relRoot, syncPort: sync.port, basicAuth: null });
  caddies.push(c1);
  const base1 = `http://127.0.0.1:${p1}`;
  await waitHttp(`${base1}/`);

  const rHtml = await fetch(`${base1}/`);
  const htmlTxt = await rHtml.text();
  if (rHtml.status !== 200 || !htmlTxt.includes('网工冲刺台')) throw new Error('index not served: ' + rHtml.status);
  if (rHtml.headers.get('x-content-type-options') !== 'nosniff') throw new Error('missing nosniff header');

  const rJs = await fetch(`${base1}/js/pages/home.js`);
  if (!(rJs.headers.get('content-type') || '').includes('javascript')) throw new Error('bad js content-type: ' + rJs.headers.get('content-type'));

  const rDeep = await fetch(`${base1}/not/a/file`);
  if (rDeep.status !== 200 || !(await rDeep.text()).includes('网工冲刺台')) throw new Error('SPA fallback failed');

  const rAudio = await fetch(`${base1}/audio/b01.mp3`, { headers: { Range: 'bytes=0-1023' } });
  if (rAudio.status !== 206 || (await rAudio.arrayBuffer()).byteLength !== 1024) throw new Error('audio range failed: ' + rAudio.status);

  const rHealth = await fetch(`${base1}/functions/v1/app?action=health`);
  const jHealth = await rHealth.json();
  if (rHealth.status !== 200 || jHealth.ok !== true) throw new Error('caddy proxy health failed: ' + rHealth.status + JSON.stringify(jHealth));

  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx1 = await browser.newContext({ serviceWorkers: 'allow' });
  const pg1 = await ctx1.newPage();
  const errs1 = [];
  pg1.on('pageerror', e => errs1.push(String(e)));
  await pg1.goto(`${base1}/`, { waitUntil: 'networkidle', timeout: 45000 });
  await pg1.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  const fnInPg = await pg1.evaluate(async () => {
    const r = await fetch('/functions/v1/app?action=health');
    return { s: r.status, j: await r.json() };
  });
  if (fnInPg.s !== 200 || fnInPg.j.ok !== true) throw new Error('browser fetch health failed: ' + JSON.stringify(fnInPg));
  if (errs1.length) throw new Error('pageerrors in caddy public: ' + errs1.join('; '));
  console.log('PASS Caddy 公开模式：静态/JS MIME/SPA 回退/音频 206 Range/反向代理同步/真浏览器 SW 全部正常');

  // 2) Basic Auth 模式：未认证 401，带认证页面与 /functions 均 200，浏览器 httpCredentials 自动带凭证
  const p2 = await freePort();
  const auth = { username: 'lyl', password: 'TestOnlyPass-987' };
  const c2 = makeCaddyInstance({ workDir: path.join(tmp, 'c2'), httpPort: p2, rootDir: relRoot, syncPort: sync.port, basicAuth: auth });
  caddies.push(c2);
  const base2 = `http://127.0.0.1:${p2}`;
  await waitHttp(`${base2}/`, {}, 20000).catch(() => {}); // 无认证返回 401 也是端口就绪

  const unauth = await fetch(`${base2}/functions/v1/app?action=health`);
  if (unauth.status !== 401) throw new Error('expected 401 without auth, got ' + unauth.status);
  const tok = Buffer.from(`${auth.username}:${auth.password}`).toString('base64');
  const authHealth = await fetch(`${base2}/functions/v1/app?action=health`, { headers: { Authorization: `Basic ${tok}` } });
  if (authHealth.status !== 200 || (await authHealth.json()).ok !== true) throw new Error('basic auth proxy health failed: ' + authHealth.status);

  const ctx2 = await browser.newContext({ serviceWorkers: 'allow', httpCredentials: auth });
  const pg2 = await ctx2.newPage();
  const errs2 = [];
  pg2.on('pageerror', e => errs2.push(String(e)));
  await pg2.goto(`${base2}/`, { waitUntil: 'networkidle', timeout: 45000 });
  await pg2.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  const fnAuthInPg = await pg2.evaluate(async () => {
    const r = await fetch('/functions/v1/app?action=health');
    return { s: r.status, j: await r.json() };
  });
  if (fnAuthInPg.s !== 200 || fnAuthInPg.j.ok !== true) throw new Error('browser authed fetch health failed: ' + JSON.stringify(fnAuthInPg));
  if (errs2.length) throw new Error('pageerrors in caddy auth: ' + errs2.join('; '));
  console.log('PASS Caddy Basic Auth 模式：未认证 401、认证后静态与 /functions 均 200、浏览器同源 fetch 自动携带认证通过');

  console.log('CADDY SELFHOST E2E ALL PASS');
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const c of caddies) await stopChild(c.proc);
  if (sync) await stopChild(sync.proc);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
