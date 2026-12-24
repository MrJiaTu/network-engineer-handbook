# network-engineer-handbook

网络工程师（软考中级）备考仓库，对齐**现行《网络工程师考试大纲》（2024 年审定通过，2025 上半年起施行）与《网络工程师教程（第 6 版）》**口径。

本仓库以模块化系统 [`wangong-sprint/`](./wangong-sprint/) 为当前主力工程；[`web-app/`](./web-app/) 为早期单文件答题系统，保留作离线单文件练习入口及其只读上游题库来源。

> **考期与成绩口径**：默认目标考期为 **2027 年上半年**（暂定 `2027-05-22 14:30`，以软考办批次通告与准考证为准）。首页默认展示**备考倒计时 + 四阶段备考路线**；把考期改为过去日期（如 `2026-10-24T14:30`）会自动进入「考后复盘」视图并支持录入本人真实成绩。**系统不预填、不生成任何虚假考试分数或诊断记录。**

> **为什么大纲标 2024 而不是 2026/2027**：中级「网络工程师」现行考纲是 **2024 年审定通过、2025 年上半年起正式启用**的版本，配套第 6 版教程，2026 年考试仍沿用；“2024”是审定年份而非启用年份。截至 2026-12-23，中国计算机技术职业资格网尚未发布中级网络工程师 2026/2027 新审定大纲（高级「网络规划设计师」2026 启用 2026 审定版新大纲属另一资格，勿混淆）。界面统一标注 `现行考纲 · 2025 起施行 · 第 6 版教程`，后续官方若发布新纲以官方通知为准。

## 访问与部署

- **自有服务器主站（已正式上线）**：<https://wg.jingzheji.cn/>
  - 架构：自有域名子域（不影响根域「惊蛰记」及其他子域站点）+ 服务器现有 Caddy 自动 HTTPS（Admin API 热加载配置，零停机切换，主进程 PID 不变）+ systemd 守护的本地同步后端（`server/sync-server.mjs` 复用同一份 `functions/handler.mjs`，数据以原子写入方式存于服务器本地文件，不依赖第三方云数据库）。
  - 发布与线上验收：版本目录原子切换 `current` 符号链接；部署后自动跑严格 TLS（证书链校验）+ 真 Chrome 线上验收（核对 PWA 新哈希缓存、同步健康检查 `ok:true`、音频 ASR 徽标、0 `pageerror`）。
  - 部署手册、安全护栏与回滚说明见 [`wangong-sprint/deploy/README.md`](./wangong-sprint/deploy/README.md)。
- **Qoder Sites 历史备份**：`https://wangong-sprint-rioekvfnrf3.qoder.zone/`（保留旧版界面与数据备份，不再默认推送更新；平台当前访问范围为公开随机后缀域名，未强制 Qoder 登录）。
- **同步码即密码**：主站默认公开静态页面、同步靠 12 位同步码隔离；任何持有同一 12 位同步码的人都能读写该码对应的学习进度。**请勿把个人同步码发在公开仓库、公开网页或群聊中。** 仓库只放代码与公开题库，不含任何真实个人学习进度数据。需要整站密码门禁时可在本地 `.env` 配置 `WANGONG_SITE_PASSWORD`（bcrypt 哈希写入 Caddy Basic Auth）后重新部署。

## 两套系统怎么选

| 对比项 | `wangong-sprint/`（主力，推荐） | `web-app/`（早期单文件系统） |
|---|---|---|
| 形态 | 模块化 ES Modules + Python 可复现构建管线 + PWA | 单文件 `index.html` SPA + 本地化 SQLite(WASM) |
| 核心场景 | 知识图谱清单、12/36 题诊断、均衡打乱刷题、案例闭卷防覆盖、真倒计时严格评分模拟考、考后真实成绩复盘、跨设备同步 | 费曼概念讲解与误区评分、题库逐题审核（Review）、高频×1.5 保底覆盖审计、离线单文件刷题 |
| 题库角色 | 读取 `web-app/bank/` + 精修补题，产出独立 `data/*.json` 与 `dist/` | `web-app/bank/` 的维护者与上游数据源 |
| 同步方式 | 12 位同步码 + `rev` 乐观锁 + CRDT 式状态合并（支持自有服务器或 Qoder Function） | 本地 SQLite 文件（手动导出/拷贝） |
| 构建依赖 | Python 3.10+（构建主体仅用标准库）+ Node 18+（测试与同步服务） | 无需构建，任意静态 HTTP 服务即可运行 |

## 仓库结构

```text
.
├── wangong-sprint/                       【主力】模块化网工冲刺台（由主工程 git archive 干净导出，源码与构建产物分离）
│   ├── src/                              前端源码（index.html / app.css / sw.js 模板 / js/core/*.js / js/pages/*.js）
│   ├── scripts/                          Python 构建与数据脚本（build_all.py 单一入口、题库均衡幂等构建、SW 内容哈希版本化）
│   ├── data/                             规范数据产物（questions / knowledge / diagnostic / cases / plan / audio.json 等，已入库）
│   ├── public/                           原样拷贝的静态资源（icons/、已验收音频 audio/*.mp3）
│   ├── functions/                        云同步 Edge Function（index.ts / adapter.mjs / handler.mjs：code/rev 乐观锁、体积上限）
│   ├── server/                           自托管同步后端 sync-server.mjs（零 npm 依赖、原子文件存储、按 IP 限流）
│   ├── deploy/                           自有服务器部署器 deploy_remote.py、systemd unit、Caddy 模板与部署手册
│   ├── tests/                            pytest（53 项）+ node:test（45 项）+ 真浏览器 E2E（14 项 + 自托管同步/Caddy 集成 + 线上验收）
│   ├── docs/                             设计与整改记录
│   └── README.md                         完整口径说明、ASR 实测表、同步安全边界与运维命令
├── web-app/                              早期单文件答题系统（同时作为主力系统的上游题库，bank/ 数据保持只读引用）
│   ├── index.html                        单文件 SPA
│   ├── GUIDE.md                          使用指南（已标注版本定位）
│   ├── STATUS.md                         2026-10-08 历史状态快照（已标注版本定位）
│   ├── bank/                             上游题库与费曼概念池（questions.json、coverage.json、concepts.json、SCHEMA.md 等）
│   ├── tools/                            题库审计、导入、扩充与审核流水线脚本（Node.js）
│   └── vendor/                           本地化的 sql-wasm.js / sql-wasm.wasm（离线可用）
├── archive/                              历史备考资料只读归档（不参与主力系统构建或运行）
│   ├── README.md                         归档来源、清单与重复压缩包处置说明
│   └── coze-pack-20260924/               2026-09-24 批次 Coze 备考包（原 _Coze_Drive_... 目录更名迁入，共 42 个文件）
├── shots/                                README 预览截图（主力系统新版 5 张 + 早期系统历史截图 5 张）
└── .gitignore                            忽略 .env*、dist/、work/、.venv、node_modules/、web-app/db/、根目录 *.zip 等
```

## 架构与数据流

```mermaid
flowchart LR
  subgraph upstream["上游与题库维护"]
    BANK["web-app/bank/questions.json 与 coverage.json（只读上游）"]
    WEBAPP["web-app/index.html 单文件刷题与题库审核"]
    TOOLS["web-app/tools 题库导入与覆盖审计"]
    TOOLS --> BANK
    BANK --> WEBAPP
  end

  subgraph build["主力工程构建（wangong-sprint/scripts）"]
    CURATED["scripts/curated_*.json 精修与核实补题"]
    BUILD["build_all.py 确定性构建与选项均衡打乱"]
    DATA["data/*.json 规范数据"]
    DIST["dist/ 静态产物与哈希化 sw.js"]
  end

  BANK --> BUILD
  CURATED --> BUILD
  BUILD --> DATA --> DIST

  subgraph serve["运行与同步"]
    BROWSER["浏览器 PWA（localStorage 本地优先）"]
    SYNC["functions/handler.mjs 同步规则"]
    QODER["Qoder Function + 云表（备份托管）"]
    SELF["server/sync-server.mjs 自有服务器本地文件存储"]
  end

  DIST --> BROWSER
  BROWSER -->|同源 /functions/v1/app| SYNC
  SYNC --> QODER
  SYNC --> SELF
```

## 快速开始

### 1. 主力系统 `wangong-sprint/`

```bash
git clone https://github.com/MrJiaTu/network-engineer-handbook.git
cd network-engineer-handbook/wangong-sprint

python -m venv .venv
# 依赖只装进虚拟环境，不全局 pip install；构建数据本身只需标准库，跑 pytest 需安装 pytest
.venv/Scripts/python.exe -m pip install pytest        # Windows
# .venv/bin/python -m pip install pytest              # Linux / macOS

# 全链路构建：自动解析相邻 ../web-app/bank，输出 data/ 与 dist/（不重跑 TTS，字节级幂等）
.venv/Scripts/python.exe scripts/build_all.py

# 本地预览构建产物（未挂接 /functions 时前端自动降级本地模式）
.venv/Scripts/python.exe -m http.server 8080 --directory dist
# 浏览器打开 http://127.0.0.1:8080/ （建议用 Chrome/Edge 直接打开，而非 iframe 内嵌预览）
```

上游题库定位规则见 `scripts/upstream_paths.py`：优先找同级 `../web-app/bank`，兼容并列布局 `../repo/web-app/bank`；若把 `wangong-sprint/` 单独拷出到其他目录，请保证题库目录按上述相对位置放置，或调用 `build_bank(..., bank_dir=...)` 显式指定。

### 2. 单元测试与真浏览器测试

```bash
# Python 与 Node 单元测试
.venv/Scripts/python.exe -m pytest tests/py/ -q
node --test tests/js/*.test.mjs

# 自托管同步后端 + 双浏览器上下文双向同步 E2E（使用临时目录测试库，跑完即删）
node tests/e2e/run_selfhost_sync_e2e.mjs

# 主力前端真浏览器 E2E（14 项）
# 独立克隆时可先把 playwright-core 装到本地开发目录 work/pw（已被 gitignore）：
npm install --prefix work/pw playwright-core
node tests/e2e/run_e2e.mjs

# 可选：真实 Caddy 进程集成测试（需本机有 caddy 二进制）
# 下载 caddy 放到 work/caddy/ 下，或设置 CADDY_BIN 指向它后运行：
node tests/e2e/run_caddy_selfhost_e2e.mjs
```

E2E 环境变量覆盖项（跨平台/非默认路径机器适用）：

| 环境变量 | 作用 | 默认值 |
|---|---|---|
| `PLAYWRIGHT_CORE_PATH` | `playwright-core` 模块路径 | 优先 `<项目>/work/pw/node_modules/playwright-core`，否则解析 `playwright-core` 包 |
| `CHROME_BIN` | Chrome / Chromium 可执行文件路径 | Windows 默认安装路径 `C:/Program Files/Google/Chrome/Application/chrome.exe` |
| `WG_SHOT_DIR` | 测试截图输出目录（避免中文路径写盘问题） | 系统临时目录下 `wg-shots/` |
| `CADDY_BIN` | Caddy 可执行文件路径（仅 Caddy 集成测试） | `work/caddy/caddy(.exe)`，找不到则跳过该可选测试 |

### 3. 早期单文件系统 `web-app/`

```bash
cd network-engineer-handbook/web-app
python -m http.server 8000
# 浏览器打开 http://localhost:8000/
```

- 必须用 HTTP 访问（`file://` 下浏览器禁止 fetch 加载 JSON）；`sql.js` 已本地化在 `vendor/`，运行时无需联网或安装 npm 包。
- 详细用法、题型体系与审核流水线见 [`web-app/GUIDE.md`](./web-app/GUIDE.md) 和 [`web-app/bank/SCHEMA.md`](./web-app/bank/SCHEMA.md)。
- 覆盖审计：`node web-app/tools/audit-coverage.js`（会重新生成 `web-app/bank/audit-report.md`）。

## 题库与内容口径

### 上游题库 `web-app/bank/`（只读引用，本次整改未改动题库数据）

实测内存统计（2026-12-23 核对）：

| 项 | 数值 |
|---|---|
| 已审 `approved` 题 | **627**（`choice` 604 · `cli-blank` 10 · `param-blank` 3 · `essay` 2 · `scenario-choice` 2 · `cloze-en` 1 · `case-mother` 5） |
| 考点覆盖 `coverage.json` | **92** 个考点定义 |
| 费曼概念池 `concepts.json` | **71** 条概念 |
| 题型结构 | 科一 3 型（`choice` / `scenario-choice` / `cloze-en`）+ 科二 `case-mother` 容器下的 10 种小问类型 |

题库事实优先级：**官方考纲 → 第 6 版教程 → RFC / IEEE → 厂商（华为）文档**。脚本生成题标 `source: "generated"`，须经 `questions.pending.json` → 网页 Review → `approved` 流水线审核后才进入正式抽题池。

### 主力系统构建后题库（`wangong-sprint/data/`）

| 类别 | 数量 | 说明 |
|---|---:|---|
| 正式四选一 `mcq` | **234**（科一 224 + 案例模块四选一 10） | 选项确定性均衡打乱，正确项分布 **A:58 / B:59 / C:59 / D:58**（消除上游 A 偏斜） |
| 速记卡 `card` | **482** | 只作考点卡，不进入刷题、诊断或模拟考抽题池 |
| 材料多小问 `scenario` / 完形 `cloze` | **2 篇（6 空）/ 1 篇（5 空）** | 受当前上游篇数限制，模拟考全取入卷 |
| 案例母题 `case` | **5** | 科二模拟固定 4 道真题母题 + 1 个十类小问演示母题 |

构建幂等与坏题治理：按题目 ID 排序分四组做 sha256 种子槽位置换（干扰项相对顺序不变），同一输入重复构建产物字节完全一致；上游重复 ID `G-P-CS-CACHE-001` 保留首条、非四选项坏题 `G-P-MGMT-FAULT-052` 隔离，均如实写入 `data/build_report.json` 而不静默丢弃。

## 2027 备考工作台与「工程蓝图」双主题设计

- **默认目标 2027 上半年 + 四阶段路线**（`src/js/core/study-plan.js`，纯函数无副作用、按中国标准时间 UTC+8 日历日计算，不受设备时区影响）：距考期 `>120` 天「基础筑基」、`45–120` 天「强化突破」、`15–45` 天「真题案例」、`1–14` 天「考前收口」、到期后自动转「考后复盘」。首页左侧展示当前阶段任务清单与直达入口，右侧展示四阶段进度步进条；默认暂定考期带「暂定」徽标，修改考期后一键「恢复默认」即可回到暂定基准。
- **「工程蓝图」双主题**：浅色「纸面蓝图」（雾蓝网格底 + 白色卡片 + 钴蓝主色）与深色「墨屏」（深海军蓝底 + 高对比青蓝点缀），全部色彩集中在 `src/app.css` 的 CSS 变量令牌层并按 WCAG AA 对比度调校；顶栏月亮/太阳按钮即时切换，偏好写入 `localStorage` 键 `wg-theme`（本机外观设置，不参与跨设备进度合并），`<head>` 内联脚本首屏前应用主题避免闪烁。
- **考期与题库信息同源一致**：`scripts/build_knowledge.py` 写入 `meta.examDate = 2027-05-22T14:30:00+08:00`、`examName` 带「暂定考期」，`src/js/data.js` 从 `knowledge.meta.examDate` 读取默认时间戳；页脚题库口径为正式单选 **234** 道（科一 224 + 案例模块四选一 10）+ 材料/完形/案例母题，速记卡不进抽题池。
- **跨平台可复现构建**：所有 `scripts/build_*.py` 的 JSON 写出统一指定 `newline='\n'`（Windows 文本模式默认 CRLF 已消除），规范源码统一 LF，因此 Windows 工作树与 Linux `git archive` 导出产出的 `data/*.json` 字节和 `dist/sw.js` 内容哈希缓存名（`wg-sprint-<hash12>`）完全一致。

## 核心正确性设计（为什么这套可信）

- **跨设备合并不丢数据、不复活已删项**：`src/js/core/state-logic.js` 的 `mergeStates` 满足交换律、结合律、幂等；错题清除用最大时间戳墓碑（`wrongCleared`）防复活；SM-2 复习状态由答题事件流水按时间戳确定性重放，与合并顺序无关。
- **闭卷成绩不被看模板后的练习覆盖**：案例最佳成绩只在 `closed: true` 记录中取最高；一旦查看模板、复制模板或展开答案即进入学习模式，必须点「重新闭卷」才再计闭卷；看模板小题不计闭卷命中。
- **模拟考真计时、严评分**：限时 120 分钟显示剩余时间（而非正计时），刷新断点续考，到时或过期回来均自动交卷（记录 `auto: true`）；命令按 ASCII 词边界 + 接口名归一 + 掩码等价（`/26` ≡ `255.255.255.192`）匹配，参数/IP 不做子串 `includes` 误命中，过线严格按 `60%`（75 分制为 45 分）判定。
- **三路可靠导出备份**：优先 `showSaveFilePicker` 直写所选文件；退化到挂载在 DOM 上的 `<a download>` 延迟回收；设置页另有常驻只读 JSON 文本框 + 一键复制（内嵌预览 iframe 受限环境也能手动复制）。连接新同步码前本机会自动留存 `wg-backup-pre-connect-*` 快照。
- **PWA 缓存自动版本化**：`sw.js` 按预缓存资源内容 SHA-256 生成 `wg-sprint-<hash12>` 缓存名，页面/JS/JSON network-first（非 2xx 不写缓存），`/functions/` 与 `/audio/` 不拦截；首次安装不触发刷新循环，版本更新单次刷新。
- **音频按 ASR 实测如实标注**：34 段音频（本地离线 Qwen3-TTS `Uncle_Fu` 男声新正课 `n01`–`n23` 共 23 集覆盖全部 92 考点 + 新口径样集 `b01` + 旧版串讲备查 `a01`–`a10`）全部经本地 `faster-whisper` 回读实测，页面徽标展示真实口播字数偏差与拼音吻合度（23 集正课偏差 0–2.12% 全达标、`b01` 1.97% 标绿、`a01` 6.37% 标黄如实标注未达标）；旧版 `a01`–`a10` 折叠进「旧版串讲备查」，`a11` 因口播写死已过期考期撤入 `archivedItems` 存档（文件保留、不再展示）。不用旧音频冒充新口径成片。完整 23 集实测表见 [`wangong-sprint/README.md`](./wangong-sprint/README.md)。

## 已验证测试证据

以下测试均使用临时数据库或隔离浏览器上下文运行，**不触碰真实云端记录、不写入个人学习数据**：

| 测试层级 | 命令 / 脚本 | 实测结果 |
|---|---|---|
| Python 单元测试 | `.venv/Scripts/python.exe -m pytest tests/py/ -q` | **53 passed**（题库构建、站点构建、音频指标与口播数字归一化、23 集波次与发布门禁、上游路径、部署器纯函数与远端方法完整性、2027 默认考期与全量 JSON 无 CRLF 跨平台写出） |
| Node 单元测试 | `node --test tests/js/*.test.mjs` | **45 pass / 0 fail**（合并代数性质、SM-2 重放、闭卷保护、评分、同步 store、handler、SW vm、自托管服务符号链接启动、`study-plan` 阶段边界矩阵与暂定考期判定） |
| 主力前端真 Chrome E2E | `node tests/e2e/run_e2e.mjs` | **14/14 passed**，0 `pageerror`（默认 2027 倒计时与阶段卡、浅/深主题切换与刷新持久化、考期改期与恢复默认、真 SW 首次安装 `loads === 1`、三路备份落盘一致性、XSS 转义、390px 移动端浅色与深色无横向溢出、1366×680 矮屏笔记本侧栏完整不挤压） |
| 自托管双设备同步 E2E | `node tests/e2e/run_selfhost_sync_e2e.mjs` | **PASS**（两个独立浏览器上下文经自托管后端双向合并同步；设备 B 改为非默认考期 `2027-06-18T09:30` 再回传 A，防止默认值造成的假阳性） |
| 真实 Caddy 进程 E2E | `node tests/e2e/run_caddy_selfhost_e2e.mjs` | **PASS**（真实 Caddy 公开模式与 Basic Auth 模式下静态站与同步接口均通过真浏览器验收） |
| 跨平台可复现构建 | 规范工程工作区与 `git archive` 导出副本分别运行 `scripts/build_all.py` | `data/*.json` 字节与 `dist/sw.js` SW 缓存哈希完全一致 |
| 自有域名线上验收 | `tests/e2e/live_domain_verify.mjs`（由 `deploy_remote.py` 部署后自动执行） | 严格 TLS 证书校验下 `https://wg.jingzheji.cn/` 返回新版 SW 缓存哈希、同步 health `ok:true`、ASR 徽标正确、0 `pageerror`；同机根域「惊蛰记」回归 200 |

## 界面预览（主力系统 `wangong-sprint` · 工程蓝图双主题）

| 今日指挥台 · 浅色「纸面蓝图」（2027 备考视图） | 今日指挥台 · 深色「墨屏」 |
|---|---|
| ![今日指挥台 · 浅色](./shots/sprint-home.png) | ![今日指挥台 · 深色](./shots/sprint-home-dark.png) |

| 知识图谱（16 模块 / 92 考点） | 刷题与错题（均衡打乱选项） |
|---|---|
| ![知识图谱](./shots/sprint-graph.png) | ![刷题与错题](./shots/sprint-practice.png) |

| 音频讲解（ASR 偏差如实标注） |
|---|
| ![音频讲解](./shots/sprint-audio.png) |

<details>
<summary>早期单文件系统 <code>web-app/</code> 历史截图（点击展开）</summary>

| 材料选择题 | 材料选择题（VLSM） | 英语完形 |
|---|---|---|
| ![材料选择](./shots/01-scenario-choice-SC001.png) | ![VLSM](./shots/02-scenario-choice-SC002-vlsm.png) | ![英语完形](./shots/03-cloze-en.png) |

| 案例十小问演示 | 真题案例 D21 |
|---|---|
| ![案例演示](./shots/04-case-mother-demo-10-subq.png) | ![真题案例](./shots/05-case-d21-1-real.png) |

</details>

## 隐私与安全边界（公开仓库必读）

1. **个人学习数据绝不入库**：`web-app/db/`、`*.sqlite`、`dist/`、`work/`、`.env` 均已被 `.gitignore` 忽略。早期文档里“把 `web-app/db/exam.sqlite` commit 并 push 到 GitHub 换机恢复”的做法**已废止**——本仓库是公开仓库，推送个人数据库等于公开全部学习记录。换机请用主力系统的同步码（私下传递）或导出备份 JSON 经私有渠道传输。
2. **凭证只放本地**：服务器 SSH 私钥放在仓库外的 `~/.ssh/`；连接参数只写本地 `.env`（模板见 `wangong-sprint/.env.example`）；站点 Basic Auth 密码在本地做 bcrypt 哈希后才写入远端 Caddy 配置，绝不传明文哈希以外的内容到命令行参数。
3. **前端 XSS 防护**：备注、简答、命令填空等所有用户输入渲染 HTML 前统一经 `esc()` 转义，E2E 已用注入 payload 实测不执行脚本。
4. **同步接口服务端约束**：合法同步码 `^[A-Z0-9]{8,16}$`、状态体积上限 450,000 字符、`rev` 乐观锁防并发覆盖、响应 `cache-control: no-store`；自托管服务仅监听服务器回环地址 `127.0.0.1:8787`，公网只能经 Caddy 反代访问并受按 IP 限流保护。

## 2026-12-23 仓库整改说明

- **历史目录更名归档**：原根目录 `_Coze_Drive_傻妞_所有对话_主对话_长期计划_网工规划包_20260924/` 通过 `git mv` 迁至 [`archive/coze-pack-20260924/`](./archive/coze-pack-20260924/)，保留 Git 重命名记录，文件内容未改动。详见 [`archive/README.md`](./archive/README.md)。
- **去除重复二进制压缩包**：根目录原同名 `.zip`（约 16.4 MB）与解压目录 42 个文件路径完全一致（统一 CRLF/LF 后字节一致），移出版本控制，避免公开仓库重复存放两份相同内容。
- **主力工程干净入库**：`wangong-sprint/` 由开发主工程 `git archive HEAD` 导出，不包含 `dist/`、`.venv/`、`work/`、`.env` 等本地产物或凭证；开发期在本仓库内可直接运行构建与全部单元测试。
- **文档版本定位**：为 `web-app/STATUS.md`、`web-app/GUIDE.md` 添加版本定位说明，`web-app/tools/import-questions.js` 中的示例路径同步更新为归档后的新路径；`web-app/bank/` 题库数据文件保持原样未改。
- **2027 上半年切换、网站重设计与自有域名上线**：默认目标考期改为 2027 上半年（暂定 `2027-05-22 14:30`，支持恢复默认与考后复盘切换），新增 `src/js/core/study-plan.js` 四阶段路线；全站重构为「纸面蓝图 / 墨屏」双主题并统一标注 `现行考纲 · 2025 起施行 · 第 6 版教程`；所有构建脚本 JSON 固定 LF 写出保证跨平台字节级可复现；主力工程经 `git archive HEAD` 重新导出，`shots/` 界面预览更新为新版浅色/深色实拍。

## 文档索引

- 主力系统完整技术口径、同步模型与 ASR 实测表：[`wangong-sprint/README.md`](./wangong-sprint/README.md)
- 自有服务器部署手册（Caddy / systemd / 零停机热加载 / 回滚）：[`wangong-sprint/deploy/README.md`](./wangong-sprint/deploy/README.md)
- 早期单文件系统使用指南与状态快照：[`web-app/GUIDE.md`](./web-app/GUIDE.md)、[`web-app/STATUS.md`](./web-app/STATUS.md)
- 题库 Schema 与审计报告：[`web-app/bank/SCHEMA.md`](./web-app/bank/SCHEMA.md)、[`web-app/bank/audit-report.md`](./web-app/bank/audit-report.md)
- 历史资料归档说明：[`archive/README.md`](./archive/README.md)
