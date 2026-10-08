// tools/fill-gaps.js · 生成待审题目到 bank/questions.pending.json
// 用法：node tools/fill-gaps.js [--dry]
// 原则：不直接进 questions.json；一律写 pending,由网页"审核 Review" Tab 逐题/批量批准后再合并

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const COV = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/coverage.json'), 'utf-8'));
const QS = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/questions.json'), 'utf-8'));
const PEND_PATH = path.join(ROOT, 'bank/questions.pending.json');
const PEND = fs.existsSync(PEND_PATH) ? JSON.parse(fs.readFileSync(PEND_PATH, 'utf-8')) : { meta: { version: '1.0' }, items: [] };

const RULE = { 高频: 8, 中频: 5, 低频: 2 };
const existByPoint = {};
const add = (arr) => arr.forEach(q => { existByPoint[q.point] = (existByPoint[q.point] || 0) + 1; });
add(QS.items.filter(q => q.review === 'approved'));
add(PEND.items.filter(q => q.review === 'approved' || q.review === 'pending'));

// ==== 事实卡库 ====
// 每卡：s=题干主干,a=正解,w=[干扰 x3],x=解析,d=难度,c=G/非G
// 由 (s,a,w,x) 自动组装为"以下说法正确的是/不正确的是"两种题型变体
const CARDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'question-bank.json'), 'utf-8'));

// ==== 出题算法 ====
function makeVariants(point, card, idx) {
  const opts = [card.a, ...card.w].sort(() => Math.random() - 0.5);
  const L = String.fromCharCode(65 + opts.indexOf(card.a));
  return {
    id: `G-${point}-${String(idx).padStart(3, '0')}`,
    review: 'pending',
    subject: COV.points.find(p => p.id === point)?.module.startsWith('M-CASE') ? 2 : 1,
    type: 'choice',
    point, difficulty: card.d || 3, conceptType: card.c || '非G字典',
    stem: card.s, options: opts, answer: L, analysis: card.x || '', source: 'generated'
  };
}

const newOnes = [];
let seq = 0;
Object.entries(CARDS).forEach(([pt, cards]) => {
  const have = existByPoint[pt] || 0;
  const target = (COV.points.find(p => p.id === pt) || {}).freq ? RULE[COV.points.find(p => p.id === pt).freq] : 5;
  const need = Math.max(0, target - have);
  const take = cards.slice(0, need);
  take.forEach(c => { seq++; newOnes.push(makeVariants(pt, c, seq)); });
});

PEND.items = PEND.items.filter(q => q.review !== 'approved'); // 保留旧的 pending/rejected
newOnes.forEach(q => PEND.items.push(q));
fs.writeFileSync(PEND_PATH, JSON.stringify({ meta: { version: '1.1', generated: new Date().toISOString() }, items: PEND.items }, null, 2), 'utf-8');

console.log(`本次生成待审 ${newOnes.length} 题 → bank/questions.pending.json（累计 pending ${PEND.items.filter(q => q.review === 'pending').length}）`);
console.log('打开 web-app → 审核 Review Tab 逐题/批量批准后再合并到 questions.json');
