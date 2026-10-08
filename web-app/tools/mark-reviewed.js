// mark-reviewed.js · 一次性把 questions.json 现有题目全部标 review:"approved"
// 用法：node tools/mark-reviewed.js
const fs = require('fs');
const path = require('path');
const p = path.resolve(__dirname, '..', 'bank', 'questions.json');
const j = JSON.parse(fs.readFileSync(p, 'utf-8'));
let count = 0;
j.items.forEach(q => { if (!q.review) { q.review = 'approved'; count++; } });
fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf-8');
console.log('已把', count, '题设为 approved,总', j.items.length);
