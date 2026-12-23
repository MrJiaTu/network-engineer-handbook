import test from 'node:test';
import assert from 'node:assert/strict';
import { handleStudy } from '../../functions/handler.mjs';

class Query {
  constructor(db) { this.db = db; this.op = 'select'; this.filters = []; this.row = null; this.patch = null; }
  select() { return this; }
  insert(row) { this.op = 'insert'; this.row = row; return this; }
  update(patch) { this.op = 'update'; this.patch = patch; return this; }
  eq(col, val) { this.filters.push([col, val]); return this; }
  _match(r) { return this.filters.every(([k, v]) => r[k] === v); }
  async maybeSingle() {
    if (this.op === 'insert') return this._insert();
    const rows = this.db.filter(r => this._match(r));
    if (this.op === 'update') {
      const r = rows[0];
      if (!r) return { data: null, error: null };
      Object.assign(r, this.patch);
      return { data: { rev: r.rev, updated_at: r.updated_at }, error: null };
    }
    const r = rows[0];
    return { data: r ? { code: r.code, state: r.state, rev: r.rev, updated_at: r.updated_at } : null, error: null };
  }
  async single() { return this._insert(); }
  _insert() {
    if (this.db.some(r => r.code === this.row.code)) return { data: null, error: { code: '23505' } };
    const r = { ...this.row, state: JSON.parse(JSON.stringify(this.row.state)) };
    this.db.push(r);
    return { data: { rev: r.rev, updated_at: r.updated_at }, error: null };
  }
}

function setup() {
  const db = [];
  const client = { from() { return new Query(db); } };
  return { db, client };
}

function req(action, { method = 'GET', code, body } = {}) {
  const qs = new URLSearchParams({ action });
  if (code !== undefined && method === 'GET') qs.set('code', code);
  return new Request(`http://x/functions/v1/app?${qs}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('load 支持 POST body 传 code（同步码不进 URL），并兼容旧 GET', async () => {
  const { client } = setup();
  const r1 = await handleStudy({ request: req('load', { method: 'POST', body: { code: 'ABCD1234' } }), supabase: client });
  assert.equal(r1.status, 200);
  assert.deepEqual(await r1.json(), { ok: true, exists: false, rev: 0, state: null });

  const r2 = await handleStudy({ request: req('load', { method: 'GET', code: 'ABCD1234' }), supabase: client });
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).exists, false);
});

test('乐观锁：rev0 插入、rev 匹配更新、旧 rev 冲突返回 409 current', async () => {
  const { client } = setup();
  const s1 = await handleStudy({ request: req('save', { method: 'POST', body: { code: 'ABCD1234', state: { n: 1 }, rev: 0 } }), supabase: client });
  assert.equal(s1.status, 200);
  assert.equal((await s1.json()).rev, 1);

  const s2 = await handleStudy({ request: req('save', { method: 'POST', body: { code: 'ABCD1234', state: { n: 2 }, rev: 1 } }), supabase: client });
  assert.equal((await s2.json()).rev, 2);

  const conflict = await handleStudy({ request: req('save', { method: 'POST', body: { code: 'ABCD1234', state: { n: 3 }, rev: 1 } }), supabase: client });
  assert.equal(conflict.status, 409);
  const cj = await conflict.json();
  assert.equal(cj.error, 'conflict');
  assert.equal(cj.current.rev, 2);
  assert.equal(cj.current.state.n, 2);
});

test('边界校验：非法 code、超大 state、方法错误', async () => {
  const { client } = setup();
  const badCode = await handleStudy({ request: req('load', { method: 'POST', body: { code: 'bad' } }), supabase: client });
  assert.equal(badCode.status, 400);

  const big = await handleStudy({ request: req('save', { method: 'POST', body: { code: 'ABCD1234', state: { x: 'a'.repeat(500000) }, rev: 0 } }), supabase: client });
  assert.equal(big.status, 413);

  const wrongMethod = await handleStudy({ request: req('save', { method: 'GET' }), supabase: client });
  assert.equal(wrongMethod.status, 405);
});
