// 自托管同步服务：直接复用 functions/handler.mjs（与线上同步规则零漂移），
// 存储落到服务器本地 JSON 文件（原子写入 + fsync + rename），零 npm 依赖（Node >= 18）。
// 仅监听本机回环地址，由 Nginx 同源反代 /functions/v1/app 访问。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleStudy } from '../functions/handler.mjs';

const MAX_STREAM_BYTES = 454000;

function clone(v) {
  return v === null || v === undefined ? v : JSON.parse(JSON.stringify(v));
}

export function createFileStore(filePath) {
  const abs = path.resolve(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });

  let rows = Object.create(null);
  if (fs.existsSync(abs)) {
    const raw = fs.readFileSync(abs, 'utf8');
    const parsed = JSON.parse(raw); // 坏文件直接抛错拒绝启动，绝不覆盖原文件
    if (!parsed || typeof parsed !== 'object' || !parsed.rows || typeof parsed.rows !== 'object' || Array.isArray(parsed.rows)) {
      throw new Error(`数据文件结构非法，已拒绝启动: ${abs}`);
    }
    for (const [k, v] of Object.entries(parsed.rows)) rows[k] = clone(v);
  }

  function persist() {
    const payload = JSON.stringify({ version: 1, rows: Object.fromEntries(Object.entries(rows)) });
    const tmp = `${abs}.tmp-${process.pid}`;
    let fd;
    try {
      fd = fs.openSync(tmp, 'w', 0o600);
      fs.writeFileSync(fd, payload, 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(tmp, abs);
      if (process.platform !== 'win32') {
        try {
          const dfd = fs.openSync(path.dirname(abs), 'r');
          try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
        } catch {}
      }
    } catch (err) {
      if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
      try { fs.unlinkSync(tmp); } catch {}
      throw err;
    }
  }

  class Query {
    constructor() {
      this.filters = [];
      this.op = 'select';
      this.row = null;
      this.patch = null;
      this.cols = null;
    }
    select(cols) { if (cols) this.cols = String(cols).split(',').map(s => s.trim()); return this; }
    insert(row) { this.op = 'insert'; this.row = row; return this; }
    update(patch) { this.op = 'update'; this.patch = patch; return this; }
    eq(col, val) { this.filters.push([col, val]); return this; }
    _match(r) { return this.filters.every(([k, v]) => r[k] === v); }
    _project(r, cols) {
      if (!r) return null;
      if (!cols) return clone(r);
      const out = {};
      for (const c of cols) out[c] = clone(r[c]);
      return out;
    }
    async maybeSingle() {
      if (this.op === 'insert') return this._insert();
      const matched = Object.values(rows).filter(r => this._match(r));
      if (this.op === 'update') {
        if (!matched.length) return { data: null, error: null };
        for (const r of matched) Object.assign(r, clone(this.patch));
        persist();
        return { data: this._project(matched[0], this.cols || ['rev', 'updated_at']), error: null };
      }
      const r = matched[0];
      return { data: r ? this._project(r, this.cols) : null, error: null };
    }
    async single() { return this._insert(); }
    _insert() {
      const code = this.row.code;
      if (Object.prototype.hasOwnProperty.call(rows, code)) {
        return { data: null, error: { code: '23505', message: 'duplicate key' } };
      }
      rows[code] = clone(this.row);
      persist();
      return { data: this._project(rows[code], this.cols || ['rev', 'updated_at']), error: null };
    }
  }

  return {
    filePath: abs,
    from(table) {
      if (table !== 'study_state') throw new Error(`unknown table ${table}`);
      return new Query();
    },
  };
}

function sendJson(res, status, body, extraHeaders = {}) {
  const buf = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': buf.length,
    ...extraHeaders,
  });
  res.end(buf);
}

export function startSyncServer(opts = {}) {
  const host = opts.host || '127.0.0.1';
  const port = opts.port ?? Number(process.env.SYNC_PORT || 8787);
  const dataFile = opts.dataFile || process.env.SYNC_DATA_FILE || path.resolve('study_state.json');
  const rateLimit = opts.rateLimit || {
    windowMs: Number(process.env.SYNC_RATE_WINDOW_MS || 60000),
    max: Number(process.env.SYNC_RATE_MAX || 120),
  };
  const store = createFileStore(dataFile);
  const hits = new Map();

  function checkRate(req) {
    const nowMs = Date.now();
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = String(req.headers['x-real-ip'] || fwd || req.socket.remoteAddress || 'unknown');
    let arr = hits.get(ip) || [];
    arr = arr.filter(t => nowMs - t < rateLimit.windowMs);
    if (arr.length >= rateLimit.max) {
      hits.set(ip, arr);
      const retry = Math.max(1, Math.ceil((arr[0] + rateLimit.windowMs - nowMs) / 1000));
      return { ok: false, retry };
    }
    arr.push(nowMs);
    hits.set(ip, arr);
    return { ok: true };
  }

  const sweeper = setInterval(() => {
    const nowMs = Date.now();
    for (const [ip, arr] of hits) {
      const kept = arr.filter(t => nowMs - t < rateLimit.windowMs);
      if (kept.length) hits.set(ip, kept); else hits.delete(ip);
    }
  }, 60000);
  if (sweeper.unref) sweeper.unref();

  const server = http.createServer((req, res) => {
    (async () => {
      const rl = checkRate(req);
      if (!rl.ok) {
        sendJson(res, 429, { error: 'rate_limited' }, { 'retry-after': String(rl.retry) });
        return;
      }

      let parsedUrl;
      try { parsedUrl = new URL(req.url || '/', 'http://127.0.0.1'); }
      catch { sendJson(res, 400, { error: 'bad_url' }); return; }
      if (parsedUrl.pathname !== '/functions/v1/app') {
        sendJson(res, 404, { error: 'not_found' });
        return;
      }

      const chunks = [];
      let size = 0;
      let tooBig = false;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_STREAM_BYTES) { tooBig = true; break; }
        chunks.push(chunk);
      }
      if (tooBig) {
        sendJson(res, 413, { error: 'payload_too_large' }, { connection: 'close' });
        return;
      }

      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers[k.toLowerCase()] = v;
      }
      const method = req.method || 'GET';
      const body = method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks);
      const request = new Request(`http://127.0.0.1${req.url}`, { method, headers, body });
      const response = await handleStudy({ request, supabase: store });

      const outHeaders = { 'x-content-type-options': 'nosniff' };
      response.headers.forEach((val, key) => {
        const lk = key.toLowerCase();
        if (lk !== 'content-length' && lk !== 'set-cookie') outHeaders[lk] = val;
      });
      outHeaders['cache-control'] = 'no-store';
      const buf = Buffer.from(await response.arrayBuffer());
      outHeaders['content-length'] = String(buf.length);
      res.writeHead(response.status, outHeaders);
      res.end(buf);
    })().catch((err) => {
      console.error('[wangong-sync] request error:', err && err.message ? err.message : 'unknown');
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error' });
      else res.end();
    });
  });

  server.listen(port, host);

  return {
    server,
    store,
    close(cb) {
      clearInterval(sweeper);
      server.close(cb);
    },
  };
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (isMain) {
  const host = process.env.SYNC_HOST || '127.0.0.1';
  const port = Number(process.env.SYNC_PORT || 8787);
  const dataFile = process.env.SYNC_DATA_FILE || path.resolve('study_state.json');
  const inst = startSyncServer({ host, port, dataFile });
  inst.server.on('listening', () => {
    const boundPort = inst.server.address().port;
    console.log(`[wangong-sync] listening on http://${host}:${boundPort} (data file: ${path.resolve(dataFile)})`);
  });
  inst.server.on('error', (err) => {
    console.error('[wangong-sync] failed to start:', err.message);
    process.exit(1);
  });
  const shutdown = () => inst.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
