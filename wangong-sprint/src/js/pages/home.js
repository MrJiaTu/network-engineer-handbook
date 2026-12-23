// 今日指挥台
import { DB, modulePoints, getPoint } from '../data.js';
import { S, stats, togglePlan, isPlanDone, ensureCode, SYNC, effectiveExamTs } from '../store.js';
import { $, $$, esc, icon, ring, bar, toast, copyText, countdownParts, todayKey, scoreBand, fmtDur, fmtDate, pointBadges, openSheet } from '../ui.js';
import { go, openPoint } from '../nav.js';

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
    <div class="rx"><span>诊断</span><b class="${d ? 'mint' : ''}">${d ? `${Math.round(d.score)}/75` : '未测'}</b></div>
    <div class="rx"><span>错题复现</span><b>${st.wrong} 道待清</b></div>
    <div class="rx"><span>案例默写</span><b>${caseDone}/9</b></div>
  </div>`;
  if (!d) {
    return `<div class="panel readiness-card panel-glow">
      <div class="readiness-main">
        ${ring(0, { size: 96, stroke: 7, color: '#ffb454', label: '?', sub: '未诊断' })}
        <div class="readiness-info">
          <h3>当前水平：还没有测</h3>
          <p>历史只能说明 5 月的薄弱模块，不能代表现在。先做 12 题摸底，约 10 分钟；结果会直接给出模块短板和模块处方。</p>
          <div class="readiness-cta">
            <button class="btn btn-primary btn-sm" data-go="diagnostic" data-params='{"start":"quick"}'>${icon('target',14)} 12 题摸底</button>
            <button class="btn btn-sm" data-go="diagnostic" data-params='{"start":"full"}'>36 题完整诊断</button>
          </div>
        </div>
      </div>
      ${cross}
      <div class="readiness-history"><b>5 月最弱：</b>网络安全 0% · VLAN/STP 33% · OSPF 0% · ACL/NAT 0%</div>
    </div>`;
  }
  const pct = d.total ? d.correct / d.total : 0;
  const band = scoreBand(pct);
  const weakest = (d.modules || []).filter(m => m.total > 0).sort((a, b) => a.pct - b.pct).slice(0, 3);
  return `<div class="panel readiness-card panel-glow">
    <div class="readiness-main">
      ${ring(pct, { size: 96, stroke: 7, color: band.color, label: `${Math.round(d.score)}`, sub: `/75 估分` })}
      <div class="readiness-info">
        <div class="row wrap" style="gap:6px;margin-bottom:2px">
          <span class="score-band" style="color:${band.color};border-color:${band.color}55;background:${band.color}10">${band.label}</span>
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

function taskRows(tasks, type, date, prefix = '') {
  return tasks.map((t, i) => {
    const key = `${date}-${type}-${i}`;
    const done = isPlanDone(key);
    const clickable = t.route || t.audio;
    return `<button class="task ${done ? 'done' : ''}" data-task="${key}" data-route="${t.route || ''}" data-audio="${t.audio || ''}" data-params='${esc(JSON.stringify(t.mode ? { start: t.mode, point: t.point || '' } : (t.point ? { point: t.point } : {})))}' type="button">
      <span class="box">${icon('check', 9)}</span>
      <span class="task-label">${esc(t.label)}</span>
      <span class="task-min">${t.minutes ? t.minutes + '′' : ''}</span>
    </button>`;
  }).join('');
}

function todayBlock() {
  const plan = getTodayPlan();
  const st = stats();
  if (!plan) {
    return `<div class="panel today-card">
      <div class="today-head"><div><h3>非固定冲刺日 · 按证据推进</h3><p>未命中固定冲刺日，按当前诊断与错题推进即可。</p></div></div>
      <p class="small muted">做 12 题诊断定位薄弱模块、刷高频题、或做案例闭卷默写，进度都会自动保存。</p>
      <div class="readiness-cta"><button class="btn btn-primary btn-sm" data-go="diagnostic">${icon('target',14)} 做诊断</button><button class="btn btn-sm" data-go="practice">刷题</button></div>
    </div>`;
  }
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

function weakBlock() {
  const d = currentDiag();
  const rows = HISTORY_WEAK.map(w => {
    let pct = w.pct;
    let label = '5月';
    if (d?.modules) {
      const m = d.modules.find(x => x.id === w.module);
      if (m && m.total) { pct = Math.round(m.pct * 100); label = '诊断'; }
    }
    if (d?.weak && w.point) {
      const p = d.weak.find(x => x.point === w.point);
      if (p) { pct = Math.round(p.pct * 100); label = '诊断'; }
    }
    const color = pct >= 80 ? 'var(--mint)' : pct >= 60 ? 'var(--amber)' : 'var(--red)';
    return `<button class="weak-item" data-weak-module="${w.module}" data-weak-point="${w.point || ''}">
      <span class="wt"><b>${esc(w.label)}</b><span class="chip ${pct >= 80 ? 'ok' : pct >= 60 ? 'fuzzy' : 'p0'}">${pct}%</span></span>
      ${bar(pct / 100, '', '')}
      <span class="wb">${label}${w.point ? '' : '模块均分'}</span>
    </button>`;
  }).join('');
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:10px"><div><h3 style="font-size:13px">6 个历史薄弱点</h3><p class="tiny dim" style="margin-top:2px">5 月记录 + 本次诊断；点一下直接刷该模块</p></div><button class="link-btn" data-go="graph">看图谱 ${icon('chevron-right',12)}</button></div>
    <div class="weak-grid">${rows}</div>
  </div>`;
}

function quickBlock() {
  return `<div class="quick-grid">
    <button class="quick" data-go="diagnostic" data-params='{"start":"quick"}'>
      <span class="qi">${icon('target',16)}</span><b>12 题摸底</b><span>10 分钟 · 先知道哪漏分</span></button>
    <button class="quick amber" data-go="practice" data-params='{"start":"high"}'>
      <span class="qi">${icon('flame',16)}</span><b>高频 20 题</b><span>P0 考点 · 选项已打乱</span></button>
    <button class="quick violet" data-go="cases">
      <span class="qi">${icon('terminal',16)}</span><b>6 大案例套路</b><span>默写命令 · 科二保底</span></button>
    <button class="quick cyan" data-go="audio">
      <span class="qi">${icon('headphones',16)}</span><b>听音频</b><span>${DB.audio.length} 段 · 通勤/睡前</span></button>
    <button class="quick violet" data-go="exam">
      <span class="qi">${icon('target',16)}</span><b>全真模拟</b><span>科一 75 空 · 科二 4 案例</span></button>
  </div>`;
}

function timelineBlock() {
  const plan = DB.plan;
  if (!plan) return '';
  const today = todayKey();
  return `<div class="timeline">${plan.days.map(d => `<button class="tl-day ${d.date === today ? 'today' : ''}" data-date="${d.date}" style="text-align:left">
    <span class="d"><b>${d.d}</b><span>${d.date.slice(5).replace('-', '/')}</span></span>
    <h4>${esc(d.theme)}</h4>
    <p>${esc(d.focus.join(' · '))}</p>
    <span class="tl-line"></span>
  </button>`).join('')}</div>`;
}

function syncBlock() {
  const code = ensureCode();
  const display = code.replace(/(.{4})/g, '$1-').replace(/-$/, '');
  const ok = SYNC.status === 'ok';
  return `<div class="memo">
    ${icon(ok ? 'cloud' : 'sync', 16)}
    <div style="flex:1;min-width:0">
      <b>手机和电脑同步</b>
      <p>同步码 <span class="mono" style="color:var(--mint);letter-spacing:.06em">${esc(display)}</span>。在手机上打开本站，进「同步与设置」输入同一同步码即可。</p>
    </div>
    <button class="btn btn-sm" data-copy-code>${icon('copy',12)} 复制</button>
  </div>`;
}

function examMemo(ets) {
  const d = new Date(ets);
  const p = n => String(n).padStart(2, '0');
  const label = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  const past = ets < Date.now() - 86400000;
  const re = S.state.realExam;
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:9px"><h3 style="font-size:13px">${past ? '考后复盘' : '考试安排'}</h3><span class="chip high">${esc(label.slice(5))}</span></div>
    ${past && re && re.taken ? `<div class="memo mb8" style="display:block"><b style="color:var(--mint)">真实成绩：科一 ${re.p1 ?? '?'} · 科二 ${re.p2 ?? '?'} ${re.p1 >= 45 && re.p2 >= 45 ? '（双科过线）' : '（未双过线）'}</b><p class="tiny dim mt4">${esc(re.examDate || '')}${re.notes ? ' · ' + esc(re.notes.slice(0, 60)) : ''}</p></div>` : `<div class="memo mb8" style="display:block"><b>${past ? '还没有录入本场真实成绩' : '当前生效考期'}</b><p class="tiny dim mt4">${past ? '录入真实两科成绩，检验冲刺台是否真正帮你过线。' : '开考时间 ' + label + '，可在设置中调整下一次考试日期。'}</p></div>`}
    <div class="grid" style="gap:7px">
      <div class="memo">${icon('clock',16)}<div><b>两科 75 分制</b><p>各 45 分过线，单科成绩不保留；具体连考时长以当次官方通知为准。</p></div></div>
    </div>
    <button class="btn btn-primary btn-sm mt12" data-go="me" data-params='{"focus":"realExam"}'>${past ? '录入/查看真实成绩与复盘' : '修改考期或提前记录目标'}</button>
    ${DB.plan?.overlooked?.length ? `<div class="mt8"><button class="link-btn" data-overlooked>${icon('alert',13)} 容易疏忽的检查清单</button></div>` : ''}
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
    actions: `<button class="btn btn-primary btn-sm" data-sheet-close>知道了</button>`
  });
}

export function renderHome(view) {
  const plan = getTodayPlan();
  const d = currentDiag();
  const ets = effectiveExamTs(S.state.settings, DB.examTs);
  const cd = countdownParts(ets);
  const diff = ets - Date.now();
  const dObj = new Date(ets);
  const examDateText = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')} ${String(dObj.getHours()).padStart(2, '0')}:${String(dObj.getMinutes()).padStart(2, '0')}`;
  const dateLabel = diff > 0 ? (plan ? `${plan.weekday} · ${plan.d}` : '按模块证据推进') : '考期已过 · 可在设置改下一次日期';
  view.innerHTML = `
    <section class="hero fade-in">
      <div class="hero-top">
        <span class="hero-title">${dObj.getFullYear()} 年考期 · 网络工程师（中级）</span>
        <span class="hero-status"><span class="pulse"></span>湖北考区 · 两科连考</span>
      </div>
      <div class="hero-main">
        <div>
          <div class="count-block">
            ${diff > 0 ? `<span class="count-num" id="homeCountdown">${cd.days}</span><span class="count-unit">天<b>${cd.hours}</b>时<b>${cd.mins}</b>分</span>` : `<span class="count-num" style="font-size:32px">复盘</span><span class="count-unit">看真实分<b>再定计划</b></span>`}
          </div>
          <div class="count-date">${diff > 0 ? `距 ${examDateText} 开考 · ` + esc(dateLabel) : `考期（${examDateText}）已过 · 可在设置改下一次考期`}</div>
          <div class="hero-facts">
            <span>${icon('clock',13)} 两科机考连考</span>
            <span>${icon('flag',13)} 各 75 分 · 45 分过线</span>
            <span>${icon('alert',13)} 单科成绩不保留</span>
          </div>
          <div class="hero-actions">
            <button class="btn btn-primary" data-go="diagnostic" data-params='{"start":"quick"}'>${icon('target',15)} 先做 12 题摸底</button>
            <button class="btn" data-go="practice" data-params='{"start":"high"}'>${icon('bolt',15)} 直接刷高频</button>
          </div>
        </div>
        <div class="hero-side">
          <div class="mini"><b>${stats().mastered} / 92</b>清单掌握</div>
          ${ring(d ? (d.correct / d.total) : 0, { size: 78, stroke: 6, color: d ? scoreBand(d.correct / d.total).color : '#274662', label: d ? `${Math.round(d.score)}` : '?', sub: d ? '估分' : '未测' })}
        </div>
      </div>
    </section>
    <div class="grid g7-5 mt16">
      <div class="stack">${readinessBlock()}${syncBlock()}</div>
      ${todayBlock()}
    </div>
    <div class="section-title"><h2>今天先做这些</h2><span class="hint">最低 20 分钟也算赢</span></div>
    ${quickBlock()}
    <div class="grid g5-7 mt16">
      ${weakBlock()}
      ${examMemo(ets)}
    </div>
    ${plan ? `<div class="section-title"><h2>冲刺参考路线</h2><span class="hint">历史冲刺日参考</span></div>${timelineBlock()}` : ''}
    <div class="mt16" style="font-size:10px;color:var(--dim);line-height:1.7">
      依据：2024 年审定《网络工程师考试大纲》、第 6 版教程。诊断与模拟为抽样练习，正式水平以真实考试与闭卷复现交叉验证。
    </div>`;

  // 倒计时动态更新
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

  // 事件
  $$('[data-go]', view).forEach(el => el.addEventListener('click', e => {
    e.stopPropagation();
    const params = el.dataset.params ? JSON.parse(el.dataset.params) : {};
    go(el.dataset.go, params);
  }));
  $$('.task', view).forEach(el => el.addEventListener('click', e => {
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
  $$('.tl-day', view).forEach(el => el.addEventListener('click', () => {
    if (el.dataset.date === todayKey()) { toast('今天就是这一天'); return; }
    toast('路线是参考，按今天处方执行即可');
  }));
}
