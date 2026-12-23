// 纯评分核心：命令 token、填空精确匹配、掩码等价、简答关键词组与案例逐问计分。零 DOM 依赖。
const LETTERS = 'ABCD';

function toHalf(s) {
  return String(s ?? '').replace(/[！-～　]/g, ch => ch === '　' ? ' ' : String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}

function stripPrompt(line) {
  let s = String(line || '').trim();
  for (let i = 0; i < 3; i++) s = s.replace(/^(?:\[[^\]]*\]|<[^>]*>)\s*/, '').trim();
  return s;
}

function compactIfaces(s) {
  return s
    .replace(/\b(gigabitethernet|ethernet|ge|gi|g)\s*(\d+(?:\/\d+)+)/g, 'ge$2')
    .replace(/\bvlanif\s*(\d+)/g, 'vlanif$1')
    .replace(/\bloopback\s*(\d+)/g, 'loopback$1');
}

export function normalizeCmd(s) {
  return toHalf(s)
    .toLowerCase()
    .replace(/，/g, ',').replace(/。/g, '.').replace(/；/g, ';').replace(/：/g, ':')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenPass(text, token) {
  const t = normalizeCmd(text);
  const patterns = token?.patterns || [];
  if (!patterns.length) return false;
  return patterns.every(p => {
    try { return new RegExp(`(?<![A-Za-z0-9])(?:${p})(?![A-Za-z0-9])`, 'i').test(t); }
    catch { return false; }
  });
}

export function scoreTokens(text, tokens = []) {
  const rows = tokens.map(t => ({ label: t.label, ok: tokenPass(text, t) }));
  return { rows, passed: rows.filter(r => r.ok).length, total: rows.length };
}

export function normalizeField(s) {
  let v = toHalf(s).toLowerCase().replace(/(\d)。(\d)/g, '$1.$2').replace(/。/g, ' ');
  const lines = v.split(/\r?\n/).map(stripPrompt).filter(Boolean);
  v = lines.join(' ');
  v = v.replace(/[，、；;：:（）()\[\]【】"“”'‘’`]/g, ' ');
  v = compactIfaces(v);
  return v.replace(/\s+/g, ' ').trim().replace(/[.;]+$/g, '').trim();
}

function inputForms(input) {
  const raw = toHalf(input).toLowerCase().replace(/(\d)。(\d)/g, '$1.$2').replace(/。/g, ' ');
  const lines = raw.split(/\r?\n/).map(stripPrompt).filter(Boolean).map(normalizeField).filter(Boolean);
  const joined = normalizeField(lines.join(' '));
  return Array.from(new Set([joined, ...lines].filter(Boolean)));
}

export function prefixToMask(p) {
  const n = Number(p);
  if (!Number.isInteger(n) || n < 0 || n > 32) return null;
  const num = n === 0 ? 0 : (0xFFFFFFFF << (32 - n)) >>> 0;
  return [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255].join('.');
}

export function maskToPrefix(mask) {
  const parts = String(mask ?? '').trim().split('.');
  if (parts.length !== 4 || parts.some(x => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null;
  const num = ((Number(parts[0]) << 24) | (Number(parts[1]) << 16) | (Number(parts[2]) << 8) | Number(parts[3])) >>> 0;
  const bin = num.toString(2).padStart(32, '0');
  if (!/^1*0*$/.test(bin)) return null;
  return bin.indexOf('0') === -1 ? 32 : bin.indexOf('0');
}

function toMaskVal(v) {
  const s = String(v ?? '').trim();
  if (/^\/?\d{1,2}$/.test(s)) return prefixToMask(s.replace('/', ''));
  const p = maskToPrefix(s);
  return p === null ? null : prefixToMask(p);
}

function matchMask(input, candidates) {
  const forms = inputForms(input);
  const exp = (candidates || []).map(toMaskVal).filter(Boolean);
  if (!exp.length) return false;
  return forms.some(f => {
    const m = toMaskVal(f.replace(/\s+/g, ''));
    return m !== null && exp.includes(m);
  });
}

function looksMask(expected, type) {
  if (type === 'mask') return true;
  const s = String(expected ?? '').trim();
  return /^\/\d{1,2}$/.test(s);
}

export function matchBlank(input, candidates = [], opts = {}) {
  const list = candidates.filter(c => c !== undefined && c !== null && String(c).trim() !== '');
  if (!list.length) return false;
  if (opts.type === 'mask' || list.some(c => looksMask(c))) {
    if (matchMask(input, list)) return true;
  }
  const forms = inputForms(input);
  if (!forms.length) return false;
  const expForms = new Set(list.flatMap(c => inputForms(c)));
  return forms.some(f => expForms.has(f));
}

export function matchCalc(input, expected) {
  const s = String(input ?? '').trim();
  const e = String(expected ?? '').trim();
  if (!s || !e) return false;
  if (inputForms(s).includes(normalizeField(e))) return true;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(e)) {
    return Number(s) === Number(e);
  }
  if (looksMask(e, 'mask') || /^255\./.test(e)) return matchMask(s, [e]);
  return false;
}

export function matchField(input, expected, type) {
  if (expected === undefined || expected === null || String(expected).trim() === '') return false;
  if (looksMask(expected, type)) {
    return matchMask(input, [expected]) || matchBlank(input, [expected]);
  }
  if (matchBlank(input, [expected])) return true;
  const a = normalizeField(input).replace(/\s+/g, '');
  const b = normalizeField(expected).replace(/\s+/g, '');
  return a.length > 0 && a === b;
}

function normalizeKw(s) {
  return toHalf(s).toLowerCase()
    .replace(/[^\u4e00-\u9fffa-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/([\u4e00-\u9fff])\s+([a-z0-9])/g, '$1$2')
    .replace(/([a-z0-9])\s+([\u4e00-\u9fff])/g, '$1$2')
    .trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchKeywordGroup(text, group = []) {
  const t = normalizeKw(text);
  if (!t) return false;
  return group.some(g => {
    const k = normalizeKw(g);
    if (!k) return false;
    const pre = /^[a-z0-9]/.test(k) ? '(?<![a-z0-9])' : '';
    const post = /[a-z0-9]$/.test(k) ? '(?![a-z0-9])' : '';
    try { return new RegExp(pre + escapeRe(k) + post).test(t); } catch { return t.includes(k); }
  });
}

function matchErrorLoc(textRaw, e) {
  const loc = String(e?.loc || '').toLowerCase();
  if (!loc.trim()) return false;
  const cands = [];
  for (const ip of loc.match(/\d+\.\d+\.\d+\.\d+/g) || []) cands.push(ip);
  for (const inf of loc.match(/\b(?:gigabitethernet|ge|gi|g|eth|ethernet)\s*\d+(?:\/\d+){1,2}/g) || []) cands.push(normalizeField(inf));
  if (!cands.length) {
    const base = normalizeField(loc.split(/[（(]/)[0]);
    if (base.length >= 2) cands.push(base);
    for (const w of base.match(/[a-z][a-z0-9]{2,}/g) || []) cands.push(w);
  }
  const norm = normalizeField(textRaw);
  if (!norm) return false;
  return cands.filter(Boolean).some(c => {
    const pre = /^[a-z0-9]/.test(c) ? '(?<![a-z0-9])' : '';
    const post = /[a-z0-9]$/.test(c) ? '(?![a-z0-9])' : '';
    try { return new RegExp(pre + escapeRe(c) + post, 'i').test(norm); } catch { return norm.includes(c); }
  });
}

export function scoreSubQuestion(caseId, s, answers = {}) {
  const kp = `${caseId}:${s.n}`;
  const max = Number(s.score) || 0;
  let got = 0;
  const detail = [];

  if (s.type === 'cli-blank' || s.type === 'param-blank') {
    const blanks = s.blanks || [];
    blanks.forEach((b, i) => {
      const v = answers[`${kp}:${i}`] ?? '';
      const cands = [b.expected, ...(b.aliases || [])].filter(Boolean);
      const ok = matchBlank(v, cands, { type: b.type });
      if (ok && blanks.length) got += max / blanks.length;
      detail.push({ label: `空${i + 1}`, ok, expected: b.expected, got: String(v) });
    });
  } else if (s.type === 'pool-choice') {
    const blanks = s.blanks || [];
    blanks.forEach((b, i) => {
      const v = String(answers[`${kp}:${i}`] ?? '').trim();
      const ok = v !== '' && v.toUpperCase() === String(b.expected ?? '').trim().toUpperCase();
      if (ok && blanks.length) got += max / blanks.length;
      detail.push({ label: b.label || `空${i + 1}`, ok, expected: b.expected, got: v });
    });
  } else if (s.type === 'calc') {
    const v = String(answers[`${kp}:c`] ?? '');
    const ok = matchCalc(v, s.expected);
    got = ok ? max : 0;
    detail.push({ label: '结果', ok, expected: s.expected, got: v });
  } else if (s.type === 'essay' || s.type === 'topology-q') {
    const v = String(answers[`${kp}:e`] ?? '');
    const groups = s.keywordGroups || [];
    const hit = groups.filter(g => matchKeywordGroup(v, g)).length;
    const need = s.minGroups || Math.max(1, Math.ceil(groups.length * 0.6));
    got = groups.length ? Math.min(1, hit / need) * max : 0;
    detail.push({ label: `命中 ${hit}/${groups.length} 组关键词（要求≥${need}）`, ok: groups.length > 0 && hit >= need, expected: groups.map(g => (g || [])[0] || '').join(' / '), got: v.slice(0, 120) });
  } else if (s.type === 'errfix') {
    const v = String(answers[`${kp}:e`] ?? '');
    const errs = s.errors || [];
    let found = 0;
    errs.forEach((e, i) => {
      const ok = matchErrorLoc(v, e);
      if (ok) found++;
      detail.push({ label: `错误${i + 1}`, ok, expected: `${e.loc || e.reason || ''} → ${e.fix || ''}`, got: '' });
    });
    const need = s.minFound || errs.length || 1;
    got = errs.length ? Math.min(1, found / need) * max : 0;
  } else if (s.type === 'order') {
    const shown = s.shuffled || s.items || [];
    let okCount = 0;
    shown.forEach((item, i) => {
      const rawV = answers[`${kp}:o${i}`];
      const v = Number(rawV || 0);
      const expectedRank = Number(s.expectedOrder?.[i]) || ((s.items || []).indexOf(item) + 1);
      const ok = String(rawV ?? '').trim() !== '' && v === expectedRank;
      if (ok) okCount++;
      detail.push({ label: item, ok, expected: `第${expectedRank}`, got: v ? `第${v}` : '未填' });
    });
    got = shown.length ? okCount / shown.length * max : 0;
  } else if (s.type === 'compare') {
    let cells = 0, okc = 0;
    (s.rows || []).forEach(row => (s.cols || []).forEach((col, ci) => {
      cells++;
      const v = String(answers[`${kp}:t${row}:${ci}`] ?? '');
      const exp = s.expected?.[row]?.[ci];
      const ok = matchField(v, exp);
      if (ok) okc++;
      detail.push({ label: `${row}·${col}`, ok, expected: exp || '', got: v });
    }));
    got = cells ? okc / cells * max : 0;
  } else if (s.type === 'design') {
    const fields = s.fields || [];
    fields.forEach((f, i) => {
      const v = String(answers[`${kp}:d${i}`] ?? '');
      const ok = matchField(v, f.expected, f.type);
      if (ok && fields.length) got += max / fields.length;
      detail.push({ label: f.label, ok, expected: f.expected, got: v });
    });
  }

  const clamped = Math.max(0, Math.min(max, got));
  return { got: Math.round(clamped * 10) / 10, max, detail };
}

export function scorePaper2(caseMothers = [], answers = {}) {
  let got = 0, max = 0;
  const cases = [];
  for (const c of caseMothers) {
    const subs = (c.subquestions || []).map(s => ({
      n: s.n, type: s.type, prompt: s.prompt, ...scoreSubQuestion(c.id, s, answers),
    }));
    const cg = Math.round(subs.reduce((a, s) => a + s.got, 0) * 10) / 10;
    const cm = subs.reduce((a, s) => a + s.max, 0);
    got += cg; max += cm;
    cases.push({ id: c.id, score: cg, full: cm, subs });
  }
  return { got: Math.round(got * 10) / 10, max, cases };
}

export function passRatioOk(score, full) {
  return Number(full) > 0 && Number(score) / Number(full) >= 45 / 75 - 1e-9;
}
