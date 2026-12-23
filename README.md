# network-engineer-handbook

> **网络工程师（软考中级）备考仓库**（2024 审定大纲 / 第 6 版教程口径）
> 本仓库现包含两套系统：
> - **`wangong-sprint/`（当前主力系统）**：模块化 ES Modules「网工冲刺台」，含 92 考点图谱、题库均衡打乱与坏题隔离、科二案例闭卷防覆盖、真倒计时模拟考与严格评分、考后真实成绩复盘、可配置考试日期、CRDT 式跨设备合并同步（支持 Qoder Edge Function，也支持自有服务器本地同步后端）、三路可靠备份、内容哈希 PWA 缓存，以及经本地 ASR 实测验收的音频页。主托管目标为自有腾讯云服务器 Caddy 子域 `https://wg.jingzheji.cn/`（自托管部署见 `wangong-sprint/deploy/README.md`；Qoder Sites 旧发布地址 `https://wangong-sprint-rioekvfnrf3.qoder.zone/` 作备份）。
> - **`web-app/`（原系统，保留未改动）**：单文件 HTML SPA + SQLite(WASM) + 题库审核流水线 + 13 种题型 + 费曼语义评分。同时作为 `wangong-sprint/` 构建时的上游题库来源（只读引用 `web-app/bank/questions.json` 与 `coverage.json`）。

> 考期说明：默认基准考期 `2026-10-24` 已结束。`wangong-sprint/` 到期后自动进入考后复盘视图（不会卡在“考试中”或强制抢救页），可在「同步与设置」修改下一次开考时间并录入真实成绩（工具不预填、不伪造分数）。

## 项目结构

```
.
├── wangong-sprint/                         【主力】模块化网工冲刺台（src/ 源码、scripts/ 构建、tests/ 测试、functions/ 云同步、data/ 数据产物、public/ 音频与图标）
│   ├── src/                                前端源码（index.html / app.css / sw.js 模板 / js/core/*.js / js/pages/*.js）
│   ├── scripts/                            Python 构建管线（build_all.py 单一入口、题库均衡幂等构建、SW 哈希版本化）
│   ├── tests/                              pytest（21）+ node:test（40）+ Playwright 真 Chrome E2E（14）+ 自托管双设备同步与真实 Caddy 进程 E2E
│   ├── functions/                          同步 Edge Function（code/rev 乐观锁、体积上限、仅操作 study_state 表）
│   ├── server/                             自有服务器自托管同步后端（复用 handler.mjs + 本地原子文件存储 + 限流）
│   ├── deploy/                             Caddy/systemd 安全部署脚本与手册（不覆盖根域现有站点，失败自动回滚）
│   └── README.md                           完整口径说明、ASR 实测表、同步安全边界与命令手册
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

## `wangong-sprint/` 快速开始（主力系统）

上游题库路径自动解析（`scripts/upstream_paths.py`）：在本仓库目录布局下自动找到同级的 `../web-app/bank/`，无需改配置；也可用 `build_bank(..., bank_dir=...)` 显式指定。

```bash
cd wangong-sprint
python -m venv .venv
# Windows Git Bash：依赖只装进 .venv（构建数据本身仅需标准库 + pytest；TTS/ASR 重跑才需 edge-tts / faster-whisper）
.venv/Scripts/python.exe -m pip install pytest

# 1) 全链路构建（读 ../web-app/bank + scripts/curated_*.json → data/ → dist/；不重跑 TTS）
.venv/Scripts/python.exe scripts/build_all.py

# 2) 单元测试（不依赖 .venv 之外的全局包）
.venv/Scripts/python.exe -m pytest tests/py/ -q
node --test tests/js/*.test.mjs

# 3) 本地预览构建产物（自动降级本地模式，不连云端同步）
.venv/Scripts/python.exe -m http.server 8080 --directory dist
```

真浏览器 E2E（`tests/e2e/run_e2e.mjs`）需要本机 Chrome 与 `playwright-core`（默认读 `PLAYWRIGHT_CORE_PATH` 环境变量或 `work/pw/node_modules/playwright-core`）。`dist/`、`.venv/`、`work/`、`.env*`、`*.qoder.site` 均已 gitignore，不入库。

## `web-app/` 快速开始（原单文件系统）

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
