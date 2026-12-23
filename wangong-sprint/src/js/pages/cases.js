// 科二案例默写：统一 token 边界评分；闭卷最佳不被练习覆盖；看答案后须重新闭卷才计闭卷
import { DB, caseById, getPoint } from '../data.js';
import { S, saveCaseResult } from '../store.js';
import { $, $$, esc, icon, ring, bar, openSheet, toast, copyText, levelOf } from '../ui.js';
import { scoreTokens } from '../core/grading.js';

function lastAttemptOf(id) {
  const list = (S.state.caseAttempts || []).filter(e => e.id === id);
  return list.length ? list[list.length - 1] : null;
}

function caseCard(c) {
  const done = S.state.cases[c.id];
  const pct = done && done.total ? done.passed / done.total : 0;
  const closedPass = !!(done?.closed && pct >= 0.8);
  const last = lastAttemptOf(c.id);
  const lastNote = last && (!done || last.ts !== done.ts)
    ? `<span class="tiny dim">最近 ${last.passed}/${last.total}</span>` : '';
  return `<button class="case-card" data-case="${c.id}">
    <div class="cc-top"><span class="tag">${esc(c.level || '基础')}</span>${done ? `<span class="done-mark" style="color:${closedPass ? 'var(--mint)' : 'var(--amber)'}">${icon('check',11)} ${done.closed ? '闭卷最佳 ' : '最近 '}${Math.round(pct * 100)}%</span>` : `<span class="tag">${c.tokens.length} 个关键点</span>`}</div>
    <b>${esc(c.title)}</b>
    <p>${esc(c.scenario)}</p>
    <div class="cc-foot"><span>${(c.points || []).map(p => getPoint(p)?.name).filter(Boolean).join(' · ')}</span><span>${lastNote}</span></div>
  </button>`;
}

export function renderCases(view) {
  const items = DB.cases || [];
  const closedPassCount = items.filter(c => S.state.cases[c.id]?.closed && S.state.cases[c.id].passed / (S.state.cases[c.id].total || 1) >= 0.8).length;
  const totalTokens = items.reduce((a, c) => a + c.tokens.length, 0);
  const bestTokens = items.reduce((a, c) => a + (S.state.cases[c.id]?.passed || 0), 0);
  const base = items.filter(c => c.level !== '加练');
  const extra = items.filter(c => c.level === '加练');
  view.innerHTML = `<div class="page-head">
    <div><h1>科二案例默写</h1><p>华为 VRP 语法，按关键命令 token 边界检查（vlan 10 不会误中 vlan 100）。卡片显示闭卷最佳成绩；看模板练习不会覆盖闭卷过关记录。</p></div>
    <span class="chip ${closedPassCount >= 6 ? 'ok' : 'high'}">闭卷达标 ${closedPassCount}/${items.length} 套</span>
  </div>
  <div class="grid g3 mb16">
    <div class="panel pad" style="display:flex;align-items:center;gap:12px">${ring(items.length ? closedPassCount / items.length : 0, { size: 62, stroke: 5, color: 'var(--mint)', label: `${closedPassCount}`, sub: `/${items.length}` })}<div><b style="font-size:12px">闭卷 ≥80% 套数</b><p class="tiny dim">基础 6 套 + 加练 3 套</p></div></div>
    <div class="panel pad"><b style="font-size:12px">最佳命中合计</b><div class="mt8">${bar(totalTokens ? bestTokens / totalTokens : 0, levelOf(totalTokens ? bestTokens / totalTokens : 0).cls)}</div><p class="tiny dim mt4">${bestTokens} / ${totalTokens} 个 token</p></div>
    <div class="panel pad"><b style="font-size:12px">科二底线</b><p class="tiny dim mt4">75 分制，45 分过线。配置与案例按点给分，闭卷提取能力优先。</p></div>
  </div>
  <div class="section-title"><h2>基础 6 套 · 必会默写</h2><span class="hint">点击卡片开始</span></div>
  <div class="case-grid">${base.map(caseCard).join('')}</div>
  ${extra.length ? `<div class="section-title"><h2>加练 · 进阶拓展</h2><span class="hint">DHCP / 防火墙 / BGP</span></div><div class="case-grid">${extra.map(caseCard).join('')}</div>` : ''}
  <div class="panel pad mt16">
    <div class="row between" style="margin-bottom:8px"><h3 style="font-size:13px">考场写法</h3><span class="chip">按点给分</span></div>
    <div class="grid g3" style="gap:8px">
      <div class="memo">${icon('edit',15)}<div><b>先写目的</b><p>“配置 VLAN 10 并加入接入端口”，再写命令，阅卷老师能看懂。</p></div></div>
      <div class="memo">${icon('terminal',15)}<div><b>命令按行写</b><p>一行一条，system-view 可省略；参数要写准（10 不等于 100）。</p></div></div>
      <div class="memo">${icon('check',15)}<div><b>写完验证</b><p>display vlan / display ip routing-table / display ospf peer。</p></div></div>
    </div>
  </div>`;

  view._cleanup = null;
  $$('[data-case]', view).forEach(b => b.addEventListener('click', () => openCase(b.dataset.case, view, { rescue: !!optionsRescue() })));
}

function optionsRescue() {
  return S.state.settings.rescueMode;
}

export function openCase(id, view, options = {}) {
  const c = caseById(id);
  if (!c) return;
  const rescue = !!options.rescue;
  let templateShown = false;
  let closedPhase = true;
  openSheet({
    title: c.title,
    sub: `${c.level || '基础'} · ${c.tokens.length} 个关键点 · 闭卷最佳成绩独立保留`,
    body: `<div class="sheet-case-scenario">${esc(c.scenario)}</div>
      <div class="rescue-guide">${icon('info',14)}<span><b>闭卷规则：</b>未看模板且未看解析时默写才计“闭卷”。一旦看过模板或提交检查显示答案，本次状态转为学习；点「重新闭卷」清空后再写才重新计闭卷。</span></div>
      <label class="field-label">你的命令（一行一条，不用写提示符）</label>
      <textarea class="input code-input" id="caseInput" placeholder="system-view&#10;vlan 10&#10;..." spellcheck="false"></textarea>
      <div class="case-toolbar">
        <button class="btn btn-primary btn-sm" data-case-check>${icon('check',13)} 检查</button>
        <button class="btn btn-sm" data-case-template>${icon('eye',13)} 先学/看模板</button>
        <button class="btn btn-ghost btn-sm" data-case-reclose>${icon('lock',13)} 重新闭卷</button>
        <button class="btn btn-ghost btn-sm" data-case-copy>${icon('copy',13)} 复制模板</button>
        <span class="chip ok" id="caseMode">闭卷</span>
      </div>
      <div class="template-box hidden" id="caseTemplate">${esc(c.template.join('\n'))}</div>
      <div id="caseResult" class="mt12"></div>`,
    onMount(root) {
      const input = $('#caseInput', root);
      const templateBox = $('#caseTemplate', root);
      const modeChip = $('#caseMode', root);
      const setMode = (isClosed, text) => {
        if (!modeChip) return;
        modeChip.textContent = text || (isClosed ? '闭卷' : '学习模式（本次不计闭卷）');
        modeChip.className = `chip ${isClosed ? 'ok' : 'high'}`;
      };

      $('[data-case-template]', root)?.addEventListener('click', () => {
        templateShown = true; closedPhase = false;
        templateBox.classList.remove('hidden');
        setMode(false);
      });
      $('[data-case-copy]', root)?.addEventListener('click', () => {
        templateShown = true; closedPhase = false;
        copyText(c.template.join('\n'));
        setMode(false);
      });
      $('[data-case-reclose]', root)?.addEventListener('click', () => {
        templateShown = false; closedPhase = true;
        templateBox.classList.add('hidden');
        input.value = '';
        $('#caseResult', root).innerHTML = '';
        setMode(true);
        input.focus();
      });
      $('[data-case-check]', root)?.addEventListener('click', () => {
        const wasClosed = closedPhase && !templateShown;
        const sc = scoreTokens(input.value, c.tokens);
        const passed = sc.passed, rows = sc.rows, total = sc.total;
        saveCaseResult(id, passed, total, { closed: wasClosed });
        // 检查后在结果区展示参考答案 → 后续再点检查必须重新闭卷
        closedPhase = false;
        setMode(false, wasClosed ? '本次已按闭卷记录 · 答案已展开' : '学习模式（本次不计闭卷）');

        const pct = total ? passed / total : 0;
        const lv = levelOf(pct);
        $('#caseResult', root).innerHTML = `<div class="panel pad" style="border-color:${lv.color}44;background:${lv.color}08">
          <div class="row" style="gap:12px;flex-wrap:wrap">${ring(pct, { size: 64, stroke: 6, color: lv.color, label: `${Math.round(pct * 100)}`, sub: '%' })}<div><b style="font-size:12.5px">命中 ${passed}/${total}</b> <span class="chip ${wasClosed ? 'ok' : 'high'}">${wasClosed ? '本次闭卷成绩' : '本次学习练习'}</span><p class="tiny dim">${wasClosed ? (pct >= .8 ? '这套闭卷过关。卡片上的闭卷最佳已更新。' : '方向有部分，参数/关键字还要补。点「重新闭卷」清空再默写。') : '本遍不覆盖你的闭卷最佳成绩。点「重新闭卷」再测一遍。'}</p></div></div>
          <div class="token-list">${rows.map(r => `<div class="token-row ${r.ok ? 'ok' : 'bad'}">${icon(r.ok ? 'check' : 'x',13)}<span>${esc(r.label)}</span></div>`).join('')}</div>
          <div class="template-box">${esc(c.template.join('\n'))}</div>
        </div>`;
        toast(`案例：${Math.round(pct * 100)}%${wasClosed ? ' · 闭卷' : ' · 学习'}`, pct >= .8 && wasClosed ? 'ok' : 'warn');
        options.onSaved?.(id, passed, total, wasClosed);
        if (!options.onSaved && view) renderCases(view);
      });
    }
  });
}
