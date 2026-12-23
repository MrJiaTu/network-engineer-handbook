# 项目状态快照 · 2026-10-08

> **版本定位说明（2026-12-23 更新）**：本文件是旧版单文件系统（`web-app/`）在 2026-10-08 的历史状态快照，保留作存档参考。当前主力迭代系统为 [`../wangong-sprint/`](../wangong-sprint/)（模块化网工冲刺台）；本目录的 `bank/`（`questions.json`、`coverage.json` 等）仍作为其构建的上游题库被只读引用。文中所提 `db/exam.sqlite` 为个人本地运行数据库，不入库也不进入公开仓库。

## 计划要点（对应原 spec，作为项目内 plan-file 补充）

### 目录结构（已实施）
```
web-app/
├── index.html        单文件 SPA · 7 Tab
├── bank/
│   ├── coverage.json 92 考点 + 频率标签
│   ├── questions.json 结构化题库
│   ├── concepts.json 费曼概念池 (语义点+误区)
│   ├── svgs.json     10 张内嵌 SVG
│   └── audit-report.md
├── db/exam.sqlite    答题记录
└── tools/
    ├── audit-coverage.js   频率规则校验 + 缺口审计
    ├── import-questions.js Markdown 导入
    └── fill-gaps.js        按模板批量生成补题
```

### 频率规则（用户敲定）
| 频率 | 模块题量 | 目标 | 每考点保底（×1.5）|
|---|---|---|---|
| 高频 | ≥ 6 题 | 100% | **8 题** |
| 中频 | 3-5 题 | 90% | **5 题** |
| 低频 | ≤ 2 题 | 80% | **2 题** |

`tools/audit-coverage.js` 每次跑都会：
1. 校验模块题量 vs frequency 标签是否匹配（不匹配 → 报警）
2. 列出每考点距 ×1.5 保底的缺口 → 输出 audit-report.md
3. `tools/fill-gaps.js` 按报告批量生成模板题，写入 **待审队列**（不直接进正式库）

### 题型体系（v3。10-08 晚更新）
**科一**：`choice` 四选一 · `scenario-choice` 材料+多小问 · `cloze-en` 英语完形 5 空
**科二**：`case-mother` 容器（背景+拓扑+4-8 小问）+ 10 小问 type：cli-blank / param-blank / pool-choice / calc / essay / topology-q / errfix / order / compare / design
完整 schema 见 `bank/SCHEMA.md`，seed 验证题：SC001 SC002 EN001 CASE-DEMO-10 CASE-D21-1。

### 题目审核流水线（用户强调“题目一样要审核”）
- 每题带 `review: approved | pending | rejected` 字段
- `questions.json` = 已审正式库（刷题/仿真只用 approved）
- `questions.pending.json` = 待审队列（生成器输出到这里）
- web-app → **审核 Review** Tab 逐题：✓ 批准 / ✗ 驳回 / ✎ 改答案
- 审毕点“将已批题归入 questions.json” → 导出 → 覆盖 bank/ → commit
- 题库顶栏实时显示“已审题量”+ 审核 Tab 红点 badge 显示 pending 个数

### 费曼模式核心（用户强调"看是否理解到位"）
- **understanding_points**：每概念拆 3-8 个语义点，每点 patterns 支持同义词/中英缩写/正则任一命中
- **misconceptions**：典型误区触发词表，用户讲出错误论断即扣分并弹纠正
- **三步强化**：Step 1 口诀 → Step 2 SVG 图示 → Step 3 标准讲解 + 重答
- 内置 SYNONYM 表把常见关键词自动扩展（如 "Hello"→["hello","hello间隔","10 秒"]）

### 数据持久化
- sql.js WASM 载入 `db/exam.sqlite`
- 每次答题 → `attempts / mastery / feynman_log / sessions`
- SM-2 简化版排下次到期日
- 右下"保存进度"导出 .sqlite → git push 换电脑 pull

## 交付状态

- ✅ MVP 骨架 + 4 Tab + 数据加载
- ✅ SQLite 建表 + 三级降级
- ✅ 刷题闭环（每日 15/40 · 专项 · SM-2 · 错题 · 复述）
- ✅ 费曼 v2 语义点 + 误区 + SVG
- ✅ Track 雷达图 + 考点矩阵 + 错题本
- ✅ Loop SM-2 到期 + 高频强推
- ✅ 仿真考试（科一 75 题 120 min · 科二 case-mother 120 min · 答题卡）
- ✅ 案例配置默写训练器
- ✅ audit-coverage.js 已跑通
- ✅ fill-gaps.js + 审核 Review Tab 已就绪
- ✅ 首批 36 题写入 `questions.pending.json`（10 个高频考点）·已全部批准入库
- ✅ sql.js 本地化（vendor/），完全离线可用
- ✅ **v3 题型升级**：
  - 科一 3 型：`choice` · `scenario-choice` · `cloze-en`
  - 科二两级：`case-mother` 容器 + 10 小问 `cli-blank/param-blank/pool-choice/calc/essay/topology-q/errfix/order/compare/design`
  - 5 道 seed 验证题入库：SC001 SC002 EN001 CASE-DEMO-10 CASE-D21-1（10 小问盖全 10 型）
  - 完整 schema 见 `bank/SCHEMA.md`
- ⏳ Day21 试题二/三/四 → case-mother 转化
- ⏳ Day23-29 题库按新题型重新归类导入

## 用户反馈机制

看到考点定义或题目不对：
- "P-XXX 频率应该改中频"→ 我改 coverage.json 重跑审计
- "G-XXX-001 题目偏题/答案错"→ 直接驳回或删除
- "少 XX 考点"→ 我补进 coverage
- "下一批补 XX 主题"→ 我在 question-bank.json 里追加事实卡
