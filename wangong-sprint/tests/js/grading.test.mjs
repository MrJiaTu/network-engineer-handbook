import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tokenPass, scoreTokens, matchBlank, matchCalc, matchField,
  matchKeywordGroup, scoreSubQuestion, scorePaper2, passRatioOk,
} from '../../src/js/core/grading.js';

test('tokenPass 加词边界：vlan 10 不误中 vlan 100 / ospf 1 不误中 ospf 10', () => {
  assert.equal(tokenPass('vlan 100', { patterns: ['vlan\\s+10'] }), false);
  assert.equal(tokenPass('vlan 10', { patterns: ['vlan\\s+10'] }), true);
  assert.equal(tokenPass('ospf 10', { patterns: ['ospf\\s+1'] }), false);
  assert.equal(tokenPass('System-View\nvlan 10', { patterns: ['system-view'], label: 'x' }), true);
});

test('scoreTokens 统计命中数与逐条标签', () => {
  const r = scoreTokens('system-view\nvlan 10', [
    { label: '系统视图', patterns: ['system-view'] },
    { label: '建 VLAN', patterns: ['vlan\\s+10'] },
    { label: '不存在的接口', patterns: ['interface\\s+ge0/0/9'] },
  ]);
  assert.equal(r.passed, 2);
  assert.equal(r.total, 3);
  assert.deepEqual(r.rows.map(x => x.ok), [true, true, false]);
});

test('matchBlank 精确匹配填空位，拒绝子串误中与多余整句', () => {
  assert.equal(matchBlank('10.0.12.20', ['10.0.12.2']), false);
  assert.equal(matchBlank('10.0.12.2', ['10.0.12.2']), true);
  assert.equal(matchBlank('65009', ['65009']), true);
  assert.equal(matchBlank('6500', ['65009']), false);
  assert.equal(matchBlank('[R2] OSPF   1', ['ospf 1']), true);
  assert.equal(matchBlank('ospf 1 router-id 2.2.2.2', ['ospf 1']), false);
  assert.equal(matchBlank('ospf 1', ['ospf 1 router-id 2.2.2.2', 'ospf 1']), true);
  assert.equal(matchBlank('vlanif10', ['vlanif 10']), true);
  assert.equal(matchBlank('interface GigabitEthernet 0/0/1', ['interface ge0/0/1']), true);
  assert.equal(matchBlank('', ['10.0.12.2']), false);
});

test('掩码等价：支持前缀长度与点分掩码互换，拒绝相邻掩码', () => {
  assert.equal(matchBlank('26', ['255.255.255.192'], { type: 'mask' }), true);
  assert.equal(matchBlank('/26', ['255.255.255.192'], { type: 'mask' }), true);
  assert.equal(matchBlank('25', ['255.255.255.192'], { type: 'mask' }), false);
  assert.equal(matchBlank('255.255.255.0', ['255.255.255.192'], { type: 'mask' }), false);
  assert.equal(matchField('255.255.255.240', '/28'), true);
  assert.equal(matchField('/26', '/28'), false);
});

test('matchCalc / matchField：数值与 IP 精确等价，不做子串包含', () => {
  assert.equal(matchCalc('192.168.10.640', '192.168.10.64'), false);
  assert.equal(matchCalc(' 192.168.10.64 ', '192.168.10.64'), true);
  assert.equal(matchCalc('100', '1000'), false);
  assert.equal(matchCalc('1.50', '1.5'), true);
  assert.equal(matchCalc('', '0'), false);
  assert.equal(matchField('480 GB', '480GB'), true);
  assert.equal(matchField('16GB', '16TB'), false);
});

test('matchKeywordGroup：ASCII 词边界与中文短语', () => {
  assert.equal(matchKeywordGroup('BASIC 语言', ['AS']), false);
  assert.equal(matchKeywordGroup('BGP 连接不同 AS', ['AS']), true);
  assert.equal(matchKeywordGroup('按用户规模收费', ['用户规模']), true);
  assert.equal(matchKeywordGroup('', ['OSPF']), false);
});

test('scoreSubQuestion：CLI 按空均分且明细不丢空', () => {
  const sub = {
    n: 1, type: 'cli-blank', score: 4,
    blanks: [{ expected: 'vlan 10' }, { expected: 'access' }, { expected: 'enable' }, { expected: '15' }],
  };
  const ans = { 'C:1:0': 'vlan 10', 'C:1:1': 'access', 'C:1:2': 'enable', 'C:1:3': '99' };
  const r = scoreSubQuestion('C', sub, ans);
  assert.equal(r.max, 4);
  assert.equal(r.got, 3);
  assert.equal(r.detail.length, 4);
  assert.equal(r.detail[3].ok, false);
});

test('scoreSubQuestion：errfix 不再靠前 6 字符前缀误判', () => {
  const sub = {
    n: 7, type: 'errfix', score: 6, minFound: 3,
    errors: [
      { loc: 'telnet', fix: '改用 SSH' },
      { loc: 'interface g0/0/0（内网口）', fix: '改到 G0/0/1' },
      { loc: '第一跳 192.168.10.1', fix: '改为运营商对端 IP' },
    ],
  };
  const bad = scoreSubQuestion('C', sub, { 'C:7:e': '只写了 interface 这几个字母' });
  assert.equal(bad.got, 0);
  assert.equal(bad.detail[1].ok, false);

  const good = scoreSubQuestion('C', sub, { 'C:7:e': 'G0/0/0 接口写错，应该用 SSH 替代 telnet，下一跳 192.168.10.1 也不对' });
  assert.equal(good.got, 6);
  assert.equal(good.detail.length, 3);
});

test('scoreSubQuestion：order 非对合排列按显示项真实序号给分', () => {
  // shuffled = [D, A, C, B]，正确序号应分别为 4, 1, 3, 2
  const sub = { n: 8, type: 'order', score: 4, items: ['A', 'B', 'C', 'D'], shuffled: ['D', 'A', 'C', 'B'], expectedOrder: [4, 1, 3, 2] };
  const okAns = { 'C:8:o0': '4', 'C:8:o1': '1', 'C:8:o2': '3', 'C:8:o3': '2' };
  const r = scoreSubQuestion('C', sub, okAns);
  assert.equal(r.got, 4);
  assert.equal(r.detail[0].expected, '第4');
  const bad = scoreSubQuestion('C', sub, { ...okAns, 'C:8:o0': '1' });
  assert.ok(bad.got < 4);
  assert.equal(bad.detail[0].ok, false);
});

test('scorePaper2 与 passRatioOk：演示卷按自身满分判过线', () => {
  const cm = [{ id: 'DEMO', score: 40, subquestions: [{ n: 1, type: 'calc', score: 40, expected: '42' }] }];
  const r = scorePaper2(cm, { 'DEMO:1:c': '42' });
  assert.equal(r.max, 40);
  assert.equal(r.got, 40);
  assert.equal(r.cases[0].score, 40);
  assert.equal(passRatioOk(25, 40), true);
  assert.equal(passRatioOk(23, 40), false);
  assert.equal(passRatioOk(45, 75), true);
  assert.equal(passRatioOk(44, 75), false);
});
