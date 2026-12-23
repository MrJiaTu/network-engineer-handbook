// 纯模拟考核心：科一配额组卷、真倒计时换算、断点续考序列化。
export const P1_QUOTA = {
  'M-NET': 15, 'M-LAN': 6, 'M-SEC': 6, 'M-MGMT': 6, 'M-NEW': 6,
  'M-CS': 9, 'M-COMM': 4, 'M-SE': 3, 'M-ARCH': 3, 'M-WAN': 3, 'M-IP': 3,
};

function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isSubject1Mcq(q) {
  if (!q || q.kind !== 'mcq') return false;
  if (q.subject === 2) return false;
  const mid = String(q.module || '');
  const pid = String(q.point || '');
  if (mid.startsWith('M-CASE') || pid.startsWith('P-CASE')) return false;
  return true;
}

function scaleQuota(quota, target) {
  const sum = Object.values(quota).reduce((a, b) => a + b, 0);
  if (sum === target) return { ...quota };
  const out = {};
  const fracs = [];
  let used = 0;
  for (const [k, v] of Object.entries(quota)) {
    const raw = sum > 0 ? v * target / sum : 0;
    out[k] = Math.floor(raw);
    used += out[k];
    fracs.push([raw - out[k], k]);
  }
  fracs.sort((a, b) => b[0] - a[0]);
  let idx = 0;
  while (used < target && fracs.length) {
    out[fracs[idx % fracs.length][1]]++;
    used++; idx++;
  }
  return out;
}

export function buildPaper1(mcq = [], scenarios = [], clozes = [], rng = Math.random, quota = P1_QUOTA) {
  const sc = scenarios || [];
  const cl = clozes || [];
  const nonMcqBlanks = [...sc, ...cl].reduce((a, q) => a + (q.blanks?.length || 0), 0);
  const mcqTarget = Math.max(0, 75 - nonMcqBlanks);
  const scaled = scaleQuota(quota, mcqTarget);
  const valid = (mcq || []).filter(isSubject1Mcq);

  const used = new Set();
  const picked = [];
  for (const [mid, n] of Object.entries(scaled)) {
    if (!n) continue;
    const pool = shuffle(valid.filter(q => q.module === mid && !used.has(q.id)), rng);
    for (const q of pool.slice(0, n)) {
      picked.push(q);
      used.add(q.id);
    }
  }
  if (picked.length < mcqTarget) {
    const rest = shuffle(valid.filter(q => !used.has(q.id)), rng);
    for (const q of rest) {
      if (picked.length >= mcqTarget) break;
      picked.push(q);
      used.add(q.id);
    }
  }
  return [...shuffle(picked.slice(0, mcqTarget), rng), ...sc, ...cl];
}

export function remainingSec(startedAt, limitSec, now) {
  const end = Number(startedAt) + Number(limitSec) * 1000;
  const left = (end - Number(now)) / 1000;
  return Math.max(0, Math.ceil(left));
}

export function optionAnswerKey(qid, blankIdx = null) {
  return blankIdx === null || blankIdx === undefined ? String(qid) : `${qid}:${blankIdx}`;
}

export function encodeOptionAnswer(key, letter) {
  return `${key}|${letter}`;
}

export function decodeOptionAnswer(raw) {
  const s = String(raw || '');
  const i = s.lastIndexOf('|');
  if (i < 0) return { key: s, letter: '' };
  return { key: s.slice(0, i), letter: s.slice(i + 1) };
}

export function caseFullScore(c) {
  return (c?.subquestions || []).reduce((a, s) => a + (Number(s.score) || 0), 0);
}

export function formatClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function serializeExamSession(E) {
  return JSON.stringify({
    mode: E.mode,
    screens: E.screens || [],
    caseMothers: E.caseMothers || [],
    idx: Number.isInteger(E.idx) ? E.idx : 0,
    answers: E.answers || {},
    startedAt: E.startedAt,
    limitSec: E.limitSec,
  });
}

export function parseExamSession(raw, now) {
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!o || typeof o !== 'object' || typeof o.mode !== 'string') return null;
    if (!Number.isFinite(Number(o.startedAt)) || !Number.isFinite(Number(o.limitSec)) || Number(o.limitSec) <= 0) return null;
    if (o.mode === 'p1' ? !Array.isArray(o.screens) : !Array.isArray(o.caseMothers)) return null;
    return {
      mode: o.mode,
      screens: o.screens || [],
      caseMothers: o.caseMothers || [],
      idx: Number.isInteger(o.idx) ? o.idx : 0,
      answers: (o.answers && typeof o.answers === 'object') ? o.answers : {},
      startedAt: Number(o.startedAt),
      limitSec: Number(o.limitSec),
    };
  } catch {
    return null;
  }
}
