// 刷题、错题本、SM-2
import { DB, getPoint, moduleColor, pointQuestions, searchPoints } from '../data.js';
import { S, stats, recordAttempt, wrongList, dueQuestions, getStatus, clearWrong, bookmarkWrong } from '../store.js';
import { $, $$, esc, icon, ring, bar, openSheet, closeSheet, toast, confirmDialog, emptyState, levelOf } from '../ui.js';
import { go } from '../nav.js';
import { openPointSheet } from './graph.js';

let P = { mode: null, ids: [], idx: 0, chosen: null, revealed: false, results: [], startedAt: 0, done: new Set() };

function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
function weakPointsFromDiag() {
  const d = S.state.diag || S.state.diagHistory?.[0];
  if (d?.weak?.length) return d.weak.map(x => x.point);
  const hist = ['P-SEC-SM','P-SEC-IPSEC','P-SEC-FW','P-SEC-ATTACK','P-LAN-VLAN','P-LAN-STP','P-NET-OSPF','P-NET-ACL','P-NET-NAT','P-NEW-SDN','P-NEW-5G','P-NEW-ZT','P-COMM-SHANNON','P-COMM-ECC'];
  return hist;
}
function buildIds(mode, param = '') {
  const s1 = DB.mcq.filter(q => q.subject !== 2);
  const all = (mode === 'point' || mode === 'module') ? DB.mcq : s1;
  if (mode === 'high') {
    const p0 = all.filter(q => DB.pointMap[q.point]?.priority === 'P0' && q.freq === '高频');
    const rest = all.filter(q => q.freq === '高频' && DB.pointMap[q.point]?.priority !== 'P0');
    return [...shuffle(p0), ...shuffle(rest)].slice(0, 20).map(q => q.id);
  }
  if (mode === 'weak') {
    const pts = new Set(weakPointsFromDiag());
    const pool = all.filter(q => pts.has(q.point));
    const rest = all.filter(q => !pts.has(q.point) && (DB.pointMap[q.point]?.historyWeak || q.freq === '高频'));
    return [...shuffle(pool), ...shuffle(rest)].slice(0, 20).map(q => q.id);
  }
  if (mode === 'wrong') return wrongList().map(x => x.q.id).slice(0, 20);
  if (mode === 'due') return dueQuestions(30).map(q => q.id);
  if (mode === 'module') return shuffle(all.filter(q => q.module === param)).slice(0, 20).map(q => q.id);
  if (mode === 'point') return shuffle(pointQuestions(param)).slice(0, 20).map(q => q.id);
  if (mode === 'all') return shuffle(all).slice(0, 30).map(q => q.id);
  return shuffle(all).slice(0, 15).map(q => q.id);
}
function startQuiz(mode, view, param = '') {
  const ids = buildIds(mode, param);
  if (!ids.length) { toast('这个模式暂时没有题：可能没有错题或到期题', 'warn'); return; }
  P = { mode, ids, idx: 0, chosen: null, revealed: false, results: [], startedAt: Date.now(), done: new Set(), param };
  renderQuiz(view);
}

function statCards() {
  const st = stats();
  return `<div class="practice-stats">
    <div class="pstat"><b>${st.attempted}<span class="dim" style="font-size:10px">/${DB.mcq.length}</span></b><span>练过的题</span></div>
    <div class="pstat"><b style="color:${st.accuracy >= .7 ? 'var(--mint)' : st.accuracy >= .5 ? 'var(--amber)' : 'var(--red)'}">${Math.round(st.accuracy * 100)}%</b><span>累计正确率</span></div>
    <div class="pstat"><b>${st.wrong}</b><span>错题本</span></div>
    <div class="pstat"><b>${st.due}</b><span>SM-2 到期</span></div>
  </div>`;
}

function modeCards() {
  return `<div class="mode-grid">
    <button class="mode-card" data-start="high"><span class="mi">${icon('flame',14)}</span><b>高频 20 题</b><span>P0 优先 · 选项已打乱</span></button>
    <button class="mode-card" data-start="weak"><span class="mi" style="background:rgba(255,114,114,.08);color:var(--red)">${icon('target',14)}</span><b>弱项 20 题</b><span>诊断最低模块 + 5 月薄弱</span></button>
    <button class="mode-card" data-start="wrong"><span class="mi" style="background:rgba(255,180,84,.08);color:var(--amber)">${icon('rotate-ccw',14)}</span><b>错题重刷</b><span>${stats().wrong} 道待清</span></button>
    <button class="mode-card" data-start="due"><span class="mi" style="background:rgba(92,200,255,.08);color:var(--cyan)">${icon('clock',14)}</span><b>SM-2 到期</b><span>${stats().due} 道今天该见</span></button>
    <button class="mode-card" data-start="random"><span class="mi" style="background:rgba(177,140,255,.08);color:var(--violet)">${icon('spark',14)}</span><b>随机 15 题</b><span>保持手感 · 混模块</span></button>
    <button class="mode-card" data-open-points><span class="mi" style="background:rgba(60,224,176,.08);color:var(--mint)">${icon('search',14)}</span><b>按考点刷</b><span>搜 92 个考点，精确狙击</span></button>
    <button class="mode-card" data-go-exam><span class="mi" style="background:rgba(92,200,255,.08);color:var(--cyan)">${icon('target',14)}</span><b>全真模拟</b><span>科一 75 空 · 科二 4 案例</span></button>
  </div>`;
}

function wrongSection() {
  const list = wrongList().slice(0, 8);
  if (!list.length) return `<div class="panel pad"><h3 style="font-size:13px;margin-bottom:6px">错题本</h3><p class="small dim">还没有错题。刷题时答错会自动进来，也会按 SM-2 安排下次复习。</p></div>`;
  return `<div class="panel pad">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">错题本</h3><button class="link-btn" data-start="wrong">全部重刷 ${icon('chevron-right',12)}</button></div>
    <div class="wrong-list">${list.map(x => `<button class="wrong-row" data-wrong="${x.q.id}" style="width:100%;text-align:left">
      <span class="n">${x.count}×</span><span class="wq">${esc(x.q.stem.slice(0, 70))}${x.q.stem.length > 70 ? '…' : ''}</span><span class="wp">${esc(getPoint(x.q.point)?.name || '')}</span>
    </button>`).join('')}</div>
  </div>`;
}

function pointPicker() {
  const body = `<div class="search-box" style="max-width:none;margin-bottom:9px">${icon('search',15)}<input class="input" id="ppSearch" placeholder="搜考点：子网 / OSPF / 防火墙…" autocomplete="off"></div>
    <div id="ppList" style="max-height:55vh;overflow:auto;display:flex;flex-direction:column;gap:3px">
      ${DB.points.filter(p => pointQuestions(p.id).length).sort((a, b) => (a.priority === 'P0' ? 0 : 1) - (b.priority === 'P0' ? 0 : 1) || a.name.localeCompare(b.name, 'zh')).map(p => `<button class="check-row" data-pp="${p.id}" style="width:100%;text-align:left;border-top:0">
        <span class="st" style="background:${moduleColor(p.module)}22;border-color:${moduleColor(p.module)}66"></span>
        <span class="ct"><b>${esc(p.name)}</b><small>${esc(p.moduleName)} · ${pointQuestions(p.id).length} 题</small></span>
        <span class="badges">${p.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}<span class="chip ${p.freq === '高频' ? 'high' : 'mid'}">${esc(p.freq)}</span></span>
      </button>`).join('')}
    </div>`;
  openSheet({
    title: '按考点刷题', sub: '选一个考点，最多抽 20 题',
    body,
    onMount(root) {
      const list = $('#ppList', root);
      const input = $('#ppSearch', root);
      input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        const items = DB.points.filter(p => pointQuestions(p.id).length && (!q || p.name.toLowerCase().includes(q) || p.moduleName.toLowerCase().includes(q) || p.one.toLowerCase().includes(q)));
        list.innerHTML = items.length ? items.map(p => `<button class="check-row" data-pp="${p.id}" style="width:100%;text-align:left;border-top:0">
          <span class="st" style="background:${moduleColor(p.module)}22;border-color:${moduleColor(p.module)}66"></span>
          <span class="ct"><b>${esc(p.name)}</b><small>${esc(p.moduleName)} · ${pointQuestions(p.id).length} 题</small></span>
          <span class="badges">${p.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}<span class="chip ${p.freq === '高频' ? 'high' : 'mid'}">${esc(p.freq)}</span></span>
        </button>`).join('') : emptyState('没找到');
        bind();
      });
      function bind() {
        $$('[data-pp]', list).forEach(b => b.addEventListener('click', () => { closeSheet(); go('practice', { start: 'point', point: b.dataset.pp }); }));
      }
      bind();
    }
  });
}

function landing(view) {
  view.innerHTML = `<div class="page-head">
    <div><h1>刷题与错题</h1><p>${DB.mcq.filter(q => q.subject !== 2).length} 道科一正式四选一（科二案例点单选可在考点页单练；材料/完形在模拟考试）。答错自动进错题本，按 SM-2 排队。</p></div>
    <button class="btn btn-sm" data-open-points>${icon('search',13)} 按考点</button>
  </div>
  ${statCards()}
  ${modeCards()}
  <div class="grid g2 mt16">
    ${wrongSection()}
    <div class="panel pad">
      <h3 style="font-size:13px;margin-bottom:8px">今天怎么刷</h3>
      <div class="weak-list">
        <div class="memo">${icon('target',15)}<div><b>先诊断，再刷</b><p>没诊断就先 12 题摸底；有诊断按处方选弱项。</p></div></div>
        <div class="memo">${icon('clock',15)}<div><b>一次 20 题</b><p>做完立刻复述错题原因，不要只点“下一题”。</p></div></div>
        <div class="memo">${icon('terminal',15)}<div><b>科二单独练</b><p>刷题只解决科一；案例默写在另一个入口。</p></div></div>
      </div>
      <button class="btn btn-primary btn-sm btn-block mt12" data-start="high">${icon('bolt',13)} 开始高频 20 题</button>
    </div>
  </div>
  <div class="panel pad mt16">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">最近答题</h3><span class="chip">${S.state.attempts.length} 条流水</span></div>
    ${S.state.attempts.length ? `<div class="wrong-list">${S.state.attempts.slice(-6).reverse().map(a => {
      const q = DB.qMap[a.q];
      return q ? `<button class="wrong-row" data-review="${q.id}" style="width:100%;text-align:left"><span class="n" style="color:${a.ok ? 'var(--mint)' : 'var(--red)'}">${a.ok ? '✓' : '✗'}</span><span class="wq">${esc(q.stem.slice(0, 64))}${q.stem.length > 64 ? '…' : ''}</span><span class="wp">${esc(getPoint(q.point)?.name || '')}</span></button>` : '';
    }).join('')}</div>` : `<p class="small dim">还没有答题记录。</p>`}
  </div>`;

  view._cleanup = null;
  $$('[data-start]', view).forEach(b => b.addEventListener('click', () => startQuiz(b.dataset.start, view)));
  $('[data-open-points]', view)?.addEventListener('click', pointPicker);
  $('[data-go-exam]', view)?.addEventListener('click', () => go('exam'));
  $$('[data-wrong]', view).forEach(b => b.addEventListener('click', () => reviewQuestion(b.dataset.wrong, view)));
  $$('[data-review]', view).forEach(b => b.addEventListener('click', () => reviewQuestion(b.dataset.review, view)));
}

function reviewQuestion(qid, view) {
  const q = DB.qMap[qid];
  if (!q) return;
  const p = getPoint(q.point);
  openSheet({
    title: p?.name || '题目回顾', sub: `${q.id} · ${q.freq || ''} · 你曾答错 ${S.state.wrong[qid]?.count || 1} 次`,
    body: `<div class="q-stem" style="font-size:13.5px">${esc(q.stem)}</div>
      <div class="opt-list">${q.options.map((o, i) => `<div class="opt ${'ABCDE'[i] === q.answer ? 'correct' : ''}"><span class="letter">${'ABCDE'[i]}</span><span>${esc(o)}</span></div>`).join('')}</div>
      <div class="analysis-box"><b>答案 ${q.answer}。</b> ${esc(q.analysis || '')}</div>`,
    actions: `<button class="btn btn-primary btn-sm" data-rq-start="${q.point}">${icon('bolt',13)} 刷这个考点</button><button class="btn btn-sm" data-rq-clear="${qid}">${icon('check',13)} 移出错题本</button>`,
    onMount(root) {
      $('[data-rq-start]', root)?.addEventListener('click', () => { closeSheet(); go('practice', { start: 'point', point: q.point }); });
      $('[data-rq-clear]', root)?.addEventListener('click', () => { clearWrong(qid); closeSheet(); toast('已移出错题本', 'ok'); });
    }
  });
}

function renderQuiz(view) {
  const q = DB.qMap[P.ids[P.idx]];
  if (!q) return finish(view);
  const p = getPoint(q.point);
  const chosen = P.chosen;
  const revealed = P.revealed;
  const isCorrect = revealed && chosen === q.answer;
  const progress = P.idx / P.ids.length;
  view.innerHTML = `<div class="quiz-wrap">
    <div class="quiz-top">
      <button class="btn btn-ghost btn-sm" data-exit>${icon('arrow-left',13)} 退出</button>
      <span class="chip">${P.idx + 1} / ${P.ids.length}</span>
      <span class="chip ${isCorrect ? 'ok' : revealed ? 'p0' : ''}">${revealed ? (isCorrect ? '答对' : '答错') : '未提交'}</span>
    </div>
    ${bar(progress, '')}
    <div class="quiz-card mt12">
      <div class="quiz-body">
        <div class="quiz-meta"><span class="chip" style="color:${moduleColor(q.module)};border-color:${moduleColor(q.module)}44">${esc(p?.moduleName || '')}</span><span class="chip ${q.freq === '高频' ? 'high' : 'mid'}">${esc(q.freq || '')}</span>${p?.priority === 'P0' ? '<span class="chip p0">P0</span>' : ''}<button class="chip clickable" data-point="${q.point}">${icon('info',11)} ${esc(p?.name || '考点')}</button></div>
        <div class="q-num">QUESTION ${String(P.idx + 1).padStart(2, '0')} · ${esc(q.id)}</div>
        <div class="q-stem">${esc(q.stem)}</div>
        <div class="opt-list">${q.options.map((o, i) => {
          const letter = 'ABCDE'[i];
          let cls = '';
          if (!revealed && chosen === letter) cls = 'selected';
          if (revealed && letter === q.answer) cls = 'correct';
          if (revealed && chosen === letter && letter !== q.answer) cls = 'wrong';
          if (revealed && chosen !== letter && letter !== q.answer) cls = 'dim';
          return `<button class="opt ${cls}" data-opt="${letter}" ${revealed ? 'disabled' : ''}><span class="letter">${letter}</span><span>${esc(o)}</span></button>`;
        }).join('')}</div>
        ${revealed ? `<div class="analysis-box ${isCorrect ? '' : 'bad'}"><b>${isCorrect ? '答对。' : `答错，正确答案 ${q.answer}。`}</b>${esc(q.analysis || '')}</div>` : ''}
      </div>
      <div class="quiz-foot">
        <span class="tiny dim">${revealed ? (isCorrect ? 'SM-2 已排下次复习' : '已加入错题本') : '先选，再提交'}</span>
        <div class="row">
          ${revealed ? `<button class="btn btn-sm" data-wrong-add>${icon('flag',13)} 加入错题</button><button class="btn btn-primary" data-next>${P.idx === P.ids.length - 1 ? '完成' : '下一题'} ${icon('arrow-right',13)}</button>` : `<button class="btn btn-primary" data-submit ${chosen ? '' : 'disabled'}>提交答案</button>`}
        </div>
      </div>
    </div>
    <div class="diag-footer"><span class="tiny dim">快捷键：A~D 选择 · Enter 提交/下一题</span><button class="link-btn" data-point="${q.point}">看考点卡 ${icon('arrow-up-right',12)}</button></div>
  </div>`;

  view._cleanup = null;
  $$('[data-opt]', view).forEach(b => b.addEventListener('click', () => {
    if (P.revealed) return;
    P.chosen = b.dataset.opt;
    $$('.opt', view).forEach(x => x.classList.toggle('selected', x.dataset.opt === P.chosen));
    $('[data-submit]', view)?.removeAttribute('disabled');
  }));
  $('[data-submit]', view)?.addEventListener('click', () => {
    if (!P.chosen) { toast('先选一个选项', 'warn'); return; }
    P.revealed = true;
    const ok = recordAttempt(q, P.chosen);
    P.results.push({ qid: q.id, ok });
    renderQuiz(view);
  });
  $('[data-next]', view)?.addEventListener('click', next);
  $('[data-wrong-add]', view)?.addEventListener('click', () => { bookmarkWrong(q.id); toast('已加入错题本（不影响答题正确率与 SM-2）', 'ok'); });
  $('[data-exit]', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '退出本轮？', body: '已答的题会保留记录，本轮进度不保存。', okText: '退出', danger: true });
    if (ok) renderPractice(view);
  });
  $$('[data-point]', view).forEach(b => b.addEventListener('click', () => openPointSheet(b.dataset.point)));

  const keyHandler = e => {
    if (e.target.matches('input,textarea')) return;
    const k = e.key.toUpperCase();
    const maxIdx = q.options.length;
    if (!P.revealed && ['A', 'B', 'C', 'D', 'E', '1', '2', '3', '4', '5'].slice(0, maxIdx * 2).includes(k)) {
      const letter = '12345'.includes(k) ? 'ABCD'[Number(k) - 1] : k;
      P.chosen = letter;
      $$('.opt', view).forEach(x => x.classList.toggle('selected', x.dataset.opt === letter));
      $('[data-submit]', view)?.removeAttribute('disabled');
    } else if (e.key === 'Enter') {
      if (!P.revealed) $('[data-submit]', view)?.click();
      else $('[data-next]', view)?.click();
    }
  };
  document.addEventListener('keydown', keyHandler);
  const prevCleanup = view._cleanup;
  view._cleanup = () => { document.removeEventListener('keydown', keyHandler); if (prevCleanup) prevCleanup(); };
  function next() {
    if (P.idx < P.ids.length - 1) { P.idx++; P.chosen = null; P.revealed = false; renderQuiz(view); }
    else finish(view);
  }
}

function finish(view) {
  const total = P.results.length;
  const right = P.results.filter(r => r.ok).length;
  const pct = total ? right / total : 0;
  const wrong = P.results.filter(r => !r.ok);
  const lv = levelOf(pct);
  view.innerHTML = `<div class="quiz-wrap">
    <div class="panel quiz-result panel-glow">
      <span class="chip ${pct >= .8 ? 'ok' : pct >= .6 ? 'high' : 'p0'}">${P.mode === 'wrong' ? '错题重刷' : P.mode === 'due' ? 'SM-2 到期' : '本轮完成'}</span>
      <div class="big" style="color:${lv.color}">${Math.round(pct * 100)}%</div>
      <h2 style="font-size:18px">${right} / ${total} 正确</h2>
      <p class="small dim" style="margin-top:3px">${pct >= .8 ? '这组状态不错，下一轮换弱项或案例。' : pct >= .6 ? '过线附近；错题隔天再刷一遍，别只刷一次。' : '先别加量。把错题逐题复述原因，再重刷同一组。'}</p>
      <div class="row wrap mt16">
        <button class="btn btn-primary btn-sm" data-again>${icon('rotate-ccw',13)} 再刷一轮</button>
        ${wrong.length ? `<button class="btn btn-amber btn-sm" data-wrong-mode>重刷错题</button>` : ''}
        <button class="btn btn-sm" data-home-btn>回到刷题首页</button>
        <button class="btn btn-ghost btn-sm" data-case-btn>去案例默写</button>
      </div>
    </div>
    ${wrong.length ? `<div class="panel pad mt12"><h3 style="font-size:13px;margin-bottom:8px">本轮错题</h3><div class="wrong-list">${wrong.map(r => {
      const q = DB.qMap[r.qid];
      return `<button class="wrong-row" data-review="${q.id}" style="width:100%;text-align:left"><span class="n">✗</span><span class="wq">${esc(q.stem.slice(0, 78))}${q.stem.length > 78 ? '…' : ''}</span><span class="wp">${esc(getPoint(q.point)?.name || '')}</span></button>`;
    }).join('')}</div></div>` : ''}
  </div>`;
  view._cleanup = null;
  $('[data-again]', view)?.addEventListener('click', () => startQuiz(P.mode, view, P.param));
  $('[data-wrong-mode]', view)?.addEventListener('click', () => startQuiz('wrong', view));
  $('[data-home-btn]', view)?.addEventListener('click', () => renderPractice(view));
  $('[data-case-btn]', view)?.addEventListener('click', () => go('cases'));
  $$('[data-review]', view).forEach(b => b.addEventListener('click', () => reviewQuestion(b.dataset.review, view)));
}

export function renderPractice(view, params = {}) {
  if (params.start) { startQuiz(params.start, view, params.module || params.point || ''); return; }
  landing(view);
}
