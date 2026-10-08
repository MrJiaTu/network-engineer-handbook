# network-engineer-handbook

> 2026 年网络工程师（软考中级）备考手册 · 考试日 **2026-10-24**

## 项目结构

```
.
├── _Coze_Drive_..._网工规划包_20260924/   从 Coze 迁出的原始备考包（43 份 Markdown/HTML/图片）
└── web-app/                                答题交互系统（单文件 SPA）
    ├── index.html                          主应用 · 4 步循环：费曼 → 刷题 → 记录 → 反馈
    ├── bank/
    │   ├── coverage.json                   92 个考纲考点 + 频率标签（高/中/低频）
    │   ├── questions.json                  135 道题（选择题+案例填空）
    │   ├── concepts.json                   31 个费曼概念（含语义点+误区+SVG 引用）
    │   ├── svgs.json                       11 张 SVG 图示
    │   └── audit-report.md                 覆盖率审计报告
    ├── db/
    │   └── exam.sqlite                     用户答题记录（sql.js 载入）
    └── tools/
        ├── audit-coverage.js               频率规则校验 + 缺口审计
        ├── import-questions.js             Markdown 真题 → JSON 导入器
        ├── gen-concepts.js                 批量生成 concepts.json
        └── repair-encoding.js              修 JSON 编码
```

## 快速开始

```bash
# 在任意电脑（本机 / Qoder / 别的机器）
git clone https://github.com/MrJiaTu/network-engineer-handbook.git
cd network-engineer-handbook/web-app

# 因为浏览器 file:// 禁止 fetch JSON，需要起一个静态服务器
python -m http.server 8000
# 或 npx serve
# 浏览器打开 http://localhost:8000/
```

## 频率规则（写入 coverage.json meta）

| 频率 | 模块题量 | 每考点保底题数（×1.5）| 目标正确率 |
|---|---|---|---|
| **高频** | ≥ 6 题 | **8** 题 | **100%** |
| **中频** | 3-5 题 | **5** 题 | **90%** |
| **低频** | ≤ 2 题 | **2** 题 | **80%** |

> 基线题量（高频 5 / 中频 3 / 低频 1）按你要求 **×1.5**，覆盖更密。审计脚本 `tools/audit-coverage.js` 每次跑都会列出缺口，作为继续出题的依据。

## 四步循环

### 1. 费曼 Teach
系统提问一个概念，你用自己的话解释。**评分基于是否理解到位，不是关键词计数**：
- 每个概念拆成若干 **understanding_points**（语义理解点），每个点允许**同义词/中英文/正则**任一命中即算懂
- 每概念定义 **misconceptions**（典型误区触发词），一旦你说出错误论断 → 扣分 + 弹纠正
- 得分 <75% 触发三步强化：**Step 1 口诀 → Step 2 SVG 图示 → Step 3 标准讲解 + 重答**

### 2. 刷题 Quiz
- **每日 15/40 题**（工作日/周末自动切换，按 30 天冲刺计划铁律）
- **专项突破**：按模块/频率/G-非 G 筛选
- **SM-2 到期复习**：间隔重复队列
- **错题重刷**：一键把错题本过一遍
- 每题答完立即反馈；答错且非 G 字典时要求你复述（写入 localStorage 复述本）

### 3. 记录 Track
- 6 大薄弱维度雷达图（网络安全 / VLAN/STP / OSPF / ACL/NAT / 新增技术 / 数据通信）
- 考点达标矩阵（每考点尝试次数、正确率、目标线）
- 未覆盖考点清单

### 4. 反馈 Loop
- SM-2 到期队列
- 高频考点未满分强推（一键打包刷）
- 案例配置默写训练（6 大套路）

### 附加：仿真考试
- 科一 75 题 120 分钟 · 答题卡 + 倒计时 + 交卷判分，复刻官方机考 UI
- 科二 案例配置 120 分钟
- 交卷后按模块统计正确率

## 数据持久化

- **首选**：`db/exam.sqlite` 通过 sql.js WASM 加载，每次答题 `INSERT INTO attempts / mastery`
- **降级**：SQLite 加载失败 → localStorage JSON 增量
- **同步**：右下角"💾 保存进度" → 下载 `exam.sqlite` → 覆盖 `web-app/db/exam.sqlite` → `git commit + push` → 换电脑 `git pull` 即恢复

## 出题来源优先级（spec.txt 定）

官方考纲 → 第 6 版教材 → RFC → IEEE → 华为文档。生成题目在 `source` 字段打 `"generated"` 标记便于人工复核。

## 30 天冲刺进度（截至 2026-10-08）

- ✅ 迁移 Coze 备考包入仓
- ✅ 建答题交互系统骨架 + 频率规则
- ✅ 导入 Day21 全套 75 题 + Day23 精选 15 题 + 命令速查卡 15 案例 = **135 题**
- ✅ 31 个费曼概念 + 语义点 + 误区 + SVG 图示
- ✅ audit-coverage.js 跑通，输出缺口报告（489 题待补）
- ⏳ 出题补齐高频考点缺口（8 个）
- ⏳ 10/10-11 周末集中真题循环
- ⏳ 10/19 起切"收口模式"：只推错题 + 高频口诀 + 案例模板

## 换电脑继续（在 Qoder 里打开）

```bash
git clone https://github.com/MrJiaTu/network-engineer-handbook.git
# Qoder → 打开该目录 → 在 web-app 起 http.server → 浏览器打开
```
