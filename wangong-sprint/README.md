# 网工冲刺台 · 网络工程师（中级）备考系统

主站地址（自有服务器，已上线并通过严格 TLS + 真 Chrome 线上验收）：**https://wg.jingzheji.cn/** （部署方式见「部署到自有服务器」；旧 Qoder Sites 地址 `https://wangong-sprint-rioekvfnrf3.qoder.zone/` 仅作历史备份版本）

> **访问范围说明**：主站默认未开启 Basic Auth（`WANGONG_SITE_PASSWORD` 留空即公开可访问静态页），跨设备同步数据真正的保护是 **12 位同步码保密 + 服务端乐观锁 + 同步接口限流**。如需整站密码门禁，在 `.env` 设置 `WANGONG_SITE_PASSWORD` 后重新执行部署即可（本地 bcrypt 哈希后写入 Caddy 配置）。旧 Qoder 站平台侧 `access_mode` 为 `public`，本项目未擅自修改。

## 当前状态与定位

- **默认目标考期**：`2027-05-22T14:30:00+08:00`（**2027 上半年暂定考期**，以软考办批次通告与准考证为准；`src/js/core/study-plan.js` 中 `DEFAULT_EXAM_ISO` 与 `scripts/build_knowledge.py` 同步维护）。首页默认进入**备考工作台视图**（大倒计时 + 四阶段路线「基础筑基 → 强化突破 → 真题案例 → 考前收口」按剩余天数自动切换 + 当前阶段任务清单）。在「同步与设置」修改考期（含「恢复默认」回到暂定考期）后顶栏、首页与路线立即重算。
- **考后复盘与真实成绩保留**：若把考期设为已过去的日期（例如 `2026-10-24T14:30`），首页自动切为**考后复盘视图**（显示“考期已过”，不会永远卡在“考试中”或强制停留在抢救页）。真实成绩在「同步与设置 → 考后真实成绩与复盘」（或首页考后卡片按钮）录入：两科 0–75 分校验（越界拒绝保存、不覆盖已存成绩），45/75 判双科过线，自动保存到本地、纳入导出备份与同步合并。**工具不会替用户编造或预填任何真实考试分数。**
- **现行考纲口径**：采用《网络工程师考试大纲》（**2024 年审定通过，2025 上半年起施行**，2026 年继续沿用）与《网络工程师教程（第 6 版）》。“2024”是审定年份而非启用年份；官方尚未发布中级网工 2026/2027 新审定大纲（高级「网络规划设计师」2026 换新纲是另一资格）。界面统一标注 `现行考纲 · 2025 起施行 · 第 6 版教程`，避免误解为过期大纲。
- **「工程蓝图」双主题**：浅色「纸面蓝图」（默认）与深色「墨屏」双主题，全部颜色走 `src/app.css` CSS 变量令牌（对比度按 AA 调校）；顶栏 `#themeToggle` 一键切换并记忆在 `localStorage` 键 `wg-theme`（本机外观偏好，不进入同步合并状态），`src/index.html` `<head>` 内联脚本首屏前写入 `data-theme` 防闪烁，`<meta name="theme-color">` 与 PWA `manifest.webmanifest` 同步适配。
- 抢救模式需要 `settings.rescueMode === true` 且当前时间未超过生效考期才会自动接管首页；也可在设置页手动开关。
- 在 Qoder Desktop 内嵌预览面板（iframe）中打开时，页面顶部会显示提醒条：预览容器的数据可能只留在本容器、下载/云同步受限。请用 Chrome/Edge 直接打开站点使用同步与导出。

## 功能与数据口径（真实数字）

知识图谱：**16 个模块、92 个考点**（`data/knowledge.json`），三态清单（未掌握/模糊/已掌握）。

题库与抽题（`scripts/build_questions.py` → `data/questions.json`，构建报告 `data/build_report.json`）：

| 类别 | 数量 | 用途与边界 |
|---|---|---|
| 正式四选一 `mcq` | **234**（科一 224，案例模块四选一 10） | 正确选项全局分布 **A:58 / B:59 / C:59 / D:58**（上游原本 A 偏 221/604 已消除） |
| 速记卡 `card` | **482** | 只作考点卡，**不进**刷题、诊断或模拟考抽题 |
| 材料多小问 `scenario` | **2**（共 6 空） | 模拟科一全取入卷（题库目前仅这 2 篇） |
| 英语完形 `cloze` | **1**（5 空） | 模拟科一全取入卷（题库目前仅这 1 篇） |
| 案例母题 `case` | **5**（`CASE-D21-1..4` + 演示 `CASE-DEMO-10`） | 科二模拟固定 4 道母题（二刷受记忆影响）+ 1 个十类小问演示 |
| 科二专项 drill `drill` | 15 | 留在数据层，不混入科一刷题池 |

- 题库来源：上游 `web-app/bank/questions.json`（只读，未改动上游题库数据；`scripts/upstream_paths.py` 自动解析相邻 `../web-app/bank` 或 `../repo/web-app/bank`）+ 精修 `scripts/curated_questions.json`（56 道）+ 核实补题 `scripts/curated_extra_2026_12.json`（58 道）。
- 上游重复 ID `G-P-CS-CACHE-001` 保留首条并记入报告；非 4 选项坏题 `G-P-MGMT-FAULT-052` 隔离并记入报告，不静默丢弃或放行。
- 选项打乱是**确定性且幂等**的：按 ID 排序分四组，用 sha256 种子对目标 `ABCD` 槽位做均衡置换，干扰项保持相对顺序；重复构建同一文件字节完全一致。

诊断：

- 12 题快速摸底 / 36 题按模块配额抽样（`scripts/build_diagnostic.py` 固定随机种子，**只抽 `kind=='mcq'` 且 `subject==1` 的非案例题**，绝不混入速记卡）。
- 科二配置诊断 6 道命令填空：默认 **12 分钟真倒计时**，到 0 自动提交；输入存 `sessionStorage`，刷新可继续；点「看模板」的小题标记 `已看模板` 且不计闭卷命中（`closedPassed/closedTotal` 与总命中 `passed/total` 分开统计），且不会覆盖案例页已有的闭卷最佳成绩。

刷题与错题：

- 普通模式抽科一 224 题池；按考点/按模块刷使用全部正式四选一题池。
- 错题本由答题流水与书签共同决定，带**删除时间戳墓碑**（`wrongCleared`）防止跨设备合并后复活。
- 「加入错题」按钮调用 `bookmarkWrong`：只写错题书签，**不伪造答题流水、不拉低正确率、不改 SM-2 复习状态**。
- SM-2 状态由答题流水按事件时间戳确定性重放，多设备合并顺序无关。

案例默写（`data/cases.json` 9 套：基础 6 套 + 加练 DHCP/防火墙/BGP 3 套）：

- 只按关键命令 token 匹配，使用 ASCII 词边界（`vlan 10` 不会误中 `vlan 100`）。
- **闭卷最佳独立保留**：`cases[id]` 汇总在所有 `closed: true` 记录中取最高命中率（同命中率取绝对值更高、时间更晚者），看模板后的低分练习不会覆盖闭卷过关。
- 防作弊锁：一旦点「先学/看模板」「复制模板」或提交检查后展开参考答案，本次即进入学习模式；必须点「重新闭卷」清空重测，再次提交才记为 `closed: true`。

全真模拟（`src/js/core/exam-core.js` + `grading.js` + `pages/exam.js`）：

- 科一 75 空 = 按模块配额随机抽 64 道科一正式单选（各模块池均 ≥ 配额，足额抽取）+ 材料 6 空 + 完形 5 空，限时 **120 分钟真倒计时**（显示“剩余 m:ss”而非正计时）。
- **断点续考**：试卷快照与答案存 `sessionStorage`，刷新恢复同一份卷与已选答案。
- **到时自动交卷**：页面计时到 0 立即自动交卷（不弹阻塞确认框）；若切走再回来时发现已过期，加载时直接自动交卷；交卷记录 `auto: true/false`。
- 考试中不显示答案提示；交卷按钮随时可见（手动交卷弹本站自定义确认框，已答空计数按真实空位计算）。
- 评分与过线（`src/js/core/grading.js`）：
  - 命令 token：边界正则 + 接口名归一（`g0/0/1`、`GigabitEthernet 0/0/1` → `ge0/0/1`）+ `vlanif10 ≡ vlanif 10` + 掩码等价（`/26`、`26`、`255.255.255.192`）。
  - 参数/计算空：精确匹配与等价掩码换算，**不做 IP/数字子串 `includes` 误命中**。
  - 改错题按具体 IP/接口/错因匹配，不用 6 字前缀糊弄。
  - 排序题按每项正确序号比对；简答题按关键词组（带边界）命中组数比例给分。
  - 过线判定严格按 `score / full >= 45/75`（60%）比例；满分非 75 的演示卷按 60% 折算参考线并明确提示。

## 跨设备同步与备份模型

纯逻辑核心在 `src/js/core/state-logic.js`（无 DOM、无 `Date.now()`/`Math.random()` 副作用），`src/js/store.js` 负责 IO 适配：

- **状态版本 v2**：`attempts` 流水（上限 `CAP_ATTEMPTS=3000`）、`caseAttempts` 流水、`wrongAdded`/`wrongCleared` 最大时间戳墓碑、`planChecks`/`checklist` 带 `*Meta` 时间戳的按键 LWW、`settings` 带 `settingsMeta` LWW（含 `examDate`、`rescueMode`、`autoSync` 等）、`realExamHistory` 按 `examDate` 去重取最大 `ts`。
- `mergeStates` 满足**交换律、结合律、幂等**，入参不被修改；所有派生字段（`qstate`、`wrong`、`cases`、`realExam` 等）由合并后日志确定性重算，已删除错题不会复活、SM-2 不会回退。
- **客户端串行同步**：`pushCloud` 与 `pullCloud` 各自串行排队；`cloudRev` 按同步码持久化到本地存储（不因为合并状态归零而带旧 `rev=0` 盲推）。遇到 409 冲突拉取云端合并后重推。
- `load` 使用 **POST body 传 `code`**（服务端兼容旧 GET），同步码不出现在 URL 查询串里。连接新同步码前会在本机 `localStorage` 留一份 `wg-backup-pre-connect-*` 快照，拉取失败不会盲目覆盖。
- 「清空进度」是重置本机状态，若云端版本号匹配且自动同步开启会用空进度覆盖云端（确认弹窗已如实写明，不会含糊承诺“合并墓碑删除所有云端历史”）。
- **三路可靠备份**：① 支持时优先调 `window.showSaveFilePicker` 直接写所选磁盘文件（用户取消另存为不强制弹下载）；② 退化到挂载到 `document.body` 的 `<a download>`（延迟回收 URL，不会一瞬移除导致浏览器拦截）；③ 设置页常驻 `<textarea readonly>` 全文 JSON + 一键复制按钮，内嵌预览面板里也能手动全选复制。E2E 已验证禁用 `showSaveFilePicker` 后下载事件落盘文件与文本框/剪贴板 JSON 均可解析且内容一致。

同步后端安全边界（如实说明）：

- **主站当前后端**：自有服务器 `server/sync-server.mjs`（直接复用 `functions/handler.mjs` 校验与合并协议 + 本地 JSON 原子写文件 `/var/lib/wangong-sync/study_state.json` + 按 IP 限流 + `rev` 乐观锁），由 systemd `wangong-sync.service` 以低权限用户 `wangong` 运行，只监听 `127.0.0.1:8787`，不直接暴露公网端口，由 Caddy 将同源 `/functions/*` 反代过去。
- 旧 Qoder 备份站后端：`functions/index.ts` → `adapter.mjs` → `handler.mjs`（Qoder Sites Edge Function + Supabase 表 `study_state`）。
- 持有同一 12 位同步码的人即可读写该码对应记录（匿名函数凭证由平台网关注入），所以**同步码等同访问密码，不要公开发送或贴进公开网页**。换码前本机会自动留合并前快照。
- 服务端限制：合法码 `^[A-Z0-9]{8,16}$`、状态体积上限 450,000 字符（客户端 440,000 先拦截）、`rev` 乐观锁防并发覆盖、响应 `cache-control: no-store`。
- 所有用户输入（备注、简答、命令填空）渲染到 HTML 前都经 `esc()` 转义；E2E 用 `<img src=x onerror=...>` 实测备注、考后成绩和科二作答结果页均无脚本执行。

## PWA 缓存与离线行为

- `src/sw.js` 是构建模板；`scripts/build_site.py` 对所有预缓存文件（HTML/CSS/JS/core JS/白名单 JSON/小图标）的内容算 SHA-256，生成缓存名 `wg-sprint-<hash12>` 并注入精确预缓存清单 `PRECACHE`，最后写 `dist/sw.js`。
- 代码、样式、JSON 与页面导航采用 **network-first + 离线缓存回退**：在线永远先拿最新网络版本，**非 2xx 响应绝不写入缓存**；离线打开深层导航回退缓存的 `index.html`。
- `/functions/` 同步接口与 `/audio/` 音频流**不进入 Service Worker 拦截**（防同步串号/旧响应，保留 `<audio>` 原生 Range 流）。
- 新版本激活时 `skipWaiting` + 清旧 `wg-sprint-*` 缓存 + `clients.claim()`；前端 `controllerchange` 仅在页面已有控制器（版本更新）时用 `refreshing` 单次刷新，首次安装不刷新（E2E 断言首次访问 `loads === 1` 且无刷新循环）。

## 音频：真实 ASR 验收结果与新口径样集

既定新口径：**7 分钟 4 个考点块（约 1500–1600 音节）、“触发词→答案”（答案句 ≤28 字）、零 A/B/C/D 自测选项、零禁词废话（接下来/我们来看/非常重要/总结一下/这一集）、语速 200–230 音节/分（汉字+数字+大写字母估算）、成片 ASR 回读字数偏差 ≤3%**。

2026-12-23 用本地 `faster-whisper-small`（CPU int8、`local_files_only=True`、≤38 秒重编码切片、`wave`+`numpy` 直接解码绕开 PyAV 版本不兼容）对旧 11 集逐段实测，结果写入 `data/audio_asr.json` 并合入 `data/audio.json` 展示在音频页徽标（音频页点开文稿可见完整验收参数）：

| 音频 | 实测时长 | ASR 字数偏差 | ≤3% 字数口径 | 备注 |
|---|---:|---:|---|---|
| a01 子网 | 169.1s (2.82分) | **6.37%** | 未达标 | 语速估算 260.4/分偏快 |
| a02 OSPF | 188.1s (3.13分) | 1.46% | 达标 | 时长约 3 分钟 |
| a03 VLAN/STP | 174.7s (2.91分) | 2.57% | 达标 | 时长约 3 分钟 |
| a04 ACL/NAT | 141.2s (2.35分) | **3.48%** | 未达标 | 时长与字数偏差均不达新口径 |
| a05 密码学 | 150.5s (2.51分) | 0.32% | 达标 | 时长约 2.5 分钟 |
| a06 防火墙/IPSec | 150.2s (2.50分) | 0.15% | 达标 | 时长约 2.5 分钟 |
| a07 TCP/UDP | 155.1s (2.58分) | 1.83% | 达标 | 语速估算偏快 |
| a08 数据通信 | 138.4s (2.31分) | 1.72% | 达标 | 时长偏短 |
| a09 管理/新技术 | 170.8s (2.85分) | 1.96% | 达标 | 语速估算略高 |
| a10 科二套路 | 161.7s (2.69分) | 2.54% | 达标 | 语速估算偏慢 159.6 |
| a11 最后一课 | 144.6s (2.41分) | 0.17% | 达标 | 时长偏短 |
| **b01 新口径样集** | **427.8s（7.13 分）** | **1.97%（整片实测）** | **达标** | 4 块、触发词→答案、零选项零废话，语速估算 **214.6/分**（TTS 档位 `-15%`） |

诚实补充说明：

- 旧 11 集文稿里零禁词、零 A/B/C/D 自测（之前误判的 `P/A`、`四 B 五 B` 是 RSTP 与编码术语，判定规则已修正并有单测）。它们的真正短板是**普遍只有 2.3–3.1 分钟（约为目标 7 分钟的四成）且语速估算多数不在 200–230 区间**。因此页面把旧集标为 `旧版串讲`、新样集标为 `新口径样集`，没有为旧集重制配音冒充新口径。
- `b01` 的整片（用户实际播放的 `b01.mp3`）按 38 秒切片实测偏差 **1.97% ≤3%**，通过既定硬门槛；另按自然考点块单独切片复测，四块偏差分别为 **3.94% / 0.00% / 1.85% / 1.55%**（固定秒数切片在句中切字会带来 ±1~2 字边界误差），这组逐块数字也如实展示在文稿弹窗里，不藏。
- 重跑 `build_all.py` 不会重新生成语音、不会冲掉 `audio_asr.json` 或 `audio_extra.json`；`audio.json` 只内嵌紧凑 ASR 摘要，不塞整段识别原文。

## 工程目录与可复现构建

```
wangong-sprint/
  src/                  # 前端源码（index.html, app.css, sw.js 模板, js/core/*.js, js/pages/*.js）
  public/               # 原样拷贝到产物的静态资源（icons/, audio/*.mp3）
  data/                 # 规范数据源产物（questions/knowledge/diagnostic/cases/plan/audio.json 等）
  functions/            # 云同步 Edge Function（index.ts + adapter.mjs + handler.mjs）
  server/               # 自有服务器同步后端（复用 handler.mjs + 本地原子文件存储 + 限流，零 npm 依赖）
  deploy/               # 自有 Caddy 服务器部署器、systemd unit、Caddy 站点块模板与手册（deploy/README.md）
  scripts/              # 数据与站点构建脚本（Python）
  tests/
    py/                 # pytest：题库构建、站点构建、音频指标、上游路径、部署纯函数、2027 考期与跨平台 LF（28 项）
    js/*.test.mjs       # node:test：评分、状态合并、模拟组卷、store 同步、handler、SW vm、自托管服务、备考阶段路线（45 项）
    e2e/run_e2e.mjs     # 真 Chrome + playwright-core 端到端（14 项）
    e2e/run_selfhost_sync_e2e.mjs  # 自托管同步后端 + 两个独立浏览器上下文双向同步 E2E
    e2e/run_caddy_selfhost_e2e.mjs # 真实 Caddy 进程（公开 + Basic Auth）+ 同步后端 + 真浏览器 E2E（需 CADDY_BIN 或 work/caddy/caddy）
  dist/                 # 构建输出（.gitignore 忽略，部署 webDirectory="dist"）
  .venv/                # Python 虚拟环境（依赖只装这里，不全局 pip install）
```

Python 依赖只用 `.venv/Scripts/python.exe`（已装 `edge-tts`、`faster-whisper`、`pytest` 等；补依赖用 `uv pip install --python .venv/Scripts/python.exe ...`）。E2E 默认使用 `work/pw/node_modules/playwright-core`（开发期目录，已 gitignore；不存在时回退到可解析的 `playwright-core` 包）与本机 Chrome，可用环境变量覆盖：`PLAYWRIGHT_CORE_PATH`（`playwright-core` 路径）、`CHROME_BIN`（Chrome/Chromium 可执行文件路径）、`WG_SHOT_DIR`（截图目录，默认系统临时目录下 `wg-shots/`）。

常用命令（在 `wangong-sprint/` 下执行）：

```bash
# 1) 全链路构建（不重跑 TTS；JSON 固定 LF 写出，Windows 工作树与 git archive 导出字节级一致）
.venv/Scripts/python.exe scripts/build_all.py

# 2) 单元测试
.venv/Scripts/python.exe -m pytest tests/py/ -q
node --test tests/js/*.test.mjs

# 3) 真浏览器 E2E（自带本地静态服务器与 iframe 预览页；SW 功能单独有真注册测试）
node tests/e2e/run_e2e.mjs

# 4) 只本地预览构建产物（不含云端 /functions 时自动本地模式）
.venv/Scripts/python.exe -m http.server 8080 --directory dist

# 5) 自托管同步后端测试与双设备端到端（使用临时目录测试库，跑完即删）
node --test tests/js/selfhost-server.test.mjs
node tests/e2e/run_selfhost_sync_e2e.mjs
# 可选：本地下载 Caddy 到 work/caddy/ 后运行真实 Caddy 进程集成测试（含 Basic Auth 模式）
node tests/e2e/run_caddy_selfhost_e2e.mjs
```

## 部署到自有服务器（默认主路径）

自有服务器与域名已切换为主托管目标并**已正式上线**（`https://wg.jingzheji.cn/`；Qoder Sites 保留旧版本作备份，不再默认推送更新）。完整步骤、安全护栏与回滚见 [deploy/README.md](deploy/README.md)。

- **目标架构**：`wg.jingzheji.cn`（不碰根域现有「惊蛰记」站点及其他子域）+ 服务器现有 `jingzhe-caddy` 自动 HTTPS + systemd 守护的本地同步后端（`server/sync-server.mjs` 直接复用 `functions/handler.mjs`，数据落服务器本地文件 `/var/lib/wangong-sync/study_state.json`，不依赖 Qoder/Supabase）。
- **前端零改动**：前端 `store.js` 调用同源相对路径 `/functions/v1/app`，Caddy 把 `/functions/*` 反代到本机 `127.0.0.1:8787` 即可自动开启跨设备云同步。
- **零停机发布护栏**：不动系统自带 `/usr/bin/node`（另装 `/opt/wangong-node22`）；Caddy 配置先在 `/etc` 旁路候选文件用 `caddy validate` 离线校验，备份后原子替换磁盘文件，再调本机 Admin API `127.0.0.1:2019/load` 热加载（**绝不 restart `jingzhe-web.service`**），校验 Caddy 主进程 PID 不变、原有全部 `host` 站点集合不减少、根域「惊蛰记」回归 200，任一失败自动回滚配置；静态目录用 `current` 符号链接原子切换版本目录。
- **凭证纪律**：部署凭证只写本机 `.env`（已 gitignore，仓库提供无密钥模板 `.env.example`）；SSH 私钥放在仓库外 `~/.ssh/`（不在命令行参数里传密码）；Basic Auth 密码在本地做 bcrypt 哈希后才写入远端配置。
- **命令**（先装 `.venv` 内 `paramiko`）：

```bash
.venv/Scripts/python.exe deploy/deploy_remote.py --check   # 只读盘点服务器
.venv/Scripts/python.exe deploy/deploy_remote.py --deploy  # 构建+部署+严格 TLS 与真 Chrome 验收
```

单独重建音频清单（合并样集与 ASR 审计结果）：

```bash
.venv/Scripts/python.exe scripts/build_audio_manifest.py
.venv/Scripts/python.exe scripts/build_site.py
```

如果将来用户决定重制其余旧音频，再跑 `scripts/audio_sample_b01.py` 同款流程（结构检查 → TTS → 语速标定 → 成片 ASR ≤3% 硬门槛，不达标抛错不入发布清单）；旧 11 集原脚本在 `scripts/audio_scripts.py`，原合成脚本 `scripts/build_audio.py` 保留作参考，不要拿它覆盖已验收的 `audio.json`（请用 `build_audio_manifest.py` 维护清单）。

## 已验证证据与已知限制

- 单元测试：Python `pytest` **28 项**通过；Node `node --test tests/js/*.test.mjs` **45 项**通过（含 `mergeStates` 交换/结合/幂等、闭卷最佳不覆盖、看答案后不重新闭卷不计闭卷、墓碑不复活、SM-2 重放、handler 409/413/POST load、SW vm 缓存行为、自托管文件存储与符号链接启动、部署器纯函数与远端方法完整性、`study-plan` 四阶段边界矩阵与暂定考期判定、2027 默认考期与全量 `data/*.json` 无 CRLF、构建后 `git status` 数据目录无抖动）。
- 真浏览器 E2E **14/14** 全部通过、0 `pageerror`；覆盖：默认 2027 备考首页（倒计时、暂定徽标、阶段路线卡、浅色默认与深色切换/刷新持久化）、考期修改与刷新持久化及恢复默认、考后成绩录入与越界拒绝与 XSS 转义、错题与书签墓碑、案例闭卷防覆盖防作弊、科一倒计时/刷新续考/手动与到时自动交卷、科二严格评分渲染、三路备份落盘与剪贴板、配置诊断 peeked 隔离、iframe `#envBanner` 跳转、音频 ASR 徽标尺寸布局、真 SW 内容哈希缓存注册（首次安装 `loads === 1`）、390px 移动端浅色与深色无横向溢出、1366×680 矮屏笔记本侧栏倒计时与页脚完整不挤压裁切。
- 集成与线上验收：自托管双设备同步 E2E（设备 B 改为非默认考期 `2027-06-18T09:30` 再回传设备 A，杜绝默认值造成的假阳性）；真实 Caddy 进程 E2E（公开 + Basic Auth 两种模式全过）；跨平台可复现验证（`git archive` LF 导出与工作树分别执行 `build_all.py`，`dist/sw.js` 缓存哈希与所有 JSON 字节完全一致）；线上严格 TLS（证书链校验开启，IP 直连 + SNI）+ 真 Chrome 验收脚本 `tests/e2e/live_domain_verify.mjs`（核对 SW 缓存名为本次构建哈希、同步 health 为 `ok:true`、音频 ASR 徽标、0 `pageerror`）。
- 本地 Git：开发主仓库在 `wangong-sprint/`（本地分支 `main`），**不直接推任何远端**；公开仓库 `network-engineer-handbook` 通过 `git archive HEAD` 干净导出到其 `wangong-sprint/` 子目录，上游 `web-app/bank/` 题库数据保持只读未改。`dist/` 不入 git，由 `scripts/build_site.py` 生成。
- 模拟计时基于本机时钟 `Date.now()`（改本机时钟会影响本地练习计时）；音频首次播放需联网（离线只保证已缓存页面、题库、图谱、案例数据）；模拟考科一材料与完形题篇数受限于当前题库（2 篇材料 + 1 篇完形全入卷），科二固定 4 母题二刷受记忆影响，模拟分不等于正式分数。
