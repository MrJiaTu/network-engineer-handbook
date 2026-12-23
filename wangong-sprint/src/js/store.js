// 学习状态、SM-2 派生、跨设备同步：纯逻辑在 core/state-logic.js，本文件负责浏览器 IO 与网络串行化。
import { DB } from './data.js';
import {
  defaultState, normalizeState, mergeStates, applyAttempt, clearWrongEntry,
  bookmarkWrongEntry, applyCaseAttempt, setPlanCheck, upsertRealExam,
  recomputeDerived, effectiveExamTs, shouldUseRescue,
} from './core/state-logic.js';

export { mergeStates, effectiveExamTs, shouldUseRescue };

const KEY = 'wg-sprint-state-v1';
const REV_KEY = 'wg-sprint-cloudrev-v1';
const MAX_PUSH_CHARS = 440000;
const listeners = new Set();
export const SYNC = { status: 'local', text: '本地模式', rev: 0, lastSync: 0, lastError: '' };

function now() { return Date.now(); }
function uid(n = 12) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const arr = new Uint8Array(n);
  (globalThis.crypto || {}).getRandomValues?.(arr);
  for (let i = 0; i < n; i++) s += chars[(arr[i] ?? Math.floor(Math.random() * 256)) % chars.length];
  return s;
}
function ls() {
  try { return globalThis.localStorage || null; } catch { return null; }
}
function isOnline() {
  return globalThis.navigator?.onLine !== false;
}

export const S = { state: defaultState(uid(12), uid(8)), loaded: false, cloudReady: false, cloudRev: 0 };

function readRevMap() {
  try { return JSON.parse(ls()?.getItem(REV_KEY) || '{}') || {}; } catch { return {}; }
}
function writeRevMap(m) {
  try { ls()?.setItem(REV_KEY, JSON.stringify(m)); } catch {}
}
function getCloudRev(code) {
  return Number(readRevMap()[code]) || 0;
}
function setCloudRev(code, rev) {
  const m = readRevMap();
  m[code] = Number(rev) || 0;
  writeRevMap(m);
  if (S.state.code === code) S.cloudRev = Number(rev) || 0;
}

export function loadLocal() {
  try {
    const raw = ls()?.getItem(KEY);
    if (raw) S.state = normalizeState(JSON.parse(raw), S.state.code);
    else S.state = normalizeState(S.state, S.state.code);
  } catch (e) {
    console.warn('state load failed', e);
    S.state = normalizeState(S.state, S.state.code);
  }
  if (!S.state.code) S.state.code = uid(12);
  if (!S.state.deviceId) S.state.deviceId = uid(8);
  S.cloudRev = getCloudRev(S.state.code);
  S.loaded = true;
  persistLocal();
}

export function persistLocal() {
  try { ls()?.setItem(KEY, JSON.stringify(S.state)); } catch (e) { console.warn('state save failed', e); }
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(detail = {}) {
  for (const fn of listeners) { try { fn(S.state, detail); } catch (e) { console.warn(e); } }
}

export function mutate(fn, { sync = true } = {}) {
  const r = fn(S.state);
  recomputeDerived(S.state);
  S.state.updatedAt = now();
  persistLocal();
  emit({ type: 'mutate' });
  if (sync) scheduleSync();
  return r;
}

let syncTimer = null;
export function scheduleSync() {
  if (!S.state.autoSync || !S.state.code) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { pushCloud({ silent: true }); }, 2200);
}

/* ---------- 清单 ---------- */
export function getStatus(pid) { return S.state.checklist[pid] || 'unknown'; }
export function setStatus(pid, status) {
  mutate(st => { st.checklist[pid] = status; st.checklistMeta[pid] = now(); });
  emit({ type: 'status', pid });
}
export function statusCounts() {
  let mastered = 0, fuzzy = 0, unknown = 0;
  for (const p of DB.points || []) {
    const s = getStatus(p.id);
    if (s === 'mastered') mastered++;
    else if (s === 'fuzzy') fuzzy++;
    else unknown++;
  }
  return { mastered, fuzzy, unknown, total: (DB.points || []).length };
}

/* ---------- 答题 / SM-2（流水事件驱动，多设备可重放收敛） ---------- */
export function recordAttempt(q, chosen) {
  const t = now();
  const ok = chosen === q.answer;
  mutate(st => applyAttempt(st, { qid: q.id, ok, point: q.point, answer: chosen, t, id: `${t}-${q.id}-${uid(5)}` }));
  return ok;
}

export function recordExamAttempts(entries = []) {
  const valid = (entries || []).filter(e => e && e.q && e.q.id);
  if (!valid.length) return;
  const t0 = now();
  mutate(st => {
    valid.forEach(({ q, ok }, i) => {
      st.attempts.push({ id: `${t0}-${q.id}-${i}-${uid(4)}`, t: t0 + i, q: q.id, ok: !!ok, p: q.point || '' });
    });
  });
}

export function clearWrong(qid) {
  mutate(st => clearWrongEntry(st, qid, now()));
}

export function bookmarkWrong(qid) {
  const point = DB.qMap?.[qid]?.point || '';
  mutate(st => bookmarkWrongEntry(st, qid, now(), point));
}

export function wrongList() {
  return Object.entries(S.state.wrong || {})
    .map(([qid, v]) => ({ q: DB.qMap[qid], ...v }))
    .filter(x => x.q && x.q.kind === 'mcq')
    .sort((a, b) => (b.last || 0) - (a.last || 0));
}

export function dueQuestions(limit = 30) {
  const t = now();
  return Object.entries(S.state.qstate || {})
    .filter(([qid, v]) => v.due && v.due <= t && DB.qMap[qid]?.kind === 'mcq')
    .sort((a, b) => a[1].due - b[1].due)
    .map(([qid]) => DB.qMap[qid])
    .filter(Boolean)
    .slice(0, limit);
}

export function stats() {
  const entries = Object.entries(S.state.qstate || {}).filter(([qid]) => DB.qMap[qid]?.kind === 'mcq');
  const attempted = entries.length;
  const seen = entries.reduce((a, [, v]) => a + (v.seen || 0), 0);
  const right = entries.reduce((a, [, v]) => a + (v.right || 0), 0);
  const counts = statusCounts();
  return {
    attempted, seen, right,
    accuracy: seen ? right / seen : 0,
    mastered: counts.mastered, fuzzy: counts.fuzzy,
    wrong: Object.keys(S.state.wrong || {}).filter(qid => DB.qMap[qid]?.kind === 'mcq').length,
    due: dueQuestions(9999).length,
    totalPoints: (DB.points || []).length,
  };
}

/* ---------- 计划 / 案例 / 诊断 / 考后复盘 ---------- */
export function togglePlan(key) {
  mutate(st => setPlanCheck(st, key, !st.planChecks?.[key], now()));
}
export function isPlanDone(key) { return !!S.state.planChecks?.[key]; }

export function saveCaseResult(id, passed, total, extra = {}) {
  mutate(st => applyCaseAttempt(st, { id, passed, total, closed: !!extra.closed, ts: extra.ts || now() }));
}

export function saveDiag(result) {
  mutate(st => { st.diagHistory = [result, ...(st.diagHistory || []).filter(d => d.id !== result.id)]; });
}
export function saveConfigDiag(result) {
  mutate(st => { st.configDiag = result; });
}
export function saveRealExam(entry) {
  return mutate(st => upsertRealExam(st, entry));
}

export function setSetting(key, value) {
  mutate(st => { st.settings[key] = value; st.settingsMeta[key] = now(); });
}

/* ---------- 同步（串行队列 + 持久化 rev + POST load） ---------- */
function setSync(status, text, extra = {}) {
  SYNC.status = status; SYNC.text = text;
  Object.assign(SYNC, extra);
  emit({ type: 'sync' });
}

async function api(action, body, params = {}) {
  const qs = new URLSearchParams({ action, ...params });
  const url = `/functions/v1/app?${qs.toString()}`;
  const init = { method: body ? 'POST' : 'GET', credentials: 'same-origin' };
  if (body) {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data.error || `http_${res.status}`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

let pushChain = Promise.resolve();
export function pushCloud(opts = {}) {
  const run = pushChain.then(() => _doPush(opts), () => _doPush(opts));
  pushChain = run.catch(() => {});
  return run;
}

async function _doPush({ silent = false } = {}) {
  if (!S.state.code) return false;
  if (!isOnline()) { setSync('err', '离线'); return false; }
  const code = S.state.code;
  if (JSON.stringify(S.state).length > MAX_PUSH_CHARS) {
    setSync('err', '本地数据过大，请先导出备份 JSON');
    return false;
  }
  if (!silent) setSync('busy', '同步中');
  const rev = getCloudRev(code);

  try {
    const res = await api('save', { code, state: S.state, rev });
    setCloudRev(code, res.rev);
    S.cloudReady = true;
    S.state.lastSync = now();
    persistLocal();
    setSync('ok', '已同步', { rev: res.rev, lastSync: now(), lastError: '' });
    return true;
  } catch (e) {
    if (e.status === 409 && e.data?.current) {
      const localDev = S.state.deviceId;
      S.state = mergeStates(S.state, e.data.current.state || {});
      S.state.code = code;
      S.state.deviceId = localDev;
      setCloudRev(code, e.data.current.rev);
      persistLocal();
      emit({ type: 'merge' });
      try {
        const res2 = await api('save', { code, state: S.state, rev: e.data.current.rev });
        setCloudRev(code, res2.rev);
        S.cloudReady = true;
        S.state.lastSync = now();
        persistLocal();
        setSync('ok', '已合并同步', { rev: res2.rev, lastSync: now(), lastError: '' });
        return true;
      } catch (e2) {
        setSync('err', '同步冲突', { lastError: e2.message });
        return false;
      }
    }
    if ([404, 405, 501].includes(e.status)) { setSync('local', '本地模式'); return false; }
    setSync('err', e.status === 401 ? '需登录站点' : '同步失败', { lastError: e.message || '' });
    return false;
  }
}

let pullChain = Promise.resolve();
export function pullCloud(opts = {}) {
  const run = pullChain.then(() => _doPull(opts), () => _doPull(opts));
  pullChain = run.catch(() => {});
  return run;
}

async function _doPull({ silent = true } = {}) {
  if (!S.state.code) return false;
  if (!isOnline()) { setSync('err', '离线'); return false; }
  const code = S.state.code;
  if (!silent) setSync('busy', '拉取中');
  try {
    const res = await api('load', { code });
    setCloudRev(code, res.rev || 0);
    S.cloudReady = true;
    if (!res.exists || !res.state) {
      setSync('ok', '云端待建立');
      return await pushCloud({ silent: true });
    }
    const localDev = S.state.deviceId;
    S.state = mergeStates(S.state, res.state);
    S.state.code = code;
    S.state.deviceId = localDev;
    persistLocal();
    emit({ type: 'merge' });
    setSync('ok', '已同步', { rev: res.rev, lastSync: now(), lastError: '' });
    if (JSON.stringify(S.state) !== JSON.stringify(res.state)) await pushCloud({ silent: true });
    return true;
  } catch (e) {
    if ([404, 405, 501].includes(e.status)) { setSync('local', '本地模式'); return false; }
    setSync('err', e.status === 401 ? '需登录站点' : '拉取失败', { lastError: e.message || '' });
    return false;
  }
}

export async function connectCode(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{8,16}$/.test(code)) throw new Error('同步码需为 8–16 位字母或数字');
  const oldCode = S.state.code || 'local';
  try { ls()?.setItem(`wg-backup-pre-connect-${oldCode}`, JSON.stringify({ savedAt: now(), state: S.state })); } catch {}
  S.state.code = code;
  S.cloudRev = getCloudRev(code);
  persistLocal();
  emit({ type: 'mutate' });
  const ok = await pullCloud({ silent: false });
  if (!ok) throw new Error(`连接同步码未完成（${SYNC.lastError || SYNC.text}），本地数据已保留未盲推`);
  return true;
}

export function setCode(code) {
  S.state.code = String(code || '');
  S.cloudRev = getCloudRev(S.state.code);
  mutate(() => {}, { sync: false });
}

export function exportState() { return JSON.stringify(S.state, null, 2); }

export function importState(raw) {
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('数据格式不对');
  const localDev = S.state.deviceId;
  S.state = normalizeState(parsed, S.state.code);
  S.state.deviceId = localDev;
  S.cloudRev = getCloudRev(S.state.code);
  persistLocal();
  emit({ type: 'import' });
  scheduleSync();
}

export function resetProgress({ keepCode = true } = {}) {
  const code = keepCode ? S.state.code : uid(12);
  S.state = defaultState(code, S.state.deviceId);
  S.cloudRev = getCloudRev(code);
  persistLocal();
  emit({ type: 'reset' });
  scheduleSync();
}

export function ensureCode() {
  if (!S.state.code) { S.state.code = uid(12); persistLocal(); }
  return S.state.code;
}

let periodicTimer = null;
let syncHooksBound = false;
export function startPeriodicSync() {
  if (periodicTimer) clearInterval(periodicTimer);
  const run = () => {
    if (S.state.settings.periodicSync === false) return;
    if (!S.state.code || !isOnline()) return;
    pushCloud({ silent: true }).catch(() => {});
  };
  periodicTimer = setInterval(run, 30 * 60 * 1000);
  if (!syncHooksBound && typeof document !== 'undefined' && typeof window !== 'undefined') {
    syncHooksBound = true;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') run(); });
    window.addEventListener('pagehide', run);
  }
}

export function initSync() {
  if (!isOnline()) return;
  pullCloud({ silent: true }).catch(() => {});
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { if (S.state.autoSync) pushCloud({ silent: true }); });
    window.addEventListener('offline', () => setSync('err', '离线'));
  }
}
