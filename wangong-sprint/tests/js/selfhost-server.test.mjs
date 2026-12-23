import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startSyncServer, createFileStore } from '../../server/sync-server.mjs';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wg-sync-test-'));
}

async function withServer(opts, fn) {
  const dir = opts.dataFile ? null : tmpDir();
  const inst = startSyncServer({
    host: '127.0.0.1',
    port: 0,
    dataFile: opts.dataFile || path.join(dir, 'study_state.json'),
    rateLimit: opts.rateLimit || { windowMs: 60000, max: 1000 },
  });
  await new Promise((res, rej) => {
    inst.server.once('listening', res);
    inst.server.once('error', rej);
  });
  const port = inst.server.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base, inst);
  } finally {
    await new Promise((res) => inst.close(res));
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function jpost(base, action, body) {
  const r = await fetch(`${base}/functions/v1/app?action=${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json(), cc: r.headers.get('cache-control') };
}

async function jget(base, pathAndQuery) {
  const r = await fetch(`${base}/functions/v1/app${pathAndQuery}`);
  return { status: r.status, body: await r.json(), cc: r.headers.get('cache-control') };
}

test('自托管 HTTP 同步：health / POST load / 乐观锁 save / 409 冲突返回 current / 入参边界', async () => {
  await withServer({}, async (base) => {
    const h = await jget(base, '?action=health');
    assert.equal(h.status, 200);
    assert.deepEqual(h.body, { ok: true, service: 'study-state' });
    assert.equal(h.cc, 'no-store');

    const l0 = await jpost(base, 'load', { code: 'ABCD1234' });
    assert.equal(l0.status, 200);
    assert.deepEqual(l0.body, { ok: true, exists: false, rev: 0, state: null });

    const s1 = await jpost(base, 'save', { code: 'ABCD1234', state: { n: 1 }, rev: 0 });
    assert.equal(s1.status, 200);
    assert.equal(s1.body.rev, 1);
    assert.ok(s1.body.updatedAt);

    const l1 = await jget(base, '?action=load&code=abcd1234');
    assert.equal(l1.status, 200);
    assert.equal(l1.body.exists, true);
    assert.equal(l1.body.rev, 1);
    assert.equal(l1.body.state.n, 1);

    const dup0 = await jpost(base, 'save', { code: 'ABCD1234', state: { n: 9 }, rev: 0 });
    assert.equal(dup0.status, 409);
    assert.equal(dup0.body.error, 'conflict');
    assert.equal(dup0.body.current.rev, 1);
    assert.equal(dup0.body.current.state.n, 1);

    const stale = await jpost(base, 'save', { code: 'ABCD1234', state: { n: 3 }, rev: 99 });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.current.rev, 1);

    const s2 = await jpost(base, 'save', { code: 'ABCD1234', state: { n: 2 }, rev: 1 });
    assert.equal(s2.status, 200);
    assert.equal(s2.body.rev, 2);

    const notFound = await jpost(base, 'save', { code: 'ZZZZ9999', state: { n: 1 }, rev: 5 });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.error, 'not_found');

    assert.equal((await jpost(base, 'load', { code: 'bad' })).status, 400);
    assert.equal((await jpost(base, 'save', { code: 'ABCD1234', state: [1, 2], rev: 2 })).status, 400);
    assert.equal((await jpost(base, 'save', { code: 'ABCD1234', state: { big: 'x'.repeat(460000) }, rev: 2 })).status, 413);

    const put = await fetch(`${base}/functions/v1/app?action=load`, { method: 'PUT' });
    assert.equal(put.status, 405);
    assert.equal(put.headers.get('allow'), 'GET, POST');
  });
});

test('持久化与重启安全：关闭后新实例读取同一数据文件，rev 连续，无残留临时文件；坏文件拒绝启动且不覆盖', async () => {
  const dir = tmpDir();
  const file = path.join(dir, 'study_state.json');
  try {
    await withServer({ dataFile: file }, async (base) => {
      await jpost(base, 'save', { code: 'PERSIST01', state: { v: 42 }, rev: 0 });
    });
    assert.ok(fs.existsSync(file));
    assert.deepEqual(fs.readdirSync(dir), ['study_state.json']);

    await withServer({ dataFile: file }, async (base) => {
      const l = await jget(base, '?action=load&code=PERSIST01');
      assert.equal(l.body.exists, true);
      assert.equal(l.body.rev, 1);
      assert.equal(l.body.state.v, 42);
      const s = await jpost(base, 'save', { code: 'PERSIST01', state: { v: 43 }, rev: 1 });
      assert.equal(s.body.rev, 2);
    });

    const corrupt = '{broken-json';
    fs.writeFileSync(file, corrupt, 'utf8');
    assert.throws(() => createFileStore(file));
    assert.equal(fs.readFileSync(file, 'utf8'), corrupt);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('限流：窗口内超过阈值返回 429 与 Retry-After', async () => {
  await withServer({ rateLimit: { windowMs: 60000, max: 3 } }, async (base) => {
    for (let i = 0; i < 3; i++) {
      const r = await jget(base, '?action=health');
      assert.equal(r.status, 200);
    }
    const r4 = await fetch(`${base}/functions/v1/app?action=health`);
    assert.equal(r4.status, 429);
    assert.ok(Number(r4.headers.get('retry-after')) >= 1);
    const b = await r4.json();
    assert.equal(b.error, 'rate_limited');
  });
});

test('CLI 子进程模式：从环境变量读取端口与数据文件并响应请求（供 systemd 直接拉起）', async () => {
  const { spawn } = await import('node:child_process');
  const dir = tmpDir();
  const file = path.join(dir, 'study_state.json');
  // 先拿一个空闲端口
  const probe = startSyncServer({ host: '127.0.0.1', port: 0, dataFile: path.join(dir, 'probe.json') });
  const freePort = await new Promise((res) => probe.server.once('listening', () => res(probe.server.address().port)));
  await new Promise((res) => probe.close(res));

  const proc = spawn(process.execPath, ['server/sync-server.mjs'], {
    env: { ...process.env, SYNC_HOST: '127.0.0.1', SYNC_PORT: String(freePort), SYNC_DATA_FILE: file },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    let up = false;
    for (let i = 0; i < 50; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${freePort}/functions/v1/app?action=health`);
        if (r.ok) { up = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(up, 'CLI 服务未在 5 秒内就绪');
    const s = await jpost(`http://127.0.0.1:${freePort}`, 'save', { code: 'CLIMODE01', state: { ok: 1 }, rev: 0 });
    assert.equal(s.body.rev, 1);
  } finally {
    proc.kill('SIGTERM');
    await new Promise((res) => { proc.once('exit', res); setTimeout(res, 3000); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI 通过 current 目录软链接路径启动（systemd ExecStart 指向 current 的场景）也能进入监听', async () => {
  const { spawn } = await import('node:child_process');
  const dir = tmpDir();
  const relServerDir = path.join(dir, 'releases', 'r1', 'server');
  const linkRoot = path.join(dir, 'current');
  fs.mkdirSync(relServerDir, { recursive: true });
  fs.copyFileSync(path.resolve('server', 'sync-server.mjs'), path.join(relServerDir, 'sync-server.mjs'));
  fs.mkdirSync(path.join(dir, 'releases', 'r1', 'functions'), { recursive: true });
  fs.copyFileSync(path.resolve('functions', 'handler.mjs'), path.join(dir, 'releases', 'r1', 'functions', 'handler.mjs'));
  fs.symlinkSync(path.join(dir, 'releases', 'r1'), linkRoot, process.platform === 'win32' ? 'junction' : 'dir');

  const probe = startSyncServer({ host: '127.0.0.1', port: 0, dataFile: path.join(dir, 'probe.json') });
  const freePort = await new Promise((res) => probe.server.once('listening', () => res(probe.server.address().port)));
  await new Promise((res) => probe.close(res));

  const viaLink = path.join(linkRoot, 'server', 'sync-server.mjs');
  const proc = spawn(process.execPath, [viaLink], {
    env: { ...process.env, SYNC_HOST: '127.0.0.1', SYNC_PORT: String(freePort), SYNC_DATA_FILE: path.join(dir, 'study_state.json') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  let err = '';
  proc.stdout.on('data', d => { out += d.toString(); });
  proc.stderr.on('data', d => { err += d.toString(); });
  try {
    let up = false;
    for (let i = 0; i < 30; i++) {
      if (proc.exitCode !== null) break;
      if (out.includes('listening on')) { up = true; break; }
      await new Promise(r => setTimeout(r, 100));
    }
    assert.ok(up, `软链接启动未进入监听（提前退出 exitCode=${proc.exitCode}）stderr=${err} stdout=${out}`);
  } finally {
    try { proc.kill('SIGTERM'); } catch {}
    await new Promise(r => { if (proc.exitCode !== null) return r(); proc.once('exit', r); setTimeout(r, 2000); });
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
