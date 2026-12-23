# 网工冲刺台可信度与工程收敛 Implementation Plan

> **For agentic workers:** 本计划由主会话内联自主执行（用户已明确要求“自主改进”，不设置中途审批卡点）。步骤使用 checkbox 跟踪，严格 Red → Green TDD。

**Goal:** 将 `wangong-sprint` 收敛为唯一可信主系统：分数真、数据不丢、构建可复现、源码/产物分离、考后有复盘闭环、音频如实标注并过真实 ASR 验收，更新现有私有 Qoder 站点。

**Architecture:** 纯逻辑（评分、计时/试卷、状态推导与合并）抽到零 DOM 依赖的 `src/js/core/*.js` ES 模块，用 Node 24 内置 `node:test` 直接测；题库与站点由 Python 单一管线生成 `data/` 和 `dist/`（`src/` + `data/` + `public/` → `dist/`，SW 缓存名取内容哈希）；`repo/` 仅作为只读上游题库来源，不 push 任何远端。

**Tech Stack:** 原生 ES Modules、Node 24 `node --test`、Python 3.12（`.venv` + `pytest`）、Deno/Supabase 兼容 Function、playwright-core + 本机 Chrome、edge-tts + faster-whisper-small（本地缓存模型，`local_files_only=True`）。

## Global Constraints

- Python 一律使用 `wangong-sprint/.venv/Scripts/python.exe`，禁止全局 `pip install`。
- 本地 git 提交允许；禁止 `git push`、禁止改动或推送 `repo/`。
- localStorage 主键保持 `wg-sprint-state-v1`，云端表 `study_state` 与 handler 的 `action=load/save` 契约向后兼容（新增 `POST action=load`）。
- 合并函数必须是纯函数（内部禁止 `Date.now()` / `Math.random()`），对任意设备合并顺序满足交换律、结合律、幂等。
- 所有命令 token 正则在匹配时必须加边界 `(?<![A-Za-z0-9])...(?![A-Za-z0-9])`，防止 `vlan 10` 误中 `vlan 100`。
- 截图输出到 ASCII 临时路径（`C:/Users/22825/AppData/Local/Temp/wg-shots/`），避免中文路径写盘失败；功能 E2E 禁用 Service Worker，另做构建产物 SW 检查。
- 音频新口径样集唯一硬验收：ASR 回读字数偏差 ≤3%，且禁用选择题自测与串场废话；旧音频如实展示实测 ASR 偏差，不伪造“已验收”。

---

### Task 1 (P0-1): 唯一可复现题库管线 + 均衡洗牌 + 弱项补题 + 诊断不混卡
**Files:**
- Create: `scripts/curated_extra_2026_12.json`（58 道核实单选，覆盖薄弱 P0 与 M-ARCH/M-SE/M-IP/M-WAN）
- Create: `scripts/build_questions.py`（唯一题库入口；`curate_questions.py` / `rebuild_bank.py` 改为兼容包装调用它）
- Modify: `scripts/build_diagnostic.py`（quick 12 / full 36 仅从 `kind=='mcq'` 且 `subject==1` 抽取，固定种子可复现）
- Test: `tests/py/test_questions_build.py`
**Produces:**
- `data/questions.json`：每项带 `id, kind, subject, module, point, freq, stem/options/answer/analysis, source`；`meta` 含准确 `count/mcq/cards/scenario/cloze/case/drill` 与 `mcqSubject1`。
- `data/build_report.json`：隔离坏题（如 `G-P-MGMT-FAULT-052` 5 选项/E 答案）清单、各模块 mcq 数、答案字母分布。
- 洗牌算法 `place_options_deterministic(items)`：按 `id` 排序，每 4 题一组用固定种子排列 `ABCD` 作为目标正解槽位，把正解文本放入目标槽、干扰项按原相对顺序填剩余槽 → 幂等、与源答案偏斜解耦，分布偏差 ≤1。

### Task 2 (P0-2): 严格评分核心 `src/js/core/grading.js` + 案例/配置诊断接入
**Files:**
- Create: `src/js/core/grading.js`
- Modify: `src/js/pages/cases.js`, `src/js/pages/diag.js`（配置诊断 12 分钟倒计时 + `peeked` 追踪 + 闭卷/看过模板分开统计）
- Test: `tests/js/grading.test.mjs`
**Produces:**
- `normalizeCmd(s)`, `tokenPass(text, token)`, `scoreTokens(text, tokens)`
- `normalizeField(s)`（去命令提示符 `[R2]`/`<H3C>`、全角转半角、保留 IP 点分号、折叠空白）
- `maskToPrefix` / `prefixToMask`（`mask` 类型接受等价掩码与 `/26`）
- `matchBlank(input, candidates)`（单行或去提示符后精确匹配 expected/aliases；数字和 IP 不用子串）
- `matchCalc(input, expected)`（数值或 IP/掩码精确等价）
- `matchKeywordGroup(text, group)`（ASCII 词边界，中文子串；不再误吃上下文）
- `scoreSubQuestion(caseId, sub, answers)`、`scorePaper2(caseMothers, answers)`、`passRatioOk(score, full)`（45/75 = 60% 比例，demo 满分 40 也能正确判过线）

### Task 3 (P0-3a): 状态 CRDT 合并与事件重放 `src/js/core/state-logic.js`
**Files:**
- Create: `src/js/core/state-logic.js`
- Test: `tests/js/state-logic.test.mjs`
**Produces:**
- `CAP_ATTEMPTS = 3000`, `defaultState(code, deviceId)`, `normalizeState(raw, fallbackCode)`
- `recomputeDerived(st)`：由排序去重后的 `attempts`（用事件自身 `t` 计算 `due`）重放 SM-2 得 `qstate`；按 `wrongCleared`/`wrongAdded` 时间戳墓碑计算 `wrong`；由 `caseAttempts` 计算 `cases`（有闭卷记录取闭卷最佳，否则最近一次练习）
- `mergeStates(a, b)`：交换、结合、幂等；`planMeta` 解决取消勾选复活；`caseAttempts` 并集去重后重算 `cases`；`examHistory`/`realExamHistory`/`diagHistory` 按唯一 id 合并
- `applyAttempt(st, qid, ok, point, t, id, answer)`、`clearWrongEntry(st, qid, t)`、`bookmarkWrongEntry(st, qid, t)`、`applyCaseAttempt(st, entry)`、`upsertRealExam(st, entry)`、`shouldUseRescue(settings, examTs, now)`、`effectiveExamTs(settings, fallbackTs)`

### Task 4 (P0-3b): `store.js` 持久化、同步队列与后端 POST load
**Files:**
- Modify: `src/js/store.js`, `functions/handler.mjs`, `src/js/pages/practice.js`
- Test: `tests/js/store-sync.test.mjs`, `tests/js/handler.test.mjs`
**要点:**
- 保留 `wg-sprint-state-v1` 迁移加载；`cloudRevByCode` 存 `localStorage`；`deviceId` 本机固定不被云端覆盖
- `pushCloud` 串行队列防同 rev 并发；>440KB 拦截并提示先导出；`api('load')` 改 POST body 传 code
- `connectCode` 先备份当前 state 到 `localStorage`（`wg-backup-pre-connect-<old>`），拉取失败不盲推；仅在云端不存在时建立新行
- `bookmarkWrong(qid)` 供“加入错题”按钮使用，不再伪造 `recordAttempt` 答错

### Task 5 (P0-2): 全真模拟真倒计时、续考与试卷构建 `src/js/core/exam-core.js` + `exam.js`
**Files:**
- Create: `src/js/core/exam-core.js`
- Modify: `src/js/pages/exam.js`
- Test: `tests/js/exam-core.test.mjs`
**要点:**
- `P1_QUOTA` 仅含科一模块（`M-ENG:0`，英语由 5 空完形覆盖），`buildPaper1` 兜底排除 `M-CASE-*`/`P-CASE-*`/`subject===2`，总数恒 75 空
- `remainingSec(startedAt, limitSec, now)`、`formatClock(sec)`；倒计时显示 `mm:ss`，到 0 自动交卷（Paper2 超时不再弹 confirm 阻塞）
- `E` 序列化进 `sessionStorage`（含题目快照 `screens`/`caseMothers`、`limitSec`、`startedAt`），刷新/重进恢复同一份卷与答案；页脚常驻“交卷”按钮
- 移除作答中的 `answerHint` 展示，结果页去掉 `.slice(0, 4)` 截断，展示全部空位与正确答案；标题/过线判断按实际 `full`

### Task 6 (P0-4 + P1-1): 可靠导出、考后复盘、动态考试日期与抢救文案
**Files:**
- Modify: `src/js/ui.js`, `src/js/app.js`, `src/index.html`, `src/js/pages/me.js`, `src/js/pages/home.js`, `src/js/pages/rescue.js`
- Test: `tests/js/exam-date-and-rescue.test.mjs`（纯函数部分）+ Playwright E2E 覆盖表单/导出兜底
**要点:**
- `download` 挂载 DOM 并延迟回收 URL；`saveBackup(filename, text)` 优先 `showSaveFilePicker`；设置页常驻复制按钮与 `<details><textarea readonly>` 兜底；iframe 内嵌警告
- `me.js` 新增考试日期输入（`datetime-local` 或日期）与 `#realExamPanel` 考后复盘表单/历史列表；`realExam` 纳入同步与备份
- `app.js` 顶栏/侧栏倒计时用 `effectiveExamTs`，过期显示“考试日已过”；`shouldUseRescue` 为假时回普通首页；`home.js` 显示真实考试成绩卡与复盘入口、考期说明不硬编码 10/24；`rescue.js` 文案动态计算 `cfgPassed`/`closedPass`/剩余天数

### Task 7 (P1-2): `build_site.py`、SW 内容哈希缓存与 README/元数据一致性
**Files:**
- Create: `scripts/build_all.py`, `scripts/build_site.py`, `src/sw.js`
- Modify: `src/js/app.js`（SW 更新 controllerchange 单次刷新、动态 META/footer）、`README.md`
- Test: `tests/py/test_site_build.py`
**要点:**
- `build_site.py` 校验源文件齐全后重建 `dist/`：`src/` 静态资源 + `public/` + `data/*.json` → `dist/`；`sw.js` 把 `__CACHE_NAME__` 替换为全部预缓存内容 SHA-256 前 12 位；JS/CSS/HTML/JSON 网络优先、离线回退缓存，不缓存非 200；音频不预缓存
- 运行两次 `build_questions.py` 输出字节一致；旧 `curate_questions.py`/`rebuild_bank.py` 委托新管线，重跑不破坏数据
- README 重写：单一构建入口、venv、测试命令、目录职责、同步安全边界、已知限制（删除“没做 75 题”等矛盾句，题量以 `data/build_report.json` 实测为准）

### Task 8 (P1-3): 音频 ASR 实测审计 + 新口径样集试制与 ≤3% 回读验收
**Files:**
- Create: `scripts/audio_audit.py`（切 ≤40s 窗 → 解码重编码 → faster-whisper-small CPU int8 `local_files_only` 回读 → 字数偏差与语速统计 → 写回 `data/audio.json`）
- Create: `scripts/audio_sample_new.py`（按触发词→答案写 4 个考点块样集脚本与 TTS，ASR 验证 ≤3%，写入 `public/audio/b01.mp3` 与 `data/audio_extra.json` 或由 `build_all` 合并进 `audio.json`）
- Modify: `src/js/pages/audio.js`（展示 ASR 偏差徽标与新旧口径分组说明）
**要点:**
- 旧 11 段实测偏差若 >3% 标“未通过回读验收（偏差 x%）”，≤3% 标“回读字数一致（偏差 x%）”，并注明串讲格式非触发词格式
- 新样集 `b01`：1 个固定前缀报幕 + 4 个 105 秒节奏考点块压缩至约 7 分钟（1600 字上下、语速 200–230 音节/分按汉字+数字音节估算），4 类句子配额（具象类比、反直觉冲突、动词开头对称句、“看到 X 选 Y”判定句）与 ≤28 字触发词句尽量落实，零 A/B/C/D 自测、零“接下来/我们来看/非常重要/总结一下”；仅收 6 位以上准确事实，从 `kd*.py` / 已核对知识点取材；偏差 >3% 的块重合成（最多 3 次）或按实测调整字数到速率窗口后重测至 ≤3%
- 全量替换旧 11 段属于总量裁决，不擅自执行；最终报告给用户拍板

### Task 9 (P2-1): 全量测试、真实浏览器 E2E、视觉目检、部署私有站点与验收
**Files:**
- Create: `tests/e2e/run_e2e.mjs`（用 `createRequire` 复用 `work/pw` 的 `playwright-core`，启动本机 Chrome `C:/Program Files/Google/Chrome/Application/chrome.exe`）
- Modify: `README.md`（最终实测数字）
**E2E 覆盖:**
1. 本地静态服务器伺服 `dist/`（独立临时端口），`serviceWorkers:'block'` 跑功能流：
   - 首页非抢救默认显示动态考试日期；设置页改考试日期后顶栏倒计时变化；录入考后两科分数保存并在首页显示
   - 刷题答错进错题本 → 移出错题本不复活；点“加入错题”不增加 `attempts` 条数
   - 案例闭卷写 ≥80% 过关 → 打开模板练一次 → 闭卷过关保留
   - 全真模拟显示倒计时（非正计时）、作答刷新后答案与剩余时间恢复、任意页点交卷出结果
   - 导出在禁用 `showSaveFilePicker` 时有可见文本框兜底与复制按钮
2. 截图输出到 `C:/Users/22825/AppData/Local/Temp/wg-shots/*.png` 并用 Read 目检首页、模拟考、考后复盘、音频页版面无串字/无 JS 报错（收集 `pageerror` 与 console error 断言为 0）。
3. 跑 `sites:sites-hosting` 技能流程 `prepare_site → publish_site` 更新现有站点（siteId `01a15873-9ed4-7745-9e26-fabed067bd42`），核验发布状态与线上元数据，最后 `UpdateGoal complete`。

---

## 执行结果附录（2026-12-23 实测记录）

- **自动化测试（全绿）**：`pytest tests/py` 14/14 通过；`node --test tests/js/*.test.mjs` 36/36 通过；Playwright + 本机 Chrome E2E `tests/e2e/run_e2e.mjs` 14/14 通过，`pageerror` 为 0。两次完整 `build_all.py` 产出的核心 JSON 字节级一致（`sha256` 校验 OK）。
- **题库与模拟考**：正式单选 234 道（科一 224 道），答案位 A58/B59/C59/D58 严格幂等均衡；速记卡 482 张隔离不进刷题/模拟；隔离坏题 1 道；上游重复 `G-P-CS-CACHE-001` 按首次保留去重。科一 120 分钟真倒计时、刷新恢复作答（`optionAnswerKey` 编解码修复了场景/完形键名错位）、超时自动交卷；科二按 `gradeTypedAnswer` 严格评分。
- **同步与案例**：`mergeStates` 幂等/交换/结合，错题墓碑 `wrongCleared`/`wrongAdded` 防已删错题复活，`bookmarkWrong` 不再伪造答题记录，SM-2 按事件时间确定性重放；案例闭卷成绩不被模板练习覆盖、看过答案后须点“重新闭卷”才计闭卷，配置诊断计时不计入未闭卷项。
- **音频 ASR 实测**：
  - 新增新口径样集 `b01`（子网 / VLAN / OSPF / ACL 与 NAT 触发听写）：实测时长 427.8s（7.13 分钟）、估算语速 214.6 音节/分，faster-whisper-small 对最终 mp3 回读字数偏差 **1.97%**（≤3% 通过），逐块偏差 `[3.94, 0.0, 1.85, 1.55]%` 已在 README 与界面如实披露。已确认加入 git 跟踪（`public/audio/b01.mp3`）。
  - 旧 11 段 `a01–a11`：全部标注为 `legacy`（旧版串讲），时长 2.31–3.13 分钟；ASR 字数偏差 9/11 ≤3%（`a01` 6.37%、`a04` 3.48% 未过线，界面如实标琥珀色偏差徽标），填充词检查均为空。全量重制旧 11 段未擅自执行，待用户试听 `b01` 后裁决。
- **考后复盘与部署边界**：
  - 支持自定义下一次考试日期、录入考后真实两科成绩（0–75 硬校验、拒绝覆盖非法值、备注 XSS 转义）、可靠导出（优先文件句柄写入，降级 `<a download>` + 全文文本框 + 复制三兜底）。用户真实 10/24 分数未录入（不伪造）。
  - 首次 `publish_site`（action `4d5e5396-91be-4825-bd3f-52e367827e9e`）成功（`published: true`、`readiness: publication_completed`）。真实 Chrome 线上验收时截图发现首次访问 SW `clients.claim()` 触发 `controllerchange` 多余刷新（`loads=2`），按 TDD 收紧 E2E 断言（`loads !== 1` 判失败）复现 RED 后修复 `app.js`（`hadController` 守卫），全量测试转 GREEN。最终以最新一次发布记录与缓存哈希为准（见下方交付说明）。
  - 平台网关对 `HeadlessChrome` UA 返回 `403 BOT_DETECTED`（平台反自动化策略，非站点故障）；真实有头 Chrome 与 `curl` 请求 `/functions/v1/app?action=health` 与只读 `action=load` 均返回 HTTP 200 且连通数据库（未向云端写入任何测试/伪造数据）。
  - 站点访问范围 `access_mode` 实测为 `public`（`auth_integration_status: not_required`），按托管规则未擅自更改，同步数据依赖 12 位同步码保密。
