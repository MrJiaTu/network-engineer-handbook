# network-engineer-handbook

> **2026 年网络工程师（软考中级）备考系统** · 考试日 **2026-10-24**
> 单文件 HTML SPA + SQLite(WASM) + 题库审核流水线 + 13 种题型 + 费曼语义评分

## 项目结构

```
.
├── _Coze_Drive_..._网工规划包_20260924/   从 Coze 迁出的 43 份原始备考包（Day1-Day29 笔记 + 4 套真题 + HTML 模拟器）
├── web-app/                                答题交互系统
│   ├── index.html                          单文件 SPA · 8 Tab
│   ├── GUIDE.md                            使用指南（四步循环 + 题型体系 + 每天怎么用）
│   ├── STATUS.md                           项目当前状态快照
│   ├── bank/
│   │   ├── SCHEMA.md                       题型数据结构定义
│   │   ├── coverage.json                   92 考点 + 频率标签
│   │   ├── questions.json                  正式题库（已审 approved）
│   │   ├── questions.pending.json          待审队列
│   │   ├── concepts.json                   费曼概念池（语义点+误区+SVG 引用）
│   │   ├── svgs.json                       10 张 SVG 图示
│   │   └── audit-report.md                 覆盖率审计报告
│   ├── db/exam.sqlite                      答题记录（本地 sqlite）
│   ├── vendor/sql-wasm.js + .wasm          本地化 sqlite 引擎，离线可用
│   └── tools/
│       ├── audit-coverage.js               频率规则校验 + 缺口审计
│       ├── fill-gaps.js                    按缺口生成待审题目
│       ├── question-bank.json              事实卡源数据（手写题目）
│       ├── import-questions.js             Markdown 导入器
│       ├── seed-v3.js / seed-v3-day21.js   新题型 seed 题
│       ├── extend-bank*.js                 扩充题库
│       ├── extend-concepts*.js             扩充概念
│       ├── reclassify-legacy.js            老题重分类
│       └── mark-reviewed.js                将题标 approved
└── shots/                                  UI 预览截图
```

## 快速开始

```bash
git clone https://github.com/MrJiaTu/network-engineer-handbook.git
cd network-engineer-handbook/web-app
python -m http.server 8000            # 或 npx serve
# 浏览器打开 http://localhost:8000/
```

**必须 http 起**：浏览器禁止 file:// 加载 JSON。**完全离线可用**：sql.js 已本地化到 `vendor/`。

## 题库当前状态（2026-10-08）

| 项 | 数字 |
|---|---|
| **已审 approved 题** | **627** |
| 覆盖考点 | **92/92** ✓ 全部达标 |
| 频率 ×1.5 保底 | **0 缺口** ✓ |
| 费曼概念 | **71** |
| case-mother 真实案例 | **5**（Day21 试题一/二/三/四 + 10 小问演示） |
| 题型分布 | choice 574 · cli-blank 10 · param-blank 3 · essay 2 · scenario-choice 2 · cloze-en 1 · case-mother 5 |

## 题型体系（v3 · 对齐真实机考）

**科一 3 型**：`choice` 四选一 · `scenario-choice` 材料+多小问 · `cloze-en` 英语完形 5 空

**科二 case-mother 容器** + **10 小问 type**：`cli-blank` / `param-blank` / `pool-choice` / `calc` / `essay` / `topology-q` / `errfix` / `order` / `compare` / `design`

完整 schema 见 [web-app/bank/SCHEMA.md](web-app/bank/SCHEMA.md)。

## 频率规则（自动审计）

| 频率 | 模块题量 | 目标 | 每考点保底（×1.5） |
|---|---|---|---|
| 高频 | ≥ 6 | 100% | **8 题** |
| 中频 | 3-5 | 90% | **5 题** |
| 低频 | ≤ 2 | 80% | **2 题** |

`node web-app/tools/audit-coverage.js` 重跑审计。当前：**0 缺口**。

## 四步循环

1. **费曼 Teach** — 系统提问概念，你白话解释。评分基于 **understanding_points**（同义词/中英/正则任一命中即算懂）+ **misconceptions**（典型误区触发即扣分）。<75% 弹三步强化：**口诀 → SVG 图示 → 标准讲解 + 重答**。
2. **刷题 Quiz** — 每日 15/40 · 专项 · SM-2 到期 · 错题重刷。只抽 approved。
3. **记录 Track** — 6 大薄弱雷达图 + 考点矩阵 + 未覆盖 + 错题本+复述。
4. **反馈 Loop** — SM-2 队列 + 高频未满分强推 + 概念完成度。

**附加**：仿真考试（科一 75/120min，科二 case-mother）· 案例默写（华为命令逐行）· 审核 Review（新题逐题批准/驳回/改答案）。

## 换电脑同步（3 步）

```bash
# A 电脑
点右下角 💾 保存进度 → 下载 exam.sqlite → 覆盖到 web-app/db/exam.sqlite → git add + commit + push

# B 电脑
git clone https://github.com/MrJiaTu/network-engineer-handbook.git
cd network-engineer-handbook/web-app && python -m http.server 8000
# 浏览器 http://localhost:8000/ → 进度完全恢复
```

## 出题与审核流水线

新题 → `questions.pending.json`（review:pending）→ 网页 **Review Tab** 逐题 **✓批准/✗驳回/✎改答案** → 归入 `questions.json`（review:approved）→ Quiz/Sim 才能抽到。自动从 `tools/question-bank.json` 事实卡按缺口生成。

## 30 天冲刺进度

- ✅ **10/8** Day1 MVP + 题库骨架 + 审核流水线 + v3 题型升级 + 5 case-mother + **627 approved · 92/92 全盖**
- ✅ **10/8** 频率 ×1.5 保底全部达标（**0 缺口**）
- ✅ **10/8** 费曼概念 71 条 + SVG 图示 10 张
- ⏳ **10/9-10/15** 每日 15 题 + 周末仿真 + 概念补充
- ⏳ **10/16-10/22** 收口模式：错题 + 口诀 + 案例默写
- 🎯 **10/24 考试**

---

题库权威来源优先级：官方考纲 → 第 6 版教材 → RFC/IEEE → 华为文档。生成题均标 `source:"generated"`，逐题可审可回滚。
