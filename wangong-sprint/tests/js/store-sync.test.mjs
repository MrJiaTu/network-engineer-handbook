import test from 'node:test';
import assert from 'node:assert/strict';

class MemStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(String(k), String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

function installEnv() {
  const ls = new MemStorage();
  globalThis.localStorage = ls;
  if (typeof globalThis.navigator === 'undefined') globalThis.navigator = { onLine: true };
  return ls;
}

const storeMod = await import('../../src/js/store.js');
const {
  S, SYNC, loadLocal, pushCloud, pullCloud, bookmarkWrong, clearWrong,
} = storeMod;

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}

test('loadLocal 迁移 v1 保留闭卷过关与本机标识；pushCloud 使用持久化的 cloudRev 而非 0', async () => {
  const ls = installEnv();
  ls.setItem('wg-sprint-state-v1', JSON.stringify({
    code: 'ABCD1234', deviceId: 'LOCAL-DEV',
    cases: { 'cfg-vlan': { passed: 5, total: 5, closed: true, ts: 1000 } },
    settings: { rescueMode: false, rate: 1, autoplay: false, periodicSync: true },
  }));
  ls.setItem('wg-sprint-cloudrev-v1', JSON.stringify({ ABCD1234: 7 }));

  let savedBody = null;
  globalThis.fetch = async (url, init) => {
    savedBody = JSON.parse(init.body);
    return jsonRes({ ok: true, rev: 8, updatedAt: new Date().toISOString() });
  };

  loadLocal();
  S.state.autoSync = false;
  assert.equal(S.state.v, 2);
  assert.equal(S.state.cases['cfg-vlan'].closed, true);
  assert.equal(S.state.deviceId, 'LOCAL-DEV');

  const ok = await pushCloud({ silent: true });
  assert.equal(ok, true);
  assert.equal(savedBody.rev, 7, '重载页面后首次推送必须用 localStorage 里的 rev 7 而不是 0');
  assert.equal(JSON.parse(ls.getItem('wg-sprint-cloudrev-v1')).ABCD1234, 8);
});

test('pullCloud 用 POST body 传 code（URL 不含 code），合并后保留本机 deviceId 与当前同步码', async () => {
  installEnv();
  const stateWithCloud = {
    v: 2, code: 'ABCD1234', deviceId: 'OTHER-DEV', attempts: [
      { id: 'cloud-e1', t: 1000, q: 'q-cloud', ok: true, p: 'P1' },
    ],
  };
  let seenUrl = '', seenInit = null;
  globalThis.fetch = async (url, init) => {
    if (url.includes('action=save')) {
      return jsonRes({ ok: true, rev: 4, updatedAt: '2026-12-23T00:01:00Z' });
    }
    seenUrl = url; seenInit = init;
    return jsonRes({ ok: true, exists: true, rev: 3, state: stateWithCloud, updatedAt: '2026-12-23T00:00:00Z' });
  };

  loadLocal();
  S.state.code = 'ABCD1234';
  S.state.deviceId = 'LOCAL-DEV';
  S.state.autoSync = false;

  const ok = await pullCloud({ silent: true });
  assert.equal(ok, true);
  assert.equal(seenInit.method, 'POST');
  assert.equal(new URL(seenUrl, 'http://localhost').searchParams.get('code'), null);
  assert.equal(JSON.parse(seenInit.body).code, 'ABCD1234');
  assert.equal(S.state.deviceId, 'LOCAL-DEV');
  assert.equal(S.state.code, 'ABCD1234');
  assert.ok(S.state.attempts.some(a => a.id === 'cloud-e1'));
});

test('并发 pushCloud 串行执行，不会同时发出两个同 rev 请求', async () => {
  installEnv();
  loadLocal();
  S.state.autoSync = false;
  S.state.code = 'ABCD1234';
  let active = 0, maxActive = 0, calls = 0;
  globalThis.fetch = async () => {
    active++; calls++;
    maxActive = Math.max(maxActive, active);
    await new Promise(r => setTimeout(r, 25));
    active--;
    return jsonRes({ ok: true, rev: calls, updatedAt: new Date().toISOString() });
  };
  await Promise.all([pushCloud({ silent: true }), pushCloud({ silent: true }), pushCloud({ silent: true })]);
  assert.equal(calls, 3);
  assert.equal(maxActive, 1);
});

test('超大 state 在本地拦截不发请求并进入错误提示', async () => {
  installEnv();
  loadLocal();
  S.state.autoSync = false;
  S.state.code = 'ABCD1234';
  S.state.bigPad = 'x'.repeat(450000);
  let called = 0;
  globalThis.fetch = async () => { called++; return jsonRes({ ok: true }); };
  const ok = await pushCloud({ silent: true });
  assert.equal(ok, false);
  assert.equal(called, 0);
  assert.equal(SYNC.status, 'err');
  delete S.state.bigPad;
});

test('bookmarkWrong 只加书签不伪造答题；clearWrong 通过墓碑删除', async () => {
  installEnv();
  loadLocal();
  S.state.autoSync = false;
  const before = S.state.attempts.length;
  bookmarkWrong('q-bm');
  assert.equal(S.state.attempts.length, before);
  assert.ok(S.state.wrong['q-bm']);
  clearWrong('q-bm');
  assert.equal(S.state.wrong['q-bm'], undefined);
});
