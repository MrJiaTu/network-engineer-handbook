// 今日指挥台（2027 备考目标卡 + 阶段路线 + 水平诊断 + 快捷入口 + 复盘）
import { DB } from '../data.js';
import { S, stats, togglePlan, isPlanDone, ensureCode, SYNC, effectiveExamTs } from '../store.js';
import { $, $$, esc, icon, ring, bar, toast, copyText, countdownParts, todayKey, scoreBand, fmtDate, openSheet } from '../ui.js';
import { go } from '../nav.js';
import { studyPhase, isProvisionalExamDate, PHASE_STAGES } from '../core/study-plan.js';

const HISTORY_WEAK = [
  { key: 'SEC', label: '网络安全', module: 'M-SEC', pct: 0 },
  { key: 'LAN', label: 'VLAN/STP', module: 'M-LAN', pct: 33 },
  { key: 'OSPF', label: 'OSPF', module: 'M-NET', pct: 0, point: 'P-NET-OSPF' },
  { key: 'NAT', label: 'ACL/NAT', module: 'M-NET', pct: 0, point: 'P-NET-ACL' },
  { key: 'NEW', label: '新增技术', module: 'M-NEW', pct: 0 },
  { key: 'COMM', label: '数据通信', module: 'M-COMM', pct: 50 },
];

function getTodayPlan() {
  if (!DB.plan?.days?.length) return null;
  const today = todayKey();
  return DB.plan.days.find(d => d.date === today) || null;
}

function currentDiag() {
  return S.state.diag || S.state.diagHistory?.[0] || null;
}

function readinessBlock() {
  const d = currentDiag();
  const st = stats();
  const caseDone = Object.keys(S.state.cases || {}).length;
  const cross = `<div class="readiness-extra">
    <div class="rx"><span>诊断估分</span><b class="${d ? 'mint' : ''}">${d ? `${Math.round(d.score)}/75` : '未测'}</b></div>
    <div class="rx"><span>错题待清</span><b>${st.wrong} 道</b></div>
    <div class="rx"><span>案例覆盖</span><b>${caseDone}/9</b></div>
  </div>`;
  if (!d) {
    return `<div class="panel readiness-card panel-glow">
      <div class="card-kicker">BASELINE · 起点定位</div>
      <div class="readiness-main">
        ${ring(0, { size: 92, stroke: 7, color: 'var(--amber)', label: '?', sub: '未诊断' })}
        <div class="readiness-info">
          <h3>当前水平：还没有测</h3>
          <p>先做 12 道正式题摸底（约 10 分钟，选项已均衡打乱），系统会直接给出模块短板和训练处方。</p>
          <div class="readiness-cta">
            <button class="btn btn-primary btn-sm" data-go="diagnostic" data-params='{"start":"quick"}'>${icon('target',14)} 12 题摸底</button>
            <button class="btn btn-sm" data-go="diagnostic" data-params='{"start":"full"}'>36 题完整诊断</button>
          </div>
        </div>
      </div>
      ${cross}
      <div class="readiness-history"><b>备考顺序建议：</b>摸底定位 → 弱项刷题 → 案例闭卷，三步交叉验证。</div>
    </div>`;
  }
  const pct = d.total ? d.correct / d.total : 0;
  const band = scoreBand(pct);
  const weakest = (d.modules || []).filter(m => m.total > 0).sort((a, b) => a.pct - b.pct).slice(0, 3);
  return `<div class="panel readiness-card panel-glow">
    <div class="card-kicker">BASELINE · 最近一次摸底</div>
    <div class="readiness-main">
      ${ring(pct, { size: 92, stroke: 7, color: band.color, label: `${Math.round(d.score)}`, sub: `/75 估分` })}
      <div class="readiness-info">
        <div class="row wrap" style="gap:6px;margin-bottom:4px">
          <span class="score-band" style="color:${band.color};border-color:color-mix(in srgb, ${band.color} 35%, transparent);background:color-mix(in srgb, ${band.color} 10%, transparent)">${band.label}</span>
          <span class="chip">${d.mode === 'quick' ? '快速摸底 12 题' : '完整诊断 36 题'}</span>
        </div>
        <h3>${d.correct}/${d.total} 正确 · ${fmtDate(Date.parse(d.date))}</h3>
        <p>${band.desc}</p>
        <div class="readiness-cta">
          <button class="btn btn-amber btn-sm" data-go="diagnostic">${icon('flag',14)} 看处方 / 重测</button>
          <button class="btn btn-sm" data-go="practice" data-params='{"start":"weak"}'>按弱项刷 20 题</button>
          ${!S.state.configDiag ? `<button class="btn btn-sm" data-go="diagnostic" data-params='{"start":"config"}'>测科二配置</button>` : ''}
        </div>
      </div>
    </div>
    ${cross}
    <div class="readiness-history"><b>本次最弱：</b>${weakest.map(m => `${esc(m.short || m.name)} ${Math.round(m.pct * 100)}%`).join(' · ') || '没有明显短板，保持手感'}</div>
  </div>`;
}

function taskRows(tasks, type, date) {
  return tasks.map((t, i) => {
    const key = `${date}-${type}-${i}`;
    const done = isPlanDone(key);
    const paramsObj = t.params || (t.mode ? { start: t.mode, ...(t.point ? { point: t.point } : {}) } : (t.point ? { point: t.point } : {}));
    return `<button class="task ${done ? 'done' : ''}" data-task="${key}" data-route="${t.route || ''}" data-audio="${t.audio || ''}" data-params='${esc(JSON.stringify(paramsObj))}' type="button">
      <span class="box">${icon('check', 9)}</span>
      <span class="task-label">${esc(t.label)}</span>
      <span class="task-min">${t.minutes ? t.minutes + '′' : ''}</span>
    </button>`;
  }).join('');
}

function todayBlock(daysLeft, prov, cd) {
  const plan = getTodayPlan();
  if (plan) {
    return `<div class="panel today-card panel-glow">
      <div class="today-head">
        <div><h3>${esc(plan.theme)}</h3><p>${plan.weekday} · 推荐 ${plan.recommended.reduce((a, b) => a + (b.minutes || 0), 0)} 分钟 · 最低 20 分钟</p></div>
        <span class="d-badge">${plan.d}</span>
      </div>
      <div class="task-group-label">最低完成线 · 不断档</div>
      <div class="task-list">${taskRows(plan.minimum, 'min', plan.date)}</div>
      <div class="task-group-label">推荐线 · 有效提分</div>
      <div class="task-list">${taskRows(plan.recommended, 'rec', plan.date)}</div>
      <div class="today-warning">${icon('alert', 12)} ${esc(plan.warning)}</div>
    </div>`;
  }
  const phase = studyPhase(daysLeft);
  const curIdx = PHASE_STAGES.findIndex(s => s.key === phase.key);
  const stepsHtml = PHASE_STAGES.map((s, i) => `<div class="phase-step ${i === curIdx ? 'on' : i < curIdx && curIdx > 0 ? 'done' : ''}">
    <span class="ps-dot">${i < curIdx && curIdx > 0 ? icon('check', 10) : `<i>${i + 1}</i>`}</span>
    <div class="ps-txt"><b>${s.name}</b><small>${s.range}</small></div>
  </div>`).join('');
  return `<div class="panel today-card phase-card panel-glow" data-phase-card="${phase.key}">
    <div class="today-head">
      <div><span class="kicker">STUDY ROADMAP · 阶段路线</span><h3 style="margin-top:4px">${phase.name} · 按当前剩余时间定制</h3></div>
      <span class="d-badge">${daysLeft > 0 && cd ? `剩 ${cd.days} 天 ${cd.hours} 时` : (daysLeft > 0 ? `剩 ${daysLeft} 天` : '考期已过')}</span>
    </div>
    <div class="phase-steps">${stepsHtml}</div>
    <p class="phase-summary">${esc(phase.summary)}</p>
    <div class="task-group-label">本阶段建议动作 · 点击勾选或直接开始</div>
    <div class="task-list">${taskRows(phase.tasks, 'phase', todayKey())}</div>
    <div class="phase-foot">${icon('check', 12)} <span>勾选进度自动保存${prov ? '；2027 上具体场次以官方通告与准考证为准，改考期后阶段自动重算' : '并支持跨设备同步'}。</span></div>
  </div>`;
}

function weakBlock() {
  const d = currentDiag();
  const rows = HISTORY_WEAK.map(w => {
    let pct = w.pct;
    let label = '历史';
    if (d?.modules) {
      const m = d.modules.find(x => x.id === w.module);
      if (m && m.total) { pct = Math.round(m.pct * 100); label = '诊断'; }
    }
    if (d?.weak && w.point) {
      const p = d.weak.find(x => x.point === w.point);
      if (p) { pct = Math.round(p.pct * 100); label = '诊断'; }
    }
    return `<button class="weak-item" data-weak-module="${w.module}" data-weak-point="${w.point || ''}">
      <span class="wt"><b>${esc(w.label)}</b><span class="chip ${pct >= 80 ? 'ok' : pct >= 60 ? 'fuzzy' : 'p0'}">${pct}%</span></span>
      ${bar(pct / 100, '', '')}
      <span class="wb">${label}${w.point ? '' : '模块均分'}</span>
    </button>`;
  }).join('');
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:12px"><div><h3 style="font-size:14px">重点薄弱模块速览</h3><p class="tiny dim" style="margin-top:3px">历史薄弱记录 + 最新诊断结果；点卡片直达对应训练</p></div><button class="link-btn" data-go="graph">全部考点 ${icon('chevron-right',12)}</button></div>
    <div class="weak-grid">${rows}</div>
  </div>`;
}

function quickBlock() {
  return `<div class="quick-grid">
    <button class="quick" data-go="diagnostic" data-params='{"start":"quick"}'>
      <span class="qi">${icon('target',17)}</span><b>12 题摸底</b><span>10 分钟 · 快速定位漏分点</span></button>
    <button class="quick amber" data-go="practice" data-params='{"start":"high"}'>
      <span class="qi">${icon('flame',17)}</span><b>高频 20 题</b><span>P0 考点优先 · 选项已打乱</span></button>
    <button class="quick violet" data-go="cases">
      <span class="qi">${icon('terminal',17)}</span><b>案例闭卷默写</b><span>6 大套路 · 科二保底</span></button>
    <button class="quick cyan" data-go="audio">
      <span class="qi">${icon('headphones',17)}</span><b>通勤听音频</b><span>${DB.audio.length} 段 · ASR 如实标注</span></button>
    <button class="quick slate" data-go="exam">
      <span class="qi">${icon('clock',17)}</span><b>全真模拟</b><span>科一 75 空 · 科二 4 案例</span></button>
  </div>`;
}

function syncBlock() {
  const code = ensureCode();
  const display = code.replace(/(.{4})/g, '$1-').replace(/-$/, '');
  const ok = SYNC.status === 'ok';
  return `<div class="memo sync-banner">
    ${icon(ok ? 'cloud' : 'sync', 17)}
    <div style="flex:1;min-width:0">
      <b>手机与电脑同步学习进度</b>
      <p>同步码 <span class="mono" style="color:var(--brand);letter-spacing:.05em;font-weight:600">${esc(display)}</span> · 手机打开本站输入同一码即可合并进度</p>
    </div>
    <button class="btn btn-sm" data-copy-code>${icon('copy',12)} 复制同步码</button>
  </div>`;
}

function examMemo(ets, prov) {
  const d = new Date(ets);
  const p = n => String(n).padStart(2, '0');
  const label = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  const past = ets < Date.now() - 86400000;
  const re = S.state.realExam;
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:10px"><h3 style="font-size:14px">${past ? '考后复盘与真实成绩' : '目标考期与考试规则'}</h3><span class="chip ${prov ? 'high' : 'mid'}">${esc(label.slice(5))}${prov ? ' 暂定' : ''}</span></div>
    ${past && re && re.taken
      ? `<div class="memo mb8 real-score-memo" style="display:block"><b style="color:var(--mint)">真实成绩：科一 ${re.p1 ?? '?'} · 科二 ${re.p2 ?? '?'} ${re.p1 >= 45 && re.p2 >= 45 ? '（双科过线）' : '（未双过线）'}</b><p class="tiny dim mt4">${esc(re.examDate || '')}${re.notes ? ' · ' + esc(re.notes.slice(0, 60)) : ''}</p></div>`
      : `<div class="memo mb8" style="display:block"><b>${past ? '还没有录入本场真实成绩' : prov ? '2027 上半年目标（暂定 5 月 22 日）' : '当前生效目标考期'}</b><p class="tiny dim mt4">${past ? '录入真实两科成绩，检验训练效果。' : `暂按 ${label} 倒计时，官方批次日期公布后点下方按钮改成精确场次时间即可。`}</p></div>`}
    <div class="memo mb8">${icon('clock',16)}<div><b>两科各 75 分 · 各 45 分过线</b><p>单科成绩不保留，须同一次双科达标；连考时长以当次官方通告为准。</p></div></div>
    <button class="btn ${past ? 'btn-primary' : 'btn-ghost'} btn-sm mt12 btn-block" data-go="me" data-params='{"focus":"realExam"}'>${past ? '录入/查看真实成绩与复盘' : '修改考期或录入历史真实成绩'}</button>
    ${DB.plan?.overlooked?.length ? `<div class="mt8 center"><button class="link-btn" data-overlooked>${icon('alert',13)} 查看容易疏忽的考前清单</button></div>` : ''}
  </div>`;
}

function overlookedSheet() {
  const items = DB.plan?.overlooked || [];
  openSheet({
    title: '考前容易疏忽的事', sub: '按重要度排序，考前逐项自查',
    body: `<div style="display:flex;flex-direction:column;gap:8px">${items.map((x, i) => `<div class="point-block" style="margin-top:0">
      <h5>${String(i + 1).padStart(2, '0')} · ${esc(x.title)}</h5>
      <p>${esc(x.detail)}</p>
      <p style="color:var(--amber);margin-top:5px">→ ${esc(x.action)}</p>
    </div>`).join('')}</div>`,
    actions: `<button class="btn btn-primary btn-sm" data-sheet-close>知道了</button>`,
  });
}

function heroTopologySvg() {
  return `<svg class="hero-topology" viewBox="0 0 460 260" fill="none" aria-hidden="true">
    <g stroke="currentColor" stroke-width="1.2" opacity=".28">
      <path d="M60 130 150 60l100 22 110-50M150 60l40 110 100-88M190 170l110 40 60-178M230 82l-40 88m40-88 110 28m-90 60 90-60M60 130l90 40m60-160 40 72m-20-110 20 38"/>
    </g>
    <g fill="currentColor">
      <circle cx="60" cy="130" r="5"/><circle cx="150" cy="60" r="7" opacity=".55"/><circle cx="250" cy="82" r="9" opacity=".7"/>
      <circle cx="190" cy="170" r="6" opacity=".5"/><circle cx="300" cy="210" r="7" opacity=".55"/><circle cx="360" cy="32" r="5" opacity=".45"/>
      <circle cx="340" cy="110" r="4" opacity=".4"/><circle cx="210" cy="10" r="4" opacity=".35"/>
    </g>
  </svg>`;
}

export function renderHome(view) {
  const ets = effectiveExamTs(S.state.settings, DB.examTs);
  const cd = countdownParts(ets);
  const diff = ets - Date.now();
  const daysLeft = Math.ceil(diff / 86400000);
  const prov = isProvisionalExamDate(ets);
  const dObj = new Date(ets);
  const p2 = n => String(n).padStart(2, '0');
  const examDateText = `${dObj.getFullYear()}-${p2(dObj.getMonth() + 1)}-${p2(dObj.getDate())} ${p2(dObj.getHours())}:${p2(dObj.getMinutes())}`;
  const term = (dObj.getMonth() + 1) <= 6 ? '上半年' : '下半年';
  const st = stats();
  const d = currentDiag();

  view.innerHTML = `
    <section class="hero fade-in">
      ${heroTopologySvg()}
      <div class="hero-top">
        <span class="hero-title">${dObj.getFullYear()} 年${term}目标 · 网络工程师（中级）</span>
        <span class="hero-status"><span class="pulse"></span>${prov ? '暂定考期 · 以官方通告为准' : (diff > 0 ? '目标考期进行中' : '进入考后复盘')}</span>
      </div>
      <div class="hero-main">
        <div class="hero-left">
          <div class="count-block">
            ${diff > 0
              ? `<span class="count-num" id="homeCountdown">${cd.days}</span><span class="count-unit">天<b>${cd.hours}</b>时<b>${cd.mins}</b>分</span>`
              : `<span class="count-num count-num-text" id="homeCountdownText">复盘</span><span class="count-unit">看真实分<b>再定计划</b></span>`}
          </div>
          <div class="count-date">${diff > 0 ? `目标开考 ${examDateText}${prov ? '（暂定，以软考办通告与准考证为准）' : ''}` : `考期（${examDateText}）已过 · 可在设置改下一次考期`}</div>
          <div class="hero-facts">
            <span>${icon('clock',13)} 全国统考 · 两科机考连考</span>
            <span>${icon('flag',13)} 各 75 分 · 45 分过线</span>
            <span>${icon('alert',13)} 单科成绩不保留</span>
          </div>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" data-go="diagnostic" data-params='{"start":"quick"}'>${icon('target',15)} ${d ? '重新摸底校准' : '先做 12 题摸底'}</button>
            <button class="btn btn-lg" data-go="practice" data-params='{"start":"high"}'>${icon('bolt',15)} 直接刷高频</button>
          </div>
        </div>
        <div class="hero-side">
          <div class="hero-ring-box">
            ${ring(d ? (d.correct / d.total) : 0, { size: 88, stroke: 7, color: d ? scoreBand(d.correct / d.total).color : 'var(--brand)', label: d ? `${Math.round(d.score)}` : '未测', sub: d ? '当前估分' : '水平' })}
          </div>
          <div class="hero-kpis">
            <div><span>清单已掌握</span><b>${st.mastered} <small>/ ${DB.points.length}</small></b></div>
            <div><span>错题待清</span><b>${st.wrong}</b></div>
          </div>
        </div>
      </div>
    </section>
    <div class="grid g7-5 mt16">
      <div class="stack">${readinessBlock()}${syncBlock()}</div>
      ${todayBlock(daysLeft, prov, cd)}
    </div>
    <div class="section-title"><h2>快捷入口 · 随时开练</h2><span class="hint">每天 20 分钟也不断档</span></div>
    ${quickBlock()}
    <div class="grid g5-7 mt16">
      ${weakBlock()}
      ${examMemo(ets, prov)}
    </div>
    <div class="home-basis-note">
      现行考纲：《网络工程师考试大纲》（2024 年审定通过，2025 年起施行）· 配套教材：《网络工程师教程》第 6 版。2027 年具体考试日期与场次以官方通告和准考证为准；诊断与模拟为抽样练习，正式水平以真实考试与闭卷复现交叉验证。
    </div>`;

  const tick = () => {
    const el = $('#homeCountdown');
    if (!el) return;
    const c = countdownParts(effectiveExamTs(S.state.settings, DB.examTs));
    el.textContent = c.days;
    const unit = el.nextElementSibling;
    if (unit) unit.innerHTML = `天<b>${c.hours}</b>时<b>${c.mins}</b>分`;
  };
  const timer = setInterval(tick, 30000);
  view._cleanup = () => clearInterval(timer);

  $$('[data-go]', view).forEach(el => el.addEventListener('click', e => {
    e.stopPropagation();
    const params = el.dataset.params ? JSON.parse(el.dataset.params) : {};
    go(el.dataset.go, params);
  }));
  $$('.task', view).forEach(el => el.addEventListener('click', () => {
    const key = el.dataset.task;
    const route = el.dataset.route;
    const audio = el.dataset.audio;
    const params = el.dataset.params ? JSON.parse(el.dataset.params) : {};
    togglePlan(key);
    el.classList.toggle('done');
    if (audio) { go('audio', { play: audio }); return; }
    if (route) setTimeout(() => go(route, params), 160);
  }));
  $('[data-copy-code]', view)?.addEventListener('click', () => copyText(ensureCode().replace(/(.{4})/g, '$1-').replace(/-$/, '')));
  $('[data-overlooked]', view)?.addEventListener('click', overlookedSheet);
  $$('.weak-item', view).forEach(el => {
    el.addEventListener('click', () => {
      const module = el.dataset.weakModule;
      const point = el.dataset.weakPoint;
      if (point) go('practice', { start: 'point', point });
      else go('graph', { module });
    });
  });
}
