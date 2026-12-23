import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXAM_ISO, DEFAULT_EXAM_DAY, studyPhase, isProvisionalExamDate, PHASE_STAGES,
} from '../../src/js/core/study-plan.js';

const VALID_ROUTES = new Set(['home', 'graph', 'diagnostic', 'practice', 'cases', 'exam', 'audio', 'me']);

test('默认目标考期为 2027 上半年暂定 2027-05-22 14:30（+08:00）', () => {
  assert.equal(DEFAULT_EXAM_DAY, '2027-05-22');
  assert.equal(DEFAULT_EXAM_ISO, '2027-05-22T14:30:00+08:00');
  assert.ok(Number.isFinite(Date.parse(DEFAULT_EXAM_ISO)));
});

test('isProvisionalExamDate 只对暂定日期 2027-05-22 为真', () => {
  assert.equal(isProvisionalExamDate(Date.parse(DEFAULT_EXAM_ISO)), true);
  assert.equal(isProvisionalExamDate(Date.parse('2027-05-22T08:30:00+08:00')), true);
  assert.equal(isProvisionalExamDate(Date.parse('2027-05-23T14:30:00+08:00')), false);
  assert.equal(isProvisionalExamDate(Date.parse('2026-10-24T14:30:00+08:00')), false);
  assert.equal(isProvisionalExamDate(NaN), false);
});

test('studyPhase 按剩余天数划分四备考阶段与考后复盘，边界正确且任务可执行', () => {
  const cases = [
    [150, 'foundation'],
    [121, 'foundation'],
    [120, 'reinforce'],
    [46, 'reinforce'],
    [45, 'sprint'],
    [15, 'sprint'],
    [14, 'final'],
    [1, 'final'],
    [0, 'review'],
    [-10, 'review'],
  ];
  for (const [days, expectedKey] of cases) {
    const p = studyPhase(days);
    assert.equal(p.key, expectedKey, `daysLeft=${days} 应为 ${expectedKey}，实际 ${p.key}`);
    assert.ok(typeof p.name === 'string' && p.name.length >= 2);
    assert.ok(typeof p.summary === 'string' && p.summary.length >= 8);
    if (expectedKey !== 'review') {
      assert.ok(Array.isArray(p.tasks) && p.tasks.length >= 3, `${p.key} 应有至少 3 个任务`);
      for (const t of p.tasks) {
        assert.ok(typeof t.label === 'string' && t.label.length >= 2);
        assert.ok(VALID_ROUTES.has(t.route), `非法任务路由 ${t.route}`);
        assert.ok(Number(t.minutes) > 0);
      }
    }
  }
});

test('PHASE_STAGES 提供四个有序备考阶段用于进度条展示', () => {
  assert.deepEqual(PHASE_STAGES.map(s => s.key), ['foundation', 'reinforce', 'sprint', 'final']);
});
