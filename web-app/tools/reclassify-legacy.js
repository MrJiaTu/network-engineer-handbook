// reclassify-legacy.js · 把 questions.json 中老的 blank/case 按启发式重新归类到 v3 题型
// 规则：
//   - 有 code/pre 特征或含 "[SW"、"[R1]" 方括号视图 → cli-blank
//   - 单一参数（IP/掩码/端口/网段）填空 → param-blank
//   - 有多个（1）（2）备选字母/池特征 → pool-choice
//   - 无选项无代码块的简答题 → essay（原 case 归此）
// 保留原字段，新增 type/blanks/score 归一化字段
const fs = require('fs');
const path = require('path');
const P = path.resolve(__dirname, '..', 'bank', 'questions.json');
const db = JSON.parse(fs.readFileSync(P, 'utf-8'));

let changed = 0;
db.items.forEach(q => {
  if (q.type !== 'blank' && q.type !== 'case') return;
  const stems = [].concat(q.stem||'', q.analysis||'');
  const answerArr = Array.isArray(q.answer) ? q.answer : [q.answer];

  if (q.type === 'case') {
    q.type = 'essay';
    q.prompt = q.prompt || q.stem || '';
    q.keywordGroups = q.keywordGroups || [answerArr];
    q.minGroups = Math.max(1, Math.ceil(answerArr.length * 0.6));
    q.score = q.score || 5;
    delete q.stem; delete q.answer;
    changed++;
    return;
  }

  // blank 分流
  const isCli = /[\[\]]\s*(SW|R1|R2|AR1|CS1|FW|Switch|Sysname|R1-|SW-|AR1-|FW-)/i.test(q.stem||'')
    || /\[.+(ospf|bgp|vlan|acl|Vlanif|Gi|Eth|interface)/i.test(q.stem||'');
  if (isCli) {
    q.type = 'cli-blank';
    q.code = q.stem || '';
    q.blanks = answerArr.map(a => ({ expected: String(a), aliases: [] }));
    q.prompt = q.prompt || '把配置片段填完整';
    delete q.stem; delete q.answer;
    changed++;
    return;
  }

  // 有 (数字) 备选字母 → pool-choice 或纯数字参数 → param-blank
  const isPool = /(A[\.、\s]|[B-H][\.、\s]).{2,60}[B-H][\.、\s]/.test(q.stem||'') && /\(\d+\)/.test(q.stem||'');
  if (isPool) {
    q.type = 'pool-choice';
    q.blanks = answerArr.map((a, i) => ({ label:`(${i+1})`, expected: String(a) }));
    q.pool = q.pool || {};
    delete q.stem; delete q.answer;
    changed++;
    return;
  }

  q.type = 'param-blank';
  q.template = q.stem || '';
  q.blanks = answerArr.map(a => {
    const s = String(a);
    let t = 'string';
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) t = 'ipv4';
    else if (/^\d+\/\d+$/.test(s) || /^\/\d+$/.test(s)) t = 'cidr';
    else if (/^\d+$/.test(s)) t = 'number';
    return { expected: s, type: t };
  });
  delete q.stem; delete q.answer;
  changed++;
});

fs.writeFileSync(P, JSON.stringify(db, null, 2), 'utf-8');
console.log(`重分类 ${changed} 题：v3 型分布 →`, (()=>{const m={};db.items.forEach(q=>m[q.type]=(m[q.type]||0)+1);return JSON.stringify(m);})());
