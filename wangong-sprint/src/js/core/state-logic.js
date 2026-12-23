// 纯状态逻辑：v2 schema 迁移、CRDT 风格合并且事件重放派生 qstate/wrong/cases。
// 铁律：本文件所有函数禁止 Date.now() / Math.random()，合并满足交换律、结合律、幂等。
export const CAP_ATTEMPTS = 3000;
const CASE_ATTEMPT_CAP = 1000;
const DIAG_HISTORY_CAP = 8;
const EXAM_HISTORY_CAP = 20;
const DAY_MS = 86400000;

function clone(v) { return structuredClone(v); }

function canon(v) {
  const ser = (x) => {
    if (x === null || typeof x !== 'object') return JSON.stringify(x);
    if (Array.isArray(x)) return '[' + x.map(ser).join(',') + ']';
    return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + ser(x[k])).join(',') + '}';
  };
  const s = ser(v);
  return s === undefined ? '' : s;
}

function cmpNumDesc(a, b) { return b - a; }
function cmpStrAsc(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function cmpStrDesc(a, b) { return cmpStrAsc(b, a); }

function pickLWW(va, ta, vb, tb) {
  const aMissing = va === undefined, bMissing = vb === undefined;
  if (aMissing && bMissing) return undefined;
  if (aMissing) return clone(vb);
  if (bMissing) return clone(va);
  if (ta > tb) return clone(va);
  if (tb > ta) return clone(vb);
  return canon(va) >= canon(vb) ? clone(va) : clone(vb);
}

function minNonEmpty(a, b) {
  const list = [a, b].filter(x => typeof x === 'string' && x.length > 0).sort(cmpStrAsc);
  return list[0] || '';
}

function clampScore(v) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return null;
  return Math.max(0, Math.min(75, Math.round(Number(v))));
}

function sanitizeRealExam(e) {
  const d = String(e?.examDate || '2026-10-24').slice(0, 10);
  const examDate = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '2026-10-24';
  const taken = e?.taken !== false;
  return {
    examDate,
    taken,
    p1: taken ? clampScore(e?.p1) : null,
    p2: taken ? clampScore(e?.p2) : null,
    notes: String(e?.notes || '').slice(0, 2000),
    ts: Number(e?.ts) || 0,
  };
}

export function defaultState(code = '', deviceId = '') {
  return {
    v: 2,
    code: String(code || ''),
    autoSync: true,
    deviceId: String(deviceId || ''),
    updatedAt: 0,
    lastSync: 0,
    checklist: {}, checklistMeta: {},
    planChecks: {}, planMeta: {},
    attempts: [],
    qstate: {}, wrong: {},
    wrongCleared: {}, wrongAdded: {},
    caseAttempts: [], cases: {},
    diag: null, diagHistory: [],
    configDiag: null,
    examResult: null, examResult2: null, examHistory: [],
    realExam: null, realExamHistory: [],
    settings: { rate: 1, autoplay: false, rescueMode: false, periodicSync: true, examDate: '' },
    settingsMeta: {},
  };
}

function dateMsOf(d) {
  const t = Date.parse(d?.date || '');
  return Number.isFinite(t) ? t : (Number(d?.ts) || 0);
}

function canonicalizeLogs(st) {
  // attempts: dedup by id（同 id 取 canonical 较大者），按 (t, id) 升序，截尾
  const am = new Map();
  for (const a of (st.attempts || [])) {
    if (!a || !a.q || !Number.isFinite(Number(a.t))) continue;
    const item = { id: String(a.id || `${a.t}-${a.q}`), t: Number(a.t), q: String(a.q), ok: !!a.ok, p: a.p ? String(a.p) : '' };
    if (a.a !== undefined) item.a = String(a.a);
    const prev = am.get(item.id);
    if (!prev || canon(item) >= canon(prev)) am.set(item.id, item);
  }
  st.attempts = Array.from(am.values())
    .sort((x, y) => (x.t - y.t) || cmpStrAsc(x.id, y.id))
    .slice(-CAP_ATTEMPTS);

  const cm = new Map();
  for (const e of (st.caseAttempts || [])) {
    if (!e || !e.id || !(Number(e.total) >= 0)) continue;
    const item = { id: String(e.id), passed: Number(e.passed) || 0, total: Number(e.total) || 0, closed: !!e.closed, ts: Number(e.ts) || 0 };
    const k = `${item.id}|${item.ts}|${item.passed}|${item.total}|${item.closed ? 1 : 0}`;
    cm.set(k, item);
  }
  st.caseAttempts = Array.from(cm.values())
    .sort((x, y) => (x.ts - y.ts) || cmpStrAsc(x.id, y.id) || (x.passed - y.passed))
    .slice(-CASE_ATTEMPT_CAP);

  const rm = new Map();
  for (const e of (st.realExamHistory || [])) {
    const item = sanitizeRealExam(e);
    const prev = rm.get(item.examDate);
    if (!prev) rm.set(item.examDate, item);
    else {
      const win = pickLWW(prev, prev.ts, item, item.ts);
      rm.set(item.examDate, win);
    }
  }
  st.realExamHistory = Array.from(rm.values()).sort((a, b) => cmpStrDesc(a.examDate, b.examDate));

  const dm = new Map();
  for (const d of (st.diagHistory || [])) {
    if (!d || typeof d !== 'object') continue;
    const item = clone(d);
    item.id = String(d.id || `${d.date || ''}-${d.mode || ''}`);
    const prev = dm.get(item.id);
    if (!prev || canon(item) >= canon(prev)) dm.set(item.id, item);
  }
  st.diagHistory = Array.from(dm.values())
    .sort((x, y) => (dateMsOf(y) - dateMsOf(x)) || cmpStrDesc(x.id, y.id))
    .slice(0, DIAG_HISTORY_CAP);

  const em = new Map();
  for (const r of (st.examHistory || [])) {
    if (!r || typeof r !== 'object') continue;
    const item = clone(r);
    item.id = String(r.id || `${r.date || ''}-${r.mode || ''}`);
    const prev = em.get(item.id);
    if (!prev || canon(item) >= canon(prev)) em.set(item.id, item);
  }
  st.examHistory = Array.from(em.values())
    .sort((x, y) => (dateMsOf(y) - dateMsOf(x)) || cmpStrDesc(x.id, y.id))
    .slice(0, EXAM_HISTORY_CAP);
}

function sm2Step(prev, ok, t) {
  const r = { ...(prev || { ef: 2.5, interval: 0, reps: 0, lapses: 0, seen: 0, right: 0, last: 0 }) };
  r.seen = (r.seen || 0) + 1;
  if (ok) {
    r.right = (r.right || 0) + 1;
    r.reps = (r.reps || 0) + 1;
    if (r.reps === 1) r.interval = 1;
    else if (r.reps === 2) r.interval = 3;
    else r.interval = Math.min(180, Math.max(3, Math.round((r.interval || 3) * (r.ef || 2.5))));
    r.ef = Math.min(3.0, Math.round(((r.ef || 2.5) + 0.1) * 100) / 100);
  } else {
    r.reps = 0;
    r.interval = 0.5;
    r.lapses = (r.lapses || 0) + 1;
    r.ef = Math.max(1.3, Math.round(((r.ef || 2.5) - 0.2) * 100) / 100);
  }
  r.last = t;
  r.due = t + r.interval * DAY_MS;
  r.lastOk = ok;
  return r;
}

export function recomputeDerived(st) {
  canonicalizeLogs(st);

  const qstate = {};
  const wrongStats = {};
  for (const a of st.attempts) {
    const r = sm2Step(qstate[a.q], a.ok, a.t);
    if (a.a !== undefined) r.lastAnswer = a.a;
    qstate[a.q] = r;
    if (!wrongStats[a.q]) wrongStats[a.q] = [];
    wrongStats[a.q].push(a);
  }
  st.qstate = qstate;

  const wrong = {};
  const qids = new Set([...Object.keys(wrongStats), ...Object.keys(st.wrongAdded || {})]);
  for (const qid of qids) {
    const cleared = st.wrongCleared[qid] || 0;
    const rows = (wrongStats[qid] || []).filter(a => a.t > cleared);
    const wrongRows = rows.filter(a => !a.ok);
    const wAdd = (st.wrongAdded && st.wrongAdded[qid]) || 0;
    if (!wrongRows.length && !(wAdd > cleared)) continue;
    const lastWrong = wrongRows.length ? wrongRows[wrongRows.length - 1] : null;
    const lastAny = rows.length ? rows[rows.length - 1] : null;
    const point = (lastWrong && lastWrong.p) || (lastAny && lastAny.p) || '';
    wrong[qid] = {
      count: Math.max(1, wrongRows.length),
      last: Math.max(lastWrong ? lastWrong.t : 0, wAdd > cleared ? wAdd : 0),
      point,
    };
  }
  st.wrong = wrong;

  const byCase = new Map();
  for (const e of st.caseAttempts) {
    if (!byCase.has(e.id)) byCase.set(e.id, []);
    byCase.get(e.id).push(e);
  }
  const cases = {};
  for (const [cid, list] of byCase) {
    const closedList = list.filter(e => e.closed);
    if (closedList.length) {
      closedList.sort((a, b) => ((b.passed / (b.total || 1)) - (a.passed / (a.total || 1))) || (b.passed - a.passed) || (b.ts - a.ts));
      const best = closedList[0];
      cases[cid] = { passed: best.passed, total: best.total, closed: true, ts: best.ts };
    } else {
      const sorted = [...list].sort((a, b) => (b.ts - a.ts) || (b.passed - a.passed));
      const last = sorted[0];
      cases[cid] = { passed: last.passed, total: last.total, closed: false, ts: last.ts };
    }
  }
  st.cases = cases;

  st.diag = st.diagHistory[0] || null;
  st.examResult = st.examHistory.find(r => r.subject === 1 || r.mode === 'p1') || null;
  st.examResult2 = st.examHistory.find(r => r.subject === 2 || r.mode === 'p2') || null;
  st.realExam = [...st.realExamHistory].sort((a, b) => (b.ts - a.ts) || cmpStrDesc(a.examDate, b.examDate))[0] || null;
  return st;
}

export function normalizeState(raw, fallbackCode = '') {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const st = defaultState(src.code || fallbackCode || '', src.deviceId || '');
  st.code = String(src.code || fallbackCode || '');
  st.deviceId = String(src.deviceId || '');
  st.autoSync = src.autoSync !== false;
  st.updatedAt = Number(src.updatedAt) || 0;
  st.lastSync = Number(src.lastSync) || 0;

  st.checklist = { ...(src.checklist || {}) };
  st.checklistMeta = { ...(src.checklistMeta || {}) };
  for (const k of Object.keys(st.checklist)) st.checklistMeta[k] = Number(st.checklistMeta[k]) || 0;

  st.planChecks = {};
  st.planMeta = {};
  for (const k of new Set([...Object.keys(src.planChecks || {}), ...Object.keys(src.planMeta || {})])) {
    st.planChecks[k] = !!src.planChecks?.[k];
    st.planMeta[k] = Number(src.planMeta?.[k]) || 0;
  }

  st.attempts = Array.isArray(src.attempts) ? src.attempts.map(a => ({ ...a })) : [];
  st.wrongCleared = {};
  st.wrongAdded = {};
  for (const [k, v] of Object.entries(src.wrongCleared || {})) st.wrongCleared[k] = Number(v) || 0;
  for (const [k, v] of Object.entries(src.wrongAdded || {})) st.wrongAdded[k] = Number(v) || 0;

  if (Array.isArray(src.caseAttempts)) {
    st.caseAttempts = src.caseAttempts.map(e => ({ ...e }));
  } else if (src.cases && typeof src.cases === 'object') {
    st.caseAttempts = Object.entries(src.cases).map(([id, c]) => ({
      id, passed: Number(c?.passed) || 0, total: Number(c?.total) || 0, closed: !!c?.closed, ts: Number(c?.ts) || 0,
    }));
  }

  st.diagHistory = Array.isArray(src.diagHistory) ? src.diagHistory.map(d => ({ ...d })) : [];
  if (src.diag && typeof src.diag === 'object') st.diagHistory.push(src.diag);
  st.configDiag = src.configDiag && typeof src.configDiag === 'object' ? clone(src.configDiag) : null;

  st.examHistory = Array.isArray(src.examHistory) ? src.examHistory.map(r => ({ ...r })) : [];
  for (const r of [src.examResult, src.examResult2]) if (r && typeof r === 'object') st.examHistory.push(r);

  st.realExamHistory = Array.isArray(src.realExamHistory) ? src.realExamHistory.map(e => ({ ...e })) : [];
  if (src.realExam && typeof src.realExam === 'object' && !Array.isArray(src.realExamHistory)) st.realExamHistory.push(src.realExam);

  const s = src.settings || {};
  st.settings = {
    rate: Number(s.rate) > 0 ? Math.min(3, Math.max(0.5, Number(s.rate))) : 1,
    autoplay: s.autoplay === true,
    rescueMode: s.rescueMode === true,
    periodicSync: s.periodicSync !== false,
    examDate: typeof s.examDate === 'string' ? s.examDate : '',
  };
  st.settingsMeta = {};
  for (const [k, v] of Object.entries(src.settingsMeta || {})) st.settingsMeta[k] = Number(v) || 0;

  return recomputeDerived(st);
}

export function mergeStates(aRaw, bRaw) {
  const a = normalizeState(aRaw, aRaw?.code || '');
  const b = normalizeState(bRaw, bRaw?.code || '');
  const out = defaultState(minNonEmpty(a.code, b.code), minNonEmpty(a.deviceId, b.deviceId));
  out.autoSync = pickLWW(a.autoSync, a.settingsMeta?.autoSync || 0, b.autoSync, b.settingsMeta?.autoSync || 0);
  out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  out.lastSync = Math.max(a.lastSync || 0, b.lastSync || 0);

  for (const k of new Set([...Object.keys(a.checklist), ...Object.keys(b.checklist)])) {
    const v = pickLWW(a.checklist[k], a.checklistMeta[k] || 0, b.checklist[k], b.checklistMeta[k] || 0);
    if (v !== undefined) {
      out.checklist[k] = v;
      out.checklistMeta[k] = Math.max(a.checklistMeta[k] || 0, b.checklistMeta[k] || 0);
    }
  }

  for (const k of new Set([...Object.keys(a.planChecks), ...Object.keys(b.planChecks)])) {
    const ta = a.planMeta[k] || 0, tb = b.planMeta[k] || 0;
    out.planChecks[k] = pickLWW(!!a.planChecks[k], ta, !!b.planChecks[k], tb);
    out.planMeta[k] = Math.max(ta, tb);
  }

  out.attempts = [...a.attempts, ...b.attempts];
  out.wrongCleared = {};
  out.wrongAdded = {};
  for (const k of new Set([...Object.keys(a.wrongCleared), ...Object.keys(b.wrongCleared)])) {
    out.wrongCleared[k] = Math.max(a.wrongCleared[k] || 0, b.wrongCleared[k] || 0);
  }
  for (const k of new Set([...Object.keys(a.wrongAdded), ...Object.keys(b.wrongAdded)])) {
    out.wrongAdded[k] = Math.max(a.wrongAdded[k] || 0, b.wrongAdded[k] || 0);
  }
  out.caseAttempts = [...a.caseAttempts, ...b.caseAttempts];
  out.diagHistory = [...a.diagHistory, ...b.diagHistory];
  out.examHistory = [...a.examHistory, ...b.examHistory];
  out.realExamHistory = [...a.realExamHistory, ...b.realExamHistory];
  out.configDiag = pickLWW(a.configDiag, a.configDiag?.ts || 0, b.configDiag, b.configDiag?.ts || 0);

  out.settingsMeta = {};
  for (const k of new Set([...Object.keys(a.settingsMeta), ...Object.keys(b.settingsMeta)])) {
    out.settingsMeta[k] = Math.max(a.settingsMeta[k] || 0, b.settingsMeta[k] || 0);
  }
  for (const k of new Set([...Object.keys(a.settings), ...Object.keys(b.settings)])) {
    const v = pickLWW(a.settings[k], a.settingsMeta[k] || 0, b.settings[k], b.settingsMeta[k] || 0);
    if (v !== undefined) out.settings[k] = v;
  }

  // normalizeState 以统一路径再做一次去重、截尾与派生
  return normalizeState(out, out.code);
}

function touch(st, t) {
  st.updatedAt = Math.max(st.updatedAt || 0, Number(t) || 0);
}

export function applyAttempt(st, { qid, ok, point = '', t, id, answer }) {
  const ts = Number(t) || 0;
  const entry = { id: String(id || `${ts}-${qid}-${st.attempts.length}`), t: ts, q: String(qid), ok: !!ok, p: String(point || '') };
  if (answer !== undefined) entry.a = String(answer);
  st.attempts.push(entry);
  touch(st, ts);
  recomputeDerived(st);
  return !!ok;
}

export function clearWrongEntry(st, qid, t) {
  st.wrongCleared[qid] = Math.max(Number(st.wrongCleared[qid]) || 0, Number(t) || 0);
  touch(st, t);
  recomputeDerived(st);
}

export function bookmarkWrongEntry(st, qid, t, point = '') {
  st.wrongAdded[qid] = Math.max(Number(st.wrongAdded[qid]) || 0, Number(t) || 0);
  touch(st, t);
  recomputeDerived(st);
}

export function applyCaseAttempt(st, entry) {
  st.caseAttempts.push({
    id: String(entry.id),
    passed: Number(entry.passed) || 0,
    total: Number(entry.total) || 0,
    closed: !!entry.closed,
    ts: Number(entry.ts) || 0,
  });
  touch(st, entry.ts);
  recomputeDerived(st);
}

export function setPlanCheck(st, key, value, t) {
  st.planChecks[key] = !!value;
  st.planMeta[key] = Number(t) || 0;
  touch(st, t);
}

export function upsertRealExam(st, entry) {
  const item = sanitizeRealExam(entry);
  st.realExamHistory.push(item);
  touch(st, item.ts);
  recomputeDerived(st);
  return st.realExam;
}

export function shouldUseRescue(settings, examTs, now) {
  return settings?.rescueMode === true && Number(now) <= Number(examTs);
}

export function effectiveExamTs(settings, fallbackTs) {
  const raw = settings?.examDate;
  if (typeof raw === 'string' && raw.trim()) {
    const t = Date.parse(raw.trim());
    if (Number.isFinite(t)) return t;
  }
  return fallbackTs;
}
