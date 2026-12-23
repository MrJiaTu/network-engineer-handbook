#!/usr/bin/env node
/*
 * import-questions.js · Markdown 真题 → questions.json
 *
 * 用法：node tools/import-questions.js <md文件路径> [考点提示]
 * 例：node tools/import-questions.js ../archive/coze-pack-20260924/01_考纲复习资料/真题冲刺/Day23-第2套真题模拟.md
 *
 * 解析规则：
 *   匹配 **Q\d+.** 题面 (A. … B. … C. … D. …) 段落
 *   匹配 "| Q\d | A | 模块 | 考点 |" 答案表
 *   输出 JSON 片段（不覆盖现有 questions.json，写到 questions.imported.json 供人工审核合并）
 */
const fs = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) { console.error('用法: node tools/import-questions.js <md>'); process.exit(1); }
const src = fs.readFileSync(file, 'utf-8');

const stemRe = /\*\*Q(\d+)\.\*\*([\s\S]*?)(?=\n\*\*Q\d+\.\*\*|\n#|\n---|$)/g;
const ansRe = /\|\s*Q(\d+)\s*\|\s*([A-D])\s*\|\s*([^|]+)\|\s*([^|]+)\|/g;

const ansMap = {};
let m;
while ((m = ansRe.exec(src))) ansMap[m[1]] = { answer: m[2].trim(), module: m[3].trim(), topic: m[4].trim() };

const items = [];
let q;
while ((q = stemRe.exec(src))) {
  const num = q[1];
  let body = q[2].trim();
  const opts = [];
  const optRe = /([A-D])[\.、\s]([^\n]*?)(?=\s{2,}[A-D][\.、]|\n|$)/g;
  let o;
  while ((o = optRe.exec(body))) opts.push(o[2].trim());
  const stem = body.split(/A[\.、]/)[0].trim();
  const a = ansMap[num];
  if (!a || !opts.length) continue;
  items.push({ id: `${path.basename(file, '.md').replace(/[^A-Za-z0-9_]/g, '')}-Q${num}`, subject: 1, type: 'choice', point: 'TBD-' + a.module, difficulty: 3, conceptType: 'TBD', stem, options: opts, answer: a.answer, analysis: a.topic, source: path.basename(file) + '#Q' + num });
}

const out = path.resolve(__dirname, '..', 'bank', 'questions.imported.json');
fs.writeFileSync(out, JSON.stringify({ meta: { source: file, total: items.length }, items }, null, 2), 'utf-8');
console.log(`导入 ${items.length} 题到 ${out}`);
console.log('注意：point 字段留 TBD，请按 coverage.json 中的考点手动映射后再合并到 questions.json');
