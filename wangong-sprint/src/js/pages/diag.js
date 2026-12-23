// 水平诊断 + 科二配置诊断（真倒计时、看模板追踪、闭卷与开卷分开计）
import { DB, getPoint } from '../data.js';
import { S, saveDiag, saveConfigDiag, saveCaseResult } from '../store.js';
import { $, $$, esc, icon, ring, bar, toast, confirmDialog, scoreBand, fmtDate, fmtDur, levelOf } from '../ui.js';
import { go } from '../nav.js';
import { tokenPass } from '../core/grading.js';
import { remainingSec, formatClock } from '../core/exam-core.js';

let D = { mode: null, ids: [], answers: {}, cur: 0, startedAt: 0, timer: null };
let C = null; // 配置诊断会话

const CFG_SS_KEY = 'wg-config-diag-v1';

function stopTimer() { if (D.timer) clearInterval(D.timer); D.timer = null; }
function stopCfgTimer() { if (C?.timer) clearInterval(C.timer); if (C) C.timer = null; }

function persistCfg() {
  if (!C) return;
  try {
    sessionStorage.setItem(CFG_SS_KEY, JSON.stringify({
      startedAt: C.startedAt, answers: C.answers, peeked: C.peeked, revealedAll: C.revealedAll, limitSec: C.limitSec,
    }));
  } catch {}
}
function clearCfg() {
  stopCfgTimer();
  try { sessionStorage.removeItem(CFG_SS_KEY); } catch {}
  C = null;
}
function cfgLeft() { return C ? remainingSec(C.startedAt, C.limitSec, Date.now()) : 0; }

function startDiag(mode, view) {
  const ids = mode === 'quick' ? DB.diag.quickIds : DB.diag.fullIds;
  D = { mode, ids: [...ids], answers: {}, cur: 0, startedAt: Date.now(), timer: null };
  renderTest(view);
}

function latestDiag() { return S.state.diag || S.state.diagHistory?.[0] || null; }

function intro(view) {
  stopTimer();
  const d = latestDiag();
  const quick = DB.diag?.quickIds?.length || 12;
  const full = DB.diag?.fullIds?.length || 36;
  view.innerHTML = `<div class="page-head">
    <div><h1>真实水平诊断</h1><p>按模块配额从正式科一单选抽样（不混入速记卡）。用来判断现阶段时间放在哪，不是正式成绩。</p></div>
    <span class="chip high">45 分过线 · 两科同次</span>
  </div>
  ${d ? resultSummary(d) : `<div class="panel pad mb16" style="border-color:rgba(255,180,84,.25);background:rgba(255,180,84,.04)">
    <div class="row" style="gap:10px">${icon('info',18)}<div><b style="font-size:13px">还没有诊断数据</b><p class="small dim">先做一轮摸底，系统会给出模块短板和下一步处方。诊断答案与错题只会来自正式单选题。</p></div></div>
  </div>`}
  <div class="diag-intro">
    <div class="diag-option featured">
      <span class="chip ok">${icon('bolt',11)} 快速定位</span>
      <h3>${quick} 题快速摸底</h3>
      <p>从高频正式单选中抽 ${quick} 题，约 10 分钟。适合先判断优先补哪几块。</p>
      <div class="meta"><span>${icon('clock',12)} 约 10 分钟</span><span>${icon('target',12)} ${quick} 题</span></div>
      <button class="btn btn-primary btn-block" data-start="quick">${icon('target',15)} 开始 ${quick} 题摸底</button>
    </div>
    <div class="diag-option">
      <span class="chip">完整诊断</span>
      <h3>${full} 题按模块配额抽样</h3>
      <p>网络互联、安全、局域网、计算机、管理、新技术、数据通信、体系结构、广域网、系统开发、法规按配额抽样，全部为正式四选一。</p>
      <div class="meta"><span>${icon('clock',12)} 约 28 分钟</span><span>${icon('target',12)} ${full} 题</span><span>${icon('flag',12)} 估分 ±6~8</span></div>
      <button class="btn btn-block" data-start="full">开始完整诊断</button>
    </div>
  </div>
  <div class="grid g2 mt16">
    <div class="panel pad">
      <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">科二配置诊断</h3><span class="chip ${S.state.configDiag ? 'ok' : ''}">${S.state.configDiag ? '已测' : '未测'}</span></div>
      <p class="tiny dim" style="margin-bottom:10px">6 道命令填空：VLAN / Trunk / 静态 / OSPF / ACL / NAPT。限时 ${DB.diag?.meta?.configMinutes || 12} 分钟；看过模板的小题单独标出，不虚报闭卷分。</p>
      ${S.state.configDiag ? `<div class="row" style="gap:12px;margin-bottom:8px">${ring(S.state.configDiag.closedPct ?? S.state.configDiag.pct ?? 0, { size: 58, stroke: 5, color: levelOf(S.state.configDiag.closedPct ?? S.state.configDiag.pct ?? 0).color, label: `${Math.round((S.state.configDiag.closedPct ?? S.state.configDiag.pct ?? 0) * 100)}`, sub: '%' })}<div class="small muted">上次 ${fmtDate(S.state.configDiag.ts)}<br>闭卷命中 ${S.state.configDiag.closedPassed ?? S.state.configDiag.passed ?? 0}/${S.state.configDiag.closedTotal ?? S.state.configDiag.total ?? 0} · 总命中 ${S.state.configDiag.passed || 0}/${S.state.configDiag.total || 0}</div></div>` : ''}
      <button class="btn btn-amber btn-block btn-sm" data-start="config">${icon('terminal',14)} ${S.state.configDiag ? '重测配置' : '开始配置诊断'}</button>
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">怎么看结果</h3>
      <div class="weak-list">
        <div class="memo">${icon('activity',15)}<div><b>模块正确率</b><p>低于 60% 进处方；优先补低于 60% 的模块。</p></div></div>
        <div class="memo">${icon('target',15)}<div><b>不是正式分数</b><p>36 题样本折算到 75 分制，误差约 ±6~8；用于排序薄弱点。</p></div></div>
        <div class="memo">${icon('flag',15)}<div><b>三证交叉</b><p>诊断正确率 + 错题复现率 + 案例闭卷默写完整度。</p></div></div>
      </div>
    </div>
  </div>`;
  bindIntroEvents(view);
}

function bindIntroEvents(view) {
  $$('[data-go-practice]', view).forEach(b => b.addEventListener('click', () => go('practice', { start: b.dataset.goPractice || 'weak' })));
  $$('[data-start]', view).forEach(b => b.addEventListener('click', () => {
    if (b.dataset.start === 'config') startConfig(view);
    else startDiag(b.dataset.start, view);
  }));
}

function resultSummary(d) {
  const pct = d.total ? d.correct / d.total : 0;
  const band = scoreBand(pct);
  const weakest = (d.modules || []).filter(m => m.total).sort((a, b) => a.pct - b.pct).slice(0, 3);
  return `<div class="panel score-hero panel-glow mb16">
    ${ring(pct, { size: 112, stroke: 8, color: band.color, label: `${Math.round(d.score)}`, sub: '/75 估分' })}
    <div>
      <span class="score-band" style="color:${band.color};border-color:${band.color}55;background:${band.color}10">${band.label}</span>
      <h2>${d.correct}/${d.total} 正确 · ${d.mode === 'quick' ? '快速摸底' : '完整诊断'}</h2>
      <p>${band.desc} <span class="dim">测试于 ${fmtDate(Date.parse(d.date))}。</span></p>
      <div class="row wrap mt12">${weakest.map(m => `<span class="chip p0">${esc(m.name)} ${Math.round(m.pct * 100)}%</span>`).join('')}</div>
      <div class="row wrap mt12">
        <button class="btn btn-primary btn-sm" data-go-practice="weak">${icon('bolt',13)} 按处方刷 20 题</button>
        <button class="btn btn-sm" data-start="full">重测完整诊断</button>
        <button class="btn btn-ghost btn-sm" data-start="quick">重测快速摸底</button>
      </div>
    </div>
  </div>`;
}

function renderTest(view) {
  const q = DB.qMap[D.ids[D.cur]];
  if (!q) { renderIntroRoute(view); return; }
  const answered = Object.keys(D.answers).length;
  const p = getPoint(q.point);
  const chosen = D.answers[q.id];
  view.innerHTML = `<div class="page-head">
    <div><h1>${D.mode === 'quick' ? '快速摸底' : '完整诊断'}</h1><p>不要查资料，凭第一反应选；提交后统一看解析。</p></div>
    <span class="chip high">${answered}/${D.ids.length} 已答</span>
  </div>
  <div class="diag-paper">
    <div class="diag-head">
      <div class="row" style="gap:8px"><span class="chip">第 ${D.cur + 1} / ${D.ids.length} 题</span><span class="chip ${q.freq === '高频' ? 'high' : 'mid'}">${esc(q.freq || '中频')}</span><span class="chip">${esc(p?.moduleName || '')}</span></div>
      <div class="timer">${icon('clock',14)}<span id="diagTimer">00:00</span></div>
    </div>
    <div class="diag-q">
      <div class="q-num">QUESTION ${String(D.cur + 1).padStart(2, '0')}</div>
      <div class="q-stem">${esc(q.stem)}</div>
      <div class="opt-list" id="diagOptions">
        ${q.options.map((o, i) => `<button class="opt ${chosen === 'ABCD'[i] ? 'selected' : ''}" data-opt="${'ABCD'[i]}"><span class="letter">${'ABCD'[i]}</span><span>${esc(o)}</span></button>`).join('')}
      </div>
    </div>
    <div class="diag-nav">
      <div class="row" style="gap:7px">
        <button class="btn btn-sm" data-prev ${D.cur === 0 ? 'disabled' : ''}>${icon('arrow-left',13)} 上一题</button>
      </div>
      <div class="palette">${D.ids.map((id, i) => `<button class="${D.answers[id] ? 'done' : ''} ${i === D.cur ? 'cur' : ''}" data-jump="${i}" aria-label="第 ${i + 1} 题">${i + 1}</button>`).join('')}</div>
      <button class="btn btn-primary btn-sm" data-next>${D.cur === D.ids.length - 1 ? '提交诊断' : '下一题'} ${icon('arrow-right',13)}</button>
    </div>
  </div>
  <div class="diag-footer"><button class="btn btn-ghost btn-sm" data-exit>${icon('x',13)} 退出诊断</button><span class="tiny dim">计时仅记录用时，不强制交卷。</span></div>`;

  stopTimer();
  D.timer = setInterval(() => {
    const el = $('#diagTimer', view);
    if (!el) { stopTimer(); return; }
    el.textContent = fmtDur((Date.now() - D.startedAt) / 1000);
  }, 1000);
  view._cleanup = () => stopTimer();

  $$('[data-opt]', view).forEach(b => b.addEventListener('click', () => {
    D.answers[q.id] = b.dataset.opt;
    $$('.opt', view).forEach(x => x.classList.toggle('selected', x.dataset.opt === b.dataset.opt));
    $$('.palette button', view).forEach((x, i) => x.classList.toggle('done', !!D.answers[D.ids[i]]));
  }));
  $('[data-prev]', view)?.addEventListener('click', () => { if (D.cur > 0) { D.cur--; renderTest(view); } });
  $('[data-next]', view)?.addEventListener('click', () => {
    if (!D.answers[q.id]) { toast('这题还没选，先选一个再往后走', 'warn'); return; }
    if (D.cur < D.ids.length - 1) { D.cur++; renderTest(view); return; }
    submitDiag(view);
  });
  $$('[data-jump]', view).forEach(b => b.addEventListener('click', () => { D.cur = Number(b.dataset.jump); renderTest(view); }));
  $('[data-exit]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '退出诊断？', body: '已选的答案会丢失。可以稍后重新开始。', okText: '退出', danger: true });
    if (ok) { stopTimer(); renderIntroRoute(view); }
  });
}

function computeResult() {
  const ids = D.ids;
  let correct = 0;
  const modMap = new Map(), freqMap = new Map(), pointMap = new Map();
  for (const id of ids) {
    const q = DB.qMap[id];
    if (!q) continue;
    const ok = D.answers[id] === q.answer;
    if (ok) correct++;
    const p = getPoint(q.point);
    const mid = q.module || p?.module || 'UNK';
    if (!modMap.has(mid)) modMap.set(mid, { id: mid, name: DB.moduleMap[mid]?.name || mid, short: DB.moduleMap[mid]?.short || DB.moduleMap[mid]?.name || mid, correct: 0, total: 0 });
    const m = modMap.get(mid); m.total++; if (ok) m.correct++;
    const f = q.freq || '中频';
    if (!freqMap.has(f)) freqMap.set(f, { freq: f, correct: 0, total: 0 });
    const fm = freqMap.get(f); fm.total++; if (ok) fm.correct++;
    if (!pointMap.has(q.point)) pointMap.set(q.point, { point: q.point, name: p?.name || q.point, module: mid, correct: 0, total: 0 });
    const pm = pointMap.get(q.point); pm.total++; if (ok) pm.correct++;
  }
  const modules = Array.from(modMap.values()).map(m => ({ ...m, pct: m.total ? m.correct / m.total : 0 })).sort((a, b) => b.total - a.total);
  const freqs = Array.from(freqMap.values()).map(f => ({ ...f, pct: f.total ? f.correct / f.total : 0 }));
  const weak = Array.from(pointMap.values()).map(p => ({ ...p, pct: p.total ? p.correct / p.total : 0 }))
    .filter(p => p.pct < 0.6).sort((a, b) => a.pct - b.pct || b.total - a.total).slice(0, 12);
  const total = ids.length || 1;
  return {
    id: `${Date.now()}-${D.mode}`,
    date: new Date().toISOString(),
    mode: D.mode,
    ids: [...ids],
    answers: { ...D.answers },
    total: ids.length, correct,
    score: Math.round(correct / total * 75 * 10) / 10,
    percent: correct / total,
    modules, freqs, weak,
    elapsed: Math.round((Date.now() - D.startedAt) / 1000),
  };
}

function pickPrescriptions(result) {
  const order = ['M-SEC', 'M-LAN', 'M-NET', 'M-NEW', 'M-COMM', 'M-MGMT', 'M-CS'];
  const keyOf = { 'M-SEC': 'SEC', 'M-LAN': 'LAN', 'M-NET': 'NET', 'M-NEW': 'NEW', 'M-COMM': 'COMM', 'M-MGMT': 'MGMT', 'M-CS': 'CS' };
  const picked = [];
  for (const mid of order) {
    const m = result.modules.find(x => x.id === mid);
    if (m && m.total && m.pct < 0.7) picked.push(DB.diag.prescriptions[keyOf[mid]] || DB.diag.prescriptions.DEFAULT);
  }
  if (S.state.configDiag && (S.state.configDiag.closedPct ?? S.state.configDiag.pct ?? 0) < 0.6) picked.push(DB.diag.prescriptions.CASE);
  if (!picked.length) picked.push(DB.diag.prescriptions.DEFAULT);
  return picked.slice(0, 3);
}

async function submitDiag(view) {
  const unanswered = D.ids.filter(id => !D.answers[id]).length;
  if (unanswered) {
    const ok = await confirmDialog({ title: `还有 ${unanswered} 题没答`, body: '未答按错处理。也可以返回补完。', okText: '仍然交卷', danger: true });
    if (!ok) return;
  }
  stopTimer();
  const result = computeResult();
  saveDiag(result);
  renderResult(view, result);
}

function resultView(result) {
  const band = scoreBand(result.percent);
  const presc = pickPrescriptions(result);
  const weakest = (result.weak || []).slice(0, 6);
  return `<div class="page-head">
    <div><h1>诊断报告</h1><p>${result.mode === 'quick' ? '快速摸底' : '完整诊断'} · ${fmtDate(Date.parse(result.date))} · 用时 ${fmtDur(result.elapsed)}</p></div>
    <span class="chip ${band.label === '稳过区' ? 'ok' : band.label === '高风险区' ? 'p0' : 'high'}">${band.label}</span>
  </div>
  <div class="panel score-hero panel-glow">
    ${ring(result.percent, { size: 128, stroke: 9, color: band.color, label: `${Math.round(result.score)}`, sub: '/75 估分' })}
    <div>
      <span class="score-band" style="color:${band.color};border-color:${band.color}55;background:${band.color}10">${band.label}</span>
      <h2>${result.correct}/${result.total} 正确 · 正确率 ${Math.round(result.percent * 100)}%</h2>
      <p>${band.desc}</p>
      <p class="tiny dim" style="margin-top:6px">样本折算约 ${Math.round(result.score)} 分，误差约 ±6~8 分；这不是正式成绩。</p>
      <div class="row wrap mt12">
        <button class="btn btn-primary btn-sm" data-go-practice="weak">${icon('bolt',13)} 按处方刷 20 题</button>
        <button class="btn btn-sm" data-go="graph">看知识图谱</button>
        <button class="btn btn-ghost btn-sm" data-restart>返回诊断首页</button>
      </div>
    </div>
  </div>
  <div class="grid g2 mt16">
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:10px">模块拆解</h3>
      <div class="module-bars">${result.modules.map(m => {
        const lv = levelOf(m.pct);
        return `<button class="module-bar-row" data-module-practice="${m.id}" style="background:none;border:0;text-align:left;width:100%">
          <span class="mn" title="${esc(m.name)}">${esc(m.short || m.name)}</span>${bar(m.pct, lv.cls)}<b style="color:${lv.color}">${Math.round(m.pct * 100)}%</b>
        </button>`;
      }).join('')}</div>
      <div class="tiny dim mt12">点击模块直接刷该模块正式单选。</div>
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:10px">下一步处方</h3>
      <div style="display:flex;flex-direction:column;gap:8px">${presc.map(p => `<div class="presc-card">
        <h4>${esc(p.title)}</h4><p>${esc(p.why)}</p>
        <ul>${(p.actions || []).map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        <div class="row wrap"><span class="chip">约 ${p.minutes} 分钟</span>${(p.audio || []).map(a => `<button class="chip clickable" data-play="${a}">${icon('headphones',11)} ${a}</button>`).join('')}</div>
      </div>`).join('')}</div>
    </div>
  </div>
  <div class="grid g2 mt16">
    <div class="panel pad">
      <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">最弱考点</h3><span class="chip">按正确率升序</span></div>
      ${weakest.length ? `<div class="weak-list">${weakest.map(p => `<button class="weak-row" data-point="${p.point}"><span class="nm">${esc(p.name)}</span><span class="pct">${p.correct}/${p.total} · ${Math.round(p.pct * 100)}%</span>${icon('chevron-right',12)}</button>`).join('')}</div>` : `<p class="small muted">这次没有低于 60% 的考点。</p>`}
    </div>
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">按频率</h3>
      <div class="module-bars">${(result.freqs || []).map(f => `<div class="module-bar-row"><span class="mn">${esc(f.freq)}</span>${bar(f.pct, levelOf(f.pct).cls)}<b>${f.correct}/${f.total}</b></div>`).join('')}</div>
      <div class="mt12"><button class="btn btn-amber btn-sm btn-block" data-start-config>${icon('terminal',13)} 再测科二配置</button></div>
    </div>
  </div>`;
}

function renderResult(view, result) {
  view.innerHTML = resultView(result);
  view._cleanup = () => stopTimer();
  $$('[data-go-practice]', view).forEach(b => b.addEventListener('click', () => go('practice', { start: b.dataset.goPractice })));
  $$('[data-module-practice]', view).forEach(b => b.addEventListener('click', () => go('practice', { start: 'module', module: b.dataset.modulePractice })));
  $$('[data-play]', view).forEach(b => b.addEventListener('click', () => go('audio', { play: b.dataset.play })));
  $$('[data-point]', view).forEach(b => b.addEventListener('click', () => go('graph', { point: b.dataset.point })));
  $$('[data-go]', view).forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  $('[data-restart]', view)?.addEventListener('click', () => renderIntroRoute(view));
  $('[data-start-config]', view)?.addEventListener('click', () => startConfig(view));
}

function renderIntroRoute(view) {
  stopTimer();
  clearCfg();
  intro(view);
}

/* ---------- 科二配置诊断 ---------- */
function startConfig(view) {
  stopTimer();
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(CFG_SS_KEY) || 'null'); } catch {}
  const limitSec = (DB.diag?.meta?.configMinutes || 12) * 60;
  if (saved && Number.isFinite(saved.startedAt) && saved.answers) {
    C = { startedAt: saved.startedAt, answers: saved.answers || {}, peeked: saved.peeked || {}, revealedAll: !!saved.revealedAll, limitSec: saved.limitSec || limitSec, timer: null, result: null };
  } else {
    C = { startedAt: Date.now(), answers: {}, peeked: {}, revealedAll: false, limitSec, timer: null, result: null };
    persistCfg();
  }
  if (cfgLeft() <= 0 && !C.result) {
    submitConfig(view, true);
    return;
  }
  renderConfig(view);
}

function renderConfig(view) {
  const items = DB.diag.config || [];
  if (!C) return startConfig(view);
  view.innerHTML = `<div class="page-head">
    <div><h1>科二配置诊断</h1><p>限时 ${Math.round(C.limitSec / 60)} 分钟，到时自动提交。点过「看模板」的小题不计入闭卷命中；提交后展开答案，再改须整套重置才计闭卷。</p></div>
    <div class="timer">${icon('clock',14)}<span class="tiny dim">剩余</span><span id="cfgTimer">${formatClock(cfgLeft())}</span></div>
  </div>
  <div class="panel pad mb12" style="border-color:rgba(255,180,84,.2);background:rgba(255,180,84,.04)">
    <div class="row" style="gap:9px;align-items:flex-start">${icon('info',16)}<div class="small dim">输入即时保存在本标签页，刷新可继续。闭卷成绩与学习练习分开记录，都不会拉低案例页已取得的闭卷最佳成绩。</div></div>
  </div>
  ${items.map((c, i) => `<div class="config-item" data-cfg="${c.id}">
    <div class="row between" style="margin-bottom:4px"><h4>${i + 1}. ${esc(c.title)}</h4><span class="row"><span class="chip ${C.peeked[c.id] || C.revealedAll ? 'high' : 'ok'}" data-cfg-mode="${c.id}">${C.revealedAll ? '答案已展开' : C.peeked[c.id] ? '已看模板 · 不计闭卷' : '闭卷中'}</span><span class="chip">${c.tokens.length} 点</span></span></div>
    <div class="sc">${esc(c.scenario)}</div>
    <textarea class="input code-input" data-cfg-input="${c.id}" placeholder="在这里逐行写命令…" spellcheck="false">${esc(C.answers[c.id] || '')}</textarea>
    <div class="case-toolbar"><button class="btn btn-sm" data-cfg-show="${c.id}">${icon('eye',13)} 看模板（本题转练习）</button></div>
    <div class="template-box ${C.peeked[c.id] || C.revealedAll ? '' : 'hidden'}" data-cfg-template="${c.id}">${esc(c.template.join('\n'))}</div>
  </div>`).join('')}
  <div class="row wrap mt12">
    <button class="btn btn-primary" data-cfg-submit>${icon('check',15)} 提交并检查</button>
    <button class="btn btn-ghost" data-cfg-reset>重新闭卷整套</button>
    <button class="btn btn-ghost" data-back>返回</button>
  </div>
  <div id="cfgResult" class="mt16">${C.result ? renderCfgResultHtml(C.result) : ''}</div>`;

  view._cleanup = () => stopCfgTimer();
  stopCfgTimer();
  const tick = () => {
    const left = cfgLeft();
    const el = $('#cfgTimer', view);
    if (el) el.textContent = formatClock(left);
    if (left <= 0) {
      stopCfgTimer();
      if (!C.revealedAll) submitConfig(view, true);
    }
  };
  C.timer = setInterval(tick, 1000);

  $$('[data-cfg-input]', view).forEach(ta => ta.addEventListener('input', () => {
    C.answers[ta.dataset.cfgInput] = ta.value;
    persistCfg();
  }));
  $$('[data-cfg-show]', view).forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.cfgShow;
    C.peeked[id] = true;
    const modeEl = $(`[data-cfg-mode="${id}"]`, view);
    if (modeEl) { modeEl.textContent = C.revealedAll ? '答案已展开' : '已看模板 · 不计闭卷'; modeEl.className = 'chip high'; }
    const tpl = $(`[data-cfg-template="${id}"]`, view);
    if (tpl) tpl.classList.remove('hidden');
    persistCfg();
  }));
  $('[data-cfg-reset]', view)?.addEventListener('click', async () => {
    if (C.revealedAll || Object.keys(C.answers).length) {
      const ok = await confirmDialog({ title: '重新闭卷整套？', body: '会清空当前 6 题输入和看模板标记，计时重新开始。', okText: '重置并重新计时' });
      if (!ok) return;
    }
    clearCfg();
    startConfig(view);
  });
  $('[data-back]', view)?.addEventListener('click', () => renderIntroRoute(view));
  $('[data-cfg-submit]', view)?.addEventListener('click', () => submitConfig(view, false));
}

function renderCfgResultHtml(result) {
  const cpct = result.closedPct ?? 0;
  const lv = levelOf(cpct);
  return `<div class="panel pad" style="border-color:${lv.color}44">
    <div class="row" style="gap:14px;flex-wrap:wrap">${ring(cpct, { size: 84, stroke: 7, color: lv.color, label: `${Math.round(cpct * 100)}`, sub: '闭卷' })}<div>
      <h3 style="font-size:14px">闭卷命中 ${result.closedPassed}/${result.closedTotal}（${Math.round(cpct * 100)}%） · 总命中 ${result.passed}/${result.total}</h3>
      <p class="small dim">${result.auto ? '到时自动提交。' : ''}${result.openItems ? `有 ${result.openItems} 道题看过模板或已展开答案，未计入闭卷分。` : '本次全部为闭卷作答。'} 闭卷 ≥80% 才算真正过关。</p>
    </div></div>
    <div class="token-list" style="margin-top:14px">${result.detail.map(d => `<div style="margin-top:8px"><div class="row between"><b style="font-size:11.5px">${esc(d.title)} · ${d.passed}/${d.total}</b><span class="chip ${d.closed ? 'ok' : 'high'}">${d.closed ? '闭卷计分' : '练习不计闭卷'}</span></div>${d.rows.map(r => `<div class="token-row ${r.ok ? 'ok' : 'bad'}">${icon(r.ok ? 'check' : 'x',13)}<span>${esc(r.label)}</span></div>`).join('')}<div class="template-box">${esc(d.template.join('\n'))}</div></div>`).join('')}</div>
  </div>`;
}

function submitConfig(view, auto = false) {
  const items = DB.diag.config || [];
  if (!C) return;
  let passed = 0, total = 0, closedPassed = 0, closedTotal = 0, openItems = 0;
  const detail = [];
  for (const c of items) {
    const text = C.answers[c.id] || '';
    const itemClosed = !C.peeked[c.id] && !C.revealedAll;
    let ip = 0;
    const rows = c.tokens.map(tok => {
      const ok = tokenPass(text, tok);
      total++; if (ok) passed++;
      if (itemClosed) { closedTotal++; if (ok) closedPassed++; }
      if (ok) ip++;
      return { label: tok.label, ok };
    });
    if (!itemClosed) openItems++;
    detail.push({ id: c.id, title: c.title, rows, template: c.template, passed: ip, total: rows.length, closed: itemClosed });
    saveCaseResult(c.id, ip, rows.length, { closed: itemClosed });
  }
  const result = {
    ts: Date.now(), passed, total, pct: total ? passed / total : 0,
    closedPassed, closedTotal, closedPct: closedTotal ? closedPassed / closedTotal : 0,
    openItems, auto, detail,
  };
  saveConfigDiag(result);
  C.revealedAll = true;
  C.result = result;
  stopCfgTimer();
  try { sessionStorage.removeItem(CFG_SS_KEY); } catch {}
  const box = $('#cfgResult', view);
  if (box) { box.innerHTML = renderCfgResultHtml(result); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  $$('[data-cfg-mode]', view).forEach(el => { el.textContent = el.dataset.cfgMode && C.peeked[el.dataset.cfgMode] ? '看过模板' : '答案已展开'; el.className = 'chip high'; });
  toast(`配置诊断：闭卷 ${closedPassed}/${closedTotal}，总命中 ${passed}/${total}`, (result.closedPct ?? 0) >= 0.6 ? 'ok' : 'warn');
}

export function renderDiag(view, params = {}) {
  if (params.start === 'quick' || params.start === 'full') { clearCfg(); startDiag(params.start, view); return; }
  if (params.start === 'config') { startConfig(view); return; }
  renderIntroRoute(view);
}
