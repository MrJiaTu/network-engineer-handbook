import test from 'node:test';
import assert from 'node:assert/strict';
import {
  P1_QUOTA, buildPaper1, remainingSec, formatClock, caseFullScore,
  serializeExamSession, parseExamSession,
} from '../../src/js/core/exam-core.js';

test('caseFullScore 按小问分值真实求和（不信任案例顶层标称分值）', () => {
  assert.equal(caseFullScore({ score: 30, subquestions: [{ score: 10 }, { score: 30 }] }), 40);
});

function mkMcq(id, module, point, extra = {}) {
  return { id, kind: 'mcq', module, point, subject: 1, options: ['甲', '乙', '丙', '丁'], answer: 'A', ...extra };
}

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

test('buildPaper1 只抽科一题、配额凑满 64 且整卷恒 75 空', () => {
  const mcq = [];
  for (const [mid, n] of Object.entries(P1_QUOTA)) {
    for (let i = 0; i < n + 5; i++) mcq.push(mkMcq(`${mid}-${i}`, mid, `P-${mid}`));
  }
  // 混入必须被排除的科二题（即便调用方误传进来）
  mcq.push(mkMcq('BAD-MOD', 'M-CASE-CFG', 'P-CASE-VLAN', { subject: 2 }));
  mcq.push(mkMcq('BAD-PT', 'M-NET', 'P-CASE-IP'));
  mcq.push(mkMcq('BAD-SUBJ', 'M-NET', 'P-NET-OSPF', { subject: 2 }));

  const scenarios = [
    { id: 'SC001', kind: 'scenario', module: 'M-NET', blanks: [1, 2, 3].map(() => ({ options: ['a', 'b', 'c', 'd'], answer: 'A' })) },
    { id: 'SC002', kind: 'scenario', module: 'M-NET', blanks: [1, 2, 3].map(() => ({ options: ['a', 'b', 'c', 'd'], answer: 'A' })) },
  ];
  const clozes = [
    { id: 'EN001', kind: 'cloze', module: 'M-ENG', blanks: [1, 2, 3, 4, 5].map(() => ({ options: ['a', 'b', 'c', 'd'], answer: 'A' })) },
  ];

  const paper = buildPaper1(mcq, scenarios, clozes, seededRng(7));
  const pickedMcq = paper.filter(q => q.kind === 'mcq');
  assert.equal(pickedMcq.length, 64);
  assert.equal(new Set(pickedMcq.map(q => q.id)).size, 64, '科一单选不得重复抽中');
  assert.equal(pickedMcq.filter(q => q.module.startsWith('M-CASE') || q.point.startsWith('P-CASE') || q.subject === 2).length, 0);

  const totalBlanks = paper.reduce((sum, q) => sum + (q.kind === 'mcq' ? 1 : q.blanks.length), 0);
  assert.equal(totalBlanks, 75);
});

test('buildPaper1 某模块题量不足时从其他科一题补齐 64，不硬塞科二题', () => {
  const mcq = [];
  for (const [mid, n] of Object.entries(P1_QUOTA)) {
    const count = mid === 'M-CS' ? 2 : n + 10;
    for (let i = 0; i < count; i++) mcq.push(mkMcq(`${mid}-${i}`, mid, `P-${mid}`));
  }
  mcq.push(mkMcq('CASE-ONLY', 'M-CASE-SEC', 'P-CASE-VPN', { subject: 2 }));
  const paper = buildPaper1(mcq, [], [], seededRng(1));
  // 本 fixture 不传材料题和完形（0 非单选空），75 分卷应全部由单选补足为 75 道
  assert.equal(paper.filter(q => q.kind === 'mcq').length, 75);
  assert.equal(paper.filter(q => q.module.startsWith('M-CASE')).length, 0);
  assert.ok(paper.filter(q => q.module === 'M-CS').length <= 2);
});

test('remainingSec 与 formatClock：真倒计时到零截断', () => {
  assert.equal(remainingSec(1000, 120, 1000), 120);
  assert.equal(remainingSec(1000, 120, 21000), 100);
  assert.equal(remainingSec(1000, 120, 121000), 0);
  assert.equal(remainingSec(1000, 120, 999999), 0);
  assert.equal(formatClock(120), '2:00');
  assert.equal(formatClock(9), '0:09');
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(3600), '60:00');
});

test('serializeExamSession / parseExamSession：断点续考保存同一份卷与答案，过期卷可恢复后自动交卷', () => {
  const E = {
    mode: 'p1',
    screens: [{ kind: 'mcq', q: mkMcq('q1', 'M-NET', 'P1'), blanks: [] }],
    caseMothers: [],
    idx: 0,
    answers: { q1: 'B' },
    startedAt: 1000,
    limitSec: 120,
  };
  const raw = serializeExamSession(E);
  const restored = parseExamSession(raw, 2000);
  assert.deepEqual(restored, E);
  assert.equal(parseExamSession('not-json', 2000), null);
  assert.equal(parseExamSession('{}', 2000), null);
  assert.equal(parseExamSession(JSON.stringify({ mode: 'p1', startedAt: 1000, limitSec: 120 }), 2000), null);

  const expired = parseExamSession(raw, 1000 + 120000);
  assert.ok(expired, '过期会话仍需恢复以便自动交卷保存成绩');
  assert.equal(remainingSec(expired.startedAt, expired.limitSec, 1000 + 120000), 0);
});

import { optionAnswerKey, encodeOptionAnswer, decodeOptionAnswer } from '../../src/js/core/exam-core.js';

test('optionAnswerKey/encode/decode：键名无冒号残留，编码往返一致', () => {
  assert.equal(optionAnswerKey('Q1'), 'Q1');
  assert.equal(optionAnswerKey('Q1', 0), 'Q1:0');
  assert.equal(optionAnswerKey('Q1', 2), 'Q1:2');
  assert.deepEqual(decodeOptionAnswer(encodeOptionAnswer('Q1:2', 'B')), { key: 'Q1:2', letter: 'B' });
  assert.deepEqual(decodeOptionAnswer(encodeOptionAnswer('Q1', 'D')), { key: 'Q1', letter: 'D' });
});
