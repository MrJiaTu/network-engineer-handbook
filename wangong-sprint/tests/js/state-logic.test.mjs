import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultState, normalizeState, mergeStates, applyAttempt, clearWrongEntry,
  bookmarkWrongEntry, applyCaseAttempt, setPlanCheck, upsertRealExam,
  shouldUseRescue, effectiveExamTs, CAP_ATTEMPTS,
} from '../../src/js/core/state-logic.js';

function twoDevs() {
  return [defaultState('CODE1234', 'DEV-A'), defaultState('CODE1234', 'DEV-B')];
}

test('案例闭卷最佳成绩不被后续看模板练习覆盖，最佳闭卷更新仍生效', () => {
  const [st] = twoDevs();
  applyCaseAttempt(st, { id: 'cfg-vlan', passed: 5, total: 5, closed: true, ts: 1000 });
  applyCaseAttempt(st, { id: 'cfg-vlan', passed: 2, total: 5, closed: false, ts: 2000 });
  assert.equal(st.cases['cfg-vlan'].closed, true);
  assert.equal(st.cases['cfg-vlan'].passed, 5);
  assert.equal(st.cases['cfg-vlan'].total, 5);

  applyCaseAttempt(st, { id: 'cfg-vlan', passed: 4, total: 5, closed: true, ts: 3000 });
  assert.equal(st.cases['cfg-vlan'].passed, 5, '较差的闭卷不能覆盖更好的闭卷成绩');
  applyCaseAttempt(st, { id: 'cfg-vlan', passed: 5, total: 5, closed: true, ts: 4000 });
  assert.equal(st.cases['cfg-vlan'].ts, 4000);

  const legacy = normalizeState({ cases: { 'cfg-x': { passed: 5, total: 5, closed: true, ts: 500 } } }, 'C');
  assert.equal(legacy.cases['cfg-x'].closed, true);
  assert.equal(legacy.cases['cfg-x'].passed, 5);
});

test('移出错题的时间戳墓碑跨设备同步后不复活，新错题仍可重新进入', () => {
  const [a, b] = twoDevs();
  applyAttempt(a, { qid: 'q1', ok: false, point: 'P1', t: 1000, id: 'e1' });
  applyAttempt(b, { qid: 'q1', ok: false, point: 'P1', t: 1000, id: 'e1' });
  assert.ok(a.wrong.q1);

  clearWrongEntry(a, 'q1', 2000);
  assert.equal(a.wrong.q1, undefined);

  const m = mergeStates(a, b);
  assert.equal(m.wrong.q1, undefined);
  const mRev = mergeStates(b, a);
  assert.deepEqual(m, mRev);

  applyAttempt(m, { qid: 'q1', ok: false, point: 'P1', t: 3000, id: 'e2' });
  assert.ok(m.wrong.q1, '墓碑之后的新答错必须重新进错题本');
  assert.equal(m.wrong.q1.count, 1);

  // 与没有 wrongCleared 字段的 v1 旧状态合并也不能复活已删错题
  const legacyB = { code: 'CODE1234', wrong: { q1: { count: 2, last: 1500, point: 'P1' } } };
  assert.equal(mergeStates(a, legacyB).wrong.q1, undefined);
});

test('取消计划勾选带时间戳，不被另一台设备的旧 true 复活', () => {
  const [a, b] = twoDevs();
  setPlanCheck(a, 'k1', true, 1000);
  setPlanCheck(b, 'k1', true, 1000);
  setPlanCheck(a, 'k1', false, 2000);
  assert.equal(mergeStates(a, b).planChecks.k1, false);
  assert.equal(mergeStates(b, a).planChecks.k1, false);

  const legacyTrue = { planChecks: { k2: true } };
  setPlanCheck(a, 'k2', false, 500);
  assert.equal(mergeStates(a, legacyTrue).planChecks.k2, false);
});

test('SM-2 由答题流水按事件时间确定性重放，多设备合并顺序无关', () => {
  const [a, b] = twoDevs();
  applyAttempt(a, { qid: 'q1', ok: false, point: 'P1', answer: 'B', t: 1000, id: 'a1' });
  applyAttempt(a, { qid: 'q1', ok: true, point: 'P1', answer: 'A', t: 2000, id: 'a2' });
  applyAttempt(b, { qid: 'q1', ok: true, point: 'P1', answer: 'A', t: 3000, id: 'b1' });

  const m1 = mergeStates(a, b);
  const m2 = mergeStates(b, a);
  assert.deepEqual(m1, m2);
  assert.equal(m1.attempts.length, 3);
  assert.equal(m1.qstate.q1.seen, 3);
  assert.equal(m1.qstate.q1.right, 2);
  assert.equal(m1.qstate.q1.reps, 2);
  assert.equal(m1.qstate.q1.interval, 3);
  assert.equal(m1.qstate.q1.due, 3000 + 3 * 86400000, 'due 必须由事件时间算出而非合并时的墙上时间');
});

test('mergeStates 满足交换律、结合律、幂等，且入参不被修改', () => {
  const [a, b] = twoDevs();
  const c = defaultState('CODE1234', 'DEV-C');
  applyAttempt(a, { qid: 'q1', ok: true, t: 100, id: '1' });
  applyAttempt(b, { qid: 'q1', ok: false, t: 200, id: '2' });
  applyAttempt(c, { qid: 'q2', ok: true, t: 150, id: '3' });
  a.checklist.p1 = 'mastered'; a.checklistMeta.p1 = 100;
  b.checklist.p1 = 'fuzzy'; b.checklistMeta.p1 = 200;
  setPlanCheck(a, 'x', true, 100);
  setPlanCheck(b, 'x', false, 150);
  applyCaseAttempt(a, { id: 'c1', passed: 4, total: 5, closed: true, ts: 110 });
  applyCaseAttempt(b, { id: 'c1', passed: 3, total: 5, closed: false, ts: 120 });
  upsertRealExam(a, { examDate: '2026-10-24', taken: true, p1: 48, p2: 40, notes: 'a', ts: 100 });
  upsertRealExam(b, { examDate: '2026-10-24', taken: true, p1: 49, p2: 42, notes: 'b', ts: 200 });
  c.settings.rate = 1.5; c.settingsMeta.rate = 300;

  const aSnap = JSON.parse(JSON.stringify(a));
  assert.deepEqual(mergeStates(a, b), mergeStates(b, a));
  assert.deepEqual(mergeStates(mergeStates(a, b), c), mergeStates(a, mergeStates(b, c)));
  assert.deepEqual(mergeStates(a, a), a);
  assert.deepEqual(a, aSnap, 'mergeStates 不能修改入参');
});

test('加入错题书签不产生伪造答题流水、不影响正确率', () => {
  const [st] = twoDevs();
  applyAttempt(st, { qid: 'q1', ok: true, t: 1000, id: 'ok1' });
  const beforeLen = st.attempts.length;
  const beforeSeen = st.qstate.q1.seen;
  bookmarkWrongEntry(st, 'q1', 2000, 'P1');
  assert.equal(st.attempts.length, beforeLen);
  assert.equal(st.qstate.q1.seen, beforeSeen);
  assert.ok(st.wrong.q1);
  clearWrongEntry(st, 'q1', 3000);
  assert.equal(st.wrong.q1, undefined);
});

test('考后真实成绩录入：修正覆盖同日旧值、分数边界截断、多设备最新 ts 胜出', () => {
  const [a, b] = twoDevs();
  upsertRealExam(a, { examDate: '2026-10-24', taken: true, p1: 48, p2: 41, notes: '初记', ts: 1000 });
  upsertRealExam(b, { examDate: '2026-10-24', taken: true, p1: 90, p2: -3, notes: '修正', ts: 2000 });
  const m = mergeStates(a, b);
  assert.equal(m.realExamHistory.length, 1);
  assert.equal(m.realExam.p1, 75);
  assert.equal(m.realExam.p2, 0);
  assert.equal(m.realExam.notes, '修正');
  assert.deepEqual(mergeStates(a, b), mergeStates(b, a));

  upsertRealExam(m, { examDate: '2026-10-24', taken: false, p1: null, p2: null, notes: '缺考', ts: 3000 });
  assert.equal(m.realExam.taken, false);
  assert.equal(m.realExamHistory.length, 1);
});

test('抢救模式门控与有效考试日期解析', () => {
  assert.equal(shouldUseRescue({ rescueMode: true }, 10000, 20000), false);
  assert.equal(shouldUseRescue({ rescueMode: true }, 10000, 5000), true);
  assert.equal(shouldUseRescue({ rescueMode: false }, 10000, 5000), false);
  assert.equal(effectiveExamTs({ examDate: '2027-05-22T14:30:00+08:00' }, 111), Date.parse('2027-05-22T14:30:00+08:00'));
  assert.equal(effectiveExamTs({ examDate: 'not-a-date' }, 111), 111);
  assert.equal(effectiveExamTs({}, 111), 111);
});

test('状态体积受控：超量流水裁剪到 CAP_ATTEMPTS，序列化低于服务端上限', () => {
  const st = defaultState('CODE1234', 'DEV-A');
  for (let i = 0; i < CAP_ATTEMPTS + 500; i++) {
    applyAttempt(st, { qid: 'q' + (i % 200), ok: i % 2 === 0, point: 'P1', t: 1000 + i, id: 'bulk-' + i });
  }
  assert.equal(st.attempts.length, CAP_ATTEMPTS);
  assert.ok(JSON.stringify(st).length < 440000, 'state 序列化体积必须小于后端 MAX_STATE 留出余量');
});
