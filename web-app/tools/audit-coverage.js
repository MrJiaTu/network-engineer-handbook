#!/usr/bin/env node
/*
 * audit-coverage.js · 考纲覆盖率审计
 * 用法：node tools/audit-coverage.js
 *
 * 1. 校验 coverage.json 每个模块 frequency 与 questions 数是否匹配规则
 *    ≥6=高频(目标100%) 3-5=中频(90%) ≤2=低频(80%)
 * 2. 校验每个考点在 questions.json 里最少题量（阈值 = 基线×1.5）
 *    高频基线5 → 需 ≥8 题
 *    中频基线3 → 需 ≥5 题
 *    低频基线1 → 需 ≥2 题
 * 3. 输出 web-app/bank/audit-report.md，列出缺口以便继续出题
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const cov = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/coverage.json'), 'utf-8'));
const qs = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/questions.json'), 'utf-8'));
const cs = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/concepts.json'), 'utf-8'));

const RULE = { 高频: { min: 8, target: 1.0 }, 中频: { min: 5, target: 0.9 }, 低频: { min: 2, target: 0.8 } };
const MODULE_FREQ_RANGE = { 高频: q => q >= 6, 中频: q => q >= 3 && q <= 5, 低频: q => q <= 2 };

const qCountByPoint = {};
qs.items.forEach(q => { qCountByPoint[q.point] = (qCountByPoint[q.point] || 0) + 1; });

const cByPoint = {};
cs.items.forEach(c => { cByPoint[c.point] = (cByPoint[c.point] || 0) + 1; });

const moduleIssues = [];
cov.modules.forEach(m => {
  const ok = MODULE_FREQ_RANGE[m.frequency] ? MODULE_FREQ_RANGE[m.frequency](m.questions) : true;
  if (!ok) moduleIssues.push({ module: m, reason: `${m.questions}题与频率${m.frequency}不匹配` });
});

const pointIssues = [];
cov.points.forEach(p => {
  const have = qCountByPoint[p.id] || 0;
  const need = RULE[p.freq].min;
  const cHave = cByPoint[p.id] || 0;
  if (have < need) pointIssues.push({ p, have, need, gap: need - have, cHave });
});

let md = '# 考纲覆盖审计报告\n\n';
md += `生成时间：${new Date().toISOString()}\n\n`;
md += `## 规则（题量按 ×1.5 保底）\n\n`;
md += `- 高频考点：**≥ 8 题**（目标 100%）\n- 中频考点：**≥ 5 题**（目标 90%）\n- 低频考点：**≥ 2 题**（目标 80%）\n`;
md += `- 费曼概念：每考点至少 1 个（关键高频至少 2 个）\n\n`;
md += `## 数据快照\n\n`;
md += `- 模块数：${cov.modules.length}\n- 考点数：${cov.points.length}\n- 题目总数：${qs.items.length}\n- 概念总数：${cs.items.length}\n\n`;

md += `## 模块频率一致性\n\n`;
if (!moduleIssues.length) md += '所有模块 frequency 标签与 questions 数匹配 ✓\n\n';
else { md += '| 模块 | 题量 | 频率 | 问题 |\n|---|---|---|---|\n'; moduleIssues.forEach(x => md += `| ${x.module.name} | ${x.module.questions} | ${x.module.frequency} | ${x.reason} |\n`); md += '\n'; }

md += `## 考点题量缺口（需继续出题）\n\n`;
if (!pointIssues.length) md += '所有考点题量达标 ✓\n\n';
else {
  md += `共 ${pointIssues.length} 个考点未达 ×1.5 保底，缺题总数 ${pointIssues.reduce((s, x) => s + x.gap, 0)}。\n\n`;
  md += '| 考点 | 模块 | 频率 | 现有 | 需 | 缺 | 概念数 |\n|---|---|---|---|---|---|---|\n';
  pointIssues.sort((a, b) => b.gap - a.gap).forEach(x => md += `| ${x.p.name} | ${x.p.module} | ${x.p.freq} | ${x.have} | ${x.need} | **${x.gap}** | ${x.cHave} |\n`);
  md += '\n';
}

md += '## 建议下一步\n\n';
const hfGaps = pointIssues.filter(x => x.p.freq === '高频');
const mfGaps = pointIssues.filter(x => x.p.freq === '中频');
md += `1. 优先补 **高频考点缺口 ${hfGaps.length} 个**（每个缺 ${hfGaps[0]?.gap || 0} 题左右）\n`;
md += `2. 再补 **中频 ${mfGaps.length} 个**\n`;
md += `3. 每个高频未覆盖考点，追加 1 条费曼概念（concepts.json）\n`;

const out = path.join(ROOT, 'bank/audit-report.md');
fs.writeFileSync(out, md, 'utf-8');
console.log('审计报告已生成：' + out);
console.log(`模块频率不匹配：${moduleIssues.length} · 考点缺口：${pointIssues.length} · 缺题总数：${pointIssues.reduce((s, x) => s + x.gap, 0)}`);
