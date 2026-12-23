// 学习进度同步：按同步码存取 JSON 状态，乐观锁 rev 防覆盖
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', ...headers },
});
const CODE_RE = /^[A-Z0-9]{8,16}$/;
const MAX_STATE = 450000;

function validState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return false;
  try {
    const s = JSON.stringify(state);
    return s.length > 0 && s.length <= MAX_STATE;
  } catch { return false; }
}
function stateSize(state) {
  try { return JSON.stringify(state)?.length ?? 0; } catch { return -1; }
}
async function readRow(supabase, code) {
  return await supabase.from('study_state')
    .select('code,state,rev,updated_at')
    .eq('code', code)
    .maybeSingle();
}

export async function handleStudy({ request, supabase }) {
  const url = new URL(request.url);
  const action = url.searchParams.get('action');
  if (action === 'health') {
    if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { allow: 'GET' });
    return json({ ok: true, service: 'study-state' });
  }
  if (action === 'load') {
    if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { allow: 'GET, POST' });
    let rawCode = url.searchParams.get('code') || '';
    if (request.method === 'POST') {
      if (Number(request.headers.get('content-length') || 0) > 4096) return json({ error: 'payload_too_large' }, 413);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
      rawCode = String(body?.code ?? rawCode);
    }
    const code = String(rawCode).toUpperCase();
    if (!CODE_RE.test(code)) return json({ error: 'invalid_code' }, 400);
    try {
      const { data, error } = await readRow(supabase, code);
      if (error) return json({ error: 'database_request_failed' }, 503);
      if (!data) return json({ ok: true, exists: false, rev: 0, state: null });
      return json({ ok: true, exists: true, rev: data.rev, state: data.state, updatedAt: data.updated_at });
    } catch {
      return json({ error: 'database_request_failed' }, 503);
    }
  }
  if (action === 'save') {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { allow: 'POST' });
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_STATE + 2000) return json({ error: 'payload_too_large' }, 413);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
    const code = String(body?.code || '').toUpperCase();
    const state = body?.state;
    const rev = Number(body?.rev ?? 0);
    if (!CODE_RE.test(code)) return json({ error: 'invalid_code' }, 400);
    const sz = stateSize(state);
    if (sz > MAX_STATE) return json({ error: 'payload_too_large' }, 413);
    if (sz <= 0 || !validState(state)) return json({ error: 'invalid_state' }, 400);
    if (!Number.isSafeInteger(rev) || rev < 0 || rev > 1000000000) return json({ error: 'invalid_rev' }, 400);
    const updatedAt = new Date().toISOString();
    try {
      if (rev === 0) {
        const ins = await supabase.from('study_state').insert({ code, state, rev: 1, updated_at: updatedAt }).select('rev,updated_at').single();
        if (!ins.error) return json({ ok: true, rev: ins.data.rev, updatedAt: ins.data.updated_at });
        if (ins.error.code === '23505') {
          const cur = await readRow(supabase, code);
          if (cur.error) return json({ error: 'database_request_failed' }, 503);
          if (cur.data) return json({ error: 'conflict', message: 'code already exists', current: { rev: cur.data.rev, state: cur.data.state, updatedAt: cur.data.updated_at } }, 409);
        }
        return json({ error: 'database_request_failed' }, 503);
      }
      const upd = await supabase.from('study_state')
        .update({ state, rev: rev + 1, updated_at: updatedAt })
        .eq('code', code).eq('rev', rev)
        .select('rev,updated_at').maybeSingle();
      if (upd.error) return json({ error: 'database_request_failed' }, 503);
      if (!upd.data) {
        const cur = await readRow(supabase, code);
        if (cur.error) return json({ error: 'database_request_failed' }, 503);
        if (!cur.data) return json({ error: 'not_found' }, 404);
        return json({ error: 'conflict', message: 'rev mismatch', current: { rev: cur.data.rev, state: cur.data.state, updatedAt: cur.data.updated_at } }, 409);
      }
      return json({ ok: true, rev: upd.data.rev, updatedAt: upd.data.updated_at });
    } catch {
      return json({ error: 'database_request_failed' }, 503);
    }
  }
  return json({ error: 'not_found' }, 404);
}
