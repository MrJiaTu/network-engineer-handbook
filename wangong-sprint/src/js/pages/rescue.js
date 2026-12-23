// 科二抢救模式：只保留闭卷默写、配置诊断、错题/高频
import { DB } from '../data.js';
import { S, stats, togglePlan, isPlanDone, setSetting, effectiveExamTs } from '../store.js';
import { $, $$, esc, icon, ring, bar, toast, confirmDialog, todayKey, countdownParts } from '../ui.js';
import { go } from '../nav.js';
import { openCase } from './cases.js';

let timerId = null;
const TKEY = 'wg-rescue-end';

function baseCases() { return (DB.cases || []).filter(c => c.level !== '加练'); }
function levelCls(pct) { return pct >= 0.8 ? 'ok' : pct >= 0.5 ? 'mid' : 'low'; }
function caseState(c) {
  const r = S.state.cases[c.id];
  const pct = r && r.total ? r.passed / r.total : 0;
  return { r, pct, closedPass: !!(r?.closed && pct >= 0.8) };
}
function counts() {
  const cs = baseCases();
  const closedPass = cs.filter(c => caseState(c).closedPass).length;
  const closedAny = cs.filter(c => caseState(c).r?.closed).length;
  const cfg = S.state.configDiag;
  const cfgPassed = cfg ? (cfg.closedPassed ?? cfg.passed ?? 0) : 0;
  const cfgTotal = cfg ? (cfg.closedTotal ?? cfg.total ?? 19) : 19;
  const cfgPct = cfg ? (cfg.closedPct ?? cfg.pct ?? 0) : 0;
  return {
    cs, closedPass, closedAny,
    anyWritten: cs.filter(c => !!S.state.cases[c.id]).length,
    cfg, cfgPassed, cfgTotal, cfgPct,
    diag: S.state.diag, wrong: stats().wrong,
  };
}

function timerBlock() {
  return `<div class="rescue-timer panel">
    <div class="rescue-timer-left">
      <span class="kicker">25 MIN · 闭卷</span>
      <h3>只写，不查模板</h3>
      <p>计时结束前只做默写；写完再检查。中途退出计时会保留。</p>
    </div>
    <div class="rescue-clock" id="rescueTimer">25:00</div>
    <div class="rescue-timer-actions">
      <button class="btn btn-primary btn-sm" data-timer-start>${icon('play',13)} 开始</button>
      <button class="btn btn-ghost btn-sm" data-timer-stop>停止</button>
    </div>
  </div>`;
}

function stepBlock(c) {
  const key1 = `rescue-${todayKey()}-1`;
  const key2 = `rescue-${todayKey()}-2`;
  const key3 = `rescue-${todayKey()}-3`;
  const first = c.cs.find(x => !caseState(x).closedPass);
  return `<div class="panel pad rescue-steps">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">本轮顺序</h3><span class="chip p0">只做三件</span></div>
    <button class="rescue-step ${isPlanDone(key1) ? 'done' : ''}" data-rescue-check="${key1}">
      <span class="rs-no">01</span>
      <span class="rs-txt"><b>先学后测 3 套</b><small>VLAN / Trunk / 静态：看模板 → 重新闭卷 → 写</small></span>
      <span class="rs-go" data-first-case>${icon('arrow-right',14)}</span>
    </button>
    <button class="rescue-step ${isPlanDone(key2) ? 'done' : ''}" data-rescue-check="${key2}" data-go-config>
      <span class="rs-no">02</span>
      <span class="rs-txt"><b>重测科二配置</b><small>限时 12 分钟，闭卷目标 80%</small></span>
      <span class="rs-go">${icon('arrow-right',14)}</span>
    </button>
    <button class="rescue-step ${isPlanDone(key3) ? 'done' : ''}" data-rescue-check="${key3}" data-go-drill>
      <span class="rs-no">03</span>
      <span class="rs-txt"><b>${c.wrong ? '错题重刷' : '高频 20 题'}</b><small>${c.wrong ? `${c.wrong} 道错题，先清一半` : '先做 20 题，把错题本建起来'}</small></span>
      <span class="rs-go">${icon('arrow-right',14)}</span>
    </button>
    <p class="tiny dim mt8">点整行勾选完成；点右侧箭头直接进入任务。${first ? `下一套建议：${esc(first.title)}。` : '六套已闭卷过关，可以退出抢救模式。'}</p>
  </div>`;
}

function caseGrid(c) {
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:6px"><h3 style="font-size:13px">六套：先学后测</h3><span class="chip ${c.closedPass === 6 ? 'ok' : 'high'}">${c.closedPass}/6 过关</span></div>
    <p class="rescue-guide-inline">不会写是正常的：点任意一套 →「先学模板」→ 抄一遍 →「重新闭卷」→ 默写。第一遍不计分。</p>
    <div class="rescue-case-grid">${c.cs.map(x => {
      const st = caseState(x);
      const label = st.closedPass ? '闭卷过关' : st.r?.closed ? `闭卷 ${Math.round(st.pct * 100)}%` : st.r ? `看过模板 ${Math.round(st.pct * 100)}%` : '未写';
      const cls = st.closedPass ? 'ok' : st.r?.closed ? 'high' : '';
      return `<button class="rescue-case ${st.closedPass ? 'pass' : ''}" data-open-case="${x.id}">
        <span class="rc-top"><span class="tag">${esc((x.level || '基础').replace('基础6套', '基础'))}</span><span class="chip ${cls}">${label}</span></span>
        <b>${esc(x.title)}</b>
        <small>${x.tokens.length} 个关键点</small>
      </button>`;
    }).join('')}</div>
    <p class="tiny dim mt8">只有闭卷 ≥80% 算这套过关；点重新闭卷清空后再测才按闭卷计。</p>
  </div>`;
}

export function renderRescue(view) {
  const c = counts();
  const diagPct = c.diag?.total ? c.diag.correct / c.diag.total : 0;
  const first = c.cs.find(x => !caseState(x).closedPass);
  const ets = effectiveExamTs(S.state.settings, DB.examTs);
  const cd = countdownParts(ets);
  const phaseLabel = (ets - Date.now()) > 0 ? `距考试 ${cd.days} 天 ${cd.hours} 时` : '手动练习视图（考期已过，可在设置改考期）';
  view.innerHTML = `<div class="rescue-head">
    <div>
      <div class="row wrap" style="gap:6px;margin-bottom:5px"><span class="chip p0">${icon('alert',11)} 科二抢救模式</span><span class="chip">${icon('clock',11)} ${phaseLabel}</span></div>
      <h1>只做能写出来的分</h1>
      <p>科一 ${c.diag ? `${Math.round(c.diag.score)}/75` : '未测'}，科二配置闭卷 ${c.cfg ? `${c.cfgPassed}/${c.cfgTotal}` : '未测'}，案例 ${c.closedPass}/6 闭卷过关。判据：闭卷提取，不看模板。</p>
    </div>
    <button class="btn btn-ghost btn-sm" data-exit-rescue>退出抢救</button>
  </div>

  <div class="rescue-scoreboard panel mt12">
    <div class="rs-score">
      <span>配置闭卷</span>
      <b style="color:${c.cfgPct >= 0.8 ? 'var(--mint)' : c.cfgPct >= 0.5 ? 'var(--amber)' : 'var(--red)'}">${c.cfgPassed}<small>/${c.cfgTotal}</small></b>
      <i>${c.cfg ? '按闭卷命中计' : '尚未测过'}</i>
      ${bar(c.cfgPct, levelCls(c.cfgPct))}
    </div>
    <div class="rs-score">
      <span>闭卷案例</span>
      <b style="color:${c.closedPass >= 6 ? 'var(--mint)' : 'var(--amber)'}">${c.closedPass}<small>/6</small></b>
      <i>写过 ${c.anyWritten}/6 · 闭卷 ${c.closedPass}</i>
      ${bar(c.closedPass / 6, c.closedPass >= 6 ? 'ok' : 'mid')}
    </div>
    <div class="rs-score">
      <span>科一估分</span>
      <b style="color:${diagPct >= 0.6 ? 'var(--mint)' : 'var(--amber)'}">${c.diag ? Math.round(c.diag.score) : '?'}<small>/75</small></b>
      <i>错题 ${c.wrong} 道</i>
      ${bar(diagPct, levelCls(diagPct))}
    </div>
  </div>

  ${timerBlock()}

  <div class="grid g5-7 mt12">
    ${stepBlock(c)}
    <div class="panel pad">
      <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">科一保底</h3><span class="chip">不铺开</span></div>
      <div class="weak-list">
        ${(c.diag?.modules || []).filter(m => m.total).sort((a, b) => a.pct - b.pct).slice(0, 4).map(m => `<div class="weak-row" style="cursor:default"><span class="nm">${esc(m.short || m.name)}</span><span class="pct">${Math.round(m.pct * 100)}%</span><span class="chip">${m.correct}/${m.total}</span></div>`).join('') || '<p class="small dim">先做 12 题摸底，才知道漏在哪。</p>'}
      </div>
      <p class="tiny dim mt8">只补两件事：子网速算 + 数据通信公式。其余时间全给科二。</p>
      <div class="row wrap mt8">
        <button class="btn btn-primary btn-sm" data-go-weak>按处方刷 20 题</button>
        <button class="btn btn-sm" data-go-report>看诊断报告</button>
        <button class="btn btn-sm" data-go-exam>全真模拟</button>
      </div>
    </div>
  </div>

  <div class="mt12">${caseGrid(c)}</div>

  <div class="panel pad mt12" style="border-color:rgba(255,114,114,.22);background:rgba(255,114,114,.03)">
    <div class="row" style="gap:10px;align-items:flex-start">${icon('alert',17)}<div><b style="font-size:12px">当前真实差距（按记录实时计算）</b><p class="small dim" style="margin-top:3px">配置诊断闭卷命中 ${c.cfg ? `${c.cfgPassed}/${c.cfgTotal}（${Math.round(c.cfgPct * 100)}%）` : '未测'}，六套基础案例闭卷过关 ${c.closedPass}/6（练过 ${c.anyWritten}/6）。看模板能写不等于闭卷能写；把六套闭卷都推到 80% 再扩范围。</p></div></div>
  </div>
  <div class="row wrap mt12" style="justify-content:space-between">
    <span class="tiny dim">抢救模式会一直作为首页，直到你手动退出。达标后建议退出，回到普通首页收口。</span>
    <button class="btn btn-sm" data-open-normal>去普通首页</button>
  </div>`;

  // 计时器
  const end = Number(sessionStorage.getItem(TKEY) || 0);
  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const updateTimer = () => {
    const el = $('#rescueTimer', view);
    if (!el) return;
    const e = Number(sessionStorage.getItem(TKEY) || 0);
    if (!e) { el.textContent = '25:00'; el.classList.remove('run'); return; }
    const left = Math.max(0, Math.round((e - Date.now()) / 1000));
    el.textContent = fmt(left);
    el.classList.toggle('run', left > 0);
    if (left <= 0) {
      clearInterval(timerId); timerId = null;
      sessionStorage.removeItem(TKEY);
      toast('25 分钟到，停笔，检查答案', 'warn');
    }
  };
  if (end && end > Date.now()) { updateTimer(); timerId = setInterval(updateTimer, 1000); }
  else { updateTimer(); }
  view._cleanup = () => { if (timerId) clearInterval(timerId); timerId = null; };

  $('[data-timer-start]', view)?.addEventListener('click', () => {
    sessionStorage.setItem(TKEY, String(Date.now() + 25 * 60 * 1000));
    if (timerId) clearInterval(timerId);
    timerId = setInterval(updateTimer, 1000);
    updateTimer();
    toast('25 分钟开始，只写不查', 'ok');
  });
  $('[data-timer-stop]', view)?.addEventListener('click', () => {
    sessionStorage.removeItem(TKEY);
    if (timerId) clearInterval(timerId);
    timerId = null;
    updateTimer();
    toast('计时已停止', 'warn');
  });

  // 任务勾选 + 跳转
  $$('[data-rescue-check]', view).forEach(el => el.addEventListener('click', e => {
    togglePlan(el.dataset.rescueCheck);
    el.classList.toggle('done');
    // 点整行只勾选，右侧箭头才跳转
    if (e.target.closest('[data-first-case]')) { openCase(first?.id || c.cs[0].id, view, { rescue: true, onSaved: () => { if (view._cleanup) view._cleanup(); renderRescue(view); } }); return; }
    if (e.target.closest('[data-go-config]')) { go('diagnostic', { start: 'config' }); return; }
    if (e.target.closest('[data-go-drill]')) { go('practice', { start: c.wrong ? 'wrong' : 'high' }); return; }
  }));
  $$('[data-open-case]', view).forEach(el => el.addEventListener('click', () => openCase(el.dataset.openCase, view, { rescue: true, onSaved: () => { if (view._cleanup) view._cleanup(); renderRescue(view); } })));
  $('[data-go-config]', view)?.addEventListener('click', e => { if (!e.target.closest('[data-rescue-check]')) go('diagnostic', { start: 'config' }); });
  $('[data-go-drill]', view)?.addEventListener('click', e => { if (!e.target.closest('[data-rescue-check]')) go('practice', { start: c.wrong ? 'wrong' : 'high' }); });
  $('[data-go-weak]', view)?.addEventListener('click', () => go('practice', { start: 'weak' }));
  $('[data-go-report]', view)?.addEventListener('click', () => go('diagnostic'));
  $('[data-go-exam]', view)?.addEventListener('click', () => go('exam'));
  $('[data-open-normal]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '退出抢救模式？', body: '会回到普通首页；图谱、音频、完整诊断重新出现。建议配置闭卷 ≥80% 且六套闭卷 ≥80% 后再退。', okText: '退出' });
    if (!ok) return;
    setSetting('rescueMode', false);
    toast('已退出抢救模式', 'ok');
    go('home');
  });
  $('[data-exit-rescue]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '退出抢救模式？', body: `当前配置 ${c.cfgPassed}/${c.cfgTotal}，闭卷案例 ${c.closedPass}/6。退出后入口会变多，确定现在退出？`, okText: '仍然退出', danger: true });
    if (!ok) return;
    setSetting('rescueMode', false);
    toast('已退出，回到普通首页', 'ok');
    go('home');
  });
}
